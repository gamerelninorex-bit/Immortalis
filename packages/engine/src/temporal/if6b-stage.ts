import {
  BoundaryIndexSchema,
  ECONOMY_OPERATION_REALIZE_ACCESS,
  FACET_ECONOMY_STATE,
  FACET_PRODUCTION_STATE,
  GM_WAIT_IF6B_POLICY,
  GM_WAIT_IF6B_FORWARD_ATTACHMENT_SEGMENT,
  GM_WAIT_IF6B_NEXT_ENROLMENT_SEGMENT,
  GM_WAIT_IF6B_QUIET_AFTERMATH_SEGMENT,
  GM_WAIT_IF6B_QUIET_SEAL_SEGMENT,
  FACET_WORLD_LOCUS,
  FACET_WORLD_FALLBACK_ENTITY,
  GmWaitByPcIndexSchema,
  GmWaitMarkerSchema,
  GmWaitTransactionAuthoritySchema,
  OWNER_ECONOMY,
  OWNER_PRODUCTION,
  OWNER_WORLD_STATE,
  PRODUCTION_OPERATION_COMPLETE,
  ProductionOperationSchema,
  ProductionReserveSchema,
  StageKeySchema,
  TEMPORAL_STATE_KEY,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TemporalObjectSchema,
  compareTime,
  gmWaitHistoryCarriesForwardAttachment,
  productionObjectId,
  productionOperationKey,
  productionProcessId,
  temporalObjectKey,
  TemporalStateSchema,
  WORLD_OPERATION_ACCEPT_FALLBACK,
  timeAtOrBefore,
  temporalGmWaitByPcKey,
  temporalGmWaitMarkerKey,
  timeEquals,
  type BoundaryIndex,
  type GmWaitMarker,
  type GmWaitStagedTransaction,
  type CanonicalTime,
  type CommitGroup,
  type OwnerFact,
  type StageKey,
  type StageRecord,
  type SourceRef,
  type TemporalObject,
  worldAcceptanceStage,
} from "@immortalis/contracts";
import { productionTemporalObject } from "../production/declaration.ts";
import { WorkshopNoticeEnrolmentSchema } from "../../../contracts/src/workshop-opening.ts";
import {
  workshopNoticeObject,
  workshopNoticeStage,
} from "../owners/workshop/notice-declaration.ts";
import { groupSha256, type CampaignState } from "../commit/campaign-core.ts";
import { deriveGmWaitFence, gmWaitFenceOf, type GmWaitFence } from "../gm-wait-custody.ts";
/** The one definition of "a group identity only the kernel's own X groups carry", for owner verifiers that must tell a pinned read of a settled X from a claim. */
export { gmWaitGroupIdNamesX } from "../gm-wait-custody.ts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import { stageGroupId, stageIntentId } from "./identity.ts";

export const IF6B_POLICY = GM_WAIT_IF6B_POLICY;
export const B3_ECONOMY_FORWARD_HISTORY_SEGMENT =
  "+B3-E-ECONOMY-REALIZED-ACCESS@2026-11-26T23:22:06.437Z";
export const IF6B_OCCURRENCE_OPERATION = "world-state-occur-addressed-notice";
export const IF6B_RESUME_TRIGGER = "PC_RESUME_INTERRUPTED_WAIT";

export type If6bStageClass =
  | "RH_RECOVERY"
  | "RH_OCCURRENCE"
  | "D3_COMPLETION"
  | "FIXTURE_ECONOMY_DRAFT"
  | "ECONOMY_REALIZED_ACCESS_FORWARD";

type OriginalFact = Pick<OwnerFact, "key" | "version"> & { readonly group_id: string };

/** Returned by the original owner's native admission verifier after independently deriving the proposed commit. */
export interface If6bStageWitness {
  readonly class: If6bStageClass;
  readonly policy: typeof IF6B_POLICY;
  readonly campaign: string;
  readonly pc: string;
  readonly x: string;
  readonly at: CanonicalTime;
  readonly stage: StageKey;
  readonly groupId: string;
  readonly groupDigest: string;
  readonly ownerWriteKey: string;
  readonly reservation: OriginalFact;
  readonly predecessors: readonly OriginalFact[];
  readonly occurrence?: OriginalFact;
}

