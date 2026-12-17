import {
  CollectionExecutionObservationSchema,
  ExistenceContractSchema,
  OWNER_PC_EXISTENCE,
  PC_CAPABILITY_CLOSE,
  PC_OPERATION_PUBLISH_CAPABILITY_DEVELOPMENT_CLOSE,
  PLAYER_CHARACTER_BINDING_KEY,
  PcCapabilityBasisSchema,
  PcCapabilitySchema,
  PcDevelopmentJudgmentAnswerSchema,
  PcIntrinsicAmendmentSchema,
  READ_MODE_NOW,
  REFEREE_OP_I002_DEVELOPMENT,
  TransactionAuthoritySchema,
  compareTime,
  pcCapabilityAmendmentKey,
  pcCapabilityBasisKey,
  pcCapabilityKey,
  pcCapabilityStage,
  refereeDecisionKey,
  temporalTransactionAuthorityKey,
  temporalTransactionKey,
  timeBefore,
  type CanonicalTime,
  type CommitGroup,
  type OwnerFact,
  type PcDevelopmentJudgmentAnswer,
  type StageKey,
  type TransactionAuthority,
} from "@immortalis/contracts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import { pcClaimAt } from "../pc-capability/derive.ts";
import { recordStageEvidence } from "../production/admission.ts";
import { stageGroupId, stageIntentId, transactionCause } from "../temporal/identity.ts";
import { factPin } from "./execution-observation.ts";
import { earnedNativeCollection, writtenFact, type GroupAt } from "./native-finish.ts";
import { timberCollectionAssociation, nativePhysicalCommits } from "./native-initial-close.ts";
import {
  PC_CAPABILITY_DEVELOPMENT_CLOSE_RULE,
  PC_COLLECTION_EXECUTION_OBSERVATION_RULE,
} from "./rules.ts";

type Facts = Pick<ReadonlyMap<string, OwnerFact>, "get">;
type Carrier = Pick<TransactionAuthority, "trigger" | "requested" | "continues" | "context">;
type Vouched = {
  readonly host_id: string;
  readonly claimed_model: string | null;
  readonly judgment: PcDevelopmentJudgmentAnswer;
};

