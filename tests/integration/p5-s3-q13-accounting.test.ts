/* eslint-disable @typescript-eslint/no-explicit-any -- tests build and tamper with arbitrary fact values */
// P5 S3 — the DORMANT Population Q13 strict accounting and currentness kernel (behaviour half). Every owner here is the real one: the
// collection campaign's real custody, clock and Population ledger, and the EXISTING workforce-scope and representation writers. The
// kernel is a nonwriting function over a snapshot of that real state, and its candidates are compared with what the existing writers
// actually commit. Every identity is an explicitly NONCANONICAL fixture: nothing here adopts a profile, an author, a ledger slot or a
// unit identity, and nothing is proof of an original receipt.
import { describe, expect, it } from "vitest";
import {
  FACET_POPULATION_PC_OCCUPANCY,
  PC_OCCUPANCY_OPEN,
  PC_REPRESENTATION_INCLUDED,
  PC_REPRESENTATION_OUTSIDE,
  PC_REPRESENTATION_UNKNOWN,
  popPcOccupancyKey,
  populationLedgerKey,
  populationWorkshopPickupOccupancyKey,
  type OwnerFact,
} from "@immortalis/contracts";
import { ALL_FACT_KINDS, type FactKind } from "../../packages/engine/src/owners/registry.ts";
import { derivePcRepresentation } from "../../packages/engine/src/pc-collection/determinations.ts";
import { POP_TP, advanceToRequest } from "@immortalis/testkit";
import {
  censusPopulationCarriers,
  deriveQ13Representation,
  deriveQ13Scope,
  verifyQ13Currentness,
  type Q13RefusalCode,
  type Q13Withheld,
} from "../../packages/engine/src/population/p5-q13-accounting.ts";
import {
  CUSTODY_KEY,
  DECLARATION,
  FIXTURE_LOCUS_ID,
  FIXTURE_WORLD_ID,
  LEDGER_COL,
  OTHER_DECLARATION,
  OTHER_LOCUS,
  OTHER_STAFF_ID,
  PC,
  REP_KEY,
  REQUIRED_LEDGER_KEY,
  SCOPE_KEY,
  STAFF_ID,
  TEMPORAL_STATE_KEY,
  addLedger,
  cloneFacts,
  counting,
  edit,
  editFact,
  enumerationHiding,
  enumeratingTwice,
  localityOf,
  plainFact,
  premises,
  q13Fixture,
  readHiding,
  unit,
  withoutEnumeration,
  type Facts,
} from "../support/p5-s3-q13-fixture.ts";
import { OCCUPANCY_FACET, S2_KEY, noncanonicalOpen } from "../support/p5-s2-occupancy-fixture.ts";
import { seededPopulationCampaign } from "../support/population.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

const codes = (r: { refusals: readonly { code: Q13RefusalCode }[] }): Q13RefusalCode[] => [
  ...new Set(r.refusals.map((x) => x.code)),
];
const withheld = (r: { verdict: string }): Q13Withheld => {
  expect(r.verdict).toBe("WITHHELD");
  return r as Q13Withheld;
};
const frozenCopy = (m: ReadonlyMap<string, OwnerFact>) => JSON.stringify([...m]);

describe("P5-S3 Q13 kernel — the positive path against the real owners", () => {
  it("derives the scope candidate, which is exactly what the EXISTING scope writer commits (acceptance 1)", async () => {
    const f = await q13Fixture();
    const before = frozenCopy(f.vacant);
    const r = deriveQ13Scope(f.vacant, premises(), DECLARATION);
    expect(r.verdict).toBe("DERIVED");
    if (r.verdict !== "DERIVED") return;
    expect(r.noncanonical).toBe(true);
    // the accounting is read from the real ledger: its identity, units and version pin
    expect(r.accounting.required_ledger).toEqual({ fact_key: REQUIRED_LEDGER_KEY, version: 1 });
    expect(r.accounting.accounted).toEqual([
      expect.objectContaining({ ledger_id: LEDGER_COL, unit_ids: [STAFF_ID], count: 1 }),
    ]);
    expect(r.accounting.representations).toEqual([
      expect.objectContaining({ fact_key: REQUIRED_LEDGER_KEY, version: 1 }),
    ]);
    expect(r.scope_candidate.scope.statement).toBe(DECLARATION.statement);
    expect(r.scope_candidate.locality).toEqual({
      world_id: FIXTURE_WORLD_ID,
      locus_id: FIXTURE_LOCUS_ID,
    });
    // nothing was written to the view
    expect(frozenCopy(f.vacant)).toBe(before);

    // the same view, put through the real writer, commits the identical value (including the clock it read)
    const committed = (await f.withScope()).get(SCOPE_KEY)!;
    expect(committed.value).toEqual(r.scope_candidate);
  });

  it("derives the OUTSIDE_AGGREGATE representation candidate the existing writer commits, then holds CURRENT", async () => {
    const f = await q13Fixture();
    const withScope = await f.withScope();
    const rep = deriveQ13Representation(withScope, premises());
    expect(rep.verdict).toBe("DERIVED");
    if (rep.verdict !== "DERIVED") return;
    expect(rep.noncanonical).toBe(true);
    expect(rep.representation_candidate.status).toBe(PC_REPRESENTATION_OUTSIDE);
    expect(rep.representation_candidate.pc_id).toBe(PC);
    // pinned to the exact stored scope version, never to a declaration
    expect(rep.representation_candidate.scope).toEqual({
      fact_key: SCOPE_KEY,
      version: withScope.get(SCOPE_KEY)!.version,
    });

    const full = await f.withRepresentation();
    expect(full.get(REP_KEY)!.value).toEqual(rep.representation_candidate);

    const held = verifyQ13Currentness(full, premises());
    expect(held.verdict).toBe("CURRENT");
    if (held.verdict !== "CURRENT") return;
    expect(held.scope).toEqual({ fact_key: SCOPE_KEY, version: full.get(SCOPE_KEY)!.version });
    expect(held.representation).toEqual({ fact_key: REP_KEY, version: full.get(REP_KEY)!.version });
    expect(held.accounting.required_ledger.version).toBe(1);
  });

  it("the declaration text changes nothing but the scope statement (acceptance 1)", async () => {
    const f = await q13Fixture();
    const a = deriveQ13Scope(f.vacant, premises(), DECLARATION);
    const b = deriveQ13Scope(f.vacant, premises(), OTHER_DECLARATION);
    if (a.verdict !== "DERIVED" || b.verdict !== "DERIVED") throw new Error("expected DERIVED");
    expect(b.accounting).toEqual(a.accounting);
    expect(b.scope_candidate.representations).toEqual(a.scope_candidate.representations);
    expect(b.scope_candidate.accounted).toEqual(a.scope_candidate.accounted);
    expect(b.scope_candidate.determined_at).toEqual(a.scope_candidate.determined_at);
    expect(b.scope_candidate.scope.statement).not.toBe(a.scope_candidate.scope.statement);
  });

  it("an empty or unrepresentable declaration does not become accounting: it withholds", async () => {
    const f = await q13Fixture();
    const r = withheld(deriveQ13Scope(f.vacant, premises(), { statement: "" }));
    expect(codes(r)).toEqual(["DECLARATION_NOT_REPRESENTABLE"]);
    const r2 = withheld(deriveQ13Scope(f.vacant, premises(), { statement: 7 as any }));
    expect(codes(r2)).toEqual(["DECLARATION_NOT_REPRESENTABLE"]);
    const r3 = withheld(deriveQ13Scope(f.vacant, premises(), undefined as any));
    expect(codes(r3)).toEqual(["DECLARATION_NOT_REPRESENTABLE"]);
  });

  it("the census of the real prestate is COMPLETE and counts only Population carriers", async () => {
    const f = await q13Fixture();
    const c = censusPopulationCarriers(await f.withRepresentation());
    expect(c.verdict).toBe("COMPLETE");
    if (c.verdict !== "COMPLETE") return;
    expect(c.carriers.map((x) => x.key)).toEqual([REQUIRED_LEDGER_KEY, REP_KEY, SCOPE_KEY].sort());
    expect(Object.fromEntries(c.carriers.map((x) => [x.kind_id, x.role]))).toEqual({
      population_ledger: "PRIMARY_CARRIER",
      population_pc_representation: "PC_OWN_FACT",
      population_workforce_scope: "PC_OWN_FACT",
    });
  });
});

