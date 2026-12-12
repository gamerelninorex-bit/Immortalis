import { z } from "zod";
import { Id, Sha256 } from "./ids.ts";
import { EstablishLedgerInputSchema } from "./population.ts";
import { CanonicalTimeSchema } from "./temporal.ts";
import { PickupReleaseConstitutionSchema } from "./workshop-pickup-release.ts";
import { EntityId, Text, WorldLocusSchema, WorldProfileSchema } from "./world-foundation.ts";

/**
 * P5 Package A — the strict SUCCESSOR source format of the P5 qualification opening profile (E/Q13), a dedicated installed identity.
 *
 * What it is: the exact, strict, typed shape a separately authored successor of the exchange drafts must take before it can ever be
 * adopted. It is deliberately a NEW installed identity: the v4 `WorkshopOpeningProfileSchema` is not widened, and neither exchange
 * draft id is ever accepted as this one. Strict where Package A depends (the identity, the static source, the constitution, the
 * timing, the Q13 adoption input, the recipes, the Q13 slot exclusivity); a key-set-only strict object (every known key present, no
 * unknown key) where it does not.
 *
 * What it is not: no profile is installed, adopted or active; the adoption table is empty; nothing here signs, authenticates, creates a
 * key, opens a campaign or releases anything. A value that parses is well-shaped source, never an adopted or qualified one: the
 * engine's loader (`owners/p5-profile.ts`) adds the cross-checks the shape cannot express.
 */

/** the one installed identity of the successor format */
export const P5_WORKSHOP_PROFILE_FORMAT = "immortalis-p5-workshop-opening-v1";
/** the exchange draft identities: candidate material only, never an installed or adoptable source */
export const P5_EXCHANGE_DRAFT_FORMATS = Object.freeze([
  "immortalis-p5-source-candidate-exchange-v1",
  "immortalis-p5-source-candidate-exchange-v2",
] as const);

// ---------------------------------------------------------------------------------------------
// Identity and static source.
// ---------------------------------------------------------------------------------------------

export const P5IdentitySchema = z.strictObject({
  world: EntityId,
  locus: EntityId,
  pc_slot: EntityId,
  institution: EntityId,
  release_office: EntityId,
  holder: EntityId,
  demand: EntityId,
  operation: EntityId,
  conserved_reference: EntityId,
  release_key: z.string().min(1),
  accepted_key: z.string().min(1),
  possession_key: z.string().min(1),
  occupancy_key: z.string().min(1),
});
export type P5Identity = z.infer<typeof P5IdentitySchema>;

const Time = CanonicalTimeSchema;

/**
 * The authored timing section, in its authored shape. The native `PickupHandlingDurationSource` is DERIVED from it by one pure
 * function in the engine's loader, never stored a second time, so the two cannot diverge.
 */
export const P5TimingSectionSchema = z.strictObject({
  id: EntityId,
  grade: z.literal("AUTHORED_FICTIONAL_SOURCE_FOR_ADOPTION"),
  clock_unit: Id,
  scale: z.literal("ONE_SI_SECOND_PER_CANONICAL_UNIT"),
  coarse_context_band: EntityId,
  reference_start: Time,
  reference_end: Time,
  D: Time,
  floor: Time,
  authored_beats: z.array(z.strictObject({ from: Time, to: Time, motion: Text })).min(1),
  floor_basis: Text,
  physical_pins: z.strictObject({
    reach_cm: z.number().int().positive(),
    mass_g: z.number().int().positive(),
    longest_edge_cm: z.number().int().positive(),
    free_hands_used: z.number().int().nonnegative(),
    stationary: z.boolean(),
    latch_or_tool: z.boolean(),
    material_counterparty: z.boolean(),
  }),
  rule: Text,
});
export type P5TimingSection = z.infer<typeof P5TimingSectionSchema>;

