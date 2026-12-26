/**
 * HOST-1a (issue #254): the exact paths this package owns, over the main it stands on (the one-gathering fix's merge, PR #253).
 * tests/conformance/host-1a-scope.test.ts holds the live tree to them.
 */
export const HOST_1A_BASE = "c6deaaf2b36cb6bc964843cb4cc40728f5b29991";
export const HOST_1A_PRODUCTION_PATHS: readonly string[] = ["tools/campaign-backup.ts"];
export const HOST_1A_DOCUMENT_PATHS: readonly string[] = ["docs/backup-restore.md"];
export const HOST_1A_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/host-1a-scope.test.ts",
  "tests/integration/host-backup.test.ts",
  "tests/integration/host-restart-rehearsal.test.ts",
  "tests/support/host-1a-scoped-deltas.ts",
];
/** existing test files, scope-guard bookkeeping only */
export const HOST_1A_RETAINED_TEST_PATHS: readonly string[] = [
  // the previous live guard: its path list and line count are frozen at its merge instead of following the working tree
  "tests/conformance/collection-one-scope.test.ts",
  // names that merge
  "tests/support/collection-one-scoped-deltas.ts",
];
