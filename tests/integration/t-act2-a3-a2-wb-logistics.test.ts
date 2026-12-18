/* eslint-disable @typescript-eslint/no-explicit-any -- witnesses swap the campaign's store to present hostile or failing commits */
// ACT-2 A2/B1 witnesses WB: Logistics DERIVES the delivery boundary of an interval-bearing directed pair (first accepted canonical clock
// read + the author's whole amount, one unit, checked) and cites the B1 rule; no caller-declared boundary has any representation beside
// an authored interval, and no declared-time fallback exists for such a pair. Mechanism only.
import { describe, expect, it } from "vitest";
import {
  LogisticsCommitmentSchema,
  PLAYER_CHOICE_AUTHORITY,
  PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION,
  TEMPORAL_STATE_KEY,
  logisticsCommitmentKey,
  pcMovementRequestKey,
} from "@immortalis/contracts";
import { LogisticsAdapter, TemporalCoordinator } from "@immortalis/engine";
import {
  bindTrustedConfirmedPcCorridorRelocationContext,
  commitConfirmedPcCorridorRelocation,
} from "@immortalis/protocol";
import { FIXTURE_WORLD_ID, logPublication, prodAdvanceRequest } from "@immortalis/testkit";
import {
  PC,
  commitMove,
  movementProviders,
  requestMove,
  snapshotFacts,
} from "../support/pc-movement.ts";
import { CORRIDOR_KEY, corridorCampaign } from "../support/protocol-corridor-relocation.ts";
import { RELOCATION_MATERIAL } from "../support/protocol-relocation.ts";
import { RELOCATION_REFUSAL } from "../support/protocol.ts";
import {
  DEST_LOCUS,
  INTERVAL_AMOUNT,
  JOURNEY_KEYS,
  JOURNEY_TEMPORAL_KEYS,
  PAIR_KEY,
  PC_ID,
  loseReplyAfterStep,
  strictOriginal,
  type StrictOriginal,
} from "../support/t-act2-a3-a2-fixture.ts";
import { must } from "../support/temporal.ts";

const W = FIXTURE_WORLD_ID;
const COMMITTED = { ok: true, value: { status: "RELOCATION_COMMITTED" } };
const REFUSED = JSON.parse(RELOCATION_REFUSAL);
const REQUEST = { operation: PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION };
const clockAt = (s: StrictOriginal) =>
  (s.store.getFact(TEMPORAL_STATE_KEY)!.value as any).canonical_time as {
    unit: string;
    value: number;
  };
const relocate = (s: Pick<StrictOriginal, "campaign">) =>
  commitConfirmedPcCorridorRelocation(
    bindTrustedConfirmedPcCorridorRelocationContext({
      campaign: s.campaign,
      choice: {
        pc_id: PC_ID,
        destination: { world_id: W, locus_id: DEST_LOCUS },
        authored_under: { ...PLAYER_CHOICE_AUTHORITY },
      } as never,
      corridor_key: PAIR_KEY,
      delivery_at: undefined as never,
      publication: RELOCATION_MATERIAL as never,
    }),
    REQUEST,
  );
const deliveryOf = (s: StrictOriginal) =>
  LogisticsCommitmentSchema.parse(s.store.getFact(logisticsCommitmentKey(W, PC_ID))!.value).delivery
    .at;
/** move the canonical clock with the kernel's own target-only advance */
const advanceTo = (s: StrictOriginal, value: number, id: string) =>
  must(
    new TemporalCoordinator(s.store, movementProviders()).advance(
      prodAdvanceRequest(id, { unit: "seconds", value }),
    ),
  );
/** the PC's own commitment and request, committed by the owner on the authored-interval path (the raw route a hostile caller would take) */
const pcCommitAndRequest = async (s: StrictOriginal) => {
  const pub = (n: string) => ({
    group_id: `wb:${n}`,
    intent_id: `wb:${n}`,
    cause: `wb-cause:${n}`,
    basis: "wb-basis",
    secrecy: "sealed",
  });
  await must(
    s.campaign.commitPcVoluntaryMovement({
      ...pub("commit"),
      pc_id: PC_ID,
      destination: { world_id: W, locus_id: DEST_LOCUS },
      authored_under: { ...PLAYER_CHOICE_AUTHORITY },
      authored_interval: true,
    } as never),
  );
  await must(s.campaign.establishPcMovementRequest({ ...pub("request"), pc_id: PC_ID }));
};