/** the authored terms of the pickup-release constitution, as a static profile section (the constitution itself is `constitution`) */
export const P5AuthoredTermsSectionSchema = z.strictObject({
  governing_order_id: EntityId,
  authored_source_id: EntityId,
  institution_id: EntityId,
  office_id: EntityId,
  initial_holder_id: EntityId,
  purpose: EntityId,
  scope_binding_id: EntityId,
  world_id: EntityId,
  locus_id: EntityId,
  operation_id: EntityId,
  conserved_output_reference: EntityId,
  eligible_pc_slot: EntityId,
  power: z.array(Id).min(1),
  excluded: z.array(Id).min(1),
  rule: Text,
});
export type P5AuthoredTermsSection = z.infer<typeof P5AuthoredTermsSectionSchema>;

const Native = (kind: string) => ({
  key: z.string().min(1),
  owner: z.literal("world_state"),
  kind: z.literal(kind),
});
const Section = <V extends z.ZodType>(value: V) =>
  z.strictObject({
    key: z.string().min(1),
    owner: z.literal("ORIGINAL_SETTING_SOURCE"),
    kind: z.literal("STATIC_PROFILE_SECTION"),
    value,
  });

/** The four static-exact sources, in a fixed order: they decide the class of a key, and nothing else does (D-4). */
export const P5StaticExactSchema = z.tuple([
  z.strictObject({ ...Native("world_profile"), value: WorldProfileSchema }),
  z.strictObject({ ...Native("world_locus"), value: WorldLocusSchema }),
  Section(P5AuthoredTermsSectionSchema),
  Section(P5TimingSectionSchema),
]);
export type P5StaticExact = z.infer<typeof P5StaticExactSchema>;

// ---------------------------------------------------------------------------------------------
// Q13 adoption input, recipes and slot exclusivity.
// ---------------------------------------------------------------------------------------------

const SortedUniqueIds = z
  .array(EntityId)
  .min(1)
  .refine((a) => a.every((v, i) => i === 0 || a[i - 1]! < v), "ids are sorted and unique");

/** What the authored Q13 declaration, the bounded ledger and the PC bind. No receipt appears here: receipts are earned at an opening. */
export const P5Q13AdoptionInputSchema = z.strictObject({
  author: Text,
  original_source_id: EntityId,
  governing_order_id: EntityId,
  author_act: z.string().min(1),
  author_act_form: Text,
  source_ancestor_sha256: Sha256,
  declaration_field: z.literal("producer_original_inputs.workforce_scope.scope.statement"),
  world: EntityId,
  locus: EntityId,
  pc_slot: EntityId,
  ledger_slot: z.string().regex(/^population\/[^/]+\/ledger$/u),
  bounded_unit_ids: SortedUniqueIds,
  sole_producer: z.literal("population"),
});
export type P5Q13AdoptionInput = z.infer<typeof P5Q13AdoptionInputSchema>;

const RecipeWriteSchema = z.strictObject({
  owner: Id,
  facet: Id,
  kind: Id,
  slot: z.string().min(1),
});
export type P5RecipeWrite = z.infer<typeof RecipeWriteSchema>;

const PublicationGroupSchema = z.strictObject({
  operation: Id,
  owner: Id,
  facet: Id,
  writes: z.array(RecipeWriteSchema.extend({ expected_version: z.literal(0) })).length(1),
  requires: z.array(Text).min(1),
  acceptance: Text,
});
export type P5PublicationGroup = z.infer<typeof PublicationGroupSchema>;

export const P5RecipeSchema = z.strictObject({
  id: z.string().regex(/^Q(?:0[1-9]|1\d|2[0-4])$/u),
  classification: z.literal("PRODUCER_ORIGINAL"),
  operation: Text,
  epoch: Text,
  availability: Text,
  writes: z.array(RecipeWriteSchema).min(1),
  requires: z.array(Text),
  proof: Text,
  publication_groups: z.array(PublicationGroupSchema).optional(),
  writes_role: Text.optional(),
  source_rule: z
    .strictObject({
      working_symbol: Id,
      /** the lowercase SHA-256 of the registered rule's canonical form: the loader recomputes it from the build's own constant */
      actual_registered_rule_identity: Sha256,
      authority: Text,
    })
    .optional(),
  replay: Text.optional(),
});
export type P5Recipe = z.infer<typeof P5RecipeSchema>;

