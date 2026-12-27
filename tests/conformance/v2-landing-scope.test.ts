import { ARRIVE_LOOK_1_CHECKPOINT_SUFFIX } from "../support/arrive-look-1-scoped-deltas.ts";
/**
 * V2 landing scope guard: the landing's exact path list and what each side keeps, against both parents; catalogue custody; the
 * composed checkpoint identity; and the one sunset table over every kind registered then. FORCE-2a froze the path lists and the
 * catalogue custody at the landing's own merge into `main`.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { ALL_FACT_KINDS, policyCoverageViolations, sunsetPolicyOf } from "@immortalis/engine";
import {
  BOOTSTRAP_SUNSET_POLICY_E_OWNER_V2,
  BOOTSTRAP_SUNSET_POLICY_FORCE_1A,
  SETUP_ACQUISITION_SUNSET_POLICY_DELTA,
  SETUP_CORRESPONDENCE_SUNSET_POLICY_DELTA,
} from "../../packages/engine/src/initial-setup/sunset-policy.ts";
import {
  canonicalAdmission,
  E_OWNER_V2_CHECKPOINT_SEGMENT,
} from "../../packages/engine/src/owners/admission.ts";
import {
  FORCE_1A_BASE,
  FORCE_1A_CHECKPOINT_SEGMENT,
  FORCE_1A_KIND_IDS,
} from "../support/force-1a-scoped-deltas.ts";
import {
  FORCE_2A_BASE,
  FORCE_2A_CHECKPOINT_SEGMENT,
  withoutForce2aKinds,
} from "../support/force-2a-scoped-deltas.ts";
import {
  FORCE_2B_CHECKPOINT_SEGMENT,
  withoutForce2bKinds,
} from "../support/force-2b-scoped-deltas.ts";
import { FORCE_2C_CHECKPOINT_SEGMENT } from "../support/force-2c-scoped-deltas.ts";
import {
  OFFICE_1_CHECKPOINT_SEGMENT,
  withoutOffice1Kinds,
} from "../support/office-1-scoped-deltas.ts";
import {
  OFFICE_2A_CHECKPOINT_SEGMENT,
  withoutOffice2aKinds,
} from "../support/office-2a-scoped-deltas.ts";
import {
  V2_LANDING_CATALOGUE,
  V2_LANDING_E_O2_HEAD,
  V2_LANDING_EDITED_TEST_PATHS,
  V2_LANDING_MAIN,
  V2_LANDING_MANIFEST,
  V2_LANDING_NEW_TEST_PATHS,
  V2_LANDING_ONE_SIDE_EDITS,
  V2_LANDING_PRODUCTION_PATHS,
} from "../support/v2-landing-scoped-deltas.ts";

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  })
    .split("\n")
    .filter(Boolean);
const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
const changed = (...revisions: string[]) =>
  git("diff", "--name-only", "--no-renames", ...revisions);
/** The paths where the landing, as `main` took it, differs from a commit. */
const landedAgainst = (revision: string) => new Set(changed(revision, FORCE_2A_BASE));

it("stands on both pins", () => {
  for (const pin of [V2_LANDING_E_O2_HEAD, V2_LANDING_MAIN])
    expect(git("merge-base", pin, "HEAD")).toEqual([pin]);
});

it("changes exactly its declared paths, judged against both parents", () => {
  const fromOwner = landedAgainst(V2_LANDING_E_O2_HEAD);
  const fromMain = landedAgainst(V2_LANDING_MAIN);
  const own = [...fromOwner].filter((path) => fromMain.has(path)).sort();
  expect(own).toEqual(
    [
      ...V2_LANDING_PRODUCTION_PATHS,
      ...V2_LANDING_EDITED_TEST_PATHS,
      ...V2_LANDING_NEW_TEST_PATHS,
    ].sort(),
  );
  // neither side removed a file, and neither does the landing
  for (const pin of [V2_LANDING_E_O2_HEAD, V2_LANDING_MAIN])
    expect(
      git("diff", "--name-only", "--no-renames", "--diff-filter=D", pin, FORCE_2A_BASE),
    ).toEqual([]);
});

it("T2: a path only one side changed holds exactly that side's content, unless named", () => {
  const owner = new Set(changed(FORCE_1A_BASE, V2_LANDING_E_O2_HEAD));
  const main = new Set(changed(FORCE_1A_BASE, V2_LANDING_MAIN));
  const edited = (side: Set<string>, other: Set<string>, pin: string) => {
    const landed = landedAgainst(pin);
    return [...side].filter((path) => !other.has(path) && landed.has(path)).sort();
  };
  expect(edited(owner, main, V2_LANDING_E_O2_HEAD)).toEqual(V2_LANDING_ONE_SIDE_EDITS.eOwner);
  expect(edited(main, owner, V2_LANDING_MAIN)).toEqual(V2_LANDING_ONE_SIDE_EDITS.force1a);
});

