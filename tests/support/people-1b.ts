import { populationReconcileDeclaration, populationTemporalObject } from "@immortalis/engine";
import {
  COHORT_BURDEN_L,
  LEDGER_MAIN,
  POP_TP,
  SYNTH_CAUSE_OWNER,
  advanceToRequest,
  at,
  cohortCarrier,
  economyPublication,
  exitEnvelope,
  issueInput,
  registerKey,
  temporalPublication,
} from "@immortalis/testkit";
import { commitRegister, seededPopulationCampaign } from "./population.ts";
import { must } from "./temporal.ts";

export const STALE_DEMAND_ID = "people-1b-stale-cohort-demand";

export const staleCohortDemand = () => ({
  ...economyPublication(50),
  demand: issueInput(STALE_DEMAND_ID, { carrier: cohortCarrier(COHORT_BURDEN_L) }),
});

/** A genuine reconciliation advances only the ledger, leaving an unengaged Cohort on its earlier close. */
export async function seedStaleCohort(dir: string, cohortIds: readonly string[] = []) {
  const seed = await seededPopulationCampaign(dir, { buildId: "people-1b-predecessor" });
  await must(seed.coordinator.advance(advanceToRequest("people-1b-compose", POP_TP)));
  const cut = at(140);
  await commitRegister(
    seed.campaign.store,
    50,
    ["u-1", "u-3", "u-5"].map((id) =>
      exitEnvelope("people-1b-exit-" + id, id, at(130), "REVERSIBLE_MEMBERSHIP_EXIT"),
    ),
  );
  const object = populationTemporalObject({
    objectId: "people-1b-ledger-only",
    ledgerId: LEDGER_MAIN,
    lastResolvedBasis: POP_TP,
    nextBoundary: { boundary_id: "people-1b-ledger-only-boundary", at: cut },
    declaration: populationReconcileDeclaration({
      ledgerId: LEDGER_MAIN,
      resultId: "people-1b-ledger-only",
      cohortIds,
      criteria: [],
      consequenceSources: [{ owner: SYNTH_CAUSE_OWNER, fact_key: registerKey(LEDGER_MAIN) }],
    }),
  });
  await must(seed.coordinator.registerObject({ ...temporalPublication(50), object }));
  await must(seed.coordinator.advance(advanceToRequest("people-1b-advance", cut)));
  return seed;
}
