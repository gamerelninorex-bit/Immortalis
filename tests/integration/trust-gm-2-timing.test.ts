import { dirname, join } from "node:path";
import {
  PcDelegatedClarificationSchema,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  refereeDecisionKey,
  setupAcquisitionKey,
  setupEarnedPlaceKey,
  setupPlaceCorrespondenceKey,
  type CommitGroup,
} from "@immortalis/contracts";
import { nodeFs } from "@immortalis/engine";
import { expect, it } from "vitest";
import { bind } from "../support/chat-character.ts";
import { chatConfig, type Chat } from "../support/chat-client.ts";
import {
  ACTUATOR,
  DECLARATION,
  DELEGATE_HOST,
  DELEGATE_OPS,
  MOMENT,
  SETUP_HOST,
  delegateSelection,
  embodiment,
  openOrdinary,
  preparation,
  resumed,
  routePolicy,
  stage,
  status,
  template,
  type Slot,
} from "../support/chat-route.ts";
import {
  coldOpen,
  openSetup,
  strictSetupAtCustody,
  unrelatedCommit,
} from "../support/e-o1b-contexts.ts";
import {
  bindPlaceHost,
  hostAnswers,
  pendingQuestions,
  questionDocument,
  recognized,
  withheld,
} from "../support/e-o2-contexts.ts";
import type { Policy } from "../support/original-pc.ts";
import { must } from "../support/temporal.ts";

const amountAndTime = "Picking up 3 sticks takes 6 seconds";
const wordsAndTime = "Picking up 3 sticks takes six seconds";
const privateGround = "GM-private reason for the selected duration";
const ownTiming = "It takes me 12 seconds to lift and carry one lump";
const wait = { character: { refereePolls: 70, refereePollMs: 20 } };
const allHosts = ["setup", "collection", "delegate"] as const;

it.each([amountAndTime, wordsAndTime])(
  "A19 uses the GM's selected time once for %s and keeps the explanation private",
  async (statement) => {
    const slot = await template("MOMENT", { cycle: false, which: allHosts });
    const asked = new Set<string>();
    const ordinary = routePolicy();
    const policy: Policy = (doc) => {
      if (doc.operation === "PC_COLLECTION_DELEGATE") {
        asked.add(doc.task_id);
        return delegateSelection(doc.context, {
          over: {
            baseline_ground: null,
            selection: { value: 6, statement, statement_ground: privateGround },
          },
        });
      }
      if (doc.operation === "PC_COLLECTION_CYCLE" && doc.context.authored_cycle_quote !== undefined)
        return {
          task_digest: doc.context.digest,
          reading: "ONE_SAME_FORM_UNIT_ONE_SERIAL_CYCLE",
          actuator_ground: ACTUATOR,
          cycle_ground: statement,
          grounds: [ACTUATOR],
        };
      return ordinary(doc);
    };
    const phone = await resumed(slot, { deps: wait, policy, which: ["delegate", "collection"] });
    try {
      const delegation = await stage(phone.chat, "delegate_handling_duration", {});
      expect(delegation.finished.data?.result?.status).toBe("DELEGATION_ACCEPTED");
      expect(asked.size).toBe(1);
      const { route } = await status(phone.chat);
      expect(route.next.delegated_choice).toMatchObject({ statement, duration: { value: 6 } });
      expect(JSON.stringify({ delegation, route })).not.toContain(privateGround);
      const wrong = await phone.chat.call("propose_collection_preparation", {
        ...preparation(statement),
        cycle_value: 3,
      });
      expect(wrong.text).toContain("use the duration the Game Master selected");
      const prepared = await stage(phone.chat, "propose_collection_preparation", {
        ...preparation(statement),
        cycle_value: 6,
      });
      expect(prepared.finished.data?.result?.status, prepared.finished.data?.result?.details).toBe(
        "COLLECTION_COMMITTED",
      );
      expect(
        (await stage(phone.chat, "declare_closed_setting", DECLARATION)).finished.data?.exit_code,
      ).toBe(0);
      expect(
        (await stage(phone.chat, "finish_collection_setup", {})).finished.data?.exit_code,
      ).toBe(0);
      expect((await stage(phone.chat, "collect", { amount: 1 })).finished.data?.exit_code).toBe(0);
      expect((await stage(phone.chat, "continue_collection", {})).finished.data?.exit_code).toBe(0);
      const completed = await stage(phone.chat, "finish_collection", {});
      await stage(phone.chat, "finish_collection", {});
      const play = await phone.chat.call("play_status");
      expect(play.data.play.latest.phase).toBe("COMPLETED");
      expect(play.data.play.time.value).toBe(MOMENT.value + 6);
      expect(JSON.stringify({ completed, play })).not.toContain(privateGround);
    } finally {
      await phone.stop();
    }
    const saved = await openOrdinary(slot.campaignDir);
    try {
      const [record] = saved.store
        .listFacts()
        .filter((fact) => fact.key.includes("/delegated-clarification/"));
      expect(PcDelegatedClarificationSchema.parse(record?.value).sealed).toMatchObject({
        claims: [{ statement, provenance: "PLAYER-DELEGATED" }],
        reading: { baseline_ground: null, statement_ground: privateGround },
        duration: { value: 6, unit: MOMENT.unit },
      });
      expect(
        TemporalStateSchema.parse(saved.store.getFact(TEMPORAL_STATE_KEY)?.value).canonical_time
          .value,
      ).toBe(MOMENT.value + 6);
      expect(saved.verify()).toEqual([]);
    } finally {
      await saved.close();
    }
  },
  120_000,
);

