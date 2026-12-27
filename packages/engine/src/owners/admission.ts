import {
  enrollFixtureRelayAdmission,
  relayReceiptCheckpointSegment,
  type RelayReceiptView,
} from "../initial-setup/relay-receipt.ts";
import { SET_1_RELAY_HISTORY_SEGMENT } from "../initial-setup/rules.ts";
import {
  ACT_1A1_ARRIVED_LOOK_LOCK_CHECKPOINT_SEGMENT,
  ACT_1A1_CIVIC_P0_LOCK_CHECKPOINT_SEGMENT,
  ACT_1A1_CLOSED_LOCK_CHECKPOINT_SEGMENT,
  isAct1A1AdmissionSpecLock,
} from "../pc-collection/rules.ts";
import { HEALTH_GUARD_CHECKPOINT_SEGMENT } from "../temporal/health-guard.ts";
import { PICKUP_POSSESSION_CHECKPOINT_SEGMENT } from "./pickup-possession.ts";
import { PICKUP_OCCUPANCY_CHECKPOINT_SEGMENT } from "./pickup-occupancy.ts";
import { militaryGroupCheck } from "../military/admission.ts";
import { militaryCaptureCheck } from "../military/capture.ts";
import { militaryLossCheck } from "../military/loss.ts";
import { personCustodyGroupCheck } from "../world/person-custody.ts";
import {
  claimedPersonViolation,
  populationCommitmentGroupCheck,
  populationCountCheck,
} from "../population/commitment.ts";
import {
  P5_FIXTURE_CAMPAIGN_PREFIX,
  p5AdoptedBindingFor,
  p5PerimeterViolation,
  issueP5Q13Verifier,
  withP5Q13Verifier,
  type P5Q13Binding,
} from "../commit/p5-perimeter.ts";
import { p5Q13CheckpointSegment, p5Q13HistorySegment } from "./p5-q13-admission.ts";
import { PICKUP_RELEASE_CHECKPOINT_SEGMENT } from "./pickup-release.ts";
import {
  B3_ECONOMY_FORWARD_HISTORY_SEGMENT,
  IF6B_POLICY,
  installIf6b,
} from "../temporal/if6b-stage.ts";
import { workshopLaneXAdmission, type WorkshopLaneXFixture } from "./workshop/lane-x.ts";
import { resolveWorkshopKey, withWorkshopRegistry } from "./workshop/registry.ts";
import type { WorkshopNoticeSource } from "./workshop/notice-publication.ts";
import {
  workshopBearing,
  workshopGroupCheck,
  workshopTemporalHistoryCheck,
} from "./workshop/admission.ts";
import {
  WORKSHOP_RESOLVER_VERIFIER_SEGMENT,
  workshopCandidates,
  workshopCurrentGeneration,
  workshopEconomyForwardGeneration,
  type WorkshopGeneration,
  type WorkshopGenerationCandidate,
  type WorkshopIdentityInputs,
} from "./workshop/generation.ts";
import { bindWorkshopLineage } from "./workshop/lineage.ts";
import { workshopFixtureIdentity, type WorkshopFixtureIdentity } from "./workshop/source.ts";
import {
  FACET_WORLD_INITIAL_SETUP,
  INITIAL_SETUP_FACT_KIND_IDS,
  EXISTING_ACTOR_HANDOVER,
  ExistenceContractSchema,
  ExistingActorCouplingSchema,
  FACET_PC_CAPABILITY_PROFILE,
  FACET_PC_COLLECTION_MECHANISM,
  FACET_PC_INTRINSIC_CLARIFICATION,
  FACET_PC_VOLUNTARY_COMMITMENT,
  FACET_PC_STANDING_INSTRUCTION_LEDGER,
  FACET_MILITARY_CAPTURE,
  FACET_MILITARY_LOSS,
  FACET_WORLD_PERSON_CUSTODY,
  FACET_POPULATION_COMMITMENT,
  FACET_POPULATION_PC_OCCUPANCY,
  FACET_POPULATION_WORKFORCE_SCOPE,
  FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY,
  FACET_WORLD_SCENE_CLOSURE,
  pcCollectionRequestId,
  FACET_WORLD_FALLBACK_ENTITY,
  FACET_WORLD_LOCUS,
  FACET_WORLD_SOURCE_CONDITION,
  OWNER_CAUSAL_DRAW_KERNEL,
  OWNER_DIPLOMACY,
  OWNER_ECONOMY,
  OWNER_EPISTEMIC_ACCESS,
  OWNER_GIP,
  OWNER_CULTURE,
  OWNER_CULTURE_ADJUDICATION_KERNEL,
  OWNER_REFEREE_KERNEL,
  REFEREE_OP_INITIAL_DELEGATION,
  OWNER_KTI,
  OWNER_LOGISTICS,
  OWNER_MILITARY,
  OWNER_NAMED_ACTOR,
  OWNER_PC_EXISTENCE,
  OWNER_POPULATION,
  OWNER_PRODUCTION,
  OWNER_WORLD_STATE,
  OWNER_TEMPORAL_KERNEL,
  PlayerCharacterBindingSchema,
  WorldCorridorSchema,
  WorldCorridorIntervalSchema,
  worldCorridorIntervalKey,
  TEMPORAL_ORIGIN_KEY,
  worldSetupClosureKey,
  WorldLocusSchema,
  type CommitReceipt,
  PcIntrinsicAmendmentSchema,
  TemporalObjectSchema,
  REFEREE_OP_PC_COLLECTION_EXECUTION,
  PLAYER_CHARACTER_BINDING_KEY,
  pcExistenceContractKey,
  actorSetupPlacementKey,
  worldActorCouplingKey,
  worldLocusKey,
  worldPcLocusCustodyKey,
  worldProfileKey,
  type CommitGroup,
  type ExistenceContract,
  type OwnerFact,
  type PlayerCharacterBinding,
  TEMPORAL_CUSTODY_POLICY,
} from "@immortalis/contracts";
import {
  admissionCommittedGroup,
  type AdmissionHistory,
  type CampaignState,
  type WriteAdmission,
} from "../commit/campaign-core.ts";
import {
  checkCollectionObservation,
  isCollectionObservationGroup,
} from "../pc-collection/execution-observation.ts";
import { developmentGroupViolation, isDevelopmentGroup } from "../pc-collection/development.ts";
import { nativeInitialCloseViolation } from "../pc-collection/native-initial-close.ts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import { classifyGoverningRule } from "./governing-rule.ts";
import { namedActorGroupCheck } from "../actor/admission.ts";
import {
  civicCheckpointSegment,
  enrollFixtureCivicAdmission,
  type CivicSourceView,
} from "../initial-setup/civic-source.ts";
import { civicStructuralViolation } from "../initial-setup/civic-verify.ts";
import { CIVIC_P0_HISTORY_SEGMENT } from "../initial-setup/civic-rules.ts";
import { existingActorSourceViolation } from "../actor/derive.ts";
import { causalDrawGroupCheck } from "../causal-draw/admission.ts";
import {
  PRODUCTION_INITIAL_SETUP_POLICY,
  frozenBasisViolation,
  initialSetupGroupCheck,
  scopeDecisionGroupCheck,
  type InitialSetupPolicy,
} from "../initial-setup/admission.ts";
import { classifyFact } from "../initial-setup/genesis.ts";
import {
  adverseCompletionErasureViolation,
  initialCompletionProjectionCheck,
} from "../initial-setup/projection.ts";
import {
  CAL_TIME_T1_HISTORY_POLICY_SEGMENT,
  INITIAL_COMPLETION_SCENE_CLOSURE_RULE,
  INITIAL_COMPLETION_WORKFORCE_SCOPE_RULE,
  MS_V3_CLOCK_ORIGIN_HISTORY_POLICY_SEGMENT,
} from "../initial-setup/rules.ts";
import { diplomacyGroupCheck } from "../diplomacy/admission.ts";
import { deadCarrierCheck, economyGroupCheck } from "../economy/admission.ts";
import { epistemicGroupCheck } from "../epistemic/admission.ts";
import { setupSlotViolation } from "../epistemic/setup-recognition.ts";
import { gipGroupCheck, officeReplayViolation } from "../gip/admission.ts";
import { cultureGroupCheck } from "../culture/admission.ts";
import { cultureAdjudicationGroupCheck } from "../culture-adjudication/admission.ts";
import { refereeGroupCheck, refereeQualificationViolation } from "../referee/admission.ts";
import { ktiGroupCheck } from "../kti/admission.ts";
import { logisticsGroupCheck } from "../logistics/admission.ts";
import {
  pcCapabilityGroupCheck,
  qualifiedTimberBasisHistoricalCheck,
} from "../pc-capability/admission.ts";
import {
  pcCollectionGroupCheck,
  sceneClosureGroupCheck,
  workforceScopeGroupCheck,
  occupancyOfClaimedPersonCheck,
  pcOccupancyGroupCheck,
  pcReachGroupCheck,
} from "../pc-collection/admission.ts";
import {
  pcMovementGroupCheck,
  stationaryPcOfOpening,
  writesFreshMovementCommitment,
} from "../pc-movement/derive.ts";
import {
  bindingLedgerCheck,
  pcLedgerGroupCheck,
  pcLedgerHistoricalCheck,
} from "./pc-standing-ledger-admission.ts";
import { PC_LEDGER_HISTORY_POLICY_SUFFIX } from "./pc-standing-ledger.ts";
import { populationGroupCheck, populationHistoricalCheck } from "../population/admission.ts";
import { productionGroupCheck, withStageEvidence } from "../production/admission.ts";
import { isDrawdownProductionKey, sourceDrawdownGroupCheck } from "../source-drawdown/admission.ts";
import { temporalGroupCheck } from "../temporal/admission.ts";
import {
  GM_WAIT_W2_HISTORY_POLICY_SEGMENT,
  gmWaitCustodyCheck,
  gmWaitFenceOf,
  gmWaitFenceViolation,
  gmWaitIsCustodyGroup,
  type GmWaitCustodyPolicy,
} from "../gm-wait-custody.ts";
import {
  bootstrapInitialTimePrecondition,
  clockOriginGenesisViolation,
} from "../temporal/bootstrap.ts";
import { existingActorCouplingViolation } from "../world/actor-coupling.ts";
import {
  PRESENCE_EXCLUSION,
  presenceBearing,
  worldActorPresenceHistoricalCheck,
} from "../world/actor-presence.ts";
import {
  acousticProfileLocusViolation,
  auditoryPremisesHistoricalCheck,
  worldAcousticEmissionGroupCheck,
} from "../world/auditory-premises.ts";
import { worldCorridorViolation } from "../world/corridor.ts";
import {
  corridorIntervalPairViolation,
  isCorridorIntervalGroup,
} from "../world/corridor-interval.ts";
import { worldEntityGroupCheck } from "../world/fallback-custody.ts";
import { worldSourceGroupCheck } from "../world/source-condition.ts";
import {
  CANONICAL_OWNER_REGISTRY,
  PC_LEDGER_BINDING_RULE,
  EPISTEMIC_ACCESS_OBSERVATION_RULE,
  LOGISTICS_B1_RULE,
  PC_MOVEMENT_ORIGINAL_RULE,
  REFEREE_OBSERVATION_RULE,
  REFEREE_SCENE_RULE,
  WORLD_CORRIDOR_INTERVAL_RULE,
  WORLD_PC_CURRENT_VIEWING_RULE,
  WORLD_PC_ARRIVED_VIEWING_RULE,
  factKind,
  resolveKey,
  type FactKind,
  type FREIGHT_FACT_KIND_IDS,
} from "./registry.ts";
import {
  CURRENT_OBSERVATION_UNAVAILABLE_MESSAGE,
  currentObservationRefused,
} from "../pc-movement/current-observation.ts";
import { FREIGHT_HISTORY_POLICY_SUFFIX, freightIdentityMismatch } from "../freight/common.ts";
import { freightGroupCheck } from "../freight/route.ts";
import { isRejection, reject, requirePrerequisite, type Rejection } from "./rejection.ts";

function checkLocus(group: CommitGroup, state: CampaignState, key: string, value: unknown) {
  const locus = WorldLocusSchema.parse(value);
  const worldKey = worldProfileKey(locus.world.entity_id);
  if (
    locus.world.fact_key !== worldKey ||
    key !== worldLocusKey(locus.world.entity_id, locus.locus_id)
  ) {
    return reject("REFERENCE_INVALID", "locus world reference does not match its key identity", {
      key,
    });
  }
  const world = requirePrerequisite(group, state, worldKey, "the world profile");
  if (isRejection(world)) return world;
  // S1-P1 W2a: a typed acoustic profile is a pre-seal source authored only with the original locus commit
  if (locus.acoustic_profile_v1 !== undefined) {
    const violation = acousticProfileLocusViolation(key, locus, state.facts);
    if (violation) return reject("REFERENCE_INVALID", violation, { key });
  }
  return null;
}

function checkCorridor(group: CommitGroup, state: CampaignState, key: string, value: unknown) {
  const c = WorldCorridorSchema.parse(value);
  // the world and both endpoints are read at their current versions and depended on, never created here, in dependency order
  for (const [pin, what] of [
    [c.world.fact_key, "the world profile"],
    [c.from.fact_key, "the corridor's origin locus"],
    [c.to.fact_key, "the corridor's destination locus"],
  ] as const) {
    const required = requirePrerequisite(group, state, pin, what);
    if (isRejection(required)) return required;
  }
  const violation = worldCorridorViolation(key, value, state.facts);
  return violation ? reject("REFERENCE_INVALID", violation, { key }) : null;
}

