/* eslint-disable @typescript-eslint/no-explicit-any -- the rig pokes at raw groups, fact maps and stored values */
// WAIT-4B.1 (#128) — the pure, NON-WRITING owner-stage derivation seam of the Workshop wait route (`deriveWorkshopWaitStage`), extracted unchanged from
// `advanceWorkshopWaitStage`, which now derives through it and then commits through the same common store. Behavior-preserving extraction ONLY.
//
// Every scenario is a SCRIPTED TESTKIT mechanism exercise (T1, MECHANISM ONLY): the genuine B3 Lane X IF-6b identity with its signed DISPOSABLE owner fixture, never a live
// GM wait, an AI GM (T2), a named client (T3), retained storage or a production source. The declarations are READ from the actual boundary index and the stages are derived
// by the actual owner routes; no test declares what is due.
//
// NOT claimed here, and still HOLD: positive WITHDRAWN (T98/T100), any World-State reservation terminal, HELD/continuation (R-8.6), R-8.1 trusted invoker, R-8.8 history segment,
// R-8.9 gate activation, any new owner refusal predicate, production activation. No refusal is output by the seam: its vocabulary is STAGE, UNRESOLVED or READY_TO_SEAL, exactly
// the vocabulary WAIT-4B.0 (F1) characterized, and UNRESOLVED is neither an affirmative refusal nor proof that nothing happened. A derived contrary is CREDIT.
//
// BASELINE (measured before the extraction, on the unmodified base 36355b6ac45a836c84c53ec76d4969d2b4b368b8, never edited since): for each of the two Economy classes and for the
// primary and the contrary (actual GIP revocation) branch, the five groups the EXISTING route committed, in earned order, fingerprinted by `normalizedGroupSha256`. The disposable
// fixture is signed with fresh material on every run, so raw group hashes are not reproducible even on identical code; the fingerprint renames every 64-hex identity by first
// appearance and was confirmed identical across three independent runs of the unmodified base before it was used. The extraction reproduces all twenty. The stable identity
// fields (`group_id`, `intent_id`, `cause`) are asserted raw below, never through the fingerprint.
//
// Regression of the routes this extraction touches by construction: tests/integration/wait-4b0-recovery-witness.test.ts (T96/T99/T103/T105/T106, F1/F4/F5), g1-quiet-seal,
// wait-4a1-quiet-aftermath, wait-4a2a-next-enrolment, wait-4a2b-{amend-confinement,baseline-old-policy,forward-attachment}, b3-lane-x and f014b-original-policy-{negatives,replay}
// are unchanged and run, unmodified, in the same `vitest run` as this file.
import { describe, expect, it, vi } from "vitest";
import {
  GmWaitStoredTransactionSchema,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TemporalObjectSchema,
  temporalGmWaitMarkerKey,
  temporalTransactionAuthorityKey,
  temporalTransactionKey,
  type CommitGroup,
} from "@immortalis/contracts";
import {
  WorkshopNoticeEnrolmentSchema,
  WorkshopNoticeOccurrenceSchema,
} from "../../packages/contracts/src/workshop-opening.ts";
import { groupSha256, type CampaignState, type CampaignStore } from "@immortalis/engine";
import {
  deriveWorkshopWaitStage,
  type WorkshopWaitStageDerivation,
} from "../../packages/engine/src/owners/workshop/lane-x.ts";
import { deriveNoticeOccurrence } from "../../packages/engine/src/owners/workshop/notice-publication.ts";
import { workshopView } from "../../packages/engine/src/owners/workshop/publication.ts";
import {
  stageGroupId,
  stageIntentId,
  transactionCause,
} from "../../packages/engine/src/temporal/identity.ts";
import { txOf } from "./b2-support.ts";
import {
  CLASSES,
  EXPECTED_ROSTER,
  copyWith,
  credited,
  horizonOf,
  laneRig,
  normalizedGroupSha256,
  roster,
  snap,
  stateOf,
  type LaneRig,
} from "../support/wait-4b1-lane-rig.ts";
import { must } from "../support/temporal.ts";

