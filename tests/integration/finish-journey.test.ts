/* eslint-disable @typescript-eslint/no-explicit-any -- tests read raw facts and scripted tool answers */
// ARRIVE-CHAT-1: the character finishes a journey from chat (issue #250, brief section 6). The cases are numbered as the brief's.
// MECHANISM ONLY: the game master and the chat host are scripts; no live model read any sentence.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  BoundaryIndexSchema,
  LOGISTICS_FREIGHT_DISPATCH_ENROLLMENT_KEY,
  PLAYER_CHOICE_AUTHORITY,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  logisticsDeliveryKey,
  logisticsObjectId,
  logisticsTransferKey,
  pcMovementRequestId,
  populationCloseKey,
  temporalObjectKey,
  worldEntityTransitionKey,
} from "@immortalis/contracts";
import {
  PcCollectionAdapter,
  nodeFs,
  type CanonicalCampaign,
  type FsOps,
} from "@immortalis/engine";
import {
  LocalOperatorSession,
  REFEREE_OP_KNOWN_PLACE,
  bindHost,
  chatWait,
  collect,
  establishInitialPopulation,
  finishJourney,
  goToKnownPlace,
  ledgerFileName,
  pcTargetAdvance,
  pendingTasks,
  readTravelNote,
  reconcile,
  refereeDir,
  relocate,
  runCli,
  secretPath,
  submitDecision,
  type CliEnvironment,
  type OperatorTerminal,
  type SessionParams,
} from "@immortalis/operator";
import { buildPlayerCommand } from "../../apps/phone/src/commands.ts";
import type { PhoneConfig } from "../../apps/phone/src/config.ts";
import { writePending } from "../../apps/phone/src/recovery.ts";
import { nothingHidden } from "../../packages/operator/src/chat-wait.ts";
import { judgeArrival } from "../../packages/operator/src/finish-journey.ts";
import { bindOrdinaryAction } from "../../packages/operator/src/ordinary-action.ts";
import { REFEREE, chatConfig } from "../support/chat-client.ts";
import { run, type Slot } from "../support/chat-setting.ts";
import {
  cloneSetup,
  openSetup,
  strictSetupAtCustody,
  type StrictSetup,
} from "../support/e-o1b-contexts.ts";
import {
  bindPlaceHost,
  exchangeOf,
  hostAnswers,
  NEW_LOCUS_ID,
  PC_ID,
  pendingQuestions,
  produce,
  recognized,
  setupWithAcquisition,
  twoFactLocality,
  WORLD_ID,
} from "../support/e-o2-contexts.ts";
import { SUNSET_LATER } from "../support/gip-sunset.ts";
import { LEDGER_ID, populationDoc, writePopulation } from "../support/initial-population.ts";
import {
  RELOCATE_INPUT,
  copyCampaign,
  ctxOf,
  openSession,
  scriptedTerminal,
} from "../support/operator.ts";
import { gipSunsetPcTemplate } from "../support/operator-pc-target.ts";
import { RELOCATION_MATERIAL } from "../support/protocol-relocation.ts";
import { must } from "../support/temporal.ts";

vi.setConfig({ testTimeout: 180_000 });

const HOST_ID = "gm-travel";
const WORDS = "the flats at the end of the plank walk";
const MATCH = { verdict: "MATCH", reason: "SYNTHETIC FIXTURE: the words mean that place." };
const HIDDEN = "The journey cannot be finished from chat now. The operator can finish it.";
const NOTE =
  "Something else falls due before the character could arrive, so the journey could not be finished from chat.";
const JOURNEY = logisticsObjectId(pcMovementRequestId(PC_ID));
const spies: { mockRestore(): void }[] = [];
const spy = <T extends { mockRestore(): void }>(made: T): T => {
  spies.push(made);
  return made;
};
afterEach(() => {
  for (const made of spies.splice(0)) made.mockRestore();
});

const sessionOf = (s: StrictSetup, over: Partial<SessionParams> = {}) =>
  must(
    LocalOperatorSession.open({
      campaignDir: s.dirs.campaignDir,
      operatorDir: s.dirs.operatorDir,
      expectedCampaignId: s.campaignId,
      ...over,
    }),
  );
const silent: OperatorTerminal = {
  close: () => undefined,
  say: () => undefined,
  ask: async () => {
    throw new Error("nothing may be asked here");
  },
};

// -- reading a campaign -------------------------------------------------------------------------------------------------------

async function read<T>(s: StrictSetup, look: (c: CanonicalCampaign) => T): Promise<T> {
  const campaign = await openSetup(s);
  try {
    return look(campaign);
  } finally {
    await campaign.close();
  }
}
const clockOf = (s: StrictSetup) =>
  read(
    s,
    (c) => (c.store.getFact(TEMPORAL_STATE_KEY)!.value as any).canonical_time.value as number,
  );
const journal = (s: StrictSetup) => readFileSync(join(s.dirs.campaignDir, "journal.jsonl"), "utf8");
const intents = (s: StrictSetup): any[] => {
  const name = ledgerFileName(s.campaignId);
  return readdirSync(s.dirs.operatorDir).includes(name)
    ? JSON.parse(readFileSync(join(s.dirs.operatorDir, name), "utf8")).intents
    : [];
};

// -- faults, waits and the console ---------------------------------------------------------------------------------------------

/** Fails the `n`th journal append, before it lands or after it. */
function failingAppend(n: number, when: "before" | "after" = "before", hit?: () => void): FsOps {
  let seen = 0;
  return {
    ...nodeFs,
    appendDurable: async (...args) => {
      const now = ++seen === n;
      if (now) hit?.();
      if (now && when === "before") throw new Error("EIO");
      await nodeFs.appendDurable(...args);
      if (now) throw new Error("EIO");
    },
  };
}
/** Fails the `n`th write of the intent ledger, before it lands or after it. */
function failingLedger(n = 1, when: "before" | "after" = "before", hit?: () => void): FsOps {
  let seen = 0;
  return {
    ...nodeFs,
    writeFileDurable: async (path, ...rest) => {
      const now = String(path).includes("intents-") && ++seen === n;
      if (now) hit?.();
      if (now && when === "before") throw new Error("EIO");
      await nodeFs.writeFileDurable(path, ...rest);
      if (now) throw new Error("EIO");
    },
  };
}
let minted = 0;
/** The last request made here, by the identity the phone service would have given it. */
const lastRequest = () => String(minted).padStart(16, "0");
const capability = (
  s: StrictSetup,
  verb: "wait" | "travel" | "finish-journey",
  action: object,
  over: { client?: string; grant?: string } = {},
) =>
  bindOrdinaryAction({
    campaignId: s.campaignId,
    pcId: PC_ID,
    operationId: (++minted, lastRequest()),
    client: "client",
    grant: "grant",
    ...over,
    verb,
    action: action as Record<string, unknown>,
  });
