import { predecessorHash } from "../support/act-1a1-predecessor.ts";
// Zero-confirmation request-evidence composition: interface digests only; owner/spec pins remain unchanged.
// PR91 BLUE HOLD composition: readable review adaptation and exact private binding recovery; frozen owners/source locks unchanged.
// Composed implementation pin update: BLUE two-review brief 40620af901e0812d8b30fbaaa33f4bf3. Frozen sources/owners unchanged.
// Conformance evidence for the Initial Local Population & Residency Cohort slice (@immortalis/operator `establish-population`).
// Authority: BLUE v5.2-A1 bounded implementation brief (native pin 2026-10-22T07:02:36.427Z) on main
// 40527749b68781f008c6b59e97f5cf90db24618b. Governing lock: spec/f027/spec-lock.json (F-027 v1.0), unchanged. This slice adds operator
// code, tests and a document only: no contracts, engine, protocol or testkit module, no owner, schema, source pin, gate or status moved.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CohortRefSchema,
  EstablishLedgerInputSchema,
  FACET_POPULATION_STATE,
  OWNER_POPULATION,
  PopulationUnitSchema,
  populationCohortKey,
  populationLedgerKey,
} from "@immortalis/contracts";
import * as operator from "@immortalis/operator";
import { code, gates, register } from "../support/f027.ts";

const DOC = "docs/initial-population-admission-foundation.md";
const sha = predecessorHash;

/** Everything the slice composes or must leave untouched, exactly as it stood at main 40527749b68781f008c6b59e97f5cf90db24618b. */
// Not listed here, on purpose: every source file PR #94 changed after this suite's base (spec/f027/spec-lock.json, packages/engine/src/owners/registry.ts
// and the other files named in tests/support/historical-pin-inventory.ts). "Byte-identical to the base" is no longer true of them, so the base's
// values are kept there as history (with their commit) and today's only in tests/support/present-day-identities.ts, never in this map.
const UNCHANGED: Record<string, string> = {
  "spec/f027/open-gates.yaml": "cbfd4f8ced95951e967156e9f12b035e49d406aad1e274946f18ffd37af3f503",
  "spec/f027/acceptance-register.yaml":
    "932405d3c1e9009bffe964002f54bf584d59665ffb45fcefb87902d719243e51",
  "packages/contracts/src/population.ts":
    "68b17151e1b359440c6481ff093adcdfa299577ccf7cb77452bbdfaabebb07d9",
  "packages/contracts/src/world-foundation.ts":
    "571a02c42970cea354a4b537627645246e42168b59de1e88196ff8844ee9cc72",
  "packages/contracts/src/temporal.ts":
    "26d994f36641b712c6623dd9bdf559ff993a7acc116484a4e19e3f151a24e13b",
  "packages/engine/src/population/adapter.ts":
    "d228778def292e049d5acdc3eabdbfd98529cfb4a153f9c8ced5db459edb392d",
  // A01 changes Population admission. Its historical SHA-256 at this suite's named base remains
  // 352659bcfb65d4b996950c19ba487a8e5163a852fb9b61b0be65ff9c72af628e; it is no longer a working-tree identity.
  // A03 changes additiveTotal. The immutable 40527749 derive.ts pin is verified by the RP-2 provenance check.
  "packages/engine/src/population/provider.ts":
    "794b2f6b876e4d1c75602534580be7dfbe7ba4fc8bbed6c7a291746449c17dcf",
  "packages/engine/src/population/declaration.ts":
    "e6a2a964d7df5dcb8ac229bad9a6dd7af97b27443a9b7667c50116673bd84b92",
  "packages/engine/src/population/barrier.ts":
    "f9e49354a379144fb3244ce33b2f758f4eb459aabd8aeb13183168eabdfeec1b",
  // A01 also changes Population verification. Its original named-base SHA-256 remains
  // a34b8d131e542f41556b0a3beb629fd40b1d83b0b9bd6a51b3621ca90156ae09; history is preserved, not compared with today's code.
  // ROADBED R3-T25 freight: packages/engine/src/temporal/coordinator.ts is a recorded scoped delta of the freight slice (pinned in freight-profile-conformance)
  "packages/operator/src/locality.ts":
    "21017648d2b7eab1972b29384c27c4a65534352f03d5eaae218dbd52264fc057",
  "packages/operator/src/additional-source.ts":
    "756446981c46c1c3c4a49c929709be3142dd922c95cbf864d8052529972c2970",
  "packages/operator/src/additional-locality.ts":
    "744847bc53de4c51ae9ef1ce11f4b4d3b648e4d163c1c96c36c2472a7e43a24f",
  "packages/operator/src/production-reserve.ts":
    "782be5d8ee6bb559c68ef6ae9e94c52b4b0bd20ec215db2c06e7ff7ba50933bc",
  "packages/operator/src/commands.ts":
    "c0288a5d8f9326fa3427d0f92f07ff5e625beee7bfb5d34719d1c30806c1e9da",
  "packages/operator/src/session.ts":
    "256cc35dde918316c5bbeaf885d266148988ec79c37c57adb6e3ed737936e990",
  // packages/operator/src/ledger.ts: A5-T added its travel intent; pinned at its exact predecessor and successor in
  // tests/support/a5t-scoped-deltas.ts
  "packages/operator/src/ooc.ts":
    "082877d345b80e61f7e8f962e26b25a971377acf5859cabd1078d78dbbbd348e",
  "packages/operator/src/terminal.ts":
    "1e2486167cc16a30ae52a15b8059d73e44f4d68dbd7f51b79ee936ca73a2708e",
};