/** class/branch -> the fingerprint of each committed group, in earned order, measured on the unmodified base (see BASELINE above) */
const BASELINE_NORMALIZED_SHA256: Readonly<Record<string, readonly string[]>> = {
  "draft/primary": [
    "c291fcdac707249c3712c5a8dc19a5fba854b9425650f220b5490a2ac279120a", // health:health-retire-glassbell-condition
    "dc2530ee3613df7b20caf596d2f58f6a0938d60e0627dcc6235fa4bf4cb01f4c", // production:production-complete-operation
    "6ad151a93e7ca045eecf0918dea5025308d7c668ddf6d28330d7c4e1da4c1e08", // world_state:world-state-accept-fallback-durable
    "eff0a0efc541dbd5313989927744b028203febddaa1536663255d345ffd37667", // economy:economy-record-realized-access
    "abf251bb7eebc8afe833fafda2c382413f91afb4dc682e9c4a803cc6eea8e330", // world_state:world-state-occur-addressed-notice (OCCURRED)
  ],
  "draft/contrary": [
    "c291fcdac707249c3712c5a8dc19a5fba854b9425650f220b5490a2ac279120a",
    "dc2530ee3613df7b20caf596d2f58f6a0938d60e0627dcc6235fa4bf4cb01f4c",
    "6ad151a93e7ca045eecf0918dea5025308d7c668ddf6d28330d7c4e1da4c1e08",
    "eff0a0efc541dbd5313989927744b028203febddaa1536663255d345ffd37667",
    "350f23d8534fc93da95d6fc5b39b37527ec8edb027a5bac7131163c7c6bfc197", // INELIGIBLE_AT_BOUNDARY (C1), credited
  ],
  "forward/primary": [
    "5ad481906cdbc769cb82080a6d6579e596e5f933f1f6c9858b394d0e28c60a68",
    "dc2530ee3613df7b20caf596d2f58f6a0938d60e0627dcc6235fa4bf4cb01f4c",
    "6ad151a93e7ca045eecf0918dea5025308d7c668ddf6d28330d7c4e1da4c1e08",
    "eff0a0efc541dbd5313989927744b028203febddaa1536663255d345ffd37667",
    "a788a929302904e4933e16509df5332e45f140496967174b66d57d8be1c37006",
  ],
  "forward/contrary": [
    "5ad481906cdbc769cb82080a6d6579e596e5f933f1f6c9858b394d0e28c60a68",
    "dc2530ee3613df7b20caf596d2f58f6a0938d60e0627dcc6235fa4bf4cb01f4c",
    "6ad151a93e7ca045eecf0918dea5025308d7c668ddf6d28330d7c4e1da4c1e08",
    "eff0a0efc541dbd5313989927744b028203febddaa1536663255d345ffd37667",
    "d2d902bc7f4dcbc50d5b6c2a9d3c2ca98354563c83db61f83932bb7d221318f0",
  ],
};
const SCENARIOS = [
  ["draft/primary", false, false],
  ["draft/contrary", false, true],
  ["forward/primary", true, false],
  ["forward/contrary", true, true],
] as const;

/** the seam's own parameter type: a store WITHOUT `commit`. A doctored state (never written anywhere) may stand in for the committed one. */
type SeamStore = Pick<CampaignStore, "canonicalState" | "committedGroup">;
const seamOf = (r: LaneRig, state?: CampaignState): SeamStore => ({
  canonicalState: () => state ?? r.store.canonicalState!(),
  committedGroup: (id) => r.store.committedGroup(id),
});
const derive = (r: LaneRig, state?: CampaignState, x = r.x) =>
  deriveWorkshopWaitStage(seamOf(r, state), x, r.signed.fixture.noticeSource);
const staged = (d: WorkshopWaitStageDerivation) => {
  if (d.status !== "STAGE") throw new Error(`expected STAGE, got ${JSON.stringify(d)}`);
  return d;
};

