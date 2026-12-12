// P5 Package A — the strict successor-source loader and the EMPTY adoption table, MECHANISM ONLY (T1, bounded, pre-adoption).
//
// Every document here is a SYNTHETIC, labelled fixture in the successor format (never the Glassbell source, never adopted); it carries the
// profile's PINNED original values only because the loader refuses a source that changes them. A pass proves that the loader refuses what
// it must and derives what it must for a well-shaped document, and that what it returns is a bounded intake verdict that is never
// adoptable and never QV-1. It validates NO real successor: F10 (the real successor with a real key) is HOLD, as are adoption and every
// opening. The adoption table is empty and stays empty. The real original E and the amended draft are tested as bytes in
// `p5-source-custody.test.ts`.
/* eslint-disable @typescript-eslint/no-explicit-any -- the tests tamper with an authored source document */
import { describe, expect, it } from "vitest";
import { PickupHandlingDurationSourceSchema } from "@immortalis/contracts";
import { p5AdoptedBindingFor } from "../../packages/engine/src/commit/p5-perimeter.ts";
import { WORKSHOP_PRODUCTION_PROFILES } from "../../packages/engine/src/owners/workshop/source.ts";
import {
  P5_ADOPTION_TABLE,
  P5_HELD_RECIPE_FIELDS,
  P5_Q13_SCOPE_RECEIPT_PREDECESSOR,
  P5_Q13_UNCHANGED_CUT_PREDECESSOR,
  P5_TIMING_ORDINARY_MEANS,
  loadP5WorkshopProfile,
  p5AdoptionForCampaign,
  p5SignerKeyId,
  type P5LoadCode,
} from "../../packages/engine/src/owners/p5-profile.ts";
import {
  LEDGER_ID,
  PCID,
  PROFILE_ID,
  SYNTHETIC_SPKI_BASE64,
  WORKFORCE_STATEMENT,
  bytesOf,
  syntheticSuccessor,
} from "../support/p5-profile-fixture.ts";
import { populationLedgerKey } from "@immortalis/contracts";

