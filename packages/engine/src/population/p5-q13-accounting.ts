import {
  EntityId,
  FACET_POPULATION_WORKFORCE_SCOPE,
  OWNER_POPULATION,
  OwnerFactSchema,
  PC_REPRESENTATION_OUTSIDE,
  PcPhysicalLocusCustodySchema,
  PopulationPcRepresentationSchema,
  PopulationWorkforceScopeSchema,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  burdenLocus,
  popPcRepresentationKey,
  popWorkforceScopeKey,
  populationWorkshopPickupOccupancyIdentityViolation,
  worldLocusKey,
  worldPcLocusCustodyKey,
  worldProfileKey,
  type CanonicalTime,
  type CohortFact,
  type LocusRef,
  type OwnerFact,
  type PopulationBasis,
  type PopulationCommitmentRegister,
  type PopulationPcOccupancy,
  type PopulationPcRepresentation,
  type PopulationWorkforceScope,
  type PopulationWorkshopPickupOccupancy,
  type ReconciliationClose,
} from "@immortalis/contracts";
import { canonicalEqual } from "../hash.ts";
import { ALL_FACT_KINDS, resolveKey, type FactKind } from "../owners/registry.ts";
import {
  derivePcRepresentation,
  deriveWorkforceAccounting,
  pcRepresentationViolation,
  pcStationaryLocus,
  workforceScopeStatus,
  workforceScopeViolation,
  type ScanFacts,
} from "../pc-collection/determinations.ts";

/**
 * P5-S3 — the DORMANT Population Q13 strict accounting and currentness kernel.
 *
 * What it is: pure, deterministic, nonwriting functions over an enumerable read-only fact view and explicit structural premises.
 * They census every Population carrier of a complete prestate strictly, derive what Population's own ledgers account for at one
 * locality with the EXISTING derivations (`deriveWorkforceAccounting`, `workforceScopeStatus`, `derivePcRepresentation` and their
 * admission validators, unchanged), compare it with the exact required ledger slot and bounded unit identities, and say whether a
 * stored scope and representation still agree with that derivation. Nothing here reads a clock beyond the view's own canonical
 * time, a store, a random source or the environment.
 *
 * What it is not (Q13 ratification 2026-12-04, design only, construction HOLD for everything below):
 *  - not a writer, producer, admission rule, registry rule, replay or checkpoint rule, stage, provider, endpoint, command or host
 *    seam, and it is deliberately NOT exported from the engine index: nothing in production calls it;
 *  - not a receipt, permission, qualification, adoption or eligibility verdict. A DERIVED or CURRENT result states only that THIS
 *    VIEW, under THESE hypothetical premises, accounts as stated. The premises (expected locality, PC identity, required ledger
 *    key, bounded unit identities, declaration text) are caller inputs: they are not proof of adopted profile bytes, an author,
 *    the PC's operative binding, an original receipt, a first-write lineage, a same-opening cut or source authenticity;
 *  - not a source of accounting from a declaration: the declaration's text reaches only the noncanonical scope candidate's
 *    `scope.statement`; every other value is derived from the ledgers;
 *  - not a default positive: every premise is required and anything missing, malformed, unrecognised, ambiguous, stale or
 *    unenumerable WITHHOLDS, naming why. No carrier is ever dropped to make an accounting match.
 *
 * The prestate premise. A generic enumerable view cannot prove that no hidden carrier exists: the kernel's premise is that the
 * view's enumeration IS the complete prestate (a future actual ingress must supply that; nothing here does). Within that premise
 * every enumerated Population carrier must be a complete RC-02 OwnerFact (positive integer version, full provenance, unit, basis,
 * secrecy), must agree with its registered kind, owner/facet, key and value schema, and must be the very same fact, field for
 * field, that a point read of its key returns; the three slots the kernel relies on must be absent from a point read when the
 * enumeration does not hold them. The existing derivations then read Population state only from that validated snapshot. Facts of
 * other owners (the canonical clock, the PC's custody record, the world facts the derivations resolve) are point-read and
 * value-parsed only: the complete-prestate premise covers them, and this kernel does not judge their envelopes.
 *
 * Candidate values (the scope and the representation) are formed with the unchanged `PopulationWorkforceScopeSchema` and
 * `PopulationPcRepresentationSchema` only. They are plain noncanonical data: no field is added, no version is invented for a value
 * that does not exist, and the existing admission validators of each (`workforceScopeViolation`, `pcRepresentationViolation`) must
 * accept them against the same view before they are returned.
 */

// ---------------------------------------------------------------------------------------------
// The classification of every Population carrier (mirrors the existing conformance classification; a Population kind that is not
// classified here FAILS the census, so a future carrier cannot silently escape the perimeter).
// ---------------------------------------------------------------------------------------------

export type Q13CarrierRole =
  "PRIMARY_CARRIER" | "DERIVED_FROM_LEDGERS" | "CLAIM_ON_LEDGER_UNITS" | "PC_OWN_FACT";

interface Q13Carrier {
  readonly role: Q13CarrierRole;
  /** the exact identity equality between a key and the payload it holds; null when they agree. `value` is this kind's own parsed schema. */
  readonly identity: (key: string, ids: readonly string[], value: unknown) => string | null;
}

const KEY_PAYLOAD = "the identity in the key is not the identity the payload carries";

