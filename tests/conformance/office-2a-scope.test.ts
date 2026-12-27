import { ARRIVE_LOOK_1_CHECKPOINT_SUFFIX } from "../support/arrive-look-1-scoped-deltas.ts";
/**
 * OFFICE-2a scope guard (issue #245: founding offices during play). The exact path list from the base it is built on, the
 * production-line and test-file stops, catalogue custody, and each exception it was given held to its use.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { canonicalAdmission } from "../../packages/engine/src/owners/admission.ts";
import { sunsetPolicyOf } from "../../packages/engine/src/initial-setup/sunset-guard.ts";
import { FORCE_2C_CHECKPOINT_SEGMENT } from "../support/force-2c-scoped-deltas.ts";
import {
  OFFICE_2A_ALLOWED,
  OFFICE_2A_BASE,
  OFFICE_2A_CATALOGUE,
  OFFICE_2A_CHANGED_SOURCE_PATHS,
  OFFICE_2A_CHECKPOINT_SEGMENT,
  OFFICE_2A_DOCUMENT_PATHS,
  OFFICE_2A_KIND_IDS,
  OFFICE_2A_MANIFEST,
  OFFICE_2A_MERGE,
  OFFICE_2A_NEW_SOURCE_PATHS,
  OFFICE_2A_NEW_TEST_PATHS,
  OFFICE_2A_PREVIOUS_CATALOGUE,
  OFFICE_2A_PRODUCTION_PATHS,
  OFFICE_2A_RETAINED_TEST_PATHS,
  OFFICE_2A_TEST_PATHS,
} from "../support/office-2a-scoped-deltas.ts";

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

describe("OFFICE-2a scope", () => {
  it("owns exactly its declared paths and stays inside its stops", () => {
    const paths = git("diff", "--name-status", "--no-renames", OFFICE_2A_BASE, OFFICE_2A_MERGE);
    expect(paths.sort()).toEqual(
      [
        ...[
          ...OFFICE_2A_DOCUMENT_PATHS,
          ...OFFICE_2A_CHANGED_SOURCE_PATHS,
          ...OFFICE_2A_RETAINED_TEST_PATHS,
        ].map((path) => `M\t${path}`),
        ...[...OFFICE_2A_NEW_SOURCE_PATHS, ...OFFICE_2A_NEW_TEST_PATHS].map((path) => `A\t${path}`),
      ].sort(),
    );
    // insertions plus deletions; generated files and the docs are not counted
    const edited = git(
      "diff",
      "--numstat",
      OFFICE_2A_BASE,
      OFFICE_2A_MERGE,
      "--",
      ...OFFICE_2A_PRODUCTION_PATHS,
    )
      .flatMap((row) => row.split("\t").slice(0, 2).map(Number))
      .reduce((sum, n) => sum + n, 0);
    expect(edited).toBeLessThanOrEqual(1150);
    expect(OFFICE_2A_TEST_PATHS.length).toBeLessThanOrEqual(80);
  });
});

describe("OFFICE-2a catalogue", () => {
  it("keeps every earlier manifest byte for byte and adds exactly one, the current one", () => {
    const prior = git("ls-tree", "-r", "--name-only", OFFICE_2A_BASE, directory);
    expect(git("ls-tree", "-r", "--name-only", OFFICE_2A_MERGE, directory).sort()).toEqual(
      [...prior, OFFICE_2A_MANIFEST].sort(),
    );
    expect(
      git(
        "diff",
        "--name-only",
        "--diff-filter=DMRT",
        OFFICE_2A_BASE,
        OFFICE_2A_MERGE,
        "--",
        directory,
      ),
    ).toEqual([]);
    expect(createHash("sha256").update(readFileSync(OFFICE_2A_MANIFEST)).digest("hex")).toBe(
      OFFICE_2A_CATALOGUE,
    );
    expect(
      git("show", `${OFFICE_2A_MERGE}:packages/engine/src/gm-wait-catalogue-current.ts`).join("\n"),
    ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${OFFICE_2A_CATALOGUE}"`);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
      expect.arrayContaining([OFFICE_2A_PREVIOUS_CATALOGUE, OFFICE_2A_CATALOGUE]),
    );
  });

  it("gains one kind and one rule, and only this package's source files move", () => {
    const before = manifest(OFFICE_2A_PREVIOUS_CATALOGUE);
    const after = manifest(OFFICE_2A_CATALOGUE);
    const ids = (m: typeof before) => m.kinds.map((k) => k.id);
    expect(ids(after).filter((id) => !ids(before).includes(id))).toEqual([...OFFICE_2A_KIND_IDS]);
    expect(ids(before).filter((id) => !ids(after).includes(id))).toEqual([]);
    const rules = (m: typeof before) => m.rules.map((r) => r.rule_id);
    expect(rules(after).filter((id) => !rules(before).includes(id))).toHaveLength(1);
    expect(rules(before).filter((id) => !rules(after).includes(id))).toEqual([]);
    const files = (m: typeof before) =>
      new Map(m.policy.source_policy.files.map((f) => [f.path, f.sha256]));
    const old = files(before);
    const now = files(after);
    expect([...old.keys()].filter((path) => !now.has(path))).toEqual([]);
    for (const [path, sha] of now)
      if (old.get(path) !== sha) expect(OFFICE_2A_PRODUCTION_PATHS, path).toContain(path);
  });
});

it("the new kind withholds under a sunset, and its historical verification is named last in the checkpoint identity", () => {
  for (const kind of OFFICE_2A_KIND_IDS)
    expect(sunsetPolicyOf(kind)?.policy, kind).toBe("UNREVIEWED_BLOCK");
  expect(
    canonicalAdmission.checkpointVerifierId!.endsWith(
      FORCE_2C_CHECKPOINT_SEGMENT + OFFICE_2A_CHECKPOINT_SEGMENT + ARRIVE_LOOK_1_CHECKPOINT_SUFFIX,
    ),
  ).toBe(true);
});

it("the change module uses what founding alone is allowed for exactly that", () => {
  const text = readFileSync("packages/engine/src/gip/office-change.ts", "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
  expect(text.match(OFFICE_2A_ALLOWED.bodyRef)).toEqual([
    "decision_body_ref: office.decision_body_ref",
    "act.decision_body_ref !== undefined",
    "decision_body_ref: act.decision_body_ref",
  ]);
  expect(text.match(OFFICE_2A_ALLOWED.foundedFields)).toEqual([
    "competence_scope: act.competence_scope",
    "powers: act.powers",
    "duties: act.duties",
  ]);
  // and none of them is named anywhere else
  expect(
    text.replace(OFFICE_2A_ALLOWED.bodyRef, "").replace(OFFICE_2A_ALLOWED.foundedFields, ""),
  ).not.toMatch(/\bdecision_body_ref\b|\.(competence_scope|powers|duties)\b/);
});
