import {
  FACET_GIP_INSTITUTION_IDENTITY,
  FACET_GIP_WORKSHOP_PICKUP_RELEASE,
  FACET_PLAYER_CHARACTER_BINDING,
  FACET_WORLD_FALLBACK_ENTITY,
  PICKUP_RELEASE_CONSTITUTION_SECTION,
  PLAYER_CHARACTER_BINDING_KEY,
  economyRequestId,
  gipInstitutionIdentityKey,
  gipOfficeAuthorityLocusKey,
  gipScopeBindingKey,
  gipWorkshopPickupReleaseKey,
  productionOutputReference,
  worldFallbackEntityKey,
  worldLocusKey,
  worldProfileKey,
  type GipWorkshopPickupRelease,
  type GipWorkshopPickupReleaseRecord,
  type PickupReleaseConstitution,
  type PickupReleaseTerms,
  type WorldWorkshopPickupPossession,
} from "@immortalis/contracts";
import { sha256Canonical } from "../../packages/engine/src/hash.ts";
import { GIP_WORKSHOP_PICKUP_RELEASE_RULE } from "../../packages/engine/src/owners/registry.ts";
import { noncanonicalPossession } from "./p5-s0-possession-fixture.ts";

/**
 * P5 S1 TEST SUPPORT. Nothing here is production code, and nothing here is a source receipt.
 *
 * The values below are well-shaped, internally consistent and entirely NONCANONICAL: no profile was adopted, no founding source,
 * constitution, holder, signer or purpose exists behind any pin, no message was signed, no commit produced any receipt and no
 * campaign holds any of these facts. They exercise SHAPE, STRUCTURAL TRANSITION and REFUSAL only (the S1 acceptance boundary).
 * They are never evidence of an original exercise, an authority or an adopted profile, and no test may treat a pass of a
 * structural comparison as admission.
 */
export const S1_WORLD = "p5-world";
export const S1_LOCUS = "p5-locus";
export const S1_DEMAND = "p5-demand";
export const S1_REQUEST = economyRequestId(S1_DEMAND);
export const S1_OPERATION = S1_REQUEST;
export const S1_REF = productionOutputReference(S1_OPERATION);
export const S1_KEY = gipWorkshopPickupReleaseKey(S1_WORLD, S1_OPERATION);
export const S1_V1_GROUP = "p5-fixture-release-v1-group";
export const S1_V2_GROUP = "p5-fixture-release-v2-group";

const INSTITUTION = "p5-fixture-institution";
const OFFICE = "p5-fixture-release-office";
const BINDING = "p5-fixture-scope-binding";
const HOLDER = "p5-fixture-holder";
const SIGNER = "p5-fixture-signer";
const PURPOSE = "p5-fixture-purpose";
const PC = "p5-pc";
const ORDER_KEY = "p5-fixture/order/governing-order";
const sha = (c: string) => c.repeat(64);

export const S1_TERMS: PickupReleaseTerms = {
  permission: "RELEASE_POSSESSION",
  pickup: "ONE_UNPAID_SAME_LOCUS_PICKUP",
  payment: "NONE",
  title: "NOT_GRANTED",
  sunset: "NONE",
  effective: "AFTER_ORIGINAL_ACCEPTANCE_AND_CURRENT_AVAILABILITY",
  use: "SINGLE_USE",
  carry: "NONE",
  revocation: "HOLDER_BEFORE_DURABLE_ACCEPTANCE_ONLY",
};
const OUTPUT = {
  output_class: "p5-fixture-class",
  quantity: { amount: 1, unit: "p5-fixture-unit" },
  condition: "p5-fixture-condition",
};

