import { ARRIVE_LOOK_1_CHECKPOINT_SUFFIX } from "../support/arrive-look-1-scoped-deltas.ts";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canonicalAdmission } from "@immortalis/engine";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  FORCE_2C_BASE,
  FORCE_2C_CATALOGUE,
  FORCE_2C_CHANGED_SOURCE_PATHS,
  FORCE_2C_CHECKPOINT_SEGMENT,
  FORCE_2C_DOCUMENT_PATHS,
  FORCE_2C_MANIFEST,
  FORCE_2C_MERGE,
  FORCE_2C_NEW_SOURCE_PATHS,
  FORCE_2C_NEW_TEST_PATHS,
  FORCE_2C_PREVIOUS_CATALOGUE,
  FORCE_2C_PRODUCTION_PATHS,
  FORCE_2C_RETAINED_TEST_PATHS,
} from "../support/force-2c-scoped-deltas.ts";
import { OFFICE_1_CHECKPOINT_SEGMENT } from "../support/office-1-scoped-deltas.ts";
import { OFFICE_2A_CHECKPOINT_SEGMENT } from "../support/office-2a-scoped-deltas.ts";

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);
const directory = "packages/engine/gm-wait-catalogue/manifests";
const manifest = (digest: string) =>
  GmWaitCatalogueManifestV2Schema.parse(
    JSON.parse(readFileSync(`${directory}/${digest}.json`, "utf8")),
  );

/** The brief's "Paths, size and stop rule": every production path this slice may touch, written out from the brief. */
const LISTED = [
  /^packages\/engine\/src\/military\/(capture|loss|adapter|read)\.ts$/,
  /^packages\/engine\/src\/owners\/admission\.ts$/,
  /^packages\/operator\/src\/military\.ts$/,
];

describe("FORCE-2c scope", () => {
  it("owns only its declared paths, all of them the brief's, within 200 added production lines and 45 test files", () => {
    // A5-T froze this package's path list, limit and catalogue custody at its own merge into `main`
    const paths = git("diff", "--name-status", "--no-renames", FORCE_2C_BASE, FORCE_2C_MERGE);
    expect(paths.sort()).toEqual(
      [
        ...[
          ...FORCE_2C_CHANGED_SOURCE_PATHS,
          ...FORCE_2C_DOCUMENT_PATHS,
          ...FORCE_2C_RETAINED_TEST_PATHS,
        ].map((path) => `M\t${path}`),
        ...[...FORCE_2C_NEW_SOURCE_PATHS, ...FORCE_2C_NEW_TEST_PATHS].map((path) => `A\t${path}`),
      ].sort(),
    );
    for (const path of FORCE_2C_PRODUCTION_PATHS)
      expect(
        LISTED.some((listed) => listed.test(path)),
        path,
      ).toBe(true);
    const added = git(
      "diff",
      "--numstat",
      FORCE_2C_BASE,
      FORCE_2C_MERGE,
      "--",
      ...FORCE_2C_PRODUCTION_PATHS,
    )
      .map((row) => Number(row.split("\t")[0]))
      .reduce((sum, n) => sum + n, 0);
    expect(added).toBeLessThan(200);
    expect(FORCE_2C_NEW_TEST_PATHS).toEqual([
      "tests/conformance/force-2c-scope.test.ts",
      "tests/integration/formation-captives-detachment.test.ts",
      "tests/support/force-2c-scoped-deltas.ts",
    ]);
    expect(
      FORCE_2C_RETAINED_TEST_PATHS.length + FORCE_2C_NEW_TEST_PATHS.length,
    ).toBeLessThanOrEqual(45);
  });

  it("changes one line group of the owner dispatch: its checkpoint segment, last, and no other part of either identity", () => {
    const changed = git(
      "diff",
      "-U0",
      FORCE_2C_BASE,
      FORCE_2C_MERGE,
      "--",
      "packages/engine/src/owners/admission.ts",
    )
      .filter((line) => /^[+-](?![+-])/.test(line))
      .filter((line) => !/^\+\/\*\* .* \*\/$/.test(line));
    expect(changed).toEqual([
      `+const FORCE_2C_CHECKPOINT_SEGMENT = "${FORCE_2C_CHECKPOINT_SEGMENT}";`,
      "+      FORCE_2C_CHECKPOINT_SEGMENT +",
    ]);
    const id = canonicalAdmission.checkpointVerifierId!;
    expect(
      id.endsWith(
        OFFICE_1_CHECKPOINT_SEGMENT +
          FORCE_2C_CHECKPOINT_SEGMENT +
          OFFICE_2A_CHECKPOINT_SEGMENT +
          ARRIVE_LOOK_1_CHECKPOINT_SUFFIX,
      ),
    ).toBe(true);
    expect(id.split(FORCE_2C_CHECKPOINT_SEGMENT)).toHaveLength(2);
    expect(canonicalAdmission.historyVerificationId).not.toContain("FORCE-2C");
  });
});

describe("FORCE-2c catalogue", () => {
  it("retains every earlier manifest byte for byte and adds exactly one, the current one", () => {
    const prior = git("ls-tree", "-r", "--name-only", FORCE_2C_BASE, directory);
    expect(git("ls-tree", "-r", "--name-only", FORCE_2C_MERGE, directory).sort()).toEqual(
      [...prior, FORCE_2C_MANIFEST].sort(),
    );
    expect(
      git(
        "diff",
        "--name-only",
        "--diff-filter=DMRT",
        FORCE_2C_BASE,
        FORCE_2C_MERGE,
        "--",
        directory,
      ),
    ).toEqual([]);
    expect(createHash("sha256").update(readFileSync(FORCE_2C_MANIFEST)).digest("hex")).toBe(
      FORCE_2C_CATALOGUE,
    );
    expect(
      git("show", `${FORCE_2C_MERGE}:packages/engine/src/gm-wait-catalogue-current.ts`).join("\n"),
    ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${FORCE_2C_CATALOGUE}"`);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
      expect.arrayContaining([FORCE_2C_PREVIOUS_CATALOGUE, FORCE_2C_CATALOGUE]),
    );
  });

  it("moves only this slice's own engine sources: every kind and every rule stands as it was", () => {
    const before = manifest(FORCE_2C_PREVIOUS_CATALOGUE);
    const after = manifest(FORCE_2C_CATALOGUE);
    expect(after.kinds).toEqual(before.kinds);
    expect(after.rules).toEqual(before.rules);
    const files = (m: typeof before) =>
      new Map(m.policy.source_policy.files.map((f) => [f.path, f.sha256]));
    const old = files(before);
    const now = files(after);
    expect([...now.keys()]).toEqual([...old.keys()]);
    for (const [path, sha] of now)
      if (old.get(path) !== sha) expect(FORCE_2C_PRODUCTION_PATHS, path).toContain(path);
  });
});
