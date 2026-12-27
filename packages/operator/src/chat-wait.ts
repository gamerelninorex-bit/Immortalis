/**
 * WAIT-CHAT-1: a stated wait from chat moves the clock by the console's own target advance, while nothing that could reach the
 * character is waiting (stage A). Nothing here writes: it reads the clock, the schedule and what is still pending, and words the
 * replies. The refusal for anything hidden is one sentence and never depends on the length asked.
 */
import { z } from "zod";
import {
  BoundaryIndexSchema,
  CanonicalTimeSchema,
  OWNER_POPULATION,
  POPULATION_OPERATION_RECONCILE,
  ResolutionTransactionSchema,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_STATE_KEY,
  TemporalObjectSchema,
  TemporalStateSchema,
  compareTime,
  temporalObjectKey,
  temporalTransactionKey,
  type CanonicalTime,
  type TemporalState,
} from "@immortalis/contracts";
import {
  PcCollectionAdapter,
  freightDispatchPendingViolation,
  gipEnrollmentPendingViolation,
  type CanonicalCampaign,
} from "@immortalis/engine";
// the engine does not publish the health hold; reading it directly was ruled allowed (#243, comment 8081754782)
import { healthAdvanceHeldAtStore } from "../../engine/src/temporal/health-guard.ts";
import type { CommandResult } from "./commands.ts";
import type { PcTargetAdvanceIntent } from "./ledger.ts";

/** The trigger kind of a wait asked for in chat, so that recovery can tell it from a console advance. */
export const CHAT_WAIT_TRIGGER = "player-chat-wait-choice";

export const WaitInputSchema = z.strictObject({
  amount: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  unit: CanonicalTimeSchema.shape.unit,
  /** the clock reading the chat was last given: only a check, never a target */
  clock: CanonicalTimeSchema.shape.value,
});

export type WaitBar =
  "WAIT_TIME_UNFINISHED" | "WAIT_ON_THE_ROAD" | "WAIT_GATHERING_OPEN" | "WAIT_NOT_POSSIBLE";

/** Every step a scheduled item declares must be listed here; the list starts with Population's own reconciliation (the count). */
const HARMLESS_STEPS: readonly string[] = [`${OWNER_POPULATION}/${POPULATION_OPERATION_RECONCILE}`];

const temporalState = (campaign: CanonicalCampaign): TemporalState | undefined => {
  const fact = campaign.store.getFact(TEMPORAL_STATE_KEY);
  return fact && TemporalStateSchema.parse(fact.value);
};

/** What the clock reads, and whether an unfinished remainder is held (then the reading is never told). */
export function waitClock(
  campaign: CanonicalCampaign,
): { readonly now: CanonicalTime; readonly held: boolean } | undefined {
  const state = temporalState(campaign);
  return state && { now: state.canonical_time, held: state.continuation !== null };
}

/**
 * How far an arrival looks (ARRIVE-CHAT-1): nothing due after `until` matters, and `journey`, the character's own recognised one, is
 * accepted. A wait gives neither and looks however far off: there the player picks the length, so a date could be searched for.
 */
export interface Arrival {
  readonly until: CanonicalTime;
  readonly journey?: string;
}

/** Everything scheduled, however far off: each step of each item must be one that cannot reach the character. */
function onlyHarmlessScheduled(campaign: CanonicalCampaign, arrival?: Arrival): boolean {
  const index = campaign.store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY);
  if (!index) return true;
  return BoundaryIndexSchema.parse(index.value).entries.every((entry) => {
    if (arrival) {
      // the arrival's own instant counts; a time that cannot be compared is refused
      const order = compareTime(entry.at, arrival.until);
      if (order === null || order === 1) return order === 1;
      if (entry.object_id === arrival.journey) return true;
    }
    const object = campaign.store.getFact(temporalObjectKey(entry.object_id));
    const stages = TemporalObjectSchema.parse(object?.value).dependencies;
    return (
      stages.length > 0 &&
      stages.every(({ stage: { owner_operation: step } }) =>
        HARMLESS_STEPS.includes(`${step.owner}/${step.operation}`),
      )
    );
  });
}

