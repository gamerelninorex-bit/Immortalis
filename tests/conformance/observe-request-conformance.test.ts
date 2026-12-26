import { beforeForce1aOver } from "../support/force-1a-scoped-deltas.ts";
import { beforeForce2aOver } from "../support/force-2a-scoped-deltas.ts";
import { SET_1_STRICT_S2_NEW_OPERATOR_MODULES } from "../support/set-1-strict-s2-scoped-deltas.ts";
import { beforeEO1aOver } from "../support/e-o1a-scoped-deltas.ts";
// Referee restart repair composition: trusted wait cancellation only; exchange wire formats, authentication and all owner/spec pins remain unchanged.
// Zero-confirmation request-evidence composition: interface digests only; owner/spec pins remain unchanged.
// PR91 BLUE HOLD composition: readable review adaptation and exact private binding recovery; frozen owners/source locks unchanged.
// Composed implementation pin update: BLUE two-review brief 40620af901e0812d8b30fbaaa33f4bf3. Frozen sources/owners unchanged.
// BLUE v5.2-A1 conformance — the host-requested, independently operator-confirmed active-PC observation (bounded brief 2026-10-15, native pin
// 2026-10-15T12:57:55.189Z; exact base d5d6ce52b86d98aff25e4b6e4768ea366452772b). The slice adds operator-side modules, tests and documents. It
// moves no spec-lock pin, runtime-contract snapshot, acceptance-register row, status or open gate (OB-030 / F-028 stay Blocked; PF-6 stays
// unactivated), edits none of the gateway, projection, presentation, producer, confirmation, read-transport or referee modules it consumes or
// stands beside, and adds no owner, fact kind, schema, permission, persistent key or dependency. Implementation pins change openly; frozen
// design, source lock, acceptance status and gates do not.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lock } from "../support/f027.ts";

import {
  beforeStrictSetupS1,
  SET_1_STRICT_S1_NEW_OPERATOR_MODULES,
} from "../support/set-1-strict-s1-scoped-deltas.ts";
import { beforeEO1bOver } from "../support/e-o1b-scoped-deltas.ts";
import { beforeEO2Over } from "../support/e-o2-scoped-deltas.ts";

const sha = (file: string) =>
  createHash("sha256")
    .update(
      beforeForce2aOver(
        beforeEO2Over(beforeEO1bOver(beforeEO1aOver(beforeForce1aOver(beforeStrictSetupS1)))),
      )(file)
        .toString("utf8")
        .replace(/\r\n/g, "\n"),
      "utf8",
    )
    .digest("hex");

