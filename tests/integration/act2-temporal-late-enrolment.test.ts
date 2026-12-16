import { afterEach, describe, expect, it } from "vitest";
import {
  CommitGroupSchema,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_STATE_KEY,
  gipInstrumentKey,
  gipSunsetObjectId,
  logisticsDeliveryKey,
  logisticsObjectId,
  logisticsTransferKey,
  temporalObjectKey,
  temporalTransactionAuthorityKey,
  temporalTransactionKey,
  worldEntityTransitionKey,
  type CanonicalTime,
  type CommitGroup,
} from "@immortalis/contracts";
import { GipAdapter, type CampaignStore } from "@immortalis/engine";
import { INSTRUMENT_A, gipPublication } from "@immortalis/testkit";
import {
  SUNSET_AT,
  SUNSET_LATER,
  SUNSET_MID,
  SUNSET_START,
  at,
  registrationLost,
  sunsetInstrument,
} from "../support/gip-sunset.ts";
import { establishCorridor } from "../support/logistics-corridor.ts";
import {
  gipOf,
  gipSourcedCampaign,
  lifecycleOf,
  sunsetPcCampaign,
} from "../support/pc-gip-sunset.ts";
import {
  LOG_T_DELIVERY,
  PC,
  REQUEST_ID,
  W,
  commitMove,
  reopenMovement,
  type PcMoveSeeded,
} from "../support/pc-movement.ts";
import {
  PC_TARGET_COMMITTED,
  PC_TARGET_REFUSAL,
  PC_TARGET_TX,
  PC_TARGET_UNKNOWN,
  advancePcTarget,
  pcTargetTransaction,
  stationarySunsetPcCampaign,
  trustedPcTarget,
} from "../support/pc-target-advance.ts";
import {
  ADVANCE_COMMITTED,
  ADVANCE_REFUSAL,
  ADVANCE_TX,
  ADVANCE_UNKNOWN,
  advance,
  crashWhen,
  relocatedCampaign,
  trustedAdvance,
} from "../support/protocol-advance.ts";
import {
  relocateViaCorridor,
  trustedCorridorRelocation,
} from "../support/protocol-corridor-relocation.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

const sunsetObject = gipSunsetObjectId(INSTRUMENT_A);
const transferObject = logisticsObjectId(REQUEST_ID);
const instrumentKey = gipInstrumentKey(INSTRUMENT_A);
const deliveryKey = logisticsDeliveryKey(W, PC);
const destinationKey = worldEntityTransitionKey(W, PC);
const transferKey = logisticsTransferKey(W, PC);
const sunsetPublication = gipPublication(4);
const targetTransfer = (s: PcMoveSeeded) => advance(trustedAdvance(s));
const targetStationary = (s: PcMoveSeeded) => advancePcTarget(trustedPcTarget(s));
const writes = (key: string) => (group: CommitGroup) =>
  group.writes.some((write) => write.key === key);

const opened = new Set<PcMoveSeeded>();

function track(s: PcMoveSeeded) {
  opened.add(s);
  return s;
}

afterEach(async () => {
  for (const s of opened) await s.campaign.close();
  opened.clear();
});

async function coldReopen(s: PcMoveSeeded, dir: string) {
  await s.campaign.close();
  opened.delete(s);
  const reopened = track(await reopenMovement(dir));
  expect(reopened.campaign.verify()).toEqual([]);
  return reopened;
}

function observeCommit(
  s: PcMoveSeeded,
  match: (group: CommitGroup) => boolean,
  atCut: () => Promise<void>,
) {
  const campaign: { store: CampaignStore } = s.campaign;
  const store = campaign.store;
  let calls = 0;
  let result: Awaited<ReturnType<CampaignStore["commit"]>> | undefined;
  const refusals: {
    key: string | undefined;
    group: string;
    code: string;
    message: string;
    details: unknown;
  }[] = [];
  campaign.store = new Proxy(store, {
    get(target, property) {
      if (property === "commit") {
        return async (raw: unknown) => {
          const group = CommitGroupSchema.parse(raw);
          const isCut = calls === 0 && match(group);
          if (isCut) {
            calls++;
            await atCut();
          }
          const committed = await target.commit(raw);
          if (!committed.ok) {
            refusals.push({
              key: group.writes[0]?.key,
              group: group.group_id,
              code: committed.error.code,
              message: committed.error.message,
              details: committed.error.details,
            });
          }
          if (isCut) result = committed;
          return committed;
        };
      }
      const member = Reflect.get(target, property, target);
      return typeof member === "function" ? member.bind(target) : member;
    },
  });
  return {
    restore: () => {
      campaign.store = store;
    },
    matched: () => calls,
    result: () => result,
    refusals,
  };
}

