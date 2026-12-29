export const TRUST_GM_2_BASE = "02b2c0915e536ac1e06777a013b763e795ca7fca";
export const TRUST_GM_2_CATALOGUE =
  "9535690f7e2afba88630af73a7d0fba6e8a066bd544fecc4b4027e2842fd8c6e";
export const TRUST_GM_2_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${TRUST_GM_2_CATALOGUE}.json`;

export const TRUST_GM_2_PRODUCTION_PATHS = [
  "apps/phone/src/route-stages.ts",
  "packages/contracts/src/pc-collection.ts",
  "packages/engine/src/epistemic/setup-acquisition.ts",
  "packages/engine/src/epistemic/setup-correspondence.ts",
  "packages/engine/src/epistemic/setup-recognition.ts",
  "packages/engine/src/index.ts",
  "packages/engine/src/pc-collection/adapter.ts",
  "packages/engine/src/pc-collection/admission.ts",
  "packages/engine/src/pc-collection/clarification.ts",
  "packages/engine/src/pc-collection/delegation.ts",
  "packages/engine/src/pc-collection/derive.ts",
  "packages/engine/src/pc-collection/determinations.ts",
  "packages/operator/src/collection-delegation.ts",
  "packages/operator/src/collection-referee.ts",
  "packages/operator/src/known-place-travel.ts",
  "packages/operator/src/setup-recognition.ts",
];
export const TRUST_GM_2_SOURCE_PATHS = [
  ...TRUST_GM_2_PRODUCTION_PATHS,
  "packages/engine/src/gm-wait-catalogue-current.ts",
  TRUST_GM_2_MANIFEST,
];
export const TRUST_GM_2_TEST_PATHS = [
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
  "tests/conformance/trust-gm-1-scope.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/pc-collection-delegation.test.ts",
  "tests/integration/trust-gm-2-timing.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/gather-others-1-scoped-deltas.ts",
  "tests/support/present-day-identities.ts",
  "tests/support/trust-gm-1-scoped-deltas.ts",
  "tests/support/trust-gm-2-scoped-deltas.ts",
];