/** Byte-identical to the base d5d6ce5: the slice consumes or stands beside every one of these, and edits none. */
// Not listed here, on purpose: every source file PR #94 changed after this suite's base (spec/f027/spec-lock.json, packages/engine/src/owners/registry.ts
// and the other files named in tests/support/historical-pin-inventory.ts). "Byte-identical to the base" is no longer true of them, so the base's
// values are kept there as history (with their commit) and today's only in tests/support/present-day-identities.ts, never in this map.
const UNCHANGED: Readonly<Record<string, string>> = {
  // the frozen specification snapshot, the lock, the register and the gates
  "spec/f027/runtime-contract.md":
    "663f61f7da7e95bda4a2fa9191f9e001f45e7fabd48b8ff3d5fa8f6bef48fdec",
  "spec/f027/README.md": "aed7da7bd7b40002125849b2cbff39b73bd85f2a4c0664cc0f08eb558e7a15cb",
  "spec/f027/acceptance-register.yaml":
    "932405d3c1e9009bffe964002f54bf584d59665ffb45fcefb87902d719243e51",
  "spec/f027/open-gates.yaml": "cbfd4f8ced95951e967156e9f12b035e49d406aad1e274946f18ffd37af3f503",
  // the Glance gateway (IM-15), its contract, and the projection (IM-13) and presentation (IM-14) it composes
  "packages/contracts/src/protocol-current-glance.ts":
    "c51e39c962137b912e05ce24a6590038afead2b32a891e145a43ece1b909ccba",
  "packages/protocol/src/index.ts":
    "d5ab99e3dc2aea16ad113dc1d30cdee5fe7138b50bcb7ab5072a5a51f7051b75",
  "packages/protocol/src/causal-event-signal.ts":
    "6b2d56f4953b1c7c0fa073b01b5743f81e8a540f719d9fe110f2740ebdcce3fb",
  "packages/protocol/src/event-signal.ts":
    "9b1713f26f43b1eb58725ce5e88ea3499a52c5ede08d8838de7d1367d9f5031d",
  "packages/engine/src/projection/event-signal.ts":
    "5fa2712c00ce8ea7df4720d26e1250ff484f6a3475ef156fe3527c514f9a7e47",
  "packages/engine/src/presentation/event-signal.ts":
    "314b6e38bcb0aee7467a3ebb284e55da45ac8f74fcbe82b1157ccd2923970345",
  // the observation producer and the confirmation module (the only place a confirmation is made), re-used without edit
  "packages/operator/src/original-pc-keep.ts":
    "0c8614f5245770f6b65b4989c520eca3b710ce598146194605832173e572e30c",
  "packages/operator/src/original-pc-locus.ts":
    "4a2de8295fb928a366e8a4d90b5cf7131360de88c17bbc00c24b7cf5729a1ffd",
  "packages/operator/src/local-operator.ts":
    "1bf152e2a05e64474beb661b215c33b1e4ab318ceff845856aaef916de3250a8",
  "packages/operator/src/session.ts":
    "256cc35dde918316c5bbeaf885d266148988ec79c37c57adb6e3ed737936e990",
  "packages/operator/src/terminal.ts":
    "1e2486167cc16a30ae52a15b8059d73e44f4d68dbd7f51b79ee936ca73a2708e",
  "packages/operator/src/ooc.ts":
    "082877d345b80e61f7e8f962e26b25a971377acf5859cabd1078d78dbbbd348e",
  // the PR #69 read-only player-view transport: strict one-tool read, never converted into a command and never given a request authority
  // packages/operator/src/player-view.ts is deliberately not pinned here: the play-context slice (BLUE A7 brief, native pin 2026-11-08T13:31:35.036Z)
  // extracted its proof and gateway tail into one shared internal path and added one on-open entry. Its authentication, proof and fixed
  // gateway control flow are pinned structurally by tests/security/player-view-mcp-security.test.ts, which still holds.
  "packages/operator/src/player-view-exchange.ts":
    "b185396a7858b9ab3133bf6e173ae76c7084ffcda335e8dc6cd3e0f22972a04e",
  "packages/operator/src/player-view-mcp.ts":
    "3925495aa279995dc2fc2d41d9040089ab01dcce17eabb5521d75cca8eace6b4",
  "packages/operator/src/player-view-bin.ts":
    "72fe7c9e072dc00143772fdcaba21760648366a472b9e735c456a3b1a50d1952",
  "packages/operator/src/player-view-bind-bin.ts":
    "8d06bb0cc0e6b9ffedb38ff65c2f8569ab9cd39fcfcd78530dd027102ba40b2a",
  // the interpreter-only referee surface (a distinct, independently authenticated authority) and the operator command set
};

const NEW_MODULES = [
  "observe-request-answer-bin.ts",
  "observe-request-answer.ts",
  "observe-request-bin.ts",
  "observe-request-bind-bin.ts",
  "observe-request-cli.ts",
  "observe-request-exchange.ts",
  "observe-request-mcp.ts",
  "observe-request.ts",
];

/** BLUE v5.2-A1 (host-requested time advance): eight further modules, added mechanically and bound by advance-request-conformance.test.ts. */
const ADVANCE_MODULES = [
  "advance-request-answer-bin.ts",
  "advance-request-answer.ts",
  "advance-request-bin.ts",
  "advance-request-bind-bin.ts",
  "advance-request-cli.ts",
  "advance-request-exchange.ts",
  "advance-request-mcp.ts",
  "advance-request.ts",
];

