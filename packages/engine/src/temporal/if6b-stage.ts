import { recordStageEvidence } from "../production/admission.ts";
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
  temporalTransactionAuthorityKey,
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
import {
  FreshIntervalHistoryError,
  groupSha256,
  openCoreFreshIntervalEvidence,
  openCoreRecoveryEvidence,
  type CampaignState,
} from "../commit/campaign-core.ts";
import { deriveGmWaitFence, gmWaitFenceOf, type GmWaitFence } from "../gm-wait-custody.ts";
import type { CoreFreshIntervalEvidence } from "../core-evidence.ts";
import { gmWaitTransactionId } from "../gm-wait-identity.ts";
/** The one definition of "a group identity only the kernel's own X groups carry", for owner verifiers that must tell a pinned read of a settled X from a claim. */
export { gmWaitGroupIdNamesX } from "../gm-wait-custody.ts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import type { CoreRecoveryEvidence, CoreRecoveryEvidenceSource } from "../core-evidence.ts";
import { stageGroupId, stageId, stageIntentId, transactionCause } from "./identity.ts";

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
  const qualified =
    witness &&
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
  if (qualified) recordStageEvidence(group, qualified.stage);
  return qualified;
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

/**
 * WAIT-4B.2a (#128), R-8.2: the exact recovery frontier of an OPEN GM wait, derived WITHOUT writing.
 *
 * Before any recovery, Temporal must know from the committed prestate which original owner stages are DUE (the indexed declarations up to the governing horizon),
 * which of them are CREDITED (their owner group committed under this X, with its receipt), which remain UNRESOLVED (U) and which of those is earliest (the frontier f).
 * This is that calculation and nothing else. It is a pure function of ONE commit core's committed prestate, the fence that core carried and exact-key journal evidence from that
 * same core, read through an opaque view (`store.recoveryEvidence()`, core-evidence.ts): nothing here has a writer, and it adds no authority, owner power, terminal, refusal,
 * persisted field, schema or public API.
 *
 * Trust. The committed facts alone do not prove an interval complete: a fence derived from facts carries no ordered interval proof (see `deriveGmWaitFence` and the checkpoint
 * seam). WAIT-4B.2b therefore reads the state, the carried fence, the rule-checked record and the journal lookups from ONE core at ONE cut, and refuses (before a fact is read) a
 * source that is not such a view, is stale after the core adopted another entry, or whose core never carried an interval proof. The fence is the core's own, never the
 * fact-derived fallback of `gmWaitFenceOf`, and there is no fallback derivation. The wait is then QUALIFIED before the fence is consulted, by that core's record of the groups its owner
 * rules ran on (`ruleCheckedGroupIds`: live admission or strict replay): the wait's marker, opening authority and by-PC index groups, and every credited stage group, must be in it.
 * Exact-key journal lookups then corroborate each stage; they never stand in for that qualification.
 *
 * What it reuses rather than restates: the occurrence boundary, the governing horizon, the indexed due roster and its whole-roster integrity check (if6b-stage.ts), and the
 * stage records the common fence carries for each original-owner commit (qualified by the existing owner verifiers at the OPEN prestate, never re-derived here).
 *
 * UNAVAILABLE is never an empty frontier, never zero credit and never "nothing happened": it only says the prestate or its credit evidence cannot establish one exact
 * answer. It carries a closed diagnostic code so a caller and a test can tell WHICH precondition failed; the code is not a classification of any cause and is never evidence
 * of a refusal. A derived frontier with nothing unresolved means every stage due at the governing horizon is credited; it is not a terminal and not READY_TO_SEAL proof.
 */
