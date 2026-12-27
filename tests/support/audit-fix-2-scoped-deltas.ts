import { OFFICE_2A_CATALOGUE, OFFICE_2A_MERGE } from "./office-2a-scoped-deltas.ts";

/** AUDIT-FIX-2 (issue #266): the four repairs and their scope and catalogue bookkeeping. */
export const AUDIT_FIX_2_BASE = OFFICE_2A_MERGE;
export const AUDIT_FIX_2_MERGE = "5fe12127dfaf696bc6b55465289c12493550edbb";
export const AUDIT_FIX_2_PREVIOUS_CATALOGUE = OFFICE_2A_CATALOGUE;
export const AUDIT_FIX_2_CATALOGUE =
  "c5009ed8c6ab76e1d93c2e4039466cb6262a7b4e0dd36889f9f7f09440508119";
export const AUDIT_FIX_2_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${AUDIT_FIX_2_CATALOGUE}.json`;
export const AUDIT_FIX_2_PRODUCTION_PATHS: readonly string[] = [
  "apps/phone/src/chat-tools.ts",
  "packages/engine/src/persistence/file-package.ts",
  "packages/operator/src/chat-wait.ts",
  "packages/operator/src/finish-journey.ts",
];
export const AUDIT_FIX_2_CHANGED_SOURCE_PATHS: readonly string[] = [
  ...AUDIT_FIX_2_PRODUCTION_PATHS,
  "packages/engine/src/gm-wait-catalogue-current.ts",
];
export const AUDIT_FIX_2_NEW_SOURCE_PATHS: readonly string[] = [AUDIT_FIX_2_MANIFEST];
export const AUDIT_FIX_2_SOURCE_PATHS: readonly string[] = [
  ...AUDIT_FIX_2_CHANGED_SOURCE_PATHS,
  ...AUDIT_FIX_2_NEW_SOURCE_PATHS,
];

export const AUDIT_FIX_2_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/h07-source-boundaries.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/office-2a-scope.test.ts",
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
  "tests/integration/chat-goal.test.ts",
  "tests/integration/chat-wait.test.ts",
  "tests/integration/finish-journey.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/office-2a-scoped-deltas.ts",
  "tests/support/present-day-identities.ts",
];
export const AUDIT_FIX_2_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/audit-fix-2-scope.test.ts",
  "tests/support/audit-fix-2-scoped-deltas.ts",
];
export const AUDIT_FIX_2_TEST_PATHS: readonly string[] = [
  ...AUDIT_FIX_2_RETAINED_TEST_PATHS,
  ...AUDIT_FIX_2_NEW_TEST_PATHS,
];
