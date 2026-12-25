import {
  CaptureEventRecordSchema,
  FACET_MILITARY_CAPTURE,
  MilitaryFormationSchema,
  OWNER_MILITARY,
  PopulationBasisSchema,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  militaryCaptureEventsKey,
  militaryFormationKey,
  namedActorExistenceBasisKey,
  openEpisode,
  personCustodyKey,
  populationLedgerKey,
  type CaptureEvent,
  type CaptureEventRecord,
  type CommitGroup,
  type CustodyEpisode,
  type PersonCustody,
} from "@immortalis/contracts";
import type { CampaignState } from "../commit/campaign-core.ts";
import { canonicalEqual } from "../hash.ts";
import { isRejection, reject, requirePrerequisite, type Rejection } from "../owners/rejection.ts";
import { personalHolds, recordedDeaths, type UnitHeld } from "./loss.ts";

/**
 * FORCE-2b — a capture the GM ruled, and the one question every other owner asks about it: is this person held now?
 *
 * One Military group records one event for one ledger and nothing else. The event holds nobody. World-State's own group, which rests on it
 * (`world/person-custody.ts`), does, so a cut between the two leaves a person free. The event is derived here from the committed record and
 * compared whole, live and again on strict replay: no earlier event can change or go.
 *
 * `heldNow` stands here and not with World-State's writer because Population's claim rule and Military's own rules ask it, and that writer
 * uses Population's. It reads custody alone, never the event: only custody holds.
 */
type Facts = Pick<CampaignState["facts"], "get">;

const valueAt = <T>(facts: Facts, key: string): T | undefined =>
  facts.get(key)?.value as unknown as T | undefined;

/** Every event of the ledger as committed. A point read. */
export const captureEvents = (facts: Facts, ledgerId: string): readonly CaptureEvent[] =>
  valueAt<CaptureEventRecord>(facts, militaryCaptureEventsKey(ledgerId))?.events ?? [];

/**
 * Asks of each person which episode holds them now. A recorded death ends custody, whatever the custody record still says, so a dead
 * person is not held. One point read for each person, and the ledger's deaths are read once and only when someone's episode is open.
 */
export function heldNow(facts: Facts, ledgerId: string) {
  let dead: ReturnType<typeof recordedDeaths> | undefined;
  return (unitId: string): CustodyEpisode | undefined => {
    const open = openEpisode(valueAt<PersonCustody>(facts, personCustodyKey(ledgerId, unitId)));
    return open && !(dead ??= recordedDeaths(facts, ledgerId)).has(unitId) ? open : undefined;
  };
}

/** The first of these people who is held now. */
export const firstHeld = (
  facts: Facts,
  ledgerId: string,
  unitIds: readonly string[],
): string | undefined => {
  const held = heldNow(facts, ledgerId);
  return unitIds.find((u) => held(u) !== undefined);
};

/** C1's conditions on the person, judged when Military rules the capture and judged again when World-State takes them. */
export function takable(
  facts: CampaignState["facts"],
  ledgerId: string,
  heldElsewhere: UnitHeld,
): (unitId: string) => Rejection | null {
  const dead = recordedDeaths(facts, ledgerId);
  const held = heldNow(facts, ledgerId);
  const holdOf = personalHolds(facts, heldElsewhere);
  return (unit_id) => {
    const no = (reason: string, why: string) =>
      reject("CLAIM_INCOMPATIBLE", `${unit_id} ${why}`, { reason, unit_id });
    if (dead.has(unit_id)) return no("UNIT_DEAD", "is recorded dead and is never taken");
    if (held(unit_id)) return no("UNIT_HELD", "is already held");
    const hold = holdOf(unit_id);
    if (hold === "UNIT_OCCUPIED") return no(hold, "is held by a current occupancy record");
    if (hold) return no(hold, "is or was a player character, whose capture is never ruled here");
    return facts.has(namedActorExistenceBasisKey(unit_id))
      ? no("UNIT_IS_NAMED_ACTOR", "is a named actor, whose capture is never ruled here")
      : null;
  };
}

/** C1 and C2: the whole rule of a capture-event group, on the state it is judged against. One unlawful name refuses every one. */
export function militaryCaptureCheck(
  group: CommitGroup,
  state: CampaignState,
  heldElsewhere: UnitHeld,
): Rejection | null {
  const { facts } = state;
  const record = CaptureEventRecordSchema.safeParse(group.writes[0]?.value).data;
  const key = militaryCaptureEventsKey(record?.ledger_id ?? "");
  if (!record || group.writes.length !== 1 || group.writes[0]!.key !== key)
    return reject(
      "VALUE_INVALID",
      "a capture writes one ledger's capture-event record and nothing else",
    );
  const held: unknown[] = [];
  const event = record.events.at(-1)!;
  for (const [k, what] of [
    [militaryFormationKey(event.formation_id), "the formation the captives belong to"],
    [populationLedgerKey(record.ledger_id), "the Population ledger"],
    [TEMPORAL_STATE_KEY, "the canonical temporal state"],
    ...(facts.has(key) ? [[key, "the record it adds to"] as const] : []),
  ] as const) {
    const fact = requirePrerequisite(group, state, k, what);
    if (isRejection(fact)) return fact;
    held.push(fact.fact.value);
  }
  if (!canonicalEqual(record.events.slice(0, -1), captureEvents(facts, record.ledger_id)))
    return reject(
      "VALUE_INVALID",
      "one group records exactly one new event and leaves every earlier one exactly as it is",
    );
  const formation = MilitaryFormationSchema.parse(held[0]);
  if (
    event.event_id !== group.group_id ||
    !canonicalEqual(event.at, TemporalStateSchema.parse(held[2]).canonical_time)
  )
    return reject(
      "REFERENCE_INVALID",
      "an event is identified by the group that records it and stands at the canonical time it is ruled at, never another",
    );
  if (formation.commitment.ledger_id !== record.ledger_id)
    return reject("REFERENCE_INVALID", "the formation's people are held by another ledger");
  const incompatible = (reason: string, message: string, more: Record<string, unknown> = {}) =>
    reject("CLAIM_INCOMPATIBLE", message, { reason, ...more });
  if (formation.status !== "ACTIVE")
    return incompatible("FORMATION_RETIRED", "a formation that was stood down has nobody to take");
  const members = new Set(formation.members);
  const present = new Set(PopulationBasisSchema.parse(held[1]).units.map((u) => u.unit_id));
  const refusalOf = takable(facts, record.ledger_id, heldElsewhere);
  for (const unit_id of event.unit_ids) {
    const no = (reason: string, why: string) => incompatible(reason, why, { unit_id });
    if (!members.has(unit_id))
      return no("UNIT_NOT_A_MEMBER", `${unit_id} is not recorded in this formation itself`);
    if (!present.has(unit_id))
      return no("UNIT_NOT_IN_LEDGER", `the ledger does not hold ${unit_id}`);
    const refused = refusalOf(unit_id);
    if (refused) return refused;
  }
  return null;
}

/** The record one new event leaves behind, derived from the committed one. */
export const afterCapture = (facts: Facts, ledgerId: string, event: CaptureEvent) => ({
  key: militaryCaptureEventsKey(ledgerId),
  value: {
    ledger_id: ledgerId,
    events: [...captureEvents(facts, ledgerId), event],
    committer: { owner: OWNER_MILITARY, facet: FACET_MILITARY_CAPTURE },
  },
});
