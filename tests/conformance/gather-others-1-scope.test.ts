import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { GATHER_DESTINATION_A_MANIFEST } from "../support/gather-destination-a-scoped-deltas.ts";
import {
  GATHER_OTHERS_1_BASE,
  GATHER_OTHERS_1_CATALOGUE,
  GATHER_OTHERS_1_DOCUMENT_PATHS,
  GATHER_OTHERS_1_MANIFEST,
  GATHER_OTHERS_1_PRODUCTION_PATHS,
  GATHER_OTHERS_1_SOURCE_PATHS,
  GATHER_OTHERS_1_TEST_PATHS,
} from "../support/gather-others-1-scoped-deltas.ts";

import { TRUST_GM_1_BASE } from "../support/trust-gm-1-scoped-deltas.ts";

const directory = "packages/engine/gm-wait-catalogue/manifests";
const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);

it("GATHER-OTHERS-1 stays within its approved paths and caps", () => {
  const paths = [...git("diff", "--name-only", GATHER_OTHERS_1_BASE, TRUST_GM_1_BASE)];
  expect(paths.sort()).toEqual(
    [
      ...GATHER_OTHERS_1_SOURCE_PATHS,
      ...GATHER_OTHERS_1_DOCUMENT_PATHS,
      ...GATHER_OTHERS_1_TEST_PATHS,
    ].sort(),
  );
  expect(GATHER_OTHERS_1_TEST_PATHS.length).toBeLessThan(80);
  const lines = git(
    "diff",
    "--numstat",
    GATHER_OTHERS_1_BASE,
    TRUST_GM_1_BASE,
    "--",
    ...GATHER_OTHERS_1_PRODUCTION_PATHS,
  ).flatMap((line) => line.split("\t").slice(0, 2).map(Number));
  expect(lines.reduce((n, count) => n + count, 0)).toBeLessThan(260);
});

it("retains each earlier catalogue byte and changes only the listed source fingerprints", () => {
  const previous = git("ls-tree", "-r", "--name-only", GATHER_OTHERS_1_BASE, directory);
  const paths = [...previous, GATHER_OTHERS_1_MANIFEST].sort();
  expect(git("ls-tree", "-r", "--name-only", TRUST_GM_1_BASE, directory).sort()).toEqual(paths);
  expect(
    git(
      "diff",
      "--name-only",
      "--diff-filter=DMRT",
      GATHER_OTHERS_1_BASE,
      TRUST_GM_1_BASE,
      "--",
      directory,
    ),
  ).toEqual([]);
  expect(
    git("show", `${TRUST_GM_1_BASE}:packages/engine/src/gm-wait-catalogue-current.ts`).join("\n"),
  ).toContain(GATHER_OTHERS_1_CATALOGUE);
  for (const path of paths) {
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(path.slice(directory.length + 1, -5));
  }
  const bytes = readFileSync(GATHER_OTHERS_1_MANIFEST);
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(GATHER_OTHERS_1_CATALOGUE);
  const before = GmWaitCatalogueManifestV2Schema.parse(
    JSON.parse(readFileSync(GATHER_DESTINATION_A_MANIFEST, "utf8")),
  );
  const after = GmWaitCatalogueManifestV2Schema.parse(JSON.parse(bytes.toString("utf8")));
  const old = before.policy.source_policy.files;
  const current = after.policy.source_policy.files;
  expect(current.map(({ path }) => path)).toEqual(old.map(({ path }) => path));
  expect(
    current.filter(({ sha256 }, i) => sha256 !== old[i]?.sha256).map(({ path }) => path),
  ).toEqual(
    GATHER_OTHERS_1_PRODUCTION_PATHS.filter((path) =>
      old.some((entry) => entry.path === path),
    ).sort(),
  );
  after.policy.source_policy.files = old;
  expect(after).toEqual(before);
});
