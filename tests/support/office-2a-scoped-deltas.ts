import { AUDIT_FIX_1_CATALOGUE } from "./audit-fix-1-scoped-deltas.ts";
import { HOST_1A_MERGE } from "./host-1a-scoped-deltas.ts";

/**
 * OFFICE-2a (issue #245: founding offices during play): the exact paths this package owns, over the main it stands on (HOST-1a's
 * merge, PR #257). tests/conformance/office-2a-scope.test.ts checks the scope at the OFFICE-2a merge.
 */
export const OFFICE_2A_BASE = HOST_1A_MERGE;
export const OFFICE_2A_MERGE = "341ae74bbedc058dd27cce26b6ade30a2b0015df";
export const OFFICE_2A_PREVIOUS_CATALOGUE = AUDIT_FIX_1_CATALOGUE;
export const OFFICE_2A_CATALOGUE =
  "77f7f07f9920db50439f98e65ca8a305346f77f27a93c384a3d9a20f71a3db23";
export const OFFICE_2A_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${OFFICE_2A_CATALOGUE}.json`;
export const OFFICE_2A_KIND_IDS = ["gip_office_founding"] as const;
export const OFFICE_2A_CHECKPOINT_SEGMENT = "+OFFICE-2A-FOUNDING-V1";
export const OFFICE_2A_DOCUMENT_PATHS: readonly string[] = ["docs/office-holder-change.md"];
/** it adds no production file */
export const OFFICE_2A_PRODUCTION_PATHS: readonly string[] = [
  "packages/contracts/src/gip-office-change.ts",
  "packages/engine/src/gip/adapter.ts",
  "packages/engine/src/gip/admission.ts",
  "packages/engine/src/gip/integrity.ts",
  "packages/engine/src/gip/office-change.ts",
  "packages/engine/src/initial-setup/sunset-guard.ts",
  "packages/engine/src/initial-setup/sunset-policy.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/engine/src/owners/registry.ts",
  "packages/operator/src/cli.ts",
  "packages/operator/src/office.ts",
];
export const OFFICE_2A_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  ...OFFICE_2A_PRODUCTION_PATHS,
];
export const OFFICE_2A_NEW_SOURCE_PATHS: readonly string[] = [OFFICE_2A_MANIFEST];
export const OFFICE_2A_SOURCE_PATHS: readonly string[] = [
  ...OFFICE_2A_CHANGED_SOURCE_PATHS,
  ...OFFICE_2A_NEW_SOURCE_PATHS,
];

export const OFFICE_2A_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/e-o1b-scope.test.ts",
  "tests/conformance/e-o2-scope.test.ts",
  "tests/conformance/force-2a-scope.test.ts",
  "tests/conformance/force-2b-scope.test.ts",
  "tests/conformance/force-2c-scope.test.ts",
  "tests/conformance/gip-conformance.test.ts",
  "tests/conformance/gip-office-conformance.test.ts",
  "tests/conformance/gip-scope-binding-conformance.test.ts",
  "tests/conformance/gm-wait-catalogue-s2-census.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/host-1a-scope.test.ts",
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
  "tests/integration/health-1a-1-g.test.ts",
  "tests/integration/office-change-refusals.test.ts",
  "tests/integration/office-change.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/t-act2-a3-a2-wv-history.test.ts",
  "tests/integration/t-act2-a3-a2-ww-workshop.test.ts",
  "tests/integration/v2-landing.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/expected-surface.ts",
  "tests/support/host-1a-scoped-deltas.ts",
  "tests/support/present-day-identities.ts",
];
export const OFFICE_2A_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/office-2a-scope.test.ts",
  "tests/integration/office-found-chat.test.ts",
  "tests/integration/office-found-freight.test.ts",
  "tests/integration/office-found-history.test.ts",
  "tests/integration/office-found-interruption.test.ts",
  "tests/integration/office-found-refusals.test.ts",
  "tests/integration/office-found.test.ts",
  "tests/support/office-2a-scoped-deltas.ts",
  "tests/support/office-found.ts",
];
export const OFFICE_2A_TEST_PATHS: readonly string[] = [
  ...OFFICE_2A_RETAINED_TEST_PATHS,
  ...OFFICE_2A_NEW_TEST_PATHS,
];

/**
 * What founding needs (brief section 7) that earlier slices bar in every GIP module: the new office is written from the act's own
 * words, and a body reference travels with the office that names it. A guard drops exactly the expression it names, from the change
 * module only; office-2a-scope.test.ts holds each to its use.
 */
export const OFFICE_2A_ALLOWED = {
  /** a body reference is carried with an office or an act, never resolved */
  bodyRef:
    /\bdecision_body_ref: (office|act)\.decision_body_ref\b|\bact\.decision_body_ref !== undefined/g,
  /** the founded office takes these from the act as they are */
  foundedFields: /\b(competence_scope|powers|duties): act\.\1\b/g,
} as const;
export const withoutOffice2aAllowance = (
  file: string,
  text: string,
  ...allowances: (keyof typeof OFFICE_2A_ALLOWED)[]
): string =>
  file.endsWith("/gip/office-change.ts")
    ? allowances.reduce((rest, name) => rest.replace(OFFICE_2A_ALLOWED[name], ""), text)
    : text;

/** The kinds as they stood before this package added its one. */
export const withoutOffice2aKinds = <T extends { readonly id: string }>(kinds: readonly T[]): T[] =>
  kinds.filter((kind) => !(OFFICE_2A_KIND_IDS as readonly string[]).includes(kind.id));
