import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

export const E_O1A_BASE = "38e3db2d914dc1b457f4db117917b1afd05c6f29";
export const E_O1A_CATALOGUE = "cf97890724c8eb92e2b27417a76a5afdc6abfb5d45d9975daae7997d0d7c4c28";
export const E_O1A_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${E_O1A_CATALOGUE}.json`;
export const E_O1A_PRODUCTION_PATHS: readonly string[] = [
  "packages/contracts/src/referee.ts",
  "packages/engine/src/referee/admission.ts",
  "packages/engine/src/referee/derive.ts",
  "packages/operator/src/original-pc-keep.ts",
  "packages/operator/src/original-pc.ts",
  "packages/operator/src/referee-exchange.ts",
  "packages/operator/src/setup-author-link.ts",
  "packages/operator/src/strict-setup-conductor.ts",
];
export const E_O1A_CHANGED_SOURCE_PATHS = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  ...E_O1A_PRODUCTION_PATHS,
];
export const E_O1A_NEW_SOURCE_PATHS = [E_O1A_MANIFEST];
export const E_O1A_SOURCE_PATHS = [...E_O1A_CHANGED_SOURCE_PATHS, ...E_O1A_NEW_SOURCE_PATHS];

export const E_O1A_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/observe-request-conformance.test.ts",
  "tests/conformance/operator-conformance.test.ts",
  "tests/conformance/original-pc-conformance.test.ts",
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
  "tests/integration/referee-adapter.test.ts",
  "tests/integration/strict-setup-s3-opening.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/present-day-identities.ts",
];
export const E_O1A_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/e-o1a-scope.test.ts",
  "tests/fixtures/e-o1a-s1-c-ordinary.json",
  "tests/fixtures/e-o1a-s1-c-receipt.json",
  "tests/support/e-o1a-contexts.ts",
  "tests/support/e-o1a-scoped-deltas.ts",
  "tests/unit/e-o1a-referee.test.ts",
];
export const E_O1A_TEST_PATHS = [...E_O1A_RETAINED_TEST_PATHS, ...E_O1A_NEW_TEST_PATHS];

export const beforeEO1aOver =
  (before: (path: string) => Buffer) =>
  (path: string): Buffer => {
    const bytes = before(path);
    return E_O1A_PRODUCTION_PATHS.includes(path) && bytes.equals(readFileSync(path))
      ? execFileSync("git", ["show", `${E_O1A_BASE}:${path}`], { maxBuffer: 16 * 1024 * 1024 })
      : bytes;
  };
