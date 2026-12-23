import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { S1_C_CATALOGUE, S1_C_MANIFEST } from "../support/s1-c-scoped-deltas.ts";
import { CI_1_BASE } from "../support/ci-1-scoped-deltas.ts";
import {
  E_O1A_BASE,
  E_O1A_CATALOGUE,
  E_O1A_CHANGED_SOURCE_PATHS,
  E_O1A_MANIFEST,
  E_O1A_NEW_SOURCE_PATHS,
  E_O1A_NEW_TEST_PATHS,
  E_O1A_PRODUCTION_PATHS,
  E_O1A_RETAINED_TEST_PATHS,
} from "../support/e-o1a-scoped-deltas.ts";

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);

it("E-O1a owns only its declared successor paths and stays inside the production budget", () => {
  const paths = git("diff", "--name-status", "--no-renames", E_O1A_BASE, CI_1_BASE);
  expect(paths.sort()).toEqual(
    [
      ...[...E_O1A_CHANGED_SOURCE_PATHS, ...E_O1A_RETAINED_TEST_PATHS].map((path) => `M\t${path}`),
      ...[...E_O1A_NEW_SOURCE_PATHS, ...E_O1A_NEW_TEST_PATHS].map((path) => `A\t${path}`),
    ].sort(),
  );
  expect(E_O1A_PRODUCTION_PATHS.length).toBeLessThanOrEqual(10);
  const lines = git(
    "diff",
    "--numstat",
    E_O1A_BASE,
    CI_1_BASE,
    "--",
    ...E_O1A_PRODUCTION_PATHS,
  ).reduce((sum, row) => {
    const [added, deleted] = row.split("\t");
    return sum + Number(added) + Number(deleted);
  }, 0);
  expect(lines).toBeLessThanOrEqual(450);
});

it("E-O1a retains the S1-c catalogue and changes only its source fingerprints and the referee decision value schema fingerprint", () => {
  const directory = "packages/engine/gm-wait-catalogue/manifests";
  const priorPaths = git("ls-tree", "-r", "--name-only", E_O1A_BASE, directory);
  expect(git("ls-tree", "-r", "--name-only", CI_1_BASE, directory).sort()).toEqual(
    [...priorPaths, E_O1A_MANIFEST].sort(),
  );
  expect(
    git("diff", "--name-only", "--diff-filter=DMRT", E_O1A_BASE, CI_1_BASE, "--", directory),
  ).toEqual([]);
  const bytes = readFileSync(E_O1A_MANIFEST);
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(E_O1A_CATALOGUE);
  expect(
    git("show", `${CI_1_BASE}:packages/engine/src/gm-wait-catalogue-current.ts`).join("\n"),
  ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${E_O1A_CATALOGUE}"`);
  expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
    expect.arrayContaining([S1_C_CATALOGUE, E_O1A_CATALOGUE]),
  );

  const before = GmWaitCatalogueManifestV2Schema.parse(
    JSON.parse(readFileSync(S1_C_MANIFEST, "utf8")),
  );
  const after = GmWaitCatalogueManifestV2Schema.parse(JSON.parse(bytes.toString()));
  const oldFiles = before.policy.source_policy.files;
  const nextFiles = after.policy.source_policy.files;
  expect(nextFiles.map(({ path }) => path)).toEqual(oldFiles.map(({ path }) => path));
  expect(
    nextFiles
      .filter(({ sha256 }, idx) => sha256 !== oldFiles[idx]!.sha256)
      .map(({ path }) => path)
      .sort(),
  ).toEqual([...E_O1A_PRODUCTION_PATHS].sort());
  const priorKind = before.kinds.find(({ id }) => id === "referee_decision")!;
  const kind = after.kinds.find(({ id }) => id === "referee_decision")!;
  expect(kind.value_schema_fp).not.toBe(priorKind.value_schema_fp);
  kind.value_schema_fp = priorKind.value_schema_fp;
  after.policy.source_policy.files = oldFiles;
  expect(after).toEqual(before);
});
