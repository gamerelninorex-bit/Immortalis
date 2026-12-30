import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  ActorPhysicalPresenceSchema,
  actorPhysicalPresenceKey,
  fail,
  PcCollectionReachDecisionSchema,
  ProductionPcCollectionWorkSchema,
  ProductionReserveSchema,
  TEMPORAL_STATE_KEY,
  WorldSourceConditionSchema,
} from "@immortalis/contracts";
import {
  adverseCompletionErasureViolation,
  CanonicalCampaign,
  changedPremiseKeys,
  completionOf,
  descriptor,
  msActorId,
  msCompletionDigest,
  pcCollectionPremiseViolation,
  pcCollectionReachViolation,
  PcCollectionAdapter,
  ProductionAdapter,
  type CampaignState,
} from "@immortalis/engine";
import { runCli } from "@immortalis/operator";
import { refereeDir } from "../../packages/operator/src/referee-exchange.ts";
import { beforeAll, expect, it, vi } from "vitest";
import { characterRecordPath } from "../../apps/phone/src/character-recovery.ts";
import { pendingPath } from "../../apps/phone/src/recovery.ts";
import { routeRecordPath } from "../../apps/phone/src/route-record.ts";
import { chatConfig, type Chat } from "../support/chat-client.ts";
import {
  ACTUATOR,
  COLLECTION_HOST,
  DECLARATION,
  MOMENT,
  SETUP_HOST,
  TRAVERSAL,
  startHosts,
  preparation,
  routePolicy,
  stage,
  status,
} from "../support/chat-route.ts";
import { bind } from "../support/chat-character.ts";
import { PLAY_OPERATIONS } from "../../apps/phone/src/route-finish.ts";
import { run, type Slot } from "../support/chat-setting.ts";
import {
  cloneSetup,
  openSetup,
  rebuild,
  strictSetupAtCustody,
  unrelatedCommit,
  type StrictSetup,
} from "../support/e-o1b-contexts.ts";
import {
  bindPlaceHost,
  hostAnswers,
  NEW_LOCUS_ID,
  NEW_SOURCE_KEY,
  pendingQuestions,
  questionDocument,
  recognized,
  withheld,
} from "../support/e-o2-contexts.ts";
import { PC_WORDS } from "../support/observation.ts";
import { hostAnswer } from "../support/pc-collection.ts";
import type { Policy } from "../support/original-pc.ts";
import { must } from "../support/temporal.ts";
import { openingCharacter } from "../support/two-review-opening.ts";

const NOT_FINISHED = "The start of this game isn't finished yet.";
const START_UNAVAILABLE = "This setup action is not available.";
const FINISH_REFUSAL =
  "Record the place for gathering before finishing gathering setup. That step did not start";
const cycle = "one handful every 12 seconds";
const embodiment = `One ordinary human body; ${ACTUATOR}; ${cycle}; ${TRAVERSAL}`;
const gathering = [
  ["propose_collection_preparation", preparation(cycle)],
  ["declare_closed_setting", DECLARATION],
  ["finish_collection_setup", {}],
] as const;

let placed: StrictSetup;
let noStatement: StrictSetup;
beforeAll(async () => {
  placed = await strictSetupAtCustody({ embodiment, destination: true });
  noStatement = await strictSetupAtCustody({ embodiment, statement: null });
}, 120_000);

const opening = (s: StrictSetup) => s.enrol().completeOpening(s.request, s.resolveReview);

async function askRecognition(s: StrictSetup) {
  await bindPlaceHost(s);
  expect((await opening(s)).status).toBe("RECOGNITION_INCOMPLETE");
  const [task] = await pendingQuestions(s);
  expect(task?.operation).toBe("SETUP_PLACE_RECOGNITION");
  return task!.task_id;
}

async function answerRecognition(s: StrictSetup, task: string, outcome: "RECOGNIZED" | "WITHHELD") {
  const { context } = await questionDocument(s, task);
  const answer = !context.correspondence_exists
    ? withheld("NO_CORRESPONDENCE")
    : outcome === "WITHHELD"
      ? withheld("REFERENT_AMBIGUOUS", [context.statement.ref])
      : recognized();
  await must(hostAnswers(s, task, answer));
  expect(await opening(s)).toMatchObject({ status: "LOCUS_ESTABLISHED", recognition: { outcome } });
}

type Game = Pick<StrictSetup, "dirs" | "campaignId" | "journal">;

async function phoneSlot(s: Game): Promise<Slot> {
  const { campaignDir, operatorDir } = s.dirs;
  const config = await chatConfig({
    campaignDir,
    operatorDir,
    campaignId: s.campaignId,
    setupDir: join(operatorDir, "phone-setup"),
    scenarioFile: join(operatorDir, "scenario.json"),
    refereeHostIds: [SETUP_HOST, COLLECTION_HOST],
    playerViewHostId: "view-host",
  });
  return {
    config,
    campaignDir,
    operatorDir,
    root: dirname(campaignDir),
    base: `http://127.0.0.1:${config.port}`,
  };
}

async function withPhone(
  s: Game,
  check: (chat: Chat, slot: Slot, cli: ReturnType<typeof vi.fn<typeof runCli>>) => Promise<void>,
  collectionHost: boolean | "resume" = false,
  policy?: Policy,
  existing?: Slot,
) {
  const slot = existing ?? (await phoneSlot(s));
  if (collectionHost === true) {
    await bind(slot, undefined, SETUP_HOST);
    await bind(slot, PLAY_OPERATIONS, COLLECTION_HOST);
  }
  const scripted = collectionHost ? startHosts(slot, policy, ["collection"]) : [];
  const cli = vi.fn(runCli);
  const { app, chat } = await run(slot, { runCli: cli });
  try {
    await check(chat, slot, cli);
  } finally {
    await app.close();
    for (const host of scripted) await host.stop();
  }
}

function retained(slot: Slot) {
  return [
    characterRecordPath(slot.config),
    routeRecordPath(slot.config),
    pendingPath(slot.config),
    slot.config.scenarioFile,
  ].map((path) => (existsSync(path) ? readFileSync(path) : null));
}

