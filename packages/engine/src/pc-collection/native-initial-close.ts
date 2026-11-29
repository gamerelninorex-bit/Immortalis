import {
  ExistenceContractSchema,
  ORIGINAL_ACTIVATION,
  PC_COLLECTION_FINISH_TRIGGER,
  PC_ESTABLISHMENT_ACCEPTED_GENERATION_HISTORY,
  PLAYER_CHARACTER_BINDING_KEY,
  PLAYER_CHOICE_AUTHORITY,
  PlayerCharacterBindingSchema,
  PcCapabilityBasisSchema,
  PcCollectionCommitmentSchema,
  PcCollectionCycleAttestationSchema,
  PcCollectionMechanismSchema,
  PcCollectionReachDecisionSchema,
  PC_SCENE_VERDICT_ESTABLISHED,
  ProductionExtractionSchema,
  ProductionPcCollectionWorkSchema,
  TemporalObjectSchema,
  ResolutionTransactionSchema,
  TransactionAuthoritySchema,
  PcPhysicalLocusCustodySchema,
  WorldSourceConditionSchema,
  pcCapabilityBasisKey,
  pcCapabilityKey,
  pcCollectionRequestId,
  productionExtractionKey,
  productionExtractionObjectId,
  productionPcCollectionWorkKey,
  temporalObjectKey,
  temporalTransactionAuthorityKey,
  temporalTransactionKey,
  timeEquals,
  worldPcLocusCustodyKey,
  type CommitGroup,
  type NativeCollectionCloseDeclaration,
  type OwnerFact,
  type TransactionAuthority,
} from "@immortalis/contracts";
import type { AddressedCommit, CampaignState } from "../commit/campaign-core.ts";
import { canonicalEqual } from "../hash.ts";
import type { CampaignStore } from "../persistence/store.ts";
import { PcCapabilityAdapter } from "../pc-capability/adapter.ts";
import { qualifiedTimberBasis, timberBasisPublication } from "./timber-basis.ts";
import { PC_CAPABILITY_RULE, resolveKey } from "../owners/registry.ts";
import { pcCapabilityDeclaration } from "../pc-capability/declaration.ts";
import { derivePcCapability, pcClaimAt } from "../pc-capability/derive.ts";
import { extractionTemporalObject } from "../source-drawdown/declaration.ts";
import {
  productionReserveInflowProvider,
  productionSourceDeltaProvider,
} from "../source-drawdown/provider.ts";
import {
  stageGroupId,
  stageIntentId,
  transactionAuthorityGroupId,
  transactionCause,
} from "../temporal/identity.ts";
import { worldSourceDeliveryProvider } from "../world/source-condition.ts";
import { declareDevelopmentClose, developmentEvidence } from "./development.ts";
import { sameNativeStageReceipt, type GroupAt } from "./native-finish.ts";

type Facts = Pick<ReadonlyMap<string, OwnerFact>, "get">;
type NativeCarrier = Pick<TransactionAuthority, "trigger" | "requested" | "continues" | "context">;

