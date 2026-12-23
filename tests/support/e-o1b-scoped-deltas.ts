import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

export const E_O1B_BASE = "6239fdc466d95a4da760661e118fea3188e502ed";
/** E-O1b's reviewed head. The CI-1 guard follow-up freezes E-O1b's path and budget checks here. */
export const E_O1B_HEAD = "1fe35407cd594d3a8e20953a15c547eb351aa1cb";
/** The only files that follow-up changes; it adds none. */
export const CI_1_GUARD_FOLLOW_UP_PATHS: readonly string[] = [
  "tests/conformance/ci-1-workflow.test.ts",
  "tests/conformance/e-o1b-scope.test.ts",
  "tests/support/e-o1b-scoped-deltas.ts",
];
export const E_O1B_CATALOGUE = "160c045179c62b22a150e89d68f8c9f260f5adc49b333ae8d7144777db0b75be";
/** The one segment E-O1b appends to the checkpoint verifier identity (never to the recorded history identity). */
export const E_O1B_CHECKPOINT_SEGMENT = "+T-ACT2-E-OWNER-HISTORY-V2-DRAFT-E-O1B";
export const E_O1B_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${E_O1B_CATALOGUE}.json`;

/** Existing production files E-O1b edits. */
export const E_O1B_CHANGED_PRODUCTION_PATHS: readonly string[] = [
  "packages/contracts/src/index.ts",
  "packages/engine/src/epistemic/integrity.ts",
  "packages/engine/src/initial-setup/sunset-guard.ts",
  "packages/engine/src/initial-setup/sunset-policy.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/engine/src/owners/registry.ts",
  "packages/engine/src/world/canonical-campaign.ts",
  "packages/operator/src/original-pc.ts",
  "packages/operator/src/setup-author-link.ts",
];
/** New production files E-O1b adds. */
export const E_O1B_NEW_PRODUCTION_PATHS: readonly string[] = [
  "packages/contracts/src/setup-acquisition.ts",
  "packages/engine/src/epistemic/setup-acquisition.ts",
  "packages/operator/src/setup-acquisition.ts",
];
export const E_O1B_PRODUCTION_PATHS: readonly string[] = [
  ...E_O1B_CHANGED_PRODUCTION_PATHS,
  ...E_O1B_NEW_PRODUCTION_PATHS,
];
export const E_O1B_CHANGED_SOURCE_PATHS = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  ...E_O1B_CHANGED_PRODUCTION_PATHS,
];
export const E_O1B_NEW_SOURCE_PATHS = [E_O1B_MANIFEST, ...E_O1B_NEW_PRODUCTION_PATHS];
export const E_O1B_SOURCE_PATHS = [...E_O1B_CHANGED_SOURCE_PATHS, ...E_O1B_NEW_SOURCE_PATHS];

export const E_O1B_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/ci-1-workflow.test.ts",
  "tests/conformance/epistemic-access-conformance.test.ts",
  "tests/conformance/gm-wait-b0-conformance.test.ts",
  "tests/conformance/gm-wait-catalogue-s2-census.test.ts",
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
  "tests/conformance/r1-presence-only-conformance.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/t-act2-a1-scope.test.ts",
  "tests/conformance/t-act2-a3-a2-scope.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/integration/f014b-checkpoint-identity.test.ts",
  "tests/integration/f014b-combined-history.test.ts",
  "tests/integration/health-1a-1-g.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/t-act2-a3-a2-wv-history.test.ts",
  "tests/integration/t-act2-a3-a2-ww-workshop.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/expected-surface.ts",
  "tests/support/present-day-identities.ts",
];
export const E_O1B_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/e-o1b-scope.test.ts",
  "tests/integration/e-o1b-acquisition-cold.test.ts",
  "tests/integration/e-o1b-setup-acquisition.test.ts",
  "tests/support/e-o1b-contexts.ts",
  "tests/support/e-o1b-scoped-deltas.ts",
  "tests/unit/e-o1b-acquisition.test.ts",
];
export const E_O1B_TEST_PATHS = [...E_O1B_RETAINED_TEST_PATHS, ...E_O1B_NEW_TEST_PATHS];

export const beforeEO1bOver =
  (before: (path: string) => Buffer) =>
  (path: string): Buffer => {
    const bytes = before(path);
    return E_O1B_CHANGED_PRODUCTION_PATHS.includes(path) && bytes.equals(readFileSync(path))
      ? execFileSync("git", ["show", `${E_O1B_BASE}:${path}`], { maxBuffer: 16 * 1024 * 1024 })
      : bytes;
  };