/** ACT-2 M1: an authored interval reads and depends on the world and both endpoint loci (never creating them). Its topology fact is in the SAME group. */
function checkCorridorInterval(
  group: CommitGroup,
  state: CampaignState,
  key: string,
  value: unknown,
) {
  const i = WorldCorridorIntervalSchema.parse(value);
  for (const [pin, what] of [
    [i.world.fact_key, "the world profile"],
    [i.from.fact_key, "the corridor's origin locus"],
    [i.to.fact_key, "the corridor's destination locus"],
  ] as const) {
    const required = requirePrerequisite(group, state, pin, what);
    if (isRejection(required)) return required;
  }
  return key === worldCorridorIntervalKey(i.world.entity_id, i.from.entity_id, i.to.entity_id)
    ? null
    : reject("REFERENCE_INVALID", "the authored interval is at the key of its own directed pair", {
        key,
      });
}

/**
 * ACT-2 M1 (S1 v3 §3): the owner's judgement of the ONE atomic act that gives a directed corridor its authored travel interval. The
 * pair statement itself (shape, window, unit, author consistency) is `corridorIntervalPairViolation`, shared with load verification;
 * here the group must also read and depend on the exact setup closure and committed clock origin it was judged against. A group that
 * neither writes the interval kind nor cites the pair rule returns null and is untouched.
 */
export function corridorIntervalGroupCheck(
  group: CommitGroup,
  state: CampaignState,
): Rejection | null {
  if (!isCorridorIntervalGroup(group)) return null;
  const violation = corridorIntervalPairViolation(group, state.facts);
  if (violation) return reject(violation.code, violation.message, violation.details);
  const topology = WorldCorridorSchema.parse(
    group.writes.find((w) => resolveKey(w.key)?.kind.id === "world_corridor")!.value,
  );
  for (const [key, what] of [
    [worldSetupClosureKey(topology.world.entity_id), "the strict setup closure"],
    [TEMPORAL_ORIGIN_KEY, "the committed clock origin"],
  ] as const) {
    const required = requirePrerequisite(group, state, key, what);
    if (isRejection(required)) return required;
  }
  return null;
}

/**
 * Verifies, from committed facts alone, that a binding's retained coupling basis is sufficient to
 * authorize the represented first activation (IR §6 Step 3 / §5, RC-13). Used by admission when the
 * binding is written and again by verifyCanonicalIntegrity on every load, so the two cannot drift.
 * The schema has already limited the basis to the one supported case (native/already-there,
 * explicit player-authored, role.player commitment); this checks it against the facts it cites:
 *
 *  - the PC contract it was established against is a released Existence Contract (the Character
 *    Mirror was accepted before binding), and
 *  - every pinned version is the version of the committed PC contract, world profile and locus — the
 *    basis was established against these facts, not merely alongside them.
 *
 * Returns a message, or null when sufficient.
 */
export function couplingBasisViolation(
  binding: PlayerCharacterBinding,
  facts: { readonly pc: OwnerFact; readonly world: OwnerFact; readonly locus: OwnerFact },
): string | null {
  if (binding.transition.type === EXISTING_ACTOR_HANDOVER) {
    return "the binding is not a first ACTIVATION: the Existing-Actor → PC handover is judged by its own rule";
  }
  if (!ExistenceContractSchema.safeParse(facts.pc.value).success) {
    return "the PC existence contract is not a released Existence Contract";
  }
  const existingActor = existingActorBindingViolation(facts.pc.value);
  if (existingActor) return existingActor;
  const pins = binding.transition.basis.pinned_versions;
  if (
    pins.pc !== facts.pc.version ||
    pins.world !== facts.world.version ||
    pins.locus !== facts.locus.version
  ) {
    return "the coupling basis was not established against the committed PC, world and locus versions";
  }
  return null;
}

/**
 * The ordinary activation path is the FIRST `ACTIVATION` of a freshly generated PC on its explicit, player-authored, native
 * coupling basis. An Existence Contract that compiles an already-existing non-PC actor is a different classification whose
 * control cutover is the distinct Existing-Actor → PC Role Registry handover (PC-Control Handover Contract v1, "Single Commit
 * Point"; see `existingActorHandoverViolation`): this path refuses it rather than reuse a first-activation basis that would
 * present the actor's established state as player-authored. Returns a message for such a contract, or null.
 */
export function existingActorBindingViolation(contractValue: unknown): string | null {
  const contract = ExistenceContractSchema.safeParse(contractValue);
  if (!contract.success || contract.data.existing_actor_compilation === undefined) return null;
  return "the Existence Contract compiles an already-existing actor: ordinary first ACTIVATION is not the Existing-Actor → PC handover, which is its own EXISTING_ACTOR_HANDOVER transition, so the actor's prior owner remains the writable owner";
}

/**
 * The single statement of what an existing-actor compilation must be, given committed facts (PC-Control Handover Contract
 * v1 "Existing Actor → PC" 1, 3, 4 and "Existing-Actor Confirmation Surface"; I-002 §2 and §7). Used by admission when the
 * contract is written and again by verifyCanonicalIntegrity on every load, so the two cannot drift. It judges identity and
 * provenance only, never the sufficiency of the compilation:
 *
 *  - every pinned source is the identified actor's OWN committed state: a Named-Actor owner fact of an accepted source kind
 *    whose key identity is this contract's `pc_id`, owned by the owner the pin names, at exactly the version pinned. So a
 *    fresh Player Character, which has no such state, cannot state the classification, and a pin to another actor's state,
 *    to the PC owner's own state or to any other owner's state fails closed;
 *  - the compilation is no blank-slate player-authorship pass (Existing Actor → PC step 4: "Do not open a fresh
 *    biography-authorship pass for already-established world history"; Confirmation Surface: undisplayed compiled detail
 *    is SAFELY-INHERITED / compiler-owned inference, not player-authored): every claim is SAFELY-INHERITED and there are
 *    no player overrides.
 *
 * Returns a message, or null when the compilation holds (or the contract is no compilation).
 */
export function existingActorCompilationViolation(
  contract: ExistenceContract,
  facts: Pick<ReadonlyMap<string, OwnerFact>, "get">,
): string | null {
  const compilation = contract.existing_actor_compilation;
  if (compilation === undefined) return null;
  const claims = [
    contract.identity_agency,
    ...(contract.contact.kind === "CONTACT_ANCHOR"
      ? contract.contact.surfaces
      : [contract.contact.statement]),
    contract.embodiment_topology,
    contract.continuity_rule,
    ...contract.baseline_exception.safely_inherited,
    ...contract.baseline_exception.player_overrides,
    ...contract.entry_envelope.items,
  ];
  if (
    contract.baseline_exception.player_overrides.length > 0 ||
    claims.some((c) => c.provenance !== "SAFELY-INHERITED")
  ) {
    return "an existing-actor compilation is no player-authorship pass over already-established state: every claim is SAFELY-INHERITED and there are no player overrides";
  }
  return existingActorSourceViolation(contract.pc_id, compilation.source_state, facts);
}

/** The exact references an Existing-Actor → PC handover must carry (RC-13 `intrinsic_authority_migration`), in order. */
export function expectedHandoverMigration(
  coupling: OwnerFact,
  contract: ExistenceContract,
): readonly { owner: string; fact_key: string; version: number }[] {
  return [
    { owner: coupling.owner, fact_key: coupling.key, version: coupling.version },
    ...(contract.existing_actor_compilation?.source_state.map((s) => ({ ...s })) ?? []),
  ];
}

/**
 * The single statement of what the Existing-Actor → PC Role Registry handover must be, given the committed facts as they
 * stood BEFORE the binding commit (PC-Control Handover Contract v1 "Single Commit Point", "Existing Actor → PC" 1–5; IR §5
 * item 3 and §6 Step 6; RC-13 migration data; WG "existing-actor → PC" clause). Used by admission when the binding is
 * written and again by load verification, so the two cannot drift. It judges identity, ownership and provenance only:
 *
 *  - the PC's contract is a released I-002 Existence Contract carrying the explicit `EXISTING_ACTOR_COMPILATION`
 *    classification for this same identity, and the compilation still holds against committed state (so a fresh PC, a
 *    missing or malformed compilation, or one whose pinned actor state is stale or foreign, cannot be handed over);
 *  - the same actor's already-committed World-State coupling exists and is the authoritative world/locus basis: it still
 *    holds as an existing non-PC actor's coupling (`existingActorCouplingViolation`, the one statement the coupling
 *    uses) and the binding's world and locus are EXACTLY the coupling's. No placement is created, inferred or accepted
 *    from the caller, so there is no rival placement;
 *  - the basis pins the exact committed versions of the contract, world, locus and coupling it consumed;
 *  - the migration data is exactly the references to the established state consumed — the coupling and the compilation's
 *    pinned actor state — each at its exact committed version; nothing is copied and nothing is invented.
 *
 * It never writes, ends or copies anything: the actor's prior facts stay where and as committed (provenance/history), and
 * no capability moves. Returns a message, or null when the handover holds (or the binding is no handover).
 */
export function existingActorHandoverViolation(
  binding: PlayerCharacterBinding,
  facts: Pick<ReadonlyMap<string, OwnerFact>, "get" | "has">,
): string | null {
  const t = binding.transition;
  if (t.type !== EXISTING_ACTOR_HANDOVER) return null;
  const actorId = binding.active_pc.entity_id;
  const pcFact = facts.get(pcExistenceContractKey(actorId));
  const contract = pcFact ? ExistenceContractSchema.safeParse(pcFact.value) : undefined;
  if (!pcFact || !contract?.success) {
    return "the PC existence contract is not a released Existence Contract";
  }
  if (contract.data.existing_actor_compilation === undefined) {
    return "the Existence Contract is no existing-actor compilation: a freshly generated PC's control begins with ordinary ACTIVATION, never the handover";
  }
  const compilation = existingActorCompilationViolation(contract.data, facts);
  if (compilation) return compilation;

  const couplingKey = worldActorCouplingKey(actorId);
  const couplingFact = facts.get(couplingKey);
  const coupling = couplingFact
    ? ExistingActorCouplingSchema.safeParse(couplingFact.value)
    : undefined;
  if (!couplingFact || !coupling?.success) {
    return "the actor's authoritative World-State coupling is not committed: the handover consumes it and never creates or infers a placement";
  }
  const held = existingActorCouplingViolation(couplingKey, coupling.data, facts);
  if (held) return `the actor's committed coupling does not hold: ${held}`;
  if (
    !canonicalEqual(binding.coupling.world, coupling.data.coupling.world) ||
    !canonicalEqual(binding.coupling.locus, coupling.data.coupling.locus)
  ) {
    return "the handover's actor, world and locus are exactly the committed coupling's: a rival placement is not accepted";
  }
  const world = facts.get(binding.coupling.world.fact_key);
  const locus = facts.get(binding.coupling.locus.fact_key);
  if (!world || !locus) return "the coupled world and locus are committed";
  const pins = t.basis.pinned_versions;
  if (
    pins.pc !== pcFact.version ||
    pins.world !== world.version ||
    pins.locus !== locus.version ||
    pins.coupling !== couplingFact.version
  ) {
    return "the handover was not established against the committed contract, world, locus and coupling versions";
  }
  if (
    !canonicalEqual(
      binding.intrinsic_authority_migration,
      expectedHandoverMigration(couplingFact, contract.data),
    )
  ) {
    return "the handover's migration data is exactly the exact references to the coupling and the compilation's pinned actor state it consumed";
  }
  return null;
}

/**
 * An identity already coupled to a world locus as an existing non-PC actor (the Existing-Actor World-State Coupling Anchor)
 * is under lawful non-PC ownership, so it cannot be re-authored as a FRESH Player Character: that would be a blank-slate
 * authorship pass over already-established state and, with a first ACTIVATION, a second authoritative current locus for the
 * same identity. Only the explicit existing-actor compilation (the Handover Contract's compile step) may name it. Returns a
 * message when `contract` is a fresh contract for an identity that is already coupled, else null.
 */
export function coupledActorFreshContractViolation(
  contract: ExistenceContract,
  facts: Pick<ReadonlyMap<string, OwnerFact>, "has">,
): string | null {
  if (contract.existing_actor_compilation !== undefined) return null;
  if (presenceBearing(contract.pc_id, facts) || facts.has(actorSetupPlacementKey(contract.pc_id)))
    return `a fresh Player Character cannot re-author an identity that holds a setup placement or physical presence: ${PRESENCE_EXCLUSION}`;
  return facts.has(worldActorCouplingKey(contract.pc_id))
    ? "the identity is already coupled to a world locus as an existing non-PC actor: a fresh Player Character cannot re-author it, and only the existing-actor compilation may name it"
    : null;
}

function checkExistenceContract(group: CommitGroup, state: CampaignState, value: unknown) {
  const contract = ExistenceContractSchema.parse(value);
  if (state.facts.has(namedActorExistenceBasisKey(contract.pc_id)))
    return reject(
      "REFERENCE_INVALID",
      "an MS existence-bearing identity cannot be appropriated as a PC",
    );
  // a release that cites a referee decision must be the one that decision qualifies (a release citing none is simply not attested)
  const qualification = refereeQualificationViolation(group, (k) => state.facts.get(k), "RELEASE", {
    contract,
  });
  if (qualification)
    return reject(qualification.code, qualification.message, {
      key: pcExistenceContractKey(contract.pc_id),
    });
  const coupled = coupledActorFreshContractViolation(contract, state.facts);
  if (coupled)
    return reject("REFERENCE_INVALID", coupled, { key: pcExistenceContractKey(contract.pc_id) });
  if (contract.existing_actor_compilation === undefined) return null;
  // the sources are foreign facts: read at their current version and depended on, never copied
  for (const pin of contract.existing_actor_compilation.source_state) {
    const source = requirePrerequisite(group, state, pin.fact_key, "the existing actor's state");
    if (isRejection(source)) return source;
  }
  const violation = existingActorCompilationViolation(contract, state.facts);
  return violation
    ? reject("REFERENCE_INVALID", violation, { key: pcExistenceContractKey(contract.pc_id) })
    : null;
}

