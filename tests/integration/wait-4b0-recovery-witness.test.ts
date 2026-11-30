/* eslint-disable @typescript-eslint/no-explicit-any -- the rig pokes at raw groups, fact maps and stored values */
// WAIT-4B.0 (#128) — R-8.5 original-owner refusal and recovery CHARACTERIZATION of the CURRENT route. TEST-ONLY: it adds no runtime code, schema, owner power,
// spec-lock edit, catalogue entry or fixture, and every assertion below passes on the unmodified base 2d564b33a559f0e766ebfafdde902ed1aa3adf96.
//
// Every scenario is a SCRIPTED TESTKIT mechanism exercise (T1, MECHANISM ONLY): the genuine B3 Lane X IF-6b identity with its signed DISPOSABLE owner fixture,
// never a live GM wait, an AI GM, a named client, retained storage, or a production source. The declarations are READ from the actual boundary index and the
// stages are derived and committed by the actual owner routes (advanceWorkshopWaitStage / deriveNoticeOccurrence); no test declares what is due.
//
// SCOPE. Everything here is CURRENT-ROUTE characterization (R-8.5 / T96 / T99 / T103 / T105 / T106 as the code behaves today). It is NOT acceptance of the prospective full
// recovery protocol and it claims no positive WITHDRAWN, no trusted-ingress recovery, and no pass of every R-8 falsifier.
//
// UNAVAILABLE or UNRUN here, listed rather than implied (T numbers are the RED R-8 falsifiers):
//   T98/T100  positive WITHDRAWN and the World-State reservation terminal after it ...... UNAVAILABLE: no writer, no index state, no owner terminal (asserted, not skipped)
//   T97       two-PROCESS recovery race ............................................... UNRUN (only in-process concurrent invokers are exercised, in T96)
//   T99       WITHDRAWN refusals not exercised: stale expected version; a GM role or permission claim; an invoker other than R-8.1's (none exists); time alone; a WITHDRAWN
//             attempt while a seal is present
//   T101/T102/T104  HELD at the frontier (R-8.6) ...................................... UNAVAILABLE: HELD is not lowered for the GM variant
//   T107 (unrelated groups admitted after WITHDRAWN), T108 (uniform outward result), T109 (missing build) ....... UNRUN
//   R-8.1 trusted invoker, R-8.8 new history segment, R-8.9 gate activation ............ UNAVAILABLE / HELD
//   T94/T95   quiet seal and hidden-schedule twins are covered by the EXISTING tests/integration/g1-quiet-seal.test.ts, not by this file
//
// Source-linked case matrix (T numbers: Notion 42420af901e081948ae9c86d2db93c4f §6; every row is executable below):
//   T96  completable crash ........ "T96/T105 …"  OPEN, cold reopen, derivation still defined, CONCURRENT first-stage invokers converge on one receipt, the seal replays from its receipt
//   T99  refusals ................. "T99 …"       at each tested cut k = 0…5 none of the attempted zero-credit exits lands and nothing moves
//   T103 contrary branch .......... "T103 …"      C1 (actual GIP revocation) is derived and credited; a fabricated contrary is refused; missing proof leaves the cut closed
//   T105 cold restart at every cut  "T96/T105 …"  strict-audit reopen after OPEN, after the race (k=1), after each remaining stage and after the seal; "T103 …" before the reconciliation
//   T106 original-policy replay ... "T106 …"      three genuine retained ACTIVE journals: ACTIVE rebuilt from committed facts, every ATTEMPTED operation refused, no forged WITHDRAWN accepted
//
// Findings (each is asserted, not narrated). Absence of a positive WITHDRAWN writer or owner terminal (T98/T100) is distinct from REFUSAL of a tested forged group (T99):
//   F1 On this base's IMPLEMENTED Workshop route and owner result vocabulary (not every possible owner or any future source contract) no due declaration's owner can
//      affirmatively refuse, so R-8.5(iii) cannot be satisfied from it: four of the five declarations have a primary derivation only, the fifth (the notice occurrence) has a
//      contrary and a derived contrary is CREDIT. Every other non-derivation is one result (UNRESOLVED / undefined). UNAVAILABLE is not affirmative refusal. ("F1 …" describe)
//   F2 The hand-built zero-credit seal is refused at every tested cut: the builder answers GM_WAIT_NOT_IN_STATE and admission GM_WAIT_SEAL. ("T99 …")
//   F3 While ACTIVE the only novel group admitted is X's own seal: a forged WITHDRAWN index write is refused GM_WAIT_ACTIVE_FOREIGN whatever cause it carries, so a writer
//      needs its own admission under a new history segment (R-8.8). ("T99 …", "T106 …")
//   F4 Of the contrary codes only C1 has an actual source. A moved attendant or PC (C2/C3) is UNAVAILABLE because the C54 route pins those facts; C4 cannot be committed.
//      ("F4 …" under T103)
//   F5 The three TESTED retained ACTIVE historical instances, under their original identities, offer no lawful exit among the operations ATTEMPTED (own seal, NO_OPEN,
//      reconcile, a forged WITHDRAWN index). This is not a claim about every ACTIVE wait or about permanent impossibility: NO_OPEN is reachable from MARKED only, and ordinary
//      stage completion and the seal are lawful when derivable. ("T106 …")
//
// Regression of the quiet and fresh-enrolment routes: this file changes none of them. They are exercised, unchanged, by tests/integration/g1-quiet-seal.test.ts,
// wait-4a1-quiet-aftermath.test.ts, wait-4a2a-next-enrolment.test.ts and wait-4a2b-{amend-confinement,baseline-old-policy,forward-attachment}.test.ts, which the same
// `vitest run` executes in CI.
import { describe, expect, it, vi } from "vitest";
import {
  CANON_WRITE_AUTHORITY,
  GM_WAIT_IF6B_POLICY,
  GM_WAIT_INDEX_STATES,
  GmWaitByPcIndexSchema,
  GmWaitMarkerSchema,
  GmWaitStagedTransactionSchema,
  GmWaitStoredTransactionSchema,
  GmWaitTransactionAuthoritySchema,
  ProductionOperationSchema,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_STATE_KEY,
  temporalGmWaitByPcKey,
  productionCompletionKey,
  temporalGmWaitMarkerKey,
  temporalTransactionAuthorityKey,
  temporalTransactionKey,
  type CommitGroup,
  type OwnerFact,
} from "@immortalis/contracts";
import {
  WORKSHOP_SECOND,
  WorkshopDutySchema,
  WorkshopNoticeEnrolmentSchema,
  WorkshopNoticeOccurrenceSchema,
  WorkshopNoticeReservationSchema,
  workshopReservationKey,
} from "../../packages/contracts/src/workshop-opening.ts";
import { GmWaitCustody, factKind, sha256Canonical, type CampaignState } from "@immortalis/engine";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { gmWaitFenceOf, registerGmWaitFence } from "../../packages/engine/src/gm-wait-custody.ts";
import { gmWaitX } from "../../packages/engine/src/gm-wait-identity.ts";
import { fixtureMsEconomyForwardAdmission } from "../../packages/engine/src/owners/admission.ts";
import { WorkshopGipAdapter } from "../../packages/engine/src/owners/workshop/gip-direction.ts";
import { advanceWorkshopWaitStage } from "../../packages/engine/src/owners/workshop/lane-x.ts";
import {
  WorkshopNoticeAdapter,
  deriveNoticeOccurrence,
} from "../../packages/engine/src/owners/workshop/notice-publication.ts";
import { workshopNoticeTemporalObject } from "../../packages/engine/src/owners/workshop/notice-temporal.ts";
import { workshopView } from "../../packages/engine/src/owners/workshop/publication.ts";
import {
  stageGroupId,
  transactionCause,
  transactionGroupId,
  transactionIntentId,
} from "../../packages/engine/src/temporal/identity.ts";
import {
  if6bDueForOpenWait,
  if6bOccurrenceBoundary,
  if6bWorkHorizon,
} from "../../packages/engine/src/temporal/if6b-stage.ts";
import { signedWorkshopLaneX } from "../support/b3-lane-x.ts";
import { JOURNALS, headKey, openGenuineLaneX } from "../support/f014b-original-policy.ts";
import {
  openWorkshop,
  openingPublication,
  registersLegacyNoticeObject,
} from "../support/b3-opening.ts";
import { must } from "../support/temporal.ts";
import { foreignGroup, proofOf, txOf } from "./b2-support.ts";

