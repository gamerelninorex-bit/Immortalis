/* eslint-disable @typescript-eslint/no-explicit-any -- tests forge raw groups and facts */
// FORCE-2b — the GM rules that named members of a formation were taken, and later that they are free. Brief revision 2, §6 item 5 and §7
// cases 2 to 6, 8 and 10. The campaign is built by the shipped owners and no fixture owner; every ruling, statement and person is a labelled
// fixture. Nothing here is a real player or a real GM.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CaptureEventRecordSchema,
  FACET_MILITARY_CAPTURE,
  FACET_WORLD_PERSON_CUSTODY,
  OWNER_MILITARY,
  OWNER_POPULATION,
  OWNER_WORLD_STATE,
  PLAYER_CHARACTER_BINDING_KEY,
  PersonCustodySchema,
  TEMPORAL_STATE_KEY,
  militaryCaptureEventsKey,
  militaryFormationKey,
  militaryForceEventsKey,
  militaryLossRegisterKey,
  namedActorExistenceBasisKey,
  pcExistenceContractKey,
  personCustodyKey,
  popPcOccupancyKey,
  populationLedgerKey,
  populationWorkshopPickupOccupancyKey,
  registerAfterLoss,
  type CommitGroup,
} from "@immortalis/contracts";
import {
  CANONICAL_OWNER_REGISTRY,
  CanonicalCampaign,
  EconomyAdapter,
  MilitaryFormationAdapter,
  PersonCustodyAdapter,
  canonicalAdmission,
  createFileCampaign,
  legacyContractAdmission,
  nodeFs,
  readFormation,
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
  at,
  demandEntry,
  economyPublication,
  fixtureContract,
  fixtureInsertionFact,
  instrumentFs,
} from "@immortalis/testkit";
import { pickupOfClaimedPersonCheck } from "../../packages/engine/src/owners/admission.ts";
import { occupancyOfClaimedPersonCheck } from "../../packages/engine/src/pc-collection/admission.ts";
import {
  FREED,
  TAKEN,
  admittedBy,
  both,
  capture,
  custodyOf,
  detach,
  disband,
  eventsOf,
  free,
  hold,
  judged,
  recombine,
  ruleCapture,
  withFact,
  type Admitted,
} from "../support/military-capture.ts";
import { DEATH_RULING, advance, count, lose, refusal } from "../support/military-loss.ts";
import {
  claimOf,
  forcePublication,
  muster,
  ordinaryCampaign,
  owners,
} from "../support/military.ts";
import { S2_KEY, S2_PC, noncanonicalOpen } from "../support/p5-s2-occupancy-fixture.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

const EVENTS = militaryCaptureEventsKey(LEDGER_MAIN);
const LEDGER = populationLedgerKey(LEDGER_MAIN);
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

const journalOf = (dir: string): string => readFileSync(join(dir, "journal.jsonl"), "utf8");
const statesOf = (store: CampaignStore, unit: string) =>
  custodyOf(store, unit)?.episodes.map((e) => e.state) ?? [];
const captivesOf = (store: CampaignStore, formation = "company") =>
  readFormation(store, formation)!.captures.map((c) => c.people.map((p) => [p.unit_id, p.state]));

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
const occupancyOf = (pc_id: string, status = "OPEN") => ({
  pc_id,
  act_id: "act-1",
  status,
  interval: { from: POP_TP, to: at(130) },
  commitment: { fact_key: "k", version: 1 },
  mechanism: { fact_key: "k", version: 1 },
  representation: { fact_key: "k", version: 1 },
  committer: { owner: OWNER_POPULATION, facet: "population_pc_occupancy" },
});
const demand = (store: CampaignStore, n: number, unit_id: string) =>
  new EconomyAdapter(store).issueDemand({
    ...economyPublication(n),
    demand: {
      demand_envelope_id: `demand-${n}`,
      carrier: { kind: "POPULATION_UNIT", ledger_id: LEDGER_MAIN, unit_id },
      demand_entry: demandEntry(),
    },
  });
const demandGroupOf = async (store: CampaignStore, n: number, unit: string) => {
  const [first] = await admittedBy(store, () => must(demand(store, n, unit)));
  return first!;
};

