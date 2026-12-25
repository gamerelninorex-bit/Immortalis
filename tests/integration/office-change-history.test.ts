// OFFICE-1 (brief revision 2): the history of an office. Acceptance cases 5 (tampering), 6 (citations), 8 (checkpoint and strict
// replay) and 12 (cost). Forged histories are lawful groups, altered, committed again by a store with NO admission: replayable,
// but not canonical. Each is judged twice, by GIP integrity (its own message) and by a canonical open (which must refuse).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  JournalEntrySchema,
  gipInstitutionIdentityKey,
  gipOfficeAuthorityLocusKey,
  gipOfficeHolderChangeKey,
  gipScopeBindingKey,
  type CommitGroup,
  type OfficeHolderChange,
  type OfficeAct,
} from "@immortalis/contracts";
import {
  CANONICAL_OWNER_REGISTRY,
  CanonicalCampaign,
  GIP_OFFICE_CHANGE_RULE,
  GIP_OFFICE_RULE,
  GIP_OFFICE_RULE_THIRTEENTH_SLICE,
  StageProviderRegistry,
  TemporalCoordinator,
  createFileCampaign,
  officeStateOf,
  openFileCampaign,
  planOfficeChange,
  verifyGipIntegrity,
  type CampaignStore,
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
  establishScopeBinding,
  reopenGip,
  seededGipCampaign,
  type GipSeeded,
} from "../support/gip.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

const officeKey = gipOfficeAuthorityLocusKey(INSTITUTION_COURT, OFFICE_MAGISTRATE);
const recordKey = (n: number) => gipOfficeHolderChangeKey(INSTITUTION_COURT, OFFICE_MAGISTRATE, n);

const act = (kind: OfficeAct["kind"], statement: string, holder_ref?: string): OfficeAct =>
  ({
    kind,
    institution_id: INSTITUTION_COURT,
    office_id: OFFICE_MAGISTRATE,
    statement,
    relies_on: ["succession_rule"],
    ruling: `ruled: ${statement}`,
    ...(holder_ref === undefined ? {} : { holder_ref }),
  }) as OfficeAct;
const THREE = [
  act("REPLACE", "first", HOLDER_REF_B),
  act("VACATE", "second"),
  act("APPOINT", "third", HOLDER_REF_A),
];

async function seeded(dir: string): Promise<GipSeeded> {
  const s = await seededGipCampaign(dir);
  const time = new TemporalCoordinator(s.campaign.store, new StageProviderRegistry());
  await must(time.establishCanonicalTime({ ...temporalPublication(1), time: at(100) }));
  await establishInstitution(s, 10);
  await establishOffice(s, 11);
  await establishScopeBinding(s, 12);
  return s;
}
const change = (s: Pick<GipSeeded, "gip">, n: number, a: OfficeAct) =>
  must(s.gip.changeOfficeHolder({ ...gipPublication(n), act: a }));

const groupsOf = (dir: string): CommitGroup[] =>
  readFileSync(join(dir, "journal.jsonl"), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JournalEntrySchema.parse(JSON.parse(line)).group);

/** A lawful history of the three changes, as groups. */
async function lawful(acts: readonly OfficeAct[] = THREE): Promise<CommitGroup[]> {
  const dir = tempDir();
  const s = await seeded(dir);
  for (const [i, a] of acts.entries()) await change(s, 20 + i, a);
  await s.campaign.close();
  return groupsOf(dir);
}
const isChange = (g: CommitGroup) => g.writes[1]?.key.includes("/holder-change/") ?? false;
/** The groups with the n-th change (0-based) replaced. */
const altered = (
  groups: readonly CommitGroup[],
  n: number,
  edit: (g: CommitGroup) => void,
): CommitGroup[] => {
  const copy = structuredClone(groups) as CommitGroup[];
  edit(copy.filter(isChange)[n]!);
  return copy;
};
const officeOf = (g: CommitGroup) => g.writes[0]!.value as Record<string, unknown>;
const recordOf = (g: CommitGroup) => g.writes[1]!.value as OfficeHolderChange;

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
  return { integrity, open: opened.ok ? "OK" : opened.error.code, dir };
}
const REFUSED_OPEN = /^(REPLAY_MISMATCH|CANON_INTEGRITY)$/;

