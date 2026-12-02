// WAIT-4B.2e (#128) — TEST SUPPORT. TEST-OWNED INSTRUMENTATION ONLY: a byte-counting filesystem that ATTRIBUTES every read an ordinary reopen performs, and a replay counter. It wraps the existing
// `FsOps` seam and the test-owned fixture admission's `committedView` hook (the same two seams the accepted WAIT-4B.2c/4B.2d cost tests already use); it adds, changes or reads nothing in any
// runtime file, persisted format, policy or verifier, and it never decides what a read means. Attribution is by CALL STACK (the innermost `verify*Integrity` frame, else the checkpoint loader),
// so the engine needs no counter. Call-site lines are for REPORTING ONLY: nothing may assert a line number.
//
// Every number it returns is OBSERVED on a real open of real package bytes (T1, MECHANISM ONLY). `ms` is indicative wall clock, never asserted.
import { performance } from "node:perf_hooks";
import { CanonicalCampaign } from "@immortalis/engine";
import { nodeFs, type FsOps } from "../../packages/engine/src/persistence/fs-ops.ts";
import type { LaneRig } from "./wait-4b1-lane-rig.ts";

export interface JournalRead {
  readonly offset: number;
  readonly length: number;
  /** the revision of the entry the read actually returned (parsed from the bytes read, never inferred from an offset) */
  readonly revision: number;
  readonly phase: string;
  readonly site: string;
}

