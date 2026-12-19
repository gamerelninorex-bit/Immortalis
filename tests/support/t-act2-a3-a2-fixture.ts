/* eslint-disable @typescript-eslint/no-explicit-any -- witnesses edit raw groups and swap the campaign's store */
// TEST SUPPORT for the ACT-2 A3→A2 witnesses: a STRICT campaign (the real MS v3 chain with a v2 captured chronology) whose ORIGINAL
// first-activation PC is released, bound and given its qualified physical custody ONLY through the shipped owner paths, with the
// scenario author's directed corridor and authored travel interval committed by the one atomic M1 act BEFORE the binding. The referee
// answers are the existing plumbing-only scripted policy: they prove no semantic result, only that the owners' own qualification path
// is the one being exercised. Nothing here authors a custody, a binding, a delivery boundary, a verdict or a clock value.
import { expect } from "vitest";
import {
  PLAYER_CHOICE_AUTHORITY,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  logisticsCommitmentKey,
  logisticsObjectId,
  logisticsTransferKey,
  pcMovementCommitmentKey,
  pcMovementRequestId,
  pcMovementRequestKey,
  temporalObjectKey,
  REFEREE_AUTHORITY,
  REFEREE_OP_I002,
  REFEREE_OP_IR,
  REFEREE_OP_PHYSICAL,
  TEMPORAL_ORIGIN_KEY,
  worldCorridorKey,
  type CommitGroup,
} from "@immortalis/contracts";
import { RefereeAdjudicationAdapter, refereeCandidateItems } from "@immortalis/engine";
import { compileContract, EMPTY_DRAFT } from "@immortalis/operator";
import {
  FIXTURE_LOCUS_ID,
  FIXTURE_WORLD_ID,
  fixtureDestinationLocus,
  publication,
} from "@immortalis/testkit";
import { msHarness } from "./ms-setup.ts";
import { PC_ID, WORDS, plainPolicy } from "./original-pc.ts";
import { must } from "./temporal.ts";

export { PC_ID };
export const ORIGIN_LOCUS = FIXTURE_LOCUS_ID;
export const DEST_LOCUS = "locus-a3a2-dest";
export const OTHER_LOCUS = "locus-a3a2-other";
export const AUTHOR_RECEIPT = "a3a2-author-receipt";
export const AUTHOR_SOURCE = "a3a2-author-source";
export const INTERVAL_AMOUNT = 9;

export type Ms = Awaited<ReturnType<typeof msHarness>>;

/** An opening publication: every group id, intent id and cause is unique per label. */
export const open = (label: string) => ({
  group_id: `a3a2:${label}`,
  intent_id: `a3a2:${label}`,
  cause: `a3a2-cause:${label}`,
  basis: "a3a2-basis",
  secrecy: "sealed",
});

const host = { host_id: "fixture:a3a2-referee", claimed_model: null };

export const unitOf = (h: Pick<Ms, "store">): string =>
  (h.store.getFact(TEMPORAL_ORIGIN_KEY)!.value as any).origin.unit as string;

/** The ONE atomic corridor-with-interval publication the scenario author's source states (author receipt = group cause, source version = basis). */
export const pairPublication = (
  h: Pick<Ms, "store">,
  over: { from?: string; to?: string; amount?: number; unit?: string } = {},
) => ({
  ...publication(9100, { cause: AUTHOR_RECEIPT, basis: AUTHOR_SOURCE }),
  group_id: `a3a2:pair:${over.from ?? ORIGIN_LOCUS}:${over.to ?? DEST_LOCUS}`,
  intent_id: `a3a2:pair:${over.from ?? ORIGIN_LOCUS}:${over.to ?? DEST_LOCUS}`,
  corridor: {
    world_id: FIXTURE_WORLD_ID,
    from_locus_id: over.from ?? ORIGIN_LOCUS,
    to_locus_id: over.to ?? DEST_LOCUS,
    statement: "The author's own statement of this path.",
  },
  interval: { amount: over.amount ?? INTERVAL_AMOUNT, unit: over.unit ?? unitOf(h) },
  author: { receipt_id: AUTHOR_RECEIPT, source_version: AUTHOR_SOURCE },
});

export interface StrictOriginal {
  readonly h: Ms;
  readonly campaign: Ms["campaign"];
  readonly store: Ms["store"];
  readonly pcId: string;
}

/**
 * The strict campaign after B2, with the second locus and (unless `interval` is false) the one authored directed pair
 * ORIGIN→DEST committed by the M1 act, then the original PC released, bound (ORIGINAL ACTIVATION) and custodied at ORIGIN.
 * `bind: false` stops before the PC exists (the M1 window is still open).
 */
