// P5 Package A — the strict successor-source loader and the EMPTY adoption table, MECHANISM ONLY (T1, bounded, pre-adoption).
//
// Every document here is a wholly SYNTHETIC, labelled fixture in the successor format (never the Glassbell source, never adopted). A pass
// proves that the loader refuses what it must and derives what it must for a well-shaped document. It validates NO real source: F10
// (the real successor with a real key) is HOLD, as are adoption and every opening. The adoption table is empty and stays empty.
/* eslint-disable @typescript-eslint/no-explicit-any -- the tests tamper with an authored source document */
import { describe, expect, it } from "vitest";
import { PickupHandlingDurationSourceSchema } from "@immortalis/contracts";
import { WORKSHOP_PRODUCTION_PROFILES } from "../../packages/engine/src/owners/workshop/source.ts";
import {
  P5_ADOPTION_TABLE,
  P5_TIMING_ORDINARY_MEANS,
  loadP5WorkshopProfile,
  p5AdoptedAdmissionFor,
  p5AdoptionForCampaign,
  p5SignerKeyId,
  type P5LoadCode,
} from "../../packages/engine/src/owners/workshop/p5-profile.ts";
import {
  LEDGER_ID,
  PCID,
  SYNTHETIC_SPKI_BASE64,
  bytesOf,
  syntheticSuccessor,
} from "../support/p5-profile-fixture.ts";
import { populationLedgerKey } from "@immortalis/contracts";

const load = (doc: unknown) => loadP5WorkshopProfile(bytesOf(doc));
const codes = (doc: unknown): P5LoadCode[] => {
  const r = load(doc);
  return r.ok ? [] : [...new Set(r.refusals.map((x) => x.code))];
};
const mutate = (change: (doc: any) => void) => {
  const doc = syntheticSuccessor();
  change(doc);
  return doc;
};

describe("[controls] a well-shaped synthetic successor loads, and what is derived is a pure function of it", () => {
  it("loads, derives the native duration source (D = 5, floor 3), the Q13 premises and the declaration", () => {
    const r = load(syntheticSuccessor());
    expect(r.ok, JSON.stringify(r)).toBe(true);
    if (!r.ok) return;
    const native = PickupHandlingDurationSourceSchema.safeParse(r.value.timing);
    expect(native.success).toBe(true);
    expect(r.value.timing.reference.end.at.value - r.value.timing.reference.start.at.value).toBe(5);
    expect(r.value.timing.band.floor.value).toBe(3);
    expect(r.value.timing.premises.ordinary_means).toBe(P5_TIMING_ORDINARY_MEANS);
    expect(r.value.timing.premises.conditions).toEqual(
      [...r.value.timing.premises.conditions].sort(),
    );
    expect(r.value.timing.premises.scenario_id).toBe("workshop-opening-p5-synthetic-v1");
    expect(r.value.timing.basis).toBe(
      "0-2: SYNTHETIC FIXTURE reach. | 2-3: SYNTHETIC FIXTURE grip. | 3-5: SYNTHETIC FIXTURE lift.",
    );
    expect(r.value.q13.premises).toEqual({
      locality: { world_id: "p5-qualification-workshop-world", locus_id: "p5-workshop-bay" },
      pc_id: PCID,
      required_ledger_key: populationLedgerKey(LEDGER_ID),
      bounded_unit_ids: ["p5-workshop-local-demand-carrier"],
    });
    expect(r.value.raw_sha256).toMatch(/^[0-9a-f]{64}$/u);
    // pure: the same bytes give the same result
    const again = load(syntheticSuccessor());
    expect(again.ok && again.value.raw_sha256).toBe(r.value.raw_sha256);
  });

  it("the key id is the lowercase SHA-256 of the strict canonical DER, and only of one", () => {
    expect(p5SignerKeyId(SYNTHETIC_SPKI_BASE64)).toMatch(/^[0-9a-f]{64}$/u);
    expect(p5SignerKeyId("AAAA")).toBeUndefined();
    expect(p5SignerKeyId(SYNTHETIC_SPKI_BASE64.slice(0, -4))).toBeUndefined();
  });
});

