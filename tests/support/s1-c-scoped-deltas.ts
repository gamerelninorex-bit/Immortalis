export const S1_C_BASE = "f71debf66c0122add9d034ec6a168c0449b6d97f";
export const S1_C_CATALOGUE = "6503c263da00f4f8fd919e6c76ab5bc9d48cf7287f445f780f4141e702ce7f40";
export const S1_C_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${S1_C_CATALOGUE}.json`;
export const S1_C_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  "packages/operator/src/confirmation.ts",
  "packages/operator/src/strict-setup-conductor.ts",
];
export const S1_C_NEW_SOURCE_PATHS: readonly string[] = [
  S1_C_MANIFEST,
  "packages/operator/src/setup-author-link.ts",
];
export const S1_C_SOURCE_PATHS = [...S1_C_CHANGED_SOURCE_PATHS, ...S1_C_NEW_SOURCE_PATHS];
export const S1_C_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/gm-wait-b0-conformance.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/observe-request-conformance.test.ts",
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
  "tests/integration/strict-setup-s3-opening.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/present-day-identities.ts",
];
export const S1_C_NEW_TEST_PATHS: readonly string[] = [
  "tests/support/s1-c-scoped-deltas.ts",
  "tests/unit/setup-author-link.test.ts",
];
export const S1_C_TEST_PATHS = [...S1_C_RETAINED_TEST_PATHS, ...S1_C_NEW_TEST_PATHS];
