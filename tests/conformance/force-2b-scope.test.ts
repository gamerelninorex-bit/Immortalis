import { ARRIVE_LOOK_1_CHECKPOINT_SUFFIX } from "../support/arrive-look-1-scoped-deltas.ts";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALL_FACT_KINDS, canonicalAdmission } from "@immortalis/engine";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { sunsetPolicyOf } from "../../packages/engine/src/initial-setup/sunset-guard.ts";
import {
  BOOTSTRAP_SUNSET_POLICY_FORCE_2A,
  BOOTSTRAP_SUNSET_POLICY_FORCE_2B,
  FORCE_CAPTURE_SUNSET_POLICY_DELTA,
} from "../../packages/engine/src/initial-setup/sunset-policy.ts";
import { FORCE_2A_CHECKPOINT_SEGMENT } from "../support/force-2a-scoped-deltas.ts";
import {
  FORCE_2B_BASE,
  FORCE_2B_CATALOGUE,
  FORCE_2B_CHANGED_SOURCE_PATHS,
  FORCE_2B_CHECKPOINT_SEGMENT,
  FORCE_2B_DOCUMENT_PATHS,
  FORCE_2B_KIND_IDS,
  FORCE_2B_MANIFEST,
  FORCE_2B_MERGE,
  FORCE_2B_NEW_SOURCE_PATHS,
  FORCE_2B_NEW_TEST_PATHS,
  FORCE_2B_PREVIOUS_CATALOGUE,
  FORCE_2B_PRODUCTION_PATHS,
  FORCE_2B_RETAINED_TEST_PATHS,
  withoutForce2bKinds,
} from "../support/force-2b-scoped-deltas.ts";
import { FORCE_2C_CHECKPOINT_SEGMENT } from "../support/force-2c-scoped-deltas.ts";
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

/** Brief revision 2, section 8: every production path this slice may touch, written out from the brief. */
const LISTED = [
  /^packages\/contracts\/src\/(military-capture|person-custody|index)\.ts$/,
  /^packages\/engine\/src\/military\/(capture|adapter|admission|read|loss)\.ts$/,
  /^packages\/engine\/src\/world\/person-custody\.ts$/,
  /^packages\/engine\/src\/population\/commitment\.ts$/,
  /^packages\/engine\/src\/(owners\/(registry|admission)|pc-collection\/admission|index)\.ts$/,
  /^packages\/engine\/src\/initial-setup\/sunset-(policy|guard)\.ts$/,
  /^packages\/operator\/src\/(military|cli)\.ts$/,
];

describe("FORCE-2b scope", () => {
  it("owns only its declared paths, all of them the brief's, within its limit of 2,000 added production lines", () => {
    // OFFICE-1 froze this slice's path list, limit and catalogue custody at its own merge into `main`
    const paths = git("diff", "--name-status", "--no-renames", FORCE_2B_BASE, FORCE_2B_MERGE);
    expect(paths.sort()).toEqual(
      [
        ...[
          ...FORCE_2B_CHANGED_SOURCE_PATHS,
          ...FORCE_2B_DOCUMENT_PATHS,
          ...FORCE_2B_RETAINED_TEST_PATHS,
        ].map((path) => `M\t${path}`),
        ...[...FORCE_2B_NEW_SOURCE_PATHS, ...FORCE_2B_NEW_TEST_PATHS].map((path) => `A\t${path}`),
      ].sort(),
    );
    for (const path of FORCE_2B_PRODUCTION_PATHS)
      expect(
        LISTED.some((listed) => listed.test(path)),
        path,
      ).toBe(true);
    const added = git(
      "diff",
      "--numstat",
      FORCE_2B_BASE,
      FORCE_2B_MERGE,
      "--",
      ...FORCE_2B_PRODUCTION_PATHS,
    )
      .map((row) => Number(row.split("\t")[0]))
      .reduce((sum, n) => sum + n, 0);
    expect(added).toBeLessThan(2000);
  });

  it("adds exactly two kinds, last in registry order, and leaves every earlier kind as it was", () => {
    expect(ALL_FACT_KINDS.slice(-2).map((k) => k.id)).toEqual([...FORCE_2B_KIND_IDS]);
    expect(withoutForce2bKinds(ALL_FACT_KINDS)).toHaveLength(ALL_FACT_KINDS.length - 2);
  });

  it("gives both kinds a withholding sunset row and changes no earlier row", () => {
    expect(FORCE_CAPTURE_SUNSET_POLICY_DELTA.map((r) => [r.kind, r.policy])).toEqual(
      FORCE_2B_KIND_IDS.map((kind) => [kind, "UNREVIEWED_BLOCK"]),
    );
    expect(BOOTSTRAP_SUNSET_POLICY_FORCE_2B).toEqual([
      ...BOOTSTRAP_SUNSET_POLICY_FORCE_2A,
      ...FORCE_CAPTURE_SUNSET_POLICY_DELTA,
    ]);
    for (const row of BOOTSTRAP_SUNSET_POLICY_FORCE_2B) expect(sunsetPolicyOf(row.kind)).toBe(row);
  });

  it("appends exactly one segment to the checkpoint identity, last, and moves no other part of it", () => {
    const id = canonicalAdmission.checkpointVerifierId!;
    // only OFFICE-1 and then FORCE-2c, the later slices, appended a segment after this one
    expect(
      id.endsWith(
        FORCE_2A_CHECKPOINT_SEGMENT +
          FORCE_2B_CHECKPOINT_SEGMENT +
          OFFICE_1_CHECKPOINT_SEGMENT +
          FORCE_2C_CHECKPOINT_SEGMENT +
          OFFICE_2A_CHECKPOINT_SEGMENT +
          ARRIVE_LOOK_1_CHECKPOINT_SUFFIX,
      ),
    ).toBe(true);
    expect(id.split(FORCE_2B_CHECKPOINT_SEGMENT)).toHaveLength(2);
    expect(canonicalAdmission.historyVerificationId).not.toContain("FORCE-2B");
  });
});

