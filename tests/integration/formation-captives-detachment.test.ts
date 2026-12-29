/* eslint-disable @typescript-eslint/no-explicit-any -- tests forge raw groups and facts */
// FORCE-2c — a captive stays on the company's record after their detachment has rejoined it (brief 44120af9, T1 to T5 and acceptance cases
// 1 to 8). The campaign is built by the shipped owners and no fixture owner; every ruling, statement and person is a labelled fixture.
import { createHash } from "node:crypto";
import { fifthLockJournal, fourthLockJournal } from "../support/gather-others-1-journals.ts";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  militaryCaptureEventsKey,
  militaryFormationKey,
  personCustodyKey,
  type CaptureEventRecord,
  type CommitGroup,
  type MilitaryFormation,
  type OwnerFact,
  type PersonCustody,
} from "@immortalis/contracts";
import {
  CANONICAL_OWNER_REGISTRY,
  CanonicalCampaign,
  canonicalAdmission,
  createFileCampaign,
  readFormation,
  type CampaignState,
  type CampaignStore,
} from "@immortalis/engine";
import { changeFormation } from "@immortalis/operator";
import { FIXTURE_CAMPAIGN, LEDGER_MAIN, at } from "@immortalis/testkit";
import {
  LEDGER_ID,
  LOCALITY_CAMPAIGN,
  T_CLOSE,
  T_OPEN,
  populationArgs,
  populationDoc,
  timedCampaign,
  writePopulation,
} from "../support/initial-population.ts";
import { runShipped } from "../support/locality.ts";
import {
  admittedBy,
  both,
  capture,
  detach,
  disband,
  free,
  hold,
  judged,
  recombine,
  ruleCapture,
  withFact,
} from "../support/military-capture.ts";
import { advance, count, lose, refusal } from "../support/military-loss.ts";
import { muster, ordinaryCampaign } from "../support/military.ts";
import { scriptedTerminal } from "../support/operator.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

const EVENTS = militaryCaptureEventsKey(LEDGER_MAIN);
const keyOf = (unit: string) => personCustodyKey(LEDGER_MAIN, unit);
const T_COUNT = at(150);
const [A, B, C, D, E, F] = Array.from({ length: 6 }, (_, i) => `p-00000${i}`) as [
  string,
  string,
  string,
  string,
  string,
  string,
];
const formationKeys = (g: CommitGroup) =>
  g.reads.map((r) => r.key).filter((key) => key.startsWith(militaryFormationKey("")));

const journalOf = (dir: string): string => readFileSync(join(dir, "journal.jsonl"), "utf8");
/** Each capture a formation lists: the detachment it was taken in, null for its own, and what became of each person. */
const captivesOf = (store: CampaignStore, formation = "company") =>
  readFormation(store, formation)!.captures.map((c) => [
    c.detachment ?? null,
    ...c.people.map((p) => [p.unit_id, p.state]),
  ]);

/** Six people counted once by Population's own first close, four of them mustered as "company". */
async function company(dir = tempDir(), members = [A, B, C, D]) {
  const { campaign } = await ordinaryCampaign(dir, 6);
  await must(muster(campaign.store, "company", members));
  return { dir, campaign, store: campaign.store };
}
/** The act is refused for this reason, and not one byte of the journal moves. */
async function refused(dir: string, act: () => Promise<unknown>, reason: string) {
  const before = journalOf(dir);
  expect(await act(), reason).toMatchObject(refusal(reason));
  expect(journalOf(dir), reason).toBe(before);
}
const reopened = (dir: string) => must(CanonicalCampaign.open(dir, { buildId: "force" }));

