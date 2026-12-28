import { ARRIVE_LOOK_1_MERGE } from "./arrive-look-1-scoped-deltas.ts";

export const GATHER_DESTINATION_A_BASE = ARRIVE_LOOK_1_MERGE;
export const GATHER_DESTINATION_A_MERGE = "70cf5191c870baf1363b9faadca3a7e13cba7bcf";
export const GATHER_DESTINATION_A_CATALOGUE =
  "6941e7cf06942beb13176539998c107b967269b42119f9cc3ee69c9df0649e51";
export const GATHER_DESTINATION_A_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${GATHER_DESTINATION_A_CATALOGUE}.json`;
export const GATHER_DESTINATION_A_PRODUCTION_PATHS: readonly string[] = [
  "apps/phone/src/character-evidence.ts",
  "apps/phone/src/route-evidence.ts",
  "apps/phone/src/server.ts",
  "packages/operator/src/strict-setup-selection.ts",
];
export const GATHER_DESTINATION_A_SOURCE_PATHS: readonly string[] = [
  ...GATHER_DESTINATION_A_PRODUCTION_PATHS,
  "packages/engine/src/gm-wait-catalogue-current.ts",
  GATHER_DESTINATION_A_MANIFEST,
];
export const GATHER_DESTINATION_A_TEST_PATHS: readonly string[] = [
  "tests/conformance/arrive-look-1-scope.test.ts",
  "tests/conformance/gather-destination-a-scope.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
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
  "tests/conformance/s1-b-scope.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/t-act2-a1-scope.test.ts",
  "tests/conformance/t-act2-a3-a2-scope.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/integration/gather-destination-a.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/strict-setup-s1.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/arrive-look-1-scoped-deltas.ts",
  "tests/support/gather-destination-a-scoped-deltas.ts",
  "tests/support/present-day-identities.ts",
];
