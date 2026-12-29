import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import {
  CANON_WRITE_AUTHORITY,
  CollectionExecutionObservationAnswerSchema,
  FACET_REFEREE_PROVENANCE,
  FACET_PC_CAPABILITY_PROFILE,
  OWNER_PC_EXISTENCE,
  PC_OPERATION_PUBLISH_CAPABILITY_DEVELOPMENT_CLOSE,
  OWNER_REFEREE_KERNEL,
  REFEREE_AUTHORITY,
  REFEREE_DECISION_BASIS,
  REFEREE_OP_PC_COLLECTION_EXECUTION,
  REFEREE_OP_I002_DEVELOPMENT,
  REFEREE_SECRECY,
  extractionReserveCredit,
  fail,
  refereeDecisionCause,
  refereeDecisionGroupId,
  refereeDecisionIntentId,
  refereeDecisionKey,
  type CommitGroup,
  type CommitReceipt,
  type NativeCollectionCloseDeclaration,
  type PcDevelopmentJudgmentAnswer,
  type ResolutionRequest,
  type StageKey,
} from "@immortalis/contracts";
import type { CampaignState } from "../commit/campaign-core.ts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import { stageGroupId, transactionCause } from "../temporal/identity.ts";
import {
  StageUnresolvedError,
  type StageInput,
  type StageProvider,
  type StageWrite,
} from "../temporal/providers.ts";
import type { CampaignStore } from "../persistence/store.ts";
import type { FileCampaignStore } from "../persistence/file-package.ts";
import { matchesAct1a1Answer, type Act1a1AnswerProof } from "./authenticated-answer.ts";
import type { collectionExecutionCut } from "./execution-observation.ts";
import {
  PC_COLLECTION_EXECUTION_OBSERVATION_RULE,
  PC_CAPABILITY_DEVELOPMENT_CLOSE_RULE,
} from "./rules.ts";

interface ObservationWitness {
  readonly observationWitness: never;
}

const witnesses = new WeakMap<
  object,
  {
    readonly digest: string;
    readonly state: () => CampaignState;
    readonly current: () => boolean;
  }
>();

/** Admission consumes the one opaque witness while the file store holds its serialized queue slot. */
export function consumeObservationWitness(
  witness: ObservationWitness | undefined,
  group: CommitGroup,
  state: CampaignState,
): boolean {
  if (!witness) return false;
  const issued = witnesses.get(witness);
  witnesses.delete(witness);
  return (
    issued !== undefined &&
    issued.state() === state &&
    issued.digest === sha256Canonical(group) &&
    issued.current()
  );
}

export type { ObservationWitness };

const freshSettlements = new WeakMap<CommitReceipt, { store: CampaignStore; started: number }>();

/** Called by the trusted native coordinator only for an original, non-adopted finish receipt. */
export function recognizeNativeCollectionFinish(
  store: CampaignStore,
  receipt: CommitReceipt,
): void {
  freshSettlements.set(receipt, { store, started: performance.now() });
}

interface VouchedAnswer {
  readonly host_id: string;
  readonly claimed_model: string | null;
  readonly answer: unknown;
  readonly protectedProof?: Act1a1AnswerProof;
}

export interface TrustedObservationCapture {
  readonly taskId: string;
  readonly context: NonNullable<ReturnType<typeof collectionExecutionCut>>["context"];
  readonly digest: string;
  /** Available only to the campaign broker holding this engine-backed capture. */
  submit(
    atPublication: (
      publish: (
        store: FileCampaignStore,
      ) => ReturnType<FileCampaignStore["commitCollectionObservation"]>,
    ) => ReturnType<FileCampaignStore["commitCollectionObservation"]>,
    readVerifiedAnswer: () => Promise<VouchedAnswer | undefined>,
  ): ReturnType<FileCampaignStore["commitCollectionObservation"]>;
  bindNonce(nonce: string): void;
  isOpen(): boolean;
  close(): void;
}

