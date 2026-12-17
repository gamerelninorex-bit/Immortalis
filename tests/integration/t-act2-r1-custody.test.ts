// T-ACT2-R1 custody acceptance: two openings of different classes (the stationary PC's own bound opening and an unbound one) race for one clock
// version; the first owned effect holds it, no one else's seal or movement is admitted, only the custodian's matching seal clears it, and
// everything is re-derived (never remembered) by every open. The owners, the gateways and the kernel are the real ones; only the injected
// crash and the lost reply are simulated. Every refusal is judged by its reason and by what it left behind, and every race has its positive
// control (the custodian seals, a lawful different request then proceeds).
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  advance as operatorAdvance,
  nullAdvance,
  pcTargetAdvance,
  reconcile,
  status as operatorStatus,
} from "@immortalis/operator";
import {
  CANON_WRITE_AUTHORITY,
  CommitGroupSchema,
  FACET_TEMPORAL_COORDINATION,
  GmWaitStoredTransactionSchema,
  OWNER_POPULATION,
  OWNER_TEMPORAL_KERNEL,
  PLAYER_CHARACTER_BINDING_KEY,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  gipInstrumentKey,
  logisticsBoundaryId,
  logisticsDeliveryKey,
  logisticsObjectId,
  observationTransactionId,
  pcMovementRequestKey,
  temporalTransactionAuthorityKey,
  temporalTransactionKey,
  type CanonicalTime,
  type CommitGroup,
  type ResolutionRequest,
  type TemporalCustodyProjection,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  GmWaitCustody,
  POPULATION_RULE,
  StageProviderRegistry,
  TemporalCoordinator,
  deriveStationaryTargetBasis,
  factKind,
  formObservedPacket,
  gipSunsetExpiryProvider,
  logisticsDeliveryProvider,
  logisticsRetirementProvider,
  populationStageProvider,
  sha256Canonical,
  stageGroupId,
  stageIntentId,
  transactionAuthorityGroupId,
  transactionAuthorityIntentId,
  transactionCause,
  worldEntityTransitionProvider,
  type CampaignStore,
} from "@immortalis/engine";
import {
  ACTOR_FIXTURE_EXTENSION,
  CRITERION_KEY,
  FIXTURE_CAMPAIGN,
  FIXTURE_WORLD_ID,
  INSTRUMENT_A,
  prodPublication,
  reserveInput,
  LOG_T_DELIVERY,
  POPULATION_FIXTURE_EXTENSION,
  POP_TP,
  PROD_T1,
  REQ_1,
  logStopAtBoundaryRequest,
  SYNTH_CRITERION_OWNER,
  advanceToRequest,
  at,
  criterion,
  popClose1Object,
  syntheticGroup,
} from "@immortalis/testkit";
import { popCoordinator, seededPopulationCampaign } from "../support/population.ts";
import { SUNSET_AT, SUNSET_LATER, SUNSET_MID, at as atTime } from "../support/gip-sunset.ts";
import {
  copyCampaign,
  copyState,
  ctxOf,
  fixedIds,
  openSession,
  relocatedTemplate,
  scriptedTerminal,
  seedTemplate,
  W,
} from "../support/operator.ts";
import { gipSunsetPcTemplate } from "../support/operator-pc-target.ts";
import { gipSunsetNullTemplate, openNull } from "../support/operator-null-pc.ts";
import {
  PC,
  REQUEST_ID,
  commitMove,
  commitRequestDispatchRegister,
  isRetirementGroup,
  logisticsCommit,
  logisticsDispatch,
  registerPcTransfer,
  requestMove,
  custodiedCampaign,
  movementProviders,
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
  ADVANCE_TX,
  ADVANCE_UNKNOWN,
  advance as transferAdvance,
  advanceTransaction,
  crashWhen,
  refuseDeliveryStage,
  relocatedCampaign,
  trustedAdvance,
} from "../support/protocol-advance.ts";
import {
  markerInput,
  reopenW9a,
  w9aCampaign,
  type W9aSeeded,
} from "../support/wait-w9a-movement.ts";
import { must } from "../support/temporal.ts";
import { snapshotDir, tempDir } from "../support/tmp.ts";
import {
  WORKSHOP_SECOND,
  WorkshopDutySchema,
  WorkshopNoticeEnrolmentSchema,
} from "../../packages/contracts/src/workshop-opening.ts";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { gmWaitX } from "../../packages/engine/src/gm-wait-identity.ts";
import { advanceWorkshopWaitStage } from "../../packages/engine/src/owners/workshop/lane-x.ts";
import { WorkshopNoticeAdapter } from "../../packages/engine/src/owners/workshop/notice-publication.ts";
import { workshopNoticeTemporalObject } from "../../packages/engine/src/owners/workshop/notice-temporal.ts";
import { workshopView } from "../../packages/engine/src/owners/workshop/publication.ts";
import * as if6b from "../../packages/engine/src/temporal/if6b-stage.ts";
import { stationaryPcOfOpening } from "../../packages/engine/src/pc-movement/derive.ts";
import { issueStationaryTargetBasis } from "../../packages/engine/src/temporal/stationary-target-basis.ts";
import { signedWorkshopLaneX } from "../support/b3-lane-x.ts";
import {
  openWorkshop,
  openingPublication,
  registersLegacyNoticeObject,
} from "../support/b3-opening.ts";
import { foreignGroup, journalOf, proofOf, txOf } from "./b2-support.ts";
import {
  ACT_A,
  collectionCampaign,
  collectionProviders,
  confirmAndStart,
  reopenCollection,
  reserveAmount,
  sourceRemaining,
  T0,
  TAU,
} from "../support/pc-collection.ts";
import { advanceTo } from "../support/pc-lapse.ts";
import { attributingFs } from "../support/wait-4b2e-reopen-instrument.ts";
import {
  acceptCommitDispatchRegister,
  entityIdOf,
  logCoordinator,
  reopenLogistics,
  type LogSeeded,
} from "../support/logistics.ts";
import {
  NULL_PC_COMMITTED,
  NULL_PC_TX,
  NULL_PC_UNKNOWN,
  advanceNull,
  crashWhenNull,
  seededNullPcCampaign,
  trustedNullPcAdvance,
} from "../support/null-pc-advance.ts";
import { BASIS, decide, observationCampaign } from "../support/observation.ts";
import { openOrdinary } from "../support/locality.ts";
import { PC_ID as ORIGINAL_PC_ID, originalSunsetCampaign } from "../support/original-pc-target.ts";

const instrumentKey = gipInstrumentKey(INSTRUMENT_A);
const writes = (key: string) => (group: CommitGroup) =>
  group.writes.some((write) => write.key === key);

const opened = new Set<PcMoveSeeded>();
const track = (s: PcMoveSeeded) => {
  opened.add(s);
  return s;
};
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

/**
 * A second opening of a DIFFERENT class: a plain (unbound) coordinator transaction. It carries no stationary-PC basis, where the
 * gateway's own opening pins the PC it was judged stationary for. Both name the same clock version; both would own the instrument's expiry.
 */
const otherRequest = (id: string, target: CanonicalTime) => ({
  ...(pcTargetTransaction(id) as Record<string, unknown>),
  continues: null,
  requested: { target, condition: null },
});
const OTHER_TX = "tx-r1-other-class";
const ownerProviders = () =>
  new StageProviderRegistry([
    gipSunsetExpiryProvider,
    logisticsDeliveryProvider,
    logisticsRetirementProvider,
    worldEntityTransitionProvider,
  ]);

interface Refusal {
  readonly group: string;
  readonly code: string;
  readonly message: string;
}
/** A store seen by the "other class" coordinator: it records every refusal and can lose the one commit a race is built around. */
function observed(real: CampaignStore, crash: (group: CommitGroup) => boolean = () => false) {
  const refusals: Refusal[] = [];
  /** the groups newly committed or exactly replayed (a replayed opening is the same receipt, not a write) */
  const committed: string[] = [];
  const store = new Proxy(real, {
    get(target, property) {
      if (property === "commit")
        return async (group: CommitGroup) => {
          if (crash(group))
            return {
              ok: false,
              error: { code: "UNKNOWN_OUTCOME", message: "simulated crash before this group" },
            } as never;
          const result = await target.commit(group);
          if (result.ok) committed.push(group.group_id);
          else
            refusals.push({
              group: group.group_id,
              code: result.error.code,
              message: result.error.message,
            });
          return result;
        };
      const member = Reflect.get(target, property, target);
      return typeof member === "function" ? member.bind(target) : member;
    },
  });
  return { store, refusals, committed };
}
const otherClass = (s: PcMoveSeeded, crash?: (group: CommitGroup) => boolean) => {
  const seen = observed(s.campaign.store, crash);
  return {
    ...seen,
    advance: (target: CanonicalTime = SUNSET_AT) =>
      new TemporalCoordinator(seen.store, ownerProviders()).advance(
        otherRequest(OTHER_TX, target) as never,
      ),
  };
};
/** The stationary gateway, losing one commit (a crash at that cut). */
async function stationaryUntil(s: PcMoveSeeded, cut: (group: CommitGroup) => boolean) {
  const restore = crashWhen(s, cut);
  try {
    return await advancePcTarget(trustedPcTarget(s));
  } finally {
    restore();
  }
}
/** the owner and seal groups a coordinator committed, apart from its (replayed) opening */
const effects = (committed: readonly string[]) =>
  committed.filter((id) => !id.startsWith("transaction-authority-group:"));
const clockOf = (s: PcMoveSeeded) => s.coordinator.state()!.value.canonical_time;
const custodyOf = (s: PcMoveSeeded) => s.campaign.store.temporalCustody();
const head = (s: PcMoveSeeded) => s.campaign.store.head();
const sealOf = (s: PcMoveSeeded, tx: string) =>
  s.campaign.store.getFact(temporalTransactionKey(tx));

const holder = (tx: string) => ({ transaction_id: tx, count: 1 });

