/* eslint-disable @typescript-eslint/no-explicit-any -- the rig pokes at raw groups, fact maps and stored values */
// WAIT-4A.2b (#128) — R2.1–R2.7, the SUCCESSOR generation: the genuine Production cue is ATTACHED to the OPEN X by a transient, state-derived roster. There is no
// copied-time notice object, no retirement and no stale entry. A second wait of the same PC (x2) now crosses the cue its predecessor never reached.
//
// Every positive here is a SCRIPTED TESTKIT mechanism exercise (T1): the genuine B3 Lane X IF-6b identity with its signed DISPOSABLE owner, never a live GM, an AI
// GM, a named client or a retained-storage result. Single-PC fixture only: multi-PC and shared-cue qualification is held and UNRUN. A2 (the old-policy copied-x2
// object) is NOT repaired here: it stays refused under the frozen generation (wait-4a2b-baseline-old-policy.test.ts).
import { describe, expect, it, vi } from "vitest";
import {
  CanonicalCampaign,
  EconomyAdapter,
  GmWaitCustody,
  StageProviderRegistry,
  TemporalCoordinator,
  factKind,
  productionTemporalObject,
  sha256Canonical,
} from "@immortalis/engine";
import {
  GM_WAIT_IF6B_FORWARD_ATTACHMENT_SEGMENT,
  GM_WAIT_IF6B_NEXT_ENROLMENT_SEGMENT,
  GmWaitMarkerSchema,
  GmWaitStagedTransactionSchema,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_STATE_KEY,
  economyRequestId,
  economyRequestKey,
  gmWaitHistoryCarriesForwardAttachment,
  temporalGmWaitByPcKey,
  temporalGmWaitMarkerKey,
  temporalObjectKey,
  temporalTransactionAuthorityKey,
  temporalTransactionKey,
} from "@immortalis/contracts";
import {
  WORKSHOP_SECOND,
  WorkshopDutySchema,
  WorkshopNoticeEnrolmentSchema,
  workshopReservationKey,
} from "../../packages/contracts/src/workshop-opening.ts";
import { generateFixtureRunnerKeys } from "@immortalis/testkit";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { gmWaitTransactionId, gmWaitX } from "../../packages/engine/src/gm-wait-identity.ts";
import {
  fixtureMsCanonicalAdmission,
  fixtureMsEconomyForwardAdmission,
} from "../../packages/engine/src/owners/admission.ts";
import {
  WORKSHOP_GENERATION_4A2A_DRAFT,
  WORKSHOP_GENERATION_4A2A_FORWARD,
  WORKSHOP_GENERATION_4A2B_DRAFT,
  WORKSHOP_GENERATION_4A2B_FORWARD,
  WORKSHOP_GENERATION_158_DRAFT,
  WORKSHOP_GENERATION_158_FORWARD,
  WORKSHOP_GENERATION_159_DRAFT,
  WORKSHOP_GENERATION_159_FORWARD,
  WORKSHOP_GENERATION_160_DRAFT,
  WORKSHOP_GENERATION_160_FORWARD,
  type WorkshopGeneration,
  workshopCandidates,
  workshopCurrentGeneration,
  workshopEconomyForwardGeneration,
  WORKSHOP_RESOLVER_VERIFIER_SEGMENT,
} from "../../packages/engine/src/owners/workshop/generation.ts";
import { advanceWorkshopWaitStage } from "../../packages/engine/src/owners/workshop/lane-x.ts";
import {
  WorkshopNoticeAdapter,
  deriveNoticeEnrolment,
  deriveNoticeOccurrence,
  deriveNoticeSettlement,
  noticeSettlementReceipt,
} from "../../packages/engine/src/owners/workshop/notice-publication.ts";
import { workshopNoticeTemporalObject } from "../../packages/engine/src/owners/workshop/notice-temporal.ts";
import { workshopView } from "../../packages/engine/src/owners/workshop/publication.ts";
import {
  IF6B_ATTACHED_OBJECT_PREFIX,
  IF6B_POLICY,
  if6bAttachedNotice,
  if6bDueForOpenWait,
  if6bOccurrenceBoundary,
} from "../../packages/engine/src/temporal/if6b-stage.ts";
import { if6bSettlement } from "../../packages/engine/src/temporal/if6b-settlement.ts";
import { signedWorkshopLaneX } from "../support/b3-lane-x.ts";
import { openWorkshop, openingPublication, workshopRawProfile } from "../support/b3-opening.ts";
import { deterministicFixtureKeys } from "../support/deterministic-keys.ts";
import { JOURNALS, headKey, openGenuineLaneX } from "../support/f014b-original-policy.ts";
import { must } from "../support/temporal.ts";
import { proofOf } from "./b2-support.ts";

const kernelRule = factKind("temporal_state").rule;
const T = (value: number) => ({ unit: WORKSHOP_SECOND, value });
const X1 = (gmWaitX("session-original-1", "1") as { x: string }).x;
const X2 = (gmWaitX("session-original-1", "2") as { x: string }).x;
const PROOF2 = () => proofOf("session-original-1", "2");
const SEAL_REFUSAL = {
  code: "GM_WAIT_NOT_IN_STATE",
  message: "the due owner stages are incomplete",
};

const must1 = async <T>(
  call: Promise<{ ok: true; value: T } | { ok: false; error: unknown } | undefined>,
): Promise<T> => {
  const r = await call;
  if (!r || !r.ok) throw new Error(JSON.stringify(r));
  return r.value;
};
const allFacts = (store: any) =>
  sha256Canonical(
    store
      .listFacts()
      .map((f: any) => [f.key, f.version, sha256Canonical(f.value)])
      .sort(),
  );
const clockAt = (store: any) =>
  (store.getFact(TEMPORAL_STATE_KEY).value as any).canonical_time.value;
