import { OFFICE_1_CATALOGUE } from "./office-1-scoped-deltas.ts";

/**
 * FORCE-2c (a captive stays on the company's record after a detachment rejoins): the exact paths this slice owns, over the main it stands
 * on (OFFICE-1's merge, PR #244). tests/conformance/force-2c-scope.test.ts holds the live tree to them. It adds no kind and no source file.
 */
export const FORCE_2C_BASE = "53871a0cda2bcf0ac6c134f49a9fb842b40d45ad";
/** Appended last to the checkpoint-cache identity only; written out here, never read back from production. */
export const FORCE_2C_CHECKPOINT_SEGMENT = "+FORCE-2C-DETACHMENT-CAPTIVES-V1";
export const FORCE_2C_PREVIOUS_CATALOGUE = OFFICE_1_CATALOGUE;
export const FORCE_2C_CATALOGUE =
  "173cc150196a6384cbe82441e35872aa172b3130705c4970240192e2ef172f37";
export const FORCE_2C_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${FORCE_2C_CATALOGUE}.json`;
export const FORCE_2C_DOCUMENT_PATHS: readonly string[] = [
  "docs/initial-population-admission-foundation.md",
];
export const FORCE_2C_PRODUCTION_PATHS: readonly string[] = [
  "packages/engine/src/military/adapter.ts",
  "packages/engine/src/military/loss.ts",
  "packages/engine/src/military/read.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/operator/src/military.ts",
];
export const FORCE_2C_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  ...FORCE_2C_PRODUCTION_PATHS,
];
export const FORCE_2C_NEW_SOURCE_PATHS: readonly string[] = [FORCE_2C_MANIFEST];
export const FORCE_2C_SOURCE_PATHS: readonly string[] = [
  ...FORCE_2C_CHANGED_SOURCE_PATHS,
  ...FORCE_2C_NEW_SOURCE_PATHS,
];

export const FORCE_2C_RETAINED_TEST_PATHS: readonly string[] = [
  // not FORCE-2c's work: two chance-prone tests fixed on top of its merge, listed here because this live guard compares the working tree
  "tests/integration/civic-p0.test.ts",
  "tests/integration/source-observation-foundation.test.ts",
  "tests/conformance/e-o1b-scope.test.ts",
  "tests/conformance/e-o2-scope.test.ts",
  "tests/conformance/force-2b-scope.test.ts",
  "tests/conformance/gm-wait-b0-conformance.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/office-1-scope.test.ts",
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
  "tests/conformance/v2-landing-scope.test.ts",
  "tests/integration/f014b-checkpoint-identity.test.ts",
  "tests/integration/f014b-combined-history.test.ts",
  "tests/integration/formation-captives.test.ts",
  "tests/integration/health-1a-1-g.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/t-act2-a3-a2-wv-history.test.ts",
  "tests/integration/t-act2-a3-a2-ww-workshop.test.ts",
  "tests/integration/v2-landing.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/office-1-scoped-deltas.ts",
  "tests/support/present-day-identities.ts",
];
export const FORCE_2C_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/force-2c-scope.test.ts",
  "tests/integration/formation-captives-detachment.test.ts",
  "tests/support/force-2c-scoped-deltas.ts",
];
export const FORCE_2C_TEST_PATHS: readonly string[] = [
  ...FORCE_2C_RETAINED_TEST_PATHS,
  ...FORCE_2C_NEW_TEST_PATHS,
];
