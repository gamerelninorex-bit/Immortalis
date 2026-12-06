/* eslint-disable @typescript-eslint/no-explicit-any -- the rig pokes at raw groups, fact maps and stored values */
// WAIT-4A.1 — the World-State owner terminal (R-5(2) SETTLED_NOT_OCCURRED) of an ORDINARY quiet seal, mechanism only, new forward lineages only.
//
// Every positive here is a SCRIPTED TESTKIT mechanism exercise (T1): the genuine B3 Lane X IF-6b identity with its signed DISPOSABLE owner, never a
// live GM wait, an AI GM, a named client or a retained-storage result. The quiet wait is the Lane X route with ONE change, the target: it lies before
// every indexed boundary (see g1-quiet-seal.test.ts, whose characterisation of the refused terminal this slice turns into a positive).
//
// NOT claimed: a second COMPLETE wait crossing the stale cue (WAIT-4A.2b / R-7(2)), calendar retirement, a new stop reason, historical migration, R-8.5
// WITHDRAWN, production activation, or any live GM / client behaviour.
import { describe, expect, it } from "vitest";
import {
  GM_WAIT_IF6B_FORWARD_ATTACHMENT_SEGMENT,
  GM_WAIT_IF6B_NEXT_ENROLMENT_SEGMENT,
  GM_WAIT_IF6B_QUIET_AFTERMATH_SEGMENT,
  GM_WAIT_IF6B_QUIET_SEAL_SEGMENT,
  GM_WAIT_IF6B_POLICY,
  GmWaitMarkerSchema,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_STATE_KEY,
  gmWaitHistoryCarriesQuietAftermath,
  temporalGmWaitMarkerKey,
  temporalObjectKey,
  temporalTransactionKey,
  type CommitGroup,
} from "@immortalis/contracts";
import {
  WORKSHOP_SECOND,
  WorkshopDutySchema,
  WorkshopNoticeEnrolmentSchema,
  WorkshopNoticeReservationSchema,
  workshopOccurrenceKey,
  workshopReservationKey,
} from "../../packages/contracts/src/workshop-opening.ts";
import { GmWaitCustody, factKind, sha256Canonical, type CampaignState } from "@immortalis/engine";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  gmWaitMarkerIntentId,
  gmWaitOpenIntentId,
  gmWaitReconcileIntentId,
  gmWaitTransactionId,
  gmWaitX,
} from "../../packages/engine/src/gm-wait-identity.ts";
import { transactionIntentId } from "../../packages/engine/src/temporal/identity.ts";
import { fixtureMsEconomyForwardAdmission } from "../../packages/engine/src/owners/admission.ts";
import { workshopGroupCheck } from "../../packages/engine/src/owners/workshop/admission.ts";
import {
  WORKSHOP_GENERATION_G1_DRAFT,
  WORKSHOP_GENERATION_G1_FORWARD,
  WORKSHOP_G0_FIXTURE_BASE,
  WORKSHOP_G1_CATALOGUE_SHA256,
  composeWorkshopIdentity,
  workshopCandidates,
  workshopCurrentGeneration,
  workshopEconomyForwardGeneration,
} from "../../packages/engine/src/owners/workshop/generation.ts";
import { workshopLaneXAdmission } from "../../packages/engine/src/owners/workshop/lane-x.ts";
import {
  WorkshopNoticeAdapter,
  deriveNoticeEnrolment,
  deriveNoticeSettlement,
  noticeSettlementReceipt,
} from "../../packages/engine/src/owners/workshop/notice-publication.ts";
import { workshopNoticeTemporalObject } from "../../packages/engine/src/owners/workshop/notice-temporal.ts";
import { workshopView } from "../../packages/engine/src/owners/workshop/publication.ts";
import { IF6B_POLICY } from "../../packages/engine/src/temporal/if6b-stage.ts";
import { signedWorkshopLaneX } from "../support/b3-lane-x.ts";
import {
  openWorkshop,
  openingPublication,
  registersLegacyNoticeObject,
} from "../support/b3-opening.ts";
import { JOURNALS, headKey, openGenuineLaneX } from "../support/f014b-original-policy.ts";
import { must } from "../support/temporal.ts";
import { proofOf } from "./b2-support.ts";

