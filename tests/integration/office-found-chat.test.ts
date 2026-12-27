/* eslint-disable @typescript-eslint/no-explicit-any -- tests read raw facts and scripted tool answers */
// OFFICE-2a acceptance case 2, with the order's addition 4: in a campaign made by the chat tools, an office founded at the console
// leaves gathering, looking and a chat wait working, and nothing of it reaches the chat. MECHANISM ONLY: the hosts are scripted.
import { setTimeout as sleep } from "node:timers/promises";
import { describe, expect, it } from "vitest";
import {
  ACTUATOR,
  CYCLE,
  DECLARATION,
  MOMENT,
  TRAVERSAL,
  preparation,
  resumed,
  routePolicy,
  stage,
  started,
} from "../support/chat-route.ts";
import { watch } from "../support/chat-character.ts";
import { PC_WORDS, SCENE, redScene } from "../support/observation.ts";
import { openOrdinary } from "../support/locality.ts";
import { appoint, changed, status } from "../support/office-change.ts";
import { found, officeList } from "../support/office-found.ts";
import { bindScene, perceptionPolicy, scenePolicy, startScene } from "../support/scene.ts";

const HOLDER = "holder-ref-private-warden";
const STATEMENT = "a-private-founding-statement";

describe("case 2: the same start in a campaign made by the chat tools", () => {
  it("founds and fills an office, then gathers, looks and waits from chat as before", async () => {
    const r = await started({
      mutateSetting: redScene(),
      policy: perceptionPolicy(routePolicy()),
      characterWords: {
        embodiment: `${PC_WORDS.embodiment}; ${ACTUATOR}; ${CYCLE}; ${TRAVERSAL}`,
        presence: PC_WORDS.presence,
      },
    });
    await bindScene(r.s.operatorDir);
    const gm = startScene(r.s.operatorDir, scenePolicy());
    try {
      for (const [tool, args] of [
        ["establish_character_location", {}],
        ["state_starting_moment", MOMENT],
        ["propose_collection_preparation", preparation(CYCLE)],
        [
          "declare_closed_setting",
          {
            ...DECLARATION,
            domain_designation: "The stone alcove",
            domain_topology: SCENE.geometry,
          },
        ],
        ["finish_collection_setup", {}],
      ] as const) {
        const done = await stage(r.chat, tool, args);
        expect(done.finished.isError, `${tool}: ${JSON.stringify(done.finished.data)}`).toBe(false);
      }
      const dirs = { campaignDir: r.s.campaignDir, operatorDir: r.s.operatorDir } as any;
      await changed(dirs, found({ holder_ref: undefined, vacant: true, statement: STATEMENT }));
      await changed(dirs, appoint(HOLDER, { statement: STATEMENT, relies_on: [] }));
      const seen = watch(r.chat);

      expect((await r.chat.call("gather", { amount: 1, until: "complete" })).isError).not.toBe(
        true,
      );
      let goal: any;
      for (let i = 0; i < 240 && goal?.outcome !== "DONE"; i++) {
        goal = (await r.chat.call("play_status")).data?.goal;
        await sleep(100);
      }
      expect(goal).toMatchObject({ amount: 1, outcome: "DONE" });

      const look = await stage(r.chat, "observe_surroundings", { attention: "at what I gathered" });
      expect(look.finished.data?.exit_code, JSON.stringify(look.finished.data)).toBe(0);
      expect((await r.chat.call("read_current_observation_glance")).isError).not.toBe(true);

      for (const text of seen)
        for (const secret of [HOLDER, STATEMENT]) expect(text).not.toContain(secret);
      expect(JSON.stringify(await status(dirs))).toContain(HOLDER);
      expect(await officeList(dirs)).toContain(HOLDER);
    } finally {
      await gm.stop();
      await r.stop();
    }
    const c = await openOrdinary(r.s.campaignDir);
    const clock = (c.store.getFact("temporal/state")!.value as any).canonical_time.value as number;
    expect(c.verify()).toEqual([]);
    await c.close();

    // the order's addition 4: a chat wait after a founding still works
    const s = { ...r.s, config: { ...r.s.config, chatWait: true } };
    const again = await resumed(s);
    try {
      const waited = await stage(again.chat, "wait", { amount: 3, unit: "second", clock });
      expect(waited.finished.data?.exit_code, JSON.stringify(waited.finished.data)).toBe(0);
      expect(JSON.stringify(waited.finished.data)).toContain("WAIT_COMPLETED");
    } finally {
      await again.stop();
    }
    const after = await openOrdinary(r.s.campaignDir);
    expect((after.store.getFact("temporal/state")!.value as any).canonical_time.value).toBe(
      clock + 3,
    );
    expect(after.verify()).toEqual([]);
    await after.close();
  }, 600_000);
});
