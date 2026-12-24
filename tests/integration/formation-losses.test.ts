/* eslint-disable @typescript-eslint/no-explicit-any -- tests forge raw groups and facts */
// FORCE-2a — the GM rules that named members of a formation died; a later Population count removes them; the formation shows who was lost.
// Brief revision 4, §6 item 4 and §7 cases 2 to 5, 7, 8 and 10. The campaign is built by the two shipped owners and no fixture owner; every
// ruling, statement and person is a labelled fixture. Nothing here is a real player or a real GM.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CANON_WRITE_AUTHORITY,
  FACET_MILITARY_LOSS,
  ForceEventRecordSchema,
  OWNER_MILITARY,
  OWNER_POPULATION,
  PLAYER_CHARACTER_BINDING_KEY,
  POPULATION_CLOSE_NAME,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_STATE_KEY,
  lossEnvelopeId,
  militaryForceEventsKey,
  militaryFormationKey,
  militaryLossRegisterKey,
  namedActorExistenceBasisKey,
  pcExistenceContractKey,
  popPcOccupancyKey,
  populationCloseKey,
  populationCohortKey,
  populationCommitmentKey,
  populationLedgerKey,
  populationWorkshopPickupOccupancyKey,
  productionExtractionObjectId,
  registerAfterLoss,
  temporalObjectKey,
  type CommitGroup,
  type ForceEvent,
  type OwnerFact,
} from "@immortalis/contracts";
import * as engine from "@immortalis/engine";
import {
  CANONICAL_OWNER_REGISTRY,
  CanonicalCampaign,
  EconomyAdapter,
  canonicalAdmission,
  createFileCampaign,
  nodeFs,
  readFormation,
  uncountedDeaths,
  type CampaignState,
  type CampaignStore,
} from "@immortalis/engine";
import {
  FIXTURE_CAMPAIGN,
  FIXTURE_LOCUS_ID,
  FIXTURE_WORLD_ID,
  LEDGER_MAIN,
  LEDGER_OTHER,
  POP_TP,
  SYNTH_RULE,
  advanceToRequest,
  at,
  demandEntry,
  economyPublication,
  fixtureContract,
  fixtureInsertionFact,
  instrumentFs,
} from "@immortalis/testkit";
import { censusPopulationCarriers } from "../../packages/engine/src/population/p5-q13-accounting.ts";
import { pickupOfClaimedPersonCheck } from "../../packages/engine/src/owners/admission.ts";
import { occupancyOfClaimedPersonCheck } from "../../packages/engine/src/pc-collection/admission.ts";
import {
  S2_KEY,
  S2_PC,
  noncanonicalClosedPossessed,
  noncanonicalOpen,
} from "../support/p5-s2-occupancy-fixture.ts";
import { seededPopulationCampaign } from "../support/population.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";
import {
  claimOf,
  forcePublication,
  muster,
  ordinaryCampaign,
  owners,
  statementOf,
} from "../support/military.ts";
import { DEATH_RULING, advance, clock, count, lose, refusal } from "../support/military-loss.ts";

const EVENTS = militaryForceEventsKey(LEDGER_MAIN);
const LOSSES = militaryLossRegisterKey(LEDGER_MAIN);
const LEDGER = populationLedgerKey(LEDGER_MAIN);
const T_COUNT = at(150);
const [A, B, C, D, E, F] = Array.from({ length: 6 }, (_, i) => `p-00000${i}`) as [
  string,
  string,
  string,
  string,
  string,
  string,
];

const journalOf = (dir: string): string => readFileSync(join(dir, "journal.jsonl"), "utf8");
const factsOf = (store: CampaignStore) => ({ get: (k: string) => store.getFact(k) });
const uncounted = (store: CampaignStore) =>
  uncountedDeaths(factsOf(store), LEDGER_MAIN).map((e) => e.affected.unit_ids[0]);
const unitsOf = (store: CampaignStore) =>
  (store.getFact(LEDGER)!.value as any).units.map((u: any) => u.unit_id);

/** Six people counted once by Population's own first close, four of them mustered as "company". */
async function company(dir = tempDir(), members = [A, B, C, D]) {
  const { campaign } = await ordinaryCampaign(dir, 6);
  await must(muster(campaign.store, "company", members));
  return { dir, campaign, store: campaign.store };
}
const detach = (store: CampaignStore, id: string, unit_ids: string[], from = "company") =>
  owners(store).military.detach({
    ...forcePublication(`detach-${id}`),
    from,
    formation: statementOf(id),
    unit_ids,
  });
const recombine = (store: CampaignStore, formation_id: string) =>
  owners(store).military.recombine({
    ...forcePublication(`recombine-${formation_id}`),
    formation_id,
  });
/** Both owners' steps of a stand-down. */
async function disband(store: CampaignStore, formation_id = "company") {
  const { military, population } = owners(store);
  await must(military.disband({ ...forcePublication(`down-${formation_id}`), formation_id }));
  await must(
    population.release({
      ...forcePublication(`free-${formation_id}`),
      ledger_id: LEDGER_MAIN,
      formation_id,
    }),
  );
}

/** The act is refused for this reason, and not one byte of the journal moves. */
async function refused(dir: string, act: () => Promise<unknown>, reason: string) {
  const before = journalOf(dir);
  expect(await act(), reason).toMatchObject(refusal(reason));
  expect(journalOf(dir)).toBe(before);
}

/** The groups an act commits, each with the exact state it was admitted on. */
async function captured(store: CampaignStore, act: () => Promise<unknown>) {
  const seen: { group: CommitGroup; state: CampaignState }[] = [];
  const commit = store.commit.bind(store);
  store.commit = (g) => {
    seen.push({ group: g as CommitGroup, state: store.canonicalState!() });
    return commit(g);
  };
  await act();
  store.commit = commit;
  return seen;
}