const QUIET = 200; // before the earliest indexed boundary (300) of the Lane X route
const kernelRule = factKind("temporal_state").rule;
const G1_QUIET_SEAL_ID = (id: string) => id.replace(GM_WAIT_IF6B_QUIET_AFTERMATH_SEGMENT, "");

/** The genuine Lane X IF-6b rig, taken exactly to OPEN, for a wait whose target is `value` workshop-seconds. */
async function laneRig(value: number, forward = false) {
  let signed!: ReturnType<typeof signedWorkshopLaneX>;
  const h = await openWorkshop("glassbell", {
    ...(forward ? { laneXAdmission: fixtureMsEconomyForwardAdmission } : {}),
    laneX(keys) {
      signed = signedWorkshopLaneX(keys, !forward);
      return signed.fixture;
    },
  });
  const proof = proofOf();
  const x = (gmWaitX("session-original-1", "1") as { x: string }).x;
  const target = { unit: WORKSHOP_SECOND, value };
  const policy = {
    catalogueSha256: GM_WAIT_CATALOGUE_CURRENT_SHA256,
    historyVerificationId: h.admission.historyVerificationId!,
    kernelRule,
  };
  const store = h.campaign.store;
  const clock = new GmWaitCustody(store, policy);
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
  await must(clock.open(proof));
  return { h, signed, proof, x, target, policy, store, clock, enrolment, object, publisher, duty };
}
type LaneRig = Awaited<ReturnType<typeof laneRig>>;

const copyOf = (state: CampaignState, edit: (facts: Map<string, any>) => void): CampaignState => {
  const facts = new Map(state.facts);
  edit(facts);
  return { ...state, facts };
};
const statusOf = (r: LaneRig) =>
  (WorkshopNoticeEnrolmentSchema.parse(r.store.getFact(r.enrolment.key)!.value).state as any)
    .status;
const slotStatusOf = (r: LaneRig) =>
  (
    WorkshopNoticeReservationSchema.parse(
      r.store.getFact(workshopReservationKey(r.store.head().campaign_id, r.h.source.pc.id))!.value,
    ).state as any
  ).status;
const laneOf = (r: LaneRig, id = r.policy.historyVerificationId) =>
  workshopLaneXAdmission(r.h.profile, r.signed.fixture, id);

/**
 * The trusted reconciliation invoker, as a test composes it: World-State DERIVES the terminal, the Temporal custody PUBLISHES it under the verified original
 * proof of the same X, and a retry is answered from the original receipt. No production module composes these two owners yet (WAIT-3 / WAIT-7).
 */
const settleQuiet = async (
  store: LaneRig["store"],
  custody: GmWaitCustody,
  enrolmentKey: string,
  proof: LaneRig["proof"],
) => {
  const view = workshopView(store);
  const group = deriveNoticeSettlement(view, enrolmentKey, false);
  if (group) return custody.publishAftermath(proof, group);
  const done = noticeSettlementReceipt(view, enrolmentKey);
  return done ? custody.originalAftermath(proof, done) : undefined;
};
const settled1 = async (call: ReturnType<typeof settleQuiet>) => {
  const r = await call;
  if (!r || !r.ok) throw new Error(JSON.stringify(r));
  return r.value;
};

/** the rig taken to the point at which the ordinary quiet terminal is the one thing left to publish */
async function reconciled(forward = false) {
  const r = await laneRig(QUIET, forward);
  await must(r.clock.sealOwn(r.x));
  await must(r.clock.reconcile(r.proof));
  return r;
}