describe("WB1: the boundary is the first accepted clock read plus the authored whole amount", () => {
  it("at the origin instant: now + amount; the same corridor at a later instant: that later now + amount", async () => {
    const early = await strictOriginal();
    expect(await relocate(early)).toEqual(COMMITTED);
    expect(deliveryOf(early)).toEqual({ unit: "seconds", value: 0 + INTERVAL_AMOUNT });

    const late = await strictOriginal();
    await advanceTo(late, 5, "tx-wb-pre");
    expect(await relocate(late)).toEqual(COMMITTED);
    expect(deliveryOf(late)).toEqual({ unit: "seconds", value: 5 + INTERVAL_AMOUNT });
  }, 90000);

  it("a retry or reopen keeps the committed boundary: a durable commitment is never re-derived from a later clock", async () => {
    const s = await strictOriginal();
    const restore = loseReplyAfterStep(s, 2); // Logistics' commitment is durable, its reply is lost
    const first: any = await relocate(s);
    restore();
    expect(first).toMatchObject({ ok: false, error: { code: "RELOCATION_OUTCOME_UNKNOWN" } });
    const kept = deliveryOf(s);
    expect(kept).toEqual({ unit: "seconds", value: INTERVAL_AMOUNT });
    await advanceTo(s, 4, "tx-wb-later");
    expect(await relocate(s)).toEqual(COMMITTED);
    expect(deliveryOf(s)).toEqual(kept);
    expect(
      LogisticsCommitmentSchema.parse(s.store.getFact(logisticsCommitmentKey(W, PC_ID))!.value)
        .committed_at,
    ).toEqual({ unit: "seconds", value: 0 });
  }, 90000);
});

describe("WB2: no caller-declared boundary is represented beside an authored interval (raw admission, zero writes)", () => {
  it("the declared-time paths — foundation and corridor-qualified — refuse; the derived commit then succeeds exactly once", async () => {
    const s = await strictOriginal();
    await pcCommitAndRequest(s);
    const logistics = new LogisticsAdapter(s.store);
    const request_key = pcMovementRequestKey(PC_ID);
    const before = snapshotFacts(s);
    const head = s.store.head();
    const declared = { unit: "seconds", value: 3 };
    const foundation = await logistics.commitMovement({
      ...logPublication(7001),
      commit: { request_key, delivery_at: declared },
    });
    expect(foundation.ok).toBe(false);
    const qualified = await logistics.commitCorridorMovement({
      ...logPublication(7002),
      commit: { request_key, corridor_key: PAIR_KEY, delivery_at: declared },
    });
    expect(qualified.ok).toBe(false);
    expect(snapshotFacts(s)).toEqual(before);
    expect(s.store.head()).toEqual(head);
    // the owner's own derivation: an absent boundary on the corridor-qualified path
    const derived = await logistics.commitCorridorMovement({
      ...logPublication(7003),
      commit: { request_key, corridor_key: PAIR_KEY },
    });
    expect(derived.ok).toBe(true);
    expect(deliveryOf(s)).toEqual({ unit: "seconds", value: INTERVAL_AMOUNT });
  }, 90000);

  it("a topology-only corridor (post-handover PC) cannot omit its boundary: the declared one stays required there, and nothing is written", async () => {
    const s = await corridorCampaign();
    await must(commitMove(s, 1));
    await must(requestMove(s, 2));
    const before = snapshotFacts(s);
    const r = await s.logistics.commitCorridorMovement({
      ...logPublication(7004),
      commit: { request_key: pcMovementRequestKey(PC), corridor_key: CORRIDOR_KEY },
    });
    expect(r.ok).toBe(false);
    expect(snapshotFacts(s)).toEqual(before);
  }, 90000);
});

describe("WB3: after the PC-side cut is durable no non-indeterminate failure is ever reported as a plain refusal", () => {
  it("a Logistics step that fails definitively after the PC commitment/request are durable answers RELOCATION_OUTCOME_UNKNOWN, and a later retry completes", async () => {
    const s = await strictOriginal();
    const real = (s.campaign as any).store;
    (s.campaign as any).store = new Proxy(real, {
      get(target, prop) {
        if (prop === "commit")
          return async (g: any) =>
            g.writes.some((w: any) => w.key === JOURNEY_KEYS[2])
              ? { ok: false, error: { code: "VERSION_CONFLICT", message: "definitive refusal" } }
              : target.commit(g);
        const v = Reflect.get(target, prop, target);
        return typeof v === "function" ? v.bind(target) : v;
      },
    });
    const first: any = await relocate(s);
    (s.campaign as any).store = real;
    expect(first).toMatchObject({ ok: false, error: { code: "RELOCATION_OUTCOME_UNKNOWN" } });
    expect(first).not.toEqual(REFUSED);
    expect(s.store.getFact(JOURNEY_KEYS[0]!)).toBeDefined();
    expect(s.store.getFact(JOURNEY_KEYS[2]!)).toBeUndefined();
    expect(await relocate(s)).toEqual(COMMITTED);
    expect(deliveryOf(s)).toEqual({ unit: "seconds", value: INTERVAL_AMOUNT });
  }, 90000);
});

describe("WB4: a derivation that cannot be lawful is refused BEFORE the PC's one-time slot is consumed", () => {
  it("an authored amount whose sum with the clock is beyond the safe integers writes nothing", async () => {
    const s = await strictOriginal({ amount: Number.MAX_SAFE_INTEGER });
    await advanceTo(s, 5, "tx-wb-overflow");
    const before = snapshotFacts(s);
    const head = s.store.head();
    expect(await relocate(s)).toEqual(REFUSED);
    expect(snapshotFacts(s)).toEqual(before);
    expect(s.store.head()).toEqual(head);
    expect([...JOURNEY_KEYS, ...JOURNEY_TEMPORAL_KEYS].filter((k) => s.store.getFact(k))).toEqual(
      [],
    );
  }, 90000);
});
