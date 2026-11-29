/* eslint-disable @typescript-eslint/no-explicit-any -- the rig pokes at raw facts, groups and recorded evidence */
// WAIT-4A.2b (#128) — STRICT ASSERTION REGRESSIONS of the baseline characterization of the OLD policy (main d475229, WAIT-4A.2a / #153).
//
// The baseline harness only RECORDED its outcomes into JSON, so its 31/31 verified none of them. This file asserts them, and ties each live result to the
// retained original JSON (tests/fixtures/f014b-wait-4a2b-baseline-evidence/json, byte-verified by SHA256SUMS), so the preserved evidence is checked against the engine.
//
// The old policy is PINNED by standing the frozen #153 generation in as CURRENT (WORKSHOP_GENERATION_4A2A_*), with that generation's own catalogue digest, so
// the regressions keep meaning "what the #153 policy does" however the live generation moves. They characterize the old policy only: they are not R-7(2)
// forward qualification and adopt no behaviour. A2 is a REGISTRATION REFUSAL; there is NO claim of an executable stale-x1 crossing (it is not executable).
// MECHANISM ONLY: the scripted testkit with its signed disposable owner, never a live GM, client, retained storage or production result.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  StageProviderRegistry,
  TemporalCoordinator,
  EconomyAdapter,
  GmWaitCustody,
  factKind,
  productionTemporalObject,
  sha256Canonical,
} from "@immortalis/engine";
import {
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_STATE_KEY,
  economyRequestId,
  economyRequestKey,
  temporalGmWaitByPcKey,
  temporalObjectKey,
  temporalTransactionKey,
} from "@immortalis/contracts";
import {
  WORKSHOP_SECOND,
  WorkshopDutySchema,
  WorkshopNoticeEnrolmentSchema,
  workshopReservationKey,
} from "../../packages/contracts/src/workshop-opening.ts";
import { generateFixtureRunnerKeys } from "@immortalis/testkit";
import { gmWaitTransactionId, gmWaitX } from "../../packages/engine/src/gm-wait-identity.ts";
import { fixtureMsEconomyForwardAdmission } from "../../packages/engine/src/owners/admission.ts";
import {
  WORKSHOP_GENERATION_4A2A_DRAFT,
  WORKSHOP_GENERATION_4A2A_FORWARD,
} from "../../packages/engine/src/owners/workshop/generation.ts";
import {
  advanceWorkshopWaitStage,
  workshopLaneXAdmission,
} from "../../packages/engine/src/owners/workshop/lane-x.ts";
import {
  WorkshopNoticeAdapter,
  deriveNoticeEnrolment,
  deriveNoticeSettlement,
  noticeSettlementReceipt,
} from "../../packages/engine/src/owners/workshop/notice-publication.ts";
import { workshopNoticeTemporalObject } from "../../packages/engine/src/owners/workshop/notice-temporal.ts";
import { workshopView } from "../../packages/engine/src/owners/workshop/publication.ts";
import { signedWorkshopLaneX } from "../support/b3-lane-x.ts";
import { openWorkshop, openingPublication } from "../support/b3-opening.ts";
import { deterministicFixtureKeys } from "../support/deterministic-keys.ts";
import { must } from "../support/temporal.ts";
import { proofOf } from "./b2-support.ts";

const RETAINED = join(process.cwd(), "tests/fixtures/f014b-wait-4a2b-baseline-evidence/json");
const retained = (name: string): any => JSON.parse(readFileSync(join(RETAINED, name), "utf8"));
const kernelRule = factKind("temporal_state").rule;
const T = (value: number) => ({ unit: WORKSHOP_SECOND, value });
const X2 = (gmWaitX("session-original-1", "2") as { x: string }).x;
const proof2 = () => proofOf("session-original-1", "2");

/** the retained evidence's own fingerprint of every committed fact, reproduced exactly */
const allFacts = (store: any) =>
  sha256Canonical(
    store
      .listFacts()
      .map((f: any) => [f.key, f.version, sha256Canonical(f.value)])
      .sort(),
  );
const clockAt = (store: any) =>
  (store.getFact(TEMPORAL_STATE_KEY).value as any).canonical_time.value;

const must1 = async <T>(
  call: Promise<{ ok: true; value: T } | { ok: false; error: unknown } | undefined>,
): Promise<T> => {
  const r = await call;
  if (!r || !r.ok) throw new Error(JSON.stringify(r));
  return r.value;
};