function factReceipt(s: PcMoveSeeded, key: string) {
  const store = s.campaign.store;
  const fact = store.getFact(key);
  if (!fact) return undefined;
  const { group_id, intent_id } = fact.provenance;
  const receipt = store.lookupReceipt(intent_id);
  expect(receipt).toMatchObject({ group_id, intent_id });
  return {
    version: fact.version,
    group_id,
    intent_id,
    revision: receipt!.revision,
    sha256: receipt!.group_sha256,
  };
}

function transferReceipts(s: PcMoveSeeded) {
  return {
    delivery: factReceipt(s, deliveryKey),
    custody: factReceipt(s, destinationKey),
    transfer: factReceipt(s, transferKey),
  };
}

function expectStageReceipts(s: PcMoveSeeded, tx: string, keys: readonly string[]) {
  const stages = s.coordinator.transaction(tx)!.value.stages;
  expect(stages).toHaveLength(keys.length);
  for (const key of keys) {
    const receipt = factReceipt(s, key);
    expect(receipt).toBeDefined();
    expect(stages).toContainEqual(
      expect.objectContaining({
        group_id: receipt!.group_id,
        intent_id: receipt!.intent_id,
        revision: receipt!.revision,
        group_sha256: receipt!.sha256,
      }),
    );
  }
}

function evidence(s: PcMoveSeeded, tx: string) {
  return {
    head: s.campaign.store.head(),
    clock: s.coordinator.state()!.value,
    clockFact: factReceipt(s, TEMPORAL_STATE_KEY),
    index: s.coordinator.boundaryIndex().entries,
    indexFact: factReceipt(s, TEMPORAL_BOUNDARY_INDEX_KEY),
    transferObject: factReceipt(s, temporalObjectKey(transferObject)),
    sunsetObject: factReceipt(s, temporalObjectKey(sunsetObject)),
    authority: factReceipt(s, temporalTransactionAuthorityKey(tx)),
    seal: factReceipt(s, temporalTransactionKey(tx)),
    stages: s.coordinator
      .transaction(tx)
      ?.value.stages.map(({ group_id, intent_id, revision, group_sha256 }) => ({
        group_id,
        intent_id,
        revision,
        group_sha256,
      })),
    instrument: factReceipt(s, instrumentKey),
    instrumentLifecycle: s.campaign.store.getFact(instrumentKey) ? lifecycleOf(s) : undefined,
    ownerEffects: transferReceipts(s),
    locus: s.campaign.pcCurrentLocus(PC)?.phase,
    transferStatus: s.logistics.transfer(W, PC)?.value.state.status,
  };
}

function report(name: string, details: Record<string, unknown>) {
  console.info(JSON.stringify({ witness: name, ...details }));
}

async function publishSunset(s: PcMoveSeeded, at: CanonicalTime, leavePending: boolean) {
  const input = { ...sunsetPublication, instrument: sunsetInstrument(INSTRUMENT_A, at) };
  if (leavePending) {
    const result = await new GipAdapter(
      registrationLost(s.campaign.store),
    ).establishSunsetInstrument(input);
    expect(result).toMatchObject({ ok: false, error: { code: "UNKNOWN_OUTCOME" } });
  } else {
    await must(gipOf(s).establishSunsetInstrument(input));
  }
  expect(lifecycleOf(s)).toBe("active");
  expect(
    s.coordinator.boundaryIndex().entries.some((entry) => entry.object_id === sunsetObject),
  ).toBe(!leavePending);
  return input;
}

