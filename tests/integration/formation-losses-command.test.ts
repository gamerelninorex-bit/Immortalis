// FORCE-2a — the GM's console path for deaths in a formation (brief revision 3, §7 cases 1, 3 and 5, and T4's demand rule), over a campaign
// the shipped commands built. No fixture owner and no owner call of the test's own writes anything here, except where a name says so.
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  militaryForceEventsKey,
  militaryLossRegisterKey,
  populationLedgerKey,
} from "@immortalis/contracts";
import { PopulationAdapter, nodeFs } from "@immortalis/engine";
import { changeFormation, type FormationStatus } from "@immortalis/operator";
import { at, instrumentFs } from "@immortalis/testkit";
import {
  addDemand,
  demandDoc,
  held as demandHeld,
  reserveDoc,
  unitCarrier,
  writeDemand,
  writeReserve,
} from "../support/initial-local-demand.ts";
import {
  COHORT_ID,
  LEDGER_ID,
  LOCALITY_CAMPAIGN,
  T_CLOSE,
  T_OPEN,
  bindPlayer,
  headOf,
  openOrdinary,
  populationArgs,
  populationDoc,
  timedCampaign,
  writePopulation,
} from "../support/initial-population.ts";
import { runShipped, type LocalityDirs } from "../support/locality.ts";
import { scriptedTerminal, type Reply } from "../support/operator.ts";
import { addReserve } from "../support/production-reserve.ts";
import { tempDir } from "../support/tmp.ts";

const MUSTER = {
  kind: "MUSTER",
  ledger_id: LEDGER_ID,
  formation: {
    formation_id: "company",
    command_mechanism: "An elder is followed by consent.",
    purpose: "Watch the ford.",
  },
  unit_ids: ["unit-01", "unit-02", "unit-04"],
  ruling: "The three households nearest the ford answer the elder's call.",
};
const LOSSES = {
  kind: "LOSSES",
  formation_id: "company",
  unit_ids: ["unit-02", "unit-04"],
  statement: "The far bank gave way under them.",
  ruling: "They drowned at the ford; I rule them dead.",
};
const COUNT_AT = 200;
const COUNT = {
  kind: "COUNT",
  ledger_id: LEDGER_ID,
  at: at(COUNT_AT),
  reason: "The households reckon their dead at the next new moon.",
};
const DISBAND = { kind: "DISBAND", ledger_id: LEDGER_ID, formation_id: "company" };

function fileOf(act: unknown): string {
  const file = join(tempDir("immortalis-formation-"), "act.json");
  writeFileSync(
    file,
    JSON.stringify({ format: "immortalis-formation-act", format_version: 1, act }),
  );
  chmodSync(file, 0o600);
  return file;
}
const common = (dirs: LocalityDirs) => populationArgs(dirs, "").slice(1, -2);
const target = (value: number) => ["--target-unit", T_OPEN.unit, "--target-value", String(value)];
const nullAdvance = (dirs: LocalityDirs, value: number) =>
  runShipped(["null-advance", ...common(dirs), ...target(value)], ["confirm"]);

/** Shipped commands only: locality, time, population with its first close, a reserve, then the advance that earns the close. */
let template: LocalityDirs;
beforeAll(async () => {
  template = await timedCampaign();
  const first_close = { at: T_CLOSE, statement: "The evening reckoning." };
  const file = writePopulation({ ...populationDoc(), first_close });
  expect((await runShipped(populationArgs(template, file), ["confirm"])).code).toBe(0);
  const reserve = await addReserve(template, writeReserve(reserveDoc()));
  expect(reserve.result.status).toBe("RESERVE_READY");
  expect((await nullAdvance(template, T_CLOSE.value)).code).toBe(0);
}, 120_000);