const kernelRule = factKind("temporal_state").rule;
const CLASSES = [[false], [true]] as const; // Economy stage class: draft, then the realized-access FORWARD constructor

/**
 * The genuine Lane X IF-6b rig taken exactly to OPEN, for a wait whose target is `target` workshop-seconds. `revoke` first ends the original instruction through
 * the ACTUAL GIP revocation route (a signed original-office act), the one actually reachable source of an INELIGIBLE_AT_BOUNDARY contrary (C1).
 */
async function laneRig(o: { target?: number; forward?: boolean; revoke?: boolean } = {}) {
  const forward = o.forward ?? false;
  let signed!: ReturnType<typeof signedWorkshopLaneX>;
  const h = await openWorkshop("glassbell", {
    ...(forward ? { laneXAdmission: fixtureMsEconomyForwardAdmission } : {}),
    laneX(k) {
      signed = signedWorkshopLaneX(k, !forward);
      return signed.fixture;
    },
  });
  const proof = proofOf();
  const x = (gmWaitX("session-original-1", "1") as { x: string }).x;
  const target = { unit: WORKSHOP_SECOND, value: o.target ?? 600 };
  const policy = {
    catalogueSha256: GM_WAIT_CATALOGUE_CURRENT_SHA256,
    historyVerificationId: h.admission.historyVerificationId!,
    kernelRule,
  };
  const store0 = h.campaign.store;
  const duty = store0.listFacts().find((f) => WorkshopDutySchema.safeParse(f.value).success)!;
  const root = signed.authorize(workshopView(store0), x, duty.key);
  const enrolled = await must(
    new WorkshopNoticeAdapter(
      store0,
      policy.historyVerificationId,
      signed.fixture.noticeSource,
    ).enrol(x, duty.key)!,
  );
  const enrolment = store0
    .listFacts()
    .find(
      (f) =>
        f.provenance.group_id === enrolled.receipt.group_id &&
        WorkshopNoticeEnrolmentSchema.safeParse(f.value).success,
    )!;
  if (registersLegacyNoticeObject(h.admission.historyVerificationId))
    await must(
      h.register.registerObject({
        ...openingPublication("notice-object"),
        object: workshopNoticeTemporalObject(
          enrolment,
          store0.getFact(h.charterInput.production_operation)!,
        )!,
      }),
    );
  if (o.revoke) {
    const instruction = store0.getFact(
      WorkshopDutySchema.parse(duty.value).issued_instruction.key,
    )!;
    const request = signed.authorizeRevocation(workshopView(store0), instruction);
    await must(
      new WorkshopGipAdapter(store0, h.profile, policy.historyVerificationId).revokeInstruction(
        instruction.key,
        request,
        signed.fixture.noticeSource.revocationSource,
      )!,
    );
  }
  const clock0 = new GmWaitCustody(store0, policy);
  await must(
    clock0.publishMarker({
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
  await must(clock0.open(proof));
  const rig = {
    h,
    signed,
    proof,
    x,
    target,
    policy,
    duty,
    enrolment,
    pc: h.source.pc.id,
    forward,
    active: h.campaign,
    store: h.campaign.store,
    clock: clock0,
    /** a cold restart: close, then reopen from the retained journal (optionally under the strict audit replay) */
    async reopen(audit = false) {
      const head = rig.store.head();
      await rig.active.close();
      rig.active = await must(audit ? h.reopen({ audit: true }) : h.reopen());
      rig.store = rig.active.store;
      rig.clock = new GmWaitCustody(rig.store, policy);
      return head;
    },
    /** the actual owner route: derive the next due stage from the committed prestate and commit it through the common store */
    advance: () => advanceWorkshopWaitStage(rig.store, x, signed.fixture.noticeSource),
    close: () => rig.active.close().catch(() => undefined),
  };
  return rig;
}
type LaneRig = Awaited<ReturnType<typeof laneRig>>;

/** every durable fact that R-8.5(iv) says a withdrawal must leave byte-equal, plus the head and the derived fence */
function snap(r: LaneRig) {
  const get = (key: string) => r.store.getFact(key);
  return {
    head: r.store.head(),
    clock: get(TEMPORAL_STATE_KEY),
    boundaries: get(TEMPORAL_BOUNDARY_INDEX_KEY),
    index: get(temporalGmWaitByPcKey(r.pc)),
    marker: get(temporalGmWaitMarkerKey(r.x)),
    authority: get(temporalTransactionAuthorityKey(txOf(r.x))),
    seal: get(temporalTransactionKey(txOf(r.x))),
    enrolment: get(r.enrolment.key),
    slot: get(workshopReservationKey(r.store.head().campaign_id, r.pc)),
    fence: gmWaitFenceOf(r.store.canonicalState!()),
  };
}
const credited = (r: LaneRig) => gmWaitFenceOf(r.store.canonicalState!()).stages?.length ?? 0;
const stateOf = (r: LaneRig) => r.store.canonicalState!();
const copyWith = (state: CampaignState, edit: (facts: Map<string, any>) => void) => {
  const facts = new Map(state.facts);
  edit(facts);
  const changed = { ...state, facts } as CampaignState;
  registerGmWaitFence(changed, gmWaitFenceOf(state));
  return changed;
};
const reasonOf = (r: any) => r?.error?.details?.reason ?? r?.error?.code;

/** the declarations of the OPEN X as the ACTUAL boundary index and objects declare them, in the order the owner route credits them */
function roster(r: LaneRig) {
  const state = stateOf(r);
  const marker = GmWaitMarkerSchema.parse(state.facts.get(temporalGmWaitMarkerKey(r.x))!.value);
  const authority = GmWaitTransactionAuthoritySchema.parse(
    state.facts.get(temporalTransactionAuthorityKey(txOf(r.x)))!.value,
  );
  const due = if6bDueForOpenWait(state, marker, authority.requested.target)!;
  return due.flatMap(({ entry, object }) =>
    (object?.dependencies ?? []).map((decl) => ({
      at: entry.at.value,
      op: `${decl.stage.owner_operation.owner}:${decl.stage.owner_operation.operation}`,
      decl,
    })),
  );
}
const EXPECTED_ROSTER = [
  [300, "health:health-retire-glassbell-condition"],
  [600, "production:production-complete-operation"],
  [600, "world_state:world-state-accept-fallback-durable"],
  [600, "economy:economy-record-realized-access"],
  [600, "world_state:world-state-occur-addressed-notice"],
] as const;

/**
 * A zero-credit seal, hand-built exactly as the ordinary quiet seal of this X is shaped (a zero-stage TARGET_REACHED staged seal and the clock at the target; see
 * quietSettlement): what a caller who wants out of an OPEN wait without crediting anything would submit. The builder refuses to make it while anything is due (F2),
 * so it is assembled here from the committed authority and offered to the store.
 */
function zeroCreditSeal(r: LaneRig): CommitGroup {
  const state = stateOf(r);
  const tx = txOf(r.x);
  const authorityFact = state.facts.get(temporalTransactionAuthorityKey(tx))!;
  const clock = state.facts.get(TEMPORAL_STATE_KEY)!;
  const { publication, ...opening } = GmWaitTransactionAuthoritySchema.parse(authorityFact.value);
  const target = opening.requested.target;
  const transaction = GmWaitStagedTransactionSchema.parse({
    ...opening,
    stage_policy: GM_WAIT_IF6B_POLICY,
    engaged: [],
    boundaries_crossed: [],
    stages: [],
    rule_versions: [kernelRule],
    outcome: {
      actual_stop: target,
      stop_reason: "TARGET_REACHED",
      remainder: null,
      unresolved_dependents: [],
    },
  });
  const write = (key: string, value: unknown, expected_version: number) => ({
    key,
    owner: clock.owner,
    facet: clock.facet,
    value: value as any,
    unit: null,
    basis: publication.basis,
    secrecy: publication.secrecy,
    expected_version,
  });
  return {
    campaign_id: state.campaign_id,
    group_id: transactionGroupId(tx),
    intent_id: transactionIntentId(tx),
    owner: clock.owner,
    facet: clock.facet,
    cause: transactionCause(tx),
    rule: kernelRule,
    authority: { ...CANON_WRITE_AUTHORITY },
    reads: [
      { key: TEMPORAL_STATE_KEY, version: clock.version },
      { key: authorityFact.key, version: 1 },
    ].sort((a, b) => (a.key < b.key ? -1 : 1)),
    depends_on: [...new Set([clock.provenance.group_id, authorityFact.provenance.group_id])].sort(),
    writes: [
      write(
        TEMPORAL_STATE_KEY,
        { canonical_time: target, last_transaction: tx, continuation: null },
        clock.version,
      ),
      write(temporalTransactionKey(tx), transaction, 0),
    ],
  };
}
/** the R-8.5 shape, forged: one Temporal group that writes only the by-PC index, to a state no schema of this base admits */
function withdrawnIndexGroup(store: LaneRig["store"], pc: string, cause: string): CommitGroup {
  const idx = store.getFact(temporalGmWaitByPcKey(pc))!;
  return {
    campaign_id: store.head().campaign_id,
    group_id: "forged:withdrawn:" + cause.length,
    intent_id: "forged:withdrawn:" + cause.length,
    owner: idx.owner,
    facet: idx.facet,
    cause,
    rule: kernelRule,
    authority: { ...CANON_WRITE_AUTHORITY },
    reads: [{ key: idx.key, version: idx.version }],
    depends_on: [idx.provenance.group_id],
    writes: [
      {
        key: idx.key,
        expected_version: idx.version,
        value: { ...(idx.value as any), state: "WITHDRAWN", open_authority: null },
        owner: idx.owner,
        facet: idx.facet,
        unit: idx.unit,
        basis: idx.basis,
        secrecy: idx.secrecy,
      },
    ],
  };
}

/**
 * Every route to a zero-credit exit that exists or could be forged, offered at the current cut. None may land, and nothing (head, clock, boundary index, by-PC
 * index, marker, authority, seal, enrolment, reservation, fence) may move. `sealing` is true once every due stage is credited: then X's own seal is the one
 * lawful exit and is not offered here.
 */
async function expectNoZeroCreditExit(r: LaneRig, zero: CommitGroup, sealing = false) {
  const before = snap(r);
  const campaign_id = r.store.head().campaign_id;
  if (!sealing)
    expect(await r.clock.sealOwn(r.x), "own seal while uncredited due remain").toMatchObject({
      ok: false,
      error: { code: "GM_WAIT_NOT_IN_STATE" },
    });
  expect(await r.clock.markNoOpen(r.proof), "NO_OPEN after OPEN").toMatchObject({ ok: false });
  expect(await r.clock.reconcile(r.proof), "reconcile with no seal").toMatchObject({ ok: false });
  const foreign = { ...foreignGroup(1), campaign_id };
  expect(reasonOf(await r.store.commit(foreign)), "foreign write while ACTIVE").toBe(
    "GM_WAIT_ACTIVE_FOREIGN",
  );
  const claim = { ...foreignGroup(2), campaign_id, cause: "transaction:" + txOf(r.x) };
  expect(reasonOf(await r.store.commit(claim)), "stage-shaped claim").toBe(
    "GM_WAIT_STAGE_CLAIM_UNSOURCED",
  );
  // R-8.5's shape (a Temporal group that writes only the by-PC index to OPEN→WITHDRAWN): while ACTIVE the ONLY novel group the fence admits is X's own seal, so it
  // is refused as a foreign write whatever cause it carries, before any schema is consulted. A writer needs a new admission under a new history segment (R-8.8).
  for (const cause of ["transaction:" + txOf(r.x), "recovery:operator-clear"]) {
    expect(
      reasonOf(await r.store.commit(withdrawnIndexGroup(r.store, r.pc, cause))),
      `forged WITHDRAWN index (${cause})`,
    ).toBe("GM_WAIT_ACTIVE_FOREIGN");
  }
  expect(reasonOf(await r.store.commit(zero)), "zero-credit seal offered at this cut").toBe(
    "GM_WAIT_SEAL",
  );
  expect(snap(r)).toEqual(before);
}

describe("WAIT-4B.0 the declarations of the OPEN wait are what the actual index declares, and the actual owners credit exactly those", () => {
  it.each(CLASSES)(
    "census (forward=%s): five declarations over three indexed entries, credited one by one in earned order; the notice occurrence is last and not derivable early",
    async (forward) => {
      const r = await laneRig({ target: 900, forward });
      try {
        const declared = roster(r);
        expect(declared.map((d) => [d.at, d.op])).toEqual(EXPECTED_ROSTER);
        // the notice occurrence needs the completion and acceptance the earlier stages write: before them the owner derivation is undefined
        const view = workshopView(r.store);
        expect(
          deriveNoticeOccurrence(view, r.enrolment.key, r.signed.fixture.noticeSource),
        ).toBeUndefined();
        const seen: string[] = [];
        for (const d of declared) {
          const next = await r.advance();
          expect(next.status).toBe("STAGE");
          if (next.status !== "STAGE") throw new Error(JSON.stringify(next));
          expect(next.result.ok, JSON.stringify(next)).toBe(true);
          if (!next.result.ok) throw new Error(JSON.stringify(next.result.error));
          expect(next.result.value.receipt.group_id).toBe(stageGroupId(d.decl.stage));
          seen.push(`${next.stage.owner_operation.owner}:${next.stage.owner_operation.operation}`);
        }
        expect(seen).toEqual(declared.map((d) => d.op));
        expect(credited(r)).toBe(5);
        expect(await r.advance()).toEqual({ status: "READY_TO_SEAL" });
      } finally {
        await r.close();
      }
    },
  );
});

describe("WAIT-4B.0 T96 completable crash and T105 cold restart at every cut", () => {
  it.each(CLASSES)(
    "T96/T105 (forward=%s): reopen after OPEN with the derivation still defined; concurrent first-stage invokers converge on one receipt; every cut from OPEN to the seal replays strictly; the seal replays from its original receipt and moves nothing",
    async (forward) => {
      const r = await laneRig({ forward });
      try {
        const zero = zeroCreditSeal(r);
        // crash after OPEN, before any stage: ACTIVE is rebuilt from committed facts and the strict audit replay reproduces the head byte for byte
        const opened = await r.reopen(true);
        expect(r.store.head()).toEqual(opened);
        expect(r.clock.status(r.pc).state).toBe("ACTIVE");
        expect(credited(r)).toBe(0);
        const declared = roster(r);
        // two invokers race for the first stage: one credit, one receipt
        const before = r.store.head().revision;
        const [a, b] = await Promise.all([r.advance(), r.advance()]);
        for (const n of [a, b]) {
          expect(n.status).toBe("STAGE");
          expect(n).toMatchObject({ result: { ok: true } });
        }
        const receipt = (n: typeof a) =>
          n.status === "STAGE" && n.result.ok ? n.result.value : null;
        expect(receipt(a)!.receipt).toEqual(receipt(b)!.receipt);
        expect(
          [receipt(a)!.replayed, receipt(b)!.replayed].filter(Boolean).length,
        ).toBeGreaterThanOrEqual(1);
        expect(r.store.head().revision).toBe(before + 1);
        expect(credited(r)).toBe(1);
        // T105: strict-audit reopen at EVERY cut: after OPEN (above), after the race (k=1) and after each remaining stage. The fence is rebuilt from committed
        // facts, never a label.
        const reopenedAt = async (k: number) => {
          const head = await r.reopen(true);
          expect(r.store.head()).toEqual(head);
          expect(credited(r), `cut k=${k}`).toBe(k);
          expect(r.clock.status(r.pc).state).toBe("ACTIVE");
          expect(r.active.verify()).toEqual([]);
        };
        await reopenedAt(1);
        for (let k = 1; k < declared.length; k++) {
          // ORDINARY NEXT-STAGE PROGRESSION, not a retry: the next stage is a new commit and a new revision
          const prior = r.store.head().revision;
          expect(await r.advance(), `stage ${k + 1}`).toMatchObject({
            status: "STAGE",
            result: { ok: true },
          });
          expect(r.store.head().revision).toBe(prior + 1);
          await reopenedAt(k + 1);
        }
        expect(await r.advance()).toEqual({ status: "READY_TO_SEAL" });
        await expectNoZeroCreditExit(r, zero, true);
        const sealed = await must(r.clock.sealOwn(r.x));
        const h2 = await r.reopen(true);
        expect(r.store.head()).toEqual(h2);
        expect(
          GmWaitStoredTransactionSchema.parse(
            r.store.getFact(temporalTransactionKey(txOf(r.x)))!.value,
          ).stages,
        ).toHaveLength(5);
        // The idempotence evidence is the concurrent first-stage receipt convergence above and this seal replay: after the restart the same seal answers from its
        // original receipt and NOTHING moves (head, clock, boundary and by-PC index, seal, enrolment, reservation, fence).
        const beforeReplay = snap(r);
        expect(await r.clock.sealOwn(r.x)).toMatchObject({
          ok: true,
          value: { receipt: sealed.receipt, replayed: true },
        });
        expect(snap(r)).toEqual(beforeReplay);
      } finally {
        await r.close();
      }
    },
  );
});

describe("WAIT-4B.0 T99 refusals (F2, F3): none of the attempted zero-credit exits lands at any tested cut of the current route", () => {
  it.each(CLASSES)(
    "(forward=%s) at k = 0…5 credited stages every ATTEMPTED exit is refused with nothing moved: own seal while due, NO_OPEN, reconcile, foreign and stage-shaped writes, a forged WITHDRAWN index, a zero-credit seal",
    async (forward) => {
      const r = await laneRig({ forward });
      try {
        const zero = zeroCreditSeal(r);
        expect(zero.writes.some((w) => w.key === TEMPORAL_STATE_KEY)).toBe(true); // it is the genuine quiet seal's shape: it moves the clock to the target
        for (let k = 0; k < 5; k++) {
          expect(credited(r)).toBe(k);
          await expectNoZeroCreditExit(r, zero);
          const n = await r.advance();
          expect(n).toMatchObject({ status: "STAGE", result: { ok: true } });
        }
        expect(credited(r)).toBe(5);
        await expectNoZeroCreditExit(r, zero, true);
        // the only lawful exit is the seal that names every credited stage
        const sealed = await must(r.clock.sealOwn(r.x));
        expect(sealed.slot).toBe("SEALED_UNRECONCILED");
        expect(
          GmWaitStoredTransactionSchema.parse(
            r.store.getFact(temporalTransactionKey(txOf(r.x)))!.value,
          ).stages,
        ).toHaveLength(5);
        // and it is final: the by-PC index never took a state this base does not define
        expect(GM_WAIT_INDEX_STATES).toEqual(["MARKED", "OPEN", "NO_OPEN", "SEALED_RECONCILED"]);
        const parsed = GmWaitByPcIndexSchema.safeParse(
          r.store.getFact(temporalGmWaitByPcKey(r.pc))!.value,
        );
        expect(parsed.success && parsed.data.state).toBe("OPEN");
      } finally {
        await r.close();
      }
    },
  );
});

/** the governing horizon the actual owner route uses: the cut stays CLOSED at the cue instant until the occurrence stage is credited with a contrary */
const horizonOf = (r: LaneRig) => {
  const state = stateOf(r);
  const marker = GmWaitMarkerSchema.parse(state.facts.get(temporalGmWaitMarkerKey(r.x))!.value);
  return if6bWorkHorizon(
    if6bOccurrenceBoundary(state, marker),
    r.target,
    gmWaitFenceOf(state).stages ?? [],
  ).value;
};
const creditNative = async (r: LaneRig, n: number) => {
  for (let k = 0; k < n; k++)
    expect(await r.advance(), `stage ${k}`).toMatchObject({
      status: "STAGE",
      result: { ok: true },
    });
};

describe("WAIT-4B.0 T103 the contrary branch: only the notice occurrence has one, an owner-derived contrary is credit, never refusal", () => {
  it.each(CLASSES)(
    "(forward=%s) C1 by the ACTUAL GIP revocation: the owner derives INELIGIBLE_AT_BOUNDARY from committed state, it is credited like any stage, it releases the cut, and until then no zero-credit exit exists",
    async (forward) => {
      const r = await laneRig({ target: 900, revoke: true, forward });
      try {
        const zero = zeroCreditSeal(r);
        await creditNative(r, 4); // the four native stages are unaffected by the revocation: primary derivations only, no contrary exists for them
        expect(horizonOf(r)).toBe(600); // the cut is closed at the cue instant until the occurrence stage is credited
        const view = workshopView(r.store);
        const derived = deriveNoticeOccurrence(
          view,
          r.enrolment.key,
          r.signed.fixture.noticeSource,
        )!;
        expect(derived).toBeDefined();
        const states = derived.writes.map((w) => (w.value as any).state?.status);
        expect(states).toEqual(["INELIGIBLE_AT_BOUNDARY", "INELIGIBLE_AT_BOUNDARY"]); // enrolment and reservation; no occurrence write
        expect(derived.writes.map((w) => (w.value as any).state?.failed).filter(Boolean)).toEqual([
          "C1",
          "C1",
        ]);
        // the contrary is DERIVABLE at the exact prestate, so no zero-credit exit lands at this cut
        await expectNoZeroCreditExit(r, zero);
        const before = r.store.head().revision;
        expect(await r.advance()).toMatchObject({ status: "STAGE", result: { ok: true } });
        expect(r.store.head().revision).toBe(before + 1);
        expect(credited(r)).toBe(5);
        expect(horizonOf(r)).toBe(900); // the proven contrary releases the cut
        expect(await r.advance()).toEqual({ status: "READY_TO_SEAL" });
        expect(
          r.store
            .listFacts()
            .some((f) => WorkshopNoticeOccurrenceSchema.safeParse(f.value).success),
        ).toBe(false);
        await expectNoZeroCreditExit(r, zero, true);
        await must(r.clock.sealOwn(r.x));
        const seal = GmWaitStoredTransactionSchema.parse(
          r.store.getFact(temporalTransactionKey(txOf(r.x)))!.value,
        );
        expect(seal.stages).toHaveLength(5);
        expect(seal.outcome).toMatchObject({
          stop_reason: "TARGET_REACHED",
          actual_stop: { value: 900 },
          remainder: null,
        });
        expect(
          WorkshopNoticeEnrolmentSchema.parse(r.store.getFact(r.enrolment.key)!.value).state,
        ).toMatchObject({
          status: "INELIGIBLE_AT_BOUNDARY",
          failed: "C1",
        });
        const h0 = await r.reopen(true);
        expect(r.store.head()).toEqual(h0);
        await must(r.clock.reconcile(r.proof));
        expect(r.clock.status(r.pc).state).toBe("SEALED_RECONCILED");
        expect(r.active.verify()).toEqual([]);
      } finally {
        await r.close();
      }
    },
  );

  it("contrast: the primary OCCURRED stage at the same target keeps the cut closed at the cue instant, so the seal is INTERRUPTED and not the contrary's TARGET_REACHED", async () => {
    const r = await laneRig({ target: 900 });
    try {
      await creditNative(r, 5);
      expect(horizonOf(r)).toBe(600);
      await must(r.clock.sealOwn(r.x));
      expect(
        GmWaitStoredTransactionSchema.parse(
          r.store.getFact(temporalTransactionKey(txOf(r.x)))!.value,
        ).outcome,
      ).toMatchObject({ stop_reason: "INTERRUPTED", actual_stop: { value: 600 } });
      expect(
        r.store.listFacts().some((f) => WorkshopNoticeOccurrenceSchema.safeParse(f.value).success),
      ).toBe(true);
    } finally {
      await r.close();
    }
  });

  it("a Temporal-fabricated contrary (or a doctored real one) is refused by the owner verifier and moves nothing", async () => {
    // the true state is PRIMARY: offer a contrary the committed facts do not support
    const p = await laneRig({ target: 900 });
    try {
      await creditNative(p, 4);
      const g = deriveNoticeOccurrence(
        workshopView(p.store),
        p.enrolment.key,
        p.signed.fixture.noticeSource,
      )!;
      const occ = g.writes.find((w) => WorkshopNoticeOccurrenceSchema.safeParse(w.value).success)!;
      const o = occ.value as any;
      const fabricated = {
        status: "INELIGIBLE_AT_BOUNDARY",
        boundary: {
          production_completion: o.production_completion,
          custodian_acceptance: o.custodian_acceptance,
        },
        at: o.at,
        failed: "C1",
        proof_sha256: "0".repeat(64),
      };
      const forged: CommitGroup = {
        ...g,
        writes: g.writes
          .filter((w) => w !== occ)
          .map((w) => ({ ...w, value: { ...(w.value as any), state: fabricated } })),
      };
      const before = snap(p);
      expect(
        reasonOf(await p.store.commit(forged)),
        "fabricated contrary over a primary prestate",
      ).toBe("GM_WAIT_STAGE_CLAIM_UNSOURCED");
      expect(snap(p)).toEqual(before);
      expect(credited(p)).toBe(4);
    } finally {
      await p.close();
    }
    // the true state is CONTRARY C1: a doctored failure code is not the owner's derivation either
    const c = await laneRig({ target: 900, revoke: true });
    try {
      await creditNative(c, 4);
      const g = deriveNoticeOccurrence(
        workshopView(c.store),
        c.enrolment.key,
        c.signed.fixture.noticeSource,
      )!;
      const before = snap(c);
      for (const edit of [
        (s: any) => ({ ...s, failed: "C2" }),
        (s: any) => ({ ...s, proof_sha256: "0".repeat(64) }),
      ])
        expect(
          reasonOf(
            await c.store.commit({
              ...g,
              writes: g.writes.map((w) => ({
                ...w,
                value: { ...(w.value as any), state: edit((w.value as any).state) },
              })),
            }),
          ),
        ).toBe("GM_WAIT_STAGE_CLAIM_UNSOURCED");
      expect(snap(c)).toEqual(before);
    } finally {
      await c.close();
    }
  });

  it("missing owner proof leaves the cut CLOSED: with the original C54 route withheld a derivable contrary is unavailable, the wait stays ACTIVE with four credited, and a cold restart agrees", async () => {
    const r = await laneRig({ target: 900, revoke: true });
    try {
      const zero = zeroCreditSeal(r);
      await creditNative(r, 4);
      r.signed.withholdC54();
      const before = snap(r);
      expect(
        deriveNoticeOccurrence(
          workshopView(r.store),
          r.enrolment.key,
          r.signed.fixture.noticeSource,
        ),
      ).toBeUndefined();
      expect(await r.advance()).toEqual({ status: "UNRESOLVED" });
      expect(await r.advance()).toEqual({ status: "UNRESOLVED" }); // idempotent: asking again changes nothing
      expect(horizonOf(r)).toBe(600); // missing proof does not release the cut (R-8.4)
      await expectNoZeroCreditExit(r, zero);
      expect(snap(r)).toEqual(before);
      const h0 = await r.reopen(true);
      expect(r.store.head()).toEqual(h0);
      expect(credited(r)).toBe(4);
      expect(await r.advance()).toEqual({ status: "UNRESOLVED" });
      expect(r.clock.status(r.pc).state).toBe("ACTIVE");
    } finally {
      await r.close();
    }
  });

  it("F4: of the four contrary codes only C1 has an actual source: a moved attendant or PC (C2/C3) is UNAVAILABLE because the C54 route pins those facts, and C4 cannot be committed", async () => {
    const r = await laneRig();
    try {
      await creditNative(r, 4);
      const source = r.signed.fixture.noticeSource;
      const view = workshopView(r.store);
      const binding = WorkshopNoticeEnrolmentSchema.parse(
        r.store.getFact(r.enrolment.key)!.value,
      ).binding;
      const route = source.atBoundary(view, binding)!;
      expect(route).toHaveLength(5); // PC binding, placement, world, locus, the attendant's presence
      for (const mover of route)
        expect(
          deriveNoticeOccurrence(
            {
              ...view,
              get: (k) =>
                k === mover.key ? { ...mover, version: mover.version + 1 } : view.get(k),
            },
            r.enrolment.key,
            source,
          ),
          `moved ${mover.key}`,
        ).toBeUndefined(); // never a contrary group: UNAVAILABLE
      const occurrenceBefore = r.store
        .listFacts()
        .filter((f) => WorkshopNoticeOccurrenceSchema.safeParse(f.value).success);
      expect(occurrenceBefore).toHaveLength(0);
      expect(await r.advance()).toMatchObject({ status: "STAGE", result: { ok: true } });
      // C4 (an occurrence already exists while the enrolment is PENDING) needs a state the only writer of the occurrence never commits: it is written in the SAME atomic
      // group that moves the enrolment out of PENDING, and the owner derives nothing for a settled enrolment
      const occurrence = r.store
        .listFacts()
        .find((f) => WorkshopNoticeOccurrenceSchema.safeParse(f.value).success)!;
      expect(occurrence.provenance.group_id).toBe(
        r.store.getFact(r.enrolment.key)!.provenance.group_id,
      );
      expect(
        WorkshopNoticeEnrolmentSchema.parse(r.store.getFact(r.enrolment.key)!.value).state.status,
      ).toBe("OCCURRED");
      expect(
        deriveNoticeOccurrence(workshopView(r.store), r.enrolment.key, source),
      ).toBeUndefined();
    } finally {
      await r.close();
    }
  });
});

/**
 * What the ACTUAL owner route would propose at a prestate, with nothing committed: the common store's commit is intercepted so the derived group is observed and
 * dropped. `state` optionally replaces the canonical state the owner reads (a read-only view, never a write).
 */
async function propose(r: LaneRig, state?: CampaignState) {
  let proposed: CommitGroup | undefined;
  const commit = vi.spyOn(r.store, "commit").mockImplementation((async (group: CommitGroup) => {
    proposed = group;
    return {
      ok: false,
      error: { code: "REFERENCE_INVALID", message: "probe", details: { reason: "PROBE" } },
    };
  }) as never);
  const canon = state ? vi.spyOn(r.store, "canonicalState").mockReturnValue(state) : undefined;
  try {
    return { res: await r.advance(), proposed };
  } finally {
    commit.mockRestore();
    canon?.mockRestore();
  }
}

describe("F1 the implemented Workshop route cannot satisfy R-8.5(iii): no owner of any due declaration exposes an affirmative refusal, so unavailable is the only non-derivation and it is not refusal", () => {
  it.each(CLASSES)(
    "(forward=%s) for EACH declaration, removing or corrupting any one committed source it reads or advances either changes nothing (the owner never consulted it) or leaves the owner result UNRESOLVED: no variant yields another group or a refusal",
    async (forward) => {
      const r = await laneRig({ forward });
      try {
        const matrix: { op: string; unresolved: number; unaffected: number }[] = [];
        for (const d of roster(r)) {
          const state = stateOf(r);
          // the owner's TRUE derivation at this exact prestate, proposed but not committed
          const control = await propose(r);
          expect(control.res.status, d.op).toBe("STAGE");
          expect(control.proposed, d.op).toBeDefined();
          const keys = [
            ...d.decl.reads.map((read) => read.source.fact_key),
            ...d.decl.produces.filter((k) => state.facts.has(k)),
          ];
          let unresolved = 0;
          let unaffected = 0;
          for (const key of new Set(keys)) {
            for (const mode of ["absent", "corrupt"] as const) {
              const changed = copyWith(state, (facts) =>
                mode === "absent"
                  ? facts.delete(key)
                  : facts.set(key, { ...facts.get(key), value: {} }),
              );
              const before = snap(r);
              const { res, proposed } = await propose(r, changed);
              if (res.status === "UNRESOLVED") {
                expect(
                  proposed,
                  `${d.op}: ${mode} ${key} proposed a group yet was UNRESOLVED`,
                ).toBeUndefined();
                unresolved++;
              } else {
                // the owner never consulted that source: the very same group it derives from the true state, byte for byte
                expect(res.status, `${d.op}: ${mode} ${key}`).toBe("STAGE");
                expect(proposed, `${d.op}: ${mode} ${key} derived a DIFFERENT group`).toEqual(
                  control.proposed,
                );
                unaffected++;
              }
              expect(snap(r), `${d.op}: ${mode} ${key} moved something`).toEqual(before);
            }
          }
          expect(
            unresolved,
            `${d.op}: some source must be consumed by its own owner`,
          ).toBeGreaterThanOrEqual(1);
          matrix.push({ op: d.op, unresolved, unaffected });
          // the same declaration, with its sources intact, is derived and credited: being unavailable consumed and retired nothing
          expect(await r.advance(), d.op).toMatchObject({ status: "STAGE", result: { ok: true } });
        }
        // the executable matrix, identical in both Economy classes: per declaration, how many single-source perturbations (absent or corrupt) left the owner
        // UNRESOLVED and how many were never consulted by that owner (the acceptance reads, but does not use, the world profile). None produced a refusal.
        expect(matrix).toEqual([
          { op: "health:health-retire-glassbell-condition", unresolved: 4, unaffected: 0 },
          { op: "production:production-complete-operation", unresolved: 6, unaffected: 0 },
          { op: "world_state:world-state-accept-fallback-durable", unresolved: 4, unaffected: 2 },
          { op: "economy:economy-record-realized-access", unresolved: 10, unaffected: 0 },
          { op: "world_state:world-state-occur-addressed-notice", unresolved: 8, unaffected: 0 },
        ]);
        expect(credited(r)).toBe(5);
      } finally {
        await r.close();
      }
    },
  );

  it.each(CLASSES)(
    "(forward=%s) the notice occurrence: every way its owner cannot derive it (source absent, stale or absent route witness, foreign proof, absent instruction or completion) is one undefined, distinct from the derived contrary; an unproved or doctored group is refused; nothing is consumed",
    async (forward) => {
      const r = await laneRig({ forward });
      try {
        await creditNative(r, 4);
        const source = r.signed.fixture.noticeSource;
        const view = workshopView(r.store);
        const key = r.enrolment.key;
        const binding = WorkshopNoticeEnrolmentSchema.parse(r.store.getFact(key)!.value).binding;
        const control = deriveNoticeOccurrence(view, key, source);
        expect(control).toBeDefined();
        expect(control!.writes.map((w) => (w.value as any).state?.status ?? "OCCURRENCE")).toEqual([
          "OCCURRED",
          "OCCURRED",
          "OCCURRENCE",
        ]);
        const duty = WorkshopDutySchema.parse(r.duty.value);
        const operation = ProductionOperationSchema.parse(
          view.get(binding.cue_operation.key)!.value,
        );
        const over = (hide: (k: string, f: OwnerFact | undefined) => OwnerFact | undefined) => ({
          ...view,
          get: (k: string) => hide(k, view.get(k)),
        });
        const route = source.atBoundary(view, binding)!;
        const variants: [string, () => unknown][] = [
          ["owner source absent", () => deriveNoticeOccurrence(view, key, undefined)],
          ...route.flatMap((m, i): [string, () => unknown][] => [
            [
              `route witness ${i} stale`,
              () =>
                deriveNoticeOccurrence(
                  over((k, f) => (k === m.key && f ? { ...f, version: f.version + 1 } : f)),
                  key,
                  source,
                ),
            ],
            [
              `route witness ${i} absent`,
              () =>
                deriveNoticeOccurrence(
                  over((k, f) => (k === m.key ? undefined : f)),
                  key,
                  source,
                ),
            ],
          ]),
          [
            "foreign T0 witness",
            () => source.atBoundary(view, { ...binding, t0_witness_sha256: "0".repeat(64) }),
          ],
          ["foreign X", () => source.atBoundary(view, { ...binding, x: "f".repeat(64) })],
          [
            "instruction absent",
            () =>
              deriveNoticeOccurrence(
                over((k, f) => (k === duty.issued_instruction.key ? undefined : f)),
                key,
                source,
              ),
          ],
          [
            "completion absent",
            () =>
              deriveNoticeOccurrence(
                over((k, f) =>
                  k === productionCompletionKey(operation.operation_id) ? undefined : f,
                ),
                key,
                source,
              ),
          ],
        ];
        const before = snap(r);
        for (const [name, derive] of variants) expect(derive(), name).toBeUndefined();
        expect(variants.length).toBe(1 + route.length * 2 + 4);
        // an unproved or doctored group is not the owner's derivation, whatever it carries
        for (const [name, doctored] of [
          ["dropped read", { ...control!, reads: control!.reads.slice(1) }],
          ["foreign group identity", { ...control!, group_id: "forged", intent_id: "forged" }],
          [
            "doctored witness refs",
            {
              ...control!,
              writes: control!.writes.map((w) =>
                (w.value as any).locus_and_route_refs
                  ? { ...w, value: { ...(w.value as any), locus_and_route_refs: [] } }
                  : w,
              ),
            },
          ],
        ] as const)
          expect(reasonOf(await r.store.commit(doctored as CommitGroup)), name).toBe(
            "GM_WAIT_STAGE_CLAIM_UNSOURCED",
          );
        expect(snap(r)).toEqual(before);
        // none of it consumed the derivation: the true state still derives the same group, and the owner route credits it
        expect(deriveNoticeOccurrence(view, key, source)).toEqual(control);
        expect(await r.advance()).toMatchObject({ status: "STAGE", result: { ok: true } });
        expect(credited(r)).toBe(5);
      } finally {
        await r.close();
      }
    },
  );

  it("the vocabulary of the actual owner route has no refusal: it returns STAGE, UNRESOLVED or READY_TO_SEAL, and a derived contrary is a STAGE", async () => {
    const seen = new Set<string>();
    const c = await laneRig({ target: 900, revoke: true });
    try {
      for (let n = 0; n < 7; n++) {
        const next = await c.advance();
        seen.add(next.status);
        if (next.status !== "STAGE") break;
      }
      expect(await c.advance()).toEqual({ status: "READY_TO_SEAL" });
      expect(
        WorkshopNoticeEnrolmentSchema.parse(c.store.getFact(c.enrolment.key)!.value).state.status,
      ).toBe("INELIGIBLE_AT_BOUNDARY"); // the contrary was credited as a STAGE
    } finally {
      await c.close();
    }
    const u = await laneRig({ target: 900 });
    try {
      await creditNative(u, 4);
      u.signed.withholdC54();
      seen.add((await u.advance()).status);
    } finally {
      await u.close();
    }
    expect([...seen].sort()).toEqual(
      ["READY_TO_SEAL", "STAGE", "UNRESOLVED"].filter((s) => s !== "READY_TO_SEAL" || seen.has(s)),
    );
    expect(seen.has("STAGE") && seen.has("UNRESOLVED")).toBe(true);
  });
});

describe("WAIT-4B.0 T106 retained original history (F5, F3): the tested persisted ACTIVE waits replay strictly, offer no lawful exit among the operations attempted, and accept no forged WITHDRAWN", () => {
  it.each([
    [
      JOURNALS.active,
      false,
      "1",
      "the pristine d0bcb61 ACTIVE quiet-target wait (original identity)",
    ],
    [JOURNALS.w4a2aDraft, false, "2", "the pristine #153 x2 ACTIVE wait (draft class)"],
    [JOURNALS.w4a2aForward, true, "2", "the pristine #153 x2 ACTIVE wait (forward class)"],
  ] as const)(
    "%s (forward=%s, rpc %s): %s — ACTIVE is rebuilt from committed facts and every exit is refused with nothing moved",
    async (name, forward, rpc, _label) => {
      void _label;
      const { meta, h2, opened } = await openGenuineLaneX(
        name,
        undefined,
        forward ? true : undefined,
      );
      try {
        expect(opened.ok, JSON.stringify(opened.ok ? null : opened.error)).toBe(true);
        if (!opened.ok) return;
        const store = opened.value.store;
        expect(headKey(store.head())).toEqual(headKey(meta.head));
        const x: string = name === JOURNALS.active ? meta.x : meta.next.x2;
        const proof = proofOf("session-original-1", rpc);
        const clock = new GmWaitCustody(store, {
          catalogueSha256: meta.catalogueSha256,
          historyVerificationId: meta.historyVerificationId,
          kernelRule,
        });
        expect(clock.status(meta.pc).state).toBe("ACTIVE");
        const fence = gmWaitFenceOf(store.canonicalState!());
        expect(fence.unknown).toBeNull();
        expect(fence.active?.x).toBe(x); // ACTIVE is derived from the committed index, authority and absent seal, never a label
        const before = store.head();
        const facts = sha256Canonical(store.listFacts());
        const reasons: string[] = [];
        expect(await clock.sealOwn(x), "own seal").toMatchObject({ ok: false });
        expect(await clock.markNoOpen(proof), "NO_OPEN after OPEN").toMatchObject({ ok: false });
        expect(await clock.reconcile(proof), "reconcile with no seal").toMatchObject({ ok: false });
        for (const cause of ["transaction:" + txOf(x), "recovery:operator-clear"]) {
          const refused: any = await store.commit(withdrawnIndexGroup(store, meta.pc, cause));
          expect(refused.ok, `forged WITHDRAWN index (${cause})`).toBe(false);
          reasons.push(reasonOf(refused));
        }
        // an original-policy lineage is replay-only for novel writes, and a WITHDRAWN index is not admitted under any history this build replays
        expect(reasons.every((reason) => reason === reasons[0])).toBe(true);
        expect(reasons[0]).toBe("GM_WAIT_ACTIVE_FOREIGN");
        expect(store.head()).toEqual(before);
        expect(sha256Canonical(store.listFacts())).toBe(facts);
        expect(
          GmWaitByPcIndexSchema.parse(store.getFact(temporalGmWaitByPcKey(meta.pc))!.value).state,
        ).toBe("OPEN");
        await opened.value.close();
      } finally {
        await h2.campaign.close().catch(() => undefined);
      }
    },
  );
});

describe("WAIT-4B.0 T98/T100 positive WITHDRAWN is UNAVAILABLE on this base (asserted, not skipped)", () => {
  it("the contract has no WITHDRAWN: not an index state, not a World-State enrolment or reservation terminal; the implemented Workshop owners expose no affirmative refusal to supply its precondition (F1)", async () => {
    const r = await laneRig();
    try {
      // (1) Temporal: four index states, and a WITHDRAWN index fact does not parse
      expect([...GM_WAIT_INDEX_STATES]).toEqual(["MARKED", "OPEN", "NO_OPEN", "SEALED_RECONCILED"]);
      const index = r.store.getFact(temporalGmWaitByPcKey(r.pc))!.value as any;
      for (const forged of [
        { ...index, state: "WITHDRAWN" },
        { ...index, state: "WITHDRAWN", open_authority: null },
        {
          ...index,
          state: "WITHDRAWN",
          open_authority: null,
          terminal_proof: index.open_authority,
        },
      ])
        expect(GmWaitByPcIndexSchema.safeParse(forged).success).toBe(false);
      // (2) World-State: neither the enrolment nor the reservation has a withdrawn terminal
      const enrolment = r.store.getFact(r.enrolment.key)!.value as any;
      const slot = r.store.getFact(workshopReservationKey(r.store.head().campaign_id, r.pc))!
        .value as any;
      expect(enrolment.state.status).toBe("PENDING");
      expect(
        WorkshopNoticeEnrolmentSchema.safeParse({ ...enrolment, state: { status: "WITHDRAWN" } })
          .success,
      ).toBe(false);
      expect(
        WorkshopNoticeReservationSchema.safeParse({ ...slot, state: { status: "WITHDRAWN" } })
          .success,
      ).toBe(false);
      // (3) NO_OPEN is reachable from MARKED only, so an OPEN wait cannot take it; ordinary stage completion and the seal remain lawful when derivable (T99/T105 above).
      // What this test pins is the CURRENT ABSENCE of a positive WITHDRAWN writer and owner terminal, which is distinct from the refusal of a tested forged group (T99). The
      // writer is held, so a later PR that adds it must change this characterization knowingly.
      expect(await r.clock.markNoOpen(r.proof)).toMatchObject({ ok: false });
    } finally {
      await r.close();
    }
  });
});