function expectArrival(s: PcMoveSeeded, at: CanonicalTime) {
  const tx = s.coordinator.transaction(ADVANCE_TX)!.value;
  const crossedSunset = at.value <= LOG_T_DELIVERY.value;
  expect(tx.outcome).toMatchObject({
    actual_stop: LOG_T_DELIVERY,
    stop_reason: "CONDITION_SATISFIED",
    unresolved_dependents: [],
  });
  expect(tx.continues).toBeNull();
  expect(tx.boundaries_crossed.some((entry) => entry.object_id === sunsetObject)).toBe(
    crossedSunset,
  );
  expect(s.coordinator.boundaryIndex().entries.map((entry) => entry.object_id)).toEqual(
    crossedSunset ? [] : [sunsetObject],
  );
  expect(lifecycleOf(s)).toBe(crossedSunset ? "expired" : "active");
  expect(factReceipt(s, instrumentKey)?.version).toBe(crossedSunset ? 2 : 1);
  expect(s.campaign.pcCurrentLocus(PC)?.phase).toBe("DESTINATION_COMMITTED");
  expect(s.logistics.transfer(W, PC)?.value.state.status).toBe("RETIRED");
  expectStageReceipts(s, ADVANCE_TX, [
    deliveryKey,
    destinationKey,
    transferKey,
    ...(crossedSunset ? [instrumentKey] : []),
  ]);
  expect(s.campaign.verify()).toEqual([]);
}

const sunsets = [
  { label: "earlier", at: SUNSET_MID },
  { label: "equal", at: SUNSET_AT },
  { label: "later", at: SUNSET_LATER },
];
const transferCuts = [
  {
    label: "after capture",
    match: writes(temporalTransactionAuthorityKey(ADVANCE_TX)),
    authority: false,
    effects: false,
    pending: false,
  },
  {
    label: "after authority",
    match: writes(deliveryKey),
    authority: true,
    effects: false,
    pending: false,
  },
  {
    label: "before seal with registration",
    match: writes(temporalTransactionKey(ADVANCE_TX)),
    authority: true,
    effects: true,
    pending: false,
  },
  {
    label: "before seal with pending enrolment",
    match: writes(temporalTransactionKey(ADVANCE_TX)),
    authority: true,
    effects: true,
    pending: true,
  },
];

describe("T-ACT2-W1 late sunset and the original transfer choice", () => {
  it.each(sunsets)("establishes the $label registered-at-intake control", async ({ label, at }) => {
    const s = track(await sunsetPcCampaign(at));
    expect(await targetTransfer(s)).toEqual(ADVANCE_COMMITTED);
    expectArrival(s, at);
    report(`transfer control ${label}`, { final: evidence(s, ADVANCE_TX) });
  });

  for (const cut of transferCuts) {
    it.each(sunsets)(`keeps the $label sunset truthful ${cut.label}`, async ({ label, at }) => {
      const dir = tempDir();
      const s = track(await relocatedCampaign(() => gipSourcedCampaign(dir)));
      const leavePending = cut.pending;
      const crossing = at.value <= LOG_T_DELIVERY.value;
      // By this cut the seal has already captured its index write version.
      const staleIndex = cut.effects && !leavePending;
      const sealRefused = crossing || staleIndex;
      let atCut: ReturnType<typeof evidence> | undefined;
      let originalSunset: Awaited<ReturnType<typeof publishSunset>> | undefined;
      const probe = observeCommit(s, cut.match, async () => {
        atCut = evidence(s, ADVANCE_TX);
        expect(atCut.clock.canonical_time).toEqual(SUNSET_START);
        expect(atCut.authority !== undefined).toBe(cut.authority);
        expect(atCut.ownerEffects.delivery !== undefined).toBe(cut.effects);
        expect(atCut.ownerEffects.custody !== undefined).toBe(cut.effects);
        expect(atCut.transferStatus).toBe(cut.effects ? "RETIRED" : "IN_TRANSFER");
        expect(atCut.seal).toBeUndefined();
        originalSunset = await publishSunset(s, at, leavePending);
      });
      let first;
      try {
        first = await targetTransfer(s);
      } finally {
        probe.restore();
      }
      expect(probe.matched()).toBe(1);
      expect(first).toEqual(sealRefused ? ADVANCE_UNKNOWN : ADVANCE_COMMITTED);
      expect(probe.refusals).toEqual(
        sealRefused
          ? [
              expect.objectContaining({
                key: temporalTransactionKey(ADVANCE_TX),
                code: staleIndex ? "VERSION_CONFLICT" : "REFERENCE_INVALID",
                ...(staleIndex
                  ? { details: expect.objectContaining({ key: TEMPORAL_BOUNDARY_INDEX_KEY }) }
                  : {}),
              }),
            ]
          : [],
      );
      const beforeReopen = evidence(s, ADVANCE_TX);
      expect(beforeReopen.clock.canonical_time).toEqual(
        sealRefused ? SUNSET_START : LOG_T_DELIVERY,
      );
      expect(beforeReopen.seal !== undefined).toBe(!sealRefused);
      expect(beforeReopen.instrumentLifecycle).toBe("active");
      expect(beforeReopen.ownerEffects.delivery).toBeDefined();
      expect(beforeReopen.ownerEffects.custody).toBeDefined();
      expect(beforeReopen.transferStatus).toBe("RETIRED");

      const reopened = await coldReopen(s, dir);
      expect(evidence(reopened, ADVANCE_TX)).toEqual(beforeReopen);
      if (leavePending) {
        expect(await targetTransfer(reopened)).toEqual(
          crossing ? JSON.parse(ADVANCE_REFUSAL) : ADVANCE_COMMITTED,
        );
        expect(evidence(reopened, ADVANCE_TX)).toEqual(beforeReopen);
        const { instrument } = await must(
          gipOf(reopened).establishSunsetInstrument(originalSunset!),
        );
        expect(instrument.replayed).toBe(true);
        expect(factReceipt(reopened, instrumentKey)).toEqual(beforeReopen.instrument);
      }

      expect(await targetTransfer(reopened)).toEqual(ADVANCE_COMMITTED);
      expectArrival(reopened, at);
      const final = evidence(reopened, ADVANCE_TX);
      expect(final.authority).toEqual(beforeReopen.authority);
      expect(final.ownerEffects).toEqual(beforeReopen.ownerEffects);
      if (!sealRefused) expect(final.seal).toEqual(beforeReopen.seal);
      expect(await targetTransfer(reopened)).toEqual(ADVANCE_COMMITTED);
      expect(evidence(reopened, ADVANCE_TX)).toEqual(final);
      report(`transfer ${cut.label} ${label}`, {
        atCut,
        first,
        cutResult: probe.result()?.ok,
        refusals: probe.refusals,
        beforeReopen,
        final,
      });
    });
  }
});

