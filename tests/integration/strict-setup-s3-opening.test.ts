import { InitialSetupService } from "@immortalis/operator";
import { fixtureRelayEvidenceVerifier } from "../../packages/operator/src/relay-evidence.ts";
import {
  CampaignCore,
  emptyState,
  entryHash,
} from "../../packages/engine/src/commit/campaign-core.ts";
import { CHECKPOINT_INTERVAL } from "../../packages/engine/src/persistence/checkpoint-package.ts";
import * as engine from "@immortalis/engine";
import { CANONICAL_OWNER_REGISTRY, storeBindings } from "@immortalis/engine";
import { randomBytes } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import {
  BUILD_SPEC_IDENTITY,
  PLAYER_CHARACTER_BINDING_KEY,
  worldSetupClosureKey,
  TEMPORAL_ORIGIN_KEY,
  TemporalOriginSchema,
  type JournalEntry,
  EXISTING_ACTOR_HANDOVER,
  InitialSetupInputSchema,
  OWNER_WORLD_STATE,
  pcExistenceContractKey,
  PROTOCOL_OP_READ_CURRENT_OBSERVATION_GLANCE,
  worldActorCouplingKey,
  worldCorridorIntervalKey,
  worldCorridorKey,
  worldLocusKey,
  worldProfileKey,
  type PlayerCharacterBinding,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  canonicalAdmission,
  legacyContractAdmission,
  fixtureMsCanonicalAdmission,
  fixtureMsRelayAdmission,
  fixtureRelayReceiptView,
  FIXTURE_RELAY_METHOD,
  INITIAL_SETUP_INPUT_MS_V3_RELAY_V2_RULE,
  INITIAL_SETUP_INPUT_MS_V3_CHRONOLOGY_V2_RULE,
  INITIAL_SETUP_INPUT_V9_CHRONOLOGY_V2_RULE,
  inspectMsFenceView,
  msContextManifestHash,
  nodeFs,
  resolveKey,
  sha256Bytes,
  sha256Canonical,
} from "@immortalis/engine";
import { MsSetupPublisher } from "../../packages/engine/src/ms-setup/publisher.ts";
import { bindHost, MsActorRunner, PrivateRunner, runCli } from "@immortalis/operator";
import {
  delegatedSelection,
  delegatingScope,
  FIXTURE_SETUP_MESSAGE,
  FixtureEvidenceVerifier,
  FixtureRelayReceiptCustody,
  fixtureRelaySigner,
  generateFixtureRunnerKeys,
  ScriptedIsolatedDriver,
  SYNTH_EXTENSION,
  syntheticSourceGroup,
} from "@immortalis/testkit";
import {
  captureOriginalObservation,
  ensurePlayerViewBinding,
} from "../../apps/phone/src/recovery.ts";
import { loadConfig } from "../../apps/phone/src/config.ts";
import { createPhoneServer } from "../../apps/phone/src/server.ts";
import * as characterOwner from "../../packages/operator/src/original-pc.ts";
import * as locusOwner from "../../packages/operator/src/original-pc-locus.ts";
import { readPlayerViewGlance } from "../../packages/operator/src/player-view.ts";
import { refereeDir } from "../../packages/operator/src/referee-exchange.ts";
import { issueReviewEvidence } from "../../packages/operator/src/review-evidence.ts";
import {
  relayCaptureContext,
  UnavailableEvidenceVerifier,
} from "../../packages/operator/src/chronology-capture.ts";
import { additionalLocalityId } from "../../packages/operator/src/additional-locality.ts";
import { ProtectedStore } from "../../packages/operator/src/protected-store.ts";
import { relayRequestBinding } from "../../packages/operator/src/relay-evidence.ts";
import { defaultOperatorDir } from "../../packages/operator/src/session.ts";
import {
  StrictSetupConductor,
  type ResolveStrictOpeningReview,
  type StrictOpeningReview,
  type StrictSetupRequest,
  type StrictSetupEnrollment,
} from "../../packages/operator/src/strict-setup-conductor.ts";
import {
  StrictSetupSelectionStore,
  strictSetupHostTupleHash,
} from "../../packages/operator/src/strict-setup-selection.ts";
import { Chat, chatConfig, PLAYER, REFEREE } from "../support/chat-client.ts";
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
import {
  localityArgs,
  localityDoc,
  NEW_LOCUS_ID,
  NEW_SOURCE_KEY,
  writeLocality,
} from "../support/additional-locality.ts";
import { scriptedTerminal } from "../support/operator.ts";
import { corridorArgs, CORRIDOR_STATEMENT_TEXT, writeCorridor } from "../support/corridor.ts";
import { must } from "../support/temporal.ts";
import { snapshotDir, tempDir } from "../support/tmp.ts";

afterEach(() => vi.restoreAllMocks());

