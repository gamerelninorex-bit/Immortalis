import {
  CollectionExecutionObservationSchema,
  ExistenceContractSchema,
  FACET_REFEREE_PROVENANCE,
  OWNER_REFEREE_KERNEL,
  PC_CAPABILITY_CLOSE,
  PLAYER_CHARACTER_BINDING_KEY,
  PopulationPcOccupancySchema,
  PopulationPcRepresentationSchema,
  PcCapabilitySchema,
  PcCollectionCommitmentSchema,
  PcCollectionReachDecisionSchema,
  REFEREE_AUTHORITY,
  REFEREE_DECISION_BASIS,
  REFEREE_OP_PC_COLLECTION_EXECUTION,
  REFEREE_SECRECY,
  ResolutionTransactionSchema,
  pcCapabilityKey,
  pcCapabilityStage,
  refereeDecisionCause,
  refereeDecisionGroupId,
  refereeDecisionIntentId,
  refereeDecisionKey,
  temporalTransactionKey,
  type CollectionExecutionObservation,
  type CommitGroup,
  type CommitReceipt,
  type OwnerFact,
  type RefereeInputRef,
} from "@immortalis/contracts";
import {
  admissionCommittedGroup,
  admissionFactRevision,
  type AdmissionHistory,
  type CampaignState,
} from "../commit/campaign-core.ts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import { reject, type Rejection } from "../owners/rejection.ts";
import { pcClaimAt } from "../pc-capability/derive.ts";
import { stageGroupId } from "../temporal/identity.ts";
import {
  earnedNativeCollection,
  originalRead,
  writtenFact,
  type GroupAt,
} from "./native-finish.ts";
import { timberCollectionAssociation } from "./native-initial-close.ts";
import {
  ACT_1A1_ADMISSION_SPEC_LOCK_SHA256,
  PC_COLLECTION_EXECUTION_OBSERVATION_RULE,
} from "./rules.ts";

export const factPin = (f: OwnerFact): RefereeInputRef => ({
  fact_key: f.key,
  version: f.version,
  group_id: f.provenance.group_id,
});

type FactAt = (key: string) => OwnerFact | undefined;
type FactRevision = (key: string) => number | undefined;