/** Every fixture is returned as a fresh deep copy with no shared references, so a test that edits one field edits exactly one. */
const fresh = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export function noncanonicalConstitution(
  over: Partial<PickupReleaseConstitution> = {},
): PickupReleaseConstitution {
  return fresh({
    section: PICKUP_RELEASE_CONSTITUTION_SECTION,
    schema_version: 1,
    governing_order_key: ORDER_KEY,
    founding_source_id: "p5-fixture-founding-source",
    institution_id: INSTITUTION,
    office_id: OFFICE,
    scope_binding_id: BINDING,
    competence: {
      offer: "RELEASE_POSSESSION_OF_CONSERVED_OUTPUT_OF_THE_ONE_OPERATION",
      withdraw: "ONLY_BEFORE_DURABLE_ACCEPTANCE_OF_THE_PICKUP",
    },
    initial_holder_id: HOLDER,
    signer_key_id: SIGNER,
    source_purpose: PURPOSE,
    scope: {
      world_id: S1_WORLD,
      locus_id: S1_LOCUS,
      demand_id: S1_DEMAND,
      request_id: S1_REQUEST,
      operation_id: S1_OPERATION,
      conserved_reference: S1_REF,
      pc_id: PC,
      output: OUTPUT,
    },
    card: { text_sha256: sha("e") },
    terms: S1_TERMS,
    ...over,
  });
}
export const S1_CONSTITUTION_SHA256 = sha256Canonical(noncanonicalConstitution());

const gipPin = (key: string, group: string) => ({
  owner: "gip" as const,
  facet: FACET_GIP_INSTITUTION_IDENTITY as typeof FACET_GIP_INSTITUTION_IDENTITY,
  key,
  version: 1,
  group_id: group,
});
export const S1_V1_PIN = {
  owner: "gip" as const,
  facet: FACET_GIP_WORKSHOP_PICKUP_RELEASE as typeof FACET_GIP_WORKSHOP_PICKUP_RELEASE,
  key: S1_KEY,
  version: 1 as const,
  group_id: S1_V1_GROUP,
};
const holder = {
  holder_id: HOLDER,
  proof: gipPin(gipOfficeAuthorityLocusKey(INSTITUTION, OFFICE), "p5-fixture-holder-group"),
};

export function noncanonicalIssued(
  over: Partial<Extract<GipWorkshopPickupRelease, { status: "ISSUED" }>> = {},
): Extract<GipWorkshopPickupRelease, { status: "ISSUED" }> {
  return fresh({
    status: "ISSUED",
    schema_version: 1,
    campaign_id: "p5-campaign",
    profile: { profile_id: "p5-fixture-profile", raw_sha256: sha("a") },
    constitution_sha256: S1_CONSTITUTION_SHA256,
    policy: {
      source_rule_ref: GIP_WORKSHOP_PICKUP_RELEASE_RULE,
      history_verification_id: "p5-fixture-history",
      catalogue_sha256: sha("b"),
    },
    authority: {
      order: {
        owner: "p5_fixture_order_owner",
        facet: "p5_fixture_order_facet",
        key: ORDER_KEY,
        version: 1,
        group_id: "p5-fixture-order-group",
      },
      institution: gipPin(gipInstitutionIdentityKey(INSTITUTION), "p5-fixture-institution-group"),
      office: gipPin(gipOfficeAuthorityLocusKey(INSTITUTION, OFFICE), "p5-fixture-office-group"),
      scope_binding: gipPin(
        gipScopeBindingKey(INSTITUTION, OFFICE, BINDING),
        "p5-fixture-binding-group",
      ),
    },
    scope: {
      locality: {
        world: { fact_key: worldProfileKey(S1_WORLD), entity_id: S1_WORLD },
        locus: { fact_key: worldLocusKey(S1_WORLD, S1_LOCUS), entity_id: S1_LOCUS },
      },
      job: {
        demand_id: S1_DEMAND,
        request_id: S1_REQUEST,
        operation_id: S1_OPERATION,
        conserved_reference: S1_REF,
      },
      pc: {
        pc_id: PC,
        binding: {
          owner: "role_registry",
          facet: FACET_PLAYER_CHARACTER_BINDING,
          key: PLAYER_CHARACTER_BINDING_KEY,
          version: 1,
          group_id: "p5-fixture-pc-binding-group",
        },
      },
      output: OUTPUT,
      acceptance: {
        owner: "world_state",
        facet: FACET_WORLD_FALLBACK_ENTITY,
        key: worldFallbackEntityKey(S1_WORLD, S1_REF),
        version: 1,
      },
    },
    card: {
      fact: {
        owner: "world_state",
        facet: "p5_fixture_card_facet",
        key: "p5-fixture/card",
        version: 1,
        group_id: "p5-fixture-card-group",
      },
      fact_sha256: sha("7"),
      text_sha256: sha("e"),
    },
    terms: S1_TERMS,
    exercise: {
      act: "ISSUE",
      message_sha256: sha("1"),
      signer_key_id: SIGNER,
      purpose: PURPOSE,
      holder,
      source_receipt: {
        group_id: "p5-fixture-issue-source-group",
        intent_id: "p5-fixture-issue-source-intent",
        revision: 3,
        group_sha256: sha("2"),
      },
    },
    ...over,
  });
}