export function developmentEvidence(
  facts: Facts,
  keys: readonly string[],
  at: GroupAt,
  requestId: string,
) {
  if (keys.length === 0 || new Set(keys).size !== keys.length) return undefined;
  const episodes = [];
  for (const key of keys) {
    const record = facts.get(key);
    const observation = CollectionExecutionObservationSchema.safeParse(record?.value);
    const origin = record && at(record.provenance.group_id);
    if (
      !observation.success ||
      !record ||
      !origin ||
      key !== refereeDecisionKey(observation.data.task_id) ||
      !canonicalEqual(origin.group.rule, PC_COLLECTION_EXECUTION_OBSERVATION_RULE) ||
      !canonicalEqual(record, writtenFact(origin, key))
    )
      return undefined;
    const [binding, input, seal, prior] = observation.data.input.refs;
    const settlement = at(seal.group_id);
    const work = at(input.group_id);
    const earned =
      settlement && work && earnedNativeCollection(settlement, seal.fact_key, work, at);
    if (
      !earned ||
      !settlement ||
      origin.receipt.revision <= settlement.receipt.revision ||
      !canonicalEqual(binding, factPin(earned.binding)) ||
      !canonicalEqual(input, factPin(earned.workFact)) ||
      earned.extraction.material_class !== "timber"
    )
      return undefined;
    episodes.push({ observation: observation.data, record, origin, earned, seal, prior });
  }
  episodes.sort((a, b) => (a.earned.work.work_id < b.earned.work.work_id ? -1 : 1));
  if (new Set(episodes.map((e) => e.earned.work.work_id)).size !== episodes.length)
    return undefined;
  const causal = [...episodes].sort(
    (a, b) => a.earned.credit.receipt.revision - b.earned.credit.receipt.revision,
  );
  const final = causal.at(-1)!;
  const pc = final.earned.work.pc_id;
  const key = pcCapabilityKey(pc, "timber-handling");
  const prior = facts.get(key);
  const profile = PcCapabilitySchema.safeParse(prior?.value);
  const initial = prior && at(prior.provenance.group_id);
  const basis = facts.get(pcCapabilityBasisKey(pc, "timber-handling"));
  const established = PcCapabilityBasisSchema.safeParse(basis?.value);
  if (
    !prior ||
    prior.version !== 1 ||
    !profile.success ||
    !initial ||
    profile.data.marker !== null ||
    profile.data.pc_id !== pc ||
    !canonicalEqual(profile.data.close.stage, pcCapabilityStage(pc, "timber-handling")) ||
    !basis ||
    !established.success ||
    profile.data.basis.fact_key !== basis.key ||
    established.data.establishment.method !== "ACCEPTED_GENERATION_HISTORY" ||
    !canonicalEqual(facts.get(PLAYER_CHARACTER_BINDING_KEY), final.earned.binding)
  )
    return undefined;
  for (let i = 0; i < causal.length; i++) {
    const step = causal[i]!;
    const previous = causal[i - 1];
    if (
      step.earned.work.pc_id !== pc ||
      !canonicalEqual(step.prior, factPin(prior)) ||
      !canonicalEqual(step.earned.binding, final.earned.binding) ||
      !canonicalEqual(step.earned.work.pins.mechanism, final.earned.work.pins.mechanism) ||
      step.earned.workCommit.receipt.revision <= initial.receipt.revision ||
      (previous &&
        (previous.earned.credit.receipt.revision >= step.earned.credit.receipt.revision ||
          (compareTime(
            previous.earned.work.derivation.completes_at,
            step.earned.work.derivation.started_at,
          ) ?? 1) > 0))
    )
      return undefined;
  }
  const establishment = established.data.establishment;
  const contract = facts.get(establishment.contract.fact_key);
  const baseline = ExistenceContractSchema.safeParse(contract?.value);
  const locator = establishment.claims[1];
  const authored = baseline.success && locator && pcClaimAt(baseline.data, locator);
  const contractAt = contract && at(contract.provenance.group_id);
  if (
    !contract ||
    !contractAt ||
    !locator ||
    !authored ||
    contract.version !== establishment.contract.version ||
    contractAt.receipt.revision >= initial.receipt.revision
  )
    return undefined;
  const work = episodes.map((e) => factPin(e.earned.workFact));
  const observations = episodes.map((e) => factPin(e.record));
  const limitation = { contract: factPin(contract), locator };
  const process = sha256Canonical({
    pc_id: pc,
    capability_id: "timber-handling",
    predecessor: prior.provenance.group_id,
    final_credit_group: final.earned.credit.group.group_id,
    work,
  });
  const digest = sha256Canonical({
    work,
    observations,
    limitation,
    predecessor: factPin(prior),
    final_credit_group: final.earned.credit.group.group_id,
    final_settlement: final.seal,
  });
  const campaignId = final.earned.settlement.group.campaign_id;
  const taskId = sha256Canonical({
    operation: REFEREE_OP_I002_DEVELOPMENT,
    request_id: requestId,
    campaign_id: campaignId,
    pc_id: pc,
    evidence_digest: digest,
    predecessor: prior.provenance.group_id,
  });
  return {
    episodes,
    final,
    prior,
    profile: profile.data,
    contract,
    limitation,
    authored,
    observations,
    work,
    process,
    digest,
    taskId,
    requestId,
    campaignId,
  };
}

export type DevelopmentEvidence = NonNullable<ReturnType<typeof developmentEvidence>>;

