// TEST SUPPORT for OFFICE-1. The campaign is the shipped one: `establish-locality`, canonical time, `establish-timed-governance`
// (the office, its scope binding, its rule and the rule's sunset), then a bound player character. The act file is what an operator
// would write; the scripted console only types the challenge the service printed.
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect } from "vitest";
import { changeOffice, officeStatus, type ChangeOfficeParams } from "@immortalis/operator";
import { scriptedTerminal, type Reply } from "./operator.ts";
import {
  INSTITUTION_ID,
  LOCALITY_CAMPAIGN,
  OFFICE_ID,
  T_AFTER,
  addGovernance,
  advanceTo,
  bindPlayer,
  governanceDoc,
  openWitness,
  timedCampaign,
  writeGovernance,
} from "./initial-timed-governance.ts";
import type { LocalityDirs } from "./locality.ts";
import { tempDir } from "./tmp.ts";

export const NEXT_HOLDER = "holder-ref-warden-next";
export const THIRD_HOLDER = "holder-ref-warden-third";

/** A campaign in play: the governed office established before play, then a player character bound. */
export async function officeCampaign(
  officeOver: Record<string, unknown> = {},
): Promise<LocalityDirs> {
  const dirs = await timedCampaign();
  const doc = governanceDoc();
  Object.assign(doc.office, officeOver);
  const { result } = await addGovernance(dirs, writeGovernance(doc));
  expect(result.status, JSON.stringify(result)).toBe("GOVERNANCE_READY");
  await bindPlayer(dirs);
  return dirs;
}

export type ActDoc = Record<string, unknown> & { kind: string };
const act = (kind: string, over: Record<string, unknown>): ActDoc => ({
  kind,
  institution_id: INSTITUTION_ID,
  office_id: OFFICE_ID,
  statement: `the warden's seat: ${kind}`,
  relies_on: ["succession_rule"],
  ruling: `ruled lawful under the moot's own order (${kind})`,
  ...over,
});
export const vacate = (over: Record<string, unknown> = {}) =>
  act("VACATE", { relies_on: ["removal_rule"], ...over });
export const appoint = (holder_ref = NEXT_HOLDER, over: Record<string, unknown> = {}) =>
  act("APPOINT", { holder_ref, relies_on: ["selection_rule"], ...over });
export const replace = (holder_ref = THIRD_HOLDER, over: Record<string, unknown> = {}) =>
  act("REPLACE", { holder_ref, ...over });

export function writeAct(doc: ActDoc, mode = 0o600): string {
  const file = join(tempDir("immortalis-office-"), "office.json");
  writeFileSync(
    file,
    JSON.stringify({ format: "immortalis-office-act", format_version: 1, act: doc }),
  );
  chmodSync(file, mode);
  return file;
}

export async function runChange(
  dirs: LocalityDirs,
  file: string,
  replies: Reply[] = ["confirm"],
  over: Partial<ChangeOfficeParams> = {},
) {
  const terminal = scriptedTerminal(...replies);
  const result = await changeOffice({
    campaignDir: dirs.campaignDir,
    campaignId: LOCALITY_CAMPAIGN,
    operatorDir: dirs.operatorDir,
    officeFile: file,
    terminal,
    ...over,
  });
  return { result, terminal, shown: terminal.said.join("\n") };
}

export async function changed(dirs: LocalityDirs, doc: ActDoc) {
  const run = await runChange(dirs, writeAct(doc));
  expect(run.result.status, JSON.stringify(run.result)).toBe("OFFICE_CHANGED");
  return run;
}

export const status = (dirs: LocalityDirs, institutionId = INSTITUTION_ID, officeId = OFFICE_ID) =>
  officeStatus({
    campaignDir: dirs.campaignDir,
    campaignId: LOCALITY_CAMPAIGN,
    operatorDir: dirs.operatorDir,
    institutionId,
    officeId,
  });

export const journalOf = (dirs: LocalityDirs): Buffer =>
  readFileSync(join(dirs.campaignDir, "journal.jsonl"));

/** Advances past the rule's sunset through the existing Temporal route with GIP's own provider. */
export async function passSunset(dirs: LocalityDirs, id = "office-sunset"): Promise<void> {
  const w = await openWitness(dirs.campaignDir);
  try {
    const r = await w.coordinator.advance(advanceTo(id, T_AFTER));
    expect(r.ok, JSON.stringify(r)).toBe(true);
  } finally {
    await w.campaign.close();
  }
}
