import {
  PLAYER_CHARACTER_BINDING_KEY,
  TEMPORAL_ORIGIN_KEY,
  TemporalOriginSchema,
  WorldCorridorIntervalSchema,
  WorldCorridorSchema,
  worldCorridorIntervalKey,
  worldSetupClosureKey,
  type CommitGroup,
  type OwnerFact,
} from "@immortalis/contracts";
import { canonicalEqual } from "../hash.ts";
import { WORLD_CORRIDOR_INTERVAL_RULE, resolveKey } from "../owners/registry.ts";

/**
 * ACT-2 M1 (S1 v3 §3): the single statement of what the ONE atomic act that gives a directed corridor its authored travel interval must
 * be, judged against the facts as they stood BEFORE it. Admission applies it to the live prestate and load verification applies it
 * again to the historical prestate of the committed group, so the two cannot drift.
 *
 * A group under the pair citation (or writing the interval kind at all) is exactly two create-only writes: the unchanged topology-only
 * corridor and its interval fact. Between strict B2 and operative PC binding only: the setup closure and the committed clock origin
 * exist (initial actor presence is held by the setup phase fence), no PC binding does, the interval is in the committed origin's own
 * unit, it pins this very topology fact at its first version, and its cited author receipt and source version are the committing
 * group's own cause and basis (identical on both writes). That last check is trusted-boundary CONSISTENCY, not authentication: the
 * engine has no external signature oracle, so authorship authenticity is the Lane 2 intake's obligation.
 */
export interface IntervalPairViolation {
  readonly code:
    "VALUE_INVALID" | "VERSION_CONFLICT" | "REFERENCE_INVALID" | "PREREQUISITE_MISSING";
  readonly message: string;
  readonly details?: Record<string, unknown>;
}

type FactsView = Pick<ReadonlyMap<string, OwnerFact>, "get" | "has">;

const kindOf = (key: string) => resolveKey(key)?.kind.id;

/** Does the pair judgement apply to this group at all? (It writes the interval kind, or cites the pair rule.) */
export const isCorridorIntervalGroup = (group: CommitGroup): boolean =>
  group.writes.some((w) => kindOf(w.key) === "world_corridor_interval") ||
  canonicalEqual(group.rule, WORLD_CORRIDOR_INTERVAL_RULE);

export function corridorIntervalPairViolation(
  group: CommitGroup,
  facts: FactsView,
): IntervalPairViolation | null {
  const bad = (
    code: IntervalPairViolation["code"],
    message: string,
    details?: Record<string, unknown>,
  ): IntervalPairViolation =>
    details === undefined ? { code, message } : { code, message, details };
  const intervalWrites = group.writes.filter((w) => kindOf(w.key) === "world_corridor_interval");
  const topologyWrites = group.writes.filter((w) => kindOf(w.key) === "world_corridor");
  if (
    !canonicalEqual(group.rule, WORLD_CORRIDOR_INTERVAL_RULE) ||
    group.writes.length !== 2 ||
    topologyWrites.length !== 1 ||
    intervalWrites.length !== 1
  )
    return bad(
      "VALUE_INVALID",
      "an authored-interval corridor is one atomic group of exactly its topology fact and its interval fact, under its own citation",
    );
  const topologyWrite = topologyWrites[0]!;
  const intervalWrite = intervalWrites[0]!;
  if (topologyWrite.expected_version !== 0 || intervalWrite.expected_version !== 0)
    return bad(
      "VERSION_CONFLICT",
      "both facts are created once: neither is attached to or replaces a committed fact",
    );
  const topology = WorldCorridorSchema.safeParse(topologyWrite.value);
  const interval = WorldCorridorIntervalSchema.safeParse(intervalWrite.value);
  if (!topology.success || !interval.success)
    return bad(
      "VALUE_INVALID",
      "the pair's values are the topology-only corridor and the authored interval",
    );
  const c = topology.data;
  const i = interval.data;
  if (
    i.world.entity_id !== c.world.entity_id ||
    i.from.entity_id !== c.from.entity_id ||
    i.to.entity_id !== c.to.entity_id ||
    i.corridor.fact_key !== topologyWrite.key ||
    i.corridor.version !== 1 ||
    intervalWrite.key !==
      worldCorridorIntervalKey(c.world.entity_id, c.from.entity_id, c.to.entity_id)
  )
    return bad(
      "VALUE_INVALID",
      "the interval is of exactly the directed corridor written beside it: no reverse, other or later corridor",
    );
  if (
    i.author.receipt_id !== group.cause ||
    topologyWrite.basis !== intervalWrite.basis ||
    topologyWrite.secrecy !== intervalWrite.secrecy ||
    i.author.source_version !== intervalWrite.basis
  )
    return bad(
      "VALUE_INVALID",
      "the cited author receipt and source version are the committing group's own cause and basis, identical on both writes",
    );
  // the M1 window: after strict B2 (closure and committed clock origin; initial actor presence is held by the phase fence), before binding
  if (facts.has(PLAYER_CHARACTER_BINDING_KEY))
    return bad(
      "REFERENCE_INVALID",
      "an authored interval is established before the operative PC binding, never after it",
      { key: intervalWrite.key },
    );
  const closure = worldSetupClosureKey(c.world.entity_id);
  if (!facts.has(closure))
    return bad("PREREQUISITE_MISSING", "the strict setup closure is not committed", {
      key: closure,
    });
  const originFact = facts.get(TEMPORAL_ORIGIN_KEY);
  if (!originFact)
    return bad("PREREQUISITE_MISSING", "the committed clock origin is not committed", {
      key: TEMPORAL_ORIGIN_KEY,
    });
  const origin = TemporalOriginSchema.safeParse(originFact.value);
  if (!origin.success || origin.data.origin.unit !== i.interval.unit)
    return bad(
      "VALUE_INVALID",
      "the authored interval is in the committed clock origin's own unit: none is substituted",
      { key: intervalWrite.key },
    );
  return null;
}