const load = (doc: unknown) => loadP5WorkshopProfile(bytesOf(doc));
const codes = (doc: unknown): P5LoadCode[] => {
  const r = load(doc);
  return r.ok ? [] : [...new Set(r.refusals.map((x) => x.code))];
};
/** the paths of the Q13 refusals a mutation earns (so a test names WHICH typed part of WHICH group was refused) */
const q13Paths = (doc: unknown): string[] => {
  const r = load(doc);
  return r.ok
    ? []
    : r.refusals
        .filter((x) => x.code === "Q13_RECIPE_INVALID")
        .map((x) => x.path ?? "")
        .sort();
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
    expect(r.value.timing.premises.scenario_id).toBe(PROFILE_ID);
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

describe("A3 — both Q13 groups are bound in every typed part, to the canonical whole-group write and to each other", () => {
  const q13 = (d: any) => d.producer_original_recipes[12];
  const P = "producer_original_recipes.Q13";
  it("[control] the exact pair earns no Q13 refusal, and the second group's two dependencies are the exact ratified statements", () => {
    expect(q13Paths(syntheticSuccessor())).toEqual([]);
    expect(q13(syntheticSuccessor()).publication_groups[1].requires.slice(0, 2)).toEqual([
      P5_Q13_SCOPE_RECEIPT_PREDECESSOR,
      P5_Q13_UNCHANGED_CUT_PREDECESSOR,
    ]);
    expect(P5_Q13_SCOPE_RECEIPT_PREDECESSOR).toBe(
      "first original scope receipt, version 1, same canonical instant",
    );
  });

  it("the SECOND group's owner, its nested write's owner, facet, kind, slot and version are each bound (mutation: each alone is refused, by path)", () => {
    const second = (d: any) => q13(d).publication_groups[1];
    const cases: [string, (d: any) => void, string][] = [
      ["group 2 owner", (d) => (second(d).owner = "economy"), `${P}.publication_groups[1].owner`],
      [
        "group 2 facet",
        (d) => (second(d).facet = "population_workforce_scope"),
        `${P}.publication_groups[1].owner`,
      ],
      [
        "group 2 nested owner",
        (d) => (second(d).writes[0].owner = "economy"),
        `${P}.publication_groups[1].writes[0]`,
      ],
      [
        "group 2 nested facet",
        (d) => (second(d).writes[0].facet = "population_workforce_scope"),
        `${P}.publication_groups[1].writes[0]`,
      ],
      [
        "group 2 nested kind",
        (d) => (second(d).writes[0].kind = "population_workforce_scope"),
        `${P}.publication_groups[1].writes[0]`,
      ],
      [
        "group 2 nested slot",
        (d) => (second(d).writes[0].slot = "population-pc/pc-other/representation"),
        `${P}.publication_groups[1].writes[0]`,
      ],
    ];
    for (const [label, change, path] of cases) {
      const found = q13Paths(mutate(change));
      expect(found, label).toContain(path);
    }
    // a second nested write is refused already by the strict schema (exactly one write per group), before any Q13 check
    expect(codes(mutate((d) => second(d).writes.push({ ...second(d).writes[0] })))).toContain(
      "SCHEMA_INVALID",
    );
    // the same for the FIRST group, and for a contradiction between a group and its own nested write
    const first = (d: any) => q13(d).publication_groups[0];
    for (const [label, change, path] of [
      [
        "group 1 owner",
        (d: any) => (first(d).owner = "economy"),
        `${P}.publication_groups[0].owner`,
      ],
      [
        "group 1 nested owner",
        (d: any) => (first(d).writes[0].owner = "economy"),
        `${P}.publication_groups[0].writes[0]`,
      ],
      [
        "group 1 nested kind",
        (d: any) => (first(d).writes[0].kind = "population_pc_representation"),
        `${P}.publication_groups[0].writes[0]`,
      ],
    ] as const)
      expect(q13Paths(mutate(change)), label).toContain(path);
    // the whole-group write list disagrees with the groups' own writes
    expect(
      q13Paths(mutate((d) => (q13(d).writes[1].facet = "population_workforce_scope"))),
    ).toContain(`${P}.writes`);
    expect(q13Paths(mutate((d) => q13(d).writes.reverse()))).toContain(`${P}.writes`);
  });

  it("group 2's dependency on the FIRST group's original scope receipt (same canonical instant) and on the unchanged cut is exact, ordered and present", () => {
    const requires = (d: any) => q13(d).publication_groups[1].requires;
    const path = `${P}.publication_groups[1].requires`;
    for (const [label, change] of [
      ["receipt dependency removed", (d: any) => requires(d).splice(0, 1)],
      ["receipt dependency replaced", (d: any) => (requires(d)[0] = "Q01")],
      [
        "receipt dependency reworded (another version)",
        (d: any) =>
          (requires(d)[0] = "first original scope receipt, version 2, same canonical instant"),
      ],
      [
        "receipt dependency reworded (another instant)",
        (d: any) => (requires(d)[0] = "first original scope receipt, version 1, any later instant"),
      ],
      ["the two dependencies swapped", (d: any) => requires(d).reverse()],
      ["unchanged-cut dependency removed", (d: any) => requires(d).splice(1, 1)],
      [
        "unchanged-cut dependency reworded",
        (d: any) => (requires(d)[1] = "reverify some first-group dependencies"),
      ],
      [
        "group 2 repeats the first group's ids instead",
        (d: any) => (q13(d).publication_groups[1].requires = ["Q01", "Q06", "Q07", "Q09"]),
      ],
    ] as const)
      expect(q13Paths(mutate(change)), label).toContain(path);
    // contradictory predecessor fields: the first group (or the milestone) naming the second group's own dependency
    for (const [label, change, where] of [
      [
        "group 1 depends on the scope receipt",
        (d: any) => q13(d).publication_groups[0].requires.push(P5_Q13_SCOPE_RECEIPT_PREDECESSOR),
        `${P}.publication_groups[0].requires`,
      ],
      [
        "the milestone depends on the unchanged cut",
        (d: any) => q13(d).requires.push(P5_Q13_UNCHANGED_CUT_PREDECESSOR),
        `${P}.requires`,
      ],
    ] as const)
      expect(q13Paths(mutate(change)), label).toContain(where);
  });

  it("group 1's dependency on Q01, Q06, Q07, Q09 must match, in order, the milestone's and the group's own (a mismatch in either is refused)", () => {
    for (const [label, change, where] of [
      [
        "group 1 reordered",
        (d: any) => q13(d).publication_groups[0].requires.splice(0, 2, "Q06", "Q01"),
        `${P}.publication_groups[0].requires`,
      ],
      [
        "group 1 loses Q09",
        (d: any) => (q13(d).publication_groups[0].requires = ["Q01", "Q06", "Q07"]),
        `${P}.publication_groups[0].requires`,
      ],
      [
        "milestone differs from group 1",
        (d: any) => (q13(d).requires = ["Q01", "Q06", "Q09", "Q07"]),
        `${P}.requires`,
      ],
      [
        "group 1 keeps only a prose requirement",
        (d: any) => (q13(d).publication_groups[0].requires = ["SYNTHETIC FIXTURE requirement"]),
        `${P}.publication_groups[0].requires`,
      ],
    ] as const)
      expect(q13Paths(mutate(change)), label).toContain(where);
  });

  it("the fields that are STILL PROSE ONLY are expressly HOLD: listed in the intake verdict, never claimed validated, and changing them neither loads nor refuses", () => {
    const r = load(syntheticSuccessor());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.intake.held_fields).toEqual(P5_HELD_RECIPE_FIELDS);
    for (const claim of [
      "Q13.operation",
      "Q13.epoch",
      "Q13.proof",
      "Q13.replay",
      "Q13.publication_groups[*].acceptance",
      "Q13.source_rule.authority",
    ])
      expect(r.value.intake.held_fields.join(" | "), claim).toContain(claim);
    expect(r.value.intake.adoptable).toBe(false);
    expect(r.value.intake.qv1).toBe("HOLD");
    // prose is not a gate: other wording in a held field changes nothing about what is typed
    const reworded = mutate((d) => {
      q13(d).epoch = "another epoch wording";
      q13(d).proof = "another proof wording";
      q13(d).publication_groups[0].acceptance = "another acceptance wording";
      q13(d).publication_groups[1].requires.push("a further prose requirement");
    });
    expect(q13Paths(reworded)).toEqual([]);
    expect(codes(reworded)).toEqual([]);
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
      p5AdoptedBindingFor("p5-opening:workshop-opening-p5-glassbell-v1:" + "a".repeat(64)),
    ).toBeUndefined();
    expect(WORKSHOP_PRODUCTION_PROFILES).toHaveLength(0);
  });
  it("loading a well-shaped document does not adopt it", () => {
    const r = load(syntheticSuccessor());
    expect(r.ok).toBe(true);
    expect(P5_ADOPTION_TABLE).toHaveLength(0);
    expect(
      p5AdoptionForCampaign(`p5-opening:${PROFILE_ID}:${r.ok ? r.value.raw_sha256 : ""}`),
    ).toBeUndefined();
  });
});