export const P5Q13SlotExclusivitySchema = z.strictObject({
  from: Text,
  slots: z.tuple([z.string().min(1), z.string().min(1)]),
  only_permitted_groups: z.tuple([Id, Id]),
  status: Text,
  foreign_existing_slot: Text,
  other_campaigns: Text,
});
export type P5Q13SlotExclusivity = z.infer<typeof P5Q13SlotExclusivitySchema>;

const P5RosterSectionSchema = z.strictObject({
  mode: z.literal("DEFAULT_DENY_C1_RED_D"),
  exact_recipe_rule: Text,
  enforcement: z.array(Text).min(1),
  extensions_allowed: z.literal(false),
  ooc_allowed: z.literal(false),
  denied_conflict_slots_to_recheck: z.array(RecipeWriteSchema),
  admitted_conflict_sensitive_consumers: z.array(Text),
  absent_writer_families: z.array(Text),
  boundary: Text,
  q13_slot_exclusivity: P5Q13SlotExclusivitySchema,
  exact_whole_group_verification_status: Text,
});

/** The Q13 workforce declaration: the one authored statement the scope carries (never the source of any accounting). */
const WorkforceScopeInputSchema = z.strictObject({
  world_id: EntityId,
  locus_id: EntityId,
  scope: z.strictObject({ statement: Text }),
});
export type P5WorkforceScopeInput = z.infer<typeof WorkforceScopeInputSchema>;

/** The authored production start: the one transformation whose output is the conserved reference (its object form feeds the timing premises). */
const ProductionStartSchema = z.strictObject({
  request_key: z.string().min(1),
  reserve_id: EntityId,
  completion_at: Time,
  transformation: z.strictObject({
    input_quantity: z.strictObject({ amount: z.number().positive(), unit: Id }),
    output_class: EntityId,
    output_condition: EntityId,
    output_quantity: z.strictObject({ amount: z.number().positive(), unit: Id }),
  }),
});
export type P5ProductionStart = z.infer<typeof ProductionStartSchema>;

/** the one fixed authored PC identity of this profile: contract, constitution scope, identity and the Q13 input must all name it */
export const P5_WORKSHOP_PC_ID = "pc-p5-workshop-visitor";

/** the starting chronology: the one origin of the original canonical clock, typed (never a free object) */
export const P5ChronologySchema = z.strictObject({
  format: z.literal("immortalis-starting-chronology"),
  format_version: z.literal(2),
  time: Time,
  statement: Text,
  scale: z.literal("ONE_SI_SECOND_PER_CANONICAL_UNIT"),
});
export type P5Chronology = z.infer<typeof P5ChronologySchema>;

/**
 * The PC-SOURCE BINDING RECIPE: a typed VALIDATOR CONTRACT, not a source and not a receipt. It states which identities the actual original
 * player-authored contract, its authentic acceptance, the operative role-registry binding and the World-State custody must independently
 * agree on at the original cut, and that none of them is supplied here, invented here or replaced by an expected slot. The actual
 * contract, acceptance and receipts are earned later at an original opening and can never be written into this section.
 */
export const P5PcSourceBindingRecipeSchema = z.strictObject({
  recipe: z.literal("P5_PC_SOURCE_BINDING_RECIPE_V1"),
  pc_id: z.literal(P5_WORKSHOP_PC_ID),
  source: z.literal("ORIGINAL_PLAYER_AUTHORED_CONTRACT_NOT_SUPPLIED_BY_THIS_SOURCE"),
  must_agree: z.tuple([
    z.literal("contract.pc_id"),
    z.literal("constitution.scope.pc_id"),
    z.literal("identity.pc_slot"),
    z.literal("role_registry_binding.pc_id"),
    z.literal("world_state_custody.pc_id"),
  ]),
  acceptance: z.literal("AUTHENTIC_ACCEPTANCE_REQUIRED_AT_ORIGINAL_OPENING"),
  receipt: z.literal("ORIGINAL_RECEIPT_REQUIRED_AT_OPENING_NOT_IN_SOURCE"),
  expected_slot_substitutes_actual_binding: z.literal(false),
});
export type P5PcSourceBindingRecipe = z.infer<typeof P5PcSourceBindingRecipeSchema>;

