/**
 * E-O1b fixture: a real strict setup that kept the optional statement and ran to original-activation custody. It is a trimmed
 * copy of the opening rig in `tests/integration/strict-setup-s3-opening.test.ts` (which is not edited), with the same testkit
 * fixture enrolment. The referee and both runners are scripted doubles: mechanism only.
 */
import { randomBytes } from "node:crypto";
import {
  chmodSync,
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { vi } from "vitest";
import {
  ACCESS_CLASS_ENGINE_SEALED,
  accessEventKey,
  CANON_WRITE_AUTHORITY,
  ENDOWMENT_ITEM_ID,
  pcExistenceContractKey,
  RefereeDecisionRecordSchema,
  REFEREE_OP_I002,
  setupAcquisitionKey,
  worldPcLocusCustodyKey,
  type CommitGroup,
  type I002HostDecision,
  type I002ItemClass,
  type SetupAcquisition,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  candidateDigest,
  EPISTEMIC_SETUP_RULE,
  fixtureMsCanonicalAdmission,
  msContextManifestHash,
  openFileCampaign,
  sha256Bytes,
  storeBindings,
  WORLD_PC_LOCUS_CUSTODY_RULE,
} from "@immortalis/engine";
import { bindHost, MsActorRunner, PrivateRunner } from "@immortalis/operator";
import {
  accessEvent,
  delegatedSelection,
  delegatingScope,
  FIXTURE_SETUP_MESSAGE,
  FixtureEvidenceVerifier,
  generateFixtureRunnerKeys,
  ScriptedIsolatedDriver,
} from "@immortalis/testkit";
import { additionalLocalityId } from "../../packages/operator/src/additional-locality.ts";
import { establishCharacterLocus } from "../../packages/operator/src/original-pc-locus.ts";
import { authorCharacter } from "../../packages/operator/src/original-pc.ts";
import { issueReviewEvidence } from "../../packages/operator/src/review-evidence.ts";
import { defaultOperatorDir } from "../../packages/operator/src/session.ts";
import {
  StrictSetupConductor,
  type StrictOpeningReview,
  type StrictSetupEnrollment,
  type StrictSetupRequest,
} from "../../packages/operator/src/strict-setup-conductor.ts";
import {
  freshDirs,
  LOCALITY_CAMPAIGN,
  LOCUS_ID,
  setupDoc,
  WORLD_ID,
  writeSetup,
} from "./locality.ts";
import { writeCorridor } from "./corridor.ts";
import { localityDoc, NEW_LOCUS_ID, writeLocality } from "./additional-locality.ts";
import { observationPolicy, PC_WORDS, redScene } from "./observation.ts";
import { HOST_ID, PC_ID, startScriptedHost, WORDS, type Policy } from "./original-pc.ts";
import { scriptedTerminal } from "./operator.ts";
import { must } from "./temporal.ts";
import { tempDir } from "./tmp.ts";

export const STATEMENT = "I remember a lantern held up at dawn.";
export const RESERVED_ID = "opaque:e-o1b-distinctive-reservation-01";
const GROUNDS = "The character's memory or belief was accepted.";

/** The scripted referee: an offered endowment item is classed `itemClass`; everything else is the ordinary answer. */
export function endowmentPolicy(itemClass: I002ItemClass = "ORIGIN_MEMORY"): Policy {
  const usual = observationPolicy();
  return (doc) => {
    const ordinary = usual(doc);
    if (
      doc["operation"] !== REFEREE_OP_I002 ||
      !doc["context"].candidate.some((i: { slot: string }) => i.slot === "endowment")
    )
      return ordinary;
    return {
      ...(ordinary as I002HostDecision),
      items: (ordinary as I002HostDecision).items.map((item) =>
        item.slot !== "endowment"
          ? item
          : { ...item, class: itemClass, grounds: GROUNDS, evidence_quote: null },
      ),
    };
  };
}

export interface SetupOptions {
  /** The character's own accepted embodiment statement. */
  readonly embodiment?: string;
  /** author the additional destination between strict B2 and PLACE (the second strict setup variant) */
  readonly destination?: boolean;
  /** `null` keeps no optional statement */
  readonly statement?: string | null;
  /** V2 landing, case 5: run once between strict B2 and PLACE, after any destination and corridor */
  readonly beforePlace?: (
    dirs: { campaignDir: string; operatorDir: string },
    opening: {
      request: StrictSetupRequest;
      enrol: (over?: Partial<StrictSetupEnrollment>) => StrictSetupConductor;
      resolveReview: () => Promise<StrictOpeningReview>;
      journal: () => string;
    },
  ) => Promise<void>;
  /** E-O2: the authored additional locality the link names (and, with `destination`, the one established) */
  readonly locality?: ReturnType<typeof localityDoc>;
  /** E-O2: with `destination`, also the authored corridor and interval from the current locus to it, before PLACE */
  readonly corridor?: boolean;
  /** E-O2: what the author link names instead of that locality: its place and the locality identity */
  readonly link?: { readonly locusId?: string; readonly additionalLocalityId?: string };
}

const realCreate = CanonicalCampaign.create.bind(CanonicalCampaign);
const realOpen = CanonicalCampaign.open.bind(CanonicalCampaign);
type Binding = NonNullable<Parameters<typeof fixtureMsCanonicalAdmission>[0]>;
type Enrolment = {
  binding?: Binding | undefined;
  admitted?: ReturnType<typeof fixtureMsCanonicalAdmission>;
};
const enrolments = new Map<string, Enrolment>();

/** Swaps in the testkit admission for this campaign only, after a real enrolled create has supplied its binding. */
function enrolFixtureAdmission(campaignDir: string) {
  const own: Enrolment = {};
  enrolments.set(campaignDir, own);
  const admit = (e: Enrolment) => (e.admitted ??= fixtureMsCanonicalAdmission(e.binding!));
  vi.spyOn(CanonicalCampaign, "create").mockImplementation((dir, opts) => {
    const e = enrolments.get(dir);
    if (!e || !opts.msActorBinding) return realCreate(dir, opts);
    e.binding ??= opts.msActorBinding;
    return realCreate(dir, { ...opts, testkitFixtureAdmission: admit(e) });
  });
  vi.spyOn(CanonicalCampaign, "open").mockImplementation((dir, opts) => {
    const e = enrolments.get(dir);
    if (!e) return realOpen(dir, opts);
    e.binding ??= opts?.msActorBinding;
    return realOpen(dir, e.binding ? { ...opts, testkitFixtureAdmission: admit(e) } : opts);
  });
  return () => admit(own);
}

export type StrictSetup = Awaited<ReturnType<typeof strictSetupAtCustody>>;

/**
 * Runs one real strict setup up to `LOCUS_ESTABLISHED`, through the two owner steps the conductor itself takes, and no further:
 * the conductor's opening goes on to the earned-place chain. The `CanonicalCampaign` spies that enrol the testkit admission stay
 * installed (nothing here restores them), so later ordinary opens of this campaign use the same admission.
 */
export async function strictSetupAtCustody(options: SetupOptions = {}) {
  const statement = options.statement === undefined ? STATEMENT : options.statement;
  const { campaignDir } = freshDirs();
  const dirs = { campaignDir, operatorDir: defaultOperatorDir(campaignDir) };
  mkdirSync(dirs.operatorDir, { mode: 0o700, recursive: true });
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
          constraints: ["SYNTHETIC FIXTURE: one boatwright"],
          ground: "One source-licensed actor",
        },
      }),
    }),
  });
  const run = async ({ producerInput }: { producerInput: Uint8Array }) => {
    const { task_id } = JSON.parse(Buffer.from(producerInput).toString()) as { task_id: string };
    return {
      raw: Buffer.from(JSON.stringify({ kind: "CONFIRM_INDEX", task_id, constraint_index: 0 })),
      context_manifest_hash: msContextManifestHash(sha256Bytes(producerInput)),
    };
  };
  const verifier = new FixtureEvidenceVerifier();
  const enrol = (over: Partial<StrictSetupEnrollment> = {}) =>
    new StrictSetupConductor({
      verifier,
      continuity: { prove: async () => "proved" },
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
      ...over,
    });

  const message = `${FIXTURE_SETUP_MESSAGE} ${PC_WORDS.presence}`;
  const author = verifier.authoredEvidence({ message, request_ref: "fixture:e-o1b-source" });
  const approvals: StrictSetupRequest["locality"]["review"] = async ({ verb, subject }) =>
    issueReviewEvidence(verb, subject);
  const setting = setupDoc();
  redScene()(setting);
  const request: StrictSetupRequest = {
    campaignDir,
    campaignId: LOCALITY_CAMPAIGN,
    locality: { setupFile: writeSetup(setting), review: approvals },
    character: {
      pcId: PC_ID,
      worldId: WORLD_ID,
      locusId: LOCUS_ID,
      draft: {
        identity: WORDS.identityFinal,
        contact: { kind: "CONTACT_ANCHOR", surfaces: [WORDS.contact] },
        embodiment: options.embodiment ?? PC_WORDS.embodiment,
        continuity: WORDS.continuity,
        exceptions: [],
        open: [],
        possessions: [WORDS.possession],
        ...(statement === null ? {} : { endowment: statement }),
      },
      review: approvals,
    },
    original: {
      client: author.client,
      oauth_grant: author.oauth_grant,
      authenticated_setup_request_id: "fixture:e-o1b-setup",
      message,
      author,
      chronology: {
        capture_ref: "fixture:e-o1b-capture",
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

  const admission = enrolFixtureAdmission(campaignDir);

  await must(
    bindHost({
      stateDir: dirs.operatorDir,
      campaignId: LOCALITY_CAMPAIGN,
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
  const host = startScriptedHost(dirs, endowmentPolicy());

  const doc = options.locality ?? localityDoc();
  const linked = options.link?.locusId ?? NEW_LOCUS_ID;
  const linkFile = join(tempDir(), "author-link.json");
  writeFileSync(
    linkFile,
    JSON.stringify({
      format: "immortalis-setup-author-link",
      format_version: 1,
      campaign_id: LOCALITY_CAMPAIGN,
      world_id: WORLD_ID,
      pc_id: PC_ID,
      reserved_id: RESERVED_ID,
      place: { world_id: WORLD_ID, locus_id: linked },
      source: {
        world_id: WORLD_ID,
        locus_id: linked,
        additional_locality_id:
          options.link?.additionalLocalityId ?? additionalLocalityId(LOCALITY_CAMPAIGN, doc),
      },
    }),
    { mode: 0o600 },
  );

  const journal = () => readFileSync(join(campaignDir, "journal.jsonl"), "utf8");
  const review: StrictOpeningReview["review"] = async (received) =>
    issueReviewEvidence(received.verb, received.subject);
  const accepted: StrictOpeningReview = {
    client: author.client,
    oauthGrant: author.oauth_grant,
    source: {
      author,
      campaignId: LOCALITY_CAMPAIGN,
      pcId: PC_ID,
      worldId: WORLD_ID,
      locusId: LOCUS_ID,
      presence: PC_WORDS.presence,
    },
    review,
  };
  try {
    const started = await enrol().start(request, {
      file: linkFile,
      terminal: scriptedTerminal("confirm"),
    });
    if (started.status !== "B2") throw new Error(`setup did not reach B2: ${started.status}`);
    if (options.destination) {
      const added = await enrol().establishDestination(
        request,
        writeLocality(doc),
        scriptedTerminal("confirm"),
      );
      if (added.status !== "ADDITIONAL_LOCALITY_READY")
        throw new Error(`no destination: ${added.status}`);
    }
    if (options.corridor) {
      const authored = await enrol().establishCorridorWithInterval(
        request,
        writeCorridor({
          format: "immortalis-corridor-with-interval",
          format_version: 1,
          corridor: {
            world_id: WORLD_ID,
            from_locus_id: LOCUS_ID,
            to_locus_id: NEW_LOCUS_ID,
            statement: "SYNTHETIC FIXTURE: the plank walk down to the flats.",
          },
          interval: { amount: 7, unit: "seconds" },
        }),
        scriptedTerminal("confirm"),
      );
      if (authored.status !== "CORRIDOR_INTERVAL_READY")
        throw new Error(`no corridor: ${authored.status}`);
    }
    await options.beforePlace?.(dirs, {
      request,
      enrol,
      resolveReview: async () => accepted,
      journal,
    });
    const owner = {
      campaignDir,
      campaignId: LOCALITY_CAMPAIGN,
      pcId: PC_ID,
      strictSetupMacKey: selectionMacKey,
    };
    const terminal = { review, say() {}, ask: async () => null, close() {} };
    const placed = await authorCharacter({
      ...owner,
      worldId: WORLD_ID,
      locusId: LOCUS_ID,
      terminal,
      chat: { stage: "PLACE", presence: PC_WORDS.presence },
    });
    if (placed.status !== "CHARACTER_BOUND") throw new Error(`no binding: ${placed.status}`);
    const completed = await establishCharacterLocus({ ...owner, terminal });
    if (completed.status !== "LOCUS_ESTABLISHED")
      throw new Error(`setup did not reach custody: ${completed.status}`);
  } finally {
    await host.stop();
  }

  return {
    dirs,
    request,
    /** the strict setup key: it seals the KEEP and authenticates the author-link store */
    strictSetupMacKey: selectionMacKey,
    campaignId: LOCALITY_CAMPAIGN,
    worldId: WORLD_ID,
    pcId: PC_ID,
    custodyKey: worldPcLocusCustodyKey(PC_ID),
    journal,
    /** the same testkit-enrolled canonical admission the campaign was created with */
    admission,
    enrol,
    /** the conductor's review resolver, accepting */
    resolveReview: async () => accepted,
  };
}

/** Opens the fixture's campaign with its own enrolled admission (no spy needed). */
export const openSetup = (setup: StrictSetup, dir = setup.dirs.campaignDir) =>
  must(CanonicalCampaign.open(dir, { testkitFixtureAdmission: setup.admission() }));

/**
 * The correctly shaped acquisition group for what the campaign holds, assembled by the test from committed facts and receipts
 * (independently of the production derivation). `record` is the value; the group pins custody, character and classification.
 */
export function acquisitionGroup(campaign: CanonicalCampaign, pcId = PC_ID) {
  const store = campaign.store;
  const custodyFact = store.getFact(worldPcLocusCustodyKey(pcId))!;
  const custodyReceipt = store.lookupReceipt(custodyFact.provenance.intent_id)!;
  const contract = store.getFact(pcExistenceContractKey(pcId))!;
  const release = store.committedGroup(contract.provenance.intent_id)!;
  const cited = release.reads.find((r) => r.key.startsWith("referee/"))!;
  const decision = store.getFact(cited.key)!;
  const classified = RefereeDecisionRecordSchema.parse(decision.value);
  if (classified.operation !== REFEREE_OP_I002) throw new Error("not an I-002 record");
  const candidate = classified.input.candidate!;
  const custody = custodyFact.value as { stationary_locus: { world: { entity_id: string } } };
  const record: SetupAcquisition = {
    campaign_id: store.head().campaign_id,
    world_id: custody.stationary_locus.world.entity_id,
    pc_id: pcId,
    reserved_id: RESERVED_ID,
    link_hash: "a".repeat(64),
    item_id: ENDOWMENT_ITEM_ID,
    statement: candidate.find((i) => i.item_id === ENDOWMENT_ITEM_ID)?.text ?? STATEMENT,
    classification: "ORIGIN_MEMORY",
    referee: { fact_key: cited.key, version: cited.version },
    candidate_digest: candidateDigest(candidate),
    custody: {
      group_id: custodyReceipt.group_id,
      revision: custodyReceipt.revision,
      group_sha256: custodyReceipt.group_sha256,
    },
  };
  const pinned = [custodyFact, contract, decision];
  const group: CommitGroup = {
    campaign_id: record.campaign_id,
    group_id: "e-o1b-test:acquisition",
    intent_id: "e-o1b-test:acquisition-intent",
    owner: "epistemic_access",
    facet: "epistemic_access",
    cause: "e-o1b-test:cause",
    rule: EPISTEMIC_SETUP_RULE,
    authority: { ...CANON_WRITE_AUTHORITY },
    reads: pinned.map((f) => ({ key: f.key, version: f.version })),
    depends_on: [...new Set(pinned.map((f) => f.provenance.group_id))],
    writes: [
      {
        key: setupAcquisitionKey(pcId),
        owner: "epistemic_access",
        facet: "epistemic_access",
        value: record,
        unit: null,
        basis: "e-o1b-test:basis",
        secrecy: ACCESS_CLASS_ENGINE_SEALED,
        expected_version: 0,
      },
    ],
  };
  return { group, record };
}

/** `cpSync` does not keep directory modes, and the operator checks refuse a loosened one. */
function copyOwnerOnly(from: string, to: string) {
  cpSync(from, to, { recursive: true });
  const restore = (source: string, target: string) => {
    const stat = statSync(source);
    chmodSync(target, stat.mode & 0o777);
    if (stat.isDirectory())
      for (const name of readdirSync(source)) restore(join(source, name), join(target, name));
  };
  restore(from, to);
}

/** A new, still empty campaign location under the same enrolment. */
function sibling(setup: StrictSetup): StrictSetup {
  const { campaignDir } = freshDirs();
  const dirs = { campaignDir, operatorDir: defaultOperatorDir(campaignDir) };
  enrolments.set(campaignDir, enrolments.get(setup.dirs.campaignDir)!);
  return {
    ...setup,
    dirs,
    request: { ...setup.request, campaignDir },
    journal: () => readFileSync(join(campaignDir, "journal.jsonl"), "utf8"),
  };
}

/** A byte copy of the campaign and its operator state under the same enrolment, so each negative starts from one point. */
export function cloneSetup(setup: StrictSetup): StrictSetup {
  const copy = sibling(setup);
  copyOwnerOnly(setup.dirs.campaignDir, copy.dirs.campaignDir);
  copyOwnerOnly(setup.dirs.operatorDir, copy.dirs.operatorDir);
  return copy;
}

/**
 * The cold-path writer: the store's own generic checks only, with an admission that permits everything. It forges journal
 * entries that the real admission would refuse, so that a later open under the real admission has to judge them in replay.
 */
export async function openPermissive(
  setup: StrictSetup,
  identity: { historyVerificationId?: string; checkpointVerifierId?: string } = {},
) {
  const bindings = storeBindings(undefined, setup.admission());
  if (!bindings.ok) throw new Error(JSON.stringify(bindings.error));
  return must(
    openFileCampaign(setup.dirs.campaignDir, {
      buildId: "e-o1b-test-forger",
      owners: bindings.value.owners,
      admission: { ...identity, check: () => null, verifyHistorical: () => null },
    }),
  );
}

export const manifestOf = (setup: StrictSetup) =>
  JSON.parse(readFileSync(join(setup.dirs.campaignDir, "manifest.json"), "utf8")) as {
    head: { revision: number; checkpoint: { revision: number; verification_policy: string } };
  };

/**
 * Leaves the checkpoint at the head, stamped as earned under `verifier`, without judging anything: two permissive opens, each
 * under another identity than the last, so each replays everything and writes a new checkpoint. A later open under an admission
 * with that same identity trusts it and replays only what follows.
 */
export async function earnCheckpoint(setup: StrictSetup, verifier: string) {
  const historyVerificationId = setup.admission().historyVerificationId!;
  for (const checkpointVerifierId of ["e-o1b-test:forger-verifier", verifier]) {
    const store = await openPermissive(setup, { historyVerificationId, checkpointVerifierId });
    await store.close();
  }
  const { head } = manifestOf(setup);
  if (head.checkpoint.revision !== head.revision)
    throw new Error("the checkpoint is not at the head");
}

export async function forceCommit(setup: StrictSetup, ...groups: CommitGroup[]) {
  const store = await openPermissive(setup);
  try {
    for (const group of groups) await must(store.commit(group));
  } finally {
    await store.close();
  }
}

/**
 * A forged twin of the setup's history: every recorded group is committed again, in order, by the permissive writer into a
 * fresh package, with `edit` applied to each. The head stays at the same position, so only the edited group differs.
 */
export async function rebuild(
  setup: StrictSetup,
  edit: (group: CommitGroup) => CommitGroup | null = (group) => group,
): Promise<StrictSetup> {
  const twin = sibling(setup);
  copyOwnerOnly(setup.dirs.operatorDir, twin.dirs.operatorDir);
  const created = await must(
    CanonicalCampaign.create(twin.dirs.campaignDir, {
      campaignId: setup.campaignId,
      buildId: "immortalis-operator",
      testkitFixtureAdmission: setup.admission(),
    }),
  );
  await created.close();
  const recorded = setup
    .journal()
    .split("\n")
    .filter(Boolean)
    .map((line) => (JSON.parse(line) as { group: CommitGroup }).group);
  await forceCommit(twin, ...recorded.map(edit).filter((group) => group !== null));
  return twin;
}

/** The store alone under the real canonical admission: replay runs, canonical integrity does not. */
export async function openStore(setup: StrictSetup) {
  const bindings = storeBindings(undefined, setup.admission());
  if (!bindings.ok) throw new Error(JSON.stringify(bindings.error));
  return must(
    openFileCampaign(setup.dirs.campaignDir, {
      buildId: "e-o1b-test-store",
      ...bindings.value,
    }),
  );
}

/** The lawful acquisition for a setup, assembled once from a disposable copy (every copy has the same receipts). */
export async function lawfulAcquisition(setup: StrictSetup) {
  const campaign = await openSetup(cloneSetup(setup));
  try {
    return acquisitionGroup(campaign);
  } finally {
    await campaign.close();
  }
}

/** The same group with its one acquisition record edited. */
export const withRecord = (group: CommitGroup, edit: (record: SetupAcquisition) => unknown) => ({
  ...group,
  writes: [
    {
      ...group.writes[0]!,
      value: edit(
        group.writes[0]!.value as SetupAcquisition,
      ) as CommitGroup["writes"][number]["value"],
    },
  ],
});

/** The unmodified testkit-enrolled canonical admission re-opening what a forger left. */
export const coldOpen = (setup: StrictSetup) =>
  CanonicalCampaign.open(setup.dirs.campaignDir, { testkitFixtureAdmission: setup.admission() });

/** One ordinary canonical publication with nothing to do with setup: it moves the head past the setup cut. */
export async function unrelatedCommit(campaign: CanonicalCampaign, n = 1) {
  const world = campaign.world(WORLD_ID)!;
  return must(
    campaign.establishLocus({
      group_id: `e-o1b-test:unrelated-${n}`,
      intent_id: `e-o1b-test:unrelated-intent-${n}`,
      cause: "e-o1b-test:cause",
      basis: "e-o1b-test:basis",
      secrecy: "local-operator-session",
      locus: {
        locus_id: `locus-e-o1b-unrelated-${n}`,
        world: { entity_id: WORLD_ID, fact_key: world.fact.key },
        designation: "SYNTHETIC FIXTURE: an unrelated locus",
        constraints: [],
      },
    }),
  );
}

/**
 * One thing wrong with an otherwise lawful acquisition. `live` is what real admission says to the raw group; `cold` is the code
 * strict replay reports for the same group forced into the journal (null where the generic core will not store it at all).
 * Where an older guard refuses a live write first, the live message is that guard's.
 */
export interface Negative {
  readonly name: string;
  readonly live: readonly [code: string, message: string];
  readonly cold: string | null;
  readonly edit: (
    group: CommitGroup,
    record: SetupAcquisition,
    campaign: CanonicalCampaign,
  ) => CommitGroup;
}

export const custodyOf = (
  record: SetupAcquisition,
  over: Partial<SetupAcquisition["custody"]>,
): SetupAcquisition => ({ ...record, custody: { ...record.custody, ...over } });

const only = (group: CommitGroup) => group.writes[0]!;
const negative = (
  name: string,
  code: string,
  message: string,
  edit: Negative["edit"],
  cold: string | null = code,
): Negative => ({ name, live: [code, message], cold, edit });
const recordEdit =
  (edit: (record: SetupAcquisition) => unknown): Negative["edit"] =>
  (group, record) =>
    withRecord(group, () => edit(record));

/** Case 3: the predecessor the record claims, or what the group reads and depends on. */
export const WRONG_PREDECESSOR: readonly Negative[] = [
  negative(
    "a commit that is not in the journal",
    "PREREQUISITE_MISSING",
    "the cited custody commit is not in the journal",
    recordEdit((r) => custodyOf(r, { group_id: "e-o1b-test:nothing" })),
  ),
  negative(
    "receipt hash",
    "REFERENCE_INVALID",
    "the acquisition does not record the custody commit's hash",
    recordEdit((r) => custodyOf(r, { group_sha256: "b".repeat(64) })),
  ),
  negative(
    "receipt revision",
    "REFERENCE_INVALID",
    "the acquisition does not record the custody commit's revision",
    recordEdit((r) => custodyOf(r, { revision: r.custody.revision - 1 })),
  ),
  negative(
    "depends_on without the custody",
    "REFERENCE_INVALID",
    "a setup acquisition depends on exactly the groups that committed what it reads",
    (g, r) => ({ ...g, depends_on: g.depends_on.filter((id) => id !== r.custody.group_id) }),
  ),
  // F1 of the static review: the first two below have the right count of ids, so only distinctness or exactness refuses them;
  // the third has one id too many and is refused on length
  negative(
    "depends_on the custody three times over",
    "REFERENCE_INVALID",
    "a setup acquisition depends on exactly the groups that committed what it reads",
    (g, r) => ({ ...g, depends_on: g.depends_on.map(() => r.custody.group_id) }),
  ),
  negative(
    "depends_on without the custody, another group repeated in its place",
    "REFERENCE_INVALID",
    "a setup acquisition depends on exactly the groups that committed what it reads",
    (g, r) => {
      const others = g.depends_on.filter((id) => id !== r.custody.group_id);
      return { ...g, depends_on: [...others, others[0]!] };
    },
  ),
  negative(
    "depends_on every group, one of them twice",
    "REFERENCE_INVALID",
    "a setup acquisition depends on exactly the groups that committed what it reads",
    (g) => ({ ...g, depends_on: [...g.depends_on, g.depends_on[0]!] }),
  ),
  negative(
    "the custody read omitted",
    "REFERENCE_INVALID",
    "a setup acquisition reads exactly the custody, the character and the cited classification at their current versions",
    (g, r) => ({
      ...g,
      reads: g.reads.filter((read) => read.key !== worldPcLocusCustodyKey(r.pc_id)),
    }),
  ),
  negative(
    "the reads in another order",
    "REFERENCE_INVALID",
    "a setup acquisition reads exactly the custody, the character and the cited classification at their current versions",
    (g) => ({ ...g, reads: [...g.reads].reverse() }),
  ),
  negative(
    "a cited commit of another owner",
    "REFERENCE_INVALID",
    "the cited commit is not a World-State fallback custody commit",
    (g, r, campaign) => {
      const contract = campaign.store.getFact(pcExistenceContractKey(r.pc_id))!;
      const receipt = campaign.store.lookupReceipt(contract.provenance.intent_id)!;
      return withRecord(g, () =>
        custodyOf(r, {
          group_id: receipt.group_id,
          revision: receipt.revision,
          group_sha256: receipt.group_sha256,
        }),
      );
    },
  ),
  negative(
    "another character",
    "REFERENCE_INVALID",
    "the cited custody belongs to another character",
    (g, r) => ({
      ...g,
      writes: [
        { ...only(g), key: setupAcquisitionKey("pc-other"), value: { ...r, pc_id: "pc-other" } },
      ],
    }),
  ),
  negative(
    "another world",
    "REFERENCE_INVALID",
    "the acquisition names another world than its custody",
    recordEdit((r) => ({ ...r, world_id: "world-other" })),
  ),
  negative(
    "another campaign claim",
    "REFERENCE_INVALID",
    "a setup acquisition records this campaign only",
    recordEdit((r) => ({ ...r, campaign_id: "campaign-other" })),
  ),
];

const CONTRACT = "value violates the epistemic_setup_acquisition contract";
const STALE_RULE = "a new write must use a current governing-rule citation for its value class";

/** Case 4: the shape of the group and of its one record. */
export const WRONG_SHAPE: readonly Negative[] = [
  negative(
    "a second write",
    "VALUE_INVALID",
    "a setup acquisition is exactly one create-only write to its own slot",
    (g, r) => ({
      ...g,
      writes: [
        only(g),
        { ...only(g), key: setupAcquisitionKey("pc-other"), value: { ...r, pc_id: "pc-other" } },
      ],
    }),
  ),
  negative(
    "a mixed group with an access event (live: the registry's rule citation refuses first)",
    "REFERENCE_INVALID",
    STALE_RULE,
    (g, r) => ({
      ...g,
      writes: [
        only(g),
        {
          ...only(g),
          key: accessEventKey("e-o1b-mixed"),
          value: accessEvent("e-o1b-mixed", r.pc_id, {
            source: {
              owner: "pc_existence",
              fact_key: pcExistenceContractKey(r.pc_id),
              version: 1,
            },
            recipient_role: "role.player_character",
          }) as never,
        },
      ],
    }),
    "VALUE_INVALID",
  ),
  negative(
    "a key of another character (live: the key identity guard refuses first)",
    "VALUE_INVALID",
    "PC identity does not match the key",
    (g) => ({ ...g, writes: [{ ...only(g), key: setupAcquisitionKey("pc-other") }] }),
  ),
  negative(
    "an extra field (live: the registry contract refuses first)",
    "VALUE_INVALID",
    CONTRACT,
    recordEdit((r) => ({ ...r, extra: 1 })),
  ),
  negative(
    "a missing field (live: the registry contract refuses first)",
    "VALUE_INVALID",
    CONTRACT,
    recordEdit((r) => {
      const partial: Partial<SetupAcquisition> = { ...r };
      delete partial.statement;
      return partial;
    }),
  ),
  negative(
    "unsealed",
    "VALUE_INVALID",
    "a setup acquisition is engine-side: it carries the engine-sealed access class",
    (g) => ({ ...g, writes: [{ ...only(g), secrecy: "local-operator-session" }] }),
  ),
  negative(
    "a wrong governing rule (live: the registry's rule citation refuses first)",
    "REFERENCE_INVALID",
    STALE_RULE,
    (g) => ({ ...g, rule: WORLD_PC_LOCUS_CUSTODY_RULE }),
  ),
  negative(
    "another owner writing the key (live: the registry refuses first)",
    "KEY_NOT_ADMITTED",
    "key belongs to a different owner/facet",
    (g) => ({
      ...g,
      owner: "world_state",
      facet: "world_fallback_physical_entity",
      writes: [{ ...only(g), owner: "world_state", facet: "world_fallback_physical_entity" }],
    }),
  ),
];

/** Case 5: what the record says was classified. "another class" is live only. */
export const WRONG_EVIDENCE: readonly Negative[] = [
  negative(
    "a different statement",
    "VALUE_INVALID",
    "the statement is not the endowment text that was classified",
    recordEdit((r) => ({ ...r, statement: "another statement" })),
  ),
  negative(
    "another class (the registry contract refuses it)",
    "VALUE_INVALID",
    CONTRACT,
    recordEdit((r) => ({ ...r, classification: "SETTING_PREMISE" })),
    null,
  ),
  negative(
    "a wrong digest",
    "VALUE_INVALID",
    "the recorded digest is not the classification's candidate digest",
    recordEdit((r) => ({ ...r, candidate_digest: "c".repeat(64) })),
  ),
  negative(
    "a pin naming another referee record",
    "REFERENCE_INVALID",
    "the acquisition's referee pin is not the classification the release cites",
    (g, r, campaign) => {
      const other = campaign.store
        .listFacts()
        .find((f) => f.key.startsWith("referee/") && f.key !== r.referee.fact_key)!;
      return withRecord(g, () => ({
        ...r,
        referee: { fact_key: other.key, version: other.version },
      }));
    },
  ),
];

/** Case 3, forged predecessors: the custody commit itself, rewritten where it stood. */
export const WRONG_CUSTODY: readonly {
  readonly name: string;
  readonly message: string;
  readonly forge: (custody: CommitGroup) => CommitGroup;
}[] = [
  {
    name: "a custody position written with another kind",
    message: "the cited commit does not write a physical-locus custody",
    forge: (g) => ({ ...g, writes: [{ ...only(g), key: "e-o1b-test/not-a-custody" }] }),
  },
  {
    name: "a custody committed under the handover citation",
    message: "the cited custody was not committed under the original-activation citation",
    forge: (g) => ({ ...g, rule: WORLD_PC_LOCUS_CUSTODY_RULE }),
  },
  {
    name: "a custody on the handover basis",
    message: "the cited custody is not an original-activation custody",
    forge: (g) => ({
      ...g,
      writes: [
        {
          ...only(g),
          value: {
            ...(only(g).value as Record<string, never>),
            basis: {
              established_from: "EXISTING_ACTOR_HANDOVER",
              pinned_versions: { pc: 1, binding: 1, coupling: 1, world: 1, locus: 1 },
            },
          },
        },
      ],
    }),
  },
];

/** A twin whose custody commit is forged, and the acquisition that pins the forgery correctly in every other respect. */
export async function forgedCustody(
  setup: StrictSetup,
  forge: (custody: CommitGroup) => CommitGroup,
) {
  const custodyKey = setup.custodyKey;
  const twin = await rebuild(setup, (g) => (g.writes[0]!.key === custodyKey ? forge(g) : g));
  const { group, record } = await lawfulAcquisition(setup);
  const store = await openStore(twin);
  try {
    const forged = store.committedGroupById!(record.custody.group_id)!;
    const receipt = store.lookupReceipt(forged.intent_id)!;
    if (receipt.revision !== store.head().revision) throw new Error("the forgery is not the head");
    const acquisition = withRecord(
      {
        ...group,
        reads: group.reads.map((r) =>
          r.key === custodyKey ? { key: r.key, version: store.getFact(r.key)?.version ?? 0 } : r,
        ),
      },
      () => custodyOf(record, { group_sha256: receipt.group_sha256 }),
    );
    return { twin, acquisition };
  } finally {
    await store.close();
  }
}

/** The release group with its classification read, and the dependency on it, removed. */
export const uncite = (group: CommitGroup): CommitGroup =>
  group.writes.some((w) => w.key.endsWith("/existence-contract"))
    ? {
        ...group,
        reads: group.reads.filter((r) => !r.key.startsWith("referee/")),
        depends_on: group.depends_on.filter((id) => !id.includes("referee")),
      }
    : group;
