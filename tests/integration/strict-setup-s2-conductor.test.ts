import { randomBytes } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { open } from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  actorPhysicalPresenceKey,
  CommitGroupSchema,
  fail,
  pcExistenceContractKey,
  TEMPORAL_ORIGIN_KEY,
  TEMPORAL_STATE_KEY,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  fixtureMsCanonicalAdmission,
  inspectMsFenceView,
  msContextManifestHash,
  nodeFs,
  PcCapabilityAdapter,
  resolveKey,
  setupIdOf,
  sha256Bytes,
} from "@immortalis/engine";
import { bindHost, MsActorRunner, PrivateRunner } from "@immortalis/operator";
import {
  StrictSetupConductor,
  type StrictSetupEnrollment,
  type StrictSetupRequest,
} from "../../packages/operator/src/strict-setup-conductor.ts";
import type {
  SetupContinuityContext,
  SetupContinuityPort,
} from "../../packages/operator/src/strict-setup-continuity.ts";
import {
  delegatedSelection,
  delegatingScope,
  FIXTURE_SETUP_MESSAGE,
  FixtureEvidenceVerifier,
  generateFixtureRunnerKeys,
  ScriptedIsolatedDriver,
} from "@immortalis/testkit";
import { issueReviewEvidence } from "../../packages/operator/src/review-evidence.ts";
import { ProtectedStore } from "../../packages/operator/src/protected-store.ts";
import {
  StrictSetupSelectionStore,
  strictSetupHostTupleHash,
} from "../../packages/operator/src/strict-setup-selection.ts";
import {
  establish,
  freshDirs,
  LOCALITY_CAMPAIGN,
  LOCUS_ID,
  setupDoc,
  WORLD_ID,
  writeSetup,
} from "../support/locality.ts";
import { HOST_ID, PC_ID, startScriptedHost, WORDS } from "../support/original-pc.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

afterEach(() => vi.restoreAllMocks());

const phasesExceptStart = ["SCOPE", "SCENE", "ACTOR"] as const;
type ProviderPhase = (typeof phasesExceptStart)[number];