describe("case 1: the gap", () => {
  it("someone taken in a picket that rejoined is listed by the company once it has stood down, dies in its name, and is counted", async () => {
    const { dir, campaign, store } = await company();
    await must(detach(store, "picket", [C, D]));
    await must(capture(store, "ford", "picket", [C]));
    await must(recombine(store, "picket"));
    await disband(store);
    expect(captivesOf(store)).toEqual([["picket", [C, "HELD"]]]);
    await must(lose(store, "fever", "company", [C]));
    expect(captivesOf(store)).toEqual([["picket", [C, "DIED_WHILE_HELD"]]]);
    expect(readFormation(store, "company")!.deaths).toMatchObject([{ unit_id: C, counted: false }]);
    await must(count(store, "first", T_COUNT));
    await advance(store, "tx-count", T_COUNT);
    expect(readFormation(store, "company")!.deaths).toMatchObject([{ unit_id: C, counted: true }]);
    expect(campaign.verify()).toEqual([]);
    const [facts, journal] = [store.listFacts(), journalOf(dir)];
    const [listed, picket] = ["company", "picket"].map((f) => readFormation(store, f));
    await campaign.close();
    const again = await reopened(dir);
    expect(again.store.listFacts()).toEqual(facts);
    expect(again.verify()).toEqual([]);
    expect(readFormation(again.store, "company")).toEqual(listed);
    expect(readFormation(again.store, "picket")).toEqual(picket);
    await again.close();
    expect(journalOf(dir)).toBe(journal);
  });
});

describe("cases 2 and 3: what a formation lists", () => {
  it("a company still active lists it from the day the picket rejoins; the picket's own report never changes", async () => {
    const { store } = await company();
    await must(detach(store, "picket", [C, D]));
    await must(capture(store, "ford", "picket", [C]));
    // still out: the company lists nothing
    expect(captivesOf(store)).toEqual([]);
    const own = readFormation(store, "picket")!.captures;
    expect(own.map((c) => "detachment" in c)).toEqual([false]);
    await must(recombine(store, "picket"));
    expect(captivesOf(store)).toEqual([["picket", [C, "HELD"]]]);
    expect(readFormation(store, "company")!.captures).toEqual([
      { ...own[0]!, detachment: "picket" },
    ]);
    expect(readFormation(store, "picket")!.captures).toEqual(own);
    // T4: on the roll of the standing company they die like any member, and the group reads nothing of their captivity
    const [loss] = await admittedBy(store, () => must(lose(store, "fever", "company", [C])));
    expect(formationKeys(loss!.group)).toEqual([militaryFormationKey("company")]);
    expect(loss!.group.reads.map((r) => r.key)).not.toContain(EVENTS);
  });

  it("follows a detachment of a detachment upward, stops at one still out, and never looks down or sideways", async () => {
    const { campaign, store } = await company();
    await must(detach(store, "picket", [B, C, D]));
    await must(detach(store, "outpost", [D], "picket"));
    await must(detach(store, "patrol", [C], "picket"));
    await must(capture(store, "mill", "outpost", [D]));
    await must(capture(store, "ford", "company", [A]));
    await must(recombine(store, "patrol"));
    await must(recombine(store, "outpost"));
    // the middle one is still out: it lists its outpost's captive, and the company above it does not
    expect(captivesOf(store, "picket")).toEqual([["outpost", [D, "HELD"]]]);
    expect(captivesOf(store)).toEqual([[null, [A, "HELD"]]]);
    expect(captivesOf(store, "patrol")).toEqual([]);
    await must(recombine(store, "picket"));
    expect(captivesOf(store)).toEqual([
      ["outpost", [D, "HELD"]],
      [null, [A, "HELD"]],
    ]);
    expect(captivesOf(store, "picket")).toEqual([["outpost", [D, "HELD"]]]);
    expect(captivesOf(store, "outpost")).toEqual([[null, [D, "HELD"]]]);
    await disband(store);
    // both at once, one of them the company's own: the group pins every detachment passed through, and no other
    const [loss] = await admittedBy(store, () => must(lose(store, "fever", "company", [A, D])));
    expect(formationKeys(loss!.group)).toEqual(
      ["company", "outpost", "picket"].map(militaryFormationKey),
    );
    for (const id of ["outpost", "picket"])
      expect(loss!.group.depends_on).toContain(`force-group-recombine-${id}`);
    expect(campaign.verify()).toEqual([]);
  });
});

