// OFFICE-1 acceptance case 10 (D9): the warning appears when the campaign holds a seal; a delivery already under way still arrives
// after the office changes; a fixed request can still be withdrawn and closed at engine level. A change needs a bound character
// (T4), so both engine cases run with one bound. The warning is owed for a seal anywhere in the campaign, so one case seals in one
// world and binds the character in another.
import { writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { OfficeAct } from "@immortalis/contracts";
import { changeOffice } from "@immortalis/operator";
import {
  fixtureContract,
  fixtureInsertionFact,
  fixtureLocus,
  fixtureWorld,
  freightPublication as pub,
  quarryWorksFixture,
} from "@immortalis/testkit";
import {
  advanceTo,
  createFreightCampaign,
  deliveryBoundary,
  foundationThroughFixation,
  reopenFreightCampaign,
  throughDispatch,
  type Freight,
} from "../support/freight.ts";
import { scriptedTerminal } from "../support/operator.ts";
import { must } from "../support/temporal.ts";

const WARNING =
  "This campaign has a sealed freight opening. Its commands are already closed because a player character is bound. This change also ends the seal's remaining legal steps for good.";

let dir: string;
let f: Freight;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "imm-office-freight-"));
  f = await createFreightCampaign(join(dir, "campaign"), quarryWorksFixture());
});
afterEach(async () => {
  await f.campaign.close();
  await rm(dir, { recursive: true, force: true });
});

async function bindCharacter(
  at = { world_id: f.fx.worldId, locus_id: f.fx.originLocusId },
): Promise<void> {
  const { campaign } = f;
  const pc_id = "pc-ashfall-1";
  await must(
    campaign.releasePlayerCharacter({
      ...pub("office-pc", 1),
      contract: fixtureContract({ pc_id }),
    }),
  );
  await must(campaign.initializePcStandingInstructionLedger({ pc_id, ...at }));
  await must(
    campaign.bindPlayerCharacter({
      ...pub("office-pc", 2),
      pc_id,
      ...at,
      insertion: fixtureInsertionFact(),
    }),
  );
}
const act = (): OfficeAct => ({
  kind: "REPLACE",
  institution_id: f.fx.office.institution_id,
  office_id: f.fx.office.office_id,
  statement: "the office passed on",
  relies_on: ["succession_rule"],
  ruling: "ruled under the office's own order",
  holder_ref: "holder-ref-next",
});
const change = () => must(f.gip.changeOfficeHolder({ ...pub("office", 1), act: act() }));

describe("case 10: a sealed freight opening", () => {
  /** Offers the act to the shipped command, declines, and returns what the screen said. */
  async function declined(): Promise<string> {
    const head = f.campaign.store.head();
    await f.campaign.close();
    const officeFile = join(dir, "office.json");
    writeFileSync(
      officeFile,
      JSON.stringify({ format: "immortalis-office-act", format_version: 1, act: act() }),
      { mode: 0o600 },
    );
    const terminal = scriptedTerminal("decline");
    const result = await changeOffice({
      campaignDir: f.dir,
      campaignId: f.fx.campaignId,
      operatorDir: join(dir, "operator-state"),
      officeFile,
      terminal,
    });
    expect(result.status, JSON.stringify(result)).toBe("DECLINED");
    f = await reopenFreightCampaign(f);
    expect(f.campaign.store.head()).toEqual(head);
    return terminal.said.join("\n");
  }

  it("the screen carries the D9 warning, and declining writes nothing", async () => {
    await foundationThroughFixation(f);
    await bindCharacter();
    expect(await declined()).toContain(WARNING);
  });

  it("the warning shows when the seal is in one world and the character in another", async () => {
    await foundationThroughFixation(f);
    const at = { world_id: "world-second", locus_id: "locus-second" };
    await must(
      f.campaign.establishWorld({
        ...pub("second-world", 1),
        world: fixtureWorld({ world_id: at.world_id }),
      }),
    );
    await must(
      f.campaign.establishLocus({
        ...pub("second-locus", 1),
        locus: fixtureLocus({
          locus_id: at.locus_id,
          world: { fact_key: `world/${at.world_id}/profile`, entity_id: at.world_id },
        }),
      }),
    );
    expect(at.world_id).not.toBe(f.fx.worldId);
    await bindCharacter(at);
    expect(await declined()).toContain(WARNING);
  });

  it("a delivery already under way still arrives after the office changes, and the campaign reopens", async () => {
    const ref = await throughDispatch(f);
    await bindCharacter();
    await change();
    await must(advanceTo(f, "tx-deliver", deliveryBoundary(f)));
    expect(f.economy.receipt(ref)!.value.received).toEqual({
      amount: f.fx.expected.required,
      unit: f.fx.expected.unit,
    });
    f = await reopenFreightCampaign(f);
    expect(f.campaign.verify()).toEqual([]);
  });

  it("a fixed request is still withdrawn and closed at engine level after the change", async () => {
    const ref = await foundationThroughFixation(f);
    await bindCharacter();
    await change();
    const request = { request: { request_ref: ref } };
    await must(f.economy.admitWithdrawal({ ...pub("w", 1), ...request }));
    await must(f.economy.closeWithdrawnRequest({ ...pub("c", 1), ...request }));
    expect(f.economy.allocation(ref)!.value.state.status).toBe("terminal");
    f = await reopenFreightCampaign(f);
    expect(f.campaign.verify()).toEqual([]);
  });
});