export interface If6bOwnerVerifier {
  readonly class: If6bStageClass;
  readonly owner: string;
  readonly facet: string;
  readonly operation: string;
  /** The same verifier judges the proposed owner group and original-policy replay against the incremental state. */
  verify(group: CommitGroup, state: CampaignState): If6bStageWitness | undefined;
}

function permitted(source: If6bOwnerVerifier): boolean {
  switch (source.class) {
    case "RH_RECOVERY":
      return (
        source.owner === "health" &&
        source.facet === "health_condition_process" &&
        source.operation === "health-retire-glassbell-condition"
      );
    case "RH_OCCURRENCE":
      return (
        source.owner === OWNER_WORLD_STATE &&
        source.facet === FACET_WORLD_LOCUS &&
        source.operation === IF6B_OCCURRENCE_OPERATION
      );
    case "D3_COMPLETION":
      return (
        (source.owner === OWNER_PRODUCTION &&
          source.facet === FACET_PRODUCTION_STATE &&
          source.operation === PRODUCTION_OPERATION_COMPLETE) ||
        (source.owner === OWNER_WORLD_STATE &&
          source.facet === FACET_WORLD_FALLBACK_ENTITY &&
          source.operation === WORLD_OPERATION_ACCEPT_FALLBACK)
      );
    case "FIXTURE_ECONOMY_DRAFT":
    case "ECONOMY_REALIZED_ACCESS_FORWARD":
      return (
        source.owner === OWNER_ECONOMY &&
        source.facet === FACET_ECONOMY_STATE &&
        source.operation === ECONOMY_OPERATION_REALIZE_ACCESS
      );
    default:
      return false;
  }
}

function exactPredecessor(group: CommitGroup, state: CampaignState, ref: OriginalFact): boolean {
  const fact = state.facts.get(ref.key);
  return (
    fact?.version === ref.version &&
    fact.provenance.group_id === ref.group_id &&
    group.reads.some((read) => read.key === ref.key && read.version === ref.version) &&
    group.depends_on.includes(ref.group_id)
  );
}

/**
 * Verify the source side of a stage at the actual OPEN prestate. Registration is construction-time only.
 * The common fence adds the indexed declaration and the durable stage ordering before using this result.
 */
export function qualifyIf6bOwnerStage(
  group: CommitGroup,
  state: CampaignState,
  sources: readonly If6bOwnerVerifier[],
  fence = deriveGmWaitFence(state),
  earnedAt?: CanonicalTime,
): If6bStageWitness | undefined {
  const active = fence.active;
  if (
    fence.unknown !== null ||
    !active ||
    group.campaign_id !== state.campaign_id ||
    group.cause !== `transaction:${active.transactionId}` ||
    !group.depends_on.includes(active.authorityGroupId)
  )
    return undefined;
  const authority = GmWaitTransactionAuthoritySchema.safeParse(
    state.facts.get(active.authorityKey)?.value,
  );
  const index = GmWaitByPcIndexSchema.safeParse(
    state.facts.get(temporalGmWaitByPcKey(active.pcId))?.value,
  );
  const marker = GmWaitMarkerSchema.safeParse(
    state.facts.get(temporalGmWaitMarkerKey(active.x))?.value,
  );
  const clock = TemporalStateSchema.safeParse(state.facts.get(TEMPORAL_STATE_KEY)?.value);
  if (
    !authority.success ||
    !index.success ||
    index.data.state !== "OPEN" ||
    !marker.success ||
    !clock.success
  )
    return undefined;
  const reservation = marker.data.preparation?.fact;
  if (!reservation || !exactPredecessor(group, state, reservation)) return undefined;
  const reservationFact = state.facts.get(reservation.key);
  if (
    !reservationFact ||
    reservationFact.owner !== marker.data.preparation?.owner ||
    sha256Canonical(reservationFact.value) !== marker.data.preparation.digest
  )
    return undefined;
  const matches: If6bStageWitness[] = [];
  for (const source of sources) {
    if (!permitted(source) || group.owner !== source.owner || group.facet !== source.facet)
      continue;
    const witness = source.verify(group, state);
    if (
      !witness ||
      witness.class !== source.class ||
      witness.policy !== IF6B_POLICY ||
      witness.campaign !== state.campaign_id ||
      witness.pc !== active.pcId ||
      witness.x !== active.x ||
      witness.groupId !== group.group_id ||
      witness.groupDigest !== groupSha256(group) ||
      !canonicalEqual(witness.reservation, reservation) ||
      !timeEquals(witness.at, earnedAt ?? clock.data.canonical_time) ||
      !timeAtOrBefore(authority.data.opening.basis_time, witness.at) ||
      !timeAtOrBefore(witness.at, authority.data.requested.target)
    )
      continue;
    const parsedStage = StageKeySchema.safeParse(witness.stage);
    if (
      !parsedStage.success ||
      parsedStage.data.owner_operation.owner !== source.owner ||
      parsedStage.data.owner_operation.operation !== source.operation
    )
      continue;
    const sameGroup = group.writes.filter((write) => write.key === witness.ownerWriteKey);
    if (
      sameGroup.length !== 1 ||
      sameGroup[0]?.owner !== source.owner ||
      sameGroup[0].facet !== source.facet
    )
      continue;
    if (
      witness.predecessors.length === 0 ||
      new Set(witness.predecessors.map(({ key }) => key)).size !== witness.predecessors.length ||
      witness.predecessors.some(
        (ref) => ref.group_id === group.group_id || !exactPredecessor(group, state, ref),
      )
    )
      continue;
    matches.push(witness);
  }
  return matches.length === 1 ? matches[0] : undefined;
}