describe("§6 item 5 and C2: a ruling is one event and then one episode for each person it names", () => {
  it("records the cause first and the custody second, at the campaign's own time, across a reopen", async () => {
    const { dir, campaign, store } = await company();
    const before = store.listFacts();
    await must(ruleCapture(store, "ford", "company", [B, A]));
    const event = {
      event_id: "force-group-ford-event",
      formation_id: "company",
      unit_ids: [A, B],
      statement: TAKEN.statement,
      restraint: TAKEN.restraint,
      ruling: TAKEN.ruling,
      at: POP_TP,
    };
    expect(store.getFact(EVENTS)!.value).toEqual({
      ledger_id: LEDGER_MAIN,
      events: [event],
      committer: { owner: OWNER_MILITARY, facet: FACET_MILITARY_CAPTURE },
    });
    // the event alone holds nobody
    expect([custodyOf(store, A), custodyOf(store, B)]).toEqual([undefined, undefined]);
    expect(captivesOf(store)).toEqual([
      [
        [A, "CUSTODY_NOT_RECORDED"],
        [B, "CUSTODY_NOT_RECORDED"],
      ],
    ]);
    await must(hold(store, "ford"));
    for (const unit_id of [A, B])
      expect(custodyOf(store, unit_id)).toEqual({
        ledger_id: LEDGER_MAIN,
        unit_id,
        episodes: [
          {
            state: "HELD",
            cause: { owner: OWNER_MILITARY, event_id: event.event_id },
            restraint: TAKEN.restraint,
            held_since: POP_TP,
            recorded_by: "force-group-ford-custody",
            ending: null,
          },
        ],
        committer: { owner: OWNER_WORLD_STATE, facet: FACET_WORLD_PERSON_CUSTODY },
      });
    // nothing but the event record and the two people's: not the formation, the ledger, a claim, Health or the loss records
    const ours = [EVENTS, keyOf(A), keyOf(B)];
    expect(store.listFacts().filter((f) => !ours.includes(f.key))).toEqual(before);
    // the custody's own citation is the World Generation guard as extended, with the ratified pages in its lineage
    const { rule } = store.getFact(keyOf(A))!.provenance;
    expect(rule.native_pin).toBe("2026-09-25T13:44:22.668Z");
    expect(rule.clause).toContain("as extended to persons by F22-MAT-1 §3.1");
    for (const pin of ["09:18:16.280Z", "11:53:04.522Z", "11:54:10.682Z"])
      expect(rule.authority_lineage.join()).toContain(`2026-09-26T${pin}`);
    const held = store.listFacts();
    expect(campaign.verify()).toEqual([]);
    await campaign.close();
    const again = await must(CanonicalCampaign.open(dir, { buildId: "force" }));
    expect(again.store.listFacts()).toEqual(held);
    expect(again.verify()).toEqual([]);
    expect(readFormation(again.store, "company")!.members.map((m) => m.held)).toEqual([
      true,
      true,
      false,
      false,
    ]);
    await again.close();
  });

  it("C3: a release and an escape end the current episode, write nothing for Military, and leave the roll as it is", async () => {
    const { campaign, store } = await company();
    await must(capture(store, "ford", "company", [A, B, C]));
    const roll = store.getFact(militaryFormationKey("company"));
    const events = store.getFact(EVENTS);
    await advance(store, "tx-later", at(130));
    await must(free(store, "let-go", [B, A]));
    await must(free(store, "ran", [C], "ESCAPED"));
    for (const [unit, state, by] of [
      [A, "RELEASED", "let-go"],
      [B, "RELEASED", "let-go"],
      [C, "ESCAPED", "ran"],
    ] as const)
      expect(custodyOf(store, unit)!.episodes).toEqual([
        {
          state,
          cause: { owner: OWNER_MILITARY, event_id: "force-group-ford-event" },
          restraint: TAKEN.restraint,
          held_since: POP_TP,
          recorded_by: "force-group-ford-custody",
          ending: { ...FREED, at: at(130), recorded_by: `force-group-${by}` },
        },
      ]);
    expect(store.getFact(militaryFormationKey("company"))).toEqual(roll);
    expect(store.getFact(EVENTS)).toEqual(events);
    expect(readFormation(store, "company")!.members.map((m) => m.held)).toEqual([
      false,
      false,
      false,
      false,
    ]);
    // the same person can be taken again, and the earlier episode stays as it ended
    await must(capture(store, "mill", "company", [A]));
    expect(statesOf(store, A)).toEqual(["RELEASED", "HELD"]);
    expect(captivesOf(store)).toEqual([
      [
        [A, "RELEASED"],
        [B, "RELEASED"],
        [C, "ESCAPED"],
      ],
      [[A, "HELD"]],
    ]);
    expect(campaign.verify()).toEqual([]);
  });
});

describe("case 2: what a capture, a release and an escape refuse, byte for byte", () => {
  it("the whole act for one unlawful name", async () => {
    const { dir, store } = await company();
    await must(detach(store, "picket", [D]));
    const take = (name: string, formation: string, ids: string[]) => () =>
      ruleCapture(store, name, formation, ids);
    await refused(dir, take("x1", "company", [A, E]), "UNIT_NOT_A_MEMBER");
    // a detachment is its own formation: its people are not taken from the parent
    await refused(dir, take("x2", "company", [A, D]), "UNIT_NOT_A_MEMBER");
    await refused(dir, take("x3", "nobody", [A]), "NO_FORMATION");
    await must(lose(store, "ford", "company", [A]));
    await refused(dir, take("x4", "company", [A, B]), "UNIT_DEAD");
    await must(capture(store, "mill", "company", [B]));
    await refused(dir, take("x5", "company", [B, C]), "UNIT_HELD");
    await refused(dir, () => free(store, "f1", [B, C]), "UNIT_NOT_HELD");
    await refused(dir, () => free(store, "f2", [A], "ESCAPED"), "UNIT_DEAD");
    await refused(dir, () => free(store, "f3", [B], "RELEASED", LEDGER_OTHER), "UNIT_NOT_HELD");
    await refused(dir, () => hold(store, "never-ruled"), "NO_CAPTURE_EVENT");
    await must(recombine(store, "picket"));
    await refused(dir, take("x6", "picket", [D]), "FORMATION_RETIRED");
    await disband(store);
    await refused(dir, take("x7", "company", [C]), "FORMATION_RETIRED");
    const before = journalOf(dir);
    for (const act of [
      take("x8", "company", [C, C]),
      take("x9", "company", []),
      () => free(store, "f4", [B, B]),
      () => free(store, "f5", []),
    ])
      expect((await act()).ok).toBe(false);
    expect(journalOf(dir)).toBe(before);
  });

  it("FIXTURE: a player character, now or once, an occupied and a named person, in the event and again in the custody", async () => {
    const { store } = await company();
    const [event, custody] = await admittedBy(store, () =>
      must(capture(store, "ford", "company", [A, B])),
    );
    const bound = await ordinaryCampaign(tempDir(), 1);
    await must(release(bound.campaign, A));
    await must(bind(bound.campaign, A));
    const binding = bound.campaign.store.getFact(PLAYER_CHARACTER_BINDING_KEY)!.value;
    const dead = {
      event_id: "laid",
      formation_id: "company",
      unit_ids: [B],
      statement: "s",
      ruling: DEATH_RULING,
      at: POP_TP,
    };
    for (const { group, state } of [event!, custody!]) {
      expect(judged(group, withFact(state, "x", {}))).toEqual([null, null]);
      for (const [key, value, reason] of [
        [pcExistenceContractKey(B), {}, "UNIT_IS_PLAYER_CHARACTER"],
        [PLAYER_CHARACTER_BINDING_KEY, binding, "UNIT_IS_PLAYER_CHARACTER"],
        [popPcOccupancyKey(B), occupancyOf(B), "UNIT_OCCUPIED"],
        [populationWorkshopPickupOccupancyKey(B), {}, "UNIT_OCCUPIED"],
        [namedActorExistenceBasisKey(B), {}, "UNIT_IS_NAMED_ACTOR"],
        [
          militaryLossRegisterKey(LEDGER_MAIN),
          registerAfterLoss(LEDGER_MAIN, [], dead),
          "UNIT_DEAD",
        ],
      ] as const)
        expect(judged(group, withFact(state, key, value)), reason).toMatchObject(both(reason));
    }
  });

  it("FIXTURE: a member the ledger no longer holds, and a formation whose people another ledger holds", async () => {
    const { store } = await company();
    const [event] = await admittedBy(store, () =>
      must(ruleCapture(store, "ford", "company", [A, B])),
    );
    const { group, state } = event!;
    const ledger = state.facts.get(LEDGER)!.value as any;
    const units = ledger.units.filter((u: any) => u.unit_id !== B);
    const without = { ...ledger, units, count: { ...ledger.count, count: units.length } };
    expect(judged(group, withFact(state, LEDGER, without))).toMatchObject(
      both("UNIT_NOT_IN_LEDGER"),
    );
    const key = militaryFormationKey("company");
    const formation = structuredClone(state.facts.get(key)!.value) as any;
    formation.commitment.ledger_id = LEDGER_OTHER;
    const answer = {
      code: "REFERENCE_INVALID",
      message: expect.stringContaining("another ledger"),
    };
    expect(judged(group, withFact(state, key, formation))).toMatchObject([answer, answer]);
  });

  it("a missing or forged ruling, and a forged publisher", async () => {
    const { dir, store } = await company();
    await must(capture(store, "ford", "company", [B]));
    const before = journalOf(dir);
    const { statement, authority } = TAKEN.ruling;
    const military = new MilitaryFormationAdapter(store);
    const custody = new PersonCustodyAdapter(store);
    const named = { formation_id: "company", unit_ids: [A] };
    const freed = { ledger_id: LEDGER_MAIN, unit_ids: [B], state: "RELEASED" as const };
    for (const [i, ruling] of [
      undefined,
      { statement: "", authority },
      { statement, authority: { role: "role.player", permission: "permission.rule.adjudicate" } },
      { statement, authority: { role: "role.gm", permission: "permission.canon.write" } },
      { statement, authority, wish: "The player asked for it." },
    ].entries()) {
      const p = forcePublication(`r-${i}`);
      const taking = { ...p, ...named, ...TAKEN, ruling: ruling as never };
      expect((await military.recordCapture(taking)).ok, `capture ${i}`).toBe(false);
      const freeing = { ...p, ...freed, ...FREED, ruling: ruling as never };
      expect((await custody.end(freeing)).ok, `release ${i}`).toBe(false);
    }
    for (const field of ["statement", "restraint"])
      expect(
        (
          await military.recordCapture({
            ...forcePublication(field),
            ...named,
            ...TAKEN,
            [field]: "",
          })
        ).ok,
        field,
      ).toBe(false);
    expect(journalOf(dir)).toBe(before);
    // the ruling is the GM's; the publication stays the archivist's
    const scratch = await company();
    const [ruled] = await admittedBy(scratch.store, () =>
      must(ruleCapture(scratch.store, "ford", "company", [A])),
    );
    const { store: other } = await company();
    expect(await other.commit({ ...ruled!.group, authority } as never)).toMatchObject({
      ok: false,
      error: { code: "AUTHORITY_DENIED" },
    });
  });
});

