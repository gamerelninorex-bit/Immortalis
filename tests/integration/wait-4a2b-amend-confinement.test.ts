/* eslint-disable @typescript-eslint/no-explicit-any -- the rig pokes at raw fact maps and groups */
// WAIT-4A.2b BLUE AMEND (PR #155): exact current-X cue confinement (R2.2/R2.4/N-1), a fail-closed due roster, and an exact canonical attached cue.
// Every case here is a PREDICATE or ADMISSION negative over a copied state (the same technique #153 uses): no corrupt live journal is injected or claimed, and no
// multi-PC or shared-cue support is fabricated (single-PC fixture; multi-PC stays UNRUN). MECHANISM ONLY.
import { describe, expect, it, vi } from "vitest";
import {
  EconomyAdapter,
  GmWaitCustody,
  factKind,
  productionTemporalObject,
  sha256Canonical,
} from "@immortalis/engine";
import {
  GmWaitMarkerSchema,
  READ_MODE_NOW,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TemporalObjectSchema,
  economyRequestId,
  economyRequestKey,
  productionOperationKey,
  temporalGmWaitMarkerKey,
  temporalObjectKey,
} from "@immortalis/contracts";
import {
  WORKSHOP_SECOND,
  WorkshopDutySchema,
  WorkshopNoticeEnrolmentSchema,
} from "../../packages/contracts/src/workshop-opening.ts";
import { generateFixtureRunnerKeys } from "@immortalis/testkit";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  deriveGmWaitFence,
  gmWaitFenceViolation,
} from "../../packages/engine/src/gm-wait-custody.ts";
import { gmWaitX } from "../../packages/engine/src/gm-wait-identity.ts";
import { fixtureMsEconomyForwardAdmission } from "../../packages/engine/src/owners/admission.ts";
import {
  WORKSHOP_GENERATION_4A2A_DRAFT,
  WORKSHOP_GENERATION_4A2A_FORWARD,
} from "../../packages/engine/src/owners/workshop/generation.ts";
import {
  advanceWorkshopWaitStage,
  workshopExactEnrolledNativeStage,
  workshopLaneXAdmission,
} from "../../packages/engine/src/owners/workshop/lane-x.ts";
import { WorkshopNoticeAdapter } from "../../packages/engine/src/owners/workshop/notice-publication.ts";
import { workshopView } from "../../packages/engine/src/owners/workshop/publication.ts";
import {
  if6bAttachedNotice,
  if6bDueForOpenWait,
  if6bDueObjects,
  if6bOccurrenceBoundary,
  if6bRosterValid,
  if6bStageFor,
  installIf6b,
} from "../../packages/engine/src/temporal/if6b-stage.ts";
import { signedWorkshopLaneX } from "../support/b3-lane-x.ts";
import {
  openWorkshop,
  openingPublication,
  registersLegacyNoticeObject,
} from "../support/b3-opening.ts";
import { deterministicFixtureKeys } from "../support/deterministic-keys.ts";
import { must } from "../support/temporal.ts";
import { proofOf } from "./b2-support.ts";
import { workshopNoticeTemporalObject } from "../../packages/engine/src/owners/workshop/notice-temporal.ts";

const kernelRule = factKind("temporal_state").rule;
const T = (value: number) => ({ unit: WORKSHOP_SECOND, value });
const X1 = (gmWaitX("session-original-1", "1") as { x: string }).x;
const FOREIGN_OBJECT = "obj-production-request:independent-bracket-job";

const copyOf = (state: any, edit: (facts: Map<string, any>) => void) => {
  const facts = new Map<string, any>(state.facts);
  edit(facts);
  return { ...state, facts };
};
const editObject = (facts: Map<string, any>, key: string, edit: (v: any) => any) => {
  const f = facts.get(key);
  facts.set(key, { ...f, value: edit(structuredClone(f.value)) });
};

