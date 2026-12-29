// T1 mechanism only. The OAuth/MCP client and GM/referee are scripted; the chat ingress, owners and Glance are real.
import { chmodSync, existsSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  accessEventKey,
  accessPacketKey,
  observationTransactionId,
  REFEREE_OP_SCENE,
  SceneHostDecisionSchema,
  temporalTransactionKey,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  observationEventId,
  verifyEpistemicIntegrity,
} from "@immortalis/engine";
import { runCli } from "@immortalis/operator";
import { beforeAll, describe, expect, it } from "vitest";
import { captureObservation } from "../../apps/phone/src/recovery.ts";
import { playerViewSecretPath } from "../../packages/operator/src/player-view-exchange.ts";
import { runPlayerViewBindCli } from "../../packages/operator/src/player-view-mcp.ts";
import { Chat, REFEREE } from "../support/chat-client.ts";
import { MOMENT, openOrdinary, resumed, stage, started, type Slot } from "../support/chat-route.ts";
import { PC_WORDS, redScene, screenScene } from "../support/observation.ts";
import { scriptedTerminal } from "../support/operator.ts";
import { policyOf, serviceOver } from "../support/play-context.ts";
import { bindScene, sceneAnswer, startScene } from "../support/scene.ts";

const AT = { unit: MOMENT.unit, value: MOMENT.value };
const GLANCE = "a broad patch of bright red on pale plaster";
const REFUSAL = "This observation is not available. Nothing was started.";
const BLIND = "One ordinary human body; I am permanently blind and have no visual faculty";

async function owners(s: Slot) {
  const c = await openOrdinary(s.campaignDir);
  try {
    const binding = c.binding();
    const pcId = binding?.value.active_pc.entity_id;
    const eventId = pcId ? observationEventId(pcId, AT) : null;
    return {
      head: c.store.head(),
      facts: c.store.listFacts(),
      binding,
      pcId,
      custody: pcId ? c.pcPhysicalLocusCustody(pcId) : null,
      clock: c.store.getFact("temporal/state"),
      event: eventId ? c.store.getFact(accessEventKey(eventId)) : null,
      packet: eventId && pcId ? c.store.getFact(accessPacketKey(eventId, pcId)) : null,
      transaction: eventId
        ? c.store.getFact(temporalTransactionKey(observationTransactionId(eventId)))
        : null,
      violations: [...c.verify(), ...verifyEpistemicIntegrity(c.store)],
    };
  } finally {
    await c.close();
  }
}

async function originalSetup(
  o: {
    clock?: boolean;
    custody?: boolean;
    sceneHost?: boolean;
    words?: { embodiment: string; presence: string };
    setting?: ReturnType<typeof redScene>;
  } = {},
) {
  const r = await started({
    mutateSetting: o.setting ?? redScene(),
    policy: policyOf(),
    characterWords: o.words ?? PC_WORDS,
  });
  try {
    for (const [tool, args] of [
      ...(o.custody === false ? [] : ([["establish_character_location", {}]] as const)),
      ...(o.clock === false ? [] : ([["state_starting_moment", MOMENT]] as const)),
    ] as const) {
      const { finished } = await stage(r.chat, tool, args);
      expect(finished.data?.exit_code, finished.text).toBe(0);
    }
    if (o.sceneHost !== false) await bindScene(r.s.operatorDir);
    // The operator already bound the service's read-only view prior to play.
    const cfg = r.s.config;
    expect(
      await runPlayerViewBindCli(
        [
          "--campaign",
          cfg.campaignDir,
          "--campaign-id",
          cfg.campaignId,
          "--host-id",
          cfg.playerViewHostId!,
          "--operator-dir",
          cfg.operatorDir,
        ],
        { out: () => undefined },
      ),
    ).toBe(0);
    expect(existsSync(cfg.scenarioFile)).toBe(false);
    return r.s;
  } finally {
    await r.stop();
  }
}