/** One wait as the chat host asks it, with the one-use capability. */
async function waitOnce(s: StrictSetup, amount: number, over: Partial<SessionParams> = {}) {
  const clock = await clockOf(s);
  const session = await sessionOf(s, over);
  try {
    const input = { amount, unit: "seconds", clock };
    const ordinaryAction = capability(s, "wait", input);
    return await chatWait({ session, terminal: silent, ordinaryAction }, input);
  } finally {
    await session.close();
  }
}

// -- setting off and finishing, as chat asks them, with a scripted game master ---------------------------------------------------

const travelTasks = async (s: StrictSetup) =>
  (await pendingTasks(exchangeOf(s))).filter((t) => t.operation === REFEREE_OP_KNOWN_PLACE);
/** every travel question ever published, answered or not */
const questionsAsked = (s: StrictSetup) => {
  const dir = join(refereeDir(exchangeOf(s)), "tasks");
  return readdirSync(dir).filter(
    (f) => JSON.parse(readFileSync(join(dir, f), "utf8")).operation === REFEREE_OP_KNOWN_PLACE,
  ).length;
};
const noteOf = async (s: StrictSetup) => (await readTravelNote(exchangeOf(s)))?.sentence;
async function answerTravel(s: StrictSetup) {
  const [task] = await travelTasks(s);
  if (!task) return false;
  await must(
    submitDecision(exchangeOf(s), {
      host_id: HOST_ID,
      secret: readFileSync(secretPath(exchangeOf(s), HOST_ID), "utf8").trim(),
      task_id: task.task_id,
      claimed_model: null,
      answer: MATCH,
    }),
  );
  return true;
}
interface During {
  /** runs once the campaign is open, before the request is made */
  readonly opened?: (session: LocalOperatorSession) => void;
  /** runs while the game master's question waits */
  readonly asked?: () => void;
  readonly session?: Partial<SessionParams>;
}
async function setOff(s: StrictSetup, o: During = {}) {
  const session = await sessionOf(s, o.session);
  try {
    o.opened?.(session);
    let done = false;
    const running = goToKnownPlace(
      {
        session,
        terminal: silent,
        ordinaryAction: capability(s, "travel", { words: WORDS }),
        travelExchange: { ...exchangeOf(s), polls: 4000, pollMs: 5 },
      },
      { words: WORDS },
    ).finally(() => {
      done = true;
    });
    while (!done) {
      if ((await travelTasks(s)).length > 0) {
        o.asked?.();
        await answerTravel(s);
        break;
      }
      await new Promise((r) => setTimeout(r, 5));
    }
    return await running;
  } finally {
    await session.close();
  }
}
/** No reply names an identifier, and none but the arrival's own holds a number: no length and no clock reading before it. */
function spoken(out: { status: string; message: string }) {
  for (const id of [PC_ID, NEW_LOCUS_ID, JOURNEY, "operator-"])
    expect(out.message).not.toContain(id);
  if (out.status !== "ARRIVE_COMPLETED") expect(out.message).not.toMatch(/\d/);
  return out;
}
async function finish(s: StrictSetup, o: Omit<During, "asked"> = {}) {
  const session = await sessionOf(s, o.session);
  try {
    o.opened?.(session);
    const ordinaryAction = capability(s, "finish-journey", {});
    return spoken(await finishJourney({ session, terminal: silent, ordinaryAction }));
  } finally {
    await session.close();
  }
}
async function reconcileNow(s: StrictSetup, over: Partial<SessionParams> = {}) {
  const session = await sessionOf(s, over);
  try {
    return (await reconcile({ session, terminal: silent })).map((r) => r.status);
  } finally {
    await session.close();
  }
}
// -- what only a test can put there ------------------------------------------------------------------------------------------

/** Replaces one method of the session's store for as long as the session lives. */
function overStore(
  session: LocalOperatorSession,
  method: "getFact" | "commit",
  make: (real: any) => unknown,
) {
  const campaign = session.campaign as any;
  campaign.store = new Proxy(campaign.store, {
    get(target, prop) {
      if (prop === method) return make(target);
      const member = Reflect.get(target, prop) as unknown;
      return typeof member === "function" ? member.bind(target) : member;
    },
  });
}
/** The one owner write of `key` is made inadmissible, so the kernel commits what it can and keeps a remainder. */
const refuseWriteOf = (key: string) => (session: LocalOperatorSession) =>
  overStore(
    session,
    "commit",
    (target) => (group: any) =>
      target.commit({
        ...group,
        writes: group.writes.map((w: any) =>
          w.key === key ? { ...w, value: { ...w.value, spoiled: true } } : w,
        ),
      }),
  );
/** One fact reads as `change` makes it, to whatever reads it through the session's store. */
const reading = (key: string, change: (value: any) => unknown) => (session: LocalOperatorSession) =>
  overStore(session, "getFact", (target) => (wanted: string) => {
    const fact = target.getFact(wanted);
    if (wanted !== key) return fact;
    const value = change(fact?.value);
    return value === undefined ? fact : { owner: "x", facet: "x", version: 1, ...fact, value };
  });
/** A scheduled item whose steps are not on the harmless list. */
const oddStep = (object: any) => ({
  ...object,
  dependencies: object.dependencies.map((d: any) => ({
    ...d,
    stage: {
      ...d.stage,
      owner_operation: { ...d.stage.owner_operation, operation: "something-new" },
    },
  })),
});
/** Another character's journey is scheduled at second `at`, beside this one's. */
const anotherJourney = (at: number) => (session: LocalOperatorSession) => {
  const other = "obj-a-another-journey";
  const own = session.campaign.store.getFact(temporalObjectKey(JOURNEY))!;
  overStore(session, "getFact", (target) => (wanted: string) => {
    if (wanted === temporalObjectKey(other))
      return { ...own, value: { ...(own.value as object), object_id: other } };
    const fact = target.getFact(wanted);
    if (wanted !== TEMPORAL_BOUNDARY_INDEX_KEY) return fact;
    const entry = {
      object_id: other,
      boundary_id: "boundary-a-another-journey",
      at: { unit: "seconds", value: at },
    };
    return { ...fact, value: { entries: [entry, ...(fact.value as any).entries] } };
  });
};

const scheduled = (s: StrictSetup) =>
  read(s, (c) => {
    const index = c.store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY);
    return index ? BoundaryIndexSchema.parse(index.value).entries : [];
  });
/** The scheduled count, in a setup that registered one. */
const countOf = async (s: StrictSetup) =>
  (await scheduled(s)).find((e) => e.object_id !== JOURNEY)!.object_id;
const phase = (s: StrictSetup) => read(s, (c) => c.pcCurrentLocus(PC_ID)!.phase);
const placeName = (s: StrictSetup) =>
  read(s, (c) => c.locus(WORLD_ID, NEW_LOCUS_ID)!.value.designation);
/** Every owner fact's value, with the identities that name the choice itself taken out. */
const world = (s: StrictSetup) =>
  read(s, (c) =>
    c.store
      .listFacts()
      .filter((f) => !/^temporal\/(transaction|authority)/.test(f.key))
      .map((f) =>
        JSON.stringify([f.key, f.version, f.value]).replace(
          /operator-(advance|advance-cause|confirmation):[0-9a-f-]+|player-finish-journey-choice|operator-progression-choice/g,
          "<choice>",
        ),
      )
      .sort(),
  );

