/* eslint-disable @typescript-eslint/no-explicit-any -- the tests build and tamper with an authored source document */
import { createHash } from "node:crypto";
import {
  populationLedgerKey,
  popPcRepresentationKey,
  popWorkforceScopeKey,
} from "@immortalis/contracts";
import { sha256Canonical } from "../../packages/engine/src/hash.ts";
import { P5_Q13_ORIGINAL_POPULATION_RULE } from "../../packages/engine/src/owners/p5-q13-rule.ts";
import { resolveKey } from "../../packages/engine/src/owners/registry.ts";
import {
  P5_Q13_REPRESENTATION_OPERATION,
  P5_Q13_SCOPE_OPERATION,
} from "../../packages/engine/src/population/p5-q13-producer.ts";
import { p5SignerKeyId } from "../../packages/engine/src/owners/workshop/p5-profile.ts";

/**
 * P5 Package A SYNTHETIC TEST SUPPORT. A complete, wholly SYNTHETIC successor-format document: every prose value is a labelled fixture,
 * every identity is the profile's own technical identifier, and the one public key is the published RFC 8032 test vector (a public key
 * only: no key is generated, held or used to sign anywhere in this repository). It is NOT the Glassbell source, NOT adopted, and a pass
 * proves only that the loader's rules hold for a well-shaped document. Real-source validation (F10) is HOLD.
 */
export const W = "p5-qualification-workshop-world";
export const L = "p5-workshop-bay";
export const PCID = "pc-p5-workshop-visitor";
export const UNIT = "b3-qualification-in-world-second-v1";
export const LEDGER_ID = "p5-workshop-local-demand-ledger";
export const CARRIER = "p5-workshop-local-demand-carrier";
export const CARD_TEXT = "SYNTHETIC FIXTURE: the card text for the designated visitor.";

/** RFC 8032 section 7.1 test vector 1: a PUBLISHED public key, used here only as bytes to be parsed */
const RFC8032_PUBLIC_KEY_HEX = "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a";
export const SYNTHETIC_SPKI_BASE64 = Buffer.from(
  "302a300506032b6570032100" + RFC8032_PUBLIC_KEY_HEX,
  "hex",
).toString("base64");
export const SYNTHETIC_KEY_ID = p5SignerKeyId(SYNTHETIC_SPKI_BASE64)!;

const time = (value: number) => ({ unit: UNIT, value });
const write = (slot: string) => {
  const kind = resolveKey(slot)!.kind;
  return { owner: kind.owner, facet: kind.facet, kind: kind.id, slot };
};
const recipe = (id: string, writes: object[], extra: object = {}) => ({
  id,
  classification: "PRODUCER_ORIGINAL",
  operation: `SYNTHETIC FIXTURE operation of ${id}`,
  epoch: "SYNTHETIC FIXTURE epoch",
  availability: "SYNTHETIC",
  writes,
  requires: ["SYNTHETIC FIXTURE requirement"],
  proof: "SYNTHETIC FIXTURE proof",
  ...extra,
});

