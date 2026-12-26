import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALL_FACT_KINDS } from "@immortalis/engine";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { sunsetPolicyOf } from "../../packages/engine/src/initial-setup/sunset-guard.ts";
import {
  BOOTSTRAP_SUNSET_POLICY_E_OWNER_V2,
  BOOTSTRAP_SUNSET_POLICY_FORCE_2A,
  FORCE_LOSS_SUNSET_POLICY_DELTA,
} from "../../packages/engine/src/initial-setup/sunset-policy.ts";
import {
  FORCE_2A_BASE,
  FORCE_2A_CATALOGUE,
  FORCE_2A_CHANGED_SOURCE_PATHS,
  FORCE_2A_DOCUMENT_PATHS,
  FORCE_2A_KIND_IDS,
  FORCE_2A_MANIFEST,
  FORCE_2A_MERGE,
  FORCE_2A_NEW_SOURCE_PATHS,
  FORCE_2A_NEW_TEST_PATHS,
  FORCE_2A_PREVIOUS_CATALOGUE,
  FORCE_2A_PRODUCTION_PATHS,
  FORCE_2A_RETAINED_TEST_PATHS,
  withoutForce2aKinds,
} from "../support/force-2a-scoped-deltas.ts";
import { withoutOffice1Kinds } from "../support/office-1-scoped-deltas.ts";
import { withoutOffice2aKinds } from "../support/office-2a-scoped-deltas.ts";

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);
const directory = "packages/engine/gm-wait-catalogue/manifests";
const manifest = (digest: string) =>
  GmWaitCatalogueManifestV2Schema.parse(
    JSON.parse(readFileSync(`${directory}/${digest}.json`, "utf8")),
  );

/** Brief section 8: every production path this slice may touch, written out from the brief. */
const LISTED = [
  /^packages\/contracts\/src\/(military-loss|military|index)\.ts$/,
  /^packages\/engine\/src\/military\/[a-z]+\.ts$/,
  /^packages\/engine\/src\/population\/(commitment|p5-q13-accounting)\.ts$/,
  /^packages\/engine\/src\/(owners\/(registry|admission)|pc-collection\/admission|economy\/admission|index)\.ts$/,
  /^packages\/engine\/src\/initial-setup\/sunset-(policy|guard)\.ts$/,
  /^packages\/operator\/src\/(military|cli|initial-local-demand)\.ts$/,
  /^packages\/protocol\/src\/pc-transfer-advance\.ts$/,
];

// P1 froze the catalogue custody at this slice's own merge into `main`, as #237 had frozen the path list
describe("FORCE-2a scope", () => {
  it("owns only its declared paths, all of them the brief's, within its limit of 2,000 added production lines", () => {
    // frozen at this slice's own merge, as the V2 landing froze FORCE-1a's list: any later edit would break a comparison with the live tree
    const paths = git("diff", "--name-status", "--no-renames", FORCE_2A_BASE, FORCE_2A_MERGE);
    expect(paths.sort()).toEqual(
      [
        ...[
          ...FORCE_2A_CHANGED_SOURCE_PATHS,
          ...FORCE_2A_DOCUMENT_PATHS,
          ...FORCE_2A_RETAINED_TEST_PATHS,
        ].map((path) => `M\t${path}`),
        ...[...FORCE_2A_NEW_SOURCE_PATHS, ...FORCE_2A_NEW_TEST_PATHS].map((path) => `A\t${path}`),
      ].sort(),
    );
    for (const path of FORCE_2A_PRODUCTION_PATHS)
      expect(
        LISTED.some((listed) => listed.test(path)),
        path,
      ).toBe(true);
    const added = git(
      "diff",
      "--numstat",
      FORCE_2A_BASE,
      FORCE_2A_MERGE,
      "--",
      ...FORCE_2A_PRODUCTION_PATHS,
    )
      .map((row) => Number(row.split("\t")[0]))
      .reduce((sum, n) => sum + n, 0);
    expect(added).toBeLessThan(2000);
  });

  it("adds exactly two kinds, last in registry order, and leaves every earlier kind as it was", () => {
    // frozen at this slice's own merge: its retained manifest counts the kinds registered then, and every later slice appends after them,
    // except OFFICE-1 and OFFICE-2a, whose one kind each stands with GIP's own and is set aside first
    const registered = manifest(FORCE_2A_CATALOGUE).kinds.map((k) => k.id);
    const kinds = withoutOffice1Kinds(withoutOffice2aKinds(ALL_FACT_KINDS)).slice(
      0,
      registered.length,
    );
    expect(kinds.map((k) => k.id).sort()).toEqual([...registered].sort());
    expect(kinds.slice(-2).map((k) => k.id)).toEqual([...FORCE_2A_KIND_IDS]);
    expect(withoutForce2aKinds(kinds)).toHaveLength(kinds.length - 2);
  });

  it("gives both kinds a withholding sunset row and changes no earlier row", () => {
    expect(FORCE_LOSS_SUNSET_POLICY_DELTA.map((r) => [r.kind, r.policy])).toEqual(
      FORCE_2A_KIND_IDS.map((kind) => [kind, "UNREVIEWED_BLOCK"]),
    );
    expect(BOOTSTRAP_SUNSET_POLICY_FORCE_2A).toEqual([
      ...BOOTSTRAP_SUNSET_POLICY_E_OWNER_V2,
      ...FORCE_LOSS_SUNSET_POLICY_DELTA,
    ]);
    for (const kind of FORCE_2A_KIND_IDS)
      expect(sunsetPolicyOf(kind)?.policy).toBe("UNREVIEWED_BLOCK");
  });
});

