// P5 S6 (behaviour half) — the dormant, nonwriting, CONDITIONAL Q13 same-instant premise comparison, MECHANISM ONLY (T1).
//
// Every verdict here is the check's statement about ONE exact serialized cut and two HYPOTHETICAL groups: that, under those hypotheses,
// the stored first write and the proposed second write link (the unchanged S5 predicate), agree with the unchanged S3 derivation over
// this very cut, and were both determined at the one current canonical instant. There is NO actual Q13 producer, NO adopted profile,
// NO sealed roster, NO original opening and NO real Q13 receipt in this repository. The "Q13 first write" below is committed into a
// TEST core that exists only inside a test, under a labelled NONCANONICAL stand-in rule and stand-in identities; the real evidence is
// the commit core's own opaque history, handed to a test admission at an actual serialized check and at an actual incremental replay
// step. A SAME_INSTANT result here is fixture evidence, never actual Q13, never original-phase proof and never partial-retry
// eligibility: full phase clearance stays UNAVAILABLE in every positive. Genuine-host, named-client and retained-storage evidence is
// UNRUN.
/* eslint-disable @typescript-eslint/no-explicit-any -- the tests tamper with raw groups, values and clocks */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  PopulationPcRepresentationSchema,
  PopulationWorkforceScopeSchema,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  PC_REPRESENTATION_INCLUDED,
  popPcRepresentationKey,
  popWorkforceScopeKey,
  populationLedgerKey,
  worldPcLocusCustodyKey,
  type CommitGroup,
  type OwnerFact,
} from "@immortalis/contracts";
import type { CampaignState } from "@immortalis/engine";
import { canonicalEqual } from "../../packages/engine/src/hash.ts";
import { isP5Q13OriginalPopulationRule } from "../../packages/engine/src/owners/p5-q13-rule.ts";
import { checkQ13SameInstant } from "../../packages/engine/src/owners/p5-same-instant.ts";
import type {
  SameInstantHeld,
  SameInstantRefusalCode,
  SameInstantResult,
  SameInstantUnavailable,
  SameInstantWithheld,
} from "../../packages/engine/src/owners/p5-same-instant.ts";
import { checkQ13ReceiptLineage } from "../../packages/engine/src/owners/p5-receipt-lineage.ts";
import {
  deriveQ13Representation,
  verifyQ13Currentness,
} from "../../packages/engine/src/population/p5-q13-accounting.ts";
import {
  CUSTODY_KEY,
  DECLARATION,
  FIXTURE_LOCUS_ID,
  FIXTURE_WORLD_ID,
  OTHER_DECLARATION,
  OTHER_LOCUS,
  OTHER_STAFF_ID,
  PC,
  REQUIRED_LEDGER_KEY,
  STAFF_ID,
  addLedger,
  edit,
  plainFact,
  premises,
  unit,
} from "../support/p5-s3-q13-fixture.ts";
import {
  REPRESENTATION_FACT_KEY,
  SCOPE_FACT_KEY,
  oneWriteGroup,
} from "../support/p5-s4-roster-fixture.ts";
import {
  FIRST_ENVELOPE,
  S5_FIRST_IDS,
  S5_SECOND_IDS,
  SECOND_ENVELOPE,
  commitInto,
  handedFor,
  probingAdmission,
  q13FixtureAt,
  q13RepresentationGroup,
  q13ScopeGroup,
  seedBase,
  seededCore,
  stateOf,
  type SeedBase,
} from "../support/p5-s5-lineage-fixture.ts";
import {
  checkAt,
  coldCoreOf,
  coldHistoryOf,
  repin,
  rewriteClock,
  rewriteFact,
  s6Scenario,
  type ColdCounts,
  type S6Options,
  type S6Scenario,
} from "../support/p5-s6-same-instant-fixture.ts";
import { factKind } from "@immortalis/engine";
import { reopenCollection } from "../support/pc-collection.ts";
import { snapshotFacts } from "../support/pc-movement.ts";

const held = (r: SameInstantResult): SameInstantHeld => {
  expect(r.verdict, JSON.stringify(r)).toBe("SAME_INSTANT");
  return r as SameInstantHeld;
};
const withheld = (r: SameInstantResult): SameInstantWithheld => {
  expect(r.verdict, JSON.stringify(r)).toBe("WITHHELD");
  return r as SameInstantWithheld;
};
const unavailable = (r: SameInstantResult): SameInstantUnavailable => {
  expect(r.verdict, JSON.stringify(r)).toBe("UNAVAILABLE");
  return r as SameInstantUnavailable;
};
const codes = (r: SameInstantResult): SameInstantRefusalCode[] =>
  withheld(r).refusals.map((x) => x.code);
const copyOf = <T>(v: T): T => structuredClone(v);

/** the group the real native publisher committed for the scope: its own identities and its own registered rule */
const CPAA_IDS = {
  group_id: "col-group-981",
  intent_id: "col-intent-981",
  cause: "col-cause-981",
  basis: "fixture-basis",
  secrecy: "fixture-visibility",
};
const PROBE_KEY = SCOPE_FACT_KEY.replace("workforce", "elsewhere/workforce");
const PROBE_IDS = {
  ...S5_SECOND_IDS,
  group_id: "p5-s6-probe-group",
  intent_id: "p5-s6-probe-intent",
};

/** a group with its one value edited */
const withValue = (g: CommitGroup, change: (value: any) => void): CommitGroup => {
  const c = copyOf(g);
  change(c.writes[0]!.value);
  return c;
};
/** both values carry their instant: moved by `by` canonical units */
const retimed = (by: number) => (v: any) => {
  v.determined_at = { ...v.determined_at, value: v.determined_at.value + by };
};
const clockReads = (g: CommitGroup) => g.reads.filter((r) => r.key === TEMPORAL_STATE_KEY);
const withoutClock = (g: CommitGroup): CommitGroup => ({
  ...g,
  reads: g.reads.filter((r) => r.key !== TEMPORAL_STATE_KEY),
});

let vacantBase: SeedBase;
let nativeBase: SeedBase;
let nativeDir: string;
let cpaaScope: CommitGroup;
let storeHead: () => unknown;
let headAtStart: unknown;
let closeNative: (() => Promise<unknown>) | undefined;

beforeAll(async () => {
  nativeDir = mkdtempSync(join(tmpdir(), "p5-s6-native-"));
  const f = await q13FixtureAt(nativeDir);
  const store = f.s.campaign.store;
  vacantBase = seedBase(store, store.head(), f.vacant);
  const scopedFacts = await f.withScope();
  nativeBase = seedBase(store, store.head(), scopedFacts);
  cpaaScope = store.committedGroup(CPAA_IDS.intent_id)!;
  storeHead = () => copyOf(store.head());
  headAtStart = storeHead();
  closeNative = () => f.s.campaign.close();
}, 120_000);

afterAll(async () => {
  await closeNative?.();
  if (nativeDir) rmSync(nativeDir, { recursive: true, force: true });
});

/** the check at a cold core's own cut: a core seeded at the scenario's present state (or a stated variant of it) and ADDRESSED history */
function coldCheck(
  sc: S6Scenario,
  how: {
    state?: (s: CampaignState) => CampaignState;
    tamperIntent?: (id: string, record: any) => any;
    counts?: ColdCounts;
  } = {},
  over: Parameters<typeof checkAt>[1] = {},
): SameInstantResult {
  const history = coldHistoryOf(sc.core, how.counts, how.tamperIntent);
  const { core, admission } = coldCoreOf(
    sc.core,
    history,
    how.state ? how.state(sc.core.state) : sc.core.state,
  );
  // any lawful group makes the core check: the check is made against that core's own cut
  const probe = oneWriteGroup(
    core.state,
    "population_workforce_scope",
    PROBE_KEY,
    { n: 1 },
    0,
    [],
    PROBE_IDS,
  );
  expect(core.prepare(probe).ok).toBe(true);
  const h = handedFor(admission, probe, "check");
  return checkAt(sc, { history: h.history, state: h.state, ...over });
}

