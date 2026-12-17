/* eslint-disable @typescript-eslint/no-explicit-any -- the rig pokes at raw journal entries, manifests, the opened evidence source and the store's fact list */
// WAIT-4B.2e (#128) — ORDINARY-REOPEN COST DISCRIMINATION. TEST/EVIDENCE ONLY. SCRIPTED TESTKIT MECHANISM (T1, MECHANISM ONLY): never a live GM wait, an AI GM (T2), a named client (T3), retained
// storage, a retained provider or a production source; H-07 is UNRUN here. The rig is the genuine B3 Lane X IF-6b identity with its signed DISPOSABLE owner fixture, taken to OPEN through the real
// enrolment, marker and OPEN and credited stage by stage through the actual owner route (the WAIT-4B.1/4B.2b/4B.2c/4B.2d rig); unrelated canonical world publications (the real `establishWorld`
// owner route) reach a REAL non-genesis checkpoint (revision 128, 256, 384) BEFORE the wait and the campaign is then reopened the ordinary way. NO runtime file, schema, persisted fact, policy,
// verifier, writer, invoker, trust grant, public interface or spec lock is added or changed by this file, and no existing verification guard is touched.
//
// THE QUESTION. #168/#170 reported that an ordinary reopen's cold journal reads grow with history (877 -> 1645 calls) and left ambiguous whether that is (a) the cost of verifying the RETAINED
// CURRENT canonical facts, which must still be verified, or (b) a cost of UNRELATED HISTORICAL-ONLY publications. Their fixture could not tell: every extra unit of history was a unique
// `establishWorld`, i.e. one more retained current fact as well. This file separates them with test-owned instrumentation only: a byte-counting filesystem over the existing `FsOps` seam whose every
// addressed journal read is ATTRIBUTED to the verifier that asked for it and to the journal entry it actually returned (tests/support/wait-4b2e-reopen-instrument.ts).
//
// WHAT IT SHOWS, ALL OBSERVED ON REAL OPENS OF REAL BYTES (the exact numbers are printed as `WAIT-4B.2e ...` lines and recorded in the PR, never asserted as thresholds):
//  * REPEATED vs UNIQUE: the ordinary open authenticates far fewer DISTINCT journal entries than it performs reads. The surplus is the same ranges being re-read.
//  * ATTRIBUTION: the growth is carried by exactly two fact-walking verifiers; every other phase, and the checkpoint loader's own journal reads, are constant at every depth.
//  * MATCHED PAIR (the discriminator): holding the history BEHIND the checkpoint fixed while only the retained facts vary (the added worlds sit in the post-checkpoint tail) still grows the read
//    count, by re-reading one and the same range; the set of distinct entries authenticated does not change. So the growth tracks the retained-fact walk, not the depth of history behind the seed.
//    It controls the pre-checkpoint history depth ONLY: the tail length varies with the added worlds (5, 45 and 85 replayed groups), so it is not a control of the whole tail.
//    (WAIT-4B.2f, #128, later removed that one repeated read, so the matched pair now expects the reads NOT to grow with tail facts; see the note on that describe block. The numbers quoted above describe the base.)
//  * SUPERSESSION (a second matched pair, over IDENTICAL checkpointed bytes): when a genuine owner stage in the tail supersedes a pre-checkpoint fact, the entry that fact named becomes
//    historical-only and the ordinary open STOPS READING IT (read twice at zero credit, never afterwards; same journal prefix, same checkpoint, same depth). The open pays for the entries retained
//    facts name, not for the journal's bytes. The one historical-only entry it still reads is reached only by the checkpoint loader's own constant rule-checked enumeration, never by a verifier.
//  * COVERAGE SAFEGUARD: every retained current fact behind the checkpoint has its provenance entry authenticated by the ordinary open (the existing full current-fact verification is exercised, not
//    skipped). It is the assertion that any later repair must keep true: it was mutation-checked to fail the moment a verifier stops authenticating a retained fact's entry.
//  * The fresh post-checkpoint proof equals an independent strict replay of the SAME bytes, reads no journal byte of EITHER kind (addressed entry reads AND bulk range reads are both counted over the
//    proof's own window, in calls and in bytes) and derives no fence, and the public path and every seeded core stay as #168/#170 left them. ACTUAL COVERAGE of that comparison: three depths x zero,
//    partial and complete credit for the draft/primary class and branch ONLY, plus the four Economy class x branch cases (draft/forward x primary/contrary) at the base depth with partial credit (k=2).
//    It is not the full Cartesian product.
//  * Every negative fails closed under the existing path and is never read as absent credit.
//
// WHAT IT CANNOT SHOW (an exact evidence limitation, witnessed below, not worked around): a package that adds ONLY obsolete history at a FIXED retained-fact cardinality. TWO witnesses were run on
// this rig: a second `establishWorld` of the same world is refused (VERSION_CONFLICT), and a repeated Temporal kernel `advance` seals one retained `temporal/transaction/<id>` per revision while it
// advances `temporal/state`. Reading `#publish`, the other `CanonicalCampaign` publications built on it share the create-only expectation. That is a statement about THIS rig and THESE witnesses,
// NOT a proof of impossibility across every owner; making such a fixture here would need a synthetic owner fact, a rewritten history or a new law, none of which is authorised.
// The attribution above therefore does NOT prove that historical-only publications are free in general; it proves where THIS build's reads come from.
//
// BASELINE WITNESSES, NOT TIMELESS REQUIREMENTS: the assertions that pin the current repeated-read pattern (the matched-pair and per-phase slope checks) are diagnostic baseline witnesses of this build. A
// separately qualified repair may replace those cost expectations with its own measured behaviour; what must survive it are the integrity and refusal guards (the coverage safeguard and the negatives).
//
// NOT claimed: bounded ordinary reopen, any universal SLA, a performance fix, cost closure, a new rule, runtime activation, a checkpoint-backed runtime consumer (stays HOLD), R-8.1 invoker, R-8.5
// writer, R-8.6 HELD/continuation, R-8.9 activation, or that omitting any verification is acceptable. The existing ordinary-open cost HOLD stays.
import { readFileSync, rmSync, truncateSync, writeFileSync, cpSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { CanonicalCampaign, StageProviderRegistry, TemporalCoordinator } from "@immortalis/engine";
import { OWNER_TEMPORAL_KERNEL } from "@immortalis/contracts";
import { fixtureWorld, publication } from "@immortalis/testkit";
import { gmWaitFenceMetrics } from "../../packages/engine/src/gm-wait-custody.ts";
import { gmWaitX } from "../../packages/engine/src/gm-wait-identity.ts";
import { advanceWorkshopWaitStage } from "../../packages/engine/src/owners/workshop/lane-x.ts";
import { openCoreFreshIntervalEvidence } from "../../packages/engine/src/commit/campaign-core.ts";
import {
  deriveIf6bFreshIntervalFrontier,
  deriveIf6bRecoveryFrontier,
  evaluateIf6bRecoveryFrontier,
  type If6bRecoveryFrontier,
} from "../../packages/engine/src/temporal/if6b-stage.ts";
import { journalOf, manifestOf, txOf } from "./b2-support.ts";
import { EXPECTED_ROSTER, laneRig, snap, type LaneRig } from "../support/wait-4b1-lane-rig.ts";
import { copyDir as tempCopy, tempDir } from "../support/tmp.ts";
import {
  attributingFs,
  openAttributed,
  type Attribution,
} from "../support/wait-4b2e-reopen-instrument.ts";
import { openWorkshop } from "../support/b3-opening.ts";
import { signedWorkshopLaneX } from "../support/b3-lane-x.ts";

const N = EXPECTED_ROSTER.length;
const CREDITS = [0, 2, N] as const;
/** the fact-walking verifiers: the only phases whose reads may grow with the retained facts. Anything else growing is a finding. */
const FACT_WALKERS = ["verifyMsIntegrity", "verifyCanonicalIntegrity"] as const;

// ---------------------------------------------------------------------------------------------------------------------------
// helpers

const sha = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
const journalSha = (dir: string) => sha(join(dir, "journal.jsonl"));
const headOf = (dir: string) => manifestOf(dir).head;
const derived = (f: If6bRecoveryFrontier) => {
  if (f.status !== "DERIVED") throw new Error(`expected DERIVED, got ${JSON.stringify(f)}`);
  return f;
};
const printable = (a: Attribution) => {
  const { revisionsRead, perRevision, readers, ...rest } = a;
  void revisionsRead;
  void perRevision;
  void readers;
  return rest;
};

/** the OWNER stage groups the owner route actually committed under this X, read from the DURABLE journal, independent of every evaluator */
const stagesOf = (dir: string, x: string) =>
  journalOf(dir).filter(
    (e) => e.group.cause === `transaction:${txOf(x)}` && e.group.owner !== OWNER_TEMPORAL_KERNEL,
  );

/** the exact frontier a wait with `k` of the roster credited must answer, judged from the DURABLE journal and the roster, never from the evaluator under test */
function expectExact(f: If6bRecoveryFrontier, x: string, dir: string, k: number, label: string) {
  const d = derived(f);
  expect(d.x, label).toBe(x);
  expect(
    d.due.map((s) => s.at.value),
    label,
  ).toEqual(EXPECTED_ROSTER.map(([at]) => at));
  expect(d.credited, label).toHaveLength(k);
  expect(d.unresolved, label).toHaveLength(N - k);
  const truth = stagesOf(dir, x);
  expect(truth, `${label}: the journal holds exactly the credited stages`).toHaveLength(k);
  expect(
    d.credited.map(({ groupId, intentId, revision }) => ({ groupId, intentId, revision })),
    label,
  ).toEqual(
    truth.map((e) => ({
      groupId: e.group.group_id,
      intentId: e.group.intent_id,
      revision: e.revision,
    })),
  );
  if (k < N) expect(d.frontier, label).toStrictEqual(d.unresolved[0]);
  else expect(d.frontier, label).toBeNull();
  return d;
}

interface Pkg {
  readonly name: string;
  readonly r: LaneRig;
  /** closed, private copies of the package as it stood at `k` credits (the live handle goes on afterwards) */
  readonly at: Map<number, string>;
}
const PKGS = new Map<string, Pkg>();
const pkg = (name: string) => PKGS.get(name)!;

async function build(name: string, o: Parameters<typeof laneRig>[0], credits: readonly number[]) {
  const r = await laneRig({ target: 900, ...o });
  const at = new Map<number, string>();
  let k = 0;
  for (const want of credits) {
    while (k < want) {
      expect(((await r.advance()) as any).result.ok, `${name}: stage ${k}`).toBe(true);
      k++;
    }
    await r.active.close();
    at.set(want, tempCopy(r.dir));
    await r.reopen(false);
  }
  PKGS.set(name, { name, r, at });
}

/** what an ordinary open of a private copy of the package at `k` credits actually did, the facts it was left holding, and the fresh proof read off it */
async function ordinary(name: string, k: number, label = `${name} k=${k}`) {
  const p = pkg(name);
  const dir = tempCopy(p.at.get(k)!);
  const head = headOf(dir);
  const original = journalSha(dir);
  const { opened, io, attribution } = await openAttributed(dir, p.r, {
    stateFile: head.state_file,
  });
  if (!opened.ok) throw new Error(`${label}: ${JSON.stringify(opened.error)}`);
  const store = opened.value.store as any;
  try {
    // 1. the coverage the open achieved, judged against the DURABLE journal and the retained facts the open itself holds
    const entries = journalOf(dir);
    const groupRev = new Map(entries.map((e) => [e.group.group_id, e.revision]));
    const facts = store.listFacts() as any[];
    const named = new Set<number>(facts.map((f) => groupRev.get(f.provenance.group_id)!));
    const namedBehind = [...named].filter((rv) => rv <= head.checkpoint.revision);
    const historicalOnly = entries.map((e) => e.revision).filter((rv) => !named.has(rv));
    const coverage = {
      retainedFacts: facts.length,
      retainedBehindCheckpoint: facts.filter(
        (f) => groupRev.get(f.provenance.group_id)! <= head.checkpoint.revision,
      ).length,
      namedBehind,
      /** retained-fact provenance entries behind the checkpoint that this open did NOT authenticate: the safeguard witness requires none */
      notAuthenticated: namedBehind.filter((rv) => !attribution.revisionsRead.has(rv)),
      /** entries this open read that NO retained fact names: a fixed, depth-independent set, or a finding */
      readButUnnamed: [...attribution.revisionsRead]
        .filter((rv) => !named.has(rv))
        .sort((a, b) => a - b),
      /** journal entries no retained fact names (historical-only), and which of those this open never touched */
      historicalOnly,
      historicalOnlyNeverRead: historicalOnly.filter((rv) => !attribution.revisionsRead.has(rv)),
    };
    // 2. the fresh proof read off this very core: nonwriting, no journal byte, no fence derivation, no fact scan
    const rigView = { ...p.r, store, dir } as unknown as LaneRig;
    const before = snap(rigView);
    const metrics = { ...gmWaitFenceMetrics };
    const commit = vi.spyOn(store, "commit");
    const afterOpen = {
      journal: io.journal.length,
      index: io.index.length,
      bulkCalls: io.bulk.calls,
      bulkBytes: io.bulk.bytes,
    };
    const fresh = deriveIf6bFreshIntervalFrontier(store.freshIntervalEvidence(), p.r.x);
    const proof = {
      /** ADDRESSED journal reads (one entry each) inside the proof's own window, in calls and in bytes */
      journalCalls: io.journal.length - afterOpen.journal,
      journalBytes: io.journal.slice(afterOpen.journal).reduce((n, j) => n + j.length, 0),
      /** BULK journal reads (a whole range or file: a tail replay or a strict audit) inside the same window, counted separately */
      bulkCalls: io.bulk.calls - afterOpen.bulkCalls,
      bulkBytes: io.bulk.bytes - afterOpen.bulkBytes,
      indexCalls: io.index.length - afterOpen.index,
      derivations: gmWaitFenceMetrics.derivations - metrics.derivations,
      scannedFacts: gmWaitFenceMetrics.scannedFacts - metrics.scannedFacts,
    };
    expect(snap(rigView), `${label}: the proof moved something`).toEqual(before);
    expect(commit, `${label}: the proof committed`).not.toHaveBeenCalled();
    commit.mockRestore();
    return { head, dir, original, attribution, coverage, fresh, proof, label, k, name };
  } finally {
    await opened.value.close();
  }
}
type Ordinary = Awaited<ReturnType<typeof ordinary>>;

/** the proof's measured window must show ZERO journal work of EITHER kind: addressed (calls, bytes) AND bulk (calls, bytes) */
const expectNoJournalWork = (proof: Ordinary["proof"], label: string) => {
  expect(proof.journalCalls, `${label}: addressed journal calls in the proof window`).toBe(0);
  expect(proof.journalBytes, `${label}: addressed journal bytes in the proof window`).toBe(0);
  expect(proof.bulkCalls, `${label}: bulk journal calls in the proof window`).toBe(0);
  expect(proof.bulkBytes, `${label}: bulk journal bytes in the proof window`).toBe(0);
};

/** the explicit audit of the same bytes, attributed separately (the existing strict replay: whole-journal) */
async function audit(name: string, k: number, label = `${name} k=${k}`) {
  const p = pkg(name);
  const dir = tempCopy(p.at.get(k)!);
  const head = headOf(dir);
  const { opened, attribution } = await openAttributed(dir, p.r, {
    audit: true,
    stateFile: head.state_file,
  });
  if (!opened.ok) throw new Error(`${label}: ${JSON.stringify(opened.error)}`);
  try {
    const store = opened.value.store as any;
    const strict = deriveIf6bRecoveryFrontier(store.recoveryEvidence!(), p.r.x);
    expect(store.head(), `${label}: the very same head`).toMatchObject({
      revision: head.revision,
      state_sha256: head.state_sha256,
      journal_head_sha256: head.journal_head_sha256,
    });
    return { dir, head, attribution, strict };
  } finally {
    await opened.value.close();
  }
}

const memo = <A extends unknown[], T>(fn: (...a: A) => Promise<T>) => {
  const m = new Map<string, Promise<T>>();
  return (...a: A) => {
    const k = JSON.stringify(a);
    if (!m.has(k)) m.set(k, fn(...a));
    return m.get(k)!;
  };
};
const ord = memo(ordinary);
const aud = memo(audit);

// ---------------------------------------------------------------------------------------------------------------------------

const SCENARIOS = [
  ["draft/primary", "D128", false, false],
  ["draft/contrary", "C-draft-contrary", false, true],
  ["forward/primary", "C-forward-primary", true, false],
  ["forward/contrary", "C-forward-contrary", true, true],
] as const;

beforeAll(async () => {
  // three matched depths, X wholly fresh after a real checkpoint (128 / 256 / 384), zero, partial and complete credit at each
  await build("D128", { pad: [128] }, CREDITS);
  await build("D256", { pad: [128, 256] }, CREDITS);
  await build("D384", { pad: [128, 256, 384] }, CREDITS);
  // the MATCHED PAIR: history behind the checkpoint FIXED at 128, only the retained facts vary (the added worlds sit in the post-checkpoint tail, before the wait is begun)
  await build("T40", { pad: [168] }, [2]);
  await build("T80", { pad: [208] }, [2]);
  // the prior #170 cases (Economy class x primary/actual World-State contrary branch) at the base depth
  for (const [, name, forward, revoke] of SCENARIOS.slice(1))
    await build(name, { pad: [128], forward, revoke }, [2]);
  // the checkpoint holds the ACTIVE wait (checkpoint 256, two credits inside it): a plain reopen is forced to the strict audit
  await build("ACTIVE256", { pad: [128, 253 - 2] }, [2]);
  // the checkpoint already holds the wait's immutable MARKER (opened after it)
  await build("MARKER256", { pad: [128], padBeforeOpen: [256] }, [2]);
}, 1_200_000);

afterAll(async () => {
  for (const p of PKGS.values()) await p.r.close();
});

// ---------------------------------------------------------------------------------------------------------------------------

describe("WAIT-4B.2e reproduction on the exact base (recorded, never forced to the old numbers)", () => {
  it("the three matched depths: a real checkpoint at 128/256/384, X wholly after it; the same bytes opened twice read exactly the same ranges", async () => {
    for (const [name, cp] of [
      ["D128", 128],
      ["D256", 256],
      ["D384", 384],
    ] as const) {
      const a = await ord(name, 2);
      expect(a.head.checkpoint.revision, name).toBe(cp);
      const b = await ordinary(name, 2, `${name} repeat`);
      for (const f of [
        "calls",
        "uniqueRanges",
        "distinctRevisions",
        "bytes",
        "uniqueBytes",
      ] as const)
        expect(b.attribution.journal[f], `${name}: ${f} is deterministic`).toBe(
          a.attribution.journal[f],
        );
      expect(b.attribution.journal.byPhase, `${name}: per-phase reads are deterministic`).toEqual(
        a.attribution.journal.byPhase,
      );
      expect(b.attribution.index.calls, `${name}: index reads are deterministic`).toBe(
        a.attribution.index.calls,
      );
      console.info(
        `WAIT-4B.2e REPRODUCTION ${name} (T1 mechanism, this runtime): ${JSON.stringify({ revisions: a.head.revision, checkpoint: cp, tailGroups: a.head.revision - cp, journalBytes: a.head.journal_bytes, ...printable(a.attribution), coverage: { retainedFacts: a.coverage.retainedFacts, retainedBehindCheckpoint: a.coverage.retainedBehindCheckpoint, readButUnnamed: a.coverage.readButUnnamed, historicalOnly: a.coverage.historicalOnly, historicalOnlyNeverRead: a.coverage.historicalOnlyNeverRead }, proof: a.proof })}`,
      );
    }
  }, 600_000);

  it("the ordinary open replays exactly the TAIL (observed), whatever the depth behind the seed: it is not a history replay", async () => {
    for (const name of ["D128", "D256", "D384", "T40", "T80"] as const) {
      const a = await ord(name, 2);
      expect(a.attribution.replayedGroups, name).toBe(a.head.revision - a.head.checkpoint.revision);
      expect(
        a.head.revision - a.head.checkpoint.revision,
        `${name}: a tail, bounded by the checkpoint interval`,
      ).toBeLessThan(128);
    }
  }, 600_000);
});

describe("WAIT-4B.2e ATTRIBUTION: where the ordinary open's journal reads come from (three matched depths, X two of five credited)", () => {
  it("REPEATED vs UNIQUE: far fewer distinct entries are authenticated than reads are performed, and every addressed read lies inside the verified, pre-checkpoint prefix", async () => {
    for (const name of ["D128", "D256", "D384"] as const) {
      const a = await ord(name, 2);
      const j = a.attribution.journal;
      expect(j.calls, `${name}: reads repeat`).toBeGreaterThan(j.uniqueRanges);
      expect(j.uniqueRanges, `${name}: one range per distinct entry`).toBe(j.distinctRevisions);
      expect(j.bytes, `${name}: bytes follow calls`).toBeGreaterThan(j.uniqueBytes);
      // every addressed (cold) read is one complete committed entry at or below the checkpoint: nothing uncommitted and nothing in the tail is ever fetched by address
      for (const rv of a.attribution.revisionsRead)
        expect(rv, `${name}: addressed read above the checkpoint`).toBeLessThanOrEqual(
          a.head.checkpoint.revision,
        );
      console.info(
        `WAIT-4B.2e REPEAT ${name}: ${JSON.stringify({ calls: j.calls, uniqueRanges: j.uniqueRanges, repeatFactor: Math.round((j.calls / j.uniqueRanges) * 100) / 100, bytes: j.bytes, uniqueBytes: j.uniqueBytes, topRepeated: j.topRepeated, bySite: j.bySite })}`,
      );
    }
  }, 600_000);

  it("COVERAGE SAFEGUARD: every retained current fact behind the checkpoint has its provenance entry authenticated by the ordinary open (full current-fact verification is exercised, not skipped); what it reads that no retained fact names is one fixed set, at every depth", async () => {
    const fixed: number[][] = [];
    for (const name of ["D128", "D256", "D384"] as const) {
      const a = await ord(name, 2);
      expect(
        a.coverage.notAuthenticated,
        `${name}: a retained fact behind the checkpoint was not authenticated`,
      ).toEqual([]);
      fixed.push(a.coverage.readButUnnamed);
      for (const rv of a.coverage.readButUnnamed)
        expect(
          [...(a.attribution.readers.get(rv) ?? [])],
          `${name}: who reads unnamed rev ${rv}`,
        ).toEqual(["loader"]);
      // the historical-only entries of this rig are the same few at every depth (the padding adds only entries a retained fact names), and the open does not scan them
      expect(
        a.coverage.historicalOnlyNeverRead.length,
        `${name}: some historical-only entry is never read`,
      ).toBeGreaterThan(0);
    }
    expect(fixed[1], "unnamed reads at depth 2 equal depth 1").toEqual(fixed[0]);
    expect(fixed[2], "unnamed reads at depth 3 equal depth 1").toEqual(fixed[0]);
    console.info(`WAIT-4B.2e COVERAGE: ${JSON.stringify({ readButUnnamed: fixed[0] })}`);
  }, 600_000);

  it("PER-PHASE: only the two fact-walking verifiers grow with depth, linearly in the retained facts; the checkpoint loader's own journal reads and every other phase are constant", async () => {
    const [a, b, c] = [await ord("D128", 2), await ord("D256", 2), await ord("D384", 2)];
    const phases = new Set([a, b, c].flatMap((x) => Object.keys(x.attribution.journal.byPhase)));
    const grew: string[] = [];
    for (const ph of phases) {
      const [x, y, z] = [a, b, c].map((o) => o.attribution.journal.byPhase[ph] ?? 0) as [
        number,
        number,
        number,
      ];
      if (x === y && y === z) continue;
      grew.push(ph);
      // linear in the retained facts: the marginal reads per added retained fact are the same across both depth steps (no superlinear history term)
      expect((y - x) * (c.coverage.retainedFacts - b.coverage.retainedFacts), `${ph}: linear`).toBe(
        (z - y) * (b.coverage.retainedFacts - a.coverage.retainedFacts),
      );
    }
    expect(grew.length, "some phase must carry the growth").toBeGreaterThan(0);
    for (const ph of grew)
      expect(FACT_WALKERS as readonly string[], `${ph} grows with depth`).toContain(ph);
    expect(
      a.attribution.journal.byPhase["loader"] ?? 0,
      "the loader's own addressed journal reads",
    ).toBe(c.attribution.journal.byPhase["loader"] ?? 0);
    // the total is linear in retained facts too
    expect(
      (b.attribution.journal.calls - a.attribution.journal.calls) *
        (c.coverage.retainedFacts - b.coverage.retainedFacts),
    ).toBe(
      (c.attribution.journal.calls - b.attribution.journal.calls) *
        (b.coverage.retainedFacts - a.coverage.retainedFacts),
    );
    const perFact = (x: Ordinary, y: Ordinary, ph: string) =>
      ((y.attribution.journal.byPhase[ph] ?? 0) - (x.attribution.journal.byPhase[ph] ?? 0)) /
      (y.coverage.retainedFacts - x.coverage.retainedFacts);
    console.info(
      `WAIT-4B.2e PER-PHASE: ${JSON.stringify({ grew, marginalReadsPerAddedRetainedFact: Object.fromEntries(grew.map((ph) => [ph, perFact(a, b, ph)])), total: (b.attribution.journal.calls - a.attribution.journal.calls) / (b.coverage.retainedFacts - a.coverage.retainedFacts), byPhase: { D128: a.attribution.journal.byPhase, D256: b.attribution.journal.byPhase, D384: c.attribution.journal.byPhase } })}`,
    );
  }, 600_000);

  it("INDEX nodes and STATE: history depth shows up as trie depth (a slow, sub-linear growth of the loader's index reads); the checkpoint state read is proportional to the retained facts", async () => {
    const [a, c] = [await ord("D128", 2), await ord("D384", 2)];
    const history = c.head.revision / a.head.revision;
    const loader = (x: Ordinary) => x.attribution.index.byPhase["loader"] ?? 0;
    expect(
      loader(c) / loader(a),
      "loader index reads grow far more slowly than history",
    ).toBeLessThan(1 + (history - 1) / 4);
    expect(c.attribution.stateFileBytes, "the checkpoint snapshot is read whole").toBeGreaterThan(
      a.attribution.stateFileBytes,
    );
    expect(
      c.attribution.stateFileBytes / a.attribution.stateFileBytes,
      "and it follows the retained facts",
    ).toBeLessThan((c.coverage.retainedFacts / a.coverage.retainedFacts) * 1.5);
    console.info(
      `WAIT-4B.2e INDEX/STATE: ${JSON.stringify({ D128: { loaderIndexCalls: loader(a), indexByPhase: a.attribution.index.byPhase, stateFileBytes: a.attribution.stateFileBytes, retainedFacts: a.coverage.retainedFacts }, D384: { loaderIndexCalls: loader(c), indexByPhase: c.attribution.index.byPhase, stateFileBytes: c.attribution.stateFileBytes, retainedFacts: c.coverage.retainedFacts } })}`,
    );
  }, 600_000);
});

describe("WAIT-4B.2e MATCHED PAIR: history behind the checkpoint FIXED at 128, only the retained facts vary (the added worlds are in the post-checkpoint tail, so the tail length varies too)", () => {
  // WAIT-4B.2f (#128) UPDATED THIS DIAGNOSTIC BASELINE WITNESS, AND ONLY THIS ONE. On the exact base (9304cf5) the reads grew with the added retained facts: exactly ONE more read of the same
  // range (the last Completion-chain receipt) per added fact, in `verifyMsIntegrity` alone (D128 876, T40 916, T80 956 addressed calls; that range 153 / 193 / 233 times). WAIT-4B.2f reads that
  // receipt once per verification pass instead of once per fact. The entries authenticated are unchanged and every fact's OWN provenance read is kept, so the added tail facts now add NO addressed
  // journal read: the expectation below is the candidate's measured behaviour, not a weakened guard. Everything that proves coverage (the safeguard, the fail-closed negatives) is untouched.
  it("the set of entries the open authenticates does not change, and neither do the reads: facts added in the tail add no addressed journal read (they added one re-read each on the base)", async () => {
    const family = [await ord("D128", 2), await ord("T40", 2), await ord("T80", 2)];
    for (const f of family) expect(f.head.checkpoint.revision, f.label).toBe(128);
    // the retained facts vary (each added revision is exactly one retained current fact) while the checkpointed history does not
    expect(family[1]!.coverage.retainedFacts).toBeGreaterThan(family[0]!.coverage.retainedFacts);
    expect(family[2]!.coverage.retainedFacts).toBeGreaterThan(family[1]!.coverage.retainedFacts);
    expect(
      family[1]!.coverage.retainedBehindCheckpoint,
      "the added facts are all after the checkpoint",
    ).toBe(family[0]!.coverage.retainedBehindCheckpoint);
    const base = family[0]!;
    for (const f of family.slice(1)) {
      const added = f.coverage.retainedFacts - base.coverage.retainedFacts;
      const j = f.attribution.journal;
      // what is authenticated is UNCHANGED...
      expect(j.uniqueRanges, `${f.label}: distinct ranges`).toBe(
        base.attribution.journal.uniqueRanges,
      );
      expect(j.distinctRevisions, `${f.label}: distinct entries`).toBe(
        base.attribution.journal.distinctRevisions,
      );
      expect(j.uniqueBytes, `${f.label}: distinct bytes`).toBe(
        base.attribution.journal.uniqueBytes,
      );
      expect(
        [...f.attribution.revisionsRead].sort((x, y) => x - y),
        `${f.label}: the very same entries`,
      ).toEqual([...base.attribution.revisionsRead].sort((x, y) => x - y));
      // ...and so are the reads: the repeated per-fact re-read of one receipt (the growth on the base) is gone, so facts added in the tail change no addressed journal read in any phase
      expect(added, `${f.label}: facts were added`).toBeGreaterThan(0);
      expect(j.calls, `${f.label}: reads do not grow with tail facts`).toBe(
        base.attribution.journal.calls,
      );
      expect(j.bytes, `${f.label}: bytes do not grow with tail facts`).toBe(
        base.attribution.journal.bytes,
      );
      expect(j.topRepeated, `${f.label}: the most-re-read range is unchanged`).toEqual(
        base.attribution.journal.topRepeated,
      );
      expect(j.byPhase, `${f.label}: no phase moved`).toEqual(base.attribution.journal.byPhase);
    }
    console.info(
      `WAIT-4B.2e MATCHED PAIR (checkpoint fixed at 128): ${JSON.stringify(family.map((f) => ({ label: f.label, revisions: f.head.revision, retainedFacts: f.coverage.retainedFacts, retainedBehindCheckpoint: f.coverage.retainedBehindCheckpoint, calls: f.attribution.journal.calls, uniqueRanges: f.attribution.journal.uniqueRanges, topRepeated: f.attribution.journal.topRepeated, byPhase: f.attribution.journal.byPhase, replayedGroups: f.attribution.replayedGroups, ms: f.attribution.ms })))}`,
    );
  }, 600_000);

  it("the same law across the checkpointed depths: the growth over unique reads is repeated re-reading, and the distinct entries authenticated are exactly the retained facts' own", async () => {
    const [a, b, c] = [await ord("D128", 2), await ord("D256", 2), await ord("D384", 2)];
    for (const x of [a, b, c]) {
      // the entries authenticated are the retained facts' provenance entries behind the checkpoint (plus the fixed unnamed set): the depth enters ONLY through how many retained facts sit behind it
      const named = new Set(x.coverage.namedBehind);
      const rest = [...x.attribution.revisionsRead].filter((rv) => !named.has(rv));
      expect(
        rest.sort((p, q) => p - q),
        `${x.label}: nothing read beyond the retained facts' own entries and the fixed unnamed set`,
      ).toEqual(x.coverage.readButUnnamed);
    }
    // every extra unit of depth in this rig is one retained fact: depth and facts cannot be varied apart here (see the limitation witnesses below)
    expect(b.coverage.retainedFacts - a.coverage.retainedFacts).toBe(
      b.head.revision - a.head.revision,
    );
    expect(c.coverage.retainedFacts - b.coverage.retainedFacts).toBe(
      c.head.revision - b.head.revision,
    );
  }, 600_000);
});

describe("WAIT-4B.2e fixed fresh X at zero, partial and complete credit, over IDENTICAL checkpointed bytes: an entry that an owner stage makes obsolete stops being read", () => {
  it.each(["D128", "D256", "D384"] as const)(
    "%s: the read set can only SHRINK as credits accrue, and what drops out is exactly what became named by no retained fact; the tail stays the tail",
    async (name) => {
      const rows = [await ord(name, 0), await ord(name, 2), await ord(name, N)];
      const [r0, ...later] = rows as [Ordinary, ...Ordinary[]];
      for (const row of rows) {
        // identical checkpointed bytes: one checkpoint, one journal prefix, only the post-checkpoint tail differs
        expect(row.head.checkpoint.revision, row.label).toBe(r0.head.checkpoint.revision);
        expect(row.head.checkpoint.journal_bytes, row.label).toBe(r0.head.checkpoint.journal_bytes);
        expect(row.attribution.replayedGroups, `${row.label}: the tail`).toBe(
          row.head.revision - row.head.checkpoint.revision,
        );
        expect(
          row.coverage.notAuthenticated,
          `${row.label}: a retained fact behind the checkpoint was not authenticated`,
        ).toEqual([]);
      }
      const evidence = [];
      for (const row of later) {
        const dropped = [...r0.attribution.revisionsRead].filter(
          (rv) => !row.attribution.revisionsRead.has(rv),
        );
        const added = [...row.attribution.revisionsRead].filter(
          (rv) => !r0.attribution.revisionsRead.has(rv),
        );
        // nothing NEW behind the checkpoint is authenticated because a tail stage ran...
        expect(added, `${row.label}: a new historical entry was read`).toEqual([]);
        // ...and an entry stops being read exactly when a genuine owner stage supersedes the fact that named it: it was named at zero credit, it is named by NO retained fact now
        expect(
          dropped.length,
          `${row.label}: this rig holds a natural case of an entry becoming obsolete`,
        ).toBeGreaterThan(0);
        for (const rv of dropped) {
          expect(
            r0.coverage.namedBehind,
            `${row.label}: rev ${rv} was named at zero credit`,
          ).toContain(rv);
          expect(
            row.coverage.historicalOnly,
            `${row.label}: rev ${rv} is now historical-only`,
          ).toContain(rv);
          expect(
            row.attribution.perRevision.get(rv) ?? 0,
            `${row.label}: rev ${rv} is no longer read`,
          ).toBe(0);
          expect(
            r0.attribution.perRevision.get(rv) ?? 0,
            `${row.label}: rev ${rv} was read at zero credit`,
          ).toBeGreaterThan(0);
        }
        expect(row.attribution.journal.uniqueRanges, `${row.label}: distinct ranges`).toBe(
          r0.attribution.journal.uniqueRanges - dropped.length,
        );
        // a historical-only entry the open still reads is reached ONLY by the checkpoint loader's own constant enumeration, never by a fact-walking verifier
        for (const rv of row.coverage.readButUnnamed)
          expect(
            [...(row.attribution.readers.get(rv) ?? [])],
            `${row.label}: who reads unnamed rev ${rv}`,
          ).toEqual(["loader"]);
        evidence.push({
          k: row.k,
          dropped,
          droppedReadsAtZeroCredit: dropped.map((rv) => r0.attribution.perRevision.get(rv)),
          historicalOnly: row.coverage.historicalOnly,
        });
      }
      console.info(
        `WAIT-4B.2e CREDITS ${name}: ${JSON.stringify({ rows: rows.map((r) => ({ k: r.k, revisions: r.head.revision, retainedFacts: r.coverage.retainedFacts, calls: r.attribution.journal.calls, uniqueRanges: r.attribution.journal.uniqueRanges, replayedGroups: r.attribution.replayedGroups })), obsolescence: evidence })}`,
      );
    },
    600_000,
  );
});

describe("WAIT-4B.2e the fresh proof against an independent strict replay of the SAME bytes, at three depths and every credit count", () => {
  it.each(["D128", "D256", "D384"] as const)(
    "%s: fresh == strict replay, exact against the durable journal, journal bytes and head unchanged by every read; the proof reads no journal byte and derives no fence",
    async (name) => {
      for (const k of CREDITS) {
        const o = await ord(name, k);
        const label = `${name} k=${k}`;
        const x = pkg(name).r.x;
        const fresh = expectExact(o.fresh, x, o.dir, k, `${label}: fresh`);
        const a = await aud(name, k);
        const strict = expectExact(a.strict, x, a.dir, k, `${label}: strict`);
        expect(fresh, `${label}: fresh equals the independent strict replay`).toEqual(strict);
        expect(journalSha(o.dir), `${label}: the ordinary open rewrote the journal`).toBe(
          o.original,
        );
        expect(journalSha(a.dir), `${label}: the audit rewrote the journal`).toBe(o.original);
        // the proof: addressed index reads for ABSENCE only (never the journal), no fence derivation, no fact scan
        // the instrument does see this open's own bulk (tail) read, so a zero in the proof window is a measurement and not a blind spot
        expect(
          o.attribution.bulk.calls,
          `${label}: the open's tail read is counted as bulk`,
        ).toBeGreaterThan(0);
        expectNoJournalWork(o.proof, label);
        expect(o.proof.derivations, `${label}: a fence derivation ran`).toBe(0);
        expect(o.proof.scannedFacts, `${label}: facts were scanned`).toBe(0);
        expect(o.proof.indexCalls, `${label}: the proof is addressed`).toBeGreaterThan(0);
        // and the explicit audit is a different thing: a whole-journal replay (observed), grown with history
        expect(a.attribution.replayedGroups, `${label}: the audit replays every group`).toBe(
          a.head.revision,
        );
        expect(
          a.attribution.bulk.bytes,
          `${label}: the audit reads the whole committed journal`,
        ).toBeGreaterThanOrEqual(a.head.journal_bytes);
      }
    },
    600_000,
  );

  it("the proof, the ordinary open and the explicit audit are three different amounts of work, reported separately (not a threshold); the proof's index reads grow only with trie depth", async () => {
    const rows = [];
    for (const name of ["D128", "D256", "D384"] as const) {
      const o = await ord(name, 2);
      const a = await aud(name, 2);
      rows.push({
        name,
        revisions: o.head.revision,
        retainedFacts: o.coverage.retainedFacts,
        proof: o.proof,
        ordinaryOpen: {
          journalCalls: o.attribution.journal.calls,
          uniqueRanges: o.attribution.journal.uniqueRanges,
          indexCalls: o.attribution.index.calls,
          replayedGroups: o.attribution.replayedGroups,
          ms: o.attribution.ms,
        },
        strictAudit: {
          bulkBytes: a.attribution.bulk.bytes,
          indexCalls: a.attribution.index.calls,
          journalAddressedCalls: a.attribution.journal.calls,
          replayedGroups: a.attribution.replayedGroups,
          ms: a.attribution.ms,
        },
      });
    }
    console.info(
      `WAIT-4B.2e THREE AMOUNTS OF WORK (T1 mechanism, this runtime): ${JSON.stringify(rows)}`,
    );
    const history = rows[2]!.revisions / rows[0]!.revisions;
    expect(
      rows[2]!.proof.indexCalls / rows[0]!.proof.indexCalls,
      "proof index reads grow with trie depth only",
    ).toBeLessThan(1 + (history - 1) / 4);
    expect(rows[2]!.proof.indexCalls, "the proof is the smallest of the three").toBeLessThan(
      rows[2]!.ordinaryOpen.journalCalls,
    );
    expect(rows[2]!.strictAudit.replayedGroups).toBeGreaterThan(
      rows[0]!.strictAudit.replayedGroups,
    );
  }, 600_000);

  it.each(SCENARIOS)(
    "%s at the base depth: the prior #170 cases keep the same cost structure and fresh == strict replay, exact",
    async (scenario, name) => {
      const k = 2;
      const o = await ord(name, k);
      const a = await aud(name, k);
      const x = pkg(name).r.x;
      const fresh = expectExact(o.fresh, x, o.dir, k, `${scenario}: fresh`);
      expect(fresh, `${scenario}: fresh equals strict`).toEqual(
        expectExact(a.strict, x, a.dir, k, `${scenario}: strict`),
      );
      expect(
        o.coverage.notAuthenticated,
        `${scenario}: a retained fact was not authenticated`,
      ).toEqual([]);
      expectNoJournalWork(o.proof, scenario);
      // the same phases carry the reads whatever the Economy class or branch
      const basePhases = Object.keys((await ord("D128", 2)).attribution.journal.byPhase);
      for (const ph of Object.keys(o.attribution.journal.byPhase))
        expect(basePhases, `${scenario}: phase ${ph}`).toContain(ph);
      console.info(
        `WAIT-4B.2e CLASS ${scenario}: ${JSON.stringify({ revisions: o.head.revision, retainedFacts: o.coverage.retainedFacts, calls: o.attribution.journal.calls, uniqueRanges: o.attribution.journal.uniqueRanges, byPhase: o.attribution.journal.byPhase })}`,
      );
    },
    600_000,
  );
});

describe("WAIT-4B.2e instrument self-check (A1): both kinds of journal read are counted, so a zero in the proof window cannot hide one", () => {
  it("an addressed range read, a bulk range read and a whole-file read of the journal each move the right counter; a read of another file moves neither", async () => {
    const dir = tempDir("wait-4b2e-selfcheck-");
    const journal = join(dir, "journal.jsonl");
    const line1 = `${JSON.stringify({ revision: 1, pad: "a".repeat(20) })}\n`;
    const line2 = `${JSON.stringify({ revision: 2, pad: "b".repeat(30) })}\n`;
    writeFileSync(journal, line1 + line2);
    writeFileSync(join(dir, "manifest.json"), "{}");
    const io = attributingFs();
    try {
      io.fs.readRangeSync(journal, 0, Buffer.byteLength(line1));
      expect(io.journal.map((j) => [j.revision, j.length])).toEqual([
        [1, Buffer.byteLength(line1)],
      ]);
      expect(io.bulk, "an addressed read is not bulk").toEqual({ calls: 0, bytes: 0 });
      await io.fs.readRange(journal, Buffer.byteLength(line1), Buffer.byteLength(line2));
      expect(io.bulk, "a bulk range read is counted in calls and bytes").toEqual({
        calls: 1,
        bytes: Buffer.byteLength(line2),
      });
      expect(io.journal.length, "a bulk read is not an addressed read").toBe(1);
      await io.fs.readFile(journal);
      expect(io.bulk.calls, "a whole-file read of the journal is bulk").toBe(2);
      await io.fs.readFile(join(dir, "manifest.json"));
      expect(io.bulk.calls, "another file is not journal work").toBe(2);
      expect(io.journal.length).toBe(1);
      expect(io.other.map((o) => o.file)).toEqual(["manifest.json"]);
    } finally {
      io.restore();
    }
  });
});

describe("WAIT-4B.2e an ACTIVE or inconsistent checkpoint is still a forced strict replay, never a warm proof; a prior marker is never proved fresh", () => {
  it("the checkpoint holds the ACTIVE wait: a plain reopen is forced to replay EVERY group (observed), its core is genesis-seeded so the fresh view is UNQUALIFIED, and the public path derives the exact frontier", async () => {
    const o = await ord("ACTIVE256", 2);
    expect(o.head.checkpoint.revision, "the checkpoint is the one that holds the wait").toBe(256);
    expect(o.attribution.replayedGroups, "forced strict replay of the whole journal").toBe(
      o.head.revision,
    );
    expect(o.fresh, "no warm proof from an ACTIVE checkpoint").toStrictEqual({
      status: "UNAVAILABLE",
      reason: "UNQUALIFIED",
    });
    const a = await aud("ACTIVE256", 2);
    expectExact(a.strict, pkg("ACTIVE256").r.x, a.dir, 2, "ACTIVE256: strict");
    // the cost of that forced replay is a history-proportional strict replay, reported on its own
    console.info(
      `WAIT-4B.2e FORCED STRICT REPLAY: ${JSON.stringify({ revisions: o.head.revision, replayedGroups: o.attribution.replayedGroups, bulkBytes: o.attribution.bulk.bytes, journalAddressedCalls: o.attribution.journal.calls, indexCalls: o.attribution.index.calls, ms: o.attribution.ms })}`,
    );
  }, 600_000);

  it("the checkpoint already holds the wait's MARKER (opened after it): the fresh proof is UNQUALIFIED and the strict replay of the same bytes still derives it", async () => {
    const o = await ord("MARKER256", 2);
    expect(o.head.checkpoint.revision).toBe(256);
    expect(o.fresh).toStrictEqual({ status: "UNAVAILABLE", reason: "UNQUALIFIED" });
    const a = await aud("MARKER256", 2);
    expectExact(a.strict, pkg("MARKER256").r.x, a.dir, 2, "MARKER256: strict");
  }, 600_000);
});

describe("WAIT-4B.2e fail closed under the existing path (at the 256 depth): nothing damaged, stale, foreign, mixed or mis-attributed is ever read as absent credit", () => {
  const at256 = () => ({ r: pkg("D256").r, dir: pkg("D256").at.get(2)! });
  const flipHex = (line: string) =>
    line.replace(
      /("entry_sha256":")([0-9a-f])/,
      (_m, p: string, c: string) => p + (c === "0" ? "1" : "0"),
    );
  const mutateLine = (dir: string, revision: number, edit: (line: string) => string) => {
    const path = join(dir, "journal.jsonl");
    const lines = readFileSync(path, "utf8").split("\n");
    lines[revision - 1] = edit(lines[revision - 1]!);
    writeFileSync(path, lines.join("\n"));
  };
  const open = (dir: string, r: LaneRig, o: { audit?: boolean; admission?: any } = {}) =>
    CanonicalCampaign.open(dir, {
      ...(o.audit ? { audit: true as const } : {}),
      testkitFixtureAdmission: o.admission ?? r.h.admission,
    });
  const refuses = async (
    dir: string,
    r: LaneRig,
    label: string,
    codes: string[],
    o: { audit?: boolean } = {},
  ) => {
    const opened = await open(dir, r, o);
    expect(opened.ok, `${label}: must not open`).toBe(false);
    if (!opened.ok)
      expect(codes, `${label}: ${(opened.error as any).code}`).toContain(
        (opened.error as any).code,
      );
    else await opened.value.close();
  };

  it("an addressed historical entry that a retained fact names, a missing history index, a truncated journal and a foreign lineage's journal each refuse the ORDINARY open; the undamaged control opens and derives", async () => {
    const { r, dir } = at256();
    const o = await ord("D256", 2);
    const named = o.coverage.namedBehind.filter((rv) => rv > 60 && rv < 120)[3]!;
    const foreign = pkg("D128").at.get(2)!;
    const cases: [string, string[], (d: string) => void][] = [
      [
        `corrupt entry ${named} named by a retained fact`,
        ["CANON_INTEGRITY", "INTEGRITY_JOURNAL"],
        (d) => mutateLine(d, named, flipHex),
      ],
      [
        "missing history index",
        ["INTEGRITY_JOURNAL"],
        (d) => rmSync(join(d, "history"), { recursive: true, force: true }),
      ],
      [
        "truncated journal",
        ["JOURNAL_TRUNCATED"],
        (d) => truncateSync(join(d, "journal.jsonl"), headOf(d).journal_bytes - 7),
      ],
      [
        "foreign lineage journal",
        ["JOURNAL_TRUNCATED", "INTEGRITY_JOURNAL", "REPLAY_MISMATCH", "CANON_INTEGRITY"],
        (d) => cpSync(join(foreign, "journal.jsonl"), join(d, "journal.jsonl")),
      ],
    ];
    for (const [label, codes, damage] of cases) {
      const copy = tempCopy(dir);
      damage(copy);
      await refuses(copy, r, label, codes);
    }
    const control = await open(tempCopy(dir), r);
    if (!control.ok) throw new Error(JSON.stringify(control.error));
    try {
      expectExact(
        deriveIf6bFreshIntervalFrontier((control.value.store as any).freshIntervalEvidence(), r.x),
        r.x,
        dir,
        2,
        "control",
      );
    } finally {
      await control.value.close();
    }
  }, 600_000);

  it("a historical-only entry (named by no retained fact) is NOT authenticated by the ordinary open, and the explicit audit refuses it: the ordinary open is not a history scan, the audit still is, and the two are not conflated", async () => {
    const { r, dir } = at256();
    const o = await ord("D256", 2);
    const target = o.coverage.historicalOnlyNeverRead.find((rv) => rv < o.head.checkpoint.revision);
    expect(target, "this rig holds a historical-only entry the open never reads").toBeDefined();
    const copy = tempCopy(dir);
    mutateLine(copy, target!, flipHex);
    const ordinaryOpen = await open(tempCopy(copy), r);
    // the ordinary open authenticates the entries addressed by retained facts, dependencies and the checkpoint proof; it does not read this one
    expect(ordinaryOpen.ok, "the ordinary open reads no historical-only entry").toBe(true);
    if (ordinaryOpen.ok) await ordinaryOpen.value.close();
    await refuses(
      tempCopy(copy),
      r,
      "explicit audit of the same bytes",
      ["REPLAY_MISMATCH", "INTEGRITY_JOURNAL"],
      { audit: true },
    );
    console.info(
      `WAIT-4B.2e HISTORICAL-ONLY ENTRY ${target}: ordinary open does not read it (reported as a measured coverage fact for BLUE; no claim that this is acceptable or sufficient); explicit audit refuses it`,
    );
  }, 600_000);

  it("stale view, different X, wrong checked membership, wrong verifier policy and a mixed lineage are each UNAVAILABLE or forced to the strict path, never zero credit", async () => {
    const { r, dir } = at256();
    const opened = await open(tempCopy(dir), r);
    if (!opened.ok) throw new Error(JSON.stringify(opened.error));
    try {
      const store = opened.value.store as any;
      const live = () => deriveIf6bFreshIntervalFrontier(store.freshIntervalEvidence(), r.x);
      expect(derived(live()).credited).toHaveLength(2);
      // stale: the core adopts one more owner stage, the earlier view is a different cut
      const old = store.freshIntervalEvidence();
      await advanceWorkshopWaitStage(store, r.x, r.signed.fixture.noticeSource);
      expect(deriveIf6bFreshIntervalFrontier(old, r.x)).toStrictEqual({
        status: "UNAVAILABLE",
        reason: "STALE",
      });
      expect(derived(live()).credited).toHaveLength(3);
      // a different X is not this wait
      expect(
        deriveIf6bFreshIntervalFrontier(
          store.freshIntervalEvidence(),
          (gmWaitX("session-original-1", "2") as { x: string }).x,
        ),
      ).toStrictEqual({ status: "UNAVAILABLE", reason: "FENCE" });
      // incorrect checked membership: another record of what the owner rules ran on cannot qualify this wait
      const src = openCoreFreshIntervalEvidence(store.freshIntervalEvidence());
      if (!src.ok) throw new Error("open");
      expect(
        evaluateIf6bRecoveryFrontier(
          { ...src.source, ruleCheckedGroupIds: () => ({ has: () => false }) } as any,
          r.x,
        ),
      ).toStrictEqual({ status: "UNAVAILABLE", reason: "UNQUALIFIED" });
    } finally {
      await opened.value.close();
    }
    // wrong verifier policy: a plain open is forced to ONE strict replay, whose core is not a verified-seed core, so there is no fresh proof
    const changed = Object.create(r.h.admission, {
      checkpointVerifierId: { value: "wait-4b2e-changed-verifier" },
    });
    const forced = await open(tempCopy(dir), r, { admission: changed });
    if (!forced.ok) throw new Error(JSON.stringify(forced.error));
    try {
      expect(
        deriveIf6bFreshIntervalFrontier((forced.value.store as any).freshIntervalEvidence(), r.x),
      ).toStrictEqual({
        status: "UNAVAILABLE",
        reason: "UNQUALIFIED",
      });
    } finally {
      await forced.value.close();
    }
    // a mixed lineage: another campaign's journal answers in this campaign's fresh source are refused as credit evidence
    const other = pkg("C-forward-primary");
    const mine = await open(tempCopy(dir), r);
    const theirs = await open(tempCopy(other.at.get(2)!), other.r);
    if (!mine.ok || !theirs.ok) throw new Error("open");
    try {
      const a = openCoreFreshIntervalEvidence((mine.value.store as any).freshIntervalEvidence());
      const b = openCoreFreshIntervalEvidence((theirs.value.store as any).freshIntervalEvidence());
      if (!a.ok || !b.ok) throw new Error("open");
      expect(
        evaluateIf6bRecoveryFrontier(
          {
            ...a.source,
            committedGroup: b.source.committedGroup,
            lookupReceipt: b.source.lookupReceipt,
          } as any,
          r.x,
        ),
      ).toStrictEqual({ status: "UNAVAILABLE", reason: "CREDIT" });
    } finally {
      await mine.value.close();
      await theirs.value.close();
    }
  }, 600_000);
});

describe("WAIT-4B.2e EXACT EVIDENCE LIMITATION: why no history-only matched fixture was found from this rig (two witnesses, not a proof of impossibility across owners)", () => {
  it("witness 1: a second `establishWorld` of the same world is refused (VERSION_CONFLICT), so that route cannot add history without adding a retained fact", async () => {
    const h0 = await openWorkshop("glassbell", {
      laneX(k: any) {
        return signedWorkshopLaneX(k, true).fixture;
      },
    });
    try {
      const store: any = h0.campaign.store;
      const world = fixtureWorld({ world_id: "wait-4b2e-create-only-probe" });
      const facts0 = store.listFacts().length;
      const first = await h0.campaign.establishWorld({ ...publication(7000), world });
      expect(first.ok, "the first publication commits").toBe(true);
      expect(store.listFacts().length - facts0, "and it is one retained fact").toBe(1);
      const rev = store.head().revision;
      const again = await h0.campaign.establishWorld({
        ...publication(7001),
        world: { ...world, premise: "SYNTHETIC FIXTURE: a changed premise." },
      });
      expect(again.ok, "a second publication of the same key is refused").toBe(false);
      expect(store.head().revision, "nothing was committed").toBe(rev);
      console.info(
        `WAIT-4B.2e LIMITATION create-only: ${JSON.stringify(again.ok ? "ok" : again.error)}`,
      );
    } finally {
      await h0.campaign.close();
    }
  }, 600_000);

  it("witness 2: the Temporal kernel's `advance`, an ADVANCING route this rig can drive repeatedly, leaves one retained sealed record per revision: history and retained facts still move together", async () => {
    const h0 = await openWorkshop("glassbell", {
      laneX(k: any) {
        return signedWorkshopLaneX(k, true).fixture;
      },
    });
    try {
      const store: any = h0.campaign.store;
      const coordinator = new TemporalCoordinator(store, new StageProviderRegistry());
      const keys = () =>
        new Map<string, number>(store.listFacts().map((f: any) => [f.key, f.version]));
      const t0 = coordinator.state()!.value.canonical_time;
      for (let i = 1; i <= 3; i++) {
        const before = keys();
        const rev = store.head().revision;
        const res = await coordinator.advance({
          transaction_id: `wait-4b2e-tx-${i}`,
          cause: `wait-4b2e-cause-${i}`,
          trigger: { kind: "wait-4b2e", ref: `wait-4b2e-ref-${i}` },
          continues: null,
          requested: { target: { unit: t0.unit, value: t0.value + i }, condition: null },
          context: { role: "role.player", permission: "permission.player_choice.commit" },
          publication: { basis: "fixture-basis", secrecy: "fixture-visibility" },
        });
        expect(res.ok, `advance ${i}`).toBe(true);
        const after = keys();
        expect(store.head().revision - rev, "one revision per advance").toBe(1);
        const created = [...after.keys()].filter((k) => !before.has(k));
        const bumped = [...after]
          .filter(([k, v]) => before.has(k) && before.get(k) !== v)
          .map(([k]) => k);
        expect(created, "exactly one retained sealed record is created").toEqual([
          `temporal/transaction/wait-4b2e-tx-${i}`,
        ]);
        expect(bumped, "and only the clock head is advanced").toEqual(["temporal/state"]);
      }
    } finally {
      await h0.campaign.close();
    }
  }, 600_000);
});

// ---------------------------------------------------------------------------------------------------------------------------
// WAIT-4B.2f (#128) — the redundant-receipt-read elimination, measured against the RECORDED BASE. T1 MECHANISM ONLY. The BASE figures are the exact-base (9304cf5, `ms-setup/integrity.ts` blob 15812bbe) measurements
// of THIS rig at each depth and credit count, reproduced on that base twice (a plain run and a same-byte run that opened identical closed package bytes under the verbatim base verifier and the candidate). They are
// recorded witnesses of the base, not thresholds for any later build: a later repair that reads less replaces them with its own measurement.
//
// WHAT IS ASSERTED: (1) what the open AUTHENTICATES is unchanged: the same distinct ranges and distinct bytes at every depth and credit count, and every retained fact behind the checkpoint is still authenticated (the coverage
// safeguard above is untouched); (2) the reads that went away are exactly the repeated read of the ONE receipt `verifyMsIntegrity` re-read for every fact: base calls minus the candidate's equals the retained facts minus the first
// (that receipt is still read once, as its own fact's receipt is), in bytes the same number of that receipt's entry; (3) it happened in `verifyMsIntegrity` alone: no other phase moved; (4) the bulk journal counters stay zero.
// NOT claimed: bounded ordinary reopen, any SLA, that the remaining repeated reads (which are the other verifiers' own, per fact) are acceptable, or cost closure. The ordinary-open cost HOLD stays.
const BASE_2F = {
  D128: {
    0: [882, 5_973_260, 127, 607_474],
    2: [876, 5_924_883, 126, 600_517],
    5: [896, 6_071_594, 126, 600_517],
  },
  D256: {
    0: [1266, 7_851_994, 255, 1_035_736],
    2: [1260, 7_803_617, 254, 1_028_779],
    5: [1280, 7_950_328, 254, 1_028_779],
  },
  D384: {
    0: [1650, 9_730_778, 383, 1_464_024],
    2: [1644, 9_682_401, 382, 1_457_067],
    5: [1664, 9_829_112, 382, 1_457_067],
  },
} as const;
/** the byte length of the one journal entry whose receipt the base re-read for every fact (the last Completion-chain fact's), observed on the base as the most re-read range */
const BASE_2F_LAST_ENTRY_BYTES = 7986;
/**
 * T-ACT2-R1: the figures above are the BASE's. Every journal entry of a custody-policy package carries the projection `null` while no custody
 * stands, i.e. exactly one more key, `,"temporal_custody":null`, in its canonical encoding. This rig holds no custody at any entry, so
 * every authenticated range is that much longer than the base's, and nothing else about what the open reads or authenticates moves. The
 * successor expectations are DERIVED from the base figures and that literal's length, never copied from an observation.
 */
const R1_PROJECTION_BYTES = Buffer.byteLength(',"temporal_custody":null');

describe("WAIT-4B.2f the repeated receipt read is gone: the same entries are authenticated, the surplus reads are not performed (three depths x zero/partial/complete credit)", () => {
  it.each(["D128", "D256", "D384"] as const)(
    "%s: every credit count reads (retained facts - 1) fewer addressed entries than the base, authenticates the same distinct entries, and moves no other phase",
    async (name) => {
      for (const k of CREDITS) {
        const [calls, bytes, uniqueRanges, uniqueBytes] = BASE_2F[name][k];
        const a = await ord(name, k);
        const j = a.attribution.journal;
        const removed = a.coverage.retainedFacts - 1;
        expect(a.coverage.notAuthenticated, `${a.label}: coverage`).toEqual([]);
        expect(j.uniqueRanges, `${a.label}: same distinct ranges`).toBe(uniqueRanges);
        expect(
          j.uniqueBytes,
          `${a.label}: the same distinct entries, each longer by the null projection`,
        ).toBe(uniqueBytes + R1_PROJECTION_BYTES * uniqueRanges);
        expect(j.distinctRevisions, `${a.label}: one range per distinct entry`).toBe(uniqueRanges);
        expect(j.calls, `${a.label}: the base's calls less the repeated receipt reads`).toBe(
          calls - removed,
        );
        expect(j.bytes, `${a.label}: and the same entries' bytes`).toBe(
          bytes +
            R1_PROJECTION_BYTES * calls -
            removed * (BASE_2F_LAST_ENTRY_BYTES + R1_PROJECTION_BYTES),
        );
        // the open's one bulk read is its tail replay, which this slice does not touch (the base made the same single call: 877 = 876 addressed + 1 bulk)
        expect(a.attribution.bulk.calls, `${a.label}: the open's single tail (bulk) read`).toBe(1);
        // the receipt that used to dominate the repeated reads no longer does
        expect(j.topRepeated.range, `${a.label}: it is no longer the most re-read range`).not.toBe(
          "151359:7986",
        );
        expectNoJournalWork(a.proof, a.label);
      }
    },
    600_000,
  );

  it("only verifyMsIntegrity's reads changed: every other phase reads exactly what it read on the base, and the removal is linear in the retained facts", async () => {
    const [a, b, c] = [await ord("D128", 2), await ord("D256", 2), await ord("D384", 2)];
    // the exact-base per-phase addressed reads at k=2 (base): canonical, loader and the three small verifiers did not move; the MS verifier carried every removed read
    const BASE_PHASE = {
      D128: { verifyMsIntegrity: 667, verifyCanonicalIntegrity: 165 },
      D256: { verifyMsIntegrity: 923, verifyCanonicalIntegrity: 293 },
    } as const;
    for (const [x, ph] of [
      [a, BASE_PHASE.D128],
      [b, BASE_PHASE.D256],
    ] as const) {
      expect(x.attribution.journal.byPhase["verifyCanonicalIntegrity"], x.label).toBe(
        ph.verifyCanonicalIntegrity,
      );
      expect(x.attribution.journal.byPhase["verifyMsIntegrity"], x.label).toBe(
        ph.verifyMsIntegrity - (x.coverage.retainedFacts - 1),
      );
      for (const other of [
        "loader",
        "verifyPcPhysicalLocusCustodyIntegrity",
        "verifyRefereeIntegrity",
        "verifyGipIntegrity",
      ])
        expect(x.attribution.journal.byPhase[other], `${x.label}: ${other}`).toBe(
          a.attribution.journal.byPhase[other],
        );
    }
    const per = (x: Ordinary, y: Ordinary) =>
      (y.attribution.journal.calls - x.attribution.journal.calls) /
      (y.coverage.retainedFacts - x.coverage.retainedFacts);
    console.info(
      `WAIT-4B.2f MARGINAL addressed reads per added retained fact behind the checkpoint (base was ${(1260 - 876) / (267 - 139)} -> ${(1644 - 1260) / (395 - 267)}): ${JSON.stringify({ D128toD256: per(a, b), D256toD384: per(b, c) })}`,
    );
    expect(per(a, b), "the marginal reads per retained fact are one fewer than the base").toBe(
      (1260 - 876) / (267 - 139) - 1,
    );
    expect(per(b, c)).toBe(per(a, b));
  }, 600_000);
});
