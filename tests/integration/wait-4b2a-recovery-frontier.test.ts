/* eslint-disable @typescript-eslint/no-explicit-any -- the rig pokes at raw facts, stored values and the fact map */
// WAIT-4B.2a (#128) — the exact RECOVERY FRONTIER of an OPEN GM wait (R-8.2), derived without writing (`deriveIf6bRecoveryFrontier`, packages/engine/src/temporal/if6b-frontier.ts).
//
// Every scenario is a SCRIPTED TESTKIT mechanism exercise (T1, MECHANISM ONLY): the genuine B3 Lane X IF-6b identity with its signed DISPOSABLE owner fixture, taken to OPEN through the
// real enrolment, marker and OPEN (and, for the contrary, the ACTUAL signed GIP revocation), with every stage credited by the actual owner route through the common store. Never a live
// GM wait, an AI GM (T2), a named client (T3), retained storage or a production source. What is due, credited and unresolved is READ from the actual boundary index, journal and receipts;
// no test declares it.
//
// NOT claimed here, and still HOLD: positive WITHDRAWN (T98/T100), any World-State terminal, HELD/continuation (R-8.6), R-8.1 trusted invoker, R-8.9 gate activation, any new refusal
// predicate or owner power, production activation. The evaluator has no refusal output: UNAVAILABLE is a closed diagnostic of a precondition, never evidence that nothing happened, and a
// derived contrary is CREDIT. A derived frontier with nothing unresolved is not READY_TO_SEAL proof and not a terminal.
//
// Regression of the routes this slice sits beside is unchanged and runs, unmodified, in the same `vitest run`: wait-4b0-recovery-witness (T96/T99/T103/T105/T106, F1/F4/F5), wait-4b1-owner-derivation,
// g1-quiet-seal, wait-4a1-quiet-aftermath, wait-4a2a-next-enrolment, wait-4a2b-{amend-confinement,baseline-old-policy,forward-attachment}, b3-lane-x and f014b-original-policy-{negatives,replay}.
import { describe, expect, it, vi } from "vitest";
import {
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_STATE_KEY,
  temporalGmWaitByPcKey,
  temporalGmWaitMarkerKey,
  temporalTransactionAuthorityKey,
} from "@immortalis/contracts";
import { CampaignCore, groupSha256, type CampaignState } from "@immortalis/engine";
import {
  gmWaitFenceMetrics,
  gmWaitFenceOf,
  registerGmWaitFence,
} from "../../packages/engine/src/gm-wait-custody.ts";
import { gmWaitX } from "../../packages/engine/src/gm-wait-identity.ts";
import { deriveWorkshopWaitStage } from "../../packages/engine/src/owners/workshop/lane-x.ts";
import type { CampaignStore } from "../../packages/engine/src/persistence/store.ts";
import {
  evaluateIf6bRecoveryFrontier,
  type If6bFrontierUnavailable,
  type If6bRecoveryFrontier,
} from "../../packages/engine/src/temporal/if6b-stage.ts";
import { stageIntentId } from "../../packages/engine/src/temporal/identity.ts";
import { txOf } from "./b2-support.ts";
import {
  CLASSES,
  EXPECTED_ROSTER,
  copyWith,
  laneRig,
  snap,
  stateOf,
  type LaneRig,
} from "../support/wait-4b1-lane-rig.ts";
import { must } from "../support/temporal.ts";

// WAIT-4B.2b COVERAGE CHANGE. The evaluator's entry point (`deriveIf6bRecoveryFrontier`) now accepts ONLY an opaque view minted by a commit core, so these 4B.2a scenarios, which
// hand the validated logic deliberately corrupted evidence (a hidden rule-checked group, a wrong receipt, a doctored fence or state), reach it through the internal
// `evaluateIf6bRecoveryFrontier` over an already-opened single-source value. `evaluate` below is that adapter: the SAME four evidence members the 4B.2a rig injected, and, as
// before, the fence registered for the state under test (`gmWaitFenceOf`) standing for the core's carried fence. The scenarios, expectations and exact owner effects are unchanged;
// the fabricated-source and same-core cases are in wait-4b2b-recovery-evidence-integrity.test.ts, against the real entry point.
type If6bFrontierStore = Pick<
  CampaignStore,
  "canonicalState" | "committedGroup" | "lookupReceipt" | "ruleCheckedGroupIds"
>;
const evaluate = (parts: If6bFrontierStore, x: string): If6bRecoveryFrontier => {
  const state = parts.canonicalState?.();
  return evaluateIf6bRecoveryFrontier(
    {
      state,
      // lazily, exactly where the evaluator consults the fence: it must still be refused BEFORE that point where the opening groups were never rule-checked
      get fence() {
        return state && gmWaitFenceOf(state);
      },
      committedGroup: parts.committedGroup,
      lookupReceipt: parts.lookupReceipt,
      ruleCheckedGroupIds: parts.ruleCheckedGroupIds,
    } as any,
    x,
  );
};

