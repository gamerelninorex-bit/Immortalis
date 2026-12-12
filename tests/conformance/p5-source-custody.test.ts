/* eslint-disable @typescript-eslint/no-explicit-any -- the tests read the retained real documents as untyped data */
// P5 Package A — SOURCE CUSTODY of the two real candidate documents, as bytes (T1, bounded, pre-adoption).
//
// BLUE's review (comment 7618910734, A3) required the real original E and the amended source draft to be tested by hash/identity and by
// refusal, with reproducible custody evidence kept in the repository: a format-only synthetic negative does not stand in for them. The two
// files in `tests/fixtures/p5-source-custody/` are the exact bytes BLUE verified. They are DATA: read, hashed, parsed and refused here;
// never installed, never adopted, never the production source. Nothing here signs, adopts, activates or writes a store.
//
// What this proves: (1) the retained bytes are the ratified bytes (length and SHA-256); (2) the loader refuses both by name and a
// re-labelled or altered copy cannot be adopted; (3) every original premise the loader pins (`P5_ORIGINAL_PINS`) is the premise those very
// bytes state, so the pins cannot drift from the source they claim to be, and a pin comparison discriminates (a changed premise differs).
// What it does NOT prove: that a successor source exists or is correct (F10 stays HOLD), or that anything is adopted.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  P5_WORKSHOP_PROFILE_FORMAT,
  popPcRepresentationKey,
  popWorkforceScopeKey,
} from "@immortalis/contracts";
import {
  P5_HELD_RECIPE_FIELDS,
  P5_ORIGINAL_PINS,
  P5_Q13_SCOPE_RECEIPT_PREDECESSOR,
  P5_Q13_UNCHANGED_CUT_PREDECESSOR,
  loadP5WorkshopProfile,
} from "../../packages/engine/src/owners/p5-profile.ts";
import {
  P5_Q13_REPRESENTATION_OPERATION,
  P5_Q13_SCOPE_OPERATION,
} from "../../packages/engine/src/owners/p5-q13-producer.ts";

const read = (name: string): Buffer =>
  readFileSync(fileURLToPath(new URL(`../fixtures/p5-source-custody/${name}`, import.meta.url)));
const sha = (b: Uint8Array): string => createHash("sha256").update(b).digest("hex");

/** the ratified custody facts of the two retained files (BLUE's verification; the amended draft is the one BLUE's A3 review names) */
const ORIGINAL_E = {
  file: "workshop-opening-p5-glassbell-v1-candidate.json",
  bytes: 67668,
  sha256: "39b1dd897a7be2f19cd97507a4705750f645a5c78af1a46159a4b3de154c27ac",
  format: "immortalis-p5-source-candidate-exchange-v1",
} as const;
const AMENDED_DRAFT = {
  file: "workshop-opening-p5-glassbell-v1-amended-source-draft.json",
  bytes: 77675,
  sha256: "96ab62e178dc62f8055c8f1fff8794f097172265de853d09e19e9b8c56d35ff9",
  format: "immortalis-p5-source-candidate-exchange-v2",
} as const;

/** the original premises a document states, in the one shape `P5_ORIGINAL_PINS` pins them (read from the document, never defaulted) */
function stated(doc: any) {
  const timing = doc.static_exact[3].value;
  const inputs = doc.producer_original_inputs;
  return {
    profile_id: doc.profile_id,
    identity: Object.fromEntries(
      Object.keys(P5_ORIGINAL_PINS.identity).map((k) => [k, doc.identity[k]]),
    ),
    clock_unit: timing.clock_unit,
    timing: {
      id: timing.id,
      coarse_context_band: timing.coarse_context_band,
      reference_start: timing.reference_start.value,
      reference_end: timing.reference_end.value,
      D: timing.D.value,
      floor: timing.floor.value,
      beats: timing.authored_beats.map((b: any) => [b.from.value, b.to.value]),
      physical_pins: timing.physical_pins,
    },
    clock_origin: inputs.chronology.time.value,
    chronology_unit: inputs.chronology.time.unit,
    production_start: {
      request_key: inputs.production_start.request_key,
      reserve_id: inputs.production_start.reserve_id,
      completion_at: inputs.production_start.completion_at.value,
      output_class: inputs.production_start.transformation.output_class,
      output_condition: inputs.production_start.transformation.output_condition,
    },
    ledger: {
      ledger_id: inputs.population_ledger.ledger_id,
      unit_class: inputs.population_ledger.unit_class,
      bounded_unit_ids: inputs.population_ledger.units.map((u: any) => u.unit_id).sort(),
    },
    declaration_sha256: sha(Buffer.from(inputs.workforce_scope.scope.statement, "utf8")),
  };
}