const Q13_CARRIERS: Readonly<Record<string, Q13Carrier>> = {
  // the one PRIMARY carrier of a unit's identity, residence, presence and burden allocation
  population_ledger: {
    role: "PRIMARY_CARRIER",
    identity: (_key, ids, value) => {
      const l = value as PopulationBasis;
      if (ids[0] !== l.ledger_id) return `${KEY_PAYLOAD} (ledger_id)`;
      const { world, locus } = l.locality;
      // the existing ledger admission invariant (population/admission.ts): the references are the key identities of what they cite
      return world.fact_key !== worldProfileKey(world.entity_id) ||
        locus.fact_key !== worldLocusKey(world.entity_id, locus.entity_id)
        ? "the ledger's locality references do not match their key identities"
        : null;
    },
  },
  // a reconciliation close and a Cohort are DERIVED from ledger units (Population re-derives them at its own admission)
  population_close: {
    role: "DERIVED_FROM_LEDGERS",
    identity: (_key, ids, value) =>
      ids[0] === (value as ReconciliationClose).ledger_id ? null : `${KEY_PAYLOAD} (ledger_id)`,
  },
  population_cohort: {
    role: "DERIVED_FROM_LEDGERS",
    identity: (_key, ids, value) => {
      const c = value as CohortFact;
      return ids[0] === c.ref.scope.ledger_id && ids[1] === c.ref.cohort_id
        ? null
        : `${KEY_PAYLOAD} (ledger_id/cohort_id)`;
    },
  },
  // FORCE-1a: which named ledger units are claimed for a formation; it holds no residence, presence, burden or count and adds no person
  population_commitment: {
    role: "CLAIM_ON_LEDGER_UNITS",
    identity: (_key, ids, value) =>
      ids[0] === (value as PopulationCommitmentRegister).ledger_id
        ? null
        : `${KEY_PAYLOAD} (ledger_id)`,
  },
  // the PC's own individual records: not workforce accounting
  population_pc_occupancy: {
    role: "PC_OWN_FACT",
    identity: (_key, ids, value) =>
      ids[0] === (value as PopulationPcOccupancy).pc_id ? null : `${KEY_PAYLOAD} (pc_id)`,
  },
  population_pc_representation: {
    role: "PC_OWN_FACT",
    identity: (key, _ids, value) =>
      key === popPcRepresentationKey((value as PopulationPcRepresentation).pc_id)
        ? null
        : `${KEY_PAYLOAD} (pc_id)`,
  },
  population_workforce_scope: {
    role: "PC_OWN_FACT",
    identity: (key, _ids, value) => {
      const s = value as PopulationWorkforceScope;
      return key === popWorkforceScopeKey(s.locality.world_id, s.locality.locus_id)
        ? null
        : `${KEY_PAYLOAD} (locality)`;
    },
  },
  // P5-S2 (dormant, no writer): the PC's own pickup occupancy
  population_workshop_pickup_occupancy: {
    role: "PC_OWN_FACT",
    identity: (key, _ids, value) =>
      populationWorkshopPickupOccupancyIdentityViolation(
        key,
        value as PopulationWorkshopPickupOccupancy,
      ),
  },
};

/** Every Population kind this kernel classifies, and what it is for the purposes of the workforce relation. */
export const Q13_POPULATION_CARRIER_ROLES: Readonly<Record<string, Q13CarrierRole>> = Object.freeze(
  Object.fromEntries(Object.entries(Q13_CARRIERS).map(([id, c]) => [id, c.role])),
);

// ---------------------------------------------------------------------------------------------
// Results.
// ---------------------------------------------------------------------------------------------

export type Q13RefusalCode =
  // the view and the premises
  | "VIEW_NOT_ENUMERABLE"
  | "VIEW_READ_FAILED"
  | "PREMISE_INVALID"
  | "KINDS_OPTION_INVALID"
  | "NO_CANONICAL_CLOCK"
  // the strict census
  | "CENSUS_NOT_A_FACT"
  | "CENSUS_DUPLICATE_ENUMERATION"
  | "CENSUS_UNRECOGNISED_CARRIER"
  | "CENSUS_UNCLASSIFIED_KIND"
  | "CENSUS_OWNER_FACET_MISMATCH"
  | "CENSUS_MALFORMED_ENVELOPE"
  | "CENSUS_MALFORMED_CARRIER"
  | "CENSUS_KEY_PAYLOAD_MISMATCH"
  | "CENSUS_ENUMERATION_DISAGREES_WITH_READ"
  // the PC
  | "PC_LOCUS_NOT_ESTABLISHED"
  | "PC_LOCUS_MISMATCH"
  | "PC_COUNTED_IN_LEDGER"
  // the exact bounds
  | "REQUIRED_LEDGER_MISSING"
  | "REQUIRED_LEDGER_NOT_APPLICABLE"
  | "EXTRA_APPLICABLE_LEDGER"
  | "LEDGER_UNIT_IDS_MISMATCH"
  | "LEDGER_COUNT_MISMATCH"
  // the two slots
  | "DECLARATION_NOT_REPRESENTABLE"
  | "SCOPE_SLOT_OCCUPIED"
  | "SCOPE_MISSING"
  | "SCOPE_NOT_CURRENT"
  | "REPRESENTATION_SLOT_OCCUPIED"
  | "REPRESENTATION_MISSING"
  | "REPRESENTATION_LOCALITY_MISMATCH"
  | "REPRESENTATION_SCOPE_PIN_MISMATCH"
  | "REPRESENTATION_NOT_OUTSIDE"
  | "REPRESENTATION_NOT_CURRENT"
  | "CANDIDATE_REFUSED_BY_EXISTING_VALIDATOR";

export interface Q13Refusal {
  readonly code: Q13RefusalCode;
  readonly message: string;
  /** the fact key concerned, when one is */
  readonly key?: string;
}

/** Deterministic operation counts: what the call actually did, so growth with unrelated state can be measured and pinned. */
export interface Q13Work {
  /** passes over the view's full enumeration: one per call, and none when the premises are refused first */
  readonly full_scans: number;
  readonly facts_enumerated: number;
  /** enumerated facts that were Population carriers (by owner, key space or registered Population kind): everything else is not examined further */
  readonly population_candidates: number;
  /** parses against a registered kind's value schema: one per Population candidate that reaches it */
  readonly schema_parses: number;
  /** parses against the RC-02 OwnerFact envelope: one per Population candidate that reaches it */
  readonly envelope_parses: number;
  /** reads of one fact by key from the view (the cross-check of every carrier, the slots, the PC's custody, the clock, and any read of a non-Population fact by the derivations) */
  readonly point_reads: number;
  /** presence checks of one key against the view (one per cross-checked carrier) */
  readonly presence_checks: number;
  /** passes the existing derivations made over the census-validated ledgers (never over the full view) */
  readonly ledger_view_passes: number;
  /**
   * ledgers handed to those passes, summed over the passes. The unchanged `populationLedgers` re-parses and re-sorts every ledger
   * it is offered on every pass, so this is also the number of legacy ledger parses; it is not part of `schema_parses`.
   */
  readonly ledger_items_offered: number;
  /** units visited by the kernel's own single-pass loops over a ledger's units (never a nested or repeated scan) */
  readonly unit_visits: number;
  /** inserts into and lookups in the kernel's own indexes (maps and sets built per call, never persisted) */
  readonly index_operations: number;
  /** elements the kernel itself passed to a sort (the legacy derivations' own sorts are not counted) */
  readonly sorted_elements: number;
}

export interface Q13Withheld {
  readonly verdict: "WITHHELD";
  /** non-empty, in a deterministic order */
  readonly refusals: readonly Q13Refusal[];
  /** the existing derivation's own status, only when it ran and did not yield OUTSIDE_AGGREGATE */
  readonly observed_status?: PopulationPcRepresentation["status"];
  readonly work: Q13Work;
}