const stateWith = (change: (facts: Map<string, OwnerFact>) => void) => (s: CampaignState) => {
  const facts = new Map([...s.facts].map(([k, f]) => [k, copyOf(f)]));
  change(facts);
  return { ...s, facts };
};

// ---------------------------------------------------------------------------------------------
// Controls: the fixture is what it says it is.
// ---------------------------------------------------------------------------------------------
describe("[controls] the fixture is the S5 stand-in first write, the S3 derivation and a real clock", () => {
  it("both values carry the clock's own canonical instant, and the groups read and depend on what they should", () => {
    const sc = s6Scenario(vacantBase);
    const clock = TemporalStateSchema.parse(sc.core.state.facts.get(TEMPORAL_STATE_KEY)!.value);
    const firstValue = PopulationWorkforceScopeSchema.parse(sc.first.writes[0]!.value);
    const secondValue = PopulationPcRepresentationSchema.parse(sc.second.writes[0]!.value);
    expect(firstValue.determined_at).toEqual(clock.canonical_time);
    expect(secondValue.determined_at).toEqual(clock.canonical_time);
    expect(clockReads(sc.first)).toEqual([{ key: TEMPORAL_STATE_KEY, version: 1 }]);
    expect(clockReads(sc.second)).toEqual([{ key: TEMPORAL_STATE_KEY, version: 1 }]);
    expect(sc.first.rule).not.toEqual(factKind("population_workforce_scope").rule);
    expect(sc.first.group_id).toBe(S5_FIRST_IDS.group_id);
  });

  it("the clock helpers do what they say: a same-instant re-write is a new version of the same instant, a later one moves it", () => {
    const sc = s6Scenario(vacantBase, {
      between: (ctx) => {
        rewriteClock(ctx, 1, 0);
        rewriteClock(ctx, 2, 5);
      },
    });
    const clock = sc.core.state.facts.get(TEMPORAL_STATE_KEY)!;
    expect(clock.version).toBe(3);
    expect(TemporalStateSchema.parse(clock.value).canonical_time.value).toBe(105);
    // each re-write is a committed journal entry after the first group
    expect(sc.journal).toHaveLength(3);
  });
});

// ---------------------------------------------------------------------------------------------
// Positive: a REALLY committed test-core first group, at the very same canonical instant as the proposed second.
// ---------------------------------------------------------------------------------------------
describe("POSITIVE (noncanonical, test-only): the exact first write the core really committed, at the same canonical instant", () => {
  it("is SAME_INSTANT; states only a conditional relationship and says phase clearance is unavailable", () => {
    const sc = s6Scenario(vacantBase);
    const r = held(checkAt(sc));
    expect(r.conditional_only).toBe(true);
    expect(r.phase_clearance).toBe("UNAVAILABLE");
    expect(r.canonical_instant).toEqual({ unit: "fixture-time-unit", value: 100 });
    expect(r.first_clock_basis).toBe("UNCHANGED_VERSION");
    expect(r.scope_key).toBe(SCOPE_FACT_KEY);
    expect(r.representation_key).toBe(REPRESENTATION_FACT_KEY);
    expect(r.first_group_id).toBe(S5_FIRST_IDS.group_id);
    expect(r.second_group_id).toBe(S5_SECOND_IDS.group_id);
    expect(r.original_revision).toBe(vacantBase.revision + 1);
    // a result states the relationship and nothing an authority would
    expect(Object.keys(r).sort()).toEqual(
      [
        "canonical_instant",
        "conditional_only",
        "first_clock_basis",
        "first_group_id",
        "original_revision",
        "phase_clearance",
        "representation_key",
        "scope_key",
        "second_group_id",
        "verdict",
        "work",
      ].sort(),
    );
  });

  it("does exactly the work it says: ONE scoped census, a fixed number of exact reads, no group lookup, no scan of history", () => {
    const sc = s6Scenario(vacantBase);
    const r = held(checkAt(sc));
    expect(r.work.accounting?.full_scans).toBe(1);
    expect(r.work).toMatchObject({
      fact_reads: 4,
      fact_revision_lookups: 1,
      group_lookups: 0,
      schema_parses: 5,
      canonical_comparisons: 1,
      time_comparisons: 2,
    });
    expect(r.work.lineage).toMatchObject({
      fact_reads: 2,
      fact_revision_lookups: 1,
      group_lookups: 2,
      difference_comparisons: 0,
    });
  });

  it("the second group is exactly what the unchanged S3 derivation yields over the core's real committed first", () => {
    const sc = s6Scenario(vacantBase);
    const derived = deriveQ13Representation(sc.core.state.facts, premises());
    expect(derived.verdict).toBe("DERIVED");
    if (derived.verdict !== "DERIVED") return;
    expect(canonicalEqual(sc.second.writes[0]!.value, derived.representation_candidate)).toBe(true);
    held(checkAt(sc));
  });

  it("never writes or advances anything, and the gate behaves exactly as it would have without it", () => {
    const sc = s6Scenario(vacantBase);
    const state = sc.core.state;
    const head = sc.core.headSha256;
    const facts = [...state.facts.entries()].map(([k, v]) => [k, copyOf(v)]);
    for (let i = 0; i < 3; i++) held(checkAt(sc));
    expect(sc.core.state).toBe(state);
    expect(sc.core.headSha256).toBe(head);
    expect([...sc.core.state.facts.entries()]).toEqual(facts);
    // the same second group commits to the same entry whether or not the check ever ran
    const control = seededCore(vacantBase);
    commitInto(control, q13ScopeGroup(control.state, FIRST_ENVELOPE)!);
    const plain = control.prepare(sc.second);
    expect(plain.ok && plain.value.kind === "apply" ? plain.value.entry : null).toEqual(
      sc.secondEntry,
    );
  });

  it("exact retry: the same inputs give the same verdict, field for field, every time", () => {
    const sc = s6Scenario(vacantBase);
    const a = checkAt(sc);
    expect(checkAt(sc)).toEqual(a);
    expect(canonicalEqual(a, checkAt(sc))).toBe(true);
    // and a second core that committed the identical journal says the same
    expect(checkAt(s6Scenario(vacantBase))).toEqual(a);
  });

  it("the S3 currentness of the stored pair is unaffected: a later consumer sees the same CURRENT it would have seen without this check", () => {
    const sc = s6Scenario(vacantBase);
    held(checkAt(sc));
    commitInto(sc.core, sc.second);
    expect(verifyQ13Currentness(sc.core.state.facts, premises()).verdict).toBe("CURRENT");
  });

  it("reopen-like: a core seeded at the post-first state with ADDRESSED COLD history says the same, with bounded exact lookups and no history scan", () => {
    const sc = s6Scenario(vacantBase);
    const counts: ColdCounts = { byIntent: 0, byGroup: 0, checkedIds: 0 };
    const r = held(coldCheck(sc, { counts }));
    expect(counts.checkedIds).toBe(0);
    expect(counts.byIntent).toBeLessThanOrEqual(12);
    expect(counts.byGroup).toBeLessThanOrEqual(8);
    expect(r.first_clock_basis).toBe("UNCHANGED_VERSION");
    expect(r.original_revision).toBe(vacantBase.revision + 1);
  });
});

