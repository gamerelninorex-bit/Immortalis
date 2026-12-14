import { z } from "zod";
import { Id, Sha256, Version } from "./ids.ts";
import { CanonicalTimeSchema } from "./temporal.ts";
import { EntityId, Text } from "./world-foundation.ts";
import { InstitutionIdentitySchema, OfficeAuthorityLocusHolderSchema } from "./gip.ts";
import { ScopeBindingSchema } from "./gip-scope-binding.ts";

/**
 * ACT-1B / CIVIC-1A P0 — original source, profile, competence and capability basis (T1 only). Executable lowering:
 * https://app.notion.com/p/43620af901e081bb9d8fe8e39d0427f9 (native pin 2026-12-14T09:38:37.488Z), sections 3, 4 and 8,
 * lowered from the ratified composite https://app.notion.com/p/43620af901e08142a4eeeb438122fd15 (pin 2026-12-14T09:15:21.316Z).
 *
 * Every schema is strict: an unmodelled field is rejected, never carried. Nothing here is a speech event, access packet,
 * capability close, mandate, instrument, CHECK or Temporal trigger; those are held (lowering section 7).
 */

export const CIVIC_P0_PROFILE = "ACT-1B-CIVIC-1A-P0-V1";
export const CIVIC_P0_SOURCE_FORMAT = "immortalis-civic-source-v1";
export const CIVIC_P0_FIXTURE_METHOD = "fixture:civic-source-v1";
export const CIVIC_P0_OPERATION_ACTOR = "INIT_CIVIC_ACTOR_PROFILE_V1";
export const CIVIC_P0_OPERATION_COMPETENCE = "INIT_CIVIC_OFFICE_COMPETENCE_V1";
export const CIVIC_INITIAL_FACT_KIND_IDS = [
  "named_actor_civic_initial_profile_v1",
  "gip_civic_initial_competence_v1",
] as const;
export const CIVIC_P0_ACTOR_KIND = CIVIC_INITIAL_FACT_KIND_IDS[0];
export const CIVIC_P0_GIP_KIND = CIVIC_INITIAL_FACT_KIND_IDS[1];
export const CIVIC_P0_ACTOR_RULE_ID = "CIVIC_P0_ACTOR_INITIAL_PROFILE_V1";
export const CIVIC_P0_GIP_RULE_ID = "CIVIC_P0_GIP_INITIAL_COMPETENCE_V1";
/** The authored publication metadata of every civic P0 fact: engine-sealed signed setup source, no actor-visible secret. */
export const CIVIC_P0_BASIS = "civic-p0-signed-source-v1";
export const CIVIC_P0_SECRECY = "engine-sealed";
/** The one stable operation and the deterministic slots of the three existing GIP foundation STAGE calls. */
export const CIVIC_P0_OPERATION_STAGE = "STAGE_CIVIC_GIP_FOUNDATION_V1";
export const CIVIC_P0_STAGE_INSTITUTION_SLOT_KEY = "civic-p0-stage-institution";
export const CIVIC_P0_STAGE_OFFICE_SLOT_KEY = "civic-p0-stage-office";
export const CIVIC_P0_STAGE_SCOPE_SLOT_KEY = "civic-p0-stage-scope-binding";
export const CIVIC_P0_BASIS_SLOT_KEY = "civic-p0-capability-basis";
/** The two stable, separate slots of one campaign's civic source (one per owner operation). */
export const CIVIC_P0_ACTOR_SLOT_KEY = "civic-p0-actor-profile";
export const CIVIC_P0_GIP_SLOT_KEY = "civic-p0-office-competence";
export const CIVIC_P0_SLOT_DOMAIN = "immortalis-civic-p0-slot-v1";

/** The fixed scenario identities the ratified composite names; order and scope ids are technical fixture choices. */
export const CIVIC_P0_INSTITUTION_ID = "civic-v1-stewardship";
export const CIVIC_P0_OFFICE_ID = "civic-v1-steward";
export const CIVIC_P0_ORDER_ID = "civic-v1-charter";
export const CIVIC_P0_SCOPE_BINDING_ID = "civic-v1-shelter-scope";
export const CIVIC_P0_ACTIVITY_ID = "civic-pitch-shelter";
export const CIVIC_P0_CAPABILITY_ID = "civic-common-language";
/** The two seed constraint aspects the source cites (lowering section 2): the charter and the steward's biography. */
export const CIVIC_P0_CHARTER_ASPECT = "civic-charter";
export const CIVIC_P0_BIOGRAPHY_ASPECT = "civic-steward-biography";

/** P1: the sealed initial Named-Actor civic profile (one per actor, create-only). */
export const civicInitialProfileKey = (actorId: string): string =>
  `actor/${actorId}/civic-initial-profile/v1`;
/** P2: the sealed initial office competence / enrollment fact (one per institution office, create-only). */
export const civicInitialCompetenceKey = (institutionId: string, officeId: string): string =>
  `gip/institution/${institutionId}/office/${officeId}/civic-competence/v1`;

