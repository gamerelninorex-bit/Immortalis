import { TRUST_GM_2_CATALOGUE } from "../support/trust-gm-2-scoped-deltas.ts";
import {
  TRUST_GM_MANIFESTS,
  TRUST_GM_SOURCE_PATHS,
  TRUST_GM_TEST_PATHS,
} from "../support/trust-gm-1-scoped-deltas.ts";
import {
  beforeGatherOthersOver,
  GATHER_OTHERS_1_MANIFEST,
  GATHER_OTHERS_1_SOURCE_PATHS,
  GATHER_OTHERS_1_TEST_PATHS,
} from "../support/gather-others-1-scoped-deltas.ts";
import {
  GATHER_DESTINATION_A_MANIFEST,
  GATHER_DESTINATION_A_SOURCE_PATHS,
  GATHER_DESTINATION_A_TEST_PATHS,
} from "../support/gather-destination-a-scoped-deltas.ts";
import {
  ARRIVE_LOOK_1_MANIFEST,
  ARRIVE_LOOK_1_SOURCE_PATHS,
  ARRIVE_LOOK_1_TEST_PATHS,
} from "../support/arrive-look-1-scoped-deltas.ts";
import {
  E_O1A_MANIFEST,
  E_O1A_SOURCE_PATHS,
  E_O1A_TEST_PATHS,
} from "../support/e-o1a-scoped-deltas.ts";
import { CI_1_TEST_PATHS } from "../support/ci-1-scoped-deltas.ts";
import {
  S1_C_MANIFEST,
  S1_C_SOURCE_PATHS,
  S1_C_TEST_PATHS,
} from "../support/s1-c-scoped-deltas.ts";
import {
  FORCE_1A_MANIFEST,
  FORCE_1A_SOURCE_PATHS,
  FORCE_1A_TEST_PATHS,
} from "../support/force-1a-scoped-deltas.ts";
import {
  FORCE_2A_MANIFEST,
  FORCE_2A_SOURCE_PATHS,
  FORCE_2A_TEST_PATHS,
} from "../support/force-2a-scoped-deltas.ts";
import {
  FORCE_2B_MANIFEST,
  FORCE_2B_SOURCE_PATHS,
  FORCE_2B_TEST_PATHS,
} from "../support/force-2b-scoped-deltas.ts";
import {
  S1_B_MANIFEST,
  S1_B_SOURCE_PATHS,
  S1_B_TEST_PATHS,
} from "../support/s1-b-scoped-deltas.ts";
import {
  S1_W_MANIFEST,
  S1_W_SOURCE_PATHS,
  S1_W_TEST_PATHS,
} from "../support/s1-w-scoped-deltas.ts";
import {
  T_ACT2_A3_A2_MANIFEST,
  T_ACT2_A3_A2_SOURCE_PATHS,
  T_ACT2_A3_A2_TEST_PATHS,
  beforeTActA3A2Over,
} from "../support/t-act2-a3-a2-scoped-deltas.ts";
import {
  beforeTActA1Over,
  T_ACT2_A1_MANIFEST,
  T_ACT2_A1_SOURCE_PATHS,
  T_ACT2_A1_TEST_PATHS,
} from "../support/t-act2-a1-scoped-deltas.ts";
import {
  T_ACT2_R1_SOURCE_PATHS,
  T_ACT2_R1_TEST_PATHS,
  T_ACT2_R1_MANIFEST,
} from "../support/t-act2-r1-scoped-deltas.ts";
import {
  SET_1_RELAY_BASE,
  SET_1_RELAY_MANIFEST,
  SET_1_RELAY_SOURCE_PATHS,
  SET_1_RELAY_TEST_PATHS,
  beforeSet1Relay,
  beforeSet1RelayOrP5B1,
  set1RelayPredecessorSpecDigest,
} from "../support/set-1-relay-scoped-deltas.ts";
import {
  CIVIC_P0_MANIFEST,
  CIVIC_P0_SOURCE_PATHS,
  CIVIC_P0_TEST_PATHS,
} from "../support/act-civic-p0-scoped-deltas.ts";
import {
  P5_A_MANIFEST,
  P5_A_NEW_TEST_PATHS,
  P5_A_PACKAGE_PATHS,
  P5_A_RETAINED_TEST_PATHS,
} from "../support/p5-a-scoped-deltas.ts";
import {
  P5_B1_MANIFEST,
  P5_B1_NEW_TEST_PATHS,
  P5_B1_PACKAGE_PATHS,
  P5_B1_RETAINED_TEST_PATHS,
} from "../support/p5-b1-scoped-deltas.ts";
// P5 S4 (conformance half) — the dormant closed whole-group roster comparison mechanism adds no surface and names no authority, relies
// only on contracts that S4 leaves unchanged, and its source custody is exactly its declared scope. Behaviour is judged in
// tests/integration/p5-s4-roster-comparison.test.ts; the static perimeter in tests/security/p5-s4-static-boundary.test.ts. Nothing
// here reads a clock, a campaign or the network.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CommitGroupSchema } from "@immortalis/contracts";
import {
  GM_WAIT_CATALOGUE_CURRENT_SHA256,
  GM_WAIT_CATALOGUE_RETAINED_SHA256,
} from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import * as mechanism from "../../packages/engine/src/owners/p5-roster-comparison.ts";
import {
  P5_S4_BASE,
  P5_S4_CATALOGUE,
  P5_S4_MODULE_PATH,
  P5_S4_NEW_TEST_PATHS,
  P5_S4_PACKAGE_PATHS,
  P5_S4_PREVIOUS_CATALOGUE,
  P5_S4_RETAINED_TEST_PATHS,
  P5_S4_SUPERSEDED_PR_ONLY_CATALOGUES,
} from "../support/p5-s4-scoped-deltas.ts";
import {
  P5_S5_CATALOGUE,
  P5_S5_NEW_TEST_PATHS,
  P5_S5_PACKAGE_PATHS,
  P5_S5_RETAINED_TEST_PATHS,
} from "../support/p5-s5-scoped-deltas.ts";
import {
  P5_S6_CATALOGUE,
  P5_S6_NEW_TEST_PATHS,
  P5_S6_PACKAGE_PATHS,
  P5_S6_RETAINED_TEST_PATHS,
} from "../support/p5-s6-scoped-deltas.ts";
import {
  SET_1_STRICT_S2_MANIFEST,
  SET_1_STRICT_S2_PACKAGE_PATHS,
  SET_1_STRICT_S2_TEST_PATHS,
} from "../support/set-1-strict-s2-scoped-deltas.ts";
import {
  SET_1_STRICT_S3_PACKAGE_PATHS,
  SET_1_STRICT_S3_MANIFEST,
  SET_1_STRICT_S3_TEST_PATHS,
} from "../support/set-1-strict-s3-scoped-deltas.ts";
import {
  Q13_SCOPE_IDS,
  SCOPE_FACT_KEY,
  oneWriteGroup,
  viewOf,
} from "../support/p5-s4-roster-fixture.ts";
import {
  E_O1B_MANIFEST,
  E_O1B_SOURCE_PATHS,
  E_O1B_TEST_PATHS,
} from "../support/e-o1b-scoped-deltas.ts";
import {
  E_O2_MANIFEST,
  E_O2_SOURCE_PATHS,
  E_O2_TEST_PATHS,
} from "../support/e-o2-scoped-deltas.ts";
import {
  V2_LANDING_MANIFEST,
  V2_LANDING_SOURCE_PATHS,
  V2_LANDING_NEW_TEST_PATHS,
} from "../support/v2-landing-scoped-deltas.ts";
import { P1_MANIFEST, P1_SOURCE_PATHS, P1_TEST_PATHS } from "../support/p1-scoped-deltas.ts";
import {
  FORCE_2C_MANIFEST,
  FORCE_2C_SOURCE_PATHS,
  FORCE_2C_TEST_PATHS,
} from "../support/force-2c-scoped-deltas.ts";
import {
  OFFICE_1_MANIFEST,
  OFFICE_1_SOURCE_PATHS,
  OFFICE_1_TEST_PATHS,
} from "../support/office-1-scoped-deltas.ts";
import { A5T_MANIFEST, A5T_SOURCE_PATHS, A5T_TEST_PATHS } from "../support/a5t-scoped-deltas.ts";
import {
  WAIT_CHAT_1_MANIFEST,
  WAIT_CHAT_1_SOURCE_PATHS,
  WAIT_CHAT_1_TEST_PATHS,
} from "../support/wait-chat-1-scoped-deltas.ts";
import {
  COLLECTION_ONE_MANIFEST,
  COLLECTION_ONE_SOURCE_PATHS,
  COLLECTION_ONE_TEST_PATHS,
} from "../support/collection-one-scoped-deltas.ts";
import {
  ARRIVE_CHAT_1_MANIFEST,
  ARRIVE_CHAT_1_SOURCE_PATHS,
  ARRIVE_CHAT_1_TEST_PATHS,
} from "../support/arrive-chat-1-scoped-deltas.ts";
import {
  AUDIT_FIX_1_MANIFEST,
  AUDIT_FIX_1_SOURCE_PATHS,
  AUDIT_FIX_1_TEST_PATHS,
} from "../support/audit-fix-1-scoped-deltas.ts";
import { HOST_1A_SOURCE_PATHS, HOST_1A_TEST_PATHS } from "../support/host-1a-scoped-deltas.ts";
import {
  OFFICE_2A_MANIFEST,
  OFFICE_2A_SOURCE_PATHS,
  OFFICE_2A_TEST_PATHS,
} from "../support/office-2a-scoped-deltas.ts";
import {
  AUDIT_FIX_2_MANIFEST,
  AUDIT_FIX_2_SOURCE_PATHS,
  AUDIT_FIX_2_TEST_PATHS,
} from "../support/audit-fix-2-scoped-deltas.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const source = () => readFileSync(join(ROOT, P5_S4_MODULE_PATH), "utf8");