async function refusesGathering(s: Game) {
  const journal = s.journal();
  await withPhone(s, async (chat, slot, cli) => {
    const before = retained(slot);
    for (const [tool, input] of gathering) {
      const r = await chat.call(tool, input);
      expect.soft(r.isError, tool).toBe(true);
      expect.soft(r.text, tool).toBe(NOT_FINISHED);
      expect.soft(r.elicited, tool).toEqual([]);
    }
    expect(retained(slot)).toEqual(before);
    expect(cli).not.toHaveBeenCalled();
    expect(s.journal()).toBe(journal);
  });
}

async function preparesGathering(chat: Chat) {
  const { started, finished } = await stage(chat, ...gathering[0]);
  expect(started.isError, started.text).toBe(false);
  expect(finished.data?.result?.status, finished.text).toBe("COLLECTION_COMMITTED");
}

async function readsPreparation(chat: Chat) {
  const { route } = await status(chat);
  expect(route.barrier).toBe("NONE");
  expect(route.stages).toEqual(
    expect.arrayContaining([
      { stage: "collection_preparation", state: "DONE" },
      { stage: "closed_setting", state: "NEXT" },
    ]),
  );
}

function damageSelection(s: StrictSetup) {
  const dir = join(s.dirs.operatorDir, "strict-setup-selection");
  const files = readdirSync(dir).filter((name) => name.endsWith(".json"));
  expect(files).toHaveLength(1);
  const file = join(dir, files[0]!);
  writeFileSync(file, "{damaged");
  return file;
}

async function gatheringFacts(s: StrictSetup) {
  const campaign = await openSetup(s);
  try {
    const facts = campaign.store.listFacts();
    const person = facts.find(
      (fact) => fact.key.startsWith("world-state/actor/") && fact.key.endsWith("/presence"),
    )!;
    const reserve = facts.find((fact) => ProductionReserveSchema.safeParse(fact.value).success);
    return { person, reserve: reserve ? ProductionReserveSchema.parse(reserve.value) : undefined };
  } finally {
    await campaign.close();
  }
}

it.each(["intact", "damaged"] as const)(
  "1: prepares, records the place, and gathers through chat with %s retained selection",
  async (selectionState) => {
    const s = cloneSetup(placed);
    await answerRecognition(s, await askRecognition(s), "RECOGNIZED");
    const selection = selectionState === "damaged" ? damageSelection(s) : undefined;
    const { person } = await gatheringFacts(s);
    const presence = ActorPhysicalPresenceSchema.parse(person.value);
    let questions = 0;
    const fallback = routePolicy();
    const policy: Policy = (document) => {
      if (document.operation !== "PC_COLLECTION_REACH") return fallback(document);
      questions++;
      const task = document.context;
      expect(task.scene.presence_here).toContainEqual({
        unit_id: presence.actor_id,
        statement: expect.stringContaining(
          `${presence.effective_instant.value} ${presence.effective_instant.unit}`,
        ),
      });
      expect(document.setup_actor_requests).toContainEqual({
        person: presence.actor_id,
        requested: expect.stringContaining("boatwright"),
      });
      return hostAnswer(task, "OPEN", "NOT_AT_ISSUE");
    };
    const beforePreparation = s.journal();
    const owner = vi.spyOn(PcCollectionAdapter.prototype, "establishSceneClosure");
    let tally = 0;
    try {
      await withPhone(
        s,
        async (chat, slot, cli) => {
          await preparesGathering(chat);
          const prepared = s.journal();
          expect(prepared).not.toBe(beforePreparation);
          await readsPreparation(chat);
          cli.mockClear();
          const beforeFinish = retained(slot);
          const tooSoon = await chat.call(...gathering[2]);
          expect(tooSoon.isError).toBe(true);
          expect(tooSoon.text).toBe(FINISH_REFUSAL);
          expect(tooSoon.elicited).toEqual([]);
          expect(cli).not.toHaveBeenCalled();
          expect(retained(slot)).toEqual(beforeFinish);
          expect(s.journal()).toBe(prepared);
          tally = (await gatheringFacts(s)).reserve!.quantity.amount;

          const declaration = {
            ...DECLARATION,
            domain_topology: "An open square with streets on every side",
            closure_statement: "The square is open to the surrounding streets",
          };
          const { started, finished } = await stage(chat, gathering[1][0], declaration);
          expect(started.isError, started.text).toBe(false);
          expect(owner).toHaveBeenCalledOnce();
          expect(await owner.mock.results[0]!.value).toMatchObject({ ok: true });
          expect(finished.data?.result?.status, finished.text).toBe("SETTING_DECLARED");
          const setup = await stage(chat, ...gathering[2]);
          expect(setup.finished.isError, setup.finished.text).toBe(false);
          const readiness = (await status(chat)).route;
          expect(
            readiness.readiness.prepared_to_request_collection,
            JSON.stringify({ result: setup.finished.data, readiness }),
          ).toBe(true);
          const choice = await stage(chat, "collect", { amount: 2 });
          expect(choice.finished.data?.exit_code, choice.finished.text).toBe(0);
          const start = await stage(chat, "continue_collection");
          expect(start.finished.data?.exit_code, start.finished.text).toBe(0);
          for (const text of [
            finished.text,
            setup.finished.text,
            choice.finished.text,
            start.finished.text,
          ]) {
            expect(text).not.toMatch(
              /CLAIM_INCOMPATIBLE|ADVERSE_CONSTRAINT_STANDS|UNENCUMBERED|declare_closed_setting/,
            );
            for (const hidden of [
              NEW_LOCUS_ID,
              NEW_SOURCE_KEY,
              presence.actor_id,
              "boatwright",
              s.pcId,
              s.worldId,
            ])
              expect(text).not.toContain(hidden);
          }
          expect((await gatheringFacts(s)).reserve!.quantity.amount).toBe(tally);
        },
        true,
        policy,
      );
    } finally {
      owner.mockRestore();
    }
    await withPhone(s, async (chat) => {
      const finish = await stage(chat, "finish_collection");
      expect(finish.finished.data?.exit_code, finish.finished.text).toBe(0);
      const repeated = await stage(chat, "finish_collection");
      expect(repeated.finished.text).not.toContain(presence.actor_id);
    });
    expect(questions).toBe(1);
    expect(await gatheringFacts(s)).toMatchObject({
      person,
      reserve: {
        quantity: { amount: tally + 2 },
        inflows: [expect.objectContaining({ quantity: expect.objectContaining({ amount: 2 }) })],
      },
    });
    if (selection) expect(readFileSync(selection, "utf8")).toBe("{damaged");
    const c = await must(
      CanonicalCampaign.open(s.dirs.campaignDir, {
        audit: true,
        testkitFixtureAdmission: s.admission(),
      }),
    );
    try {
      expect(c.verify()).toEqual([]);
    } finally {
      await c.close();
    }
  },
  120_000,
);

