/**
 * E-O2 fixtures. A real strict setup run to custody, with the E-O1b acquisition recorded by its real producer. The lawful groups of
 * the three new steps are assembled here from committed facts and receipts, independently of the engine's derivations, so that a
 * test can change one thing at a time. The referee and both runners are scripted doubles: mechanism only.
 */
import {
  ACCESS_CLASS_ENGINE_SEALED,
  CANON_WRITE_AUTHORITY,
  canonicalJson,
  pcExistenceContractKey,
  REFEREE_AUTHORITY,
  refereeDecisionCause,
  refereeDecisionGroupId,
  refereeDecisionIntentId,
  refereeDecisionKey,
  setupAcquisitionKey,
  setupEarnedPlaceKey,
  setupPlaceCorrespondenceKey,
  worldLocusKey,
  worldPcLocusCustodyKey,
  worldSourceConditionKey,
  type CommitGroup,
  type CommitPin,
  type SetupAcquisition,
  type SetupEarnedPlace,
  type SetupPlaceCorrespondence,
  type SetupRecognitionAnswer,
  type SetupRecognitionContext,
  type SetupRecognitionRecord,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  EPISTEMIC_SETUP_RULE,
  nodeFs,
  SETUP_CORRESPONDENCE_RULE,
  SETUP_RECOGNITION_RULE,
  sha256Canonical,
} from "@immortalis/engine";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { PassThrough } from "node:stream";
import { expect } from "vitest";
import { bindHost } from "@immortalis/operator";
import { ProtectedStore } from "../../packages/operator/src/protected-store.ts";
import { serveRefereeMcp } from "../../packages/operator/src/referee-mcp.ts";
import { additionalLocalityId } from "../../packages/operator/src/additional-locality.ts";
import {
  pendingTasks,
  readTask,
  secretPath,
  submitDecision,
} from "../../packages/operator/src/referee-exchange.ts";
import { recordSetupRecognition } from "../../packages/operator/src/setup-recognition.ts";
import { recordSetupAcquisition } from "../../packages/operator/src/setup-acquisition.ts";
import { localityDoc, NEW_LOCUS_ID, NEW_SOURCE_KEY } from "./additional-locality.ts";
import {
  cloneSetup,
  openSetup,
  rebuild,
  RESERVED_ID,
  strictSetupAtCustody,
  type SetupOptions,
  type StrictSetup,
  forceCommit,
} from "./e-o1b-contexts.ts";
import { LOCUS_ID } from "./locality.ts";
import { PC_ID } from "./original-pc.ts";
import { must } from "./temporal.ts";

export { NEW_LOCUS_ID, NEW_SOURCE_KEY, LOCUS_ID, PC_ID };

/** Constraints and two access facts: enough for the recomputed locality identity to drift if the rebuild loses anything. */
export const twoFactLocality = () => {
  const doc = localityDoc();
  doc.locus.constraints.push({ aspect: "approach", statement: "Reached only by the plank walk." });
  doc.source.access_facts.push({ aspect: "season", statement: "Cut only in the dry months." });
  return doc;
};
export const localityIdOf = (setup: StrictSetup, doc = twoFactLocality()) =>
  additionalLocalityId(setup.campaignId, doc);

/** A strict setup that kept the statement and recorded its acquisition. `destination` establishes the linked locality. */
export async function setupWithAcquisition(options: SetupOptions = {}): Promise<StrictSetup> {
  const setup = await strictSetupAtCustody({ locality: twoFactLocality(), ...options });
  const recorded = await recordSetupAcquisition({
    campaignDir: setup.dirs.campaignDir,
    campaignId: setup.campaignId,
    pcId: setup.pcId,
    strictSetupMacKey: setup.strictSetupMacKey,
  });
  if (recorded.status !== "RECORDED")
    throw new Error(`no acquisition: ${JSON.stringify(recorded)}`);
  return setup;
}

/** The addressed commit behind one committed fact or publication intent. */
function commitOf(campaign: CanonicalCampaign, intentId: string) {
  const group = campaign.store.committedGroup(intentId)!;
  const receipt = campaign.store.lookupReceipt(intentId)!;
  const pin: CommitPin = {
    group_id: group.group_id,
    revision: receipt.revision,
    group_sha256: receipt.group_sha256,
  };
  return { group, receipt, pin };
}
const factOf = (campaign: CanonicalCampaign, key: string) => campaign.store.getFact(key)!;
const committedBy = (campaign: CanonicalCampaign, key: string) =>
  commitOf(campaign, factOf(campaign, key).provenance.intent_id);