describe("P5-S3 Q13 kernel — refusals (acceptance 2)", () => {
  it("a missing ledger slot withholds", async () => {
    const f = await q13Fixture();
    const view = edit(f.vacant, (c) => void c.delete(REQUIRED_LEDGER_KEY));
    const r = withheld(deriveQ13Scope(view, premises(), DECLARATION));
    expect(codes(r)).toContain("REQUIRED_LEDGER_MISSING");
  });

  it("a view that cannot enumerate withholds, whatever else it holds", async () => {
    const f = await q13Fixture();
    const noValues = withoutEnumeration(f.vacant);
    expect(codes(withheld(deriveQ13Scope(noValues as any, premises(), DECLARATION)))).toEqual([
      "VIEW_NOT_ENUMERABLE",
    ]);
    const throwing = {
      get: (k: string) => f.vacant.get(k),
      has: (k: string) => f.vacant.has(k),
      values: () => {
        throw new Error("enumeration failed");
      },
    };
    expect(codes(withheld(deriveQ13Scope(throwing as any, premises(), DECLARATION)))).toEqual([
      "VIEW_NOT_ENUMERABLE",
    ]);
    const midWay = {
      get: (k: string) => f.vacant.get(k),
      has: (k: string) => f.vacant.has(k),
      values: () =>
        (function* () {
          yield [...f.vacant.values()][0]!;
          throw new Error("cut off");
        })(),
    };
    expect(codes(withheld(deriveQ13Scope(midWay as any, premises(), DECLARATION)))).toEqual([
      "VIEW_NOT_ENUMERABLE",
    ]);
    // the census alone says the same, and so does the currentness check
    expect(censusPopulationCarriers(noValues as any).verdict).toBe("WITHHELD");
    expect(withheld(verifyQ13Currentness(noValues as any, premises())).refusals[0]?.code).toBe(
      "VIEW_NOT_ENUMERABLE",
    );
  });

  it("a malformed ledger value withholds; it is never skipped", async () => {
    const f = await q13Fixture();
    for (const mutate of [
      (v: any) => (v.units = "not-a-list"),
      (v: any) => delete v.locality,
      (v: any) => (v.units[0].presence = 42),
      (v: any) => (v.count = { semantics: "EXACT", count: -1 }),
    ]) {
      const view = editFact(f.vacant, REQUIRED_LEDGER_KEY, (fact) => mutate(fact.value));
      const r = withheld(deriveQ13Scope(view, premises(), DECLARATION));
      expect(codes(r)).toContain("CENSUS_MALFORMED_CARRIER");
    }
  });

  it("a malformed carrier of ANY Population kind withholds (derived records and the PC's own records too)", async () => {
    const f = await q13Fixture();
    const full = await f.withRepresentation();
    for (const key of [SCOPE_KEY, REP_KEY]) {
      const view = editFact(full, key, (fact) => (fact.value = { garbage: true }));
      for (const run of [
        deriveQ13Scope(view, premises(), DECLARATION),
        deriveQ13Representation(view, premises()),
        verifyQ13Currentness(view, premises()),
      ])
        expect(codes(withheld(run))).toContain("CENSUS_MALFORMED_CARRIER");
    }
  });

  it("an unknown Population carrier withholds: a key no registered kind addresses, in each Population key space", async () => {
    const f = await q13Fixture();
    for (const key of [
      "population/ledger-x/unknown-facet",
      "population-pc/pc-x/unknown-facet",
      "population-scope/world-x/locus-x/unknown",
      "population-brand-new-space/anything",
    ]) {
      const view = edit(f.vacant, (c) => c.set(key, plainFact(key, "population")));
      const r = withheld(deriveQ13Scope(view, premises(), DECLARATION));
      expect(codes(r)).toEqual(["CENSUS_UNRECOGNISED_CARRIER"]);
      expect(r.refusals[0]!.key).toBe(key);
    }
    // a Population-OWNED fact at an unrelated address is also a Population carrier, so it cannot hide there
    const stray = "elsewhere/anything";
    const view = edit(f.vacant, (c) => c.set(stray, plainFact(stray, "population")));
    expect(codes(withheld(deriveQ13Scope(view, premises(), DECLARATION)))).toEqual([
      "CENSUS_UNRECOGNISED_CARRIER",
    ]);
  });

  it("a Population key space is examined whoever claims to own the fact, and an injected future kind fails classification", async () => {
    const f = await q13Fixture();
    // a fact of ANOTHER owner standing in a Population key space is still a Population carrier: it cannot hide there
    const squatter = "population/ledger-x/unknown-facet";
    const squatting = edit(f.vacant, (c) => c.set(squatter, plainFact(squatter, "not-population")));
    expect(codes(withheld(deriveQ13Scope(squatting, premises(), DECLARATION)))).toEqual([
      "CENSUS_UNRECOGNISED_CARRIER",
    ]);
    // the same fact outside every Population key space, owned by another owner, is simply unrelated
    const elsewhere = "unrelated-owner/anything";
    expect(
      deriveQ13Scope(
        edit(f.vacant, (c) => c.set(elsewhere, plainFact(elsewhere, "unrelated-owner"))),
        premises(),
        DECLARATION,
      ).verdict,
    ).toBe("DERIVED");

    // a FUTURE Population kind (registered outside every existing key space) is not classified by this kernel: it fails, it is not skipped
    // the registry types its kind ids as a closed union: an unregistered id is exactly what is being injected, so it is cast
    const future = {
      ...ALL_FACT_KINDS.find((k) => k.id === "population_ledger")!,
      id: "population_future_kind",
      keyPattern: /^p5-future\/([A-Za-z0-9][A-Za-z0-9._:-]*)$/,
    } as unknown as FactKind;
    const kinds = [...ALL_FACT_KINDS, future];
    const futureKey = "p5-future/anything";
    const owned = edit(f.vacant, (c) => c.set(futureKey, plainFact(futureKey, "population")));
    const byAnother = edit(f.vacant, (c) => c.set(futureKey, plainFact(futureKey, "someone-else")));
    for (const view of [owned, byAnother]) {
      const r = withheld(deriveQ13Scope(view, premises(), DECLARATION, { kinds }));
      expect(codes(r)).toEqual(["CENSUS_UNCLASSIFIED_KIND"]);
      expect(r.refusals[0]!.key).toBe(futureKey);
      expect(censusPopulationCarriers(view, { kinds }).verdict).toBe("WITHHELD");
    }
    // without the injected registry the build's own registry does not know the address: owned by Population it is unrecognised, otherwise unrelated
    expect(codes(withheld(deriveQ13Scope(owned, premises(), DECLARATION)))).toEqual([
      "CENSUS_UNRECOGNISED_CARRIER",
    ]);
    expect(deriveQ13Scope(byAnother, premises(), DECLARATION).verdict).toBe("DERIVED");
    // the registry as built classifies every Population kind it holds: the extended one differs only by the injected kind
    expect(censusPopulationCarriers(f.vacant, { kinds }).verdict).toBe("COMPLETE");
  });

  it("a required ledger that exists but bears on neither this locus nor its units' presence or burden withholds", async () => {
    const f = await q13Fixture();
    const otherKey = populationLedgerKey("ledger-unrelated");
    const view = addLedger(f.vacant, "ledger-unrelated", [unit(STAFF_ID, "place-elsewhere")], {
      world: FIXTURE_WORLD_ID,
      locus: OTHER_LOCUS,
    });
    // it is a lawful ledger of the census and its unit identities match the bounds: only its bearing on the locality is wrong
    const r = withheld(
      deriveQ13Scope(view, premises({ required_ledger_key: otherKey }), DECLARATION),
    );
    expect(codes(r)).toEqual(["EXTRA_APPLICABLE_LEDGER", "REQUIRED_LEDGER_NOT_APPLICABLE"]);
    // with the real ledger gone the only refusal is the bearing
    const alone = edit(view, (c) => void c.delete(REQUIRED_LEDGER_KEY));
    expect(
      codes(
        withheld(deriveQ13Scope(alone, premises({ required_ledger_key: otherKey }), DECLARATION)),
      ),
    ).toEqual(["REQUIRED_LEDGER_NOT_APPLICABLE"]);
  });

  it("owner/facet mismatch withholds: a ledger-shaped fact under another owner or facet", async () => {
    const f = await q13Fixture();
    const wrongOwner = editFact(
      f.vacant,
      REQUIRED_LEDGER_KEY,
      (fact) => (fact.owner = "not-population"),
    );
    expect(codes(withheld(deriveQ13Scope(wrongOwner, premises(), DECLARATION)))).toContain(
      "CENSUS_OWNER_FACET_MISMATCH",
    );
    const wrongFacet = editFact(
      f.vacant,
      REQUIRED_LEDGER_KEY,
      (fact) => (fact.facet = "not-a-ledger"),
    );
    expect(codes(withheld(deriveQ13Scope(wrongFacet, premises(), DECLARATION)))).toContain(
      "CENSUS_OWNER_FACET_MISMATCH",
    );
    // Population claiming another owner's registered address
    const custody = editFact(f.vacant, CUSTODY_KEY, (fact) => (fact.owner = "population"));
    expect(codes(withheld(deriveQ13Scope(custody, premises(), DECLARATION)))).toContain(
      "CENSUS_OWNER_FACET_MISMATCH",
    );
  });

  it("key/payload mismatch withholds (ledger id, locality references, PC id, scope locality)", async () => {
    const f = await q13Fixture();
    const full = await f.withRepresentation();
    const cases: [string, Facts][] = [
      [
        "ledger id",
        editFact(full, REQUIRED_LEDGER_KEY, (fact) => (fact.value.ledger_id = "another-ledger")),
      ],
      [
        "ledger locality references",
        editFact(
          full,
          REQUIRED_LEDGER_KEY,
          (fact) => (fact.value.locality.locus.fact_key = "world/x/locus/y"),
        ),
      ],
      ["representation pc", editFact(full, REP_KEY, (fact) => (fact.value.pc_id = "another-pc"))],
      [
        "scope locality",
        editFact(full, SCOPE_KEY, (fact) => (fact.value.locality.locus_id = OTHER_LOCUS)),
      ],
    ];
    for (const [name, view] of cases) {
      const r = withheld(verifyQ13Currentness(view, premises()));
      expect(codes(r), name).toContain("CENSUS_KEY_PAYLOAD_MISMATCH");
    }
  });

  it("duplicate enumeration withholds, and so does an enumeration that disagrees with a point read", async () => {
    const f = await q13Fixture();
    const twice = enumeratingTwice(f.vacant, REQUIRED_LEDGER_KEY);
    expect(codes(withheld(deriveQ13Scope(twice as any, premises(), DECLARATION)))).toEqual([
      "CENSUS_DUPLICATE_ENUMERATION",
    ]);
    // the enumeration hides a ledger that a point read returns
    const hiding = enumerationHiding(f.vacant, REQUIRED_LEDGER_KEY);
    expect(codes(withheld(deriveQ13Scope(hiding as any, premises(), DECLARATION)))).toContain(
      "CENSUS_ENUMERATION_DISAGREES_WITH_READ",
    );
    // the enumeration holds a ledger that a point read hides
    const readHides = readHiding(f.vacant, REQUIRED_LEDGER_KEY);
    expect(codes(withheld(deriveQ13Scope(readHides as any, premises(), DECLARATION)))).toContain(
      "CENSUS_ENUMERATION_DISAGREES_WITH_READ",
    );
    // a stale enumeration of a slot (another version than the point read)
    const staleScope = await f.withScope();
    const split = {
      get: (k: string) => staleScope.get(k),
      has: (k: string) => staleScope.has(k),
      values: () =>
        [...staleScope.values()].map((x) =>
          x.key === SCOPE_KEY ? { ...structuredClone(x), version: x.version + 1 } : x,
        ),
    };
    expect(codes(withheld(deriveQ13Representation(split as any, premises())))).toContain(
      "CENSUS_ENUMERATION_DISAGREES_WITH_READ",
    );
  });

  it("an enumerated entry that is not a fact withholds", async () => {
    const f = await q13Fixture();
    const odd = {
      get: (k: string) => f.vacant.get(k),
      has: (k: string) => f.vacant.has(k),
      values: () => [...f.vacant.values(), null, 7, { nokey: true }],
    };
    expect(codes(withheld(deriveQ13Scope(odd as any, premises(), DECLARATION)))).toEqual([
      "CENSUS_NOT_A_FACT",
    ]);
  });

  it("count and unit-ID mismatches withhold (acceptance 2)", async () => {
    const f = await q13Fixture();
    // the bounds name a unit the ledger does not hold
    let r = withheld(
      deriveQ13Scope(f.vacant, premises({ bounded_unit_ids: [OTHER_STAFF_ID] }), DECLARATION),
    );
    expect(codes(r)).toEqual(["LEDGER_UNIT_IDS_MISMATCH"]);
    // the bounds name only some of the ledger's units
    const two = editFact(f.vacant, REQUIRED_LEDGER_KEY, (fact) => {
      fact.value.units = [unit(STAFF_ID, FIXTURE_LOCUS_ID), unit(OTHER_STAFF_ID, FIXTURE_LOCUS_ID)];
      fact.value.count = { semantics: "EXACT", count: 2 };
    });
    r = withheld(deriveQ13Scope(two, premises(), DECLARATION));
    expect(codes(r)).toEqual(["LEDGER_COUNT_MISMATCH", "LEDGER_UNIT_IDS_MISMATCH"]);
    // the same ledger, bounded exactly, passes
    expect(
      deriveQ13Scope(two, premises({ bounded_unit_ids: [STAFF_ID, OTHER_STAFF_ID] }), DECLARATION)
        .verdict,
    ).toBe("DERIVED");
  });

  it("a further ledger attached to, present at or burdening the locus withholds, however it bears on it", async () => {
    const f = await q13Fixture();
    const attached = addLedger(f.vacant, "ledger-extra-attached", [
      unit("unit-x1", "place-elsewhere"),
    ]);
    expect(codes(withheld(deriveQ13Scope(attached, premises(), DECLARATION)))).toEqual([
      "EXTRA_APPLICABLE_LEDGER",
    ]);
    // attached ELSEWHERE but one of its units is present here
    const present = addLedger(
      f.vacant,
      "ledger-extra-present",
      [unit("unit-x2", FIXTURE_LOCUS_ID)],
      { world: FIXTURE_WORLD_ID, locus: OTHER_LOCUS },
    );
    expect(codes(withheld(deriveQ13Scope(present, premises(), DECLARATION)))).toEqual([
      "EXTRA_APPLICABLE_LEDGER",
    ]);
    // attached elsewhere, nobody present here, one unit's burden is allocated here
    const burdened = addLedger(
      f.vacant,
      "ledger-extra-burdened",
      [unit("unit-x3", "place-elsewhere", FIXTURE_LOCUS_ID)],
      { world: FIXTURE_WORLD_ID, locus: OTHER_LOCUS },
    );
    expect(codes(withheld(deriveQ13Scope(burdened, premises(), DECLARATION)))).toEqual([
      "EXTRA_APPLICABLE_LEDGER",
    ]);
  });

  it("a further ledger attached at another locus whose units neither sit nor are burdened here does NOT block (non-overblocking)", async () => {
    const f = await q13Fixture();
    const unrelated = addLedger(
      f.vacant,
      "ledger-unrelated",
      [unit("unit-y1", "place-elsewhere")],
      { world: FIXTURE_WORLD_ID, locus: OTHER_LOCUS },
    );
    expect(deriveQ13Scope(unrelated, premises(), DECLARATION).verdict).toBe("DERIVED");
  });

  it("a counted PC withholds: INCLUDED never qualifies", async () => {
    const f = await q13Fixture();
    const counted = editFact(f.vacant, REQUIRED_LEDGER_KEY, (fact) => {
      fact.value.units = [unit(STAFF_ID, FIXTURE_LOCUS_ID), unit(PC, FIXTURE_LOCUS_ID)].sort(
        (a, b) => (a.unit_id < b.unit_id ? -1 : 1),
      );
      fact.value.count = { semantics: "EXACT", count: 2 };
    });
    const r = withheld(deriveQ13Scope(counted, premises(), DECLARATION));
    expect(codes(r)).toContain("PC_COUNTED_IN_LEDGER");
    // the premises themselves refuse a bound that names the PC
    expect(
      codes(withheld(deriveQ13Scope(f.vacant, premises({ bounded_unit_ids: [PC] }), DECLARATION))),
    ).toEqual(["PREMISE_INVALID"]);
    // and a PC counted in an UNRELATED ledger is refused too (it would consume the first-write slot)
    const elsewhere = addLedger(f.vacant, "ledger-pc-elsewhere", [unit(PC, "place-elsewhere")], {
      world: FIXTURE_WORLD_ID,
      locus: OTHER_LOCUS,
    });
    expect(codes(withheld(deriveQ13Scope(elsewhere, premises(), DECLARATION)))).toEqual([
      "PC_COUNTED_IN_LEDGER",
    ]);
  });

  it("an INCLUDED stored determination never qualifies, whatever evidence it carries", async () => {
    const f = await q13Fixture();
    const full = await f.withRepresentation();
    const included = editFact(
      full,
      REP_KEY,
      (fact) => (fact.value.status = PC_REPRESENTATION_INCLUDED),
    );
    const r = withheld(verifyQ13Currentness(included, premises()));
    expect(codes(r)).toContain("REPRESENTATION_NOT_OUTSIDE");
    expect(r.observed_status).toBe(PC_REPRESENTATION_INCLUDED);
  });

  it("stale scope/version withholds (a ledger version or unit changed after the scope)", async () => {
    const f = await q13Fixture();
    const full = await f.withRepresentation();
    const newerLedger = editFact(full, REQUIRED_LEDGER_KEY, (fact) => (fact.version = 2));
    expect(codes(withheld(verifyQ13Currentness(newerLedger, premises())))).toEqual([
      "SCOPE_NOT_CURRENT",
    ]);
    const movedUnit = editFact(full, REQUIRED_LEDGER_KEY, (fact) => {
      fact.version = 2;
      fact.value.units[0].presence = "place-elsewhere";
    });
    expect(codes(withheld(verifyQ13Currentness(movedUnit, premises())))).toEqual([
      "SCOPE_NOT_CURRENT",
    ]);
    // a scope whose pinned ledger versions or accounted units differ from what the ledgers derive
    const wrongPins = editFact(
      full,
      SCOPE_KEY,
      (fact) => (fact.value.representations[0].version = 9),
    );
    expect(codes(withheld(verifyQ13Currentness(wrongPins, premises())))).toEqual([
      "SCOPE_NOT_CURRENT",
    ]);
    const wrongAccounted = editFact(full, SCOPE_KEY, (fact) => {
      fact.value.accounted[0].unit_ids = [OTHER_STAFF_ID];
    });
    expect(codes(withheld(verifyQ13Currentness(wrongAccounted, premises())))).toEqual([
      "SCOPE_NOT_CURRENT",
    ]);
    // an accounting whose count contradicts its own identities is not even a well-formed scope
    const incoherent = editFact(full, SCOPE_KEY, (fact) => (fact.value.accounted[0].count = 5));
    expect(codes(withheld(verifyQ13Currentness(incoherent, premises())))).toEqual([
      "CENSUS_MALFORMED_CARRIER",
    ]);
  });

  it("a wrong locality, PC or required-ledger pin withholds", async () => {
    const f = await q13Fixture();
    const full = await f.withRepresentation();
    // wrong locality: the PC is not there
    const elsewhere = premises({ locality: { world_id: FIXTURE_WORLD_ID, locus_id: OTHER_LOCUS } });
    expect(codes(withheld(deriveQ13Scope(f.vacant, elsewhere, DECLARATION)))).toContain(
      "PC_LOCUS_MISMATCH",
    );
    // wrong PC: it has no custody record in the view
    expect(
      codes(
        withheld(deriveQ13Scope(f.vacant, premises({ pc_id: "pc-someone-else" }), DECLARATION)),
      ),
    ).toContain("PC_LOCUS_NOT_ESTABLISHED");
    // wrong ledger pin: another slot, or one that is not a ledger slot at all
    expect(
      codes(
        withheld(
          deriveQ13Scope(
            f.vacant,
            premises({ required_ledger_key: populationLedgerKey("ledger-nowhere") }),
            DECLARATION,
          ),
        ),
      ),
    ).toContain("REQUIRED_LEDGER_MISSING");
    expect(
      codes(
        withheld(
          verifyQ13Currentness(full, premises({ required_ledger_key: "world/not-a-ledger" })),
        ),
      ),
    ).toEqual(["PREMISE_INVALID"]);
    // the PC's custody names another locus than the premise says (and the view)
    const moved = editFact(f.vacant, CUSTODY_KEY, (fact) => {
      fact.value = JSON.parse(JSON.stringify(fact.value).replaceAll(FIXTURE_LOCUS_ID, OTHER_LOCUS));
    });
    expect(codes(withheld(deriveQ13Scope(moved, premises(), DECLARATION)))).toEqual([
      "PC_LOCUS_MISMATCH",
    ]);
  });

  it("malformed premises withhold, each naming why", async () => {
    const f = await q13Fixture();
    const bad: Record<string, unknown>[] = [
      { bounded_unit_ids: [] },
      { bounded_unit_ids: [STAFF_ID, STAFF_ID] },
      { bounded_unit_ids: ["unit-b", "unit-a"] },
      { bounded_unit_ids: ["not an id!"] },
      { bounded_unit_ids: "unit" },
      { pc_id: "not an id!" },
      { locality: { world_id: "not an id!", locus_id: FIXTURE_LOCUS_ID } },
      { locality: { world_id: FIXTURE_WORLD_ID, locus_id: 7 } },
      { required_ledger_key: undefined },
    ];
    for (const over of bad) {
      const r = withheld(deriveQ13Scope(f.vacant, premises(over as any), DECLARATION));
      expect(codes(r), JSON.stringify(over)).toEqual(["PREMISE_INVALID"]);
      // no scan was made for an unusable premise
      expect(r.work.full_scans).toBe(0);
    }
    expect(codes(withheld(deriveQ13Scope(f.vacant, null as any, DECLARATION)))).toEqual([
      "PREMISE_INVALID",
    ]);
  });

  it("no canonical clock withholds", async () => {
    const f = await q13Fixture();
    const noClock = edit(f.vacant, (c) => void c.delete(TEMPORAL_STATE_KEY));
    expect(codes(withheld(deriveQ13Scope(noClock, premises(), DECLARATION)))).toContain(
      "NO_CANONICAL_CLOCK",
    );
  });

  it("the stored representation only matches in status: wrong or absent evidence withholds (matching caller status, wrong evidence)", async () => {
    const f = await q13Fixture();
    const full = await f.withRepresentation();
    // status OUTSIDE_AGGREGATE as the caller would claim, pinned to a scope version that does not exist
    const wrongScopePin = editFact(full, REP_KEY, (fact) => (fact.value.scope.version = 77));
    expect(codes(withheld(verifyQ13Currentness(wrongScopePin, premises())))).toEqual([
      "REPRESENTATION_SCOPE_PIN_MISMATCH",
    ]);
    // pinned to no scope at all
    const noScopePin = editFact(full, REP_KEY, (fact) => (fact.value.scope = null));
    expect(codes(withheld(verifyQ13Currentness(noScopePin, premises())))).toContain(
      "REPRESENTATION_SCOPE_PIN_MISMATCH",
    );
    // right status and pin, wrong ledger evidence in the determination: the ledger pin it cites is not the ledger's version
    expect((full.get(REP_KEY)!.value as any).ledgers).toEqual([
      { fact_key: REQUIRED_LEDGER_KEY, version: 1 },
    ]);
    const wrongEvidence = editFact(full, REP_KEY, (fact) => (fact.value.ledgers[0].version = 9));
    expect(codes(withheld(verifyQ13Currentness(wrongEvidence, premises())))).toEqual([
      "REPRESENTATION_NOT_CURRENT",
    ]);
    // right status and pin, the ledger evidence dropped altogether
    const noEvidence = editFact(full, REP_KEY, (fact) => (fact.value.ledgers = []));
    expect(codes(withheld(verifyQ13Currentness(noEvidence, premises())))).toEqual([
      "REPRESENTATION_NOT_CURRENT",
    ]);
    // the determination concerns another locality
    const wrongLocality = editFact(
      full,
      REP_KEY,
      (fact) => (fact.value.locality.locus_id = OTHER_LOCUS),
    );
    expect(codes(withheld(verifyQ13Currentness(wrongLocality, premises())))).toContain(
      "REPRESENTATION_LOCALITY_MISMATCH",
    );
    // no determination at all
    const none = edit(full, (c) => void c.delete(REP_KEY));
    expect(codes(withheld(verifyQ13Currentness(none, premises())))).toEqual([
      "REPRESENTATION_MISSING",
    ]);
    // no scope at all
    const noScope = edit(full, (c) => void c.delete(SCOPE_KEY));
    expect(codes(withheld(verifyQ13Currentness(noScope, premises())))).toContain("SCOPE_MISSING");
  });

  it("first-write candidates are withheld when a record already stands at either slot", async () => {
    const f = await q13Fixture();
    const scoped = await f.withScope();
    const full = await f.withRepresentation();
    expect(codes(withheld(deriveQ13Scope(scoped, premises(), DECLARATION)))).toEqual([
      "SCOPE_SLOT_OCCUPIED",
    ]);
    expect(codes(withheld(deriveQ13Scope(full, premises(), DECLARATION)))).toEqual([
      "REPRESENTATION_SLOT_OCCUPIED",
      "SCOPE_SLOT_OCCUPIED",
    ]);
    expect(codes(withheld(deriveQ13Representation(full, premises())))).toEqual([
      "REPRESENTATION_SLOT_OCCUPIED",
    ]);
    // a representation candidate needs the stored scope first
    expect(codes(withheld(deriveQ13Representation(f.vacant, premises())))).toEqual([
      "SCOPE_MISSING",
    ]);
  });

  it("UNKNOWN is refused, and the refusal agrees with the existing derivation", async () => {
    const f = await q13Fixture();
    const scoped = await f.withScope();
    const full = await f.withRepresentation();
    const locus = localityOf(FIXTURE_WORLD_ID, FIXTURE_LOCUS_ID);
    // (a) no scope stored: the existing derivation says UNKNOWN, and the kernel yields no representation candidate
    expect(
      derivePcRepresentation(PC, locus, f.vacant).ok &&
        (derivePcRepresentation(PC, locus, f.vacant) as any).value.status,
    ).toBe(PC_REPRESENTATION_UNKNOWN);
    expect(codes(withheld(deriveQ13Representation(f.vacant, premises())))).toEqual([
      "SCOPE_MISSING",
    ]);
    // (b) the stored scope went stale (a ledger advanced): UNKNOWN again, and again no candidate
    const stale = editFact(scoped, REQUIRED_LEDGER_KEY, (fact) => (fact.version = 2));
    expect((derivePcRepresentation(PC, locus, stale) as any).value.status).toBe(
      PC_REPRESENTATION_UNKNOWN,
    );
    expect(codes(withheld(deriveQ13Representation(stale, premises())))).toEqual([
      "SCOPE_NOT_CURRENT",
    ]);
    // (c) a STORED determination of UNKNOWN (with or without its scope pin) never holds, and its status is reported
    const storedUnknown = editFact(full, REP_KEY, (fact) => {
      fact.value.status = PC_REPRESENTATION_UNKNOWN;
      fact.value.scope = null;
      fact.value.ledgers = [];
    });
    const r = withheld(verifyQ13Currentness(storedUnknown, premises()));
    expect(codes(r)).toEqual(["REPRESENTATION_NOT_OUTSIDE", "REPRESENTATION_SCOPE_PIN_MISMATCH"]);
    expect(r.observed_status).toBe(PC_REPRESENTATION_UNKNOWN);
    const storedUnknownKeepingPin = editFact(
      full,
      REP_KEY,
      (fact) => (fact.value.status = PC_REPRESENTATION_UNKNOWN),
    );
    expect(codes(withheld(verifyQ13Currentness(storedUnknownKeepingPin, premises())))).toEqual([
      "REPRESENTATION_NOT_OUTSIDE",
    ]);
  });

  it("a PC whose own place cannot be established is refused: no custody record, or no locus fact to resolve", async () => {
    const f = await q13Fixture();
    const noCustody = edit(f.vacant, (c) => void c.delete(CUSTODY_KEY));
    expect(codes(withheld(deriveQ13Scope(noCustody, premises(), DECLARATION)))).toEqual([
      "PC_LOCUS_NOT_ESTABLISHED",
    ]);
    const garbled = editFact(f.vacant, CUSTODY_KEY, (fact) => (fact.value = { garbage: true }));
    expect(codes(withheld(deriveQ13Scope(garbled, premises(), DECLARATION)))).toContain(
      "PC_LOCUS_NOT_ESTABLISHED",
    );
  });
});