const fresh = (from = template): LocalityDirs => {
  const root = dirname(from.campaignDir);
  const dir = tempDir("immortalis-losses-campaign-");
  const move = (path: string) => {
    const to = join(dir, path.slice(root.length + 1));
    cpSync(path, to, { recursive: true, preserveTimestamps: true });
    chmodSync(to, 0o700);
    return to;
  };
  return { ...from, campaignDir: move(from.campaignDir), operatorDir: move(from.operatorDir) };
};
async function change(
  dirs: LocalityDirs,
  act: unknown,
  replies: Reply[] = ["confirm"],
  over: Partial<Parameters<typeof changeFormation>[0]> = {},
) {
  const terminal = scriptedTerminal(...replies);
  const result = await changeFormation({
    campaignDir: dirs.campaignDir,
    operatorDir: dirs.operatorDir,
    campaignId: LOCALITY_CAMPAIGN,
    formationFile: typeof act === "string" ? act : fileOf(act),
    terminal,
    ...over,
  });
  return { ...result, terminal };
}
async function setUp(dirs: LocalityDirs, ...acts: [unknown, FormationStatus][]) {
  for (const [act, status] of acts) expect((await change(dirs, act)).status).toBe(status);
  return dirs;
}
const MUSTERED: [unknown, FormationStatus] = [MUSTER, "FORMATION_CHANGED"];
const LOST: [unknown, FormationStatus] = [LOSSES, "FORMATION_LOSSES_RECORDED"];
const COUNTED: [unknown, FormationStatus] = [COUNT, "FORMATION_COUNT_REGISTERED"];
const journalOf = (dirs: LocalityDirs) =>
  readFileSync(join(dirs.campaignDir, "journal.jsonl"), "utf8");
const crashedHolder = (dirs: LocalityDirs) => {
  const lock = join(dirs.campaignDir, "LOCK");
  const pid = spawnSync(process.execPath, ["-e", ""]).pid; // provably no running process
  if (existsSync(lock))
    writeFileSync(lock, `${JSON.stringify({ pid, campaign_id: LOCALITY_CAMPAIGN })}\n`);
};
/** The ledger and its residency Cohort, read by a fresh verified open. */
const peopleIn = async (dirs: LocalityDirs) => {
  const c = await openOrdinary(dirs.campaignDir);
  const { units } = c.store.getFact(populationLedgerKey(LEDGER_ID))!.value as {
    units: { unit_id: string }[];
  };
  const cohort = new PopulationAdapter(c.store).cohort(LEDGER_ID, COHORT_ID)!.value.result!;
  const violations = c.verify();
  await c.close();
  return { units: units.map((u) => u.unit_id), residents: cohort.members, violations };
};

