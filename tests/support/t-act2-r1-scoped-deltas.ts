import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/**
 * T-ACT2-R1 scoped source custody. Accepted main at dispatch is the base. Earlier guards keep their own subjects and anchors; each one
 * that enumerates the cumulative production or test scope appends this scope, and each one that reads a predecessor's bytes falls through
 * to the file as it was at this base for the paths this scope changed. The lists below are the exact tracked-and-untracked change set of
 * the construction, policed live (path, change kind, generated manifest and historical byte custody) by
 * tests/conformance/t-act2-r1-scope.test.ts against the exact base, never by an exception that a later edit could ride.
 */
export const T_ACT2_R1_BASE = "f09deeaa4c7a6ddf781320856012654067a64cc7";
export const T_ACT2_R1_CATALOGUE =
  "ca4aa01ce5103bb65f9d5637cb64d0a6247ed6f98112b4c170b941b765f81fde";
export const T_ACT2_R1_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${T_ACT2_R1_CATALOGUE}.json`;
/** The retained predecessor manifest, byte-for-byte unchanged and still archived. */
export const T_ACT2_R1_PREDECESSOR_CATALOGUE =
  "99585fc0ed80dac23f33efd9640c26583a1c45e654cd551c14b615355b6b9311";

/**
 * The checkpoint verifier segment of an R1 (custody-policy) package, stated here from the brief and NOT imported from the engine, so a test
 * that compares a package's recorded policy with it is judging the engine's effective verifier selection, not repeating it. The effective
 * identity of a custody-policy package is the admission's own checkpoint identity plus this segment; every other package keeps the
 * admission's identity unchanged.
 */
export const T_ACT2_R1_CHECKPOINT_SEGMENT = "+T-ACT2-R1-CUSTODY-CHECKPOINT-V1";
export const r1CheckpointId = (admissionCheckpointId: string): string =>
  `${admissionCheckpointId}${T_ACT2_R1_CHECKPOINT_SEGMENT}`;

/**
 * The two tools the construction edits, each an exact path and change-kind exception, not an exemption of `tools/`: the H-07 benchmark
 * harness, for its stale seed journal-entry expectation and its stale fixed-action read expectation (Sovereign-authorized through BLUE
 * Super's PR205 directives 7797965425 and 7799718373), and the H-07 comparator, for the archived-versus-current premises that no longer
 * hold (BLUE Super's PR205 ruling A, 7802477229). Every other tools path, the shell harness included, stays forbidden by the scope guard.
 */
export const T_ACT2_R1_TOOL_PATHS: readonly string[] = [
  "tools/h07-benchmark.ts",
  "tools/h07-compare.ts",
];

/**
 * The pre-existing production paths the construction edits, then the two authorized tools: every earlier slice guard that polices the
 * cumulative change set outside `packages/` already spreads this list, so the exact tool path is accounted for once, where they look.
 */
export const T_ACT2_R1_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/contracts/src/campaign-package.ts",
  "packages/engine/src/commit/campaign-core.ts",
  "packages/engine/src/commit/verified-seed.ts",
  "packages/engine/src/gm-wait-catalogue-current.ts",
  "packages/engine/src/index.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/engine/src/owners/extension.ts",
  "packages/engine/src/pc-collection/development.ts",
  "packages/engine/src/pc-movement/derive.ts",
  "packages/engine/src/persistence/checkpoint-package.ts",
  "packages/engine/src/persistence/file-package.ts",
  "packages/engine/src/production/admission.ts",
  "packages/engine/src/temporal/coordinator.ts",
  "packages/engine/src/temporal/if6b-stage.ts",
  "packages/operator/src/commands.ts",
  "packages/protocol/src/active-pc-target-advance.ts",
  ...T_ACT2_R1_TOOL_PATHS,
];

/** The production paths the construction adds, apart from the regenerated catalogue manifest. */
export const T_ACT2_R1_NEW_SOURCE_PATHS_PLAIN: readonly string[] = [
  "packages/engine/src/temporal/effect-custody.ts",
  "packages/engine/src/temporal/stationary-target-basis.ts",
];
export const T_ACT2_R1_NEW_SOURCE_PATHS: readonly string[] = [
  ...T_ACT2_R1_NEW_SOURCE_PATHS_PLAIN,
  T_ACT2_R1_MANIFEST,
];
export const T_ACT2_R1_SOURCE_PATHS: readonly string[] = [
  ...T_ACT2_R1_CHANGED_SOURCE_PATHS,
  ...T_ACT2_R1_NEW_SOURCE_PATHS,
];
export const T_ACT2_R1_APPS_PACKAGES_PATHS: readonly string[] = T_ACT2_R1_SOURCE_PATHS.filter(
  (path) => path.startsWith("apps/") || path.startsWith("packages/"),
);

/** The one document the construction edits (Recovery and Residuals): outside every scope root, so named here. */
export const T_ACT2_R1_DOCUMENT_PATHS: readonly string[] = [
  "docs/protocol-active-pc-target-advance-foundation.md",
];

/** Existing tests, test supports and fixtures the construction edits: each is a declared successor treatment of one historical comparison. */
export const T_ACT2_R1_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/a0-scope-conformance.test.ts",
  "tests/conformance/b1-s1-scope-conformance.test.ts",
  "tests/conformance/b1-s2s3-scope-conformance.test.ts",
  "tests/conformance/civic-p0-scope.test.ts",
  "tests/conformance/h07-source-boundaries.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/ms-setup-regression-pins.test.ts",
  "tests/conformance/p5-a-source.test.ts",
  "tests/conformance/p5-b1-source.test.ts",
  "tests/conformance/p5-s0-source.test.ts",
  "tests/conformance/p5-s1-source.test.ts",
  "tests/conformance/p5-s2-source.test.ts",
  "tests/conformance/p5-s3-source.test.ts",
  "tests/conformance/p5-s4-source.test.ts",
  "tests/conformance/p5-s5-source.test.ts",
  "tests/conformance/p5-s6-source.test.ts",
  "tests/conformance/protocol-pc-corridor-relocation-conformance.test.ts",
  "tests/conformance/protocol-pc-relocation-conformance.test.ts",
  "tests/conformance/protocol-pc-target-advance-conformance.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/temporal-conformance.test.ts",
  "tests/integration/b2-support.ts",
  "tests/integration/clock-origin-identity.test.ts",
  "tests/integration/f014b-checkpoint-identity.test.ts",
  "tests/integration/health-1a-1-g.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/pc-standing-ledger-policy.test.ts",
  "tests/integration/population-stage-authority.test.ts",
  "tests/integration/wait-4b2e-reopen-cost-discrimination.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/act-civic-p0-scoped-deltas.ts",
  "tests/support/present-day-identities.ts",
];
/** The tests and supports the construction adds. */
export const T_ACT2_R1_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/contract/t-act2-r1-package-schema.test.ts",
  "tests/integration/act2-temporal-late-enrolment.test.ts",
  "tests/integration/t-act2-r1-custody.test.ts",
  "tests/integration/t-act2-r1-history.test.ts",
  "tests/support/t-act2-r1-scoped-deltas.ts",
];
export const T_ACT2_R1_TEST_PATHS: readonly string[] = [
  ...T_ACT2_R1_RETAINED_TEST_PATHS,
  ...T_ACT2_R1_NEW_TEST_PATHS,
];

/**
 * A predecessor's bytes: the file as it was at the base when the construction changed it, otherwise the file as it stands. The one
 * document the construction amends is included, so a cumulative predecessor chain reads the accepted document, not the amended one;
 * the live document's own checks (the protocol conformance suites read it directly) are unchanged.
 */
export function beforeTActR1(path: string): Buffer {
  return T_ACT2_R1_CHANGED_SOURCE_PATHS.includes(path) ||
    T_ACT2_R1_DOCUMENT_PATHS.includes(path) ||
    T_ACT2_R1_RETAINED_TEST_PATHS.includes(path)
    ? execFileSync("git", ["show", `${T_ACT2_R1_BASE}:${path}`], { maxBuffer: 16 * 1024 * 1024 })
    : readFileSync(path);
}
