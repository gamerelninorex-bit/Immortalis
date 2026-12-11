import { randomBytes } from "node:crypto";
import {
  chmodSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import {
  EXISTING_ACTOR_HANDOVER,
  InitialSetupInputSchema,
  OWNER_WORLD_STATE,
  pcExistenceContractKey,
  PROTOCOL_OP_READ_CURRENT_OBSERVATION_GLANCE,
  worldActorCouplingKey,
  worldLocusKey,
  worldProfileKey,
  type PlayerCharacterBinding,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  fixtureMsCanonicalAdmission,
  inspectMsFenceView,
  msContextManifestHash,
  resolveKey,
  sha256Bytes,
} from "@immortalis/engine";
import { bindHost, MsActorRunner, PrivateRunner, runCli } from "@immortalis/operator";
import {
  delegatedSelection,
  delegatingScope,
  FIXTURE_SETUP_MESSAGE,
  FixtureEvidenceVerifier,
  generateFixtureRunnerKeys,
  ScriptedIsolatedDriver,
} from "@immortalis/testkit";
import {
  captureOriginalObservation,
  ensurePlayerViewBinding,
} from "../../apps/phone/src/recovery.ts";
import { loadConfig } from "../../apps/phone/src/config.ts";
import * as characterOwner from "../../packages/operator/src/original-pc.ts";
import * as locusOwner from "../../packages/operator/src/original-pc-locus.ts";
import { readPlayerViewGlance } from "../../packages/operator/src/player-view.ts";
import { refereeDir } from "../../packages/operator/src/referee-exchange.ts";
import { issueReviewEvidence } from "../../packages/operator/src/review-evidence.ts";
import { defaultOperatorDir } from "../../packages/operator/src/session.ts";
import {
  StrictSetupConductor,
  type ResolveStrictOpeningReview,
  type StrictOpeningReview,
  type StrictSetupRequest,
} from "../../packages/operator/src/strict-setup-conductor.ts";
import {
  StrictSetupSelectionStore,
  strictSetupHostTupleHash,
} from "../../packages/operator/src/strict-setup-selection.ts";
import { PLAYER, REFEREE } from "../support/chat-client.ts";
import {
  freshDirs,
  LOCALITY_CAMPAIGN,
  LOCUS_ID,
  setupDoc,
  WORLD_ID,
  writeSetup,
} from "../support/locality.ts";
import { observationPolicy, observe, PC_WORDS, redScene } from "../support/observation.ts";
import { authorArgs, HOST_ID, PC_ID, startScriptedHost, WORDS } from "../support/original-pc.ts";
import { locusArgs } from "../support/original-pc-locus.ts";
import { must } from "../support/temporal.ts";
import { snapshotDir, tempDir } from "../support/tmp.ts";

afterEach(() => vi.restoreAllMocks());

async function openingFixture(cut: "B2" | "pre-B2") {
  const { campaignDir } = freshDirs();
  const dirs = { campaignDir, operatorDir: defaultOperatorDir(campaignDir) };
  mkdirSync(dirs.operatorDir, { mode: 0o700, recursive: true });
  const stateDir = dirs.operatorDir;
  const keys = generateFixtureRunnerKeys();
  const outboxDir = tempDir();
  const macKey = randomBytes(32);
  const selectionMacKey = randomBytes(32);
  const chronologyMacKey = randomBytes(32);
  const defaultEnrollment = { selectionMacKey, chronologyMacKey };
  const driver = new ScriptedIsolatedDriver({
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
  });
  const run = vi.fn(async ({ producerInput }: { producerInput: Uint8Array }) => {
    const { task_id } = JSON.parse(Buffer.from(producerInput).toString()) as { task_id: string };
    return {
      raw: Buffer.from(JSON.stringify({ kind: "CONFIRM_INDEX", task_id, constraint_index: 0 })),
      context_manifest_hash: msContextManifestHash(sha256Bytes(producerInput)),
    };
  });
  const verifier = new FixtureEvidenceVerifier();
  const enrol = () =>
    new StrictSetupConductor({
      verifier,
      continuity: {
        prove: async ({ operation }) =>
          cut === "pre-B2" && operation.phase === "SCOPE" ? "unproven" : "proved",
      },
      selectionMacKey,
      chronologyMacKey,
      runners: {
        private: new PrivateRunner({ ...keys, driver, outboxDir, macKey }),
        actor: new MsActorRunner({
          ...keys,
          outboxDir,
          macKey,
          driver: { driver_id: driver.driver_id, config_hash: driver.config_hash, run },
        }),
      },
    });
  const message = `${FIXTURE_SETUP_MESSAGE} ${PC_WORDS.presence}`;
  const author = verifier.authoredEvidence({ message, request_ref: "fixture:s3-original-source" });
  const approvals = vi.fn<StrictSetupRequest["locality"]["review"]>(async ({ verb, subject }) =>
    issueReviewEvidence(verb, subject),
  );
  const setting = setupDoc();
  redScene()(setting);
  const request: StrictSetupRequest = {
    campaignDir: dirs.campaignDir,
    campaignId: LOCALITY_CAMPAIGN,
    locality: { setupFile: writeSetup(setting), review: approvals },
    character: {
      pcId: PC_ID,
      worldId: WORLD_ID,
      locusId: LOCUS_ID,
      draft: {
        identity: WORDS.identityFinal,
        contact: { kind: "CONTACT_ANCHOR", surfaces: [WORDS.contact] },
        embodiment: PC_WORDS.embodiment,
        continuity: WORDS.continuity,
        exceptions: [],
        open: [],
        possessions: [WORDS.possession],
      },
      review: approvals,
    },
    original: {
      client: author.client,
      oauth_grant: author.oauth_grant,
      authenticated_setup_request_id: "fixture:s3-setup",
      message,
      author,
      chronology: {
        capture_ref: "fixture:s3-capture",
        grade: author.grade,
        declares_one_si_second_per_unit: true,
        authored: { statement: "SYNTHETIC FIXTURE: first light", unit: "seconds", value: 0 },
        source: {
          method_id: author.method_id,
          client: author.client,
          oauth_grant: author.oauth_grant,
          request_ref: author.request_ref,
          original_message_hash: author.original_message_hash,
          attestation_hash: author.proof_hash,
        },
      },
    },
  };
  const create = CanonicalCampaign.create.bind(CanonicalCampaign);
  const open = CanonicalCampaign.open.bind(CanonicalCampaign);
  const { campaignId } = request;
  const source = {
    author,
    campaignId,
    pcId: PC_ID,
    worldId: WORLD_ID,
    locusId: LOCUS_ID,
    presence: PC_WORDS.presence,
  };
  vi.spyOn(CanonicalCampaign, "create").mockImplementation((dir, options) =>
    create(
      dir,
      dir === campaignDir && options.msActorBinding
        ? {
            ...options,
            testkitFixtureAdmission: fixtureMsCanonicalAdmission(options.msActorBinding),
          }
        : options,
    ),
  );
  // Only replace admission for this fixture and only after a real enrolled create has supplied its tuple.
  let fixtureAdmission: ReturnType<typeof fixtureMsCanonicalAdmission> | undefined;
  vi.spyOn(CanonicalCampaign, "open").mockImplementation((dir, options) => {
    if (dir !== campaignDir) return open(dir, options);
    if (options?.msActorBinding)
      fixtureAdmission ??= fixtureMsCanonicalAdmission(options.msActorBinding);
    return open(
      dir,
      fixtureAdmission ? { ...options, testkitFixtureAdmission: fixtureAdmission } : options,
    );
  });
  await must(
    bindHost({
      stateDir,
      campaignId,
      hostId: HOST_ID,
      operatorUid: process.getuid!(),
      operations: [
        "I002_CLASSIFY",
        "IR_NATIVE_COMPATIBILITY",
        "IR_PHYSICAL_PLACEMENT",
        "F014D_DIRECT_PERCEPTION",
      ],
    }),
  );
  const host = startScriptedHost(dirs, observationPolicy());
  try {
    if (cut === "B2") {
      expect(await enrol().start(request)).toEqual({ status: "B2" });
    } else {
      expect((await enrol().start(request)).status).toBe("PARKED_UNKNOWN");
    }
    expect(approvals.mock.calls.map(([r]) => r.verb)).toEqual([
      "establish-locality",
      "keep-character",
    ]);
  } catch (error) {
    await host.stop();
    throw error;
  }

  // Fixture adapter for the already accepted native entry. No human approval is added here.
  const review = vi.fn<StrictOpeningReview["review"]>(async (received) => {
    expect(JSON.parse(received.subject)).toMatchObject({
      campaign_id: campaignId,
      pc_id: PC_ID,
      world_id: WORLD_ID,
      locus_id: LOCUS_ID,
      statement: PC_WORDS.presence,
    });
    return issueReviewEvidence(received.verb, received.subject);
  });
  const accepted = { client: author.client, oauthGrant: author.oauth_grant, source, review };
  const sameGrant: ResolveStrictOpeningReview = async () => accepted;
  const journal = () => readFileSync(join(campaignDir, "journal.jsonl"), "utf8");
  const facts = async () => {
    const campaign = await must(CanonicalCampaign.open(campaignDir));
    try {
      expect(campaign.verify()).toEqual([]);
      return campaign.store
        .listFacts()
        .map((fact) => ({
          key: fact.key,
          kind: resolveKey(fact.key)?.kind.id,
          revision: campaign.store.lookupReceipt(fact.provenance.intent_id)!.revision,
        }))
        .sort((left, right) => left.revision - right.revision);
    } finally {
      await campaign.close();
    }
  };
  return {
    dirs,
    request,
    approvals,
    accepted,
    review,
    sameGrant,
    host,
    enrol,
    defaultEnrollment,
    journal,
    facts,
    driver,
    run,
  };
}

const parkedAtB2 = () => openingFixture("B2");

it("continues after B2 and a PLACE restart with the same accepted review, then uses the existing first-look route", async () => {
  const f = await parkedAtB2();
  try {
    const before = await f.facts();
    expect(
      await f
        .enrol()
        .completeOpening(f.request, async (stage) => (stage === "PLACE" ? f.accepted : null)),
    ).toEqual({ status: "REVIEW_BLOCKED" });
    const placed = await f.facts();
    expect(placed.slice(before.length).map((fact) => fact.kind)).toEqual([
      "referee_decision",
      "pc_standing_instruction_ledger_head",
      "pc_standing_instruction_ledger_version",
      "player_character_binding",
    ]);
    expect(await f.enrol().completeOpening(f.request, f.sameGrant)).toEqual({
      status: "LOCUS_ESTABLISHED",
    });
    expect((await f.facts()).slice(placed.length).map((fact) => fact.kind)).toEqual([
      "referee_decision",
      "world_pc_locus_custody",
    ]);
    const placedHistory = f.journal();
    expect(await f.enrol().completeOpening(f.request, f.sameGrant)).toEqual({
      status: "LOCUS_ESTABLISHED",
    });
    expect(f.journal()).toBe(placedHistory);
    expect(f.review.mock.calls.map(([r]) => r.verb)).toEqual([
      "place-character",
      "establish-character-locus",
    ]);
    expect(f.approvals).toHaveBeenCalledTimes(2);
    expect(f.driver.calls.map(({ phase }) => phase)).toEqual(["SCOPE", "SCENE"]);
    expect(f.run).toHaveBeenCalledTimes(1);

    const configured = loadConfig({
      IMMORTALIS_CAMPAIGN_DIR: f.dirs.campaignDir,
      IMMORTALIS_CAMPAIGN_ID: LOCALITY_CAMPAIGN,
      IMMORTALIS_OPERATOR_DIR: f.dirs.operatorDir,
      IMMORTALIS_PLAYER_TOKEN: PLAYER,
      IMMORTALIS_REFEREE_TOKEN: REFEREE,
      IMMORTALIS_REFEREE_HOST_IDS: HOST_ID,
      IMMORTALIS_TRANSPORT: "insecure-loopback",
      IMMORTALIS_PUBLIC_URL: "http://127.0.0.1:3000",
      IMMORTALIS_PLAYER_VIEW_HOST_ID: "fixture-s3-view",
    });
    if (!configured.ok) throw new Error(configured.problems.join("; "));
    const config = configured.value;
    expect(await captureOriginalObservation(config)).toMatchObject({ pc_id: PC_ID });
    const view = await ensurePlayerViewBinding(config);
    expect(view).not.toBeNull();
    const glance = () =>
      readPlayerViewGlance(
        {
          campaignDir: f.dirs.campaignDir,
          campaignId: LOCALITY_CAMPAIGN,
          stateDir: f.dirs.operatorDir,
          hostId: view!.host,
          secret: readFileSync(view!.secretFile, "utf8").trim(),
        },
        { operation: PROTOCOL_OP_READ_CURRENT_OBSERVATION_GLANCE },
      );
    expect((await glance()).ok).toBe(false);
    const observation = await observe(f.dirs, undefined, {}, null);
    expect(observation.result.status, observation.result.details.join("\n")).toBe(
      "OBSERVATION_RECEIVED",
    );
    expect(await glance()).toMatchObject({ ok: true });
  } finally {
    await f.host.stop();
  }
});

it.each(["client", "oauthGrant"] as const)(
  "blocks a changed %s at both durable cuts before dispatch",
  async (key) => {
    const f = await parkedAtB2();
    try {
      const blocked = vi.fn<ResolveStrictOpeningReview>(async () => ({
        ...f.accepted,
        [key]: "fixture:different",
      }));
      const assertRefusal = async () => {
        const before = f.journal();
        const answered = [...f.host.answered];
        expect(await f.enrol().completeOpening(f.request, blocked)).toEqual({
          status: "REVIEW_BLOCKED",
        });
        expect(f.journal()).toBe(before);
        expect(f.host.answered).toEqual(answered);
      };
      await assertRefusal();
      expect(blocked.mock.calls).toEqual([["PLACE"]]);
      expect(
        await f
          .enrol()
          .completeOpening(f.request, async (stage) =>
            stage === "PLACE" ? f.accepted : { ...f.accepted, [key]: "fixture:different" },
          ),
      ).toEqual({ status: "REVIEW_BLOCKED" });
      blocked.mockClear();
      await assertRefusal();
      expect(blocked.mock.calls).toEqual([["LOCUS"]]);
      expect(f.review.mock.calls.map(([r]) => r.verb)).toEqual(["place-character"]);
      expect(await f.enrol().completeOpening(f.request, f.sameGrant)).toEqual({
        status: "LOCUS_ESTABLISHED",
      });
    } finally {
      await f.host.stop();
    }
  },
);

it("opens no typed fallback from the bare conductor or ordinary operator entries on a strict campaign", async () => {
  const f = await parkedAtB2();
  try {
    const before = f.journal();
    const output = vi.fn<(text: string) => void>();
    const ask = vi.fn(async () => {
      throw new Error("typed fallback");
    });
    const terminal = { say: output, ask, close: () => undefined };
    expect(await f.enrol().completeOpening(f.request)).toEqual({ status: "REVIEW_BLOCKED" });
    for (const args of [authorArgs(f.dirs), locusArgs(f.dirs)])
      expect(await runCli(args, { terminal, out: output })).not.toBe(0);
    expect(output.mock.calls.flat().join("\n")).not.toContain("To confirm");
    expect(ask).not.toHaveBeenCalled();
    expect(f.journal()).toBe(before);
  } finally {
    await f.host.stop();
  }
});

it("does not substitute a new authority when the grant changes during the PLACE ruling", async () => {
  const f = await parkedAtB2();
  try {
    const before = f.journal();
    const changed = vi
      .fn<ResolveStrictOpeningReview>()
      .mockResolvedValueOnce(f.accepted)
      .mockResolvedValue({ ...f.accepted, oauthGrant: "fixture:replacement-grant" });
    expect(await f.enrol().completeOpening(f.request, changed)).toEqual({
      status: "REVIEW_BLOCKED",
    });
    expect(changed.mock.calls).toEqual([["PLACE"], ["PLACE"]]);
    expect(f.review).not.toHaveBeenCalled();
    expect(f.journal()).toBe(before);
  } finally {
    await f.host.stop();
  }
});

type OpeningFixture = Awaited<ReturnType<typeof parkedAtB2>>;

async function expectNoOpeningActivity(
  f: OpeningFixture,
  attempt: () => ReturnType<StrictSetupConductor["completeOpening"]>,
  status: "REFUSED" | "UNAVAILABLE" | "REVIEW_BLOCKED",
) {
  const journal = f.journal();
  const answered = [...f.host.answered];
  const reviews = f.review.mock.calls.length;
  const approvals = f.approvals.mock.calls.length;
  expect((await attempt()).status).toBe(status);
  expect(f.journal()).toBe(journal);
  expect(f.host.answered).toEqual(answered);
  expect(f.review).toHaveBeenCalledTimes(reviews);
  expect(f.approvals).toHaveBeenCalledTimes(approvals);
}

async function parkAfterPlace(f: OpeningFixture) {
  expect(
    await f
      .enrol()
      .completeOpening(f.request, async (stage) => (stage === "PLACE" ? f.accepted : null)),
  ).toEqual({ status: "REVIEW_BLOCKED" });
  const facts = await f.facts();
  expect(facts.some((fact) => fact.kind === "player_character_binding")).toBe(true);
  expect(facts.some((fact) => fact.kind === "world_pc_locus_custody")).toBe(false);
}

it.each(["MISSING", "CORRUPT"] as const)(
  "refuses a %s selection at B2 before resolving a review",
  async (state) => {
    const f = await parkedAtB2();
    try {
      const dir = join(f.dirs.operatorDir, "strict-setup-selection");
      const records = readdirSync(dir).filter((file) => file.endsWith(".json"));
      expect(records).toHaveLength(1);
      const record = join(dir, records[0]!);
      if (state === "MISSING") unlinkSync(record);
      else writeFileSync(record, readFileSync(record).subarray(0, 15));

      const resolveReview = vi.fn(f.sameGrant);
      await expectNoOpeningActivity(
        f,
        () => f.enrol().completeOpening(f.request, resolveReview),
        "REFUSED",
      );
      // The owner guard would also refuse. Prove the conductor stops before reaching it.
      expect(resolveReview).not.toHaveBeenCalled();
    } finally {
      await f.host.stop();
    }
  },
);

it("reports UNAVAILABLE with production-default enrolment at B2", async () => {
  const f = await parkedAtB2();
  try {
    const conductor = new StrictSetupConductor(f.defaultEnrollment);
    const resolveReview = vi.fn(f.sameGrant);
    await expectNoOpeningActivity(
      f,
      () => conductor.completeOpening(f.request, resolveReview),
      "UNAVAILABLE",
    );
    expect(resolveReview).not.toHaveBeenCalled();
  } finally {
    await f.host.stop();
  }
});

it("refuses when the request chronology differs from the committed Input", async () => {
  const f = await parkedAtB2();
  try {
    const { original } = f.request;
    const { chronology } = original;
    const request = {
      ...f.request,
      original: {
        ...original,
        chronology: {
          ...chronology,
          authored: { ...chronology.authored, value: chronology.authored.value + 1 },
        },
      },
    };
    const resolveReview = vi.fn(f.sameGrant);
    await expectNoOpeningActivity(
      f,
      () => f.enrol().completeOpening(request, resolveReview),
      "REFUSED",
    );
    expect(resolveReview).not.toHaveBeenCalled();
  } finally {
    await f.host.stop();
  }
});

it("refuses when the existing binding differs in PC, world, locus or transition", async () => {
  const f = await parkedAtB2();
  try {
    await parkAfterPlace(f);
    const campaign = await must(CanonicalCampaign.open(f.dirs.campaignDir));
    let binding: ReturnType<CanonicalCampaign["binding"]>;
    try {
      binding = campaign.binding();
    } finally {
      await campaign.close();
    }
    if (!binding) throw new Error("PLACE must leave a committed binding");
    const { value } = binding;
    expect(value.transition.type).toBe("ACTIVATION");
    const otherPc = "fixture:other-pc";
    const otherWorld = "fixture:other-world";
    const otherLocus = "fixture:other-locus";
    const couplingKey = worldActorCouplingKey(PC_ID);
    const alternatives = {
      PC: {
        ...value,
        active_pc: { entity_id: otherPc, fact_key: pcExistenceContractKey(otherPc) },
      },
      world: {
        ...value,
        coupling: {
          ...value.coupling,
          world: { entity_id: otherWorld, fact_key: worldProfileKey(otherWorld) },
        },
      },
      locus: {
        ...value,
        coupling: {
          ...value.coupling,
          locus: { entity_id: otherLocus, fact_key: worldLocusKey(WORLD_ID, otherLocus) },
        },
      },
      transition: {
        ...value,
        transition: {
          type: EXISTING_ACTOR_HANDOVER,
          basis: { pinned_versions: { ...value.transition.basis.pinned_versions, coupling: 1 } },
        },
        intrinsic_authority_migration: [
          { owner: OWNER_WORLD_STATE, fact_key: couplingKey, version: 1 },
        ],
      },
    } satisfies Record<string, PlayerCharacterBinding>;

    for (const [field, value] of Object.entries(alternatives)) {
      // Vary just the conductor's binding read. The B2 Input and committed journal stay real.
      const readBinding = vi.spyOn(CanonicalCampaign.prototype, "binding").mockReturnValueOnce({
        ...binding,
        value,
      });
      const resolveReview = vi.fn(f.sameGrant);
      try {
        await expectNoOpeningActivity(
          f,
          () => f.enrol().completeOpening(f.request, resolveReview),
          "REFUSED",
        );
        expect(readBinding, field).toHaveBeenCalledTimes(1);
        expect(resolveReview, field).not.toHaveBeenCalled();
      } finally {
        readBinding.mockRestore();
      }
    }
  } finally {
    await f.host.stop();
  }
});

it("blocks a LOCUS review whose presence differs from the bound statement", async () => {
  const f = await parkedAtB2();
  try {
    await parkAfterPlace(f);
    const resolveReview = vi.fn<ResolveStrictOpeningReview>(async () => ({
      ...f.accepted,
      source: { ...f.accepted.source, presence: `${PC_WORDS.presence} I am standing.` },
    }));
    await expectNoOpeningActivity(
      f,
      () => f.enrol().completeOpening(f.request, resolveReview),
      "REVIEW_BLOCKED",
    );
    expect(resolveReview.mock.calls).toEqual([["LOCUS"]]);
  } finally {
    await f.host.stop();
  }
});

it("refuses an authenticated selection with committed Input before B2", async () => {
  const f = await openingFixture("pre-B2");
  try {
    const campaign = await must(CanonicalCampaign.open(f.dirs.campaignDir));
    try {
      expect(campaign.verify()).toEqual([]);
      const view = inspectMsFenceView(campaign.store.canonicalState());
      if (!view?.input) throw new Error("the pre-B2 fixture must hold a verified MS Input");
      expect(view.released).toBe(false);
      const input = InitialSetupInputSchema.parse(
        campaign.store.getFact(view.input.fact_key)?.value,
      );
      const selections = new StrictSetupSelectionStore(
        f.dirs.campaignDir,
        f.defaultEnrollment.selectionMacKey,
      );
      expect(
        (
          await selections.read({
            campaign_id: f.request.campaignId,
            setup_id: input.setup_id,
            route: "MS",
            host_tuple_hash: strictSetupHostTupleHash(input.runner),
          })
        ).state,
      ).toBe("VALID");
    } finally {
      await campaign.close();
    }

    const resolveReview = vi.fn(f.sameGrant);
    await expectNoOpeningActivity(
      f,
      () => f.enrol().completeOpening(f.request, resolveReview),
      "REFUSED",
    );
    expect(resolveReview).not.toHaveBeenCalled();
  } finally {
    await f.host.stop();
  }
});

async function expectReviewBlockedBeforeOwners(
  f: OpeningFixture,
  resolveReview: ResolveStrictOpeningReview,
) {
  const tasks = join(
    refereeDir({ stateDir: f.dirs.operatorDir, campaignId: f.request.campaignId }),
    "tasks",
  );
  const before = snapshotDir(tasks);
  const place = vi.spyOn(characterOwner, "authorCharacter");
  const locus = vi.spyOn(locusOwner, "establishCharacterLocus");
  const resolve = vi.fn(resolveReview);

  await expectNoOpeningActivity(
    f,
    () => f.enrol().completeOpening(f.request, resolve),
    "REVIEW_BLOCKED",
  );
  expect(resolve.mock.calls).toEqual([["PLACE"]]);
  expect(snapshotDir(tasks)).toEqual(before);
  // Neither owner's terminal or referee path was entered.
  expect(place).not.toHaveBeenCalled();
  expect(locus).not.toHaveBeenCalled();
}

it.each(["author", "campaignId", "pcId", "worldId", "locusId"] as const)(
  "blocks a foreign accepted-source %s with the original client and grant",
  async (field) => {
    const f = await parkedAtB2();
    try {
      const foreign =
        field === "author"
          ? { ...f.accepted.source.author, request_ref: "fixture:foreign-source" }
          : `fixture:foreign-${field}`;
      await expectReviewBlockedBeforeOwners(f, async () => ({
        ...f.accepted,
        source: { ...f.accepted.source, [field]: foreign },
      }));
    } finally {
      await f.host.stop();
    }
  },
);

it("blocks a noncanonical accepted presence before calling either owner", async () => {
  const f = await parkedAtB2();
  try {
    await expectReviewBlockedBeforeOwners(f, async () => ({
      ...f.accepted,
      source: { ...f.accepted.source, presence: `${PC_WORDS.presence} ` },
    }));
  } finally {
    await f.host.stop();
  }
});

it.each(["foreign chronology source", "group-writable campaign"] as const)(
  "refuses a %s before opening the campaign",
  async (caseName) => {
    const f = await parkedAtB2();
    try {
      let request = f.request;
      if (caseName === "group-writable campaign") {
        chmodSync(f.dirs.campaignDir, 0o720);
      } else {
        const { original } = request;
        const { chronology } = original;
        request = {
          ...request,
          original: {
            ...original,
            chronology: {
              ...chronology,
              source: { ...chronology.source, request_ref: "fixture:foreign-chronology" },
            },
          },
        };
      }
      const opens = vi.mocked(CanonicalCampaign.open).mock.calls.length;
      const resolveReview = vi.fn(f.sameGrant);
      await expectNoOpeningActivity(
        f,
        () => f.enrol().completeOpening(request, resolveReview),
        "REFUSED",
      );
      expect(CanonicalCampaign.open).toHaveBeenCalledTimes(opens);
      expect(resolveReview).not.toHaveBeenCalled();
    } finally {
      if (caseName === "group-writable campaign") chmodSync(f.dirs.campaignDir, 0o700);
      await f.host.stop();
    }
  },
);

it.each([
  ["PLACE", "verb"],
  ["PLACE", "subject"],
  ["LOCUS", "verb"],
  ["LOCUS", "subject"],
] as const)(
  "%s blocks returned review evidence with the wrong %s before publishing owner facts",
  async (stage, field) => {
    const f = await parkedAtB2();
    try {
      if (stage === "LOCUS") await parkAfterPlace(f);
      const expectedVerb = stage === "PLACE" ? "place-character" : "establish-character-locus";
      const wrongVerb = stage === "PLACE" ? "establish-character-locus" : "place-character";
      const journal = f.journal();
      const facts = await f.facts();
      const approvals = f.approvals.mock.calls.length;
      const review = vi.fn<StrictOpeningReview["review"]>(async ({ verb, subject }) =>
        issueReviewEvidence(
          field === "verb" ? wrongVerb : verb,
          field === "subject" ? JSON.stringify({ campaign_id: "fixture:foreign-review" }) : subject,
        ),
      );
      const result = await f
        .enrol()
        .completeOpening(f.request, async () => ({ ...f.accepted, review }));
      expect(review).toHaveBeenCalledTimes(1);
      expect(review.mock.calls[0]?.[0].verb).toBe(expectedVerb);
      expect(f.approvals).toHaveBeenCalledTimes(approvals);
      expect(f.journal()).toBe(journal);
      expect(await f.facts()).toEqual(facts);
      // The retained owner's refusal keeps the journal clean even if this status mapping is removed.
      expect(result.status).toBe("REVIEW_BLOCKED");
    } finally {
      await f.host.stop();
    }
  },
);
