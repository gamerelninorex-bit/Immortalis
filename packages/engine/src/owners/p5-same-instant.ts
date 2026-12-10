import {
  CommitGroupSchema,
  PopulationPcRepresentationSchema,
  PopulationWorkforceScopeSchema,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  compareTime,
  popPcRepresentationKey,
  popWorkforceScopeKey,
  type CanonicalTime,
  type CommitGroup,
} from "@immortalis/contracts";
import {
  admissionCommittedGroup,
  admissionFactRevision,
  type AdmissionHistory,
  type CampaignState,
} from "../commit/campaign-core.ts";
import { canonicalEqual } from "../hash.ts";
import {
  deriveQ13Representation,
  type Q13Declaration,
  type Q13Premises,
  type Q13Work,
} from "../population/p5-q13-accounting.ts";
import { checkQ13ReceiptLineage, type LineageWork } from "./p5-receipt-lineage.ts";

/**
 * P5-S6 / WAIT-6 — the DORMANT, nonwriting, CONDITIONAL same-instant premise comparison for the two Q13 first writes.
 *
 * What it is: a pure, synchronous check, made at ONE exact serialized cut, composed only from what already exists. Given the opaque
 * addressed evidence the commit core hands an admission at that cut, the cut's own state, the HYPOTHETICAL scope declaration, the
 * HYPOTHETICAL complete first-write group and the proposed second group, it says whether, under those hypotheses, (1) the second
 * group links to the stored first write (the unchanged S5 predicate), (2) both stored and proposed values parse under the unchanged
 * schemas and are bound to the same locality, PC and ledger bounds, (3) the stored scope is current against this very cut's
 * ledgers and the second value is exactly the candidate the unchanged S3 derivation yields over it (ONE scoped census, never a scan of history), (4) BOTH values were determined at
 * the current canonical instant under the existing time comparison (`compareTime`), and (5) each group carries an exact clock read and
 * dependency, and every read pin of either group is still the version this cut holds.
 *
 * The original clock basis. It is established only where the first group's clock pin is still the exact version the cut holds AND
 * that version is the original write of a group the core's evidence addresses. Where the clock has since been rewritten, the only
 * proof offered is an addressed committed group, among the first group's own dependencies, that wrote exactly the pinned version
 * (an exact original clock witness). Without one the result is UNAVAILABLE: that is a statement that this cut cannot say, never a
 * refusal of lawful same-time clock version changes, and never a positive.
 *
 * What it is not (Q13 ratification 2026-12-04, design only, construction HOLD for everything below):
 *  - not a receipt, permission, qualification, adoption or eligibility verdict. SAME_INSTANT states only that, under THESE
 *    hypothetical premises, THESE two groups agree with the cut and with one canonical instant. It proves no actual author or
 *    authority, no original opening phase, no partial-retry eligibility, no actual Q13 producer, no adopted profile, no roster and no
 *    lawful admission. The hypothetical first group and the declaration are the caller's premises: they are not authenticated here;
 *  - not original-phase proof: it cannot say that the opening had not passed the producer's cut, that the original inputs were
 *    original, or that the cut is the opening's. Full phase clearance remains unavailable and is stated in every positive result;
 *  - not a default positive: every premise is required and anything missing, malformed, stale, unaddressed, foreign or ambiguous
 *    WITHHOLDS, naming why. Only a clock version that cannot be proven yields UNAVAILABLE, and only when nothing else is wrong;
 *  - not a general time API, a new law of time or a new currentness rule: the S3 kernel still treats `determined_at` as historical
 *    for every ordinary consumer, and this check never changes that;
 *  - not a writer, producer, admission, extension, commit, persistence, replay or history rule, and it is deliberately NOT exported
 *    from the engine index: it is called by nothing and adds no operation, kind, role, profile, registry rule or authority-shaped token.
 *
 * Work. The cut's facts are read by exact key. The one scoped census is the S3 derivation's own (Population carriers only, counted in
 * its own work); every other lookup is addressed by an exact key or group identity. It never enumerates the state's facts or the
 * journal itself, so nothing about unrelated world history can add to it; `work` counts what the call actually did.
 */