describe("WAIT-4B.1 the derivation is pure, byte-identical to the unmodified route, and the existing commit path commits exactly what it derived", () => {
  it.each(SCENARIOS)(
    "%s: five stages in earned order; each derived group equals the baseline, writes nothing, repeats exactly, and is the group the unchanged commit path then commits",
    async (name, forward, revoke) => {
      const r = await laneRig({ target: 900, forward, revoke });
      try {
        const declared = roster(r);
        expect(declared.map((d) => [d.at, d.op])).toEqual(EXPECTED_ROSTER);
        const commit = vi.spyOn(r.store, "commit");
        for (const [i, d] of declared.entries()) {
          const before = snap(r);
          const derived = staged(derive(r));
          // the exact original stage: identity, owner/facet/operation, cause, read versions as declared
          expect(derived.stage, d.op).toEqual(d.decl.stage);
          expect(derived.group.group_id, d.op).toBe(stageGroupId(d.decl.stage));
          expect(derived.group.intent_id, d.op).toBe(stageIntentId(d.decl.stage));
          expect(derived.group.cause, d.op).toBe(transactionCause(txOf(r.x)));
          expect(derived.group.owner, d.op).toBe(d.decl.stage.owner_operation.owner);
          // BEFORE-the-extraction bytes
          expect(normalizedGroupSha256(derived.group), `${name} ${d.op}`).toBe(
            BASELINE_NORMALIZED_SHA256[name]![i],
          );
          // pure: nothing moved, nothing was handed to commit, and asking again derives the same group exactly
          expect(snap(r), `${d.op}: derivation moved something`).toEqual(before);
          expect(commit).not.toHaveBeenCalled();
          expect(derive(r)).toEqual(derived);
          // the unchanged route: derive + common-store commit. It commits that very group, and its public result is unchanged.
          const advanced = await r.advance();
          expect(Object.keys(advanced).sort()).toEqual(["result", "stage", "status"]);
          expect(advanced).toMatchObject({ status: "STAGE", stage: derived.stage });
          if (advanced.status !== "STAGE") throw new Error("unreachable");
          expect(advanced.result.ok, JSON.stringify(advanced.result)).toBe(true);
          expect(commit).toHaveBeenCalledTimes(1);
          commit.mockClear();
          const committed = r.store.committedGroup(stageIntentId(d.decl.stage))!;
          expect(groupSha256(committed), `${d.op}: committed bytes differ from derived`).toBe(
            groupSha256(derived.group),
          );
          expect(normalizedGroupSha256(committed)).toBe(BASELINE_NORMALIZED_SHA256[name]![i]);
          expect(r.store.head().revision).toBe(before.head.revision + 1);
        }
        expect(credited(r)).toBe(5);
        const done = derive(r);
        expect(done).toStrictEqual({ status: "READY_TO_SEAL" });
        expect(await r.advance()).toStrictEqual({ status: "READY_TO_SEAL" });
        expect(commit).not.toHaveBeenCalled();
      } finally {
        await r.close();
      }
    },
  );

  it.each(CLASSES)(
    "(forward=%s) the seam needs no write capability at all: a store object with only canonicalState and committedGroup derives the same group the full store does",
    async (forward) => {
      const r = await laneRig({ forward });
      try {
        const readOnly = Object.freeze({
          canonicalState: () => r.store.canonicalState!(),
          committedGroup: (id: string) => r.store.committedGroup(id),
        });
        expect(Object.keys(readOnly)).toEqual(["canonicalState", "committedGroup"]);
        const a = deriveWorkshopWaitStage(readOnly, r.x, r.signed.fixture.noticeSource);
        const b = deriveWorkshopWaitStage(r.store, r.x, r.signed.fixture.noticeSource);
        expect(a).toEqual(b);
        expect(a.status).toBe("STAGE");
      } finally {
        await r.close();
      }
    },
  );
});

