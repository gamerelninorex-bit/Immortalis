import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  PEOPLE_1B_BASE,
  PEOPLE_1B_ECONOMY_ADMISSION,
  PEOPLE_1B_ECONOMY_ADMISSION_SHA256,
} from "../support/people-1b-scoped-delta.ts";
import { predecessorHash } from "../support/act-1a1-predecessor.ts";
import { if6bSuccessorIdentity } from "../support/if6b-scoped-delta.ts";
// Zero-confirmation request-evidence composition: interface digests only; owner/spec pins remain unchanged.
// PR91 BLUE HOLD composition: readable review adaptation and exact private binding recovery; frozen owners/source locks unchanged.
// Composed implementation pin update: BLUE two-review brief 40620af901e0812d8b30fbaaa33f4bf3. Frozen sources/owners unchanged.
// Conformance evidence for the Initial Local Demand & Independently Authored Production Start slice (@immortalis/operator
// `establish-local-demand`). Authority: BLUE v5.2-A1 bounded implementation brief (native pin 2026-10-22T11:14:14.183Z) on main
// b6a959f050c08b22126e505ce21e38bb66939e34. Governing lock: spec/f027/spec-lock.json (F-027 v1.0), unchanged. This slice adds operator
// code, tests and a document only: no contracts, engine, protocol or testkit module, no owner, schema, source pin, gate or status moved.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  EconomyDemandEnvelopeSchema,
  EconomyRealizationSchema,
  IssueDemandInputSchema,
  OWNER_ECONOMY,
  ProductionOperationSchema,
  ProductionRequestSchema,
  StartOperationInputSchema,
  economyDemandKey,
  economyRealizationKey,
  economyRequestId,
  economyRequestKey,
  productionOperationKey,
  productionReserveKey,
} from "@immortalis/contracts";
import * as operator from "@immortalis/operator";
import { code, gates, register } from "../support/f027.ts";

const DOC = "docs/initial-local-demand-admission-foundation.md";
const sha = predecessorHash;

