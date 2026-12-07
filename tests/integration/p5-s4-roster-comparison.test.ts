// P5 S4 (behaviour half) — the dormant closed whole-group roster comparison, MECHANISM ONLY (T1).
//
// Every positive here compares ONE presented group with a finite roster of NATIVE derivations at an exact cut. Nothing here is a roster
// enforcement, an adopted profile, an original receipt, a first-write lineage, a clock, a historical policy or an admission: the
// "profile" is a labelled stand-in digest, the "Q13 producer" does not exist and its group envelope is a labelled NONCANONICAL fixture
// built exactly as the existing native publisher builds its own (the control test proves it byte for byte), and a MATCHED result is a
// statement about the comparison only. Genuine-host, named-client and retained-storage evidence is UNRUN.
/* eslint-disable @typescript-eslint/no-explicit-any -- the tests tamper with raw groups */
import { beforeAll, describe, expect, it } from "vitest";
import type { CommitGroup, OwnerFact } from "@immortalis/contracts";
import {
  WorkshopDutySchema,
  workshopReservationKey,
} from "../../packages/contracts/src/workshop-opening.ts";
import { factKind, sha256Canonical } from "@immortalis/engine";
import { generateFixtureRunnerKeys } from "@immortalis/testkit";
import { canonicalEqual } from "../../packages/engine/src/hash.ts";
import { gmWaitX } from "../../packages/engine/src/gm-wait-identity.ts";
import {
  compareGroupToRoster,
  type ClosedRoster,
  type RosterComparison,
  type RosterMatched,
  type RosterWithheld,
} from "../../packages/engine/src/owners/p5-roster-comparison.ts";
import { resolveKey } from "../../packages/engine/src/owners/registry.ts";
import {
  WorkshopNoticeAdapter,
  deriveNoticeEnrolment,
} from "../../packages/engine/src/owners/workshop/notice-publication.ts";
import { workshopView } from "../../packages/engine/src/owners/workshop/publication.ts";
import { resolveWorkshopKey } from "../../packages/engine/src/owners/workshop/registry.ts";
import { deriveQ13Scope } from "../../packages/engine/src/population/p5-q13-accounting.ts";
import { signedWorkshopLaneX } from "../support/b3-lane-x.ts";
import { openWorkshop } from "../support/b3-opening.ts";
import { deterministicFixtureKeys } from "../support/deterministic-keys.ts";
import { DECLARATION, plainFact, premises, q13Fixture } from "../support/p5-s3-q13-fixture.ts";
import {
  OTHER_SYNTHETIC_PROFILE_SHA256,
  Q13_NONCANONICAL_RULE,
  Q13_PRODUCER,
  Q13_REPRESENTATION_IDS,
  Q13_REPRESENTATION_OPERATION,
  Q13_SCOPE_IDS,
  Q13_SCOPE_OPERATION,
  REPRESENTATION_FACT_KEY,
  SCOPE_FACT_KEY,
  SYNTHETIC_PROFILE_SHA256,
  copyOf,
  q13Roster,
  q13RepresentationEntry,
  q13RepresentationGroup,
  q13ScopeEntry,
  q13ScopeGroup,
  slotOfKinds,
  viewOf,
  type RosterTestView,
} from "../support/p5-s4-roster-fixture.ts";
import { must } from "../support/temporal.ts";

const present = (roster: ClosedRoster<RosterTestView>, view: RosterTestView, group: unknown) =>
  compareGroupToRoster(roster, { profile_sha256: roster.profile_sha256, view, group });
const matched = (r: RosterComparison): RosterMatched => {
  expect(r.verdict, JSON.stringify(r)).toBe("MATCHED");
  return r as RosterMatched;
};
const withheld = (r: RosterComparison): RosterWithheld => {
  expect(r.verdict, JSON.stringify(r)).toBe("WITHHELD");
  return r as RosterWithheld;
};
const codes = (r: RosterComparison) => withheld(r).refusals.map((x) => x.code);
const deepFreeze = <T>(v: T): T => {
  if (v && typeof v === "object" && !Object.isFrozen(v)) {
    Object.freeze(v);
    for (const child of Object.values(v)) deepFreeze(child);
  }
  return v;
};

