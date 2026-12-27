// OFFICE-1 acceptance cases 4, 11 and 14: every T4 and T7 refusal offered to admission as a raw group and replayed from a history a
// store without admission accepted; Workshop and P5 offices with and without a Charter; a vacant office refused by establishment; a
// holder recorded dead; nothing of a change shown to the player.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CANON_WRITE_AUTHORITY,
  JournalEntrySchema,
  OfficeAuthorityLocusSchema,
  PLAYER_CHARACTER_BINDING_KEY,
  TEMPORAL_STATE_KEY,
  gipInstitutionIdentityKey,
  gipOfficeAuthorityLocusKey,
  gipOfficeHolderChangeKey,
  type CanonicalTime,
  type CommitGroup,
  type OfficeAct,
} from "@immortalis/contracts";
import { changeFormation } from "@immortalis/operator";
import {
  CANONICAL_OWNER_REGISTRY,
  CanonicalCampaign,
  GIP_OFFICE_CHANGE_RULE,
  GIP_OFFICE_RULE,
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
  decisionBodyOfficeAuthorityLocus,
  fixtureContract,
  gipPublication,
  officeAuthorityLocus,
  publication,
  temporalPublication,
} from "@immortalis/testkit";
import {
  WorkshopCharterSchema,
  workshopCharterKey,
} from "../../packages/contracts/src/workshop-opening.ts";
import {
  establishDecisionBodyOffice,
  establishInstitution,
  establishOffice,
  seededGipCampaign,
  type GipSeeded,
} from "../support/gip.ts";
import {
  HOLDER_REF,
  LOCALITY_CAMPAIGN,
  OFFICE_ID,
  addGovernance,
  governanceDoc,
  writeGovernance,
} from "../support/initial-timed-governance.ts";
import * as people from "../support/initial-population.ts";
import { runShipped } from "../support/locality.ts";
import { changed, officeCampaign, replace, vacate } from "../support/office-change.ts";
import { scriptedTerminal } from "../support/operator.ts";
import { addReserve } from "../support/production-reserve.ts";
import { reserveDoc, writeReserve } from "../support/initial-local-demand.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

const pc = FIXTURE_PC_ID;
const FORMER_PC = "pc-released-earlier";

