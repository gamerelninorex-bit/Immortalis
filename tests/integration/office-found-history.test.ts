/* eslint-disable @typescript-eslint/no-explicit-any -- forged groups are altered field by field */
// OFFICE-2a: the history of a founded office. Acceptance cases 5 (citations), 6 (tampering), 10 (checkpoint and strict replay) and
// 12 (cost). Forged histories are lawful groups, altered, committed again by a store with NO admission: replayable, but not
// canonical. Each is judged by GIP integrity and by a canonical open, which must refuse it.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  JournalEntrySchema,
  gipOfficeAuthorityLocusKey,
  gipOfficeFoundingKey,
  type CommitGroup,
} from "@immortalis/contracts";
import {
  CANONICAL_OWNER_REGISTRY,
  CanonicalCampaign,
  GIP_OFFICE_CHANGE_RULE,
  GIP_OFFICE_RULE,
  GIP_OFFICE_RULING_RULE,
  StageProviderRegistry,
  TemporalCoordinator,
  createFileCampaign,
  verifyGipIntegrity,
} from "@immortalis/engine";
import {
  FIXTURE_CAMPAIGN,
  HOLDER_REF_A,
  HOLDER_REF_B,
  INSTITUTION_COURT,
  OFFICE_MAGISTRATE,
  OFFICE_TREASURER,
  at,
  gipPublication,
  temporalPublication,
} from "@immortalis/testkit";
import {
  establishInstitution,
  establishOffice,
  reopenGip,
  seededGipCampaign,
  type GipSeeded,
} from "../support/gip.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

const ACCEPTS = "Yes, I will take the seat.";
const VACANT_OFFICE = "office-found-empty";

const found = (office_id: string, over: Record<string, unknown> = {}): any => ({
  kind: "FOUND",
  institution_id: INSTITUTION_COURT,
  office_id,
  competence_scope: "Hearing quarrels.",
  removal_rule: "Removable by the court.",
  statement: `founded: ${office_id}`,
  ruling: "ruled",
  ...over,
});
const change = (kind: string, over: Record<string, unknown> = {}): any => ({
  kind,
  institution_id: INSTITUTION_COURT,
  office_id: OFFICE_MAGISTRATE,
  statement: `the seat: ${kind} ${JSON.stringify(over)}`,
  relies_on: [],
  ruling: "ruled",
  ...over,
});

/** Every shape the two new citations and the old change citation decide between, in one office's history. */
const ACTS: any[] = [
  found(OFFICE_MAGISTRATE, { holder_ref: HOLDER_REF_A }),
  change("REPLACE", { player_character: true, player_acceptance: ACCEPTS }),
  change("VACATE", { relies_on: ["removal_rule"] }),
  change("APPOINT", { decision_body_ref: "body-ref-table" }),
  change("REPLACE", { holder_ref: HOLDER_REF_B }),
  change("REPLACE", { holder_ref: HOLDER_REF_A, relies_on: ["removal_rule"] }),
  found(VACANT_OFFICE, { vacant: true }),
];
/** Which citation each of those acts must carry, in order. */
const CITATIONS = [
  GIP_OFFICE_RULING_RULE,
  GIP_OFFICE_RULING_RULE,
  GIP_OFFICE_CHANGE_RULE,
  GIP_OFFICE_RULING_RULE,
  GIP_OFFICE_RULING_RULE,
  GIP_OFFICE_CHANGE_RULE,
  GIP_OFFICE_RULING_RULE,
];

async function seeded(dir: string): Promise<GipSeeded> {
  const s = await seededGipCampaign(dir);
  const time = new TemporalCoordinator(s.campaign.store, new StageProviderRegistry());
  await must(time.establishCanonicalTime({ ...temporalPublication(1), time: at(100) }));
  await establishInstitution(s, 10);
  await establishOffice(s, 11, INSTITUTION_COURT, OFFICE_TREASURER);
  return s;
}
const act = (s: Pick<GipSeeded, "gip">, n: number, a: any) =>
  must(s.gip.changeOfficeHolder({ ...gipPublication(n), act: a }));

const groupsOf = (dir: string): CommitGroup[] =>
  readFileSync(join(dir, "journal.jsonl"), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JournalEntrySchema.parse(JSON.parse(line)).group);

