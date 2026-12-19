import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { beforeTActA1 } from "./t-act2-a1-scoped-deltas.ts";

/**
 * T-ACT2 A3→A2 V1 scoped source custody. Accepted main at dispatch is the base. Earlier guards keep their own subjects and anchors; each
 * one that enumerates the cumulative production or test scope appends this scope, and each one that reads a predecessor's bytes falls
 * through to the file as it was at this base for the paths this scope changed. The lists below are the exact tracked-and-untracked change
 * set of the construction, policed live (path and change kind) by tests/conformance/t-act2-a3-a2-scope.test.ts against the exact base,
 * never by an exception that a later edit could ride.
 */
export const T_ACT2_A3_A2_BASE = "b4d21ff6ce12f9f221594df2312aa1c8b59fec6d";

/**
 * The checkpoint verifier segment of the construction's one combined V1 history verifier, stated here from the brief and NOT imported from
 * the engine, so a test that compares a composed identity with it is judging the engine's recipe, not repeating it. It is appended to the
 * checkpoint identity only (after the P5 S2 occupancy segment); `historyVerificationId` is byte-identical to the predecessor's.
 */
export const T_ACT2_A3_A2_CHECKPOINT_SEGMENT = "+T-ACT2-A3-D1-A2-B1-HISTORY-V1";

/** The generated GM-wait catalogue this construction rotated to (one combined successor of the S1-W catalogue; every earlier manifest byte-identical). */
export const T_ACT2_A3_A2_PREDECESSOR_CATALOGUE =
  "02d2c6ecf01de533a352e911406d8321f0b64d9c8d227f94989d7c6b5b2e9770";
export const T_ACT2_A3_A2_CATALOGUE =
  "2a58c594f7bc6ce3047b3d3ecbc381248a1240383259983681498b7528ada7eb";