const copyOf = (state: any, edit: (facts: Map<string, any>) => void) => {
  const facts = new Map<string, any>(state.facts);
  edit(facts);
  return { ...state, facts };
};

/** The genuine Lane X rig under the SUCCESSOR generation: NO notice object is registered (that registration is denied), and `later` adds an independent foreign Production job. */
async function rig(
  forward: boolean,
  target: number,
  later?: number,
  currentGeneration?: WorkshopGeneration,
) {
  let signed!: ReturnType<typeof signedWorkshopLaneX>;
  const keys = deterministicFixtureKeys(generateFixtureRunnerKeys().keyId);
  const h = await openWorkshop("glassbell", {
    ...(forward ? { laneXAdmission: fixtureMsEconomyForwardAdmission } : {}),
    fixedKeys: keys,
    ...(currentGeneration
      ? {
          currentGeneration,
          historyRef: (id: string) => ({
            historyId: id,
            catalogueSha256: currentGeneration.catalogueSha256,
          }),
        }
      : {}),
    laneX(k) {
      signed = signedWorkshopLaneX(k, !forward);
      return signed.fixture;
    },
  });
  const proof = proofOf();
  const policy = {
    catalogueSha256: currentGeneration?.catalogueSha256 ?? GM_WAIT_CATALOGUE_CURRENT_SHA256,
    historyVerificationId: h.admission.historyVerificationId!,
    kernelRule,
  };
  const store = h.campaign.store;
  const clock = new GmWaitCustody(store, policy);
  const duty = store.listFacts().find((f) => WorkshopDutySchema.safeParse(f.value).success)!;
  const root = signed.authorize(workshopView(store), X1, duty.key);
  const publisher = new WorkshopNoticeAdapter(
    store,
    { historyId: policy.historyVerificationId, catalogueSha256: policy.catalogueSha256 },
    signed.fixture.noticeSource,
  );
  const enrolled = await must(publisher.enrol(X1, duty.key)!);
  const enrolment = store
    .listFacts()
    .find(
      (f) =>
        f.provenance.group_id === enrolled.receipt.group_id &&
        WorkshopNoticeEnrolmentSchema.safeParse(f.value).success,
    )!;
  if (later !== undefined) {
    const demand = { ...h.source.demand, demand_envelope_id: "independent-bracket-job" };
    await must(
      new EconomyAdapter(store).issueDemand({ ...openingPublication("later-demand"), demand }),
    );
    const reserve = { ...h.source.reserve, reserve_id: "independent-bracket-reserve" };
    await must(h.production.establishReserve({ ...openingPublication("later-reserve"), reserve }));
    const requestId = economyRequestId(demand.demand_envelope_id);
    await must(
      h.production.startOperation({
        ...openingPublication("later-operation"),
        start: {
          ...h.startInput.start,
          reserve_id: reserve.reserve_id,
          request_key: economyRequestKey(requestId),
          completion_at: T(later),
        },
      }),
    );
    const job = productionTemporalObject(h.production.operation(requestId)!.value, {
      worldId: h.source.world.world_id,
      locusId: h.source.locus.locus_id,
    });
    await must(h.register.registerObject({ ...openingPublication("later-object"), object: job }));
  }
  await must(
    clock.publishMarker({
      proof,
      initialRequestSha256: root,
      request: {
        cause: "fixture:addressed-notice",
        triggerRef: "fixture:request",
        target: T(target),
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
  await must(clock.open(proof));
  return { h, signed, proof, policy, store, clock, enrolment, duty, forward };
}
type Rig = Awaited<ReturnType<typeof rig>>;

const settleQuiet = async (
  r: Rig,
  store: any,
  clock: GmWaitCustody,
  proof: any,
  enrolmentKey: string,
) => {
  const view = workshopView(store);
  const group = deriveNoticeSettlement(view, enrolmentKey, false);
  if (group) return clock.publishAftermath(proof, group);
  return clock.originalAftermath(proof, noticeSettlementReceipt(view, enrolmentKey)!);
};

/** x1: the ordinary quiet wait at 200, sealed, reconciled and settled by the owner: the lawful predecessor */
async function settledX1(forward: boolean) {
  const r = await rig(forward, 200);
  await must(r.clock.sealOwn(X1));
  await must(r.clock.reconcile(r.proof));
  await must1(settleQuiet(r, r.store, r.clock, r.proof, r.enrolment.key) as any);
  return r;
}

/** cold reopen, then x2's signed enrolment, marker and OPEN. Returns the reopened store and custody. */
async function openX2(r: Rig, target: number) {
  const before = r.store.head();
  await r.h.campaign.close();
  const reopened = await must(r.h.reopen());
  expect(reopened.store.head()).toEqual(before);
  const store = reopened.store;
  const clock = new GmWaitCustody(store, r.policy);
  const root2 = r.signed.authorize(workshopView(store), X2, r.duty.key);
  const group = deriveNoticeEnrolment(
    workshopView(store),
    X2,
    r.duty.key,
    r.policy.historyVerificationId,
    r.signed.fixture.noticeSource,
  )!;
  const first = await must1(clock.publishNextEnrolment(PROOF2(), group));
  const enrolment2: any = store
    .listFacts()
    .find(
      (f) =>
        f.provenance.group_id === first.receipt.group_id &&
        WorkshopNoticeEnrolmentSchema.safeParse(f.value).success,
    )!;
  await must(
    clock.publishMarker({
      proof: PROOF2(),
      initialRequestSha256: root2,
      request: {
        cause: "fixture:addressed-notice",
        triggerRef: "fixture:request-2",
        target: T(target),
        publication: { basis: "fixture-basis", secrecy: "fixture-sealed" },
      },
      preparation: {
        kind: "OWNER_PENDING_ENROLMENT" as const,
        owner: enrolment2.owner,
        fact: {
          key: enrolment2.key,
          version: enrolment2.version,
          group_id: enrolment2.provenance.group_id,
        },
        digest: sha256Canonical(enrolment2.value),
      },
    }),
  );
  const opened = await clock.open(PROOF2());
  expect(opened.ok, JSON.stringify(opened)).toBe(true);
  return { reopened, store, clock, enrolment2 };
}

/** drive the trusted stage driver to exhaustion, returning each stage's operation in order (every commit must be lawful) */
async function stageAll(store: any, x: string, source: any) {
  const ops: string[] = [];
  for (let n = 0; n < 10; n++) {
    const s: any = await advanceWorkshopWaitStage(store, x, source);
    if (s.status === "READY_TO_SEAL") return ops;
    expect(s.status, JSON.stringify(s).slice(0, 300)).toBe("STAGE");
    expect(s.result.ok, JSON.stringify(s.result).slice(0, 300)).toBe(true);
    ops.push(s.stage.owner_operation.operation);
  }
  throw new Error("the stage driver did not reach READY_TO_SEAL");
}
const FULL_ROUTE = [
  "health-retire-glassbell-condition",
  "production-complete-operation",
  "world-state-accept-fallback-durable",
  "economy-record-realized-access",
  "world-state-occur-addressed-notice",
];

describe("WAIT-4A.2b R2.1/R2.6: the successor identity, the resolver and the frozen predecessors", () => {
  it("CURRENT spells the explicit successor segment before every inherited segment; the frozen #153 pairs stay distinct candidates and are not the successor", () => {
    for (const forward of [false, true]) {
      const current = forward
        ? workshopEconomyForwardGeneration(
            IF6B_POLICY,
            "+B3-E-ECONOMY-REALIZED-ACCESS@2026-11-26T23:22:06.437Z",
          )
        : workshopCurrentGeneration(IF6B_POLICY);
      const inputs = {
        base: "BASE",
        profileSha256: "p",
        laneX: { economyDraft: !forward, choiceSha256: "c" },
      };
      const id = current.identity(inputs);
      expect(gmWaitHistoryCarriesForwardAttachment(id)).toBe(true);
      expect(id).toContain(
        GM_WAIT_IF6B_FORWARD_ATTACHMENT_SEGMENT + GM_WAIT_IF6B_NEXT_ENROLMENT_SEGMENT,
      );
      // the frozen #153 generation does NOT carry it, and recomputes to a different pair
      const frozen = forward ? WORKSHOP_GENERATION_4A2A_FORWARD : WORKSHOP_GENERATION_4A2A_DRAFT;
      expect(gmWaitHistoryCarriesForwardAttachment(frozen.identity(inputs))).toBe(false);
      expect(frozen.catalogueSha256).not.toBe(current.catalogueSha256);
      const candidates = workshopCandidates(inputs, current);
      expect(candidates[0]!.id).toBe("CURRENT");
      expect(candidates.some((c) => c.id.startsWith("WAIT_4A2A_"))).toBe(true);
      expect(
        new Set(candidates.map((c) => c.binding.historyId + c.binding.catalogueSha256)).size,
      ).toBe(candidates.length);
    }
    expect(WORKSHOP_RESOLVER_VERIFIER_SEGMENT).toBe("+WORKSHOP-ORIGINAL-POLICY-RESOLVER-V10");
  });

  it.each([
    [WORKSHOP_GENERATION_4A2B_DRAFT, false],
    [WORKSHOP_GENERATION_4A2B_FORWARD, true],
    [WORKSHOP_GENERATION_158_DRAFT, false],
    [WORKSHOP_GENERATION_158_FORWARD, true],
    [WORKSHOP_GENERATION_159_DRAFT, false],
    [WORKSHOP_GENERATION_159_FORWARD, true],
    [WORKSHOP_GENERATION_160_DRAFT, false],
    [WORKSHOP_GENERATION_160_FORWARD, true],
  ] as const)(
    "replays the original %s policy under the current catalogue",
    async (generation, forward) => {
      const r = await rig(forward, 600, undefined, generation);
      let head;
      try {
        expect(await stageAll(r.store, X1, r.signed.fixture.noticeSource)).toEqual(FULL_ROUTE);
        await must(r.clock.sealOwn(X1));
        head = r.store.head();
      } finally {
        await r.h.campaign.close();
      }
      const admission = forward
        ? fixtureMsEconomyForwardAdmission(
            r.h.actorRunner.binding,
            workshopRawProfile("glassbell"),
            r.signed.fixture,
          )
        : fixtureMsCanonicalAdmission(
            r.h.actorRunner.binding,
            workshopRawProfile("glassbell"),
            undefined,
            r.signed.fixture,
          );
      expect(admission.historyVerificationId).toBe(r.policy.historyVerificationId);
      expect(admission.checkpointVerifierId).not.toBe(r.h.admission.checkpointVerifierId);
      const replayed = await must(
        CanonicalCampaign.open(r.h.dir, { audit: true, testkitFixtureAdmission: admission }),
      );
      try {
        expect(replayed.store.head()).toEqual(head);
      } finally {
        await replayed.close();
      }
    },
  );

  it.each([
    [JOURNALS.w4a2aDraft, false],
    [JOURNALS.w4a2aForward, true],
  ] as const)(
    "the pristine #153 journal %s replays strictly under this build and refuses every new live write",
    async (name, forward) => {
      const { meta, h2, signed, opened } = await openGenuineLaneX(
        name,
        undefined,
        forward ? true : undefined,
      );
      try {
        expect(gmWaitHistoryCarriesForwardAttachment(meta.historyVerificationId)).toBe(false);
        expect(opened.ok, JSON.stringify(opened.ok ? null : opened.error)).toBe(true);
        if (!opened.ok) return;
        const store = opened.value.store;
        expect(headKey(store.head())).toEqual(headKey(meta.head));
        const clock = new GmWaitCustody(store, {
          catalogueSha256: meta.catalogueSha256,
          historyVerificationId: meta.historyVerificationId,
          kernelRule,
        });
        expect(clock.status(meta.pc).state).toBe("ACTIVE"); // x2 stays ACTIVE under its original policy
        const before = allFacts(store);
        // x2's own seal under the original policy: refused, not a write (the original-policy lineage is replay-only, and its own seal refuses as before)
        const sealed: any = await clock.sealOwn(meta.next.x2);
        expect(sealed.ok).toBe(false);
        expect(allFacts(store)).toBe(before);
        // a fresh live wait write of any kind is refused as replay-only
        const refused: any = await store.commit({
          group_id: "g",
          intent_id: "i",
          campaign_id: store.head().campaign_id,
          owner: "temporal_kernel",
          facet: "temporal_coordination",
          cause: "transaction:gm-wait:" + meta.next.x2,
          rule: kernelRule,
          authority: "CANON_WRITE" as any,
          reads: [],
          depends_on: [],
          writes: [],
        } as any);
        expect(refused.ok).toBe(false);
        expect(allFacts(store)).toBe(before);
        await opened.value.close();
        void signed;
      } finally {
        await h2.campaign.close().catch(() => undefined);
      }
    },
  );
});

describe.each([[false], [true]] as const)(
  "WAIT-4A.2b R2.2-R2.5 forward attachment (forward Economy class = %s)",
  (forward) => {
    it("a fresh wait at the cue crosses it with NO notice object: five stages in causal order, one seal, two genuine crossed boundaries, nothing for the attached notice", async () => {
      const r = await rig(forward, 600);
      try {
        const { store } = r;
        // the successor lineage carries no copied-time notice object and no such index entry, from the start
        expect(store.listFacts().some((f) => f.key.includes("obj-workshop-notice-"))).toBe(false);
        const index0 = (store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY)!.value as any).entries;
        expect(index0.map((e: any) => e.at.value)).toEqual([300, 600]); // Health and the genuine Production boundary only
        const productionId = index0[1].object_id;
        const productionBoundary = index0[1].boundary_id;
        expect(productionId).toMatch(/^obj-production-/);
        const attached = if6bAttachedNotice(
          store.canonicalState!(),
          GmWaitMarkerSchema.parse(store.getFact(temporalGmWaitMarkerKey(X1))!.value),
        )!;
        expect(attached.real).toEqual(index0[1]);
        expect(attached.object.object_id.startsWith(IF6B_ATTACHED_OBJECT_PREFIX)).toBe(true);
        expect(store.getFact(temporalObjectKey(attached.object.object_id))).toBeUndefined(); // never a fact
        const ops = await stageAll(store, X1, r.signed.fixture.noticeSource);
        expect(ops).toEqual(FULL_ROUTE); // Health(300), then Production completion, acceptance, Economy, and the notice LAST at the instant 600
        const sealed = await must(r.clock.sealOwn(X1));
        expect(sealed.receipt).toBeDefined();
        const seal = GmWaitStagedTransactionSchema.parse(
          store.getFact(temporalTransactionKey(gmWaitTransactionId(X1)))!.value,
        );
        expect(seal.outcome.stop_reason).toBe("TARGET_REACHED");
        expect(seal.outcome.remainder).toBeNull();
        expect(seal.stages.map((s) => s.stage.owner_operation.operation)).toEqual(FULL_ROUTE);
        // R2.5: the real crossed boundaries only (Health and the genuine Production boundary); the attached notice is a stage, never a boundary, an engagement or a write
        expect(seal.boundaries_crossed.map((b) => b.at.value)).toEqual([300, 600]);
        expect(
          seal.boundaries_crossed.some(
            (b) => b.object_id === productionId && b.boundary_id === productionBoundary,
          ),
        ).toBe(true);
        expect(seal.engaged).toHaveLength(2);
        expect(JSON.stringify(seal)).not.toContain(IF6B_ATTACHED_OBJECT_PREFIX);
        expect(JSON.stringify(seal)).not.toContain("obj-workshop-notice-");
        expect((store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY)!.value as any).entries).toEqual([]);
        expect(clockAt(store)).toBe(600);
        // exactly one occurrence, once, and the enrolment is the owner's OCCURRED
        const e: any = store.getFact(r.enrolment.key)!.value;
        expect(e.state.status).toBe("OCCURRED");
        expect(
          store.listFacts().filter((f) => f.key.startsWith("world-state/addressed-notice/")).length,
        ).toBeGreaterThan(0);
        // cold reopen: a STRICT replay of the whole lifecycle re-derives the roster at every group and reproduces the head
        const head = store.head();
        await r.h.campaign.close();
        const reopened = await must(r.h.reopen());
        expect(reopened.store.head()).toEqual(head);
        // the original seal receipt is answered, not rewritten, after the transitions
        const again: any = await new GmWaitCustody(reopened.store, r.policy).sealOwn(X1);
        expect(again.ok).toBe(true);
        expect(again.value.replayed).toBe(true);
        expect(again.value.receipt).toEqual(sealed.receipt);
        expect(reopened.store.head()).toEqual(head);
        await reopened.close?.();
      } finally {
        await r.h.campaign.close().catch(() => undefined);
      }
    });

    it("forward quiet: x1 at 200, cold reopen, then x2 quiet at 250 seals TARGET_REACHED with no stage and writes only the clock and the seal; x2 settles too", async () => {
      const r = await settledX1(forward);
      let reopened: any;
      try {
        const x2 = await openX2(r, 250);
        reopened = x2.reopened;
        const { store, clock } = x2;
        const before = allFacts(store);
        const index = (store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY)!.value as any).entries;
        expect(
          (await advanceWorkshopWaitStage(store, X2, r.signed.fixture.noticeSource)) as any,
        ).toEqual({ status: "READY_TO_SEAL" });
        expect(allFacts(store)).toBe(before); // no schedule read becomes a write
        const sealed: any = await clock.sealOwn(X2);
        expect(sealed.ok, JSON.stringify(sealed)).toBe(true);
        const seal = GmWaitStagedTransactionSchema.parse(
          store.getFact(temporalTransactionKey(gmWaitTransactionId(X2)))!.value,
        );
        expect(seal.stages).toEqual([]);
        expect(seal.engaged).toEqual([]);
        expect(seal.boundaries_crossed).toEqual([]);
        expect(seal.outcome).toMatchObject({
          stop_reason: "TARGET_REACHED",
          actual_stop: T(250),
          remainder: null,
        });
        expect(clockAt(store)).toBe(250);
        expect((store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY)!.value as any).entries).toEqual(index); // untouched
        await must(clock.reconcile(PROOF2()));
        await must1(settleQuiet(r, store, clock, PROOF2(), x2.enrolment2.key) as any);
        expect((store.getFact(x2.enrolment2.key)!.value as any).state.status).toBe(
          "SETTLED_NOT_OCCURRED",
        );
      } finally {
        await reopened?.close?.();
        await r.h.campaign.close().catch(() => undefined);
      }
    });

    it("x2 CROSSES the cue its predecessor never reached: x1 quiet@200, cold reopen, x2@600 stages the full route, seals once, and a strict cold replay reproduces it", async () => {
      const r = await settledX1(forward);
      let reopened: any;
      try {
        const x2 = await openX2(r, 600);
        reopened = x2.reopened;
        const { store, clock } = x2;
        expect(store.listFacts().some((f) => f.key.includes("obj-workshop-notice-"))).toBe(false); // no stale entry exists, and none is ever made
        expect(await stageAll(store, X2, r.signed.fixture.noticeSource)).toEqual(FULL_ROUTE);
        const sealed: any = await clock.sealOwn(X2);
        expect(sealed.ok, JSON.stringify(sealed)).toBe(true);
        const seal = GmWaitStagedTransactionSchema.parse(
          store.getFact(temporalTransactionKey(gmWaitTransactionId(X2)))!.value,
        );
        expect(seal.outcome).toMatchObject({
          stop_reason: "TARGET_REACHED",
          actual_stop: T(600),
          remainder: null,
        });
        expect(seal.boundaries_crossed.map((b) => b.at.value)).toEqual([300, 600]);
        const e2: any = store.getFact(x2.enrolment2.key)!.value;
        expect(e2.state.status).toBe("OCCURRED");
        expect(clockAt(store)).toBe(600);
        const head = store.head();
        await x2.reopened.close?.();
        const again = await must(r.h.reopen());
        reopened = again;
        expect(again.store.head()).toEqual(head); // strict cold replay of x1 quiet + x2 crossing
        const custody = new GmWaitCustody(again.store, r.policy);
        const replay: any = await custody.sealOwn(X2);
        expect(replay.value.replayed).toBe(true);
        expect(replay.value.receipt).toEqual(sealed.value.receipt);
      } finally {
        await reopened?.close?.();
        await r.h.campaign.close().catch(() => undefined);
      }
    });

    it("an earned interruption: target 900 stops at the cue 600 INTERRUPTED with the remainder, naming the REAL Production object and boundary and the original occurrence group", async () => {
      const r = await rig(forward, 900);
      try {
        const { store } = r;
        const production = (store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY)!.value as any).entries[1];
        expect(await stageAll(store, X1, r.signed.fixture.noticeSource)).toEqual(FULL_ROUTE);
        await must(r.clock.sealOwn(X1));
        const seal = GmWaitStagedTransactionSchema.parse(
          store.getFact(temporalTransactionKey(gmWaitTransactionId(X1)))!.value,
        );
        expect(seal.outcome.stop_reason).toBe("INTERRUPTED");
        const out: any = seal.outcome;
        expect(out.actual_stop).toEqual(T(600));
        expect(out.remainder).toEqual({ from: T(600), to: T(900) });
        expect(out.interruption.object_id).toBe(production.object_id); // the REAL object, never a notice object
        expect(out.interruption.boundary_id).toBe(production.boundary_id);
        const occurrence = seal.stages.find(
          (s) => s.stage.owner_operation.operation === "world-state-occur-addressed-notice",
        )!;
        expect(out.interruption.occurrence_group_id).toBe(occurrence.group_id);
        expect(clockAt(store)).toBe(600);
      } finally {
        await r.h.campaign.close().catch(() => undefined);
      }
    });

    it("exact boundary controls: a target before the cue credits Health only (the attached notice is not due); target 599 behaves the same", async () => {
      for (const target of [450, 599]) {
        const r = await rig(forward, target);
        try {
          const ops = await stageAll(r.store, X1, r.signed.fixture.noticeSource);
          expect(ops).toEqual(["health-retire-glassbell-condition"]);
          await must(r.clock.sealOwn(X1));
          const seal = GmWaitStagedTransactionSchema.parse(
            r.store.getFact(temporalTransactionKey(gmWaitTransactionId(X1)))!.value,
          );
          expect(seal.outcome).toMatchObject({ stop_reason: "TARGET_REACHED", remainder: null });
          expect(seal.boundaries_crossed.map((b) => b.at.value)).toEqual([300]);
          expect(clockAt(r.store)).toBe(target);
          // the genuine Production object and its boundary are untouched
          expect(
            (r.store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY)!.value as any).entries.map(
              (e: any) => e.at.value,
            ),
          ).toEqual([600]);
        } finally {
          await r.h.campaign.close().catch(() => undefined);
        }
      }
    });

    it("N-1: a lawful FOREIGN due Production cue is refused at admission after Health is credited; the seal is refused; the clock and every watched fact are unchanged; no foreign notice, no quiet seal", async () => {
      const r = await rig(forward, 900, 450);
      try {
        const { store } = r;
        const watched = [
          ...store
            .listFacts()
            .filter((f) => f.key.includes("independent-bracket"))
            .map((f) => f.key),
          r.h.charterInput.production_operation,
          workshopReservationKey(store.head().campaign_id, r.h.source.pc.id),
          TEMPORAL_STATE_KEY,
          TEMPORAL_BOUNDARY_INDEX_KEY,
          r.enrolment.key,
        ];
        const snap = () =>
          watched.map((k) => [
            k,
            store.getFact(k)?.version,
            sha256Canonical(store.getFact(k)?.value ?? null),
          ]);
        const before = snap();
        const health: any = await advanceWorkshopWaitStage(
          store,
          X1,
          r.signed.fixture.noticeSource,
        );
        expect(health.stage.owner_operation.operation).toBe("health-retire-glassbell-condition");
        expect(health.result.ok).toBe(true);
        const foreign: any = await advanceWorkshopWaitStage(
          store,
          X1,
          r.signed.fixture.noticeSource,
        );
        expect(foreign.stage.owner_operation.operation).toBe("production-complete-operation");
        expect(foreign.result.ok).toBe(false);
        expect(foreign.result.error).toMatchObject({
          code: "KEY_NOT_ADMITTED",
          details: { reason: "GM_WAIT_STAGE_CLAIM_UNSOURCED" },
        });
        expect(snap()).toEqual(before);
        expect(clockAt(store)).toBe(0);
        const facts = allFacts(store);
        const sealed: any = await r.clock.sealOwn(X1);
        expect(sealed.ok).toBe(false);
        expect(sealed.error).toEqual(SEAL_REFUSAL);
        expect(allFacts(store)).toBe(facts);
        expect(r.clock.status(r.h.source.pc.id).state).toBe("ACTIVE");
        expect(store.getFact(temporalTransactionKey(gmWaitTransactionId(X1)))).toBeUndefined();
      } finally {
        await r.h.campaign.close().catch(() => undefined);
      }
    });
  },
);

