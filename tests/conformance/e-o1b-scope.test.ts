import { ARRIVE_LOOK_1_CHECKPOINT_SUFFIX } from "../support/arrive-look-1-scoped-deltas.ts";
/**
 * E-O1b scope guard. Case 13 (the successor sunset table as literals; the V1 segment and the recorded history identity unmoved),
 * the slice's exact path list and production budget, and catalogue custody. The path list and budget are judged from E-O1b's
 * base to its reviewed head. The CI-1 guard follow-up and E-O1b's catalogue custody are judged up to E-O2's base, where E-O2
 * froze them; E-O2's draft segment succeeds E-O1b's in the checkpoint identity.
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
  BOOTSTRAP_SUNSET_POLICY_GM_WAIT_V1,
  BOOTSTRAP_SUNSET_POLICY_SETUP_ACQUISITION_V1,
} from "../../packages/engine/src/initial-setup/sunset-policy.ts";
import {
  canonicalAdmission,
  E_OWNER_V2_CHECKPOINT_SEGMENT,
  T_ACT2_V1_CHECKPOINT_SEGMENT,
} from "../../packages/engine/src/owners/admission.ts";
import { preDevelopmentKinds } from "../support/act-1a1-predecessor.ts";
import { E_O1A_CATALOGUE, E_O1A_MANIFEST } from "../support/e-o1a-scoped-deltas.ts";
import {
  CI_1_GUARD_FOLLOW_UP_PATHS,
  E_O1B_BASE,
  E_O1B_CATALOGUE,
  E_O1B_CHECKPOINT_SEGMENT,
  E_O1B_HEAD,
  E_O1B_MANIFEST,
  E_O1B_PRODUCTION_PATHS,
  E_O1B_SOURCE_PATHS,
  E_O1B_TEST_PATHS,
  E_O1B_CHANGED_SOURCE_PATHS,
  E_O1B_NEW_SOURCE_PATHS,
  E_O1B_RETAINED_TEST_PATHS,
  E_O1B_NEW_TEST_PATHS,
} from "../support/e-o1b-scoped-deltas.ts";
import { E_O2_BASE } from "../support/e-o2-scoped-deltas.ts";
import { FORCE_1A_CHECKPOINT_SEGMENT } from "../support/force-1a-scoped-deltas.ts";
import { FORCE_2A_CHECKPOINT_SEGMENT } from "../support/force-2a-scoped-deltas.ts";
import { FORCE_2B_CHECKPOINT_SEGMENT } from "../support/force-2b-scoped-deltas.ts";
import { FORCE_2C_CHECKPOINT_SEGMENT } from "../support/force-2c-scoped-deltas.ts";
import { OFFICE_1_CHECKPOINT_SEGMENT } from "../support/office-1-scoped-deltas.ts";
import { OFFICE_2A_CHECKPOINT_SEGMENT } from "../support/office-2a-scoped-deltas.ts";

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
const ROWS = [
  { kind: "epistemic_setup_acquisition", policy: "OWNER_CHECKS_ONLY", effect: EFFECT },
  { kind: "epistemic_setup_earned_place", policy: "OWNER_CHECKS_ONLY", effect: EFFECT },
];

it("case 13: the successor table is the reviewed GM-wait rows plus exactly these two, and it covers every earlier kind and these two", () => {
  expect(BOOTSTRAP_SUNSET_POLICY_GM_WAIT_V1).toHaveLength(125);
  expect(sha256Canonical(BOOTSTRAP_SUNSET_POLICY_GM_WAIT_V1)).toBe(
    "def52874ce8c7a7f44a02d6b18b3177e6f16d797a86dc335ba8ca0492bf67c0c",
  );
  expect(BOOTSTRAP_SUNSET_POLICY_SETUP_ACQUISITION_V1).toEqual([
    ...BOOTSTRAP_SUNSET_POLICY_GM_WAIT_V1,
    ...ROWS,
  ]);
  // the guard answers from the successor table
  for (const row of ROWS) expect(sunsetPolicyOf(row.kind)).toEqual(row);
  const covered = [
    ...preDevelopmentKinds(ALL_FACT_KINDS).map((k) => k.id),
    ...ROWS.map((r) => r.kind),
  ];
  for (const row of ROWS) expect(ALL_FACT_KINDS.map((k) => k.id)).toContain(row.kind);
  expect(
    policyCoverageViolations(
      BOOTSTRAP_SUNSET_POLICY_SETUP_ACQUISITION_V1,
      covered,
      Object.fromEntries(
        BOOTSTRAP_SUNSET_POLICY_SETUP_ACQUISITION_V1.map((r) => [r.kind, r.policy]),
      ),
    ),
  ).toEqual([]);
});

it("case 13: the checkpoint identity gains exactly one segment; the V1 segment and the recorded history identity do not move", () => {
  expect(E_O1B_CHECKPOINT_SEGMENT).toBe("+T-ACT2-E-OWNER-HISTORY-V2-DRAFT-E-O1B");
  expect(T_ACT2_V1_CHECKPOINT_SEGMENT).toBe("+T-ACT2-A3-D1-A2-B1-HISTORY-V1");
  // FORCE-2a, FORCE-2b, OFFICE-1 and then FORCE-2c, the later slices, each appended their own segment, in that order
  const checkpoint = canonicalAdmission.checkpointVerifierId!.replace(
    FORCE_2A_CHECKPOINT_SEGMENT +
      FORCE_2B_CHECKPOINT_SEGMENT +
      OFFICE_1_CHECKPOINT_SEGMENT +
      FORCE_2C_CHECKPOINT_SEGMENT +
      OFFICE_2A_CHECKPOINT_SEGMENT +
      ARRIVE_LOOK_1_CHECKPOINT_SUFFIX,
    "",
  );
  // the owner history's segment stands where E-O1b's draft was: exactly one setup segment, after FORCE-1a's, the rest main's
  expect(checkpoint).not.toContain(E_O1B_CHECKPOINT_SEGMENT);
  const parts = checkpoint.split(E_OWNER_V2_CHECKPOINT_SEGMENT);
  expect(parts).toHaveLength(2);
  expect(parts[0]!.endsWith(T_ACT2_V1_CHECKPOINT_SEGMENT + FORCE_1A_CHECKPOINT_SEGMENT)).toBe(true);
  // both literals were computed from the base commit's own admission
  expect(sha256(parts.join(""))).toBe(
    "14d7f059d059936b1f89fb40ac4101136d68ed93ddb51869e6d418abde7271b6",
  );
  expect(sha256(canonicalAdmission.historyVerificationId!)).toBe(
    "84d575cd48bccea66a59c75daead875194dfa5b59623ccfdc5702fd558270c91",
  );
});

it("E-O1b owns exactly its declared paths and stays inside the production budget", () => {
  const actual = git("diff", "--name-status", "--no-renames", E_O1B_BASE, E_O1B_HEAD);
  expect(actual.sort()).toEqual(
    [
      ...[...E_O1B_CHANGED_SOURCE_PATHS, ...E_O1B_RETAINED_TEST_PATHS].map((path) => `M\t${path}`),
      ...[...E_O1B_NEW_SOURCE_PATHS, ...E_O1B_NEW_TEST_PATHS].map((path) => `A\t${path}`),
    ].sort(),
  );
  expect(E_O1B_SOURCE_PATHS.length + E_O1B_TEST_PATHS.length).toBe(actual.length);
  expect(E_O1B_TEST_PATHS.length).toBeLessThanOrEqual(70);

  const counted = git(
    "diff",
    "--numstat",
    E_O1B_BASE,
    E_O1B_HEAD,
    "--",
    ...E_O1B_PRODUCTION_PATHS,
  ).reduce((sum, row) => {
    const [added, deleted] = row.split("\t");
    return sum + Number(added) + Number(deleted);
  }, 0);
  expect(counted).toBeGreaterThan(0);
  expect(counted).toBeLessThanOrEqual(700);
});

it("the CI-1 guard follow-up changes only its three test files", () => {
  const actual = git("diff", "--name-status", "--no-renames", E_O1B_HEAD, E_O2_BASE);
  expect(actual.sort()).toEqual(CI_1_GUARD_FOLLOW_UP_PATHS.map((path) => `M\t${path}`).sort());
});

it("E-O1b retains every earlier manifest and adds one, which differs only by its two kinds and its own sources", () => {
  const directory = "packages/engine/gm-wait-catalogue/manifests";
  expect(git("diff", "--name-only", "--diff-filter=DMRT", E_O1B_BASE, "--", directory)).toEqual([]);
  const before = git("ls-tree", "-r", "--name-only", E_O1B_BASE, "--", directory);
  expect(before).toContain(E_O1A_MANIFEST);
  expect(git("ls-tree", "-r", "--name-only", E_O2_BASE, "--", directory).sort()).toEqual(
    [...before, E_O1B_MANIFEST].sort(),
  );
  const bytes = readFileSync(E_O1B_MANIFEST);
  expect(sha256(bytes)).toBe(E_O1B_CATALOGUE);
  // current when E-O2 was built from here, and retained ever since
  expect(
    git("show", `${E_O2_BASE}:packages/engine/src/gm-wait-catalogue-current.ts`).join("\n"),
  ).toMatch(new RegExp(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\\s*"${E_O1B_CATALOGUE}"`));
  expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
    expect.arrayContaining([E_O1A_CATALOGUE, E_O1B_CATALOGUE]),
  );

  const parse = (path: string) =>
    GmWaitCatalogueManifestV2Schema.parse(JSON.parse(readFileSync(path, "utf8")));
  const old = parse(E_O1A_MANIFEST);
  const next = parse(E_O1B_MANIFEST);
  const added = next.kinds.filter((k) => !old.kinds.some((o) => o.id === k.id));
  expect(added.map((k) => k.id).sort()).toEqual(ROWS.map((r) => r.kind));
  expect(next.kinds.filter((k) => !added.includes(k))).toEqual(old.kinds);
  const fingerprints = new Map(old.policy.source_policy.files.map((f) => [f.path, f.sha256]));
  const moved = next.policy.source_policy.files.filter(
    (f) => fingerprints.get(f.path) !== f.sha256,
  );
  expect(moved.length).toBeGreaterThan(0);
  for (const { path } of moved) expect(E_O1B_PRODUCTION_PATHS, path).toContain(path);
  for (const { path } of old.policy.source_policy.files)
    expect(next.policy.source_policy.files.map((f) => f.path)).toContain(path);
});