/** One committed state with one more fact laid over it: FIXTURE evidence for states no shipped path can reach. */
function withFact(state: CampaignState, key: string, value: unknown): CampaignState {
  const like = [...state.facts.values()][0]!;
  const fact = { ...like, key, value, version: 1 } as OwnerFact;
  const laid = { ...state, facts: new Map([...state.facts, [key, fact]]) };
  canonicalAdmission.initializeView!(laid, () => true);
  return laid;
}
/** Judged live and again on strict replay: both answers, null when admitted. */
const judged = (group: CommitGroup, state: CampaignState) => [
  canonicalAdmission.check(group, state) ?? null,
  canonicalAdmission.verifyHistorical!(group, state) ?? null,
];
const both = (reason: string) => [{ details: { reason } }, { details: { reason } }];

/** The registration of one count, with a second object of the same kind and its boundary put in the same group. */
function withAnother(group: CommitGroup, t: number, edit: (object: any) => void = () => undefined) {
  const forged = structuredClone(group) as any;
  const [first, index] = forged.writes;
  const id: string = first.value.object_id;
  const other = JSON.parse(JSON.stringify(first).replaceAll(id, `${id}-another`));
  other.value.next_boundary.at = at(t);
  edit(other.value);
  const { boundary_id } = other.value.next_boundary;
  index.value.entries.push({ object_id: other.value.object_id, boundary_id, at: at(t) });
  index.value.entries.sort(
    (a: any, b: any) => a.at.value - b.at.value || (a.object_id < b.object_id ? -1 : 1),
  );
  forged.writes = [first, other, index];
  return forged as CommitGroup;
}
/** The same reconciliation as an earlier build registers it. */
const readingNoRegister = (object: any) => {
  object.dependencies[0].reads = [];
  object.invalidators = [];
};

/** One loss as Military publishes it, built by hand so that it exists whether or not the build registers the two kinds. */
function rawLoss(store: CampaignStore, name: string, unit_ids: string[]): CommitGroup {
  const event: ForceEvent = {
    event_id: name,
    formation_id: "company",
    unit_ids,
    statement: "The far bank gave way under them.",
    ruling: DEATH_RULING,
    at: POP_TP,
  };
  const facts = [militaryFormationKey("company"), LEDGER, TEMPORAL_STATE_KEY].map((k) =>
    store.getFact(k)!,
  );
  const committer = { owner: OWNER_MILITARY, facet: FACET_MILITARY_LOSS };
  const write = (key: string, value: unknown) => ({
    key,
    ...committer,
    value: value as never,
    unit: null,
    basis: "raw-basis",
    secrecy: "raw-secrecy",
    expected_version: 0,
  });
  return {
    campaign_id: FIXTURE_CAMPAIGN,
    group_id: name,
    intent_id: `${name}-intent`,
    ...committer,
    cause: `${name}-cause`,
    rule:
      engine.ALL_FACT_KINDS.find((k) => (k.id as string) === "military_loss_register")?.rule ??
      SYNTH_RULE,
    authority: { ...CANON_WRITE_AUTHORITY },
    reads: facts.map((f) => ({ key: f.key, version: f.version })),
    depends_on: [...new Set(facts.map((f) => f.provenance.group_id))],
    writes: [
      write(EVENTS, { ledger_id: LEDGER_MAIN, events: [event], committer }),
      write(LOSSES, registerAfterLoss(LEDGER_MAIN, [], event)),
    ],
  };
}

describe("§6 item 4: the first red test", () => {
  it("a well-formed loss through real canonical admission is refused before the kinds are registered and admitted after", async () => {
    const { campaign, store } = await company();
    const lost = await store.commit(rawLoss(store, "raw-loss", [A]));
    expect(lost).toMatchObject({ ok: true, value: { replayed: false } });
    expect(campaign.verify()).toEqual([]);
  });
});