/** Everything the slice composes or must leave untouched, exactly as it stood at main b6a959f050c08b22126e505ce21e38bb66939e34. */
// Not listed here, on purpose: every source file PR #94 changed after this suite's base (spec/f027/spec-lock.json, packages/engine/src/owners/registry.ts
// and the other files named in tests/support/historical-pin-inventory.ts). "Byte-identical to the base" is no longer true of them, so the base's
// values are kept there as history (with their commit) and today's only in tests/support/present-day-identities.ts, never in this map.
const UNCHANGED: Record<string, string> = {
  "spec/f027/open-gates.yaml": "cbfd4f8ced95951e967156e9f12b035e49d406aad1e274946f18ffd37af3f503",
  "spec/f027/acceptance-register.yaml":
    "932405d3c1e9009bffe964002f54bf584d59665ffb45fcefb87902d719243e51",
  "packages/contracts/src/economy.ts":
    "53703c6eab2f1129c27b44f1c03904fdba60e33777523d0d95a570efb8b75e33",
  "packages/contracts/src/production.ts":
    "40ff84c02029ecd43811eb8c8cd6b5d32e8e6e505953c9bd3e997a6ae8f41e4b",
  "packages/contracts/src/population.ts":
    "68b17151e1b359440c6481ff093adcdfa299577ccf7cb77452bbdfaabebb07d9",
  "packages/contracts/src/temporal.ts":
    "26d994f36641b712c6623dd9bdf559ff993a7acc116484a4e19e3f151a24e13b",
  "packages/contracts/src/world-foundation.ts":
    "571a02c42970cea354a4b537627645246e42168b59de1e88196ff8844ee9cc72",
  "packages/engine/src/economy/adapter.ts":
    "677fef09f6a62d8e51574380f40725f5695c40f6a5384e92005fdc395038e1af",
  "packages/engine/src/economy/admission.ts":
    "ff5171fbc89339164f8f08e2af4534209c3ece13b3a070a6fb87e40c365beda0",
  "packages/engine/src/economy/derive.ts":
    "0248ff1d7999482d69ec7ff289f68334306e95e442cf092595dfb98c9e4e414b",
  "packages/engine/src/economy/provider.ts":
    "f3140211dc6b86f111799faa0ac42aeb6aebfd472d4132612165c087481bd283",
  // ROADBED R3-T25 freight: packages/engine/src/economy/integrity.ts is a recorded scoped delta of the freight slice (pinned in freight-profile-conformance)
  "packages/engine/src/production/adapter.ts":
    "206655fa62a86fd12bda664615b1d6590bda9dd9919bd068e068a8c70ad0f3a9",
  // ROADBED R3-T25 freight: packages/engine/src/production/admission.ts is a recorded scoped delta of the freight slice (pinned in freight-profile-conformance)
  "packages/engine/src/production/derive.ts":
    "9eb905d6e45590ee96ea961515dcba64e9b9adb6dbd88b3f92f06d3f6598cd1c",
  "packages/engine/src/production/provider.ts":
    "9780cbcf860633de5d7f46e355f8e1fad3a4b1d69d5696ff75b277f6cd55690c",
  "packages/engine/src/production/integrity.ts":
    "858fd65d9e5829c095362b67c340fc8bfb3c9e8fc07db6864d3788cfb435dd2c",
  // ROADBED R3-T25 freight: packages/engine/src/temporal/coordinator.ts is a recorded scoped delta of the freight slice (pinned in freight-profile-conformance)
  "packages/engine/src/temporal/providers.ts":
    "8c0813fef2fa6f47d0da64fd698d107e58edbf7bee8708feeff22b94f4001841",
  "packages/operator/src/locality.ts":
    "21017648d2b7eab1972b29384c27c4a65534352f03d5eaae218dbd52264fc057",
  "packages/operator/src/additional-source.ts":
    "756446981c46c1c3c4a49c929709be3142dd922c95cbf864d8052529972c2970",
  "packages/operator/src/additional-locality.ts":
    "744847bc53de4c51ae9ef1ce11f4b4d3b648e4d163c1c96c36c2472a7e43a24f",
  "packages/operator/src/production-reserve.ts":
    "782be5d8ee6bb559c68ef6ae9e94c52b4b0bd20ec215db2c06e7ff7ba50933bc",
  "packages/operator/src/initial-population.ts":
    "6b9fa95ab29ecb52a7e09b6760ca985088c42260ed5c69c4812a2218db549a1a",
  "packages/operator/src/initial-timed-governance.ts":
    "bfd645c253ccb422c2144eceff1cd68cbba9cf88afc0619f07765a5f2e714d32",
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
  it("the gates, register, contracts, the Economy, Production and Temporal owners, the earlier admission modules, commands.ts, the session and the ledger are byte-identical to main (except the source files PR #94 changed after this base, recorded as history in tests/support/historical-pin-inventory.ts and not compared with the working tree)", () => {
    for (const [file, hash] of Object.entries(UNCHANGED)) {
      if (file === PEOPLE_1B_ECONOMY_ADMISSION) {
        const before = execFileSync("git", ["show", PEOPLE_1B_BASE + ":" + file]);
        expect(createHash("sha256").update(before).digest("hex"), file).toBe(hash);
        // PEOPLE-1B changes only the novel Cohort issuance check. Retain both exact identities.
        expect(sha(file), file).toBe(PEOPLE_1B_ECONOMY_ADMISSION_SHA256);
      } else {
        expect(sha(file), file).toBe(if6bSuccessorIdentity(file, hash));
      }
    }
  });

  it("PF-6/F-028 stays not activated and blocked, and no acceptance row carries this slice as evidence", () => {
    expect(gates.find((g) => g.id === "PF-6/F-028")?.status).toBe("NOT_ACTIVATED_BLOCKED");
    for (const row of register)
      expect(JSON.stringify(row), row.id).not.toMatch(
        /initial-local-demand|establish-local-demand|InitialLocalDemand/,
      );
    expect(register.find((r) => r.id === "IA-07")?.status).toBe("BLOCKED");
  });

  it("the two authored inputs and the records they produce are the unchanged strict contracts with their unchanged fields, keys and owner", () => {
    const keys = (s: { shape: Record<string, unknown> }) => Object.keys(s.shape).sort();
    expect(keys(IssueDemandInputSchema as never)).toEqual(
      ["carrier", "demand_entry", "demand_envelope_id"].sort(),
    );
    expect(keys(StartOperationInputSchema as never)).toEqual(
      ["completion_at", "request_key", "reserve_id", "transformation"].sort(),
    );
    expect(keys(EconomyDemandEnvelopeSchema as never)).toEqual(
      [
        "allocation",
        "carrier_basis_ref",
        "carrier_ref",
        "demand_entry",
        "demand_envelope_id",
        "material_scope",
        "pre_commit_availability",
      ].sort(),
    );
    expect(keys(ProductionRequestSchema as never)).toEqual(
      ["priority_authority_ref", "request_id", "requested_output", "scope", "source"].sort(),
    );
    expect(keys(ProductionOperationSchema as never)).toEqual(
      [
        "claim",
        "operation_id",
        "request",
        "reserve",
        "status",
        "support_basis",
        "timing",
        "transformation",
      ].sort(),
    );
    expect(keys(EconomyRealizationSchema as never)).toEqual(
      [
        "close_stage",
        "delivery_result",
        "demand",
        "demand_envelope_id",
        "production",
        "realized_access",
        "realized_at",
        "request",
      ].sort(),
    );
    expect(OWNER_ECONOMY).toBe("economy");
    expect(economyDemandKey("d")).toBe("economy/demand/d");
    expect(economyRequestKey("request:d")).toBe("economy/request/request:d");
    expect(economyRequestId("d")).toBe("request:d");
    expect(economyRealizationKey("d")).toBe("economy/realization/d");
    expect(productionOperationKey("request:d")).toBe("production/operation/request:d");
    expect(productionReserveKey("r")).toBe("production/reserve/r");
    expect(IssueDemandInputSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(StartOperationInputSchema.safeParse({ extra: 1 }).success).toBe(false);
  });
});

