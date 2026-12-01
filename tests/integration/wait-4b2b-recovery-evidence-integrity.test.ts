/* eslint-disable @typescript-eslint/no-explicit-any -- the rig pokes at raw facts, stored values and the fact map */
// WAIT-4B.2b (#128) — RECOVERY EVIDENCE INTEGRITY: the IF-6b recovery frontier (R-8.2) reads ONE commit core's own evidence at ONE cut, or it reads nothing.
//
// Every scenario is a SCRIPTED TESTKIT mechanism exercise (T1, MECHANISM ONLY) over the genuine B3 Lane X IF-6b identity with its signed DISPOSABLE owner fixture, taken to OPEN through the
// real enrolment, marker and OPEN, with every stage credited by the actual owner route through the common store (the same rig as WAIT-4B.2a). Never a live GM wait, an AI GM (T2), a named
// client (T3), retained storage or a production source; H-07 is UNRUN here.
//
// What this closes. At the 4B.2a base the evaluator took four INDEPENDENT callbacks (state, journal group, receipt, rule-checked ids) and the common fence by `gmWaitFenceOf(state)`, a WeakMap that
// holds a core-carried fence and a fact-derived fallback alike. A detached COPY of the state, the store's genuine rule-checked ids and null journal results therefore answered DERIVED with ZERO
// credit and five unresolved stages for a wait that had two credits (reproduced on base 183ca8c; see the BASELINE test below, which pins what the guard prevents). The entry point now accepts only
// an opaque view minted by the commit core itself (core-evidence.ts).
//
// NOT claimed: any positive WITHDRAWN (T98/T100), World-State terminal, HELD/continuation (R-8.6), R-8.1 invoker, R-8.9 activation, new refusal predicate, owner power, persisted field, schema, writer,
// provider, live GM/client or retained storage. UNAVAILABLE is a closed diagnostic of a precondition, never zero credit and never a terminal.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { CampaignCore, type CampaignState } from "@immortalis/engine";
import {
  TEMPORAL_STATE_KEY,
  temporalGmWaitByPcKey,
  temporalGmWaitMarkerKey,
  temporalTransactionAuthorityKey,
} from "@immortalis/contracts";
import {
  gmWaitFenceMetrics,
  gmWaitFenceOf,
  registerGmWaitFence,
} from "../../packages/engine/src/gm-wait-custody.ts";
import { openCoreRecoveryEvidence } from "../../packages/engine/src/commit/campaign-core.ts";
import {
  deriveIf6bRecoveryFrontier,
  evaluateIf6bRecoveryFrontier,
  type If6bFrontierUnavailable,
  type If6bRecoveryFrontier,
} from "../../packages/engine/src/temporal/if6b-stage.ts";
import { txOf } from "./b2-support.ts";
import {
  EXPECTED_ROSTER,
  laneRig,
  snap,
  stateOf,
  type LaneRig,
} from "../support/wait-4b1-lane-rig.ts";

const SCENARIOS = [
  ["draft/primary", false, false],
  ["draft/contrary", false, true],
  ["forward/primary", true, false],
  ["forward/contrary", true, true],
] as const;

const viewOf = (r: LaneRig) => r.store.recoveryEvidence!();
const frontier = (r: LaneRig) => deriveIf6bRecoveryFrontier(viewOf(r), r.x);
const derived = (f: If6bRecoveryFrontier) => {
  if (f.status !== "DERIVED") throw new Error(`expected DERIVED, got ${JSON.stringify(f)}`);
  return f;
};
/** the opened, single-core source of the real store, for tests that corrupt exactly one member of it */
const sourceOf = (r: LaneRig) => {
  const opened = openCoreRecoveryEvidence(viewOf(r));
  if (!opened.ok) throw new Error(`expected an open view, got ${opened.failure}`);
  return opened.source;
};
const bareCopy = (state: CampaignState): CampaignState =>
  ({ ...state, facts: new Map(state.facts) }) as CampaignState;

