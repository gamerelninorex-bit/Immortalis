import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/**
 * FORCE-2a (issue #230): the exact paths this slice owns, over the main it was last merged with (the V2 landing's own merge, PR #233).
 * It was first built over FORCE-1a's merge; nothing of the landing is this slice's.
 */
export const FORCE_2A_BASE = "1f033f92426bf1d59810c6699331f8875e3b8a46";
/** FORCE-2a's own merge into `main` (PR #231), where its path list was last true of a tree. */
export const FORCE_2A_MERGE = "978612a20e1728474dce188aed7292eeda57d4b2";
export const FORCE_2A_KIND_IDS = ["military_force_events", "military_loss_register"] as const;
/** Appended last to the checkpoint-cache identity only; written out here, never read back from production. */
export const FORCE_2A_CHECKPOINT_SEGMENT = "+FORCE-2A-LOSS-COUNT-V1";
export const FORCE_2A_PREVIOUS_CATALOGUE =
  "bcafece8a6faaece7722ba7544cf2558fcbd299482343e7b00aa679c6abf8203";
export const FORCE_2A_CATALOGUE =
  "ec572d41bb0b229ee99d45b952131d9aba437790a21eea238cbb76645da9bb85";
export const FORCE_2A_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${FORCE_2A_CATALOGUE}.json`;
export const FORCE_2A_DOCUMENT_PATHS: readonly string[] = [
  "docs/initial-population-admission-foundation.md",
];
export const FORCE_2A_CHANGED_PRODUCTION_PATHS: readonly string[] = [
  "packages/contracts/src/index.ts",
  "packages/engine/src/economy/admission.ts",
  "packages/engine/src/index.ts",
  "packages/engine/src/initial-setup/sunset-guard.ts",
  "packages/engine/src/initial-setup/sunset-policy.ts",
  "packages/engine/src/military/adapter.ts",
  "packages/engine/src/military/admission.ts",
  "packages/engine/src/military/read.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/engine/src/owners/registry.ts",
  "packages/engine/src/pc-collection/admission.ts",
  "packages/engine/src/population/commitment.ts",
  "packages/operator/src/cli.ts",
  "packages/operator/src/initial-local-demand.ts",
  "packages/operator/src/military.ts",
  "packages/protocol/src/pc-transfer-advance.ts",
];
export const FORCE_2A_NEW_PRODUCTION_PATHS: readonly string[] = [
  "packages/contracts/src/military-loss.ts",
  "packages/engine/src/military/loss.ts",
];
export const FORCE_2A_PRODUCTION_PATHS: readonly string[] = [
  ...FORCE_2A_CHANGED_PRODUCTION_PATHS,
  ...FORCE_2A_NEW_PRODUCTION_PATHS,
];
export const FORCE_2A_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  ...FORCE_2A_CHANGED_PRODUCTION_PATHS,
];
export const FORCE_2A_NEW_SOURCE_PATHS: readonly string[] = [
  FORCE_2A_MANIFEST,
  ...FORCE_2A_NEW_PRODUCTION_PATHS,
];
export const FORCE_2A_SOURCE_PATHS: readonly string[] = [
  ...FORCE_2A_CHANGED_SOURCE_PATHS,
  ...FORCE_2A_NEW_SOURCE_PATHS,
];

export const FORCE_2A_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/actor-capability-conformance.test.ts",
  "tests/conformance/b1-s1-scope-conformance.test.ts",
  "tests/conformance/b1-s2s3-scope-conformance.test.ts",
  "tests/conformance/civic-p0-scope.test.ts",
  "tests/conformance/e-o1b-scope.test.ts",
  "tests/conformance/e-o2-scope.test.ts",
  "tests/conformance/economy-conformance.test.ts",
  "tests/conformance/entity-transition-conformance.test.ts",
  "tests/conformance/existing-actor-compilation-conformance.test.ts",
  "tests/conformance/force-1a-scope.test.ts",
  "tests/conformance/gm-wait-b0-conformance.test.ts",
  "tests/conformance/gm-wait-catalogue-s2-census.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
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
  "tests/conformance/player-view-mcp-conformance.test.ts",
  "tests/conformance/production-conformance.test.ts",
  "tests/conformance/protocol-pc-transfer-advance-conformance.test.ts",
  "tests/conformance/s1-b-scope.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/t-act2-a1-scope.test.ts",
  "tests/conformance/t-act2-a3-a2-scope.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/conformance/v2-landing-scope.test.ts",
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
  "tests/support/present-day-identities.ts",
  "tests/unit/owner-admission.test.ts",
];
export const FORCE_2A_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/force-2a-scope.test.ts",
  "tests/integration/formation-losses-command.test.ts",
  "tests/integration/formation-losses-gathering.test.ts",
  "tests/integration/formation-losses-journey.test.ts",
  "tests/integration/formation-losses.test.ts",
  "tests/support/force-2a-scoped-deltas.ts",
  "tests/support/military-loss.ts",
];
export const FORCE_2A_TEST_PATHS: readonly string[] = [
  ...FORCE_2A_RETAINED_TEST_PATHS,
  ...FORCE_2A_NEW_TEST_PATHS,
];

/** The kinds as they stood before this slice appended its two, last in registry order. */
export const withoutForce2aKinds = <T extends { readonly id: string }>(kinds: readonly T[]): T[] =>
  kinds.filter((kind) => !(FORCE_2A_KIND_IDS as readonly string[]).includes(kind.id));

/** A file this slice changed is read as it stood at the slice's base wherever an earlier slice's own pins still read it. */
export const beforeForce2aOver =
  (before: (path: string) => Buffer) =>
  (path: string): Buffer => {
    const bytes = before(path);
    return FORCE_2A_CHANGED_PRODUCTION_PATHS.includes(path) && bytes.equals(readFileSync(path))
      ? execFileSync("git", ["show", `${FORCE_2A_BASE}:${path}`], { maxBuffer: 16 * 1024 * 1024 })
      : bytes;
  };