describe("T-ACT2-R1 races between openings of different classes, in both append orders", () => {
  // stationary-bound gateway opening (A) and an unbound coordinator opening (B): both bare at clock 100 / version 1
  it("order 1, the PC's own opening commits its owned effect first: it alone holds the clock version and the other class's seal is refused", async () => {
    const dir = tempDir();
    const s = track(await stationarySunsetPcCampaign(SUNSET_AT, "registered", dir));
    // both openings are committed bare; neither holds anything yet
    expect(await stationaryUntil(s, writes(instrumentKey))).toEqual(PC_TARGET_UNKNOWN);
    const b0 = otherClass(s, writes(instrumentKey));
    expect(await b0.advance()).toMatchObject({ ok: false, error: { code: "UNKNOWN_OUTCOME" } });
    expect(s.campaign.store.getFact(temporalTransactionAuthorityKey(PC_TARGET_TX))).toBeDefined();
    expect(s.campaign.store.getFact(temporalTransactionAuthorityKey(OTHER_TX))).toBeDefined();
    expect(custodyOf(s)).toBeNull();

    // A's first owned effect (the instrument's expiry) commits; its seal is lost
    expect(await stationaryUntil(s, writes(temporalTransactionKey(PC_TARGET_TX)))).toEqual(
      PC_TARGET_UNKNOWN,
    );
    expect(custodyOf(s)).toMatchObject(holder(PC_TARGET_TX));
    const held = custodyOf(s)!;
    expect(held.clock.version).toBe(1);
    expect(clockOf(s)).toEqual({ unit: "fixture-time-unit", value: 100 });

    // B resumes: it finds the committed effect (the same stage), adopts nothing for itself, and its seal is refused for exactly that reason
    const b1 = otherClass(s);
    const before = head(s);
    expect(await b1.advance()).toMatchObject({ ok: false, error: { code: "CUSTODY_HELD" } });
    expect(b1.refusals).toEqual([
      {
        group: `transaction-group:${OTHER_TX}`,
        code: "CUSTODY_HELD",
        message:
          "a clock publication is admitted while custody stands only as the custodian's matching seal",
      },
    ]);
    expect(effects(b1.committed)).toEqual([]);
    expect(head(s)).toEqual(before);
    expect(sealOf(s, OTHER_TX)).toBeUndefined();
    expect(custodyOf(s)).toEqual(held);
    expect(clockOf(s)).toEqual({ unit: "fixture-time-unit", value: 100 });

    // the custody is re-derived by a cold open, not remembered
    const reopened = await coldReopen(s, dir);
    expect(custodyOf(reopened)).toEqual(held);
    expect(head(reopened)).toEqual(before);

    // control: the custodian seals with its own receipts, custody ends, the clock moves once
    expect(await advancePcTarget(trustedPcTarget(reopened))).toEqual(PC_TARGET_COMMITTED);
    expect(custodyOf(reopened)).toBeNull();
    expect(clockOf(reopened)).toEqual(SUNSET_LATER);
    // exact replay of the sealed original writes nothing
    const sealed = head(reopened);
    expect(await advancePcTarget(trustedPcTarget(reopened))).toEqual(PC_TARGET_COMMITTED);
    expect(head(reopened)).toEqual(sealed);
    // the other class's retry is now stale and refused without a write
    const b2 = otherClass(reopened);
    expect(await b2.advance()).toMatchObject({ ok: false, error: { code: "TARGET_BEFORE_BASIS" } });
    expect(effects(b2.committed)).toEqual([]);
    expect(head(reopened)).toEqual(sealed);
    expect(reopened.campaign.verify()).toEqual([]);
  });

  it("order 2, the other class commits its owned effect first: it alone holds the version and the PC's own gateway is refused without a write", async () => {
    const dir = tempDir();
    const s = track(await stationarySunsetPcCampaign(SUNSET_AT, "registered", dir));
    const b0 = otherClass(s, writes(instrumentKey));
    expect(await b0.advance()).toMatchObject({ ok: false, error: { code: "UNKNOWN_OUTCOME" } });
    expect(await stationaryUntil(s, writes(instrumentKey))).toEqual(PC_TARGET_UNKNOWN);
    expect(custodyOf(s)).toBeNull();

    // B's first owned effect commits; its seal is lost
    const b1 = otherClass(s, writes(temporalTransactionKey(OTHER_TX)));
    expect(await b1.advance()).toMatchObject({ ok: false, error: { code: "UNKNOWN_OUTCOME" } });
    expect(effects(b1.committed)).toHaveLength(1);
    expect(custodyOf(s)).toMatchObject(holder(OTHER_TX));
    const held = custodyOf(s)!;
    const before = head(s);

    // the PC's own opening cannot take or share it: refused, nothing written, custody untouched
    expect(JSON.stringify(await advancePcTarget(trustedPcTarget(s)))).toBe(PC_TARGET_REFUSAL);
    expect(head(s)).toEqual(before);
    expect(sealOf(s, PC_TARGET_TX)).toBeUndefined();
    expect(custodyOf(s)).toEqual(held);

    const reopened = await coldReopen(s, dir);
    expect(custodyOf(reopened)).toEqual(held);
    expect(head(reopened)).toEqual(before);

    // control: B seals; the custody ends and the clock moves once
    const b2 = otherClass(reopened);
    expect(await b2.advance()).toMatchObject({ ok: true });
    expect(custodyOf(reopened)).toBeNull();
    expect(clockOf(reopened)).toEqual(SUNSET_AT);
    // the PC's request is a lawful fresh request again and proceeds under its own identity
    expect(
      await advancePcTarget(
        trustedPcTarget(reopened, { transaction: pcTargetTransaction("tx-r1-fresh") }),
      ),
    ).toEqual(PC_TARGET_COMMITTED);
    expect(custodyOf(reopened)).toBeNull();
    expect(reopened.campaign.verify()).toEqual([]);
  });

  it("publishes the held record in exactly the entries the custody stands across, and null before and after", async () => {
    const dir = tempDir();
    const s = track(await stationarySunsetPcCampaign(SUNSET_AT, "registered", dir));
    expect(await stationaryUntil(s, writes(temporalTransactionKey(PC_TARGET_TX)))).toEqual(
      PC_TARGET_UNKNOWN,
    );
    const holdingFrom = head(s).revision;
    expect(await advancePcTarget(trustedPcTarget(s))).toEqual(PC_TARGET_COMMITTED);
    await s.campaign.close();
    opened.delete(s);
    const entries = journalOf(dir);
    const standing = entries.filter((e) => e.temporal_custody !== null);
    // exactly the effect's own entry holds it; the sealing entry (and all before) publish null
    expect(standing.map((e) => e.revision)).toEqual([holdingFrom]);
    expect(standing[0]!.group.writes.map((w) => w.key)).toContain(instrumentKey);
    const last = entries.at(-1)!;
    expect(last.temporal_custody).toBeNull();
    expect(last.group.writes.some((w) => w.key === TEMPORAL_STATE_KEY)).toBe(true);
  });
});

// -- The same custody rules at the raw canonical gate ---------------------------------------------------------------------------
// Real owner-produced groups (the Population owner's stage provider) committed one at a time, so a refusal is judged by the gate's own
// reason and by exactly what it left behind. Nothing here is the coordinator's say-so.
/** The real sealed kernel opening, subject to canonical Temporal admission. */
async function openAuthority(
  store: CampaignStore,
  id = "tx-a01",
  target = POP_TP,
  condition: ResolutionRequest["requested"]["condition"] = null,
) {
  const clock = store.getFact(TEMPORAL_STATE_KEY)!;
  const request = { ...advanceToRequest(id, target), requested: { target, condition } };
  await must(
    store.commit({
      campaign_id: FIXTURE_CAMPAIGN,
      group_id: transactionAuthorityGroupId(id),
      intent_id: transactionAuthorityIntentId(id),
      cause: transactionCause(id),
      owner: OWNER_TEMPORAL_KERNEL,
      facet: FACET_TEMPORAL_COORDINATION,
      rule: factKind("temporal_state").rule,
      authority: { ...CANON_WRITE_AUTHORITY },
      reads: [{ key: clock.key, version: clock.version }],
      depends_on: [clock.provenance.group_id],
      writes: [
        {
          key: temporalTransactionAuthorityKey(id),
          owner: OWNER_TEMPORAL_KERNEL,
          facet: FACET_TEMPORAL_COORDINATION,
          expected_version: 0,
          unit: null,
          ...request.publication,
          value: {
            ...request,
            opening: {
              basis_time: TemporalStateSchema.parse(clock.value).canonical_time,
              state_version: clock.version,
            },
          },
        },
      ],
    }),
  );
}

/** Actual Population provider; caller-controlled identity is the attack, not fabricated arithmetic. */
function groupFor(
  store: CampaignStore,
  object = popClose1Object(),
  point = POP_TP,
  tx = "tx-a01",
): CommitGroup {
  const d = object.dependencies[0]!;
  const reads = d.reads.map((r) => {
    const fact = store.getFact(r.source.fact_key)!;
    return {
      fact,
      read: {
        ...r,
        source_basis: { version: fact.version, committed_by: fact.provenance.group_id },
      },
    };
  });
  const prior = new Map(
    d.produces.flatMap((key) => {
      const fact = store.getFact(key);
      return fact ? [[key, fact] as const] : [];
    }),
  );
  const writes = populationStageProvider.compute({
    stage: d.stage,
    produces: d.produces,
    span: {
      from: object.last_resolved_basis,
      to: point,
      elapsed: point.value - object.last_resolved_basis.value,
    },
    reads,
    prior,
  });
  const authority = store.getFact(temporalTransactionAuthorityKey(tx));
  return {
    campaign_id: FIXTURE_CAMPAIGN,
    group_id: stageGroupId(d.stage),
    intent_id: stageIntentId(d.stage),
    cause: transactionCause(tx),
    owner: populationStageProvider.owner,
    facet: populationStageProvider.facet,
    rule: POPULATION_RULE,
    authority: { ...CANON_WRITE_AUTHORITY },
    reads: reads.map(({ fact }) => ({ key: fact.key, version: fact.version })),
    depends_on: [
      ...reads.map(({ fact }) => fact.provenance.group_id),
      ...(authority ? [authority.provenance.group_id] : []),
    ],
    writes: writes.map((w) => ({
      ...w,
      owner: OWNER_POPULATION,
      facet: populationStageProvider.facet,
      expected_version: prior.get(w.key)?.version ?? 0,
    })),
  };
}

const bareOpenings = async (ids: readonly string[]) => {
  const dir = tempDir();
  const s = await seededPopulationCampaign(dir);
  for (const id of ids) await openAuthority(s.campaign.store, id);
  return { dir, s, store: s.campaign.store };
};
const refusalOf = async (store: CampaignStore, group: CommitGroup) => {
  const result = await store.commit(group);
  if (result.ok) throw new Error("the gate admitted a group the test expects it to refuse");
  return { code: result.error.code, message: result.error.message };
};
/** A coordinator's seal for `tx` altered on its way to the gate: the one commit a hostile or buggy caller can change. */
function sealTamperedStore(
  real: CampaignStore,
  tx: string,
  mutate: (stages: Record<string, unknown>[]) => void,
) {
  return new Proxy(real, {
    get(target, property) {
      if (property === "commit")
        return (group: CommitGroup) => {
          const seal = group.writes.find((w) => w.key === temporalTransactionKey(tx));
          if (!seal) return target.commit(group);
          const forged = JSON.parse(JSON.stringify(group)) as CommitGroup;
          const value = forged.writes.find((w) => w.key === temporalTransactionKey(tx))!.value as {
            stages: Record<string, unknown>[];
          };
          mutate(value.stages);
          return target.commit(forged);
        };
      const member = Reflect.get(target, property, target);
      return typeof member === "function" ? member.bind(target) : member;
    },
  });
}

describe("T-ACT2-R1 the raw gate: holding, duplicates and what a seal must account for", () => {
  it("holds on the first owned effect only, answers an exact replay by its receipt, and refuses a second opening's claim to the same effect", async () => {
    const { dir, s, store } = await bareOpenings(["tx-a", "tx-b"]);
    expect(store.temporalCustody()).toBeNull();
    const a = groupFor(store, popClose1Object(), POP_TP, "tx-a");
    const first = await must(store.commit(a));
    expect(store.temporalCustody()).toMatchObject({ transaction_id: "tx-a", count: 1 });
    const held = store.temporalCustody();
    const afterEffect = store.head();

    // same-time duplicate: the identical group is its own receipt and changes nothing, custody included
    expect(await must(store.commit(a))).toEqual({ receipt: first.receipt, replayed: true });
    expect(store.head()).toEqual(afterEffect);
    expect(store.temporalCustody()).toEqual(held);

    // the second opening's claim to the same stage is a different group under the same identity: refused, nothing taken or shared
    const b = groupFor(store, popClose1Object(), POP_TP, "tx-b");
    expect(b.group_id).toBe(a.group_id);
    const bytes = snapshotDir(dir);
    expect(await refusalOf(store, b)).toEqual({
      code: "INTENT_CONFLICT",
      message: "intent_id was already committed with different content",
    });
    expect(store.head()).toEqual(afterEffect);
    expect(store.temporalCustody()).toEqual(held);
    expect(snapshotDir(dir)).toEqual(bytes);
    expect(s.campaign.verify()).toEqual([]);
    await s.campaign.close();
  });

  it("refuses an unrelated seal, a seal that accounts for nothing and a seal citing an altered or forged receipt, then admits the custodian's own", async () => {
    const { dir, s, store } = await bareOpenings(["tx-a"]);
    await must(store.commit(groupFor(store, popClose1Object(), POP_TP, "tx-a")));
    const held = store.temporalCustody();
    const standing = store.head();
    const bytes = snapshotDir(dir);
    const expectUntouched = () => {
      expect(store.head()).toEqual(standing);
      expect(store.temporalCustody()).toEqual(held);
      expect(snapshotDir(dir)).toEqual(bytes);
    };

    // another transaction's seal (and its clock publication) while custody stands
    const unrelated = await s.coordinator.advance(advanceToRequest("tx-other", at(110)));
    expect(unrelated).toMatchObject({
      ok: false,
      error: {
        code: "CUSTODY_HELD",
        message:
          "a clock publication is admitted while custody stands only as the custodian's matching seal",
      },
    });
    expectUntouched();

    const seal = (mutate: (stages: Record<string, unknown>[]) => void) =>
      popCoordinator(sealTamperedStore(store, "tx-a", mutate)).advance(
        advanceToRequest("tx-a", POP_TP),
      );
    // the custodian's own seal that omits the owned effect
    expect(await seal((stages) => stages.splice(0))).toMatchObject({
      ok: false,
      error: {
        code: "CUSTODY_HELD",
        message: "the seal does not account for exactly the owned effects its opening committed",
      },
    });
    expectUntouched();
    // a cited receipt whose group hash is not the committed group's
    expect(await seal((stages) => (stages[0]!.group_sha256 = "f".repeat(64)))).toMatchObject({
      ok: false,
      error: {
        code: "CUSTODY_HELD",
        message: "a cited owned stage receipt does not match its committed group",
      },
    });
    expectUntouched();
    // a cited receipt under another intent identity
    expect(await seal((stages) => (stages[0]!.intent_id = "stage-intent:forged"))).toMatchObject({
      ok: false,
      error: {
        code: "CUSTODY_HELD",
        message: "a cited owned stage receipt does not match its committed group",
      },
    });
    expectUntouched();

    // control: the custodian's genuine seal is admitted exactly once and clears the record
    const sealed = await must(popCoordinator(store).advance(advanceToRequest("tx-a", POP_TP)));
    expect(sealed.transaction.transaction_id).toBe("tx-a");
    expect(store.temporalCustody()).toBeNull();
    const done = store.head();
    await must(popCoordinator(store).advance(advanceToRequest("tx-a", POP_TP)));
    expect(store.head()).toEqual(done);
    expect(s.campaign.verify()).toEqual([]);
    await s.campaign.close();
  });

  it("refuses the first owned effect of an opening whose clock basis is no longer current, and admits a fresh opening's at the new version", async () => {
    const { dir, s, store } = await bareOpenings(["tx-stale"]);
    // a different, stage-free request seals first: the clock version moves and the bare opening's basis is gone
    await must(s.coordinator.advance(advanceToRequest("tx-moves-clock", at(110))));
    expect(store.temporalCustody()).toBeNull();
    const stale = groupFor(store, popClose1Object(), POP_TP, "tx-stale");
    const before = store.head();
    const bytes = snapshotDir(dir);
    // the owner's own validator already refuses it (a close belongs to its transaction's still-current opening); custody never sees it
    expect(await refusalOf(store, stale)).toEqual({
      code: "VALUE_INVALID",
      message:
        "a Population close belongs to its transaction's still-current opening and its engaged resolution point (including a held continuation)",
    });
    expect(store.head()).toEqual(before);
    expect(store.temporalCustody()).toBeNull();
    expect(snapshotDir(dir)).toEqual(bytes);
    await s.campaign.close();
  });

  it("never lets a registered foreign owner's stage-shaped claim take or extend custody: a namespace or cause is not ownership", async () => {
    const { dir, s, store } = await bareOpenings(["tx-a"]);
    const authority = store.getFact(temporalTransactionAuthorityKey("tx-a"))!;
    // a LAWFUL write of a registered extension owner, dressed as an owner stage of tx-a (stage identity, stage cause, the opening as its dependency)
    const claim = (n: number, dressed = true): CommitGroup => {
      const current = store.getFact(CRITERION_KEY)!;
      const lawful = syntheticGroup(
        FIXTURE_CAMPAIGN,
        SYNTH_CRITERION_OWNER,
        900 + n,
        CRITERION_KEY,
        criterion(POP_TP, ["u-1", "u-2", "u-5"]),
        current.version,
      );
      if (!dressed) return lawful;
      return {
        ...lawful,
        group_id: `stage-group:${String(n).padStart(64, "0")}`,
        intent_id: `stage-intent:${String(n).padStart(64, "0")}`,
        cause: transactionCause("tx-a"),
        depends_on: [authority.provenance.group_id],
      };
    };
    const before = store.head();
    const bytes = snapshotDir(dir);
    const expected = {
      code: "CUSTODY_HELD",
      message:
        "a stage group is admitted only with its owner's positive stage evidence, as one StageKey",
    };
    expect(await refusalOf(store, claim(1))).toEqual(expected);
    expect(store.head()).toEqual(before);
    expect(store.temporalCustody()).toBeNull();
    expect(snapshotDir(dir)).toEqual(bytes);

    // with a real custodian standing, a second claim cannot extend it either
    await must(store.commit(groupFor(store, popClose1Object(), POP_TP, "tx-a")));
    const held = store.temporalCustody();
    const standing = store.head();
    expect(await refusalOf(store, claim(2))).toEqual(expected);
    expect(store.head()).toEqual(standing);
    expect(store.temporalCustody()).toEqual(held);
    // control: undressed, the very same write is an ordinary lawful commit of that owner, so the refusals above were the custody gate's
    await must(store.commit(claim(3, false)));
    expect(store.temporalCustody()).toEqual(held);
    expect(s.campaign.verify()).toEqual([]);
    await s.campaign.close();
  });
});