function timberCollectionPremises(facts: Facts, carrier: NativeCarrier) {
  const { trigger, requested, continues, context } = carrier;
  if (
    trigger.kind !== PC_COLLECTION_FINISH_TRIGGER ||
    continues !== null ||
    !requested.target ||
    requested.condition !== null ||
    !canonicalEqual(context, PLAYER_CHOICE_AUTHORITY)
  )
    return undefined;

  const workFact = facts.get(trigger.ref);
  const work = ProductionPcCollectionWorkSchema.safeParse(workFact?.value);
  if (!workFact || workFact.version !== 1 || !work.success) return undefined;
  const w = work.data;
  const pcId = w.pc_id;
  const id = pcCollectionRequestId(pcId, w.act_id);
  if (
    w.work_id !== id ||
    workFact.key !== productionPcCollectionWorkKey(id) ||
    !timeEquals(w.derivation.completes_at, requested.target)
  )
    return undefined;

  const binding = facts.get(PLAYER_CHARACTER_BINDING_KEY);
  const bound = PlayerCharacterBindingSchema.safeParse(binding?.value);
  const custody = facts.get(worldPcLocusCustodyKey(pcId));
  const placed = PcPhysicalLocusCustodySchema.safeParse(custody?.value);
  if (
    binding?.version !== w.pins.binding ||
    !bound.success ||
    bound.data.active_pc.entity_id !== pcId ||
    bound.data.transition.type !== ORIGINAL_ACTIVATION ||
    custody?.version !== w.pins.custody ||
    !placed.success ||
    placed.data.pc_id !== pcId ||
    placed.data.basis.established_from !== ORIGINAL_ACTIVATION
  )
    return undefined;

  const readPin = (pin: { fact_key: string; version: number }) => {
    const fact = facts.get(pin.fact_key);
    return fact?.version === pin.version ? fact : undefined;
  };
  const exFact = facts.get(productionExtractionKey(id));
  const extraction = ProductionExtractionSchema.safeParse(exFact?.value);
  const commitment = PcCollectionCommitmentSchema.safeParse(readPin(w.pins.commitment)?.value);
  const reach = PcCollectionReachDecisionSchema.safeParse(readPin(w.pins.reach)?.value);
  if (
    !extraction.success ||
    exFact?.provenance.group_id !== workFact.provenance.group_id ||
    !commitment.success ||
    commitment.data.pc_id !== pcId ||
    commitment.data.act_id !== w.act_id ||
    commitment.data.intent.material_class !== "timber" ||
    extraction.data.material_class !== "timber" ||
    extraction.data.source.fact_key !== commitment.data.intent.source.fact_key ||
    !reach.success ||
    reach.data.verdict !== "REACHABLE" ||
    reach.data.scene_verdict !== PC_SCENE_VERDICT_ESTABLISHED
  )
    return undefined;

  const source = WorldSourceConditionSchema.safeParse(
    facts.get(extraction.data.source.fact_key)?.value,
  );
  const cycle = commitment.data.basis.cycle;
  const mechanism = PcCollectionMechanismSchema.safeParse(readPin(cycle.mechanism)?.value);
  const attestation = PcCollectionCycleAttestationSchema.safeParse(
    readPin(cycle.attestation)?.value,
  );
  if (
    !source.success ||
    source.data.material_class !== "timber" ||
    !mechanism.success ||
    !attestation.success ||
    !canonicalEqual(cycle.mechanism, w.pins.mechanism) ||
    !canonicalEqual(cycle.mechanism, attestation.data.mechanism) ||
    !canonicalEqual(mechanism.data.authored_from.contract, attestation.data.contract)
  )
    return undefined;

  return {
    pcId,
    readPin,
    cycle,
    attestation: attestation.data,
    mechanism: mechanism.data,
    workFact,
    work: w,
    object: extractionTemporalObject(extraction.data, source.data.locality.world.entity_id),
  };
}

/** Adopt the setup attestation at the first exact native finish, before its durable OPEN. */
export async function publishNativeTimberBasis(store: CampaignStore, carrier: NativeCarrier) {
  const facts = { get: (key: string) => store.getFact(key) };
  const premises = timberCollectionPremises(facts, carrier);
  if (!premises || facts.get(pcCapabilityBasisKey(premises.pcId, "timber-handling"))) return;
  const basis = qualifiedTimberBasis(facts, premises.pcId, premises.cycle.attestation.fact_key);
  if (basis) {
    return new PcCapabilityAdapter(store).receiveCapabilityBasis({
      ...timberBasisPublication(premises.pcId),
      capability: basis,
    });
  }
}

/** This association never guesses its PC, capability, scope or locator from a label or a duration. */
export function timberCollectionAssociation(
  facts: Facts,
  carrier: NativeCarrier,
  historical = false,
) {
  const premises = timberCollectionPremises(facts, carrier);
  if (!premises) return undefined;
  const { pcId, cycle, readPin, attestation, mechanism } = premises;
  const basisFact = facts.get(pcCapabilityBasisKey(pcId, "timber-handling"));
  const basis = PcCapabilityBasisSchema.safeParse(basisFact?.value);
  const publication = timberBasisPublication(pcId);
  if (
    !basisFact ||
    basisFact.version !== 1 ||
    basisFact.provenance.group_id !== publication.group_id ||
    basisFact.provenance.intent_id !== publication.intent_id ||
    !basis.success ||
    basis.data.pc_id !== pcId ||
    basis.data.capability_id !== "timber-handling" ||
    basis.data.marker !== null
  )
    return undefined;
  const establishment = basis.data.establishment;
  if (
    establishment.method === PC_ESTABLISHMENT_ACCEPTED_GENERATION_HISTORY &&
    establishment.timber_qualification
  ) {
    const qualified = qualifiedTimberBasis(facts, pcId, cycle.attestation.fact_key);
    if (!qualified || !canonicalEqual(qualified, basis.data)) return undefined;
    return {
      ...premises,
      basisFact,
      basis: basis.data,
      limitation: qualified.establishment.claims[1]!,
    };
  }
  // An already recorded draft-era carrier can be read against its old policy during replay.
  // An unqualified basis never selects a fresh stage or earns new evidence.
  if (!historical || attestation.timber_handling) return undefined;
  if (
    establishment.method !== PC_ESTABLISHMENT_ACCEPTED_GENERATION_HISTORY ||
    !canonicalEqual(establishment.contract, attestation.contract) ||
    establishment.claims.length !== 2
  )
    return undefined;
  const [faculty, limitation] = establishment.claims as [
    (typeof establishment.claims)[number],
    (typeof establishment.claims)[number],
  ];
  const contract = ExistenceContractSchema.safeParse(readPin(establishment.contract)?.value);
  if (
    !contract.success ||
    !pcClaimAt(contract.data, faculty) ||
    !pcClaimAt(contract.data, limitation) ||
    canonicalEqual(faculty, limitation) ||
    !mechanism.authored_from.claims.some((c) => canonicalEqual(c, faculty)) ||
    !attestation.claims.some((c) => canonicalEqual(c, faculty))
  )
    return undefined;
  return {
    ...premises,
    basisFact,
    basis: basis.data,
    limitation,
  };
}