const pinned = () => ({
  profile_id: P5_ORIGINAL_PINS.profile_id,
  identity: P5_ORIGINAL_PINS.identity,
  clock_unit: P5_ORIGINAL_PINS.clock_unit,
  timing: {
    id: P5_ORIGINAL_PINS.timing.id,
    coarse_context_band: P5_ORIGINAL_PINS.timing.coarse_context_band,
    reference_start: P5_ORIGINAL_PINS.timing.reference_start,
    reference_end: P5_ORIGINAL_PINS.timing.reference_end,
    D: P5_ORIGINAL_PINS.timing.D,
    floor: P5_ORIGINAL_PINS.timing.floor,
    beats: P5_ORIGINAL_PINS.timing.beats,
    physical_pins: P5_ORIGINAL_PINS.timing.physical_pins,
  },
  clock_origin: P5_ORIGINAL_PINS.clock_origin,
  chronology_unit: P5_ORIGINAL_PINS.clock_unit,
  production_start: {
    request_key: P5_ORIGINAL_PINS.production_start.request_key,
    reserve_id: P5_ORIGINAL_PINS.production_start.reserve_id,
    completion_at: P5_ORIGINAL_PINS.production_start.completion_at,
    output_class: P5_ORIGINAL_PINS.production_start.output_class,
    output_condition: P5_ORIGINAL_PINS.production_start.output_condition,
  },
  ledger: {
    ledger_id: P5_ORIGINAL_PINS.ledger.ledger_id,
    unit_class: P5_ORIGINAL_PINS.ledger.unit_class,
    bounded_unit_ids: P5_ORIGINAL_PINS.ledger.bounded_unit_ids,
  },
  declaration_sha256: P5_ORIGINAL_PINS.q13.declaration_sha256,
});

describe("custody: the retained files ARE the ratified bytes", () => {
  for (const f of [ORIGINAL_E, AMENDED_DRAFT])
    it(`${f.file}: exact length and SHA-256`, () => {
      const bytes = read(f.file);
      expect(bytes.length).toBe(f.bytes);
      expect(sha(bytes)).toBe(f.sha256);
    });

  it("the pinned ancestry of the loader is the original E's own length and digest", () => {
    expect(P5_ORIGINAL_PINS.ancestry.original_e_bytes).toBe(ORIGINAL_E.bytes);
    expect(P5_ORIGINAL_PINS.ancestry.original_e_sha256).toBe(ORIGINAL_E.sha256);
    expect(P5_ORIGINAL_PINS.ancestry.original_e_file).toBe(ORIGINAL_E.file);
  });

  it("the amended draft's own provenance names the original E by the same file, length and digest as the retained E", () => {
    const draft = JSON.parse(read(AMENDED_DRAFT.file).toString("utf8"));
    expect(draft.provenance.original_E.file).toBe(ORIGINAL_E.file);
    expect(draft.provenance.original_E.bytes).toBe(read(ORIGINAL_E.file).length);
    expect(draft.provenance.original_E.sha256).toBe(sha(read(ORIGINAL_E.file)));
    expect(draft.provenance.ancestor_profile).toBe(P5_ORIGINAL_PINS.ancestry.v4_ancestor_profile);
    expect(draft.provenance.ancestor_sha256).toBe(P5_ORIGINAL_PINS.ancestry.v4_ancestor_sha256);
  });

  it("each file is canonical exchange text: UTF-8 without a BOM, two-space JSON, LF, one trailing LF", () => {
    for (const f of [ORIGINAL_E, AMENDED_DRAFT]) {
      const bytes = read(f.file);
      expect(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf, f.file).toBe(false);
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      expect(text.includes("\r"), f.file).toBe(false);
      expect(text.endsWith("\n") && !text.endsWith("\n\n"), f.file).toBe(true);
      expect(`${JSON.stringify(JSON.parse(text), null, 2)}\n`, f.file).toBe(text);
    }
  });
});