// -- GM wait (Workshop) routes against a held custody ----------------------------------------------------------------------------
// The W9a rig: the PC's real movement owners and the real GM-wait custody API over one campaign. The held custody comes from a REAL owner
// effect (Logistics' delivery stage of the PC's own transfer) whose seal is lost; nothing authors a stage, a seal or a status.
const MOVE_TX = "tx-r1-pc-move";
const waitOpened = new Set<W9aSeeded>();
const trackW = (s: W9aSeeded) => {
  waitOpened.add(s);
  return s;
};
afterEach(async () => {
  for (const s of waitOpened) await s.campaign.close();
  waitOpened.clear();
});
/** The PC's transfer, advanced to its delivery boundary with the seal lost: the owner effects are durable, custody stands. */
async function transferEffectsCommitted(dir: string) {
  const s = trackW(await w9aCampaign(dir));
  await commitRequestDispatchRegister(s);
  const lost = observed(s.campaign.store, writes(temporalTransactionKey(MOVE_TX)));
  const result = await new TemporalCoordinator(lost.store, movementProviders()).advance(
    logStopAtBoundaryRequest(MOVE_TX, REQUEST_ID),
  );
  expect(result).toMatchObject({ ok: false, error: { code: "UNKNOWN_OUTCOME" } });
  expect(s.campaign.store.temporalCustody()).toMatchObject({ transaction_id: MOVE_TX });
  return s;
}
const finishTransfer = (s: W9aSeeded) =>
  new TemporalCoordinator(s.campaign.store, movementProviders()).advance(
    logStopAtBoundaryRequest(MOVE_TX, REQUEST_ID),
  );
const headW = (s: W9aSeeded) => s.campaign.store.head();

describe("T-ACT2-R1 GM wait routes while another opening holds the clock version", () => {
  it("a bare marker is unaffected, a foreign OPEN is deferred without a write and is never published late once the custodian's seal moves the clock", async () => {
    const dir = tempDir();
    const s = await transferEffectsCommitted(dir);
    const held = s.campaign.store.temporalCustody()!;

    // a marker publishes no authority and no clock: it is a MARKED wait only, and custody is untouched
    const marked = await must(s.custody.publishMarker(markerInput(s.rig)));
    expect(s.custody.status(PC)).toEqual({ state: "MARKED" });
    expect(s.campaign.store.temporalCustody()).toEqual(held);
    const afterMarker = headW(s);

    // the OPEN is the one commit that would activate the W2 fence and bar the custodian from sealing: it is deferred, not published
    const deferred = await s.custody.open(s.rig.proof);
    expect(deferred).toMatchObject({
      ok: false,
      error: {
        code: "CUSTODY_HELD",
        message: "a GM wait OPEN is deferred while another opening holds this clock version",
      },
    });
    expect(headW(s)).toEqual(afterMarker);
    expect(s.custody.status(PC)).toEqual({ state: "MARKED" });
    expect(s.campaign.store.temporalCustody()).toEqual(held);

    // the custodian is not barred: its own seal is admitted and clears custody
    expect(await finishTransfer(s)).toMatchObject({ ok: true });
    expect(s.campaign.store.temporalCustody()).toBeNull();
    // the custodian's seal lawfully moved the clock, so the deferred OPEN's marker (read at the old version) is now stale: it is refused as
    // stale, never published late (exactly as any clock move between a marker and its OPEN: custody changes nothing about that)
    expect(await s.custody.open(s.rig.proof)).toMatchObject({
      ok: false,
      error: { code: "STALE_READ", details: { key: "temporal/state", read: 1, current: 2 } },
    });
    expect(s.custody.status(PC)).toEqual({ state: "MARKED" });
    expect(marked.x).toBeDefined();
    expect(s.campaign.verify()).toEqual([]);
  });

  it("an OPEN-first wait is a genuine W2 interval: the PC's transfer effects are refused for it, no custody is taken, and the wait's own seal ends it", async () => {
    const dir = tempDir();
    const s = trackW(await w9aCampaign(dir));
    await commitRequestDispatchRegister(s);
    const m = await must(s.custody.publishMarker(markerInput(s.rig)));
    await must(s.custody.open(s.rig.proof));
    expect(s.custody.status(PC)).toEqual({ state: "ACTIVE" });
    const before = headW(s);
    const attempt = await finishTransfer(s);
    expect(attempt).toMatchObject({ ok: false });
    expect(headW(s).revision).toBe(before.revision);
    expect(s.campaign.store.temporalCustody()).toBeNull();
    // the wait's own (stage-free) seal is the only publication admitted, and it needs no custody to be lawful
    await must(s.custody.sealOwn(m.x));
    expect(s.campaign.store.temporalCustody()).toBeNull();
    expect(s.campaign.verify()).toEqual([]);
  });

  it("a stage-free own seal and its post-seal reconciliation leave no custody residue, across a cold reopen", async () => {
    const dir = tempDir();
    const s = trackW(await w9aCampaign(dir));
    const m = await must(s.custody.publishMarker(markerInput(s.rig)));
    await must(s.custody.open(s.rig.proof));
    await must(s.custody.sealOwn(m.x));
    await must(s.custody.reconcile(s.rig.proof));
    expect(s.campaign.store.temporalCustody()).toBeNull();
    const head = headW(s);
    await s.campaign.close();
    waitOpened.delete(s);
    const reopened = trackW(await reopenW9a(dir));
    expect(reopened.campaign.store.temporalCustody()).toBeNull();
    expect(headW(reopened)).toEqual(head);
    expect(reopened.campaign.verify()).toEqual([]);
    const entries = journalOf(dir);
    expect(entries.every((e) => e.temporal_custody !== undefined)).toBe(true);
    expect(entries.every((e) => e.temporal_custody === null)).toBe(true);
  });
});

// -- The operator closes only what it can PROVE closed ------------------------------------------------------------------------------
// A retained, confirmed choice whose gateway retry is refused after a bare opening (no owned effect, not sealed) is closed locally only
// when the exact authored identity, scope, target or Logistics condition and lineage are proved against canon, the custody record
// does not name it and nothing changed. Unknown outcomes keep their standing. The scripted console only types the printed challenge.
type Dirs = { campaignDir: string; operatorDir: string };
const MOVER = "tx-r1-clock-mover";
const moveClockBeneathEverything = (campaign: { store: CampaignStore }) =>
  new TemporalCoordinator(campaign.store, ownerProviders()).advance(
    otherRequest(MOVER, atTime(120)) as never,
  );
const silent = () => scriptedTerminal();

let pcTemplate: string;
let nullTemplate: string;
let transferTemplate: Dirs;
beforeAll(async () => {
  pcTemplate = await gipSunsetPcTemplate(SUNSET_MID);
  nullTemplate = await gipSunsetNullTemplate(SUNSET_MID);
  transferTemplate = await relocatedTemplate(await seedTemplate());
}, 240_000);