function checkBinding(group: CommitGroup, state: CampaignState, value: unknown) {
  const base = checkBindingBase(group, state, value);
  if (base) return base;
  // S-4c: every binding path judged above is lawful as before; a NEW binding must additionally carry the S-4 citation and consume
  // the same PC's qualified, strictly older ledger head. An authentic old binding is judged by `verifyHistorical`, never here.
  if (!canonicalEqual(group.rule, PC_LEDGER_BINDING_RULE)) {
    return reject(
      "REFERENCE_INVALID",
      "a new binding must cite the S-4 governing rule: a fresh write that carries the original binding citation is not admitted, because it would bind a PC with no qualified Standing Instruction ledger head",
      { key: PLAYER_CHARACTER_BINDING_KEY },
    );
  }
  return bindingLedgerCheck(group, state, PlayerCharacterBindingSchema.parse(value));
}

function checkBindingBase(group: CommitGroup, state: CampaignState, value: unknown) {
  const b = PlayerCharacterBindingSchema.parse(value);
  if (state.facts.has(namedActorExistenceBasisKey(b.active_pc.entity_id)))
    return reject(
      "REFERENCE_INVALID",
      "an MS existence-bearing identity has no adopted PC handover",
    );
  // a presence-bearing non-PC actor is refused in BOTH branches before the binding commits, so no PC-custody write can follow
  if (presenceBearing(b.active_pc.entity_id, state.facts)) {
    return reject("REFERENCE_INVALID", PRESENCE_EXCLUSION, { key: PLAYER_CHARACTER_BINDING_KEY });
  }
  // a first ACTIVATION that cites a referee decision must be the one that decision qualifies
  const qualification = refereeQualificationViolation(group, (k) => state.facts.get(k), "BIND", {
    binding: b,
  });
  if (qualification)
    return reject(qualification.code, qualification.message, { key: PLAYER_CHARACTER_BINDING_KEY });
  const pcKey = pcExistenceContractKey(b.active_pc.entity_id);
  const worldKey = worldProfileKey(b.coupling.world.entity_id);
  const locusKey = worldLocusKey(b.coupling.world.entity_id, b.coupling.locus.entity_id);
  if (
    b.active_pc.fact_key !== pcKey ||
    b.coupling.world.fact_key !== worldKey ||
    b.coupling.locus.fact_key !== locusKey
  ) {
    return reject("REFERENCE_INVALID", "binding references do not match their key identities");
  }
  // Prerequisites are checked in dependency order: PC and world before the locus that hangs off it.
  const pc = requirePrerequisite(group, state, pcKey, "the released PC existence contract");
  if (isRejection(pc)) return pc;
  const handover = b.transition.type === EXISTING_ACTOR_HANDOVER;
  if (!handover) {
    const existingActor = existingActorBindingViolation(pc.fact.value);
    if (existingActor) return reject("REFERENCE_INVALID", existingActor, { key: pcKey });
  }
  const world = requirePrerequisite(group, state, worldKey, "the world profile");
  if (isRejection(world)) return world;
  const locus = requirePrerequisite(group, state, locusKey, "the world locus");
  if (isRejection(locus)) return locus;
  // The locus must be a locus of the bound world (its own committed reference, not the caller's word).
  const committed = WorldLocusSchema.safeParse(locus.fact.value);
  if (!committed.success || !canonicalEqual(committed.data.world, b.coupling.world)) {
    return reject("REFERENCE_INVALID", "the locus does not belong to the world being coupled", {
      key: locusKey,
    });
  }
  if (handover) {
    // The handover consumes already-established foreign state: the actor's committed coupling and the state migrated by
    // reference. Each is read at its current version and depended on (never copied, never created here); the group
    // writes only the binding, which is the one commit point (Single Commit Point).
    const couplingKey = worldActorCouplingKey(b.active_pc.entity_id);
    const coupling = requirePrerequisite(
      group,
      state,
      couplingKey,
      "the actor's committed World-State coupling",
    );
    if (isRejection(coupling)) return coupling;
    for (const ref of b.intrinsic_authority_migration) {
      if (ref.fact_key === couplingKey) continue;
      const migrated = requirePrerequisite(
        group,
        state,
        ref.fact_key,
        "the established state the handover migrates by reference",
      );
      if (isRejection(migrated)) return migrated;
    }
    const violation = existingActorHandoverViolation(b, state.facts);
    return violation
      ? reject("REFERENCE_INVALID", violation, { key: PLAYER_CHARACTER_BINDING_KEY })
      : null;
  }
  const insufficient = couplingBasisViolation(b, {
    pc: pc.fact,
    world: world.fact,
    locus: locus.fact,
  });
  if (insufficient)
    return reject("REFERENCE_INVALID", insufficient, { key: PLAYER_CHARACTER_BINDING_KEY });
  return null;
}

/**
 * IM-03 admission for the Canonical World Identity & Owner Foundation. For every write it enforces:
 *
 *  1. Key space: the key belongs to exactly one registered fact kind and that kind's owner/facet is
 *     the group's. There is no fallback owner (IA-03, RC-02).
 *  2. Typed value: the value satisfies the kind's strict schema, and the identity embedded in the
 *     key is the identity inside the value (stable canonical identity).
 *  3. Sealed canon: the sealed kinds are create-only. Overwriting a sealed world baseline, a released
 *     Existence Contract or the binding needs an owner-defined amendment/transition mechanism
 *     (WG seal; I-002 Intrinsic Amendment Event; IR transitions) that is not implemented.
 *  4. Dependency direction: a locus needs its world; the binding needs the PC contract, the world
 *     and the locus — all already committed, read at their current versions, and depended upon. The
 *     binding group writes only the binding, so it cannot create its own prerequisites (IR: "Binding
 *     cannot feed backward to create its own prerequisite").
 *  5. Coupling basis: the binding must carry the already-established IR coupling (native/already-
 *     there, explicit player-authored) pinned to those exact facts; coexistence of the PC, world and
 *     locus is not itself a lawful basis (see couplingBasisViolation). A binding without it is
 *     rejected by the typed value (VALUE_INVALID), so a raw store.commit cannot bypass the rule.
 *
 *  6. Existing-actor compilation: a contract carrying the explicit `existing_actor_compilation` classification must pin
 *     (read and depend on) the identified actor's own committed Named-Actor state and carry only SAFELY-INHERITED claims
 *     (see existingActorCompilationViolation); ordinary first ACTIVATION refuses such a contract (see
 *     existingActorBindingViolation), because the binding commit is the control cutover and only the distinct
 *     Existing-Actor → PC handover transition makes it lawful.
 *  7. Existing-actor handover: a binding whose transition is `EXISTING_ACTOR_HANDOVER` must consume the same actor's committed
 *     World-State coupling as its authoritative world/locus basis and migrate exact references to the established state
 *     by reference (see existingActorHandoverViolation). It is the single commit point after which the Named-Actor
 *     boundary (`actorBoundaryViolation`) refuses further actor-side writes; nothing before it changes that owner.
 *
 * Pure: a function of (group, state) only.
 */
function nativeCloseCheck(
  group: CommitGroup,
  state: CampaignState,
  history: Parameters<WriteAdmission["check"]>[2],
  historical = false,
): Rejection | null {
  const violation = nativeInitialCloseViolation(
    group,
    state,
    (id) => admissionCommittedGroup(history, state, id),
    historical,
  );
  return violation === null ? null : reject("REFERENCE_INVALID", violation);
}

function qualifiedCycleHistoricalCheck(
  group: CommitGroup,
  state: CampaignState,
  receipt?: CommitReceipt,
) {
  const qualified = group.writes.some(
    (w) =>
      resolveKey(w.key)?.kind.id === "pc_collection_cycle_attestation" &&
      (w.value as { timber_handling?: unknown } | null)?.timber_handling !== undefined,
  );
  if (!qualified) return null;
  if (
    !isAct1A1AdmissionSpecLock(receipt?.basis.spec_lock_sha256) ||
    group.owner !== OWNER_PC_EXISTENCE ||
    group.facet !== FACET_PC_COLLECTION_MECHANISM
  )
    return reject(
      "REFERENCE_INVALID",
      "the qualified attestation requires its original I-002 source and owner",
    );
  return pcCollectionGroupCheck(group, state, true);
}

function developmentCheck(
  group: CommitGroup,
  state: CampaignState,
  history: Parameters<WriteAdmission["check"]>[2],
  receipt?: CommitReceipt,
): Rejection | null {
  const at = (id: string) => admissionCommittedGroup(history, state, id);
  if (isDevelopmentGroup(group)) {
    if (receipt && !isAct1A1AdmissionSpecLock(receipt.basis.spec_lock_sha256))
      return reject(
        "REFERENCE_INVALID",
        "the development close requires its adopted source-lock lineage",
      );
    const violation = developmentGroupViolation(group, state.facts, at, receipt !== undefined);
    return violation === null ? null : reject("REFERENCE_INVALID", violation);
  }
  const observation = (key: string) =>
    (state.facts.get(key)?.value as { operation?: unknown } | undefined)?.operation ===
    REFEREE_OP_PC_COLLECTION_EXECUTION;
  if (
    group.reads.some((read) => observation(read.key)) ||
    group.writes.some((w) => {
      if (resolveKey(w.key)?.kind.id !== "temporal_object") return false;
      const object = TemporalObjectSchema.safeParse(w.value);
      return (
        object.success &&
        object.data.dependencies.some((d) => d.reads.some((r) => observation(r.source.fact_key)))
      );
    })
  )
    return reject(
      "REFERENCE_INVALID",
      "only the exact I-002 development stage may consume an execution observation",
    );
  return null;
}

/**
 * ACT-2 D5: the identity segment of the V1 historical verification. It is appended to the CHECKPOINT verifier identity only (after the
 * P5 S2 occupancy segment, before any P5, civic or relay suffix): the recorded `historyVerificationId` stays byte-identical, and a
 * checkpoint earned under any predecessor verifier is never trusted by a V1 build, so its first open replays the journal strictly
 * under `act2V1HistoricalCheck`. No marker persisted in a checkpoint selects whether the V1 law applies.
 */
export const T_ACT2_V1_CHECKPOINT_SEGMENT = "+T-ACT2-A3-D1-A2-B1-HISTORY-V1";

/**
 * E-O1b/E-O2: the identity segment of the setup-slot historical rules, appended to the CHECKPOINT verifier identity only. A
 * checkpoint earned without the rules (either draft label included) is never trusted by a build that has them, so its first open
 * replays the journal strictly. The landing's final literal: no draft used it.
 */
export const E_OWNER_V2_CHECKPOINT_SEGMENT = "+T-ACT2-E-OWNER-HISTORY-V2";

/** The citations only the ACT-2 V1 original-journey and authored-interval publications carry. */
const ACT2_V1_RULES = [WORLD_CORRIDOR_INTERVAL_RULE, PC_MOVEMENT_ORIGINAL_RULE, LOGISTICS_B1_RULE];

/**
 * ACT-2 D2: a Workshop-parameterized composition admits no V1 original-journey or authored-interval publication (a trusted
 * composition parameter, never a persisted marker). Live admission and strict replay both apply it, so there is no broad Workshop
 * disable and no new generation: the rule is simply that these citations are not available there.
 */
export function act2WorkshopExclusion(group: CommitGroup): Rejection | null {
  return ACT2_V1_RULES.some((r) => canonicalEqual(group.rule, r))
    ? reject(
        "REFERENCE_INVALID",
        "an original-journey or authored-interval publication is not admitted in a workshop composition",
        { reason: "ACT2_V1_WORKSHOP_EXCLUDED" },
      )
    : null;
}

/**
 * ACT-2 D1 (T1) at the ACTUAL incremental prestate: a NEW direct-perception or scene ruling, current-viewing circumstance, or
 * observation-earned event of an original-custody PC is refused when that PC is not at its lawful origin at the moment the group
 * committed. Live admission applies the same shared predicate at each owner; this holds it for strict replay, where the final-map
 * verifiers (deliberately unchanged) cannot see the prestate. An old record committed while the PC was at its origin is judged at
 * that prestate, so it keeps verifying.
 */
function currentObservationHistoricalCheck(
  group: CommitGroup,
  state: CampaignState,
): Rejection | null {
  const is = (r: unknown) => canonicalEqual(group.rule, r);
  const first = group.writes[0];
  if (first === undefined) return null;
  let pcId: string | undefined;
  if (is(REFEREE_OBSERVATION_RULE) || is(REFEREE_SCENE_RULE)) {
    const subject = (first.value as { subject?: { pc_id?: unknown } } | null)?.subject;
    pcId = typeof subject?.pc_id === "string" ? subject.pc_id : undefined;
  } else if (is(WORLD_PC_CURRENT_VIEWING_RULE) || is(WORLD_PC_ARRIVED_VIEWING_RULE)) {
    const id = (first.value as { pc_id?: unknown } | null)?.pc_id;
    pcId = typeof id === "string" ? id : undefined;
  } else if (is(EPISTEMIC_ACCESS_OBSERVATION_RULE)) {
    const binding = PlayerCharacterBindingSchema.safeParse(
      state.facts.get(PLAYER_CHARACTER_BINDING_KEY)?.value,
    );
    pcId = binding.success ? binding.data.active_pc.entity_id : undefined;
  }
  const last = group.reads.at(-1);
  return pcId !== undefined &&
    currentObservationRefused(
      { getFact: (k) => state.facts.get(k) },
      pcId,
      last ? [{ fact_key: last.key, version: last.version }] : [],
    )
    ? reject("REFERENCE_INVALID", CURRENT_OBSERVATION_UNAVAILABLE_MESSAGE, { key: first.key })
    : null;
}