/** The derived accounting at the locality: values and version pins read from the ledgers, never from a declaration. */
export interface Q13Accounting {
  readonly locality: { readonly world_id: string; readonly locus_id: string };
  readonly pc_id: string;
  readonly required_ledger: { readonly fact_key: string; readonly version: number };
  /** the exact applicable ledgers with version pins (attached to the locus, or one of whose units is present or burdened there) */
  readonly representations: PopulationWorkforceScope["representations"];
  readonly accounted: PopulationWorkforceScope["accounted"];
}

export interface Q13ScopeDerived {
  readonly verdict: "DERIVED";
  readonly noncanonical: true;
  readonly accounting: Q13Accounting;
  readonly scope_candidate: PopulationWorkforceScope;
  readonly work: Q13Work;
}

export interface Q13RepresentationDerived {
  readonly verdict: "DERIVED";
  readonly noncanonical: true;
  readonly accounting: Q13Accounting;
  readonly representation_candidate: PopulationPcRepresentation;
  readonly work: Q13Work;
}

export interface Q13CurrentnessHeld {
  readonly verdict: "CURRENT";
  readonly accounting: Q13Accounting;
  readonly scope: { readonly fact_key: string; readonly version: number };
  readonly representation: { readonly fact_key: string; readonly version: number };
  readonly work: Q13Work;
}

export interface Q13Premises {
  readonly locality: { readonly world_id: string; readonly locus_id: string };
  readonly pc_id: string;
  /** the one required Population ledger slot, `population/<ledger_id>/ledger` */
  readonly required_ledger_key: string;
  /** the exact unit identities the required ledger must hold: non-empty, sorted, unique, and never the PC's */
  readonly bounded_unit_ids: readonly string[];
}

/** Only the authored statement of the declaration is used, and only for the noncanonical scope candidate. */
export interface Q13Declaration {
  readonly statement: string;
}

export interface Q13Options {
  /**
   * A TEST SEAM with no public entry: the registered fact kinds this call resolves keys against, which may only EXTEND the build's
   * registry. The list must hold every registered kind, unchanged and by identity; anything else in it is an additive future kind
   * (its own identifier, never a registered one), and a registered kind is always resolved before an additive one. A list that
   * replaces, omits, shadows or re-declares a registered kind is refused (`KINDS_OPTION_INVALID`), so the seam can prove that an
   * unclassified future Population kind fails the census and can never change what an existing kind means. An additive Population
   * kind is never classified by this kernel, so a fact it addresses always withholds.
   */
  readonly kinds?: readonly FactKind[];
}

// ---------------------------------------------------------------------------------------------
// The strict census: one pass over the whole enumerable prestate.
// ---------------------------------------------------------------------------------------------

/** A key in any Population key space, registered or not (`population/`, `population-pc/`, `population-scope/`, `population-p5-…/`). */
const POPULATION_KEY_SPACE = /^population(?:-[^/]*)?\//;

interface CensusRecord {
  readonly key: string;
  readonly kind_id: string;
  readonly role: Q13CarrierRole;
  readonly fact: OwnerFact;
}
interface LedgerRecord extends CensusRecord {
  readonly value: PopulationBasis;
}

interface MutableWork {
  full_scans: number;
  facts_enumerated: number;
  population_candidates: number;
  schema_parses: number;
  envelope_parses: number;
  point_reads: number;
  presence_checks: number;
  ledger_view_passes: number;
  ledger_items_offered: number;
  unit_visits: number;
  index_operations: number;
  sorted_elements: number;
}
const freezeWork = (w: MutableWork): Q13Work => Object.freeze({ ...w });
const newWork = (): MutableWork => ({
  full_scans: 0,
  facts_enumerated: 0,
  population_candidates: 0,
  schema_parses: 0,
  envelope_parses: 0,
  point_reads: 0,
  presence_checks: 0,
  ledger_view_passes: 0,
  ledger_items_offered: 0,
  unit_visits: 0,
  index_operations: 0,
  sorted_elements: 0,
});

interface Census {
  readonly records: ReadonlyMap<string, CensusRecord>;
  /** the census-validated ledgers, in key order */
  readonly ledgers: readonly LedgerRecord[];
  readonly ledgerByKey: ReadonlyMap<string, LedgerRecord>;
}

/**
 * The build's registered Population kinds, in registry order. Computed at CALL time and never held: this module is evaluated while the owner
 * registry may still be initialising (the registry reaches the commit core, and the core reaches this kernel through the P5 perimeter's
 * judge), so no module-level constant may read the registry. Nothing is memoised: there is no module state.
 */
const defaultPopulationKinds = (): readonly FactKind[] =>
  ALL_FACT_KINDS.filter((k) => k.owner === OWNER_POPULATION);

interface Resolved {
  readonly kind: FactKind;
  readonly ids: readonly string[];
}
/** The kinds one call resolves against: the build's registry first, then any additive test kind. */
interface KindSet {
  readonly populationKinds: readonly FactKind[];
  readonly resolve: (key: string) => Resolved | null;
}

/** The kind set of a call, or why an injected list is not a pure extension of the build's registry (see `Q13Options.kinds`). */
const kindSetOf = (options: Q13Options): KindSet | string => {
  const injected = options.kinds;
  if (injected === undefined)
    return { populationKinds: defaultPopulationKinds(), resolve: resolveKey };
  if (!Array.isArray(injected)) return "the injected kinds are not a list";
  const present = new Set<unknown>(injected);
  if (present.size !== injected.length)
    return "the injected kinds hold the same kind more than once";
  for (const k of ALL_FACT_KINDS)
    if (!present.has(k))
      return `the injected kinds omit or replace the registered kind ${k.id}: the seam may only extend the registry`;
  const registeredKinds: ReadonlySet<FactKind> = new Set(ALL_FACT_KINDS);
  const registeredKindIds: ReadonlySet<string> = new Set(ALL_FACT_KINDS.map((k) => k.id));
  const additive: FactKind[] = [];
  const additiveIds = new Set<string>();
  for (const k of injected) {
    if (registeredKinds.has(k)) continue;
    const wellFormed =
      k !== null &&
      typeof k === "object" &&
      typeof k.id === "string" &&
      typeof k.owner === "string" &&
      typeof k.facet === "string" &&
      k.keyPattern instanceof RegExp &&
      !k.keyPattern.global &&
      !k.keyPattern.sticky &&
      typeof k.valueSchema?.safeParse === "function";
    if (!wellFormed) return "an injected kind is not a well-formed fact kind";
    if (registeredKindIds.has(k.id))
      return `an injected kind re-declares the registered kind identifier ${k.id}: the seam may only add kinds`;
    if (additiveIds.has(k.id)) return `two injected kinds share the identifier ${k.id}`;
    additiveIds.add(k.id);
    additive.push(k);
  }
  return {
    populationKinds: [
      ...defaultPopulationKinds(),
      ...additive.filter((k) => k.owner === OWNER_POPULATION),
    ],
    resolve: (key) => {
      const registered = resolveKey(key);
      if (registered) return registered;
      for (const kind of additive) {
        const m = kind.keyPattern.exec(key);
        if (m) return { kind, ids: m.slice(1) as string[] };
      }
      return null;
    },
  };
};