describe("the roster mechanism adds no surface and names no authority", () => {
  it("exports exactly one function at runtime and nothing else (the rest of its exports are types)", () => {
    expect(Object.keys(mechanism)).toEqual(["compareGroupToRoster"]);
    expect(typeof mechanism.compareGroupToRoster).toBe("function");
  });

  it("no declared or exported name is authority-shaped (receipt, token, permit, grant, admission, publication)", () => {
    // every identifier the module declares or exports
    const names = new Set(
      [
        ...source().matchAll(
          /\b(?:export\s+)?(?:const|function|interface|type)\s+([A-Za-z0-9_]+)/g,
        ),
      ].map((m) => m[1]!),
    );
    expect(names.size).toBeGreaterThan(10);
    // "qualified" is allowed only as the brief's own premise word (the caller-supplied qualified producer names): never as a verdict
    for (const n of names)
      expect(n, n).not.toMatch(
        /receipt|token|permit|grant|admit|admission|publish|authori[sz]|approv/i,
      );
    // the verdict words are plain statements about one presented group, never a permission
    expect(source()).toContain('"MATCHED"');
    expect(source()).toContain('"WITHHELD"');
    expect(source()).toContain("comparison_only: true");
    expect(source()).not.toMatch(
      /verdict: "(?:QUALIFIED|ADMITTED|PUBLISHED|AUTHORISED|AUTHORIZED|ELIGIBLE|PASS)"/,
    );
  });

  it("states what it is not, in its own header (no enforcement, receipt, qualification, adoption, default positive or writer)", () => {
    const src = source();
    for (const claim of [
      "pure, synchronous, nonwriting",
      "deliberately NOT exported from the engine index",
      "not a roster ENFORCEMENT",
      "not a receipt, permission, qualification, adoption or eligibility verdict",
      "not a default positive",
      "an unresolved derivation is not evidence",
      "not a writer",
      "no wildcard, subset, prefix, catalogue expansion or partial match",
      "Operation identity",
    ])
      expect(src, claim).toContain(claim);
  });

  it("compares with the unchanged contract schema, the unchanged canonical equality and the unchanged key registry only", () => {
    const src = source();
    expect(src).toContain("CommitGroupSchema.safeParse(");
    expect(src).toContain("canonicalEqual(");
    expect(src).toContain("resolveKey(");
    // no schema, hash or canonical form of its own
    expect(src).not.toMatch(/\bz\.(?:object|strictObject|enum|literal|string|number)\b/);
    expect(src).not.toMatch(/from "zod"/);
    expect(src).not.toMatch(/JSON\.stringify|createHash|sha256Text|canonicalize|canonicalJson/);
  });

  it("every refusal code the mechanism can give is judged by a behaviour test: the tests and the mechanism name the same set", () => {
    const union = source().match(/export type RosterRefusalCode =([^;]+);/s)?.[1] ?? "";
    const declared = [...union.matchAll(/"([A-Z_]+)"/g)].map((m) => m[1]!);
    expect(declared.length).toBe(17);
    const behaviour = readFileSync(
      join(ROOT, "tests/integration/p5-s4-roster-comparison.test.ts"),
      "utf8",
    );
    for (const code of declared) {
      expect(source(), code).toContain(`"${code}"`);
      expect(behaviour, `${code} is exercised by the behaviour suite`).toContain(`"${code}"`);
    }
  });
});