export interface If6bAdmission {
  readonly ownerVerifiers: readonly If6bOwnerVerifier[];
  readonly fixtureEconomyDraft?: true;
  readonly verifyResume?: (
    group: CommitGroup,
    state: CampaignState,
    seal: GmWaitStagedTransaction,
  ) => boolean;
  readonly verifyAftermath?: (group: CommitGroup, state: CampaignState) => boolean;
  /**
   * WAIT-4A.1: the World-State owner terminal of an ORDINARY quiet seal. Returns the marker of the wait it terminates only when the group is, byte for byte,
   * what the owner independently re-derives over a zero-stage TARGET_REACHED seal and its reconciled index, under a history identity that carries the
   * quiet-aftermath segment. The caller (custody) additionally requires the same-X original proof when the commit is live.
   */
  readonly verifyQuietAftermath?: (
    group: CommitGroup,
    state: CampaignState,
  ) => import("@immortalis/contracts").GmWaitMarker | undefined;
  /**
   * WAIT-4A.2a: the next fresh INITIAL enrolment of a PC whose previous ordinary quiet wait is fully settled. Returns the verified facts only when the group is, byte
   * for byte, what the owner independently re-derives (signed original preparation, every T0 witness, current source refs) over the settled predecessor, under a
   * history identity that carries the next-enrolment segment, and every X-named dependency of the group is exactly a canonical pinned read of that predecessor.
   * The caller (custody) additionally requires the verified original proof of the new X when the commit is live.
   */
  readonly verifyNextEnrolment?: (
    group: CommitGroup,
    state: CampaignState,
  ) => { readonly x: string; readonly pc: string; readonly previousX: string } | undefined;
  readonly permitsReconcile?: (
    marker: import("@immortalis/contracts").GmWaitMarker,
    state: CampaignState,
  ) => boolean;
  readonly preparation: (
    marker: import("@immortalis/contracts").GmWaitMarker,
    state: CampaignState,
  ) => boolean;
}

interface HistoryAdmission {
  readonly historyVerificationId?: string;
}
const if6bPolicy = Symbol("IF-6b fixture admission");
const economyForwardHistory = Symbol("B3-E installed history");
type InstalledPolicy = If6bAdmission & { readonly [economyForwardHistory]?: string };
type Registered = HistoryAdmission & { readonly [if6bPolicy]?: InstalledPolicy };