describe("WAIT-4A.1 the quiet aftermath: World-State settles the reservation of an ordinary quiet wait", () => {
  it.each([[false], [true]])(
    "settles once after the exact quiet seal and its reconciliation, replays the original receipt, and survives a cold reopen before and after  (Economy class: forward=%s)",
    async (forward) => {
      const r = await reconciled(forward);
      try {
        const { store, clock, publisher, enrolment, proof, h } = r;
        expect(gmWaitHistoryCarriesQuietAftermath(r.policy.historyVerificationId)).toBe(true);
        expect(statusOf(r)).toBe("PENDING");
        expect(slotStatusOf(r)).toBe("PENDING");
        // cold reopen BEFORE the owner settlement reproduces the exact state, under the SAME new policy
        const headBefore = store.head();
        await h.campaign.close();
        const first = await must(h.reopen());
        expect(first.store.head()).toEqual(headBefore);
        const reopenedClock = new GmWaitCustody(first.store, r.policy);
        expect(reopenedClock.status(h.source.pc.id).state).toBe("SEALED_RECONCILED");

        const before = new Map(first.store.listFacts().map((f) => [f.key, f.version] as const));
        const done = await settled1(settleQuiet(first.store, reopenedClock, enrolment.key, proof));
        expect(done.replayed).toBe(false);
        expect(done.slot).toBe("SEALED_RECONCILED");
        const after = new Map(first.store.listFacts().map((f) => [f.key, f.version] as const));
        // exactly two facts differ: the enrolment and its reservation. No clock, Production, object, boundary-index or custody fact moves.
        const changed = [...after].filter(([k, v]) => before.get(k) !== v).map(([k]) => k);
        expect(changed.sort()).toEqual(
          [
            enrolment.key,
            workshopReservationKey(first.store.head().campaign_id, h.source.pc.id),
          ].sort(),
        );
        expect(after.get(TEMPORAL_STATE_KEY)).toBe(before.get(TEMPORAL_STATE_KEY));
        expect(after.get(TEMPORAL_BOUNDARY_INDEX_KEY)).toBe(
          before.get(TEMPORAL_BOUNDARY_INDEX_KEY),
        );
        expect(after.get(temporalObjectKey(r.object.object_id))).toBe(
          before.get(temporalObjectKey(r.object.object_id)),
        );
        const settled = WorkshopNoticeEnrolmentSchema.parse(
          first.store.getFact(enrolment.key)!.value,
        );
        expect((settled.state as any).status).toBe("SETTLED_NOT_OCCURRED");
        expect((settled.state as any).terminal.key).toBe(temporalTransactionKey(`gm-wait:${r.x}`));
        // retry returns the ORIGINAL receipt, writes nothing
        const head = first.store.head();
        const retried = await settled1(
          settleQuiet(first.store, reopenedClock, enrolment.key, proof),
        );
        expect(retried.replayed).toBe(true);
        expect(retried.receipt).toEqual(done.receipt);
        expect(first.store.head()).toEqual(head);
        // the PC's reservation slot is released by the terminal; a second settlement has nothing to derive
        expect(
          deriveNoticeSettlement(workshopView(first.store), enrolment.key, false),
        ).toBeUndefined();

        // cold reopen AFTER the owner settlement reproduces the exact state
        await first.store.close?.();
        await h.campaign.close().catch(() => undefined);
        const second = await must(h.reopen());
        expect(second.store.head()).toEqual(head);
        const replayed = await settled1(
          settleQuiet(
            second.store,
            new GmWaitCustody(second.store, r.policy),
            enrolment.key,
            proof,
          ),
        );
        expect(replayed.replayed).toBe(true);
        expect(replayed.receipt).toEqual(done.receipt);
        expect(second.store.head()).toEqual(head);
        void clock;
        void publisher;
        void store;
      } finally {
        await r.h.campaign.close().catch(() => undefined);
      }
    },
  );

  it("refuses a raw, identical group (no verified original proof), another wait's proof, and every early point", async () => {
    const r = await laneRig(QUIET);
    try {
      const { store, clock, enrolment, proof, x } = r;
      // ACTIVE: nothing to derive; nothing publishes
      expect(deriveNoticeSettlement(workshopView(store), enrolment.key, false)).toBeUndefined();
      expect(await settleQuiet(store, clock, enrolment.key, proof)).toBeUndefined();
      const active = store.canonicalState!();
      await must(clock.sealOwn(x));
      // SEALED_UNRECONCILED: the owner cannot derive it yet
      expect(deriveNoticeSettlement(workshopView(store), enrolment.key, false)).toBeUndefined();
      expect(await settleQuiet(store, clock, enrolment.key, proof)).toBeUndefined();
      const sealed = store.canonicalState!();
      await must(clock.reconcile(proof));
      const group = deriveNoticeSettlement(workshopView(store), enrolment.key, false)!;
      expect(group).toBeDefined();
      const lane = laneOf(r);
      const reconciledState = store.canonicalState!();
      expect(lane.verifyQuietAftermath!(group, reconciledState)?.x).toBe(x);
      // the same group judged at an EARLIER prestate is not the quiet terminal (ACTIVE, or sealed but not reconciled)
      expect(lane.verifyQuietAftermath!(group, active)).toBeUndefined();
      expect(lane.verifyQuietAftermath!(group, sealed)).toBeUndefined();

      const head = store.head();
      // a raw, byte-identical group with no ephemeral proof is held, however well-formed
      expect(await store.commit(group)).toMatchObject({
        ok: false,
        error: { details: { reason: "GM_WAIT_PROOF_MISSING" } },
      });
      // another wait's verified proof does not derive this X
      const foreign = proofOf("session-original-2", "7");
      expect(await clock.publishAftermath(foreign, group)).toMatchObject({
        ok: false,
        error: { details: { reason: "GM_WAIT_PROOF_MISMATCH" } },
      });
      expect(clock.originalAftermath(foreign, group.intent_id)).toMatchObject({ ok: false });
      expect(store.head()).toEqual(head);
      expect(statusOf(r)).toBe("PENDING");
      // and the owner still settles with the right proof afterwards: nothing above spent or poisoned the terminal
      expect((await settleQuiet(store, clock, enrolment.key, proof))!.ok).toBe(true);
      expect(statusOf(r)).toBe("SETTLED_NOT_OCCURRED");
    } finally {
      await r.h.campaign.close().catch(() => undefined);
    }
  });

  it("refuses a foreign PC, X or campaign, an altered version or group, a wrong policy, an existing occurrence or cue completion, nonzero stages and any remainder", async () => {
    const r = await reconciled();
    try {
      const { store, enrolment, x } = r;
      const state = store.canonicalState!();
      const group = deriveNoticeSettlement(workshopView(store), enrolment.key, false)!;
      const lane = laneOf(r);
      expect(lane.verifyQuietAftermath!(group, state)?.x).toBe(x);
      const edited = (edit: (g: any) => void): CommitGroup => {
        const g = structuredClone(group) as any;
        edit(g);
        return g;
      };
      for (const [label, tampered] of [
        ["foreign PC", edited((g) => (g.writes[0].value.binding.pc_id = "pc-someone-else"))],
        ["foreign X", edited((g) => (g.writes[0].value.binding.x = "0".repeat(64)))],
        ["foreign campaign", edited((g) => (g.campaign_id = "fixture:another-campaign"))],
        ["altered enrolment version", edited((g) => (g.writes[0].expected_version += 1))],
        ["altered group", edited((g) => (g.group_id += "-altered"))],
        ["altered terminal", edited((g) => (g.writes[0].value.state.terminal.version += 1))],
      ] as const)
        expect(lane.verifyQuietAftermath!(tampered, state), label).toBeUndefined();

      // wrong policy: an identity without the aftermath segment (G1, or any earlier one) never qualifies
      const g1Id = G1_QUIET_SEAL_ID(r.policy.historyVerificationId);
      const g0Id = g1Id.replace(GM_WAIT_IF6B_QUIET_SEAL_SEGMENT, "");
      expect(g1Id).not.toBe(r.policy.historyVerificationId);
      expect(gmWaitHistoryCarriesQuietAftermath(g1Id)).toBe(false);
      expect(gmWaitHistoryCarriesQuietAftermath(g0Id)).toBe(false);
      for (const id of [g1Id, g0Id])
        expect(laneOf(r, id).verifyQuietAftermath!(group, state)).toBeUndefined();
      // the owner's own admission refuses the terminal of a quiet seal under an identity that does not carry the segment
      for (const id of [g1Id, g0Id])
        expect(
          workshopGroupCheck(group, state, r.h.profile, id, r.signed.fixture.noticeSource),
        ).toMatchObject({ code: "REFERENCE_INVALID" });
      expect(
        workshopGroupCheck(
          group,
          state,
          r.h.profile,
          r.policy.historyVerificationId,
          r.signed.fixture.noticeSource,
        ),
      ).toBeNull();

      // an occurrence or the original Production completion already exists: no quiet terminal (the due stage owns that disposition)
      const e = WorkshopNoticeEnrolmentSchema.parse(enrolment.value);
      const occurrenceKey = workshopOccurrenceKey(
        e.binding.world_id,
        e.binding.locus_id,
        e.binding.notice_id,
      );
      const withOccurrence = copyOf(state, (facts) =>
        facts.set(occurrenceKey, { ...enrolment, key: occurrenceKey }),
      );
      expect(lane.verifyQuietAftermath!(group, withOccurrence)).toBeUndefined();
      const operationId = e.binding.cue_operation.key.split("/").at(-1)!;
      const completionKey = `production/completion/${operationId}`;
      const withCompletion = copyOf(state, (facts) =>
        facts.set(completionKey, { ...enrolment, key: completionKey }),
      );
      expect(lane.verifyQuietAftermath!(group, withCompletion)).toBeUndefined();

      // a seal that credited a stage, or left a remainder, is not the quiet seal
      const sealKey = temporalTransactionKey(`gm-wait:${x}`);
      const seal = state.facts.get(sealKey)!;
      const withStage = copyOf(state, (facts) =>
        facts.set(sealKey, {
          ...seal,
          value: { ...(seal.value as any), stages: [(seal.value as any).stages[0] ?? {}] },
        }),
      );
      expect(lane.verifyQuietAftermath!(group, withStage)).toBeUndefined();
      const withRemainder = copyOf(state, (facts) =>
        facts.set(sealKey, {
          ...seal,
          value: {
            ...(seal.value as any),
            outcome: { ...(seal.value as any).outcome, remainder: (seal.value as any).outcome },
          },
        }),
      );
      expect(lane.verifyQuietAftermath!(group, withRemainder)).toBeUndefined();
      // the marker of ANOTHER policy identity does not bind this terminal
      const markerKey = temporalGmWaitMarkerKey(x);
      const marker = GmWaitMarkerSchema.parse(state.facts.get(markerKey)!.value);
      const otherPolicy = copyOf(state, (facts) =>
        facts.set(markerKey, {
          ...state.facts.get(markerKey)!,
          value: {
            ...marker,
            policy: { ...marker.policy, history_verification_id: g1Id },
          },
        }),
      );
      expect(lane.verifyQuietAftermath!(group, otherPolicy)).toBeUndefined();
    } finally {
      await r.h.campaign.close().catch(() => undefined);
    }
  });

  it("answers a retry only from the persisted quiet terminal of the proof's OWN X: after the commit and after a cold reopen, a foreign proof, an unrelated receipt or an altered group is refused, and the same-X exact replay is preserved", async () => {
    const r = await reconciled();
    try {
      const { store, enrolment, proof, x, h } = r;
      const group = deriveNoticeSettlement(workshopView(store), enrolment.key, false)!;
      const first = await must(r.clock.publishAftermath(proof, group));
      expect(first.replayed).toBe(false);
      const foreign = proofOf("session-original-2", "7");
      const unrelated = [
        gmWaitMarkerIntentId(x),
        gmWaitOpenIntentId(x),
        transactionIntentId(gmWaitTransactionId(x)),
        gmWaitReconcileIntentId(x),
        // the enrolment's own (earlier) commit: a real receipt, but not an aftermath
        enrolment.provenance.group_id.replace("workshop-group:", "workshop-intent:"),
      ];
      const altered = [
        { ...group, group_id: group.group_id + "-altered" },
        { ...group, writes: group.writes.slice(0, 1) },
        { ...group, cause: "workshop-original-owner-altered" },
      ] as CommitGroup[];
      const conflict = { ok: false, error: { code: "GM_WAIT_X_CONFLICT" } };
      const prove = async (custody: GmWaitCustody, head: unknown, headOf: () => unknown) => {
        // a proof for ANOTHER X cannot fetch this wait's receipt by either entry point, and never sees it labelled
        expect(await custody.publishAftermath(foreign, group)).toMatchObject(conflict);
        expect(custody.originalAftermath(foreign, group.intent_id)).toMatchObject(conflict);
        // the right proof cannot fetch an UNRELATED receipt, nor a non-aftermath one, nor an unknown identity
        for (const intent of [...unrelated, "workshop-intent:" + "0".repeat(64)])
          expect(custody.originalAftermath(proof, intent), intent).toMatchObject({ ok: false });
        // an altered group under the real intent identity is a conflict, not the original receipt
        for (const g of altered)
          expect(await custody.publishAftermath(proof, g)).toMatchObject(conflict);
        expect(headOf()).toEqual(head);
        // and the exact same-X retry is still answered from the ORIGINAL receipt, by both entry points
        const again = await must(custody.publishAftermath(proof, group));
        expect(again.replayed).toBe(true);
        expect(again.receipt).toEqual(first.receipt);
        const byIntent = await must(
          Promise.resolve(custody.originalAftermath(proof, group.intent_id)),
        );
        expect(byIntent.receipt).toEqual(first.receipt);
        expect(headOf()).toEqual(head);
      };
      await prove(r.clock, store.head(), () => store.head());
      // cold reopen: the same refusals and the same exact replay, from the persisted journal alone
      await h.campaign.close();
      const reopened = await must(h.reopen());
      await prove(new GmWaitCustody(reopened.store, r.policy), reopened.store.head(), () =>
        reopened.store.head(),
      );
      expect(reopened.store.head()).toEqual(store.head());
    } finally {
      await r.h.campaign.close().catch(() => undefined);
    }
  });

  it("blocks the next enrolment's DERIVATION before the terminal and allows it after, with the same owner and the original schedule intact (genuinely authorized x2); a raw commit is held", async () => {
    const r = await reconciled();
    try {
      const { store, enrolment, duty, publisher, clock, proof, signed, object, x } = r;
      const x2 = (gmWaitX("session-original-1", "2") as { x: string }).x;
      const source = signed.fixture.noticeSource;
      const derive = () =>
        deriveNoticeEnrolment(
          workshopView(store),
          x2,
          duty.key,
          r.policy.historyVerificationId,
          source,
        );
      // the second request is GENUINELY authorized (a signed original), so a refusal here can only be the pending reservation
      signed.authorize(workshopView(store), x2, duty.key);
      expect(derive()).toBeUndefined();
      expect(await publisher.enrol(x2, duty.key)).toBeUndefined();
      const scheduleBefore = {
        object: store.getFact(temporalObjectKey(object.object_id)),
        index: store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY),
        operation: store.getFact(r.h.charterInput.production_operation),
        owner: enrolment.owner,
      };
      expect((await settleQuiet(store, clock, enrolment.key, proof))!.ok).toBe(true);
      // nothing about the ORIGINAL schedule moved: the still-future notice object, its indexed boundary and the Production operation
      expect(store.getFact(temporalObjectKey(object.object_id))).toEqual(scheduleBefore.object);
      expect(store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY)).toEqual(scheduleBefore.index);
      expect(store.getFact(r.h.charterInput.production_operation)).toEqual(
        scheduleBefore.operation,
      );
      expect(store.getFact(enrolment.key)!.owner).toBe(scheduleBefore.owner);
      const legacy = store.getFact(temporalObjectKey(object.object_id));
      if (legacy) expect((legacy.value as any).next_boundary).not.toBeNull();
      // the forward-attachment generation registers no notice object: the still-future cue is the genuine Production boundary, still indexed
      else
        expect(
          (store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY)!.value as any).entries.length,
        ).toBeGreaterThan(0);
      // the same genuinely authorized request now DERIVES: the reservation no longer blocks it
      signed.authorize(workshopView(store), x2, duty.key);
      const next = derive();
      expect(next).toBeDefined();
      expect(
        (WorkshopNoticeEnrolmentSchema.parse(next!.writes[0]!.value).state as any).status,
      ).toBe("PENDING");
      // WAIT-4A.2a (#128): the group pins the clock, whose last writer is X's own seal group, and the by-PC index, whose last writer is X's reconciliation. Both are
      // pinned READS of the settled predecessor. A raw commit without the verified original proof of the NEW X is held (the full lifecycle is wait-4a2a-next-enrolment.test.ts).
      const sealGroup = store.getFact(temporalTransactionKey(`gm-wait:${x}`))!.provenance.group_id;
      expect(next!.depends_on).toContain(sealGroup);
      expect(store.getFact(TEMPORAL_STATE_KEY)!.provenance.group_id).toBe(sealGroup);
      const head = store.head();
      expect(await store.commit(next!)).toMatchObject({
        ok: false,
        error: { details: { reason: "GM_WAIT_PROOF_MISSING" } },
      });
      expect(store.head()).toEqual(head);
      // NOT claimed: a second complete wait crossing the stale cue (WAIT-4A.2b)
    } finally {
      await r.h.campaign.close().catch(() => undefined);
    }
  });
});

