// The ONE pure derivation of the dependency declaration World-State earns from an original notice enrolment. It is a LEAF (contracts only): the Temporal roster
// (temporal/if6b-stage.ts) and the legacy Temporal object builder (notice-temporal.ts) both derive from it, so the StageKey, reads, invalidators and produced keys
// of the notice stage have exactly one definition, with no import cycle through the custody modules.
import {
  OWNER_PRODUCTION,
  OWNER_WORLD_STATE,
  READ_MODE_NOW,
  productionCompletionKey,
  type CanonicalTime,
  type DependencyDeclaration,
  type TemporalObject,
} from "@immortalis/contracts";
import {
  workshopOccurrenceKey,
  workshopReservationKey,
  type WorkshopNoticeBinding,
} from "../../../../contracts/src/workshop-opening.ts";

export const WORKSHOP_OCCURRENCE_OPERATION = "world-state-occur-addressed-notice";
export const workshopNoticeStage = (b: WorkshopNoticeBinding) => ({
  causal_process_id: `local-addressed-notice:${b.x}`,
  owner_operation: { owner: OWNER_WORLD_STATE, operation: WORKSHOP_OCCURRENCE_OPERATION },
  prospective_result_id: `occurrence:${b.notice_id}`,
});

/**
 * The notice stage's declaration: the stage, its two NOW reads (the genuine Production completion and the World-State acceptance), their invalidators and the
 * three keys it produces. `enrolmentKey` is the original enrolment's own key (the owning process of the legacy object).
 */
export function workshopNoticeDeclaration(
  b: WorkshopNoticeBinding,
  operationId: string,
  enrolmentKey: string,
): DependencyDeclaration {
  const reads = [
    { owner: OWNER_PRODUCTION, fact_key: productionCompletionKey(operationId) },
    { owner: OWNER_WORLD_STATE, fact_key: b.acceptance_key },
  ];
  return {
    stage: workshopNoticeStage(b),
    reads: reads.map((source) => ({
      mode: READ_MODE_NOW,
      source,
      invalidators: [{ fact_key: source.fact_key }],
    })),
    produces: [
      enrolmentKey,
      workshopReservationKey(b.campaign_id, b.pc_id),
      workshopOccurrenceKey(b.world_id, b.locus_id, b.notice_id),
    ],
    declares_close: null,
  };
}

/**
 * The notice's Temporal object, built from the one declaration. `objectId` and `boundary` are the caller's: the LEGACY (persisted) object spells
 * `obj-workshop-notice-<x>` at the operation's copied completion time; the TRANSIENT attached one (WAIT-4A.2b, never persisted) spells its own id at the
 * genuine Production boundary. Everything else is identical, which is what keeps the stage exactly the original owner's.
 */
export function workshopNoticeObject(input: {
  readonly binding: WorkshopNoticeBinding;
  readonly operationId: string;
  readonly enrolmentKey: string;
  readonly admittedAt: CanonicalTime;
  readonly objectId: string;
  readonly boundary: { readonly boundary_id: string; readonly at: CanonicalTime };
}): TemporalObject {
  const declaration = workshopNoticeDeclaration(
    input.binding,
    input.operationId,
    input.enrolmentKey,
  );
  return {
    object_id: input.objectId,
    owning_ref: { owner: OWNER_WORLD_STATE, process_id: input.enrolmentKey },
    last_resolved_basis: input.admittedAt,
    partition: { class: "EXACT-PARTITION" },
    next_boundary: input.boundary,
    dependencies: [declaration],
    continuation: { resume_from: "LAST_RESOLVED_BASIS", reconciliation_due: [] },
    invalidators: declaration.reads.map(({ source }) => ({ fact_key: source.fact_key })),
    information_latency: { creates_epistemic_interruption: false },
  };
}
