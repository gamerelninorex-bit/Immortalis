import { execFileSync } from "node:child_process";
import { beforeTActR1 } from "./t-act2-r1-scoped-deltas.ts";

/**
 * T-ACT2-A1-R scoped source custody. Accepted main at dispatch (the T-ACT2-R1 merge) is the base. Earlier guards keep their own subjects
 * and anchors; each one that enumerates the cumulative production or test scope appends this scope, and each one that reads a predecessor's
 * bytes falls through to the file as it was at this base for the paths this scope changed. The lists below are the exact tracked-and-
 * untracked change set of the construction, policed live (path, change kind, generated manifest and historical byte custody) by
 * tests/conformance/t-act2-a1-scope.test.ts against the exact base, never by an exception that a later edit could ride.
 */
export const T_ACT2_A1_BASE = "bbbfb5377695ce0251ce2ec8346138bf432a839f";
export const T_ACT2_A1_CATALOGUE =
  "f3494f80d09e18a8a294a96666851cefcf867173e12cc9832d5bc1418d01825d";
export const T_ACT2_A1_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${T_ACT2_A1_CATALOGUE}.json`;
/** The retained predecessor manifest (the T-ACT2-R1 catalogue), byte-for-byte unchanged and still archived. */
export const T_ACT2_A1_PREDECESSOR_CATALOGUE =
  "ca4aa01ce5103bb65f9d5637cb64d0a6247ed6f98112b4c170b941b765f81fde";

/**
 * The frozen historical away-closure package the repair is proven against (E2-2): six exact files, generated on the unchanged base and
 * byte-identical on regeneration. Each path maps to the SHA-256 the brief records for it.
 */
export const T_ACT2_A1_FIXTURE_DIRECTORY = "tests/fixtures/t-act2-a1-away-closure";
export const T_ACT2_A1_FIXTURE_SHA256: Readonly<Record<string, string>> = {
  "journal.jsonl": "2ea422c3df1ccb7936231e5352c233a50291bdbe5fe4e1d8921811c9047b7a01",
  "legacy-journal.v1.backup": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "legacy-manifest.v1.backup": "9e56013cb788c6baeac6ff1dd7cb3496cd96eac77ef72854aec18f3e486d564b",
  "legacy-state.v1.backup": "6ff4d42b5144ebe29621baa1e5ee2efecbd485b0bff06d596276a81c0e69d621",
  "manifest.json": "e03445c4432424a20a01e7f1d1ccdcb3bc249835a971232b04b08a21a27e6cb7",
  "state.0000000000.json": "6ff4d42b5144ebe29621baa1e5ee2efecbd485b0bff06d596276a81c0e69d621",
};

/** The one runtime-semantic file and the regenerated catalogue pointer: the only pre-existing production paths the construction edits. */
export const T_ACT2_A1_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  "packages/engine/src/pc-collection/determinations.ts",
];

/** The production path the construction adds: the one regenerated catalogue manifest. */
export const T_ACT2_A1_NEW_SOURCE_PATHS: readonly string[] = [T_ACT2_A1_MANIFEST];
export const T_ACT2_A1_SOURCE_PATHS: readonly string[] = [
  ...T_ACT2_A1_CHANGED_SOURCE_PATHS,
  ...T_ACT2_A1_NEW_SOURCE_PATHS,
];
export const T_ACT2_A1_APPS_PACKAGES_PATHS: readonly string[] = T_ACT2_A1_SOURCE_PATHS.filter(
  (path) => path.startsWith("apps/") || path.startsWith("packages/"),
);

/** Existing tests the construction edits: each is a declared successor treatment of one historical comparison, none a weakened assertion. */
export const T_ACT2_A1_RETAINED_TEST_PATHS: readonly string[] = [
  "tests/conformance/b3-workshop-source.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/p5-a-source.test.ts",
  "tests/conformance/p5-b1-source.test.ts",
  "tests/conformance/p5-s0-source.test.ts",
  "tests/conformance/p5-s1-source.test.ts",
  "tests/conformance/p5-s2-source.test.ts",
  "tests/conformance/p5-s3-source.test.ts",
  "tests/conformance/p5-s4-source.test.ts",
  "tests/conformance/p5-s5-source.test.ts",
  "tests/conformance/p5-s6-source.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/support/act-1a1-predecessor.ts",
];

/**
 * The one formatter-configuration path the construction edits: the frozen fixture's exact bytes are the evidence, so its JSON is excluded
 * from the formatter by one exact line. It is outside every `tests/` scope the older guards enumerate, so it is named here.
 */
export const T_ACT2_A1_FORMAT_PATHS: readonly string[] = [".prettierignore"];

/** The tests, support and fixture files the construction adds. */
export const T_ACT2_A1_NEW_TEST_PATHS: readonly string[] = [
  "tests/conformance/t-act2-a1-scope.test.ts",
  "tests/integration/t-act2-a1-scene-coverage.test.ts",
  "tests/support/t-act2-a1-scoped-deltas.ts",
  ...Object.keys(T_ACT2_A1_FIXTURE_SHA256).map((name) => `${T_ACT2_A1_FIXTURE_DIRECTORY}/${name}`),
];
export const T_ACT2_A1_TEST_PATHS: readonly string[] = [
  ...T_ACT2_A1_RETAINED_TEST_PATHS,
  ...T_ACT2_A1_NEW_TEST_PATHS,
];

const atBase = (path: string): Buffer =>
  execFileSync("git", ["show", `${T_ACT2_A1_BASE}:${path}`], { maxBuffer: 16 * 1024 * 1024 });

/**
 * Wraps any earlier slice's predecessor-bytes reader so that the paths this construction changed read as accepted main had them, and
 * every other path is answered by that reader unchanged. An older guard that proves "reused, never edited" against its own historical
 * base keeps proving exactly that: the construction's edit is accounted for by this scope's guard, not by loosening the older one.
 */
export const beforeTActA1Over =
  (before: (path: string) => Buffer) =>
  (path: string): Buffer =>
    T_ACT2_A1_CHANGED_SOURCE_PATHS.includes(path) || T_ACT2_A1_RETAINED_TEST_PATHS.includes(path)
      ? atBase(path)
      : before(path);

/** A predecessor's bytes through the T-ACT2-R1 chain, with this construction's changed paths read as accepted main had them. */
export const beforeTActA1 = beforeTActA1Over(beforeTActR1);