/**
 * FORCE-1a: the historical verification of commitments and formations. A checkpoint earned before this segment existed was never judged
 * by it, so it is part of the checkpoint-cache identity and NEVER of the recorded history identity. V2: a claimed person is never made a
 * player character; evidence earned under the reviewed draft's V1 was not judged by that rule.
 */
const FORCE_1A_CHECKPOINT_SEGMENT = "+FORCE-1A-COMMITMENT-FORMATION-V2";
/** FORCE-2a: the same, for the historical verification of losses, of the counts they call for, and of every refusal a recorded death makes. */
const FORCE_2A_CHECKPOINT_SEGMENT = "+FORCE-2A-LOSS-COUNT-V1";
/** FORCE-2b: the same, for the historical verification of captures and custody, and of every refusal and added loss case that custody makes. */
const FORCE_2B_CHECKPOINT_SEGMENT = "+FORCE-2B-CAPTURE-CUSTODY-V1";
/** OFFICE-1: the same, for the historical verification of holder changes and of everything that rests on a vacancy. */
const OFFICE_1_CHECKPOINT_SEGMENT = "+OFFICE-1-HOLDER-CHANGE-V1";
/** FORCE-2c: the same, for the historical verification of a captive's death under the formation their detachment had rejoined. */
const FORCE_2C_CHECKPOINT_SEGMENT = "+FORCE-2C-DETACHMENT-CAPTIVES-V1";
/** OFFICE-2a: the same, for the historical verification of foundings and of every change the widened rules admit. */
const OFFICE_2A_CHECKPOINT_SEGMENT = "+OFFICE-2A-FOUNDING-V1";

/**
 * ACT-2 V1 strict-replay judgement, at the ACTUAL incremental prestate of each group (never the final state): the authored-interval
 * pair (its exact citation, window, unit and author consistency), the PC-movement facet (the basis-selected citation, the original
 * custody's author-qualified evidence, the exact pair state), and the D1 current-observation refusal. A group that is none of these
 * returns null at once.
 */
export function act2V1HistoricalCheck(group: CommitGroup, state: CampaignState): Rejection | null {
  const pair = corridorIntervalGroupCheck(group, state);
  if (pair) return pair;
  if (group.owner === OWNER_PC_EXISTENCE && group.facet === FACET_PC_VOLUNTARY_COMMITMENT) {
    if (!group.writes.some((w) => resolveKey(w.key)?.kind.id.startsWith("pc_collection_"))) {
      const movement = pcMovementGroupCheck(group, state);
      if (movement) return movement;
    }
  }
  return currentObservationHistoricalCheck(group, state);
}

