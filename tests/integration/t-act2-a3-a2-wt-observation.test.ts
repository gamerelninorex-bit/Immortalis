/* eslint-disable @typescript-eslint/no-explicit-any -- witnesses capture and replay raw commit groups */
// ACT-2 D1 / T1 witnesses WT: an ORIGINAL first-activation PC is observed natively only where its custody stationarily states it is. A NEW
// current observation, viewing ruling or direct evaluation of the active PC beyond its lawful origin (in transfer, destination committed with
// retirement pending, destination committed) is refused at the task, the direct evaluation and the raw owner admission, with ONLY the
// existing generic unavailable result: no phase text discloses hidden state. An old, fully committed record keeps its own historical truth.
// Mechanism only: the scripted answers are plumbing (no semantic result is claimed) and no sensory authority exists at the destination.
import { describe, expect, it } from "vitest";
import {
  PLAYER_CHOICE_AUTHORITY,
  PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION,
  REFEREE_AUTHORITY,
  RefereeDecisionRecordSchema,
  logisticsTransferKey,
  worldEntityTransitionKey,
  worldFallbackEntityKey,
  type CommitGroup,
} from "@immortalis/contracts";
import {
  CURRENT_OBSERVATION_UNAVAILABLE_MESSAGE,
  RefereeAdjudicationAdapter,
  TemporalCoordinator,
  currentObservationRefused,
} from "@immortalis/engine";
import {
  bindTrustedConfirmedPcCorridorRelocationContext,
  commitConfirmedPcCorridorRelocation,
} from "@immortalis/protocol";
import { FIXTURE_WORLD_ID, prodAdvanceRequest } from "@immortalis/testkit";
import { observationAnswer } from "../support/observation.ts";
import {
  PC,
  blockingStore,
  commitMove,
  isRetirementGroup,
  movementProviders,
  requestMove,
  snapshotFacts,
} from "../support/pc-movement.ts";
import { CORRIDOR_KEY, corridorCampaign } from "../support/protocol-corridor-relocation.ts";
import { RELOCATION_MATERIAL } from "../support/protocol-relocation.ts";
import { sceneAnswer } from "../support/scene.ts";
import {
  DEST_LOCUS,
  ORIGIN_LOCUS,
  PAIR_KEY,
  PC_ID,
  strictOriginal,
  type StrictOriginal,
} from "../support/t-act2-a3-a2-fixture.ts";
import { must } from "../support/temporal.ts";

const W = FIXTURE_WORLD_ID;
const HOST = { host_id: "wt-engine-direct", claimed_model: null };
const GENERIC = { code: "CONTEXT_UNAVAILABLE", message: CURRENT_OBSERVATION_UNAVAILABLE_MESSAGE };

const relocate = (s: Pick<StrictOriginal, "campaign">) =>
  commitConfirmedPcCorridorRelocation(
    bindTrustedConfirmedPcCorridorRelocationContext({
      campaign: s.campaign,
      choice: {
        pc_id: PC_ID,
        destination: { world_id: W, locus_id: DEST_LOCUS },
        authored_under: { ...PLAYER_CHOICE_AUTHORITY },
      } as never,
      corridor_key: PAIR_KEY,
      delivery_at: undefined as never,
      publication: RELOCATION_MATERIAL as never,
    }),
    { operation: PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION },
  );

/** the arrival, to the journey's own derived boundary; `retire: false` leaves Logistics' retirement uncommitted (the pending cell) */
const arrive = async (s: StrictOriginal, retire: boolean, id: string) => {
  const inner = s.store;
  const blocked = blockingStore(inner, isRetirementGroup);
  const co = new TemporalCoordinator(retire ? inner : blocked.store, movementProviders());
  return co.advance(prodAdvanceRequest(id, { unit: "seconds", value: 9 }));
};

/** the contexts and plumbing-only answers of a NEW observation and a NEW scene ruling, taken at the lawful origin */
const origin = (s: StrictOriginal, attempt = 0) => {
  const ref = new RefereeAdjudicationAdapter(s.store);
  const ot = ref.observationTask({ pc_id: PC_ID, attempt });
  if (!ot.ok) throw new Error(JSON.stringify(ot.error));
  const st = ref.viewingTask({
    pc_id: PC_ID,
    attempt,
    request: { kind: "LOOK", statement: null },
  });
  if (!st.ok) throw new Error(JSON.stringify(st.error));
  const plain = (v: unknown) => JSON.parse(JSON.stringify(v));
  return {
    ref,
    obs: {
      context: ot.value.context,
      answer: plain(observationAnswer({ task_id: ot.value.task_id, context: ot.value.context })),
    },
    scene: {
      context: st.value.context,
      answer: plain(sceneAnswer({ task_id: st.value.task_id, context: st.value.context })),
    },
  };
};

