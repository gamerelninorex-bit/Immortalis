export const SET_1_STRICT_S3_BASE = "1319e37a68560b3fcdabf45929704f9515d0fb02";
export const SET_1_STRICT_S3_CATALOGUE =
  "381f76daecbdfc5461fd93dde2f71debf1563bce91baa8d975ed3d0f581210e6";
export const SET_1_STRICT_S3_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${SET_1_STRICT_S3_CATALOGUE}.json`;

export const SET_1_STRICT_S3_CONDUCTOR = "packages/operator/src/strict-setup-conductor.ts";
export const SET_1_STRICT_S3_PACKAGE_PATHS: readonly string[] = [
  SET_1_STRICT_S3_CONDUCTOR,
  "packages/engine/src/gm-wait-catalogue-current.ts",
  SET_1_STRICT_S3_MANIFEST,
];

export const SET_1_STRICT_S3_TEST_PATHS: readonly string[] = [
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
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
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/strict-setup-s3-opening.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/present-day-identities.ts",
  "tests/support/set-1-strict-s3-scoped-deltas.ts",
];
