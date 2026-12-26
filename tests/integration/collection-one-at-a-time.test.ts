/* eslint-disable @typescript-eslint/no-explicit-any -- scripted MCP and raw owner readback */
// #234: one gathering at a time. The cases are numbered as the brief's tests.
// MECHANISM ONLY: real owners, real operator commands and the real chat tools; the player and the referee are scripts. An interruption
// here is a store write made to fail, not a killed process.
import { beforeAll, afterEach, describe, expect, it, vi } from "vitest";
import { PcCollectionAdapter, nodeFs, type FsOps } from "@immortalis/engine";
import {
  IntentLedger,
  cease,
  chatWait,
  collect,
  collectContinue,
  collectFinish,
  reconcile,
  settleCollectionLapse,
  type SessionParams,
} from "@immortalis/operator";
import {
  FIXTURE_LOCUS_ID,
  SRC_BASIS_ID,
  SRC_RESERVE,
  SRC_SOURCE_KEY,
  SRC_UNIT,
} from "@immortalis/testkit";
import type { Chat } from "../support/chat-client.ts";
import {
  MOMENT,
  TAU as CHAT_TAU,
  cloneSlot,
  openOrdinary,
  pendingFiles,
  resumed,
  stage,
  template,
  type RouteRun,
  type Slot,
} from "../support/chat-route.ts";
import { copyCampaign, ctxOf, openSession, scriptedTerminal } from "../support/operator.ts";
import {
  MECH,
  PC,
  T0,
  TAU,
  W,
  collectionCampaign,
  hostAnswer,
  reserveAmount,
  sourceRemaining,
} from "../support/pc-collection.ts";
import { addLedger, advanceTo, resident } from "../support/pc-lapse.ts";
import { tempDir } from "../support/tmp.ts";

const UNDER_WAY = {
  status: "COLLECTION_UNDER_WAY",
  message:
    "a gathering is already under way; continue it, then finish or stop it; if it has lapsed, settle the lapse",
};

let ready: Slot;
let seeded: string;
beforeAll(async () => {
  ready = await template("READY", { cycle: true });
  seeded = tempDir("one-gathering-template-");
  await (await collectionCampaign({ dir: seeded })).campaign.close();
}, 300_000);
afterEach(() => vi.restoreAllMocks());

/** The new check, switched off: what every case below does without it. Only `collect` is blinded; the owners read the hold as ever. */
const withoutTheCheck = async <T>(act: () => Promise<T>): Promise<T> => {
  const blind = vi.spyOn(PcCollectionAdapter.prototype, "hold").mockReturnValue({ state: "NONE" });
  try {
    return await act();
  } finally {
    blind.mockRestore();
  }
};

// -- chat ---------------------------------------------------------------------------------------------------------------------

/** the owners' own records, read afresh and independently of the chat adapter */
const canon = async (s: Slot) => {
  const c = await openOrdinary(s.campaignDir);
  try {
    const facts = c.store.listFacts();
    return {
      head: c.store.head().state_sha256,
      source: (c.store.getFact("world/world-courtyard/source/src-loose-stones")!.value as any)
        .recoverable.amount,
      reserve: (facts.find((f) => f.key.startsWith("production/reserve/"))!.value as any).quantity
        .amount,
      time: (c.store.getFact("temporal/state")!.value as any).canonical_time.value,
      attempts: facts.filter((f) => /\/collection\/.*\/commitment$/.test(f.key)).length,
    };
  } finally {
    await c.close();
  }
};
const noHuman = () => {
  throw new Error("an ordinary request must not ask for a second confirmation");
};
/** One chat tool, followed to its end: its exit code, whether chat calls it uncertain, and the words the engine reported. */
async function tool(chat: Chat, name: string, args: object = {}) {
  const { started, finished } = await stage(chat, name, args, noHuman);
  return {
    refusedAtOnce: started.isError,
    code: finished.data?.exit_code as number | undefined,
    outcome: finished.data?.outcome as string | undefined,
    report: JSON.stringify(finished.data?.engine_report ?? finished.text ?? ""),
  };
}
const inChat = async (act: (r: RouteRun, s: Slot) => Promise<void>) => {
  const s = await cloneSlot(ready);
  const r = await resumed(s);
  try {
    await r.chat.init({});
    await act(r, s);
  } finally {
    await r.stop();
  }
};
/** Two pieces under way, by the plain tools or by the one goal; no time has passed. */
const START = {
  "collect and continue_collection": async (chat: Chat) => {
    expect((await tool(chat, "collect", { amount: 2 })).code).toBe(0);
    expect((await tool(chat, "continue_collection")).code).toBe(0);
  },
  "gather until start": async (chat: Chat) => {
    expect((await chat.call("gather", { amount: 2, until: "start" })).isError).toBe(false);
    await vi.waitFor(
      async () =>
        expect((await chat.call("play_status")).data.goal).toMatchObject({ outcome: "DONE" }),
      { timeout: 60_000, interval: 250 },
    );
  },
} as const;
const STARTS = Object.keys(START) as (keyof typeof START)[];

