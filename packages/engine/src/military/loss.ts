import {
  FACET_MILITARY_LOSS,
  ForceEventRecordSchema,
  MilitaryFormationSchema,
  OWNER_MILITARY,
  PLAYER_CHARACTER_BINDING_KEY,
  PlayerCharacterBindingSchema,
  PopulationBasisSchema,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  lossEnvelopeId,
  militaryCaptureEventsKey,
  militaryForceEventsKey,
  militaryFormationKey,
  militaryLossRegisterKey,
  namedActorExistenceBasisKey,
  openEpisode,
  pcExistenceContractKey,
  personCustodyKey,
  populationLedgerKey,
  registerAfterLoss,
  type CaptureEventRecord,
  type CommitGroup,
  type ConsequenceEnvelope,
  type ConsequenceRegister,
  type ForceEvent,
  type ForceEventRecord,
  type MilitaryFormation,
  type PersonCustody,
} from "@immortalis/contracts";
import type { CampaignState } from "../commit/campaign-core.ts";
import { canonicalEqual } from "../hash.ts";
import { resolveKey } from "../owners/registry.ts";
import { isRejection, reject, requirePrerequisite, type Rejection } from "../owners/rejection.ts";
import { pcOccupancyState } from "../pc-collection/state.ts";

/**
 * FORCE-2a — a loss the GM ruled, and the one question every other owner asks about it: is this person recorded dead?
 *
 * One group records one event for one ledger, in two records that never part: the force-event record and the loss register. Both are
 * derived here from the committed ones and the one new event, and compared whole, live and again on strict replay. So no earlier event
 * or entry can change, no entry stands without its event, and no person is listed whom the ruling did not name. That matters beyond
 * tidiness: an entry can never be taken back and a registered count cannot be withdrawn, so one that a count refused would hold time.
 *
 * Nothing here removes anybody. Population's own later count does, and until then the dead are still in its ledger; that is why the
 * other owners ask the register itself (`recordedDeaths`) and not the ledger, and need no caller to name it.
 *
 * FORCE-2b adds one case and changes no other: people taken from a formation that has since stood down are on no roll, and can still die.
 * FORCE-2c widens that case, and what a formation's report lists, by one rule (`rejoinedThrough`).
 */
type Facts = Pick<CampaignState["facts"], "get">;

/** Is the unit held by an occupancy record this module does not name? Supplied by the owner dispatch, which knows every one. */
export type UnitHeld = (unitId: string) => boolean;

/** Both records are read as the shapes this module's own rule admitted them in, live and on replay: nothing else can write them. */
const valueAt = <T>(facts: Facts, key: string): T | undefined =>
  facts.get(key)?.value as unknown as T | undefined;

/** Everyone the ledger's register records as dead, counted or not, with the entry that says so. One point read. */
export function recordedDeaths(
  facts: Facts,
  ledgerId: string,
): ReadonlyMap<string, ConsequenceEnvelope> {
  const register = valueAt<ConsequenceRegister>(facts, militaryLossRegisterKey(ledgerId));
  return new Map((register?.envelopes ?? []).map((e) => [e.affected.unit_ids[0]!, e]));
}

/** The first of these people who is recorded dead. */
export function firstRecordedDead(
  facts: Facts,
  ledgerId: string,
  unitIds: readonly string[],
): string | undefined {
  const dead = recordedDeaths(facts, ledgerId);
  return dead.size === 0 ? undefined : unitIds.find((u) => dead.has(u));
}

/** The ledger's recorded deaths that Population has not yet counted. */
export function uncountedDeaths(facts: Facts, ledgerId: string): readonly ConsequenceEnvelope[] {
  const ledger = PopulationBasisSchema.safeParse(facts.get(populationLedgerKey(ledgerId))?.value);
  const counted = new Set(ledger.success ? ledger.data.consumed_envelopes : []);
  return [...recordedDeaths(facts, ledgerId).values()].filter((e) => !counted.has(e.envelope_id));
}

/**
 * Asks of each person whether they are their own and not a company's to dispose of: a player character, now or ever, or held by an
 * occupancy record. The binding is read once, however many are asked about.
 */
export function personalHolds(facts: CampaignState["facts"], heldElsewhere: UnitHeld) {
  const bound = PlayerCharacterBindingSchema.safeParse(
    facts.get(PLAYER_CHARACTER_BINDING_KEY)?.value,
  ).data?.active_pc.entity_id;
  return (unitId: string): "UNIT_IS_PLAYER_CHARACTER" | "UNIT_OCCUPIED" | null => {
    if (unitId === bound || facts.has(pcExistenceContractKey(unitId)))
      return "UNIT_IS_PLAYER_CHARACTER";
    return pcOccupancyState(facts, unitId).state === "OPEN" || heldElsewhere(unitId)
      ? "UNIT_OCCUPIED"
      : null;
  };
}

