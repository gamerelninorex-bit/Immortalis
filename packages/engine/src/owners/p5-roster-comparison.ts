import { CommitGroupSchema, type CommitGroup } from "@immortalis/contracts";
import { canonicalEqual } from "../hash.ts";
import { resolveKey } from "./registry.ts";

/**
 * P5-S4 / WAIT-6 — the DORMANT closed whole-group roster comparison mechanism.
 *
 * What it is: a pure, synchronous, nonwriting comparison of ONE presented commit group against a finite list of entries. Each entry
 * carries the NATIVE derivation of the complete group its producer would publish at the exact cut (the same derivation the producer
 * itself uses, never a reimplementation of it). A presented group matches only when it is canonically equal, field for field and
 * member for member, to exactly one entry's complete derived group: owner, facet, kind, key, value, expected version, cause, group
 * and intent identity, rule, authority, reads, dependencies and every write member. Equality is the existing `canonicalEqual`; the
 * group is parsed with the unchanged strict `CommitGroupSchema`; kinds are resolved with the existing key registry.
 *
 * Operation identity. A commit group carries no operation discriminator, and nothing here reads one from the presented group or
 * trusts a label a caller attaches to it. The operation named in a result is the one the MATCHED ENTRY declares for the derivation
 * it carries; a group that differs from that derivation in any field is not that operation, whatever it is called.
 *
 * What it is not (Q13 ratification 2026-12-04 and the C1/C2 clause D roster, design only, construction HOLD for everything below):
 *  - not a roster ENFORCEMENT: it is deliberately NOT exported from the engine index, is called by no admission, extension, commit,
 *    persistence, replay or history path, and adopts no profile, no roster source and no producer;
 *  - not a receipt, permission, qualification, adoption or eligibility verdict. A MATCHED result states only that THIS presented
 *    group equals THIS entry's derivation at THIS cut under THESE caller-supplied premises (profile digest, cut, qualified producer
 *    names, derivations). The premises are not proof of adopted profile bytes, an author, a sealed roster, an original receipt, a
 *    first-write lineage, a clock, a historical policy or lawful admission;
 *  - not a default positive: an empty or malformed roster, a premise that does not agree, an unregistered or wildcard key, a group
 *    no entry's slot covers, a group no entry derives exactly, and more than one exact derivation ALL withhold, naming why. So does
 *    ANY same-slot entry whose derivation cannot be fully evaluated (it throws, derives nothing, or derives an incomplete, malformed,
 *    wildcard, wrong-slot or wrong-campaign group), even beside one exact match: an unresolved derivation is not evidence that its
 *    group is absent, and no rule of absence is made here. Only a same-slot entry that was fully derived and is unequal is ruled
 *    out. There is no wildcard, subset, prefix, catalogue expansion or partial match;
 *  - not a writer: it holds no store, makes no commit, mints no identity and persists nothing.
 *
 * Work. Matching is bounded by the roster: one pass over its entries, one derivation per entry whose declared slot equals the
 * presented group's, one canonical comparison per derived group. It reads no state of its own, so nothing about unrelated world
 * history can add to it (an entry's own derivation is the producer's cost and is counted only as a call).
 */

// ---------------------------------------------------------------------------------------------
// Premises and results.
// ---------------------------------------------------------------------------------------------

/** The cut a roster is compared at: the campaign and committed revision of the one view every entry derives from. */
export interface RosterCut {
  readonly campaign_id: string;
  readonly revision: number;
}

/** What a key resolves to: the registered kind's identity, owner and facet (the shape of the existing registry's `FactKind`). */
export interface RosterKind {
  readonly id: string;
  readonly owner: string;
  readonly facet: string;
}

/** Resolves a fact key to its registered kind. The default is the build's own key registry. */
export type RosterKindResolver = (key: string) => RosterKind | null | undefined;

/** The exact owner, facet and registered kinds an entry's group writes; `kinds` is sorted and unique. */
export interface RosterSlot {
  readonly owner: string;
  readonly facet: string;
  readonly kinds: readonly string[];
}