/** Nothing that could reach the character is waiting: scheduled, or committed and not yet scheduled, which counts at any distance. */
export function nothingHidden(campaign: CanonicalCampaign, arrival?: Arrival): boolean {
  const facts = {
    get: (key: string) => campaign.store.getFact(key),
    has: (key: string) => campaign.store.getFact(key) !== undefined,
  };
  // committed but not yet scheduled, judged with no stop time so that any pending one refuses whatever the length
  return (
    onlyHarmlessScheduled(campaign, arrival) &&
    !gipEnrollmentPendingViolation(facts, null) &&
    !freightDispatchPendingViolation(facts, null) &&
    !healthAdvanceHeldAtStore(campaign.store, null)
  );
}

/** What bars a wait: the character's own plain reasons first, then the one refusal for anything hidden or unreadable. */
export function waitBar(campaign: CanonicalCampaign, pcId: string): WaitBar | undefined {
  try {
    const clock = waitClock(campaign);
    if (!clock) return "WAIT_NOT_POSSIBLE";
    if (clock.held) return "WAIT_TIME_UNFINISHED";
    const at = campaign.pcCurrentLocus(pcId);
    const setOff =
      campaign.pcMovementCommitment(pcId) !== undefined &&
      (!at?.stationary || at.phase === "STATIONARY_AT_ORIGIN");
    if (setOff) return "WAIT_ON_THE_ROAD";
    if (new PcCollectionAdapter(campaign.store).hold(pcId).state !== "NONE")
      return "WAIT_GATHERING_OPEN";
    return at?.stationary && nothingHidden(campaign) ? undefined : "WAIT_NOT_POSSIBLE";
  } catch {
    return "WAIT_NOT_POSSIBLE";
  }
}

/** The exact target of a wait: the clock as it reads, plus the stated number. */
export function waitTarget(clock: CanonicalTime, amount: number): CanonicalTime {
  const target = { unit: clock.unit, value: clock.value + amount };
  return target;
}

const reading = (time: CanonicalTime): string => `${time.value} ${time.unit}`;

export const wrongUnit = (now: CanonicalTime): CommandResult => ({
  status: "WAIT_WRONG_UNIT",
  message: `this campaign counts time in ${now.unit}, and in no other unit; nothing was changed`,
});

/** Never invites the request again: the time may already have passed by an earlier one whose reply was lost. */
export const clockReadsOtherwise = (now: CanonicalTime): CommandResult => ({
  status: "WAIT_CLOCK_MOVED",
  message: `the clock does not read what this request says: it reads ${reading(now)}. If it has moved, that time has already passed, perhaps through an earlier request: wait again only if the player wants more`,
});

/** A held remainder can belong to the original wait or to any console resume of it. */
function holdsWait(campaign: CanonicalCampaign, held: string | null, wait: string): boolean {
  const seen = new Set<string>();
  while (held !== null && !seen.has(held)) {
    if (held === wait) return true;
    seen.add(held);
    const fact = campaign.store.getFact(temporalTransactionKey(held));
    held = fact ? ResolutionTransactionSchema.parse(fact.value).continues : null;
  }
  return false;
}

/** The reply of a committed wait, including when read back after a later advance or resume. */
export function waitPassed(
  campaign: CanonicalCampaign,
  intent: PcTargetAdvanceIntent,
): CommandResult {
  const state = temporalState(campaign);
  const held = state?.continuation?.from_transaction ?? null;
  const wait = intent.transaction.transaction_id;
  const sealed = campaign.store.getFact(temporalTransactionKey(wait));
  const reached = state && compareTime(state.canonical_time, intent.target);
  if (!state || reached == null || reached < 0 || !sealed || holdsWait(campaign, held, wait))
    return {
      status: "WAIT_TIME_UNFINISHED",
      message:
        "the wait did not run to its end; the operator must finish it before any new wait, and no clock reading is given until then",
    };
  const passed =
    intent.target.value - ResolutionTransactionSchema.parse(sealed.value).opening.basis_time.value;
  const after = held
    ? "While another passage of time is unfinished, the operator must finish it before a clock reading is given"
    : `The clock now reads ${reading(state.canonical_time)}`;
  return {
    status: "WAIT_COMPLETED",
    message: `${passed} ${intent.target.unit} passed while the character waited. ${after}. This does not say that anything happened or what anyone perceived`,
  };
}