let lawfulGroups: CommitGroup[] | undefined;
async function lawful(): Promise<CommitGroup[]> {
  if (lawfulGroups) return structuredClone(lawfulGroups);
  const dir = tempDir();
  const s = await seeded(dir);
  for (const [i, a] of ACTS.entries()) await act(s, 20 + i, a);
  await s.campaign.close();
  lawfulGroups = groupsOf(dir);
  return structuredClone(lawfulGroups);
}
/** The positions of the groups the acts above committed: each writes the office and then its record. */
const actPositions = (groups: readonly CommitGroup[]) =>
  groups.flatMap((g, i) =>
    /\/(founding|holder-change\/\d+)$/.test(g.writes[1]?.key ?? "") ? [i] : [],
  );
/** The groups with the group of the n-th act replaced. */
async function altered(n: number, edit: (g: any) => void): Promise<CommitGroup[]> {
  const groups = await lawful();
  edit(groups[actPositions(groups)[n]!]);
  return groups;
}

async function forge(groups: readonly CommitGroup[]) {
  const dir = tempDir();
  const s = await must(
    createFileCampaign(dir, { campaignId: FIXTURE_CAMPAIGN, owners: CANONICAL_OWNER_REGISTRY }),
  );
  for (const g of groups) await must(s.commit(g));
  const integrity = verifyGipIntegrity(s)
    .map((v) => `${v.key}: ${v.message}`)
    .join(" | ");
  await s.close();
  const opened = await CanonicalCampaign.open(dir);
  if (opened.ok) await opened.value.close();
  return { integrity, open: opened.ok ? "OK" : opened.error.code };
}
async function notCanonical(groups: readonly CommitGroup[], name: string): Promise<void> {
  const r = await forge(groups);
  expect(r.integrity, name).not.toBe("");
  expect(r.open, name).toMatch(/^(REPLAY_MISMATCH|CANON_INTEGRITY)$/);
}

describe("case 5: each founding and change carries its own citation", () => {
  it("control: the lawful history carries them, and verifies by a store with no admission too", async () => {
    const groups = await lawful();
    expect(actPositions(groups).map((i) => groups[i]!.rule)).toEqual(CITATIONS);
    expect(await forge(groups)).toEqual({ integrity: "", open: "OK" });
  });

  it("refuses every wrong pairing live: each group offered under the other two citations", async () => {
    const groups = await lawful();
    const positions = actPositions(groups);
    const campaign = await must(
      CanonicalCampaign.create(tempDir(), { campaignId: FIXTURE_CAMPAIGN, buildId: "live" }),
    );
    for (const [i, group] of groups.entries()) {
      if (positions.includes(i))
        for (const rule of [GIP_OFFICE_RULE, GIP_OFFICE_CHANGE_RULE, GIP_OFFICE_RULING_RULE]) {
          if (JSON.stringify(rule) === JSON.stringify(group.rule)) continue;
          const head = campaign.store.head();
          const wrong = await campaign.store.commit({ ...structuredClone(group), rule });
          expect(wrong.ok, `group ${i} under ${rule.clause}`).toBe(false);
          expect(campaign.store.head()).toEqual(head);
        }
      await must(campaign.store.commit(group));
    }
    expect(campaign.verify()).toEqual([]);
    await campaign.close();
  });

  it("refuses every wrong pairing on strict replay and on open", async () => {
    for (const [n, right] of CITATIONS.entries())
      for (const rule of [GIP_OFFICE_RULE, GIP_OFFICE_CHANGE_RULE, GIP_OFFICE_RULING_RULE]) {
        if (rule === right) continue;
        await notCanonical(await altered(n, (g) => (g.rule = rule)), `act ${n} ${rule.clause}`);
      }
    const groups = await lawful();
    const before = groups.find(
      (g) => g.writes[0]!.key === gipOfficeAuthorityLocusKey(INSTITUTION_COURT, OFFICE_TREASURER),
    )!;
    for (const rule of [GIP_OFFICE_CHANGE_RULE, GIP_OFFICE_RULING_RULE])
      await notCanonical(
        groups.map((g) => (g === before ? { ...g, rule } : g)),
        `an establishment under ${rule.clause}`,
      );
  }, 120_000);
});

