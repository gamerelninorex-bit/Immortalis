/**
 * WAIT-CHAT-1 scope guard (issue #243; brief sections 6 and 7). The exact path list from the base it is built on, the
 * production-line and test-file stops, its one direct engine import, and catalogue custody.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  WAIT_CHAT_1_BASE,
  WAIT_CHAT_1_CATALOGUE,
  WAIT_CHAT_1_CHANGED_PRODUCTION_PATHS,
  WAIT_CHAT_1_CHANGED_SOURCE_PATHS,
  WAIT_CHAT_1_DOCUMENT_PATHS,
  WAIT_CHAT_1_MANIFEST,
  WAIT_CHAT_1_MERGE,
  WAIT_CHAT_1_NEW_PRODUCTION_PATHS,
  WAIT_CHAT_1_NEW_SOURCE_PATHS,
  WAIT_CHAT_1_NEW_TEST_PATHS,
  WAIT_CHAT_1_PREVIOUS_CATALOGUE,
  WAIT_CHAT_1_PRODUCTION_PATHS,
  WAIT_CHAT_1_RETAINED_TEST_PATHS,
  WAIT_CHAT_1_TEST_PATHS,
} from "../support/wait-chat-1-scoped-deltas.ts";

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

describe("WAIT-CHAT-1 scope", () => {
  it("owns exactly its declared paths and stays inside its stops", () => {
    // the "one gathering at a time" fix (#234) froze this package's path list, limits and catalogue custody at its own merge into `main`
    const paths = git("diff", "--name-status", "--no-renames", WAIT_CHAT_1_BASE, WAIT_CHAT_1_MERGE);
    expect(paths.sort()).toEqual(
      [
        ...[...WAIT_CHAT_1_CHANGED_SOURCE_PATHS, ...WAIT_CHAT_1_RETAINED_TEST_PATHS].map(
          (path) => `M\t${path}`,
        ),
        ...[
          ...WAIT_CHAT_1_DOCUMENT_PATHS,
          ...WAIT_CHAT_1_NEW_SOURCE_PATHS,
          ...WAIT_CHAT_1_NEW_TEST_PATHS,
        ].map((path) => `A\t${path}`),
      ].sort(),
    );
    // insertions plus deletions of the edited files, and every line of the new one; generated files are not counted
    const edited = git(
      "diff",
      "--numstat",
      WAIT_CHAT_1_BASE,
      WAIT_CHAT_1_MERGE,
      "--",
      ...WAIT_CHAT_1_CHANGED_PRODUCTION_PATHS,
    )
      .flatMap((row) => row.split("\t").slice(0, 2).map(Number))
      .reduce((sum, n) => sum + n, 0);
    const created = git(
      "diff",
      "--numstat",
      WAIT_CHAT_1_BASE,
      WAIT_CHAT_1_MERGE,
      "--",
      ...WAIT_CHAT_1_NEW_PRODUCTION_PATHS,
    )
      .map((row) => Number(row.split("\t")[0]))
      .reduce((sum, n) => sum + n, 0);
    expect(edited + created).toBeLessThan(700);
    expect(WAIT_CHAT_1_TEST_PATHS.length).toBeLessThanOrEqual(80);
    for (const path of WAIT_CHAT_1_PRODUCTION_PATHS)
      expect(path, path).not.toMatch(/^packages\/(engine|contracts|protocol)\//);
  });

  it("reads the engine's health hold from its own module, the one thing the engine does not publish (#243, comment 8081754782)", () => {
    const source = readFileSync("packages/operator/src/chat-wait.ts", "utf8");
    expect([...source.matchAll(/from "(\.\.\/\.\.\/engine\/[^"]+)";/g)].map((m) => m[1])).toEqual([
      "../../engine/src/temporal/health-guard.ts",
    ]);
    expect(source).toContain(
      'import { healthAdvanceHeldAtStore } from "../../engine/src/temporal/health-guard.ts";',
    );
    expect(source).toContain("!healthAdvanceHeldAtStore(campaign.store, null)");
  });

  it("the new module only reads: it writes no fact, ledger entry, registration or time", () => {
    const source = readFileSync("packages/operator/src/chat-wait.ts", "utf8");
    expect(source).not.toMatch(
      /\.(commit|record|discard|markCommitted|register\w*|establish\w*|advance|continueRemainder)\(/,
    );
  });
});

describe("WAIT-CHAT-1 catalogue", () => {
  it("keeps every earlier manifest byte for byte and adds exactly one, the current one", () => {
    const prior = git("ls-tree", "-r", "--name-only", WAIT_CHAT_1_BASE, directory);
    expect(git("ls-tree", "-r", "--name-only", WAIT_CHAT_1_MERGE, directory).sort()).toEqual(
      [...prior, WAIT_CHAT_1_MANIFEST].sort(),
    );
    expect(
      git(
        "diff",
        "--name-only",
        "--diff-filter=DMRT",
        WAIT_CHAT_1_BASE,
        WAIT_CHAT_1_MERGE,
        "--",
        directory,
      ),
    ).toEqual([]);
    expect(createHash("sha256").update(readFileSync(WAIT_CHAT_1_MANIFEST)).digest("hex")).toBe(
      WAIT_CHAT_1_CATALOGUE,
    );
    expect(
      git("show", `${WAIT_CHAT_1_MERGE}:packages/engine/src/gm-wait-catalogue-current.ts`).join(
        "\n",
      ),
    ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${WAIT_CHAT_1_CATALOGUE}"`);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
      expect.arrayContaining([WAIT_CHAT_1_PREVIOUS_CATALOGUE, WAIT_CHAT_1_CATALOGUE]),
    );
  });

  it("moves only this package's own source fingerprints and adds only its new file", () => {
    const before = manifest(WAIT_CHAT_1_PREVIOUS_CATALOGUE);
    const after = manifest(WAIT_CHAT_1_CATALOGUE);
    const rest = (m: typeof before) => ({ ...m, policy: { ...m.policy, source_policy: null } });
    expect(rest(after)).toEqual(rest(before));
    const old = new Map(before.policy.source_policy.files.map((f) => [f.path, f.sha256]));
    const now = after.policy.source_policy.files;
    expect(now.map((f) => f.path).filter((path) => !old.has(path))).toEqual(
      WAIT_CHAT_1_NEW_PRODUCTION_PATHS,
    );
    expect(now).toHaveLength(old.size + WAIT_CHAT_1_NEW_PRODUCTION_PATHS.length);
    for (const file of now)
      if (old.get(file.path) !== file.sha256)
        expect(WAIT_CHAT_1_PRODUCTION_PATHS, file.path).toContain(file.path);
  });
});
