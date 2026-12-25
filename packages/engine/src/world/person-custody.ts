import {
  CaptureEventRecordSchema,
  FACET_WORLD_PERSON_CUSTODY,
  OWNER_MILITARY,
  OWNER_WORLD_STATE,
  PersonCustodySchema,
  PublicationSchema,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  UnitIdsSchema,
  fail,
  militaryCaptureEventsKey,
  openEpisode,
  personCustodyKey,
  type AssemblyRuling,
  type CanonicalTime,
  type CaptureEvent,
  type CommitGroup,
  type CustodyEpisode,
  type PersonCustody,
  type Publication,
  type Result,
} from "@immortalis/contracts";
import type { CampaignState } from "../commit/campaign-core.ts";
import { canonicalEqual } from "../hash.ts";
import { captureEvents, heldNow, takable } from "../military/capture.ts";
import { recordedDeaths, type UnitHeld } from "../military/loss.ts";
import { isRejection, reject, requirePrerequisite, type Rejection } from "../owners/rejection.ts";
import type { CampaignStore, CommitOutcome } from "../persistence/store.ts";
import { ownerGroup, replayOriginal, type CommitmentErrorCode } from "../population/commitment.ts";

/**
 * FORCE-2b — World-State's custody of a person (F22-MAT-1 §3; brief revision 2, C2, C3, C6): the one record that says somebody is held, and
 * the only writer of it. A group does one of two things, to people of one ledger and to all of them or none:
 *
 *  HOLD  opens one episode for exactly the people one committed Military event names, at that event's own time or not at all;
 *  END   closes the open episode of each person it names, as released or escaped, on the GM's ruling at the current time.
 *
 * The next records are derived here from the committed ones and compared whole, live and again on strict replay. So custody never stands
 * without its cause, an event never opens a second episode for anybody, and nothing earlier can change or go.
 */
const COMMITTER = { owner: OWNER_WORLD_STATE, facet: FACET_WORLD_PERSON_CUSTODY } as const;
type Freed = "RELEASED" | "ESCAPED";
type Ending = NonNullable<CustodyEpisode["ending"]>;

const opened = (
  before: PersonCustody | undefined,
  ledger_id: string,
  unit_id: string,
  event: CaptureEvent,
  recorded_by: string,
): PersonCustody => ({
  ledger_id,
  unit_id,
  episodes: [
    ...(before?.episodes ?? []),
    {
      state: "HELD",
      cause: { owner: OWNER_MILITARY, event_id: event.event_id },
      restraint: event.restraint,
      held_since: event.at,
      recorded_by,
      ending: null,
    },
  ],
  committer: COMMITTER,
});

const ended = (before: PersonCustody, state: Freed, ending: Ending): PersonCustody => ({
  ...before,
  episodes: [...before.episodes.slice(0, -1), { ...before.episodes.at(-1)!, state, ending }],
});

const no = (reason: string, message: string, unit_id?: string) =>
  reject("CLAIM_INCOMPATIBLE", message, { reason, ...(unit_id ? { unit_id } : {}) });

/** Why this person's custody cannot be ended, or null: they are not held, or their death ended it. */
function endingRefusal(facts: Pick<CampaignState["facts"], "get">, ledgerId: string) {
  const dead = recordedDeaths(facts, ledgerId);
  const held = heldNow(facts, ledgerId);
  return (unitId: string): Rejection | null =>
    dead.has(unitId)
      ? no("UNIT_DEAD", `${unitId} is recorded dead: nobody holds the dead`, unitId)
      : held(unitId)
        ? null
        : no("UNIT_NOT_HELD", `${unitId} is not held`, unitId);
}