// ---------------------------------------------------------------------------------------------
// Native evidence: the existing CPAA scope, with a value that matches, never satisfies the hypothetical Q13 first write.
// ---------------------------------------------------------------------------------------------
describe("NATIVE EVIDENCE never qualifies: the real native group and the Option A completion do not, even with matching values", () => {
  function nativeCheck(expected: unknown, base: SeedBase = nativeBase) {
    const admission = probingAdmission(() => {});
    const core = seededCore(base, admission);
    const group = q13RepresentationGroup(stateOf(nativeBase), SECOND_ENVELOPE, {
      lineage: false,
    })!;
    expect(group).toBeDefined();
    expect(core.prepare(group).ok).toBe(true);
    const h = handedFor(admission, group, "check");
    const result = checkQ13SameInstant({
      history: h.history,
      state: h.state,
      premises: premises(),
      declaration: DECLARATION,
      expected_first: expected,
      second: group,
    });
    return { result, core, group };
  }
  const hypothetical = () => q13ScopeGroup(stateOf(vacantBase), FIRST_ENVELOPE)!;
  const causesOf = (r: SameInstantResult) => withheld(r).refusals.map((x) => x.cause);

  it("[control] everything but the origin is in order: the native scope holds the hypothetical value, the instant is the clock's, and the S3 derivation derives", () => {
    const stored = nativeBase.facts.get(SCOPE_FACT_KEY)!;
    expect(canonicalEqual(stored.value, hypothetical().writes[0]!.value)).toBe(true);
    const clock = TemporalStateSchema.parse(nativeBase.facts.get(TEMPORAL_STATE_KEY)!.value);
    expect(
      PopulationWorkforceScopeSchema.parse(stored.value).determined_at,
      "the native scope was determined at the clock's instant",
    ).toEqual(clock.canonical_time);
    expect(deriveQ13Representation(stateOf(nativeBase).facts, premises()).verdict).toBe("DERIVED");
  });

  it("the REAL native scope, with the hypothetical first group as the expectation, is withheld for its origin alone", () => {
    const { result } = nativeCheck(hypothetical());
    expect(codes(result)).toEqual(["LINEAGE_NOT_LINKED"]);
    expect(causesOf(result)).toEqual(["ORIGINAL_GROUP_NOT_EXPECTED"]);
    // nothing of this check's own was reached
    expect(withheld(result).work).toMatchObject({ accounting: null, fact_reads: 0 });
  });

  it("a caller who presents the native committed group itself as the first write is refused: its rule is the native publisher's origin", () => {
    const { result } = nativeCheck(cpaaScope);
    expect(codes(result)).toEqual(["LINEAGE_NOT_LINKED"]);
    expect(causesOf(result)).toEqual(["EXPECTED_RULE_NATIVE_ORIGIN"]);
  });

  it("every citation the registry gives the scope kind (the native publisher's and the Option A completion's) is refused as an origin", () => {
    const kind = factKind("population_workforce_scope");
    const citations = [
      kind.rule,
      kind.legacyRule?.rule,
      ...(kind.laterLegacyRules ?? []).map((l) => l.rule),
      ...(kind.alternateRules ?? []).map((a) => a.rule),
    ].filter((r) => r !== undefined);
    expect(citations.length).toBeGreaterThanOrEqual(2);
    // P5 Package A: the registry now also gives the scope kind the ORIGINAL Q13 Population rule, the one rule an original first group is
    // judged under (tests/integration/p5-q13-producer.test.ts): exactly ONE citation is that rule, and every other one is still refused
    const nativeCitations = citations.filter((r) => !isP5Q13OriginalPopulationRule(r!));
    expect(citations.length - nativeCitations.length).toBe(1);
    for (const rule of nativeCitations) {
      const g = q13ScopeGroup(stateOf(vacantBase), { ids: FIRST_ENVELOPE.ids, rule: rule! })!;
      const { result } = nativeCheck(g);
      expect(codes(result), JSON.stringify(rule)).toEqual(["LINEAGE_NOT_LINKED"]);
      expect(causesOf(result), JSON.stringify(rule)).toEqual(["EXPECTED_RULE_NATIVE_ORIGIN"]);
    }
  });

  it("exact retry and REOPEN of the real native campaign under its own original policy: the same verdict, and nothing written by the check", async () => {
    const first = nativeCheck(hypothetical()).result;
    expect(nativeCheck(hypothetical()).result).toEqual(first);
    expect(storeHead()).toEqual(headAtStart);
    await closeNative?.();
    closeNative = undefined;
    const reopened = await reopenCollection(nativeDir);
    try {
      const store = reopened.campaign.store;
      expect(copyOf(store.head())).toEqual(headAtStart);
      const reopenedBase = seedBase(store, store.head(), snapshotFacts(reopened) as never);
      const again = nativeCheck(hypothetical(), reopenedBase).result;
      expect(codes(again)).toEqual(["LINEAGE_NOT_LINKED"]);
      expect(causesOf(again)).toEqual(["ORIGINAL_GROUP_NOT_EXPECTED"]);
      expect(copyOf(store.head())).toEqual(headAtStart);
    } finally {
      await reopened.campaign.close();
    }
  }, 60_000);
});

