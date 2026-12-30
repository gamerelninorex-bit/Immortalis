/* eslint-disable @typescript-eslint/no-explicit-any -- tests read raw records and scripted tool answers */
// AUDIT-FIX-1 (issue #255): waiting, setting off and finishing a journey, recovered from chat. The parts are numbered as the order's
// six commits. Every case goes through the real phone service to its end, and is read again by a service started afresh.
// MECHANISM ONLY: the game master and the chat host are scripts, and the disk faults and lost replies are injected.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  PLAYER_CHOICE_AUTHORITY,
  PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION,
  TEMPORAL_STATE_KEY,
  logisticsDeliveryKey,
  worldCorridorKey,
} from "@immortalis/contracts";
import { nodeFs, type CanonicalCampaign, type FsOps } from "@immortalis/engine";
import {
  LocalOperatorSession,
  REFEREE_OP_KNOWN_PLACE,
  advance,
  bindHost,
  ledgerFileName,
  pendingTasks,
  relocate,
  runCli,
  secretPath,
  submitDecision,
  type CliEnvironment,
} from "@immortalis/operator";
import {
  bindTrustedConfirmedPcCorridorRelocationContext,
  commitConfirmedPcCorridorRelocation,
} from "@immortalis/protocol";
import {
  captureCollection,
  runCollectionOperation,
} from "../../apps/phone/src/collection-recovery.ts";
import type { PendingOperation } from "../../apps/phone/src/recovery.ts";
import type { PhoneDeps } from "../../apps/phone/src/server.ts";
import { PLAYER, chatConfig, phraseOf } from "../support/chat-client.ts";
import { follow, run } from "../support/chat-setting.ts";
import {
  cloneSetup,
  openSetup,
  strictSetupAtCustody,
  type StrictSetup,
} from "../support/e-o1b-contexts.ts";
import {
  LOCUS_ID,
  NEW_LOCUS_ID,
  PC_ID,
  WORLD_ID,
  bindPlaceHost,
  exchangeOf,
  hostAnswers,
  pendingQuestions,
  recognized,
  twoFactLocality,
} from "../support/e-o2-contexts.ts";
import {
  FIXTURE_CAMPAIGN,
  RELOCATE_INPUT,
  copyCampaign,
  ctxOf,
  openSession,
  scriptedTerminal,
  seedTemplate,
} from "../support/operator.ts";
import { RELOCATION_MATERIAL } from "../support/protocol-relocation.ts";
import { ACTOR_FIXTURE_EXTENSION } from "@immortalis/testkit";
import { must } from "../support/temporal.ts";

vi.setConfig({ testTimeout: 180_000 });

const HOST_ID = "gm-travel";
const WORDS = "the flats at the end of the plank walk";
const MATCH = { verdict: "MATCH", reason: "SYNTHETIC FIXTURE: the words mean that place." };

/** Recognised and still at home, with a road of seven seconds to one place; and the same, set off. */
let home: StrictSetup;
let away: StrictSetup;
beforeAll(async () => {
  home = await strictSetupAtCustody({
    destination: true,
    corridor: true,
    locality: twoFactLocality(),
  });
  await must(
    bindHost({ ...exchangeOf(home), hostId: HOST_ID, operations: [REFEREE_OP_KNOWN_PLACE] }),
  );
  await bindPlaceHost(home);
  const open = () => home.enrol().completeOpening(home.request, home.resolveReview);
  await open();
  await must(hostAnswers(home, (await pendingQuestions(home))[0]!.task_id, recognized()));
  await open();
  away = cloneSetup(home);
  expect(await phone(away, setOff)).toMatchObject({ exit_code: 0 });
}, 900_000);

// -- reading a campaign and its retained choices --------------------------------------------------------------------------------

async function read<T>(s: StrictSetup, look: (c: CanonicalCampaign) => T): Promise<T> {
  const campaign = await openSetup(s);
  try {
    return look(campaign);
  } finally {
    await campaign.close();
  }
}
const clock = (s: StrictSetup) =>
  read(
    s,
    (c) => (c.store.getFact(TEMPORAL_STATE_KEY)!.value as any).canonical_time.value as number,
  );
