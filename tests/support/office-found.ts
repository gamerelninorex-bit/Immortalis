// TEST SUPPORT for OFFICE-2a. The campaign is the shipped one with no office in it: `establish-locality`, canonical time, then a
// bound player character. The act file is what an operator would write for founding an office during play.
import { expect } from "vitest";
import { officeStatus } from "@immortalis/operator";
import {
  INSTITUTION_ID,
  LOCALITY_CAMPAIGN,
  OFFICE_ID,
  bindPlayer,
  timedCampaign,
} from "./initial-timed-governance.ts";
import type { LocalityDirs } from "./locality.ts";
import type { ActDoc } from "./office-change.ts";

export const LABEL = "The Moot of the Salt Pans";
export const FIRST_HOLDER = "holder-ref-warden-first";

/** A campaign in play with no institution and no office. */
export async function noOfficeCampaign(): Promise<LocalityDirs> {
  const dirs = await timedCampaign();
  await bindPlayer(dirs);
  return dirs;
}

/** A FOUND act. A field given as undefined is left out of the file. */
export const found = (over: Record<string, unknown> = {}): ActDoc => ({
  kind: "FOUND",
  institution_id: INSTITUTION_ID,
  identity_label: LABEL,
  office_id: OFFICE_ID,
  competence_scope: "Allotment of the pans and the keeping of the tide-tally.",
  powers: ["Assign a pan to a household for a season."],
  duties: ["Keep the tide-tally."],
  selection_rule: "Chosen by the moot at midsummer.",
  succession_rule: "The moot names a successor when the seat falls empty.",
  removal_rule: "Removable by the moot.",
  holder_ref: FIRST_HOLDER,
  statement: "The moot sets up a warden of the pans.",
  ruling: "ruled: the moot may set up this office",
  ...over,
});

export async function officeList(dirs: LocalityDirs): Promise<string> {
  const result = await officeStatus({
    campaignDir: dirs.campaignDir,
    campaignId: LOCALITY_CAMPAIGN,
    operatorDir: dirs.operatorDir,
  });
  expect(result.status, JSON.stringify(result)).toBe("OFFICE_LIST");
  return JSON.stringify(result);
}
