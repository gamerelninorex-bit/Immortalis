/* eslint-disable @typescript-eslint/no-explicit-any -- tests forge raw groups and facts */
// FORCE-1a — a company raised from a recorded population: claimed by Population, formed by Military, held across a reopen, split,
// recombined, inspected and disbanded. Brief revision 2, §5 item 3 and §6. The population parties beside the two real owners are the
// labelled fixtures of the Population proof; nothing here is canon. Real-provider and retained-storage evidence stay UNRUN.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CANON_WRITE_AUTHORITY,
  FORMATION_NOT_MODELLED,
  MilitaryFormationSchema,
  FACET_MILITARY_FORMATION,
  FACET_POPULATION_COMMITMENT,
  OWNER_MILITARY,
  OWNER_POPULATION,
  PLAYER_CHARACTER_BINDING_KEY,
  TEMPORAL_STATE_KEY,
  fail,
  militaryFormationKey,
  pcExistenceContractKey,
  populationCloseKey,
  populationCommitmentKey,
  populationLedgerKey,
  popPcOccupancyKey,
  populationWorkshopPickupOccupancyKey,
  type CommitGroup,
  type OwnerFact,
  type SourceRef,
} from "@immortalis/contracts";
import * as engine from "@immortalis/engine";
import {
  CANONICAL_OWNER_REGISTRY,
  CanonicalCampaign,
  canonicalAdmission,
  createFileCampaign,
  nodeFs,
  readFormation,
  readPopulationCommitments,
  type CampaignState,
  type CampaignStore,
} from "@immortalis/engine";
import {
  ACTOR_SMITH,
  FIXTURE_CAMPAIGN,
  FIXTURE_LOCUS_ID,
  FIXTURE_PC_ID,
  FIXTURE_WORLD_ID,
  LEDGER_MAIN,
  LEDGER_OTHER,
  PLACE_L,
  POPULATION_FIXTURE_EXTENSION,
  POP_TC,
  POP_TP,
  SYNTH_CAUSE_OWNER,
  SYNTH_RULE,
  advanceToRequest,
  at,
  entryEnvelope,
  exitEnvelope,
  fixtureContract,
  fixtureInsertionFact,
  instrumentFs,
  registerKey,
  unit,
} from "@immortalis/testkit";
import {
  handoverActor,
  readyForHandover,
  seededExistingActorCampaign,
} from "../support/existing-actor.ts";
import {
  commitCriterion,
  commitRegister,
  reopenPopulation,
  seededPopulationCampaign,
  type PopSeeded,
} from "../support/population.ts";
import { knownConsequenceSources } from "../../packages/engine/src/population/commitment.ts";
import { censusPopulationCarriers } from "../../packages/engine/src/population/p5-q13-accounting.ts";
import { ACT_A, PC, collectionCampaign, prepareToStart } from "../support/pc-collection.ts";
import { must, spyStore } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";
import {
  RULING,
  claimOf,
  forcePublication,
  muster,
  ordinaryCampaign,
  owners,
  shippedCloseCampaign,
  statementOf,
} from "../support/military.ts";
import { LEDGER_ID, T_CLOSE } from "../support/initial-population.ts";

const REGISTER = populationCommitmentKey(LEDGER_MAIN);

/** A raw group exactly as an owner publishes it, built by hand so that it exists whether or not the build registers the kind. */
function rawGroup(
  store: CampaignStore,
  name: string,
  owner: string,
  facet: string,
  rule: SourceRef,
  readKeys: string[],
  key: string,
  value: unknown,
): CommitGroup {
  const facts = readKeys.map((k) => store.getFact(k)!);
  return {
    campaign_id: FIXTURE_CAMPAIGN,
    group_id: `raw-${name}`,
    intent_id: `raw-intent-${name}`,
    owner,
    facet,
    cause: `raw-cause-${name}`,
    rule,
    authority: { ...CANON_WRITE_AUTHORITY },
    reads: facts.map((f) => ({ key: f.key, version: f.version })),
    depends_on: [...new Set(facts.map((f) => f.provenance.group_id))],
    writes: [
      {
        key,
        owner,
        facet,
        value: value as never,
        unit: null,
        basis: "raw-basis",
        secrecy: "raw-secrecy",
        expected_version: 0,
      },
    ],
  };
}

const ruleOf = (id: string): SourceRef =>
  engine.ALL_FACT_KINDS.find((k) => k.id === id)?.rule ?? SYNTH_RULE;