/** A console command with its typed confirmation; returns everything it printed. */
async function atConsole(s: StrictSetup, command: string, extra: readonly string[] = []) {
  const lines: string[] = [];
  await runCli(
    [command, "--campaign", s.dirs.campaignDir, "--campaign-id", s.campaignId, ...extra],
    { terminal: scriptedTerminal("confirm"), out: (line) => lines.push(line) },
  );
  return lines.join("\n");
}
/** The engine's clock holding a remainder, for a campaign that is already open: replay would refuse the made-up state. */
function stubRemainder() {
  const real = TemporalStateSchema.parse.bind(TemporalStateSchema);
  return spy(vi.spyOn(TemporalStateSchema, "parse")).mockImplementation((value, params) => ({
    ...real(value, params),
    continuation: { from_transaction: "stub" } as any,
  }));
}

/** A real strict setup: a stationary character and a road of seven seconds to one other place. */
let base: StrictSetup;
/** The same, with Population's first count registered for second `at`. */
async function countedAt(at: number): Promise<StrictSetup> {
  const doc = populationDoc();
  const populationFile = writePopulation({
    ...doc,
    ledger: { ...doc.ledger, point: { unit: "seconds", value: 0 } },
    first_close: { at: { unit: "seconds", value: at }, statement: "The evening reckoning." },
  });
  const setup = await strictSetupAtCustody({
    destination: true,
    corridor: true,
    locality: twoFactLocality(),
    beforePlace: async (dirs) => {
      const made = await establishInitialPopulation({
        ...dirs,
        campaignId: "campaign-ashfall",
        populationFile,
        terminal: scriptedTerminal("confirm"),
      });
      expect(made.status).toBe("POPULATION_READY");
    },
  });
  return bindTravelHost(setup);
}
const bindTravelHost = async (s: StrictSetup) => {
  await must(bindHost({ ...exchangeOf(s), hostId: HOST_ID, operations: [REFEREE_OP_KNOWN_PLACE] }));
  return s;
};
/** The setup's own opening with the scripted recognition host: the character comes to know the one place. */
async function recognise(s: StrictSetup): Promise<StrictSetup> {
  await bindPlaceHost(s);
  const open = () => s.enrol().completeOpening(s.request, s.resolveReview);
  await open();
  const [pending] = await pendingQuestions(s);
  await must(hostAnswers(s, pending!.task_id, recognized()));
  await open();
  return s;
}
/** A copy of `ready` whose character has set off by chat. */
async function sentOff(ready: StrictSetup): Promise<StrictSetup> {
  const s = cloneSetup(ready);
  expect((await setOff(s)).status).toBe("RELOCATION_COMMITTED");
  return s;
}

/** The count at second five: inside a wait of seven, so that the wait is written in more than one step. */
let counted: StrictSetup;
/** Recognised and still at home; and the same, set off. */
let earned: StrictSetup;
let away: StrictSetup;
/** Recognised with the count before the arrival, at its instant and after it; and the same, set off. */
const ready: Record<number, StrictSetup> = {};
const gone: Record<number, StrictSetup> = {};
beforeAll(async () => {
  base = await strictSetupAtCustody({
    destination: true,
    corridor: true,
    locality: twoFactLocality(),
  }).then(bindTravelHost);
  counted = await countedAt(5);
  earned = await recognise(cloneSetup(base));
  away = await sentOff(earned);
  for (const at of [3, 7, 10]) {
    ready[at] = await recognise(await countedAt(at));
    gone[at] = await sentOff(ready[at]!);
  }
}, 900_000);

/** The real phone service over a copy of a strict setup. */
async function service(
  s: StrictSetup,
  over: Partial<PhoneConfig> = {},
  left?: (config: PhoneConfig) => void,
  link?: Parameters<typeof run>[2],
  ledgerFs?: FsOps,
  campaignFs?: FsOps,
) {
  const config = await chatConfig({
    campaignDir: s.dirs.campaignDir,
    campaignId: s.campaignId,
    operatorDir: s.dirs.operatorDir,
    setupDir: join(s.dirs.operatorDir, "phone-setup"),
    scenarioFile: join(s.dirs.operatorDir, "no-scenario.json"),
    refereeHostIds: [HOST_ID],
    playerViewHostId: null,
    ...over,
  });
  left?.(config);
  const slot: Slot = {
    config,
    root: dirname(s.dirs.campaignDir),
    campaignDir: s.dirs.campaignDir,
    operatorDir: s.dirs.operatorDir,
    base: `http://127.0.0.1:${config.port}`,
  };
  const deps =
    ledgerFs || campaignFs
      ? {
          runCli: (argv: readonly string[], env: CliEnvironment) =>
            runCli(argv, {
              ...env,
              ...(ledgerFs ? { ledgerFs } : {}),
              ...(campaignFs ? { campaignFs } : {}),
            }),
        }
      : {};
  return { ...(await run(slot, deps, link)), config };
}
type Chat = Awaited<ReturnType<typeof service>>["chat"];
const toolNames = async (chat: Chat) =>
  ((await chat.rpc("tools/list")).json.result.tools as { name: string }[]).map((t) => t.name);
type ChatReport = {
  run_id: string;
  state: string;
  next_after: number;
  engine_report: string[];
  exit_code: number | null;
  outcome?: string;
};
const report = (data: ChatReport) => data.engine_report.join("\n");

/** Read from the start of this run. Each response only reports lines after its cursor. */
async function followReport(chat: Chat, runId: string): Promise<ChatReport> {
  const lines: string[] = [];
  let after = 0;
  for (let i = 0; i < 12; i++) {
    const response = await chat.call("await_action", { run_id: runId, after, wait_seconds: 10 });
    expect(response.isError, response.text).toBe(false);
    const batch = response.data as ChatReport;
    expect(batch.run_id).toBe(runId);
    lines.push(...batch.engine_report);
    if (batch.state === "FINISHED") return { ...batch, engine_report: lines };
    after = batch.next_after;
  }
  throw new Error(`Chat action ${runId} did not finish after 12 await_action calls`);
}

/** One chat tool, followed to the end of its run. */
async function byChat(chat: Chat, tool: string, args: Record<string, unknown> = {}) {
  const started = await chat.call(tool, args);
  expect(started.isError, started.text).toBe(false);
  return followReport(chat, started.data.run_id);
}
/** The record the phone service writes before it starts a command: what a killed process leaves behind. */
const leftByAKilledPhone =
  (command: string, options: Record<string, string>) => (config: PhoneConfig) =>
    expect(
      writePending(config, {
        format: "immortalis-chat-pending-operation",
        format_version: 1,
        campaign_id: config.campaignId,
        run_id: lastRequest(),
        command,
        options,
        dispatched_at: 1,
        state: "DISPATCHED",
        blocker: null,
        identity: null,
        collection: null,
        setup: null,
      }),
    ).toBe(true);