/** A Charter this build can read, naming these two keys as its office and its attendant post. */
function charterNaming(officeKey: string, postKey: string) {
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
    institution: fact("institution"),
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
const actOn = (
  institution_id: string,
  office_id: string,
  kind: OfficeAct["kind"],
  holder_ref?: string,
): OfficeAct =>
  ({
    kind,
    institution_id,
    office_id,
    statement: "a change",
    relies_on: ["succession_rule"],
    ruling: "ruled",
    ...(holder_ref === undefined ? {} : { holder_ref }),
  }) as OfficeAct;

/** The change group an act would be if nothing judged it: what a hostile writer would offer. */
function unjudged(s: GipSeeded, act: OfficeAct, rule = GIP_OFFICE_CHANGE_RULE): CommitGroup {
  const state = officeStateOf(s.campaign.store);
  const key = gipOfficeAuthorityLocusKey(act.institution_id, act.office_id);
  const office = state.facts.get(key)!;
  const prior = { ...(office.value as Record<string, unknown>) };
  const previous =
    "holder_ref" in prior ? { holder_ref: prior["holder_ref"] as string } : { vacant: true };
  delete prior["holder_ref"];
  delete prior["decision_body_ref"];
  delete prior["vacant"];
  const next = act.kind === "VACATE" ? { vacant: true } : { holder_ref: act.holder_ref };
  const pins = [key, TEMPORAL_STATE_KEY, PLAYER_CHARACTER_BINDING_KEY].flatMap((k) => {
    const fact = state.facts.get(k);
    return fact
      ? [{ read: { key: k, version: fact.version }, group: fact.provenance.group_id }]
      : [];
  });
  const write = (k: string, value: unknown, expected_version: number) => ({
    key: k,
    owner: "gip",
    facet: "gip_institution_identity",
    value: value as never,
    unit: null,
    basis: office.basis,
    secrecy: office.secrecy,
    expected_version,
  });
  const now = state.facts.get(TEMPORAL_STATE_KEY)?.value as
    { canonical_time: CanonicalTime } | undefined;
  return {
    campaign_id: state.campaign_id,
    group_id: "unjudged",
    intent_id: "unjudged-intent",
    owner: "gip",
    facet: "gip_institution_identity",
    cause: "unjudged-cause",
    rule,
    authority: { ...CANON_WRITE_AUTHORITY },
    reads: pins.map((p) => p.read),
    depends_on: pins.map((p) => p.group),
    writes: [
      write(key, { ...prior, ...next }, office.version),
      write(
        gipOfficeHolderChangeKey(act.institution_id, act.office_id, office.version + 1),
        {
          institution_id: act.institution_id,
          office_id: act.office_id,
          act: act.kind,
          previous,
          next,
          statement: act.statement,
          rules_relied_on: [{ rule: "succession_rule", text: prior["succession_rule"] }],
          ruling: {
            statement: act.ruling,
            authority: { role: "role.gm", permission: "permission.rule.adjudicate" },
          },
          at: now?.canonical_time ?? at(1),
        },
        0,
      ),
    ],
  };
}

async function seeded(canonical = true): Promise<{ s: GipSeeded; dir: string }> {
  const dir = tempDir();
  const s = await seededGipCampaign(dir, { canonical });
  const time = new TemporalCoordinator(s.campaign.store, new StageProviderRegistry());
  await must(time.establishCanonicalTime({ ...temporalPublication(1), time: at(100) }));
  await establishInstitution(s, 10);
  return { s, dir };
}

/** The same history, then the group, committed by a store with no admission; a canonical open must then refuse it. */
async function replayed(dir: string, group: CommitGroup): Promise<string> {
  const to = tempDir();
  const raw = await must(
    createFileCampaign(to, { campaignId: FIXTURE_CAMPAIGN, owners: CANONICAL_OWNER_REGISTRY }),
  );
  for (const line of readFileSync(join(dir, "journal.jsonl"), "utf8").split("\n").filter(Boolean))
    await must(raw.commit(JournalEntrySchema.parse(JSON.parse(line)).group));
  await must(raw.commit(group));
  await raw.close();
  const opened = await CanonicalCampaign.open(to);
  if (opened.ok) await opened.value.close();
  return opened.ok ? "OK" : opened.error.code;
}

async function refusedEverywhere(
  s: GipSeeded,
  dir: string,
  act: OfficeAct,
  reason: string,
  rawReason = reason,
): Promise<void> {
  const head = s.campaign.store.head();
  const live = await s.gip.changeOfficeHolder({ ...gipPublication(90), act });
  expect(live.ok, reason).toBe(false);
  if (!live.ok) expect((live.error.details as { reason?: string }).reason, reason).toBe(reason);
  const group = unjudged(s, act);
  const raw = await s.campaign.store.commit(group);
  expect(raw.ok, reason).toBe(false);
  if (!raw.ok) expect(JSON.stringify(raw.error), reason).toContain(rawReason);
  expect(s.campaign.store.head(), reason).toEqual(head);
  await s.campaign.close();
  expect(await replayed(dir, group), reason).toMatch(/REPLAY_MISMATCH|CANON_INTEGRITY/);
}

/** The act is taken, and the campaign opens again with the office as it left it (OFFICE-2a lifts the refusal). */
async function takenAndReopened(
  s: GipSeeded,
  dir: string,
  act: OfficeAct,
  office: Record<string, unknown>,
): Promise<void> {
  await must(s.gip.changeOfficeHolder({ ...gipPublication(90), act }));
  const key = gipOfficeAuthorityLocusKey(act.institution_id, act.office_id);
  expect(s.campaign.store.getFact(key)!.value).toMatchObject(office);
  await s.campaign.close();
  await (await must(CanonicalCampaign.open(dir))).close();
}

const court = (kind: OfficeAct["kind"], holder?: string) =>
  actOn(INSTITUTION_COURT, OFFICE_MAGISTRATE, kind, holder);

describe("case 4: each refusal live, raw and on strict replay", () => {
  it("controls: the unjudged group of a lawful act is admitted and replays", async () => {
    const { s, dir } = await seeded();
    await establishOffice(s, 11);
    const group = unjudged(s, court("REPLACE", HOLDER_REF_B));
    const state = officeStateOf(s.campaign.store);
    const planned = planOfficeChange(
      state,
      {
        group_id: group.group_id,
        intent_id: group.intent_id,
        cause: group.cause,
        basis: group.writes[0]!.basis,
        secrecy: group.writes[0]!.secrecy,
      },
      court("REPLACE", HOLDER_REF_B),
    );
    expect(planned).toEqual(group);
    await s.campaign.close();
    expect(await replayed(dir, group)).toBe("OK");
  });

  it("no bound character", async () => {
    const { s, dir } = await seeded(false);
    await establishOffice(s, 11);
    await refusedEverywhere(s, dir, court("VACATE"), "NO_PLAYER_CHARACTER");
  });

  it("a decision-body office changes hands", async () => {
    const { s, dir } = await seeded();
    await establishDecisionBodyOffice(s, 11);
    await takenAndReopened(s, dir, court("VACATE"), { vacant: true });
  });

  /** An office held by this holder, in a campaign that also has a released player character who is not the bound one. */
  async function heldBy(holder: string): Promise<{ s: GipSeeded; dir: string }> {
    const { s, dir } = await seeded();
    await must(
      s.campaign.releasePlayerCharacter({
        ...publication(30),
        contract: fixtureContract({ pc_id: FORMER_PC }),
      }),
    );
    await establishOffice(s, 11, INSTITUTION_COURT, OFFICE_MAGISTRATE, { holder_ref: holder });
    return { s, dir };
  }

  it.each([
    // the bound character is brought in only as such and with the player's own words; a raw group says neither
    [
      "the bound character incoming by identifier",
      pc,
      "PLAYER_CHARACTER_HOLDER",
      "PLAYER_ACCEPTANCE_REQUIRED",
    ],
    [
      "a former player character incoming",
      FORMER_PC,
      "INACTIVE_PLAYER_CHARACTER",
      "INACTIVE_PLAYER_CHARACTER",
    ],
  ])("%s", async (_name, incoming, reason, rawReason) => {
    const { s, dir } = await heldBy(HOLDER_REF_A);
    await refusedEverywhere(s, dir, court("REPLACE", incoming), reason, rawReason);
  });

  it.each([
    ["the bound character outgoing", pc],
    ["a former player character outgoing", FORMER_PC],
  ])("%s", async (_name, holder) => {
    const { s, dir } = await heldBy(holder);
    await takenAndReopened(s, dir, court("REPLACE", HOLDER_REF_B), { holder_ref: HOLDER_REF_B });
  });

  it("the same holder again", async () => {
    const { s, dir } = await seeded();
    await establishOffice(s, 11);
    await refusedEverywhere(s, dir, court("REPLACE", HOLDER_REF_A), "SAME_HOLDER");
  });

  it("appointing to a held office", async () => {
    const { s, dir } = await seeded();
    await establishOffice(s, 11);
    await refusedEverywhere(s, dir, court("APPOINT", HOLDER_REF_B), "OFFICE_NOT_VACANT");
  });

  it.each(WORKSHOP_OFFICE_INSTITUTIONS)("an office of %s, with no Charter", async (institution) => {
    const { s, dir } = await seeded();
    await establishInstitution(s, 12, institution);
    await establishOffice(s, 13, institution, OFFICE_MAGISTRATE);
    await refusedEverywhere(
      s,
      dir,
      actOn(institution, OFFICE_MAGISTRATE, "VACATE"),
      "WORKSHOP_OFFICE",
    );
  });

  it("an office an adopted Charter names as its office or its post, or under one that cannot be read; not an unnamed one", async () => {
    const { s } = await seeded();
    await establishOffice(s, 11);
    const state = officeStateOf(s.campaign.store);
    const key = gipOfficeAuthorityLocusKey(INSTITUTION_COURT, OFFICE_MAGISTRATE);
    const office = state.facts.get(key)!;
    const under = (value: unknown) =>
      planOfficeChange(
        {
          ...state,
          facts: {
            get: (k: string) =>
              k === workshopCharterKey(FIXTURE_CAMPAIGN)
                ? { ...office, key: k, value: value as never }
                : state.facts.get(k),
            has: (k: string) => state.facts.has(k),
          },
        },
        gipPublication(91),
        court("VACATE"),
      );
    const unnamed = gipOfficeAuthorityLocusKey(INSTITUTION_COURT, "office-nobody-named");
    const refused = { details: { reason: "WORKSHOP_OFFICE" } };
    expect(under(charterNaming(key, unnamed))).toMatchObject(refused);
    expect(under(charterNaming(unnamed, key))).toMatchObject(refused);
    expect(under(charterNaming(unnamed, unnamed))).toMatchObject({ writes: [{ key }, {}] });
    expect(under({ not: "a charter" })).toMatchObject({ details: { reason: "WORKSHOP_OFFICE" } });
    await s.campaign.close();
  });

  it("the two fixed names are the ones the Workshop opening files and the P5 profile define", () => {
    const openings = "spec/b3/source-c0-v4/2026-11-23";
    const files = readdirSync(openings).filter((f) => /^workshop-opening-.*-v4\.json$/.test(f));
    expect(files).toHaveLength(2);
    for (const file of files)
      expect(readFileSync(join(openings, file), "utf8")).toContain(
        `"${WORKSHOP_OFFICE_INSTITUTIONS[0]}"`,
      );
    expect(readFileSync("packages/engine/src/owners/p5-profile.ts", "utf8")).toContain(
      `"${WORKSHOP_OFFICE_INSTITUTIONS[1]}"`,
    );
  });
});

describe("case 4: no establishment states a vacant office", () => {
  it("the input schema, the adapter, raw admission and the timed-governance file each refuse it", async () => {
    const { s } = await seeded();
    const held = officeAuthorityLocus() as Record<string, unknown>;
    const vacant: Record<string, unknown> = { ...held, vacant: true };
    delete vacant["holder_ref"];
    expect(OfficeAuthorityLocusSchema.safeParse(vacant).success).toBe(false);
    expect(OfficeAuthorityLocusSchema.safeParse(decisionBodyOfficeAuthorityLocus()).success).toBe(
      true,
    );
    const viaAdapter = await s.gip.establishOffice({ ...gipPublication(11), office: vacant });
    expect(viaAdapter.ok ? "OK" : viaAdapter.error.code).toBe("INPUT_INVALID");
    const identity = s.campaign.store
      .listFacts()
      .find((f) => f.key === gipInstitutionIdentityKey(INSTITUTION_COURT))!;
    const head = s.campaign.store.head();
    const raw = await s.campaign.store.commit({
      campaign_id: FIXTURE_CAMPAIGN,
      group_id: "vacant-establishment",
      intent_id: "vacant-establishment-intent",
      owner: "gip",
      facet: "gip_institution_identity",
      cause: "c",
      rule: GIP_OFFICE_RULE,
      authority: { ...CANON_WRITE_AUTHORITY },
      reads: [{ key: identity.key, version: 1 }],
      depends_on: [identity.provenance.group_id],
      writes: [
        {
          key: gipOfficeAuthorityLocusKey(INSTITUTION_COURT, OFFICE_MAGISTRATE),
          owner: "gip",
          facet: "gip_institution_identity",
          value: vacant as never,
          unit: null,
          basis: "b",
          secrecy: "s",
          expected_version: 0,
        },
      ],
    });
    expect(JSON.stringify(raw)).toContain("the Office / Authority Locus violates its contract");
    expect(s.campaign.store.head()).toEqual(head);
    await s.campaign.close();

    const dirs = await people.timedCampaign();
    const doc = governanceDoc();
    delete doc.office.holder_ref;
    doc.office.vacant = true;
    const { result } = await addGovernance(dirs, writeGovernance(doc), []);
    expect(result.status).not.toBe("GOVERNANCE_READY");
  });
});

describe("case 11: a holder recorded dead", () => {
  it("stays in office until the GM rules, and the VACATE is an ordinary one", async () => {
    const dirs = await people.timedCampaign();
    const doc = governanceDoc();
    doc.office.holder_ref = "unit-02";
    expect((await addGovernance(dirs, writeGovernance(doc))).result.status).toBe(
      "GOVERNANCE_READY",
    );
    const first_close = { at: people.T_CLOSE, statement: "The evening reckoning." };
    const file = people.writePopulation({ ...people.populationDoc(), first_close });
    expect((await runShipped(people.populationArgs(dirs, file), ["confirm"])).code).toBe(0);
    await addReserve(dirs, writeReserve(reserveDoc()));
    const common = people.populationArgs(dirs, "").slice(1, -2);
    const target = ["--target-unit", people.T_CLOSE.unit, "--target-value"];
    expect(
      (
        await runShipped(
          ["null-advance", ...common, ...target, `${people.T_CLOSE.value}`],
          ["confirm"],
        )
      ).code,
    ).toBe(0);
    await people.bindPlayer(dirs);
    for (const [act, status] of [
      [
        {
          kind: "MUSTER",
          ledger_id: people.LEDGER_ID,
          formation: {
            formation_id: "company",
            command_mechanism: "An elder is followed by consent.",
            purpose: "Watch the ford.",
          },
          unit_ids: ["unit-01", "unit-02"],
          ruling: "They answer the elder's call.",
        },
        "FORMATION_CHANGED",
      ],
      [
        {
          kind: "LOSSES",
          formation_id: "company",
          unit_ids: ["unit-02"],
          statement: "The bank gave way.",
          ruling: "I rule them dead.",
        },
        "FORMATION_LOSSES_RECORDED",
      ],
    ] as const) {
      const actFile = join(tempDir(), "act.json");
      writeFileSync(
        actFile,
        JSON.stringify({ format: "immortalis-formation-act", format_version: 1, act }),
        { mode: 0o600 },
      );
      const done = await changeFormation({
        campaignDir: dirs.campaignDir,
        operatorDir: dirs.operatorDir,
        campaignId: LOCALITY_CAMPAIGN,
        formationFile: actFile,
        terminal: scriptedTerminal("confirm"),
      });
      expect(done.status, JSON.stringify(done)).toBe(status);
    }
    const run = await changed(dirs, vacate({ office_id: OFFICE_ID }));
    expect(run.shown).toContain('now:        holder reference "unit-02"');
  }, 180_000);
});

describe("case 14: a change reaches no player surface", () => {
  it("character status says nothing of it, and no player-facing module reads the record", async () => {
    const dirs = await officeCampaign();
    await changed(dirs, replace("holder-ref-secret", { statement: "a-private-statement" }));
    const status = await runShipped(
      [
        "character-status",
        "--campaign",
        dirs.campaignDir,
        "--campaign-id",
        LOCALITY_CAMPAIGN,
        "--operator-dir",
        dirs.operatorDir,
      ],
      [],
    );
    const said = status.stdout + status.stderr;
    expect(said).toContain("STATUS");
    for (const secret of ["holder-ref-secret", "a-private-statement", HOLDER_REF])
      expect(said).not.toContain(secret);
    for (const file of readdirSync("packages/operator/src").filter((f) =>
      /player-view|observ|referee|scene|chat|request/.test(f),
    ))
      expect(readFileSync(join("packages/operator/src", file), "utf8"), file).not.toMatch(
        /HolderChange|holder-change|officeStatus|changeOffice/,
      );
  });
});
