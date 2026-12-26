/* eslint-disable @typescript-eslint/no-explicit-any -- hostile groups and acts are built field by field */
// OFFICE-2a acceptance case 4: every T5 and T9 refusal live, offered to admission as a raw group, and replayed strictly from a
// history a store without admission accepted. Each asserts its own reason and a byte-identical journal.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CANON_WRITE_AUTHORITY,
  CIVIC_P0_INSTITUTION_ID,
  JournalEntrySchema,
  PLAYER_CHARACTER_BINDING_KEY,
  TEMPORAL_STATE_KEY,
  UNSTATED_OFFICE_RULE,
  gipInstitutionIdentityKey,
  gipOfficeAuthorityLocusKey,
  gipOfficeFoundingKey,
  gipOfficeHolderChangeKey,
  type CommitGroup,
} from "@immortalis/contracts";
import {
  CANONICAL_OWNER_REGISTRY,
  CanonicalCampaign,
  CivicP0Conductor,
  GIP_OFFICE_CHANGE_RULE,
  GIP_OFFICE_RULING_RULE,
  GIP_OFFICE_RULE,
  GipAdapter,
  StageProviderRegistry,
  TemporalCoordinator,
  WORKSHOP_OFFICE_INSTITUTIONS,
  createFileCampaign,
  officeStateOf,
  planOfficeChange,
} from "@immortalis/engine";
import {
  FIXTURE_CAMPAIGN,
  FIXTURE_PC_ID,
  HOLDER_REF_A,
  HOLDER_REF_B,
  INSTITUTION_COURT,
  OFFICE_MAGISTRATE,
  at,
  authorCivicSources,
  fixtureContract,
  gipPublication,
  publication,
  temporalPublication,
} from "@immortalis/testkit";
import {
  WorkshopCharterSchema,
  workshopCharterKey,
} from "../../packages/contracts/src/workshop-opening.ts";
import { civicOpening } from "../support/civic-opening.ts";
import { establishInstitution, seededGipCampaign, type GipSeeded } from "../support/gip.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

const pc = FIXTURE_PC_ID;
const FORMER_PC = "pc-released-earlier";
const ACCEPTS = "Yes, I will take the seat.";

const found = (over: Record<string, unknown> = {}): any => {
  const act: Record<string, unknown> = {
    kind: "FOUND",
    institution_id: INSTITUTION_COURT,
    office_id: OFFICE_MAGISTRATE,
    competence_scope: "Hearing quarrels.",
    holder_ref: HOLDER_REF_A,
    statement: "a magistrate is set up",
    ruling: "ruled",
    ...over,
  };
  for (const [key, value] of Object.entries(act)) if (value === undefined) delete act[key];
  return act;
};

/** A Charter this build can read, naming these keys as its institution, office and attendant post. */
function charterNaming(institutionKey: string, officeKey: string, postKey: string) {
  const fact = (key: string) => ({
    owner: "gip",
    facet: "gip_institution_identity",
    key,
    version: 1,
    group_id: "charter-group",
  });
  const basis = { at: at(100), journal_revision: 1 };
  const value = {
    schema_version: 1,
    campaign_id: FIXTURE_CAMPAIGN,
    policy: {
      source_rule_ref: {
        artifact: "a",
        native_pin: "p",
        clause: "c",
        authority_lineage: ["l"],
        effective_basis: "b",
        supersedes: null,
      },
      history_verification_id: "h",
      catalogue_sha256: "0".repeat(64),
    },
    order: fact("order"),
    institution: fact(institutionKey),
    office: fact(officeKey),
    scope: fact("scope"),
    world: fact("world"),
    locus: fact("locus"),
    attendant_existence: fact("attendant"),
    attendant_post: fact(postKey),
    designated_pc_binding: fact("binding"),
    production_operation: fact("operation"),
    validity_by_order: [{ governing_order_ref: fact("order"), validity_status: "valid" }],
    profile_pin_sha256: "0".repeat(64),
    opening_basis: fact("opening"),
    power: "ISSUE_ONE_STANDING_COMPLETION_DIRECTION",
    operative_effect: "authority_grant",
    lifecycle_status: "active",
    adopted_at: basis,
  };
  expect(WorkshopCharterSchema.safeParse(value).error).toBeUndefined();
  return value;
}