describe("T1, T2: a ruling is one event and one entry for each of the dead, and touches nothing else", () => {
  it("records both at the campaign's own time, in Population's existing shape, across a reopen", async () => {
    const { dir, campaign, store } = await company();
    const before = store.listFacts();
    await must(lose(store, "ford", "company", [B, A]));
    const event = {
      event_id: "force-group-ford",
      formation_id: "company",
      unit_ids: [A, B],
      statement: "The far bank gave way under them.",
      ruling: DEATH_RULING,
      at: POP_TP,
    };
    expect(store.getFact(EVENTS)!.value).toEqual({
      ledger_id: LEDGER_MAIN,
      events: [event],
      committer: { owner: OWNER_MILITARY, facet: FACET_MILITARY_LOSS },
    });
    expect((store.getFact(LOSSES)!.value as any).envelopes).toEqual(
      [A, B].map((u) => ({
        envelope_id: lossEnvelopeId("force-group-ford", u),
        causing_event: { owner: OWNER_MILITARY, event_id: "force-group-ford" },
        affected: { ledger_id: LEDGER_MAIN, unit_ids: [u] },
        basis: { at: POP_TP },
        consequence: {
          kind: "EXIT",
          adapter: "gm-adjudicated-military-loss",
          disposition: "CESSATION",
          unit_id: u,
          continuity_ref: null,
        },
        writer: { owner: OWNER_MILITARY },
        downstream_consumer: { owner: OWNER_POPULATION, ledger_id: LEDGER_MAIN },
      })),
    );
    // nothing but the two records: not the formation, the ledger, Health or anything else
    const added = store.listFacts().filter((f) => f.key !== EVENTS && f.key !== LOSSES);
    expect(added).toEqual(before);
    const held = store.listFacts();
    await campaign.close();
    const again = await must(CanonicalCampaign.open(dir, { buildId: "force" }));
    expect(again.store.listFacts()).toEqual(held);
    expect(again.verify()).toEqual([]);
    await again.close();
  });

  it("refuses the whole act for one unlawful name, byte for byte", async () => {
    const { dir, store } = await company();
    await must(detach(store, "picket", [D]));
    await refused(dir, () => lose(store, "x1", "company", [A, E]), "UNIT_NOT_A_MEMBER");
    // a detachment is its own formation: its people are not the parent's to lose
    await refused(dir, () => lose(store, "x2", "company", [A, D]), "UNIT_NOT_A_MEMBER");
    await refused(dir, () => lose(store, "x3", "nobody", [A]), "NO_FORMATION");
    await must(lose(store, "ford", "company", [A]));
    await refused(dir, () => lose(store, "x4", "company", [B, A]), "UNIT_DEAD");
    await must(recombine(store, "picket"));
    await refused(dir, () => lose(store, "x5", "picket", [D]), "FORMATION_RETIRED");
    await disband(store);
    await refused(dir, () => lose(store, "x6", "company", [B]), "FORMATION_RETIRED");
    const twice = await lose(store, "x7", "company", [B, B]);
    expect(twice.ok).toBe(false);
  });

  it("FIXTURE: refuses a player character, now or once, an occupied and a named person, live and on replay", async () => {
    const { store } = await company();
    const [loss] = await captured(store, () => must(lose(store, "ford", "company", [A, B])));
    const { group, state } = loss!;
    expect(judged(group, withFact(state, "x", {}))).toEqual([null, null]);
    const occupancy = {
      pc_id: B,
      act_id: "act-1",
      status: "OPEN",
      interval: { from: POP_TP, to: at(130) },
      commitment: { fact_key: "k", version: 1 },
      mechanism: { fact_key: "k", version: 1 },
      representation: { fact_key: "k", version: 1 },
      committer: { owner: OWNER_POPULATION, facet: "population_pc_occupancy" },
    };
    const bound = await ordinaryCampaign(tempDir(), 1);
    await must(release(bound.campaign, A));
    await must(bind(bound.campaign, A));
    const binding = bound.campaign.store.getFact(PLAYER_CHARACTER_BINDING_KEY)!.value;
    for (const [key, value, reason] of [
      [pcExistenceContractKey(B), {}, "UNIT_IS_PLAYER_CHARACTER"],
      [PLAYER_CHARACTER_BINDING_KEY, binding, "UNIT_IS_PLAYER_CHARACTER"],
      [popPcOccupancyKey(B), occupancy, "UNIT_OCCUPIED"],
      [populationWorkshopPickupOccupancyKey(B), {}, "UNIT_OCCUPIED"],
      [namedActorExistenceBasisKey(B), {}, "UNIT_IS_NAMED_ACTOR"],
    ] as const)
      expect(judged(group, withFact(state, key, value)), reason).toMatchObject(both(reason));
  });

  it("refuses a missing or forged ruling and a forged publisher, and writes nothing", async () => {
    const { dir, store } = await company();
    const before = journalOf(dir);
    const { statement, authority } = DEATH_RULING;
    const { military } = owners(store);
    const loss = { formation_id: "company", unit_ids: [A], statement: "The bank gave way." };
    for (const [i, ruling] of [
      undefined,
      { ...DEATH_RULING, statement: "" },
      { statement, authority: { role: "role.player", permission: "permission.rule.adjudicate" } },
      { statement, authority: { role: "role.gm", permission: "permission.canon.write" } },
      { statement, authority, wish: "The player asked for it." },
    ].entries()) {
      const act = { ...forcePublication(`r-${i}`), ...loss, ruling: ruling as never };
      expect((await military.recordLosses(act)).ok, String(i)).toBe(false);
    }
    const mute = { ...forcePublication("mute"), ...loss, statement: "", ruling: DEATH_RULING };
    expect((await military.recordLosses(mute)).ok).toBe(false);
    const gm = { ...rawLoss(store, "gm", [A]), authority };
    expect(await store.commit(gm)).toMatchObject({
      ok: false,
      error: { code: "AUTHORITY_DENIED" },
    });
    expect(journalOf(dir)).toBe(before);
  });
});

