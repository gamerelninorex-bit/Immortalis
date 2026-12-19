// S1-W follows the accepted T-ACT2-A1-R tree. All predecessor pins remain at their original commits.
export const S1_W_BASE = "508211b7e3ca2fd9bc2f524d934cb14d74d1bd42";
export const S1_W_IMPLEMENTATION = "bb341120a826578e150b45b64f6b310c667f9dcf";
export const S1_W_CATALOGUE = "02d2c6ecf01de533a352e911406d8321f0b64d9c8d227f94989d7c6b5b2e9770";
export const S1_W_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${S1_W_CATALOGUE}.json`;
export const S1_W_PREDECESSOR_OPERATOR_TREE =
  "036bc70ffe6cfa9e120d8cd25c9a87c7e188093c8d9d0b1771dec2e38d6758aa";

export const S1_W_OPERATOR_PATHS: readonly string[] = [
  "packages/operator/src/additional-locality.ts",
  "packages/operator/src/session.ts",
  "packages/operator/src/strict-setup-conductor.ts",
];
export const S1_W_CHANGED_SOURCE_PATHS: readonly string[] = [
  ".github/workflows/ci.yml",
  "packages/engine/src/gm-wait-catalogue-current.ts",
  ...S1_W_OPERATOR_PATHS,
];
export const S1_W_SOURCE_PATHS: readonly string[] = [...S1_W_CHANGED_SOURCE_PATHS, S1_W_MANIFEST];

export const S1_W_ACCEPTANCE_TEST = "tests/integration/strict-setup-s3-opening.test.ts";
export const S1_W_RETAINED_TEST_PATHS: readonly string[] = [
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
  "tests/conformance/t-act2-a1-scope.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  S1_W_ACCEPTANCE_TEST,
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/present-day-identities.ts",
];
export const S1_W_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/s1-w-scope.test.ts",
  "tests/support/s1-w-scoped-deltas.ts",
];
export const S1_W_TEST_PATHS: readonly string[] = [
  ...S1_W_RETAINED_TEST_PATHS,
  ...S1_W_NEW_TEST_PATHS,
];
