import { ARRIVE_LOOK_1_CHECKPOINT_SUFFIX } from "../support/arrive-look-1-scoped-deltas.ts";
/**
 * E-O2 scope guard. Case 13 (the successor sunset table as literals; the V1 segment and the recorded history identity unmoved),
 * the slice's exact path list and production budget from the base it was built from, and catalogue custody. The V2 landing
 * froze the path list, the budget and the catalogue custody at the E-O2 head.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  ALL_FACT_KINDS,
  policyCoverageViolations,
  sha256Canonical,
  sunsetPolicyOf,
} from "@immortalis/engine";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { GM_WAIT_CATALOGUE_RETAINED_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  BOOTSTRAP_SUNSET_POLICY_SETUP_ACQUISITION_V1,
  BOOTSTRAP_SUNSET_POLICY_SETUP_RECOGNITION_V1,
} from "../../packages/engine/src/initial-setup/sunset-policy.ts";
import {
  canonicalAdmission,
  E_OWNER_V2_CHECKPOINT_SEGMENT as LIVE_SEGMENT,
  T_ACT2_V1_CHECKPOINT_SEGMENT,
} from "../../packages/engine/src/owners/admission.ts";
import { preDevelopmentKinds } from "../support/act-1a1-predecessor.ts";
import { E_O1B_CATALOGUE, E_O1B_MANIFEST } from "../support/e-o1b-scoped-deltas.ts";
import {
  E_O2_BASE,
  E_O2_CATALOGUE,
  E_O2_CHANGED_SOURCE_PATHS,
  E_OWNER_V2_CHECKPOINT_SEGMENT,
  E_O2_MANIFEST,
  E_O2_NEW_SOURCE_PATHS,
  E_O2_NEW_TEST_PATHS,
  E_O2_PRODUCTION_PATHS,
  E_O2_RETAINED_TEST_PATHS,
  E_O2_TEST_PATHS,
} from "../support/e-o2-scoped-deltas.ts";
import { FORCE_1A_CHECKPOINT_SEGMENT } from "../support/force-1a-scoped-deltas.ts";
import { FORCE_2A_CHECKPOINT_SEGMENT } from "../support/force-2a-scoped-deltas.ts";
import { FORCE_2B_CHECKPOINT_SEGMENT } from "../support/force-2b-scoped-deltas.ts";
import { FORCE_2C_CHECKPOINT_SEGMENT } from "../support/force-2c-scoped-deltas.ts";
import { OFFICE_1_CHECKPOINT_SEGMENT } from "../support/office-1-scoped-deltas.ts";
import { OFFICE_2A_CHECKPOINT_SEGMENT } from "../support/office-2a-scoped-deltas.ts";
import { V2_LANDING_E_O2_HEAD } from "../support/v2-landing-scoped-deltas.ts";

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  })
    .split("\n")
    .filter(Boolean);
const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");

const EFFECT =
  "No direct new non-PC presence/rights assertion from this kind alone. All existing owner, standing, scope, foreign-engagement, conservation, timing and due-event checks remain effective; actual adverse outcomes still withhold.";
const ROW = {
  kind: "world_setup_place_correspondence",
  policy: "OWNER_CHECKS_ONLY",
  effect: EFFECT,
};
const EARLIER = ["epistemic_setup_acquisition", "epistemic_setup_earned_place"];

it("case 13: the successor table is E-O1b's rows plus exactly the correspondence, the outcome row unchanged", () => {
  expect(BOOTSTRAP_SUNSET_POLICY_SETUP_ACQUISITION_V1).toHaveLength(127);
  expect(BOOTSTRAP_SUNSET_POLICY_SETUP_RECOGNITION_V1).toEqual([
    ...BOOTSTRAP_SUNSET_POLICY_SETUP_ACQUISITION_V1,
    ROW,
  ]);
  // the guard answers from the successor table
  expect(sunsetPolicyOf(ROW.kind)).toEqual(ROW);
  expect(sunsetPolicyOf("epistemic_setup_earned_place")).toEqual({
    kind: "epistemic_setup_earned_place",
    policy: "OWNER_CHECKS_ONLY",
    effect: EFFECT,
  });
  expect(ALL_FACT_KINDS.map((k) => k.id)).toContain(ROW.kind);
  const covered = [...preDevelopmentKinds(ALL_FACT_KINDS).map((k) => k.id), ...EARLIER, ROW.kind];
  expect(
    policyCoverageViolations(
      BOOTSTRAP_SUNSET_POLICY_SETUP_RECOGNITION_V1,
      covered,
      Object.fromEntries(
        BOOTSTRAP_SUNSET_POLICY_SETUP_RECOGNITION_V1.map((r) => [r.kind, r.policy]),
      ),
    ),
  ).toEqual([]);
});

it("case 13: the setup segment follows FORCE-1a's; the V1 segment and the recorded history identity do not move", () => {
  expect(LIVE_SEGMENT).toBe("+T-ACT2-E-OWNER-HISTORY-V2");
  expect(E_OWNER_V2_CHECKPOINT_SEGMENT).toBe(LIVE_SEGMENT);
  expect(T_ACT2_V1_CHECKPOINT_SEGMENT).toBe("+T-ACT2-A3-D1-A2-B1-HISTORY-V1");
  // FORCE-2a, FORCE-2b, OFFICE-1 and then FORCE-2c, the later slices, each appended their own segment, in that order
  const parts = canonicalAdmission
    .checkpointVerifierId!.replace(
      FORCE_2A_CHECKPOINT_SEGMENT +
        FORCE_2B_CHECKPOINT_SEGMENT +
        OFFICE_1_CHECKPOINT_SEGMENT +
        FORCE_2C_CHECKPOINT_SEGMENT +
        OFFICE_2A_CHECKPOINT_SEGMENT +
        ARRIVE_LOOK_1_CHECKPOINT_SUFFIX,
      "",
    )
    .split(LIVE_SEGMENT);
  expect(parts).toHaveLength(2);
  expect(parts[0]!.endsWith(T_ACT2_V1_CHECKPOINT_SEGMENT + FORCE_1A_CHECKPOINT_SEGMENT)).toBe(true);
  // the same two literals E-O1b's guard computes: the rest of the identity (main's own), and the history identity
  expect(sha256(parts.join(""))).toBe(
    "14d7f059d059936b1f89fb40ac4101136d68ed93ddb51869e6d418abde7271b6",
  );
  expect(sha256(canonicalAdmission.historyVerificationId!)).toBe(
    "84d575cd48bccea66a59c75daead875194dfa5b59623ccfdc5702fd558270c91",
  );
});

it("E-O2 owns exactly its declared paths and stays inside the production budget", () => {
  const actual = git("diff", "--name-status", "--no-renames", E_O2_BASE, V2_LANDING_E_O2_HEAD);
  expect(actual.sort()).toEqual(
    [
      ...[...E_O2_CHANGED_SOURCE_PATHS, ...E_O2_RETAINED_TEST_PATHS].map((path) => `M\t${path}`),
      ...[...E_O2_NEW_SOURCE_PATHS, ...E_O2_NEW_TEST_PATHS].map((path) => `A\t${path}`),
    ].sort(),
  );
  expect(E_O2_TEST_PATHS.length).toBeLessThanOrEqual(90);

  const rows = git(
    "diff",
    "--numstat",
    E_O2_BASE,
    V2_LANDING_E_O2_HEAD,
    "--",
    ...E_O2_PRODUCTION_PATHS,
  );
  expect(rows).toHaveLength(E_O2_PRODUCTION_PATHS.length);
  const counted = rows.reduce((sum, row) => {
    const [added, deleted] = row.split("\t");
    return sum + Number(added) + Number(deleted);
  }, 0);
  expect(counted).toBeGreaterThan(0);
  expect(counted).toBeLessThanOrEqual(2400);
});

it("E-O2 retains every earlier manifest and adds one, which adds one kind and moves only its own sources", () => {
  const directory = "packages/engine/gm-wait-catalogue/manifests";
  expect(
    git(
      "diff",
      "--name-only",
      "--diff-filter=DMRT",
      E_O2_BASE,
      V2_LANDING_E_O2_HEAD,
      "--",
      directory,
    ),
  ).toEqual([]);
  const before = git("ls-tree", "-r", "--name-only", E_O2_BASE, "--", directory);
  expect(before).toContain(E_O1B_MANIFEST);
  expect(git("ls-tree", "-r", "--name-only", V2_LANDING_E_O2_HEAD, "--", directory).sort()).toEqual(
    [...before, E_O2_MANIFEST].sort(),
  );
  const bytes = readFileSync(E_O2_MANIFEST);
  expect(sha256(bytes)).toBe(E_O2_CATALOGUE);
  expect(
    git("show", `${V2_LANDING_E_O2_HEAD}:packages/engine/src/gm-wait-catalogue-current.ts`).join(
      "\n",
    ),
  ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${E_O2_CATALOGUE}"`);
  expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(E_O1B_CATALOGUE);

  const parse = (path: string) =>
    GmWaitCatalogueManifestV2Schema.parse(JSON.parse(readFileSync(path, "utf8")));
  const old = parse(E_O1B_MANIFEST);
  const next = parse(E_O2_MANIFEST);
  const added = next.kinds.filter((k) => !old.kinds.some((o) => o.id === k.id));
  expect(added.map((k) => k.id)).toEqual([ROW.kind]);
  // two earlier kinds change, and only these: the outcome slot is now ruled, and the referee record admits this ruling
  const changed = next.kinds.filter((k) => {
    const was = old.kinds.find((o) => o.id === k.id);
    return was !== undefined && sha256Canonical(was) !== sha256Canonical(k);
  });
  expect(changed.map((k) => k.id).sort()).toEqual([
    "epistemic_setup_earned_place",
    "referee_decision",
  ]);
  const fingerprints = new Map(old.policy.source_policy.files.map((f) => [f.path, f.sha256]));
  const moved = next.policy.source_policy.files.filter(
    (f) => fingerprints.get(f.path) !== f.sha256,
  );
  expect(moved.length).toBeGreaterThan(0);
  for (const { path } of moved) expect(E_O2_PRODUCTION_PATHS, path).toContain(path);
  for (const { path } of old.policy.source_policy.files)
    expect(next.policy.source_policy.files.map((f) => f.path)).toContain(path);
});
