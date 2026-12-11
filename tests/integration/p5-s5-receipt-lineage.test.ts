// P5 S5 (behaviour half) — the dormant, nonwriting, CONDITIONAL Q13 receipt-lineage predicate, MECHANISM ONLY (T1).
//
// Every verdict here is the predicate's statement about ONE addressed relationship at ONE exact cut: that the stored scope's original
// committed group (and receipt) is a HYPOTHETICAL expected first-write group, and that a proposed second group reads and depends on it.
// There is NO actual Q13 producer, NO adopted profile, NO sealed roster, NO original opening and NO real Q13 receipt in this repository.
// The "Q13 first write" below is committed into a TEST core that exists only inside a test, under a labelled NONCANONICAL stand-in rule
// and stand-in identities; the real evidence is the commit core's own opaque history, handed to a test admission at an actual serialized
// check and at an actual incremental replay step. A LINKED result here is fixture evidence, never actual Q13. Genuine-host, named-client
// and retained-storage evidence is UNRUN.
/* eslint-disable @typescript-eslint/no-explicit-any -- the tests tamper with raw groups, receipts and history doubles */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  BUILD_SPEC_IDENTITY,
  popPcRepresentationKey,
  type CommitGroup,
  type OwnerFact,
} from "@immortalis/contracts";
import {
  CANONICAL_OWNER_REGISTRY,
  CampaignCore,
  factKind,
  type AdmissionHistory,
  type CampaignState,
} from "@immortalis/engine";
import { canonicalEqual } from "../../packages/engine/src/hash.ts";
import { isP5Q13OriginalPopulationRule } from "../../packages/engine/src/owners/p5-q13-rule.ts";
import {
  checkQ13ReceiptLineage,
  type LineageLinked,
  type LineageRefusalCode,
  type LineageResult,
  type LineageWithheld,
} from "../../packages/engine/src/owners/p5-receipt-lineage.ts";
import { deriveQ13Scope } from "../../packages/engine/src/population/p5-q13-accounting.ts";
import { DECLARATION, plainFact, premises } from "../support/p5-s3-q13-fixture.ts";
import {
  REPRESENTATION_FACT_KEY,
  SCOPE_FACT_KEY,
  oneWriteGroup,
} from "../support/p5-s4-roster-fixture.ts";
import {
  FIRST_ENVELOPE,
  S5_FIRST_IDS,
  S5_NONCANONICAL_RULE,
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
  type Handed,
  type SeedBase,
} from "../support/p5-s5-lineage-fixture.ts";
import { reopenCollection } from "../support/pc-collection.ts";
import { snapshotFacts } from "../support/pc-movement.ts";

const linked = (r: LineageResult): LineageLinked => {
  expect(r.verdict, JSON.stringify(r)).toBe("LINKED");
  return r as LineageLinked;
};
const withheld = (r: LineageResult): LineageWithheld => {
  expect(r.verdict, JSON.stringify(r)).toBe("WITHHELD");
  return r as LineageWithheld;
};
const codes = (r: LineageResult): LineageRefusalCode[] => withheld(r).refusals.map((x) => x.code);
const copyOf = <T>(v: T): T => structuredClone(v);
const OTHER_RULE = { ...S5_NONCANONICAL_RULE, clause: "synthetic-another-clause" };
const OTHER_AUTHORITY = { role: "role.other", permission: "permission.other" };

/** the group the real native publisher committed for the scope: its own identities and its own registered rule */
const CPAA_IDS = {
  group_id: "col-group-981",
  intent_id: "col-intent-981",
  cause: "col-cause-981",
  basis: "fixture-basis",
  secrecy: "fixture-visibility",
};

interface Scenario {
  /** the test core that really committed the first group; it has NOT accepted the second */
  readonly core: CampaignCore;
  readonly first: CommitGroup;
  readonly second: CommitGroup;
  /** what the core handed the admission when it checked the second group: the real opaque history and the exact cut */
  readonly handed: Handed;
  readonly entries: { first: any; second: any };
  readonly base: SeedBase;
}

/**
 * A TEST core seeded at the base commits the noncanonical first group (a real group, a real receipt minted by the existing core), then
 * is asked to PREPARE the second: its admission is handed the core's own history at the serialized check. Nothing accepts the second.
 */
function scenario(base: SeedBase, firstEnvelope = FIRST_ENVELOPE): Scenario {
  const admission = probingAdmission(() => {});
  const core = seededCore(base, admission);
  const first = q13ScopeGroup(core.state, firstEnvelope);
  if (!first) throw new Error("the S3 kernel derived no first group at the base");
  const e1 = commitInto(core, first);
  const second = q13RepresentationGroup(core.state, SECOND_ENVELOPE, { lineage: false });
  if (!second) throw new Error("the S3 kernel derived no second group over the committed first");
  const prepared = core.prepare(second);
  if (!prepared.ok || prepared.value.kind !== "apply")
    throw new Error(`test core would not take the second group: ${JSON.stringify(prepared)}`);
  return {
    core,
    first,
    second,
    handed: handedFor(admission, second, "check"),
    entries: { first: e1, second: prepared.value.entry },
    base,
  };
}

/** run the predicate at the scenario's own serialized cut, overriding any input */
const run = (
  sc: Scenario,
  over: Partial<{
    history: unknown;
    state: unknown;
    expected_first: unknown;
    second: unknown;
  }> = {},
): LineageResult =>
  checkQ13ReceiptLineage({
    history: sc.handed.history,
    state: sc.handed.state,
    expected_first: sc.first,
    second: sc.second,
    ...over,
  } as never);

interface ColdCounts {
  byIntent: number;
  byGroup: number;
  checkedIds: number;
}

/** addressed COLD history over a core's own journal: exact-address lookups only, counted, and never an enumeration */
function coldHistoryOf(
  a: CampaignCore,
  counts?: ColdCounts,
  tamperIntent: (intentId: string, record: any) => any = (_id, r) => r,
) {
  const record = (id: string) => {
    const group = a.lookupGroup(id);
    const receipt = a.lookupReceipt(id);
    return group && receipt ? { group, receipt } : null;
  };
  return {
    byIntent(id: string) {
      if (counts) counts.byIntent += 1;
      return tamperIntent(id, record(id));
    },
    byGroup(id: string) {
      if (counts) counts.byGroup += 1;
      const group = a.lookupGroupById(id);
      return group && record(group.intent_id);
    },
    ruleChecked: () => false,
    checkedIds(): never {
      if (counts) counts.checkedIds += 1;
      throw new Error("unexpected history enumeration");
    },
  };
}