// ---------------------------------------------------------------------------------------------
// The noncanonical Q13 first writes, derived from the unchanged S3 kernel over the real collection campaign.
// ---------------------------------------------------------------------------------------------
describe("Q13 scope and representation expected one-write groups (noncanonical, S3-derived values)", () => {
  let vacant: RosterTestView;
  let scoped: RosterTestView;
  /** the scoped view with the stored scope's provenance rewritten to this roster's own first write: SYNTHETIC "as if", comparison only */
  let asIf: RosterTestView;
  let cpaaScope: CommitGroup;
  let storeHash: () => string;
  const CPAA_IDS = {
    group_id: "col-group-981",
    intent_id: "col-intent-981",
    cause: "col-cause-981",
    basis: "fixture-basis",
    secrecy: "fixture-visibility",
  };

  beforeAll(async () => {
    const f = await q13Fixture();
    const store = f.s.campaign.store;
    const head0 = store.head();
    vacant = viewOf(head0.campaign_id, head0.revision, f.vacant);
    const scopedFacts = await f.withScope();
    const head1 = store.head();
    scoped = viewOf(head1.campaign_id, head1.revision, scopedFacts);
    cpaaScope = store.committedGroup(CPAA_IDS.intent_id)!;
    const asIfFacts = new Map(
      [...scopedFacts].map(([k, fact]) => [k, structuredClone(fact)] as [string, OwnerFact]),
    );
    const stored = asIfFacts.get(SCOPE_FACT_KEY)!;
    asIfFacts.set(SCOPE_FACT_KEY, {
      ...stored,
      provenance: {
        group_id: Q13_SCOPE_IDS.group_id,
        intent_id: Q13_SCOPE_IDS.intent_id,
        cause: Q13_SCOPE_IDS.cause,
        rule: Q13_NONCANONICAL_RULE,
      },
    });
    asIf = viewOf(head1.campaign_id, head1.revision, asIfFacts);
    storeHash = () => store.head().state_sha256;
  }, 60_000);

  it("[control] the helper reproduces the REAL committed CPAA scope group byte for byte, so only the Q13 identity can differ", () => {
    const twin = q13ScopeGroup(vacant, {
      ids: CPAA_IDS,
      rule: factKind("population_workforce_scope").rule,
    });
    expect(twin).toBeDefined();
    expect(canonicalEqual(twin, cpaaScope)).toBe(true);
    // and the value it carries is the one the unchanged S3 kernel derives, not a made-up string
    const derived = deriveQ13Scope(vacant.facts, premises(), DECLARATION);
    expect(derived.verdict).toBe("DERIVED");
    if (derived.verdict === "DERIVED")
      expect(canonicalEqual(cpaaScope.writes[0]!.value, derived.scope_candidate)).toBe(true);
  });

  it("POSITIVE scope: the exact one-write group matches exactly one entry; the operation is the entry's, every member is accounted", () => {
    const group = q13ScopeGroup(vacant)!;
    const r = matched(present(q13Roster(vacant), vacant, copyOf(group)));
    expect(r.comparison_only).toBe(true);
    expect(r.operation).toBe(Q13_SCOPE_OPERATION);
    expect(r.producer).toBe(Q13_PRODUCER);
    expect(r.entry_index).toBe(0);
    expect(r.accounted).toEqual([
      {
        key: SCOPE_FACT_KEY,
        owner: "population",
        facet: factKind("population_workforce_scope").facet,
        kind_id: "population_workforce_scope",
        expected_version: 0,
      },
    ]);
    // a result states a comparison and nothing an authority would: no receipt, permission, qualification or admission field
    expect(Object.keys(r).sort()).toEqual(
      [
        "accounted",
        "comparison_only",
        "entry_index",
        "operation",
        "producer",
        "slot",
        "verdict",
        "work",
      ].sort(),
    );
  });

  it("POSITIVE representation: scope and representation are separate slots with separate operations, over a labelled as-if first write", () => {
    const group = q13RepresentationGroup(asIf)!;
    expect(group).toBeDefined();
    const roster = q13Roster(asIf);
    const r = matched(present(roster, asIf, copyOf(group)));
    expect(r.operation).toBe(Q13_REPRESENTATION_OPERATION);
    expect(r.entry_index).toBe(1);
    expect(r.accounted.map((m) => m.key)).toEqual([REPRESENTATION_FACT_KEY]);
    expect(r.accounted[0]!.kind_id).toBe("population_pc_representation");
    // the representation pins the first scope and its group never carries the scope's own identity: two separate writes
    expect(group.group_id).toBe(Q13_REPRESENTATION_IDS.group_id);
    expect(group.group_id).not.toBe(Q13_SCOPE_IDS.group_id);
    // a scope group presented at the same cut is a different slot and the scope slot is occupied: it does not match the representation entry
    expect(codes(present(roster, asIf, q13ScopeGroup(vacant)))).toEqual(["DERIVATION_UNRESOLVED"]);
  });

  it("a representation with no first write of THIS roster cannot be the second write: nothing derives, so nothing matches", () => {
    const wouldBe = q13RepresentationGroup(asIf)!;
    // first write absent altogether: the scope slot is vacant at this cut
    const absent = withheld(present(q13Roster(vacant), vacant, copyOf(wouldBe)));
    expect(absent.refusals.map((x) => [x.code, x.operation])).toEqual([
      ["DERIVATION_UNRESOLVED", Q13_REPRESENTATION_OPERATION],
    ]);
    // first write present but written by ANOTHER publisher (the existing CPAA writer): S3 itself would derive, the lineage does not
    expect(q13RepresentationGroup(scoped, undefined, { lineage: false })).toBeDefined();
    expect(q13RepresentationGroup(scoped)).toBeUndefined();
    const theirs = q13RepresentationGroup(scoped, undefined, { lineage: false })!;
    expect(codes(present(q13Roster(scoped), scoped, theirs))).toEqual(["DERIVATION_UNRESOLVED"]);
  });

  it("an alternate publisher with an IDENTICAL resulting value is refused: the real CPAA scope group differs only in who published it", () => {
    const r = withheld(present(q13Roster(vacant), vacant, copyOf(cpaaScope)));
    expect(r.refusals).toHaveLength(1);
    expect(r.refusals[0]!.code).toBe("NO_MATCH");
    // identical value, reads, dependencies, authority, owner and facet; different group, intent, cause and rule (the identity of the publisher)
    expect(r.refusals[0]!.differs).toEqual(["group_id", "intent_id", "cause", "rule"]);
    const q13 = q13ScopeGroup(vacant)!;
    expect(canonicalEqual(cpaaScope.writes, q13.writes)).toBe(true);
  });

  it("an OPTION_A_V9-style workforce projection variant (LABELLED NONCANONICAL: not the real projection producer) is refused for the same reason", () => {
    const q13 = q13ScopeGroup(vacant)!;
    const variant = { ...copyOf(q13), cause: "OPTION_A_V9-workforce-projection-variant" };
    expect(withheld(present(q13Roster(vacant), vacant, variant)).refusals[0]!.differs).toEqual([
      "cause",
    ]);
    const otherRule = {
      ...copyOf(q13),
      rule: { ...Q13_NONCANONICAL_RULE, artifact: "SYNTHETIC-OPTION-A-V9-RULE" },
    };
    expect(withheld(present(q13Roster(vacant), vacant, otherRule)).refusals[0]!.differs).toEqual([
      "rule",
    ]);
  });

  /** each change to the exact group is refused, and the refusal names the part that changed */
  const base = () => q13ScopeGroup(vacant)!;
  const edit = (fn: (g: any) => void) => () => {
    const g: any = copyOf(base());
    fn(g);
    return g as CommitGroup;
  };
  it.each([
    ["campaign", edit((g) => (g.campaign_id = "another-campaign")), "CUT_MISMATCH", undefined],
    ["group owner", edit((g) => (g.owner = "world_state")), "GROUP_KIND_OWNER_MISMATCH", undefined],
    [
      "group facet",
      edit((g) => (g.facet = "population_pc_occupancy")),
      "GROUP_KIND_OWNER_MISMATCH",
      undefined,
    ],
    [
      "write owner",
      edit((g) => (g.writes[0].owner = "world_state")),
      "GROUP_KIND_OWNER_MISMATCH",
      undefined,
    ],
    [
      "write facet",
      edit((g) => (g.writes[0].facet = "population_pc_occupancy")),
      "GROUP_KIND_OWNER_MISMATCH",
      undefined,
    ],
    [
      "kind (a representation key in the scope group)",
      edit((g) => (g.writes[0].key = REPRESENTATION_FACT_KEY)),
      "GROUP_KIND_OWNER_MISMATCH",
      undefined,
    ],
    [
      "key (same kind, another locality)",
      edit(
        (g) =>
          (g.writes[0].key = SCOPE_FACT_KEY.replace(
            /\/[^/]+\/[^/]+\/workforce$/,
            "/w-other/l-other/workforce",
          )),
      ),
      "NO_MATCH",
      ["writes[0].key"],
    ],
    [
      "value",
      edit(
        (g) =>
          (g.writes[0].value = {
            ...g.writes[0].value,
            scope: { statement: "SYNTHETIC: other words" },
          }),
      ),
      "NO_MATCH",
      ["writes[0].value"],
    ],
    [
      "expected version",
      edit((g) => (g.writes[0].expected_version = 1)),
      "NO_MATCH",
      ["writes[0].expected_version"],
    ],
    ["basis", edit((g) => (g.writes[0].basis = "other-basis")), "NO_MATCH", ["writes[0].basis"]],
    [
      "secrecy",
      edit((g) => (g.writes[0].secrecy = "other-secrecy")),
      "NO_MATCH",
      ["writes[0].secrecy"],
    ],
    ["unit", edit((g) => (g.writes[0].unit = "u")), "NO_MATCH", ["writes[0].unit"]],
    ["cause", edit((g) => (g.cause = "another-cause")), "NO_MATCH", ["cause"]],
    ["group identity", edit((g) => (g.group_id = "another-group")), "NO_MATCH", ["group_id"]],
    ["intent identity", edit((g) => (g.intent_id = "another-intent")), "NO_MATCH", ["intent_id"]],
    ["rule", edit((g) => (g.rule.clause = "another-clause")), "NO_MATCH", ["rule"]],
    ["authority role", edit((g) => (g.authority.role = "role.gm")), "NO_MATCH", ["authority"]],
    [
      "authority permission",
      edit((g) => (g.authority.permission = "permission.rule.adjudicate")),
      "NO_MATCH",
      ["authority"],
    ],
    ["a read dropped", edit((g) => g.reads.pop()), "NO_MATCH", ["reads"]],
    ["a read's version", edit((g) => (g.reads[0].version += 1)), "NO_MATCH", ["reads"]],
    [
      "a read added",
      edit((g) => g.reads.push({ key: "extra-read", version: 0 })),
      "NO_MATCH",
      ["reads"],
    ],
    [
      "a dependency added",
      edit((g) => g.depends_on.push("extra-group")),
      "NO_MATCH",
      ["depends_on"],
    ],
    ["a dependency dropped", edit((g) => g.depends_on.pop()), "NO_MATCH", ["depends_on"]],
    [
      "a member added (same kind)",
      edit((g) =>
        g.writes.push({
          ...g.writes[0],
          key: SCOPE_FACT_KEY.replace(/\/[^/]+\/[^/]+\/workforce$/, "/w-2/l-2/workforce"),
        }),
      ),
      "NO_MATCH",
      ["writes:count 1 != 2"],
    ],
  ] as const)("refuses a changed %s", (_name, make, code, differs) => {
    const r = withheld(present(q13Roster(vacant), vacant, make()));
    expect(r.refusals).toHaveLength(1);
    expect(r.refusals[0]!.code).toBe(code);
    if (differs) expect(r.refusals[0]!.differs).toEqual(differs);
  });

  it("makes no write, mints no receipt and leaves the campaign's state hash and every input unchanged", () => {
    const before = storeHash();
    const group = deepFreeze(q13ScopeGroup(vacant)!);
    const roster = q13Roster(vacant);
    const r = present(roster, vacant, group);
    matched(r);
    present(roster, asIf, q13RepresentationGroup(asIf));
    present(roster, vacant, cpaaScope);
    expect(storeHash()).toBe(before);
    expect(JSON.stringify(r)).not.toMatch(/receipt|token|permit|admitted|authori[sz]ed/i);
  });

  it("matching work is bounded by the roster and does not grow with unrelated state: 0 or 400 unrelated facts, 2 or 20 entries, one derivation", () => {
    const counts = (extraFacts: number, extraEntries: number) => {
      const facts = new Map(vacant.facts);
      for (let i = 0; i < extraFacts; i++) {
        const key = `fixture-unrelated/${i}`;
        facts.set(key, plainFact(key, "fixture-owner"));
      }
      const view = viewOf(vacant.campaign_id, vacant.revision, facts);
      const filler = Array.from({ length: extraEntries }, (_, i) => ({
        operation: `NONCANONICAL_FILLER_${i}`,
        producer: Q13_PRODUCER,
        // a slot no presented group occupies: it is compared, never derived
        slot: slotOfKinds("population_ledger"),
        derive: () => {
          throw new Error("a filler entry must never derive");
        },
      }));
      const roster = q13Roster(view, {
        entries: [q13ScopeEntry(), q13RepresentationEntry(), ...filler],
      });
      const r = matched(present(roster, view, q13ScopeGroup(view)));
      return { ...r.work };
    };
    const small = counts(0, 0);
    expect(small).toEqual({
      entries_examined: 2,
      slot_comparisons: 2,
      derivations: 1,
      schema_parses: 2,
      kind_resolutions: 2,
      canonical_comparisons: 1,
      difference_comparisons: 0,
    });
    // unrelated state adds nothing at all
    expect(counts(400, 0)).toEqual(small);
    // 18 more entries add only their own validation and slot comparison, never a derivation or a comparison
    expect(counts(0, 18)).toEqual({ ...small, entries_examined: 20, slot_comparisons: 20 });
    expect(counts(400, 18)).toEqual(counts(0, 18));
  });
});