async function finishedPlace(chat: Chat) {
  await preparesGathering(chat);
  expect((await stage(chat, ...gathering[1])).finished.data?.result?.status).toBe(
    "SETTING_DECLARED",
  );
  const connected = await stage(chat, ...gathering[2]);
  expect(
    (await status(chat)).route.readiness.prepared_to_request_collection,
    connected.finished.text,
  ).toBe(true);
}

it.each([
  ["The neighbour steadies the basket and everyone else watches.", 5, 2, undefined],
  [
    "The neighbour keeps getting in the way, but everyone else leaves you to work.",
    35,
    1,
    undefined,
  ],
  ["Everyone watches except the neighbour, who helps and takes half.", 13, 1, 1],
  ["An extra handful comes loose.", 5, 3, undefined],
  ["The supply gives up everything.", 12, 120, undefined],
  ["Nothing comes loose.", 6, 0, undefined],
  ["The helper takes it all.", 5, 0, 2],
  ["The neighbour helps and takes nothing.", 11, 2, 0],
  ["The boatwright helps.", 10, 2, undefined],
] as const)(
  "carries one ruling through the player chat: %s",
  async (words, duration, earned, share) => {
    const s = cloneSetup(placed);
    await answerRecognition(s, await askRecognition(s), "RECOGNIZED");
    const { person } = await gatheringFacts(s);
    const actor = ActorPhysicalPresenceSchema.parse(person.value);
    const fallback = routePolicy();
    let questions = 0;
    let supplyKey: string | undefined;
    let terms: unknown;
    const feedback: unknown[] = [];
    const asksAgain = (duration === 5 && earned === 2) || earned === 120 || share === 2;
    const policy: Policy = (document) => {
      if (document.operation !== "PC_COLLECTION_REACH") return fallback(document);
      questions++;
      supplyKey = document.context.source.fact_key;
      if (asksAgain && questions === 1) {
        if (earned === 120) return { ruling: { words, yield: 121 } };
        if (share === 2) return { ruling: { words, yield: 2, participant_share: 3 } };
        return { ruling: { words, duration: "a few seconds" } };
      }
      feedback.push(document.previous_reading_feedback);
      terms = document.gathering;
      expect(document.sightings).toContainEqual({
        recorded: expect.stringContaining(`here at ${actor.effective_instant.value} `),
        now: expect.objectContaining({ unit: actor.effective_instant.unit }),
      });
      return {
        ...(earned === 3 ? hostAnswer(document.context, "OPEN", "NOT_AT_ISSUE", "ENGAGED") : {}),
        ruling: {
          words,
          duration,
          yield: earned + (share ?? 0),
          ...(earned === 2 ? { failed: false } : {}),
          ...(share === undefined ? {} : { participant_share: share }),
        },
        ...(duration === 10 ? { note: "For the GM's notebook." } : {}),
      };
    };
    const clock = async () => {
      const c = await openSetup(s);
      try {
        const temporal = c.store.getFact(TEMPORAL_STATE_KEY)!.value as {
          canonical_time: { value: number };
        };
        return temporal.canonical_time.value;
      } finally {
        await c.close();
      }
    };
    let before = 0;
    let from = 0;
    await withPhone(
      s,
      async (chat) => {
        await finishedPlace(chat);
        before = (await gatheringFacts(s)).reserve!.quantity.amount;
        from = await clock();
        expect((await stage(chat, "collect", { amount: 2 })).finished.data?.exit_code).toBe(0);
        const work = await stage(chat, "continue_collection");
        expect(work.finished.data?.exit_code, work.finished.text).toBe(0);
        expect(work.finished.text).not.toContain(actor.actor_id);
        expect(work.finished.text).not.toContain(words);
      },
      true,
      policy,
    );

    await withPhone(s, async (chat) => {
      const finished = await stage(chat, "finish_collection");
      expect(finished.finished.data?.exit_code, finished.finished.text).toBe(0);
      expect(finished.finished.text).toContain(`You gathered ${earned}`);
      const read = await chat.call("play_status");
      expect(read.data?.play.latest).toMatchObject({
        phase: "COMPLETED",
        quantity: { amount: earned },
        requested_quantity: { amount: 2 },
        duration: { value: duration },
      });
      await stage(chat, "finish_collection");
    });
    expect(questions).toBe(asksAgain ? 2 : 1);
    expect(terms).toMatchObject({
      requested: { amount: 2 },
      ordinary_time: { value: 24 },
      supply: { amount: 120 },
    });
    if (asksAgain)
      expect(feedback[0]).toEqual(
        expect.stringContaining(
          earned === 120 ? "supply holds 120" : share === 2 ? "can’t exceed" : "How many whole",
        ),
      );
    expect(await clock()).toBe(from + duration);
    expect((await gatheringFacts(s)).reserve!.quantity.amount).toBe(before + earned);
    const c = await openSetup(s);
    try {
      expect(
        WorldSourceConditionSchema.parse(c.store.getFact(supplyKey!)!.value).recoverable.amount,
      ).toBe(120 - earned - (share ?? 0));
      expect(c.verify()).toEqual([]);
    } finally {
      await c.close();
    }
    expect(s.journal()).toContain(words);
  },
  120_000,
);