/** Select the existing I-002 operation in the native OPEN before any owner stage executes. */
export function declareNativeInitialClose(
  facts: Facts,
  carrier: NativeCarrier,
  historical = false,
): NativeCollectionCloseDeclaration | undefined {
  const qualified = timberCollectionAssociation(facts, carrier, historical);
  if (!qualified || facts.get(pcCapabilityKey(qualified.pcId, qualified.basis.capability_id)))
    return undefined;
  const object = TemporalObjectSchema.safeParse(
    facts.get(temporalObjectKey(qualified.object.object_id))?.value,
  );
  if (!object.success || !canonicalEqual(object.data, qualified.object)) return undefined;
  const [delta, delivery, credit] = object.data.dependencies;
  if (!delta || !delivery || !credit) return undefined;
  return {
    declaration: pcCapabilityDeclaration(qualified.basis),
    work_group: qualified.workFact.provenance.group_id,
    basis_group: qualified.basisFact.provenance.group_id,
    physical_stages: [delta.stage, delivery.stage, credit.stage],
  };
}

/** Prove all three original owner commits at this OPEN, in causal order. */
export function nativePhysicalCommits(
  plan: NativeCollectionCloseDeclaration,
  transactionId: string,
  groupAt: GroupAt,
): readonly AddressedCommit[] | undefined {
  const open = groupAt(transactionAuthorityGroupId(transactionId));
  if (!open) return undefined;
  const providers = [
    productionSourceDeltaProvider,
    worldSourceDeliveryProvider,
    productionReserveInflowProvider,
  ] as const;
  const records: AddressedCommit[] = [];
  let previous = open;
  for (const [index, stage] of plan.physical_stages.entries()) {
    const record = groupAt(stageGroupId(stage));
    const provider = providers[index]!;
    if (
      !record ||
      record.receipt.revision <= previous.receipt.revision ||
      record.group.intent_id !== stageIntentId(stage) ||
      record.group.cause !== transactionCause(transactionId) ||
      record.group.depends_on.at(-1) !== open.group.group_id ||
      record.group.owner !== provider.owner ||
      record.group.facet !== provider.facet ||
      !canonicalEqual(record.group.rule, provider.rule) ||
      (index > 0 && !record.group.depends_on.includes(previous.group.group_id))
    )
      return undefined;
    records.push(record);
    previous = record;
  }
  return records;
}