/** the evaluator's own parameter type: a store with the committed state, exact-key journal lookups and its rule-checked record, and NO write capability. A doctored state (never written anywhere) may stand in. */
const storeOf = (
  r: LaneRig,
  state?: CampaignState,
  over: Partial<Record<keyof If6bFrontierStore, unknown>> = {},
): If6bFrontierStore =>
  ({
    canonicalState: () => state ?? r.store.canonicalState!(),
    committedGroup: (id: string) => r.store.committedGroup(id),
    lookupReceipt: (id: string) => r.store.lookupReceipt(id),
    ruleCheckedGroupIds: () => r.store.ruleCheckedGroupIds!(),
    ...over,
  }) as If6bFrontierStore;
const frontier = (r: LaneRig, state?: CampaignState, x = r.x) => evaluate(storeOf(r, state), x);
const derived = (f: If6bRecoveryFrontier) => {
  if (f.status !== "DERIVED") throw new Error(`expected DERIVED, got ${JSON.stringify(f)}`);
  return f;
};
const opOf = (s: { stage: { owner_operation: { owner: string; operation: string } } }) =>
  `${s.stage.owner_operation.owner}:${s.stage.owner_operation.operation}`;
const SCENARIOS = [
  ["draft/primary", false, false],
  ["draft/contrary", false, true],
  ["forward/primary", true, false],
  ["forward/contrary", true, true],
] as const;
const OPS = EXPECTED_ROSTER.map(([, op]) => op);
const AT = EXPECTED_ROSTER.map(([at]) => at);

/** a doctored COPY of the committed state that is NOT re-registered with the commit core's carried fence: the common fence is re-derived from the facts alone (a bare reconstructed fence) */
const bareCopy = (state: CampaignState): CampaignState =>
  ({ ...state, facts: new Map(state.facts) }) as CampaignState;
/**
 * A REAL commit core over a detached, non-genesis copy of the committed state, with no history and nothing admitted or replayed: exactly what a core built from facts alone is.
 * It registers the fence DERIVED from those facts (the wait shows ACTIVE, with no ordered interval proof), and its `ruleCheckedGroupIds` knows nothing the state holds.
 */
const detachedCore = (r: LaneRig) => {
  const state = stateOf(r);
  const authority = state.facts.get(temporalTransactionAuthorityKey(txOf(r.x)))!;
  return new CampaignCore({
    campaignId: state.campaign_id,
    specLockSha256: r.store.lookupReceipt(authority.provenance.intent_id)!.basis.spec_lock_sha256,
    owners: new Map(),
    state: bareCopy(state),
    headSha256: r.store.head().journal_head_sha256,
  });
};
const coreStore = (
  core: CampaignCore,
  over: Partial<Record<keyof If6bFrontierStore, unknown>> = {},
) =>
  ({
    canonicalState: () => core.state,
    committedGroup: (id: string) => core.lookupGroup(id),
    lookupReceipt: (id: string) => core.lookupReceipt(id),
    ruleCheckedGroupIds: () => core.ruleCheckedGroupIds(),
    ...over,
  }) as If6bFrontierStore;
/** an unavailable result moves NOTHING and is never an empty, zero-credit or ready answer */
const expectUnavailable = (
  r: LaneRig,
  reason: If6bFrontierUnavailable,
  store: If6bFrontierStore,
  label: string,
) => {
  const before = snap(r);
  const commit = vi.spyOn(r.store, "commit");
  const res = evaluate(store, r.x);
  expect(res, label).toStrictEqual({ status: "UNAVAILABLE", reason });
  expect(snap(r), `${label}: moved something`).toEqual(before);
  expect(commit, label).not.toHaveBeenCalled();
  commit.mockRestore();
};