describe("cases 1 and 2: a second gathering asked for in chat while one is under way", () => {
  it.each(STARTS)(
    "after %s: refused in words, nothing written or left pending; the first finishes and a new one then works",
    async (how) =>
      inChat(async ({ chat }, s) => {
        await START[how](chat);
        const before = await canon(s);
        expect(before).toMatchObject({ source: 12, reserve: 0, time: MOMENT.value, attempts: 1 });

        const second = await tool(chat, "collect", { amount: 3 });
        expect(second).toMatchObject({ refusedAtOnce: false, code: 3, outcome: undefined });
        expect(second.report).toContain(`STATUS ${UNDER_WAY.status}`);
        expect(second.report).toContain(UNDER_WAY.message);
        expect(await canon(s)).toEqual(before);
        expect(pendingFiles(s)).toEqual([]);

        expect((await tool(chat, "finish_collection")).code).toBe(0);
        expect(await canon(s)).toMatchObject({
          source: 10,
          reserve: 2,
          time: MOMENT.value + 2 * CHAT_TAU,
          attempts: 1,
        });
        expect((await tool(chat, "collect", { amount: 1 })).code).toBe(0);
        expect((await tool(chat, "continue_collection")).code).toBe(0);
        expect((await tool(chat, "finish_collection")).code).toBe(0);
        expect(await canon(s)).toMatchObject({ source: 9, reserve: 3, attempts: 2 });
      }),
    240_000,
  );

  it.each(STARTS)(
    "case 6, after %s: without the check the second is accepted and chat is left blocked, the first with it",
    async (how) =>
      inChat(async ({ chat }, s) => {
        await START[how](chat);
        expect(
          (await withoutTheCheck(() => tool(chat, "collect", { amount: 3 }))).code,
          "accepted",
        ).toBe(0);
        expect(await tool(chat, "continue_collection")).toMatchObject({ outcome: "UNCERTAIN" });
        expect(pendingFiles(s)).toHaveLength(1);
        expect(await tool(chat, "reconcile_last_action")).toMatchObject({ outcome: "UNCERTAIN" });
        for (const name of ["finish_collection", "cease_collection", "continue_collection"])
          expect((await tool(chat, name)).refusedAtOnce, name).toBe(true);
        expect(await canon(s)).toMatchObject({ source: 12, reserve: 0, time: MOMENT.value });
      }),
    240_000,
  );
});

// -- the console --------------------------------------------------------------------------------------------------------------

type Dirs = ReturnType<typeof copyCampaign>;
type Session = Awaited<ReturnType<typeof openSession>>;
const wanted = (amount: number) => ({
  source: { world_id: W, source_key: SRC_SOURCE_KEY },
  reserve_id: SRC_RESERVE,
  quantity: { amount, unit: SRC_UNIT },
  mechanism_id: MECH,
  basis_id: SRC_BASIS_ID,
});
/** A command in a session of its own, so that every step is also a closing and a reopening of the campaign. */
async function at<T>(
  dirs: Dirs,
  act: (s: Session) => Promise<T>,
  over: Partial<SessionParams> = {},
): Promise<T> {
  const s = await openSession(dirs, over);
  try {
    return await act(s);
  } finally {
    await s.close();
  }
}
const propose = (
  dirs: Dirs,
  amount: number,
  id: string,
  answer: "confirm" | "decline" = "confirm",
) =>
  at(dirs, (s) =>
    collect(
      ctxOf(s, scriptedTerminal(answer), () => id),
      wanted(amount),
    ),
  );