describe("the command reuses the two existing owner operations in dependency order and adds no surface", () => {
  const src = code("packages/operator/src/initial-local-demand.ts");
  const live = src.replace(
    /async function dryRun[\s\S]*?\n}\n(?=\s*export interface EstablishInitialLocalDemandParams)/,
    "",
  );

  it("composes the Economy and Production owner operations and the existing session, confirmation and locality reads", () => {
    for (const needle of [
      "issueDemand(",
      "startOperation(",
      "LocalOperatorSession.open(",
      "requestOperatorConfirmation(",
      "establishedLocality(",
      "IssueDemandInputSchema",
      "StartOperationInputSchema",
      "EconomyDemandEnvelopeSchema",
      "ProductionOperationSchema",
    ])
      expect(src, needle).toContain(needle);
  });

  it("the live commit chain publishes the demand and its request, THEN the Production start", () => {
    const at = (s: string) => live.indexOf(s);
    expect(at("economy.issueDemand(")).toBeGreaterThan(-1);
    expect(at("economy.issueDemand(")).toBeLessThan(at("production.startOperation("));
    // exactly the two owner operations are called on the live campaign's adapters
    expect(live.match(/\b(?:economy|production)\.[A-Za-z]+\(/g)?.sort()).toEqual([
      "economy.issueDemand(",
      "production.startOperation(",
    ]);
  });

  it("the second act is a separate owner publication with its own identity, never part of the demand's", () => {
    expect(src).toContain("operator-initial-local-demand:${id}:${name}");
    expect(src).toContain('"demand" | "start"');
    expect(live).not.toMatch(/store\.commit\(|[^.]\bcommit\(/);
  });

  it("derives its expected values independently of the owner adapters and derivations", () => {
    expect(src).not.toMatch(
      /deriveEconomyRequest|deriveRealization|deriveAcceptedEntity|deriveHold/,
    );
    expect(src).toContain("export function expectedDemand(");
    expect(src).toContain("export function expectedStart(");
  });

  it("invents no persistence: no ledger, pin or receipt format is read or written, and no package is created in the operator's directory", () => {
    expect(src).not.toMatch(/IntentLedger|readPin|writePin|createExclusive|writeFileDurable/);
    expect(src).not.toMatch(/mkdirSync\(\s*params\.campaignDir/);
    expect(src).not.toMatch(/CanonicalCampaign\.create\(/);
    // the dry run reads the campaign's committed files and writes only inside its own scratch directory
    expect(src.match(/copyFileSync\(/g)).toHaveLength(1);
    expect(src).toContain("join(params.campaignDir, name), join(copy, name)");
    expect(src).not.toMatch(/writeFileSync|appendFileSync|renameSync|unlinkSync/);
  });

  it("owns no live time, advance, registration, stage or provider surface — time is only READ for comparison", () => {
    expect(src.replace(/import[\s\S]*?from\s+"[^"]+";/g, "")).not.toMatch(
      /establishCanonicalTime|TemporalCoordinator|registerObject|StageProviderRegistry|productionCompletionProvider|worldFallbackAcceptanceProvider|economyRealizationProvider|productionTemporalObject|\.advance\(|continueRemainder|PcMovement|ActorState|handoverExistingActor|travel_duration/,
    );
    expect(src).toContain("TEMPORAL_STATE_KEY");
    expect(src.match(/getFact\(TEMPORAL_STATE_KEY\)/g)).toHaveLength(1);
  });

  it("is exported by the operator package and by nothing as a host-callable tool", () => {
    expect(typeof operator.establishInitialLocalDemand).toBe("function");
    expect(typeof operator.readInitialLocalDemandFile).toBe("function");
    expect(typeof operator.initialLocalDemandId).toBe("function");
    expect(typeof operator.expectedDemand).toBe("function");
    expect(typeof operator.expectedRequest).toBe("function");
    expect(typeof operator.expectedStart).toBe("function");
  });

  it("the CLI lists exactly one new command, with its one new option, and documents the pre-play boundary", () => {
    expect(operator.USAGE).toContain("establish-local-demand --campaign <dir>");
    expect(operator.USAGE).toContain("--demand-file <file>");
    expect(operator.USAGE).toContain("docs/initial-local-demand-admission-foundation.md");
    expect(operator.USAGE).toContain("NO time is advanced");
    expect(operator.USAGE).toContain("the demand is NOT satisfied");
    expect(operator.USAGE).toContain("before any character is bound");
  });

  it("the new command's own help says it commits canonical facts and never claims it leaves the package unaltered", () => {
    const from = operator.USAGE.indexOf("establish-local-demand: for a campaign");
    const to = operator.USAGE.indexOf("locality-status:", from);
    expect(from).toBeGreaterThan(-1);
    expect(to).toBeGreaterThan(from);
    const help = operator.USAGE.slice(from, to).replace(/\s+/g, " ");
    expect(help).toContain("never creates, adopts, repairs or clears a campaign package");
    expect(help).toContain(
      "does commit the two separately confirmed owner acts (the demand with its request, then the Production operation with its claim and the Reserve's open claim) as canonical facts into the existing fresh pre-play package",
    );
    expect(help).not.toMatch(/never creates or alters a campaign package|never alters/);
    // the independent acts, the confirmation, the sequencing and the exclusions are intact
    for (const kept of [
      "SEPARATE act",
      "ONE explicit typed confirmation",
      "committed first and the Production start only after them",
      "an earlier demand is never rolled back",
      "NO time is advanced",
      "the demand is NOT satisfied",
    ])
      expect(help, kept).toContain(kept);
  });
});

describe("the document states what the slice is and is not", () => {
  const doc = existsSync(DOC) ? readFileSync(DOC, "utf8") : "";
  it("exists, pins the brief and the base, and keeps every gate where it was", () => {
    expect(doc).toContain("2026-10-22T11:14:14.183Z");
    expect(doc).toContain("b6a959f050c08b22126e505ce21e38bb66939e34");
    expect(doc).toContain("2df29edfd08b1fb986666c94153f9432cf227324");
    expect(doc).toContain("F-028/OB-030 remains Blocked");
  });
  it("separates the two acts, claims no time, output or satisfaction by the command, and rolls nothing back", () => {
    expect(doc).toContain("TWO separately authored opening acts");
    expect(doc).toContain("The demand never grants the second act");
    expect(doc).toContain("advances **no time**");
    expect(doc).toContain("registers no Temporal object");
    expect(doc).toContain("never silently rolled back or misreported");
    expect(doc).toContain("An independently changed second act");
  });
  it("scopes the witness to the existing owner chain plus the admission seam and names the missing external prerequisites", () => {
    expect(doc).toContain(
      "only the existing deterministic owner chain plus the new admission seam",
    );
    expect(doc).toContain("true-world productivity calibration");
    expect(doc).toContain("EXTERNAL PREREQUISITE MISSING");
  });
  it("leaves PR #72 and PR #73, and the saved campaign, untouched and on hold", () => {
    expect(doc).toContain("#72");
    expect(doc).toContain("#73");
    expect(doc).toContain("remain untouched and on hold");
    expect(doc).toContain("campaign-r5-phone");
    expect(doc).toContain("pc-namar-1");
  });
});
