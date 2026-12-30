import {
  PcCollectionReachDecisionSchema,
  ProductionReserveSchema,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  WorldSourceConditionSchema,
} from "@immortalis/contracts";
import { beforeAll, describe, expect, it } from "vitest";
import { Chat, REFEREE } from "../support/chat-client.ts";
import { cloneSlot, openOrdinary, run, template, type Slot } from "../support/chat-route.ts";

const request = { amount: 2, until: "complete" };
const host_id = "gm-collection";
type Answer = {
  words?: string;
  duration?: number;
  yield?: number;
  failed?: boolean;
  participant_share?: number;
  note?: string;
};
type Trial = {
  name: string;
  replies: Answer[];
  spent: number;
  time?: number;
  gained: number;
  failed?: boolean;
  share?: number;
  questions?: RegExp[];
};

const trials: Trial[] = [
  {
    name: "success in the reported words",
    replies: [{ words: "You gather one stone in six seconds." }],
    spent: 6,
    gained: 1,
  },
  {
    name: "success in figures alone",
    replies: [{ duration: 6, yield: 1 }],
    spent: 6,
    gained: 1,
  },
  {
    name: "success in both, above the request",
    replies: [
      {
        words: "Three stones come loose in six seconds.",
        duration: 6,
        yield: 3,
        note: "Private referee note.",
      },
    ],
    spent: 6,
    gained: 3,
  },
  {
    name: "failure in words with no time supplied after the one question",
    replies: [{ words: "It fails." }, {}],
    spent: 0,
    gained: 0,
    failed: true,
    questions: [/whole units of time/],
  },
  {
    name: "failure in figures",
    replies: [{ failed: true, duration: 9, yield: 0 }],
    spent: 9,
    gained: 0,
    failed: true,
  },
  {
    name: "explicit zero failure in the reported reply",
    replies: [{ words: "It fails immediately.", duration: 0, failed: true, yield: 0 }],
    spent: 0,
    time: 0,
    gained: 0,
    failed: true,
  },
  {
    name: "as usual in words",
    replies: [{ words: "The crowd watches. AS USUAL." }],
    spent: 24,
    gained: 2,
  },
  {
    name: "usual success from an explicit success mark",
    replies: [{ failed: false }],
    spent: 24,
    gained: 2,
  },
  {
    name: "as usual with an explicit zero yield and share",
    replies: [{ words: "As usual.", yield: 0, participant_share: 0 }],
    spent: 24,
    gained: 0,
    share: 0,
  },
  {
    name: "time first and yield later",
    replies: [{ duration: 6 }, { yield: 1 }],
    spent: 6,
    gained: 1,
    questions: [/Please say how much comes loose/],
  },
  {
    name: "yield first and time later",
    replies: [{ yield: 1 }, { duration: 6 }],
    spent: 6,
    gained: 1,
    questions: [/Please say how long it takes/],
  },
  {
    name: "explicit yield survives confirming success",
    replies: [
      { words: "Only one stone comes loose." },
      { words: "The neighbour is still here." },
      { words: "Yes." },
    ],
    spent: 24,
    gained: 1,
    questions: [/Please say how long it takes/, /Did it work\? Yes or no\./],
  },
  {
    name: "the reported contradiction between words and figures",
    replies: [{ words: "It fails.", failed: false, duration: 6, yield: 1 }, { failed: false }],
    spent: 6,
    gained: 1,
    questions: [/fails and 1 stone.*Did it work/],
  },
  {
    name: "the reported contradiction corrected by a single flag",
    replies: [
      { words: "It fails, but you get one stone.", failed: true, duration: 6, yield: 1 },
      { failed: false },
    ],
    spent: 6,
    gained: 1,
    questions: [/fails and 1 stone.*Did it work/],
  },
  {
    name: "contradiction remains open after an unclear reply",
    replies: [
      { words: "It fails.", failed: false, duration: 6, yield: 1 },
      { words: "Yes and no." },
      { words: "No." },
    ],
    spent: 6,
    gained: 0,
    failed: true,
    questions: [/fails and 1 stone.*Did it work/, /fails and 1 stone.*Did it work/],
  },
  {
    name: "zero-second success clarification preserves the yield",
    replies: [
      { words: "One stone comes loose immediately.", failed: false, duration: 0, yield: 1 },
      { duration: 1 },
    ],
    spent: 1,
    gained: 1,
    questions: [/cannot yet finish at the same instant.*One second is the shortest/],
  },
  {
    name: "one-second success needs no clarification",
    replies: [
      { words: "One stone comes loose in one second.", failed: false, duration: 1, yield: 1 },
    ],
    spent: 1,
    gained: 1,
  },
  {
    name: "a helper can take the entire yield",
    replies: [{ words: "The helper takes it all.", duration: 6, yield: 3, participant_share: 3 }],
    spent: 6,
    gained: 0,
    share: 3,
  },
  {
    name: "the available supply is the only yield ceiling",
    replies: [{ words: "All twelve stones come loose in six seconds." }],
    spent: 6,
    gained: 12,
  },
];

let ready: Slot;
beforeAll(async () => {
  ready = await template("READY");
}, 120_000);

async function referee(slot: Slot) {
  const chat = new Chat(slot.base);
  expect((await chat.link("referee", { referee: REFEREE })).ok).toBe(true);
  await chat.init({});
  return chat;
}