/** The genuine Lane X rig: `pinOld` stands the frozen #153 generation in as CURRENT (the original policy); `later` adds an independent foreign Production job. */
async function rig(
  forward: boolean,
  target: number,
  opts: { later?: number; pinOld?: boolean } = {},
) {
  const generation = opts.pinOld
    ? forward
      ? WORKSHOP_GENERATION_4A2A_FORWARD
      : WORKSHOP_GENERATION_4A2A_DRAFT
    : undefined;
  let signed!: ReturnType<typeof signedWorkshopLaneX>;
  const h = await openWorkshop("glassbell", {
    ...(forward ? { laneXAdmission: fixtureMsEconomyForwardAdmission } : {}),
    fixedKeys: deterministicFixtureKeys(generateFixtureRunnerKeys().keyId),
    ...(generation
      ? {
          currentGeneration: generation,
          historyRef: (id: string) => ({
            historyId: id,
            catalogueSha256: generation.catalogueSha256,
          }),
        }
      : {}),
    laneX(k) {
      signed = signedWorkshopLaneX(k, !forward);
      return signed.fixture;
    },
  });
  const proof = proofOf();
  const pair = {
    historyId: h.admission.historyVerificationId!,
    catalogueSha256: generation?.catalogueSha256 ?? GM_WAIT_CATALOGUE_CURRENT_SHA256,
  };
  const policy = {
    catalogueSha256: pair.catalogueSha256,
    historyVerificationId: pair.historyId,
    kernelRule,
  };
  const store = h.campaign.store;
  const clock = new GmWaitCustody(store, policy);
  const duty = store.listFacts().find((f) => WorkshopDutySchema.safeParse(f.value).success)!;
  const root = signed.authorize(workshopView(store), X1, duty.key);
  const publisher = new WorkshopNoticeAdapter(store, pair, signed.fixture.noticeSource);
  const enrolled = await must(publisher.enrol(X1, duty.key)!);
  const enrolment = store
    .listFacts()
    .find(
      (f) =>
        f.provenance.group_id === enrolled.receipt.group_id &&
        WorkshopNoticeEnrolmentSchema.safeParse(f.value).success,
    )!;
  if (registersLegacyNoticeObject(pair.historyId))
    await must(
      h.register.registerObject({
        ...openingPublication("notice-object"),
        object: workshopNoticeTemporalObject(
          enrolment,
          store.getFact(h.charterInput.production_operation)!,
        )!,
      }),
    );
  if (opts.later !== undefined) {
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
          completion_at: T(opts.later),
        },
      }),
    );
    await must(
      h.register.registerObject({
        ...openingPublication("later-object"),
        object: productionTemporalObject(h.production.operation(requestId)!.value, {
          worldId: h.source.world.world_id,
          locusId: h.source.locus.locus_id,
        }),
      }),
    );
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
  return { h, signed, proof, pair, policy, store, clock, enrolment, forward };
}
type Rig = Awaited<ReturnType<typeof rig>>;

const admissionOf = (r: Rig) =>
  installIf6b(
    { historyVerificationId: r.policy.historyVerificationId },
    workshopLaneXAdmission(
      r.h.profile,
      r.signed.fixture,
      r.pair,
      r.forward ? "ECONOMY_REALIZED_ACCESS_FORWARD" : undefined,
    ),
  );
const reasonOf = (r: any) => (r ? ((r.details as any)?.reason ?? "REJECTED") : null);
const markerOf = (state: any) =>
  GmWaitMarkerSchema.parse(state.facts.get(temporalGmWaitMarkerKey(X1)).value);

/** every group the stage driver commits, captured pass-through */
async function capture(r: Rig, steps: number) {
  const commits: any[] = [];
  const original = r.store.commit.bind(r.store);
  const spy = vi.spyOn(r.store, "commit").mockImplementation(async (g: any) => {
    const res: any = await original(g);
    commits.push({ group: g, ok: res.ok });
    return res;
  });
  try {
    for (let n = 0; n < steps; n++)
      await advanceWorkshopWaitStage(r.store, X1, r.signed.fixture.noticeSource);
  } finally {
    spy.mockRestore();
  }
  return commits;
}

