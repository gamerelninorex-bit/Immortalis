import {
  FACET_POPULATION_PC_OCCUPANCY,
  FACET_POPULATION_WORKFORCE_SCOPE,
  FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY,
  PLAYER_CHARACTER_BINDING_KEY,
  PopulationWorkshopPickupOccupancySchema,
  popPcOccupancyKey,
  popPcRepresentationKey,
  popWorkforceScopeKey,
  populationWorkshopPickupOccupancyKey,
  worldLocusKey,
  worldProfileKey,
  type PickupHandlingDurationSource,
  type PopulationWorkshopPickupOccupancy,
  type PopulationWorkshopPickupOccupancyRecord,
  type WorldWorkshopPickupPossession,
} from "@immortalis/contracts";
import { sha256Canonical } from "../../packages/engine/src/hash.ts";
import { POPULATION_WORKSHOP_PICKUP_OCCUPANCY_RULE } from "../../packages/engine/src/owners/registry.ts";
import {
  P5_KEY,
  P5_LOCUS,
  P5_REF,
  P5_WORLD,
  noncanonicalPossession,
} from "./p5-s0-possession-fixture.ts";

/**
 * P5 S2 TEST SUPPORT. Nothing here is production code, and nothing here is a source receipt.
 *
 * The values below are well-shaped, internally consistent and entirely NONCANONICAL: no profile was adopted, no duration was authored
 * or reviewed (every number is a TEST COORDINATE chosen only to make the arithmetic checkable, not a calibration of any handling), no
 * election was accepted, no workforce scope or determination exists, no commit produced any receipt and no campaign holds any of
 * these facts. They exercise SHAPE, EXACT ARITHMETIC, STRUCTURAL TRANSITION and REFUSAL only (the S2 acceptance boundary). They are
 * never evidence of an original receipt, an eligibility, an authored span or an adopted profile, and no test may treat a pass of a
 * structural comparison as admission.
 */
export const S2_WORLD = P5_WORLD;
export const S2_LOCUS = P5_LOCUS;
export const S2_PC = "p5-pc";
export const S2_UNIT = "p5-fixture-time";
export const S2_KEY = populationWorkshopPickupOccupancyKey(S2_PC);
export const S2_V1_GROUP = "p5-fixture-occupancy-v1-group";
export const S2_V2_GROUP = "p5-fixture-occupancy-v2-group";

/** TEST COORDINATES, not a calibration: I (the earned first-option ordered cut) = 1000, S (the reconciled discharge) = 1100, D = 60 (reference 40 -> 100), floor 30, J = 1160. */
export const S2_I = { unit: S2_UNIT, value: 1000 };
export const S2_S = { unit: S2_UNIT, value: 1100 };
export const S2_D = { unit: S2_UNIT, value: 60 };
export const S2_J = { unit: S2_UNIT, value: 1160 };

const sha = (c: string) => c.repeat(64);

/** Every fixture is returned as a fresh deep copy with no shared references, so a test that edits one field edits exactly one. */
const fresh = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export const noncanonicalPremises = () =>
  fresh({
    scenario_id: "p5-fixture-scenario",
    object: { output_class: "p5-fixture-class", condition: "p5-fixture-condition" },
    pickup_position: "p5-fixture-cradle",
    ordinary_means: "p5-fixture-ordinary-means",
    conditions: ["p5-fixture-condition-a", "p5-fixture-condition-b"],
  });

export function noncanonicalDurationSource(
  over: Partial<PickupHandlingDurationSource> = {},
): PickupHandlingDurationSource {
  return fresh({
    schema_version: 1,
    source_id: "p5-fixture-duration-source",
    premises: noncanonicalPremises(),
    unit: S2_UNIT,
    reference: {
      start: { boundary: "p5-fixture-voluntary-reach", at: { unit: S2_UNIT, value: 40 } },
      end: { boundary: "p5-fixture-stable-grasp", at: { unit: S2_UNIT, value: 100 } },
    },
    band: {
      context_band: "p5-fixture-context-band",
      floor: { unit: S2_UNIT, value: 30 },
      basis: "p5 fixture floor basis (a test coordinate, not an authored calibration)",
    },
    basis: "p5 fixture reference basis (a test coordinate, not an authored calibration)",
    ...over,
  } as PickupHandlingDurationSource);
}
/** The engine-computed digest of the unmodified fixture source: the value a well-formed occupancy pins. */
export const S2_SOURCE_SHA256 = sha256Canonical(noncanonicalDurationSource());

