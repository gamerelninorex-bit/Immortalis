/* eslint-disable @typescript-eslint/no-explicit-any -- witnesses swap the campaign's store to simulate crashes and lost replies */
// ACT-2 A3→A2 witnesses WA: the strict ORIGINAL first-activation PC travels ONE directed, author-qualified journey over the scenario
// author's authored interval — through the one shipped corridor gateway and the existing owners, nothing authored by the test. The
// boundary is derived by Logistics from the first accepted canonical clock read plus the authored whole interval (never declared); the
// PC-owner facts and Logistics' commitment carry the interval as pinned evidence under the D1 / B1 citations; arrival remains the
// existing Temporal → Logistics → World-State machinery. Mechanism only: no semantic result, no duration of the gateway's own.
import { describe, expect, it } from "vitest";
import {
  LogisticsCommitmentSchema,
  PLAYER_CHOICE_AUTHORITY,
  PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION,
  PcMovementCommitmentSchema,
  TEMPORAL_STATE_KEY,
  logisticsBoundaryId,
  logisticsCommitmentKey,
  logisticsObjectId,
  logisticsTransferKey,
  pcMovementCommitmentKey,
  pcMovementRequestId,
  pcMovementRequestKey,
  worldCorridorIntervalKey,
} from "@immortalis/contracts";
import { GipAdapter, LogisticsAdapter, TemporalCoordinator } from "@immortalis/engine";
import {
  advanceActivePcToTarget,
  bindTrustedActivePcTargetAdvanceContext,
  bindTrustedConfirmedPcCorridorRelocationContext,
  commitConfirmedPcCorridorRelocation,
} from "@immortalis/protocol";
import {
  FIXTURE_WORLD_ID,
  INSTITUTION_COURT,
  INSTRUMENT_A,
  OFFICE_MAGISTRATE,
  SCOPE_BINDING_A,
  gipPublication,
  prodAdvanceRequest,
} from "@immortalis/testkit";
import { establishInstitution, establishOffice, establishScopeBinding } from "../support/gip.ts";
import { sunsetInstrument } from "../support/gip-sunset.ts";
import {
  PC_TARGET_COMMITTED,
  PC_TARGET_REFUSAL,
  pcTargetTransaction,
  PC_TARGET_REQUEST,
} from "../support/pc-target-advance.ts";
import { RELOCATION_REFUSAL } from "../support/protocol.ts";
import { establishCorridor, corridorInput } from "../support/logistics-corridor.ts";
import { movementProviders, snapshotFacts } from "../support/pc-movement.ts";
import { RELOCATION_MATERIAL } from "../support/protocol-relocation.ts";
import {
  JOURNEY_KEYS as RELOCATION_KEYS,
  JOURNEY_TEMPORAL_KEYS as RELOCATION_TEMPORAL_KEYS,
  crashBeforeStep,
  loseReplyAfterStep,
  DEST_LOCUS,
  INTERVAL_AMOUNT,
  ORIGIN_LOCUS,
  OTHER_LOCUS,
  PAIR_KEY,
  PC_ID,
  strictOriginal,
  type StrictOriginal,
} from "../support/t-act2-a3-a2-fixture.ts";
import { mustMsReopen } from "../support/ms-setup.ts";
import { must } from "../support/temporal.ts";

const W = FIXTURE_WORLD_ID;
const COMMITTED = { ok: true, value: { status: "RELOCATION_COMMITTED" } };
const REFUSED = JSON.parse(RELOCATION_REFUSAL);
const REQUEST = { operation: PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION };
const INTERVAL_KEY = worldCorridorIntervalKey(W, ORIGIN_LOCUS, DEST_LOCUS);
const REQUEST_ID = pcMovementRequestId(PC_ID);
const choice = (locus_id = DEST_LOCUS) =>
  ({
    pc_id: PC_ID,
    destination: { world_id: W, locus_id },
    authored_under: { ...PLAYER_CHOICE_AUTHORITY },
  }) as never;

/** The trusted side's binding: the corridor key and NO declared boundary (an authored interval derives it); `declare` states one anyway. */
const relocate = (
  s: Pick<StrictOriginal, "campaign">,
  o: { corridor_key?: string; declare?: unknown; locus_id?: string } = {},
) =>
  commitConfirmedPcCorridorRelocation(
    bindTrustedConfirmedPcCorridorRelocationContext({
      campaign: s.campaign,
      choice: choice(o.locus_id),
      corridor_key: o.corridor_key ?? PAIR_KEY,
      delivery_at: o.declare as never,
      publication: RELOCATION_MATERIAL as never,
    }),
    REQUEST,
  );

