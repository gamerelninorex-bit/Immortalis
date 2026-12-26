/**
 * One gathering at a time (issue #234): scope guard. The exact path list from the base it is built on, the build order's
 * production-line and test-file stops, and catalogue custody.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  COLLECTION_ONE_BASE,
  COLLECTION_ONE_CATALOGUE,
  COLLECTION_ONE_CHANGED_SOURCE_PATHS,
  COLLECTION_ONE_MANIFEST,
  COLLECTION_ONE_MERGE,
  COLLECTION_ONE_NEW_SOURCE_PATHS,
  COLLECTION_ONE_NEW_TEST_PATHS,
  COLLECTION_ONE_PREVIOUS_CATALOGUE,
  COLLECTION_ONE_PRODUCTION_PATHS,
  COLLECTION_ONE_RETAINED_TEST_PATHS,
  COLLECTION_ONE_TEST_PATHS,
} from "../support/collection-one-scoped-deltas.ts";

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

describe("one gathering at a time: scope", () => {
  it("owns exactly its declared paths and stays inside its stops", () => {
    // ARRIVE-CHAT-1 (#250) froze this fix's path list, limits and catalogue custody at its own merge into `main`
    const paths = git(
      "diff",
      "--name-status",
      "--no-renames",
      COLLECTION_ONE_BASE,
      COLLECTION_ONE_MERGE,
    );
    expect(paths.sort()).toEqual(
      [
        ...[...COLLECTION_ONE_CHANGED_SOURCE_PATHS, ...COLLECTION_ONE_RETAINED_TEST_PATHS].map(
          (path) => `M\t${path}`,
        ),
        ...[...COLLECTION_ONE_NEW_SOURCE_PATHS, ...COLLECTION_ONE_NEW_TEST_PATHS].map(
          (path) => `A\t${path}`,
        ),
      ].sort(),
    );
    expect(COLLECTION_ONE_PRODUCTION_PATHS).toEqual(["packages/operator/src/commands.ts"]);
    // insertions plus deletions; generated files are not counted
    const edited = git(
      "diff",
      "--numstat",
      COLLECTION_ONE_BASE,
      COLLECTION_ONE_MERGE,
      "--",
      ...COLLECTION_ONE_PRODUCTION_PATHS,
    )
      .flatMap((row) => row.split("\t").slice(0, 2).map(Number))
      .reduce((sum, n) => sum + n, 0);
    expect(edited).toBeLessThanOrEqual(20);
    expect(COLLECTION_ONE_TEST_PATHS.length).toBeLessThanOrEqual(75);
  });
});

describe("one gathering at a time: catalogue", () => {
  it("keeps every earlier manifest byte for byte and adds exactly one, the current one", () => {
    const prior = git("ls-tree", "-r", "--name-only", COLLECTION_ONE_BASE, directory);
    expect(git("ls-tree", "-r", "--name-only", COLLECTION_ONE_MERGE, directory).sort()).toEqual(
      [...prior, COLLECTION_ONE_MANIFEST].sort(),
    );
    expect(
      git(
        "diff",
        "--name-only",
        "--diff-filter=DMRT",
        COLLECTION_ONE_BASE,
        COLLECTION_ONE_MERGE,
        "--",
        directory,
      ),
    ).toEqual([]);
    expect(createHash("sha256").update(readFileSync(COLLECTION_ONE_MANIFEST)).digest("hex")).toBe(
      COLLECTION_ONE_CATALOGUE,
    );
    expect(
      git("show", `${COLLECTION_ONE_MERGE}:packages/engine/src/gm-wait-catalogue-current.ts`).join(
        "\n",
      ),
    ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${COLLECTION_ONE_CATALOGUE}"`);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
      expect.arrayContaining([COLLECTION_ONE_PREVIOUS_CATALOGUE, COLLECTION_ONE_CATALOGUE]),
    );
  });

  it("moves only this fix's one source fingerprint", () => {
    const before = manifest(COLLECTION_ONE_PREVIOUS_CATALOGUE);
    const after = manifest(COLLECTION_ONE_CATALOGUE);
    const rest = (m: typeof before) => ({ ...m, policy: { ...m.policy, source_policy: null } });
    expect(rest(after)).toEqual(rest(before));
    const old = new Map(before.policy.source_policy.files.map((f) => [f.path, f.sha256]));
    const now = after.policy.source_policy.files;
    expect(now.map((f) => f.path)).toEqual([...old.keys()]);
    expect(now.filter((f) => old.get(f.path) !== f.sha256).map((f) => f.path)).toEqual(
      COLLECTION_ONE_PRODUCTION_PATHS,
    );
  });
});
