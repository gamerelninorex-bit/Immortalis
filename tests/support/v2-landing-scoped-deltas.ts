/**
 * The V2 landing (issue #214, construction order comment 8033542230): `main` with FORCE-1a, merged into the reviewed E-O2 head.
 * Only what the landing itself adds is listed here; each side's own paths stay with its slice's file.
 */
export const V2_LANDING_MAIN = "9551b7d32e9ede0716542cc84852b2aec316ce0c";
export const V2_LANDING_E_O2_HEAD = "4af265bb8d6da1b32e37167c299fd46b4f6cfbf5";
export const V2_LANDING_CATALOGUE =
  "bcafece8a6faaece7722ba7544cf2558fcbd299482343e7b00aa679c6abf8203";
export const V2_LANDING_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${V2_LANDING_CATALOGUE}.json`;
export const V2_LANDING_SOURCE_PATHS: readonly string[] = [V2_LANDING_MANIFEST];
export const V2_LANDING_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/v2-landing-scope.test.ts",
  "tests/integration/v2-landing.test.ts",
  "tests/support/v2-landing-scoped-deltas.ts",
];
/** The draft labels of the two stack heads. No campaign on `main` carried either; a checkpoint earned under one replays once. */
export const E_O1B_DRAFT_CHECKPOINT_SEGMENT = "+T-ACT2-E-OWNER-HISTORY-V2-DRAFT-E-O1B";
export const E_O2_DRAFT_CHECKPOINT_SEGMENT = "+T-ACT2-E-OWNER-HISTORY-V2-DRAFT-E-O2";
