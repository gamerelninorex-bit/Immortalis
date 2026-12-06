// P5 S2 LAWFUL-LEGACY WITNESSES (BLUE review S2-01). The DORMANT occupancy surface lives in a namespace of its own
// (`population-p5-pickup-occupancy/<pcId>`), so it must change NOTHING about pre-existing Population admission. This file proves that with
// ORIGINAL, OWNER-VALID groups, not with malformed values: a real Population campaign whose ledger, ordinary reconciliation close and Cohort
// all carry the ledger identifier `p5-pickup-occupancy` is admitted live by the real owner adapters, replayed strictly from genesis, and opened
// warm from a verified checkpoint, while the reserved occupancy key and facet are still refused in the same campaign.
// Scope and evidence: the Population fixtures here are the repository's own SYNTHETIC test parties (tests/support/population.ts, testkit);
// the ledger identifier is the only thing renamed. They show the base owner path is unchanged for that identifier; they are not production data.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FACET_POPULATION_STATE,
  FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY,
  isReservedPopulationWorkshopPickupOccupancyWrite,
  populationCloseKey,
  populationCohortKey,
  populationLedgerKey,
  populationWorkshopPickupOccupancyKey,
  type OwnerFact,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  PopulationAdapter,
  TemporalCoordinator,
  openFileCampaign,
  populationBarrierEvaluator,
  populationReconcileDeclaration,
  populationTemporalObject,
  storeBindings,
  verifyCanonicalIntegrity,
  type CampaignStore,
  type WriteAdmission,
} from "@immortalis/engine";
import {
  FIXTURE_CAMPAIGN,
  FIXTURE_LOCUS_ID,
  FIXTURE_PC_ID,
  FIXTURE_WORLD_ID,
  PLACE_L,
  POPULATION_FIXTURE_EXTENSION,
  POP_T0,
  POP_TP,
  SYNTH_CAUSE_OWNER,
  SYNTH_CRITERION_OWNER,
  advanceToRequest,
  at,
  burdenCohort,
  entryEnvelope,
  exitEnvelope,
  fixtureContract,
  fixtureInsertionFact,
  fixtureLocus,
  fixtureWorld,
  group,
  ledgerInput,
  popPublication,
  populationProviders,
  publication,
  register,
  registerKey,
  syntheticGroup,
  temporalPublication,
  unit,
  write,
} from "@immortalis/testkit";
import { ALL_FACT_KINDS, resolveKey } from "../../packages/engine/src/owners/registry.ts";
import { must } from "../support/temporal.ts";
import { EXPECTED_FACT_KINDS } from "../support/expected-surface.ts";
import { copyPackage, manifestOf, tempDir } from "./b2-support.ts";
import { noncanonicalOpen } from "../support/p5-s2-occupancy-fixture.ts";

/** The ledger identifier that the superseded S2 spelling reserved, and the one BLUE named: a pre-existing Population key space. */
const LEDGER = "p5-pickup-occupancy";
const COHORT = "cohort-burden-l";
const FACET = FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY;
const BUILD = "p5-s2-legacy";

const LEGACY_KEYS = [
  populationLedgerKey(LEDGER),
  populationCloseKey(LEDGER),
  populationCohortKey(LEDGER, COHORT),
] as const;