export const acquisitionOf = (campaign: CanonicalCampaign) => {
  const fact = factOf(campaign, setupAcquisitionKey(PC_ID));
  return { fact, record: fact.value as unknown as SetupAcquisition };
};
export const custodyLocusOf = (campaign: CanonicalCampaign): string =>
  (
    factOf(campaign, worldPcLocusCustodyKey(PC_ID)).value as {
      stationary_locus: { locus: { entity_id: string } };
    }
  ).stationary_locus.locus.entity_id;

const assemble = (
  campaign: CanonicalCampaign,
  p: {
    name: string;
    owner: string;
    facet: string;
    rule: CommitGroup["rule"];
    key: string;
    value: unknown;
    readKeys: readonly string[];
    ids?: { group_id: string; intent_id: string; cause: string };
  },
): CommitGroup => {
  const reads = p.readKeys.map((key) => factOf(campaign, key));
  return {
    campaign_id: campaign.store.head().campaign_id,
    group_id: `e-o2-test:${p.name}`,
    intent_id: `e-o2-test:${p.name}-intent`,
    cause: "e-o2-test:cause",
    ...p.ids,
    owner: p.owner,
    facet: p.facet,
    rule: p.rule,
    authority: { ...CANON_WRITE_AUTHORITY },
    reads: reads.map((f) => ({ key: f.key, version: f.version })),
    depends_on: [...new Set(reads.map((f) => f.provenance.group_id))],
    writes: [
      {
        key: p.key,
        owner: p.owner,
        facet: p.facet,
        value: p.value as CommitGroup["writes"][number]["value"],
        unit: null,
        basis: "e-o2-test:basis",
        secrecy: ACCESS_CLASS_ENGINE_SEALED,
        expected_version: 0,
      },
    ],
  };
};

/** The lawful correspondence over what the campaign holds (the destination variant). */
export function correspondenceGroup(campaign: CanonicalCampaign, localityId: string) {
  const { record: acquisition } = acquisitionOf(campaign);
  const world = acquisition.world_id;
  const stage = (name: string) =>
    commitOf(campaign, `operator-additional-locality-intent:${localityId}:${name}`);
  const record: SetupPlaceCorrespondence = {
    campaign_id: acquisition.campaign_id,
    world_id: world,
    pc_id: PC_ID,
    locus_id: NEW_LOCUS_ID,
    additional_locality_id: localityId,
    link_hash: acquisition.link_hash,
    acquisition: committedBy(campaign, setupAcquisitionKey(PC_ID)).pin,
    locus_commit: stage("locus").pin,
    source_commit: stage("source").pin,
  };
  const group = assemble(campaign, {
    name: "correspondence",
    owner: "world_state",
    facet: "world_locus",
    rule: SETUP_CORRESPONDENCE_RULE,
    key: setupPlaceCorrespondenceKey(world, PC_ID),
    value: record,
    readKeys: [
      setupAcquisitionKey(PC_ID),
      worldLocusKey(world, NEW_LOCUS_ID),
      worldSourceConditionKey(world, NEW_SOURCE_KEY),
      worldPcLocusCustodyKey(PC_ID),
    ],
  });
  return { group, record };
}

/** The task identity, restated: one question per cut, attempt 0. */
export function setupTaskId(campaign: CanonicalCampaign) {
  const { fact, record } = acquisitionOf(campaign);
  return sha256Canonical({
    operation: "SETUP_PLACE_RECOGNITION",
    campaign_id: record.campaign_id,
    pc_id: PC_ID,
    acquisition_group_id: fact.provenance.group_id,
    attempt: 0,
  });
}

/** The delivered context and pinned refs, restated from committed facts. */
export function deliveredOf(campaign: CanonicalCampaign, correspondenceExists: boolean) {
  const { fact, record } = acquisitionOf(campaign);
  const contract = factOf(campaign, pcExistenceContractKey(PC_ID));
  const context: SetupRecognitionContext = {
    operation: "SETUP_PLACE_RECOGNITION",
    statement: { ref: { fact_key: fact.key, version: fact.version }, text: record.statement },
    existence_contract: {
      ref: { fact_key: contract.key, version: contract.version },
      value: contract.value,
    },
    correspondence_exists: correspondenceExists,
  };
  const refs = [fact, contract].map((f) => ({
    fact_key: f.key,
    version: f.version,
    group_id: f.provenance.group_id,
  }));
  return { context, refs };
}

export const HOST = { host_id: "gm-setup-place", claimed_model: null };

// ---- the producer and its scripted game-master host ----