describe("WAIT-4B.2a the frontier of an OPEN wait: zero, partial and complete credit, both Economy classes, primary and the actual World-State contrary", () => {
  it.each(SCENARIOS)(
    "%s: at every credited count the due set, credited set, U and f are exact, equal the owner route's own next stage, and deriving writes nothing",
    async (name, forward, revoke) => {
      const r = await laneRig({ target: 900, forward, revoke });
      try {
        const commit = vi.spyOn(r.store, "commit");
        for (let k = 0; k <= OPS.length; k++) {
          const before = snap(r);
          const f = derived(frontier(r));
          // what is due is what the ACTUAL index and objects declare, in the earned order: the cue's notice occurrence last within its instant
          expect(
            f.due.map((s) => [s.at.value, opOf(s)]),
            `${name} k=${k}`,
          ).toEqual(EXPECTED_ROSTER);
          expect(f.x).toBe(r.x);
          expect(f.target.value).toBe(900);
          // the cut stays CLOSED at the cue instant until the occurrence stage is credited with a contrary
          expect(f.horizon.value, `${name} k=${k}`).toBe(k === 5 && revoke ? 900 : 600);
          expect(f.credited.map(opOf), `${name} k=${k}`).toEqual(OPS.slice(0, k));
          expect(f.unresolved.map(opOf), `${name} k=${k}`).toEqual(OPS.slice(k));
          expect(f.unresolved.map((s) => s.at.value)).toEqual(AT.slice(k));
          expect(f.frontier).toEqual(f.unresolved[0] ?? null);
          // every credit is exactly the committed group and its receipt, by identity and digest
          for (const c of f.credited) {
            const group = r.store.committedGroup(stageIntentId(c.stage))!;
            const receipt = r.store.lookupReceipt(stageIntentId(c.stage))!;
            expect(c.groupId).toBe(group.group_id);
            expect(c.intentId).toBe(group.intent_id);
            expect(c.groupSha256).toBe(groupSha256(group));
            expect(c.groupSha256).toBe(receipt.group_sha256);
            expect(c.revision).toBe(receipt.revision);
          }
          // the notice occurrence: OCCURRED interrupts; the owner-derived contrary is credit and is NOT an occurrence
          if (k === 5) expect(f.credited[4]!.occurrence, name).toBe(!revoke);
          expect(f.credited.slice(0, 4).every((c) => !c.occurrence)).toBe(true);
          // the owner route agrees about what is next, and about nothing being next (agreement, not a terminal)
          const route = deriveWorkshopWaitStage(r.store, r.x, r.signed.fixture.noticeSource);
          if (f.frontier) {
            expect(route.status, `${name} k=${k}`).toBe("STAGE");
            if (route.status === "STAGE") expect(route.stage).toEqual(f.frontier.stage);
          } else expect(route).toStrictEqual({ status: "READY_TO_SEAL" });
          // pure, repeatable, writes nothing, moves no clock/index/slot/fence
          expect(snap(r), `${name} k=${k}: deriving moved something`).toEqual(before);
          expect(frontier(r)).toEqual(f);
          expect(commit).not.toHaveBeenCalled();
          if (k < OPS.length) {
            expect(await r.advance()).toMatchObject({ status: "STAGE", result: { ok: true } });
            commit.mockClear();
          }
        }
        // complete credit: nothing unresolved, no frontier (an answer about credit, not a terminal and not a seal)
        const done = derived(frontier(r));
        expect(done.unresolved).toEqual([]);
        expect(done.frontier).toBeNull();
        expect(done.credited).toHaveLength(5);
      } finally {
        await r.close();
      }
    },
  );

  it("same-instant ordering: with the three same-instant owner stages credited in the owner route's order the occurrence is the only remainder, and it is last", async () => {
    const r = await laneRig({ target: 900 });
    try {
      for (let k = 0; k < 3; k++) await r.advance();
      const f = derived(frontier(r));
      expect(f.credited.map((c) => c.at.value)).toEqual([300, 600, 600]);
      expect(f.unresolved.map(opOf)).toEqual([OPS[3], OPS[4]]);
      expect(f.frontier!.at.value).toBe(600);
      expect(opOf(f.frontier!)).toBe(OPS[3]);
      // the occurrence is never frontier while another stage of its own instant is unresolved
      expect(opOf(f.unresolved.at(-1)!)).toBe("world_state:world-state-occur-addressed-notice");
    } finally {
      await r.close();
    }
  });

  it.each([
    [450, 1, 450],
    [600, 5, 600],
    [900, 5, 600],
  ] as const)(
    "the genuine cue relative to the target: target %s declares %s stage(s) and governs at %s",
    async (target, due, horizon) => {
      const r = await laneRig({ target });
      try {
        const f = derived(frontier(r));
        expect(f.due).toHaveLength(due);
        expect(f.horizon.value).toBe(horizon);
        expect(f.credited).toEqual([]);
        expect(f.unresolved).toEqual(f.due);
      } finally {
        await r.close();
      }
    },
  );
});

describe("WAIT-4B.2a retry and cold reopen yield the same frontier without any write", () => {
  it.each(CLASSES)(
    "(forward=%s) partially credited: the same-X retry, and a cold reopen under the strict audit replay, reach the identical frontier; nothing is written and the clock does not move",
    async (forward) => {
      const r = await laneRig({ target: 900, forward });
      try {
        await r.advance();
        await r.advance();
        const first = derived(frontier(r));
        expect(derived(frontier(r))).toEqual(first);
        const head = r.store.head();
        const clock = r.store.getFact(TEMPORAL_STATE_KEY);
        const reopenedHead = await r.reopen(true);
        expect(reopenedHead).toEqual(head);
        expect(r.store.head()).toEqual(head);
        expect(r.store.getFact(TEMPORAL_STATE_KEY)).toEqual(clock);
        const second = derived(frontier(r));
        expect(second).toEqual(first);
        expect(second.credited).toHaveLength(2);
        expect(r.store.head()).toEqual(head);
        // and the unchanged owner route continues from exactly that frontier
        expect(await r.advance()).toMatchObject({ status: "STAGE", stage: first.frontier!.stage });
      } finally {
        await r.close();
      }
    },
  );
});