describe("T-ACT2-W1 stage-free stationary advance", () => {
  it.each([
    { label: "at target", at: SUNSET_LATER, due: true },
    { label: "after target", at: { ...SUNSET_LATER, value: SUNSET_LATER.value + 1 }, due: false },
  ])("qualifies the original choice when a sunset registers $label", async ({ label, at, due }) => {
    const s = track(await gipSourcedCampaign());
    expect(s.coordinator.boundaryIndex().entries).toEqual([]);
    const probe = observeCommit(s, writes(temporalTransactionKey(PC_TARGET_TX)), async () => {
      expect(factReceipt(s, temporalTransactionAuthorityKey(PC_TARGET_TX))).toBeUndefined();
      await publishSunset(s, at, false);
    });
    let first;
    try {
      first = await targetStationary(s);
    } finally {
      probe.restore();
    }
    expect(probe.matched()).toBe(1);
    expect(first).toEqual(due ? PC_TARGET_UNKNOWN : PC_TARGET_COMMITTED);
    const afterCapture = evidence(s, PC_TARGET_TX);
    expect(afterCapture.seal !== undefined).toBe(!due);
    expect(afterCapture.clock.canonical_time).toEqual(due ? SUNSET_START : SUNSET_LATER);
    expect(await targetStationary(s)).toEqual(PC_TARGET_COMMITTED);
    const final = evidence(s, PC_TARGET_TX);
    expect(final.clock.canonical_time).toEqual(SUNSET_LATER);
    expect(final.instrumentLifecycle).toBe(due ? "expired" : "active");
    expect(final.instrument?.version).toBe(due ? 2 : 1);
    expectStageReceipts(s, PC_TARGET_TX, due ? [instrumentKey] : []);
    expect(final.index.map((entry) => entry.object_id)).toEqual(due ? [] : [sunsetObject]);
    expect(final.authority !== undefined).toBe(due);
    expect(s.campaign.verify()).toEqual([]);
    report(`stage-free ${label}`, { first, refusals: probe.refusals, afterCapture, final });
  });
});