describe("FORCE-2b catalogue", () => {
  it("retains every earlier manifest byte for byte and adds exactly one, the current one", () => {
    const prior = git("ls-tree", "-r", "--name-only", FORCE_2B_BASE, directory);
    expect(git("ls-tree", "-r", "--name-only", FORCE_2B_MERGE, directory).sort()).toEqual(
      [...prior, FORCE_2B_MANIFEST].sort(),
    );
    expect(
      git(
        "diff",
        "--name-only",
        "--diff-filter=DMRT",
        FORCE_2B_BASE,
        FORCE_2B_MERGE,
        "--",
        directory,
      ),
    ).toEqual([]);
    expect(createHash("sha256").update(readFileSync(FORCE_2B_MANIFEST)).digest("hex")).toBe(
      FORCE_2B_CATALOGUE,
    );
    expect(
      git("show", `${FORCE_2B_MERGE}:packages/engine/src/gm-wait-catalogue-current.ts`).join("\n"),
    ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${FORCE_2B_CATALOGUE}"`);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
      expect.arrayContaining([FORCE_2B_PREVIOUS_CATALOGUE, FORCE_2B_CATALOGUE]),
    );
  });

  it("changes only this slice's source fingerprints, kinds and rules, and declares both kinds UNDECLARED", () => {
    const before = manifest(FORCE_2B_PREVIOUS_CATALOGUE);
    const after = manifest(FORCE_2B_CATALOGUE);
    const old = new Map(before.policy.source_policy.files.map((f) => [f.path, f.sha256]));
    for (const { path, sha256 } of after.policy.source_policy.files)
      if (old.get(path) !== sha256) expect(FORCE_2B_PRODUCTION_PATHS, path).toContain(path);
    const now = new Set(after.policy.source_policy.files.map((f) => f.path));
    expect([...old.keys()].filter((path) => !now.has(path))).toEqual([]);

    const isNew = (id: string) => (FORCE_2B_KIND_IDS as readonly string[]).includes(id);
    expect(after.kinds.filter(({ id }) => !isNew(id))).toEqual(before.kinds);
    expect(
      after.kinds.filter(({ id }) => isNew(id)).map((k) => [k.id, k.owner, k.facet, k.disposition]),
    ).toEqual([
      ["military_capture_events", "military", "military_capture", "UNDECLARED"],
      ["world_person_custody", "world_state", "world_person_custody", "UNDECLARED"],
    ]);
    // the recorded history identity does not move: no committed campaign is re-judged under another name
    expect(after.policy.historical_verification.canonical_id).toBe(
      before.policy.historical_verification.canonical_id,
    );
  });
});