/** the typed provenance: the exact ancestry of this source (the original E and the v4 ancestor are pinned by digest, never described) */
export const P5ProvenanceSchema = z.strictObject({
  main: z.string().regex(/^[0-9a-f]{40}$/u),
  ancestor_profile: EntityId,
  ancestor_blob: z.string().regex(/^[0-9a-f]{40}$/u),
  ancestor_sha256: Sha256,
  baseline_catalogue_sha256: Sha256,
  authority: z.strictObject({
    C1_C2: Text,
    P5_A_B: Text,
    RED_A_H: Text,
    QV1: Text,
    Q13: Text,
    Q13_exact: Text,
    author_act: Text,
    technical_report: Text,
    blue_adjudication: Text,
  }),
  original_E: z.strictObject({
    file: Text,
    bytes: z.number().int().positive(),
    sha256: Sha256,
    original_main: z.string().regex(/^[0-9a-f]{40}$/u),
    original_catalogue_sha256: Sha256,
    source: Text,
  }),
  baseline_note: Text,
});
export type P5Provenance = z.infer<typeof P5ProvenanceSchema>;

/** Every authored producer input: the keys Package A does not depend on are present (key-set-only), never interpreted here. */
const ProducerOriginalInputsSchema = z.strictObject({
  chronology: P5ChronologySchema,
  chalk_source: z.unknown(),
  population_ledger: EstablishLedgerInputSchema,
  workforce_scope: WorkforceScopeInputSchema,
  expected_workforce_case: z.unknown(),
  demand: z.unknown(),
  demand_terms: z.unknown(),
  reserve: z.unknown(),
  production_start: ProductionStartSchema,
  institution: z.unknown(),
  institution_original_source_binding: z.unknown(),
  offices: z.unknown(),
  scopes: z.unknown(),
  card_locator: z.unknown(),
  actual_original_pc_source: P5PcSourceBindingRecipeSchema,
  example_player_posture: z.unknown(),
  actual_actor_source: z.unknown(),
  expected_actor_job: z.unknown(),
});

/**
 * The dedicated release-holder key as the profile states it: the public SPKI only (never a private key, never a credential). The loader
 * parses it as a canonical Ed25519 SPKI and requires `signer_key_id_sha256_der` to be the lowercase SHA-256 of its DER, equal to the
 * constitution's `signer_key_id`. Whether the key exists, who holds it and whether the host may use it are adoption facts, not source.
 */
export const P5SignerSchema = z.strictObject({
  algorithm: z.literal("Ed25519"),
  public_key_spki_der_base64: z.string().min(1),
  signer_key_id_sha256_der: Sha256,
  holder: EntityId,
  office: EntityId,
  purpose: EntityId,
  custodian_identity: Text,
  custody_attestation: Text,
  gm_host_use_authorized: z.boolean(),
});
export type P5Signer = z.infer<typeof P5SignerSchema>;

// ---------------------------------------------------------------------------------------------
// The successor profile.
// ---------------------------------------------------------------------------------------------

export const P5WorkshopOpeningProfileSchema = z.strictObject({
  schema: z.literal(P5_WORKSHOP_PROFILE_FORMAT),
  profile_id: EntityId,
  campaign_class: z.literal("QUALIFICATION"),
  disposable_only: z.literal(true),
  provenance: P5ProvenanceSchema,
  identity: P5IdentitySchema,
  static_exact: P5StaticExactSchema,
  /** the strict native constitution section: the signer key id and the PC are required and non-null (no null survives parsing) */
  constitution: PickupReleaseConstitutionSchema,
  signer: P5SignerSchema,
  producer_original_inputs: ProducerOriginalInputsSchema,
  producer_original_recipes: z.array(P5RecipeSchema).min(1),
  closed_roster: P5RosterSectionSchema,
  q13_adoption_input: P5Q13AdoptionInputSchema,
  expected_scenario: z.unknown(),
  build_prerequisites: z.unknown(),
  signer_and_original_receipt_requirements: z.unknown(),
});
export type P5WorkshopOpeningProfile = z.infer<typeof P5WorkshopOpeningProfileSchema>;
