/* eslint-disable @typescript-eslint/no-explicit-any -- tests read raw facts and scripted tool answers */
// ARRIVE-CHAT-1: the character finishes a journey from chat (issue #250, brief section 6). The cases are numbered as the brief's.
// MECHANISM ONLY: the game master and the chat host are scripts; no live model read any sentence.
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  PLAYER_CHOICE_AUTHORITY,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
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
  goToKnownPlace,
  ledgerFileName,
  reconcile,
  refereeDir,
  relocate,
  runCli,
  type OperatorTerminal,
  type SessionParams,
} from "@immortalis/operator";
import type { PhoneConfig } from "../../apps/phone/src/config.ts";
import { writePending } from "../../apps/phone/src/recovery.ts";
import { bindOrdinaryAction } from "../../packages/operator/src/ordinary-action.ts";
import { chatConfig } from "../support/chat-client.ts";
import { follow, run, type Slot } from "../support/chat-setting.ts";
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
import { ctxOf, scriptedTerminal } from "../support/operator.ts";
import { populationDoc, writePopulation } from "../support/initial-population.ts";
import { RELOCATION_MATERIAL } from "../support/protocol-relocation.ts";
import { must } from "../support/temporal.ts";

vi.setConfig({ testTimeout: 180_000 });

const HOST_ID = "gm-travel";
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

/** Fails the `n`th journal append before it lands. */
function failingAppend(n: number): FsOps {
  let seen = 0;
  return {
    ...nodeFs,
    appendDurable: async (...args) => {
      if (++seen === n) throw new Error("EIO");
      await nodeFs.appendDurable(...args);
    },
  };
}
/** Fails the first write of the intent ledger before it lands. */
function failingLedger(): FsOps {
  let failed = false;
  return {
    ...nodeFs,
    writeFileDurable: async (path, ...rest) => {
      if (!failed && String(path).includes("intents-")) {
        failed = true;
        throw new Error("EIO");
      }
      await nodeFs.writeFileDurable(path, ...rest);
    },
  };
}
let minted = 0;
/** One wait as the chat host asks it, with the one-use capability. */
async function waitOnce(s: StrictSetup, amount: number, over: Partial<SessionParams> = {}) {
  const clock = await clockOf(s);
  const session = await sessionOf(s, over);
  try {
    const input = { amount, unit: "seconds", clock };
    const ordinaryAction = bindOrdinaryAction({
      campaignId: s.campaignId,
      pcId: PC_ID,
      operationId: `fj-wait-${++minted}`,
      client: "client",
      grant: "grant",
      verb: "wait",
      action: input,
    });
    return await chatWait({ session, terminal: silent, ordinaryAction }, input);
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
  await must(
    bindHost({ ...exchangeOf(setup), hostId: HOST_ID, operations: [REFEREE_OP_KNOWN_PLACE] }),
  );
  return setup;
}
/** The count at second five: inside a wait of seven, so that the wait is written in more than one step. */
let counted: StrictSetup;
beforeAll(async () => {
  base = await strictSetupAtCustody({
    destination: true,
    corridor: true,
    locality: twoFactLocality(),
  });
  await must(
    bindHost({ ...exchangeOf(base), hostId: HOST_ID, operations: [REFEREE_OP_KNOWN_PLACE] }),
  );
  counted = await countedAt(5);
}, 600_000);

/** The real phone service over a copy of a strict setup. */
async function service(
  s: StrictSetup,
  over: Partial<PhoneConfig> = {},
  left?: (config: PhoneConfig) => void,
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
  return { ...(await run(slot)), config };
}
type Chat = Awaited<ReturnType<typeof service>>["chat"];
const report = (data: any) => (data.engine_report as string[]).join("\n");
/** One chat tool, followed to the end of its run. */
async function byChat(chat: Chat, tool: string, args: Record<string, unknown> = {}) {
  const started = await chat.call(tool, args);
  expect(started.isError, started.text).toBe(false);
  return (await follow(chat, null)).data as any;
}
/** The record the phone service writes before it starts a command: what a killed process leaves behind. */
const leftByAKilledPhone =
  (command: string, options: Record<string, string>) => (config: PhoneConfig) =>
    expect(
      writePending(config, {
        format: "immortalis-chat-pending-operation",
        format_version: 1,
        campaign_id: config.campaignId,
        run_id: "0123456789abcdef",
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
