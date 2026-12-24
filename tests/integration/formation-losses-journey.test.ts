// FORCE-2a — a count of the dead crossed by a player character's own journey or advance (brief revision 3, §7 case 6). FIXTURE EVIDENCE: the
// custodied, handed-over character comes from the test support, because no shipped command makes one that can travel; the ledger, Cohort,
// first close, muster, losses and count go through their real owners. The relocation and the advances are the shipped operator commands.
import { beforeAll, describe, expect, it } from "vitest";
import { populationCloseKey, populationLedgerKey, type CanonicalTime } from "@immortalis/contracts";
import { PopulationAdapter, StageProviderRegistry, TemporalCoordinator } from "@immortalis/engine";
import { advance, pcTargetAdvance, relocate } from "@immortalis/operator";
import { at } from "@immortalis/testkit";
import { COHORT_ID, LEDGER_ID, T_CLOSE } from "../support/initial-population.ts";
import { count, lose } from "../support/military-loss.ts";
import { muster, seedFirstClose } from "../support/military.ts";
import {
  LOG_T_DELIVERY,
  RELOCATE_INPUT,
  copyCampaign,
  ctxOf,
  openSession,
  scriptedTerminal,
  seedTemplate,
} from "../support/operator.ts";
import { PC } from "../support/pc-movement.ts";
import { must } from "../support/temporal.ts";

type Dirs = ReturnType<typeof copyCampaign>;
type Session = Awaited<ReturnType<typeof openSession>>;

/** One process: open, verify, act, close. */
async function inSession<T>(dirs: Dirs, act: (s: Session) => T | Promise<T>): Promise<T> {
  const s = await openSession(dirs);
  try {
    expect(s.campaign.verify()).toEqual([]);
    return await act(s);
  } finally {
    await s.close();
  }
}
const run = (dirs: Dirs, command: typeof advance) =>
  inSession(dirs, (s) => command(ctxOf(s, scriptedTerminal("confirm"))));
const depart = (dirs: Dirs) => run(dirs, (ctx) => relocate(ctx, RELOCATE_INPUT));
const goOn = (dirs: Dirs, target: CanonicalTime) =>
  run(dirs, (ctx) => pcTargetAdvance(ctx, { target }));

let template: string;
beforeAll(async () => {
  template = await seedTemplate();
}, 180_000);

/** The character's campaign, a company counted once, one of its people ruled dead, and a later count registered. */
async function withCount(due: CanonicalTime): Promise<Dirs> {
  const dirs = copyCampaign(template);
  await inSession(dirs, (s) => seedFirstClose(s.campaign.store, T_CLOSE));
  expect((await goOn(dirs, T_CLOSE)).status).toBe("PC_TARGET_ADVANCE_COMMITTED");
  await inSession(dirs, async ({ campaign: { store } }) => {
    await must(muster(store, "company", ["unit-01", "unit-02"], LEDGER_ID));
    await must(lose(store, "ford", "company", ["unit-02"]));
    await must(count(store, "count", due, LEDGER_ID));
  });
  return dirs;
}
const held = (dirs: Dirs) =>
  inSession(dirs, ({ campaign }) => {
    const { store } = campaign;
    const time = new TemporalCoordinator(store, new StageProviderRegistry());
    const { canonical_time, continuation } = time.state()!.value;
    const { units } = store.getFact(populationLedgerKey(LEDGER_ID))!.value as {
      units: { unit_id: string }[];
    };
    return {
      time: canonical_time,
      continuation,
      closes: store.getFact(populationCloseKey(LEDGER_ID))!.version,
      units: units.map((u) => u.unit_id),
      residents: new PopulationAdapter(store).cohort(LEDGER_ID, COHORT_ID)!.value.result!.members,
      phase: campaign.pcCurrentLocus(PC)?.phase,
      pending: time.boundaryIndex().entries.map((e) => e.object_id),
    };
  });

const ALIVE = {
  closes: 2,
  units: ["unit-01", "unit-03", "unit-04", "unit-05"],
  residents: ["unit-01", "unit-03"],
};
const ALL = ["unit-01", "unit-02", "unit-03", "unit-04", "unit-05"];
const ARRIVED = { time: LOG_T_DELIVERY, continuation: null, phase: "DESTINATION_COMMITTED" };

describe("case 6 (FIXTURE): a character's own time runs the count", () => {
  it("a delivery that ends after a count is due earns it on the way and arrives; at the delivery's own instant too", async () => {
    for (const due of [at(LOG_T_DELIVERY.value - 5), LOG_T_DELIVERY]) {
      const dirs = await withCount(due);
      expect((await depart(dirs)).status).toBe("RELOCATION_COMMITTED");
      expect(await held(dirs)).toMatchObject({ closes: 1, units: ALL, phase: "IN_TRANSFER" });
      expect((await run(dirs, advance)).status).toBe("ADVANCE_COMMITTED");
      expect(await held(dirs)).toEqual({ ...ARRIVED, ...ALIVE, pending: [] });
    }
  }, 120_000);

  it("one unit short runs nothing: the delivery arrives, the count stays due, and the character's next advance runs it once", async () => {
    const due = at(LOG_T_DELIVERY.value + 1);
    const dirs = await withCount(due);
    expect((await depart(dirs)).status).toBe("RELOCATION_COMMITTED");
    expect((await run(dirs, advance)).status).toBe("ADVANCE_COMMITTED");
    expect(await held(dirs)).toMatchObject({
      ...ARRIVED,
      closes: 1,
      units: ALL,
      pending: [expect.any(String)],
    });
    expect((await goOn(dirs, at(due.value + 10))).status).toBe("PC_TARGET_ADVANCE_COMMITTED");
    expect(await held(dirs)).toMatchObject({ time: at(due.value + 10), ...ALIVE, pending: [] });
  }, 120_000);
});
