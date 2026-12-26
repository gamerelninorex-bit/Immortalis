import { beforeForce1aOver } from "../support/force-1a-scoped-deltas.ts";
import { beforeForce2aOver } from "../support/force-2a-scoped-deltas.ts";
import { SET_1_STRICT_S2_NEW_OPERATOR_MODULES } from "../support/set-1-strict-s2-scoped-deltas.ts";
import { beforeEO1aOver } from "../support/e-o1a-scoped-deltas.ts";
// Referee restart repair composition: trusted wait cancellation only; exchange wire formats, authentication and all owner/spec pins remain unchanged.
// Zero-confirmation request-evidence composition: interface digests only; owner/spec pins remain unchanged.
// PR91 BLUE HOLD composition: readable review adaptation and exact private binding recovery; frozen owners/source locks unchanged.
// Composed implementation pin update: BLUE two-review brief 40620af901e0812d8b30fbaaa33f4bf3. Frozen sources/owners unchanged.
// BLUE v5.2 conformance — the local player-view MCP transport of the existing current Active-PC Glance read (bounded brief 2026-10-15, native pin
// 2026-10-15T09:56:12.551Z; exact base 76b3209739f47e047e7e4ea22e079410ec1a87cf). The slice adds operator-side modules, tests and documents. It moves
// no spec-lock pin, runtime-contract snapshot, acceptance-register row, status or open gate (OB-030 / F-028 stay Blocked; PF-6 stays unactivated),
// edits none of the gateway, projection, presentation, producer or referee modules it consumes or stands beside, and adds no owner, fact kind, schema,
// persistent key or dependency. Implementation pins change openly; frozen design, source lock, acceptance status and gates do not.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PROTOCOL_OP_READ_CURRENT_OBSERVATION_GLANCE } from "@immortalis/contracts";
import { code, gates, lock, register } from "../support/f027.ts";
import { PROTOCOL_ONLY_EVENT_SIGNAL_READ, protocolIndexExports } from "../support/protocol.ts";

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
const walk = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${d}/${e.name}`) : e.name.endsWith(".ts") ? [`${d}/${e.name}`] : [],
  );
const identifiers = (file: string): string =>
  code(file)
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '""')
    .replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
    .replace(/`(?:[^`\\]|\\.)*`/g, "``");

/** Byte-identical to the base 76b3209: the transport consumes or stands beside every one of these, and edits none. */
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
  // the observation producer and the operator modules the trusted read re-uses without edit
  "packages/operator/src/original-pc-keep.ts":
    "0c8614f5245770f6b65b4989c520eca3b710ce598146194605832173e572e30c",
  "packages/operator/src/local-operator.ts":
    "1bf152e2a05e64474beb661b215c33b1e4ab318ceff845856aaef916de3250a8",
  "packages/operator/src/session.ts":
    "256cc35dde918316c5bbeaf885d266148988ec79c37c57adb6e3ed737936e990",
  // the interpreter-only referee surface (a distinct, independently authenticated authority) and the operator command set
};

const NEW_MODULES = [
  // BLUE v5.2-A1 (host-requested time advance): eight further modules, added mechanically and bound by advance-request-conformance.test.ts
  "advance-request-answer-bin.ts",
  "advance-request-answer.ts",
  "advance-request-bin.ts",
  "advance-request-bind-bin.ts",
  "advance-request-cli.ts",
  "advance-request-exchange.ts",
  "advance-request-mcp.ts",
  "advance-request.ts",
  // BLUE v5.2-A1 (host-requested observation): eight further modules, added mechanically and bound by observe-request-conformance.test.ts
  "observe-request-answer-bin.ts",
  "observe-request-answer.ts",
  "observe-request-bin.ts",
  "observe-request-bind-bin.ts",
  "observe-request-cli.ts",
  "observe-request-exchange.ts",
  "observe-request-mcp.ts",
  "observe-request.ts",
  "player-view-bin.ts",
  "player-view-bind-bin.ts",
  "player-view-exchange.ts",
  "player-view-mcp.ts",
  "player-view.ts",
];

