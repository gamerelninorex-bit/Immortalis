import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { vi } from "vitest";
import {
  CanonicalCampaign,
  FIXTURE_RELAY_METHOD,
  fixtureCivicSourceView,
  fixtureMsRelayAdmission,
  fixtureRelayReceiptView,
  msContextManifestHash,
  resolveKey,
  sha256Bytes,
  type CivicSourceView,
} from "@immortalis/engine";
import {
  bindHost,
  MsActorRunner,
  pendingTasks,
  PrivateRunner,
  readTask,
  secretPath,
  submitDecision,
} from "@immortalis/operator";
import {
  CIVIC_CAMPAIGN_ID,
  CIVIC_LOCUS_ID,
  CIVIC_PC_ID,
  CIVIC_PC_WORDS,
  CIVIC_SEED_LEAF,
  CIVIC_WORLD_ID,
  FIXTURE_SETUP_MESSAGE,
  FixtureCivicSourceCustody,
  FixtureEvidenceVerifier,
  FixtureRelayReceiptCustody,
  ScriptedIsolatedDriver,
  SYNTH_EXTENSION,
  civicSetupDocument,
  delegatedSelection,
  delegatingScope,
  fixtureCivicSigner,
  fixtureRelaySigner,
  type FixtureCivicSigner,
  generateFixtureRunnerKeys,
  type SignedCivicSource,
} from "@immortalis/testkit";
import { fixtureRelayEvidenceVerifier } from "../../packages/operator/src/relay-evidence.ts";
import { issueReviewEvidence } from "../../packages/operator/src/review-evidence.ts";
import { relayCaptureContext } from "../../packages/operator/src/chronology-capture.ts";
import { relayRequestBinding } from "../../packages/operator/src/relay-evidence.ts";
import { defaultOperatorDir } from "../../packages/operator/src/session.ts";
import {
  StrictSetupConductor,
  type ResolveStrictOpeningReview,
  type StrictOpeningReview,
  type StrictSetupRequest,
} from "../../packages/operator/src/strict-setup-conductor.ts";
import { freshDirs, writeSetup } from "./locality.ts";
import { HOST_ID, plainPolicy } from "./original-pc.ts";
import { must } from "./temporal.ts";
import { tempDir } from "./tmp.ts";

/**
 * The scripted referee host (PLUMBING ONLY, exactly the shared helper's loop and the same ordinary answers), addressed to THIS campaign:
 * the shared helper is fixed to the other fixture's campaign id, so a civic campaign of its own id needs its own host. It speaks the real
 * file exchange with the real host secret and proves nothing about whether any AI understood any sentence.
 */
function startCivicHost(dirs: { readonly operatorDir: string }) {
  const p = {
    stateDir: dirs.operatorDir,
    campaignId: CIVIC_CAMPAIGN_ID,
    operatorUid: process.getuid!(),
  };
  let stopped = false;
  const answered: string[] = [];
  const loop = (async () => {
    while (!stopped) {
      try {
        for (const t of await pendingTasks(p)) {
          const task = await readTask(p, t.task_id);
          if (!task.ok) continue;
          const answer = plainPolicy(task.value.document);
          if (answer === null) continue;
          const secret = readFileSync(secretPath(p, HOST_ID), "utf8").trim();
          const w = await submitDecision(p, {
            host_id: HOST_ID,
            secret,
            task_id: t.task_id,
            claimed_model: "scripted-test-policy (NOT an AI)",
            answer,
          });
          if (w.ok) answered.push(t.task_id);
        }
      } catch {
        // a directory that does not exist yet
      }
      await new Promise((r) => setTimeout(r, 5));
    }
  })();
  return {
    answered,
    stop: async () => {
      stopped = true;
      await loop;
    },
  };
}