function fixture(fault?: { phase: ProviderPhase; kind: "no-result" | "non-qualifying" }) {
  const { campaignDir } = freshDirs();
  const operatorDir = `${campaignDir}.operator`;
  mkdirSync(operatorDir, { mode: 0o700, recursive: true });
  chmodSync(operatorDir, 0o700);
  const outboxDir = tempDir();
  const keys = generateFixtureRunnerKeys();
  const macKey = randomBytes(32);
  const selectionMacKey = randomBytes(32);
  const chronologyMacKey = randomBytes(32);
  const driver = new ScriptedIsolatedDriver(
    {
      scope: delegatingScope(),
      scene: (input) => ({
        kind: "SELECTION",
        selection: delegatedSelection(input, {
          actors: {
            kind: "ACTOR_PRODUCER_REQUIRED",
            constraints: ["SYNTHETIC FIXTURE: one boatwright"],
            ground: "One source-licensed actor",
          },
        }),
      }),
    },
    fault && fault.phase !== "ACTOR"
      ? fault.kind === "no-result"
        ? { throwAfterSend: [fault.phase] }
        : { rawOverride: { [fault.phase]: Buffer.from("{}") } }
      : {},
  );
  const actorRun = vi.fn(async ({ producerInput }: { producerInput: Uint8Array }) => {
    if (fault?.phase === "ACTOR" && fault.kind === "no-result")
      throw new Error("fixture outcome lost");
    const { task_id } = JSON.parse(Buffer.from(producerInput).toString()) as { task_id: string };
    return {
      raw: Buffer.from(
        JSON.stringify({
          kind: "CONFIRM_INDEX",
          task_id,
          constraint_index: fault?.phase === "ACTOR" ? 1 : 0,
        }),
      ),
      context_manifest_hash: msContextManifestHash(sha256Bytes(producerInput)),
    };
  });
  const actorDriver = {
    driver_id: driver.driver_id,
    config_hash: driver.config_hash,
    run: actorRun,
  };
  const verifier = new FixtureEvidenceVerifier();
  const phases: SetupContinuityContext["operation"]["phase"][] = [];
  const continuity: SetupContinuityPort = {
    prove: async ({ operation }) => {
      phases.push(operation.phase);
      return "proved";
    },
  };
  const proof = verifier.authoredEvidence({
    message: FIXTURE_SETUP_MESSAGE,
    request_ref: "fixture:r8-source",
  });
  const review = vi.fn<StrictSetupRequest["locality"]["review"]>(async ({ verb, subject }) =>
    issueReviewEvidence(verb, subject),
  );
  const request: StrictSetupRequest = {
    campaignDir,
    campaignId: LOCALITY_CAMPAIGN,
    locality: { setupFile: writeSetup(setupDoc()), review },
    character: {
      worldId: WORLD_ID,
      locusId: LOCUS_ID,
      pcId: PC_ID,
      review,
      draft: {
        identity: WORDS.identityFinal,
        contact: { kind: "CONTACT_ANCHOR", surfaces: [WORDS.contact] },
        embodiment: WORDS.embodiment,
        continuity: WORDS.continuity,
        exceptions: [],
        open: [],
        possessions: [WORDS.possession],
      },
    },
    original: {
      client: proof.client,
      oauth_grant: proof.oauth_grant,
      authenticated_setup_request_id: "fixture:strict-s2-setup",
      message: FIXTURE_SETUP_MESSAGE,
      author: proof,
      chronology: {
        capture_ref: "fixture:strict-s2-capture",
        grade: proof.grade,
        declares_one_si_second_per_unit: true,
        authored: {
          statement: "SYNTHETIC FIXTURE: the first light of the first morning",
          unit: "seconds",
          value: 0,
        },
        source: {
          method_id: proof.method_id,
          client: proof.client,
          oauth_grant: proof.oauth_grant,
          request_ref: proof.request_ref,
          original_message_hash: proof.original_message_hash,
          attestation_hash: proof.proof_hash,
        },
      },
    },
  };
  const runners = () => ({
    private: new PrivateRunner({ ...keys, driver, outboxDir, macKey }),
    actor: new MsActorRunner({ ...keys, driver: actorDriver, outboxDir, macKey }),
  });
  const binding = runners().actor.binding;
  const enrol = (over: Partial<StrictSetupEnrollment> = {}) =>
    new StrictSetupConductor({
      verifier,
      runners: runners(),
      continuity,
      selectionMacKey,
      chronologyMacKey,
      ...over,
    });
  const bind = async () => {
    await must(
      bindHost({
        stateDir: operatorDir,
        campaignId: LOCALITY_CAMPAIGN,
        hostId: HOST_ID,
        operatorUid: process.getuid!(),
        operations: ["I002_CLASSIFY"],
      }),
    );
    return startScriptedHost({ campaignDir, operatorDir });
  };
  const record = {
    format_version: 1,
    campaign_id: LOCALITY_CAMPAIGN,
    route: "MS",
    setup_id: setupIdOf({
      campaign_id: LOCALITY_CAMPAIGN,
      client: proof.client,
      oauth_grant: proof.oauth_grant,
      authenticated_setup_request_id: request.original.authenticated_setup_request_id,
    }),
    host_tuple_hash: strictSetupHostTupleHash(binding),
  } as const;
  const selection = new StrictSetupSelectionStore(campaignDir, selectionMacKey);
  const slot = join(operatorDir, "strict-setup-selection");
  const open = () =>
    must(
      CanonicalCampaign.open(campaignDir, {
        testkitFixtureAdmission: fixtureMsCanonicalAdmission(binding),
      }),
    );
  const startedRecords = async (phase: ProviderPhase) => {
    const actor = phase === "ACTOR";
    const records = await must(
      new ProtectedStore({
        dir: join(outboxDir, actor ? "ms-actor-outbox" : "runner-outbox"),
        format: actor ? "immortalis-ms-actor-outbox-v1" : "immortalis-initial-runner-outbox",
        macKey,
      }).all(),
    );
    return records.filter(
      ({ name, record }) =>
        name.startsWith("started:") && (actor || (record as { phase: string }).phase === phase),
    );
  };
  return {
    request,
    binding,
    selection,
    record,
    slot,
    driver,
    actorRun,
    phases,
    enrol,
    bind,
    open,
    review,
    outboxDir,
    startedRecords,
    enrollment: { selectionMacKey, chronologyMacKey },
  };
}