describe("T-ACT2-R1 operator closure by exact proof", () => {
  it("closes a stationary advance whose bare opening was overtaken, writes nothing, and then accepts a new choice", async () => {
    const dirs = copyCampaign(pcTemplate);
    const first = await openSession(dirs);
    const restore = crashWhen({ campaign: first.campaign } as never, writes(instrumentKey));
    const lost = await pcTargetAdvance(
      ctxOf(first, scriptedTerminal("confirm"), fixedIds("r1-a")),
      { target: SUNSET_LATER },
    );
    restore();
    expect(lost.status).toBe("PC_TARGET_ADVANCE_OUTCOME_UNKNOWN");
    expect(
      first.campaign.store.getFact(
        temporalTransactionAuthorityKey("operator-pc-target-advance:r1-a"),
      ),
    ).toBeDefined();
    expect(first.campaign.store.temporalCustody()).toBeNull();
    await first.close();

    const b = await openSession(dirs);
    expect(operatorStatus(b).pc_target_choices).toEqual([{ kind: "ADVANCE", status: "CONFIRMED" }]);
    // a competitor's stage-free seal moves the clock version: the bare opening can never be lawful again
    expect(await moveClockBeneathEverything(b.campaign)).toMatchObject({ ok: true });
    const canon = b.campaign.store.head();
    const results = await reconcile(ctxOf(b, silent()));
    expect(results.map((r) => r.status)).toEqual(["UNAVAILABLE"]);
    expect(b.isAmbiguous).toBe(false);
    expect(operatorStatus(b).pc_target_choices).toEqual([]);
    // canon is exactly as it stood: the opening is still there, nothing was sealed, authored or fabricated
    expect(b.campaign.store.head()).toEqual(canon);
    expect(
      b.campaign.store.getFact(temporalTransactionAuthorityKey("operator-pc-target-advance:r1-a")),
    ).toBeDefined();
    expect(
      b.campaign.store.getFact(temporalTransactionKey("operator-pc-target-advance:r1-a")),
    ).toBeUndefined();
    // the operator is not wedged: a new, separately confirmed choice proceeds under its own identity
    const next = await pcTargetAdvance(ctxOf(b, scriptedTerminal("confirm"), fixedIds("r1-b")), {
      target: SUNSET_LATER,
    });
    expect(next.status).toBe("PC_TARGET_ADVANCE_COMMITTED");
    expect(b.campaign.verify()).toEqual([]);
    await b.close();
  });

  it("closes a NULL-PC advance the same way, only for a record that pinned no character at all", async () => {
    const dirs = copyCampaign(nullTemplate);
    const first = await openNull(dirs);
    const restore = crashWhen({ campaign: first.campaign } as never, writes(instrumentKey));
    const lost = await nullAdvance(ctxOf(first, scriptedTerminal("confirm"), fixedIds("r1-n")), {
      target: SUNSET_LATER,
    });
    restore();
    expect(lost.status).toBe("NULL_PC_ADVANCE_OUTCOME_UNKNOWN");
    await first.close();
    const b = await openNull(dirs);
    expect(await moveClockBeneathEverything(b.campaign)).toMatchObject({ ok: true });
    const results = await reconcile(ctxOf(b, silent()));
    expect(results.map((r) => r.status)).toEqual(["UNAVAILABLE"]);
    expect(b.isAmbiguous).toBe(false);
    expect(operatorStatus(b).ooc_choices).toEqual([]);
    await b.close();
  });

  it("closes a progression whose bare opening was overtaken, after deriving the PC's own Logistics condition", async () => {
    const dirs = copyState(transferTemplate);
    const first = await openSession(dirs);
    const restore = crashWhen(
      { campaign: first.campaign } as never,
      writes(logisticsDeliveryKey(W, PC)),
    );
    const lost = await operatorAdvance(ctxOf(first, scriptedTerminal("confirm"), fixedIds("r1-p")));
    restore();
    expect(lost.status).toBe("ADVANCE_OUTCOME_UNKNOWN");
    expect(
      first.campaign.store.getFact(temporalTransactionAuthorityKey("operator-advance:r1-p")),
    ).toBeDefined();
    await first.close();
    const b = await openSession(dirs);
    expect(operatorStatus(b).advances).toEqual(["CONFIRMED"]);
    expect(await moveClockBeneathEverything(b.campaign)).toMatchObject({ ok: true });
    const canon = b.campaign.store.head();
    const results = await reconcile(ctxOf(b, silent()));
    expect(results.map((r) => r.status)).toEqual(["UNAVAILABLE"]);
    expect(b.isAmbiguous).toBe(false);
    expect(operatorStatus(b).advances).toEqual([]);
    expect(b.campaign.store.head()).toEqual(canon);
    const next = await operatorAdvance(ctxOf(b, scriptedTerminal("confirm"), fixedIds("r1-q")));
    expect(next.status).toBe("ADVANCE_COMMITTED");
    expect(b.campaign.verify()).toEqual([]);
    await b.close();
  });

  it("does not close a choice whose own owned effect is committed: its retry finishes it by its original identity", async () => {
    const dirs = copyCampaign(pcTemplate);
    const first = await openSession(dirs);
    const tx = "operator-pc-target-advance:r1-e";
    const restore = crashWhen(
      { campaign: first.campaign } as never,
      writes(temporalTransactionKey(tx)),
    );
    const lost = await pcTargetAdvance(
      ctxOf(first, scriptedTerminal("confirm"), fixedIds("r1-e")),
      {
        target: SUNSET_LATER,
      },
    );
    restore();
    expect(lost.status).toBe("PC_TARGET_ADVANCE_OUTCOME_UNKNOWN");
    expect(first.campaign.store.temporalCustody()).toMatchObject({ transaction_id: tx });
    await first.close();
    const b = await openSession(dirs);
    const results = await reconcile(ctxOf(b, silent()));
    expect(results.map((r) => r.status)).toEqual(["PC_TARGET_ADVANCE_COMMITTED"]);
    expect(operatorStatus(b).pc_target_choices).toEqual([{ kind: "ADVANCE", status: "COMMITTED" }]);
    expect(b.campaign.store.temporalCustody()).toBeNull();
    await b.close();
  });

  it("keeps an unknown outcome unknown: a retry whose store loses its reply is never closed, discarded or skipped", async () => {
    const dirs = copyCampaign(pcTemplate);
    const first = await openSession(dirs);
    const restore = crashWhen({ campaign: first.campaign } as never, writes(instrumentKey));
    await pcTargetAdvance(ctxOf(first, scriptedTerminal("confirm"), fixedIds("r1-u")), {
      target: SUNSET_LATER,
    });
    restore();
    await first.close();
    const b = await openSession(dirs);
    expect(await moveClockBeneathEverything(b.campaign)).toMatchObject({ ok: true });
    const lose = crashWhen({ campaign: b.campaign } as never, () => true);
    const results = await reconcile(ctxOf(b, silent()));
    lose();
    expect(results.map((r) => r.status)).toEqual(["PC_TARGET_ADVANCE_OUTCOME_UNKNOWN"]);
    expect(b.isAmbiguous).toBe(true);
    expect(operatorStatus(b).pc_target_choices).toEqual([{ kind: "ADVANCE", status: "CONFIRMED" }]);
    await b.close();
    // after a fresh open the same proof closes it: the unknown outcome was a property of that moment, not a loss of the proof
    const c = await openSession(dirs);
    expect((await reconcile(ctxOf(c, silent()))).map((r) => r.status)).toEqual(["UNAVAILABLE"]);
    expect(operatorStatus(c).pc_target_choices).toEqual([]);
    await c.close();
  });
});

/** a plain, unbound, stage-free advance of canonical time: a clock publication of a different class than every opening under test */
const plainAdvance = (
  store: CampaignStore,
  id: string,
  target: CanonicalTime,
  providers = collectionProviders(),
) => {
  const seen = observed(store);
  return {
    ...seen,
    run: () => new TemporalCoordinator(seen.store, providers).advance(advanceToRequest(id, target)),
  };
};

describe("T-ACT2-R1 route controls: native collection", () => {
  const TARGET_VALUE = T0.value + 4 * TAU;

  it("holds the clock version from the first owned work stage, refuses a different class's clock publication, and the player's own retry seals once", async () => {
    const dir = tempDir();
    const s = await collectionCampaign({ dir });
    try {
      await confirmAndStart(s, ACT_A, 3);
      const tx = "tx-r1-native";
      // the work stages commit; the seal is lost: the opening and its owned effects are durable, the clock version is not published
      const restore = crashWhen(s, writes(temporalTransactionKey(tx)));
      try {
        expect((await advanceTo(s, TARGET_VALUE, tx)).ok).toBe(false);
      } finally {
        restore();
      }
      const holding = s.campaign.store.temporalCustody();
      expect(holding).toMatchObject({ transaction_id: tx, stationary_pc: expect.any(String) });
      expect(holding!.count).toBeGreaterThanOrEqual(1);
      // the owned work is earned and visible; time has not moved
      expect(sourceRemaining(s)).toBe(2);
      expect(reserveAmount(s)).toBe(3);
      const before = s.campaign.store.head();
      const version = s.coordinator.state()!.value;

      // a different class's clock publication is not admitted while the custodian's work stands unsealed, and writes nothing
      const other = plainAdvance(s.campaign.store, "tx-r1-native-other", atTime(TARGET_VALUE + 2));
      const refused = await other.run();
      expect(refused.ok).toBe(false);
      expect(other.refusals.some((r) => r.code === "CUSTODY_HELD")).toBe(true);
      expect(other.refusals.find((r) => r.code === "CUSTODY_HELD")!.message).toContain(
        "a clock publication is admitted while custody stands only as the custodian's matching seal",
      );
      // only its own bare opening is committed (never a work stage or a seal), and the custodian's standing is untouched
      expect(effects(other.committed)).toEqual([]);
      expect(s.campaign.store.head().revision).toBeLessThanOrEqual(before.revision + 1);
      expect(s.coordinator.state()!.value).toEqual(version);
      expect(s.campaign.store.temporalCustody()).toEqual(holding);
      expect(sourceRemaining(s)).toBe(2);

      // custody is re-derived by a cold open, never remembered
      await s.campaign.close();
      const reopened = await reopenCollection(dir);
      try {
        expect(reopened.campaign.verify()).toEqual([]);
        expect(reopened.campaign.store.temporalCustody()).toEqual(holding);
        // the custodian's exact retry seals; no work stage is applied twice
        const sealed = await advanceTo(reopened, TARGET_VALUE, tx);
        expect(sealed).toEqual({ ok: true, value: { status: "PC_TARGET_ADVANCE_COMMITTED" } });
        expect(reopened.campaign.store.temporalCustody()).toBeNull();
        expect(sourceRemaining(reopened)).toBe(2);
        expect(reserveAmount(reopened)).toBe(3);
        expect(reopened.coordinator.state()!.value.canonical_time).toEqual(atTime(TARGET_VALUE));
        // exact replay writes nothing, and a different lawful request now proceeds
        const head = reopened.campaign.store.head();
        expect(await advanceTo(reopened, TARGET_VALUE, tx)).toEqual({
          ok: true,
          value: { status: "PC_TARGET_ADVANCE_COMMITTED" },
        });
        expect(reopened.campaign.store.head()).toEqual(head);
        const later = plainAdvance(
          reopened.campaign.store,
          "tx-r1-native-later",
          atTime(TARGET_VALUE + 2),
        );
        expect((await later.run()).ok).toBe(true);
        expect(later.refusals).toEqual([]);
        expect(reopened.campaign.verify()).toEqual([]);
      } finally {
        await reopened.campaign.close();
      }
    } finally {
      await s.campaign.close().catch(() => undefined);
    }
  }, 240_000);

  it("the uninterrupted native advance never holds custody at rest: the record is null before and after, and non-null only across its effects", async () => {
    const dir = tempDir();
    const s = await collectionCampaign({ dir });
    try {
      await confirmAndStart(s, ACT_A, 3);
      expect(s.campaign.store.temporalCustody()).toBeNull();
      expect(await advanceTo(s, TARGET_VALUE, "tx-r1-native-ok")).toEqual({
        ok: true,
        value: { status: "PC_TARGET_ADVANCE_COMMITTED" },
      });
      expect(s.campaign.store.temporalCustody()).toBeNull();
      expect(sourceRemaining(s)).toBe(2);
      const held = journalOf(dir).filter((e) => e.temporal_custody != null);
      expect(held.length).toBeGreaterThanOrEqual(1);
      expect(held.every((e) => e.temporal_custody!.transaction_id === "tx-r1-native-ok")).toBe(
        true,
      );
      expect(journalOf(dir).at(-1)!.temporal_custody).toBeNull();
    } finally {
      await s.campaign.close();
    }
  }, 240_000);
});