export function collectionExecutionCut(
  campaignId: string,
  settlementKey: string,
  getFact: FactAt,
  groupAt: GroupAt,
  issuedAt: FactRevision,
  historical = false,
) {
  const settlementFact = getFact(settlementKey);
  const settlement = settlementFact && groupAt(settlementFact.provenance.group_id);
  const t = ResolutionTransactionSchema.safeParse(settlementFact?.value);
  if (!settlementFact || settlementFact.version !== 1 || !settlement || !t.success)
    return undefined;
  const work = getFact(t.data.trigger.ref);
  const workGroup = work && groupAt(work.provenance.group_id);
  const finish = workGroup && earnedNativeCollection(settlement, settlementKey, workGroup, groupAt);
  if (!work || !finish) return undefined;

  const bound = timberCollectionAssociation({ get: getFact }, t.data, historical);
  if (!bound || !canonicalEqual(bound.workFact, finish.workFact)) return undefined;
  const { pcId, basisFact } = bound;
  const original = pcCapabilityStage(pcId, "timber-handling");
  const capability = getFact(pcCapabilityKey(pcId, "timber-handling"));
  const pc = PcCapabilitySchema.safeParse(capability?.value);
  const initial = capability && groupAt(capability.provenance.group_id);
  if (
    !capability ||
    capability.version !== 1 ||
    !pc.success ||
    pc.data.pc_id !== pcId ||
    pc.data.capability_id !== "timber-handling" ||
    pc.data.marker !== null ||
    pc.data.close.name !== PC_CAPABILITY_CLOSE ||
    !canonicalEqual(pc.data.close.stage, original) ||
    pc.data.basis.fact_key !== basisFact.key ||
    pc.data.basis.version !== basisFact.version ||
    !initial ||
    initial.group.group_id !== stageGroupId(original) ||
    !initial.group.cause.startsWith("transaction:") ||
    initial.receipt.revision >= finish.workCommit.receipt.revision
  )
    return undefined;

  const initialSealKey = temporalTransactionKey(initial.group.cause.slice("transaction:".length));
  const initialSeal = getFact(initialSealKey);
  const initialSealCommit = initialSeal && groupAt(initialSeal.provenance.group_id);
  const first = ResolutionTransactionSchema.safeParse(initialSeal?.value);
  if (
    !initialSealCommit ||
    !first.success ||
    initialSealCommit.receipt.revision >= finish.workCommit.receipt.revision ||
    initialSealCommit.receipt.revision <= initial.receipt.revision ||
    !first.data.stages.some(
      (s) =>
        s.group_id === initial.group.group_id &&
        canonicalEqual(s.stage, original) &&
        s.group_sha256 === initial.receipt.group_sha256,
    )
  )
    return undefined;
  const initialWork = getFact(first.data.trigger.ref);
  const initialWorkGroup = initialWork && groupAt(initialWork.provenance.group_id);
  const prior =
    initialWorkGroup &&
    earnedNativeCollection(initialSealCommit, initialSealKey, initialWorkGroup, groupAt);
  if (
    !prior ||
    prior.work.pc_id !== pcId ||
    prior.extraction.material_class !== "timber" ||
    !canonicalEqual(prior.work.pins.mechanism, finish.work.pins.mechanism) ||
    !canonicalEqual(getFact(PLAYER_CHARACTER_BINDING_KEY), finish.binding)
  )
    return undefined;

  const primary: readonly OwnerFact[] = [finish.binding, work, settlementFact, capability];
  const keys = new Set(primary.map((f) => f.key));
  const issuance = new Map<string, { readonly group_id: string; readonly version: number }>();
  for (const record of [settlement, ...finish.physical]) {
    for (const w of record.group.writes) {
      keys.add(w.key);
      issuance.set(w.key, { group_id: record.group.group_id, version: w.expected_version + 1 });
    }
  }
  const originalGroups = [finish.workCommit];
  const originalWorkCommit = finish.workCommit;
  const { pins } = finish.work;
  function readGroup(
    pin: { readonly fact_key: string; readonly version: number },
    from = originalWorkCommit,
  ) {
    const fact = originalRead(from, pin.fact_key, pin.version, groupAt);
    const issuer = fact && groupAt(fact.provenance.group_id);
    if (issuer) originalGroups.push(issuer);
    return issuer && fact;
  }
  const commitmentRecord = readGroup(pins.commitment);
  const commitment = PcCollectionCommitmentSchema.safeParse(commitmentRecord?.value);
  const request = readGroup(pins.request);
  const reachRecord = readGroup(pins.reach);
  const reach = PcCollectionReachDecisionSchema.safeParse(reachRecord?.value);
  const occupancyRecord = readGroup(pins.occupancy);
  const occupancy = PopulationPcOccupancySchema.safeParse(occupancyRecord?.value);
  const mechanism = readGroup(pins.mechanism);
  if (!commitment.success || !request || !reach.success || !occupancy.success || !mechanism)
    return undefined;

  const commitmentGroup = groupAt(commitmentRecord!.provenance.group_id)!;
  if (initialSealCommit.receipt.revision >= commitmentGroup.receipt.revision) return undefined;
  const attestation = readGroup(commitment.data.basis.cycle.attestation, commitmentGroup);
  const occupancyGroup = groupAt(occupancyRecord!.provenance.group_id)!;
  const representationRecord = readGroup(occupancy.data.representation, occupancyGroup);
  const representation = PopulationPcRepresentationSchema.safeParse(representationRecord?.value);
  if (!attestation || !representation.success || !representation.data.scope) return undefined;
  const representationGroup = groupAt(representationRecord!.provenance.group_id)!;
  if (!readGroup(representation.data.scope, representationGroup)) return undefined;
  const scene = reach.data.scene_evidence;
  const reachGroup = groupAt(reachRecord!.provenance.group_id)!;
  // The original reach record carries its scene pins in its value. The owner does not duplicate those
  // pins in its group read list. Resolve the exact versions through the current issuance addresses:
  // reach, then physical admission, require these same scene versions for a successful finish.
  for (const pin of [scene.world, scene.locus, scene.closure, ...scene.ledgers]) {
    const fact = getFact(pin.fact_key);
    const issuer = fact && groupAt(fact.provenance.group_id);
    if (
      !issuer ||
      fact?.version !== pin.version ||
      issuer.receipt.revision >= reachGroup.receipt.revision ||
      !canonicalEqual(fact, writtenFact(issuer, pin.fact_key))
    )
      return undefined;
    originalGroups.push(issuer);
  }
  for (const key of originalGroups.flatMap((g) => g.group.reads.map((r) => r.key))) keys.add(key);
  for (const pin of [
    scene.world,
    scene.locus,
    scene.closure,
    ...scene.ledgers,
    occupancy.data.representation,
    representation.data.scope,
    ...representation.data.ledgers,
  ])
    keys.add(pin.fact_key);
  keys.add(finish.custody.key);
  if (bound.basis.establishment.method !== "ACCEPTED_GENERATION_HISTORY") return undefined;
  const contractPin = bound.basis.establishment.contract;
  const contract = getFact(contractPin.fact_key);
  const accepted = ExistenceContractSchema.safeParse(contract?.value);
  if (
    !contract ||
    contract.version !== contractPin.version ||
    !accepted.success ||
    !pcClaimAt(accepted.data, bound.limitation)
  )
    return undefined;
  keys.add(contract.key);

  const ordered = [
    ...primary.map((f) => f.key),
    ...[...keys].filter((key) => !primary.some((f) => f.key === key)).sort(),
  ];
  const live: OwnerFact[] = [];
  const R = settlement.receipt.revision;
  for (const key of ordered) {
    const fact = getFact(key);
    const at = issuedAt(key);
    const original = issuance.get(key);
    if (
      !fact ||
      at === undefined ||
      at > R ||
      (original &&
        (fact.version !== original.version || fact.provenance.group_id !== original.group_id))
    )
      return undefined;
    live.push(fact);
  }
  const refs = [
    factPin(primary[0]!),
    factPin(primary[1]!),
    factPin(primary[2]!),
    factPin(primary[3]!),
  ];
  const taskId = sha256Canonical({
    operation: REFEREE_OP_PC_COLLECTION_EXECUTION,
    campaign_id: campaignId,
    pc_id: pcId,
    capability_id: "timber-handling",
    work_key: work.key,
    settlement_group_id: settlement.group.group_id,
  });
  const context = {
    refs,
    premises: live.map(factPin),
    basis: t.data.outcome.actual_stop,
    interval: { from: finish.work.derivation.started_at, to: finish.work.derivation.completes_at },
  };
  return {
    taskId,
    pcId,
    finish,
    context,
    refs,
    live,
    digest: sha256Canonical(context),
    limitation: { contract: factPin(contract), locator: bound.limitation },
  };
}