// -- the cases ----------------------------------------------------------------------------------------------------------------

describe("the phone can take back a writer lock it gave up", () => {
  it.each(["remove LOCK", "create claim", "publish claim"] as const)(
    "recovers a finished arrival when release fails to %s",
    async (fault) => {
      const s = cloneSetup(away);
      const lock = join(s.dirs.campaignDir, "LOCK");
      let failures = 0;
      const fs: FsOps = {
        ...nodeFs,
        remove: async (path) => {
          if (fault === "remove LOCK" && path === lock && failures < 2) {
            failures++;
            throw new Error("injected LOCK removal failure");
          }
          await nodeFs.remove(path);
        },
        createExclusive: async (path, text) => {
          const fail = fault !== "remove LOCK" && path.startsWith(`${lock}.claim.`) && !failures;
          if (fail) failures++;
          if (fail && fault === "create claim") throw new Error("injected claim creation failure");
          await nodeFs.createExclusive(path, text);
          if (fail) throw new Error("injected loss of claim creation report");
        },
      };
      const r = await service(s, { chatWait: true }, undefined, undefined, undefined, fs);
      try {
        const first = await byChat(r.chat, "finish_journey");
        expect(first.outcome).toBe("UNCERTAIN");
        expect(failures).toBe(1);
        expect(existsSync(lock)).toBe(true);
        if (fault === "remove LOCK") {
          const early = await byChat(r.chat, "reconcile_last_action");
          expect(report(early)).toContain("LOCKED");
        }
        const recovered = await byChat(r.chat, "reconcile_last_action");
        expect(report(recovered)).toContain("STATUS ARRIVE_COMPLETED");
        const waited = await byChat(r.chat, "wait", { amount: 2, unit: "seconds", clock: 7 });
        expect(report(waited)).toContain("STATUS WAIT_COMPLETED");
      } finally {
        await r.app.close();
      }
      expect(await clockOf(s)).toBe(9);
    },
  );

  it("recovers from a lost LOCK creation report and refuses other nonces", async () => {
    const s = cloneSetup(earned);
    const lock = join(s.dirs.campaignDir, "LOCK");
    let loseReport = true;
    const fs: FsOps = {
      ...nodeFs,
      createExclusive: async (path, text) => {
        await nodeFs.createExclusive(path, text);
        if (path === lock && loseReport) {
          loseReport = false;
          throw new Error("injected loss of LOCK creation report");
        }
      },
    };
    const r = await service(s, { chatWait: true }, undefined, undefined, undefined, fs);
    const wait = { amount: 2, unit: "seconds", clock: 0 };
    try {
      expect(report(await byChat(r.chat, "wait", wait))).toContain("LOCKED");
      expect(loseReport).toBe(false);
      const abandoned = readFileSync(lock, "utf8");
      const unknown = `${JSON.stringify({ ...JSON.parse(abandoned), nonce: randomUUID() })}\n`;
      writeFileSync(lock, unknown);
      expect((await r.chat.call("wait", wait)).isError).toBe(true);
      expect(readFileSync(lock, "utf8")).toBe(unknown);
      writeFileSync(lock, abandoned);
      expect(report(await byChat(r.chat, "wait", wait))).toContain("STATUS WAIT_COMPLETED");

      const open = await openSetup(s);
      try {
        const owned = readFileSync(lock, "utf8");
        expect((await r.chat.call("wait", { ...wait, clock: 2 })).isError).toBe(true);
        expect(readFileSync(lock, "utf8")).toBe(owned);
      } finally {
        await open.close();
      }
    } finally {
      await r.app.close();
    }
    expect(await clockOf(s)).toBe(2);
  });
});

describe("cases 1 and 2: set off, then finish: one arrival, as the console's advance makes it", () => {
  it("one chat request sets off and the next brings the character in, naming the place", async () => {
    const s = cloneSetup(earned);
    const name = await placeName(s);
    const r = await service(s);
    try {
      expect(await toolNames(r.chat)).toContain("finish_journey");
      const started = await r.chat.call("go_to_known_place", { words: WORDS });
      expect(started.isError, started.text).toBe(false);
      await vi.waitFor(async () => expect(await answerTravel(s)).toBe(true), {
        timeout: 60_000,
        interval: 20,
      });
      expect(report(await followReport(r.chat, started.data.run_id))).toContain(
        "STATUS RELOCATION_COMMITTED",
      );
      const underWay = (await r.chat.call("play_status")).data as any;
      expect(underWay.next).toContain("finish_journey");
      expect(underWay.next).not.toMatch(/\d/);
      const done = await byChat(r.chat, "finish_journey");
      expect(report(done)).toContain("STATUS ARRIVE_COMPLETED");
      expect(report(done)).toContain(
        `the character has arrived at ${name}. The journey took 7 seconds. The clock now reads 7 seconds.`,
      );
      expect((await r.chat.call("play_status")).data).not.toHaveProperty("play.journey");
    } finally {
      await r.app.close();
    }
    expect([await clockOf(s), await phase(s)]).toEqual([7, "DESTINATION_COMMITTED"]);
    expect(await read(s, (c) => c.verify())).toEqual([]);
    expect(await scheduled(s)).toEqual([]);
  });

  it("leaves the world as the console's advance leaves it", async () => {
    const [chat, console_] = [cloneSetup(away), cloneSetup(away)];
    expect((await finish(chat)).status).toBe("ARRIVE_COMPLETED");
    expect(await atConsole(console_, "advance")).toContain("STATUS ADVANCE_COMMITTED");
    expect(await world(chat)).toEqual(await world(console_));
  });

  it.each([3, 7, 10])("a count at second %i: the same result as the console", async (at) => {
    const [chat, console_] = [cloneSetup(gone[at]!), cloneSetup(gone[at]!)];
    const count = await countOf(chat);
    expect((await finish(chat)).status).toBe("ARRIVE_COMPLETED");
    expect(await atConsole(console_, "advance")).toContain("STATUS ADVANCE_COMMITTED");
    expect(await world(chat)).toEqual(await world(console_));
    expect([await clockOf(chat), await phase(chat)]).toEqual([7, "DESTINATION_COMMITTED"]);
    const left = (await scheduled(chat)).filter((e) => e.object_id === count);
    expect(left.map((e) => e.at.value)).toEqual(at === 10 ? [10] : []);
  });
});