/** The genuine Lane X rig, with the FROZEN #153 generation standing as CURRENT and its own catalogue digest. `later`: an independent foreign Production job due at that instant. */
async function rig(forward: boolean, target: number, later?: number) {
  const generation = forward ? WORKSHOP_GENERATION_4A2A_FORWARD : WORKSHOP_GENERATION_4A2A_DRAFT;
  let signed!: ReturnType<typeof signedWorkshopLaneX>;
  const keys = deterministicFixtureKeys(generateFixtureRunnerKeys().keyId);
  const h = await openWorkshop("glassbell", {
    ...(forward ? { laneXAdmission: fixtureMsEconomyForwardAdmission } : {}),
    fixedKeys: keys,
    currentGeneration: generation,
    historyRef: (id: string) => ({ historyId: id, catalogueSha256: generation.catalogueSha256 }),
    laneX(k) {
      signed = signedWorkshopLaneX(k, !forward);
      return signed.fixture;
    },
  });
  const proof = proofOf();
  const x = (gmWaitX("session-original-1", "1") as { x: string }).x;
  const pair = {
    historyId: h.admission.historyVerificationId!,
    catalogueSha256: generation.catalogueSha256,
  };
  const policy = {
    catalogueSha256: pair.catalogueSha256,
    historyVerificationId: pair.historyId,
    kernelRule,
  };
  const store = h.campaign.store;
  const clock = new GmWaitCustody(store, policy);
  const duty = store.listFacts().find((f) => WorkshopDutySchema.safeParse(f.value).success)!;
  const root = signed.authorize(workshopView(store), x, duty.key);
  const publisher = new WorkshopNoticeAdapter(store, pair, signed.fixture.noticeSource);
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
  await must(h.register.registerObject({ ...openingPublication("notice-object"), object }));
  if (later !== undefined) {
    // an INDEPENDENT job (own demand, reserve, Production operation and object), registered BEFORE any wait through the original route (as b3-lane-x does)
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
  return { h, signed, proof, x, pair, policy, store, clock, enrolment, object, duty, generation };
}
type Rig = Awaited<ReturnType<typeof rig>>;

/** x1: ordinary quiet seal at 200, reconcile, owner settlement (#153's `settled`), leaving x1's indexed notice entry */
async function settledX1(forward: boolean) {
  const r = await rig(forward, 200);
  await must(r.clock.sealOwn(r.x));
  await must(r.clock.reconcile(r.proof));
  const view = workshopView(r.store);
  const terminal = deriveNoticeSettlement(view, r.enrolment.key, false);
  if (terminal) await must1(r.clock.publishAftermath(r.proof, terminal));
  else
    await must1(
      Promise.resolve(
        r.clock.originalAftermath(r.proof, noticeSettlementReceipt(view, r.enrolment.key)!),
      ),
    );
  return r;
}

/** cold reopen, then x2's signed enrolment and marker; returns the reopened store and x2's enrolment */
async function toX2Marked(r: Rig, x2Target: number) {
  const before = r.store.head();
  await r.h.campaign.close();
  const reopened = await must(r.h.reopen());
  expect(reopened.store.head()).toEqual(before); // cold reopen of the settled history
  const store = reopened.store;
  const clock = new GmWaitCustody(store, r.policy);
  const root2 = r.signed.authorize(workshopView(store), X2, r.duty.key);
  const group = deriveNoticeEnrolment(
    workshopView(store),
    X2,
    r.duty.key,
    r.pair,
    r.signed.fixture.noticeSource,
  )!;
  expect(group).toBeDefined();
  const first = await must1(clock.publishNextEnrolment(proof2(), group));
  const enrolment2: any = store
    .listFacts()
    .find(
      (f) =>
        f.provenance.group_id === first.receipt.group_id &&
        WorkshopNoticeEnrolmentSchema.safeParse(f.value).success,
    )!;
  const stepEnrolment = allFacts(store);
  const marked: any = await clock.publishMarker({
    proof: proof2(),
    initialRequestSha256: root2,
    request: {
      cause: "fixture:addressed-notice",
      triggerRef: "fixture:request-2",
      target: T(x2Target),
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
  expect(marked.ok, JSON.stringify(marked)).toBe(true);
  return { reopened, store, clock, enrolment2, stepEnrolment, stepMarker: allFacts(store) };
}

const SEAL_REFUSAL = {
  code: "GM_WAIT_NOT_IN_STATE",
  message: "the due owner stages are incomplete",
};

describe("WAIT-4A.2b baseline regressions (OLD policy, frozen #153 generation pinned as CURRENT): A1 and A1q", () => {
  it("the frozen #153 generations recompute to the pair the pristine journals recorded (so what is pinned is the real old policy)", () => {
    for (const [name, gen] of [
      ["wait4a2a-draft-x2-open-600", WORKSHOP_GENERATION_4A2A_DRAFT],
      ["wait4a2a-forward-x2-open-600", WORKSHOP_GENERATION_4A2A_FORWARD],
    ] as const) {
      const meta = JSON.parse(
        readFileSync(
          join(process.cwd(), "tests/fixtures/f014b-original-policy/journals", name, "meta.json"),
          "utf8",
        ),
      );
      expect(gen.catalogueSha256).toBe(meta.catalogueSha256);
      expect(meta.catalogueSha256).toBe(
        "1dd0d3cd037383dc5964e0dbc4288acde002b80b4b7b5e79767c77c654976574",
      );
      expect(meta.historyVerificationId).toContain(
        "+WAIT-4A2A-NEXT-ENROLMENT-V1@2026-11-29T08:58:21.833Z",
      );
    }
  });

  it.each([
    [false, 600, "A1-forward-false-target-600.json"],
    [true, 600, "A1-forward-true-target-600.json"],
    [false, 250, "A1q-supplementary-quiet-x2-forward-false-target-250.json"],
    [true, 250, "A1q-supplementary-quiet-x2-forward-true-target-250.json"],
  ] as const)(
    "(forward=%s, x2 target=%s) x2 with NO own notice object: OPEN commits, the stage driver is UNRESOLVED, the seal is refused, and ALL state is byte-identical across the refused steps",
    async (forward, target, file) => {
      const ev = retained(file);
      const r = await settledX1(forward);
      try {
        const settledFacts = allFacts(r.store);
        expect(settledFacts).toBe(ev.steps[0].snapshot.allFactsSha256);
        const x2 = await toX2Marked(r, target);
        const { store, clock } = x2;
        expect(x2.stepEnrolment).toBe(ev.steps[2].snapshot.allFactsSha256);
        expect(x2.stepMarker).toBe(ev.steps[3].snapshot.allFactsSha256);
        // the schedule the baseline named: Health @300, the independent Production object @600, and x1's stale NOTICE object @600 (not 300)
        const index = (store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY)!.value as any).entries;
        expect(
          index.map((e: any) => [
            e.at.value,
            e.object_id.replace(
              /^(obj-health-glassbell|obj-production-request|obj-workshop-notice)-?.*/,
              "$1",
            ),
          ]),
        ).toEqual([
          [300, "obj-health-glassbell"],
          [600, "obj-production-request"],
          [600, "obj-workshop-notice"],
        ]);
        expect(index[2].object_id).toBe(r.object.object_id); // the STALE x1 notice entry
        expect(store.getFact(temporalObjectKey("obj-workshop-notice-" + X2))).toBeUndefined(); // x2 has no own object
        // OPEN commits (not refused): only the by-PC index and x2's authority move
        const headBeforeOpen = store.head().revision;
        const opened: any = await clock.open(proof2());
        expect(opened.ok, JSON.stringify(opened)).toBe(true);
        expect(opened.value.slot).toBe("ACTIVE");
        expect(opened.value.replayed).toBe(false);
        expect(store.head().revision).toBe(headBeforeOpen + 1);
        expect(allFacts(store)).toBe(ev.steps[4].snapshot.allFactsSha256);
        const afterOpen = allFacts(store);
        const factCount = store.listFacts().length;
        const clockBefore = clockAt(store);
        const reservationBefore = store.getFact(
          workshopReservationKey(store.head().campaign_id, r.h.source.pc.id),
        )!;
        // the trusted stage driver: a fail-closed non-result, never an error and never a write
        expect(await advanceWorkshopWaitStage(store, X2, r.signed.fixture.noticeSource)).toEqual({
          status: "UNRESOLVED",
        });
        expect(allFacts(store)).toBe(afterOpen);
        expect(allFacts(store)).toBe(ev.steps[5].snapshot.allFactsSha256);
        // x2's own seal: refused, exactly, with nothing written
        const sealed: any = await clock.sealOwn(X2);
        expect(sealed.ok).toBe(false);
        expect(sealed.error).toEqual(SEAL_REFUSAL);
        expect(allFacts(store)).toBe(afterOpen);
        expect(allFacts(store)).toBe(ev.steps[6].snapshot.allFactsSha256);
        expect(store.listFacts().length).toBe(factCount);
        expect(store.head().revision).toBe(headBeforeOpen + 1);
        // no clock advance, slot unchanged, the wait stays ACTIVE with no seal record of x2
        expect(clockAt(store)).toBe(clockBefore);
        expect(clockAt(store)).toBe(200);
        expect(
          store.getFact(workshopReservationKey(store.head().campaign_id, r.h.source.pc.id)),
        ).toEqual(reservationBefore);
        expect((reservationBefore.value as any).state.status).toBe("PENDING");
        expect(clock.status(r.h.source.pc.id).state).toBe("ACTIVE");
        expect(store.getFact(temporalTransactionKey(gmWaitTransactionId(X2)))).toBeUndefined();
        expect(store.getFact(temporalGmWaitByPcKey(r.h.source.pc.id))).toBeDefined();
        // the live outcomes equal the retained recorded outcomes
        expect(ev.open).toEqual({ ok: true, value: { slot: "ACTIVE", replayed: false } });
        expect(ev.stage).toEqual({ status: "UNRESOLVED" });
        expect(ev.seal).toEqual({ ok: false, error: SEAL_REFUSAL });
        await x2.reopened.close?.();
      } finally {
        await r.h.campaign.close().catch(() => undefined);
      }
    },
  );
});

describe("WAIT-4A.2b baseline regressions: A2 (the original-route registration refusal; NOT an executable stale-x1 crossing) and control C0", () => {
  it.each([[false], [true]] as const)(
    "(forward=%s) A2: the old-policy copied-x2 notice object CANNOT be registered through the original route once x1 has settled, and an unrelated object is refused identically",
    async (forward) => {
      const ev = retained(`A2-forward-${forward}.json`);
      const r = await settledX1(forward);
      try {
        const before = await r.store.head();
        await r.h.campaign.close();
        const reopened = await must(r.h.reopen());
        const store = reopened.store;
        const clock = new GmWaitCustody(store, r.policy);
        r.signed.authorize(workshopView(store), X2, r.duty.key);
        const group = deriveNoticeEnrolment(
          workshopView(store),
          X2,
          r.duty.key,
          r.pair,
          r.signed.fixture.noticeSource,
        )!;
        const first = await must1(clock.publishNextEnrolment(proof2(), group));
        const enrolment2: any = store
          .listFacts()
          .find(
            (f) =>
              f.provenance.group_id === first.receipt.group_id &&
              WorkshopNoticeEnrolmentSchema.safeParse(f.value).success,
          )!;
        void before;
        const object2: any = workshopNoticeTemporalObject(
          enrolment2,
          store.getFact(r.h.charterInput.production_operation)!,
        );
        expect(object2).toBeDefined(); // the object IS derivable after x1 settles...
        expect(object2.object_id).toBe("obj-workshop-notice-" + X2);
        expect(object2.next_boundary.at.value).toBe(600);
        const route = new TemporalCoordinator(store, new StageProviderRegistry()); // ...but the ORIGINAL registration route (b3-opening.ts) refuses it
        const facts = allFacts(store);
        const refused: any = await route.registerObject({
          ...openingPublication("notice-object-x2"),
          object: object2,
        });
        expect(refused.ok).toBe(false);
        expect(refused.error.code).toBe("KEY_NOT_ADMITTED");
        expect(refused.error.details.reason).toBe("GM_WAIT_STAGE_CLAIM_UNSOURCED");
        // the claim is x1's seal group: the registration reads the clock, whose last writer is x1's seal
        expect(refused.error.details.claim).toBe("dependency transaction-group:gm-wait:" + r.x);
        expect(store.getFact(TEMPORAL_STATE_KEY)!.provenance.group_id).toBe(
          "transaction-group:gm-wait:" + r.x,
        );
        expect(allFacts(store)).toBe(facts);
        expect(store.getFact(temporalObjectKey(object2.object_id))).toBeUndefined();
        // GENERIC, not x2-specific: an unrelated synthetic object is refused identically
        const probe: any = structuredClone(r.object);
        probe.object_id = "obj-probe-unrelated-after-settlement";
        probe.owning_ref = { ...probe.owning_ref, process_id: "probe/unrelated" };
        probe.next_boundary = { ...probe.next_boundary, boundary_id: "probe-boundary-unrelated" };
        probe.dependencies = [];
        const probed: any = await route.registerObject({
          ...openingPublication("probe-unrelated"),
          object: probe,
        });
        expect(probed.ok).toBe(false);
        expect(probed.error.code).toBe("KEY_NOT_ADMITTED");
        expect(probed.error.details.reason).toBe("GM_WAIT_STAGE_CLAIM_UNSOURCED");
        expect(allFacts(store)).toBe(facts);
        // the retained recorded outcome is the same refusal
        expect(ev.registration.ok).toBe(false);
        expect(ev.registration.error.code).toBe("KEY_NOT_ADMITTED");
        expect(ev.registration.error.details.reason).toBe("GM_WAIT_STAGE_CLAIM_UNSOURCED");
        await reopened.close?.();
      } finally {
        await r.h.campaign.close().catch(() => undefined);
      }
    },
  );

  it.each([[false], [true]] as const)(
    "(forward=%s) C0 control: a fresh first wait with its own object stages Health, Production, World-State acceptance, Economy and the occurrence, and seals TARGET_REACHED",
    async (forward) => {
      const ev = retained(`C0-forward-${forward}.json`);
      const r = await rig(forward, 600);
      try {
        const ops: string[] = [];
        for (let n = 0; n < 8; n++) {
          const s: any = await advanceWorkshopWaitStage(
            r.store,
            r.x,
            r.signed.fixture.noticeSource,
          );
          if (s.status !== "STAGE") {
            expect(s.status).toBe("READY_TO_SEAL");
            break;
          }
          expect(s.result.ok).toBe(true);
          ops.push(s.stage.owner_operation.operation);
        }
        expect(ops).toEqual([
          "health-retire-glassbell-condition",
          "production-complete-operation",
          "world-state-accept-fallback-durable",
          "economy-record-realized-access",
          "world-state-occur-addressed-notice",
        ]);
        expect(ops).toEqual(
          ev.stages.filter((s: any) => s.status === "STAGE").map((s: any) => s.operation),
        );
        const sealed: any = await r.clock.sealOwn(r.x);
        expect(sealed.ok).toBe(true);
        const record: any = r.store.getFact(
          temporalTransactionKey(gmWaitTransactionId(r.x)),
        )!.value;
        expect(record.outcome.stop_reason).toBe("TARGET_REACHED");
        expect(record.stages).toHaveLength(5);
        expect(record.boundaries_crossed).toHaveLength(3);
        expect(ev.sealRecord).toEqual({
          stop_reason: "TARGET_REACHED",
          stages: 5,
          boundaries_crossed: 3,
        });
      } finally {
        await r.h.campaign.close().catch(() => undefined);
      }
    },
  );
});

describe("WAIT-4A.2b baseline regressions: N-1 (a lawful foreign due Production cue against the OPEN X; single-PC fixture, multi-PC UNRUN)", () => {
  it.each([[false], [true]] as const)(
    "(forward=%s) Health work is credited; the foreign Production completion is refused at admission; the seal is refused; nothing else moves",
    async (forward) => {
      const ev = retained(`N1-forward-${forward}.json`);
      const r = await rig(forward, 900, 450);
      try {
        const { store } = r;
        const foreign = store
          .listFacts()
          .filter((f) => f.key.includes("independent-bracket"))
          .map((f) => f.key);
        expect(foreign.length).toBe(6);
        const watched = [
          ...foreign,
          r.h.charterInput.production_operation,
          workshopReservationKey(store.head().campaign_id, r.h.source.pc.id),
          TEMPORAL_STATE_KEY,
          TEMPORAL_BOUNDARY_INDEX_KEY,
          r.enrolment.key,
          temporalObjectKey(r.object.object_id),
        ];
        const snap = () =>
          watched.map((k) => [
            k,
            store.getFact(k)?.version,
            sha256Canonical(store.getFact(k)?.value ?? null),
          ]);
        const before = snap();
        const revBefore = store.head().revision;
        expect(clockAt(store)).toBe(0);
        // capture every group the driver commits (pass-through; nothing altered)
        const commits: any[] = [];
        const original = store.commit.bind(store);
        const spy = vi.spyOn(store, "commit").mockImplementation(async (g: any) => {
          const res: any = await original(g);
          commits.push({ group: g, ok: res.ok, error: res.ok ? undefined : res.error });
          return res;
        });
        const driven: any[] = [];
        try {
          for (let n = 0; n < 8; n++) {
            const s: any = await advanceWorkshopWaitStage(
              store,
              r.x,
              r.signed.fixture.noticeSource,
            );
            driven.push(s);
            if (s.status !== "STAGE" || !s.result.ok) break;
          }
        } finally {
          spy.mockRestore();
        }
        // exactly two stages attempted: the supported Health credit, then the unsupported foreign Production completion
        expect(
          driven.map((s) => [s.status, s.stage.owner_operation.operation, s.result.ok]),
        ).toEqual([
          ["STAGE", "health-retire-glassbell-condition", true],
          ["STAGE", "production-complete-operation", false],
        ]);
        expect(driven[1].result.error.code).toBe("KEY_NOT_ADMITTED");
        expect(driven[1].result.error.details.reason).toBe("GM_WAIT_STAGE_CLAIM_UNSOURCED");
        expect(store.head().revision).toBe(revBefore + 1); // only the Health credit committed
        const refused = commits.find((c) => !c.ok)!;
        expect(refused.group.writes.map((w: any) => w.key)).toContain(
          "production/completion/request:independent-bracket-job",
        );
        // no owner verifier qualifies the refused group
        const admission: any = workshopLaneXAdmission(
          r.h.profile,
          r.signed.fixture,
          r.pair,
          forward ? "ECONOMY_REALIZED_ACCESS_FORWARD" : undefined,
        );
        const state: any = store.canonicalState!();
        expect(admission.ownerVerifiers.filter((v: any) => v.verify(refused.group, state))).toEqual(
          [],
        );
        // everything watched is unchanged, the clock has not moved past the unsupported work
        expect(snap()).toEqual(before);
        expect(clockAt(store)).toBe(0);
        // the seal is refused, the wait stays ACTIVE, no seal record, no write
        const factsBefore = allFacts(store);
        const sealed: any = await r.clock.sealOwn(r.x);
        expect(sealed.ok).toBe(false);
        expect(sealed.error).toEqual(SEAL_REFUSAL);
        expect(r.clock.status(r.h.source.pc.id).state).toBe("ACTIVE");
        expect(store.getFact(temporalTransactionKey(gmWaitTransactionId(r.x)))).toBeUndefined();
        expect(allFacts(store)).toBe(factsBefore);
        // both existing cue-binding branches, per due object, in the real fixture state: branch A is false for EVERY object (an observation about this fixture,
        // not a proof about all objects); branch B is true only for the enrolled Production object. The foreign object satisfies neither.
        const cue = (WorkshopNoticeEnrolmentSchema.parse(r.enrolment.value) as any).binding
          .cue_operation.key;
        const rows = (state.facts.get(TEMPORAL_BOUNDARY_INDEX_KEY).value as any).entries.map(
          (e: any) => {
            const o: any = state.facts.get(temporalObjectKey(e.object_id))?.value;
            return [
              e.at.value,
              e.object_id.replace(
                /(obj-health-glassbell|obj-production-request:independent-bracket-job|obj-production-request:b3-qualification-bracket-job|obj-workshop-notice).*/,
                "$1",
              ),
              o?.owning_ref?.process_id === cue,
              (o?.dependencies ?? []).some((d: any) =>
                d.reads.some((rd: any) => rd.source.fact_key === cue),
              ),
            ];
          },
        );
        expect(rows).toEqual([
          [300, "obj-health-glassbell", false, false],
          [450, "obj-production-request:independent-bracket-job", false, false],
          [600, "obj-production-request:b3-qualification-bracket-job", false, true],
          [600, "obj-workshop-notice", false, false],
        ]);
        // the live outcomes equal the retained recorded outcomes
        expect(ev.driven.map((d: any) => [d.status, d.operation, d.commit.ok])).toEqual([
          ["STAGE", "health-retire-glassbell-condition", true],
          ["STAGE", "production-complete-operation", false],
        ]);
        expect(ev.sealAfterRefusal).toEqual({ ok: false, error: SEAL_REFUSAL });
        expect(ev.before.watched).toEqual(ev.afterRefusal.watched);
        expect(ev.refusedGroup.ownerVerifiersThatQualifyIt).toEqual([]);
        expect(ev.multiPcFixture).toMatch(/UNRUN/);
      } finally {
        await r.h.campaign.close().catch(() => undefined);
      }
    },
  );
});
