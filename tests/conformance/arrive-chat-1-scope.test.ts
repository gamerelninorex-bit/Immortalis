/**
 * ARRIVE-CHAT-1 scope guard (issue #250; brief sections 6 and 7). The exact path list from the base it is built on, the
 * production-line and test-file stops, what the new module may do, and catalogue custody.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  ARRIVE_CHAT_1_BASE,
  ARRIVE_CHAT_1_CATALOGUE,
  ARRIVE_CHAT_1_CHANGED_PRODUCTION_PATHS,
  ARRIVE_CHAT_1_CHANGED_SOURCE_PATHS,
  ARRIVE_CHAT_1_DOCUMENT_PATHS,
  ARRIVE_CHAT_1_MANIFEST,
  ARRIVE_CHAT_1_MERGE,
  ARRIVE_CHAT_1_NEW_PRODUCTION_PATHS,
  ARRIVE_CHAT_1_NEW_SOURCE_PATHS,
  ARRIVE_CHAT_1_NEW_TEST_PATHS,
  ARRIVE_CHAT_1_PREVIOUS_CATALOGUE,
  ARRIVE_CHAT_1_PRODUCTION_PATHS,
  ARRIVE_CHAT_1_RETAINED_TEST_PATHS,
  ARRIVE_CHAT_1_TEST_PATHS,
} from "../support/arrive-chat-1-scoped-deltas.ts";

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

describe("ARRIVE-CHAT-1 scope", () => {
  it("owns exactly its declared paths and stays inside its stops", () => {
    // AUDIT-FIX-1 (#255) froze this package's path list, limits and catalogue custody at its own merge into `main`
    const paths = git(
      "diff",
      "--name-status",
      "--no-renames",
      ARRIVE_CHAT_1_BASE,
      ARRIVE_CHAT_1_MERGE,
    );
    expect(paths.sort()).toEqual(
      [
        ...[
          ...ARRIVE_CHAT_1_DOCUMENT_PATHS,
          ...ARRIVE_CHAT_1_CHANGED_SOURCE_PATHS,
          ...ARRIVE_CHAT_1_RETAINED_TEST_PATHS,
        ].map((path) => `M\t${path}`),
        ...[...ARRIVE_CHAT_1_NEW_SOURCE_PATHS, ...ARRIVE_CHAT_1_NEW_TEST_PATHS].map(
          (path) => `A\t${path}`,
        ),
      ].sort(),
    );
    // insertions plus deletions of the edited files, and every line of the new one; generated files and the docs are not counted
    const edited = git(
      "diff",
      "--numstat",
      ARRIVE_CHAT_1_BASE,
      ARRIVE_CHAT_1_MERGE,
      "--",
      ...ARRIVE_CHAT_1_CHANGED_PRODUCTION_PATHS,
    )
      .flatMap((row) => row.split("\t").slice(0, 2).map(Number))
      .reduce((sum, n) => sum + n, 0);
    const created = git(
      "diff",
      "--numstat",
      ARRIVE_CHAT_1_BASE,
      ARRIVE_CHAT_1_MERGE,
      "--",
      ...ARRIVE_CHAT_1_NEW_PRODUCTION_PATHS,
    )
      .map((row) => Number(row.split("\t")[0]))
      .reduce((sum, n) => sum + n, 0);
    expect(edited + created).toBeLessThan(550);
    expect(ARRIVE_CHAT_1_TEST_PATHS.length).toBeLessThanOrEqual(80);
    for (const path of ARRIVE_CHAT_1_PRODUCTION_PATHS)
      expect(path, path).not.toMatch(/^packages\/(engine|contracts|protocol)\//);
  });

  it("the new module only reads: it writes no fact, ledger entry, registration or time", () => {
    const source = readFileSync("packages/operator/src/finish-journey.ts", "utf8");
    expect(source).not.toMatch(
      /\.(commit|record|discard|markCommitted|register\w*|establish\w*|advance|continueRemainder)\(/,
    );
    expect(source).not.toContain("../../engine/");
  });
});

describe("ARRIVE-CHAT-1 catalogue", () => {
  it("keeps every earlier manifest byte for byte and adds exactly one, the current one", () => {
    const prior = git("ls-tree", "-r", "--name-only", ARRIVE_CHAT_1_BASE, directory);
    expect(git("ls-tree", "-r", "--name-only", ARRIVE_CHAT_1_MERGE, directory).sort()).toEqual(
      [...prior, ARRIVE_CHAT_1_MANIFEST].sort(),
    );
    expect(
      git(
        "diff",
        "--name-only",
        "--diff-filter=DMRT",
        ARRIVE_CHAT_1_BASE,
        ARRIVE_CHAT_1_MERGE,
        "--",
        directory,
      ),
    ).toEqual([]);
    expect(createHash("sha256").update(readFileSync(ARRIVE_CHAT_1_MANIFEST)).digest("hex")).toBe(
      ARRIVE_CHAT_1_CATALOGUE,
    );
    expect(
      git("show", `${ARRIVE_CHAT_1_MERGE}:packages/engine/src/gm-wait-catalogue-current.ts`).join(
        "\n",
      ),
    ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${ARRIVE_CHAT_1_CATALOGUE}"`);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
      expect.arrayContaining([ARRIVE_CHAT_1_PREVIOUS_CATALOGUE, ARRIVE_CHAT_1_CATALOGUE]),
    );
  });

  it("moves only this package's own source fingerprints and adds only its new file", () => {
    const before = manifest(ARRIVE_CHAT_1_PREVIOUS_CATALOGUE);
    const after = manifest(ARRIVE_CHAT_1_CATALOGUE);
    const rest = (m: typeof before) => ({ ...m, policy: { ...m.policy, source_policy: null } });
    expect(rest(after)).toEqual(rest(before));
    const old = new Map(before.policy.source_policy.files.map((f) => [f.path, f.sha256]));
    const now = after.policy.source_policy.files;
    expect(now.map((f) => f.path).filter((path) => !old.has(path))).toEqual(
      ARRIVE_CHAT_1_NEW_PRODUCTION_PATHS,
    );
    expect(now).toHaveLength(old.size + ARRIVE_CHAT_1_NEW_PRODUCTION_PATHS.length);
    for (const file of now)
      if (old.get(file.path) !== file.sha256)
        expect(ARRIVE_CHAT_1_PRODUCTION_PATHS, file.path).toContain(file.path);
  });
});