const incompatible = (reason: string, message: string, more: Record<string, unknown> = {}) =>
  reject("CLAIM_INCOMPATIBLE", message, { reason, ...more });

/**
 * FORCE-2c T1: a capture ruled in a detachment that has since rejoined also counts for the formation it returned to, and so on upward while
 * each formation on the way has rejoined its parent. Answers with those detachments, the one it was ruled in first: none for a capture of
 * the formation's own, and undefined for one that does not count for it. A detachment is never stood down on its own, so one that is
 * retired has rejoined. One point read for each formation asked about or passed through, and none for the formation itself.
 */
export function rejoinedThrough(facts: Facts, formationId: string) {
  const parents = new Map<string, string | null>();
  const rejoined = (id: string): string | null => {
    let parent = parents.get(id);
    if (parent === undefined) {
      const f = valueAt<MilitaryFormation>(facts, militaryFormationKey(id));
      parents.set(id, (parent = f?.status === "RETIRED" ? f.parent : null));
    }
    return parent;
  };
  return (ruledIn: string): readonly string[] | undefined => {
    const through: string[] = [];
    let id: string | null = ruledIn;
    while (id !== formationId) {
      if (id === null) return undefined;
      through.push(id);
      id = rejoined(id);
    }
    return through;
  };
}

/**
 * What a captive's death rests on once their formation has stood down: Military's record of captures, each person's custody and, since
 * FORCE-2c, every detachment through which such a capture came to count here. `taken` says whether each is held now by one that does.
 */
export function captivityBasis(
  facts: Facts,
  ledgerId: string,
  { formation_id, unit_ids }: Pick<ForceEvent, "formation_id" | "unit_ids">,
): { readonly taken: boolean; readonly keys: readonly string[] } {
  const eventsKey = militaryCaptureEventsKey(ledgerId);
  const ruledIn = new Map(
    (valueAt<CaptureEventRecord>(facts, eventsKey)?.events ?? []).map((e) => [
      e.event_id,
      e.formation_id,
    ]),
  );
  const custody = unit_ids.map((u) => personCustodyKey(ledgerId, u));
  const through = rejoinedThrough(facts, formation_id);
  const paths = custody.map((key) => {
    const held = openEpisode(valueAt<PersonCustody>(facts, key));
    const from = held && ruledIn.get(held.cause.event_id);
    return from === undefined ? undefined : through(from);
  });
  const passed = new Set(paths.flatMap((path) => path ?? []));
  return {
    taken: paths.every((path) => path !== undefined),
    keys: [eventsKey, ...custody, ...[...passed].map(militaryFormationKey)],
  };
}

/**
 * FORCE-2b D9: a formation that has stood down can still lose people it no longer lists, when every one of them is held now and was last
 * taken from this very formation or, since FORCE-2c, from a detachment that has rejoined it. Anything else is refused as it always was. The
 * dead are not held, but nothing here has to say so: the force-event record's own contract already refuses a second death.
 */
function captivesOnly(
  group: CommitGroup,
  state: CampaignState,
  ledgerId: string,
  event: ForceEvent,
): Rejection | null {
  const { taken, keys } = captivityBasis(state.facts, ledgerId, event);
  if (!taken)
    return incompatible("FORMATION_RETIRED", "a formation that was stood down has nobody to lose");
  for (const key of keys) {
    const read = requirePrerequisite(group, state, key, "the captivity these people died in");
    if (isRejection(read)) return read;
  }
  return null;
}

