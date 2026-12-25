/**
 * FORCE-2b (capture and release): the exact paths this slice owns, over the main it stands on (P1's merge, PR #239).
 * tests/conformance/force-2b-scope.test.ts holds the live tree to them.
 */
export const FORCE_2B_BASE = "9444733c7aab526e65b69f5c7dad5494e030f82a";
/** FORCE-2b's merge into `main` (PR #240). Its guard compares these two commits: a later slice edits the live tree. */
export const FORCE_2B_MERGE = "df724627824008adb7065b17f86ceb528e5ce235";
export const FORCE_2B_KIND_IDS = ["military_capture_events", "world_person_custody"] as const;
/** Appended last to the checkpoint-cache identity only; written out here, never read back from production. */
export const FORCE_2B_CHECKPOINT_SEGMENT = "+FORCE-2B-CAPTURE-CUSTODY-V1";
export const FORCE_2B_PREVIOUS_CATALOGUE =
  "373c7ffe62358d036056bc0271b01c862ed10407fca1ff636f7b39c63718f205";
export const FORCE_2B_CATALOGUE =
  "5849eb7e3f7c88ca43e714837ea21297fff4956ca9bf87b504ed78f85957af6c";
export const FORCE_2B_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${FORCE_2B_CATALOGUE}.json`;
export const FORCE_2B_DOCUMENT_PATHS: readonly string[] = [
  "docs/initial-population-admission-foundation.md",
];
export const FORCE_2B_CHANGED_PRODUCTION_PATHS: readonly string[] = [
  "packages/contracts/src/index.ts",
  "packages/engine/src/index.ts",
  "packages/engine/src/initial-setup/sunset-guard.ts",
  "packages/engine/src/initial-setup/sunset-policy.ts",
  "packages/engine/src/military/adapter.ts",
  "packages/engine/src/military/admission.ts",
  "packages/engine/src/military/loss.ts",
  "packages/engine/src/military/read.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/engine/src/owners/registry.ts",
  "packages/engine/src/pc-collection/admission.ts",
  "packages/engine/src/population/commitment.ts",
  "packages/operator/src/cli.ts",
  "packages/operator/src/military.ts",
];
export const FORCE_2B_NEW_PRODUCTION_PATHS: readonly string[] = [
  "packages/contracts/src/military-capture.ts",
  "packages/contracts/src/person-custody.ts",
  "packages/engine/src/military/capture.ts",
  "packages/engine/src/world/person-custody.ts",
];
export const FORCE_2B_PRODUCTION_PATHS: readonly string[] = [
  ...FORCE_2B_CHANGED_PRODUCTION_PATHS,
  ...FORCE_2B_NEW_PRODUCTION_PATHS,
];
export const FORCE_2B_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  ...FORCE_2B_CHANGED_PRODUCTION_PATHS,
];
export const FORCE_2B_NEW_SOURCE_PATHS: readonly string[] = [
  FORCE_2B_MANIFEST,
  ...FORCE_2B_NEW_PRODUCTION_PATHS,
];
export const FORCE_2B_SOURCE_PATHS: readonly string[] = [
  ...FORCE_2B_CHANGED_SOURCE_PATHS,
  ...FORCE_2B_NEW_SOURCE_PATHS,
];

export const FORCE_2B_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/b1-s1-scope-conformance.test.ts",
  "tests/conformance/b1-s2s3-scope-conformance.test.ts",
  "tests/conformance/civic-p0-scope.test.ts",
  "tests/conformance/corridor-conformance.test.ts",
  "tests/conformance/e-o1b-scope.test.ts",
  "tests/conformance/e-o2-scope.test.ts",
  "tests/conformance/economy-conformance.test.ts",
  "tests/conformance/entity-transition-conformance.test.ts",
  "tests/conformance/existing-actor-compilation-conformance.test.ts",
  "tests/conformance/existing-actor-coupling-conformance.test.ts",
  "tests/conformance/existing-actor-handover-conformance.test.ts",
  "tests/conformance/force-1a-scope.test.ts",
  "tests/conformance/force-2a-scope.test.ts",
  "tests/conformance/gm-wait-b0-conformance.test.ts",
  "tests/conformance/gm-wait-catalogue-s2-census.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/operator-conformance.test.ts",
  "tests/conformance/original-pc-locus-conformance.test.ts",
  "tests/conformance/p1-scope.test.ts",
  "tests/conformance/p5-a-source.test.ts",
  "tests/conformance/p5-b1-source.test.ts",
  "tests/conformance/p5-s0-source.test.ts",
  "tests/conformance/p5-s1-source.test.ts",
  "tests/conformance/p5-s2-source.test.ts",
  "tests/conformance/p5-s3-source.test.ts",
  "tests/conformance/p5-s4-source.test.ts",
  "tests/conformance/p5-s5-source.test.ts",
  "tests/conformance/p5-s6-source.test.ts",
  "tests/conformance/pc-capability-carry-forward-conformance.test.ts",
  "tests/conformance/pc-collection-conformance.test.ts",
  "tests/conformance/pc-locus-custody-conformance.test.ts",
  "tests/conformance/pc-movement-conformance.test.ts",
  "tests/conformance/production-conformance.test.ts",
  "tests/conformance/s1-b-scope.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/source-drawdown-conformance.test.ts",
  "tests/conformance/t-act2-a1-scope.test.ts",
  "tests/conformance/t-act2-a3-a2-scope.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/conformance/v2-landing-scope.test.ts",
  "tests/contract/world-corridor-schemas.test.ts",
  "tests/integration/f014b-checkpoint-identity.test.ts",
  "tests/integration/f014b-combined-history.test.ts",
  "tests/integration/formation-cost.test.ts",
  "tests/integration/health-1a-1-g.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/t-act2-a3-a2-wv-history.test.ts",
  "tests/integration/t-act2-a3-a2-ww-workshop.test.ts",
  "tests/integration/v2-landing.test.ts",
  "tests/security/p5-s1-static-boundary.test.ts",
  "tests/security/p5-s2-static-boundary.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/expected-surface.ts",
  "tests/support/p1-scoped-deltas.ts",
  "tests/support/present-day-identities.ts",
  "tests/unit/owner-admission.test.ts",
];
export const FORCE_2B_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/force-2b-scope.test.ts",
  "tests/integration/formation-captives-command.test.ts",
  "tests/integration/formation-captives-gathering.test.ts",
  "tests/integration/formation-captives.test.ts",
  "tests/support/force-2b-scoped-deltas.ts",
  "tests/support/military-capture.ts",
];
export const FORCE_2B_TEST_PATHS: readonly string[] = [
  ...FORCE_2B_RETAINED_TEST_PATHS,
  ...FORCE_2B_NEW_TEST_PATHS,
];

/** The kinds as they stood before this slice appended its two, last in registry order. */
export const withoutForce2bKinds = <T extends { readonly id: string }>(kinds: readonly T[]): T[] =>
  kinds.filter((kind) => !(FORCE_2B_KIND_IDS as readonly string[]).includes(kind.id));