describe("P5-S3 Q13 kernel — non-overblocking controls (acceptance 2)", () => {
  it("valid unrelated owners' facts never block, and are never examined", async () => {
    const f = await q13Fixture();
    const noisy = edit(f.vacant, (c) => {
      for (let i = 0; i < 25; i++) {
        const key = `unrelated-owner/thing-${i}`;
        c.set(key, plainFact(key, "unrelated-owner", { anything: i, nested: { deep: [i] } }));
      }
      // an unrelated fact whose value is garbage for ANY schema is still not Population's concern
      c.set(
        "unrelated-owner/garbage",
        plainFact("unrelated-owner/garbage", "unrelated-owner", null),
      );
    });
    const a = deriveQ13Scope(f.vacant, premises(), DECLARATION);
    const b = deriveQ13Scope(noisy, premises(), DECLARATION);
    expect(b.verdict).toBe("DERIVED");
    if (a.verdict !== "DERIVED" || b.verdict !== "DERIVED") return;
    expect(b.scope_candidate).toEqual(a.scope_candidate);
    expect(b.accounting).toEqual(a.accounting);
  });

  it("the PC's own lawful Population records (occupancy, S2 pickup occupancy) are recognised and never block", async () => {
    const f = await q13Fixture();
    const now = (f.vacant.get(TEMPORAL_STATE_KEY)!.value as any).canonical_time;
    const occKey = popPcOccupancyKey(PC);
    const occupancy = {
      pc_id: PC,
      act_id: "act-fixture",
      status: PC_OCCUPANCY_OPEN,
      interval: { from: now, to: { ...now, value: now.value + 10 } },
      commitment: { fact_key: "pc-collection/fixture/commitment", version: 1 },
      mechanism: { fact_key: "pc-collection/fixture/mechanism", version: 1 },
      representation: { fact_key: REP_KEY, version: 1 },
      committer: { owner: "population", facet: FACET_POPULATION_PC_OCCUPANCY },
    };
    const withOccupancy = edit(f.vacant, (c) =>
      c.set(occKey, {
        ...plainFact(occKey, "population", occupancy),
        facet: FACET_POPULATION_PC_OCCUPANCY,
      }),
    );
    const pickup = edit(withOccupancy, (c) =>
      c.set(S2_KEY, {
        ...plainFact(S2_KEY, "population", noncanonicalOpen()),
        facet: OCCUPANCY_FACET,
      }),
    );
    for (const view of [withOccupancy, pickup]) {
      expect(censusPopulationCarriers(view).verdict).toBe("COMPLETE");
      const r = deriveQ13Scope(view, premises(), DECLARATION);
      expect(r.verdict).toBe("DERIVED");
      // they are the PC's own facts: they change no accounting
      const base = deriveQ13Scope(f.vacant, premises(), DECLARATION);
      if (r.verdict === "DERIVED" && base.verdict === "DERIVED")
        expect(r.scope_candidate).toEqual(base.scope_candidate);
    }
    // each is classified as the PC's own fact, not workforce accounting
    const c = censusPopulationCarriers(pickup);
    if (c.verdict !== "COMPLETE") throw new Error("expected COMPLETE");
    expect(Object.fromEntries(c.carriers.map((x) => [x.kind_id, x.role]))).toMatchObject({
      population_pc_occupancy: "PC_OWN_FACT",
      population_workshop_pickup_occupancy: "PC_OWN_FACT",
    });
    // the same records under another identity than their key names are refused, not tolerated
    const wrongPc = edit(withOccupancy, (c) =>
      c.set(occKey, {
        ...plainFact(occKey, "population", { ...occupancy, pc_id: "pc-someone-else" }),
        facet: FACET_POPULATION_PC_OCCUPANCY,
      }),
    );
    expect(codes(withheld(deriveQ13Scope(wrongPc, premises(), DECLARATION)))).toEqual([
      "CENSUS_KEY_PAYLOAD_MISMATCH",
    ]);
    const otherKey = populationWorkshopPickupOccupancyKey("pc-someone-else");
    const wrongPickupKey = edit(f.vacant, (c) =>
      c.set(otherKey, {
        ...plainFact(otherKey, "population", noncanonicalOpen()),
        facet: OCCUPANCY_FACET,
      }),
    );
    expect(codes(withheld(deriveQ13Scope(wrongPickupKey, premises(), DECLARATION)))).toEqual([
      "CENSUS_KEY_PAYLOAD_MISMATCH",
    ]);
  });

  it("closes and Cohorts that Population really wrote are recognised, classified as derived and never block", async () => {
    const s = await seededPopulationCampaign(tempDir());
    await must(s.coordinator.advance(advanceToRequest("tx-pop-1", POP_TP)));
    const facts = new Map(s.campaign.store.listFacts().map((x) => [x.key, structuredClone(x)]));
    const c = censusPopulationCarriers(facts);
    expect(c.verdict).toBe("COMPLETE");
    if (c.verdict !== "COMPLETE") return;
    const roles = new Map(c.carriers.map((x) => [x.kind_id, x.role]));
    expect(roles.get("population_ledger")).toBe("PRIMARY_CARRIER");
    expect(roles.get("population_cohort")).toBe("DERIVED_FROM_LEDGERS");
    expect(roles.get("population_close")).toBe("DERIVED_FROM_LEDGERS");
    // every Population fact of the real campaign was classified; none was dropped
    const populationKeys = [...facts.keys()].filter((k) => k.startsWith("population/"));
    expect(c.carriers.map((x) => x.key).filter((k) => k.startsWith("population/"))).toEqual(
      populationKeys.sort(),
    );
  });
});