type Edit = (g: any, v: any) => void;
/** Each edit of an admitted group is refused raw and on replay, on the very state the untouched group is admitted on. */
function everyEditRefused({ group, state }: Admitted, edits: Record<string, Edit>, size: number) {
  expect(judged(group, withFact(state, "x", {}))).toEqual([null, null]);
  for (const [name, edit] of Object.entries(edits)) {
    // through text, so that no two people's records share an object and an edit of one is an edit of one
    const forged = JSON.parse(JSON.stringify(group)) as any;
    edit(forged, forged.writes[0].value);
    const [live, replay] = judged(forged, withFact(state, "x", {}));
    expect(live, `${name}, raw`).not.toBeNull();
    expect(replay, `${name}, on replay`).not.toBeNull();
  }
  expect(Object.keys(edits)).toHaveLength(size);
}
const unread =
  (key: string): Edit =>
  (g) =>
    (g.reads = g.reads.filter((r: any) => r.key !== key));

describe("case 2, raw and on replay", () => {
  it("one capture is exactly one new event, and nothing earlier changes", async () => {
    const { store } = await company();
    await must(capture(store, "ford", "company", [A]));
    const [second] = await admittedBy(store, () =>
      must(ruleCapture(store, "mill", "company", [B, C])),
    );
    everyEditRefused(
      second!,
      {
        "an earlier event altered": (_, v) => (v.events[0].statement = "They ran."),
        "an earlier event dropped": (_, v) => v.events.splice(0, 1),
        "no new event": (_, v) => v.events.pop(),
        "two events at once": (_, v) =>
          v.events.push({ ...v.events[1], event_id: "another", unit_ids: [D] }),
        "a stranger named": (_, v) => (v.events[1].unit_ids = [B, E]),
        "someone already held": (_, v) => (v.events[1].unit_ids = [A, B]),
        "a backdated ruling": (_, v) => (v.events[1].at = at(119)),
        "a ruling dated ahead": (_, v) => (v.events[1].at = at(121)),
        "an event another group is named for": (_, v) => (v.events[1].event_id = "elsewhere"),
        "a forged ruling": (_, v) => (v.events[1].ruling.authority.role = "role.player"),
        "a captor": (_, v) => (v.events[1].captor = "the-riders"),
        "a legal status": (_, v) => (v.events[1].status = "PRISONER"),
        "a formation of nobody's": (_, v) => (v.events[1].formation_id = "nobody"),
        "another ledger's key": (g) => (g.writes[0].key = militaryCaptureEventsKey(LEDGER_OTHER)),
        "a second write": (g) =>
          g.writes.push({ ...g.writes[0], key: militaryCaptureEventsKey(LEDGER_OTHER) }),
        "an unread formation": unread(militaryFormationKey("company")),
        "an unread ledger": unread(LEDGER),
        "an unread time": unread(TEMPORAL_STATE_KEY),
        "an unread record": unread(EVENTS),
      },
      19,
    );
  });

  it("custody is exactly the episode its event opens, for exactly the people it names", async () => {
    const { store } = await company();
    // an earlier capture of the same person, ended, so that there is something earlier to change
    await must(capture(store, "ford", "company", [B, D]));
    await must(free(store, "let-go", [B]));
    const [, custody] = await admittedBy(store, () =>
      must(capture(store, "mill", "company", [B, C])),
    );
    const last = (g: any, i: number) => g.writes[i].value.episodes.at(-1);
    everyEditRefused(
      custody!,
      {
        "an earlier episode altered": (_, v) => (v.episodes[0].restraint = "Nothing at all."),
        "an earlier episode dropped": (_, v) => v.episodes.splice(0, 1),
        "an earlier episode reopened": (_, v) =>
          Object.assign(v.episodes[0], { state: "HELD", ending: null }),
        "no new episode": (_, v) => v.episodes.pop(),
        "one person of the event missing": (g) => g.writes.splice(1, 1),
        "a person the event does not name": (g) => {
          const w = structuredClone(g.writes[1]);
          w.key = keyOf(A);
          w.value.unit_id = A;
          g.writes.push(w);
        },
        "one person in another's place": (g) => {
          g.writes[1].key = keyOf(A);
          g.writes[1].value.unit_id = A;
        },
        "a cause nobody recorded": (g) => {
          for (const i of [0, 1]) last(g, i).cause.event_id = "elsewhere";
        },
        "an earlier event as the cause": (g) => {
          for (const i of [0, 1]) last(g, i).cause.event_id = "force-group-ford-event";
        },
        "a cause for one that is not the other's": (g) => (last(g, 1).cause.event_id = "elsewhere"),
        "other words of restraint": (g) => (last(g, 1).restraint = "A locked room."),
        "another time": (g) => (last(g, 1).held_since = at(119)),
        "another group's name": (g) => (last(g, 1).recorded_by = "elsewhere"),
        "an episode that opens ended": (g) =>
          Object.assign(last(g, 1), {
            state: "RELEASED",
            ending: { ...FREED, at: POP_TP, recorded_by: g.group_id },
          }),
        "a motive": (g) => (last(g, 1).motive = "revenge"),
        "a holder": (g) => (last(g, 1).holder = "company"),
        "another ledger": (g) => {
          g.writes[1].value.ledger_id = LEDGER_OTHER;
          g.writes[1].key = personCustodyKey(LEDGER_OTHER, C);
        },
        "another person's key": (g) => (g.writes[1].key = keyOf(A)),
        "an unread cause": unread(EVENTS),
        "an unread time": unread(TEMPORAL_STATE_KEY),
        "an unread record": unread(keyOf(B)),
      },
      21,
    );
    // World-State's record is World-State's: Military can write none, nor both in one group
    const { group, state } = custody!;
    const forged = structuredClone(group) as any;
    Object.assign(forged, { owner: OWNER_MILITARY, facet: FACET_MILITARY_CAPTURE });
    for (const w of forged.writes)
      Object.assign(w, { owner: OWNER_MILITARY, facet: FACET_MILITARY_CAPTURE });
    expect(canonicalAdmission.check(forged, state)).not.toBeNull();
  });

  it("custody never begins without its event, at another time, from an event that is not the latest, or from one already used", async () => {
    const { dir, store } = await company();
    // cut after the event, and the same person taken again and freed at the same time: the first event is no longer the latest
    await must(ruleCapture(store, "first", "company", [A]));
    const [, second] = await admittedBy(store, () =>
      must(capture(store, "second", "company", [A])),
    );
    await must(free(store, "let-go", [A]));
    await refused(dir, () => hold(store, "first"), "NOT_LATEST_EVENT");
    // the event already opened its one episode for this person: neither a new act nor the original group again opens another
    const again = new PersonCustodyAdapter(store).hold({
      ...forcePublication("second-again"),
      ledger_id: LEDGER_MAIN,
      event_id: "force-group-second-event",
    });
    expect(await again).toMatchObject(refusal("EVENT_ALREADY_USED"));
    const raw = structuredClone(second!.group) as any;
    const now = store.canonicalState!();
    const was = store.getFact(keyOf(A))!;
    raw.writes[0].value.episodes = [
      ...(was.value as any).episodes,
      raw.writes[0].value.episodes[0],
    ];
    raw.writes[0].expected_version = was.version;
    raw.reads.push({ key: was.key, version: was.version });
    raw.depends_on.push(was.provenance.group_id);
    for (const answer of judged(raw, now)) expect(answer).not.toBeNull();
    // only the time has moved
    await must(ruleCapture(store, "third", "company", [B]));
    await advance(store, "tx-later", at(121));
    await refused(dir, () => hold(store, "third"), "EVENT_TIME_PASSED");
    // an event with no custody blocks nothing
    await must(capture(store, "fourth", "company", [B]));
    await disband(store);
    await must(muster(store, "second-company", [A, C]));
  });

  it("an ending is of people held now, and is exactly the ruling", async () => {
    const { store } = await company();
    await must(capture(store, "ford", "company", [A, B]));
    await must(capture(store, "mill", "company", [C]));
    const [ending] = await admittedBy(store, () => must(free(store, "let-go", [A, B])));
    const last = (g: any, i: number) => g.writes[i].value.episodes.at(-1);
    const stranger =
      (unit: string): Edit =>
      (g) => {
        const w = structuredClone(g.writes[1]);
        w.key = keyOf(unit);
        w.value.unit_id = unit;
        g.writes.push(w);
      };
    everyEditRefused(
      ending!,
      {
        "someone never held": stranger(D),
        "someone held from another event, unread": stranger(C),
        "one escaped and one released": (g) => (last(g, 1).state = "ESCAPED"),
        "one left as held": (g) => Object.assign(last(g, 1), { state: "HELD", ending: null }),
        "two rulings": (g) => (last(g, 1).ending.statement = "Something else."),
        "a backdated ending": (g) => {
          for (const i of [0, 1]) last(g, i).ending.at = at(119);
        },
        "another group's name": (g) => {
          for (const i of [0, 1]) last(g, i).ending.recorded_by = "elsewhere";
        },
        "a forged ruling": (g) => (last(g, 0).ending.ruling.authority.role = "role.player"),
        "the restraint rewritten": (g) => (last(g, 0).restraint = "Nothing at all."),
        "the cause rewritten": (g) => (last(g, 0).cause.event_id = "force-group-mill-event"),
        "a state nobody defined": (g) => (last(g, 0).state = "TRANSFERRED"),
        "an unread record": unread(keyOf(A)),
        "an unread time": unread(TEMPORAL_STATE_KEY),
      },
      13,
    );
    // the same group once the person is dead, or already free
    const { group, state } = ending!;
    const dead = registerAfterLoss(LEDGER_MAIN, [], {
      event_id: "laid",
      formation_id: "company",
      unit_ids: [B],
      statement: "s",
      ruling: DEATH_RULING,
      at: POP_TP,
    });
    expect(
      judged(group, withFact(state, militaryLossRegisterKey(LEDGER_MAIN), dead)),
    ).toMatchObject(both("UNIT_DEAD"));
    expect(judged(group, withFact(state, keyOf(B), custodyOf(store, B)))).toMatchObject(
      both("UNIT_NOT_HELD"),
    );
  });

  it("a package whose journal was built outside admission does not open", async () => {
    const src = tempDir();
    const { campaign, store } = await company(src);
    await must(capture(store, "ford", "company", [A]));
    await must(free(store, "let-go", [A]));
    await campaign.close();
    const rebuilt = async (
      edit: (group: any) => boolean | void,
      tail: (raw: CampaignStore) => Promise<unknown> = () => Promise.resolve(),
    ) => {
      const dir = tempDir();
      const raw = await must(
        createFileCampaign(dir, { campaignId: FIXTURE_CAMPAIGN, owners: CANONICAL_OWNER_REGISTRY }),
      );
      for (const line of journalOf(src).trimEnd().split("\n")) {
        const { group } = JSON.parse(line) as { group: CommitGroup };
        if (edit(group) !== false) await must(raw.commit(group));
      }
      await tail(raw);
      await raw.close();
      const back = await CanonicalCampaign.open(dir, { buildId: "b" });
      if (back.ok) await back.value.close();
      return back.ok;
    };
    const of = (g: CommitGroup, name: string) => g.group_id === `force-group-${name}`;
    expect(await rebuilt(() => undefined)).toBe(true);
    // somebody who was never a member, named alike in the event and in the custody
    expect(
      await rebuilt((g) => {
        if (of(g, "ford-event")) g.writes[0].value.events[0].unit_ids = [E];
        for (const w of g.writes)
          if (w.key === keyOf(A)) {
            w.key = keyOf(E);
            w.value.unit_id = E;
          }
        for (const r of g.reads) if (r.key === keyOf(A)) r.key = keyOf(E);
      }),
    ).toBe(false);
    // custody whose event was never recorded
    expect(
      await rebuilt((g) => {
        if (of(g, "ford-event")) return false;
        g.reads = g.reads.filter((r: any) => r.key !== EVENTS);
        g.depends_on = g.depends_on.filter((d: string) => d !== "force-group-ford-event");
      }),
    ).toBe(false);
    // the event drawn up for other words than the custody carries
    expect(
      await rebuilt((g) => {
        if (of(g, "ford-event")) g.writes[0].value.events[0].restraint = "A locked room.";
      }),
    ).toBe(false);
    // a second release of somebody already free
    const twice = async (raw: CampaignStore) => {
      const { group } = JSON.parse(journalOf(src).trimEnd().split("\n").at(-1)!) as any;
      const was = raw.getFact(keyOf(A))!;
      const read = { key: was.key, version: was.version };
      await must(
        raw.commit({
          ...group,
          group_id: "force-group-twice",
          intent_id: "force-intent-twice",
          reads: [...group.reads.filter((r: any) => r.key !== was.key), read],
          depends_on: [...group.depends_on, was.provenance.group_id],
          writes: [{ ...group.writes[0], expected_version: was.version }],
        }),
      );
    };
    expect(await rebuilt(() => undefined, twice)).toBe(false);
  });

  it("neither record is accepted by a package made under a pre-v0.9 Runtime Contract", async () => {
    const { store } = await company();
    const groups = await admittedBy(store, async () => {
      await must(capture(store, "ford", "company", [A]));
      await must(free(store, "let-go", [A]));
    });
    const legacy = legacyContractAdmission(canonicalAdmission);
    expect(groups).toHaveLength(3);
    for (const { group, state } of groups) {
      const reason = { details: { reason: "LEGACY_RUNTIME_CONTRACT_SURFACE" } };
      expect(legacy.check(group, state)).toMatchObject(reason);
      expect(legacy.verifyHistorical!(group, state)).toMatchObject(reason);
    }
  });
});

