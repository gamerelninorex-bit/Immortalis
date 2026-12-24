/**
 * E-O2 scope guard. Case 13 (the successor sunset table as literals; the V1 segment and the recorded history identity unmoved),
 * the slice's exact path list and production budget from the base it was built from, and catalogue custody. The path list and
 * budget are judged against the live tree; a later slice freezes them.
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
import {
  GM_WAIT_CATALOGUE_CURRENT_SHA256,
  GM_WAIT_CATALOGUE_RETAINED_SHA256,
} from "../../packages/engine/src/gm-wait-catalogue-current.ts";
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

it("case 13: the draft checkpoint segment succeeds E-O1b's; the V1 segment and the recorded history identity do not move", () => {
  expect(LIVE_SEGMENT).toBe("+T-ACT2-E-OWNER-HISTORY-V2-DRAFT-E-O2");
  expect(E_OWNER_V2_CHECKPOINT_SEGMENT).toBe(LIVE_SEGMENT);
  expect(T_ACT2_V1_CHECKPOINT_SEGMENT).toBe("+T-ACT2-A3-D1-A2-B1-HISTORY-V1");
  const parts = canonicalAdmission.checkpointVerifierId!.split(LIVE_SEGMENT);
  expect(parts).toHaveLength(2);
  expect(parts[0]!.endsWith(T_ACT2_V1_CHECKPOINT_SEGMENT)).toBe(true);
  // the same two literals E-O1b's guard computed: the rest of the identity, and the history identity
  expect(sha256(parts.join(""))).toBe(
    "6f37f63ece55f8abbaed5578232eea1d41d1eeccce5ce26f196ebc21cf8b0ebd",
  );
  expect(sha256(canonicalAdmission.historyVerificationId!)).toBe(
    "84d575cd48bccea66a59c75daead875194dfa5b59623ccfdc5702fd558270c91",
  );
});

it("E-O2 owns exactly its declared paths and stays inside the production budget", () => {
  const actual = [
    ...git("diff", "--name-status", "--no-renames", E_O2_BASE),
    ...git("ls-files", "--others", "--exclude-standard").map((path) => `A\t${path}`),
  ];
  expect(actual.sort()).toEqual(
    [
      ...[...E_O2_CHANGED_SOURCE_PATHS, ...E_O2_RETAINED_TEST_PATHS].map((path) => `M\t${path}`),
      ...[...E_O2_NEW_SOURCE_PATHS, ...E_O2_NEW_TEST_PATHS].map((path) => `A\t${path}`),
    ].sort(),
  );
  expect(E_O2_TEST_PATHS.length).toBeLessThanOrEqual(90);

  const rows = git("diff", "--numstat", E_O2_BASE, "--", ...E_O2_PRODUCTION_PATHS);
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
  expect(git("diff", "--name-only", "--diff-filter=DMRT", E_O2_BASE, "--", directory)).toEqual([]);
  const before = git("ls-tree", "-r", "--name-only", E_O2_BASE, "--", directory);
  expect(before).toContain(E_O1B_MANIFEST);
  expect(
    git("ls-files", "--cached", "--others", "--exclude-standard", "--", directory).sort(),
  ).toEqual([...before, E_O2_MANIFEST].sort());
  const bytes = readFileSync(E_O2_MANIFEST);
  expect(sha256(bytes)).toBe(E_O2_CATALOGUE);
  expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(E_O2_CATALOGUE);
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