describe("T-ACT2-R1 route controls: direct observation", () => {
  it("the packet stage of an observation holds the version; a clock publication of another class is refused; the same decision's retry seals without moving time", async () => {
    const { dirs } = await observationCampaign();
    const c = await openOrdinary(dirs.campaignDir);
    let decisionKey: string;
    let custody: TemporalCustodyProjection | null | undefined;
    try {
      const d = await decide(c);
      decisionKey = d.record.key;
      const real = c.store;
      // lose the seal (the transaction fact): the event and the packet stage are durable
      const cut: CampaignStore = new Proxy(real, {
        get(target, property) {
          if (property === "commit")
            return async (group: CommitGroup) => {
              const parsed = CommitGroupSchema.safeParse(group);
              if (
                parsed.success &&
                parsed.data.writes.some((w) => /^temporal\/transaction\//.test(w.key))
              )
                return {
                  ok: false,
                  error: { code: "UNKNOWN_OUTCOME", message: "simulated crash before the seal" },
                } as never;
              return target.commit(group);
            };
          const member = Reflect.get(target, property, target);
          return typeof member === "function" ? member.bind(target) : member;
        },
      });
      expect((await formObservedPacket(cut, decisionKey)).ok).toBe(false);
      custody = real.temporalCustody();
      expect(custody).toMatchObject({ count: 1, stationary_pc: null });
      expect(custody!.transaction_id.startsWith("observation-tx-")).toBe(true);
      expect(custody!.transaction_id).toBe(
        observationTransactionId(custody!.transaction_id.slice("observation-tx-".length)),
      );
      const before = real.head();
      // another class's clock publication is refused while the packet stage stands unsealed; nothing is written
      const other = plainAdvance(
        real,
        "tx-r1-observation-other",
        atTime(150),
        new StageProviderRegistry(),
      );
      expect((await other.run()).ok).toBe(false);
      expect(other.refusals.map((r) => r.code)).toContain("CUSTODY_HELD");
      expect(real.head().state_sha256).toBe(before.state_sha256);
    } finally {
      await c.close();
    }

    // cold reopen re-derives the same record, and the decision's own retry seals: time stays at the basis, the record clears
    const reopened = await openOrdinary(dirs.campaignDir);
    try {
      expect(reopened.verify()).toEqual([]);
      expect(reopened.store.temporalCustody()).toEqual(custody);
      const formed = await formObservedPacket(reopened.store, decisionKey);
      expect(formed.ok).toBe(true);
      if (formed.ok) {
        expect(formed.value.replayed).toBe(false);
        expect(formed.value.transaction_id).toBe(custody!.transaction_id);
      }
      expect(reopened.store.temporalCustody()).toBeNull();
      const state = new TemporalCoordinator(reopened.store, new StageProviderRegistry()).state()!
        .value;
      expect(state.canonical_time).toEqual(BASIS);
      // exact replay writes nothing; a different lawful request now proceeds
      const head = reopened.store.head();
      const replay = await formObservedPacket(reopened.store, decisionKey);
      expect(replay.ok && replay.value.replayed).toBe(true);
      expect(reopened.store.head()).toEqual(head);
      const later = plainAdvance(
        reopened.store,
        "tx-r1-observation-later",
        atTime(150),
        new StageProviderRegistry(),
      );
      expect((await later.run()).ok).toBe(true);
      expect(reopened.verify()).toEqual([]);
    } finally {
      await reopened.close();
    }
  }, 240_000);
});

describe("T-ACT2-R1 route controls: transfer progression and its sealed continuation", () => {
  const TX2 = "tx-r1-transfer-continuation";
  const transfer = (s: PcMoveSeeded, id: string) =>
    transferAdvance(trustedAdvance(s, { transaction: advanceTransaction(id) }));
  const laterThanDelivery: CanonicalTime = {
    unit: LOG_T_DELIVERY.unit,
    value: LOG_T_DELIVERY.value + 5,
  };

  it("a truthful unresolved stop settles its opening with no custody; its sealed continuation then holds the version across its own effects and only its own seal clears it", async () => {
    const dir = tempDir();
    const s = track(await relocatedCampaign(() => custodiedCampaign(dir)));
    // the delivery owner refuses: the opening seals a truthful DEPENDENCY_UNRESOLVED stop carrying a held continuation. No owned effect
    // committed, so it needed and left no custody.
    const refuse = refuseDeliveryStage(s);
    expect(await transfer(s, ADVANCE_TX)).toEqual(ADVANCE_COMMITTED);
    refuse();
    expect(custodyOf(s)).toBeNull();
    expect(s.coordinator.state()!.value.continuation).toMatchObject({
      from_transaction: ADVANCE_TX,
    });
    const versionAfterStop = s.campaign.store.getFact(TEMPORAL_STATE_KEY)!.version;

    // the new, separate choice consumes exactly that continuation: its delivery/destination/retirement effects are owned effects
    const lose = crashWhen(s, writes(temporalTransactionKey(TX2)));
    try {
      expect(await transfer(s, TX2)).toEqual(ADVANCE_UNKNOWN);
    } finally {
      lose();
    }
    const holding = custodyOf(s);
    expect(holding).toMatchObject({ transaction_id: TX2 });
    // it holds exactly the version its opening was opened at: the one the first stop's seal published
    expect(holding!.clock.version).toBe(versionAfterStop);
    expect(holding!.count).toBeGreaterThanOrEqual(1);
    expect(s.campaign.store.getFact(logisticsDeliveryKey(W, PC))).toBeDefined();

    // 1. the kernel's own held-continuation rule still refuses an unrelated, non-continuing clock publication first, write-free
    const plain = plainAdvance(
      s.campaign.store,
      "tx-r1-transfer-plain",
      laterThanDelivery,
      movementProviders(),
    );
    const plainAttempt = await plain.run();
    expect(plainAttempt).toMatchObject({ ok: false, error: { code: "CONTINUATION_HELD" } });
    expect(plain.committed).toEqual([]);
    // 2. a rival continuation of the same held predecessor, under another identity, cannot take the custodian's effects or its seal
    const rivalRequest = {
      ...advanceToRequest("tx-r1-transfer-rival", laterThanDelivery),
      continues: ADVANCE_TX,
      requested: {
        target: null,
        condition: {
          kind: "STOP_AFTER_BOUNDARY" as const,
          object_id: logisticsObjectId(REQUEST_ID),
          boundary_id: logisticsBoundaryId(REQUEST_ID),
        },
      },
    };
    const rival = observed(s.campaign.store);
    const rivalAttempt = await new TemporalCoordinator(rival.store, movementProviders()).advance(
      rivalRequest as never,
    );
    expect(rivalAttempt).toMatchObject({
      ok: false,
      error: {
        code: "CUSTODY_HELD",
        message:
          "a clock publication is admitted while custody stands only as the custodian's matching seal",
        details: { held_by: TX2, version: versionAfterStop },
      },
    });
    // the rival committed its own bare opening only: no work stage, no seal
    expect(rival.committed).toEqual([transactionAuthorityGroupId("tx-r1-transfer-rival")]);
    expect(effects(rival.committed)).toEqual([]);
    expect(custodyOf(s)).toEqual(holding);

    // the continuation's own exact retry settles it after a cold reopen; the held predecessor is consumed, never rewritten
    const reopened = await coldReopen(s, dir);
    expect(custodyOf(reopened)).toEqual(holding);
    expect(await transfer(reopened, TX2)).toEqual(ADVANCE_COMMITTED);
    expect(custodyOf(reopened)).toBeNull();
    expect(reopened.coordinator.transaction(TX2)!.value.continues).toBe(ADVANCE_TX);
    expect(reopened.coordinator.state()!.value.canonical_time).toEqual(LOG_T_DELIVERY);
    const sealedHead = head(reopened);
    expect(await transfer(reopened, TX2)).toEqual(ADVANCE_COMMITTED);
    expect(head(reopened)).toEqual(sealedHead);
    expect(reopened.campaign.verify()).toEqual([]);
    // and a different lawful request now proceeds
    const later = plainAdvance(
      reopened.campaign.store,
      "tx-r1-transfer-later",
      laterThanDelivery,
      movementProviders(),
    );
    expect((await later.run()).ok).toBe(true);
    expect(later.refusals).toEqual([]);
  }, 240_000);
});

describe("T-ACT2-R1 route controls: NULL-PC out-of-character advance", () => {
  it("holds the version across its owned delivery effects with no PC bound, refuses a rival clock publication, and the same choice seals once", async () => {
    const dir = tempDir();
    const s: LogSeeded = await seededNullPcCampaign(dir);
    let reopened: LogSeeded | undefined;
    try {
      await acceptCommitDispatchRegister(s);
      expect(s.campaign.binding()).toBeUndefined();
      const restore = crashWhenNull(s, writes(temporalTransactionKey(NULL_PC_TX)));
      try {
        expect(await advanceNull(trustedNullPcAdvance(s))).toEqual(NULL_PC_UNKNOWN);
      } finally {
        restore();
      }
      const holding = s.campaign.store.temporalCustody();
      // no PC is bound: the movement exclusion is not claimed, but the clock version is held
      expect(holding).toMatchObject({ transaction_id: NULL_PC_TX, stationary_pc: null });
      expect(holding!.count).toBeGreaterThanOrEqual(1);
      expect(
        s.campaign.store.getFact(logisticsDeliveryKey(FIXTURE_WORLD_ID, entityIdOf(REQ_1))),
      ).toBeDefined();

      // a rival clock publication of another class is refused while the effects stand unsealed
      const rival = observed(s.campaign.store);
      const rivalAttempt = await logCoordinator(rival.store).advance(
        advanceToRequest("tx-r1-null-rival", PROD_T1) as never,
      );
      expect(rivalAttempt).toMatchObject({ ok: false, error: { code: "CUSTODY_HELD" } });
      expect(effects(rival.committed)).toEqual([]);
      expect(s.campaign.store.temporalCustody()).toEqual(holding);

      await s.campaign.close();
      reopened = await reopenLogistics(dir);
      expect(reopened.campaign.verify()).toEqual([]);
      expect(reopened.campaign.store.temporalCustody()).toEqual(holding);
      expect(await advanceNull(trustedNullPcAdvance(reopened))).toEqual(NULL_PC_COMMITTED);
      expect(reopened.campaign.store.temporalCustody()).toBeNull();
      expect(reopened.coordinator.state()!.value.canonical_time).toEqual(PROD_T1);
      const sealedHead = reopened.campaign.store.head();
      expect(await advanceNull(trustedNullPcAdvance(reopened))).toEqual(NULL_PC_COMMITTED);
      expect(reopened.campaign.store.head()).toEqual(sealedHead);
    } finally {
      await (reopened ?? s).campaign.close().catch(() => undefined);
    }
  }, 240_000);
});

// -- Custody across a REAL interval checkpoint, and what a reopen costs as unrelated history grows ----------------------------------
const UNITS = [
  ["u-1", "u-2", "u-5"],
  ["u-1", "u-3", "u-5"],
];
/**
 * The first owned Population effect holds the clock version; `padding` unrelated, lawful owner writes then follow while it stands, so the
 * journal passes the checkpoint interval(s) with custody held across them. Nothing seals.
 */
async function heldAcrossHistory(dir: string, padding: number) {
  const s = await seededPopulationCampaign(dir);
  const store = s.campaign.store;
  await openAuthority(store, "tx-a01");
  await must(store.commit(groupFor(store)));
  const holding = store.temporalCustody();
  for (let i = 0; i < padding; i++)
    await must(
      store.commit(
        syntheticGroup(
          FIXTURE_CAMPAIGN,
          SYNTH_CRITERION_OWNER,
          5000 + i,
          CRITERION_KEY,
          criterion(POP_TP, UNITS[i % 2]!),
          store.getFact(CRITERION_KEY)!.version,
        ),
      ),
    );
  const head = store.head();
  await s.campaign.close();
  return { holding, head };
}
const manifestJson = (dir: string) =>
  JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as {
    head: { revision: number; checkpoint: { revision: number } };
  };
async function measuredOpen(dir: string, audit = false) {
  const io = attributingFs();
  try {
    const opened = await must(
      CanonicalCampaign.open(dir, {
        buildId: "r1-cost",
        extension: POPULATION_FIXTURE_EXTENSION,
        fs: io.fs,
        ...(audit ? { audit: true as const } : {}),
      }),
    );
    return { opened, io };
  } finally {
    io.restore();
  }
}

/** A native advance whose effects stand unsealed, started so that the interval checkpoint (revision 128) falls where the test chooses. */
async function nativeHeldAt(dir: string, headBefore: number, extra = 0) {
  const s = await collectionCampaign({ dir });
  await confirmAndStart(s, ACT_A, 3);
  let i = 0;
  while (s.campaign.store.head().revision < headBefore)
    await must(
      s.production.establishReserve({
        ...prodPublication(7000 + i),
        reserve: reserveInput(`pad-${i++}`, 7),
      }),
    );
  const tx = "tx-r1-straddle";
  const restore = crashWhen(s, writes(temporalTransactionKey(tx)));
  try {
    expect((await advanceTo(s, T0.value + 4 * TAU, tx)).ok).toBe(false);
  } finally {
    restore();
  }
  const holding = s.campaign.store.temporalCustody();
  // unrelated owner work after the effects, while custody stands
  for (let k = 0; k < extra; k++)
    await must(
      s.production.establishReserve({
        ...prodPublication(7500 + k),
        reserve: reserveInput(`later-${k}`, 7),
      }),
    );
  const head = s.campaign.store.head();
  await s.campaign.close();
  return { tx, holding, head };
}
const openCollectionAs = (dir: string, audit: boolean) =>
  CanonicalCampaign.open(dir, {
    buildId: "r1-reopen",
    extension: ACTOR_FIXTURE_EXTENSION,
    ...(audit ? { audit: true as const } : {}),
  });

describe("T-ACT2-R1 history: custody across a real interval checkpoint", () => {
  // checkpoint revision 128: [effects 126..128] all covered; [effect 1 at 128, 2 and 3 after] straddling; [129..131] none covered
  for (const [name, headBefore, covered] of [
    ["every owned effect precedes the checkpoint", 124, "3 of 3"],
    ["the checkpoint falls between the first and the later owned effects", 126, "1 of 3"],
    ["every owned effect follows the checkpoint", 127, "0 of 3"],
  ] as const)
    it(`${name} (${covered}): warm and strict reopen derive the same record, and the custodian's seal clears it`, async () => {
      const dir = tempDir();
      const { tx, holding, head } = await nativeHeldAt(dir, headBefore);
      expect(holding).toMatchObject({ transaction_id: tx, count: 3 });
      const manifest = manifestJson(dir);
      expect(manifest.head.checkpoint.revision).toBe(128);
      expect(manifest.head.revision).toBe(head.revision);
      const entries = journalOf(dir);
      const coveredStages = entries.filter(
        (e) => e.revision <= 128 && e.temporal_custody != null,
      ).length;
      expect(coveredStages).toBe(Number(covered[0]));

      for (const audit of [false, true]) {
        const opened = await must(openCollectionAs(dir, audit));
        try {
          expect(opened.verify(), audit ? "strict" : "warm").toEqual([]);
          expect(opened.store.temporalCustody(), audit ? "strict" : "warm").toEqual(holding);
          expect(opened.store.head()).toEqual(head);
        } finally {
          await opened.close();
        }
      }
      // the custodian's own exact retry seals it, and the journal then publishes null again
      const reopened = await reopenCollection(dir);
      try {
        expect(await advanceTo(reopened, T0.value + 4 * TAU, tx)).toEqual({
          ok: true,
          value: { status: "PC_TARGET_ADVANCE_COMMITTED" },
        });
        expect(reopened.campaign.store.temporalCustody()).toBeNull();
        expect(sourceRemaining(reopened)).toBe(2);
      } finally {
        await reopened.campaign.close();
      }
      expect(journalOf(dir).at(-1)!.temporal_custody).toBeNull();
      const after = await must(openCollectionAs(dir, true));
      try {
        expect(after.verify()).toEqual([]);
        expect(after.store.temporalCustody()).toBeNull();
      } finally {
        await after.close();
      }
    }, 240_000);

  it("altered, stripped or absent publication evidence is refused or re-derived, never trusted: boundary entry, tail entry and checkpoint files", async () => {
    const dir = tempDir();
    const { holding, head } = await nativeHeldAt(dir, 126);
    const journal = join(dir, "journal.jsonl");
    const original = readFileSync(journal, "utf8");
    const lines = original.split("\n").filter(Boolean);
    const at128 = lines.findIndex((l) => (JSON.parse(l) as { revision: number }).revision === 128);
    const at129 = at128 + 1;
    // `temporal_custody` is the last key of the canonically sorted entry line
    const PROJECTION = /,"temporal_custody":.*(?=\}$)/;
    // every edit keeps the file's byte length, so the refusal is the custody evidence's own and not a truncated or grown journal
    const blank = (text: string, replacement: string): string =>
      replacement + " ".repeat(text.length - replacement.length);
    const edits: Record<string, (line: string) => string> = {
      count: (l) => l.replace(/"count":[123]/, '"count":9'),
      stripped: (l) => l.replace(PROJECTION, (m) => blank(m, "")),
      nulled: (l) => l.replace(PROJECTION, (m) => blank(m, ',"temporal_custody":null')),
    };
    const attempt = async (index: number, edit: (line: string) => string) => {
      const edited = lines.map((l, i) => (i === index ? edit(l) : l));
      expect(edited[index]!.length).toBe(lines[index]!.length);
      expect(edited[index]).not.toBe(lines[index]);
      writeFileSync(journal, edited.join("\n") + "\n");
      try {
        const r = await openCollectionAs(dir, false);
        if (r.ok) {
          const verify = r.value.verify();
          await r.value.close();
          return { opened: true, verify: verify.length };
        }
        return { opened: false, code: r.error.code, message: r.error.message };
      } finally {
        writeFileSync(journal, original);
      }
    };
    const boundary = {
      opened: false,
      code: "INTEGRITY_JOURNAL",
      message: "checkpoint/index/tail verification failed",
    };
    const tail = {
      opened: false,
      code: "REPLAY_MISMATCH",
      message: "entry hash does not match content",
    };
    // the entry the checkpoint's seed is read from is authenticated against the manifest; a tail entry is replayed and re-derived
    expect(await attempt(at128, edits.count!)).toEqual(boundary);
    expect(await attempt(at128, edits.stripped!)).toEqual(boundary);
    expect(await attempt(at128, edits.nulled!)).toEqual(boundary);
    expect(await attempt(at129, edits.count!)).toEqual(tail);
    expect(await attempt(at129, edits.stripped!)).toEqual(tail);
    expect(await attempt(at129, edits.nulled!)).toEqual(tail);
    // absent / altered checkpoint evidence on copies of the package
    const probeCopy = async (
      change: (copy: string) => void,
      audit = false,
    ): Promise<Record<string, unknown>> => {
      const copy = tempDir();
      rmSync(copy, { recursive: true, force: true });
      cpSync(dir, copy, { recursive: true });
      change(copy);
      const r = await openCollectionAs(copy, audit);
      if (!r.ok) return { opened: false, code: r.error.code, message: r.error.message };
      const out = {
        opened: true,
        sameRecord: isDeepStrictEqual(r.value.store.temporalCustody(), holding),
        sameHead: isDeepStrictEqual(r.value.store.head(), head),
        verify: r.value.verify().length,
      };
      await r.value.close();
      return out;
    };
    const state128 = "state.0000000128.json";
    const dropHistory = (c: string) => {
      rmSync(join(c, "history"), { recursive: true, force: true });
      mkdirSync(join(c, "history"), { recursive: true });
    };
    const evidence = {
      untouched: await probeCopy(() => undefined),
      untouchedStrict: await probeCopy(() => undefined, true),
      noHistory: await probeCopy(dropHistory),
      noHistoryStrict: await probeCopy(dropHistory, true),
      noState: await probeCopy((c) => rmSync(join(c, state128))),
      alteredState: await probeCopy((c) => {
        const f = join(c, state128);
        const doc = JSON.parse(readFileSync(f, "utf8")) as {
          facts: { key: string; value: { canonical_time: { value: number } } }[];
        };
        doc.facts.find((fact) => fact.key === TEMPORAL_STATE_KEY)!.value.canonical_time.value += 1;
        writeFileSync(f, JSON.stringify(doc));
      }),
    };
    const same = { opened: true, sameRecord: true, sameHead: true, verify: 0 };
    // positive controls: the untouched package opens warm and strict and derives the identical record at the identical head
    expect(evidence.untouched).toEqual(same);
    expect(evidence.untouchedStrict).toEqual(same);
    // absent or altered checkpoint evidence fails closed with the loader's own reason, even under the strict audit
    expect(evidence.noHistory).toEqual(boundary);
    expect(evidence.noHistoryStrict).toEqual(boundary);
    expect(evidence.noState).toEqual({
      opened: false,
      code: "MISSING_STATE",
      message: "checkpoint state missing",
    });
    expect(evidence.alteredState).toEqual({
      opened: false,
      code: "INTEGRITY_STATE",
      message: "checkpoint state digest mismatch",
    });
  }, 240_000);
});

