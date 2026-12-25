// FORCE-2b — captures and releases while a player character gathers and while a count is registered (brief revision 2, §7 case 7). FIXTURE
// EVIDENCE: the character, its mechanism, source and ledgers come from the collection suite's own support; every owner and gateway that acts
// on them is the real one. Each scenario runs twice, with and without its captives, and must leave the rest of the campaign the same.
import { describe, expect, it } from "vitest";
import {
  militaryCaptureEventsKey,
  personCustodyKey,
  popPcOccupancyKey,
  populationLedgerKey,
  type TemporalObject,
} from "@immortalis/contracts";
import {
  PopulationAdapter,
  TemporalCoordinator,
  readFormation,
  type CampaignStore,
} from "@immortalis/engine";
import { advanceToRequest, popPublication, temporalPublication } from "@immortalis/testkit";
import { expectedFirstClose } from "../../packages/operator/src/initial-population.ts";
import { cohortDoc } from "../support/initial-population.ts";
import {
  admittedBy,
  both,
  capture,
  custodyOf,
  free,
  judged,
  withFact,
} from "../support/military-capture.ts";
import { advance, clock, count, lose, onFirstOpening } from "../support/military-loss.ts";
import { muster } from "../support/military.ts";
import { cease } from "../support/pc-cessation.ts";
import {
  ACT_A,
  LEDGER_COL,
  PC,
  T0,
  TAU,
  at,
  collectionCampaign,
  collectionProviders,
  confirmAndStart,
  declareClosedSetting,
  prepareToStart,
  reopenCollection,
  reserveAmount,
  sourceRemaining,
  type CollectionSeeded as Seeded,
} from "../support/pc-collection.ts";
import {
  advanceTo,
  addLedger,
  resident,
  resumeHeld,
  settle,
  stateOf,
} from "../support/pc-lapse.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

/** The collection fixture, its ledger counted once, and a company of two mustered from it. */
async function company(dir = tempDir()) {
  const s = await collectionCampaign({
    dir,
    ledgerUnits: ["unit-a", "unit-b", "unit-c"].map((id) => resident(id)),
  });
  const { store } = s.campaign;
  const cohort = cohortDoc();
  cohort.scope = { ledger_id: LEDGER_COL, place: "place-village" };
  cohort.unit_class = "synthetic-unit-class";
  cohort.invalidators = [{ fact_key: populationLedgerKey(LEDGER_COL) }];
  await must(
    new PopulationAdapter(store).instantiateCohort({ ...popPublication(951), ref: cohort }),
  );
  const first = expectedFirstClose({
    ledger: { ledger_id: LEDGER_COL, point: T0 },
    cohort,
    first_close: { at: at(T0.value + 2), statement: "The first reckoning." },
  } as never);
  await must(
    clock(store).registerObject({ ...temporalPublication(951), object: first as TemporalObject }),
  );
  expect((await advanceTo(s, T0.value + 2, "tx-first")).ok).toBe(true);
  await must(muster(store, "company", ["unit-a", "unit-b"], LEDGER_COL));
  return s;
}

/** One ruling of a scenario, made only in the run that has captives. */
type Rule = (act: (store: CampaignStore) => Promise<unknown>) => Promise<void>;
const take = (name: string, unit: string) => (store: CampaignStore) =>
  must(capture(store, name, "company", [unit], LEDGER_COL) as never);
const letGo = (name: string, unit: string, state?: "ESCAPED") => (store: CampaignStore) =>
  must(free(store, name, [unit], state, LEDGER_COL));

const OURS = [
  militaryCaptureEventsKey(LEDGER_COL),
  ...["unit-a", "unit-b"].map((u) => personCustodyKey(LEDGER_COL, u)),
];
/** Every other owner's fact, but for the journal position an advance's record notes: any entry before it, whoever's, moves that. */
const factsOf = (s: Seeded) =>
  s.campaign.store
    .listFacts()
    .filter((f) => !OURS.includes(f.key))
    .map(({ key, value, version }) => ({
      key,
      version,
      value: JSON.parse(
        JSON.stringify(value, (k, v: unknown) => (k === "revision" ? "a position" : v)),
      ) as unknown,
    }));

/** Runs the scenario without captives and then with them, each reopened; everything but the captives' own records must agree. */
async function twice(
  scenario: (s: Seeded, rule: Rule) => Promise<void>,
  episodes: Record<string, string[]>,
) {
  const ends: unknown[] = [];
  for (const withCaptives of [false, true]) {
    const dir = tempDir();
    const s = await company(dir);
    const { store } = s.campaign;
    await scenario(s, async (act) => {
      if (withCaptives) await act(store);
    });
    expect(s.campaign.verify()).toEqual([]);
    ends.push([factsOf(s), stateOf(s), sourceRemaining(s), reserveAmount(s)]);
    for (const [unit, states] of Object.entries(episodes))
      expect(custodyOf(store, unit, LEDGER_COL)?.episodes.map((e) => e.state) ?? []).toEqual(
        withCaptives ? states : [],
      );
    const held = store.listFacts();
    await s.campaign.close();
    const again = await reopenCollection(dir);
    expect(again.campaign.store.listFacts()).toEqual(held);
    expect(again.campaign.verify()).toEqual([]);
    await again.campaign.close();
  }
  expect(ends[1]).toEqual(ends[0]);
}

