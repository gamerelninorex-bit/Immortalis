import { beforeCivicP0 } from "./act-civic-p0-scoped-deltas.ts";
import { P5_B1_CHANGED_SOURCE_PATHS, beforeP5B1 } from "./p5-b1-scoped-deltas.ts";
import { P5_A_CHANGED_SOURCE_PATHS } from "./p5-a-scoped-deltas.ts";
import { execFileSync } from "node:child_process";

/** Accepted main at SET-1-R1 dispatch. Earlier guards keep their own subjects and anchors. */
export const SET_1_RELAY_BASE = "410e8ce167c4caaf265af1620d6e13e48ce11a09";
export const SET_1_RELAY_CATALOGUE =
  "43cb6d5abe2e43c0c15ea1bdc9e432e7fa3b02bd3ce4ab854903fe8aeee7900a";
export const SET_1_RELAY_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${SET_1_RELAY_CATALOGUE}.json`;
export const SET_1_RELAY_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/contracts/src/spec-identity.ts",
  "packages/engine/src/commit/campaign-core.ts",
  "packages/engine/src/gm-wait-catalogue-current.ts",
  "packages/engine/src/index.ts",
  "packages/engine/src/initial-setup/admission.ts",
  "packages/engine/src/initial-setup/publish.ts",
  "packages/engine/src/initial-setup/rules.ts",
  "packages/engine/src/ms-setup/fence.ts",
  "packages/engine/src/ms-setup/prefix.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/engine/src/owners/extension.ts",
  "packages/engine/src/owners/registry.ts",
  "packages/engine/src/pc-collection/execution-observation.ts",
  "packages/engine/src/pc-collection/rules.ts",
  "packages/engine/src/persistence/checkpoint-package.ts",
  "packages/operator/src/chronology-capture.ts",
  "packages/operator/src/index.ts",
  "packages/operator/src/initial-setup.ts",
  "packages/operator/src/strict-setup-conductor.ts",
  "packages/testkit/src/index.ts",
  "spec/f027/spec-lock.json",
  "tools/check-spec.ts",
];
export const SET_1_RELAY_NEW_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/initial-setup/relay-receipt.ts",
  "packages/operator/src/relay-evidence.ts",
  "packages/testkit/src/relay-receipts.ts",
  "spec/f027/act-1a1-original-spec-lock.json.freeze",
  "tools/check-set-1-relay-lock.ts",
  SET_1_RELAY_MANIFEST,
];

export const SET_1_RELAY_SOURCE_PATHS: readonly string[] = [
  ...SET_1_RELAY_CHANGED_SOURCE_PATHS,
  ...SET_1_RELAY_NEW_SOURCE_PATHS,
];
export const SET_1_RELAY_APPS_PACKAGES_PATHS = SET_1_RELAY_SOURCE_PATHS.filter(
  (path) => path.startsWith("apps/") || path.startsWith("packages/"),
);
export const SET_1_RELAY_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/a0-scope-conformance.test.ts",
  "tests/conformance/a1-1-scope-conformance.test.ts",
  "tests/conformance/actor-presence-conformance.test.ts",
  "tests/conformance/auditory-premises-conformance.test.ts",
  "tests/conformance/current-look-lowering-conformance.test.ts",
  "tests/conformance/freight-profile-conformance.test.ts",
  "tests/conformance/gm-wait-b0-conformance.test.ts",
  "tests/conformance/gm-wait-catalogue-s2-census.test.ts",
  "tests/conformance/initial-locality-c1c2-registration.test.ts",
  "tests/conformance/ms-setup-source.test.ts",
  "tests/conformance/observe-request-conformance.test.ts",
  "tests/conformance/operator-conformance.test.ts",
  "tests/conformance/player-view-mcp-conformance.test.ts",
  "tests/security/operator-security.test.ts",
  "tests/unit/pending-action-store.test.ts",
  "tests/conformance/clock-origin-custody-conformance.test.ts",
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
  "tests/integration/health-1a-1-g.test.ts",
  "tests/integration/operator-capture-existing-law.test.ts",
  "tests/integration/population-stage-authority.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/pc-collection-bootstrap-loop.test.ts",
  "tests/integration/strict-setup-s3-opening.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/present-day-identities.ts",
];
export const SET_1_RELAY_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/set-1-relay-lock.test.ts",
  "tests/integration/set-1-relay-guard.test.ts",
  "tests/support/set-1-relay-scoped-deltas.ts",
];

export const SET_1_RELAY_TEST_PATHS: readonly string[] = [
  ...SET_1_RELAY_RETAINED_TEST_PATHS,
  ...SET_1_RELAY_NEW_TEST_PATHS,
];

export function beforeSet1Relay(path: string): Buffer {
  return SET_1_RELAY_CHANGED_SOURCE_PATHS.includes(path) ||
    path === "tests/integration/strict-setup-s3-opening.test.ts"
    ? execFileSync("git", ["show", `${SET_1_RELAY_BASE}:${path}`], {
        maxBuffer: 16 * 1024 * 1024,
      })
    : beforeCivicP0(path);
}

export function beforeSet1RelayOrP5B1(path: string): Buffer {
  return P5_A_CHANGED_SOURCE_PATHS.includes(path) || P5_B1_CHANGED_SOURCE_PATHS.includes(path)
    ? beforeP5B1(path)
    : beforeSet1Relay(path);
}

export const set1RelayPredecessorSpecDigest = (): string => {
  const identity = beforeSet1Relay("packages/contracts/src/spec-identity.ts").toString("utf8");
  const match = /"spec_lock_sha256": "([0-9a-f]{64})"/.exec(identity);
  if (!match?.[1]) throw new Error("predecessor spec identity missing");
  return match[1];
};
