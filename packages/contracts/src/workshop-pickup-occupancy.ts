import { z } from "zod";
import { Id, Sha256, Version } from "./ids.ts";
import { canonicalJson } from "./json.ts";
import {
  FACET_POPULATION_PC_OCCUPANCY,
  FACET_POPULATION_WORKFORCE_SCOPE,
  popPcOccupancyKey,
  popPcRepresentationKey,
  popWorkforceScopeKey,
} from "./pc-collection.ts";
import { OWNER_POPULATION } from "./population.ts";
import { CanonicalTimeSchema, compareTime, timeEquals, type CanonicalTime } from "./temporal.ts";
import {
  WorkshopBasisSchema,
  WorkshopFactRefSchema,
  WorkshopPolicySchema,
} from "./workshop-opening.ts";
import {
  FACET_WORLD_WORKSHOP_PICKUP_POSSESSION,
  OriginalReceiptPinSchema,
  type WorldWorkshopPickupPossession,
} from "./workshop-pickup-possession.ts";
import {
  EntityId,
  FACET_PLAYER_CHARACTER_BINDING,
  FACET_WORLD_LOCUS,
  FactRefSchema,
  OWNER_ROLE_REGISTRY,
  OWNER_WORLD_STATE,
  PLAYER_CHARACTER_BINDING_KEY,
  Text,
  worldLocusKey,
  worldProfileKey,
} from "./world-foundation.ts";

/**
 * P5 S2 — the DORMANT Population workshop pickup handling-duration and occupancy foundation: inert shape and pure structural
 * checks only.
 *
 * Governing sources (exact pins live in the owner registry rule of the kind; none is a spec-lock pin):
 *   Sovereign ratification of P5 C1/C2 Release Authority and Handling, 4 Dec 2026, design only
 *   (https://app.notion.com/p/42c20af901e081739818c15b0e4ac435, native pin 2026-12-04T06:54:40.838Z), whose C2 is controlled by
 *   BLUE P5 Assignment C §3 (https://app.notion.com/p/42c20af901e08174a37df85889dbb57f, native edit 2026-12-04T05:57:29.312Z) as
 *   amended by RED clauses E-H (https://app.notion.com/p/42c20af901e081479e30d39815e800d6, native edit 2026-12-04T06:36:11.931Z);
 *   Temporal Resolution Kernel v2 §11 S-T3 (https://app.notion.com/p/3e020af901e081fb88e9f691748db990, native pin
 *   2026-10-23T09:37:46.817Z) as RED E specifies; the Q13 ratification (https://app.notion.com/p/42c20af901e08194b23acf73ffef6a23,
 *   native edit 2026-12-04T10:27:00.339Z), which is a production prerequisite and adopts no profile; the prior P5-A/P5-B
 *   ratification (https://app.notion.com/p/42c20af901e0812bae8dd26149ce0545), which remains governing.
 *
 * What this is: (1) the typed shape of the AUTHORED handling-duration source a profile would carry, with the pure derivation
 * D = reference_end - reference_start and its exact checks; and (2) the typed address and value of ONE Population occupancy fact
 * (ADVANCING; version 1 OPEN, one terminal version 2 CLOSED with three distinct typed arms) that a FUTURE, separately authorized
 * writer could record as "the one operative PC is occupied for the one earned handling interval (S, J] of its one accepted pickup
 * election". The sole storage address is `population-p5-pickup-occupancy/<pcId>`: one PC slot, with no re-open and no second
 * registration. The address lives in a namespace of its own, disjoint from every registered key space (the Population ledger,
 * close and Cohort addresses under `population/<id>/...` included), so no ledger or PC identifier is reserved and no key
 * resolves to two kinds. It is distinct from the legacy CPAA-C1 occupancy (`population-pc/<pcId>/occupancy`), whose schema is untouched.
 *
 * What this is NOT: no writer, endpoint, stage, provider, profile adoption, Q13 producer, roster enablement, runtime activation
 * or actual numerical calibration admits or supplies anything in S2 (see the reserved-address perimeter in the commit core). No
 * duration is adopted, defaulted, rounded or measured: the schema has no field in which a chat, host, fixture or presentation time
 * could be placed, which is the structural half of that exclusion (IA-02). Every comparison below establishes SHAPE, EXACT
 * EQUALITIES and EXACT ARITHMETIC only. None verifies an original receipt, an eligibility, a workforce scope, a premise as true,
 * an authored span's diegetic basis (judged at profile adoption) or any owner fact, and none adjudicates an outcome: a value that
 * passes is a well-shaped, internally consistent, NONCANONICAL fixture. Identifiers and field spellings are technical encodings of
 * the ratified clauses, not source literals; they await independent BLUE review.
 */

/** The namespace (first key segment) of the occupancy address; a namespace of its own, not an identifier of any other key space. */
export const POPULATION_WORKSHOP_PICKUP_OCCUPANCY_NAMESPACE = "population-p5-pickup-occupancy";
const OCCUPANCY_NAMESPACE = POPULATION_WORKSHOP_PICKUP_OCCUPANCY_NAMESPACE;

/** The Population facet of the pickup occupancy: a facet of its own, never the legacy PC occupancy facet (CPAA-C1) it is distinct from. */
export const FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY = "population_workshop_pickup_occupancy";
/** The registered fact kind id (the registry's `FactKind.id`). */
export const POPULATION_WORKSHOP_PICKUP_OCCUPANCY_KIND = "population_workshop_pickup_occupancy";
export const PICKUP_OCCUPANCY_OPEN = "OPEN";
export const PICKUP_OCCUPANCY_CLOSED = "CLOSED";
/** The three distinct typed terminal arms of version 2. UNKNOWN is not a terminal and has no arm. */
export const PICKUP_OCCUPANCY_ARM_POSSESSED = "POSSESSED";
export const PICKUP_OCCUPANCY_ARM_REFUSED = "REFUSED";
export const PICKUP_OCCUPANCY_ARM_UNSTARTED = "UNSTARTED";

