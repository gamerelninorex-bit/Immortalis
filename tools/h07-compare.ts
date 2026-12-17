// Deterministic acceptance plus matched medians; this is not a universal millisecond SLA.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { BUILD_SPEC_IDENTITY } from "@immortalis/contracts";
const dir = process.argv[2];
if (!dir) throw new Error("supply evidence directory");
const rawDir = join(dir, "raw");
const read = (name: string) => JSON.parse(readFileSync(join(rawDir, name), "utf8"));
const expectedHead = process.env.H07_EXACT_SHA;
assert.match(expectedHead ?? "", /^[0-9a-f]{40}$/);
const ARCHIVED_SHA = "e8fd50b3de6f4f0f1e7be71fa97ff3b5434ea587";
const phases = ["normal_reopen", "one_fact_commit", "fixed_action", "strict_audit"];
/**
 * The archived baseline and the head are different generations of the source, so what was byte-identical at the archive is identical now
 * only up to the declared composition differences below. Each is pinned exactly and fails closed if the composition moves; none is read
 * back from the records it judges:
 * - the fixture seed commits one more journal entry at the head, the S-4 initial Standing Instruction ledger initialization (main commit
 *   12fe016c), so every revision and entry count downstream of the seed is one higher and the state and journal digests that cover the
 *   seed differ. Those two digests are not claimed to match across generations; each variant's own are checked for constancy below;
 * - each build's spec identity is the spec its own source ships: the archived one is pinned here (as the archived source derives it), the
 *   head's is the identity this checkout derives, and both stay in the evidence. Wherever a record carries its build's spec identity (the
 *   environment, the receipt basis, the two heads) it must equal that build's pinned identity, and only then is it left out of the
 *   cross-generation equality of the rest of the record;
 * - the fixed action makes two more keyed reads at the head (the freight dispatch fence and the transaction-authority pre-read, over one
 *   more distinct key; see tools/h07-benchmark.ts): 27 reads over 10 keys archived, 29 over 11 at the head.
 */
const SEED_ENTRY_OFFSET = 1;
const ARCHIVED_SPEC = {
  line: "f027",
  package_version: "v1.0",
  package_native_pin: "2026-09-29T00:40:44.707Z",
  spec_lock_sha256: "88f40002275977f5774ea275d8c4ab4e25c630e30edfd305b507272dc892eff6",
  snapshot_files: {
    "spec/f027/runtime-contract.md":
      "ab2f6385e598c306a4bc2cae91cde5b798ae53d18d176a39ef8a4024d63696fd",
    "spec/f027/acceptance-register.yaml":
      "58349ecd93bf94181596ca1082b13a6a31a99c5903afee6609ad5dad90505bdf",
    "spec/f027/open-gates.yaml": "cbfd4f8ced95951e967156e9f12b035e49d406aad1e274946f18ffd37af3f503",
  },
};
const ARCHIVED_COORDINATOR = { keyed_reads: 27, unique_keys: 10, listings: 0, groups: 4 };
const HEAD_COORDINATOR = { keyed_reads: 29, unique_keys: 11, listings: 0, groups: 4 };
type Rec = Record<string, unknown>;
const without = (record: Rec, ...keys: string[]): Rec =>
  Object.fromEntries(Object.entries(record).filter(([key]) => !keys.includes(key)));
const withoutSpec = (env: Rec): Rec => without(env, "spec");
/** A record with the two digests that cover the seed removed. */
const seedIndependent = (record: Rec): Rec =>
  without(record, "state_sha256", "journal_head_sha256");