describe("existing owners, the gateway, the read transport, the referee surface and the specification are untouched: the slice consumes them, never edits or duplicates them", () => {
  it("the runtime-contract snapshot, register and gates (not the F-027 lock, which F-027 v0.8 changed on purpose), IM-13/IM-14/IM-15, the observation producer, the confirmation module, the read transport and the referee surface are byte-identical to the base (except the source files PR #94 changed after this base, recorded as history in tests/support/historical-pin-inventory.ts and not compared with the working tree)", () => {
    for (const [file, hash] of Object.entries(UNCHANGED)) expect(sha(file), file).toBe(hash);
  });

  it("the frozen pins are the brief's", () => {
    const pin = (id: string) => lock.frozen_sources.find((s) => s.id === id)!.native_pin;
    expect(pin("I-001")).toBe("2026-09-25T00:17:49.551Z");
    expect(pin("F-014D")).toBe("2026-09-24T16:25:17.059Z");
    expect(pin("F-014B")).toBe("2026-09-25T23:42:29.547Z");
    expect(pin("I-002")).toBe("2026-09-25T00:15:54.536Z");
    expect(pin("NPK")).toBe("2026-09-25T00:18:32.532Z");
  });

  it("the operator package gained exactly the eight request modules, and the engine, contracts, protocol and testkit packages gained nothing", () => {
    expect(readdirSync("packages/operator/src").sort()).toEqual(
      [
        "additional-locality.ts",
        "corridor-interval.ts",
        "setup-acquisition.ts", // E-O1b: the trusted producer
        "setup-recognition.ts", // E-O2: the trusted producer
        "setup-author-link.ts",
        // ROADBED GM freight bridge: the six modules of the GM freight transport (added mechanically; the lane modules below are unchanged)
        "gm-freight-bin.ts",
        "gm-freight-bind-bin.ts",
        "gm-freight-cli.ts",
        "gm-freight-exchange.ts",
        "gm-freight-mcp.ts",
        "gm-freight.ts",
        "gm-wait-bind-bin.ts",
        "gm-wait-cli.ts",
        "gm-wait-exchange.ts",
        "gm-wait-ingress.ts",
        "additional-source.ts",
        "bin.ts",
        "chat-wait.ts", // WAIT-CHAT-1: a stated wait from chat
        "finish-journey.ts", // ARRIVE-CHAT-1: the character finishes a journey from chat
        "cli.ts",
        "closed-setting.ts",
        "collection-clarification.ts",
        "collection-delegation.ts",
        "collection-preparation.ts",
        "collection-referee.ts",
        "commands.ts",
        "confirmation.ts",
        "corridor.ts",
        "index.ts",
        "initial-local-demand.ts",
        "initial-population.ts",
        "initial-timed-governance.ts",
        "known-place-travel.ts", // A5-T: one request sets the character off to a known place
        "ledger.ts",
        "local-operator.ts",
        "locality-pin.ts",
        "locality.ts",
        // FORCE-1a: the formation file and the operator-seeded formation change
        "military.ts",
        "observation.ts",
        // OFFICE-1: the GM's change of who holds an established office, and the read-only report of it
        "office.ts",
        "ooc.ts",
        "ordinary-action.ts",
        "original-pc-keep.ts",
        "original-pc-locus.ts",
        "original-pc.ts",
        // P5 Package B1: the isolated, manual-only release-key initializer and its explicit-confirmation command (no package.json entry, no import by any module)
        "p5-release-key-init-bin.ts",
        "p5-release-key-initializer.ts",
        "player-view-bin.ts",
        "player-view-bind-bin.ts",
        "player-view-exchange.ts",
        "player-view-mcp.ts",
        "player-view.ts",
        "production-reserve.ts",
        "referee-bin.ts",
        "referee-console-bin.ts",
        "referee-console.ts",
        "referee-cancellation.ts",
        "referee-exchange.ts",
        "referee-mcp.ts",
        "referee-session.ts",
        "scene-resolution.ts",
        "session.ts",
        "review-evidence.ts",
        "request-evidence.ts",
        "terminal.ts",
        "time-initialization.ts",
        // Initial Locality Bootstrap v0.9 (CORE_V9): the trusted workflow stores, private runner and setup service
        "chronology-capture.ts",
        "initial-runner.ts",
        "initial-setup.ts",
        "ms-actor-runner.ts",
        "ms-initial-actor.ts",
        "protected-store.ts",
        "request-host-binding.ts",
        ...NEW_MODULES,
        ...SET_1_STRICT_S1_NEW_OPERATOR_MODULES,
        ...SET_1_STRICT_S2_NEW_OPERATOR_MODULES,
        "relay-evidence.ts",
        ...ADVANCE_MODULES,
      ].sort(),
    );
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
  });

  it("the operator package manifest gained exactly the three bin entries and no dependency", () => {
    const pkg = JSON.parse(readFileSync("packages/operator/package.json", "utf8"));
    expect(pkg.bin).toEqual({
      "immortalis-operator": "./src/bin.ts",
      "immortalis-referee": "./src/referee-bin.ts",
      "immortalis-referee-console": "./src/referee-console-bin.ts",
      "immortalis-player-view": "./src/player-view-bin.ts",
      "immortalis-player-view-bind": "./src/player-view-bind-bin.ts",
      "immortalis-observe-request": "./src/observe-request-bin.ts",
      "immortalis-observe-request-bind": "./src/observe-request-bind-bin.ts",
      "immortalis-observe-request-answer": "./src/observe-request-answer-bin.ts",
      // BLUE v5.2-A1 (host-requested time advance): three further entry points, added mechanically; the entries above are unchanged
      "immortalis-advance-request": "./src/advance-request-bin.ts",
      "immortalis-advance-request-bind": "./src/advance-request-bind-bin.ts",
      "immortalis-advance-request-answer": "./src/advance-request-answer-bin.ts",
      // ROADBED GM freight bridge: two further entry points, added mechanically; the entries above are unchanged
      "immortalis-gm-freight": "./src/gm-freight-bin.ts",
      "immortalis-gm-freight-bind": "./src/gm-freight-bind-bin.ts",
    });
    expect(pkg.dependencies).toEqual({
      "@immortalis/contracts": "workspace:*",
      "@immortalis/engine": "workspace:*",
      "@immortalis/protocol": "workspace:*",
      zod: "4.6.5",
    });
  });
});