function buildCanonicalAdmission(
  policy: InitialSetupPolicy,
  idSuffix: string,
  workshop?: WorkshopFixtureIdentity,
  noticeSource?: WorkshopNoticeSource,
  laneX?: WorkshopLaneXFixture,
  currentGeneration?: WorkshopGeneration,
  p5?: P5Q13Binding,
  civic?: CivicSourceView,
): WriteAdmission {
  // Compose the merged S-4 policy first, then A01, then CAL-TIME T-1 and the MS clock-origin segments, then F-014B B2: the GM-wait
  // custody / W2 verifier. Each is a new historical validator, so each is a separately distinguishable appended segment, and any
  // checkpoint earned before one is replayed strictly once.
  const historyVerificationId =
    `R1-stage-one-v1.1@2026-10-23T09:27:39.157Z+S1-P1@2026-10-23T12:26:49.599Z+GM-INITIAL-BOOTSTRAP-V9@2026-11-01T12:13:53.634Z+C1C2-V0.4@2026-11-03T00:51:23.053Z+INITIAL_LOCALITY_PARSER_V2+INITIAL_LOCALITY_PROVENANCE_V1${idSuffix}${MS_HISTORY_POLICY_SUFFIX}${FREIGHT_HISTORY_POLICY_SUFFIX}${PC_LEDGER_HISTORY_POLICY_SUFFIX}+POPULATION-STAGE-AUTHORITY-V2${CAL_TIME_T1_HISTORY_POLICY_SEGMENT}${MS_V3_CLOCK_ORIGIN_HISTORY_POLICY_SEGMENT}${GM_WAIT_W2_HISTORY_POLICY_SEGMENT}` +
    // P5 Package A: appended AFTER the composed identity, absent (and so byte-identical) for every non-P5 composition
    (p5 ? p5Q13HistorySegment(p5) : "") +
    // ACT-1B / CIVIC-1A P0: appended BEFORE the SET-1 segment (relay enrolment names its own suffix last), and absent for every non-civic
    // composition, so no earlier identity changes.
    (civic ? CIVIC_P0_HISTORY_SEGMENT : "") +
    (policy.relayReceipts ? SET_1_RELAY_HISTORY_SEGMENT : "");
  // F-014B replay prerequisite: the workshop segment of the identity is spelled by a generation recipe (owners/workshop/generation.ts).
  // CURRENT is the generation this build writes new history under and it supplies the checkpoint-cache identity below; the
  // historical set is frozen. A recorded lineage is judged under the generation its committed charter recomputes to.
  const workshopInputs: WorkshopIdentityInputs | undefined = workshop
    ? {
        base: historyVerificationId,
        profileSha256: workshop.sha256,
        ...(noticeSource ? { noticeVerificationId: noticeSource.verificationId } : {}),
        ...(laneX
          ? {
              laneX: {
                economyDraft: laneX.economyDraft === true,
                ...(laneX.choiceSource
                  ? { choiceSha256: sha256Canonical(laneX.choiceSource.verificationId) }
                  : {}),
              },
            }
          : {}),
      }
    : undefined;
  const candidates = workshopInputs
    ? workshopCandidates(
        workshopInputs,
        currentGeneration ?? workshopCurrentGeneration(IF6B_POLICY),
      )
    : [];
  const currentCandidate = candidates[0];
  const selectedHistoryId = currentCandidate?.binding.historyId ?? historyVerificationId;
  // one judging context per candidate: its identity, its custody policy and its IF-6b runtime close over THAT generation only
  const contextOf = (candidate: WorkshopGenerationCandidate | undefined) => {
    const binding = candidate?.binding;
    const id = binding?.historyId ?? historyVerificationId;
    // F-014B B2: what qualifies a marker's original-owner preparation. The production admission qualifies NONE (D3(b) is not adopted, so
    // no pending enrolment and no authorized quiet variant can exist); only the TESTKIT-ONLY fixture admission qualifies a synthetic one.
    const if6b =
      workshop && laneX && binding
        ? workshopLaneXAdmission(workshop, laneX, binding, candidate?.economyClass)
        : undefined;
    const custody: GmWaitCustodyPolicy = {
      ...(if6b ? { if6b } : {}),
      preparation: policy.syntheticEvidence === "REQUIRE" ? "FIXTURE" : "NONE",
      historyVerificationId: id,
      ...(binding ? { catalogueSha256: binding.catalogueSha256 } : {}),
      isCanonicalOwner: (owner) =>
        CANONICAL_OWNER_REGISTRY.has(owner) || (workshop !== undefined && owner === "health"),
    };
    return { binding, custody, if6b, id };
  };
  const currentContext = contextOf(currentCandidate);
  const custody = currentContext.custody;
  const if6b = currentContext.if6b;
  const historicalContexts = new Map(candidates.slice(1).map((c) => [c, contextOf(c)] as const));
  // the identity (and IF-6b runtime) a historical group is fenced under: only these two fields are read by the W2 fence
  const judgingView = (ctx: ReturnType<typeof contextOf>) => {
    const view = {
      historyVerificationId: ctx.id,
      ...(ctx.binding ? { historyCatalogueSha256: ctx.binding.catalogueSha256 } : {}),
    };
    return ctx.if6b ? installIf6b(view, ctx.if6b) : view;
  };
  const touchesWorkshop = workshopBearing;
  // F-014B (BLUE F3): the replay-only guard also covers a GM wait's own stage, clock, seal, reconcile and choice writes: a group that writes
  // custody keys, or whose cause or dependencies name an X
  const X_NAME = /gm-wait[-a-z]*:(?:gm-wait:)?[0-9a-f]{64}$/;
  const namesGmWait = (group: CommitGroup) =>
    gmWaitIsCustodyGroup(group) ||
    X_NAME.test(group.cause) ||
    group.depends_on.some((id) => X_NAME.test(id));
  // the context (and the identity-bearing view the fence reads) a REPLAYED group is judged under; the current one unless its lineage is bound to a historical generation
  const judgedFor = (group: CommitGroup, state: CampaignState) => {
    const lineage = workshop ? bindWorkshopLineage(candidates, group, state) : undefined;
    const context =
      lineage?.status === "BOUND"
        ? (historicalContexts.get(lineage.candidate) ?? currentContext)
        : currentContext;
    return { context, view: context === currentContext ? admission : judgingView(context) };
  };
  /**
   * The ONE owner dispatch: every owner's own group rule, re-derived from the group and its prestate. The live `check` ends here, and
   * T-ACT2-R1's prospective historical stage proof (`temporalCustody.ownerStage`) calls this same function, so the owner evidence that
   * qualified a stage when it was admitted is the evidence that qualifies it again at its actual incremental prestate in strict replay.
   */
  const ownerDispatch = (
    group: CommitGroup,
    state: CampaignState,
    history: AdmissionHistory | undefined,
  ): Rejection | null => {
    const ms = msActorGroupCheck(group, state);
    if (ms) return ms;
    if (group.facet === "world_initial_actor_setup" || group.facet === "actor_existence") return ms;
    // ROADBED first-profile institutional freight (Foundation F + Integration I): every group that writes a first-profile
    // kind is re-derived by ITS OWN owner's rule in the freight module, through this one route. A group that writes none is
    // untouched, and every owner line below is exactly as it was.
    const freight = freightGroupCheck(group, state);
    if (freight !== undefined) return freight;
    // IM-03 v0.9 Initial Locality Bootstrap records (a facet of the World-State owner), each re-derived from the pre-state.
    if (group.owner === OWNER_WORLD_STATE && group.facet === FACET_WORLD_INITIAL_SETUP)
      return initialSetupGroupCheck(group, state, policy);
    // IM-02 kernel groups: cross-fact rules over the whole group (a transaction with its state,
    // boundary-index and engaged-object updates).
    if (group.owner === OWNER_TEMPORAL_KERNEL)
      return (
        forceGroupCheck(group, state) ??
        temporalGroupCheck(group, state, { policy: custody, live: true })
      );
    // IM-04 Population groups: conservation and Cohort derivation are re-derived over the whole group.
    if (group.owner === OWNER_POPULATION)
      return group.facet === FACET_POPULATION_PC_OCCUPANCY
        ? pcOccupancyGroupCheck(group, state)
        : group.facet === FACET_POPULATION_COMMITMENT
          ? forceGroupCheck(group, state)
          : group.facet === FACET_POPULATION_WORKFORCE_SCOPE
            ? (projectionPreconditions(group, state) ?? workforceScopeGroupCheck(group, state))
            : populationGroupCheck(group, state);
    // IM-08 Military groups (FORCE-1a): a muster, detachment, recombination or disbanding is re-derived over the whole group.
    if (group.owner === OWNER_MILITARY) return forceGroupCheck(group, state);
    // IM-05 Production groups: conservation, claims and completion are re-derived over the whole group.
    if (group.owner === OWNER_PRODUCTION)
      return group.writes.some((w) => isDrawdownProductionKey(w.key))
        ? sourceDrawdownGroupCheck(group, state, history)
        : productionGroupCheck(group, state);
    // IM-06 Economy groups: the request is re-derived from its demand and realized access from the accepted chain.
    if (group.owner === OWNER_ECONOMY)
      return economyGroupCheck(group, state) ?? forceGroupCheck(group, state);
    // IM-05 Logistics groups: a commitment, a dispatch, a delivery result and a retirement are each re-derived.
    if (group.owner === OWNER_LOGISTICS) return logisticsGroupCheck(group, state);
    // IM-07 Named-Actor capability groups: an establishment basis and a capability close are each re-derived.
    if (group.owner === OWNER_NAMED_ACTOR) return namedActorGroupCheck(group, state);
    // IM-07 PC capability profile groups (a facet of the one I-002 PC owner): a received basis and a PC Capability Close are each re-derived.
    if (group.owner === OWNER_PC_EXISTENCE && group.facet === FACET_PC_CAPABILITY_PROFILE)
      return isDevelopmentGroup(group) ? null : pcCapabilityGroupCheck(group, state);
    // S-4 initial Standing Instruction ledger (a fifth facet of the one PC owner): head + sealed version, initialization only.
    if (group.owner === OWNER_PC_EXISTENCE && group.facet === FACET_PC_STANDING_INSTRUCTION_LEDGER)
      return pcLedgerGroupCheck(group, state);
    // IM-07 PC movement groups (a third facet of the one I-002 PC owner): the player's commitment-of-record and the PC-owned request are each re-derived.
    if (group.owner === OWNER_PC_EXISTENCE && group.facet === FACET_PC_VOLUNTARY_COMMITMENT)
      return group.writes.some((w) => resolveKey(w.key)?.kind.id.startsWith("pc_collection_"))
        ? pcCollectionGroupCheck(group, state)
        : pcMovementGroupCheck(group, state);
    // CPAA-C1 v0.2 PROVISIONAL: the P-1 intrinsic exact-cycle mechanism (a further facet of the one PC owner), re-derived.
    if (group.owner === OWNER_PC_EXISTENCE && group.facet === FACET_PC_COLLECTION_MECHANISM)
      return pcCollectionGroupCheck(group, state);
    // R-5: the prospective intrinsic clarification (a further facet of the one PC owner), re-derived.
    if (group.owner === OWNER_PC_EXISTENCE && group.facet === FACET_PC_INTRINSIC_CLARIFICATION)
      return pcCollectionGroupCheck(group, state);
    // E-O1b: the two setup slots, selected by written key, ahead of the access event and packet formation routes
    const setup = setupSlotViolation(group, state, history);
    if (setup !== undefined) return setup;
    // IM-10 Epistemic Access groups: an access event and a packet formation (packet + sealed provenance) are each re-derived.
    if (group.owner === OWNER_EPISTEMIC_ACCESS) return epistemicGroupCheck(group, state);
    // IM-09 KTI groups: a development object, a transfer basis and a Transfer Package result close are each re-derived.
    if (group.owner === OWNER_KTI) return ktiGroupCheck(group, state);
    // IM-09 Culture groups: a sealed Social Update Context and a Communicative Convention Close are each re-derived.
    if (group.owner === OWNER_CULTURE) return cultureGroupCheck(group, state);
    // IM-06 GIP groups: one Institution Identity, Office / Authority Locus, Authority Scope Binding or Governance Instrument establishment, each created once.
    if (group.owner === OWNER_GIP) return gipGroupCheck(group, state);
    // IM-06 Diplomacy groups: one External Recognition, Externalized Claim / Dispute, Relation Edge or Framework establishment, created once.
    if (group.owner === OWNER_DIPLOMACY) return diplomacyGroupCheck(group, state);
    // IM-12 Causal Draw provenance groups (F-027-CD1): one precommit or one result, each created once and re-derived.
    if (group.owner === OWNER_CAUSAL_DRAW_KERNEL) return causalDrawGroupCheck(group, state);
    // IM-12 Culture adjudication provenance groups (F-027-CJA1): one decision record, created once and re-derived.
    if (group.owner === OWNER_CULTURE_ADJUDICATION_KERNEL)
      return cultureAdjudicationGroupCheck(group, state);
    // IM-12 referee provenance groups (PR #61, B61-A3): one decision record per task, created once and re-derived.
    if (group.owner === OWNER_REFEREE_KERNEL)
      return group.writes.some((w) => resolveKey(w.key)?.kind.id === "pc_collection_reach_decision")
        ? pcReachGroupCheck(group, state)
        : isCollectionObservationGroup(group)
          ? checkCollectionObservation(group, state, history)
          : refereeGroupCheck(group, state);
    // IM-03 World-State fallback physical-entity custody: an acceptance is re-derived from the completion, and an
    // entity transition from its causing result and the accepted entity.
    if (group.owner === OWNER_WORLD_STATE && group.facet === FACET_WORLD_FALLBACK_ENTITY)
      return worldEntityGroupCheck(group, state);
    // IM-03 World-State Source Condition: an establishment, and a delivery re-derived from the actual Production-caused Source Delta.
    if (group.owner === OWNER_WORLD_STATE && group.facet === FACET_WORLD_SOURCE_CONDITION)
      return worldSourceGroupCheck(group, state);
    // CPAA-C1 v0.3 bounded semantic delegation (newly authorized): the scene closure, derived from the owners' facts.
    if (group.owner === OWNER_WORLD_STATE && group.facet === FACET_WORLD_SCENE_CLOSURE)
      return projectionPreconditions(group, state) ?? sceneClosureGroupCheck(group, state);
    // IM-03 S1-P1 W2b: an acoustic emission is the locus's own physical event, judged against its original typed profile.
    if (group.owner === OWNER_WORLD_STATE && group.facet === FACET_WORLD_LOCUS)
      return (
        corridorIntervalGroupCheck(group, state) ?? worldAcousticEmissionGroupCheck(group, state)
      );
    // FORCE-1a (T8): the release of a player character's contract and the binding: nobody a formation's commitment claims becomes one.
    // IM-03 (FORCE-2b): World-State's custody of a person takes the same route.
    return forceGroupCheck(group, state);
  };
  const admission: WriteAdmission = {
    temporalCustody: {
      policy: TEMPORAL_CUSTODY_POLICY,
      ownerStage(group, state, history) {
        const { value, stages } = withStageEvidence(group, () =>
          admission.check(group, state, history),
        );
        return { failure: value, stages };
      },
      stationaryPcOfOpening,
      movesPc: writesFreshMovementCommitment,
    },
    initializeView(state, checked) {
      initializeMsFence(state, checked);
      initializeGipOwnerHead(state);
    },
    // durable adoption carries BOTH derived views forward: the MS fence and the campaign-wide GIP owner head (a memoized pure
    // function of state; see gip/owner-head.ts). Neither is a group field or persisted authority.
    committedView(before, after, group) {
      advanceMsFence(before, after, group);
      advanceGipOwnerHead(before, after, group);
    },
    // Checkpoint evidence is reusable only under this same historical rule policy. Any semantic change to any composed historical
    // verifier must change this identity (and force strict replay): see the composition above.
    historyVerificationId: selectedHistoryId,
    ...(currentCandidate
      ? { historyCatalogueSha256: currentCandidate.binding.catalogueSha256 }
      : {}),
    // F-014B (BLUE F1): the verifier changed, the RECORDED identity above did not, so checkpoint reuse is keyed on its own version
    checkpointVerifierId:
      selectedHistoryId +
      (workshop ? WORKSHOP_RESOLVER_VERIFIER_SEGMENT + ":" + sha256Canonical(candidates) : "") +
      "+ACT-1A.1-V1@2026-11-29T09:21:47.349Z+TIMBER-QUALIFICATION-V1" +
      ACT_1A1_CLOSED_LOCK_CHECKPOINT_SEGMENT +
      ACT_1A1_CIVIC_P0_LOCK_CHECKPOINT_SEGMENT +
      HEALTH_GUARD_CHECKPOINT_SEGMENT +
      PICKUP_POSSESSION_CHECKPOINT_SEGMENT +
      PICKUP_RELEASE_CHECKPOINT_SEGMENT +
      PICKUP_OCCUPANCY_CHECKPOINT_SEGMENT +
      // ACT-2 A3/D1/A2/B1: the V1 historical verifier (checkpoint identity only; the recorded history identity is unchanged)
      T_ACT2_V1_CHECKPOINT_SEGMENT +
      FORCE_1A_CHECKPOINT_SEGMENT +
      E_OWNER_V2_CHECKPOINT_SEGMENT +
      FORCE_2A_CHECKPOINT_SEGMENT +
      FORCE_2B_CHECKPOINT_SEGMENT +
      OFFICE_1_CHECKPOINT_SEGMENT +
      FORCE_2C_CHECKPOINT_SEGMENT +
      OFFICE_2A_CHECKPOINT_SEGMENT +
      ACT_1A1_ARRIVED_LOOK_LOCK_CHECKPOINT_SEGMENT +
      "+ARRIVED-LOOK-V1" +
      // P5 Package A: additive and ABSENT for every non-P5 composition, so no earlier identity changes and a checkpoint earned without the
      // original-publication verifier is never trusted by a P5-bound campaign (and the reverse).
      (p5 ? p5Q13CheckpointSegment(p5) : "") +
      // ACT-1B / CIVIC-1A P0: the exact immutable civic trust tuple and sorted authenticated receipt hashes (before the relay segment,
      // which enrolment requires last). Absent, so byte-identical, for every non-civic composition.
      (civic ? civicCheckpointSegment(civic) : "") +
      (policy.relayReceipts ? relayReceiptCheckpointSegment(policy.relayReceipts) : ""),
    historicalFenceAdmission(group, state) {
      return judgedFor(group, state).view;
    },
    verifyHistorical(group, state, history, receipt) {
      // P5 S0: defence in depth behind the commit core's reserved-surface perimeter. The dormant possession surface has no writer, so no
      // recorded group may hold it under ANY recorded policy: it is judged ahead of every lineage and owner rule, at the actual prestate.
      const dormantPossession = dormantPossessionViolation(group);
      if (dormantPossession) return dormantPossession;
      // P5 S1: the same for the dormant typed GIP release surface, at the same point.
      const dormantRelease = dormantReleaseViolation(group);
      if (dormantRelease) return dormantRelease;
      // P5 S2: and for the dormant Population pickup occupancy surface, at the same point.
      const dormantOccupancy = dormantOccupancyViolation(group);
      if (dormantOccupancy) return dormantOccupancy;
      // ACT-2 D2: a workshop composition admits no V1 original-journey or authored-interval citation, live or in strict replay.
      const workshopExcluded = workshop ? act2WorkshopExclusion(group) : null;
      if (workshopExcluded) return workshopExcluded;
      // P5 Package A: the original Q13 publication perimeter, judged at the ACTUAL incremental prestate before any lineage or owner rule.
      // The commit core applies the same function first; this is the same rule held at the admission's own seam, not a second one.
      const p5Replay = p5PerimeterViolation(group, state, admission, () => history);
      if (p5Replay) return p5Replay;
      // F-014B replay prerequisite: a workshop lineage is judged under the ORIGINAL generation its committed charter recomputes to.
      const lineage = workshop ? bindWorkshopLineage(candidates, group, state) : undefined;
      if (lineage?.status === "UNKNOWN" && touchesWorkshop(group))
        return reject(
          "REFERENCE_INVALID",
          "the recorded workshop policy is not a supported original generation",
          { reason: "WORKSHOP_GENERATION_UNKNOWN" },
        );
      const judged = judgedFor(group, state);
      const judgedAdmission = judged.view;
      return (
        // E-O1b: the setup cut and its pins, at the actual prestate (replay reruns no registry, schema or lifecycle check)
        setupSlotViolation(group, state, history) ??
        msFenceCheck(group, state) ??
        // ACT-2 V1: the authored-interval pair, the movement basis/citation/evidence and the D1 observation refusal, at the actual prestate
        act2V1HistoricalCheck(group, state) ??
        // F-014B B2 W2: the common fence and the custody transitions are judged at the ACTUAL incremental prestate, before any legacy
        // canonical dispatch. A group that touches no custody fact and meets no ACTIVE wait returns null here at once.
        gmWaitFenceViolation(group, gmWaitFenceOf(state), judgedAdmission, false, state) ??
        gmWaitCustodyCheck(group, state, { policy: judged.context.custody, live: false }) ??
        workshopGroupCheck(
          group,
          state,
          workshop,
          judged.context.binding ?? selectedHistoryId,
          noticeSource,
        ) ??
        workshopTemporalHistoryCheck(
          group,
          state,
          workshop,
          judged.context.binding?.historyId ?? selectedHistoryId,
        ) ??
        qualifiedCycleHistoricalCheck(group, state, receipt) ??
        qualifiedTimberBasisHistoricalCheck(group, state) ??
        // ACT-1B / CIVIC-1A P0: a civic source fact is re-derived at its ACTUAL incremental pre-state, never at the latest host state
        civicStructuralViolation(group, state) ??
        // OFFICE-1: every change of an office, and everything that rests on a vacancy, is re-derived at its ACTUAL incremental pre-state
        officeReplayViolation(group, state) ??
        nativeCloseCheck(group, state, history, true) ??
        checkCollectionObservation(group, state, history, receipt) ??
        developmentCheck(group, state, history, receipt) ??
        msActorGroupCheck(group, state) ??
        // A01: every close, including an earlier one later overwritten, earns authority at its actual pre-state.
        populationHistoricalCheck(group, state) ??
        // FORCE-1a: every claim and every formation change is re-derived at its ACTUAL incremental prestate
        forceGroupCheck(group, state) ??
        worldActorPresenceHistoricalCheck(group, state) ??
        auditoryPremisesHistoricalCheck(group, state) ??
        // ROADBED first-profile freight: replay re-derives every freight group against the ACTUAL incremental pre-state it was
        // committed on, so a tampered or fabricated freight fact cannot survive a reopen (null/undefined fall through)
        freightGroupCheck(group, state) ??
        // S-4: a ledger group is judged by the rule it was admitted under; a binding committed under the S-4 citation must have
        // consumed its older head, while one committed under the ORIGINAL citation replays under its original policy
        pcLedgerHistoricalCheck(group, state) ??
        initialSetupHistoricalCheck(group, state, { ...policy, historical: true })
      );
    },
    check(group, state, history) {
      // P5 S0: the dormant workshop pickup possession surface has no writer: refused ahead of every fence, key, value and owner rule.
      const dormantPossession = dormantPossessionViolation(group);
      if (dormantPossession) return dormantPossession;
      const dormantRelease = dormantReleaseViolation(group);
      if (dormantRelease) return dormantRelease;
      const dormantOccupancy = dormantOccupancyViolation(group);
      if (dormantOccupancy) return dormantOccupancy;
      const workshopExcludedLive = workshop ? act2WorkshopExclusion(group) : null;
      if (workshopExcludedLive) return workshopExcludedLive;
      // P5 Package A: the original Q13 publication perimeter, ahead of every fence, lineage, key, value and owner rule (and so of any
      // extension early return that wraps this admission).
      const p5Live = p5PerimeterViolation(group, state, admission, () => history);
      if (p5Live) return p5Live;
      const fence = msFenceCheck(group, state);
      if (fence) return fence;
      // F-014B B2 W2: the common fence runs before every key, value and owner rule, for every owner including the extension owners.
      const w2 = gmWaitFenceViolation(group, gmWaitFenceOf(state), admission, true, state);
      if (w2) return w2;
      // F-014B replay prerequisite: an original-policy lineage is replay-only. Only the CURRENT generation takes a live write, so
      // historical selection can neither grant what a later generation introduced nor mix generations inside one lineage.
      if (workshop && (touchesWorkshop(group) || namesGmWait(group))) {
        const lineage = bindWorkshopLineage(candidates, group, state);
        if (lineage.status === "UNKNOWN")
          return reject(
            "REFERENCE_INVALID",
            "the workshop policy recorded for this lineage is not a supported generation",
            { reason: "WORKSHOP_GENERATION_UNKNOWN" },
          );
        if (lineage.status === "BOUND" && lineage.candidate !== currentCandidate)
          return reject(
            "REFERENCE_INVALID",
            "a lineage chartered under an original policy is replay-only: no new live workshop write is admitted under it",
            { reason: "WORKSHOP_ORIGINAL_POLICY_REPLAY_ONLY" },
          );
      }
      const b3 = workshopGroupCheck(
        group,
        state,
        workshop,
        currentCandidate?.binding ?? selectedHistoryId,
        noticeSource,
      );
      if (b3 !== undefined) return b3;
      const b3Temporal = workshopTemporalHistoryCheck(
        group,
        state,
        workshop,
        currentCandidate?.binding.historyId ?? selectedHistoryId,
      );
      if (b3Temporal) return b3Temporal;
      const nativeClose = nativeCloseCheck(group, state, history);
      if (nativeClose) return nativeClose;
      const development = developmentCheck(group, state, history);
      if (development) return development;
      for (const w of group.writes) {
        const resolved = resolveKey(w.key);
        if (!resolved) {
          return reject(
            "KEY_NOT_ADMITTED",
            "key is outside every registered key space; there is no fallback owner",
            {
              key: w.key,
            },
          );
        }
        const { kind, ids } = resolved;
        if (kind.owner !== w.owner || kind.facet !== w.facet) {
          return reject("KEY_NOT_ADMITTED", "key belongs to a different owner/facet", {
            key: w.key,
            owner: kind.owner,
            facet: kind.facet,
          });
        }
        if (
          kind.lifecycle === "SEALED" &&
          w.expected_version !== 0 &&
          !(kind.id === "pc_capability" && w.expected_version === 1 && isDevelopmentGroup(group))
        ) {
          return reject(
            "AMENDMENT_NOT_SUPPORTED",
            "sealed canon cannot be overwritten; no amendment mechanism is implemented",
            { key: w.key },
          );
        }
        const parsed = kind.valueSchema.safeParse(w.value);
        if (!parsed.success) {
          return reject("VALUE_INVALID", `value violates the ${kind.id} contract`, {
            key: w.key,
            issues: parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`),
          });
        }
        const mismatch = identityMismatch(kind, ids, parsed.data);
        if (mismatch) return reject("VALUE_INVALID", mismatch, { key: w.key });
        const citation = classifyGoverningRule(kind, group.rule, w.value);
        if (citation === "INVALID" || citation === "HISTORICAL") {
          return reject(
            "REFERENCE_INVALID",
            "a new write must use a current governing-rule citation for its value class",
            { key: w.key },
          );
        }
        const dependent = dependencyCheck(kind, group, state, w.key, parsed.data);
        if (dependent) return dependent;
      }
      // v0.9 active-Input freeze: no group may write the frozen genesis basis while an initial-setup session is active.
      const frozen = frozenBasisViolation(group, state);
      if (frozen) return frozen;
      return ownerDispatch(group, state, history);
    },
  };
  const built = if6b ? installIf6b(admission, if6b) : admission;
  // P5 Package A: the verifier the commit core's perimeter looks for. Absent for every composition without an adopted P5 binding.
  return p5 ? withP5Q13Verifier(built, issueP5Q13Verifier(p5)) : built;
}

/**
 * OPTION_A_V9 routing for the two projected kinds. A group carrying an INITIAL_COMPLETION_V9 rule must satisfy the exception's own
 * premises (Completion, as-of qualification, projectable branch); a group carrying the author-only rule must not erase an admitted
 * adverse constraint. The owner's own derivation always runs after this and is never relaxed.
 */
function projectionPreconditions(group: CommitGroup, state: CampaignState) {
  const which = group.facet === FACET_WORLD_SCENE_CLOSURE ? "CLOSURE" : "WORKFORCE";
  const exception =
    which === "CLOSURE"
      ? canonicalEqual(group.rule, INITIAL_COMPLETION_SCENE_CLOSURE_RULE)
      : canonicalEqual(group.rule, INITIAL_COMPLETION_WORKFORCE_SCOPE_RULE);
  if (exception) return initialCompletionProjectionCheck(group, state, which);
  return which === "CLOSURE" ? adverseCompletionErasureViolation(state) : null;
}

/**
 * Historical verification of the v0.9 bootstrap records, the world-subject scope classification and the freeze, each against the
 * ACTUAL incremental pre-state. A group that writes none of them returns at once (legacy journals replay exactly as before).
 */
function initialSetupHistoricalCheck(
  group: CommitGroup,
  state: CampaignState,
  policy: InitialSetupPolicy,
) {
  if (group.owner === OWNER_WORLD_STATE && group.facet === FACET_WORLD_INITIAL_SETUP)
    return initialSetupGroupCheck(group, state, policy);
  if (
    group.owner === OWNER_REFEREE_KERNEL &&
    group.writes.some(
      (w) =>
        (w.value as { operation?: unknown } | null)?.operation === REFEREE_OP_INITIAL_DELEGATION,
    )
  )
    return scopeDecisionGroupCheck(group, state);
  if (
    (group.owner === OWNER_WORLD_STATE && group.facet === FACET_WORLD_SCENE_CLOSURE) ||
    (group.owner === OWNER_POPULATION && group.facet === FACET_POPULATION_WORKFORCE_SCOPE)
  )
    return projectionPreconditions(group, state);
  // CAL-TIME T-1 (F-014B A0): replay runs this hook, NOT `check`, so the shared pair-shape check runs here too. It covers a
  // `temporal_origin` write wherever it appears (alone, late, in a wrong group, under any rule) as well as the initial state.
  if (
    group.writes.some((w) => {
      const kind = resolveKey(w.key)?.kind.id;
      return (
        kind === "temporal_origin" ||
        (group.owner === OWNER_TEMPORAL_KERNEL &&
          kind === "temporal_state" &&
          w.expected_version === 0)
      );
    })
  )
    return (
      clockOriginGenesisViolation(group, state) ?? bootstrapInitialTimePrecondition(group, state)
    );
  if (group.writes.some((w) => classifyFact({ key: w.key, value: w.value }) === "GENESIS"))
    return frozenBasisViolation(group, state);
  return null;
}

/** The production admission: the reserved fixture: namespace is rejected at admission, startup, load and replay. */
export const canonicalAdmission: WriteAdmission = buildCanonicalAdmission(
  PRODUCTION_INITIAL_SETUP_POLICY,
  "",
);

/** Trusted startup pins its locally enrolled ACTOR-capable tuple before accepting an MS Input. */
export function msCanonicalAdmission(
  binding: NonNullable<InitialSetupPolicy["msActorBinding"]>,
): WriteAdmission {
  return buildCanonicalAdmission(
    { ...PRODUCTION_INITIAL_SETUP_POLICY, msActorBinding: Object.freeze({ ...binding }) },
    "",
  );
}
/** TESTKIT ONLY: same source semantics, wholly synthetic evidence and distinct history policy. */
export function fixtureMsCanonicalAdmission(
  binding: NonNullable<InitialSetupPolicy["msActorBinding"]>,
  workshopProfileBytes?: Uint8Array,
  noticeSource?: WorkshopNoticeSource,
  laneX?: WorkshopLaneXFixture,
  /** TESTKIT ONLY: stands a successor generation in as CURRENT, so a build with a successor can be exercised before one exists. */
  currentGeneration?: WorkshopGeneration,
): WriteAdmission {
  return buildFixtureMsAdmission(
    binding,
    workshopProfileBytes,
    noticeSource,
    laneX,
    currentGeneration,
  );
}

/**
 * TESTKIT ONLY: this standalone strict MS composition deliberately has no Workshop binding. With a civic source view it also enrols the
 * independent ACT-1B / CIVIC-1A P0 source principal's receipts (a distinct history suffix and checkpoint identity); no production
 * composition enrols one.
 */
export function fixtureMsRelayAdmission(
  binding: NonNullable<InitialSetupPolicy["msActorBinding"]>,
  view: RelayReceiptView,
  civic?: CivicSourceView,
): WriteAdmission {
  const built = buildCanonicalAdmission(
    {
      syntheticEvidence: "REQUIRE",
      msActorBinding: Object.freeze({ ...binding }),
      relayTrust: view.trust,
      relayReceipts: view,
    },
    "+fixture-evidence-t1",
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    civic,
  );
  return enrollFixtureRelayAdmission(
    civic ? enrollFixtureCivicAdmission(built, civic) : built,
    view,
  );
}

/** Internal construction of the prospective B3-E policy for a signed disposable Workshop campaign. */
export function fixtureMsEconomyForwardAdmission(
  binding: NonNullable<InitialSetupPolicy["msActorBinding"]>,
  workshopProfileBytes: Uint8Array,
  laneX: WorkshopLaneXFixture,
  /** TESTKIT ONLY: stand a FORWARD-class generation in as CURRENT (an accepted predecessor's frozen entry), as the draft constructor already allows. Default: this build's own. */
  currentGeneration?: WorkshopGeneration,
): WriteAdmission {
  return buildFixtureMsAdmission(
    binding,
    workshopProfileBytes,
    undefined,
    laneX,
    currentGeneration ??
      workshopEconomyForwardGeneration(IF6B_POLICY, B3_ECONOMY_FORWARD_HISTORY_SEGMENT),
  );
}

function buildFixtureMsAdmission(
  binding: NonNullable<InitialSetupPolicy["msActorBinding"]>,
  workshopProfileBytes?: Uint8Array,
  noticeSource?: WorkshopNoticeSource,
  laneX?: WorkshopLaneXFixture,
  currentGeneration?: WorkshopGeneration,
): WriteAdmission {
  const workshop =
    workshopProfileBytes === undefined ? undefined : workshopFixtureIdentity(workshopProfileBytes);
  const admission = buildCanonicalAdmission(
    { syntheticEvidence: "REQUIRE", msActorBinding: Object.freeze({ ...binding }) },
    "+fixture-evidence-t1",
    workshop,
    laneX?.noticeSource ?? noticeSource,
    laneX,
    currentGeneration,
  );
  return workshop ? withWorkshopRegistry(admission, workshop.campaignId) : admission;
}

/**
 * TESTKIT-ONLY: the T1 fixture admission requires the wholly fixture-namespaced evidence that only the testkit's
 * FixtureEvidenceVerifier produces, under a distinct `historyVerificationId`, so checkpoint evidence can never be shared between
 * the two. Production code (apps/, operator, serving startup) never imports this; a static security test enforces it.
 */
export const fixtureCanonicalAdmission: WriteAdmission = buildCanonicalAdmission(
  { syntheticEvidence: "REQUIRE" },
  "+fixture-evidence-t1",
);

/**
 * TESTKIT ONLY: the disposable, noncanonical composition of the P5 original Q13 publications. Its campaign identity is the reserved
 * `fixture:p5-q13:` form (which the production admission refuses at admission, startup, load and replay), it carries a verified, labelled
 * fixture envelope (a fixture binding without one, or an adopted identity, is refused at issuance), it requires the same wholly
 * synthetic evidence as every fixture admission, and it carries a distinct history identity, so nothing it earns can be mistaken for real
 * evidence. Production code never imports it; a static security test enforces that. It can never yield an adopted identity.
 */
export function fixtureP5Q13Admission(binding: P5Q13Binding): WriteAdmission {
  if (!binding.campaign_id.startsWith(P5_FIXTURE_CAMPAIGN_PREFIX))
    throw new Error("a fixture P5 composition is bound only to a fixture: campaign identity");
  return buildCanonicalAdmission(
    { syntheticEvidence: "REQUIRE" },
    "+fixture-evidence-t1",
    undefined,
    undefined,
    undefined,
    undefined,
    binding,
  );
}

/**
 * The adoption-gated production composition. Its ONLY input is a campaign identity (a string, which carries no trust): the binding is
 * derived from the adoption table's own row for that identity, and from nothing a caller supplies. The table is EMPTY in this build, so
 * this yields nothing for every identity; an adopted opening with no admission is refused by the commit core's perimeter, group by group.
 * Even with a row, its composition would be refused every original write until an authenticated original opening supplies the phase
 * evidence (see `owners/p5-q13-admission.ts`).
 */
export function p5AdoptedAdmissionFor(campaignId: string): WriteAdmission | undefined {
  const binding = p5AdoptedBindingFor(campaignId);
  return binding
    ? buildCanonicalAdmission(
        PRODUCTION_INITIAL_SETUP_POLICY,
        "",
        undefined,
        undefined,
        undefined,
        undefined,
        binding,
      )
    : undefined;
}

/**
 * The v0.9 surfaces a campaign created under a PRE-v0.9 Runtime Contract must never accept: the six bootstrap record kinds (by key
 * space, whatever owner/facet a group claims), the WG_INITIAL_DELEGATION Referee branch, and the OPTION_A_V9 projection rules. The
 * captured-chronology initial-time route cannot be reached either, because it requires a Completion, which is one of the refused kinds.
 */
function legacyContractSurface(group: CommitGroup): Rejection | null {
  const refuse = (what: string) =>
    reject(
      "KEY_NOT_ADMITTED",
      `${what} is a v0.9 Initial Locality Bootstrap surface; this package was created under a pre-v0.9 Runtime Contract and does not accept it`,
      { reason: LEGACY_RUNTIME_CONTRACT_SURFACE },
    );
  if (group.owner === OWNER_WORLD_STATE && group.facet === FACET_WORLD_INITIAL_SETUP)
    return refuse("the world_initial_setup facet");
  // FORCE-1a: commitments and formations postdate it as well, and FORCE-2b's custody of a person rests on them
  if (group.owner === OWNER_MILITARY || group.facet === FACET_POPULATION_COMMITMENT)
    return refuse("a commitment or formation fact");
  if (group.facet === FACET_WORLD_PERSON_CUSTODY) return refuse("the custody of a person");
  // F-014B B2: GM-wait custody postdates every pre-v0.9 Runtime Contract: a package created under one does not accept it either
  if (gmWaitIsCustodyGroup(group)) return refuse("a GM-wait custody fact");
  for (const w of group.writes) {
    if (resolveWorkshopKey(w.key)) return refuse("a workshop qualification fact");
    const kind = resolveKey(w.key)?.kind.id;
    if (kind && (INITIAL_SETUP_FACT_KIND_IDS as readonly string[]).includes(kind))
      return refuse(`the ${kind} record`);
    if ((w.value as { operation?: unknown } | null)?.operation === REFEREE_OP_INITIAL_DELEGATION)
      return refuse("the WG_INITIAL_DELEGATION_CLASSIFY Referee operation");
  }
  if (
    canonicalEqual(group.rule, INITIAL_COMPLETION_SCENE_CLOSURE_RULE) ||
    canonicalEqual(group.rule, INITIAL_COMPLETION_WORKFORCE_SCOPE_RULE)
  )
    return refuse("an OPTION_A_V9 projection rule");
  return null;
}

/**
 * FORCE-2a: the same refusal for the dormant workshop pickup occupancy. Nothing reaches it today: live admission and replay both refuse the
 * dormant surface first (`dormantOccupancyViolation`), and live Population dispatch does not route the pickup facet to `forceGroupCheck`,
 * so whoever opens the facet must add that route as well.
 */
export function pickupOfClaimedPersonCheck(
  group: CommitGroup,
  state: CampaignState,
): Rejection | null {
  const occ = PopulationWorkshopPickupOccupancySchema.safeParse(group.writes[0]?.value).data;
  return occ?.status === "OPEN" ? claimedPersonViolation(state.facts, occ.pc.pc_id) : null;
}

/**
 * FORCE-1a: the one route of both owners' rules, and of T8's (a claimed person is never made a player character), for a live group and a
 * replayed one; any other group is untouched. FORCE-2a adds to the same route a loss, the count it calls for, and what a recorded death
 * refuses, so that none of them can be judged live and forgotten on replay. FORCE-2b adds a capture and the custody that rests on it.
 */
function forceGroupCheck(group: CommitGroup, state: CampaignState): Rejection | null {
  // the dormant pickup occupancy has no writer; were one ever recorded, it holds its person like any other
  const heldForPickup = (unitId: string) =>
    state.facts.has(populationWorkshopPickupOccupancyKey(unitId));
  if (group.facet === FACET_MILITARY_CAPTURE)
    return militaryCaptureCheck(group, state, heldForPickup);
  if (group.facet === FACET_WORLD_PERSON_CUSTODY)
    return personCustodyGroupCheck(group, state, heldForPickup);
  if (group.owner === OWNER_MILITARY)
    return group.facet === FACET_MILITARY_LOSS
      ? militaryLossCheck(group, state, heldForPickup)
      : militaryGroupCheck(group, state);
  if (group.owner === OWNER_TEMPORAL_KERNEL) return populationCountCheck(group, state);
  if (group.owner === OWNER_ECONOMY) return deadCarrierCheck(group, state);
  if (group.owner !== OWNER_POPULATION) {
    for (const w of group.writes) {
      const pcId =
        w.key === PLAYER_CHARACTER_BINDING_KEY
          ? PlayerCharacterBindingSchema.safeParse(w.value).data?.active_pc.entity_id
          : factKind("pc_existence_contract").keyPattern.exec(w.key)?.[1];
      const claimed = pcId === undefined ? null : claimedPersonViolation(state.facts, pcId);
      if (claimed) return claimed;
    }
    return null;
  }
  if (group.facet === FACET_POPULATION_PC_OCCUPANCY)
    return occupancyOfClaimedPersonCheck(group, state);
  if (group.facet === FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY)
    return pickupOfClaimedPersonCheck(group, state);
  return group.facet === FACET_POPULATION_COMMITMENT
    ? populationCommitmentGroupCheck(group, state, heldForPickup)
    : null;
}

/** The reason a legacy package reports for a v0.9 surface (a stable, separately testable code). */
export const LEGACY_RUNTIME_CONTRACT_SURFACE = "LEGACY_RUNTIME_CONTRACT_SURFACE";

/**
 * The admission under which this build opens and extends a campaign created under a pre-v0.9 Runtime Contract: the canonical
 * admission for everything the old contract already admitted, with every v0.9 surface refused, at commit AND on replay. It carries its
 * own `historyVerificationId`, so checkpoint evidence earned under any other policy is never trusted and the first open replays
 * strictly (OB-030).
 */
/** P5 S0: the one refusal of the dormant workshop pickup possession surface (the commit core applies the same predicate before any admission). */
function dormantPossessionViolation(group: CommitGroup): Rejection | null {
  const key = reservedWorldWorkshopPickupPossessionKey(group);
  return key === undefined
    ? null
    : reject("KEY_NOT_ADMITTED", "dormant workshop pickup possession surface", { key });
}

/** P5 S1: the one refusal of the dormant typed GIP workshop pickup release surface (the commit core applies the same predicate before any admission). */
function dormantReleaseViolation(group: CommitGroup): Rejection | null {
  const key = reservedGipWorkshopPickupReleaseKey(group);
  return key === undefined
    ? null
    : reject("KEY_NOT_ADMITTED", "dormant workshop pickup release surface", { key });
}

/** P5 S2: the one refusal of the dormant Population workshop pickup occupancy surface (the commit core applies the same predicate before any admission). */
function dormantOccupancyViolation(group: CommitGroup): Rejection | null {
  const key = reservedPopulationWorkshopPickupOccupancyKey(group);
  return key === undefined
    ? null
    : reject("KEY_NOT_ADMITTED", "dormant workshop pickup occupancy surface", { key });
}

export function legacyContractAdmission(base: WriteAdmission): WriteAdmission {
  return {
    ...(base.initializeView ? { initializeView: base.initializeView } : {}),
    ...(base.committedView ? { committedView: base.committedView } : {}),
    ...(base.healthGuardEvidence
      ? { healthGuardEvidence: (view) => base.healthGuardEvidence!(view) }
      : {}),
    ...(base.historyCatalogueSha256 ? { historyCatalogueSha256: base.historyCatalogueSha256 } : {}),
    historyVerificationId: `${base.historyVerificationId ?? "structural"}+LEGACY-PRE-V9-RUNTIME-CONTRACT`,
    ...(base.checkpointVerifierId
      ? { checkpointVerifierId: `${base.checkpointVerifierId}+LEGACY-PRE-V9-RUNTIME-CONTRACT` }
      : {}),
    ...(base.historicalFenceAdmission
      ? { historicalFenceAdmission: (g, s) => base.historicalFenceAdmission!(g, s) }
      : {}),
    check: (group, state, history) =>
      legacyContractSurface(group) ?? base.check(group, state, history),
    verifyHistorical: (group, state, history, receipt) =>
      legacyContractSurface(group) ??
      base.verifyHistorical?.(group, state, history, receipt) ??
      null,
  };
}

export function identityMismatch(
  kind: FactKind,
  ids: readonly string[],
  value: unknown,
): string | null {
  const v = value as Record<string, unknown>;
  // ROADBED first-profile freight kinds: one shared statement of "the identity in the key is the identity in the value"
  const freight = freightIdentityMismatch(kind.id, ids, value);
  if (freight !== undefined) return freight;
  switch (kind.id) {
    case "world_profile":
      return v["world_id"] === ids[0] ? null : "world_id does not match the key";
    case "world_locus":
      return v["locus_id"] === ids[1] && (v["world"] as { entity_id: string }).entity_id === ids[0]
        ? null
        : "locus identity does not match the key";
    case "world_corridor": {
      const world = v["world"] as { entity_id: string };
      const from = v["from"] as { entity_id: string };
      const to = v["to"] as { entity_id: string };
      return world.entity_id === ids[0] && from.entity_id === ids[1] && to.entity_id === ids[2]
        ? null
        : "corridor identity does not match the key";
    }
    case "world_corridor_interval": {
      const world = v["world"] as { entity_id: string };
      const from = v["from"] as { entity_id: string };
      const to = v["to"] as { entity_id: string };
      return world.entity_id === ids[0] && from.entity_id === ids[1] && to.entity_id === ids[2]
        ? null
        : "authored interval identity does not match the key";
    }
    case "pc_existence_contract":
      return v["pc_id"] === ids[0] ? null : "pc_id does not match the key";
    case "player_character_binding":
    case "temporal_state":
    case "temporal_boundary_index":
    case "temporal_origin":
      return null;
    case "temporal_object":
      return v["object_id"] === ids[0] ? null : "object_id does not match the key";
    case "temporal_gm_wait_marker":
      return v["x"] === ids[0] ? null : "x does not match the key";
    case "temporal_gm_wait_pc_index":
      return v["pc_id"] === ids[0] ? null : "pc_id does not match the key";
    case "resolution_transaction":
    case "temporal_transaction_authority":
      return v["transaction_id"] === ids[0] ? null : "transaction_id does not match the key";
    case "military_formation":
      return v["formation_id"] === ids[0] ? null : "formation_id does not match the key";
    case "military_force_events":
    case "military_loss_register":
    case "military_capture_events":
    case "population_commitment":
    case "population_ledger":
    case "population_close":
      return v["ledger_id"] === ids[0] ? null : "ledger_id does not match the key";
    case "world_person_custody":
      return v["ledger_id"] === ids[0] && v["unit_id"] === ids[1]
        ? null
        : "ledger_id and unit_id do not match the key";
    case "production_reserve":
      return v["reserve_id"] === ids[0] ? null : "reserve_id does not match the key";
    case "production_claim":
      return v["claim_id"] === ids[0] ? null : "claim_id does not match the key";
    case "production_operation":
    case "production_completion":
      return v["operation_id"] === ids[0] ? null : "operation_id does not match the key";
    case "production_extraction_basis":
      return v["basis_id"] === ids[0] ? null : "basis_id does not match the key";
    case "production_extraction":
      return v["extraction_id"] === ids[0] ? null : "extraction_id does not match the key";
    case "production_source_delta":
      return v["delta_id"] === ids[0] ? null : "delta_id does not match the key";
    case "production_source_account": {
      const source = v["source"] as { source_key: string };
      const locality = v["locality"] as { world: { entity_id: string } };
      return source.source_key === ids[1] && locality.world.entity_id === ids[0]
        ? null
        : "source-resolution key does not match the account key";
    }
    case "world_source_condition": {
      const locality = v["locality"] as { world: { entity_id: string } };
      return v["source_key"] === ids[1] && locality.world.entity_id === ids[0]
        ? null
        : "source-resolution key does not match the key";
    }
    case "world_source_delivery": {
      const source = v["source"] as { fact_key: string };
      return v["delivery_id"] === ids[1] && source.fact_key.startsWith(`world/${ids[0]}/source/`)
        ? null
        : "delivery identity does not match the key";
    }
    case "pc_collection_commitment":
      return v["pc_id"] === ids[0] && v["act_id"] === ids[1]
        ? null
        : "pc_id and act_id do not match the key";
    case "pc_collection_request":
      return v["request_id"] === pcCollectionRequestId(ids[0]!, ids[1]!)
        ? null
        : "request_id does not match the key";
    case "pc_collection_mechanism":
      return v["pc_id"] === ids[0] && v["mechanism_id"] === ids[1]
        ? null
        : "pc_id and mechanism_id do not match the key";
    case "pc_collection_reach_decision":
      return v["pc_id"] === ids[0] && v["act_id"] === ids[1]
        ? null
        : "pc_id and act_id do not match the key";
    case "pc_intrinsic_clarification":
      return v["pc_id"] === ids[0] && v["clarification_id"] === ids[1]
        ? null
        : "pc_id and clarification_id do not match the key";
    case "pc_delegated_clarification":
      return v["pc_id"] === ids[0] && v["delegation_id"] === ids[1]
        ? null
        : "pc_id and delegation_id do not match the key";
    case "pc_collection_cycle_attestation":
      return v["pc_id"] === ids[0] &&
        (v["mechanism"] as { fact_key: string }).fact_key ===
          `pc/${ids[0]}/collection-mechanism/${ids[1]}`
        ? null
        : "pc_id and mechanism do not match the key";
    case "population_pc_representation":
      return v["pc_id"] === ids[0] ? null : "pc_id does not match the key";
    case "world_scene_closure": {
      const l = v["locality"] as { world_id: string; locus_id: string };
      return l.world_id === ids[0] && l.locus_id === ids[1]
        ? null
        : "the closure's world and locus do not match the key";
    }
    case "population_workforce_scope": {
      const l = v["locality"] as { world_id: string; locus_id: string };
      return l.world_id === ids[0] && l.locus_id === ids[1]
        ? null
        : "the scope's world and locus do not match the key";
    }
    case "pc_collection_cessation":
      return v["pc_id"] === ids[0] && v["act_id"] === ids[1]
        ? null
        : "pc_id and act_id do not match the key";
    case "production_pc_collection_termination":
      return v["termination_id"] === ids[0] ? null : "termination_id does not match the key";
    case "production_pc_collection_lapse":
      return v["lapse_id"] === ids[0] ? null : "lapse_id does not match the key";
    case "population_pc_occupancy":
      return v["pc_id"] === ids[0] ? null : "pc_id does not match the key";
    case "production_pc_collection_work":
      return v["work_id"] === ids[0] ? null : "work_id does not match the key";
    case "economy_demand":
      return v["demand_envelope_id"] === ids[0]
        ? null
        : "demand_envelope_id does not match the key";
    case "economy_request":
      return v["request_id"] === ids[0] ? null : "request_id does not match the key";
    case "economy_realization":
      return v["demand_envelope_id"] === ids[0]
        ? null
        : "demand_envelope_id does not match the key";
    case "economy_holding":
      return v["holding_id"] === ids[0] ? null : "holding_id does not match the key";
    case "economy_encumbrance": {
      const holding = v["holding"] as { fact_key: string; holding_id: string };
      return v["encumbrance_id"] === ids[1] &&
        holding.holding_id === ids[0] &&
        holding.fact_key === `economy/holding/${ids[0]}`
        ? null
        : "encumbrance identity does not match the key";
    }
    case "economy_reallocation":
      return v["reallocation_id"] === ids[0] ? null : "reallocation_id does not match the key";
    case "world_fallback_entity": {
      const locality = v["locality"] as { world: { entity_id: string } };
      return v["entity_id"] === ids[1] && locality.world.entity_id === ids[0]
        ? null
        : "entity identity does not match the key";
    }
    case "world_entity_transition": {
      const locus = v["locus"] as { from: { world: { entity_id: string } } };
      const entity = v["entity"] as { entity_id: string };
      return entity.entity_id === ids[1] && locus.from.world.entity_id === ids[0]
        ? null
        : "transition identity does not match the key";
    }
    case "world_actor_coupling":
      return v["actor_id"] === ids[0] ? null : "actor identity does not match the key";
    case "world_workshop_pickup_possession":
      return worldWorkshopPickupPossessionIdentityViolation(
        ids[0]!,
        ids[1]!,
        value as WorldWorkshopPickupPossession,
      );
    case "gip_workshop_pickup_release":
      return gipWorkshopPickupReleaseIdentityViolation(
        gipWorkshopPickupReleaseKey(ids[0]!, ids[1]!),
        value as GipWorkshopPickupRelease,
      );
    case "population_workshop_pickup_occupancy":
      return populationWorkshopPickupOccupancyIdentityViolation(
        populationWorkshopPickupOccupancyKey(ids[0]!),
        value as PopulationWorkshopPickupOccupancy,
      );
    case "world_pc_locus_custody":
      return v["pc_id"] === ids[0] ? null : "PC identity does not match the key";
    case "world_pc_current_viewing":
      return v["pc_id"] === ids[0] && v["viewing_id"] === ids[1]
        ? null
        : "PC and viewing identity do not match the key";
    case "actor_setup_placement":
    case "actor_physical_presence":
      return v["actor_id"] === ids[0] ? null : "actor identity does not match the key";
    case "world_setup_closure":
      return (v["world"] as { entity_id: string }).entity_id === ids[0]
        ? null
        : "world identity does not match the key";
    case "actor_raw_sensory_state":
      return v["actor_id"] === ids[0] ? null : "actor identity does not match the key";
    case "world_acoustic_emission":
      return v["emission_id"] === ids[2] &&
        (v["world"] as { entity_id: string }).entity_id === ids[0] &&
        (v["locus"] as { entity_id: string }).entity_id === ids[1]
        ? null
        : "emission identity does not match the key";
    case "logistics_commitment": {
      const moved = v["moved"] as { entity_id: string };
      const origin = v["origin"] as { world: { entity_id: string } };
      return moved.entity_id === ids[1] && origin.world.entity_id === ids[0]
        ? null
        : "commitment identity does not match the key";
    }
    case "logistics_transfer": {
      const moved = v["moved"] as { fact_key: string; entity_id: string };
      return moved.entity_id === ids[1] &&
        (moved.fact_key === `world/${ids[0]}/entity/${ids[1]}` ||
          moved.fact_key === worldPcLocusCustodyKey(ids[1]!))
        ? null
        : "transfer identity does not match the key";
    }
    case "logistics_delivery": {
      const subject = v["subject"] as { entity_id: string };
      const to = (v["outcome"] as { destination: { world: { entity_id: string } } }).destination;
      return subject.entity_id === ids[1] && to.world.entity_id === ids[0]
        ? null
        : "delivery identity does not match the key";
    }
    case "named_actor_capability_basis":
    case "named_actor_capability":
      return v["actor_id"] === ids[0] && v["capability_id"] === ids[1]
        ? null
        : "actor and capability identity does not match the key";
    case "pc_intrinsic_amendment": {
      const event = PcIntrinsicAmendmentSchema.parse(value);
      return event.new_intrinsic_state.pc_id === ids[0] &&
        event.new_intrinsic_state.capability_id === ids[1] &&
        event.causal_basis.process_id === ids[2]
        ? null
        : "intrinsic amendment identity does not match the key";
    }
    case "pc_capability_basis":
    case "pc_capability":
      return v["pc_id"] === ids[0] && v["capability_id"] === ids[1]
        ? null
        : "PC and capability identity does not match the key";
    case "pc_standing_instruction_ledger_head":
      return v["pc_id"] === ids[0] ? null : "pc_id does not match the key";
    case "pc_standing_instruction_ledger_version":
      return v["pc_id"] === ids[0] && String(v["sequence"]) === ids[1]
        ? null
        : "pc_id and sequence do not match the key";
    case "pc_movement_commitment":
      return v["pc_id"] === ids[0] ? null : "PC identity does not match the key";
    case "pc_movement_request":
      return (v["subject"] as { entity_id: string }).entity_id === ids[0]
        ? null
        : "PC identity does not match the key";
    case "epistemic_access_event":
      return v["event_id"] === ids[0] ? null : "event identity does not match the key";
    case "epistemic_accessible_packet":
      return v["recipient"] === ids[1] ? null : "recipient identity does not match the key";
    case "epistemic_sealed_provenance":
      return v["recipient"] === ids[1] &&
        (v["event"] as { fact_key: string }).fact_key === `access/${ids[0]}/event`
        ? null
        : "event and recipient identity does not match the key";
    case "world_setup_place_correspondence":
      return v["world_id"] === ids[0] && v["pc_id"] === ids[1]
        ? null
        : "world and PC identity do not match the key";
    case "epistemic_setup_acquisition":
    case "epistemic_setup_earned_place":
      return v["pc_id"] === ids[0] ? null : "PC identity does not match the key";
    case "gip_institution_identity":
      return v["institution_id"] === ids[0] ? null : "institution_id does not match the key";
    case "gip_office_authority_locus":
      return v["institution_id"] === ids[0] && v["office_id"] === ids[1]
        ? null
        : "institution and office identity does not match the key";
    case "gip_office_holder_change":
    case "gip_office_founding":
      return v["institution_id"] === ids[0] && v["office_id"] === ids[1]
        ? null
        : "institution and office identity does not match the key";
    case "gip_scope_binding":
      return v["institution_id"] === ids[0] &&
        v["office_id"] === ids[1] &&
        v["scope_binding_id"] === ids[2]
        ? null
        : "institution, office and scope binding identity does not match the key";
    case "gip_governance_instrument":
      return v["instrument_id"] === ids[0] ? null : "instrument_id does not match the key";
    case "gip_sunset_enrollment":
      // a fixed key space of one slot: the key embeds no identity
      return null;
    case "diplomacy_external_recognition":
      return v["recognition_id"] === ids[0] ? null : "recognition_id does not match the key";
    case "diplomacy_claim_dispute":
      return v["dispute_id"] === ids[0] ? null : "dispute_id does not match the key";
    case "diplomacy_relation_edge":
      return v["relation_id"] === ids[0] ? null : "relation_id does not match the key";
    case "diplomacy_framework":
      return v["framework_id"] === ids[0] ? null : "framework_id does not match the key";
    case "kti_development_object":
      return v["object_id"] === ids[0]
        ? null
        : "development-object identity does not match the key";
    case "kti_transfer_basis":
    case "kti_transfer_package":
      return v["package_id"] === ids[0] ? null : "package identity does not match the key";
    case "culture_update_context":
      return v["update_id"] === ids[0] ? null : "update identity does not match the key";
    case "culture_shared_meaning":
      return v["slot_id"] === ids[0] ? null : "state slot identity does not match the key";
    case "culture_adjudication_decision":
      return v["culture_update_id"] === ids[0] ? null : "culture_update_id does not match the key";
    case "referee_decision":
      return v["task_id"] === ids[0] ? null : "task_id does not match the key";
    case "initial_setup_input":
    case "initial_setup_grant":
    case "initial_setup_disposition":
      return v["world_id"] === ids[0] && v["locus_id"] === ids[1] && v["setup_id"] === ids[2]
        ? null
        : "world, locus and setup identity do not match the key";
    case "initial_actor_setup_issue":
      return v["world_id"] === ids[0] &&
        v["locus_id"] === ids[1] &&
        v["completion_digest"] === ids[2]
        ? null
        : "MS issue identity does not match its key";
    case "initial_actor_setup_response":
      return v["world_id"] === ids[0] && v["locus_id"] === ids[1]
        ? null
        : "MS response locality differs";
    case "named_actor_existence_basis":
      return v["actor_id"] === ids[0] ? null : "MS actor identity differs";
    case "named_actor_civic_initial_profile_v1":
      return v["actor_id"] === ids[0]
        ? null
        : "civic profile actor identity does not match the key";
    case "gip_civic_initial_competence_v1":
      return v["institution_id"] === ids[0] && v["office_id"] === ids[1]
        ? null
        : "civic competence institution and office identity do not match the key";
    case "initial_setup_invocation":
      return v["world_id"] === ids[0] &&
        v["locus_id"] === ids[1] &&
        (v["phase"] === "SCOPE" ? v["setup_id"] === ids[2] : ids[2] === undefined)
        ? null
        : "world, locus, phase and setup identity do not match the key";
    case "initial_setup_response":
      return v["world_id"] === ids[0] &&
        v["locus_id"] === ids[1] &&
        v["setup_id"] === ids[2] &&
        v["phase"] === ids[3]
        ? null
        : "world, locus, setup and phase identity do not match the key";
    case "initial_locality_completion":
      return v["world_id"] === ids[0] && v["locus_id"] === ids[1]
        ? null
        : "world and locus identity do not match the key";
    case "causal_draw_precommit":
    case "causal_draw_result":
      return v["draw_id"] === `cdraw:v1:${ids[0]}` ? null : "draw_id does not match the key";
    case "population_cohort": {
      const ref = v["ref"] as { cohort_id: string; scope: { ledger_id: string } };
      return ref.cohort_id === ids[1] && ref.scope.ledger_id === ids[0]
        ? null
        : "cohort identity does not match the key";
    }
    default: {
      // Exhaustiveness is preserved: the only ids not listed above are the freight kinds, each answered by
      // `freightIdentityMismatch` before this switch. A new kind without its own case fails to typecheck here.
      const answeredAbove: (typeof FREIGHT_FACT_KIND_IDS)[number] = kind.id;
      return `no identity rule is stated for ${answeredAbove}`;
    }
  }
}

function dependencyCheck(
  kind: FactKind,
  group: CommitGroup,
  state: CampaignState,
  key: string,
  value: unknown,
): Rejection | null {
  switch (kind.id) {
    case "world_locus":
      return checkLocus(group, state, key, value);
    case "world_corridor":
      return checkCorridor(group, state, key, value);
    case "world_corridor_interval":
      return checkCorridorInterval(group, state, key, value);
    case "pc_existence_contract":
      return checkExistenceContract(group, state, value);
    case "player_character_binding":
      return checkBinding(group, state, value);
    default:
      return null;
  }
}
import {
  gipWorkshopPickupReleaseIdentityViolation,
  gipWorkshopPickupReleaseKey,
  namedActorExistenceBasisKey,
  populationWorkshopPickupOccupancyIdentityViolation,
  PopulationWorkshopPickupOccupancySchema,
  populationWorkshopPickupOccupancyKey,
  reservedGipWorkshopPickupReleaseKey,
  reservedPopulationWorkshopPickupOccupancyKey,
  reservedWorldWorkshopPickupPossessionKey,
  worldWorkshopPickupPossessionIdentityViolation,
  type GipWorkshopPickupRelease,
  type PopulationWorkshopPickupOccupancy,
  type WorldWorkshopPickupPossession,
} from "@immortalis/contracts";
import { msActorGroupCheck } from "../ms-setup/admission.ts";
import { initializeMsFence, advanceMsFence, msFenceCheck } from "../ms-setup/fence.ts";
import { advanceGipOwnerHead, initializeGipOwnerHead } from "../freight/gip-owner-head.ts";
import { MS_HISTORY_POLICY_SUFFIX } from "../ms-setup/rules.ts";