/** The same request where nothing may be asked: a console that has no answer scripted fails the test if it is asked. */
const refusedUnasked = (dirs: Dirs, amount: number) =>
  at(dirs, async (s) => {
    const kept = () => ({
      canon: s.campaign.store.head().state_sha256,
      choices: s.ledger.intents(),
    });
    const before = kept();
    const terminal = scriptedTerminal();
    const answer = await collect(ctxOf(s, terminal), wanted(amount));
    expect(terminal.asked()).toBe(0);
    expect(kept()).toEqual(before);
    return answer;
  });
const carryOn = (dirs: Dirs, over: Partial<SessionParams> = {}, path: "OPEN" | "CLOSED" = "OPEN") =>
  at(
    dirs,
    (s) =>
      collectContinue({
        ...ctxOf(s, scriptedTerminal()),
        reachHost: async (task) =>
          hostAnswer(task, path, path === "OPEN" ? "NOT_AT_ISSUE" : "UNABLE_TO_PASS"),
      }),
    over,
  );
const finish = (dirs: Dirs) =>
  at(dirs, (s) => collectFinish(ctxOf(s, scriptedTerminal("confirm"))));
const stop = (dirs: Dirs) => at(dirs, (s) => cease(ctxOf(s, scriptedTerminal("confirm"))));
const look = (dirs: Dirs) =>
  at(dirs, async (s) => {
    const adapter = new PcCollectionAdapter(s.campaign.store);
    const started = (act: string) => adapter.extraction(PC, `operator-act-${act}`) !== undefined;
    return {
      hold: adapter.hold(PC).state,
      first: started("one"),
      second: started("two"),
      source: sourceRemaining(s),
      reserve: reserveAmount(s),
      attempts: s.ledger.collections().length,
    };
  });

/** The start's own writes to the campaign: `n` of them land and the next one fails. */
function cutAfter(n: number): { fs: FsOps; count: { landed: number } } {
  const count = { landed: 0 };
  return {
    count,
    fs: {
      ...nodeFs,
      appendDurable: async (...args) => {
        if (count.landed === n) throw new Error("EIO");
        await nodeFs.appendDurable(...args);
        count.landed++;
      },
    },
  };
}
/** Three pieces confirmed, then their start cut after `n` of its writes. */
async function cutStart(n: number): Promise<Dirs> {
  const dirs = copyCampaign(seeded);
  expect((await propose(dirs, 3, "one")).status).toBe("COLLECTION_COMMITTED");
  const { fs, count } = cutAfter(n);
  expect((await carryOn(dirs, { campaignFs: fs })).status).toBe("COLLECTION_OUTCOME_UNKNOWN");
  expect(count.landed).toBe(n);
  return dirs;
}
async function underWay(): Promise<Dirs> {
  const dirs = copyCampaign(seeded);
  expect((await propose(dirs, 3, "one")).status).toBe("COLLECTION_COMMITTED");
  expect((await carryOn(dirs)).status).toBe("COLLECTION_COMMITTED");
  expect((await look(dirs)).hold).toBe("IN_FLIGHT");
  return dirs;
}

/** The premise lost midway, and the world's time held at the work's own end by another lawful route. */
const heldAtBoundary = (dirs: Dirs) =>
  at(dirs, async (s) => {
    const arrival = [resident("unit-arrival", FIXTURE_LOCUS_ID)];
    await addLedger(s as never, "ledger-arrivals", arrival, 953);
    await advanceTo(s as never, T0.value + 4 * TAU, "tx-cross");
  });