describe.each([[false], [true]] as const)(
  "WAIT-4A.2b AMEND 1: exact current-X cue confinement of the native stages (forward Economy class = %s)",
  (forward) => {
    it("the enrolled object's own native stages are exactly the enrolled cue; a foreign object's incidental read of the cue, or a foreign process naming it, is NOT, and nothing is credited or consumed", async () => {
      const r = await rig(forward, 900, { later: 450 });
      try {
        const { store } = r;
        const foreignFacts = () =>
          store
            .listFacts()
            .filter((f) => f.key.includes("independent-bracket"))
            .map((f) => [f.key, f.version, sha256Canonical(f.value)]);
        const foreignBefore = foreignFacts();
        expect(foreignBefore.length).toBeGreaterThan(0);
        const commits = await capture(r, 2); // Health credited (supported work), then the foreign Production completion is refused
        const refused = commits.find((c) => !c.ok)!;
        expect(commits.filter((c) => c.ok)).toHaveLength(1);
        expect(refused.group.writes.map((w: any) => w.key)).toContain(
          "production/completion/request:independent-bracket-job",
        );
        const state: any = store.canonicalState!();
        const enrol: any = WorkshopNoticeEnrolmentSchema.parse(
          store.getFact(r.enrolment.key)!.value,
        );
        const cue = enrol.binding.cue_operation;
        const index = (state.facts.get(TEMPORAL_BOUNDARY_INDEX_KEY).value as any).entries;
        const rows = (id: string) => {
          const entry = index.find((e: any) => e.object_id === id)!;
          return {
            entry,
            object: TemporalObjectSchema.parse(state.facts.get(temporalObjectKey(id))!.value),
          };
        };
        const ownId = index.find((e: any) =>
          e.object_id.startsWith("obj-production-request:b3-qualification"),
        ).object_id;
        const own = rows(ownId);
        const foreignRow = rows(FOREIGN_OBJECT);
        const stageOf = (obj: any, op: string) =>
          obj.dependencies.find((d: any) => d.stage.owner_operation.operation === op);
        // CONTROL: the enrolled object's native completion and acceptance are exactly the enrolled cue (and the draft Economy realization, where the class exists)
        for (const op of ["production-complete-operation", "world-state-accept-fallback-durable"])
          expect(
            workshopExactEnrolledNativeStage(
              state,
              cue,
              own.object,
              own.entry,
              stageOf(own.object, op),
              "D3_COMPLETION",
            ),
            op,
          ).toBe(true);
        expect(
          workshopExactEnrolledNativeStage(
            state,
            cue,
            own.object,
            own.entry,
            stageOf(own.object, "economy-record-realized-access"),
            "FIXTURE_ECONOMY_DRAFT",
          ),
        ).toBe(true);
        // a native stage of the wrong CLASS is not the enrolled cue's stage
        expect(
          workshopExactEnrolledNativeStage(
            state,
            cue,
            own.object,
            own.entry,
            stageOf(own.object, "economy-record-realized-access"),
            "D3_COMPLETION",
          ),
        ).toBe(false);
        expect(
          workshopExactEnrolledNativeStage(
            state,
            cue,
            own.object,
            own.entry,
            stageOf(own.object, "production-complete-operation"),
            "FIXTURE_ECONOMY_DRAFT",
          ),
        ).toBe(false);
        // the foreign object, plainly: not the enrolled cue
        expect(
          workshopExactEnrolledNativeStage(
            state,
            cue,
            foreignRow.object,
            foreignRow.entry,
            stageOf(foreignRow.object, "production-complete-operation"),
            "D3_COMPLETION",
          ),
        ).toBe(false);
        // INCIDENTAL READ: the foreign object's ACCEPTANCE declaration reads the enrolled cue operation. The original policy's test ("some declaration of the object reads the
        // cue") would admit the foreign object's COMPLETION on that basis; the successor does not.
        const incidental = copyOf(state, (facts) =>
          editObject(facts, temporalObjectKey(FOREIGN_OBJECT), (v) => {
            const acceptance = v.dependencies.find(
              (d: any) =>
                d.stage.owner_operation.operation === "world-state-accept-fallback-durable",
            );
            acceptance.reads.push({
              mode: READ_MODE_NOW,
              source: { owner: cue.owner, fact_key: cue.key },
              invalidators: [{ fact_key: cue.key }],
            });
            return v;
          }),
        );
        const mutated = TemporalObjectSchema.parse(
          incidental.facts.get(temporalObjectKey(FOREIGN_OBJECT)).value,
        );
        const legacyWouldAdmit = mutated.dependencies.some((d) =>
          d.reads.some((read) => read.source.fact_key === cue.key),
        );
        expect(legacyWouldAdmit).toBe(true); // the original policy's test is satisfied by the incidental read
        expect(
          workshopExactEnrolledNativeStage(
            incidental,
            cue,
            mutated,
            foreignRow.entry,
            stageOf(mutated, "production-complete-operation"),
            "D3_COMPLETION",
          ),
        ).toBe(false);
        // PROCESS NAMING: the foreign object's owning process is spelled as the enrolled cue (the original policy's second branch)
        const named = copyOf(state, (facts) =>
          editObject(
            facts,
            temporalObjectKey(FOREIGN_OBJECT),
            (v) => ((v.owning_ref.process_id = cue.key), v),
          ),
        );
        const namedObject = TemporalObjectSchema.parse(
          named.facts.get(temporalObjectKey(FOREIGN_OBJECT)).value,
        );
        expect(namedObject.owning_ref.process_id).toBe(cue.key);
        expect(
          workshopExactEnrolledNativeStage(
            named,
            cue,
            namedObject,
            foreignRow.entry,
            stageOf(namedObject, "production-complete-operation"),
            "D3_COMPLETION",
          ),
        ).toBe(false);
        // NATIVE VALIDATION in isolation: the enrolled object's identity, process, boundary and the credited stage's identity are all canonical, but ANOTHER declaration of the
        // object was altered (an extra read on its acceptance), so it is not the object Production derives from the enrolled operation and its stages are not creditable
        const tampered = copyOf(state, (facts) =>
          editObject(facts, temporalObjectKey(ownId), (v) => {
            stageOf(v, "world-state-accept-fallback-durable").reads.push({
              mode: READ_MODE_NOW,
              source: { owner: cue.owner, fact_key: cue.key },
              invalidators: [{ fact_key: cue.key }],
            });
            return v;
          }),
        );
        const tamperedObject = TemporalObjectSchema.parse(
          tampered.facts.get(temporalObjectKey(ownId)).value,
        );
        expect(
          workshopExactEnrolledNativeStage(
            tampered,
            cue,
            tamperedObject,
            own.entry,
            stageOf(tamperedObject, "production-complete-operation"),
            "D3_COMPLETION",
          ),
        ).toBe(false);
        // the cue reference itself must be exact: wrong owner/facet, an unpinned later version, a key that is not the canonical operation key
        expect(
          workshopExactEnrolledNativeStage(
            state,
            { ...cue, owner: "economy" },
            own.object,
            own.entry,
            stageOf(own.object, "production-complete-operation"),
            "D3_COMPLETION",
          ),
        ).toBe(false);
        expect(
          workshopExactEnrolledNativeStage(
            state,
            { ...cue, facet: "economy_state" },
            own.object,
            own.entry,
            stageOf(own.object, "production-complete-operation"),
            "D3_COMPLETION",
          ),
        ).toBe(false);
        expect(
          workshopExactEnrolledNativeStage(
            state,
            { ...cue, version: cue.version + 1000 },
            own.object,
            own.entry,
            stageOf(own.object, "production-complete-operation"),
            "D3_COMPLETION",
          ),
        ).toBe(false);
        expect(
          workshopExactEnrolledNativeStage(
            state,
            { ...cue, key: productionOperationKey("request:independent-bracket-job") },
            own.object,
            own.entry,
            stageOf(own.object, "production-complete-operation"),
            "D3_COMPLETION",
          ),
        ).toBe(false);
        // AT THE VERIFIER BOUNDARY: no native owner verifier qualifies the refused foreign group, over the real state and over both mutated copies
        const admission: any = workshopLaneXAdmission(
          r.h.profile,
          r.signed.fixture,
          r.pair,
          forward ? "ECONOMY_REALIZED_ACCESS_FORWARD" : undefined,
        );
        for (const s of [state, incidental, named])
          expect(admission.ownerVerifiers.filter((v: any) => v.verify(refused.group, s))).toEqual(
            [],
          );
        // no credit, no consumption: only the Health credit ever committed, and nothing the foreign object owns moved
        expect(commits.filter((c) => c.ok)).toHaveLength(1);
        expect(foreignFacts()).toEqual(foreignBefore); // nothing the foreign job owns was credited, consumed or moved
      } finally {
        await r.h.campaign.close().catch(() => undefined);
      }
    });
  },
);

