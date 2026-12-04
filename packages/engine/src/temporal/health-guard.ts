import {
  BoundaryIndexSchema,
  GmWaitMarkerSchema,
  TEMPORAL_GM_WAIT_MARKER_PREFIX,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_STATE_KEY,
  TemporalObjectSchema,
  TemporalStateSchema,
  TransactionAuthorityStoredSchema,
  ResolutionTransactionStoredSchema,
  compareTime,
  temporalObjectKey,
  temporalTransactionAuthorityKey,
  temporalTransactionKey,
  type CanonicalTime,
  type CommitGroup,
  type CommitReceipt,
} from "@immortalis/contracts";
import type { AcceptedView, CampaignState, CommitErrorCode } from "../commit/campaign-core.ts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import { resolveKey } from "../owners/registry.ts";
import type { CampaignStore } from "../persistence/store.ts";
import { stageGroupId, stageIntentId, transactionAuthorityGroupId } from "./identity.ts";

export const HEALTH_GUARD_CHECKPOINT_SEGMENT = "+HEALTH-1A-1-G-CHECKPOINT-V1";

const conditionAddress = /^health\/actor\/[^/]+\/hearing\/condition\/[^/]+$/u;
const hasOwn = (value: unknown, key: string) =>
  typeof value === "object" && value !== null && Object.hasOwn(value, key);

/** R4-G0 / B-1. This reservation is independent of the claimed writer or replay policy. */
export function isReservedHealthWrite({ key, value }: { key: string; value: unknown }): boolean {
  if (conditionAddress.test(key)) return true;
  const classed = hasOwn(value, "emission_class_id");
  const profiled = hasOwn(value, "exposure_condition_profile_v1");
  if (!classed && !profiled) return false;
  const kind = resolveKey(key)?.kind.id;
  return (classed && kind === "world_acoustic_emission") || (profiled && kind === "world_locus");
}

export interface HealthWork {
  readonly campaign: string;
  readonly eventKey: string;
  readonly eventVersion: number;
  readonly eventGroup: string;
  readonly actor: string;
  readonly profileSha256: string;
  readonly condition: string;
  readonly at: CanonicalTime;
}

export const healthWorkId = (work: HealthWork): string =>
  sha256Canonical([
    work.campaign,
    work.eventKey,
    work.eventVersion,
    work.eventGroup,
    work.actor,
    work.profileSha256,
    work.condition,
  ]);

/** These are inputs from a qualified evidence reader, with each receipt still checked against the prefix. */
export interface HealthClosure {
  readonly admission: { readonly workId: string; readonly original: CommitReceipt };
  readonly registration: {
    readonly workId: string;
    readonly originalAdmission: CommitReceipt;
    readonly indexed: CommitReceipt;
  };
}

export interface HealthGuardEvidence {
  readonly positive?: readonly HealthWork[];
  readonly closure?: readonly HealthClosure[];
}

export type HealthProjection = ReadonlyMap<string, HealthWork>;
export const emptyHealthProjection: HealthProjection = new Map();

export function foldHealthGuard(
  pending: HealthProjection,
  view: AcceptedView,
  evidence: HealthGuardEvidence | undefined,
): HealthProjection {
  if (evidence === undefined) return pending;
  const next = new Map(pending);
  for (const work of evidence.positive ?? []) {
    if (
      work.campaign === view.receipt.campaign_id &&
      work.eventGroup === view.receipt.group_id &&
      view.group.writes.some(
        (w) => w.key === work.eventKey && w.expected_version + 1 === work.eventVersion,
      )
    ) {
      const id = healthWorkId(work);
      if (!next.has(id)) next.set(id, work);
    }
  }
  for (const closure of evidence.closure ?? []) {
    const { original: admission, workId } = closure.admission;
    const registration = closure.registration.indexed;
    const work = next.get(workId);
    const original = view.priorGroup(admission.group_id);
    const event = work && view.priorGroup(work.eventGroup);
    if (
      work &&
      original &&
      event &&
      closure.registration.workId === workId &&
      canonicalEqual(closure.registration.originalAdmission, admission) &&
      admission.campaign_id === work.campaign &&
      registration.campaign_id === work.campaign &&
      canonicalEqual(registration, view.receipt) &&
      canonicalEqual(admission, original.receipt) &&
      event.receipt.revision < admission.revision &&
      admission.revision < registration.revision
    )
      next.delete(workId);
  }
  return next;
}

