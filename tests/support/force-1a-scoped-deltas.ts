import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** FORCE-1a (issue #224): the exact paths this slice owns, over the head of main it was moved onto (Sovereign order recorded on PR #226). */
export const FORCE_1A_BASE = "f71debf66c0122add9d034ec6a168c0449b6d97f";
export const FORCE_1A_KIND_IDS = ["population_commitment", "military_formation"] as const;
/** Appended last to the checkpoint-cache identity only; written out here, never read back from production. */
export const FORCE_1A_CHECKPOINT_SEGMENT = "+FORCE-1A-COMMITMENT-FORMATION-V2";
export const FORCE_1A_PREVIOUS_CATALOGUE =
  "988fdaf42fd0f7dae397687569f0acfce3dd2a27e5dd9aef68337d1b87449374";
export const FORCE_1A_CATALOGUE =
  "7ba1316aa5e8c7b01dd4fffb29af16501e8bb671eabe303066ff3e181651b20e";
export const FORCE_1A_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${FORCE_1A_CATALOGUE}.json`;
export const FORCE_1A_DOCUMENT_PATHS: readonly string[] = [
  "docs/initial-population-admission-foundation.md",
];
export const FORCE_1A_CHANGED_PRODUCTION_PATHS: readonly string[] = [
  "packages/contracts/src/index.ts",
  "packages/engine/src/index.ts",
  "packages/engine/src/initial-setup/sunset-guard.ts",
  "packages/engine/src/initial-setup/sunset-policy.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/engine/src/owners/registry.ts",
  "packages/engine/src/pc-collection/admission.ts",
  // the two paths outside the brief's list, approved by the Sovereign after the stop report on issue #224
  "packages/engine/src/population/p5-q13-accounting.ts",
  "packages/operator/src/cli.ts",
  "packages/operator/src/confirmation.ts",
  "packages/operator/src/index.ts",
  "packages/operator/src/initial-population.ts",
  // the third path outside the brief's list, approved by the Sovereign's round 3 order on PR #226 after the independent review
  "packages/protocol/src/pc-transfer-advance.ts",
];
export const FORCE_1A_NEW_PRODUCTION_PATHS: readonly string[] = [
  "packages/contracts/src/military.ts",
  "packages/contracts/src/population-commitment.ts",
  "packages/engine/src/military/adapter.ts",
  "packages/engine/src/military/admission.ts",
  "packages/engine/src/military/read.ts",
  "packages/engine/src/population/commitment.ts",
  "packages/operator/src/military.ts",
];
export const FORCE_1A_PRODUCTION_PATHS: readonly string[] = [
  ...FORCE_1A_CHANGED_PRODUCTION_PATHS,
  ...FORCE_1A_NEW_PRODUCTION_PATHS,
];
export const FORCE_1A_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  ...FORCE_1A_CHANGED_PRODUCTION_PATHS,
];
export const FORCE_1A_NEW_SOURCE_PATHS: readonly string[] = [
  FORCE_1A_MANIFEST,
  ...FORCE_1A_NEW_PRODUCTION_PATHS,
];
export const FORCE_1A_SOURCE_PATHS: readonly string[] = [
  ...FORCE_1A_CHANGED_SOURCE_PATHS,
  ...FORCE_1A_NEW_SOURCE_PATHS,
];

export const FORCE_1A_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/actor-capability-conformance.test.ts",
  "tests/conformance/b1-s1-scope-conformance.test.ts",
  "tests/conformance/b1-s2s3-scope-conformance.test.ts",
  "tests/conformance/civic-p0-scope.test.ts",
  "tests/conformance/culture-conformance.test.ts",
  "tests/conformance/economy-conformance.test.ts",
  "tests/conformance/entity-transition-conformance.test.ts",
  "tests/conformance/epistemic-access-conformance.test.ts",
  "tests/conformance/existing-actor-compilation-conformance.test.ts",
  "tests/conformance/freight-profile-conformance.test.ts",
  "tests/conformance/gip-conformance.test.ts",
  "tests/conformance/gm-wait-b0-conformance.test.ts",
  "tests/conformance/gm-wait-catalogue-s2-census.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/initial-population-conformance.test.ts",
  "tests/conformance/kti-conformance.test.ts",
  "tests/conformance/logistics-conformance.test.ts",
  "tests/conformance/observe-request-conformance.test.ts",
  "tests/conformance/operator-conformance.test.ts",
  "tests/conformance/p5-a-source.test.ts",
  "tests/conformance/p5-b1-source.test.ts",
  "tests/conformance/p5-s0-source.test.ts",
  "tests/conformance/p5-s1-source.test.ts",
  "tests/conformance/p5-s2-source.test.ts",
  "tests/conformance/p5-s3-source.test.ts",
  "tests/conformance/p5-s4-source.test.ts",
  "tests/conformance/p5-s5-source.test.ts",
  "tests/conformance/p5-s6-source.test.ts",
  "tests/conformance/pc-capability-conformance.test.ts",
  "tests/conformance/pc-collection-conformance.test.ts",
  "tests/conformance/pc-movement-conformance.test.ts",
  "tests/conformance/player-view-mcp-conformance.test.ts",
  "tests/conformance/population-conformance.test.ts",
  "tests/conformance/production-conformance.test.ts",
  "tests/conformance/protocol-pc-transfer-advance-conformance.test.ts",
  "tests/conformance/s1-b-scope.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/t-act2-a1-scope.test.ts",
  "tests/conformance/t-act2-a3-a2-scope.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/conformance/temporal-conformance.test.ts",
  "tests/conformance/workforce-carriers-conformance.test.ts",
  "tests/integration/f014b-checkpoint-identity.test.ts",
  "tests/integration/f014b-combined-history.test.ts",
  "tests/integration/health-1a-1-g.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/t-act2-a3-a2-wv-history.test.ts",
  "tests/integration/t-act2-a3-a2-ww-workshop.test.ts",
  "tests/security/initial-population-security.test.ts",
  "tests/security/operator-null-pc-security.test.ts",
  "tests/security/p5-s1-static-boundary.test.ts",
  "tests/security/p5-s2-static-boundary.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/expected-surface.ts",
  "tests/support/present-day-identities.ts",
  "tests/unit/owner-admission.test.ts",
];
export const FORCE_1A_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/force-1a-scope.test.ts",
  "tests/integration/formation-command.test.ts",
  "tests/integration/formation-cost.test.ts",
  "tests/integration/formation-muster.test.ts",
  "tests/integration/initial-population-first-close.test.ts",
  "tests/integration/protocol-pc-transfer-advance-first-close.test.ts",
  "tests/support/force-1a-scoped-deltas.ts",
  "tests/support/military.ts",
];
export const FORCE_1A_TEST_PATHS: readonly string[] = [
  ...FORCE_1A_RETAINED_TEST_PATHS,
  ...FORCE_1A_NEW_TEST_PATHS,
];

/** The kinds as they stood before this slice appended its two, last in registry order. */
export const withoutForce1aKinds = <T extends { readonly id: string }>(kinds: readonly T[]): T[] =>
  kinds.filter((kind) => !(FORCE_1A_KIND_IDS as readonly string[]).includes(kind.id));

/** The inventory of Population kinds is the one test an earlier slice holds byte-identical that a new Population kind must be entered in. */
const FORCE_1A_READ_AT_BASE: readonly string[] = [
  ...FORCE_1A_CHANGED_PRODUCTION_PATHS,
  "tests/conformance/workforce-carriers-conformance.test.ts",
];
/** A file this slice changed is read as it stood at the slice's base wherever an earlier slice's own pins still read it. */
export const beforeForce1aOver =
  (before: (path: string) => Buffer) =>
  (path: string): Buffer => {
    const bytes = before(path);
    return FORCE_1A_READ_AT_BASE.includes(path) && bytes.equals(readFileSync(path))
      ? execFileSync("git", ["show", `${FORCE_1A_BASE}:${path}`], { maxBuffer: 16 * 1024 * 1024 })
      : bytes;
  };