describe("case 7: a gathering", () => {
  it("completes as it would have, with captures and releases before its setting, while it runs and inside its finishing advance", async () => {
    await twice(
      async (s, rule) => {
        const { store } = s.campaign;
        await rule(take("before", "unit-a"));
        await declareClosedSetting(s, { n: 990 });
        await rule(letGo("freed-before", "unit-a"));
        await rule(take("declared", "unit-b"));
        const begin = stateOf(s)!.canonical_time.value;
        expect((await confirmAndStart(s, ACT_A, 3)).started.ok).toBe(true);
        await rule(take("running", "unit-a"));
        await rule(letGo("freed-running", "unit-b", "ESCAPED"));
        expect((await advanceTo(s, begin + TAU, "tx-mid")).ok).toBe(true);
        await rule(letGo("freed-later", "unit-a"));
        // after the finishing advance has opened and before anything of the gathering is settled
        const finishing = onFirstOpening(store, async () => rule(take("crossing", "unit-b")));
        const finish = at(begin + 3 * TAU);
        const run = await new TemporalCoordinator(finishing, collectionProviders()).advance(
          advanceToRequest("tx-finish", finish),
        );
        expect(run.ok).toBe(true);
        expect(stateOf(s)).toMatchObject({ canonical_time: finish, continuation: null });
        expect([sourceRemaining(s), reserveAmount(s)]).toEqual([2, 3]);
      },
      { "unit-a": ["RELEASED", "RELEASED"], "unit-b": ["ESCAPED", "HELD"] },
    );
  }, 240_000);

  it("is stopped early as it would have been", async () => {
    await twice(
      async (s, rule) => {
        await declareClosedSetting(s, { n: 990 });
        expect((await confirmAndStart(s, ACT_A, 2)).started.ok).toBe(true);
        await rule(take("running", "unit-a"));
        expect(await cease(s)).toMatchObject({ ok: true });
        await rule(letGo("freed", "unit-a"));
        expect([sourceRemaining(s), reserveAmount(s)]).toEqual([5, 0]);
      },
      { "unit-a": ["RELEASED"] },
    );
  }, 240_000);

  it("held by another ledger's change, it settles and resumes as it would have", async () => {
    await twice(
      async (s, rule) => {
        await declareClosedSetting(s, { n: 990 });
        const begin = stateOf(s)!.canonical_time.value;
        const target = at(begin + 4 * TAU);
        expect((await confirmAndStart(s, ACT_A, 3)).started.ok).toBe(true);
        await rule(take("running", "unit-a"));
        await addLedger(s, "ledger-late", [resident("unit-late", "locus-1")], 956);
        expect((await advanceTo(s, target.value, "tx-over")).ok).toBe(true);
        expect(stateOf(s)!.continuation).toMatchObject({ from_transaction: "tx-over" });
        await rule(take("held", "unit-b"));
        expect(await settle(s)).toMatchObject({ ok: true });
        await rule(letGo("freed", "unit-a"));
        await resumeHeld(s, "tx-over", target, "tx-free");
        expect(stateOf(s)).toMatchObject({ canonical_time: target, continuation: null });
      },
      { "unit-a": ["RELEASED"], "unit-b": ["HELD"] },
    );
  }, 240_000);
});

describe("case 5 and 7: a registered count", () => {
  it("runs as it would have, counts the captive where they lived, and takes out only the dead", async () => {
    await twice(
      async (s, rule) => {
        const { store } = s.campaign;
        await rule(take("before", "unit-b"));
        await must(lose(store, "ford", "company", ["unit-a"]));
        const due = at(T0.value + 9);
        await must(count(store, "count", due, LEDGER_COL));
        await rule(letGo("freed", "unit-b"));
        await rule(take("again", "unit-b"));
        const counting = onFirstOpening(store, async () => {
          await rule(letGo("ran", "unit-b", "ESCAPED"));
          await rule(take("crossing", "unit-b"));
        });
        await advance(counting, "tx-count", due);
        expect(stateOf(s)).toMatchObject({ canonical_time: due, continuation: null });
        const { units } = store.getFact(populationLedgerKey(LEDGER_COL))!.value as {
          units: { unit_id: string }[];
        };
        expect(units.map((u) => u.unit_id)).toEqual(["unit-b", "unit-c"]);
        expect(readFormation(store, "company")!.members[1]).toMatchObject({
          unit_id: "unit-b",
          presence: "place-village",
          death: null,
        });
      },
      { "unit-b": ["RELEASED", "ESCAPED", "HELD"] },
    );
  }, 240_000);
});

describe("C5: an occupied interval", () => {
  it("FIXTURE: is refused to a person a custody record holds, live and on replay, and allowed again once they are free", async () => {
    const s = await collectionCampaign();
    const { store } = s.campaign;
    const seen = await admittedBy(store, async () => {
      expect((await prepareToStart(s, ACT_A, 3)).occ.ok).toBe(true);
    });
    const { group, state } = seen.find((x) => x.group.writes[0]?.key === popPcOccupancyKey(PC))!;
    // one real custody record, held and then released, laid over the character's own key
    const other = await company();
    await take("ford", "unit-a")(other.campaign.store);
    const held = { ...custodyOf(other.campaign.store, "unit-a", LEDGER_COL)!, unit_id: PC };
    await letGo("freed", "unit-a")(other.campaign.store);
    const freed = { ...custodyOf(other.campaign.store, "unit-a", LEDGER_COL)!, unit_id: PC };
    const key = personCustodyKey(LEDGER_COL, PC);
    expect(judged(group, withFact(state, key, held))).toMatchObject(both("UNIT_HELD"));
    expect(judged(group, withFact(state, key, freed))).toEqual([null, null]);
  }, 120_000);
});