/** The repository's own Population proof (tests/support/population.ts), with ONE ordinary reconciliation close at TP, for ledger `p5-pickup-occupancy`. */
async function seedLegacyPopulation(dir: string) {
  const campaign = await must(
    CanonicalCampaign.create(dir, {
      campaignId: FIXTURE_CAMPAIGN,
      buildId: BUILD,
      extension: POPULATION_FIXTURE_EXTENSION,
    }),
  );
  await must(campaign.establishWorld({ ...publication(1), world: fixtureWorld() }));
  await must(campaign.establishLocus({ ...publication(2), locus: fixtureLocus() }));
  await must(campaign.releasePlayerCharacter({ ...publication(3), contract: fixtureContract() }));
  await must(
    campaign.initializePcStandingInstructionLedger({
      pc_id: FIXTURE_PC_ID,
      world_id: FIXTURE_WORLD_ID,
      locus_id: FIXTURE_LOCUS_ID,
    }),
  );
  await must(
    campaign.bindPlayerCharacter({
      ...publication(4),
      pc_id: FIXTURE_PC_ID,
      world_id: FIXTURE_WORLD_ID,
      locus_id: FIXTURE_LOCUS_ID,
      insertion: fixtureInsertionFact(),
    }),
  );
  const store = campaign.store;
  await must(
    store.commit(
      syntheticGroup(
        FIXTURE_CAMPAIGN,
        SYNTH_CAUSE_OWNER,
        2,
        registerKey(LEDGER),
        register(LEDGER, [
          entryEnvelope("env-a", unit("u-5", PLACE_L, PLACE_L), at(110), LEDGER),
          exitEnvelope("env-b", "u-4", at(115), "CESSATION", LEDGER),
        ]),
        0,
      ),
    ),
  );
  const population = new PopulationAdapter(store);
  // live admission of the ORIGINAL owner paths: the Population ledger, then a Cohort of it
  await must(population.establishLedger({ ...popPublication(1), ledger: ledgerInput(LEDGER) }));
  await must(
    population.instantiateCohort({
      ...popPublication(2),
      ref: burdenCohort(COHORT, PLACE_L, LEDGER),
    }),
  );
  const coordinator = new TemporalCoordinator(
    store,
    populationProviders(),
    populationBarrierEvaluator,
  );
  await must(coordinator.establishCanonicalTime({ ...temporalPublication(1), time: POP_T0 }));
  await must(
    coordinator.registerObject({
      ...temporalPublication(2),
      object: populationTemporalObject({
        objectId: "obj-p5-legacy-close-1",
        ledgerId: LEDGER,
        lastResolvedBasis: POP_T0,
        nextBoundary: { boundary_id: "boundary-p5-legacy-close-1", at: POP_TP },
        declaration: populationReconcileDeclaration({
          ledgerId: LEDGER,
          resultId: "close-1",
          cohortIds: [COHORT],
          criteria: [],
          consequenceSources: [{ owner: SYNTH_CAUSE_OWNER, fact_key: registerKey(LEDGER) }],
        }),
      }),
    }),
  );
  // the ordinary reconciliation close: the one owner path that writes the ledger (v2), the close and the Cohort results atomically
  await must(coordinator.advance(advanceToRequest("tx-p5-legacy-close-1", POP_TP)));
  return { campaign, store };
}

/** Lawful, unrelated synthetic traffic (the criterion owner's own prefix) until the package holds a verified v2 checkpoint at revision 128. */
async function fillPastCheckpoint(store: CampaignStore): Promise<void> {
  for (let n = store.head().revision; n < 129; n++)
    await must(
      store.commit(
        syntheticGroup(
          FIXTURE_CAMPAIGN,
          SYNTH_CRITERION_OWNER,
          5000 + n,
          `synthetic-criterion/p5-s2-filler-${n}`,
          n,
          0,
        ),
      ),
    );
}

const legacyFacts = (facts: readonly OwnerFact[]) =>
  facts.filter((f) => (LEGACY_KEYS as readonly string[]).includes(f.key));

/** An open that counts the journal entries the historical verifier judges, under the same bindings `CanonicalCampaign.open` uses. */
async function openCountingPopulation(dir: string, o: { audit?: boolean } = {}) {
  const bindings = storeBindings(POPULATION_FIXTURE_EXTENSION);
  if (!bindings.ok) throw new Error("bindings");
  let calls = 0;
  const counted: WriteAdmission = {
    ...bindings.value.admission,
    verifyHistorical: (g, s, h, r) => {
      calls++;
      return bindings.value.admission.verifyHistorical!(g, s, h, r);
    },
  };
  const opened = await openFileCampaign(dir, {
    buildId: "p5-s2-legacy-counting",
    owners: bindings.value.owners,
    admission: counted,
    ...(o.audit ? { audit: true } : {}),
  });
  return { opened, calls: () => calls };
}

