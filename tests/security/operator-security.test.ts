// Security and trust-boundary evidence for the local operator command-and-reopen mechanism. Static checks over the package's own
// source plus bounded behavioural checks over a real journey. Local success is NOT provider/recovery acceptance (IA-07 BLOCKED);
// no remote authentication is implemented or claimed.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import ts from "typescript";
import { advance, relocate } from "@immortalis/operator";
import { code } from "../support/f027.ts";
import {
  RELOCATE_INPUT,
  copyCampaign,
  ctxOf,
  openSession,
  scriptedTerminal,
  seedTemplate,
} from "../support/operator.ts";

const SRC = "packages/operator/src";
const files = readdirSync(SRC).map((f) => `${SRC}/${f}`);
const identifiers = (file: string): string =>
  code(file)
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '""')
    .replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
    .replace(/`(?:[^`\\]|\\.)*`/g, "``");
const specifiers = (file: string): string[] =>
  [...readFileSync(file, "utf8").matchAll(/from "([^"]+)"/g)].map((m) => m[1]!);

let template: string;
beforeAll(async () => {
  template = await seedTemplate();
}, 120_000);

describe("the mechanism cannot reach authority it was not given", () => {
  it("imports only node built-ins, zod and the contracts, engine and protocol packages: no fixture, testkit or test support", () => {
    for (const f of files)
      for (const s of specifiers(f))
        expect(
          s.startsWith("node:") ||
            s.startsWith("./") ||
            // WAIT-CHAT-1: the engine does not publish its health hold; one module reads it, as ruled (#243, comment 8081754782)
            (f === `${SRC}/chat-wait.ts` && s === "../../engine/src/temporal/health-guard.ts") ||
            ["zod", "@immortalis/contracts", "@immortalis/engine", "@immortalis/protocol"].includes(
              s,
            ),
          `${f} imports ${s}`,
        ).toBe(true);
    for (const f of files) {
      const text = code(f);
      if (f === `${SRC}/relay-evidence.ts`) {
        // Bound T1 evidence composition names these identifiers. All other source remains subject to the original scan.
        const identifiers =
          /\b(?:FIXTURE_RELAY_METHOD|fixtureRelayEvidenceVerifier|fixtureRelayVerifiers)\b/g;
        expect((text.match(identifiers) ?? []).sort()).toEqual([
          "FIXTURE_RELAY_METHOD",
          "FIXTURE_RELAY_METHOD",
          "FIXTURE_RELAY_METHOD",
          "FIXTURE_RELAY_METHOD",
          "fixtureRelayEvidenceVerifier",
          "fixtureRelayVerifiers",
          "fixtureRelayVerifiers",
          "fixtureRelayVerifiers",
        ]);
        expect(text.replace(identifiers, ""), f).not.toMatch(/SYNTH|FIXTURE|testkit|fixture/);
      } else {
        expect(text, f).not.toMatch(/SYNTH|FIXTURE|testkit|fixture/);
      }
    }
  });

  it("limits relay fixture construction to the declared T1 call sites", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = `${dir}/${entry.name}`;
        if (entry.isDirectory()) return entry.name === "node_modules" ? [] : walk(path);
        return /\.(?:[cm]?[jt]s|[jt]sx)$/.test(path) ? [path] : [];
      });
    const capture = `${SRC}/chronology-capture.ts`;
    const setup = `${SRC}/initial-setup.ts`;
    const conductor = `${SRC}/strict-setup-conductor.ts`;
    const guard = "tests/integration/set-1-relay-guard.test.ts";
    const opening = "tests/integration/strict-setup-s3-opening.test.ts";
    // ACT-1B / CIVIC-1A P0: its opening harness is a copy of the strict opening with the civic seed and the civic receipt view; it enrols the same
    // one fixture relay verifier at the same one call, and nothing else constructs one.
    const civicOpening = "tests/support/civic-opening.ts";
    const fixture = `${SRC}/relay-evidence.ts`;
    const imports = new Map<string, string[]>();
    const factoryUses = new Map<string, [number, number]>();
    const admissionEnrollments = new Map<string, number>();
    const targetsModule = /[\s"'`/]relay-evidence(?:\.[cm]?[jt]s)?["'`]/;
    const factoryName = /\bfixtureRelayEvidenceVerifier\b/g;
    for (const path of ["apps", "packages", "tools", "tests"].flatMap(walk)) {
      if (path === "tests/security/operator-security.test.ts") continue;
      const content = code(path);
      const names = content.match(factoryName)?.length ?? 0;
      if (names)
        factoryUses.set(path, [
          names,
          content.match(/\bfixtureRelayEvidenceVerifier\s*\(/g)?.length ?? 0,
        ]);
      const enrollments = content.match(/\benrollFixtureRelayAdmission\b/g)?.length ?? 0;
      if (enrollments) admissionEnrollments.set(path, enrollments);
      if (path.startsWith("tests/") && !path.startsWith("tests/integration/")) continue;
      if (!targetsModule.test(content)) continue;
      const source = ts.createSourceFile(path, content, ts.ScriptTarget.Latest, true);
      const declarations = source.statements.filter(
        (node) => ts.isImportDeclaration(node) && targetsModule.test(node.getText(source)),
      );
      expect(declarations.length, path).toBe(
        content.split(/relay-evidence(?:\.[cm]?[jt]s)?["'`]/).length - 1,
      );
      imports.set(
        path,
        declarations.map((node) => node.getText(source).replace(/\s/g, "")),
      );
    }
    const declaration = (names: string, target = "./relay-evidence.ts") =>
      `import{${names}}from"${target}";`;
    const testTarget = "../../packages/operator/src/relay-evidence.ts";
    expect(imports).toEqual(
      new Map([
        [
          capture,
          [declaration("verifySourceProof,typeRelayRequestBinding,typeRelayVerification,")],
        ],
        [
          setup,
          [declaration("authorClaim,relayPairMatches,relayRequestBinding,verifySourceProof,")],
        ],
        [
          conductor,
          [declaration("authorClaim,relayPairMatches,relayRequestBinding,verifySourceProof,")],
        ],
        [guard, [declaration("fixtureRelayEvidenceVerifier", testTarget)]],
        [
          opening,
          [
            declaration("fixtureRelayEvidenceVerifier", testTarget),
            declaration("relayRequestBinding", testTarget),
          ],
        ],
      ]),
    );
    expect(factoryUses).toEqual(
      new Map([
        [fixture, [1, 1]],
        [guard, [4, 3]],
        [opening, [2, 1]],
        [civicOpening, [2, 1]],
      ]),
    );
    expect(admissionEnrollments).toEqual(
      new Map([
        ["packages/engine/src/initial-setup/relay-receipt.ts", 1],
        ["packages/engine/src/owners/admission.ts", 2],
        ["packages/engine/src/owners/extension.ts", 2],
        [guard, 4],
      ]),
    );
    const operator = JSON.parse(readFileSync("packages/operator/package.json", "utf8"));
    expect(operator.exports).toEqual({ ".": "./src/index.ts" });
    expect(operator.bin).toBeDefined();
    expect(JSON.stringify(operator.bin)).not.toContain("relay-evidence");
  });

  it("opens no network, process, dynamic-code or environment surface", () => {
    for (const f of files)
      expect(identifiers(f), f).not.toMatch(
        /\bfetch\b|node:(?:http|https|net|tls|dgram|child_process|vm|worker_threads|cluster)|\beval\b|new Function|process\.env|\brequire\(|import\(/,
      );
  });

  it("never writes canon itself: no owner publication, store commit, temporal registration, clock or advance outside the two gateways", () => {
    // `locality.ts` is the one module the original-locality brief authorizes to create the package and to call the three existing
    // World-State operations; it is bound by its own, narrower check (tests/conformance/original-locality-conformance.test.ts).
    // `original-pc.ts` is likewise the one module the original-PC brief authorizes to call `releasePlayerCharacter` and
    // `bindPlayerCharacter`; it is bound by its own, narrower checks (tests/conformance/original-pc-conformance.test.ts and
    // tests/security/original-pc-security.test.ts).
    // `time-initialization.ts` is the one module the bounded semantic delegation authorizes to call `establishCanonicalTime` (once, from the
    // author's owner-verified, separately confirmed starting chronology); it is bound by its own, narrower check
    // (tests/conformance/time-initialization-conformance.test.ts).
    // `additional-source.ts` is likewise the one module the additional-source brief authorizes to call the existing
    // `establishSourceCondition` on the operator's campaign; its scratch dry run (a throwaway package, removed afterwards) republishes the
    // committed world and locus to prove the owner path admits the source. It is bound by its own, narrower checks
    // (tests/security/additional-source-security.test.ts and tests/conformance/additional-source-conformance.test.ts).
    // `additional-locality.ts` is likewise the one module the additional-locality brief authorizes to call the existing `establishLocus`
    // and then `establishSourceCondition` on the operator's campaign; its scratch dry run (a throwaway package, removed afterwards)
    // republishes the committed world to prove the owner path admits the locus and source. It is bound by its own, narrower checks
    // (tests/security/additional-locality-security.test.ts and tests/conformance/additional-locality-conformance.test.ts).
    // `initial-population.ts` is likewise the one module the initial-Population brief authorizes to call the existing
    // `PopulationAdapter.establishLedger` and `PopulationAdapter.instantiateCohort` on the operator's campaign; its scratch dry run (a
    // throwaway package, removed afterwards) republishes the committed world and locus to prove the owner path admits the population. It
    // is bound by its own, narrower checks (tests/security/initial-population-security.test.ts and
    // tests/conformance/initial-population-conformance.test.ts), which also forbid it any clock, close or reconciliation.
    // `initial-timed-governance.ts` is likewise the one module the initial-timed-governance brief authorizes to call the existing
    // `GipAdapter.establishInstitution`, `establishOffice`, `establishScopeBinding` and `establishSunsetInstrument` on the operator's
    // campaign (the last of which has the Temporal owner register the earned sunset boundary); its scratch dry run (a throwaway package,
    // removed afterwards) receives the campaign's canonical time through the Temporal owner's own ordinary route to prove the owner path
    // admits and registers the opening. It is bound by its own, narrower checks (tests/security/initial-timed-governance-security.test.ts
    // and tests/conformance/initial-timed-governance-conformance.test.ts), which also forbid it any live clock, advance, expiry or
    // lifecycle write.
    // `initial-local-demand.ts` is likewise the one module the initial-local-demand brief authorizes to call the existing
    // `EconomyAdapter.issueDemand` and then `ProductionAdapter.startOperation` on the operator's campaign; its owner-path check (a copy
    // of the package's committed files in a private scratch directory, removed afterwards) runs the same two owner operations on the
    // copy. It is bound by its own, narrower checks (tests/security/initial-local-demand-security.test.ts and
    // tests/conformance/initial-local-demand-conformance.test.ts), which also forbid it any clock, advance, registration, stage or
    // realization write.
    // `production-reserve.ts` is likewise the one module the initial-Production-Reserve brief authorizes to call the existing
    // `ProductionAdapter.establishReserve` on the operator's campaign; its scratch dry run (a throwaway package, removed afterwards)
    // republishes the committed world and locus to prove the owner path admits the Reserve. It is bound by its own, narrower checks
    // (tests/security/production-reserve-security.test.ts and tests/conformance/production-reserve-conformance.test.ts).
    // `corridor.ts` is likewise the one module the source-qualified-corridor brief authorizes to call the existing
    // `CanonicalCampaign.establishCorridor` on the operator's campaign; its scratch dry run (a throwaway package, removed afterwards)
    // republishes the committed world and both loci to prove the owner path admits the corridor. It is bound by its own, narrower checks
    // (tests/security/corridor-security.test.ts and tests/conformance/corridor-conformance.test.ts), which also forbid it any request,
    // movement, Logistics, clock, advance or registration surface.
    // `scene-resolution.ts` is likewise the one module the GM-led first-play brief authorizes to call the one existing-owner publication of
    // a retained GM scene ruling - `establishPcCurrentViewing` - on the operator's campaign, only from a retained
    // `GM_SCENE_RESOLUTION` decision whose DERIVED verdict was VIEWING_SUPPORTED. It is bound by its
    // own, narrower checks (tests/security/scene-resolution-security.test.ts), which also forbid it any commit, clock, advance,
    // registration, dispatch, quantity or Source/Reserve surface.
    for (const f of files.filter(
      (x) =>
        !x.endsWith("/locality.ts") &&
        !x.endsWith("/corridor.ts") &&
        !x.endsWith("/scene-resolution.ts") &&
        // SET-1 S2 licenses one bound campaign create and two setup-service calls (strict-setup-s2-security.test.ts).
        !x.endsWith("/strict-setup-conductor.ts") &&
        // MS v0.8 explicitly licenses this isolated actor dispatch and owner sequencer; its narrower security suite applies.
        !x.endsWith("/ms-initial-actor.ts") &&
        !x.endsWith("/original-pc.ts") &&
        !x.endsWith("/time-initialization.ts") &&
        !x.endsWith("/additional-source.ts") &&
        !x.endsWith("/additional-locality.ts") &&
        !x.endsWith("/production-reserve.ts") &&
        !x.endsWith("/initial-population.ts") &&
        !x.endsWith("/initial-timed-governance.ts") &&
        !x.endsWith("/initial-local-demand.ts"),
    ))
      // WAIT-CHAT-1: `chat-wait.ts` only reads; it names Population's owner to know the one scheduled step that may be waiting
      // (tests/conformance/wait-chat-1-scope.test.ts forbids it every write)
      // ARRIVE-CHAT-1: `finish-journey.ts` likewise only reads; it names the logistics owner to know the character's own journey
      // (tests/conformance/arrive-chat-1-scope.test.ts forbids it every write)
      expect(
        f.endsWith("/chat-wait.ts")
          ? identifiers(f).replace(/\bOWNER_POPULATION\b/g, "")
          : f.endsWith("/finish-journey.ts")
            ? identifiers(f).replace(/\bOWNER_LOGISTICS\b/g, "")
            : identifiers(f),
        f,
      ).not.toMatch(
        /\.commit\(|\.registerObject\(|\.advance\(|establishCanonicalTime|continueRemainder|commitPcVoluntaryMovement|establishPcMovementRequest|commitMovement|\.dispatch\(|establishWorld|establishLocus|releasePlayerCharacter|bindPlayerCharacter|handoverExistingActor|coupleExistingActor|establishPcPhysicalLocusCustody|CanonicalCampaign\.create|createFileCampaign|CANON_WRITE_AUTHORITY|OWNER_|FACET_|\bfactKind\b/,
      );
  });

  it("uses exactly the five existing host operations (two stop-at-delivery, two NULL-PC, one active-PC target) and the five PROVISIONAL CPAA-C1 collection operations (commit, reach task, reach reading, start, and the unadopted D-1 cessation), and A5-T's one corridor journey, with one additional existing target call for a failed gathering", () => {
    const all = files.map((f) => identifiers(f)).join("\n");
    expect(all.match(/commitConfirmedPcRelocation\(/g)).toHaveLength(1);
    // A5-T: the shipped corridor gateway, presented from one place, for the one journey to a known place
    expect(all.match(/commitConfirmedPcCorridorRelocation\(/g)).toHaveLength(1);
    expect(all.match(/bindTrustedConfirmedPcCorridorRelocationContext\(/g)).toHaveLength(1);
    expect(all.match(/advanceConfirmedPcTransferToDelivery\(/g)).toHaveLength(1);
    expect(all.match(/advanceNullPcOocToTarget\(/g)).toHaveLength(1);
    expect(all.match(/resumeNullPcOocHeldAdvance\(/g)).toHaveLength(1);
    expect(all.match(/bindTrustedNullPcOocTargetAdvanceContext\(/g)).toHaveLength(1);
    expect(all.match(/bindTrustedNullPcOocHeldContinuationContext\(/g)).toHaveLength(1);
    expect(all.match(/advanceActivePcToTarget\(/g)).toHaveLength(2);
    expect(all.match(/bindTrustedActivePcTargetAdvanceContext\(/g)).toHaveLength(2);
    expect(all.match(/bindTrustedActivePcHeldTargetAdvanceContext\(/g)).toHaveLength(1);
    // CPAA-C1 (v0.3 design ratified; implementation acceptance pending): the confirmed collection path, each operation once, bound only from what the operator's own console confirmed
    expect(all.match(/commitConfirmedPcCollection\(/g)).toHaveLength(1);
    expect(all.match(/getPcCollectionReachTask\(/g)).toHaveLength(1);
    expect(all.match(/submitPcCollectionReach\(/g)).toHaveLength(1);
    expect(all.match(/startConfirmedPcCollection\(/g)).toHaveLength(1);
    expect(all.match(/bindTrustedConfirmedPcCollectionContext\(/g)).toHaveLength(1);
    expect(all).not.toMatch(/readCurrentEventSignalPresentation|bindTrustedEventSignalContext/);
    // BLUE v5.2: the trusted-side-only causal Event-Signal delivery is used exactly once, by the observation command, for the ONE event that
    // command itself just earned (the binder's own contract: "TRUSTED-SIDE ONLY - never reachable from a host request"); no other operator
    // module touches it, and a host's request names nothing but the operation
    expect(all.match(/bindTrustedCausalEventSignalContext\(/g)).toHaveLength(1);
    expect(all.match(/deliverCausalEventSignalPresentation\(/g)).toHaveLength(1);
    for (const f of files.filter((x) => !x.endsWith("/observation.ts")))
      expect(identifiers(f), f).not.toMatch(
        /deliverCausalEventSignalPresentation|bindTrustedCausalEventSignalContext/,
      );
    // the local player-view transport (BLUE v5.2 bounded brief 2026-10-15) names exactly one further operation, the read-only current
    // observation Glance, and is bound by its own checks (tests/security/player-view-mcp-security.test.ts)
    const playerView = files
      .filter((f) => f.includes("/player-view"))
      .map((f) => code(f))
      .join("\n");
    expect([...new Set(playerView.match(/PROTOCOL_OP_[A-Z_]+/g))]).toEqual([
      "PROTOCOL_OP_READ_CURRENT_OBSERVATION_GLANCE",
    ]);
    const src = files
      .filter((f) => !f.includes("/player-view"))
      .map((f) => code(f))
      .join("\n");
    expect(src.match(/PROTOCOL_OP_[A-Z_]+/g)?.sort()).toEqual([
      "PROTOCOL_OP_ADVANCE_ACTIVE_PC_TO_TARGET",
      "PROTOCOL_OP_ADVANCE_ACTIVE_PC_TO_TARGET",
      "PROTOCOL_OP_ADVANCE_ACTIVE_PC_TO_TARGET",
      "PROTOCOL_OP_ADVANCE_CONFIRMED_PC_TRANSFER",
      "PROTOCOL_OP_ADVANCE_CONFIRMED_PC_TRANSFER",
      "PROTOCOL_OP_ADVANCE_NULL_PC_OOC_TO_TARGET",
      "PROTOCOL_OP_ADVANCE_NULL_PC_OOC_TO_TARGET",
      "PROTOCOL_OP_CEASE_CONFIRMED_PC_COLLECTION",
      "PROTOCOL_OP_CEASE_CONFIRMED_PC_COLLECTION",
      "PROTOCOL_OP_COMMIT_CONFIRMED_PC_COLLECTION",
      "PROTOCOL_OP_COMMIT_CONFIRMED_PC_COLLECTION",
      "PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION",
      "PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION",
      "PROTOCOL_OP_COMMIT_CONFIRMED_PC_RELOCATION",
      "PROTOCOL_OP_COMMIT_CONFIRMED_PC_RELOCATION",
      "PROTOCOL_OP_GET_PC_COLLECTION_REACH_TASK",
      "PROTOCOL_OP_GET_PC_COLLECTION_REACH_TASK",
      "PROTOCOL_OP_RESUME_NULL_PC_OOC_HELD_ADVANCE",
      "PROTOCOL_OP_RESUME_NULL_PC_OOC_HELD_ADVANCE",
      "PROTOCOL_OP_START_CONFIRMED_PC_COLLECTION",
      "PROTOCOL_OP_START_CONFIRMED_PC_COLLECTION",
      "PROTOCOL_OP_SUBMIT_PC_COLLECTION_REACH",
      "PROTOCOL_OP_SUBMIT_PC_COLLECTION_REACH",
    ]);
  });

  it("states the player's authority only through the contracts' own constant, never as a literal, and never takes one from input", () => {
    for (const f of files) {
      expect(code(f), f).not.toMatch(/role\.player|permission\.player_choice|role\.archivist/);
    }
    const commands = code(`${SRC}/commands.ts`);
    // ARRIVE-CHAT-1 adds one: the record of the player's choice to finish the journey
    expect(commands.match(/PLAYER_CHOICE_AUTHORITY/g)?.length).toBe(8);
    const cli = identifiers(`${SRC}/cli.ts`);
    expect(cli).not.toMatch(
      /\brole\b|\bpermission\b|PLAYER_CHOICE_AUTHORITY|authored_under|transaction_id|\bpc_id\b/,
    );
  });

  it("invents no delivery boundary: no default, literal time, unit or arithmetic on the declared value anywhere in the package", () => {
    for (const f of files) {
      const src = identifiers(f);
      // the declared value is only parsed from input, retained, compared for equality and handed on
      expect(src, f).not.toMatch(
        /delivery_at\s*[:=]\s*\d|delivery_at[^\n;]*[-+*/]\s*\d|\bLOG_T|\bat\(\d|\bdefault[A-Za-z]*(Delivery|Boundary|Duration|Eta)/i,
      );
      expect(src, f).not.toMatch(/\bDate\.now\b|new Date\(|performance\.now|Math\.random/);
    }
    // The gathering command reads the retained ruling's duration. No module invents travel timing or routes.
    for (const f of files) {
      const src = identifiers(f);
      const travelSource =
        f.endsWith("/commands.ts") || f.endsWith("/collection-referee.ts")
          ? src.replace(
              /(?:ruling\??|fields)\.duration|duration: initial\?\.ruling\?\.duration/g,
              "",
            )
          : src;
      expect(travelSource, f).not.toMatch(
        /\b(duration|speed|distance|pathfind|routeFind|travelTime)\b/i,
      );
    }
  });

  it("offers no flag, field or word that can pre-confirm, skip or script a confirmation", () => {
    const cli = readFileSync(`${SRC}/cli.ts`, "utf8");
    expect(cli).not.toMatch(
      /--yes|--confirm\b|--force|--assume|--non-interactive|--auto|--confirmed/,
    );
    for (const f of files)
      expect(identifiers(f), f).not.toMatch(/\bconfirmed\s*[:=?]|\bconfirmed:\s*(true|boolean)/);
  });
});

describe("a real journey stays inside its bounds", () => {
  it("writes only the owners' own facts, in their key spaces: nothing is added that the five existing paths do not publish", async () => {
    const dirs = copyCampaign(template);
    const s = await openSession(dirs);
    const before = new Set(s.campaign.store.listFacts().map((f) => f.key));
    await relocate(ctxOf(s, scriptedTerminal("confirm")), RELOCATE_INPUT);
    await advance(ctxOf(s, scriptedTerminal("confirm")));
    const added = s.campaign.store
      .listFacts()
      .map((f) => f.key)
      .filter((k) => !before.has(k));
    const allowed = [
      /^pc\/[^/]+\/movement\/(commitment|request)$/,
      /^logistics\/(commitment|transfer|delivery)\//,
      /^temporal\/(object\/|transaction\/|transaction-authority\/|boundary-index$)/,
      /^world\/[^/]+\/entity\/[^/]+\/transition$/,
    ];
    expect(added.length).toBeGreaterThan(5);
    for (const key of added)
      expect(
        allowed.some((r) => r.test(key)),
        key,
      ).toBe(true);
    // every group the journey published carries the canon-write authority the owners' paths use, authored by no host input
    const stray = s.campaign.store
      .listFacts()
      .filter((f) => !before.has(f.key))
      .map((f) => s.campaign.store.committedGroup(f.provenance.intent_id)!)
      .filter((g) => g.authority.role !== "role.archivist");
    expect(stray).toEqual([]);
    await s.close();
  }, 120_000);

  it("shows the operator only permitted status: no fact key, revision, hash, group or hidden-state identity", async () => {
    const dirs = copyCampaign(template);
    const s = await openSession(dirs);
    const t1 = scriptedTerminal("confirm");
    const t2 = scriptedTerminal("confirm");
    const a = await relocate(ctxOf(s, t1), RELOCATE_INPUT);
    const b = await advance(ctxOf(s, t2));
    const shown = [...t1.said, ...t2.said, a.message, b.message].join("\n");
    expect(shown).not.toMatch(
      /sha256|state_sha|revision|journal|group_id|intent_id|operator-advance|operator-intent|operator-confirmation|pc\/|logistics\/|temporal\/|obj-logistics|DEPENDENCY_UNRESOLVED|STOP_AFTER|continuation|held|unresolved/i,
    );
    await s.close();
  }, 120_000);

  it("keeps the retained intents owner-only and outside the campaign package, holding no secret or world fact", async () => {
    const dirs = copyCampaign(template);
    const s = await openSession(dirs);
    await relocate(ctxOf(s, scriptedTerminal("confirm")), RELOCATE_INPUT);
    await advance(ctxOf(s, scriptedTerminal("confirm")));
    await s.close();
    expect(statSync(dirs.operatorDir).mode & 0o077).toBe(0);
    expect(readdirSync(dirs.campaignDir)).not.toEqual(
      expect.arrayContaining([expect.stringMatching(/intents/)]),
    );
    const [file] = readdirSync(dirs.operatorDir);
    const text = readFileSync(join(dirs.operatorDir, file!), "utf8");
    expect(text).not.toMatch(/sha256|state_sha|token|password|secret|credential/i);
    const parsed = JSON.parse(text) as { intents: { kind: string; status: string }[] };
    expect(parsed.intents.map((i) => [i.kind, i.status])).toEqual([
      ["RELOCATION", "COMMITTED"],
      ["ADVANCE", "COMMITTED"],
    ]);
  }, 120_000);
});
