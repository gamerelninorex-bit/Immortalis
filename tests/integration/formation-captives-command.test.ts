// FORCE-2b — the GM's console path for captives (brief revision 2, §7 cases 1 and 6, C8 and D9), over a campaign the shipped commands built.
// No fixture owner and no owner call of the test's own writes anything here.
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  militaryCaptureEventsKey,
  personCustodyKey,
  type CaptureEventRecord,
  type PersonCustody,
} from "@immortalis/contracts";
import { nodeFs } from "@immortalis/engine";
import { changeFormation, type FormationStatus } from "@immortalis/operator";
import { at, instrumentFs } from "@immortalis/testkit";
import {
  LEDGER_ID,
  LOCALITY_CAMPAIGN,
  T_CLOSE,
  T_OPEN,
  headOf,
  openOrdinary,
  populationArgs,
  populationDoc,
  timedCampaign,
  writePopulation,
} from "../support/initial-population.ts";
import { runShipped, type LocalityDirs } from "../support/locality.ts";
import { scriptedTerminal, type Reply } from "../support/operator.ts";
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
const CAPTURE = {
  kind: "CAPTURE",
  formation_id: "company",
  unit_ids: ["unit-04", "unit-02"],
  statement: "Riders took them at the ford.",
  restraint: "Hands bound, on foot behind the horses.",
  ruling: "They are taken; I rule it so.",
};
const RELEASE = {
  kind: "RELEASE",
  ledger_id: LEDGER_ID,
  unit_ids: ["unit-02"],
  statement: "The riders let them go at the crossroads.",
  ruling: "They are free; I rule it so.",
};
const ESCAPE = {
  ...RELEASE,
  kind: "ESCAPE",
  unit_ids: ["unit-04"],
  statement: "They slipped the rope at night.",
};
const DISBAND = { kind: "DISBAND", ledger_id: LEDGER_ID, formation_id: "company" };
const LOSSES = {
  kind: "LOSSES",
  formation_id: "company",
  unit_ids: ["unit-04"],
  statement: "The fever took them on the road.",
  ruling: "They died of it; I rule them dead.",
};
const PAST = "FORMATION_ACT_IS_HISTORY";
const ALONE = "FORMATION_CAPTURE_WITHOUT_CUSTODY";
const RERUN = /rerun|finish it/i;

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
const nullAdvance = async (dirs: LocalityDirs, value: number) =>
  expect(
    (await runShipped(["null-advance", ...common(dirs), ...target(value)], ["confirm"])).code,
  ).toBe(0);

/** Shipped commands only: locality, time, population with its first close, then the advance that earns the close. */
let template: LocalityDirs;
beforeAll(async () => {
  template = await timedCampaign();
  const first_close = { at: T_CLOSE, statement: "The evening reckoning." };
  const file = writePopulation({ ...populationDoc(), first_close });
  expect((await runShipped(populationArgs(template, file), ["confirm"])).code).toBe(0);
  await nullAdvance(template, T_CLOSE.value);
}, 120_000);

const fresh = (from = template): LocalityDirs => {
  const root = dirname(from.campaignDir);
  const dir = tempDir("immortalis-captives-campaign-");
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
  return { ...result, said: [...result.details, result.message].join("\n"), terminal };
}
type Step = [unknown, FormationStatus];
async function setUp(dirs: LocalityDirs, ...acts: Step[]) {
  for (const [act, status] of acts) expect((await change(dirs, act)).status).toBe(status);
  return dirs;
}
const MUSTERED: Step = [MUSTER, "FORMATION_CHANGED"];
const TAKEN: Step = [CAPTURE, "FORMATION_CAPTIVES_TAKEN"];
const FREED: Step = [RELEASE, "FORMATION_CAPTIVES_FREED"];
const journalOf = (dirs: LocalityDirs) =>
  readFileSync(join(dirs.campaignDir, "journal.jsonl"), "utf8");
const crashedHolder = (dirs: LocalityDirs) => {
  const lock = join(dirs.campaignDir, "LOCK");
  const pid = spawnSync(process.execPath, ["-e", ""]).pid; // provably no running process
  if (existsSync(lock))
    writeFileSync(lock, `${JSON.stringify({ pid, campaign_id: LOCALITY_CAMPAIGN })}\n`);
};
/** Each person's episodes and the number of capture events, read by a fresh verified open. */
const custodyIn = async (dirs: LocalityDirs) => {
  const c = await openOrdinary(dirs.campaignDir);
  const states = (unit: string) =>
    (
      c.store.getFact(personCustodyKey(LEDGER_ID, unit))?.value as PersonCustody | undefined
    )?.episodes.map((e) => e.state) ?? [];
  const record = c.store.getFact(militaryCaptureEventsKey(LEDGER_ID))?.value;
  const out = {
    events: (record as CaptureEventRecord | undefined)?.events.length ?? 0,
    two: states("unit-02"),
    four: states("unit-04"),
  };
  expect(c.verify()).toEqual([]);
  await c.close();
  return out;
};