/** The founding group an act would be if nothing judged it: what a hostile writer would offer. */
function unjudged(s: GipSeeded, act: any): CommitGroup {
  const state = officeStateOf(s.campaign.store);
  const identityKey = gipInstitutionIdentityKey(act.institution_id);
  const pins = [identityKey, TEMPORAL_STATE_KEY, PLAYER_CHARACTER_BINDING_KEY].map((key) => ({
    key,
    fact: state.facts.get(key),
  }));
  const holder = act.vacant
    ? { vacant: true }
    : act.decision_body_ref
      ? { decision_body_ref: act.decision_body_ref }
      : { holder_ref: act.player_character ? pc : act.holder_ref };
  const now = state.facts.get(TEMPORAL_STATE_KEY)?.value as any;
  const write = (key: string, value: unknown) => ({
    key,
    owner: "gip",
    facet: "gip_institution_identity",
    value: value as never,
    unit: null,
    basis: "fixture-basis",
    secrecy: "fixture-visibility",
    expected_version: 0,
  });
  return {
    campaign_id: state.campaign_id,
    group_id: "unjudged",
    intent_id: "unjudged-intent",
    owner: "gip",
    facet: "gip_institution_identity",
    cause: "unjudged-cause",
    rule: GIP_OFFICE_RULING_RULE,
    authority: { ...CANON_WRITE_AUTHORITY },
    reads: pins.map(({ key, fact }) => ({ key, version: fact?.version ?? 0 })),
    depends_on: pins.flatMap(({ fact }) => (fact ? [fact.provenance.group_id] : [])),
    writes: [
      write(gipOfficeAuthorityLocusKey(act.institution_id, act.office_id), {
        institution_id: act.institution_id,
        office_id: act.office_id,
        authority_source_ref: "gm-ruling",
        competence_scope: act.competence_scope,
        powers: [],
        duties: [],
        selection_rule: UNSTATED_OFFICE_RULE,
        succession_rule: UNSTATED_OFFICE_RULE,
        removal_rule: UNSTATED_OFFICE_RULE,
        ...holder,
      }),
      write(gipOfficeFoundingKey(act.institution_id, act.office_id), {
        institution_id: act.institution_id,
        office_id: act.office_id,
        holder,
        statement: act.statement,
        ruling: {
          statement: act.ruling,
          authority: { role: "role.gm", permission: "permission.rule.adjudicate" },
        },
        ...(act.player_acceptance ? { player_acceptance: act.player_acceptance } : {}),
        at: now?.canonical_time ?? at(1),
      }),
    ],
  } as CommitGroup;
}

interface Seeded {
  readonly s: GipSeeded;
  readonly dir: string;
}
async function seeded(o: { canonical?: boolean; time?: boolean } = {}): Promise<Seeded> {
  const dir = tempDir();
  const s = await seededGipCampaign(dir, { canonical: o.canonical ?? true });
  if (o.time !== false) {
    const time = new TemporalCoordinator(s.campaign.store, new StageProviderRegistry());
    await must(time.establishCanonicalTime({ ...temporalPublication(1), time: at(100) }));
  }
  await establishInstitution(s, 10);
  return { s, dir };
}
const journal = (dir: string): string => readFileSync(join(dir, "journal.jsonl"), "utf8");

/** The same history, then the group, committed by a store with no admission; a canonical open must then refuse it. */
async function replayed(dir: string, group: CommitGroup): Promise<string> {
  const to = tempDir();
  const raw = await must(
    createFileCampaign(to, { campaignId: FIXTURE_CAMPAIGN, owners: CANONICAL_OWNER_REGISTRY }),
  );
  for (const line of journal(dir).split("\n").filter(Boolean))
    await must(raw.commit(JournalEntrySchema.parse(JSON.parse(line)).group));
  await must(raw.commit(group));
  await raw.close();
  const opened = await CanonicalCampaign.open(to);
  if (opened.ok) await opened.value.close();
  return opened.ok ? "OK" : opened.error.code;
}

const reasonOfLive = (r: any): string => (r.ok ? "committed" : r.error.details?.reason);

