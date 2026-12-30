/* eslint-disable @typescript-eslint/no-explicit-any -- tests swap store operations to simulate lost acknowledgements */
// FORCE-1a, brief revision 2 §3a and §6 cases 1, 2, 10 and 11: the operator may state WHEN the ledger's first ordinary close falls. It is
// registered with the population, runs only at a separate and explicit advance to that time, and people can be mustered only after it.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fifthLockJournal, fourthLockJournal } from "../support/gather-others-1-journals.ts";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_STATE_KEY,
  populationCloseKey,
  temporalObjectKey,
} from "@immortalis/contracts";
import {
  PopulationAdapter,
  nodeFs,
  readFormation,
  readPopulationCommitments,
} from "@immortalis/engine";
import { LocalOperatorSession } from "@immortalis/operator";
import { at, instrumentFs } from "@immortalis/testkit";
import {
  COHORT_ID,
  LEDGER_ID,
  LOCALITY_CAMPAIGN,
  RESIDENT_IDS,
  T_CLOSE,
  T_OPEN,
  addPopulation,
  bindPlayer,
  headOf,
  openOrdinary,
  populationArgs,
  populationDoc,
  timedCampaign,
  writePopulation,
} from "../support/initial-population.ts";
import { runShipped, type LocalityDirs } from "../support/locality.ts";
import { muster } from "../support/military.ts";
import { must } from "../support/temporal.ts";

afterEach(() => vi.restoreAllMocks());

const OBJECT = `population-first-close:${LEDGER_ID}`;
const withClose = (close: any = {}) => ({
  ...populationDoc(),
  first_close: { at: { ...T_CLOSE }, statement: "The evening reckoning.", ...close },
});
const journalOf = (dirs: LocalityDirs) =>
  readFileSync(join(dirs.campaignDir, "journal.jsonl"), "utf8");
const advanceTo = (dirs: LocalityDirs, value: number) =>
  runShipped(
    [
      "null-advance",
      ...populationArgs(dirs, "").slice(1, -2),
      "--target-unit",
      T_CLOSE.unit,
      "--target-value",
      String(value),
    ],
    ["confirm"],
  );
const read = async <T>(dirs: LocalityDirs, look: (c: any) => T | Promise<T>): Promise<T> => {
  const c = await openOrdinary(dirs.campaignDir);
  try {
    expect(c.verify()).toEqual([]);
    return await look(c);
  } finally {
    await c.close();
  }
};
const crashedHolder = (dirs: LocalityDirs) => {
  const lock = join(dirs.campaignDir, "LOCK");
  const pid = spawnSync(process.execPath, ["-e", ""]).pid; // provably no running process
  if (existsSync(lock))
    writeFileSync(lock, `${JSON.stringify({ pid, campaign_id: LOCALITY_CAMPAIGN })}\n`);
};

describe("a stated first close is registered, earned by an explicit advance, and opens the muster", () => {
  it("operator-seeded population, real close, muster, reopen: the same facts", async () => {
    const dirs = await timedCampaign();
    const file = writePopulation(withClose());
    const made = await runShipped(populationArgs(dirs, file), ["confirm"]);
    expect(made.stdout).toContain("POPULATION_READY");
    expect(made.stdout).toContain('because: "The evening reckoning."');
    await read(dirs, async (c) => {
      const store = c.store;
      expect(store.getFact(TEMPORAL_STATE_KEY).value.canonical_time).toEqual(T_OPEN);
      expect(store.getFact(temporalObjectKey(OBJECT)).value.next_boundary.at).toEqual(T_CLOSE);
      expect(store.getFact(populationCloseKey(LEDGER_ID))).toBeUndefined();
      expect(await muster(store, "company", ["unit-01"], LEDGER_ID)).toMatchObject({
        ok: false,
        error: { details: { reason: "NO_POPULATION_CLOSE" } },
      });
    });

    // one unit short earns no close, and still no muster
    expect((await advanceTo(dirs, T_CLOSE.value - 1)).code).toBe(0);
    await read(dirs, async (c) => {
      expect(c.store.getFact(populationCloseKey(LEDGER_ID))).toBeUndefined();
      expect((await muster(c.store, "company", ["unit-01"], LEDGER_ID)).ok).toBe(false);
    });

    expect((await advanceTo(dirs, T_CLOSE.value)).code).toBe(0);
    const raised = await read(dirs, async (c) => {
      const population = new PopulationAdapter(c.store);
      expect(c.store.getFact(populationCloseKey(LEDGER_ID)).value.resolution_point).toEqual(
        T_CLOSE,
      );
      expect(population.ledger(LEDGER_ID)!.fact.version).toBe(2);
      // Population derived the Cohort itself
      expect((population.cohort(LEDGER_ID, COHORT_ID)!.value as any).result.members).toEqual(
        RESIDENT_IDS,
      );
      await must(muster(c.store, "company", ["unit-01", "unit-03"], LEDGER_ID));
      return [readFormation(c.store, "company"), readPopulationCommitments(c.store, LEDGER_ID)];
    });
    expect(raised[0]).toMatchObject({ claimed: true, members_recorded: 2, missing: [] });
    expect(
      await read(dirs, (c) => [
        readFormation(c.store, "company"),
        readPopulationCommitments(c.store, LEDGER_ID),
      ]),
    ).toEqual(raised);
  }, 120_000);

  it("a character may be bound after the close, and the population command stays closed", async () => {
    const dirs = await timedCampaign();
    const file = writePopulation(withClose());
    expect((await addPopulation(dirs, file)).result.status).toBe("POPULATION_READY");
    expect((await advanceTo(dirs, T_CLOSE.value)).code).toBe(0);
    await bindPlayer(dirs);
    const before = journalOf(dirs);
    expect((await addPopulation(dirs, file, [])).result.status).toBe("PRE_PLAY_CLOSED");
    expect(journalOf(dirs)).toBe(before);
  }, 120_000);
});

