import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import {
  GM_WAIT_CATALOGUE_CURRENT_SHA256,
  GM_WAIT_CATALOGUE_RETAINED_SHA256,
} from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { FORCE_1A_BASE, FORCE_1A_MANIFEST } from "../support/force-1a-scoped-deltas.ts";
import { FORCE_2A_CATALOGUE, FORCE_2A_MANIFEST } from "../support/force-2a-scoped-deltas.ts";
import {
  atS1BBase,
  S1_B_BASE,
  S1_B_CATALOGUE,
  S1_B_CHANGED_SOURCE_PATHS,
  S1_B_MANIFEST,
  S1_B_NEW_SOURCE_PATHS,
  S1_B_NEW_TEST_PATHS,
  S1_B_RETAINED_TEST_PATHS,
  S1_B_SOURCE_PATHS,
} from "../support/s1-b-scoped-deltas.ts";
import { S1_W_CATALOGUE } from "../support/s1-w-scoped-deltas.ts";
import {
  T_ACT2_A3_A2_CATALOGUE,
  T_ACT2_A3_A2_MANIFEST,
} from "../support/t-act2-a3-a2-scoped-deltas.ts";

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);

it("S1-b owns exactly the declared operator, generated catalogue and test changes", () => {
  // over S1-b's own accepted commit, which is FORCE-1a's base; what came after it is policed live by force-1a-scope.test.ts
  const actual = git("diff", "--name-status", "--no-renames", S1_B_BASE, FORCE_1A_BASE);
  expect(actual.sort()).toEqual(
    [
      ...[...S1_B_CHANGED_SOURCE_PATHS, ...S1_B_RETAINED_TEST_PATHS].map((path) => `M\t${path}`),
      ...[...S1_B_NEW_SOURCE_PATHS, ...S1_B_NEW_TEST_PATHS].map((path) => `A\t${path}`),
    ].sort(),
  );
  expect(
    S1_B_SOURCE_PATHS.filter((path) => path.startsWith("packages/operator/src/")),
  ).toHaveLength(4);
});

it("S1-b rotates after V1, retains every historical byte, and changes only operator fingerprints", () => {
  const directory = "packages/engine/gm-wait-catalogue/manifests";
  const beforePaths = git("ls-tree", "-r", "--name-only", S1_B_BASE, directory);
  expect(
    readdirSync(directory)
      .map((name) => `${directory}/${name}`)
      .sort(),
  ).toEqual([...beforePaths, S1_B_MANIFEST, FORCE_1A_MANIFEST, FORCE_2A_MANIFEST].sort());
  for (const path of beforePaths)
    expect(readFileSync(path).equals(atS1BBase(path)), path).toBe(true);
  const bytes = readFileSync(S1_B_MANIFEST);
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(S1_B_CATALOGUE);
  expect(
    git("show", `${FORCE_1A_BASE}:packages/engine/src/gm-wait-catalogue-current.ts`).join("\n"),
  ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${S1_B_CATALOGUE}"`);
  expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(FORCE_2A_CATALOGUE);
  expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
    expect.arrayContaining([S1_W_CATALOGUE, T_ACT2_A3_A2_CATALOGUE, S1_B_CATALOGUE]),
  );

  const parse = (input: Buffer) =>
    GmWaitCatalogueManifestV2Schema.parse(JSON.parse(input.toString()));
  const prior = parse(atS1BBase(T_ACT2_A3_A2_MANIFEST));
  const current = parse(bytes);
  const oldFiles = new Map(prior.policy.source_policy.files.map((f) => [f.path, f.sha256]));
  const newFiles = new Map(current.policy.source_policy.files.map((f) => [f.path, f.sha256]));
  expect([...oldFiles.keys()].filter((path) => !newFiles.has(path))).toEqual([]);
  expect(
    [...newFiles]
      .filter(([path, digest]) => oldFiles.get(path) !== digest)
      .map(([path]) => path)
      .sort(),
  ).toEqual(S1_B_SOURCE_PATHS.filter((path) => path.startsWith("packages/operator/src/")).sort());
  current.policy.source_policy.files = prior.policy.source_policy.files;
  expect(current).toEqual(prior);
});
