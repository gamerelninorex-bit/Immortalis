import {
  PLAYER_CHARACTER_BINDING_KEY,
  worldWorkshopPickupPossessionKey,
  type WorldWorkshopPickupPossession,
} from "@immortalis/contracts";
import { WORLD_WORKSHOP_PICKUP_POSSESSION_RULE } from "../../packages/engine/src/owners/registry.ts";

/**
 * P5 S0 TEST SUPPORT. Nothing here is production code, and nothing here is a source receipt.
 *
 * The values below are well-shaped, internally consistent and entirely NONCANONICAL: no original acceptance, release, exercise,
 * election or handling result exists behind any pin, no commit produced any receipt, and no campaign holds any of these facts. They
 * exercise SHAPE and REFUSAL only (the S0 acceptance boundary). They are never evidence of an original cause, a positive possession
 * or a runtime positive, and no test may treat a pass of the shape check as admission.
 */
export const P5_WORLD = "p5-world";
export const P5_LOCUS = "p5-locus";
export const P5_REF = "durable:p5-operation";
export const P5_KEY = worldWorkshopPickupPossessionKey(P5_WORLD, P5_REF);

const sha = (c: string) => c.repeat(64);

export function noncanonicalPossession(
  over: Partial<WorldWorkshopPickupPossession> = {},
): WorldWorkshopPickupPossession {
  return {
    campaign_id: "p5-campaign",
    profile_pin_sha256: sha("a"),
    policy: {
      source_rule_ref: WORLD_WORKSHOP_PICKUP_POSSESSION_RULE,
      history_verification_id: "p5-fixture-history",
      catalogue_sha256: sha("b"),
    },
    conserved_reference: P5_REF,
    accepted: {
      object: {
        owner: "world_state",
        facet: "world_fallback_physical_entity",
        key: `world/${P5_WORLD}/entity/${P5_REF}`,
        version: 1,
        group_id: "p5-fixture-acceptance-group",
      },
      receipt: {
        group_id: "p5-fixture-acceptance-group",
        intent_id: "p5-fixture-acceptance-intent",
        revision: 5,
        group_sha256: sha("c"),
      },
    },
    release: {
      pin: {
        owner: "gip",
        facet: "gip_institution_identity",
        key: "gip/instrument/p5-fixture-release",
        version: 1,
        group_id: "p5-fixture-release-group",
      },
      exercise: {
        group_id: "p5-fixture-release-group",
        intent_id: "p5-fixture-release-intent",
        revision: 7,
        group_sha256: sha("d"),
      },
    },
    pc: {
      pc_id: "p5-pc",
      binding: {
        owner: "role_registry",
        facet: "player_character_binding",
        key: PLAYER_CHARACTER_BINDING_KEY,
        version: 1,
        group_id: "p5-fixture-binding-group",
      },
    },
    locality: {
      world: { fact_key: `world/${P5_WORLD}/profile`, entity_id: P5_WORLD },
      locus: { fact_key: `world/${P5_WORLD}/locus/${P5_LOCUS}`, entity_id: P5_LOCUS },
    },
    result_cause: {
      owner: "p5_fixture_cause_owner",
      facet: "p5_fixture_cause_facet",
      key: "p5-fixture/cause/election-and-handling-result",
      version: 1,
      group_id: "p5-fixture-cause-group",
    },
    earned_at: { unit: "p5-fixture-time", value: 4200 },
    ...over,
  };
}
