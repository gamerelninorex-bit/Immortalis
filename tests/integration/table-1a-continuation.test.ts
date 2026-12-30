// T1 mechanism evidence: scripted chat and referee hosts, real operator commands and canonical owners.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, expect, it, vi } from "vitest";
import { CanonicalCampaign, PcCollectionAdapter, PopulationAdapter } from "@immortalis/engine";
import { popPublication } from "@immortalis/testkit";
import { readCharacter } from "../../apps/phone/src/character-evidence.ts";
import { readGoal } from "../../apps/phone/src/goal-record.ts";
import { readPlay } from "../../apps/phone/src/play-evidence.ts";
import { keepFileName } from "../../packages/operator/src/original-pc-keep.ts";
import {
  MOMENT,
  TAU,
  cloneSlot,
  hosts,
  openOrdinary,
  resumed,
  stage,
  type Slot,
} from "../support/chat-route.ts";
import { LOCUS, WORLD, establishViaChat, run, slot } from "../support/chat-setting.ts";
import {
  LOOK,
  buildReady,
  canonOf,
  finished,
  policyOf,
  serviceOver,
  treeOf,
  until,
} from "../support/play-context.ts";

const AMOUNT = 3;
const OTHER_CAMPAIGN = "campaign-table-1a-other";
const REFUSED_PLAY = { kind: "UNAVAILABLE", detail: expect.any(String) };
let admitted: Slot;

beforeAll(async () => {
  const { ready } = await buildReady();
  expect(await readPlay(ready.config)).toMatchObject({
    kind: "OPEN",
    attempts: 0,
    latest: { phase: "NO_ATTEMPT" },
  });
  const r = await serviceOver(ready);
  try {
    const started = await r.chat.call("gather", { amount: AMOUNT, until: "start" });
    expect(started.isError, started.text).toBe(false);
    expect(started.elicited).toEqual([]);
    const status = await until(r.chat, finished);
    expect(status.goal).toMatchObject({ outcome: "DONE", until: "start" });
    expect(status.play.latest.phase).toBe("IN_FLIGHT");
  } finally {
    await r.stop();
  }
  admitted = r.s;
  expect(await canonOf(admitted.campaignDir)).toMatchObject({
    commitments: 1,
    source: 12,
    reserve: 0,
    time: MOMENT.value,
    verify: [],
  });
}, 300_000);

it("a real foreign package cannot supply play or become the configured campaign's goal", async () => {
  // A has its own real setup and pin. Configure that operator state with B's separately verified
  // package and an engineering scenario so the goal can reach its usual owner-read gate.
  const a = await slot({ campaignId: OTHER_CAMPAIGN });
  const referees = await hosts(a, policyOf(), ["setup"]);
  const setup = await run(a);
  try {
    const established = await establishViaChat(setup.chat);
    expect(established.finished.data.result.status).toBe("LOCALITY_READY");
    const play = { kind: "OPEN", time: null, attempts: 0, latest: { phase: "NO_ATTEMPT" } };
    expect(await readPlay(a.config)).toEqual(play);
    expect((await setup.chat.call("play_status")).data).toMatchObject({
      play,
      briefing: {
        status: "NOT_QUALIFIED",
        authored_starting_context: { character: { state: "NOT_BOUND" } },
      },
    });
  } finally {
    await setup.app.close();
    await Promise.all(referees.map((host) => host.stop()));
  }
  const b = await cloneSlot(admitted);
  const config = {
    ...a.config,
    campaignDir: b.campaignDir,
    scenarioFile: b.config.scenarioFile,
  };
  const before = treeOf(b.campaignDir);
  expect(await readCharacter(config)).toMatchObject({ kind: "BLOCKED", code: "CAMPAIGN_MISMATCH" });
  expect.soft(await readPlay(config)).toEqual(REFUSED_PLAY);

  const r = await run({ ...a, config });
  try {
    const context = (await r.chat.call("get_play_context")).data.briefing;
    const status = (await r.chat.call("play_status")).data;
    expect(context.status).toBe("BLOCKED");
    expect(context.authored_starting_context.setting).toEqual({ state: "BLOCKED" });
    expect(context.character_awareness.current_observation.ok).toBe(false);
    expect(status.briefing).toEqual(context);
    expect(status.play).toEqual(REFUSED_PLAY);

    const gathered = await r.chat.call("gather", { amount: AMOUNT, until: "start" });
    expect(gathered.isError, gathered.text).toBe(false);
    const record = await vi.waitFor(() => {
      const record = readGoal(config);
      expect(record.kind).toBe("RECORD");
      if (record.kind !== "RECORD") throw new Error("the goal was not retained");
      expect(record.goal.outcome).not.toBe("IN_PROGRESS");
      return record.goal;
    });
    expect.soft(record).toMatchObject({ outcome: "RETURNED", returned: "STATE_NOT_RECOGNISED" });
    expect.soft(record.act_id).toBeUndefined();
    const after = (await r.chat.call("play_status")).data;
    expect.soft(after.goal).toBeNull();
    expect.soft(after.briefing).toEqual(context);
    expect(treeOf(b.campaignDir)).toEqual(before);
  } finally {
    await r.app.close();
  }
}, 240_000);