describe("case 1: the whole path through the shipped binary, a new process for every step", () => {
  it("muster, capture, reopen: held; release and separately escape: free; a disbanded company still shows its captives", async () => {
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
    expect(await read()).not.toMatch(/captur|captive/i);
    const ruled = await run(CAPTURE, "FORMATION_CAPTIVES_TAKEN");
    for (const words of [
      "whoever holds them is nobody this campaign records: not a player character, a named actor, a formation, an autonomous collective or an institution",
      "Surrender is a choice, and is not ruled here.",
      "Until they are released or escape, nobody can claim them",
      "PROGRESS capture COMMITTED",
      "PROGRESS custody COMMITTED",
    ])
      expect(ruled).toContain(words);
    expect(await custodyIn(dirs)).toEqual({ events: 1, two: ["HELD"], four: ["HELD"] });
    const held = await read();
    expect(held).toContain('"unit-02": HELD CAPTIVE; Population still has them present at');
    expect(held).toContain("captures ruled in this formation: 1");
    // the act before it asks shows who is held already
    const freed = await run(RELEASE, "FORMATION_CAPTIVES_FREED");
    expect(freed).toMatch(/"unit-02": present at .*, but HELD CAPTIVE since canonical time 160/);
    expect(freed).toContain("your ruling as GM that these people were released");
    await run(DISBAND);
    // the company has stood down: the captive is still shown under it, and can still escape
    const after = await read();
    expect(after).toMatch(/"unit-02": released at canonical time 160 .*let them go/);
    expect(after).toContain('"unit-04": held now');
    const escaped = await run(ESCAPE, "FORMATION_CAPTIVES_FREED");
    expect(escaped).toContain("your ruling as GM that these people escaped");
    expect(await read()).toMatch(/"unit-04": escaped at canonical time 160 .*slipped the rope/);
    expect(await custodyIn(dirs)).toEqual({ events: 1, two: ["RELEASED"], four: ["ESCAPED"] });
  }, 180_000);
});

describe("what is refused writes nothing", () => {
  it("an incomplete or widened act, a declined one, and one an owner refuses", async () => {
    const dirs = await setUp(fresh(), MUSTERED);
    const before = journalOf(dirs);
    const file = "FORMATION_FILE_REFUSED";
    const no = "FORMATION_REFUSED";
    const cases: [unknown, Reply[], FormationStatus, string?][] = [
      [{ ...CAPTURE, ruling: undefined }, [], file],
      [{ ...CAPTURE, ruling: "" }, [], file],
      [{ ...CAPTURE, statement: undefined }, [], file],
      [{ ...CAPTURE, restraint: undefined }, [], file],
      [{ ...CAPTURE, unit_ids: [] }, [], file],
      [{ ...CAPTURE, unit_ids: ["unit-02", "unit-02"] }, [], file],
      [{ ...CAPTURE, at: at(150) }, [], file],
      [{ ...CAPTURE, captor: "the riders" }, [], file],
      [{ ...CAPTURE, authority: { role: "role.player" } }, [], file],
      [{ ...RELEASE, ruling: undefined }, [], file],
      [{ ...RELEASE, formation_id: "company" }, [], file],
      [{ ...ESCAPE, ransom: 3 }, [], file],
      [CAPTURE, ["decline"], "DECLINED"],
      [CAPTURE, ["eof"], "DECLINED"],
      [{ ...CAPTURE, unit_ids: ["unit-01", "unit-03"] }, ["confirm"], no, "UNIT_NOT_A_MEMBER"],
      [{ ...CAPTURE, formation_id: "nobody" }, ["confirm"], no, "NO_FORMATION"],
      [RELEASE, ["confirm"], no, "UNIT_NOT_HELD"],
      [ESCAPE, ["confirm"], no, "UNIT_NOT_HELD"],
    ];
    for (const [act, replies, status, code] of cases) {
      const r = await change(dirs, act, replies);
      expect([r.status, r.code], JSON.stringify(act)).toEqual([status, code]);
    }
    expect(journalOf(dirs)).toBe(before);
    await setUp(dirs, TAKEN);
    const taken = journalOf(dirs);
    const again = await change(dirs, { ...CAPTURE, statement: "Other riders took them." });
    expect([again.status, again.code]).toEqual([no, "UNIT_HELD"]);
    expect(again.said).not.toMatch(RERUN);
    expect(journalOf(dirs)).toBe(taken);
  }, 120_000);
});