describe("case 3, C5: what a person cannot be while held", () => {
  it("refuses a claim, a detachment and a player character, also after disbanding; a release or an escape lifts it", async () => {
    const { dir, campaign, store } = await company();
    await must(capture(store, "ford", "company", [A, B]));
    let n = 100;
    await refused(dir, () => detach(store, `d${n++}`, [A, C]), "UNIT_HELD");
    await refused(dir, () => release(campaign, A), "UNIT_HELD");
    // everyone else is as free as before, and the captive may still carry a demand and return to a parent
    await must(detach(store, "picket", [C]));
    await must(demand(store, 200, A));
    await must(recombine(store, "picket"));
    await disband(store);
    await refused(dir, () => muster(store, `m${n++}`, [A, F]), "UNIT_HELD");
    await refused(dir, () => release(campaign, A), "UNIT_HELD");
    expect(captivesOf(store)).toEqual([
      [
        [A, "HELD"],
        [B, "HELD"],
      ],
    ]);
    await must(muster(store, "second", [C, F]));
    await must(free(store, "let-go", [A]));
    await must(free(store, "ran", [B], "ESCAPED"));
    await must(muster(store, "third", [A, B]));
    await must(detach(store, "third-picket", [B], "third"));
    await must(release(campaign, D));
    await must(bind(campaign, D));
    expect(campaign.verify()).toEqual([]);
  });

  it("refuses the muster of someone claimed for a second company before a cut capture was finished", async () => {
    const { dir, store } = await company();
    await must(ruleCapture(store, "ford", "company", [A]));
    await disband(store);
    const { population, military } = owners(store);
    await must(
      population.register({ ...forcePublication("late-claim"), claim: claimOf("late", [A, E]) }),
    );
    await must(hold(store, "ford"));
    const mustering = () =>
      military.muster({
        ...forcePublication("late-muster"),
        ledger_id: LEDGER_MAIN,
        registered_by: "force-group-late-claim",
        formation: { formation_id: "late", command_mechanism: "An elder.", purpose: "Watch." },
      });
    await refused(dir, mustering, "UNIT_HELD");
    await must(free(store, "let-go", [A]));
    await must(mustering());
  });

  it("FIXTURE: refuses the claim, muster, contract, binding and occupied intervals of a held person, live and on replay", async () => {
    // the custody is a real one, laid over states in which nobody had been taken
    const { store } = await company(tempDir(), [B]);
    await must(capture(store, "ford", "company", [B]));
    const custody = custodyOf(store, B)!;
    const taken = (state: CampaignState) => withFact(state, keyOf(B), custody);
    const other = await ordinaryCampaign(tempDir(), 3);
    const raised = await admittedBy(other.campaign.store, () =>
      must(muster(other.campaign.store, "company", [A, B])),
    );
    const pc = await ordinaryCampaign(tempDir(), 3);
    const made = await admittedBy(pc.campaign.store, async () => {
      await must(release(pc.campaign, B));
      await must(bind(pc.campaign, B));
    });
    const ofPc = made.filter(({ group }) =>
      group.writes.some((w) =>
        [PLAYER_CHARACTER_BINDING_KEY, pcExistenceContractKey(B)].includes(w.key),
      ),
    );
    expect([raised.length, ofPc.length]).toEqual([2, 2]);
    for (const { group, state } of [...raised, ...ofPc]) {
      expect(judged(group, withFact(state, "x", {}))).toEqual([null, null]);
      expect(judged(group, taken(state)), group.group_id).toMatchObject(both("UNIT_HELD"));
    }
    // the occupied interval's own live path is the gathering suite's; here, the rule both occupancies share
    const { group, state } = raised[1]!;
    const occupancy = (status: string) =>
      ({ ...group, writes: [{ ...group.writes[0]!, value: occupancyOf(B, status) }] }) as never;
    expect(occupancyOfClaimedPersonCheck(occupancy("OPEN"), taken(state))).toMatchObject({
      details: { reason: "UNIT_HELD" },
    });
    expect(occupancyOfClaimedPersonCheck(occupancy("RELEASED_DENIED"), taken(state))).toBeNull();
    // the workshop pickup occupancy is a dormant kind that every path refuses to everyone, so its rule can be asked only directly
    const pickup = structuredClone(group) as any;
    pickup.writes = [{ ...pickup.writes[0], key: S2_KEY, value: noncanonicalOpen() }];
    const pcTaken = withFact(state, personCustodyKey(LEDGER_MAIN, S2_PC), {
      ...custody,
      unit_id: S2_PC,
    });
    expect(pickupOfClaimedPersonCheck(pickup, pcTaken)).toMatchObject({
      details: { reason: "UNIT_HELD" },
    });
    expect(pickupOfClaimedPersonCheck(pickup, taken(state))).toBeNull();
    // a new demand is the one use that stays open (D8)
    const asked = await demandGroupOf(pc.campaign.store, 300, A);
    const heldA = withFact(asked.state, keyOf(A), { ...custody, unit_id: A });
    expect(judged(asked.group, heldA)).toEqual([null, null]);
  });
});

