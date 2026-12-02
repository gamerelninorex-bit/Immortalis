/* eslint-disable @typescript-eslint/no-explicit-any -- the rig pokes at raw journal entries, manifests and the opened evidence source */
// WAIT-4B.2c (#128) — STRICT-REPLAY RECOVERY EVIDENCE FOR A WAIT BEGUN ON A CHECKPOINT-SEEDED CORE. TEST/EVIDENCE ONLY.
//
// Every scenario is a SCRIPTED TESTKIT mechanism exercise (T1, MECHANISM ONLY) over the genuine B3 Lane X IF-6b identity with its signed DISPOSABLE owner fixture, taken to OPEN through the
// real enrolment, marker and OPEN and credited stage by stage through the actual owner route (the WAIT-4B.1/4B.2b rig). Never a live GM wait, an AI GM (T2), a named client (T3), retained
// storage, a retained provider or a production source; H-07 is UNRUN here. The ONLY addition to the rig is optional: unrelated canonical world publications (the real `establishWorld`
// owner route) lengthen the journal BEFORE the wait is enrolled, so that the package writes a REAL, non-genesis checkpoint at revision 128 (and 256) and the campaign is then reopened the
// ordinary way. No runtime file, schema, persisted fact, policy, writer, invoker or public interface is added or changed by this file.
//
// What it traces (the brief's route): signed Workshop enrolment -> marker -> OPEN -> authentic zero/partial/complete owner credits -> journal -> same-policy cold reopen -> opaque core
// evidence -> exact frontier, for a wait begun on a core seeded from an ordinary warm checkpoint (the case #166 expressly excludes), with X in the TAIL and with X in the CHECKPOINT.
//
// What it shows (and what it does not):
//  * a core seeded from an ordinary warm checkpoint is DETACHED: the opaque view refuses it, the frontier is UNAVAILABLE/UNQUALIFIED at every credit count, never zero credit, and the owner route
//    and ordinary saves work unchanged around it. NO claim that an unqualified warm core is trusted;
//  * the EXISTING strict audit path (`audit: true`, or the forced audit that an ACTIVE interval in a checkpoint already triggers) replays the original journal from genesis and the fresh
//    core's view then derives the exact frontier: the same X, head, receipts, groups, due roster, credits and next stage the owner route itself produced, for zero, partial and complete credit,
//    both Economy classes, and the primary and the actual World-State contrary branch;
//  * the original journal bytes and head are untouched by every reopen; the frontier read is an indexed constant independent of unrelated history; the audit that earns it is a whole-journal
//    replay whose measured cost grows with unrelated history (reported, not repaired: that is a HOLD fact for BLUE, see the COST test);
//  * a corrupt, truncated, missing, substituted-lineage or foreign historical proof, a stale or mixed source and a wrong X fail closed and are never read as absent credit.
//
// NOT claimed: any positive WITHDRAWN (T98/T100), World-State terminal, R-8.5 writer, HELD/continuation (R-8.6), R-8.1 invoker, R-8.9 activation, automatic strict-replay trigger, checkpoint-backed
// runtime consumer (stays HOLD even though these pass), per-recovery full-history scan authorization, new refusal predicate, owner power, persisted field, schema, provider, live GM/client.
import { cpSync, readFileSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { CanonicalCampaign, sha256Canonical } from "@immortalis/engine";
import { OWNER_TEMPORAL_KERNEL, temporalGmWaitMarkerKey } from "@immortalis/contracts";
import { gmWaitFenceMetrics, gmWaitFenceOf } from "../../packages/engine/src/gm-wait-custody.ts";
import { gmWaitX } from "../../packages/engine/src/gm-wait-identity.ts";
import { openCoreRecoveryEvidence } from "../../packages/engine/src/commit/campaign-core.ts";
import { advanceWorkshopWaitStage } from "../../packages/engine/src/owners/workshop/lane-x.ts";
import { nodeFs, type FsOps } from "../../packages/engine/src/persistence/fs-ops.ts";
import {
  deriveIf6bRecoveryFrontier,
  evaluateIf6bRecoveryFrontier,
  type If6bFrontierUnavailable,
  type If6bRecoveryFrontier,
} from "../../packages/engine/src/temporal/if6b-stage.ts";
import { journalOf, manifestOf, txOf } from "./b2-support.ts";
import { EXPECTED_ROSTER, laneRig, snap, type LaneRig } from "../support/wait-4b1-lane-rig.ts";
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

const viewOf = (r: LaneRig) => r.store.recoveryEvidence!();
const frontierOf = (r: LaneRig) => deriveIf6bRecoveryFrontier(viewOf(r), r.x);
const derived = (f: If6bRecoveryFrontier) => {
  if (f.status !== "DERIVED") throw new Error(`expected DERIVED, got ${JSON.stringify(f)}`);
  return f;
};
const sha = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
const journalSha = (dir: string) => sha(join(dir, "journal.jsonl"));
const headOf = (dir: string) => manifestOf(dir).head;
const checkpointOf = (dir: string) => headOf(dir).checkpoint.revision as number;

/** the OWNER stage groups the owner route actually committed under this X (the kernel's own custody groups share the cause and are not stages), read from the DURABLE journal, independent of every evaluator, in journal order */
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

/** a closed, private copy of the package as it stands (the live handle is closed and then reopened the ordinary way by the caller) */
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

/** a byte-counting filesystem: the deterministic read counters of a cold open (journal bytes and calls, everything else separately) */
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

describe("WAIT-4B.2c the rig itself: a non-genesis checkpoint exists BEFORE X, and X is then begun on a core seeded from it", () => {
  it("the unrelated publications reach revision 128, the package writes a real checkpoint there, and the wait's marker, OPEN and stages all come after it", async () => {
    const r = await laneRig({ target: 900, pad: [128] });
    try {
      expect(checkpointOf(r.dir)).toBe(128);
      expect(markerRevision(r)).toBeGreaterThan(128);
      // the checkpoint seed holds NO wait: the checkpoint's own state predates X entirely (so a plain reopen may seed from it)
      const head = headOf(r.dir);
      expect(head.state_file).toMatch(/128/);
      const seed = JSON.parse(readFileSync(join(r.dir, head.state_file), "utf8"));
      expect(JSON.stringify(seed)).not.toContain(r.x);
      // the wait is begun on a core that was seeded from that checkpoint: its own view is refused as DETACHED, before any credit exists
      expect(openCoreRecoveryEvidence(viewOf(r))).toStrictEqual({ ok: false, failure: "DETACHED" });
      expectUnavailable(r, "UNQUALIFIED", () => frontierOf(r), "open, zero credit");
    } finally {
      await r.close();
    }
  });
});

describe("WAIT-4B.2c a wait begun AFTER an ordinary warm checkpoint seed (X in the TAIL): the warm core is unavailable at every credit count; the existing audit path derives the exact original frontier", () => {
  it.each(SCENARIOS)(
    "%s: zero, partial and complete credit; warm view UNAVAILABLE throughout; plain reopen UNAVAILABLE; audit replay DERIVED exactly; journal bytes and head untouched; ordinary saves unchanged",
    async (name, forward, revoke) => {
      const r = await laneRig({ target: 900, forward, revoke, pad: [128] });
      try {
        for (let k = 0; k <= N; k++) {
          const label = `${name} k=${k}`;
          // 1. the warm core's view is detached: never zero credit, never DERIVED, and nothing moves
          expect(openCoreRecoveryEvidence(viewOf(r)), label).toStrictEqual({
            ok: false,
            failure: "DETACHED",
          });
          expectUnavailable(r, "UNQUALIFIED", () => frontierOf(r), `${label} warm view`);
          // the owner route's own record of what it credited (the common fence) agrees with the durable journal: the credits are real, only the evidence view is unavailable
          expect(gmWaitFenceOf(r.store.canonicalState!()).stages?.length ?? 0, label).toBe(k);
          expect(committedStages(r), label).toHaveLength(k);
          let auditedNext: unknown = undefined;

          if (k === 0 || k === 2 || k === N) {
            const before = {
              journal: journalSha(r.dir),
              head: headOf(r.dir),
              bytes: manifestOf(r.dir).head.journal_bytes,
            };
            const dir = await closedCopy(r);
            // 2. a plain cold reopen of the same bytes seeds from the checkpoint again: still detached, still unavailable, and the original bytes and head are untouched
            const plain = await openCopy(dir, r);
            expect(plain.ok, `${label}: plain reopen`).toBe(true);
            if (plain.ok) {
              expect(
                deriveIf6bRecoveryFrontier(plain.value.store.recoveryEvidence!(), r.x),
                `${label}: plain reopen`,
              ).toStrictEqual({ status: "UNAVAILABLE", reason: "UNQUALIFIED" });
              await plain.value.close();
            }
            expect(journalSha(dir), `${label}: plain reopen rewrote the journal`).toBe(
              before.journal,
            );
            // 3. the EXISTING audit path: a strict replay from genesis; the fresh core's own view derives the exact frontier
            const audit = await openCopy(dir, r, { audit: true });
            expect(
              audit.ok,
              `${label}: audit reopen ${JSON.stringify((audit as any).error ?? "")}`,
            ).toBe(true);
            if (!audit.ok) throw new Error("unreachable");
            try {
              const store = audit.value.store;
              expect(store.head(), `${label}: the very same head`).toMatchObject({
                revision: before.head.revision,
                state_sha256: before.head.state_sha256,
                journal_head_sha256: before.head.journal_head_sha256,
              });
              const f = expectExactFrontier(
                deriveIf6bRecoveryFrontier(store.recoveryEvidence!(), r.x),
                { ...r, store, dir } as unknown as LaneRig,
                k,
                `${label}: audit`,
              );
              // the very same receipts: the audit core answers each credited intent with exactly the receipt the journal recorded at commit
              for (const t of truthOf(r, dir))
                expect(store.lookupReceipt(t.intentId), label).toStrictEqual(t.receipt);
              // the frontier is what the owner route's NEXT stage actually is (checked against the live owner route below, on the warm core)
              if (k < N) auditedNext = f.frontier!.stage;
            } finally {
              await audit.value.close();
            }
            // original journal bytes, head and committed length are byte-identical after both reopens
            expect(journalSha(dir), `${label}: audit rewrote the journal`).toBe(before.journal);
            expect(headOf(dir).journal_bytes).toBe(before.bytes);
            await r.reopen(false); // the live handle goes on as a warm checkpoint-seeded core
          }

          if (k < N) {
            const res = await r.advance();
            expect(res, label).toMatchObject({ status: "STAGE" });
            expect(
              (res as any).result.ok,
              `${label}: the owner stage committed on the warm core`,
            ).toBe(true);
            if (auditedNext !== undefined) expect(res, label).toMatchObject({ stage: auditedNext });
          }
        }
        // complete credit: nothing unresolved and no frontier; the contrary branch credits no occurrence
        const dir = await closedCopy(r);
        const audit = await openCopy(dir, r, { audit: true });
        if (!audit.ok) throw new Error(JSON.stringify(audit.error));
        const done = expectExactFrontier(
          deriveIf6bRecoveryFrontier(audit.value.store.recoveryEvidence!(), r.x),
          { ...r, store: audit.value.store, dir } as unknown as LaneRig,
          N,
          `${name} complete`,
        );
        expect(
          done.credited.some((c) => c.occurrence),
          name,
        ).toBe(!revoke);
        await audit.value.close();
      } finally {
        await r.close();
      }
    },
    300_000,
  );

  it("after the existing audit reopen the SAME live handle goes on: the next owner stage is exactly the audited frontier, the journal only grows, and a later plain reopen is unavailable again", async () => {
    const r = await laneRig({ target: 900, pad: [128] });
    try {
      await r.advance();
      await r.advance();
      const before = readFileSync(join(r.dir, "journal.jsonl"));
      await r.reopen(true);
      const f = derived(frontierOf(r));
      expect(f.credited).toHaveLength(2);
      const next = await r.advance();
      expect(next).toMatchObject({ status: "STAGE", stage: f.frontier!.stage });
      expect((next as any).result.ok).toBe(true);
      // ordinary saves: the original journal bytes are an exact prefix of the journal after the continued save
      const after = readFileSync(join(r.dir, "journal.jsonl"));
      expect(after.subarray(0, before.length).equals(before)).toBe(true);
      expect(after.length).toBeGreaterThan(before.length);
      await r.reopen(false);
      expectUnavailable(
        r,
        "UNQUALIFIED",
        () => frontierOf(r),
        "plain reopen after the audited save",
      );
    } finally {
      await r.close();
    }
  }, 300_000);
});

describe("WAIT-4B.2c a wait whose interval is IN the checkpoint: the checkpoint is never trusted warm, the reopen is a strict replay, and the frontier is exact", () => {
  // the second checkpoint (revision 256) is written by the commit that lands exactly on it: with `kc` credits before it, OPEN is revision 256-kc, pad to 253-kc
  it.each([[0], [2], [N]] as const)(
    "%i credits in the checkpoint: the checkpoint state holds the ACTIVE wait, a PLAIN reopen is forced to the strict audit (no flag given) and derives the exact frontier, and so does an explicit audit",
    async (kc) => {
      const r = await laneRig({ target: 900, pad: [128, 253 - kc] });
      try {
        for (let i = 0; i < kc; i++) await r.advance();
        expect(checkpointOf(r.dir), "the second checkpoint is the one that holds the wait").toBe(
          256,
        );
        expect(markerRevision(r)).toBeGreaterThan(128);
        expect(markerRevision(r)).toBeLessThanOrEqual(256);
        // the live core was seeded at the FIRST checkpoint: its own view is still detached
        expect(openCoreRecoveryEvidence(viewOf(r))).toStrictEqual({
          ok: false,
          failure: "DETACHED",
        });
        const seed = JSON.parse(readFileSync(join(r.dir, headOf(r.dir).state_file), "utf8"));
        expect(JSON.stringify(seed), "the checkpoint holds the ACTIVE wait").toContain(r.x);

        // finish the stages that fall in the TAIL after the checkpoint, then judge a plain and an explicit reopen at the end and at the start
        const dir0 = await closedCopy(r);
        await r.reopen(false);
        const plain = await openCopy(dir0, r); // no audit flag: the ACTIVE interval in the checkpoint forces it
        if (!plain.ok) throw new Error(JSON.stringify(plain.error));
        const forced = expectExactFrontier(
          deriveIf6bRecoveryFrontier(plain.value.store.recoveryEvidence!(), r.x),
          { ...r, store: plain.value.store, dir: dir0 } as unknown as LaneRig,
          kc,
          `kc=${kc} forced audit`,
        );
        await plain.value.close();
        const explicit = await openCopy(dir0, r, { audit: true });
        if (!explicit.ok) throw new Error(JSON.stringify(explicit.error));
        expect(deriveIf6bRecoveryFrontier(explicit.value.store.recoveryEvidence!(), r.x)).toEqual(
          forced,
        );
        await explicit.value.close();

        // the rest of the wait is credited in the tail, on the warm-seeded handle, and the answer stays exact
        for (let k = kc; k < N; k++) {
          const res = await r.advance();
          expect((res as any).result.ok, `stage ${k}`).toBe(true);
        }
        const dir1 = await closedCopy(r);
        await r.reopen(false);
        const full = await openCopy(dir1, r);
        if (!full.ok) throw new Error(JSON.stringify(full.error));
        expectExactFrontier(
          deriveIf6bRecoveryFrontier(full.value.store.recoveryEvidence!(), r.x),
          { ...r, store: full.value.store, dir: dir1 } as unknown as LaneRig,
          N,
          `kc=${kc} complete`,
        );
        await full.value.close();
      } finally {
        await r.close();
      }
    },
    300_000,
  );
});

describe("WAIT-4B.2c fail closed: no historical proof, however damaged, absent or substituted, is ever read as absent credit", () => {
  /** a rig two stages in, closed and copied: every damaged package below starts from these exact bytes */
  const staged = async () => {
    const r = await laneRig({ target: 900, pad: [128] });
    await r.advance();
    await r.advance();
    const dir = await closedCopy(r);
    return { r, dir };
  };
  const mutateLine = (dir: string, index: number, edit: (line: string) => string) => {
    const path = join(dir, "journal.jsonl");
    const lines = readFileSync(path, "utf8").split("\n");
    lines[index] = edit(lines[index]!);
    writeFileSync(path, lines.join("\n"));
  };
  const flipHex = (line: string) =>
    line.replace(/("entry_sha256":")([0-9a-f])/, (_m, p, c) => p + (c === "0" ? "1" : "0"));
  const refuses = async (dir: string, r: LaneRig, label: string, code: string, audit = true) => {
    const opened = await openCopy(dir, r, { audit });
    expect(opened.ok, `${label}: must not open`).toBe(false);
    if (!opened.ok) expect((opened.error as any).code, label).toBe(code);
    else await opened.value.close();
  };

  it("a corrupt entry BEFORE the checkpoint, a corrupt entry in X's own tail, a truncated journal, a missing history index and a foreign lineage's journal all refuse the audit open", async () => {
    const { r, dir } = await staged();
    const other = await laneRig({ target: 900, pad: [128] });
    try {
      await other.advance();
      await other.advance();
      const foreign = await closedCopy(other);
      const cases: [string, string, (d: string) => void][] = [
        ["corrupt pre-checkpoint entry", "REPLAY_MISMATCH", (d) => mutateLine(d, 10, flipHex)],
        [
          "corrupt first stage entry",
          "REPLAY_MISMATCH",
          (d) => mutateLine(d, markerRevision(r) + 2, flipHex),
        ],
        [
          "truncated journal",
          "JOURNAL_TRUNCATED",
          (d) => truncateSync(join(d, "journal.jsonl"), headOf(d).journal_bytes - 7),
        ],
        [
          "missing history index",
          "INTEGRITY_JOURNAL",
          (d) => rmSync(join(d, "history"), { recursive: true, force: true }),
        ],
        [
          "foreign lineage journal",
          "INTEGRITY_JOURNAL",
          (d) => cpSync(join(foreign, "journal.jsonl"), join(d, "journal.jsonl")),
        ],
      ];
      for (const [label, code, damage] of cases) {
        const copy = tempCopy(dir);
        damage(copy);
        await refuses(copy, r, label, code);
        // and a plain reopen never turns the same damage into a DERIVED answer either: it refuses, or it opens detached
        const plain = await openCopy(copy, r, { audit: false });
        if (plain.ok) {
          expect(
            deriveIf6bRecoveryFrontier(plain.value.store.recoveryEvidence!(), r.x),
            `${label}: plain`,
          ).toStrictEqual({
            status: "UNAVAILABLE",
            reason: "UNQUALIFIED",
          });
          await plain.value.close();
        }
      }
      // the undamaged control still derives, so the refusals above are the damage and nothing else
      const control = await openCopy(tempCopy(dir), r, { audit: true });
      if (!control.ok) throw new Error(JSON.stringify(control.error));
      expectExactFrontier(
        deriveIf6bRecoveryFrontier(control.value.store.recoveryEvidence!(), r.x),
        { ...r, store: control.value.store, dir } as unknown as LaneRig,
        2,
        "control",
      );
      await control.value.close();
    } finally {
      await other.close();
      await r.close();
    }
  }, 300_000);

  it("on a core the audit rebuilt: a stale view, a mixed source, a source whose journal answers are another lineage's, and a different X are each UNAVAILABLE, never zero credit", async () => {
    const { r, dir } = await staged();
    const other = await laneRig({ target: 900, pad: [128] });
    try {
      await other.advance();
      await other.advance();
      const foreignDir = await closedCopy(other);
      const a = await openCopy(tempCopy(dir), r, { audit: true });
      const b = await openCopy(tempCopy(foreignDir), other, { audit: true });
      if (!a.ok || !b.ok) throw new Error("audit open");
      try {
        const live = (store: typeof a.value.store, x = r.x) =>
          deriveIf6bRecoveryFrontier(store.recoveryEvidence!(), x);
        expect(derived(live(a.value.store)).credited).toHaveLength(2);
        // (1) stale: the core adopts one more owner stage, the earlier view is a different cut
        const old = a.value.store.recoveryEvidence!();
        await advanceWorkshopWaitStage(a.value.store, r.x, r.signed.fixture.noticeSource);
        expect(deriveIf6bRecoveryFrontier(old, r.x)).toStrictEqual({
          status: "UNAVAILABLE",
          reason: "STALE",
        });
        expect(derived(live(a.value.store)).credited).toHaveLength(3);
        // (2) a different X is not this wait: the fence names exactly one ACTIVE X
        const wrong = deriveIf6bRecoveryFrontier(
          a.value.store.recoveryEvidence!(),
          (gmWaitX("session-original-1", "2") as { x: string }).x,
        );
        expect(wrong).toStrictEqual({ status: "UNAVAILABLE", reason: "FENCE" });
        // (3) mixed lineage: the audit core's state and fence with ANOTHER lineage's journal answers (the two campaigns hold the same X) are refused as credit evidence
        const opened = openCoreRecoveryEvidence(a.value.store.recoveryEvidence!());
        if (!opened.ok) throw new Error("open");
        const foreignOpened = openCoreRecoveryEvidence(b.value.store.recoveryEvidence!());
        if (!foreignOpened.ok) throw new Error("open");
        const mixed = {
          ...opened.source,
          committedGroup: foreignOpened.source.committedGroup,
          lookupReceipt: foreignOpened.source.lookupReceipt,
        };
        const answer = evaluateIf6bRecoveryFrontier(mixed as any, r.x);
        expect(answer).toStrictEqual({ status: "UNAVAILABLE", reason: "CREDIT" });
        // (4) the rule-checked record of another lineage cannot qualify this lineage's credits either
        const ledger = {
          ...opened.source,
          ruleCheckedGroupIds: foreignOpened.source.ruleCheckedGroupIds,
        };
        expect(evaluateIf6bRecoveryFrontier(ledger as any, r.x)).toStrictEqual({
          status: "UNAVAILABLE",
          reason: "CREDIT",
        });
        // (5) the foreign core itself still answers ITS OWN exact frontier: the refusals are the mixing, not the other lineage
        expect(derived(live(b.value.store)).credited).toHaveLength(2);
      } finally {
        await a.value.close();
        await b.value.close();
      }
    } finally {
      await other.close();
      await r.close();
    }
  }, 300_000);
});

describe("WAIT-4B.2c whole-operation cost, measured separately (reported evidence; NOT a performance threshold)", () => {
  /**
   * OBSERVED replay coverage: the existing admission's own `committedView` hook is called once for every entry a core adopts while it replays (campaign-core.ts replay path), so counting
   * its calls during an open counts the groups that open actually replayed. Test-only: the test-owned fixture admission's hook is wrapped for the duration of one open and restored;
   * no runtime file is touched. Independent of `head.revision`, which is only the EXPECTED count it is compared with.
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

  /** the cost of ONE recovery on a package whose journal has `unrelated` unrelated revisions before X, 2 of 5 stages credited */
  async function measure(pad: readonly number[]) {
    const r = await laneRig({ target: 900, pad });
    try {
      await r.advance();
      await r.advance();
      const dir = await closedCopy(r);
      const head = headOf(dir);
      const cp = head.checkpoint;
      // ordinary reopen (checkpoint seed plus tail). Fixture copying (`tempCopy`) is done BEFORE each timer starts and is NOT in any `ms` below.
      const plain = countingFs();
      const plainDir = tempCopy(dir);
      const t0 = performance.now();
      const plainOpen = await withReplayCount(r, () => openCopy(plainDir, r, { fs: plain.fs }));
      const plainMs = performance.now() - t0;
      const p = plainOpen.value;
      if (!p.ok) throw new Error(JSON.stringify(p.error));
      await p.value.close();
      const again = countingFs();
      const p2 = await openCopy(tempCopy(dir), r, { fs: again.fs });
      if (!p2.ok) throw new Error(JSON.stringify(p2.error));
      await p2.value.close();
      expect(again.c, "the same bytes cost the same reads").toEqual(plain.c);
      // existing audit path: whole-journal strict replay (timer excludes the copy)
      const audit = countingFs();
      const auditDir = tempCopy(dir);
      const t1 = performance.now();
      const auditOpen = await withReplayCount(r, () =>
        openCopy(auditDir, r, { audit: true, fs: audit.fs }),
      );
      const auditMs = performance.now() - t1;
      const a = auditOpen.value;
      if (!a.ok) throw new Error(JSON.stringify(a.error));
      // the frontier read itself: addressed, exact-key lookups on the already-opened core; counted through the opened source
      const opened = openCoreRecoveryEvidence(a.value.store.recoveryEvidence!());
      if (!opened.ok) throw new Error("open");
      const reads = { group: 0, receipt: 0, checked: 0 };
      const counted = {
        ...opened.source,
        committedGroup: (id: string) => (reads.group++, opened.source.committedGroup(id)),
        lookupReceipt: (id: string) => (reads.receipt++, opened.source.lookupReceipt(id)),
        ruleCheckedGroupIds: () => {
          const set = opened.source.ruleCheckedGroupIds();
          return { has: (id: string) => (reads.checked++, set.has(id)) };
        },
      };
      const m = { ...gmWaitFenceMetrics };
      const t2 = performance.now();
      const f = derived(evaluateIf6bRecoveryFrontier(counted as any, r.x));
      const frontierMs = performance.now() - t2;
      expect(f.credited).toHaveLength(2);
      const fence = {
        derivations: gmWaitFenceMetrics.derivations - m.derivations,
        scannedFacts: gmWaitFenceMetrics.scannedFacts - m.scannedFacts,
      };
      await a.value.close();
      return {
        revisions: head.revision as number,
        checkpoint: cp.revision as number,
        journalBytes: head.journal_bytes as number,
        tailBytes: (head.journal_bytes - cp.journal_bytes) as number,
        tailGroups: (head.revision - cp.revision) as number,
        // OBSERVED filesystem counters (`journalBytes`, `journalCalls`, `otherBytes`, `otherCalls`), OBSERVED replayed-group count (`groupsReplayed`, from the admission hook) and a TIMING (`ms`,
        // wall clock of the open only, fixture copying excluded; indicative, never asserted)
        plain: { ...plain.c, groupsReplayed: plainOpen.groups, ms: Math.round(plainMs) },
        plainRepeat: again.c.journalCalls,
        audit: { ...audit.c, groupsReplayed: auditOpen.groups, ms: Math.round(auditMs) },
        frontier: { ...reads, ...fence, ms: Math.round(frontierMs * 100) / 100 },
      };
    } finally {
      await r.close();
    }
  }

  it("ordinary reopen is MEASURED (not tail-only: it is history-proportional in this build); the audit that earns the frontier replays the WHOLE journal and grows with unrelated history; the frontier read is constant", async () => {
    const small = await measure([128]);
    const large = await measure([128, 256, 384]);
    console.info(
      `WAIT-4B.2c COST (T1 mechanism, this runtime): ${JSON.stringify({ small, large })}`,
    );
    // ORDINARY REOPEN is reported, not assumed cheap: in this build the plain open of a checkpoint package performs cold journal lookups (full canonical re-verification) whose volume
    // is NOT limited to the tail and itself grows with history. That is pre-existing behaviour this file neither changes nor relies on; it is recorded only so BLUE does not read a
    // "tail only" claim into it. Determinism is asserted: the same bytes opened twice read exactly the same counters.
    expect(small.plainRepeat).toEqual(small.plain.journalCalls);
    // the audit path is a whole-history strict replay: every journal byte is read (plus the checkpoint's last-entry proof read), and the bytes and groups grow with UNRELATED history
    expect(small.audit.journalBytes).toBeGreaterThanOrEqual(small.journalBytes);
    expect(large.audit.journalBytes).toBeGreaterThanOrEqual(large.journalBytes);
    expect(large.audit.journalBytes).toBeGreaterThan(small.audit.journalBytes);
    // the replayed-group count is OBSERVED through the admission hook and compared with the expected whole-journal count (the head revision): the audit replayed every entry
    expect(small.audit.groupsReplayed).toBe(small.revisions);
    expect(large.audit.groupsReplayed).toBe(large.revisions);
    expect(large.audit.groupsReplayed).toBeGreaterThan(small.audit.groupsReplayed);
    // and the ordinary reopen's OBSERVED replay is only the tail (the checkpoint seeds the rest), even though its cold journal reads are history-proportional
    expect(small.plain.groupsReplayed).toBe(small.tailGroups);
    expect(large.plain.groupsReplayed).toBe(large.tailGroups);
    expect(large.tailGroups).toBeLessThan(128);
    // the indexed frontier read is the same exact-key work for both: it does not scale with unrelated history, derives no fence and scans no fact
    expect(large.frontier.group).toBe(small.frontier.group);
    expect(large.frontier.receipt).toBe(small.frontier.receipt);
    expect(large.frontier.checked).toBe(small.frontier.checked);
    expect(small.frontier.derivations).toBe(0);
    expect(small.frontier.scannedFacts).toBe(0);
    expect(large.frontier.derivations).toBe(0);
    expect(large.frontier.scannedFacts).toBe(0);
  }, 600_000);
});