async function refusedEverywhere(
  { s, dir }: Seeded,
  act: any,
  reason: string,
  rawReason = reason,
): Promise<void> {
  const before = journal(dir);
  const live = await s.gip.changeOfficeHolder({ ...gipPublication(90), act });
  expect(reasonOfLive(live), reason).toBe(reason);
  if (!live.ok) expect(live.error.message.length, reason).toBeGreaterThan(reason.length);
  const group = unjudged(s, act);
  const raw = await s.campaign.store.commit(group);
  expect(raw.ok, reason).toBe(false);
  if (!raw.ok) expect(JSON.stringify(raw.error), reason).toContain(rawReason);
  expect(journal(dir), reason).toBe(before);
  await s.campaign.close();
  expect(await replayed(dir, group), reason).toMatch(/^(REPLAY_MISMATCH|CANON_INTEGRITY)$/);
}

const releaseFormer = (s: GipSeeded) =>
  must(
    s.campaign.releasePlayerCharacter({
      ...publication(30),
      contract: fixtureContract({ pc_id: FORMER_PC }),
    }),
  );

describe("case 4: each founding refusal live, raw and on strict replay", () => {
  it("controls: the unjudged group of a lawful founding is the planned one and replays", async () => {
    const x = await seeded();
    const group = unjudged(x.s, found());
    const planned = planOfficeChange(
      officeStateOf(x.s.campaign.store),
      {
        group_id: group.group_id,
        intent_id: group.intent_id,
        cause: group.cause,
        basis: "fixture-basis",
        secrecy: "fixture-visibility",
      },
      found(),
    );
    expect(planned).toEqual(group);
    await x.s.campaign.close();
    expect(await replayed(x.dir, group)).toBe("OK");
  });

  it("no bound character", async () => {
    await refusedEverywhere(await seeded({ canonical: false }), found(), "NO_PLAYER_CHARACTER");
  });

  it("no canonical time", async () => {
    await refusedEverywhere(await seeded({ time: false }), found(), "NO_CANONICAL_TIME");
  });

  it("an office that already exists", async () => {
    const { s, dir } = await seeded();
    await must(s.gip.changeOfficeHolder({ ...gipPublication(20), act: found() }));
    const before = journal(dir);
    const again = await s.gip.changeOfficeHolder({ ...gipPublication(90), act: found() });
    expect(reasonOfLive(again)).toBe("OFFICE_ALREADY_EXISTS");
    // a second creation never reaches admission, and one that states the current version is refused there
    const second = unjudged(s, found());
    const created = await s.campaign.store.commit(second);
    expect(created.ok ? "committed" : created.error.code).toBe("VERSION_CONFLICT");
    second.writes[0]!.expected_version = 1;
    expect((await s.campaign.store.commit(second)).ok).toBe(false);
    expect(journal(dir)).toBe(before);
    await s.campaign.close();
  });

  it("an institution that is not established", async () => {
    const x = await seeded();
    await refusedEverywhere(
      x,
      found({ institution_id: "institution-nobody" }),
      "INSTITUTION_NOT_ESTABLISHED",
    );
  });

  it.each(WORKSHOP_OFFICE_INSTITUTIONS)("any office of %s", async (institution) => {
    const x = await seeded();
    await establishInstitution(x.s, 12, institution);
    await refusedEverywhere(x, found({ institution_id: institution }), "WORKSHOP_OFFICE");
  });

  it("an institution of an office or post a Charter names, or under one that cannot be read", async () => {
    const x = await seeded();
    const state = officeStateOf(x.s.campaign.store);
    const identity = state.facts.get(gipInstitutionIdentityKey(INSTITUTION_COURT))!;
    const charterKey = workshopCharterKey(FIXTURE_CAMPAIGN);
    const under = (value: unknown) =>
      planOfficeChange(
        {
          ...state,
          facts: {
            get: (k: string) =>
              k === charterKey
                ? { ...identity, key: k, value: value as never }
                : state.facts.get(k),
            has: (k: string) => state.facts.has(k),
          },
        },
        gipPublication(91),
        found(),
      );
    // a Charter's office and post stand under the institution it names (its adoption requires it)
    const naming = (institutionId: string) =>
      charterNaming(
        gipInstitutionIdentityKey(institutionId),
        gipOfficeAuthorityLocusKey(institutionId, "office-charter-named"),
        gipOfficeAuthorityLocusKey(institutionId, "post-charter-named"),
      );
    const refused = { details: { reason: "WORKSHOP_OFFICE" } };
    expect(under(naming(INSTITUTION_COURT))).toMatchObject(refused);
    expect(under({ not: "a charter" })).toMatchObject(refused);
    expect(under(naming("institution-elsewhere"))).toHaveProperty("writes");
    await x.s.campaign.close();
  });

  it("the active player's character typed as a holder reference", async () => {
    // a raw group cannot say how its holder was typed: admission sees the character with no acceptance
    await refusedEverywhere(
      await seeded(),
      found({ holder_ref: pc }),
      "PLAYER_CHARACTER_HOLDER",
      "PLAYER_ACCEPTANCE_REQUIRED",
    );
  });

  it("the player's character taking the office without the player's acceptance", async () => {
    await refusedEverywhere(
      await seeded(),
      found({ holder_ref: undefined, player_character: true }),
      "PLAYER_ACCEPTANCE_REQUIRED",
    );
  });

  it.each([
    ["a person", {}],
    ["a council", { holder_ref: undefined, decision_body_ref: "body-ref-table" }],
    ["nobody", { holder_ref: undefined, vacant: true }],
  ])("an acceptance given for %s", async (_name, holder) => {
    await refusedEverywhere(
      await seeded(),
      found({ ...holder, player_acceptance: ACCEPTS }),
      "PLAYER_ACCEPTANCE_NOT_APPLICABLE",
    );
  });

  it("an inactive player character as the first holder", async () => {
    const x = await seeded();
    await releaseFormer(x.s);
    await refusedEverywhere(x, found({ holder_ref: FORMER_PC }), "INACTIVE_PLAYER_CHARACTER");
  });
});

