/**
 * HOST-1a (issue #254): the exact paths this package owns, over the main it stands on (AUDIT-FIX-1's merge, PR #260).
 * tests/conformance/host-1a-scope.test.ts holds the live tree to them; the older scope guards admit them from here.
 */
export const HOST_1A_BASE = "bff89be96a408b33cfeebb6bbf98cede1742e961";
/** HOST-1a's merge into `main` (PR #257). Its guard compares these two commits: a later slice edits the live tree. */
export const HOST_1A_MERGE = "d3a5b2af960630d4c6502bf6b3438ca5003059a8";
export const HOST_1A_SOURCE_PATHS: readonly string[] = ["tools/campaign-backup.ts"];
export const HOST_1A_DOCUMENT_PATHS: readonly string[] = ["docs/backup-restore.md"];
export const HOST_1A_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/host-1a-scope.test.ts",
  "tests/integration/host-backup.test.ts",
  "tests/integration/host-restart-rehearsal.test.ts",
  "tests/support/host-1a-scoped-deltas.ts",
];
/** existing test files, scope-guard bookkeeping only: each with its reason */
export const HOST_1A_RETAINED_TEST_PATHS: readonly string[] = [
  // the previous live guard: its path list, limits and catalogue custody are frozen at its merge instead of following the working tree
  "tests/conformance/audit-fix-1-scope.test.ts",
  // names that merge
  "tests/support/audit-fix-1-scoped-deltas.ts",
  // each older guard below refuses any path it has not been told of: it admits the tool, and where it looks there, the page and tests
  "tests/conformance/a0-scope-conformance.test.ts",
  "tests/conformance/b1-s1-scope-conformance.test.ts",
  "tests/conformance/b1-s2s3-scope-conformance.test.ts",
  "tests/conformance/b3-workshop-source.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/p5-a-source.test.ts",
  "tests/conformance/p5-b1-source.test.ts",
  "tests/conformance/p5-s0-source.test.ts",
  "tests/conformance/p5-s1-source.test.ts",
  "tests/conformance/p5-s2-source.test.ts",
  "tests/conformance/p5-s3-source.test.ts",
  "tests/conformance/p5-s4-source.test.ts",
  "tests/conformance/p5-s5-source.test.ts",
  "tests/conformance/p5-s6-source.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
];
export const HOST_1A_TEST_PATHS: readonly string[] = [
  ...HOST_1A_NEW_TEST_PATHS,
  ...HOST_1A_RETAINED_TEST_PATHS,
];