describe("A3 — typed contracts: nothing a `{}`, a placeholder or free prose carries can earn QV-1", () => {
  const recipe = (d: any, id: string) =>
    d.producer_original_recipes.find((r: { id: string }) => r.id === id);

  it("a successful load is a BOUNDED INTAKE verdict: never adoptable, never QV-1, the other recipes and inputs listed as HOLD", () => {
    const r = load(syntheticSuccessor());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const v = r.value.intake;
    expect(v.verdict).toBe("BOUNDED_INTAKE_QV1_HOLD");
    expect(v.adoptable).toBe(false);
    expect(v.qv1).toBe("HOLD");
    expect(v.typed_recipes).toEqual(["Q01", "Q07", "Q13"]);
    expect(v.hold_recipes).toHaveLength(21);
    for (const id of v.typed_recipes) expect(v.hold_recipes).not.toContain(id);
    expect(v.hold_recipes[0]).toBe("Q02");
    expect(v.hold_recipes.at(-1)).toBe("Q24");
    for (const k of ["actual_actor_source", "demand", "reserve", "institution", "card_locator"])
      expect(v.unvalidated_inputs).toContain(`producer_original_inputs.${k}`);
    for (const k of ["expected_scenario", "build_prerequisites"])
      expect(v.unvalidated_inputs).toContain(k);
    // no field of the result is an adopted digest, a campaign id or a verdict of success
    expect(Object.keys(r.value).sort()).toEqual([
      "intake",
      "profile",
      "q13",
      "raw_sha256",
      "timing",
    ]);
  });

  it("the PC-source binding recipe is typed: `{}`, null, prose, an extra key or any changed literal cannot parse", () => {
    for (const bad of [
      {},
      null,
      "SYNTHETIC FIXTURE prose",
      [],
      (x: any) => ({ ...x, extra: 1 }),
      (x: any) => ({ ...x, recipe: "P5_PC_SOURCE_BINDING_RECIPE_V2" }),
      (x: any) => ({ ...x, pc_id: "pc-another" }),
      (x: any) => ({ ...x, source: "AN_ACTUAL_PLAYER_CONTRACT_IS_SUPPLIED_HERE" }),
      (x: any) => ({ ...x, must_agree: [...x.must_agree].reverse() }),
      (x: any) => ({ ...x, must_agree: x.must_agree.slice(1) }),
      (x: any) => ({ ...x, acceptance: "ACCEPTED" }),
      (x: any) => ({ ...x, receipt: "RECEIPT_SUPPLIED" }),
      (x: any) => ({ ...x, expected_slot_substitutes_actual_binding: true }),
    ]) {
      const doc = mutate((d) => {
        const cur = d.producer_original_inputs.actual_original_pc_source;
        d.producer_original_inputs.actual_original_pc_source =
          typeof bad === "function" ? bad(cur) : bad;
      });
      expect(codes(doc), JSON.stringify(bad)).toEqual(["SCHEMA_INVALID"]);
    }
    // absent entirely
    expect(
      codes(mutate((d) => delete d.producer_original_inputs.actual_original_pc_source)),
    ).toEqual(["SCHEMA_INVALID"]);
  });

  it("the Q07 recipe must bind THIS PC's binding, custody and standing ledger after Q04 and Q06: a missing, wrong or prose recipe is refused", () => {
    for (const change of [
      (d: any) => (recipe(d, "Q07").writes = recipe(d, "Q07").writes.slice(0, 5)),
      (d: any) => (recipe(d, "Q07").writes[5].slot = "world-state/pc/pc-another/locus-custody"),
      (d: any) =>
        (recipe(d, "Q07").writes[3].slot = "role-registry/binding/role.some_other_character"),
      (d: any) => recipe(d, "Q07").writes.reverse(),
      (d: any) => (recipe(d, "Q07").requires = ["Q06", "Q04", "SYNTHETIC FIXTURE requirement"]),
      (d: any) => (recipe(d, "Q07").requires = ["authentic player native presence"]),
      (d: any) => (recipe(d, "Q07").requires = []),
    ])
      expect(codes(mutate(change)), String(change)).toContain("PC_SOURCE_RECIPE_INVALID");
  });

  it("Q01 must be exactly the two static source keys, and Q13 must follow Q01, Q06, Q07 and Q09 (never prose)", () => {
    expect(
      codes(mutate((d) => (recipe(d, "Q01").writes = [recipe(d, "Q01").writes[0]]))),
    ).toContain("RECIPE_CONTRACT_INCOMPLETE");
    expect(codes(mutate((d) => recipe(d, "Q01").writes.reverse()))).toContain(
      "RECIPE_CONTRACT_INCOMPLETE",
    );
    expect(
      codes(mutate((d) => (recipe(d, "Q13").requires = ["SYNTHETIC FIXTURE requirement"]))),
    ).toContain("Q13_RECIPE_INVALID");
    expect(
      codes(
        mutate(
          (d) =>
            (recipe(d, "Q13").publication_groups[0].requires = ["SYNTHETIC FIXTURE requirement"]),
        ),
      ),
    ).toContain("Q13_RECIPE_INVALID");
    expect(
      codes(mutate((d) => (recipe(d, "Q13").requires = ["Q01", "Q07", "Q06", "Q09"]))),
    ).toContain("Q13_RECIPE_INVALID");
  });

  it("the chronology, the ledger and the provenance are typed too: `{}`, prose and a malformed ledger cannot parse", () => {
    for (const key of ["chronology", "population_ledger"]) {
      expect(codes(mutate((d) => (d.producer_original_inputs[key] = {}))), key).toEqual([
        "SCHEMA_INVALID",
      ]);
      expect(codes(mutate((d) => (d.producer_original_inputs[key] = "prose"))), key).toEqual([
        "SCHEMA_INVALID",
      ]);
    }
    expect(codes(mutate((d) => (d.provenance = {})))).toEqual(["SCHEMA_INVALID"]);
    expect(codes(mutate((d) => (d.provenance = { note: "SYNTHETIC FIXTURE" })))).toEqual([
      "SCHEMA_INVALID",
    ]);
    expect(codes(mutate((d) => delete d.provenance.original_E.sha256))).toEqual(["SCHEMA_INVALID"]);
    expect(
      codes(mutate((d) => (d.producer_original_inputs.population_ledger.units = "none"))),
    ).toEqual(["SCHEMA_INVALID"]);
  });

  it("a placeholder in a recipe that has no typed contract earns nothing: it loads only as HOLD, never as a strict success", () => {
    const doc = mutate((d) => {
      recipe(d, "Q05").requires = ["{ANY_PLACEHOLDER}"];
      recipe(d, "Q05").proof = "TBD";
    });
    const r = load(doc);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.intake.hold_recipes).toContain("Q05");
    expect(r.value.intake.adoptable).toBe(false);
    expect(r.value.intake.qv1).toBe("HOLD");
  });
});