describe("custody: the real documents are refused by name, and no altered copy is adoptable", () => {
  for (const f of [ORIGINAL_E, AMENDED_DRAFT])
    it(`${f.file} (${f.format}) is refused as an exchange draft: candidate material, never a source`, () => {
      const r = loadP5WorkshopProfile(read(f.file));
      expect(r.ok).toBe(false);
      if (r.ok) return;
      expect(r.refusals.map((x) => x.code)).toEqual(["EXCHANGE_DRAFT_REFUSED"]);
      expect(JSON.parse(read(f.file).toString("utf8")).packet_format).toBe(f.format);
    });

  it("an altered copy (one byte) is another document by identity AND is still refused", () => {
    for (const f of [ORIGINAL_E, AMENDED_DRAFT]) {
      const altered = Buffer.from(read(f.file));
      const at = altered.indexOf(Buffer.from("Workshop"));
      expect(at).toBeGreaterThan(0);
      altered[at] = "w".charCodeAt(0);
      expect(altered.length).toBe(f.bytes);
      expect(sha(altered)).not.toBe(f.sha256);
      const r = loadP5WorkshopProfile(altered);
      expect(r.ok).toBe(false);
    }
  });

  it("a re-labelled copy (the draft passed off as the installed successor) cannot parse: the draft's gaps are not the successor's shape", () => {
    for (const f of [ORIGINAL_E, AMENDED_DRAFT]) {
      const doc = JSON.parse(read(f.file).toString("utf8"));
      delete doc.packet_format;
      doc.schema = P5_WORKSHOP_PROFILE_FORMAT;
      const r = loadP5WorkshopProfile(
        new TextEncoder().encode(`${JSON.stringify(doc, null, 2)}\n`),
      );
      expect(r.ok, f.file).toBe(false);
      if (r.ok) return;
      expect(r.refusals.map((x) => x.code)).toContain("SCHEMA_INVALID");
    }
  });

  it("the amended draft's gaps are exactly the ones the successor format refuses: no PC source recipe, no signer key, no rule identity", () => {
    const draft = JSON.parse(read(AMENDED_DRAFT.file).toString("utf8"));
    expect(draft.producer_original_inputs.actual_original_pc_source).toBeNull();
    expect(draft.producer_original_inputs.actual_actor_source).toBeNull();
    expect(draft.constitution_bindings_pending).toBeDefined();
    const q13 = draft.producer_original_recipes.find((r: any) => r.id === "Q13");
    expect(q13.source_rule.actual_registered_rule_identity).toBeNull();
    expect(draft.q13_adoption_input.adopted_raw_digest).toBeNull();
    expect(draft.identity.adopted_profile_digest).toBeNull();
  });
});

describe("custody: the Q13 recipe the loader binds is the Q13 recipe the real amended draft states", () => {
  const draft = () => JSON.parse(read(AMENDED_DRAFT.file).toString("utf8"));
  const q13 = (d: any) => d.producer_original_recipes.find((r: any) => r.id === "Q13");

  it("both groups are the Population owner's single version-0 writes of the two canonical slots, equal to the milestone's own write list", () => {
    const d = draft();
    const recipe = q13(d);
    const scopeKey = popWorkforceScopeKey(d.identity.world, d.identity.locus);
    const repKey = popPcRepresentationKey(d.identity.pc_slot);
    const scope = {
      owner: "population",
      facet: "population_workforce_scope",
      kind: "population_workforce_scope",
      slot: scopeKey,
    };
    const representation = {
      owner: "population",
      facet: "population_pc_occupancy",
      kind: "population_pc_representation",
      slot: repKey,
    };
    expect(recipe.writes).toEqual([scope, representation]);
    expect(recipe.publication_groups).toHaveLength(2);
    const [first, second] = recipe.publication_groups;
    expect(first.operation).toBe(P5_Q13_SCOPE_OPERATION);
    expect(second.operation).toBe(P5_Q13_REPRESENTATION_OPERATION);
    for (const [group, expected] of [
      [first, scope],
      [second, representation],
    ] as const) {
      expect(group.owner).toBe(expected.owner);
      expect(group.facet).toBe(expected.facet);
      expect(group.writes).toEqual([{ ...expected, expected_version: 0 }]);
    }
  });

  it("the dependency statements the loader pins byte-for-byte are the ones the real draft carries, in order; the first group's four ids lead its own", () => {
    const [first, second] = q13(draft()).publication_groups;
    expect(first.requires.slice(0, 4)).toEqual(["Q01", "Q06", "Q07", "Q09"]);
    expect(q13(draft()).requires.slice(0, 4)).toEqual(["Q01", "Q06", "Q07", "Q09"]);
    expect(second.requires[0]).toBe(P5_Q13_SCOPE_RECEIPT_PREDECESSOR);
    expect(second.requires[1]).toBe(P5_Q13_UNCHANGED_CUT_PREDECESSOR);
    // the pinned statements are the second group's own: neither the first group nor the milestone carries them
    for (const requires of [first.requires, q13(draft()).requires])
      for (const statement of [P5_Q13_SCOPE_RECEIPT_PREDECESSOR, P5_Q13_UNCHANGED_CUT_PREDECESSOR])
        expect(requires).not.toContain(statement);
  });

  it("the prose the loader does NOT type is really prose in the real draft, and is listed as HOLD (the draft's prose fields are not claimed validated)", () => {
    const recipe = q13(draft());
    for (const field of ["operation", "epoch", "availability", "proof", "writes_role", "replay"])
      expect(typeof recipe[field], field).toBe("string");
    expect(recipe.requires.slice(4)).toEqual([
      "exact adopted declaration author/source/raw digest/field and bounds",
      "authenticated opening phase and complete enumerable canonical prestate",
    ]);
    for (const group of recipe.publication_groups) expect(typeof group.acceptance).toBe("string");
    expect(P5_HELD_RECIPE_FIELDS.join("\n")).toContain("Q13.epoch");
    expect(P5_HELD_RECIPE_FIELDS.join("\n")).toContain("Q13.publication_groups[*].acceptance");
  });
});