/**
 * ACT-1B / CIVIC-1A P0 opening harness: the REAL strict original setup (relay-trusted T1, the authored civic seed through the actual V9
 * chain, B2, PLACE and LOCUS), with the independent civic source principal enrolled at every create and every open. It is a copy of the
 * strict opening harness with exactly two variations: the authored seed and the civic receipt view carried by the admission. Nothing is
 * written to the campaign except through the shipped conductor and, afterwards, the P0 conductor.
 */
export async function civicOpening(
  cut: "B2" | "pre-B2" | "pre-actor" = "B2",
  options: { readonly civicSigner?: FixtureCivicSigner; readonly leaves?: readonly string[] } = {},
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
  const driver = new ScriptedIsolatedDriver({
    scope: delegatingScope(),
    scene: (input) => ({
      kind: "SELECTION",
      selection: delegatedSelection(input, {
        actors: {
          kind: "ACTOR_PRODUCER_REQUIRED",
          constraints: [...(options.leaves ?? [CIVIC_SEED_LEAF])],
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
  const signer = fixtureRelaySigner(CIVIC_CAMPAIGN_ID);
  const civicSigner = options.civicSigner ?? fixtureCivicSigner(CIVIC_CAMPAIGN_ID);
  let retained: readonly (readonly [string, string])[] = [];
  let civicRetained: readonly (readonly [string, string])[] = [];
  const enrol = () =>
    new StrictSetupConductor({
      verifier: fixtureRelayEvidenceVerifier(
        signer.trust,
        new FixtureRelayReceiptCustody(retained),
      ),
      continuity: {
        prove: async ({ operation }) =>
          (cut === "pre-B2" && operation.phase === "SCOPE") ||
          (cut === "pre-actor" && operation.phase === "ACTOR")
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
    });
  const message = `${FIXTURE_SETUP_MESSAGE} ${CIVIC_PC_WORDS.presence}`;
  let author = verifier.authoredEvidence({ message, request_ref: "fixture:civic-original-source" });
  const approvals = vi.fn<StrictSetupRequest["locality"]["review"]>(async ({ verb, subject }) =>
    issueReviewEvidence(verb, subject),
  );
  const setting = civicSetupDocument();
  let request: StrictSetupRequest = {
    campaignDir: dirs.campaignDir,
    campaignId: CIVIC_CAMPAIGN_ID,
    locality: { setupFile: writeSetup(setting), review: approvals },
    character: {
      pcId: CIVIC_PC_ID,
      worldId: CIVIC_WORLD_ID,
      locusId: CIVIC_LOCUS_ID,
      draft: {
        identity: CIVIC_PC_WORDS.identity,
        contact: { kind: "CONTACT_ANCHOR", surfaces: [CIVIC_PC_WORDS.contact] },
        embodiment: CIVIC_PC_WORDS.embodiment,
        continuity: CIVIC_PC_WORDS.continuity,
        exceptions: [],
        open: [],
        possessions: [CIVIC_PC_WORDS.possession],
      },
      review: approvals,
    },
    original: {
      client: author.client,
      oauth_grant: author.oauth_grant,
      authenticated_setup_request_id: "fixture:civic-setup",
      message,
      author,
      chronology: {
        capture_ref: "fixture:civic-capture",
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
  {
    const original = { ...request.original, relayRequestRef: author.request_ref };
    const context = relayCaptureContext(
      relayRequestBinding(CIVIC_CAMPAIGN_ID, "MS", original),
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
    pcId: CIVIC_PC_ID,
    worldId: CIVIC_WORLD_ID,
    locusId: CIVIC_LOCUS_ID,
    presence: CIVIC_PC_WORDS.presence,
  };
  let enrolled: Parameters<typeof fixtureMsRelayAdmission>[0] | undefined;
  /** The civic receipt view of the CURRENT custody: rebuilt at every create and open, so a reopen sees newly signed sources. */
  const civicView = (): CivicSourceView =>
    fixtureCivicSourceView(
      civicSigner.trust,
      new FixtureCivicSourceCustody(civicRetained).entries(),
    );
  let civicEnrolled = true;
  const fixture = (binding: NonNullable<typeof enrolled>) =>
    fixtureMsRelayAdmission(
      binding,
      fixtureRelayReceiptView(signer.trust, new FixtureRelayReceiptCustody(retained).entries()),
      civicEnrolled ? civicView() : undefined,
    );
  vi.spyOn(CanonicalCampaign, "create").mockImplementation((dir, options) =>
    create(
      dir,
      dir === campaignDir && options.msActorBinding
        ? {
            ...options,
            testkitFixtureAdmission: fixture(options.msActorBinding),
            extension: SYNTH_EXTENSION,
          }
        : options,
    ),
  );
  vi.spyOn(CanonicalCampaign, "open").mockImplementation((dir, options) => {
    if (dir !== campaignDir) return open(dir, options);
    enrolled ??= options?.msActorBinding;
    return open(
      dir,
      enrolled
        ? { ...options, testkitFixtureAdmission: fixture(enrolled), extension: SYNTH_EXTENSION }
        : options,
    );
  });
  await must(
    bindHost({
      stateDir,
      campaignId,
      hostId: HOST_ID,
      operatorUid: process.getuid!(),
      operations: ["I002_CLASSIFY", "IR_NATIVE_COMPATIBILITY", "IR_PHYSICAL_PLACEMENT"],
    }),
  );
  const host = startCivicHost(dirs);
  let startedStatus = "";
  try {
    const started = await enrol().start(request);
    if (cut === "B2" && started.status !== "B2")
      throw new Error(`strict setup did not reach B2: ${started.status}`);
    startedStatus = started.status;
  } catch (error) {
    await host.stop();
    throw error;
  }
  const review = vi.fn<StrictOpeningReview["review"]>(async (received) =>
    issueReviewEvidence(received.verb, received.subject),
  );
  const accepted = { client: author.client, oauthGrant: author.oauth_grant, source, review };
  const sameGrant: ResolveStrictOpeningReview = async () => accepted;
  return {
    dirs,
    request,
    startedStatus: () => startedStatus,
    accepted,
    review,
    sameGrant,
    host,
    enrol,
    driver,
    signer,
    civicSigner,
    civicView,
    journal: () => readFileSync(join(campaignDir, "journal.jsonl"), "utf8"),
    /** Continue the real strict chain through PLACE and LOCUS: the accepted original opening. */
    async finishOpening() {
      const placed = await enrol().completeOpening(request, async (stage) =>
        stage === "PLACE" ? accepted : null,
      );
      if (placed.status !== "REVIEW_BLOCKED") throw new Error(`PLACE: ${placed.status}`);
      const done = await enrol().completeOpening(request, sameGrant);
      if (done.status !== "LOCUS_ESTABLISHED") throw new Error(`LOCUS: ${done.status}`);
    },
    /** Retain a signed source in custody; it is trusted only by an admission built (opened) AFTER this. */
    retain(...signed: readonly SignedCivicSource<unknown>[]) {
      civicRetained = [...civicRetained, ...signed.map((s) => [s.hash, s.bytes] as const)];
    },
    clearCivicCustody() {
      civicRetained = [];
    },
    /** From the next open on, enrol the civic source view (the T1 fixture) or NO view at all (the production posture: relay trust only). */
    enrolCivicView(enabled: boolean) {
      civicEnrolled = enabled;
    },
    async openCampaign() {
      return must(CanonicalCampaign.open(campaignDir));
    },
    kinds: async () => {
      const campaign = await must(CanonicalCampaign.open(campaignDir));
      try {
        return campaign.store.listFacts().map((fact) => resolveKey(fact.key)?.kind.id);
      } finally {
        await campaign.close();
      }
    },
  };
}
export type CivicOpening = Awaited<ReturnType<typeof civicOpening>>;
