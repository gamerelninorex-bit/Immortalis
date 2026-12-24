import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALL_FACT_KINDS } from "@immortalis/engine";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import {
  GM_WAIT_CATALOGUE_CURRENT_SHA256,
  GM_WAIT_CATALOGUE_RETAINED_SHA256,
} from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { sunsetPolicyOf } from "../../packages/engine/src/initial-setup/sunset-guard.ts";
import {
  BOOTSTRAP_SUNSET_POLICY_FORCE_1A,
  BOOTSTRAP_SUNSET_POLICY_GM_WAIT_V1,
  FORCE_SUNSET_POLICY_DELTA,
} from "../../packages/engine/src/initial-setup/sunset-policy.ts";
import {
  FORCE_1A_BASE,
  FORCE_1A_CATALOGUE,
  FORCE_1A_CHANGED_SOURCE_PATHS,
  FORCE_1A_DOCUMENT_PATHS,
  FORCE_1A_KIND_IDS,
  FORCE_1A_MANIFEST,
  FORCE_1A_NEW_SOURCE_PATHS,
  FORCE_1A_NEW_TEST_PATHS,
  FORCE_1A_PREVIOUS_CATALOGUE,
  FORCE_1A_PRODUCTION_PATHS,
  FORCE_1A_RETAINED_TEST_PATHS,
  withoutForce1aKinds,
} from "../support/force-1a-scoped-deltas.ts";
import {
  FORCE_2A_BASE,
  FORCE_2A_CATALOGUE,
  FORCE_2A_MANIFEST,
  withoutForce2aKinds,
} from "../support/force-2a-scoped-deltas.ts";

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);
/** FORCE-1a's own accepted commits: its base to its merge, which is FORCE-2a's base. What came after is policed live by force-2a-scope.test.ts. */
const RANGE = [FORCE_1A_BASE, FORCE_2A_BASE];
const directory = "packages/engine/gm-wait-catalogue/manifests";
const manifest = (digest: string) =>
  GmWaitCatalogueManifestV2Schema.parse(
    JSON.parse(readFileSync(`${directory}/${digest}.json`, "utf8")),
  );

describe("FORCE-1a scope", () => {
  it("owns only its declared paths and stays within the adopted limit of 2,300 added production lines", () => {
    const paths = git("diff", "--name-status", "--no-renames", ...RANGE);
    expect(paths.sort()).toEqual(
      [
        ...[
          ...FORCE_1A_CHANGED_SOURCE_PATHS,
          ...FORCE_1A_DOCUMENT_PATHS,
          ...FORCE_1A_RETAINED_TEST_PATHS,
        ].map((path) => `M\t${path}`),
        ...[...FORCE_1A_NEW_SOURCE_PATHS, ...FORCE_1A_NEW_TEST_PATHS].map((path) => `A\t${path}`),
      ].sort(),
    );
    const added = git("diff", "--numstat", ...RANGE, "--", ...FORCE_1A_PRODUCTION_PATHS)
      .map((row) => Number(row.split("\t")[0]))
      .reduce((sum, n) => sum + n, 0);
    // the brief's 2,000, raised to 2,300 for corrections only by the Sovereign's order on issue #224; the build itself was finished under 2,000
    expect(added).toBeLessThanOrEqual(2300);
  });

  it("changes the three files the brief did not list by exactly the lines the Sovereign approved (issue #224, PR #226)", () => {
    const change = (path: string) =>
      git("diff", "--unified=0", ...RANGE, "--", path).filter(
        (line) => /^[+-]/.test(line) && !/^(?:\+\+\+|---) /.test(line),
      );
    expect(change("packages/operator/src/confirmation.ts")).toEqual(['+  | "change-formation"']);
    expect(change("packages/engine/src/population/p5-q13-accounting.ts")).toEqual([
      "+  type PopulationCommitmentRegister,",
      '-export type Q13CarrierRole = "PRIMARY_CARRIER" | "DERIVED_FROM_LEDGERS" | "PC_OWN_FACT";',
      "+export type Q13CarrierRole =",
      '+  "PRIMARY_CARRIER" | "DERIVED_FROM_LEDGERS" | "CLAIM_ON_LEDGER_UNITS" | "PC_OWN_FACT";',
      "+  // FORCE-1a: which named ledger units are claimed for a formation; it holds no residence, presence, burden or count and adds no person",
      "+  population_commitment: {",
      '+    role: "CLAIM_ON_LEDGER_UNITS",',
      "+    identity: (_key, ids, value) =>",
      "+      ids[0] === (value as PopulationCommitmentRegister).ledger_id",
      "+        ? null",
      "+        : `${KEY_PAYLOAD} (ledger_id)`,",
      "+  },",
    ]);
    // one registration; the other lines are the file's own account of which providers it registers
    const gateway = change("packages/protocol/src/pc-transfer-advance.ts");
    expect(gateway.filter((line) => !/^[+-] \* /.test(line))).toEqual([
      "+  populationStageProvider,",
      "+    populationStageProvider,",
    ]);
    expect(gateway).toHaveLength(9);
  });

  it("adds exactly two kinds, last in registry order, and leaves every earlier kind as it was", () => {
    const kinds = withoutForce2aKinds(ALL_FACT_KINDS);
    expect(kinds.slice(-2).map((k) => k.id)).toEqual([...FORCE_1A_KIND_IDS]);
    expect(withoutForce1aKinds(kinds)).toHaveLength(kinds.length - 2);
  });

  it("gives both kinds a withholding sunset row and changes no earlier row", () => {
    expect(FORCE_SUNSET_POLICY_DELTA.map((r) => [r.kind, r.policy])).toEqual(
      FORCE_1A_KIND_IDS.map((kind) => [kind, "UNREVIEWED_BLOCK"]),
    );
    expect(BOOTSTRAP_SUNSET_POLICY_FORCE_1A).toEqual([
      ...BOOTSTRAP_SUNSET_POLICY_GM_WAIT_V1,
      ...FORCE_SUNSET_POLICY_DELTA,
    ]);
    for (const kind of FORCE_1A_KIND_IDS)
      expect(sunsetPolicyOf(kind)?.policy).toBe("UNREVIEWED_BLOCK");
  });
});