describe("case 4: refused, and nothing written", () => {
  it("a freed captive, another formation's, somebody never taken, a list with one of them in it, and a capture that holds nobody", async () => {
    const { dir, store } = await company();
    await must(detach(store, "picket", [B, C, D]));
    await must(capture(store, "ford", "picket", [B, C, D]));
    await must(free(store, "let-go", [B]));
    await must(free(store, "slipped", [C], "ESCAPED"));
    await must(ruleCapture(store, "cut", "picket", [C]));
    await must(recombine(store, "picket"));
    await must(muster(store, "second", [E, F]));
    await must(detach(store, "scouts", [F], "second"));
    await must(capture(store, "mill", "scouts", [F]));
    await must(recombine(store, "scouts"));
    await disband(store);
    await disband(store, "second");
    expect(captivesOf(store)).toEqual([
      ["picket", [B, "RELEASED"], [C, "ESCAPED"], [D, "HELD"]],
      ["picket", [C, "CUSTODY_NOT_RECORDED"]],
    ]);
    expect(captivesOf(store, "second")).toEqual([["scouts", [F, "HELD"]]]);
    for (const [i, ids] of [[B], [C], [F], [A], [E], [D, B], [D, F]].entries())
      await refused(dir, () => lose(store, `x${i}`, "company", ids), "FORMATION_RETIRED");
    await refused(dir, () => lose(store, "y1", "second", [D]), "FORMATION_RETIRED");
    await must(lose(store, "fever", "company", [D]));
  });

  it("a captive of a detachment still out, under the company and under a sibling that has rejoined", async () => {
    const { dir, store } = await company();
    await must(detach(store, "picket", [B]));
    await must(detach(store, "scouts", [C, D]));
    await must(capture(store, "ford", "scouts", [C]));
    await must(capture(store, "mill", "company", [A]));
    await must(recombine(store, "picket"));
    // the company cannot stand down while the scouts are out, and does not hold them itself
    await refused(dir, () => lose(store, "x1", "company", [C]), "UNIT_NOT_A_MEMBER");
    // nor does a detachment answer for its sibling, or for the company it went back to
    await refused(dir, () => lose(store, "x2", "picket", [C]), "FORMATION_RETIRED");
    await refused(dir, () => lose(store, "x3", "picket", [A]), "FORMATION_RETIRED");
    await must(recombine(store, "scouts"));
    await disband(store);
    await refused(dir, () => lose(store, "x4", "picket", [C]), "FORMATION_RETIRED");
    const [loss] = await admittedBy(store, () => must(lose(store, "fever", "company", [C])));
    // FIXTURE: the same group, had the scouts never rejoined, or gone back to another company
    const key = militaryFormationKey("scouts");
    const scouts = loss!.state.facts.get(key)!.value as unknown as MilitaryFormation;
    expect(judged(loss!.group, withFact(loss!.state, key, scouts))).toEqual([null, null]);
    for (const other of [
      { ...scouts, status: "ACTIVE", members: [C, D] },
      { ...scouts, parent: "second" },
      { ...scouts, parent: null },
    ])
      expect(judged(loss!.group, withFact(loss!.state, key, other))).toMatchObject(
        both("FORMATION_RETIRED"),
      );
  });
});

