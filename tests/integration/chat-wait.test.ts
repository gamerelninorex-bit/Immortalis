/* eslint-disable @typescript-eslint/no-explicit-any -- tests read raw facts and scripted tool answers */
// WAIT-CHAT-1: a stated wait from chat (issue #243, brief section 6). The cases are numbered as the brief's ten tests.
// MECHANISM ONLY: the chat host is a script that calls typed tools; no live model chose any number.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  LOGISTICS_FREIGHT_DISPATCH_ENROLLMENT_KEY,
  PLAYER_CHOICE_AUTHORITY,
  PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_STATE_KEY,
  TemporalObjectSchema,
  TemporalStateSchema,
  populationCloseKey,
  worldCorridorKey,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  PcCollectionAdapter,
  PopulationAdapter,
  nodeFs,
  type FsOps,
} from "@immortalis/engine";
import {
  LocalOperatorSession,
  chatWait,
  establishInitialPopulation,
  ledgerFileName,
  pcTargetAdvance,
  pcTargetResume,
  goToKnownPlace,
  reconcile,
  runCli,
  type CliEnvironment,
  type OperatorTerminal,
  type SessionParams,
} from "@immortalis/operator";
import {
  bindTrustedConfirmedPcCorridorRelocationContext,
  commitConfirmedPcCorridorRelocation,
} from "@immortalis/protocol";
import { FIXTURE_CAMPAIGN, at } from "@immortalis/testkit";
import { buildPlayerCommand } from "../../apps/phone/src/commands.ts";
import { loadConfig, type PhoneConfig } from "../../apps/phone/src/config.ts";
import { writePending } from "../../apps/phone/src/recovery.ts";
import { bindOrdinaryAction } from "../../packages/operator/src/ordinary-action.ts";
import { RELOCATION_MATERIAL } from "../support/protocol-relocation.ts";
import { waitBar } from "../../packages/operator/src/chat-wait.ts";
import { REFEREE, chatConfig } from "../support/chat-client.ts";
import { follow, run, type Slot } from "../support/chat-setting.ts";
import { PC_ID } from "../support/original-pc.ts";
import { openSetup, cloneSetup, type StrictSetup } from "../support/e-o1b-contexts.ts";
import { exchangeOf, setupWithAcquisition } from "../support/e-o2-contexts.ts";
import { rehearsal, rehearsalGroup } from "../support/health-g-rehearsal/fixture.ts";
import { LEDGER_ID, populationDoc, writePopulation } from "../support/initial-population.ts";
import { LOCUS_ID, WORLD_ID } from "../support/locality.ts";
import { NEW_LOCUS_ID } from "../support/additional-locality.ts";
import { copyCampaign, ctxOf, openSession, scriptedTerminal } from "../support/operator.ts";
import { gipSunsetPcTemplate, stateHash } from "../support/operator-pc-target.ts";
import { refuseGipStageOf } from "../support/pc-target-advance.ts";
import { SUNSET_AT, SUNSET_MID } from "../support/gip-sunset.ts";
import { PC } from "../support/pc-movement.ts";
import { must } from "../support/temporal.ts";

vi.setConfig({ testTimeout: 180_000 });

/** A strict setup's clock starts at zero, in seconds; Population's first count is registered for second sixty. */
const T_SETUP = { unit: "seconds", value: 0 };
const T_COUNT = { unit: "seconds", value: 60 };
const NOT_NOW = "the character cannot wait now";