/**
 * Trusted finish ingress. The original live finish supplies the receipt at its settlement cut.
 * The bound referee ingress verifies the nonce and host. Publication uses the same derived cut under
 * the serialized store-open instance that executes the queued commit.
 */
export async function openCollectionObservation(
  store: FileCampaignStore,
  envelope: { readonly settlementKey: string; readonly receipt: CommitReceipt },
  hostKeys: ReadonlyMap<string, string>,
): Promise<TrustedObservationCapture | undefined> {
  const fresh = freshSettlements.get(envelope.receipt);
  if (fresh?.store !== store) return undefined;
  freshSettlements.delete(envelope.receipt);
  const deadline = fresh.started + 60_000;
  const [{ collectionExecutionCut }, { addressedStoreGroup, writtenFact }] = await Promise.all([
    import("./execution-observation.ts"),
    import("./native-finish.ts"),
  ]);
  if (
    hostKeys.size === 0 ||
    performance.now() >= deadline ||
    store.head().revision !== envelope.receipt.revision
  )
    return undefined;
  const derive = (store: FileCampaignStore) =>
    collectionExecutionCut(
      store.head().campaign_id,
      envelope.settlementKey,
      (key) => store.getFact(key),
      (id) => addressedStoreGroup(store, id),
      (key) => {
        const fact = store.getFact(key);
        const record = fact && addressedStoreGroup(store, fact.provenance.group_id);
        return record && canonicalEqual(fact, writtenFact(record, key))
          ? record.receipt.revision
          : undefined;
      },
    );
  const cut = derive(store);
  if (
    !cut ||
    cut.finish.settlement.group.group_id !== envelope.receipt.group_id ||
    cut.finish.settlement.receipt.revision !== envelope.receipt.revision ||
    store.lookupReceipt(refereeDecisionIntentId(cut.taskId))
  )
    return undefined;
  const hosts = new Map(hostKeys);
  let nonce: string | undefined;
  let open = true;
  let attempted = false;
  const current = () => open && performance.now() < deadline;
  const refuse = () => fail("AUTHORITY_DENIED", "the observation capture is unavailable");
  return Object.freeze({
    taskId: cut.taskId,
    context: cut.context,
    digest: cut.digest,
    async submit(atPublication, readVerifiedAnswer) {
      if (!current() || attempted) return refuse();
      attempted = true;
      const answer = await readVerifiedAnswer();
      if (
        !answer ||
        !nonce ||
        !current() ||
        !matchesAct1a1Answer(
          answer,
          {
            campaignId: cut.finish.settlement.group.campaign_id,
            operation: REFEREE_OP_PC_COLLECTION_EXECUTION,
            taskId: cut.taskId,
            nonce,
          },
          hosts.get(answer.host_id),
        )
      )
        return refuse();
      const decision = CollectionExecutionObservationAnswerSchema.safeParse(answer.answer);
      if (!decision.success || decision.data.task_id !== cut.taskId) return refuse();
      return atPublication((store) => {
        if (!current()) return Promise.resolve(refuse());
        const pre = derive(store);
        if (!pre || pre.digest !== cut.digest || !current()) return Promise.resolve(refuse());
        const group: CommitGroup = {
          campaign_id: store.head().campaign_id,
          owner: OWNER_REFEREE_KERNEL,
          facet: FACET_REFEREE_PROVENANCE,
          group_id: refereeDecisionGroupId(cut.taskId),
          intent_id: refereeDecisionIntentId(cut.taskId),
          cause: refereeDecisionCause(cut.taskId),
          authority: { ...CANON_WRITE_AUTHORITY },
          rule: PC_COLLECTION_EXECUTION_OBSERVATION_RULE,
          reads: pre.live.map((f) => ({ key: f.key, version: f.version })),
          depends_on: [...new Set(pre.live.map((f) => f.provenance.group_id))],
          writes: [
            {
              key: refereeDecisionKey(cut.taskId),
              owner: OWNER_REFEREE_KERNEL,
              facet: FACET_REFEREE_PROVENANCE,
              expected_version: 0,
              unit: null,
              basis: REFEREE_DECISION_BASIS,
              secrecy: REFEREE_SECRECY,
              value: {
                record_version: 1,
                operation: REFEREE_OP_PC_COLLECTION_EXECUTION,
                task_id: cut.taskId,
                campaign_id: store.head().campaign_id,
                authority: { ...REFEREE_AUTHORITY },
                host: { host_id: answer.host_id, claimed_model: answer.claimed_model },
                subject: { pc_id: cut.pcId },
                attempt: 0,
                input: {
                  digest: cut.digest,
                  candidate_digest: null,
                  candidate: null,
                  statement_digest: null,
                  statement: null,
                  capability_id: "timber-handling",
                  observed_at: cut.context.basis,
                  refs: cut.refs,
                },
                decision: decision.data,
                verdict: "OBSERVATION_RETAINED",
              },
            },
          ],
        };
        const witness = Object.freeze({}) as ObservationWitness;
        witnesses.set(witness, {
          digest: sha256Canonical(group),
          state: () => store.canonicalState(),
          current,
        });
        return store.commitCollectionObservation(group, witness);
      });
    },
    bindNonce(value) {
      nonce ??= value;
    },
    isOpen: () => current() && !attempted,
    close() {
      open = false;
    },
  } satisfies TrustedObservationCapture);
}