it("retains every manifest of both pins byte for byte and adds exactly one, the current one", () => {
  const directory = "packages/engine/gm-wait-catalogue/manifests";
  const pins = [V2_LANDING_E_O2_HEAD, V2_LANDING_MAIN];
  const before = new Set(
    pins.flatMap((pin) => git("ls-tree", "-r", "--name-only", pin, directory)),
  );
  expect(git("ls-tree", "-r", "--name-only", FORCE_2A_BASE, directory).sort()).toEqual(
    [...before, V2_LANDING_MANIFEST].sort(),
  );
  for (const pin of pins)
    expect(
      git("diff", "--name-only", "--diff-filter=DMRT", pin, FORCE_2A_BASE, "--", directory),
    ).toEqual([]);
  expect(sha256(readFileSync(V2_LANDING_MANIFEST))).toBe(V2_LANDING_CATALOGUE);
  expect(
    git("show", `${FORCE_2A_BASE}:packages/engine/src/gm-wait-catalogue-current.ts`).join("\n"),
  ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${V2_LANDING_CATALOGUE}"`);
});

it("case 2: FORCE-1a's segment comes first, then the owner history's final label; the history identity is both sides'", () => {
  // FORCE-2a and FORCE-2b appended their own segments after the landing's, in that order
  const [identity, rest] = canonicalAdmission.checkpointVerifierId!.split(
    FORCE_2A_CHECKPOINT_SEGMENT + FORCE_2B_CHECKPOINT_SEGMENT,
  ) as [string, string];
  // and OFFICE-1 its own after FORCE-2a's, and then FORCE-2c its own, last
  expect(rest).toBe(
    OFFICE_1_CHECKPOINT_SEGMENT +
      FORCE_2C_CHECKPOINT_SEGMENT +
      OFFICE_2A_CHECKPOINT_SEGMENT +
      ARRIVE_LOOK_1_CHECKPOINT_SUFFIX,
  );
  expect(
    identity.endsWith(
      "+ACT-1A.1-V1@2026-11-29T09:21:47.349Z+TIMBER-QUALIFICATION-V1+ACT-1A.1-CLOSED-LOCK-PAIR-V1" +
        "+ACT-1A.1-CLOSED-LOCK-THIRD-CIVIC-P0-V1+HEALTH-1A-1-G-CHECKPOINT-V1+P5-S0-INERT-POSSESSION-V1" +
        "+P5-S1-INERT-RELEASE-V1+P5-S2-INERT-OCCUPANCY-V1+T-ACT2-A3-D1-A2-B1-HISTORY-V1" +
        "+FORCE-1A-COMMITMENT-FORMATION-V2+T-ACT2-E-OWNER-HISTORY-V2",
    ),
  ).toBe(true);
  // without the owner history's segment it is `main`'s identity; without FORCE-1a's too, the one the E-O drafts stood on
  const main = identity.replace(E_OWNER_V2_CHECKPOINT_SEGMENT, "");
  expect(sha256(main)).toBe("14d7f059d059936b1f89fb40ac4101136d68ed93ddb51869e6d418abde7271b6");
  expect(sha256(main.replace(FORCE_1A_CHECKPOINT_SEGMENT, ""))).toBe(
    "6f37f63ece55f8abbaed5578232eea1d41d1eeccce5ce26f196ebc21cf8b0ebd",
  );
  expect(sha256(canonicalAdmission.historyVerificationId!)).toBe(
    "84d575cd48bccea66a59c75daead875194dfa5b59623ccfdc5702fd558270c91",
  );
});

/**
 * Registered kinds that no sunset table has had a row for, at the base or at either pin. The guard withholds them for want of
 * one (fail closed; the P5 tests pin it). The landing adds no row: brief T3 fixes the new table as the two sides' rows.
 */
const ROWLESS = [
  "gip_civic_initial_competence_v1",
  "gip_workshop_pickup_release",
  "named_actor_civic_initial_profile_v1",
  "pc_intrinsic_amendment",
  "population_workshop_pickup_occupancy",
  "world_workshop_pickup_possession",
];

it("case 6: the one table answers for every registered kind (a row, or withheld for want of one)", () => {
  const table = BOOTSTRAP_SUNSET_POLICY_E_OWNER_V2;
  expect(table).toEqual([
    ...BOOTSTRAP_SUNSET_POLICY_FORCE_1A,
    ...SETUP_ACQUISITION_SUNSET_POLICY_DELTA,
    ...SETUP_CORRESPONDENCE_SUNSET_POLICY_DELTA,
  ]);
  const registered = withoutOffice1Kinds(
    withoutForce2aKinds(withoutForce2bKinds(withoutOffice2aKinds(ALL_FACT_KINDS))),
  ).map((k) => k.id);
  expect(registered.filter((id) => sunsetPolicyOf(id) === undefined).sort()).toEqual(ROWLESS);
  expect(
    policyCoverageViolations(
      table,
      registered.filter((id) => !ROWLESS.includes(id)),
      Object.fromEntries(table.map((r) => [r.kind, r.policy])),
    ),
  ).toEqual([]);
  for (const row of table) expect(sunsetPolicyOf(row.kind)).toBe(row);
  for (const kind of FORCE_1A_KIND_IDS)
    expect(sunsetPolicyOf(kind)?.policy, kind).toBe("UNREVIEWED_BLOCK");
  const setup = [
    ...SETUP_ACQUISITION_SUNSET_POLICY_DELTA,
    ...SETUP_CORRESPONDENCE_SUNSET_POLICY_DELTA,
  ];
  expect(setup.map((r) => r.policy)).toEqual(setup.map(() => "OWNER_CHECKS_ONLY"));
});
