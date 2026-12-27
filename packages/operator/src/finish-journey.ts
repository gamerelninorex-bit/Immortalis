/**
 * ARRIVE-CHAT-1: the player carries on and the character's own journey is finished, by the engine's own delivery route. Nothing here
 * writes: it recognises the journey as strictly as that route does, judges what else is waiting by WAIT-CHAT-1's rule as far as the
 * arrival, and words every reply from where the character is. The refusal for anything hidden is one sentence.
 */
import {
  BoundaryIndexSchema,
  OWNER_LOGISTICS,
  ResolutionTransactionSchema,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_STATE_KEY,
  TemporalObjectSchema,
  TemporalStateSchema,
  WorldCorridorIntervalSchema,
  logisticsBoundaryId,
  logisticsObjectId,
  logisticsProcessId,
  pcMovementRequestId,
  pcMovementRequestKey,
  temporalObjectKey,
  temporalTransactionKey,
  type CanonicalTime,
} from "@immortalis/contracts";
import {
  LogisticsAdapter,
  PcCollectionAdapter,
  canonicalEqual,
  intervalDeliveryAt,
  logisticsTemporalObject,
  type CanonicalCampaign,
} from "@immortalis/engine";
import { nothingHidden, waitClock } from "./chat-wait.ts";
import type { CommandResult } from "./commands.ts";

/** The trigger kind of a journey the player chose to finish, so that recovery can tell it from a console advance. */
export const FINISH_JOURNEY_TRIGGER = "player-finish-journey-choice";

export type ArrivalBar =
  "ARRIVE_TIME_UNFINISHED" | "ARRIVE_NOT_SET_OFF" | "ARRIVE_ALREADY" | "ARRIVE_NOT_POSSIBLE";

interface OwnJourney {
  readonly object_id: string;
  readonly boundary_id: string;
  readonly at: CanonicalTime;
}

const ownIds = (pcId: string) => {
  const requestId = pcMovementRequestId(pcId);
  return {
    requestId,
    object_id: logisticsObjectId(requestId),
    boundary_id: logisticsBoundaryId(requestId),
  };
};

/** The character's one commitment and transfer, in the world its custody names. */
function movementOf(campaign: CanonicalCampaign, pcId: string) {
  const world = campaign.pcPhysicalLocusCustody(pcId)?.value.stationary_locus.world.entity_id;
  if (!world) return undefined;
  const logistics = new LogisticsAdapter(campaign.store);
  const commitment = logistics.commitment(world, pcId)?.value;
  const transfer = logistics.transfer(world, pcId)?.value;
  return commitment && transfer && { commitment, transfer };
}

/**
 * This character's own journey with its one delivery still pending, or nothing. A name that looks right is not enough: the identity,
 * the owner, the declared end and, until the transfer is retired, the whole scheduled item must be what the engine derives.
 */
function ownJourney(campaign: CanonicalCampaign, pcId: string): OwnJourney | undefined {
  const movement = movementOf(campaign, pcId);
  const { requestId, object_id, boundary_id } = ownIds(pcId);
  const fact = campaign.store.getFact(temporalObjectKey(object_id));
  const index = campaign.store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY);
  if (!movement || !fact || !index) return undefined;
  const { commitment, transfer } = movement;
  const object = TemporalObjectSchema.parse(fact.value);
  const boundary = object.next_boundary;
  if (
    !boundary ||
    commitment.moved.entity_id !== pcId ||
    commitment.request.request_id !== requestId ||
    commitment.request.fact_key !== pcMovementRequestKey(pcId) ||
    object.owning_ref.owner !== OWNER_LOGISTICS ||
    object.owning_ref.process_id !== logisticsProcessId(requestId) ||
    boundary.boundary_id !== boundary_id ||
    commitment.delivery.boundary_id !== boundary_id ||
    !canonicalEqual(commitment.delivery.at, boundary.at) ||
    !BoundaryIndexSchema.parse(index.value).entries.some(
      (e) =>
        e.object_id === object_id &&
        e.boundary_id === boundary_id &&
        canonicalEqual(e.at, boundary.at),
    ) ||
    // wherever the character is: the status stays "in transfer" until the journey's last step retires it
    (transfer.state.status === "IN_TRANSFER" &&
      !canonicalEqual(object, logisticsTemporalObject(commitment, transfer)))
  )
    return undefined;
  return { object_id, boundary_id, at: boundary.at };
}

/** Whether the held remainder asked for exactly this character's journey and nothing else: the only one chat takes up. */
function remainderIsOwn(campaign: CanonicalCampaign, pcId: string): boolean {
  const state = campaign.store.getFact(TEMPORAL_STATE_KEY);
  const held = state && TemporalStateSchema.parse(state.value).continuation;
  if (!held || held.toward !== null) return false;
  const fact = campaign.store.getFact(temporalTransactionKey(held.from_transaction));
  const prior = fact && ResolutionTransactionSchema.parse(fact.value);
  const { object_id, boundary_id } = ownIds(pcId);
  return (
    !!prior &&
    prior.outcome.unresolved_dependents.length > 0 &&
    canonicalEqual(prior.requested, {
      target: null,
      condition: { kind: "STOP_AFTER_BOUNDARY", object_id, boundary_id },
    })
  );
}

