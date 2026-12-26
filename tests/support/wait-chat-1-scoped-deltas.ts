import { A5T_CATALOGUE } from "./a5t-scoped-deltas.ts";

/**
 * WAIT-CHAT-1 (issue #243: a stated wait from chat): the exact paths this package owns, over the main it stands on (A5-T's merge,
 * PR #249). tests/conformance/wait-chat-1-scope.test.ts holds the live tree to them.
 */
export const WAIT_CHAT_1_BASE = "6a03e94162c09dfe94006cea597ffe3a154e2f76";
/** WAIT-CHAT-1's merge into `main` (PR #252). Its guard compares these two commits: a later slice edits the live tree. */
export const WAIT_CHAT_1_MERGE = "f6c66651ac0751f168aa232c2368bb054aed5432";
export const WAIT_CHAT_1_PREVIOUS_CATALOGUE = A5T_CATALOGUE;
export const WAIT_CHAT_1_CATALOGUE =
  "9bf0073415ec6566b06518cb4dd38db79659ece811b0a88c817935a72975e0dd";
export const WAIT_CHAT_1_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${WAIT_CHAT_1_CATALOGUE}.json`;
export const WAIT_CHAT_1_DOCUMENT_PATHS: readonly string[] = ["docs/chat-waiting.md"];
export const WAIT_CHAT_1_CHANGED_PRODUCTION_PATHS: readonly string[] = [
  "apps/phone/src/chat-tools.ts",
  "apps/phone/src/commands.ts",
  "apps/phone/src/config.ts",
  "apps/phone/src/play-context.ts",
  "apps/phone/src/play-evidence.ts",
  "apps/phone/src/server.ts",
  "packages/operator/src/cli.ts",
  "packages/operator/src/commands.ts",
  "packages/operator/src/confirmation.ts",
  "packages/operator/src/ordinary-action.ts",
];
export const WAIT_CHAT_1_NEW_PRODUCTION_PATHS: readonly string[] = [
  "packages/operator/src/chat-wait.ts",
];
export const WAIT_CHAT_1_PRODUCTION_PATHS: readonly string[] = [
  ...WAIT_CHAT_1_CHANGED_PRODUCTION_PATHS,
  ...WAIT_CHAT_1_NEW_PRODUCTION_PATHS,
];
export const WAIT_CHAT_1_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  ...WAIT_CHAT_1_CHANGED_PRODUCTION_PATHS,
];
export const WAIT_CHAT_1_NEW_SOURCE_PATHS: readonly string[] = [
  WAIT_CHAT_1_MANIFEST,
  ...WAIT_CHAT_1_NEW_PRODUCTION_PATHS,
];
export const WAIT_CHAT_1_SOURCE_PATHS: readonly string[] = [
  ...WAIT_CHAT_1_CHANGED_SOURCE_PATHS,
  ...WAIT_CHAT_1_NEW_SOURCE_PATHS,
];

export const WAIT_CHAT_1_RETAINED_TEST_PATHS: readonly string[] = [
  // not this package's work: two chance-prone tests fixed on main (PR #248), merged between this package's base and its own merge
  "tests/integration/civic-p0.test.ts",
  "tests/integration/source-observation-foundation.test.ts",
  "tests/conformance/a5t-scope.test.ts",
  "tests/conformance/b1-s1-scope-conformance.test.ts",
  "tests/conformance/b1-s2s3-scope-conformance.test.ts",
  "tests/conformance/b3-workshop-source.test.ts",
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
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/phone-bridge.test.ts",
  "tests/security/operator-null-pc-security.test.ts",
  "tests/security/operator-security.test.ts",
  "tests/support/a5t-scoped-deltas.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/present-day-identities.ts",
];
export const WAIT_CHAT_1_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/wait-chat-1-scope.test.ts",
  "tests/integration/chat-wait.test.ts",
  "tests/support/wait-chat-1-scoped-deltas.ts",
];
export const WAIT_CHAT_1_TEST_PATHS: readonly string[] = [
  ...WAIT_CHAT_1_RETAINED_TEST_PATHS,
  ...WAIT_CHAT_1_NEW_TEST_PATHS,
];
