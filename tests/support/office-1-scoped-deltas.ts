import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { FORCE_2B_CATALOGUE } from "./force-2b-scoped-deltas.ts";

/** OFFICE-1 (issue #238): the exact paths this package owns, over the main it stands on (FORCE-2b's merge, PR #240). */
export const OFFICE_1_BASE = "df724627824008adb7065b17f86ceb528e5ce235";
/** OFFICE-1's merge into `main` (PR #244). Its guard compares these two commits: a later slice edits the live tree. */
export const OFFICE_1_MERGE = "53871a0cda2bcf0ac6c134f49a9fb842b40d45ad";
export const OFFICE_1_PREVIOUS_CATALOGUE = FORCE_2B_CATALOGUE;
export const OFFICE_1_CATALOGUE =
  "9993418d535e0569c55e5aabba7fffd09a7eed5f7d11537a437e513beb1ff246";
export const OFFICE_1_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${OFFICE_1_CATALOGUE}.json`;
export const OFFICE_1_KIND_IDS = ["gip_office_holder_change"] as const;
export const OFFICE_1_CHECKPOINT_SEGMENT = "+OFFICE-1-HOLDER-CHANGE-V1";
export const OFFICE_1_DOCUMENT_PATHS: readonly string[] = ["docs/office-holder-change.md"];
export const OFFICE_1_CHANGED_PRODUCTION_PATHS: readonly string[] = [
  "packages/contracts/src/gip.ts",
  "packages/contracts/src/index.ts",
  "packages/engine/src/gip/adapter.ts",
  "packages/engine/src/gip/admission.ts",
  "packages/engine/src/gip/integrity.ts",
  "packages/engine/src/index.ts",
  "packages/engine/src/initial-setup/civic-verify.ts",
  "packages/engine/src/initial-setup/sunset-guard.ts",
  "packages/engine/src/initial-setup/sunset-policy.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/engine/src/owners/registry.ts",
  "packages/operator/src/cli.ts",
  "packages/operator/src/confirmation.ts",
  "packages/operator/src/index.ts",
];
export const OFFICE_1_NEW_PRODUCTION_PATHS: readonly string[] = [
  "packages/contracts/src/gip-office-change.ts",
  "packages/engine/src/gip/office-change.ts",
  "packages/operator/src/office.ts",
];
export const OFFICE_1_PRODUCTION_PATHS: readonly string[] = [
  ...OFFICE_1_CHANGED_PRODUCTION_PATHS,
  ...OFFICE_1_NEW_PRODUCTION_PATHS,
];
export const OFFICE_1_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  ...OFFICE_1_CHANGED_PRODUCTION_PATHS,
];
export const OFFICE_1_NEW_SOURCE_PATHS: readonly string[] = [
  OFFICE_1_MANIFEST,
  ...OFFICE_1_NEW_PRODUCTION_PATHS,
];
export const OFFICE_1_SOURCE_PATHS: readonly string[] = [
  ...OFFICE_1_CHANGED_SOURCE_PATHS,
  ...OFFICE_1_NEW_SOURCE_PATHS,
];

/** Earlier test files this package edits, each for a reason the pull request states. */
export const OFFICE_1_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/actor-capability-conformance.test.ts",
  "tests/conformance/b1-s1-scope-conformance.test.ts",
  "tests/conformance/b1-s2s3-scope-conformance.test.ts",
  "tests/conformance/e-o1b-scope.test.ts",
  "tests/conformance/e-o2-scope.test.ts",
  "tests/conformance/force-2a-scope.test.ts",
  "tests/conformance/force-2b-scope.test.ts",
  "tests/conformance/freight-profile-conformance.test.ts",
  "tests/conformance/gip-conformance.test.ts",
  "tests/conformance/gip-constitutive-source-conformance.test.ts",
  "tests/conformance/gip-instrument-conformance.test.ts",
  "tests/conformance/gip-instrument-predecessor-conformance.test.ts",
  "tests/conformance/gip-office-conformance.test.ts",
  "tests/conformance/gip-scope-binding-conformance.test.ts",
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
  "tests/integration/gip-instrument.test.ts",
  "tests/integration/gip-office-enforcement.test.ts",
  "tests/integration/gip-scope-binding.test.ts",
  "tests/integration/health-1a-1-g.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/t-act2-a3-a2-wv-history.test.ts",
  "tests/integration/t-act2-a3-a2-ww-workshop.test.ts",
  "tests/integration/v2-landing.test.ts",
  "tests/security/operator-null-pc-security.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/expected-surface.ts",
  "tests/support/force-2b-scoped-deltas.ts",
  "tests/support/present-day-identities.ts",
];
export const OFFICE_1_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/office-1-scope.test.ts",
  "tests/integration/office-change-civic.test.ts",
  "tests/integration/office-change-freight.test.ts",
  "tests/integration/office-change-history.test.ts",
  "tests/integration/office-change-interruption.test.ts",
  "tests/integration/office-change-refusals.test.ts",
  "tests/integration/office-change.test.ts",
  "tests/support/office-1-scoped-deltas.ts",
  "tests/support/office-change.ts",
];
export const OFFICE_1_TEST_PATHS: readonly string[] = [
  ...OFFICE_1_RETAINED_TEST_PATHS,
  ...OFFICE_1_NEW_TEST_PATHS,
];

/** The kinds as they stood before this package added its one. */
export const withoutOffice1Kinds = <T extends { readonly id: string }>(kinds: readonly T[]): T[] =>
  kinds.filter((kind) => !(OFFICE_1_KIND_IDS as readonly string[]).includes(kind.id));

/** A file OFFICE-1 changed is read as it stood at its base wherever an earlier slice's own pins still read it. */
export const beforeOffice1Over =
  (before: (path: string) => Buffer) =>
  (path: string): Buffer => {
    const bytes = before(path);
    return OFFICE_1_CHANGED_PRODUCTION_PATHS.includes(path) && bytes.equals(readFileSync(path))
      ? execFileSync("git", ["show", `${OFFICE_1_BASE}:${path}`], { maxBuffer: 16 * 1024 * 1024 })
      : bytes;
  };

/**
 * What the one change module needs (brief T4) that earlier slices bar in every GIP module. A guard drops exactly the expression it
 * names, from that one file only; office-1-scope.test.ts holds each to its one use.
 */
export const OFFICE_1_ALLOWED = {
  /** it reads the holder, to move it and to compare it */
  holder: /\.holder_ref\b/g,
  /** it asks who the player character is, only to refuse */
  playerCharacter: /\b(PLAYER_CHARACTER_BINDING_KEY|pcExistenceContractKey)\b/g,
  /** it reads an adopted Workshop Charter, only to refuse the office or post it names */
  charter: /\bcharter\b/g,
  /** exact equality against two fixed lists, never text within a label */
  exactMembership: /\.includes\((value\.institution_id|office\.key)\)/g,
} as const;
export const withoutOffice1Allowance = (
  file: string,
  text: string,
  allowance: keyof typeof OFFICE_1_ALLOWED,
): string =>
  file.endsWith("/gip/office-change.ts") ? text.replace(OFFICE_1_ALLOWED[allowance], "") : text;