export interface AdjudicatedDevelopment {
  readonly adjudicatedDevelopment: never;
}

const developmentPlans = new WeakMap<
  object,
  {
    readonly sha: string;
    readonly requestId: string;
    readonly keys: readonly string[];
    readonly host: {
      host_id: string;
      claimed_model: string | null;
      judgment: PcDevelopmentJudgmentAnswer;
    };
  }
>();

export function hasAdjudicatedDevelopment(handle: AdjudicatedDevelopment): boolean {
  return developmentPlans.has(handle);
}

/** The GM requests reassessment against exact retained observation IDs only. */
export async function openDevelopmentJudgment(
  store: FileCampaignStore,
  ids: readonly string[],
  host: { readonly id: string; readonly keyDigest: string },
) {
  const { addressedStoreGroup } = await import("./native-finish.ts");
  const { developmentEvidence, acceptedDevelopmentJudgment } = await import("./development.ts");
  const keys = ids.map(refereeDecisionKey);
  const evidence = developmentEvidence(
    { get: (key) => store.getFact(key) },
    keys,
    (group) => addressedStoreGroup(store, group),
    randomUUID(),
  );
  if (!evidence) return undefined;
  let nonce: string | undefined;
  return {
    taskId: evidence.taskId,
    digest: evidence.digest,
    finalCredit: evidence.final.earned.credit.group.group_id,
    predecessor: evidence.prior.provenance.group_id,
    context: {
      prior: { reference: evidence.prior.provenance.group_id, value: evidence.profile },
      limitation: { ...evidence.limitation, claim: evidence.authored },
      episodes: evidence.episodes.map((e) => ({
        observation: e.observation,
        work: e.earned.work,
        settlement: e.seal,
        credit_group_id: e.earned.credit.group.group_id,
        credited_quantity: extractionReserveCredit(e.earned.extraction),
      })),
    },
    bindNonce(value: string) {
      nonce ??= value;
    },
    async judge(readVerifiedAnswer: () => Promise<VouchedAnswer | undefined>) {
      const answer = await readVerifiedAnswer();
      if (
        !answer ||
        !nonce ||
        host.id !== answer.host_id ||
        !matchesAct1a1Answer(
          answer,
          {
            campaignId: evidence.campaignId,
            operation: REFEREE_OP_I002_DEVELOPMENT,
            taskId: evidence.taskId,
            nonce,
          },
          host.keyDigest,
        )
      )
        return undefined;
      const judgment = acceptedDevelopmentJudgment(evidence, answer.answer);
      if (!judgment) return undefined;
      const handle = Object.freeze({}) as AdjudicatedDevelopment;
      developmentPlans.set(handle, {
        sha: evidence.digest,
        requestId: evidence.requestId,
        keys,
        host: { host_id: answer.host_id, claimed_model: answer.claimed_model, judgment },
      });
      return handle;
    },
  };
}