/** A verifier class is installed by owner composition and bound to its original replay identity. */
export function installIf6b<T extends HistoryAdmission>(admission: T, policy: If6bAdmission): T {
  const historyId = admission.historyVerificationId;
  if (!historyId?.endsWith("+" + IF6B_POLICY))
    throw new Error("IF-6b needs its own historical verifier identity");
  const forward = policy.ownerVerifiers.some((v) => v.class === "ECONOMY_REALIZED_ACCESS_FORWARD");
  if (
    // the forward segment is immediately before the terminal IF-6b segment, or, in the current generation, before the G1 quiet-seal segment that is
    forward !==
      (historyId.endsWith(B3_ECONOMY_FORWARD_HISTORY_SEGMENT + "+" + IF6B_POLICY) ||
        historyId.endsWith(
          B3_ECONOMY_FORWARD_HISTORY_SEGMENT + GM_WAIT_IF6B_QUIET_SEAL_SEGMENT + "+" + IF6B_POLICY,
        ) ||
        historyId.endsWith(
          B3_ECONOMY_FORWARD_HISTORY_SEGMENT +
            GM_WAIT_IF6B_QUIET_AFTERMATH_SEGMENT +
            GM_WAIT_IF6B_QUIET_SEAL_SEGMENT +
            "+" +
            IF6B_POLICY,
        ) ||
        historyId.endsWith(
          B3_ECONOMY_FORWARD_HISTORY_SEGMENT +
            GM_WAIT_IF6B_NEXT_ENROLMENT_SEGMENT +
            GM_WAIT_IF6B_QUIET_AFTERMATH_SEGMENT +
            GM_WAIT_IF6B_QUIET_SEAL_SEGMENT +
            "+" +
            IF6B_POLICY,
        ) ||
        historyId.endsWith(
          B3_ECONOMY_FORWARD_HISTORY_SEGMENT +
            GM_WAIT_IF6B_FORWARD_ATTACHMENT_SEGMENT +
            GM_WAIT_IF6B_NEXT_ENROLMENT_SEGMENT +
            GM_WAIT_IF6B_QUIET_AFTERMATH_SEGMENT +
            GM_WAIT_IF6B_QUIET_SEAL_SEGMENT +
            "+" +
            IF6B_POLICY,
        )) ||
    (forward && policy.fixtureEconomyDraft)
  )
    throw new Error("B3-E needs its own Economy verifier and original history identity");
  return Object.assign(admission, {
    [if6bPolicy]: Object.freeze({
      ...policy,
      ownerVerifiers: Object.freeze([...policy.ownerVerifiers]),
      ...(forward ? { [economyForwardHistory]: historyId } : {}),
    }),
  });
}

export function if6bAdmissionOf(admission: HistoryAdmission | undefined) {
  return (admission as Registered | undefined)?.[if6bPolicy];
}

export interface If6bCommittedStage {
  readonly at: CanonicalTime;
  readonly occurrence?: OriginalFact;
  readonly record: StageRecord;
  readonly rule: SourceRef;
}

export interface If6bDueRow {
  readonly entry: BoundaryIndex["entries"][number];
  readonly fact: OwnerFact | undefined;
  readonly object: TemporalObject | undefined;
  /** WAIT-4A.2b: the transient attached notice declaration. It has NO fact and NO index entry, and nothing in a seal writes, engages or retires it. */
  readonly attached?: true;
}

/** The id the transient attached notice carries. It is never a fact key and never written. */
export const IF6B_ATTACHED_OBJECT_PREFIX = "attached-notice:";

/** The successor's transient attachment of the genuine Production cue to the OPEN X (R2.2/R2.3). */
export interface If6bAttachedNotice {
  /** the genuine, indexed Production boundary (its object, boundary and instant): the interruption and the crossed boundary are THIS, never a notice object */
  readonly real: BoundaryIndex["entries"][number];
  readonly stage: StageKey;
  /** the transient due entry and declaration, at the real instant */
  readonly entry: BoundaryIndex["entries"][number];
  readonly object: TemporalObject;
}

