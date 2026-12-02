/* eslint-disable @typescript-eslint/no-explicit-any -- the rig pokes at raw journal entries, manifests and the opened evidence source */
// WAIT-4B.2d (#128) — FRESH POST-CHECKPOINT INTERVAL PROOF. SCRIPTED TESTKIT MECHANISM (T1, MECHANISM ONLY): never a live GM wait, an AI GM (T2), a named client (T3), retained storage, a
// retained provider or H-07 (UNRUN here). The rig is the genuine B3 Lane X IF-6b identity with its signed DISPOSABLE owner fixture taken to OPEN through the real enrolment, marker and OPEN
// and credited stage by stage through the actual owner route (the WAIT-4B.1/4B.2b/4B.2c rig); unrelated canonical world publications reach a REAL non-genesis checkpoint (revision 128, 256)
// BEFORE the wait, and the campaign is then reopened the ordinary way, so the wait is begun on a core seeded from that verified checkpoint.
//
// What it shows: a wait wholly begun AFTER an ordinarily verified, same-policy, inactive checkpoint is proved by the ISOLATED, nonwriting fresh-interval view
// (`store.freshIntervalEvidence()` + `deriveIf6bFreshIntervalFrontier`): exact due/credited/U/f, group hashes and receipts equal to an independent strict replay of the SAME bytes, at zero,
// partial (including inside the same-instant group) and complete credit, for both Economy classes and the primary and actual World-State contrary branch. The PUBLIC recovery frontier and
// view are UNCHANGED: every seeded core is still DETACHED/UNQUALIFIED there (and the accepted WAIT-4B.2c file passes untouched). No runtime consumer, invoker, trust grant, writer, persisted
// format, automatic audit, activation or source change exists, and nothing here claims bounded ORDINARY reopen (a pre-existing cost HOLD, reported separately in the COST test).
import { readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  CampaignCore,
  CanonicalCampaign,
  emptyState,
  entryHash,
  sha256Canonical,
  type CampaignState,
} from "@immortalis/engine";
import { OWNER_TEMPORAL_KERNEL, temporalGmWaitMarkerKey } from "@immortalis/contracts";
import { gmWaitFenceMetrics } from "../../packages/engine/src/gm-wait-custody.ts";
import { gmWaitX } from "../../packages/engine/src/gm-wait-identity.ts";
import {
  openCoreFreshIntervalEvidence,
  openCoreRecoveryEvidence,
} from "../../packages/engine/src/commit/campaign-core.ts";
import { issueVerifiedCheckpointSeed } from "../../packages/engine/src/commit/verified-seed.ts";
import { advanceWorkshopWaitStage } from "../../packages/engine/src/owners/workshop/lane-x.ts";
import { nodeFs, type FsOps } from "../../packages/engine/src/persistence/fs-ops.ts";
import {
  deriveIf6bFreshIntervalFrontier,
  deriveIf6bRecoveryFrontier,
  evaluateIf6bRecoveryFrontier,
  type If6bFrontierUnavailable,
  type If6bRecoveryFrontier,
} from "../../packages/engine/src/temporal/if6b-stage.ts";
import { journalOf, manifestOf, txOf } from "./b2-support.ts";
import {
  EXPECTED_ROSTER,
  copyWith,
  laneRig,
  snap,
  type LaneRig,
} from "../support/wait-4b1-lane-rig.ts";
import { copyDir as tempCopy } from "../support/tmp.ts";

const SCENARIOS = [
  ["draft/primary", false, false],
  ["draft/contrary", false, true],
  ["forward/primary", true, false],
  ["forward/contrary", true, true],
] as const;
const N = EXPECTED_ROSTER.length;

// ---------------------------------------------------------------------------------------------------------------------------
// helpers

const publicViewOf = (r: LaneRig) => r.store.recoveryEvidence!();
const freshViewOf = (r: LaneRig) => r.store.freshIntervalEvidence!();
const publicFrontier = (r: LaneRig) => deriveIf6bRecoveryFrontier(publicViewOf(r), r.x);
const freshFrontier = (r: LaneRig) => deriveIf6bFreshIntervalFrontier(freshViewOf(r), r.x);
const derived = (f: If6bRecoveryFrontier) => {
  if (f.status !== "DERIVED") throw new Error(`expected DERIVED, got ${JSON.stringify(f)}`);
  return f;
};
const sha = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
const journalSha = (dir: string) => sha(join(dir, "journal.jsonl"));
const headOf = (dir: string) => manifestOf(dir).head;
const checkpointOf = (dir: string) => headOf(dir).checkpoint.revision as number;

/** the OWNER stage groups the owner route actually committed under this X, read from the DURABLE journal, independent of every evaluator */
const committedStages = (r: LaneRig, dir = r.dir) =>
  journalOf(dir).filter(
    (e) => e.group.cause === `transaction:${txOf(r.x)}` && e.group.owner !== OWNER_TEMPORAL_KERNEL,
  );
const truthOf = (r: LaneRig, dir = r.dir) =>
  committedStages(r, dir).map((e) => ({
    groupId: e.group.group_id,
    intentId: e.group.intent_id,
    revision: e.revision,
    groupSha256: sha256Canonical(e.group),
    receipt: e.receipt,
  }));
const markerRevision = (r: LaneRig) =>
  journalOf(r.dir).find((e) => e.group.writes.some((w) => w.key === temporalGmWaitMarkerKey(r.x)))!
    .revision;

const closedCopy = async (r: LaneRig) => {
  await r.active.close();
  return tempCopy(r.dir);
};
const openCopy = async (dir: string, r: LaneRig, o: { audit?: boolean; fs?: FsOps } = {}) =>
  CanonicalCampaign.open(dir, {
    ...(o.audit ? { audit: true as const } : {}),
    testkitFixtureAdmission: r.h.admission,
    ...(o.fs ? { fs: o.fs } : {}),
  });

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

/** the exact frontier a wait with `k` of the roster credited must answer, judged from the DURABLE journal and the roster, never from the evaluator under test */
function expectExactFrontier(f: If6bRecoveryFrontier, r: LaneRig, k: number, label: string) {
  const d = derived(f);
  expect(d.x, label).toBe(r.x);
  expect(
    d.due.map((s) => s.at.value),
    label,
  ).toEqual(EXPECTED_ROSTER.map(([at]) => at));
  expect(d.credited, label).toHaveLength(k);
  expect(d.unresolved, label).toHaveLength(N - k);
  const truth = truthOf(r);
  expect(truth, `${label}: the journal holds exactly the credited stages`).toHaveLength(k);
  expect(
    d.credited.map(({ groupId, intentId, revision, groupSha256 }) => ({
      groupId,
      intentId,
      revision,
      groupSha256,
    })),
    label,
  ).toEqual(
    truth.map(({ groupId, intentId, revision, groupSha256 }) => ({
      groupId,
      intentId,
      revision,
      groupSha256,
    })),
  );
  if (k < N) expect(d.frontier, label).toStrictEqual(d.unresolved[0]);
  else expect(d.frontier, label).toBeNull();
  return d;
}