describe("case 4, C6 and D9: death while held", () => {
  const deadThen = async (store: CampaignStore, unit: string, formation: string) => {
    expect(readFormation(store, formation)!.deaths.map((d) => d.unit_id)).toContain(unit);
    // no second write: the custody record is exactly as it was, and every reader takes the death as its end
    expect(statesOf(store, unit).at(-1)).toBe("HELD");
    expect(await free(store, `free-${unit}`, [unit])).toMatchObject(refusal("UNIT_DEAD"));
    expect(await free(store, `ran-${unit}`, [unit], "ESCAPED")).toMatchObject(refusal("UNIT_DEAD"));
  };

  it("in an active formation is an ordinary loss: the same group and the same reads, then counted", async () => {
    const groups: CommitGroup[] = [];
    for (const taken of [false, true]) {
      const { campaign, store } = await company();
      if (taken) await must(capture(store, "ford", "company", [A, B]));
      const [loss] = await admittedBy(store, () => must(lose(store, "fever", "company", [A])));
      groups.push(loss!.group);
      if (!taken) continue;
      await deadThen(store, A, "company");
      expect(captivesOf(store)).toEqual([
        [
          [A, "DIED_WHILE_HELD"],
          [B, "HELD"],
        ],
      ]);
      expect(readFormation(store, "company")!.members.map((m) => [m.death, m.held])).toEqual([
        ["UNCOUNTED", false],
        [null, true],
        [null, false],
        [null, false],
      ]);
      expect(await ruleCapture(store, "again", "company", [A])).toMatchObject(refusal("UNIT_DEAD"));
      await must(count(store, "first", T_COUNT));
      await advance(store, "tx-count", T_COUNT);
      const { units } = store.getFact(LEDGER)!.value as { units: { unit_id: string }[] };
      expect(units.map((u) => u.unit_id)).toEqual([B, C, D, E, F]);
      expect(captivesOf(store)[0]![0]).toEqual([A, "DIED_WHILE_HELD"]);
      expect(await free(store, "late", [A])).toMatchObject(refusal("UNIT_DEAD"));
      // the living captive was counted where they lived, and is still held
      expect(readFormation(store, "company")!.members[1]).toMatchObject({
        presence: expect.any(String),
        held: true,
      });
      expect(campaign.verify()).toEqual([]);
    }
    expect(groups[1]).toEqual(groups[0]);
  });

  for (const [what, formation, standDown] of [
    ["a disbanded company", "company", async (s: CampaignStore) => disband(s)],
    ["a recombined detachment", "picket", async (s: CampaignStore) => recombine(s, "picket")],
  ] as const)
    it(`D9: ${what} can still lose the people taken from it, and nobody else, live and on replay`, async () => {
      const { dir, campaign, store } = await company();
      await must(detach(store, "picket", [C, D]));
      // two of the formation under test are taken from it; everyone else in it stays free
      const [held, second, spare] = formation === "company" ? [A, B, C] : [C, D, A];
      await must(capture(store, "ford", formation, [held]));
      if (formation === "company") await must(recombine(store, "picket"));
      await standDown(store);
      const fever = (name: string, ids: string[]) => () => lose(store, name, formation, ids);
      // a free person of that company, alone or beside a captive; somebody of another company
      await refused(dir, fever("x1", [second]), "FORMATION_RETIRED");
      await refused(dir, fever("x2", [held, second]), "FORMATION_RETIRED");
      await refused(dir, fever("x3", [spare]), "FORMATION_RETIRED");
      const [loss] = await admittedBy(store, () => must(fever("fever", [held])()));
      const { group, state } = loss!;
      // it pins what it read of the captivity, and nothing the rule needs can be left out
      expect(group.reads.map((r) => r.key)).toEqual(expect.arrayContaining([EVENTS, keyOf(held)]));
      expect(judged(group, withFact(state, "x", {}))).toEqual([null, null]);
      for (const key of [EVENTS, keyOf(held)]) {
        const forged = structuredClone(group) as any;
        unread(key)(forged, undefined);
        for (const answer of judged(forged, state))
          expect(answer).toMatchObject({ code: "REFERENCE_INVALID", details: { key } });
      }
      // the same group, had that person been freed, or last been taken from another formation
      const freedNow = structuredClone(custodyOf(store, held)!) as any;
      Object.assign(freedNow.episodes[0], {
        state: "ESCAPED",
        ending: { ...FREED, at: POP_TP, recorded_by: "x" },
      });
      expect(judged(group, withFact(state, keyOf(held), freedNow))).toMatchObject(
        both("FORMATION_RETIRED"),
      );
      const elsewhere = structuredClone(state.facts.get(EVENTS)!.value) as any;
      elsewhere.events[0].formation_id = "another";
      expect(judged(group, withFact(state, EVENTS, elsewhere))).toMatchObject(
        both("FORMATION_RETIRED"),
      );
      await deadThen(store, held, formation);
      await refused(dir, fever("x4", [held]), "UNIT_DEAD");
      await must(count(store, "first", T_COUNT));
      await advance(store, "tx-count", T_COUNT);
      expect(captivesOf(store, formation)).toEqual([[[held, "DIED_WHILE_HELD"]]]);
      expect(readFormation(store, formation)!.deaths).toMatchObject([
        { unit_id: held, counted: true },
      ]);
      expect(campaign.verify()).toEqual([]);
      const expected = store.listFacts();
      await campaign.close();
      const again = await must(CanonicalCampaign.open(dir, { buildId: "force" }));
      expect(again.store.listFacts()).toEqual(expected);
      await again.close();
    });

  it("D9: is refused for a captive whose current capture names another formation, by the shipped path", async () => {
    const { dir, store } = await company();
    await must(capture(store, "ford", "company", [A]));
    await must(free(store, "let-go", [A]));
    await disband(store);
    await must(muster(store, "second", [A, B]));
    await must(capture(store, "mill", "second", [A]));
    await refused(dir, () => lose(store, "x1", "company", [A]), "FORMATION_RETIRED");
    await disband(store, "second");
    await refused(dir, () => lose(store, "x2", "company", [A]), "FORMATION_RETIRED");
    await must(lose(store, "fever", "second", [A]));
    // the later capture ended with the death; the earlier one with the release
    expect(captivesOf(store)).toEqual([[[A, "RELEASED"]]]);
    expect(captivesOf(store, "second")).toEqual([[[A, "DIED_WHILE_HELD"]]]);
  });

  it("C4, C6: a held detachment member returns to the parent under the same claim, still held, and the death is then the parent's or the detachment's as D9 says", async () => {
    const { dir, store } = await company();
    await must(detach(store, "picket", [C, D]));
    await must(capture(store, "ford", "picket", [C]));
    await must(recombine(store, "picket"));
    expect(readFormation(store, "company")!.members.map((m) => m.held)).toEqual([
      false,
      false,
      true,
      false,
    ]);
    // the capture is listed under the detachment it was ruled in and, since FORCE-2c, under the parent it returned to
    expect(captivesOf(store)).toEqual([[[C, "HELD"]]]);
    expect(captivesOf(store, "picket")).toEqual([[[C, "HELD"]]]);
    // the parent stands, holds them on its roll, and loses them like any member
    await must(lose(store, "fever", "company", [C]));
    await refused(dir, () => lose(store, "x", "picket", [C]), "UNIT_DEAD");
    expect(captivesOf(store, "picket")).toEqual([[[C, "DIED_WHILE_HELD"]]]);
  });
});