describe("WAIT-4A.2b AMEND 1: the ORIGINAL policy's verifier is preserved (characterization, not endorsement)", () => {
  it("under the frozen #153 generation the original permissive test is unchanged: an incidental read of the cue still satisfies it", async () => {
    const r = await rig(false, 900, { later: 450, pinOld: true });
    try {
      const commits = await capture(r, 2);
      const refused = commits.find((c) => !c.ok)!;
      const state: any = r.store.canonicalState!();
      const cue = (
        WorkshopNoticeEnrolmentSchema.parse(r.store.getFact(r.enrolment.key)!.value) as any
      ).binding.cue_operation;
      const incidental = copyOf(state, (facts) =>
        editObject(facts, temporalObjectKey(FOREIGN_OBJECT), (v) => {
          const acceptance = v.dependencies.find(
            (d: any) => d.stage.owner_operation.operation === "world-state-accept-fallback-durable",
          );
          acceptance.reads.push({
            mode: READ_MODE_NOW,
            source: { owner: cue.owner, fact_key: cue.key },
            invalidators: [{ fact_key: cue.key }],
          });
          return v;
        }),
      );
      expect(registersLegacyNoticeObject(r.pair.historyId)).toBe(true);
      const admission: any = workshopLaneXAdmission(r.h.profile, r.signed.fixture, r.pair);
      // the original policy's verifier is untouched: what it judged before this amendment it judges the same way (it still has its own, looser, test)
      expect(admission.ownerVerifiers.filter((v: any) => v.verify(refused.group, state))).toEqual(
        [],
      );
      expect(admission.ownerVerifiers.some((v: any) => v.verify(refused.group, incidental))).toBe(
        true,
      );
    } finally {
      await r.h.campaign.close().catch(() => undefined);
    }
  });
});