/**
 * WAIT-4A.2b (R2.1-R2.3): derive, from committed state alone, the one conditional notice declaration of the OPEN X at its genuine Production cue. Only under the
 * explicit successor identity. Nothing here is persisted and nothing reads a copied time:
 *   - the original pending enrolment is RECONSTRUCTED from the immutable binding and admission and must equal the exact value the signed preparation pinned
 *     (so it stays derivable after the owner advances the enrolment, and a mutated current reservation is never the source);
 *   - the cue operation is the enrolment's own pinned operation, and its GENUINE Temporal object is resolved by the canonical operation-derived key, with the exact
 *     owner/process, its genuine indexed boundary at the same instant, and the native completion and World-State acceptance stages it must declare.
 * Absent, malformed or contradictory source is `undefined` (the caller holds); it is never "quiet".
 */
export function if6bAttachedNotice(
  state: CampaignState,
  marker: GmWaitMarker,
): If6bAttachedNotice | undefined {
  if (!gmWaitHistoryCarriesForwardAttachment(marker.policy.history_verification_id))
    return undefined;
  const prep = marker.preparation;
  const fact = state.facts.get(prep.fact.key);
  const e = WorkshopNoticeEnrolmentSchema.safeParse(fact?.value);
  if (
    !fact ||
    !e.success ||
    fact.owner !== prep.owner ||
    // the enrolment never moves backwards, and while it is still the pinned version it is the exact committed group the signed preparation pinned
    fact.version < prep.fact.version ||
    (fact.version === prep.fact.version && fact.provenance.group_id !== prep.fact.group_id)
  )
    return undefined;
  const b = e.data.binding;
  if (
    sha256Canonical({ binding: b, admitted: e.data.admitted, state: { status: "PENDING" } }) !==
      prep.digest ||
    b.x !== marker.x ||
    b.campaign_id !== marker.campaign_id ||
    b.pc_id !== marker.pc_id
  )
    return undefined;
  // the cue is the enrolment's own pinned Production operation, at its exact canonical key, owner and facet, never a later version than the one pinned moving back
  const opFact = state.facts.get(b.cue_operation.key);
  const op = ProductionOperationSchema.safeParse(opFact?.value);
  if (
    !opFact ||
    !op.success ||
    opFact.key !== productionOperationKey(op.data.operation_id) ||
    opFact.owner !== OWNER_PRODUCTION ||
    opFact.facet !== FACET_PRODUCTION_STATE ||
    opFact.owner !== b.cue_operation.owner ||
    opFact.facet !== b.cue_operation.facet ||
    opFact.version < b.cue_operation.version
  )
    return undefined;
  const id = op.data.operation_id;
  // the native object is exactly what Production derives from that operation and its Reserve's locality (the original native validation), and that locality is the enrolment's
  const reserveFact = state.facts.get(op.data.reserve.fact_key);
  const reserve = ProductionReserveSchema.safeParse(reserveFact?.value);
  if (
    !reserve.success ||
    reserve.data.locality.world.entity_id !== b.world_id ||
    reserve.data.locality.locus.entity_id !== b.locus_id
  )
    return undefined;
  const expected = productionTemporalObject(op.data, {
    worldId: b.world_id,
    locusId: b.locus_id,
  });
  const objectFact = state.facts.get(temporalObjectKey(productionObjectId(id)));
  const production = TemporalObjectSchema.safeParse(objectFact?.value);
  const index = BoundaryIndexSchema.safeParse(state.facts.get(TEMPORAL_BOUNDARY_INDEX_KEY)?.value);
  const cue = production.success ? production.data.next_boundary : null;
  if (!objectFact || !production.success || !index.success || !cue) return undefined;
  const o = production.data;
  const real = index.data.entries.find((en) => en.object_id === o.object_id);
  const loose = (x: TemporalObject) => ({ ...x, last_resolved_basis: null, next_boundary: null });
  const acceptance = expected.dependencies.find((d) =>
    canonicalEqual(d.stage, worldAcceptanceStage(id)),
  );
  if (
    o.object_id !== productionObjectId(id) ||
    o.owning_ref.owner !== OWNER_PRODUCTION ||
    o.owning_ref.process_id !== productionProcessId(id) ||
    // the canonical native stage identities, reads and produced keys: the completion, the acceptance and (Economy) the realization, exactly as derived
    !canonicalEqual(loose(o), loose(expected)) ||
    !canonicalEqual(cue, expected.next_boundary) ||
    !acceptance?.produces.includes(b.acceptance_key) ||
    !real ||
    real.boundary_id !== cue.boundary_id ||
    !timeEquals(real.at, cue.at)
  )
    return undefined;
  const object = workshopNoticeObject({
    binding: b,
    operationId: id,
    enrolmentKey: prep.fact.key,
    admittedAt: e.data.admitted.at,
    objectId: IF6B_ATTACHED_OBJECT_PREFIX + b.x,
    boundary: { boundary_id: real.boundary_id, at: real.at },
  });
  return {
    real,
    stage: workshopNoticeStage(b),
    entry: { object_id: object.object_id, boundary_id: real.boundary_id, at: real.at },
    object,
  };
}

