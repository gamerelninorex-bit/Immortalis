/* eslint-disable @typescript-eslint/no-explicit-any -- tests read raw facts and scripted tool answers */
// ARRIVE-CHAT-1: the character finishes a journey from chat (issue #250, brief section 6). The cases are numbered as the brief's.
// MECHANISM ONLY: the game master and the chat host are scripts; no live model read any sentence.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  BoundaryIndexSchema,
  JsonValueSchema,
  type CommitGroup,
  type JournalEntry,
  type OwnerFact,
  LOGISTICS_FREIGHT_DISPATCH_ENROLLMENT_KEY,
  OBSERVATION_PLACEMENT_REF,
  PLAYER_CHARACTER_BINDING_KEY,
  PcMovementCommitmentSchema,
  TemporalObjectSchema,
  REFEREE_OP_OBSERVATION,
  REFEREE_OP_SCENE,
  PLAYER_CHOICE_AUTHORITY,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  accessEventKey,
  accessPacketKey,
  logisticsCommitmentKey,
  logisticsDeliveryKey,
  logisticsObjectId,
  logisticsTransferKey,
  pcCollectionRequestId,
  pcMovementCommitmentKey,
  pcMovementRequestId,
  pcMovementRequestKey,
  popPcOccupancyKey,
  populationCloseKey,
  productionExtractionKey,
  productionReserveKey,
  temporalObjectKey,
  worldEntityTransitionKey,
  worldLocusKey,
  worldSourceConditionKey,
  worldSourceDeliveryKey,
  worldPcLocusCustodyKey,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  CURRENT_OBSERVATION_UNAVAILABLE_MESSAGE,
  PcCollectionAdapter,
  RefereeAdjudicationAdapter,
  nodeFs,
  observationEventId,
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
  observeSurroundings,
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
import { act2V1HistoricalCheck } from "../../packages/engine/src/owners/admission.ts";
import { refereeTaskId } from "../../packages/engine/src/referee/derive.ts";
import {
  WORLD_PC_ARRIVED_VIEWING_RULE,
  WORLD_PC_CURRENT_VIEWING_RULE,
} from "../../packages/engine/src/owners/registry.ts";
import {
  verifySceneIntegrity,
  worldSceneGroupCheck,
} from "../../packages/engine/src/world/scene-custody.ts";
import {
  bindTrustedCurrentPlayerContext,
  readCurrentObservationGlance,
} from "@immortalis/protocol";
import { buildPlayerCommand } from "../../apps/phone/src/commands.ts";
import type { PhoneConfig } from "../../apps/phone/src/config.ts";
import { captureObservation, pendingPath, writePending } from "../../apps/phone/src/recovery.ts";
import { nothingHidden } from "../../packages/operator/src/chat-wait.ts";
import { runPlayerViewBindCli } from "../../packages/operator/src/player-view-mcp.ts";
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
  NEW_SOURCE_KEY,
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
import { GLANCE_REQUEST, PROTOCOL_REFUSAL } from "../support/protocol.ts";
import { BASIS, observationAnswer, verbConsole } from "../support/observation.ts";
import { HOST_ID as LOOK_HOST, startScriptedHost } from "../support/original-pc.ts";
import { SCENE_HOST, bindScene, sceneAnswer, startScene } from "../support/scene.ts";
import { LOCUS_ID, openOrdinary, SOURCE_KEY } from "../support/locality.ts";
import {
  collectAndComplete,
  originalCollectionCampaign,
  SALT,
  SALT_TAU,
} from "../support/pc-collection-original.ts";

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

