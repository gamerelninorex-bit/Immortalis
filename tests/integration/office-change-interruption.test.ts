// OFFICE-1 acceptance cases 3 and 7: the rule's sunset runs with the office held, changed or vacant, also across an advance that a
// change interrupted; and a change cut before or after every file operation converges when the same file is presented again.
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  TEMPORAL_STATE_KEY,
  gipInstrumentKey,
  type GovernanceInstrument,
  type TemporalState,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  StageProviderRegistry,
  TemporalCoordinator,
  gipSunsetExpiryProvider,
  nodeFs,
} from "@immortalis/engine";
import { instrumentFs } from "@immortalis/testkit";
import {
  INSTRUMENT_ID,
  LOCALITY_CAMPAIGN,
  T_AFTER,
  advanceTo,
  freshDirs,
  headOf,
  openOrdinary,
} from "../support/initial-timed-governance.ts";
import type { LocalityDirs } from "../support/locality.ts";
import {
  appoint,
  changed,
  officeCampaign,
  passSunset,
  replace,
  runChange,
  vacate,
  writeAct,
} from "../support/office-change.ts";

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

async function read(dirs: LocalityDirs) {
  const c = await openOrdinary(dirs.campaignDir);
  try {
    expect(c.verify()).toEqual([]);
    return {
      rule: (c.store.getFact(gipInstrumentKey(INSTRUMENT_ID))!.value as GovernanceInstrument)
        .lifecycle_status,
      time: (c.store.getFact(TEMPORAL_STATE_KEY)!.value as TemporalState).canonical_time.value,
      revision: c.store.head().revision,
    };
  } finally {
    await c.close();
  }
}

describe("case 3: the sunset runs whatever the office holds", () => {
  it("expires while the office is vacant, reopens, and the office is appointed to afterwards", async () => {
    const dirs = await officeCampaign();
    await changed(dirs, vacate());
    await passSunset(dirs);
    expect((await read(dirs)).rule).toBe("expired");
    await changed(dirs, appoint());
    expect((await read(dirs)).rule).toBe("expired");
  });

  it("expires while the office is held, and it changes hands afterwards", async () => {
    const dirs = await officeCampaign();
    await passSunset(dirs);
    await changed(dirs, replace());
    expect((await read(dirs)).rule).toBe("expired");
  });

  it("an advance cut part-way, then a change, then the same advance resumed", async () => {
    const start = await officeCampaign();
    const before = await read(start);
    let found = 0;
    for (let failAt = 1; failAt < 80 && found < 2; failAt++) {
      const dirs = copy(start);
      const fs = instrumentFs(nodeFs, { failAt, when: "before" }).fs;
      const opened = await CanonicalCampaign.open(dirs.campaignDir, { fs });
      if (!opened.ok) continue;
      const coordinator = new TemporalCoordinator(
        opened.value.store,
        new StageProviderRegistry([gipSunsetExpiryProvider]),
      );
      const done = await coordinator.advance(advanceTo("tx-cut", T_AFTER)).catch(() => null);
      await opened.value.close().catch(() => undefined);
      const cut = await read(dirs);
      if (done?.ok || cut.revision === before.revision || cut.time >= T_AFTER.value) continue;
      found++;
      await changed(dirs, vacate());
      await passSunset(dirs, "tx-cut");
      expect((await read(dirs)).rule, `failAt ${failAt}`).toBe("expired");
      expect((await read(dirs)).time, `failAt ${failAt}`).toBe(T_AFTER.value);
    }
    expect(found).toBeGreaterThan(0);
  }, 180_000);
});

describe("case 7: a change cut at any file operation", () => {
  it("the same file converges on the uninterrupted campaign, before the write and after it", async () => {
    const start = await officeCampaign();
    const file = writeAct(replace());
    const whole = instrumentFs(nodeFs);
    const reference = copy(start);
    expect(
      (await runChange(reference, file, ["confirm"], { campaignFs: whole.fs })).result.status,
    ).toBe("OFFICE_CHANGED");
    const expected = await headOf(reference.campaignDir);
    const seen = new Set<string>();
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
      }
    expect(seen.has("OFFICE_OUTCOME_UNKNOWN")).toBe(true);
  }, 240_000);
});