/** a core seeded at another core's present state with ADDRESSED COLD history (a reopen-like view); `prepare(group)` makes it check */
function coldCoreOf(
  a: CampaignCore,
  history: ReturnType<typeof coldHistoryOf>,
  state: CampaignState = a.state,
) {
  const admission = probingAdmission(() => {});
  const core = new CampaignCore({
    owners: CANONICAL_OWNER_REGISTRY,
    campaignId: state.campaign_id,
    specLockSha256: BUILD_SPEC_IDENTITY.spec_lock_sha256,
    headSha256: a.headSha256,
    state,
    history,
    admission,
  });
  return { core, admission };
}

let vacantBase: SeedBase;
let nativeBase: SeedBase;
let nativeDir: string;
let cpaaScope: CommitGroup;
let storeHead: () => unknown;
let headAtStart: unknown;
let closeNative: (() => Promise<unknown>) | undefined;

beforeAll(async () => {
  nativeDir = mkdtempSync(join(tmpdir(), "p5-s5-native-"));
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

// ---------------------------------------------------------------------------------------------
// Controls: the fixture is what it says it is.
// ---------------------------------------------------------------------------------------------
describe("[controls] the fixture compares against the REAL native scope, so only identity and origin can differ", () => {
  it("the noncanonical first group carries exactly the value the REAL committed native scope carries", () => {
    const hypothetical = q13ScopeGroup(stateOf(vacantBase), FIRST_ENVELOPE)!;
    expect(hypothetical).toBeDefined();
    // the helper reproduces the real native group byte for byte when given the native identities and rule
    const twin = q13ScopeGroup(stateOf(vacantBase), {
      ids: CPAA_IDS,
      rule: factKind("population_workforce_scope").rule,
    })!;
    expect(canonicalEqual(twin, cpaaScope)).toBe(true);
    // so the values match; and that value is the one the unchanged S3 kernel derives, not a made-up string
    expect(canonicalEqual(hypothetical.writes[0], cpaaScope.writes[0])).toBe(true);
    expect(deriveQ13Scope(stateOf(vacantBase).facts, premises(), DECLARATION).verdict).toBe(
      "DERIVED",
    );
    // and what differs is only identity and origin
    for (const f of ["group_id", "intent_id", "cause", "rule"] as const)
      expect(canonicalEqual(hypothetical[f], cpaaScope[f]), f).toBe(false);
    for (const f of ["campaign_id", "owner", "facet", "authority", "reads", "depends_on"] as const)
      expect(canonicalEqual(hypothetical[f], cpaaScope[f]), f).toBe(true);
  });

  it("the stand-in rule is not the native publisher's rule (a Q13 source rule is a distinct one)", () => {
    expect(canonicalEqual(S5_NONCANONICAL_RULE, factKind("population_workforce_scope").rule)).toBe(
      false,
    );
    expect(S5_FIRST_IDS.group_id).not.toBe(S5_SECOND_IDS.group_id);
  });
});

// ---------------------------------------------------------------------------------------------
// Positive: a REALLY committed test-core first group and its real receipt, linked to a second group at an actual serialized check.
// ---------------------------------------------------------------------------------------------
describe("POSITIVE (noncanonical, test-only): the exact first write the core really committed, linked at an actual serialized check", () => {
  it("links; states only a conditional addressed relationship, with no authority-shaped field", () => {
    const sc = scenario(vacantBase);
    expect(sc.handed.via).toBe("check");
    const r = linked(run(sc));
    expect(r.conditional_only).toBe(true);
    expect(r.scope_key).toBe(SCOPE_FACT_KEY);
    expect(r.first_group_id).toBe(S5_FIRST_IDS.group_id);
    expect(r.second_group_id).toBe(S5_SECOND_IDS.group_id);
    // the revision is the one the core's own receipt carries
    expect(r.original_revision).toBe(sc.entries.first.receipt.revision);
    expect(r.original_revision).toBe(vacantBase.revision + 1);
    // the first group is REALLY committed: the core holds its group and its receipt, minted by the existing core
    expect(sc.core.lookupGroupById(S5_FIRST_IDS.group_id)).toEqual(sc.first);
    expect(sc.core.lookupReceipt(S5_FIRST_IDS.intent_id)).toEqual(sc.entries.first.receipt);
    // a result states the relationship and nothing an authority would
    expect(Object.keys(r).sort()).toEqual(
      [
        "conditional_only",
        "first_group_id",
        "original_revision",
        "scope_key",
        "second_group_id",
        "verdict",
        "work",
      ].sort(),
    );
    // exactly what the call did: one fact proof, two addressed group lookups, two exact reads of the state, no scan
    expect(r.work).toMatchObject({
      fact_reads: 2,
      fact_revision_lookups: 1,
      group_lookups: 2,
      schema_parses: 2,
      kind_resolutions: 2,
      difference_comparisons: 0,
    });
  });

  it("the second group is what a derivation over the core's REAL committed first group yields (no as-if provenance rewrite)", () => {
    const sc = scenario(vacantBase);
    const stored = sc.core.state.facts.get(SCOPE_FACT_KEY)!;
    expect(stored.version).toBe(1);
    expect(stored.provenance).toEqual({
      group_id: S5_FIRST_IDS.group_id,
      intent_id: S5_FIRST_IDS.intent_id,
      cause: S5_FIRST_IDS.cause,
      rule: S5_NONCANONICAL_RULE,
    });
    expect(sc.second.reads).toContainEqual({ key: SCOPE_FACT_KEY, version: 1 });
    expect(sc.second.depends_on).toContain(S5_FIRST_IDS.group_id);
    expect(sc.second.writes.map((w) => w.key)).toEqual([REPRESENTATION_FACT_KEY]);
  });

  it("never writes or advances anything, and the gate behaves exactly as it would have without it", () => {
    const sc = scenario(vacantBase);
    const state = sc.core.state;
    const head = sc.core.headSha256;
    const facts = [...state.facts.entries()].map(([k, v]) => [k, copyOf(v)]);
    for (let i = 0; i < 3; i++) linked(run(sc));
    expect(sc.core.state).toBe(state);
    expect(sc.core.headSha256).toBe(head);
    expect([...sc.core.state.facts.entries()]).toEqual(facts);
    // the same second group commits to the same entry whether or not the predicate ever ran
    const control = seededCore(vacantBase);
    commitInto(control, q13ScopeGroup(control.state, FIRST_ENVELOPE)!);
    const plain = control.prepare(sc.second);
    expect(plain.ok && plain.value.kind === "apply" ? plain.value.entry : null).toEqual(
      sc.entries.second,
    );
  });

  it("exact retry: the same inputs give the same verdict, field for field, every time", () => {
    const sc = scenario(vacantBase);
    const a = run(sc);
    expect(run(sc)).toEqual(a);
    expect(canonicalEqual(a, run(sc))).toBe(true);
  });

  it("reopen-like: a core seeded at the post-first state with ADDRESSED COLD history links the same way, with bounded exact lookups and no history scan", () => {
    const sc = scenario(vacantBase);
    const counts: ColdCounts = { byIntent: 0, byGroup: 0, checkedIds: 0 };
    const { core, admission } = coldCoreOf(sc.core, coldHistoryOf(sc.core, counts));
    expect(core.prepare(sc.second).ok).toBe(true);
    const h = handedFor(admission, sc.second, "check");
    const before = { ...counts };
    const r = linked(run(sc, { history: h.history, state: h.state }));
    // the predicate asked the cold evidence only by exact address: a small constant, and never an enumeration
    expect(counts.checkedIds).toBe(0);
    expect(counts.byIntent - before.byIntent).toBeLessThanOrEqual(6);
    expect(counts.byGroup - before.byGroup).toBeLessThanOrEqual(3);
    expect(r.original_revision).toBe(sc.entries.first.receipt.revision);
    // and the cold core's evidence is the original core's own group and receipt
    expect(core.lookupGroupById(S5_FIRST_IDS.group_id)).toEqual(sc.first);
  });
});

// ---------------------------------------------------------------------------------------------
// Native evidence: the existing CPAA scope, with a value that matches, does NOT satisfy the hypothetical Q13 lineage.
// ---------------------------------------------------------------------------------------------
describe("NATIVE EVIDENCE is not Q13 lineage: the real native scope and receipt never satisfy it, even when the values match", () => {
  /** a test core at the REAL native campaign's committed state, handed its real history at the serialized check of the second group */
  function nativeCheck(
    expected: unknown,
    base: SeedBase = nativeBase,
    /** the base the second group is derived over: a core takes only a group whose dependencies it can resolve */
    deriveOver: SeedBase = base,
  ) {
    const admission = probingAdmission(() => {});
    const core = seededCore(base, admission);
    const group = q13RepresentationGroup(stateOf(deriveOver), SECOND_ENVELOPE, {
      lineage: false,
    })!;
    expect(group).toBeDefined();
    const prepared = core.prepare(group);
    expect(prepared.ok, JSON.stringify(prepared)).toBe(true);
    const h = handedFor(admission, group, "check");
    const result = checkQ13ReceiptLineage({
      history: h.history,
      state: h.state,
      expected_first: expected,
      second: group,
    });
    return { result, core, group };
  }
  const hypothetical = () => q13ScopeGroup(stateOf(vacantBase), FIRST_ENVELOPE)!;

  it("the REAL native scope is stored at version 1 and the core's real history proves it, yet it is not the hypothetical first write", () => {
    const { result, core } = nativeCheck(hypothetical());
    const stored = core.state.facts.get(SCOPE_FACT_KEY)!;
    // the value the native publisher stored IS the hypothetical group's value
    expect(stored.version).toBe(1);
    expect(canonicalEqual(stored.value, hypothetical().writes[0]!.value)).toBe(true);
    // the real evidence was found and proven, then compared with the expected group, and the answer is no
    expect(codes(result)).toEqual(["ORIGINAL_GROUP_NOT_EXPECTED"]);
    const w = withheld(result);
    // only origin and identity differ; the value, the reads, the dependencies, the authority and the write members are equal
    expect(w.refusals[0]!.differs).toEqual(["group_id", "intent_id", "cause", "rule"]);
    expect(stored.provenance.group_id).toBe(cpaaScope.group_id);
    expect(w.work.fact_revision_lookups).toBe(1);
    expect(w.work.group_lookups).toBe(1);
  });

  it("a caller who presents the native committed group itself as the hypothetical first write is refused: its rule is the native publisher's origin", () => {
    expect(codes(nativeCheck(cpaaScope).result)).toEqual(["EXPECTED_RULE_NATIVE_ORIGIN"]);
  });

  it("every citation the registry gives the scope kind (the native publisher's and the Option A completion's) is refused as an origin for the first write", () => {
    const kind = factKind("population_workforce_scope");
    const citations = [
      kind.rule,
      kind.legacyRule?.rule,
      ...(kind.laterLegacyRules ?? []).map((l) => l.rule),
      ...(kind.alternateRules ?? []).map((a) => a.rule),
    ].filter((r) => r !== undefined);
    // the native publisher's rule and at least one more: the Option A completion's citation
    expect(citations.length).toBeGreaterThanOrEqual(2);
    // P5 Package A: the registry now also gives the scope kind the ORIGINAL Q13 Population rule. It is the one rule an original first group
    // is judged under, so it is by design not a native origin (tests/integration/p5-q13-producer.test.ts judges it); exactly ONE citation
    // is that rule, and every other citation is still refused as an origin
    const nativeCitations = citations.filter((r) => !isP5Q13OriginalPopulationRule(r!));
    expect(citations.length - nativeCitations.length).toBe(1);
    for (const rule of nativeCitations) {
      const g = q13ScopeGroup(stateOf(vacantBase), { ids: FIRST_ENVELOPE.ids, rule: rule! })!;
      expect(codes(nativeCheck(g).result), JSON.stringify(rule)).toEqual([
        "EXPECTED_RULE_NATIVE_ORIGIN",
      ]);
    }
  });

  it("the second group does not stand in: its dependency is the native group, never the hypothetical first", () => {
    const { result, group } = nativeCheck(hypothetical());
    expect(group.depends_on).toContain(cpaaScope.group_id);
    expect(group.depends_on).not.toContain(S5_FIRST_IDS.group_id);
    // the origin refusal comes first: nothing about the second group is consulted once the evidence is not the first write
    expect(withheld(result).refusals).toHaveLength(1);
  });

  it("COPIED PROVENANCE: a scope fact that merely claims the first group's identities, at a cut the core never committed it in, proves nothing", () => {
    const facts = new Map(nativeBase.facts);
    const real = facts.get(SCOPE_FACT_KEY)!;
    facts.set(SCOPE_FACT_KEY, {
      ...copyOf(real),
      provenance: {
        group_id: S5_FIRST_IDS.group_id,
        intent_id: S5_FIRST_IDS.intent_id,
        cause: S5_FIRST_IDS.cause,
        rule: S5_NONCANONICAL_RULE,
      },
    } as OwnerFact);
    expect(codes(nativeCheck(hypothetical(), { ...nativeBase, facts }, nativeBase).result)).toEqual(
      ["HISTORY_NOT_FOR_THIS_CUT"],
    );
  });

  it("exact retry and REOPEN of the real native campaign under its own original policy: the same verdict, and nothing written or advanced by the predicate", async () => {
    const first = nativeCheck(hypothetical()).result;
    expect(nativeCheck(hypothetical()).result).toEqual(first);
    // the real campaign was not written by any of it
    expect(storeHead()).toEqual(headAtStart);

    await closeNative?.();
    closeNative = undefined;
    const reopened = await reopenCollection(nativeDir);
    try {
      const store = reopened.campaign.store;
      expect(copyOf(store.head())).toEqual(headAtStart);
      const reopenedBase = seedBase(store, store.head(), snapshotFacts(reopened) as never);
      const again = nativeCheck(hypothetical(), reopenedBase).result;
      expect(codes(again)).toEqual(["ORIGINAL_GROUP_NOT_EXPECTED"]);
      expect(withheld(again).refusals[0]!.differs).toEqual(withheld(first).refusals[0]!.differs);
      expect(copyOf(store.head())).toEqual(headAtStart);
    } finally {
      await reopened.campaign.close();
    }
  }, 60_000);
});

// ---------------------------------------------------------------------------------------------
// Refusals: the history (missing, fabricated, stale, detached, cross-core, cross-campaign, tampered, future).
// ---------------------------------------------------------------------------------------------
describe("REFUSES history that is missing, fabricated, stale, detached, from another core or campaign, or tampered", () => {
  it("missing history", () => {
    const sc = scenario(vacantBase);
    for (const history of [undefined, null, "history", 7, () => undefined])
      expect(codes(run(sc, { history })), String(history)).toEqual(["HISTORY_ABSENT"]);
  });

  it("FABRICATED history: nothing but the core can mint the evidence, whatever its shape", () => {
    const sc = scenario(vacantBase);
    const real = sc.handed.history as AdmissionHistory;
    const forgeries: unknown[] = [
      {},
      { revisionOf: () => 1 },
      { factRevision: () => 1, committedGroup: () => ({ group: sc.first }) },
      Object.create(real as object),
      { ...(real as object) },
      new Proxy(real as object, {}),
      [],
    ];
    for (const history of forgeries)
      expect(codes(run(sc, { history })), String(history)).toEqual(["HISTORY_NOT_FOR_THIS_CUT"]);
    // while the genuine object, at the cut it was handed, links
    linked(run(sc));
  });

  it("STALE history: the view from before the core advanced proves nothing afterwards", () => {
    const sc = scenario(vacantBase);
    const staleHistory = sc.handed.history;
    const staleState = sc.handed.state;
    linked(run(sc));
    commitInto(sc.core, sc.second); // the core advances: the earlier view is no longer this cut
    expect(codes(run(sc, { history: staleHistory, state: staleState }))).toEqual([
      "HISTORY_NOT_FOR_THIS_CUT",
    ]);
    expect(codes(run(sc, { history: staleHistory, state: sc.core.state }))).toEqual([
      "HISTORY_NOT_FOR_THIS_CUT",
    ]);
  });

  it("DETACHED view: a copy of the very cut, equal in content but not the core's own state, proves nothing", () => {
    const sc = scenario(vacantBase);
    const s = sc.handed.state;
    for (const state of [
      { ...s },
      { campaign_id: s.campaign_id, revision: s.revision, facts: new Map(s.facts) },
    ])
      expect(codes(run(sc, { state })), "detached copy").toEqual(["HISTORY_NOT_FOR_THIS_CUT"]);
    // an earlier cut presented as this one
    expect(codes(run(sc, { state: { ...s, revision: s.revision - 1 } }))).toEqual([
      "HISTORY_NOT_FOR_THIS_CUT",
    ]);
  });

  it("CROSS-CORE: the evidence of one core never proves a cut of another, even of an identical journal", () => {
    const a = scenario(vacantBase);
    const b = scenario(vacantBase);
    // two cores that committed the identical journal: each one's own evidence links
    linked(run(a));
    linked(run(b));
    expect(a.core.headSha256).toBe(b.core.headSha256);
    expect(a.core.state.revision).toBe(b.core.state.revision);
    expect(codes(run(a, { history: b.handed.history }))).toEqual(["HISTORY_NOT_FOR_THIS_CUT"]);
    expect(codes(run(b, { history: a.handed.history }))).toEqual(["HISTORY_NOT_FOR_THIS_CUT"]);
    expect(codes(run(a, { state: b.handed.state }))).toEqual(["HISTORY_NOT_FOR_THIS_CUT"]);
  });

  it("CROSS-CAMPAIGN: the evidence of a core of another campaign proves no cut of this one", () => {
    const a = scenario(vacantBase);
    const b = scenario({ ...vacantBase, campaign_id: "p5-s5-other-campaign" });
    linked(
      checkQ13ReceiptLineage({
        history: b.handed.history,
        state: b.handed.state,
        expected_first: b.first,
        second: b.second,
      }),
    );
    // its history against this campaign's cut
    expect(codes(run(a, { history: b.handed.history }))).toEqual(["HISTORY_NOT_FOR_THIS_CUT"]);
    // this campaign's groups against that campaign's cut
    expect(codes(run(a, { history: b.handed.history, state: b.handed.state }))).toEqual([
      "CAMPAIGN_MISMATCH",
      "CAMPAIGN_MISMATCH",
    ]);
  });

  describe("TAMPERED addressed evidence at an actual cold check (the pattern of the lapse admission test)", () => {
    const FIRST = S5_FIRST_IDS.intent_id;
    const GROUP_PROOF_ONLY = new Set(["mismatched receipt RULE", "mismatched receipt AUTHORITY"]);
    const cases: [string, (record: any) => any][] = [
      ["missing original record", () => null],
      ["unknown revision", (r) => ({ ...r, receipt: { ...r.receipt, revision: 0 } })],
      [
        "FUTURE receipt (a revision the cut has not reached)",
        (r) => ({ ...r, receipt: { ...r.receipt, revision: r.receipt.revision + 5 } }),
      ],
      [
        "foreign campaign receipt",
        (r) => ({ ...r, receipt: { ...r.receipt, campaign_id: "foreign" } }),
      ],
      [
        "mismatched DIGEST",
        (r) => ({ ...r, receipt: { ...r.receipt, group_sha256: "0".repeat(64) } }),
      ],
      [
        "mismatched receipt GROUP",
        (r) => ({ ...r, receipt: { ...r.receipt, group_id: "another-group" } }),
      ],
      [
        "mismatched receipt INTENT",
        (r) => ({ ...r, receipt: { ...r.receipt, intent_id: "another-intent" } }),
      ],
      [
        "mismatched receipt RULE",
        (r) => ({
          ...r,
          receipt: {
            ...r.receipt,
            basis: { ...r.receipt.basis, rule: factKind("population_workforce_scope").rule },
          },
        }),
      ],
      [
        "mismatched receipt AUTHORITY",
        (r) => ({
          ...r,
          receipt: { ...r.receipt, basis: { ...r.receipt.basis, authority: OTHER_AUTHORITY } },
        }),
      ],
      [
        "stale VERSION (the committed write is not the version-0 write the fact came from)",
        (r) => ({
          ...r,
          group: {
            ...r.group,
            writes: r.group.writes.map((w: any) => ({ ...w, expected_version: 1 })),
          },
        }),
      ],
      [
        "mismatched KEY",
        (r) => ({
          ...r,
          group: {
            ...r.group,
            writes: r.group.writes.map((w: any) => ({ ...w, key: `${w.key}x` })),
          },
        }),
      ],
      ["mismatched CAUSE", (r) => ({ ...r, group: { ...r.group, cause: "another-cause" } })],
    ];
    for (const [name, change] of cases)
      it(name, () => {
        const sc = scenario(vacantBase);
        const { core, admission } = coldCoreOf(
          sc.core,
          coldHistoryOf(sc.core, undefined, (id, r) => (id === FIRST && r ? change(r) : r)),
        );
        // addressing by group identity still resolves, so the core takes the second group and hands the admission what it proves
        expect(core.prepare(sc.second).ok, name).toBe(true);
        const h = handedFor(admission, sc.second, "check");
        // the core's fact proof reads the receipt's group, intent, campaign, revision and digest; only its GROUP proof reads the receipt's
        // basis (rule and authority), so those two are met one step later, at the group address
        expect(codes(run(sc, { history: h.history, state: h.state })), name).toEqual([
          GROUP_PROOF_ONLY.has(name) ? "ORIGINAL_GROUP_NOT_ADDRESSED" : "HISTORY_NOT_FOR_THIS_CUT",
        ]);
      });

    it("the genuine cold evidence, untampered, links (the control for every case above)", () => {
      const sc = scenario(vacantBase);
      const { core, admission } = coldCoreOf(sc.core, coldHistoryOf(sc.core));
      expect(core.prepare(sc.second).ok).toBe(true);
      const h = handedFor(admission, sc.second, "check");
      linked(run(sc, { history: h.history, state: h.state }));
    });

    it("the original group is not addressable by group identity (the fact is proven, the group is not): refused, naming the key", () => {
      const sc = scenario(vacantBase);
      const real = coldHistoryOf(sc.core);
      const history = {
        ...real,
        byGroup: (id: string) => (id === S5_FIRST_IDS.group_id ? null : real.byGroup(id)),
      };
      const { core, admission } = coldCoreOf(sc.core, history);
      // the dependency on the first group cannot even be resolved by the core: it refuses before any admission is consulted
      const prepared = core.prepare(sc.second);
      expect(prepared.ok).toBe(false);
      expect(admission.handed.filter((h) => h.group.group_id === sc.second.group_id)).toEqual([]);
      // so the predicate meets this only where a check does run: judge it against that core's own cut, using a group the core will take
      const probe = oneWriteGroup(
        core.state,
        "population_workforce_scope",
        SCOPE_FACT_KEY.replace("workforce", "elsewhere/workforce"),
        { n: 1 },
        0,
        [],
        { ...S5_SECOND_IDS, group_id: "p5-s5-probe-group", intent_id: "p5-s5-probe-intent" },
      );
      expect(core.prepare(probe).ok).toBe(true);
      const h = handedFor(admission, probe, "check");
      expect(codes(run(sc, { history: h.history, state: h.state }))).toEqual([
        "ORIGINAL_GROUP_NOT_ADDRESSED",
      ]);
    });

    it("the two proofs disagree on the revision (an evidence provider that answers differently the second time): refused, naming the revision", () => {
      const sc = scenario(vacantBase);
      let skew = false;
      let calls = 0;
      const real = coldHistoryOf(sc.core);
      const history = {
        ...real,
        byIntent(id: string) {
          const r = real.byIntent(id);
          // after the test arms it, the first answer for the original is true (the fact proof) and the second carries another revision
          if (skew && r && id === S5_FIRST_IDS.intent_id && ++calls > 1)
            return { ...r, receipt: { ...r.receipt, revision: r.receipt.revision - 1 } };
          return r;
        },
      };
      const { core, admission } = coldCoreOf(sc.core, history);
      expect(core.prepare(sc.second).ok).toBe(true);
      const h = handedFor(admission, sc.second, "check");
      skew = true;
      const r = run(sc, { history: h.history, state: h.state });
      expect(codes(r)).toEqual(["RECEIPT_MISMATCH"]);
      expect(withheld(r).refusals[0]!.differs).toEqual(["revision"]);
    });
  });
});

// ---------------------------------------------------------------------------------------------
// Refusals: the hypothetical first group and the stored scope.
// ---------------------------------------------------------------------------------------------
describe("REFUSES a hypothetical first group that is malformed, not one exact first write of the scope kind, or not the committed one", () => {
  it("malformed or incomplete groups, and a campaign that is not the cut's", () => {
    const sc = scenario(vacantBase);
    expect(codes(run(sc, { expected_first: { ...sc.first, operation: "x" } }))).toEqual([
      "EXPECTED_MALFORMED",
    ]);
    expect(codes(run(sc, { expected_first: { ...sc.first, writes: [] } }))).toEqual([
      "EXPECTED_MALFORMED",
    ]);
    expect(codes(run(sc, { expected_first: undefined }))).toEqual(["EXPECTED_MALFORMED"]);
    expect(codes(run(sc, { second: { ...sc.second, receipt: "x" } }))).toEqual([
      "SECOND_MALFORMED",
    ]);
    expect(codes(run(sc, { expected_first: null, second: 4 }))).toEqual([
      "EXPECTED_MALFORMED",
      "SECOND_MALFORMED",
    ]);
    expect(
      codes(run(sc, { expected_first: { ...sc.first, campaign_id: "another-campaign" } })),
    ).toEqual(["CAMPAIGN_MISMATCH"]);
    expect(codes(run(sc, { second: { ...sc.second, campaign_id: "another-campaign" } }))).toEqual([
      "CAMPAIGN_MISMATCH",
    ]);
  });

  it("not exactly ONE write: a duplicate or an extra member", () => {
    const sc = scenario(vacantBase);
    const w = sc.first.writes[0]!;
    const extra = { ...w, key: SCOPE_FACT_KEY.replace("workforce", "other-workforce") };
    expect(codes(run(sc, { expected_first: { ...sc.first, writes: [w, copyOf(w)] } }))).toEqual([
      "EXPECTED_NOT_ONE_WRITE",
    ]);
    expect(codes(run(sc, { expected_first: { ...sc.first, writes: [w, extra] } }))).toEqual([
      "EXPECTED_NOT_ONE_WRITE",
    ]);
  });

  it("not an exact key of the registered scope kind, in that kind's own owner and facet: wildcard, unregistered, another kind, wrong owner or facet", () => {
    const sc = scenario(vacantBase);
    const w = sc.first.writes[0]!;
    const withWrite = (over: Record<string, unknown>, group: Record<string, unknown> = {}) => ({
      ...sc.first,
      ...group,
      writes: [{ ...w, ...over }],
    });
    const keyNoLocus = SCOPE_FACT_KEY.replace("workforce", "elsewhere/workforce");
    for (const expected of [
      withWrite({ key: "population-scope/*/*/workforce" }),
      withWrite({ key: "population-scope/{world}/{locus}/workforce" }),
      withWrite({ key: "not-registered/anything" }),
      withWrite({ key: REPRESENTATION_FACT_KEY }),
      withWrite({ key: keyNoLocus }),
      withWrite({ owner: "world" }, { owner: "world" }),
      withWrite({ facet: "another-facet" }, { facet: "another-facet" }),
      withWrite({ owner: "world" }),
      withWrite({ facet: "another-facet" }),
    ])
      expect(
        codes(run(sc, { expected_first: expected })),
        JSON.stringify(expected.writes[0]),
      ).toEqual(["EXPECTED_KEY_INVALID"]);
  });

  it("not a version-0 first write", () => {
    const sc = scenario(vacantBase);
    const w = sc.first.writes[0]!;
    for (const version of [1, 2, 9])
      expect(
        codes(
          run(sc, {
            expected_first: { ...sc.first, writes: [{ ...w, expected_version: version }] },
          }),
        ),
      ).toEqual(["EXPECTED_NOT_FIRST_WRITE"]);
  });

  it("every part of the committed group is judged: group, intent, cause, rule, authority, reads, dependencies and every write member", () => {
    const sc = scenario(vacantBase);
    const w = sc.first.writes[0]!;
    const mutants: [string, Record<string, unknown>, string][] = [
      ["group_id", { group_id: "p5-s5-other-group" }, "group_id"],
      ["intent_id", { intent_id: "p5-s5-other-intent" }, "intent_id"],
      ["cause", { cause: "p5-s5-other-cause" }, "cause"],
      ["rule", { rule: OTHER_RULE }, "rule"],
      ["authority", { authority: OTHER_AUTHORITY }, "authority"],
      ["reads", { reads: [] }, "reads"],
      ["depends_on", { depends_on: [] }, "depends_on"],
      [
        "write value",
        { writes: [{ ...w, value: { ...(w.value as object), tampered: true } }] },
        "writes[0].value",
      ],
      ["write basis", { writes: [{ ...w, basis: "another-basis" }] }, "writes[0].basis"],
      ["write secrecy", { writes: [{ ...w, secrecy: "another-secrecy" }] }, "writes[0].secrecy"],
      ["write unit", { writes: [{ ...w, unit: "u" }] }, "writes[0].unit"],
    ];
    for (const [name, change, part] of mutants) {
      const r = run(sc, { expected_first: { ...sc.first, ...change } });
      expect(codes(r), name).toEqual(["ORIGINAL_GROUP_NOT_EXPECTED"]);
      expect(withheld(r).refusals[0]!.differs, name).toContain(part);
    }
  });
});

describe("REFUSES a cut whose stored scope is missing, not the kind's own, or not at version 1", () => {
  const view = (sc: Scenario, facts: Map<string, OwnerFact>) => ({
    campaign_id: sc.core.state.campaign_id,
    revision: sc.core.state.revision,
    facts,
  });

  it("no scope is stored at the cut", () => {
    const sc = scenario(vacantBase);
    expect(codes(run(sc, { state: view(sc, new Map()), history: undefined }))).toEqual([
      "SCOPE_MISSING",
    ]);
  });

  it("a stored fact of another owner or facet, and a scope at version 2 (state-level: nothing is asked of any history)", () => {
    const sc = scenario(vacantBase);
    const stored = sc.core.state.facts.get(SCOPE_FACT_KEY)!;
    const of = (fact: unknown) => new Map([[SCOPE_FACT_KEY, fact as OwnerFact]]);
    expect(
      codes(
        run(sc, {
          state: view(sc, of({ ...copyOf(stored), owner: "world" })),
          history: undefined,
        }),
      ),
    ).toEqual(["SCOPE_FACT_MISMATCH"]);
    expect(
      codes(
        run(sc, {
          state: view(sc, of({ ...copyOf(stored), facet: "another-facet" })),
          history: undefined,
        }),
      ),
    ).toEqual(["SCOPE_FACT_MISMATCH"]);
    expect(
      codes(
        run(sc, { state: view(sc, of({ ...copyOf(stored), version: 2 })), history: undefined }),
      ),
    ).toEqual(["SCOPE_NOT_VERSION_ONE"]);
    expect(
      codes(
        run(sc, {
          state: view(sc, of({ ...plainFact(SCOPE_FACT_KEY, stored.owner), facet: stored.facet })),
          history: undefined,
        }),
      ),
    ).toEqual(["HISTORY_ABSENT"]);
  });

  it("a cut that is not a campaign state at all", () => {
    const sc = scenario(vacantBase);
    for (const state of [
      undefined,
      null,
      {},
      { campaign_id: "x" },
      { campaign_id: "x", revision: -1, facts: new Map() },
      { campaign_id: "x", revision: 0, facts: {} },
      "state",
    ])
      expect(codes(run(sc, { state })), JSON.stringify(state)).toEqual(["INPUT_INVALID"]);
  });
});

// ---------------------------------------------------------------------------------------------
// Refusals: the proposed second group.
// ---------------------------------------------------------------------------------------------
describe("REFUSES a second group that does not read, depend on and descend from the first exactly", () => {
  it("reuses an identity: the first group's group or intent, or any group already committed", () => {
    const sc = scenario(vacantBase);
    expect(codes(run(sc, { second: { ...sc.second, group_id: sc.first.group_id } }))).toContain(
      "SECOND_NOT_DISTINCT",
    );
    expect(codes(run(sc, { second: { ...sc.second, intent_id: sc.first.intent_id } }))).toEqual([
      "SECOND_NOT_DISTINCT",
    ]);
    // a group id already committed in the core's history (a ledger or clock writer the scope read depends on)
    const committedElsewhere = sc.first.depends_on.find((id) => id !== sc.first.group_id)!;
    expect(committedElsewhere).toBeDefined();
    expect(codes(run(sc, { second: { ...sc.second, group_id: committedElsewhere } }))).toEqual([
      "SECOND_ALREADY_COMMITTED",
    ]);
  });

  it("does not explicitly read the scope, or reads another version, or reads it twice", () => {
    const sc = scenario(vacantBase);
    const others = sc.second.reads.filter((r) => r.key !== SCOPE_FACT_KEY);
    expect(codes(run(sc, { second: { ...sc.second, reads: others } }))).toEqual([
      "SECOND_READ_MISSING",
    ]);
    for (const version of [0, 2, 7])
      expect(
        codes(
          run(sc, {
            second: { ...sc.second, reads: [...others, { key: SCOPE_FACT_KEY, version }] },
          }),
        ),
      ).toEqual(["SECOND_READ_WRONG_VERSION"]);
    expect(
      codes(
        run(sc, {
          second: {
            ...sc.second,
            reads: [...sc.second.reads, { key: SCOPE_FACT_KEY, version: 1 }],
          },
        }),
      ),
    ).toEqual(["SECOND_READ_WRONG_VERSION"]);
  });

  it("does not depend on the first group's identity (another group cited in its place does not stand in)", () => {
    const sc = scenario(vacantBase);
    expect(codes(run(sc, { second: { ...sc.second, depends_on: [] } }))).toEqual([
      "SECOND_DEPENDENCY_MISSING",
    ]);
    const without = sc.second.depends_on.filter((id) => id !== sc.first.group_id);
    expect(without.length).toBeGreaterThan(0);
    expect(codes(run(sc, { second: { ...sc.second, depends_on: without } }))).toEqual([
      "SECOND_DEPENDENCY_MISSING",
    ]);
  });

  it("does not carry the first group's source rule or authority (the native representation rule is another origin)", () => {
    const sc = scenario(vacantBase);
    for (const rule of [factKind("population_pc_representation").rule, OTHER_RULE])
      expect(codes(run(sc, { second: { ...sc.second, rule } }))).toEqual(["SECOND_RULE_LINEAGE"]);
    expect(codes(run(sc, { second: { ...sc.second, authority: OTHER_AUTHORITY } }))).toEqual([
      "SECOND_AUTHORITY_MISMATCH",
    ]);
  });

  it("is not its own first-write slot: wildcard, unregistered, another kind, a duplicate member, a non-first write, another owner", () => {
    const sc = scenario(vacantBase);
    const w = sc.second.writes[0]!;
    const withWrites = (writes: unknown[]) => ({ ...sc.second, writes });
    for (const key of [
      "population-pc/*/representation",
      "population-pc/{pc}/representation",
      "not-registered/anything",
      SCOPE_FACT_KEY,
    ])
      expect(codes(run(sc, { second: withWrites([{ ...w, key }]) })), key).toEqual([
        "SECOND_KEY_INVALID",
      ]);
    expect(codes(run(sc, { second: withWrites([{ ...w, owner: "world" }]) }))).toEqual([
      "SECOND_KEY_INVALID",
    ]);
    // one key written twice is two writes (not exactly one) and a duplicate: it is told both
    expect(codes(run(sc, { second: withWrites([w, copyOf(w)]) }))).toEqual([
      "SECOND_NOT_ONE_WRITE",
      "SECOND_DUPLICATE_MEMBER",
    ]);
    for (const version of [1, 3])
      expect(codes(run(sc, { second: withWrites([{ ...w, expected_version: version }]) }))).toEqual(
        ["SECOND_NOT_FIRST_WRITE"],
      );
  });

  it("is not exactly ONE write: extra DISTINCT, valid, vacant members of the same kind do not link (BLUE review finding 1)", () => {
    const sc = scenario(vacantBase);
    const w = sc.second.writes[0]!;
    const withWrites = (writes: unknown[]) => ({ ...sc.second, writes });
    const other = (id: string) => ({ ...copyOf(w), key: popPcRepresentationKey(id) });
    const [b, c] = [other("p5-s5-another-pc"), other("p5-s5-a-third-pc")];
    // CONTROLS: each of those keys is, taken alone, a registered representation key and a slot that is vacant at this cut, so the
    // predicate links a group holding only it; nothing but the member COUNT can be what refuses the groups below
    expect(vacantBase.facts.has(b.key)).toBe(false);
    expect(vacantBase.facts.has(c.key)).toBe(false);
    expect(new Set([w.key, b.key, c.key]).size).toBe(3);
    linked(run(sc));
    linked(run(sc, { second: withWrites([b]) }));
    // two distinct valid vacant keys, in either order, and three: every one is refused for the count alone
    for (const writes of [
      [w, b],
      [b, w],
      [w, b, c],
    ])
      expect(
        codes(run(sc, { second: withWrites(writes) })),
        writes.map((x: any) => x.key).join(" + "),
      ).toEqual(["SECOND_NOT_ONE_WRITE"]);
    // the verdict carries no link at all
    expect(run(sc, { second: withWrites([w, b]) }).verdict).toBe("WITHHELD");
  });

  it("names every defect a group has, not only the first", () => {
    const sc = scenario(vacantBase);
    const r = run(sc, {
      second: {
        ...sc.second,
        depends_on: [],
        reads: [],
        rule: factKind("population_pc_representation").rule,
      },
    });
    expect(codes(r)).toEqual([
      "SECOND_READ_MISSING",
      "SECOND_DEPENDENCY_MISSING",
      "SECOND_RULE_LINEAGE",
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// The actual incremental replay prestate: judged where the group was committed, not at today's final state.
// ---------------------------------------------------------------------------------------------
describe("REPLAY: the same check, at the ACTUAL incremental prestate each journal step is judged against", () => {
  function replayOf(base: SeedBase, expected: CommitGroup, entries: any[]) {
    const results: { revision: number; vacant: boolean; result: LineageResult }[] = [];
    const admission = probingAdmission((h) => {
      if (h.via === "verifyHistorical" && h.group.group_id === S5_SECOND_IDS.group_id)
        results.push({
          revision: h.state.revision,
          vacant: h.state.facts.get(REPRESENTATION_FACT_KEY) === undefined,
          result: checkQ13ReceiptLineage({
            history: h.history,
            state: h.state,
            expected_first: expected,
            second: h.group,
          }),
        });
    });
    const core = seededCore(base, admission);
    for (const entry of entries) {
      const r = core.replay(entry);
      expect(r.ok, JSON.stringify(r)).toBe(true);
    }
    return { core, results };
  }

  it("links at the prestate of the second group's own replay step (the first replayed, the second not yet), using the unchanged replay hooks", () => {
    const sc = scenario(vacantBase);
    const { results, core } = replayOf(vacantBase, sc.first, [sc.entries.first, sc.entries.second]);
    expect(results).toHaveLength(1);
    const step = results[0]!;
    // the prestate: after the first group, before the second
    expect(step.revision).toBe(vacantBase.revision + 1);
    expect(step.vacant).toBe(true);
    linked(step.result);
    // the replay itself reached the same final state the live core did
    expect(core.headSha256).toBe(sc.entries.second.entry_sha256);
    expect(core.state.facts.get(REPRESENTATION_FACT_KEY)).toBeDefined();
  });

  it("is NOT today's final state: after both are replayed, the same second group no longer links (its slot is occupied, its identity committed)", () => {
    const sc = scenario(vacantBase);
    const { core } = replayOf(vacantBase, sc.first, [sc.entries.first, sc.entries.second]);
    // a real check at the FINAL state: any valid group the core will take hands the admission the core's own history for that cut
    const { core: final, admission } = coldCoreOf(core, coldHistoryOf(core));
    const probe = oneWriteGroup(
      final.state,
      "population_workforce_scope",
      SCOPE_FACT_KEY.replace("workforce", "another/workforce"),
      { n: 1 },
      0,
      [],
      { ...S5_SECOND_IDS, group_id: "p5-s5-final-group", intent_id: "p5-s5-final-intent" },
    );
    expect(final.prepare(probe).ok).toBe(true);
    const h = handedFor(admission, probe, "check");
    expect(
      codes(
        checkQ13ReceiptLineage({
          history: h.history,
          state: h.state,
          expected_first: sc.first,
          second: sc.second,
        }),
      ),
    ).toEqual(["SECOND_ALREADY_COMMITTED", "SECOND_NOT_FIRST_WRITE"]);
  });

  it("a journal whose first write was published under the NATIVE publisher's origin: the same hypothetical expectation withholds at that prestate", () => {
    // another journal: the first write carries the native publisher's rule and identities (an alternate CPAA origin); the second descends from it
    const admission = probingAdmission(() => {});
    const core = seededCore(vacantBase, admission);
    const e1 = commitInto(
      core,
      q13ScopeGroup(core.state, {
        ids: CPAA_IDS,
        rule: factKind("population_workforce_scope").rule,
      })!,
    );
    const e2 = commitInto(
      core,
      q13RepresentationGroup(core.state, SECOND_ENVELOPE, { lineage: false })!,
    );
    const { results } = replayOf(vacantBase, q13ScopeGroup(stateOf(vacantBase), FIRST_ENVELOPE)!, [
      e1,
      e2,
    ]);
    expect(results).toHaveLength(1);
    expect(codes(results[0]!.result)).toEqual(["ORIGINAL_GROUP_NOT_EXPECTED"]);
    expect(withheld(results[0]!.result).refusals[0]!.differs).toEqual([
      "group_id",
      "intent_id",
      "cause",
      "rule",
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// Bounded work: addressed lookups only; no fact-wide or history scan; nothing grows with unrelated history.
// ---------------------------------------------------------------------------------------------
describe("WORK is bounded: addressed lookups only, and unrelated world history adds nothing", () => {
  it("the same work is done whether the cut holds a few facts or hundreds of unrelated ones", () => {
    const small = scenario(vacantBase);
    const extra = new Map<string, OwnerFact>(vacantBase.facts);
    for (let i = 0; i < 400; i++)
      extra.set(`fixture/unrelated/${i}`, plainFact(`fixture/unrelated/${i}`, "fixture-owner"));
    const large = scenario({ ...vacantBase, facts: extra });
    expect(large.core.state.facts.size).toBeGreaterThan(small.core.state.facts.size + 300);
    expect(linked(run(large)).work).toEqual(linked(run(small)).work);
  });

  it("never enumerates the cut's facts: only exact-key reads of the scope and the second group's slot are made of them", () => {
    const sc = scenario(vacantBase);
    const reads: string[] = [];
    let enumerated = 0;
    const watched = new Proxy(new Map(sc.core.state.facts), {
      get(target, prop) {
        if (prop === "get")
          return (key: string) => {
            reads.push(key);
            return target.get(key);
          };
        if (["values", "entries", "keys", "forEach", Symbol.iterator].includes(prop as never))
          enumerated += 1;
        const v = Reflect.get(target, prop, target);
        return typeof v === "function" ? v.bind(target) : v;
      },
    });
    // a core whose OWN cut carries the watched facts, so the predicate is judged at a real cut and runs to its end
    const cutState: CampaignState = { ...sc.core.state, facts: watched };
    const { core, admission } = coldCoreOf(sc.core, coldHistoryOf(sc.core), cutState);
    expect(core.prepare(sc.second).ok).toBe(true);
    const h = handedFor(admission, sc.second, "check");
    reads.length = 0;
    enumerated = 0;
    linked(run(sc, { history: h.history, state: h.state }));
    expect(enumerated).toBe(0);
    // the scope is read by exact key once by the predicate and once by the core's own fact proof, then the second group's slot
    expect(reads).toEqual([SCOPE_FACT_KEY, SCOPE_FACT_KEY, REPRESENTATION_FACT_KEY]);
  });
});

// ---------------------------------------------------------------------------------------------
// The result never states more than it proves.
// ---------------------------------------------------------------------------------------------
describe("the result states only a conditional addressed relationship", () => {
  it("is bound to ITS hypothetical group: a different hypothesis is a different answer, every time", () => {
    const sc = scenario(vacantBase);
    linked(run(sc));
    expect(
      codes(run(sc, { expected_first: { ...sc.first, cause: "another-hypothesis" } })),
    ).toEqual(["ORIGINAL_GROUP_NOT_EXPECTED"]);
  });

  it("is a function of its inputs only: no clock, host, file or randomness in the module", () => {
    const src = readFileSync(
      join(import.meta.dirname, "../../packages/engine/src/owners/p5-receipt-lineage.ts"),
      "utf8",
    );
    expect(src).not.toMatch(
      /\b(?:Date|performance|process|globalThis|Math\.random|crypto|setTimeout)\b|node:/,
    );
  });
});