/** a byte-counting filesystem: deterministic read counters (journal bytes/calls, everything else — the history index — separately) */
function countingFs() {
  const c = { journalBytes: 0, journalCalls: 0, otherBytes: 0, otherCalls: 0 };
  const tally = (path: string, n: number) => {
    if (path.endsWith("journal.jsonl")) {
      c.journalBytes += n;
      c.journalCalls++;
    } else {
      c.otherBytes += n;
      c.otherCalls++;
    }
  };
  const fs: FsOps = {
    ...nodeFs,
    readFile: async (p) => {
      const b = await nodeFs.readFile(p);
      tally(p, b.length);
      return b;
    },
    readRange: async (p, o, l) => {
      const b = await nodeFs.readRange(p, o, l);
      tally(p, b.length);
      return b;
    },
    readRangeSync: (p, o, l) => {
      const b = nodeFs.readRangeSync(p, o, l);
      tally(p, b.length);
      return b;
    },
  };
  return { fs, c };
}

// ---------------------------------------------------------------------------------------------------------------------------

describe("WAIT-4B.2d BASELINE (exact main behaviour, preserved): a wait begun after an ordinary warm checkpoint seed is DETACHED on the PUBLIC recovery path", () => {
  it("revision-128 checkpoint holds no wait; the wait's marker, OPEN and stages are all after it; the public view is DETACHED and the public frontier UNQUALIFIED at zero credit", async () => {
    const r = await laneRig({ target: 900, pad: [128] });
    try {
      expect(checkpointOf(r.dir)).toBe(128);
      expect(markerRevision(r)).toBeGreaterThan(128);
      const seed = JSON.parse(readFileSync(join(r.dir, headOf(r.dir).state_file), "utf8"));
      expect(JSON.stringify(seed)).not.toContain(r.x);
      expect(openCoreRecoveryEvidence(publicViewOf(r))).toStrictEqual({
        ok: false,
        failure: "DETACHED",
      });
      expectUnavailable(r, "UNQUALIFIED", () => publicFrontier(r), "public, zero credit");
    } finally {
      await r.close();
    }
  });
});

describe("WAIT-4B.2d the fresh post-checkpoint interval proof: exact, nonwriting, equal to an independent strict replay of the same bytes", () => {
  it.each(SCENARIOS)(
    "%s: zero, partial (incl. inside the same-instant group) and complete credit on the live warm core, and on a plain cold reopen (tail replay); equal to the strict audit replay; public path unchanged",
    async (name, forward, revoke) => {
      const r = await laneRig({ target: 900, forward, revoke, pad: [128] });
      try {
        const cp = checkpointOf(r.dir);
        expect(cp, "a genuine non-genesis checkpoint seeds the core").toBe(128);
        expect(markerRevision(r), "marker is wholly after the seed").toBeGreaterThan(cp);
        for (let k = 0; k <= N; k++) {
          const label = `${name} k=${k}`;
          // 1. the live warm core: the public path is unchanged (never DERIVED), the isolated fresh proof is exact, and neither moves anything
          expect(openCoreRecoveryEvidence(publicViewOf(r)), label).toStrictEqual({
            ok: false,
            failure: "DETACHED",
          });
          expectUnavailable(r, "UNQUALIFIED", () => publicFrontier(r), `${label} public`);
          const before = snap(r);
          const m = { ...gmWaitFenceMetrics };
          const commit = vi.spyOn(r.store, "commit");
          const fresh = expectExactFrontier(freshFrontier(r), r, k, `${label}: fresh live`);
          expect(snap(r), `${label}: the proof moved something`).toEqual(before);
          expect(commit, label).not.toHaveBeenCalled();
          expect(gmWaitFenceMetrics.derivations, `${label}: a fence derivation ran`).toBe(
            m.derivations,
          );
          expect(gmWaitFenceMetrics.scannedFacts, `${label}: facts were scanned`).toBe(
            m.scannedFacts,
          );
          commit.mockRestore();
          // every credited stage is after the seed: the interval is wholly fresh
          for (const c of fresh.credited) expect(c.revision, label).toBeGreaterThan(cp);

          if (k === 0 || k === 2 || k === 3 || k === N) {
            const original = journalSha(r.dir);
            const dir = await closedCopy(r);
            // 2. a plain cold reopen of the same bytes (checkpoint seed + tail replay) proves the same interval
            const plain = await openCopy(dir, r);
            if (!plain.ok) throw new Error(`${label}: plain ${JSON.stringify(plain.error)}`);
            let freshCold: If6bRecoveryFrontier;
            try {
              expect(
                deriveIf6bRecoveryFrontier(plain.value.store.recoveryEvidence!(), r.x),
                `${label}: public cold`,
              ).toStrictEqual({ status: "UNAVAILABLE", reason: "UNQUALIFIED" });
              freshCold = deriveIf6bFreshIntervalFrontier(
                plain.value.store.freshIntervalEvidence!(),
                r.x,
              );
            } finally {
              await plain.value.close();
            }
            expect(freshCold, `${label}: cold fresh equals live fresh`).toEqual(fresh);
            // 3. the independent strict replay of the SAME bytes (the existing audit path) answers the identical frontier, hashes and receipts
            const audit = await openCopy(dir, r, { audit: true });
            if (!audit.ok) throw new Error(`${label}: audit ${JSON.stringify(audit.error)}`);
            try {
              const strict = expectExactFrontier(
                deriveIf6bRecoveryFrontier(audit.value.store.recoveryEvidence!(), r.x),
                { ...r, store: audit.value.store, dir } as unknown as LaneRig,
                k,
                `${label}: strict`,
              );
              expect(fresh, `${label}: fresh equals independent strict replay`).toEqual(strict);
              for (const t of truthOf(r, dir))
                expect(audit.value.store.lookupReceipt(t.intentId), label).toStrictEqual(t.receipt);
              // the strict-replay core is genesis-seeded, not checkpoint-seeded: the fresh view says so rather than answering
              expect(
                deriveIf6bFreshIntervalFrontier(audit.value.store.freshIntervalEvidence!(), r.x),
                `${label}: a genesis core is not a seeded core`,
              ).toStrictEqual({ status: "UNAVAILABLE", reason: "UNQUALIFIED" });
            } finally {
              await audit.value.close();
            }
            expect(journalSha(dir), `${label}: a reopen rewrote the journal`).toBe(original);
            await r.reopen(false);
          }
          if (k < N)
            expect(((await r.advance()) as any).result.ok, `${label}: owner stage`).toBe(true);
        }
        expect(
          derived(freshFrontier(r)).credited.some((c) => c.occurrence),
          name,
        ).toBe(!revoke);
      } finally {
        await r.close();
      }
    },
    300_000,
  );

  it("a checkpoint written MID-wait by the live core (revision 256 holds the ACTIVE wait) does not disturb the live core's own fresh proof: it is seeded at the earlier inactive checkpoint, and still equals the strict replay", async () => {
    const kc = 2;
    const r = await laneRig({ target: 900, pad: [128, 253 - kc] });
    try {
      for (let i = 0; i < kc; i++) await r.advance();
      expect(checkpointOf(r.dir), "the second checkpoint holds the ACTIVE wait").toBe(256);
      const fresh = derived(freshFrontier(r));
      expect(fresh.credited).toHaveLength(kc);
      const dir = await closedCopy(r);
      await r.reopen(false);
      // a plain reopen of that checkpoint is forced to the strict audit (ACTIVE X in the checkpoint): its core is genesis-seeded, so the fresh view is not applicable there, and the strict
      // audit derives the very same frontier through the public path
      const forced = await openCopy(dir, r);
      if (!forced.ok) throw new Error(JSON.stringify(forced.error));
      try {
        expect(
          deriveIf6bFreshIntervalFrontier(forced.value.store.freshIntervalEvidence!(), r.x),
        ).toStrictEqual({ status: "UNAVAILABLE", reason: "UNQUALIFIED" });
        expect(deriveIf6bRecoveryFrontier(forced.value.store.recoveryEvidence!(), r.x)).toEqual(
          fresh,
        );
      } finally {
        await forced.value.close();
      }
    } finally {
      await r.close();
    }
  }, 300_000);

  it("the same live handle goes on: after the proof the next owner stage is exactly the proved frontier, and the original journal bytes remain an exact prefix", async () => {
    const r = await laneRig({ target: 900, pad: [128] });
    try {
      await r.advance();
      await r.advance();
      const f = derived(freshFrontier(r));
      const before = readFileSync(join(r.dir, "journal.jsonl"));
      const next = await r.advance();
      expect(next).toMatchObject({ status: "STAGE", stage: f.frontier!.stage });
      const after = readFileSync(join(r.dir, "journal.jsonl"));
      expect(after.subarray(0, before.length).equals(before)).toBe(true);
      expect(derived(freshFrontier(r)).credited).toHaveLength(3);
    } finally {
      await r.close();
    }
  }, 300_000);
});