it.each(["missing", "mismatched"])(
  "the %s KEEP blocks PC continuation but preserves its own authored setting and retained goal",
  async (problem) => {
    const r = await serviceOver(admitted, {
      configure(s) {
        const path = join(s.operatorDir, keepFileName(s.config.campaignId));
        if (problem === "missing") rmSync(path);
        else {
          const kept = JSON.parse(readFileSync(path, "utf8"));
          kept.pc_id = "pc-other-kept";
          writeFileSync(path, `${JSON.stringify(kept)}\n`);
        }
        return s;
      },
    });
    try {
      const before = treeOf(r.s.campaignDir);
      const retained = readGoal(r.s.config);
      expect(retained).toMatchObject({ kind: "RECORD", goal: { outcome: "DONE" } });
      expect(await readCharacter(r.s.config)).toMatchObject({ kind: "BLOCKED" });
      expect.soft(await readPlay(r.s.config)).toEqual(REFUSED_PLAY);
      const context = (await r.chat.call("get_play_context")).data.briefing;
      const status = (await r.chat.call("play_status")).data;
      expect(context.status).toBe("BLOCKED");
      expect(context.authored_starting_context.setting.state).toBe("ESTABLISHED");
      expect(context.authored_starting_context.character).toEqual({ state: "BLOCKED" });
      expect(context.character_awareness.current_observation.ok).toBe(false);
      expect(status.briefing).toEqual(context);
      expect.soft(status.play).toEqual(REFUSED_PLAY);
      expect.soft(context.out_of_character.play).toEqual(REFUSED_PLAY);
      expect.soft(status.goal).toBeNull();
      expect.soft(context.out_of_character.next).not.toMatch(/work is admitted|gather with until/);
      expect(readGoal(r.s.config)).toEqual(retained);
      expect(treeOf(r.s.campaignDir)).toEqual(before);
    } finally {
      await r.stop();
    }
  },
);