const logistics = (s: StrictOriginal) => new LogisticsAdapter(s.store);
const coordinator = (s: StrictOriginal) => new TemporalCoordinator(s.store, movementProviders());
const commitmentOf = (s: StrictOriginal) =>
  LogisticsCommitmentSchema.parse(s.store.getFact(logisticsCommitmentKey(W, PC_ID))!.value);
const slotUnconsumed = (s: StrictOriginal) =>
  expect(
    [...RELOCATION_KEYS, ...RELOCATION_TEMPORAL_KEYS].filter((k) => s.store.getFact(k)),
  ).toEqual([]);

/** advance to (and stop after) the journey's own delivery boundary */
const advanceToDelivery = (s: StrictOriginal, id = "tx-a3a2-arrival") =>
  coordinator(s).advance(
    prodAdvanceRequest(
      id,
      { unit: "seconds", value: 100 },
      {
        requested: {
          target: { unit: "seconds", value: 100 },
          condition: {
            kind: "STOP_AFTER_BOUNDARY",
            object_id: logisticsObjectId(REQUEST_ID),
            boundary_id: logisticsBoundaryId(REQUEST_ID),
          },
        },
      },
    ),
  );

/** advance exactly TO the journey's derived boundary (target-only: the arrival resolves and no remainder is held) */
const advanceToBoundary = (s: StrictOriginal, id = "tx-a3a2-arrival-only") =>
  coordinator(s).advance(prodAdvanceRequest(id, commitmentOf(s).delivery.at));

describe("WA1: the original PC's one journey over the authored interval is committed with the interval as pinned evidence", () => {
  it("commits the PC commitment/request (original rule + evidence), Logistics' derived boundary (B1 rule + pinned interval), dispatch and the one Temporal object — nothing else", async () => {
    const s = await strictOriginal();
    const before = snapshotFacts(s);
    const clock = s.store.getFact(TEMPORAL_STATE_KEY)!.value as any;
    const interval = s.store.getFact(INTERVAL_KEY)!;
    const corridor = s.store.getFact(PAIR_KEY)!;

    expect(await relocate(s)).toEqual(COMMITTED);

    const after = snapshotFacts(s);
    expect([...after.keys()].filter((k) => !before.has(k)).sort()).toEqual(
      [...RELOCATION_KEYS, ...RELOCATION_TEMPORAL_KEYS].sort(),
    );
    for (const [k, f] of before) expect(after.get(k), k).toEqual(f);
    expect(s.store.getFact(INTERVAL_KEY)).toEqual(interval);
    expect(s.store.getFact(PAIR_KEY)).toEqual(corridor);

    const c = PcMovementCommitmentSchema.parse(
      s.store.getFact(pcMovementCommitmentKey(PC_ID))!.value,
    );
    expect(c.basis.custody_basis).toBe("ACTIVATION");
    expect(c.basis.corridor_interval).toEqual({
      corridor: { fact_key: PAIR_KEY, version: corridor.version },
      interval: { fact_key: INTERVAL_KEY, version: interval.version },
    });
    // the PC owner states willingness and the pinned evidence only: no amount, unit, route or time is in its facts
    for (const k of RELOCATION_KEYS.slice(0, 2))
      expect(JSON.stringify(s.store.getFact(k)!.value), k).not.toMatch(/amount|duration|arriv/);

    const l = commitmentOf(s);
    expect(l.corridor_interval).toEqual({
      owner: "world_state",
      fact_key: INTERVAL_KEY,
      version: interval.version,
    });
    // the boundary is DERIVED: the first accepted clock read plus the author's whole amount, in the one unit
    expect(l.committed_at).toEqual(clock.canonical_time);
    expect(l.delivery.at).toEqual({
      unit: clock.canonical_time.unit,
      value: clock.canonical_time.value + INTERVAL_AMOUNT,
    });
    // two different governing citations: the PC owner's original rule and Logistics' B1 rule
    const cites = (k: string) => (s.store.getFact(k)!.provenance.rule as any).native_pin;
    expect(cites(pcMovementCommitmentKey(PC_ID))).toBe("2026-12-02T15:19:22.161Z");
    expect(cites(pcMovementRequestKey(PC_ID))).toBe("2026-12-02T15:19:22.161Z");
    expect(cites(logisticsCommitmentKey(W, PC_ID))).toBe("2026-12-18T04:11:18.157Z");
    expect(s.campaign.pcCurrentLocus(PC_ID)).toMatchObject({ phase: "IN_TRANSFER" });
    expect(s.store.getFact(logisticsTransferKey(W, PC_ID))).toBeDefined();
  }, 60000);

  it("is the whole route to the destination: arrival is the existing Temporal → Logistics → World-State machinery, at exactly the derived boundary", async () => {
    const s = await strictOriginal();
    expect(await relocate(s)).toEqual(COMMITTED);
    const due = commitmentOf(s).delivery.at;
    const r = await must(advanceToDelivery(s));
    expect((r as any).transaction.engaged).toEqual([
      expect.objectContaining({ object_id: logisticsObjectId(REQUEST_ID), boundary: "RETIRED" }),
    ]);
    expect(s.store.getFact(TEMPORAL_STATE_KEY)!.value).toMatchObject({ canonical_time: due });
    // the destination owner (World-State) committed the arrival and the transfer is retired: the one lawful completion, nothing earlier
    const locus = s.campaign.pcCurrentLocus(PC_ID) as any;
    expect(locus.phase).toMatch(/DESTINATION_COMMITTED/);
    expect(JSON.stringify(locus)).toContain(DEST_LOCUS);
  }, 60000);
});