describe("FORCE-1a catalogue", () => {
  it("retains every earlier manifest byte for byte and adds exactly one, the current one", () => {
    const prior = git("ls-tree", "-r", "--name-only", FORCE_1A_BASE, directory);
    expect(
      readdirSync(directory)
        .map((name) => `${directory}/${name}`)
        .sort(),
    ).toEqual([...prior, FORCE_1A_MANIFEST, FORCE_2A_MANIFEST].sort());
    expect(
      git("diff", "--name-only", "--diff-filter=DMRT", FORCE_1A_BASE, "--", directory),
    ).toEqual([]);
    expect(createHash("sha256").update(readFileSync(FORCE_1A_MANIFEST)).digest("hex")).toBe(
      FORCE_1A_CATALOGUE,
    );
    expect(
      git("show", `${FORCE_2A_BASE}:packages/engine/src/gm-wait-catalogue-current.ts`).join("\n"),
    ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${FORCE_1A_CATALOGUE}"`);
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(FORCE_2A_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
      expect.arrayContaining([FORCE_1A_PREVIOUS_CATALOGUE, FORCE_1A_CATALOGUE]),
    );
  });

  it("changes only this slice's source fingerprints, kinds, owner and rules, and declares both kinds UNDECLARED", () => {
    const before = manifest(FORCE_1A_PREVIOUS_CATALOGUE);
    const after = manifest(FORCE_1A_CATALOGUE);
    const old = new Map(before.policy.source_policy.files.map((f) => [f.path, f.sha256]));
    for (const { path, sha256 } of after.policy.source_policy.files)
      if (old.get(path) !== sha256) expect(FORCE_1A_PRODUCTION_PATHS, path).toContain(path);
    const now = new Set(after.policy.source_policy.files.map((f) => f.path));
    expect([...old.keys()].filter((path) => !now.has(path))).toEqual([]);

    const isNew = (id: string) => (FORCE_1A_KIND_IDS as readonly string[]).includes(id);
    expect(after.kinds.filter(({ id }) => !isNew(id))).toEqual(before.kinds);
    expect(
      after.kinds.filter(({ id }) => isNew(id)).map((k) => [k.id, k.owner, k.facet, k.disposition]),
    ).toEqual([
      ["military_formation", "military", "military_formation", "UNDECLARED"],
      ["population_commitment", "population", "population_commitment", "UNDECLARED"],
    ]);
    // the recorded history identity does not move: no committed campaign is re-judged under another name
    expect(after.policy.historical_verification.canonical_id).toBe(
      before.policy.historical_verification.canonical_id,
    );
  });
});