describe("WAIT-4B.2d the isolation: the proof is a separate, branded view; the public frontier still refuses it and every seeded core", () => {
  it("neither view is accepted where the other is expected; a copied, spread, inherited or structural view is FOREIGN; a stale view is STALE", async () => {
    const r = await laneRig({ target: 900, pad: [128] });
    try {
      await r.advance();
      const pub = publicViewOf(r);
      const fre = freshViewOf(r);
      expect(deriveIf6bRecoveryFrontier(fre as any, r.x)).toStrictEqual({
        status: "UNAVAILABLE",
        reason: "EVIDENCE_SOURCE",
      });
      expect(deriveIf6bFreshIntervalFrontier(pub as any, r.x)).toStrictEqual({
        status: "UNAVAILABLE",
        reason: "EVIDENCE_SOURCE",
      });
      for (const forged of [
        { ...(fre as object) },
        Object.create(fre as object),
        structuredClone({}),
        new Proxy(fre as object, {}),
        { source: {}, state: r.store.canonicalState!() },
        null,
        undefined,
        "view",
      ])
        expect(deriveIf6bFreshIntervalFrontier(forged as any, r.x), String(forged)).toStrictEqual({
          status: "UNAVAILABLE",
          reason: "EVIDENCE_SOURCE",
        });
      // stale: the core adopts another owner stage
      const old = freshViewOf(r);
      derived(deriveIf6bFreshIntervalFrontier(old, r.x));
      await advanceWorkshopWaitStage(r.store, r.x, r.signed.fixture.noticeSource);
      expect(deriveIf6bFreshIntervalFrontier(old, r.x)).toStrictEqual({
        status: "UNAVAILABLE",
        reason: "STALE",
      });
      expect(derived(freshFrontier(r)).credited).toHaveLength(2);
      // a different X is not this wait
      expect(
        deriveIf6bFreshIntervalFrontier(
          freshViewOf(r),
          (gmWaitX("session-original-1", "2") as { x: string }).x,
        ),
      ).toStrictEqual({ status: "UNAVAILABLE", reason: "FENCE" });
    } finally {
      await r.close();
    }
  }, 300_000);

  it("mixed lineage: another lineage's journal answers or rule-checked record in this lineage's fresh source is refused as credit evidence, never zero credit", async () => {
    const a = await laneRig({ target: 900, pad: [128] });
    const b = await laneRig({ target: 900, pad: [128] });
    try {
      for (const r of [a, b]) {
        await r.advance();
        await r.advance();
      }
      const openedA = openCoreFreshIntervalEvidence(freshViewOf(a));
      const openedB = openCoreFreshIntervalEvidence(freshViewOf(b));
      if (!openedA.ok || !openedB.ok) throw new Error("open");
      expect(derived(evaluateIf6bRecoveryFrontier(openedA.source, a.x)).credited).toHaveLength(2);
      expect(
        evaluateIf6bRecoveryFrontier(
          {
            ...openedA.source,
            committedGroup: openedB.source.committedGroup,
            lookupReceipt: openedB.source.lookupReceipt,
          } as any,
          a.x,
        ),
      ).toStrictEqual({ status: "UNAVAILABLE", reason: "CREDIT" });
      // another lineage's record of what its owner rules ran on cannot qualify this lineage's wait
      expect(
        evaluateIf6bRecoveryFrontier(
          { ...openedA.source, ruleCheckedGroupIds: () => ({ has: () => false }) } as any,
          a.x,
        ),
      ).toStrictEqual({ status: "UNAVAILABLE", reason: "UNQUALIFIED" });
      expect(derived(deriveIf6bFreshIntervalFrontier(freshViewOf(b), b.x)).credited).toHaveLength(
        2,
      );
    } finally {
      await a.close();
      await b.close();
    }
  }, 300_000);
});