const preparedStages = new WeakMap<StageKey, (input: StageInput) => readonly StageWrite[]>();

/** The operation is installed only against a prepared native carrier. */
export const pcDevelopmentCloseProvider: StageProvider = {
  owner: OWNER_PC_EXISTENCE,
  facet: FACET_PC_CAPABILITY_PROFILE,
  operation: PC_OPERATION_PUBLISH_CAPABILITY_DEVELOPMENT_CLOSE,
  rule: PC_CAPABILITY_DEVELOPMENT_CLOSE_RULE,
  compute(input) {
    const compute = preparedStages.get(input.stage);
    if (!compute)
      throw new StageUnresolvedError("SOURCE_ABSENT", "no authenticated judgment for this carrier");
    return compute(input);
  },
};

/** Re-derive the adjudicated plan at the next eligible player-native carrier. */
export async function nativeDevelopmentPlan(
  store: FileCampaignStore,
  carrier: ResolutionRequest,
  handle: AdjudicatedDevelopment,
): Promise<PreparedDevelopment | undefined> {
  const owned = developmentPlans.get(handle);
  if (!owned) return undefined;
  const [logic, { addressedStoreGroup }] = await Promise.all([
    import("./development.ts"),
    import("./native-finish.ts"),
  ]);
  const facts = { get: (key: string) => store.getFact(key) };
  const at = (groupId: string) => addressedStoreGroup(store, groupId);
  const evidence = logic.developmentEvidence(facts, owned.keys, at, owned.requestId);
  const plan = evidence && logic.declareDevelopmentClose(facts, carrier, evidence);
  if (!plan || !evidence || evidence.digest !== owned.sha) return undefined;
  developmentPlans.delete(handle);
  const { declaration } = plan;
  let expectedValues: ReturnType<typeof logic.developmentValues>;
  preparedStages.set(declaration.stage, (input) => {
    const values = logic.developmentValues(
      evidence,
      carrier,
      declaration.stage,
      declaration.produces[0]!,
      input.span.to,
      owned.host,
    );
    if (!values)
      throw new StageUnresolvedError(
        "SOURCE_INVALID",
        "the carrier no longer matches the adjudicated judgment",
      );
    expectedValues = values;
    return declaration.produces.map((key, i) => ({
      key,
      value: values[i] as never,
      unit: null,
      basis: REFEREE_DECISION_BASIS,
      secrecy: REFEREE_SECRECY,
    }));
  });
  let attempted = false;
  return {
    plan,
    provider: pcDevelopmentCloseProvider,
    commit(group) {
      if (
        attempted ||
        group.cause !== transactionCause(carrier.transaction_id) ||
        group.group_id !== stageGroupId(declaration.stage) ||
        !expectedValues ||
        !canonicalEqual(
          group.writes.map((w) => w.value),
          expectedValues,
        )
      )
        return Promise.resolve(
          fail("AUTHORITY_DENIED", "the development publication is unavailable"),
        );
      attempted = true;
      const witness = Object.freeze({}) as ObservationWitness;
      witnesses.set(witness, {
        digest: sha256Canonical(group),
        state: () => store.canonicalState(),
        current: () => true,
      });
      return store.commitNativeDevelopment(group, witness);
    },
  };
}

export interface PreparedDevelopment {
  readonly plan: NativeCollectionCloseDeclaration;
  readonly provider: StageProvider;
  commit(group: CommitGroup): ReturnType<FileCampaignStore["commitNativeDevelopment"]>;
}
