// FORCE-1a — the GM's console path (brief revision 2, §6 cases 1, 3, 4, 5, 6, 7 and 8) over a population the shipped operator commands
// seeded and a first close a shipped advance earned. No fixture owner and no owner call of the test's own writes anything here.
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { militaryFormationKey } from "@immortalis/contracts";
import {
  MilitaryFormationAdapter,
  nodeFs,
  readFormation,
  readPopulationCommitments,
} from "@immortalis/engine";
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
import { forcePublication } from "../support/military.ts";
import { scriptedTerminal, type Reply } from "../support/operator.ts";
import { must } from "../support/temporal.ts";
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
/** Another act under the same identifier: other people, another purpose and another ruling. */
const OTHER = {
  ...MUSTER,
  formation: { ...formation("company"), purpose: "Mend the weir." },
  unit_ids: ["unit-04", "unit-05"],
  ruling: "The two households at the weir answer instead.",
};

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

const fresh = (from = template): LocalityDirs => {
  const root = dirname(from.campaignDir);
  const dir = tempDir("immortalis-formation-campaign-");
  const move = (path: string) => {
    const to = join(dir, path.slice(root.length + 1));
    cpSync(path, to, { recursive: true, preserveTimestamps: true });
    chmodSync(to, 0o700);
    return to;
  };
  return {
    ...from,
    campaignDir: move(from.campaignDir),
    operatorDir: move(from.operatorDir),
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

/** Who is claimed and what is recorded, read by a fresh open. */
const heldIn = async (dirs: LocalityDirs, ...ids: string[]) => {
  const c = await openOrdinary(dirs.campaignDir);
  const claims = readPopulationCommitments(c.store, LEDGER_ID)?.value.commitments ?? [];
  const formations = ids.map((id) => readFormation(c.store, id)?.formation);
  await c.close();
  return {
    claims: Object.fromEntries(claims.map((x) => [x.formation_id, x.unit_ids])),
    formations: formations.map((f) => f && [f.status, ...f.members]),
  };
};
/** The campaign a crash leaves between the two owners of a muster: the people claimed, the formation not recorded. */
async function claimedOnly(act: typeof MUSTER, start = () => fresh()) {
  const id = act.formation.formation_id;
  const whole = instrumentFs(nodeFs);
  await change(start(), act, ["confirm"], { campaignFs: whole.fs });
  for (let failAt = 1; failAt <= whole.count(); failAt++) {
    const cut = start();
    const fs = instrumentFs(nodeFs, { failAt, when: "before" }).fs;
    await change(cut, act, ["confirm"], { campaignFs: fs });
    crashedHolder(cut);
    const c = await openOrdinary(cut.campaignDir).catch(() => null);
    if (!c) continue;
    const claimed = readPopulationCommitments(c.store, act.ledger_id)?.value.commitments.some(
      (x) => x.formation_id === id,
    );
    const recorded = c.store.getFact(militaryFormationKey(id)) !== undefined;
    await c.close();
    if (claimed && !recorded) return cut;
  }
  throw new Error("no cut left the claim alone");
}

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
    const refused = await change(dirs, second);
    expect([refused.status, refused.code]).toEqual(["FORMATION_REFUSED", "UNIT_ALREADY_CLAIMED"]);
    // the refusal says why and names the person and what already claims them
    expect(refused.details.join()).toMatch(/already claimed.*unit-01.*company/);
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
  const setUp = async (dirs: LocalityDirs, ...acts: unknown[]) => {
    for (const a of acts) expect((await change(dirs, a)).status).toBe("FORMATION_CHANGED");
    return dirs;
  };
  for (const [name, setup, act] of [
    ["a muster", async () => template, MUSTER],
    ["a stand-down", () => setUp(fresh(), MUSTER), DISBAND],
    [
      "a stand-down whose file already released an earlier claim",
      async () => setUp(await claimedOnly(MUSTER), DISBAND, OTHER),
      DISBAND,
    ],
  ] as const)
    it(`${name}, cut before and after every file operation, converges on the uninterrupted campaign`, async () => {
      const start = await setup();
      const whole = instrumentFs(nodeFs);
      const reference = fresh(start);
      expect((await change(reference, act, ["confirm"], { campaignFs: whole.fs })).status).toBe(
        "FORMATION_CHANGED",
      );
      const expected = await headOf(reference.campaignDir);
      if (act === DISBAND) expect((await heldIn(reference)).claims).toEqual({});
      const file = fileOf(act);
      const seen = new Set<string>();
      for (let failAt = 1; failAt <= whole.count(); failAt++)
        for (const when of ["before", "after"] as const) {
          const dirs = fresh(start);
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
    const left = await claimedOnly(MUSTER);
    // the claim stands, so a declined rerun does not say that nothing was changed either
    const declined = await change(left, MUSTER, ["decline"]);
    expect(declined.status).toBe("DECLINED");
    expect(declined.message).not.toContain("nothing was changed");
    const released = await change(left, DISBAND);
    expect(released.status).toBe("FORMATION_CHANGED");
    expect(released.details.join("\n")).toContain("none recorded");
    // the abandoned file is not silently half-repeated, and is not told that nothing was ever changed by it
    const stale = await change(left, MUSTER);
    expect([stale.status, stale.code]).toEqual(["FORMATION_REFUSED", "NO_COMMITMENT"]);
    expect(stale.message).not.toContain("nothing was changed");
    expect(stale.details.join()).toContain("committed earlier by this same file: claim");
    // the people can be raised under a new name
    expect((await change(left, { ...MUSTER, formation: formation("second") })).status).toBe(
      "FORMATION_CHANGED",
    );
    expect((await formationStatus({ ...params(fresh()), formationId: "company" })).status).toBe(
      "FORMATION_NOT_HELD",
    );
  }, 120_000);
});

describe("a stand-down touches only the formation that rests on the ledger's own claim", () => {
  it("a wrong ledger is refused before any write, and the corrected file then stands the company down", async () => {
    const dirs = fresh();
    expect((await change(dirs, MUSTER)).status).toBe("FORMATION_CHANGED");
    const before = journalOf(dirs);
    const wrong = await change(dirs, { ...DISBAND, ledger_id: "ledger-typo" });
    expect([wrong.status, wrong.code]).toEqual(["FORMATION_REFUSED", "NO_COMMITMENT"]);
    expect(journalOf(dirs)).toBe(before);
    // the GM was told, before confirming, that the company would not stand down and which ledger holds its claim
    expect(wrong.terminal.said.join("\n")).toContain(`rests on its claim in ledger "${LEDGER_ID}"`);
    const right = await change(dirs, DISBAND);
    expect(right.status).toBe("FORMATION_CHANGED");
    expect(await heldIn(dirs, "company")).toEqual({ claims: {}, formations: [["RETIRED"]] });
    expect((await change(dirs, { ...MUSTER, formation: formation("second") })).status).toBe(
      "FORMATION_CHANGED",
    );
  }, 60_000);

  it("a company already retired by another act goes straight to the release", async () => {
    const dirs = fresh();
    expect((await change(dirs, MUSTER)).status).toBe("FORMATION_CHANGED");
    // the state the reviewed defect left behind: Military stood down under one act, and Population still holds the people
    const c = await openOrdinary(dirs.campaignDir);
    await must(
      new MilitaryFormationAdapter(c.store).disband({
        ...forcePublication("down"),
        formation_id: "company",
      }),
    );
    await c.close();
    const done = await change(dirs, DISBAND);
    expect(done.status).toBe("FORMATION_CHANGED");
    expect(done.terminal.said.join("\n")).toContain("in this order: release\n");
    expect(await heldIn(dirs, "company")).toEqual({ claims: {}, formations: [["RETIRED"]] });
  }, 60_000);

  it("a detachment that took an unmustered claim's identifier is left alone, and that claim is released", async () => {
    const lone = { ...MUSTER, formation: formation("picket"), unit_ids: ["unit-04"] };
    const seeded = fresh();
    expect((await change(seeded, MUSTER)).status).toBe("FORMATION_CHANGED");
    const dirs = await claimedOnly(lone, () => fresh(seeded));
    const picket = { from: "company", formation: formation("picket"), unit_ids: ["unit-02"] };
    const detached = await change(dirs, { kind: "DETACH", ...picket }, ["confirm"], {
      reclaimStaleLock: true,
    });
    expect(detached.status).toBe("FORMATION_CHANGED");
    const claims = { company: ["unit-01", "unit-02", "unit-03"], picket: ["unit-04"] };
    const formations = [
      ["ACTIVE", "unit-01", "unit-03"],
      ["ACTIVE", "unit-02"],
    ];
    expect(await heldIn(dirs, "company", "picket")).toEqual({ claims, formations });
    // the interrupted muster can no longer finish: it says that its claim stands and how the person is let go
    const stuck = await change(dirs, lone);
    expect(stuck.status).toBe("FORMATION_INCOMPLETE");
    expect(stuck.message).toContain("DISBAND");
    const released = await change(dirs, { ...DISBAND, formation_id: "picket" });
    expect(released.status).toBe("FORMATION_CHANGED");
    expect(await heldIn(dirs, "company", "picket")).toEqual({
      claims: { company: claims.company },
      formations,
    });
    // the detachment has no claim of its own: asking again changes nothing, and its company still recombines and stands down
    const again = { ...DISBAND, formation_id: "picket", ledger_id: LEDGER_ID };
    expect((await change(dirs, again, [])).status).toBe("FORMATION_CHANGED");
    expect((await change(dirs, { kind: "RECOMBINE", formation_id: "picket" })).status).toBe(
      "FORMATION_CHANGED",
    );
    expect((await change(dirs, DISBAND)).status).toBe("FORMATION_CHANGED");
    expect((await heldIn(dirs)).claims).toEqual({});
  }, 120_000);
});

describe("a file used again acts on what stands now, and never on another act's claim", () => {
  const reported = (r: Awaited<ReturnType<typeof change>>) => [r.status, r.code];

  it("the same DISBAND file releases every later claim under that identifier, and never reports one released that stands", async () => {
    const dirs = await claimedOnly(MUSTER);
    expect((await change(dirs, DISBAND)).status).toBe("FORMATION_CHANGED");
    expect((await heldIn(dirs)).claims).toEqual({});
    // a second claim, again left without its formation
    const second = await claimedOnly(OTHER, () => fresh(dirs));
    const declined = await change(second, DISBAND, ["decline"]);
    expect([declined.status, declined.terminal.asked()]).toEqual(["DECLINED", 1]);
    expect((await heldIn(second)).claims).toEqual({ company: ["unit-04", "unit-05"] });
    const released = await change(second, DISBAND);
    expect(released.status).toBe("FORMATION_CHANGED");
    // the GM is shown whom this use lets go: the file itself names nobody
    expect(released.terminal.said.join("\n")).toContain('"unit-04": present at');
    expect(await heldIn(second, "company")).toEqual({ claims: {}, formations: [undefined] });
    // a third, whole this time: it stands down first, then its people are free
    const third = { ...MUSTER, ruling: "They are called once more." };
    expect((await change(second, third)).status).toBe("FORMATION_CHANGED");
    const stood = await change(second, DISBAND);
    expect(stood.status).toBe("FORMATION_CHANGED");
    expect(stood.terminal.said.join("\n")).toContain("in this order: stand-down → release\n");
    expect(await heldIn(second, "company")).toEqual({ claims: {}, formations: [["RETIRED"]] });
    // with nothing left standing the file is only read back, not asked for and not repeated
    const before = journalOf(second);
    const again = await change(second, DISBAND, []);
    expect([again.status, again.terminal.asked()]).toEqual(["FORMATION_CHANGED", 0]);
    expect(journalOf(second)).toBe(before);
    expect((await change(second, { ...MUSTER, formation: formation("next") })).status).toBe(
      "FORMATION_CHANGED",
    );
  }, 120_000);

  for (const [what, other] of [
    ["other people", OTHER],
    ["the same people under another ruling", { ...MUSTER, ruling: "They are called again." }],
  ] as const)
    it(`an abandoned MUSTER file never records a claim another file made: ${what}`, async () => {
      const dirs = await claimedOnly(MUSTER);
      expect((await change(dirs, DISBAND)).status).toBe("FORMATION_CHANGED");
      const cut = await claimedOnly(other, () => fresh(dirs));
      const people = [...other.unit_ids].sort();
      const claims = { company: people };
      const before = journalOf(cut);
      const stale = await change(cut, MUSTER);
      expect(reported(stale)).toEqual(["FORMATION_REFUSED", "OTHER_COMMITMENT"]);
      expect(journalOf(cut)).toBe(before);
      expect(await heldIn(cut, "company")).toEqual({ claims, formations: [undefined] });
      // the file that made the claim still finishes it, and the abandoned one still records nothing
      expect((await change(cut, other)).status).toBe("FORMATION_CHANGED");
      const held = { claims, formations: [["ACTIVE", ...people]] };
      expect(await heldIn(cut, "company")).toEqual(held);
      expect(reported(await change(cut, MUSTER))).toEqual([
        "FORMATION_REFUSED",
        "OTHER_COMMITMENT",
      ]);
      expect(await heldIn(cut, "company")).toEqual(held);
    }, 120_000);

  it("a new claim under an identifier that already holds one is refused by saying so, mustered or not", async () => {
    const whole = fresh();
    expect((await change(whole, MUSTER)).status).toBe("FORMATION_CHANGED");
    for (const dirs of [await claimedOnly(MUSTER), whole]) {
      const before = journalOf(dirs);
      const refused = await change(dirs, OTHER);
      expect(reported(refused)).toEqual(["FORMATION_REFUSED", "FORMATION_ALREADY_CLAIMED"]);
      expect(refused.details.join()).toMatch(/company already holds a claim.*unit-01.*unit-03/);
      expect(journalOf(dirs)).toBe(before);
    }
  }, 120_000);
});