describe("case 2: the two records never part, live, raw or on replay", () => {
  const edits: Record<string, (events: any[], envelopes: any[], g: any) => void> = {
    "an earlier event altered": (e) => (e[0].statement = "They ran."),
    "an earlier event dropped": (e) => e.splice(0, 1),
    "an earlier entry dropped": (_, x) => x.splice(0, 1),
    "an earlier entry altered": (_, x) => (x[0].basis.at = at(119)),
    "the event without its entries": (_, x) => x.splice(1),
    "one entry of the event missing": (_, x) => x.splice(1, 1),
    "the entries without their event": (e) => e.splice(1),
    "two events at once": (e) => e.push({ ...e[1], event_id: "another", unit_ids: [D] }),
    "an added entry for a unit outside the ruling": (_, x) => x.push(entryOf(x[1], D)),
    "an added entry for a unit outside the ledger": (_, x) => x.push(entryOf(x[1], "p-stranger")),
    "a reversible exit": (_, x) =>
      Object.assign(x[1].consequence, {
        disposition: "REVERSIBLE_MEMBERSHIP_EXIT",
        continuity_ref: "they-may-return",
      }),
    "a backdated ruling": (e, x) => {
      e[1].at = at(119);
      for (const entry of x.slice(1)) entry.basis.at = at(119);
    },
    "a ruling dated ahead": (e, x) => {
      e[1].at = at(121);
      for (const entry of x.slice(1)) entry.basis.at = at(121);
    },
    "an event another group is named for": (e, x) => {
      e[1].event_id = "elsewhere";
      for (const entry of x.slice(1)) {
        entry.causing_event.event_id = "elsewhere";
        entry.envelope_id = lossEnvelopeId("elsewhere", entry.consequence.unit_id);
      }
    },
    "a forged ruling": (e) => (e[1].ruling.authority.role = "role.player"),
    "a score": (e) => (e[1].casualty_rate = 0.5),
    "only one of the two records": (_, _x, g) => g.writes.splice(1, 1),
    "a third write": (_, _x, g) =>
      g.writes.push({ ...g.writes[0], key: militaryFormationKey("other") }),
    "another ledger's key": (_, _x, g) => (g.writes[1].key = militaryLossRegisterKey(LEDGER_OTHER)),
    "a formation of another ledger": (e) => (e[1].formation_id = "nobody"),
    "an unread ledger": (_, _x, g) => (g.reads = g.reads.filter((r: any) => r.key !== LEDGER)),
  };
  const entryOf = (like: any, unit: string) => ({
    ...structuredClone(like),
    envelope_id: `${like.envelope_id}~${unit}`,
    affected: { ledger_id: LEDGER_MAIN, unit_ids: [unit] },
    consequence: { ...like.consequence, unit_id: unit },
  });

  it("refuses every altered, dropped or added part, and writes nothing", async () => {
    const { dir, campaign, store } = await company();
    await must(lose(store, "ford", "company", [A]));
    const [second] = await captured(store, () => must(lose(store, "mill", "company", [B, C])));
    const { group, state } = second!;
    // the untouched group stands, so each refusal below is its edit's
    expect(judged(group, withFact(state, "x", {}))).toEqual([null, null]);
    await campaign.close();
    const lines = journalOf(dir).trimEnd().split("\n");
    for (const [name, edit] of Object.entries(edits)) {
      const forged = structuredClone(group) as any;
      const [record, register] = forged.writes.map((w: any) => w.value);
      edit(record.events, register.envelopes, forged);
      const [live, replay] = judged(forged, withFact(state, "x", {}));
      expect(live, `${name}, raw`).not.toBeNull();
      expect(replay, `${name}, on replay`).not.toBeNull();
    }
    expect(lines.length).toBeGreaterThan(0);
    expect(Object.keys(edits)).toHaveLength(21);
  });

  it("a package whose journal was built outside admission does not open", async () => {
    const src = tempDir();
    const { campaign, store } = await company(src);
    await must(lose(store, "ford", "company", [A]));
    await must(count(store, "count", T_COUNT));
    await campaign.close();
    const rebuilt = async (mutate: (value: any, key: string, group: CommitGroup) => void) => {
      const dir = tempDir();
      const raw = await must(
        createFileCampaign(dir, { campaignId: FIXTURE_CAMPAIGN, owners: CANONICAL_OWNER_REGISTRY }),
      );
      for (const line of journalOf(src).trimEnd().split("\n")) {
        const { group } = JSON.parse(line) as { group: CommitGroup };
        for (const w of group.writes) mutate(w.value, w.key, group);
        await must(raw.commit(group));
      }
      await raw.close();
      const back = await CanonicalCampaign.open(dir, { buildId: "b" });
      if (back.ok) await back.value.close();
      return back.ok;
    };
    expect(await rebuilt(() => undefined)).toBe(true);
    // somebody who was never a member, named alike in both records, so that only the owner's rule at the actual prestate can object
    const stranger = (v: any, key: string) => {
      if (key === EVENTS) v.events[0].unit_ids = [E];
      if (key === LOSSES)
        Object.assign(v.envelopes[0], {
          envelope_id: lossEnvelopeId("force-group-ford", E),
          affected: { ledger_id: LEDGER_MAIN, unit_ids: [E] },
          consequence: { ...v.envelopes[0].consequence, unit_id: E },
        });
    };
    expect(await rebuilt(stranger)).toBe(false);
    // a count that would not recompose what it must
    const other = (v: any, key: string) => {
      if (key === temporalObjectKey("force-group-count"))
        v.dependencies[0].produces.push(populationCohortKey(LEDGER_MAIN, "nobody"));
    };
    expect(await rebuilt(other)).toBe(false);
    // two counts in one group, each lawful by itself: a plain second reconciliation in its place would open
    const beside = (edit?: (object: any) => void) => (_: any, key: string, group: any) => {
      if (key !== temporalObjectKey("force-group-count")) return;
      group.writes = withAnother(group, 160, edit).writes;
      if (edit) edit(group.writes[0].value);
    };
    expect(await rebuilt(beside(readingNoRegister))).toBe(true);
    expect(await rebuilt(beside())).toBe(false);
  });
});