/** The declaration is fixed at OPEN, and a carried close must use that exact carrier and owner order. */
export function nativeInitialCloseViolation(
  group: CommitGroup,
  state: CampaignState,
  groupAt: GroupAt,
  historical = false,
): string | null {
  const opening = group.writes.find((w) => w.key.startsWith("temporal/transaction-authority/"));
  if (opening) {
    const a = TransactionAuthoritySchema.safeParse(opening.value);
    if (!a.success || a.data.native_pc_close === undefined) return null;
    const selection = a.data.native_pc_close.development;
    const evidence =
      selection &&
      developmentEvidence(state.facts, selection.observation_keys, groupAt, selection.request_id);
    const proposed = selection
      ? evidence && declareDevelopmentClose(state.facts, a.data, evidence, historical)
      : declareNativeInitialClose(state.facts, a.data, historical);
    return proposed !== undefined && canonicalEqual(proposed, a.data.native_pc_close)
      ? null
      : "a native finish opens only its source-derived transaction-local PC Capability Close";
  }

  if (!group.cause.startsWith("transaction:")) return null;
  const id = group.cause.slice("transaction:".length);
  const authKey = temporalTransactionAuthorityKey(id);
  const fact = state.facts.get(authKey);
  const a = TransactionAuthoritySchema.safeParse(fact?.value);
  if (!a.success || a.data.trigger.kind !== PC_COLLECTION_FINISH_TRIGGER) return null;
  const capability = group.writes.some((w) => resolveKey(w.key)?.kind.id === "pc_capability");
  const seal = group.writes.find((w) => w.key === temporalTransactionKey(id));
  if (!capability && !seal) return null;
  const plan = a.data.native_pc_close;
  if (!plan) {
    return capability ? "a native finish cannot publish an undeclared PC Capability Close" : null;
  }
  const plannedStage = plan.declaration.stage;
  const physical = nativePhysicalCommits(plan, id, groupAt);
  const close = groupAt(stageGroupId(plannedStage));
  if (capability) {
    if (plan.development) return null; // the two-write I-002 branch checks its exact plan
    const expected = declareNativeInitialClose(state.facts, a.data, historical);
    if (
      !physical ||
      !expected ||
      !canonicalEqual(plan, expected) ||
      group.group_id !== stageGroupId(plannedStage) ||
      group.intent_id !== stageIntentId(plannedStage) ||
      group.depends_on.at(-1) !== fact!.provenance.group_id ||
      group.depends_on.length !== 2 ||
      group.depends_on[0] !== plan.basis_group ||
      !canonicalEqual(group.rule, PC_CAPABILITY_RULE) ||
      group.reads.length !== 1 ||
      group.reads[0]?.key !== plan.declaration.reads[0]?.source.fact_key ||
      group.writes.length !== 1 ||
      group.writes[0]?.key !== plan.declaration.produces[0] ||
      state.facts.has(temporalTransactionKey(id))
    )
      return "the declared PC Capability Close follows the original three physical owner stages";
    const qualification = timberCollectionAssociation(state.facts, a.data, historical);
    const first =
      qualification &&
      derivePcCapability({
        key: qualification.basisFact.key,
        owner: qualification.basisFact.owner,
        version: qualification.basisFact.version,
        value: qualification.basis,
      });
    const write = group.writes[0]!;
    if (
      !first?.ok ||
      write.expected_version !== 0 ||
      !canonicalEqual(first.value, write.value) ||
      write.basis !== qualification?.basisFact.basis ||
      write.secrecy !== qualification.basisFact.secrecy ||
      write.unit !== null
    )
      return "the native profile is exactly what its committed accepted-history basis determines";
    return null;
  }

  const tx = ResolutionTransactionSchema.safeParse(seal?.value);
  if (!tx.success) return "the native finish has a valid seal";
  const t = tx.data;
  const stage = t.stages.find((s) => canonicalEqual(s.stage, plannedStage));
  if (!close || close.group.cause !== group.cause) {
    return stage ? "the seal may only credit its own original PC Capability Close" : null;
  }
  if (
    !physical ||
    !stage ||
    t.stages.at(-1) !== stage ||
    t.outcome.stop_reason !== "TARGET_REACHED" ||
    t.outcome.remainder !== null ||
    t.outcome.unresolved_dependents.length !== 0 ||
    t.continues !== null ||
    !a.data.requested.target ||
    !timeEquals(t.outcome.actual_stop, a.data.requested.target) ||
    !t.boundaries_crossed.some((b) => {
      const work = ProductionPcCollectionWorkSchema.safeParse(
        state.facts.get(a.data.trigger.ref)?.value,
      );
      return (
        work.success &&
        b.object_id === productionExtractionObjectId(work.data.work_id) &&
        timeEquals(b.at, work.data.derivation.completes_at)
      );
    }) ||
    close.receipt.revision <= physical.at(-1)!.receipt.revision ||
    !sameNativeStageReceipt(stage, close, fact!.provenance.group_id, group) ||
    !physical.every((record) =>
      t.stages.some(
        (item) =>
          item.group_id === record.group.group_id &&
          sameNativeStageReceipt(item, record, fact!.provenance.group_id, group),
      ),
    )
  )
    return "the earned native seal must include its already committed close after the exact physical receipts";
  return null;
}