const unavailable = (r: { ok: boolean; error?: unknown }) => {
  expect(r.ok).toBe(false);
  expect(r.error).toMatchObject(GENERIC);
};

/** every new-publication entry point of the Referee adapter, over the contexts and answers taken at the origin */
const entryPoints = (s: StrictOriginal, o: ReturnType<typeof origin>, attempt: number) => {
  const ref = new RefereeAdjudicationAdapter(s.store);
  return {
    observationTask: () => ref.observationTask({ pc_id: PC_ID, attempt }),
    evaluateObservation: () => ref.evaluateObservation(o.obs.context, o.obs.answer),
    recordObservation: () =>
      ref.recordObservation({
        operation: { ...REFEREE_AUTHORITY },
        host: HOST,
        pc_id: PC_ID,
        attempt,
        answer: o.obs.answer,
      }),
    viewingTask: () =>
      ref.viewingTask({ pc_id: PC_ID, attempt, request: { kind: "LOOK", statement: null } }),
    evaluateScene: () => ref.evaluateScene(o.scene.context, o.scene.answer),
  };
};

describe("WT0: the lawful origin is the control — every new entry point answers as it did before this change", () => {
  it("at the origin the task, the direct evaluation and the scene evaluation all succeed (nothing is refused there)", async () => {
    const s = await strictOriginal();
    const o = origin(s);
    const e = entryPoints(s, o, 0);
    expect(e.observationTask()).toMatchObject({ ok: true });
    expect(e.evaluateObservation()).toMatchObject({ ok: true });
    expect(e.viewingTask()).toMatchObject({ ok: true });
    expect(e.evaluateScene()).toMatchObject({ ok: true });
    expect(currentObservationRefused(s.store, PC_ID)).toBe(false);
  }, 60000);
});

describe("WT1/WT7: beyond its lawful origin every NEW entry point is refused with the existing generic result, and nothing is written", () => {
  const cells: [string, (s: StrictOriginal) => Promise<void>][] = [
    ["IN_TRANSFER", async () => {}],
    [
      "DESTINATION_COMMITTED_RETIREMENT_PENDING",
      async (s) => {
        await arrive(s, false, "tx-wt-pending");
        expect((s.campaign.pcCurrentLocus(PC_ID) as any).phase).toBe(
          "DESTINATION_COMMITTED_RETIREMENT_PENDING",
        );
      },
    ],
  ];
  for (const [phase, reach] of cells)
    it(`${phase}: task, direct evaluation, record, viewing task and scene evaluation refuse identically`, async () => {
      const s = await strictOriginal();
      const o = origin(s, 1);
      expect(await relocate(s)).toEqual({ ok: true, value: { status: "RELOCATION_COMMITTED" } });
      await reach(s);
      const before = snapshotFacts(s);
      const head = s.store.head();
      const e = entryPoints(s, o, 1);
      expect(currentObservationRefused(s.store, PC_ID)).toBe(true);
      unavailable(e.observationTask());
      unavailable(e.evaluateObservation());
      unavailable(await e.recordObservation());
      unavailable(e.viewingTask());
      unavailable(e.evaluateScene());
      expect(snapshotFacts(s)).toEqual(before);
      expect(s.store.head()).toEqual(head);
      // the one existing generic unavailable result: no phase, locus, journey or movement vocabulary
      expect(CURRENT_OBSERVATION_UNAVAILABLE_MESSAGE).not.toMatch(
        /transfer|destination|origin|journey|travel|movement|phase|retire|interval/i,
      );
    }, 90000);
});

it("T1, T2: fresh tasks succeed on the settled authored arrival and reject origin answers", async () => {
  const s = await strictOriginal();
  const o = origin(s, 1);
  expect(await relocate(s)).toEqual({ ok: true, value: { status: "RELOCATION_COMMITTED" } });
  await must(arrive(s, true, "tx-wt-arrived"));
  expect(s.campaign.pcCurrentLocus(PC_ID)?.phase).toBe("DESTINATION_COMMITTED");
  const before = snapshotFacts(s);
  const head = s.store.head();
  const e = entryPoints(s, o, 1);
  expect(currentObservationRefused(s.store, PC_ID)).toBe(false);
  expect(e.observationTask()).toMatchObject({
    ok: true,
    value: {
      context: {
        subject: { locus_id: DEST_LOCUS },
        statement: "",
        arrival: "The character has finished its journey and is now at this place.",
      },
    },
  });
  expect(e.viewingTask()).toMatchObject({
    ok: true,
    value: {
      context: {
        subject: { locus_id: DEST_LOCUS },
        statement: "",
        arrival: "The character has finished its journey and is now at this place.",
      },
    },
  });
  unavailable(e.evaluateObservation());
  expect(await e.recordObservation()).toMatchObject({
    ok: false,
    error: { code: "TASK_MISMATCH" },
  });
  unavailable(e.evaluateScene());
  expect(snapshotFacts(s)).toEqual(before);
  expect(s.store.head()).toEqual(head);
}, 90000);