// ---------------------------------------------------------------------------------------------
// The roster, the premises, the presented group and the derivations: every one fails closed.
// ---------------------------------------------------------------------------------------------
describe("the roster, the premises, the presented group and the derivations all fail closed", () => {
  let view: RosterTestView;
  let group: CommitGroup;
  beforeAll(async () => {
    const f = await q13Fixture();
    const head = f.s.campaign.store.head();
    view = viewOf(head.campaign_id, head.revision, f.vacant);
    group = q13ScopeGroup(view)!;
  }, 60_000);
  const roster = (over: Partial<ClosedRoster<RosterTestView>> = {}) => q13Roster(view, over);

  it("the control positive holds under this roster", () => {
    matched(present(roster(), view, group));
  });

  /** an entry that must never be asked to derive: every roster defect withholds BEFORE any derivation */
  let derived = 0;
  const spy = () => ({
    ...q13RepresentationEntry(),
    operation: "SPY_MUST_NEVER_DERIVE",
    derive: () => {
      derived += 1;
      return undefined;
    },
  });
  const defects: readonly [string, () => ClosedRoster<RosterTestView>, readonly string[]][] = [
    ["an empty roster", () => roster({ entries: [] }), ["ROSTER_EMPTY"]],
    [
      "a digest that is not lowercase sha256",
      () =>
        roster({
          profile_sha256: SYNTHETIC_PROFILE_SHA256.toUpperCase(),
          entries: [q13ScopeEntry(), spy()],
        }),
      ["ROSTER_INVALID"],
    ],
    [
      "a cut with no campaign",
      () => roster({ cut: { campaign_id: "", revision: 0 }, entries: [q13ScopeEntry(), spy()] }),
      ["ROSTER_INVALID"],
    ],
    [
      "a cut with a fractional revision",
      () => roster({ cut: { campaign_id: "c", revision: 1.5 }, entries: [q13ScopeEntry(), spy()] }),
      ["ROSTER_INVALID"],
    ],
    [
      "no qualified producer (every entry is then unqualified too)",
      () => roster({ qualified_producers: [], entries: [q13ScopeEntry(), spy()] }),
      ["ROSTER_INVALID", "PRODUCER_UNQUALIFIED", "PRODUCER_UNQUALIFIED"],
    ],
    [
      "a repeated qualified producer",
      () =>
        roster({
          qualified_producers: [Q13_PRODUCER, Q13_PRODUCER],
          entries: [q13ScopeEntry(), spy()],
        }),
      ["ROSTER_INVALID"],
    ],
    [
      "an entry whose producer is not qualified",
      () =>
        roster({ entries: [{ ...q13ScopeEntry(), producer: "SYNTHETIC-someone-else" }, spy()] }),
      ["PRODUCER_UNQUALIFIED"],
    ],
    [
      "two entries declaring one operation",
      () => roster({ entries: [q13ScopeEntry(), { ...spy(), operation: Q13_SCOPE_OPERATION }] }),
      ["ROSTER_DUPLICATE_OPERATION"],
    ],
    [
      "an entry with an unsorted slot",
      () =>
        roster({
          entries: [
            { ...q13ScopeEntry(), slot: { ...q13ScopeEntry().slot, kinds: ["b", "a"] } },
            spy(),
          ],
        }),
      ["ROSTER_INVALID"],
    ],
    [
      "an entry with no derivation",
      () => roster({ entries: [{ ...q13ScopeEntry(), derive: undefined as never }, spy()] }),
      ["ROSTER_INVALID"],
    ],
  ];
  it.each(defects)(
    "a roster with %s withholds every presentation before any derivation",
    (_n, make, expected) => {
      derived = 0;
      expect(codes(present(make(), view, group))).toEqual(expected);
      expect(derived).toBe(0);
    },
  );

  it("refuses a presentation for another profile, another revision or another campaign", () => {
    const base = roster();
    expect(
      codes(
        compareGroupToRoster(base, { profile_sha256: OTHER_SYNTHETIC_PROFILE_SHA256, view, group }),
      ),
    ).toEqual(["PROFILE_MISMATCH"]);
    expect(codes(present(base, { ...view, revision: view.revision + 1 }, group))).toEqual([
      "CUT_MISMATCH",
    ]);
    expect(codes(present(base, { ...view, campaign_id: "another-campaign" }, group))).toEqual([
      "CUT_MISMATCH",
    ]);
  });

  it("refuses a malformed presented group, and a caller-supplied operation label is not a field a group may carry", () => {
    for (const bad of [
      undefined,
      null,
      {},
      "group",
      { ...copyOf(group), writes: [] },
      { ...copyOf(group), extra: 1 },
    ])
      expect(codes(present(roster(), view, bad)), JSON.stringify(bad)).toEqual(["GROUP_MALFORMED"]);
    expect(
      codes(present(roster(), view, { ...copyOf(group), operation: Q13_SCOPE_OPERATION })),
    ).toEqual(["GROUP_MALFORMED"]);
    // the operation name written into a field a group DOES have changes nothing: the group is judged by its fields, not its labels
    const labelled = { ...copyOf(group), cause: Q13_SCOPE_OPERATION };
    const r = withheld(present(roster(), view, labelled));
    expect(r.refusals[0]).toMatchObject({ code: "NO_MATCH", differs: ["cause"] });
  });

  it("refuses an unknown, extension-owner or out-of-canon group and a wildcard key, whatever the roster says", () => {
    const foreign = (owner: string, facet: string, key: string): CommitGroup => ({
      ...copyOf(group),
      owner,
      facet,
      writes: [{ ...copyOf(group.writes[0]!), owner, facet, key }],
    });
    expect(
      codes(
        present(
          roster(),
          view,
          foreign("fixture:extension-owner", "fixture_facet", "fixture-extension/thing"),
        ),
      ),
    ).toEqual(["GROUP_KEY_UNREGISTERED"]);
    expect(codes(present(roster(), view, foreign("ooc", "ooc_facet", "ooc/narration/1")))).toEqual([
      "GROUP_KEY_UNREGISTERED",
    ]);
    expect(
      codes(
        present(
          roster(),
          view,
          foreign("population", "population_workforce_scope", "population-scope/*/*/workforce"),
        ),
      ),
    ).toEqual(["GROUP_KEY_WILDCARD"]);
    // a registered group no entry stands for: unqualified, not unknown
    expect(
      codes(
        present(roster({ entries: [q13ScopeEntry()] }), view, {
          ...copyOf(group),
          writes: [{ ...copyOf(group.writes[0]!), key: REPRESENTATION_FACT_KEY }],
        }),
      ),
    ).toEqual(["GROUP_KIND_OWNER_MISMATCH"]);
    const rep = q13RepresentationGroup(
      viewOf(view.campaign_id, view.revision, view.facts),
      undefined,
      { lineage: false },
    );
    // (the S3 representation needs a stored scope; build the group a wrong publisher would present by hand)
    const handMade = rep ?? {
      ...copyOf(group),
      facet: factKind("population_pc_representation").facet,
      writes: [
        {
          ...copyOf(group.writes[0]!),
          facet: factKind("population_pc_representation").facet,
          key: REPRESENTATION_FACT_KEY,
        },
      ],
    };
    expect(codes(present(roster({ entries: [q13ScopeEntry()] }), view, handMade))).toEqual([
      "NO_ENTRY_FOR_SLOT",
    ]);
  });

  it("an entry that cannot derive its complete group matches nothing: unresolved, thrown, incomplete, wildcard, wrong slot and wrong campaign", () => {
    const entryWith = (derive: (v: RosterTestView) => CommitGroup | undefined) => ({
      ...q13ScopeEntry(),
      derive,
    });
    const refused = (derive: (v: RosterTestView) => CommitGroup | undefined) =>
      withheld(present(roster({ entries: [entryWith(derive)] }), view, group)).refusals.map(
        (x) => x.code,
      );
    expect(refused(() => undefined)).toEqual(["DERIVATION_UNRESOLVED"]);
    expect(
      refused(() => {
        throw new Error("boom");
      }),
    ).toEqual(["DERIVATION_FAILED"]);
    expect(refused(() => ({}) as never)).toEqual(["EXPECTED_NOT_COMPLETE"]);
    // an unresolved dynamic slot: a placeholder stands where a key belongs
    expect(
      refused(() => ({
        ...copyOf(group),
        writes: [
          { ...copyOf(group.writes[0]!), key: "population-scope/{world}/{locus}/workforce" },
        ],
      })),
    ).toEqual(["EXPECTED_NOT_COMPLETE"]);
    expect(
      refused(() => ({
        ...copyOf(group),
        writes: [{ ...copyOf(group.writes[0]!), key: "fixture-unregistered/key" }],
      })),
    ).toEqual(["EXPECTED_NOT_COMPLETE"]);
    // the derivation answers in another slot or another campaign than the entry declares
    expect(
      refused(() => ({
        ...copyOf(group),
        facet: factKind("population_pc_representation").facet,
        writes: [
          {
            ...copyOf(group.writes[0]!),
            facet: factKind("population_pc_representation").facet,
            key: REPRESENTATION_FACT_KEY,
          },
        ],
      })),
    ).toEqual(["EXPECTED_SLOT_MISMATCH"]);
    expect(refused(() => ({ ...copyOf(group), campaign_id: "another-campaign" }))).toEqual([
      "EXPECTED_SLOT_MISMATCH",
    ]);
  });

  // B-S4-1: a same-slot competitor that could not be FULLY evaluated is not proven absent, so it withholds even beside one exact
  // match. Only a competitor that was fully derived and is unequal is ruled out. Entries of another slot are never asked to derive.
  describe("an exact match beside a competitor in the same slot", () => {
    const competitor = (derive: (v: RosterTestView) => CommitGroup | undefined) => ({
      ...q13ScopeEntry(),
      operation: "COMPETITOR",
      derive,
    });
    const wildcardKey = () => ({
      ...copyOf(group),
      writes: [{ ...copyOf(group.writes[0]!), key: "population-scope/{world}/{locus}/workforce" }],
    });
    const unregisteredKey = () => ({
      ...copyOf(group),
      writes: [{ ...copyOf(group.writes[0]!), key: "fixture-unregistered/key" }],
    });
    const otherSlot = () => ({
      ...copyOf(group),
      facet: factKind("population_pc_representation").facet,
      writes: [
        {
          ...copyOf(group.writes[0]!),
          facet: factKind("population_pc_representation").facet,
          key: REPRESENTATION_FACT_KEY,
        },
      ],
    });
    const unresolvedCompetitors: readonly [
      string,
      string,
      (v: RosterTestView) => CommitGroup | undefined,
    ][] = [
      ["derives nothing", "DERIVATION_UNRESOLVED", () => undefined],
      [
        "throws",
        "DERIVATION_FAILED",
        () => {
          throw new Error("boom");
        },
      ],
      ["derives a malformed group", "EXPECTED_NOT_COMPLETE", () => ({}) as never],
      ["derives a wildcard key", "EXPECTED_NOT_COMPLETE", () => wildcardKey() as CommitGroup],
      [
        "derives an unregistered key",
        "EXPECTED_NOT_COMPLETE",
        () => unregisteredKey() as CommitGroup,
      ],
      [
        "derives a group in another slot",
        "EXPECTED_SLOT_MISMATCH",
        () => otherSlot() as CommitGroup,
      ],
      [
        "derives a group for another campaign",
        "EXPECTED_SLOT_MISMATCH",
        () => ({ ...copyOf(group), campaign_id: "another-campaign" }),
      ],
    ];

    it("[control] the exact entry alone matches, so every withholding below is the competitor's doing", () => {
      matched(present(roster({ entries: [q13ScopeEntry()] }), view, group));
    });

    for (const [what, code, derive] of unresolvedCompetitors)
      it(`WITHHOLDS when the competitor ${what}, whichever side of the exact entry it stands on: ${code}`, () => {
        for (const entries of [
          [q13ScopeEntry(), competitor(derive)],
          [competitor(derive), q13ScopeEntry()],
        ]) {
          const r = withheld(present(roster({ entries }), view, group));
          expect(r.refusals.map((x) => x.code)).toEqual([code]);
          expect(r.refusals[0]!.operation).toBe("COMPETITOR");
          // both same-slot entries were derived: the unresolved one is counted, not skipped
          expect(r.work.derivations).toBe(2);
        }
      });

    it("an exact match beside a FULLY EVALUATED unequal competitor still matches: that competitor is ruled out, whichever side it stands on", () => {
      const unequal = (change: (g: CommitGroup) => CommitGroup) =>
        competitor((v) => {
          const g = q13ScopeGroup(v);
          return g ? change(g) : undefined;
        });
      const changes: readonly [string, (g: CommitGroup) => CommitGroup][] = [
        ["another cause", (g) => ({ ...g, cause: "another-cause" })],
        ["another group identity", (g) => ({ ...g, group_id: "another-group" })],
        [
          "another value",
          (g) => ({
            ...g,
            writes: [{ ...g.writes[0]!, value: { ...(g.writes[0]!.value as object), extra: 1 } }],
          }),
        ],
        [
          "another expected version",
          (g) => ({ ...g, writes: [{ ...g.writes[0]!, expected_version: 7 }] }),
        ],
      ];
      for (const [what, change] of changes)
        for (const entries of [
          [q13ScopeEntry(), unequal(change)],
          [unequal(change), q13ScopeEntry()],
        ]) {
          const r = matched(present(roster({ entries }), view, group));
          expect(r.operation, what).toBe(Q13_SCOPE_OPERATION);
          expect(r.work.derivations, what).toBe(2);
        }
    });

    it("two exact matches are ambiguous, never first-wins, and an unresolved third entry is reported with them", () => {
      const twin = { ...q13ScopeEntry(), operation: "SECOND_ENTRY_SAME_GROUP" };
      const ambiguous = withheld(
        present(roster({ entries: [q13ScopeEntry(), twin] }), view, group),
      );
      expect(ambiguous.refusals.map((x) => x.code)).toEqual(["AMBIGUOUS_MATCH"]);
      const withThird = withheld(
        present(
          roster({ entries: [q13ScopeEntry(), twin, competitor(() => undefined)] }),
          view,
          group,
        ),
      );
      expect(withThird.refusals.map((x) => x.code)).toEqual([
        "AMBIGUOUS_MATCH",
        "DERIVATION_UNRESOLVED",
      ]);
    });

    it("an entry of ANOTHER slot is never asked to derive, so it cannot block or change an exact match", () => {
      let asked = 0;
      const elsewhere = {
        ...q13RepresentationEntry(),
        operation: "OTHER_SLOT_THROWS_IF_ASKED",
        derive: () => {
          asked += 1;
          throw new Error("must not be asked");
        },
      };
      const r = matched(present(roster({ entries: [elsewhere, q13ScopeEntry()] }), view, group));
      expect(asked).toBe(0);
      expect(r.operation).toBe(Q13_SCOPE_OPERATION);
      expect(r.work.derivations).toBe(1);
    });
  });

  it("presented and derived groups are only read: a deeply frozen group and roster compare without a single write", () => {
    const frozen = deepFreeze(copyOf(group));
    const r = present(deepFreeze(roster()), view, frozen);
    expect(r.verdict).toBe("MATCHED");
  });
});

