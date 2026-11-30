/* eslint-disable @typescript-eslint/no-explicit-any -- tests poke at arbitrary fact values */
// Economy's demand carrier (WS-004 §5.1, §5.3, §27.1): "Every material demand/claim must resolve to an authoritative
// source such as a Population Unit / Cohort", and Economy "does not own count custody". A Cohort carries a demand
// only once Population has composed it with exact, non-empty membership; Economy references it by identity and
// pinned version and copies none of its membership or count. Register lineage: IA-02, IA-03 (partial);
// RC-02, RC-12; IM-03, IM-04, IM-06, IM-11.
import { createHash } from "node:crypto";
import { cpSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CohortFactSchema,
  economyDemandKey,
  economyRequestId,
  economyRequestKey,
  PopulationBasisSchema,
  populationCohortKey,
  populationLedgerKey,
} from "@immortalis/contracts";
import { CanonicalCampaign, EconomyAdapter } from "@immortalis/engine";
import {
  COHORT_BURDEN_L,
  COHORT_BURDEN_M,
  COHORT_OTHER,
  COHORT_STATUS_L,
  DEMAND_1,
  DEMAND_2,
  LEDGER_MAIN,
  LEDGER_OTHER,
  POP_TP,
  POPULATION_FIXTURE_EXTENSION,
  at,
  advanceToRequest,
  cohortCarrier,
  economyPublication,
  issueInput,
  unitCarrier,
} from "@immortalis/testkit";
import { economyGroupCheck } from "../../packages/engine/src/economy/admission.ts";
import { seedStaleCohort, staleCohortDemand, STALE_DEMAND_ID } from "../support/people-1b.ts";
import { seededPopulationCampaign } from "../support/population.ts";
import { codeOf, must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

const predecessor = "tests/fixtures/people-1b-predecessor";
const oldIssue = () =>
  JSON.parse(
    readFileSync(predecessor + "/journal.jsonl", "utf8")
      .trimEnd()
      .split("\n")
      .at(-1)!,
  );

const issue = (s: { campaign: { store: any } }, n: number, id: string, carrier: any) =>
  new EconomyAdapter(s.campaign.store).issueDemand({
    ...economyPublication(n),
    demand: issueInput(id, { carrier }),
  });

describe("a Population Cohort as the demand carrier", () => {
  it("a composed, non-empty Cohort carries a demand by reference: Economy copies no membership and Population is untouched", async () => {
    const s = await seededPopulationCampaign(tempDir());
    await must(s.coordinator.advance(advanceToRequest("tx-pop-1", POP_TP)));
    const store = s.campaign.store;
    const cohortFact = store.getFact(populationCohortKey(LEDGER_MAIN, COHORT_BURDEN_L))!;
    const ledgerFact = store.getFact(populationLedgerKey(LEDGER_MAIN))!;
    expect((cohortFact.value as any).result.cardinality.count).toBeGreaterThan(0);
    const populationBefore = store.listFacts().filter((f) => f.key.startsWith("population/"));

    await must(issue(s, 1, DEMAND_1, cohortCarrier(COHORT_BURDEN_L)));
    const demand = new EconomyAdapter(store).demand(DEMAND_1)!;
    expect(demand.value.carrier_ref).toEqual(cohortCarrier(COHORT_BURDEN_L));
    expect(demand.value.carrier_basis_ref).toEqual({
      ledger: { fact_key: ledgerFact.key, version: ledgerFact.version },
      cohort: { fact_key: cohortFact.key, version: cohortFact.version },
    });
    // no member id, count or unit of the Cohort is in the Economy fact
    const members: string[] = (cohortFact.value as any).result.members;
    for (const m of members) expect(JSON.stringify(demand.value)).not.toContain(`"${m}"`);
    expect(JSON.stringify(demand.value)).not.toMatch(/"members"|"count"|"units"|"cardinality"/);
    // Population is byte-identical
    expect(store.listFacts().filter((f) => f.key.startsWith("population/"))).toEqual(
      populationBefore,
    );
    expect(s.campaign.verify()).toEqual([]);
  });

  it("an uncomposed Cohort (no Population result yet), an unquantified one, a Cohort of another ledger and an unknown Cohort carry no demand", async () => {
    const s = await seededPopulationCampaign(tempDir()); // no close has composed any Cohort
    const store = s.campaign.store;
    expect(
      (store.getFact(populationCohortKey(LEDGER_MAIN, COHORT_BURDEN_L))!.value as any).result,
    ).toBeNull();
    const before = store.listFacts().length;
    expect(await codeOf(issue(s, 1, DEMAND_1, cohortCarrier(COHORT_BURDEN_L)))).toBe(
      "VALUE_INVALID",
    );
    expect(await codeOf(issue(s, 2, DEMAND_1, cohortCarrier("cohort-none")))).toBe(
      "PREREQUISITE_MISSING",
    );
    // a Cohort that belongs to the other ledger cannot be named as the main ledger's carrier
    expect(await codeOf(issue(s, 3, DEMAND_1, cohortCarrier(COHORT_OTHER, LEDGER_MAIN)))).toBe(
      "PREREQUISITE_MISSING",
    );
    expect(store.listFacts().length).toBe(before);
    expect(new EconomyAdapter(store).demand(DEMAND_1)).toBeUndefined();
    // composed (close #1) but the Cohort of the OTHER ledger, at its own ledger, is a lawful carrier of ITS ledger
    await must(s.coordinator.advance(advanceToRequest("tx-pop-1", POP_TP)));
    expect(await codeOf(issue(s, 4, DEMAND_2, cohortCarrier(COHORT_BURDEN_M)))).toBe("OK");
    void [LEDGER_OTHER, COHORT_STATUS_L, unitCarrier, economyDemandKey];
  });

  it("keeps the named Population close when canonical time advances and replays the same issuance once", async () => {
    const { campaign, coordinator } = await seededPopulationCampaign(tempDir());
    await must(coordinator.advance(advanceToRequest("people-1b-compose", POP_TP)));
    await must(coordinator.advance(advanceToRequest("people-1b-clock", at(125))));
    const economy = new EconomyAdapter(campaign.store);
    const input = {
      ...economyPublication(50),
      demand: issueInput(DEMAND_1, { carrier: cohortCarrier(COHORT_BURDEN_L) }),
    };
    const result = await must(economy.issueDemand(input));
    const head = campaign.store.head();
    expect(economy.demand(DEMAND_1)?.value.pre_commit_availability.at).toEqual(at(125));
    expect(await must(economy.issueDemand(input))).toEqual({
      receipt: result.receipt,
      replayed: true,
    });
    expect(
      await codeOf(
        economy.issueDemand({
          ...input,
          demand: issueInput(DEMAND_2, { carrier: cohortCarrier(COHORT_BURDEN_L) }),
        }),
      ),
    ).toBe("INTENT_CONFLICT");
    expect(campaign.store.head()).toEqual(head);
    await campaign.close();
  });

  it("refuses the stale Cohort through both normal issuance and canonical group admission", async () => {
    const { campaign } = await seedStaleCohort(tempDir());
    const store = campaign.store;
    const { group } = oldIssue();
    const head = store.head();
    for (const read of group.reads) expect(store.getFact(read.key)?.version).toBe(read.version);
    const results = [
      await new EconomyAdapter(store).issueDemand(staleCohortDemand()),
      await store.commit(group),
    ];
    for (const result of results) {
      expect(result).toMatchObject({
        ok: false,
        error: {
          code: "VALUE_INVALID",
          message: expect.stringContaining("ordinary reconciliation close"),
        },
      });
    }
    expect(store.getFact(economyDemandKey(STALE_DEMAND_ID))).toBeUndefined();
    expect(store.getFact(economyRequestKey(economyRequestId(STALE_DEMAND_ID)))).toBeUndefined();
    expect(store.lookupReceipt(group.intent_id)).toBeNull();
    expect(store.head()).toEqual(head);
    await campaign.close();
  });

  it("refuses a genuinely recomposed empty Cohort at the correct close", async () => {
    const seed = await seedStaleCohort(tempDir(), [COHORT_BURDEN_L]);
    const { store } = seed.campaign;
    const cohort = seed.population.cohort(LEDGER_MAIN, COHORT_BURDEN_L);
    expect(cohort?.value.result?.cardinality).toEqual({ semantics: "EXACT", count: 0 });
    const head = store.head();
    expect(await codeOf(new EconomyAdapter(store).issueDemand(staleCohortDemand()))).toBe(
      "VALUE_INVALID",
    );
    expect(store.head()).toEqual(head);
    await seed.campaign.close();
  });

  it("refuses a wrong constituent version even when both close stamps name the same point", async () => {
    const { campaign } = await seedStaleCohort(tempDir());
    const { group } = oldIssue();
    const facts = new Map(campaign.store.listFacts().map((f) => [f.key, f]));
    const ledger = facts.get(populationLedgerKey(LEDGER_MAIN))!;
    const cohort = facts.get(populationCohortKey(LEDGER_MAIN, COHORT_BURDEN_L))!;
    const value = CohortFactSchema.parse(cohort.value);
    const basis = PopulationBasisSchema.parse(ledger.value).basis_stamp.basis;
    const result = value.result!;
    const withConstituents = (constituents: typeof result.basis_stamp.constituents) =>
      CohortFactSchema.parse({
        ...value,
        result: { ...result, basis_stamp: { basis, constituents } },
      });
    facts.set(cohort.key, { ...cohort, value: withConstituents(result.basis_stamp.constituents) });
    const state = { ...campaign.store.head(), facts };
    expect(economyGroupCheck(group, state)).toMatchObject({
      code: "VALUE_INVALID",
      message: expect.stringContaining("ordinary reconciliation close"),
    });
    facts.set(cohort.key, {
      ...cohort,
      value: withConstituents([{ key: ledger.key, version: ledger.version }]),
    });
    expect(economyGroupCheck(group, state)).toBeNull();
    await campaign.close();
  });

  it("strictly reopens an actual predecessor journal and returns its original mixed-cut receipt without a write", async () => {
    const dir = tempDir();
    for (const [file, bytes, digest] of [
      ["journal.jsonl", 157527, "f73d0741d587bf57fc21da37507775f2b46efafe5a50919d3ff23c8b22cad498"],
      ["manifest.json", 2837, "e8778b90293987fb496d7523a597ae0a735c1f4eedeef2a1c99ecdb0b11d3165"],
      [
        "state.0000000000.json",
        83,
        "6ff4d42b5144ebe29621baa1e5ee2efecbd485b0bff06d596276a81c0e69d621",
      ],
    ] as const) {
      const original = readFileSync(predecessor + "/" + file);
      expect(original.length, file).toBe(bytes);
      expect(createHash("sha256").update(original).digest("hex"), file).toBe(digest);
    }
    cpSync(predecessor, dir, { recursive: true });
    const journal = readFileSync(dir + "/journal.jsonl");
    const { group, receipt } = oldIssue();
    const campaign = await must(
      CanonicalCampaign.open(dir, { audit: true, extension: POPULATION_FIXTURE_EXTENSION }),
    );
    const head = campaign.store.head();
    const economy = new EconomyAdapter(campaign.store);
    expect(economy.demand(STALE_DEMAND_ID)?.value.carrier_basis_ref).toMatchObject({
      ledger: { version: 3 },
      cohort: { version: 2 },
    });
    expect(campaign.store.committedGroup(group.intent_id)).toEqual(group);
    expect(await must(economy.issueDemand(staleCohortDemand()))).toEqual({
      receipt,
      replayed: true,
    });
    expect(campaign.store.head()).toEqual(head);
    expect(readFileSync(dir + "/journal.jsonl")).toEqual(journal);
    expect(campaign.verify()).toEqual([]);
    await campaign.close();
  });

  it("a Unit carrier works on the same campaign, and a carrier's later Population advance does not rewrite the pinned demand", async () => {
    const s = await seededPopulationCampaign(tempDir());
    await must(issue(s, 1, DEMAND_1, unitCarrier("u-1")));
    const store = s.campaign.store;
    const pinned = new EconomyAdapter(store).demand(DEMAND_1)!;
    const before = pinned.fact;
    // Population keeps advancing (ordinary close #1 at TP): the demand's pin is the version it resolved against
    await must(s.coordinator.advance(advanceToRequest("tx-pop-1", POP_TP)));
    expect(store.getFact(populationLedgerKey(LEDGER_MAIN))!.version).toBeGreaterThan(
      pinned.value.carrier_basis_ref.ledger.version,
    );
    expect(store.getFact(economyDemandKey(DEMAND_1))).toEqual(before);
    expect(s.campaign.verify()).toEqual([]); // a historical pin at an older version is lawful
  });
});
