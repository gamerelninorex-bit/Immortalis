import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { FORCE_2A_CATALOGUE } from "./force-2a-scoped-deltas.ts";

/** P1 (issue #214): the exact paths this package owns, over the main it was built on (the merge of PR #237, test time limits). */
export const P1_BASE = "8d9e69d934feafb634be14bc0a4a2dbd5fa1bdec";
/** P1's merge into `main` (PR #239). Its guard compares these two commits: a later slice edits the live tree. */
export const P1_MERGE = "9444733c7aab526e65b69f5c7dad5494e030f82a";
export const P1_PREVIOUS_CATALOGUE = FORCE_2A_CATALOGUE;
export const P1_CATALOGUE = "373c7ffe62358d036056bc0271b01c862ed10407fca1ff636f7b39c63718f205";
export const P1_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${P1_CATALOGUE}.json`;
export const P1_CHANGED_PRODUCTION_PATHS: readonly string[] = [
  "packages/operator/src/setup-acquisition.ts",
  "packages/operator/src/setup-recognition.ts",
  "packages/operator/src/strict-setup-conductor.ts",
];
export const P1_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  ...P1_CHANGED_PRODUCTION_PATHS,
];
export const P1_NEW_SOURCE_PATHS: readonly string[] = [P1_MANIFEST];
export const P1_SOURCE_PATHS: readonly string[] = [
  ...P1_CHANGED_SOURCE_PATHS,
  ...P1_NEW_SOURCE_PATHS,
];

export const P1_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/force-2a-scope.test.ts",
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
  "tests/integration/e-o1b-setup-acquisition.test.ts",
  "tests/integration/e-o2-recognition-route.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/strict-setup-s3-opening.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/e-o1b-contexts.ts",
  "tests/support/present-day-identities.ts",
];
export const P1_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/p1-scope.test.ts",
  "tests/integration/p1-setup-chain.test.ts",
  "tests/support/p1-scoped-deltas.ts",
];
export const P1_TEST_PATHS: readonly string[] = [...P1_RETAINED_TEST_PATHS, ...P1_NEW_TEST_PATHS];

/** A file P1 changed is read as it stood at P1's base wherever an earlier slice's own pins still read it. */
export const beforeP1Over =
  (before: (path: string) => Buffer) =>
  (path: string): Buffer => {
    const bytes = before(path);
    return P1_CHANGED_PRODUCTION_PATHS.includes(path) && bytes.equals(readFileSync(path))
      ? execFileSync("git", ["show", `${P1_BASE}:${path}`], { maxBuffer: 16 * 1024 * 1024 })
      : bytes;
  };