describe("WAIT-4A.2b R2.2/R2.5: absent, malformed and contradictory source HOLDS, and a valid not-yet-due cue is not 'missing'", () => {
  it("every contradicting or absent source yields no occurrence boundary, no due roster and no seal; only a valid cue defines one", async () => {
    const r = await rig(false, 600);
    try {
      const state: any = r.store.canonicalState!();
      const marker = GmWaitMarkerSchema.parse(state.facts.get(temporalGmWaitMarkerKey(X1)).value);
      const auth: any = state.facts.get(
        temporalTransactionAuthorityKey(gmWaitTransactionId(X1)),
      ).value;
      const ok = if6bOccurrenceBoundary(state, marker);
      expect(ok).toBeDefined();
      const productionKey = (state.facts.get(TEMPORAL_BOUNDARY_INDEX_KEY).value as any).entries[1]
        .object_id;
      const prodFact = temporalObjectKey(productionKey);
      const hold = (label: string, edit: (facts: Map<string, any>) => void) => {
        const bad = copyOf(state, edit);
        expect(if6bOccurrenceBoundary(bad, marker), label).toBeUndefined();
        expect(if6bDueForOpenWait(bad, marker, T(600) as any), label).toBeUndefined();
        expect(if6bSettlement(bad, auth, marker, [], kernelRule), label).toBeUndefined();
      };
      hold("the genuine Production object is absent", (f) => f.delete(prodFact));
      hold("the index lost the genuine boundary", (f) => {
        const idx = f.get(TEMPORAL_BOUNDARY_INDEX_KEY);
        f.set(TEMPORAL_BOUNDARY_INDEX_KEY, {
          ...idx,
          value: { entries: idx.value.entries.filter((e: any) => e.object_id !== productionKey) },
        });
      });
      hold("the object's boundary instant contradicts the index", (f) => {
        const o = f.get(prodFact);
        f.set(prodFact, {
          ...o,
          value: { ...o.value, next_boundary: { ...o.value.next_boundary, at: T(700) } },
        });
      });
      hold("the object is not owned by the cue operation's process", (f) => {
        const o = f.get(prodFact);
        f.set(prodFact, {
          ...o,
          value: {
            ...o.value,
            owning_ref: { ...o.value.owning_ref, process_id: "production-operation:request:other" },
          },
        });
      });
      hold("the object no longer declares the native completion stage", (f) => {
        const o = f.get(prodFact);
        f.set(prodFact, {
          ...o,
          value: {
            ...o.value,
            dependencies: o.value.dependencies.filter(
              (d: any) => d.stage.owner_operation.operation !== "production-complete-operation",
            ),
          },
        });
      });
      hold("the enrolment is not what the signed preparation pinned", (f) => {
        const e = f.get(r.enrolment.key);
        f.set(r.enrolment.key, {
          ...e,
          value: { ...e.value, admitted: { ...e.value.admitted, at: T(1) } },
        });
      });
      const other = { ...marker, preparation: { ...marker.preparation, digest: "0".repeat(64) } };
      expect(if6bOccurrenceBoundary(state, other)).toBeUndefined();
      // a marker WITHOUT the successor identity never reads the attachment (the old policy's own rule applies instead)
      const old = {
        ...marker,
        policy: {
          ...marker.policy,
          history_verification_id: marker.policy.history_verification_id.replace(
            GM_WAIT_IF6B_FORWARD_ATTACHMENT_SEGMENT,
            "",
          ),
        },
      };
      expect(if6bAttachedNotice(state, old)).toBeUndefined();
    } finally {
      await r.h.campaign.close().catch(() => undefined);
    }
  });

  it("a valid cue that is simply not yet due is NOT 'missing': the occurrence boundary exists, nothing is due, and the quiet seal is lawful", async () => {
    const r = await rig(false, 250);
    try {
      const state: any = r.store.canonicalState!();
      const marker = GmWaitMarkerSchema.parse(state.facts.get(temporalGmWaitMarkerKey(X1)).value);
      const b = if6bOccurrenceBoundary(state, marker)!;
      expect(b.entry.at.value).toBe(600);
      expect(if6bDueForOpenWait(state, marker, T(250) as any)).toEqual([]);
      expect((await must(r.clock.sealOwn(X1))).receipt).toBeDefined();
    } finally {
      await r.h.campaign.close().catch(() => undefined);
    }
  });
});

