import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

export const S1_B_BASE = "e0d4fb35204ea06b220060dc2d77ae90ce659409";
export const S1_B_CATALOGUE = "988fdaf42fd0f7dae397687569f0acfce3dd2a27e5dd9aef68337d1b87449374";
export const S1_B_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${S1_B_CATALOGUE}.json`;
export const S1_B_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  "packages/operator/src/confirmation.ts",
  "packages/operator/src/corridor.ts",
  "packages/operator/src/strict-setup-conductor.ts",
];
export const S1_B_NEW_SOURCE_PATHS: readonly string[] = [
  S1_B_MANIFEST,
  "packages/operator/src/corridor-interval.ts",
];
export const S1_B_SOURCE_PATHS = [...S1_B_CHANGED_SOURCE_PATHS, ...S1_B_NEW_SOURCE_PATHS];

export const S1_B_RETAINED_TEST_PATHS: readonly string[] = [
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
  "tests/conformance/s1-w-scope.test.ts",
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
  "tests/unit/corridor-file.test.ts",
];
export const S1_B_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/s1-b-scope.test.ts",
  "tests/support/s1-b-scoped-deltas.ts",
];
export const S1_B_TEST_PATHS = [...S1_B_RETAINED_TEST_PATHS, ...S1_B_NEW_TEST_PATHS];

export const atS1BBase = (path: string): Buffer =>
  execFileSync("git", ["show", `${S1_B_BASE}:${path}`], { maxBuffer: 16 * 1024 * 1024 });

/** Read the accepted predecessor when the delegated reader has no older pin for this path. */
export const beforeS1BOver =
  (before: (path: string) => Buffer) =>
  (path: string): Buffer => {
    const bytes = before(path);
    return (S1_B_CHANGED_SOURCE_PATHS.includes(path) || S1_B_RETAINED_TEST_PATHS.includes(path)) &&
      bytes.equals(readFileSync(path))
      ? atS1BBase(path)
      : bytes;
  };