const refusalOrder = (a: Q13Refusal, b: Q13Refusal): number =>
  a.code !== b.code
    ? a.code < b.code
      ? -1
      : 1
    : (a.key ?? "") !== (b.key ?? "")
      ? (a.key ?? "") < (b.key ?? "")
        ? -1
        : 1
      : a.message < b.message
        ? -1
        : a.message > b.message
          ? 1
          : 0;
const sortedRefusals = (r: readonly Q13Refusal[], work: MutableWork): Q13Refusal[] => {
  work.sorted_elements += r.length;
  return [...r].sort(refusalOrder);
};

// ---------------------------------------------------------------------------------------------
// Reads of the view. A point read that throws is a refusal, never an escape from a pure check.
// ---------------------------------------------------------------------------------------------

type Read = { readonly ok: true; readonly fact: OwnerFact | undefined } | { readonly ok: false };

const readFact = (facts: ScanFacts, key: string, work: MutableWork): Read => {
  work.point_reads += 1;
  try {
    return { ok: true, fact: facts.get(key) };
  } catch {
    return { ok: false };
  }
};

/** whether the view says it holds `key`; undefined when it could not say */
const readPresence = (facts: ScanFacts, key: string, work: MutableWork): boolean | undefined => {
  work.presence_checks += 1;
  try {
    return facts.has(key);
  } catch {
    return undefined;
  }
};

/** the same complete fact, field for field: key, owner, facet, value, unit, basis, secrecy, version and provenance */
const sameFact = (enumerated: OwnerFact, read: unknown): boolean => {
  if (read === undefined || read === null) return false;
  try {
    return canonicalEqual(enumerated, read);
  } catch {
    return false;
  }
};

const DISAGREES =
  "the enumeration and a point read of the same key do not return the same fact: the view is not one prestate";

function runCensus(
  facts: ScanFacts,
  kindSet: KindSet,
  work: MutableWork,
): Census | readonly Q13Refusal[] {
  const { populationKinds, resolve } = kindSet;
  const refusals: Q13Refusal[] = [];
  const records = new Map<string, CensusRecord>();
  const ledgers: LedgerRecord[] = [];

  if (typeof facts.values !== "function")
    return [
      { code: "VIEW_NOT_ENUMERABLE", message: "the view cannot enumerate its committed facts" },
    ];
  const notEnumerable: Q13Refusal = {
    code: "VIEW_NOT_ENUMERABLE",
    message: "the view's enumeration failed: the prestate is not complete",
  };
  work.full_scans += 1;
  let iterator: Iterator<OwnerFact>;
  try {
    iterator = facts.values()[Symbol.iterator]();
  } catch {
    return [notEnumerable];
  }
  const seen = new Set<string>();
  for (;;) {
    let step: IteratorResult<OwnerFact>;
    try {
      step = iterator.next();
    } catch {
      return [notEnumerable];
    }
    if (step.done) break;
    const fact = step.value;
    work.facts_enumerated += 1;
    const key = (fact as { key?: unknown } | null | undefined)?.key;
    if (typeof key !== "string") {
      refusals.push({
        code: "CENSUS_NOT_A_FACT",
        message: "the enumeration yielded something that is not an owner fact",
      });
      continue;
    }
    // a Population carrier is anything Population owns, anything in a Population key space, or anything a registered Population kind addresses
    const candidate =
      fact.owner === OWNER_POPULATION ||
      POPULATION_KEY_SPACE.test(key) ||
      populationKinds.some((k) => k.keyPattern.test(key));
    if (!candidate) continue; // an unrelated owner's fact is not examined and never blocks
    work.population_candidates += 1;

    work.index_operations += 1;
    if (seen.has(key)) {
      refusals.push({
        code: "CENSUS_DUPLICATE_ENUMERATION",
        message: "a Population carrier is enumerated more than once",
        key,
      });
      continue;
    }
    work.index_operations += 1;
    seen.add(key);
    const resolved = resolve(key);
    if (!resolved) {
      refusals.push({
        code: "CENSUS_UNRECOGNISED_CARRIER",
        message:
          "a Population-owned fact or a fact in a Population key space has no registered kind: it is neither dropped nor ignored",
        key,
      });
      continue;
    }
    if (resolved.kind.owner !== OWNER_POPULATION) {
      // Population claims a fact at another owner's registered address
      refusals.push({
        code: "CENSUS_OWNER_FACET_MISMATCH",
        message: `a Population-owned fact sits at the registered address of ${resolved.kind.owner}'s kind ${resolved.kind.id}`,
        key,
      });
      continue;
    }
    const carrier = Object.hasOwn(Q13_CARRIERS, resolved.kind.id)
      ? Q13_CARRIERS[resolved.kind.id]
      : undefined;
    if (!carrier) {
      refusals.push({
        code: "CENSUS_UNCLASSIFIED_KIND",
        message: `the registered Population kind ${resolved.kind.id} is not classified by this kernel`,
        key,
      });
      continue;
    }
    if (fact.owner !== resolved.kind.owner || fact.facet !== resolved.kind.facet) {
      refusals.push({
        code: "CENSUS_OWNER_FACET_MISMATCH",
        message: `the fact's owner/facet is not ${resolved.kind.owner}/${resolved.kind.facet}, the registered owner/facet of ${resolved.kind.id}`,
        key,
      });
      continue;
    }
    // the mandatory RC-02 committed-fact envelope: a positive integer version, complete provenance, unit, basis and secrecy
    work.envelope_parses += 1;
    if (!OwnerFactSchema.safeParse(fact).success) {
      refusals.push({
        code: "CENSUS_MALFORMED_ENVELOPE",
        message:
          "the fact is not a complete RC-02 owner fact (a positive integer version, full provenance, unit, basis and secrecy are mandatory)",
        key,
      });
      continue;
    }
    work.schema_parses += 1;
    const parsed = resolved.kind.valueSchema.safeParse(fact.value);
    if (!parsed.success) {
      refusals.push({
        code: "CENSUS_MALFORMED_CARRIER",
        message: `the value does not satisfy the registered ${resolved.kind.id} schema`,
        key,
      });
      continue;
    }
    const mismatch = carrier.identity(key, resolved.ids, parsed.data);
    if (mismatch !== null) {
      refusals.push({ code: "CENSUS_KEY_PAYLOAD_MISMATCH", message: mismatch, key });
      continue;
    }
    const record: CensusRecord = { key, kind_id: resolved.kind.id, role: carrier.role, fact };
    records.set(key, record);
    work.index_operations += 1;
    if (carrier.role === "PRIMARY_CARRIER")
      ledgers.push({ ...record, value: parsed.data as PopulationBasis });
  }

  // every enumerated carrier must be the very same complete fact a point read of its key returns, and present there
  for (const record of records.values()) {
    const read = readFact(facts, record.key, work);
    const present = readPresence(facts, record.key, work);
    if (!read.ok || present !== true || !sameFact(record.fact, read.fact))
      refusals.push({
        code: "CENSUS_ENUMERATION_DISAGREES_WITH_READ",
        message: DISAGREES,
        key: record.key,
      });
  }

  if (refusals.length > 0) return sortedRefusals(refusals, work);
  work.sorted_elements += ledgers.length;
  ledgers.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  work.index_operations += ledgers.length;
  return { records, ledgers, ledgerByKey: new Map(ledgers.map((l) => [l.key, l])) };
}