describe("F1 — the original E and the amended draft are never adoptable", () => {
  it("each exchange draft format is refused by name, whatever else it carries", () => {
    for (const packet_format of [
      "immortalis-p5-source-candidate-exchange-v1",
      "immortalis-p5-source-candidate-exchange-v2",
    ])
      expect(codes({ ...syntheticSuccessor(), packet_format })).toEqual(["EXCHANGE_DRAFT_REFUSED"]);
    expect(codes({ packet_format: "immortalis-p5-source-candidate-exchange-v2" })).toEqual([
      "EXCHANGE_DRAFT_REFUSED",
    ]);
  });

  it("the draft's own gaps cannot parse: a null signer key, a null PC, a null digest, the draft's timing shape", () => {
    expect(codes(mutate((d) => (d.constitution.signer_key_id = null)))).toContain("SCHEMA_INVALID");
    expect(codes(mutate((d) => (d.constitution.scope.pc_id = null)))).toContain("SCHEMA_INVALID");
    expect(codes(mutate((d) => (d.signer.public_key_spki_der_base64 = null)))).toContain(
      "SCHEMA_INVALID",
    );
    expect(
      codes(
        mutate(
          (d) =>
            (d.producer_original_recipes[12].source_rule.actual_registered_rule_identity = null),
        ),
      ),
    ).toContain("SCHEMA_INVALID");
    expect(codes(mutate((d) => delete d.static_exact[3].value.physical_pins))).toContain(
      "SCHEMA_INVALID",
    );
    expect(codes(mutate((d) => (d.schema = "workshop-opening-glassbell-v4")))).toContain(
      "SCHEMA_INVALID",
    );
    // an unknown key anywhere strict is refused: the draft's adoption nulls are not part of the installed format
    expect(codes(mutate((d) => (d.identity.adopted_profile_digest = null)))).toContain(
      "SCHEMA_INVALID",
    );
    expect(codes(mutate((d) => delete d.provenance))).toContain("SCHEMA_INVALID");
  });

  it("bytes that are not UTF-8 JSON without a byte-order mark are refused", () => {
    const ok = bytesOf(syntheticSuccessor());
    expect(loadP5WorkshopProfile(new Uint8Array([0xef, 0xbb, 0xbf, ...ok])).ok).toBe(false);
    expect(loadP5WorkshopProfile(new Uint8Array([0xff, 0xfe, 0x00])).ok).toBe(false);
    expect(loadP5WorkshopProfile(new TextEncoder().encode("{")).ok).toBe(false);
  });
});