/**
 * The one storage address of an occupancy: the operative PC only (one PC slot; never an act, request, version or release identity).
 *
 * A TECHNICAL ADDRESS ENCODING, not game law. The ratified source asks only for "an exclusive key"; the spelling is ours. The first
 * segment `population-p5-pickup-occupancy` is a namespace of its own: every registered Population address is anchored at
 * `population/`, `population-pc/` or `population-scope/`, so no registered pattern can match a key in this namespace and this
 * pattern can match no other registered key. A Population ledger, close or Cohort whose identifier is `p5-pickup-occupancy`, and a PC
 * whose identifier is `ledger` or `close`, keep their original addresses and their original meaning.
 */
export const populationWorkshopPickupOccupancyKey = (pcId: string): string =>
  `${OCCUPANCY_NAMESPACE}/${pcId}`;

const KEY_ID = "[A-Za-z0-9][A-Za-z0-9._:-]*";
const RESERVED_ADDRESS = new RegExp(`^${OCCUPANCY_NAMESPACE}(?:/|$)`, "u");
/**
 * The one registered address. No leaf of it is excluded: the namespace shares no key with any other registered kind, so every
 * registered key resolves to exactly one kind whatever the registry order is (the owner registry's `resolveKey` takes the first match).
 */
export const POPULATION_WORKSHOP_PICKUP_OCCUPANCY_ADDRESS = new RegExp(
  `^${OCCUPANCY_NAMESPACE}/(${KEY_ID})$`,
  "u",
);

/**
 * Whether a key lies in the reserved occupancy key space: exactly the new namespace, bare root and every descendant. Deliberately
 * wider than the one registered address pattern, so an alias or a sibling inside the namespace cannot be written by any owner or
 * under any admission policy while S2 is inert. It reserves NO identifier of any pre-existing key space.
 */
export const isPopulationWorkshopPickupOccupancyAddress = (key: string): boolean =>
  RESERVED_ADDRESS.test(key);

/** The PC of the one registered occupancy address, or null for any other key (including a sibling inside the reserved namespace). */
export const parsePopulationWorkshopPickupOccupancyKey = (
  key: string,
): { readonly pcId: string } | null => {
  const m = POPULATION_WORKSHOP_PICKUP_OCCUPANCY_ADDRESS.exec(key);
  return m ? { pcId: m[1]! } : null;
};

/**
 * The reserved-surface predicate of the DORMANT facet (S2): a write is reserved when it lies in the reserved key space OR carries
 * the occupancy facet, so neither a registered address nor a facet label can be used to reach the kind. It reads only the write's
 * own address and facet, never an admission, owner registry, extension binding or recorded policy, which is what lets the commit
 * core apply it identically to every admitted policy (canonical, legacy, extension-wrapped, historical or none).
 */
export const isReservedPopulationWorkshopPickupOccupancyWrite = (write: {
  readonly key: string;
  readonly facet: string;
}): boolean =>
  write.facet === FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY ||
  isPopulationWorkshopPickupOccupancyAddress(write.key);

/**
 * The first key of a group that touches the dormant surface, or undefined. A group labelled with the occupancy facet touches it
 * through any key it writes, and is refused even when it names none (the empty string stands for "no key").
 */
export const reservedPopulationWorkshopPickupOccupancyKey = (group: {
  readonly facet: string;
  readonly writes: readonly { readonly key: string; readonly facet: string }[];
}): string | undefined =>
  group.writes.find(isReservedPopulationWorkshopPickupOccupancyWrite)?.key ??
  (group.facet === FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY
    ? (group.writes[0]?.key ?? "")
    : undefined);

// ---------------------------------------------------------------------------------------------
// The authored handling-duration source (RED E / Assignment C §3 "Authored rule").
// ---------------------------------------------------------------------------------------------

const SortedUniqueIds = z
  .array(EntityId)
  .refine((a) => a.every((v, i) => i === 0 || a[i - 1]! < v), "ids are sorted and unique");

/** A duration is a canonical time that is positive. Zero has no representation. */
const PositiveDurationSchema = CanonicalTimeSchema.refine(
  (d) => d.value > 0,
  "a duration is positive",
);

/**
 * The exact premises a calibration is matched to, as the authoring record states them: the actual scenario, the accepted object
 * form and condition, the pickup position and the ordinary means, plus any other stated physical conditions (sorted, unique).
 * "Conditions match only when the pinned premises are equal. A changed or doubtful premise withholds the class." (RED E.) Equality
 * is canonical-JSON equality of this whole value, so no premise can differ silently.
 */
export const PickupHandlingPremisesSchema = z.strictObject({
  scenario_id: EntityId,
  object: z.strictObject({ output_class: EntityId, condition: EntityId }),
  pickup_position: EntityId,
  ordinary_means: EntityId,
  conditions: SortedUniqueIds,
});
export type PickupHandlingPremises = z.infer<typeof PickupHandlingPremisesSchema>;

/** One observable boundary of the reference span (the start of voluntary reach, or a stable grasp with the object held) and its authored coordinate. */
const ReferenceBoundarySchema = z.strictObject({ boundary: EntityId, at: CanonicalTimeSchema });

