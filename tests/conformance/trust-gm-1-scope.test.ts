import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  GM_WAIT_CATALOGUE_CURRENT_SHA256,
  GM_WAIT_CATALOGUE_RETAINED_SHA256,
} from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  RECOUNT_BASE,
  RECOUNT_CATALOGUE,
  RECOUNT_GENERATED_PATHS,
  RECOUNT_MANIFEST,
  RECOUNT_PRODUCTION_PATHS,
  RECOUNT_TEST_PATHS,
  TRUST_GM_1_BASE,
  TRUST_GM_1_CATALOGUE,
  TRUST_GM_1_DOCUMENT_PATHS,
  TRUST_GM_1_FINGERPRINT,
  TRUST_GM_1_MANIFEST,
  TRUST_GM_1_PRODUCTION_PATHS,
  TRUST_GM_1_SEAL,
  TRUST_GM_1_SOURCE_PATHS,
  TRUST_GM_1_TEST_PATHS,
} from "../support/trust-gm-1-scoped-deltas.ts";
import {
  TRUST_GM_2_BASE,
  TRUST_GM_2_CATALOGUE,
  TRUST_GM_2_MANIFEST,
  TRUST_GM_2_ORDERED_HEAD,
  TRUST_GM_2_PRODUCTION_PATHS,
  TRUST_GM_2_SOURCE_PATHS,
  TRUST_GM_2_TEST_PATHS,
} from "../support/trust-gm-2-scoped-deltas.ts";

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], { encoding: "utf8" })
    .trim()
    .split("\n")
    .filter(Boolean);
const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

it("keeps the approved seal and the slice within its reviewed source and test paths", () => {
  expect(git("rev-parse", `${TRUST_GM_1_SEAL}^`)).toEqual([TRUST_GM_1_BASE]);
  expect(git("diff", "--name-only", TRUST_GM_1_SEAL, "--", "spec/f027/spec-lock.json")).toEqual([]);
  expect(digest(readFileSync("spec/f027/spec-lock.json"))).toBe(TRUST_GM_1_FINGERPRINT);
  expect(git("diff", "--name-only", TRUST_GM_1_BASE, TRUST_GM_2_BASE).sort()).toEqual(
    [...TRUST_GM_1_SOURCE_PATHS, ...TRUST_GM_1_DOCUMENT_PATHS, ...TRUST_GM_1_TEST_PATHS].sort(),
  );
  const changed = git(
    "diff",
    "--numstat",
    TRUST_GM_1_SEAL,
    TRUST_GM_2_BASE,
    "--",
    ...TRUST_GM_1_PRODUCTION_PATHS,
  )
    .flatMap((line) => line.split("\t").slice(0, 2).map(Number))
    .reduce((total, count) => total + count, 0);
  expect(changed).toBeLessThanOrEqual(1300);
});

it("retains the catalogue archive and adds one generated snapshot per slice", () => {
  const directory = "packages/engine/gm-wait-catalogue/manifests";
  const earlier = git("ls-tree", "-r", "--name-only", TRUST_GM_1_BASE, directory);
  expect(
    git("diff", "--name-only", "--diff-filter=DMRT", TRUST_GM_1_BASE, "--", directory),
  ).toEqual([]);
  expect(git("ls-files", directory).sort()).toEqual(
    [...earlier, TRUST_GM_1_MANIFEST, TRUST_GM_2_MANIFEST, RECOUNT_MANIFEST].sort(),
  );
  expect(digest(readFileSync(TRUST_GM_1_MANIFEST))).toBe(TRUST_GM_1_CATALOGUE);
  expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(RECOUNT_CATALOGUE);
  expect(digest(readFileSync(RECOUNT_MANIFEST))).toBe(RECOUNT_CATALOGUE);
  expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
    [...earlier, TRUST_GM_1_MANIFEST, TRUST_GM_2_MANIFEST, RECOUNT_MANIFEST]
      .map((path) => path.slice(directory.length + 1, -5))
      .sort(),
  );
});

it("keeps slice 2 within the ordered paths and its 300-line production and tooling limit", () => {
  // Direct merges and merges from main both bring the reviewed slice-one head.
  // The original slice-two ancestry must stay on the branch side of the merge.
  const parent = git(
    "log",
    "--first-parent",
    "--merges",
    "--format=%P",
    `${TRUST_GM_2_ORDERED_HEAD}..${RECOUNT_BASE}`,
  )
    .map((line) => line.split(" ")[1])
    .find(
      (candidate) =>
        candidate &&
        git("merge-base", TRUST_GM_2_BASE, candidate)[0] === TRUST_GM_2_BASE &&
        git("merge-base", TRUST_GM_2_ORDERED_HEAD, candidate)[0] !== TRUST_GM_2_ORDERED_HEAD,
    );
  if (!parent)
    throw new Error("Slice 2 needs a first-parent merge of the reviewed slice-one head.");
  expect(git("diff", "--name-only", parent, RECOUNT_BASE).sort()).toEqual(
    [...TRUST_GM_2_SOURCE_PATHS, ...TRUST_GM_2_TEST_PATHS].sort(),
  );
  expect(
    git("diff", "--numstat", parent, RECOUNT_BASE, "--", ...TRUST_GM_2_PRODUCTION_PATHS)
      .flatMap((line) => line.split("\t").slice(0, 2).map(Number))
      .reduce((total, count) => total + count, 0),
  ).toBeLessThanOrEqual(300);
  expect(digest(readFileSync(TRUST_GM_2_MANIFEST))).toBe(TRUST_GM_2_CATALOGUE);
});

it("keeps Part A of the recount repair within its own paths and 200-line limit", () => {
  expect(git("merge-base", RECOUNT_BASE, "HEAD")).toEqual([RECOUNT_BASE]);
  expect(
    [
      ...git("diff", "--name-only", RECOUNT_BASE),
      ...git("ls-files", "--others", "--exclude-standard"),
    ].sort(),
  ).toEqual(
    [...RECOUNT_PRODUCTION_PATHS, ...RECOUNT_GENERATED_PATHS, ...RECOUNT_TEST_PATHS].sort(),
  );
  expect(
    git("diff", "--numstat", RECOUNT_BASE, "--", ...RECOUNT_PRODUCTION_PATHS)
      .flatMap((line) => line.split("\t").slice(0, 2).map(Number))
      .reduce((total, count) => total + count, 0),
  ).toBeLessThanOrEqual(200);
});