export function isCollectionObservationGroup(group: CommitGroup): boolean {
  return group.writes.some(
    (w) =>
      (w.value as { operation?: unknown } | null)?.operation === REFEREE_OP_PC_COLLECTION_EXECUTION,
  );
}

export function checkCollectionObservation(
  group: CommitGroup,
  state: CampaignState,
  history: AdmissionHistory | undefined,
  receipt?: CommitReceipt,
): Rejection | null {
  if (!isCollectionObservationGroup(group)) return null;
  const refuse = (message: string) => reject("REFERENCE_INVALID", message);
  const [w] = group.writes;
  const parsed = CollectionExecutionObservationSchema.safeParse(w?.value);
  if (
    !w ||
    !parsed.success ||
    group.writes.length !== 1 ||
    w.expected_version !== 0 ||
    w.unit !== null ||
    w.basis !== REFEREE_DECISION_BASIS ||
    w.secrecy !== REFEREE_SECRECY ||
    group.owner !== OWNER_REFEREE_KERNEL ||
    group.facet !== FACET_REFEREE_PROVENANCE ||
    w.owner !== group.owner ||
    w.facet !== group.facet ||
    !canonicalEqual(group.rule, PC_COLLECTION_EXECUTION_OBSERVATION_RULE) ||
    (receipt && receipt.basis.spec_lock_sha256 !== ACT_1A1_ADMISSION_SPEC_LOCK_SHA256)
  )
    return refuse("the observation is one sealed record under its exclusive adopted rule");

  const r: CollectionExecutionObservation = parsed.data;
  const cut = collectionExecutionCut(
    state.campaign_id,
    r.input.refs[2].fact_key,
    (key) => state.facts.get(key),
    (id) => admissionCommittedGroup(history, state, id),
    (key) => admissionFactRevision(history, state, key),
    receipt !== undefined,
  );
  if (
    !cut ||
    r.campaign_id !== state.campaign_id ||
    r.subject.pc_id !== cut.pcId ||
    r.task_id !== cut.taskId ||
    r.decision.task_id !== cut.taskId ||
    !canonicalEqual(r.authority, REFEREE_AUTHORITY) ||
    !canonicalEqual(r.input.refs, cut.refs) ||
    !canonicalEqual(r.input.observed_at, cut.context.basis) ||
    r.input.digest !== cut.digest ||
    w.key !== refereeDecisionKey(cut.taskId) ||
    group.group_id !== refereeDecisionGroupId(cut.taskId) ||
    group.intent_id !== refereeDecisionIntentId(cut.taskId) ||
    group.cause !== refereeDecisionCause(cut.taskId) ||
    !canonicalEqual(
      group.reads,
      cut.live.map((f) => ({ key: f.key, version: f.version })),
    ) ||
    !canonicalEqual(group.depends_on, [...new Set(cut.live.map((f) => f.provenance.group_id))])
  )
    return refuse(
      "the retained observation must rederive its exact native finish and live pre-state",
    );
  return null;
}