describe("case 6, C8: retry and interruption", () => {
  it("returns every act's original receipt on an exact retry, also after a reopen, and refuses a changed one", async () => {
    const { dir, campaign, store } = await company();
    const acts = [
      (s: CampaignStore) => ruleCapture(s, "ford", "company", [B, A]),
      (s: CampaignStore) => hold(s, "ford"),
      (s: CampaignStore) => free(s, "let-go", [B, A]),
      (s: CampaignStore) => ruleCapture(s, "mill", "company", [A]),
      (s: CampaignStore) => hold(s, "mill"),
    ];
    const receipts: unknown[] = [];
    for (const act of acts) {
      const done: any = await must(act(store) as Promise<any>);
      expect(await must(act(store) as Promise<any>)).toEqual({ ...done, replayed: true });
      receipts.push(done.receipt);
    }
    await advance(store, "tx-later", at(140));
    await campaign.close();
    const before = journalOf(dir);
    const again = await must(CanonicalCampaign.open(dir, { buildId: "force" }));
    for (const [i, act] of acts.entries())
      expect(await must(act(again.store) as Promise<any>)).toEqual({
        receipt: receipts[i],
        replayed: true,
      });
    const conflict = { ok: false, error: { code: "INTENT_CONFLICT" } };
    expect(await ruleCapture(again.store, "ford", "company", [A])).toMatchObject(conflict);
    expect(await free(again.store, "let-go", [A])).toMatchObject(conflict);
    expect(await free(again.store, "let-go", [A, B], "ESCAPED")).toMatchObject(conflict);
    const elsewhere = new PersonCustodyAdapter(again.store).hold({
      ...forcePublication("ford-custody"),
      ledger_id: LEDGER_MAIN,
      event_id: "force-group-mill-event",
    });
    expect(await elsewhere).toMatchObject(conflict);
    expect(journalOf(dir)).toBe(before);
    await again.close();
  });

  it("holds everyone an event names or nobody, whatever file operation it is cut at, and the retry finishes it once", async () => {
    const seed = async () => {
      const { dir, campaign, store } = await company();
      await must(ruleCapture(store, "ford", "company", [A, B, C]));
      await campaign.close();
      return dir;
    };
    const open = (dir: string, fs = nodeFs) =>
      must(CanonicalCampaign.open(dir, { buildId: "force", fs }));
    const probe = instrumentFs(nodeFs);
    const whole = await open(await seed(), probe.fs);
    const from = probe.count();
    await must(hold(whole.store, "ford"));
    const to = probe.count();
    const expected = { head: whole.store.head(), facts: whole.store.listFacts() };
    await whole.close();
    const seen = new Set<number>();
    for (let failAt = from + 1; failAt <= to; failAt++)
      for (const when of ["before", "after"] as const) {
        const dir = await seed();
        const cut = await open(dir, instrumentFs(nodeFs, { failAt, when }).fs);
        const r = await hold(cut.store, "ford");
        if (!r.ok) expect(r.error.code).toMatch(/UNKNOWN_OUTCOME|STORE_POISONED/);
        await cut.close();
        const again = await open(dir);
        seen.add([A, B, C].filter((u) => custodyOf(again.store, u)).length);
        await must(hold(again.store, "ford"));
        expect(again.store.head(), `${failAt} ${when}`).toEqual(expected.head);
        expect(again.store.listFacts()).toEqual(expected.facts);
        await again.close();
      }
    expect(seen).toEqual(new Set([0, 3]));
  }, 240_000);

  it("a cut event of which one person can no longer be taken completes for none of them, and a new ruling covers the rest", async () => {
    const { dir, store } = await company();
    await must(ruleCapture(store, "ford", "company", [A, B]));
    await must(lose(store, "fever", "company", [B]));
    await refused(dir, () => hold(store, "ford"), "UNIT_DEAD");
    await must(capture(store, "again", "company", [A]));
    expect(eventsOf(store)).toHaveLength(2);
    expect(captivesOf(store)).toEqual([
      [
        [A, "CUSTODY_NOT_RECORDED"],
        [B, "CUSTODY_NOT_RECORDED"],
      ],
      [[A, "HELD"]],
    ]);
  });
});