async function eventual<T>(probe: () => Promise<T | undefined>): Promise<T> {
  for (let attempt = 0; attempt < 240; attempt++) {
    const value = await probe();
    if (value !== undefined) return value;
    await new Promise((resolve) => setTimeout(resolve, 45));
  }
  throw new Error("The expected chat question or outcome did not arrive");
}

async function facts(slot: Slot) {
  const campaign = await openOrdinary(slot.campaignDir);
  try {
    const facts = campaign.store.listFacts();
    const clock = TemporalStateSchema.parse(campaign.store.getFact(TEMPORAL_STATE_KEY)?.value);
    const source = facts.find((fact) => WorldSourceConditionSchema.safeParse(fact.value).success);
    const reserve = facts.find((fact) => ProductionReserveSchema.safeParse(fact.value).success);
    const saved = facts.find(
      (fact) => PcCollectionReachDecisionSchema.safeParse(fact.value).success,
    );
    const ruling = saved && PcCollectionReachDecisionSchema.parse(saved.value).answer.ruling;
    expect(campaign.verify()).toEqual([]);
    return {
      clock: clock.canonical_time.value,
      supply: WorldSourceConditionSchema.parse(source?.value).recoverable.amount,
      reserve: ProductionReserveSchema.parse(reserve?.value).quantity.amount,
      ruling,
    };
  } finally {
    await campaign.close();
  }
}

describe.each(["live", "reopened and duplicate"] as const)("gathering reading %s", (mode) => {
  it.each(trials)(
    "$name",
    async (trial) => {
      const slot = await cloneSlot(ready);
      const before = await facts(slot);
      let phone = await run(slot, { pollMs: 45 });
      let gm = await referee(slot);
      const seen = new Set<string>();
      const words = trial.replies.flatMap((answer) => (answer.words ? [answer.words] : []));
      try {
        expect((await phone.chat.call("gather", request)).isError).toBe(false);
        for (const [index, answer] of trial.replies.entries()) {
          const taskId = await eventual(async () => {
            const list = await gm.call("referee_list_tasks", { host_id });
            const tasks = (list.data?.tasks ?? []) as { operation: string; task_id: string }[];
            return tasks.find(
              (task) => task.operation === "PC_COLLECTION_REACH" && !seen.has(task.task_id),
            )?.task_id;
          });
          seen.add(taskId);
          const task = { host_id, task_id: taskId };
          const feedback = (await gm.call("referee_get_task", task)).data
            ?.previous_reading_feedback;
          if (index > 0) expect(feedback).toMatch(trial.questions![index - 1]!);
          if (trial.name.startsWith("contradiction remains open") && index === 2) {
            const pending = await eventual(async () => {
              const status = (await phone.chat.call("play_status")).data;
              return status?.goal?.returned === "GATHERING_RULING_PENDING" ? status : undefined;
            });
            expect(pending.next).toBe("The game master is still settling the gathering.");
            expect(await facts(slot)).toEqual(before);
          }
          if (mode !== "live") {
            await phone.app.close();
            phone = await run(slot, { pollMs: 45 });
            gm = await referee(slot);
            const held = await gm.call("referee_get_task", task);
            expect(held.isError).toBe(false);
            expect(held.data?.previous_reading_feedback).toBe(feedback);
          }
          const sent = await gm.call("referee_submit_decision", { ...task, answer });
          expect(sent.isError, sent.text).toBe(false);
          if (mode !== "live") {
            const duplicate = await gm.call("referee_submit_decision", { ...task, answer });
            expect(duplicate.isError).toBe(true);
            expect(duplicate.text).toContain("this task already has an answer");
          }
          if (
            mode !== "live" ||
            (trial.name.startsWith("contradiction remains open") && index === 2)
          )
            expect((await phone.chat.call("gather", request)).isError).toBe(false);
        }
        const result = await eventual(async () => {
          const status = (await phone.chat.call("play_status")).data;
          return status?.goal?.outcome === "DONE" ? status : undefined;
        });
        const duration = trial.time ?? (trial.spent || undefined);
        expect(result.play.time.value).toBe(before.clock + trial.spent);
        expect(result.play.latest).toMatchObject({
          phase: trial.failed ? "FAILED" : "COMPLETED",
          quantity: { amount: trial.gained },
          requested_quantity: { amount: request.amount },
          duration: duration === undefined ? null : { value: duration },
        });
        for (const text of [...words, "Private referee note."])
          expect(JSON.stringify(result)).not.toContain(text);
        const pending = await gm.call("referee_list_tasks", { host_id });
        expect(pending.data?.tasks).toEqual([]);
        const fresh = await facts(slot);
        expect(fresh.clock).toBe(before.clock + trial.spent);
        expect(fresh.reserve).toBe(before.reserve + trial.gained);
        expect(fresh.supply).toBe(before.supply - trial.gained - (trial.share ?? 0));
        expect(fresh.ruling).toMatchObject({ failed: trial.failed ?? false });
        expect(fresh.ruling?.words).toBe(words.length ? words.join("\n") : undefined);
        expect(fresh.ruling?.duration).toBe(duration);
        expect(fresh.ruling?.yield ?? 0).toBe(trial.gained + (trial.share ?? 0));
        expect(fresh.ruling?.participant_share).toBe(trial.share);
      } finally {
        await phone.app.close();
      }
    },
    120_000,
  );
});
