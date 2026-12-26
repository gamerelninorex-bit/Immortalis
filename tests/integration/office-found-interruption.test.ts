// OFFICE-2a acceptance case 8 and the order's retry fix: a founding cut before or after every file operation, or with its reply
// lost, converges when the same file is presented again; and one intent published differently is a conflict, not a read-back.
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { gipInstitutionIdentityKey, gipOfficeAuthorityLocusKey } from "@immortalis/contracts";
import { StageProviderRegistry, TemporalCoordinator, nodeFs } from "@immortalis/engine";
import { instrumentFs } from "@immortalis/testkit";
import {
  HOLDER_REF_A,
  HOLDER_REF_B,
  INSTITUTION_COURT,
  OFFICE_MAGISTRATE,
  at,
  gipPublication,
  temporalPublication,
} from "@immortalis/testkit";
import { establishInstitution, seededGipCampaign, type GipSeeded } from "../support/gip.ts";
import {
  INSTITUTION_ID,
  LOCALITY_CAMPAIGN,
  OFFICE_ID,
  freshDirs,
  headOf,
  openOrdinary,
} from "../support/initial-timed-governance.ts";
import type { LocalityDirs } from "../support/locality.ts";
import { journalOf, runChange, writeAct } from "../support/office-change.ts";
import { found, noOfficeCampaign } from "../support/office-found.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

const copy = (start: LocalityDirs): LocalityDirs => {
  const dirs = freshDirs();
  for (const [from, to] of [
    [start.campaignDir, dirs.campaignDir],
    [start.operatorDir, dirs.operatorDir],
  ] as const) {
    cpSync(from, to, { recursive: true, preserveTimestamps: true });
    chmodSync(to, 0o700);
  }
  return dirs;
};

/** How far a founding got: nothing, the institution alone, or the office too. A reopen must find the campaign sound. */
async function reached(dirs: LocalityDirs): Promise<"nothing" | "institution" | "office"> {
  const c = await openOrdinary(dirs.campaignDir);
  try {
    expect(c.verify()).toEqual([]);
    if (c.store.getFact(gipOfficeAuthorityLocusKey(INSTITUTION_ID, OFFICE_ID))) return "office";
    return c.store.getFact(gipInstitutionIdentityKey(INSTITUTION_ID)) ? "institution" : "nothing";
  } finally {
    await c.close();
  }
}

describe("case 8: a founding cut at any file operation", () => {
  it("the same file converges on the uninterrupted campaign from every point, and records nothing twice", async () => {
    const start = await noOfficeCampaign();
    const file = writeAct(found());
    const whole = instrumentFs(nodeFs);
    const reference = copy(start);
    expect(
      (await runChange(reference, file, ["confirm"], { campaignFs: whole.fs })).result.status,
    ).toBe("OFFICE_CHANGED");
    const expected = await headOf(reference.campaignDir);
    const seen = new Set<string>();
    const left = new Set<string>();
    for (let failAt = 1; failAt <= whole.count(); failAt++)
      for (const when of ["before", "after"] as const) {
        const dirs = copy(start);
        const cut = instrumentFs(nodeFs, { failAt, when });
        seen.add((await runChange(dirs, file, ["confirm"], { campaignFs: cut.fs })).result.status);
        const lock = join(dirs.campaignDir, "LOCK");
        // provably no running process
        const pid = spawnSync(process.execPath, ["-e", ""]).pid;
        if (existsSync(lock))
          writeFileSync(lock, `${JSON.stringify({ pid, campaign_id: LOCALITY_CAMPAIGN })}\n`);
        const again = await runChange(dirs, file, ["confirm"], { reclaimStaleLock: true });
        expect(again.result.status, `${failAt} ${when}`).toBe("OFFICE_CHANGED");
        expect(await headOf(dirs.campaignDir), `${failAt} ${when}`).toEqual(expected);
        // what the cut run had left, read from a second copy of the same cut with its dead lock removed
        const probe = copy(start);
        const same = instrumentFs(nodeFs, { failAt, when });
        await runChange(probe, file, ["confirm"], { campaignFs: same.fs });
        rmSync(join(probe.campaignDir, "LOCK"), { force: true });
        left.add(await reached(probe));
      }
    expect([...left].sort()).toEqual(["institution", "nothing", "office"]);
    expect(seen.has("OFFICE_OUTCOME_UNKNOWN")).toBe(true);
    const bytes = journalOf(reference);
    const third = await runChange(reference, file, []);
    expect(third.result.status).toBe("OFFICE_CHANGED");
    expect(JSON.stringify(third.result)).toContain("recorded nothing");
    expect(journalOf(reference).equals(bytes)).toBe(true);
  }, 400_000);
});