type Open = Extract<PopulationWorkshopPickupOccupancy, { status: "OPEN" }>;
type Closed = Extract<PopulationWorkshopPickupOccupancy, { status: "CLOSED" }>;

const pin = (owner: string, facet: string, key: string, group: string, version = 1) => ({
  owner,
  facet,
  key,
  version,
  group_id: group,
});

/**
 * The interval with each instant under its OWN role: I is the earned first-option ordered cut (pinned to its own original fact), S the
 * reconciled discharge (pinned by its own structural witness), D and J as derived. NONCANONICAL: no cut was earned and nothing was reconciled.
 */
export const noncanonicalInterval = () =>
  fresh({
    ordered_cut: {
      at: S2_I,
      pin: pin(
        "p5_fixture_cut_owner",
        "p5_fixture_cut_facet",
        "p5-fixture/ordered-cut",
        "p5-fixture-cut-group",
      ),
    },
    start: S2_S,
    reconciliation: pin(
      "p5_fixture_reconciliation_owner",
      "p5_fixture_reconciliation_facet",
      "p5-fixture/reconciliation",
      "p5-fixture-reconciliation-group",
    ),
    duration: S2_D,
    end: S2_J,
  });

export function noncanonicalOpen(over: Partial<Open> = {}): Open {
  return fresh({
    status: "OPEN",
    schema_version: 1,
    campaign_id: "p5-campaign",
    profile: { profile_id: "p5-fixture-profile", raw_sha256: sha("a") },
    policy: {
      source_rule_ref: POPULATION_WORKSHOP_PICKUP_OCCUPANCY_RULE,
      history_verification_id: "p5-fixture-history",
      catalogue_sha256: sha("b"),
    },
    pc: {
      pc_id: S2_PC,
      binding: pin(
        "role_registry",
        "player_character_binding",
        PLAYER_CHARACTER_BINDING_KEY,
        "p5-fixture-binding-group",
      ),
    },
    locality: {
      world: { fact_key: worldProfileKey(S2_WORLD), entity_id: S2_WORLD },
      locus: { fact_key: worldLocusKey(S2_WORLD, S2_LOCUS), entity_id: S2_LOCUS },
    },
    election: {
      choice: pin(
        "p5_fixture_choice_owner",
        "p5_fixture_choice_facet",
        "p5-fixture/election/choice",
        "p5-fixture-choice-group",
      ),
      action: pin(
        "p5_fixture_action_owner",
        "p5_fixture_action_facet",
        "p5-fixture/election/action",
        "p5-fixture-action-group",
      ),
      accepted: {
        group_id: "p5-fixture-choice-group",
        intent_id: "p5-fixture-choice-intent",
        revision: 20,
        group_sha256: sha("1"),
      },
    },
    read: {
      basis: { at: S2_S, journal_revision: 30 },
      locus: pin(
        "world_state",
        "world_locus",
        worldLocusKey(S2_WORLD, S2_LOCUS),
        "p5-fixture-locus-group",
      ),
      occupancy: {
        legacy: { key: popPcOccupancyKey(S2_PC), state: "ABSENT", version: 0 },
        pickup: { key: S2_KEY, version: 0 },
      },
    },
    workforce: {
      status: "OUTSIDE_AGGREGATE",
      determination: pin(
        "population",
        FACET_POPULATION_PC_OCCUPANCY,
        popPcRepresentationKey(S2_PC),
        "p5-fixture-determination-group",
      ),
      scope: pin(
        "population",
        FACET_POPULATION_WORKFORCE_SCOPE,
        popWorkforceScopeKey(S2_WORLD, S2_LOCUS),
        "p5-fixture-scope-group",
      ),
    },
    premises: noncanonicalPremises(),
    duration: { source_sha256: S2_SOURCE_SHA256, source: noncanonicalDurationSource() },
    interval: noncanonicalInterval(),
    ...over,
  } as Open);
}