/** The spec identity each of a side's records carries, which must be that side's own pinned identity. */
const checkRecordedSpec = (side: Rec, spec: Rec): void => {
  assert.equal(
    ((side.one_fact_receipt as Rec).basis as Rec).spec_lock_sha256,
    spec.spec_lock_sha256,
  );
  for (const head of [side.action_head, side.fixture_head] as Rec[]) {
    assert.deepEqual(head.spec_identity, spec);
    assert.deepEqual(head.last_saved_spec_identity, spec);
  }
};
/** What is compared across generations: the record without its seed-covering digests and without the (separately pinned) spec identity. */
const crossGeneration = (field: string, record: Rec): Rec => {
  const rest = seedIndependent(record);
  return field === "one_fact_receipt"
    ? { ...rest, basis: without(rest.basis as Rec, "spec_lock_sha256") }
    : without(rest, "spec_identity", "last_saved_spec_identity");
};
/** The head's record with the one seed entry taken back out. */
const headMinusSeed = (head: Rec): Rec => ({
  ...head,
  revision: (head.revision as number) - SEED_ENTRY_OFFSET,
  ...(head.journal_entries === undefined
    ? {}
    : { journal_entries: (head.journal_entries as number) - SEED_ENTRY_OFFSET }),
});
const sha256 = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");
const here = (name: string) => new URL(name, import.meta.url);
// Provenance of the tooling that produced and judges the records: the harness every sample ran (the shell copies it into the archived
// tree, so both sides must hold these exact bytes), this comparator, and both builds' spec identities. All are kept in the evidence.
const harnessSha = sha256(readFileSync(here("./h07-benchmark.ts")));
const archivedHarness = join(dir, "baseline", "tools", "h07-benchmark.ts");
assert.ok(existsSync(archivedHarness), "the archived tree's harness copy is missing");
assert.equal(
  sha256(readFileSync(archivedHarness)),
  harnessSha,
  "both sides must run the same harness bytes",
);
const comparatorSha = sha256(readFileSync(here("./h07-compare.ts")));
const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]!;
type PhaseStat = {
  before: { median: number; range: number[] };
  after: { median: number; range: number[] };
};
type Row = {
  kind: string;
  count: number;
  timing: Record<string, PhaseStat>;
  before_work: unknown;
  after_work: unknown;
};
const summary: Row[] = [];
const digests = new Set<string>();
for (const kind of ["state", "history"])
  for (const count of kind === "state" ? [0, 100, 1000, 5000, 10000] : [0, 100, 500, 2000]) {
    const before = Array.from({ length: 5 }, (_, i) =>
      read(`before-${kind}-${count}-${i + 1}.json`),
    );
    const after = Array.from({ length: 5 }, (_, i) => read(`after-${kind}-${count}-${i + 1}.json`));
    for (let i = 0; i < 5; i++) {
      assert.equal(after[i].sha, expectedHead);
      assert.equal(before[i].sha, ARCHIVED_SHA);
      // each build's own spec identity, then the machine environment (everything but the spec) identical across the two
      assert.deepEqual(before[i].env.spec, ARCHIVED_SPEC);
      assert.deepEqual(after[i].env.spec, BUILD_SPEC_IDENTITY);
      assert.deepEqual(withoutSpec(after[i].env), withoutSpec(before[i].env));
      // across generations: every field identical except the revision and entry count (one seed entry) and the two seed-covering digests
      checkRecordedSpec(before[i], ARCHIVED_SPEC);
      checkRecordedSpec(after[i], BUILD_SPEC_IDENTITY);
      for (const field of ["one_fact_receipt", "action_head", "fixture_head"] as const)
        assert.deepEqual(
          crossGeneration(field, headMinusSeed(after[i][field])),
          crossGeneration(field, before[i][field]),
          field,
        );
      assert.equal(after[i].action_digest, before[i].action_digest);
      digests.add(after[i].action_digest);
      // within each generation nothing is relaxed: every digest and record is constant across its own samples, and the revision accounting
      // of its own seed, one-fact commit and four-group action is exact
      for (const side of [before, after]) {
        for (const field of [
          "env",
          "one_fact_receipt",
          "action_head",
          "fixture_head",
          "action_digest",
          "coordinator",
        ] as const)
          assert.deepEqual(side[i][field], side[0][field], `${field} varies between samples`);
        const fixture = side[i].fixture_head;
        const groups = side[i].coordinator.groups;
        assert.equal(fixture.revision, fixture.journal_entries);
        assert.equal(side[i].one_fact_receipt.revision, fixture.revision + 1);
        assert.equal(side[i].action_head.revision, fixture.revision + groups);
        assert.equal(side[i].action_head.journal_entries, fixture.journal_entries + groups);
      }
      assert.deepEqual(before[i].coordinator, ARCHIVED_COORDINATOR);
      assert.deepEqual(after[i].coordinator, HEAD_COORDINATOR);
      assert.equal(
        after[i].phases.one_fact_commit.routine_state_file_bytes ??
          after[i].phases.one_fact_commit.state_file_bytes,
        0,
      );
      assert.equal(
        after[i].phases.fixed_action.routine_state_file_bytes ??
          after[i].phases.fixed_action.state_file_bytes,
        0,
      );
      if (kind === "history" && count === 2000)
        assert.ok(after[i].phases.normal_reopen.journal_replayed <= 128);
    }
    const timing = Object.fromEntries(
      phases.map((p) => [
        p,
        {
          before: {
            median: median(before.map((x) => x.phases[p].ms)),
            range: [
              Math.min(...before.map((x) => x.phases[p].ms)),
              Math.max(...before.map((x) => x.phases[p].ms)),
            ],
          },
          after: {
            median: median(after.map((x) => x.phases[p].ms)),
            range: [
              Math.min(...after.map((x) => x.phases[p].ms)),
              Math.max(...after.map((x) => x.phases[p].ms)),
            ],
          },
        },
      ]),
    );
    if (kind === "state" && count === 10000) {
      assert.ok(
        timing.one_fact_commit!.after.median < timing.one_fact_commit!.before.median,
        "large state one-fact median must improve",
      );
      assert.ok(
        timing.fixed_action!.after.median < timing.fixed_action!.before.median,
        "large state fixed-action median must improve",
      );
    }
    if (kind === "history" && count === 2000)
      assert.ok(
        timing.normal_reopen!.after.median < timing.normal_reopen!.before.median,
        "large-history normal reopen median must improve",
      );
    summary.push({
      kind,
      count,
      timing,
      before_work: before[0].phases,
      after_work: after[0].phases,
    });
  }