/**
 * The authored handling-duration source a profile would carry (Assignment C §3 "Authored rule", RED E): the exact premises, the
 * ONE canonical common unit, independently authored reference start and end, and the coarse context band with its diegetic floor
 * and basis. Every field is authored: nothing is defaulted, measured or inferred, and there is no field in which an elapsed chat, a
 * host measurement, a fixture constant, a collection-cycle attestation or a time of presentation could be placed. The context band
 * is an opaque authored identifier: Temporal §11 names a "coarse context-banded" floor but fixes no band vocabulary, and none is
 * invented here. Whether the diegetic basis is sound is judged at profile adoption, never by this module.
 */
export const PickupHandlingDurationSourceSchema = z
  .strictObject({
    schema_version: z.literal(1),
    source_id: EntityId,
    premises: PickupHandlingPremisesSchema,
    /** the one canonical unit of the reference span, the floor and every interval derived from it */
    unit: Id,
    reference: z.strictObject({ start: ReferenceBoundarySchema, end: ReferenceBoundarySchema }),
    /** Temporal §11 (RED E): the coarse context band and the diegetic duration floor for this exact handling, with its basis */
    band: z.strictObject({
      context_band: EntityId,
      floor: CanonicalTimeSchema,
      basis: Text,
    }),
    /** the independently reviewable diegetic basis for both bounds of the reference span */
    basis: Text,
  })
  .superRefine((s, ctx) => {
    const message = pickupHandlingDurationSourceViolation(s);
    if (message) ctx.addIssue({ code: "custom", message, path: ["reference"] });
  });
export type PickupHandlingDurationSource = z.infer<typeof PickupHandlingDurationSourceSchema>;

/**
 * The exact structural rules of an authored duration source. Returns the first violated rule, or null:
 *  - one canonical unit for the start, the end and the floor (a unit is never converted, scaled or rounded);
 *  - the two boundaries are two distinct observable boundaries;
 *  - D = end - start is strictly positive (zero and negative have no representation);
 *  - the floor is positive (a zero floor is the solitary-handling exemption C2 expressly does not grant) and D >= floor.
 * It reads no clock and verifies no basis.
 */
export function pickupHandlingDurationSourceViolation(
  s: PickupHandlingDurationSource,
): string | null {
  const { start, end } = s.reference;
  if (start.at.unit !== s.unit || end.at.unit !== s.unit || s.band.floor.unit !== s.unit)
    return "the reference start, end and floor are all in the one canonical unit of the source";
  if (start.boundary === end.boundary)
    return "the reference start and end are two distinct observable boundaries";
  if (end.at.value < start.at.value)
    return "the reference end precedes its start: a duration cannot be negative";
  if (end.at.value === start.at.value)
    return "the reference span is zero: D = end - start must be positive";
  if (s.band.floor.value <= 0)
    return "the diegetic floor is positive: a zero floor is the solitary-handling exemption that is not granted";
  if (end.at.value - start.at.value < s.band.floor.value)
    return "D is below the diegetic floor of its context band";
  return null;
}

/**
 * D = reference_end - reference_start, exactly, in the source's one canonical unit; or the violated rule. Both coordinates are
 * non-negative safe integers, so the difference is exact: there is no rounding, scaling or implicit floor anywhere.
 */
export function derivePickupHandlingDuration(
  s: PickupHandlingDurationSource,
):
  { readonly ok: true; readonly duration: CanonicalTime } | { readonly ok: false; reason: string } {
  const message = pickupHandlingDurationSourceViolation(s);
  if (message) return { ok: false, reason: message };
  return {
    ok: true,
    duration: { unit: s.unit, value: s.reference.end.at.value - s.reference.start.at.value },
  };
}

// ---------------------------------------------------------------------------------------------
// The occupancy value.
// ---------------------------------------------------------------------------------------------

/** The operative PC binding: the one Role Registry slot (the same pin the S0 possession and the S1 release carry). */
const BindingPinSchema = WorkshopFactRefSchema.extend({
  owner: z.literal(OWNER_ROLE_REGISTRY),
  facet: z.literal(FACET_PLAYER_CHARACTER_BINDING),
  key: z.literal(PLAYER_CHARACTER_BINDING_KEY),
});
/** The world's locus fact as read at the cut (its version is the "same-locus version"). */
const LocusPinSchema = WorkshopFactRefSchema.extend({
  owner: z.literal(OWNER_WORLD_STATE),
  facet: z.literal(FACET_WORLD_LOCUS),
});
/** Population's own determination of the PC's relation to its aggregate workforce (the existing record, reused). */
const RepresentationPinSchema = WorkshopFactRefSchema.extend({
  owner: z.literal(OWNER_POPULATION),
  facet: z.literal(FACET_POPULATION_PC_OCCUPANCY),
});
/** Population's current complete workforce scope for the PC's locality (the existing record, reused). */
const WorkforceScopePinSchema = WorkshopFactRefSchema.extend({
  owner: z.literal(OWNER_POPULATION),
  facet: z.literal(FACET_POPULATION_WORKFORCE_SCOPE),
});
/** The successful original possession (S0), at its sole version. */
const PossessionPinSchema = WorkshopFactRefSchema.extend({
  owner: z.literal(OWNER_WORLD_STATE),
  facet: z.literal(FACET_WORLD_WORKSHOP_PICKUP_POSSESSION),
  version: z.literal(1),
});

/**
 * The legacy CPAA-C1 PC occupancy slot as read at the cut: registration proves no existing PC occupancy slot is OPEN. `OPEN` has no
 * representation here. `ABSENT` is version 0; `NOT_OPEN` pins a version of at least 1. Whether the pinned slot really is absent or
 * released is the later writer stage's verification against the original fact; this states only the claim the registration makes.
 */