it.each([
  ["words alone", "The crowd watches in silence; one neighbour steps aside.", 24, 2],
  ["open scene", "The crowd watches in silence; one neighbour steps aside.", 24, 2],
  ["failed closed path", "The path is closed and you cannot gather.", 20, 0],
  ["guard", "The attempt fails. The guard throws you out.", 0, 0],
  ["blocked", "The neighbour stops you and the attempt fails. Nothing comes loose.", 0, 0],
  ["neighbour", "The neighbour stops you and nothing comes loose.", 9, 0],
  ["afternoon", "They get in the way and it takes the whole afternoon.", 61, 1],
] as const)(
  "accepts %s through gather and reads the actual result after reopening",
  async (kind, words, duration, received) => {
    const s = cloneSetup(placed);
    await answerRecognition(s, await askRecognition(s), "RECOGNIZED");
    const fallback = routePolicy();
    const failed = ["failed closed path", "guard", "blocked"].includes(kind);
    const asksAgain = !["open scene", "failed closed path", "neighbour"].includes(kind);
    const documents: Record<string, unknown>[] = [];
    let premature = false;
    let questions = 0;
    let slot: Slot | undefined;
    const policy: Policy = (doc) => {
      if (doc.operation !== "PC_COLLECTION_REACH") return fallback(doc);
      questions++;
      documents.push(doc);
      if (questions === 3 && failed) return {};
      if (questions === 2) {
        premature = s.journal().includes(words);
        if (failed) return { words: "it fails" };
        if (kind === "afternoon") return { duration, yield: received };
        return { words: "As usual" };
      }
      if (kind === "failed closed path")
        return {
          path: { reading: "CLOSED", grounds: [] },
          ruling: { words, failed: true, duration: 20 },
        };
      if (kind === "neighbour") return { ruling: { words, duration } };
      return kind !== "open scene"
        ? { words }
        : {
            path: { reading: "OPEN", grounds: [] },
            scene: { reading: "CO_PRESENT_CONSEQUENTIAL_INTERACTION", grounds: [words] },
          };
    };
    await withPhone(
      s,
      async (chat, running) => {
        slot = running;
        await finishedPlace(chat);
        const before = (await chat.call("play_status")).data.play.time.value;
        expect((await chat.call("gather", { amount: 2, until: "complete" })).isError).toBe(false);
        for (let i = 0; i < 240; i++) {
          const read = (await chat.call("play_status")).data;
          if (read.goal?.outcome === "IN_PROGRESS" || !read.goal) {
            await new Promise((resolve) => setTimeout(resolve, 250));
            continue;
          }
          expect(read.goal.outcome, JSON.stringify(read)).toBe("DONE");
          expect(read.play.latest).toMatchObject({
            phase: failed ? "FAILED" : "COMPLETED",
            quantity: { amount: received },
            duration: duration ? { value: duration } : null,
          });
          expect(read.play.time.value).toBe(before + duration);
          if (failed) {
            expect(read.next).toContain("the gathering failed");
            const repeated = await stage(chat, "continue_collection");
            expect(repeated.finished.text).toContain("the gathering failed");
            expect((await chat.call("play_status")).data.play.time.value).toBe(before + duration);
          }
          expect(JSON.stringify(read)).not.toContain(words);
          return;
        }
        throw new Error("gather did not settle");
      },
      true,
      policy,
    );
    await withPhone(
      s,
      async (chat) => {
        const recovered = (await chat.call("play_status")).data;
        expect(recovered.play.latest).toMatchObject({ phase: failed ? "FAILED" : "COMPLETED" });
        const campaign = await openSetup(s);
        try {
          expect(campaign.verify()).toEqual([]);
        } finally {
          await campaign.close();
        }
      },
      false,
      undefined,
      slot,
    );
    expect(questions).toBe(asksAgain ? (failed ? 3 : 2) : 1);
    expect(documents[0]?.ordinary_result).toContain("2 sack in 24 seconds");
    if (asksAgain) {
      expect(premature).toBe(false);
      expect(documents[1]?.previous_reading_feedback).toContain(
        kind === "blocked" ? "how long it takes" : "how long it takes and how much comes loose",
      );
      if (failed) expect(documents[2]?.previous_reading_feedback).toContain("whole units of time");
      expect(s.journal()).toContain(words);
    }
  },
  120_000,
);

