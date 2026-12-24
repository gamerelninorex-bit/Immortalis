import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** E-O2 was built from the head of draft PR #227 (construction order #229). */
export const E_O2_BASE = "d43b0c4d6488c9274fac8a78490f6306f8966340";
export const E_O2_CATALOGUE = "f0b43449630102820b672381df2ac911937c4120e2ed9cd6498be23794d0aa4f";
/** The draft checkpoint segment, succeeding E-O1b's in the checkpoint verifier identity only (never the history identity). */
export const E_OWNER_V2_CHECKPOINT_SEGMENT = "+T-ACT2-E-OWNER-HISTORY-V2-DRAFT-E-O2";
export const E_O2_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${E_O2_CATALOGUE}.json`;

/** Existing production files E-O2 edits. */
export const E_O2_CHANGED_PRODUCTION_PATHS: readonly string[] = [
  "apps/phone/src/referee-startup.ts",
  "packages/contracts/src/index.ts",
  "packages/contracts/src/setup-acquisition.ts",
  "packages/engine/src/epistemic/integrity.ts",
  "packages/engine/src/epistemic/setup-acquisition.ts",
  "packages/engine/src/initial-setup/sunset-guard.ts",
  "packages/engine/src/initial-setup/sunset-policy.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/engine/src/owners/registry.ts",
  "packages/engine/src/referee/integrity.ts",
  "packages/engine/src/world/canonical-campaign.ts",
  "packages/operator/src/referee-exchange.ts",
  "packages/operator/src/referee-mcp.ts",
  "packages/operator/src/setup-author-link.ts",
];
/** New production files E-O2 adds. */
export const E_O2_NEW_PRODUCTION_PATHS: readonly string[] = [
  "packages/contracts/src/setup-recognition.ts",
  "packages/engine/src/epistemic/setup-correspondence.ts",
  "packages/engine/src/epistemic/setup-recognition.ts",
  "packages/operator/src/setup-recognition.ts",
];
export const E_O2_PRODUCTION_PATHS: readonly string[] = [
  ...E_O2_CHANGED_PRODUCTION_PATHS,
  ...E_O2_NEW_PRODUCTION_PATHS,
];
export const E_O2_CHANGED_SOURCE_PATHS = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  ...E_O2_CHANGED_PRODUCTION_PATHS,
];
export const E_O2_NEW_SOURCE_PATHS = [E_O2_MANIFEST, ...E_O2_NEW_PRODUCTION_PATHS];
export const E_O2_SOURCE_PATHS = [...E_O2_CHANGED_SOURCE_PATHS, ...E_O2_NEW_SOURCE_PATHS];

/** Tests of earlier slices that E-O2 edits: forced pin moves, the sanctioned live-rule assertions and the review carry-overs. */
export const E_O2_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/current-look-lowering-conformance.test.ts",
  "tests/conformance/e-o1b-scope.test.ts",
  "tests/conformance/epistemic-access-conformance.test.ts",
  "tests/conformance/existing-actor-coupling-conformance.test.ts",
  "tests/conformance/gm-wait-b0-conformance.test.ts",
  "tests/conformance/gm-wait-catalogue-s2-census.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/observe-request-conformance.test.ts",
  "tests/conformance/original-pc-locus-conformance.test.ts",
  "tests/conformance/p5-a-source.test.ts",
  "tests/conformance/p5-b1-source.test.ts",
  "tests/conformance/p5-s0-source.test.ts",
  "tests/conformance/p5-s1-source.test.ts",
  "tests/conformance/p5-s2-source.test.ts",
  "tests/conformance/p5-s3-source.test.ts",
  "tests/conformance/p5-s4-source.test.ts",
  "tests/conformance/p5-s5-source.test.ts",
  "tests/conformance/p5-s6-source.test.ts",
  "tests/conformance/pc-collection-conformance.test.ts",
  "tests/conformance/pc-locus-custody-conformance.test.ts",
  "tests/conformance/pc-movement-conformance.test.ts",
  "tests/conformance/player-view-mcp-conformance.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/t-act2-a1-scope.test.ts",
  "tests/conformance/t-act2-a3-a2-scope.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/integration/e-o1b-acquisition-cold.test.ts",
  "tests/integration/e-o1b-setup-acquisition.test.ts",
  "tests/integration/f014b-checkpoint-identity.test.ts",
  "tests/integration/f014b-combined-history.test.ts",
  "tests/integration/health-1a-1-g.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/t-act2-a3-a2-wv-history.test.ts",
  "tests/integration/t-act2-a3-a2-ww-workshop.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/e-o1b-contexts.ts",
  "tests/support/expected-surface.ts",
  "tests/support/present-day-identities.ts",
  "tests/unit/e-o1b-acquisition.test.ts",
];
export const E_O2_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/e-o2-scope.test.ts",
  "tests/integration/e-o2-recognition-cold.test.ts",
  "tests/integration/e-o2-recognition-route.test.ts",
  "tests/support/e-o2-contexts.ts",
  "tests/support/e-o2-scoped-deltas.ts",
  "tests/unit/e-o2-recognition.test.ts",
];
export const E_O2_TEST_PATHS = [...E_O2_RETAINED_TEST_PATHS, ...E_O2_NEW_TEST_PATHS];

/** A file E-O2 edits, read as it was before E-O2, unless an earlier restore in the chain already claimed it. */
export const beforeEO2Over =
  (before: (path: string) => Buffer) =>
  (path: string): Buffer => {
    const bytes = before(path);
    return E_O2_CHANGED_PRODUCTION_PATHS.includes(path) && bytes.equals(readFileSync(path))
      ? execFileSync("git", ["show", `${E_O2_BASE}:${path}`], { maxBuffer: 16 * 1024 * 1024 })
      : bytes;
  };