/**
 * WAIT-4A.2b (R2.2/R2.4): the due roster is only as good as every row of it. Under the successor identity a row is valid only when its object IS the indexed
 * object (identity, a committed fact at its own key, a valid object), it carries an earned boundary that is the index's own (same boundary and instant, in a
 * unit comparable with the horizon) and it declares at least one stage. A missing, malformed or mismatched row is NOT "no declarations": it is unresolved
 * work that may not be overtaken, so the whole roster fails closed (the caller holds) rather than letting a later group be credited past it.
 */
export function if6bRosterValid(rows: readonly If6bDueRow[], horizon: CanonicalTime): boolean {
  return rows.every(({ entry, fact, object, attached }) => {
    if (!object?.next_boundary || object.dependencies.length === 0) return false;
    if (
      !attached &&
      (!fact ||
        fact.key !== temporalObjectKey(entry.object_id) ||
        object.object_id !== entry.object_id)
    )
      return false;
    return (
      entry.boundary_id === object.next_boundary.boundary_id &&
      timeEquals(entry.at, object.next_boundary.at) &&
      compareTime(entry.at, horizon) !== null
    );
  });
}

/** The due roster, or `undefined` when the successor's roster is not whole (see `if6bRosterValid`). Older identities keep the original, unvalidated roster. */
export function if6bValidDueObjects(
  state: CampaignState,
  horizon: CanonicalTime,
  marker: GmWaitMarker,
): If6bDueRow[] | undefined {
  const rows = if6bDueObjects(state, horizon, marker);
  return gmWaitHistoryCarriesForwardAttachment(marker.policy.history_verification_id) &&
    !if6bRosterValid(rows, horizon)
    ? undefined
    : rows;
}

/**
 * Every indexed object due at or before `target`, in index order. With `marker`, a wait under the successor identity ALSO has its one attached notice
 * declaration when the genuine Production cue is within `target`: it follows every indexed object of its instant (the notice is last among the same-instant
 * stages), and it is a pending obligation only: it is credited by the original owner's stage like any other, and written by nobody.
 */
export function if6bDueObjects(
  state: CampaignState,
  target: CanonicalTime,
  marker?: GmWaitMarker,
): If6bDueRow[] {
  const index = BoundaryIndexSchema.safeParse(state.facts.get(TEMPORAL_BOUNDARY_INDEX_KEY)?.value);
  const rows: If6bDueRow[] = (index.success ? index.data.entries : [])
    .filter((e) => timeAtOrBefore(e.at, target))
    .map((entry) => {
      const fact = state.facts.get(temporalObjectKey(entry.object_id));
      const object = TemporalObjectSchema.safeParse(fact?.value);
      return { entry, fact, object: object.success ? object.data : undefined };
    });
  const attached = marker ? if6bAttachedNotice(state, marker) : undefined;
  if (attached && timeAtOrBefore(attached.entry.at, target)) {
    const after = rows.findIndex((r) => compareTime(r.entry.at, attached.entry.at) === 1);
    rows.splice(after < 0 ? rows.length : after, 0, {
      entry: attached.entry,
      fact: undefined,
      object: attached.object,
      attached: true,
    });
  }
  return rows;
}