export const exchangeOf = (setup: StrictSetup) => ({
  stateDir: setup.dirs.operatorDir,
  campaignId: setup.campaignId,
  operatorUid: process.getuid!(),
});
export async function bindPlaceHost(setup: StrictSetup) {
  const bound = await bindHost({
    ...exchangeOf(setup),
    hostId: HOST.host_id,
    operations: ["SETUP_PLACE_RECOGNITION"],
  });
  if (!bound.ok) throw new Error(bound.error.message);
}
export const produce = (
  setup: StrictSetup,
  over: Partial<Parameters<typeof recordSetupRecognition>[0]> = {},
) =>
  recordSetupRecognition({
    campaignDir: setup.dirs.campaignDir,
    campaignId: setup.campaignId,
    pcId: setup.pcId,
    strictSetupMacKey: setup.strictSetupMacKey,
    ...over,
  });
/** The questions waiting for an answer, as a bound host's tool server lists them. */
export const pendingQuestions = (setup: StrictSetup) => pendingTasks(exchangeOf(setup));
export async function questionDocument(setup: StrictSetup, taskId: string) {
  const task = await readTask(exchangeOf(setup), taskId);
  if (!task.ok) throw new Error(task.error.message);
  return task.value.document as Record<string, unknown> & { context: SetupRecognitionContext };
}
const hostSecret = (setup: StrictSetup) =>
  readFileSync(secretPath(exchangeOf(setup), HOST.host_id), "utf8").trim();

/** The real referee tool server over in-memory streams, authenticated as the bound host. */
export function refereeTools(setup: StrictSetup) {
  const input = new PassThrough();
  const output = new PassThrough();
  const served = serveRefereeMcp({
    ...exchangeOf(setup),
    hostId: HOST.host_id,
    secret: hostSecret(setup),
    input,
    output,
  });
  const replies = createInterface({ input: output })[Symbol.asyncIterator]();
  let id = 0;
  return {
    async submit(taskId: string, answer: unknown) {
      input.write(
        `${JSON.stringify({
          jsonrpc: "2.0",
          id: ++id,
          method: "tools/call",
          params: { name: "referee_submit_decision", arguments: { task_id: taskId, answer } },
        })}\n`,
      );
      const reply = JSON.parse((await replies.next()).value as string) as {
        result: { isError?: boolean; content: { text: string }[] };
      };
      return { refused: reply.result.isError === true, text: reply.result.content[0]!.text };
    },
    async end() {
      input.end();
      await served;
    },
  };
}

export async function hostAnswers(setup: StrictSetup, taskId: string, answer: unknown) {
  const exchange = exchangeOf(setup);
  return submitDecision(exchange, {
    host_id: HOST.host_id,
    secret: hostSecret(setup),
    task_id: taskId,
    claimed_model: HOST.claimed_model,
    answer,
  });
}
export const recognized = (): SetupRecognitionAnswer => ({
  verdict: "RECOGNIZED",
  ground: null,
  cited: [],
  reason: "The statement unequivocally names something the character can place.",
});
export const withheld = (
  ground: "REFERENT_AMBIGUOUS" | "ESTABLISHED_INCOMPATIBILITY" | "NO_CORRESPONDENCE",
  cited: SetupRecognitionAnswer["cited"] = [],
): SetupRecognitionAnswer => ({
  verdict: "WITHHELD",
  ground,
  cited,
  reason: "SYNTHETIC FIXTURE: a stated causal reason.",
});

export interface RecordOptions {
  readonly answer?: SetupRecognitionAnswer;
  readonly absence?: SetupRecognitionRecord["absence"];
}

/** The lawful recognition record: on the correspondence path unless `absence` is given. */
export function recognitionGroup(campaign: CanonicalCampaign, options: RecordOptions = {}) {
  const { record: acquisition } = acquisitionOf(campaign);
  const present = options.absence === undefined;
  const { context, refs } = deliveredOf(campaign, present);
  const task = setupTaskId(campaign);
  const answer = options.answer ?? (present ? recognized() : withheld("NO_CORRESPONDENCE"));
  const correspondenceKey = setupPlaceCorrespondenceKey(acquisition.world_id, PC_ID);
  const record: SetupRecognitionRecord = {
    operation: "SETUP_PLACE_RECOGNITION",
    task_id: task,
    campaign_id: acquisition.campaign_id,
    world_id: acquisition.world_id,
    subject: { pc_id: PC_ID },
    authority: { ...REFEREE_AUTHORITY },
    host: HOST,
    input: { digest: sha256Canonical(context), refs },
    ...(present
      ? { correspondence: committedBy(campaign, correspondenceKey).pin }
      : { absence: options.absence }),
    ...answer,
  };
  const group = assemble(campaign, {
    name: "recognition",
    owner: "referee_adjudication_kernel",
    facet: "referee_provenance",
    rule: SETUP_RECOGNITION_RULE,
    key: refereeDecisionKey(task),
    value: record,
    readKeys: [
      ...refs.map((r) => r.fact_key),
      ...(present ? [correspondenceKey] : []),
      ...(options.absence?.reason === "PLACE_IS_CURRENT_LOCUS"
        ? [worldPcLocusCustodyKey(PC_ID)]
        : []),
    ],
    ids: {
      group_id: refereeDecisionGroupId(task),
      intent_id: refereeDecisionIntentId(task),
      cause: refereeDecisionCause(task),
    },
  });
  return { group, record };
}