describe("case 6: a capture cut between its two records", () => {
  /** A campaign cut so that the event is committed and nobody is in custody, and the file that did it. */
  async function cutCapture() {
    const start = await setUp(fresh(), MUSTERED);
    const file = fileOf(CAPTURE);
    const whole = instrumentFs(nodeFs);
    await change(fresh(start), file, ["confirm"], { campaignFs: whole.fs });
    for (let failAt = 1; failAt <= whole.count(); failAt++) {
      const dirs = fresh(start);
      const { fs } = instrumentFs(nodeFs, { failAt, when: "before" });
      await change(dirs, file, ["confirm"], { campaignFs: fs });
      crashedHolder(dirs);
      const left = await custodyIn(dirs).catch(() => null);
      if (left?.events === 1 && left.two.length === 0) return { dirs, file };
    }
    throw new Error("no cut left the event alone");
  }
  const reclaim = { reclaimStaleLock: true };

  it("cut before and after every file operation, the same file converges on the uninterrupted campaign", async () => {
    const start = await setUp(fresh(), MUSTERED);
    const whole = instrumentFs(nodeFs);
    const reference = fresh(start);
    const file = fileOf(CAPTURE);
    const done = await change(reference, file, ["confirm"], { campaignFs: whole.fs });
    expect(done.status).toBe("FORMATION_CAPTIVES_TAKEN");
    const expected = await headOf(reference.campaignDir);
    const seen = new Set<string>();
    for (let failAt = 1; failAt <= whole.count(); failAt++)
      for (const when of ["before", "after"] as const) {
        const dirs = fresh(start);
        const cut = instrumentFs(nodeFs, { failAt, when });
        seen.add((await change(dirs, file, ["confirm"], { campaignFs: cut.fs })).status);
        crashedHolder(dirs);
        const left = await custodyIn(dirs).catch(() => null);
        // custody is of everyone the event names or of nobody, and never without the event
        if (left) {
          expect(left.two).toEqual(left.four);
          if (left.two.length) expect(left.events).toBe(1);
        }
        const again = await change(dirs, file, ["confirm"], reclaim);
        expect(again.status, `${failAt} ${when}`).toBe("FORMATION_CAPTIVES_TAKEN");
        expect(await headOf(dirs.campaignDir), `${failAt} ${when}`).toEqual(expected);
      }
    expect(seen.has("FORMATION_OUTCOME_UNKNOWN")).toBe(true);
  }, 240_000);

  it("once time has moved it is refused, says that the capture stands alone and never to rerun it; a new file succeeds", async () => {
    const { dirs, file } = await cutCapture();
    const status = await runShipped(
      ["formation-status", ...common(dirs), "--formation", "company", "--reclaim-stale-lock"],
      [],
    );
    expect(status.stdout).toContain(
      '"unit-02": custody not recorded, so never held by this capture',
    );
    await nullAdvance(dirs, T_CLOSE.value + 5);
    const before = journalOf(dirs);
    for (let i = 0; i < 2; i++) {
      const r = await change(dirs, file, ["confirm"], reclaim);
      expect([r.status, r.code]).toEqual([ALONE, "EVENT_TIME_PASSED"]);
      expect(r.said).toContain("nobody is held by it and this file will not make it so");
      expect(r.said).not.toMatch(RERUN);
    }
    expect(journalOf(dirs)).toBe(before);
    expect(await custodyIn(dirs)).toEqual({ events: 1, two: [], four: [] });
    await setUp(dirs, [
      { ...CAPTURE, statement: "Riders took them, a day on." },
      "FORMATION_CAPTIVES_TAKEN",
    ]);
    expect(await custodyIn(dirs)).toEqual({ events: 2, two: ["HELD"], four: ["HELD"] });
    // the first file is history for good: its people are held now, but not by its capture
    const late = await change(dirs, file, ["confirm"]);
    expect([late.status, late.code]).toEqual([ALONE, "UNIT_HELD"]);
    expect(late.said).not.toMatch(RERUN);
    expect((await custodyIn(dirs)).events).toBe(2);
  }, 240_000);
});

