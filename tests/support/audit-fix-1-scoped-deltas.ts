import { ARRIVE_CHAT_1_CATALOGUE } from "./arrive-chat-1-scoped-deltas.ts";

/**
 * AUDIT-FIX-1 (issue #255: waiting, setting off and finishing a journey recover correctly from chat): the exact paths this package owns,
 * over the main it stands on (ARRIVE-CHAT-1's merge, PR #258). tests/conformance/audit-fix-1-scope.test.ts holds the live tree to them.
 */
export const AUDIT_FIX_1_BASE = "7aff36eb3746ad98b76c852db5fc940b2909fb42";
/** AUDIT-FIX-1's merge into `main` (PR #260). Its guard compares these two commits: a later slice edits the live tree. */
export const AUDIT_FIX_1_MERGE = "bff89be96a408b33cfeebb6bbf98cede1742e961";
export const AUDIT_FIX_1_PREVIOUS_CATALOGUE = ARRIVE_CHAT_1_CATALOGUE;
export const AUDIT_FIX_1_CATALOGUE =
  "a57cd8d6ff037e11c8019de44e19764f42514d684912591cc81f71e86211ef89";
export const AUDIT_FIX_1_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${AUDIT_FIX_1_CATALOGUE}.json`;
export const AUDIT_FIX_1_DOCUMENT_PATHS: readonly string[] = ["docs/chat-adapter.md"];
/** it adds no production file */
export const AUDIT_FIX_1_PRODUCTION_PATHS: readonly string[] = [
  "apps/phone/src/collection-recovery.ts",
  "apps/phone/src/server.ts",
  "packages/operator/src/cli.ts",
  "packages/operator/src/commands.ts",
  "packages/operator/src/known-place-travel.ts",
  "packages/operator/src/ledger.ts",
];
export const AUDIT_FIX_1_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  ...AUDIT_FIX_1_PRODUCTION_PATHS,
];
export const AUDIT_FIX_1_NEW_SOURCE_PATHS: readonly string[] = [AUDIT_FIX_1_MANIFEST];
export const AUDIT_FIX_1_SOURCE_PATHS: readonly string[] = [
  ...AUDIT_FIX_1_CHANGED_SOURCE_PATHS,
  ...AUDIT_FIX_1_NEW_SOURCE_PATHS,
];

/** The one file older suites pinned by bytes: what A5-T left (tests/support/a5t-scoped-deltas.ts), and what this package leaves. */
export const AUDIT_FIX_1_SHARED_DELTAS: Readonly<Record<string, { base: string; head: string }>> = {
  "packages/operator/src/ledger.ts": {
    base: "c08bc565c89dd17311a951b0a37ba4fdbad320cc4e1fd36938db72329f9abdc0",
    head: "0c6dc0d339ac178b5d7364330dbbbff63434ba661d8c2ae5709bb669feb73cb2",
  },
};

export const AUDIT_FIX_1_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/a5t-scope.test.ts",
  "tests/conformance/arrive-chat-1-scope.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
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
  "tests/integration/a5t-known-place-travel.test.ts",
  "tests/integration/chat-wait.test.ts",
  "tests/integration/finish-journey.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/arrive-chat-1-scoped-deltas.ts",
  "tests/support/present-day-identities.ts",
];
export const AUDIT_FIX_1_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/audit-fix-1-scope.test.ts",
  "tests/integration/recovery-repair.test.ts",
  "tests/support/audit-fix-1-scoped-deltas.ts",
];
export const AUDIT_FIX_1_TEST_PATHS: readonly string[] = [
  ...AUDIT_FIX_1_RETAINED_TEST_PATHS,
  ...AUDIT_FIX_1_NEW_TEST_PATHS,
];
