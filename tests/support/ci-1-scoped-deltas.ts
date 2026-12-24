export const CI_1_BASE = "5cc9dca6003bbc9ea00f4f37227bf06491a14952";
export const CI_1_WORKFLOW = ".github/workflows/ci.yml";
export const CI_1_NON_TEST_PATHS = [CI_1_WORKFLOW, "CONTRIBUTING.md"];

export const CI_1_RETAINED_TEST_PATHS = [
  "tests/conformance/b1-s1-scope-conformance.test.ts",
  "tests/conformance/b1-s2s3-scope-conformance.test.ts",
  "tests/conformance/e-o1a-scope.test.ts",
  "tests/conformance/p5-a-source.test.ts",
  "tests/conformance/p5-b1-source.test.ts",
  "tests/conformance/p5-s3-source.test.ts",
  "tests/conformance/p5-s4-source.test.ts",
  "tests/conformance/p5-s5-source.test.ts",
  "tests/conformance/p5-s6-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
];
export const CI_1_NEW_TEST_PATHS = [
  "tests/conformance/ci-1-workflow.test.ts",
  "tests/support/ci-1-scoped-deltas.ts",
];
export const CI_1_TEST_PATHS = [...CI_1_RETAINED_TEST_PATHS, ...CI_1_NEW_TEST_PATHS];