const SafeInt = z.number().int().nonnegative().safe();

/** A committed fact version addressed by exact key, version and committing group: never "latest". */
export const CivicPinSchema = z.strictObject({
  key: Id,
  version: Version.min(1),
  group_id: Id,
});
export type CivicPin = z.infer<typeof CivicPinSchema>;

const CIVIC_FIELD_PATH =
  /^(?:premise|insertion_supporting_constraints\[(?:0|[1-9][0-9]*)\]\.statement|selection\.actors\.constraints\[0\])$/;

/**
 * An exact UTF-8 byte span of one source field of a committed fact: the World-State world profile (`premise`,
 * `insertion_supporting_constraints[i].statement`) or the qualified Completion's selected leaf. The engine verifies the
 * bytes and the hash; whether the prose means what the declaration says is the source principal's signed attestation.
 */
export const CivicSpanSchema = z.strictObject({
  pin: CivicPinSchema,
  field_path: z.string().regex(CIVIC_FIELD_PATH),
  offset_bytes: SafeInt,
  length_bytes: SafeInt.min(1),
  sha256: Sha256,
});
export type CivicSpan = z.infer<typeof CivicSpanSchema>;
const SpanList = z.array(CivicSpanSchema).min(1);

/** Source-authored text with the exact spans that license it. */
export const CivicSourceTextSchema = z.strictObject({ text: Text, spans: SpanList });
export type CivicSourceText = z.infer<typeof CivicSourceTextSchema>;

const CivicBindingEntrySchema = z.strictObject({
  holder_referent: Id,
  description: CivicSourceTextSchema,
  lawful_binding: CivicPinSchema,
});
const CivicObligationSchema = z.strictObject({
  subject_kind: z.enum(["LOCUS", "OFFICE", "ACTIVITY"]),
  subject_ref: EntityId,
  description: CivicSourceTextSchema,
  counterparty: Id.nullable(),
});
const CivicCapabilitySourceCauseSchema = z.strictObject({
  aspect: z.enum(["BIOGRAPHY_HISTORY", "OCCUPATION_ROLE"]),
  pin: CivicPinSchema,
  spans: SpanList,
});

/** The signed ACT declaration: the canonical initial profile snapshot of the one steward (lowering sections 3 and 8). */
export const CivicActorDeclarationSchema = z.strictObject({
  biography_context: CivicSourceTextSchema,
  personality_flags: z.array(CivicSourceTextSchema),
  goals: z.array(CivicSourceTextSchema),
  commitments: z.array(CivicSourceTextSchema),
  relationships: z.array(CivicBindingEntrySchema),
  loyalties: z.array(CivicBindingEntrySchema),
  personal_obligations: z.array(CivicObligationSchema),
  initial_known_context: z.array(CivicSourceTextSchema),
  belief_refs: z.array(CivicPinSchema),
  epistemic_refs: z.array(CivicPinSchema),
  temporary_state_refs: z.array(CivicPinSchema),
  recent_event_refs: z.array(CivicPinSchema),
  other_owner_refs: z.array(CivicPinSchema),
  capability_dependency: z.strictObject({
    capability_id: z.literal(CIVIC_P0_CAPABILITY_ID),
    basis_key: Id,
    required_read: z.literal("AS-OF-DECLARED-CLOSE"),
  }),
  capability_source: z.strictObject({
    capability_id: z.literal(CIVIC_P0_CAPABILITY_ID),
    marker: z.literal("C"),
    materiality: z.literal("MATERIALLY_CONSEQUENTIAL"),
    source_causes: z.tuple([
      CivicCapabilitySourceCauseSchema.extend({ aspect: z.literal("BIOGRAPHY_HISTORY") }),
      CivicCapabilitySourceCauseSchema.extend({ aspect: z.literal("OCCUPATION_ROLE") }),
    ]),
  }),
  coverage: z.literal("COMPLETE_MATERIAL_INITIAL_SCOPE"),
  coverage_spans: SpanList,
});
export type CivicActorDeclaration = z.infer<typeof CivicActorDeclarationSchema>;

const CivicExclusionSchema = z.strictObject({ value: z.literal(false), spans: SpanList });
export const CIVIC_EXCLUSION_FIELDS = [
  "concurrence",
  "review",
  "veto",
  "override",
  "additional_condition",
  "promulgation",
  "individual_notice",
  "expiration",
  "sunset",
  "competing_claim",
] as const;

