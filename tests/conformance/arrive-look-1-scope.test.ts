import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { AUDIT_FIX_2_MANIFEST } from "../support/audit-fix-2-scoped-deltas.ts";
import {
  ARRIVE_LOOK_1_BASE,
  ARRIVE_LOOK_1_CATALOGUE,
  ARRIVE_LOOK_1_MANIFEST,
  ARRIVE_LOOK_1_MERGE,
  ARRIVE_LOOK_1_PRODUCTION_PATHS,
  ARRIVE_LOOK_1_SOURCE_PATHS,
  ARRIVE_LOOK_1_TEST_PATHS,
  ARRIVE_LOOK_1_TOOLS_PATHS,
} from "../support/arrive-look-1-scoped-deltas.ts";

const directory = "packages/engine/gm-wait-catalogue/manifests";
const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], { encoding: "utf8" })
    .trim()
    .split("\n")
    .filter(Boolean);

const changedLines = (paths: readonly string[]) =>
  git("diff", "--numstat", ARRIVE_LOOK_1_BASE, ARRIVE_LOOK_1_MERGE, "--", ...paths)
    .map((line) => line.split("\t").slice(0, 2).map(Number))
    .flat()
    .reduce((sum, count) => sum + count, 0);

describe("ARRIVE-LOOK-1 scope and catalogue custody", () => {
  it("changes exactly the authorized paths and stays within both line caps", () => {
    expect(git("diff", "--name-only", ARRIVE_LOOK_1_BASE, ARRIVE_LOOK_1_MERGE).sort()).toEqual(
      [...ARRIVE_LOOK_1_SOURCE_PATHS, ...ARRIVE_LOOK_1_TEST_PATHS].sort(),
    );
    expect(changedLines(ARRIVE_LOOK_1_PRODUCTION_PATHS)).toBeLessThanOrEqual(670);
    expect(changedLines(ARRIVE_LOOK_1_TOOLS_PATHS)).toBeLessThanOrEqual(200);
  });

  it("appends one digest-named catalogue and retains the preceding archive byte for byte", () => {
    const previous = git("ls-tree", "-r", "--name-only", ARRIVE_LOOK_1_BASE, directory);
    const paths = git("ls-tree", "-r", "--name-only", ARRIVE_LOOK_1_MERGE, directory).sort();
    expect(paths).toEqual([...previous, ARRIVE_LOOK_1_MANIFEST].sort());
    expect(
      git(
        "diff",
        "--name-only",
        "--diff-filter=DMRT",
        ARRIVE_LOOK_1_BASE,
        ARRIVE_LOOK_1_MERGE,
        "--",
        directory,
      ),
    ).toEqual([]);
    expect(createHash("sha256").update(readFileSync(ARRIVE_LOOK_1_MANIFEST)).digest("hex")).toBe(
      ARRIVE_LOOK_1_CATALOGUE,
    );
    const retained = paths.map((path) => path.slice(directory.length + 1, -5));
    const index = git(
      "show",
      `${ARRIVE_LOOK_1_MERGE}:packages/engine/src/gm-wait-catalogue-current.ts`,
    );
    expect(index.join("\n").match(/[0-9a-f]{64}/g)).toEqual([ARRIVE_LOOK_1_CATALOGUE, ...retained]);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(expect.arrayContaining(retained));
    const prior = GmWaitCatalogueManifestV2Schema.parse(
      JSON.parse(readFileSync(AUDIT_FIX_2_MANIFEST, "utf8")),
    );
    const next = GmWaitCatalogueManifestV2Schema.parse(
      JSON.parse(readFileSync(ARRIVE_LOOK_1_MANIFEST, "utf8")),
    );
    expect(next.kinds.map((kind) => kind.id)).toEqual(prior.kinds.map((kind) => kind.id));
    const oldRules = prior.rules.map((rule) => rule.rule_id);
    const rules = next.rules.map((rule) => rule.rule_id);
    expect(oldRules.filter((rule) => !rules.includes(rule))).toEqual([]);
    expect(rules.filter((rule) => !oldRules.includes(rule))).toHaveLength(1);
  });
});