describe("cases 3 and 4: a start interrupted at the console", () => {
  it("the start makes exactly five writes, so the cuts below are every one before it is whole", async () => {
    const dirs = copyCampaign(seeded);
    await propose(dirs, 3, "one");
    const { fs, count } = cutAfter(Infinity);
    expect((await carryOn(dirs, { campaignFs: fs })).status).toBe("COLLECTION_COMMITTED");
    expect(count.landed).toBe(5);
  }, 240_000);

  it.each([
    [3, "the character is held and there is no work yet"],
    [4, "the work is recorded and its end is not scheduled"],
  ])(
    "case 3, cut after write %i (%s): the second is refused in words that name the way on, and that way completes the first",
    async (n) => {
      const dirs = await cutStart(n);
      const held = await look(dirs);
      expect(held.hold).not.toBe("NONE");
      expect(held.first).toBe(n === 4);
      expect(await refusedUnasked(dirs, 2)).toEqual(UNDER_WAY);
      // finishing and stopping are what the refusal names LAST, because here neither works yet
      expect((await finish(dirs)).status).toBe("UNAVAILABLE");
      expect((await stop(dirs)).status).toBe("UNAVAILABLE");
      expect(await look(dirs)).toEqual(held);
      expect((await carryOn(dirs)).status).toBe("COLLECTION_COMMITTED");
      expect((await finish(dirs)).status).toBe("PC_TARGET_ADVANCE_COMMITTED");
      expect(await look(dirs)).toEqual({
        hold: "NONE",
        first: true,
        second: false,
        source: held.source! - 3,
        reserve: held.reserve! + 3,
        attempts: 1,
      });
    },
    240_000,
  );

  it.each([3, 4])(
    "case 6, cut after write %i: without the check the second is accepted and neither can ever be started, finished or stopped",
    async (n) => {
      const dirs = await cutStart(n);
      expect((await withoutTheCheck(() => propose(dirs, 2, "two"))).status).toBe(
        "COLLECTION_COMMITTED",
      );
      const stuck = await look(dirs);
      expect((await carryOn(dirs)).status).toBe("UNAVAILABLE");
      expect((await finish(dirs)).status).toBe("UNAVAILABLE");
      expect((await stop(dirs)).status).toBe("UNAVAILABLE");
      expect((await carryOn(dirs)).status).toBe("UNAVAILABLE");
      expect(await look(dirs)).toEqual(stuck);
      expect(stuck).toMatchObject({ second: false, attempts: 2 });
    },
    240_000,
  );

  it.each([1, 2])(
    "case 4, cut after write %i, before the character is held: the second is accepted and starts, as before",
    async (n) => {
      const dirs = await cutStart(n);
      expect((await look(dirs)).hold).toBe("NONE");
      expect((await propose(dirs, 2, "two")).status).toBe("COLLECTION_COMMITTED");
      expect((await carryOn(dirs)).status).toBe("COLLECTION_COMMITTED");
      expect(await look(dirs)).toMatchObject({ hold: "IN_FLIGHT", first: false, second: true });
      expect((await finish(dirs)).status).toBe("PC_TARGET_ADVANCE_COMMITTED");
    },
    240_000,
  );
});

describe("what the brief leaves unchanged: replaying an interrupted confirmation", () => {
  /** The request confirmed and retained, its first write to the campaign lost. */
  const interrupted = (dirs: Dirs, amount: number, id: string) =>
    at(
      dirs,
      (s) =>
        collect(
          ctxOf(s, scriptedTerminal("confirm"), () => id),
          wanted(amount),
        ),
      {
        campaignFs: cutAfter(0).fs,
      },
    );
  /** The same words again: no answer is scripted, so a second question would fail the test. */
  const again = (dirs: Dirs, amount: number) =>
    at(dirs, (s) => collect(ctxOf(s, scriptedTerminal()), wanted(amount)));

  it("the retained attempt is completed by the same words, unasked, and another choice is still named as changed", async () => {
    const dirs = copyCampaign(seeded);
    expect((await interrupted(dirs, 3, "one")).status).toBe("COLLECTION_OUTCOME_UNKNOWN");
    expect((await again(dirs, 2)).status).toBe("CHANGED_CHOICE");
    expect((await again(dirs, 3)).status).toBe("COLLECTION_COMMITTED");
    expect((await look(dirs)).attempts).toBe(1);
  }, 240_000);

  it("that comes first even while another gathering holds the character, as a campaign from before the check can have it", async () => {
    const dirs = await underWay();
    await withoutTheCheck(() => interrupted(dirs, 2, "two"));
    expect((await again(dirs, 1)).status).toBe("CHANGED_CHOICE");
    expect((await again(dirs, 2)).status).toBe("COLLECTION_COMMITTED");
  }, 240_000);
});