// ---------------------------------------------------------------------------------------------
// One canonical instant: a later instant never passes, and never changes what any ordinary consumer sees.
// ---------------------------------------------------------------------------------------------
describe("A LATER canonical instant cannot pass, though the accounting is current and the lineage is valid", () => {
  const later = (advance = 5): S6Options => ({
    between: (ctx) => void rewriteClock(ctx, 1, advance),
  });

  it("withholds, naming the first group's instant and the clock basis it read; the second, derived now, is not what refuses", () => {
    const sc = s6Scenario(vacantBase, later());
    const r = withheld(checkAt(sc));
    expect(r.refusals.map((x) => [x.code, x.group, x.key ?? null, x.differs])).toEqual([
      ["NOT_AT_CURRENT_INSTANT", "first", SCOPE_FACT_KEY, ["determined_at"]],
      ["NOT_AT_CURRENT_INSTANT", "first", TEMPORAL_STATE_KEY, ["clock_basis"]],
    ]);
    // CONTROLS: nothing else is wrong. The unchanged S5 lineage still links, and the unchanged S3 derivation still derives over this cut
    expect(
      checkQ13ReceiptLineage({
        history: sc.handed.history,
        state: sc.handed.state,
        expected_first: sc.first,
        second: sc.second,
      }).verdict,
    ).toBe("LINKED");
    const derived = deriveQ13Representation(sc.handed.state.facts, premises());
    expect(derived.verdict).toBe("DERIVED");
    if (derived.verdict === "DERIVED")
      expect(canonicalEqual(sc.second.writes[0]!.value, derived.representation_candidate)).toBe(
        true,
      );
  });

  it("any later instant withholds, however small the step; and the result never claims phase clearance or a partial retry", () => {
    for (const advance of [1, 2, 1000]) {
      const r = checkAt(s6Scenario(vacantBase, later(advance)));
      expect(codes(r), String(advance)).toEqual([
        "NOT_AT_CURRENT_INSTANT",
        "NOT_AT_CURRENT_INSTANT",
      ]);
      expect(r).not.toHaveProperty("phase_clearance");
      expect(r).not.toHaveProperty("canonical_instant");
    }
  });

  it("SCOPE-ONLY PARTIAL: a first group committed at an earlier instant, completed at a later one, is not same-instant", () => {
    // the scope alone was written; the clock moved; the PC's determination is now being derived at the new instant
    const sc = s6Scenario(vacantBase, later(1));
    expect(withheld(checkAt(sc)).refusals.every((x) => x.group === "first")).toBe(true);
  });

  it("ordinary consumers are unaffected: the same later cut stays CURRENT for the S3 verification, which still treats the instant as history", () => {
    const sc = s6Scenario(vacantBase, later());
    expect(codes(checkAt(sc))).toContain("NOT_AT_CURRENT_INSTANT");
    commitInto(sc.core, sc.second);
    const current = verifyQ13Currentness(sc.core.state.facts, premises());
    expect(current.verdict).toBe("CURRENT");
    const stored = PopulationWorkforceScopeSchema.parse(
      sc.core.state.facts.get(SCOPE_FACT_KEY)!.value,
    );
    const rep = PopulationPcRepresentationSchema.parse(
      sc.core.state.facts.get(REPRESENTATION_FACT_KEY)!.value,
    );
    // the stored pair really does carry two different instants
    expect(stored.determined_at.value).toBe(100);
    expect(rep.determined_at.value).toBe(105);
  });

  it("a second group whose own instant is not the cut's is refused (and says so twice: it is not what the derivation yields)", () => {
    const sc = s6Scenario(vacantBase);
    const r = checkAt(sc, { second: withValue(sc.second, retimed(-1)) });
    expect(withheld(r).refusals.map((x) => [x.code, x.group, x.differs])).toEqual([
      ["SECOND_VALUE_NOT_DERIVED", "second", ["determined_at"]],
      ["NOT_AT_CURRENT_INSTANT", "second", ["determined_at"]],
    ]);
  });

  it("an instant in another unit is incomparable, never the same instant: a first group stamped in another unit is refused", () => {
    const sc = s6Scenario(vacantBase, {
      editFirst: (g) =>
        withValue(g, (v) => void (v.determined_at = { unit: "another-time-unit", value: 100 })),
    });
    expect(withheld(checkAt(sc)).refusals.map((x) => [x.code, x.group, x.differs])).toEqual([
      ["NOT_AT_CURRENT_INSTANT", "first", ["determined_at"]],
    ]);
  });

  it("a first group stamped earlier than the cut's instant (the clock did not move) is refused for that stamp alone", () => {
    const sc = s6Scenario(vacantBase, { editFirst: (g) => withValue(g, retimed(-1)) });
    const r = withheld(checkAt(sc));
    expect(r.refusals.map((x) => [x.code, x.group, x.differs])).toEqual([
      ["NOT_AT_CURRENT_INSTANT", "first", ["determined_at"]],
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// The original clock: a changed clock VERSION is not a changed instant.
// ---------------------------------------------------------------------------------------------
describe("A changed clock VERSION at the same instant: witnessed where the original write is addressed, UNAVAILABLE where it is not", () => {
  const sameInstant = (rewrites: number): S6Options => ({
    between: (ctx) => {
      for (let i = 1; i <= rewrites; i++) rewriteClock(ctx, i, 0);
    },
  });

  it("passes with an exact original clock witness: the clock was rewritten to the same instant, and the first group's own read is proven", () => {
    const sc = s6Scenario(vacantBase, sameInstant(1));
    expect(sc.core.state.facts.get(TEMPORAL_STATE_KEY)!.version).toBe(2);
    expect(clockReads(sc.first)[0]!.version).toBe(1);
    const r = held(checkAt(sc));
    expect(r.first_clock_basis).toBe("WITNESSED_EARLIER_VERSION");
    expect(r.canonical_instant.value).toBe(100);
    expect(r.work.group_lookups).toBeGreaterThanOrEqual(1);
    expect(r.work.fact_revision_lookups).toBe(1);
    expect(r.work.accounting?.full_scans).toBe(1);
  });

  it("however many same-instant versions have passed, the witness search is bounded by the first group's own dependencies", () => {
    const sc = s6Scenario(vacantBase, sameInstant(5));
    expect(sc.core.state.facts.get(TEMPORAL_STATE_KEY)!.version).toBe(6);
    const r = held(checkAt(sc));
    expect(r.first_clock_basis).toBe("WITNESSED_EARLIER_VERSION");
    expect(r.work.group_lookups).toBeLessThanOrEqual(sc.first.depends_on.length);
    expect(held(checkAt(s6Scenario(vacantBase, sameInstant(1)))).work.group_lookups).toBe(
      r.work.group_lookups,
    );
  });

  it("is UNAVAILABLE, never a positive and never a refusal of the version change, without an exact original clock witness", () => {
    const original = (core: { state: CampaignState }) =>
      core.state.facts.get(TEMPORAL_STATE_KEY)!.provenance.group_id;
    let hiddenGroup = "";
    const sc = s6Scenario(vacantBase, {
      between: (ctx) => {
        hiddenGroup = original(ctx.core);
        rewriteClock(ctx, 1, 0);
        ctx.hidden.add(hiddenGroup);
      },
    });
    expect(sc.first.depends_on).toContain(hiddenGroup);
    const r = unavailable(checkAt(sc));
    expect(r.conditional_only).toBe(true);
    expect(r.phase_clearance).toBe("UNAVAILABLE");
    expect(r.pinned_clock_version).toBe(1);
    expect(r.current_clock_version).toBe(2);
    expect(r.reason).toMatch(/cannot say/);
    expect(r).not.toHaveProperty("canonical_instant");
    expect(r).not.toHaveProperty("first_clock_basis");
    // the control: the identical journal with the witness addressable passes
    held(checkAt(s6Scenario(vacantBase, sameInstant(1))));
  });

  it("is UNAVAILABLE only when it is the sole open question: any other defect withholds", () => {
    let hiddenGroup = "";
    const sc = s6Scenario(vacantBase, {
      between: (ctx) => {
        hiddenGroup = ctx.core.state.facts.get(TEMPORAL_STATE_KEY)!.provenance.group_id;
        rewriteClock(ctx, 1, 0);
        ctx.hidden.add(hiddenGroup);
      },
    });
    unavailable(checkAt(sc));
    const r = checkAt(sc, { second: withValue(sc.second, retimed(-1)) });
    expect(codes(r)).toEqual(["SECOND_VALUE_NOT_DERIVED", "NOT_AT_CURRENT_INSTANT"]);
  });

  it("the witness is the group that wrote EXACTLY the pinned version: an older clock write among the dependencies stands in for nothing", () => {
    const olderWriter = vacantBase.facts.get(TEMPORAL_STATE_KEY)!.provenance.group_id;
    // the clock moved to 105 BEFORE the first group, which pinned that version (2); it then also depends on the older writer (100), listed first
    const sc = s6Scenario(vacantBase, {
      beforeFirst: (ctx) => void rewriteClock(ctx, 1, 5),
      editFirst: (g) => ({ ...g, depends_on: [olderWriter, ...g.depends_on] }),
      between: (ctx) => void rewriteClock(ctx, 2, 0),
    });
    expect(clockReads(sc.first)).toEqual([{ key: TEMPORAL_STATE_KEY, version: 2 }]);
    expect(sc.first.depends_on[0]).toBe(olderWriter);
    expect(sc.core.state.facts.get(TEMPORAL_STATE_KEY)!.version).toBe(3);
    const r = held(checkAt(sc));
    expect(r.first_clock_basis).toBe("WITNESSED_EARLIER_VERSION");
    expect(r.canonical_instant.value).toBe(105);
    // both clock writers were asked about, in order: the older one was skipped, not believed
    expect(r.work.group_lookups).toBe(2);
  });

  it("a witness that names another instant than the first group's stamp is refused for the basis", () => {
    // the first group stamps itself with the instant the clock is ABOUT to hold, though the clock it read held the earlier one
    const sc = s6Scenario(vacantBase, {
      editFirst: (g) => withValue(g, retimed(5)),
      between: (ctx) => void rewriteClock(ctx, 1, 5),
    });
    const r = withheld(checkAt(sc));
    expect(r.refusals.map((x) => [x.code, x.group, x.key ?? null, x.differs ?? null])).toEqual([
      ["FIRST_CLOCK_BASIS_MISMATCH", "first", SCOPE_FACT_KEY, null],
      ["NOT_AT_CURRENT_INSTANT", "first", TEMPORAL_STATE_KEY, ["clock_basis"]],
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// Refusals: the history (missing, fabricated, stale, detached, cross-core, tampered).
// ---------------------------------------------------------------------------------------------
describe("REFUSES history that is missing, fabricated, stale, detached, from another core, or tampered: the unchanged S5 lineage names why", () => {
  const notLinked = (r: SameInstantResult, cause: string, label = cause) => {
    const w = withheld(r);
    expect(
      w.refusals.map((x) => x.code),
      label,
    ).toEqual(["LINEAGE_NOT_LINKED"]);
    expect(
      w.refusals.map((x) => x.cause),
      label,
    ).toEqual([cause]);
    // nothing of this check's own was reached
    expect(w.work, label).toMatchObject({
      accounting: null,
      fact_reads: 0,
      fact_revision_lookups: 0,
    });
  };

  it("missing history", () => {
    const sc = s6Scenario(vacantBase);
    for (const history of [undefined, null, "history", 7, () => undefined])
      notLinked(checkAt(sc, { history }), "HISTORY_ABSENT");
  });

  it("FABRICATED history: nothing but the core can mint the evidence, whatever its shape", () => {
    const sc = s6Scenario(vacantBase);
    const real = sc.handed.history as object;
    for (const history of [
      {},
      { revisionOf: () => 1 },
      { factRevision: () => 1, committedGroup: () => ({ group: sc.first }) },
      Object.create(real),
      { ...real },
      new Proxy(real, {}),
      [],
    ])
      notLinked(checkAt(sc, { history }), "HISTORY_NOT_FOR_THIS_CUT");
    held(checkAt(sc));
  });

  it("STALE history: the view from before the core advanced proves nothing afterwards", () => {
    const sc = s6Scenario(vacantBase);
    held(checkAt(sc));
    commitInto(sc.core, sc.second);
    notLinked(checkAt(sc, { state: sc.core.state }), "HISTORY_NOT_FOR_THIS_CUT");
  });

  it("DETACHED view: a copy of the very cut, equal in content but not the core's own state, proves nothing", () => {
    const sc = s6Scenario(vacantBase);
    const s = sc.handed.state;
    for (const state of [
      { ...s },
      { campaign_id: s.campaign_id, revision: s.revision, facts: new Map(s.facts) },
      { ...s, revision: s.revision - 1 },
    ])
      notLinked(checkAt(sc, { state }), "HISTORY_NOT_FOR_THIS_CUT");
  });

  it("CROSS-CORE: the evidence of one core never proves a cut of another, even of an identical journal", () => {
    const a = s6Scenario(vacantBase);
    const b = s6Scenario(vacantBase);
    held(checkAt(a));
    held(checkAt(b));
    expect(a.core.headSha256).toBe(b.core.headSha256);
    notLinked(checkAt(a, { history: b.handed.history }), "HISTORY_NOT_FOR_THIS_CUT");
    notLinked(checkAt(b, { history: a.handed.history }), "HISTORY_NOT_FOR_THIS_CUT");
    notLinked(checkAt(a, { state: b.handed.state }), "HISTORY_NOT_FOR_THIS_CUT");
  });

  it("TAMPERED addressed evidence at a cold check: the original record missing, or its receipt altered", () => {
    const FIRST = S5_FIRST_IDS.intent_id;
    const cases: [string, (record: any) => any][] = [
      ["missing original record", () => null],
      [
        "foreign campaign receipt",
        (r) => ({ ...r, receipt: { ...r.receipt, campaign_id: "foreign" } }),
      ],
      [
        "mismatched digest",
        (r) => ({ ...r, receipt: { ...r.receipt, group_sha256: "0".repeat(64) } }),
      ],
      [
        "a revision the cut has not reached",
        (r) => ({ ...r, receipt: { ...r.receipt, revision: r.receipt.revision + 5 } }),
      ],
    ];
    const sc = s6Scenario(vacantBase);
    // the control: the genuine cold evidence, untampered, passes
    held(coldCheck(sc));
    for (const [name, change] of cases)
      notLinked(
        coldCheck(sc, { tamperIntent: (id, r) => (id === FIRST && r ? change(r) : r) }),
        "HISTORY_NOT_FOR_THIS_CUT",
        name,
      );
  });

  it("the stored scope is not the hypothetical first write: its group, its rule, its authority, its reads, its dependencies or its value is another", () => {
    const sc = s6Scenario(vacantBase);
    const w = sc.first.writes[0]!;
    for (const change of [
      { group_id: "p5-s6-other-group" },
      { intent_id: "p5-s6-other-intent" },
      { cause: "p5-s6-other-cause" },
      { rule: factKind("population_pc_representation").rule },
      { authority: { role: "role.other", permission: "permission.other" } },
      { reads: [] },
      { depends_on: [] },
      { writes: [{ ...w, value: { ...(w.value as object), tampered: true } }] },
    ]) {
      const r = withheld(checkAt(sc, { expected_first: { ...sc.first, ...change } }));
      expect(
        r.refusals.map((x) => x.cause),
        JSON.stringify(Object.keys(change)),
      ).toEqual(["ORIGINAL_GROUP_NOT_EXPECTED"]);
    }
  });

  it("the second group does not descend from the first: no dependency, no read of the scope, another rule", () => {
    const sc = s6Scenario(vacantBase);
    const cause = (second: unknown) =>
      withheld(checkAt(sc, { second })).refusals.map((x) => x.cause);
    expect(cause({ ...sc.second, depends_on: [] })).toEqual(["SECOND_DEPENDENCY_MISSING"]);
    expect(
      cause({ ...sc.second, reads: sc.second.reads.filter((r) => r.key !== SCOPE_FACT_KEY) }),
    ).toEqual(["SECOND_READ_MISSING"]);
    expect(cause({ ...sc.second, rule: factKind("population_pc_representation").rule })).toEqual([
      "SECOND_RULE_LINEAGE",
    ]);
  });

  it("an OCCUPIED second slot: once the second is committed, the same pair no longer links at that cut", () => {
    const sc = s6Scenario(vacantBase);
    commitInto(sc.core, sc.second);
    // a real check at the later cut: any valid group the core will take hands the admission the core's own history for that cut
    const r = coldCheck(sc);
    expect(withheld(r).refusals.map((x) => x.cause)).toEqual([
      "SECOND_ALREADY_COMMITTED",
      "SECOND_NOT_FIRST_WRITE",
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// Refusals: the two values and their bounds.
// ---------------------------------------------------------------------------------------------
describe("REFUSES values that do not parse, or are not bound to one locality, one PC and the declared statement", () => {
  const cleanSecond = () => s6Scenario(vacantBase).second;

  it("INPUT_INVALID: a cut that is not a campaign state, or premises with no locality, PC or declared statement", () => {
    const sc = s6Scenario(vacantBase);
    for (const state of [
      undefined,
      null,
      {},
      { campaign_id: "x" },
      { campaign_id: "x", revision: -1, facts: new Map() },
      { campaign_id: "x", revision: 0, facts: {} },
      "state",
    ])
      expect(codes(checkAt(sc, { state })), JSON.stringify(state)).toEqual(["INPUT_INVALID"]);
    for (const over of [
      { premises: undefined },
      { premises: null },
      { premises: { ...premises(), locality: undefined } },
      { premises: { ...premises(), locality: { world_id: 1, locus_id: "x" } } },
      { premises: { ...premises(), pc_id: 7 } },
      { declaration: undefined },
      { declaration: {} },
      { declaration: { statement: 4 } },
    ])
      expect(codes(checkAt(sc, over)), JSON.stringify(over)).toEqual(["INPUT_INVALID"]);
  });

  it("FIRST_VALUE_MALFORMED: a stored first value that is not a workforce scope under the unchanged schema", () => {
    const clean = cleanSecond();
    const sc = s6Scenario(vacantBase, {
      editFirst: (g) => withValue(g, (v) => void delete v.scope),
      deriveSecond: () => clean,
    });
    expect(withheld(checkAt(sc)).refusals.map((x) => [x.code, x.group])).toEqual([
      ["FIRST_VALUE_MALFORMED", "first"],
    ]);
  });

  it("SECOND_VALUE_MALFORMED: a proposed second value that is not a PC representation under the unchanged schema", () => {
    const sc = s6Scenario(vacantBase);
    for (const change of [(v: any) => void delete v.status, (v: any) => void (v.extra = 1)])
      expect(
        withheld(checkAt(sc, { second: withValue(sc.second, change) })).refusals.map((x) => [
          x.code,
          x.group,
        ]),
      ).toEqual([["SECOND_VALUE_MALFORMED", "second"]]);
  });

  it("FIRST_LOCALITY_MISMATCH: the stored scope concerns another locality than the bound one", () => {
    const clean = cleanSecond();
    const sc = s6Scenario(vacantBase, {
      editFirst: (g) =>
        withValue(
          g,
          (v) => void (v.locality = { world_id: FIXTURE_WORLD_ID, locus_id: OTHER_LOCUS }),
        ),
      deriveSecond: () => clean,
    });
    expect(withheld(checkAt(sc)).refusals.map((x) => [x.code, x.group])).toEqual([
      ["FIRST_LOCALITY_MISMATCH", "first"],
    ]);
  });

  it("FIRST_LOCALITY_MISMATCH: a scope at ANOTHER locality's slot, though its value names the bound one, is not the bound locality's scope", () => {
    const clean = cleanSecond();
    const elsewhere = popWorkforceScopeKey(FIXTURE_WORLD_ID, OTHER_LOCUS);
    expect(elsewhere).not.toBe(SCOPE_FACT_KEY);
    const sc = s6Scenario(vacantBase, {
      editFirst: (g) => ({ ...g, writes: [{ ...g.writes[0]!, key: elsewhere }] }),
      // the second reads the scope where it is: a group the unchanged lineage links
      deriveSecond: () => ({
        ...clean,
        reads: clean.reads.map((r) => (r.key === SCOPE_FACT_KEY ? { ...r, key: elsewhere } : r)),
      }),
    });
    expect(
      checkQ13ReceiptLineage({
        history: sc.handed.history,
        state: sc.handed.state,
        expected_first: sc.first,
        second: sc.second,
      }).verdict,
    ).toBe("LINKED");
    expect(withheld(checkAt(sc)).refusals.map((x) => [x.code, x.group, x.key])).toEqual([
      ["FIRST_LOCALITY_MISMATCH", "first", elsewhere],
    ]);
  });

  it("the premises name another locality: both values are at the wrong one", () => {
    const sc = s6Scenario(vacantBase);
    const r = checkAt(sc, {
      premises: premises({ locality: { world_id: FIXTURE_WORLD_ID, locus_id: OTHER_LOCUS } }),
    });
    expect(codes(r)).toEqual(["FIRST_LOCALITY_MISMATCH", "SECOND_LOCALITY_MISMATCH"]);
  });

  it("SECOND_LOCALITY_MISMATCH: the proposed determination concerns another locality than the bound one", () => {
    const sc = s6Scenario(vacantBase);
    const moved = withValue(
      sc.second,
      (v) => void (v.locality = { world_id: FIXTURE_WORLD_ID, locus_id: OTHER_LOCUS }),
    );
    expect(withheld(checkAt(sc, { second: moved })).refusals.map((x) => [x.code, x.group])).toEqual(
      [["SECOND_LOCALITY_MISMATCH", "second"]],
    );
  });

  it("SECOND_PC_MISMATCH: the premises name another PC than the proposed determination concerns", () => {
    const sc = s6Scenario(vacantBase);
    expect(codes(checkAt(sc, { premises: premises({ pc_id: "actor-another-pc" }) }))).toEqual([
      "SECOND_PC_MISMATCH",
    ]);
  });

  it("SECOND_PC_MISMATCH: a determination of the bound PC written at ANOTHER PC's slot, or another PC's determination at the bound slot", () => {
    const sc = s6Scenario(vacantBase);
    const elsewhere = popPcRepresentationKey("actor-s6-another-pc");
    const atWrongSlot = s6Scenario(vacantBase, {
      editSecond: (g) => ({ ...g, writes: [{ ...g.writes[0]!, key: elsewhere }] }),
    });
    // the value is the very one the unchanged derivation yields: only its slot is wrong
    expect(withheld(checkAt(atWrongSlot)).refusals.map((x) => [x.code, x.group, x.key])).toEqual([
      ["SECOND_PC_MISMATCH", "second", elsewhere],
    ]);
    const otherPc = withValue(sc.second, (v) => void (v.pc_id = "actor-s6-another-pc"));
    expect(
      withheld(checkAt(sc, { second: otherPc })).refusals.map((x) => [x.code, x.group, x.key]),
    ).toEqual([["SECOND_PC_MISMATCH", "second", REPRESENTATION_FACT_KEY]]);
  });

  it("DECLARATION_MISMATCH: the stored scope does not carry the expected declared statement", () => {
    const sc = s6Scenario(vacantBase);
    expect(codes(checkAt(sc, { declaration: OTHER_DECLARATION }))).toEqual([
      "DECLARATION_MISMATCH",
    ]);
    expect(codes(checkAt(sc, { declaration: { statement: "" } }))).toEqual([
      "DECLARATION_MISMATCH",
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// Refusals: what the unchanged S3 derivation yields over THIS cut.
// ---------------------------------------------------------------------------------------------
describe("REFUSES what the unchanged S3 derivation does not yield over this very cut", () => {
  const notDerived = (r: SameInstantResult) =>
    withheld(r).refusals.map((x) => [x.code, x.cause ?? null]);

  /** the second group the S3 kernel derived at the base, re-pinned to the core's present versions (so the core takes it) */
  const repinnedClean = (base: SeedBase) => {
    const clean = s6Scenario(base).second;
    return (core: { state: CampaignState }) => repin(clean, core.state);
  };

  it("NO_CANONICAL_CLOCK: no clock at the cut, or one that does not parse under the unchanged temporal schema", () => {
    const sc = s6Scenario(vacantBase);
    const without = coldCheck(sc, { state: stateWith((f) => void f.delete(TEMPORAL_STATE_KEY)) });
    expect(withheld(without).refusals.map((x) => [x.code, x.key])).toEqual([
      ["NO_CANONICAL_CLOCK", TEMPORAL_STATE_KEY],
    ]);
    const malformed = coldCheck(sc, {
      state: stateWith((f) => {
        (f.get(TEMPORAL_STATE_KEY)!.value as any) = { canonical_time: "soon" };
      }),
    });
    expect(codes(malformed)).toEqual(["NO_CANONICAL_CLOCK"]);
  });

  it("a STALE ledger: the ledger was rewritten after the first group, so the stored scope is no longer current against it", () => {
    const sc = s6Scenario(vacantBase, {
      between: (ctx) =>
        void rewriteFact(ctx, "population_ledger", REQUIRED_LEDGER_KEY, 1, () => {}),
      deriveSecond: repinnedClean(vacantBase),
    });
    expect(notDerived(checkAt(sc))).toEqual([["ACCOUNTING_NOT_DERIVED", "SCOPE_NOT_CURRENT"]]);
  });

  it("an EXTRA ledger: a further ledger bearing on the locality, so the first group's accounting is not the whole workforce", () => {
    const real = vacantBase.facts.get(REQUIRED_LEDGER_KEY)!;
    const extra = addLedger(vacantBase.facts, "ledger-s6-extra", [
      unit("unit-x1", "place-elsewhere"),
    ]).get(populationLedgerKey("ledger-s6-extra"))!;
    expect(real.version).toBe(1);
    const sc = s6Scenario(vacantBase, {
      between: (ctx) =>
        void rewriteFact(
          ctx,
          "population_ledger",
          populationLedgerKey("ledger-s6-extra"),
          2,
          () => {},
          extra.value,
        ),
      deriveSecond: repinnedClean(vacantBase),
    });
    const r = withheld(checkAt(sc));
    expect(r.refusals.every((x) => x.code === "ACCOUNTING_NOT_DERIVED")).toBe(true);
    expect(r.refusals.map((x) => x.cause)).toContain("EXTRA_APPLICABLE_LEDGER");
  });

  it("CHANGED BOUNDS: premises whose bounded units are not the ledger's", () => {
    const sc = s6Scenario(vacantBase);
    const r = checkAt(sc, { premises: premises({ bounded_unit_ids: [STAFF_ID, OTHER_STAFF_ID] }) });
    expect(notDerived(r).map(([c]) => c)).toEqual([
      "ACCOUNTING_NOT_DERIVED",
      "ACCOUNTING_NOT_DERIVED",
    ]);
    expect(withheld(r).refusals.map((x) => x.cause)).toEqual([
      "LEDGER_COUNT_MISMATCH",
      "LEDGER_UNIT_IDS_MISMATCH",
    ]);
  });

  it("a MOVED PC: the PC's custody was rewritten to another locus after the first group", () => {
    const destination = {
      fact_key: `world/${FIXTURE_WORLD_ID}/locus/locus-fixture-dest`,
      entity_id: "locus-fixture-dest",
    };
    const sc = s6Scenario(vacantBase, {
      between: (ctx) =>
        void rewriteFact(ctx, "world_pc_locus_custody", CUSTODY_KEY, 1, (v) => {
          v.stationary_locus = { world: v.stationary_locus.world, locus: destination };
        }),
      deriveSecond: repinnedClean(vacantBase),
    });
    const r = withheld(checkAt(sc));
    expect(r.refusals.every((x) => x.code === "ACCOUNTING_NOT_DERIVED")).toBe(true);
    expect(r.refusals.map((x) => x.cause)).toContain("PC_LOCUS_MISMATCH");
  });

  it("an ALTERED first accounting (a ledger pin the ledgers do not carry) is not current: the unchanged S3 stored-scope currentness refuses it", () => {
    const clean = s6Scenario(vacantBase).second;
    const sc = s6Scenario(vacantBase, {
      editFirst: (g) => withValue(g, (v) => void (v.representations[0].version += 1)),
      deriveSecond: () => clean,
    });
    expect(notDerived(checkAt(sc))).toEqual([["ACCOUNTING_NOT_DERIVED", "SCOPE_NOT_CURRENT"]]);
  });

  it("SECOND_VALUE_NOT_DERIVED: a proposed second value that is not what the derivation yields, naming each part that differs", () => {
    const sc = s6Scenario(vacantBase);
    const cases: [(v: any) => void, string[]][] = [
      [(v) => void (v.ledgers[0].version += 1), ["ledgers"]],
      [(v) => void (v.status = PC_REPRESENTATION_INCLUDED), ["status"]],
      [(v) => void (v.scope = { ...v.scope, version: 2 }), ["scope"]],
    ];
    for (const [change, parts] of cases) {
      const r = checkAt(sc, { second: withValue(sc.second, change) });
      const refusals = withheld(r).refusals.filter((x) => x.code === "SECOND_VALUE_NOT_DERIVED");
      expect(refusals, JSON.stringify(parts)).toHaveLength(1);
      expect(refusals[0]!.differs).toEqual(parts);
    }
  });
});

// ---------------------------------------------------------------------------------------------
// Refusals: the exact clock evidence and the reads and dependencies of each group.
// ---------------------------------------------------------------------------------------------
describe("REFUSES clock evidence and read pins that are not exact", () => {
  const clockGroupOf = (sc: S6Scenario) =>
    sc.core.state.facts.get(TEMPORAL_STATE_KEY)!.provenance.group_id;
  const where = (r: SameInstantResult) =>
    withheld(r).refusals.map((x) => [x.code, x.group ?? null, x.key ?? null]);

  it("CLOCK_NOT_ADDRESSED: the core's evidence does not prove the cut's clock against its original committed group", () => {
    const sc = s6Scenario(vacantBase);
    const clockIntent = sc.core.state.facts.get(TEMPORAL_STATE_KEY)!.provenance.intent_id;
    const r = coldCheck(sc, {
      tamperIntent: (id, record) => (id === clockIntent ? null : record),
    });
    expect(where(r)).toEqual([["CLOCK_NOT_ADDRESSED", null, TEMPORAL_STATE_KEY]]);
    // the control: the genuine cold evidence addresses the clock
    held(coldCheck(sc));
  });

  it("CLOCK_READ_INVALID (second): no clock read, two clock reads, or a read of another version", () => {
    const sc = s6Scenario(vacantBase);
    const read = clockReads(sc.second)[0]!;
    for (const reads of [
      sc.second.reads.filter((r) => r.key !== TEMPORAL_STATE_KEY),
      [...sc.second.reads, read],
      sc.second.reads.map((r) => (r.key === TEMPORAL_STATE_KEY ? { ...r, version: 2 } : r)),
      sc.second.reads.map((r) => (r.key === TEMPORAL_STATE_KEY ? { ...r, version: 0 } : r)),
    ])
      expect(where(checkAt(sc, { second: { ...sc.second, reads } }))).toEqual([
        ["CLOCK_READ_INVALID", "second", TEMPORAL_STATE_KEY],
      ]);
  });

  it("CLOCK_DEPENDENCY_MISSING (second): it does not depend on the group that wrote the clock it read", () => {
    const sc = s6Scenario(vacantBase);
    const depends_on = sc.second.depends_on.filter((id) => id !== clockGroupOf(sc));
    expect(depends_on).not.toEqual(sc.second.depends_on);
    expect(where(checkAt(sc, { second: { ...sc.second, depends_on } }))).toEqual([
      ["CLOCK_DEPENDENCY_MISSING", "second", TEMPORAL_STATE_KEY],
    ]);
  });

  it("CLOCK_READ_INVALID (first): the committed first group reads no clock, or reads it twice", () => {
    for (const editFirst of [
      (g: CommitGroup) => withoutClock(g),
      (g: CommitGroup) => ({ ...g, reads: [...g.reads, ...clockReads(g)] }),
    ]) {
      const sc = s6Scenario(vacantBase, { editFirst });
      expect(where(checkAt(sc))).toEqual([["CLOCK_READ_INVALID", "first", TEMPORAL_STATE_KEY]]);
    }
  });

  it("CLOCK_DEPENDENCY_MISSING (first): the committed first group does not depend on the group that wrote the clock it read", () => {
    const sc = s6Scenario(vacantBase, {
      editFirst: (g, core) => ({
        ...g,
        depends_on: g.depends_on.filter(
          (id) => id !== core.state.facts.get(TEMPORAL_STATE_KEY)!.provenance.group_id,
        ),
      }),
    });
    expect(where(checkAt(sc))).toEqual([["CLOCK_DEPENDENCY_MISSING", "first", TEMPORAL_STATE_KEY]]);
  });

  it("READ_MISSING: a group that does not read the ledger its accounting rests on", () => {
    const sc = s6Scenario(vacantBase, {
      editFirst: (g) => ({ ...g, reads: g.reads.filter((r) => r.key !== REQUIRED_LEDGER_KEY) }),
    });
    expect(where(checkAt(sc))).toEqual([["READ_MISSING", "first", REQUIRED_LEDGER_KEY]]);
    const second = {
      ...sc.second,
      reads: sc.second.reads.filter((r) => r.key !== REQUIRED_LEDGER_KEY),
    };
    expect(where(checkAt(sc, { second }))).toContainEqual([
      "READ_MISSING",
      "second",
      REQUIRED_LEDGER_KEY,
    ]);
  });

  it("READ_STALE: a group that reads the ledger at another version, or twice", () => {
    const sc = s6Scenario(vacantBase);
    const pin = sc.second.reads.find((r) => r.key === REQUIRED_LEDGER_KEY)!;
    for (const reads of [
      sc.second.reads.map((r) => (r.key === REQUIRED_LEDGER_KEY ? { ...r, version: 2 } : r)),
      [...sc.second.reads, pin],
    ])
      expect(where(checkAt(sc, { second: { ...sc.second, reads } }))).toEqual([
        ["READ_STALE", "second", REQUIRED_LEDGER_KEY],
      ]);
  });

  it("DEPENDENCY_MISSING: a group that does not depend on the group that wrote the ledger it read", () => {
    const sc = s6Scenario(vacantBase);
    const writer = sc.core.state.facts.get(REQUIRED_LEDGER_KEY)!.provenance.group_id;
    const first = s6Scenario(vacantBase, {
      editFirst: (g) => ({ ...g, depends_on: g.depends_on.filter((id) => id !== writer) }),
    });
    expect(where(checkAt(first))).toEqual([["DEPENDENCY_MISSING", "first", REQUIRED_LEDGER_KEY]]);
    expect(
      where(
        checkAt(sc, {
          second: { ...sc.second, depends_on: sc.second.depends_on.filter((id) => id !== writer) },
        }),
      ),
    ).toEqual([["DEPENDENCY_MISSING", "second", REQUIRED_LEDGER_KEY]]);
  });

  it("READ_STALE (any other read): a group's own read pin of another fact is no longer the version the cut holds", () => {
    const other = worldPcLocusCustodyKey("actor-s6-another-pc");
    // the first group read a fact (absent, version 0) that another group has since written
    const sc = s6Scenario(vacantBase, {
      editFirst: (g) => ({ ...g, reads: [...g.reads, { key: other, version: 0 }] }),
      between: (ctx) =>
        void rewriteFact(ctx, "world_pc_locus_custody", other, 1, () => {}, { n: 1 }),
    });
    expect(where(checkAt(sc))).toEqual([["READ_STALE", "first", other]]);
    // and the second group, proposed with a pin the cut does not hold
    const clean = s6Scenario(vacantBase);
    expect(
      where(
        checkAt(clean, {
          second: { ...clean.second, reads: [...clean.second.reads, { key: other, version: 3 }] },
        }),
      ),
    ).toEqual([["READ_STALE", "second", other]]);
  });

  it("a group that reads its OWN slot (absent when it was written) is not stale for that: only another fact's pin is judged", () => {
    const sc = s6Scenario(vacantBase, {
      editFirst: (g) => ({ ...g, reads: [...g.reads, { key: SCOPE_FACT_KEY, version: 0 }] }),
    });
    expect(sc.first.reads).toContainEqual({ key: SCOPE_FACT_KEY, version: 0 });
    expect(sc.core.state.facts.get(SCOPE_FACT_KEY)!.version).toBe(1);
    held(checkAt(sc));
  });

  it("names every defect a group has, not only the first", () => {
    const sc = s6Scenario(vacantBase);
    const r = checkAt(sc, {
      second: {
        ...sc.second,
        reads: sc.second.reads.filter((x) => x.key === SCOPE_FACT_KEY),
        depends_on: [sc.first.group_id],
      },
    });
    expect(where(r)).toEqual([
      ["CLOCK_READ_INVALID", "second", TEMPORAL_STATE_KEY],
      ["READ_MISSING", "second", REQUIRED_LEDGER_KEY],
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// The actual incremental replay prestate: judged where the group was committed, not at today's final state.
// ---------------------------------------------------------------------------------------------
describe("REPLAY: the same check at the ACTUAL incremental prestate each journal step is judged against", () => {
  function replayOf(sc: S6Scenario, entries: readonly any[]) {
    const results: { revision: number; vacant: boolean; result: SameInstantResult }[] = [];
    const admission = probingAdmission((h) => {
      if (h.via === "verifyHistorical" && h.group.group_id === S5_SECOND_IDS.group_id)
        results.push({
          revision: h.state.revision,
          vacant: h.state.facts.get(REPRESENTATION_FACT_KEY) === undefined,
          result: checkQ13SameInstant({
            history: h.history,
            state: h.state,
            premises: premises(),
            declaration: DECLARATION,
            expected_first: sc.first,
            second: h.group,
          }),
        });
    });
    const core = seededCore(sc.base, admission);
    for (const entry of entries) {
      const r = core.replay(entry);
      expect(r.ok, JSON.stringify(r)).toBe(true);
    }
    return { core, results };
  }

  it("is SAME_INSTANT at the prestate of the second group's own replay step (the first replayed, the second not yet), with the unchanged replay hooks", () => {
    const sc = s6Scenario(vacantBase);
    const { results, core } = replayOf(sc, [...sc.journal, sc.secondEntry]);
    expect(results).toHaveLength(1);
    const step = results[0]!;
    expect(step.revision).toBe(vacantBase.revision + 1);
    expect(step.vacant).toBe(true);
    held(step.result);
    // the replay itself reached the same final state the live core did
    expect(core.headSha256).toBe(sc.secondEntry.entry_sha256);
    // the live check at the same cut said the same
    expect(step.result).toEqual(checkAt(sc));
  });

  it("is SAME_INSTANT at the replay prestate across a same-instant clock version change (witnessed), and withheld across a later one", () => {
    const same = s6Scenario(vacantBase, { between: (ctx) => void rewriteClock(ctx, 1, 0) });
    const sameReplay = replayOf(same, [...same.journal, same.secondEntry]);
    expect(held(sameReplay.results[0]!.result).first_clock_basis).toBe("WITNESSED_EARLIER_VERSION");
    const moved = s6Scenario(vacantBase, { between: (ctx) => void rewriteClock(ctx, 1, 5) });
    const movedReplay = replayOf(moved, [...moved.journal, moved.secondEntry]);
    expect(codes(movedReplay.results[0]!.result)).toEqual([
      "NOT_AT_CURRENT_INSTANT",
      "NOT_AT_CURRENT_INSTANT",
    ]);
  });

  it("is NOT today's final state: after both are replayed, the same pair no longer passes (its slot is occupied, its identity committed)", () => {
    const sc = s6Scenario(vacantBase);
    const { core } = replayOf(sc, [...sc.journal, sc.secondEntry]);
    const finalCheck = coldCheck({ ...sc, core });
    expect(codes(finalCheck)).toEqual(["LINEAGE_NOT_LINKED", "LINEAGE_NOT_LINKED"]);
    expect(withheld(finalCheck).refusals.map((x) => x.cause)).toEqual([
      "SECOND_ALREADY_COMMITTED",
      "SECOND_NOT_FIRST_WRITE",
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// Work: bounded, deterministic, never growing with unrelated history.
// ---------------------------------------------------------------------------------------------
describe("WORK: one scoped census, and nothing of this check's own grows with unrelated facts", () => {
  const padded = (n: number): SeedBase => ({
    ...vacantBase,
    facts: edit(vacantBase.facts, (c) => {
      for (let i = 0; i < n; i++) {
        const key = `unrelated-owner/s6-${String(i).padStart(4, "0")}`;
        c.set(key, plainFact(key, "unrelated-owner"));
      }
    }),
  });

  it("this check's own counters and the S5 predicate's are identical with 0 and with 400 unrelated facts; only the S3 census enumerates more", () => {
    const small = held(checkAt(s6Scenario(vacantBase)));
    const large = held(checkAt(s6Scenario(padded(400))));
    const own = (w: typeof small.work) => ({ ...w, accounting: null });
    expect(own(large.work)).toEqual(own(small.work));
    expect(large.work.accounting?.full_scans).toBe(1);
    expect(small.work.accounting?.full_scans).toBe(1);
    expect(large.work.accounting!.facts_enumerated).toBe(
      small.work.accounting!.facts_enumerated + 400,
    );
    // the census reads the same points whatever else the world holds
    expect(large.work.accounting!.population_candidates).toBe(
      small.work.accounting!.population_candidates,
    );
  });

  it("every refusal that reaches the S3 derivation still counts exactly one census", () => {
    const sc = s6Scenario(vacantBase);
    for (const r of [
      checkAt(sc, { declaration: OTHER_DECLARATION }),
      checkAt(sc, { second: withValue(sc.second, retimed(-1)) }),
      checkAt(s6Scenario(vacantBase, { between: (ctx) => void rewriteClock(ctx, 1, 5) })),
    ])
      expect(r.work.accounting === null || r.work.accounting.full_scans === 1).toBe(true);
    // and a refusal that stops earlier made no census at all
    expect(withheld(checkAt(sc, { history: undefined })).work.accounting).toBeNull();
  });
});

// keep a few imports honest for the strict compiler
void FIXTURE_LOCUS_ID;
void PC;