assert.equal(digests.size, 1, "unrelated state/history cannot change the action result");
const endpoint = (kind: string, count: number) =>
  summary.find((x) => x.kind === kind && x.count === count)!;
const slopes = Object.fromEntries(
  ["state", "history"].map((kind) => {
    const max = kind === "state" ? 10000 : 2000,
      lo = endpoint(kind, 0),
      hi = endpoint(kind, max);
    return [
      kind,
      Object.fromEntries(
        phases.map((p) => [
          p,
          {
            before_ms_per_added_unit:
              (hi.timing[p]!.before.median - lo.timing[p]!.before.median) / max,
            after_ms_per_added_unit:
              (hi.timing[p]!.after.median - lo.timing[p]!.after.median) / max,
          },
        ]),
      ),
    ];
  }),
);
const head = read("after-state-0-1.json").sha;
assert.match(head, /^[0-9a-f]{40}$/);
const provenance = {
  archived_sha: ARCHIVED_SHA,
  head_sha: head,
  archived_spec: ARCHIVED_SPEC,
  head_spec: BUILD_SPEC_IDENTITY,
  harness_sha256: harnessSha,
  comparator_sha256: comparatorSha,
  seed_entry_offset: SEED_ENTRY_OFFSET,
  archived_coordinator: ARCHIVED_COORDINATOR,
  head_coordinator: HEAD_COORDINATOR,
};
const rows = summary
  .filter((x) => x.kind === "state" || x.count === 2000)
  .map(
    (x) =>
      `| ${x.kind} ${x.count} | ${x.timing.one_fact_commit!.before.median.toFixed(2)} → ${x.timing.one_fact_commit!.after.median.toFixed(2)} | ${x.timing.fixed_action!.before.median.toFixed(2)} → ${x.timing.fixed_action!.after.median.toFixed(2)} | ${x.timing.normal_reopen!.before.median.toFixed(2)} → ${x.timing.normal_reopen!.after.median.toFixed(2)} |`,
  );
const report = `# H-07 matched mechanism benchmark

Exact after HEAD: ${head}

Five measured fresh-process samples per case, plus excluded sample 0. Old and new group digests, every other receipt and head field, and the substantive result digests match; the spec identity each record carries is the identity of its own build, pinned below, and is not compared across builds. Receipt and head revisions and journal entry counts differ by exactly the one seed entry the head commits that the archived baseline does not (S-4 ledger initialization, main 12fe016c), so the state and journal digests that cover it differ and are not claimed to match; the digests of each side are constant across its own samples and its revision accounting is exact. The fixed action makes ${ARCHIVED_COORDINATOR.keyed_reads} keyed reads over ${ARCHIVED_COORDINATOR.unique_keys} distinct keys at the archived baseline and ${HEAD_COORDINATOR.keyed_reads} over ${HEAD_COORDINATOR.unique_keys} at the head (a freight dispatch fence read and a transaction-authority pre-read added by two later main commits). Routine one-key and four-group action state-file payload bytes are zero; periodic checkpoint payloads are reported separately in each phase and in dedicated checkpoint-cycle records. Full hashing, current-state owner checking, migration and strict audit remain explicitly outside any change-driven scaling claim.

| Fixture | One fact ms | Fixed action ms | Normal reopen ms |
| --- | ---: | ---: | ---: |
${rows.join("\n")}

Only three improvements are asserted: the large-state one-fact and fixed-action medians and the large-history normal reopen median. Every other cell, including normal reopen on the state fixtures at the head, is reported as measured and carries no improvement claim, and no claim of absent regression or of a universal latency bound is made.

Endpoint scaling slopes (ms per added unrelated fact or historical commit): \`${JSON.stringify(slopes)}\`.

Provenance. Archived baseline ${ARCHIVED_SHA}, spec lock ${ARCHIVED_SPEC.spec_lock_sha256}. Head ${head}, spec lock ${BUILD_SPEC_IDENTITY.spec_lock_sha256}. Harness (identical bytes on both sides) sha256 ${harnessSha}. Comparator sha256 ${comparatorSha}. Full records are in summary.json.

The complete raw records, warmups, medians/ranges, work counters and environment are retained beside this report. Dormant historical corruption requires access or strict audit; no live-client or production acceptance is claimed.
`;
writeFileSync(
  join(dir, "summary.json"),
  JSON.stringify(
    { head, provenance, summary, digest: [...digests][0], raw_samples: readdirSync(rawDir).length },
    null,
    2,
  ),
);
writeFileSync(join(dir, "report.md"), report);
process.stdout.write(report);
