import { FORCE_2C_CATALOGUE } from "./force-2c-scoped-deltas.ts";

/**
 * A5-T (issue #241, brief revision 4: one chat request sets the character off to a place they know): the exact paths this package
 * owns, over the main it stands on (FORCE-2c's merge, PR #246). tests/conformance/a5t-scope.test.ts holds the live tree to them.
 */
export const A5T_BASE = "dac0606055652bd5352224f5225fccac8719bf7e";
export const A5T_PREVIOUS_CATALOGUE = FORCE_2C_CATALOGUE;
export const A5T_CATALOGUE = "6c0620e31c2b1cfbcc343e3299546df20f1932768bae84610c0aaaa1fd033cbb";
export const A5T_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${A5T_CATALOGUE}.json`;
export const A5T_DOCUMENT_PATHS: readonly string[] = ["docs/chat-adapter.md"];
export const A5T_CHANGED_PRODUCTION_PATHS: readonly string[] = [
  "apps/phone/src/character-evidence.ts",
  "apps/phone/src/chat-tools.ts",
  "apps/phone/src/commands.ts",
  "apps/phone/src/play-context.ts",
  "apps/phone/src/play-evidence.ts",
  "apps/phone/src/recovery.ts",
  "apps/phone/src/referee-startup.ts",
  "apps/phone/src/server.ts",
  "packages/operator/src/cli.ts",
  "packages/operator/src/commands.ts",
  "packages/operator/src/confirmation.ts",
  "packages/operator/src/ledger.ts",
  "packages/operator/src/ordinary-action.ts",
  "packages/operator/src/referee-exchange.ts",
  "packages/operator/src/referee-mcp.ts",
];
export const A5T_NEW_PRODUCTION_PATHS: readonly string[] = [
  "packages/operator/src/known-place-travel.ts",
];
export const A5T_PRODUCTION_PATHS: readonly string[] = [
  ...A5T_CHANGED_PRODUCTION_PATHS,
  ...A5T_NEW_PRODUCTION_PATHS,
];
export const A5T_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  ...A5T_CHANGED_PRODUCTION_PATHS,
];
export const A5T_NEW_SOURCE_PATHS: readonly string[] = [A5T_MANIFEST, ...A5T_NEW_PRODUCTION_PATHS];
export const A5T_SOURCE_PATHS: readonly string[] = [
  ...A5T_CHANGED_SOURCE_PATHS,
  ...A5T_NEW_SOURCE_PATHS,
];

/** The one file eight older suites pinned by bytes: what they held, and what this package leaves. */
export const A5T_SHARED_DELTAS: Readonly<Record<string, { base: string; head: string }>> = {
  "packages/operator/src/ledger.ts": {
    base: "695aed303988e1ef543809895a06ffa70896d9a77fef04d041086bfbf892e1a8",
    head: "c08bc565c89dd17311a951b0a37ba4fdbad320cc4e1fd36938db72329f9abdc0",
  },
};

export const A5T_RETAINED_TEST_PATHS: readonly string[] = [
  // not A5-T's work: two chance-prone tests fixed on top of its merge, listed here because this live guard compares the working tree
  "tests/integration/civic-p0.test.ts",
  "tests/integration/source-observation-foundation.test.ts",
  "tests/conformance/advance-request-conformance.test.ts",
  "tests/conformance/b1-s1-scope-conformance.test.ts",
  "tests/conformance/b1-s2s3-scope-conformance.test.ts",
  "tests/conformance/b3-workshop-source.test.ts",
  "tests/conformance/force-2c-scope.test.ts",
  "tests/conformance/gm-wait-b0-conformance.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/initial-local-demand-conformance.test.ts",
  "tests/conformance/initial-population-conformance.test.ts",
  "tests/conformance/initial-timed-governance-conformance.test.ts",
  "tests/conformance/observe-request-conformance.test.ts",
  "tests/conformance/operator-conformance.test.ts",
  "tests/conformance/original-locality-conformance.test.ts",
  "tests/conformance/original-pc-conformance.test.ts",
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
  "tests/conformance/player-view-mcp-conformance.test.ts",
  "tests/conformance/production-reserve-conformance.test.ts",
  "tests/conformance/protocol-pc-corridor-relocation-conformance.test.ts",
  "tests/conformance/s1-b-scope.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/t-act2-a1-scope.test.ts",
  "tests/conformance/t-act2-a3-a2-scope.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/integration/p1-setup-chain.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/phone-bridge.test.ts",
  "tests/integration/play-context-chat.test.ts",
  "tests/security/operator-security.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/force-2c-scoped-deltas.ts",
  "tests/support/p1-scoped-deltas.ts",
  "tests/support/present-day-identities.ts",
];
export const A5T_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/a5t-scope.test.ts",
  "tests/integration/a5t-known-place-travel.test.ts",
  "tests/support/a5t-scoped-deltas.ts",
];
export const A5T_TEST_PATHS: readonly string[] = [
  ...A5T_RETAINED_TEST_PATHS,
  ...A5T_NEW_TEST_PATHS,
];