/** What a strict census of every Population carrier of the prestate found. */
export type Q13CensusResult =
  | {
      readonly verdict: "COMPLETE";
      readonly carriers: readonly {
        readonly key: string;
        readonly kind_id: string;
        readonly role: Q13CarrierRole;
        readonly version: number;
      }[];
      readonly work: Q13Work;
    }
  | Q13Withheld;

/**
 * The strict census alone: every Population carrier of the enumerable prestate, by its registered key/kind and owner/facet, is
 * recognised, parsed, classified and consistent with its own key; anything else WITHHOLDS. A fact of an unrelated owner is never
 * examined. A COMPLETE census proves only that this view's Population carriers are well-formed: nothing about adoption or origin.
 */
export function censusPopulationCarriers(
  facts: ScanFacts,
  options: Q13Options = {},
): Q13CensusResult {
  const work = newWork();
  const kindSet = kindSetOf(options);
  if (typeof kindSet === "string")
    return {
      verdict: "WITHHELD",
      refusals: [{ code: "KINDS_OPTION_INVALID", message: kindSet }],
      work: freezeWork(work),
    };
  const c = runCensus(facts, kindSet, work);
  if (Array.isArray(c))
    return { verdict: "WITHHELD", refusals: c as readonly Q13Refusal[], work: freezeWork(work) };
  const census = c as Census;
  work.sorted_elements += census.records.size;
  return {
    verdict: "COMPLETE",
    carriers: [...census.records.values()]
      .map((r) => ({ key: r.key, kind_id: r.kind_id, role: r.role, version: r.fact.version }))
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)),
    work: freezeWork(work),
  };
}

// ---------------------------------------------------------------------------------------------
// The shared preparation: premises, one census, the clock, the PC's place, the derivation and the exact bounds.
// ---------------------------------------------------------------------------------------------

const locusRefOf = (worldId: string, locusId: string): LocusRef => ({
  world: { fact_key: worldProfileKey(worldId), entity_id: worldId },
  locus: { fact_key: worldLocusKey(worldId, locusId), entity_id: locusId },
});

const premiseViolations = (p: Q13Premises, kindSet: KindSet): string[] => {
  const out: string[] = [];
  const id = (v: unknown) => EntityId.safeParse(v).success;
  if (!p || typeof p !== "object" || !p.locality) return ["the premises are not an object"];
  if (!id(p.locality.world_id)) out.push("the expected world identity is not an entity identity");
  if (!id(p.locality.locus_id)) out.push("the expected locus identity is not an entity identity");
  if (!id(p.pc_id)) out.push("the PC identity is not an entity identity");
  const resolved =
    typeof p.required_ledger_key === "string"
      ? kindSet.resolve(p.required_ledger_key)?.kind.id
      : undefined;
  if (resolved !== "population_ledger")
    out.push("the required ledger key is not a Population ledger slot");
  const ids = p.bounded_unit_ids;
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every(id))
    out.push("the bounded unit identities are a non-empty list of entity identities");
  else {
    if (!ids.every((x, i) => i === 0 || (ids[i - 1] as string) < x))
      out.push("the bounded unit identities are sorted and free of duplicates");
    if (ids.includes(p.pc_id)) out.push("the PC is never one of the bounded workforce units");
  }
  return out;
};

const canonicalNow = (facts: ScanFacts): CanonicalTime | undefined => {
  const f = facts.get(TEMPORAL_STATE_KEY);
  const v = f ? TemporalStateSchema.safeParse(f.value) : undefined;
  return v?.success ? v.data.canonical_time : undefined;
};

type Prepared = {
  readonly premises: Q13Premises;
  readonly census: Census;
  readonly view: ScanFacts;
  readonly locus: LocusRef;
  readonly now: CanonicalTime;
  readonly accounting: Q13Accounting;
  readonly work: MutableWork;
  /** keys whose point read threw while the derivations used the snapshot: such a prestate is not one prestate */
  readonly failedReads: string[];
};