export function noncanonicalRevoked(
  issued = noncanonicalIssued(),
  over: Partial<Extract<GipWorkshopPickupRelease, { status: "REVOKED" }>> = {},
): Extract<GipWorkshopPickupRelease, { status: "REVOKED" }> {
  return fresh({
    ...issued,
    status: "REVOKED",
    revocation: {
      exercise: {
        act: "REVOKE",
        target: S1_V1_PIN,
        message_sha256: sha("3"),
        signer_key_id: SIGNER,
        purpose: PURPOSE,
        holder,
        source_receipt: {
          group_id: "p5-fixture-revoke-source-group",
          intent_id: "p5-fixture-revoke-source-intent",
          revision: 9,
          group_sha256: sha("4"),
        },
      },
      effective_cut: { at: { unit: "p5-fixture-time", value: 4100 }, release: S1_V1_PIN },
    },
    ...over,
  });
}

export const v1Record = (
  value: GipWorkshopPickupRelease = noncanonicalIssued(),
  over: Partial<GipWorkshopPickupReleaseRecord> = {},
): GipWorkshopPickupReleaseRecord => ({
  key: S1_KEY,
  version: 1,
  group_id: S1_V1_GROUP,
  value,
  ...over,
});
export const v2Record = (
  value: GipWorkshopPickupRelease = noncanonicalRevoked(),
  over: Partial<GipWorkshopPickupReleaseRecord> = {},
): GipWorkshopPickupReleaseRecord => ({
  key: S1_KEY,
  version: 2,
  group_id: S1_V2_GROUP,
  value,
  ...over,
});

/**
 * The S0 possession that names this release as its ORIGINAL v1: S0's own noncanonical fixture, overridden only where the S1 join needs
 * identities (S0 itself is untouched). Still a shape fixture: no acceptance, election or handling result exists behind any pin.
 */
export function noncanonicalJoinedPossession(
  release: GipWorkshopPickupRelease = noncanonicalIssued(),
  over: Partial<WorldWorkshopPickupPossession> = {},
): WorldWorkshopPickupPossession {
  const base = noncanonicalPossession();
  return fresh(
    noncanonicalPossession({
      campaign_id: release.campaign_id,
      profile_pin_sha256: release.profile.raw_sha256,
      policy: release.policy,
      conserved_reference: S1_REF,
      accepted: {
        object: {
          owner: "world_state",
          facet: FACET_WORLD_FALLBACK_ENTITY,
          key: worldFallbackEntityKey(S1_WORLD, S1_REF),
          version: 1,
          group_id: "p5-fixture-acceptance-group",
        },
        receipt: { ...base.accepted.receipt, group_id: "p5-fixture-acceptance-group" },
      },
      release: {
        pin: { ...S1_V1_PIN },
        exercise: {
          group_id: S1_V1_GROUP,
          intent_id: "p5-fixture-release-intent",
          revision: 7,
          group_sha256: sha("d"),
        },
      },
      pc: release.scope.pc,
      locality: {
        world: { fact_key: worldProfileKey(S1_WORLD), entity_id: S1_WORLD },
        locus: { fact_key: worldLocusKey(S1_WORLD, S1_LOCUS), entity_id: S1_LOCUS },
      },
      ...over,
    }),
  );
}
