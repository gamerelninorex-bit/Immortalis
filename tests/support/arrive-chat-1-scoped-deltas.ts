import { COLLECTION_ONE_CATALOGUE } from "./collection-one-scoped-deltas.ts";

/**
 * ARRIVE-CHAT-1 (issue #250: the character finishes a journey from chat): the exact paths this package owns, over the main it stands
 * on (the "one gathering at a time" merge, PR #253). tests/conformance/arrive-chat-1-scope.test.ts holds the live tree to them.
 */
export const ARRIVE_CHAT_1_BASE = "c6deaaf2b36cb6bc964843cb4cc40728f5b29991";
/** ARRIVE-CHAT-1's merge into `main` (PR #258). Its guard compares these two commits: a later slice edits the live tree. */
export const ARRIVE_CHAT_1_MERGE = "7aff36eb3746ad98b76c852db5fc940b2909fb42";
export const ARRIVE_CHAT_1_PREVIOUS_CATALOGUE = COLLECTION_ONE_CATALOGUE;
export const ARRIVE_CHAT_1_CATALOGUE =
  "f02f4d8030ae68d3d212ffcc4acf877c79e7f3af3030f06523182ae136cac9f5";
export const ARRIVE_CHAT_1_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${ARRIVE_CHAT_1_CATALOGUE}.json`;
export const ARRIVE_CHAT_1_DOCUMENT_PATHS: readonly string[] = ["docs/chat-adapter.md"];
export const ARRIVE_CHAT_1_CHANGED_PRODUCTION_PATHS: readonly string[] = [
  "apps/phone/src/chat-tools.ts",
  "apps/phone/src/commands.ts",
  "apps/phone/src/play-context.ts",
  "apps/phone/src/play-evidence.ts",
  "apps/phone/src/server.ts",
  "packages/operator/src/chat-wait.ts",
  "packages/operator/src/cli.ts",
  "packages/operator/src/commands.ts",
  "packages/operator/src/confirmation.ts",
  "packages/operator/src/known-place-travel.ts",
  "packages/operator/src/ordinary-action.ts",
  "packages/operator/src/referee-exchange.ts",
];
export const ARRIVE_CHAT_1_NEW_PRODUCTION_PATHS: readonly string[] = [
  "packages/operator/src/finish-journey.ts",
];
export const ARRIVE_CHAT_1_PRODUCTION_PATHS: readonly string[] = [
  ...ARRIVE_CHAT_1_CHANGED_PRODUCTION_PATHS,
  ...ARRIVE_CHAT_1_NEW_PRODUCTION_PATHS,
];
export const ARRIVE_CHAT_1_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  ...ARRIVE_CHAT_1_CHANGED_PRODUCTION_PATHS,
];
export const ARRIVE_CHAT_1_NEW_SOURCE_PATHS: readonly string[] = [
  ARRIVE_CHAT_1_MANIFEST,
  ...ARRIVE_CHAT_1_NEW_PRODUCTION_PATHS,
];

export const ARRIVE_CHAT_1_SOURCE_PATHS: readonly string[] = [
  ...ARRIVE_CHAT_1_CHANGED_SOURCE_PATHS,
  ...ARRIVE_CHAT_1_NEW_SOURCE_PATHS,
];

export const ARRIVE_CHAT_1_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/collection-one-scope.test.ts",
  "tests/conformance/gm-wait-b0-conformance.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/observe-request-conformance.test.ts",
  "tests/conformance/operator-conformance.test.ts",
  "tests/conformance/p5-a-source.test.ts",
  "tests/conformance/p5-b1-source.test.ts",
  "tests/conformance/p5-s0-source.test.ts",
  "tests/conformance/p5-s1-source.test.ts",
  "tests/conformance/p5-s2-source.test.ts",
  "tests/conformance/p5-s3-source.test.ts",
  "tests/conformance/p5-s4-source.test.ts",
  "tests/conformance/p5-s5-source.test.ts",
  "tests/conformance/p5-s6-source.test.ts",
  "tests/conformance/player-view-mcp-conformance.test.ts",
  "tests/conformance/s1-b-scope.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/t-act2-a1-scope.test.ts",
  "tests/conformance/t-act2-a3-a2-scope.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/integration/collection-one-at-a-time.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/phone-bridge.test.ts",
  "tests/security/operator-null-pc-security.test.ts",
  "tests/security/operator-security.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/collection-one-scoped-deltas.ts",
  "tests/support/present-day-identities.ts",
];
export const ARRIVE_CHAT_1_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/arrive-chat-1-scope.test.ts",
  "tests/integration/finish-journey.test.ts",
  "tests/support/arrive-chat-1-scoped-deltas.ts",
];
export const ARRIVE_CHAT_1_TEST_PATHS: readonly string[] = [
  ...ARRIVE_CHAT_1_RETAINED_TEST_PATHS,
  ...ARRIVE_CHAT_1_NEW_TEST_PATHS,
];
