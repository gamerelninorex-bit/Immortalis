/**
 * OFFICE-1 scope guard (issue #238; brief revision 2 sections 8 and 9). The exact path list and the production-line limit from the
 * base OFFICE-1 was built on, and catalogue custody: what this package adds to the composed identity, and nothing else.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { sunsetPolicyOf } from "../../packages/engine/src/initial-setup/sunset-guard.ts";
import { canonicalAdmission } from "../../packages/engine/src/owners/admission.ts";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  OFFICE_1_BASE,
  OFFICE_1_CATALOGUE,
  OFFICE_1_CHECKPOINT_SEGMENT,
  OFFICE_1_CHANGED_SOURCE_PATHS,
  OFFICE_1_DOCUMENT_PATHS,
  OFFICE_1_KIND_IDS,
  OFFICE_1_MANIFEST,
  OFFICE_1_MERGE,
  OFFICE_1_NEW_PRODUCTION_PATHS,
  OFFICE_1_NEW_SOURCE_PATHS,
  OFFICE_1_NEW_TEST_PATHS,
  OFFICE_1_PREVIOUS_CATALOGUE,
  OFFICE_1_PRODUCTION_PATHS,
  OFFICE_1_RETAINED_TEST_PATHS,
} from "../support/office-1-scoped-deltas.ts";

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

it("OFFICE-1 owns exactly its declared paths and stays under its production-line stop", () => {
  // FORCE-2c froze this package's path list, limit and catalogue custody at its own merge into `main`
  const paths = git("diff", "--name-status", "--no-renames", OFFICE_1_BASE, OFFICE_1_MERGE);
  expect(paths.sort()).toEqual(
    [
      ...[...OFFICE_1_CHANGED_SOURCE_PATHS, ...OFFICE_1_RETAINED_TEST_PATHS].map((p) => `M\t${p}`),
      ...[...OFFICE_1_NEW_SOURCE_PATHS, ...OFFICE_1_NEW_TEST_PATHS, ...OFFICE_1_DOCUMENT_PATHS].map(
        (p) => `A\t${p}`,
      ),
    ].sort(),
  );
  // its three new files are counted whole: every line of them was added
  const added = git(
    "diff",
    "--numstat",
    OFFICE_1_BASE,
    OFFICE_1_MERGE,
    "--",
    ...OFFICE_1_PRODUCTION_PATHS,
  )
    .map((row) => Number(row.split("\t")[0]))
    .reduce((sum, n) => sum + n, 0);
  expect(added).toBeLessThan(1300);
  expect(OFFICE_1_NEW_PRODUCTION_PATHS.length).toBe(3);
  expect(OFFICE_1_PRODUCTION_PATHS.length).toBe(17);
});

it("every earlier manifest is byte-identical and exactly one is added, the current one", () => {
  const prior = git("ls-tree", "-r", "--name-only", OFFICE_1_BASE, directory);
  expect(git("ls-tree", "-r", "--name-only", OFFICE_1_MERGE, directory).sort()).toEqual(
    [...prior, OFFICE_1_MANIFEST].sort(),
  );
  expect(
    git(
      "diff",
      "--name-only",
      "--diff-filter=DMRT",
      OFFICE_1_BASE,
      OFFICE_1_MERGE,
      "--",
      directory,
    ),
  ).toEqual([]);
  expect(createHash("sha256").update(readFileSync(OFFICE_1_MANIFEST)).digest("hex")).toBe(
    OFFICE_1_CATALOGUE,
  );
  expect(
    git("show", `${OFFICE_1_MERGE}:packages/engine/src/gm-wait-catalogue-current.ts`).join("\n"),
  ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${OFFICE_1_CATALOGUE}"`);
  expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
    expect.arrayContaining([OFFICE_1_PREVIOUS_CATALOGUE, OFFICE_1_CATALOGUE]),
  );
});

it("the composed identity gains one kind and one rule, and only OFFICE-1's source files move", () => {
  const before = manifest(OFFICE_1_PREVIOUS_CATALOGUE);
  const after = manifest(OFFICE_1_CATALOGUE);
  const ids = (m: typeof before) => m.kinds.map((k) => k.id);
  expect(ids(after).filter((id) => !ids(before).includes(id))).toEqual([...OFFICE_1_KIND_IDS]);
  expect(ids(before).filter((id) => !ids(after).includes(id))).toEqual([]);
  const rules = (m: typeof before) => m.rules.map((r) => r.rule_id);
  expect(rules(after).filter((id) => !rules(before).includes(id))).toHaveLength(1);
  expect(rules(before).filter((id) => !rules(after).includes(id))).toEqual([]);
  const moved = (m: typeof before) =>
    new Map(m.policy.source_policy.files.map((f) => [f.path, f.sha256]));
  const old = moved(before);
  const now = moved(after);
  expect([...old.keys()].filter((path) => !now.has(path))).toEqual([]);
  for (const [path, sha] of now)
    if (old.get(path) !== sha) expect(OFFICE_1_PRODUCTION_PATHS, path).toContain(path);
});

it("the change module uses each thing it is alone allowed for exactly that purpose", () => {
  const text = readFileSync("packages/engine/src/gip/office-change.ts", "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
  // the player character is read by exact key, to refuse and to pin; no key is built from a holder reference but the PC's own
  expect(text).toMatch(/state\.facts\.get\(PLAYER_CHARACTER_BINDING_KEY\)/);
  expect(text.match(/\w+Key\((ref|incoming|outgoing|\w+\.holder_ref)\)/g)).toEqual([
    "pcExistenceContractKey(ref)",
  ]);
  expect(text).toMatch(/state\.facts\.has\(pcExistenceContractKey\(ref\)\)/);
  // the Charter is read at its one exact key; the only membership tests are against two fixed lists
  expect(text).toMatch(/state\.facts\.get\(workshopCharterKey\(state\.campaign_id\)\)/);
  expect(text.match(/\.includes\([^)]*\)/g)).toEqual([
    ".includes(value.institution_id)",
    ".includes(office.key)",
  ]);
  expect(text).not.toMatch(/listFacts|\.entries\(|\.values\(|\bfor \(|\.startsWith\(/);
});

it("the new kind withholds under a sunset, and its historical verification is named after FORCE-2b's in the checkpoint identity", () => {
  for (const kind of OFFICE_1_KIND_IDS)
    expect(sunsetPolicyOf(kind)?.policy, kind).toBe("UNREVIEWED_BLOCK");
  expect(canonicalAdmission.checkpointVerifierId).toContain(
    `+FORCE-2B-CAPTURE-CUSTODY-V1${OFFICE_1_CHECKPOINT_SEGMENT}`,
  );
});