describe("case 6: a founded office is verified back to its founding record", () => {
  const officeOf = (g: any) => g.writes[0].value;
  const recordOf = (g: any) => g.writes[1].value;

  it.each<[string, number, (g: any) => void]>([
    ["the founding record missing", 0, (g) => g.writes.pop()],
    ["a changed first holder in the record", 0, (g) => (recordOf(g).holder = { vacant: true })],
    ["a changed first holder in the office", 0, (g) => (officeOf(g).holder_ref = HOLDER_REF_B)],
    ["a wrong time", 0, (g) => (recordOf(g).at = at(999))],
    ["a wrong authority", 0, (g) => (recordOf(g).ruling.authority.role = "role.player")],
    ["another institution in the record", 0, (g) => (recordOf(g).institution_id = "institution-x")],
    ["another authority source", 0, (g) => (officeOf(g).authority_source_ref = "source-x")],
    ["an acceptance on a person's founding", 0, (g) => (recordOf(g).player_acceptance = ACCEPTS)],
    ["a wrong institution pin", 0, (g) => (g.depends_on[0] = g.depends_on[1])],
    ["a wrong time pin", 0, (g) => (g.depends_on[1] = g.depends_on[0])],
    ["a wrong binding pin", 0, (g) => (g.depends_on[2] = g.depends_on[0])],
    ["a missing binding pin", 0, (g) => (g.reads.pop(), g.depends_on.pop())],
    ["a removed acceptance", 1, (g) => delete recordOf(g).player_acceptance],
    ["an acceptance on a non-character", 4, (g) => (recordOf(g).player_acceptance = ACCEPTS)],
    [
      "a vacant founded office written as an establishment",
      6,
      (g) => (g.writes.pop(), (g.rule = GIP_OFFICE_RULE)),
    ],
  ])("%s does not open", async (name, n, edit) => {
    await notCanonical(await altered(n, edit), name);
  });

  it("a founding record on an office established before play does not open", async () => {
    const groups = await lawful();
    const made = groups[actPositions(groups)[0]!]!;
    const extra = structuredClone(made) as any;
    extra.group_id = "extra-founding";
    extra.intent_id = "extra-founding-intent";
    extra.writes = [extra.writes[1]];
    extra.writes[0].key = gipOfficeFoundingKey(INSTITUTION_COURT, OFFICE_TREASURER);
    extra.writes[0].value.office_id = OFFICE_TREASURER;
    await notCanonical([...groups, extra], "extra founding record");
  });

  it("an acceptance altered on disk does not open", async () => {
    const dir = tempDir();
    const s = await seeded(dir);
    for (const [i, a] of ACTS.slice(0, 2).entries()) await act(s, 20 + i, a);
    await s.campaign.close();
    const file = join(dir, "journal.jsonl");
    writeFileSync(file, readFileSync(file, "utf8").replace(ACCEPTS, "No."));
    const opened = await CanonicalCampaign.open(dir, { audit: true });
    expect(opened.ok).toBe(false);
  });
});

describe("cases 10 and 12: reopening, and what it costs", () => {
  it("a checkpoint reopen and a full-history audit give the same facts", async () => {
    const dir = tempDir();
    const s = await seeded(dir);
    for (const [i, a] of ACTS.entries()) await act(s, 20 + i, a);
    const live = s.campaign.store.listFacts();
    await s.campaign.close();
    for (const audit of [false, true]) {
      const c = await must(CanonicalCampaign.open(dir, { audit }));
      expect(c.verify()).toEqual([]);
      expect(c.store.listFacts()).toEqual(live);
      await c.close();
    }
  });

  it("1,000 founded offices, one of them changed 100 times, add under ten seconds to reopening", async () => {
    const dir = tempDir();
    const s = await seeded(dir);
    await s.campaign.close();
    const open = async (audit: boolean) => {
      const started = performance.now();
      const c = await must(CanonicalCampaign.open(dir, { audit }));
      const ms = performance.now() - started;
      expect(c.verify()).toEqual([]);
      await c.close();
      return Math.round(ms);
    };
    const bare = { reopen: await open(false), audit: await open(true) };
    const live = await reopenGip(dir);
    for (let i = 0; i < 1000; i++)
      await act(live, 1000 + i, found(`office-many-${i}`, { holder_ref: HOLDER_REF_A }));
    for (let i = 0; i < 100; i++)
      await act(
        live,
        3000 + i,
        change("REPLACE", {
          office_id: "office-many-0",
          holder_ref: i % 2 === 0 ? HOLDER_REF_B : HOLDER_REF_A,
        }),
      );
    await live.campaign.close();
    const many = { reopen: await open(false), audit: await open(true) };
    console.log(`OFFICE-2a cost ${JSON.stringify({ bare, many })}`);
    expect(many.reopen - bare.reopen).toBeLessThan(10_000);
    expect(many.audit - bare.audit).toBeLessThan(10_000);
  }, 600_000);
});