describe("S2 lawful legacy Population at the ledger identifier the superseded spelling reserved", () => {
  it("admits the ORIGINAL ledger, ordinary close and Cohort live through the real owner adapters, under their original owner, facet and key", async () => {
    const dir = tempDir();
    const { campaign, store } = await seedLegacyPopulation(dir);
    const facts = legacyFacts(store.listFacts());
    expect(facts.map((f) => f.key).sort()).toEqual([...LEGACY_KEYS].sort());
    for (const fact of facts) {
      expect(fact.owner, fact.key).toBe("population");
      expect(fact.facet, fact.key).toBe(FACET_POPULATION_STATE);
      // not one of them lies on the dormant surface: the reserved predicate reads the key and the facet alone
      expect(isReservedPopulationWorkshopPickupOccupancyWrite(fact), fact.key).toBe(false);
    }
    // the ledger was written by the establishment and advanced by the one reconciliation close; the close is that reconciliation's own
    expect(facts.find((f) => f.key === populationLedgerKey(LEDGER))!.version).toBe(2);
    expect(facts.find((f) => f.key === populationCloseKey(LEDGER))!.version).toBe(1);
    expect(facts.find((f) => f.key === populationCohortKey(LEDGER, COHORT))!.version).toBe(2);
    // the canonical integrity of the Population state raises nothing, and certainly not the dormant surface's fabricated-record code
    const violations = verifyCanonicalIntegrity(store);
    expect(violations).not.toContainEqual(
      expect.objectContaining({ code: "OCCUPANCY_NOT_ADMITTED" }),
    );
    expect(violations.filter((v) => v.key.startsWith("population/"))).toEqual([]);
    await campaign.close();
  });

  it("replays the whole history strictly from genesis, cold, and with the audit: the head, every fact and the journal are unchanged", async () => {
    const dir = tempDir();
    const { campaign, store } = await seedLegacyPopulation(dir);
    const head = store.head();
    const facts = store.listFacts();
    await campaign.close();
    const journal = readFileSync(join(dir, "journal.jsonl"));
    for (const audit of [false, true]) {
      const reopened = await must(
        CanonicalCampaign.open(dir, {
          buildId: "p5-s2-legacy-reopen",
          extension: POPULATION_FIXTURE_EXTENSION,
          ...(audit ? { audit: true } : {}),
        }),
      );
      expect(reopened.store.head(), `audit=${audit}`).toEqual(head);
      expect(reopened.store.listFacts(), `audit=${audit}`).toEqual(facts);
      expect(legacyFacts(reopened.store.listFacts()), `audit=${audit}`).toHaveLength(3);
      await reopened.close();
    }
    // the strict counting open judges EVERY journal entry (the three Population owner paths included) at its actual prestate and refuses none
    const counted = await openCountingPopulation(dir, { audit: true });
    if (!counted.opened.ok) throw new Error(JSON.stringify(counted.opened.error));
    expect(counted.calls()).toBe(head.journal_entries);
    expect(counted.opened.value.head()).toEqual(head);
    await counted.opened.value.close();
    expect(readFileSync(join(dir, "journal.jsonl"))).toEqual(journal);
  });

  it("opens WARM from a verified checkpoint without being forced to a strict replay, and the strict audit of the same package agrees", async () => {
    const dir = tempDir();
    const { campaign, store } = await seedLegacyPopulation(dir);
    await fillPastCheckpoint(store);
    const head = store.head();
    const facts = store.listFacts();
    await campaign.close();
    const manifest = manifestOf(dir);
    expect(manifest.head.checkpoint.revision).toBe(128);
    // the checkpoint holds the legacy Population facts at their original keys, and no reserved fact: nothing forces its audit
    expect(facts.some(isReservedPopulationWorkshopPickupOccupancyWrite)).toBe(false);
    const warm = await openCountingPopulation(copyPackage(dir));
    if (!warm.opened.ok) throw new Error(JSON.stringify(warm.opened.error));
    expect(warm.opened.value.head()).toEqual(head);
    expect(warm.opened.value.listFacts()).toEqual(facts);
    // warm: only the tail behind the checkpoint is judged, never the whole journal
    expect(warm.calls()).toBeLessThan(head.journal_entries);
    expect(warm.calls()).toBeLessThanOrEqual(head.revision - 128);
    await warm.opened.value.close();
    const strict = await openCountingPopulation(copyPackage(dir), { audit: true });
    if (!strict.opened.ok) throw new Error(JSON.stringify(strict.opened.error));
    expect(strict.calls()).toBe(head.journal_entries);
    expect(strict.opened.value.listFacts()).toEqual(facts);
    await strict.opened.value.close();
    // and the canonical reader (integrity included) opens the same checkpointed package warm
    const canonical = await must(
      CanonicalCampaign.open(copyPackage(dir), {
        buildId: "p5-s2-legacy-canonical",
        extension: POPULATION_FIXTURE_EXTENSION,
      }),
    );
    expect(canonical.store.head()).toEqual(head);
    await canonical.close();
  });

  it("still refuses the reserved occupancy key and facet in that very campaign, with no state, clock or receipt mutation", async () => {
    const dir = tempDir();
    const { campaign, store } = await seedLegacyPopulation(dir);
    const head = store.head();
    const facts = store.listFacts();
    const reserved = [
      populationWorkshopPickupOccupancyKey("p5-pc"),
      populationWorkshopPickupOccupancyKey("ledger"),
      populationWorkshopPickupOccupancyKey("close"),
      populationWorkshopPickupOccupancyKey(LEDGER),
    ];
    let n = 9000;
    for (const key of reserved) {
      const attempt = group(
        FIXTURE_CAMPAIGN,
        n++,
        [write(key, noncanonicalOpen(), { owner: "population", facet: FACET })],
        { owner: "population", facet: FACET },
      );
      expect(await store.commit(attempt), key).toMatchObject({
        ok: false,
        error: {
          code: "KEY_NOT_ADMITTED",
          message: expect.stringContaining("dormant workshop pickup occupancy surface"),
        },
      });
      expect(store.lookupReceipt(attempt.intent_id), key).toBeNull();
    }
    // the occupancy FACET on a lawful Population key is the dormant surface too: the facet alone reaches the kind
    const viaFacet = group(
      FIXTURE_CAMPAIGN,
      n,
      [
        write(populationCloseKey(LEDGER), 1, {
          owner: "population",
          facet: FACET,
          expected_version: 1,
        }),
      ],
      { owner: "population", facet: FACET },
    );
    expect(await store.commit(viaFacet)).toMatchObject({
      ok: false,
      error: { code: "KEY_NOT_ADMITTED" },
    });
    expect(store.head()).toEqual(head);
    expect(store.listFacts()).toEqual(facts);
    await campaign.close();
  });
});