describe("WAIT-4B.2a unavailable stays unavailable: a missing, stale, foreign, malformed or incomparable input is never an empty frontier, zero credit or ready", () => {
  it("the evidence source: a store without the committed state, either exact-key journal lookup or its rule-checked record derives nothing", async () => {
    const r = await laneRig({ target: 900 });
    try {
      expectUnavailable(
        r,
        "EVIDENCE_SOURCE",
        storeOf(r, undefined, { canonicalState: undefined }),
        "no state",
      );
      expectUnavailable(
        r,
        "EVIDENCE_SOURCE",
        storeOf(r, undefined, { committedGroup: undefined }),
        "no journal group lookup",
      );
      expectUnavailable(
        r,
        "EVIDENCE_SOURCE",
        storeOf(r, undefined, { lookupReceipt: undefined }),
        "no receipt lookup",
      );
      expectUnavailable(
        r,
        "EVIDENCE_SOURCE",
        storeOf(r, undefined, { ruleCheckedGroupIds: undefined }),
        "no rule-checked record",
      );
    } finally {
      await r.close();
    }
  });

  it("the fence: a foreign X, an unknown X and a SEALED wait have no OPEN frontier", async () => {
    const r = await laneRig({ target: 900 });
    try {
      const foreign = (gmWaitX("session-original-2", "1") as { x: string }).x;
      for (const x of [foreign, "x-unknown"]) {
        const before = snap(r);
        expect(evaluate(storeOf(r), x), x).toStrictEqual({
          status: "UNAVAILABLE",
          reason: "FENCE",
        });
        expect(snap(r)).toEqual(before);
      }
      for (let k = 0; k < 5; k++) await r.advance();
      expect(derived(frontier(r)).unresolved).toEqual([]);
      await must(r.clock.sealOwn(r.x));
      expectUnavailable(r, "FENCE", storeOf(r), "sealed");
    } finally {
      await r.close();
    }
  });

  it("the fence: the absence of any of the wait's own custody facts shows no OPEN wait", async () => {
    const r = await laneRig({ target: 900 });
    try {
      const state = stateOf(r);
      const byPc = temporalGmWaitByPcKey(r.pc);
      for (const [label, key] of [
        ["marker", temporalGmWaitMarkerKey(r.x)],
        ["opening authority", temporalTransactionAuthorityKey(txOf(r.x))],
        ["by-PC index", byPc],
      ] as const)
        expectUnavailable(
          r,
          "FENCE",
          storeOf(
            r,
            copyWith(state, (f) => f.delete(key)),
          ),
          `${label} absent`,
        );
    } finally {
      await r.close();
    }
  });

  it("the opening: a missing marker, a foreign or mismatched authority and an incomparable clock or target are unavailable", async () => {
    const r = await laneRig({ target: 900 });
    try {
      const state = stateOf(r);
      const authorityKey = temporalTransactionAuthorityKey(txOf(r.x));
      const cases: [string, (facts: Map<string, any>) => void][] = [
        [
          "marker corrupt",
          (f) =>
            f.set(temporalGmWaitMarkerKey(r.x), {
              ...f.get(temporalGmWaitMarkerKey(r.x)),
              value: {},
            }),
        ],
        [
          "authority names another X",
          (f) => {
            const a = f.get(authorityKey);
            f.set(authorityKey, { ...a, value: { ...a.value, x: "x-other" } });
          },
        ],
        ["authority corrupt", (f) => f.set(authorityKey, { ...f.get(authorityKey), value: {} })],
        ["clock absent", (f) => f.delete(TEMPORAL_STATE_KEY)],
        [
          "target incomparable with the clock",
          (f) => {
            const a = f.get(authorityKey);
            f.set(authorityKey, {
              ...a,
              value: {
                ...a.value,
                requested: { ...a.value.requested, target: { unit: "x-unit", value: 900 } },
              },
            });
          },
        ],
        [
          "target before the opening basis",
          (f) => {
            const a = f.get(authorityKey);
            f.set(authorityKey, {
              ...a,
              value: {
                ...a.value,
                requested: {
                  ...a.value.requested,
                  target: { ...a.value.requested.target, value: -1 },
                },
              },
            });
          },
        ],
      ];
      for (const [label, edit] of cases)
        expectUnavailable(r, "OPENING", storeOf(r, copyWith(state, edit)), label);
    } finally {
      await r.close();
    }
  });

  it("the index: a malformed, unsorted, duplicated or incomparable boundary index is unavailable BEFORE anything is filtered by the target, never an empty roster", async () => {
    const r = await laneRig({ target: 900 });
    try {
      const state = stateOf(r);
      const index = state.facts.get(TEMPORAL_BOUNDARY_INDEX_KEY)!.value as any;
      expect(index.entries.length).toBeGreaterThan(1);
      const authorityKey = temporalTransactionAuthorityKey(txOf(r.x));
      const setIndex = (value: unknown) => (f: Map<string, any>) =>
        f.set(TEMPORAL_BOUNDARY_INDEX_KEY, { ...f.get(TEMPORAL_BOUNDARY_INDEX_KEY), value });
      const cases: [string, (facts: Map<string, any>) => void][] = [
        ["index corrupt", setIndex({})],
        ["index absent", (f) => f.delete(TEMPORAL_BOUNDARY_INDEX_KEY)],
        ["index unsorted", setIndex({ entries: [...index.entries].reverse() })],
        ["index duplicated", setIndex({ entries: [index.entries[0], ...index.entries] })],
        [
          "index mixes units",
          setIndex({
            entries: [
              { ...index.entries[0], at: { unit: "x-unit", value: 1 } },
              ...index.entries.slice(1),
            ],
          }),
        ],
        // the clock, the opening basis and the target agree in a unit the index does not share: the target could be compared with the clock, but with no entry
        [
          "target and clock in a unit the entries are not",
          (f) => {
            const a = f.get(authorityKey);
            const t = (value: number) => ({ unit: "x-unit", value });
            f.set(authorityKey, {
              ...a,
              value: {
                ...a.value,
                opening: { ...a.value.opening, basis_time: t(0) },
                requested: { ...a.value.requested, target: t(900) },
              },
            });
            const c = f.get(TEMPORAL_STATE_KEY);
            f.set(TEMPORAL_STATE_KEY, { ...c, value: { ...c.value, canonical_time: t(0) } });
          },
        ],
      ];
      for (const [label, edit] of cases) {
        const res = evaluate(storeOf(r, copyWith(state, edit)), r.x);
        expect(res, label).toMatchObject({ status: "UNAVAILABLE" });
        expect(res, label).not.toHaveProperty("due");
        expect(res, label).not.toHaveProperty("unresolved");
        expect(res, label).not.toHaveProperty("frontier");
      }
      expectUnavailable(r, "INDEX", storeOf(r, copyWith(state, cases[2]![1])), "unsorted");
      expectUnavailable(
        r,
        "INDEX",
        storeOf(r, copyWith(state, cases[5]![1])),
        "incomparable entries",
      );
    } finally {
      await r.close();
    }
  });

  it("the cue and the roster: a missing or mutated original enrolment, a missing, empty, mismatched or doubly declared due object is unavailable", async () => {
    const r = await laneRig({ target: 900 });
    try {
      const state = stateOf(r);
      // the original enrolment is the one the signed preparation pinned: absent, owned by another owner or older than the pin is no cue
      const cue = (edit: (facts: Map<string, any>) => void) => copyWith(state, edit);
      expectUnavailable(
        r,
        "CUE",
        storeOf(
          r,
          cue((f) => f.delete(r.enrolment.key)),
        ),
        "enrolment absent",
      );
      expectUnavailable(
        r,
        "CUE",
        storeOf(
          r,
          cue((f) => f.set(r.enrolment.key, { ...f.get(r.enrolment.key), owner: "economy" })),
        ),
        "enrolment foreign owner",
      );
      expectUnavailable(
        r,
        "CUE",
        storeOf(
          r,
          cue((f) => f.set(r.enrolment.key, { ...f.get(r.enrolment.key), value: {} })),
        ),
        "enrolment corrupt",
      );
      expectUnavailable(
        r,
        "CUE",
        storeOf(
          r,
          cue((f) => f.set(r.enrolment.key, { ...f.get(r.enrolment.key), version: 0 })),
        ),
        "enrolment stale",
      );
      // each indexed due object, taken one by one
      const index = state.facts.get(TEMPORAL_BOUNDARY_INDEX_KEY)!.value as any;
      const rows = index.entries.filter((e: any) => e.at.value <= 900);
      expect(rows.length).toBeGreaterThan(0);
      let checked = 0;
      const reasons = new Set<string>();
      for (const entry of rows) {
        const key = [...state.facts.keys()].find(
          (k) => k.endsWith(entry.object_id) || k.includes(entry.object_id),
        );
        if (!key) continue;
        const fact = state.facts.get(key)!;
        const object = fact.value as any;
        const edits: [string, (v: any) => any][] = [
          ["empty declarations", (v) => ({ ...v, dependencies: [] })],
          [
            "doubly declared",
            (v) => ({ ...v, dependencies: [...v.dependencies, v.dependencies[0]] }),
          ],
          [
            "boundary mismatch",
            (v) => ({ ...v, next_boundary: { ...v.next_boundary, boundary_id: "b-other" } }),
          ],
          ["no earned boundary", (v) => ({ ...v, next_boundary: null })],
        ];
        for (const [label, edit] of edits) {
          const res = evaluate(
            storeOf(
              r,
              copyWith(state, (f) => f.set(key, { ...fact, value: edit(object) })),
            ),
            r.x,
          );
          expect(res, `${key} ${label}`).toMatchObject({ status: "UNAVAILABLE" });
          expect(res).not.toHaveProperty("unresolved");
          checked++;
        }
        // the genuine Production object IS the cue's own source (the attached notice is derived from it), so losing it loses the cue; every other due object is a roster row
        const reason = key.includes("obj-production-request") ? "CUE" : "ROSTER";
        reasons.add(reason);
        expectUnavailable(
          r,
          reason,
          storeOf(
            r,
            copyWith(state, (f) => f.delete(key)),
          ),
          `${key} absent`,
        );
        checked++;
      }
      // both the cue's source object and an ordinary roster object were exercised
      expect([...reasons].sort()).toEqual(["CUE", "ROSTER"]);
      expect(checked).toBeGreaterThan(0);
    } finally {
      await r.close();
    }
  });
});