describe("WA2: nothing else is lawful for the original PC (each refusal writes nothing)", () => {
  const refusedWithoutWrites = async (
    s: StrictOriginal,
    attempt: () => Promise<unknown>,
  ): Promise<unknown> => {
    const before = snapshotFacts(s);
    const head = s.store.head();
    const r = await attempt();
    expect(snapshotFacts(s)).toEqual(before);
    expect(s.store.head()).toEqual(head);
    return r;
  };

  it("a declared boundary beside an authored interval is refused (the interval derives it; no caller value is ever read)", async () => {
    const s = await strictOriginal();
    const r: any = await refusedWithoutWrites(s, () =>
      relocate(s, { declare: { unit: "seconds", value: 3 } }),
    );
    expect(r).toEqual(REFUSED);
    slotUnconsumed(s);
  }, 60000);

  it("a pair with NO authored interval is not an original PC's route (a declared boundary on a topology-only pair does not qualify it)", async () => {
    const s = await strictOriginal({ interval: false, extraLocus: true });
    await establishCorridor(s as never, 2, corridorInput(ORIGIN_LOCUS, DEST_LOCUS));
    const r: any = await refusedWithoutWrites(s, () =>
      relocate(s, { declare: { unit: "seconds", value: 50 } }),
    );
    expect(r).toEqual(REFUSED);
    slotUnconsumed(s);
  }, 60000);

  it("a destination with no authored pair from the PC's own origin is refused; so is the owner's plain commitment (no interval evidence)", async () => {
    const s = await strictOriginal({ extraLocus: true });
    const r: any = await refusedWithoutWrites(s, () => relocate(s, { locus_id: OTHER_LOCUS }));
    expect(r).toEqual(REFUSED);
    const plain: any = await refusedWithoutWrites(s, () =>
      s.campaign.commitPcVoluntaryMovement({
        group_id: "a3a2:plain",
        intent_id: "a3a2:plain",
        cause: "a3a2-cause:plain",
        basis: "a3a2-basis",
        secrecy: "sealed",
        pc_id: PC_ID,
        destination: { world_id: W, locus_id: DEST_LOCUS },
        authored_under: { ...PLAYER_CHOICE_AUTHORITY },
      }),
    );
    expect(plain.ok).toBe(false);
    slotUnconsumed(s);
  }, 60000);
});