const closedBody = (): Omit<Closed, "terminal"> => {
  const { status: _status, ...body } = noncanonicalOpen();
  void _status;
  return { ...body, status: "CLOSED" } as Omit<Closed, "terminal">;
};

/** The successful arm: the original S0 possession receipt, earned at exactly J. */
export function noncanonicalClosedPossessed(): Closed {
  return fresh({
    ...closedBody(),
    terminal: {
      arm: "POSSESSED",
      possession: {
        owner: "world_state" as const,
        facet: "world_workshop_pickup_possession" as const,
        key: P5_KEY,
        version: 1 as const,
        group_id: "p5-fixture-possession-group",
      },
      receipt: {
        group_id: "p5-fixture-possession-group",
        intent_id: "p5-fixture-possession-intent",
        revision: 40,
        group_sha256: sha("2"),
      },
      earned_at: S2_J,
    },
  });
}

/** The refused arm: the original invalidating owner facts at exactly J, and NO refusal receipt (the arm has no field for one). */
export function noncanonicalClosedRefused(): Closed {
  return fresh({
    ...closedBody(),
    terminal: {
      arm: "REFUSED",
      at: S2_J,
      invalidating: [
        pin(
          "world_state",
          "world_fallback_physical_entity",
          `world/${S2_WORLD}/entity/${P5_REF}`,
          "p5-fixture-invalidator-group",
          2,
        ),
      ],
    },
  });
}

/** The proved-unstarted arm: the positively failed original premise (here Population's own determination, at a later version) and the earned time. */
export function noncanonicalClosedUnstarted(): Closed {
  return fresh({
    ...closedBody(),
    terminal: {
      arm: "UNSTARTED",
      failed_premise: pin(
        "population",
        FACET_POPULATION_PC_OCCUPANCY,
        popPcRepresentationKey(S2_PC),
        "p5-fixture-failed-premise-group",
        2,
      ),
      earned: { unit: S2_UNIT, value: 1130 },
    },
  });
}

export const v1Record = (
  value: PopulationWorkshopPickupOccupancy = noncanonicalOpen(),
  over: Partial<PopulationWorkshopPickupOccupancyRecord> = {},
): PopulationWorkshopPickupOccupancyRecord => ({
  key: S2_KEY,
  version: 1,
  group_id: S2_V1_GROUP,
  value,
  ...over,
});
export const v2Record = (
  value: PopulationWorkshopPickupOccupancy = noncanonicalClosedPossessed(),
  over: Partial<PopulationWorkshopPickupOccupancyRecord> = {},
): PopulationWorkshopPickupOccupancyRecord => ({
  key: S2_KEY,
  version: 2,
  group_id: S2_V2_GROUP,
  value,
  ...over,
});

/**
 * An S0 possession that structurally joins the POSSESSED closure: it repeats the occupancy's campaign, profile digest, policy, PC
 * binding and locality, sits at the address the closure pins, and is earned at exactly J. NONCANONICAL: no acceptance, release,
 * exercise or handling result exists behind it.
 */
export function noncanonicalJoinedPossession(
  value: Closed = noncanonicalClosedPossessed(),
): WorldWorkshopPickupPossession {
  return noncanonicalPossession({
    campaign_id: value.campaign_id,
    profile_pin_sha256: value.profile.raw_sha256,
    policy: value.policy,
    pc: value.pc,
    locality: value.locality,
    earned_at: value.interval.end,
  });
}

/** A fixture value must parse through the schema it claims to satisfy (guards the fixture itself against drift). */
export const parsed = (value: unknown) => PopulationWorkshopPickupOccupancySchema.parse(value);
export const OCCUPANCY_FACET = FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY;
