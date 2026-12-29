import { TRUST_GM_2_CATALOGUE } from "../support/trust-gm-2-scoped-deltas.ts";
import { beforeGatherOthersOver } from "../support/gather-others-1-scoped-deltas.ts";
import {
  TRUST_GM_MANIFESTS,
  TRUST_GM_SOURCE_PATHS,
  TRUST_GM_TEST_PATHS,
} from "../support/trust-gm-1-scoped-deltas.ts";
import {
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
  FORCE_1A_MANIFEST,
  FORCE_1A_SOURCE_PATHS,
  FORCE_1A_TEST_PATHS,
  beforeForce1aOver,
} from "../support/force-1a-scoped-deltas.ts";
import {
  FORCE_2A_MANIFEST,
  FORCE_2A_SOURCE_PATHS,
  FORCE_2A_TEST_PATHS,
  beforeForce2aOver,
} from "../support/force-2a-scoped-deltas.ts";
import {
  FORCE_2B_MANIFEST,
  FORCE_2B_SOURCE_PATHS,
  FORCE_2B_TEST_PATHS,
} from "../support/force-2b-scoped-deltas.ts";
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
// P5 S3 (conformance half) — the dormant Population Q13 kernel classifies EXACTLY the Population kinds the registry holds, with the
// roles the existing workforce-carrier conformance gives them, parses each with the registered schema, adds no new surface, and
// creates no authority-shaped name. Behaviour is judged in tests/integration/p5-s3-q13-accounting.test.ts; the static perimeter in
// tests/security/p5-s3-static-boundary.test.ts. Nothing here reads a clock, a campaign or the network.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CohortFactSchema,
  PopulationBasisSchema,
  PopulationCommitmentRegisterSchema,
  PopulationPcOccupancySchema,
  PopulationPcRepresentationSchema,
  PopulationWorkforceScopeSchema,
  PopulationWorkshopPickupOccupancySchema,
  ReconciliationCloseSchema,
} from "@immortalis/contracts";
import {
  GM_WAIT_CATALOGUE_CURRENT_SHA256,
  GM_WAIT_CATALOGUE_RETAINED_SHA256,
} from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { ALL_FACT_KINDS } from "../../packages/engine/src/owners/registry.ts";
import * as kernel from "../../packages/engine/src/population/p5-q13-accounting.ts";
import {
  P5_S3_BASE,
  P5_S3_CATALOGUE,
  P5_S3_DISPATCH_BASE,
  P5_S3_KERNEL_PATH,
  P5_S3_NEW_TEST_PATHS,
  P5_S3_PACKAGE_PATHS,
  P5_S3_PREVIOUS_CATALOGUE,
  P5_S3_RETAINED_TEST_PATHS,
  P5_S3_SUPERSEDED_PR_ONLY_CATALOGUES,
} from "../support/p5-s3-scoped-deltas.ts";
import {
  P5_S4_CATALOGUE,
  P5_S4_NEW_TEST_PATHS,
  P5_S4_PACKAGE_PATHS,
  P5_S4_RETAINED_TEST_PATHS,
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
import { SET_1_STRICT_S1_CATALOGUE } from "../support/set-1-strict-s1-scoped-deltas.ts";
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
const POPULATION = ALL_FACT_KINDS.filter((k) => k.owner === "population");

/** the schema each classified Population kind must be parsed with: the kernel's casts are sound only while this holds */
const EXPECTED_SCHEMA = {
  population_ledger: PopulationBasisSchema,
  population_close: ReconciliationCloseSchema,
  population_cohort: CohortFactSchema,
  population_commitment: PopulationCommitmentRegisterSchema,
  population_pc_occupancy: PopulationPcOccupancySchema,
  population_pc_representation: PopulationPcRepresentationSchema,
  population_workforce_scope: PopulationWorkforceScopeSchema,
  population_workshop_pickup_occupancy: PopulationWorkshopPickupOccupancySchema,
} as const;

describe("the Q13 kernel's carrier classification is the registry's, exactly", () => {
  it("classifies every registered Population kind and no other", () => {
    expect(Object.keys(kernel.Q13_POPULATION_CARRIER_ROLES).sort()).toEqual(
      POPULATION.map((k) => k.id).sort(),
    );
  });

  it("gives each kind the role the existing workforce-carrier conformance gives it (that file is not edited)", () => {
    const legacy = readFileSync(
      join(ROOT, "tests/conformance/workforce-carriers-conformance.test.ts"),
      "utf8",
    );
    const table = Object.fromEntries(
      [
        ...legacy.matchAll(
          /^\s+(population_\w+): "(PRIMARY_CARRIER|DERIVED_FROM_LEDGERS|CLAIM_ON_LEDGER_UNITS|PC_OWN_FACT)"/gm,
        ),
      ].map((m) => [m[1], m[2]]),
    );
    expect(Object.keys(table).length).toBe(POPULATION.length);
    expect({ ...kernel.Q13_POPULATION_CARRIER_ROLES }).toEqual(table);
    expect(
      Object.values(kernel.Q13_POPULATION_CARRIER_ROLES).filter((r) => r === "PRIMARY_CARRIER"),
    ).toHaveLength(1);
  });

  it("parses each classified kind with the schema its contract defines (the kernel's value casts rest on this)", () => {
    for (const kind of POPULATION) {
      const expected = EXPECTED_SCHEMA[kind.id as keyof typeof EXPECTED_SCHEMA];
      expect(expected, kind.id).toBeDefined();
      expect(
        kind.valueSchema === expected,
        `${kind.id} is registered with its contract schema`,
      ).toBe(true);
    }
  });

  it("the role table is frozen: a caller cannot reclassify a kind", () => {
    expect(Object.isFrozen(kernel.Q13_POPULATION_CARRIER_ROLES)).toBe(true);
    expect(() => {
      (kernel.Q13_POPULATION_CARRIER_ROLES as Record<string, string>).population_ledger =
        "PC_OWN_FACT";
    }).toThrow();
    expect(kernel.Q13_POPULATION_CARRIER_ROLES.population_ledger).toBe("PRIMARY_CARRIER");
  });
});

describe("the Q13 kernel adds no surface and names no authority", () => {
  it("exports exactly the functions and the role table, nothing else at runtime", () => {
    expect(Object.keys(kernel).sort()).toEqual(
      [
        "Q13_POPULATION_CARRIER_ROLES",
        "censusPopulationCarriers",
        "deriveQ13Representation",
        "deriveQ13Scope",
        "verifyQ13Currentness",
      ].sort(),
    );
  });

  it("no exported or declared name is authority-shaped (receipt, token, permit, qualification, grant, admission, publication)", () => {
    const src = readFileSync(
      join(ROOT, "packages/engine/src/population/p5-q13-accounting.ts"),
      "utf8",
    );
    // every identifier the module declares or exports
    const names = new Set(
      [...src.matchAll(/\b(?:export\s+)?(?:const|function|interface|type)\s+([A-Za-z0-9_]+)/g)].map(
        (m) => m[1]!,
      ),
    );
    expect(names.size).toBeGreaterThan(10);
    for (const n of names)
      expect(n, n).not.toMatch(
        /receipt|token|permit|qualif|grant|admit|admission|publish|authori[sz]|approv/i,
      );
    // the refusal codes, verdict words and carrier roles are plain statements about a view, never a permission
    for (const word of ["DERIVED", "CURRENT", "WITHHELD", "COMPLETE"])
      expect(src).toContain(`"${word}"`);
    expect(src).not.toMatch(
      /verdict: "(?:QUALIFIED|ADMITTED|PUBLISHED|AUTHORISED|AUTHORIZED|ELIGIBLE|PASS)"/,
    );
  });

  it("states what it is not, in its own header (no receipt, qualification, adoption or default positive)", () => {
    const src = readFileSync(
      join(ROOT, "packages/engine/src/population/p5-q13-accounting.ts"),
      "utf8",
    );
    for (const claim of [
      "pure, deterministic, nonwriting",
      "NOT exported from the engine index",
      "not a receipt, permission, qualification, adoption or eligibility verdict",
      "not a default positive",
      "noncanonical",
    ])
      expect(src, claim).toContain(claim);
  });

  it("candidate values are formed with the unchanged contract schemas only", () => {
    const src = readFileSync(
      join(ROOT, "packages/engine/src/population/p5-q13-accounting.ts"),
      "utf8",
    );
    expect(src).toContain("PopulationWorkforceScopeSchema.safeParse(");
    expect(src).toContain("PopulationPcRepresentationSchema.safeParse(");
    // no schema of its own: the module declares no zod schema and no contract type
    expect(src).not.toMatch(/\bz\.(?:object|strictObject|enum|literal|string|number)\b/);
    expect(src).not.toMatch(/from "zod"/);
  });
});

describe("the contracts the kernel relies on are unchanged by S3", () => {
  it("the workforce scope and representation schemas accept their legacy fixtures and reject an added field", () => {
    const scope = {
      locality: { world_id: "w", locus_id: "l" },
      scope: { statement: "x" },
      representations: [],
      accounted: [],
      determined_at: { unit: "t", value: 1 },
      committer: { owner: "population", facet: "population_workforce_scope" },
    };
    const rep = {
      pc_id: "pc",
      status: "OUTSIDE_AGGREGATE",
      locality: { world_id: "w", locus_id: "l" },
      ledgers: [],
      scope: { fact_key: "population-scope/w/l/workforce", version: 1 },
      determined_at: { unit: "t", value: 1 },
      committer: { owner: "population", facet: "population_pc_occupancy" },
    };
    // an added field is refused by the strict schemas: the kernel can add no authority-shaped field to a candidate
    expect(PopulationWorkforceScopeSchema.safeParse({ ...scope, receipt: "r" }).success).toBe(
      false,
    );
    expect(PopulationPcRepresentationSchema.safeParse({ ...rep, receipt: "r" }).success).toBe(
      false,
    );
    expect(PopulationPcRepresentationSchema.safeParse(rep).success).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// Scoped source custody: what S3 shipped, and what it did not touch (the pattern of tests/conformance/p5-s2-source.test.ts).
// ---------------------------------------------------------------------------------------------
const git = (...args: string[]) => execFileSync("git", args, { maxBuffer: 16 * 1024 * 1024 });
const paths = (out: Buffer) => out.toString("utf8").split("\n").filter(Boolean);
const directory = "packages/engine/gm-wait-catalogue/manifests";
const manifest = (digest: string) =>
  JSON.parse(readFileSync(`${directory}/${digest}.json`, "utf8"));

describe("P5 S3 scoped source custody", () => {
  it("accounts for the exact shipped scope: the kernel, the regenerated catalogue and nothing else (no spec, tool, workflow, generator, host, operator or protocol edit)", () => {
    const roots = ["apps", "packages", "spec", "tools", ".github", ".dockerignore"];
    const actual = new Set([
      ...paths(git("-c", "core.fileMode=false", "diff", "--name-only", P5_S3_BASE, "--", ...roots)),
      ...paths(git("ls-files", "--others", "--exclude-standard", "--", ...roots)),
    ]);
    expect([...actual].sort()).toEqual(
      [
        ...new Set([
          ...P5_S3_PACKAGE_PATHS,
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
    expect(actual.has(P5_S3_KERNEL_PATH)).toBe(true);
  });

  it("edits no test but the declared retained ones: every other existing test (CPAA-C1, Option A, S0, S1, S2 behaviour, replay, admission) is byte-identical to the base", () => {
    const actual = new Set([
      ...paths(git("-c", "core.fileMode=false", "diff", "--name-only", P5_S3_BASE, "--", "tests")),
      ...paths(git("ls-files", "--others", "--exclude-standard", "--", "tests")),
    ]);
    // any other edited or untracked test path fails here
    // (S3's, plus the later P5 S4, S5 and S6 slices' own declared retained and new tests)
    expect([...actual].sort()).toEqual(
      [
        ...new Set([
          ...P5_S3_RETAINED_TEST_PATHS,
          ...P5_S3_NEW_TEST_PATHS,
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
    // every declared retained path exists at the base: S3 edits them, it does not introduce them
    for (const path of P5_S3_RETAINED_TEST_PATHS)
      expect(git("cat-file", "-e", `${P5_S3_BASE}:${path}`), path).toBeDefined();
    for (const path of P5_S3_NEW_TEST_PATHS)
      expect(() => git("cat-file", "-e", `${P5_S3_BASE}:${path}`), path).toThrow();
  });

  it("preserves the spec lock (no edit, no byte), the generated spec identity and the unmodified census generator byte for byte", () => {
    for (const file of [
      "spec/f027/spec-lock.json",
      "packages/contracts/src/spec-identity.ts",
      "tools/gen-gm-wait-catalogue.ts",
      "tools/check-spec.ts",
    ])
      // byte-identical to the re-pinned main AND to the dispatch base: the integration changed neither
      for (const base of [P5_S3_BASE, P5_S3_DISPATCH_BASE])
        expect(beforeSet1RelayOrP5B1(file), `${file} @ ${base}`).toEqual(
          git("show", `${base}:${file}`),
        );
    for (const base of [P5_S3_BASE, P5_S3_DISPATCH_BASE])
      expect(
        git("rev-parse", `${SET_1_RELAY_BASE}:spec/f027/spec-lock.json`).toString("utf8").trim(),
        base,
      ).toBe(git("rev-parse", `${base}:spec/f027/spec-lock.json`).toString("utf8").trim());
    expect(set1RelayPredecessorSpecDigest()).toBe(
      createHash("sha256").update(beforeSet1Relay("spec/f027/spec-lock.json")).digest("hex"),
    );
  });

  it("leaves every legacy derivation, validator, admission, schema and registry the kernel reuses byte-identical to the base, and the S0, S1 and S2 reserved surfaces with them", () => {
    for (const file of [
      "packages/engine/src/pc-collection/determinations.ts",
      "packages/engine/src/pc-collection/derive.ts",
      "packages/engine/src/owners/registry.ts",
      "packages/engine/src/owners/admission.ts",
      "packages/engine/src/population/admission.ts",
      "packages/engine/src/index.ts",
      "packages/engine/src/hash.ts",
      "packages/contracts/src/population.ts",
      "packages/contracts/src/pc-collection.ts",
      "packages/contracts/src/index.ts",
      // S0, S1 and S2's dormant surfaces and the refusals that guard them
      "packages/contracts/src/workshop-pickup-possession.ts",
      "packages/contracts/src/workshop-pickup-release.ts",
      "packages/contracts/src/workshop-pickup-occupancy.ts",
      "packages/engine/src/owners/pickup-possession.ts",
      "packages/engine/src/owners/pickup-release.ts",
      "packages/engine/src/owners/pickup-occupancy.ts",
      "packages/engine/src/commit/campaign-core.ts",
      "packages/engine/src/persistence/checkpoint-package.ts",
      "packages/engine/src/world/integrity.ts",
      // the existing legacy conformance whose classification the kernel mirrors is not edited to fit it (read as it stood before FORCE-1a,
      // whose one new Population kind that inventory exists to force into it)
      "tests/conformance/workforce-carriers-conformance.test.ts",
    ])
      expect(
        beforeForce2aOver(
          beforeForce1aOver(
            beforeTActA3A2Over(beforeTActA1Over(beforeGatherOthersOver(beforeSet1RelayOrP5B1))),
          ),
        )(file),
        file,
      ).toEqual(git("show", `${P5_S3_BASE}:${file}`));
  });

  it("rotates the census once: every manifest the base retained is byte-identical, and exactly one is added (then P5 S4's, S5's and S6's later ones)", () => {
    const archived = paths(git("ls-tree", "-r", "--name-only", P5_S3_BASE, "--", directory));
    expect(
      paths(git("diff", "--name-only", "--diff-filter=DMRT", P5_S3_BASE, "--", directory)),
    ).toEqual([]);
    expect(
      readdirSync(directory)
        .map((name) => `${directory}/${name}`)
        .filter((path) => !archived.includes(path)),
    ).toEqual(
      [
        `${directory}/${P5_S3_CATALOGUE}.json`,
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
    expect(archived).toContain(`${directory}/${P5_S3_PREVIOUS_CATALOGUE}.json`);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(P5_S3_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(TRUST_GM_2_CATALOGUE);
  });
});

describe("P5 S3 re-pin to main after SET-1 strict setup S1, and the superseded PR-only catalogue identities", () => {
  it("keeps the dispatch base as historical evidence: it is an ancestor of the re-pinned main, and everything it archived is still byte-identical there", () => {
    expect(P5_S3_DISPATCH_BASE).toBe("e7e618391621eb42286a2582ac4f554b0c8ac5f2");
    expect(P5_S3_BASE).not.toBe(P5_S3_DISPATCH_BASE);
    // throws (non-zero exit) if the dispatch base is not an ancestor of the re-pinned base
    git("merge-base", "--is-ancestor", P5_S3_DISPATCH_BASE, P5_S3_BASE);
    expect(
      paths(git("diff", "--name-only", "--diff-filter=DMRT", P5_S3_DISPATCH_BASE, "--", directory)),
    ).toEqual([]);
  });

  it("chains the catalogue after SET-1's: S3's previous identity is SET-1's current one, and both of SET-1's manifests stay retained", () => {
    expect(P5_S3_PREVIOUS_CATALOGUE).toBe(SET_1_STRICT_S1_CATALOGUE);
    expect(
      git("show", `${P5_S3_BASE}:packages/engine/src/gm-wait-catalogue-current.ts`).toString(
        "utf8",
      ),
    ).toContain(`"${P5_S3_PREVIOUS_CATALOGUE}"`);
    expect(P5_S3_CATALOGUE).not.toBe(P5_S3_PREVIOUS_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(P5_S3_PREVIOUS_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(P5_S3_CATALOGUE);
  });

  it("treats the earlier PR-only catalogue identities as superseded, not as accepted main history: absent from main, from the archive, from the retained list, and not the current identity", () => {
    expect(P5_S3_SUPERSEDED_PR_ONLY_CATALOGUES).toHaveLength(2);
    const onDisk = readdirSync(directory);
    for (const digest of P5_S3_SUPERSEDED_PR_ONLY_CATALOGUES) {
      // never merged: not at the re-pinned main, and not at the dispatch base
      for (const base of [P5_S3_BASE, P5_S3_DISPATCH_BASE])
        expect(
          () => git("cat-file", "-e", `${base}:${directory}/${digest}.json`),
          `${digest} @ ${base}`,
        ).toThrow();
      // not carried forward: no manifest file, no retained entry, not the pointer
      expect(onDisk, digest).not.toContain(`${digest}.json`);
      expect(GM_WAIT_CATALOGUE_RETAINED_SHA256, digest).not.toContain(digest);
      expect(GM_WAIT_CATALOGUE_CURRENT_SHA256, digest).not.toBe(digest);
      expect(P5_S3_CATALOGUE, digest).not.toBe(digest);
    }
  });
});

describe("P5 S3 census: no kind, and nothing but one source fingerprint moved", () => {
  const before = manifest(P5_S3_PREVIOUS_CATALOGUE);
  const after = manifest(P5_S3_CATALOGUE);

  it("registers no kind, provider, stage, site, route, trigger or rule: every census part but the policy is identical", () => {
    for (const part of Object.keys(before).filter((k) => k !== "policy"))
      expect(after[part], part).toEqual(before[part]);
    expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
  });

  it("changes the policy only by the one source fingerprint the kernel adds: no existing fingerprint moved", () => {
    type Fingerprint = { path: string; sha256: string };
    const files = (m: typeof after) => m.policy.source_policy.files as Fingerprint[];
    const [was, now] = [
      new Map(files(before).map((f) => [f.path, f.sha256])),
      new Map(files(after).map((f) => [f.path, f.sha256])),
    ];
    expect([...now.keys()].filter((p) => !was.has(p))).toEqual([P5_S3_KERNEL_PATH]);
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
    // the kernel's fingerprint is the unmodified generator's own canonical hash of the module's syntax (not its raw bytes):
    // whether it is CURRENT is what `gen-gm-wait-catalogue.ts --check` proves, and the retained census tests run it
    expect(now.get(P5_S3_KERNEL_PATH)).toMatch(/^[0-9a-f]{64}$/);
  });
});