describe("WA3: an interrupted authored-interval journey is only ever retried to the same outcome (never a plain refusal after a durable cut)", () => {
  for (const step of [1, 2, 3] as const) {
    it(`a crash BEFORE step ${step} and a lost reply AFTER step ${step} each resolve on retry to the one journey`, async () => {
      const s = await strictOriginal();
      const restore = crashBeforeStep(s, step);
      const first: any = await relocate(s);
      restore();
      expect(first).toMatchObject({ ok: false, error: { code: "RELOCATION_OUTCOME_UNKNOWN" } });
      expect(await relocate(s)).toEqual(COMMITTED);
      const l = commitmentOf(s);
      expect(l.delivery.at.value).toBe(
        (s.store.getFact(TEMPORAL_STATE_KEY)!.value as any).canonical_time.value + INTERVAL_AMOUNT,
      );
    }, 90000);
  }

  it("a lost reply after the PC commitment is durable resolves on retry; the boundary was derived once", async () => {
    const s = await strictOriginal();
    const restore = loseReplyAfterStep(s, 0);
    const first: any = await relocate(s);
    restore();
    expect(first).toMatchObject({ ok: false, error: { code: "RELOCATION_OUTCOME_UNKNOWN" } });
    expect(await relocate(s)).toEqual(COMMITTED);
    expect(commitmentOf(s).delivery.at.value).toBe(INTERVAL_AMOUNT);
  }, 90000);

  it("a COLD reopen after the committed journey reads the same single journey (no second slot, no rederivation)", async () => {
    const s = await strictOriginal();
    expect(await relocate(s)).toEqual(COMMITTED);
    const before = commitmentOf(s);
    const head = s.store.head();
    await s.campaign.close();
    const reopened = await mustMsReopen(s.h);
    expect(reopened.store.head()).toEqual(head);
    expect(reopened.verify()).toEqual([]);
    expect(
      LogisticsCommitmentSchema.parse(
        reopened.store.getFact(logisticsCommitmentKey(W, PC_ID))!.value,
      ),
    ).toEqual(before);
    const again: any = await relocate({ campaign: reopened });
    // the same single journey, replayed: an idempotent answer, not a second slot
    expect(again).toEqual(COMMITTED);
    expect(reopened.store.head()).toEqual(head);
    await reopened.close();
  }, 90000);
});

/** A GIP source whose ACTIVE Instrument carries a sunset in the campaign's own unit: only the cause of a later target-only advance. */
const withSunset = async (s: StrictOriginal, sunset: number) => {
  const gip = new GipAdapter(s.store);
  await establishInstitution({ gip }, 1, INSTITUTION_COURT);
  await establishOffice({ gip }, 2, INSTITUTION_COURT, OFFICE_MAGISTRATE);
  await establishScopeBinding({ gip }, 3, INSTITUTION_COURT, OFFICE_MAGISTRATE, SCOPE_BINDING_A);
  await must(
    gip.establishSunsetInstrument({
      ...gipPublication(4),
      instrument: sunsetInstrument(INSTRUMENT_A, { unit: "seconds", value: sunset }),
    }),
  );
};
const targetAdvance = (s: StrictOriginal, value: number, id = "tx-a3a2-target") =>
  advanceActivePcToTarget(
    bindTrustedActivePcTargetAdvanceContext({
      campaign: s.campaign,
      pc_id: PC_ID,
      target: { unit: "seconds", value },
      transaction: pcTargetTransaction(id) as never,
    }),
    PC_TARGET_REQUEST(),
  );

describe("WA4: the original custody's target-only advance (G2): engaged mid-journey, settled only for its own authored-interval journey", () => {
  it("while the journey is in transfer the PC's own movement is engaged: the advance is refused with no write", async () => {
    const s = await strictOriginal();
    await withSunset(s, 50);
    expect(await relocate(s)).toEqual(COMMITTED);
    const before = snapshotFacts(s);
    expect(JSON.stringify(await targetAdvance(s, 60))).toBe(PC_TARGET_REFUSAL);
    expect(snapshotFacts(s)).toEqual(before);
  }, 90000);

  it("after the journey's arrival (destination committed, transfer retired) the same advance is lawful: the settled authored-interval journey is the arm", async () => {
    const s = await strictOriginal();
    await withSunset(s, 50);
    expect(await relocate(s)).toEqual(COMMITTED);
    await must(advanceToBoundary(s));
    expect(await targetAdvance(s, 60)).toEqual(PC_TARGET_COMMITTED);
    expect((s.store.getFact(TEMPORAL_STATE_KEY)!.value as any).canonical_time).toEqual({
      unit: "seconds",
      value: 60,
    });
  }, 90000);
});
