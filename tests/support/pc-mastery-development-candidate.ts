import {
  CAPABILITY_GRADES,
  CanonicalTimeSchema,
  ComparativeMarkerSchema,
  EntityId,
  OWNER_PC_EXISTENCE,
  PC_CAPABILITY_CLOSE,
  PcCapabilitySchema,
  SourceBasisSchema,
  SourceFactRefSchema,
  StageKeySchema,
  fail,
  ok,
  pcCapabilityKey,
  pcCapabilityStage,
  timeAtOrBefore,
  z,
  type PcCapability,
  type Result,
} from "@immortalis/contracts";
import { packetOfKey } from "../../packages/engine/src/epistemic/declaration.ts";
import { canonicalEqual, sha256Canonical } from "../../packages/engine/src/hash.ts";
import { packageOfKey } from "../../packages/engine/src/kti/declaration.ts";
import { stageGroupId } from "../../packages/engine/src/temporal/identity.ts";

const CommittedReference = z.strictObject({
  source: SourceFactRefSchema,
  source_basis: SourceBasisSchema,
});
const CapabilityIdentity = PcCapabilitySchema.pick({ pc_id: true, capability_id: true });
const ResolutionCut = z.strictObject({ resolution_id: EntityId, at: CanonicalTimeSchema });

// I-002 §23 fields, projected locally onto the WS-016 §18.B development case.
const Amendment = z.strictObject({
  producer: StageKeySchema.shape.owner_operation,
  causal_basis: z.strictObject({ reference: CommittedReference, resolution_id: EntityId }),
  effective_time: CanonicalTimeSchema,
  old_intrinsic_state: z.strictObject({
    reference: CommittedReference,
    close: PcCapabilitySchema.shape.close,
  }),
  new_intrinsic_state: CapabilityIdentity.extend({ marker: ComparativeMarkerSchema }),
  provenance: CommittedReference,
});

const CandidateInput = z.strictObject({
  amendment: Amendment,
  original: z.strictObject({ reference: CommittedReference, amendment: Amendment }),
  cause: CapabilityIdentity.extend({
    reference: CommittedReference,
    cut: ResolutionCut,
    classification: z.literal("DEVELOPMENT"),
  }),
  prior: z.strictObject({
    reference: CommittedReference,
    value: PcCapabilitySchema,
    closed_at: CanonicalTimeSchema,
  }),
  proposed_close: ResolutionCut,
});
export type PcMasteryDevelopmentCandidateInput = z.infer<typeof CandidateInput>;

interface PcMasteryDevelopmentCandidate {
  readonly amendment: z.infer<typeof Amendment>;
  readonly proposed_close: PcCapability["close"];
  readonly status: "REQUIRES_ORIGINAL_OWNER_ADMISSION";
  readonly causing_resolution_eligible: false;
}

type Refusal =
  | "INVALID_SHAPE"
  | "CONFLICTING_ORIGINAL"
  | "INVALID_PRIOR"
  | "INVALID_DEVELOPMENT"
  | "INVALID_CAUSE"
  | "INVALID_TIMING";

/**
 * Check a proposal against supplied snapshots of one original, its cause, and the installed initial close.
 * All inputs are claims. Matching them establishes internal consistency only. The output carries no receipt,
 * write or declaration and cannot make mastery visible in any resolution.
 */
export function derivePcMasteryDevelopmentCandidate(
  input: unknown,
): Result<PcMasteryDevelopmentCandidate, Refusal> {
  const parsed = CandidateInput.safeParse(input);
  if (!parsed.success)
    return fail("INVALID_SHAPE", "expected one exact development amendment and its references");
  const { amendment, original, cause, prior, proposed_close } = parsed.data;

  if (
    !canonicalEqual(amendment, original.amendment) ||
    !canonicalEqual(amendment.provenance, original.reference) ||
    amendment.producer.owner !== original.reference.source.owner
  ) {
    return fail(
      "CONFLICTING_ORIGINAL",
      "the amendment must match the cited original and its producer",
    );
  }

  const { pc_id, capability_id, marker } = amendment.new_intrinsic_state;
  const priorMarker = prior.value.marker;
  const key = pcCapabilityKey(pc_id, capability_id);
  const initialStage = pcCapabilityStage(pc_id, capability_id);
  if (
    prior.value.pc_id !== pc_id ||
    prior.value.capability_id !== capability_id ||
    prior.reference.source.owner !== OWNER_PC_EXISTENCE ||
    prior.reference.source.fact_key !== key ||
    prior.reference.source_basis.version !== 1 ||
    prior.reference.source_basis.committed_by !== stageGroupId(initialStage) ||
    !canonicalEqual(prior.value.close.stage, initialStage) ||
    !canonicalEqual(prior.reference, amendment.old_intrinsic_state.reference) ||
    !canonicalEqual(prior.value.close, amendment.old_intrinsic_state.close) ||
    canonicalEqual(priorMarker, marker)
  ) {
    return fail(
      "INVALID_PRIOR",
      "development must change the marker of the exact established PC capability",
    );
  }

  if (
    typeof priorMarker === "string" &&
    typeof marker === "string" &&
    CAPABILITY_GRADES.indexOf(marker) < CAPABILITY_GRADES.indexOf(priorMarker)
  ) {
    return fail(
      "INVALID_DEVELOPMENT",
      "scalar development must advance on the capability grade ladder",
    );
  }

  const causeKey = cause.reference.source.fact_key;
  const originalKey = original.reference.source.fact_key;
  if (
    cause.pc_id !== pc_id ||
    cause.capability_id !== capability_id ||
    cause.cut.resolution_id !== amendment.causal_basis.resolution_id ||
    !canonicalEqual(cause.reference, amendment.causal_basis.reference) ||
    causeKey === key ||
    originalKey === key ||
    packageOfKey(causeKey) !== null ||
    packageOfKey(originalKey) !== null ||
    packetOfKey(causeKey) !== null ||
    packetOfKey(originalKey) !== null
  ) {
    return fail(
      "INVALID_CAUSE",
      "expected a matching development cause for this PC and capability",
    );
  }

  if (
    proposed_close.resolution_id === cause.cut.resolution_id ||
    !timeAtOrBefore(prior.closed_at, cause.cut.at) ||
    !timeAtOrBefore(cause.cut.at, amendment.effective_time) ||
    !timeAtOrBefore(amendment.effective_time, proposed_close.at)
  ) {
    return fail(
      "INVALID_TIMING",
      "development is prospective and ineligible for its causing resolution",
    );
  }

  // RC-04 identity uses the original event, independent of the consumer or retry. A pinned source version is provenance.
  const originalEventId = sha256Canonical({
    source: original.reference.source,
    committed_by: original.reference.source_basis.committed_by,
  });
  return ok({
    amendment,
    proposed_close: {
      name: PC_CAPABILITY_CLOSE,
      stage: {
        ...initialStage,
        causal_process_id: `${initialStage.causal_process_id}/development/${originalEventId}`,
      },
    },
    status: "REQUIRES_ORIGINAL_OWNER_ADMISSION",
    causing_resolution_eligible: false,
  });
}