export const healthSeedDigest = (
  campaign: string,
  revision: number,
  head: string,
  policy: string | null,
  pending: HealthProjection,
): string =>
  sha256Canonical([
    HEALTH_GUARD_CHECKPOINT_SEGMENT,
    campaign,
    revision,
    head,
    policy,
    [...pending].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  ]);

const projections = new WeakMap<CampaignState, HealthProjection | null>();
export const bindHealthProjection = (state: CampaignState, pending: HealthProjection | null) =>
  projections.set(state, pending);
export const healthProjectionOf = (state: CampaignState) => projections.get(state);

export function healthAdvanceHeld(
  pending: HealthProjection | null,
  target: CanonicalTime | null,
): boolean {
  return (
    pending === null ||
    [...pending.values()].some((work) => {
      const relation = target === null ? null : compareTime(target, work.at);
      return relation === null || relation > 0;
    })
  );
}

export const healthAdvanceHeldAtStore = (store: CampaignStore, target: CanonicalTime | null) => {
  const state = store.canonicalState?.();
  const pending = state === undefined ? undefined : projections.get(state);
  return pending !== undefined && healthAdvanceHeld(pending, target);
};

/** R4-G2. Use the presently committed opening even for an already planned stage. */
export function healthCommitHeld(
  pending: HealthProjection | null,
  group: CommitGroup,
  state: CampaignState,
): boolean {
  if (pending?.size === 0) return false;
  const held = (at: CanonicalTime | null) => healthAdvanceHeld(pending, at);
  let temporalWrite = false;
  for (const w of group.writes) {
    if (w.key === TEMPORAL_STATE_KEY) {
      temporalWrite = true;
      const value = TemporalStateSchema.safeParse(w.value);
      if (held(value.success ? value.data.canonical_time : null)) return true;
    } else if (w.key.startsWith(temporalTransactionAuthorityKey(""))) {
      temporalWrite = true;
      const value = TransactionAuthorityStoredSchema.safeParse(w.value);
      if (held(value.success ? value.data.requested.target : null)) return true;
    } else if (w.key.startsWith(temporalTransactionKey(""))) {
      temporalWrite = true;
      const value = ResolutionTransactionStoredSchema.safeParse(w.value);
      if (held(value.success ? value.data.outcome.actual_stop : null)) return true;
    } else if (w.key.startsWith(TEMPORAL_GM_WAIT_MARKER_PREFIX)) {
      temporalWrite = true;
      const value = GmWaitMarkerSchema.safeParse(w.value);
      if (held(value.success ? value.data.request.requested.target : null)) return true;
    }
  }
  if (temporalWrite) return false;
  const tx = group.cause.startsWith("transaction:")
    ? group.cause.slice("transaction:".length)
    : undefined;
  const dependency = group.depends_on.find((id) => id.startsWith(transactionAuthorityGroupId("")));
  if (tx === undefined && dependency === undefined && !group.group_id.startsWith("stage-group:"))
    return false;
  const id = tx ?? dependency?.slice(transactionAuthorityGroupId("").length);
  const authority =
    id === undefined ? undefined : state.facts.get(temporalTransactionAuthorityKey(id));
  const checked = TransactionAuthorityStoredSchema.safeParse(authority?.value);
  if (!checked.success || !authority || !group.depends_on.includes(authority.provenance.group_id))
    return held(null);
  const index = BoundaryIndexSchema.safeParse(state.facts.get(TEMPORAL_BOUNDARY_INDEX_KEY)?.value);
  if (index.success) {
    const matching = index.data.entries.filter((boundary) => {
      const object = TemporalObjectSchema.safeParse(
        state.facts.get(temporalObjectKey(boundary.object_id))?.value,
      );
      return (
        object.success &&
        object.data.dependencies.some(
          ({ stage }) =>
            stageGroupId(stage) === group.group_id && stageIntentId(stage) === group.intent_id,
        )
      );
    });
    if (matching.length === 1) return held(matching[0]!.at);
  }
  // The durable requested target is still a bound for stages whose coordinate is owner-qualified.
  return held(checked.data.requested.target);
}

export const HEALTH_GUARD_HELD: { readonly code: CommitErrorCode; readonly message: string } = {
  code: "PREREQUISITE_MISSING",
  message: "pending condition enrollment holds the requested temporal progress",
};