/** Test-only admission substitution. Every writer and history reader remains the real owner operation. */
function useFixtureAdmission(onOpen?: (campaign: CanonicalCampaign, dir: string) => void) {
  const create = CanonicalCampaign.create;
  const open = CanonicalCampaign.open;
  const creation = vi
    .spyOn(CanonicalCampaign, "create")
    .mockImplementation((dir, p) =>
      create.call(
        CanonicalCampaign,
        dir,
        p.msActorBinding
          ? { ...p, testkitFixtureAdmission: fixtureMsCanonicalAdmission(p.msActorBinding) }
          : p,
      ),
    );
  vi.spyOn(CanonicalCampaign, "open").mockImplementation(async (dir, p) => {
    const result = await open.call(
      CanonicalCampaign,
      dir,
      p?.msActorBinding
        ? { ...p, testkitFixtureAdmission: fixtureMsCanonicalAdmission(p.msActorBinding) }
        : p,
    );
    if (result.ok) onOpen?.(result.value, dir);
    return result;
  });
  return creation;
}

function interruptResponse(phase: ProviderPhase, cut: "before" | "after") {
  let hit = false;
  useFixtureAdmission(({ store }) => {
    const original = store.commit.bind(store);
    vi.spyOn(store, "commit").mockImplementation(async (group) => {
      const write = CommitGroupSchema.parse(group).writes[0]!;
      const kind = resolveKey(write.key)?.kind.id;
      const isResponse =
        phase === "ACTOR"
          ? kind === "initial_actor_setup_response"
          : kind === "initial_setup_response" && (write.value as { phase: string }).phase === phase;
      if (!hit && isResponse) {
        if (cut === "after") await must(original(group));
        hit = true;
        throw new Error("fixture lost response acknowledgement");
      }
      return original(group);
    });
  });
  return () => hit;
}