const LegacySlotReadSchema = z
  .strictObject({
    key: z.string().min(1),
    state: z.enum(["ABSENT", "NOT_OPEN"]),
    version: Version,
  })
  .superRefine((r, ctx) => {
    if ((r.state === "ABSENT") !== (r.version === 0))
      ctx.addIssue({
        code: "custom",
        message: "an absent slot is version 0 and a slot that exists is version 1 or more",
        path: ["version"],
      });
  });

/**
 * The interval of the one handling, with each of its instants carried under its OWN identity and role (RED A/B clause 3, RED C2-F):
 *
 *  - I (`ordered_cut`): the canonical time of the earned FIRST-OPTION ORDERED CUT, before any PAUSED or INTERRUPTED outcome. It is
 *    pinned to the original fact that records that cut. It is NOT the time of the accepted election, NOT the receipt of its commit
 *    and NOT the reconciled discharge: the election is a later, separate step (clause 4), and nothing here infers that the cut, the
 *    player's choice, its receipt and the reconciliation share an instant, a fact or a group.
 *  - S (`start`): the canonical time of the RECONCILED DISCHARGE, S >= I (equality is allowed, never assumed), pinned by its own
 *    structural witness (`reconciliation`), a different pin from the cut and from the election's.
 *  - D (`duration`): the derived positive duration; J (`end`) = S + D the result boundary, all in one canonical unit.
 *
 * The interval (S, J] is ordinary Temporal advance and nothing here interrupts, credits partially or cancels it. The witnesses are
 * shape-only references: whether each pinned fact really is the earned cut or the reconciliation is judged by the later verifier
 * against the original owner fact, and no new receipt, writer or authority is created by carrying them.
 */
const IntervalSchema = z.strictObject({
  ordered_cut: z.strictObject({ at: CanonicalTimeSchema, pin: WorkshopFactRefSchema }),
  start: CanonicalTimeSchema,
  reconciliation: WorkshopFactRefSchema,
  duration: PositiveDurationSchema,
  end: CanonicalTimeSchema,
});
type Interval = z.infer<typeof IntervalSchema>;

/**
 * The exact rules of an interval against the authored source it rests on. Returns the first violated rule, or null:
 * one canonical unit throughout; S >= I (I the earned first-option ordered cut, S the reconciled discharge); the duration is exactly
 * the source's D; J = S + D exactly and representable. Whether the pinned witnesses are the original facts is not judged here.
 */
export function pickupHandlingIntervalViolation(
  interval: Interval,
  source: PickupHandlingDurationSource,
): string | null {
  const derived = derivePickupHandlingDuration(source);
  if (!derived.ok) return `the duration source is invalid: ${derived.reason}`;
  const times = [interval.ordered_cut.at, interval.start, interval.duration, interval.end];
  if (times.some((t) => t.unit !== source.unit))
    return "I, S, D and J are all in the one canonical unit of the duration source";
  const order = compareTime(interval.start, interval.ordered_cut.at);
  if (order === null || order < 0)
    return "S is the reconciled discharge time and is not before I, the earned first-option ordered cut";
  if (!timeEquals(interval.duration, derived.duration))
    return "the interval's duration is not exactly the source's D";
  if (interval.start.value > Number.MAX_SAFE_INTEGER - derived.duration.value)
    return "J = S + D is not exactly representable";
  if (interval.end.value !== interval.start.value + derived.duration.value)
    return "J is not exactly S + D";
  return null;
}

/** The fields common to both versions: the ORIGINAL identity, read basis and interval, immutable once registered. */
const bodyFields = {
  schema_version: z.literal(1),
  /** campaign, adopted profile (id and raw digest) and the original policy/history identity the lineage is judged under */
  campaign_id: EntityId,
  profile: z.strictObject({ profile_id: EntityId, raw_sha256: Sha256 }),
  policy: WorkshopPolicySchema,
  /**
   * the operative PC and the Role Registry binding slot that identifies it (the one slot the S0 possession and the S1 release pin).
   * The pin establishes WHICH PC and WHICH binding version this registration was read under. It is NOT claimed to prove that the PC
   * has standing for the election: whatever source fact the ratified rule requires for that standing is a separate original fact,
   * verified later against its owner, and where no existing source maps it, it remains an unresolved production prerequisite here.
   */
  pc: z.strictObject({ pc_id: EntityId, binding: BindingPinSchema }),
  locality: z.strictObject({ world: FactRefSchema, locus: FactRefSchema }),
  /** the ORIGINAL election (clause 4, after the cut): the genuine player choice, the accepted action and the receipt of the commit that durably accepted it */
  election: z.strictObject({
    choice: WorkshopFactRefSchema,
    action: WorkshopFactRefSchema,
    accepted: OriginalReceiptPinSchema,
  }),
  /** the single cut every read below was made at, and the versions read there (a same-cut absence/version check admits one occupant) */
  read: z.strictObject({
    basis: WorkshopBasisSchema,
    locus: LocusPinSchema,
    occupancy: z.strictObject({
      legacy: LegacySlotReadSchema,
      pickup: z.strictObject({ key: z.string().min(1), version: z.literal(0) }),
    }),
  }),
  /**
   * Population's independent, CURRENT determination of the PC as outside the aggregate workforce and the complete workforce scope
   * it rests on. `OUTSIDE_AGGREGATE` is the only status that has a representation: INCLUDED and UNKNOWN withhold, so neither can
   * be written into this shape.
   */
  workforce: z.strictObject({
    status: z.literal("OUTSIDE_AGGREGATE"),
    determination: RepresentationPinSchema,
    scope: WorkforceScopePinSchema,
  }),
  /** the premises pinned from the original owner facts at the cut: they must equal the authored source's exactly */
  premises: PickupHandlingPremisesSchema,
  /** the authored duration source (its digest is computed by the engine, never here) */
  duration: z.strictObject({ source_sha256: Sha256, source: PickupHandlingDurationSourceSchema }),
  interval: IntervalSchema,
};
type BodyShape = { [K in keyof typeof bodyFields]: z.infer<(typeof bodyFields)[K]> };