async function courtWithoutOffice(): Promise<GipSeeded & { dir: string }> {
  const dir = tempDir();
  const s = await seededGipCampaign(dir);
  const time = new TemporalCoordinator(s.campaign.store, new StageProviderRegistry());
  await must(time.establishCanonicalTime({ ...temporalPublication(1), time: at(100) }));
  await establishInstitution(s, 10);
  return { ...s, dir };
}

const founding = {
  kind: "FOUND",
  institution_id: INSTITUTION_COURT,
  office_id: OFFICE_MAGISTRATE,
  competence_scope: "Hearing quarrels.",
  holder_ref: HOLDER_REF_A,
  statement: "a magistrate is set up",
  ruling: "ruled",
};
const replacing = {
  kind: "REPLACE",
  institution_id: INSTITUTION_COURT,
  office_id: OFFICE_MAGISTRATE,
  holder_ref: HOLDER_REF_B,
  statement: "another takes the seat",
  relies_on: [],
  ruling: "ruled",
};

describe("order addition 2: one intent published differently is a conflict", () => {
  it.each(["group_id", "cause", "basis", "secrecy"] as const)(
    "a founding presented again with a changed %s",
    async (field) => {
      const s = await courtWithoutOffice();
      const publication = gipPublication(20);
      await must(s.gip.changeOfficeHolder({ ...publication, act: founding }));
      const bytes = journalOf({ campaignDir: s.dir } as LocalityDirs);
      await must(s.gip.changeOfficeHolder({ ...publication, act: founding }));
      const again = await s.gip.changeOfficeHolder({
        ...publication,
        [field]: "another",
        act: founding,
      });
      expect(again.ok ? "committed" : again.error.code).toBe("INTENT_CONFLICT");
      expect(journalOf({ campaignDir: s.dir } as LocalityDirs).equals(bytes)).toBe(true);
      await s.campaign.close();
    },
  );

  it.each(["group_id", "cause", "basis"] as const)(
    "a holder change presented again with a changed %s",
    async (field) => {
      const s = await courtWithoutOffice();
      await must(s.gip.changeOfficeHolder({ ...gipPublication(20), act: founding }));
      const publication = gipPublication(21);
      await must(s.gip.changeOfficeHolder({ ...publication, act: replacing }));
      const bytes = journalOf({ campaignDir: s.dir } as LocalityDirs);
      const again = await s.gip.changeOfficeHolder({
        ...publication,
        [field]: "another",
        act: replacing,
      });
      expect(again.ok ? "committed" : again.error.code).toBe("INTENT_CONFLICT");
      expect(journalOf({ campaignDir: s.dir } as LocalityDirs).equals(bytes)).toBe(true);
      await s.campaign.close();
    },
  );

  it("a holder change keeps the office's own secrecy, so a changed one still reads back", async () => {
    const s = await courtWithoutOffice();
    await must(s.gip.changeOfficeHolder({ ...gipPublication(20), act: founding }));
    const publication = gipPublication(21);
    await must(s.gip.changeOfficeHolder({ ...publication, act: replacing }));
    const bytes = journalOf({ campaignDir: s.dir } as LocalityDirs);
    await must(s.gip.changeOfficeHolder({ ...publication, secrecy: "another", act: replacing }));
    expect(journalOf({ campaignDir: s.dir } as LocalityDirs).equals(bytes)).toBe(true);
    await s.campaign.close();
  });
});
