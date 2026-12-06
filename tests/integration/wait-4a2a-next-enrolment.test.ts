/* eslint-disable @typescript-eslint/no-explicit-any -- the rig pokes at raw groups, fact maps and stored values */
// WAIT-4A.2a (#128) — the NEXT fresh INITIAL enrolment of a PC whose previous ordinary quiet wait is settled, mechanism only, new forward lineages only.
//
// Every positive here is a SCRIPTED TESTKIT mechanism exercise (T1): the genuine B3 Lane X IF-6b identity with its signed DISPOSABLE owner, never a live GM wait, an
// AI GM, a named client or a retained-storage result. The provenance repair: the new enrolment pins the clock (last written by the old X's seal) and the by-PC index
// (last written by the old X's reconciliation), so it "depends on" two groups the kernel alone carries. W2 read that as a claim to be a stage of the old X. It is a
// canonical pinned read of a settled predecessor, admitted only by the selected generation that carries the next-enrolment segment, only for the exact owner-derived
// group, and only for a LIVE commit under the verified original proof of the NEW X.
//
// NOT claimed: a second COMPLETE wait crossing the stale cue (WAIT-4A.2b / R-7(2)), calendar retirement or attachment, a new stop reason, historical migration,
// R-8.5 WITHDRAWN, production activation, or any live GM / client behaviour.
import { describe, expect, it } from "vitest";
import {
  GM_WAIT_IF6B_FORWARD_ATTACHMENT_SEGMENT,
  GM_WAIT_IF6B_NEXT_ENROLMENT_SEGMENT,
  GM_WAIT_IF6B_QUIET_AFTERMATH_SEGMENT,
  GM_WAIT_IF6B_QUIET_SEAL_SEGMENT,
  GmWaitByPcIndexSchema,
  GmWaitMarkerSchema,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_STATE_KEY,
  gmWaitHistoryCarriesNextEnrolment,
  gmWaitHistoryCarriesQuietAftermath,
  temporalGmWaitByPcKey,
  temporalGmWaitMarkerKey,
  temporalObjectKey,
  temporalTransactionAuthorityKey,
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
import {
  CanonicalCampaign,
  GmWaitCustody,
  factKind,
  sha256Canonical,
  type CampaignState,
} from "@immortalis/engine";
import { generateFixtureRunnerKeys } from "@immortalis/testkit";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  deriveGmWaitFence,
  gmWaitFenceViolation,
} from "../../packages/engine/src/gm-wait-custody.ts";
import {
  gmWaitMarkerIntentId,
  gmWaitReconcileGroupId,
  gmWaitReconcileIntentId,
  gmWaitTransactionId,
  gmWaitX,
} from "../../packages/engine/src/gm-wait-identity.ts";
import { fixtureMsEconomyForwardAdmission } from "../../packages/engine/src/owners/admission.ts";
import {
  WORKSHOP_4A1_CATALOGUE_SHA256,
  WORKSHOP_4A2A_CATALOGUE_SHA256,
  WORKSHOP_B3E_FORWARD_SEGMENT,
  WORKSHOP_G0_FIXTURE_BASE,
  WORKSHOP_4A1_QUIET_AFTERMATH_SEGMENT,
  WORKSHOP_GENERATION_4A1_DRAFT,
  WORKSHOP_GENERATION_4A1_FORWARD,
  WORKSHOP_GENERATION_G1_DRAFT,
  WORKSHOP_GENERATION_G1_FORWARD,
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
import { IF6B_POLICY, installIf6b } from "../../packages/engine/src/temporal/if6b-stage.ts";
import { transactionGroupId } from "../../packages/engine/src/temporal/identity.ts";
import { signedWorkshopLaneX } from "../support/b3-lane-x.ts";
import {
  openWorkshop,
  openingPublication,
  registersLegacyNoticeObject,
} from "../support/b3-opening.ts";
import {
  JOURNALS,
  headKey,
  openGenuineLaneX,
  withoutCheckpoints,
} from "../support/f014b-original-policy.ts";
import { must } from "../support/temporal.ts";
import { deterministicFixtureKeys } from "../support/deterministic-keys.ts";
import { copyPackage, proofOf } from "./b2-support.ts";

const QUIET = 200; // before the earliest indexed boundary (300) of the Lane X route
const kernelRule = factKind("temporal_state").rule;

/** The genuine Lane X IF-6b rig, taken exactly to OPEN, for a wait whose target is `value` workshop-seconds. */
async function laneRig(value: number, forward = false) {
  let signed!: ReturnType<typeof signedWorkshopLaneX>;
  const keys = deterministicFixtureKeys(generateFixtureRunnerKeys().keyId);
  const h = await openWorkshop("glassbell", {
    ...(forward ? { laneXAdmission: fixtureMsEconomyForwardAdmission } : {}),
    fixedKeys: keys,
    laneX(k) {
      signed = signedWorkshopLaneX(k, !forward);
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
  return {
    h,
    signed,
    keys,
    proof,
    x,
    target,
    policy,
    store,
    clock,
    enrolment,
    object,
    publisher,
    duty,
  };
}
type LaneRig = Awaited<ReturnType<typeof laneRig>>;

const must1 = async <T>(
  call: Promise<{ ok: true; value: T } | { ok: false; error: unknown } | undefined>,
): Promise<T> => {
  const r = await call;
  if (!r || !r.ok) throw new Error(JSON.stringify(r));
  return r.value;
};

/** The trusted reconciliation invoker (WAIT-4A.1), as a test composes it. */
const settleQuiet = async (r: LaneRig) => {
  const view = workshopView(r.store);
  const group = deriveNoticeSettlement(view, r.enrolment.key, false);
  if (group) return r.clock.publishAftermath(r.proof, group);
  const done = noticeSettlementReceipt(view, r.enrolment.key);
  return done ? r.clock.originalAftermath(r.proof, done) : undefined;
};

/** the first wait taken through seal, reconciliation and the ordinary quiet terminal: the predecessor of the next enrolment */
async function settled(forward = false) {
  const r = await laneRig(QUIET, forward);
  await must(r.clock.sealOwn(r.x));
  await must(r.clock.reconcile(r.proof));
  await must1(settleQuiet(r));
  const x2 = (gmWaitX("session-original-1", "2") as { x: string }).x;
  const proof2 = proofOf("session-original-1", "2");
  const view = () => workshopView(r.store);
  return {
    ...r,
    x2,
    proof2,
    view,
    authorize: () => r.signed.authorize(view(), x2, r.duty.key),
    derive: () =>
      deriveNoticeEnrolment(
        view(),
        x2,
        r.duty.key,
        r.policy.historyVerificationId,
        r.signed.fixture.noticeSource,
      ),
  };
}
type Settled = Awaited<ReturnType<typeof settled>>;

const laneOf = (r: LaneRig, id = r.policy.historyVerificationId) =>
  workshopLaneXAdmission(r.h.profile, r.signed.fixture, id);
const slotOf = (store: LaneRig["store"], r: LaneRig) =>
  WorkshopNoticeReservationSchema.parse(
    store.getFact(workshopReservationKey(store.head().campaign_id, r.h.source.pc.id))!.value,
  );
const copyOf = (state: CampaignState, edit: (facts: Map<string, any>) => void): CampaignState => {
  const facts = new Map(state.facts);
  edit(facts);
  return { ...state, facts };
};
const withValue = (state: CampaignState, key: string, edit: (v: any) => void): CampaignState =>
  copyOf(state, (facts) => {
    const fact = facts.get(key)!;
    const value = structuredClone(fact.value);
    edit(value);
    facts.set(key, { ...fact, value });
  });
const reasonOf = (rejection: { details?: unknown } | null) =>
  rejection ? ((rejection.details as any)?.reason ?? "REJECTED") : null;
/** the W2 fence's own verdict for a LIVE commit of `group` over `state`, with no ephemeral proof registered */
const fence = (r: LaneRig, group: CommitGroup, state: CampaignState, live = true) =>
  reasonOf(
    gmWaitFenceViolation(
      group,
      deriveGmWaitFence(state),
      installIf6b({ historyVerificationId: r.policy.historyVerificationId }, laneOf(r)),
      live,
      state,
    ),
  );
const scheduleOf = (s: Settled) => ({
  object: s.store.getFact(temporalObjectKey(s.object.object_id)),
  index: s.store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY),
  operation: s.store.getFact(s.h.charterInput.production_operation),
});
const CONFLICT = { ok: false, error: { code: "GM_WAIT_X_CONFLICT" } };

describe("WAIT-4A.2a the next enrolment: baseline refusal, and the exact admitted group", () => {
  it.each([[false], [true]] as const)(
    "(forward=%s) BASELINE: before settlement nothing derives; after it, the group names BOTH the old seal and the old reconciliation, and no commit without the new X's proof lands",
    async (forward) => {
      const r = await laneRig(QUIET, forward);
      try {
        const x2 = (gmWaitX("session-original-1", "2") as { x: string }).x;
        const proof2 = proofOf("session-original-1", "2");
        const derive = () =>
          deriveNoticeEnrolment(
            workshopView(r.store),
            x2,
            r.duty.key,
            r.policy.historyVerificationId,
            r.signed.fixture.noticeSource,
          );
        // the second request is GENUINELY authorized (a signed original), so a refusal can only be the reservation / unfinished predecessor
        r.signed.authorize(workshopView(r.store), x2, r.duty.key);
        expect(derive()).toBeUndefined(); // ACTIVE
        await must(r.clock.sealOwn(r.x));
        expect(derive()).toBeUndefined(); // SEALED_UNRECONCILED
        await must(r.clock.reconcile(r.proof));
        expect(derive()).toBeUndefined(); // SEALED_RECONCILED, owner terminal still pending
        await must1(settleQuiet(r));
        r.signed.authorize(workshopView(r.store), x2, r.duty.key);
        const group = derive()!;
        expect(group).toBeDefined();
        // BOTH claiming dependencies are pinned reads of the predecessor: the clock's last writer and the by-PC index's last writer
        const sealGroup = transactionGroupId(gmWaitTransactionId(r.x));
        const reconcileGroup = gmWaitReconcileGroupId(r.x);
        expect(r.store.getFact(TEMPORAL_STATE_KEY)!.provenance.group_id).toBe(sealGroup);
        expect(r.store.getFact(temporalGmWaitByPcKey(r.h.source.pc.id))!.provenance.group_id).toBe(
          reconcileGroup,
        );
        expect(group.depends_on).toContain(sealGroup);
        expect(group.depends_on).toContain(reconcileGroup);
        const head = r.store.head();
        // a raw, byte-identical group is held: the verifier admits the shape, the proof of the NEW X is what is missing
        expect(await r.store.commit(group)).toMatchObject({
          ok: false,
          error: { details: { reason: "GM_WAIT_PROOF_MISSING" } },
        });
        // the predecessor's own proof, or any other wait's, is not the proof of x2
        expect(await r.clock.publishNextEnrolment(r.proof, group)).toMatchObject(CONFLICT);
        expect(
          await r.clock.publishNextEnrolment(proofOf("session-original-2", "7"), group),
        ).toMatchObject(CONFLICT);
        expect(r.store.head()).toEqual(head);
        expect(slotOf(r.store, r).state.status).toBe("SETTLED_NOT_OCCURRED");
        void proof2;
      } finally {
        await r.h.campaign.close().catch(() => undefined);
      }
    },
  );

  it.each([
    ["draft", false, JOURNALS.w4a1Draft, WORKSHOP_GENERATION_4A1_DRAFT],
    ["forward", true, JOURNALS.w4a1Forward, WORKSHOP_GENERATION_4A1_FORWARD],
  ] as const)(
    "a PRISTINE #152 journal (%s class, main 5d52b82) replays strictly under this build, and the next enrolment is refused for it with the old stage-claim reason",
    async (_label, forward, name, frozen) => {
      const { meta, h2, signed, opened } = await openGenuineLaneX(
        name,
        undefined,
        forward ? true : undefined,
      );
      try {
        expect(meta.build.commit).toBe("5d52b82a39172f715af02c3152d54f1f47c58068");
        expect(meta.catalogueSha256).toBe(WORKSHOP_4A1_CATALOGUE_SHA256);
        expect(meta.historyVerificationId.includes(WORKSHOP_4A1_QUIET_AFTERMATH_SEGMENT)).toBe(
          true,
        );
        expect(gmWaitHistoryCarriesQuietAftermath(meta.historyVerificationId)).toBe(true);
        expect(gmWaitHistoryCarriesNextEnrolment(meta.historyVerificationId)).toBe(false);
        expect(opened.ok, JSON.stringify(opened.ok ? null : opened.error)).toBe(true);
        if (!opened.ok) return;
        const store = opened.value.store;
        expect(headKey(store.head())).toEqual(headKey(meta.head));
        const custody = new GmWaitCustody(store, {
          catalogueSha256: meta.catalogueSha256,
          historyVerificationId: meta.historyVerificationId,
          kernelRule,
        });
        expect(custody.status(meta.pc).state).toBe("SEALED_RECONCILED");
        const dutyKey = store
          .listFacts()
          .find((f) => WorkshopDutySchema.safeParse(f.value).success)!.key;
        const x2 = (gmWaitX("session-original-1", "2") as { x: string }).x;
        signed.authorize(workshopView(store), x2, dutyKey);
        // the owner derives it (the old terminal exists), but THIS lineage's generation does not carry the next-enrolment segment
        const group = deriveNoticeEnrolment(
          workshopView(store),
          x2,
          dutyKey,
          { historyId: meta.historyVerificationId, catalogueSha256: meta.catalogueSha256 },
          signed.fixture.noticeSource,
        )!;
        expect(group).toBeDefined();
        const sealGroup = transactionGroupId(gmWaitTransactionId(meta.x));
        expect(group.depends_on).toContain(sealGroup);
        expect(group.depends_on).toContain(gmWaitReconcileGroupId(meta.x));
        const head = store.head();
        const refused = {
          ok: false,
          error: { details: { reason: "GM_WAIT_STAGE_CLAIM_UNSOURCED" } },
        };
        expect(await store.commit(group)).toMatchObject(refused);
        // even through the trusted invoker with the verified original proof of the new X: the selected generation has no next-enrolment verifier, so it fails closed
        expect(
          await custody.publishNextEnrolment(proofOf("session-original-1", "2"), group),
        ).toMatchObject({
          ok: false,
          error: { details: { reason: "GM_WAIT_NEXT_ENROLMENT_ONLY" } },
        });
        expect(store.head()).toEqual(head);
        // the frozen entry recomputes to exactly what #152 recorded
        expect(
          frozen.identity({
            base: "",
            profileSha256: "",
            laneX: { economyDraft: !forward },
          }),
        ).toContain(WORKSHOP_4A1_QUIET_AFTERMATH_SEGMENT + GM_WAIT_IF6B_QUIET_SEAL_SEGMENT);
        await opened.value.close();
      } finally {
        await h2.campaign.close().catch(() => undefined);
      }
    },
  );

  it("freezes both #152 pairs: each recomputes to the identity #152 recorded, with the 77158b1d digest, in its own class, and no earlier pair carries the new segment", () => {
    const inputs = {
      base: "b",
      profileSha256: "p".repeat(64),
      noticeVerificationId: "fixture:C54:test",
      laneX: { economyDraft: true, choiceSha256: "c".repeat(64) },
    };
    expect(WORKSHOP_4A1_CATALOGUE_SHA256).toBe(
      "77158b1d13be14b7df00a58297e8413021c463e20d3a8542f38e8f9a8bf633f8",
    );
    expect(WORKSHOP_4A1_QUIET_AFTERMATH_SEGMENT).toBe(GM_WAIT_IF6B_QUIET_AFTERMATH_SEGMENT);
    expect(WORKSHOP_GENERATION_4A1_DRAFT.catalogueSha256).toBe(WORKSHOP_4A1_CATALOGUE_SHA256);
    expect(WORKSHOP_GENERATION_4A1_FORWARD.catalogueSha256).toBe(WORKSHOP_4A1_CATALOGUE_SHA256);
    expect(WORKSHOP_GENERATION_4A1_FORWARD.economyClass).toBe("ECONOMY_REALIZED_ACCESS_FORWARD");
    expect(WORKSHOP_GENERATION_4A1_DRAFT.economyClass).toBeUndefined();
    const current = workshopCurrentGeneration(IF6B_POLICY);
    // #152's recipe, spelled literally: the live recipe minus the new segment
    const live = current.identity(inputs);
    expect(live).toContain(
      GM_WAIT_IF6B_NEXT_ENROLMENT_SEGMENT + GM_WAIT_IF6B_QUIET_AFTERMATH_SEGMENT,
    );
    // the frozen entry carries G0's LITERAL base, not the live one: spelled from the same inputs it is the live identity without the new segment
    const sameBase = { ...inputs, base: WORKSHOP_G0_FIXTURE_BASE };
    expect(WORKSHOP_GENERATION_4A1_DRAFT.identity(sameBase)).toBe(
      current
        .identity(sameBase)
        .replace(GM_WAIT_IF6B_FORWARD_ATTACHMENT_SEGMENT + GM_WAIT_IF6B_NEXT_ENROLMENT_SEGMENT, ""),
    );
    expect(WORKSHOP_GENERATION_4A1_DRAFT.identity(inputs)).not.toBe(live);
    expect(gmWaitHistoryCarriesNextEnrolment(live)).toBe(true);
    expect(gmWaitHistoryCarriesQuietAftermath(live)).toBe(true);
    for (const g of [
      WORKSHOP_GENERATION_4A1_DRAFT,
      WORKSHOP_GENERATION_4A1_FORWARD,
      WORKSHOP_GENERATION_G1_DRAFT,
      WORKSHOP_GENERATION_G1_FORWARD,
    ])
      expect(gmWaitHistoryCarriesNextEnrolment(g.identity(inputs)), g.id).toBe(false);
    // each class lists its own #152 entry and never the other class's, and the current pair is distinct from both
    const draft = workshopCandidates(inputs, current);
    expect(draft.map((c) => c.id)).toEqual([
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
    expect(draft[0]!.binding.catalogueSha256).toBe(GM_WAIT_CATALOGUE_CURRENT_SHA256);
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).not.toBe(WORKSHOP_4A1_CATALOGUE_SHA256);
    // the frozen #153 pair keeps the catalogue #153 published under (CURRENT moved to the forward-attachment catalogue), and #152 follows it
    expect(draft[1]!.binding.catalogueSha256).toBe(WORKSHOP_4A2A_CATALOGUE_SHA256);
    expect(draft[2]!.binding.catalogueSha256).toBe(WORKSHOP_4A1_CATALOGUE_SHA256);
    const fwdInputs = { ...inputs, laneX: { economyDraft: false, choiceSha256: "c".repeat(64) } };
    const forward = workshopCandidates(
      fwdInputs,
      workshopEconomyForwardGeneration(IF6B_POLICY, WORKSHOP_B3E_FORWARD_SEGMENT),
    );
    expect(forward.map((c) => c.id)).toEqual([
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
    expect(gmWaitHistoryCarriesNextEnrolment(forward[0]!.binding.historyId)).toBe(true);
    expect(gmWaitHistoryCarriesNextEnrolment(forward[1]!.binding.historyId)).toBe(true); // the frozen #153 pair
    expect(gmWaitHistoryCarriesNextEnrolment(forward[2]!.binding.historyId)).toBe(false); // #152 does not
  });
});

describe("WAIT-4A.2a the next enrolment: commits exactly once, retries and reopens answer from the original receipt", () => {
  it.each([[false], [true]] as const)(
    "(forward=%s) T-P1/T-P3: a signed x2 commits once under the proof of x2; retry and cold reopen reproduce the exact receipt and state; the original schedule and old owner records do not move",
    async (forward) => {
      const s = await settled(forward);
      try {
        const { store, x, x2, proof2, clock, derive, authorize } = s;
        authorize();
        const group = derive()!;
        expect(group).toBeDefined();
        const before = scheduleOf(s);
        const oldOwner = {
          marker: store.getFact(temporalGmWaitMarkerKey(x)),
          authority: store.getFact(temporalTransactionAuthorityKey(gmWaitTransactionId(x))),
          seal: store.getFact(temporalTransactionKey(gmWaitTransactionId(x))),
          enrolment: store.getFact(s.enrolment.key),
          index: store.getFact(temporalGmWaitByPcKey(s.h.source.pc.id)),
          clock: store.getFact(TEMPORAL_STATE_KEY),
          occurrence: store.getFact(
            workshopOccurrenceKey("b3-qualification-workshop-world", "x", "y"),
          ),
        };
        const versionsBefore = new Map(store.listFacts().map((f) => [f.key, f.version] as const));
        const first = await must1(clock.publishNextEnrolment(proof2, group));
        expect(first.replayed).toBe(false);
        expect(first.x).toBe(x2);
        // exactly two facts moved: x2's enrolment (new) and the PC's reservation (settled -> pending x2)
        const pcSlot = workshopReservationKey(store.head().campaign_id, s.h.source.pc.id);
        const moved = store
          .listFacts()
          .filter((f) => versionsBefore.get(f.key) !== f.version)
          .map((f) => f.key)
          .sort();
        const enrolment2 = store
          .listFacts()
          .find(
            (f) =>
              f.provenance.group_id === first.receipt.group_id &&
              WorkshopNoticeEnrolmentSchema.safeParse(f.value).success,
          )!;
        expect(moved).toEqual([enrolment2.key, pcSlot].sort());
        expect((WorkshopNoticeEnrolmentSchema.parse(enrolment2.value).state as any).status).toBe(
          "PENDING",
        );
        expect(WorkshopNoticeEnrolmentSchema.parse(enrolment2.value).binding.x).toBe(x2);
        expect(slotOf(store, s).state.status).toBe("PENDING");
        expect(slotOf(store, s).x).toBe(x2);
        // T-P3: the original calendar entry, object, boundary index, Production operation, and every old-owner record are byte-unchanged
        expect(scheduleOf(s)).toEqual(before);
        expect(store.getFact(temporalGmWaitMarkerKey(x))).toEqual(oldOwner.marker);
        expect(store.getFact(temporalTransactionAuthorityKey(gmWaitTransactionId(x)))).toEqual(
          oldOwner.authority,
        );
        expect(store.getFact(temporalTransactionKey(gmWaitTransactionId(x)))).toEqual(
          oldOwner.seal,
        );
        expect(store.getFact(s.enrolment.key)).toEqual(oldOwner.enrolment);
        expect(store.getFact(temporalGmWaitByPcKey(s.h.source.pc.id))).toEqual(oldOwner.index);
        expect(store.getFact(TEMPORAL_STATE_KEY)).toEqual(oldOwner.clock);
        // retry (same group, same proof): the ORIGINAL receipt, nothing written; and by the receipt lookup
        const head = store.head();
        const again = await must1(clock.publishNextEnrolment(proof2, group));
        expect(again.replayed).toBe(true);
        expect(again.receipt).toEqual(first.receipt);
        const lookedUp = await must1(
          Promise.resolve(clock.originalNextEnrolment(proof2, group.intent_id)),
        );
        expect(lookedUp.receipt).toEqual(first.receipt);
        // a second, raw commit of the identical committed group is idempotent in the store and still writes nothing
        expect(store.head()).toEqual(head);
        // cold reopen: strict replay of the recorded group (no ephemeral proof) reproduces the exact head and the same receipts
        await s.h.campaign.close();
        const reopened = await must(s.h.reopen());
        expect(reopened.store.head()).toEqual(head);
        const clock2 = new GmWaitCustody(reopened.store, s.policy);
        const replayed = await must1(clock2.publishNextEnrolment(proof2, group));
        expect(replayed.replayed).toBe(true);
        expect(replayed.receipt).toEqual(first.receipt);
        expect(reopened.store.head()).toEqual(head);
        const looked2 = await must1(
          Promise.resolve(clock2.originalNextEnrolment(proof2, group.intent_id)),
        );
        expect(looked2.receipt).toEqual(first.receipt);
        await reopened.close?.();
      } finally {
        await s.h.campaign.close().catch(() => undefined);
      }
    },
  );

  it("T-P2: a lawful marker for x2 follows the enrolment (two actual markers), and a receipt of one X is never answered to the proof of another, before or after reopen", async () => {
    const s = await settled();
    try {
      const { store, x, x2, proof, proof2, clock, derive, authorize } = s;
      const root2 = authorize();
      const group = derive()!;
      const first = await must1(clock.publishNextEnrolment(proof2, group));
      const enrolment2 = store
        .listFacts()
        .find(
          (f) =>
            f.provenance.group_id === first.receipt.group_id &&
            WorkshopNoticeEnrolmentSchema.safeParse(f.value).success,
        )!;
      // R-6 order: the enrolment came first, and only now is x2's marker published, under x2's own proof
      expect(store.getFact(temporalGmWaitMarkerKey(x2))).toBeUndefined();
      const marker2 = await clock.publishMarker({
        proof: proof2,
        initialRequestSha256: root2,
        request: {
          cause: "fixture:addressed-notice",
          triggerRef: "fixture:request-2",
          target: { unit: WORKSHOP_SECOND, value: 250 },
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
      });
      expect(marker2.ok, JSON.stringify(marker2)).toBe(true);
      expect(
        GmWaitMarkerSchema.safeParse(store.getFact(temporalGmWaitMarkerKey(x))?.value).success,
      ).toBe(true);
      expect(
        GmWaitMarkerSchema.safeParse(store.getFact(temporalGmWaitMarkerKey(x2))?.value).success,
      ).toBe(true);
      expect(
        GmWaitByPcIndexSchema.parse(store.getFact(temporalGmWaitByPcKey(s.h.source.pc.id))!.value),
      ).toMatchObject({ x: x2, state: "MARKED" });
      const prove = (custody: GmWaitCustody) => {
        // x1's proof cannot fetch x2's enrolment, nor can x2's proof fetch x1's quiet terminal, marker or reconciliation
        expect(custody.originalNextEnrolment(proof, group.intent_id)).toMatchObject(CONFLICT);
        const terminal = store
          .getFact(s.enrolment.key)!
          .provenance.group_id.replace("workshop-group:", "workshop-intent:");
        expect(custody.originalAftermath(proof2, terminal)).toMatchObject(CONFLICT);
        expect(custody.originalNextEnrolment(proof2, terminal)).toMatchObject(CONFLICT);
        for (const intent of [gmWaitMarkerIntentId(x), gmWaitReconcileIntentId(x)])
          expect(custody.originalNextEnrolment(proof2, intent), intent).toMatchObject(CONFLICT);
        expect(custody.originalNextEnrolment(proof2, group.intent_id)).toMatchObject({ ok: true });
      };
      prove(clock);
      const head = store.head();
      await s.h.campaign.close();
      const reopened = await must(s.h.reopen());
      expect(reopened.store.head()).toEqual(head);
      const clock2 = new GmWaitCustody(reopened.store, s.policy);
      expect(clock2.status(s.h.source.pc.id).state).toBe("MARKED");
      void prove;
      expect(clock2.originalNextEnrolment(proof, group.intent_id)).toMatchObject(CONFLICT);
      expect(clock2.originalNextEnrolment(proof2, group.intent_id)).toMatchObject({ ok: true });
      expect(
        clock2.originalNextEnrolment(proofOf("session-original-1", "3"), group.intent_id),
      ).toMatchObject(CONFLICT);
      expect(reopened.store.head()).toEqual(head);
    } finally {
      await s.h.campaign.close().catch(() => undefined);
    }
  });
});

describe("WAIT-4A.2a the next enrolment: the owner admits exactly the derived group over exactly the settled predecessor", () => {
  it("T-N3/T-N5/T-N7: unsigned, foreign, forged, stale and raw novel groups are all refused, and a committed group altered afterwards is never answered", async () => {
    const s = await settled();
    try {
      const { store, x2, proof2, clock, derive, authorize } = s;
      // unsigned x2: no signed original, nothing derives
      expect(derive()).toBeUndefined();
      authorize();
      const group = derive()!;
      const state = store.canonicalState!();
      const head = store.head();
      const lane = laneOf(s);
      expect(lane.verifyNextEnrolment!(group, state)).toMatchObject({ x: x2, previousX: s.x });
      expect(fence(s, group, state)).toBe("GM_WAIT_PROOF_MISSING"); // the verifier admits it; the proof is what is missing
      const edited = (edit: (g: any) => void): CommitGroup => {
        const g = structuredClone(group) as any;
        edit(g);
        return g;
      };
      const forged: Array<[string, CommitGroup]> = [
        [
          "altered root request",
          edited((g) => (g.writes[0].value.binding.root_request_sha256 = "e".repeat(64))),
        ],
        [
          "altered proposal",
          edited((g) => (g.writes[0].value.binding.proposal_sha256 = "e".repeat(64))),
        ],
        [
          "altered T0 witness",
          edited((g) => (g.writes[0].value.binding.t0_witness_sha256 = "e".repeat(64))),
        ],
        ["altered admitted instant", edited((g) => (g.writes[0].value.admitted.at.value += 1))],
        [
          "wrong policy",
          edited((g) => (g.writes[0].value.binding.policy.history_verification_id += "x")),
        ],
        ["foreign PC", edited((g) => (g.writes[0].value.binding.pc_id = "pc-someone-else"))],
        ["foreign campaign", edited((g) => (g.campaign_id = "fixture:another-campaign"))],
        [
          "foreign binding campaign",
          edited((g) => (g.writes[0].value.binding.campaign_id = "fixture:another-campaign")),
        ],
        ["foreign X", edited((g) => (g.writes[0].value.binding.x = "0".repeat(64)))],
        ["old X", edited((g) => (g.writes[0].value.binding.x = s.x))],
        [
          "settled instead of pending",
          edited(
            (g) =>
              (g.writes[0].value.state = {
                status: "ABORTED_BEFORE_MARKER",
                absence: { marker_key: "m", version: 0 },
              }),
          ),
        ],
        ["stale read version", edited((g) => (g.reads[0].version += 1))],
        [
          "dropped dependency",
          edited(
            (g) =>
              (g.depends_on = g.depends_on.filter(
                (d: string) => !d.startsWith("gm-wait-reconcile-group:"),
              )),
          ),
        ],
        ["dropped write", edited((g) => g.writes.pop())],
        ["extra write", edited((g) => g.writes.push({ ...g.writes[1], key: "world-state/other" }))],
        ["second enrolment write", edited((g) => (g.writes[1] = structuredClone(g.writes[0])))],
        ["wrong rule", edited((g) => (g.rule = { ...g.rule, id: "other" }))],
        ["wrong owner", edited((g) => (g.owner = "economy_state"))],
      ];
      for (const [label, tampered] of forged)
        expect(fence(s, tampered, state), label).toBe("GM_WAIT_STAGE_CLAIM_UNSOURCED");
      // through the trusted invoker with x2's own proof, too: nothing but the exact group lands
      for (const [label, tampered] of forged) {
        const out = await clock.publishNextEnrolment(proof2, tampered);
        expect(out.ok, label).toBe(false);
      }
      expect(store.head()).toEqual(head);
      // a raw novel group: well-formed but not what the owner derives (an unrelated owner fact claiming the old reconciliation)
      const novel = edited((g) => {
        g.group_id = "workshop-group:" + "9".repeat(64);
        g.intent_id = "workshop-intent:" + "9".repeat(64);
        g.writes = [g.writes[0]];
      });
      expect(await store.commit(novel)).toMatchObject({ ok: false });
      expect(store.head()).toEqual(head);

      // the exact group lands once; the committed group altered afterwards is a conflict, even after reopen
      const first = await must1(clock.publishNextEnrolment(proof2, group));
      const landed = store.head();
      const alteredAfter = edited((g) => (g.writes[0].value.binding.pc_id = "pc-someone-else"));
      const sameIdentity = {
        ...alteredAfter,
        group_id: group.group_id,
        intent_id: group.intent_id,
      };
      expect(await clock.publishNextEnrolment(proof2, sameIdentity)).toMatchObject(CONFLICT);
      expect(store.head()).toEqual(landed);
      await s.h.campaign.close();
      const reopened = await must(s.h.reopen());
      const clock2 = new GmWaitCustody(reopened.store, s.policy);
      expect(await clock2.publishNextEnrolment(proof2, sameIdentity)).toMatchObject(CONFLICT);
      expect((await must1(clock2.publishNextEnrolment(proof2, group))).receipt).toEqual(
        first.receipt,
      );
      expect(reopened.store.head()).toEqual(landed);
    } finally {
      await s.h.campaign.close().catch(() => undefined);
    }
  });

  it("T-N4/T-N6: only the same PC's previous ORDINARY quiet wait qualifies: active, unreconciled, held, interrupted, credited, remainder, NO_OPEN and aborted predecessors are all refused", async () => {
    const s = await settled();
    try {
      const { store } = s;
      s.authorize();
      const group = s.derive()!;
      const state = store.canonicalState!();
      const indexKey = temporalGmWaitByPcKey(s.h.source.pc.id);
      const sealKey = temporalTransactionKey(gmWaitTransactionId(s.x));
      const slotKey = workshopReservationKey(store.head().campaign_id, s.h.source.pc.id);
      expect(fence(s, group, state)).toBe("GM_WAIT_PROOF_MISSING");
      const cases: Array<[string, CampaignState]> = [
        [
          "ACTIVE (index OPEN, seal absent)",
          copyOf(
            withValue(state, indexKey, (v) => (v.state = "OPEN")),
            (f) => f.delete(sealKey),
          ),
        ],
        ["SEALED_UNRECONCILED (index OPEN)", withValue(state, indexKey, (v) => (v.state = "OPEN"))],
        ["MARKED", withValue(state, indexKey, (v) => (v.state = "MARKED"))],
        ["NO_OPEN excluded", withValue(state, indexKey, (v) => (v.state = "NO_OPEN"))],
        ["credited stage", withValue(state, sealKey, (v) => v.stages.push({ record: {} }))],
        [
          "interrupted seal",
          withValue(state, sealKey, (v) => (v.outcome.stop_reason = "INTERRUPTED")),
        ],
        [
          "unspent remainder",
          withValue(
            state,
            sealKey,
            (v) => (v.outcome.remainder = { unit: "workshop-second", value: 1 }),
          ),
        ],
        ["seal of another X", withValue(state, sealKey, (v) => (v.x = "1".repeat(64)))],
        ["index names another X", withValue(state, indexKey, (v) => (v.x = "1".repeat(64)))],
        [
          "reservation pending",
          withValue(state, slotKey, (v) => (v.state = { status: "PENDING" })),
        ],
        [
          "reservation aborted",
          withValue(
            state,
            slotKey,
            (v) =>
              (v.state = {
                status: "ABORTED_BEFORE_MARKER",
                absence: { marker_key: "m", version: 0 },
              }),
          ),
        ],
        [
          "reservation terminal is not the seal",
          withValue(state, slotKey, (v) => (v.state.terminal.key = "temporal/other")),
        ],
        ["reservation of another X", withValue(state, slotKey, (v) => (v.x = "1".repeat(64)))],
        [
          "reservation of another PC",
          withValue(state, slotKey, (v) => (v.pc_id = "pc-someone-else")),
        ],
        [
          "settled enrolment of another PC",
          withValue(state, s.enrolment.key, (v) => (v.binding.pc_id = "pc-someone-else")),
        ],
        [
          "settled enrolment digest moved",
          withValue(state, s.enrolment.key, (v) => (v.binding.notice_id = "0".repeat(64))),
        ],
        [
          "predecessor marker of another policy",
          withValue(
            state,
            temporalGmWaitMarkerKey(s.x),
            (v) => (v.policy.history_verification_id = "G1"),
          ),
        ],
        [
          "predecessor marker missing",
          copyOf(state, (f) => f.delete(temporalGmWaitMarkerKey(s.x))),
        ],
        ["predecessor enrolment missing", copyOf(state, (f) => f.delete(s.enrolment.key))],
        ["corrupt custody fact (HELD)", withValue(state, indexKey, (v) => (v.state = "BOGUS"))],
      ];
      for (const [label, edited] of cases) {
        expect(laneOf(s).verifyNextEnrolment!(group, edited), label).toBeUndefined();
        expect(fence(s, group, edited), label).not.toBe("GM_WAIT_PROOF_MISSING");
      }
      // the HELD campaign publishes nothing at all
      expect(fence(s, group, cases[cases.length - 1]![1])).toBe("GM_WAIT_STAGE_CLAIM_UNSOURCED");
      // a predecessor that is NOT a quiet wait cannot be reached as a next enrolment from a generation without the segment
      const g1 = laneOf(
        s,
        s.policy.historyVerificationId.replace(GM_WAIT_IF6B_NEXT_ENROLMENT_SEGMENT, ""),
      );
      expect(g1.verifyNextEnrolment!(group, state)).toBeUndefined();
    } finally {
      await s.h.campaign.close().catch(() => undefined);
    }
  });

  it("T-N1/T-N8/D-3: the index dependency is independently sufficient; any extra, foreign or mismatched X-named dependency or X cause is refused", async () => {
    const s = await settled();
    try {
      const { store } = s;
      s.authorize();
      const group = s.derive()!;
      const state = store.canonicalState!();
      const sealGroup = transactionGroupId(gmWaitTransactionId(s.x));
      const reconcile = gmWaitReconcileGroupId(s.x);
      expect(group.depends_on).toEqual(expect.arrayContaining([sealGroup, reconcile]));
      // a lawful intervening clock writer replaces the seal provenance: ONLY the reconciliation-index dependency remains, and it alone is supported
      const laterClock = copyOf(state, (f) => {
        const fact = f.get(TEMPORAL_STATE_KEY)!;
        f.set(TEMPORAL_STATE_KEY, {
          ...fact,
          provenance: { ...fact.provenance, group_id: "transaction-group:ordinary-advance-7" },
        });
      });
      const sealOnly = withValue(state, temporalGmWaitByPcKey(s.h.source.pc.id), () => undefined);
      void sealOnly;
      const view = {
        campaign_id: laterClock.campaign_id,
        revision: laterClock.revision,
        get: (k: string) => laterClock.facts.get(k),
      };
      const indexOnly = deriveNoticeEnrolment(
        view,
        s.x2,
        s.duty.key,
        s.policy.historyVerificationId,
        s.signed.fixture.noticeSource,
      )!;
      expect(indexOnly).toBeDefined();
      expect(indexOnly.depends_on).not.toContain(sealGroup);
      expect(indexOnly.depends_on).toContain(reconcile);
      expect(laneOf(s).verifyNextEnrolment!(indexOnly, laterClock)).toMatchObject({ x: s.x2 });
      expect(fence(s, indexOnly, laterClock)).toBe("GM_WAIT_PROOF_MISSING");
      // the seal group alone is never supported: the index is always pinned and always the reconciliation
      expect(fence(s, { ...group, depends_on: [sealGroup] } as CommitGroup, state)).toBe(
        "GM_WAIT_STAGE_CLAIM_UNSOURCED",
      );
      // extra claim, foreign claim, X cause: each refuses the exact group
      const foreign = "0".repeat(64);
      const withDep = (dep: string): CommitGroup =>
        ({ ...group, depends_on: [...group.depends_on, dep] }) as CommitGroup;
      for (const dep of [
        `gm-wait-open-group:${s.x}`,
        `gm-wait-marker-group:${s.x}`,
        `gm-wait-no-open-group:${s.x}`,
        `gm-wait-reconcile-group:${foreign}`,
        `transaction-group:gm-wait:${foreign}`,
        `gm-wait-open-group:${s.x2}`,
      ])
        expect(fence(s, withDep(dep), state), dep).toBe("GM_WAIT_STAGE_CLAIM_UNSOURCED");
      for (const cause of [`gm-wait:${s.x}`, `transaction:gm-wait:${s.x}`, `gm-wait:${s.x2}`])
        expect(fence(s, { ...group, cause } as CommitGroup, state), cause).toBe(
          "GM_WAIT_STAGE_CLAIM_UNSOURCED",
        );
      // a wrongly justified clock: the clock last written by a DIFFERENT X's seal is not the predecessor's
      const otherSeal = copyOf(state, (f) => {
        const fact = f.get(TEMPORAL_STATE_KEY)!;
        f.set(TEMPORAL_STATE_KEY, {
          ...fact,
          provenance: {
            ...fact.provenance,
            group_id: transactionGroupId(gmWaitTransactionId(foreign)),
          },
        });
      });
      expect(laneOf(s).verifyNextEnrolment!(group, otherSeal)).toBeUndefined();
      // the owner derives byte-identical groups from whatever state it is given, so an UNJUSTIFIED X-named dependency can only come from a pinned read whose
      // provenance names an X group. Each such state yields a group the owner itself derives, and the verifier still refuses it (this is the D-3 guard itself)
      const reprovenanced = (key: string, groupId: string) =>
        copyOf(state, (f) => {
          const fact = f.get(key)!;
          f.set(key, { ...fact, provenance: { ...fact.provenance, group_id: groupId } });
        });
      for (const [label, edited] of [
        [
          "duty written by a foreign open group",
          reprovenanced(s.duty.key, `gm-wait-open-group:${foreign}`),
        ],
        [
          "duty written by the old open group",
          reprovenanced(s.duty.key, `gm-wait-open-group:${s.x}`),
        ],
        [
          "index written by a foreign reconciliation",
          reprovenanced(
            temporalGmWaitByPcKey(s.h.source.pc.id),
            `gm-wait-reconcile-group:${foreign}`,
          ),
        ],
        [
          "index written by the old marker group",
          reprovenanced(temporalGmWaitByPcKey(s.h.source.pc.id), `gm-wait-marker-group:${s.x}`),
        ],
        [
          "clock written by a foreign seal",
          reprovenanced(TEMPORAL_STATE_KEY, transactionGroupId(gmWaitTransactionId(foreign))),
        ],
        ["clock written by the old reconciliation", reprovenanced(TEMPORAL_STATE_KEY, reconcile)],
      ] as const) {
        const view = {
          campaign_id: edited.campaign_id,
          revision: edited.revision,
          get: (k: string) => edited.facts.get(k),
        };
        const own = deriveNoticeEnrolment(
          view,
          s.x2,
          s.duty.key,
          s.policy.historyVerificationId,
          s.signed.fixture.noticeSource,
        );
        expect(own, label).toBeDefined(); // the owner derives it
        expect(laneOf(s).verifyNextEnrolment!(own!, edited), label).toBeUndefined();
        expect(fence(s, own!, edited), label).toBe("GM_WAIT_STAGE_CLAIM_UNSOURCED");
      }
    } finally {
      await s.h.campaign.close().catch(() => undefined);
    }
  });

  it("no future schedule read: admitting the group touches neither the boundary index nor the Production completion nor any object", async () => {
    const s = await settled();
    try {
      s.authorize();
      const group = s.derive()!;
      const state = s.store.canonicalState!();
      const read: string[] = [];
      const spy = new Map(state.facts) as Map<string, any>;
      const get = spy.get.bind(spy);
      spy.get = (key: string) => (read.push(key), get(key));
      const admitted = laneOf(s).verifyNextEnrolment!(group, { ...state, facts: spy });
      expect(admitted).toMatchObject({ x: s.x2 });
      expect(read.length).toBeGreaterThan(0);
      expect(read).not.toContain(TEMPORAL_BOUNDARY_INDEX_KEY);
      expect(read.some((k) => k.startsWith("production/completion/"))).toBe(false);
      expect(
        read.some(
          (k) => k.startsWith("temporal/object/") || k === temporalObjectKey(s.object.object_id),
        ),
      ).toBe(false);
    } finally {
      await s.h.campaign.close().catch(() => undefined);
    }
  });
});

describe("WAIT-4A.2a the next enrolment: every existing prohibition stands", () => {
  it("T-N10: a stage-shaped owner group still cannot claim the old or the new wait, and an ACTIVE new wait still admits only its own seal", async () => {
    const s = await settled();
    try {
      const { store, x, x2, proof2, clock, derive, authorize } = s;
      const root2 = authorize();
      const group = derive()!;
      const state = store.canonicalState!();
      // an ordinary owner group naming the old wait is still a claim with no source witness
      const stageShaped = (cause: string, dep?: string): CommitGroup =>
        ({ ...group, cause, depends_on: dep ? [dep] : [] }) as CommitGroup;
      expect(fence(s, stageShaped(`transaction:gm-wait:${x}`), state)).toBe(
        "GM_WAIT_STAGE_CLAIM_UNSOURCED",
      );
      expect(
        fence(s, stageShaped("workshop-original-owner", gmWaitReconcileGroupId(x)), state),
      ).toBe("GM_WAIT_STAGE_CLAIM_UNSOURCED");
      // a settlement-shaped group of the old wait is still the 4A.1 terminal only: not an enrolment
      expect(
        laneOf(s).verifyNextEnrolment!(stageShaped("workshop-original-owner"), state),
      ).toBeUndefined();
      // x2 lands, is marked and OPENED; while ACTIVE, every foreign novel group (an unrelated owner write) is refused
      await must1(clock.publishNextEnrolment(proof2, group));
      const enrolment2 = store
        .listFacts()
        .find(
          (f) =>
            WorkshopNoticeEnrolmentSchema.safeParse(f.value).success &&
            (f.value as any).binding.x === x2,
        )!;
      const marker = await clock.publishMarker({
        proof: proof2,
        initialRequestSha256: root2,
        request: {
          cause: "fixture:addressed-notice",
          triggerRef: "fixture:request-2",
          target: { unit: WORKSHOP_SECOND, value: 250 },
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
      });
      expect(marker.ok, JSON.stringify(marker)).toBe(true);
      const opened = await clock.open(proof2);
      expect(opened.ok, JSON.stringify(opened)).toBe(true);
      expect(clock.status(s.h.source.pc.id).state).toBe("ACTIVE");
      const active = store.canonicalState!();
      const head = store.head();
      // a next-enrolment shape judged while a wait is ACTIVE is refused (no ACTIVE predecessor), and a novel unrelated owner group is "foreign" to the ACTIVE wait
      expect(laneOf(s).verifyNextEnrolment!(group, active)).toBeUndefined();
      expect(fence(s, group, active)).toBe("GM_WAIT_STAGE_CLAIM_UNSOURCED");
      const foreign = { ...group, depends_on: [], cause: "workshop-original-owner" } as CommitGroup;
      expect(fence(s, foreign, active)).toBe("GM_WAIT_ACTIVE_FOREIGN");
      const novel = {
        ...foreign,
        group_id: "workshop-group:" + "8".repeat(64),
        intent_id: "workshop-intent:" + "8".repeat(64),
      } as CommitGroup;
      expect(await store.commit(novel)).toMatchObject({
        ok: false,
        error: { details: { reason: "GM_WAIT_ACTIVE_FOREIGN" } },
      });
      // the exact committed enrolment is still answered from its receipt (store idempotency), writing nothing
      expect(await store.commit(group)).toMatchObject({ ok: true, value: { replayed: true } });
      expect(store.head()).toEqual(head);
      void x;
    } finally {
      await s.h.campaign.close().catch(() => undefined);
    }
  });
});

describe("WAIT-4A.2a AMEND: the next-enrolment invoker is that one operation's alone", () => {
  /** the opening harness taken to the point at which the FIRST enrolment of a PC is the one thing left to publish */
  async function firstEnrolRig(forward = false) {
    let signed!: ReturnType<typeof signedWorkshopLaneX>;
    const keys = deterministicFixtureKeys(generateFixtureRunnerKeys().keyId);
    const h = await openWorkshop("glassbell", {
      ...(forward ? { laneXAdmission: fixtureMsEconomyForwardAdmission } : {}),
      fixedKeys: keys,
      laneX(k) {
        signed = signedWorkshopLaneX(k, !forward);
        return signed.fixture;
      },
    });
    const proof = proofOf();
    const x = (gmWaitX("session-original-1", "1") as { x: string }).x;
    const policy = {
      catalogueSha256: GM_WAIT_CATALOGUE_CURRENT_SHA256,
      historyVerificationId: h.admission.historyVerificationId!,
      kernelRule,
    };
    const store = h.campaign.store;
    const clock = new GmWaitCustody(store, policy);
    const duty = store.listFacts().find((f) => WorkshopDutySchema.safeParse(f.value).success)!;
    signed.authorize(workshopView(store), x, duty.key);
    const publisher = new WorkshopNoticeAdapter(
      store,
      policy.historyVerificationId,
      signed.fixture.noticeSource,
    );
    const group = deriveNoticeEnrolment(
      workshopView(store),
      x,
      duty.key,
      policy.historyVerificationId,
      signed.fixture.noticeSource,
    )!;
    return { h, signed, proof, x, policy, store, clock, duty, publisher, group };
  }
  const WRONG_INVOKER = {
    ok: false,
    error: { details: { reason: "GM_WAIT_NEXT_ENROLMENT_ONLY" } },
  };

  it.each([[false], [true]] as const)(
    "(forward=%s) a lawful FIRST enrolment with the correct same-X proof is refused by the next-enrolment invoker, lands through its own route, and its receipt is never answered as a next enrolment",
    async (forward) => {
      const r = await firstEnrolRig(forward);
      try {
        expect(r.group).toBeDefined();
        const head = r.store.head();
        // the wrong invoker: the exact group, the exact proof of its own X, a lawful group of the original route. The store fence holds it, and nothing moves.
        expect(await r.clock.publishNextEnrolment(r.proof, r.group)).toMatchObject(WRONG_INVOKER);
        expect(r.store.head()).toEqual(head);
        expect(r.store.getFact(r.group.writes[0]!.key)).toBeUndefined();
        // its own route is untouched: the owner publishes it through the store
        const landed = await must(r.publisher.enrol(r.x, r.duty.key)!);
        expect(landed.replayed).toBe(false);
        const after = r.store.head();
        // the receipt exists, the group is the committed one, the proof is the right one, and neither entry point answers it as a next enrolment
        const both = (custody: GmWaitCustody) => {
          expect(custody.originalNextEnrolment(r.proof, r.group.intent_id)).toMatchObject(CONFLICT);
          return custody.publishNextEnrolment(r.proof, r.group);
        };
        expect(await both(r.clock)).toMatchObject(CONFLICT);
        expect(r.store.head()).toEqual(after);
        await r.h.campaign.close();
        const reopened = await must(r.h.reopen());
        const clock2 = new GmWaitCustody(reopened.store, r.policy);
        expect(reopened.store.head()).toEqual(after);
        expect(await both(clock2)).toMatchObject(CONFLICT);
        expect(reopened.store.head()).toEqual(after);
      } finally {
        await r.h.campaign.close().catch(() => undefined);
      }
    },
  );

  it.each([[false], [true]] as const)(
    "(forward=%s) the exact quiet-aftermath terminal with the correct same-X proof is refused by the next-enrolment invoker, lands through publishAftermath, and its receipt is never answered as a next enrolment",
    async (forward) => {
      const r = await laneRig(QUIET, forward);
      try {
        await must(r.clock.sealOwn(r.x));
        await must(r.clock.reconcile(r.proof));
        const terminal = deriveNoticeSettlement(workshopView(r.store), r.enrolment.key, false)!;
        expect(terminal).toBeDefined();
        const head = r.store.head();
        expect(await r.clock.publishNextEnrolment(r.proof, terminal)).toMatchObject(WRONG_INVOKER);
        expect(r.store.head()).toEqual(head);
        expect(
          WorkshopNoticeEnrolmentSchema.parse(r.store.getFact(r.enrolment.key)!.value).state,
        ).toMatchObject({ status: "PENDING" });
        // its own route is untouched
        const done = await must1(r.clock.publishAftermath(r.proof, terminal));
        expect(done.replayed).toBe(false);
        const after = r.store.head();
        const sweep = async (custody: GmWaitCustody) => {
          expect(custody.originalNextEnrolment(r.proof, terminal.intent_id)).toMatchObject(
            CONFLICT,
          );
          expect(await custody.publishNextEnrolment(r.proof, terminal)).toMatchObject(CONFLICT);
          // every other operation's receipt of this wait is just as foreign to the next-enrolment entry points
          for (const intent of [
            gmWaitMarkerIntentId(r.x),
            gmWaitReconcileIntentId(r.x),
            r.enrolment.provenance.group_id.replace("workshop-group:", "workshop-intent:"),
          ])
            expect(custody.originalNextEnrolment(r.proof, intent), intent).toMatchObject(CONFLICT);
        };
        await sweep(r.clock);
        expect(r.store.head()).toEqual(after);
        await r.h.campaign.close();
        const reopened = await must(r.h.reopen());
        expect(reopened.store.head()).toEqual(after);
        await sweep(new GmWaitCustody(reopened.store, r.policy));
        expect(reopened.store.head()).toEqual(after);
        // and the genuine next enrolment still goes through ITS invoker afterwards, once, and answers its own retry
        const x2 = (gmWaitX("session-original-1", "2") as { x: string }).x;
        r.signed.authorize(workshopView(reopened.store), x2, r.duty.key);
        const next = deriveNoticeEnrolment(
          workshopView(reopened.store),
          x2,
          r.duty.key,
          r.policy.historyVerificationId,
          r.signed.fixture.noticeSource,
        )!;
        const clock3 = new GmWaitCustody(reopened.store, r.policy);
        const first = await must1(
          clock3.publishNextEnrolment(proofOf("session-original-1", "2"), next),
        );
        expect(first.replayed).toBe(false);
        const retried = await must1(
          clock3.publishNextEnrolment(proofOf("session-original-1", "2"), next),
        );
        expect(retried.replayed).toBe(true);
        expect(retried.receipt).toEqual(first.receipt);
      } finally {
        await r.h.campaign.close().catch(() => undefined);
      }
    },
  );

  it("the next enrolment's own receipt is answered by the proof of its own X only, from the original history, after the slot and the index have advanced past it", async () => {
    const s = await settled();
    try {
      s.authorize();
      const group = s.derive()!;
      const first = await must1(s.clock.publishNextEnrolment(s.proof2, group));
      // advance the current slot and index past the committed group: x2's marker rewrites the index (MARKED), and the reservation is x2's, not the predecessor's
      const root2 = s.authorize();
      const enrolment2 = s.store
        .listFacts()
        .find(
          (f) =>
            f.provenance.group_id === first.receipt.group_id &&
            WorkshopNoticeEnrolmentSchema.safeParse(f.value).success,
        )!;
      await must1(
        s.clock.publishMarker({
          proof: s.proof2,
          initialRequestSha256: root2,
          request: {
            cause: "fixture:addressed-notice",
            triggerRef: "fixture:request-2",
            target: { unit: WORKSHOP_SECOND, value: 250 },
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
      const head = s.store.head();
      const check = async (custody: GmWaitCustody) => {
        expect((await must1(custody.publishNextEnrolment(s.proof2, group))).receipt).toEqual(
          first.receipt,
        );
        expect(custody.originalNextEnrolment(s.proof2, group.intent_id)).toMatchObject({
          ok: true,
        });
        // the predecessor's proof and a third wait's proof are still refused
        expect(custody.originalNextEnrolment(s.proof, group.intent_id)).toMatchObject(CONFLICT);
        expect(
          custody.originalNextEnrolment(proofOf("session-original-1", "3"), group.intent_id),
        ).toMatchObject(CONFLICT);
      };
      await check(s.clock);
      await s.h.campaign.close();
      const reopened = await must(s.h.reopen());
      expect(reopened.store.head()).toEqual(head);
      await check(new GmWaitCustody(reopened.store, s.policy));
      expect(reopened.store.head()).toEqual(head);
    } finally {
      await s.h.campaign.close().catch(() => undefined);
    }
  });
});

describe("WAIT-4A.2a the next enrolment: historical replay needs the retained original signed evidence, never an ephemeral proof", () => {
  it("a journal holding the committed next enrolment opens under its retained signed preparation of x2, and does not open without it", async () => {
    const s = await settled();
    try {
      s.authorize();
      const group = s.derive()!;
      await must1(s.clock.publishNextEnrolment(s.proof2, group));
      const head = s.store.head();
      const retained = s.signed.exportAuthorizations();
      expect(retained.proofs.map((p) => p.x).sort()).toEqual([s.x, s.x2].sort());
      await s.h.campaign.close();
      const reopen = async (proofs: typeof retained.proofs) => {
        let signed!: ReturnType<typeof signedWorkshopLaneX>;
        const h2 = await openWorkshop("glassbell", {
          fixedKeys: s.keys,
          laneX(k) {
            signed = signedWorkshopLaneX(k, true);
            return signed.fixture;
          },
        });
        signed.importAuthorizations({ ...retained, proofs });
        const dir = withoutCheckpoints(copyPackage(s.h.dir as string));
        const opened = await CanonicalCampaign.open(dir, { testkitFixtureAdmission: h2.admission });
        return { h2, opened };
      };
      // with every retained original (the first wait's and the next one's) the strict replay reproduces the exact head, with no ephemeral proof anywhere
      const full = await reopen(retained.proofs);
      expect(full.opened.ok, JSON.stringify(full.opened.ok ? null : full.opened.error)).toBe(true);
      if (full.opened.ok) {
        expect(headKey(full.opened.value.store.head())).toEqual(headKey(head));
        await full.opened.value.close();
      }
      await full.h2.campaign.close();
      // without the signed original preparation of x2 the recorded group is not re-derivable: the journal is refused, never silently trusted
      const stripped = await reopen(retained.proofs.filter((p) => p.x !== s.x2));
      expect(stripped.opened.ok).toBe(false);
      await stripped.h2.campaign.close();
    } finally {
      await s.h.campaign.close().catch(() => undefined);
    }
  });
});