/** a REAL core over a detached non-genesis COPY of the committed state, no history: its fence is derived from facts alone and carries no ordered interval proof */
const detachedCore = (
  r: LaneRig,
  over: Partial<ConstructorParameters<typeof CampaignCore>[0]> = {},
) => {
  const state = stateOf(r);
  const authority = state.facts.get(temporalTransactionAuthorityKey(txOf(r.x)))!;
  return new CampaignCore({
    campaignId: state.campaign_id,
    specLockSha256: r.store.lookupReceipt(authority.provenance.intent_id)!.basis.spec_lock_sha256,
    owners: new Map(),
    state: bareCopy(state),
    headSha256: r.store.head().journal_head_sha256,
    ...over,
  });
};

/** an unavailable answer moves NOTHING: no write, no clock/slot/fence/index change, no fact-wide scan or fence derivation */
const expectUnavailable = (
  r: LaneRig,
  reason: If6bFrontierUnavailable,
  run: () => If6bRecoveryFrontier,
  label: string,
) => {
  const before = snap(r);
  const m = { ...gmWaitFenceMetrics };
  const commit = vi.spyOn(r.store, "commit");
  expect(run(), label).toStrictEqual({ status: "UNAVAILABLE", reason });
  expect(snap(r), `${label}: moved something`).toEqual(before);
  expect(commit, label).not.toHaveBeenCalled();
  expect(gmWaitFenceMetrics.derivations, `${label}: a derivation pass ran`).toBe(m.derivations);
  expect(gmWaitFenceMetrics.scannedFacts, `${label}: facts were scanned`).toBe(m.scannedFacts);
  commit.mockRestore();
};

describe("WAIT-4B.2b BASELINE: what the same-core guard prevents (the base defect, executed against the validated logic with NO guard)", () => {
  it("a detached copy of the state, its pre-cached fact-derived fence, the store's genuine checked ids and null journal results answer ZERO credit for a wait that has credits", async () => {
    const r = await laneRig({ target: 900 });
    try {
      await r.advance();
      await r.advance();
      const truth = derived(frontier(r));
      expect(truth.credited).toHaveLength(2);

      const copy = bareCopy(stateOf(r));
      // the pre-cached fact-derived fence: it shows the wait ACTIVE and carries no stage records, exactly as a carried fence with zero credits would
      const pre = gmWaitFenceOf(copy);
      expect(pre.active?.x).toBe(r.x);
      expect(pre.stages).toBeUndefined();
      const mixed = {
        state: copy,
        get fence() {
          return gmWaitFenceOf(copy);
        },
        committedGroup: () => null,
        lookupReceipt: () => null,
        ruleCheckedGroupIds: () => r.store.ruleCheckedGroupIds!(),
      };
      // WITHOUT the guard (the validated logic handed the mixed source directly) the false answer is DERIVED, zero credit, every due stage unresolved: the defect the base had
      const falsified = derived(evaluateIf6bRecoveryFrontier(mixed as any, r.x));
      expect(falsified.credited).toHaveLength(0);
      expect(falsified.unresolved).toHaveLength(EXPECTED_ROSTER.length);
      // WITH the guard the same pieces cannot reach the evaluator at all: the entry point refuses the bundle, a copy of a view, and every look-alike of one
      expectUnavailable(
        r,
        "EVIDENCE_SOURCE",
        () => deriveIf6bRecoveryFrontier(mixed as any, r.x),
        "structural bundle",
      );
    } finally {
      await r.close();
    }
  });
});