describe("F2 — key classes and recipes (D-4)", () => {
  it("a key classed twice in the static source is refused", () => {
    expect(codes(mutate((d) => (d.static_exact[1].key = d.static_exact[0].key)))).toContain(
      "STATIC_KEY_CLASSED_TWICE",
    );
  });

  it("a producer slot that carries a value is refused, the Q13 slots included", () => {
    expect(
      codes(mutate((d) => (d.producer_original_recipes[1].writes[0].value = { n: 1 }))),
    ).toEqual(["RECIPE_PRODUCER_SLOT_CARRIES_VALUE"]);
    expect(
      codes(mutate((d) => (d.producer_original_recipes[12].writes[0].value = { n: 1 }))),
    ).toEqual(["RECIPE_PRODUCER_SLOT_CARRIES_VALUE"]);
  });

  it("a recipe whose owner, facet or kind disagrees with the registry is refused", () => {
    expect(
      codes(mutate((d) => (d.producer_original_recipes[1].writes[0].kind = "world_locus"))),
    ).toContain("RECIPE_KIND_DISAGREES");
    expect(
      codes(mutate((d) => (d.producer_original_recipes[1].writes[0].owner = "economy"))),
    ).toContain("RECIPE_KIND_DISAGREES");
    expect(
      codes(mutate((d) => (d.producer_original_recipes[1].writes[0].slot = "nowhere/at/all"))),
    ).toContain("RECIPE_KIND_DISAGREES");
  });

  it("a static key re-declared as another kind is refused, and an incomplete or reordered recipe set is refused", () => {
    expect(
      codes(mutate((d) => (d.producer_original_recipes[0].writes[0].kind = "world_locus"))),
    ).toContain("RECIPE_STATIC_REDECLARED");
    expect(codes(mutate((d) => d.producer_original_recipes.pop()))).toContain(
      "RECIPE_SET_INCOMPLETE",
    );
    expect(codes(mutate((d) => d.producer_original_recipes.reverse()))).toContain(
      "RECIPE_SET_INCOMPLETE",
    );
  });

  it("Q13 must be exactly the ratified pair on this identity's two slots, under the registered rule's identity", () => {
    expect(
      codes(mutate((d) => d.producer_original_recipes[12].publication_groups.reverse())),
    ).toContain("Q13_RECIPE_INVALID");
    expect(
      codes(mutate((d) => d.producer_original_recipes[12].publication_groups.pop())),
    ).toContain("Q13_RECIPE_INVALID");
    expect(
      codes(
        mutate(
          (d) =>
            (d.producer_original_recipes[12].source_rule.actual_registered_rule_identity =
              "1".repeat(64)),
        ),
      ),
    ).toContain("Q13_RECIPE_INVALID");
    expect(codes(mutate((d) => d.closed_roster.q13_slot_exclusivity.slots.reverse()))).toContain(
      "Q13_RECIPE_INVALID",
    );
    expect(codes(mutate((d) => (d.closed_roster.extensions_allowed = true)))).toContain(
      "SCHEMA_INVALID",
    );
  });
});

describe("F3 — the authored timing", () => {
  const timing = (d: any) => d.static_exact[3].value;
  it("non-contiguous beats, D below the floor, a wrong unit and a D that is not end minus start are refused", () => {
    expect(codes(mutate((d) => (timing(d).authored_beats[1].from.value = 1)))).toContain(
      "TIMING_INVALID",
    );
    expect(codes(mutate((d) => (timing(d).floor.value = 6)))).toContain("TIMING_INVALID");
    expect(codes(mutate((d) => (timing(d).authored_beats[0].to.unit = "another-unit")))).toContain(
      "TIMING_INVALID",
    );
    expect(codes(mutate((d) => (timing(d).D.value = 4)))).toContain("TIMING_INVALID");
    expect(codes(mutate((d) => (timing(d).authored_beats[2].to.value = 6)))).toContain(
      "TIMING_INVALID",
    );
  });
  it("a chronology in another unit, a zero floor and a changed premise value are refused", () => {
    expect(
      codes(mutate((d) => (d.producer_original_inputs.chronology.time.unit = "other-unit"))),
    ).toContain("TIMING_INVALID");
    expect(codes(mutate((d) => (timing(d).floor.value = 0)))).toContain("TIMING_INVALID");
    // a pin that is not authored never becomes a default: removing it is a schema failure, not a fallback
    expect(codes(mutate((d) => delete timing(d).physical_pins.mass_g))).toContain("SCHEMA_INVALID");
  });
});