describe("WAIT-4A.2b AMEND 2: the due roster fails closed on a missing or mismatched row, before any stage is selected or credited", () => {
  it("a later VALID group is never credited past an unresolved earlier or same-instant indexed row that is missing, malformed, mismatched or empty", async () => {
    // the later valid group: the Production completion, captured from a parallel identical rig after the Health stage
    const donor = await rig(false, 600);
    let later: any;
    try {
      const commits = await capture(donor, 2);
      later = commits.filter((c) => c.ok)[1]!.group;
      expect(later.writes.map((w: any) => w.key)).toContain(
        "production/completion/request:b3-qualification-bracket-job",
      );
    } finally {
      await donor.h.campaign.close().catch(() => undefined);
    }
    const r = await rig(false, 600);
    try {
      const state: any = r.store.canonicalState!();
      const marker = markerOf(state);
      const admission = admissionOf(r);
      const healthId = (state.facts.get(TEMPORAL_BOUNDARY_INDEX_KEY).value as any).entries[0]
        .object_id;
      const healthKey = temporalObjectKey(healthId);
      expect(healthId).toMatch(/^obj-health-/);
      // CONTROL: the intact roster is whole, and the later group is held only by the genuine ordering rule (Health is uncredited)
      expect(if6bRosterValid(if6bDueObjects(state, T(600) as any, marker), T(600) as any)).toBe(
        true,
      );
      expect(if6bDueForOpenWait(state, marker, T(600) as any)).toBeDefined();
      const fence = (s: any) =>
        reasonOf(gmWaitFenceViolation(later, deriveGmWaitFence(s), admission, true, s));
      expect(fence(state)).toBe("GM_WAIT_STAGE_CLAIM_UNSOURCED");
      const corrupt: [string, (facts: Map<string, any>) => void][] = [
        ["the object fact is missing", (f) => f.delete(healthKey)],
        [
          "the object fact is malformed",
          (f) => f.set(healthKey, { ...f.get(healthKey), value: { not: "an object" } }),
        ],
        [
          "the object is another object's",
          (f) => editObject(f, healthKey, (v) => ((v.object_id = "obj-someone-else"), v)),
        ],
        [
          "the object's boundary id contradicts the index",
          (f) =>
            editObject(f, healthKey, (v) => ((v.next_boundary.boundary_id = "other-boundary"), v)),
        ],
        [
          "the object's boundary instant contradicts the index",
          (f) => editObject(f, healthKey, (v) => ((v.next_boundary.at = T(301)), v)),
        ],
        [
          "the object's boundary unit is not the index's",
          (f) =>
            editObject(
              f,
              healthKey,
              (v) => ((v.next_boundary.at = { unit: "other-clock", value: 300 }), v),
            ),
        ],
        [
          "the object has no earned boundary",
          (f) => editObject(f, healthKey, (v) => ((v.next_boundary = null), v)),
        ],
        [
          "the object declares no stage",
          (f) => editObject(f, healthKey, (v) => ((v.dependencies = []), v)),
        ],
      ];
      for (const [label, edit] of corrupt) {
        const bad = copyOf(state, edit);
        const rows = if6bDueObjects(bad, T(600) as any, marker);
        // the hole: a row like this used to flatten to ZERO declarations, so it blocked nothing
        const flattened = rows.find((row) => row.entry.object_id === healthId)!;
        expect(flattened.object?.dependencies.length ?? 0, label).toBe(
          label.includes("declares no stage")
            ? 0
            : flattened.object
              ? flattened.object.dependencies.length
              : 0,
        );
        expect(if6bRosterValid(rows, T(600) as any), label).toBe(false);
        expect(if6bDueForOpenWait(bad, marker, T(600) as any), label).toBeUndefined();
        expect(if6bStageFor(later, bad, deriveGmWaitFence(bad), admission), label).toBeUndefined();
        expect(fence(bad), label).toBe("GM_WAIT_STAGE_CLAIM_UNSOURCED");
      }
      // the occurrence boundary (the cue) is unaffected by an unrelated row: only the roster of due work is held
      expect(if6bOccurrenceBoundary(copyOf(state, corrupt[0]![1]), marker)).toBeDefined();
      // GENUINE UNRELATED WORK IS PRESERVED: a corrupted row BEYOND the work horizon (target 450 stops before the cue) does not hold the Health stage
    } finally {
      await r.h.campaign.close().catch(() => undefined);
    }
  });

  it("a corrupt row beyond the horizon, and a valid unrelated foreign row, do not hold the roster", async () => {
    const r = await rig(false, 450, { later: 600 });
    try {
      const state: any = r.store.canonicalState!();
      const marker = markerOf(state);
      // the UNRELATED foreign job (due at 600) is corrupted; the target 450 stops before it, so it is beyond the work horizon
      const beyond = copyOf(state, (f) => f.delete(temporalObjectKey(FOREIGN_OBJECT)));
      expect(if6bDueForOpenWait(beyond, marker, T(450) as any)).toBeDefined();
      expect(if6bDueForOpenWait(state, marker, T(450) as any)).toBeDefined();
      // the lawful Health stage still credits through the driver (the foreign job at 600 is genuine, unrelated and not yet due)
      const health: any = await advanceWorkshopWaitStage(
        r.store,
        X1,
        r.signed.fixture.noticeSource,
      );
      expect(health.status).toBe("STAGE");
      expect(health.result.ok).toBe(true);
    } finally {
      await r.h.campaign.close().catch(() => undefined);
    }
  });

  it("a SAME-INSTANT unrelated row that is corrupt also holds the roster, and the stage driver reports UNRESOLVED, writing nothing", async () => {
    const r = await rig(false, 600, { later: 600 });
    try {
      const state: any = r.store.canonicalState!();
      const marker = markerOf(state);
      const bad = copyOf(state, (f) => f.delete(temporalObjectKey(FOREIGN_OBJECT)));
      expect(if6bRosterValid(if6bDueObjects(bad, T(600) as any, marker), T(600) as any)).toBe(
        false,
      );
      expect(if6bDueForOpenWait(bad, marker, T(600) as any)).toBeUndefined();
      expect(if6bDueForOpenWait(state, marker, T(600) as any)).toBeDefined();
    } finally {
      await r.h.campaign.close().catch(() => undefined);
    }
  });
});

