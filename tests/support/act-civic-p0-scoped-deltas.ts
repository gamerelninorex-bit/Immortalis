import { execFileSync } from "node:child_process";
import { beforeTActR1 } from "./t-act2-r1-scoped-deltas.ts";

/**
 * ACT-1B / CIVIC-1A P0 scoped source custody. Accepted main at dispatch is the base. Earlier guards keep their own subjects and anchors; each
 * one that enumerates the cumulative production or test scope appends this scope, and each one that reads a predecessor's bytes falls
 * through to the file as it was at this base. The lists below are the exact tracked-and-untracked change set of the P0 construction.
 */
export const CIVIC_P0_BASE = "658feb948e5afb120433d4908bbf6d3867855a71";
export const CIVIC_P0_CATALOGUE =
  "99585fc0ed80dac23f33efd9640c26583a1c45e654cd551c14b615355b6b9311";
export const CIVIC_P0_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${CIVIC_P0_CATALOGUE}.json`;

/** The pre-existing production paths P0 edits. */
export const CIVIC_P0_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/contracts/src/index.ts",
  "packages/contracts/src/spec-identity.ts",
  "packages/engine/src/actor/admission.ts",
  "packages/engine/src/actor/integrity.ts",
  "packages/engine/src/commit/campaign-core.ts",
  "packages/engine/src/gip/admission.ts",
  "packages/engine/src/gip/integrity.ts",
  "packages/engine/src/gm-wait-catalogue-current.ts",
  "packages/engine/src/index.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/engine/src/owners/extension.ts",
  "packages/engine/src/owners/registry.ts",
  "packages/engine/src/pc-collection/rules.ts",
  "packages/engine/src/persistence/checkpoint-package.ts",
  "packages/engine/src/persistence/file-package.ts",
  "packages/engine/src/persistence/store.ts",
  "packages/testkit/src/index.ts",
  "spec/f027/spec-lock.json",
  "tools/check-spec.ts",
];

/** The production paths P0 adds, apart from the regenerated catalogue manifest. */
export const CIVIC_P0_NEW_SOURCE_PATHS_PLAIN: readonly string[] = [
  "packages/contracts/src/civic-p0.ts",
  "packages/engine/src/initial-setup/civic-rules.ts",
  "packages/engine/src/initial-setup/civic-source.ts",
  "packages/engine/src/initial-setup/civic-stage.ts",
  "packages/engine/src/initial-setup/civic-verify.ts",
  "packages/testkit/src/civic-source.ts",
  "spec/f027/act-1a1-set-1-r1-spec-lock.json.freeze",
  "tools/check-civic-p0-lock.ts",
];
export const CIVIC_P0_NEW_SOURCE_PATHS: readonly string[] = [
  ...CIVIC_P0_NEW_SOURCE_PATHS_PLAIN,
  CIVIC_P0_MANIFEST,
];

export const CIVIC_P0_SOURCE_PATHS: readonly string[] = [
  ...CIVIC_P0_CHANGED_SOURCE_PATHS,
  ...CIVIC_P0_NEW_SOURCE_PATHS,
];
export const CIVIC_P0_APPS_PACKAGES_PATHS = CIVIC_P0_SOURCE_PATHS.filter(
  (path) => path.startsWith("apps/") || path.startsWith("packages/"),
);

/** Existing tests, test supports and fixtures P0 edits: each is a mechanical redirect, a new exact pin or a declared acknowledgement. */
export const CIVIC_P0_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/actor-presence-conformance.test.ts",
  "tests/conformance/auditory-premises-conformance.test.ts",
  "tests/conformance/clock-origin-custody-conformance.test.ts",
  "tests/conformance/current-look-lowering-conformance.test.ts",
  "tests/conformance/gip-scope-binding-conformance.test.ts",
  "tests/conformance/gm-wait-catalogue-s2-census.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/initial-locality-c1c2-registration.test.ts",
  "tests/conformance/p5-a-source.test.ts",
  "tests/conformance/p5-b1-source.test.ts",
  "tests/conformance/p5-s0-source.test.ts",
  "tests/conformance/p5-s1-source.test.ts",
  "tests/conformance/p5-s2-source.test.ts",
  "tests/conformance/p5-s3-source.test.ts",
  "tests/conformance/p5-s4-source.test.ts",
  "tests/conformance/p5-s5-source.test.ts",
  "tests/conformance/p5-s6-source.test.ts",
  "tests/conformance/r1-presence-only-conformance.test.ts",
  "tests/conformance/set-1-relay-lock.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/integration/health-1a-1-g.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/pc-collection-bootstrap-loop.test.ts",
  "tests/integration/population-stage-authority.test.ts",
  "tests/security/operator-security.test.ts",
  "tests/security/p5-s1-static-boundary.test.ts",
  "tests/security/p5-s2-static-boundary.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/expected-surface.ts",
  "tests/support/p5-a-scoped-deltas.ts",
  "tests/support/p5-b1-scoped-deltas.ts",
  "tests/support/present-day-identities.ts",
  "tests/support/set-1-relay-scoped-deltas.ts",
  "tests/support/set-1-strict-s1-scoped-deltas.ts",
];
export const CIVIC_P0_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/civic-p0-lock.test.ts",
  "tests/conformance/civic-p0-scope.test.ts",
  "tests/integration/civic-p0-negatives.test.ts",
  "tests/integration/civic-p0.test.ts",
  "tests/support/act-civic-p0-scoped-deltas.ts",
  "tests/support/civic-opening.ts",
  "tests/unit/civic-spans.test.ts",
];
export const CIVIC_P0_TEST_PATHS: readonly string[] = [
  ...CIVIC_P0_RETAINED_TEST_PATHS,
  ...CIVIC_P0_NEW_TEST_PATHS,
];

/** The two sealed civic kinds P0 registers last. Like the earlier dormant kinds they have NO sunset-policy row: `sunsetPolicyOf` is undefined and the guard withholds them. */
export const CIVIC_P0_KIND_IDS: readonly string[] = [
  "named_actor_civic_initial_profile_v1",
  "gip_civic_initial_competence_v1",
];
export const withoutCivicP0Kinds = <T extends { readonly id: string }>(kinds: readonly T[]): T[] =>
  kinds.filter((kind) => !CIVIC_P0_KIND_IDS.includes(kind.id));

/**
 * A predecessor's bytes: the file as it was at the P0 base when P0 changed it, otherwise the file as it was before T-ACT2-R1 when R1
 * changed it (the exact main R1 was dispatched from), otherwise the file as it stands.
 */
export function beforeCivicP0(path: string): Buffer {
  return CIVIC_P0_CHANGED_SOURCE_PATHS.includes(path)
    ? execFileSync("git", ["show", `${CIVIC_P0_BASE}:${path}`], { maxBuffer: 16 * 1024 * 1024 })
    : beforeTActR1(path);
}

export const civicP0PredecessorSpecDigest = (): string => {
  const identity = beforeCivicP0("packages/contracts/src/spec-identity.ts").toString("utf8");
  const match = /"spec_lock_sha256": "([0-9a-f]{64})"/.exec(identity);
  if (!match?.[1]) throw new Error("predecessor spec identity missing");
  return match[1];
};