describe("WAIT-4A.1 original generations are frozen history: G1 replays unchanged and refuses the new terminal", () => {
  const inputs = {
    base: WORKSHOP_G0_FIXTURE_BASE,
    profileSha256: "a".repeat(64),
    noticeVerificationId: "fixture:C54:test",
    laneX: { economyDraft: true, choiceSha256: "b".repeat(64) },
  };
  const FORWARD_SEG = "+B3-E-ECONOMY-REALIZED-ACCESS@2026-11-26T23:22:06.437Z";

  it("freezes both exact G1 pairs: each recomputes to the identity #148's CURRENT recipe spelled, with the 6d343dec digest, in its own class", () => {
    expect(WORKSHOP_G1_CATALOGUE_SHA256).toBe(
      "6d343dec87934ffba04607a2ebef58e8a101cada9f75245eac142980daf84e24",
    );
    // #148's recipe, spelled out literally (not through any live constant)
    const draftG1 = composeWorkshopIdentity(inputs, {
      if6bPolicy: "F-014B-IF-6b-D2-AD5@2026-11-23T11:42:34.869Z",
      quietSealSegment: "+G1-QUIET-SEAL-V1@2026-11-26T23:55:57.797Z",
    });
    expect(WORKSHOP_GENERATION_G1_DRAFT.identity(inputs)).toBe(draftG1);
    const forwardInputs = {
      ...inputs,
      laneX: { economyDraft: false, choiceSha256: "b".repeat(64) },
    };
    const forwardG1 = composeWorkshopIdentity(forwardInputs, {
      if6bPolicy: "F-014B-IF-6b-D2-AD5@2026-11-23T11:42:34.869Z",
      economyForwardSegment: FORWARD_SEG,
      quietSealSegment: "+G1-QUIET-SEAL-V1@2026-11-26T23:55:57.797Z",
    });
    expect(WORKSHOP_GENERATION_G1_FORWARD.identity(forwardInputs)).toBe(forwardG1);
    expect(WORKSHOP_GENERATION_G1_FORWARD.economyClass).toBe("ECONOMY_REALIZED_ACCESS_FORWARD");
    expect(WORKSHOP_GENERATION_G1_DRAFT.economyClass).toBeUndefined();
    expect(Object.isFrozen(WORKSHOP_GENERATION_G1_DRAFT)).toBe(true);
    expect(Object.isFrozen(WORKSHOP_GENERATION_G1_FORWARD)).toBe(true);
  });

  it("the successor generation carries the aftermath segment immediately before the G1 segment and is a DISTINCT pair from G1", () => {
    const current = workshopCurrentGeneration(IF6B_POLICY);
    const id = current.identity(inputs);
    expect(
      id.endsWith(
        GM_WAIT_IF6B_QUIET_AFTERMATH_SEGMENT +
          GM_WAIT_IF6B_QUIET_SEAL_SEGMENT +
          "+" +
          GM_WAIT_IF6B_POLICY,
      ),
    ).toBe(true);
    expect(gmWaitHistoryCarriesQuietAftermath(id)).toBe(true);
    expect(gmWaitHistoryCarriesQuietAftermath(WORKSHOP_GENERATION_G1_DRAFT.identity(inputs))).toBe(
      false,
    );
    expect(id).not.toBe(WORKSHOP_GENERATION_G1_DRAFT.identity(inputs));
    const forward = workshopEconomyForwardGeneration(IF6B_POLICY, FORWARD_SEG);
    const fid = forward.identity({
      ...inputs,
      laneX: { economyDraft: false, choiceSha256: "b".repeat(64) },
    });
    expect(gmWaitHistoryCarriesQuietAftermath(fid)).toBe(true);
    expect(fid).toContain(
      FORWARD_SEG +
        GM_WAIT_IF6B_FORWARD_ATTACHMENT_SEGMENT +
        GM_WAIT_IF6B_NEXT_ENROLMENT_SEGMENT +
        GM_WAIT_IF6B_QUIET_AFTERMATH_SEGMENT,
    );
    // each class lists its own G1 entry and never the other class's
    const draft = workshopCandidates(inputs, current).map((c) => c.id);
    expect(draft).toEqual([
      "CURRENT",
      "WAIT_4A2A_DRAFT_153",
      "WAIT_4A1_DRAFT_152",
      "G1_DRAFT_148",
      "B3E_DRAFT_146",
      "G0_RESOLVER_149",
      "G0",
      "WAIT_4A2B_DRAFT_155",
      "PEOPLE_1A_DRAFT_158",
      "WAIT_4B1_DRAFT_159",
      "PEOPLE_1B_DRAFT_160",
      "PEOPLE_1B_INTEGRATED_DRAFT_160",
      "SOC_1A_INTEGRATED_DRAFT_162",
      "PRE_HEALTH_G_DRAFT",
      "PRE_P5_S0_DRAFT",
      "PRE_P5_S1_DRAFT",
      "PRE_P5_S2_DRAFT",
    ]);
    const fwd = workshopCandidates(
      { ...inputs, laneX: { economyDraft: false, choiceSha256: "b".repeat(64) } },
      forward,
    ).map((c) => c.id);
    expect(fwd).toEqual([
      "CURRENT",
      "WAIT_4A2A_FORWARD_153",
      "WAIT_4A1_FORWARD_152",
      "G1_FORWARD_148",
      "B3E_FORWARD_146",
      "WAIT_4A2B_FORWARD_155",
      "PEOPLE_1A_FORWARD_158",
      "WAIT_4B1_FORWARD_159",
      "PEOPLE_1B_FORWARD_160",
      "PEOPLE_1B_INTEGRATED_FORWARD_160",
      "SOC_1A_INTEGRATED_FORWARD_162",
      "PRE_HEALTH_G_FORWARD",
      "PRE_P5_S0_FORWARD",
      "PRE_P5_S1_FORWARD",
      "PRE_P5_S2_FORWARD",
    ]);
  });

  it.each([
    [JOURNALS.g1Draft, undefined, "draft class"],
    [JOURNALS.g1Forward, true, "forward class"],
  ] as const)(
    "a PRISTINE G1 journal written by main e866082 (%s, %s) replays strictly under this build, and the new terminal is refused for it",
    async (name, forward, _label) => {
      void _label;
      const { meta, h2, opened } = await openGenuineLaneX(name, undefined, forward);
      try {
        // independent historical evidence: the bytes the accepted G1 build wrote, not this build writing under an injected pair
        expect(meta.build.commit).toBe("e86608212e81505fe416b404ba19d23ea1015ca3");
        expect(meta.catalogueSha256).toBe(WORKSHOP_G1_CATALOGUE_SHA256);
        expect(
          meta.historyVerificationId.endsWith(
            GM_WAIT_IF6B_QUIET_SEAL_SEGMENT + "+" + GM_WAIT_IF6B_POLICY,
          ),
        ).toBe(true);
        expect(gmWaitHistoryCarriesQuietAftermath(meta.historyVerificationId)).toBe(false);
        expect(opened.ok, JSON.stringify(opened.ok ? null : opened.error)).toBe(true);
        if (!opened.ok) return;
        const store = opened.value.store;
        expect(headKey(store.head())).toEqual(headKey(meta.head));
        const marker = GmWaitMarkerSchema.parse(
          store.getFact(temporalGmWaitMarkerKey(meta.x))!.value,
        );
        expect(marker.policy.history_verification_id).toBe(meta.historyVerificationId);
        expect(marker.policy.catalogue_sha256).toBe(WORKSHOP_G1_CATALOGUE_SHA256);
        const custody = new GmWaitCustody(store, {
          catalogueSha256: meta.catalogueSha256,
          historyVerificationId: meta.historyVerificationId,
          kernelRule,
        });
        expect(custody.status(meta.pc).state).toBe(meta.slotAtClose);
        // a NEW live write under the original-only G1 pair is refused, exactly as G1 refused it: W2 sees a stage claim with no source witness
        const enrolmentKey = store
          .listFacts()
          .find((fact) => WorkshopNoticeEnrolmentSchema.safeParse(fact.value).success)!.key;
        const group = deriveNoticeSettlement(workshopView(store), enrolmentKey, false)!;
        expect(group).toBeDefined();
        const head = store.head();
        const refused = {
          ok: false,
          error: { details: { reason: "GM_WAIT_STAGE_CLAIM_UNSOURCED" } },
        };
        expect(await store.commit(group)).toMatchObject(refused);
        // even with the verified original proof of the same X, through the trusted invoker
        expect(await custody.publishAftermath(proofOf(), group)).toMatchObject(refused);
        expect(store.head()).toEqual(head);
        expect(
          (WorkshopNoticeEnrolmentSchema.parse(store.getFact(enrolmentKey)!.value).state as any)
            .status,
        ).toBe("PENDING");
        await opened.value.close();
      } finally {
        await h2.campaign.close().catch(() => undefined);
      }
    },
  );
});