describe("T-ACT2-R1 cost: what custody adds to a reopen and to an admission stays bounded as unrelated history grows", () => {
  /** the same unrelated history, with or without the opening's owned effect standing across it */
  async function bareAcrossHistory(dir: string, padding: number) {
    const s = await seededPopulationCampaign(dir);
    const store = s.campaign.store;
    await openAuthority(store, "tx-a01");
    for (let i = 0; i < padding; i++)
      await must(
        store.commit(
          syntheticGroup(
            FIXTURE_CAMPAIGN,
            SYNTH_CRITERION_OWNER,
            5000 + i,
            CRITERION_KEY,
            criterion(POP_TP, UNITS[i % 2]!),
            store.getFact(CRITERION_KEY)!.version,
          ),
        ),
      );
    await s.campaign.close();
  }
  const manifestBytes = (dir: string) =>
    JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as {
      head: {
        revision: number;
        journal_bytes: number;
        checkpoint: { revision: number; journal_bytes: number };
      };
    };
  async function reopenCost(dir: string) {
    const m = manifestBytes(dir);
    const warm = await measuredOpen(dir);
    const out = {
      head: m.head.revision,
      tail: m.head.revision - m.head.checkpoint.revision,
      tailBytes: m.head.journal_bytes - m.head.checkpoint.journal_bytes,
      warm: {
        addressed: warm.io.journal.length,
        bulkCalls: warm.io.bulk.calls,
        bulkBytes: warm.io.bulk.bytes,
        indexNodes: warm.io.index.length,
        record: warm.opened.store.temporalCustody(),
      },
      strict: { bulkBytes: 0, journalBytes: m.head.journal_bytes, record: undefined as unknown },
    };
    await warm.opened.close();
    const strict = await measuredOpen(dir, true);
    out.strict = {
      bulkBytes: strict.io.bulk.bytes,
      journalBytes: m.head.journal_bytes,
      record: strict.opened.store.temporalCustody(),
    };
    await strict.opened.close();
    return out;
  }
  /** admissions after a warm reopen, each judged by the journal entries and index nodes it had to read from disk */
  async function admissionCost(dir: string) {
    const io = attributingFs();
    const opened = await must(
      CanonicalCampaign.open(dir, {
        buildId: "r1-cost",
        extension: POPULATION_FIXTURE_EXTENSION,
        fs: io.fs,
      }),
    );
    const store = opened.store;
    const mark = () => ({
      addressed: io.journal.length,
      index: io.index.length,
      bulk: io.bulk.calls,
    });
    const phase = async <T>(run: () => Promise<T>) => {
      const before = mark();
      const result = await run();
      const after = mark();
      return {
        result,
        addressed: after.addressed - before.addressed,
        index: after.index - before.index,
        bulk: after.bulk - before.bulk,
      };
    };
    try {
      const unrelated = await phase(async () =>
        store.commit(
          syntheticGroup(
            FIXTURE_CAMPAIGN,
            SYNTH_CRITERION_OWNER,
            9000,
            CRITERION_KEY,
            criterion(POP_TP, UNITS[0]!),
            store.getFact(CRITERION_KEY)!.version,
          ),
        ),
      );
      const rival = await phase(async () =>
        popCoordinator(store).advance(advanceToRequest("tx-rival", POP_TP)),
      );
      const seal = await phase(async () =>
        popCoordinator(store).advance(advanceToRequest("tx-a01", POP_TP)),
      );
      return { unrelated, rival, seal, afterSeal: store.temporalCustody() };
    } finally {
      await opened.close();
      io.restore();
    }
  }

  it("reopen: the tail is the only bulk replay, the custody proof is a constant number of addressed reads, and a strict audit is the existing history-proportional cost", async () => {
    const run = async (padding: number, hold: boolean) => {
      const dir = tempDir();
      let holding: unknown = null;
      if (hold) holding = (await heldAcrossHistory(dir, padding)).holding;
      else await bareAcrossHistory(dir, padding);
      return { dir, holding, ...(await reopenCost(dir)) };
    };
    const heldSmall = await run(140, true);
    const heldLarge = await run(396, true);
    const bareSmall = await run(140, false);
    const bareLarge = await run(396, false);
    expect(heldLarge.head).toBeGreaterThan(2.5 * heldSmall.head);
    for (const r of [heldSmall, heldLarge, bareSmall, bareLarge]) {
      // a warm open replays exactly the tail past its checkpoint (one bulk read of exactly those bytes) and never the covered history
      expect(r.warm.bulkCalls).toBe(1);
      expect(r.warm.bulkBytes).toBe(r.tailBytes);
      expect(r.tail).toBeLessThan(128);
      // a strict audit reads the whole published journal, as it did before this repair
      expect(r.strict.bulkBytes).toBe(r.strict.journalBytes);
    }
    // custody is re-derived identically warm and strict; an opening with no owned effect holds nothing
    for (const r of [heldSmall, heldLarge]) {
      expect(r.warm.record).toEqual(r.holding);
      expect(r.strict.record).toEqual(r.holding);
    }
    for (const r of [bareSmall, bareLarge]) {
      expect(r.warm.record).toBeNull();
      expect(r.strict.record).toBeNull();
    }
    // the same tail shape costs the same bulk bytes whatever the history behind the checkpoint
    expect(heldLarge.tail).toBe(heldSmall.tail);
    expect(Math.abs(heldLarge.warm.bulkBytes - heldSmall.warm.bulkBytes)).toBeLessThanOrEqual(
      heldSmall.warm.bulkBytes * 0.01,
    );
    // what custody adds to a warm open: the same number of addressed journal reads at either history size, and no more than a few
    const addedSmall = heldSmall.warm.addressed - bareSmall.warm.addressed;
    const addedLarge = heldLarge.warm.addressed - bareLarge.warm.addressed;
    expect(addedLarge).toBe(addedSmall);
    expect(addedSmall).toBeGreaterThan(0);
    expect(addedSmall).toBeLessThanOrEqual(16);
    // those reads are index lookups: their node count follows the index depth, never the history length
    const nodesSmall = heldSmall.warm.indexNodes - bareSmall.warm.indexNodes;
    const nodesLarge = heldLarge.warm.indexNodes - bareLarge.warm.indexNodes;
    expect(nodesLarge).toBeLessThanOrEqual(2 * nodesSmall);
    console.info(
      `T-ACT2-R1 COST reopen ${JSON.stringify({
        heads: [heldSmall.head, heldLarge.head],
        tail: heldSmall.tail,
        warmBulkBytes: [heldSmall.warm.bulkBytes, heldLarge.warm.bulkBytes],
        bareBulkBytes: [bareSmall.warm.bulkBytes, bareLarge.warm.bulkBytes],
        addressedReadsAdded: [addedSmall, addedLarge],
        indexNodesAdded: [nodesSmall, nodesLarge],
        strictBytes: [heldSmall.strict.bulkBytes, heldLarge.strict.bulkBytes],
      })}`,
    );
  }, 600_000);

  it("each entry carries a constant-size projection: 24 bytes while empty, the same few hundred bytes while held, whatever the history behind it", async () => {
    const small = tempDir();
    const large = tempDir();
    await heldAcrossHistory(small, 140);
    await heldAcrossHistory(large, 396);
    const bare = tempDir();
    await bareAcrossHistory(bare, 140);
    const NULL_FIELD = ',"temporal_custody":null';
    expect(Buffer.byteLength(NULL_FIELD)).toBe(24);
    const projectionBytes = (dir: string) =>
      new Set(
        journalOf(dir)
          .filter((e) => e.temporal_custody != null)
          .map((e) => Buffer.byteLength(JSON.stringify(e.temporal_custody))),
      );
    // every held entry, in a short and in a long history alike, carries a projection of one and the same size
    expect([...projectionBytes(small)]).toHaveLength(1);
    expect(projectionBytes(large)).toEqual(projectionBytes(small));
    expect([...projectionBytes(small)][0]!).toBeLessThan(1500);
    // an empty record costs exactly the null field on every entry
    const lines = readFileSync(join(bare, "journal.jsonl"), "utf8").split("\n").filter(Boolean);
    expect(lines.length).toBeGreaterThan(100);
    expect(lines.every((l) => l.endsWith(`${NULL_FIELD}}`))).toBe(true);
  }, 600_000);

  it("admissions after a warm reopen read a history-independent number of journal entries and never scan: unrelated work reads none, the rival's refusal and the custodian's seal read a few", async () => {
    const small = tempDir();
    const large = tempDir();
    await heldAcrossHistory(small, 140);
    await heldAcrossHistory(large, 396);
    const a = await admissionCost(small);
    const b = await admissionCost(large);
    for (const r of [a, b]) {
      expect(r.unrelated.result.ok).toBe(true);
      expect(r.unrelated.addressed).toBe(0);
      expect(r.rival.result.ok).toBe(false);
      expect(r.seal.result.ok).toBe(true);
      expect(r.afterSeal).toBeNull();
      // no admission reads the journal in bulk, whatever it concerns
      expect([r.unrelated.bulk, r.rival.bulk, r.seal.bulk]).toEqual([0, 0, 0]);
    }
    // the same admissions on a history 2.6x as long read the same number of entries
    expect(b.rival.addressed).toBe(a.rival.addressed);
    expect(b.seal.addressed).toBe(a.seal.addressed);
    expect(a.seal.addressed).toBeLessThanOrEqual(12);
    // index nodes follow depth, not length
    expect(b.rival.index).toBeLessThanOrEqual(2 * a.rival.index);
    expect(b.seal.index).toBeLessThanOrEqual(2 * a.seal.index);
    console.info(
      `T-ACT2-R1 COST admissions ${JSON.stringify({
        unrelated: [a.unrelated.addressed, b.unrelated.addressed],
        rival: [
          [a.rival.addressed, a.rival.index],
          [b.rival.addressed, b.rival.index],
        ],
        seal: [
          [a.seal.addressed, a.seal.index],
          [b.seal.addressed, b.seal.index],
        ],
      })}`,
    );
  }, 600_000);
});