// ---------------------------------------------------------------------------------------------
// A concrete NATIVE producer-derived multi-write group: the Workshop notice enrolment (enrolment plus reservation slot).
// ---------------------------------------------------------------------------------------------
describe("a native producer-derived multi-write group, committed through the real owner path first", () => {
  it("matches only the exact complete group; every member is accounted; any added, dropped, reordered or altered member is refused", async () => {
    let signed!: ReturnType<typeof signedWorkshopLaneX>;
    const keys = deterministicFixtureKeys(generateFixtureRunnerKeys().keyId);
    const h = await openWorkshop("glassbell", {
      fixedKeys: keys,
      laneX(k) {
        signed = signedWorkshopLaneX(k, true);
        return signed.fixture;
      },
    });
    try {
      const store = h.campaign.store;
      const historyId = h.admission.historyVerificationId!;
      const x = (gmWaitX("session-original-1", "1") as { x: string }).x;
      const duty = store.listFacts().find((f) => WorkshopDutySchema.safeParse(f.value).success)!;
      signed.authorize(workshopView(store), x, duty.key);

      // the prestate, frozen BEFORE the owner commits: the cut every derivation below reads
      const state = store.canonicalState!();
      const prestate = viewOf(
        state.campaign_id,
        state.revision,
        new Map([...state.facts].map(([k, f]) => [k, structuredClone(f)] as [string, OwnerFact])),
      );
      const derive = (v: RosterTestView) =>
        deriveNoticeEnrolment(
          { campaign_id: v.campaign_id, revision: v.revision, get: (k) => v.facts.get(k) },
          x,
          duty.key,
          historyId,
          signed.fixture.noticeSource,
        );
      const native = derive(prestate)!;
      expect(native).toBeDefined();
      expect(native.writes).toHaveLength(2);

      // the REAL owner path commits it; the presented group is what the journal holds, not what the derivation returned
      await must(
        new WorkshopNoticeAdapter(store, historyId, signed.fixture.noticeSource).enrol(
          x,
          duty.key,
        )!,
      );
      const committed = store.committedGroup(native.intent_id)!;
      expect(canonicalEqual(committed, native)).toBe(true);

      const resolve_kind = (key: string) => resolveWorkshopKey(key) ?? resolveKey(key)?.kind;
      const kinds = [...new Set(committed.writes.map((w) => resolve_kind(w.key)!.id))].sort();
      expect(kinds).toHaveLength(2);
      const PRODUCER = "SYNTHETIC-workshop-notice-publication-producer";
      const roster: ClosedRoster<RosterTestView> = {
        profile_sha256: SYNTHETIC_PROFILE_SHA256,
        cut: { campaign_id: prestate.campaign_id, revision: prestate.revision },
        qualified_producers: [PRODUCER],
        resolve_kind,
        entries: [
          {
            operation: "WORKSHOP_NOTICE_ENROLMENT_ORIGINAL",
            producer: PRODUCER,
            slot: { owner: committed.owner, facet: committed.facet, kinds },
            derive,
          },
        ],
      };

      const r = matched(present(roster, prestate, copyOf(committed)));
      expect(r.operation).toBe("WORKSHOP_NOTICE_ENROLMENT_ORIGINAL");
      expect(r.accounted).toHaveLength(2);
      expect(r.accounted.map((m) => m.key)).toEqual(committed.writes.map((w) => w.key));
      expect(r.accounted.map((m) => m.kind_id)).toEqual(
        committed.writes.map((w) => resolve_kind(w.key)!.id),
      );
      expect(r.work).toMatchObject({ derivations: 1, canonical_comparisons: 1 });

      const edit = (fn: (g: any) => void) => {
        const g: any = copyOf(committed);
        fn(g);
        return g as CommitGroup;
      };
      const second = committed.writes[1]!;
      const refusal = (g: CommitGroup) => withheld(present(roster, prestate, g)).refusals[0]!;
      // a dropped member leaves a kind set no entry stands for: refused by the slot, before any comparison
      expect(refusal(edit((g) => g.writes.pop())).code).toBe("NO_ENTRY_FOR_SLOT");
      expect(refusal(edit((g) => g.writes.shift())).code).toBe("NO_ENTRY_FOR_SLOT");
      // an added member (the same kind, another PC's reservation slot)
      expect(
        refusal(
          edit((g) =>
            g.writes.push({
              ...second,
              key: workshopReservationKey(committed.campaign_id, "another-pc"),
            }),
          ),
        ),
      ).toMatchObject({ code: "NO_MATCH", differs: ["writes:count 2 != 3"] });
      // reordered members
      const reordered = refusal(edit((g) => g.writes.reverse()));
      expect(reordered.code).toBe("NO_MATCH");
      expect(reordered.differs).toEqual(expect.arrayContaining(["writes[0].key", "writes[1].key"]));
      // an altered member
      expect(
        refusal(edit((g) => (g.writes[1].value = { ...g.writes[1].value, x: "another" }))).differs,
      ).toEqual(["writes[1].value"]);
      expect(refusal(edit((g) => (g.writes[1].expected_version = 7))).differs).toEqual([
        "writes[1].expected_version",
      ]);
      expect(refusal(edit((g) => (g.writes[0].secrecy = "other"))).differs).toEqual([
        "writes[0].secrecy",
      ]);
      // the envelope
      expect(refusal(edit((g) => g.reads.pop())).differs).toEqual(["reads"]);
      expect(refusal(edit((g) => g.depends_on.push("extra-group"))).differs).toEqual([
        "depends_on",
      ]);
      expect(refusal(edit((g) => (g.cause = "another-cause"))).differs).toEqual(["cause"]);
      expect(refusal(edit((g) => (g.rule.clause = "another-clause"))).differs).toEqual(["rule"]);
      expect(refusal(edit((g) => (g.authority.role = "role.gm"))).differs).toEqual(["authority"]);
      expect(refusal(edit((g) => (g.group_id = "another-group"))).differs).toEqual(["group_id"]);
      expect(refusal(edit((g) => (g.intent_id = "another-intent"))).differs).toEqual(["intent_id"]);

      // the cut is the PRESTATE: at the post-commit state the same native producer derives nothing, and the old cut no longer matches the view
      const after = store.canonicalState!();
      const post = viewOf(after.campaign_id, after.revision, new Map(after.facts));
      expect(post.revision).toBeGreaterThan(prestate.revision);
      expect(codes(present(roster, post, copyOf(committed)))).toEqual(["CUT_MISMATCH"]);
      const laterRoster = {
        ...roster,
        cut: { campaign_id: post.campaign_id, revision: post.revision },
      };
      expect(codes(present(laterRoster, post, copyOf(committed)))).toEqual([
        "DERIVATION_UNRESOLVED",
      ]);

      // and the default registry does NOT know these workshop kinds: a roster that names no resolver for them refuses the key, it never guesses
      const noResolver = { ...roster } as { resolve_kind?: unknown };
      delete noResolver.resolve_kind;
      expect(
        codes(present(noResolver as ClosedRoster<RosterTestView>, prestate, copyOf(committed))),
      ).toEqual(["GROUP_KEY_UNREGISTERED"]);
      // the comparison wrote nothing: the journal head is the owner's own commit
      expect(store.head().revision).toBe(after.revision);
      expect(sha256Canonical(store.committedGroup(native.intent_id))).toBe(
        sha256Canonical(committed),
      );
    } finally {
      await h.campaign.close();
    }
  }, 90_000);
});