describe("T-ACT2-W1 first handover relocation between owner effect and target seal", () => {
  it.each([
    { label: "without relocation", relocate: false },
    { label: "with separately confirmed relocation", relocate: true },
  ])(
    "re-presents the exact stationary choice after cold reopen $label",
    async ({ label, relocate }) => {
      const dir = tempDir();
      const s = track(await stationarySunsetPcCampaign(SUNSET_AT, "registered", dir));
      await establishCorridor(s);
      const restore = crashWhen(s, writes(temporalTransactionKey(PC_TARGET_TX)));
      try {
        expect(await targetStationary(s)).toEqual(PC_TARGET_UNKNOWN);
      } finally {
        restore();
      }
      const interrupted = evidence(s, PC_TARGET_TX);
      expect(interrupted.clock.canonical_time).toEqual(SUNSET_START);
      expect(interrupted.clock.continuation).toBeNull();
      expect(interrupted.authority).toBeDefined();
      expect(interrupted.seal).toBeUndefined();
      expect(interrupted.instrumentLifecycle).toBe("expired");
      expect(interrupted.instrument?.version).toBe(2);

      const reopened = await coldReopen(s, dir);
      expect(evidence(reopened, PC_TARGET_TX)).toEqual(interrupted);
      const observer = observeCommit(
        reopened,
        () => false,
        async () => {},
      );
      let movement;
      let replay;
      let priorReplay;
      try {
        if (relocate) {
          movement = await relocateViaCorridor(
            trustedCorridorRelocation(reopened, { delivery_at: SUNSET_MID }),
          );
        }
        priorReplay = evidence(reopened, PC_TARGET_TX);
        replay = await targetStationary(reopened);
      } finally {
        observer.restore();
      }
      const final = evidence(reopened, PC_TARGET_TX);
      expect(final.instrument).toEqual(interrupted.instrument);
      expect(final.authority).toEqual(interrupted.authority);
      if (movement?.ok) {
        expect(priorReplay!.index).toContainEqual(
          expect.objectContaining({
            object_id: transferObject,
            at: SUNSET_MID,
          }),
        );
        expect(priorReplay!.locus).toBe("IN_TRANSFER");
        expect(priorReplay!.transferStatus).toBe("IN_TRANSFER");
        expect(replay).toEqual(JSON.parse(PC_TARGET_REFUSAL));
        expect(final).toEqual(priorReplay);
        expect(final.seal).toBeUndefined();
        expect(final.clock.canonical_time).toEqual(SUNSET_START);
        const recoveredAgain = await coldReopen(reopened, dir);
        expect(await targetStationary(recoveredAgain)).toEqual(JSON.parse(PC_TARGET_REFUSAL));
        expect(evidence(recoveredAgain, PC_TARGET_TX)).toEqual(final);
      } else if (!relocate) {
        expect(replay).toEqual(PC_TARGET_COMMITTED);
        expect(final.seal).toBeDefined();
        expect(final.clock.canonical_time).toEqual(SUNSET_LATER);
        expectStageReceipts(reopened, PC_TARGET_TX, [instrumentKey]);
      } else {
        // Keep the first actual owner refusal visible if this sequence ceases to be admitted.
        expect(movement).toMatchObject({ ok: false });
        expect(final.ownerEffects.delivery).toBeUndefined();
        expect(final.ownerEffects.custody).toBeUndefined();
      }
      if (!movement?.ok) expect(reopened.campaign.verify()).toEqual([]);
      report(`stationary ${label}`, {
        interrupted,
        movement,
        priorReplay,
        replay,
        refusals: observer.refusals,
        final,
      });
    },
  );
});

// -- T-ACT2-R1 ----------------------------------------------------------------------------------------------------------------
// The two witnessed races, closed by one derived clock-version custody record. The characterization above stays: it is the retained
// witness the repair is judged against. Everything below drives the real owners and the real gateways.
const heads = (s: PcMoveSeeded) => s.campaign.store.head();
const noMovementOf = (s: PcMoveSeeded) => {
  expect(s.campaign.pcMovementCommitment(PC)).toBeUndefined();
  expect(s.campaign.pcMovementRequest(PC)).toBeUndefined();
  expect(s.logistics.commitment(W, PC)).toBeUndefined();
  expect(s.logistics.transfer(W, PC)).toBeUndefined();
  expect(s.coordinator.object(transferObject)).toBeUndefined();
};