describe("case 5: a changed office is verified link by link back to its establishment", () => {
  it("the lawful history verifies, by a store with no admission too (control)", async () => {
    const groups = await lawful();
    expect(groups.filter(isChange)).toHaveLength(3);
    const r = await forge(groups);
    expect([r.integrity, r.open]).toEqual(["", "OK"]);
  });

  it("each altered, missing, extra or reordered link is an integrity violation and the campaign does not open", async () => {
    const groups = await lawful();
    const cases: [string, CommitGroup[], RegExp][] = [
      [
        "a changed power",
        altered(groups, 2, (g) => (officeOf(g)["powers"] = ["everything"])),
        /states exactly the change/,
      ],
      [
        "a changed rule of the office",
        altered(groups, 2, (g) => (officeOf(g)["removal_rule"] = "anyone may remove")),
        /states exactly the change/,
      ],
      [
        "a record whose rule text differs from the office's",
        altered(groups, 2, (g) => (recordOf(g).rules_relied_on[0]!.text = "invented")),
        /states exactly the change/,
      ],
      [
        "an edited record",
        altered(groups, 1, (g) => (recordOf(g).previous = { holder_ref: HOLDER_REF_A })),
        /states exactly the change/,
      ],
      [
        "record 2 not matching the establishment",
        altered(groups, 0, (g) => (recordOf(g).previous = { holder_ref: "holder-ref-never" })),
        /states exactly the change/,
      ],
      [
        "a wrong time",
        altered(groups, 2, (g) => (recordOf(g).at = at(999))),
        /states exactly the change/,
      ],
      [
        "a wrong time pin",
        altered(groups, 2, (g) => (g.depends_on[1] = g.depends_on[0]!)),
        /pins name the groups/,
      ],
      [
        "a wrong character pin",
        altered(groups, 2, (g) => (g.depends_on[2] = g.depends_on[0]!)),
        /pins name the groups/,
      ],
      [
        "a wrong office pin",
        altered(groups, 2, (g) => (g.depends_on[0] = g.depends_on[1]!)),
        /pins name the groups|one office version|cannot be found|exactly its change records/,
      ],
      [
        "a missing record",
        altered(groups, 1, (g) => g.writes.pop()),
        /exactly its change records 2 to n/,
      ],
      [
        "a record with no office version",
        [
          ...groups,
          (() => {
            const extra = structuredClone(groups.filter(isChange)[2]!) as CommitGroup;
            extra.group_id = "extra";
            extra.intent_id = "extra-intent";
            extra.reads = [];
            extra.depends_on = [];
            extra.writes = [{ ...extra.writes[1]!, key: recordKey(9) }];
            return extra;
          })(),
        ],
        /explains one committed version of its office/,
      ],
      [
        "reordered records",
        (() => {
          const copy = structuredClone(groups) as CommitGroup[];
          const [first, , third] = copy.filter(isChange);
          [first!.writes[1]!.key, third!.writes[1]!.key] = [
            third!.writes[1]!.key,
            first!.writes[1]!.key,
          ];
          return copy;
        })(),
        /one office version and its one record/,
      ],
    ];
    for (const [name, history, message] of cases) {
      const r = await forge(history);
      expect(r.integrity, name).toMatch(message);
      expect(r.open, name).toMatch(REFUSED_OPEN);
    }
  }, 120_000);

  it("an establishing group that fails its own proof stays failed after the office moves", async () => {
    const groups = await lawful();
    const copy = structuredClone(groups) as CommitGroup[];
    const established = copy.find((g) => g.writes[0]!.key === officeKey)!;
    established.reads = [];
    established.depends_on = [];
    const r = await forge(copy);
    expect(r.integrity).toMatch(/established by one create-only write/);
    expect(r.open).toMatch(REFUSED_OPEN);
  });

  it("a wrong group under a binding's old pin, and a store without the exact lookup, fail closed", async () => {
    const groups = await lawful();
    const copy = structuredClone(groups) as CommitGroup[];
    const binding = copy.find((g) => g.writes[0]!.key.includes("/scope-binding/"))!;
    binding.depends_on = [copy[0]!.group_id];
    const r = await forge(copy);
    expect(r.integrity).toMatch(/a scope binding was established/);
    expect(r.open).toMatch(REFUSED_OPEN);

    const { dir } = await forge(groups);
    const s = await must(openFileCampaign(dir, { owners: CANONICAL_OWNER_REGISTRY }));
    expect(verifyGipIntegrity(s)).toEqual([]);
    const blind: CampaignStore = new Proxy(s, {
      get: (target, name) => {
        if (name === "committedGroupById") return undefined;
        const value = Reflect.get(target, name, target) as unknown;
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const violated = verifyGipIntegrity(blind).map((v) => v.message);
    expect(violated.join(" | ")).toMatch(/pins name the groups|cannot be found|scope binding/);
    await s.close();
  });
});

describe("case 6: the citation is decided by version", () => {
  it("refuses both wrong pairings live, on strict replay and on open", async () => {
    const groups = await lawful([THREE[0]!]);
    const establishmentAsChange = structuredClone(groups) as CommitGroup[];
    establishmentAsChange.find((g) => g.writes[0]!.key === officeKey)!.rule =
      GIP_OFFICE_CHANGE_RULE;
    const changeAsEstablishment = altered(groups, 0, (g) => (g.rule = GIP_OFFICE_RULE));

    for (const [history, message] of [
      [establishmentAsChange, /version 1 office carries an establishment citation/],
      [changeAsEstablishment, /change citation|one office version/],
    ] as const) {
      const r = await forge(history);
      expect(r.integrity).toMatch(message);
      expect(r.open).toMatch(REFUSED_OPEN);
    }

    // live: the same two groups offered to a canonical campaign's own admission
    for (const [history, pick] of [
      [establishmentAsChange, (g: CommitGroup) => g.writes[0]!.key === officeKey && !isChange(g)],
      [changeAsEstablishment, isChange],
    ] as const) {
      const index = history.findIndex(pick);
      const dir = tempDir();
      const s = await seededGipCampaign(dir);
      const before = history.slice(0, index);
      const time = new TemporalCoordinator(s.campaign.store, new StageProviderRegistry());
      await must(time.establishCanonicalTime({ ...temporalPublication(1), time: at(100) }));
      await establishInstitution(s, 10);
      if (pick === isChange) await establishOffice(s, 11);
      expect(before.length).toBeGreaterThan(0);
      const head = s.campaign.store.head();
      const refused = await s.campaign.store.commit(history[index]!);
      expect(refused.ok).toBe(false);
      expect(s.campaign.store.head()).toEqual(head);
      await s.campaign.close();
    }
  });

  it("an office with the thirteenth-slice citation changes hands and reopens", async () => {
    const groups = await lawful([]);
    groups.find((g) => g.writes[0]!.key === officeKey)!.rule = GIP_OFFICE_RULE_THIRTEENTH_SLICE;
    const { dir, open } = await forge(groups);
    expect(open).toBe("OK");
    const s = await reopenGip(dir);
    await change(s, 30, THREE[0]!);
    expect(s.campaign.verify()).toEqual([]);
    await s.campaign.close();
    const again = await reopenGip(dir);
    expect(again.campaign.verify()).toEqual([]);
    expect(again.gip.officeAuthorityLocus(INSTITUTION_COURT, OFFICE_MAGISTRATE)!.fact.version).toBe(
      2,
    );
    await again.campaign.close();
  });
});

describe("guards that the walk of committed history holds on its own", () => {
  const isBinding = (g: CommitGroup) => g.writes[0]!.key.includes("/scope-binding/");
  /** The history, then a second binding under the office at `version`, pinned as written by the group `wrote` picks. */
  async function boundLater(
    acts: readonly OfficeAct[],
    version: number,
    wrote: (groups: readonly CommitGroup[]) => CommitGroup,
  ) {
    const groups = await lawful(acts);
    const later = structuredClone(groups.find(isBinding)!) as CommitGroup;
    later.group_id = "binding-later";
    later.intent_id = "binding-later-intent";
    const write = later.writes[0]!;
    write.key = gipScopeBindingKey(INSTITUTION_COURT, OFFICE_MAGISTRATE, "scope-later");
    (write.value as Record<string, unknown>)["scope_binding_id"] = "scope-later";
    later.reads = [{ key: officeKey, version }];
    later.depends_on = [wrote(groups).group_id];
    return forge([...groups, later]);
  }
  const change = (n: number) => (groups: readonly CommitGroup[]) => groups.filter(isChange)[n]!;
  const establishment = (groups: readonly CommitGroup[]) =>
    groups.find((g) => g.writes[0]!.key === officeKey)!;

  it("a binding under a held office verifies; under a vacant one, or pinned to a version its group did not write, it does not", async () => {
    const held = await boundLater([THREE[0]!], 2, change(0));
    expect([held.integrity, held.open]).toEqual(["", "OK"]);
    for (const [name, r] of [
      ["vacant", await boundLater([THREE[0]!, THREE[1]!], 3, change(1))],
      [
        "version 2 from the group that wrote version 1",
        await boundLater([THREE[0]!], 2, establishment),
      ],
    ] as const) {
      expect(r.integrity, name).toMatch(/scope-later: a scope binding was established/);
      expect(r.open, name).toMatch(REFUSED_OPEN);
    }
  });

  it("an office that never changed, under the change citation", async () => {
    const groups = await lawful([]);
    establishment(groups).rule = GIP_OFFICE_CHANGE_RULE;
    const r = await forge(groups);
    expect(r.integrity).toMatch(/version 1 office carries an establishment citation/);
    expect(r.open).toMatch(REFUSED_OPEN);
  });

  it("a change offered with one pin more than it needs is refused live", async () => {
    const s = await seeded(tempDir());
    const planned = planOfficeChange(
      officeStateOf(s.campaign.store),
      gipPublication(20),
      THREE[0]!,
    ) as CommitGroup;
    const identity = s.campaign.store.getFact(gipInstitutionIdentityKey(INSTITUTION_COURT))!;
    const head = s.campaign.store.head();
    const refused = await s.campaign.store.commit({
      ...planned,
      reads: [...planned.reads, { key: identity.key, version: identity.version }],
      depends_on: [...planned.depends_on, identity.provenance.group_id],
    });
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(JSON.stringify(refused.error)).toMatch(/a change pins exactly/);
    expect(s.campaign.store.head()).toEqual(head);
    await must(s.campaign.store.commit(planned));
    await s.campaign.close();
  });
});

describe("cases 8 and 12: reopening, and what it costs", () => {
  it("a checkpoint reopen and a full-history audit give the same facts", async () => {
    const dir = tempDir();
    const s = await seeded(dir);
    for (const [i, a] of THREE.entries()) await change(s, 20 + i, a);
    const live = s.campaign.store.listFacts();
    await s.campaign.close();
    for (const audit of [false, true]) {
      const c = await must(CanonicalCampaign.open(dir, { audit }));
      expect(c.verify()).toEqual([]);
      expect(c.store.listFacts()).toEqual(live);
      await c.close();
    }
  });

  it("1, 100 and 1000 changes beside unrelated offices: a fixed number of exact lookups per change", async () => {
    const dir = tempDir();
    const s = await seeded(dir);
    for (let i = 0; i < 50; i++)
      await establishOffice(s, 100 + i, INSTITUTION_COURT, `${OFFICE_TREASURER}-${i}`);
    const open = async (audit: boolean) => {
      const started = performance.now();
      const c = await must(CanonicalCampaign.open(dir, { audit }));
      const ms = performance.now() - started;
      expect(c.verify()).toEqual([]);
      await c.close();
      return Math.round(ms);
    };
    const lookups = (store: CampaignStore): number => {
      let count = 0;
      const counting = new Proxy(store, {
        get: (target, name) => {
          const value = Reflect.get(target, name, target) as unknown;
          if (typeof value !== "function") return value;
          if (name !== "committedGroupById" && name !== "committedGroup") return value.bind(target);
          return (id: string) => {
            count++;
            return (value as (id: string) => unknown).call(target, id);
          };
        },
      });
      expect(verifyGipIntegrity(counting)).toEqual([]);
      return count;
    };
    const measured: { changes: number; lookups: number; reopen: number; audit: number }[] = [
      { changes: 0, lookups: lookups(s.campaign.store), reopen: 0, audit: 0 },
    ];
    let live = s;
    let done = 0;
    await live.campaign.close();
    measured[0]!.reopen = await open(false);
    measured[0]!.audit = await open(true);
    for (const changes of [1, 100, 1000]) {
      live = await reopenGip(dir);
      for (; done < changes; done++)
        await change(
          live,
          1000 + done,
          act("REPLACE", `change ${done}`, done % 2 === 0 ? HOLDER_REF_B : HOLDER_REF_A),
        );
      const counted = lookups(live.campaign.store);
      await live.campaign.close();
      measured.push({
        changes,
        lookups: counted,
        reopen: await open(false),
        audit: await open(true),
      });
    }
    console.log(`OFFICE-1 cost ${JSON.stringify(measured)}`);
    const per = measured.slice(1).map((m) => (m.lookups - measured[0]!.lookups) / m.changes);
    // the binding's one old pin costs one lookup once, however many changes follow
    expect((measured[2]!.lookups - measured[1]!.lookups) / 99).toBe(
      (measured[3]!.lookups - measured[2]!.lookups) / 900,
    );
    expect(per[2]!).toBeLessThan(8);
    expect(measured[3]!.reopen - measured[0]!.reopen).toBeLessThan(10_000);
    expect(measured[3]!.audit - measured[0]!.audit).toBeLessThan(10_000);
  }, 600_000);
});