describe("cases 8 and 10: no capture, no score, and nothing for a player", () => {
  it("a campaign with no capture is refused nothing and written nothing new", async () => {
    const { store } = await company();
    await must(detach(store, "picket", [C]));
    await must(recombine(store, "picket"));
    await must(lose(store, "ford", "company", [A]));
    await disband(store);
    await must(muster(store, "second", [B, C, D, E, F]));
    const facets: string[] = [FACET_MILITARY_CAPTURE, FACET_WORLD_PERSON_CUSTODY];
    expect(store.listFacts().some((f) => facets.includes(f.facet))).toBe(false);
    expect(readFormation(store, "company")!.captures).toEqual([]);
    expect(store.getFact(militaryForceEventsKey(LEDGER_MAIN))).toBeDefined();
  });

  it("neither record can hold a captor, a place, a motive, a legal status, a count or a figure", () => {
    const event = { event_id: "e", formation_id: "f", unit_ids: ["u"], ...TAKEN, at: POP_TP };
    const events = (over: object, second?: object) => ({
      ledger_id: "l",
      events: [{ ...event, ...over }, ...(second ? [{ ...event, ...second }] : [])],
      committer: { owner: OWNER_MILITARY, facet: FACET_MILITARY_CAPTURE },
    });
    const taken = (v: unknown) => CaptureEventRecordSchema.safeParse(v).success;
    expect(taken(events({}))).toBe(true);
    expect(taken(events({}, { event_id: "e2" })), "one person can be taken twice").toBe(true);
    expect(taken(events({}, { unit_ids: ["v"] })), "an event is recorded once").toBe(false);
    const episode = {
      state: "HELD",
      cause: { owner: OWNER_MILITARY, event_id: "e" },
      restraint: "r",
      held_since: POP_TP,
      recorded_by: "g",
      ending: null,
    };
    const ending = { ...FREED, at: POP_TP, recorded_by: "g2" };
    const over = { ...episode, state: "RELEASED", ending };
    const custody = (...episodes: object[]) =>
      PersonCustodySchema.safeParse({
        ledger_id: "l",
        unit_id: "u",
        episodes,
        committer: { owner: OWNER_WORLD_STATE, facet: FACET_WORLD_PERSON_CUSTODY },
      }).success;
    expect(custody(episode)).toBe(true);
    expect(custody(over, { ...episode, cause: { ...episode.cause, event_id: "e2" } })).toBe(true);
    expect(custody()).toBe(false);
    expect(custody(over, episode), "an event opens one episode").toBe(false);
    expect(
      custody(episode, { ...episode, cause: { ...episode.cause, event_id: "e2" } }),
      "held once at a time",
    ).toBe(false);
    expect(custody({ ...episode, ending }), "held and ended").toBe(false);
    expect(custody({ ...over, ending: null }), "ended without a ruling").toBe(false);
    for (const field of [
      "holder",
      "captor",
      "place",
      "motive",
      "legal_status",
      "ransom",
      "health",
    ]) {
      expect(taken(events({ [field]: "x" })), field).toBe(false);
      expect(custody({ ...episode, [field]: "x" }), field).toBe(false);
    }
  });

  it("no player-facing source names a capture or a custody record", () => {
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
        /military_capture|capture-events|person_custody|person-custody|PersonCustody|personCustody|militaryCapture|heldNow|readFormation/,
      );
  });
});