describe("case 1: the whole path through the shipped binary, a new process for every step", () => {
  it("muster, losses, count, advance, reopen: the ledger drops by exactly the dead and the company still names them", async () => {
    const dirs = fresh();
    const run = async (act: unknown, status = "FORMATION_CHANGED") => {
      const r = await runShipped(
        ["change-formation", ...common(dirs), "--formation-file", fileOf(act)],
        ["confirm"],
      );
      expect(r.stdout + r.stderr).toContain(`STATUS ${status}`);
      expect(r.code).toBe(0);
      return r.stdout;
    };
    const read = async () => {
      const r = await runShipped(["formation-status", ...common(dirs), "--formation", "company"]);
      expect(r.code).toBe(0);
      return r.stdout;
    };
    await run(MUSTER);
    const ruled = await run(LOSSES, "FORMATION_LOSSES_RECORDED");
    expect(ruled).toContain("your ruling as GM that these people died of it");
    expect(ruled).toContain("A recorded death cannot be taken back.");
    expect(ruled).toContain("PROGRESS losses COMMITTED");
    expect(await read()).toContain('"unit-02": DEAD, not yet counted');
    // the ruling moved no time and counted nobody
    const all = ["unit-01", "unit-02", "unit-03", "unit-04", "unit-05"];
    expect(await peopleIn(dirs)).toEqual({
      units: all,
      residents: ["unit-01", "unit-02", "unit-03"],
      violations: [],
    });
    const stated = await run(COUNT, "FORMATION_COUNT_REGISTERED");
    expect(stated).toContain('not yet counted by Population: "unit-02", "unit-04"');
    expect(stated).toContain("Nothing computed or suggested the time.");
    expect(stated).toMatch(/this file's count, for canonical time 200 .*: not yet run/);

    // case 6: one unit short runs nothing; the advance that reaches it does
    expect((await nullAdvance(dirs, COUNT_AT - 1)).code).toBe(0);
    expect((await peopleIn(dirs)).units).toEqual(all);
    expect((await nullAdvance(dirs, COUNT_AT)).code).toBe(0);
    expect(await peopleIn(dirs)).toEqual({
      units: ["unit-01", "unit-03", "unit-05"],
      residents: ["unit-01", "unit-03"],
      violations: [],
    });
    const counted = await read();
    expect(counted).toContain("members recorded: 3; still in the ledger: 1; missing: 0");
    expect(counted).toContain('"unit-04": DEAD, and counted');
    await run(DISBAND);
    const after = await read();
    expect(after).toContain("deaths ruled in this formation: 2");
    expect(after).toMatch(/"unit-02": at canonical time 160 .*, counted: "The far bank gave way/);
  }, 180_000);

  it("works in play, with a player character bound: that character's own advance is proved over a journey, on fixture evidence", async () => {
    const dirs = fresh();
    await bindPlayer(dirs);
    await setUp(dirs, MUSTERED, LOST, COUNTED);
  }, 60_000);
});

describe("what is refused writes nothing", () => {
  it("an incomplete or scored act, a declined one, and one an owner refuses", async () => {
    const dirs = await setUp(fresh(), MUSTERED);
    const before = journalOf(dirs);
    const file = "FORMATION_FILE_REFUSED";
    const cases: [unknown, Reply[], FormationStatus, string?][] = [
      [{ ...LOSSES, ruling: undefined }, [], file],
      [{ ...LOSSES, ruling: "" }, [], file],
      [{ ...LOSSES, statement: undefined }, [], file],
      [{ ...LOSSES, unit_ids: [] }, [], file],
      [{ ...LOSSES, casualty_rate: 0.5 }, [], file],
      [{ ...LOSSES, at: at(150) }, [], file],
      [{ ...LOSSES, authority: { role: "role.player" } }, [], file],
      [{ ...COUNT, reason: undefined }, [], file],
      [{ ...COUNT, at: undefined }, [], file],
      [{ ...COUNT, every: 30 }, [], file],
      [LOSSES, ["decline"], "DECLINED"],
      [LOSSES, ["eof"], "DECLINED"],
      [
        { ...LOSSES, unit_ids: ["unit-01", "unit-03"] },
        ["confirm"],
        "FORMATION_REFUSED",
        "UNIT_NOT_A_MEMBER",
      ],
      [{ ...LOSSES, formation_id: "nobody" }, ["confirm"], "FORMATION_REFUSED", "NO_FORMATION"],
      [COUNT, ["confirm"], "FORMATION_REFUSED", "NO_UNCOUNTED_DEATH"],
    ];
    for (const [act, replies, status, code] of cases) {
      const r = await change(dirs, act, replies);
      expect([r.status, r.code], JSON.stringify(act)).toEqual([status, code]);
    }
    expect(journalOf(dirs)).toBe(before);
    await setUp(dirs, LOST);
    const lost = journalOf(dirs);
    const again = await change(dirs, { ...LOSSES, statement: "They ran, and were caught." });
    expect([again.status, again.code]).toEqual(["FORMATION_REFUSED", "UNIT_DEAD"]);
    expect(again.details.join()).toContain("unit-02's death is already recorded");
    for (const value of [T_CLOSE.value, T_CLOSE.value - 1]) {
      const r = await change(dirs, { ...COUNT, at: at(value) });
      expect([r.status, r.code]).toEqual(["FORMATION_REFUSED", "COUNT_NOT_LATER"]);
    }
    expect(journalOf(dirs)).toBe(lost);
  }, 120_000);
});

describe("case 5: interruption, retry and a file used again", () => {
  for (const [name, setup, act, status] of [
    ["a loss", [MUSTERED], ...LOST],
    ["a count", [MUSTERED, LOST], ...COUNTED],
  ] as const)
    it(`${name}, cut before and after every file operation, converges on the uninterrupted campaign`, async () => {
      const start = await setUp(fresh(), ...setup);
      const whole = instrumentFs(nodeFs);
      const reference = fresh(start);
      const file = fileOf(act);
      expect((await change(reference, file, ["confirm"], { campaignFs: whole.fs })).status).toBe(
        status,
      );
      const expected = await headOf(reference.campaignDir);
      const seen = new Set<string>();
      for (let failAt = 1; failAt <= whole.count(); failAt++)
        for (const when of ["before", "after"] as const) {
          const dirs = fresh(start);
          const cut = instrumentFs(nodeFs, { failAt, when });
          seen.add((await change(dirs, file, ["confirm"], { campaignFs: cut.fs })).status);
          crashedHolder(dirs);
          const c = await openOrdinary(dirs.campaignDir).catch(() => null);
          if (c) {
            // the event and its entries are both there or neither is
            const has = (key: string) => c.store.getFact(key) !== undefined;
            expect(has(militaryForceEventsKey(LEDGER_ID))).toBe(
              has(militaryLossRegisterKey(LEDGER_ID)),
            );
            await c.close();
          }
          const again = await change(dirs, file, ["confirm"], { reclaimStaleLock: true });
          expect(again.status, `${failAt} ${when}`).toBe(status);
          expect(await headOf(dirs.campaignDir), `${failAt} ${when}`).toEqual(expected);
        }
      expect(seen.has("FORMATION_OUTCOME_UNKNOWN")).toBe(true);
    }, 240_000);

  it("a file used again repeats nothing and says so, before and after its count ran", async () => {
    const dirs = await setUp(fresh(), MUSTERED, LOST);
    const used = "this file was used before";
    const reread = async ([act, status]: [unknown, FormationStatus]) => {
      const before = journalOf(dirs);
      const r = await change(dirs, act, []);
      expect([r.status, r.terminal.asked()]).toEqual([status, 0]);
      expect(r.details[0]).toContain(used);
      expect(journalOf(dirs)).toBe(before);
      return r.details.join("\n");
    };
    expect(await reread(LOST)).toContain('not yet counted by Population: "unit-02", "unit-04"');
    const first = await change(dirs, COUNT);
    expect(first.details.join()).not.toContain(used);
    expect(await reread(COUNTED)).toMatch(/this file's count.*: not yet run/);
    // a second count is refused while the first is pending, under any other file
    const other = await change(dirs, { ...COUNT, reason: "Again." });
    expect([other.status, other.code]).toEqual(["FORMATION_REFUSED", "COUNT_PENDING"]);
    expect((await nullAdvance(dirs, COUNT_AT)).code).toBe(0);
    const ran = await reread(COUNTED);
    expect(ran).toMatch(/this file's count.*: has run/);
    expect(ran).toContain("not yet counted by Population: none");
    // a later death: the old COUNT file still names the count that ran, and says that this death is not in it
    const later = { ...LOSSES, unit_ids: ["unit-01"], statement: "The fever that followed." };
    await setUp(dirs, [later, "FORMATION_LOSSES_RECORDED"]);
    const stale = await reread(COUNTED);
    expect(stale).toMatch(/this file's count.*: has run/);
    expect(stale).toContain('not yet counted by Population: "unit-01"');
    expect(stale).toContain("next count of this ledger: none registered");
    await setUp(dirs, [{ ...COUNT, at: at(COUNT_AT + 40) }, "FORMATION_COUNT_REGISTERED"]);
    expect((await nullAdvance(dirs, COUNT_AT + 60)).code).toBe(0);
    expect(await peopleIn(dirs)).toEqual({
      units: ["unit-03", "unit-05"],
      residents: ["unit-03"],
      violations: [],
    });
  }, 180_000);
});

describe("T4: a carrier recorded dead", () => {
  const doc = (unit: string) => {
    const d = demandDoc();
    d.demand.carrier = unitCarrier(unit);
    d.production.completion_at = at(COUNT_AT + 100);
    return writeDemand(d);
  };

  it("carries no new demand; a living one does", async () => {
    const dirs = await setUp(fresh(), MUSTERED, LOST);
    const before = journalOf(dirs);
    const { result } = await addDemand(dirs, doc("unit-02"));
    expect(result.status).toBe("CARRIER_NOT_COMMITTED");
    expect(result.details.join()).toContain("unit-02 is recorded dead");
    expect(journalOf(dirs)).toBe(before);
    expect((await addDemand(dirs, doc("unit-01"))).result.status).toBe("LOCAL_DEMAND_READY");
  }, 120_000);

  it("known limit: a demand already carried when the carrier died stands, and its own command still finishes its start", async () => {
    const start = await setUp(fresh(), MUSTERED);
    const file = doc("unit-02");
    const whole = instrumentFs(nodeFs);
    await addDemand(fresh(start), file, ["confirm"], { campaignFs: whole.fs });
    let left: LocalityDirs | undefined;
    for (let failAt = 1; failAt <= whole.count() && !left; failAt++) {
      const dirs = fresh(start);
      const { fs } = instrumentFs(nodeFs, { failAt, when: "before" });
      await addDemand(dirs, file, ["confirm"], { campaignFs: fs });
      crashedHolder(dirs);
      const h = await demandHeld(dirs.campaignDir).catch(() => null);
      if (h?.demand && !h.operation) left = dirs;
    }
    expect(left, "a cut left the demand without its start").toBeDefined();
    await change(left!, LOSSES, ["confirm"], { reclaimStaleLock: true });
    expect((await addDemand(left!, file)).result.status).toBe("LOCAL_DEMAND_READY");
    expect(await demandHeld(left!.campaignDir)).toMatchObject({ demand: true, operation: true });
  }, 180_000);
});