// ---------------------------------------------------------------------------------------------
// Premises and results.
// ---------------------------------------------------------------------------------------------

export interface SameInstantInput {
  /** the opaque addressed evidence the commit core supplied to an admission at this cut; never constructed, copied or reconstructed here */
  readonly history: AdmissionHistory | undefined;
  /** the exact cut both groups are judged at: the actual prestate of a live check or of an incremental replay step */
  readonly state: CampaignState;
  /** HYPOTHETICAL: the locality, PC, required ledger slot and bounded unit identities the profile would bound. Untrusted. */
  readonly premises: Q13Premises;
  /** HYPOTHETICAL: the authored statement the scope is expected to carry. It is never the source of any accounting. */
  readonly declaration: Q13Declaration;
  /** HYPOTHETICAL: the complete first-write group a Q13 scope producer would have committed. Untrusted and unauthenticated. */
  readonly expected_first: unknown;
  /** the proposed second group. Untrusted: parsed strictly before anything else is read from it. */
  readonly second: unknown;
}

export type SameInstantRefusalCode =
  // the premises
  | "INPUT_INVALID"
  // the unchanged S5 lineage (the cause names its code)
  | "LINEAGE_NOT_LINKED"
  // the two values and their bounds
  | "FIRST_VALUE_MALFORMED"
  | "SECOND_VALUE_MALFORMED"
  | "FIRST_LOCALITY_MISMATCH"
  | "SECOND_PC_MISMATCH"
  | "SECOND_LOCALITY_MISMATCH"
  | "DECLARATION_MISMATCH"
  // what the unchanged S3 derivation yields over the cut
  | "NO_CANONICAL_CLOCK"
  | "ACCOUNTING_NOT_DERIVED"
  | "SECOND_VALUE_NOT_DERIVED"
  // the one canonical instant
  | "NOT_AT_CURRENT_INSTANT"
  // the exact clock evidence
  | "CLOCK_NOT_ADDRESSED"
  | "CLOCK_READ_INVALID"
  | "CLOCK_DEPENDENCY_MISSING"
  | "FIRST_CLOCK_BASIS_MISMATCH"
  // the reads and dependencies of each group
  | "READ_MISSING"
  | "READ_STALE"
  | "DEPENDENCY_MISSING";

export interface SameInstantRefusal {
  readonly code: SameInstantRefusalCode;
  readonly message: string;
  /** which group the refusal concerns, when one */
  readonly group?: "first" | "second";
  /** the fact key concerned, when one is */
  readonly key?: string;
  /** the code of the unchanged S5 or S3 refusal this one reports, when it reports one */
  readonly cause?: string;
  /** the parts that differ, in a fixed order, when two complete values were compared */
  readonly differs?: readonly string[];
}

/** Deterministic operation counts: what the call actually did, so growth can be measured and pinned. */
export interface SameInstantWork {
  /** the unchanged S5 predicate's own counts (addressed lookups only), or null when it was not reached */
  readonly lineage: LineageWork | null;
  /** the unchanged S3 derivation's own counts: its `full_scans` is the ONE scoped census; null when it was not reached */
  readonly accounting: Q13Work | null;
  /** exact-key reads of the cut's facts made here (never an enumeration) */
  readonly fact_reads: number;
  /** addressed fact-version proofs asked of the core's evidence (the current clock) */
  readonly fact_revision_lookups: number;
  /** addressed committed-group lookups made here, looking for an exact original clock witness */
  readonly group_lookups: number;
  readonly schema_parses: number;
  readonly canonical_comparisons: number;
  /** comparisons of two canonical instants by the existing `compareTime` */
  readonly time_comparisons: number;
}