describe("nothing outside the operator is touched", () => {
  it("the remaining byte-identity pins still hold for the unchanged inputs to this slice", () => {
    for (const [file, hash] of Object.entries(UNCHANGED)) expect(sha(file), file).toBe(hash);
  });

  it("PF-6/F-028 stays not activated and blocked, and no acceptance row carries this slice as evidence", () => {
    expect(gates.find((g) => g.id === "PF-6/F-028")?.status).toBe("NOT_ACTIVATED_BLOCKED");
    for (const row of register)
      expect(JSON.stringify(row), row.id).not.toMatch(
        /initial-population|establish-population|InitialPopulationAdmission/,
      );
    expect(register.find((r) => r.id === "IA-07")?.status).toBe("BLOCKED");
  });

  it("the ledger input, unit and Cohort reference are the unchanged strict contracts with their unchanged fields, keys and owner assignment", () => {
    expect(Object.keys(EstablishLedgerInputSchema.shape).sort()).toEqual(
      ["ledger_id", "locus_id", "point", "unit_class", "units", "world_id"].sort(),
    );
    expect(Object.keys(PopulationUnitSchema.shape).sort()).toEqual(
      ["burden_allocation", "presence", "residence", "unit_id"].sort(),
    );
    expect(Object.keys(CohortRefSchema.shape).sort()).toEqual(
      [
        "cardinality_semantics",
        "cohort_id",
        "count_custodian",
        "criterion",
        "form",
        "indexed_fact",
        "invalidators",
        "membership_basis",
        "overlap",
        "retention",
        "retirement",
        "scope",
        "temporal_read",
        "unit_class",
      ].sort(),
    );
    expect(populationLedgerKey("l-1")).toBe("population/l-1/ledger");
    expect(populationCohortKey("l-1", "c-1")).toBe("population/l-1/cohort/c-1");
    expect([OWNER_POPULATION, FACET_POPULATION_STATE]).toEqual(["population", "population_state"]);
    expect(EstablishLedgerInputSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(readFileSync("packages/engine/src/owners/registry.ts", "utf8")).toMatch(
      /population_ledger/,
    );
  });
});

describe("the command reuses the existing owner operations in dependency order and adds no surface", () => {
  const src = code("packages/operator/src/initial-population.ts");

  it("composes establishLedger then instantiateCohort and the existing session, confirmation and locality reads", () => {
    expect(src).toContain("establishLedger(");
    expect(src).toContain("instantiateCohort(");
    expect(src).toContain("LocalOperatorSession.open(");
    expect(src).toContain("requestOperatorConfirmation(");
    expect(src).toContain("establishedLocality(");
    expect(src).toContain("EstablishLedgerInputSchema");
    expect(src).toContain("CohortRefSchema");
    // the live commit loop publishes the ledger stage before the Cohort stage
    const live = src.replace(
      /async function dryRun[\s\S]*?\n}\n(?=\s*export interface Establish)/,
      "",
    );
    expect(live.indexOf("population.establishLedger(")).toBeGreaterThan(-1);
    expect(live.indexOf("population.establishLedger(")).toBeLessThan(
      live.indexOf("population.instantiateCohort("),
    );
  });

  it("invents no persistence: no ledger, pin or receipt format is read or written, and no package is created", () => {
    expect(src).not.toMatch(/IntentLedger|readPin|writePin|createExclusive|writeFileDurable/);
    expect(src).not.toMatch(/mkdirSync\(\s*params\.campaignDir/);
    expect(src).not.toMatch(/CanonicalCampaign\.create\(\s*params\.campaignDir/);
  });

  it("owns no time, close, envelope, actor, labour or movement surface — time is only READ, and a stated first close only registered", () => {
    // the dry run gives its throwaway package the campaign's time; the operator's campaign is never given one
    const live = src.replace(
      /async function dryRun[\s\S]*?\n}\n(?=\s*export interface Establish)/,
      "",
    );
    expect(live).not.toBe(src);
    expect(live).not.toMatch(/establishCanonicalTime/);
    expect(src).not.toMatch(
      /populationStageProvider|\.advance\(|PcMovement|ActorState|handoverExistingActor|travel_duration|ConsequenceEnvelope|CohortResultSchema|composeCohortResult/,
    );
    // the one place time appears is the read-only check of the committed state against the ledger's point
    expect(src).toContain("TEMPORAL_STATE_KEY");
    expect(src).toContain("timeEquals(");
    // (and, once more, whether a still unregistered first close has already passed)
    expect(src.match(/getFact\(TEMPORAL_STATE_KEY\)/g)).toHaveLength(2);
    expect(src).toMatch(
      /new TemporalCoordinator\(store, new StageProviderRegistry\(\)\)\.registerObject\(/,
    );
  });

  it("is exported by the operator package and by nothing as a host-callable tool", () => {
    expect(typeof operator.establishInitialPopulation).toBe("function");
    expect(typeof operator.readInitialPopulationFile).toBe("function");
    expect(typeof operator.initialPopulationId).toBe("function");
    expect(typeof operator.expectedLedger).toBe("function");
    expect(typeof operator.expectedCohort).toBe("function");
  });

  it("the CLI lists exactly one new command, with its one new option, and documents the pre-play boundary", () => {
    expect(operator.USAGE).toContain("establish-population --campaign <dir>");
    expect(operator.USAGE).toContain("--population-file <file>");
    expect(operator.USAGE).toContain("docs/initial-population-admission-foundation.md");
  });
});

describe("the document states what the slice is and is not", () => {
  const doc = existsSync(DOC) ? readFileSync(DOC, "utf8") : "";
  it("exists, pins the brief and the base, and keeps every gate where it was", () => {
    expect(doc).toContain("2026-10-22T07:02:36.427Z");
    expect(doc).toContain("40527749b68781f008c6b59e97f5cf90db24618b");
    expect(doc).toContain("2df29edfd08b1fb986666c94153f9432cf227324");
    expect(doc).toContain("F-028/OB-030 remains Blocked");
  });
  it("pins the FORCE-1a brief that added the optional first close, and says what it is not", () => {
    expect(doc).toContain("2026-12-23T13:19:52.278Z");
    expect(doc).toContain("6239fdc466d95a4da760661e118fea3188e502ed");
    expect(doc).toContain("Nothing is run and no time is advanced");
    expect(doc).toContain("canon does not hold its words");
  });
  it("claims no actor, mind, labour, demography, perception, collection or Cohort outcome", () => {
    expect(doc).toContain("not a Named Actor or any actor");
    expect(doc).toContain("not a labour supply");
    expect(doc).toContain("not a close and not a Cohort outcome");
    expect(doc).toContain("A Population Unit is not a Named Actor");
    expect(doc).toContain("does not prove live NPC action, social behaviour, labour or any actor");
    expect(doc).toContain("EXTERNAL PREREQUISITE MISSING");
  });
  it("leaves PR #72 and PR #73, and the saved campaign, untouched and on hold", () => {
    expect(doc).toContain("#72");
    expect(doc).toContain("#73");
    expect(doc).toContain("remain untouched");
    expect(doc).toContain("campaign-r5-phone");
    expect(doc).toContain("pc-namar-1");
  });
});