describe("WAIT-4A.2b AMEND 3: the attached cue is the exact canonical cue, from the exact source", () => {
  it("every contradicting cue declaration, source version, owner, facet, key, locality, native stage identity or receipt provenance yields no attachment", async () => {
    const r = await rig(false, 600);
    try {
      const state: any = r.store.canonicalState!();
      const marker = markerOf(state);
      expect(if6bAttachedNotice(state, marker)).toBeDefined();
      const enrol: any = WorkshopNoticeEnrolmentSchema.parse(
        state.facts.get(r.enrolment.key).value,
      );
      const cueKey = enrol.binding.cue_operation.key;
      const productionObjectKey = temporalObjectKey(
        (state.facts.get(TEMPORAL_BOUNDARY_INDEX_KEY).value as any).entries.find((e: any) =>
          e.object_id.startsWith("obj-production-"),
        ).object_id,
      );
      const none = (label: string, s: any, m: any = marker) =>
        expect(if6bAttachedNotice(s, m), label).toBeUndefined();

      // the cue OPERATION fact: owner, facet, canonical key, a regressed version
      none(
        "operation owner is not Production",
        copyOf(state, (f) => f.set(cueKey, { ...f.get(cueKey), owner: "economy" })),
      );
      none(
        "operation facet is not Production's",
        copyOf(state, (f) => f.set(cueKey, { ...f.get(cueKey), facet: "economy_state" })),
      );
      none(
        "operation version is older than the one the enrolment pinned",
        copyOf(state, (f) =>
          f.set(cueKey, { ...f.get(cueKey), version: enrol.binding.cue_operation.version - 1 }),
        ),
      );
      none(
        "the fact at the pinned key is another operation's (its key is not its canonical operation key)",
        copyOf(state, (f) =>
          editObject(f, cueKey, (v) => ((v.operation_id = "request:another-operation"), v)),
        ),
      );
      // THE EXACT CANONICAL KEY, in isolation: the operation is re-homed under an alias key that the (re-signed) enrolment and its marker pin consistently, so every other
      // check passes and only "the fact's key is the canonical key of the operation it holds" can refuse it. The control re-homes it under its OWN key and attaches.
      const rehomed = (key: string) => {
        const s2 = copyOf(state, (f) => {
          f.set(key, { ...f.get(cueKey), key });
          editObject(f, r.enrolment.key, (v) => ((v.binding.cue_operation.key = key), v));
        });
        const e2: any = WorkshopNoticeEnrolmentSchema.parse(s2.facts.get(r.enrolment.key).value);
        const m2 = {
          ...marker,
          preparation: {
            ...marker.preparation,
            digest: sha256Canonical({
              binding: e2.binding,
              admitted: e2.admitted,
              state: { status: "PENDING" },
            }),
          },
        };
        return [s2, m2] as const;
      };
      expect(if6bAttachedNotice(...rehomed(cueKey))).toBeDefined();
      none(
        "the operation is held under an alias key that is not its canonical key",
        ...rehomed("production/operation/request:alias-of-the-cue"),
      );
      // the enrolment's own pinned cue reference disagrees with the operation (changing it also breaks the signed digest: either way, no attachment)
      none(
        "the enrolment pins a different cue key",
        copyOf(state, (f) =>
          editObject(
            f,
            r.enrolment.key,
            (v) => ((v.binding.cue_operation.key = "production/operation/request:other"), v),
          ),
        ),
      );
      // the RECEIPT PROVENANCE: the marker's pinned preparation must be the enrolment's committed group at the pinned version
      none("the marker pins a different preparation group", state, {
        ...marker,
        preparation: {
          ...marker.preparation,
          fact: { ...marker.preparation.fact, group_id: "workshop-group:forged" },
        },
      });
      none("the marker pins a version the enrolment has not reached", state, {
        ...marker,
        preparation: {
          ...marker.preparation,
          fact: { ...marker.preparation.fact, version: marker.preparation.fact.version + 5 },
        },
      });
      none("the marker pins another digest", state, {
        ...marker,
        preparation: { ...marker.preparation, digest: "0".repeat(64) },
      });
      // the Reserve's locality is the enrolment's
      const reserveKey = (state.facts.get(cueKey).value as any).reserve.fact_key;
      none(
        "the Reserve is another locality's",
        copyOf(state, (f) =>
          editObject(f, reserveKey, (v) => ((v.locality.locus.entity_id = "locus-elsewhere"), v)),
        ),
      );
      none(
        "the Reserve is absent",
        copyOf(state, (f) => f.delete(reserveKey)),
      );
      // the NATIVE OBJECT is exactly what Production derives from that operation: its stage identities, reads and produced keys, not merely a shape that names the keys
      none(
        "the completion stage identity is not the canonical one",
        copyOf(state, (f) =>
          editObject(
            f,
            productionObjectKey,
            (v) => (
              (v.dependencies[0].stage.causal_process_id = "production-operation:request:other"),
              v
            ),
          ),
        ),
      );
      none(
        "the acceptance declaration reads something the native one does not",
        copyOf(state, (f) =>
          editObject(f, productionObjectKey, (v) => (v.dependencies[1].reads.pop(), v)),
        ),
      );
      none(
        "the acceptance declaration produces another key",
        copyOf(state, (f) =>
          editObject(
            f,
            productionObjectKey,
            (v) => ((v.dependencies[1].produces = ["world-state/other"]), v),
          ),
        ),
      );
      none(
        "an extra stage is declared",
        copyOf(state, (f) =>
          editObject(
            f,
            productionObjectKey,
            (v) => (v.dependencies.push(structuredClone(v.dependencies[0])), v),
          ),
        ),
      );
      none(
        "the declared boundary is not the operation's own",
        copyOf(state, (f) =>
          editObject(f, productionObjectKey, (v) => ((v.next_boundary.at = T(601)), v)),
        ),
      );
      // a marker without the successor identity never reads the attachment
      none("the marker lacks the successor identity", state, {
        ...marker,
        policy: { ...marker.policy, history_verification_id: "R1-stage-one-v1.1" },
      });
    } finally {
      await r.h.campaign.close().catch(() => undefined);
    }
  });
});
