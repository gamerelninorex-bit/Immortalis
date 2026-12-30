import { predecessorHash } from "../support/act-1a1-predecessor.ts";
// PR #67 H-1 recovery: re-pin the affected event-trigger/strict-boundary implementation; no frozen artifact or gate changes.
// Conformance evidence for the bounded local trusted PC command-and-reopen mechanism (@immortalis/operator). Governing lock:
// spec/f027/spec-lock.json (F-027 v1.0 composed with F-027-CD1 v1.0), unchanged. No register row, status, source pin, gate or
// lock moved: this slice adds a package, tests and a document only. The frozen Active-PC Post-Handover Physical Locus Ownership
// & Relocation Contract (pin 2026-10-08T01:25:36.611Z) is cited, never added to the lock. No remote authentication, interpreter,
// transport or game rule is implemented or claimed. Local success is NOT provider/recovery acceptance (IA-07 BLOCKED).
// PF-6/F-028 stays BLOCKED / NOT ACTIVATED; IA/V rows are unpromoted.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as operator from "@immortalis/operator";
import { code, gates, register } from "../support/f027.ts";

const PKG = "packages/operator";
const SRC = `${PKG}/src`;
const DOC = "docs/local-operator-command-reopen-foundation.md";
const sha = predecessorHash;
const walk = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${d}/${e.name}`) : e.name.endsWith(".ts") ? [`${d}/${e.name}`] : [],
  );
const specifiers = (file: string): string[] =>
  [...readFileSync(file, "utf8").matchAll(/from "([^"]+)"/g)].map((m) => m[1]!);
const importedNames = (file: string, from: string): string[] =>
  [
    ...readFileSync(file, "utf8").matchAll(
      new RegExp(`import (?:type )?\\{([^}]*)\\} from "${from}"`, "g"),
    ),
  ]
    .flatMap((m) => m[1]!.split(","))
    .map((n) => n.trim().replace(/^type /, ""))
    .filter(Boolean);

/** Everything the mechanism composes or must leave untouched, exactly as it stood at the base (main f0e4069). */
// Not listed here, on purpose: every source file PR #94 changed after this suite's base (spec/f027/spec-lock.json, packages/engine/src/owners/registry.ts
// and the other files named in tests/support/historical-pin-inventory.ts). "Byte-identical to the base" is no longer true of them, so the base's
// values are kept there as history (with their commit) and today's only in tests/support/present-day-identities.ts, never in this map.
const UNCHANGED: Record<string, string> = {
  "spec/f027/runtime-contract.md":
    "663f61f7da7e95bda4a2fa9191f9e001f45e7fabd48b8ff3d5fa8f6bef48fdec",
  "spec/f027/acceptance-register.yaml":
    "932405d3c1e9009bffe964002f54bf584d59665ffb45fcefb87902d719243e51",
  "spec/f027/open-gates.yaml": "cbfd4f8ced95951e967156e9f12b035e49d406aad1e274946f18ffd37af3f503",
  "packages/protocol/src/pc-relocation.ts":
    "fd383cd4a49037233e357dcc4f2f566472f4c6a6083efe16cdbf3946fb30614a",
  "packages/protocol/src/pc-transfer-advance.ts":
    "92ac714a567384f2e4c4410f1525b9f803ea3821b5deee22da3e7ab5c3af6ee1",
  "packages/protocol/src/index.ts":
    "d5ab99e3dc2aea16ad113dc1d30cdee5fe7138b50bcb7ab5072a5a51f7051b75",
  "packages/contracts/src/pc-movement.ts":
    "35c05f1e78aca3c11c32d141dbb43cdc99c71237027ed7dbceea4e3dd048ea10",
  "packages/contracts/src/protocol-relocation.ts":
    "9251e5f50811651f1f0973dd20f2c2b36af08094f32346d0a4f51fdd552e773d",
  "packages/contracts/src/protocol-advance.ts":
    "3f64a45e7fe169b61593cedc06a062ea3a4c4faed4538786abf2ec757c3f026a",
  "packages/contracts/src/protocol.ts":
    "426cb9e790b435d75a4f6a1df39c792616310421e17eb953aa2f382ae4370e0c",
  "packages/contracts/src/temporal.ts":
    "26d994f36641b712c6623dd9bdf559ff993a7acc116484a4e19e3f151a24e13b",
  // ROADBED R3-T25 freight: packages/contracts/src/logistics.ts is a recorded scoped delta of the freight slice (pinned in freight-profile-conformance)
  // ROADBED R3-T25 freight: packages/engine/src/persistence/file-package.ts is a recorded scoped delta of the freight slice (pinned in freight-profile-conformance)
  // ROADBED R3-T25 freight: packages/engine/src/temporal/coordinator.ts is a recorded scoped delta of the freight slice (pinned in freight-profile-conformance)
  // ROADBED GM freight bridge: this file is a recorded scoped delta of the GM-freight slice (its base is recorded in tests/support/gm-freight-removed-pins.ts and its head in tests/support/gm-freight-scoped-deltas.ts); it is no longer asserted byte-identical to main here.
  "packages/contracts/src/protocol-null-pc-advance.ts":
    "c7018747d8745074d8ced47daa49cadb57d4e296f944edb965a2be35f30ecf60",
  "packages/contracts/src/protocol-null-pc-held-advance.ts":
    "daff58a4dae82536f6802baf391e5e1d2cfa0ade4bc9594e3ecc9efa056b7cb2",
  "packages/engine/src/gip/provider.ts":
    "f1d6629d99aeb17f4f36265621fd6906447ef74336dd80b32e75c2561d874af5",
  "packages/engine/src/gip/adapter.ts":
    "2b73b74c3f32d245d88999115a74f4804f8bdcb03d16f9a2793fe61c5d2e1f8b",
  "packages/engine/src/logistics/adapter.ts":
    "7e3517fdb0b0657fe26a56544a7b3e5751085d8b10e349172bf812aec28ed031",
};

describe("existing owners, gateways and the frozen artifacts are untouched: the mechanism consumes them, never edits or duplicates them", () => {
  it("the active-PC and NULL-PC gateways, their contracts, the GIP sunset provider, the PC/Logistics/Temporal owners, the campaign and package and the F-027 snapshot artifacts (not the lock or the owner registry, which F-027 v0.8 changed on purpose) are byte-identical to the base, except the B61-A3 scoped deltas (PR #61) pinned at its head (except the source files PR #94 changed after this base, recorded as history in tests/support/historical-pin-inventory.ts and not compared with the working tree)", () => {
    for (const [file, hash] of Object.entries(UNCHANGED)) expect(sha(file), file).toBe(hash);
  });

  it("the operator gained no protocol host operation and no module of its own: the protocol surface is the seven operations it was given", () => {
    expect(readdirSync("packages/protocol/src").sort()).toEqual([
      "active-pc-target-advance.ts",
      "causal-event-signal.ts",
      "current-observation-glance.ts",
      "event-signal.ts",
      "index.ts",
      "null-pc-ooc-advance.ts",
      "null-pc-ooc-held-continuation.ts",
      "pc-collection.ts",
      "pc-corridor-relocation.ts",
      "pc-relocation.ts",
      "pc-transfer-advance.ts",
    ]);
    const pkg = JSON.parse(readFileSync("packages/protocol/package.json", "utf8")) as {
      dependencies: Record<string, string>;
    };
    expect(pkg.dependencies).toEqual({
      "@immortalis/contracts": "workspace:*",
      "@immortalis/engine": "workspace:*",
    });
  });

  it("the workspace holds exactly the four earlier packages and this one, and no earlier package names it", () => {
    expect(readdirSync("packages").sort()).toEqual([
      "contracts",
      "engine",
      "operator",
      "protocol",
      "testkit",
    ]);
    for (const f of ["engine", "contracts", "testkit", "protocol"].flatMap((p) =>
      walk(`packages/${p}/src`),
    ))
      expect(code(f), f).not.toMatch(
        /@immortalis\/operator|LocalOperatorSession|requestOperatorConfirmation/,
      );
  });
});

describe("the package composes only the existing gateways and canonical reads", () => {
  it("depends on exactly the contracts, engine, protocol and the schema library the contracts already pin", () => {
    const pkg = JSON.parse(readFileSync(`${PKG}/package.json`, "utf8")) as {
      name: string;
      dependencies: Record<string, string>;
    };
    expect(pkg.name).toBe("@immortalis/operator");
    expect(pkg.dependencies).toEqual({
      "@immortalis/contracts": "workspace:*",
      "@immortalis/engine": "workspace:*",
      "@immortalis/protocol": "workspace:*",
      zod: JSON.parse(readFileSync("packages/contracts/package.json", "utf8")).dependencies.zod,
    });
  });

  it("takes from the protocol package exactly the seven binders and the six operations: relocation and progression, NULL-PC advance and held resume, the active-PC target advance, and A5-T's corridor journey", () => {
    // the local player-view transport (BLUE v5.2 bounded brief 2026-10-15) is bound by its own, narrower check below
    const names = walk(SRC)
      .filter((f) => !f.includes("/player-view"))
      .flatMap((f) => importedNames(f, "@immortalis/protocol"));
    expect(names.sort()).toEqual(
      [
        "NativeCollectionFinish",
        "advanceActivePcToTarget",
        "advanceConfirmedPcTransferToDelivery",
        "advanceNullPcOocToTarget",
        "bindTrustedActivePcHeldTargetAdvanceContext",
        "bindTrustedActivePcTargetAdvanceContext",
        "bindTrustedCausalEventSignalContext",
        "bindTrustedConfirmedPcCessationContext",
        "bindTrustedConfirmedPcCollectionContext",
        "bindTrustedConfirmedPcRelocationContext",
        "bindTrustedConfirmedPcTransferAdvanceContext",
        "bindTrustedNullPcOocHeldContinuationContext",
        "bindTrustedNullPcOocTargetAdvanceContext",
        "ceaseConfirmedPcCollection",
        "commitConfirmedPcCollection",
        "commitConfirmedPcRelocation",
        "deliverCausalEventSignalPresentation",
        "getPcCollectionReachTask",
        "resumeNullPcOocHeldAdvance",
        "settlePcCollectionLapse",
        "startConfirmedPcCollection",
        "submitPcCollectionReach",
        // A5-T: the shipped corridor gateway, for the one journey to a known place (known-place-travel.ts alone)
        "bindTrustedConfirmedPcCorridorRelocationContext",
        "commitConfirmedPcCorridorRelocation",
      ].sort(),
    );
  });

  it("the local player-view transport takes from the protocol package only the Glance binder, the Glance read and its result type, and nothing else", () => {
    const names = walk(SRC)
      .filter((f) => f.includes("/player-view"))
      .flatMap((f) => importedNames(f, "@immortalis/protocol"));
    expect([...new Set(names)].sort()).toEqual([
      "ReadCurrentObservationGlanceResult",
      "bindTrustedCurrentPlayerContext",
      "readCurrentObservationGlance",
    ]);
  });

  it("takes from the engine only the declared campaign, owner and authenticated referee interfaces", () => {
    const names = [
      ...new Set(walk(SRC).flatMap((f) => importedNames(f, "@immortalis/engine"))),
    ].sort();
    // Initial Locality Bootstrap v0.9 (CORE_V9): the trusted workflow service consumes the engine's pure bootstrap helpers, its owner adapter
    // (InitialSetupPublisher) and its policy; it still writes no canon itself
    expect(names).toEqual(
      [
        "Act1a1AnswerProof",
        "AdjudicatedDevelopment",
        "CampaignStore",
        "CandidateItem",
        "CanonicalCampaign",
        "EconomyAdapter",
        "FileCampaignOptions",
        "FsOps",
        "GatheringTerms",
        "GipAdapter",
        "GmFreightLimits",
        "GmFreightResult",
        "I002Context",
        "INSTRUCTIONS_V1",
        "INSTRUCTIONS_V2",
        "InitialSetupPolicy",
        "INITIAL_SETUP_INPUT_MS_V3_RELAY_V2_RULE",
        "InitialSetupPublisher",
        "InstructionMap",
        "IrContext",
        "LogisticsAdapter",
        "ObservationContext",
        "PRODUCTION_INITIAL_SETUP_POLICY",
        "PcCollectionAdapter",
        "PhysicalContext",
        "PopulationAdapter",
        "ProductionAdapter",
        "RefereeAdjudicationAdapter",
        "verifyRelayReceipt",
        "relayMethod",
        "RelayTrust",
        "RelayRole",
        "RelayContext",
        "FIXTURE_RELAY_METHOD",
        "SceneContext",
        "SceneRequest",
        "SetupIndex",
        "SetupSession",
        "SourceDrawdownAdapter",
        "StageOwnerExtension",
        "StageProviderRegistry",
        "TemporalCoordinator",
        // ROADBED GM freight bridge: the GM freight tool transport binds a trusted session to the opened campaign and invokes the engine's one
        // operation; it writes no canon itself
        "bindTrustedGmFreightSession",
        "buildProducerInput",
        "canonicalEqual",
        // ARRIVE-CHAT-1: the engine's own reading of one journey and its arrival instant, read only (finish-journey.ts alone)
        "intervalDeliveryAt",
        "logisticsTemporalObject",
        "chronologyCaptureHash",
        "chronologyDocumentHash",
        "chronologyEvidenceViolation",
        "clarificationCandidateItems",
        "committedCanonicalTime",
        "completionOf",
        "completionViolation",
        "currentViewingId",
        "viewingPins",
        "deliveredProducerBytesViolation",
        "deriveI002",
        "deriveIr",
        "deriveObservation",
        "derivePhysical",
        "derivedScopeVerdict",
        "formObservedPacket",
        "genesisProjection",
        "gipSunsetTemporalObject",
        "inspectMsFenceView",
        "instructionMapHash",
        "interpretCycleAnswer",
        "interpretDelegatedSelection",
        "interpretPcCollectionReachAnswer",
        "interpretResponse",
        "manifestVerdict",
        "nodeFs",
        "observationEventId",
        "pcClarificationIdOf",
        "pcClarificationWordsDigest",
        "pcDelegationIdOf",
        "pcDelegationMirror",
        "readGatheringReply",
        "refereeCandidateItems",
        "refereeCandidateViolation",
        "refereeHostKeyDigest",
        "refereeQualificationViolation",
        "runGmFreightOperation",
        "scanInitialSetup",
        "scopeDecisionRecord",
        "scopeFingerprintOf",
        "setupFactIsCurrent",
        "setupIdOf",
        "setupMessageHash",
        "sha256Bytes",
        "sha256Canonical",
        "verifyEpistemicIntegrity",
        "MS_ACTOR_INSTRUCTION",
        "MS_ACTOR_INSTRUCTION_HASH",
        "MS_ACTOR_SETUP_ISSUE_V1_RULE",
        "MsSetupPublisher",
        "planMsActor",
        "msChain",
        "msPrefixViolation",
        "msResponseViolation",
        "strictEd25519Key",
        "verifyAct1a1Answer",
        "vouchedCycleReading",
        "qualifiedMsResponse",
        "initializeCapturedChronology",
        // FORCE-1a: the two commitment/formation adapters and reads, and what the optional ordinary first close is built from
        "CommitOutcome",
        "MilitaryFormationAdapter",
        "PopulationCommitmentAdapter",
        "populationReconcileDeclaration",
        "populationTemporalObject",
        "readFormation",
        "readPopulationCommitments",
        // FORCE-2a: the later count's adapter, and what the console says of a ledger's dead and of the count that is due
        "PopulationCountAdapter",
        "pendingCount",
        "recordedDeaths",
        "uncountedDeaths",
        // FORCE-2b: World-State's custody adapter, who it holds now, and what the console says of a formation's captures
        "PersonCustodyAdapter",
        "heldNow",
        "CaptiveState",
        "FormationCapture",
        // OFFICE-1: the holder change planned and judged for the screen, and the two seal reads behind its one freight warning
        "groupRecordsAct",
        "officeStateOf",
        "planOfficeChange",
        // OFFICE-2a: the founding's own judgement and record for the screen, and who the player character is
        "activePcOf",
        "judgeOfficeFounding",
        "officeFoundingOf",
        // WAIT-CHAT-1: the two committed-but-not-scheduled checks a wait must pass
        "freightDispatchPendingViolation",
        "gipEnrollmentPendingViolation",
      ].sort(),
    );
    expect(
      walk(SRC)
        .filter((file) => importedNames(file, "@immortalis/engine").includes("inspectMsFenceView"))
        .sort(),
    ).toEqual([`${SRC}/strict-setup-conductor.ts`, `${SRC}/strict-setup-selection.ts`]);
  });

  it("exposes exactly the local operator surface and nothing that names a host operation, a role or a confirmation flag", () => {
    expect(Object.keys(operator).sort()).toEqual(
      [
        // A5-T: the one journey to a known place, its referee question and the game master's private note
        "NO_TRAVEL_NOTE",
        "NO_GATHERING_GM",
        "REFEREE_OP_KNOWN_PLACE",
        "TRAVEL_NOTES",
        "clearTravelNote",
        "goToKnownPlace",
        // WAIT-CHAT-1: the one stated wait from chat
        "chatWait",
        // ARRIVE-CHAT-1: the player carries on to the end of the journey
        "finishJourney",
        // AUDIT-FIX-1: the answer for a request in doubt, the recovery of one request, and what the phone's own recovery reads: the
        // one status-to-exit rule and whether canon holds a console journey
        "OUTCOME_UNKNOWN",
        "exitOf",
        "reconcileRequest",
        "relocationFootprint",
        "isAnswered",
        "readTravelNote",
        "withdrawAnswer",
        "writeTravelNote",
        "CLOSED_SETTING_FORMAT",
        "COLLECTION_REFEREE_OPERATIONS",
        "CURRENT_RUNNER_PROFILE",
        "ChronologyCaptureStore",
        "ClosedSettingSchema",
        "CollectionPreparationSchema",
        "DELEGATION_NONE_TEXT",
        "DELEGATION_REFEREE_OPERATIONS",
        "EMPTY_DRAFT",
        "EXIT",
        "InitialSetupService",
        "IntentLedger",
        "LEDGER_FORMAT",
        "LEDGER_FORMAT_VERSION",
        "LEDGER_FORMAT_VERSION_2",
        "LEGACY_V1_RUNNER_PROFILE",
        "LOCALITY_SETUP_FORMAT",
        "LOCALITY_SETUP_FORMAT_VERSION",
        "LocalOperatorSession",
        "LocalitySetupSchema",
        "MAX_LIST_ITEMS",
        "MAX_STATEMENT_CHARS",
        "OOC_BANNER",
        "OOC_BOUNDARY_NOTE",
        "OOC_DEBUG_NOTE",
        "OPERATOR_PUBLICATION_BASIS",
        "OPERATOR_PUBLICATION_SECRECY",
        "PROTECTED_STORE_FORMAT_VERSION",
        "PrivateRunner",
        "ProtectedStore",
        "REFEREE_CONFIG_FORMAT",
        "REFEREE_DECISION_FORMAT",
        "REFEREE_MCP_USAGE",
        "REFEREE_TASK_FORMAT",
        "STARTING_CHRONOLOGY_FORMAT",
        "StartingChronologySchema",
        "USAGE",
        "UnavailableEvidenceVerifier",
        "WORLD_CLAIMS_NONE_TEXT",
        "additionalLocalityId",
        "additionalSourceId",
        "advance",
        "applyEdits",
        "askCollection",
        "askI002",
        "askIr",
        "askObservation",
        "askPhysical",
        "askScene",
        "attestCycle",
        "authorCharacter",
        "authorizeHost",
        "authorizeOperatorDisposition",
        "awaitDecision",
        "bindHost",
        "bindingIdOf",
        "branchCharacter",
        "captureStartingChronology",
        "cease",
        "characterStatus",
        "clarifyCollectionCycle",
        "collect",
        "collectContinue",
        "collectFinish",
        "collectionRefereeHosts",
        "collectionTaskDocument",
        "collectionTaskId",
        "compileContract",
        "consumeConfirmation",
        "corridorId",
        "custodyProblems",
        "declareClosedSetting",
        "defaultOperatorDir",
        "delegateCollectionCycle",
        "ensureOperatorStateDirectory",
        "establishAdditionalLocality",
        "establishAdditionalSource",
        "establishCharacterLocus",
        "establishCorridor",
        "establishInitialLocalDemand",
        "establishInitialPopulation",
        "establishInitialTimedGovernance",
        "establishLocality",
        "establishProductionReserve",
        "expectedCohort",
        "expectedDemand",
        "expectedEnrollment",
        "expectedLedger",
        "expectedRequest",
        "expectedReserve",
        "expectedStart",
        "failedGatheringTransaction",
        "findingsLines",
        "initialLocalDemandId",
        "initialPopulationId",
        "initialTimedGovernanceId",
        "initializeTime",
        "isSetAside",
        "judgeOperatorDirectory",
        "judgeStatement",
        "ledgerFileName",
        "localitySetupId",
        "localityStatus",
        "locusIdOf",
        "mirrorItems",
        "mirrorPanel",
        "missingOf",
        "nullAdvance",
        "nullResume",
        "observeSurroundings",
        "onlyOriginalWorlds",
        "ordinarySetupRefused",
        "parseEdit",
        "pcTargetAdvance",
        "pcTargetResume",
        "pendingTasks",
        "prepareCollection",
        "productionReserveId",
        "proofOf",
        "publishRefereeDocument",
        "publishTask",
        "readAdditionalLocalityFile",
        "readAdditionalSourceFile",
        "readConfig",
        "readCorridorFile",
        "readInitialLocalDemandFile",
        "readInitialPopulationFile",
        "readInitialTimedGovernanceFile",
        "readLocalitySetupFile",
        "readOwnedSetupFile",
        "readProductionReserveFile",
        "readTask",
        "reconcile",
        "refereeConfigured",
        "refereeDir",
        "releaseEvidenceProblems",
        "releaseIdOf",
        "releaseProblems",
        "relocate",
        "requestOperatorConfirmation",
        "requestOperatorDecision",
        "runCli",
        "runRefereeConsole",
        "runRefereeMcpCli",
        "secretPath",
        "serveRefereeMcp",
        "setAsideDecision",
        "settleCollectionLapse",
        "status",
        "stdioTerminal",
        "subjectOf",
        "submitDecision",
        "taskDocument",
        "validateCollectionReading",
        "verifyCaptureForIntake",
        "verifyLocalOperator",
        "vouchedDecision",
        "withBranchSession",
        "MsActorRunner",
        "MsInitialActorService",
        // FORCE-1a: the operator-seeded formation change and its read-only status
        "changeFormation",
        "formationActId",
        "formationStatus",
        "readFormationActFile",
        // OFFICE-1: the GM's holder change and its read-only report
        "changeOffice",
        "officeActId",
        "officeStatus",
        "readOfficeActFile",
      ].sort(),
    );
  });

  it("the shipped binary registers no owner extension: an embedding supplies the registrations a saved campaign was written with", () => {
    const bin = code(`${SRC}/bin.ts`);
    expect(bin).toMatch(/runCli\(process\.argv\.slice\(2\)\)/);
    expect(bin).not.toMatch(/extension|testkit|fixture/i);
    expect(specifiers(`${SRC}/bin.ts`)).toEqual(["./cli.ts"]);
  });
});

describe("register, lock and gate honesty", () => {
  it("PF-6/F-028 stays not activated and blocked; no acceptance row carries this slice as evidence", () => {
    expect(gates.find((g) => g.id === "PF-6/F-028")?.status).toBe("NOT_ACTIVATED_BLOCKED");
    for (const row of register) {
      const text = JSON.stringify(row);
      expect(text, row.id).not.toMatch(/operator-|packages\/operator|local-operator/);
    }
    expect(register.find((r) => r.id === "IA-07")?.status).toBe("BLOCKED");
  });

  it("the document states the boundary, the limits and the untouched governance", () => {
    expect(existsSync(DOC)).toBe(true);
    const doc = readFileSync(DOC, "utf8");
    for (const must of [
      "Not claimed",
      "PF-6/F-028",
      "IA-07",
      "two distinct",
      "delivery boundary",
      "OOC DEVELOPMENT / SCENARIO INSTRUMENTATION",
      "conditional foundation evidence",
      "not a travel time",
      "2026-10-09T17:37:14.077Z",
      "reconcile",
      "OS user",
      "no remote authentication",
    ])
      expect(doc, must).toContain(must);
  });

  it("the document states the NULL-PC slice's boundary: base, brief pin, separate choices, transaction-only status, residuals and untouched governance", () => {
    const doc = readFileSync(DOC, "utf8");
    for (const must of [
      "NULL-PC OOC time progression and held recovery",
      "33ac954c045e7705425cc25fa95ccb44a0229cfc",
      "2026-10-10T05:50:48.025Z",
      "null-advance",
      "null-resume",
      "NULL_PC_ADVANCE_COMMITTED",
      "NULL_PC_HELD_ADVANCE_COMMITTED",
      "Committed means a transaction committed",
      "Not claimed",
      "Operator-only visibility of a remainder",
      "PF-6/F-028 remains BLOCKED / NOT ACTIVATED",
      "IA-07",
      "byte for byte",
    ])
      expect(doc, must).toContain(must);
  });

  it("the document states the active-PC target slice's boundary: base, brief pin, separate choices, transaction-only status, residuals and untouched governance", () => {
    const doc = readFileSync(DOC, "utf8");
    for (const must of [
      "Active-PC target-only time progression and held recovery",
      "97c3788c5d9132973cfd6ddac08bc955f2ffe988",
      "2026-10-10T09:39:40.741Z",
      "pc-target-advance",
      "pc-target-resume",
      "PC_TARGET_ADVANCE_COMMITTED",
      "Committed means a transaction committed",
      "stationary",
      "Not claimed",
      "Operator-only visibility of a remainder",
      "OB-030",
      "PF-6/F-028",
      "IA-07",
    ])
      expect(doc, must).toContain(must);
  });
});