it.each([
  [3, "below the shortest bound of 4"],
  [9, "exceeds the longest bound of 8"],
])(
  "A19 tells the GM which bound rejects %i in the next task",
  async (value, bound) => {
    const slot = await template("MOMENT", { cycle: false, which: allHosts });
    const feedback = new Set<unknown>();
    const phone = await resumed(slot, {
      deps: wait,
      which: ["delegate"],
      policy: (doc) => {
        if (doc.operation !== "PC_COLLECTION_DELEGATE") return null;
        feedback.add(doc.previous_reading_feedback);
        return delegateSelection(doc.context, {
          over: { selection: { value, statement: wordsAndTime } },
        });
      },
    });
    try {
      const denied = await stage(phone.chat, "delegate_handling_duration", {
        shortest: 4,
        longest: 8,
      });
      expect(denied.finished.data?.result?.status).toBe("REFEREE_ANSWER_REFUSED");
      expect([...feedback]).toEqual([undefined, expect.stringContaining(bound)]);
      expect((await status(phone.chat)).route.next.delegated_choice).toBeUndefined();
    } finally {
      await phone.stop();
    }
  },
  120_000,
);

async function atPlacement() {
  const setup = await strictSetupAtCustody({ embodiment: embodiment(false), destination: true });
  const { campaignDir, operatorDir } = setup.dirs;
  const config = await chatConfig({
    campaignDir,
    operatorDir,
    campaignId: setup.campaignId,
    setupDir: join(operatorDir, "phone-setup"),
    scenarioFile: join(operatorDir, "scenario.json"),
    refereeHostIds: [SETUP_HOST, DELEGATE_HOST],
  });
  const slot = {
    config,
    campaignDir,
    operatorDir,
    root: dirname(campaignDir),
    base: `http://127.0.0.1:${config.port}`,
  };
  await bind(slot, undefined, SETUP_HOST);
  await bind(slot, DELEGATE_OPS, DELEGATE_HOST);
  return { setup, slot };
}

async function withChat(slot: Slot, exchange: (chat: Chat) => Promise<void>) {
  const ordinary = routePolicy();
  const phone = await resumed(slot, {
    deps: wait,
    which: ["setup", "delegate"],
    policy: (doc) => (doc.operation === "SETUP_PLACE_RECOGNITION" ? null : ordinary(doc)),
  });
  try {
    await exchange(phone.chat);
  } finally {
    await phone.stop();
  }
}

async function beforeStart(chat: Chat) {
  const early = await chat.call("propose_collection_preparation", preparation(ownTiming));
  expect(early.text).toBe("The start of this game isn't finished yet.");
}

const stated = ["state_handling_duration", { words: ownTiming }, "CLARIFICATION_ACCEPTED"] as const;
const delegated = ["delegate_handling_duration", {}, "DELEGATION_ACCEPTED"] as const;
type Timing = typeof stated | typeof delegated;

async function recordTiming(chat: Chat, timing: Timing) {
  const [tool, args, accepted] = timing;
  await beforeStart(chat);
  const done = await stage(chat, tool, args);
  expect(done.finished.data?.result?.status).toBe(accepted);
  expect(done.finished.elicited).toEqual([]);
  await beforeStart(chat);
}

