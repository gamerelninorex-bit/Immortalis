// FORCE-1a — the GM's console path (brief revision 2, §6 cases 1, 3, 4, 5, 6, 7 and 8) over a population the shipped operator commands
// seeded and a first close a shipped advance earned. No fixture owner and no owner call of the test's own writes anything here.
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { militaryFormationKey, populationCommitmentKey } from "@immortalis/contracts";
import { nodeFs } from "@immortalis/engine";
import { changeFormation, formationStatus, type FormationStatus } from "@immortalis/operator";
import { instrumentFs } from "@immortalis/testkit";
import {
  LEDGER_ID,
  LOCALITY_CAMPAIGN,
  T_CLOSE,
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
import { tempDir } from "../support/tmp.ts";

const formation = (formation_id: string) => ({
  formation_id,
  command_mechanism: "An elder is followed by consent.",
  purpose: "Watch the ford.",
});
const MUSTER = {
  kind: "MUSTER",
  ledger_id: LEDGER_ID,
  formation: formation("company"),
  unit_ids: ["unit-03", "unit-01", "unit-02"],
  ruling: "The three households nearest the ford answer the elder's call.",
};
const DISBAND = { kind: "DISBAND", ledger_id: LEDGER_ID, formation_id: "company" };

function fileOf(act: unknown, mode = 0o600): string {
  const file = join(tempDir("immortalis-formation-"), "act.json");
  writeFileSync(
    file,
    JSON.stringify({ format: "immortalis-formation-act", format_version: 1, act }),
  );
  chmodSync(file, mode);
  return file;
}

let template: LocalityDirs;
/** Shipped commands only: locality, time, population with its first close, then the explicit advance that earns the close. */
beforeAll(async () => {
  template = await timedCampaign();
  const first_close = { at: T_CLOSE, statement: "The evening reckoning." };
  const file = writePopulation({ ...populationDoc(), first_close });
  const args = populationArgs(template, file);
  expect((await runShipped(args, ["confirm"])).code).toBe(0);
  const target = ["--target-unit", T_CLOSE.unit, "--target-value", String(T_CLOSE.value)];
  const to = ["null-advance", ...args.slice(1, -2), ...target];
  expect((await runShipped(to, ["confirm"])).code).toBe(0);
}, 120_000);

const fresh = (): LocalityDirs => {
  const root = dirname(template.campaignDir);
  const dir = tempDir("immortalis-formation-campaign-");
  const move = (path: string) => {
    const to = join(dir, path.slice(root.length + 1));
    cpSync(path, to, { recursive: true, preserveTimestamps: true });
    chmodSync(to, 0o700);
    return to;
  };
  return {
    ...template,
    campaignDir: move(template.campaignDir),
    operatorDir: move(template.operatorDir),
  };
};
const params = (dirs: LocalityDirs) => ({
  campaignDir: dirs.campaignDir,
  operatorDir: dirs.operatorDir,
  campaignId: LOCALITY_CAMPAIGN,
});
async function change(
  dirs: LocalityDirs,
  act: unknown,
  replies: Reply[] = ["confirm"],
  over: Partial<Parameters<typeof changeFormation>[0]> = {},
) {
  const terminal = scriptedTerminal(...replies);
  const result = await changeFormation({
    ...params(dirs),
    formationFile: typeof act === "string" ? act : fileOf(act),
    terminal,
    ...over,
  });
  return { ...result, terminal };
}
const journalOf = (dirs: LocalityDirs) =>
  readFileSync(join(dirs.campaignDir, "journal.jsonl"), "utf8");
const crashedHolder = (dirs: LocalityDirs) => {
  const lock = join(dirs.campaignDir, "LOCK");
  const pid = spawnSync(process.execPath, ["-e", ""]).pid; // provably no running process
  if (existsSync(lock))
    writeFileSync(lock, `${JSON.stringify({ pid, campaign_id: LOCALITY_CAMPAIGN })}\n`);
};

describe("the GM raises, splits, recombines, reads and disbands a company", () => {
  it("through the shipped binary, across separate processes", async () => {
    const dirs = fresh();
    const base = populationArgs(dirs, "").slice(1, -2);
    const run = async (act: unknown) => {
      const r = await runShipped(
        ["change-formation", ...base, "--formation-file", fileOf(act)],
        ["confirm"],
      );
      expect(r.stdout + r.stderr).toContain("STATUS FORMATION_CHANGED");
      expect(r.code).toBe(0);
      return r.stdout;
    };
    const read = async (id: string) => {
      const r = await runShipped(["formation-status", ...base, "--formation", id]);
      expect(r.code).toBe(0);
      return r.stdout;
    };
    const said = await run(MUSTER);
    expect(said).toContain("your ruling as GM that these people assemble");
    expect(said).toContain("PROGRESS claim COMMITTED");
    const whole = await read("company");
    expect(whole).toContain("members recorded: 3; still in the ledger: 3; missing: 0");
    expect(whole).toContain('"unit-02": present at "place-quay"');
    expect(whole).toContain("not modelled, so not reported: cohesion");
    const picket = { from: "company", formation: formation("picket"), unit_ids: ["unit-02"] };
    await run({ kind: "DETACH", ...picket });
    expect(await read("company")).toContain('active detachments: "picket"');
    await run({ kind: "RECOMBINE", formation_id: "picket" });
    const stood = await run(DISBAND);
    expect(stood.indexOf("PROGRESS stand-down")).toBeLessThan(stood.indexOf("PROGRESS release"));
    expect(stood).toContain("commitments: 0");
    await run({ ...MUSTER, formation: formation("second") });
    expect(
      (await runShipped(["formation-status", ...base, "--formation", "nobody"])).stdout,
    ).toContain("FORMATION_NOT_HELD");
  }, 120_000);

  it("works in play, with a player character bound, who can never be named", async () => {
    const dirs = fresh();
    await bindPlayer(dirs);
    expect((await change(dirs, MUSTER)).status).toBe("FORMATION_CHANGED");
  }, 60_000);
});

describe("what is refused writes nothing", () => {
  it("an incomplete act, an untrusted file, a declined act and an act an owner refuses", async () => {
    const dirs = fresh();
    const before = journalOf(dirs);
    const link = join(tempDir(), "link.json");
    symlinkSync(fileOf(MUSTER), link);
    const cases: [unknown, Reply[], FormationStatus, string?][] = [
      [{ ...MUSTER, ruling: undefined }, [], "FORMATION_FILE_REFUSED"],
      [{ ...MUSTER, ruling: "" }, [], "FORMATION_FILE_REFUSED"],
      [{ ...MUSTER, authority: { role: "role.player" } }, [], "FORMATION_FILE_REFUSED"],
      [{ ...MUSTER, strength: 3 }, [], "FORMATION_FILE_REFUSED"],
      [{ ...MUSTER, unit_ids: ["unit-01", "unit-01"] }, [], "FORMATION_FILE_REFUSED"],
      [fileOf(MUSTER, 0o666), [], "FORMATION_FILE_REFUSED"],
      [link, [], "FORMATION_FILE_REFUSED"],
      [MUSTER, ["decline"], "DECLINED"],
      [MUSTER, ["eof"], "DECLINED"],
      [
        { ...MUSTER, unit_ids: ["stranger"] },
        ["confirm"],
        "FORMATION_REFUSED",
        "UNIT_NOT_IN_LEDGER",
      ],
      [
        { ...MUSTER, ledger_id: "nowhere" },
        ["confirm"],
        "FORMATION_REFUSED",
        "NO_POPULATION_CLOSE",
      ],
      [DISBAND, ["confirm"], "FORMATION_REFUSED", "NO_COMMITMENT"],
      [{ kind: "RECOMBINE", formation_id: "x" }, ["confirm"], "FORMATION_REFUSED", "NO_FORMATION"],
    ];
    for (const [act, replies, status, code] of cases) {
      const r = await change(dirs, act, replies);
      expect([r.status, r.code], JSON.stringify(act)).toEqual([status, code]);
    }
    expect(journalOf(dirs)).toBe(before);
  }, 60_000);

  it("a second company with one of the same people; a stale file after the company is gone", async () => {
    const dirs = fresh();
    expect((await change(dirs, MUSTER)).status).toBe("FORMATION_CHANGED");
    const held = journalOf(dirs);
    const second = { ...MUSTER, formation: formation("second"), unit_ids: ["unit-01"] };
    expect((await change(dirs, second)).status).toBe("FORMATION_REFUSED");
    // the same file again is the same act: verified, not asked, not repeated
    const again = await change(dirs, MUSTER, []);
    expect([again.status, again.terminal.asked()]).toEqual(["FORMATION_CHANGED", 0]);
    expect(journalOf(dirs)).toBe(held);
    expect((await change(dirs, DISBAND)).status).toBe("FORMATION_CHANGED");
    const gone = journalOf(dirs);
    expect((await change(dirs, MUSTER, [])).details.join()).toContain("RETIRED");
    expect((await change(dirs, { ...MUSTER, ruling: "Again." })).code).toBe("FORMATION_ID_USED");
    expect(journalOf(dirs)).toBe(gone);
  }, 60_000);
});

describe("an interrupted act is finished or let go, never doubled or lost", () => {
  for (const [name, setup, act] of [
    ["a muster", [], MUSTER],
    ["a stand-down", [MUSTER], DISBAND],
  ] as const)
    it(`${name}, cut before and after every file operation, converges on the uninterrupted campaign`, async () => {
      const prepared = async () => {
        const dirs = fresh();
        for (const a of setup) expect((await change(dirs, a)).status).toBe("FORMATION_CHANGED");
        return dirs;
      };
      const whole = instrumentFs(nodeFs);
      const reference = await prepared();
      expect((await change(reference, act, ["confirm"], { campaignFs: whole.fs })).status).toBe(
        "FORMATION_CHANGED",
      );
      const expected = await headOf(reference.campaignDir);
      const file = fileOf(act);
      const seen = new Set<string>();
      for (let failAt = 1; failAt <= whole.count(); failAt++)
        for (const when of ["before", "after"] as const) {
          const dirs = await prepared();
          const cut = instrumentFs(nodeFs, { failAt, when });
          seen.add((await change(dirs, file, ["confirm"], { campaignFs: cut.fs })).status);
          crashedHolder(dirs);
          const again = await change(dirs, file, ["confirm"], { reclaimStaleLock: true });
          expect(again.status, `${failAt} ${when}`).toBe("FORMATION_CHANGED");
          expect(await headOf(dirs.campaignDir), `${failAt} ${when}`).toEqual(expected);
        }
      expect(seen.has("FORMATION_OUTCOME_UNKNOWN")).toBe(true);
    }, 240_000);

  it("a claim no formation came to rest on can be released instead of resumed", async () => {
    const dirs = fresh();
    // the first owner's commit lands, the second's never begins
    const whole = instrumentFs(nodeFs);
    let left: LocalityDirs | undefined;
    await change(fresh(), MUSTER, ["confirm"], { campaignFs: whole.fs });
    for (let failAt = 1; failAt <= whole.count() && !left; failAt++) {
      const cut = fresh();
      const fs = instrumentFs(nodeFs, { failAt, when: "before" }).fs;
      await change(cut, MUSTER, ["confirm"], { campaignFs: fs });
      crashedHolder(cut);
      const c = await openOrdinary(cut.campaignDir).catch(() => null);
      if (!c) continue;
      const has = (k: string) => c.store.getFact(k) !== undefined;
      if (has(populationCommitmentKey(LEDGER_ID)) && !has(militaryFormationKey("company")))
        left = cut;
      await c.close();
    }
    expect(left).toBeDefined();
    const released = await change(left!, DISBAND);
    expect(released.status).toBe("FORMATION_CHANGED");
    expect(released.details.join("\n")).toContain("none recorded");
    // the abandoned file is not silently half-repeated; the people can be raised under a new name
    expect((await change(left!, MUSTER)).code).toBe("NO_COMMITMENT");
    expect((await change(left!, { ...MUSTER, formation: formation("second") })).status).toBe(
      "FORMATION_CHANGED",
    );
    expect((await formationStatus({ ...params(dirs), formationId: "company" })).status).toBe(
      "FORMATION_NOT_HELD",
    );
  }, 120_000);
});