/** A real strict setup: a stationary character, one count scheduled, and a road to one other place. */
let counted: StrictSetup;
/** The console-advance fixtures: a governance sunset registered, left unregistered, or absent. Basis 100, sunset 150. */
const gip: Record<"registered" | "pending" | "no-sunset", string> = {} as never;
beforeAll(async () => {
  const doc = populationDoc();
  const populationFile = writePopulation({
    ...doc,
    ledger: { ...doc.ledger, point: T_SETUP },
    first_close: { at: T_COUNT, statement: "The evening reckoning." },
  });
  counted = await setupWithAcquisition({
    destination: true,
    corridor: true,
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
  for (const setup of ["registered", "pending", "no-sunset"] as const)
    gip[setup] = await gipSunsetPcTemplate(SUNSET_MID, setup);
}, 600_000);

const spies: { mockRestore(): void }[] = [];
const spy = <T extends { mockRestore(): void }>(made: T): T => {
  spies.push(made);
  return made;
};
afterEach(() => {
  while (spies.length) spies.pop()!.mockRestore();
});

// -- reading a campaign -------------------------------------------------------------------------------------------------------

async function read<T>(s: StrictSetup, look: (c: CanonicalCampaign) => T): Promise<T> {
  const campaign = await openSetup(s);
  try {
    return look(campaign);
  } finally {
    await campaign.close();
  }
}
const timeIn = (c: CanonicalCampaign) =>
  (c.store.getFact(TEMPORAL_STATE_KEY)!.value as any).canonical_time.value as number;
const clockOf = (s: StrictSetup) => read(s, timeIn);
const journal = (s: StrictSetup) => readFileSync(join(s.dirs.campaignDir, "journal.jsonl"), "utf8");
const intents = (s: StrictSetup): any[] => {
  const name = ledgerFileName(s.campaignId);
  return readdirSync(s.dirs.operatorDir).includes(name)
    ? JSON.parse(readFileSync(join(s.dirs.operatorDir, name), "utf8")).intents
    : [];
};
/** Every fact that is new or has a new version, by key. */
const changed = async (s: StrictSetup, act: () => Promise<unknown>) => {
  const versions = () =>
    read(s, (c) => new Map(c.store.listFacts().map((f) => [f.key, f.version])));
  const before = await versions();
  await act();
  return [...(await versions())]
    .filter(([key, version]) => before.get(key) !== version)
    .map(([key]) => key.replace(/operator-pc-target-advance:.*$/, "<transaction>"))
    .sort();
};

// -- the console service, with the chat adapter's one-use capability ----------------------------------------------------------

const silent: OperatorTerminal = {
  close: () => undefined,
  say: () => undefined,
  ask: async () => {
    throw new Error("nothing may be asked here");
  },
};
const sessionOf = (s: StrictSetup, over: Partial<SessionParams> = {}) =>
  must(
    LocalOperatorSession.open({
      campaignDir: s.dirs.campaignDir,
      operatorDir: s.dirs.operatorDir,
      expectedCampaignId: s.campaignId,
      ...over,
    }),
  );
let minted = 0;
/** The last request made here, by the identity the phone service would have given it. */
const lastRequest = () => String(minted).padStart(16, "0");
const capability = (campaignId: string, pcId: string, action: object) =>
  bindOrdinaryAction({
    campaignId,
    pcId,
    operationId: (++minted, lastRequest()),
    client: "client",
    grant: "grant",
    verb: "wait",
    action: action as Record<string, unknown>,
  });

interface Asked {
  readonly unit?: string;
  readonly clock?: number;
  readonly session?: Partial<SessionParams>;
}
/** One wait as the chat host asks it: the clock it was last told is the one that reads now, unless the case says otherwise. */
async function ask(s: StrictSetup, amount: unknown, o: Asked = {}) {
  const session = await sessionOf(s, o.session);
  try {
    const input = {
      amount,
      unit: o.unit ?? "seconds",
      clock: o.clock ?? timeIn(session.campaign),
    };
    return await chatWait(
      {
        session,
        terminal: silent,
        ordinaryAction: capability(s.campaignId, PC_ID, input),
      },
      input,
    );
  } finally {
    await session.close();
  }
}
async function reconcileNow(s: StrictSetup) {
  const session = await sessionOf(s);
  try {
    return await reconcile({ session, terminal: silent });
  } finally {
    await session.close();
  }
}
/** The console's own advance to an exact time, typed confirmation and all. */
async function consoleAdvance(s: StrictSetup, value: number) {
  const lines: string[] = [];
  await runCli(
    [
      "pc-target-advance",
      "--campaign",
      s.dirs.campaignDir,
      "--campaign-id",
      s.campaignId,
      "--target-unit",
      "seconds",
      "--target-value",
      String(value),
    ],
    { terminal: scriptedTerminal("confirm"), out: (line) => lines.push(line) },
  );
  expect(lines.join("\n")).toContain("PC_TARGET_ADVANCE_COMMITTED");
}
/** A journey made by the shipped corridor gateway alone. */
async function depart(s: StrictSetup) {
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
/** Fails the `n`th journal append, before it lands or after it has. `seen` counts them. */
function failingAppend(n: number, when: "before" | "after") {
  const count = { seen: 0 };
  const fs: FsOps = {
    ...nodeFs,
    appendDurable: async (...args) => {
      const mine = ++count.seen === n;
      if (mine && when === "before") throw new Error("EIO");
      await nodeFs.appendDurable(...args);
      if (mine) throw new Error("EIO");
    },
  };
  return { fs, count };
}
/** Fails the `n`th write of the intent ledger, before it lands or after it has. */
function failingLedger(n: number, when: "before" | "after"): FsOps {
  let seen = 0;
  return {
    ...nodeFs,
    writeFileDurable: async (path, ...rest) => {
      const mine = String(path).includes("intents-") && ++seen === n;
      if (mine && when === "before") throw new Error("EIO");
      await nodeFs.writeFileDurable(path, ...rest);
      if (mine) throw new Error("EIO");
    },
  };
}

// -- the phone service --------------------------------------------------------------------------------------------------------

async function service(
  s: StrictSetup,
  over: Partial<PhoneConfig> = { chatWait: true },
  left?: (config: PhoneConfig) => void,
  link?: { scope: string; player?: string; referee?: string },
  ledgerFs?: FsOps,
) {
  const config = await chatConfig({
    campaignDir: s.dirs.campaignDir,
    campaignId: s.campaignId,
    operatorDir: s.dirs.operatorDir,
    setupDir: join(s.dirs.operatorDir, "phone-setup"),
    scenarioFile: join(s.dirs.operatorDir, "no-scenario.json"),
    refereeHostIds: [],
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
  const deps = ledgerFs
    ? {
        runCli: (argv: readonly string[], env: CliEnvironment) =>
          runCli(argv, { ...env, ledgerFs }),
      }
    : {};
  return { ...(await run(slot, deps, link)), config };
}
type Chat = Awaited<ReturnType<typeof service>>["chat"];
const toolNames = async (chat: Chat) =>
  ((await chat.rpc("tools/list")).json.result.tools as { name: string }[]).map((t) => t.name);
const report = (data: any) => (data.engine_report as string[]).join("\n");
async function waitByChat(chat: Chat, args: object) {
  const started = await chat.call("wait", args as Record<string, unknown>);
  expect(started.isError, started.text).toBe(false);
  return (await follow(chat, null)).data as any;
}

/** Recover the wait whose reply was lost after the operator had recorded it. */
async function recoverWait(s: StrictSetup, amount: number, request = lastRequest()) {
  const r = await service(s, { chatWait: true }, (config) =>
    expect(
      writePending(config, {
        format: "immortalis-chat-pending-operation",
        format_version: 1,
        campaign_id: config.campaignId,
        run_id: request,
        command: "wait",
        options: { amount: String(amount), unit: "seconds", clock: "0" },
        dispatched_at: 1,
        state: "DISPATCHED",
        blocker: null,
        identity: null,
        collection: null,
        setup: null,
      }),
    ).toBe(true),
  );
  try {
    const started = await r.chat.call("reconcile_last_action");
    expect(started.isError, started.text).toBe(false);
    for (let i = 0; i < 12; i++) {
      const reply = await r.chat.call("await_action", {
        run_id: started.data.run_id,
        after: 0,
        wait_seconds: 10,
      });
      expect(reply.isError, reply.text).toBe(false);
      if (reply.data.state === "FINISHED") return report(reply.data);
    }
    throw new Error("the wait's recovery did not finish");
  } finally {
    await r.app.close();
  }
}

// -- the cases ----------------------------------------------------------------------------------------------------------------

describe("cases 1 and 2: the clock moves by exactly the number, and a count inside the wait runs as at the console", () => {
  it("one chat request passes three seconds and changes nothing the console's advance would not", async () => {
    const byChat = cloneSetup(counted);
    const byConsole = cloneSetup(counted);
    let finished: any;
    const chatChanges = await changed(byChat, async () => {
      const r = await service(byChat);
      try {
        expect(await toolNames(r.chat)).toContain("wait");
        finished = await waitByChat(r.chat, { amount: 3, unit: "seconds", clock: 0 });
      } finally {
        await r.app.close();
      }
    });
    expect(finished.exit_code, report(finished)).toBe(0);
    expect(report(finished)).toContain("STATUS WAIT_COMPLETED");
    expect(report(finished)).toContain(
      "3 seconds passed while the character waited. The clock now reads 3 seconds",
    );
    expect(await clockOf(byChat)).toBe(3);
    expect(chatChanges).toEqual(await changed(byConsole, () => consoleAdvance(byConsole, 3)));
    expect(
      await read(byChat, (c) => c.store.getFact(populationCloseKey(LEDGER_ID))),
    ).toBeUndefined();
    expect(intents(byChat).map((i) => [i.kind, i.transaction.trigger.kind, i.status])).toEqual([
      ["PC_TARGET_ADVANCE", "player-chat-wait-choice", "COMMITTED"],
    ]);
    expect(await read(byChat, (c) => c.verify())).toEqual([]);
  });

  it("a count due inside the wait runs once, with the same result as the console's advance", async () => {
    const byChat = cloneSetup(counted);
    const byConsole = cloneSetup(counted);
    const count = (s: StrictSetup) =>
      read(s, (c) => ({
        close: c.store.getFact(populationCloseKey(LEDGER_ID))?.value,
        ledger: new PopulationAdapter(c.store).ledger(LEDGER_ID)!.fact.version,
      }));
    expect((await ask(byChat, 100)).status).toBe("WAIT_COMPLETED");
    await consoleAdvance(byConsole, 100);
    expect(await count(byChat)).toEqual(await count(byConsole));
    expect((await count(byChat)).ledger).toBe(2);
    expect((await ask(byChat, 100)).status).toBe("WAIT_COMPLETED");
    expect((await count(byChat)).ledger).toBe(2);
    expect(await clockOf(byChat)).toBe(200);
  });
});

/** The same ask on a console-advance fixture, whose clock reads 100 in its own unit. */
async function askGip(dirs: ReturnType<typeof copyCampaign>, amount: number) {
  const session = await openSession(dirs);
  try {
    const input = { amount, unit: SUNSET_AT.unit, clock: timeIn(session.campaign) };
    const before = stateHash(session);
    const out = await chatWait(
      {
        session,
        terminal: silent,
        ordinaryAction: capability(FIXTURE_CAMPAIGN, PC, input),
      },
      input,
    );
    return { ...out, moved: stateHash(session) !== before, clock: timeIn(session.campaign) };
  } finally {
    await session.close();
  }
}

describe("cases 3 and 4: anything that could reach the character refuses, the same for every length", () => {
  it.each(["registered", "pending"] as const)(
    "a sunset left %s refuses a wait that stops before it, at it or beyond it",
    async (setup) => {
      const dirs = copyCampaign(gip[setup]);
      for (const amount of [1, 50, 1000]) {
        const out = await askGip(dirs, amount);
        expect([out.status, out.message, out.moved]).toEqual(["WAIT_NOT_POSSIBLE", NOT_NOW, false]);
      }
    },
  );

  it("control: with no sunset the same fixture waits", async () => {
    const out = await askGip(copyCampaign(gip["no-sunset"]), 1000);
    expect([out.status, out.clock]).toEqual(["WAIT_COMPLETED", 1100]);
  });

  it("an item with a step that is not on the list refuses, even one Population owns", async () => {
    const s = cloneSetup(counted);
    const session = await sessionOf(s);
    try {
      expect(waitBar(session.campaign, PC_ID)).toBeUndefined();
      const real = TemporalObjectSchema.parse.bind(TemporalObjectSchema);
      spy(vi.spyOn(TemporalObjectSchema, "parse")).mockImplementation((value, params) => {
        const object = real(value, params);
        return {
          ...object,
          dependencies: object.dependencies.map((d) => ({
            ...d,
            stage: {
              ...d.stage,
              owner_operation: { ...d.stage.owner_operation, operation: "something-new" },
            },
          })),
        };
      });
      expect(waitBar(session.campaign, PC_ID)).toBe("WAIT_NOT_POSSIBLE");
    } finally {
      await session.close();
    }
  });

  /**
   * The freight and health holds are judged here on a real campaign store holding the pending thing, with a stand-in for the
   * character and an empty schedule: no shipped campaign can hold pending health work, and a character cannot be in this store.
   */
  it("a committed first dispatch not yet enrolled, or a pending health hold, refuses", async () => {
    const { store } = await rehearsal();
    try {
      const fact = (value: unknown) => ({ owner: "x", facet: "x", version: 1, value });
      const extra = new Map<string, unknown>([
        [TEMPORAL_STATE_KEY, fact({ canonical_time: at(100), continuation: null })],
        [TEMPORAL_BOUNDARY_INDEX_KEY, undefined],
      ]);
      const view = new Proxy(store, {
        get(target, prop) {
          if (prop === "getFact")
            return (key: string) => (extra.has(key) ? extra.get(key) : target.getFact(key));
          const member = Reflect.get(target, prop) as unknown;
          return typeof member === "function" ? member.bind(target) : member;
        },
      });
      const campaign = {
        store: view,
        pcCurrentLocus: () => ({ stationary: true, phase: "STATIONARY_AT_ORIGIN" }),
        pcMovementCommitment: () => undefined,
      } as unknown as CanonicalCampaign;
      const real = TemporalStateSchema.parse.bind(TemporalStateSchema);
      spy(vi.spyOn(TemporalStateSchema, "parse")).mockImplementation((value: any, params) =>
        value.continuation === null ? (value as any) : real(value, params),
      );
      expect(waitBar(campaign, PC_ID)).toBeUndefined();

      extra.set(
        LOGISTICS_FREIGHT_DISPATCH_ENROLLMENT_KEY,
        fact({
          request_id: "freight-request",
          transfer: { fact_key: "logistics/transfer/x", transfer_id: "transfer-x" },
          directive_use_id: "directive-use-x",
          delivery: { boundary_id: "delivery-x", at: at(10_000) },
          dispatched_at: at(100),
        }),
      );
      expect(waitBar(campaign, PC_ID)).toBe("WAIT_NOT_POSSIBLE");
      extra.delete(LOGISTICS_FREIGHT_DISPATCH_ENROLLMENT_KEY);
      expect(waitBar(campaign, PC_ID)).toBeUndefined();

      expect((await store.commit(rehearsalGroup("evidence", at(10_000)))).ok).toBe(true);
      expect(waitBar(campaign, PC_ID)).toBe("WAIT_NOT_POSSIBLE");
    } finally {
      await store.close();
    }
  });
});

describe("case 5: a wrong or impossible request changes nothing", () => {
  it("refuses another unit, a clock that reads otherwise, and every number that is not a whole one of at least one", async () => {
    const s = cloneSetup(counted);
    const before = journal(s);
    const hours = await ask(s, 3, { unit: "hours" });
    expect([hours.status, hours.message]).toEqual([
      "WAIT_WRONG_UNIT",
      expect.stringContaining("counts time in seconds"),
    ]);
    const stale = await ask(s, 3, { clock: 7 });
    expect(stale.status).toBe("WAIT_CLOCK_MOVED");
    expect(stale.message).toContain("it reads 0 seconds");
    expect(stale.message).toContain("wait again only if the player wants more");
    expect(stale.message).not.toMatch(/ask again|try again|retry/i);
    for (const amount of [0, -1, 1.5, "3", Number.MAX_SAFE_INTEGER + 1])
      expect((await ask(s, amount)).status, String(amount)).toBe("INVALID_INPUT");
    expect(journal(s)).toBe(before);
    expect(intents(s)).toEqual([]);
  });

  it("refuses a length that would overflow the clock", async () => {
    const dirs = copyCampaign(gip["no-sunset"]);
    const out = await askGip(dirs, Number.MAX_SAFE_INTEGER);
    expect([out.status, out.moved]).toEqual(["INVALID_INPUT", false]);
  });
});

describe("case 6: the character's own reasons are said plainly", () => {
  it("on the road", async () => {
    const s = cloneSetup(counted);
    await depart(s);
    const before = journal(s);
    expect((await ask(s, 3)).status).toBe("WAIT_ON_THE_ROAD");
    expect(journal(s)).toBe(before);
  });

  it("a gathering open", async () => {
    const s = cloneSetup(counted);
    spy(vi.spyOn(PcCollectionAdapter.prototype, "hold")).mockReturnValue({ state: "OPEN" } as any);
    const before = journal(s);
    expect((await ask(s, 3)).status).toBe("WAIT_GATHERING_OPEN");
    expect(journal(s)).toBe(before);
  });

  it("an earlier action not yet reconciled", async () => {
    const s = cloneSetup(counted);
    const first = await ask(s, 3, { session: { campaignFs: failingAppend(1, "before").fs } });
    expect(first.status).toBe("PC_TARGET_ADVANCE_OUTCOME_UNKNOWN");
    expect((await ask(s, 3)).status).toBe("RECONCILIATION_REQUIRED");
  });
});

describe("cases 6 and 8: a held remainder", () => {
  it("refuses a new wait before looking at the clock, tells no reading, and is finished at the console", async () => {
    const dirs = copyCampaign(gip["registered"]);
    const session = await openSession(dirs);
    const release = refuseGipStageOf(session);
    const held = await pcTargetAdvance(ctxOf(session, scriptedTerminal("confirm")), {
      target: SUNSET_AT,
    });
    release();
    expect(held.status).toBe("PC_TARGET_ADVANCE_COMMITTED");
    await session.close();

    const refused = await askGip(dirs, 3);
    expect([refused.status, refused.moved]).toEqual(["WAIT_TIME_UNFINISHED", false]);
    expect(refused.message).not.toMatch(/\d/);
    // R2: the remainder is said even when the reading given is wrong, so no reading is ever told while one is held
    const again = await openSession(dirs);
    const stale = { amount: 3, unit: SUNSET_AT.unit, clock: 1 };
    const out = await chatWait(
      {
        session: again,
        terminal: silent,
        ordinaryAction: capability(FIXTURE_CAMPAIGN, PC, stale),
      },
      stale,
    );
    expect([out.status, out.message]).toEqual(["WAIT_TIME_UNFINISHED", refused.message]);
    const resumed = await pcTargetResume(ctxOf(again, scriptedTerminal("confirm")));
    expect(resumed.status).toBe("PC_TARGET_ADVANCE_COMMITTED");
    await again.close();
    expect((await askGip(dirs, 3)).status).toBe("WAIT_COMPLETED");
  });

  /**
   * A real held remainder in a strict setup: the count's own write is spoiled once, so the kernel keeps what it could not finish.
   * No ordinary wait can do this; the fault is what makes it happen.
   */
  const spoilCount = (session: LocalOperatorSession) => {
    const campaign = session.campaign as any;
    const real = campaign.store;
    campaign.store = new Proxy(real, {
      get(target, prop) {
        if (prop === "commit")
          return (group: any) =>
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
            );
        const member = Reflect.get(target, prop) as unknown;
        return typeof member === "function" ? member.bind(target) : member;
      },
    });
    return () => void (campaign.store = real);
  };

  it("a completed wait with a lost reply stays completed beside a later console hold", async () => {
    const s = cloneSetup(counted);
    expect((await ask(s, 3)).status).toBe("WAIT_COMPLETED");
    const consoleSession = await sessionOf(s);
    try {
      spoilCount(consoleSession);
      expect(
        (
          await pcTargetAdvance(ctxOf(consoleSession, scriptedTerminal("confirm")), {
            target: { unit: "seconds", value: 100 },
          })
        ).status,
      ).toBe("PC_TARGET_ADVANCE_COMMITTED");
    } finally {
      await consoleSession.close();
    }
    expect(
      await read(
        s,
        (c) => TemporalStateSchema.parse(c.store.getFact(TEMPORAL_STATE_KEY)!.value).continuation,
      ),
    ).not.toBeNull();
    const recovered = await recoverWait(s, 3);
    expect(recovered).toContain("STATUS WAIT_COMPLETED");
    expect(recovered).toContain("3 seconds passed while the character waited");
    expect(recovered).toContain("another passage of time is unfinished");
    expect(recovered).toContain("operator must finish it");
    expect(recovered).not.toMatch(/clock now reads|60 seconds/);
  });

  it("a wait that the kernel cuts short gives no reading, and chat answers leave the clock out until it is finished", async () => {
    const s = cloneSetup(counted);
    const session = await sessionOf(s);
    const release = spoilCount(session);
    const input = { amount: 100, unit: "seconds", clock: 0 };
    const out = await chatWait(
      {
        session,
        terminal: silent,
        ordinaryAction: capability(s.campaignId, PC_ID, input),
      },
      input,
    );
    release();
    await session.close();
    expect(out.status).toBe("WAIT_TIME_UNFINISHED");
    expect(out.message).not.toMatch(/\d/);
    const request = lastRequest();
    const interrupted = await recoverWait(s, 100, request);
    expect(interrupted).toContain("STATUS WAIT_TIME_UNFINISHED");
    expect(interrupted).not.toContain("clock now reads");
    const held = await clockOf(s);
    expect((await ask(s, 3)).status).toBe("WAIT_TIME_UNFINISHED");
    // no departure either, and nothing is written (the console's relocate is covered with A5-T's cases)
    const before = journal(s);
    const leaving = await sessionOf(s);
    const words = { words: "I set off for the other place" };
    const departure = await goToKnownPlace(
      {
        session: leaving,
        terminal: silent,
        travelExchange: { ...exchangeOf(s), polls: 1, pollMs: 5 },
        ordinaryAction: bindOrdinaryAction({
          campaignId: s.campaignId,
          pcId: PC_ID,
          operationId: "held-departure",
          client: "client",
          grant: "grant",
          verb: "travel",
          action: words,
        }),
      },
      words,
    );
    await leaving.close();
    expect(departure.status).toBe("TRAVEL_TIME_UNFINISHED");
    expect(journal(s)).toBe(before);

    for (const [chatWaitOn, told] of [
      [true, false],
      [false, true],
    ] as const) {
      const r = await service(s, chatWaitOn ? { chatWait: true } : {});
      try {
        const status = (await r.chat.call("play_status")).data;
        const context = (await r.chat.call("get_play_context")).data;
        for (const answer of [status, context])
          expect(JSON.stringify(answer).includes(`"value":${held}`), JSON.stringify(answer)).toBe(
            told,
          );
        expect(JSON.stringify(status).includes("operator must finish")).toBe(!told);
      } finally {
        await r.app.close();
      }
    }
    const operator = await sessionOf(s);
    try {
      expect((await pcTargetResume(ctxOf(operator, scriptedTerminal("confirm")))).status).toBe(
        "PC_TARGET_ADVANCE_COMMITTED",
      );
    } finally {
      await operator.close();
    }
    const completed = await recoverWait(s, 100, request);
    expect(completed).toContain("STATUS WAIT_COMPLETED");
    expect(completed).toContain("100 seconds passed while the character waited");

    // Reaching the target's clock reading does not clear the wait's own unresolved count.
    const atTarget = cloneSetup(counted);
    const initial = await sessionOf(atTarget);
    try {
      spoilCount(initial);
      const input = { amount: T_COUNT.value, unit: "seconds", clock: 0 };
      const ordinaryAction = capability(atTarget.campaignId, PC_ID, input);
      expect(
        (await chatWait({ session: initial, terminal: silent, ordinaryAction }, input)).status,
      ).toBe("WAIT_TIME_UNFINISHED");
    } finally {
      await initial.close();
    }
    expect(await clockOf(atTarget)).toBe(T_COUNT.value);
    const atTargetResume = await sessionOf(atTarget);
    try {
      spoilCount(atTargetResume);
      expect(
        (await pcTargetResume(ctxOf(atTargetResume, scriptedTerminal("confirm")))).status,
      ).toBe("PC_TARGET_ADVANCE_COMMITTED");
    } finally {
      await atTargetResume.close();
    }
    expect(await recoverWait(atTarget, T_COUNT.value)).toContain("STATUS WAIT_TIME_UNFINISHED");
  });
});

describe("case 7: a lost reply or a restart never makes one wait into two", () => {
  it("at every journal write, before and after it lands", async () => {
    const clean = failingAppend(0, "before");
    expect((await ask(cloneSetup(counted), 3, { session: { campaignFs: clean.fs } })).status).toBe(
      "WAIT_COMPLETED",
    );
    const writes = clean.count.seen;
    expect(writes).toBeGreaterThan(0);
    for (let n = 1; n <= writes; n++)
      for (const when of ["before", "after"] as const) {
        const s = cloneSetup(counted);
        const where = `append ${n} of ${writes}, ${when}`;
        const first = await ask(s, 3, { session: { campaignFs: failingAppend(n, when).fs } });
        expect(first.status, where).toBe("PC_TARGET_ADVANCE_OUTCOME_UNKNOWN");
        expect(
          (await reconcileNow(s)).map((r) => r.status),
          where,
        ).toEqual(["WAIT_COMPLETED"]);
        // the same request from a new session, carrying the reading it had before
        expect((await ask(s, 3, { clock: 0 })).status, where).toBe("WAIT_CLOCK_MOVED");
        expect(await clockOf(s), where).toBe(3);
        expect(await read(s, (c) => c.verify()), where).toEqual([]);
      }
  });

  it.each([
    [1, "before", [], 0],
    [1, "after", ["WAIT_COMPLETED"], 3],
    [2, "before", ["WAIT_COMPLETED"], 3],
    [2, "after", [], 3],
  ] as const)("at intent ledger write %i, %s it lands", async (n, when, settled, clock) => {
    const s = cloneSetup(counted);
    const r = await service(s, { chatWait: true }, undefined, undefined, failingLedger(n, when));
    try {
      expect((await r.chat.call("wait", { amount: 3, unit: "seconds", clock: 0 })).isError).toBe(
        false,
      );
      const first = (await follow(r.chat, null)).data as any;
      expect(first).toMatchObject({ exit_code: 4, outcome: "UNCERTAIN" });
      const told = n === 1 ? "OUTCOME_UNKNOWN" : "PC_TARGET_ADVANCE_OUTCOME_UNKNOWN";
      expect(report(first)).toContain(`STATUS ${told}\n`);
      const next = await r.chat.call("wait", { amount: 3, unit: "seconds", clock: 0 });
      expect(next.isError).toBe(true); // held as pending
    } finally {
      await r.app.close();
    }
    const results = (await reconcileNow(s)).map((r) => r.status);
    expect(results.filter((status) => status !== "NOTHING_TO_RECONCILE")).toEqual(settled);
    expect(await clockOf(s)).toBe(clock);
    if (clock === 3) expect((await ask(s, 3, { clock: 0 })).status).toBe("WAIT_CLOCK_MOVED");
    expect(await clockOf(s)).toBe(clock);
  });

  it("a kept wait of which nothing is written is judged again, and dropped if it no longer passes", async () => {
    const s = cloneSetup(counted);
    await ask(s, 3, { session: { ledgerFs: failingLedger(1, "after") } });
    await depart(s);
    const before = journal(s);
    expect((await reconcileNow(s)).map((r) => r.status)).toEqual(["WAIT_ON_THE_ROAD"]);
    expect(journal(s)).toBe(before);
    expect(intents(s)).toEqual([]);
  });

  it("the phone service finishes a wait that a killed process left behind", async () => {
    const s = cloneSetup(counted);
    await ask(s, 3, { session: { ledgerFs: failingLedger(1, "after") } });
    const r = await service(s, { chatWait: true }, (config) =>
      expect(
        writePending(config, {
          format: "immortalis-chat-pending-operation",
          format_version: 1,
          campaign_id: config.campaignId,
          run_id: lastRequest(),
          command: "wait",
          options: { amount: "3", unit: "seconds", clock: "0" },
          dispatched_at: 1,
          state: "DISPATCHED",
          blocker: null,
          identity: null,
          collection: null,
          setup: null,
        }),
      ).toBe(true),
    );
    try {
      const started = await r.chat.call("reconcile_last_action");
      expect(started.isError, started.text).toBe(false);
      const done = (await follow(r.chat, null)).data as any;
      expect(done.exit_code, report(done)).toBe(0);
      expect(report(done)).toContain("STATUS WAIT_COMPLETED");
    } finally {
      await r.app.close();
    }
    expect(await clockOf(s)).toBe(3);
  });
});

describe("cases 9 and 10: off unless switched on, and only the player's one request", () => {
  it("switched off, the tool and the command do not exist", async () => {
    const s = cloneSetup(counted);
    const r = await service(s, {});
    try {
      expect(await toolNames(r.chat)).not.toContain("wait");
      const before = journal(s);
      const out = await r.chat.call("wait", { amount: 3, unit: "seconds", clock: 0 });
      expect(out.json.error.message).toBe("unknown tool");
      expect(journal(s)).toBe(before);
    } finally {
      await r.app.close();
    }
    const options = { amount: "3", unit: "seconds", clock: "0" };
    expect(buildPlayerCommand(r.config, { command: "wait", options })).toMatchObject({ ok: false });
    expect(
      buildPlayerCommand({ ...r.config, chatWait: true }, { command: "wait", options }),
    ).toMatchObject({
      ok: true,
    });
  });

  it("is switched on by one exact environment value only", () => {
    const said = (value?: string) => {
      const out = loadConfig(value === undefined ? {} : { IMMORTALIS_CHAT_WAIT: value }) as any;
      return [
        out.config?.chatWait,
        JSON.stringify(out.problems ?? []).includes("IMMORTALIS_CHAT_WAIT"),
      ];
    };
    expect(said()).toEqual([undefined, false]);
    expect(said("on")[1]).toBe(true);
    expect(said("disposable-test-campaign")[1]).toBe(false);
  });

  it("takes exactly its three values, from a player only", async () => {
    const s = cloneSetup(counted);
    const before = journal(s);
    const r = await service(s);
    try {
      const good = { amount: 3, unit: "seconds", clock: 0 };
      for (const bad of [{ ...good, words: "until dawn" }, { ...good, amount: "3" }, {}])
        expect((await r.chat.call("wait", bad)).isError).toBe(true);
    } finally {
      await r.app.close();
    }
    const referee = await service(s, { chatWait: true }, undefined, {
      scope: "referee",
      referee: REFEREE,
    });
    try {
      expect(await toolNames(referee.chat).catch(() => [])).not.toContain("wait");
    } finally {
      await referee.app.close();
    }
    expect(journal(s)).toBe(before);
  });

  it("the one-use capability is good for that request and that once", async () => {
    const s = cloneSetup(counted);
    const session = await sessionOf(s, { ledgerFs: failingLedger(1, "before") });
    const input = { amount: 3, unit: "seconds", clock: 0 };
    const token = capability(s.campaignId, PC_ID, input);
    const before = journal(s);
    const other = await chatWait(
      { session, terminal: silent, ordinaryAction: token },
      { ...input, amount: 100 },
    );
    expect(other.status).toBe("DECLINED");
    await session.close();
    const second = await sessionOf(s, { ledgerFs: failingLedger(1, "before") });
    const once = capability(s.campaignId, PC_ID, input);
    const ctx = { session: second, terminal: silent, ordinaryAction: once };
    expect((await chatWait(ctx, input)).status).toBe("UNAVAILABLE");
    await second.close();
    const third = await sessionOf(s);
    expect(
      (await chatWait({ session: third, terminal: silent, ordinaryAction: once }, input)).status,
    ).toBe("DECLINED");
    await third.close();
    expect(journal(s)).toBe(before);
  });

  it("at the console it takes the usual typed confirmation", async () => {
    const s = cloneSetup(counted);
    const lines: string[] = [];
    const where = ["--campaign", s.dirs.campaignDir, "--campaign-id", s.campaignId];
    const code = await runCli(
      ["wait", ...where, "--amount", "3", "--unit", "seconds", "--clock", "0"],
      { terminal: scriptedTerminal("confirm"), out: (line) => lines.push(line) },
    );
    expect(lines.join("\n")).toContain("STATUS WAIT_COMPLETED");
    expect(code).toBe(0);
    expect(await clockOf(s)).toBe(3);
  });
});
