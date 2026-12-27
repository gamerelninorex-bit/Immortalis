import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { TEMPORAL_STATE_KEY } from "@immortalis/contracts";
import { CanonicalCampaign, PcCollectionAdapter, ProductionAdapter } from "@immortalis/engine";
import { runCli } from "@immortalis/operator";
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
  hosts,
  preparation,
  stage,
  status,
} from "../support/chat-route.ts";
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
import { must } from "../support/temporal.ts";
import { openingCharacter } from "../support/two-review-opening.ts";

const NOT_FINISHED = "The start of this game isn't finished yet.";
const START_UNAVAILABLE = "This setup action is not available.";
const DECLARE_REFUSAL = "the closed setting could not be declared";
const FINISH_REFUSAL =
  "an earlier stage is not complete: declare_closed_setting comes first. Nothing was dispatched";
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
  collectionHost = false,
) {
  const slot = await phoneSlot(s);
  const scripted = collectionHost ? await hosts(slot, undefined, ["collection"]) : [];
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

it.each(["intact", "damaged"] as const)(
  "1: prepares with %s selection and reopens cleanly after the declaration refusal that #256 will change",
  async (selectionState) => {
    const s = cloneSetup(placed);
    await answerRecognition(s, await askRecognition(s), "RECOGNIZED");
    const selection = selectionState === "damaged" ? damageSelection(s) : undefined;
    let configured: Slot | undefined;
    const beforePreparation = s.journal();
    const owner = vi.spyOn(PcCollectionAdapter.prototype, "establishSceneClosure");
    try {
      await withPhone(
        s,
        async (chat, slot, cli) => {
          configured = slot;
          await preparesGathering(chat);
          const prepared = s.journal();
          expect(prepared).not.toBe(beforePreparation);
          const { started, finished } = await stage(chat, ...gathering[1]);
          expect(started.isError, started.text).toBe(false);
          expect(owner).toHaveBeenCalledOnce();
          expect(await owner.mock.results[0]!.value).toEqual({
            ok: false,
            error: {
              code: "CLAIM_INCOMPATIBLE",
              message: expect.any(String),
              details: { reason: "ADVERSE_CONSTRAINT_STANDS" },
            },
          });
          expect(finished.data?.result).toEqual({
            status: "UNAVAILABLE",
            message: DECLARE_REFUSAL,
          });
          expect(finished.text).not.toMatch(
            /CLAIM_INCOMPATIBLE|ADVERSE_CONSTRAINT_STANDS|UNENCUMBERED/,
          );
          for (const hidden of [NEW_LOCUS_ID, NEW_SOURCE_KEY, "boatwright", s.pcId, s.worldId])
            expect(finished.text).not.toContain(hidden);
          expect(s.journal()).toBe(prepared);

          cli.mockClear();
          const beforeFinish = retained(slot);
          const finish = await chat.call(...gathering[2]);
          expect(finish.isError).toBe(true);
          expect(finish.text).toBe(FINISH_REFUSAL);
          expect(finish.elicited).toEqual([]);
          expect(cli).not.toHaveBeenCalled();
          expect(retained(slot)).toEqual(beforeFinish);
          expect(s.journal()).toBe(prepared);
          await readsPreparation(chat);
        },
        true,
      );
    } finally {
      owner.mockRestore();
    }
    const after = s.journal();
    const reopened = await run(configured!);
    try {
      await readsPreparation(reopened.chat);
    } finally {
      await reopened.app.close();
    }
    expect(s.journal()).toBe(after);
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
