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

/** Production files that differ from both parents: the two unions, the landing table, the new label, the generated catalogue pair. */
export const V2_LANDING_PRODUCTION_PATHS: readonly string[] = [
  "packages/contracts/src/index.ts",
  "packages/engine/src/gm-wait-catalogue-current.ts",
  "packages/engine/src/initial-setup/sunset-guard.ts",
  "packages/engine/src/initial-setup/sunset-policy.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/engine/src/owners/registry.ts",
  "packages/operator/src/confirmation.ts",
  V2_LANDING_MANIFEST,
];
/** Existing test files that differ from both parents. */
export const V2_LANDING_EDITED_TEST_PATHS: readonly string[] = [
  "tests/conformance/b1-s1-scope-conformance.test.ts",
  "tests/conformance/b1-s2s3-scope-conformance.test.ts",
  "tests/conformance/e-o1b-scope.test.ts",
  "tests/conformance/e-o2-scope.test.ts",
  "tests/conformance/epistemic-access-conformance.test.ts",
  "tests/conformance/force-1a-scope.test.ts",
  "tests/conformance/gm-wait-b0-conformance.test.ts",
  "tests/conformance/gm-wait-catalogue-s2-census.test.ts",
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
  "tests/conformance/pc-collection-conformance.test.ts",
  "tests/conformance/pc-movement-conformance.test.ts",
  "tests/conformance/player-view-mcp-conformance.test.ts",
  "tests/conformance/s1-b-scope.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/t-act2-a1-scope.test.ts",
  "tests/conformance/t-act2-a3-a2-scope.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/integration/e-o1b-acquisition-cold.test.ts",
  "tests/integration/e-o2-recognition-cold.test.ts",
  "tests/integration/f014b-checkpoint-identity.test.ts",
  "tests/integration/f014b-combined-history.test.ts",
  "tests/integration/health-1a-1-g.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/t-act2-a3-a2-wv-history.test.ts",
  "tests/integration/t-act2-a3-a2-ww-workshop.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/e-o1b-contexts.ts",
  "tests/support/e-o2-scoped-deltas.ts",
  "tests/support/expected-surface.ts",
  "tests/support/present-day-identities.ts",
];
/** Of those, the ones only one side had changed: each is named by the brief's section 7, or by the order (`e-o1b-contexts.ts`). */
export const V2_LANDING_ONE_SIDE_EDITS = {
  eOwner: [
    "tests/conformance/e-o1b-scope.test.ts",
    "tests/conformance/e-o2-scope.test.ts",
    "tests/integration/e-o1b-acquisition-cold.test.ts",
    "tests/integration/e-o2-recognition-cold.test.ts",
    "tests/support/e-o1b-contexts.ts",
    "tests/support/e-o2-scoped-deltas.ts",
  ],
  force1a: ["tests/conformance/force-1a-scope.test.ts"],
} as const;