export async function strictOriginal(
  o: { interval?: boolean; bind?: boolean; extraLocus?: boolean; amount?: number } = {},
): Promise<StrictOriginal> {
  const h = await msHarness({ v2: {} });
  expect(h.setup).toMatchObject({ status: "COMPLETED" });
  expect(await h.actorService.advance()).toEqual({ status: "COMPLETED" });
  const { campaign, store } = h;
  await must(
    campaign.establishLocus({ ...open("dest"), locus: fixtureDestinationLocus(DEST_LOCUS) }),
  );
  if (o.extraLocus)
    await must(
      campaign.establishLocus({ ...open("other"), locus: fixtureDestinationLocus(OTHER_LOCUS) }),
    );
  if (o.interval !== false)
    await must(
      campaign.establishCorridorWithInterval(
        pairPublication(h, o.amount === undefined ? {} : { amount: o.amount }),
      ),
    );
  if (o.bind === false) return { h, campaign, store, pcId: PC_ID };

  const world_id = FIXTURE_WORLD_ID;
  const locus_id = ORIGIN_LOCUS;
  const ids = { pc_id: PC_ID, world_id, locus_id };
  const ref = new RefereeAdjudicationAdapter(store);
  const contract = compileContract(PC_ID, {
    ...EMPTY_DRAFT,
    identity: WORDS.identityFinal,
    embodiment: WORDS.embodiment,
    continuity: WORDS.continuity,
    contact: { kind: "CONTACT_ANCHOR", surfaces: [WORDS.contact] },
  })!;
  const i002 = { pc_id: PC_ID, attempt: 0, items: refereeCandidateItems(contract) };
  const i002Task = ref.i002Task(i002);
  const verdict = await must(
    ref.recordI002({
      ...i002,
      operation: REFEREE_AUTHORITY,
      host,
      answer: plainPolicy({ ...i002Task, operation: REFEREE_OP_I002 }),
    }),
  );
  await must(
    campaign.releasePlayerCharacter({
      ...open("player-release"),
      contract,
      qualified_by: verdict.record.key,
    }),
  );
  const nativeInput = { ...ids, attempt: 0, statement: WORDS.presence };
  const nativeTask = await must(Promise.resolve(ref.irTask(nativeInput)));
  const native = await must(
    ref.recordIr({
      ...nativeInput,
      operation: REFEREE_AUTHORITY,
      host,
      answer: plainPolicy({ ...nativeTask, operation: REFEREE_OP_IR }),
    }),
  );
  await must(campaign.initializePcStandingInstructionLedger(ids));
  await must(
    campaign.bindPlayerCharacter({
      ...open("bind"),
      ...ids,
      insertion: {
        bridge: "NATIVE_ALREADY_THERE",
        established_by: "EXPLICIT_PLAYER_AUTHORED_FACT",
        authored_under: PLAYER_CHOICE_AUTHORITY,
        statement: WORDS.presence,
      },
      qualified_by: native.record.key,
    }),
  );
  const physicalTask = await must(Promise.resolve(ref.physicalTask({ pc_id: PC_ID, attempt: 0 })));
  const physical = await must(
    ref.recordPhysical({
      pc_id: PC_ID,
      attempt: 0,
      operation: REFEREE_AUTHORITY,
      host,
      answer: plainPolicy({ ...physicalTask, operation: REFEREE_OP_PHYSICAL }),
    }),
  );
  await must(
    campaign.establishOriginalPcPhysicalLocusCustody({
      ...open("custody"),
      pc_id: PC_ID,
      native_qualified_by: native.record.key,
      physical_qualified_by: physical.record.key,
    }),
  );
  return { h, campaign, store, pcId: PC_ID };
}

/** Run `edit` over the group the next commit would write, as a raw hostile commit would present it; returns the restore function. */
export function tamper(
  s: { readonly campaign: any },
  edit: (g: CommitGroup) => CommitGroup | void,
): () => void {
  const real = s.campaign.store;
  s.campaign.store = new Proxy(real, {
    get(target, prop) {
      if (prop === "commit")
        return (g: CommitGroup) => {
          const copy = structuredClone(g);
          return target.commit(edit(copy) ?? copy);
        };
      const v = Reflect.get(target, prop, target);
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
  return () => (s.campaign.store = real);
}

export const PAIR_KEY = worldCorridorKey(FIXTURE_WORLD_ID, ORIGIN_LOCUS, DEST_LOCUS);

// -- the journey's own keys and durable-cut helpers (the PC here is the strict original, not the post-handover fixture PC) -------------

export const JOURNEY_KEYS = [
  pcMovementCommitmentKey(PC_ID),
  pcMovementRequestKey(PC_ID),
  logisticsCommitmentKey(FIXTURE_WORLD_ID, PC_ID),
  logisticsTransferKey(FIXTURE_WORLD_ID, PC_ID),
];
export const JOURNEY_TEMPORAL_KEYS = [
  temporalObjectKey(logisticsObjectId(pcMovementRequestId(PC_ID))),
  TEMPORAL_BOUNDARY_INDEX_KEY,
];
const JOURNEY_STEPS: readonly string[] = [
  JOURNEY_KEYS[0]!,
  JOURNEY_KEYS[1]!,
  JOURNEY_KEYS[2]!,
  JOURNEY_KEYS[3]!,
  JOURNEY_TEMPORAL_KEYS[0]!,
];
const isStep = (g: CommitGroup, step: number) =>
  g.writes.some((w) => w.key === JOURNEY_STEPS[step]);

/** Swap the campaign's store for one that commits NOTHING (an unknown outcome) for the group of journey step `step`. */
export function crashBeforeStep(s: { readonly campaign: any }, step: number): () => void {
  const real = s.campaign.store;
  s.campaign.store = new Proxy(real, {
    get(target, prop) {
      if (prop === "commit")
        return async (g: CommitGroup) =>
          isStep(g, step)
            ? ({
                ok: false,
                error: { code: "UNKNOWN_OUTCOME", message: "crash before commit" },
              } as never)
            : target.commit(g);
      const v = Reflect.get(target, prop, target);
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
  return () => (s.campaign.store = real);
}

/** Swap the campaign's store for one that commits the group of journey step `step` and then LOSES the reply. */
export function loseReplyAfterStep(s: { readonly campaign: any }, step: number): () => void {
  const real = s.campaign.store;
  s.campaign.store = new Proxy(real, {
    get(target, prop) {
      if (prop === "commit")
        return async (g: CommitGroup) => {
          const r = await target.commit(g);
          return isStep(g, step)
            ? ({ ok: false, error: { code: "UNKNOWN_OUTCOME", message: "lost reply" } } as never)
            : r;
        };
      const v = Reflect.get(target, prop, target);
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
  return () => (s.campaign.store = real);
}