/**
 * IF-6b stage credit under the running custody policy, on the one lawful source-backed route this build has: the Workshop's Lane X with
 * its signed disposable owner sources (the same fixture tests/integration/b3-lane-x.test.ts drives). Nothing here is synthesized: the five
 * credited stages are the owners' own, advanced by `advanceWorkshopWaitStage`, and the seal is the wait's own `sealOwn`. The custody
 * expectations are stated from the ratified rule (a bare marker and OPEN hold nothing; the first durably committed attributable owned
 * effect holds the version for the wait's transaction; each later one extends it; only the wait's own seal clears it) and never read back
 * from the record they judge.
 */
describe("T-ACT2-R1 IF-6b stage credit: the signed disposable Workshop Lane X under the running custody policy", () => {
  it.each(["positive", "interrupted"] as const)(
    "%s: nothing is held until the first credited stage, each later credit extends it, a reopen derives the same record, and the wait's own seal clears it",
    async (mode) => {
      const interrupted = mode === "interrupted";
      let signed!: ReturnType<typeof signedWorkshopLaneX>;
      const h = await openWorkshop("glassbell", {
        laneX(keys) {
          signed = signedWorkshopLaneX(keys, true);
          return signed.fixture;
        },
      });
      const proof = proofOf();
      const x = (gmWaitX("session-original-1", "1") as { x: string }).x;
      const earned = { unit: WORKSHOP_SECOND, value: 600 };
      const target = { ...earned, value: interrupted ? 900 : 600 };
      const policy = {
        catalogueSha256: GM_WAIT_CATALOGUE_CURRENT_SHA256,
        historyVerificationId: h.admission.historyVerificationId!,
        kernelRule: factKind("temporal_state").rule,
      };
      let active = h.campaign;
      let store = active.store;
      let clock = new GmWaitCustody(store, policy);
      const tx = txOf(x);
      try {
        // the policy is in force from genesis (a store with no policy answers undefined, not null), and nothing is held at rest
        expect(store.temporalCustody()).toBeNull();
        const duty = store.listFacts().find((f) => WorkshopDutySchema.safeParse(f.value).success)!;
        const root = signed.authorize(workshopView(store), x, duty.key);
        const publisher = new WorkshopNoticeAdapter(
          store,
          policy.historyVerificationId,
          signed.fixture.noticeSource,
        );
        const enrolled = await must(publisher.enrol(x, duty.key)!);
        const enrolment = store
          .listFacts()
          .find(
            (f) =>
              f.provenance.group_id === enrolled.receipt.group_id &&
              WorkshopNoticeEnrolmentSchema.safeParse(f.value).success,
          )!;
        const operation = store.getFact(h.charterInput.production_operation)!;
        const object = workshopNoticeTemporalObject(enrolment, operation)!;
        if (registersLegacyNoticeObject(h.admission.historyVerificationId))
          await must(h.register.registerObject({ ...openingPublication("notice-object"), object }));
        await must(
          clock.publishMarker({
            proof,
            initialRequestSha256: root,
            request: {
              cause: "fixture:addressed-notice",
              triggerRef: "fixture:request",
              target,
              publication: { basis: "fixture-basis", secrecy: "fixture-sealed" },
            },
            preparation: {
              kind: "OWNER_PENDING_ENROLMENT" as const,
              owner: enrolment.owner,
              fact: {
                key: enrolment.key,
                version: enrolment.version,
                group_id: enrolment.provenance.group_id,
              },
              digest: sha256Canonical(enrolment.value),
            },
          }),
        );
        // a bare MARKED wait holds nothing; neither does the OPEN that follows it, which has not yet credited a stage
        expect(store.temporalCustody()).toBeNull();
        await must(clock.open(proof));
        expect(store.temporalCustody()).toBeNull();
        // a foreign caller's claim to a stage of the wait is refused as unsourced, takes no custody and writes nothing
        const beforeClaim = store.head();
        expect(
          await store.commit({
            ...foreignGroup(333),
            campaign_id: h.campaignId,
            cause: "transaction:" + tx,
          }),
        ).toMatchObject({
          ok: false,
          error: { details: { reason: "GM_WAIT_STAGE_CLAIM_UNSOURCED" } },
        });
        expect(store.head()).toEqual(beforeClaim);
        expect(store.temporalCustody()).toBeNull();
        if (interrupted) {
          // an interruption the owner cannot compare is UNRESOLVED: nothing is credited, so nothing is held
          const originalDue = if6b.if6bDueForOpenWait;
          const incomparable = vi
            .spyOn(if6b, "if6bDueForOpenWait")
            .mockImplementationOnce((...args) =>
              originalDue(...args)!.map((due, i) =>
                i === 0
                  ? {
                      ...due,
                      entry: { ...due.entry, at: { ...due.entry.at, unit: "other-clock" } },
                    }
                  : due,
              ),
            );
          const head = store.head();
          try {
            expect(await advanceWorkshopWaitStage(store, x, signed.fixture.noticeSource)).toEqual({
              status: "UNRESOLVED",
            });
          } finally {
            incomparable.mockRestore();
          }
          expect(store.head()).toEqual(head);
          expect(store.temporalCustody()).toBeNull();
        }
        const credited: string[] = [];
        const accumulators: string[] = [];
        for (let n = 0; n < 5; n++) {
          const next = await advanceWorkshopWaitStage(store, x, signed.fixture.noticeSource);
          expect(next.status).toBe("STAGE");
          if (next.status !== "STAGE" || !next.result.ok) throw new Error(JSON.stringify(next));
          credited.push(next.result.value.receipt.group_id);
          // the first credited stage holds the clock version for the wait's transaction; each later one extends it by exactly one effect
          const held = store.temporalCustody() as TemporalCustodyProjection;
          expect(held, `after credited stage ${n + 1}`).toMatchObject({
            transaction_id: tx,
            count: n + 1,
            stationary_pc: null,
          });
          expect(held.first.group_id).toBe(credited[0]);
          expect(held.latest.group_id).toBe(credited[n]);
          expect(accumulators).not.toContain(held.accumulator);
          accumulators.push(held.accumulator);
          if (interrupted && n === 3) {
            // a caller's own copy of the next stage is refused as unsourced: custody and the journal are exactly as they were
            const before = store.head();
            const record = store.temporalCustody();
            const early = foreignGroup(334);
            expect(
              await store.commit({
                ...early,
                campaign_id: h.campaignId,
                cause: "transaction:" + tx,
              }),
            ).toMatchObject({
              ok: false,
              error: { details: { reason: "GM_WAIT_STAGE_CLAIM_UNSOURCED" } },
            });
            expect(store.head()).toEqual(before);
            expect(isDeepStrictEqual(store.temporalCustody(), record)).toBe(true);
          }
          if (n === 0 || n === 2) {
            // a cold reopen (warm at the first credit, a strict audit at the third) derives the very same record from the journal
            const headBefore = store.head();
            const record = store.temporalCustody();
            await active.close();
            active = await must(h.reopen(n === 2 ? { audit: true } : undefined));
            store = active.store;
            clock = new GmWaitCustody(store, policy);
            expect(store.head()).toEqual(headBefore);
            expect(
              isDeepStrictEqual(store.temporalCustody(), record),
              `reopen after ${n + 1}`,
            ).toBe(true);
            expect(clock.status(h.source.pc.id).state).toBe("ACTIVE");
          }
        }
        expect(await advanceWorkshopWaitStage(store, x, signed.fixture.noticeSource)).toEqual({
          status: "READY_TO_SEAL",
        });
        // the wait's own seal accounts for exactly the credited stages and clears the custody
        const receipt = await must(clock.sealOwn(x));
        expect(store.temporalCustody()).toBeNull();
        const seal = GmWaitStoredTransactionSchema.parse(
          store.getFact(temporalTransactionKey(tx))!.value,
        );
        expect(seal.stages.map((r) => r.group_id)).toEqual(credited);
        expect(seal.outcome).toMatchObject(
          interrupted
            ? { stop_reason: "INTERRUPTED", actual_stop: earned }
            : { stop_reason: "TARGET_REACHED", actual_stop: target },
        );
        if (interrupted) {
          // resume: a cold reopen derives no custody, and the seal's retry answers by its original receipt without a write
          const head = store.head();
          await active.close();
          active = await must(h.reopen());
          store = active.store;
          clock = new GmWaitCustody(store, policy);
          expect(store.head()).toEqual(head);
          expect(store.temporalCustody()).toBeNull();
          expect(await clock.sealOwn(x)).toMatchObject({
            ok: true,
            value: { receipt: receipt.receipt, replayed: true },
          });
          expect(store.head()).toEqual(head);
        }
      } finally {
        await active.close();
      }
    },
    600_000,
  );
});