export function acceptedDevelopmentJudgment(evidence: DevelopmentEvidence, judgment: unknown) {
  const parsed = PcDevelopmentJudgmentAnswerSchema.safeParse(judgment);
  if (
    !parsed.success ||
    parsed.data.task_id !== evidence.taskId ||
    parsed.data.classification !== "DEVELOPMENT" ||
    parsed.data.supported_observation_task_ids.length === 0
  )
    return undefined;
  const supported = parsed.data.supported_observation_task_ids.map((id) =>
    evidence.episodes.find((e) => e.observation.task_id === id),
  );
  if (
    supported.some((e) => e === undefined) ||
    !supported.includes(evidence.final) ||
    !supported.some((e) => e?.observation.decision.observed_adjustment !== null) ||
    !supported.some((e) => e?.observation.decision.subsequent_execution !== null)
  )
    return undefined;
  return parsed.data;
}

export function declareDevelopmentClose(
  facts: Facts,
  carrier: Carrier,
  evidence: DevelopmentEvidence,
  historical = false,
) {
  const qualified = timberCollectionAssociation(facts, carrier, historical);
  const { work: eventWork } = evidence;
  if (
    !qualified ||
    qualified.pcId !== evidence.profile.pc_id ||
    eventWork.some((pin) => pin.fact_key === qualified.workFact.key) ||
    !carrier.requested.target ||
    !timeBefore(evidence.final.earned.transaction.outcome.actual_stop, carrier.requested.target) ||
    !canonicalEqual(evidence.final.earned.work.pins.mechanism, qualified.work.pins.mechanism)
  )
    return undefined;
  const [delta, delivery, credit] = qualified.object.dependencies;
  if (!delta || !delivery || !credit) return undefined;
  const stage: StageKey = {
    causal_process_id: `pc-capability-development:${evidence.process}`,
    owner_operation: {
      owner: OWNER_PC_EXISTENCE,
      operation: PC_OPERATION_PUBLISH_CAPABILITY_DEVELOPMENT_CLOSE,
    },
    prospective_result_id: evidence.prior.key,
  };
  const keys = new Set<string>([
    ...evidence.observations.map((p) => p.fact_key),
    ...evidence.work.map((p) => p.fact_key),
    ...evidence.episodes.map((e) => e.seal.fact_key),
    evidence.contract.key,
    PLAYER_CHARACTER_BINDING_KEY,
  ]);
  const reads = Array.from(keys, (key) => ({
    mode: READ_MODE_NOW as typeof READ_MODE_NOW,
    source: { fact_key: key, owner: facts.get(key)!.owner },
    invalidators: [{ fact_key: key }],
  }));
  return {
    declaration: {
      stage,
      reads,
      produces: [
        pcCapabilityAmendmentKey(qualified.pcId, "timber-handling", evidence.process),
        evidence.prior.key,
      ],
      declares_close: { name: PC_CAPABILITY_CLOSE },
    },
    work_group: qualified.workFact.provenance.group_id,
    basis_group: evidence.prior.provenance.group_id,
    physical_stages: [delta.stage, delivery.stage, credit.stage] as [StageKey, StageKey, StageKey],
    development: {
      task_id: evidence.taskId,
      request_id: evidence.requestId,
      evidence_digest: evidence.digest,
      observation_keys: evidence.observations.map((pin) => pin.fact_key),
    },
  };
}

export function developmentValues(
  evidence: DevelopmentEvidence,
  carrier: Carrier,
  stage: StageKey,
  amendmentKey: string,
  time: CanonicalTime,
  host: Vouched,
) {
  const event = PcIntrinsicAmendmentSchema.parse({
    producer: stage.owner_operation,
    causal_basis: {
      process_id: evidence.process,
      final_credit_group: evidence.final.earned.credit.group.group_id,
      final_settlement: evidence.final.seal,
      work: evidence.work,
    },
    effective_time: time,
    old_intrinsic_state: factPin(evidence.prior),
    new_intrinsic_state: {
      pc_id: evidence.profile.pc_id,
      capability_id: "timber-handling",
      marker: "C",
    },
    provenance: {
      evidence_digest: evidence.digest,
      request_id: evidence.requestId,
      observations: evidence.observations,
      limitation: evidence.limitation,
      host: { host_id: host.host_id, claimed_model: host.claimed_model },
      judgment: host.judgment,
    },
  });
  if (!carrier.requested.target || !canonicalEqual(carrier.requested.target, time))
    return undefined;
  return [
    event,
    PcCapabilitySchema.parse({
      ...evidence.profile,
      marker: "C",
      basis: { fact_key: amendmentKey, version: 1 },
      close: { name: PC_CAPABILITY_CLOSE, stage },
    }),
  ] as const;
}