it("keeps both answers, No, and the one chance to give failure time", async () => {
  const s = cloneSetup(placed);
  await answerRecognition(s, await askRecognition(s), "RECOGNIZED");
  const fallback = routePolicy();
  const words = ["The attempt fails. The guard throws you out.", "The attempt fails."];
  const questions = new Set<string>();
  await withPhone(
    s,
    async (chat) => {
      await finishedPlace(chat);
      const before = (await chat.call("play_status")).data.play.time.value;
      expect((await chat.call("gather", { amount: 2, until: "complete" })).isError).toBe(false);
      for (let i = 0; i < 240; i++) {
        const read = (await chat.call("play_status")).data;
        if (read.goal?.outcome === "DONE") {
          expect.soft(read.play.latest).toMatchObject({ phase: "FAILED", quantity: { amount: 0 } });
          expect.soft(read.play.time.value).toBe(before);
          expect(JSON.stringify(read)).not.toContain(words[0]);
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      throw new Error("gather did not settle");
    },
    true,
    (doc) => {
      if (doc.operation !== "PC_COLLECTION_REACH") return fallback(doc);
      questions.add(doc.task_id);
      return doc.previous_reading_feedback?.includes("whole units of time")
        ? {}
        : { words: words[[...questions].indexOf(doc.task_id)] ?? "No" };
    },
  );
  expect(questions.size).toBe(4);
  expect(s.journal()).toContain([...words, "No"].join("\\n"));
}, 120_000);

it.each(["success", "timed failure"] as const)(
  "keeps the same gathering questions across restarts before a %s",
  async (outcome) => {
    const failed = outcome === "timed failure";
    const s = cloneSetup(placed);
    await answerRecognition(s, await askRecognition(s), "RECOGNIZED");
    const words = ["The keeper joins the work.", "The keeper gives another instruction."];
    const unreadable = "The keeper is waiting for an explanation.";
    if (failed) words.push(unreadable);
    const replies = [
      { words: words[0], ...(failed ? { duration: 9 } : {}) },
      ...words.slice(1),
      failed ? "No" : "Yes",
    ];
    const questions = new Map<string, string>();
    const fallback = routePolicy();
    let slot: Slot | undefined;
    let before: { time: number; reserve: number } | undefined;
    let goalId: string | undefined;
    const request = { amount: 2, until: "complete" };
    for (const [index, reply] of replies.entries()) {
      const last = index === replies.length - 1;
      let answeredTask: string | undefined;
      const priorQuestion = [...questions.keys()][index];
      await withPhone(
        s,
        async (chat, running) => {
          slot = running;
          if (!before) {
            await finishedPlace(chat);
            before = {
              time: (await chat.call("play_status")).data.play.time.value,
              reserve: (await gatheringFacts(s)).reserve!.quantity.amount,
            };
          }
          expect((await chat.call("gather", request)).isError).toBe(false);
          for (let i = 0; i < 240; i++) {
            const read = (await chat.call("play_status")).data;
            if (!read.goal) continue;
            goalId ??= read.goal.goal_id;
            expect(read.goal.goal_id).toBe(goalId);
            for (const line of words) expect(JSON.stringify(read)).not.toContain(line);
            if (last && read.goal.outcome === "DONE") {
              expect(read.play.latest).toMatchObject({
                phase: failed ? "FAILED" : "COMPLETED",
                quantity: { amount: failed ? 0 : 2 },
                duration: { value: failed ? 9 : 24 },
              });
              expect(read.play.time.value).toBe(before.time + (failed ? 9 : 24));
              if (failed) {
                expect((await stage(chat, "continue_collection")).finished.text).toContain(
                  "the gathering failed",
                );
                expect((await chat.call("play_status")).data.play.time.value).toBe(before.time + 9);
              }
              return;
            }
            if (
              !last &&
              questions.size === index + 2 &&
              (reply !== unreadable || read.goal.outcome === "RETURNED")
            ) {
              if (reply === unreadable) {
                expect(read.next).toBe("The game master is still settling the gathering.");
                expect(read.goal.returned).toBe("GATHERING_RULING_PENDING");
              }
              return;
            }
            await new Promise((resolve) => setTimeout(resolve, 250));
          }
          throw new Error("gather did not reach its expected ruling step");
        },
        index === 0 ? true : "resume",
        (doc) => {
          if (doc.operation !== "PC_COLLECTION_REACH") return fallback(doc);
          if (!questions.has(doc.task_id))
            questions.set(doc.task_id, doc.previous_reading_feedback);
          if ([...questions.keys()][index] !== doc.task_id) return null;
          answeredTask = doc.task_id;
          return reply;
        },
        slot,
      );
      if (priorQuestion) expect(answeredTask).toBe(priorQuestion);
      if (!last) {
        const saved = await openSetup(s);
        try {
          expect(saved.store.getFact(TEMPORAL_STATE_KEY)?.value).toMatchObject({
            canonical_time: { value: before!.time },
          });
          expect(s.journal()).not.toContain(words[0]!);
        } finally {
          await saved.close();
        }
        expect((await gatheringFacts(s)).reserve!.quantity.amount).toBe(before!.reserve);
      }
    }
    expect(questions.size).toBe(replies.length);
    const prompts = [...questions.values()];
    expect(prompts[1]).toContain(
      failed ? "how much comes loose" : "how long it takes and how much comes loose",
    );
    expect(prompts.slice(2)).toEqual(replies.slice(2).map(() => "Did it work? Yes or no."));
    expect((await gatheringFacts(s)).reserve!.quantity.amount).toBe(
      before!.reserve + (failed ? 0 : 2),
    );
    const c = await openSetup(s);
    try {
      const decisions = c.store.listFacts().flatMap((fact) => {
        const parsed = PcCollectionReachDecisionSchema.safeParse(fact.value);
        return parsed.success ? [parsed.data.answer.ruling] : [];
      });
      expect(decisions).toHaveLength(1);
      expect(decisions[0]?.words).toBe([...words, failed ? "No" : "Yes"].join("\n"));
      expect(c.verify()).toEqual([]);
    } finally {
      await c.close();
    }
  },
  180_000,
);

it("reports zero received after stopping a two-sack gathering", async () => {
  const s = cloneSetup(placed);
  await answerRecognition(s, await askRecognition(s), "RECOGNIZED");
  const fallback = routePolicy();
  await withPhone(
    s,
    async (chat) => {
      await finishedPlace(chat);
      const before = (await gatheringFacts(s)).reserve?.quantity.amount;
      expect((await chat.call("gather", { amount: 2, until: "start" })).isError).toBe(false);
      for (let i = 0; i < 120; i++) {
        const reading = (await chat.call("play_status")).data;
        if (reading.goal?.outcome === "DONE") break;
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      expect((await chat.call("play_status")).data.play.latest.phase).toBe("IN_FLIGHT");
      expect((await stage(chat, "cease_collection")).finished.data?.exit_code).toBe(0);
      const read = (await chat.call("play_status")).data;
      const stopped = read.play.latest;
      expect(read.goal).not.toHaveProperty("amount");
      expect(read.next).toBe("The gathering stopped. You received nothing.");
      expect(stopped).toMatchObject({ phase: "STOPPED", quantity: { amount: 0, unit: "sack" } });
      expect(stopped).not.toHaveProperty("requested_quantity");
      expect((await gatheringFacts(s)).reserve?.quantity.amount).toBe(before);
    },
    true,
    (doc) =>
      doc.operation === "PC_COLLECTION_REACH"
        ? { ruling: { words: "The neighbour slows the work.", duration: 40, yield: 2 } }
        : fallback(doc),
  );
}, 120_000);

it("gather tells the player when no game master is connected for reach", async () => {
  const s = cloneSetup(placed);
  await answerRecognition(s, await askRecognition(s), "RECOGNIZED");
  await withPhone(
    s,
    async (chat) => {
      await finishedPlace(chat);
      const path = join(
        refereeDir({ stateDir: s.dirs.operatorDir, campaignId: s.campaignId }),
        "config.json",
      );
      const binding = JSON.parse(readFileSync(path, "utf8")) as {
        hosts: { operations: string[] }[];
      };
      for (const host of binding.hosts)
        host.operations = host.operations.filter(
          (operation) => operation !== "PC_COLLECTION_REACH",
        );
      writeFileSync(path, JSON.stringify(binding));
      expect((await chat.call("gather", { amount: 2, until: "complete" })).isError).toBe(false);
      for (let i = 0; i < 100; i++) {
        const read = (await chat.call("play_status")).data;
        if (read.goal?.outcome === "RETURNED") {
          expect(read.goal.returned).toBe("NO_GATHERING_GM");
          expect(read.next).toContain("No game master is connected");
          expect(read.play.latest.phase).toBe("COMMITTED");
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      throw new Error("gather did not report the absent game master");
    },
    true,
  );
}, 120_000);

it("keeps the GM's failure and prospective correction as distinct rulings", async () => {
  const s = cloneSetup(placed);
  await answerRecognition(s, await askRecognition(s), "RECOGNIZED");
  const fallback = routePolicy();
  const words = [
    "I rule that the neighbour cannot help, and the attempt fails.",
    "I was mistaken about the neighbour. Their help counts from this attempt on.",
  ];
  let questions = 0;
  const policy: Policy = (document) => {
    if (document.operation !== "PC_COLLECTION_REACH") return fallback(document);
    const answer = hostAnswer(document.context, "OPEN", "NOT_AT_ISSUE", "ENGAGED");
    const i = questions++;
    return {
      ...answer,
      ruling: {
        words: words[i],
        ...(i === 0 ? { failed: true, duration: 0 } : { duration: 5, yield: 1 }),
      },
    };
  };
  await withPhone(
    s,
    async (chat) => {
      await finishedPlace(chat);
      const before = await gatheringFacts(s);
      await stage(chat, "collect", { amount: 1 });
      const failed = await stage(chat, "continue_collection");
      expect(failed.finished.text).toContain("the gathering failed");
      expect(await gatheringFacts(s)).toEqual(before);
      expect((await stage(chat, "collect", { amount: 1 })).finished.data?.exit_code).toBe(0);
      expect((await stage(chat, "continue_collection")).finished.data?.exit_code).toBe(0);
      expect((await stage(chat, "finish_collection")).finished.data?.exit_code).toBe(0);
      expect((await gatheringFacts(s)).reserve!.quantity.amount).toBe(
        before.reserve!.quantity.amount + 1,
      );
    },
    true,
    policy,
  );
  expect(questions).toBe(2);
  const journal = s.journal();
  expect(journal).toContain(words[0]);
  expect(journal).toContain(words[1]);
  expect(journal.indexOf(words[0]!)).toBeLessThan(journal.indexOf(words[1]!));
}, 120_000);

it("keeps each unresolved or claimed setup branch blocked and requires the right person's presence", async () => {
  const c = await openSetup(cloneSetup(placed));
  try {
    const facts = new Map(c.store.listFacts().map((f) => [f.key, f]));
    const completion = [...facts.values()].find((fact) => completionOf(fact))!;
    const initial = completionOf(completion)!;
    const person = [...facts.values()].find(
      (fact) => ActorPhysicalPresenceSchema.safeParse(fact.value).success,
    )!;
    const cases = [
      ["unresolved place", { closure: { ...initial.selection.closure, kind: "UNRESOLVED" } }],
      ["unresolved actors", { actors: { ...initial.selection.actors, kind: "UNRESOLVED" } }],
      [
        "required claim",
        {
          source_claims: [
            { ...initial.selection.source_claims[0], kind: "CLAIM_REQUIRED", claimant: "someone" },
          ],
        },
      ],
      [
        "unresolved claim",
        {
          source_claims: [
            { ...initial.selection.source_claims[0], kind: "UNRESOLVED", claimant: null },
          ],
        },
      ],
    ] as const;
    const state = {
      campaign_id: c.store.head().campaign_id,
      revision: c.store.head().revision,
      facts,
    } satisfies CampaignState;
    expect(adverseCompletionErasureViolation(state)).toBeNull();
    for (const [label, changes] of cases) {
      const selected = {
        ...completion,
        value: { ...initial, selection: { ...initial.selection, ...changes } },
      };
      const actor = msActorId(msCompletionDigest(descriptor(selected)));
      const location = actorPhysicalPresenceKey(actor);
      const cut = new Map(facts).set(completion.key, selected).set(location, {
        ...person,
        key: location,
        value: { ...ActorPhysicalPresenceSchema.parse(person.value), actor_id: actor },
      });
      expect(
        adverseCompletionErasureViolation({ ...state, facts: cut }),
        String(label),
      ).toMatchObject({ code: "CLAIM_INCOMPATIBLE" });
    }
    const unrelated = actorPhysicalPresenceKey("fixture-other-person");
    const missing = new Map(facts).set(unrelated, {
      ...person,
      key: unrelated,
      value: {
        ...ActorPhysicalPresenceSchema.parse(person.value),
        actor_id: "fixture-other-person",
      },
    });
    missing.delete(person.key);
    expect(adverseCompletionErasureViolation({ ...state, facts: missing })).toMatchObject({
      code: "CLAIM_INCOMPATIBLE",
    });
  } finally {
    await c.close();
  }
}, 120_000);

it("a newly recorded person invalidates the earlier question and the running gathering", async () => {
  const s = cloneSetup(placed);
  await answerRecognition(s, await askRecognition(s), "RECOGNIZED");
  await withPhone(
    s,
    async (chat) => {
      await finishedPlace(chat);
      expect((await stage(chat, "collect", { amount: 1 })).finished.data?.exit_code).toBe(0);
      expect((await stage(chat, "continue_collection")).finished.data?.exit_code).toBe(0);
    },
    true,
  );
  const c = await openSetup(s);
  try {
    const facts = new Map(c.store.listFacts().map((fact) => [fact.key, fact]));
    const reach = [...facts.values()].find(
      (fact) => PcCollectionReachDecisionSchema.safeParse(fact.value).success,
    )!;
    const work = [...facts.values()]
      .map((fact) => ProductionPcCollectionWorkSchema.safeParse(fact.value))
      .find((result) => result.success)!.data;
    const person = [...facts.values()].find(
      (fact) => ActorPhysicalPresenceSchema.safeParse(fact.value).success,
    )!;
    const ruling = PcCollectionReachDecisionSchema.parse(reach.value);
    expect(pcCollectionReachViolation(reach.key, ruling, facts, true)).toBeNull();
    expect(pcCollectionPremiseViolation(work, facts)).toBeNull();
    // A synthetic owner prefix exercises a changed scene without adding actor arrivals to play.
    const actor = "fixture-newly-recorded-person";
    const key = actorPhysicalPresenceKey(actor);
    facts.set(key, {
      ...person,
      key,
      value: { ...ActorPhysicalPresenceSchema.parse(person.value), actor_id: actor },
    });
    expect(pcCollectionReachViolation(reach.key, ruling, facts, true)).toContain(
      "what the closure covered",
    );
    expect(pcCollectionPremiseViolation(work, facts)).toContain("scene evidence changed");
    expect(changedPremiseKeys(work, facts)).toContain(key);
    facts.delete(key);
    const original = ActorPhysicalPresenceSchema.parse(person.value);
    facts.set(person.key, {
      ...person,
      version: person.version + 1,
      value: {
        ...original,
        effective_instant: {
          ...original.effective_instant,
          value: original.effective_instant.value + 1,
        },
      },
    });
    expect(pcCollectionReachViolation(reach.key, ruling, facts, true)).toContain(
      "a changed scene is a different question",
    );
    expect(pcCollectionPremiseViolation(work, facts)).toContain("scene evidence changed");
    expect(changedPremiseKeys(work, facts)).toContain(person.key);
  } finally {
    await c.close();
  }
}, 120_000);

it.each(
  (["establishSceneClosure", "adjudicateReach", "startWork"] as const).flatMap((operation) =>
    (["before", "after"] as const).map((cut) => ({ operation, cut })),
  ),
)(
  "reconciles a lost reply $cut $operation with one ruling and one credited gathering",
  async ({ operation, cut }) => {
    const s = cloneSetup(placed);
    await answerRecognition(s, await askRecognition(s), "RECOGNIZED");
    const fallback = routePolicy();
    let questions = 0;
    const policy: Policy = (document) => {
      if (document.operation === "PC_COLLECTION_REACH") questions++;
      return fallback(document);
    };
    let originalSlot: Slot | undefined;
    let initial = 0;
    await withPhone(
      s,
      async (chat, slot) => {
        originalSlot = slot;
        if (operation === "establishSceneClosure") await preparesGathering(chat);
        else {
          await finishedPlace(chat);
          expect((await stage(chat, "collect", { amount: 1 })).finished.data?.exit_code).toBe(0);
        }
        initial = (await gatheringFacts(s)).reserve!.quantity.amount;
        const original = PcCollectionAdapter.prototype[operation];
        const interrupted = vi
          .spyOn(PcCollectionAdapter.prototype, operation)
          .mockImplementationOnce(async function (this: PcCollectionAdapter, input: unknown) {
            if (cut === "after")
              expect(await Reflect.apply(original, this, [input])).toMatchObject({ ok: true });
            return fail("UNKNOWN_OUTCOME", "fixture lost reply");
          });
        try {
          if (operation === "establishSceneClosure") await stage(chat, ...gathering[1]);
          else await stage(chat, "continue_collection");
          expect(interrupted).toHaveBeenCalledOnce();
        } finally {
          interrupted.mockRestore();
        }
      },
      true,
      policy,
    );
    await withPhone(
      s,
      async (chat) => {
        const reconciled = await stage(chat, "reconcile_last_action");
        if (operation === "establishSceneClosure") {
          const readiness = (await status(chat)).route;
          const place = readiness.stages.find(
            (entry: { stage: string }) => entry.stage === "closed_setting",
          );
          if (cut === "after") {
            const blocked = await chat.call(...gathering[2]);
            expect(blocked.text).toContain("recording the place for gathering");
            expect(blocked.text).not.toContain("declare-closed-setting");
          }
          const declaration =
            place?.state === "DONE"
              ? null
              : await (cut === "before" && place?.state === "NEXT"
                  ? stage(chat, ...gathering[1])
                  : stage(chat, "resume_collection_setup"));
          const finish = await stage(chat, ...gathering[2]);
          expect(
            (await status(chat)).route.readiness.prepared_to_request_collection,
            JSON.stringify({
              reconciled: reconciled.finished.text,
              declaration: declaration?.finished.text,
              finish: finish.finished.text,
            }),
          ).toBe(true);
          expect((await stage(chat, "collect", { amount: 1 })).finished.data?.exit_code).toBe(0);
        }
        await stage(chat, "continue_collection");
        expect((await stage(chat, "finish_collection")).finished.data?.exit_code).toBe(0);
        const { reserve } = await gatheringFacts(s);
        expect(reserve!.quantity.amount).toBe(initial + 1);
        expect(reserve!.inflows).toHaveLength(1);
      },
      "resume",
      policy,
      originalSlot,
    );
    expect(questions).toBe(1);
  },
  120_000,
);

it("shows the original presence time after the clock moves", async () => {
  const s = cloneSetup(placed);
  await answerRecognition(s, await askRecognition(s), "RECOGNIZED");
  const { person } = await gatheringFacts(s);
  const { effective_instant } = ActorPhysicalPresenceSchema.parse(person.value);
  const fallback = routePolicy();
  const statements: string[] = [];
  const policy: Policy = (document) => {
    if (document.operation !== "PC_COLLECTION_REACH") return fallback(document);
    statements.push(document.context.scene.presence_here[0].statement);
    return hostAnswer(document.context, "OPEN", "NOT_AT_ISSUE");
  };
  await withPhone(
    s,
    async (chat) => {
      await finishedPlace(chat);
      expect((await stage(chat, "collect", { amount: 1 })).finished.data?.exit_code).toBe(0);
      expect((await stage(chat, "continue_collection")).finished.data?.exit_code).toBe(0);
      expect((await stage(chat, "finish_collection")).finished.data?.exit_code).toBe(0);
      const c = await openSetup(s);
      try {
        const now = c.store.getFact(TEMPORAL_STATE_KEY)!.value as {
          canonical_time: { value: number };
        };
        expect(now.canonical_time.value).toBeGreaterThan(effective_instant.value);
      } finally {
        await c.close();
      }
      expect((await stage(chat, "collect", { amount: 1 })).finished.data?.exit_code).toBe(0);
      expect((await stage(chat, "continue_collection")).finished.data?.exit_code).toBe(0);
    },
    true,
    policy,
  );
  expect(statements).toHaveLength(2);
  for (const statement of statements)
    expect(statement).toContain(`here at ${effective_instant.value} ${effective_instant.unit} (`);
}, 120_000);

it("2: refuses before binding", async () => {
  await strictSetupAtCustody({
    statement: null,
    beforePlace: async (dirs, strict) => {
      await refusesGathering({
        dirs,
        campaignId: strict.request.campaignId,
        journal: strict.journal,
      });
    },
  });
}, 120_000);

it("2: refuses a bound character without physical placement", async () => {
  const s = await rebuild(noStatement, (group) =>
    group.writes.some(({ key }) => key === noStatement.custodyKey) ? null : group,
  );
  await refusesGathering(s);
}, 120_000);

async function withoutClock(s: StrictSetup, check: () => Promise<void>) {
  // Strict setup sets the clock before binding. Hide only that read to exercise it independently.
  const open = vi.mocked(CanonicalCampaign.open);
  const impl = open.getMockImplementation()!;
  await open.withImplementation(async (path, options) => {
    const opened = await impl(path, options);
    if (path === s.dirs.campaignDir && opened.ok) {
      const store = opened.value.store;
      const get = store.getFact.bind(store);
      vi.spyOn(store, "getFact").mockImplementation((key) =>
        key === TEMPORAL_STATE_KEY ? undefined : get(key),
      );
    }
    return opened;
  }, check);
}

it("2: refuses without a clock on an otherwise finished strict start", async () => {
  const s = cloneSetup(noStatement);
  await withoutClock(s, () => refusesGathering(s));
}, 120_000);

it.each(["before acquisition", "awaiting the answer"] as const)(
  "2: refuses a kept statement %s, and the character can still learn the place",
  async (point) => {
    const s = cloneSetup(placed);
    const task = point === "awaiting the answer" ? await askRecognition(s) : undefined;
    await refusesGathering(s);
    await answerRecognition(s, task ?? (await askRecognition(s)), "RECOGNIZED");
  },
  120_000,
);

it.each(["withheld", "no statement", "permanently lost"] as const)(
  "2: opens preparation when the chance is settled by %s",
  async (settled) => {
    const s = cloneSetup(settled === "no statement" ? noStatement : placed);
    if (settled === "withheld") await answerRecognition(s, await askRecognition(s), "WITHHELD");
    if (settled === "permanently lost") {
      const c = await openSetup(s);
      try {
        await unrelatedCommit(c);
      } finally {
        await c.close();
      }
      expect(await opening(s)).toMatchObject({
        status: "LOCUS_ESTABLISHED",
        recognition: { chance: "LOST" },
      });
    }
    await withPhone(s, preparesGathering, true);
  },
  120_000,
);

it("2: a retained partial preparation checks the finished start again on resume", async () => {
  const s = cloneSetup(noStatement);
  const slot = await phoneSlot(s);
  const first = await run(slot);
  const reserve = vi.spyOn(ProductionAdapter.prototype, "establishReserve").mockResolvedValue({
    ok: false,
    error: { code: "UNKNOWN_OUTCOME", message: "interrupted before publication" },
  });
  try {
    const cut = await stage(first.chat, ...gathering[0]);
    expect(cut.finished.data.outcome).toBe("UNCERTAIN");
    expect((await status(first.chat)).route.barrier).toBe("RESUME");
  } finally {
    reserve.mockRestore();
    await first.app.close();
  }
  damageSelection(s);
  const resumed = await run(slot);
  try {
    const partial = s.journal();
    const before = retained(slot);
    await withoutClock(s, async () => {
      const refusal = await resumed.chat.call("resume_collection_setup");
      expect(refusal.isError).toBe(true);
      expect(refusal.text).toBe(NOT_FINISHED);
    });
    expect(s.journal()).toBe(partial);
    expect(retained(slot)).toEqual(before);
    const repeated = await stage(resumed.chat, "resume_collection_setup");
    expect(repeated.finished.data?.result?.status, repeated.finished.text).toBe(
      "COLLECTION_COMMITTED",
    );
    await readsPreparation(resumed.chat);
  } finally {
    await resumed.app.close();
  }
}, 120_000);

it.each(["before", "after"] as const)(
  "3: refuses ordinary character creation, placement and clock %s the strict start finishes",
  async (point) => {
    const s = cloneSetup(placed);
    if (point === "after") {
      await answerRecognition(s, await askRecognition(s), "RECOGNIZED");
      damageSelection(s);
    }
    const journal = s.journal();
    await withPhone(s, async (chat, slot, cli) => {
      const before = retained(slot);
      for (const [tool, input] of [
        ["propose_original_character", openingCharacter()],
        ["place_original_character", { statement: PC_WORDS.presence }],
        ["establish_character_location", {}],
        ["state_starting_moment", MOMENT],
      ] as const) {
        const refusal = await chat.call(tool, input);
        expect(refusal.isError, refusal.text).toBe(true);
        if (tool !== "propose_original_character") expect(refusal.text).toBe(START_UNAVAILABLE);
        expect(refusal.elicited).toEqual([]);
      }
      expect(retained(slot)).toEqual(before);
      expect(cli).not.toHaveBeenCalled();
      expect(s.journal()).toBe(journal);
    });
  },
  120_000,
);