describe("WAIT-4B.2d a wait that was NOT wholly begun after the verified seed is never proved fresh", () => {
  it("the checkpoint already holds the wait's immutable MARKER (opened after it): the opening was not admitted after the seed, so the fresh proof is UNQUALIFIED, and the strict replay of the same bytes still derives it", async () => {
    const r = await laneRig({ target: 900, padBeforeOpen: [128] });
    try {
      const cp = checkpointOf(r.dir);
      expect(cp).toBe(128);
      expect(markerRevision(r), "the marker is IN the checkpoint").toBeLessThanOrEqual(cp);
      const seed = JSON.parse(readFileSync(join(r.dir, headOf(r.dir).state_file), "utf8"));
      expect(JSON.stringify(seed), "the seed holds the marker").toContain(r.x);
      for (let k = 0; k <= 2; k++) {
        expectUnavailable(r, "UNQUALIFIED", () => freshFrontier(r), `prior marker k=${k}`);
        expectUnavailable(r, "UNQUALIFIED", () => publicFrontier(r), `prior marker public k=${k}`);
        if (k < 2) await r.advance();
      }
      const dir = await closedCopy(r);
      const audit = await openCopy(dir, r, { audit: true });
      if (!audit.ok) throw new Error(JSON.stringify(audit.error));
      try {
        expect(
          derived(deriveIf6bRecoveryFrontier(audit.value.store.recoveryEvidence!(), r.x)).credited,
        ).toHaveLength(2);
      } finally {
        await audit.value.close();
      }
    } finally {
      await r.close();
    }
  }, 300_000);

  it("changed or untrusted policy: a different checkpoint verifier forces ONE strict replay; the resulting core is not a verified-seed core, so there is no fresh proof", async () => {
    const r = await laneRig({ target: 900, pad: [128] });
    try {
      await r.advance();
      await r.advance();
      const dir = await closedCopy(r);
      const changed = Object.create(r.h.admission, {
        checkpointVerifierId: { value: "wait-4b2d-changed-verifier" },
      });
      const opened = await CanonicalCampaign.open(dir, { testkitFixtureAdmission: changed });
      if (!opened.ok) throw new Error(JSON.stringify(opened.error));
      try {
        expect(
          deriveIf6bFreshIntervalFrontier(opened.value.store.freshIntervalEvidence!(), r.x),
        ).toStrictEqual({ status: "UNAVAILABLE", reason: "UNQUALIFIED" });
      } finally {
        await opened.value.close();
      }
    } finally {
      await r.close();
    }
  }, 300_000);

  it("a history index that becomes unreadable after open is UNAVAILABLE (never DERIVED, never zero credit), and a package whose index is missing before open refuses to open at all", async () => {
    const r = await laneRig({ target: 900, pad: [128] });
    try {
      await r.advance();
      await r.advance();
      const dir = await closedCopy(r);
      const missing = tempCopy(dir);
      rmSync(join(missing, "history"), { recursive: true, force: true });
      const refused = await openCopy(missing, r);
      expect(refused.ok).toBe(false);
      if (refused.ok) await refused.value.close();
      else expect((refused.error as any).code).toBe("INTEGRITY_JOURNAL");

      const live = tempCopy(dir);
      const opened = await openCopy(live, r);
      if (!opened.ok) throw new Error(JSON.stringify(opened.error));
      try {
        expect(
          derived(deriveIf6bFreshIntervalFrontier(opened.value.store.freshIntervalEvidence!(), r.x))
            .credited,
        ).toHaveLength(2);
        for (const f of readdirSync(join(live, "history")))
          rmSync(join(live, "history", f), { force: true });
        expect(
          deriveIf6bFreshIntervalFrontier(opened.value.store.freshIntervalEvidence!(), r.x),
        ).toStrictEqual({ status: "UNAVAILABLE", reason: "EVIDENCE_SOURCE" });
      } finally {
        await opened.value.close();
      }
    } finally {
      await r.close();
    }
  }, 300_000);
});