const phase = (s: StrictSetup) => read(s, (c) => c.pcCurrentLocus(PC_ID)!.phase);
const ledgerPath = (s: StrictSetup) => join(s.dirs.operatorDir, ledgerFileName(s.campaignId));
const editLedger = (s: StrictSetup, edit: (intents: any[]) => unknown) => {
  const file = JSON.parse(readFileSync(ledgerPath(s), "utf8"));
  edit(file.intents);
  writeFileSync(ledgerPath(s), JSON.stringify(file));
};
const kept = (s: StrictSetup): string[] =>
  existsSync(ledgerPath(s))
    ? JSON.parse(readFileSync(ledgerPath(s), "utf8")).intents.map(
        (i: any) => `${i.kind} ${i.status}`,
      )
    : [];

// -- faults ---------------------------------------------------------------------------------------------------------------------

/** Fails the `n`th journal append, or the `n`th write of the retained choices, before it lands or after it. */
function failing(what: "journal" | "ledger", n: number, when: "before" | "after"): FsOps {
  let seen = 0;
  const fault =
    <A extends unknown[]>(real: (path: string, ...rest: A) => Promise<void>, file: string) =>
    async (path: string, ...rest: A) => {
      const now = String(path).includes(file) && ++seen === n;
      if (now && when === "before") throw new Error("EIO");
      await real(path, ...rest);
      if (now) throw new Error("EIO");
    };
  return what === "journal"
    ? { ...nodeFs, appendDurable: fault(nodeFs.appendDurable, "journal.jsonl") }
    : { ...nodeFs, writeFileDurable: fault(nodeFs.writeFileDurable, "intents-") };
}
interface Fault {
  readonly campaignFs?: FsOps;
  readonly ledgerFs?: FsOps;
  /** the command runs to its end, and nothing it says reaches the phone */
  readonly lost?: boolean;
}
const depsOf = ({ lost, ...fs }: Fault): PhoneDeps => {
  const losing = async (env: CliEnvironment, go: (env: CliEnvironment) => Promise<number>) => {
    if (!lost) return go(env);
    await go({ ...env, out: () => undefined });
    throw new Error("the reply is lost");
  };
  return {
    runCli: (argv, env) => losing(env, (e) => runCli(argv, { ...e, ...fs })),
    recovery: {
      runCollection: (config, p, env, recovering, options) =>
        losing(env, (e) => runCollectionOperation(config, p, e, recovering, { ...options, ...fs })),
    },
  };
};

// -- the phone service ----------------------------------------------------------------------------------------------------------

type Chat = Awaited<ReturnType<typeof run>>["chat"];
type Ended = { exit_code: number | null; outcome?: string; engine_report: string[] };

/** One life of the phone service over the campaign: started, used and closed. The next one is a restart. */
async function phone<T>(
  s: StrictSetup,
  use: (chat: Chat, s: StrictSetup) => Promise<T>,
  fault: Fault = {},
) {
  const config = await chatConfig({
    campaignDir: s.dirs.campaignDir,
    campaignId: s.campaignId,
    operatorDir: s.dirs.operatorDir,
    setupDir: join(s.dirs.operatorDir, "phone-setup"),
    scenarioFile: join(s.dirs.operatorDir, "no-scenario.json"),
    refereeHostIds: [HOST_ID],
    chatWait: true,
    playerViewHostId: null,
  });
  const { app, chat } = await run(
    {
      config,
      root: dirname(s.dirs.campaignDir),
      campaignDir: s.dirs.campaignDir,
      operatorDir: s.dirs.operatorDir,
      base: `http://127.0.0.1:${config.port}`,
    },
    depsOf(fault),
  );
  try {
    return await use(chat, s);
  } finally {
    await app.close();
  }
}
const tool =
  (name: string, args: Record<string, unknown> = {}) =>
  async (chat: Chat): Promise<Ended> => {
    const started = await chat.call(name, args);
    expect(started.isError, started.text).toBe(false);
    return (await follow(chat, null)).data as Ended;
  };
