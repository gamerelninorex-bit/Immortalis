import {
  FACET_TEMPORAL_COORDINATION,
  OWNER_TEMPORAL_KERNEL,
  PC_COLLECTION_FINISH_TRIGGER,
  PLAYER_CHARACTER_BINDING_KEY,
  PLAYER_CHOICE_AUTHORITY,
  PlayerCharacterBindingSchema,
  ProductionExtractionSchema,
  extractionReserveCredit,
  ProductionPcCollectionWorkSchema,
  ProductionReserveSchema,
  ResolutionTransactionSchema,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  TransactionAuthoritySchema,
  WorldSourceConditionSchema,
  pcCollectionRequestId,
  productionExtractionKey,
  productionExtractionObjectId,
  productionPcCollectionWorkKey,
  temporalTransactionAuthorityKey,
  temporalTransactionKey,
  timeEquals,
  worldPcLocusCustodyKey,
  type CommitGroup,
  type OwnerFact,
  type StageRecord,
} from "@immortalis/contracts";
import { groupSha256, type AddressedCommit } from "../commit/campaign-core.ts";
import { canonicalEqual } from "../hash.ts";
import { classifyGoverningRule } from "../owners/governing-rule.ts";
import { resolveKey } from "../owners/registry.ts";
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

export type GroupAt = (groupId: string) => AddressedCommit | undefined;

/** Rebuild a version from a single known, admitted journal address. */
export function writtenFact(commit: AddressedCommit, key: string): OwnerFact | undefined {
  const { group } = commit;
  const w = group.writes.find((write) => write.key === key);
  const kind = w && resolveKey(key)?.kind;
  if (
    !w ||
    !kind ||
    kind.owner !== w.owner ||
    kind.facet !== w.facet ||
    group.owner !== w.owner ||
    group.facet !== w.facet ||
    classifyGoverningRule(kind, group.rule, w.value) === "INVALID"
  )
    return undefined;
  return {
    key,
    owner: w.owner,
    facet: w.facet,
    unit: w.unit,
    secrecy: w.secrecy,
    basis: w.basis,
    version: w.expected_version + 1,
    value: w.value,
    provenance: {
      group_id: group.group_id,
      intent_id: group.intent_id,
      cause: group.cause,
      rule: group.rule,
    },
  };
}

/** Match a declared read to the single original dependency that issued its exact version. */
export function originalRead(
  readBy: AddressedCommit,
  key: string,
  version: number,
  groupAt: GroupAt,
): OwnerFact | undefined {
  if (!readBy.group.reads.some((r) => r.key === key && r.version === version)) return undefined;
  let original: OwnerFact | undefined;
  for (const id of new Set(readBy.group.depends_on)) {
    const dependency = groupAt(id);
    if (!dependency || dependency.receipt.revision >= readBy.receipt.revision) continue;
    const fact = writtenFact(dependency, key);
    if (fact?.version !== version) continue;
    if (original !== undefined) return undefined;
    original = fact;
  }
  return original;
}

/** Validate the exact committed stage represented by one seal entry. */
export function sameNativeStageReceipt(
  stage: StageRecord,
  commit: AddressedCommit,
  authorityGroup: string,
  seal: CommitGroup,
): boolean {
  const { group, receipt } = commit;
  return (
    group.group_id === stageGroupId(stage.stage) &&
    group.group_id === stage.group_id &&
    group.intent_id === stageIntentId(stage.stage) &&
    group.intent_id === stage.intent_id &&
    group.cause === seal.cause &&
    group.depends_on.at(-1) === authorityGroup &&
    group.depends_on.length === stage.reads.length + 1 &&
    receipt.revision === stage.revision &&
    receipt.group_sha256 === stage.group_sha256 &&
    canonicalEqual(
      group.reads,
      stage.reads.map((r) => ({ key: r.source.fact_key, version: r.source_basis.version })),
    ) &&
    canonicalEqual(
      group.depends_on.slice(0, -1),
      stage.reads.map((r) => r.source_basis.committed_by),
    ) &&
    canonicalEqual(
      group.writes.map((w) => ({ key: w.key, version: w.expected_version + 1 })),
      stage.writes,
    ) &&
    canonicalEqual(
      stage.validation.invariants,
      receipt.invariants.map((i) => i.name),
    )
  );
}