export const T_ACT2_A3_A2_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${T_ACT2_A3_A2_CATALOGUE}.json`;
/** The pre-existing production paths the construction edits. */
export const T_ACT2_A3_A2_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/contracts/src/index.ts",
  "packages/contracts/src/logistics.ts",
  "packages/contracts/src/pc-movement.ts",
  "packages/engine/src/epistemic/admission.ts",
  "packages/engine/src/gm-wait-catalogue-current.ts",
  "packages/engine/src/index.ts",
  "packages/engine/src/initial-setup/sunset-policy.ts",
  "packages/engine/src/logistics/adapter.ts",
  "packages/engine/src/logistics/admission.ts",
  "packages/engine/src/logistics/derive.ts",
  "packages/engine/src/logistics/integrity.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/engine/src/owners/registry.ts",
  "packages/engine/src/pc-movement/derive.ts",
  "packages/engine/src/pc-movement/integrity.ts",
  "packages/engine/src/referee/adapter.ts",
  "packages/engine/src/referee/admission.ts",
  "packages/engine/src/world/canonical-campaign.ts",
  "packages/engine/src/world/integrity.ts",
  "packages/engine/src/world/scene-custody.ts",
  "packages/protocol/src/active-pc-target-advance.ts",
  "packages/protocol/src/current-observation-glance.ts",
  "packages/protocol/src/pc-corridor-relocation.ts",
];

/** The production paths the construction adds (no generated catalogue manifest: the catalogue rotation is held for the shared reserved set). */
export const T_ACT2_A3_A2_NEW_SOURCE_PATHS: readonly string[] = [
  "packages/contracts/src/world-corridor-interval.ts",
  "packages/engine/gm-wait-catalogue/manifests/2a58c594f7bc6ce3047b3d3ecbc381248a1240383259983681498b7528ada7eb.json",
  "packages/engine/src/pc-movement/current-observation.ts",
  "packages/engine/src/world/corridor-interval.ts",
];

/** Paths outside every scope root the construction edits or adds (none expected). */
export const T_ACT2_A3_A2_DOCUMENT_PATHS: readonly string[] = [];

/** Existing tests, test supports and evidence the construction edits: each is a declared successor treatment of one historical comparison. */
export const T_ACT2_A3_A2_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/a0-scope-conformance.test.ts",
  "tests/conformance/b2-scope-conformance.test.ts",
  "tests/conformance/b3-workshop-source.test.ts",
  "tests/conformance/corridor-conformance.test.ts",
  "tests/conformance/entity-transition-conformance.test.ts",
  "tests/conformance/existing-actor-compilation-conformance.test.ts",
  "tests/conformance/existing-actor-coupling-conformance.test.ts",
  "tests/conformance/existing-actor-handover-conformance.test.ts",
  "tests/conformance/freight-profile-conformance.test.ts",
  "tests/conformance/gm-wait-catalogue-s2-census.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/initial-completion-sunset.test.ts",
  "tests/conformance/ms-setup-source.test.ts",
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
  "tests/conformance/protocol-current-observation-glance-conformance.test.ts",
  "tests/conformance/protocol-original-pc-target-advance-conformance.test.ts",
  "tests/conformance/protocol-pc-corridor-relocation-conformance.test.ts",
  "tests/conformance/protocol-pc-relocation-conformance.test.ts",
  "tests/conformance/protocol-pc-target-advance-conformance.test.ts",
  "tests/conformance/s1-w-scope.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/source-observation-conformance.test.ts",
  "tests/conformance/t-act2-a1-scope.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/contract/world-corridor-schemas.test.ts",
  "tests/integration/b2-production-denial.test.ts",
  "tests/integration/collection-observation-glance.test.ts",
  "tests/integration/collection-observation-withheld.test.ts",
  "tests/integration/f014b-checkpoint-identity.test.ts",
  "tests/integration/f014b-combined-history.test.ts",
  "tests/integration/health-1a-1-g.test.ts",
  "tests/integration/original-pc-locus-foundation.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/protocol-original-pc-target-advance.test.ts",
  "tests/security/protocol-current-observation-glance-control-flow.test.ts",
  "tests/security/source-observation-glance-control-flow.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/expected-surface.ts",
  "tests/support/present-day-identities.ts",
  "tests/unit/protocol-current-observation-glance.test.ts",
];

/** The tests and supports the construction adds. */
export const T_ACT2_A3_A2_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/t-act2-a3-a2-scope.test.ts",
  "tests/integration/t-act2-a3-a2-wa-journey.test.ts",
  "tests/integration/t-act2-a3-a2-wb-logistics.test.ts",
  "tests/integration/t-act2-a3-a2-wc-glance.test.ts",
  "tests/integration/t-act2-a3-a2-wm-pair.test.ts",
  "tests/integration/t-act2-a3-a2-wt-observation.test.ts",
  "tests/integration/t-act2-a3-a2-wv-history.test.ts",
  "tests/integration/t-act2-a3-a2-ww-workshop.test.ts",
  "tests/support/t-act2-a3-a2-fixture.ts",
  "tests/support/t-act2-a3-a2-scoped-deltas.ts",
];

export const T_ACT2_A3_A2_SOURCE_PATHS: readonly string[] = [
  ...T_ACT2_A3_A2_CHANGED_SOURCE_PATHS,
  ...T_ACT2_A3_A2_NEW_SOURCE_PATHS,
];
export const T_ACT2_A3_A2_APPS_PACKAGES_PATHS: readonly string[] = T_ACT2_A3_A2_SOURCE_PATHS.filter(
  (path) => path.startsWith("apps/") || path.startsWith("packages/"),
);
export const T_ACT2_A3_A2_TEST_PATHS: readonly string[] = [
  ...T_ACT2_A3_A2_RETAINED_TEST_PATHS,
  ...T_ACT2_A3_A2_NEW_TEST_PATHS,
];

const atBase = (path: string): Buffer =>
  execFileSync("git", ["show", `${T_ACT2_A3_A2_BASE}:${path}`], { maxBuffer: 16 * 1024 * 1024 });

/**
 * Wraps any earlier slice's predecessor-bytes reader so that the paths this construction changed read as accepted main had them, unless
 * that earlier reader already answers with an older base's bytes (a path an earlier slice changed too: its own predecessor read stands),
 * and every other path is answered by that reader unchanged. An older guard that proves "consumed, never edited" against its own
 * historical pin keeps proving exactly that: the construction's edit is accounted for by this scope's guard, not by loosening the older one.
 */
export const beforeTActA3A2Over =
  (before: (path: string) => Buffer) =>
  (path: string): Buffer => {
    const earlier = before(path);
    return (T_ACT2_A3_A2_CHANGED_SOURCE_PATHS.includes(path) ||
      T_ACT2_A3_A2_RETAINED_TEST_PATHS.includes(path)) &&
      earlier.equals(readFileSync(path))
      ? atBase(path)
      : earlier;
  };

/** A predecessor's bytes through the T-ACT2-A1 chain, with this construction's changed paths read as accepted main had them. */
export const beforeTActA3A2 = beforeTActA3A2Over(beforeTActA1);