describe("C8: a file used again", () => {
  it("while what it did still stands is read back as done and writes nothing; afterwards it is history and no success", async () => {
    const dirs = await setUp(fresh(), MUSTERED, TAKEN);
    const reread = async (act: unknown, status: FormationStatus) => {
      const before = journalOf(dirs);
      const r = await change(dirs, act, []);
      expect([r.status, r.terminal.asked()]).toEqual([status, 0]);
      expect(r.details[0]).toContain("this file was used before");
      expect(journalOf(dirs)).toBe(before);
      return r.said;
    };
    expect(await reread(...TAKEN)).toContain('"unit-02": held now');
    await setUp(dirs, FREED);
    // the capture's two people are no longer both held by it
    expect(await reread(CAPTURE, PAST)).toMatch(/"unit-02": released at canonical time 160/);
    await reread(...FREED);
    const second = { ...CAPTURE, unit_ids: ["unit-02"], statement: "They were taken again." };
    await setUp(dirs, [second, "FORMATION_CAPTIVES_TAKEN"]);
    // capture, release, capture again: the first release file and the first capture file neither write nor claim to be done
    expect(await reread(RELEASE, PAST)).toContain('"unit-02": held now');
    await reread(CAPTURE, PAST);
    await reread(second, "FORMATION_CAPTIVES_TAKEN");
    expect(await custodyIn(dirs)).toEqual({
      events: 2,
      two: ["RELEASED", "HELD"],
      four: ["HELD"],
    });
    // the binary says so with its exit code too
    const past = await runShipped(
      ["change-formation", ...common(dirs), "--formation-file", fileOf(RELEASE)],
      [],
    );
    expect(past.stdout + past.stderr).toContain(`STATUS ${PAST}`);
    expect(past.stdout + past.stderr).toContain("NOT done now");
    expect(past.code).not.toBe(0);
    // a different ruling, in different words, is a new act
    await setUp(dirs, [
      { ...RELEASE, statement: "The riders let them go once more." },
      "FORMATION_CAPTIVES_FREED",
    ]);
    await reread(RELEASE, PAST);
    // a death while held ends what the capture left as well
    await setUp(dirs, [LOSSES, "FORMATION_LOSSES_RECORDED"]);
    expect(await reread(CAPTURE, PAST)).toContain('"unit-04": died while held');
  }, 180_000);
});

describe("D9: a captive's death after their company has stood down", () => {
  const confirmation = async (dirs: LocalityDirs, act: unknown) => {
    const r = await change(dirs, act, ["decline"]);
    expect(r.status).toBe("DECLINED");
    return r.terminal.said.join("\n");
  };
  it("is confirmed in words that are true of it; nobody else of that company can be named", async () => {
    const dirs = await setUp(fresh(), MUSTERED, TAKEN, FREED);
    const roll = "they stay on this formation's roll";
    expect(await confirmation(dirs, LOSSES)).toContain(roll);
    await setUp(dirs, [DISBAND, "FORMATION_CHANGED"]);
    const said = await confirmation(dirs, LOSSES);
    expect(said).not.toContain(roll);
    expect(said).toContain("This formation has stood down and has no roll");
    for (const unit of ["unit-01", "unit-02"]) {
      const r = await change(dirs, { ...LOSSES, unit_ids: [unit] });
      expect([r.status, r.code]).toEqual(["FORMATION_REFUSED", "FORMATION_RETIRED"]);
    }
    const lost = await change(dirs, LOSSES);
    expect(lost.status).toBe("FORMATION_LOSSES_RECORDED");
    expect(lost.said).toContain('"unit-04": died while held');
    const count = { kind: "COUNT", ledger_id: LEDGER_ID, at: at(200), reason: "The new moon." };
    await setUp(dirs, [count, "FORMATION_COUNT_REGISTERED"]);
    await nullAdvance(dirs, 200);
    const late = await change(dirs, { ...ESCAPE, statement: "They were seen alive." });
    expect([late.status, late.code]).toEqual(["FORMATION_REFUSED", "UNIT_DEAD"]);
  }, 180_000);

  it("and of a detachment that has returned to its parent", async () => {
    const detach = {
      kind: "DETACH",
      from: "company",
      formation: { ...MUSTER.formation, formation_id: "picket" },
      unit_ids: ["unit-04"],
    };
    const dirs = await setUp(
      fresh(),
      MUSTERED,
      [detach, "FORMATION_CHANGED"],
      [{ ...CAPTURE, formation_id: "picket", unit_ids: ["unit-04"] }, "FORMATION_CAPTIVES_TAKEN"],
      [{ kind: "RECOMBINE", formation_id: "picket" }, "FORMATION_CHANGED"],
    );
    expect(await confirmation(dirs, { ...LOSSES, formation_id: "picket" })).toContain(
      "This formation has stood down and has no roll",
    );
    await setUp(dirs, [{ ...LOSSES, formation_id: "picket" }, "FORMATION_LOSSES_RECORDED"]);
  }, 120_000);
});
