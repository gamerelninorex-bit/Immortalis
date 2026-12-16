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
  reopenMovement,
  type PcMoveSeeded,
} from "../support/pc-movement.ts";
import {
  PC_TARGET_COMMITTED,
  PC_TARGET_REFUSAL,
  PC_TARGET_TX,
  PC_TARGET_UNKNOWN,
  advancePcTarget,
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