describe("WAIT-4B.2b only a view minted by the commit core is a source", () => {
  it("a missing, structural, copied, prototyped, proxied or cloned view is refused before anything is read", async () => {
    const r = await laneRig({ target: 900 });
    try {
      await r.advance();
      const view = viewOf(r) as any;
      const looksLike = {
        undefined: undefined,
        null: null,
        "a string": "view",
        "an empty object": {},
        "the state itself": stateOf(r),
        "the store": r.store,
        "a spread copy of the view": { ...view },
        "an object inheriting the view": Object.create(view),
        "a proxy of the view": new Proxy(view, {}),
        "a JSON clone of the view": JSON.parse(JSON.stringify(view ?? {})),
        "callbacks with a genuine state and lookups": {
          canonicalState: () => stateOf(r),
          committedGroup: (id: string) => r.store.committedGroup(id),
          lookupReceipt: (id: string) => r.store.lookupReceipt(id),
          ruleCheckedGroupIds: () => r.store.ruleCheckedGroupIds!(),
        },
      };
      for (const [label, v] of Object.entries(looksLike))
        expectUnavailable(
          r,
          "EVIDENCE_SOURCE",
          () => deriveIf6bRecoveryFrontier(v as any, r.x),
          label,
        );
      // the view is frozen and exposes nothing: no state, no fence, no writer, no lookup to take hold of
      expect(Object.isFrozen(view)).toBe(true);
      expect(Reflect.ownKeys(view)).toEqual([]);
      for (const name of [
        "state",
        "fence",
        "commit",
        "canonicalState",
        "committedGroup",
        "lookupReceipt",
      ])
        expect(view[name], name).toBeUndefined();
      // control: the authentic view of the same store answers
      expect(derived(frontier(r)).credited).toHaveLength(1);
    } finally {
      await r.close();
    }
  });

  it("registration is confined to core issuance: no runtime export can issue a view, a view's constructor refuses outside the core, and the issuing method takes nothing from a caller", async () => {
    const r = await laneRig({ target: 900 });
    try {
      await r.advance();
      await r.advance();
      const truth = derived(frontier(r));
      const state = stateOf(r);
      const mixed = {
        state: bareCopy(state),
        get fence() {
          return gmWaitFenceOf(this.state);
        },
        committedGroup: () => null,
        lookupReceipt: () => null,
        ruleCheckedGroupIds: () => r.store.ruleCheckedGroupIds!(),
      };
      // the exact BASELINE source, offered to the entry point by every route a caller has: it is refused as a foreign source, never read
      const open = () => ({ ok: true, source: mixed });
      const view = viewOf(r) as any;
      const Ctor = Object.getPrototypeOf(view).constructor;
      const routes: [string, any][] = [
        ["the source itself", mixed],
        ["an opening result", open()],
        ["an opening closure", open],
        ["a view-shaped object holding the closure", { open }],
        ["an object inheriting a genuine view", Object.assign(Object.create(view), { open })],
      ];
      for (const [label, v] of routes)
        expectUnavailable(r, "EVIDENCE_SOURCE", () => deriveIf6bRecoveryFrontier(v, r.x), label);
      // the module that holds the view types has no runtime export at all: there is no mint, register or open function to call
      const evidenceModule = await import("../../packages/engine/src/core-evidence.ts");
      expect(Object.keys(evidenceModule)).toEqual([]);
      // the only class that can issue a view refuses to be constructed by anyone but the core, however it is reached
      expect(() => new Ctor(open)).toThrow(/only by the commit core/);
      expect(() => Reflect.construct(Ctor, [open])).toThrow(/only by the commit core/);
      const forged = Object.create(Ctor.prototype);
      expect(openCoreRecoveryEvidence(forged)).toEqual({ ok: false, failure: "FOREIGN" });
      expect(Ctor.read).toBeUndefined();
      expectUnavailable(
        r,
        "EVIDENCE_SOURCE",
        () => deriveIf6bRecoveryFrontier(forged, r.x),
        "a prototype-only forgery",
      );
      // the issuing method takes nothing from a caller: a guard and a rule-checked set offered to it change no byte of what the view reads
      const lens = {
        guard: () => ({ group: "substituted" }),
        ruleChecked: () => new Set<string>(),
      };
      const lensed = (r.store.recoveryEvidence as any).call(r.store, lens);
      expect(derived(deriveIf6bRecoveryFrontier(lensed, r.x))).toEqual(truth);
      const issued = openCoreRecoveryEvidence(lensed);
      expect(issued.ok).toBe(true);
      const intent = truth.credited[0]!.intentId;
      if (issued.ok) {
        expect(issued.source.committedGroup(intent)).toBe(r.store.committedGroup(intent));
        expect(issued.source.lookupReceipt(intent)).toBe(r.store.lookupReceipt(intent));
        expect(issued.source.ruleCheckedGroupIds().has(truth.credited[0]!.groupId)).toBe(true);
      }
    } finally {
      await r.close();
    }
  });

  it("the branded reader is a module-private binding: reaching the class through a genuine view offers no reader to replace, and replacement attempts change nothing (real signed OPEN, two actual credits)", async () => {
    const r = await laneRig({ target: 900 });
    try {
      await r.advance();
      await r.advance();
      const truth = derived(frontier(r));
      expect(truth.credited).toHaveLength(2);
      const mixed = {
        state: bareCopy(stateOf(r)),
        get fence() {
          return gmWaitFenceOf(this.state);
        },
        committedGroup: () => null,
        lookupReceipt: () => null,
        ruleCheckedGroupIds: () => r.store.ruleCheckedGroupIds!(),
      };
      const view = viewOf(r) as any;
      const Ctor = Object.getPrototypeOf(view).constructor;
      // the exposed class has no reader at all: only the language-defined members
      expect(
        Object.getOwnPropertyNames(Ctor).filter(
          (n) => !["length", "name", "prototype"].includes(n),
        ),
      ).toEqual([]);
      const forgedReader = () => ({ ok: true, source: mixed });
      const attempts: (() => unknown)[] = [
        () => ((Ctor as any).read = forgedReader),
        () => Object.defineProperty(Ctor, "read", { value: forgedReader, configurable: true }),
        () => ((Ctor as any).open = forgedReader),
        () => ((Ctor.prototype as any).read = forgedReader),
        () => ((Ctor.prototype as any).open = forgedReader),
      ];
      try {
        for (const attempt of attempts) {
          try {
            attempt();
          } catch {
            /* a refused replacement is as good as a harmless one */
          }
        }
        // whether or not any replacement took, the entry never consults it: the exact baseline bundle is refused, never a false zero, and the authentic view is exact
        expectUnavailable(
          r,
          "EVIDENCE_SOURCE",
          () => deriveIf6bRecoveryFrontier(mixed as any, r.x),
          "baseline bundle after reader replacement",
        );
        expectUnavailable(
          r,
          "EVIDENCE_SOURCE",
          () => deriveIf6bRecoveryFrontier({ open: forgedReader } as any, r.x),
          "view-shaped object after reader replacement",
        );
        expect(derived(deriveIf6bRecoveryFrontier(view, r.x))).toEqual(truth);
        expect(derived(frontier(r))).toEqual(truth);
      } finally {
        for (const key of ["read", "open"]) {
          delete (Ctor as any)[key];
          delete (Ctor.prototype as any)[key];
        }
      }
    } finally {
      await r.close();
    }
  });

  it("substituting the core's public lookup methods after a genuine view exists, or before one is issued, cannot change what the view reads (real core, signed OPEN, two actual credits)", async () => {
    const r = await laneRig({ target: 900 });
    try {
      await r.advance();
      await r.advance();
      const truth = derived(frontier(r));
      expect(truth.credited).toHaveLength(2);
      const before = viewOf(r);
      // ordinary instance/subclass dispatch on the real CampaignCore: every public evidence method answers "nothing happened"
      const proto = CampaignCore.prototype as any;
      const saved = {
        lookupGroup: proto.lookupGroup,
        lookupReceipt: proto.lookupReceipt,
        ruleCheckedGroupIds: proto.ruleCheckedGroupIds,
      };
      proto.lookupGroup = () => null;
      proto.lookupReceipt = () => null;
      proto.ruleCheckedGroupIds = () => new Set<string>();
      try {
        const after = viewOf(r);
        expect(derived(deriveIf6bRecoveryFrontier(before, r.x))).toEqual(truth);
        expect(derived(deriveIf6bRecoveryFrontier(after, r.x))).toEqual(truth);
      } finally {
        Object.assign(proto, saved);
      }
      // restored: the public methods answer again, and the view is unchanged
      expect(derived(frontier(r))).toEqual(truth);
      expect(r.store.lookupReceipt(truth.credited[0]!.intentId)).not.toBeNull();
    } finally {
      await r.close();
    }
  });

  it("the frontier has no fact-derived fence fallback", () => {
    const stage = readFileSync(
      new URL("../../packages/engine/src/temporal/if6b-stage.ts", import.meta.url),
      "utf8",
    );
    const body = stage.slice(stage.indexOf("export function evaluateIf6bRecoveryFrontier("));
    expect(body.includes("gmWaitFenceOf(")).toBe(false);
    expect(body.includes("deriveGmWaitFence(")).toBe(false);
  });

  it("a store that gives no view gives the frontier nothing", async () => {
    const r = await laneRig({ target: 900 });
    try {
      expectUnavailable(
        r,
        "EVIDENCE_SOURCE",
        () => deriveIf6bRecoveryFrontier(undefined as any, r.x),
        "no view",
      );
    } finally {
      await r.close();
    }
  });
});