/** Whether two pins name the same fact (owner, facet and key). */
const sameFact = (
  a: { readonly owner: string; readonly facet: string; readonly key: string },
  b: { readonly owner: string; readonly facet: string; readonly key: string },
): boolean => a.owner === b.owner && a.facet === b.facet && a.key === b.key;

/** Whether two pins are one and the same pin: owner, facet, key, version and commit group (a fact at two versions is two pins). */
const samePin = (
  a: {
    readonly owner: string;
    readonly facet: string;
    readonly key: string;
    readonly version: number;
    readonly group_id: string;
  },
  b: {
    readonly owner: string;
    readonly facet: string;
    readonly key: string;
    readonly version: number;
    readonly group_id: string;
  },
): boolean => sameFact(a, b) && a.version === b.version && a.group_id === b.group_id;

/**
 * The evidence pins whose ROLES must stay separate: the election's choice and action, the earned first-option ordered cut and the
 * reconciled-discharge witness. Substituting one role's pin for another's (the cut offered as the election, the reconciliation as
 * the cut, and so on) is refused; nothing here says that any of them is the right original fact.
 */
const rolePins = (v: BodyShape) =>
  [
    { role: "election choice", pin: v.election.choice },
    { role: "election action", pin: v.election.action },
    { role: "earned first-option ordered cut", pin: v.interval.ordered_cut.pin },
    { role: "reconciled-discharge witness", pin: v.interval.reconciliation },
  ] as const;

/** Key-independent internal consistency of one occupancy value. Returns the violated rule, or null. */
const bodyViolation = (v: BodyShape): string | null => {
  const world = v.locality.world.entity_id;
  const pcId = v.pc.pc_id;
  if (v.locality.world.fact_key !== worldProfileKey(world))
    return "the world reference is the world's profile";
  if (v.locality.locus.fact_key !== worldLocusKey(world, v.locality.locus.entity_id))
    return "the locus reference is a locus of the same world";
  if (v.read.locus.key !== worldLocusKey(world, v.locality.locus.entity_id))
    return "the locus read at the cut is the pinned locus of the same world";
  if (v.read.occupancy.legacy.key !== popPcOccupancyKey(pcId))
    return "the legacy occupancy slot read is the operative PC's own slot";
  if (v.read.occupancy.pickup.key !== populationWorkshopPickupOccupancyKey(pcId))
    return "the pickup occupancy slot read is the operative PC's own slot";
  if (v.workforce.determination.key !== popPcRepresentationKey(pcId))
    return "the OUTSIDE_AGGREGATE determination is Population's determination of the operative PC";
  if (v.workforce.scope.key !== popWorkforceScopeKey(world, v.locality.locus.entity_id))
    return "the workforce scope is the scope of this world's locus";
  if (sameFact(v.workforce.determination, v.workforce.scope))
    return "the determination and the workforce scope are two different facts";
  if (sameFact(v.election.choice, v.election.action))
    return "the election's choice and its accepted action are two different facts";
  if (v.election.accepted.group_id !== v.election.choice.group_id)
    return "the acceptance receipt is the receipt of the group that committed the choice";
  const roles = rolePins(v);
  for (let a = 0; a < roles.length; a++)
    for (let b = a + 1; b < roles.length; b++)
      if (samePin(roles[a]!.pin, roles[b]!.pin))
        return `the ${roles[a]!.role} and the ${roles[b]!.role} are two different roles and cannot be one and the same pin`;
  if (canonicalJson(v.premises) !== canonicalJson(v.duration.source.premises))
    return "the pinned premises are not the authored source's: a changed or doubtful premise withholds the class";
  const interval = pickupHandlingIntervalViolation(v.interval, v.duration.source);
  if (interval) return interval;
  const cut = compareTime(v.read.basis.at, v.interval.ordered_cut.at);
  if (cut === null || cut < 0)
    return "the read cut is in the interval's canonical unit and is not before the earned first-option ordered cut";
  return null;
};

export const PopulationWorkshopPickupOccupancyOpenSchema = z
  .strictObject({ status: z.literal(PICKUP_OCCUPANCY_OPEN), ...bodyFields })
  .superRefine((v, ctx) => {
    const message = bodyViolation(v);
    if (message) ctx.addIssue({ code: "custom", message, path: ["interval"] });
  });

/**
 * A pin on an original owner fact that fails a premise or invalidates the effect. Which owner holds it is not restricted here: the
 * sources fix no list, and a premise may be Population's own (the PC became included in the aggregate workforce). That the pinned fact
 * really fails the premise is re-derived by the later verifier from the original fact; the only structural bar is self-reference.
 */
const OriginalOwnerFactPinSchema = WorkshopFactRefSchema;

/**
 * The three distinct typed terminal arms of version 2. Each arm is a strict object with exactly the fields its outcome can name:
 * a REFUSED arm has no field for a refusal receipt, so a World-State refusal fact cannot be synthesized (this grant creates none),
 * and no arm carries a timeout, a clearing, a reopen or an UNKNOWN outcome. Population records the outcome and adjudicates nothing.
 */