describe("§5 item 3: the first red test", () => {
  it("a well-formed muster through real canonical admission is refused before registration and admitted after", async () => {
    const { campaign, coordinator } = await seededPopulationCampaign(tempDir());
    await must(coordinator.advance(advanceToRequest("tx-pop-1", POP_TP)));
    const { store } = campaign;
    const registerFact = () => store.getFact(REGISTER)?.version ?? 1;
    const formation = () =>
      rawGroup(
        store,
        `formation-${store.head().revision}`,
        OWNER_MILITARY,
        FACET_MILITARY_FORMATION,
        ruleOf("military_formation"),
        store.getFact(REGISTER) ? [REGISTER] : [],
        militaryFormationKey("company"),
        {
          formation_id: "company",
          status: "ACTIVE",
          commitment: {
            ledger_id: LEDGER_MAIN,
            formation_id: "company",
            register_version: registerFact(),
          },
          parent: null,
          children: [],
          members: ["u-1", "u-2"],
          command_mechanism: "An elder is followed by consent.",
          purpose: "Watch the ford.",
          committer: { owner: OWNER_MILITARY, facet: FACET_MILITARY_FORMATION },
        },
      );
    // before Population registers the people, membership is refused and nothing is written
    const early = await store.commit(formation());
    expect(early).toMatchObject({ ok: false, error: { code: "PREREQUISITE_MISSING" } });
    expect(store.getFact(militaryFormationKey("company"))).toBeUndefined();

    const sources = [{ owner: SYNTH_CAUSE_OWNER, fact_key: registerKey(LEDGER_MAIN) }];
    const reads = [
      populationLedgerKey(LEDGER_MAIN),
      populationCloseKey(LEDGER_MAIN),
      TEMPORAL_STATE_KEY,
      registerKey(LEDGER_MAIN),
    ];
    const claim = rawGroup(
      store,
      "claim",
      OWNER_POPULATION,
      FACET_POPULATION_COMMITMENT,
      ruleOf("population_commitment"),
      reads,
      REGISTER,
      {
        ledger_id: LEDGER_MAIN,
        commitments: [
          {
            layer: "COMMITMENT",
            formation_id: "company",
            unit_ids: ["u-1", "u-2"],
            ruling: RULING,
            registered_by: "raw-claim",
            basis: {
              ledger_version: 2,
              close_version: 1,
              registered_at: POP_TP,
              consequence_sources: sources,
            },
          },
        ],
        committer: { owner: OWNER_POPULATION, facet: FACET_POPULATION_COMMITMENT },
      },
    );
    expect(await store.commit(claim)).toMatchObject({ ok: true, value: { replayed: false } });
    expect(await store.commit(formation())).toMatchObject({ ok: true });
    expect(campaign.verify()).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------

/** A campaign whose ledger stands at its first ordinary close, really run: it holds u-1, u-2, u-3 and u-5 (and the PC when asked). */
async function closed(dir = tempDir(), withPlayer = false): Promise<PopSeeded> {
  const s = await seededPopulationCampaign(dir);
  if (withPlayer)
    await commitRegister(s.campaign.store, 60, [
      entryEnvelope("env-pc", unit(FIXTURE_PC_ID, PLACE_L, PLACE_L), at(112)),
    ]);
  await must(s.coordinator.advance(advanceToRequest("tx-pop-1", POP_TP)));
  return s;
}

const journalOf = (dir: string): string => readFileSync(join(dir, "journal.jsonl"), "utf8");
const claimsOf = (store: CampaignStore) =>
  (readPopulationCommitments(store, LEDGER_MAIN)?.value.commitments ?? []).map((c) => [
    c.formation_id,
    ...c.unit_ids,
  ]);
const formationOf = (store: CampaignStore, id: string) =>
  MilitaryFormationSchema.parse(store.getFact(militaryFormationKey(id))!.value);
const recorded = (store: CampaignStore) =>
  store.listFacts().filter((f) => f.key === REGISTER || f.key.startsWith("military/"));

/** One committed state with one more fact laid over it: FIXTURE evidence for states no shipped path can reach. */
const withFact = (state: CampaignState, key: string, value: unknown) => {
  const like = [...state.facts.values()][0]!;
  const fact = { ...like, key, value, version: 1 } as OwnerFact;
  const laid = { ...state, facts: new Map([...state.facts, [key, fact]]) };
  canonicalAdmission.initializeView!(laid, () => true); // binds the transient fence views to this state object
  return laid;
};

/** The act is refused with this reason, and not one byte of the journal moves. */
async function refused(dir: string, act: () => Promise<unknown>, reason: string) {
  const before = journalOf(dir);
  const r = await act();
  expect(r).toMatchObject({ ok: false, error: { details: { reason } } });
  expect(journalOf(dir)).toBe(before);
}

describe("T1: a company is raised, held, split, recombined, inspected and disbanded", () => {
  it("holds the same facts across a reopen", async () => {
    const dir = tempDir();
    const { campaign } = await closed(dir);
    await must(muster(campaign.store, "company", ["u-2", "u-1"]));
    expect(claimsOf(campaign.store)).toEqual([["company", "u-1", "u-2"]]);
    expect(formationOf(campaign.store, "company")).toMatchObject({
      status: "ACTIVE",
      parent: null,
      members: ["u-1", "u-2"],
      commitment: { ledger_id: LEDGER_MAIN, formation_id: "company", register_version: 1 },
    });
    const before = recorded(campaign.store);
    expect(before).toHaveLength(2);
    await campaign.close();
    const again = await reopenPopulation(dir);
    expect(recorded(again.campaign.store)).toEqual(before);
    expect(again.campaign.verify()).toEqual([]);
  });

  it("conserves every unit through detaching, recombining, disbanding and mustering again", async () => {
    const { campaign } = await closed();
    const { store } = campaign;
    const { military, population } = owners(store);
    await must(muster(store, "company", ["u-1", "u-2", "u-3"]));
    const register = store.getFact(REGISTER);
    await must(
      military.detach({
        ...forcePublication("d1"),
        from: "company",
        formation: statementOf("picket"),
        unit_ids: ["u-3", "u-2"],
      }),
    );
    await must(
      military.detach({
        ...forcePublication("d2"),
        from: "picket",
        formation: statementOf("scouts"),
        unit_ids: ["u-3"],
      }),
    );
    const members = () => ["company", "picket", "scouts"].map((f) => formationOf(store, f).members);
    expect(members()).toEqual([["u-1"], ["u-2"], ["u-3"]]);
    expect(formationOf(store, "company").children).toEqual(["picket"]);
    const recombine = (id: string) =>
      military.recombine({ ...forcePublication(`r-${id}`), formation_id: id });
    const remain = { ok: false, error: { details: { reason: "DETACHMENTS_REMAIN" } } };
    expect(await recombine("picket")).toMatchObject(remain);
    expect(
      await military.disband({ ...forcePublication("early"), formation_id: "company" }),
    ).toMatchObject(remain);
    await must(recombine("scouts"));
    await must(recombine("picket"));
    expect(members()).toEqual([["u-1", "u-2", "u-3"], [], []]);
    // T6: not one Population write for all of that
    expect(store.getFact(REGISTER)).toEqual(register);

    // T5, standing down: Military first, and the units stay claimed until Population releases them
    const release = {
      ...forcePublication("free"),
      ledger_id: LEDGER_MAIN,
      formation_id: "company",
    };
    expect(await population.release(release)).toMatchObject({
      ok: false,
      error: { details: { reason: "FORMATION_ACTIVE" } },
    });
    await must(military.disband({ ...forcePublication("down"), formation_id: "company" }));
    expect(await muster(store, "second", ["u-1"])).toMatchObject({ ok: false });
    expect(readFormation(store, "company")).toMatchObject({ claimed: true, members_recorded: 0 });
    await must(population.release(release));
    expect(claimsOf(store)).toEqual([]);
    await must(muster(store, "third", ["u-1", "u-2", "u-3"]));
    // a formation identifier is used once
    expect(await muster(store, "company", ["u-5"])).toMatchObject({
      ok: false,
      error: { code: "INTENT_CONFLICT" },
    });
    expect(
      await population.register({
        ...forcePublication("reuse"),
        claim: claimOf("company", ["u-5"]),
      }),
    ).toMatchObject({ ok: false, error: { details: { reason: "FORMATION_ID_USED" } } });
    expect(campaign.verify()).toEqual([]);
  });

  it("refuses a detachment that takes what its parent does not hold, or doubles, drops or keeps a unit", async () => {
    const dir = tempDir();
    const { campaign } = await closed(dir);
    const { store } = campaign;
    const { military } = owners(store);
    await must(muster(store, "company", ["u-1", "u-2"]));
    await refused(
      dir,
      () =>
        military.detach({
          ...forcePublication("take"),
          from: "company",
          formation: statementOf("picket"),
          unit_ids: ["u-3"],
        }),
      "UNITS_NOT_CONSERVED",
    );
    // the same lawful group, with one value forged by hand each time
    const spy = spyStore(store);
    const lawful = {
      ...forcePublication("lawful"),
      from: "company",
      formation: statementOf("picket"),
      unit_ids: ["u-2"],
    };
    await new engine.MilitaryFormationAdapter({
      ...spy.store,
      commit: async (g) => {
        spy.commits.push(g as CommitGroup);
        return { ok: false, error: { code: "STORE_CLOSED", message: "captured" } };
      },
    }).detach(lawful);
    const forge = (index: number, over: object) => {
      const g = structuredClone(spy.commits[0]!) as any;
      Object.assign(g.writes[index].value, over);
      return g;
    };
    for (const g of [
      forge(0, { members: ["u-1", "u-2"] }), // the parent keeps what the child took
      forge(0, { members: [], children: ["picket"] }), // a unit is lost
      forge(1, { members: ["u-1", "u-2"] }), // the child takes more than the parent gave
      forge(0, { purpose: "Something else." }),
    ])
      await refused(dir, () => store.commit(g), "UNITS_NOT_CONSERVED");
    await must(military.detach(lawful));
  });
});

describe("T2: people are claimed only at an ordinary close, and never over a reconciliation that is due", () => {
  it("refuses before the ledger's first close", async () => {
    const dir = tempDir();
    const { campaign } = await closed(dir);
    await refused(
      dir,
      () => muster(campaign.store, "company", ["o-1"], LEDGER_OTHER),
      "NO_POPULATION_CLOSE",
    );
  });

  it("FIXTURE: a committed, due and unreconciled consequence refuses exactly the units it touches", async () => {
    const dir = tempDir();
    const { campaign } = await closed(dir);
    await commitRegister(campaign.store, 61, [exitEnvelope("env-late", "u-2", at(118))]);
    await refused(dir, () => muster(campaign.store, "both", ["u-1", "u-2"]), "RECONCILIATION_DUE");
    await must(muster(campaign.store, "clear", ["u-1", "u-3"]));
    // a register the latest close read cannot be left out of the question
    const spy = spyStore(campaign.store);
    await owners(spy.store).population.register({
      ...forcePublication("hide"),
      claim: claimOf("hidden", ["u-2"]),
    });
    const g = structuredClone(spy.commits[0]!) as any;
    g.group_id = g.intent_id = "force-hide-2";
    const claim = g.writes[0].value.commitments.find((c: any) => c.formation_id === "hidden");
    claim.registered_by = g.group_id;
    claim.basis.consequence_sources = [];
    expect(await campaign.store.commit(g)).toMatchObject({
      ok: false,
      error: { code: "REFERENCE_INVALID", details: { key: registerKey(LEDGER_MAIN) } },
    });
  });
});

// A recorded exception to brief T2 and PCB-01, accepted by the Sovereign on 23 Dec 2026 (PR #226) while nothing shipped produces a Population
// consequence. Whoever ships the first producer must close BOTH gaps before it ships; these tests then change to the refusals.
describe("KNOWN GAPS, pinned: the pending-consequence check over the first close this build ships", () => {
  const SOURCE = { owner: SYNTH_CAUSE_OWNER, fact_key: registerKey(LEDGER_ID) };
  const consequenceFor = (store: CampaignStore, n: number, ...units: string[]) =>
    commitRegister(
      store,
      n,
      units.map((u) => exitEnvelope(`env-${u}`, u, at(150), "CESSATION", LEDGER_ID)),
      LEDGER_ID,
      [],
    );

  it("FIXTURE: a due consequence does not refuse a muster, because the shipped close read no register and names none", async () => {
    const { campaign, object } = await shippedCloseCampaign(tempDir(), T_CLOSE);
    const { store } = campaign;
    // the shape of the shipped close: committed as `establish-population` derives it, and it names no consequence source
    expect(object.dependencies.map((d) => d.reads)).toEqual([[]]);
    expect(knownConsequenceSources({ get: (k) => store.getFact(k) }, LEDGER_ID)).toEqual([]);
    await consequenceFor(store, 61, "unit-01");
    // it is due: a claim that names its register is refused
    const claim = claimOf("company", ["unit-01", "unit-02"], LEDGER_ID);
    expect(
      await owners(store).population.register({
        ...forcePublication("named"),
        claim: { ...claim, consequence_sources: [SOURCE] },
      }),
    ).toMatchObject({ ok: false, error: { details: { reason: "RECONCILIATION_DUE" } } });
    // GAP 1: nothing makes the claim name it, and no shipped muster file can
    await must(muster(store, "company", ["unit-01", "unit-02"], LEDGER_ID));
    expect(formationOf(store, "company").members).toEqual(["unit-01", "unit-02"]);
    expect(campaign.verify()).toEqual([]);
  });

  it("FIXTURE: a consequence committed between the two owners does not stop the membership that follows the claim", async () => {
    const { campaign } = await shippedCloseCampaign(tempDir(), T_CLOSE);
    const { store } = campaign;
    const { population, military } = owners(store);
    // the claim does name the register, so this is not the first gap: nothing was pending when Population judged it
    await must(
      population.register({
        ...forcePublication("company-claim"),
        claim: {
          ...claimOf("company", ["unit-01"], LEDGER_ID),
          consequence_sources: [SOURCE],
        },
      }),
    );
    await consequenceFor(store, 61, "unit-01");
    // GAP 2: Military reads the claim and not the people again
    await must(
      military.muster({
        ...forcePublication("company-muster"),
        ledger_id: LEDGER_ID,
        registered_by: forcePublication("company-claim").group_id,
        formation: statementOf("company"),
      }),
    );
    expect(formationOf(store, "company").members).toEqual(["unit-01"]);
    expect(campaign.verify()).toEqual([]);
  });
});

describe("T3: one person, one claim", () => {
  it("refuses a duplicate inside one muster, a second muster, a stranger and a player character", async () => {
    const dir = tempDir();
    const { campaign } = await closed(dir, true);
    const { store } = campaign;
    const before = journalOf(dir);
    expect(await muster(store, "twice", ["u-1", "u-1"])).toMatchObject({
      ok: false,
      error: { code: "VALUE_INVALID" },
    });
    expect(journalOf(dir)).toBe(before);
    await refused(
      dir,
      () => muster(store, "player", ["u-1", FIXTURE_PC_ID]),
      "UNIT_IS_PLAYER_CHARACTER",
    );
    await refused(dir, () => muster(store, "stranger", ["u-1", "u-4"]), "UNIT_NOT_IN_LEDGER");
    await must(muster(store, "first", ["u-1", "u-2"]));
    // the refusal says that the person is already claimed, and names each one with what claims them
    const held = journalOf(dir);
    const second = await muster(store, "second", ["u-3", "u-2", "u-1"]);
    expect(second).toMatchObject({
      ok: false,
      error: {
        code: "CLAIM_INCOMPATIBLE",
        details: {
          reason: "UNIT_ALREADY_CLAIMED",
          claimed: [
            { unit_id: "u-1", formation_id: "first" },
            { unit_id: "u-2", formation_id: "first" },
          ],
        },
      },
    });
    expect(second.ok || second.error.message).toMatch(/already claimed.*u-1.*u-2/);
    expect(journalOf(dir)).toBe(held);
    // an identifier whose claim still stands takes no second one, and the refusal says that rather than citing the register's contract
    const reused = await owners(store).population.register({
      ...forcePublication("reused"),
      claim: claimOf("first", ["u-3"]),
    });
    expect(reused).toMatchObject({
      ok: false,
      error: {
        code: "CLAIM_INCOMPATIBLE",
        details: {
          reason: "FORMATION_ALREADY_CLAIMED",
          formation_id: "first",
          unit_ids: ["u-1", "u-2"],
        },
      },
    });
    expect(reused.ok || reused.error.message).toMatch(/first already holds a claim.*u-1.*u-2/);
    expect(journalOf(dir)).toBe(held);
    await must(muster(store, "third", ["u-3"]));
    expect(claimsOf(store)).toEqual([
      ["first", "u-1", "u-2"],
      ["third", "u-3"],
    ]);
  });

  it("H5: two claims proposed together are refused together, shared unit or not", async () => {
    const dir = tempDir();
    const { campaign } = await closed(dir);
    const spy = spyStore(campaign.store);
    await owners({
      ...spy.store,
      commit: async (g) => {
        spy.commits.push(g as CommitGroup);
        return { ok: false, error: { code: "STORE_CLOSED", message: "captured" } };
      },
    }).population.register({ ...forcePublication("pair"), claim: claimOf("a", ["u-1", "u-2"]) });
    const before = journalOf(dir);
    for (const unit_ids of [["u-2", "u-3"], ["u-3"]]) {
      const g = structuredClone(spy.commits[0]!) as any;
      const [first] = g.writes[0].value.commitments;
      g.writes[0].value.commitments.push({ ...first, formation_id: "b", unit_ids });
      expect(await campaign.store.commit(g)).toMatchObject({
        ok: false,
        error: { code: "VALUE_INVALID" },
      });
    }
    expect(journalOf(dir)).toBe(before);
  });

  it("FIXTURE: refuses a unit an occupancy record holds, and claims it again once that record is released", async () => {
    const { campaign } = await closed();
    const spy = spyStore(campaign.store);
    await owners(spy.store).population.register({
      ...forcePublication("occupied"),
      claim: claimOf("company", ["u-1"]),
    });
    await campaign.close();
    const { campaign: fresh } = await closed();
    const claim = spy.commits[0]!;
    const occupancy = (status: string) => ({
      pc_id: "u-1",
      act_id: "act-1",
      status,
      interval: { from: POP_TP, to: at(130) },
      commitment: { fact_key: "k", version: 1 },
      mechanism: { fact_key: "k", version: 1 },
      representation: { fact_key: "k", version: 1 },
      committer: { owner: OWNER_POPULATION, facet: "population_pc_occupancy" },
    });
    const judged = (key: string, value: unknown) =>
      canonicalAdmission.check(claim, withFact(fresh.store.canonicalState!(), key, value));
    const occupied = { code: "CLAIM_INCOMPATIBLE", details: { reason: "UNIT_OCCUPIED" } };
    const slot = popPcOccupancyKey("u-1");
    expect(judged(slot, occupancy("OPEN"))).toMatchObject(occupied);
    expect(judged(slot, occupancy("RELEASED_DENIED"))).toBeNull();
    expect(judged(populationWorkshopPickupOccupancyKey("u-1"), {})).toMatchObject(occupied);
    expect(judged(populationWorkshopPickupOccupancyKey("u-2"), {})).toBeNull();
  });

  it("FIXTURE: refuses the occupancy of a person a register already claims, live and on replay", async () => {
    const s = await collectionCampaign();
    const spied: CommitGroup[] = [];
    const real = s.campaign.store.commit.bind(s.campaign.store);
    let before = s.campaign.store.canonicalState!();
    s.campaign.store.commit = async (g) => {
      const group = g as CommitGroup;
      if (group.writes[0]?.key === popPcOccupancyKey(PC)) {
        spied.push(group);
        before = s.campaign.store.canonicalState!();
      }
      return real(g);
    };
    const { occ } = await prepareToStart(s, ACT_A, 3);
    expect(occ.ok).toBe(true);
    const [registration] = spied;
    const ledgerId = "ledger-col";
    const register = {
      ledger_id: ledgerId,
      commitments: [
        {
          layer: "COMMITMENT",
          formation_id: "company",
          unit_ids: [PC],
          ruling: RULING,
          registered_by: "fixture",
          basis: {
            ledger_version: 2,
            close_version: 1,
            registered_at: POP_TP,
            consequence_sources: [],
          },
        },
      ],
      committer: { owner: OWNER_POPULATION, facet: FACET_POPULATION_COMMITMENT },
    };
    const claimed = withFact(before, populationCommitmentKey(ledgerId), register);
    expect(canonicalAdmission.check(registration!, before)).toBeNull();
    const refusal = { code: "CLAIM_INCOMPATIBLE", details: { reason: "PERSON_COMMITTED" } };
    expect(canonicalAdmission.check(registration!, claimed)).toMatchObject(refusal);
    expect(canonicalAdmission.verifyHistorical!(registration!, claimed)).toMatchObject(refusal);
  });
});

describe("T8: nobody a register claims is made a player character", () => {
  const contractOf = (pc_id: string) => fixtureContract({ pc_id });
  const at_ = { world_id: FIXTURE_WORLD_ID, locus_id: FIXTURE_LOCUS_ID };
  const release = (c: CanonicalCampaign, pc_id: string) =>
    c.releasePlayerCharacter({ ...forcePublication(`pc-${pc_id}`), contract: contractOf(pc_id) });
  const bind = async (c: CanonicalCampaign, pc_id: string) => {
    await must(c.initializePcStandingInstructionLedger({ pc_id, ...at_ }));
    return c.bindPlayerCharacter({
      ...forcePublication(`bind-${pc_id}`),
      pc_id,
      ...at_,
      insertion: fixtureInsertionFact(),
    });
  };
  const refusal = { code: "CLAIM_INCOMPATIBLE", details: { reason: "PERSON_COMMITTED" } };

  it("refuses the release of a claimed unit and writes nothing; one nobody claims, or no longer claims, is unaffected", async () => {
    for (const freed of [false, true]) {
      const dir = tempDir();
      const { campaign } = await ordinaryCampaign(dir, 3);
      const { store } = campaign;
      await must(muster(store, "company", ["p-000000", "p-000001"]));
      const before = journalOf(dir);
      const refused = await release(campaign, "p-000000");
      expect(refused).toMatchObject({ ok: false, error: refusal });
      expect(refused.ok || refused.error.details).toMatchObject({ formation_id: "company" });
      expect(journalOf(dir)).toBe(before);
      const { military, population } = owners(store);
      if (freed) {
        await must(military.disband({ ...forcePublication("down"), formation_id: "company" }));
        // stood down but not released: Population still holds the claim
        expect(await release(campaign, "p-000000")).toMatchObject({ ok: false, error: refusal });
        await must(
          population.release({
            ...forcePublication("free"),
            ledger_id: LEDGER_MAIN,
            formation_id: "company",
          }),
        );
      }
      const pc = freed ? "p-000000" : "p-000002";
      await must(release(campaign, pc));
      await must(bind(campaign, pc));
      expect(campaign.verify()).toEqual([]);
      await campaign.close();
      const again = await must(CanonicalCampaign.open(dir, { buildId: "force" }));
      expect(again.store.getFact(PLAYER_CHARACTER_BINDING_KEY)).toBeDefined();
      await again.close();
    }
  });

  it("FIXTURE: refuses the release, the binding and the handover of a claimed person, live and on replay", async () => {
    const claimed = (state: CampaignState, unit_id: string) => {
      const basis = { ledger_version: 2, close_version: 1, registered_at: POP_TP };
      const register = {
        ledger_id: "laid",
        commitments: [
          {
            layer: "COMMITMENT",
            formation_id: "company",
            unit_ids: [unit_id],
            ruling: RULING,
            registered_by: "fixture",
            basis: { ...basis, consequence_sources: [] },
          },
        ],
        committer: { owner: OWNER_POPULATION, facet: FACET_POPULATION_COMMITMENT },
      };
      const ledger = withFact(state, populationLedgerKey("laid"), {});
      return withFact(ledger, populationCommitmentKey("laid"), register);
    };
    const judged: [CommitGroup, CampaignState, string][] = [];
    /** Every group the act commits, each with the state it was admitted on. */
    const watch = (c: CanonicalCampaign, unit_id: string) => {
      const real = c.store.commit.bind(c.store);
      c.store.commit = async (g) => {
        judged.push([g as CommitGroup, c.store.canonicalState!(), unit_id]);
        return real(g);
      };
    };
    const { campaign } = await ordinaryCampaign(tempDir(), 1);
    watch(campaign, "p-000000");
    await must(release(campaign, "p-000000"));
    await must(bind(campaign, "p-000000"));
    const actor = await seededExistingActorCampaign(tempDir());
    watch(actor.campaign, ACTOR_SMITH);
    await readyForHandover(actor, ACTOR_SMITH);
    await must(
      actor.campaign.initializePcStandingInstructionLedger({ pc_id: ACTOR_SMITH, ...at_ }),
    );
    await must(handoverActor(actor, 1));
    const made = judged.filter(([g]) =>
      g.writes.some(
        (w) =>
          w.key === PLAYER_CHARACTER_BINDING_KEY ||
          [pcExistenceContractKey("p-000000"), pcExistenceContractKey(ACTOR_SMITH)].includes(w.key),
      ),
    );
    expect(made).toHaveLength(4);
    for (const [group, state, unit_id] of made) {
      const key = group.writes[0]!.key;
      for (const judge of ["check", "verifyHistorical"] as const) {
        const of = (s: CampaignState) => canonicalAdmission[judge]!(group, s);
        expect(of(withFact(state, "x", {})) ?? null, `${key} ${judge}`).toBeNull();
        expect(of(claimed(state, "somebody-else")) ?? null, `${key} ${judge}`).toBeNull();
        expect(of(claimed(state, unit_id)), `${key} ${judge}`).toMatchObject(refusal);
      }
    }
  });

  it("a package in which a claimed unit was released as a player character does not open", async () => {
    const src = tempDir();
    const s = await ordinaryCampaign(src, 3);
    const captured: CommitGroup[] = [];
    const real = s.campaign.store.commit.bind(s.campaign.store);
    s.campaign.store.commit = async (g) => {
      captured.push(g as CommitGroup);
      return fail("STORE_CLOSED", "captured");
    };
    for (const id of ["p-000000", "p-000002"]) await release(s.campaign, id);
    s.campaign.store.commit = real;
    await must(muster(s.campaign.store, "company", ["p-000000", "p-000001"]));
    await s.campaign.close();
    const withPlayer = async (group: CommitGroup) => {
      const dir = tempDir();
      const store = await must(
        createFileCampaign(dir, { campaignId: FIXTURE_CAMPAIGN, owners: CANONICAL_OWNER_REGISTRY }),
      );
      for (const line of journalOf(src).split("\n").filter(Boolean))
        await must(store.commit((JSON.parse(line) as { group: CommitGroup }).group));
      await must(store.commit(group));
      await store.close();
      const opened = await CanonicalCampaign.open(dir, { buildId: "b" });
      if (opened.ok) await opened.value.close();
      return opened.ok;
    };
    const [taken, free] = captured;
    expect(await withPlayer(free!)).toBe(true);
    expect(await withPlayer(taken!)).toBe(false);
  });
});

describe("T5, T8, T10: order, authority, interruption and retry", () => {
  it("refuses a membership no commitment carries, and lets a commitment left alone be resumed or released", async () => {
    const dir = tempDir();
    const first = await closed(dir);
    const { population, military } = owners(first.campaign.store);
    const musterOnly = {
      ...forcePublication("late"),
      ledger_id: LEDGER_MAIN,
      registered_by: forcePublication("company").group_id,
      formation: statementOf("company"),
    };
    await refused(dir, () => military.muster(musterOnly), "NO_COMMITMENT");
    for (const [name, ids] of [
      ["company", ["u-1"]],
      ["dropped", ["u-2"]],
    ] as const)
      await must(
        population.register({ ...forcePublication(name), claim: claimOf(name, [...ids]) }),
      );
    await first.campaign.close();
    const { campaign } = await reopenPopulation(dir);
    await must(owners(campaign.store).military.muster(musterOnly));
    await must(
      owners(campaign.store).population.release({
        ...forcePublication("drop"),
        ledger_id: LEDGER_MAIN,
        formation_id: "dropped",
      }),
    );
    expect(claimsOf(campaign.store)).toEqual([["company", "u-1"]]);
    await must(muster(campaign.store, "next", ["u-2"]));
  });

  it("musters only the claim it names: one another act registered under the same identifier is not it", async () => {
    const dir = tempDir();
    const { campaign } = await closed(dir);
    const { population, military } = owners(campaign.store);
    const claimed = (name: string, units: string[]) =>
      population.register({ ...forcePublication(name), claim: claimOf("company", units) });
    const raise = (name: string) =>
      military.muster({
        ...forcePublication(`${name}-muster`),
        ledger_id: LEDGER_MAIN,
        registered_by: forcePublication(name).group_id,
        formation: statementOf("company"),
      });
    await must(claimed("one", ["u-1"]));
    await must(
      population.release({
        ...forcePublication("let-go"),
        ledger_id: LEDGER_MAIN,
        formation_id: "company",
      }),
    );
    await must(claimed("two", ["u-2", "u-3"]));
    await refused(dir, () => raise("one"), "OTHER_COMMITMENT");
    await must(raise("two"));
    expect(formationOf(campaign.store, "company").members).toEqual(["u-2", "u-3"]);
  });

  it("refuses a missing or forged ruling and a forged publisher, and writes nothing", async () => {
    const dir = tempDir();
    const { campaign } = await closed(dir);
    const { population } = owners(campaign.store);
    const before = journalOf(dir);
    const statement = RULING.statement;
    for (const [i, ruling] of [
      undefined,
      { ...RULING, statement: "" },
      { statement, authority: { role: "role.player", permission: "permission.rule.adjudicate" } },
      { statement, authority: { role: "role.gm", permission: "permission.canon.write" } },
      { statement, authority: RULING.authority, wish: "The player asked for it." },
    ].entries()) {
      const claim = { ...claimOf("company", ["u-1"]), ruling: ruling as never };
      const r = await population.register({ ...forcePublication(`ruling-${i}`), claim });
      expect(r.ok, String(i)).toBe(false);
    }
    const spy = spyStore(campaign.store);
    await owners({
      ...spy.store,
      commit: (g) => campaign.store.commit({ ...(g as object), authority: RULING.authority }),
    })
      .population.register({ ...forcePublication("gm"), claim: claimOf("company", ["u-1"]) })
      .then((r) => expect(r).toMatchObject({ ok: false, error: { code: "AUTHORITY_DENIED" } }));
    expect(journalOf(dir)).toBe(before);
  });

  it("returns every act's original receipt on an exact retry, also after a reopen, and refuses a changed one", async () => {
    const dir = tempDir();
    const first = await closed(dir);
    type Act = (store: CampaignStore) => Promise<any>;
    const acts: Act[] = [
      (s) =>
        owners(s).population.register({
          ...forcePublication("c"),
          claim: claimOf("company", ["u-1", "u-2"]),
        }),
      (s) =>
        owners(s).military.muster({
          ...forcePublication("m"),
          ledger_id: LEDGER_MAIN,
          registered_by: forcePublication("c").group_id,
          formation: statementOf("company"),
        }),
      (s) =>
        owners(s).military.detach({
          ...forcePublication("d"),
          from: "company",
          formation: statementOf("picket"),
          unit_ids: ["u-2"],
        }),
      (s) => owners(s).military.recombine({ ...forcePublication("r"), formation_id: "picket" }),
      (s) => owners(s).military.disband({ ...forcePublication("b"), formation_id: "company" }),
      (s) =>
        owners(s).population.release({
          ...forcePublication("f"),
          ledger_id: LEDGER_MAIN,
          formation_id: "company",
        }),
    ];
    const receipts: unknown[] = [];
    for (const act of acts) {
      const done = await must(act(first.campaign.store));
      expect((await must(act(first.campaign.store))) as any).toEqual({
        ...(done as any),
        replayed: true,
      });
      receipts.push((done as any).receipt);
    }
    await first.campaign.close();
    const before = journalOf(dir);
    const { campaign } = await reopenPopulation(dir);
    for (const [i, act] of acts.entries())
      expect(await must(act(campaign.store))).toEqual({ receipt: receipts[i], replayed: true });
    const conflict = { ok: false, error: { code: "INTENT_CONFLICT" } };
    const { population, military } = owners(campaign.store);
    expect(
      await population.register({ ...forcePublication("c"), claim: claimOf("company", ["u-1"]) }),
    ).toMatchObject(conflict);
    expect(
      await military.muster({
        ...forcePublication("m"),
        ledger_id: LEDGER_MAIN,
        registered_by: forcePublication("c").group_id,
        formation: { ...statementOf("company"), purpose: "Another." },
      }),
    ).toMatchObject(conflict);
    expect(
      await military.disband({ ...forcePublication("b"), formation_id: "picket" }),
    ).toMatchObject(conflict);
    expect(journalOf(dir)).toBe(before);
  });

  it("neither doubles nor loses a claim whatever file operation a muster is cut at", async () => {
    const open = (dir: string, fs = nodeFs) =>
      must(
        CanonicalCampaign.open(dir, {
          buildId: "force",
          extension: POPULATION_FIXTURE_EXTENSION,
          fs,
        }),
      );
    const raise = (store: CampaignStore) => muster(store, "company", ["u-1", "u-2"]);
    const seed = async () => {
      const dir = tempDir();
      await (await closed(dir)).campaign.close();
      return dir;
    };
    const probe = instrumentFs(nodeFs);
    const whole = await open(await seed(), probe.fs);
    const from = probe.count();
    await must(raise(whole.store));
    const to = probe.count();
    const expected = { head: whole.store.head(), facts: recorded(whole.store) };
    await whole.close();
    const seen = new Set<number>();
    for (let failAt = from + 1; failAt <= to; failAt++)
      for (const when of ["before", "after"] as const) {
        const dir = await seed();
        const cut = await open(dir, instrumentFs(nodeFs, { failAt, when }).fs);
        const r = await raise(cut.store);
        if (!r.ok) expect(r.error.code).toMatch(/UNKNOWN_OUTCOME|STORE_POISONED/);
        await cut.close();
        const again = await open(dir);
        seen.add(recorded(again.store).length); // nothing, the claim alone, or both
        await must(raise(again.store));
        expect(again.store.head(), `${failAt} ${when}`).toEqual(expected.head);
        expect(recorded(again.store)).toEqual(expected.facts);
        await again.close();
      }
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });

  it("a package whose journal was built outside admission does not open: replay re-derives the claim", async () => {
    const src = tempDir();
    const s = await closed(src);
    await must(muster(s.campaign.store, "company", ["u-1"]));
    await s.campaign.close();
    const rebuilt = async (mutate: (g: CommitGroup) => void) => {
      const dir = tempDir();
      const store = await must(
        createFileCampaign(dir, {
          campaignId: FIXTURE_CAMPAIGN,
          owners: new Map([...CANONICAL_OWNER_REGISTRY, ...POPULATION_FIXTURE_EXTENSION.owners]),
        }),
      );
      for (const line of journalOf(src).split("\n").filter(Boolean)) {
        const { group } = JSON.parse(line) as { group: CommitGroup };
        mutate(group);
        await must(store.commit(group));
      }
      await store.close();
      return CanonicalCampaign.open(dir, { buildId: "b", extension: POPULATION_FIXTURE_EXTENSION });
    };
    const both = (g: CommitGroup, edit: (v: any, key: string) => void) => {
      for (const w of g.writes) edit(w.value, w.key);
    };
    expect((await rebuilt(() => undefined)).ok).toBe(true);
    // a stranger claimed and mustered alike, so that only the owner's rule at the actual prestate can object
    const stranger = await rebuilt((g) =>
      both(g, (v, key) => {
        if (key === REGISTER) v.commitments[0].unit_ids = ["u-4"];
        if (key.startsWith("military/")) v.members = ["u-4"];
      }),
    );
    expect(stranger.ok).toBe(false);
    const swollen = await rebuilt((g) =>
      both(g, (v, key) => {
        if (key.startsWith("military/")) v.members = ["u-1", "u-3"];
      }),
    );
    expect(swollen.ok).toBe(false);
  });
});

describe("T7: a read, not a score", () => {
  it("FIXTURE: shows a departed member as missing, rewrites nothing and names what it does not know", async () => {
    const { campaign, coordinator, population } = await closed();
    const { store } = campaign;
    await must(muster(store, "company", ["u-1", "u-2"]));
    const fact = store.getFact(militaryFormationKey("company"));
    expect(readFormation(store, "company")).toMatchObject({
      members_recorded: 2,
      members_in_ledger: 2,
      missing: [],
      members: [
        { unit_id: "u-1", presence: PLACE_L },
        { unit_id: "u-2", presence: "place-m" },
      ],
    });
    await commitRegister(store, 62, [exitEnvelope("env-c", "u-2", at(130))]);
    await commitCriterion(store, 63, POP_TC, ["u-1", "u-3", "u-5"]);
    await must(coordinator.advance(advanceToRequest("tx-pop-2", POP_TC)));
    expect(population.ledger(LEDGER_MAIN)!.fact.version).toBe(3);
    const report = readFormation(store, "company")!;
    expect(report).toMatchObject({
      claimed: true,
      members_recorded: 2,
      members_in_ledger: 1,
      missing: ["u-2"],
      members: [{ unit_id: "u-1" }, { unit_id: "u-2", presence: null }],
    });
    expect(store.getFact(militaryFormationKey("company"))).toEqual(fact);
    expect(report.not_modelled).toEqual(FORMATION_NOT_MODELLED);
    const said = JSON.stringify({ ...report, not_modelled: [] });
    expect(said).not.toMatch(/strength|morale|readiness|cohesion|score|power|supply/i);
    expect(readFormation(store, "nobody")).toBeUndefined();
    // the departed member does not trap the others: the company can still be stood down and released
    const { military, population: register } = owners(store);
    await must(military.disband({ ...forcePublication("down"), formation_id: "company" }));
    await must(
      register.release({
        ...forcePublication("free"),
        ledger_id: LEDGER_MAIN,
        formation_id: "company",
      }),
    );
  });

  it("no score is representable, and no player-facing source names a formation or a commitment", () => {
    const lawful = {
      formation_id: "f",
      status: "ACTIVE",
      commitment: { ledger_id: "l", formation_id: "f", register_version: 1 },
      parent: null,
      children: [],
      members: ["u"],
      command_mechanism: "c",
      purpose: "p",
      committer: { owner: OWNER_MILITARY, facet: FACET_MILITARY_FORMATION },
    };
    expect(MilitaryFormationSchema.safeParse(lawful).success).toBe(true);
    for (const field of ["cohesion", "disruption", "morale", "strength", "readiness"])
      expect(MilitaryFormationSchema.safeParse({ ...lawful, [field]: 1 }).success).toBe(false);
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
        /military_formation|population_commitment|readFormation|readPopulationCommitments|militaryFormationKey|populationCommitmentKey/,
      );
  });
});

describe("the P5 Q13 people-count still completes over a campaign that holds a commitment", () => {
  it("is COMPLETE before and after a muster: the register is a claim on ledger units, and the ledger stays the only primary carrier", async () => {
    const { campaign } = await closed();
    const view = () => new Map(campaign.store.listFacts().map((f) => [f.key, f]));
    const before = censusPopulationCarriers(view());
    if (before.verdict !== "COMPLETE") throw new Error(JSON.stringify(before.refusals));
    await must(muster(campaign.store, "company", ["u-1", "u-2"]));
    const after = censusPopulationCarriers(view());
    if (after.verdict !== "COMPLETE") throw new Error(JSON.stringify(after.refusals));
    expect(after.carriers.filter((c) => c.kind_id === "population_commitment")).toEqual([
      {
        key: REGISTER,
        kind_id: "population_commitment",
        role: "CLAIM_ON_LEDGER_UNITS",
        version: 1,
      },
    ]);
    // every carrier counted before the muster is counted after it, unchanged: the claim added no person and moved none
    expect(after.carriers.filter((c) => c.kind_id !== "population_commitment")).toEqual(
      before.carriers,
    );
    // a register filed under another ledger's key withholds the count, as every misfiled Population record does
    const misfiled = view();
    const fact = misfiled.get(REGISTER)!;
    const key = populationCommitmentKey(LEDGER_OTHER);
    misfiled.delete(REGISTER);
    misfiled.set(key, { ...fact, key });
    expect(censusPopulationCarriers(misfiled).verdict).toBe("WITHHELD");
  });
});