describe("WAIT-4B.2a the credit evidence: absence of credit is never inferred from a bare fence, and every credit must agree across the fence record, the journal group and the receipt", () => {
  it.each([0, 2])(
    "QUALIFICATION with %s credited stage(s): a REAL commit core over a detached copy of the very same state (fact-derived bare fence, nothing admitted or replayed) is UNQUALIFIED, journal corroboration or a carried-looking fence does not rescue it, and the authentic store is DERIVED",
    async (credits) => {
      const r = await laneRig({ target: 900 });
      try {
        for (let k = 0; k < credits; k++) await r.advance();
        const state = stateOf(r);
        const real = r.store.ruleCheckedGroupIds!();
        const custody = [
          state.facts.get(temporalGmWaitMarkerKey(r.x))!,
          state.facts.get(temporalTransactionAuthorityKey(txOf(r.x)))!,
          state.facts.get(temporalGmWaitByPcKey(r.pc))!,
        ];
        // the authentic store ran its owner rules on every opening group, live
        for (const f of custody) expect(real.has(f.provenance.group_id), f.key).toBe(true);

        const core = detachedCore(r);
        // the premise, from the existing interfaces: the core registered a fence DERIVED from the facts (it shows the wait ACTIVE and carries no ordered interval proof)...
        const bare = gmWaitFenceOf(core.state);
        expect(bare.active?.x).toBe(r.x);
        expect(bare.unknown).toBeNull();
        expect(bare.stages).toBeUndefined();
        // ...and has admitted and replayed NOTHING
        for (const f of custody)
          expect(core.ruleCheckedGroupIds().has(f.provenance.group_id)).toBe(false);
        expect(
          core.ruleCheckedGroupIds().has(state.facts.get(r.enrolment.key)!.provenance.group_id),
        ).toBe(false);

        expectUnavailable(r, "UNQUALIFIED", coreStore(core), "detached core");
        // exact-key corroboration from the authentic journal is not proof of the interval
        expectUnavailable(
          r,
          "UNQUALIFIED",
          coreStore(core, {
            committedGroup: (id: string) => r.store.committedGroup(id),
            lookupReceipt: (id: string) => r.store.lookupReceipt(id),
          }),
          "detached core, authentic journal lookups",
        );
        // a fence that merely LOOKS carried (the true stage records, registered on the detached state) does not qualify it either
        const looksCarried = detachedCore(r);
        registerGmWaitFence(looksCarried.state, {
          ...gmWaitFenceOf(state),
          revision: state.revision,
        });
        expectUnavailable(
          r,
          "UNQUALIFIED",
          coreStore(looksCarried, {
            committedGroup: (id: string) => r.store.committedGroup(id),
            lookupReceipt: (id: string) => r.store.lookupReceipt(id),
          }),
          "detached core, carried-looking fence and journal",
        );
        // the control: the authentic store over the very same state
        const f = derived(frontier(r));
        expect(f.credited).toHaveLength(credits);
        expect(f.unresolved).toHaveLength(OPS.length - credits);
      } finally {
        await r.close();
      }
    },
  );

  it.each([0, 2])(
    "NO FALLBACK PASS with %s credited stage(s): a fresh and an already-cached fact-derived state are refused before the fence is consulted, and no derivation or fact scan is added",
    async (credits) => {
      const r = await laneRig({ target: 900 });
      try {
        for (let k = 0; k < credits; k++) await r.advance();
        const unqualified = detachedCore(r).ruleCheckedGroupIds();
        const hits = (
          label: string,
          store: If6bFrontierStore,
          before: typeof gmWaitFenceMetrics,
        ) => {
          expectUnavailable(r, "UNQUALIFIED", store, label);
          expect(gmWaitFenceMetrics.derivations, `${label}: a derivation pass ran`).toBe(
            before.derivations,
          );
          expect(gmWaitFenceMetrics.scannedFacts, `${label}: facts were scanned`).toBe(
            before.scannedFacts,
          );
          expect(gmWaitFenceMetrics.rederivations, label).toBe(before.rederivations);
        };
        // FRESH: a state no core ever registered. The ordinary fence lookup would derive it by a pass over every fact.
        const fresh = bareCopy(stateOf(r));
        let before = { ...gmWaitFenceMetrics };
        hits(
          "fresh bare state",
          storeOf(r, fresh, { ruleCheckedGroupIds: () => unqualified }),
          before,
        );
        // ...and the evaluator left it uncached, so it is still fresh
        const probe = { ...gmWaitFenceMetrics };
        expect(gmWaitFenceOf(fresh).stages).toBeUndefined();
        expect(gmWaitFenceMetrics.derivations).toBe(probe.derivations + 1);
        // ALREADY CACHED: the fact-only fence is now in the cache, indistinguishable there from a carried one, and still refused, with no further pass
        before = { ...gmWaitFenceMetrics };
        hits(
          "cached bare state",
          storeOf(r, fresh, { ruleCheckedGroupIds: () => unqualified }),
          before,
        );
        expect(gmWaitFenceMetrics.derivations).toBe(before.derivations);
      } finally {
        await r.close();
      }
    },
  );

  it("each opening group and each credited group must be in the rule-checked record: hiding exactly one is unavailable", async () => {
    const r = await laneRig({ target: 900 });
    try {
      for (let k = 0; k < 2; k++) await r.advance();
      const state = stateOf(r);
      const groups = [
        [
          "marker",
          state.facts.get(temporalGmWaitMarkerKey(r.x))!.provenance.group_id,
          "UNQUALIFIED",
        ],
        [
          "authority",
          state.facts.get(temporalTransactionAuthorityKey(txOf(r.x)))!.provenance.group_id,
          "UNQUALIFIED",
        ],
        [
          "by-PC index",
          state.facts.get(temporalGmWaitByPcKey(r.pc))!.provenance.group_id,
          "UNQUALIFIED",
        ],
        ...gmWaitFenceOf(state).stages!.map(
          (s, i) => [`credited stage ${i}`, s.record.group_id, "CREDIT"] as const,
        ),
      ] as const;
      const real = r.store.ruleCheckedGroupIds!();
      for (const [label, hidden, reason] of groups) {
        const without = {
          has: (id: string) => id !== hidden && real.has(id),
        } as ReadonlySet<string>;
        expectUnavailable(
          r,
          reason,
          storeOf(r, undefined, { ruleCheckedGroupIds: () => without }),
          label,
        );
      }
      expect(derived(frontier(r)).credited).toHaveLength(2);
    } finally {
      await r.close();
    }
  });

  it("missing, partial, foreign or incorrect credit evidence is unavailable: no journal group, no receipt, a wrong receipt, a wrong digest, a foreign cause, a wrong earned instant", async () => {
    const r = await laneRig({ target: 900 });
    try {
      for (let k = 0; k < 3; k++) await r.advance();
      const state = stateOf(r);
      const fence = gmWaitFenceOf(state);
      expect(fence.stages).toHaveLength(3);
      const second = stageIntentId(fence.stages![1]!.record.stage);
      const group = r.store.committedGroup(second)!;
      const receipt = r.store.lookupReceipt(second)!;
      const only = (id: string, value: unknown) => (got: string) =>
        got === id ? value : undefined;
      void only;
      const cases: [string, Partial<Record<keyof If6bFrontierStore, unknown>>][] = [
        [
          "journal group missing",
          { committedGroup: (id: string) => (id === second ? null : r.store.committedGroup(id)) },
        ],
        [
          "receipt missing",
          { lookupReceipt: (id: string) => (id === second ? null : r.store.lookupReceipt(id)) },
        ],
        [
          "receipt revision wrong",
          {
            lookupReceipt: (id: string) =>
              id === second
                ? { ...receipt, revision: receipt.revision + 1 }
                : r.store.lookupReceipt(id),
          },
        ],
        [
          "receipt digest wrong",
          {
            lookupReceipt: (id: string) =>
              id === second
                ? { ...receipt, group_sha256: "0".repeat(64) }
                : r.store.lookupReceipt(id),
          },
        ],
        [
          "receipt names another group",
          {
            lookupReceipt: (id: string) =>
              id === second ? { ...receipt, group_id: "g-other" } : r.store.lookupReceipt(id),
          },
        ],
        [
          "journal group of a foreign cause",
          {
            committedGroup: (id: string) =>
              id === second ? { ...group, cause: "transaction:other" } : r.store.committedGroup(id),
          },
        ],
        [
          "journal group bytes altered",
          {
            committedGroup: (id: string) =>
              id === second
                ? { ...group, rule: { ...group.rule, version: "x" } }
                : r.store.committedGroup(id),
          },
        ],
        [
          "journal group under another identity",
          {
            committedGroup: (id: string) =>
              id === second
                ? { ...group, group_id: "stage-group:other" }
                : r.store.committedGroup(id),
          },
        ],
      ];
      for (const [label, over] of cases)
        expectUnavailable(r, "CREDIT", storeOf(r, undefined, over), label);

      // the fence's own records, doctored in a copy that is judged under the doctored fence (nothing is written)
      const fenced = (stages: unknown) => {
        const copy = copyWith(state, () => undefined);
        registerGmWaitFence(copy, { ...fence, stages } as any);
        return copy;
      };
      const s = fence.stages!;
      expectUnavailable(r, "CREDIT", storeOf(r, fenced([...s, s[0]])), "duplicate stage record");
      expectUnavailable(
        r,
        "CREDIT",
        storeOf(r, fenced([s[0], s[0], s[1], s[2]])),
        "doubled stage record",
      );
      expectUnavailable(
        r,
        "CREDIT",
        storeOf(r, fenced([s[0], s[1]])),
        "record absent, journal credited",
      );
      expectUnavailable(
        r,
        "CREDIT",
        storeOf(r, fenced([...s].reverse())),
        "records out of commit order",
      );
      expectUnavailable(
        r,
        "CREDIT",
        storeOf(
          r,
          fenced([
            s[0],
            { ...s[1]!, at: { ...s[1]!.at, value: s[1]!.at.value + 1 }, record: s[1]!.record },
            s[2],
          ]),
        ),
        "wrong earned instant",
      );
      expectUnavailable(
        r,
        "CREDIT",
        storeOf(
          r,
          fenced([
            s[0],
            { ...s[1]!, record: { ...s[1]!.record, revision: s[1]!.record.revision + 1 } },
            s[2],
          ]),
        ),
        "record revision differs from the receipt",
      );
      expectUnavailable(
        r,
        "CREDIT",
        storeOf(
          r,
          fenced([
            s[0],
            { ...s[1]!, record: { ...s[1]!.record, group_sha256: "1".repeat(64) } },
            s[2],
          ]),
        ),
        "record digest differs from the receipt",
      );
      expectUnavailable(
        r,
        "CREDIT",
        storeOf(
          r,
          fenced([
            s[0],
            {
              ...s[1]!,
              record: {
                ...s[1]!.record,
                stage: { ...s[1]!.record.stage, prospective_result_id: "foreign" },
              },
            },
            s[2],
          ]),
        ),
        "a record naming a stage nothing declares",
      );
      // the control: the true fence, the true evidence
      expect(derived(frontier(r)).credited).toHaveLength(3);
    } finally {
      await r.close();
    }
  });

  it("credit may not stand ahead of work that must precede it: a later instant credited while an earlier is not, or the occurrence while another stage of its instant is not", async () => {
    const r = await laneRig({ target: 900 });
    try {
      for (let k = 0; k < 5; k++) await r.advance();
      const state = stateOf(r);
      const fence = gmWaitFenceOf(state);
      const s = fence.stages!;
      expect(s).toHaveLength(5);
      // hide one stage's credit EVERYWHERE (journal group, receipt and fence record): it is genuinely uncredited, and every later credit then stands ahead of it
      const without = (index: number) => {
        const hidden = stageIntentId(s[index]!.record.stage);
        const copy = copyWith(state, () => undefined);
        registerGmWaitFence(copy, { ...fence, stages: s.filter((_, i) => i !== index) } as any);
        return storeOf(r, copy, {
          committedGroup: (id: string) => (id === hidden ? null : r.store.committedGroup(id)),
          lookupReceipt: (id: string) => (id === hidden ? null : r.store.lookupReceipt(id)),
        });
      };
      expectUnavailable(r, "CREDIT", without(0), "the 300 stage uncredited, 600 stages credited");
      expectUnavailable(
        r,
        "CREDIT",
        without(3),
        "an economy stage uncredited, the occurrence credited",
      );
      expectUnavailable(
        r,
        "CREDIT",
        without(1),
        "a same-instant stage uncredited, the occurrence credited",
      );
      // an uncredited LAST stage is simply the frontier (the control for the above)
      const f = derived(evaluate(without(4), r.x));
      expect(f.unresolved.map(opOf)).toEqual([OPS[4]]);
      expect(f.horizon.value).toBe(600);
    } finally {
      await r.close();
    }
  });
});