export interface SameInstantHeld {
  readonly verdict: "SAME_INSTANT";
  /** a statement about this cut and these hypothetical groups alone: no receipt, permission, qualification or verdict of any authority */
  readonly conditional_only: true;
  /** full original-phase clearance is NOT established and NOT claimed here */
  readonly phase_clearance: "UNAVAILABLE";
  readonly canonical_instant: CanonicalTime;
  /** how the first group's clock basis was established */
  readonly first_clock_basis: "UNCHANGED_VERSION" | "WITNESSED_EARLIER_VERSION";
  readonly scope_key: string;
  readonly representation_key: string;
  /** the campaign revision the core's evidence proves the stored scope's original group was committed at */
  readonly original_revision: number;
  readonly first_group_id: string;
  readonly second_group_id: string;
  readonly work: SameInstantWork;
}

export interface SameInstantUnavailable {
  readonly verdict: "UNAVAILABLE";
  readonly conditional_only: true;
  readonly phase_clearance: "UNAVAILABLE";
  /** what this cut cannot say, and why */
  readonly reason: string;
  readonly pinned_clock_version: number;
  readonly current_clock_version: number;
  readonly work: SameInstantWork;
}

export interface SameInstantWithheld {
  readonly verdict: "WITHHELD";
  /** non-empty, in a deterministic order */
  readonly refusals: readonly SameInstantRefusal[];
  readonly work: SameInstantWork;
}

export type SameInstantResult = SameInstantHeld | SameInstantUnavailable | SameInstantWithheld;

// ---------------------------------------------------------------------------------------------
// The check.
// ---------------------------------------------------------------------------------------------

interface MutableWork {
  lineage: LineageWork | null;
  accounting: Q13Work | null;
  fact_reads: number;
  fact_revision_lookups: number;
  group_lookups: number;
  schema_parses: number;
  canonical_comparisons: number;
  time_comparisons: number;
}

/** the fields of the unchanged representation schema, in a fixed order: what a refusal names when two complete values differ */
const VALUE_FIELDS_REPRESENTATION = [
  "pc_id",
  "status",
  "locality",
  "ledgers",
  "scope",
  "determined_at",
  "committer",
] as const;

const sameLocality = (
  a: { readonly world_id: string; readonly locus_id: string },
  b: { readonly world_id: string; readonly locus_id: string },
): boolean => a.world_id === b.world_id && a.locus_id === b.locus_id;