const TerminalSchema = z.discriminatedUnion("arm", [
  /** the original successful possession receipt, at the earned result boundary J */
  z.strictObject({
    arm: z.literal(PICKUP_OCCUPANCY_ARM_POSSESSED),
    possession: PossessionPinSchema,
    receipt: OriginalReceiptPinSchema,
    earned_at: CanonicalTimeSchema,
  }),
  /** the refused result at J, pinning the original owner facts that invalidated the effect so history can re-derive the ineligibility */
  z.strictObject({
    arm: z.literal(PICKUP_OCCUPANCY_ARM_REFUSED),
    at: CanonicalTimeSchema,
    invalidating: z.array(OriginalOwnerFactPinSchema).min(1),
  }),
  /** the proved unstarted terminal: the positively failed original premise, pinned from its original owner, and the actual earned time */
  z.strictObject({
    arm: z.literal(PICKUP_OCCUPANCY_ARM_UNSTARTED),
    failed_premise: OriginalOwnerFactPinSchema,
    earned: CanonicalTimeSchema,
  }),
]);
type Terminal = z.infer<typeof TerminalSchema>;

const pinSortKey = (p: {
  readonly owner: string;
  readonly facet: string;
  readonly key: string;
  readonly version: number;
}): string =>
  `${p.owner}\u0000${p.facet}\u0000${p.key}\u0000${String(p.version).padStart(16, "0")}`;

const POSSESSION_KEY = /^world\/([^/]+)\/pickup-possession\/([^/]+)$/u;

/** The structural rules of a terminal arm against the immutable body. Returns the violated rule, or null. */
const terminalViolation = (v: BodyShape, t: Terminal): string | null => {
  const world = v.locality.world.entity_id;
  switch (t.arm) {
    case PICKUP_OCCUPANCY_ARM_POSSESSED: {
      if (!timeEquals(t.earned_at, v.interval.end))
        return "a successful terminal is earned at exactly J";
      const m = POSSESSION_KEY.exec(t.possession.key);
      if (!m || m[1] !== world)
        return "the possession is the one S0 possession address of this world";
      if (t.receipt.group_id !== t.possession.group_id)
        return "the possession receipt is the receipt of the group that committed the possession";
      if (t.receipt.revision <= v.read.basis.journal_revision)
        return "the possession commit follows the registration's read cut";
      return null;
    }
    case PICKUP_OCCUPANCY_ARM_REFUSED: {
      if (!timeEquals(t.at, v.interval.end)) return "a refused terminal is at exactly J";
      const sorted = t.invalidating.every(
        (p, i) => i === 0 || pinSortKey(t.invalidating[i - 1]!) < pinSortKey(p),
      );
      if (!sorted) return "the invalidating facts are sorted and unique";
      return null;
    }
    case PICKUP_OCCUPANCY_ARM_UNSTARTED: {
      const order = compareTime(t.earned, v.interval.ordered_cut.at);
      if (order === null || order < 0)
        return "the earned time is in the interval's canonical unit and is not before the earned first-option ordered cut";
      return null;
    }
  }
};

export const PopulationWorkshopPickupOccupancyClosedSchema = z
  .strictObject({
    status: z.literal(PICKUP_OCCUPANCY_CLOSED),
    ...bodyFields,
    terminal: TerminalSchema,
  })
  .superRefine((v, ctx) => {
    const message = bodyViolation(v) ?? terminalViolation(v, v.terminal);
    if (message) ctx.addIssue({ code: "custom", message, path: ["terminal"] });
  });

export const PopulationWorkshopPickupOccupancySchema = z.discriminatedUnion("status", [
  PopulationWorkshopPickupOccupancyOpenSchema,
  PopulationWorkshopPickupOccupancyClosedSchema,
]);
export type PopulationWorkshopPickupOccupancy = z.infer<
  typeof PopulationWorkshopPickupOccupancySchema
>;

/** One occupancy fact as a store would hold it: its address, its fact version, the group that committed it and its value. */
export interface PopulationWorkshopPickupOccupancyRecord {
  readonly key: string;
  readonly version: number;
  readonly group_id: string;
  readonly value: PopulationWorkshopPickupOccupancy;
}

// ---------------------------------------------------------------------------------------------
// Pure structural comparisons. Each returns the first violated rule, or null. None writes, reads a clock, verifies a receipt,
// resolves an owner, judges an eligibility or infers authority from a string.
// ---------------------------------------------------------------------------------------------

/** The equality/identity rule between an occupancy's ADDRESS and its value: the address PC is the value's. A key outside the one registered address is itself a violation. */
export function populationWorkshopPickupOccupancyIdentityViolation(
  key: string,
  value: PopulationWorkshopPickupOccupancy,
): string | null {
  const parsed = parsePopulationWorkshopPickupOccupancyKey(key);
  if (!parsed) return "the key is not the one registered occupancy address";
  if (value.pc.pc_id !== parsed.pcId) return "PC does not match the key";
  return null;
}

/** Whether a pin is the one Role Registry PC-binding fact itself: its exact owner, facet and key. */
const isRoleRegistryBindingFact = (p: {
  readonly owner: string;
  readonly facet: string;
  readonly key: string;
}): boolean =>
  p.owner === OWNER_ROLE_REGISTRY &&
  p.facet === FACET_PLAYER_CHARACTER_BINDING &&
  p.key === PLAYER_CHARACTER_BINDING_KEY;