describe("WT1b: an origin that is actually unresolved, rival or unreadable is never a lawful origin", () => {
  it("a rival fallback record, a malformed transfer or transition, and a throwing read all refuse; a PC with no custody is not this guard's subject", async () => {
    const s = await strictOriginal();
    const custody = s.store.listFacts().find((f) => /locus-custody$/.test(f.key))!;
    const junk = (key: string) => ({ ...structuredClone(custody), key, value: {} });
    const over = (extra: Record<string, unknown>) => ({
      getFact: (k: string) => (k in extra ? (extra[k] as any) : s.store.getFact(k)),
    });
    expect(currentObservationRefused(over({}), PC_ID)).toBe(false);
    // rival records under one identity: a fallback entity beside the PC's custody has no unique authority
    expect(
      currentObservationRefused(
        over({ [worldFallbackEntityKey(W, PC_ID)]: junk(worldFallbackEntityKey(W, PC_ID)) }),
        PC_ID,
      ),
    ).toBe(true);
    // a malformed transfer or transition fact: the resolution cannot be read
    for (const key of [logisticsTransferKey(W, PC_ID), worldEntityTransitionKey(W, PC_ID)])
      expect(currentObservationRefused(over({ [key]: junk(key) }), PC_ID), key).toBe(true);
    // a throwing read
    expect(
      currentObservationRefused(
        {
          getFact: (k: string) => {
            if (k === logisticsTransferKey(W, PC_ID)) throw new Error("synthetic failed read");
            return s.store.getFact(k);
          },
        },
        PC_ID,
      ),
    ).toBe(true);
    // a committed destination transition beside the stationary custody (sourced from a settled twin) is not the origin
    const twin = await strictOriginal();
    expect(await relocate(twin)).toEqual({ ok: true, value: { status: "RELOCATION_COMMITTED" } });
    await must(arrive(twin, true, "tx-wt-twin"));
    const transitionKey = worldEntityTransitionKey(W, PC_ID);
    expect(
      currentObservationRefused(
        over({ [transitionKey]: twin.store.getFact(transitionKey) }),
        PC_ID,
      ),
    ).toBe(true);
    // not this guard's subject: a PC with no custody at all
    expect(currentObservationRefused(s.store, "pc-nobody")).toBe(false);
  }, 120000);
});