const recover = tool("reconcile_last_action");
const carryOn = tool("finish_journey");
const wait = (amount: number) => async (chat: Chat, s: StrictSetup) =>
  tool("wait", { amount, unit: "seconds", clock: await clock(s) })(chat);
/** One request to set off, with the scripted game master answering if it is asked. */
async function setOff(chat: Chat, s: StrictSetup): Promise<Ended> {
  const started = await chat.call("go_to_known_place", { words: WORDS });
  expect(started.isError, started.text).toBe(false);
  for (;;) {
    const seen = (await chat.call("await_action", { after: 0, wait_seconds: 1 })).data as any;
    if (seen.state === "FINISHED") return seen as Ended;
    const waiting = await pendingTasks(exchangeOf(s));
    const task = waiting.find((t) => t.operation === REFEREE_OP_KNOWN_PLACE);
    if (task)
      await submitDecision(exchangeOf(s), {
        host_id: HOST_ID,
        secret: readFileSync(secretPath(exchangeOf(s), HOST_ID), "utf8").trim(),
        task_id: task.task_id,
        claimed_model: null,
        answer: MATCH,
      });
  }
}
/** One finish asked for on the phone's page, where the engine's own phrase is typed back. */
async function finishOnThePage({ base }: Chat) {
  let headers: Record<string, string> = { "content-type": "application/json" };
  const post = (path: string, body: object) =>
    fetch(`${base}/api/${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  const login = await post("login", { role: "player", token: PLAYER });
  const cookie = login.headers.get("set-cookie")!.split(";")[0]!;
  headers = { ...headers, cookie, "x-immortalis-csrf": ((await login.json()) as any).csrf };
  expect((await post("play/command", { command: "finish-journey" })).status).toBe(200);
  for (;;) {
    const seen = (await (await fetch(`${base}/api/play/poll?after=0`, { headers })).json()) as any;
    if (seen.pending) {
      const shown = seen.lines.map((l: any) => l.text).join("\n");
      await post("play/reply", { prompt_id: seen.pending.id, text: phraseOf(shown) });
    } else if (!seen.running) return;
  }
}
const said = (ended: Ended) => ended.engine_report.join("\n");
const settled = (ended: Ended) => {
  expect(said(ended)).not.toContain("RECOVERY BLOCKED");
  expect(ended.outcome, said(ended)).toBeUndefined();
  return ended;
};
const unsettled = (ended: Ended) => {
  expect(ended.outcome, said(ended)).toBe("UNCERTAIN");
  return ended;
};

// -- the console ----------------------------------------------------------------------------------------------------------------

/** One console command, typed confirmation and all. Another operator directory holds none of this one's retained choices. */
async function atConsole(s: StrictSetup, command: string, o: { elsewhere?: boolean } = {}) {
  const elsewhere = join(s.dirs.operatorDir, "..", "another-operator");
  if (o.elsewhere) mkdirSync(elsewhere, { recursive: true, mode: 0o700 });
  const lines: string[] = [];
  await runCli(
    [
      command,
      ...["--campaign", s.dirs.campaignDir, "--campaign-id", s.campaignId],
      ...["--operator-dir", o.elsewhere ? elsewhere : s.dirs.operatorDir],
    ],
    {
      terminal: scriptedTerminal("confirm"),
      out: (line) => lines.push(line),
    },
  );
  return lines.join("\n");
}
/** A journey that no retained choice asked for, made by the shipped gateway alone. */
async function departByGateway(s: StrictSetup) {
  const campaign = await openSetup(s);
  try {
    await must(
      commitConfirmedPcCorridorRelocation(
        bindTrustedConfirmedPcCorridorRelocationContext({
          campaign,
          choice: {
            pc_id: PC_ID,
            destination: { world_id: WORLD_ID, locus_id: NEW_LOCUS_ID },
            authored_under: { ...PLAYER_CHOICE_AUTHORITY },
          },
          corridor_key: worldCorridorKey(WORLD_ID, LOCUS_ID, NEW_LOCUS_ID),
          publication: RELOCATION_MATERIAL,
        }),
        { operation: PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION },
      ),
    );
  } finally {
    await campaign.close();
  }
}
/** A choice cut off by a journal fault, which the phone holds no request for: its own record of the request is gone. */
async function interrupted(
  s: StrictSetup,
  ask: (chat: Chat, s: StrictSetup) => Promise<Ended>,
  n = 1,
) {
  unsettled(
    await phone(s, ask, { campaignFs: failing("journal", n, n === 1 ? "before" : "after") }),
  );
  forgetRequest(s);
}
const forgetRequest = (s: StrictSetup) => {
  const path = join(s.dirs.operatorDir, `chat-pending-operation.${s.campaignId}.json`);
  expect(JSON.parse(readFileSync(path, "utf8")).state).toBe("UNCERTAIN");
  rmSync(path);
};
/** One owner write of `key` is made inadmissible, so that the kernel commits what it can and keeps a remainder. */
function refuseWriteOf(key: string) {
  const open = LocalOperatorSession.open.bind(LocalOperatorSession);
  return vi.spyOn(LocalOperatorSession, "open").mockImplementation(async (params) => {
    const opened = await open(params);
    if (!opened.ok) return opened;
    const campaign = opened.value.campaign as any;
    const { store } = campaign;
    const commit = (group: any) =>
      store.commit({
        ...group,
        writes: group.writes.map((w: any) =>
          w.key === key ? { ...w, value: { ...w.value, spoiled: true } } : w,
        ),
      });
    campaign.store = new Proxy(store, {
      get(target, prop) {
        if (prop === "commit") return commit;
        const member = Reflect.get(target, prop) as unknown;
        return typeof member === "function" ? member.bind(target) : member;
      },
    });
    return opened;
  });
}
afterEach(() => {
  vi.mocked(LocalOperatorSession.open).mockRestore?.();
});

/** the tables below are built before the setups are */
const home_ = () => home;
const away_ = () => away;
const finishElsewhere = async (s: StrictSetup) =>
  expect(await atConsole(s, "advance", { elsewhere: true })).toContain("ADVANCE_COMMITTED");

// -- 1 --------------------------------------------------------------------------------------------------------------------------

describe("1: a recovered journey is proven, and the phone stays open", () => {
  it("by the journey's own commit, also after the character has arrived", async () => {
    const s = cloneSetup(home);
    await interrupted(s, setOff, 2);
    // the reply of the recovery itself is lost, and the console finishes the journey before the phone looks again
    unsettled(await phone(s, recover, { lost: true }));
    expect(kept(s)).toEqual(["TRAVEL COMMITTED"]);
    await finishElsewhere(s);
    expect(await phase(s)).toBe("DESTINATION_COMMITTED");
    const done = settled(await phone(s, recover));
    expect(done.exit_code).toBe(0);
    expect(said(done)).toContain("settled and verified");
    expect(said(await phone(s, setOff))).toContain("STATUS TRAVEL_ALREADY_SET_OFF");
  });

  it("reads every retained output batch in order while following a recovered journey", async () => {
    const report = [
      { state: "RUNNING", next_after: 1, engine_report: ["TRAVEL COMMITTED"] },
      { state: "RUNNING", next_after: 2, engine_report: ["The character has arrived."] },
      { state: "FINISHED", next_after: 3, engine_report: ["The journey is settled and verified."] },
    ];
    const reads: number[] = [];
    const scripted = {
      call: async (name: string, args: { after: number }) => {
        expect(name).toBe("await_action");
        reads.push(args.after);
        return { data: report[args.after], elicited: [] };
      },
    } as unknown as Chat;
    const recovered = await follow(scripted, null);
    expect(reads).toEqual([0, 1, 2]);
    expect(said(recovered.data)).toBe(
      "TRAVEL COMMITTED\nThe character has arrived.\nThe journey is settled and verified.",
    );
  });

  it("but never by the ledger's word alone", async () => {
    const s = cloneSetup(home);
    await interrupted(s, setOff);
    unsettled(await phone(s, recover, { campaignFs: failing("journal", 1, "before") }));
    editLedger(s, (intents) => (intents[0].status = "COMMITTED"));
    expect(said(unsettled(await phone(s, recover)))).toContain(
      "RECOVERY BLOCKED: the original operation's owner records remain incomplete",
    );
  });

  // a strict setup refuses the console's `relocate`, so this one runs over the console's own fixture, whose owners the phone cannot name
  it("and the console's older kind of journey likewise", async () => {
    const dirs = copyCampaign(await seedTemplate());
    const campaignFs = failing("journal", 2, "after");
    const session = await openSession(dirs, { campaignFs });
    const cut = await relocate(ctxOf(session, scriptedTerminal("confirm")), RELOCATE_INPUT);
    await session.close();
    expect(cut.status).toBe("RELOCATION_OUTCOME_UNKNOWN");
    const config = await chatConfig({
      ...dirs,
      campaignId: FIXTURE_CAMPAIGN,
      setupDir: join(dirs.operatorDir, "phone-setup"),
      scenarioFile: join(dirs.operatorDir, "no-scenario.json"),
    });
    const extension = ACTOR_FIXTURE_EXTENSION;
    const pending = {
      run_id: "relocation",
      command: "reconcile",
      options: {},
      collection: await captureCollection(config, "relocation", { extension }),
    } as unknown as PendingOperation;
    for (const again of [false, true, "after the arrival"]) {
      if (again === "after the arrival") {
        const later = await openSession({ ...dirs, operatorDir: `${dirs.operatorDir}-other` });
        const arrived = await advance(ctxOf(later, scriptedTerminal("confirm")));
        await later.close();
        expect(arrived.status).toBe("ADVANCE_COMMITTED");
      }
      const lines: string[] = [];
      const env = { terminal: scriptedTerminal(), out: (line: string) => lines.push(line) };
      const code = await runCollectionOperation(config, pending, env, !!again, { extension });
      expect(lines.join("\n")).toContain(again ? "settled and verified" : "RELOCATION_COMMITTED");
      expect(code, lines.join("\n")).toBe(0);
    }
  });
});

// -- 2 --------------------------------------------------------------------------------------------------------------------------

/** A wait that was kept, after which the character set off; and a finish that was kept, after which the console finished it. */
const overtaken = {
  wait: async () => {
    const s = cloneSetup(home);
    await interrupted(s, wait(3));
    await departByGateway(s);
    return s;
  },
  finish: async () => {
    const s = cloneSetup(away);
    await interrupted(s, carryOn);
    await finishElsewhere(s);
    return s;
  },
};

describe("2: a choice rightly dropped is settled, not damage", () => {
  it.each([
    ["wait", "WAIT_ON_THE_ROAD", carryOn, "ARRIVE_COMPLETED"],
    ["finish", "ARRIVE_ALREADY", wait(2), "WAIT_COMPLETED"],
  ] as const)("a %s dropped by a recovery from chat", async (what, why, next, after) => {
    const s = await overtaken[what]();
    const before = kept(s).length;
    const dropped = settled(await phone(s, recover));
    expect(said(dropped)).toContain(`STATUS ${why}`);
    expect(kept(s)).toHaveLength(before - 1);
    expect(said(settled(await phone(s, next)))).toContain(`STATUS ${after}`);
  });

  it("also when the first recovery was cut off before it could drop it", async () => {
    const s = await overtaken.wait();
    unsettled(await phone(s, recover, { ledgerFs: failing("ledger", 1, "before") }));
    expect(kept(s)).toEqual(["PC_TARGET_ADVANCE CONFIRMED"]);
    const done = settled(await phone(s, recover));
    expect([done.exit_code, kept(s)]).toEqual([0, []]);
    expect(said(settled(await phone(s, carryOn)))).toContain("STATUS ARRIVE_COMPLETED");
  });

  it("a committed record that goes missing still blocks", async () => {
    const s = cloneSetup(away);
    await interrupted(s, carryOn);
    unsettled(await phone(s, recover, { lost: true }));
    editLedger(s, (intents) =>
      intents.splice(
        intents.findIndex((i) => i.kind === "TRAVEL"),
        1,
      ),
    );
    expect(said(unsettled(await phone(s, recover)))).toContain(
      "RECOVERY BLOCKED: the retained choices no longer match the original operation",
    );
  });
});

// -- 3 --------------------------------------------------------------------------------------------------------------------------

describe("3: a first request whose record may have landed is told as unknown, never as refused", () => {
  it.each([
    ["wait", home_, wait(3), "WAIT_COMPLETED"],
    ["journey", home_, setOff, "RELOCATION_COMMITTED"],
    ["finish", away_, carryOn, "ARRIVE_COMPLETED"],
  ] as const)("a %s", async (_what, from, ask, status) => {
    for (const when of ["before", "after"] as const) {
      const s = cloneSetup(from());
      const before = kept(s).length;
      const first = await phone(s, ask, { ledgerFs: failing("ledger", 1, when) });
      expect(said(unsettled(first)), when).toContain("STATUS OUTCOME_UNKNOWN");
      expect(kept(s)).toHaveLength(when === "after" ? before + 1 : before);
      const done = settled(await phone(s, recover));
      expect(done.exit_code, when).toBe(0);
      expect(said(done)).toContain(
        `STATUS ${when === "after" ? status : "REQUEST_NOT_RECORDED"}\n`,
      );
      // the phone kept it pending until then, and the same request now reaches its ordinary answer
      const again = said(settled(await phone(s, ask)));
      if (when === "before") expect(again).toContain(`STATUS ${status}`);
      else expect(again).toMatch(/STATUS (WAIT_COMPLETED|TRAVEL_ALREADY_SET_OFF|ARRIVE_ALREADY)/);
    }
  });
});

// -- 4 --------------------------------------------------------------------------------------------------------------------------

describe("4: a refusal is told only when the record was really removed", () => {
  it.each([
    ["wait", home_, wait(3), departByGateway, "WAIT_ON_THE_ROAD"],
    ["journey", home_, setOff, departByGateway, "TRAVEL_ALREADY_SET_OFF"],
    ["finish", away_, carryOn, finishElsewhere, "ARRIVE_ALREADY"],
  ] as const)("a kept %s whose removal fails", async (_what, from, ask, overtake, why) => {
    const s = cloneSetup(from());
    unsettled(await phone(s, ask, { campaignFs: failing("journal", 1, "before") }));
    const before = kept(s);
    await overtake(s);
    const failed = unsettled(await phone(s, recover, { ledgerFs: failing("ledger", 1, "before") }));
    expect(said(failed)).not.toContain(why);
    expect(kept(s)).toEqual(before);
    expect(said(settled(await phone(s, recover)))).toContain(`STATUS ${why}`);
    expect(kept(s)).toHaveLength(before.length - 1);
  });
});

// -- 5 --------------------------------------------------------------------------------------------------------------------------

describe("5: a choice completed by a recovery from chat is a success", () => {
  it.each([
    ["wait", home_, wait(3), "WAIT_COMPLETED"],
    ["finish", away_, carryOn, "ARRIVE_COMPLETED"],
  ] as const)("a %s", async (_what, from, ask, status) => {
    const s = cloneSetup(from());
    await interrupted(s, ask);
    const done = settled(await phone(s, recover));
    expect(said(done)).toContain(`STATUS ${status}`);
    expect(done.exit_code).toBe(0);
  });
});

// -- 6 --------------------------------------------------------------------------------------------------------------------------

const NOTHING = "STATUS REQUEST_NOT_RECORDED\nthis request recorded nothing";

describe("6: a recovery answers for the request that was pending", () => {
  it.each([
    ["wait", home_, wait(3), "WAIT_COMPLETED", "3 seconds passed"],
    ["journey", home_, setOff, "RELOCATION_COMMITTED", "the relocation is committed"],
    ["finish", away_, carryOn, "ARRIVE_COMPLETED", "The journey took 7 seconds"],
  ] as const)(
    "a %s whose reply was lost is told as recorded",
    async (_w, from, ask, status, words) => {
      const s = cloneSetup(from());
      unsettled(await phone(s, ask, { lost: true }));
      const [records, time] = [kept(s), await clock(s)];
      const done = settled(await phone(s, recover));
      expect(done.exit_code).toBe(0);
      expect(said(done)).toContain(`STATUS ${status}\nthis request had been recorded: `);
      expect(said(done)).toContain(words);
      for (const hidden of [PC_ID, NEW_LOCUS_ID, "operator-"])
        expect(said(done)).not.toContain(hidden);
      expect([kept(s), await clock(s)]).toEqual([records, time]);
    },
  );

  it("a lost reply about a journey that stopped part-way gives no number", async () => {
    const s = cloneSetup(away);
    const spoiled = refuseWriteOf(logisticsDeliveryKey(WORLD_ID, PC_ID));
    unsettled(await phone(s, carryOn, { lost: true }));
    spoiled.mockRestore();
    const done = settled(await phone(s, recover));
    expect(said(done)).toContain("STATUS ARRIVE_NOT_FINISHED\nthis request had been recorded: ");
    expect(said(done).replace(/exit code \d/, "")).not.toMatch(/\d/);
  });

  it.each([
    ["journey", "wait", home_, wait(3), setOff, "WAIT_COMPLETED", 3],
    ["wait", "journey", home_, setOff, wait(3), "RELOCATION_COMMITTED", 0],
  ] as const)(
    "a %s asked for while an earlier %s was still kept recorded nothing",
    async (_what, _earlier, from, first, second, status, time) => {
      const s = cloneSetup(from());
      await interrupted(s, first);
      expect(said(unsettled(await phone(s, second)))).toContain("STATUS RECONCILIATION_REQUIRED");
      const done = settled(await phone(s, recover));
      expect(done.exit_code).toBe(0);
      expect(said(done)).toContain(`EARLIER CHOICE ${status}\nnot this request: `);
      expect(said(done)).not.toContain(`STATUS ${status}`);
      expect(said(done)).toContain(NOTHING);
      expect([kept(s).length, await clock(s)]).toEqual([1, time]);
      const next = time === 3 ? setOff : carryOn;
      expect(settled(await phone(s, next)).exit_code).toBe(0);
    },
  );

  it("while the earlier choice cannot be settled, the request stays pending", async () => {
    const s = cloneSetup(home);
    await interrupted(s, wait(3));
    unsettled(await phone(s, setOff));
    const failed = await phone(s, recover, { campaignFs: failing("journal", 1, "before") });
    expect(said(unsettled(failed))).toContain("EARLIER CHOICE PC_TARGET_ADVANCE_OUTCOME_UNKNOWN");
    expect(said(failed)).toContain("STATUS RECONCILIATION_REQUIRED");
    expect(said(settled(await phone(s, recover)))).toContain(NOTHING);
  });

  it("a finish confirmed on the phone's page, without the chat's capability, is answered for as well", async () => {
    const s = cloneSetup(away);
    await phone(s, finishOnThePage, { lost: true });
    expect(said(settled(await phone(s, recover)))).toContain(
      "STATUS ARRIVE_COMPLETED\nthis request had been recorded: ",
    );
  });

  it.each([
    ["wait", home_, wait(3), (i: any): unknown => (i.transaction.cause = "another")],
    ["journey", home_, setOff, (i: any): unknown => (i.publication.cause = "another")],
  ] as const)(
    "a %s that the journal does not hold as kept is not told as recorded",
    async (_what, from, ask, edit) => {
      const s = cloneSetup(from());
      unsettled(await phone(s, ask, { lost: true }));
      editLedger(s, (intents) => edit(intents[0]));
      const told = said(unsettled(await phone(s, recover)));
      expect(told).toContain("STATUS STALE_INTENT");
      expect(told).not.toContain("this request had been recorded");
    },
  );
});