/** May the player carry on now? The character's own plain reasons in the brief's order, then the one refusal for anything else. */
export function judgeArrival(
  campaign: CanonicalCampaign,
  pcId: string,
): { readonly bar: ArrivalBar } | { readonly journey: OwnJourney } {
  const no = (bar: ArrivalBar) => ({ bar });
  try {
    const clock = waitClock(campaign);
    if (!clock) return no("ARRIVE_NOT_POSSIBLE");
    // a held remainder first, before anything that could show the clock; this journey's own is taken up wherever the character is
    if (clock.held) {
      if (!remainderIsOwn(campaign, pcId)) return no("ARRIVE_TIME_UNFINISHED");
    } else {
      if (!campaign.pcMovementCommitment(pcId)) return no("ARRIVE_NOT_SET_OFF");
      if (campaign.pcCurrentLocus(pcId)?.phase === "DESTINATION_COMMITTED")
        return no("ARRIVE_ALREADY");
    }
    const journey = ownJourney(campaign, pcId);
    const clear =
      journey &&
      new PcCollectionAdapter(campaign.store).hold(pcId).state === "NONE" &&
      nothingHidden(campaign, { journey: journey.object_id, until: journey.at });
    return clear ? { journey } : no("ARRIVE_NOT_POSSIBLE");
  } catch {
    return no("ARRIVE_NOT_POSSIBLE");
  }
}

/**
 * Before leaving: could this one way be finished from chat? Where no arrival can be derived from the authored time, nothing is said
 * here and the gateway refuses as it did before.
 */
export function clearToLeave(campaign: CanonicalCampaign, intervalKey: string): boolean {
  try {
    const clock = waitClock(campaign);
    const fact = campaign.store.getFact(intervalKey);
    const until =
      clock && fact && intervalDeliveryAt(clock.now, WorldCorridorIntervalSchema.parse(fact.value));
    return !until?.ok || nothingHidden(campaign, { until: until.value });
  } catch {
    return false;
  }
}

/** The authored name of the place where the character stands, never an identifier. */
function placeName(campaign: CanonicalCampaign, pcId: string): string | undefined {
  const at = campaign.pcCurrentLocus(pcId);
  const here = at?.phase === "STATIONARY_AT_ORIGIN" ? undefined : at?.stationary;
  return here
    ? campaign.locus(here.world.entity_id, here.locus.entity_id)?.value.designation
    : undefined;
}

export const alreadyThere = (campaign: CanonicalCampaign, pcId: string): CommandResult => ({
  status: "ARRIVE_ALREADY",
  message: `the character has already arrived at ${placeName(campaign, pcId) ?? "the place"}. No time passed on this request`,
});

/** The reply of a committed finish, read from where the character is, never from the transaction's status. */
export function arrivalReply(campaign: CanonicalCampaign, pcId: string): CommandResult {
  const clock = waitClock(campaign);
  const name = placeName(campaign, pcId);
  const movement = movementOf(campaign, pcId);
  if (!name || !clock || !movement)
    return {
      status: "ARRIVE_NOT_FINISHED",
      message:
        "time has passed and the journey is not finished. No clock reading is given. It may be taken up again if the player still wants to carry on",
    };
  if (clock.held && journeyStage(campaign, pcId) === "LAST_STEP_OPEN")
    return {
      status: "ARRIVE_LAST_STEP_OPEN",
      message: `the character has arrived at ${name}, and one last step of the journey is still open. No clock reading is given. It may be finished if the player still wants to carry on; no more time passes`,
    };
  if (clock.held)
    return {
      status: "ARRIVE_COMPLETED",
      message: `the character has arrived at ${name}. Another passage of time is unfinished and the operator must finish it. No clock reading is given`,
    };
  // the journey's own length, also when it was finished in two goes
  const { commitment, transfer } = movement;
  const took = commitment.delivery.at.value - transfer.dispatched_at.value;
  return {
    status: "ARRIVE_COMPLETED",
    message: `the character has arrived at ${name}. The journey took ${took} ${clock.now.unit}. The clock now reads ${clock.now.value} ${clock.now.unit}. This does not say what else happened meanwhile or what is there`,
  };
}

/** What the briefing may say about carrying on: on the road, or arrived with the last step open, for the character's own journey. */
export function journeyStage(
  campaign: CanonicalCampaign,
  pcId: string,
): "ON_THE_ROAD" | "LAST_STEP_OPEN" | undefined {
  try {
    const held = waitClock(campaign)?.held;
    if (held && !remainderIsOwn(campaign, pcId)) return undefined;
    const phase = campaign.pcCurrentLocus(pcId)?.phase;
    if (phase === "IN_TRANSFER") return "ON_THE_ROAD";
    return held && phase === "DESTINATION_COMMITTED_RETIREMENT_PENDING"
      ? "LAST_STEP_OPEN"
      : undefined;
  } catch {
    return undefined;
  }
}
