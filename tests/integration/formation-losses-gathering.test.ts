// FORCE-2a — a count of the dead and a player character's gathering (brief revision 5, T3 and §7 case 3). FIXTURE EVIDENCE: the character,
// its mechanism, source and ledgers come from the collection suite's own support; every owner and gateway that acts on them is the real one.
import { describe, expect, it } from "vitest";
import {
  militaryLossRegisterKey,
  popPcOccupancyKey,
  populationLedgerKey,
  productionExtractionKey,
  registerAfterLoss,
  temporalObjectKey,
  type CommitGroup,
  type TemporalObject,
} from "@immortalis/contracts";
import {
  PopulationAdapter,
  TemporalCoordinator,
  canonicalAdmission,
  type CampaignState,
} from "@immortalis/engine";
import { expectedFirstClose } from "../../packages/operator/src/initial-population.ts";
import {
  FIXTURE_LOCUS_ID,
  advanceToRequest,
  popPublication,
  temporalPublication,
} from "@immortalis/testkit";
import { startConfirmedPcCollection } from "@immortalis/protocol";
import { cohortDoc } from "../support/initial-population.ts";
import { muster } from "../support/military.ts";
import { cease, indexHasObject, objectIdOf } from "../support/pc-cessation.ts";
import { must } from "../support/temporal.ts";
import {
  ACT_A,
  ACT_B,
  ACT_C,
  LEDGER_COL,
  START_REQ,
  declareClosedSetting,
  prepareToStart,
  type CollectionSeeded as Seeded,
  COLLECTION_REFUSAL,
  PC,
  T0,
  TAU,
  at,
  collectionCampaign,
  collectionProviders,
  confirmAndStart,
  extractionId,
  reserveAmount,
  sourceRemaining,
} from "../support/pc-collection.ts";
import {
  addLedger,
  advanceTo,
  resident,
  resumeHeld,
  settle,
  stateOf,
} from "../support/pc-lapse.ts";
import {
  DEATH_RULING,
  clock,
  count,
  cutAfter,
  lose,
  onFirstOpening,
  refusal,
} from "../support/military-loss.ts";

const FINISH = T0.value + 3 * TAU;
const TARGET = T0.value + 4 * TAU;
const COMMITTED = { ok: true, value: { status: "COLLECTION_COMMITTED" } };