function setScenario(s: Slot, pcId: string) {
  // The configured control supplies all seven engineering keys while keeping owner state identical.
  writeFileSync(
    s.config.scenarioFile,
    JSON.stringify({
      player_character: pcId,
      world: "world-courtyard",
      source: "src-loose-stones",
      reserve: "reserve-salt",
      quantity_unit: "handful",
      mechanism: "hand",
      basis: "test-basis",
    }),
    { mode: 0o600 },
  );
}

function viewSecret(s: Slot) {
  return playerViewSecretPath(
    { stateDir: s.operatorDir, campaignId: s.config.campaignId },
    s.config.playerViewHostId!,
  );
}

describe("ordinary look before collection preparation", () => {
  let setup: Slot;
  beforeAll(async () => {
    setup = await originalSetup();
  }, 120_000);

  it("earns the same Glance and owner records with and without a configured scenario", async () => {
    const results = [];
    for (const configured of [true, false]) {
      const r = await serviceOver(setup, { scene: {} });
      try {
        const before = await owners(r.s);
        expect(before.pcId).toBeDefined();
        expect(before.custody).toBeDefined();
        expect(before.clock?.value).toMatchObject({ canonical_time: AT });
        expect(before.event).toBeUndefined();
        expect(before.packet).toBeUndefined();
        expect(before.facts.some((f) => /collection|production\/reserve\//.test(f.key))).toBe(
          false,
        );
        expect(existsSync(r.s.config.scenarioFile)).toBe(false);
        expect(r.gm!.answered).toEqual([]);
        if (configured) setScenario(r.s, before.pcId!);
        const captured = await captureObservation(r.s.config, before.pcId!);
        expect(captured).not.toBeNull();

        // A scripted assistant's mapping of the separate request “look around”. A bare look takes no arguments.
        const { finished } = await stage(r.chat, "observe_surroundings", {}, () => null);
        expect(finished.data?.exit_code, finished.text).toBe(0);
        expect(finished.elicited).toEqual([]);
        const glance = await r.chat.call("read_current_observation_glance");
        expect(glance.isError, glance.text).toBe(false);
        expect(glance.text).toContain(GLANCE);
        expect(glance.text).not.toMatch(/reserve|source-delivery|recoverable|verdict|secret|token/);

        const after = await owners(r.s);
        expect(after.violations).toEqual([]);
        expect(after.binding).toEqual(before.binding);
        expect(after.custody).toEqual(before.custody);
        expect(after.clock?.value).toMatchObject({ canonical_time: AT });
        expect(after.event).toMatchObject({ owner: "epistemic_access" });
        expect(after.packet).toMatchObject({ owner: "epistemic_access" });
        expect(after.transaction).toMatchObject({
          owner: "temporal_kernel",
          value: {
            trigger: { kind: "direct-observation" },
            opening: { basis_time: AT },
            outcome: { actual_stop: AT },
          },
        });
        expect(after.facts).toEqual(
          expect.arrayContaining(before.facts.filter((f) => f.key !== "temporal/state")),
        );
        expect(after.facts.some((f) => /collection|production\/reserve\//.test(f.key))).toBe(false);
        expect(existsSync(r.s.config.scenarioFile)).toBe(configured);
        expect(r.gm!.answered).toHaveLength(1);
        results.push({ glance: glance.text, canon: after });

        const retry = await stage(r.chat, "observe_surroundings", {}, () => null);
        expect(retry.finished.data?.exit_code, retry.finished.text).toBe(0);
        expect(retry.finished.elicited).toEqual([]);
        expect(r.gm!.answered).toHaveLength(1);
        if (!configured) {
          // The scene publication changed the task's inputs. A stale capture cannot replay a now-earned receipt.
          const current = await captureObservation(r.s.config, before.pcId!);
          expect(current?.task_id).not.toBe(captured!.task_id);
          const terminal = scriptedTerminal();
          const lines: string[] = [];
          const code = await runCli(
            [
              "observe-surroundings",
              "--campaign",
              r.s.campaignDir,
              "--campaign-id",
              r.s.config.campaignId,
              "--operator-dir",
              r.s.operatorDir,
              "--player-character",
              before.pcId!,
            ],
            {
              terminal,
              originalObservationTaskId: captured!.task_id,
              out: (line) => lines.push(line),
            },
          );
          expect(code).toBe(3);
          expect(lines).toContain("STATUS OBSERVATION_NOT_ESTABLISHED");
          expect(lines.join(" ")).not.toContain(GLANCE);
          expect(terminal.asked()).toBe(0);
        }
        expect(await owners(r.s)).toEqual(after);
      } finally {
        await r.stop();
      }
      if (!configured) {
        const back = await resumed(r.s, { policy: policyOf() });
        try {
          const retry = await stage(back.chat, "observe_surroundings", {}, () => null);
          expect(retry.finished.data?.exit_code, retry.finished.text).toBe(0);
          expect(retry.finished.elicited).toEqual([]);
          expect((await back.chat.call("read_current_observation_glance")).text).toBe(
            results[1]?.glance,
          );
          expect(await owners(r.s)).toEqual(results[1]?.canon);
          for (const tool of ["collect", "gather"])
            expect(
              (
                await back.chat.call(tool, {
                  amount: 1,
                  ...(tool === "gather" ? { until: "complete" } : {}),
                })
              ).isError,
            ).toBe(true);
          expect(await owners(r.s)).toEqual(results[1]?.canon);
        } finally {
          await back.stop();
        }
      }
    }
    expect(results[1]).toEqual(results[0]);
  });

  it.each(["malformed", "partial", "symlink", "writable", "other character"] as const)(
    "refuses a present %s scenario without substituting an identity",
    async (kind) => {
      const r = await serviceOver(setup, { scene: {} });
      try {
        const before = await owners(r.s);
        const file = r.s.config.scenarioFile;
        if (kind === "malformed" || kind === "partial")
          writeFileSync(file, kind === "malformed" ? "{" : '{"player_character":"some-pc"}', {
            mode: 0o600,
          });
        else if (kind === "symlink") symlinkSync("absent-scenario.json", file);
        else {
          setScenario(r.s, kind === "other character" ? "some-other-character" : before.pcId!);
          if (kind === "writable") chmodSync(file, 0o666);
        }
        const reply = await r.chat.call("observe_surroundings");
        expect(reply.isError).toBe(true);
        expect(reply.text).toBe(REFUSAL);
        expect(r.gm!.answered).toEqual([]);
        expect(await owners(r.s)).toEqual(before);
      } finally {
        await r.stop();
      }
    },
  );

  it("requires the already-bound view and the authenticated player grant", async () => {
    const r = await serviceOver(setup, { scene: {} });
    try {
      const before = await owners(r.s);
      const referee = new Chat(r.s.base);
      expect((await referee.link("referee", { referee: REFEREE })).ok).toBe(true);
      await referee.init({});
      expect((await referee.call("observe_surroundings")).json?.error?.message).toBe(
        "unknown tool",
      );
      expect(
        (await r.chat.call("observe_surroundings", { player_character: before.pcId })).isError,
      ).toBe(true);

      const secret = viewSecret(r.s);
      expect(existsSync(secret)).toBe(true);
      const configPath = join(dirname(secret), "config.json");
      const original = readFileSync(configPath, "utf8");
      const wrong = JSON.parse(original) as { hosts: { pc_id: string }[] };
      wrong.hosts[0]!.pc_id = "some-other-character";
      writeFileSync(configPath, JSON.stringify(wrong));
      expect((await r.chat.call("observe_surroundings")).text).toBe(REFUSAL);
      writeFileSync(configPath, original);

      rmSync(secret);
      const reply = await r.chat.call("observe_surroundings");
      expect(reply.isError).toBe(true);
      expect(reply.text).toBe(REFUSAL);
      expect(existsSync(secret)).toBe(false);
      expect(r.gm!.answered).toEqual([]);
      expect(await owners(r.s)).toEqual(before);
    } finally {
      await r.stop();
    }
  });

  it("refuses if the released character has no operative binding", async () => {
    const r = await started({ upTo: "KEPT", mutateSetting: redScene(), policy: policyOf() });
    try {
      const before = await owners(r.s);
      expect(before.binding).toBeUndefined();
      expect((await r.chat.call("observe_surroundings")).text).toBe(REFUSAL);
      expect(await owners(r.s)).toEqual(before);
    } finally {
      await r.stop();
    }
  });

  it.each([false, true])("refuses a missing or foreign package (present: %s)", async (present) => {
    const r = await serviceOver(setup, {
      scene: {},
      configure: (s) => ({ ...s, config: { ...s.config, campaignDir: join(s.root, "other") } }),
    });
    try {
      const before = await owners(r.s);
      const path = r.s.config.campaignDir;
      if (present) {
        const other = await CanonicalCampaign.create(path, {
          campaignId: "campaign-other",
          buildId: "set-1b-test",
        });
        if (!other.ok) throw new Error(other.error.message);
        await other.value.close();
      }
      expect((await r.chat.call("observe_surroundings")).text).toBe(REFUSAL);
      expect(existsSync(path)).toBe(present);
      expect(r.gm!.answered).toEqual([]);
      expect(await owners(r.s)).toEqual(before);
    } finally {
      await r.stop();
    }
  });

  it.each(["clock", "custody"] as const)("refuses if the owner has no %s", async (missing) => {
    const s = await originalSetup({
      [missing]: false,
      ...(missing === "custody" ? { clock: false } : {}),
    });
    const r = await serviceOver(s, { scene: {} });
    try {
      const before = await owners(r.s);
      expect(before[missing]).toBeUndefined();
      const reply = await r.chat.call("observe_surroundings");
      expect(reply.isError).toBe(true);
      expect(reply.text).toBe(REFUSAL);
      expect(r.gm!.answered).toEqual([]);
      expect(await owners(r.s)).toEqual(before);
    } finally {
      await r.stop();
    }
  });

  it.each(["blind", "blocked", "no position", "unbound scene host", "climb"] as const)(
    "does not earn perception when the request or scene is %s",
    async (kind) => {
      const ownSetup =
        kind === "blind"
          ? { words: { embodiment: BLIND, presence: PC_WORDS.presence } }
          : kind === "blocked"
            ? { setting: screenScene() }
            : kind === "no position"
              ? { words: { ...PC_WORDS, presence: PC_WORDS.presenceBare } }
              : kind === "unbound scene host"
                ? { sceneHost: false }
                : {};
      const s = kind === "climb" ? setup : await originalSetup(ownSetup);
      const r = await serviceOver(s, {
        scene:
          kind === "unbound scene host" || kind === "no position"
            ? null
            : kind === "blind"
              ? { vetoes: /permanently blind/ }
              : {},
      });
      const unresolved =
        kind === "no position"
          ? startScene(r.s.operatorDir, (doc) => {
              if (doc.operation !== REFEREE_OP_SCENE) return null;
              const decision = SceneHostDecisionSchema.parse(sceneAnswer(doc));
              return {
                ...decision,
                viewing: {
                  ...decision.viewing!,
                  state: "NOT_ESTABLISHED",
                  premises: [],
                  statement: null,
                  grounds: "The game master has left the viewing position unsettled.",
                },
              };
            })
          : null;
      try {
        const args =
          kind === "climb" ? { attention: "climb onto the bench and look over the wall" } : {};
        const reply = await stage(r.chat, "observe_surroundings", args, () => null);
        expect(reply.finished.data?.exit_code, reply.finished.text).toBe(3);
        expect(reply.finished.elicited).toEqual([]);
        expect(reply.finished.data?.engine_report.join(" ")).toContain(
          kind === "climb" ? "OBSERVATION_NEEDS_CHOICE" : "OBSERVATION_NOT_ESTABLISHED",
        );
        expect((await r.chat.call("read_current_observation_glance")).isError).toBe(true);
        const after = await owners(r.s);
        expect(after.event).toBeUndefined();
        expect(after.packet).toBeUndefined();
        expect(after.transaction).toBeUndefined();
        if (unresolved) {
          expect(unresolved.answered).toHaveLength(1);
          expect(after.facts.some((fact) => fact.key.includes("/current-viewing/"))).toBe(false);
        }
        expect(after.clock?.value).toMatchObject({ canonical_time: AT });
        expect(after.violations).toEqual([]);
      } finally {
        await unresolved?.stop();
        await r.stop();
      }
    },
  );
});