/** Only the original enrolment's earned object is consulted before selecting the due interval. */
export function if6bOccurrenceBoundary(
  state: CampaignState,
  marker: GmWaitMarker,
): { entry: BoundaryIndex["entries"][number]; stage: StageKey } | undefined {
  // WAIT-4A.2b: under the successor identity the cue is the genuine Production boundary attached to the OPEN X, never a copied-time notice object
  if (gmWaitHistoryCarriesForwardAttachment(marker.policy.history_verification_id)) {
    const attached = if6bAttachedNotice(state, marker);
    return attached ? { entry: attached.real, stage: attached.stage } : undefined;
  }
  const objectId = "obj-workshop-notice-" + marker.x;
  const object = TemporalObjectSchema.safeParse(
    state.facts.get(temporalObjectKey(objectId))?.value,
  );
  const index = BoundaryIndexSchema.safeParse(state.facts.get(TEMPORAL_BOUNDARY_INDEX_KEY)?.value);
  if (!object.success || !index.success || !object.data.next_boundary) return undefined;
  const entry = index.data.entries.find((e) => e.object_id === objectId);
  const declaration = object.data.dependencies[0];
  if (
    !entry ||
    object.data.object_id !== objectId ||
    object.data.owning_ref.owner !== OWNER_WORLD_STATE ||
    object.data.owning_ref.process_id !== marker.preparation.fact.key ||
    object.data.dependencies.length !== 1 ||
    !declaration ||
    declaration.stage.owner_operation.owner !== OWNER_WORLD_STATE ||
    declaration.stage.owner_operation.operation !== IF6B_OCCURRENCE_OPERATION ||
    entry.boundary_id !== object.data.next_boundary.boundary_id ||
    !timeEquals(entry.at, object.data.next_boundary.at)
  )
    return undefined;
  return { entry, stage: declaration.stage };
}

export function if6bWorkHorizon(
  boundary: ReturnType<typeof if6bOccurrenceBoundary>,
  target: CanonicalTime,
  stages: readonly If6bCommittedStage[],
) {
  if (!boundary || compareTime(boundary.entry.at, target) !== -1) return target;
  const settled = stages.find(({ record }) => canonicalEqual(record.stage, boundary.stage));
  // The proven contrary owner branch can release the candidate cut. Missing proof cannot.
  return settled && !settled.occurrence ? target : boundary.entry.at;
}

/** Read-only stage selection for original owners. The OPEN fence stays in Temporal custody. */
export function if6bDueForOpenWait(
  state: CampaignState,
  marker: GmWaitMarker,
  target: CanonicalTime,
) {
  const fence = gmWaitFenceOf(state);
  if (fence.active?.x !== marker.x || fence.unknown !== null) return undefined;
  const boundary = if6bOccurrenceBoundary(state, marker);
  if (!boundary) return undefined;
  return if6bValidDueObjects(state, if6bWorkHorizon(boundary, target, fence.stages ?? []), marker);
}