describe("WAIT-4A.2b R2.6: registration is default-denied under the successor, before and after OPEN", () => {
  it("a copied-time notice object is refused before the marker and after the wait settles; the refusal is the successor's own, not the old fence", async () => {
    const r0 = await rig(false, 200);
    try {
      // after OPEN the W2 fence refuses every novel group; the successor deny is what refuses it BEFORE any wait, so build a pre-marker state here
      void r0;
    } finally {
      await r0.h.campaign.close().catch(() => undefined);
    }
    let signed!: ReturnType<typeof signedWorkshopLaneX>;
    const h = await openWorkshop("glassbell", {
      fixedKeys: deterministicFixtureKeys(generateFixtureRunnerKeys().keyId),
      laneX(k) {
        signed = signedWorkshopLaneX(k, true);
        return signed.fixture;
      },
    });
    try {
      const store = h.campaign.store;
      const duty = store.listFacts().find((f) => WorkshopDutySchema.safeParse(f.value).success)!;
      signed.authorize(workshopView(store), X1, duty.key);
      const publisher = new WorkshopNoticeAdapter(
        store,
        h.admission.historyVerificationId!,
        signed.fixture.noticeSource,
      );
      const enrolled = await must(publisher.enrol(X1, duty.key)!);
      const enrolment = store
        .listFacts()
        .find(
          (f) =>
            f.provenance.group_id === enrolled.receipt.group_id &&
            WorkshopNoticeEnrolmentSchema.safeParse(f.value).success,
        )!;
      const object = workshopNoticeTemporalObject(
        enrolment,
        store.getFact(h.charterInput.production_operation)!,
      )!;
      const facts = allFacts(store);
      const refused: any = await h.register.registerObject({
        ...openingPublication("notice-object"),
        object,
      });
      expect(refused.ok).toBe(false);
      expect(refused.error.details.reason).toBe("WORKSHOP_NOTICE_OBJECT_DENIED");
      expect(allFacts(store)).toBe(facts);
      // and an index write naming a notice object is denied too
      const coordinator = new TemporalCoordinator(store, new StageProviderRegistry());
      const refusedAgain: any = await coordinator.registerObject({
        ...openingPublication("notice-object-2"),
        object,
      });
      expect(refusedAgain.ok).toBe(false);
      expect(allFacts(store)).toBe(facts);
    } finally {
      await h.campaign.close().catch(() => undefined);
    }
    // after the first wait settles: refused (here by the W2 fence's claim on the settled predecessor, and in any case never admitted)
    const s = await settledX1(false);
    try {
      const view = workshopView(s.store);
      const object = workshopNoticeTemporalObject(
        s.enrolment,
        s.store.getFact(s.h.charterInput.production_operation)!,
      );
      void view;
      if (object) {
        const facts = allFacts(s.store);
        const refused: any = await s.h.register.registerObject({
          ...openingPublication("notice-object-late"),
          object,
        });
        expect(refused.ok).toBe(false);
        expect(allFacts(s.store)).toBe(facts);
      }
    } finally {
      await s.h.campaign.close().catch(() => undefined);
    }
  });
});