describe("strict setup S2 conductor (T1 mechanism)", () => {
  it("production defaults are unavailable without any write", async () => {
    const f = fixture();
    const creation = vi.spyOn(CanonicalCampaign, "create");
    const conductor = new StrictSetupConductor(f.enrollment);
    expect(await conductor.start(f.request)).toEqual({
      status: "UNAVAILABLE",
      message:
        "I cannot establish this campaign's starting circumstances reliably yet. No play has begun.",
    });
    expect(creation).not.toHaveBeenCalled();
    expect(existsSync(f.request.campaignDir)).toBe(false);
    expect((await f.selection.read(f.record)).state).toBe("MISSING");
  });

  it.each(["unproven", "error", "timeout"] as const)(
    "refuses startup on continuity %s before selection",
    async (kind) => {
      const f = fixture();
      const prove = vi.fn<SetupContinuityPort["prove"]>(async () => {
        if (kind === "error") throw new Error("fixture continuity failure");
        if (kind === "timeout") return new Promise(() => {});
        return "unproven";
      });
      expect(
        (await f.enrol({ continuity: { prove }, continuityTimeoutMs: 20 }).start(f.request)).status,
      ).toBe("UNAVAILABLE");
      expect(prove).toHaveBeenCalledTimes(1);
      expect(existsSync(f.request.campaignDir)).toBe(false);
      expect((await f.selection.read(f.record)).state).toBe("MISSING");
    },
  );

  it("commits the fixture route in owner order, stops at B2, and resumes with zero new sends", async () => {
    const f = fixture();
    const creation = useFixtureAdmission();
    const capabilityBasis = vi.spyOn(PcCapabilityAdapter.prototype, "receiveCapabilityBasis");
    const host = await f.bind();
    try {
      expect(await f.enrol().start(f.request)).toEqual({ status: "B2" });
      expect(creation).toHaveBeenCalledWith(
        f.request.campaignDir,
        expect.objectContaining({ msActorBinding: f.binding }),
      );
      expect(f.phases).toEqual(["START", "SCOPE", "SCENE", "ACTOR"]);
      expect(f.review.mock.calls.map(([p]) => p.verb)).toEqual([
        "establish-locality",
        "keep-character",
      ]);
      expect(f.driver.calls.map(({ phase }) => phase)).toEqual(["SCOPE", "SCENE"]);
      expect(f.actorRun).toHaveBeenCalledTimes(1);
      const campaign = await f.open();
      try {
        const { store } = campaign;
        const view = inspectMsFenceView(store.canonicalState())!;
        expect(view.released).toBe(true);
        const actorId = (store.getFact(view.inventory[0]!.fact_key)!.value as { actor_id: string })
          .actor_id;
        const keys = store.listFacts().map((fact) => fact.key);
        expect(keys).toContain(pcExistenceContractKey(PC_ID));
        expect(keys).toContain(TEMPORAL_STATE_KEY);
        expect(keys).toContain(TEMPORAL_ORIGIN_KEY);
        expect(keys).toContain(actorPhysicalPresenceKey(actorId));
        const byRevision = new Map<number, string[]>();
        for (const f of store.listFacts()) {
          const revision = store.lookupReceipt(f.provenance.intent_id)!.revision;
          const kinds = byRevision.get(revision) ?? [];
          kinds.push(resolveKey(f.key)!.kind.id);
          byRevision.set(revision, kinds);
        }
        expect([...byRevision].sort(([a], [b]) => a - b).map(([, kinds]) => kinds.sort())).toEqual([
          ["world_profile"],
          ["world_locus"],
          ["world_source_condition"],
          ["referee_decision"],
          ["pc_existence_contract"],
          ["initial_setup_input"],
          ["initial_setup_invocation"],
          ["initial_setup_response"],
          ["referee_decision"],
          ["initial_setup_grant"],
          ["initial_setup_invocation"],
          ["initial_setup_response"],
          ["initial_locality_completion"],
          ["initial_actor_setup_issue"],
          ["initial_actor_setup_response"],
          ["named_actor_existence_basis"],
          ["actor_setup_placement"],
          ["world_setup_closure"],
          ["temporal_origin", "temporal_state"],
          ["actor_physical_presence"],
        ]);
        expect(campaign.binding()).toBeUndefined();
        expect(capabilityBasis).not.toHaveBeenCalled();
        expect(campaign.verify()).toEqual([]);
      } finally {
        await campaign.close();
      }
      const noProof = vi.fn<SetupContinuityPort["prove"]>(async () => "unproven");
      expect(await f.enrol({ continuity: { prove: noProof } }).resume(f.request)).toEqual({
        status: "B2",
      });
      expect(await f.enrol({ continuity: { prove: noProof } }).start(f.request)).toEqual({
        status: "B2",
      });
      expect(noProof).not.toHaveBeenCalled();
      expect(f.driver.calls).toHaveLength(2);
      expect(f.actorRun).toHaveBeenCalledTimes(1);
      expect((await CanonicalCampaign.open(f.request.campaignDir)).ok).toBe(false);
    } finally {
      await host.stop();
    }
  });

  it("parks a matching record without a verified package and leaves partial packages alone", async () => {
    const f = fixture();
    const creation = vi.spyOn(CanonicalCampaign, "create");
    expect(await f.selection.create(f.record)).toBe("CREATED");
    const path = join(f.slot, readdirSync(f.slot)[0]!);
    const bytes = readFileSync(path);
    expect((await f.enrol().resume(f.request)).status).toBe("PARKED_UNKNOWN");
    expect(existsSync(f.request.campaignDir)).toBe(false);
    mkdirSync(f.request.campaignDir, { mode: 0o700 });
    writeFileSync(join(f.request.campaignDir, "partial"), "the original bytes");
    expect((await f.enrol().resume(f.request)).status).toBe("PARKED_UNKNOWN");
    expect(readdirSync(f.request.campaignDir)).toEqual(["partial"]);
    expect(creation).not.toHaveBeenCalled();
    expect(readFileSync(path)).toEqual(bytes);
    expect(f.driver.calls).toEqual([]);
    expect(f.actorRun).not.toHaveBeenCalled();
  });

  it.each(["MISSING", "CORRUPT", "CONFLICTING", "AMBIGUOUS"] as const)(
    "refuses a verified package with a %s selection without recreating it",
    async (state) => {
      const f = fixture();
      expect(await f.selection.create(f.record)).toBe("CREATED");
      mkdirSync(f.request.campaignDir, { mode: 0o700 });
      const campaign = await must(
        CanonicalCampaign.create(f.request.campaignDir, {
          campaignId: f.request.campaignId,
          msActorBinding: f.binding,
        }),
      );
      await campaign.close();
      const file = join(f.slot, readdirSync(f.slot)[0]!);
      if (state === "MISSING") rmSync(file);
      if (state === "CORRUPT") writeFileSync(file, "malformed");
      if (state === "CONFLICTING") writeFileSync(join(f.slot, "second.json"), "{}");
      if (state === "AMBIGUOUS") {
        renameSync(f.slot, `${f.slot}-original`);
        writeFileSync(f.slot, "not a directory", { mode: 0o600 });
      }
      const manifest = join(f.request.campaignDir, "manifest.json");
      const bytes = readFileSync(manifest);
      const creation = vi.spyOn(CanonicalCampaign, "create");
      expect((await f.selection.read(f.record)).state).toBe(state);
      expect((await f.enrol().resume(f.request)).status).toBe("REFUSED");
      expect(readFileSync(manifest)).toEqual(bytes);
      expect((await f.selection.read(f.record)).state).toBe(state);
      expect(creation).not.toHaveBeenCalled();
      expect(f.review).not.toHaveBeenCalled();
      expect(f.driver.calls).toEqual([]);
      expect(f.actorRun).not.toHaveBeenCalled();
    },
  );

  it.each(["before", "after", "final barrier"] as const)(
    "parks UNKNOWN_OUTCOME %s publication across restart",
    async (cut) => {
      const f = fixture();
      const creation = vi.spyOn(CanonicalCampaign, "create");
      const selectionFs = {
        ...nodeFs,
        async createExclusive(path: string, bytes: string) {
          if (cut !== "before") await nodeFs.createExclusive(path, bytes);
          if (cut === "final barrier") return;
          throw new Error("fixture persistence interruption");
        },
      };
      if (cut === "final barrier") {
        const create = StrictSetupSelectionStore.prototype.create;
        vi.spyOn(StrictSetupSelectionStore.prototype, "create").mockImplementationOnce((record) =>
          create.call(
            new StrictSetupSelectionStore(
              f.request.campaignDir,
              f.enrollment.selectionMacKey,
              selectionFs,
              async (dir) => {
                if (dir === dirname(f.request.campaignDir))
                  throw new Error("fixture final durability barrier");
                const handle = await open(dir, "r");
                try {
                  await handle.sync();
                } finally {
                  await handle.close();
                }
              },
            ),
            record,
          ),
        );
      }
      expect((await f.enrol({ selectionFs }).start(f.request)).status).toBe("PARKED_UNKNOWN");
      expect((await f.selection.read(f.record)).state).toBe(cut === "before" ? "MISSING" : "VALID");
      if (cut !== "before") {
        const controlDir = freshDirs().campaignDir;
        const control = new StrictSetupSelectionStore(controlDir, f.enrollment.selectionMacKey);
        expect(await control.create(f.record)).toBe("CREATED");
        const file = readdirSync(f.slot)[0]!;
        expect(readFileSync(join(f.slot, file))).toEqual(
          readFileSync(join(`${controlDir}.operator`, "strict-setup-selection", file)),
        );
      }
      expect((await f.enrol().resume(f.request)).status).toBe("PARKED_UNKNOWN");
      expect(creation).not.toHaveBeenCalled();
      expect(f.driver.calls).toEqual([]);
      expect(f.actorRun).not.toHaveBeenCalled();
    },
  );

  it("stops on a selection create refusal and does not enter campaign create across restart", async () => {
    const f = fixture();
    const creation = vi.spyOn(CanonicalCampaign, "create");
    const selectionFs = {
      ...nodeFs,
      createExclusive: async () => {
        throw Object.assign(new Error("fixture exclusive-create refusal"), { code: "EEXIST" });
      },
    };
    expect((await f.enrol({ selectionFs }).start(f.request)).status).toBe("REFUSED");
    expect((await f.enrol().resume(f.request)).status).toBe("PARKED_UNKNOWN");
    expect((await f.selection.read(f.record)).state).toBe("MISSING");
    expect(creation).not.toHaveBeenCalled();
    expect(f.driver.calls).toEqual([]);
    expect(f.actorRun).not.toHaveBeenCalled();
  });

  it.each(
    phasesExceptStart.flatMap((phase) =>
      (["unproven", "timeout"] as const).map((denial) => ({ phase, denial })),
    ),
  )(
    "retries the exact $phase task once continuity proves after $denial",
    async ({ phase, denial }) => {
      const f = fixture();
      useFixtureAdmission();
      const host = await f.bind();
      const checkedTaskIds: string[] = [];
      let proved = false;
      const continuity: SetupContinuityPort = {
        async prove({ operation }) {
          if (operation.phase !== phase) return "proved";
          checkedTaskIds.push(operation.taskId);
          if (proved) return "proved";
          return denial === "timeout" ? new Promise(() => {}) : "unproven";
        },
      };
      const enrollment = { continuity, continuityTimeoutMs: 20 };
      const conductor = f.enrol(enrollment);
      try {
        const denied = await conductor.start(f.request);
        expect(f.driver.calls.map(({ phase }) => phase)).toEqual(
          phasesExceptStart.slice(0, phasesExceptStart.indexOf(phase)),
        );
        expect(f.actorRun).not.toHaveBeenCalled();
        expect(await f.startedRecords(phase)).toEqual([]);
        expect(denied.status).toBe("PARKED_UNKNOWN");
        expect(checkedTaskIds).toHaveLength(1);
        const [taskId] = checkedTaskIds;

        const reserved = await f.open();
        const reservedHead = reserved.store.head();
        await reserved.close();
        expect((await conductor.resume(f.request)).status).toBe("PARKED_UNKNOWN");
        const parked = await f.open();
        try {
          expect(parked.store.head()).toEqual(reservedHead);
        } finally {
          await parked.close();
        }
        expect(await f.startedRecords(phase)).toEqual([]);

        proved = true;
        const resumed = denial === "timeout" ? f.enrol(enrollment) : conductor;
        expect((await resumed.resume(f.request)).status).toBe("B2");
        expect((await f.enrol(enrollment).resume(f.request)).status).toBe("B2");
        expect(checkedTaskIds).toEqual([taskId, taskId, taskId]);
        expect(await f.startedRecords(phase)).toMatchObject([{ record: { task_id: taskId } }]);
        expect(f.driver.calls.map(({ phase }) => phase)).toEqual(["SCOPE", "SCENE"]);
        expect(f.actorRun).toHaveBeenCalledTimes(1);
      } finally {
        await host.stop();
      }
    },
  );

  it("preserves a real delivery refusal in the call after an unproven continuity gate", async () => {
    const f = fixture();
    useFixtureAdmission();
    const host = await f.bind();
    const checkedPhases: SetupContinuityContext["operation"]["phase"][] = [];
    let proved = false;
    const conductor = f.enrol({
      continuity: {
        async prove({ operation }) {
          checkedPhases.push(operation.phase);
          return operation.phase !== "SCOPE" || proved ? "proved" : "unproven";
        },
      },
    });
    const invokeOnce = PrivateRunner.prototype.invokeOnce;
    vi.spyOn(PrivateRunner.prototype, "invokeOnce").mockImplementation(function (
      this: PrivateRunner,
      capability,
      request,
      beforeSend,
    ) {
      const delivered =
        request.phase === "SCENE"
          ? { ...request, producerInput: Buffer.concat([request.producerInput, Buffer.from(" ")]) }
          : request;
      return invokeOnce.call(this, capability, delivered, beforeSend);
    });
    try {
      expect((await conductor.start(f.request)).status).toBe("PARKED_UNKNOWN");
      expect(f.driver.calls).toEqual([]);

      proved = true;
      expect((await conductor.resume(f.request)).status).toBe("REFUSED");
      expect(checkedPhases).toEqual(["START", "SCOPE", "SCOPE"]);
      expect(f.driver.calls.map(({ phase }) => phase)).toEqual(["SCOPE"]);
      expect(await f.startedRecords("SCENE")).toEqual([]);
      expect(f.actorRun).not.toHaveBeenCalled();
    } finally {
      await host.stop();
    }
  });

  for (const phase of phasesExceptStart) {
    it(`can resume the exact ${phase} reservation after a refusal before send`, async () => {
      const f = fixture();
      useFixtureAdmission();
      const host = await f.bind();
      const invokeOnce = PrivateRunner.prototype.invokeOnce;
      const scopeOrScene = vi
        .spyOn(PrivateRunner.prototype, "invokeOnce")
        .mockImplementation(function (this: PrivateRunner, capability, request, beforeSend) {
          return request.phase === phase
            ? Promise.resolve({ status: "REFUSED", reason: "fixture refused before send" })
            : invokeOnce.call(this, capability, request, beforeSend);
        });
      const actor =
        phase === "ACTOR"
          ? vi
              .spyOn(MsActorRunner.prototype, "dispatch")
              .mockResolvedValueOnce({ status: "REFUSED", reason: "fixture refused before send" })
          : undefined;
      try {
        expect((await f.enrol().start(f.request)).status).toBe("REFUSED");
        expect(f.driver.calls.length + f.actorRun.mock.calls.length).toBe(
          phasesExceptStart.indexOf(phase),
        );
        scopeOrScene.mockRestore();
        actor?.mockRestore();
        expect((await f.enrol().resume(f.request)).status).toBe("B2");
        expect(f.driver.calls.map(({ phase }) => phase)).toEqual(["SCOPE", "SCENE"]);
        expect(f.actorRun).toHaveBeenCalledTimes(1);
      } finally {
        await host.stop();
      }
    });

    it.each(["before", "after"] as const)(
      `reconciles ${phase} loss at its %s response commit without another send`,
      async (cut) => {
        const f = fixture();
        const interrupted = interruptResponse(phase, cut);
        const host = await f.bind();
        try {
          expect((await f.enrol().start(f.request)).status).toBe("PARKED_UNKNOWN");
          expect(interrupted()).toBe(true);
          const prove = vi.fn<SetupContinuityPort["prove"]>(async ({ operation }) =>
            operation.phase === phase ? "unproven" : "proved",
          );
          expect((await f.enrol({ continuity: { prove } }).resume(f.request)).status).toBe("B2");
          expect(prove.mock.calls.some(([context]) => context.operation.phase === phase)).toBe(
            false,
          );
          expect(f.driver.calls.map(({ phase }) => phase)).toEqual(["SCOPE", "SCENE"]);
          expect(f.actorRun).toHaveBeenCalledTimes(1);
        } finally {
          await host.stop();
        }
      },
    );

    it.each(["corruption", "total loss"] as const)(
      `parks ${phase} after outbox %s with zero resends`,
      async (cut) => {
        const f = fixture();
        const interrupted = interruptResponse(phase, "before");
        const host = await f.bind();
        try {
          expect((await f.enrol().start(f.request)).status).toBe("PARKED_UNKNOWN");
          expect(interrupted()).toBe(true);
          const lane = join(f.outboxDir, phase === "ACTOR" ? "ms-actor-outbox" : "runner-outbox");
          if (cut === "total loss") rmSync(lane, { recursive: true });
          else for (const file of readdirSync(lane)) writeFileSync(join(lane, file), "malformed");
          const sends = f.driver.calls.length + f.actorRun.mock.calls.length;
          const continuity: SetupContinuityPort = { prove: async () => "unproven" };
          expect((await f.enrol({ continuity }).resume(f.request)).status).toBe("PARKED_UNKNOWN");
          expect(f.driver.calls.length + f.actorRun.mock.calls.length).toBe(sends);
        } finally {
          await host.stop();
        }
      },
    );

    it.each(["no-result", "non-qualifying"] as const)(
      `recovers ${phase} with a retained %s outcome and zero resends`,
      async (kind) => {
        const f = fixture({ phase, kind });
        useFixtureAdmission();
        const host = await f.bind();
        const status = kind === "no-result" ? "PARKED_UNKNOWN" : "TERMINAL";
        try {
          expect((await f.enrol().start(f.request)).status).toBe(status);
          const sends = f.driver.calls.length + f.actorRun.mock.calls.length;
          expect(sends).toBe(phasesExceptStart.indexOf(phase) + 1);
          const markers = await f.startedRecords(phase);
          expect(markers).toHaveLength(1);
          expect((await f.enrol().resume(f.request)).status).toBe(status);
          expect(await f.startedRecords(phase)).toEqual(markers);
          expect(f.driver.calls.length + f.actorRun.mock.calls.length).toBe(sends);
        } finally {
          await host.stop();
        }
      },
    );
  }

  it("parks a contended verified revision-0 package and cleanly resumes after releasing the writer lock", async () => {
    const f = fixture();
    useFixtureAdmission();
    expect(await f.selection.create(f.record)).toBe("CREATED");
    mkdirSync(f.request.campaignDir, { mode: 0o700 });
    const held = await must(
      CanonicalCampaign.create(f.request.campaignDir, {
        campaignId: f.request.campaignId,
        msActorBinding: f.binding,
      }),
    );
    try {
      expect((await f.enrol().resume(f.request)).status).toBe("PARKED_UNKNOWN");
      expect(f.driver.calls).toEqual([]);
      expect(f.actorRun).not.toHaveBeenCalled();
    } finally {
      await held.close();
    }
    const host = await f.bind();
    try {
      expect((await f.enrol().resume(f.request)).status).toBe("B2");
    } finally {
      await host.stop();
    }
  });

  it("recovers from every committed revision through B2 with one send per phase", async () => {
    const f = fixture();
    let interruptAt = 1;
    const cuts: number[] = [];
    useFixtureAdmission(({ store }, dir) => {
      if (dir !== f.request.campaignDir) return;
      const original = store.commit.bind(store);
      vi.spyOn(store, "commit").mockImplementation(async (group) => {
        if (cuts.includes(interruptAt))
          return fail("UNKNOWN_OUTCOME", "fixture interruption persists");
        const result = await original(group);
        if (result.ok && !result.value.replayed && result.value.receipt.revision === interruptAt) {
          cuts.push(interruptAt);
          return fail("UNKNOWN_OUTCOME", "fixture acknowledgement was lost after a durable write");
        }
        return result;
      });
    });
    const host = await f.bind();
    try {
      for (; interruptAt <= 20; interruptAt++) {
        const conductor = f.enrol();
        const result = await (interruptAt === 1
          ? conductor.start(f.request)
          : conductor.resume(f.request));
        expect(result.status, `cut ${interruptAt}`).not.toBe("B2");
        expect(cuts.at(-1)).toBe(interruptAt);
        const campaign = await f.open();
        try {
          expect(campaign.store.head().revision).toBe(interruptAt);
        } finally {
          await campaign.close();
        }
      }
      expect(await f.enrol().resume(f.request)).toEqual({ status: "B2" });
      expect(f.driver.calls.map(({ phase }) => phase)).toEqual(["SCOPE", "SCENE"]);
      expect(f.actorRun).toHaveBeenCalledTimes(1);
    } finally {
      await host.stop();
    }
  });

  it("RESIDUAL: strict create sees ALREADY_EXISTS after ordinary writes win the locality interleaving", async () => {
    const f = fixture();
    const ordinaryWorld = CanonicalCampaign.prototype.establishWorld;
    let publish!: () => void;
    let arrived!: () => void;
    const continueSelection = new Promise<void>((resolve) => {
      publish = resolve;
    });
    const atPublication = new Promise<void>((resolve) => {
      arrived = resolve;
    });
    const originalCreate = CanonicalCampaign.create;
    const createResults: string[] = [];
    const creation = vi
      .spyOn(CanonicalCampaign, "create")
      .mockImplementation(async (dir, params) => {
        const result = await originalCreate.call(CanonicalCampaign, dir, params);
        if (params.msActorBinding) createResults.push(result.ok ? "CREATED" : result.error.code);
        return result;
      });
    const selectionFs = {
      ...nodeFs,
      async createExclusive(path: string, data: string) {
        arrived();
        await continueSelection;
        await nodeFs.createExclusive(path, data);
      },
    };
    const strict = f.enrol({ selectionFs }).start(f.request);
    await atPublication;
    let bytes: Buffer | undefined;
    vi.spyOn(CanonicalCampaign.prototype, "establishWorld").mockImplementation(async function (
      this: CanonicalCampaign,
      input,
    ) {
      if (existsSync(join(f.request.campaignDir, "manifest.json")) && bytes === undefined) {
        publish();
        expect((await strict).status).toBe("PARKED_UNKNOWN");
        bytes = readFileSync(join(f.slot, readdirSync(f.slot)[0]!));
      }
      return ordinaryWorld.call(this, input);
    });
    const ordinary = await establish(
      { campaignDir: f.request.campaignDir, operatorDir: `${f.request.campaignDir}.operator` },
      f.request.locality.setupFile,
    );
    expect(ordinary.result.status).toBe("LOCALITY_READY");
    expect(createResults).toEqual(["ALREADY_EXISTS"]);
    expect(readFileSync(join(f.slot, readdirSync(f.slot)[0]!))).toEqual(bytes);
    expect(f.driver.calls).toEqual([]);
    expect(f.actorRun).not.toHaveBeenCalled();

    const different = {
      ...f.request,
      original: { ...f.request.original, authenticated_setup_request_id: "fixture:other-s2-setup" },
    };
    expect((await f.enrol().resume(different)).status).toBe("REFUSED");
    creation.mockRestore();
    useFixtureAdmission();
    const host = await f.bind();
    try {
      const continuity: SetupContinuityPort = { prove: async () => "unproven" };
      expect((await f.enrol({ continuity }).resume(f.request)).status).toBe("PARKED_UNKNOWN");
      const campaign = await f.open();
      try {
        expect(campaign.store.getFact(pcExistenceContractKey(PC_ID))).toBeDefined();
        expect(inspectMsFenceView(campaign.store.canonicalState())?.input).not.toBeNull();
      } finally {
        await campaign.close();
      }
    } finally {
      await host.stop();
    }
    expect(readFileSync(join(f.slot, readdirSync(f.slot)[0]!))).toEqual(bytes);
    expect(f.driver.calls).toEqual([]);
    expect(f.actorRun).not.toHaveBeenCalled();
  });
});
