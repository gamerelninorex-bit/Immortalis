// OFFICE-1 acceptance case 2 and section 6's first check 3: the civic steward changes hands; the sealed competence stays a record of
// the INITIAL holder, and the finished set-up cannot be run again. An unfinished civic set-up blocks the change (T4).
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CIVIC_P0_INSTITUTION_ID,
  CIVIC_P0_OFFICE_ID,
  civicInitialCompetenceKey,
  gipOfficeAuthorityLocusKey,
  type CivicInitialCompetence,
  type OfficeAct,
} from "@immortalis/contracts";
import {
  CivicP0Conductor,
  GipAdapter,
  StageProviderRegistry,
  TemporalCoordinator,
} from "@immortalis/engine";
import { at, authorCivicSources, temporalPublication } from "@immortalis/testkit";
import { civicOpening, type CivicOpening } from "../support/civic-opening.ts";
import { must } from "../support/temporal.ts";

const STEWARD: OfficeAct = {
  kind: "REPLACE",
  institution_id: CIVIC_P0_INSTITUTION_ID,
  office_id: CIVIC_P0_OFFICE_ID,
  statement: "the steward stood down",
  relies_on: ["succession_rule"],
  ruling: "ruled under the office's own order",
  holder_ref: "holder-ref-next-steward",
};
const publication = {
  group_id: "civic-office-change",
  intent_id: "civic-office-change-intent",
  cause: "civic-office-change-cause",
  basis: "civic-office-change-basis",
  secrecy: "civic-office-change-secrecy",
};

async function sourced(f: CivicOpening) {
  await f.finishOpening();
  let campaign = await f.openCampaign();
  const authored = authorCivicSources(campaign.store, f.civicSigner);
  await campaign.close();
  f.retain(authored.actor, authored.gip);
  campaign = await f.openCampaign();
  if (!campaign.store.getFact("temporal/state")) {
    const time = new TemporalCoordinator(campaign.store, new StageProviderRegistry());
    await must(time.establishCanonicalTime({ ...temporalPublication(1), time: at(100) }));
  }
  const conductorOn = (c: typeof campaign) =>
    new CivicP0Conductor(c.store, f.civicView(), {
      actor: authored.actor.envelope,
      gip: authored.gip.envelope,
    });
  return { campaign, conductorOn };
}
const competenceKey = civicInitialCompetenceKey(CIVIC_P0_INSTITUTION_ID, CIVIC_P0_OFFICE_ID);

afterEach(() => vi.restoreAllMocks());

describe("case 2: the civic steward replaced", () => {
  it("refuses while the set-up is unfinished, then reopens with competence still naming the first steward; a rerun conflicts", async () => {
    const f = await civicOpening();
    try {
      const { campaign, conductorOn } = await sourced(f);
      const conductor = () => conductorOn(campaign);
      await must(conductor().commitProfile());
      await must(conductor().stageFoundations());
      const unfinished = campaign.store.head();
      const early = await new GipAdapter(campaign.store).changeOfficeHolder({
        ...publication,
        act: STEWARD,
      });
      expect(early.ok).toBe(false);
      if (!early.ok)
        expect((early.error.details as { reason?: string }).reason).toBe("CIVIC_SETUP_UNFINISHED");
      expect(campaign.store.head()).toEqual(unfinished);

      await must(conductor().run());
      const competence = campaign.store.getFact(competenceKey)!;
      const officeKey = gipOfficeAuthorityLocusKey(CIVIC_P0_INSTITUTION_ID, CIVIC_P0_OFFICE_ID);
      const first = (campaign.store.getFact(officeKey)!.value as { holder_ref: string }).holder_ref;
      expect((competence.value as CivicInitialCompetence).actor_id).toBe(first);
      await must(
        new GipAdapter(campaign.store).changeOfficeHolder({ ...publication, act: STEWARD }),
      );
      expect(campaign.verify()).toEqual([]);
      await campaign.close();

      const again = await f.openCampaign();
      expect(again.verify()).toEqual([]);
      expect(again.store.getFact(competenceKey)).toEqual(competence);

      // first check 3: the finished set-up, run again, conflicts and writes nothing, and the campaign still opens
      const head = again.store.head();
      const rerun = await conductorOn(again).run();
      expect(rerun.ok ? "OK" : rerun.error.code).toBe("FOUNDATION_CONFLICT");
      expect(again.store.head()).toEqual(head);
      await again.close();
      const last = await f.openCampaign();
      expect(last.verify()).toEqual([]);
      await last.close();
    } finally {
      await f.host.stop();
    }
  });

  it("with competence sealed and the capability basis missing, the change is allowed; only the whole set-up then conflicts", async () => {
    const f = await civicOpening();
    try {
      const { campaign, conductorOn } = await sourced(f);
      await must(conductorOn(campaign).commitProfile());
      await must(conductorOn(campaign).stageFoundations());
      await must(conductorOn(campaign).commitCompetence());
      await must(
        new GipAdapter(campaign.store).changeOfficeHolder({ ...publication, act: STEWARD }),
      );
      const whole = await conductorOn(campaign).run();
      expect(whole.ok ? "OK" : whole.error.code).toBe("FOUNDATION_CONFLICT");
      await must(conductorOn(campaign).establishBasis());
      expect(campaign.verify()).toEqual([]);
      await campaign.close();
      const again = await f.openCampaign();
      expect(again.verify()).toEqual([]);
      await again.close();
    } finally {
      await f.host.stop();
    }
  });
});