describe("WAIT-4B.2d the seed brand is checked by identity: no caller word, structural history, copied state or foreign seed qualifies a core", () => {
  /** a real recorded campaign (two stages credited) whose journal a bare core can adopt entry by entry from GENESIS, so every stage is adopted AFTER the (genesis) seed */
  const recorded = async () => {
    const r = await laneRig({ target: 900, pad: [128] });
    await r.advance();
    await r.advance();
    const dir = await closedCopy(r);
    const entries = journalOf(dir);
    return { r, dir, entries, genesis: manifestOf(dir).genesis_sha256 as string };
  };
  type Params = ConstructorParameters<typeof CampaignCore>[0];
  const NO_HISTORY = (hit?: (id: string) => any) => ({
    byIntent: (id: string) => hit?.(id) ?? null,
    byGroup: () => null,
    ruleChecked: () => false,
    checkedIds: () => [] as string[],
  });
  const buildCore = (
    r: LaneRig,
    genesis: string,
    over: Partial<Params> & { seedOver?: Record<string, unknown>; noSeed?: boolean } = {},
  ) => {
    const state: CampaignState = emptyState(r.store.head().campaign_id);
    const history = (over.history ?? NO_HISTORY()) as NonNullable<Params["history"]>;
    const facts = {
      campaignId: state.campaign_id,
      revision: state.revision,
      headSha256: genesis,
      state,
      history,
      admission: r.h.admission,
      specLockSha256: "0".repeat(64),
      verifierId:
        (r.h.admission as any).checkpointVerifierId ?? (r.h.admission as any).historyVerificationId,
      ...over.seedOver,
    };
    return new CampaignCore({
      campaignId: state.campaign_id,
      specLockSha256: "0".repeat(64),
      owners: new Map(),
      admission: r.h.admission,
      state,
      headSha256: genesis,
      history,
      ...(over.noSeed ? {} : { verifiedSeed: issueVerifiedCheckpointSeed(facts as any) }),
      ...(over.verifiedSeed ? { verifiedSeed: over.verifiedSeed } : {}),
    });
  };
  const replayAll = (core: CampaignCore, entries: ReturnType<typeof journalOf>, upTo: number) => {
    for (const e of entries.slice(0, upTo)) {
      const res = core.replay(e);
      if (!res.ok) throw new Error(JSON.stringify(res));
    }
  };

  it("control: a genuinely issued, identity-matched seed over the very same recorded journal proves the exact fresh interval; every variation below differs only in the guard it breaks", async () => {
    const { r, entries, genesis } = await recorded();
    try {
      const core = buildCore(r, genesis);
      replayAll(core, entries, entries.length);
      const f = derived(deriveIf6bFreshIntervalFrontier(core.freshIntervalEvidence(), r.x));
      expect(f.credited).toHaveLength(2);
    } finally {
      await r.close();
    }
  }, 300_000);

  it("no brand, a structural brand, an inheriting or copied brand, and a brand for different state / history / head / admission / campaign / revision are each DETACHED, never an answer", async () => {
    const { r, entries, genesis } = await recorded();
    try {
      const good = buildCore(r, genesis, { noSeed: true });
      const campaign = r.store.head().campaign_id;
      const cases: [string, () => CampaignCore][] = [
        ["no brand (history callbacks alone)", () => buildCore(r, genesis, { noSeed: true })],
        [
          "structural brand",
          () =>
            buildCore(r, genesis, {
              verifiedSeed: {
                campaignId: campaign,
                revision: 0,
                headSha256: genesis,
                state: good.state,
                history: NO_HISTORY(),
                admission: r.h.admission,
              } as any,
              noSeed: true,
            }),
        ],
        [
          "different state object (an equal copy)",
          () => buildCore(r, genesis, { seedOver: { state: { ...emptyState(campaign) } } }),
        ],
        [
          "different history object",
          () => buildCore(r, genesis, { seedOver: { history: NO_HISTORY() } }),
        ],
        [
          "different head",
          () => buildCore(r, genesis, { seedOver: { headSha256: "1".repeat(64) } }),
        ],
        [
          "different admission",
          () => buildCore(r, genesis, { seedOver: { admission: Object.create(r.h.admission) } }),
        ],
        ["different campaign", () => buildCore(r, genesis, { seedOver: { campaignId: "other" } })],
        ["different revision", () => buildCore(r, genesis, { seedOver: { revision: 5 } })],
      ];
      for (const [label, make] of cases) {
        const core = make();
        replayAll(core, entries, entries.length);
        expect(
          deriveIf6bFreshIntervalFrontier(core.freshIntervalEvidence(), r.x),
          label,
        ).toStrictEqual({ status: "UNAVAILABLE", reason: "UNQUALIFIED" });
      }
    } finally {
      await r.close();
    }
  }, 300_000);

  it("a seed over an ACTIVE wait, or over custody facts that do not cohere (unknown fence), is refused even when a genuine brand is issued for it", async () => {
    const r = await laneRig({ target: 900, pad: [128] });
    try {
      const live = r.store.canonicalState!();
      const campaign = live.campaign_id;
      const broken = copyWith(live, (facts) => {
        for (const k of [...facts.keys()])
          if (k.includes("gm-wait/transaction-authority") || k.includes("transaction-authority"))
            facts.delete(k);
      });
      for (const [label, state] of [
        ["ACTIVE wait in the seed", live],
        ["incoherent custody in the seed", broken],
      ] as const) {
        const history = NO_HISTORY() as NonNullable<Params["history"]>;
        const core = new CampaignCore({
          campaignId: campaign,
          specLockSha256: "0".repeat(64),
          owners: new Map(),
          admission: r.h.admission,
          state,
          headSha256: "2".repeat(64),
          history,
          verifiedSeed: issueVerifiedCheckpointSeed({
            campaignId: campaign,
            revision: state.revision,
            headSha256: "2".repeat(64),
            state,
            history,
            admission: r.h.admission,
            // lock and verifier are THIS core's own, so the ONLY thing left to refuse the seed is its ACTIVE / incoherent custody
            specLockSha256: "0".repeat(64),
            verifierId: ((r.h.admission as any).checkpointVerifierId ??
              (r.h.admission as any).historyVerificationId) as string,
          }),
        });
        expect(
          deriveIf6bFreshIntervalFrontier(core.freshIntervalEvidence(), r.x),
          label,
        ).toStrictEqual({ status: "UNAVAILABLE", reason: "UNQUALIFIED" });
      }
    } finally {
      await r.close();
    }
  }, 300_000);

  it("a PRIOR identity in the seed's authoritative history is never absent credit: a not-yet-adopted stage the history already holds, an identity on both sides of the seed, a group the seed already holds, and an unreadable history are each UNAVAILABLE", async () => {
    const { r, entries, genesis } = await recorded();
    try {
      const stages = entries.filter(
        (e) =>
          e.group.cause === `transaction:${txOf(r.x)}` && e.group.owner !== OWNER_TEMPORAL_KERNEL,
      );
      const third = entries.slice(0, -1);
      // (1) the core adopted all but the LAST stage; the seed's history already holds that stage's intent: a prior identity, not "no credit"
      const last = stages.at(-1)!;
      const prior = buildCore(r, genesis, {
        history: NO_HISTORY((id) =>
          id === last.group.intent_id ? { group: last.group, receipt: last.receipt } : null,
        ) as any,
      });
      replayAll(prior, third, third.length);
      expect(
        deriveIf6bFreshIntervalFrontier(prior.freshIntervalEvidence(), r.x),
        "prior stage identity",
      ).toStrictEqual({ status: "UNAVAILABLE", reason: "CREDIT" });
      // control: the same core, history silent, is exact (the refusal above is the prior identity and nothing else)
      const clean = buildCore(r, genesis);
      replayAll(clean, third, third.length);
      expect(
        derived(deriveIf6bFreshIntervalFrontier(clean.freshIntervalEvidence(), r.x)).credited,
      ).toHaveLength(1);
      // (2) an identity held on BOTH sides of the seed
      let leak = false;
      const both = buildCore(r, genesis, {
        history: NO_HISTORY((id) =>
          leak && id === stages[0]!.group.intent_id
            ? { group: stages[0]!.group, receipt: stages[0]!.receipt }
            : null,
        ) as any,
      });
      replayAll(both, entries, entries.length);
      leak = true;
      expect(
        deriveIf6bFreshIntervalFrontier(both.freshIntervalEvidence(), r.x),
        "both sides",
      ).toStrictEqual({ status: "UNAVAILABLE", reason: "EVIDENCE_SOURCE" });
      // (3) the seed's history already holds the marker's group id: the opening was not first admitted after the seed
      const markerGroup = entries.find((e) =>
        e.group.writes.some((w) => w.key === temporalGmWaitMarkerKey(r.x)),
      )!.group.group_id;
      let seedHolds = false;
      const held = buildCore(r, genesis, {
        history: {
          ...NO_HISTORY(),
          byGroup: (id: string) =>
            seedHolds && id === markerGroup ? ({ group: {}, receipt: {} } as any) : null,
        } as any,
      });
      replayAll(held, entries, entries.length);
      seedHolds = true;
      expect(
        deriveIf6bFreshIntervalFrontier(held.freshIntervalEvidence(), r.x),
        "marker group in seed history",
      ).toStrictEqual({ status: "UNAVAILABLE", reason: "UNQUALIFIED" });
      // (4) a history whose reads fail is a failure, not an absence
      let broken = false;
      const failing = buildCore(r, genesis, {
        history: {
          ...NO_HISTORY(),
          byIntent: () => {
            if (broken) throw new Error("index unreadable");
            return null;
          },
        } as any,
      });
      replayAll(failing, entries, entries.length);
      broken = true;
      expect(
        deriveIf6bFreshIntervalFrontier(failing.freshIntervalEvidence(), r.x),
        "unreadable",
      ).toStrictEqual({ status: "UNAVAILABLE", reason: "EVIDENCE_SOURCE" });
    } finally {
      await r.close();
    }
  }, 300_000);
});