describe("case 5: what the death rests on is pinned", () => {
  it("a group that leaves a detachment out, or reads it as it was before, is refused live, on replay and by a package that holds it", async () => {
    const { dir, campaign, store } = await company();
    await must(detach(store, "picket", [C, D]));
    await must(detach(store, "outpost", [D], "picket"));
    await must(capture(store, "mill", "outpost", [D]));
    await must(recombine(store, "outpost"));
    await must(recombine(store, "picket"));
    await disband(store);
    const [loss] = await admittedBy(store, () => must(lose(store, "fever", "company", [D])));
    const { group, state } = loss!;
    const edits: ((g: any) => void)[] = [];
    for (const id of ["outpost", "picket"]) {
      const key = militaryFormationKey(id);
      const pinned = group.reads.find((r) => r.key === key)!;
      // detached, then recombined (the picket changed twice more between): only the last version is the one relied on
      expect(pinned.version).toBe(id === "outpost" ? 2 : 4);
      edits.push(
        (g) => (g.reads = g.reads.filter((r: any) => r.key !== key)),
        (g) => (g.reads.find((r: any) => r.key === key).version -= 1),
        (g) => (g.depends_on = g.depends_on.filter((d: string) => !d.endsWith(`recombine-${id}`))),
      );
      for (const edit of edits.slice(-3)) {
        const forged = structuredClone(group);
        edit(forged);
        for (const answer of judged(forged, withFact(state, "x", {})))
          expect(answer).toMatchObject({ code: "REFERENCE_INVALID", details: { key } });
      }
    }
    await campaign.close();
    const rebuilt = async (edit: (g: any) => void) => {
      const to = tempDir();
      const raw = await must(
        createFileCampaign(to, { campaignId: FIXTURE_CAMPAIGN, owners: CANONICAL_OWNER_REGISTRY }),
      );
      for (const line of journalOf(dir).trimEnd().split("\n")) {
        const { group: g } = JSON.parse(line) as { group: CommitGroup };
        if (g.group_id === group.group_id) edit(g);
        await must(raw.commit(g));
      }
      await raw.close();
      const back = await CanonicalCampaign.open(to, { buildId: "b" });
      if (back.ok) await back.value.close();
      return back.ok;
    };
    expect(await rebuilt(() => undefined)).toBe(true);
    expect(await rebuilt(edits[0]!)).toBe(false);
    expect(await rebuilt(edits[3]!)).toBe(false);
  });
});

describe("case 6: a capture in the formation itself", () => {
  // computed at 53871a0cda2bcf0ac6c134f49a9fb842b40d45ad, the main this package stands on, by the very same steps
  const journalSha256 = {
    base: "01096e43c3b0a02720bdc7bec7cd94c1618ed75dfec71542a909e8d4ae5b778d",
    fourthLock: "be749e8bcbb30b91e8b1af98fff13960ad3a4eb811686cd316ff5e8ac63f17eb",
    fifthLock: "08e4fe38074ce85066c383ef230422a788377fe243ebd14dbfd5b5ca78a22484",
    sixthLock: "a01e81498e719c2282ed2992ed8b2de9477e98c1d5bdee2fb4a84990b6211812",
  };
  it("leads to the bytes it led to before, for a company and for a detachment", async () => {
    const { dir, campaign, store } = await company();
    await must(detach(store, "picket", [C, D]));
    await must(capture(store, "ford", "company", [A]));
    await must(capture(store, "mill", "picket", [C]));
    await must(recombine(store, "picket"));
    await disband(store);
    await must(lose(store, "fever", "company", [A]));
    await must(lose(store, "pox", "picket", [C]));
    await campaign.close();
    const bytes = readFileSync(join(dir, "journal.jsonl"));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(journalSha256.sixthLock);
    expect(createHash("sha256").update(fifthLockJournal(dir).bytes).digest("hex")).toBe(
      journalSha256.fifthLock,
    );
    expect(createHash("sha256").update(fourthLockJournal(dir).bytes).digest("hex")).toBe(
      journalSha256.fourthLock,
    );
    await (await reopened(dir)).close();
  });
});