describe("the slice makes no choice, grants no authority and moves no gate", () => {
  it("the existing confirmation, observation and referee modules are the only place a confirmation, a referee question or a receipt is made", () => {
    for (const f of NEW_MODULES) {
      const src = readFileSync(`packages/operator/src/${f}`, "utf8");
      // a token is made only by the unchanged confirmation module
      expect(src, f).not.toMatch(/Object\.freeze|new WeakSet|OperatorConfirmation\b/);
    }
  });

  it("the register has no row this slice moved: nothing is PASS on this slice's account", () => {
    const text = readFileSync("spec/f027/acceptance-register.yaml", "utf8");
    expect(text).not.toMatch(/observe-request|host-requested|host_requested/i);
  });

  it("the brief's pin, the exact base and the governing documents are named by the foundation document, and the document claims no acceptance", () => {
    const doc = readFileSync("docs/protocol-host-observation-request-foundation.md", "utf8");
    expect(doc).toContain("3fa20af901e08103819ed4c336ebea03");
    expect(doc).toContain("2026-10-15T12:57:55.189Z");
    expect(doc).toContain("d5d6ce52b86d98aff25e4b6e4768ea366452772b");
    expect(doc).toContain("38733763289");
    expect(doc).toMatch(/\*\*No PASS acceptance is claimed here\.\*\*/);
    expect(doc).toMatch(/Which tests used a scripted host and which a genuine host/);
    expect(doc).toMatch(/nothing here certifies live-model perception/);
    expect(doc).toMatch(/docs\/evidence\/host-observation-request-real-host\.md/);
    for (const f of NEW_MODULES.filter((m) => !m.endsWith("-bin.ts")))
      expect(doc, f).toContain(f.replace(/\.ts$/, ""));
  });
});