export type If6bFrontierUnavailable =
  /** the evidence is not a view minted by a commit core (a bare callback bundle, a copy, a forged or absent view): nothing is read from it */
  | "EVIDENCE_SOURCE"
  /** the view belongs to an earlier cut: its core has adopted another entry since (state adoption), so it is detached from the core's current cut */
  | "STALE"
  /** the core carried no ordered interval proof (its fence was derived from facts alone), or its owner rules never ran on the wait's opening groups: the wait was reconstructed, so its interval is not proved complete */
  | "UNQUALIFIED"
  /** the committed custody facts do not show exactly this X ACTIVE (no OPEN, sealed, foreign, held or unknown fence) */
  | "FENCE"
  /** the signed opening, immutable marker, clock or requested target is absent, mismatched or incomparable */
  | "OPENING"
  /** the wait is not under the IF-6b original policy this evaluator is scoped to */
  | "POLICY"
  /** the boundary index is not a strict, single-unit index, or an entry cannot be compared with the target */
  | "INDEX"
  /** the original enrolment's genuine occurrence boundary cannot be established */
  | "CUE"
  /** the due roster is not whole: a row is missing, malformed, mismatched or declares nothing, or a stage is declared twice */
  | "ROSTER"
  /** the credit evidence is absent, partial, foreign, duplicated, inconsistent with the journal or receipt, or out of the earned order */
  | "CREDIT";

export interface If6bFrontierStage {
  readonly stage: StageKey;
  /** the earned instant: the instant of the indexed boundary that declares it */
  readonly at: CanonicalTime;
  readonly objectId: string;
}

export interface If6bFrontierCredit extends If6bFrontierStage {
  readonly groupId: string;
  readonly intentId: string;
  readonly revision: number;
  readonly groupSha256: string;
  /** the notice occurrence credited as OCCURRED (an interrupting occurrence); false for every other credit, the contrary branch included */
  readonly occurrence: boolean;
}

export type If6bRecoveryFrontier =
  | { readonly status: "UNAVAILABLE"; readonly reason: If6bFrontierUnavailable }
  | {
      readonly status: "DERIVED";
      readonly x: string;
      readonly target: CanonicalTime;
      /** the governing horizon the due set was taken at */
      readonly horizon: CanonicalTime;
      /** every stage due at the horizon, in the earned order */
      readonly due: readonly If6bFrontierStage[];
      /** the due stages whose original owner group is committed under this X, in the earned order */
      readonly credited: readonly If6bFrontierCredit[];
      /** U: the due stages not yet credited, in the earned order */
      readonly unresolved: readonly If6bFrontierStage[];
      /** f: the earliest unresolved stage, or null when none is unresolved */
      readonly frontier: If6bFrontierStage | null;
    };

const unavailable = (reason: If6bFrontierUnavailable) =>
  ({ status: "UNAVAILABLE" as const, reason }) satisfies If6bRecoveryFrontier;

/**
 * The recovery frontier of the OPEN wait `x`, from ONE commit core's own evidence (`store.recoveryEvidence()`), never from independent callbacks. The view is opened first:
 * anything that is not a current view of a core that carried ordered interval proof is UNAVAILABLE before a single fact is read, so a detached, stale, copied or mixed
 * source can never read as zero credit. See core-evidence.ts.
 */
export function deriveIf6bRecoveryFrontier(
  evidence: CoreRecoveryEvidence,
  x: string,
): If6bRecoveryFrontier {
  const opened = openCoreRecoveryEvidence(evidence);
  if (!opened.ok)
    return unavailable(
      opened.failure === "FOREIGN"
        ? "EVIDENCE_SOURCE"
        : opened.failure === "STALE"
          ? "STALE"
          : "UNQUALIFIED",
    );
  return evaluateIf6bRecoveryFrontier(opened.source, x);
}

