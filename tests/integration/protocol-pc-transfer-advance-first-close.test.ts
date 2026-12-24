// FORCE-1a, repairs round 3 (independent review of PR #226, finding 1). FIXTURE EVIDENCE: the custodied, handed-over character comes from the
// test support, because no shipped command makes one that can travel; the ledger, Cohort and first close are registered here through their
// real owners, in exactly the shape `establish-population` gives them. The relocation and the advance are the shipped operator commands.
//
// The stop-at-delivery advance crosses whatever is due before the delivery. A Population first close is such a thing, so the gateway must be
// able to run it: a close it cannot run would hold the clock, and the character, at that instant for good.
import { beforeAll, describe, expect, it } from "vitest";
import {
  ResolutionTransactionSchema,
  logisticsBoundaryId,
  logisticsObjectId,
  populationCloseKey,
  populationLedgerKey,
  temporalTransactionKey,
  type CanonicalTime,
} from "@immortalis/contracts";
import {
  PopulationAdapter,
  StageProviderRegistry,
  TemporalCoordinator,
  readFormation,
} from "@immortalis/engine";
import { advance, pcTargetAdvance, relocate, status } from "@immortalis/operator";
import { at } from "@immortalis/testkit";
import { COHORT_ID, LEDGER_ID, RESIDENT_IDS, T_CLOSE } from "../support/initial-population.ts";
import { PC, REQUEST_ID, authorityCensus, movementProviders } from "../support/pc-movement.ts";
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
import { must } from "../support/temporal.ts";

type Dirs = ReturnType<typeof copyCampaign>;
type Session = Awaited<ReturnType<typeof openSession>>;

let template: string;
beforeAll(async () => {
  template = await seedTemplate();
}, 180_000);

/** One process: open, act, close. Every reopen is a fresh, owner-verified session, as every shipped command's is. */
async function inSession<T>(dirs: Dirs, act: (s: Session) => T | Promise<T>): Promise<T> {
  const s = await openSession(dirs);
  try {
    expect(s.campaign.verify()).toEqual([]);
    return await act(s);
  } finally {
    await s.close();
  }
}

/** The character's campaign with one ledger, its Cohort and, when asked, a first close registered but not yet run. */
async function withFirstClose(first: CanonicalTime | null): Promise<Dirs> {
  const dirs = copyCampaign(template);
  await inSession(dirs, (s) => seedFirstClose(s.campaign.store, first));
  return dirs;
}

const run = (dirs: Dirs, command: typeof advance) =>
  inSession(dirs, (s) => command(ctxOf(s, scriptedTerminal("confirm"))));
const depart = (dirs: Dirs) => run(dirs, (ctx) => relocate(ctx, RELOCATE_INPUT));

/** What the campaign holds, read by a fresh open: the clock, the close, the character and what is still pending. */
const held = (dirs: Dirs) =>
  inSession(dirs, (s) => {
    const time = new TemporalCoordinator(s.campaign.store, new StageProviderRegistry());
    const { canonical_time, continuation } = time.state()!.value;
    const close = s.campaign.store.getFact(populationCloseKey(LEDGER_ID))?.value as
      { resolution_point: CanonicalTime } | undefined;
    return {
      time: canonical_time,
      continuation,
      close: close?.resolution_point ?? null,
      ledger_version: s.campaign.store.getFact(populationLedgerKey(LEDGER_ID))?.version,
      members: new PopulationAdapter(s.campaign.store).cohort(LEDGER_ID, COHORT_ID)?.value.result
        ?.members,
      phase: s.campaign.pcCurrentLocus(PC)?.phase,
      pending: time.boundaryIndex().entries.map((e) => e.object_id),
    };
  });
const DELIVERED = {
  time: LOG_T_DELIVERY,
  continuation: null,
  phase: "DESTINATION_COMMITTED",
  pending: [],
};
const EARNED = { ledger_version: 2, members: RESIDENT_IDS };
const CLOSE_OBJECT = `population-first-close:${LEDGER_ID}`;