describe("WAIT-4B.1 the owner-derived contrary is CREDIT, never a zero-credit withdrawal, through the seam and the unchanged commit path", () => {
  it.each(CLASSES)(
    "(forward=%s) C1 by the ACTUAL GIP revocation: the fifth derivation is a STAGE carrying the contrary group; the cut stays closed until it is credited; there is no occurrence write; the seal is TARGET_REACHED with five credited stages",
    async (forward) => {
      const r = await laneRig({ target: 900, revoke: true, forward });
      try {
        for (let k = 0; k < 4; k++) {
          staged(derive(r));
          await r.advance();
        }
        expect(credited(r)).toBe(4);
        expect(horizonOf(r)).toBe(600); // closed at the cue instant until the occurrence stage is credited
        const before = snap(r);
        const fifth = staged(derive(r));
        expect(fifth.stage.owner_operation.operation).toBe("world-state-occur-addressed-notice");
        expect(fifth.group.writes.map((w) => (w.value as any).state?.status)).toEqual([
          "INELIGIBLE_AT_BOUNDARY",
          "INELIGIBLE_AT_BOUNDARY",
        ]);
        expect(fifth.group.writes.map((w) => (w.value as any).state?.failed)).toEqual(["C1", "C1"]);
        expect(
          fifth.group.writes.some((w) => WorkshopNoticeOccurrenceSchema.safeParse(w.value).success),
        ).toBe(false);
        // it is exactly the owner's own derivation, not a Temporal construction
        expect(fifth.group).toEqual(
          deriveNoticeOccurrence(
            workshopView(r.store),
            r.enrolment.key,
            r.signed.fixture.noticeSource,
          ),
        );
        expect(snap(r)).toEqual(before);
        expect(horizonOf(r)).toBe(600); // deriving it released nothing
        expect(await r.advance()).toMatchObject({ status: "STAGE", result: { ok: true } });
        expect(credited(r)).toBe(5);
        expect(horizonOf(r)).toBe(900); // the CREDITED contrary releases the cut
        expect(derive(r)).toStrictEqual({ status: "READY_TO_SEAL" });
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
        ).toMatchObject({ status: "INELIGIBLE_AT_BOUNDARY", failed: "C1" });
      } finally {
        await r.close();
      }
    },
  );

  it("contrast: the primary OCCURRED derivation of the same wait carries an occurrence write, keeps the cut closed at the cue instant, and seals INTERRUPTED at 600", async () => {
    const r = await laneRig({ target: 900 });
    try {
      for (let k = 0; k < 4; k++) {
        staged(derive(r));
        await r.advance();
      }
      const fifth = staged(derive(r));
      expect(
        fifth.group.writes.some((w) => WorkshopNoticeOccurrenceSchema.safeParse(w.value).success),
      ).toBe(true);
      await r.advance();
      expect(horizonOf(r)).toBe(600);
      await must(r.clock.sealOwn(r.x));
      expect(
        GmWaitStoredTransactionSchema.parse(
          r.store.getFact(temporalTransactionKey(txOf(r.x)))!.value,
        ).outcome,
      ).toMatchObject({ stop_reason: "INTERRUPTED", actual_stop: { value: 600 } });
    } finally {
      await r.close();
    }
  });
});