export function syntheticSuccessor(): any {
  const scopeKey = popWorkforceScopeKey(W, L);
  const repKey = popPcRepresentationKey(PCID);
  const worldKey = `world/${W}/profile`;
  const locusKey = `world/${W}/locus/${L}`;
  const recipes = Array.from({ length: 24 }, (_, i) => {
    const id = `Q${String(i + 1).padStart(2, "0")}`;
    if (id === "Q01") return recipe(id, [write(worldKey), write(locusKey)]);
    if (id === "Q13")
      return recipe(id, [write(scopeKey), write(repKey)], {
        publication_groups: [
          {
            operation: P5_Q13_SCOPE_OPERATION,
            owner: "population",
            facet: "population_workforce_scope",
            writes: [{ ...write(scopeKey), expected_version: 0 }],
            requires: ["SYNTHETIC FIXTURE requirement"],
            acceptance: "SYNTHETIC FIXTURE acceptance",
          },
          {
            operation: P5_Q13_REPRESENTATION_OPERATION,
            owner: "population",
            facet: "population_pc_occupancy",
            writes: [{ ...write(repKey), expected_version: 0 }],
            requires: ["SYNTHETIC FIXTURE requirement"],
            acceptance: "SYNTHETIC FIXTURE acceptance",
          },
        ],
        writes_role: "SYNTHETIC FIXTURE",
        source_rule: {
          working_symbol: "P5_Q13_ORIGINAL_POPULATION_RULE",
          actual_registered_rule_identity: sha256Canonical(P5_Q13_ORIGINAL_POPULATION_RULE),
          authority: "SYNTHETIC FIXTURE authority",
        },
        replay: "SYNTHETIC FIXTURE replay",
      });
    return recipe(id, [write("temporal/state")]);
  });
  return {
    schema: "immortalis-p5-workshop-opening-v1",
    profile_id: "workshop-opening-p5-synthetic-v1",
    campaign_class: "QUALIFICATION",
    disposable_only: true,
    provenance: { note: "SYNTHETIC FIXTURE" },
    identity: {
      world: W,
      locus: L,
      pc_slot: PCID,
      institution: "p5-workshop-institution",
      release_office: "p5-workshop-release-keeper",
      holder: "p5-workshop-release-holder",
      demand: "p5-workshop-bracket-job",
      operation: "request:p5-workshop-bracket-job",
      conserved_reference: "durable:request:p5-workshop-bracket-job",
      release_key: `gip/workshop-pickup-release/${W}/request:p5-workshop-bracket-job`,
      accepted_key: `world/${W}/entity/durable:request:p5-workshop-bracket-job`,
      possession_key: `world/${W}/pickup-possession/durable:request:p5-workshop-bracket-job`,
      occupancy_key: `population-p5-pickup-occupancy/${PCID}`,
    },
    static_exact: [
      {
        key: worldKey,
        owner: "world_state",
        kind: "world_profile",
        value: {
          world_id: W,
          premise: "SYNTHETIC FIXTURE: one fictional bay.",
          reference_causal_basis: {
            mode: "ORIGINAL",
            established_canon: "SYNTHETIC FIXTURE canon.",
          },
          material_world_law_departures: [],
          insertion_supporting_constraints: [
            { aspect: "locus", statement: "SYNTHETIC FIXTURE: one bay." },
          ],
        },
      },
      {
        key: locusKey,
        owner: "world_state",
        kind: "world_locus",
        value: {
          locus_id: L,
          designation: "SYNTHETIC FIXTURE bay",
          world: { entity_id: W, fact_key: worldKey },
          constraints: [{ aspect: "pickup-terms-card", statement: CARD_TEXT }],
        },
      },
      {
        key: "profile/workshop-opening-p5-synthetic-v1/pickup-release-constitution/authored-terms",
        owner: "ORIGINAL_SETTING_SOURCE",
        kind: "STATIC_PROFILE_SECTION",
        value: {
          governing_order_id: "p5-workshop-opening-order-v1",
          authored_source_id: "p5-workshop-original-founding-stipulations-v1",
          institution_id: "p5-workshop-institution",
          office_id: "p5-workshop-release-keeper",
          initial_holder_id: "p5-workshop-release-holder",
          purpose: "P5_WORKSHOP_PICKUP_RELEASE",
          scope_binding_id: "p5-bracket-pickup-scope",
          world_id: W,
          locus_id: L,
          operation_id: "request:p5-workshop-bracket-job",
          conserved_output_reference: "durable:request:p5-workshop-bracket-job",
          eligible_pc_slot: PCID,
          power: ["ISSUE_ONE_OPTIONAL_UNPAID_PICKUP_PERMISSION"],
          excluded: ["TITLE", "TRANSFER"],
          rule: "SYNTHETIC FIXTURE rule.",
        },
      },
      {
        key: "profile/workshop-opening-p5-synthetic-v1/timing/p5-one-bracket-handling-span-v1",
        owner: "ORIGINAL_SETTING_SOURCE",
        kind: "STATIC_PROFILE_SECTION",
        value: {
          id: "p5-one-bracket-handling-span-v1",
          grade: "AUTHORED_FICTIONAL_SOURCE_FOR_ADOPTION",
          clock_unit: UNIT,
          scale: "ONE_SI_SECOND_PER_CANONICAL_UNIT",
          coarse_context_band: "BRIEF_STATIONARY_ONE_OBJECT_HANDLING",
          reference_start: time(0),
          reference_end: time(5),
          D: time(5),
          floor: time(3),
          authored_beats: [
            { from: time(0), to: time(2), motion: "SYNTHETIC FIXTURE reach." },
            { from: time(2), to: time(3), motion: "SYNTHETIC FIXTURE grip." },
            { from: time(3), to: time(5), motion: "SYNTHETIC FIXTURE lift." },
          ],
          floor_basis: "SYNTHETIC FIXTURE floor basis.",
          physical_pins: {
            reach_cm: 25,
            mass_g: 180,
            longest_edge_cm: 10,
            free_hands_used: 1,
            stationary: true,
            latch_or_tool: false,
            material_counterparty: false,
          },
          rule: "SYNTHETIC FIXTURE rule.",
        },
      },
    ],
    constitution: {
      section: "pickup_release_constitution",
      schema_version: 1,
      governing_order_key: "gip/institution/p5-workshop-institution/identity",
      founding_source_id: "p5-workshop-original-founding-stipulations-v1",
      institution_id: "p5-workshop-institution",
      office_id: "p5-workshop-release-keeper",
      scope_binding_id: "p5-bracket-pickup-scope",
      competence: {
        offer: "RELEASE_POSSESSION_OF_CONSERVED_OUTPUT_OF_THE_ONE_OPERATION",
        withdraw: "ONLY_BEFORE_DURABLE_ACCEPTANCE_OF_THE_PICKUP",
      },
      initial_holder_id: "p5-workshop-release-holder",
      signer_key_id: SYNTHETIC_KEY_ID,
      source_purpose: "P5_WORKSHOP_PICKUP_RELEASE",
      scope: {
        world_id: W,
        locus_id: L,
        demand_id: "p5-workshop-bracket-job",
        request_id: "request:p5-workshop-bracket-job",
        operation_id: "request:p5-workshop-bracket-job",
        conserved_reference: "durable:request:p5-workshop-bracket-job",
        pc_id: PCID,
        output: {
          output_class: "bracket",
          quantity: { amount: 1, unit: "unit" },
          condition: "finished",
        },
      },
      card: { text_sha256: createHash("sha256").update(CARD_TEXT, "utf8").digest("hex") },
      terms: {
        permission: "RELEASE_POSSESSION",
        pickup: "ONE_UNPAID_SAME_LOCUS_PICKUP",
        payment: "NONE",
        title: "NOT_GRANTED",
        sunset: "NONE",
        effective: "AFTER_ORIGINAL_ACCEPTANCE_AND_CURRENT_AVAILABILITY",
        use: "SINGLE_USE",
        carry: "NONE",
        revocation: "HOLDER_BEFORE_DURABLE_ACCEPTANCE_ONLY",
      },
    },
    signer: {
      algorithm: "Ed25519",
      public_key_spki_der_base64: SYNTHETIC_SPKI_BASE64,
      signer_key_id_sha256_der: SYNTHETIC_KEY_ID,
      holder: "p5-workshop-release-holder",
      office: "p5-workshop-release-keeper",
      purpose: "P5_WORKSHOP_PICKUP_RELEASE",
      custodian_identity: "SYNTHETIC FIXTURE: no custodian exists",
      custody_attestation: "SYNTHETIC FIXTURE: no attestation exists",
      gm_host_use_authorized: false,
    },
    producer_original_inputs: {
      chronology: {
        format: "immortalis-starting-chronology",
        format_version: 2,
        time: time(0),
        statement: "SYNTHETIC FIXTURE.",
        scale: "ONE_SI_SECOND_PER_CANONICAL_UNIT",
      },
      chalk_source: {},
      population_ledger: {
        ledger_id: LEDGER_ID,
        world_id: W,
        locus_id: L,
        unit_class: "HUMAN_WORKSHOP_STAFF",
        point: time(0),
        units: [{ unit_id: CARRIER, residence: L, presence: L, burden_allocation: null }],
      },
      workforce_scope: {
        world_id: W,
        locus_id: L,
        scope: { statement: "SYNTHETIC FIXTURE: the one staff unit is the whole workforce." },
      },
      expected_workforce_case: {},
      demand: {},
      demand_terms: {},
      reserve: {},
      production_start: {
        request_key: "economy/request/request:p5-workshop-bracket-job",
        reserve_id: "p5-workshop-bracket-stock",
        completion_at: time(600),
        transformation: {
          input_quantity: { amount: 1, unit: "unit" },
          output_class: "bracket",
          output_condition: "finished",
          output_quantity: { amount: 1, unit: "unit" },
        },
      },
      institution: {},
      institution_original_source_binding: {},
      offices: {},
      scopes: {},
      card_locator: {},
      actual_original_pc_source: {},
      example_player_posture: {},
      actual_actor_source: {},
      expected_actor_job: {},
    },
    producer_original_recipes: recipes,
    closed_roster: {
      mode: "DEFAULT_DENY_C1_RED_D",
      exact_recipe_rule: "SYNTHETIC FIXTURE rule.",
      enforcement: ["SYNTHETIC FIXTURE"],
      extensions_allowed: false,
      ooc_allowed: false,
      denied_conflict_slots_to_recheck: [],
      admitted_conflict_sensitive_consumers: [],
      absent_writer_families: [],
      boundary: "SYNTHETIC FIXTURE boundary.",
      q13_slot_exclusivity: {
        from: "campaign start under exact adopted profile",
        slots: [scopeKey, repKey],
        only_permitted_groups: [P5_Q13_SCOPE_OPERATION, P5_Q13_REPRESENTATION_OPERATION],
        status: "SYNTHETIC FIXTURE",
        foreign_existing_slot: "withhold",
        other_campaigns: "unchanged",
      },
      exact_whole_group_verification_status: "HOLD",
    },
    q13_adoption_input: {
      author: "SYNTHETIC FIXTURE author",
      original_source_id: "p5-workshop-original-founding-stipulations-v1",
      governing_order_id: "p5-workshop-opening-order-v1",
      author_act: "SYNTHETIC FIXTURE act",
      author_act_form: "SYNTHETIC FIXTURE form",
      source_ancestor_sha256: "0".repeat(64),
      declaration_field: "producer_original_inputs.workforce_scope.scope.statement",
      world: W,
      locus: L,
      pc_slot: PCID,
      ledger_slot: populationLedgerKey(LEDGER_ID),
      bounded_unit_ids: [CARRIER],
      sole_producer: "population",
    },
    expected_scenario: {},
    build_prerequisites: {},
    signer_and_original_receipt_requirements: {},
  };
}

export const bytesOf = (doc: unknown): Uint8Array =>
  new TextEncoder().encode(`${JSON.stringify(doc, null, 2)}\n`);