// -- The ordinary stationary route is rederived at the raw cut, never taken from a claim ----------------------------------------------
// A raw caller can hand the coordinator any basis it likes (the trusted gateway is not the only route to the common gate). What the gate
// admits as an ordinary stationary opening, or as an ordinary stage-free seal, is decided by the gate: the claim is the operative binding
// among the group's reads; the exact key set, every pin's committed version and the stationary eligibility of the pinned facts are
// rederived from the committed state. A group that does not read the binding claims nothing and keeps its own class's admission.
describe("T-ACT2-R1 the raw ordinary stationary route is rederived at the raw cut", () => {
  const rawOrdinary = (id: string, target: CanonicalTime) => ({
    ...(pcTargetTransaction(id) as Record<string, unknown>),
    continues: null,
    requested: { target, condition: null },
  });
  type Pin = { key: string; version: number };
  /** the trusted derivation's own basis for the present facts, edited into a claim the gateway would never make */
  const claim = (s: PcMoveSeeded, id: string, edit: (pins: Pin[]) => Pin[] = (p) => p) => {
    const live = deriveStationaryTargetBasis(s.campaign.store, id, PC);
    if (!live) throw new Error("the fixture PC has no stationary custody to derive a basis from");
    return issueStationaryTargetBasis({
      pc_id: PC,
      reads: edit(live.reads.map((r) => ({ ...r }))),
      depends_on: live.depends_on,
    });
  };
  const raw = (
    s: { readonly campaign: { readonly store: CampaignStore } },
    id: string,
    target: CanonicalTime,
    basis?: ReturnType<typeof claim>,
  ) =>
    new TemporalCoordinator(s.campaign.store, ownerProviders()).advance(
      rawOrdinary(id, target) as never,
      basis ? ({ stationaryBasis: basis } as never) : undefined,
    );
  const bindingOnly = (pins: Pin[]) => pins.filter((p) => p.key === PLAYER_CHARACTER_BINDING_KEY);
  const without = (key: string) => (pins: Pin[]) => pins.filter((p) => p.key !== key);
  const foreignPin = (pins: Pin[]) =>
    pins.map((p) =>
      p.key === pcMovementRequestKey(PC)
        ? { ...p, key: pcMovementRequestKey("actor-not-the-pc") }
        : p,
    );
  const duplicated = (pins: Pin[]) => [...pins, pins[1]!];
  const instrumentVersion = (s: PcMoveSeeded) => s.campaign.store.getFact(instrumentKey)!.version;
  const HELD_AT_EFFECT = "the stationary basis pinned by the opening is no longer exact";
  const HELD_AT_SEAL = "the stationary basis carried by the seal is not exact and eligible";

  it("refuses a raw claim whose proof is omitted or mismatched before any owned effect; the exact claim is held for the PC and seals, and a claim of nothing keeps the other class", async () => {
    const dir = tempDir();
    const s = track(await stationarySunsetPcCampaign(SUNSET_AT, "registered", dir));
    const cases: readonly (readonly [string, (p: Pin[]) => Pin[]])[] = [
      ["binding read alone: every other pin omitted", bindingOnly],
      ["the PC's request pin omitted", without(pcMovementRequestKey(PC))],
      ["a foreign key in the request pin's place", foreignPin],
      ["a pin presented twice", duplicated],
    ];
    for (const [i, [label, edit]] of cases.entries()) {
      const id = `tx-r1-raw-claim-${i}`;
      const before = head(s);
      const refused = await raw(s, id, atTime(300), claim(s, id, edit));
      expect(refused, label).toMatchObject({ ok: false, error: { code: "CUSTODY_HELD" } });
      expect(refused.ok ? "" : refused.error.message, label).toContain(HELD_AT_EFFECT);
      // nothing but the bare opening was published: no owned effect, no seal, no custody
      expect(custodyOf(s), label).toBeNull();
      expect(instrumentVersion(s), label).toBe(1);
      expect(sealOf(s, id), label).toBeUndefined();
      expect(head(s).revision - before.revision, label).toBeLessThanOrEqual(1);
    }
    // the exact claim: the first owned effect holds the version FOR the PC
    const id = "tx-r1-raw-claim-exact";
    const restore = crashWhen(s, writes(temporalTransactionKey(id)));
    try {
      expect(await raw(s, id, atTime(300), claim(s, id))).toMatchObject({
        ok: false,
        error: { code: "UNKNOWN_OUTCOME" },
      });
    } finally {
      restore();
    }
    expect(custodyOf(s)).toMatchObject({ transaction_id: id, stationary_pc: PC });
    expect(instrumentVersion(s)).toBe(2);
    // the same claim, re-presented, seals
    expect(await raw(s, id, atTime(300), claim(s, id))).toMatchObject({ ok: true });
    expect(custodyOf(s)).toBeNull();
    expect(s.campaign.verify()).toEqual([]);
  });

  it("a raw opening that claims nothing is the other class: it holds the version without a PC exclusion", async () => {
    const dir = tempDir();
    const s = track(await stationarySunsetPcCampaign(SUNSET_AT, "registered", dir));
    const id = "tx-r1-raw-no-claim";
    const restore = crashWhen(s, writes(temporalTransactionKey(id)));
    try {
      expect(await raw(s, id, atTime(300))).toMatchObject({
        ok: false,
        error: { code: "UNKNOWN_OUTCOME" },
      });
    } finally {
      restore();
    }
    expect(custodyOf(s)).toMatchObject({ transaction_id: id, stationary_pc: null });
    expect(await raw(s, id, atTime(300))).toMatchObject({ ok: true });
    expect(custodyOf(s)).toBeNull();
  });

  describe("pins that are exact but state a PC that is not stationary-eligible", () => {
    const states: readonly (readonly [string, () => Promise<PcMoveSeeded>])[] = [
      [
        "willingness committed, nothing else begun",
        async () => {
          const s = track(await stationarySunsetPcCampaign(SUNSET_AT, "registered", tempDir()));
          await must(commitMove(s, 1));
          return s;
        },
      ],
      [
        "in transfer",
        async () =>
          track(
            await relocatedCampaign(() =>
              stationarySunsetPcCampaign(SUNSET_AT, "registered", tempDir()),
            ),
          ),
      ],
    ];
    for (const [label, make] of states) {
      it(`${label}: the gateway refuses it, and so does the raw cut, before any owned effect`, async () => {
        const s = await make();
        const before = head(s);
        expect(await advancePcTarget(trustedPcTarget(s))).toEqual(JSON.parse(PC_TARGET_REFUSAL));
        expect(head(s)).toEqual(before);
        // the pins are the exact committed versions, so this is a claim the pin-exactness proof alone would have admitted
        const id = "tx-r1-raw-ineligible";
        const basis = claim(s, id);
        expect(basis.reads.map((r) => r.key)).toContain(PLAYER_CHARACTER_BINDING_KEY);
        const refused = await raw(s, id, atTime(300), basis);
        expect(refused).toMatchObject({ ok: false, error: { code: "CUSTODY_HELD" } });
        expect(refused.ok ? "" : refused.error.message).toContain(HELD_AT_EFFECT);
        expect(custodyOf(s)).toBeNull();
        expect(instrumentVersion(s)).toBe(1);
        expect(sealOf(s, id)).toBeUndefined();
        // the same PC's unrelated class is unaffected: the same request claiming nothing is admitted
        expect(await raw(s, "tx-r1-raw-ineligible-other", atTime(300))).toMatchObject({ ok: true });
      });
    }

    it("a handover settled at its committed destination with a retired transfer is eligible: the raw cut holds it for the PC, as the gateway does", async () => {
      const dir = tempDir();
      const s = track(
        await relocatedCampaign(() => stationarySunsetPcCampaign(SUNSET_LATER, "registered", dir)),
      );
      await must(transferAdvance(trustedAdvance(s)));
      expect(s.logistics.transfer(W, PC)?.value.state.status).toBe("RETIRED");
      const id = PC_TARGET_TX;
      const target = atTime(SUNSET_LATER.value + 100);
      const restore = crashWhen(s, writes(temporalTransactionKey(id)));
      try {
        expect(await raw(s, id, target, claim(s, id))).toMatchObject({
          ok: false,
          error: { code: "UNKNOWN_OUTCOME" },
        });
      } finally {
        restore();
      }
      expect(custodyOf(s)).toMatchObject({ transaction_id: id, stationary_pc: PC });
      // the gateway, presented the very choice, agrees the PC is eligible and seals it exactly
      expect(await advancePcTarget(trustedPcTarget(s, { target }))).toEqual(PC_TARGET_COMMITTED);
      expect(custodyOf(s)).toBeNull();
      expect(s.campaign.verify()).toEqual([]);
    });
  });

  it("an ORIGINAL first-activation custody at its origin is eligible: the raw cut holds the clock version for its PC", async () => {
    const s = await originalSunsetCampaign(SUNSET_MID);
    try {
      const id = "tx-r1-raw-original";
      const live = deriveStationaryTargetBasis(s.campaign.store, id, ORIGINAL_PC_ID)!;
      expect(stationaryPcOfOpening(live.reads, (k) => s.campaign.store.getFact(k))).toBe(
        ORIGINAL_PC_ID,
      );
      const restore = crashWhen(
        { campaign: s.campaign } as never,
        writes(temporalTransactionKey(id)),
      );
      try {
        expect(
          await raw(
            s,
            id,
            atTime(300),
            issueStationaryTargetBasis({
              pc_id: ORIGINAL_PC_ID,
              reads: live.reads,
              depends_on: live.depends_on,
            }),
          ),
        ).toMatchObject({ ok: false, error: { code: "UNKNOWN_OUTCOME" } });
      } finally {
        restore();
      }
      expect(s.campaign.store.temporalCustody()).toMatchObject({
        transaction_id: id,
        stationary_pc: ORIGINAL_PC_ID,
      });
    } finally {
      await s.campaign.close();
    }
  });

  it("rederives exactly the gateway's eligibility across the whole movement lifecycle, from the pinned facts alone", async () => {
    const s = track(await stationarySunsetPcCampaign(null, "no-sunset", tempDir()));
    // what the raw cut would classify the PC as, for the pins the trusted derivation takes from the facts as they stand
    const rawVerdict = () => {
      const basis = deriveStationaryTargetBasis(s.campaign.store, "tx-r1-lifecycle", PC)!;
      return stationaryPcOfOpening(basis.reads, (k) => s.campaign.store.getFact(k));
    };
    // what the gateway says of the same choice: a refusal writes nothing, an admission seals a stage-free advance
    const gatewayAdmits = async (target: CanonicalTime) => {
      const before = head(s);
      const result = await advancePcTarget(
        trustedPcTarget(s, {
          target,
          transaction: pcTargetTransaction(`tx-r1-life-${target.value}`),
        }),
      );
      if (JSON.stringify(result) === PC_TARGET_REFUSAL) {
        expect(head(s)).toEqual(before);
        return false;
      }
      expect(result).toEqual(PC_TARGET_COMMITTED);
      return true;
    };
    // origin, nothing begun: eligible
    expect(rawVerdict()).toBe(PC);
    expect(await gatewayAdmits(atTime(110))).toBe(true);
    // willingness committed, nothing else: not eligible
    await must(commitMove(s, 1));
    expect(rawVerdict()).toBeNull();
    expect(await gatewayAdmits(atTime(115))).toBe(false);
    // request, Logistics commitment, dispatch and registration: in transfer, not eligible
    await must(requestMove(s, 2));
    await must(logisticsCommit(s, 3));
    await must(logisticsDispatch(s, 4));
    await registerPcTransfer(s, 5);
    expect(rawVerdict()).toBeNull();
    expect(await gatewayAdmits(atTime(120))).toBe(false);
    // the destination is committed and the transfer's retirement is lost: World-State holds the PC, the transfer is not retired
    const restore = crashWhen(s, isRetirementGroup);
    try {
      expect(await transferAdvance(trustedAdvance(s))).toEqual(ADVANCE_UNKNOWN);
    } finally {
      restore();
    }
    expect(s.logistics.transfer(W, PC)?.value.state.status).toBe("IN_TRANSFER");
    expect(rawVerdict()).toBeNull();
    expect(await gatewayAdmits(atTime(LOG_T_DELIVERY.value + 10))).toBe(false);
    // the retirement completes: the single-leg movement is settled and the PC is eligible again
    expect(await transferAdvance(trustedAdvance(s))).toEqual(ADVANCE_COMMITTED);
    expect(s.logistics.transfer(W, PC)?.value.state.status).toBe("RETIRED");
    expect(rawVerdict()).toBe(PC);
    expect(await gatewayAdmits(atTime(LOG_T_DELIVERY.value + 20))).toBe(true);
  });

  describe("a stage-free ordinary scope has no opening: its one atomic seal carries and proves the same basis", () => {
    const TARGET = atTime(120);
    const noSunset = async () =>
      track(await stationarySunsetPcCampaign(null, "no-sunset", tempDir()));

    it("the gateway's stage-free seal carries the exact pins, holds nothing, and a raw claim of exact eligible pins is admitted the same way", async () => {
      const s = await noSunset();
      const basis = claim(s, PC_TARGET_TX);
      expect(await advancePcTarget(trustedPcTarget(s, { target: TARGET }))).toEqual(
        PC_TARGET_COMMITTED,
      );
      const seal = sealOf(s, PC_TARGET_TX)!;
      const group = s.campaign.store.committedGroup(seal.provenance.intent_id)!;
      // no durable opening exists for a stage-free scope; the seal itself pins the basis beside the clock
      expect(
        s.campaign.store.getFact(temporalTransactionAuthorityKey(PC_TARGET_TX)),
      ).toBeUndefined();
      expect(group.reads.filter((r) => r.key !== TEMPORAL_STATE_KEY)).toEqual(basis.reads);
      expect(basis.depends_on.length).toBeGreaterThan(0);
      for (const dependency of basis.depends_on) expect(group.depends_on).toContain(dependency);
      expect(custodyOf(s)).toBeNull();

      const s2 = await noSunset();
      expect(
        await raw(s2, "tx-r1-raw-free-exact", TARGET, claim(s2, "tx-r1-raw-free-exact")),
      ).toMatchObject({
        ok: true,
      });
      expect(custodyOf(s2)).toBeNull();
      expect(s2.campaign.verify()).toEqual([]);
    });

    it("refuses a stage-free seal whose claim is omitted, mismatched, stale or exact-but-ineligible, write-free; a seal that claims nothing is the other class", async () => {
      const s = await noSunset();
      const clock = () => s.coordinator.state()!.value;
      // an eligible, exact basis taken now goes stale when the PC commits to move before the seal
      const stale = claim(s, "tx-r1-raw-free-stale");
      await must(commitMove(s, 1));
      const at0 = head(s);
      const clock0 = clock();
      const refusals: readonly (readonly [string, string, ReturnType<typeof claim>])[] = [
        [
          "omitted proof",
          "tx-r1-raw-free-omitted",
          claim(s, "tx-r1-raw-free-omitted", bindingOnly),
        ],
        [
          "mismatched proof",
          "tx-r1-raw-free-foreign",
          claim(s, "tx-r1-raw-free-foreign", foreignPin),
        ],
        [
          "exact pins of a PC that is no longer stationary",
          "tx-r1-raw-free-ineligible",
          claim(s, "tx-r1-raw-free-ineligible"),
        ],
      ];
      for (const [label, id, basis] of refusals) {
        const refused = await raw(s, id, TARGET, basis);
        expect(refused, label).toMatchObject({ ok: false, error: { code: "CUSTODY_HELD" } });
        expect(refused.ok ? "" : refused.error.message, label).toContain(HELD_AT_SEAL);
        expect(head(s), label).toEqual(at0);
        expect(sealOf(s, id), label).toBeUndefined();
      }
      // a stale pin never reaches custody at all: the structural read check refuses it first
      const staleRefusal = await raw(s, "tx-r1-raw-free-stale", TARGET, stale);
      expect(staleRefusal.ok).toBe(false);
      expect(head(s)).toEqual(at0);
      expect(clock()).toEqual(clock0);
      // claiming nothing is the other class and keeps its own admission, whatever the PC is doing
      expect(await raw(s, "tx-r1-raw-free-other", TARGET)).toMatchObject({ ok: true });
      expect(clock().canonical_time).toEqual(TARGET);
      expect(s.campaign.verify()).toEqual([]);
    });
  });
});