const SITE_NOISE = /fs-ops|history-index|wait-4b2e-reopen-instrument/;
const frames = (stack: string) =>
  [...stack.matchAll(/at (?:async )?(?:new )?(?:Object\.|Generator\.)?([A-Za-z0-9_$#]+)/g)].map(
    (m) => m[1]!,
  );

/** the innermost verifier frame that asked for the read; the checkpoint loader otherwise */
export function phaseOf(stack: string): string {
  const names = frames(stack);
  const verifier = names.find((n) => /^verify[A-Za-z]*Integrity$/.test(n));
  if (verifier) return verifier;
  if (names.includes("verifyAll")) return "verifyAll";
  if (names.includes("loadCheckpoint")) return "loader";
  return "other";
}
/** REPORTING ONLY: the two innermost engine call sites (file:line) */
export function siteOf(stack: string): string {
  return [...stack.matchAll(/packages\/engine\/src\/([^\s()]+?):(\d+):\d+/g)]
    .map((m) => `${m[1]}:${m[2]}`)
    .filter((s) => !SITE_NOISE.test(s))
    .slice(0, 2)
    .join(" <- ");
}

/** a byte-counting filesystem that attributes each read: addressed journal ranges (one entry), bulk journal ranges (tail replay / strict audit), history-index nodes, and everything else */
export function attributingFs() {
  const journal: JournalRead[] = [];
  const bulk = { calls: 0, bytes: 0 };
  const index: { phase: string; bytes: number }[] = [];
  const other: { file: string; bytes: number }[] = [];
  const keep = Error.stackTraceLimit;
  Error.stackTraceLimit = 80;
  const classify = (path: string, bytes: Buffer, offset: number, length: number, sync: boolean) => {
    if (path.endsWith("journal.jsonl")) {
      if (sync) {
        const stack = new Error().stack ?? "";
        journal.push({
          offset,
          length,
          revision: (JSON.parse(bytes.toString("utf8")) as { revision: number }).revision,
          phase: phaseOf(stack),
          site: siteOf(stack),
        });
      } else {
        bulk.calls++;
        bulk.bytes += bytes.length;
      }
    } else if (/\/history\/index\./.test(path))
      index.push({ phase: phaseOf(new Error().stack ?? ""), bytes: bytes.length });
    else other.push({ file: path.split("/").pop()!, bytes: bytes.length });
  };
  const fs: FsOps = {
    ...nodeFs,
    readFile: async (p) => {
      const b = await nodeFs.readFile(p);
      classify(p, b, 0, b.length, false);
      return b;
    },
    readRange: async (p, o, l) => {
      const b = await nodeFs.readRange(p, o, l);
      classify(p, b, o, l, false);
      return b;
    },
    readRangeSync: (p, o, l) => {
      const b = nodeFs.readRangeSync(p, o, l);
      classify(p, b, o, l, true);
      return b;
    },
  };
  return {
    fs,
    journal,
    bulk,
    index,
    other,
    restore: () => {
      Error.stackTraceLimit = keep;
    },
  };
}

const tally = <T>(xs: readonly T[], key: (x: T) => string) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
  return Object.fromEntries([...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
};

/** the shape every measurement is reported in; every field is a count or a set read off the instrument, never computed from the engine's own claims */
export function summarize(
  io: ReturnType<typeof attributingFs>,
  replayedGroups: number,
  ms: number,
  stateFileBytes: number,
) {
  const ranges = new Map<string, { count: number; revision: number; length: number }>();
  for (const j of io.journal) {
    const k = `${j.offset}:${j.length}`;
    const e = ranges.get(k) ?? { count: 0, revision: j.revision, length: j.length };
    e.count++;
    ranges.set(k, e);
  }
  const top = [...ranges.entries()].sort((a, b) => b[1].count - a[1].count)[0];
  const revisionsRead = new Set(io.journal.map((j) => j.revision));
  /** how many times each journal entry (by revision) was read: the repeated-read profile */
  const perRevision = new Map<number, number>();
  for (const j of io.journal) perRevision.set(j.revision, (perRevision.get(j.revision) ?? 0) + 1);
  /** which phases read each entry (so an entry no retained fact names can be traced to the one path that still reads it) */
  const readers = new Map<number, Set<string>>();
  for (const j of io.journal) {
    const s = readers.get(j.revision) ?? new Set<string>();
    s.add(j.phase);
    readers.set(j.revision, s);
  }
  return {
    journal: {
      calls: io.journal.length,
      uniqueRanges: ranges.size,
      distinctRevisions: revisionsRead.size,
      bytes: io.journal.reduce((n, j) => n + j.length, 0),
      uniqueBytes: [...ranges.values()].reduce((n, r) => n + r.length, 0),
      /** the single most-re-read range: how many times, which revision, and where it is */
      topRepeated: top
        ? { count: top[1].count, revision: top[1].revision, range: top[0] }
        : { count: 0, revision: 0, range: "" },
      byPhase: tally(io.journal, (j) => j.phase),
      bySite: tally(io.journal, (j) => j.site),
    },
    bulk: { ...io.bulk },
    index: {
      calls: io.index.length,
      bytes: io.index.reduce((n, i) => n + i.bytes, 0),
      byPhase: tally(io.index, (i) => i.phase),
    },
    stateFileBytes,
    replayedGroups,
    ms: Math.round(ms),
    revisionsRead,
    perRevision,
    readers,
  };
}
export type Attribution = ReturnType<typeof summarize>;

/**
 * The OBSERVED replay coverage: the test-owned fixture admission's own `committedView` hook runs once for every entry a core adopts while it replays, so counting its calls during ONE open
 * counts the groups that open replayed. Wrapped for that open and restored; no runtime file is touched.
 */
export async function withReplayCount<T>(r: LaneRig, run: () => Promise<T>) {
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

/** open a closed copy the ordinary way (or under the explicit audit) through the attributing filesystem, and report exactly what that open read */
export async function openAttributed(
  dir: string,
  r: LaneRig,
  o: { audit?: boolean; stateFile: string },
) {
  const io = attributingFs();
  try {
    const t0 = performance.now();
    const opened = await withReplayCount(r, () =>
      CanonicalCampaign.open(dir, {
        ...(o.audit ? { audit: true as const } : {}),
        testkitFixtureAdmission: r.h.admission,
        fs: io.fs,
      }),
    );
    const ms = performance.now() - t0;
    const stateFileBytes = io.other.find((x) => x.file === o.stateFile)?.bytes ?? 0;
    return {
      opened: opened.value,
      io,
      attribution: summarize(io, opened.groups, ms, stateFileBytes),
    };
  } finally {
    io.restore();
  }
}