describe("WAIT-4B.2b the valid same-core frontier: zero, partial and complete credit, both Economy classes, primary and the actual World-State contrary, retry and cold strict replay", () => {
  it.each(SCENARIOS)(
    "%s: at every credited count the entry point derives exactly the due, credited, U and f the owner route's own next stage names, and writes nothing",
    async (name, forward, revoke) => {
      const r = await laneRig({ target: 900, forward, revoke });
      try {
        const commit = vi.spyOn(r.store, "commit");
        for (let k = 0; k <= EXPECTED_ROSTER.length; k++) {
          const before = snap(r);
          const m = { ...gmWaitFenceMetrics };
          const f = derived(frontier(r));
          expect(
            f.due.map((s) => s.at.value),
            `${name} k=${k}`,
          ).toEqual(EXPECTED_ROSTER.map(([at]) => at));
          expect(f.credited, `${name} k=${k}`).toHaveLength(k);
          expect(f.unresolved, `${name} k=${k}`).toHaveLength(EXPECTED_ROSTER.length - k);
          // the view's evidence is the core's own: a repeat is identical, and no fence derivation or fact scan is added
          expect(derived(frontier(r))).toEqual(f);
          expect(gmWaitFenceMetrics.derivations).toBe(m.derivations);
          expect(gmWaitFenceMetrics.scannedFacts).toBe(m.scannedFacts);
          expect(snap(r), `${name} k=${k}`).toEqual(before);
          expect(commit).not.toHaveBeenCalled();
          if (k < EXPECTED_ROSTER.length) {
            const next = await (async () => {
              commit.mockRestore();
              const res = await r.advance();
              vi.spyOn(r.store, "commit");
              return res;
            })();
            expect(next, `${name} k=${k}`).toMatchObject({
              status: "STAGE",
              stage: f.frontier!.stage,
            });
          }
        }
        // complete credit: nothing unresolved, no frontier, and it is not a terminal or a refusal
        const done = derived(frontier(r));
        expect(done.unresolved).toEqual([]);
        expect(done.frontier).toBeNull();
        expect(done.credited.some((c) => c.occurrence)).toBe(!revoke);
      } finally {
        await r.close();
      }
    },
  );

  it.each([[false], [true]] as const)(
    "(forward=%s) partially credited: a cold reopen under the strict audit replay carries the very same frontier through the fresh core's own view, and the pre-reopen view is a different core's cut",
    async (forward) => {
      const r = await laneRig({ target: 900, forward });
      try {
        await r.advance();
        await r.advance();
        const first = derived(frontier(r));
        await r.reopen(true);
        const second = derived(frontier(r));
        expect(second).toEqual(first);
        expect(second.credited).toHaveLength(2);
        expect(await r.advance()).toMatchObject({ status: "STAGE", stage: first.frontier!.stage });
      } finally {
        await r.close();
      }
    },
  );

  it("a plain cold reopen (a checkpoint holding an ACTIVE interval) has no ordered interval proof: the frontier is unavailable, never zero credit", async () => {
    const r = await laneRig({ target: 900 });
    try {
      await r.advance();
      await r.advance();
      await r.reopen(false);
      const f = frontier(r);
      // either the reopen replayed strictly (then the answer is the exact frontier) or it reused a checkpoint (then the interval is unproved); NEVER an empty or zero-credit answer
      if (f.status === "DERIVED") expect(f.credited).toHaveLength(2);
      else expect(["FENCE", "UNQUALIFIED"]).toContain(f.reason);
    } finally {
      await r.close();
    }
  });
});

