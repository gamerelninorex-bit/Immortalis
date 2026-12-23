import type { AssemblyRuling, Publication } from "@immortalis/contracts";
import {
  CanonicalCampaign,
  MilitaryFormationAdapter,
  PopulationAdapter,
  PopulationCommitmentAdapter,
  StageProviderRegistry,
  TemporalCoordinator,
  populationBarrierEvaluator,
  populationReconcileDeclaration,
  populationStageProvider,
  populationTemporalObject,
  type CampaignStore,
  type FormationStatement,
} from "@immortalis/engine";
import {
  FIXTURE_CAMPAIGN,
  LEDGER_MAIN,
  PLACE_L,
  POP_T0,
  POP_TP,
  advanceToRequest,
  fixtureLocus,
  fixtureWorld,
  ledgerInput,
  popPublication,
  publication,
  temporalPublication,
  unit,
} from "@immortalis/testkit";
import { must } from "./temporal.ts";

/** SYNTHETIC identities and statements for the FORCE-1a proofs; none is canon. */
export const RULING: AssemblyRuling = {
  statement: "These people assemble at the ford.",
  authority: { role: "role.gm", permission: "permission.rule.adjudicate" },
};

export const forcePublication = (name: string): Publication => ({
  group_id: `force-group-${name}`,
  intent_id: `force-intent-${name}`,
  cause: `force-cause-${name}`,
  basis: "force-fixture-basis",
  secrecy: "force-fixture-secrecy",
});

export const statementOf = (formation_id: string): FormationStatement => ({
  formation_id,
  command_mechanism: "An elder is followed by consent.",
  purpose: "Watch the ford.",
});

export const claimOf = (formation_id: string, unit_ids: string[], ledger_id = LEDGER_MAIN) => ({
  ledger_id,
  formation_id,
  unit_ids,
  ruling: RULING,
});

export const owners = (store: CampaignStore) => ({
  population: new PopulationCommitmentAdapter(store),
  military: new MilitaryFormationAdapter(store),
});

/** Both owners' steps of one muster, in their order; the first refusal stops it. */
export async function muster(
  store: CampaignStore,
  formation_id: string,
  unit_ids: string[],
  ledger_id = LEDGER_MAIN,
) {
  const { population, military } = owners(store);
  const claimed = await population.register({
    ...forcePublication(`${formation_id}-claim`),
    claim: claimOf(formation_id, unit_ids, ledger_id),
  });
  if (!claimed.ok) return claimed;
  return military.muster({
    ...forcePublication(`${formation_id}-muster`),
    ledger_id,
    registered_by: forcePublication(`${formation_id}-claim`).group_id,
    formation: statementOf(formation_id),
  });
}

/**
 * A canonical campaign with NO fixture owner: one world, one locus, one ledger of `count` authored units, canonical time, and the ledger's
 * first ordinary close really engaged and run by the two shipped owners (the shape the operator's setup produces).
 */
export async function ordinaryCampaign(dir: string, count: number) {
  const campaign = await must(
    CanonicalCampaign.create(dir, { campaignId: FIXTURE_CAMPAIGN, buildId: "force" }),
  );
  await must(campaign.establishWorld({ ...publication(1), world: fixtureWorld() }));
  await must(campaign.establishLocus({ ...publication(2), locus: fixtureLocus() }));
  const units = Array.from({ length: count }, (_, i) =>
    unit(`p-${String(i).padStart(6, "0")}`, PLACE_L, PLACE_L),
  );
  await must(
    new PopulationAdapter(campaign.store).establishLedger({
      ...popPublication(1),
      ledger: ledgerInput(LEDGER_MAIN, units),
    }),
  );
  const time = new TemporalCoordinator(
    campaign.store,
    new StageProviderRegistry([populationStageProvider]),
    populationBarrierEvaluator,
  );
  await must(time.establishCanonicalTime({ ...temporalPublication(1), time: POP_T0 }));
  await must(
    time.registerObject({
      ...temporalPublication(2),
      object: populationTemporalObject({
        objectId: "first-close",
        ledgerId: LEDGER_MAIN,
        lastResolvedBasis: POP_T0,
        nextBoundary: { boundary_id: "first-close-boundary", at: POP_TP },
        declaration: populationReconcileDeclaration({
          ledgerId: LEDGER_MAIN,
          resultId: "first-ordinary-close",
          cohortIds: [],
          criteria: [],
          consequenceSources: [],
        }),
      }),
    }),
  );
  await must(time.advance(advanceToRequest("tx-first-close", POP_TP)));
  return { campaign, unitIds: units.map((u) => u.unit_id) };
}