/** The exact indexed declaration, current source reads and prior durable stages qualify before the owner commits. */
export function if6bStageFor(
  group: CommitGroup,
  state: CampaignState,
  fence: GmWaitFence,
  admission: HistoryAdmission | undefined,
): If6bStageWitness | undefined {
  const runtime = if6bAdmissionOf(admission);
  const x = fence.active;
  if (!runtime || !x || fence.unknown !== null || group.cause !== "transaction:" + x.transactionId)
    return undefined;
  const marker = GmWaitMarkerSchema.safeParse(state.facts.get(temporalGmWaitMarkerKey(x.x))?.value);
  const authority = GmWaitTransactionAuthoritySchema.safeParse(
    state.facts.get(x.authorityKey)?.value,
  );
  if (
    !authority.success ||
    !marker.success ||
    marker.data.policy.history_verification_id !== admission?.historyVerificationId
  )
    return undefined;

  const boundary = if6bOccurrenceBoundary(state, marker.data);
  if (!boundary) return undefined;
  const horizon = if6bWorkHorizon(boundary, authority.data.requested.target, fence.stages ?? []);
  const due = if6bValidDueObjects(state, horizon, marker.data);
  if (!due) return undefined;
  const declarations = due.flatMap(({ entry, object }) =>
    (object?.dependencies ?? []).map((decl) => ({ entry, decl })),
  );
  const exact = declarations.filter(
    ({ decl }) =>
      stageGroupId(decl.stage) === group.group_id && stageIntentId(decl.stage) === group.intent_id,
  );
  const match = exact[0];
  const credited = (stage: StageKey) =>
    fence.stages?.some((s) => canonicalEqual(s.record.stage, stage)) === true;
  if (
    exact.length !== 1 ||
    !match ||
    credited(match.decl.stage) ||
    declarations.some(
      ({ entry, decl }) =>
        !credited(decl.stage) &&
        (compareTime(entry.at, match.entry.at) === -1 ||
          (timeEquals(entry.at, match.entry.at) &&
            canonicalEqual(match.decl.stage, boundary.stage) &&
            !canonicalEqual(decl.stage, boundary.stage))),
    ) ||
    group.writes.some((w) => !match.decl.produces.includes(w.key)) ||
    group.depends_on.length !== group.reads.length + 1 ||
    group.depends_on.at(-1) !== x.authorityGroupId ||
    group.reads.some((r, i) => {
      const fact = state.facts.get(r.key);
      return (
        !fact || fact.version !== r.version || fact.provenance.group_id !== group.depends_on[i]
      );
    }) ||
    match.decl.reads.some(
      (r) =>
        r.mode !== "AS-OF-NOW" ||
        !group.reads.some(
          (g) => g.key === r.source.fact_key && state.facts.get(g.key)?.owner === r.source.owner,
        ),
    )
  )
    return undefined;
  const witness = qualifyIf6bOwnerStage(
    group,
    state,
    runtime.ownerVerifiers.filter(
      (v) =>
        (v.class !== "FIXTURE_ECONOMY_DRAFT" || runtime.fixtureEconomyDraft === true) &&
        (v.class !== "ECONOMY_REALIZED_ACCESS_FORWARD" ||
          runtime[economyForwardHistory] === marker.data.policy.history_verification_id),
    ),
    fence,
    match.entry.at,
  );
  return witness &&
    canonicalEqual(witness.stage, match.decl.stage) &&
    (!witness.occurrence ||
      (witness.class === "RH_OCCURRENCE" &&
        witness.occurrence.group_id === group.group_id &&
        group.writes.some(
          (w) =>
            w.key === witness.occurrence?.key &&
            w.expected_version === 0 &&
            witness.occurrence.version === 1,
        ))) &&
    (witness.class === "RH_OCCURRENCE" || group.writes.length === match.decl.produces.length)
    ? witness
    : undefined;
}

export function recordIf6bStage(
  group: CommitGroup,
  state: CampaignState,
  witness: If6bStageWitness,
  receipt: import("@immortalis/contracts").CommitReceipt,
): If6bCommittedStage {
  const marker = GmWaitMarkerSchema.safeParse(
    state.facts.get(temporalGmWaitMarkerKey(witness.x))?.value,
  );
  const declaration = if6bDueObjects(state, witness.at, marker.success ? marker.data : undefined)
    .flatMap(({ object }) => object?.dependencies ?? [])
    .find((d) => canonicalEqual(d.stage, witness.stage));
  return {
    at: witness.at,
    ...(witness.occurrence ? { occurrence: witness.occurrence } : {}),
    rule: group.rule,
    record: {
      stage: witness.stage,
      group_id: group.group_id,
      intent_id: group.intent_id,
      revision: receipt.revision,
      group_sha256: receipt.group_sha256,
      reads: group.reads.map((r) => ({
        mode: "AS-OF-NOW",
        source: { owner: state.facts.get(r.key)!.owner, fact_key: r.key },
        source_basis: {
          version: r.version,
          committed_by: state.facts.get(r.key)!.provenance.group_id,
        },
        invalidators:
          declaration?.reads.find((d) => d.source.fact_key === r.key)?.invalidators ?? [],
      })),
      writes: group.writes.map((w) => ({ key: w.key, version: w.expected_version + 1 })),
      validation: { invariants: receipt.invariants.map((i) => i.name) },
    },
  };
}