describe("the contracts the mechanism relies on are unchanged by S4", () => {
  const group = oneWriteGroup(
    viewOf("campaign-s4-conformance", 0, new Map()),
    "population_workforce_scope",
    SCOPE_FACT_KEY,
    { synthetic: "value" },
    0,
    [],
    Q13_SCOPE_IDS,
  );

  it("a commit group has no operation discriminator: the strict schema refuses one, so no label can ride on a group", () => {
    expect(CommitGroupSchema.safeParse(group).success).toBe(true);
    for (const label of ["operation", "operation_id", "producer", "kind", "receipt", "roster"])
      expect(CommitGroupSchema.safeParse({ ...group, [label]: "x" }).success, label).toBe(false);
    expect(
      CommitGroupSchema.safeParse({
        ...group,
        writes: [{ ...group.writes[0]!, operation: "x" }],
      }).success,
    ).toBe(false);
  });

  it("a group with no write is not a commit group at all: an expected group can never be an empty one", () => {
    expect(CommitGroupSchema.safeParse({ ...group, writes: [] }).success).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// Scoped source custody: what S4 shipped, and what it did not touch (the pattern of tests/conformance/p5-s3-source.test.ts).
// ---------------------------------------------------------------------------------------------
const git = (...args: string[]) => execFileSync("git", args, { maxBuffer: 16 * 1024 * 1024 });
const paths = (out: Buffer) => out.toString("utf8").split("\n").filter(Boolean);
const directory = "packages/engine/gm-wait-catalogue/manifests";
const manifest = (digest: string) =>
  JSON.parse(readFileSync(`${directory}/${digest}.json`, "utf8"));

describe("P5 S4 scoped source custody", () => {
  it("accounts for the exact shipped scope: the mechanism, the regenerated catalogue and nothing else (no spec, tool, workflow, generator, host, operator or protocol edit)", () => {
    const roots = ["apps", "packages", "spec", "tools", ".github", ".dockerignore"];
    const actual = new Set([
      ...paths(git("-c", "core.fileMode=false", "diff", "--name-only", P5_S4_BASE, "--", ...roots)),
      ...paths(git("ls-files", "--others", "--exclude-standard", "--", ...roots)),
    ]);
    expect([...actual].sort()).toEqual(
      [
        ...new Set([
          ...P5_S4_PACKAGE_PATHS,
          ...P5_S5_PACKAGE_PATHS,
          ...P5_S6_PACKAGE_PATHS,
          ...SET_1_STRICT_S2_PACKAGE_PATHS,
          ...SET_1_STRICT_S3_PACKAGE_PATHS,
          ...P5_A_PACKAGE_PATHS,
          ...P5_B1_PACKAGE_PATHS,
          ...SET_1_RELAY_SOURCE_PATHS,
          ...CIVIC_P0_SOURCE_PATHS,
          ...T_ACT2_R1_SOURCE_PATHS,
          ...T_ACT2_A1_SOURCE_PATHS,
          ...S1_W_SOURCE_PATHS,
          ...T_ACT2_A3_A2_SOURCE_PATHS,
          ...S1_B_SOURCE_PATHS,
          ...S1_C_SOURCE_PATHS,
          ...E_O1A_SOURCE_PATHS,
          ...E_O1B_SOURCE_PATHS,
          ...E_O2_SOURCE_PATHS,
          ...FORCE_1A_SOURCE_PATHS,
          ...V2_LANDING_SOURCE_PATHS,
          ...FORCE_2A_SOURCE_PATHS,
          ...P1_SOURCE_PATHS,
          ...FORCE_2B_SOURCE_PATHS,
          ...OFFICE_1_SOURCE_PATHS,
          ...FORCE_2C_SOURCE_PATHS,
          ...A5T_SOURCE_PATHS,
          ...WAIT_CHAT_1_SOURCE_PATHS,
          ...COLLECTION_ONE_SOURCE_PATHS,
          ...ARRIVE_CHAT_1_SOURCE_PATHS,
          ...AUDIT_FIX_1_SOURCE_PATHS,
          ...HOST_1A_SOURCE_PATHS,
          ...OFFICE_2A_SOURCE_PATHS,
          ...AUDIT_FIX_2_SOURCE_PATHS,
          ...ARRIVE_LOOK_1_SOURCE_PATHS,
          ...GATHER_DESTINATION_A_SOURCE_PATHS,
          ...GATHER_OTHERS_1_SOURCE_PATHS,
          ...TRUST_GM_SOURCE_PATHS,
        ]),
      ].sort(),
    );
    expect(actual.has(P5_S4_MODULE_PATH)).toBe(true);
  });

  it("edits no test but the declared retained ones: every other existing test (CPAA-C1, Option A, S0 to S3 behaviour, replay, admission, extension, workshop) is byte-identical to the base", () => {
    const actual = new Set([
      ...paths(git("-c", "core.fileMode=false", "diff", "--name-only", P5_S4_BASE, "--", "tests")),
      ...paths(git("ls-files", "--others", "--exclude-standard", "--", "tests")),
    ]);
    // any other edited or untracked test path fails here (S4's, plus the later P5 S5 and S6 slices' own declared retained and new tests)
    expect([...actual].sort()).toEqual(
      [
        ...new Set([
          ...P5_S4_RETAINED_TEST_PATHS,
          ...P5_S4_NEW_TEST_PATHS,
          ...P5_S5_RETAINED_TEST_PATHS,
          ...P5_S5_NEW_TEST_PATHS,
          ...P5_S6_RETAINED_TEST_PATHS,
          ...P5_S6_NEW_TEST_PATHS,
          ...SET_1_STRICT_S2_TEST_PATHS,
          ...SET_1_STRICT_S3_TEST_PATHS,
          ...P5_A_RETAINED_TEST_PATHS,
          ...P5_A_NEW_TEST_PATHS,
          ...P5_B1_RETAINED_TEST_PATHS,
          ...P5_B1_NEW_TEST_PATHS,
          ...SET_1_RELAY_TEST_PATHS,
          ...CIVIC_P0_TEST_PATHS,
          ...T_ACT2_R1_TEST_PATHS,
          ...T_ACT2_A1_TEST_PATHS,
          ...S1_W_TEST_PATHS,
          ...T_ACT2_A3_A2_TEST_PATHS,
          ...S1_B_TEST_PATHS,
          ...S1_C_TEST_PATHS,
          ...E_O1A_TEST_PATHS,
          ...E_O1B_TEST_PATHS,
          ...E_O2_TEST_PATHS,
          ...CI_1_TEST_PATHS,
          ...FORCE_1A_TEST_PATHS,
          ...V2_LANDING_NEW_TEST_PATHS,
          ...FORCE_2A_TEST_PATHS,
          ...P1_TEST_PATHS,
          ...FORCE_2B_TEST_PATHS,
          ...OFFICE_1_TEST_PATHS,
          ...FORCE_2C_TEST_PATHS,
          ...A5T_TEST_PATHS,
          ...WAIT_CHAT_1_TEST_PATHS,
          ...COLLECTION_ONE_TEST_PATHS,
          ...ARRIVE_CHAT_1_TEST_PATHS,
          ...AUDIT_FIX_1_TEST_PATHS,
          ...HOST_1A_TEST_PATHS,
          ...OFFICE_2A_TEST_PATHS,
          ...AUDIT_FIX_2_TEST_PATHS,
          ...ARRIVE_LOOK_1_TEST_PATHS,
          ...GATHER_DESTINATION_A_TEST_PATHS,
          ...GATHER_OTHERS_1_TEST_PATHS,
          ...TRUST_GM_TEST_PATHS,
        ]),
      ].sort(),
    );
    // every declared retained path exists at the base: S4 edits them, it does not introduce them
    for (const path of P5_S4_RETAINED_TEST_PATHS)
      expect(git("cat-file", "-e", `${P5_S4_BASE}:${path}`), path).toBeDefined();
    for (const path of P5_S4_NEW_TEST_PATHS)
      expect(() => git("cat-file", "-e", `${P5_S4_BASE}:${path}`), path).toThrow();
  });

  it("preserves the spec lock (no edit, no byte), the generated spec identity and the unmodified census generator byte for byte", () => {
    for (const file of [
      "spec/f027/spec-lock.json",
      "packages/contracts/src/spec-identity.ts",
      "tools/gen-gm-wait-catalogue.ts",
      "tools/check-spec.ts",
    ])
      expect(beforeSet1RelayOrP5B1(file), file).toEqual(git("show", `${P5_S4_BASE}:${file}`));
    expect(
      git("rev-parse", `${SET_1_RELAY_BASE}:spec/f027/spec-lock.json`).toString("utf8").trim(),
    ).toBe(git("rev-parse", `${P5_S4_BASE}:spec/f027/spec-lock.json`).toString("utf8").trim());
    expect(set1RelayPredecessorSpecDigest()).toBe(
      createHash("sha256").update(beforeSet1Relay("spec/f027/spec-lock.json")).digest("hex"),
    );
  });

  it("leaves admission, extension, commit, persistence, history, the registries, the S3 kernel and every producer the mechanism's tests drive byte-identical to the base", () => {
    for (const file of [
      // the admission, extension and commit paths: the mechanism is wired into none of them
      "packages/engine/src/owners/admission.ts",
      "packages/engine/src/owners/extension.ts",
      "packages/engine/src/owners/registry.ts",
      "packages/engine/src/owners/workshop/admission.ts",
      "packages/engine/src/owners/workshop/source.ts",
      "packages/engine/src/owners/workshop/production-auth.ts",
      "packages/engine/src/owners/workshop/notice-publication.ts",
      "packages/engine/src/owners/workshop/lane-x.ts",
      "packages/engine/src/commit/campaign-core.ts",
      "packages/engine/src/persistence/checkpoint-package.ts",
      "packages/engine/src/world/integrity.ts",
      "packages/engine/src/index.ts",
      "packages/engine/src/hash.ts",
      "packages/contracts/src/commit.ts",
      "packages/contracts/src/owner-fact.ts",
      "packages/contracts/src/ids.ts",
      "packages/contracts/src/index.ts",
      // the producers whose derivations the tests drive, and the S3 kernel: reused, never edited
      "packages/engine/src/pc-collection/adapter.ts",
      "packages/engine/src/pc-collection/determinations.ts",
      "packages/engine/src/population/admission.ts",
      "packages/engine/src/population/p5-q13-accounting.ts",
      // the dormant S0, S1 and S2 surfaces and the refusals that guard them
      "packages/engine/src/owners/pickup-possession.ts",
      "packages/engine/src/owners/pickup-release.ts",
      "packages/engine/src/owners/pickup-occupancy.ts",
    ])
      expect(
        beforeTActA3A2Over(beforeTActA1Over(beforeGatherOthersOver(beforeSet1RelayOrP5B1)))(file),
        file,
      ).toEqual(git("show", `${P5_S4_BASE}:${file}`));
  });

  it("rotates the census once: every manifest the base retained is byte-identical, and exactly one is added (then P5 S5's and S6's later ones)", () => {
    const archived = paths(git("ls-tree", "-r", "--name-only", P5_S4_BASE, "--", directory));
    expect(
      paths(git("diff", "--name-only", "--diff-filter=DMRT", P5_S4_BASE, "--", directory)),
    ).toEqual([]);
    expect(
      readdirSync(directory)
        .map((name) => `${directory}/${name}`)
        .filter((path) => !archived.includes(path)),
    ).toEqual(
      [
        `${directory}/${P5_S4_CATALOGUE}.json`,
        `${directory}/${P5_S5_CATALOGUE}.json`,
        `${directory}/${P5_S6_CATALOGUE}.json`,
        SET_1_STRICT_S2_MANIFEST,
        SET_1_STRICT_S3_MANIFEST,
        P5_A_MANIFEST,
        P5_B1_MANIFEST,
        SET_1_RELAY_MANIFEST,
        CIVIC_P0_MANIFEST,
        T_ACT2_R1_MANIFEST,
        T_ACT2_A1_MANIFEST,
        S1_W_MANIFEST,
        T_ACT2_A3_A2_MANIFEST,
        S1_B_MANIFEST,
        S1_C_MANIFEST,
        E_O1A_MANIFEST,
        E_O1B_MANIFEST,
        E_O2_MANIFEST,
        FORCE_1A_MANIFEST,
        V2_LANDING_MANIFEST,
        FORCE_2A_MANIFEST,
        P1_MANIFEST,
        FORCE_2B_MANIFEST,
        OFFICE_1_MANIFEST,
        FORCE_2C_MANIFEST,
        A5T_MANIFEST,
        WAIT_CHAT_1_MANIFEST,
        COLLECTION_ONE_MANIFEST,
        ARRIVE_CHAT_1_MANIFEST,
        AUDIT_FIX_1_MANIFEST,
        OFFICE_2A_MANIFEST,
        AUDIT_FIX_2_MANIFEST,
        ARRIVE_LOOK_1_MANIFEST,
        GATHER_DESTINATION_A_MANIFEST,
        GATHER_OTHERS_1_MANIFEST,
        ...TRUST_GM_MANIFESTS,
      ].sort(),
    );
    expect(archived).toContain(`${directory}/${P5_S4_PREVIOUS_CATALOGUE}.json`);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(P5_S4_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(TRUST_GM_2_CATALOGUE);
  });
});

describe("P5 S4 catalogue chain", () => {
  it("chains the catalogue after S3's: S4's previous identity is the pointer at the base, and both stay retained", () => {
    expect(
      git("show", `${P5_S4_BASE}:packages/engine/src/gm-wait-catalogue-current.ts`).toString(
        "utf8",
      ),
    ).toMatch(new RegExp(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\\s*"${P5_S4_PREVIOUS_CATALOGUE}"`));
    expect(P5_S4_CATALOGUE).not.toBe(P5_S4_PREVIOUS_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(P5_S4_PREVIOUS_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(P5_S4_CATALOGUE);
  });
});

describe("P5 S4 superseded PR-only catalogue identity", () => {
  it("treats the first candidate's catalogue as superseded, not as accepted main history: absent from main, from the archive, from the retained list, and not the current identity", () => {
    expect(P5_S4_SUPERSEDED_PR_ONLY_CATALOGUES).toHaveLength(1);
    const onDisk = readdirSync(directory);
    for (const digest of P5_S4_SUPERSEDED_PR_ONLY_CATALOGUES) {
      // never merged: not at the base main
      expect(
        () => git("cat-file", "-e", `${P5_S4_BASE}:${directory}/${digest}.json`),
        `${digest} @ ${P5_S4_BASE}`,
      ).toThrow();
      // not carried forward: no manifest file, no retained entry, not the pointer
      expect(onDisk, digest).not.toContain(`${digest}.json`);
      expect(GM_WAIT_CATALOGUE_RETAINED_SHA256, digest).not.toContain(digest);
      expect(GM_WAIT_CATALOGUE_CURRENT_SHA256, digest).not.toBe(digest);
      expect(P5_S4_CATALOGUE, digest).not.toBe(digest);
    }
  });
});

describe("P5 S4 census: no kind, and nothing but one source fingerprint moved", () => {
  const before = manifest(P5_S4_PREVIOUS_CATALOGUE);
  const after = manifest(P5_S4_CATALOGUE);

  it("registers no kind, provider, stage, site, route, trigger or rule: every census part but the policy is identical", () => {
    for (const part of Object.keys(before).filter((k) => k !== "policy"))
      expect(after[part], part).toEqual(before[part]);
    expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
  });

  it("changes the policy only by the one source fingerprint the mechanism adds: no existing fingerprint moved", () => {
    type Fingerprint = { path: string; sha256: string };
    const files = (m: typeof after) => m.policy.source_policy.files as Fingerprint[];
    const [was, now] = [
      new Map(files(before).map((f) => [f.path, f.sha256])),
      new Map(files(after).map((f) => [f.path, f.sha256])),
    ];
    expect([...now.keys()].filter((p) => !was.has(p))).toEqual([P5_S4_MODULE_PATH]);
    expect([...was.keys()].filter((p) => !now.has(p))).toEqual([]);
    expect([...was].filter(([p, h]) => now.get(p) !== h)).toEqual([]);
    // and the rest of the policy is untouched
    const { source_policy: _a, ...restBefore } = before.policy;
    const { source_policy: _b, ...restAfter } = after.policy;
    void _a;
    void _b;
    expect(restAfter).toEqual(restBefore);
    const { files: _c, ...sourceBefore } = before.policy.source_policy;
    const { files: _d, ...sourceAfter } = after.policy.source_policy;
    void _c;
    void _d;
    expect(sourceAfter).toEqual(sourceBefore);
    // the module's fingerprint is the unmodified generator's own canonical hash of its syntax (not its raw bytes): whether it is
    // CURRENT is what `gen-gm-wait-catalogue.ts --check` proves, and the retained census tests run it
    expect(now.get(P5_S4_MODULE_PATH)).toMatch(/^[0-9a-f]{64}$/);
  });
});