/**
 * Structural self-reference: the occupancy appearing as its own cause, authority or outcome. STRUCTURAL ONLY (an address, facet or
 * commit group coinciding); whether any pinned owner fact really grants or proves anything is the later verifier's judgement.
 *
 * The PC binding slot is barred where it would be a FAKE election, cut, reconciliation or result cause (the choice, the action, the
 * earned cut, the reconciliation witness, the locus read, the workforce pins and the successful possession). It is NOT barred as an
 * invalidating or failed-premise pin: a changed PC binding (or its owner's version) is exactly the kind of original owner fact that
 * can invalidate the effect or fail a premise (the result rechecks the PC and its owner versions). There the exact Role Registry
 * binding fact is allowed, and only that exact fact; that the pinned version really is a change, and that the failure is proved, is the
 * later verifier's judgement against the original owner fact, never inferred from the key.
 */
export function populationWorkshopPickupOccupancySelfReferenceViolation(
  record: PopulationWorkshopPickupOccupancyRecord,
): string | null {
  const v = record.value;
  const causes: readonly {
    readonly owner: string;
    readonly facet: string;
    readonly key: string;
    readonly group_id: string;
  }[] = [
    v.election.choice,
    v.election.action,
    v.interval.ordered_cut.pin,
    v.interval.reconciliation,
    v.read.locus,
    v.workforce.determination,
    v.workforce.scope,
    ...(v.status === "CLOSED" && v.terminal.arm === PICKUP_OCCUPANCY_ARM_POSSESSED
      ? [v.terminal.possession]
      : []),
  ];
  const outcomes: readonly {
    readonly owner: string;
    readonly facet: string;
    readonly key: string;
    readonly group_id: string;
  }[] =
    v.status === "CLOSED"
      ? v.terminal.arm === PICKUP_OCCUPANCY_ARM_REFUSED
        ? v.terminal.invalidating
        : v.terminal.arm === PICKUP_OCCUPANCY_ARM_UNSTARTED
          ? [v.terminal.failed_premise]
          : []
      : [];
  for (const p of [...causes, ...outcomes, v.pc.binding]) {
    if (
      p.key === record.key ||
      (p.owner === OWNER_POPULATION && p.facet === FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY)
    )
      return "an occupancy cannot be its own cause, basis or outcome";
    if (p.group_id === record.group_id)
      return "an occupancy cannot be sourced from its own commit group";
  }
  for (const p of causes)
    if (p.key === PLAYER_CHARACTER_BINDING_KEY)
      return "the PC binding slot is not an election, cut, reconciliation, basis or result-cause fact";
  for (const p of outcomes)
    if (p.key === PLAYER_CHARACTER_BINDING_KEY && !isRoleRegistryBindingFact(p))
      return "the PC binding slot is the Role Registry's binding fact only";
  if (v.election.accepted.group_id === record.group_id)
    return "the acceptance receipt is a different commit from the occupancy";
  if (v.status === "CLOSED" && v.terminal.arm === PICKUP_OCCUPANCY_ARM_POSSESSED) {
    if (v.terminal.receipt.group_id === record.group_id)
      return "the possession receipt is a different commit from the occupancy that closes on it";
    if (v.terminal.possession.group_id === v.election.choice.group_id)
      return "the possession is a different commit from the election it results from";
  }
  return null;
}

/** Whether a record is internally well-formed as the version it claims: the status/version pairing and the address and self-reference rules. */
export function populationWorkshopPickupOccupancyRecordViolation(
  record: PopulationWorkshopPickupOccupancyRecord,
): string | null {
  const parsed = PopulationWorkshopPickupOccupancySchema.safeParse(record.value);
  if (!parsed.success) return "the value violates the occupancy contract";
  if (record.version === 1 && record.value.status !== PICKUP_OCCUPANCY_OPEN)
    return "version 1 is the OPEN record";
  if (record.version === 2 && record.value.status !== PICKUP_OCCUPANCY_CLOSED)
    return "version 2 is the CLOSED record";
  if (record.version !== 1 && record.version !== 2) return "an occupancy has only versions 1 and 2";
  const identity = populationWorkshopPickupOccupancyIdentityViolation(record.key, record.value);
  if (identity) return identity;
  return populationWorkshopPickupOccupancySelfReferenceViolation(record);
}

const BODY_FIELDS = [
  "schema_version",
  "campaign_id",
  "profile",
  "policy",
  "pc",
  "locality",
  "election",
  "read",
  "workforce",
  "premises",
  "duration",
  "interval",
] as const;

/**
 * The structural lifecycle transition (never a time, eligibility or outcome verdict). `prev` is the record currently at the address
 * (null when there is none) and `next` the record that would follow it: the first write is version 1 OPEN; the only successor is
 * one version 2 CLOSED of exactly that version 1, with an unchanged original identity, read basis and interval; version 2 is
 * terminal; a gap, a reopen, a second registration or any other successor is refused.
 */
export function populationWorkshopPickupOccupancyTransitionViolation(
  prev: PopulationWorkshopPickupOccupancyRecord | null,
  next: PopulationWorkshopPickupOccupancyRecord,
): string | null {
  const own = populationWorkshopPickupOccupancyRecordViolation(next);
  if (own) return own;
  if (prev === null)
    return next.version === 1 ? null : "the first write of an occupancy is version 1 OPEN";
  const before = populationWorkshopPickupOccupancyRecordViolation(prev);
  if (before) return `the prior record is invalid: ${before}`;
  if (next.key !== prev.key) return "a transition stays at one address";
  if (prev.value.status === PICKUP_OCCUPANCY_CLOSED) return "a closed occupancy is terminal";
  if (next.version !== prev.version + 1) return "an occupancy version advances by exactly one";
  if (next.value.status !== PICKUP_OCCUPANCY_CLOSED)
    return "the only successor of an open occupancy is its closure";
  if (next.group_id === prev.group_id) return "a successor is committed by a different group";
  for (const f of BODY_FIELDS)
    if (canonicalJson(next.value[f]) !== canonicalJson(prev.value[f]))
      return `the original registration is immutable: ${f} changed`;
  return null;
}