describe("T3: the count a death calls for", () => {
  it("is refused with none to count, one pending, or a time not later; runs once when reached; and counts nobody twice", async () => {
    const { dir, campaign, store } = await company();
    await refused(dir, () => count(store, "c0", T_COUNT), "NO_UNCOUNTED_DEATH");
    await must(lose(store, "ford", "company", [A]));
    await refused(dir, () => count(store, "c1", POP_TP), "COUNT_NOT_LATER");
    await refused(dir, () => count(store, "c2", at(119)), "COUNT_NOT_LATER");
    await refused(
      dir,
      () => count(store, "c3", { unit: "another-unit", value: 900 }),
      "COUNT_NOT_LATER",
    );
    await refused(dir, () => count(store, "c4", T_COUNT, LEDGER_OTHER), "NO_POPULATION_CLOSE");
    await must(count(store, "first", T_COUNT));
    await refused(dir, () => count(store, "c5", at(170)), "COUNT_PENDING");
    // registering it counted nobody; one unit short of it runs nothing
    await advance(store, "tx-short", at(149));
    expect([store.getFact(LEDGER)!.version, uncounted(store)]).toEqual([2, [A]]);
    // a second death before the count is taken by that same count
    await must(lose(store, "mill", "company", [B]));
    await advance(store, "tx-count", T_COUNT);
    expect(unitsOf(store)).toEqual([C, D, E, F]);
    const close = store.getFact(populationCloseKey(LEDGER_MAIN))!;
    expect(close.version).toBe(2);
    expect(close.value).toMatchObject({
      resolution_point: T_COUNT,
      entries: [],
      exits: [{ unit_id: A }, { unit_id: B }],
      opening: { count: 6 },
      closing: { count: 4 },
      close_stage: { prospective_result_id: "force-group-first" },
      close_basis: { name: POPULATION_CLOSE_NAME },
    });
    await refused(dir, () => count(store, "c6", at(200)), "NO_UNCOUNTED_DEATH");
    // a later death and a later count
    await must(lose(store, "weir", "company", [C]));
    await must(count(store, "second", at(200)));
    await advance(store, "tx-later", at(230));
    expect(unitsOf(store)).toEqual([D, E, F]);
    expect((store.getFact(LEDGER)!.value as any).consumed_envelopes).toHaveLength(3);
    expect((store.getFact(populationCloseKey(LEDGER_MAIN))!.value as any).exits).toHaveLength(1);
    expect(store.getFact(TEMPORAL_STATE_KEY)!.value).toMatchObject({
      canonical_time: at(230),
      continuation: null,
    });
    const held = store.listFacts();
    expect(campaign.verify()).toEqual([]);
    await campaign.close();
    const again = await must(CanonicalCampaign.open(dir, { buildId: "force" }));
    expect(again.store.listFacts()).toEqual(held);
    await again.close();
  });

  it("is refused before the first count has run, and a campaign without one still gets none", async () => {
    // the population proof's own campaign, whose first close is registered and has not run
    const { campaign } = await seededPopulationCampaign(tempDir());
    expect(await count(campaign.store, "early", at(300))).toMatchObject(
      refusal("NO_POPULATION_CLOSE"),
    );
  });

  it("is refused while a Cohort it must recompose depends on another owner's criterion", async () => {
    const dir = tempDir();
    const { campaign, coordinator } = await seededPopulationCampaign(dir);
    await must(coordinator.advance(advanceToRequest("tx-pop-1", POP_TP)));
    await must(muster(campaign.store, "company", ["u-1", "u-2"]));
    await must(lose(campaign.store, "ford", "company", ["u-1"]));
    const own = await count(campaign.store, "c", at(400));
    expect(own).toMatchObject({ ok: false });
    // the fixture's second close is registered for a consumer's barrier only, so nothing is pending on this ledger's own account
    expect(own.ok || (own.error.details as any).reason).toBe("EXTERNAL_CRITERION");
  });

  it("raw and on replay: only Population's own derived reconciliation is one, and an object that reads no loss register is not judged", async () => {
    const { store } = await company();
    await must(lose(store, "ford", "company", [A]));
    const [registered] = await captured(store, () => must(count(store, "first", T_COUNT)));
    const { group, state } = registered!;
    expect(judged(group, withFact(state, "x", {}))).toEqual([null, null]);
    const shapes: Record<string, (o: any) => void> = {
      "another result": (o) => (o.dependencies[0].stage.prospective_result_id = "another"),
      "a Cohort nobody declared": (o) =>
        o.dependencies[0].produces.push(populationCohortKey(LEDGER_MAIN, "nobody")),
      "no close": (o) => o.dependencies[0].produces.pop(),
      "another basis": (o) => (o.last_resolved_basis = at(110)),
      "no boundary": (o) => (o.next_boundary = null),
      "a further source": (o) =>
        o.dependencies[0].reads.push({
          ...o.dependencies[0].reads[0],
          source: { owner: OWNER_MILITARY, fact_key: militaryFormationKey("company") },
        }),
    };
    for (const [name, edit] of Object.entries(shapes)) {
      const forged = structuredClone(group) as any;
      edit(forged.writes[0].value);
      const [live, replay] = judged(forged, withFact(state, "x", {}));
      expect(live, `${name}, raw`).not.toBeNull();
      expect(replay, `${name}, on replay`).not.toBeNull();
    }
    // the same reconciliation reading no register is an earlier build's: this rule leaves it to the rules it was always under
    const plain = structuredClone(group);
    readingNoRegister(plain.writes[0]!.value);
    expect(judged(plain, withFact(state, "x", {}))).toEqual([null, null]);
  });

  it("raw and on replay: is registered alone, beside no other count and no other object; a group with no such count is not judged", async () => {
    const { store } = await company();
    await must(lose(store, "ford", "company", [A]));
    const [registered] = await captured(store, () => must(count(store, "first", T_COUNT)));
    const { group, state } = registered!;
    const laid = withFact(state, "x", {});
    const alone = both("COUNT_NOT_ALONE");
    expect(judged(withAnother(group, 150), laid), "two at one instant").toMatchObject(alone);
    for (const t of [140, 160])
      expect(judged(withAnother(group, t), laid), `another at ${t}`).toMatchObject(alone);
    expect(judged(withAnother(group, 160, readingNoRegister), laid)).toMatchObject(alone);
    const plain = withAnother(group, 160, readingNoRegister);
    readingNoRegister(plain.writes[0]!.value);
    expect(judged(plain, laid)).toEqual([null, null]);
  });

  it("FIXTURE: is refused while any gathering is in progress, whenever it finishes, live and on replay, and by no other boundary", async () => {
    const { store } = await company();
    await must(lose(store, "ford", "company", [A]));
    const [registered] = await captured(store, () => must(count(store, "first", T_COUNT)));
    const { group, state } = registered!;
    const boundary = (value: number, object_id: string) =>
      withFact(state, TEMPORAL_BOUNDARY_INDEX_KEY, {
        entries: [{ object_id, boundary_id: "b", at: at(value) }],
      });
    const gathering = productionExtractionObjectId("pc-collection:x");
    for (const finish of [151, 150, 149, 121])
      expect(judged(group, boundary(finish, gathering)), String(finish)).toMatchObject(
        both("GATHERING_IN_PROGRESS"),
      );
    // laid over the index alone, the group's own index write no longer fits it; this rule's answer is the replayed one
    expect(judged(group, boundary(149, "somebody-elses-work"))[1]).toBeNull();
  });
});