describe("FIXTURE: a delivery that ends after a pending first close earns the close, crosses it and arrives", () => {
  it("across reopens, once, at each owner's own instant, and time and people are usable afterwards", async () => {
    const dirs = await withFirstClose(T_CLOSE);
    expect((await depart(dirs)).status).toBe("RELOCATION_COMMITTED");
    expect(await held(dirs)).toMatchObject({
      close: null,
      phase: "IN_TRANSFER",
      pending: [CLOSE_OBJECT, logisticsObjectId(REQUEST_ID)],
    });
    expect((await run(dirs, advance)).status).toBe("ADVANCE_COMMITTED");
    const after = await held(dirs);
    expect(after).toEqual({ ...DELIVERED, ...EARNED, close: T_CLOSE });

    await inSession(dirs, async (s) => {
      expect(authorityCensus({ campaign: s.campaign })).toMatchObject({ destination: 1, total: 1 });
      expect(status(s)).toMatchObject({ relocation: "COMMITTED", advances: ["COMMITTED"] });
      // one transaction crossed both: Population's close first, then the delivery chain
      const transactions = s.campaign.store
        .listFacts()
        .filter((f) => f.key.startsWith(temporalTransactionKey("")))
        .map((f) => ResolutionTransactionSchema.parse(f.value))
        .filter((t) => t.stages.some((x) => x.stage.owner_operation.owner === "population"));
      expect(transactions).toHaveLength(1);
      const crossed = [...transactions[0]!.boundaries_crossed]; // recorded by identifier, compared by time
      expect(crossed.sort((a, b) => a.at.value - b.at.value)).toEqual([
        { object_id: CLOSE_OBJECT, boundary_id: expect.any(String), at: T_CLOSE },
        {
          object_id: logisticsObjectId(REQUEST_ID),
          boundary_id: logisticsBoundaryId(REQUEST_ID),
          at: LOG_T_DELIVERY,
        },
      ]);
      expect(transactions[0]!.stages.map((x) => x.stage.owner_operation.owner)).toEqual([
        "population",
        "logistics",
        "world_state",
        "logistics",
      ]);
    });
    // nothing is left to run twice, time is not held, and the close opens the muster
    const before = await held(dirs);
    expect((await inSession(dirs, (s) => advance(ctxOf(s, scriptedTerminal())))).status).not.toBe(
      "ADVANCE_COMMITTED",
    );
    expect(await held(dirs)).toEqual(before);
    const onward = { target: at(LOG_T_DELIVERY.value + 30) };
    expect((await run(dirs, (ctx) => pcTargetAdvance(ctx, onward))).status).toBe(
      "PC_TARGET_ADVANCE_COMMITTED",
    );
    await inSession(dirs, async ({ campaign }) => {
      await must(muster(campaign.store, "company", ["unit-01"], LEDGER_ID));
      expect(readFormation(campaign.store, "company")).toMatchObject({ claimed: true });
    });
  }, 120_000);

  it("a delivery already stopped at the close by a gateway that could not run it finishes at the next advance", async () => {
    const dirs = await withFirstClose(T_CLOSE);
    await depart(dirs);
    // the state the reviewed head left behind: the same request, over the delivery chain's providers without Population's
    await inSession(dirs, async ({ campaign }) => {
      const stopped = await must(
        new TemporalCoordinator(campaign.store, movementProviders()).advance({
          transaction_id: "tx-without-population",
          cause: "cause-without-population",
          trigger: { kind: "player-progression-choice", ref: "ref-without-population" },
          continues: null,
          requested: {
            target: null,
            condition: {
              kind: "STOP_AFTER_BOUNDARY",
              object_id: logisticsObjectId(REQUEST_ID),
              boundary_id: logisticsBoundaryId(REQUEST_ID),
            },
          },
          context: { role: "role.player", permission: "permission.player_choice.commit" },
          publication: { basis: "fixture-basis", secrecy: "fixture-secrecy" },
        }),
      );
      expect(stopped.transaction.outcome.unresolved_dependents).not.toEqual([]);
    });
    expect(await held(dirs)).toMatchObject({ time: T_CLOSE, close: null, phase: "IN_TRANSFER" });
    expect((await run(dirs, advance)).status).toBe("ADVANCE_COMMITTED");
    expect(await held(dirs)).toEqual({ ...DELIVERED, ...EARNED, close: T_CLOSE });
  }, 120_000);

  it("a close at the delivery's own instant is earned with it; one after it stays pending for the next advance; none changes nothing", async () => {
    const same = await withFirstClose(LOG_T_DELIVERY);
    await depart(same);
    expect((await run(same, advance)).status).toBe("ADVANCE_COMMITTED");
    expect(await held(same)).toEqual({ ...DELIVERED, ...EARNED, close: LOG_T_DELIVERY });

    const later = await withFirstClose(at(LOG_T_DELIVERY.value + 40));
    await depart(later);
    expect((await run(later, advance)).status).toBe("ADVANCE_COMMITTED");
    expect(await held(later)).toMatchObject({ ...DELIVERED, close: null, pending: [CLOSE_OBJECT] });

    const none = await withFirstClose(null);
    await depart(none);
    expect((await run(none, advance)).status).toBe("ADVANCE_COMMITTED");
    expect(await held(none)).toMatchObject({ ...DELIVERED, close: null, ledger_version: 1 });
  }, 120_000);

  it("a character already placed does not stop the close: pc-target-advance earns it, and the journey then runs as usual", async () => {
    const dirs = await withFirstClose(T_CLOSE);
    const to = { target: T_CLOSE };
    expect(
      (await run(dirs, (ctx) => pcTargetAdvance(ctx, to))).status,
      "the character is stationary",
    ).toBe("PC_TARGET_ADVANCE_COMMITTED");
    expect(await held(dirs)).toMatchObject({ time: T_CLOSE, close: T_CLOSE });
    expect((await depart(dirs)).status).toBe("RELOCATION_COMMITTED");
    expect((await run(dirs, advance)).status).toBe("ADVANCE_COMMITTED");
    expect(await held(dirs)).toEqual({ ...DELIVERED, ...EARNED, close: T_CLOSE });
  }, 120_000);
});