describe("WAIT-4B.2d AMEND A1: absence must cover BOTH canonical identities of every due stage (intent AND group id), never one namespace", () => {
  type Params = ConstructorParameters<typeof CampaignCore>[0];
  const NONE = (over: Record<string, unknown> = {}) =>
    ({
      byIntent: () => null,
      byGroup: () => null,
      ruleChecked: () => false,
      checkedIds: () => [] as string[],
      ...over,
    }) as unknown as NonNullable<Params["history"]>;
  const rig = async () => {
    const r = await laneRig({ target: 900, pad: [128] });
    await r.advance();
    await r.advance();
    const dir = await closedCopy(r);
    const entries = journalOf(dir);
    const stages = entries.filter(
      (e) =>
        e.group.cause === `transaction:${txOf(r.x)}` && e.group.owner !== OWNER_TEMPORAL_KERNEL,
    );
    return { r, entries, stages, genesis: manifestOf(dir).genesis_sha256 as string };
  };
  /** a genesis-seeded core with a genuinely issued brand, history as given, the journal adopted up to (excluding) the LAST stage: that stage is the exact DUE UNRESOLVED stage under test */
  const coreWith = (
    r: LaneRig,
    genesis: string,
    entries: ReturnType<typeof journalOf>,
    history: NonNullable<Params["history"]>,
  ) => {
    const state = emptyState(r.store.head().campaign_id);
    const core = new CampaignCore({
      campaignId: state.campaign_id,
      specLockSha256: "0".repeat(64),
      owners: new Map(),
      admission: r.h.admission,
      state,
      headSha256: genesis,
      history,
      verifiedSeed: issueVerifiedCheckpointSeed({
        campaignId: state.campaign_id,
        revision: 0,
        headSha256: genesis,
        state,
        history,
        admission: r.h.admission,
        specLockSha256: "0".repeat(64),
        verifierId:
          (r.h.admission as any).checkpointVerifierId ??
          (r.h.admission as any).historyVerificationId,
      } as any),
    });
    for (const e of entries.slice(0, -1)) {
      const res = core.replay(e);
      if (!res.ok) throw new Error(JSON.stringify(res));
    }
    return core;
  };
  const verdict = (core: CampaignCore, r: LaneRig) =>
    deriveIf6bFreshIntervalFrontier(core.freshIntervalEvidence(), r.x);

  it("control: with the seed's history silent in BOTH namespaces the unresolved last stage is exact (one credit before it)", async () => {
    const { r, entries, genesis } = await rig();
    try {
      const f = derived(verdict(coreWith(r, genesis, entries, NONE()), r));
      expect(f.credited).toHaveLength(1);
      expect(f.unresolved.length).toBeGreaterThan(0);
    } finally {
      await r.close();
    }
  }, 300_000);

  it("the due unresolved stage's canonical GROUP id is already held in the seed's history under ANOTHER intent (intent lookups empty): UNAVAILABLE, never absent credit", async () => {
    const { r, entries, stages, genesis } = await rig();
    try {
      const last = stages.at(-1)!;
      const other = { ...last.group, intent_id: "intent:some-other-historical-intent" };
      const heldElsewhere = NONE({
        byGroup: (id: string) =>
          id === last.group.group_id ? { group: other, receipt: last.receipt } : null,
      });
      expect(
        verdict(coreWith(r, genesis, entries, heldElsewhere), r),
        "group id held under another intent",
      ).toStrictEqual({ status: "UNAVAILABLE", reason: "CREDIT" });
      // a mismatched address (the group answering that id is another group entirely) is the same conflict, not an absence
      const mismatched = NONE({
        byGroup: (id: string) =>
          id === last.group.group_id
            ? {
                group: { ...last.group, group_id: "group:not-the-requested-id" },
                receipt: last.receipt,
              }
            : null,
      });
      expect(
        verdict(coreWith(r, genesis, entries, mismatched), r),
        "mismatched group address",
      ).toStrictEqual({ status: "UNAVAILABLE", reason: "CREDIT" });
    } finally {
      await r.close();
    }
  }, 300_000);

  it("an unreadable group-id address for the due stage is a failure, not an absence; and a group/intent index disagreement is UNAVAILABLE", async () => {
    const { r, entries, stages, genesis } = await rig();
    try {
      const last = stages.at(-1)!;
      const unreadable = NONE({
        byGroup: (id: string) => {
          if (id === last.group.group_id) throw new Error("group index node unreadable");
          return null;
        },
      });
      expect(verdict(coreWith(r, genesis, entries, unreadable), r), "unreadable").toStrictEqual({
        status: "UNAVAILABLE",
        reason: "EVIDENCE_SOURCE",
      });
      // the intent namespace answers, the group namespace does not: the two indexes disagree about one identity
      const disagree = NONE({
        byIntent: (id: string) =>
          id === last.group.intent_id ? { group: last.group, receipt: last.receipt } : null,
      });
      expect(verdict(coreWith(r, genesis, entries, disagree), r), "disagree").toStrictEqual({
        status: "UNAVAILABLE",
        reason: "CREDIT",
      });
    } finally {
      await r.close();
    }
  }, 300_000);

  it("the LOCAL namespace is closed by the existing core, not by assumption: both identities of an adopted group are refused for any other intent or group (prepare and replay)", async () => {
    const { r, entries, stages, genesis } = await rig();
    try {
      const core = coreWith(r, genesis, entries, NONE());
      const adopted = stages[0]!;
      const sameGroupOtherIntent = { ...adopted.group, intent_id: "intent:another" };
      const refused = core.prepare(sameGroupOtherIntent);
      expect(refused.ok).toBe(false);
      if (!refused.ok) expect(refused.error.code).toBe("GROUP_ID_CONFLICT");
      const sameIntentOtherGroup = { ...adopted.group, group_id: "group:another" };
      const refusedIntent = core.prepare(sameIntentOtherGroup);
      expect(refusedIntent.ok).toBe(false);
      if (!refusedIntent.ok) expect(refusedIntent.error.code).toBe("INTENT_CONFLICT");
      // replay refuses a duplicate identity in EITHER namespace (campaign-core.ts replay: lookupReceipt(intent) || lookupGroupById(group)); the entries below are correctly chained and hashed,
      // so only the duplicate identity can refuse them
      const chained = (group: unknown, receipt: unknown) => {
        const partial = {
          revision: core.state.revision + 1,
          prev_sha256: core.headSha256,
          group,
          receipt,
        } as any;
        return { ...partial, entry_sha256: entryHash(partial) };
      };
      for (const [label, group] of [
        ["same intent, same group", adopted.group],
        ["same group id under another intent", { ...adopted.group, intent_id: "intent:another" }],
        ["same intent under another group id", { ...adopted.group, group_id: "group:another" }],
      ] as const) {
        const dup = core.replay(chained(group, adopted.receipt));
        expect(dup.ok, label).toBe(false);
        if (!dup.ok)
          expect(JSON.stringify(dup.error), label).toMatch(/duplicate intent or group identity/);
      }
    } finally {
      await r.close();
    }
  }, 300_000);
});

