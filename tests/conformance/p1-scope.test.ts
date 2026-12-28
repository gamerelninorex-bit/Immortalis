/**
 * P1 scope guard (issue #214; brief v2 section 7). The exact path list and the production and test-file limits from the base P1
 * was built on, catalogue custody (case 13), and where the two recorders are reached from. FORCE-2b froze the path list, the limits and
 * the catalogue custody at P1's own merge into `main`, as #237 and P1 froze FORCE-2a's: any later slice would break a comparison with the
 * live tree.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  P1_BASE,
  P1_CATALOGUE,
  P1_CHANGED_PRODUCTION_PATHS,
  P1_CHANGED_SOURCE_PATHS,
  P1_MANIFEST,
  P1_MERGE,
  P1_NEW_SOURCE_PATHS,
  P1_NEW_TEST_PATHS,
  P1_PREVIOUS_CATALOGUE,
  P1_RETAINED_TEST_PATHS,
  P1_TEST_PATHS,
} from "../support/p1-scoped-deltas.ts";

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  })
    .split("\n")
    .filter(Boolean);
const directory = "packages/engine/gm-wait-catalogue/manifests";
const manifest = (digest: string) =>
  GmWaitCatalogueManifestV2Schema.parse(
    JSON.parse(readFileSync(`${directory}/${digest}.json`, "utf8")),
  );

it("P1 owns exactly its declared paths and stays inside its limits", () => {
  const paths = git("diff", "--name-status", "--no-renames", P1_BASE, P1_MERGE);
  expect(paths.sort()).toEqual(
    [
      ...[...P1_CHANGED_SOURCE_PATHS, ...P1_RETAINED_TEST_PATHS].map((path) => `M\t${path}`),
      ...[...P1_NEW_SOURCE_PATHS, ...P1_NEW_TEST_PATHS].map((path) => `A\t${path}`),
    ].sort(),
  );
  const lines = git("diff", "--numstat", P1_BASE, P1_MERGE, "--", ...P1_CHANGED_PRODUCTION_PATHS)
    .flatMap((row) => row.split("\t").slice(0, 2).map(Number))
    .reduce((sum, n) => sum + n, 0);
  expect(lines).toBeLessThanOrEqual(200);
  expect(P1_TEST_PATHS.length).toBeLessThanOrEqual(50);
});

it("case 13: every earlier manifest is byte-identical and exactly one is added, the current one", () => {
  const prior = git("ls-tree", "-r", "--name-only", P1_BASE, directory);
  expect(git("ls-tree", "-r", "--name-only", P1_MERGE, directory).sort()).toEqual(
    [...prior, P1_MANIFEST].sort(),
  );
  expect(
    git("diff", "--name-only", "--diff-filter=DMRT", P1_BASE, P1_MERGE, "--", directory),
  ).toEqual([]);
  expect(createHash("sha256").update(readFileSync(P1_MANIFEST)).digest("hex")).toBe(P1_CATALOGUE);
  expect(
    git("show", `${P1_MERGE}:packages/engine/src/gm-wait-catalogue-current.ts`).join("\n"),
  ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${P1_CATALOGUE}"`);
  expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
    expect.arrayContaining([P1_PREVIOUS_CATALOGUE, P1_CATALOGUE]),
  );
});

it("case 13: only P1's own source fingerprints move; every other composed identity is the base's", () => {
  const before = manifest(P1_PREVIOUS_CATALOGUE);
  const after = manifest(P1_CATALOGUE);
  const rest = (m: typeof before) => ({ ...m, policy: { ...m.policy, source_policy: null } });
  expect(rest(after)).toEqual(rest(before));
  const old = new Map(before.policy.source_policy.files.map((f) => [f.path, f.sha256]));
  const now = after.policy.source_policy.files;
  expect(now.map((f) => f.path)).toEqual([...old.keys()]);
  const moved = now.filter((f) => old.get(f.path) !== f.sha256).map((f) => f.path);
  expect(moved.length).toBeGreaterThan(0);
  for (const path of moved) expect(P1_CHANGED_PRODUCTION_PATHS, path).toContain(path);
});

it("the strict conductor is the only caller of either recorder, and the operator index exports neither", () => {
  const source = "packages/operator/src";
  const textOf = (name: string) => readFileSync(`${source}/${name}`, "utf8");
  const naming = (module: string) =>
    readdirSync(source)
      .filter((name) => textOf(name).includes(`from "./${module}.ts"`))
      .sort();
  expect(naming("setup-acquisition")).toEqual(["strict-setup-conductor.ts"]);
  expect(naming("setup-recognition")).toEqual([
    "strict-setup-conductor.ts",
    "strict-setup-selection.ts",
  ]);
  // Part A checks completion using the journal reader. Its import grants no recorder access.
  const selection = textOf("strict-setup-selection.ts");
  expect(selection.match(/["']\.\/setup-recognition\.ts["']/g)).toHaveLength(1);
  expect(selection).toContain('import { readSetupChain } from "./setup-recognition.ts";');
});