describe("T-ACT2-R1 corridor witness: the GIP effect is committed, the original seal is not", () => {
  it("refuses same-PC raw and protocol movement before any commitment, replays the original exactly, then admits lawful movement", async () => {
    const dir = tempDir();
    const s = track(await stationarySunsetPcCampaign(SUNSET_AT, "registered", dir));
    await establishCorridor(s);
    const restore = crashWhen(s, writes(temporalTransactionKey(PC_TARGET_TX)));
    try {
      expect(await targetStationary(s)).toEqual(PC_TARGET_UNKNOWN);
    } finally {
      restore();
    }
    const interrupted = evidence(s, PC_TARGET_TX);
    expect(interrupted.instrument?.version).toBe(2);
    expect(interrupted.seal).toBeUndefined();

    // across a cold reopen the custody record is re-derived from the published journal, not remembered
    const reopened = await coldReopen(s, dir);
    expect(evidence(reopened, PC_TARGET_TX)).toEqual(interrupted);
    const before = heads(reopened);

    const raw = await commitMove(reopened, 90);
    expect(raw).toMatchObject({ ok: false, error: { code: "CUSTODY_HELD" } });
    expect(
      await relocateViaCorridor(trustedCorridorRelocation(reopened, { delivery_at: SUNSET_MID })),
    ).toEqual({
      ok: false,
      error: { code: "RELOCATION_UNAVAILABLE", message: "no relocation is available" },
    });
    expect(heads(reopened)).toEqual(before);
    noMovementOf(reopened);

    // the original transaction reuses its exact expiry receipt and seals; its exact replay writes nothing
    expect(await targetStationary(reopened)).toEqual(PC_TARGET_COMMITTED);
    const sealed = evidence(reopened, PC_TARGET_TX);
    expect(sealed.instrument).toEqual(interrupted.instrument);
    expect(sealed.authority).toEqual(interrupted.authority);
    expect(sealed.seal).toBeDefined();
    expectStageReceipts(reopened, PC_TARGET_TX, [instrumentKey]);
    const afterSeal = heads(reopened);
    expect(await targetStationary(reopened)).toEqual(PC_TARGET_COMMITTED);
    expect(heads(reopened)).toEqual(afterSeal);

    // custody ends with its lawful seal: later movement of the same PC is admitted
    const later = await relocateViaCorridor(
      trustedCorridorRelocation(reopened, {
        delivery_at: { ...SUNSET_LATER, value: SUNSET_LATER.value + 100 },
      }),
    );
    expect(later).toMatchObject({ ok: true });
    expect(reopened.campaign.verify()).toEqual([]);
    report("r1 corridor effect first", { interrupted, sealed, raw, later });
  });

  it("keeps a bare opening permanently refused once the PC moved, across reopen, and leaves a fresh request unaffected", async () => {
    const dir = tempDir();
    const s = track(await stationarySunsetPcCampaign(SUNSET_AT, "registered", dir));
    await establishCorridor(s);
    // the opening is committed and no owner effect is: the crash lands on the first stage
    const restore = crashWhen(s, writes(instrumentKey));
    try {
      expect(await targetStationary(s)).toEqual(PC_TARGET_UNKNOWN);
    } finally {
      restore();
    }
    const bare = evidence(s, PC_TARGET_TX);
    expect(bare.authority).toBeDefined();
    expect(bare.instrument?.version).toBe(1);
    expect(bare.seal).toBeUndefined();

    const reopened = await coldReopen(s, dir);
    const moved = await relocateViaCorridor(
      trustedCorridorRelocation(reopened, { delivery_at: SUNSET_MID }),
    );
    expect(moved).toMatchObject({ ok: true });
    const inFlight = heads(reopened);
    // the original choice is refused write-free: the PC's own movement is now engaged
    expect(await targetStationary(reopened)).toEqual(JSON.parse(PC_TARGET_REFUSAL));
    expect(heads(reopened)).toEqual(inFlight);

    await must(advance(trustedAdvance(reopened)));
    expect(reopened.logistics.transfer(W, PC)?.value.state.status).toBe("RETIRED");
    const settled = await coldReopen(reopened, dir);
    const afterRetirement = heads(settled);
    expect(await targetStationary(settled)).toEqual(JSON.parse(PC_TARGET_REFUSAL));
    expect(heads(settled)).toEqual(afterRetirement);
    expect(settled.campaign.verify()).toEqual([]);

    // an unaffected fresh request by the settled PC proceeds under its own identity
    const fresh = await advancePcTarget(
      trustedPcTarget(settled, {
        transaction: pcTargetTransaction("tx-r1-fresh"),
        target: at(SUNSET_LATER.value + 200),
      }),
    );
    expect(fresh).toEqual(PC_TARGET_COMMITTED);
    report("r1 corridor reverse order", { bare, moved: moved.ok, fresh });
  });
});