/** T1: the whole act, on the state it is judged against. One unlawful name refuses every one: an event is one allocation, never split. */
function eventCheck(
  group: CommitGroup,
  state: CampaignState,
  ledgerId: string,
  event: ForceEvent,
  heldElsewhere: UnitHeld,
): Rejection | null {
  const { facts } = state;
  const held: unknown[] = [];
  for (const [key, what] of [
    [militaryFormationKey(event.formation_id), "the formation the dead belonged to"],
    [populationLedgerKey(ledgerId), "the Population ledger"],
    [TEMPORAL_STATE_KEY, "the canonical temporal state"],
  ] as const) {
    const fact = requirePrerequisite(group, state, key, what);
    if (isRejection(fact)) return fact;
    held.push(fact.fact.value);
  }
  const formation = MilitaryFormationSchema.parse(held[0]);
  const ledger = PopulationBasisSchema.parse(held[1]);
  if (
    event.event_id !== group.group_id ||
    !canonicalEqual(event.at, TemporalStateSchema.parse(held[2]).canonical_time)
  )
    return reject(
      "REFERENCE_INVALID",
      "an event is identified by the group that records it and stands at the canonical time it is ruled at, never another",
    );
  if (formation.commitment.ledger_id !== ledgerId)
    return reject("REFERENCE_INVALID", "the formation's people are held by another ledger");
  const stoodDown = formation.status !== "ACTIVE";
  const refused = stoodDown ? captivesOnly(group, state, ledgerId, event) : null;
  if (refused) return refused;
  const members = new Set(stoodDown ? event.unit_ids : formation.members);
  const present = new Set(ledger.units.map((u) => u.unit_id));
  const consumed = new Set(ledger.consumed_envelopes);
  const holdOf = personalHolds(facts, heldElsewhere);
  for (const unit_id of event.unit_ids) {
    const no = (reason: string, message: string) => incompatible(reason, message, { unit_id });
    if (!members.has(unit_id))
      return no("UNIT_NOT_A_MEMBER", "this person is not recorded in this formation itself");
    if (!present.has(unit_id))
      return no("UNIT_NOT_IN_LEDGER", "the ledger does not hold this unit");
    const hold = holdOf(unit_id);
    if (hold)
      return no(
        hold,
        hold === "UNIT_OCCUPIED"
          ? "a current occupancy record holds this unit"
          : "a player character's death is never ruled here",
      );
    if (facts.has(namedActorExistenceBasisKey(unit_id)))
      return no("UNIT_IS_NAMED_ACTOR", "a named actor's death is never ruled here");
    if (consumed.has(lossEnvelopeId(event.event_id, unit_id)))
      return no(
        "ENTRY_ALREADY_CONSUMED",
        "Population would take this entry for one it has counted",
      );
  }
  return null;
}

/** T2: the whole rule of a loss group. */
export function militaryLossCheck(
  group: CommitGroup,
  state: CampaignState,
  heldElsewhere: UnitHeld,
): Rejection | null {
  const record = group.writes
    .filter((w) => resolveKey(w.key)?.kind.id === "military_force_events")
    .map((w) => ForceEventRecordSchema.safeParse(w.value).data)[0];
  const eventsKey = militaryForceEventsKey(record?.ledger_id ?? "");
  const lossesKey = militaryLossRegisterKey(record?.ledger_id ?? "");
  const losses = group.writes.find((w) => w.key === lossesKey);
  if (
    !record ||
    !losses ||
    group.writes.length !== 2 ||
    !group.writes.some((w) => w.key === eventsKey)
  )
    return reject(
      "VALUE_INVALID",
      "a loss writes one ledger's force-event record and its loss register, together and nothing else",
    );
  for (const key of [eventsKey, lossesKey]) {
    if (!state.facts.has(key)) continue;
    const held = requirePrerequisite(group, state, key, "the record it adds to");
    if (isRejection(held)) return held;
  }
  const before = valueAt<ForceEventRecord>(state.facts, eventsKey)?.events ?? [];
  const event = record.events[before.length];
  if (
    !event ||
    record.events.length !== before.length + 1 ||
    !canonicalEqual(record.events.slice(0, -1), before)
  )
    return reject(
      "VALUE_INVALID",
      "one group records exactly one new event and leaves every earlier one exactly as it is",
    );
  const refused = eventCheck(group, state, record.ledger_id, event, heldElsewhere);
  if (refused) return refused;
  const earlier = valueAt<ConsequenceRegister>(state.facts, lossesKey)?.envelopes ?? [];
  return canonicalEqual(losses.value, registerAfterLoss(record.ledger_id, earlier, event))
    ? null
    : reject(
        "VALUE_INVALID",
        "the loss register gains exactly one cessation for each person the event names, and no other entry changes",
      );
}

/** The two values one new event leaves behind, derived from the committed records. */
export function lossWrites(facts: Facts, ledgerId: string, event: ForceEvent) {
  const eventsKey = militaryForceEventsKey(ledgerId);
  const lossesKey = militaryLossRegisterKey(ledgerId);
  return [
    {
      key: eventsKey,
      value: {
        ledger_id: ledgerId,
        events: [...(valueAt<ForceEventRecord>(facts, eventsKey)?.events ?? []), event],
        committer: { owner: OWNER_MILITARY, facet: FACET_MILITARY_LOSS },
      },
    },
    {
      key: lossesKey,
      value: registerAfterLoss(
        ledgerId,
        valueAt<ConsequenceRegister>(facts, lossesKey)?.envelopes ?? [],
        event,
      ),
    },
  ];
}

/** Every event of the ledger as committed. A point read. */
export const forceEvents = (facts: Facts, ledgerId: string): readonly ForceEvent[] =>
  valueAt<ForceEventRecord>(facts, militaryForceEventsKey(ledgerId))?.events ?? [];