async function openingFixture(
  cut: "B2" | "pre-B2" | "relay-restarts" | "pre-input" | "pre-presence" | "fresh",
  relay = false,
) {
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
  const signer = fixtureRelaySigner(LOCALITY_CAMPAIGN);
  let retained: readonly (readonly [string, string])[] = [];
  let verifierBytes: typeof retained | undefined;
  let allowActor = cut !== "relay-restarts";
  const enrol = (overrides?: Partial<StrictSetupEnrollment>) =>
    new StrictSetupConductor({
      verifier: relay
        ? fixtureRelayEvidenceVerifier(
            signer.trust,
            new FixtureRelayReceiptCustody(verifierBytes ?? retained),
          )
        : verifier,
      continuity: {
        prove: async ({ operation }) =>
          (cut === "pre-B2" && operation.phase === "SCOPE") ||
          (!allowActor && operation.phase === "ACTOR")
            ? "unproven"
            : "proved",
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
      ...overrides,
    });
  const message = `${FIXTURE_SETUP_MESSAGE} ${PC_WORDS.presence}`;
  let author = verifier.authoredEvidence({ message, request_ref: "fixture:s3-original-source" });
  const approvals = vi.fn<StrictSetupRequest["locality"]["review"]>(async ({ verb, subject }) =>
    issueReviewEvidence(verb, subject),
  );
  const setting = setupDoc();
  redScene()(setting);
  let request: StrictSetupRequest = {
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
  if (relay) {
    const original = { ...request.original, relayRequestRef: author.request_ref };
    const context = relayCaptureContext(
      relayRequestBinding(LOCALITY_CAMPAIGN, "MS", original),
      original.chronology,
    );
    if (!context) throw new Error("missing fixture relay context");
    const issued = signer.issue(context);
    retained = [[issued.hash, issued.bytes]];
    author = { ...author, method_id: FIXTURE_RELAY_METHOD, proof_hash: issued.hash };
    request = {
      ...request,
      original: {
        ...original,
        author,
        chronology: {
          ...original.chronology,
          source: {
            ...original.chronology.source,
            method_id: author.method_id,
            attestation_hash: issued.hash,
          },
        },
      },
    };
  }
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
  let enrolled: NonNullable<Parameters<typeof fixtureMsCanonicalAdmission>[0]> | undefined;
  let ordinaryAdmission: ReturnType<typeof fixtureMsCanonicalAdmission> | undefined;
  const fixture = (binding: NonNullable<typeof enrolled>) =>
    relay
      ? fixtureMsRelayAdmission(
          binding,
          fixtureRelayReceiptView(signer.trust, new FixtureRelayReceiptCustody(retained).entries()),
        )
      : (ordinaryAdmission ??= fixtureMsCanonicalAdmission(binding));
  vi.spyOn(CanonicalCampaign, "create").mockImplementation((dir, options) =>
    create(
      dir,
      dir === campaignDir && options.msActorBinding
        ? {
            ...options,
            testkitFixtureAdmission: fixture(options.msActorBinding),
            ...(relay ? { extension: SYNTH_EXTENSION } : {}),
          }
        : options,
    ),
  );
  // Only replace admission for this fixture and only after a real enrolled create has supplied its tuple.
  vi.spyOn(CanonicalCampaign, "open").mockImplementation((dir, options) => {
    if (dir !== campaignDir) return open(dir, options);
    enrolled ??= options?.msActorBinding;
    return open(
      dir,
      enrolled
        ? {
            ...options,
            testkitFixtureAdmission: fixture(enrolled),
            ...(relay ? { extension: SYNTH_EXTENSION } : {}),
          }
        : options,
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
  const adjudicate = vi.fn(observationPolicy());
  const host = startScriptedHost(dirs, adjudicate);
  try {
    if (cut === "relay-restarts") {
      const log = () =>
        readFileSync(join(campaignDir, "journal.jsonl"), "utf8")
          .trim()
          .split("\n")
          .map((line): JournalEntry => JSON.parse(line));
      const relayInputs = () =>
        log().filter(
          ({ group }) => group.rule.clause === INITIAL_SETUP_INPUT_MS_V3_RELAY_V2_RULE.clause,
        );
      verifierBytes = [];
      expect((await enrol().start(request)).status).toBe("UNAVAILABLE");
      expect(existsSync(join(campaignDir, "manifest.json"))).toBe(false);
      verifierBytes = undefined;

      const early = vi
        .spyOn(InitialSetupService.prototype, "intake")
        .mockResolvedValueOnce({ status: "REFUSED", message: "T1 restart before Input" });
      try {
        expect((await enrol().start(request)).status).toBe("REFUSED");
      } finally {
        early.mockRestore();
      }
      expect(relayInputs()).toEqual([]);
      const held = vi.spyOn(InitialSetupService.prototype, "advance").mockResolvedValueOnce({
        status: "HOLD",
        setup_id: "fixture:held",
        message: "T1 restart after Input",
      });
      try {
        expect((await enrol().resume(request)).status).toBe("REFUSED");
      } finally {
        held.mockRestore();
      }
      const input = relayInputs();
      expect(input).toHaveLength(1);
      expect(driver.calls).toHaveLength(0);
      expect((await enrol().resume(request)).status).toBe("PARKED_UNKNOWN");
      expect(driver.calls.map(({ phase }) => phase)).toEqual(["SCOPE", "SCENE"]);
      expect(
        log()
          .flatMap(({ group }) => group.writes)
          .some(({ key }) => resolveKey(key)?.kind.id === "initial_locality_completion"),
      ).toBe(true);
      expect(run).not.toHaveBeenCalled();
      allowActor = true;
      expect((await enrol().resume(request)).status).toBe("B2");
      expect(driver.calls.map(({ phase }) => phase)).toEqual(["SCOPE", "SCENE"]);
      expect(relayInputs()).toEqual(input);
    } else if (cut === "pre-input") {
      const pause = vi.spyOn(InitialSetupService.prototype, "intake").mockResolvedValueOnce({
        status: "REFUSED",
        message: "test interruption before Input",
      });
      try {
        expect((await enrol().start(request)).status).toBe("REFUSED");
        expect(pause).toHaveBeenCalledTimes(1);
      } finally {
        pause.mockRestore();
      }
    } else if (cut === "pre-presence") {
      const pause = vi.spyOn(MsSetupPublisher.prototype, "presence").mockImplementationOnce(() => {
        throw new Error("test interruption before actor presence");
      });
      try {
        expect((await enrol().start(request)).status).toBe("PARKED_UNKNOWN");
        expect(pause).toHaveBeenCalledTimes(1);
      } finally {
        pause.mockRestore();
      }
    } else if (cut === "B2") {
      expect(await enrol().start(request)).toEqual({ status: "B2" });
    } else if (cut !== "fresh") {
      expect((await enrol().start(request)).status).toBe("PARKED_UNKNOWN");
    }
    expect(approvals.mock.calls.map(([r]) => r.verb)).toEqual(
      cut === "fresh" ? [] : ["establish-locality", "keep-character"],
    );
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
    adjudicate,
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
    open,
    relayAdmission: () => must(Promise.resolve(storeBindings(SYNTH_EXTENSION, fixture(enrolled!)))),
    dropEngineProof() {
      retained = [];
    },
    useMissingOperatorProof() {
      verifierBytes = [];
    },
    restoreOperatorProof() {
      verifierBytes = undefined;
    },
  };
}

const parkedAtB2 = () => openingFixture("B2");

const AUTHOR_SLOT = "opaque:s1-c-distinctive-reservation-01";
const s1cDoc = () => ({
  format: "immortalis-setup-author-link",
  format_version: 1,
  campaign_id: LOCALITY_CAMPAIGN,
  world_id: WORLD_ID,
  pc_id: PC_ID,
  reserved_id: AUTHOR_SLOT,
  place: { world_id: WORLD_ID, locus_id: NEW_LOCUS_ID },
  source: {
    world_id: WORLD_ID,
    locus_id: NEW_LOCUS_ID,
    additional_locality_id: additionalLocalityId(LOCALITY_CAMPAIGN, localityDoc()),
  },
});
const s1cDir = (f: Awaited<ReturnType<typeof openingFixture>>) =>
  join(f.dirs.operatorDir, "setup-author-links");
const s1cFile = (doc = s1cDoc()) => {
  const file = join(tempDir(), "author-link.json");
  writeFileSync(file, JSON.stringify(doc), { mode: 0o600 });
  return file;
};
const s1cRead = (f: Awaited<ReturnType<typeof openingFixture>>) =>
  new ProtectedStore({
    dir: s1cDir(f),
    format: "immortalis-setup-author-link-store",
    macKey: f.defaultEnrollment.selectionMacKey,
  }).get(JSON.stringify([LOCALITY_CAMPAIGN, PC_ID]));

it.each([false, true])(
  "S1-c starts at zero owner writes and seals one receipt (relay=%s)",
  async (relay) => {
    const f = await openingFixture("fresh", relay);
    try {
      const file = s1cFile();
      const terminal = scriptedTerminal((challenge) => {
        expect(f.journal()).toBe("");
        expect(f.approvals).not.toHaveBeenCalled();
        return challenge;
      });
      const receiptAtIntake = vi.spyOn(InitialSetupService.prototype, "intake");
      const started = await f.enrol().start(f.request, { file, terminal });
      expect(terminal.asked()).toBe(1);
      expect(readdirSync(s1cDir(f))).toHaveLength(1);
      const held = await must(s1cRead(f));
      const input = f
        .journal()
        .trim()
        .split("\n")
        .flatMap((line) => {
          const entry = JSON.parse(line) as JournalEntry;
          return entry.group.writes.flatMap((write) => {
            const parsed = InitialSetupInputSchema.safeParse(write.value);
            return parsed.success ? [parsed.data] : [];
          });
        })[0]!;
      const subject = {
        verb: "retain-setup-author-link",
        link: s1cDoc(),
        setup_id: input.setup_id,
        proof_hash: input.author.proof_hash,
      };
      expect(held).toEqual({
        ...subject,
        link_hash: sha256Canonical(subject.link),
        subject_hash: sha256Canonical(subject),
      });
      expect(receiptAtIntake).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(receiptAtIntake.mock.calls)).not.toContain(AUTHOR_SLOT);
      expect(f.approvals.mock.calls.map(([{ verb }]) => verb)).toEqual([
        "establish-locality",
        "keep-character",
      ]);
      const mirror = f.approvals.mock.calls[1]![0].shown.join("\n");
      expect(mirror).toContain("CHARACTER MIRROR");
      expect(mirror).toContain(WORDS.possession);
      expect(mirror).not.toContain(AUTHOR_SLOT);
      expect(JSON.stringify(f.approvals.mock.calls)).not.toContain(AUTHOR_SLOT);
      const classifications = f.adjudicate.mock.calls.filter(
        ([task]) => task["operation"] === "I002_CLASSIFY",
      );
      expect(classifications).toHaveLength(1);
      const task = classifications[0]![0];
      expect(task["context"].candidate).toContainEqual(
        expect.objectContaining({ slot: "possession", text: WORDS.possession }),
      );
      expect(JSON.stringify(task)).not.toContain(AUTHOR_SLOT);
      expect(f.driver.calls.map(({ phase }) => phase)).toEqual(["SCOPE", "SCENE"]);
      for (const { instructions, producerInput } of f.driver.calls) {
        expect(instructions).not.toContain(AUTHOR_SLOT);
        expect(Buffer.from(producerInput).toString("utf8")).not.toContain(AUTHOR_SLOT);
      }
      expect(f.run).toHaveBeenCalledTimes(1);
      const actorInput = Buffer.from(f.run.mock.calls[0]![0].producerInput).toString("utf8");
      expect(JSON.parse(actorInput)).toMatchObject({
        task_id: expect.any(String),
        data: { campaign_id: LOCALITY_CAMPAIGN, constraint_index: 0 },
      });
      expect(actorInput).not.toContain(AUTHOR_SLOT);
      expect(started).toEqual({ status: "B2" });
      expect(input.setup_message).not.toContain(AUTHOR_SLOT);
      expect(f.journal()).not.toContain(AUTHOR_SLOT);
      expect((await f.facts()).map(({ kind }) => kind)).not.toContain("setup_author_link");
      expect(await f.enrol().completeOpening(f.request, f.sameGrant)).toEqual({
        status: "LOCUS_ESTABLISHED",
      });
      expect(f.review.mock.calls.map(([{ verb }]) => verb)).toEqual([
        "place-character",
        "establish-character-locus",
      ]);
      expect(JSON.stringify(f.review.mock.calls)).not.toContain(AUTHOR_SLOT);
      expect(f.journal()).not.toContain(AUTHOR_SLOT);
      if (!relay) {
        const config = await chatConfig({ ...f.dirs, campaignId: LOCALITY_CAMPAIGN });
        const app = createPhoneServer(config);
        try {
          const port = await app.listen();
          const chat = new Chat(`http://127.0.0.1:${port}`);
          expect((await chat.link("player", { player: PLAYER })).ok).toBe(true);
          await chat.init({ elicitation: {} });
          for (const tool of ["original_character_status", "collection_setup_status"]) {
            const status = await chat.call(tool);
            expect(status.isError).toBe(false);
            expect(status.data).toBeDefined();
            expect(status.text).not.toContain(AUTHOR_SLOT);
            expect(status.elicited).toEqual([]);
          }
        } finally {
          await app.close();
        }
      }
    } finally {
      await f.host.stop();
    }
  },
);

it.each(["refuses", "unavailable", "errors"] as const)(
  "S1-c leaves zero prompts and records when matching setup proof %s",
  async (kind) => {
    const f = await openingFixture("pre-input");
    try {
      const verifier = {
        tier: "T1_DOUBLE" as const,
        verifyOriginalMessage: vi.fn(async () => {
          if (kind === "errors") throw new Error("test verifier error");
          if (kind === "unavailable")
            return UnavailableEvidenceVerifier.verifyOriginalMessage({
              ...f.request.original.author,
              attestation_hash: f.request.original.author.proof_hash,
              message_hash: f.request.original.author.original_message_hash!,
            });
          return false;
        }),
      };
      const terminal = scriptedTerminal();
      const journal = f.journal();
      const intake = vi.spyOn(InitialSetupService.prototype, "intake");
      expect(
        (await f.enrol({ verifier }).resume(f.request, { file: s1cFile(), terminal })).status,
      ).toBe("REFUSED");
      expect(verifier.verifyOriginalMessage).toHaveBeenCalledTimes(1);
      expect(intake).not.toHaveBeenCalled();
      expect(terminal.asked()).toBe(0);
      expect(f.journal()).toBe(journal);
      expect(await must(s1cRead(f))).toBeNull();
      if (kind === "refuses") {
        intake.mockRestore();
        expect(await f.enrol().resume(f.request)).toEqual({ status: "B2" });
        expect(await must(s1cRead(f))).toBeNull();
      }
    } finally {
      await f.host.stop();
    }
  },
);

it.each([
  "campaign",
  "world",
  "PC",
  "place and source world together",
  "source world alone",
  "source place",
  "setup id",
  "original message",
  "selection",
  "unenrolled",
])("S1-c refuses wrong %s before prompting or writing", async (kind) => {
  const f = await openingFixture("pre-input");
  try {
    const doc = s1cDoc();
    let request = f.request;
    if (kind === "campaign") doc.campaign_id += "-other";
    if (kind === "world") doc.world_id += "-other";
    if (kind === "PC") doc.pc_id += "-other";
    if (kind === "place and source world together") {
      doc.place.world_id += "-other";
      doc.source.world_id = doc.place.world_id;
    }
    if (kind === "source world alone") doc.source.world_id += "-other";
    if (kind === "source place") doc.source.locus_id += "-other";
    if (kind === "setup id")
      request = {
        ...request,
        original: { ...request.original, authenticated_setup_request_id: "fixture:other-setup" },
      };
    if (kind === "original message")
      request = {
        ...request,
        original: { ...request.original, message: "different original message" },
      };
    if (kind === "selection") {
      const dir = join(f.dirs.operatorDir, "strict-setup-selection");
      writeFileSync(join(dir, readdirSync(dir)[0]!), "{}");
    }
    const conductor = f.enrol(
      kind === "unenrolled" ? { verifier: UnavailableEvidenceVerifier } : undefined,
    );
    const terminal = scriptedTerminal("confirm");
    const journal = f.journal();
    expect((await conductor.resume(request, { file: s1cFile(doc), terminal })).status).toBe(
      kind === "unenrolled" ? "UNAVAILABLE" : "REFUSED",
    );
    expect(terminal.asked()).toBe(0);
    expect(f.journal()).toBe(journal);
    expect(await must(s1cRead(f))).toBeNull();
  } finally {
    await f.host.stop();
  }
});

it("S1-c rejects a relay request when its existing context proof is unavailable", async () => {
  const f = await openingFixture("pre-input", true);
  try {
    f.useMissingOperatorProof();
    const terminal = scriptedTerminal();
    const journal = f.journal();
    expect((await f.enrol().resume(f.request, { file: s1cFile(), terminal })).status).toBe(
      "REFUSED",
    );
    expect(terminal.asked()).toBe(0);
    expect(await must(s1cRead(f))).toBeNull();
    expect(f.journal()).toBe(journal);
  } finally {
    await f.host.stop();
  }
});

it("S1-c refuses relay chronology after accepting relay input authorship", async () => {
  const f = await openingFixture("pre-input", true);
  try {
    const verify = engine.verifyRelayReceipt;
    const verdicts: [Parameters<typeof verify>[4], boolean][] = [];
    vi.spyOn(engine, "verifyRelayReceipt").mockImplementation((...args) => {
      const role = args[4];
      const accepted = role === "INPUT_AUTHOR" && verify(...args);
      verdicts.push([role, accepted]);
      return accepted;
    });
    const terminal = scriptedTerminal("confirm");
    const journal = f.journal();
    const result = await f.enrol().resume(f.request, { file: s1cFile(), terminal });
    expect(verdicts).toEqual([
      ["INPUT_AUTHOR", true],
      ["CHRONOLOGY_CAPTURE", false],
    ]);
    expect(result.status).toBe("REFUSED");
    expect(terminal.asked()).toBe(0);
    expect(await must(s1cRead(f))).toBeNull();
    expect(f.journal()).toBe(journal);
  } finally {
    await f.host.stop();
  }
});

it("S1-c recovers the original receipt read-only before Input, after Input, and after binding", async () => {
  const f = await openingFixture("pre-input");
  try {
    const file = s1cFile();
    const pause = vi.spyOn(InitialSetupService.prototype, "intake").mockResolvedValueOnce({
      status: "REFUSED",
      message: "pause after S1-c retention",
    });
    const journal = f.journal();
    const facts = await f.facts();
    expect(
      (await f.enrol().resume(f.request, { file, terminal: scriptedTerminal("confirm") })).status,
    ).toBe("REFUSED");
    pause.mockRestore();
    expect(f.journal()).toBe(journal);
    expect(await f.facts()).toEqual(facts);
    const receipt = await must(s1cRead(f));
    expect(receipt).not.toBeNull();
    const checkRetry = async () => {
      const before = f.journal();
      const terminal = scriptedTerminal();
      expect(await f.enrol().start(f.request, { file, terminal })).toEqual({
        status: "AUTHOR_LINK_RETAINED",
        receipt,
      });
      for (const doc of [
        { ...s1cDoc(), reserved_id: "different:second-reservation" },
        { ...s1cDoc(), source: { ...s1cDoc().source, additional_locality_id: "b".repeat(32) } },
      ]) {
        expect((await f.enrol().resume(f.request, { file: s1cFile(doc), terminal })).status).toBe(
          "REFUSED",
        );
      }
      expect(await must(s1cRead(f))).toEqual(receipt);
      expect(terminal.asked()).toBe(0);
      expect(f.journal()).toBe(before);
    };
    await checkRetry();
    expect(await f.enrol().resume(f.request)).toEqual({ status: "B2" });
    await checkRetry();
    expect(await f.enrol().completeOpening(f.request, f.sameGrant)).toEqual({
      status: "LOCUS_ESTABLISHED",
    });
    await checkRetry();
  } finally {
    await f.host.stop();
  }
});

it("S1-c refuses fresh writes after Input and after PC binding with no retained slot", async () => {
  const f = await openingFixture("B2");
  try {
    const terminal = scriptedTerminal();
    const file = s1cFile();
    const refuse = async () => {
      const before = f.journal();
      expect((await f.enrol().resume(f.request, { file, terminal })).status).toBe("REFUSED");
      expect(terminal.asked()).toBe(0);
      expect(f.journal()).toBe(before);
      expect(await must(s1cRead(f))).toBeNull();
    };
    await refuse();
    expect(await f.enrol().completeOpening(f.request, f.sameGrant)).toEqual({
      status: "LOCUS_ESTABLISHED",
    });
    await refuse();
  } finally {
    await f.host.stop();
  }
});

it.each(["reply lost", "corrupt", "foreign"])(
  "S1-c does not rewrite a receipt after %s",
  async (kind) => {
    const f = await openingFixture("pre-input");
    try {
      const file = s1cFile();
      const journal = f.journal();
      const fs = {
        ...nodeFs,
        async createExclusive(path: string, data: string) {
          await nodeFs.createExclusive(path, data);
          if (path.startsWith(s1cDir(f))) throw new Error("reply lost after durability");
        },
      };
      expect(
        (
          await f
            .enrol({ selectionFs: fs })
            .resume(f.request, { file, terminal: scriptedTerminal("confirm") })
        ).status,
      ).toBe("PARKED_UNKNOWN");
      const path = join(s1cDir(f), readdirSync(s1cDir(f))[0]!);
      const receipt = await must(s1cRead(f));
      if (kind === "corrupt") writeFileSync(path, "{}");
      if (kind === "foreign") {
        unlinkSync(path);
        const foreignStore = new ProtectedStore({
          dir: s1cDir(f),
          format: "immortalis-setup-author-link-store",
          macKey: Buffer.alloc(32, 7),
        });
        await must(foreignStore.create(JSON.stringify([LOCALITY_CAMPAIGN, PC_ID]), receipt));
      }
      const bytes = readFileSync(path);
      const terminal = scriptedTerminal();
      const retry = await f.enrol().resume(f.request, { file, terminal });
      if (kind === "reply lost") expect(retry).toEqual({ status: "AUTHOR_LINK_RETAINED", receipt });
      else expect(retry.status).toBe("REFUSED");
      expect(terminal.asked()).toBe(0);
      expect(readFileSync(path)).toEqual(bytes);
      expect(f.journal()).toBe(journal);
    } finally {
      await f.host.stop();
    }
  },
);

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

it("SET-1-R1 simulated receipt custody reopens the strict Input and B2 and completes opening once", async () => {
  const f = await openingFixture("relay-restarts", true);
  try {
    const before = f.journal();
    expect((await f.enrol().resume(f.request)).status).toBe("B2");
    expect(f.journal()).toBe(before);
    expect(f.run).toHaveBeenCalledTimes(1);

    const current = await must(CanonicalCampaign.open(f.dirs.campaignDir, { audit: true }));
    try {
      const cut = inspectMsFenceView(current.store.canonicalState());
      expect(current.store.getFact(cut!.input!.fact_key)?.provenance.rule).toEqual(
        INITIAL_SETUP_INPUT_MS_V3_RELAY_V2_RULE,
      );
    } finally {
      await current.close();
    }
    const ordinary = await f.open(f.dirs.campaignDir, { audit: true });
    expect(ordinary.ok).toBe(false);

    f.useMissingOperatorProof();
    expect((await f.enrol().resume(f.request)).status).toBe("REFUSED");
    const review = vi.fn(f.sameGrant);
    expect((await f.enrol().completeOpening(f.request, review)).status).toBe("REFUSED");
    expect(review).not.toHaveBeenCalled();
    f.restoreOperatorProof();

    for (const original of [
      { ...f.request.original, relayRequestRef: "fixture:other-transport-request" },
      { ...f.request.original, authenticated_setup_request_id: "fixture:other-setup-request" },
      { ...f.request.original, client: "fixture:other-client" },
      { ...f.request.original, oauth_grant: "fixture:other-grant" },
    ])
      expect((await f.enrol().resume({ ...f.request, original })).status).toBe("REFUSED");
    expect(f.journal()).toBe(before);

    expect((await f.enrol().completeOpening(f.request, f.sameGrant)).status).toBe(
      "LOCUS_ESTABLISHED",
    );
    const complete = f.journal();
    expect((await f.enrol().completeOpening(f.request, f.sameGrant)).status).toBe(
      "LOCUS_ESTABLISHED",
    );
    expect(f.journal()).toBe(complete);
    expect(f.run).toHaveBeenCalledTimes(1);
    const entries: JournalEntry[] = complete
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    const relayEntry = entries.find(
      (entry) => entry.group.rule.clause === INITIAL_SETUP_INPUT_MS_V3_RELAY_V2_RULE.clause,
    )!;
    const wrapped = await f.relayAdmission();
    const replay = new CampaignCore({
      campaignId: f.request.campaignId,
      specLockSha256: BUILD_SPEC_IDENTITY.spec_lock_sha256,
      owners: wrapped.owners,
      admission: wrapped.admission,
      state: emptyState(f.request.campaignId),
      headSha256: entries[0]!.prev_sha256,
    });
    for (const item of entries.slice(0, relayEntry.revision - 1))
      expect(replay.replay(item).ok).toBe(true);
    const write = relayEntry.group.writes[0]!;
    const input = InitialSetupInputSchema.parse(write.value);
    const bogusHash = "0".repeat(64);
    for (const group of [
      { ...relayEntry.group, rule: INITIAL_SETUP_INPUT_MS_V3_CHRONOLOGY_V2_RULE },
      { ...relayEntry.group, rule: INITIAL_SETUP_INPUT_V9_CHRONOLOGY_V2_RULE },
      {
        ...relayEntry.group,
        rule: { ...relayEntry.group.rule, native_pin: "2026-12-12T14:58:33.351Z" },
      },
      ...[
        {
          ...input,
          author: { ...input.author, proof_hash: bogusHash },
          chronology: {
            ...input.chronology,
            source: { ...input.chronology.source, attestation_hash: bogusHash },
          },
        },
        { ...input, author: { ...input.author, method_id: "fixture:another-method" } },
      ].map((value) => ({ ...relayEntry.group, writes: [{ ...write, value }] })),
    ]) {
      expect(replay.prepare(group)).toMatchObject({
        ok: false,
        error: { code: "AUTHORITY_DENIED", details: { reason: "RELAY_RECEIPT" } },
      });
      const altered = { ...relayEntry, group };
      expect(replay.replay({ ...altered, entry_sha256: entryHash(altered) })).toMatchObject({
        ok: false,
        error: { message: "entry is not a valid transition: AUTHORITY_DENIED" },
      });
    }
    const originEntry = entries.find(({ group }) =>
      group.writes.some(({ key }) => key === TEMPORAL_ORIGIN_KEY),
    )!;
    for (const item of entries.slice(relayEntry.revision - 1, originEntry.revision - 1))
      expect(replay.replay(item).ok).toBe(true);
    const origin = TemporalOriginSchema.parse(
      originEntry.group.writes.find(({ key }) => key === TEMPORAL_ORIGIN_KEY)!.value,
    );
    expect(origin.governing.input).toEqual({ fact_key: write.key, version: 1 });
    for (const value of [
      {
        ...origin,
        governing: { ...origin.governing, input: { ...origin.governing.input, version: 2 } },
      },
      { ...origin, chronology: { ...origin.chronology, method_id: "fixture:another-method" } },
    ]) {
      const group = {
        ...originEntry.group,
        writes: originEntry.group.writes.map((w) =>
          w.key === TEMPORAL_ORIGIN_KEY ? { ...w, value } : w,
        ),
      };
      expect(replay.prepare(group)).toMatchObject({
        ok: false,
        error: { code: "VALUE_INVALID" },
      });
      const altered = { ...originEntry, group };
      expect(replay.replay({ ...altered, entry_sha256: entryHash(altered) })).toMatchObject({
        ok: false,
        error: { message: expect.stringMatching(/VALUE_INVALID/) },
      });
    }
    expect(replay.replay(originEntry).ok).toBe(true);

    const unboundExtension = await must(Promise.resolve(storeBindings(SYNTH_EXTENSION)));
    for (const admission of [
      undefined,
      unboundExtension.admission,
      legacyContractAdmission(canonicalAdmission),
    ]) {
      const core = new CampaignCore({
        campaignId: f.request.campaignId,
        specLockSha256: BUILD_SPEC_IDENTITY.spec_lock_sha256,
        owners: CANONICAL_OWNER_REGISTRY,
        state: emptyState(f.request.campaignId),
        headSha256: entries[0]!.prev_sha256,
        ...(admission ? { admission } : {}),
      });
      expect(core.prepare(relayEntry.group)).toMatchObject({
        ok: false,
        error: { code: "AUTHORITY_DENIED", details: { reason: "RELAY_RECEIPT" } },
      });
      if (!admission) {
        for (const entry of entries.slice(0, relayEntry.revision - 1))
          expect(core.replay(entry).ok).toBe(true);
        expect(core.replay(relayEntry)).toMatchObject({
          ok: false,
          error: { message: "entry is not a valid transition: AUTHORITY_DENIED" },
        });
      }
    }
    const filling = await must(CanonicalCampaign.open(f.dirs.campaignDir));
    try {
      const outstanding = CHECKPOINT_INTERVAL - filling.store.head().revision;
      for (let i = 0; i < outstanding; i++)
        await must(filling.store.commit(syntheticSourceGroup(f.request.campaignId, i, { i }, i)));
      expect(filling.store.head().revision).toBe(CHECKPOINT_INTERVAL);
    } finally {
      await filling.close();
    }
    const checkpointed = f.journal();
    const warm = await must(CanonicalCampaign.open(f.dirs.campaignDir));
    await warm.close();
    f.dropEngineProof();
    expect(await CanonicalCampaign.open(f.dirs.campaignDir)).toMatchObject({
      ok: false,
      error: { code: "REPLAY_MISMATCH" },
    });
    expect((await CanonicalCampaign.open(f.dirs.campaignDir, { audit: true })).ok).toBe(false);
    expect(f.journal()).toBe(checkpointed);
  } finally {
    await f.host.stop();
  }
});

async function auditDestination(f: OpeningFixture) {
  const campaign = await must(CanonicalCampaign.open(f.dirs.campaignDir, { audit: true }));
  try {
    expect(campaign.verify()).toEqual([]);
    const cut = inspectMsFenceView(campaign.store.canonicalState());
    return {
      cut,
      facts: campaign.store.listFacts(),
      revision: campaign.store.head().revision,
      existence: campaign.store.getFact(pcExistenceContractKey(PC_ID)),
      binding: campaign.store.getFact(PLAYER_CHARACTER_BINDING_KEY),
      closure: campaign.store.getFact(worldSetupClosureKey(WORLD_ID)),
      origin: campaign.store.getFact(TEMPORAL_ORIGIN_KEY),
      locus: campaign.locus(WORLD_ID, NEW_LOCUS_ID)?.fact,
      source: campaign.sourceCondition(WORLD_ID, NEW_SOURCE_KEY)?.fact,
    };
  } finally {
    await campaign.close();
  }
}

it("S1-W adds only the destination facts after B2 and reopens under the same enrolled admission", async () => {
  const f = await openingFixture("B2", true);
  try {
    const before = await auditDestination(f);
    const journal = f.journal();
    const file = writeLocality(localityDoc());
    expect(before.cut).toMatchObject({ hasMs: true, released: true });
    expect(before.existence).toBeDefined();
    expect(before.binding).toBeUndefined();
    expect(before.closure).toBeDefined();
    expect(before.origin).toBeDefined();

    const ordinary = scriptedTerminal("confirm");
    const output: string[] = [];
    expect(
      await runCli(localityArgs(f.dirs, file), {
        terminal: ordinary,
        out: (line) => output.push(line),
      }),
    ).toBe(3);
    expect(output).toContain("STATUS SESSION_UNAVAILABLE");
    expect(ordinary.asked()).toBe(0);

    const changedRequest = {
      ...f.request,
      character: { ...f.request.character, pcId: "different-pc" },
    };
    expect((await f.enrol().establishDestination(changedRequest, file, ordinary)).status).toBe(
      "SESSION_UNAVAILABLE",
    );
    expect(ordinary.asked()).toBe(0);
    expect(f.journal()).toBe(journal);

    const opening = vi.mocked(CanonicalCampaign.open);
    opening.mockClear();
    const terminal = scriptedTerminal("confirm");
    const result = await f.enrol().establishDestination(f.request, file, terminal);
    expect(result.status).toBe("ADDITIONAL_LOCALITY_READY");
    expect(terminal.asked()).toBe(1);
    const opens = opening.mock.calls.filter(([dir]) => dir === f.dirs.campaignDir);
    expect(opens).toHaveLength(2);
    expect(opens[0]?.[1]?.msActorBinding).toBeDefined();
    expect(opens[1]?.[1]?.msActorBinding).toEqual(opens[0]?.[1]?.msActorBinding);

    const after = await auditDestination(f);
    expect(f.journal().startsWith(journal)).toBe(true);
    expect(after.revision).toBe(before.revision + 2);
    expect(
      after.facts.filter(({ key }) => key !== after.locus?.key && key !== after.source?.key),
    ).toEqual(before.facts);
    expect(after.locus?.version).toBe(1);
    expect(after.source?.version).toBe(1);
    expect(after.binding).toBeUndefined();

    expect(
      await f
        .enrol()
        .completeOpening(f.request, async (stage) => (stage === "PLACE" ? f.accepted : null)),
    ).toEqual({ status: "REVIEW_BLOCKED" });
    expect((await auditDestination(f)).binding).toBeDefined();

    const boundJournal = f.journal();
    const different = localityDoc();
    different.locus.locus_id += "-second";
    different.source.locus_id = different.locus.locus_id;
    different.source.source_key += "-second";
    const later = scriptedTerminal();
    expect(
      (await f.enrol().establishDestination(f.request, writeLocality(different), later)).status,
    ).toBe("PRE_PLAY_CLOSED");
    expect((await f.enrol().establishDestination(f.request, file, later)).status).toBe(
      "ADDITIONAL_LOCALITY_READY",
    );
    expect(later.asked()).toBe(0);
    expect(f.journal()).toBe(boundJournal);
  } finally {
    await f.host.stop();
  }
});

it.each(["pre-input", "pre-B2", "pre-presence"] as const)(
  "S1-W refuses at %s without touching the strict journal",
  async (cut) => {
    const f = await openingFixture(cut, true);
    try {
      const held = await auditDestination(f);
      expect(held.existence).toBeDefined();
      expect(held.binding).toBeUndefined();
      expect(held.cut).toMatchObject({ hasMs: cut !== "pre-input", released: false });
      if (cut === "pre-presence") {
        expect(held.closure).toBeDefined();
        expect(held.origin).toBeDefined();
        expect(
          held.facts.some(({ key }) => resolveKey(key)?.kind.id === "actor_physical_presence"),
        ).toBe(false);
      }

      const journal = f.journal();
      const file = writeLocality(localityDoc());
      const terminal = scriptedTerminal("confirm");
      const output: string[] = [];
      expect(
        await runCli(localityArgs(f.dirs, file), {
          terminal,
          out: (line) => output.push(line),
        }),
      ).toBe(3);
      expect(output).toContain("STATUS SESSION_UNAVAILABLE");
      expect((await f.enrol().establishDestination(f.request, file, terminal)).status).toBe(
        "SESSION_UNAVAILABLE",
      );
      expect(
        (
          await f
            .enrol()
            .establishCorridorWithInterval(f.request, writeCorridor(intervalDoc()), terminal)
        ).status,
      ).toBe("SESSION_UNAVAILABLE");
      expect(terminal.asked()).toBe(0);
      expect(f.journal()).toBe(journal);
      if (cut !== "pre-B2") {
        expect((await f.enrol().resume(f.request)).status).toBe("B2");
        expect((await f.enrol().establishDestination(f.request, file, terminal)).status).toBe(
          "ADDITIONAL_LOCALITY_READY",
        );
      }
    } finally {
      await f.host.stop();
    }
  },
);

it.each(["locus", "source"] as const)(
  "S1-W recovers the same proposal after interruption following the durable %s",
  async (cut) => {
    const f = await openingFixture("B2", true);
    try {
      const before = await auditDestination(f);
      const journal = f.journal();
      const file = writeLocality(localityDoc());
      const terminal = scriptedTerminal("confirm");
      const interrupted = await f.enrol().establishDestination(f.request, file, {
        ...terminal,
        say(line) {
          terminal.say(line);
          if (line.startsWith(`PROGRESS ${cut} COMMITTED `))
            throw new Error("test interruption after a durable publication");
        },
      });
      expect(interrupted.status).toBe("ADDITIONAL_LOCALITY_OUTCOME_UNKNOWN");
      const partial = await auditDestination(f);
      expect(partial.locus?.version).toBe(1);
      expect(partial.source?.version).toBe(cut === "source" ? 1 : undefined);
      expect(partial.revision).toBe(before.revision + (cut === "source" ? 2 : 1));

      const retry = scriptedTerminal(...(cut === "locus" ? (["confirm"] as const) : []));
      expect((await f.enrol().establishDestination(f.request, file, retry)).status).toBe(
        "ADDITIONAL_LOCALITY_READY",
      );
      expect(retry.asked()).toBe(cut === "locus" ? 1 : 0);
      if (cut === "locus") expect(retry.said).toContain("  to commit, in this order: source");
      const completed = await auditDestination(f);
      expect(completed.locus).toEqual(partial.locus);
      expect(completed.source?.version).toBe(1);
      expect(completed.revision).toBe(before.revision + 2);
      expect(f.journal().startsWith(journal)).toBe(true);
    } finally {
      await f.host.stop();
    }
  },
);

const intervalDoc = () => ({
  format: "immortalis-corridor-with-interval",
  format_version: 1,
  corridor: {
    world_id: WORLD_ID,
    from_locus_id: LOCUS_ID,
    to_locus_id: NEW_LOCUS_ID,
    statement: CORRIDOR_STATEMENT_TEXT,
  },
  interval: { amount: 7, unit: "seconds" },
});

async function addIntervalDestination(f: OpeningFixture, suffix = "") {
  const doc = localityDoc();
  doc.locus.locus_id += suffix;
  doc.source.locus_id += suffix;
  doc.source.source_key += suffix;
  expect(
    (
      await f
        .enrol()
        .establishDestination(f.request, writeLocality(doc), scriptedTerminal("confirm"))
    ).status,
  ).toBe("ADDITIONAL_LOCALITY_READY");
}

it("S1-b excludes ordinary v1 on strict selection, then commits one fully confirmed pair and audits it", async () => {
  const f = await openingFixture("B2", true);
  try {
    await addIntervalDestination(f);
    const before = await auditDestination(f);
    const prefix = f.journal();
    expect(before.cut?.released).toBe(true);
    expect(before.existence).toBeDefined();
    expect(before.binding).toBeUndefined();
    expect(before.origin).toBeDefined();
    expect(before.locus).toBeDefined();

    const doc = intervalDoc();
    const ordinary = scriptedTerminal("confirm");
    const output: string[] = [];
    expect(
      await runCli(
        corridorArgs(
          f.dirs,
          writeCorridor({
            format: "immortalis-corridor",
            format_version: 1,
            corridor: doc.corridor,
          }),
        ),
        { terminal: ordinary, out: (line) => output.push(line) },
      ),
    ).toBe(3);
    expect(output).toContain("STATUS SESSION_UNAVAILABLE");
    expect(ordinary.asked()).toBe(0);
    expect(f.journal()).toBe(prefix);

    const file = writeCorridor(doc);
    const terminal = scriptedTerminal("confirm");
    const changedRequest = {
      ...f.request,
      character: { ...f.request.character, pcId: "different-pc" },
    };
    expect(
      (await f.enrol().establishCorridorWithInterval(changedRequest, file, terminal)).status,
    ).toBe("SESSION_UNAVAILABLE");
    expect(terminal.asked()).toBe(0);

    const opening = vi.mocked(CanonicalCampaign.open);
    opening.mockClear();
    const review = vi.fn();
    const first = await f.enrol().establishCorridorWithInterval(f.request, file, {
      ...terminal,
      review,
    });
    if (first.status !== "CORRIDOR_INTERVAL_READY") throw new Error(JSON.stringify(first));
    expect(first.replayed).toBe(false);
    expect(terminal.asked()).toBe(1);
    expect(terminal.said).toContain(JSON.stringify(doc, null, 2));
    expect(review).not.toHaveBeenCalled();
    const opens = opening.mock.calls.filter(([dir]) => dir === f.dirs.campaignDir);
    expect(opens).toHaveLength(2);
    expect(opens[0]?.[1]?.msActorBinding).toBeDefined();
    expect(opens[1]?.[1]).toMatchObject({
      audit: true,
      msActorBinding: opens[0]?.[1]?.msActorBinding,
    });

    const journal = f.journal();
    expect(journal.startsWith(prefix)).toBe(true);
    const appended = journal.slice(prefix.length).trim().split("\n");
    expect(appended).toHaveLength(1);
    const entry = JSON.parse(appended[0]!) as JournalEntry;
    expect(entry.receipt).toEqual(first.receipt);
    const corridorKey = worldCorridorKey(WORLD_ID, LOCUS_ID, NEW_LOCUS_ID);
    const intervalKey = worldCorridorIntervalKey(WORLD_ID, LOCUS_ID, NEW_LOCUS_ID);
    expect(entry.group.writes.map(({ key }) => key).sort()).toEqual(
      [corridorKey, intervalKey].sort(),
    );
    const after = await auditDestination(f);
    expect(after.revision).toBe(before.revision + 1);
    expect(after.facts.filter(({ key }) => key !== corridorKey && key !== intervalKey)).toEqual(
      before.facts,
    );
    const topology = after.facts.find(({ key }) => key === corridorKey);
    const interval = after.facts.find(({ key }) => key === intervalKey);
    expect(topology).toMatchObject({ version: 1, value: { statement: doc.corridor.statement } });
    expect(topology?.value).not.toHaveProperty("interval");
    expect(interval).toMatchObject({
      version: 1,
      value: {
        corridor: { fact_key: corridorKey, version: 1 },
        interval: doc.interval,
        author: { receipt_id: entry.group.cause, source_version: entry.group.writes[0]?.basis },
      },
    });
    expect(entry.group.writes[0]?.basis).toBe(entry.group.writes[1]?.basis);
    expect(entry.group.writes[0]?.basis).not.toBe("local-operator-confirmed-choice");

    const retryTerminal = scriptedTerminal();
    for (const same of [
      file,
      writeCorridor(
        JSON.stringify({
          interval: { unit: doc.interval.unit, amount: doc.interval.amount },
          corridor: doc.corridor,
          format_version: doc.format_version,
          format: doc.format,
        }),
      ),
    ]) {
      expect(await f.enrol().establishCorridorWithInterval(f.request, same, retryTerminal)).toEqual(
        {
          status: "CORRIDOR_INTERVAL_READY",
          receipt: first.receipt,
          replayed: true,
        },
      );
    }
    expect(retryTerminal.asked()).toBe(0);
    expect(f.journal()).toBe(journal);
  } finally {
    await f.host.stop();
  }
});

it("S1-b refuses wrong or missing unit and new publication after binding with the journal unchanged", async () => {
  const f = await openingFixture("B2", true);
  try {
    await addIntervalDestination(f);
    const doc = intervalDoc();
    const journal = f.journal();
    expect(
      await f
        .enrol()
        .establishCorridorWithInterval(
          f.request,
          writeCorridor({ ...doc, interval: { amount: 7 } }),
          scriptedTerminal(),
        ),
    ).toMatchObject({ status: "INPUT_INVALID", code: "INPUT_INVALID" });
    expect(
      await f
        .enrol()
        .establishCorridorWithInterval(
          f.request,
          writeCorridor({ ...doc, interval: { amount: 7, unit: "fortnights" } }),
          scriptedTerminal("confirm"),
        ),
    ).toMatchObject({ status: "CORRIDOR_INTERVAL_REFUSED", code: "VALUE_INVALID" });
    expect(f.journal()).toBe(journal);

    expect(
      await f
        .enrol()
        .completeOpening(f.request, async (stage) => (stage === "PLACE" ? f.accepted : null)),
    ).toEqual({ status: "REVIEW_BLOCKED" });
    expect((await auditDestination(f)).binding).toBeDefined();
    const boundJournal = f.journal();
    expect(
      await f
        .enrol()
        .establishCorridorWithInterval(f.request, writeCorridor(doc), scriptedTerminal("confirm")),
    ).toMatchObject({ status: "CORRIDOR_INTERVAL_REFUSED", code: "REFERENCE_INVALID" });
    expect(f.journal()).toBe(boundJournal);
  } finally {
    await f.host.stop();
  }
});

it("S1-b replays the original receipt after PC binding without a confirmation or journal write", async () => {
  const f = await openingFixture("B2", true);
  try {
    await addIntervalDestination(f);
    const doc = intervalDoc();
    const file = writeCorridor(doc);
    const first = await f
      .enrol()
      .establishCorridorWithInterval(f.request, file, scriptedTerminal("confirm"));
    if (first.status !== "CORRIDOR_INTERVAL_READY") throw new Error(JSON.stringify(first));
    expect(first.replayed).toBe(false);
    expect((await auditDestination(f)).binding).toBeUndefined();

    expect(
      await f
        .enrol()
        .completeOpening(f.request, async (stage) => (stage === "PLACE" ? f.accepted : null)),
    ).toEqual({ status: "REVIEW_BLOCKED" });
    expect((await auditDestination(f)).binding).toBeDefined();

    const equivalent = writeCorridor(
      JSON.stringify({
        interval: { unit: doc.interval.unit, amount: doc.interval.amount },
        corridor: doc.corridor,
        format_version: doc.format_version,
        format: doc.format,
      }),
    );
    expect(readFileSync(equivalent).equals(readFileSync(file))).toBe(false);
    const journal = join(f.dirs.campaignDir, "journal.jsonl");
    const before = readFileSync(journal);
    for (const retry of [file, equivalent]) {
      const terminal = scriptedTerminal();
      expect(await f.enrol().establishCorridorWithInterval(f.request, retry, terminal)).toEqual({
        status: "CORRIDOR_INTERVAL_READY",
        receipt: first.receipt,
        replayed: true,
      });
      expect(terminal.asked()).toBe(0);
      expect(readFileSync(journal).equals(before)).toBe(true);
    }
  } finally {
    await f.host.stop();
  }
});

it("S1-b refuses a reverse, another held destination and a changed same-pair identity", async () => {
  const f = await openingFixture("B2", true);
  try {
    await addIntervalDestination(f);
    await addIntervalDestination(f, "-other");
    const doc = intervalDoc();
    const reverse = writeCorridor({
      ...doc,
      corridor: { ...doc.corridor, from_locus_id: NEW_LOCUS_ID, to_locus_id: LOCUS_ID },
    });
    const terminal = scriptedTerminal();
    const prefix = f.journal();
    expect(
      (await f.enrol().establishCorridorWithInterval(f.request, reverse, terminal)).status,
    ).toBe("CORRIDOR_INTERVAL_REFUSED");
    expect(f.journal()).toBe(prefix);
    expect(
      (
        await f
          .enrol()
          .establishCorridorWithInterval(f.request, writeCorridor(doc), scriptedTerminal("confirm"))
      ).status,
    ).toBe("CORRIDOR_INTERVAL_READY");
    const journal = f.journal();
    const other = writeCorridor({
      ...doc,
      corridor: { ...doc.corridor, to_locus_id: NEW_LOCUS_ID + "-other" },
    });
    for (const file of [reverse, other])
      expect(
        (await f.enrol().establishCorridorWithInterval(f.request, file, terminal)).status,
      ).toBe("CORRIDOR_INTERVAL_REFUSED");
    expect(terminal.asked()).toBe(0);
    expect(
      await f
        .enrol()
        .establishCorridorWithInterval(
          f.request,
          writeCorridor({ ...doc, interval: { ...doc.interval, amount: 8 } }),
          scriptedTerminal("confirm"),
        ),
    ).toMatchObject({ status: "CORRIDOR_INTERVAL_REFUSED", code: "VERSION_CONFLICT" });
    expect(f.journal()).toBe(journal);
  } finally {
    await f.host.stop();
  }
});

it.each(["before durability", "after durability"] as const)(
  "S1-b converges through an interruption %s with the original receipt and a verified cold reopen",
  async (cut) => {
    const f = await openingFixture("B2", true);
    try {
      await addIntervalDestination(f);
      const file = writeCorridor(intervalDoc());
      const prefix = f.journal();
      const publish = CanonicalCampaign.prototype.establishCorridorWithInterval;
      const publication = vi.spyOn(CanonicalCampaign.prototype, "establishCorridorWithInterval");
      publication.mockImplementationOnce(async function (this: CanonicalCampaign, input) {
        if (cut === "after durability") await must(publish.call(this, input));
        throw new Error(`interrupted ${cut}`);
      });
      expect(
        (
          await f
            .enrol()
            .establishCorridorWithInterval(f.request, file, scriptedTerminal("confirm"))
        ).status,
      ).toBe("CORRIDOR_INTERVAL_OUTCOME_UNKNOWN");
      const interrupted = f.journal();
      if (cut === "before durability") expect(interrupted).toBe(prefix);
      else expect(interrupted.startsWith(prefix) && interrupted.length > prefix.length).toBe(true);

      const terminal =
        cut === "before durability" ? scriptedTerminal("confirm") : scriptedTerminal();
      const recovered = await f.enrol().establishCorridorWithInterval(f.request, file, terminal);
      if (recovered.status !== "CORRIDOR_INTERVAL_READY")
        throw new Error(JSON.stringify(recovered));
      expect(recovered.replayed).toBe(cut === "after durability");
      expect(terminal.asked()).toBe(cut === "before durability" ? 1 : 0);
      const journal = f.journal();
      if (cut === "after durability") expect(journal).toBe(interrupted);
      const appended = journal.slice(prefix.length).trim().split("\n");
      expect(appended).toHaveLength(1);
      expect(recovered.receipt).toEqual((JSON.parse(appended[0]!) as JournalEntry).receipt);
      expect((await auditDestination(f)).revision).toBe(recovered.receipt.revision);
    } finally {
      await f.host.stop();
    }
  },
);