const place = { world_id: FIXTURE_WORLD_ID, locus_id: FIXTURE_LOCUS_ID };
const release = (c: CanonicalCampaign, pc_id: string) =>
  c.releasePlayerCharacter({
    ...forcePublication(`pc-${pc_id}`),
    contract: fixtureContract({ pc_id }),
  });
const bind = async (c: CanonicalCampaign, pc_id: string) => {
  await must(c.initializePcStandingInstructionLedger({ pc_id, ...place }));
  return c.bindPlayerCharacter({
    ...forcePublication(`bind-${pc_id}`),
    pc_id,
    ...place,
    insertion: fixtureInsertionFact(),
  });
};
const demand = (store: CampaignStore, n: number, unit_id: string) =>
  new EconomyAdapter(store).issueDemand({
    ...economyPublication(n),
    demand: {
      demand_envelope_id: `demand-${n}`,
      carrier: { kind: "POPULATION_UNIT", ledger_id: LEDGER_MAIN, unit_id },
      demand_entry: demandEntry(),
    },
  });

describe("T4: a recorded death, counted or not", () => {
  it("refuses a claim, a detachment, a player character and a new demand, before and after the count and after disbanding", async () => {
    const { dir, campaign, store } = await company();
    await must(lose(store, "ford", "company", [A]));
    let n = 100;
    const everything = async (raised: boolean, counted: boolean) => {
      const dead = "UNIT_DEAD";
      if (raised) await refused(dir, () => detach(store, `d${n++}`, [A, B]), dead);
      else await refused(dir, () => muster(store, `m${n++}`, [A, F]), dead);
      await refused(dir, () => release(campaign, A), dead);
      // once counted, the ledger holds nobody of that name and Economy's own earlier rule answers first
      if (!counted) return refused(dir, () => demand(store, n++, A), dead);
      const before = journalOf(dir);
      expect(await demand(store, n++, A)).toMatchObject({
        ok: false,
        error: { code: "REFERENCE_INVALID", details: { unit_id: A } },
      });
      expect(journalOf(dir)).toBe(before);
    };
    await everything(true, false);
    await must(count(store, "first", T_COUNT));
    await everything(true, false);
    await advance(store, "tx-count", T_COUNT);
    // counted: the ledger no longer holds them, and the answer is still that they are dead
    await everything(true, true);
    await disband(store);
    await everything(false, true);
    // everyone living is exactly as free as before
    await must(muster(store, "second", [B, C, F]));
    await must(detach(store, "picket", [C], "second"));
    await must(demand(store, 300, B));
    await must(release(campaign, D));
    await must(bind(campaign, D));
    expect(campaign.verify()).toEqual([]);
  });

  it("gap 1: after muster, losses and disbanding with no count, the same person is not claimed again", async () => {
    const { dir, store } = await company();
    await must(lose(store, "ford", "company", [A]));
    await disband(store);
    expect(uncounted(store)).toEqual([A]);
    // no caller names the register: the engine reads it itself
    await refused(dir, () => muster(store, "second", [A]), "UNIT_DEAD");
    await must(muster(store, "third", [B]));
  });

  it("gap 2: a loss cannot name somebody claimed and not yet mustered, so none lands between the claim and the membership", async () => {
    const { dir, store } = await company(tempDir(), [A, B]);
    await must(
      owners(store).population.register({
        ...forcePublication("late-claim"),
        claim: claimOf("late", [C]),
      }),
    );
    await refused(dir, () => lose(store, "x", "late", [C]), "NO_FORMATION");
    await refused(dir, () => lose(store, "y", "company", [C]), "UNIT_NOT_A_MEMBER");
  });

  it("FIXTURE: refuses the muster, binding and occupied intervals of a person recorded dead, live and on replay", async () => {
    const { store } = await ordinaryCampaign(tempDir(), 3).then((s) => s.campaign);
    const [, mustered] = await captured(store, () => must(muster(store, "company", [A, B])));
    const event = {
      event_id: "laid",
      formation_id: "company",
      unit_ids: [B],
      statement: "s",
      ruling: DEATH_RULING,
      at: POP_TP,
    };
    const dead = (state: CampaignState) =>
      withFact(state, LOSSES, registerAfterLoss(LEDGER_MAIN, [], event));
    expect(judged(mustered!.group, dead(mustered!.state))).toMatchObject(both("UNIT_DEAD"));

    const pc = await ordinaryCampaign(tempDir(), 3);
    const made = await captured(pc.campaign.store, async () => {
      await must(release(pc.campaign, B));
      await must(bind(pc.campaign, B));
    });
    const ofPc = made.filter(({ group }) =>
      group.writes.some((w) =>
        [PLAYER_CHARACTER_BINDING_KEY, pcExistenceContractKey(B)].includes(w.key),
      ),
    );
    expect(ofPc).toHaveLength(2);
    for (const { group, state } of ofPc) {
      expect(judged(group, withFact(state, "x", {}))).toEqual([null, null]);
      expect(judged(group, dead(state))).toMatchObject(both("UNIT_DEAD"));
    }
    // the occupied interval's own live path is the gathering suite's; here, the rule both occupancies share
    const occupancy = (status: string) =>
      ({
        ...mustered!.group,
        writes: [
          {
            ...mustered!.group.writes[0]!,
            value: {
              pc_id: B,
              act_id: "act-1",
              status,
              interval: { from: POP_TP, to: at(130) },
              commitment: { fact_key: "k", version: 1 },
              mechanism: { fact_key: "k", version: 1 },
              representation: { fact_key: "k", version: 1 },
              committer: { owner: OWNER_POPULATION, facet: "population_pc_occupancy" },
            },
          },
        ],
      }) as unknown as CommitGroup;
    const over = dead(mustered!.state);
    expect(occupancyOfClaimedPersonCheck(occupancy("OPEN"), over)).toMatchObject({
      details: { reason: "UNIT_DEAD" },
    });
    expect(occupancyOfClaimedPersonCheck(occupancy("RELEASED_DENIED"), over)).toBeNull();
    // the workshop pickup occupancy is a dormant kind that every path refuses to everyone, so its rule can be asked only directly
    const pickup = (value: unknown, state: CampaignState) => {
      const group = structuredClone(mustered!.group) as any;
      group.writes = [{ ...group.writes[0], key: S2_KEY, value }];
      return pickupOfClaimedPersonCheck(group, state);
    };
    const pcDead = withFact(
      mustered!.state,
      LOSSES,
      registerAfterLoss(LEDGER_MAIN, [], { ...event, unit_ids: [S2_PC] }),
    );
    expect(pickup(noncanonicalOpen(), pcDead)).toMatchObject({ details: { reason: "UNIT_DEAD" } });
    expect(pickup(noncanonicalOpen(), over)).toBeNull();
    expect(pickup(noncanonicalClosedPossessed(), pcDead)).toBeNull();
  });
});