describe("custody: every pinned original premise is the premise the real bytes state", () => {
  it("the original E states exactly the pinned original premises", () => {
    const e = JSON.parse(read(ORIGINAL_E.file).toString("utf8"));
    expect(stated(e)).toEqual(pinned());
  });

  it("the amended draft states exactly the pinned original premises, and its Q13 declaration fields are the pinned ones", () => {
    const d = JSON.parse(read(AMENDED_DRAFT.file).toString("utf8"));
    expect(stated(d)).toEqual(pinned());
    const q = d.q13_adoption_input;
    expect(q.author).toBe(P5_ORIGINAL_PINS.q13.author);
    expect(q.original_source_id).toBe(P5_ORIGINAL_PINS.q13.original_source_id);
    expect(q.governing_order_id).toBe(P5_ORIGINAL_PINS.q13.governing_order_id);
    expect(q.author_act).toBe(P5_ORIGINAL_PINS.q13.author_act);
    expect(q.author_act_form).toBe(P5_ORIGINAL_PINS.q13.author_act_form);
    expect(q.source_ancestor_sha256).toBe(P5_ORIGINAL_PINS.ancestry.original_e_sha256);
  });

  it("the Q13 declaration statement is byte-identical in the original E and the amended draft", () => {
    const e = JSON.parse(read(ORIGINAL_E.file).toString("utf8"));
    const d = JSON.parse(read(AMENDED_DRAFT.file).toString("utf8"));
    expect(d.producer_original_inputs.workforce_scope.scope.statement).toBe(
      e.producer_original_inputs.workforce_scope.scope.statement,
    );
    expect(P5_ORIGINAL_PINS.q13.declaration_sha256).toBe(
      sha(Buffer.from(e.producer_original_inputs.workforce_scope.scope.statement, "utf8")),
    );
  });

  it("the comparison discriminates: a changed timing or physical premise, clock origin, statement or ancestry differs from the pins", () => {
    const base = () => JSON.parse(read(AMENDED_DRAFT.file).toString("utf8"));
    const changes: [string, (d: any) => void][] = [
      ["floor", (d) => (d.static_exact[3].value.floor.value = 4)],
      ["reach", (d) => (d.static_exact[3].value.physical_pins.reach_cm = 26)],
      ["mass", (d) => (d.static_exact[3].value.physical_pins.mass_g = 181)],
      ["beat", (d) => (d.static_exact[3].value.authored_beats[0].to.value = 1)],
      ["clock origin", (d) => (d.producer_original_inputs.chronology.time.value = 1)],
      ["clock unit", (d) => (d.static_exact[3].value.clock_unit = "another-clock-v1")],
      ["completion", (d) => (d.producer_original_inputs.production_start.completion_at.value = 1)],
      [
        "statement",
        (d) => (d.producer_original_inputs.workforce_scope.scope.statement += " Anyone else."),
      ],
      ["ledger unit", (d) => (d.producer_original_inputs.population_ledger.units[0].unit_id = "x")],
      ["pc", (d) => (d.identity.pc_slot = "pc-another")],
    ];
    for (const [name, change] of changes) {
      const d = base();
      change(d);
      expect(stated(d), name).not.toEqual(pinned());
    }
  });
});
