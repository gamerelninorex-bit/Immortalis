import { WAIT_CHAT_1_CATALOGUE } from "./wait-chat-1-scoped-deltas.ts";

/**
 * One gathering at a time (issue #234): the exact paths this fix owns, over the main it stands on (WAIT-CHAT-1's merge, PR #252).
 * tests/conformance/collection-one-scope.test.ts holds the live tree to them.
 */
export const COLLECTION_ONE_BASE = "f6c66651ac0751f168aa232c2368bb054aed5432";
/** The fix's merge into `main` (PR #253). Its guard compares these two commits: a later slice edits the live tree. */
export const COLLECTION_ONE_MERGE = "c6deaaf2b36cb6bc964843cb4cc40728f5b29991";
export const COLLECTION_ONE_PREVIOUS_CATALOGUE = WAIT_CHAT_1_CATALOGUE;
export const COLLECTION_ONE_CATALOGUE =
  "4205c2bea3e13252d6d2236de4f6f4cad7ed050ac9dcb3b0e17f54f73a02c374";
export const COLLECTION_ONE_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${COLLECTION_ONE_CATALOGUE}.json`;
export const COLLECTION_ONE_PRODUCTION_PATHS: readonly string[] = [
  "packages/operator/src/commands.ts",
];
export const COLLECTION_ONE_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  ...COLLECTION_ONE_PRODUCTION_PATHS,
];
export const COLLECTION_ONE_NEW_SOURCE_PATHS: readonly string[] = [COLLECTION_ONE_MANIFEST];
export const COLLECTION_ONE_SOURCE_PATHS: readonly string[] = [
  ...COLLECTION_ONE_CHANGED_SOURCE_PATHS,
  ...COLLECTION_ONE_NEW_SOURCE_PATHS,
];

export const COLLECTION_ONE_RETAINED_TEST_PATHS: readonly string[] = [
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
  "tests/conformance/s1-b-scope.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/t-act2-a1-scope.test.ts",
  "tests/conformance/t-act2-a3-a2-scope.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/conformance/wait-chat-1-scope.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/present-day-identities.ts",
  "tests/support/wait-chat-1-scoped-deltas.ts",
];
export const COLLECTION_ONE_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/collection-one-scope.test.ts",
  "tests/integration/collection-one-at-a-time.test.ts",
  "tests/support/collection-one-scoped-deltas.ts",
];
export const COLLECTION_ONE_TEST_PATHS: readonly string[] = [
  ...COLLECTION_ONE_RETAINED_TEST_PATHS,
  ...COLLECTION_ONE_NEW_TEST_PATHS,
];
