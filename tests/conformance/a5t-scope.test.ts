/**
 * A5-T scope guard (issue #241; brief revision 4, sections 6 and 7). The exact path list from the base A5-T is built on, the
 * production-line and test-file stops, and catalogue custody (case 13). It adds no kind, no engine source and no contract.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  A5T_BASE,
  A5T_CATALOGUE,
  A5T_CHANGED_PRODUCTION_PATHS,
  A5T_CHANGED_SOURCE_PATHS,
  A5T_DOCUMENT_PATHS,
  A5T_MANIFEST,
  A5T_MERGE,
  A5T_NEW_PRODUCTION_PATHS,
  A5T_NEW_SOURCE_PATHS,
  A5T_NEW_TEST_PATHS,
  A5T_PREVIOUS_CATALOGUE,
  A5T_PRODUCTION_PATHS,
  A5T_RETAINED_TEST_PATHS,
  A5T_SHARED_DELTAS,
  A5T_TEST_PATHS,
} from "../support/a5t-scoped-deltas.ts";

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

describe("A5-T scope", () => {
  it("owns exactly its declared paths and stays inside its stops", () => {
    // WAIT-CHAT-1 froze this package's path list, limit and catalogue custody at its own merge into `main`
    const paths = git("diff", "--name-status", "--no-renames", A5T_BASE, A5T_MERGE);
    expect(paths.sort()).toEqual(
      [
        ...[...A5T_CHANGED_SOURCE_PATHS, ...A5T_DOCUMENT_PATHS, ...A5T_RETAINED_TEST_PATHS].map(
          (path) => `M\t${path}`,
        ),
        ...[...A5T_NEW_SOURCE_PATHS, ...A5T_NEW_TEST_PATHS].map((path) => `A\t${path}`),
      ].sort(),
    );
    // insertions plus deletions of the edited files, and every line of the new one; generated files are not counted
    const edited = git(
      "diff",
      "--numstat",
      A5T_BASE,
      A5T_MERGE,
      "--",
      ...A5T_CHANGED_PRODUCTION_PATHS,
    )
      .flatMap((row) => row.split("\t").slice(0, 2).map(Number))
      .reduce((sum, n) => sum + n, 0);
    const created = git("diff", "--numstat", A5T_BASE, A5T_MERGE, "--", ...A5T_NEW_PRODUCTION_PATHS)
      .map((row) => Number(row.split("\t")[0]))
      .reduce((sum, n) => sum + n, 0);
    expect(edited + created).toBeLessThan(1000);
    expect(A5T_TEST_PATHS.length).toBeLessThanOrEqual(80);
    for (const path of A5T_PRODUCTION_PATHS)
      expect(path, path).not.toMatch(/^packages\/(engine|contracts|protocol)\//);
  });
});

describe("A5-T shared pins", () => {
  it("leaves each file older suites pinned by bytes at exactly its declared predecessor and successor", () => {
    const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
    for (const [path, pin] of Object.entries(A5T_SHARED_DELTAS)) {
      expect(sha(execFileSync("git", ["show", `${A5T_BASE}:${path}`])), path).toBe(pin.base);
      // AUDIT-FIX-1 (#255) edits the file again: this pin is read at A5-T's merge, and today's bytes are pinned by that package's guard
      expect(sha(execFileSync("git", ["show", `${A5T_MERGE}:${path}`])), path).toBe(pin.head);
    }
  });
});

describe("A5-T catalogue", () => {
  it("keeps every earlier manifest byte for byte and adds exactly one, the current one", () => {
    const prior = git("ls-tree", "-r", "--name-only", A5T_BASE, directory);
    expect(git("ls-tree", "-r", "--name-only", A5T_MERGE, directory).sort()).toEqual(
      [...prior, A5T_MANIFEST].sort(),
    );
    expect(
      git("diff", "--name-only", "--diff-filter=DMRT", A5T_BASE, A5T_MERGE, "--", directory),
    ).toEqual([]);
    expect(createHash("sha256").update(readFileSync(A5T_MANIFEST)).digest("hex")).toBe(
      A5T_CATALOGUE,
    );
    expect(
      git("show", `${A5T_MERGE}:packages/engine/src/gm-wait-catalogue-current.ts`).join("\n"),
    ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${A5T_CATALOGUE}"`);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
      expect.arrayContaining([A5T_PREVIOUS_CATALOGUE, A5T_CATALOGUE]),
    );
  });

  it("moves only this package's own source fingerprints and adds only its new file", () => {
    const before = manifest(A5T_PREVIOUS_CATALOGUE);
    const after = manifest(A5T_CATALOGUE);
    const rest = (m: typeof before) => ({ ...m, policy: { ...m.policy, source_policy: null } });
    expect(rest(after)).toEqual(rest(before));
    const old = new Map(before.policy.source_policy.files.map((f) => [f.path, f.sha256]));
    const now = after.policy.source_policy.files;
    expect(now.map((f) => f.path).filter((path) => !old.has(path))).toEqual(
      A5T_NEW_PRODUCTION_PATHS,
    );
    expect(now).toHaveLength(old.size + A5T_NEW_PRODUCTION_PATHS.length);
    for (const file of now)
      if (old.get(file.path) !== file.sha256)
        expect(A5T_PRODUCTION_PATHS, file.path).toContain(file.path);
  });
});