/**
 * Whether an occupancy repeats the digest of the authored duration source it embeds. The caller passes the source's canonical
 * digest (computed by the engine; this module computes no hash). A source altered after the digest was taken, or an occupancy that
 * pins another one, is refused. Consistency with a typed source only: never proof the source is the adopted one.
 */
export function populationWorkshopPickupOccupancyDurationDigestViolation(
  sourceSha256: string,
  value: PopulationWorkshopPickupOccupancy,
): string | null {
  return value.duration.source_sha256 === sourceSha256
    ? null
    : "the occupancy does not pin the duration source's digest";
}

/**
 * Duplicate and reuse across a set of occupancy records: one version at one address, a commit group shared by two records, one
 * accepted election registering two occupancies (no second registration), one possession closing two occupancies, and a second
 * address for one PC. Pure, and only over the records passed in.
 */
export function populationWorkshopPickupOccupancySetViolation(
  records: readonly PopulationWorkshopPickupOccupancyRecord[],
): string | null {
  const versions = new Set<string>();
  const groups = new Set<string>();
  const elections = new Map<string, string>();
  const possessions = new Map<string, string>();
  const pcs = new Map<string, string>();
  for (const r of records) {
    const slot = `${r.key}@${r.version}`;
    if (versions.has(slot)) return "a version is written once at an address";
    versions.add(slot);
    if (groups.has(r.group_id)) return "a commit group writes one occupancy record";
    groups.add(r.group_id);
    const v = r.value;
    const pcAddress = pcs.get(v.pc.pc_id);
    if (pcAddress !== undefined && pcAddress !== r.key) return "one PC has one occupancy address";
    pcs.set(v.pc.pc_id, r.key);
    const election = `${v.election.choice.key}|${v.election.action.key}`;
    const holder = elections.get(election);
    if (holder !== undefined && holder !== r.key)
      return "one accepted election registers one occupancy";
    elections.set(election, r.key);
    if (v.status === PICKUP_OCCUPANCY_CLOSED && v.terminal.arm === PICKUP_OCCUPANCY_ARM_POSSESSED) {
      const closed = possessions.get(v.terminal.possession.key);
      if (closed !== undefined && closed !== r.key) return "one possession closes one occupancy";
      possessions.set(v.terminal.possession.key, r.key);
    }
  }
  return null;
}

/**
 * Structural compatibility of an S0 possession with the CLOSED POSSESSED terminal of an occupancy: the closure pins this exact
 * possession address, version and commit group, the earned time is the possession's, and the possession repeats the occupancy's
 * campaign, profile digest, policy, PC binding and locality.
 *
 * WHAT THIS JOIN DOES NOT PROVE. Every comparison is an equality of fields the two values both carry. None of them is, or implies,
 * an identity of election or of object: the occupancy carries no conserved-object identity and the possession carries no election
 * identity, so no equality here shows that the possession's result cause is this occupancy's election, that the object handed over
 * is the object the PC elected to pick up, or that the acceptance and release the possession pins belong to that election. It
 * does not establish that the possession is original, that the receipt is genuine, that the PC was eligible or that anything was
 * handed over, and it orders nothing in time beyond the exact equality of J. The explicit receipt/cause binding between the
 * election and the original possession (the possession's own result cause, verified against the original owner facts) is a
 * runtime obligation of the later, separately authorized writer stage; nothing here carries or replaces it.
 */
export function populationWorkshopPickupOccupancyPossessionJoinViolation(
  possession: WorldWorkshopPickupPossession,
  record: PopulationWorkshopPickupOccupancyRecord,
): string | null {
  const own = populationWorkshopPickupOccupancyRecordViolation(record);
  if (own) return `the occupancy record is invalid: ${own}`;
  const v = record.value;
  if (record.version !== 2 || v.status !== PICKUP_OCCUPANCY_CLOSED)
    return "a possession is joined to the CLOSED version 2 occupancy";
  if (v.terminal.arm !== PICKUP_OCCUPANCY_ARM_POSSESSED)
    return "only the POSSESSED terminal joins a possession";
  const pin = v.terminal.possession;
  const world = possession.locality.world.entity_id;
  if (pin.key !== `world/${world}/pickup-possession/${possession.conserved_reference}`)
    return "the possession pin is the address derived from the possession's world and conserved reference";
  if (pin.version !== 1) return "the possession pin is version 1";
  if (v.terminal.receipt.group_id !== pin.group_id)
    return "the possession receipt is the receipt of the group that committed the possession";
  if (!timeEquals(possession.earned_at, v.terminal.earned_at))
    return "the possession's earned instant is not the occupancy's earned instant";
  if (!timeEquals(possession.earned_at, v.interval.end))
    return "the possession's earned instant is not J";
  if (possession.campaign_id !== v.campaign_id) return "campaign differs from the occupancy's";
  if (possession.profile_pin_sha256 !== v.profile.raw_sha256)
    return "profile digest differs from the occupancy's";
  if (canonicalJson(possession.policy) !== canonicalJson(v.policy))
    return "original policy identity differs from the occupancy's";
  if (canonicalJson(possession.pc) !== canonicalJson(v.pc))
    return "PC or binding differs from the occupancy's";
  if (canonicalJson(possession.locality) !== canonicalJson(v.locality))
    return "locality differs from the occupancy's";
  return null;
}