describe("WAIT-4A.2b R2.2: no hidden schedule is read before OPEN (twins that differ only in the hidden completion instant)", () => {
  it("the pre-OPEN reads and outcomes of enrolment, marker and OPEN are identical for completion@600 and completion@750, and never touch the Production object, completion or boundary index", async () => {
    const trace = async (completion: number) => {
      const keys: string[] = [];
      const r = await (async () => {
        let signed!: ReturnType<typeof signedWorkshopLaneX>;
        const h = await openWorkshop("glassbell", {
          fixedKeys: deterministicFixtureKeys(generateFixtureRunnerKeys().keyId),
          laneX(k) {
            signed = signedWorkshopLaneX(k, true);
            return signed.fixture;
          },
          productionCompletion: completion,
        });
        return { h, signed };
      })();
      try {
        const store = r.h.campaign.store;
        const policy = {
          catalogueSha256: GM_WAIT_CATALOGUE_CURRENT_SHA256,
          historyVerificationId: r.h.admission.historyVerificationId!,
          kernelRule,
        };
        const clock = new GmWaitCustody(store, policy);
        const duty = store.listFacts().find((f) => WorkshopDutySchema.safeParse(f.value).success)!;
        const facts = store.canonicalState!().facts;
        const original = facts.get.bind(facts);
        const spy = vi.spyOn(facts, "get").mockImplementation((k: string) => {
          keys.push(k);
          return original(k);
        });
        const root = r.signed.authorize(workshopView(store), X1, duty.key);
        const publisher = new WorkshopNoticeAdapter(
          store,
          policy.historyVerificationId,
          r.signed.fixture.noticeSource,
        );
        const enrolled = await must(publisher.enrol(X1, duty.key)!);
        const enrolment = store
          .listFacts()
          .find(
            (f) =>
              f.provenance.group_id === enrolled.receipt.group_id &&
              WorkshopNoticeEnrolmentSchema.safeParse(f.value).success,
          )!;
        const marked: any = await clock.publishMarker({
          proof: proofOf(),
          initialRequestSha256: root,
          request: {
            cause: "fixture:addressed-notice",
            triggerRef: "fixture:request",
            target: T(200),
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
        });
        const opened: any = await clock.open(proofOf());
        spy.mockRestore();
        const campaign = store.head().campaign_id;
        // identities are hashes of the campaign (hence of the profile digest), so only their SHAPE is comparable between twins
        const norm = (text: string) =>
          text
            .split(campaign)
            .join("<campaign>")
            .replace(/[0-9a-f]{64}/g, "<h>");
        const written = [
          enrolment.key,
          workshopReservationKey(campaign, r.h.source.pc.id),
          temporalGmWaitMarkerKey(X1),
          temporalTransactionAuthorityKey(gmWaitTransactionId(X1)),
          temporalGmWaitByPcKey(r.h.source.pc.id),
        ].map((k) => [norm(k), norm(JSON.stringify(store.getFact(k)?.value ?? null))]);
        return {
          ok: [enrolled.replayed, marked.ok, opened.ok, opened.value?.slot],
          reads: [...new Set(keys)].map(norm).sort(),
          written,
        };
      } finally {
        await r.h.campaign.close().catch(() => undefined);
      }
    };
    const a = await trace(600);
    const b = await trace(750);
    expect(a.ok).toEqual([false, true, true, "ACTIVE"]);
    expect(b.ok).toEqual(a.ok);
    expect(b.reads).toEqual(a.reads);
    // what enrolment, marker and OPEN WROTE is identical (modulo identity hashes): the hidden completion instant reaches none of it
    expect(b.written).toEqual(a.written);
    expect(JSON.stringify(a.written)).not.toContain('"value":600');
    expect(JSON.stringify(b.written)).not.toContain('"value":750');
    // the attachment's sources are read only after OPEN, never by enrolment, marker or OPEN
    expect(a.reads.some((k) => k === TEMPORAL_BOUNDARY_INDEX_KEY)).toBe(false);
    expect(a.reads.some((k) => k.includes("production/completion"))).toBe(false);
    expect(a.reads.some((k) => k.includes("temporal/object/obj-production"))).toBe(false);
  });
});

describe("WAIT-4A.2b R2.3/R2.4: raw and forged groups never credit the attached stage", () => {
  it("the notice cannot be credited early, a wrong-X claim and a forged or duplicate group are refused, and none of it disturbs the lawful seal", async () => {
    const r = await rig(false, 600);
    try {
      const { store } = r;
      const commits: any[] = [];
      const original = store.commit.bind(store);
      const spy = vi.spyOn(store, "commit").mockImplementation(async (g: any) => {
        const res: any = await original(g);
        commits.push({ group: g, ok: res.ok });
        return res;
      });
      try {
        // only Health is credited: the notice (last at the instant) cannot be credited early, even by the owner's own exact derivation
        const health: any = await advanceWorkshopWaitStage(
          store,
          X1,
          r.signed.fixture.noticeSource,
        );
        expect(health.result.ok).toBe(true);
        const early = deriveNoticeOccurrence(
          workshopView(store),
          r.enrolment.key,
          r.signed.fixture.noticeSource,
        );
        const head = store.head();
        if (early) {
          const refused: any = await store.commit(early);
          expect(refused.ok).toBe(false);
          expect(refused.error.details.reason).toBe("GM_WAIT_STAGE_CLAIM_UNSOURCED");
        }
        expect(store.head()).toEqual(head);
        // finish the lawful route; the last committed group is the owner's occurrence stage
        const ops = [
          health.stage.owner_operation.operation,
          ...(await stageAll(store, X1, r.signed.fixture.noticeSource)),
        ];
        expect(ops).toEqual(FULL_ROUTE);
      } finally {
        spy.mockRestore();
      }
      const occurrence = commits.filter((c) => c.ok).at(-1)!.group;
      expect(occurrence.writes.some((w: any) => w.key.startsWith("world-state/"))).toBe(true);
      const sealable = store.head();
      const forged = (edit: (g: any) => any) => store.commit(edit(structuredClone(occurrence)));
      // a duplicate after credit, under fresh identities
      expect(
        (
          (await forged((g) => ({
            ...g,
            group_id: "duplicate:second-writer",
            intent_id: "duplicate:second-writer",
          }))) as any
        ).ok,
      ).toBe(false);
      // a claim to be a stage of another X (cause and identity re-pointed)
      expect(
        (
          (await forged((g) => ({
            ...g,
            group_id: "wrong-x:g",
            intent_id: "wrong-x:i",
            cause: "transaction:gm-wait:" + X2,
          }))) as any
        ).ok,
      ).toBe(false);
      // a forged group: same identity, altered write
      const tampered: any = await forged((g) => {
        g.writes[0].value = { ...(g.writes[0].value as object), forged: true };
        return g;
      });
      expect(tampered.ok).toBe(false);
      expect(store.head()).toEqual(sealable);
      // none of it disturbed the lawful seal
      const sealed: any = await r.clock.sealOwn(X1);
      expect(sealed.ok, JSON.stringify(sealed)).toBe(true);
      const seal = GmWaitStagedTransactionSchema.parse(
        store.getFact(temporalTransactionKey(gmWaitTransactionId(X1)))!.value,
      );
      expect(seal.stages).toHaveLength(5);
    } finally {
      await r.h.campaign.close().catch(() => undefined);
    }
  });
});