describe("case 3: anything else due by the arrival, or committed and not yet scheduled, refuses", () => {
  const refused = async (s: StrictSetup, opened: (session: LocalOperatorSession) => void) => {
    const before = journal(s);
    const held = intents(s).length;
    // the rule's own verdict, so that a refusal by the engine further on cannot stand in for it
    const session = await sessionOf(s);
    try {
      opened(session);
      expect(judgeArrival(session.campaign, PC_ID)).toEqual({ bar: "ARRIVE_NOT_POSSIBLE" });
    } finally {
      await session.close();
    }
    const out = await finish(s, { opened });
    expect([out.status, out.message]).toEqual(["ARRIVE_NOT_POSSIBLE", HIDDEN]);
    expect(journal(s)).toBe(before);
    expect(intents(s)).toHaveLength(held);
  };

  it.each([3, 7])(
    "something else due at second %i, up to the arrival's own instant",
    async (at) => {
      const s = cloneSetup(gone[at]!);
      await refused(s, reading(temporalObjectKey(await countOf(s)), oddStep));
    },
  );

  it("what is due after the arrival does not matter, and stays scheduled", async () => {
    const s = cloneSetup(gone[10]!);
    const count = await countOf(s);
    const out = await finish(s, { opened: reading(temporalObjectKey(count), oddStep) });
    expect(out.status).toBe("ARRIVE_COMPLETED");
    expect(await scheduled(s)).toMatchObject([{ object_id: count, at: { value: 10 } }]);
  });

  it("a time that cannot be compared with the arrival", async () => {
    await read(away, (c) => {
      const journey = { journey: JOURNEY };
      expect(nothingHidden(c, { ...journey, until: { unit: "seconds", value: 7 } })).toBe(true);
      expect(nothingHidden(c, { ...journey, until: { unit: "days", value: 7 } })).toBe(false);
    });
  });

  it("a first dispatch committed and not yet scheduled, at any distance", async () => {
    await refused(
      cloneSetup(away),
      reading(LOGISTICS_FREIGHT_DISPATCH_ENROLLMENT_KEY, () => ({
        request_id: "freight-request",
        transfer: { fact_key: "logistics/transfer/x", transfer_id: "transfer-x" },
        directive_use_id: "directive-use-x",
        delivery: { boundary_id: "delivery-x", at: { unit: "seconds", value: 10_000 } },
        dispatched_at: { unit: "seconds", value: 0 },
      })),
    );
  });

  it.each(["pending", "registered"] as const)(
    "a real sunset beyond the arrival, left %s",
    async (setup) => {
      const dirs = copyCampaign(await gipSunsetPcTemplate(SUNSET_LATER, setup));
      const session = await openSession(dirs);
      try {
        const ctx = () => ctxOf(session, scriptedTerminal("confirm"));
        expect((await relocate(ctx(), RELOCATE_INPUT)).status).toBe("RELOCATION_COMMITTED");
        const head = session.campaign.store.head().revision;
        const out = await finishJourney(ctx());
        if (setup === "pending") {
          expect(out.status).toBe("ARRIVE_NOT_POSSIBLE");
          expect(session.campaign.store.head().revision).toBe(head);
        } else expect(out.status).toBe("ARRIVE_COMPLETED");
      } finally {
        await session.close();
      }
    },
  );
});

describe("case 4: a look-alike of the character's own journey is refused", () => {
  it.each([
    [
      "another character's process",
      (o: any) => ({ ...o, owning_ref: { ...o.owning_ref, process_id: "pc-move-process:x" } }),
    ],
    [
      "an altered owner",
      (o: any) => ({ ...o, owning_ref: { ...o.owning_ref, owner: "population" } }),
    ],
    [
      "an altered end",
      (o: any) => ({
        ...o,
        next_boundary: { ...o.next_boundary, at: { unit: "seconds", value: 6 } },
      }),
    ],
    ["an altered step", (o: any) => ({ ...o, dependencies: o.dependencies.slice(0, 2) })],
  ])("%s", async (_label, alter) => {
    const session = await sessionOf(cloneSetup(away));
    try {
      expect(judgeArrival(session.campaign, PC_ID)).toHaveProperty("journey");
      reading(temporalObjectKey(JOURNEY), alter)(session);
      expect(judgeArrival(session.campaign, PC_ID)).toEqual({ bar: "ARRIVE_NOT_POSSIBLE" });
    } finally {
      await session.close();
    }
  });

  it("another journey beside it, due before the arrival", async () => {
    const session = await sessionOf(cloneSetup(away));
    try {
      anotherJourney(5)(session);
      expect(judgeArrival(session.campaign, PC_ID)).toEqual({ bar: "ARRIVE_NOT_POSSIBLE" });
    } finally {
      await session.close();
    }
  });
});

describe("case 5: nobody sets off on a journey that chat could not finish", () => {
  it.each([3, 7])("something else due at second %i keeps the character home", async (at) => {
    const s = cloneSetup(ready[at]!);
    const count = await countOf(s);
    const before = journal(s);
    const out = await setOff(s, { opened: reading(temporalObjectKey(count), oddStep) });
    expect(out.status).toBe("TRAVEL_REFUSED");
    expect(await noteOf(s)).toBe(NOTE);
    expect([journal(s), intents(s)]).toEqual([before, []]);
    // the same words set off once it is gone, with no second question
    expect((await setOff(s)).status).toBe("RELOCATION_COMMITTED");
    expect(questionsAsked(s)).toBe(1);
  });

  it("something due after the arrival does not", async () => {
    const s = cloneSetup(ready[10]!);
    const out = await setOff(s, {
      opened: reading(temporalObjectKey(await countOf(s)), oddStep),
    });
    expect(out.status).toBe("RELOCATION_COMMITTED");
  });

  it("it is looked for again after the game master's answer", async () => {
    const s = cloneSetup(ready[3]!);
    const count = await countOf(s);
    const before = journal(s);
    let there = false;
    const out = await setOff(s, {
      opened: reading(temporalObjectKey(count), (o) => (there ? oddStep(o) : o)),
      asked: () => {
        there = true;
      },
    });
    expect(out.status).toBe("TRAVEL_REFUSED");
    expect([journal(s), intents(s)]).toEqual([before, []]);
  });

  it("and before a kept journey's first commit: the record is dropped", async () => {
    const s = cloneSetup(ready[3]!);
    const count = await countOf(s);
    const before = journal(s);
    const kept = await setOff(s, { session: { campaignFs: failingAppend(1) } });
    expect(kept.status).toBe("RELOCATION_OUTCOME_UNKNOWN");
    const session = await sessionOf(s);
    try {
      reading(temporalObjectKey(count), oddStep)(session);
      const travelExchange = { ...exchangeOf(s), polls: 1, pollMs: 5 };
      const out = await reconcile({ session, terminal: silent, travelExchange });
      expect(out.map((o) => o.status)).toEqual(["TRAVEL_REFUSED"]);
    } finally {
      await session.close();
    }
    expect([journal(s), intents(s)]).toEqual([before, []]);
    expect(await noteOf(s)).toBe(NOTE);
  });
});