/** The lawful outcome over the committed recognition record. */
export function outcomeGroup(campaign: CanonicalCampaign) {
  const { fact, record: acquisition } = acquisitionOf(campaign);
  const recognitionKey = refereeDecisionKey(setupTaskId(campaign));
  const ruled = factOf(campaign, recognitionKey).value as unknown as SetupRecognitionRecord;
  const correspondenceKey = setupPlaceCorrespondenceKey(acquisition.world_id, PC_ID);
  const core = {
    campaign_id: acquisition.campaign_id,
    world_id: acquisition.world_id,
    pc_id: PC_ID,
    recognition_id: sha256Canonical({
      campaign_id: acquisition.campaign_id,
      pc_id: PC_ID,
      acquisition_group_id: fact.provenance.group_id,
    }),
    recognition: committedBy(campaign, recognitionKey).pin,
    acquisition: committedBy(campaign, setupAcquisitionKey(PC_ID)).pin,
  };
  const record: SetupEarnedPlace =
    ruled.verdict === "RECOGNIZED"
      ? {
          ...core,
          outcome: "RECOGNIZED",
          correspondence: committedBy(campaign, correspondenceKey).pin,
          locus_id: NEW_LOCUS_ID,
          earned_place_id: sha256Canonical({
            campaign_id: acquisition.campaign_id,
            pc_id: PC_ID,
            world_id: acquisition.world_id,
            locus_id: NEW_LOCUS_ID,
          }),
        }
      : { ...core, outcome: "WITHHELD" };
  const group = assemble(campaign, {
    name: "outcome",
    owner: "epistemic_access",
    facet: "epistemic_access",
    rule: EPISTEMIC_SETUP_RULE,
    key: setupEarnedPlaceKey(PC_ID),
    value: record,
    readKeys: [
      recognitionKey,
      setupAcquisitionKey(PC_ID),
      ...(record.outcome === "RECOGNIZED" ? [correspondenceKey] : []),
    ],
  });
  return { group, record };
}

/** A clone of the setup, opened, with the earlier steps committed raw. */
export async function at(
  setup: StrictSetup,
  step: "correspondence" | "recognition" | "outcome",
  options: RecordOptions & { readonly localityId?: string } = {},
) {
  const copy = cloneSetup(setup);
  const campaign = await openSetup(copy);
  if (step !== "correspondence") {
    if (options.absence === undefined)
      await must(
        campaign.store.commit(
          correspondenceGroup(campaign, options.localityId ?? localityIdOf(copy)).group,
        ),
      );
    if (step === "outcome")
      await must(campaign.store.commit(recognitionGroup(campaign, options).group));
  }
  return { copy, campaign };
}
export { RESERVED_ID };
export { WORLD_ID } from "./locality.ts";

// ---- negatives ----

export const absentAt = (
  setup: StrictSetup,
  reason: "PLACE_IS_CURRENT_LOCUS" | "PLACE_NOT_ESTABLISHED",
) => ({
  reason,
  locus_id: reason === "PLACE_IS_CURRENT_LOCUS" ? LOCUS_ID : NEW_LOCUS_ID,
  additional_locality_id:
    reason === "PLACE_IS_CURRENT_LOCUS" ? "f".repeat(32) : localityIdOf(setup),
});

export type Value = Record<string, unknown>;
export const valueOf = (group: CommitGroup) => group.writes[0]!.value as unknown as Value;
/** The same group with its one record edited. */
export const withValue = (group: CommitGroup, edit: (v: Value) => unknown): CommitGroup => ({
  ...group,
  writes: [
    { ...group.writes[0]!, value: edit(valueOf(group)) as CommitGroup["writes"][number]["value"] },
  ],
});
export const withWrite = (
  group: CommitGroup,
  patch: Partial<CommitGroup["writes"][number]>,
): CommitGroup => ({ ...group, writes: [{ ...group.writes[0]!, ...patch }] });
export const pinOfValue = (group: CommitGroup, field: string) => valueOf(group)[field] as CommitPin;
export const repin = (group: CommitGroup, field: string, patch: Partial<CommitPin>) =>
  withValue(group, (v) => ({ ...v, [field]: { ...(v[field] as CommitPin), ...patch } }));