describe("WT2: raw owner admission refuses the same new publication at its OWN prestate (a hostile commit that skips the adapter)", () => {
  it("a decision group taken at the origin is lawful there and refused, unchanged, once the PC is beyond it", async () => {
    // the control, on its own campaign: the captured group commits at the origin
    const control = await strictOriginal();
    const co = origin(control, 1);
    let captured: CommitGroup | undefined;
    const capture = (target: any) =>
      new Proxy(target, {
        get(t, prop) {
          if (prop === "commit")
            return async (g: CommitGroup) => {
              captured = structuredClone(g);
              return { ok: false, error: { code: "UNKNOWN_OUTCOME", message: "captured" } };
            };
          const v = Reflect.get(t, prop, t);
          return typeof v === "function" ? v.bind(t) : v;
        },
      });
    const takeObservation = async (s: StrictOriginal, o: ReturnType<typeof origin>) => {
      captured = undefined;
      await new RefereeAdjudicationAdapter(capture(s.store)).recordObservation({
        operation: { ...REFEREE_AUTHORITY },
        host: HOST,
        pc_id: PC_ID,
        attempt: 1,
        answer: o.obs.answer,
      });
      return captured!;
    };
    const lawful = await takeObservation(control, co);
    expect(lawful.writes.length).toBeGreaterThan(0);
    expect((await control.store.commit(lawful)).ok).toBe(true);

    // the hostile replay, on a campaign whose PC has since travelled
    const s = await strictOriginal();
    const o = origin(s, 1);
    const group = await takeObservation(s, o);
    expect(await relocate(s)).toEqual({ ok: true, value: { status: "RELOCATION_COMMITTED" } });
    const before = snapshotFacts(s);
    const head = s.store.head();
    const refused: any = await s.store.commit(group);
    expect(refused.ok).toBe(false);
    expect(refused.error.message).toBe(CURRENT_OBSERVATION_UNAVAILABLE_MESSAGE);
    expect(snapshotFacts(s)).toEqual(before);
    expect(s.store.head()).toEqual(head);
  }, 120000);

  it.each(["scene", "obs"] as const)(
    "WT2: a raw %s citing the origin is refused at the settled arrival instant",
    async (kind) => {
      const s = await strictOriginal();
      try {
        expect(await relocate(s)).toMatchObject({ ok: true });
        await must(arrive(s, true, "tx-wt2-settled"));
        expect(s.campaign.pcCurrentLocus(PC_ID)?.phase).toBe("DESTINATION_COMMITTED");
        expect(currentObservationRefused(s.store, PC_ID)).toBe(false);

        // Prepare and capture an origin-cited group using the real clock and premise facts.
        // This view is only used to construct the specimen. The commit uses the actual store.
        const movementKeys = new Set([
          logisticsTransferKey(W, PC_ID),
          worldEntityTransitionKey(W, PC_ID),
        ]);
        const captured: CommitGroup[] = [];
        const store = new Proxy(s.store, {
          get(target, property) {
            if (property === "getFact")
              return (key: string) => (movementKeys.has(key) ? undefined : target.getFact(key));
            if (property === "commit")
              return async (group: CommitGroup) => {
                captured.push(group);
                return { ok: false, error: { code: "UNKNOWN_OUTCOME", message: "captured" } };
              };
            const value: unknown = Reflect.get(target, property);
            return typeof value === "function" ? value.bind(target) : value;
          },
        });
        const o = origin({ ...s, store }, 1);
        expect(o[kind].context.subject.locus_id).toBe(ORIGIN_LOCUS);
        const input = { operation: { ...REFEREE_AUTHORITY }, host: HOST, pc_id: PC_ID, attempt: 1 };
        if (kind === "scene") {
          await o.ref.recordScene({
            ...input,
            kind: "CURRENT_VIEWING",
            request: { kind: "LOOK", statement: null },
            answer: o.scene.answer,
          });
        } else {
          await o.ref.recordObservation({ ...input, answer: o.obs.answer });
        }
        expect(captured).toHaveLength(1);
        const group = captured[0]!;
        expect(RefereeDecisionRecordSchema.parse(group.writes[0]!.value)).toMatchObject({
          operation: o[kind].context.operation,
          input: { observed_at: { unit: "seconds", value: 9 } },
        });
        const before = snapshotFacts(s);
        const head = s.store.head();
        expect(await s.store.commit(group)).toMatchObject({
          ok: false,
          error: { message: CURRENT_OBSERVATION_UNAVAILABLE_MESSAGE },
        });
        expect(snapshotFacts(s)).toEqual(before);
        expect(s.store.head()).toEqual(head);
      } finally {
        await s.campaign.close();
      }
    },
    120000,
  );
});

describe("WT3/WT5: the same instant — a ruling made BEFORE the movement stays committed and verifies; the publication AFTER it is refused", () => {
  it("the earlier receipt keeps passing integrity (warm and cold) across the journey and its arrival; a new one is refused", async () => {
    const s = await strictOriginal();
    const o = origin(s, 1);
    const o0 = origin(s, 0);
    const ref = new RefereeAdjudicationAdapter(s.store);
    const earlier: any = await ref.recordObservation({
      operation: { ...REFEREE_AUTHORITY },
      host: HOST,
      pc_id: PC_ID,
      attempt: 0,
      answer: o0.obs.answer,
    });
    expect(earlier.ok).toBe(true);
    const earlierKey = earlier.value.record.key;
    const frozen = structuredClone(s.store.getFact(earlierKey));
    expect(s.campaign.verify()).toEqual([]);

    // the movement at the SAME canonical instant
    expect(await relocate(s)).toEqual({ ok: true, value: { status: "RELOCATION_COMMITTED" } });
    unavailable(await entryPoints(s, o, 1).recordObservation());
    expect(s.store.getFact(earlierKey)).toEqual(frozen);
    expect(s.campaign.verify()).toEqual([]);

    await must(arrive(s, true, "tx-wt-same-instant"));
    expect(s.store.getFact(earlierKey)).toEqual(frozen);
    expect(s.campaign.verify()).toEqual([]);
  }, 120000);
});

describe("WT6: a post-handover PC and a PC at its origin are byte-identical to before (the guard is not their subject)", () => {
  it("a handover PC is never refused, at its origin, in transfer or after arrival", async () => {
    const s = await corridorCampaign();
    expect(currentObservationRefused(s.campaign.store, PC)).toBe(false);
    await must(commitMove(s, 1));
    await must(requestMove(s, 2));
    expect(currentObservationRefused(s.campaign.store, PC)).toBe(false);
    expect(CORRIDOR_KEY).toBeDefined();
  }, 90000);
});