export function developmentGroupViolation(
  group: CommitGroup,
  facts: Facts,
  at: GroupAt,
  historical = false,
): string | null {
  const [eventWrite, profileWrite] = group.writes;
  const event = PcIntrinsicAmendmentSchema.safeParse(eventWrite?.value);
  if (
    !event.success ||
    !eventWrite ||
    !profileWrite ||
    group.writes.length !== 2 ||
    eventWrite.expected_version !== 0 ||
    profileWrite.expected_version !== 1 ||
    !canonicalEqual(group.rule, PC_CAPABILITY_DEVELOPMENT_CLOSE_RULE) ||
    !group.cause.startsWith("transaction:")
  )
    return "the development close is exactly one atomic event and v1-to-v2 update";
  const id = group.cause.slice("transaction:".length);
  const authority = facts.get(temporalTransactionAuthorityKey(id));
  const opening = TransactionAuthoritySchema.safeParse(authority?.value);
  if (
    !authority ||
    !opening.success ||
    !opening.data.native_pc_close?.development ||
    facts.get(temporalTransactionKey(id))
  )
    return "the development close requires its own unsealed native opening";
  const a = opening.data;
  const p = a.native_pc_close!;
  const evidence = developmentEvidence(
    facts,
    p.development!.observation_keys,
    at,
    p.development!.request_id,
  );
  const exact = evidence && declareDevelopmentClose(facts, a, evidence, historical);
  const physical = exact && nativePhysicalCommits(exact, id, at);
  const judgment =
    evidence && acceptedDevelopmentJudgment(evidence, event.data.provenance.judgment);
  const expected =
    judgment &&
    evidence &&
    exact &&
    developmentValues(
      evidence,
      a,
      exact.declaration.stage,
      exact.declaration.produces[0]!,
      event.data.effective_time,
      { ...event.data.provenance.host, judgment },
    );
  const reads = exact?.declaration.reads.map((r) => facts.get(r.source.fact_key)!);
  if (
    !exact ||
    !canonicalEqual(exact, p) ||
    !physical ||
    !expected ||
    !reads ||
    group.cause !== transactionCause(id) ||
    group.group_id !== stageGroupId(exact.declaration.stage) ||
    group.intent_id !== stageIntentId(exact.declaration.stage) ||
    !canonicalEqual(
      group.writes.map((w) => w.key),
      exact.declaration.produces,
    ) ||
    !canonicalEqual(
      group.writes.map((w) => w.value),
      expected,
    ) ||
    !canonicalEqual(
      group.reads,
      reads.map((f) => ({ key: f.key, version: f.version })),
    ) ||
    !canonicalEqual(group.depends_on, [
      ...reads.map((f) => f.provenance.group_id),
      authority.provenance.group_id,
    ])
  )
    return "the development close must rederive the original carrier, evidence, judgment and both exact writes";
  // T-ACT2-R1: the exact StageKey this group was just proved to be, recorded only after every existing owner check passed (inert outside a core's call)
  recordStageEvidence(group, exact.declaration.stage);
  return null;
}

export function isDevelopmentGroup(group: CommitGroup): boolean {
  return group.writes.some((w) => /^pc\/[^/]+\/capability-amendment\//.test(w.key));
}