describe("WAIT-4B.1 unavailable stays unavailable: missing, stale, foreign or mismatched input is UNRESOLVED, writes nothing, moves nothing, and is never converted into a refusal or a credit", () => {
  it.each(CLASSES)(
    "(forward=%s) for EACH declaration, removing or corrupting any one committed source it reads or advances either changes nothing (never consulted) or leaves the seam UNRESOLVED without a group: the WAIT-4B.0 matrix, through the seam",
    async (forward) => {
      const r = await laneRig({ forward });
      try {
        const matrix: { op: string; unresolved: number; unaffected: number }[] = [];
        for (const d of roster(r)) {
          const state = stateOf(r);
          const control = staged(derive(r));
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
              const res = derive(r, changed);
              expect(["STAGE", "UNRESOLVED"], `${d.op}: ${mode} ${key}`).toContain(res.status);
              if (res.status === "UNRESOLVED") {
                expect(res, `${d.op}: ${mode} ${key}`).toStrictEqual({ status: "UNRESOLVED" });
                unresolved++;
              } else {
                // the owner never consulted that source: the very same group it derives from the true state, byte for byte
                expect(
                  staged(res).group,
                  `${d.op}: ${mode} ${key} derived a DIFFERENT group`,
                ).toEqual(control.group);
                unaffected++;
              }
              expect(snap(r), `${d.op}: ${mode} ${key} moved something`).toEqual(before);
            }
          }
          expect(
            unresolved,
            `${d.op}: some source must be consumed by its own owner`,
          ).toBeGreaterThan(0);
          matrix.push({ op: d.op, unresolved, unaffected });
          expect(await r.advance(), d.op).toMatchObject({ status: "STAGE", result: { ok: true } });
        }
        // identical to the matrix WAIT-4B.0 measured through its store shim on the unmodified base (F1): nothing yields another group or a refusal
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
    "(forward=%s) missing proof: with the original C54 route withheld the derivable contrary is UNRESOLVED, the cut stays CLOSED, nothing is credited, and a strict cold restart agrees",
    async (forward) => {
      const r = await laneRig({ target: 900, revoke: true, forward });
      try {
        for (let k = 0; k < 4; k++) await r.advance();
        r.signed.withholdC54();
        const before = snap(r);
        expect(derive(r)).toStrictEqual({ status: "UNRESOLVED" });
        expect(derive(r)).toStrictEqual({ status: "UNRESOLVED" }); // asking again changes nothing
        expect(await r.advance()).toStrictEqual({ status: "UNRESOLVED" });
        expect(horizonOf(r)).toBe(600); // missing proof does not release the cut
        expect(credited(r)).toBe(4);
        expect(snap(r)).toEqual(before);
        const head = await r.reopen(true);
        expect(r.store.head()).toEqual(head);
        r.signed.withholdC54(); // the withheld route is a property of the fixture instance, as in WAIT-4B.0
        expect(derive(r)).toStrictEqual({ status: "UNRESOLVED" });
        expect(r.clock.status(r.pc).state).toBe("ACTIVE");
      } finally {
        await r.close();
      }
    },
  );

  it.each(CLASSES)(
    "(forward=%s) stale route witness: bumping the committed version of any one C54 route witness makes the notice occurrence UNRESOLVED, never a contrary and never an occurrence",
    async (forward) => {
      const r = await laneRig({ target: 900, revoke: true, forward });
      try {
        for (let k = 0; k < 4; k++) await r.advance();
        const view = workshopView(r.store);
        const binding = WorkshopNoticeEnrolmentSchema.parse(
          r.store.getFact(r.enrolment.key)!.value,
        ).binding;
        const route = r.signed.fixture.noticeSource.atBoundary(view, binding)!;
        expect(route.length).toBeGreaterThan(0);
        const state = stateOf(r);
        const before = snap(r);
        for (const w of route) {
          const stale = copyWith(state, (facts) => {
            const f = facts.get(w.key);
            if (f) facts.set(w.key, { ...f, version: f.version + 1 });
          });
          expect(derive(r, stale), `witness ${w.key} stale`).toStrictEqual({
            status: "UNRESOLVED",
          });
        }
        expect(snap(r)).toEqual(before);
        expect(staged(derive(r)).stage.owner_operation.operation).toBe(
          "world-state-occur-addressed-notice",
        ); // the true state still derives it
      } finally {
        await r.close();
      }
    },
  );

  it.each(CLASSES)(
    "(forward=%s) foreign or mismatched identity: another X, a marker naming another X, a wrong or unreadable boundary index, a stage already credited under another cause and stage objects naming no native owner are all UNRESOLVED with nothing moved",
    async (forward) => {
      const r = await laneRig({ forward });
      try {
        const state = stateOf(r);
        const before = snap(r);
        const unresolved = (name: string, res: WorkshopWaitStageDerivation) =>
          expect(res, name).toStrictEqual({ status: "UNRESOLVED" });
        unresolved("foreign X", derive(r, undefined, "f".repeat(64)));
        unresolved(
          "marker names another X",
          derive(
            r,
            copyWith(state, (facts) => {
              const key = temporalGmWaitMarkerKey(r.x);
              facts.set(key, {
                ...facts.get(key),
                value: { ...facts.get(key).value, x: "f".repeat(64) },
              });
            }),
          ),
        );
        unresolved(
          "wrong boundary: every indexed boundary shifted off its object's own next boundary",
          derive(
            r,
            copyWith(state, (facts) => {
              const f = facts.get(TEMPORAL_BOUNDARY_INDEX_KEY);
              facts.set(TEMPORAL_BOUNDARY_INDEX_KEY, {
                ...f,
                value: {
                  ...f.value,
                  entries: f.value.entries.map((e: any) => ({
                    ...e,
                    at: { ...e.at, value: e.at.value + 1 },
                  })),
                },
              });
            }),
          ),
        );
        unresolved(
          "boundary index unreadable",
          derive(
            r,
            copyWith(state, (facts) =>
              facts.set(TEMPORAL_BOUNDARY_INDEX_KEY, {
                ...facts.get(TEMPORAL_BOUNDARY_INDEX_KEY),
                value: {},
              }),
            ),
          ),
        );
        unresolved(
          "stage objects name no native owner",
          derive(
            r,
            copyWith(state, (facts) => {
              for (const [key, f] of [...facts]) {
                const o = TemporalObjectSchema.safeParse(f.value);
                if (!o.success || o.data.dependencies.length === 0) continue;
                facts.set(key, {
                  ...f,
                  value: {
                    ...o.data,
                    dependencies: o.data.dependencies.map((dep) => ({
                      ...dep,
                      stage: {
                        ...dep.stage,
                        owner_operation: {
                          ...dep.stage.owner_operation,
                          operation: "no-such-operation",
                        },
                      },
                    })),
                  },
                });
              }
            }),
          ),
        );
        // a stage the store reports as already credited under ANOTHER transaction's cause is never adopted
        const first = staged(derive(r));
        const foreign = {
          ...seamOf(r),
          committedGroup: (id: string) =>
            id === stageIntentId(first.stage)
              ? ({ cause: "transaction:foreign" } as unknown as CommitGroup)
              : r.store.committedGroup(id),
        };
        unresolved(
          "stage credited under another cause",
          deriveWorkshopWaitStage(foreign, r.x, r.signed.fixture.noticeSource),
        );
        expect(snap(r)).toEqual(before);
        expect(credited(r)).toBe(0);
        // none of it consumed anything: the true state still derives the first stage and the unchanged route credits it
        expect(derive(r)).toEqual(first);
        expect(await r.advance()).toMatchObject({ status: "STAGE", result: { ok: true } });
      } finally {
        await r.close();
      }
    },
  );
});