describe("case 8: once, whoever names them and however often they were taken", () => {
  it("a second death is refused under every name in the chain, whichever name took the first", async () => {
    for (const first of ["company", "picket", "outpost"]) {
      const { dir, store } = await company();
      await must(detach(store, "picket", [C, D]));
      await must(detach(store, "outpost", [D], "picket"));
      await must(capture(store, "mill", "outpost", [D]));
      await must(recombine(store, "outpost"));
      await must(recombine(store, "picket"));
      await disband(store);
      await must(lose(store, "fever", first, [D]));
      for (const name of ["company", "picket", "outpost"]) {
        await refused(dir, () => lose(store, `again-${name}`, name, [D]), "UNIT_DEAD");
        // T4: the death is listed under the name it was ruled in alone; every name shows how the captivity ended
        expect(readFormation(store, name)!.deaths).toHaveLength(name === first ? 1 : 0);
        expect(captivesOf(store, name)).toEqual([
          [name === "outpost" ? null : "outpost", [D, "DIED_WHILE_HELD"]],
        ]);
      }
    }
  });

  it("only the capture that holds them now decides, and only its detachment is read", async () => {
    // taken in the picket and freed, then taken in the company itself: the company's own capture, and no longer the picket's to lose
    const one = await company();
    await must(detach(one.store, "picket", [C]));
    await must(capture(one.store, "ford", "picket", [C]));
    await must(free(one.store, "let-go", [C]));
    await must(recombine(one.store, "picket"));
    await must(capture(one.store, "mill", "company", [C]));
    await disband(one.store);
    expect(captivesOf(one.store)).toEqual([
      ["picket", [C, "RELEASED"]],
      [null, [C, "HELD"]],
    ]);
    await refused(one.dir, () => lose(one.store, "x", "picket", [C]), "FORMATION_RETIRED");
    const [own] = await admittedBy(one.store, () => must(lose(one.store, "f", "company", [C])));
    expect(formationKeys(own!.group)).toEqual([militaryFormationKey("company")]);
    // and the other way round
    const two = await company();
    await must(capture(two.store, "mill", "company", [C]));
    await must(free(two.store, "let-go", [C]));
    await must(detach(two.store, "picket", [C]));
    await must(capture(two.store, "ford", "picket", [C]));
    await must(recombine(two.store, "picket"));
    await disband(two.store);
    const [theirs] = await admittedBy(two.store, () => must(lose(two.store, "f", "company", [C])));
    expect(formationKeys(theirs!.group)).toEqual(["company", "picket"].map(militaryFormationKey));
    expect(captivesOf(two.store)).toEqual([
      [null, [C, "RELEASED"]],
      ["picket", [C, "DIED_WHILE_HELD"]],
    ]);
  });

  it("a capture cut before the rejoin and finished after it", async () => {
    const { dir, campaign, store } = await company();
    await must(detach(store, "picket", [C, D]));
    await must(ruleCapture(store, "ford", "picket", [C]));
    await must(recombine(store, "picket"));
    expect(captivesOf(store)).toEqual([["picket", [C, "CUSTODY_NOT_RECORDED"]]]);
    await must(hold(store, "ford"));
    expect(captivesOf(store)).toEqual([["picket", [C, "HELD"]]]);
    await disband(store);
    await must(lose(store, "fever", "company", [C]));
    const facts = store.listFacts();
    await campaign.close();
    const again = await reopened(dir);
    expect(again.store.listFacts()).toEqual(facts);
    await again.close();
  });
});