describe("WAIT-4B.2a bounded cost: only the indexed due work, one exact-key lookup per declared stage, no full pass, no history scan", () => {
  it("one state read, one journal group and one receipt lookup per due stage, three custody lookups plus one per credited group in the rule-checked record (never enumerated), no fact listing, and no fence derivation pass", async () => {
    const r = await laneRig({ target: 900 });
    try {
      for (let k = 0; k < 3; k++) await r.advance();
      const calls = { state: 0, group: 0, receipt: 0, has: 0, other: [] as string[] };
      const real = r.store.ruleCheckedGroupIds!();
      // a set that answers addressed lookups only: any enumeration, size or iteration is recorded
      const checked = new Proxy(real, {
        get(target, key) {
          if (key === "has") return (id: string) => (calls.has++, target.has(id));
          calls.other.push(String(key));
          return undefined;
        },
      });
      const store = {
        canonicalState: () => (calls.state++, r.store.canonicalState!()),
        committedGroup: (id: string) => (calls.group++, r.store.committedGroup(id)),
        lookupReceipt: (id: string) => (calls.receipt++, r.store.lookupReceipt(id)),
        ruleCheckedGroupIds: () => checked,
      } as If6bFrontierStore;
      // the evaluator's store has no listing or fact access at all: it cannot scan
      expect(Object.keys(store).sort()).toEqual([
        "canonicalState",
        "committedGroup",
        "lookupReceipt",
        "ruleCheckedGroupIds",
      ]);
      const before = { ...gmWaitFenceMetrics };
      const f = derived(evaluate(store, r.x));
      expect(calls).toEqual({
        state: 1,
        group: f.due.length,
        receipt: f.due.length,
        has: 3 + f.credited.length,
        other: [],
      });
      expect(gmWaitFenceMetrics.derivations).toBe(before.derivations);
      expect(gmWaitFenceMetrics.scannedFacts).toBe(before.scannedFacts);
      expect(gmWaitFenceMetrics.rederivations).toBe(before.rederivations);
    } finally {
      await r.close();
    }
  });
});