/**
 * WAIT-4B.2d (#128): the CANDIDATE, isolated, nonwriting proof of a FRESH post-checkpoint interval: the exact due/credited/U/f of an OPEN wait wholly begun AFTER an ordinarily verified, same-policy,
 * inactive checkpoint seed, from ONE seeded core's own `store.freshIntervalEvidence()` view. It is the same evaluation as `deriveIf6bRecoveryFrontier` over a source that reads only what that
 * core itself adopted after its seed (see `CampaignCore.freshIntervalEvidence`); it is NOT the recovery frontier, is not reachable from it, and is wired to no runtime consumer, invoker, writer,
 * terminal or permission. The public frontier still refuses every seeded core as UNQUALIFIED. Anything this cannot prove is UNAVAILABLE, never zero credit: a history lookup that fails or
 * contradicts the core's ledger is EVIDENCE_SOURCE, and the evaluator's own fail-closed refusals (UNQUALIFIED opening groups, CREDIT, FENCE, ...) are unchanged.
 */
export function deriveIf6bFreshIntervalFrontier(
  evidence: CoreFreshIntervalEvidence,
  x: string,
): If6bRecoveryFrontier {
  const opened = openCoreFreshIntervalEvidence(evidence);
  if (!opened.ok)
    return unavailable(
      opened.failure === "FOREIGN"
        ? "EVIDENCE_SOURCE"
        : opened.failure === "STALE"
          ? "STALE"
          : "UNQUALIFIED",
    );
  try {
    return evaluateIf6bRecoveryFrontier(opened.source, x);
  } catch (e) {
    // an unreadable, corrupt or contradicting authoritative history is not an absence of credit
    if (e instanceof FreshIntervalHistoryError) return unavailable("EVIDENCE_SOURCE");
    throw e;
  }
}

/**
 * The evaluation over an ALREADY OPENED single-core source. Not the entry point: production reads go through `deriveIf6bRecoveryFrontier`, which only accepts a core's view.
 * It is exported solely so that a test can hand the validated logic a source whose journal lookups or rule-checked record have been corrupted, to prove the cross-checks
 * below refuse it; a structural bundle is never accepted by the entry point.
 */