describe("case 7: the living are never trapped by the dead", () => {
  it("a detachment with an uncounted death recombines and the company disbands; recombining conserves before and after the count", async () => {
    for (const counted of [false, true]) {
      const { campaign, store } = await company();
      await must(detach(store, "picket", [C, D]));
      await must(lose(store, "ford", "picket", [C]));
      if (counted) {
        await must(count(store, "first", T_COUNT));
        await advance(store, "tx-count", T_COUNT);
      }
      const death = counted ? "COUNTED" : "UNCOUNTED";
      expect(readFormation(store, "company")!.deaths).toEqual([]);
      expect(readFormation(store, "picket")!.members.map((m) => m.death)).toEqual([death, null]);
      await must(recombine(store, "picket"));
      const whole = readFormation(store, "company")!;
      expect(whole.formation.members).toEqual([A, B, C, D]);
      expect(whole.members.map((m) => m.death)).toEqual([null, null, death, null]);
      expect(whole.missing).toEqual([]);
      await disband(store);
      // a death is listed where it was ruled, also after the detachment and the company are gone
      expect(readFormation(store, "company")).toMatchObject({ claimed: false, deaths: [] });
      expect(readFormation(store, "picket")!.deaths).toEqual([
        {
          unit_id: C,
          event_id: "force-group-ford",
          statement: "The far bank gave way under them.",
          at: POP_TP,
          counted,
        },
      ]);
      expect(campaign.verify()).toEqual([]);
    }
  });
});

describe("T6: retry and interruption", () => {
  it("returns every act's original receipt on an exact retry, also after a reopen and after the count ran, and refuses a changed one", async () => {
    const { dir, campaign, store } = await company();
    const acts = [
      (s: CampaignStore) => lose(s, "ford", "company", [B, A]),
      (s: CampaignStore) => count(s, "first", T_COUNT),
    ];
    const receipts: unknown[] = [];
    for (const act of acts) {
      const done: any = await must(act(store) as Promise<any>);
      expect(await must(act(store) as Promise<any>)).toEqual({ ...done, replayed: true });
      receipts.push(done.receipt);
    }
    await advance(store, "tx-count", T_COUNT);
    await must(lose(store, "mill", "company", [C]));
    await campaign.close();
    const before = journalOf(dir);
    const again = await must(CanonicalCampaign.open(dir, { buildId: "force" }));
    for (const [i, act] of acts.entries())
      expect(await must(act(again.store) as Promise<any>)).toEqual({
        receipt: receipts[i],
        replayed: true,
      });
    const conflict = { ok: false, error: { code: "INTENT_CONFLICT" } };
    expect(await lose(again.store, "ford", "company", [A])).toMatchObject(conflict);
    expect(await lose(again.store, "ford", "company", [A, B], "They ran.")).toMatchObject(conflict);
    expect(await count(again.store, "first", at(151))).toMatchObject(conflict);
    expect(journalOf(dir)).toBe(before);
    await again.close();
  });

  it("is whole or absent whatever file operation a loss or a count is cut at, and the retry finishes it once", async () => {
    const seed = async (lost: boolean) => {
      const { dir, campaign, store } = await company();
      if (lost) await must(lose(store, "ford", "company", [A, B]));
      await campaign.close();
      return dir;
    };
    const open = (dir: string, fs = nodeFs) =>
      must(CanonicalCampaign.open(dir, { buildId: "force", fs }));
    for (const [lost, act] of [
      [false, (s: CampaignStore) => lose(s, "ford", "company", [A, B])],
      [true, (s: CampaignStore) => count(s, "first", T_COUNT)],
    ] as const) {
      const probe = instrumentFs(nodeFs);
      const whole = await open(await seed(lost), probe.fs);
      const from = probe.count();
      await must(act(whole.store) as Promise<any>);
      const to = probe.count();
      const expected = { head: whole.store.head(), facts: whole.store.listFacts() };
      await whole.close();
      const seen = new Set<boolean>();
      for (let failAt = from + 1; failAt <= to; failAt++)
        for (const when of ["before", "after"] as const) {
          const dir = await seed(lost);
          const cut = await open(dir, instrumentFs(nodeFs, { failAt, when }).fs);
          const r = await act(cut.store);
          if (!r.ok) expect(r.error.code).toMatch(/UNKNOWN_OUTCOME|STORE_POISONED/);
          await cut.close();
          const again = await open(dir);
          const { store } = again;
          expect(store.getFact(EVENTS) === undefined).toBe(store.getFact(LOSSES) === undefined);
          seen.add(store.head().revision === expected.head.revision);
          await must(act(store) as Promise<any>);
          expect(store.head(), `${failAt} ${when}`).toEqual(expected.head);
          expect(store.listFacts()).toEqual(expected.facts);
          await again.close();
        }
      expect(seen).toEqual(new Set([true, false]));
    }
  }, 240_000);
});