describe("existing owners, the gateway, the referee surface and the specification are untouched: the transport consumes them, never edits or duplicates them", () => {
  it("the runtime-contract snapshot, register and gates (not the F-027 lock, which F-027 v0.8 changed on purpose), IM-13/IM-14/IM-15, the observation producer and the referee surface are byte-identical to the base (except the source files PR #94 changed after this base, recorded as history in tests/support/historical-pin-inventory.ts and not compared with the working tree)", () => {
    for (const [file, hash] of Object.entries(UNCHANGED)) expect(sha(file), file).toBe(hash);
  });

  it("the frozen pins are the brief's", () => {
    const pin = (id: string) => lock.frozen_sources.find((s) => s.id === id)!.native_pin;
    expect(pin("I-001")).toBe("2026-09-25T00:17:49.551Z");
    expect(pin("F-014D")).toBe("2026-09-24T16:25:17.059Z");
    expect(pin("F-014B")).toBe("2026-09-25T23:42:29.547Z");
    expect(pin("NPK")).toBe("2026-09-25T00:18:32.532Z");
  });

  it("the operator package gained exactly the five transport modules (and, mechanically, the sixteen BLUE v5.2-A1 request modules), and the engine, contracts, protocol and testkit packages gained nothing", () => {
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
    expect(protocolIndexExports()).toEqual(PROTOCOL_ONLY_EVENT_SIGNAL_READ);
    expect(readdirSync("packages").sort()).toEqual([
      "contracts",
      "engine",
      "operator",
      "protocol",
      "testkit",
    ]);
    for (const f of [
      ...walk("packages/engine/src"),
      ...walk("packages/contracts/src"),
      ...walk("packages/testkit/src"),
      ...walk("packages/protocol/src"),
    ])
      expect(code(f), f).not.toMatch(
        /player-view|PlayerView|immortalis-player-view|playerViewRequestOf/,
      );
  });

  it("no dependency was added, and the package gained exactly the two entry points", () => {
    const pkg = JSON.parse(readFileSync("packages/operator/package.json", "utf8")) as {
      dependencies: Record<string, string>;
      bin: Record<string, string>;
    };
    expect(pkg.dependencies).toEqual({
      "@immortalis/contracts": "workspace:*",
      "@immortalis/engine": "workspace:*",
      "@immortalis/protocol": "workspace:*",
      zod: JSON.parse(readFileSync("packages/contracts/package.json", "utf8")).dependencies.zod,
    });
    expect(pkg.bin).toEqual({
      "immortalis-operator": "./src/bin.ts",
      "immortalis-referee": "./src/referee-bin.ts",
      "immortalis-referee-console": "./src/referee-console-bin.ts",
      "immortalis-player-view": "./src/player-view-bin.ts",
      "immortalis-player-view-bind": "./src/player-view-bind-bin.ts",
      // BLUE v5.2-A1 (host-requested observation): three further entry points, added mechanically; the player-view entries are unchanged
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
    expect(JSON.parse(readFileSync("package.json", "utf8")).devDependencies).not.toHaveProperty(
      "@modelcontextprotocol/sdk",
    );
  });
});

describe("the transport composes the existing path only, and takes no authority, identity, basis or time from the host", () => {
  it("takes from the protocol package only the Glance binder, the Glance read and its result type, and from the contracts the one operation and the one refusal", () => {
    const protocolNames = (file: string) =>
      [
        ...readFileSync(file, "utf8").matchAll(
          /import (?:type )?\{([^}]*)\} from "@immortalis\/protocol"/g,
        ),
      ].flatMap((m) =>
        m[1]!
          .split(",")
          .map((n) => n.trim().replace(/^type /, ""))
          .filter(Boolean),
      );
    const all = NEW_MODULES.flatMap((m) => protocolNames(`packages/operator/src/${m}`));
    expect([...new Set(all)].sort()).toEqual([
      "ReadCurrentObservationGlanceResult",
      "bindTrustedCurrentPlayerContext",
      "readCurrentObservationGlance",
    ]);
    const src = NEW_MODULES.map((m) => identifiers(`packages/operator/src/${m}`)).join("\n");
    expect(new Set(src.match(/PROTOCOL_OP_[A-Z_]+/g))).toEqual(
      new Set(["PROTOCOL_OP_READ_CURRENT_OBSERVATION_GLANCE"]),
    );
    expect(PROTOCOL_OP_READ_CURRENT_OBSERVATION_GLANCE).toBe("read_current_observation_glance");
  });

  it("the tool surface is exactly one tool named for the existing operation, with no input property", () => {
    const text = readFileSync("packages/operator/src/player-view-mcp.ts", "utf8");
    expect(text.match(/\bname:\s*PLAYER_VIEW_TOOL/g)).toHaveLength(1);
    const tools = text.slice(text.indexOf("const TOOLS = ["), text.indexOf("] as const;"));
    expect(tools.match(/\bname:/g)).toHaveLength(1);
    expect(text).toContain(
      'inputSchema: { type: "object", properties: {}, additionalProperties: false }',
    );
    expect(text).toContain(
      "export const PLAYER_VIEW_TOOL = PROTOCOL_OP_READ_CURRENT_OBSERVATION_GLANCE;",
    );
  });

  it("every failure the host can observe is the existing refusal, built from the contracts' own constants and never from a message of its own", () => {
    for (const m of ["player-view.ts", "player-view-mcp.ts"]) {
      const src = code(`packages/operator/src/${m}`);
      expect(src, m).toContain("PROJECTION_UNAVAILABLE_MESSAGE");
      expect(src, m).not.toMatch(/no projection is available/);
    }
  });
});

describe("register, lock and gate honesty: nothing moved, and the documents claim no more than was built", () => {
  it("no register row is PASS/FAIL or mentions this slice, and the sources stay at their lock pins", () => {
    expect(
      register.filter((r) => r.status !== "NOT_IMPLEMENTED" && r.status !== "BLOCKED"),
    ).toEqual([]);
    expect(JSON.stringify(register)).not.toMatch(
      /player-view|player view|current-observation-glance/i,
    );
  });

  it("every open gate stays at its recorded status; PF-6/F-028, provider, deployment and migration stay inactive; IA-07 stays BLOCKED", () => {
    const statusOf = (id: string) => gates.find((g) => g.id === id)?.status;
    expect(statusOf("PF-6/F-028")).toBe("NOT_ACTIVATED_BLOCKED");
    expect(statusOf("PROVIDER")).toBe("NOT_ADOPTED");
    expect(statusOf("DEPLOYMENT")).toBe("NOT_ACTIVATED");
    expect(statusOf("MIG-01..MIG-10")).toBe("DECLARATIVE_ONLY");
    expect(register.find((r) => r.id === "IA-07")?.status).toBe("BLOCKED");
  });

  it("the foundation document cites the brief, the base and the lock, and states what is and is not claimed", () => {
    const doc = readFileSync("docs/protocol-player-view-mcp-foundation.md", "utf8");
    expect(doc).toContain("3fa20af901e081fa9b03d6a44aea18b2");
    expect(doc).toContain("2026-10-15T09:56:12.551Z");
    expect(doc).toContain("76b3209739f47e047e7e4ea22e079410ec1a87cf");
    expect(doc).toMatch(/No PASS acceptance is claimed/);
    expect(doc).toMatch(/mechanism-only/i);
    expect(doc).toMatch(/certifies live-model perception/);
    expect(doc).toMatch(/Independent BLUE review remains/);
    expect(doc).toMatch(/OB-030/);
    expect(doc).toMatch(/no person and no remote login/i);
    expect(doc).toMatch(/\*\*confers no role and no permission\*\*/);
    expect(doc).toContain("docs/evidence/b52-direct-observation-live-host.md");
    expect(doc).toContain("evidence/player-view-mcp-real-host.md");
  });

  it("the real-host report is separate from the scripted evidence and claims no semantic validation", () => {
    const report = readFileSync("docs/evidence/player-view-mcp-real-host.md", "utf8");
    expect(report).toMatch(/Reported \*\*separately\*\*/);
    expect(report).toMatch(/not acceptance/);
    expect(report).toMatch(/scripted, plumbing-only/);
    expect(report).not.toMatch(/\bPASS\b(?! acceptance)/);
    const calls = JSON.parse(
      readFileSync("docs/evidence/player-view-mcp-real-host/host-calls.json", "utf8"),
    ) as { runs: { events: { event: string; is_error?: boolean; text?: string }[] }[] };
    const results = calls.runs.map((r) => r.events.find((e) => e.event === "tool_result")!);
    expect(results.map((r) => r.is_error)).toEqual([false, true]);
    expect(JSON.parse(results[0]!.text!).ok).toBe(true);
    expect(results[1]!.text).toBe(
      '{"ok":false,"error":{"code":"PROJECTION_UNAVAILABLE","message":"no projection is available"}}',
    );
    expect(JSON.stringify(calls)).not.toMatch(/\/tmp\/|scratchpad|secret/i);
  });
});