describe("WAIT-4B.1 CHARACTERIZATION of base behavior reported to BLUE, preserved and NOT endorsed", () => {
  it.each(CLASSES)(
    "(forward=%s) an authority fact whose target unit is incomparable with the indexed boundaries leaves NOTHING due, so the unmodified route and the seam both answer READY_TO_SEAL (advisory): no group, no credit, no write. Measured identical on the unmodified base 36355b6.",
    async (forward) => {
      const r = await laneRig({ forward });
      try {
        const doctored = copyWith(stateOf(r), (facts) => {
          const key = temporalTransactionAuthorityKey(txOf(r.x));
          const f = facts.get(key);
          facts.set(key, {
            ...f,
            value: {
              ...f.value,
              requested: {
                ...f.value.requested,
                target: { ...f.value.requested.target, unit: "unrelated-unit" },
              },
            },
          });
        });
        const before = snap(r);
        // reachable only by corrupting a committed authority fact: while ACTIVE a foreign write is refused (GM_WAIT_ACTIVE_FOREIGN, WAIT-4B.0 F3), and the seal itself is
        // built and verified independently by Temporal custody (it refuses while anything is due, WAIT-4B.0 F2), so this answer does not by itself credit or seal anything.
        expect(derive(r, doctored)).toStrictEqual({ status: "READY_TO_SEAL" });
        expect(snap(r)).toEqual(before);
        expect(credited(r)).toBe(0);
        expect(staged(derive(r)).stage.owner_operation.operation).toBe(
          "health-retire-glassbell-condition",
        ); // the true state is untouched and still derives its first stage
      } finally {
        await r.close();
      }
    },
  );
});