describe("T2: what the GM reads at the console, by the shipped commands", () => {
  const act = (over: object) => {
    const file = join(tempDir("immortalis-formation-"), "act.json");
    const doc = { format: "immortalis-formation-act", format_version: 1, act: over };
    writeFileSync(file, JSON.stringify(doc));
    chmodSync(file, 0o600);
    return file;
  };
  const statement = (formation_id: string) => ({
    formation_id,
    command_mechanism: "An elder is followed by consent.",
    purpose: "Watch the ford.",
  });
  const ruled = { statement: "Riders took them.", ruling: "I rule it so." };
  const captured = { kind: "CAPTURE", restraint: "Hands bound.", ...ruled };

  it("names rejoined detachments where one is concerned, and says what it always said where none is", async () => {
    const dirs = await timedCampaign();
    const common = populationArgs(dirs, "").slice(1, -2);
    const shipped = async (args: string[]) => {
      const r = await runShipped(args, ["confirm"]);
      expect(r.code, r.stdout + r.stderr).toBe(0);
      return r.stdout;
    };
    const first_close = { at: T_CLOSE, statement: "The evening reckoning." };
    await shipped(populationArgs(dirs, writePopulation({ ...populationDoc(), first_close })));
    const target = ["--target-unit", T_OPEN.unit, "--target-value", String(T_CLOSE.value)];
    await shipped(["null-advance", ...common, ...target]);
    const run = (over: object) =>
      shipped(["change-formation", ...common, "--formation-file", act(over)]);
    const report = (id: string) => shipped(["formation-status", ...common, "--formation", id]);
    /** The last screen of a loss, declined. */
    const screen = async (formation_id: string, unit: string) => {
      const terminal = scriptedTerminal("decline");
      const r = await changeFormation({
        campaignDir: dirs.campaignDir,
        operatorDir: dirs.operatorDir,
        campaignId: LOCALITY_CAMPAIGN,
        formationFile: act({ kind: "LOSSES", formation_id, unit_ids: [unit], ...ruled }),
        terminal,
      });
      expect(r.status).toBe("DECLINED");
      return terminal.said.join("\n");
    };
    const people = ["unit-01", "unit-02", "unit-04"];
    await run({
      kind: "MUSTER",
      ledger_id: LEDGER_ID,
      formation: statement("company"),
      unit_ids: people,
      ruling: "The three nearest the ford answer.",
    });
    const picket = { formation: statement("picket"), unit_ids: ["unit-04"] };
    await run({ kind: "DETACH", from: "company", ...picket });
    await run({ ...captured, formation_id: "picket", unit_ids: ["unit-04"] });
    await run({ ...captured, formation_id: "company", unit_ids: ["unit-01"] });
    const OWN = "captures ruled in this formation: 1\n";
    const own = await report("company");
    expect(own).toContain(OWN);
    expect(own).not.toContain("unit-04");
    await run({ kind: "RECOMBINE", formation_id: "picket" });
    await run({ kind: "DISBAND", ledger_id: LEDGER_ID, formation_id: "company" });
    const both = await report("company");
    expect(both).toContain(
      "captures ruled in this formation or in a detachment that has rejoined it: 2\n",
    );
    const line = (text: string, unit: string) => {
      const lines = text.split("\n");
      return lines[lines.findIndex((l) => l.includes(`"${unit}": held now`)) - 1];
    };
    expect(line(both, "unit-04")).toBe(
      '  - in the detachment "picket", at canonical time 160 "fixture-time-unit": "Riders took them."; how they were held: "Hands bound."',
    );
    expect(line(both, "unit-01")).toBe(line(own, "unit-01"));
    expect(line(own, "unit-01")).toMatch(/^ {2}- at canonical time 160 /);
    // the picket's own report says what it always said, and so does the last screen of a loss there
    expect(await report("picket")).toContain(OWN);
    const only = (words: string) =>
      `This formation has stood down and has no roll: only people taken from it${words} who are still held can be named`;
    expect(await screen("picket", "unit-04")).toContain(only(""));
    expect(await screen("company", "unit-04")).toContain(
      only(", or from a detachment that has rejoined it,"),
    );
    const lost = await run({
      kind: "LOSSES",
      formation_id: "company",
      unit_ids: ["unit-04"],
      ...ruled,
    });
    expect(lost).toContain("STATUS FORMATION_LOSSES_RECORDED");
    expect(lost).toContain('"unit-04": died while held');
  }, 180_000);
});