function examinePrestate(
  facts: ScanFacts,
  premises: Q13Premises,
  options: Q13Options,
): Prepared | Q13Withheld {
  const work = newWork();
  const withheld = (
    refusals: readonly Q13Refusal[],
    observed_status?: PopulationPcRepresentation["status"],
  ): Q13Withheld => ({
    verdict: "WITHHELD",
    refusals: sortedRefusals(refusals, work),
    ...(observed_status ? { observed_status } : {}),
    work: freezeWork(work),
  });

  const kindSet = kindSetOf(options);
  if (typeof kindSet === "string")
    return withheld([{ code: "KINDS_OPTION_INVALID", message: kindSet }]);
  const bad = premiseViolations(premises, kindSet);
  if (bad.length > 0)
    return withheld(bad.map((message) => ({ code: "PREMISE_INVALID" as const, message })));

  const c = runCensus(facts, kindSet, work);
  if (Array.isArray(c)) return withheld(c as readonly Q13Refusal[]);
  const census = c as Census;

  // The derivations read Population state ONLY from the census snapshot (the validated, cross-checked facts): a Population key the
  // census does not hold is absent to them, whatever a point read says. Only facts of other owners reach the view itself. Their
  // "skip a malformed ledger" and "empty when the view cannot enumerate" leniency can never apply: the census already refused both.
  const failedReads: string[] = [];
  const isPopulationKey = (key: string): boolean =>
    POPULATION_KEY_SPACE.test(key) || kindSet.populationKinds.some((k) => k.keyPattern.test(key));
  const get = (key: string): OwnerFact | undefined => {
    const held = census.records.get(key);
    if (held) return held.fact;
    if (isPopulationKey(key)) return undefined;
    const read = readFact(facts, key, work);
    if (read.ok) return read.fact;
    failedReads.push(key);
    return undefined;
  };
  const view: ScanFacts = {
    get,
    has: (key) => get(key) !== undefined,
    values: () => {
      work.ledger_view_passes += 1;
      work.ledger_items_offered += census.ledgers.length;
      return census.ledgers.map((l) => l.fact);
    },
  };
  const refusals: Q13Refusal[] = [];
  const { world_id, locus_id } = premises.locality;
  const locus = locusRefOf(world_id, locus_id);

  const now = canonicalNow(view);
  if (!now)
    refusals.push({
      code: "NO_CANONICAL_CLOCK",
      message: "no canonical temporal basis is established",
    });

  // the PC's own physical place, from the view's custody record: the caller's locality is a premise, never the evidence of it
  const custodyKey = worldPcLocusCustodyKey(premises.pc_id);
  const custodyFact = view.get(custodyKey);
  const custody = custodyFact
    ? PcPhysicalLocusCustodySchema.safeParse(custodyFact.value)
    : undefined;
  if (!custody?.success || custody.data.pc_id !== premises.pc_id)
    refusals.push({
      code: "PC_LOCUS_NOT_ESTABLISHED",
      message: "the view holds no well-formed physical-locus custody record of this PC",
      key: custodyKey,
    });
  else {
    const at = pcStationaryLocus(premises.pc_id, custody.data, view);
    if ("reason" in at)
      refusals.push({ code: "PC_LOCUS_NOT_ESTABLISHED", message: at.reason, key: custodyKey });
    else if (at.locus.world.entity_id !== world_id || at.locus.locus.entity_id !== locus_id)
      refusals.push({
        code: "PC_LOCUS_MISMATCH",
        message: "the PC's own physical locus is not the expected locality",
        key: custodyKey,
      });
  }

  // a PC any ledger counts is INCLUDED: it never qualifies, and the scope that would carry it is withheld, not published
  for (const l of census.ledgers) {
    let counted = false;
    for (const u of l.value.units) {
      work.unit_visits += 1;
      if (u.unit_id === premises.pc_id) counted = true;
    }
    if (counted)
      refusals.push({
        code: "PC_COUNTED_IN_LEDGER",
        message:
          "a Population ledger counts the PC as a unit: the PC is INCLUDED, which never qualifies",
        key: l.key,
      });
  }

  // the three slots the kernel relies on: one the census holds was cross-checked with every carrier; one it does not hold must be
  // absent from a point read too (a record the enumeration lacks is not one prestate)
  for (const key of [
    premises.required_ledger_key,
    popWorkforceScopeKey(world_id, locus_id),
    popPcRepresentationKey(premises.pc_id),
  ]) {
    if (census.records.has(key)) continue;
    const read = readFact(facts, key, work);
    const present = readPresence(facts, key, work);
    if (!read.ok || read.fact !== undefined || present !== false)
      refusals.push({ code: "CENSUS_ENUMERATION_DISAGREES_WITH_READ", message: DISAGREES, key });
  }

  // derive what Population's ledgers account for here (the existing semantics: attached to the locus, or a unit present or burdened there)
  const derived = deriveWorkforceAccounting(view, locus);
  const requiredLedger = census.ledgerByKey.get(premises.required_ledger_key);
  work.index_operations += 1;
  if (!requiredLedger)
    refusals.push({
      code: "REQUIRED_LEDGER_MISSING",
      message: "the required ledger slot holds no census-validated ledger",
      key: premises.required_ledger_key,
    });
  else {
    const applicableKeys = derived.representations.map((r) => r.fact_key);
    const applicable = new Set(applicableKeys);
    work.index_operations += applicableKeys.length + 1;
    if (!applicable.has(requiredLedger.key))
      refusals.push({
        code: "REQUIRED_LEDGER_NOT_APPLICABLE",
        message:
          "the required ledger is not attached to the locus and none of its units is present or burdened there",
        key: requiredLedger.key,
      });
    for (const key of applicableKeys) {
      if (key === requiredLedger.key) continue;
      work.index_operations += 1;
      const other = census.ledgerByKey.get(key);
      let via = "unknown";
      if (other) {
        const attached =
          other.value.locality.world.entity_id === world_id &&
          other.value.locality.locus.entity_id === locus_id;
        let present = false;
        let burdened = false;
        for (const u of other.value.units) {
          work.unit_visits += 1;
          if (u.presence === locus_id) present = true;
          if (burdenLocus(u) === locus_id) burdened = true;
        }
        via = [
          attached ? "attached" : null,
          present ? "present" : null,
          burdened ? "burdened" : null,
        ]
          .filter((v) => v !== null)
          .join("+");
      }
      refusals.push({
        code: "EXTRA_APPLICABLE_LEDGER",
        message: `a further ledger bears on the locality (${via}): the required ledger is not the whole workforce`,
        key,
      });
    }
    const accountedById = new Map(derived.accounted.map((a) => [a.ledger_id, a]));
    work.index_operations += derived.accounted.length + 1;
    const accounted = accountedById.get(requiredLedger.value.ledger_id);
    if (accounted) {
      const bounded = premises.bounded_unit_ids;
      const boundedSet = new Set(bounded);
      const accountedSet = new Set(accounted.unit_ids);
      work.index_operations += 2 * (bounded.length + accounted.unit_ids.length);
      const missing = bounded.filter((u) => !accountedSet.has(u));
      const extra = accounted.unit_ids.filter((u) => !boundedSet.has(u));
      if (missing.length > 0 || extra.length > 0)
        refusals.push({
          code: "LEDGER_UNIT_IDS_MISMATCH",
          message: `the ledger's units are not the bounded units (missing: [${missing.join(", ")}]; further: [${extra.join(", ")}])`,
          key: requiredLedger.key,
        });
      if (accounted.count !== bounded.length)
        refusals.push({
          code: "LEDGER_COUNT_MISMATCH",
          message: `the ledger accounts ${accounted.count} units; the bounds name ${bounded.length}`,
          key: requiredLedger.key,
        });
    }
  }
  for (const key of failedReads)
    refusals.push({
      code: "VIEW_READ_FAILED",
      message: "a point read of the view failed: the prestate is not complete",
      key,
    });
  if (refusals.length > 0) return withheld(refusals);

  const accounting: Q13Accounting = {
    locality: { world_id, locus_id },
    pc_id: premises.pc_id,
    required_ledger: {
      fact_key: (requiredLedger as LedgerRecord).key,
      version: (requiredLedger as LedgerRecord).fact.version,
    },
    representations: derived.representations,
    accounted: derived.accounted,
  };
  return {
    premises,
    census,
    view,
    locus,
    now: now as CanonicalTime,
    accounting,
    work,
    failedReads,
  };
}

