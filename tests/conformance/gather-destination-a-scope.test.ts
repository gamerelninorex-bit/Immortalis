import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { ARRIVE_LOOK_1_MANIFEST } from "../support/arrive-look-1-scoped-deltas.ts";
import {
  GATHER_DESTINATION_A_BASE,
  GATHER_DESTINATION_A_MERGE,
  GATHER_DESTINATION_A_CATALOGUE,
  GATHER_DESTINATION_A_MANIFEST,
  GATHER_DESTINATION_A_PRODUCTION_PATHS,
  GATHER_DESTINATION_A_SOURCE_PATHS,
  GATHER_DESTINATION_A_TEST_PATHS,
} from "../support/gather-destination-a-scoped-deltas.ts";

const directory = "packages/engine/gm-wait-catalogue/manifests";
const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);

it("GATHER-DESTINATION-1 Part A changes only its approved paths and stays below the caps", () => {
  const paths = git("diff", "--name-only", GATHER_DESTINATION_A_BASE, GATHER_DESTINATION_A_MERGE);
  expect(paths.sort()).toEqual(
    [
      ...GATHER_DESTINATION_A_SOURCE_PATHS,
      ...GATHER_DESTINATION_A_TEST_PATHS,
      "docs/chat-adapter.md",
    ].sort(),
  );
  const production = git(
    "diff",
    "--numstat",
    GATHER_DESTINATION_A_BASE,
    GATHER_DESTINATION_A_MERGE,
    "--",
    ...GATHER_DESTINATION_A_PRODUCTION_PATHS,
  ).flatMap((row) => row.split("\t").slice(0, 2).map(Number));
  expect(production.reduce((total, lines) => total + lines, 0)).toBeLessThan(110);
  expect(paths.filter((path) => path.startsWith("tests/"))).toHaveLength(
    GATHER_DESTINATION_A_TEST_PATHS.length,
  );
  expect(GATHER_DESTINATION_A_TEST_PATHS.length).toBeLessThan(80);
});

it("retains every earlier catalogue and updates only the four Part A fingerprints", () => {
  const earlier = git("ls-tree", "-r", "--name-only", GATHER_DESTINATION_A_BASE, directory);
  const paths = git("ls-tree", "-r", "--name-only", GATHER_DESTINATION_A_MERGE, directory).sort();
  expect(paths).toEqual([...earlier, GATHER_DESTINATION_A_MANIFEST].sort());
  expect(
    git(
      "diff",
      "--name-only",
      "--diff-filter=DMRT",
      GATHER_DESTINATION_A_BASE,
      GATHER_DESTINATION_A_MERGE,
      "--",
      directory,
    ),
  ).toEqual([]);
  const retained = paths.map((path) => path.slice(directory.length + 1, -5));
  const index = git(
    "show",
    `${GATHER_DESTINATION_A_MERGE}:packages/engine/src/gm-wait-catalogue-current.ts`,
  );
  expect(index.join("\n").match(/[0-9a-f]{64}/g)).toEqual([
    GATHER_DESTINATION_A_CATALOGUE,
    ...retained,
  ]);
  expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(expect.arrayContaining(retained));
  const bytes = readFileSync(GATHER_DESTINATION_A_MANIFEST);
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(GATHER_DESTINATION_A_CATALOGUE);
  const before = GmWaitCatalogueManifestV2Schema.parse(
    JSON.parse(readFileSync(ARRIVE_LOOK_1_MANIFEST, "utf8")),
  );
  const after = GmWaitCatalogueManifestV2Schema.parse(JSON.parse(bytes.toString("utf8")));
  const old = before.policy.source_policy.files;
  const current = after.policy.source_policy.files;
  expect(current.map(({ path }) => path)).toEqual(old.map(({ path }) => path));
  expect(
    current.filter(({ sha256 }, index) => sha256 !== old[index]?.sha256).map(({ path }) => path),
  ).toEqual([...GATHER_DESTINATION_A_PRODUCTION_PATHS].sort());
  after.policy.source_policy.files = old;
  expect(after).toEqual(before);
});
