// OFFICE-2a acceptance case 14: founding in a campaign with a sealed freight opening. The warning comes before the first write,
// with a new institution and with an existing one; declined, nothing is written and the seal's next step still succeeds.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  fixtureContract,
  fixtureInsertionFact,
  freightPublication as pub,
  quarryWorksFixture,
} from "@immortalis/testkit";
import {
  admitService,
  admitServiceBasis,
  createFreightCampaign,
  foundationThroughFixation,
  reopenFreightCampaign,
  type Freight,
} from "../support/freight.ts";
import type { LocalityDirs } from "../support/locality.ts";
import { runChange, writeAct } from "../support/office-change.ts";
import { found, noOfficeCampaign } from "../support/office-found.ts";
import { must } from "../support/temporal.ts";

const WARNING =
  "This campaign has a sealed freight opening. Its commands are already closed because a player character is bound. This change also ends the seal's remaining legal steps for good.";

let dir: string;
let f: Freight;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "imm-office-found-freight-"));
  f = await createFreightCampaign(join(dir, "campaign"), quarryWorksFixture());
});
afterEach(async () => {
  await f.campaign.close();
  await rm(dir, { recursive: true, force: true });
});

async function bindCharacter(): Promise<void> {
  const { campaign } = f;
  const pc_id = "pc-ashfall-1";
  const where = { world_id: f.fx.worldId, locus_id: f.fx.originLocusId };
  await must(
    campaign.releasePlayerCharacter({
      ...pub("office-pc", 1),
      contract: fixtureContract({ pc_id }),
    }),
  );
  await must(campaign.initializePcStandingInstructionLedger({ pc_id, ...where }));
  await must(
    campaign.bindPlayerCharacter({
      ...pub("office-pc", 2),
      pc_id,
      ...where,
      insertion: fixtureInsertionFact(),
    }),
  );
}

async function offered(institution: "new" | "existing", reply: "confirm" | "decline") {
  const head = f.campaign.store.head();
  await f.campaign.close();
  const file = writeAct(
    found(
      institution === "new"
        ? { office_id: "office-new" }
        : { institution_id: f.fx.office.institution_id, identity_label: undefined },
    ),
  );
  const dirs = { campaignDir: f.dir, operatorDir: join(dir, "operator-state") } as LocalityDirs;
  const run = await runChange(dirs, file, [reply], { campaignId: f.fx.campaignId });
  f = await reopenFreightCampaign(f);
  return { run, before: head, after: f.campaign.store.head() };
}

describe("case 14: founding where a freight opening is sealed", () => {
  it.each(["new", "existing"] as const)(
    "with a %s institution the screen warns first, and declining leaves the seal's next step",
    async (institution) => {
      const ref = await foundationThroughFixation(f);
      await bindCharacter();
      const { run, before, after } = await offered(institution, "decline");
      expect(run.result.status, JSON.stringify(run.result)).toBe("DECLINED");
      expect(run.shown).toContain(WARNING);
      expect(after).toEqual(before);
      await admitServiceBasis(f);
      await admitService(f, ref);
    },
  );

  it.each(["new", "existing"] as const)(
    "with a %s institution it goes ahead once confirmed, and the campaign reopens",
    async (institution) => {
      await foundationThroughFixation(f);
      await bindCharacter();
      const { run } = await offered(institution, "confirm");
      expect(run.result.status, JSON.stringify(run.result)).toBe("OFFICE_CHANGED");
      expect(run.shown).toContain(WARNING);
      expect(f.campaign.verify()).toEqual([]);
    },
  );

  it("says nothing of a seal where there is none", async () => {
    const dirs = await noOfficeCampaign();
    const run = await runChange(dirs, writeAct(found()), ["decline"]);
    expect(run.result.status).toBe("DECLINED");
    expect(run.shown).not.toContain("sealed freight");
  });
});