/** An office that a release then made the property of an inactive character: the seat was a person's when it was given. */
async function heldByFormer(): Promise<Seeded> {
  const x = await seeded();
  await must(
    x.s.gip.changeOfficeHolder({
      ...gipPublication(20),
      act: found({ holder_ref: FORMER_PC }),
    }),
  );
  await releaseFormer(x.s);
  return x;
}
const change = (kind: string, over: Record<string, unknown> = {}): any => ({
  kind,
  institution_id: INSTITUTION_COURT,
  office_id: OFFICE_MAGISTRATE,
  statement: `the seat: ${kind}`,
  relies_on: [],
  ruling: "ruled",
  ...over,
});
async function reopened(x: Seeded): Promise<void> {
  await x.s.campaign.close();
  const opened = await CanonicalCampaign.open(x.dir);
  expect(opened.ok, JSON.stringify(opened)).toBe(true);
  if (!opened.ok) return;
  expect(opened.value.verify()).toEqual([]);
  await opened.value.close();
}

describe("case 4: the inactive character, and a person made a character later", () => {
  it("is removed by a VACATE, and then cannot be appointed again", async () => {
    const x = await heldByFormer();
    await must(x.s.gip.changeOfficeHolder({ ...gipPublication(21), act: change("VACATE") }));
    const before = journal(x.dir);
    const again = await x.s.gip.changeOfficeHolder({
      ...gipPublication(22),
      act: change("APPOINT", { holder_ref: FORMER_PC }),
    });
    expect(reasonOfLive(again)).toBe("INACTIVE_PLAYER_CHARACTER");
    expect(journal(x.dir)).toBe(before);
    await reopened(x);
  });

  it("is removed by a REPLACE, and cannot replace anyone", async () => {
    const x = await heldByFormer();
    await must(
      x.s.gip.changeOfficeHolder({
        ...gipPublication(21),
        act: change("REPLACE", { holder_ref: HOLDER_REF_B }),
      }),
    );
    const before = journal(x.dir);
    const back = await x.s.gip.changeOfficeHolder({
      ...gipPublication(22),
      act: change("REPLACE", { holder_ref: FORMER_PC }),
    });
    expect(reasonOfLive(back)).toBe("INACTIVE_PLAYER_CHARACTER");
    expect(journal(x.dir)).toBe(before);
    await reopened(x);
  });

  it("an office a person was given still opens clean after that person becomes a released character", async () => {
    await reopened(await heldByFormer());
  });
});