/** Derive a finished act from the native settlement's exact work, OPEN, and three original owner receipts. */
export function earnedNativeCollection(
  settlement: AddressedCommit,
  settlementKey: string,
  workCommit: AddressedCommit,
  groupAt: GroupAt,
) {
  const tx = ResolutionTransactionSchema.safeParse(writtenFact(settlement, settlementKey)?.value);
  if (!tx.success) return undefined;
  const t = tx.data;
  if (
    t.trigger.kind !== PC_COLLECTION_FINISH_TRIGGER ||
    t.continues !== null ||
    t.requested.condition !== null ||
    !canonicalEqual(t.context, PLAYER_CHOICE_AUTHORITY) ||
    t.outcome.stop_reason !== "TARGET_REACHED" ||
    t.outcome.remainder !== null ||
    t.outcome.unresolved_dependents.length !== 0 ||
    settlementKey !== temporalTransactionKey(t.transaction_id) ||
    settlement.group.cause !== transactionCause(t.transaction_id) ||
    settlement.group.owner !== OWNER_TEMPORAL_KERNEL ||
    settlement.group.facet !== FACET_TEMPORAL_COORDINATION
  )
    return undefined;

  const workFact = writtenFact(workCommit, t.trigger.ref);
  const work = ProductionPcCollectionWorkSchema.safeParse(workFact?.value);
  if (!workFact || workFact.version !== 1 || !work.success) return undefined;
  const w = work.data;
  const id = pcCollectionRequestId(w.pc_id, w.act_id);
  const exFact = writtenFact(workCommit, productionExtractionKey(id));
  const ex = ProductionExtractionSchema.safeParse(exFact?.value);
  if (
    w.work_id !== id ||
    workFact.key !== productionPcCollectionWorkKey(id) ||
    !exFact ||
    exFact.version !== 1 ||
    !ex.success ||
    ex.data.extraction_id !== id ||
    !timeEquals(t.outcome.actual_stop, w.derivation.completes_at) ||
    !timeEquals(t.outcome.actual_stop, ex.data.timing.boundary.at)
  )
    return undefined;

  const binding = originalRead(workCommit, PLAYER_CHARACTER_BINDING_KEY, w.pins.binding, groupAt);
  const bound = PlayerCharacterBindingSchema.safeParse(binding?.value);
  const custody = originalRead(
    workCommit,
    worldPcLocusCustodyKey(w.pc_id),
    w.pins.custody,
    groupAt,
  );
  if (!binding || !bound.success || bound.data.active_pc.entity_id !== w.pc_id || !custody)
    return undefined;

  const source = originalRead(workCommit, ex.data.source.fact_key, ex.data.source.version, groupAt);
  const src = WorldSourceConditionSchema.safeParse(source?.value);
  if (!source || !src.success) return undefined;
  const object = extractionTemporalObject(ex.data, src.data.locality.world.entity_id);
  if (
    !t.boundaries_crossed.some(
      (b) =>
        b.object_id === productionExtractionObjectId(id) &&
        b.boundary_id === ex.data.timing.boundary.boundary_id &&
        timeEquals(b.at, w.derivation.completes_at),
    ) ||
    !t.engaged.some((e) => e.object_id === object.object_id && e.boundary === "RETIRED")
  )
    return undefined;

  const authority = groupAt(transactionAuthorityGroupId(t.transaction_id));
  const authorityKey = temporalTransactionAuthorityKey(t.transaction_id);
  const a = authority && writtenFact(authority, authorityKey);
  const labels = settlement.group.writes.find((write) => write.key === settlementKey);
  const openParsed = TransactionAuthoritySchema.safeParse(a?.value);
  const opened = openParsed.success ? openParsed.data : undefined;
  const request = opened && { ...opened };
  if (request) delete request.native_pc_close;
  if (
    !authority ||
    !a ||
    a.version !== 1 ||
    !labels ||
    !opened ||
    !canonicalEqual(request, {
      transaction_id: t.transaction_id,
      cause: t.cause,
      trigger: t.trigger,
      continues: t.continues,
      opening: t.opening,
      requested: t.requested,
      context: t.context,
      publication: { basis: labels.basis, secrecy: labels.secrecy },
    }) ||
    authority.receipt.revision <= workCommit.receipt.revision ||
    !settlement.group.depends_on.includes(authority.group.group_id) ||
    !settlement.group.reads.some((r) => r.key === authorityKey && r.version === 1)
  )
    return undefined;

  const providers = [
    productionSourceDeltaProvider,
    worldSourceDeliveryProvider,
    productionReserveInflowProvider,
  ] as const;
  const physical: AddressedCommit[] = [];
  let previous = authority.receipt.revision;
  let previousIndex = -1;
  for (const [i, declaration] of object.dependencies.entries()) {
    const index = t.stages.findIndex((s) => canonicalEqual(s.stage, declaration.stage));
    const s = t.stages[index];
    const commit = s && groupAt(s.group_id);
    const provider = providers[i]!;
    if (
      index <= previousIndex ||
      !s ||
      !commit ||
      commit.receipt.revision <= previous ||
      commit.receipt.revision >= settlement.receipt.revision ||
      !sameNativeStageReceipt(s, commit, authority.group.group_id, settlement.group) ||
      !settlement.group.depends_on.includes(s.group_id) ||
      commit.group.owner !== provider.owner ||
      commit.group.facet !== provider.facet ||
      !canonicalEqual(commit.group.rule, provider.rule) ||
      !canonicalEqual(
        s.writes.map((w) => w.key),
        declaration.produces,
      ) ||
      s.reads.length !== declaration.reads.length ||
      s.reads.some(({ source_basis, ...declared }, index) => {
        const original = originalRead(
          commit,
          declared.source.fact_key,
          source_basis.version,
          groupAt,
        );
        return (
          !canonicalEqual(declared, declaration.reads[index]) ||
          original?.owner !== declared.source.owner ||
          original.provenance.group_id !== source_basis.committed_by
        );
      })
    )
      return undefined;
    physical.push(commit);
    previous = commit.receipt.revision;
    previousIndex = index;
  }
  const credit = physical[2]!;
  const reserve = ProductionReserveSchema.safeParse(
    writtenFact(credit, ex.data.reserve.fact_key)?.value,
  );
  const clock = TemporalStateSchema.safeParse(writtenFact(settlement, TEMPORAL_STATE_KEY)?.value);
  if (
    !reserve.success ||
    !reserve.data.inflows?.some(
      (i) => i.inflow_id === id && canonicalEqual(i.quantity, extractionReserveCredit(ex.data)),
    ) ||
    !clock.success ||
    clock.data.last_transaction !== t.transaction_id ||
    clock.data.continuation !== null ||
    !timeEquals(clock.data.canonical_time, t.outcome.actual_stop)
  )
    return undefined;
  return {
    transaction: t,
    settlement,
    authority,
    workFact,
    work: w,
    workCommit,
    extraction: ex.data,
    originalSource: source,
    binding,
    custody,
    physical,
    credit,
  };
}

export function addressedStoreGroup(
  store: {
    committedGroupById?(id: string): CommitGroup | null;
    lookupReceipt(intentId: string): AddressedCommit["receipt"] | null;
  },
  groupId: string,
): AddressedCommit | undefined {
  const group = store.committedGroupById?.(groupId);
  const receipt = group && store.lookupReceipt(group.intent_id);
  if (
    !group ||
    !receipt ||
    group.group_id !== groupId ||
    receipt.group_id !== groupId ||
    receipt.intent_id !== group.intent_id ||
    receipt.campaign_id !== group.campaign_id ||
    receipt.group_sha256 !== groupSha256(group) ||
    !canonicalEqual(receipt.basis.rule, group.rule) ||
    !canonicalEqual(receipt.basis.authority, group.authority)
  )
    return undefined;
  return { group, receipt };
}