const otherRequest = (id: string, target: CanonicalTime) => ({
  ...(pcTargetTransaction(id) as {
    transaction_id: string;
    cause: string;
    trigger: { kind: string; ref: string };
    context: never;
    publication: { basis: string; secrecy: string };
  }),
  continues: null,
  requested: { target, condition: null },
});

describe("T-ACT2-R1 clock witness: effect committed at clock 100 / version 1", () => {
  it("refuses a distinct stage-free target and a version-only seal at the raw cut; the original exact target then seals and a different request proceeds", async () => {
    const dir = tempDir();
    const s = track(await stationarySunsetPcCampaign(SUNSET_AT, "registered", dir));
    const restore = crashWhen(s, writes(temporalTransactionKey(PC_TARGET_TX)));
    try {
      expect(await targetStationary(s)).toEqual(PC_TARGET_UNKNOWN);
    } finally {
      restore();
    }
    const interrupted = evidence(s, PC_TARGET_TX);
    expect(interrupted.clock.canonical_time).toEqual(SUNSET_START);
    expect(interrupted.instrument?.version).toBe(2);

    const reopened = await coldReopen(s, dir);
    const refused = async (id: string, target: CanonicalTime) => {
      const before = heads(reopened);
      const result = await reopened.coordinator.advance(otherRequest(id, target) as never);
      expect(result).toMatchObject({ ok: false, error: { code: "CUSTODY_HELD" } });
      // nothing but the competing opening (a bare, effect-free authority) was published: no stage, no seal, no clock
      expect(reopened.coordinator.state()!.value.canonical_time).toEqual(SUNSET_START);
      expect(factReceipt(reopened, temporalTransactionKey(id))).toBeUndefined();
      expect(heads(reopened).revision - before.revision).toBeLessThanOrEqual(1);
      return result;
    };
    await refused("tx-r1-stage-free-150", SUNSET_MID);
    await refused("tx-r1-version-only-100", SUNSET_START);

    // the original exact target seals using its unchanged receipt
    expect(await targetStationary(reopened)).toEqual(PC_TARGET_COMMITTED);
    const sealed = evidence(reopened, PC_TARGET_TX);
    expect(sealed.instrument).toEqual(interrupted.instrument);
    expect(sealed.clock.canonical_time).toEqual(SUNSET_LATER);
    // a different lawful request can now proceed
    const after = await reopened.coordinator.advance(
      otherRequest("tx-r1-after", at(SUNSET_LATER.value + 100)) as never,
    );
    expect(after).toMatchObject({ ok: true });
    expect(reopened.campaign.verify()).toEqual([]);
    report("r1 clock effect first", { interrupted, sealed });
  });

  it("lets a clock publication win over a bare opening, then refuses the stale original write-free", async () => {
    const dir = tempDir();
    const s = track(await stationarySunsetPcCampaign(SUNSET_AT, "registered", dir));
    const restore = crashWhen(s, writes(instrumentKey));
    try {
      expect(await targetStationary(s)).toEqual(PC_TARGET_UNKNOWN);
    } finally {
      restore();
    }
    expect(evidence(s, PC_TARGET_TX).authority).toBeDefined();
    const reopened = await coldReopen(s, dir);
    // no effect is committed, so no custody stands: a stage-free different seal wins and raises the clock version
    const winner = await reopened.coordinator.advance(
      otherRequest("tx-r1-winner", SUNSET_MID) as never,
    );
    expect(winner).toMatchObject({ ok: true });
    expect(reopened.coordinator.state()!.value.canonical_time).toEqual(SUNSET_MID);
    const before = heads(reopened);
    expect(await targetStationary(reopened)).toEqual(JSON.parse(PC_TARGET_REFUSAL));
    expect(heads(reopened)).toEqual(before);
    const again = await coldReopen(reopened, dir);
    expect(await targetStationary(again)).toEqual(JSON.parse(PC_TARGET_REFUSAL));
    expect(heads(again)).toEqual(before);
    expect(again.campaign.verify()).toEqual([]);
  });
});