export interface RosterEntry<V extends RosterCut> {
  /** the operation the entry's producer derivation declares; the presented group is never asked for one */
  readonly operation: string;
  /** the native producer the entry stands for; it must be one of the roster's qualified producers */
  readonly producer: string;
  /** the exact slot of the group `derive` returns (checked against that group, so a wrong declaration only ever refuses) */
  readonly slot: RosterSlot;
  /**
   * The complete group the native producer derives from the view at the cut, or undefined when it derives none. It must be a pure
   * function of the view: it is called once per presentation at most and the comparison trusts nothing it returns except as a group
   * to compare, and re-checks that group (schema, keys, slot, campaign) before using it.
   */
  readonly derive: (view: V) => CommitGroup | undefined;
}

export interface ClosedRoster<V extends RosterCut> {
  /** the raw digest of the hypothetical profile the roster belongs to (lowercase hex sha256) */
  readonly profile_sha256: string;
  readonly cut: RosterCut;
  /** the finite list of producers named as qualified; every entry's producer must be one of them */
  readonly qualified_producers: readonly string[];
  readonly entries: readonly RosterEntry<V>[];
  /** defaults to the build's own key registry; a profile with more kinds supplies the resolver that knows them */
  readonly resolve_kind?: RosterKindResolver;
}

export interface RosterPresentation<V extends RosterCut> {
  /** the profile digest the presenter says this comparison is for; it must equal the roster's */
  readonly profile_sha256: string;
  /** the view at the cut: its own campaign and revision are the cut, and every entry derives from this one view */
  readonly view: V;
  /** the group under comparison. Untrusted: parsed strictly before anything else is read from it. */
  readonly group: unknown;
}

export type RosterRefusalCode =
  // the roster
  | "ROSTER_INVALID"
  | "ROSTER_EMPTY"
  | "ROSTER_DUPLICATE_OPERATION"
  | "PRODUCER_UNQUALIFIED"
  // the presentation
  | "PROFILE_MISMATCH"
  | "CUT_MISMATCH"
  // the presented group
  | "GROUP_MALFORMED"
  | "GROUP_KEY_WILDCARD"
  | "GROUP_KEY_UNREGISTERED"
  | "GROUP_KIND_OWNER_MISMATCH"
  | "NO_ENTRY_FOR_SLOT"
  // an entry's derivation
  | "DERIVATION_UNRESOLVED"
  | "DERIVATION_FAILED"
  | "EXPECTED_NOT_COMPLETE"
  | "EXPECTED_SLOT_MISMATCH"
  // the comparison
  | "NO_MATCH"
  | "AMBIGUOUS_MATCH";

export interface RosterRefusal {
  readonly code: RosterRefusalCode;
  readonly message: string;
  /** the entry's operation, when the refusal concerns one entry */
  readonly operation?: string;
  /** the fact key concerned, when one is */
  readonly key?: string;
  /** NO_MATCH only: the parts of the group that differ from this entry's derivation, in a fixed order */
  readonly differs?: readonly string[];
}

/** Deterministic operation counts: what the call actually did, so growth can be measured and pinned. */
export interface RosterWork {
  readonly entries_examined: number;
  readonly slot_comparisons: number;
  /** calls of an entry's native derivation: one per entry whose declared slot equals the presented group's, at most */
  readonly derivations: number;
  readonly schema_parses: number;
  readonly kind_resolutions: number;
  /** equality tests between a derived group and the presented one */
  readonly canonical_comparisons: number;
  /** field comparisons made only to say what differs in a refusal */
  readonly difference_comparisons: number;
}

export interface RosterAccountedMember {
  readonly key: string;
  readonly owner: string;
  readonly facet: string;
  readonly kind_id: string;
  readonly expected_version: number;
}

export interface RosterMatched {
  readonly verdict: "MATCHED";
  /** a statement about the comparison alone: it is not a receipt, permission, qualification or verdict of any authority */
  readonly comparison_only: true;
  readonly operation: string;
  readonly producer: string;
  readonly entry_index: number;
  readonly slot: RosterSlot;
  /** every write member of the group, in the group's own order: all of them equal the derivation's */
  readonly accounted: readonly RosterAccountedMember[];
  readonly work: RosterWork;
}