describe("ARRIVE-LOOK-1: a witnessed destination through the real observation and chat paths", () => {
  const path = "Daylight reaches the bank and there is a clear line of sight to its face.";
  const blindBody = "One ordinary human body; I am permanently blind and have no visual faculty.";
  const darkPath = "The bank is in complete darkness, with no light reaching the face.";
  const blockedPath = "An opaque fixed screen blocks the whole line of sight to the face.";
  const surface = "The exposed face has a broad curved band with a bright white edge.";
  const appearance = "a broad curved band with a bright white edge";
  const refusal = "This observation is not available. Nothing was started.";
  const viewHost = "arrived-look-view";
  let destination: StrictSetup;
  let home: StrictSetup;
  let going: StrictSetup;

  beforeAll(async () => {
    const locality = twoFactLocality();
    locality.locus.constraints.push(
      { aspect: "light", statement: path },
      { aspect: "surface", statement: surface },
    );
    locality.source.access_facts.push({ aspect: "surface", statement: surface });
    const atHome = await strictSetupAtCustody({ destination: true, corridor: true, locality })
      .then(bindTravelHost)
      .then(recognise);
    await bindScene(atHome.dirs.operatorDir, SCENE_HOST, atHome.campaignId);
    home = atHome;
    going = await sentOff(home);
    destination = cloneSetup(going);
    expect((await finish(destination)).status).toBe("ARRIVE_COMPLETED");
  }, 180_000);

  function scenarioConfig(setup: StrictSetup, configured: boolean, travel: boolean) {
    const scenarioFile = join(setup.dirs.operatorDir, "arrived-look-scenario.json");
    if (configured)
      writeFileSync(
        scenarioFile,
        JSON.stringify({
          player_character: PC_ID,
          world: WORLD_ID,
          source: NEW_SOURCE_KEY,
          reserve: "reserve-arrived-look",
          quantity_unit: "handful",
          mechanism: "hand",
          basis: "arrived-look-test",
        }),
        { mode: 0o600 },
      );
    return {
      scenarioFile,
      playerViewHostId: viewHost,
      refereeHostIds: [SCENE_HOST, LOOK_HOST, ...(travel ? [HOST_ID] : [])],
    };
  }

  async function bindView(setup: StrictSetup) {
    expect(
      await runPlayerViewBindCli(
        [
          "--campaign",
          setup.dirs.campaignDir,
          "--campaign-id",
          setup.campaignId,
          "--operator-dir",
          setup.dirs.operatorDir,
          "--host-id",
          viewHost,
        ],
        { out: () => undefined },
      ),
    ).toBe(0);
  }

  function lookHosts(
    setup: StrictSetup,
    condition?: "blind" | "dark" | "blocked",
    arrivalQuote?: string,
    clarifyAppearance = false,
  ) {
    const documents: Record<string, any>[] = [];
    const answers: Record<string, any>[] = [];
    const gm = startScene(setup.dirs.operatorDir, (doc) => {
      if (doc.operation !== REFEREE_OP_SCENE) return null;
      documents.push(doc);
      return sceneAnswer(doc, condition === "blind" ? { vetoes: /permanently blind/ } : {});
    });
    const perception = startScriptedHost(
      setup.dirs,
      (doc) => {
        if (doc.operation !== REFEREE_OP_OBSERVATION) return null;
        documents.push(doc);
        const { context } = doc;
        if (!context.arrival) return observationAnswer(doc);
        const arrivalRef = "arrival.record";
        const body = context.pc.find((fact: any) => /ordinary human body/i.test(fact.text));
        const pathText =
          condition === "dark" ? darkPath : condition === "blocked" ? blockedPath : path;
        const link = context.facts.find((fact: any) => fact.text.endsWith(pathText));
        const target =
          context.facts.find(
            (fact: any) => fact.from === "source" && fact.text.endsWith(surface),
          ) ?? context.facts.find((fact: any) => fact.text.endsWith(surface));
        if (!body || !link || !target || !context.arrival) return null;
        const grounds = {
          grounds: "Scripted judgment of the delivered fact.",
          rule_ids: ["F014D-6"],
        };
        const world = (fact: any) => ({
          from: "WORLD_FACT",
          ref: fact.fact_id,
          evidence_quote: fact.text,
        });
        const answer = {
          task_id: doc.task_id,
          faculty: {
            ...grounds,
            state: "ESTABLISHED",
            premises: [
              {
                from: "PC_STATEMENT",
                ref: body.item_id,
                evidence_quote: "ordinary, fully functioning colour vision",
              },
            ],
          },
          position: {
            ...grounds,
            state: arrivalQuote ? "ESTABLISHED" : "NOT_ESTABLISHED",
            premises: arrivalQuote
              ? [{ from: "ARRIVAL_RECORD", ref: arrivalRef, evidence_quote: arrivalQuote }]
              : [],
          },
          path: {
            ...grounds,
            state:
              condition === "dark"
                ? "NOT_ESTABLISHED"
                : condition === "blocked"
                  ? "BLOCKED"
                  : "OPEN",
            premises: [world(link)],
          },
          payload:
            !condition && (!clarifyAppearance || doc.previous_reading_feedback)
              ? {
                  source_fact_id: target.fact_id,
                  referent: "the band",
                  content: appearance,
                  basis: [world(target)],
                }
              : null,
          assessments: context.facts.map((fact: any) => ({
            ...grounds,
            fact_id: fact.fact_id,
            relation: "NOT_RELEVANT",
            evidence_quote: null,
          })),
          unresolved_forks: [],
        };
        answers.push(answer);
        if (clarifyAppearance && doc.previous_reading_feedback) {
          const perception: Partial<typeof answer> = { ...answer };
          delete perception.position;
          return perception;
        }
        return answer;
      },
      LOOK_HOST,
      null,
    );
    return {
      gm,
      perception,
      documents,
      answers,
      stop: () => Promise.all([gm.stop(), perception.stop()]),
    };
  }

  function unbindTravel(setup: StrictSetup) {
    const bindingsFile = join(refereeDir(exchangeOf(setup)), "config.json");
    const bindings = JSON.parse(readFileSync(bindingsFile, "utf8"));
    bindings.hosts = bindings.hosts.filter((host: { host_id: string }) => host.host_id !== HOST_ID);
    writeFileSync(bindingsFile, JSON.stringify(bindings));
  }

  it.each([false, true])(
    "T8 refuses before dispatch on both chat routes (scenario configured: %s)",
    async (configured) => {
      const setup = cloneSetup(destination);
      const hosts = lookHosts(setup);
      const r = await service(setup, scenarioConfig(setup, configured, false));
      try {
        const before = journal(setup);
        expect(await r.chat.call("observe_surroundings")).toMatchObject({
          isError: true,
          text: refusal,
        });
        expect(existsSync(pendingPath(r.config))).toBe(false);
        expect(journal(setup)).toBe(before);
        expect(hosts.documents).toEqual([]);
      } finally {
        await r.app.close();
        await hosts.stop();
      }
    },
  );

  it("T8: the operator gives the old refusal if the travel host is absent", async () => {
    const setup = cloneSetup(destination);
    unbindTravel(setup);
    const hosts = lookHosts(setup);
    const look = (held: StrictSetup) =>
      observeSurroundings({
        ...held.dirs,
        campaignId: held.campaignId,
        pcId: PC_ID,
        terminal: silent,
        refereePollMs: 5,
        refereePolls: 1000,
      });
    try {
      const before = journal(setup);
      const oldRefusal = await look(going);
      expect(oldRefusal).toMatchObject({
        status: "OBSERVATION_NOT_AVAILABLE",
        details: ["the current observation is not available"],
      });
      expect(await look(setup)).toEqual(oldRefusal);
      expect(journal(setup)).toBe(before);
      expect(hosts.documents).toEqual([]);
    } finally {
      await hosts.stop();
    }
  });

  it("T7 and T8: chat looks once, verifies on reopen, and recovers the original identity after travel is unlisted", async () => {
    const setup = cloneSetup(destination);
    await bindView(setup);
    const hosts = lookHosts(setup, undefined, undefined, true);
    const config = scenarioConfig(setup, true, true);
    const r = await service(setup, config);
    try {
      const identity = await captureObservation(r.config, PC_ID);
      expect(identity).not.toBeNull();
      const output = await byChat(r.chat, "observe_surroundings");
      expect(report(output)).toContain("STATUS OBSERVATION_RECEIVED");
      expect(hosts.gm.answered).toHaveLength(1);
      expect(hosts.perception.answered).toHaveLength(2);
      expect(hosts.documents).toHaveLength(3);
      expect(
        hosts.documents.every(
          (doc) =>
            doc.context.arrival ===
            "The character has finished its journey and is now at this place.",
        ),
      ).toBe(true);
      expect(hosts.documents[1]?.response_shape).not.toHaveProperty("position");
      expect(hosts.documents[2]?.previous_reading_feedback).toMatch(/^What does the character see/);
      for (const doc of hosts.documents) {
        expect(doc.context).not.toHaveProperty("statement");
        expect(doc.premise_kinds).not.toHaveProperty("PLACEMENT_STATEMENT");
      }
      expect(await clockOf(setup)).toBe(7);
      expect(await read(setup, (c) => c.verify())).toEqual([]);
      expect(
        writePending(r.config, {
          format: "immortalis-chat-pending-operation",
          format_version: 1,
          campaign_id: setup.campaignId,
          run_id: output.run_id,
          command: "observe-surroundings",
          options: { "player-character": PC_ID },
          dispatched_at: 1,
          state: "DISPATCHED",
          blocker: null,
          identity,
          collection: null,
          setup: null,
        }),
      ).toBe(true);
    } finally {
      await r.app.close();
      await hosts.stop();
    }
    unbindTravel(setup);
    const nextConfig = scenarioConfig(setup, true, false);
    const next = await service(setup, nextConfig);
    try {
      const head = journal(setup);
      const recovered = await byChat(next.chat, "reconcile_last_action");
      expect(report(recovered)).toContain("committed and verified");
      expect(journal(setup)).toBe(head);
      expect(existsSync(pendingPath(next.config))).toBe(false);
      expect(
        JSON.stringify((await next.chat.call("read_current_observation_glance")).data),
      ).toContain(appearance);
    } finally {
      await next.app.close();
    }
  });

  it("section 5: a scoped look with eight references appears in Glance and in a new chat's briefing", async () => {
    const setup = cloneSetup(destination);
    await bindView(setup);
    const hosts = lookHosts(setup);
    try {
      const seen = await observeSurroundings({
        ...setup.dirs,
        campaignId: setup.campaignId,
        pcId: PC_ID,
        sourceKey: NEW_SOURCE_KEY,
        terminal: verbConsole("observe-surroundings"),
        refereePollMs: 5,
        refereePolls: 1000,
      });
      expect(seen.status, JSON.stringify(seen)).toBe("OBSERVATION_RECEIVED");
      expect(
        hosts.documents.find((doc) => doc.operation === REFEREE_OP_OBSERVATION)?.context.refs,
      ).toHaveLength(8);
    } finally {
      await hosts.stop();
    }
    const r = await service(setup, scenarioConfig(setup, true, true));
    try {
      const glance = await r.chat.call("read_current_observation_glance");
      const briefing = await r.chat.call("get_play_context");
      expect(glance.isError, glance.text).toBe(false);
      expect(JSON.stringify(glance.data)).toContain(appearance);
      expect(JSON.stringify(briefing.data)).toContain(appearance);
      expect(await read(setup, (c) => c.verify())).toEqual([]);
    } finally {
      await r.app.close();
    }
  });

  testArrivedControls();

  function testArrivedControls() {
    const look = (setup: StrictSetup) =>
      observeSurroundings({
        ...setup.dirs,
        campaignId: setup.campaignId,
        pcId: PC_ID,
        terminal: verbConsole("observe-surroundings"),
        refereePollMs: 5,
        refereePolls: 1000,
      });

    it("the settled arrived look succeeds without a quotation or a second judgment of position", async () => {
      const setup = cloneSetup(destination);
      const hosts = lookHosts(setup);
      try {
        const result = await look(setup);
        expect(result.status).toBe("OBSERVATION_RECEIVED");
        const question = hosts.documents.find((doc) => doc.operation === REFEREE_OP_OBSERVATION);
        expect(question?.response_shape).not.toHaveProperty("position");
        expect(hosts.answers[0]?.position).toMatchObject({
          state: "NOT_ESTABLISHED",
          premises: [],
        });
      } finally {
        await hosts.stop();
      }
    });

    it("review: a look may quote an exact arrival excerpt, and invented words are refused", async () => {
      const setup = cloneSetup(destination);
      const excerpt = "is now at this place";
      const hosts = lookHosts(setup, undefined, excerpt);
      try {
        expect((await look(setup)).status).toBe("OBSERVATION_RECEIVED");
        await read(setup, (c) => {
          const adapter = new RefereeAdjudicationAdapter(c.store);
          const task = adapter.observationTask({ pc_id: PC_ID, attempt: 0 });
          if (!task.ok) throw new Error(task.error.message);
          const [answer] = hosts.answers;
          const [premise] = answer!.position.premises;
          expect(premise.evidence_quote).toBe(excerpt);
          expect(
            adapter.evaluateObservation(task.value.context, {
              ...answer,
              position: {
                ...answer!.position,
                premises: [{ ...premise, evidence_quote: "is standing on the ridge" }],
              },
            }),
          ).toMatchObject({ ok: false, error: { code: "GROUNDS_UNSUPPORTED" } });
        });
      } finally {
        await hosts.stop();
      }
    });

    it("review: Glance withholds an arrived look when a cited version changes", async () => {
      const setup = cloneSetup(destination);
      const hosts = lookHosts(setup);
      try {
        expect((await look(setup)).status).toBe("OBSERVATION_RECEIVED");
      } finally {
        await hosts.stop();
      }
      await read(setup, (c) => {
        const locus = c.store.getFact(worldLocusKey(WORLD_ID, NEW_LOCUS_ID))!;
        const glance = (current: OwnerFact) =>
          readCurrentObservationGlance(
            bindTrustedCurrentPlayerContext({
              recipient_id: PC_ID,
              view: {
                getFact: (key) => (key === locus.key ? current : c.store.getFact(key)),
                committedGroup: c.store.committedGroup.bind(c.store),
              },
            }),
            GLANCE_REQUEST(),
          );
        expect(glance(locus).ok).toBe(true);
        expect(JSON.stringify(glance({ ...locus, version: locus.version + 1 }))).toBe(
          PROTOCOL_REFUSAL,
        );
      });
    });

    it("T4, T5, T10: only the pinned viewing ruling establishes an arrived position", async () => {
      const setup = cloneSetup(destination);
      const hosts = lookHosts(setup);
      try {
        expect((await look(setup)).status).toBe("OBSERVATION_RECEIVED");
        await read(setup, (c) => {
          const ref = new RefereeAdjudicationAdapter(c.store);
          const current = ref.observationTask({ pc_id: PC_ID, attempt: 0 });
          const bare = ref.observationTask({
            pc_id: PC_ID,
            attempt: 0,
            scene: { viewing: "NONE" },
          });
          if (!current.ok || !bare.ok) throw new Error("Expected both arrived questions to build.");
          const at = current.value;
          const noViewing = bare.value;
          const [answer] = hosts.answers;
          expect(ref.evaluateObservation(at.context, answer).ok).toBe(true);
          const forgedContext = { ...at.context, refs: noViewing.context.refs };
          expect(
            ref.evaluateObservation(forgedContext, {
              ...answer,
              task_id: refereeTaskId(forgedContext),
            }).ok,
          ).toBe(false);
          const staleContext: typeof at.context = {
            ...at.context,
            observed_at: { unit: "seconds", value: 6 },
          };
          expect(
            ref.evaluateObservation(staleContext, {
              ...answer,
              task_id: refereeTaskId(staleContext),
            }).ok,
          ).toBe(false);
          expect(
            ref.evaluateObservation(noViewing.context, {
              ...answer,
              task_id: noViewing.task_id,
              assessments: answer!.assessments.filter((a: any) => a.fact_id !== "viewing.current"),
            }).ok,
          ).toBe(false);
          const original = c.binding()!.value.transition;
          if (original.type !== "ACTIVATION")
            throw new Error("the fixture must have original custody");
          for (const premise of [
            {
              from: "PLACEMENT_STATEMENT",
              ref: OBSERVATION_PLACEMENT_REF,
              evidence_quote: original.basis.statement,
            },
            {
              from: "CURRENT_VIEWING",
              ref: "viewing.current",
              evidence_quote: "I am facing away on the ridge",
            },
          ])
            expect(
              ref.evaluateObservation(at.context, {
                ...answer,
                position: { ...answer!.position, premises: [premise] },
              }).ok,
            ).toBe(false);
          expect(ref.observationTask({ pc_id: PC_ID, attempt: 0, source_key: SOURCE_KEY }).ok).toBe(
            false,
          );

          const origin = c.store.getFact(worldLocusKey(WORLD_ID, LOCUS_ID))!;
          const originSource = c.store.getFact(worldSourceConditionKey(WORLD_ID, SOURCE_KEY))!;
          const arrivedSource = c.store.getFact(worldSourceConditionKey(WORLD_ID, NEW_SOURCE_KEY))!;
          expect(at.context.refs[4]!.version).toBe(origin.version);
          expect(at.context.refs[4]!.fact_key).toBe(worldLocusKey(WORLD_ID, NEW_LOCUS_ID));
          expect(originSource.version).toBe(arrivedSource.version);
          expect(at.context.refs.map((r) => r.fact_key)).not.toContain(originSource.key);

          const { group, state, facts } = viewingCitation(
            setup,
            c,
            WORLD_PC_ARRIVED_VIEWING_RULE,
            WORLD_PC_CURRENT_VIEWING_RULE,
          );
          const schedule = facts.get(temporalObjectKey(JOURNEY))!;
          expect(act2V1HistoricalCheck(group, state)).toBeNull();
          facts.delete(schedule.key);
          expect(act2V1HistoricalCheck(group, state)).toMatchObject({
            message: CURRENT_OBSERVATION_UNAVAILABLE_MESSAGE,
          });
        });
      } finally {
        await hosts.stop();
      }
    });

    it("T3: a real gathering at the origin is not part of the arrived question", async () => {
      const act = "arrive-look-origin-gathering";
      const extraction = pcCollectionRequestId(PC_ID, act);
      const delivery = worldSourceDeliveryKey(WORLD_ID, extraction);
      const { dirs } = await originalCollectionCampaign();
      const gathered = await openOrdinary(dirs.campaignDir);
      const originFacts = new Map<string, OwnerFact>();
      try {
        await collectAndComplete(gathered, act, 3, "tx-arrive-look-origin-gathering", {
          ...BASIS,
          value: BASIS.value + 3 * SALT_TAU,
        });
        for (const key of [
          popPcOccupancyKey(PC_ID),
          productionExtractionKey(extraction),
          productionReserveKey(SALT.reserve),
          worldSourceConditionKey(WORLD_ID, SOURCE_KEY),
          delivery,
        ]) {
          const fact = gathered.store.getFact(key);
          if (!fact) throw new Error(`the completed gathering did not produce ${key}`);
          originFacts.set(key, fact);
        }
      } finally {
        await gathered.close();
      }

      // Overlay the same completed gathering onto both observation views. Settlement and each place
      // come from the real journey. The read-only overlay isolates the locality predicate.
      const asked = (setup: StrictSetup) =>
        read(setup, (c) => {
          const store = new Proxy(c.store, {
            get: (target, property) =>
              property === "getFact"
                ? (key: string) => originFacts.get(key) ?? target.getFact(key)
                : boundMember(target, property),
          });
          const task = new RefereeAdjudicationAdapter(store).observationTask({
            pc_id: PC_ID,
            attempt: 0,
          });
          if (!task.ok) throw new Error(task.error.message);
          return task.value;
        });
      const here = await asked(home);
      const there = await asked(destination);
      expect(here.context.refs.map((ref) => ref.fact_key)).toContain(delivery);
      expect(there.context.refs.map((ref) => ref.fact_key)).not.toContain(delivery);
      expect(there.context.facts.some((fact) => fact.from === "outcome")).toBe(false);
    });

    it("T1: the task and the Glance refuse each missing or unreadable premise after reopen", async () => {
      const setup = cloneSetup(destination);
      const hosts = lookHosts(setup);
      try {
        expect((await look(setup)).status).toBe("OBSERVATION_RECEIVED");
      } finally {
        await hosts.stop();
      }
      const pending = await read(going, (c) => c.store.getFact(temporalObjectKey(JOURNEY))!.value);
      expect(TemporalObjectSchema.parse(pending).next_boundary).not.toBeNull();
      await read(setup, (c) => {
        const glide = (getFact: typeof c.store.getFact) =>
          readCurrentObservationGlance(
            bindTrustedCurrentPlayerContext({
              recipient_id: PC_ID,
              view: { getFact, committedGroup: c.store.committedGroup.bind(c.store) },
            }),
            GLANCE_REQUEST(),
          );
        expect(glide(c.store.getFact.bind(c.store)).ok).toBe(true);
        const keys = [
          PLAYER_CHARACTER_BINDING_KEY,
          worldPcLocusCustodyKey(PC_ID),
          pcMovementCommitmentKey(PC_ID),
          pcMovementRequestKey(PC_ID),
          logisticsCommitmentKey(WORLD_ID, PC_ID),
          logisticsTransferKey(WORLD_ID, PC_ID),
          temporalObjectKey(JOURNEY),
          worldEntityTransitionKey(WORLD_ID, PC_ID),
        ];
        for (const key of keys) {
          const fact = c.store.getFact(key)!;
          const variants: (OwnerFact | undefined)[] = [undefined, { ...fact, value: {} }];
          if (key === temporalObjectKey(JOURNEY)) variants.push({ ...fact, value: pending });
          if (key === pcMovementCommitmentKey(PC_ID)) {
            const value = structuredClone(PcMovementCommitmentSchema.parse(fact.value));
            delete value.basis.corridor_interval;
            variants.push({ ...fact, value: JsonValueSchema.parse(value) });
          }
          for (const changed of variants) {
            const getFact = (wanted: string) =>
              wanted === key ? changed : c.store.getFact(wanted);
            const store = new Proxy(c.store, {
              get: (target, property) =>
                property === "getFact" ? getFact : boundMember(target, property),
            });
            expect(
              new RefereeAdjudicationAdapter(store).observationTask({ pc_id: PC_ID, attempt: 0 })
                .ok,
              key,
            ).toBe(false);
            expect(JSON.stringify(glide(getFact)), key).toBe(PROTOCOL_REFUSAL);
          }
        }
      });
    });

    it("J2: a home look made after committing to leave still opens", async () => {
      const setup = cloneSetup(home);
      const queued = await openSetup(setup);
      try {
        await must(
          queued.commitPcVoluntaryMovement({
            ...RELOCATION_MATERIAL,
            group_id: "arrive-look:choice",
            intent_id: "arrive-look:choice",
            pc_id: PC_ID,
            destination: { world_id: WORLD_ID, locus_id: NEW_LOCUS_ID },
            authored_under: { ...PLAYER_CHOICE_AUTHORITY },
            interval_journey: true,
          } as Parameters<CanonicalCampaign["commitPcVoluntaryMovement"]>[0]),
        );
        expect(queued.pcCurrentLocus(PC_ID)?.phase).toBe("STATIONARY_AT_ORIGIN");
      } finally {
        await queued.close();
      }
      const hosts = lookHosts(setup);
      try {
        expect((await look(setup)).status).toBe("OBSERVATION_RECEIVED");
        await read(setup, (c) => {
          expect(c.verify()).toEqual([]);
          viewingCitation(setup, c, WORLD_PC_CURRENT_VIEWING_RULE, WORLD_PC_ARRIVED_VIEWING_RULE);
        });
      } finally {
        await hosts.stop();
      }
    });

    it.each(["blind", "dark", "blocked"] as const)(
      "T6: the arrived look returns only the existing nothing answer when %s",
      async (condition) => {
        const locality = twoFactLocality();
        locality.locus.constraints.push(
          {
            aspect: "light",
            statement:
              condition === "dark" ? darkPath : condition === "blocked" ? blockedPath : path,
          },
          { aspect: "surface", statement: surface },
        );
        const setup = await strictSetupAtCustody({
          destination: true,
          corridor: true,
          locality,
          ...(condition === "blind" ? { embodiment: blindBody } : {}),
        })
          .then(bindTravelHost)
          .then(recognise)
          .then(sentOff);
        await bindScene(setup.dirs.operatorDir, SCENE_HOST, setup.campaignId);
        expect((await finish(setup)).status).toBe("ARRIVE_COMPLETED");
        const hosts = lookHosts(setup, condition);
        try {
          expect(await look(setup)).toMatchObject({
            status: "OBSERVATION_NOT_ESTABLISHED",
            details: ["nothing was received at this basis"],
          });
          expect(hosts.gm.answered).toHaveLength(1);
          expect(hosts.perception.answered).toHaveLength(condition === "blind" ? 0 : 1);
          await read(setup, (c) => {
            const id = observationEventId(PC_ID, { unit: "seconds", value: 7 });
            expect(c.store.getFact(accessEventKey(id))).toBeUndefined();
            expect(c.verify()).toEqual([]);
          });
        } finally {
          await hosts.stop();
        }
      },
    );

    it("T9: a negative ruling is never reopened by new wording or an unrelated journal write", async () => {
      const setup = cloneSetup(destination);
      const bareTasks: string[] = [];
      const gm = startScene(setup.dirs.operatorDir, (doc) => {
        if (doc.operation !== REFEREE_OP_SCENE) return null;
        const answer = sceneAnswer(doc) as Record<string, any>;
        if (doc.context.request.statement === null) {
          bareTasks.push(doc.task_id);
          answer.viewing.state = "NOT_ESTABLISHED";
          answer.viewing.premises = [];
          answer.viewing.statement = null;
        }
        return answer;
      });
      try {
        const first = await look(setup);
        expect(first.status).toBe("OBSERVATION_NOT_ESTABLISHED");
        const clock = await clockOf(setup);
        const c = await openSetup(setup);
        try {
          await must(
            c.establishLocus({
              group_id: "arrive-look:unrelated",
              intent_id: "arrive-look:unrelated",
              cause: "arrive-look:unrelated",
              basis: "arrive-look-test",
              secrecy: "sealed",
              locus: {
                locus_id: "unrelated-locus",
                designation: "Faraway hills",
                world: { entity_id: WORLD_ID, fact_key: `world/${WORLD_ID}/profile` },
                constraints: [],
              },
            }),
          );
        } finally {
          await c.close();
        }
        const retry = await observeSurroundings({
          ...setup.dirs,
          campaignId: setup.campaignId,
          pcId: PC_ID,
          attention: "look across the bank",
          terminal: verbConsole("observe-surroundings"),
          refereePollMs: 5,
          refereePolls: 1000,
        });
        expect(retry.message).toBe(first.message);
        expect(bareTasks).toHaveLength(1);
        expect(await clockOf(setup)).toBe(clock);
      } finally {
        await gm.stop();
      }
    });

    function writesLookStep(group: CommitGroup, step: string, id: string) {
      return group.writes.some((write) => {
        if (step === "viewing fact") return write.key.includes("/current-viewing/");
        if (step === "earned event") return write.key === accessEventKey(id);
        if (step === "packet") return write.key === accessPacketKey(id, PC_ID);
        const value = write.value as { operation?: string } | null;
        return (
          value?.operation === (step === "scene ruling" ? REFEREE_OP_SCENE : REFEREE_OP_OBSERVATION)
        );
      });
    }

    it.each(["scene ruling", "viewing fact", "perception decision", "earned event"] as const)(
      "T2 and T10: departure at the same instant fences an outstanding %s",
      async (step) => {
        const setup = cloneSetup(home);
        const hosts = lookHosts(setup);
        const at = { unit: "seconds", value: 0 } as const;
        const id = observationEventId(PC_ID, at);
        let outstanding: CommitGroup | undefined;
        const fs: FsOps = {
          ...nodeFs,
          async appendDurable(file, line) {
            const { group } = JSON.parse(line) as JournalEntry;
            if (writesLookStep(group, step, id)) {
              outstanding = group;
              throw new Error("The write did not land.");
            }
            await nodeFs.appendDurable(file, line);
          },
        };
        try {
          const stopped = await observeSurroundings({
            ...setup.dirs,
            campaignId: setup.campaignId,
            pcId: PC_ID,
            terminal: verbConsole("observe-surroundings"),
            refereePollMs: 5,
            refereePolls: 1000,
            campaignFs: fs,
          });
          expect(stopped.status).toBe("CHARACTER_OUTCOME_UNKNOWN");
          if (!outstanding) throw new Error("the expected write was never attempted");
          const group = outstanding;
          expect(
            await read(setup, (c) => act2V1HistoricalCheck(group, c.store.canonicalState!())),
          ).toBeNull();
          expect((await setOff(setup)).status).toBe("RELOCATION_COMMITTED");
          expect(await clockOf(setup)).toBe(0);
          const before = journal(setup);
          const c = await openSetup(setup);
          try {
            expect(act2V1HistoricalCheck(group, c.store.canonicalState!())).toMatchObject({
              message: CURRENT_OBSERVATION_UNAVAILABLE_MESSAGE,
            });
            expect(await c.store.commit(group)).toMatchObject({
              ok: false,
              error: { message: CURRENT_OBSERVATION_UNAVAILABLE_MESSAGE },
            });
            expect(journal(setup)).toBe(before);
          } finally {
            await c.close();
          }
        } finally {
          await hosts.stop();
        }
      },
    );

    it.each([
      "scene ruling",
      "viewing fact",
      "perception decision",
      "earned event",
      "packet",
    ] as const)("T9: recovers one arrived look after losing the %s write reply", async (step) => {
      const setup = cloneSetup(destination);
      const hosts = lookHosts(setup);
      let lost = false;
      const id = observationEventId(PC_ID, { unit: "seconds", value: 7 });
      const fs: FsOps = {
        ...nodeFs,
        async appendDurable(file, line) {
          await nodeFs.appendDurable(file, line);
          if (lost || !line.trim()) return;
          const { group } = JSON.parse(line) as JournalEntry;
          if (writesLookStep(group, step, id)) {
            lost = true;
            throw new Error("Lost journal append reply.");
          }
        },
      };
      try {
        const result = await observeSurroundings({
          ...setup.dirs,
          campaignId: setup.campaignId,
          pcId: PC_ID,
          terminal: verbConsole("observe-surroundings"),
          refereePollMs: 5,
          refereePolls: 1000,
          campaignFs: fs,
        });
        expect(lost).toBe(true);
        expect(result.status).toBe("CHARACTER_OUTCOME_UNKNOWN");
        expect((await look(setup)).status).toBe("OBSERVATION_RECEIVED");
        expect(hosts.gm.answered).toHaveLength(1);
        expect(hosts.perception.answered).toHaveLength(1);
        expect(await read(setup, (c) => c.verify())).toEqual([]);
      } finally {
        await hosts.stop();
      }
    });

    it("J2 and T10: a home look followed by travel and arrival survives strict replay", async () => {
      const setup = cloneSetup(home);
      const hosts = lookHosts(setup);
      try {
        expect((await look(setup)).status).toBe("OBSERVATION_RECEIVED");
        const earlier = await read(setup, (c) =>
          c.store
            .listFacts()
            .filter((f) => f.key.includes("/current-viewing/") || f.key.startsWith("referee/")),
        );
        expect((await setOff(setup)).status).toBe("RELOCATION_COMMITTED");
        expect((await finish(setup)).status).toBe("ARRIVE_COMPLETED");
        expect((await look(setup)).status).toBe("OBSERVATION_RECEIVED");
        expect(await read(setup, (c) => c.verify())).toEqual([]);
        const replayed = await must(
          CanonicalCampaign.open(setup.dirs.campaignDir, {
            audit: true,
            testkitFixtureAdmission: setup.admission(),
          }),
        );
        try {
          expect(replayed.verify()).toEqual([]);
          for (const fact of earlier) expect(replayed.store.getFact(fact.key)).toEqual(fact);
        } finally {
          await replayed.close();
        }
      } finally {
        await hosts.stop();
      }
    });
  }

  function viewingCitation(
    setup: StrictSetup,
    c: CanonicalCampaign,
    expectedCitation: typeof WORLD_PC_ARRIVED_VIEWING_RULE | typeof WORLD_PC_CURRENT_VIEWING_RULE,
    forgedCitation: typeof WORLD_PC_ARRIVED_VIEWING_RULE | typeof WORLD_PC_CURRENT_VIEWING_RULE,
  ) {
    const viewing = c.store.listFacts().find((fact) => fact.key.includes("/current-viewing/"))!;
    expect(viewing.provenance.rule).toEqual(expectedCitation);
    const group = c.store.committedGroup(viewing.provenance.intent_id)!;
    const receipt = c.store.lookupReceipt(viewing.provenance.intent_id)!;
    const facts = new Map<string, OwnerFact>();
    for (const line of journal(setup).trimEnd().split("\n")) {
      const entry = JSON.parse(line) as JournalEntry;
      if (entry.revision >= receipt.revision) break;
      const { group: prior } = entry;
      for (const { expected_version, ...write } of prior.writes)
        facts.set(write.key, {
          ...write,
          version: expected_version + 1,
          provenance: {
            group_id: prior.group_id,
            intent_id: prior.intent_id,
            cause: prior.cause,
            rule: prior.rule,
          },
        });
    }
    const state = { campaign_id: receipt.campaign_id, revision: receipt.revision - 1, facts };
    expect(worldSceneGroupCheck(group, state)).toBeNull();
    expect(worldSceneGroupCheck({ ...group, rule: forgedCitation }, state)).toMatchObject({
      message: "a viewing record carries its own governing citation",
    });
    const forged = new Proxy(c.store, {
      get: (target, key) =>
        key === "listFacts"
          ? () =>
              target.listFacts().map((fact) =>
                fact.key === viewing.key
                  ? {
                      ...fact,
                      provenance: {
                        ...fact.provenance,
                        rule: forgedCitation,
                      },
                    }
                  : fact,
              )
          : boundMember(target, key),
    });
    expect(verifySceneIntegrity(forged)).toContainEqual(
      expect.objectContaining({
        key: viewing.key,
        message: "a scene fact carries its own governing citation",
      }),
    );
    return { group, state, facts };
  }

  function boundMember<T extends object>(target: T, property: PropertyKey) {
    const member: unknown = Reflect.get(target, property);
    return typeof member === "function" ? member.bind(target) : member;
  }
});
