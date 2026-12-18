import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import {
  GM_WAIT_CATALOGUE_CURRENT_SHA256,
  GM_WAIT_CATALOGUE_RETAINED_SHA256,
} from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { T_ACT2_A1_CATALOGUE, T_ACT2_A1_MANIFEST } from "../support/t-act2-a1-scoped-deltas.ts";
import {
  S1_W_ACCEPTANCE_TEST,
  S1_W_BASE,
  S1_W_CATALOGUE,
  S1_W_CHANGED_SOURCE_PATHS,
  S1_W_IMPLEMENTATION,
  S1_W_MANIFEST,
  S1_W_NEW_TEST_PATHS,
  S1_W_OPERATOR_PATHS,
  S1_W_PREDECESSOR_OPERATOR_TREE,
  S1_W_RETAINED_TEST_PATHS,
} from "../support/s1-w-scoped-deltas.ts";

const git = (...args: string[]) => execFileSync("git", args, { maxBuffer: 16 * 1024 * 1024 });
const lines = (value: Buffer) => value.toString("utf8").trim().split("\n").filter(Boolean);
const sha256 = (value: Buffer) => createHash("sha256").update(value).digest("hex");

it("accounts for exactly the S1-W implementation, generated files and recorded test changes", () => {
  const actual = [
    ...lines(git("-c", "core.fileMode=false", "diff", "--name-status", "--no-renames", S1_W_BASE)),
    ...lines(git("ls-files", "--others", "--exclude-standard")).map((path) => `A\t${path}`),
  ];
  expect(actual.sort()).toEqual(
    [
      ...[...S1_W_CHANGED_SOURCE_PATHS, ...S1_W_RETAINED_TEST_PATHS].map((path) => `M\t${path}`),
      ...[S1_W_MANIFEST, ...S1_W_NEW_TEST_PATHS].map((path) => `A\t${path}`),
    ].sort(),
  );
  for (const path of [...S1_W_OPERATOR_PATHS, S1_W_ACCEPTANCE_TEST])
    expect(readFileSync(path).equals(git("show", `${S1_W_IMPLEMENTATION}:${path}`)), path).toBe(
      true,
    );
});

it("retains the prior operator tree pin with the pre-S1-W versions of the three changed files", () => {
  const tree = createHash("sha256");
  for (const path of lines(
    git("ls-tree", "-r", "--name-only", S1_W_BASE, "packages/operator/src"),
  ).sort()) {
    const bytes = S1_W_OPERATOR_PATHS.includes(path)
      ? git("show", `${S1_W_BASE}:${path}`)
      : readFileSync(path);
    tree.update(`${path}\0${sha256(bytes)}\n`);
  }
  expect(tree.digest("hex")).toBe(S1_W_PREDECESSOR_OPERATOR_TREE);
});

it("retains every previous manifest and changes only the three operator fingerprints", () => {
  const directory = "packages/engine/gm-wait-catalogue/manifests";
  const prior = lines(git("ls-tree", "-r", "--name-only", S1_W_BASE, directory));
  expect(
    readdirSync(directory)
      .map((name) => `${directory}/${name}`)
      .sort(),
  ).toEqual([...prior, S1_W_MANIFEST].sort());
  for (const path of prior)
    expect(readFileSync(path).equals(git("show", `${S1_W_BASE}:${path}`)), path).toBe(true);

  const bytes = readFileSync(S1_W_MANIFEST);
  expect(sha256(bytes)).toBe(S1_W_CATALOGUE);
  expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(S1_W_CATALOGUE);
  expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(T_ACT2_A1_CATALOGUE);
  const read = (value: Buffer) =>
    GmWaitCatalogueManifestV2Schema.parse(JSON.parse(value.toString()));
  const before = read(readFileSync(T_ACT2_A1_MANIFEST));
  const after = read(bytes);
  const oldFiles = before.policy.source_policy.files;
  const newFiles = after.policy.source_policy.files;
  expect(newFiles.map(({ path }) => path)).toEqual(oldFiles.map(({ path }) => path));
  expect(
    newFiles
      .filter((file, index) => file.sha256 !== oldFiles[index]?.sha256)
      .map(({ path }) => path),
  ).toEqual(S1_W_OPERATOR_PATHS);
  expect({
    ...after,
    policy: {
      ...after.policy,
      source_policy: { ...after.policy.source_policy, files: oldFiles },
    },
  }).toEqual(before);
});