function holdCheck(
  group: CommitGroup,
  state: CampaignState,
  next: readonly PersonCustody[],
  before: ReadonlyMap<string, PersonCustody>,
  now: CanonicalTime,
  heldElsewhere: UnitHeld,
): Rejection | null {
  const { ledger_id, episodes } = next[0]!;
  const recorded = requirePrerequisite(
    group,
    state,
    militaryCaptureEventsKey(ledger_id),
    "Military's record of the capture",
  );
  if (isRejection(recorded)) return recorded;
  const { events } = CaptureEventRecordSchema.parse(recorded.fact.value);
  const at = events.findIndex((e) => e.event_id === episodes.at(-1)!.cause.event_id);
  const event = events[at];
  if (!event)
    return reject("PREREQUISITE_MISSING", "custody rests on a capture Military has recorded", {
      reason: "NO_CAPTURE_EVENT",
    });
  if (!canonicalEqual(next.map((c) => c.unit_id).sort(), event.unit_ids))
    return reject(
      "VALUE_INVALID",
      "custody is taken of exactly the people its event names, all of them or none",
    );
  if (!canonicalEqual(event.at, now))
    return no("EVENT_TIME_PASSED", "custody begins at its event's own time, and that has passed");
  const takenSince = new Set(events.slice(at + 1).flatMap((e) => e.unit_ids));
  const refusalOf = takable(state.facts, ledger_id, heldElsewhere);
  for (const { unit_id } of next) {
    if (takenSince.has(unit_id))
      return no("NOT_LATEST_EVENT", `a later capture names ${unit_id}`, unit_id);
    const refused = refusalOf(unit_id);
    if (refused) return refused;
  }
  return next.every((c) =>
    canonicalEqual(c, opened(before.get(c.unit_id), ledger_id, c.unit_id, event, group.group_id)),
  )
    ? null
    : reject(
        "VALUE_INVALID",
        "one capture opens one episode for each person, exactly as its event states it, and nothing earlier changes",
      );
}

function endCheck(
  group: CommitGroup,
  state: CampaignState,
  next: readonly PersonCustody[],
  before: ReadonlyMap<string, PersonCustody>,
  now: CanonicalTime,
): Rejection | null {
  const { state: freed, ending } = next[0]!.episodes.at(-1)!;
  const refusalOf = endingRefusal(state.facts, next[0]!.ledger_id);
  for (const { unit_id } of next) {
    const refused = refusalOf(unit_id);
    if (refused) return refused;
  }
  if (ending!.recorded_by !== group.group_id || !canonicalEqual(ending!.at, now))
    return reject(
      "REFERENCE_INVALID",
      "an ending names the group that records it and stands at the canonical time it is ruled at, never another",
    );
  return next.every((c) =>
    canonicalEqual(c, ended(before.get(c.unit_id)!, freed as Freed, ending!)),
  )
    ? null
    : reject(
        "VALUE_INVALID",
        "one ruling ends the current episode of each person it names in the same way, and nothing earlier changes",
      );
}

/** IM-03: the whole rule of a custody group, on the state it is judged against. Live admission and strict replay share it. */
export function personCustodyGroupCheck(
  group: CommitGroup,
  state: CampaignState,
  heldElsewhere: UnitHeld,
): Rejection | null {
  const next: PersonCustody[] = [];
  const before = new Map<string, PersonCustody>();
  for (const w of group.writes) {
    const c = PersonCustodySchema.safeParse(w.value).data;
    if (!c || c.ledger_id !== (next[0] ?? c).ledger_id)
      return reject(
        "VALUE_INVALID",
        "a custody group writes lawful records of one ledger's people",
      );
    if (w.key !== personCustodyKey(c.ledger_id, c.unit_id))
      return reject("KEY_NOT_ADMITTED", "a custody record is at its own person's key", {
        key: w.key,
      });
    next.push(c);
    if (!state.facts.has(w.key)) continue;
    const held = requirePrerequisite(group, state, w.key, "the custody record it adds to");
    if (isRejection(held)) return held;
    before.set(c.unit_id, PersonCustodySchema.parse(held.fact.value));
  }
  const clock = requirePrerequisite(
    group,
    state,
    TEMPORAL_STATE_KEY,
    "the canonical temporal state",
  );
  if (isRejection(clock)) return clock;
  const now = TemporalStateSchema.parse(clock.fact.value).canonical_time;
  if (next.length === 0)
    return reject("VALUE_INVALID", "a custody group names at least one person");
  return openEpisode(next[0])
    ? holdCheck(group, state, next, before, now, heldElsewhere)
    : endCheck(group, state, next, before, now);
}

type Outcome = Promise<Result<CommitOutcome, CommitmentErrorCode>>;

/** World-State's owner path. Each act is one atomic group, and an exact retry returns the original receipt. */
export class PersonCustodyAdapter {
  readonly #store: CampaignStore;
  constructor(store: CampaignStore) {
    this.#store = store;
  }