describe("F4 — constitution, card, order, key and the one PC", () => {
  it("a wrong card digest and a wrong governing-order key are refused", () => {
    expect(codes(mutate((d) => (d.constitution.card.text_sha256 = "2".repeat(64))))).toContain(
      "CONSTITUTION_INVALID",
    );
    expect(
      codes(
        mutate((d) => (d.constitution.governing_order_key = "gip/institution/another/identity")),
      ),
    ).toContain("CONSTITUTION_INVALID");
    expect(
      codes(mutate((d) => (d.constitution.governing_order_key = "world/x/profile"))),
    ).toContain("CONSTITUTION_INVALID");
  });
  it("a key id that is not the SHA-256 of the DER, a non-canonical SPKI and a GM-host assertion are refused", () => {
    expect(codes(mutate((d) => (d.constitution.signer_key_id = "3".repeat(64))))).toContain(
      "SIGNER_INVALID",
    );
    expect(codes(mutate((d) => (d.signer.signer_key_id_sha256_der = "3".repeat(64))))).toContain(
      "SIGNER_INVALID",
    );
    expect(codes(mutate((d) => (d.signer.public_key_spki_der_base64 = "AAAA")))).toContain(
      "SIGNER_INVALID",
    );
    expect(codes(mutate((d) => (d.signer.gm_host_use_authorized = true)))).toContain(
      "SIGNER_INVALID",
    );
    expect(codes(mutate((d) => (d.signer.holder = "someone-else")))).toContain("SIGNER_INVALID");
  });
  it("the PC must be the one fixed identity everywhere: contract scope, identity, Q13 input and terms", () => {
    expect(codes(mutate((d) => (d.constitution.scope.pc_id = "pc-another")))).toContain(
      "PC_ID_DISAGREES",
    );
    expect(codes(mutate((d) => (d.identity.pc_slot = "pc-another")))).toContain("PC_ID_DISAGREES");
    expect(codes(mutate((d) => (d.q13_adoption_input.pc_slot = "pc-another")))).toContain(
      "PC_ID_DISAGREES",
    );
    expect(
      codes(mutate((d) => (d.static_exact[2].value.eligible_pc_slot = "pc-another"))),
    ).toContain("PC_ID_DISAGREES");
  });
  it("one source, one order, one locality: every disagreement between the sections is refused", () => {
    expect(
      codes(mutate((d) => (d.q13_adoption_input.original_source_id = "another-source"))),
    ).toContain("IDENTITY_DISAGREES");
    expect(
      codes(mutate((d) => (d.q13_adoption_input.governing_order_id = "another-order"))),
    ).toContain("IDENTITY_DISAGREES");
    expect(
      codes(mutate((d) => (d.identity.release_key = "gip/workshop-pickup-release/x/y"))),
    ).toContain("IDENTITY_DISAGREES");
    expect(codes(mutate((d) => (d.constitution.scope.world_id = "another-world")))).toContain(
      "IDENTITY_DISAGREES",
    );
  });
  it("the bounded ledger is exactly the one the Q13 input bounds, and never counts the PC", () => {
    expect(
      codes(mutate((d) => (d.q13_adoption_input.bounded_unit_ids = ["unit-other"]))),
    ).toContain("LEDGER_DISAGREES");
    expect(
      codes(mutate((d) => (d.q13_adoption_input.ledger_slot = "population/another/ledger"))),
    ).toContain("LEDGER_DISAGREES");
    expect(
      codes(
        mutate((d) => {
          d.producer_original_inputs.population_ledger.units.push({
            unit_id: PCID,
            residence: "p5-workshop-bay",
            presence: "p5-workshop-bay",
            burden_allocation: null,
          });
          d.q13_adoption_input.bounded_unit_ids = ["p5-workshop-local-demand-carrier", PCID].sort();
        }),
      ),
    ).toContain("LEDGER_DISAGREES");
  });
});

describe("F9 — the adoption table is empty and no route exists", () => {
  it("no row, no adopted identity, no admission, no production profile", () => {
    expect(P5_ADOPTION_TABLE).toHaveLength(0);
    expect(Object.isFrozen(P5_ADOPTION_TABLE)).toBe(true);
    for (const id of ["p5-opening:x:y", "fixture:p5-q13:x", "campaign-1", ""])
      expect(p5AdoptionForCampaign(id)).toBeUndefined();
    expect(
      p5AdoptedAdmissionFor("p5-opening:workshop-opening-p5-glassbell-v1:" + "a".repeat(64)),
    ).toBeUndefined();
    expect(WORKSHOP_PRODUCTION_PROFILES).toHaveLength(0);
  });
  it("loading a well-shaped document does not adopt it", () => {
    const r = load(syntheticSuccessor());
    expect(r.ok).toBe(true);
    expect(P5_ADOPTION_TABLE).toHaveLength(0);
    expect(
      p5AdoptionForCampaign(
        `p5-opening:workshop-opening-p5-synthetic-v1:${r.ok ? r.value.raw_sha256 : ""}`,
      ),
    ).toBeUndefined();
  });
});