describe("case 6: the reasons, in the brief's order", () => {
  it("has not set off", async () => {
    const s = cloneSetup(earned);
    const before = journal(s);
    expect(await finish(s)).toEqual({
      status: "ARRIVE_NOT_SET_OFF",
      message: "the character has not set off; nothing was changed",
    });
    expect(journal(s)).toBe(before);
  });

  it("an earlier choice first of all, and already arrived after it", async () => {
    const s = cloneSetup(away);
    const name = await placeName(s);
    expect((await finish(s, { session: { campaignFs: failingAppend(1) } })).status).toBe(
      "ADVANCE_OUTCOME_UNKNOWN",
    );
    expect((await finish(s)).status).toBe("RECONCILIATION_REQUIRED");
    expect(await reconcileNow(s)).toEqual(["ARRIVE_COMPLETED"]);
    const before = journal(s);
    expect(await finish(s)).toEqual({
      status: "ARRIVE_ALREADY",
      message: `the character has already arrived at ${name}. No time passed on this request`,
    });
    expect([journal(s), await clockOf(s)]).toEqual([before, 7]);
  });

  it("a remainder that belongs to a wait, before anything that shows the clock", async () => {
    const s = cloneSetup(counted);
    const spoilCount = (session: LocalOperatorSession) =>
      overStore(
        session,
        "commit",
        (target) => (group: any) =>
          target.commit(
            group.owner === "population"
              ? {
                  ...group,
                  writes: group.writes.map((w: any) => ({
                    ...w,
                    value: { ...w.value, spoiled: true },
                  })),
                }
              : group,
          ),
      );
    const session = await sessionOf(s);
    try {
      spoilCount(session);
      const input = { amount: 100, unit: "seconds", clock: 0 };
      const ordinaryAction = capability(s, "wait", input);
      const held = await chatWait({ session, terminal: silent, ordinaryAction }, input);
      expect(held.status).toBe("WAIT_TIME_UNFINISHED");
    } finally {
      await session.close();
    }
    const before = journal(s);
    // the character has not set off either, and that is not what is said
    const out = await finish(s);
    expect(out.status).toBe("ARRIVE_TIME_UNFINISHED");
    expect(journal(s)).toBe(before);
  });
});

/** The three closing steps of a journey, and whether the character has arrived when that one fails. */
const STEPS = [
  ["the delivery", logisticsDeliveryKey(WORLD_ID, PC_ID), false],
  ["the destination's commit", worldEntityTransitionKey(WORLD_ID, PC_ID), false],
  ["the retirement", logisticsTransferKey(WORLD_ID, PC_ID), true],
] as const;

describe("case 7: a journey that stopped part-way is taken up again, and arrives once", () => {
  it.each(STEPS)("%s fails", async (_label, key, there) => {
    const s = cloneSetup(away);
    const name = await placeName(s);
    const first = await finish(s, { opened: refuseWriteOf(key) });
    expect(first.status).toBe(there ? "ARRIVE_LAST_STEP_OPEN" : "ARRIVE_NOT_FINISHED");
    if (there) expect(first.message).toContain(`has arrived at ${name}, and one last step`);
    else expect(first.message).not.toContain("arrived");
    // something due by the arrival still refuses the second go
    const before = journal(s);
    expect((await finish(s, { opened: anotherJourney(7) })).status).toBe("ARRIVE_NOT_POSSIBLE");
    expect(journal(s)).toBe(before);
    expect((await waitOnce(s, 1)).status).toBe("WAIT_TIME_UNFINISHED");
    const second = await finish(s);
    expect(second.status).toBe("ARRIVE_COMPLETED");
    expect(second.message).toContain("The journey took 7 seconds. The clock now reads 7 seconds");
    expect([await clockOf(s), await phase(s)]).toEqual([7, "DESTINATION_COMMITTED"]);
    expect((await waitOnce(s, 1)).status).toBe("WAIT_COMPLETED");
  });

  it("arrived with the last step open, an altered journey item is still refused", async () => {
    const s = cloneSetup(away);
    const retirement = refuseWriteOf(logisticsTransferKey(WORLD_ID, PC_ID));
    expect((await finish(s, { opened: retirement })).status).toBe("ARRIVE_LAST_STEP_OPEN");
    const session = await sessionOf(s);
    try {
      expect(session.campaign.pcCurrentLocus(PC_ID)!.phase).toBe(
        "DESTINATION_COMMITTED_RETIREMENT_PENDING",
      );
      expect(judgeArrival(session.campaign, PC_ID)).toHaveProperty("journey");
      // only the comparison of the whole item with the engine's own catches this
      reading(temporalObjectKey(JOURNEY), (o) => ({
        ...o,
        dependencies: o.dependencies.slice(0, 2),
      }))(session);
      expect(judgeArrival(session.campaign, PC_ID)).toEqual({ bar: "ARRIVE_NOT_POSSIBLE" });
    } finally {
      await session.close();
    }
  });

  it.each(STEPS)("the readouts while %s is open hold no number", async (_label, key, there) => {
    const s = cloneSetup(away);
    await finish(s, { opened: refuseWriteOf(key) });
    const r = await service(s);
    try {
      const seen = (await r.chat.call("play_status")).data as any;
      expect(seen.play).toMatchObject({
        time: null,
        time_unfinished: true,
        journey: there ? "LAST_STEP_OPEN" : "ON_THE_ROAD",
      });
      expect(seen.next).toContain("finish_journey");
      expect(seen.next).not.toMatch(/\d/);
    } finally {
      await r.app.close();
    }
  });
});