/** The collection fixture, its ledger counted once, a company mustered from it and one member ruled dead, and the setting declared again. */
async function afterLoss() {
  const s = await collectionCampaign({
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
  await must(lose(store, "ford", "company", ["unit-a"]));
  await declareClosedSetting(s, { n: 990 });
  return s;
}
const unitsOf = (s: Seeded) =>
  (
    s.campaign.store.getFact(populationLedgerKey(LEDGER_COL))!.value as {
      units: { unit_id: string }[];
    }
  ).units.map((u) => u.unit_id);

const IN_PROGRESS = "wait until it has ended";
const CUT_START = "present the confirmed start again (collect-continue)";
/** Each of these times is refused for the gathering, with the way out, and nothing is written. */
async function noCount(s: Seeded, times: readonly number[], says = IN_PROGRESS) {
  const before = s.campaign.store.head();
  for (const t of times) {
    const answer = await count(s.campaign.store, `c-${t}`, at(t), LEDGER_COL);
    expect(answer, String(t)).toMatchObject(refusal("GATHERING_IN_PROGRESS"));
    expect(!answer.ok && answer.error.message).toContain(says);
  }
  expect(s.campaign.store.head()).toEqual(before);
}
/** The gathering is over: a count of the same dead is accepted now, and an ordinary advance runs it. */
async function countsAfter(s: Seeded, due: number) {
  await must(count(s.campaign.store, "count", at(due), LEDGER_COL));
  await runsCount(s, due);
}
async function runsCount(s: Seeded, due: number) {
  expect((await advanceTo(s, due, "tx-count")).ok).toBe(true);
  expect(stateOf(s)).toMatchObject({ canonical_time: at(due), continuation: null });
  expect(unitsOf(s)).toEqual(["unit-b", "unit-c"]);
  expect(s.campaign.verify()).toEqual([]);
}

/** The groups an act presents to the store, none of which lands. */
async function presented(store: Seeded["campaign"]["store"], act: () => Promise<unknown>) {
  const groups: CommitGroup[] = [];
  const { commit } = store;
  store.commit = async (group) => {
    groups.push(group as CommitGroup);
    return { ok: false, error: { code: "CLAIM_INCOMPATIBLE", message: "SYNTHETIC: held back" } };
  };
  await act();
  store.commit = commit;
  return groups;
}
/** Judged live and again on strict replay: both answers, null when admitted. */
const judged = (group: CommitGroup, state: CampaignState) => [
  canonicalAdmission.check(group, state) ?? null,
  canonicalAdmission.verifyHistorical!(group, state) ?? null,
];

describe("case 3: a count and a gathering in progress", () => {
  it("is refused while they gather, whatever time is stated, and accepted once they have finished; a count set first lets a gathering that ends before it start, and one advance past both writes nothing", async () => {
    const s = await afterLoss();
    const { store } = s.campaign;
    const started = async (act: string, units: number) =>
      (await confirmAndStart(s, act, units)).started.ok;
    expect(await started(ACT_A, 2)).toBe(true);
    const finish = T0.value + 2 + 2 * TAU;
    const due = finish + 10;
    await noCount(s, [finish - 1, finish, finish + 1, due]);
    expect((await advanceTo(s, finish, "tx-finish")).ok).toBe(true);
    expect([sourceRemaining(s), reserveAmount(s)]).toEqual([3, 2]);
    expect(stateOf(s)).toMatchObject({ canonical_time: at(finish), continuation: null });
    await must(count(store, "count", at(due), LEDGER_COL));

    // with the count registered, a gathering that would finish at or after it does not start, and one that finishes before it does
    expect(await started(ACT_B, 2)).toBe(false);
    expect(s.collect.occupancyState(PC)).toMatchObject({ act_id: ACT_B, why: "DENIED" });
    expect(await started(ACT_C, 1)).toBe(true);
    // while they gather, the player's own advance crosses no other due boundary (an earlier rule): first the finish, then the count
    const before = store.head();
    expect((await advanceTo(s, due + 2, "tx-both")).ok).toBe(false);
    expect(store.head()).toEqual(before);
    expect((await advanceTo(s, finish + TAU, "tx-second")).ok).toBe(true);
    expect((await advanceTo(s, due + 2, "tx-count")).ok).toBe(true);
    expect(stateOf(s)).toMatchObject({ canonical_time: at(due + 2), continuation: null });
    expect(sourceRemaining(s)).toBe(2);
    expect(unitsOf(s)).toEqual(["unit-b", "unit-c"]);

    // the count moved the ledger the closed setting was declared over: the next gathering waits for a new declaration
    expect(await started("act-d", 1)).toBe(false);
    await declareClosedSetting(s, { n: 995 });
    expect(await started("act-e", 1)).toBe(true);
    expect((await advanceTo(s, due + 2 + TAU, "tx-last")).ok).toBe(true);
    expect([sourceRemaining(s), stateOf(s).continuation]).toEqual([1, null]);
    expect(s.campaign.verify()).toEqual([]);
  }, 240_000);
});

// Both states keep the advance's first target, so a count landing between the finish and that target would leave no way forward. Each time
// below stands there: at or before the finish a rule about the finish alone would refuse it too.
describe("case 3: a count strands no gathering whose advance was left unfinished", () => {
  it.each([1, 2, 3, 4])(
    "cut off after its store write %i, it refuses the count, and the same advance then completes",
    async (writes) => {
      const s = await afterLoss();
      expect((await confirmAndStart(s, ACT_A, 2)).started.ok).toBe(true);
      const finish = T0.value + 2 + 2 * TAU;
      const target = finish + 6;
      await cutAfter(s.campaign.store, writes, () => advanceTo(s, target, "tx-cut"));
      expect(stateOf(s).canonical_time).toEqual(at(T0.value + 2));
      await noCount(s, [finish + 1, target - 1]);
      expect((await advanceTo(s, target, "tx-cut")).ok).toBe(true);
      expect(stateOf(s)).toMatchObject({ canonical_time: at(target), continuation: null });
      expect([sourceRemaining(s), reserveAmount(s)]).toEqual([3, 2]);
      await countsAfter(s, target + 1);
    },
    120_000,
  );

  it("held where only a resume opens the settlement, it refuses the count at every step until it is settled", async () => {
    const s = await afterLoss();
    expect((await confirmAndStart(s, ACT_A, 2)).started.ok).toBe(true);
    const finish = T0.value + 2 + 2 * TAU;
    const target = finish + 6;
    const between = [finish + 1, target - 1];
    const store = onFirstOpening(s.campaign.store, () =>
      addLedger(s, "ledger-inside", [resident("unit-inside", FIXTURE_LOCUS_ID)], 956),
    );
    const crossing = new TemporalCoordinator(store, collectionProviders());
    expect(await crossing.advance(advanceToRequest("tx-crossing", at(target)))).toMatchObject({
      ok: true,
    });
    const heldBy = (tx: string) =>
      expect(stateOf(s)).toMatchObject({
        canonical_time: at(finish),
        continuation: { from_transaction: tx, toward: at(target) },
      });
    heldBy("tx-crossing");
    expect(JSON.stringify(await settle(s))).toBe(COLLECTION_REFUSAL);
    await noCount(s, between);
    // the case 3 order: resume and be held again, settle, resume
    await resumeHeld(s, "tx-crossing", at(target), "tx-again");
    heldBy("tx-again");
    await noCount(s, between);
    expect(await settle(s)).toEqual(COMMITTED);
    await resumeHeld(s, "tx-again", at(target), "tx-free");
    expect(stateOf(s)).toMatchObject({ canonical_time: at(target), continuation: null });
    expect([sourceRemaining(s), reserveAmount(s)]).toEqual([5, 0]);
    await countsAfter(s, target + 1);
  }, 120_000);
});

describe("case 3: a count and a gathering whose start or stop was cut short", () => {
  it("cut off before its start's last store write, it refuses the count, live and on replay, until the same start is presented again", async () => {
    const s = await afterLoss();
    const { store } = s.campaign;
    const finish = T0.value + 2 + 2 * TAU;
    const { ctx } = await prepareToStart(s, ACT_A, 2);
    // one count due before that finish, as it would be registered: lawful until the work is recorded
    const [due] = await presented(store, () => count(store, "before", at(finish - 1), LEDGER_COL));
    expect(judged(due!, store.canonicalState!())).toEqual([null, null]);

    // the character is occupied already, so the start makes its last two writes: the work, then the one that schedules its finish
    await cutAfter(store, 1, () => startConfirmedPcCollection(ctx, START_REQ));
    expect(store.getFact(productionExtractionKey(extractionId(ACT_A)))).toBeDefined();
    expect(store.getFact(temporalObjectKey(objectIdOf(ACT_A)))).toBeUndefined();
    expect(indexHasObject(s)).toBe(false);
    await noCount(s, [finish - 1, finish, finish + 1], CUT_START);
    const refused = { details: { reason: "GATHERING_IN_PROGRESS" } };
    expect(judged(due!, store.canonicalState!())).toMatchObject([refused, refused]);

    const { revision } = store.head();
    expect((await startConfirmedPcCollection(ctx, START_REQ)).ok).toBe(true);
    expect(store.head().revision).toBe(revision + 1);
    await noCount(s, [finish - 1, finish + 1]);
    expect((await advanceTo(s, finish, "tx-finish")).ok).toBe(true);
    expect([sourceRemaining(s), reserveAmount(s)]).toEqual([3, 2]);
    await countsAfter(s, finish + 1);
  }, 120_000);

  // the character still reads as occupied here: only a finish that was never scheduled may hold a count back
  it("a stop cut off after its third store write no longer holds a count back", async () => {
    const s = await afterLoss();
    const { store } = s.campaign;
    expect((await confirmAndStart(s, ACT_A, 2)).started.ok).toBe(true);
    await cutAfter(store, 3, () => cease(s));
    expect(indexHasObject(s)).toBe(false);
    expect(s.collect.occupancyState(PC)).toMatchObject({ state: "OPEN", act_id: ACT_A });
    const due = T0.value + 5;
    await must(count(store, "count", at(due), LEDGER_COL));
    expect(await cease(s)).toEqual(COMMITTED);
    await runsCount(s, due);
    expect([sourceRemaining(s), reserveAmount(s)]).toEqual([5, 0]);
  }, 120_000);
});

describe("T4: an occupied interval", () => {
  it("FIXTURE: is refused to a person a loss register names, live and on replay", async () => {
    const s = await collectionCampaign();
    const { store } = s.campaign;
    const seen: { group: CommitGroup; state: CampaignState }[] = [];
    const real = store.commit.bind(store);
    store.commit = async (g) => {
      const group = g as CommitGroup;
      if (group.writes[0]?.key === popPcOccupancyKey(PC))
        seen.push({ group, state: store.canonicalState!() });
      return real(g);
    };
    expect((await prepareToStart(s, ACT_A, 3)).occ.ok).toBe(true);
    const { group, state } = seen[0]!;
    const register = registerAfterLoss(LEDGER_COL, [], {
      event_id: "laid",
      formation_id: "company",
      unit_ids: [PC],
      statement: "s",
      ruling: DEATH_RULING,
      at: T0,
    });
    const key = militaryLossRegisterKey(LEDGER_COL);
    const like = [...state.facts.values()][0]!;
    const laid = {
      ...state,
      facts: new Map([...state.facts, [key, { ...like, key, value: register, version: 1 }]]),
    } as CampaignState;
    canonicalAdmission.initializeView!(laid, () => true);
    expect(canonicalAdmission.check(group, state)).toBeNull();
    const dead = { details: { reason: "UNIT_DEAD" } };
    expect(canonicalAdmission.check(group, laid)).toMatchObject(dead);
    expect(canonicalAdmission.verifyHistorical!(group, laid)).toMatchObject(dead);
  }, 120_000);
});

describe("case 3: a gathering held by a ledger that changed inside its own crossing", () => {
  it("is held again by a resume, then settles, and the last resume leaves the campaign free", async () => {
    const s = await collectionCampaign();
    await confirmAndStart(s, ACT_A, 3);
    await advanceTo(s, T0.value + 4, "tx-pre");
    // the ledger change lands after the crossing opened and before its stage: a settlement cannot take it for a cause yet
    const store = onFirstOpening(s.campaign.store, () =>
      addLedger(s, "ledger-inside", [resident("unit-inside", FIXTURE_LOCUS_ID)], 956),
    );
    const crossing = new TemporalCoordinator(store, collectionProviders());
    expect(await crossing.advance(advanceToRequest("tx-crossing", at(TARGET)))).toMatchObject({
      ok: true,
    });
    expect(stateOf(s)).toMatchObject({
      canonical_time: at(FINISH),
      continuation: { from_transaction: "tx-crossing", toward: at(TARGET) },
    });
    expect(JSON.stringify(await settle(s))).toBe(COLLECTION_REFUSAL);

    await resumeHeld(s, "tx-crossing", at(TARGET), "tx-again");
    expect(stateOf(s)).toMatchObject({
      canonical_time: at(FINISH),
      continuation: { from_transaction: "tx-again", toward: at(TARGET) },
    });

    // settling releases the character and leaves the held continuation for the player's own next choice
    expect(await settle(s)).toEqual(COMMITTED);
    expect(s.collect.occupancyState(PC)).toMatchObject({ state: "RELEASED", why: "LAPSED" });
    await resumeHeld(s, "tx-again", at(TARGET), "tx-free");
    expect(stateOf(s)).toMatchObject({ canonical_time: at(TARGET), continuation: null });
    expect([sourceRemaining(s), reserveAmount(s)]).toEqual([5, 0]);
    expect(s.campaign.verify()).toEqual([]);
    expect((await advanceTo(s, TARGET + 5, "tx-onward")).ok).toBe(true);
    expect(stateOf(s)).toMatchObject({ canonical_time: at(TARGET + 5), continuation: null });
  }, 240_000);
});
