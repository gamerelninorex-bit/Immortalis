import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import {
  AUDIT_FIX_2_BASE,
  AUDIT_FIX_2_CATALOGUE,
  AUDIT_FIX_2_CHANGED_SOURCE_PATHS,
  AUDIT_FIX_2_MANIFEST,
  AUDIT_FIX_2_MERGE,
  AUDIT_FIX_2_NEW_SOURCE_PATHS,
  AUDIT_FIX_2_NEW_TEST_PATHS,
  AUDIT_FIX_2_PREVIOUS_CATALOGUE,
  AUDIT_FIX_2_PRODUCTION_PATHS,
  AUDIT_FIX_2_RETAINED_TEST_PATHS,
} from "../support/audit-fix-2-scoped-deltas.ts";

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);
const directory = "packages/engine/gm-wait-catalogue/manifests";
const manifest = (digest: string) =>
  GmWaitCatalogueManifestV2Schema.parse(
    JSON.parse(readFileSync(`${directory}/${digest}.json`, "utf8")),
  );

describe("AUDIT-FIX-2 scope", () => {
  it("owns exactly its declared paths and stays within 120 production lines and 60 test files", () => {
    const paths = git("diff", "--name-status", "--no-renames", AUDIT_FIX_2_BASE, AUDIT_FIX_2_MERGE);
    expect(paths.sort()).toEqual(
      [
        ...[...AUDIT_FIX_2_CHANGED_SOURCE_PATHS, ...AUDIT_FIX_2_RETAINED_TEST_PATHS].map(
          (path) => `M\t${path}`,
        ),
        ...[...AUDIT_FIX_2_NEW_SOURCE_PATHS, ...AUDIT_FIX_2_NEW_TEST_PATHS].map(
          (path) => `A\t${path}`,
        ),
      ].sort(),
    );
    const edited = git(
      "diff",
      "--numstat",
      AUDIT_FIX_2_BASE,
      AUDIT_FIX_2_MERGE,
      "--",
      ...AUDIT_FIX_2_PRODUCTION_PATHS,
    )
      .flatMap((row) => row.split("\t").slice(0, 2).map(Number))
      .reduce((sum, n) => sum + n, 0);
    expect(edited).toBeLessThanOrEqual(120);
    expect(paths.filter((row) => /^.\ttests\//.test(row)).length).toBeLessThanOrEqual(60);
  });
});

describe("AUDIT-FIX-2 catalogue", () => {
  it("retains every earlier manifest byte for byte and adds one current manifest", () => {
    const prior = git("ls-tree", "-r", "--name-only", AUDIT_FIX_2_BASE, directory);
    const archive = git("ls-tree", "-r", "--name-only", AUDIT_FIX_2_MERGE, directory).sort();
    expect(archive).toEqual([...prior, AUDIT_FIX_2_MANIFEST].sort());
    expect(
      git(
        "diff",
        "--name-only",
        "--diff-filter=DMRT",
        AUDIT_FIX_2_BASE,
        AUDIT_FIX_2_MERGE,
        "--",
        directory,
      ),
    ).toEqual([]);
    expect(createHash("sha256").update(readFileSync(AUDIT_FIX_2_MANIFEST)).digest("hex")).toBe(
      AUDIT_FIX_2_CATALOGUE,
    );
    const index = git(
      "show",
      `${AUDIT_FIX_2_MERGE}:packages/engine/src/gm-wait-catalogue-current.ts`,
    ).join("\n");
    expect(index).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${AUDIT_FIX_2_CATALOGUE}"`);
    const retained = archive.map((path) => path.slice(directory.length + 1, -5));
    expect(index.match(/[0-9a-f]{64}/g)).toEqual([AUDIT_FIX_2_CATALOGUE, ...retained]);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(expect.arrayContaining(retained));
  });

  it("updates exactly the four repair fingerprints", () => {
    const before = manifest(AUDIT_FIX_2_PREVIOUS_CATALOGUE);
    const after = manifest(AUDIT_FIX_2_CATALOGUE);
    const withoutFingerprints = (m: typeof before) => ({
      ...m,
      policy: { ...m.policy, source_policy: { ...m.policy.source_policy, files: [] } },
    });
    expect(withoutFingerprints(after)).toEqual(withoutFingerprints(before));
    const old = before.policy.source_policy.files;
    const now = after.policy.source_policy.files;
    expect(now.map((f) => f.path)).toEqual(old.map((f) => f.path));
    expect(now.filter((f, i) => f.sha256 !== old[i]?.sha256).map((f) => f.path)).toEqual(
      [...AUDIT_FIX_2_PRODUCTION_PATHS].sort(),
    );
  });
});