it("a verified PC can read the same in-flight work after reopening, then finish once and observe", async () => {
  const r = await serviceOver(admitted, { scene: {} });
  try {
    const before = treeOf(r.s.campaignDir);
    const play = await readPlay(r.s.config);
    expect(play).toMatchObject({
      kind: "OPEN",
      time: { unit: MOMENT.unit, value: MOMENT.value },
      attempts: 1,
      latest: {
        phase: "IN_FLIGHT",
        quantity: { amount: AMOUNT },
        completes_at: { unit: MOMENT.unit, value: MOMENT.value + AMOUNT * TAU },
      },
    });
    const active = (await r.chat.call("play_status")).data;
    expect(active.play).toEqual(play);
    expect(active.briefing.status).toBe("QUALIFIED");
    expect(active.next).toMatch(/work is admitted/);
    expect(treeOf(r.s.campaignDir)).toEqual(before);

    // A busy package is unavailable, while the same campaign's valid retained progress is visible.
    const writer = await CanonicalCampaign.open(r.s.campaignDir, { buildId: "table-1a-test-lock" });
    if (!writer.ok) throw new Error(JSON.stringify(writer.error));
    try {
      expect(await readPlay(r.s.config)).toMatchObject({ kind: "UNAVAILABLE" });
      const busy = (await r.chat.call("play_status")).data;
      expect(busy.briefing.status).toBe("UNAVAILABLE");
      expect(busy.goal).toEqual(active.goal);
    } finally {
      await writer.value.close();
    }
    expect((await r.chat.call("play_status")).data).toEqual(active);
    expect(treeOf(r.s.campaignDir)).toEqual(before);

    const request = await r.chat.call("gather", { amount: AMOUNT, until: "complete" });
    expect(request.isError, request.text).toBe(false);
    expect(request.elicited).toEqual([]);
    const done = await until(r.chat, (s) => finished(s) && s.goal.until === "complete");
    expect(done.goal.outcome).toBe("DONE");
    expect(done.play.latest).toEqual({
      phase: "COMPLETED",
      act_id: active.play.latest.act_id,
      quantity: active.play.latest.quantity,
      requested_quantity: active.play.latest.quantity,
      duration: { unit: MOMENT.unit, value: AMOUNT * TAU },
    });
    expect(await canonOf(r.s.campaignDir)).toMatchObject({
      commitments: 1,
      source: 12 - AMOUNT,
      reserve: AMOUNT,
      time: MOMENT.value + AMOUNT * TAU,
      verify: [],
    });
    const looked = await stage(r.chat, "observe_surroundings", { attention: LOOK });
    expect(looked.finished.isError, looked.finished.text).toBe(false);
    const after = treeOf(r.s.campaignDir);
    const context = (await r.chat.call("get_play_context")).data.briefing;
    const glance = await r.chat.call("read_current_observation_glance");
    expect(context.character_awareness.current_observation.ok).toBe(true);
    expect(JSON.stringify(context.character_awareness.current_observation)).toBe(glance.text);
    expect(treeOf(r.s.campaignDir)).toEqual(after);
  } finally {
    await r.stop();
  }
}, 240_000);

it("an owner-invalidated gathering remains held for the verified PC", async () => {
  const s = await cloneSlot(admitted);
  const campaign = await openOrdinary(s.campaignDir);
  try {
    // A real Population publication changes the occupancy premise of the closed gathering domain.
    const point = { unit: MOMENT.unit, value: MOMENT.value };
    const published = await new PopulationAdapter(campaign.store).establishLedger({
      ...popPublication(1),
      ledger: {
        ledger_id: "table-1a-arrivals",
        unit_class: "visitors",
        world_id: WORLD,
        locus_id: LOCUS,
        units: [{ unit_id: "visitor", residence: LOCUS, presence: LOCUS, burden_allocation: null }],
        point,
      },
    });
    expect(published.ok, JSON.stringify(published)).toBe(true);
    const pc = campaign.binding()!.value.active_pc.entity_id;
    expect(new PcCollectionAdapter(campaign.store).hold(pc).state).toBe("INVALIDATED");
  } finally {
    await campaign.close();
  }
  const r = await resumed(s, { policy: policyOf() });
  try {
    const before = treeOf(r.s.campaignDir);
    const play = await readPlay(r.s.config);
    expect(play).toMatchObject({
      kind: "OPEN",
      time: { unit: MOMENT.unit, value: MOMENT.value },
      attempts: 1,
      latest: { phase: "HELD", quantity: { amount: AMOUNT } },
    });
    const status = (await r.chat.call("play_status")).data;
    expect(status.play).toEqual(play);
    expect(status.briefing.status).toBe("QUALIFIED");
    expect(treeOf(r.s.campaignDir)).toEqual(before);
  } finally {
    await r.stop();
  }
}, 240_000);