describe("case 4: the civic set-up's own institution", () => {
  it("takes no founded office, while unfinished and once finished", async () => {
    const f = await civicOpening();
    try {
      await f.finishOpening();
      let campaign = await f.openCampaign();
      const authored = authorCivicSources(campaign.store, f.civicSigner);
      await campaign.close();
      f.retain(authored.actor, authored.gip);
      campaign = await f.openCampaign();
      if (!campaign.store.getFact(TEMPORAL_STATE_KEY)) {
        const time = new TemporalCoordinator(campaign.store, new StageProviderRegistry());
        await must(time.establishCanonicalTime({ ...temporalPublication(1), time: at(100) }));
      }
      const conductor = () =>
        new CivicP0Conductor(campaign.store, f.civicView(), {
          actor: authored.actor.envelope,
          gip: authored.gip.envelope,
        });
      const refused = async () => {
        const head = campaign.store.head();
        const result = await new GipAdapter(campaign.store).changeOfficeHolder({
          ...gipPublication(92),
          act: found({ institution_id: CIVIC_P0_INSTITUTION_ID, office_id: "office-second" }),
        });
        expect(reasonOfLive(result)).toBe("CIVIC_SETUP_INSTITUTION");
        expect(campaign.store.head()).toEqual(head);
      };
      await must(conductor().commitProfile());
      await must(conductor().stageFoundations());
      await refused();
      await must(conductor().run());
      await refused();
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });
});

describe("case 4: a change that needs an acceptance or names an inactive character", () => {
  it.each([
    ["APPOINT", { vacant: true, holder_ref: undefined }],
    ["REPLACE", {}],
  ])("%s of the player's character without the player's acceptance", async (kind, office) => {
    const x = await seeded();
    await must(x.s.gip.changeOfficeHolder({ ...gipPublication(20), act: found(office) }));
    const before = journal(x.dir);
    for (const [over, reason] of [
      [{ player_character: true }, "PLAYER_ACCEPTANCE_REQUIRED"],
      [
        { holder_ref: HOLDER_REF_B, player_acceptance: ACCEPTS },
        "PLAYER_ACCEPTANCE_NOT_APPLICABLE",
      ],
      [{ holder_ref: pc }, "PLAYER_CHARACTER_HOLDER"],
    ] as const) {
      const result = await x.s.gip.changeOfficeHolder({
        ...gipPublication(21),
        act: change(kind, over),
      });
      expect(reasonOfLive(result), reason).toBe(reason);
      expect(journal(x.dir), reason).toBe(before);
    }
    await x.s.campaign.close();
  });
});

describe("the citations are three, and each is its own", () => {
  it("the ruling citation is neither the establishment's nor the change's", () => {
    expect(GIP_OFFICE_RULING_RULE).not.toEqual(GIP_OFFICE_RULE);
    expect(GIP_OFFICE_RULING_RULE).not.toEqual(GIP_OFFICE_CHANGE_RULE);
    expect(gipOfficeHolderChangeKey("i", "o", 2)).not.toEqual(gipOfficeFoundingKey("i", "o"));
  });
});

describe("case 4: a founding that writes its institution first", () => {
  const MOOT = "institution-moot";
  const newInstitution = (institution_id: string) => ({
    ...gipPublication(95),
    institution: { institution_id, identity_label: "The Moot", continuity_status: "continuing" },
  });

  it("writes nothing when the founding is refused or the institution is another one", async () => {
    const { s, dir } = await seeded();
    const before = journal(dir);
    const unaccepted = await s.gip.changeOfficeHolder({
      ...gipPublication(90),
      act: found({ institution_id: MOOT, holder_ref: undefined, player_character: true }),
      newInstitution: newInstitution(MOOT),
    });
    expect(reasonOfLive(unaccepted)).toBe("PLAYER_ACCEPTANCE_REQUIRED");
    const mismatched = await s.gip.changeOfficeHolder({
      ...gipPublication(91),
      act: found({ institution_id: MOOT }),
      newInstitution: newInstitution("institution-elsewhere"),
    });
    expect(mismatched.ok ? "committed" : mismatched.error.code).toBe("INPUT_INVALID");
    expect(journal(dir)).toEqual(before);

    await must(
      s.gip.changeOfficeHolder({
        ...gipPublication(92),
        act: found({ institution_id: MOOT }),
        newInstitution: newInstitution(MOOT),
      }),
    );
    expect(s.campaign.store.getFact(gipInstitutionIdentityKey(MOOT))).toBeDefined();
    await s.campaign.close();
    await (await must(CanonicalCampaign.open(dir))).close();
  });
});
