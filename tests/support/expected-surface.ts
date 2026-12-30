/**
 * INDEPENDENT TEST ORACLE for the registered engine surface.
 *
 * This file is literal data. It deliberately imports nothing (enforced by tests/unit/surface-oracle.test.ts): every
 * entry below is hand-written expectation, never read back from the production registry, adapters or sources it is
 * compared against. tests/conformance/registered-surface-conformance.test.ts compares production to it and fails on
 * ANY drift in either direction (an unauthorized addition, or an unauthorized removal).
 *
 * MAINTENANCE: a legitimate new fact kind, historical-rule compatibility entry, adapter method or sibling key space
 * is acknowledged HERE, once. No predecessor suite should need an edit for it. Do not "fix" a failure of the
 * central suite by regenerating this file from production — that would make the oracle a mirror of what it checks.
 * Add the entry only when the slice's brief authorizes the production change.
 */

export interface ExpectedFactKind {
  readonly id: string;
  readonly owner: string;
  readonly facet: string;
  readonly lifecycle: "SEALED" | "ADVANCING";
  /** Name of the engine registry export (`*_FACT_KINDS`) that holds the kind. */
  readonly group: string;
  /** A canonical, well-formed key: it must resolve to exactly this kind and to no other. */
  readonly exampleKey: string;
}

