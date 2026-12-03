// TEST SUPPORT for WAIT-4 / ACT-2 W9a: the real post-handover PC movement rig composed, in tests only, with the B2 GM-wait custody rig.
// Nothing here is production code and nothing here changes a rule: the movement owners, PR #41's custody path, the custody API and the
// temporal kernel are the engine's. Only the evidence source is the TESTKIT-ONLY fixture admission (a distinct history identity, so its
// journals can never be mistaken for real evidence) and the synthetic extension owner that supplies the labelled-double GM-wait
// preparation fact (the same double the B2 suite uses). It is mechanism evidence (T1), never a live GM wait.
import {
  CanonicalCampaign,
  GmWaitCustody,
  LogisticsAdapter,
  TemporalCoordinator,
  fixtureCanonicalAdmission,
  type StageOwnerExtension,
} from "@immortalis/engine";
import {
  ACTOR_FIXTURE_EXTENSION,
  ACTOR_OTHER,
  ACTOR_SMITH,
  ACTOR_SWORD,
  FIXTURE_CAMPAIGN,
  SYNTH_EXTENSION,
  SYNTH_OWNER,
  T0,
  fixtureDestinationLocus,
  fixtureLocus,
  fixtureWorld,
  historyGroup,
  publication,
  syntheticSourceGroup,
  temporalPublication,
} from "@immortalis/testkit";
import {
  custodyPolicy,
  markerInput,
  prepOf,
  proofOf,
  SOURCE_KEY,
  type Rig,
} from "../integration/b2-support.ts";
import { defaultHistoryIds } from "./actor.ts";
import { activateActor, readyForHandover, wireExistingActor } from "./existing-actor.ts";
import { establishCustody } from "./pc-locus-custody.ts";
import { movementProviders, type PcMoveSeeded } from "./pc-movement.ts";
import { must } from "./temporal.ts";
import { tempDir } from "./tmp.ts";

export const FIXTURE_ADMISSION = fixtureCanonicalAdmission;

/**
 * The two disjoint test extensions composed: each owner's keys are judged by ITS OWN extension admission (the synthetic owner by the
 * synthetic key-prefix admission, the actor fixture owners by their own), so neither extension is widened and the canonical owners'
 * normal validations are untouched (the commit core still routes every canonical owner through the fixture canonical admission).
 */
export const W9A_EXTENSION: StageOwnerExtension = {
  owners: new Map([...ACTOR_FIXTURE_EXTENSION.owners, ...SYNTH_EXTENSION.owners]),
  admission: {
    check: (group, state) =>
      group.owner === SYNTH_OWNER
        ? SYNTH_EXTENSION.admission!.check(group, state)
        : ACTOR_FIXTURE_EXTENSION.admission!.check(group, state),
  },
};

export interface W9aSeeded extends PcMoveSeeded {
  readonly custody: GmWaitCustody;
  readonly rig: Pick<Rig, "proof" | "prep">;
}

const wireW9a = (campaign: CanonicalCampaign): W9aSeeded => {
  const s = wireExistingActor(campaign);
  const custody = new GmWaitCustody(campaign.store, custodyPolicy(FIXTURE_ADMISSION));
  return {
    ...s,
    coordinator: new TemporalCoordinator(campaign.store, movementProviders()),
    logistics: new LogisticsAdapter(campaign.store),
    custody,
    rig: { proof: proofOf(), prep: prepOf(campaign.store) },
  };
};

/**
 * Exactly the lawful setup of `custodiedCampaign` (existing-actor handover, PR #41 stationary custody, one established destination
 * locus), created under the composed extension and the fixture admission, plus the one synthetic preparation fact a GM-wait marker
 * names. Nothing is committed or moved yet and no wait exists.
 */
export async function w9aCampaign(dir = tempDir()): Promise<W9aSeeded> {
  const campaign = await must(
    CanonicalCampaign.create(dir, {
      campaignId: FIXTURE_CAMPAIGN,
      buildId: "w9a",
      extension: W9A_EXTENSION,
      testkitFixtureAdmission: FIXTURE_ADMISSION,
    }),
  );
  await must(campaign.establishWorld({ ...publication(1), world: fixtureWorld() }));
  await must(campaign.establishLocus({ ...publication(2), locus: fixtureLocus() }));
  let n = 1;
  for (const actor of [ACTOR_SMITH, ACTOR_SWORD, ACTOR_OTHER])
    for (const id of defaultHistoryIds(actor))
      await must(campaign.store.commit(historyGroup(FIXTURE_CAMPAIGN, n++, id)));
  const base = wireExistingActor(campaign);
  await must(base.coordinator.establishCanonicalTime({ ...temporalPublication(1), time: T0 }));
  await readyForHandover(base);
  await must(activateActor(base, 1));
  await must(establishCustody(base, 1));
  await must(campaign.establishLocus({ ...publication(900), locus: fixtureDestinationLocus() }));
  await must(campaign.store.commit(syntheticSourceGroup(FIXTURE_CAMPAIGN, 1, "source-v1", 0)));
  return wireW9a(campaign);
}

export async function reopenW9a(dir: string, buildId = "w9a-reopen"): Promise<W9aSeeded> {
  const campaign = await must(
    CanonicalCampaign.open(dir, {
      buildId,
      extension: W9A_EXTENSION,
      testkitFixtureAdmission: FIXTURE_ADMISSION,
    }),
  );
  return wireW9a(campaign);
}

export { markerInput, SOURCE_KEY };

/** The raw outcome of reopening a package under the same fixture policy (a forged package is expected to be refused, not thrown). */
export const openW9a = (dir: string, buildId = "w9a-forged-open") =>
  CanonicalCampaign.open(dir, {
    buildId,
    extension: W9A_EXTENSION,
    testkitFixtureAdmission: FIXTURE_ADMISSION,
  });