describe("WAIT-4B.2d AMEND A2: the seed brand is bound to the resolved spec lock and the verifier policy", () => {
  type Params = ConstructorParameters<typeof CampaignCore>[0];
  const history = () =>
    ({
      byIntent: () => null,
      byGroup: () => null,
      ruleChecked: () => false,
      checkedIds: () => [] as string[],
    }) as unknown as NonNullable<Params["history"]>;
  const build = async (seed: Record<string, unknown>, lock = "0".repeat(64)) => {
    const r = await laneRig({ target: 900, pad: [128] });
    try {
      await r.advance();
      const entries = journalOf(await closedCopy(r));
      const genesis = manifestOf(r.dir).genesis_sha256 as string;
      const state = emptyState(r.store.head().campaign_id);
      const h = history();
      const verifier =
        (r.h.admission as any).checkpointVerifierId ?? (r.h.admission as any).historyVerificationId;
      const core = new CampaignCore({
        campaignId: state.campaign_id,
        specLockSha256: lock,
        owners: new Map(),
        admission: r.h.admission,
        state,
        headSha256: genesis,
        history: h,
        verifiedSeed: issueVerifiedCheckpointSeed({
          campaignId: state.campaign_id,
          revision: 0,
          headSha256: genesis,
          state,
          history: h,
          admission: r.h.admission,
          specLockSha256: "0".repeat(64),
          verifierId: verifier,
          ...seed,
        } as any),
      });
      for (const e of entries) {
        const res = core.replay(e);
        if (!res.ok) throw new Error(JSON.stringify(res));
      }
      return deriveIf6bFreshIntervalFrontier(core.freshIntervalEvidence(), r.x);
    } finally {
      await r.close();
    }
  };
  it("control: the brand naming this core's own lock and verifier qualifies it", async () => {
    expect((await build({})).status).toBe("DERIVED");
  }, 300_000);
  it("a brand for a DIFFERENT spec lock, a different verifier policy, or no policy is refused (DETACHED -> UNQUALIFIED)", async () => {
    for (const [label, seed, lock] of [
      ["wrong lock in the brand", { specLockSha256: "1".repeat(64) }, undefined],
      ["core running another lock than the brand", {}, "2".repeat(64)],
      ["wrong verifier policy", { verifierId: "some-other-verifier" }, undefined],
      ["no verifier policy", { verifierId: null }, undefined],
    ] as const)
      expect(await build(seed as any, lock), label).toStrictEqual({
        status: "UNAVAILABLE",
        reason: "UNQUALIFIED",
      });
  }, 300_000);
});

describe("WAIT-4B.2d AMEND A2 (cont.): a core with NO verifier policy of its own is never qualified, even by a brand that names none", () => {
  type Params = ConstructorParameters<typeof CampaignCore>[0];
  it("an admission that declares neither a checkpoint verifier nor a history verification id is refused whatever the brand names; the identically built core WITH a policy is qualified", async () => {
    const r = await laneRig({ target: 900, pad: [128] });
    try {
      const state = emptyState(r.store.head().campaign_id);
      const genesis = manifestOf(r.dir).genesis_sha256 as string;
      const policyless = Object.create(r.h.admission, {
        checkpointVerifierId: { value: undefined },
        historyVerificationId: { value: undefined },
      });
      const open = (admission: object, verifierId: unknown) => {
        const history = {
          byIntent: () => null,
          byGroup: () => null,
          ruleChecked: () => false,
          checkedIds: () => [] as string[],
        } as unknown as NonNullable<Params["history"]>;
        return openCoreFreshIntervalEvidence(
          new CampaignCore({
            campaignId: state.campaign_id,
            specLockSha256: "0".repeat(64),
            owners: new Map(),
            admission: admission as any,
            state,
            headSha256: genesis,
            history,
            verifiedSeed: issueVerifiedCheckpointSeed({
              campaignId: state.campaign_id,
              revision: 0,
              headSha256: genesis,
              state,
              history,
              admission,
              specLockSha256: "0".repeat(64),
              verifierId,
            } as any),
          }).freshIntervalEvidence(),
        );
      };
      const own =
        (r.h.admission as any).checkpointVerifierId ?? (r.h.admission as any).historyVerificationId;
      expect(open(r.h.admission, own).ok, "control: policy named and equal").toBe(true);
      expect(open(policyless, undefined), "no policy on either side").toStrictEqual({
        ok: false,
        failure: "DETACHED",
      });
      expect(open(policyless, null), "no policy, brand names null").toStrictEqual({
        ok: false,
        failure: "DETACHED",
      });
    } finally {
      await r.close();
    }
  }, 300_000);
});