describe("case 8: interrupted anywhere, one arrival and never two", () => {
  let whole: string[];
  beforeAll(async () => {
    const s = cloneSetup(away);
    expect((await finish(s)).status).toBe("ARRIVE_COMPLETED");
    whole = await world(s);
  });

  it("recovers an arrival whose reply was lost beside a later console hold", async () => {
    const s = cloneSetup(gone[10]!);
    expect((await finish(s)).status).toBe("ARRIVE_COMPLETED");
    const consoleSession = await sessionOf(s);
    try {
      refuseWriteOf(populationCloseKey(LEDGER_ID))(consoleSession);
      const advanced = await pcTargetAdvance(ctxOf(consoleSession, scriptedTerminal("confirm")), {
        target: { unit: "seconds", value: 12 },
      });
      expect(advanced.status).toBe("PC_TARGET_ADVANCE_COMMITTED");
    } finally {
      await consoleSession.close();
    }
    expect(await phase(s)).toBe("DESTINATION_COMMITTED");
    const name = await placeName(s);
    const r = await service(s, {}, leftByAKilledPhone("finish-journey", {}));
    try {
      const status = (await r.chat.call("play_status")).data;
      expect(status.play).toMatchObject({ time: null, time_unfinished: true });
      expect(status.play).not.toHaveProperty("journey");
      const recovered = await byChat(r.chat, "reconcile_last_action");
      expect(report(recovered)).toContain("STATUS ARRIVE_COMPLETED");
      const message = recovered.engine_report.find((line) => line.includes("has arrived"));
      expect(message).toContain(`the character has arrived at ${name}`);
      expect(message).toContain("operator must finish");
      expect(message).not.toMatch(/last step|journey took|\d/);
    } finally {
      await r.app.close();
    }
  });

  it.each(["before", "after"] as const)("at every journal write, %s it lands", async (when) => {
    let writes = 0;
    for (let n = 1; ; n++) {
      const s = cloneSetup(away);
      let hit = false;
      const session = { campaignFs: failingAppend(n, when, () => (hit = true)) };
      await finish(s, { session });
      if (!hit) break;
      writes += 1;
      await reconcileNow(s);
      expect(["ARRIVE_ALREADY", "ARRIVE_COMPLETED"]).toContain((await finish(s)).status);
      expect((await finish(s)).status).toBe("ARRIVE_ALREADY");
      expect(await world(s)).toEqual(whole);
    }
    expect(writes).toBeGreaterThan(1);
  });

  it.each([1, 2])("at the ledger's write %i, before and after it lands", async (n) => {
    for (const when of ["before", "after"] as const) {
      const s = cloneSetup(away);
      let hit = false;
      const r = await service(
        s,
        {},
        undefined,
        undefined,
        failingLedger(n, when, () => (hit = true)),
      );
      try {
        const first = await byChat(r.chat, "finish_journey");
        expect(first).toMatchObject({ exit_code: 4, outcome: "UNCERTAIN" });
        const told = n === 1 ? "OUTCOME_UNKNOWN" : "ADVANCE_OUTCOME_UNKNOWN";
        expect(report(first)).toContain(`STATUS ${told}\n`);
        expect((await r.chat.call("finish_journey", {})).isError).toBe(true); // held as pending
      } finally {
        await r.app.close();
      }
      expect(hit).toBe(true);
      await reconcileNow(s);
      expect(["ARRIVE_ALREADY", "ARRIVE_COMPLETED"]).toContain((await finish(s)).status);
      expect(await world(s)).toEqual(whole);
    }
  });

  it.each([
    ["a choice of which nothing was written", "ARRIVE_COMPLETED"],
    ["one the console has since finished", "ARRIVE_ALREADY"],
    ["one that no longer passes", "ARRIVE_NOT_POSSIBLE"],
  ])("the phone service settles %s", async (label, status) => {
    const s = cloneSetup(away);
    await finish(s, { session: { campaignFs: failingAppend(1) } });
    if (status === "ARRIVE_ALREADY") {
      const elsewhere = join(s.dirs.operatorDir, "..", "another-operator");
      mkdirSync(elsewhere, { recursive: true, mode: 0o700 });
      expect(await atConsole(s, "advance", ["--operator-dir", elsewhere])).toContain(
        "STATUS ADVANCE_COMMITTED",
      );
    }
    if (status === "ARRIVE_NOT_POSSIBLE")
      spy(vi.spyOn(PcCollectionAdapter.prototype, "hold")).mockReturnValue({
        state: "IN_FLIGHT",
      } as any);
    const r = await service(s, {}, leftByAKilledPhone("finish-journey", {}));
    try {
      const settled = await byChat(r.chat, "reconcile_last_action");
      expect(report(settled), label).toContain(`STATUS ${status}`);
      expect(settled.outcome).not.toBe("UNCERTAIN");
      for (const id of [PC_ID, NEW_LOCUS_ID, JOURNEY]) expect(report(settled)).not.toContain(id);
      // on this route, the finish's own interrupted run, the next write is accepted (issue #255 is about another route)
      await byChat(r.chat, "finish_journey");
    } finally {
      await r.app.close();
    }
    expect(intents(s).filter((i) => i.status === "CONFIRMED")).toEqual([]);
  });
});

describe("case 9: only the player's one request, with no argument", () => {
  it("takes no argument, and a referee is not offered it", async () => {
    const s = cloneSetup(away);
    const before = journal(s);
    const r = await service(s);
    try {
      for (const bad of [{ time: 7 }, { words: WORDS }])
        expect((await r.chat.call("finish_journey", bad)).isError).toBe(true);
    } finally {
      await r.app.close();
    }
    const referee = await service(s, {}, undefined, { scope: "referee", referee: REFEREE });
    try {
      expect(await toolNames(referee.chat).catch(() => [])).not.toContain("finish_journey");
    } finally {
      await referee.app.close();
    }
    expect(journal(s)).toBe(before);
  });

  it("the one-use capability is good for that request, that client and that once", async () => {
    const s = cloneSetup(away);
    const before = journal(s);
    const session = await sessionOf(s);
    try {
      const once = capability(s, "finish-journey", {});
      for (const ordinaryAction of [
        capability(s, "finish-journey", {}, { client: "" }),
        capability(s, "finish-journey", {}, { grant: "" }),
        capability(s, "travel", { words: WORDS }),
        capability(s, "finish-journey", { place: NEW_LOCUS_ID }),
      ])
        expect((await finishJourney({ session, terminal: silent, ordinaryAction })).status).toBe(
          "DECLINED",
        );
      expect(journal(s)).toBe(before);
      const ctx = { session, terminal: silent, ordinaryAction: once };
      expect((await finishJourney(ctx)).status).toBe("ARRIVE_COMPLETED");
      expect((await finishJourney(ctx)).status).toBe("ARRIVE_ALREADY");
    } finally {
      await session.close();
    }
  });
});

describe("case 11: offered exactly where setting off is", () => {
  it("a deployment that does not list the travel host has neither tool nor command", async () => {
    const s = cloneSetup(away);
    const r = await service(s, { refereeHostIds: [] });
    try {
      const names = await toolNames(r.chat);
      expect(names).not.toContain("go_to_known_place");
      expect(names).not.toContain("finish_journey");
      expect((await r.chat.call("finish_journey", {})).json.error.message).toBe("unknown tool");
      expect((await r.chat.call("play_status")).data).not.toHaveProperty("play.journey");
    } finally {
      await r.app.close();
    }
    const request = { command: "finish-journey" };
    expect(buildPlayerCommand(r.config, request)).toMatchObject({ ok: false });
    expect(buildPlayerCommand({ ...r.config, refereeHostIds: [HOST_ID] }, request)).toMatchObject({
      ok: true,
    });
  });
});

describe("case 12: the console beside this record, unresolved and finished", () => {
  const where = (command: string) =>
    command === "pc-target-advance" ? ["--target-unit", "seconds", "--target-value", "9"] : [];

  it("waits for reconcile, then carries on as before", async () => {
    const s = cloneSetup(away);
    await finish(s, { session: { campaignFs: failingAppend(1) } });
    for (const command of ["advance", "finish-journey", "pc-target-advance"])
      expect(await atConsole(s, command, where(command))).toContain(
        "STATUS RECONCILIATION_REQUIRED",
      );
    expect(await atConsole(s, "status")).toContain("progression choices: CONFIRMED");
    expect(await atConsole(s, "reconcile")).toContain("STATUS ARRIVE_COMPLETED");
    expect(await atConsole(s, "status")).toContain("progression choices: COMMITTED");
    expect(await atConsole(s, "advance")).toContain("STATUS UNAVAILABLE");
    expect(await atConsole(s, "pc-target-advance", where("pc-target-advance"))).toContain(
      "STATUS PC_TARGET_ADVANCE_COMMITTED",
    );
  });

  it("has its own console command with the usual typed confirmation", async () => {
    const s = cloneSetup(away);
    const before = journal(s);
    const declined = await (async () => {
      const session = await sessionOf(s);
      try {
        return await finishJourney(ctxOf(session, scriptedTerminal("decline")));
      } finally {
        await session.close();
      }
    })();
    expect(declined.status).toBe("DECLINED");
    expect(journal(s)).toBe(before);
    expect(await atConsole(s, "finish-journey")).toContain("STATUS ARRIVE_COMPLETED");
  });

  it("in a version 2 ledger too", async () => {
    const s = cloneSetup(earned);
    const session = { ledgerVersion: 2 as const };
    expect((await setOff(s, { session })).status).toBe("RELOCATION_COMMITTED");
    expect((await finish(s, { session })).status).toBe("ARRIVE_COMPLETED");
    expect((await finish(s, { session })).status).toBe("ARRIVE_ALREADY");
  });
});

