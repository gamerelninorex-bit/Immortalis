import { beforeS1BOver } from "../support/s1-b-scoped-deltas.ts";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { T_ACT2_A1_CATALOGUE, T_ACT2_A1_MANIFEST } from "../support/t-act2-a1-scoped-deltas.ts";
import {
  S1_W_ACCEPTANCE_TEST,
  S1_W_BASE,
  S1_W_CATALOGUE,
  S1_W_CHANGED_SOURCE_PATHS,
  S1_W_MANIFEST,
  S1_W_NEW_TEST_PATHS,
  S1_W_OPERATOR_PATHS,
  S1_W_PREDECESSOR_OPERATOR_TREE,
  S1_W_RETAINED_TEST_PATHS,
} from "../support/s1-w-scoped-deltas.ts";

/**
 * The exact main that accepted S1-W (#209). The S1-W delta is history: it is read from the two commits S1_W_BASE and this one, never from a
 * work tree that a later construction edits (the same historical-custody treatment the earlier scope guards use for their predecessors).
 */
const S1_W_ACCEPTED_MAIN = "b4d21ff6ce12f9f221594df2312aa1c8b59fec6d";

const git = (...args: string[]) => execFileSync("git", args, { maxBuffer: 16 * 1024 * 1024 });
const lines = (value: Buffer) => value.toString("utf8").trim().split("\n").filter(Boolean);
const sha256 = (value: Buffer) => createHash("sha256").update(value).digest("hex");

it("accounts for exactly the S1-W implementation, generated files and recorded test changes", () => {
  // the committed delta from the exact base to the main that accepted it: nothing live, nothing untracked, no inclusion test
  const actual = lines(git("diff", "--name-status", "--no-renames", S1_W_BASE, S1_W_ACCEPTED_MAIN));
  expect(actual.sort()).toEqual(
    [
      ...[...S1_W_CHANGED_SOURCE_PATHS, ...S1_W_RETAINED_TEST_PATHS].map((path) => `M\t${path}`),
      ...[S1_W_MANIFEST, ...S1_W_NEW_TEST_PATHS].map((path) => `A\t${path}`),
    ].sort(),
  );
  for (const path of [...S1_W_OPERATOR_PATHS, S1_W_ACCEPTANCE_TEST])
    expect(
      beforeS1BOver(readFileSync)(path).equals(git("show", `${S1_W_ACCEPTED_MAIN}:${path}`)),
      path,
    ).toBe(true);
});

it("retains the prior operator tree pin with the pre-S1-W versions of the three changed files", () => {
  const tree = createHash("sha256");
  for (const path of lines(
    git("ls-tree", "-r", "--name-only", S1_W_BASE, "packages/operator/src"),
  ).sort()) {
    const bytes = S1_W_OPERATOR_PATHS.includes(path)
      ? git("show", `${S1_W_BASE}:${path}`)
      : git("show", `${S1_W_ACCEPTED_MAIN}:${path}`);
    tree.update(`${path}\0${sha256(bytes)}\n`);
  }
  expect(tree.digest("hex")).toBe(S1_W_PREDECESSOR_OPERATOR_TREE);
});

it("retains every previous manifest and changes only the three operator fingerprints", () => {
  const directory = "packages/engine/gm-wait-catalogue/manifests";
  const prior = lines(git("ls-tree", "-r", "--name-only", S1_W_BASE, directory));
  // the manifest tree of the accepted main: every predecessor and S1-W's one manifest, read from committed bytes
  expect(lines(git("ls-tree", "-r", "--name-only", S1_W_ACCEPTED_MAIN, directory)).sort()).toEqual(
    [...prior, S1_W_MANIFEST].sort(),
  );
  for (const path of prior)
    expect(
      git("show", `${S1_W_ACCEPTED_MAIN}:${path}`).equals(git("show", `${S1_W_BASE}:${path}`)),
      path,
    ).toBe(true);

  const bytes = git("show", `${S1_W_ACCEPTED_MAIN}:${S1_W_MANIFEST}`);
  expect(sha256(bytes)).toBe(S1_W_CATALOGUE);
  // S1-W's digest stays retained by the live pointer; a later construction's own manifest may be the current one
  expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(S1_W_CATALOGUE);
  expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(T_ACT2_A1_CATALOGUE);
  const read = (value: Buffer) =>
    GmWaitCatalogueManifestV2Schema.parse(JSON.parse(value.toString()));
  const before = read(git("show", `${S1_W_ACCEPTED_MAIN}:${T_ACT2_A1_MANIFEST}`));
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