describe("case 5: a new gathering is accepted again once nothing is under way", () => {
  it(
    "in chat, a refused second request leaves the first stoppable, and after the stop a new one works",
    async () =>
      inChat(async ({ chat }, s) => {
        await START["collect and continue_collection"](chat);
        expect((await tool(chat, "collect", { amount: 3 })).report).toContain(UNDER_WAY.message);
        expect((await tool(chat, "cease_collection")).code).toBe(0);
        expect(await canon(s)).toMatchObject({ source: 12, reserve: 0, attempts: 1 });
        expect((await tool(chat, "collect", { amount: 3 })).code).toBe(0);
        expect((await tool(chat, "continue_collection")).code).toBe(0);
        expect((await tool(chat, "finish_collection")).code).toBe(0);
        expect(await canon(s)).toMatchObject({ source: 9, reserve: 3, attempts: 2 });
      }),
    240_000,
  );

  it("at the console, a refused second request leaves the first stoppable; without the check the stop is refused", async () => {
    const dirs = await underWay();
    expect(await refusedUnasked(dirs, 2)).toEqual(UNDER_WAY);
    expect((await stop(dirs)).status).toBe("COLLECTION_COMMITTED");
    expect((await look(dirs)).hold).toBe("NONE");
    expect((await propose(dirs, 2, "two")).status).toBe("COLLECTION_COMMITTED");

    const old = await underWay();
    await withoutTheCheck(() => propose(old, 2, "two"));
    expect((await stop(old)).status).toBe("UNAVAILABLE");
  }, 240_000);

  it("after an attempt the owners did not admit", async () => {
    const dirs = copyCampaign(seeded);
    await propose(dirs, 3, "one");
    expect((await carryOn(dirs, {}, "CLOSED")).status).toBe("UNAVAILABLE");
    expect(await look(dirs)).toMatchObject({ hold: "NONE", first: false });
    expect((await propose(dirs, 2, "two")).status).toBe("COLLECTION_COMMITTED");
    expect((await look(dirs)).attempts).toBe(2);
  }, 240_000);

  it("after a lapse is settled, and not before", async () => {
    const dirs = await underWay();
    await heldAtBoundary(dirs);
    expect((await look(dirs)).hold).toBe("INVALIDATED");
    expect(await refusedUnasked(dirs, 2)).toEqual(UNDER_WAY);
    expect(
      (await at(dirs, (s) => settleCollectionLapse(ctxOf(s, scriptedTerminal())))).status,
    ).toBe("COLLECTION_COMMITTED");
    expect((await propose(dirs, 2, "two")).status).toBe("COLLECTION_COMMITTED");
    expect((await look(dirs)).attempts).toBe(2);
  }, 240_000);
});

// not one of the brief's six: what the build order asks to be told about a wait (its first checks, 4)
describe("a stated wait and a gathering", () => {
  const wait = (dirs: Dirs) =>
    at(dirs, (s) =>
      chatWait(ctxOf(s, scriptedTerminal("confirm")), {
        amount: 1,
        unit: T0.unit,
        clock: (s.campaign.store.getFact("temporal/state")!.value as any).canonical_time.value,
      }),
    );

  it("a wait is refused while a gathering is under way; while an earlier passage of time is held, that is named instead", async () => {
    const dirs = await underWay();
    expect((await wait(dirs)).status).toBe("WAIT_GATHERING_OPEN");
    await heldAtBoundary(dirs);
    expect((await wait(dirs)).status).toBe("WAIT_TIME_UNFINISHED");
    // the held time does not hide the gathering from a second one
    expect(await refusedUnasked(dirs, 2)).toEqual(UNDER_WAY);
  }, 240_000);

  it("a wait still retained when the gathering started is named first; once it is reconciled the gathering is", async () => {
    const dirs = copyCampaign(seeded);
    await propose(dirs, 3, "one");
    const lost = vi.spyOn(IntentLedger.prototype, "markCommitted").mockResolvedValue({
      ok: false,
      error: { code: "LEDGER_UNREADABLE", message: "lost ledger write" },
    });
    expect((await wait(dirs)).status).toBe("PC_TARGET_ADVANCE_OUTCOME_UNKNOWN");
    lost.mockRestore();
    expect((await carryOn(dirs)).status).toBe("COLLECTION_COMMITTED");
    expect((await look(dirs)).hold).toBe("IN_FLIGHT");
    expect((await refusedUnasked(dirs, 2)).status).toBe("RECONCILIATION_REQUIRED");
    const settled = await at(dirs, (s) => reconcile(ctxOf(s, scriptedTerminal())));
    expect(settled.map((r) => r.status)).toEqual(["WAIT_COMPLETED"]);
    expect(await refusedUnasked(dirs, 2)).toEqual(UNDER_WAY);
  }, 240_000);
});