export interface RosterWithheld {
  readonly verdict: "WITHHELD";
  /** non-empty, in a deterministic order */
  readonly refusals: readonly RosterRefusal[];
  readonly work: RosterWork;
}

export type RosterComparison = RosterMatched | RosterWithheld;

// ---------------------------------------------------------------------------------------------
// The comparison.
// ---------------------------------------------------------------------------------------------

const SHA256 = /^[0-9a-f]{64}$/;

/** a key is exact: no wildcard or placeholder character may stand in it (the registry's patterns would otherwise accept them) */
const WILDCARD = /[*?{}]/;

const defaultResolver: RosterKindResolver = (key) => resolveKey(key)?.kind;

interface MutableWork {
  entries_examined: number;
  slot_comparisons: number;
  derivations: number;
  schema_parses: number;
  kind_resolutions: number;
  canonical_comparisons: number;
  difference_comparisons: number;
}

const isText = (v: unknown): v is string => typeof v === "string" && v.length > 0;

const sameSlot = (a: RosterSlot, b: RosterSlot): boolean =>
  a.owner === b.owner &&
  a.facet === b.facet &&
  a.kinds.length === b.kinds.length &&
  a.kinds.every((k, i) => k === b.kinds[i]);

function slotWellFormed(slot: unknown): slot is RosterSlot {
  if (!slot || typeof slot !== "object") return false;
  const s = slot as RosterSlot;
  if (!isText(s.owner) || !isText(s.facet) || !Array.isArray(s.kinds) || s.kinds.length === 0)
    return false;
  // sorted and unique: one spelling of a slot, so equality of slots is exact
  return s.kinds.every((k, i) => isText(k) && (i === 0 || s.kinds[i - 1]! < k));
}

/** The slot a complete group occupies, or why it has none. Every write key must be exact, registered, and the registered kind's own. */
function slotOf(
  group: CommitGroup,
  resolve: RosterKindResolver,
  work: MutableWork,
):
  | { readonly slot: RosterSlot; readonly kind_ids: readonly string[] }
  | { readonly refusal: RosterRefusal } {
  const kinds = new Set<string>();
  const kindIds: string[] = [];
  for (const write of group.writes) {
    if (WILDCARD.test(write.key))
      return {
        refusal: {
          code: "GROUP_KEY_WILDCARD",
          message: "a wildcard or placeholder cannot stand in a key",
          key: write.key,
        },
      };
    work.kind_resolutions += 1;
    const kind = resolve(write.key);
    if (!kind)
      return {
        refusal: {
          code: "GROUP_KEY_UNREGISTERED",
          message: "the key is in no registered kind's key space",
          key: write.key,
        },
      };
    if (
      kind.owner !== write.owner ||
      kind.facet !== write.facet ||
      kind.owner !== group.owner ||
      kind.facet !== group.facet
    )
      return {
        refusal: {
          code: "GROUP_KIND_OWNER_MISMATCH",
          message: "the write's and the group's owner and facet are not the registered kind's",
          key: write.key,
        },
      };
    kinds.add(kind.id);
    kindIds.push(kind.id);
  }
  return {
    slot: { owner: group.owner, facet: group.facet, kinds: [...kinds].sort() },
    kind_ids: kindIds,
  };
}

/** What differs between a derived group and the presented one: field names, then write members. Diagnostic only. */
function differences(expected: CommitGroup, presented: CommitGroup, work: MutableWork): string[] {
  const out: string[] = [];
  const fields = [
    "campaign_id",
    "group_id",
    "intent_id",
    "owner",
    "facet",
    "cause",
    "rule",
    "authority",
    "reads",
    "depends_on",
  ] as const;
  for (const f of fields) {
    work.difference_comparisons += 1;
    if (!canonicalEqual(expected[f], presented[f])) out.push(f);
  }
  if (expected.writes.length !== presented.writes.length) {
    out.push(`writes:count ${expected.writes.length} != ${presented.writes.length}`);
    return out;
  }
  const members = [
    "key",
    "owner",
    "facet",
    "value",
    "unit",
    "basis",
    "secrecy",
    "expected_version",
  ] as const;
  expected.writes.forEach((w, i) => {
    for (const f of members) {
      work.difference_comparisons += 1;
      if (!canonicalEqual(w[f], presented.writes[i]![f])) out.push(`writes[${i}].${f}`);
    }
  });
  return out;
}