describe("WAIT-4B.2d guard: exactly one issuer (the verified loader), exactly one reader (the commit core), never exported from the package", () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? walk(p) : p.endsWith(".ts") ? [p] : [];
    });
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "packages");
  it("the verified-seed module is imported only by checkpoint-package.ts (issue) and campaign-core.ts (read); the issuer is called only in checkpoint-package.ts; the package index never re-exports it", () => {
    const files = [...walk(join(root, "engine", "src")), ...walk(join(root, "operator", "src"))];
    const importers = files
      .filter((f) => /verified-seed(\.ts)?["']/.test(readFileSync(f, "utf8")))
      .map((f) => f.slice(root.length + 1).replaceAll("\\", "/"))
      .sort();
    expect(importers).toEqual([
      "engine/src/commit/campaign-core.ts",
      "engine/src/persistence/checkpoint-package.ts",
    ]);
    const callers = files
      .filter((f) => /issueVerifiedCheckpointSeed\s*\(/.test(readFileSync(f, "utf8")))
      .map((f) => f.slice(root.length + 1).replaceAll("\\", "/"))
      .filter((f) => f !== "engine/src/commit/verified-seed.ts");
    expect(callers).toEqual(["engine/src/persistence/checkpoint-package.ts"]);
    const readers = files
      .filter((f) => /readVerifiedCheckpointSeed\s*\(/.test(readFileSync(f, "utf8")))
      .map((f) => f.slice(root.length + 1).replaceAll("\\", "/"))
      .filter((f) => f !== "engine/src/commit/verified-seed.ts");
    expect(readers).toEqual(["engine/src/commit/campaign-core.ts"]);
    expect(readFileSync(join(root, "engine", "src", "index.ts"), "utf8")).not.toMatch(
      /verified-seed/,
    );
    // no runtime consumer: nothing under packages/ calls the isolated mechanism except its own definitions
    const consumers = files
      .filter((f) =>
        /freshIntervalEvidence\s*\(|deriveIf6bFreshIntervalFrontier\s*\(/.test(
          readFileSync(f, "utf8"),
        ),
      )
      .map((f) => f.slice(root.length + 1).replaceAll("\\", "/"))
      .sort();
    expect(consumers).toEqual([
      "engine/src/commit/campaign-core.ts",
      "engine/src/persistence/checkpoint-package.ts",
      "engine/src/temporal/if6b-stage.ts",
    ]);
  });
});

describe("WAIT-4B.2d whole-operation cost, measured separately (reported evidence; NOT a performance threshold)", () => {
  /**
   * OBSERVED replay coverage: the test-owned fixture admission's `committedView` hook is called once per entry a core adopts while it replays, so counting its calls during ONE open
   * counts the groups that open replayed (wrapped for that open and restored; no runtime file is touched).
   */
  async function withReplayCount<T>(r: LaneRig, run: () => Promise<T>) {
    const admission = r.h.admission as { committedView?: (...a: unknown[]) => unknown };
    const original = admission.committedView;
    let groups = 0;
    admission.committedView = function (this: unknown, ...a: unknown[]) {
      groups++;
      return original?.apply(admission, a);
    };
    try {
      return { value: await run(), groups };
    } finally {
      admission.committedView = original as never;
    }
  }
  type Counts = Record<string, number>;
  const delta = (a: Counts, b: Counts): Counts =>
    Object.fromEntries(Object.keys(a).map((k) => [k, a[k]! - b[k]!]));
  const all = (...parts: Counts[]): Counts => Object.assign({}, ...parts);

  /** the same fixed X (2 of 5 stages credited) behind `pad` unrelated revisions: the whole open, the proof derivation and one ordinary owner operation, each counted separately */
  async function measure(pad: readonly number[]) {
    const r = await laneRig({ target: 900, pad });
    try {
      await r.advance();
      await r.advance();
      const dir = await closedCopy(r);
      const head = headOf(dir);
      const cp = head.checkpoint;
      const io = countingFs();
      const t0 = performance.now();
      const open = await withReplayCount(r, () => openCopy(tempCopy(dir), r, { fs: io.fs }));
      const openMs = performance.now() - t0;
      if (!open.value.ok) throw new Error(JSON.stringify(open.value.error));
      const store = open.value.value.store;
      try {
        const afterOpen = { ...io.c };
        // 1. the PROOF derivation (the incremental cost this package adds): addressed lookups only
        const m0 = { ...gmWaitFenceMetrics };
        const t1 = performance.now();
        const f = derived(deriveIf6bFreshIntervalFrontier(store.freshIntervalEvidence!(), r.x));
        const proofMs = performance.now() - t1;
        expect(f.credited).toHaveLength(2);
        const proof = delta(io.c, afterOpen);
        const proofFence = delta(
          {
            derivations: gmWaitFenceMetrics.derivations,
            scannedFacts: gmWaitFenceMetrics.scannedFacts,
          },
          { derivations: m0.derivations, scannedFacts: m0.scannedFacts },
        );
        // 2. one ordinary owner operation on the same opened store (existing behaviour, not added by this package)
        const afterProof = { ...io.c };
        const m1 = { ...gmWaitFenceMetrics };
        const t2 = performance.now();
        const op = await advanceWorkshopWaitStage(store, r.x, r.signed.fixture.noticeSource);
        const opMs = performance.now() - t2;
        expect((op as any).result.ok).toBe(true);
        const ordinary = delta(io.c, afterProof);
        const ordinaryFence = delta(
          {
            derivations: gmWaitFenceMetrics.derivations,
            scannedFacts: gmWaitFenceMetrics.scannedFacts,
          },
          { derivations: m1.derivations, scannedFacts: m1.scannedFacts },
        );
        // 3. context: the existing strict audit that earns the same answer today replays the WHOLE journal
        const auditIo = countingFs();
        const auditOpen = await withReplayCount(r, () =>
          openCopy(tempCopy(dir), r, { audit: true, fs: auditIo.fs }),
        );
        if (!auditOpen.value.ok) throw new Error(JSON.stringify(auditOpen.value.error));
        await auditOpen.value.value.close();
        return {
          revisions: head.revision as number,
          checkpoint: cp.revision as number,
          tailGroups: (head.revision - cp.revision) as number,
          journalBytes: head.journal_bytes as number,
          open: { ...afterOpen, groupsReplayed: open.groups, ms: Math.round(openMs) },
          proof: all(proof, proofFence, { ms: Math.round(proofMs * 100) / 100 }),
          ordinaryOp: all(ordinary, ordinaryFence, { ms: Math.round(opMs * 100) / 100 }),
          strictAudit: { ...auditIo.c, groupsReplayed: auditOpen.groups },
        };
      } finally {
        await open.value.value.close().catch(() => undefined);
      }
    } finally {
      await r.close();
    }
  }

  it("the proof adds NO full-history replay, journal read or fact scan; its addressed index reads are reported against increasing unrelated prehistory; ordinary open and the strict audit are reported separately", async () => {
    const small = await measure([128]);
    const large = await measure([128, 256, 384]);
    console.info(
      `WAIT-4B.2d COST (T1 mechanism, this runtime): ${JSON.stringify({ small, large })}`,
    );
    // the proof reads the seed's addressed history index for ABSENCE only: no journal byte, no fact-wide scan, no fence derivation, no replayed group
    for (const c of [small, large]) {
      expect(c.proof.journalBytes, "an absence proof reads no journal").toBe(0);
      expect(c.proof.journalCalls).toBe(0);
      expect(c.proof.derivations).toBe(0);
      expect(c.proof.scannedFacts).toBe(0);
      // and it is addressed: it does read the seed's history index (so the absence is really established), never the journal
      expect(c.proof.otherCalls).toBeGreaterThan(0);
    }
    // the ordinary open replays only the tail in both cases, whatever the unrelated prehistory (its cold journal reads are pre-existing and history-proportional: reported, not repaired)
    expect(small.open.groupsReplayed).toBe(small.tailGroups);
    expect(large.open.groupsReplayed).toBe(large.tailGroups);
    // the strict audit that earns the same answer today replays every group, and grows with unrelated history
    expect(small.strictAudit.groupsReplayed).toBe(small.revisions);
    expect(large.strictAudit.groupsReplayed).toBe(large.revisions);
    expect(large.strictAudit.groupsReplayed).toBeGreaterThan(small.strictAudit.groupsReplayed);
    // SHAPE, not a threshold: the proof's addressed index reads are a fixed set of exact-key trie walks, so they grow only with the trie DEPTH (logarithmically) as unrelated history grows,
    // far more slowly than the history itself and than the whole-journal replay they replace (reported above: indexed reads are O(lookups x log n), NOT constant)
    const history = large.revisions / small.revisions;
    expect(large.proof.otherCalls! / small.proof.otherCalls!).toBeLessThan(1 + (history - 1) / 4);
    expect(large.proof.otherCalls! / small.proof.otherCalls!).toBeLessThan(
      large.strictAudit.otherCalls! / small.strictAudit.otherCalls! / 2,
    );
  }, 600_000);
});
