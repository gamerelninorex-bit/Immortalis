/**
 * AUDIT-FIX-1 scope guard (issue #255). The exact path list from the base it is built on, the order's production-line and
 * test-file stops, and catalogue custody.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  AUDIT_FIX_1_BASE,
  AUDIT_FIX_1_CATALOGUE,
  AUDIT_FIX_1_CHANGED_SOURCE_PATHS,
  AUDIT_FIX_1_DOCUMENT_PATHS,
  AUDIT_FIX_1_MANIFEST,
  AUDIT_FIX_1_MERGE,
  AUDIT_FIX_1_NEW_SOURCE_PATHS,
  AUDIT_FIX_1_NEW_TEST_PATHS,
  AUDIT_FIX_1_PREVIOUS_CATALOGUE,
  AUDIT_FIX_1_PRODUCTION_PATHS,
  AUDIT_FIX_1_RETAINED_TEST_PATHS,
  AUDIT_FIX_1_SHARED_DELTAS,
  AUDIT_FIX_1_TEST_PATHS,
} from "../support/audit-fix-1-scoped-deltas.ts";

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

describe("AUDIT-FIX-1 scope", () => {
  it("owns exactly its declared paths and stays inside its stops", () => {
    // OFFICE-2a (#245) froze this package's path list, limits and catalogue custody at its own merge into `main`
    const paths = git("diff", "--name-status", "--no-renames", AUDIT_FIX_1_BASE, AUDIT_FIX_1_MERGE);
    expect(paths.sort()).toEqual(
      [
        ...[
          ...AUDIT_FIX_1_DOCUMENT_PATHS,
          ...AUDIT_FIX_1_CHANGED_SOURCE_PATHS,
          ...AUDIT_FIX_1_RETAINED_TEST_PATHS,
        ].map((path) => `M\t${path}`),
        ...[...AUDIT_FIX_1_NEW_SOURCE_PATHS, ...AUDIT_FIX_1_NEW_TEST_PATHS].map(
          (path) => `A\t${path}`,
        ),
      ].sort(),
    );
    // insertions plus deletions; generated files and the docs are not counted
    const edited = git(
      "diff",
      "--numstat",
      AUDIT_FIX_1_BASE,
      AUDIT_FIX_1_MERGE,
      "--",
      ...AUDIT_FIX_1_PRODUCTION_PATHS,
    )
      .flatMap((row) => row.split("\t").slice(0, 2).map(Number))
      .reduce((sum, n) => sum + n, 0);
    expect(edited).toBeLessThanOrEqual(300);
    expect(AUDIT_FIX_1_TEST_PATHS.length).toBeLessThanOrEqual(70);
    for (const path of AUDIT_FIX_1_PRODUCTION_PATHS)
      expect(path, path).not.toMatch(/^packages\/(engine|contracts|protocol)\//);
  });
});

describe("AUDIT-FIX-1 shared pins", () => {
  it("leaves the file older suites pinned by bytes at exactly its declared predecessor and successor", () => {
    const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
    for (const [path, pin] of Object.entries(AUDIT_FIX_1_SHARED_DELTAS)) {
      expect(sha(execFileSync("git", ["show", `${AUDIT_FIX_1_BASE}:${path}`])), path).toBe(
        pin.base,
      );
      expect(sha(execFileSync("git", ["show", `${AUDIT_FIX_1_MERGE}:${path}`])), path).toBe(
        pin.head,
      );
    }
  });
});

describe("AUDIT-FIX-1 catalogue", () => {
  it("keeps every earlier manifest byte for byte and adds exactly one, the current one", () => {
    const prior = git("ls-tree", "-r", "--name-only", AUDIT_FIX_1_BASE, directory);
    expect(git("ls-tree", "-r", "--name-only", AUDIT_FIX_1_MERGE, directory).sort()).toEqual(
      [...prior, AUDIT_FIX_1_MANIFEST].sort(),
    );
    expect(
      git(
        "diff",
        "--name-only",
        "--diff-filter=DMRT",
        AUDIT_FIX_1_BASE,
        AUDIT_FIX_1_MERGE,
        "--",
        directory,
      ),
    ).toEqual([]);
    expect(createHash("sha256").update(readFileSync(AUDIT_FIX_1_MANIFEST)).digest("hex")).toBe(
      AUDIT_FIX_1_CATALOGUE,
    );
    expect(
      git("show", `${AUDIT_FIX_1_MERGE}:packages/engine/src/gm-wait-catalogue-current.ts`).join(
        "\n",
      ),
    ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${AUDIT_FIX_1_CATALOGUE}"`);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
      expect.arrayContaining([AUDIT_FIX_1_PREVIOUS_CATALOGUE, AUDIT_FIX_1_CATALOGUE]),
    );
  });

  it("moves only this package's own source fingerprints and adds no file", () => {
    const before = manifest(AUDIT_FIX_1_PREVIOUS_CATALOGUE);
    const after = manifest(AUDIT_FIX_1_CATALOGUE);
    const rest = (m: typeof before) => ({ ...m, policy: { ...m.policy, source_policy: null } });
    expect(rest(after)).toEqual(rest(before));
    const old = new Map(before.policy.source_policy.files.map((f) => [f.path, f.sha256]));
    const now = after.policy.source_policy.files;
    expect(now.map((f) => f.path)).toEqual([...old.keys()]);
    for (const file of now)
      if (old.get(file.path) !== file.sha256)
        expect(AUDIT_FIX_1_PRODUCTION_PATHS, file.path).toContain(file.path);
  });
});