describe("WAIT-4B.2b stale, detached, cross-core and mixed evidence is refused before absent credit is interpreted", () => {
  it("a view is bound to its cut: after the core adopts another entry the old view is STALE and the new one is exact", async () => {
    const r = await laneRig({ target: 900 });
    try {
      await r.advance();
      const old = viewOf(r);
      expect(derived(deriveIf6bRecoveryFrontier(old, r.x)).credited).toHaveLength(1);
      await r.advance(); // state adoption
      expectUnavailable(
        r,
        "STALE",
        () => deriveIf6bRecoveryFrontier(old, r.x),
        "view minted before the adoption",
      );
      expect(derived(frontier(r)).credited).toHaveLength(2);
      // the stale view never reads zero, partial or complete credit: its single answer is the closed diagnostic
      expect(openCoreRecoveryEvidence(old)).toEqual({ ok: false, failure: "STALE" });
    } finally {
      await r.close();
    }
  });

  it("a real core over a detached, non-genesis COPY of the state is DETACHED: no interval proof, even with a registered carried-looking fence and a genuine copy of every rule-checked id", async () => {
    const r = await laneRig({ target: 900 });
    try {
      await r.advance();
      await r.advance();
      const state = stateOf(r);
      const core = detachedCore(r);
      // the copied registration: the TRUE fence, with its true stage records, registered on the detached state
      registerGmWaitFence(core.state, { ...gmWaitFenceOf(state), revision: state.revision });
      expect(gmWaitFenceOf(core.state).stages).toHaveLength(2);
      expect(openCoreRecoveryEvidence(core.recoveryEvidence())).toEqual({
        ok: false,
        failure: "DETACHED",
      });
      expectUnavailable(
        r,
        "UNQUALIFIED",
        () => deriveIf6bRecoveryFrontier(core.recoveryEvidence(), r.x),
        "detached core, copied registration",
      );
      // caller-supplied checkpoint history cannot buy the proof: a core cannot authenticate it, so a history-seeded core is DETACHED, whatever the history says
      const history = (checked: boolean, mirror: boolean) => ({
        byIntent: (id: string) =>
          mirror
            ? { group: r.store.committedGroup(id)!, receipt: r.store.lookupReceipt(id)! }
            : null,
        byGroup: (id: string) => {
          const g = mirror ? r.store.committedGroupById!(id) : null;
          return g ? { group: g, receipt: r.store.lookupReceipt(g.intent_id)! } : null;
        },
        ruleChecked: () => checked,
        checkedIds: () => [] as string[],
      });
      for (const [label, h] of [
        ["empty history", history(false, false)],
        ["history claiming every group rule-checked", history(true, false)],
        ["history mirroring the real store's exact lookups and checked ids", history(true, true)],
      ] as const) {
        const seeded = detachedCore(r, { history: h });
        expect(openCoreRecoveryEvidence(seeded.recoveryEvidence()), label).toEqual({
          ok: false,
          failure: "DETACHED",
        });
        expectUnavailable(
          r,
          "UNQUALIFIED",
          () => deriveIf6bRecoveryFrontier(seeded.recoveryEvidence(), r.x),
          label,
        );
      }
      // nor does adoption confer it: adopting a real entry onto a detached core leaves it DETACHED
      const adopter = detachedCore(r, { history: history(true, true) });
      const credited = derived(frontier(r)).credited;
      const entry = {
        revision: state.revision + 1,
        prev_sha256: "0".repeat(64),
        group: r.store.committedGroup(credited[1]!.intentId)!,
        receipt: r.store.lookupReceipt(credited[1]!.intentId)!,
        entry_sha256: "0".repeat(64),
      } as any;
      adopter.adopt(entry, { ...state, revision: state.revision + 1, facts: new Map(state.facts) });
      expect(openCoreRecoveryEvidence(adopter.recoveryEvidence())).toEqual({
        ok: false,
        failure: "DETACHED",
      });
      // a core seeded from a non-empty state at revision 0 is not genesis either
      const forgedGenesis = detachedCore(r, { state: { ...bareCopy(state), revision: 0 } as any });
      expect(openCoreRecoveryEvidence(forgedGenesis.recoveryEvidence())).toEqual({
        ok: false,
        failure: "DETACHED",
      });
    } finally {
      await r.close();
    }
  });

  it("a checkpoint core holding an ACTIVE interval has no ordered interval proof: its fence is HELD and its view is DETACHED, so the frontier is unavailable, not zero credit", async () => {
    const r = await laneRig({ target: 900 });
    try {
      await r.advance();
      const checkpoint = detachedCore(r, {
        history: {
          byIntent: () => null,
          byGroup: () => null,
          ruleChecked: () => true,
          checkedIds: () => [],
        },
      });
      expect(checkpoint.gmWaitFence.unknown).not.toBeNull();
      expectUnavailable(
        r,
        "UNQUALIFIED",
        () => deriveIf6bRecoveryFrontier(checkpoint.recoveryEvidence(), r.x),
        "checkpoint without ordered interval proof",
      );
    } finally {
      await r.close();
    }
  });

  it("two different cores under the same campaign and revision are two different views: each answers only from its own history, and one's lookups can never complete the other's frontier", async () => {
    const a = await laneRig({ target: 900 });
    const b = await laneRig({ target: 900 });
    try {
      expect(a.store.head().campaign_id).toBe(b.store.head().campaign_id);
      await a.advance();
      await a.advance();
      await b.advance();
      await b.advance();
      expect(a.store.head().revision).toBe(b.store.head().revision);
      expect(a.store.head().journal_head_sha256).not.toBe(b.store.head().journal_head_sha256);
      const fa = derived(frontier(a));
      const fb = derived(frontier(b));
      expect(fa.credited.map((c) => c.groupSha256)).not.toEqual(
        fb.credited.map((c) => c.groupSha256),
      );
      // a view cannot be re-pointed: each answers from its own core
      expect(derived(deriveIf6bRecoveryFrontier(viewOf(a), a.x))).toEqual(fa);
      // mixing is possible only by hand-building a source: the validated logic refuses it (B's journal for A's state, A's journal for B's state)
      const sa = sourceOf(a);
      const sb = sourceOf(b);
      const mixes: [string, any][] = [
        [
          "A state with B journal groups",
          { ...sa, committedGroup: sb.committedGroup, lookupReceipt: sb.lookupReceipt },
        ],
        ["A state with B receipts only", { ...sa, lookupReceipt: sb.lookupReceipt }],
        // (a rule-checked set is a set of group IDENTITIES, and the two rigs were observed to hold the same group identities here, so swapping it is not a mix a value
        // check can see; it is excluded here and cannot occur through the entry point, whose view carries the one core's own record)
        ["B state with A fence", { ...sb, fence: sa.fence }],
      ];
      for (const [label, src] of mixes) {
        const res = evaluateIf6bRecoveryFrontier(src, a.x);
        expect(res.status, label).toBe("UNAVAILABLE");
      }
    } finally {
      await a.close();
      await b.close();
    }
  });

  it("substituted checked ids, group or receipt, and a missing ordered interval record, are unavailable and never zero credit or terminal", async () => {
    const r = await laneRig({ target: 900 });
    try {
      await r.advance();
      await r.advance();
      const s = sourceOf(r);
      const credited = derived(frontier(r)).credited;
      const otherIntent = credited[1]!.intentId;
      const firstIntent = credited[0]!.intentId;
      const cases: [string, any, If6bFrontierUnavailable][] = [
        ["every journal group absent (null)", { ...s, committedGroup: () => null }, "CREDIT"],
        ["every receipt absent (null)", { ...s, lookupReceipt: () => null }, "CREDIT"],
        [
          "both absent while the fence carries the stages",
          { ...s, committedGroup: () => null, lookupReceipt: () => null },
          "CREDIT",
        ],
        [
          "a substituted group (the second stage's group under the first stage's intent)",
          {
            ...s,
            committedGroup: (i: string) => s.committedGroup(i === firstIntent ? otherIntent : i),
          },
          "CREDIT",
        ],
        [
          "a substituted receipt",
          {
            ...s,
            lookupReceipt: (i: string) => s.lookupReceipt(i === firstIntent ? otherIntent : i),
          },
          "CREDIT",
        ],
        [
          "the checked ids hide the first credited group",
          {
            ...s,
            ruleCheckedGroupIds: () => ({
              has: (id: string) => id !== credited[0]!.groupId && s.ruleCheckedGroupIds().has(id),
            }),
          },
          "CREDIT",
        ],
        [
          "a fence with the ordered interval records removed",
          { ...s, fence: { ...s.fence, stages: undefined } },
          "CREDIT",
        ],
        [
          "a fence of another revision",
          { ...s, fence: { ...s.fence, revision: s.state.revision + 1 } },
          "STALE",
        ],
        [
          "a fence of another campaign",
          { ...s, fence: { ...s.fence, campaign: "another-campaign" } },
          "STALE",
        ],
      ];
      for (const [label, src, reason] of cases)
        expectUnavailable(r, reason, () => evaluateIf6bRecoveryFrontier(src, r.x), label);
      // the control: the untouched opened source is the exact two-credit frontier
      expect(derived(evaluateIf6bRecoveryFrontier(s, r.x)).credited).toHaveLength(2);
    } finally {
      await r.close();
    }
  });

  it("the cost of the entry point is the cost of the evaluation: no fact listing, no fence derivation, no history enumeration, no extra journal lookups beyond one group and one receipt per due stage", async () => {
    const r = await laneRig({ target: 900 });
    try {
      await r.advance();
      await r.advance();
      const s = sourceOf(r);
      const calls = { group: 0, receipt: 0, enumerated: 0 };
      const counted = {
        ...s,
        committedGroup: (i: string) => (calls.group++, s.committedGroup(i)),
        lookupReceipt: (i: string) => (calls.receipt++, s.lookupReceipt(i)),
        ruleCheckedGroupIds: () => {
          const real: any = s.ruleCheckedGroupIds();
          return {
            has: (id: string) => real.has(id),
            get size() {
              calls.enumerated++;
              return real.size;
            },
            values() {
              calls.enumerated++;
              return real.values();
            },
            [Symbol.iterator]() {
              calls.enumerated++;
              return real[Symbol.iterator]();
            },
          };
        },
      };
      const list = vi.spyOn(r.store, "listFacts");
      const m = { ...gmWaitFenceMetrics };
      derived(evaluateIf6bRecoveryFrontier(counted as any, r.x));
      // one group and one receipt lookup per due stage (the cue's occurrence stage once more for the horizon), never more
      expect(calls.group).toBeLessThanOrEqual(EXPECTED_ROSTER.length + 1);
      expect(calls.receipt).toBe(calls.group);
      expect(calls.enumerated).toBe(0);
      expect(list).not.toHaveBeenCalled();
      expect(gmWaitFenceMetrics.derivations).toBe(m.derivations);
      expect(gmWaitFenceMetrics.scannedFacts).toBe(m.scannedFacts);
      list.mockRestore();
      // the view itself reads nothing until opened, and a stale open reads no fact at all
      const old = viewOf(r);
      await r.advance();
      const before = { ...gmWaitFenceMetrics };
      expect(openCoreRecoveryEvidence(old)).toEqual({ ok: false, failure: "STALE" });
      expect(gmWaitFenceMetrics).toEqual(before);
      // and the clock fact is untouched by every read above
      expect(r.store.getFact(TEMPORAL_STATE_KEY)).toBeDefined();
      expect(
        [temporalGmWaitMarkerKey(r.x), temporalGmWaitByPcKey(r.pc)].every((k) =>
          r.store.getFact(k),
        ),
      ).toBe(true);
    } finally {
      await r.close();
    }
  });
});