describe("A3 — the original pins: a source that changes an original premise is another source and cannot be offered as this identity", () => {
  const pinned = (change: (d: any) => void) => codes(mutate(change));

  it("the unchanged pins load; the profile identity and every identity id are pinned", () => {
    expect(load(syntheticSuccessor()).ok).toBe(true);
    expect(pinned((d) => (d.profile_id = "workshop-opening-p5-synthetic-v1"))).toContain(
      "ORIGINAL_PIN_CHANGED",
    );
    for (const k of ["world", "locus", "institution", "release_office", "holder", "demand"])
      expect(
        pinned((d) => (d.identity[k] = `${d.identity[k]}-changed`)),
        k,
      ).toContain("ORIGINAL_PIN_CHANGED");
  });

  it("the original timing is pinned: the reference span, D, the floor, the beat boundaries, the clock unit and the context band", () => {
    const t = (d: any) => d.static_exact[3].value;
    expect(pinned((d) => (t(d).floor.value = 4))).toContain("ORIGINAL_PIN_CHANGED");
    expect(
      pinned((d) => {
        t(d).reference_end.value = 6;
        t(d).D.value = 6;
        t(d).authored_beats[2].to.value = 6;
      }),
    ).toContain("ORIGINAL_PIN_CHANGED");
    expect(
      pinned((d) => {
        t(d).authored_beats[0].to.value = 1;
        t(d).authored_beats[1].from.value = 1;
      }),
    ).toContain("ORIGINAL_PIN_CHANGED");
    expect(pinned((d) => (t(d).coarse_context_band = "LONG_MOVEMENT"))).toContain(
      "ORIGINAL_PIN_CHANGED",
    );
    expect(pinned((d) => (t(d).id = "another-span"))).toContain("ORIGINAL_PIN_CHANGED");
  });

  it("the original physical premises are pinned, each one", () => {
    const pins = (d: any) => d.static_exact[3].value.physical_pins;
    for (const [k, v] of [
      ["reach_cm", 26],
      ["mass_g", 181],
      ["longest_edge_cm", 11],
      ["free_hands_used", 2],
      ["stationary", false],
      ["latch_or_tool", true],
      ["material_counterparty", true],
    ] as const)
      expect(
        pinned((d) => (pins(d)[k] = v)),
        k,
      ).toContain("ORIGINAL_PIN_CHANGED");
  });

  it("the starting chronology, the production start and the bounded ledger are pinned", () => {
    expect(pinned((d) => (d.producer_original_inputs.chronology.time.value = 1))).toContain(
      "ORIGINAL_PIN_CHANGED",
    );
    expect(
      pinned((d) => (d.producer_original_inputs.production_start.completion_at.value = 601)),
    ).toContain("ORIGINAL_PIN_CHANGED");
    expect(
      pinned((d) => (d.producer_original_inputs.production_start.reserve_id = "another-stock")),
    ).toContain("ORIGINAL_PIN_CHANGED");
    expect(pinned((d) => (d.producer_original_inputs.population_ledger.point.value = 1))).toContain(
      "ORIGINAL_PIN_CHANGED",
    );
    expect(
      pinned((d) => (d.producer_original_inputs.population_ledger.unit_class = "ANOTHER_CLASS")),
    ).toContain("ORIGINAL_PIN_CHANGED");
  });

  it("the Q13 declaration is pinned by author, source, act, form, ancestor and the digest of its exact statement", () => {
    for (const k of ["author", "author_act", "author_act_form"])
      expect(
        pinned((d) => (d.q13_adoption_input[k] = `${d.q13_adoption_input[k]} (changed)`)),
        k,
      ).toContain("ORIGINAL_PIN_CHANGED");
    expect(pinned((d) => (d.q13_adoption_input.source_ancestor_sha256 = "0".repeat(64)))).toContain(
      "ORIGINAL_PIN_CHANGED",
    );
    // trailing whitespace is refused outright (by the strict Text shape, before any pin)
    expect(
      codes(
        mutate(
          (d) =>
            (d.producer_original_inputs.workforce_scope.scope.statement = `${WORKFORCE_STATEMENT} `),
        ),
      ),
    ).not.toEqual([]);
    // one character of the authored statement is another statement
    for (const statement of [
      WORKFORCE_STATEMENT.replace("exists.", "exists!"),
      WORKFORCE_STATEMENT.replace("single", "only"),
      "SYNTHETIC FIXTURE: the one staff unit is the whole workforce.",
    ])
      expect(
        pinned((d) => (d.producer_original_inputs.workforce_scope.scope.statement = statement)),
        statement,
      ).toContain("ORIGINAL_PIN_CHANGED");
  });

  it("the ancestry is pinned: the original E and the v4 ancestor, by digest and bytes", () => {
    expect(pinned((d) => (d.provenance.original_E.sha256 = "0".repeat(64)))).toContain(
      "ORIGINAL_PIN_CHANGED",
    );
    expect(pinned((d) => (d.provenance.original_E.bytes = 67669))).toContain(
      "ORIGINAL_PIN_CHANGED",
    );
    expect(pinned((d) => (d.provenance.original_E.file = "another.json"))).toContain(
      "ORIGINAL_PIN_CHANGED",
    );
    expect(pinned((d) => (d.provenance.ancestor_sha256 = "0".repeat(64)))).toContain(
      "ORIGINAL_PIN_CHANGED",
    );
    expect(
      pinned((d) => (d.provenance.ancestor_profile = "workshop-opening-glassbell-v5")),
    ).toContain("ORIGINAL_PIN_CHANGED");
  });
});