describe("T5, case 10: a read for the GM, no score, and nothing for a player", () => {
  it("tells the dead from the missing, and lists them under the formation they died in", async () => {
    const { campaign, store } = await company();
    const roll = store.getFact(militaryFormationKey("company"));
    await must(lose(store, "ford", "company", [A]));
    expect(readFormation(store, "company")).toMatchObject({
      members_recorded: 4,
      members_in_ledger: 4,
      missing: [],
      members: [{ unit_id: A, death: "UNCOUNTED" }, { death: null }, { death: null }, {}],
      deaths: [{ unit_id: A, counted: false }],
    });
    await must(count(store, "first", T_COUNT));
    await advance(store, "tx-count", T_COUNT);
    expect(readFormation(store, "company")).toMatchObject({
      members_recorded: 4,
      members_in_ledger: 3,
      missing: [],
      members: [{ unit_id: A, presence: null, death: "COUNTED" }, {}, {}, {}],
      deaths: [{ unit_id: A, counted: true, at: POP_TP }],
    });
    // the whole-population count still completes, over the ledger alone: neither record carries a person
    const census = censusPopulationCarriers(new Map(store.listFacts().map((f) => [f.key, f])));
    expect(census.verdict).toBe("COMPLETE");
    expect(JSON.stringify(census)).not.toMatch(/military/);
    // the roll itself is not rewritten for a death or for its count
    expect(store.getFact(militaryFormationKey("company"))).toEqual(roll);
    expect(campaign.verify()).toEqual([]);
  });

  it("no score is representable, and no player-facing source names a loss", () => {
    const event = {
      event_id: "e",
      formation_id: "f",
      unit_ids: ["u"],
      statement: "s",
      ruling: DEATH_RULING,
      at: POP_TP,
    };
    const record = (over: object, second?: object) => ({
      ledger_id: "l",
      events: [{ ...event, ...over }, ...(second ? [{ ...event, ...second }] : [])],
      committer: { owner: OWNER_MILITARY, facet: FACET_MILITARY_LOSS },
    });
    const lawful = (v: unknown) => ForceEventRecordSchema.safeParse(v).success;
    expect(lawful(record({}))).toBe(true);
    for (const field of ["odds", "roll", "strength", "morale", "injured", "captured", "missing"])
      expect(lawful(record({ [field]: 1 })), field).toBe(false);
    expect(lawful(record({ unit_ids: [] }))).toBe(false);
    expect(lawful(record({ statement: "" }))).toBe(false);
    expect(lawful(record({}, { event_id: "e2" })), "nobody dies twice").toBe(false);
    expect(lawful(record({}, { unit_ids: ["v"] })), "an event is recorded once").toBe(false);
    const root = join(import.meta.dirname, "../..");
    const files = ["packages/protocol/src", "apps/phone/src", "packages/operator/src"].flatMap(
      (d) =>
        readdirSync(join(root, d), { recursive: true, encoding: "utf8" })
          .filter((f) => f.endsWith(".ts") && (!d.includes("operator") || /player-view/.test(f)))
          .map((f) => join(root, d, f)),
    );
    expect(files.length).toBeGreaterThan(20);
    for (const f of files)
      expect(readFileSync(f, "utf8"), f).not.toMatch(
        /military_(loss|force)|military\/(losses|force-events)|recordedDeaths|uncountedDeaths|readFormation|militaryLossRegisterKey|militaryForceEventsKey/,
      );
  });
});

describe("case 8: a campaign with no recorded death", () => {
  it("is refused nothing and written nothing new: the same first count, claims and stand-down as before", async () => {
    const { store } = await company();
    await must(detach(store, "picket", [C]));
    await must(recombine(store, "picket"));
    await disband(store);
    await must(muster(store, "second", [A, B, C, D, E, F]));
    expect(store.listFacts().some((f) => f.facet === FACET_MILITARY_LOSS)).toBe(false);
    expect(store.getFact(populationCommitmentKey(LEDGER_MAIN))).toBeDefined();
    expect(clock(store).boundaryIndex().entries).toEqual([]);
  });
});