const isWithheld = (p: Prepared | Q13Withheld): p is Q13Withheld =>
  (p as Q13Withheld).verdict === "WITHHELD";

const withheldFrom = (
  p: Prepared,
  refusals: readonly Q13Refusal[],
  observed_status?: PopulationPcRepresentation["status"],
): Q13Withheld => ({
  verdict: "WITHHELD",
  refusals: sortedRefusals(refusals, p.work),
  ...(observed_status ? { observed_status } : {}),
  work: freezeWork(p.work),
});

/** a point read the derivations made after the preparation failed: the result would not rest on one prestate, so it is withheld */
const failedReadRefusals = (p: Prepared): Q13Refusal[] =>
  p.failedReads.map((key) => ({
    code: "VIEW_READ_FAILED" as const,
    message: "a point read of the view failed: the prestate is not complete",
    key,
  }));

/** `determined_at` is historical: the stored value is compared to the re-derived one without it, so time alone refreshes nothing. */
const withoutDeterminedAt = (r: PopulationPcRepresentation): Record<string, unknown> => {
  const copy: Record<string, unknown> = { ...r };
  delete copy.determined_at;
  return copy;
};

// ---------------------------------------------------------------------------------------------
// Phase 1 — the noncanonical workforce scope candidate (the first of two future first writes; this writes nothing).
// ---------------------------------------------------------------------------------------------

/**
 * With both slots vacant, the scope Population's ledgers account for at the locality, exactly meeting the bounds, as a
 * noncanonical candidate value. The accounting is derived; the declaration contributes only `scope.statement`, so a different
 * declaration text yields the identical accounting. Any record already at either slot WITHHOLDS: this kernel can neither adopt
 * nor judge the origin of one.
 */
export function deriveQ13Scope(
  facts: ScanFacts,
  premises: Q13Premises,
  declaration: Q13Declaration,
  options: Q13Options = {},
): Q13ScopeDerived | Q13Withheld {
  const p = examinePrestate(facts, premises, options);
  if (isWithheld(p)) return p;
  const { world_id, locus_id } = premises.locality;
  const scopeKey = popWorkforceScopeKey(world_id, locus_id);
  const repKey = popPcRepresentationKey(premises.pc_id);
  const refusals: Q13Refusal[] = [];
  if (p.view.get(scopeKey) !== undefined)
    refusals.push({
      code: "SCOPE_SLOT_OCCUPIED",
      message:
        "a record already stands at the workforce scope slot: a first-write candidate cannot be formed",
      key: scopeKey,
    });
  if (p.view.get(repKey) !== undefined)
    refusals.push({
      code: "REPRESENTATION_SLOT_OCCUPIED",
      message:
        "a record already stands at the representation slot: a first-write candidate cannot be formed",
      key: repKey,
    });
  const candidate = PopulationWorkforceScopeSchema.safeParse({
    locality: { world_id, locus_id },
    scope: { statement: declaration?.statement },
    representations: p.accounting.representations,
    accounted: p.accounting.accounted,
    determined_at: p.now,
    committer: { owner: OWNER_POPULATION, facet: FACET_POPULATION_WORKFORCE_SCOPE },
  });
  if (!candidate.success)
    refusals.push({
      code: "DECLARATION_NOT_REPRESENTABLE",
      message:
        "the declared statement is not representable in the unchanged workforce scope schema",
    });
  if (refusals.length > 0) return withheldFrom(p, refusals);
  const value = (candidate as { data: PopulationWorkforceScope }).data;
  // the existing scope validator must accept the candidate against this very view
  const violation = workforceScopeViolation(scopeKey, value, p.view);
  if (violation !== null)
    return withheldFrom(p, [
      { code: "CANDIDATE_REFUSED_BY_EXISTING_VALIDATOR", message: violation, key: scopeKey },
    ]);
  const failed = failedReadRefusals(p);
  if (failed.length > 0) return withheldFrom(p, failed);
  return {
    verdict: "DERIVED",
    noncanonical: true,
    accounting: p.accounting,
    scope_candidate: value,
    work: freezeWork(p.work),
  };
}

// ---------------------------------------------------------------------------------------------
// Phase 2 — the noncanonical PC representation candidate against a stored scope (the second future first write; writes nothing).
// ---------------------------------------------------------------------------------------------

/** the one stored scope the view holds for the locality, if any, judged current against what the ledgers derive now */
function storedScopeRefusals(p: Prepared): { refusals: Q13Refusal[]; fact?: OwnerFact } {
  const { world_id, locus_id } = p.premises.locality;
  const key = popWorkforceScopeKey(world_id, locus_id);
  const rec = p.census.records.get(key);
  if (!rec || rec.kind_id !== "population_workforce_scope")
    return {
      refusals: [
        {
          code: "SCOPE_MISSING",
          message:
            "no workforce scope is stored for the locality: nothing can be OUTSIDE_AGGREGATE",
          key,
        },
      ],
    };
  const stale = workforceScopeStatus(rec.fact.value as PopulationWorkforceScope, p.view);
  return stale === null
    ? { refusals: [], fact: rec.fact }
    : { refusals: [{ code: "SCOPE_NOT_CURRENT", message: stale, key }], fact: rec.fact };
}