describe("what is refused writes nothing", () => {
  it("a first close at or before the opening, in another unit, unexplained, or able to rewrite the console", async () => {
    const dirs = await timedCampaign();
    const before = journalOf(dirs);
    for (const close of [
      { at: { ...T_OPEN } },
      { at: at(T_OPEN.value - 1) },
      { at: { unit: "another-unit", value: T_CLOSE.value } },
      { statement: "" },
      { statement: "two\nlines" },
      { at: undefined },
      { cohort_ids: [] },
    ]) {
      const { result, terminal } = await addPopulation(dirs, writePopulation(withClose(close)), []);
      expect(result.status, JSON.stringify(close)).toBe("INVALID_POPULATION");
      expect(terminal.asked()).toBe(0);
    }
    expect(
      (await addPopulation(dirs, writePopulation(withClose()), ["decline"])).result.status,
    ).toBe("DECLINED");
    expect(journalOf(dirs)).toBe(before);
  }, 120_000);

  it("another time, another reason, one added or one removed under the same ledger", async () => {
    for (const [first, others] of [
      [
        withClose(),
        [withClose({ at: at(170) }), withClose({ statement: "Another reason." }), populationDoc()],
      ],
      [populationDoc(), [withClose()]],
    ] as const) {
      const dirs = await timedCampaign();
      expect((await addPopulation(dirs, writePopulation(first))).result.status).toBe(
        "POPULATION_READY",
      );
      const before = journalOf(dirs);
      for (const doc of others) {
        const { result, terminal } = await addPopulation(dirs, writePopulation(doc), []);
        expect(result.status).toBe("LEDGER_CONFLICT");
        expect(terminal.asked()).toBe(0);
      }
      expect(journalOf(dirs)).toBe(before);
    }
  }, 120_000);
});

describe("with no first close stated, the command does exactly what it did", () => {
  // computed at the base commit f71debf66c0122add9d034ec6a168c0449b6d97f by the very same steps
  const journalSha256 = {
    base: "d384588f06a8a0b12b9e3855559c052d260ab73008492a4a5658c954bb2b9b60",
    fourthLock: "187725f43ec562f7427bd1576f8279506dd6800c562d82e02af555e7de7cdc36",
    fifthLock: "a91d9288ccebd77245abdea7e78697aa92fa2789e9b5f7763d94c9236cda6f99",
    sixthLock: "b1bb1d3ce931bf4d8f93a454d20dc28f600d9f1d512468d008f3bcb114f6a69a",
  };
  it("writes the exact sixth-lock journal and reproduces the two previous byte sequences", async () => {
    const dirs = await timedCampaign();
    await addPopulation(dirs, writePopulation(populationDoc()));
    expect(createHash("sha256").update(journalOf(dirs)).digest("hex")).toBe(
      journalSha256.sixthLock,
    );
    expect(
      createHash("sha256").update(fifthLockJournal(dirs.campaignDir).bytes).digest("hex"),
    ).toBe(journalSha256.fifthLock);
    expect(
      createHash("sha256").update(fourthLockJournal(dirs.campaignDir).bytes).digest("hex"),
    ).toBe(journalSha256.fourthLock);
    await read(dirs, (c) => {
      expect(c.store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY)?.value.entries ?? []).toEqual([]);
    });
  }, 120_000);
});