describe("FORCE-2a catalogue", () => {
  it("retains every earlier manifest byte for byte and adds exactly one, the current one", () => {
    const prior = git("ls-tree", "-r", "--name-only", FORCE_2A_BASE, directory);
    expect(git("ls-tree", "-r", "--name-only", FORCE_2A_MERGE, directory).sort()).toEqual(
      [...prior, FORCE_2A_MANIFEST].sort(),
    );
    expect(
      git(
        "diff",
        "--name-only",
        "--diff-filter=DMRT",
        FORCE_2A_BASE,
        FORCE_2A_MERGE,
        "--",
        directory,
      ),
    ).toEqual([]);
    expect(createHash("sha256").update(readFileSync(FORCE_2A_MANIFEST)).digest("hex")).toBe(
      FORCE_2A_CATALOGUE,
    );
    expect(
      git("show", `${FORCE_2A_MERGE}:packages/engine/src/gm-wait-catalogue-current.ts`).join("\n"),
    ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${FORCE_2A_CATALOGUE}"`);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
      expect.arrayContaining([FORCE_2A_PREVIOUS_CATALOGUE, FORCE_2A_CATALOGUE]),
    );
  });

  it("changes only this slice's source fingerprints, kinds, owner and rule, and declares both kinds UNDECLARED", () => {
    const before = manifest(FORCE_2A_PREVIOUS_CATALOGUE);
    const after = manifest(FORCE_2A_CATALOGUE);
    const old = new Map(before.policy.source_policy.files.map((f) => [f.path, f.sha256]));
    for (const { path, sha256 } of after.policy.source_policy.files)
      if (old.get(path) !== sha256) expect(FORCE_2A_PRODUCTION_PATHS, path).toContain(path);
    const now = new Set(after.policy.source_policy.files.map((f) => f.path));
    expect([...old.keys()].filter((path) => !now.has(path))).toEqual([]);

    const isNew = (id: string) => (FORCE_2A_KIND_IDS as readonly string[]).includes(id);
    expect(after.kinds.filter(({ id }) => !isNew(id))).toEqual(before.kinds);
    expect(
      after.kinds.filter(({ id }) => isNew(id)).map((k) => [k.id, k.owner, k.facet, k.disposition]),
    ).toEqual([
      ["military_force_events", "military", "military_loss", "UNDECLARED"],
      ["military_loss_register", "military", "military_loss", "UNDECLARED"],
    ]);
    // the recorded history identity does not move: no committed campaign is re-judged under another name
    expect(after.policy.historical_verification.canonical_id).toBe(
      before.policy.historical_verification.canonical_id,
    );
  });
});