/** Every registered fact kind, in registry order (per-owner order is asserted; global order is not). */
export const EXPECTED_FACT_KINDS: readonly ExpectedFactKind[] = [
  {
    id: "world_profile",
    owner: "world_state",
    facet: "world_profile",
    lifecycle: "SEALED",
    group: "FACT_KINDS",
    exampleKey: "world/w1/profile",
  },
  {
    id: "world_locus",
    owner: "world_state",
    facet: "world_locus",
    lifecycle: "SEALED",
    group: "FACT_KINDS",
    exampleKey: "world/w1/locus/l1",
  },
  {
    id: "world_corridor",
    owner: "world_state",
    facet: "world_locus",
    lifecycle: "SEALED",
    group: "WORLD_CORRIDOR_FACT_KINDS",
    exampleKey: "world/w1/corridor/l1/l2",
  },
  {
    id: "world_corridor_interval",
    owner: "world_state",
    facet: "world_locus",
    lifecycle: "SEALED",
    group: "WORLD_CORRIDOR_FACT_KINDS",
    exampleKey: "world/w1/corridor-interval/l1/l2",
  },
  {
    id: "pc_existence_contract",
    owner: "pc_existence",
    facet: "existence_contract",
    lifecycle: "SEALED",
    group: "FACT_KINDS",
    exampleKey: "pc/p1/existence-contract",
  },
  {
    id: "player_character_binding",
    owner: "role_registry",
    facet: "player_character_binding",
    lifecycle: "SEALED",
    group: "FACT_KINDS",
    exampleKey: "role-registry/binding/role.player_character",
  },
  {
    id: "temporal_state",
    owner: "temporal_kernel",
    facet: "temporal_coordination",
    lifecycle: "ADVANCING",
    group: "TEMPORAL_FACT_KINDS",
    exampleKey: "temporal/state",
  },
  {
    id: "temporal_boundary_index",
    owner: "temporal_kernel",
    facet: "temporal_coordination",
    lifecycle: "ADVANCING",
    group: "TEMPORAL_FACT_KINDS",
    exampleKey: "temporal/boundary-index",
  },
  {
    id: "temporal_object",
    owner: "temporal_kernel",
    facet: "temporal_coordination",
    lifecycle: "ADVANCING",
    group: "TEMPORAL_FACT_KINDS",
    exampleKey: "temporal/object/o1",
  },
  {
    id: "resolution_transaction",
    owner: "temporal_kernel",
    facet: "temporal_coordination",
    lifecycle: "SEALED",
    group: "TEMPORAL_FACT_KINDS",
    exampleKey: "temporal/transaction/t1",
  },
  {
    id: "temporal_transaction_authority",
    owner: "temporal_kernel",
    facet: "temporal_coordination",
    lifecycle: "SEALED",
    group: "TEMPORAL_FACT_KINDS",
    exampleKey: "temporal/transaction-authority/t1",
  },
  {
    id: "temporal_origin",
    owner: "temporal_kernel",
    facet: "temporal_coordination",
    lifecycle: "SEALED",
    group: "TEMPORAL_FACT_KINDS",
    exampleKey: "temporal/origin",
  },
  {
    id: "temporal_gm_wait_marker",
    owner: "temporal_kernel",
    facet: "temporal_coordination",
    lifecycle: "SEALED",
    group: "TEMPORAL_FACT_KINDS",
    exampleKey: `temporal/gm-wait/marker/${"a".repeat(64)}`,
  },
  {
    id: "temporal_gm_wait_pc_index",
    owner: "temporal_kernel",
    facet: "temporal_coordination",
    lifecycle: "ADVANCING",
    group: "TEMPORAL_FACT_KINDS",
    exampleKey: "temporal/gm-wait/by-pc/pc-1",
  },
  {
    id: "population_ledger",
    owner: "population",
    facet: "population_state",
    lifecycle: "ADVANCING",
    group: "POPULATION_FACT_KINDS",
    exampleKey: "population/p1/ledger",
  },
  {
    id: "population_close",
    owner: "population",
    facet: "population_state",
    lifecycle: "ADVANCING",
    group: "POPULATION_FACT_KINDS",
    exampleKey: "population/p1/close",
  },
  {
    id: "population_cohort",
    owner: "population",
    facet: "population_state",
    lifecycle: "ADVANCING",
    group: "POPULATION_FACT_KINDS",
    exampleKey: "population/p1/cohort/c1",
  },
  {
    id: "production_reserve",
    owner: "production",
    facet: "production_state",
    lifecycle: "ADVANCING",
    group: "PRODUCTION_FACT_KINDS",
    exampleKey: "production/reserve/r1",
  },
  {
    id: "production_claim",
    owner: "production",
    facet: "production_state",
    lifecycle: "ADVANCING",
    group: "PRODUCTION_FACT_KINDS",
    exampleKey: "production/claim/c1",
  },
  {
    id: "production_operation",
    owner: "production",
    facet: "production_state",
    lifecycle: "ADVANCING",
    group: "PRODUCTION_FACT_KINDS",
    exampleKey: "production/operation/o1",
  },
  {
    id: "production_completion",
    owner: "production",
    facet: "production_state",
    lifecycle: "SEALED",
    group: "PRODUCTION_FACT_KINDS",
    exampleKey: "production/completion/c1",
  },
  {
    id: "production_extraction_basis",
    owner: "production",
    facet: "production_state",
    lifecycle: "SEALED",
    group: "SOURCE_DRAWDOWN_FACT_KINDS",
    exampleKey: "production/extraction-basis/b1",
  },
  {
    id: "production_extraction",
    owner: "production",
    facet: "production_state",
    lifecycle: "SEALED",
    group: "SOURCE_DRAWDOWN_FACT_KINDS",
    exampleKey: "production/extraction/x1",
  },
  {
    id: "production_source_delta",
    owner: "production",
    facet: "production_state",
    lifecycle: "SEALED",
    group: "SOURCE_DRAWDOWN_FACT_KINDS",
    exampleKey: "production/source-delta/x1",
  },
  {
    id: "production_source_account",
    owner: "production",
    facet: "production_state",
    lifecycle: "ADVANCING",
    group: "SOURCE_DRAWDOWN_FACT_KINDS",
    exampleKey: "production/source-account/w1/s1",
  },
  {
    id: "world_fallback_entity",
    owner: "world_state",
    facet: "world_fallback_physical_entity",
    lifecycle: "SEALED",
    group: "WORLD_FALLBACK_FACT_KINDS",
    exampleKey: "world/w1/entity/e1",
  },
  {
    id: "world_entity_transition",
    owner: "world_state",
    facet: "world_fallback_physical_entity",
    lifecycle: "SEALED",
    group: "WORLD_ENTITY_TRANSITION_FACT_KINDS",
    exampleKey: "world/w1/entity/e1/transition",
  },
  {
    id: "world_actor_coupling",
    owner: "world_state",
    facet: "world_fallback_physical_entity",
    lifecycle: "SEALED",
    group: "WORLD_ACTOR_COUPLING_FACT_KINDS",
    exampleKey: "world-state/actor/a1/coupling",
  },
  {
    id: "world_pc_locus_custody",
    owner: "world_state",
    facet: "world_fallback_physical_entity",
    lifecycle: "SEALED",
    group: "WORLD_PC_LOCUS_CUSTODY_FACT_KINDS",
    exampleKey: "world-state/pc/p1/locus-custody",
  },
  {
    id: "world_setup_place_correspondence",
    owner: "world_state",
    facet: "world_locus",
    lifecycle: "SEALED",
    group: "WORLD_SETUP_CORRESPONDENCE_FACT_KINDS",
    exampleKey: "world/w1/pc/p1/setup-place-correspondence",
  },
  {
    id: "world_pc_current_viewing",
    owner: "world_state",
    facet: "world_fallback_physical_entity",
    lifecycle: "SEALED",
    group: "WORLD_SCENE_FACT_KINDS",
    exampleKey: "world-state/pc/p1/current-viewing/00000000000000000000000000000000",
  },
  {
    id: "actor_setup_placement",
    owner: "world_state",
    facet: "world_fallback_physical_entity",
    lifecycle: "SEALED",
    group: "WORLD_ACTOR_PRESENCE_FACT_KINDS",
    exampleKey: "world-state/actor/a1/setup-placement",
  },
  {
    id: "world_setup_closure",
    owner: "world_state",
    facet: "world_fallback_physical_entity",
    lifecycle: "SEALED",
    group: "WORLD_ACTOR_PRESENCE_FACT_KINDS",
    exampleKey: "world/w1/setup-closure",
  },
  {
    id: "actor_physical_presence",
    owner: "world_state",
    facet: "world_fallback_physical_entity",
    lifecycle: "ADVANCING",
    group: "WORLD_ACTOR_PRESENCE_FACT_KINDS",
    exampleKey: "world-state/actor/a1/presence",
  },
  {
    id: "actor_raw_sensory_state",
    owner: "world_state",
    facet: "world_fallback_physical_entity",
    lifecycle: "ADVANCING",
    group: "WORLD_AUDITORY_PREMISES_FACT_KINDS",
    exampleKey: "world-state/actor/a1/raw-sensory/AIRBORNE_HEARING",
  },
  {
    id: "world_acoustic_emission",
    owner: "world_state",
    facet: "world_locus",
    lifecycle: "SEALED",
    group: "WORLD_AUDITORY_PREMISES_FACT_KINDS",
    exampleKey: "world/w1/locus/l1/acoustic-emission/e1",
  },
  {
    id: "economy_demand",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "SEALED",
    group: "ECONOMY_FACT_KINDS",
    exampleKey: "economy/demand/d1",
  },
  {
    id: "economy_request",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "SEALED",
    group: "ECONOMY_FACT_KINDS",
    exampleKey: "economy/request/r1",
  },
  {
    id: "economy_realization",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "SEALED",
    group: "ECONOMY_FACT_KINDS",
    exampleKey: "economy/realization/r1",
  },
  {
    id: "economy_holding",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "ADVANCING",
    group: "ECONOMY_HOLDING_FACT_KINDS",
    exampleKey: "economy/holding/h1",
  },
  {
    id: "economy_encumbrance",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "ADVANCING",
    group: "ECONOMY_HOLDING_FACT_KINDS",
    exampleKey: "economy/encumbrance/h1/e1",
  },
  {
    id: "economy_reallocation",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "SEALED",
    group: "ECONOMY_HOLDING_FACT_KINDS",
    exampleKey: "economy/reallocation/t1",
  },
  {
    id: "logistics_commitment",
    owner: "logistics",
    facet: "logistics_state",
    lifecycle: "ADVANCING",
    group: "LOGISTICS_FACT_KINDS",
    exampleKey: "logistics/commitment/a1/b1",
  },
  {
    id: "logistics_transfer",
    owner: "logistics",
    facet: "logistics_state",
    lifecycle: "ADVANCING",
    group: "LOGISTICS_FACT_KINDS",
    exampleKey: "logistics/transfer/a1/b1",
  },
  {
    id: "logistics_delivery",
    owner: "logistics",
    facet: "logistics_state",
    lifecycle: "SEALED",
    group: "LOGISTICS_FACT_KINDS",
    exampleKey: "logistics/delivery/a1/b1",
  },
  {
    id: "named_actor_capability_basis",
    owner: "named_actor",
    facet: "actor_profile",
    lifecycle: "SEALED",
    group: "NAMED_ACTOR_FACT_KINDS",
    exampleKey: "actor/a1/capability-basis/c1",
  },
  {
    id: "named_actor_capability",
    owner: "named_actor",
    facet: "actor_profile",
    lifecycle: "SEALED",
    group: "NAMED_ACTOR_FACT_KINDS",
    exampleKey: "actor/a1/capability/c1",
  },
  {
    id: "pc_capability_basis",
    owner: "pc_existence",
    facet: "pc_capability_profile",
    lifecycle: "SEALED",
    group: "PC_CAPABILITY_FACT_KINDS",
    exampleKey: "pc/p1/capability-basis/c1",
  },
  {
    id: "pc_capability",
    owner: "pc_existence",
    facet: "pc_capability_profile",
    lifecycle: "SEALED",
    group: "PC_CAPABILITY_FACT_KINDS",
    exampleKey: "pc/p1/capability/c1",
  },
  {
    id: "pc_intrinsic_amendment",
    owner: "pc_existence",
    facet: "pc_capability_profile",
    lifecycle: "SEALED",
    group: "PC_CAPABILITY_FACT_KINDS",
    exampleKey:
      "pc/pc1/capability-amendment/timber-handling/0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  },
  {
    id: "pc_movement_commitment",
    owner: "pc_existence",
    facet: "pc_voluntary_commitment",
    lifecycle: "SEALED",
    group: "PC_MOVEMENT_FACT_KINDS",
    exampleKey: "pc/p1/movement/commitment",
  },
  {
    id: "pc_movement_request",
    owner: "pc_existence",
    facet: "pc_voluntary_commitment",
    lifecycle: "SEALED",
    group: "PC_MOVEMENT_FACT_KINDS",
    exampleKey: "pc/p1/movement/request",
  },
  {
    id: "epistemic_access_event",
    owner: "epistemic_access",
    facet: "epistemic_access",
    lifecycle: "SEALED",
    group: "EPISTEMIC_ACCESS_FACT_KINDS",
    exampleKey: "access/e1/event",
  },
  {
    id: "epistemic_accessible_packet",
    owner: "epistemic_access",
    facet: "epistemic_access",
    lifecycle: "SEALED",
    group: "EPISTEMIC_ACCESS_FACT_KINDS",
    exampleKey: "access/e1/packet/p1",
  },
  {
    id: "epistemic_sealed_provenance",
    owner: "epistemic_access",
    facet: "epistemic_access",
    lifecycle: "SEALED",
    group: "EPISTEMIC_ACCESS_FACT_KINDS",
    exampleKey: "access/e1/provenance/p1",
  },
  {
    id: "epistemic_setup_acquisition",
    owner: "epistemic_access",
    facet: "epistemic_access",
    lifecycle: "SEALED",
    group: "EPISTEMIC_SETUP_FACT_KINDS",
    exampleKey: "epistemic/pc/p1/setup-acquisition",
  },
  {
    id: "epistemic_setup_earned_place",
    owner: "epistemic_access",
    facet: "epistemic_access",
    lifecycle: "SEALED",
    group: "EPISTEMIC_SETUP_FACT_KINDS",
    exampleKey: "epistemic/pc/p1/setup-earned-place",
  },
  {
    id: "kti_development_object",
    owner: "kti",
    facet: "kti_development",
    lifecycle: "SEALED",
    group: "KTI_FACT_KINDS",
    exampleKey: "kti/object/o1",
  },
  {
    id: "kti_transfer_basis",
    owner: "kti",
    facet: "kti_development",
    lifecycle: "SEALED",
    group: "KTI_FACT_KINDS",
    exampleKey: "kti/transfer/t1/basis",
  },
  {
    id: "kti_transfer_package",
    owner: "kti",
    facet: "kti_development",
    lifecycle: "SEALED",
    group: "KTI_FACT_KINDS",
    exampleKey: "kti/transfer/t1/package",
  },
  {
    id: "culture_update_context",
    owner: "culture",
    facet: "culture_social",
    lifecycle: "SEALED",
    group: "CULTURE_FACT_KINDS",
    exampleKey:
      "culture/update/0000000000000000000000000000000000000000000000000000000000000000/context",
  },
  {
    id: "culture_shared_meaning",
    owner: "culture",
    facet: "culture_social",
    lifecycle: "SEALED",
    group: "CULTURE_FACT_KINDS",
    exampleKey: "culture/meaning/u1",
  },
  {
    id: "gip_institution_identity",
    owner: "gip",
    facet: "gip_institution_identity",
    lifecycle: "SEALED",
    group: "GIP_FACT_KINDS",
    exampleKey: "gip/institution/i1/identity",
  },
  {
    id: "gip_office_authority_locus",
    owner: "gip",
    facet: "gip_institution_identity",
    lifecycle: "ADVANCING",
    group: "GIP_FACT_KINDS",
    exampleKey: "gip/institution/i1/office/o1",
  },
  {
    id: "gip_office_holder_change",
    owner: "gip",
    facet: "gip_institution_identity",
    lifecycle: "SEALED",
    group: "GIP_FACT_KINDS",
    exampleKey: "gip/institution/i1/office/o1/holder-change/2",
  },
  {
    id: "gip_office_founding",
    owner: "gip",
    facet: "gip_institution_identity",
    lifecycle: "SEALED",
    group: "GIP_FACT_KINDS",
    exampleKey: "gip/institution/i1/office/o1/founding",
  },
  {
    id: "gip_scope_binding",
    owner: "gip",
    facet: "gip_institution_identity",
    lifecycle: "ADVANCING",
    group: "GIP_FACT_KINDS",
    exampleKey: "gip/institution/i1/office/o1/scope-binding/s1",
  },
  {
    id: "gip_governance_instrument",
    owner: "gip",
    facet: "gip_institution_identity",
    lifecycle: "ADVANCING",
    group: "GIP_FACT_KINDS",
    exampleKey: "gip/instrument/n1",
  },
  {
    id: "gip_sunset_enrollment",
    owner: "gip",
    facet: "gip_institution_identity",
    lifecycle: "ADVANCING",
    group: "GIP_FACT_KINDS",
    exampleKey: "gip/sunset-enrollment",
  },
  {
    id: "diplomacy_external_recognition",
    owner: "diplomacy",
    facet: "diplomacy_external_recognition",
    lifecycle: "ADVANCING",
    group: "DIPLOMACY_FACT_KINDS",
    exampleKey: "diplomacy/recognition/r1",
  },
  {
    id: "diplomacy_claim_dispute",
    owner: "diplomacy",
    facet: "diplomacy_externalized_claim_dispute",
    lifecycle: "ADVANCING",
    group: "DIPLOMACY_FACT_KINDS",
    exampleKey: "diplomacy/dispute/d1",
  },
  {
    id: "diplomacy_relation_edge",
    owner: "diplomacy",
    facet: "diplomacy_relation_edge",
    lifecycle: "ADVANCING",
    group: "DIPLOMACY_FACT_KINDS",
    exampleKey: "diplomacy/relation/r1",
  },
  {
    id: "diplomacy_framework",
    owner: "diplomacy",
    facet: "diplomacy_framework",
    lifecycle: "ADVANCING",
    group: "DIPLOMACY_FACT_KINDS",
    exampleKey: "diplomacy/framework/f1",
  },
  {
    id: "causal_draw_precommit",
    owner: "causal_draw_kernel",
    facet: "draw_provenance",
    lifecycle: "SEALED",
    group: "CAUSAL_DRAW_FACT_KINDS",
    exampleKey:
      "causal-draw/0000000000000000000000000000000000000000000000000000000000000000/precommit",
  },
  {
    id: "causal_draw_result",
    owner: "causal_draw_kernel",
    facet: "draw_provenance",
    lifecycle: "SEALED",
    group: "CAUSAL_DRAW_FACT_KINDS",
    exampleKey:
      "causal-draw/0000000000000000000000000000000000000000000000000000000000000000/result",
  },
  {
    id: "culture_adjudication_decision",
    owner: "culture_adjudication_kernel",
    facet: "adjudication_provenance",
    lifecycle: "SEALED",
    group: "CULTURE_ADJUDICATION_FACT_KINDS",
    exampleKey:
      "adjudication-culture/0000000000000000000000000000000000000000000000000000000000000000/decision",
  },
  {
    id: "referee_decision",
    owner: "referee_adjudication_kernel",
    facet: "referee_provenance",
    lifecycle: "SEALED",
    group: "REFEREE_FACT_KINDS",
    exampleKey: "referee/0000000000000000000000000000000000000000000000000000000000000000/decision",
  },
  {
    id: "world_source_condition",
    owner: "world_state",
    facet: "world_source_condition",
    lifecycle: "ADVANCING",
    group: "WORLD_SOURCE_CONDITION_FACT_KINDS",
    exampleKey: "world/w1/source/s1",
  },
  {
    id: "world_source_delivery",
    owner: "world_state",
    facet: "world_source_condition",
    lifecycle: "SEALED",
    group: "WORLD_SOURCE_CONDITION_FACT_KINDS",
    exampleKey: "world/w1/source-delivery/x1",
  },
  /**
   * CPAA-C1 lowerings (v0.2 provisional lineage; v0.3 design ratified, implementation acceptance pending): six kinds, no new owner. The PC-side commitment-of-record and PC-owned
   * request (existing `pc_voluntary_commitment` facet, a collection key space disjoint from movement's), the P-1 mechanism
   * carrier (a second PC-owner facet), the physical-reach judgment (the referee provenance facet), Population's P-2 individual
   * occupancy registration (ADVANCING, one slot per PC) and Production's work record.
   */
  {
    id: "pc_collection_commitment",
    owner: "pc_existence",
    facet: "pc_voluntary_commitment",
    lifecycle: "SEALED",
    group: "PC_COLLECTION_FACT_KINDS",
    exampleKey: "pc/p1/collection/a1/commitment",
  },
  {
    id: "pc_collection_request",
    owner: "pc_existence",
    facet: "pc_voluntary_commitment",
    lifecycle: "SEALED",
    group: "PC_COLLECTION_FACT_KINDS",
    exampleKey: "pc/p1/collection/a1/request",
  },
  {
    id: "pc_collection_mechanism",
    owner: "pc_existence",
    facet: "pc_collection_mechanism",
    lifecycle: "SEALED",
    group: "PC_COLLECTION_FACT_KINDS",
    exampleKey: "pc/p1/collection-mechanism/m1",
  },
  {
    id: "pc_collection_reach_decision",
    owner: "referee_adjudication_kernel",
    facet: "referee_provenance",
    lifecycle: "SEALED",
    group: "PC_COLLECTION_FACT_KINDS",
    exampleKey: "referee/pc-collection-reach/p1/a1",
  },
  {
    id: "population_pc_occupancy",
    owner: "population",
    facet: "population_pc_occupancy",
    lifecycle: "ADVANCING",
    group: "PC_COLLECTION_FACT_KINDS",
    exampleKey: "population-pc/p1/occupancy",
  },
  {
    id: "production_pc_collection_work",
    owner: "production",
    facet: "production_state",
    lifecycle: "SEALED",
    group: "PC_COLLECTION_FACT_KINDS",
    exampleKey: "production/pc-collection-work/x1",
  },
  /**
   * BLUE clause D-1 (PC Collection Voluntary Cessation) — PROVISIONAL CANDIDATE LOWERING (proposed, NOT adopted; Sovereign
   * construction-approved non-final handoff on the unmerged PR #72): two more kinds, no new owner and no new facet. The PC-side
   * cessation request (the existing `pc_voluntary_commitment` facet, create-only) and Production's terminal disposition (the existing
   * `production_state` facet, create-only).
   */
  {
    id: "pc_collection_cessation",
    owner: "pc_existence",
    facet: "pc_voluntary_commitment",
    lifecycle: "SEALED",
    group: "PC_COLLECTION_FACT_KINDS",
    exampleKey: "pc/p1/collection/a1/cessation",
  },
  /**
   * CPAA-C1 v0.3 (design RATIFIED; implementation acceptance pending): two more kinds, no new owner and no new facet. The I-002 owner's
   * versioned semantic attestation of the PC's serial handling cycle (the existing `pc_collection_mechanism` facet, create-only) and
   * Population's determination of the PC's relation to its aggregate workforce (the existing `population_pc_occupancy` facet).
   */
  {
    id: "pc_collection_cycle_attestation",
    owner: "pc_existence",
    facet: "pc_collection_mechanism",
    lifecycle: "SEALED",
    group: "PC_COLLECTION_FACT_KINDS",
    exampleKey: "pc/p1/collection-attestation/m1",
  },
  {
    id: "population_pc_representation",
    owner: "population",
    facet: "population_pc_occupancy",
    lifecycle: "ADVANCING",
    group: "PC_COLLECTION_FACT_KINDS",
    exampleKey: "population-pc/p1/representation",
  },
  /**
   * CPAA-C1 v0.3 BOUNDED SEMANTIC DELEGATION (newly authorized; independent BLUE review pending): two more kinds, no new owner. The
   * World-State scene closure (a new World-State facet) and Population's workforce scope (a new Population facet), each re-declared as
   * a new version by its author with its coverage / accounting derived by the owner.
   */
  {
    id: "world_scene_closure",
    owner: "world_state",
    facet: "world_scene_closure",
    lifecycle: "ADVANCING",
    group: "PC_COLLECTION_FACT_KINDS",
    exampleKey: "world/w1/locus/l1/scene-closure",
  },
  {
    id: "population_workforce_scope",
    owner: "population",
    facet: "population_workforce_scope",
    lifecycle: "ADVANCING",
    group: "PC_COLLECTION_FACT_KINDS",
    exampleKey: "population-scope/w1/l1/workforce",
  },
  {
    id: "production_pc_collection_termination",
    owner: "production",
    facet: "production_state",
    lifecycle: "SEALED",
    group: "PC_COLLECTION_FACT_KINDS",
    exampleKey: "production/pc-collection-termination/x1",
  },
  {
    id: "production_pc_collection_lapse",
    owner: "production",
    facet: "production_state",
    lifecycle: "SEALED",
    group: "PC_COLLECTION_FACT_KINDS",
    exampleKey: "production/pc-collection-lapse/x1",
  },
  /** R-5 (NEWLY AUTHORIZED): the PC owner's create-only prospective intrinsic clarification, its own facet. */
  {
    id: "pc_intrinsic_clarification",
    owner: "pc_existence",
    facet: "pc_intrinsic_clarification",
    lifecycle: "SEALED",
    group: "PC_COLLECTION_FACT_KINDS",
    exampleKey: "pc/p1/intrinsic-clarification/c1",
  },
  /** H1: the PC owner's create-only Delegation Commit Record of the same branch (I-002 section 9), a second kind of the same facet. */
  {
    id: "pc_delegated_clarification",
    owner: "pc_existence",
    facet: "pc_intrinsic_clarification",
    lifecycle: "SEALED",
    group: "PC_COLLECTION_FACT_KINDS",
    exampleKey: "pc/p1/delegated-clarification/d1",
  },
  {
    id: "pc_standing_instruction_ledger_head",
    owner: "pc_existence",
    facet: "standing_instruction_ledger",
    lifecycle: "ADVANCING",
    group: "PC_STANDING_LEDGER_FACT_KINDS",
    exampleKey: "pc/p1/standing-instruction-ledger/head",
  },
  {
    id: "pc_standing_instruction_ledger_version",
    owner: "pc_existence",
    facet: "standing_instruction_ledger",
    lifecycle: "SEALED",
    group: "PC_STANDING_LEDGER_FACT_KINDS",
    exampleKey: "pc/p1/standing-instruction-ledger/version/1",
  },
  {
    id: "initial_setup_input",
    owner: "world_state",
    facet: "world_initial_setup",
    lifecycle: "SEALED",
    group: "INITIAL_SETUP_FACT_KINDS",
    exampleKey:
      "world/w1/locus/l1/initial-setup/0000000000000000000000000000000000000000000000000000000000000000/input",
  },
  {
    id: "initial_setup_invocation",
    owner: "world_state",
    facet: "world_initial_setup",
    lifecycle: "SEALED",
    group: "INITIAL_SETUP_FACT_KINDS",
    exampleKey:
      "world/w1/locus/l1/initial-setup/0000000000000000000000000000000000000000000000000000000000000000/scope-reservation",
  },
  {
    id: "initial_setup_response",
    owner: "world_state",
    facet: "world_initial_setup",
    lifecycle: "SEALED",
    group: "INITIAL_SETUP_FACT_KINDS",
    exampleKey:
      "world/w1/locus/l1/initial-setup/0000000000000000000000000000000000000000000000000000000000000000/response/SCOPE",
  },
  {
    id: "initial_setup_grant",
    owner: "world_state",
    facet: "world_initial_setup",
    lifecycle: "SEALED",
    group: "INITIAL_SETUP_FACT_KINDS",
    exampleKey:
      "world/w1/locus/l1/initial-setup/0000000000000000000000000000000000000000000000000000000000000000/grant",
  },
  {
    id: "initial_locality_completion",
    owner: "world_state",
    facet: "world_initial_setup",
    lifecycle: "SEALED",
    group: "INITIAL_SETUP_FACT_KINDS",
    exampleKey: "world/w1/locus/l1/initial-setup/completion",
  },
  {
    id: "initial_setup_disposition",
    owner: "world_state",
    facet: "world_initial_setup",
    lifecycle: "SEALED",
    group: "INITIAL_SETUP_FACT_KINDS",
    exampleKey:
      "world/w1/locus/l1/initial-setup/0000000000000000000000000000000000000000000000000000000000000000/disposition",
  },
  {
    id: "initial_actor_setup_issue",
    owner: "world_state",
    facet: "world_initial_actor_setup",
    lifecycle: "SEALED",
    group: "MS_FACT_KINDS",
    exampleKey:
      "world/w1/locus/l1/initial-actor/0000000000000000000000000000000000000000000000000000000000000000/issue",
  },
  {
    id: "initial_actor_setup_response",
    owner: "world_state",
    facet: "world_initial_actor_setup",
    lifecycle: "SEALED",
    group: "MS_FACT_KINDS",
    exampleKey:
      "world/w1/locus/l1/initial-actor/0000000000000000000000000000000000000000000000000000000000000000/response",
  },
  {
    id: "named_actor_existence_basis",
    owner: "named_actor",
    facet: "actor_existence",
    lifecycle: "SEALED",
    group: "MS_FACT_KINDS",
    exampleKey: "named-actor/a1/existence-basis",
  },
  // ROADBED R3-T25 first-profile institutional freight (Foundation F + Integration I): the registered freight kinds, in registry order.
  {
    id: "world_opening_attestation",
    owner: "world_state",
    facet: "world_opening_provenance",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "world/w1/opening-attestation",
  },
  {
    id: "world_site_condition",
    owner: "world_state",
    facet: "world_site_condition",
    lifecycle: "ADVANCING",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "world/w1/site-condition/c1",
  },
  {
    id: "world_governing_premise",
    owner: "world_state",
    facet: "world_governing_premise",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "world/w1/governing-premise/P-3/p1",
  },
  {
    id: "world_governing_premise_head",
    owner: "world_state",
    facet: "world_governing_premise",
    lifecycle: "ADVANCING",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "world/w1/governing-premise-head/P-3",
  },
  {
    id: "gip_opening_basis",
    owner: "gip",
    facet: "gip_institution_identity",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "gip/opening-basis/b1",
  },
  {
    id: "gip_instrument_clause",
    owner: "gip",
    facet: "gip_institution_identity",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "gip/instrument/i1/clause/c1",
  },
  {
    id: "gip_legal_readiness_seal",
    owner: "gip",
    facet: "gip_institution_identity",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "gip/readiness-seal/s1",
  },
  {
    id: "production_material_specification",
    owner: "production",
    facet: "production_state",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "production/material-specification/m1",
  },
  {
    id: "production_input_lot",
    owner: "production",
    facet: "production_state",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "production/input-lot/l1",
  },
  {
    id: "economy_origin_allocation",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "economy/origin-allocation/m1",
  },
  {
    id: "economy_origin_lot_slot",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "economy/origin-lot-slot/l1",
  },
  {
    id: "economy_accepted_output_holding",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "ADVANCING",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "economy/accepted-output-holding/w1/e1",
  },
  {
    id: "economy_freight_request",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "economy/freight-request/r1",
  },
  {
    id: "economy_freight_allocation",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "ADVANCING",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "economy/freight-allocation/r1",
  },
  {
    id: "economy_freight_directive_use_slot",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "ADVANCING",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "economy/freight-slot/directive-use/d1",
  },
  {
    id: "economy_freight_cargo_slot",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "ADVANCING",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "economy/freight-slot/cargo/w1/e1",
  },
  {
    id: "economy_freight_requirement_slot",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "ADVANCING",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "economy/freight-slot/requirement/m1",
  },
  {
    id: "economy_freight_withdrawal",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "economy/freight-withdrawal/r1",
  },
  {
    id: "economy_freight_close",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "economy/freight-close/r1",
  },
  {
    id: "economy_freight_use_consumption",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "economy/freight-use/d1",
  },
  {
    id: "economy_freight_result",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "economy/freight-result/r1",
  },
  {
    id: "economy_destination_adequacy",
    owner: "economy",
    facet: "economy_state",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "economy/destination-adequacy/r1",
  },
  {
    id: "logistics_service_basis",
    owner: "logistics",
    facet: "logistics_state",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "logistics/service-basis/b1",
  },
  {
    id: "logistics_service_slot",
    owner: "logistics",
    facet: "logistics_state",
    lifecycle: "ADVANCING",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "logistics/service-slot/b1",
  },
  {
    id: "logistics_unused_release",
    owner: "logistics",
    facet: "logistics_state",
    lifecycle: "SEALED",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "logistics/unused-release/r1",
  },
  {
    id: "logistics_freight_dispatch_enrollment",
    owner: "logistics",
    facet: "logistics_state",
    lifecycle: "ADVANCING",
    group: "FREIGHT_FACT_KINDS",
    exampleKey: "logistics/freight-dispatch-enrollment",
  },
  // P5 S0: the one dormant World-State possession kind, registered last (after every earlier kind) under its own new facet
  {
    id: "world_workshop_pickup_possession",
    owner: "world_state",
    facet: "world_workshop_pickup_possession",
    lifecycle: "SEALED",
    group: "WORLD_WORKSHOP_PICKUP_POSSESSION_FACT_KINDS",
    exampleKey: "world/w1/pickup-possession/e1",
  },
  // P5 S1: the one dormant GIP workshop pickup release kind, registered last (after S0's) under its own new facet of the existing GIP owner
  {
    id: "gip_workshop_pickup_release",
    owner: "gip",
    facet: "gip_workshop_pickup_release",
    lifecycle: "ADVANCING",
    group: "GIP_WORKSHOP_PICKUP_RELEASE_FACT_KINDS",
    exampleKey: "gip/workshop-pickup-release/w1/o1",
  },
  // P5 S2: the one dormant Population workshop pickup occupancy kind, registered last (after S1's) under its own new facet of the existing Population owner
  {
    id: "population_workshop_pickup_occupancy",
    owner: "population",
    facet: "population_workshop_pickup_occupancy",
    lifecycle: "ADVANCING",
    group: "POPULATION_WORKSHOP_PICKUP_OCCUPANCY_FACT_KINDS",
    exampleKey: "population-p5-pickup-occupancy/pc1",
  },
  // ACT-1B / CIVIC-1A P0: the two sealed civic initial kinds, registered last (after P5 S2's), each under an EXISTING facet of an existing owner
  {
    id: "named_actor_civic_initial_profile_v1",
    owner: "named_actor",
    facet: "actor_profile",
    lifecycle: "SEALED",
    group: "CIVIC_INITIAL_FACT_KINDS",
    exampleKey: "actor/a1/civic-initial-profile/v1",
  },
  {
    id: "gip_civic_initial_competence_v1",
    owner: "gip",
    facet: "gip_institution_identity",
    lifecycle: "SEALED",
    group: "CIVIC_INITIAL_FACT_KINDS",
    exampleKey: "gip/institution/i1/office/o1/civic-competence/v1",
  },
  // FORCE-1a: Population's register of explicit commitments (a new facet of the existing owner) and the formation record of the one new Military owner
  {
    id: "population_commitment",
    owner: "population",
    facet: "population_commitment",
    lifecycle: "ADVANCING",
    group: "FORCE_FACT_KINDS",
    exampleKey: "population/l1/commitments",
  },
  {
    id: "military_formation",
    owner: "military",
    facet: "military_formation",
    lifecycle: "ADVANCING",
    group: "FORCE_FACT_KINDS",
    exampleKey: "military/formation/f1",
  },
  // FORCE-2a: the GM's rulings on deaths in a formation, and the loss register Population's later count reads (a new facet of the Military owner)
  {
    id: "military_force_events",
    owner: "military",
    facet: "military_loss",
    lifecycle: "ADVANCING",
    group: "FORCE_LOSS_FACT_KINDS",
    exampleKey: "military/force-events/l1",
  },
  {
    id: "military_loss_register",
    owner: "military",
    facet: "military_loss",
    lifecycle: "ADVANCING",
    group: "FORCE_LOSS_FACT_KINDS",
    exampleKey: "military/losses/l1",
  },
  // FORCE-2b: the GM's rulings that members were taken (a new facet of the Military owner), and World-State's physical custody of each person
  {
    id: "military_capture_events",
    owner: "military",
    facet: "military_capture",
    lifecycle: "ADVANCING",
    group: "FORCE_CAPTURE_FACT_KINDS",
    exampleKey: "military/capture-events/l1",
  },
  {
    id: "world_person_custody",
    owner: "world_state",
    facet: "world_person_custody",
    lifecycle: "ADVANCING",
    group: "FORCE_CAPTURE_FACT_KINDS",
    exampleKey: "world-state/person-custody/l1/u1",
  },
];

/** The owner → facet registration, written out independently of the kind table above. */
export const EXPECTED_OWNER_FACETS: Readonly<Record<string, readonly string[]>> = {
  world_state: [
    "world_profile",
    "world_locus",
    "world_fallback_physical_entity",
    "world_source_condition",
    "world_scene_closure",
    "world_initial_setup",
    "world_initial_actor_setup",
    "world_opening_provenance",
    "world_site_condition",
    "world_governing_premise",
    "world_workshop_pickup_possession",
    "world_person_custody",
  ],
  pc_existence: [
    "existence_contract",
    "pc_capability_profile",
    "pc_voluntary_commitment",
    "pc_collection_mechanism",
    "pc_intrinsic_clarification",
    "standing_instruction_ledger",
  ],
  role_registry: ["player_character_binding"],
  temporal_kernel: ["temporal_coordination"],
  population: [
    "population_state",
    "population_pc_occupancy",
    "population_workforce_scope",
    "population_workshop_pickup_occupancy",
    "population_commitment",
  ],
  production: ["production_state"],
  economy: ["economy_state"],
  logistics: ["logistics_state"],
  named_actor: ["actor_profile", "actor_existence"],
  epistemic_access: ["epistemic_access"],
  kti: ["kti_development"],
  culture: ["culture_social"],
  gip: ["gip_institution_identity", "gip_workshop_pickup_release"],
  diplomacy: [
    "diplomacy_external_recognition",
    "diplomacy_externalized_claim_dispute",
    "diplomacy_relation_edge",
    "diplomacy_framework",
  ],
  causal_draw_kernel: ["draw_provenance"],
  culture_adjudication_kernel: ["adjudication_provenance"],
  referee_adjudication_kernel: ["referee_provenance"],
  military: ["military_formation", "military_loss", "military_capture"],
};

/**
 * The fact kinds that lawfully carry a superseded governing-rule citation (`FactKind.legacyRule`), in registry order.
 * A fact kind joins this list only through a slice that is explicitly authorized to register a historical citation.
 */
export const EXPECTED_LEGACY_RULE_KIND_IDS: readonly string[] = [
  "pc_capability_basis", // thirty-second-slice citation, superseded (existing-actor world-prior slice)
  "pc_capability", // thirty-second-slice citation, superseded (existing-actor world-prior slice)
  "epistemic_access_event", // tenth-slice citation, superseded (active-PC recipient slice)
  "epistemic_accessible_packet", // tenth-slice citation, superseded (active-PC recipient slice)
  "epistemic_sealed_provenance", // tenth-slice citation, superseded (active-PC recipient slice)
  "gip_office_authority_locus", // thirteenth-slice citation, superseded
  "gip_governance_instrument", // sixteenth-slice citation, superseded (twenty-first slice)
  "diplomacy_relation_edge", // nineteenth-slice citation, superseded (twenty-third slice)
];

/**
 * Source-text count of the `legacyRule` slot in the registry module: the one `FactKind` field declaration plus one
 * slot per entry above.
 */
export const EXPECTED_LEGACY_RULE_SOURCE_SLOTS: number = 1 + EXPECTED_LEGACY_RULE_KIND_IDS.length;

/** Registry module whose source text the legacy-slot count is read from. */
export const REGISTRY_SOURCE = "packages/engine/src/owners/registry.ts";

export interface ExpectedAdapterSurface {
  /** Own prototype methods (constructor excluded), sorted. */
  readonly methods: readonly string[];
  /**
   * Adapters that commit facts only: the production module whose comment-stripped text is read, how many `.commit(`
   * calls it contains and which `async establish…` writers it declares. Absent for read-only or kernel classes.
   */
  readonly source?: {
    readonly file: string;
    readonly commitCalls: number;
    readonly establishWriters: readonly string[];
  };
  /**
   * Admission modules that refuse every post-establishment write: the comment-stripped counts of the create-only
   * guard and of the amendment refusal, one of each per authored kind.
   */
  readonly admission?: {
    readonly file: string;
    readonly createOnlyGuards: number;
    readonly amendmentRefusals: number;
  };
}

/** Every exported `*Adapter` / `*Coordinator` class of the engine and its whole public surface. */
export const EXPECTED_ADAPTER_SURFACES: Readonly<Record<string, ExpectedAdapterSurface>> = {
  // ROADBED R3-T25 first-profile institutional freight: five adapters, one per existing owner. Each commit is a single owner act
  // derived by the same pure function the raw-commit admission re-derives (so no write path is more permissive than the adapter).
  WorldFreightAdapter: {
    methods: [
      "admitGoverningPremise",
      "admitSiteCondition",
      "admitSiteConditionChange",
      "attestOpening",
      "attestation",
      "governingPremiseHead",
      "siteCondition",
    ],
    source: { file: "packages/engine/src/freight/world.ts", commitCalls: 4, establishWriters: [] },
  },
  GipFreightAdapter: {
    methods: [
      "applicability",
      "clause",
      "establishInstrumentClauses",
      "establishOpeningBasis",
      "openingBasis",
      "readinessSeal",
      "sealReadiness",
    ],
    source: {
      file: "packages/engine/src/freight/gip.ts",
      commitCalls: 1,
      establishWriters: [],
    },
  },
  ProductionFreightAdapter: {
    methods: [
      "admitInputLot",
      "admitMaterialSpecification",
      "dedicatedStartInput",
      "inputLot",
      "materialSpecification",
    ],
    source: {
      file: "packages/engine/src/freight/production.ts",
      commitCalls: 1,
      establishWriters: [],
    },
  },
  EconomyFreightAdapter: {
    methods: [
      "adequacyStatus",
      "admitWithdrawal",
      "allocation",
      "close",
      "closeWithdrawnRequest",
      "consumeFirstDispatch",
      "currentRequestRef",
      "currentStatus",
      "destinationAdequacy",
      "freightRequest",
      "holding",
      "originAllocation",
      "receipt",
      "recordDestinationAdequacy",
      "resolveFreightFixation",
      "resolveOriginSelfProvision",
      "slots",
      "useConsumption",
      "withdrawal",
    ],
    source: {
      file: "packages/engine/src/freight/economy.ts",
      commitCalls: 1,
      establishWriters: [],
    },
  },
  LogisticsFreightAdapter: {
    methods: [
      "admitService",
      "admitServiceBasis",
      "dispatchEnrollment",
      "dispatchFirst",
      "releaseUnusedService",
      "serviceBasis",
      "serviceResolution",
      "serviceSlot",
      "unusedRelease",
      "verifyRequest",
    ],
    source: {
      file: "packages/engine/src/freight/logistics.ts",
      commitCalls: 1,
      establishWriters: [],
    },
  },
  /**
   * The infrastructure-only Causal Draw owner path (F-027-CD1): ONE operation (`draw`) and two typed reads by identity.
   * There is no establish-style writer, no precommit/result writer and no re-draw: every record is published through the
   * adapter's single `.commit(` call.
   */
  CausalDrawAdapter: {
    methods: ["draw", "precommit", "result"],
    source: {
      file: "packages/engine/src/causal-draw/adapter.ts",
      commitCalls: 1,
      establishWriters: [],
    },
  },
  /**
   * The infrastructure-only Culture adjudication-record owner path (F-027-CJA1): ONE operation (`adjudicate`) and one typed
   * read by identity. No record writer, amender or Culture-fact writer exists: every record is published through the
   * adapter's single `.commit(` call.
   */
  CultureAdjudicationAdapter: {
    methods: ["adjudicate", "decision"],
    source: {
      file: "packages/engine/src/culture-adjudication/adapter.ts",
      commitCalls: 1,
      establishWriters: [],
    },
  },
  /**
   * The infrastructure-only host-driven AI referee owner path (PR #61, B61-A3; BLUE v5.1 adds the third, physical-placement operation; BLUE v5.2
   * adds the fourth, direct-perception operation): four recorders (`recordI002`, `recordIr`, `recordPhysical`, `recordObservation`) that all publish through the adapter's single `.commit(` call, the pure task/evaluation helpers and one typed read by identity. No
   * model, host or provider is called from it; no world, PC, binding or Culture fact is written by it.
   */
  RefereeAdjudicationAdapter: {
    methods: [
      "decision",
      "evaluateI002",
      "evaluateIr",
      "evaluateObservation",
      "evaluatePhysical",
      "evaluateScene",
      "i002Task",
      "irTask",
      "observationTask",
      "physicalTask",
      "recordI002",
      "recordIr",
      "recordObservation",
      "recordPhysical",
      "recordScene",
      "viewingTask",
    ],
    source: {
      file: "packages/engine/src/referee/adapter.ts",
      commitCalls: 1,
      establishWriters: [],
    },
  },
  DiplomacyAdapter: {
    methods: [
      "diplomaticFramework",
      "establishDiplomaticFramework",
      "establishExternalRecognition",
      "establishExternalizedClaimDispute",
      "establishRelationEdge",
      "externalRecognition",
      "externalizedClaimDispute",
      "relationEdge",
    ],
    source: {
      file: "packages/engine/src/diplomacy/adapter.ts",
      commitCalls: 4,
      establishWriters: [
        "establishDiplomaticFramework",
        "establishExternalRecognition",
        "establishExternalizedClaimDispute",
        "establishRelationEdge",
      ],
    },
    admission: {
      file: "packages/engine/src/diplomacy/admission.ts",
      createOnlyGuards: 4,
      amendmentRefusals: 4,
    },
  },
  /**
   * The Culture & Society owner path (forty-sixth slice): ONE authored publication — the sealed Social Update Context — and two
   * typed reads by identity. The shared meaning/norm is no method: it is the IM-02 Communicative Convention Close stage.
   */
  CultureAdapter: {
    methods: ["sealUpdateContext", "sharedMeaning", "updateContext"],
    source: {
      file: "packages/engine/src/culture/adapter.ts",
      commitCalls: 1,
      establishWriters: [],
    },
  },
  EconomyAdapter: {
    methods: [
      "access",
      "availability",
      "demand",
      "encumbrance",
      "establishHolding",
      "holdEncumbrance",
      "holding",
      "issueDemand",
      "realization",
      "reallocateHoldings",
      "reallocation",
      "releaseEncumbrance",
      "request",
    ],
  },
  EpistemicAccessAdapter: {
    methods: [
      "broadcastExposure",
      "disseminationEvent",
      "engineSealedProvenance",
      "establishBoundedSharedAccess",
      "establishBroadcastExposure",
      "establishObservedAccess",
      "event",
      "packet",
    ],
  },
  GipAdapter: {
    methods: [
      "changeOfficeHolder",
      "completeSunsetEnrollment",
      "establishGovernanceInstrument",
      "establishInstitution",
      "establishOffice",
      "establishScopeBinding",
      "establishSunsetInstrument",
      "governanceInstrument",
      "institutionIdentity",
      "officeAuthorityLocus",
      "scopeBinding",
      "sunsetEnrollment",
    ],
    source: {
      file: "packages/engine/src/gip/adapter.ts",
      commitCalls: 1,
      establishWriters: [
        "establishGovernanceInstrument",
        "establishInstitution",
        "establishOffice",
        "establishScopeBinding",
        "establishSunsetInstrument",
      ],
    },
  },
  KtiAdapter: {
    methods: [
      "developmentObject",
      "establishDevelopmentObject",
      "establishTransferBasis",
      "transferBasis",
      "transferPackage",
    ],
  },
  LogisticsAdapter: {
    methods: [
      "commitCorridorMovement",
      "commitMovement",
      "commitment",
      "currentLocus",
      "delivery",
      "dispatch",
      "transfer",
    ],
  },
  /**
   * CPAA-C1 (v0.3 design ratified; implementation acceptance pending): the confirmed direct-collection publications and typed reads. Every writer publishes through the
   * adapter's private publish helper or Production's own atomic start group; no method accepts a boundary, a result, a verdict, a
   * duration, a source remainder or a Reserve increase.
   */
  PcCollectionAdapter: {
    methods: [
      "adjudicateReach",
      "attestCycle",
      "attestation",
      "cease",
      "cessation",
      "clarification",
      "clarificationScope",
      "clarify",
      "closed",
      "commit",
      "commitment",
      "cycleTask",
      "delegate",
      "delegation",
      "delegationTask",
      "delegations",
      "determineRepresentation",
      "establishMechanism",
      "establishRequest",
      "establishSceneClosure",
      "establishWorkforceScope",
      "extraction",
      "gatheringTerms",
      "hold",
      "lapse",
      "lapseRecord",
      "mechanism",
      "occupancy",
      "occupancyState",
      "reach",
      "reachTask",
      "refreshGatheringCoverage",
      "registerOccupancy",
      "releaseOccupancyDenied",
      "releaseOccupancyLapsed",
      "releaseOccupancyTerminated",
      "representation",
      "request",
      "sceneClosure",
      "sceneClosureIsCurrent",
      "startWork",
      "temporalObject",
      "terminate",
      "termination",
      "work",
      "workforceScope",
      "workforceScopeIsCurrent",
    ],
  },
  NamedActorAdapter: {
    methods: [
      "basis",
      "capability",
      "establishCapabilityBasis",
      "establishRandomizedCapabilityBasis",
    ],
  },
  /**
   * The PC capability profile path of the one I-002 PC owner: two receiving publications — the fresh-PC
   * `receiveCapabilityBasis` and the distinct existing-actor `carryForwardActorCapability` (thirty-second slice), neither of
   * which is an `establish…` writer: the PC owner receives an already-established fact and resolves nothing — the two
   * existing-actor world-prior establishments of a capability still unresolved at handover (`establishExistingActorCapabilityBasis`
   * where the causes suffice, `establishExistingActorRandomizedCapabilityBasis` where a Causal Draw fixes the marker), and two
   * typed reads by identity. All four publications share the one private commit helper. The persisted capability is no
   * method: it is the IM-02 PC Capability Close stage.
   */
  PcCapabilityAdapter: {
    methods: [
      "basis",
      "capability",
      "carryForwardActorCapability",
      "establishExistingActorCapabilityBasis",
      "establishExistingActorRandomizedCapabilityBasis",
      "receiveCapabilityBasis",
    ],
    source: {
      file: "packages/engine/src/pc-capability/adapter.ts",
      commitCalls: 1,
      establishWriters: [
        "establishExistingActorCapabilityBasis",
        "establishExistingActorRandomizedCapabilityBasis",
      ],
    },
  },
  MilitaryFormationAdapter: {
    methods: ["detach", "disband", "muster", "recombine", "recordCapture", "recordLosses"],
  },
  PersonCustodyAdapter: {
    methods: ["end", "hold"],
  },
  PopulationCommitmentAdapter: {
    methods: ["register", "release"],
  },
  PopulationCountAdapter: {
    methods: ["register"],
  },
  PopulationAdapter: {
    methods: ["close", "cohort", "cohortView", "establishLedger", "instantiateCohort", "ledger"],
  },
  SourceDrawdownAdapter: {
    methods: [
      "account",
      "basis",
      "delivery",
      "establishBasis",
      "extraction",
      "phase",
      "reserve",
      "sourceCondition",
      "sourceDelta",
      "startExtraction",
      "temporalObject",
    ],
  },
  ProductionAdapter: {
    methods: [
      "acceptedEntity",
      "availability",
      "claim",
      "completion",
      "establishReserve",
      "operation",
      "reserve",
      "startOperation",
    ],
  },
  TemporalCoordinator: {
    methods: [
      "advance",
      "boundaryIndex",
      "continueRemainder",
      "establishCanonicalTime",
      "establishCanonicalTimeWithOrigin",
      "object",
      "registerObject",
      "retireLapsedObject",
      "retireTerminatedObject",
      "state",
      "transaction",
    ],
  },
};

/**
 * Diplomacy-family keys that belong to NO registered key space: unregistered siblings and malformed paths beneath or
 * beside every registered Diplomacy key space. Each must match no fact kind's key pattern (checked centrally) and
 * each must be refused with KEY_NOT_ADMITTED by a campaign store (probed by the owner integration suites).
 *
 * When a slice legitimately registers a sibling kind, the keys that kind makes lawful move out of this list and into
 * `EXPECTED_FACT_KINDS` above. The integration suites that probe these keys do not change.
 */
export const UNREGISTERED_DIPLOMACY_KEY_PROBES: readonly string[] = [
  "diplomacy/recognition",
  "diplomacy/recognition/r1/x",
  "diplomacy/recognition/r1/reciprocal",
  "diplomacy/recognition/r1/r2",
  "diplomacy/dispute",
  "diplomacy/dispute/d1/x",
  "diplomacy/dispute/d1/position",
  "diplomacy/dispute/d1/d2",
  "diplomacy/claim/c1",
  "diplomacy/claim/d1",
  "diplomacy/relation",
  "diplomacy/relation/r1/x",
  "diplomacy/relation/d1/x",
  "diplomacy/relation/r1/channels",
  "diplomacy/relation/r1/recognitions",
  "diplomacy/relation/r1/claim-disputes",
  "diplomacy/relation/r1/instruments",
  "diplomacy/relation/r1/frameworks",
  "diplomacy/relation-index/r1",
  "diplomacy/edge/r1",
  "diplomacy/framework",
  "diplomacy/framework/f1/x",
  "diplomacy/framework/f1/members",
  "diplomacy/framework/f1/member/m1",
  "diplomacy/framework/f1/charter",
  "diplomacy/framework/f1/commitments",
  "diplomacy/framework-index/f1",
  "diplomacy/frameworks/f1",
  "diplomacy/channel/c1",
  "diplomacy/negotiation/n1",
  "diplomacy/instrument/i1",
  "diplomacy/instrument/i1/clause/c1",
  "diplomacy/binding/b1",
  "diplomacy/compliance/c1",
  "diplomacy/receipt/r1",
  "diplomacy/vote/v1",
];

/**
 * Accessors over the data above, for suites whose own claim is about an inventory ("exactly these kinds"): they
 * compare production to THIS oracle, never to a literal repeated in the suite. They import nothing.
 */
export const expectedKindIds = (by: { group?: string; owner?: string }): string[] =>
  EXPECTED_FACT_KINDS.filter(
    (k) =>
      (by.group === undefined || k.group === by.group) &&
      (by.owner === undefined || k.owner === by.owner),
  ).map((k) => k.id);

export const expectedOwnerFacetSet = (owner: string): Set<string> =>
  new Set(EXPECTED_OWNER_FACETS[owner] ?? []);

/**
 * Identifiers that belong to a LAWFUL registered Diplomacy sibling. Slices that must prove they did not construct a
 * forbidden neighbour (relation, framework, …) in their own modules and contract strip these tokens first, so the
 * sibling's own vocabulary is not mistaken for a forbidden construct. A newly registered sibling is acknowledged here,
 * once, instead of in every earlier Diplomacy suite's own copy of this list.
 */
export const LAWFUL_SIBLING_IDENTIFIERS: Readonly<Record<string, readonly string[]>> = {
  diplomacy_relation_edge: [
    "RelationEdgeSchema",
    "RelationEdge",
    "TypedRelationEdge",
    "readRelationEdge",
    "relationEdge",
    "establishRelationEdge",
    "checkRelationEdge",
    "verifyRelationEdge",
    "diplomacyRelationKey",
    "DIPLOMACY_RELATION_EDGE_RULE",
    "relation_id",
    "relationId",
    "relation",
    "diplomacy_relation_edge",
  ],
  diplomacy_framework: [
    "DiplomaticFrameworkSchema",
    "DiplomaticFramework",
    "TypedDiplomaticFramework",
    "readDiplomaticFramework",
    "diplomaticFramework",
    "establishDiplomaticFramework",
    "checkFramework",
    "verifyFramework",
    "diplomacyFrameworkKey",
    "DIPLOMACY_FRAMEWORK_RULE",
    "framework_id",
    "frameworkId",
    "framework",
    "diplomacy_framework",
  ],
};

/** Removes every lawful-sibling identifier (whole-word) from an identifier-only source text. */
export const stripLawfulSiblingIdentifiers = (text: string): string =>
  text.replace(
    new RegExp(`\\b(${Object.values(LAWFUL_SIBLING_IDENTIFIERS).flat().join("|")})\\b`, "g"),
    "",
  );

export const expectedAdapterMethods = (className: string): string[] => {
  const s = EXPECTED_ADAPTER_SURFACES[className];
  if (!s) throw new Error(`no expected adapter surface for ${className}`);
  return [...s.methods];
};