describe("an interrupted registration finishes on a rerun", () => {
  /** Makes the registration of the LIVE campaign misbehave: refused, lost before it lands, or landed with its reply lost. */
  function misbehave(how: "refuse" | "drop" | "lose") {
    const open = LocalOperatorSession.open;
    vi.spyOn(LocalOperatorSession, "open").mockImplementation(async (p) => {
      const opened = await open.call(LocalOperatorSession, p);
      if (opened.ok) {
        const store = opened.value.campaign.store;
        const commit = store.commit.bind(store);
        vi.spyOn(store, "commit").mockImplementation(async (group: any) => {
          if (!group.group_id.endsWith(":first-close")) return commit(group);
          if (how === "lose") await commit(group);
          const code = how === "refuse" ? "VALUE_INVALID" : "UNKNOWN_OUTCOME";
          return { ok: false, error: { code, message: how } } as any;
        });
      }
      return opened;
    });
  }
  const reference = async () => {
    const dirs = await timedCampaign();
    await addPopulation(dirs, writePopulation(withClose()));
    return headOf(dirs.campaignDir);
  };

  for (const [how, status, asks] of [
    ["refuse", "FIRST_CLOSE_INCOMPLETE", 1],
    ["drop", "POPULATION_OUTCOME_UNKNOWN", 1],
    ["lose", "POPULATION_OUTCOME_UNKNOWN", 0],
  ] as const)
    it(`${how}: reported as ${status}, then finished without a second population`, async () => {
      const dirs = await timedCampaign();
      const file = writePopulation(withClose());
      misbehave(how);
      expect((await addPopulation(dirs, file)).result.status).toBe(status);
      vi.restoreAllMocks();
      crashedHolder(dirs);
      const again = await addPopulation(dirs, file, ["confirm"], { reclaimStaleLock: true });
      expect(again.result.status).toBe("POPULATION_READY");
      expect(again.terminal.asked()).toBe(asks);
      if (asks) expect(again.terminal.said.join("\n")).toContain("in this order: first close");
      expect(await headOf(dirs.campaignDir)).toEqual(await reference());
    }, 120_000);

  it("a time already reached is never registered late: nothing is written and it is said plainly", async () => {
    const dirs = await timedCampaign();
    const file = writePopulation(withClose());
    misbehave("refuse");
    await addPopulation(dirs, file);
    vi.restoreAllMocks();
    expect((await advanceTo(dirs, T_CLOSE.value)).code).toBe(0);
    const before = journalOf(dirs);
    const { result, terminal } = await addPopulation(dirs, file, []);
    expect(result.status).toBe("FIRST_CLOSE_PASSED");
    expect(terminal.asked()).toBe(0);
    expect(journalOf(dirs)).toBe(before);
  }, 120_000);

  it("whatever file operation it is cut at, before or after, it converges on the uninterrupted campaign", async () => {
    const expected = await reference();
    const file = writePopulation(withClose());
    const plain = instrumentFs(nodeFs);
    await addPopulation(await timedCampaign(), writePopulation(populationDoc()), ["confirm"], {
      campaignFs: plain.fs,
    });
    const whole = instrumentFs(nodeFs);
    await addPopulation(await timedCampaign(), file, ["confirm"], { campaignFs: whole.fs });
    const added = whole.count() - plain.count();
    expect(added).toBeGreaterThan(1);
    const seen = new Set<string>();
    // the earlier stages' own cuts are proved in initial-population-recovery.test.ts; these reach from the Cohort's commit to the end
    for (let failAt = whole.count() - 3 * added; failAt <= whole.count(); failAt++)
      for (const when of ["before", "after"] as const) {
        const dirs = await timedCampaign();
        const cut = instrumentFs(nodeFs, { failAt, when });
        seen.add(
          (await addPopulation(dirs, file, ["confirm"], { campaignFs: cut.fs })).result.status,
        );
        crashedHolder(dirs);
        const again = await addPopulation(dirs, file, ["confirm"], { reclaimStaleLock: true });
        expect(again.result.status, `${failAt} ${when}`).toBe("POPULATION_READY");
        expect(await headOf(dirs.campaignDir), `${failAt} ${when}`).toEqual(expected);
      }
    expect(seen.size).toBeGreaterThan(1);
  }, 240_000);
});