export function evaluateIf6bRecoveryFrontier(
  source: CoreRecoveryEvidenceSource<GmWaitFence>,
  x: string,
): If6bRecoveryFrontier {
  const state = source.state;
  if (
    !state ||
    typeof source.committedGroup !== "function" ||
    typeof source.lookupReceipt !== "function" ||
    typeof source.ruleCheckedGroupIds !== "function"
  )
    return unavailable("EVIDENCE_SOURCE");

  // QUALIFICATION, before the fence is consulted. The common fence is only a view of the committed facts: for a state the commit core never carried it falls back to a
  // fact-wide derivation (a full pass) whose result carries no ordered interval proof, and the cache cannot tell that fence from one the core carried. What does tell them
  // apart is the store's own record of which groups its owner rules actually ran on, by live admission or by a strict replay (`ruleCheckedGroupIds`, an addressed
  // lookup). A wait whose opening groups the store never admitted or replayed was reconstructed from facts, not carried: its interval is not proved complete, so no credit
  // or absence of credit may be read from it, even where the exact-key journal lookups below would find nothing. This runs on three direct fact reads and three lookups.
  const markerFact = state.facts.get(temporalGmWaitMarkerKey(x));
  const authorityFact = state.facts.get(temporalTransactionAuthorityKey(gmWaitTransactionId(x)));
  if (!markerFact || !authorityFact) return unavailable("FENCE");
  const marker = GmWaitMarkerSchema.safeParse(markerFact.value);
  if (!marker.success) return unavailable("OPENING");
  const indexFact = state.facts.get(temporalGmWaitByPcKey(marker.data.pc_id));
  if (!indexFact) return unavailable("FENCE");
  const checked = source.ruleCheckedGroupIds();
  if (![markerFact, authorityFact, indexFact].every((f) => checked.has(f.provenance.group_id)))
    return unavailable("UNQUALIFIED");

  // The fence the CORE carried (never a fact-derived fallback) names the ACTIVE X from the committed custody facts; a held, unknown, sealed, foreign or absent one gives nothing.
  const fence = source.fence;
  if (fence.campaign !== state.campaign_id || fence.revision !== state.revision)
    return unavailable("STALE");
  const active = fence.active;
  if (fence.unknown !== null || !active || active.x !== x) return unavailable("FENCE");

  const authority = GmWaitTransactionAuthoritySchema.safeParse(
    state.facts.get(active.authorityKey)?.value,
  );
  const clock = TemporalStateSchema.safeParse(state.facts.get(TEMPORAL_STATE_KEY)?.value);
  if (
    !authority.success ||
    !clock.success ||
    marker.data.x !== x ||
    marker.data.pc_id !== active.pcId ||
    marker.data.campaign_id !== state.campaign_id ||
    authority.data.x !== x ||
    authority.data.transaction_id !== active.transactionId
  )
    return unavailable("OPENING");
  const target = authority.data.requested.target;
  if (
    compareTime(clock.data.canonical_time, target) === null ||
    !timeAtOrBefore(authority.data.opening.basis_time, target)
  )
    return unavailable("OPENING");
  if (!marker.data.policy.history_verification_id.endsWith("+" + IF6B_POLICY))
    return unavailable("POLICY");

  // Canonical units are established BEFORE anything is filtered by the target: a target that cannot be compared with an entry would otherwise filter that entry out and
  // leave an empty, advisory-looking roster.
  const index = BoundaryIndexSchema.safeParse(state.facts.get(TEMPORAL_BOUNDARY_INDEX_KEY)?.value);
  if (!index.success || index.data.entries.some((entry) => compareTime(entry.at, target) === null))
    return unavailable("INDEX");

  // An absent occurrence boundary is not proof of a quiet wait: the original enrolment's genuine cue must be derivable.
  const boundary = if6bOccurrenceBoundary(state, marker.data);
  if (!boundary) return unavailable("CUE");

  // Credit evidence. A stage is credited only when three independent records agree: the stage record the common fence carries, the exact group the hash-chained journal
  // holds under the stage's own intent, and that group's receipt. A stage is uncredited only when NONE of the three exists: absence is established by the exact-key journal
  // lookup, never inferred from an absent fence entry (a bare reconstructed fence carries no stages whether or not any were credited). Anything in between is inconsistent.
  const carried = fence.stages ?? [];
  const verified = new Map<string, If6bCommittedStage | null | undefined>();
  const credit = (stage: StageKey, at: CanonicalTime): If6bCommittedStage | null | undefined => {
    const id = stageId(stage);
    if (verified.has(id)) return verified.get(id);
    const intent = stageIntentId(stage);
    const group = source.committedGroup(intent);
    const receipt = source.lookupReceipt(intent);
    const held = carried.filter((s) => canonicalEqual(s.record.stage, stage));
    let result: If6bCommittedStage | null | undefined;
    if (!group && !receipt && held.length === 0) {
      // absence needs BOTH canonical identities: the intent was looked up above, the stage's group id is asked of any source that can answer it (WAIT-4B.2d); a group id held under
      // another intent is a conflicting identity and no credit may be read from, or absent at, this stage
      result = source.groupHeldUnderOtherIntent?.(stageGroupId(stage), intent) ? undefined : null;
    } else {
      const record = held[0];
      result =
        group &&
        receipt &&
        record &&
        held.length === 1 &&
        group.campaign_id === state.campaign_id &&
        checked.has(group.group_id) &&
        group.group_id === stageGroupId(stage) &&
        group.intent_id === intent &&
        group.cause === transactionCause(active.transactionId) &&
        group.depends_on.at(-1) === active.authorityGroupId &&
        groupSha256(group) === receipt.group_sha256 &&
        receipt.group_id === group.group_id &&
        receipt.intent_id === intent &&
        receipt.revision <= state.revision &&
        record.record.group_id === group.group_id &&
        record.record.intent_id === intent &&
        record.record.revision === receipt.revision &&
        record.record.group_sha256 === receipt.group_sha256 &&
        timeEquals(record.at, at) &&
        (record.occurrence === undefined || record.occurrence.group_id === group.group_id) &&
        record.record.writes.every(
          (write) => (state.facts.get(write.key)?.version ?? 0) >= write.version,
        )
          ? record
          : undefined;
    }
    verified.set(id, result);
    return result;
  };

  // The governing horizon depends only on whether the cue's own occurrence stage is credited, and with which branch.
  const cue = credit(boundary.stage, boundary.entry.at);
  if (cue === undefined) return unavailable("CREDIT");
  const horizon = if6bWorkHorizon(boundary, target, cue ? [cue] : []);

  // The due roster is only as good as every row of it, under every identity.
  const rows = if6bDueObjects(state, horizon, marker.data);
  if (!if6bRosterValid(rows, horizon)) return unavailable("ROSTER");
  const declared = rows.flatMap(({ entry, object }) =>
    (object?.dependencies ?? []).map((decl, order) => ({ entry, decl, order })),
  );
  if (new Set(declared.map(({ decl }) => stageId(decl.stage))).size !== declared.length)
    return unavailable("ROSTER");
  const isCue = (stage: StageKey) => canonicalEqual(stage, boundary.stage);
  // the earned order: by instant, the notice occurrence last within its instant, then the declaration order of the object
  const earned = [...declared].sort(
    (a, b) =>
      compareTime(a.entry.at, b.entry.at)! ||
      Number(isCue(a.decl.stage)) - Number(isCue(b.decl.stage)) ||
      a.order - b.order,
  );

  const settled: { row: (typeof earned)[number]; committed: If6bCommittedStage | null }[] = [];
  for (const row of earned) {
    const committed = credit(row.decl.stage, row.entry.at);
    if (committed === undefined) return unavailable("CREDIT");
    settled.push({ row, committed });
  }
  const creditedRows = settled.filter(({ committed }) => committed !== null);

  // Every carried stage must be one of the due stages (none foreign, none beyond the horizon), in the order the commits happened.
  if (
    creditedRows.length !== carried.length ||
    carried.some((s, i) => i > 0 && s.record.revision <= carried[i - 1]!.record.revision)
  )
    return unavailable("CREDIT");
  // No credit may stand ahead of work that must precede it: an earlier instant, or any other stage at the cue's own instant before the notice occurrence.
  for (const c of creditedRows)
    for (const u of settled)
      if (
        u.committed === null &&
        (compareTime(u.row.entry.at, c.row.entry.at) === -1 ||
          (timeEquals(u.row.entry.at, c.row.entry.at) &&
            isCue(c.row.decl.stage) &&
            !isCue(u.row.decl.stage)))
      )
        return unavailable("CREDIT");
  // The horizon must be the one the verified credits themselves give.
  const governing = if6bWorkHorizon(
    boundary,
    target,
    creditedRows.map(({ committed }) => committed!),
  );
  if (!timeEquals(governing, horizon)) return unavailable("CREDIT");

  const stageOf = ({ row }: (typeof settled)[number]): If6bFrontierStage => ({
    stage: row.decl.stage,
    at: row.entry.at,
    objectId: row.entry.object_id,
  });
  const unresolved = settled.filter(({ committed }) => committed === null).map(stageOf);
  return {
    status: "DERIVED",
    x,
    target,
    horizon,
    due: settled.map(stageOf),
    credited: creditedRows.map((entry) => {
      const { record, occurrence } = entry.committed!;
      return {
        ...stageOf(entry),
        groupId: record.group_id,
        intentId: record.intent_id,
        revision: record.revision,
        groupSha256: record.group_sha256,
        occurrence: occurrence !== undefined,
      };
    }),
    unresolved,
    frontier: unresolved[0] ?? null,
  };
}
