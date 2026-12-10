import { execFileSync } from "node:child_process";
import { basename } from "node:path";

export const SET_1_STRICT_S2_BASE = "f080f19e9d3b462843fd93cb3d515e4c89eca826";
export const SET_1_STRICT_S2_CATALOGUE =
  "463fc6dac68b106f5e07adc8b7aab78dea45c2beca1aa88bd528be9f92fd1e35";
export const SET_1_STRICT_S2_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${SET_1_STRICT_S2_CATALOGUE}.json`;

export const SET_1_STRICT_S2_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/operator/src/initial-runner.ts",
  "packages/operator/src/initial-setup.ts",
  "packages/operator/src/locality.ts",
  "packages/operator/src/ms-actor-runner.ts",
  "packages/operator/src/ms-initial-actor.ts",
  "packages/operator/src/strict-setup-selection.ts",
];
export const SET_1_STRICT_S2_NEW_SOURCE_PATHS: readonly string[] = [
  "packages/operator/src/strict-setup-conductor.ts",
  "packages/operator/src/strict-setup-continuity.ts",
];
export const SET_1_STRICT_S2_NEW_OPERATOR_MODULES = SET_1_STRICT_S2_NEW_SOURCE_PATHS.map((path) =>
  basename(path),
);
export const SET_1_STRICT_S2_PACKAGE_PATHS: readonly string[] = [
  ...SET_1_STRICT_S2_CHANGED_SOURCE_PATHS,
  ...SET_1_STRICT_S2_NEW_SOURCE_PATHS,
  "packages/engine/src/gm-wait-catalogue-current.ts",
  SET_1_STRICT_S2_MANIFEST,
];

export function beforeStrictSetupS2(path: string): Buffer | undefined {
  return SET_1_STRICT_S2_CHANGED_SOURCE_PATHS.includes(path)
    ? execFileSync("git", ["show", `${SET_1_STRICT_S2_BASE}:${path}`])
    : undefined;
}

// New cases and the retained scope, archive, and security assertions authorized by R-1 and R-10.
export const SET_1_STRICT_S2_TEST_PATHS: readonly string[] = [
  "tests/conformance/a1-1-scope-conformance.test.ts",
  "tests/conformance/gm-wait-b0-conformance.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/observe-request-conformance.test.ts",
  "tests/conformance/operator-conformance.test.ts",
  "tests/conformance/p5-s0-source.test.ts",
  "tests/conformance/p5-s1-source.test.ts",
  "tests/conformance/p5-s2-source.test.ts",
  "tests/conformance/p5-s3-source.test.ts",
  "tests/conformance/p5-s4-source.test.ts",
  "tests/conformance/p5-s5-source.test.ts",
  "tests/conformance/p5-s6-source.test.ts",
  "tests/conformance/player-view-mcp-conformance.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/integration/operator-capture-existing-law.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/strict-setup-s1-verified-entries.test.ts",
  "tests/integration/strict-setup-s1.test.ts",
  "tests/integration/strict-setup-s2-conductor.test.ts",
  "tests/integration/strict-setup-s2-locality.test.ts",
  "tests/security/operator-null-pc-security.test.ts",
  "tests/security/operator-pc-target-security.test.ts",
  "tests/security/operator-security.test.ts",
  "tests/security/strict-setup-s2-security.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/locality.ts",
  "tests/support/present-day-identities.ts",
  "tests/support/set-1-strict-s2-scoped-deltas.ts",
];