describe("S2 key spaces: no registered key resolves to two kinds, and no pre-existing identifier is reserved", () => {
  const occupancyKeys = ["pc1", "p5-pc", "ledger", "close", "cohort", LEDGER, "a.b:c-d"].map(
    populationWorkshopPickupOccupancyKey,
  );
  const legacyKeys = [
    populationLedgerKey(LEDGER),
    populationCloseKey(LEDGER),
    populationCohortKey(LEDGER, "c1"),
    populationCohortKey(LEDGER, "ledger"),
    populationLedgerKey("close"),
    populationCloseKey("ledger"),
  ];
  const kindsMatching = (key: string) =>
    ALL_FACT_KINDS.filter((k) => k.keyPattern.test(key)).map((k) => k.id);

  it.each(occupancyKeys)("%s is claimed by exactly one registered kind: the occupancy", (key) => {
    expect(kindsMatching(key)).toEqual(["population_workshop_pickup_occupancy"]);
    expect(resolveKey(key)?.kind.id).toBe("population_workshop_pickup_occupancy");
  });

  it.each(legacyKeys)(
    "%s keeps its original Population kind and is not on the dormant surface",
    (key) => {
      const kinds = kindsMatching(key);
      expect(kinds).toHaveLength(1);
      expect(kinds[0]).toMatch(/^population_(ledger|close|cohort)$/u);
      expect(
        isReservedPopulationWorkshopPickupOccupancyWrite({ key, facet: FACET_POPULATION_STATE }),
      ).toBe(false);
    },
  );

  it("resolves the three Population kinds at that identifier to the three original kinds, in the original order", () => {
    expect(resolveKey(populationLedgerKey(LEDGER))?.kind.id).toBe("population_ledger");
    expect(resolveKey(populationCloseKey(LEDGER))?.kind.id).toBe("population_close");
    expect(resolveKey(populationCohortKey(LEDGER, COHORT))?.kind.id).toBe("population_cohort");
    expect(resolveKey(populationLedgerKey(LEDGER))?.ids).toEqual([LEDGER]);
  });

  it("no other registered kind's own example key lies in the reserved namespace, and the occupancy pattern matches none of them", () => {
    for (const expected of EXPECTED_FACT_KINDS) {
      if (expected.id === "population_workshop_pickup_occupancy") continue;
      expect(expected.exampleKey.startsWith("population-p5-pickup-occupancy"), expected.id).toBe(
        false,
      );
      expect(kindsMatching(expected.exampleKey), expected.id).not.toContain(
        "population_workshop_pickup_occupancy",
      );
    }
  });
});