it.each([
  ["after placement", stated, false],
  ["after placement", delegated, false],
  ["after acquisition", stated, false],
  ["with the recognition question pending", delegated, false],
  ["with the recognition question pending", stated, true],
  ["after the recognition ruling", delegated, false],
] as const)(
  "#273 keeps the opening cut %s through chat (%j, withheld: %s)",
  async (point, timing, withhold) => {
    const { setup, slot } = await atPlacement();
    const opening = () => setup.enrol().completeOpening(setup.request, setup.resolveReview);
    const pending = async () => {
      expect(await opening()).toMatchObject({ status: "RECOGNITION_INCOMPLETE" });
      const tasks = await pendingQuestions(setup);
      expect(tasks).toHaveLength(1);
      expect(tasks[0]?.operation).toBe("SETUP_PLACE_RECOGNITION");
      return tasks[0]!.task_id;
    };

    let question: string | undefined;
    if (point === "after acquisition") {
      expect(await opening()).toMatchObject({ status: "RECOGNITION_INCOMPLETE" });
    } else if (point !== "after placement") {
      await bindPlaceHost(setup);
      question = await pending();
    }
    if (point === "after the recognition ruling") {
      await must(hostAnswers(setup, question!, recognized()));
      let attempts = 0;
      const campaignFs = {
        ...nodeFs,
        appendDurable: async (...args: Parameters<typeof nodeFs.appendDurable>) => {
          if (++attempts === 2) throw new Error("fixture interruption before outcome");
          await nodeFs.appendDurable(...args);
        },
      };
      expect(await setup.enrol({ campaignFs }).completeOpening(setup.request)).toMatchObject({
        status: "PARKED_UNKNOWN",
      });
    }

    await withChat(slot, (chat) => recordTiming(chat, timing));
    const journal = setup.journal();
    const reopened = await must(coldOpen(setup));
    expect(reopened.verify()).toEqual([]);
    await reopened.close();
    await withChat(slot, async (chat) => {
      const again = await chat.call(timing[0], timing[1]);
      expect(again.elicited).toEqual([]);
      await beforeStart(chat);
    });
    expect(setup.journal()).toBe(journal);

    if (point === "after placement" || point === "after acquisition") await bindPlaceHost(setup);
    if (point !== "after the recognition ruling") {
      const unchanged = await pending();
      if (question !== undefined) expect(unchanged).toBe(question);
      question = unchanged;
      const { context } = await questionDocument(setup, question);
      await must(
        hostAnswers(
          setup,
          question,
          withhold ? withheld("REFERENT_AMBIGUOUS", [context.statement.ref]) : recognized(),
        ),
      );
    }
    const result = await opening();
    expect(result).toMatchObject({
      status: "LOCUS_ESTABLISHED",
      recognition: { outcome: withhold ? "WITHHELD" : "RECOGNIZED" },
    });
    const completed = setup.journal();
    expect(await opening()).toEqual(result);
    expect(setup.journal()).toBe(completed);
    const keys = completed
      .trimEnd()
      .split("\n")
      .flatMap((line) =>
        (JSON.parse(line) as { group: CommitGroup }).group.writes.map(({ key }) => key),
      );
    const chain = [
      setup.custodyKey,
      setupAcquisitionKey(setup.pcId),
      setupPlaceCorrespondenceKey(setup.worldId, setup.pcId),
      refereeDecisionKey(question!),
      setupEarnedPlaceKey(setup.pcId),
    ];
    expect(keys.filter((key) => chain.includes(key))).toEqual(chain);
    expect(keys.filter((key) => key.includes("-clarification/"))).toHaveLength(1);
    await withChat(slot, async (chat) => {
      const read = await status(chat);
      expect(JSON.stringify(read)).not.toContain(question);
    });
  },
  120_000,
);

it("#273 still loses the second place when the world changes between chat timing and recognition", async () => {
  const { setup, slot } = await atPlacement();
  await withChat(slot, (chat) => recordTiming(chat, delegated));
  const world = await openSetup(setup);
  try {
    await unrelatedCommit(world);
  } finally {
    await world.close();
  }
  await bindPlaceHost(setup);
  expect(await setup.enrol().completeOpening(setup.request, setup.resolveReview)).toEqual({
    status: "LOCUS_ESTABLISHED",
    recognition: { chance: "LOST" },
  });
  expect(await pendingQuestions(setup)).toEqual([]);
  await withChat(slot, async (chat) => {
    const read = await status(chat);
    const selected = read.route.next.delegated_choice;
    expect(selected).toBeDefined();
    const next = await chat.call("propose_collection_preparation", {
      ...preparation(selected.statement),
      cycle_value: selected.duration.value,
    });
    expect(next.text).not.toBe("The start of this game isn't finished yet.");
  });
}, 120_000);