describe("P5-S3 Q13 kernel — determinism, currentness and no hidden effect (acceptance 3)", () => {
  it("is deterministic: the same view yields byte-identical results, and refusals are sorted", async () => {
    const f = await q13Fixture();
    const full = await f.withRepresentation();
    expect(JSON.stringify(deriveQ13Scope(f.vacant, premises(), DECLARATION))).toBe(
      JSON.stringify(deriveQ13Scope(f.vacant, premises(), DECLARATION)),
    );
    expect(JSON.stringify(verifyQ13Currentness(full, premises()))).toBe(
      JSON.stringify(verifyQ13Currentness(full, premises())),
    );
    const bad = addLedger(
      edit(f.vacant, (c) => void c.delete(TEMPORAL_STATE_KEY)),
      "ledger-extra",
      [unit("unit-x", FIXTURE_LOCUS_ID)],
    );
    const first = withheld(deriveQ13Scope(bad, premises(), DECLARATION));
    const second = withheld(deriveQ13Scope(bad, premises(), DECLARATION));
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    const sorted = [...first.refusals].sort(
      (a, b) =>
        (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) ||
        (a.key ?? "").localeCompare(b.key ?? ""),
    );
    expect(first.refusals.map((x) => x.code)).toEqual(sorted.map((x) => x.code));
  });

  it("a view's enumeration order does not change the result", async () => {
    const f = await q13Fixture();
    const full = await f.withRepresentation();
    const reversed = new Map([...full].reverse());
    expect(JSON.stringify(verifyQ13Currentness(reversed, premises()))).toBe(
      JSON.stringify(verifyQ13Currentness(full, premises())),
    );
    const noisy = addLedger(f.vacant, "ledger-extra", [unit("unit-x", FIXTURE_LOCUS_ID)]);
    const noisyReversed = new Map([...noisy].reverse());
    expect(JSON.stringify(deriveQ13Scope(noisyReversed, premises(), DECLARATION))).toBe(
      JSON.stringify(deriveQ13Scope(noisy, premises(), DECLARATION)),
    );
  });

  it("never mutates its input, the premises or the declaration", async () => {
    const f = await q13Fixture();
    const full = await f.withRepresentation();
    const p = premises();
    const d = { ...DECLARATION };
    const snap = [frozenCopy(f.vacant), frozenCopy(full), JSON.stringify(p), JSON.stringify(d)];
    deriveQ13Scope(f.vacant, p, d);
    deriveQ13Representation(await f.withScope(), p);
    verifyQ13Currentness(full, p);
    censusPopulationCarriers(full);
    expect([frozenCopy(f.vacant), frozenCopy(full), JSON.stringify(p), JSON.stringify(d)]).toEqual(
      snap,
    );
    // frozen inputs are also accepted (nothing is written to them)
    const frozen = new Map([...full].map(([k, v]) => [k, Object.freeze(v) as OwnerFact]));
    expect(verifyQ13Currentness(frozen, premises()).verdict).toBe("CURRENT");
  });

  it("a later clock alone neither refreshes nor invalidates: determined_at is historical", async () => {
    const f = await q13Fixture();
    const full = await f.withRepresentation();
    const stampedAt = (full.get(REP_KEY)!.value as any).determined_at;
    // the canonical clock advances (the owner's own time fact moves on); no ledger, scope or PC fact changes
    const later = editFact(full, TEMPORAL_STATE_KEY, (fact) => {
      fact.value.canonical_time = {
        ...fact.value.canonical_time,
        value: fact.value.canonical_time.value + 1000,
      };
    });
    expect((later.get(TEMPORAL_STATE_KEY)!.value as any).canonical_time.value).not.toBe(
      (full.get(TEMPORAL_STATE_KEY)!.value as any).canonical_time.value,
    );
    const held = verifyQ13Currentness(later, premises());
    expect(held.verdict).toBe("CURRENT");
    // nothing was rewritten: the stored determination still carries its original instant
    expect((later.get(REP_KEY)!.value as any).determined_at).toEqual(stampedAt);
    // and a stored record with an older stamp than the scope's is not "refreshed" either way
    const olderStamp = editFact(full, REP_KEY, (fact) => {
      fact.value.determined_at = { ...fact.value.determined_at, value: 0 };
    });
    expect(verifyQ13Currentness(olderStamp, premises()).verdict).toBe("CURRENT");
  });

  it("a changed relevant unit, ledger version or locus withholds; the same facts afterwards hold again", async () => {
    const f = await q13Fixture();
    const full = await f.withRepresentation();
    expect(verifyQ13Currentness(full, premises()).verdict).toBe("CURRENT");
    // a unit's presence moved out of the locality: the accounting for the locus changes (the bounded unit no longer bears on it)
    const unitMoved = editFact(full, REQUIRED_LEDGER_KEY, (fact) => {
      fact.version = 2;
      fact.value.units[0].presence = "place-elsewhere";
      fact.value.units[0].residence = "place-elsewhere";
    });
    expect(verifyQ13Currentness(unitMoved, premises()).verdict).toBe("WITHHELD");
    // a unit joined
    const unitJoined = editFact(full, REQUIRED_LEDGER_KEY, (fact) => {
      fact.version = 2;
      fact.value.units = [unit(STAFF_ID, FIXTURE_LOCUS_ID), unit(OTHER_STAFF_ID, FIXTURE_LOCUS_ID)];
      fact.value.count = { semantics: "EXACT", count: 2 };
    });
    expect(verifyQ13Currentness(unitJoined, premises()).verdict).toBe("WITHHELD");
    // the PC's actual locus changed
    const pcMoved = editFact(full, CUSTODY_KEY, (fact) => {
      fact.value = JSON.parse(JSON.stringify(fact.value).replaceAll(FIXTURE_LOCUS_ID, OTHER_LOCUS));
    });
    expect(verifyQ13Currentness(pcMoved, premises()).verdict).toBe("WITHHELD");
    // the unchanged original still holds (no state leaked between calls)
    expect(verifyQ13Currentness(full, premises()).verdict).toBe("CURRENT");
    // a different bounded identity set is a different question
    expect(
      verifyQ13Currentness(full, premises({ bounded_unit_ids: [OTHER_STAFF_ID] })).verdict,
    ).toBe("WITHHELD");
  });

  it("the kernel result carries no authority-shaped field and never a positive by default", async () => {
    const f = await q13Fixture();
    const full = await f.withRepresentation();
    const results = [
      deriveQ13Scope(f.vacant, premises(), DECLARATION),
      deriveQ13Representation(await f.withScope(), premises()),
      verifyQ13Currentness(full, premises()),
      deriveQ13Scope(f.vacant, premises({ bounded_unit_ids: ["unit-nope"] }), DECLARATION),
    ];
    const names = new Set<string>();
    const walk = (v: unknown) => {
      if (v && typeof v === "object")
        for (const [k, x] of Object.entries(v)) {
          names.add(k);
          walk(x);
        }
    };
    results.forEach(walk);
    for (const n of names)
      expect(n, n).not.toMatch(
        /receipt|token|permit|qualif|grant|admit|publish|authori[sz]|approv/i,
      );
    // an empty or foreign view is never a positive
    expect(deriveQ13Scope(new Map(), premises(), DECLARATION).verdict).toBe("WITHHELD");
    expect(verifyQ13Currentness(new Map(), premises()).verdict).toBe("WITHHELD");
    expect(deriveQ13Scope({} as any, premises(), DECLARATION).verdict).toBe("WITHHELD");
  });
});