describe("WAIT-4B.1 same-X retry, earned order and cold reopen are unchanged", () => {
  it.each(CLASSES)(
    "(forward=%s) concurrent invokers for the first stage converge on one receipt; a derived stage already committed is skipped, so the next derivation is the next earned stage; a strict-audit reopen at every cut re-derives the identical group",
    async (forward) => {
      const r = await laneRig({ forward });
      try {
        const declared = roster(r);
        const before = r.store.head().revision;
        const [a, b] = await Promise.all([r.advance(), r.advance()]);
        for (const n of [a, b]) expect(n).toMatchObject({ status: "STAGE", result: { ok: true } });
        const receipt = (n: typeof a) =>
          n.status === "STAGE" && n.result.ok ? n.result.value : null;
        expect(receipt(a)!.receipt).toEqual(receipt(b)!.receipt);
        expect(r.store.head().revision).toBe(before + 1);
        expect(credited(r)).toBe(1);
        for (let k = 1; k < declared.length; k++) {
          // the committed stage is skipped: the derivation names the NEXT declaration in the earned order
          const next = staged(derive(r));
          expect(next.stage, `cut ${k}`).toEqual(declared[k]!.decl.stage);
          // cold restart at this cut, strictly audited: the derivation is still defined and is the same group, exactly
          const head = await r.reopen(true);
          expect(r.store.head()).toEqual(head);
          expect(credited(r)).toBe(k);
          expect(derive(r), `cut ${k} after reopen`).toEqual(next);
          expect(await r.advance()).toMatchObject({ status: "STAGE", result: { ok: true } });
        }
        expect(derive(r)).toStrictEqual({ status: "READY_TO_SEAL" });
        const h = await r.reopen(true);
        expect(r.store.head()).toEqual(h);
        expect(derive(r)).toStrictEqual({ status: "READY_TO_SEAL" });
        expect(r.active.verify()).toEqual([]);
      } finally {
        await r.close();
      }
    },
  );
});

describe("WAIT-4B.1 whole-operation cost: the seam reads only the committed state and the indexed due work, and adds no scan, no traversal and no persistent write", () => {
  it.each(CLASSES)(
    "(forward=%s) per stage: one state read, one committed-group probe per due declaration up to and including the current one, no fact listing, no fact lookup, no commit, no head movement; the unchanged route adds exactly one commit and one journal entry",
    async (forward) => {
      const r = await laneRig({ forward });
      const calls = {
        canonicalState: vi.spyOn(r.store, "canonicalState" as any),
        committedGroup: vi.spyOn(r.store, "committedGroup"),
        listFacts: vi.spyOn(r.store, "listFacts"),
        getFact: vi.spyOn(r.store, "getFact"),
        commit: vi.spyOn(r.store, "commit"),
      };
      const counts = () =>
        Object.fromEntries(Object.entries(calls).map(([k, s]) => [k, s.mock.calls.length]));
      const reset = () => Object.values(calls).forEach((s) => s.mockClear());
      try {
        for (let i = 0; i < 5; i++) {
          const head = r.store.head().revision;
          const entries = r.store.head().journal_entries;
          reset();
          staged(derive(r));
          expect(counts(), `stage ${i} derivation`).toEqual({
            canonicalState: 1,
            committedGroup: i + 1,
            listFacts: 0,
            getFact: 0,
            commit: 0,
          });
          expect(r.store.head().revision).toBe(head);
          reset();
          await r.advance();
          expect(calls.commit, `stage ${i} route`).toHaveBeenCalledTimes(1);
          expect(r.store.head().revision).toBe(head + 1);
          expect(r.store.head().journal_entries).toBe(entries + 1);
        }
        reset();
        expect(derive(r)).toStrictEqual({ status: "READY_TO_SEAL" });
        expect(counts()).toEqual({
          canonicalState: 1,
          committedGroup: 5,
          listFacts: 0,
          getFact: 0,
          commit: 0,
        });
      } finally {
        Object.values(calls).forEach((s) => s.mockRestore());
        await r.close();
      }
    },
  );
});