/** Real admission refuses the raw group with exactly this code and message, and nothing is written. */
export async function expectRefused(
  setup: StrictSetup,
  campaign: CanonicalCampaign,
  group: CommitGroup,
  code: string,
  message: string,
) {
  const before = setup.journal();
  const result = await campaign.store.commit(group);
  expect(result.ok ? ["committed"] : [result.error.code, result.error.message]).toEqual([
    code,
    message,
  ]);
  expect(setup.journal()).toBe(before);
}

/** The lawful group of one step over what the campaign holds. */
export const lawfulGroup = (
  setup: StrictSetup,
  campaign: CanonicalCampaign,
  step: "correspondence" | "recognition" | "outcome",
  options: RecordOptions = {},
): CommitGroup =>
  step === "correspondence"
    ? correspondenceGroup(campaign, localityIdOf(setup)).group
    : step === "recognition"
      ? recognitionGroup(campaign, options).group
      : outcomeGroup(campaign).group;

/** The recorded journal's groups, to be altered and written again by the permissive writer into a fresh package. */
export async function rebuildHistory(
  setup: StrictSetup,
  transform: (groups: CommitGroup[]) => CommitGroup[],
): Promise<StrictSetup> {
  const groups = setup
    .journal()
    .split("\n")
    .filter(Boolean)
    .map((line) => (JSON.parse(line) as { group: CommitGroup }).group);
  // an empty twin first: the altered history may hold more commits than the original, or fewer
  const twin = await rebuild(setup, () => null);
  await forceCommit(twin, ...transform(groups));
  return twin;
}

/** Reads and dependencies retargeted at what an altered history actually holds, so that only the rule under test refuses. */
export function retarget(group: CommitGroup, campaign: CanonicalCampaign): CommitGroup {
  const held = group.reads.flatMap((r) => campaign.store.getFact(r.key) ?? []);
  return {
    ...group,
    reads: held.map((f) => ({ key: f.key, version: f.version })),
    depends_on: [...new Set(held.map((f) => f.provenance.group_id))],
  };
}

export const linkDir = (setup: StrictSetup) => join(setup.dirs.operatorDir, "setup-author-links");
/** Replaces the retained, authenticated author-link receipt with an edited one, sealed under the same key. */
export async function rewriteReceipt(
  setup: StrictSetup,
  alter: (receipt: { link: Value; [field: string]: unknown }) => unknown,
) {
  const dir = linkDir(setup);
  const store = () =>
    new ProtectedStore({
      dir,
      format: "immortalis-setup-author-link-store",
      macKey: setup.strictSetupMacKey,
      fs: nodeFs,
    });
  const name = canonicalJson([setup.campaignId, setup.pcId]);
  const held = await must(store().get(name));
  rmSync(dir, { recursive: true });
  mkdirSync(dir, { mode: 0o700 });
  await must(store().create(name, alter(held as { link: Value })));
}

export const STEPS = ["correspondence", "recognition", "outcome"] as const;
export type Step = (typeof STEPS)[number];
export const BAD_HASH = "b".repeat(64);
export const without = (group: CommitGroup, readKey: (key: string) => boolean): CommitGroup => ({
  ...group,
  reads: group.reads.filter((r) => !readKey(r.key)),
});
export const dropDependency = (group: CommitGroup, id: string): CommitGroup => ({
  ...group,
  depends_on: group.depends_on.filter((d) => d !== id),
});
export const set = (patch: Value) => (g: CommitGroup) => withValue(g, (v) => ({ ...v, ...patch }));
export const refsOf = (g: CommitGroup) =>
  (valueOf(g)["input"] as { refs: { group_id: string }[] }).refs;

/** A second, separately lawful write of the same kind: only the one-write rule can refuse the group. */
export function second(step: Step, g: CommitGroup): CommitGroup {
  const w = g.writes[0]!;
  const v = valueOf(g);
  const other =
    step === "recognition"
      ? { key: refereeDecisionKey(BAD_HASH), value: { ...v, task_id: BAD_HASH } }
      : {
          key: w.key.replace(`/pc/${PC_ID}/`, "/pc/pc-other/"),
          value: { ...v, pc_id: "pc-other" },
        };
  return { ...g, writes: [w, { ...w, ...(other as Pick<typeof w, "key" | "value">) }] };
}

export const omit = (value: Value, key: string): Value =>
  Object.fromEntries(Object.entries(value).filter(([name]) => name !== key));