describe("P5-S3 Q13 kernel — deterministic operation counts (one census scan)", () => {
  it("unrelated facts and units grow only the enumeration, never the examined set or the schema work", async () => {
    const f = await q13Fixture();
    const base = deriveQ13Scope(f.vacant, premises(), DECLARATION);
    expect(base.verdict).toBe("DERIVED");
    const counts: number[] = [];
    for (const n of [0, 10, 100, 1000]) {
      const view = edit(f.vacant, (c) => {
        for (let i = 0; i < n; i++) {
          const key = `unrelated-owner/thing-${i}`;
          c.set(key, plainFact(key, "unrelated-owner", { i }));
        }
      });
      const probe = counting(view);
      const r = deriveQ13Scope(probe.view as any, premises(), DECLARATION);
      expect(r.verdict).toBe("DERIVED");
      // ONE full scan, however many unrelated facts exist
      expect(r.work.full_scans).toBe(1);
      expect(probe.calls.values).toBe(1);
      expect(r.work.facts_enumerated).toBe(view.size);
      // the examined Population set and the schema work do not move
      expect(r.work.population_candidates).toBe(base.work.population_candidates);
      expect(r.work.schema_parses).toBe(base.work.schema_parses);
      expect(r.work.ledger_view_passes).toBe(base.work.ledger_view_passes);
      counts.push(r.work.facts_enumerated);
    }
    // the enumeration grew exactly linearly with the unrelated facts; nothing else did
    expect(counts.map((c) => c - counts[0]!)).toEqual([0, 10, 100, 1000]);
  });

  it("unrelated Population ledgers grow schema work linearly and the derivation passes not at all", async () => {
    const f = await q13Fixture();
    const parses: number[] = [];
    const passes: number[] = [];
    for (const m of [0, 5, 10, 20]) {
      let view: Facts = cloneFacts(f.vacant);
      for (let i = 0; i < m; i++)
        view = addLedger(view, `ledger-unrelated-${i}`, [unit(`unit-u${i}`, "place-elsewhere")], {
          world: FIXTURE_WORLD_ID,
          locus: OTHER_LOCUS,
        });
      const r = deriveQ13Scope(view, premises(), DECLARATION);
      expect(r.verdict).toBe("DERIVED");
      expect(r.work.full_scans).toBe(1);
      parses.push(r.work.schema_parses);
      passes.push(r.work.ledger_view_passes);
    }
    const base = parses[0]!;
    expect(parses.map((p) => p - base)).toEqual([0, 5, 10, 20]);
    // the number of passes the existing derivations make does not depend on how many ledgers there are
    expect(new Set(passes).size).toBe(1);
  });

  it("a refusal on the premises does no scan at all; a refusal from the census still does only one", async () => {
    const f = await q13Fixture();
    const probe = counting(f.vacant);
    const r = withheld(
      deriveQ13Scope(probe.view as any, premises({ bounded_unit_ids: [] }), DECLARATION),
    );
    expect(r.work.full_scans).toBe(0);
    expect(probe.calls.values).toBe(0);
    const bad = edit(f.vacant, (c) => {
      for (let i = 0; i < 50; i++) {
        const key = `population/ledger-bad-${i}/nope`;
        c.set(key, plainFact(key, "population"));
      }
    });
    const probe2 = counting(bad);
    const r2 = withheld(deriveQ13Scope(probe2.view as any, premises(), DECLARATION));
    expect(r2.work.full_scans).toBe(1);
    expect(probe2.calls.values).toBe(1);
    // every one of them was reported; none was dropped
    expect(r2.refusals.filter((x) => x.code === "CENSUS_UNRECOGNISED_CARRIER")).toHaveLength(50);
  });
});