/**
 * With a stored scope that is current and exactly meets the bounds, and the representation slot vacant, the PC's relation to the
 * workforce as the existing derivation yields it, as a noncanonical candidate pinned to that stored scope. Only OUTSIDE_AGGREGATE is
 * returned; INCLUDED and UNKNOWN WITHHOLD, naming the status the derivation observed.
 */
export function deriveQ13Representation(
  facts: ScanFacts,
  premises: Q13Premises,
  options: Q13Options = {},
): Q13RepresentationDerived | Q13Withheld {
  const p = examinePrestate(facts, premises, options);
  if (isWithheld(p)) return p;
  const repKey = popPcRepresentationKey(premises.pc_id);
  const stored = storedScopeRefusals(p);
  const refusals = [...stored.refusals];
  if (p.view.get(repKey) !== undefined)
    refusals.push({
      code: "REPRESENTATION_SLOT_OCCUPIED",
      message:
        "a record already stands at the representation slot: a first-write candidate cannot be formed",
      key: repKey,
    });
  if (refusals.length > 0) return withheldFrom(p, refusals);

  const derived = derivePcRepresentation(premises.pc_id, p.locus, p.view);
  if (!derived.ok)
    return withheldFrom(p, [
      { code: "NO_CANONICAL_CLOCK", message: derived.error.message, key: repKey },
    ]);
  if (derived.value.status !== PC_REPRESENTATION_OUTSIDE)
    return withheldFrom(
      p,
      [
        {
          code: "REPRESENTATION_NOT_OUTSIDE",
          message: `the existing derivation yields ${derived.value.status}: only OUTSIDE_AGGREGATE from a current complete scope proceeds`,
          key: repKey,
        },
      ],
      derived.value.status,
    );
  const violation = pcRepresentationViolation(repKey, derived.value, p.view, p.locus);
  if (violation !== null)
    return withheldFrom(p, [
      { code: "CANDIDATE_REFUSED_BY_EXISTING_VALIDATOR", message: violation, key: repKey },
    ]);
  const checked = PopulationPcRepresentationSchema.safeParse(derived.value);
  if (!checked.success)
    return withheldFrom(p, [
      {
        code: "CANDIDATE_REFUSED_BY_EXISTING_VALIDATOR",
        message: "the derived determination is not representable in the unchanged schema",
        key: repKey,
      },
    ]);
  const failed = failedReadRefusals(p);
  if (failed.length > 0) return withheldFrom(p, failed);
  return {
    verdict: "DERIVED",
    noncanonical: true,
    accounting: p.accounting,
    representation_candidate: checked.data,
    work: freezeWork(p.work),
  };
}

// ---------------------------------------------------------------------------------------------
// Phase 3 — currentness of a stored scope and representation.
// ---------------------------------------------------------------------------------------------

/**
 * Whether the stored scope and the stored representation at their slots still agree, field for field, with what the ledgers, the
 * PC's place and the existing derivation yield NOW: the same representations, accounted identities and counts, PC and locality,
 * ledger and scope pins, and the stored status against the re-derived one. `determined_at` is historical: it is neither compared
 * nor refreshed, so the passage of time alone neither invalidates nor reissues anything. A changed ledger version or unit, a
 * further ledger, a moved PC, a stale or wrongly pinned scope, a status that merely matches without its evidence, UNKNOWN or INCLUDED
 * all WITHHOLD. CURRENT is a statement about this view: it proves no original receipt, lineage, cut or authorship.
 */
export function verifyQ13Currentness(
  facts: ScanFacts,
  premises: Q13Premises,
  options: Q13Options = {},
): Q13CurrentnessHeld | Q13Withheld {
  const p = examinePrestate(facts, premises, options);
  if (isWithheld(p)) return p;
  const { world_id, locus_id } = premises.locality;
  const scopeKey = popWorkforceScopeKey(world_id, locus_id);
  const repKey = popPcRepresentationKey(premises.pc_id);
  const stored = storedScopeRefusals(p);
  const refusals = [...stored.refusals];
  const repRec = p.census.records.get(repKey);
  if (!repRec || repRec.kind_id !== "population_pc_representation")
    refusals.push({
      code: "REPRESENTATION_MISSING",
      message: "no representation determination is stored for the PC",
      key: repKey,
    });
  if (refusals.length > 0 || !stored.fact || !repRec) return withheldFrom(p, refusals);

  const rep = repRec.fact.value as PopulationPcRepresentation;
  if (rep.locality.world_id !== world_id || rep.locality.locus_id !== locus_id)
    refusals.push({
      code: "REPRESENTATION_LOCALITY_MISMATCH",
      message: "the stored determination concerns another locality than the expected one",
      key: repKey,
    });
  if (
    rep.scope === null ||
    rep.scope.fact_key !== scopeKey ||
    rep.scope.version !== stored.fact.version
  )
    refusals.push({
      code: "REPRESENTATION_SCOPE_PIN_MISMATCH",
      message: "the stored determination does not pin the exact version of the stored scope",
      key: repKey,
    });
  if (rep.status !== PC_REPRESENTATION_OUTSIDE)
    refusals.push({
      code: "REPRESENTATION_NOT_OUTSIDE",
      message: `the stored determination is ${rep.status}: only OUTSIDE_AGGREGATE can hold`,
      key: repKey,
    });
  if (refusals.length > 0) return withheldFrom(p, refusals, rep.status);

  const derived = derivePcRepresentation(premises.pc_id, p.locus, p.view);
  if (!derived.ok)
    return withheldFrom(p, [
      { code: "NO_CANONICAL_CLOCK", message: derived.error.message, key: repKey },
    ]);
  if (derived.value.status !== PC_REPRESENTATION_OUTSIDE)
    return withheldFrom(
      p,
      [
        {
          code: "REPRESENTATION_NOT_OUTSIDE",
          message: `re-derived now, the existing derivation yields ${derived.value.status}`,
          key: repKey,
        },
      ],
      derived.value.status,
    );
  if (!canonicalEqual(withoutDeterminedAt(rep), withoutDeterminedAt(derived.value)))
    return withheldFrom(p, [
      {
        code: "REPRESENTATION_NOT_CURRENT",
        message:
          "the stored determination is not what the existing derivation yields now (its ledger or scope pins, status, locality or committer differ)",
        key: repKey,
      },
    ]);
  const failed = failedReadRefusals(p);
  if (failed.length > 0) return withheldFrom(p, failed);
  return {
    verdict: "CURRENT",
    accounting: p.accounting,
    scope: { fact_key: scopeKey, version: stored.fact.version },
    representation: { fact_key: repKey, version: repRec.fact.version },
    work: freezeWork(p.work),
  };
}