export function compareGroupToRoster<V extends RosterCut>(
  roster: ClosedRoster<V>,
  presented: RosterPresentation<V>,
): RosterComparison {
  const work: MutableWork = {
    entries_examined: 0,
    slot_comparisons: 0,
    derivations: 0,
    schema_parses: 0,
    kind_resolutions: 0,
    canonical_comparisons: 0,
    difference_comparisons: 0,
  };
  const withheld = (...refusals: RosterRefusal[]): RosterWithheld => ({
    verdict: "WITHHELD",
    refusals,
    work: { ...work },
  });

  // 1. The roster itself: any defect withholds every presentation, before any derivation is made.
  const bad: RosterRefusal[] = [];
  const entries = Array.isArray(roster?.entries) ? roster.entries : undefined;
  if (!roster || typeof roster !== "object" || !entries)
    return withheld({ code: "ROSTER_INVALID", message: "the roster is not a roster" });
  if (!isText(roster.profile_sha256) || !SHA256.test(roster.profile_sha256))
    bad.push({ code: "ROSTER_INVALID", message: "the profile digest is not a lowercase sha256" });
  if (
    !roster.cut ||
    !isText(roster.cut.campaign_id) ||
    !Number.isInteger(roster.cut.revision) ||
    roster.cut.revision < 0
  )
    bad.push({ code: "ROSTER_INVALID", message: "the cut is not a campaign and a revision" });
  const producers = Array.isArray(roster.qualified_producers) ? roster.qualified_producers : [];
  if (
    producers.length === 0 ||
    !producers.every(isText) ||
    new Set(producers).size !== producers.length
  )
    bad.push({
      code: "ROSTER_INVALID",
      message: "the qualified producers are not a non-empty list of unique names",
    });
  if (entries.length === 0)
    bad.push({ code: "ROSTER_EMPTY", message: "a roster with no entry matches nothing" });
  const operations = new Set<string>();
  for (const entry of entries) {
    work.entries_examined += 1;
    if (
      !entry ||
      !isText(entry.operation) ||
      !isText(entry.producer) ||
      typeof entry.derive !== "function" ||
      !slotWellFormed(entry.slot)
    ) {
      bad.push({
        code: "ROSTER_INVALID",
        message: "an entry lacks an operation, a producer, a sorted unique slot or a derivation",
        ...(entry && isText(entry.operation) ? { operation: entry.operation } : {}),
      });
      continue;
    }
    if (operations.has(entry.operation))
      bad.push({
        code: "ROSTER_DUPLICATE_OPERATION",
        message: "two entries declare one operation",
        operation: entry.operation,
      });
    operations.add(entry.operation);
    if (!producers.includes(entry.producer))
      bad.push({
        code: "PRODUCER_UNQUALIFIED",
        message: "the entry's producer is not one of the qualified producers",
        operation: entry.operation,
      });
  }
  if (bad.length > 0) return withheld(...bad);

  // 2. The presentation agrees with the roster: the same profile, and one view that IS the cut.
  const view = presented?.view;
  if (!presented || presented.profile_sha256 !== roster.profile_sha256)
    return withheld({
      code: "PROFILE_MISMATCH",
      message: "the presentation is for another profile than the roster's",
    });
  if (!view || view.campaign_id !== roster.cut.campaign_id || view.revision !== roster.cut.revision)
    return withheld({
      code: "CUT_MISMATCH",
      message: "the view is not at the roster's cut (campaign and revision)",
    });

  // 3. The presented group: strict schema first, then exact registered keys, then the one slot it occupies.
  const resolve = roster.resolve_kind ?? defaultResolver;
  work.schema_parses += 1;
  const parsed = CommitGroupSchema.safeParse(presented.group);
  if (!parsed.success)
    return withheld({
      code: "GROUP_MALFORMED",
      message: "the group is not a complete commit group (unchanged strict schema)",
    });
  const group = parsed.data;
  if (group.campaign_id !== roster.cut.campaign_id)
    return withheld({
      code: "CUT_MISMATCH",
      message: "the group is for another campaign than the roster's cut",
    });
  const occupied = slotOf(group, resolve, work);
  if ("refusal" in occupied) return withheld(occupied.refusal);

  // 4. Only the entries whose declared slot is the group's are derived: the roster bounds the work, the group never widens it.
  const same: { readonly index: number; readonly entry: RosterEntry<V> }[] = [];
  entries.forEach((entry, index) => {
    work.slot_comparisons += 1;
    if (sameSlot(entry.slot, occupied.slot)) same.push({ index, entry });
  });
  if (same.length === 0)
    return withheld({
      code: "NO_ENTRY_FOR_SLOT",
      message: "no entry of the roster stands for this owner, facet and kinds",
    });

  const matched: { readonly index: number; readonly entry: RosterEntry<V> }[] = [];
  const refusals: RosterRefusal[] = [];
  for (const { index, entry } of same) {
    let expected: CommitGroup | undefined;
    work.derivations += 1;
    try {
      expected = entry.derive(view);
    } catch {
      refusals.push({
        code: "DERIVATION_FAILED",
        message: "the entry's derivation threw; nothing is read from it",
        operation: entry.operation,
      });
      continue;
    }
    if (expected === undefined) {
      refusals.push({
        code: "DERIVATION_UNRESOLVED",
        message: "the producer derives no group at this cut",
        operation: entry.operation,
      });
      continue;
    }
    // the derived group must itself be complete and exact: strict schema, exact registered keys, the declared slot, the cut's campaign
    work.schema_parses += 1;
    const complete = CommitGroupSchema.safeParse(expected);
    const expectedSlot = complete.success ? slotOf(complete.data, resolve, work) : undefined;
    if (!complete.success || !expectedSlot || "refusal" in expectedSlot) {
      refusals.push({
        code: "EXPECTED_NOT_COMPLETE",
        message: "the derived group is not complete, exact and registered",
        operation: entry.operation,
        ...(expectedSlot && "refusal" in expectedSlot && expectedSlot.refusal.key
          ? { key: expectedSlot.refusal.key }
          : {}),
      });
      continue;
    }
    if (
      !sameSlot(expectedSlot.slot, entry.slot) ||
      complete.data.campaign_id !== roster.cut.campaign_id
    ) {
      refusals.push({
        code: "EXPECTED_SLOT_MISMATCH",
        message: "the derived group is not in the slot, or the campaign, the entry declares",
        operation: entry.operation,
      });
      continue;
    }
    work.canonical_comparisons += 1;
    if (canonicalEqual(complete.data, group)) matched.push({ index, entry });
    else
      refusals.push({
        code: "NO_MATCH",
        message: "the group is not this entry's derivation",
        operation: entry.operation,
        differs: differences(complete.data, group, work),
      });
  }

  // A competitor whose derivation could not be fully evaluated (thrown, unresolved, incomplete, malformed, wildcard, in another slot
  // or campaign) is NOT proven absent: nothing here may read "no group" as "this group is not expected". It withholds, even beside
  // one exact match. Only a competitor that was fully derived and is unequal is ruled out (NO_MATCH).
  const unresolved = refusals.filter((r) => r.code !== "NO_MATCH");
  if (matched.length > 1)
    return withheld(
      {
        code: "AMBIGUOUS_MATCH",
        message: "more than one entry derives exactly this group",
        key: group.writes[0]!.key,
      },
      ...unresolved,
    );
  if (matched.length === 0) return withheld(...refusals);
  if (unresolved.length > 0) return withheld(...unresolved);
  const only = matched[0]!;
  return {
    verdict: "MATCHED",
    comparison_only: true,
    operation: only.entry.operation,
    producer: only.entry.producer,
    entry_index: only.index,
    slot: only.entry.slot,
    accounted: group.writes.map((w, i) => ({
      key: w.key,
      owner: w.owner,
      facet: w.facet,
      kind_id: occupied.kind_ids[i]!,
      expected_version: w.expected_version,
    })),
    work: { ...work },
  };
}