  /** Takes into custody everyone the committed event names. The caller adds nothing: what is recorded is the event's own. */
  hold(input: Publication & { readonly ledger_id: string; readonly event_id: string }): Outcome {
    const { ledger_id, event_id, ...rest } = input;
    const p = PublicationSchema.safeParse(rest);
    if (!p.success) return Promise.resolve(fail("INPUT_INVALID", "publication failed validation"));
    const replayed = replayOriginal(this.#store, p.data, (g) =>
      this.#written(g).every(
        (c) => c?.ledger_id === ledger_id && openEpisode(c)?.cause.event_id === event_id,
      ),
    );
    if (replayed) return replayed;
    const event = captureEvents(this.#facts, ledger_id).find((e) => e.event_id === event_id);
    if (!event)
      return Promise.resolve(
        fail("PREREQUISITE_MISSING", "custody rests on a capture Military has recorded", {
          reason: "NO_CAPTURE_EVENT",
        }),
      );
    const held = heldNow(this.#facts, ledger_id);
    const records = event.unit_ids.map((unit_id) => ({
      unit_id,
      before: this.#custody(ledger_id, unit_id),
    }));
    // the record's own contract refuses these as well; here the answer names the person
    for (const { unit_id, before } of records) {
      if (held(unit_id))
        return this.#refuse(no("UNIT_HELD", `${unit_id} is already held`, unit_id));
      if (before?.episodes.some((e) => e.cause.event_id === event_id))
        return this.#refuse(
          no("EVENT_ALREADY_USED", `this capture has already held ${unit_id} once`, unit_id),
        );
      if (openEpisode(before))
        return this.#refuse(
          no("UNIT_DEAD", `${unit_id} is recorded dead and is never taken`, unit_id),
        );
    }
    return this.#commit(
      p.data,
      [militaryCaptureEventsKey(ledger_id)],
      records.map(({ unit_id, before }) =>
        opened(before, ledger_id, unit_id, event, p.data.group_id),
      ),
    );
  }

  /** The GM's ruling that these held people were released, or escaped, now. */
  end(
    input: Publication & {
      readonly ledger_id: string;
      readonly unit_ids: readonly string[];
      readonly state: Freed;
      readonly statement: string;
      readonly ruling: AssemblyRuling;
    },
  ): Outcome {
    const { ledger_id, unit_ids, state, statement, ruling, ...rest } = input;
    const p = PublicationSchema.safeParse(rest);
    const units = UnitIdsSchema.min(1).safeParse([...unit_ids].sort());
    if (!p.success || !units.success)
      return Promise.resolve(
        fail("INPUT_INVALID", "the publication or the people named failed validation"),
      );
    const replayed = replayOriginal(this.#store, p.data, (g) => {
      const written = this.#written(g);
      return (
        canonicalEqual(
          g.writes.map((w) => w.key),
          units.data.map((u) => personCustodyKey(ledger_id, u)),
        ) &&
        written.every((c) => {
          const last = c?.episodes.at(-1);
          return (
            last?.state === state &&
            last.ending?.statement === statement &&
            canonicalEqual(last.ending.ruling, ruling)
          );
        })
      );
    });
    if (replayed) return replayed;
    const clock = this.#store.getFact(TEMPORAL_STATE_KEY)?.value as
      { canonical_time: CanonicalTime } | undefined;
    if (!clock)
      return Promise.resolve(
        fail("PREREQUISITE_MISSING", "no canonical time is committed", {
          reason: "NO_CANONICAL_TIME",
        }),
      );
    const refusalOf = endingRefusal(this.#facts, ledger_id);
    for (const unit of units.data) {
      const refused = refusalOf(unit);
      if (refused) return this.#refuse(refused);
    }
    const ending = { statement, ruling, at: clock.canonical_time, recorded_by: p.data.group_id };
    return this.#commit(
      p.data,
      [],
      units.data.map((u) => ended(this.#custody(ledger_id, u)!, state, ending)),
    );
  }

  readonly #facts = { get: (key: string) => this.#store.getFact(key) };

  readonly #refuse = (r: Rejection): Outcome => Promise.resolve({ ok: false, error: r });

  readonly #written = (g: CommitGroup) =>
    g.writes.map((w) => PersonCustodySchema.safeParse(w.value).data);

  #custody(ledgerId: string, unitId: string): PersonCustody | undefined {
    return this.#store.getFact(personCustodyKey(ledgerId, unitId))?.value as
      PersonCustody | undefined;
  }

  #commit(p: Publication, reads: readonly string[], records: readonly PersonCustody[]): Outcome {
    const writes = records.map((value) => ({
      key: personCustodyKey(value.ledger_id, value.unit_id),
      value,
    }));
    const existing = writes.map((w) => w.key).filter((k) => this.#store.getFact(k));
    return this.#store.commit(
      ownerGroup(
        this.#store,
        "world_person_custody",
        p,
        [...reads, TEMPORAL_STATE_KEY, ...existing],
        writes,
      ),
    );
  }
}