describe("case 14: the two leftovers", () => {
  it("an answer that cannot be read is not called malformed, so P1's recognition leaves it to be read again", async () => {
    const s = await setupWithAcquisition({ destination: true, corridor: true });
    await bindPlaceHost(s);
    expect((await produce(s)).status).toBe("REFEREE_PENDING");
    const [pending] = await pendingQuestions(s);
    await must(hostAnswers(s, pending!.task_id, recognized()));
    const answer = join(refereeDir(exchangeOf(s)), "decisions", `${pending!.task_id}.json`);
    const unreadable: FsOps = {
      ...nodeFs,
      readFile: async (path, ...rest) => {
        if (String(path) === answer) throw new Error("EIO");
        return nodeFs.readFile(path, ...rest);
      },
    };
    const refused = await produce(s, { ledgerFs: unreadable });
    expect(JSON.stringify(refused)).toContain("the answer cannot be read");
    expect(existsSync(answer)).toBe(true);
    expect((await produce(s)).status).toBe("RECORDED");
  });

  it("relocate beside a held clock keeps a record that says it was committed", async () => {
    const s = cloneSetup(base);
    const session = await sessionOf(s);
    try {
      const destination = { world_id: WORLD_ID, locus_id: NEW_LOCUS_ID };
      const delivery_at = { unit: "seconds", value: 9 };
      const kept = await must(
        session.ledger.record({
          kind: "RELOCATION",
          intent_id: "operator-intent:leftover",
          pc_id: PC_ID,
          choice: { pc_id: PC_ID, destination, authored_under: { ...PLAYER_CHOICE_AUTHORITY } },
          delivery_at,
          publication: RELOCATION_MATERIAL,
        }),
      );
      await must(session.ledger.markCommitted(kept.intent_id));
      stubRemainder();
      const out = await relocate(ctxOf(session, scriptedTerminal("confirm")), {
        destination,
        delivery_at,
      });
      expect(out.status).toBe("STALE_INTENT");
      expect(session.ledger.relocation()?.status).toBe("COMMITTED");
    } finally {
      await session.close();
    }
  });
});

// the order's added repair (not in the brief): a kept wait that the gateway refuses
describe("a kept wait that is refused is answered as a fresh one would be", () => {
  /** A wait interrupted before the `n`th append, and the clock then taken past its target by a session with its own ledger. */
  async function keptWait(n: number) {
    const s = cloneSetup(counted);
    expect((await waitOnce(s, 7, { campaignFs: failingAppend(n) })).status).toBe(
      "PC_TARGET_ADVANCE_OUTCOME_UNKNOWN",
    );
    const elsewhere = join(s.dirs.operatorDir, "..", "another-operator");
    mkdirSync(elsewhere, { recursive: true, mode: 0o700 });
    expect(
      await atConsole(s, "pc-target-advance", [
        "--operator-dir",
        elsewhere,
        "--target-unit",
        "seconds",
        "--target-value",
        "10",
      ]),
    ).toContain("PC_TARGET_ADVANCE_COMMITTED");
    expect(intents(s)).toHaveLength(1);
    return s;
  }
  for (const [label, n] of [
    ["nothing written", 1],
    ["only its opening written", 2],
  ] as const)
    it(`${label}: the journal is unchanged, no record is left, and chat waits again`, async () => {
      const s = await keptWait(n);
      const before = journal(s);
      const r = await service(
        s,
        { chatWait: true },
        leftByAKilledPhone("wait", { amount: "7", unit: "seconds", clock: "0" }),
      );
      try {
        const settled = await byChat(r.chat, "reconcile_last_action");
        expect(report(settled)).toContain("STATUS WAIT_NOT_POSSIBLE");
        expect(journal(s)).toBe(before);
        expect(intents(s)).toEqual([]);
        const next = await byChat(r.chat, "wait", { amount: 2, unit: "seconds", clock: 10 });
        expect(report(next)).toContain("STATUS WAIT_COMPLETED");
      } finally {
        await r.app.close();
      }
      expect(await clockOf(s)).toBe(12);
    });

  it("where the record cannot be dropped, it is still kept and the answer stays as it was", async () => {
    for (const n of [1, 2]) {
      const s = await keptWait(n);
      expect(await reconcileNow(s, { ledgerFs: failingLedger() })).toEqual(["UNAVAILABLE"]);
      expect(intents(s)).toHaveLength(1);
      expect(await reconcileNow(s)).toEqual(["WAIT_NOT_POSSIBLE"]);
    }
  });
});

// added by the order: each names a way out in every state, so that none says which state it is
describe("the three sentences about an open gathering", () => {
  it("collecting, setting off and waiting each name continuing, finishing, stopping and settling", async () => {
    const s = cloneSetup(base);
    const session = await sessionOf(s);
    try {
      spy(vi.spyOn(PcCollectionAdapter.prototype, "hold")).mockReturnValue({
        state: "IN_FLIGHT",
      } as any);
      const ctx = {
        session,
        terminal: silent,
        travelExchange: { ...exchangeOf(s), polls: 1, pollMs: 5 },
      };
      const gathering = {
        source: { world_id: WORLD_ID, source_key: "reeds" },
        reserve_id: "reserve",
        quantity: { amount: 1, unit: "bundle" },
        mechanism_id: "hands",
        basis_id: "basis",
      };
      expect(await collect(ctx, gathering)).toEqual({
        status: "COLLECTION_UNDER_WAY",
        message:
          "a gathering is already under way; continue it, then finish or stop it; if it has lapsed, settle the lapse",
      });
      expect(await goToKnownPlace(ctx, { words: "the flats" })).toEqual({
        status: "TRAVEL_GATHERING_OPEN",
        message:
          "a gathering is open; continue it, then finish or stop it before setting off; if it has lapsed, settle the lapse",
      });
      expect(await chatWait(ctx, { amount: 1, unit: "seconds", clock: 0 })).toEqual({
        status: "WAIT_GATHERING_OPEN",
        message:
          "a gathering is open; continue it, then finish or stop it before any waiting; if it has lapsed, settle the lapse",
      });
    } finally {
      await session.close();
    }
  });
});