export function checkQ13SameInstant(input: SameInstantInput): SameInstantResult {
  const work: MutableWork = {
    lineage: null,
    accounting: null,
    fact_reads: 0,
    fact_revision_lookups: 0,
    group_lookups: 0,
    schema_parses: 0,
    canonical_comparisons: 0,
    time_comparisons: 0,
  };
  const frozen = (): SameInstantWork => ({ ...work });
  const withheld = (...refusals: SameInstantRefusal[]): SameInstantWithheld => ({
    verdict: "WITHHELD",
    refusals,
    work: frozen(),
  });

  // 1. The premises: a cut, a locality, a PC and a statement. (The rest of the premises is judged by the unchanged S3 derivation.)
  const state = input?.state;
  const premises = input?.premises;
  if (
    !state ||
    typeof state.campaign_id !== "string" ||
    state.campaign_id.length === 0 ||
    !Number.isInteger(state.revision) ||
    state.revision < 0 ||
    !state.facts ||
    typeof state.facts.get !== "function" ||
    !premises ||
    typeof premises !== "object" ||
    !premises.locality ||
    typeof premises.locality.world_id !== "string" ||
    typeof premises.locality.locus_id !== "string" ||
    typeof premises.pc_id !== "string" ||
    typeof input.declaration?.statement !== "string"
  )
    return withheld({
      code: "INPUT_INVALID",
      message:
        "the cut is not a campaign state, or the premises lack a locality, a PC identity and a declared statement",
    });
  const scopeKey = popWorkforceScopeKey(premises.locality.world_id, premises.locality.locus_id);
  const representationKey = popPcRepresentationKey(premises.pc_id);

  // 2. The unchanged S5 lineage: the stored scope is the hypothetical first group's original write, and the second descends from it.
  const lineage = checkQ13ReceiptLineage({
    history: input.history,
    state,
    expected_first: input.expected_first,
    second: input.second,
  });
  work.lineage = lineage.work;
  if (lineage.verdict !== "LINKED")
    return withheld(
      ...lineage.refusals.map((r): SameInstantRefusal => ({
        code: "LINEAGE_NOT_LINKED",
        message: `the second group does not link to the stored first write: ${r.message}`,
        cause: r.code,
        ...(r.key !== undefined ? { key: r.key } : {}),
        ...(r.differs !== undefined ? { differs: r.differs } : {}),
      })),
    );
  work.schema_parses += 2;
  const parsedFirst = CommitGroupSchema.safeParse(input.expected_first);
  const parsedSecond = CommitGroupSchema.safeParse(input.second);
  if (!parsedFirst.success || !parsedSecond.success)
    return withheld({
      code: "INPUT_INVALID",
      message: "a linked group no longer parses under the unchanged strict schema",
    });
  const first: CommitGroup = parsedFirst.data;
  const second: CommitGroup = parsedSecond.data;

  // 3. Both values parse under the unchanged schemas and are bound to one locality, one PC and the declared statement.
  work.schema_parses += 2;
  const firstValue = PopulationWorkforceScopeSchema.safeParse(first.writes[0]!.value);
  const secondValue = PopulationPcRepresentationSchema.safeParse(second.writes[0]!.value);
  const bad: SameInstantRefusal[] = [];
  if (!firstValue.success)
    bad.push({
      code: "FIRST_VALUE_MALFORMED",
      message: "the first group's value is not a workforce scope under the unchanged schema",
      group: "first",
      key: scopeKey,
    });
  if (!secondValue.success)
    bad.push({
      code: "SECOND_VALUE_MALFORMED",
      message: "the second group's value is not a PC representation under the unchanged schema",
      group: "second",
      key: representationKey,
    });
  if (!firstValue.success || !secondValue.success) return withheld(...bad);
  const scope = firstValue.data;
  const representation = secondValue.data;
  if (lineage.scope_key !== scopeKey || !sameLocality(scope.locality, premises.locality))
    bad.push({
      code: "FIRST_LOCALITY_MISMATCH",
      message: "the first group's scope is not at the bound locality's slot, or concerns another",
      group: "first",
      key: lineage.scope_key,
    });
  if (second.writes[0]!.key !== representationKey || representation.pc_id !== premises.pc_id)
    bad.push({
      code: "SECOND_PC_MISMATCH",
      message:
        "the second group's determination is not at the bound PC's slot, or concerns another PC",
      group: "second",
      key: second.writes[0]!.key,
    });
  if (!sameLocality(representation.locality, premises.locality))
    bad.push({
      code: "SECOND_LOCALITY_MISMATCH",
      message: "the second group's determination concerns another locality than the bound one",
      group: "second",
      key: second.writes[0]!.key,
    });
  if (scope.scope.statement !== input.declaration.statement)
    bad.push({
      code: "DECLARATION_MISMATCH",
      message: "the first group's scope does not carry the expected declared statement",
      group: "first",
      key: scopeKey,
    });
  if (bad.length > 0) return withheld(...bad);

  // 4. The current canonical instant of the cut, by the existing temporal state schema; the clock fact is the one point read.
  work.fact_reads += 1;
  const clockFact = state.facts.get(TEMPORAL_STATE_KEY);
  work.schema_parses += 1;
  const clock = clockFact ? TemporalStateSchema.safeParse(clockFact.value) : undefined;
  if (!clockFact || !clock?.success)
    return withheld({
      code: "NO_CANONICAL_CLOCK",
      message: "the cut holds no canonical clock that parses under the unchanged temporal schema",
      key: TEMPORAL_STATE_KEY,
    });
  const now = clock.data.canonical_time;

  // 5. The unchanged S3 derivation over the actual cut: ONE scoped census. The stored scope must be current, the slot of the second
  //    value vacant and the PC outside; what it yields is the accounting and the candidate the second value must equal.
  const derived = deriveQ13Representation(state.facts, premises);
  work.accounting = derived.work;
  if (derived.verdict !== "DERIVED")
    return withheld(
      ...derived.refusals.map((r): SameInstantRefusal => ({
        code: "ACCOUNTING_NOT_DERIVED",
        message: `the unchanged derivation yields no accounting at this cut: ${r.message}`,
        cause: r.code,
        ...(r.key !== undefined ? { key: r.key } : {}),
      })),
    );
  // The stored scope's ledger pins, identities and counts are already judged here: the unchanged derivation returns DERIVED only for a
  // stored scope that is current against these very ledgers (`SCOPE_NOT_CURRENT` otherwise), so no second comparison is made.
  const defects: SameInstantRefusal[] = [];
  work.canonical_comparisons += 1;
  if (!canonicalEqual(representation, derived.representation_candidate)) {
    const candidate = derived.representation_candidate;
    const differs = VALUE_FIELDS_REPRESENTATION.filter(
      (f) => !canonicalEqual(representation[f], candidate[f]),
    );
    work.canonical_comparisons += VALUE_FIELDS_REPRESENTATION.length;
    defects.push({
      code: "SECOND_VALUE_NOT_DERIVED",
      message:
        "the second group's determination is not what the unchanged derivation yields over this cut",
      group: "second",
      key: representationKey,
      differs,
    });
  }

  // 6. One canonical instant: both values were determined at the cut's current canonical time (the existing `compareTime`).
  work.time_comparisons += 2;
  if (compareTime(now, scope.determined_at) !== 0)
    defects.push({
      code: "NOT_AT_CURRENT_INSTANT",
      message: "the first group's scope was not determined at the current canonical instant",
      group: "first",
      key: scopeKey,
      differs: ["determined_at"],
    });
  if (compareTime(now, representation.determined_at) !== 0)
    defects.push({
      code: "NOT_AT_CURRENT_INSTANT",
      message: "the second group's determination was not made at the current canonical instant",
      group: "second",
      key: representationKey,
      differs: ["determined_at"],
    });

  // 7. The exact clock evidence of each group. The current clock must be the original write of an addressed committed group.
  work.fact_revision_lookups += 1;
  const clockRevision = admissionFactRevision(input.history, state, TEMPORAL_STATE_KEY);
  if (clockRevision === undefined)
    defects.push({
      code: "CLOCK_NOT_ADDRESSED",
      message:
        "the core's evidence does not prove the cut's clock against its original committed group",
      key: TEMPORAL_STATE_KEY,
    });
  const clockPins = (g: CommitGroup) => g.reads.filter((r) => r.key === TEMPORAL_STATE_KEY);
  const currentClockGroup = clockFact.provenance.group_id;

  // 7a. The second group: one clock read, at the version the cut holds, and a dependency on the group that wrote it.
  {
    const pins = clockPins(second);
    if (pins.length !== 1 || pins[0]!.version !== clockFact.version)
      defects.push({
        code: "CLOCK_READ_INVALID",
        message:
          "the second group does not read the cut's clock exactly once at its current version",
        group: "second",
        key: TEMPORAL_STATE_KEY,
      });
    else if (!second.depends_on.includes(currentClockGroup))
      defects.push({
        code: "CLOCK_DEPENDENCY_MISSING",
        message: "the second group does not depend on the group that wrote the current clock",
        group: "second",
        key: TEMPORAL_STATE_KEY,
      });
  }

  // 7b. The first group: its original clock pin is still the cut's version (then its basis is the cut's clock), or an addressed
  //     committed group among its own dependencies wrote exactly the pinned version (then its basis is that group's value).
  let firstBasis: SameInstantHeld["first_clock_basis"] | undefined;
  let unavailable: { reason: string; pinned: number } | undefined;
  {
    const pins = clockPins(first);
    const pin = pins[0];
    if (pins.length !== 1 || !pin)
      defects.push({
        code: "CLOCK_READ_INVALID",
        message: "the first group does not read the clock exactly once",
        group: "first",
        key: TEMPORAL_STATE_KEY,
      });
    else if (pin.version === clockFact.version) {
      if (!first.depends_on.includes(currentClockGroup))
        defects.push({
          code: "CLOCK_DEPENDENCY_MISSING",
          message: "the first group does not depend on the group that wrote the clock it read",
          group: "first",
          key: TEMPORAL_STATE_KEY,
        });
      else firstBasis = "UNCHANGED_VERSION";
    } else {
      // the clock has been rewritten since: look, by exact identity, for the committed group that wrote the pinned version
      let witness: CanonicalTime | undefined;
      for (const id of first.depends_on) {
        work.group_lookups += 1;
        const addressed = admissionCommittedGroup(input.history, state, id);
        const write = addressed?.group.writes.find((w) => w.key === TEMPORAL_STATE_KEY);
        if (!write || write.expected_version + 1 !== pin.version) continue;
        work.schema_parses += 1;
        const value = TemporalStateSchema.safeParse(write.value);
        if (value.success) witness = value.data.canonical_time;
        break;
      }
      if (!witness)
        unavailable = {
          reason:
            "the clock the first group read has been rewritten, and no addressed committed group among its dependencies proves the version it read: this cut cannot say what instant that clock held",
          pinned: pin.version,
        };
      else {
        firstBasis = "WITNESSED_EARLIER_VERSION";
        work.time_comparisons += 2;
        if (compareTime(witness, scope.determined_at) !== 0)
          defects.push({
            code: "FIRST_CLOCK_BASIS_MISMATCH",
            message:
              "the first group's scope was not determined at the instant its own clock read held",
            group: "first",
            key: scopeKey,
          });
        if (compareTime(witness, now) !== 0)
          defects.push({
            code: "NOT_AT_CURRENT_INSTANT",
            message:
              "the clock the first group read held another instant than the cut's current canonical instant",
            group: "first",
            key: TEMPORAL_STATE_KEY,
            differs: ["clock_basis"],
          });
      }
    }
  }

  // 8. The other reads and dependencies of each group: every ledger the accounting rests on is read once, at the version the cut holds,
  //    and depended on through the group that wrote it; and no other read pin of either group is stale (a group's own slot excepted).
  const ledgers = derived.accounting.representations.map((r) => r.fact_key);
  for (const [role, group] of [
    ["first", first],
    ["second", second],
  ] as const) {
    const own = new Set(group.writes.map((w) => w.key));
    for (const key of ledgers) {
      const pins = group.reads.filter((r) => r.key === key);
      work.fact_reads += 1;
      const fact = state.facts.get(key);
      if (pins.length === 0)
        defects.push({
          code: "READ_MISSING",
          message: "the group does not read a ledger the accounting rests on",
          group: role,
          key,
        });
      else if (pins.length !== 1 || !fact || pins[0]!.version !== fact.version)
        defects.push({
          code: "READ_STALE",
          message: "the group does not read the ledger exactly once at the version the cut holds",
          group: role,
          key,
        });
      else if (!group.depends_on.includes(fact.provenance.group_id))
        defects.push({
          code: "DEPENDENCY_MISSING",
          message: "the group does not depend on the group that wrote a ledger it read",
          group: role,
          key,
        });
    }
    const checked = new Set<string>([TEMPORAL_STATE_KEY, ...ledgers, ...own]);
    for (const read of group.reads) {
      if (checked.has(read.key)) continue;
      work.fact_reads += 1;
      if (read.version !== (state.facts.get(read.key)?.version ?? 0))
        defects.push({
          code: "READ_STALE",
          message: "a read pin of the group is not the version the cut holds",
          group: role,
          key: read.key,
        });
    }
  }

  if (defects.length > 0) return withheld(...defects);
  if (unavailable)
    return {
      verdict: "UNAVAILABLE",
      conditional_only: true,
      phase_clearance: "UNAVAILABLE",
      reason: unavailable.reason,
      pinned_clock_version: unavailable.pinned,
      current_clock_version: clockFact.version,
      work: frozen(),
    };
  return {
    verdict: "SAME_INSTANT",
    conditional_only: true,
    phase_clearance: "UNAVAILABLE",
    canonical_instant: now,
    first_clock_basis: firstBasis!,
    scope_key: scopeKey,
    representation_key: representationKey,
    original_revision: lineage.original_revision,
    first_group_id: first.group_id,
    second_group_id: second.group_id,
    work: frozen(),
  };
}