/** The signed GIP declaration: the three existing GIP foundations and the original order, exactly as the charter states them. */
export const CivicGipDeclarationSchema = z.strictObject({
  institution: InstitutionIdentitySchema,
  office: OfficeAuthorityLocusHolderSchema,
  scope_binding: ScopeBindingSchema,
  source_mapping: z.strictObject({
    institution_identity_label: SpanList,
    institution_constitutive_source: SpanList,
    office_authority_source: SpanList,
    office_holder: SpanList,
    office_competence_scope: SpanList,
    office_powers: z.array(SpanList),
    office_duties: z.array(SpanList),
    office_selection_rule: SpanList,
    office_succession_rule: SpanList,
    office_removal_rule: SpanList,
    scope_binding_scope: SpanList,
    scope_binding_target_condition: SpanList,
  }),
  order: z.strictObject({
    order_id: EntityId,
    original_order_source: SpanList,
    holder_actor_id: EntityId,
    target_actor_id: EntityId,
    locus_id: EntityId,
    activity_id: z.literal(CIVIC_P0_ACTIVITY_ID),
    operation: z.literal("PERMISSION"),
    procedure: z.literal("SINGLE_OFFICE"),
    original_authority_active: z.literal(true),
    relevant_orders: z.tuple([EntityId]),
    competence_scope: CivicSourceTextSchema,
  }),
  exclusions: z.strictObject({
    concurrence: CivicExclusionSchema,
    review: CivicExclusionSchema,
    veto: CivicExclusionSchema,
    override: CivicExclusionSchema,
    additional_condition: CivicExclusionSchema,
    promulgation: CivicExclusionSchema,
    individual_notice: CivicExclusionSchema,
    expiration: CivicExclusionSchema,
    sunset: CivicExclusionSchema,
    competing_claim: CivicExclusionSchema,
  }),
  holder_binding: z.strictObject({ holder_actor_id: EntityId, spans: SpanList }),
});
export type CivicGipDeclaration = z.infer<typeof CivicGipDeclarationSchema>;

const bodyCommon = {
  format: z.literal(CIVIC_P0_SOURCE_FORMAT),
  method_id: z.literal(CIVIC_P0_FIXTURE_METHOD),
  version: z.literal(1),
  campaign_id: EntityId,
  world_id: EntityId,
  locus_id: EntityId,
  profile: z.literal(CIVIC_P0_PROFILE),
  slot_key: Id,
  source_key_id: Id,
  seed: CivicPinSchema,
  seed_sha256: Sha256,
  completion: CivicPinSchema,
  completion_sha256: Sha256,
  grant: CivicPinSchema,
  actor_existence: CivicPinSchema,
  actor_id: EntityId,
  active_pc_id: EntityId,
  active_pc_binding: CivicPinSchema,
  source_spans: SpanList,
  declaration_sha256: Sha256,
} as const;

export const CivicActorSourceBodySchema = z.strictObject({
  ...bodyCommon,
  operation: z.literal(CIVIC_P0_OPERATION_ACTOR),
  owner: z.literal("named_actor"),
  declaration: CivicActorDeclarationSchema,
});
export const CivicGipSourceBodySchema = z.strictObject({
  ...bodyCommon,
  operation: z.literal(CIVIC_P0_OPERATION_COMPETENCE),
  owner: z.literal("gip"),
  declaration: CivicGipDeclarationSchema,
});
/** An envelope is the body and its canonical-base64 Ed25519 signature over `canonicalJson(body)` (UTF-8). */
export const CivicActorSourceEnvelopeSchema = z.strictObject({
  body: CivicActorSourceBodySchema,
  signature: z.string(),
});
export const CivicGipSourceEnvelopeSchema = z.strictObject({
  body: CivicGipSourceBodySchema,
  signature: z.string(),
});
export type CivicActorSourceEnvelope = z.infer<typeof CivicActorSourceEnvelopeSchema>;
export type CivicGipSourceEnvelope = z.infer<typeof CivicGipSourceEnvelopeSchema>;

/** P1: persisted initial actor profile. The signed ACT declaration inside `source` IS the snapshot; there is no parallel copy. */
export const CivicInitialProfileSchema = z.strictObject({
  actor_id: EntityId,
  world_id: EntityId,
  locus_id: EntityId,
  initial_cut: CanonicalTimeSchema,
  identity: CivicPinSchema,
  active_pc_binding: CivicPinSchema,
  completion: CivicPinSchema,
  seed: CivicPinSchema,
  source: CivicActorSourceEnvelopeSchema,
  capability_dependency: CivicActorDeclarationSchema.shape.capability_dependency,
});
export type CivicInitialProfile = z.infer<typeof CivicInitialProfileSchema>;

/** P2: persisted initial office competence (and enrollment fact). It duplicates no general authority; the foundations stay GIP's. */
export const CivicInitialCompetenceSchema = z.strictObject({
  institution_id: EntityId,
  office_id: EntityId,
  order_id: EntityId,
  scope_binding_id: EntityId,
  actor_id: EntityId,
  target_actor_id: EntityId,
  locus_id: EntityId,
  activity_id: z.literal(CIVIC_P0_ACTIVITY_ID),
  initial_cut: CanonicalTimeSchema,
  seed: CivicPinSchema,
  completion: CivicPinSchema,
  actor_identity: CivicPinSchema,
  active_pc_binding: CivicPinSchema,
  institution: CivicPinSchema,
  office: CivicPinSchema,
  scope_binding: CivicPinSchema,
  source: CivicGipSourceEnvelopeSchema,
});
export type CivicInitialCompetence = z.infer<typeof CivicInitialCompetenceSchema>;