describe("case 7: what the report and the death cost", () => {
  /** Every fact read while `act` runs over these facts, by key, and any walk over all of them. */
  const counted = <T>(
    facts: ReadonlyMap<string, OwnerFact>,
    act: (f: Map<string, OwnerFact>) => T,
  ) => {
    const reads: string[] = [];
    let walks = 0;
    const seen = new Proxy(facts as Map<string, OwnerFact>, {
      get(target, name) {
        const member = Reflect.get(target, name, target) as unknown;
        if (typeof member !== "function") return member;
        return (...args: unknown[]) => {
          if (name === "get" || name === "has") reads.push(args[0] as string);
          else walks += 1;
          return (member as (...a: unknown[]) => unknown).apply(target, args);
        };
      },
    });
    // the first run also earns what the common fences derive once for each new state, whoever writes; only the second is measured
    act(seen);
    reads.length = walks = 0;
    const started = performance.now();
    const value = act(seen);
    return { value, reads, walks, ms: performance.now() - started };
  };
  const formationsIn = (reads: readonly string[]) =>
    reads.filter((key) => key.startsWith(militaryFormationKey(""))).length;

  it("one read of each rejoined detachment for the report, and only the dead person's own way back for the death", async () => {
    const said: string[] = [];
    for (const size of [1, 100, 1_000])
      for (const shape of ["side by side", "one inside another"] as const) {
        const { campaign, unitIds } = await ordinaryCampaign(tempDir(), size + 2);
        const { store } = campaign;
        await must(muster(store, "company", unitIds));
        await must(detach(store, "d-0", unitIds.slice(0, 1)));
        await must(capture(store, "ford", "d-0", unitIds.slice(0, 1)));
        await must(recombine(store, "d-0"));
        await disband(store);
        // FIXTURE: the other detachments, their captures and their captives are laid over the campaign, each like the one it recorded
        const committed = store.canonicalState!();
        const laid = new Map(committed.facts);
        const like = <T>(key: string) => {
          const fact = committed.facts.get(key)!;
          return (to: string, over: (value: T) => T) =>
            laid.set(to, { ...fact, key: to, value: over(fact.value as unknown as T) } as never);
        };
        const formation = like<MilitaryFormation>(militaryFormationKey("d-0"));
        const custody = like<PersonCustody>(keyOf(unitIds[0]!));
        for (let i = 1; i < size; i++) {
          const parent = shape === "side by side" ? "company" : `d-${i - 1}`;
          formation(militaryFormationKey(`d-${i}`), (f) => ({
            ...f,
            formation_id: `d-${i}`,
            parent,
          }));
          custody(keyOf(unitIds[i]!), (c) => ({
            ...c,
            unit_id: unitIds[i]!,
            episodes: [
              { ...c.episodes[0]!, cause: { ...c.episodes[0]!.cause, event_id: `event-${i}` } },
            ],
          }));
        }
        like<CaptureEventRecord>(EVENTS)(EVENTS, (r) => ({
          ...r,
          events: Array.from({ length: size }, (_, i) => ({
            ...r.events[0]!,
            ...(i === 0
              ? {}
              : { event_id: `event-${i}`, formation_id: `d-${i}`, unit_ids: [unitIds[i]!] }),
          })),
        }));
        const name = `${size} ${shape}`;
        const report = counted(laid, (facts) =>
          readFormation({ getFact: (key: string) => facts.get(key) } as never, "company"),
        );
        expect(report.value!.captures, name).toHaveLength(size);
        // the company's own record, each detachment once, each captive once, and the same few records whatever the size
        expect([formationsIn(report.reads), report.walks], name).toEqual([size + 1, 0]);
        expect(report.reads.length - 2 * size, name).toBeLessThan(8);

        const state = { ...committed, facts: laid } as CampaignState;
        canonicalAdmission.initializeView!(state, () => true);
        const death = async (ids: string[]) => {
          let group: CommitGroup | undefined;
          const over = new Proxy(store, {
            get(target, key) {
              if (key === "getFact") return (k: string) => laid.get(k);
              if (key === "commit")
                return (g: CommitGroup) => ((group = g), Promise.resolve({ ok: true }));
              const member = Reflect.get(target, key, target) as unknown;
              return typeof member === "function" ? member.bind(target) : member;
            },
          });
          await lose(over, "fever", "company", ids);
          let view: CampaignState | undefined;
          const answer = counted(laid, (facts) => {
            if (!view) canonicalAdmission.initializeView!((view = { ...state, facts }), () => true);
            return canonicalAdmission.check(group!, view);
          });
          expect(answer.value, name).toBeNull();
          return { ...answer, group: group! };
        };
        const last = await death([unitIds[size - 1]!]);
        const way = shape === "side by side" ? 1 : size;
        expect(formationKeys(last.group), name).toHaveLength(1 + way);
        // three reads of each detachment on that way: to follow it, for its pin, and the common check of every pin. Nothing else grows
        expect([last.reads.length, last.walks], name).toEqual([21 + 3 * way, 0]);
        const all = await death(unitIds.slice(0, size));
        expect(formationKeys(all.group), name).toHaveLength(1 + size);
        said.push(
          `${name}: report ${report.reads.length} reads ${report.ms.toFixed(1)} ms; one death pins ${last.group.reads.length}, judged by ${last.reads.length} reads in ${last.ms.toFixed(1)} ms; ${size} deaths pin ${all.group.reads.length}, judged by ${all.reads.length} reads in ${all.ms.toFixed(1)} ms`,
        );
        await campaign.close();
      }
    console.log(`FORCE-2c cost:\n${said.join("\n")}`);
  }, 240_000);
});
