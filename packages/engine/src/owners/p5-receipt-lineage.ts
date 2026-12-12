import { CommitGroupSchema, type CommitGroup } from "@immortalis/contracts";
import {
  admissionCommittedGroup,
  admissionFactRevision,
  type AdmissionHistory,
  type CampaignState,
} from "../commit/campaign-core.ts";
import { canonicalEqual } from "../hash.ts";
import { resolveKey } from "./registry.ts";
import { isP5Q13OriginalPopulationRule } from "./p5-q13-rule.ts";

/**
 * P5-S5 / WAIT-6 — the DORMANT, nonwriting, CONDITIONAL receipt-lineage predicate for a Q13 second first write.
 *
 * What it is: a pure, synchronous check, made at ONE exact serialized cut, that a proposed second group links to the original committed
 * first group and receipt of the stored Population workforce scope. It is given (a) the opaque addressed evidence the existing commit core
 * hands an admission at that cut, (b) the cut's own state, (c) an explicitly HYPOTHETICAL complete first-write group (the group a Q13 scope
 * producer would have committed), and (d) the proposed second group. It resolves the stored scope from the state, proves it against its
 * original committed group and receipt with the core's own two addressed accessors (`admissionFactRevision`, `admissionCommittedGroup`),
 * compares that original group, field for field and member for member, with the hypothetical one using the existing `canonicalEqual`, and
 * checks the second group's explicit read of the scope's exact version, its dependency on the original group, its distinct identity, its
 * own single first-write slot (exactly one write) and its source-rule lineage. No producer logic is repeated: the expected group is the caller's, never derived here.
 *
 * What it is not (Q13 ratification 2026-12-04 and the C1/C2 clause D, design only, construction HOLD for everything below):
 *  - not a receipt, permission, qualification, adoption or eligibility verdict. LINKED states only that the ADDRESSED committed group and
 *    receipt of the stored scope equal THIS hypothetical group, and that THIS second group reads that scope's version 1 and depends on
 *    that group. It is conditional on the caller's hypothetical derivation: that derivation is NOT authenticated here. It proves no actual
 *    author or authority, no original opening, no canonical same instant, no actual Q13 producer, no currentness of any other input and
 *    no lawful admission. The first write's source rule is the caller's premise, not an adopted rule, and no constant for it exists here;
 *  - not a default positive: the first group's rule must differ from every citation the registry gives the scope kind (the existing CPAA
 *    publisher's and the Option A completion's), so a value that merely matches, copied provenance, a status or receipt-shaped data never
 *    links. Missing, fabricated, stale, detached, cross-core or cross-campaign history, a group or receipt that differs in any field, a
 *    future receipt, a second group that reuses an identity, and every other defect WITHHOLD, naming why;
 *  - the P5 Package A exception, and the FORMER scope kept apart from the CURRENT role: as shipped at S5 the Q13 citation did not exist,
 *    so the predicate could only be exercised with a hypothetical first group. Since Package A the ratified Q13 citation is registered
 *    on the scope kind (an additive alternate), so it ALONE is exempt from the refusal just described, recognised only by the exact
 *    field-for-field identity of the registered rule constant (`isP5Q13OriginalPopulationRule`), never by name, URL, prefix or shape: a
 *    counterfeit citation is not that rule and is still refused. The predicate stays CONDITIONAL exactly as before, but it is NO LONGER
 *    UNCALLED: it is called by exactly one production module, S6 (the same-instant check), and the Q13 original-publication judge calls
 *    S6 when it judges a representation write, so S5 is reached INDIRECTLY, through S6, by that judge only (the judge itself applies its own
 *    exact original request and names no S5 symbol; the sentence further below that S5 "is called by no admission ... path" is the S5-era
 *    statement, kept as history, and is superseded in exactly this way). LINKED is still only a statement about the addressed committed
 *    group and receipt, never a qualification or a permission;
 *  - not a general receipt API, a checkpoint trust extension, a history policy or an activation: it is deliberately NOT exported from the
 *    engine index, is called by no admission, extension, commit, persistence, replay or history path, and adds no operation, kind or registry rule;
 *  - not a writer: it holds no store, makes no commit, mints no identity and persists nothing. S3 (accounting and currentness) and S4
 *    (whole-group roster comparison) remain separate and are neither imported nor widened.
 *
 * What it relies on, and does not repeat: the core's own accessors prove that the stored fact is exactly the original write of an
 * addressed committed group, and that the group's receipt is its own (identity, campaign, rule, authority, digest and a revision the
 * cut has reached). This predicate adds only what they cannot know: the comparison with the hypothetical group, the tie between the
 * two proofs, and the checks on the second group.
 *
 * Work. Every lookup is addressed by an exact key or group identity: one fact-version proof, two group lookups, one stored-fact read and
 * one registry resolution per write member. It never enumerates the state's facts or the journal, so nothing about unrelated world
 * history can add to it; `work` counts what the call actually did so that growth can be measured and pinned.
 */

// ---------------------------------------------------------------------------------------------
// Premises and results.
// ---------------------------------------------------------------------------------------------

export interface LineageInput {
  /** the opaque addressed evidence the commit core supplied to an admission at this cut; never constructed, copied or reconstructed here */
  readonly history: AdmissionHistory | undefined;
  /** the exact cut the second group is judged at: the actual prestate of a live check or of an incremental replay step */
  readonly state: CampaignState;
  /** HYPOTHETICAL: the complete first-write group a Q13 scope producer would have committed. Untrusted and unauthenticated. */
  readonly expected_first: unknown;
  /** the proposed second group. Untrusted: parsed strictly before anything else is read from it. */
  readonly second: unknown;
}

export type LineageRefusalCode =
  // the premises
  | "INPUT_INVALID"
  | "EXPECTED_MALFORMED"
  | "SECOND_MALFORMED"
  | "CAMPAIGN_MISMATCH"
  // the hypothetical first group
  | "EXPECTED_NOT_ONE_WRITE"
  | "EXPECTED_KEY_INVALID"
  | "EXPECTED_NOT_FIRST_WRITE"
  | "EXPECTED_RULE_NATIVE_ORIGIN"
  // the stored scope at the cut
  | "SCOPE_MISSING"
  | "SCOPE_FACT_MISMATCH"
  | "SCOPE_NOT_VERSION_ONE"
  // the addressed evidence
  | "HISTORY_ABSENT"
  | "HISTORY_NOT_FOR_THIS_CUT"
  | "ORIGINAL_GROUP_NOT_ADDRESSED"
  | "ORIGINAL_GROUP_NOT_EXPECTED"
  | "RECEIPT_MISMATCH"
  // the proposed second group
  | "SECOND_NOT_DISTINCT"
  | "SECOND_ALREADY_COMMITTED"
  | "SECOND_READ_MISSING"
  | "SECOND_READ_WRONG_VERSION"
  | "SECOND_DEPENDENCY_MISSING"
  | "SECOND_RULE_LINEAGE"
  | "SECOND_AUTHORITY_MISMATCH"
  | "SECOND_NOT_ONE_WRITE"
  | "SECOND_KEY_INVALID"
  | "SECOND_DUPLICATE_MEMBER"
  | "SECOND_NOT_FIRST_WRITE";

export interface LineageRefusal {
  readonly code: LineageRefusalCode;
  readonly message: string;
  /** the fact key concerned, when one is */
  readonly key?: string;
  /** the parts that differ, in a fixed order, when two complete values were compared */
  readonly differs?: readonly string[];
}

/** Deterministic operation counts: what the call actually did, so growth can be measured and pinned. */
export interface LineageWork {
  /** exact-key reads of the state's facts (never an enumeration) */
  readonly fact_reads: number;
  /** addressed fact-version proofs asked of the core's evidence */
  readonly fact_revision_lookups: number;
  /** addressed committed-group lookups asked of the core's evidence */
  readonly group_lookups: number;
  readonly schema_parses: number;
  readonly kind_resolutions: number;
  readonly canonical_comparisons: number;
  /** field comparisons made only to say what differs in a refusal */
  readonly difference_comparisons: number;
}

export interface LineageLinked {
  readonly verdict: "LINKED";
  /** a statement about the addressed relationship alone, under the caller's hypothetical expected group: no receipt, permission or verdict of any authority */
  readonly conditional_only: true;
  readonly scope_key: string;
  /** the campaign revision the core's evidence proves the stored scope's original group was committed at */
  readonly original_revision: number;
  readonly first_group_id: string;
  readonly second_group_id: string;
  readonly work: LineageWork;
}

export interface LineageWithheld {
  readonly verdict: "WITHHELD";
  /** non-empty, in a deterministic order */
  readonly refusals: readonly LineageRefusal[];
  readonly work: LineageWork;
}

export type LineageResult = LineageLinked | LineageWithheld;

// ---------------------------------------------------------------------------------------------
// The predicate.
// ---------------------------------------------------------------------------------------------

/** the registered kinds of the two Q13 first writes: the existing Population scope and PC representation kinds, by registry identity */
const SCOPE_KIND = "population_workforce_scope";
const SECOND_KIND = "population_pc_representation";

/** a key is exact: no wildcard or placeholder character may stand in it (the registry's patterns would otherwise accept them) */
const WILDCARD = /[*?{}]/;

interface MutableWork {
  fact_reads: number;
  fact_revision_lookups: number;
  group_lookups: number;
  schema_parses: number;
  kind_resolutions: number;
  canonical_comparisons: number;
  difference_comparisons: number;
}

const GROUP_FIELDS = [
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
const MEMBER_FIELDS = [
  "key",
  "owner",
  "facet",
  "value",
  "unit",
  "basis",
  "secrecy",
  "expected_version",
] as const;

/** What differs between the original committed group and the hypothetical one: field names, then write members. Diagnostic only. */
function differences(original: CommitGroup, expected: CommitGroup, work: MutableWork): string[] {
  const out: string[] = [];
  for (const f of GROUP_FIELDS) {
    work.difference_comparisons += 1;
    if (!canonicalEqual(original[f], expected[f])) out.push(f);
  }
  if (original.writes.length !== expected.writes.length) {
    out.push(`writes:count ${original.writes.length} != ${expected.writes.length}`);
    return out;
  }
  original.writes.forEach((w, i) => {
    for (const f of MEMBER_FIELDS) {
      work.difference_comparisons += 1;
      if (!canonicalEqual(w[f], expected.writes[i]![f])) out.push(`writes[${i}].${f}`);
    }
  });
  return out;
}

export function checkQ13ReceiptLineage(input: LineageInput): LineageResult {
  const work: MutableWork = {
    fact_reads: 0,
    fact_revision_lookups: 0,
    group_lookups: 0,
    schema_parses: 0,
    kind_resolutions: 0,
    canonical_comparisons: 0,
    difference_comparisons: 0,
  };
  const withheld = (...refusals: LineageRefusal[]): LineageWithheld => ({
    verdict: "WITHHELD",
    refusals,
    work: { ...work },
  });

  // 1. The premises: a cut, and two groups that parse with the unchanged strict schema.
  const state = input?.state;
  if (
    !state ||
    typeof state.campaign_id !== "string" ||
    state.campaign_id.length === 0 ||
    !Number.isInteger(state.revision) ||
    state.revision < 0 ||
    !state.facts ||
    typeof state.facts.get !== "function"
  )
    return withheld({
      code: "INPUT_INVALID",
      message: "the cut is not a campaign state: an id, a revision and facts read by exact key",
    });
  const bad: LineageRefusal[] = [];
  work.schema_parses += 1;
  const parsedFirst = CommitGroupSchema.safeParse(input.expected_first);
  work.schema_parses += 1;
  const parsedSecond = CommitGroupSchema.safeParse(input.second);
  if (!parsedFirst.success)
    bad.push({
      code: "EXPECTED_MALFORMED",
      message:
        "the hypothetical first group is not a complete commit group (unchanged strict schema)",
    });
  if (!parsedSecond.success)
    bad.push({
      code: "SECOND_MALFORMED",
      message: "the proposed second group is not a complete commit group (unchanged strict schema)",
    });
  if (!parsedFirst.success || !parsedSecond.success) return withheld(...bad);
  const first = parsedFirst.data;
  const second = parsedSecond.data;
  if (first.campaign_id !== state.campaign_id)
    bad.push({
      code: "CAMPAIGN_MISMATCH",
      message: "the hypothetical first group is for another campaign than the cut's",
    });
  if (second.campaign_id !== state.campaign_id)
    bad.push({
      code: "CAMPAIGN_MISMATCH",
      message: "the proposed second group is for another campaign than the cut's",
    });
  if (bad.length > 0) return withheld(...bad);

  // 2. The hypothetical first group is ONE exact, first, version-0 write of the registered scope kind, under a rule that is not the
  //    existing publishers' (a value that merely matches the native scope can never be the Q13 first write).
  if (first.writes.length !== 1)
    return withheld({
      code: "EXPECTED_NOT_ONE_WRITE",
      message: "the hypothetical first group is not exactly one scope write",
    });
  const firstWrite = first.writes[0]!;
  const scopeKey = firstWrite.key;
  work.kind_resolutions += 1;
  const scopeKind = WILDCARD.test(scopeKey) ? undefined : resolveKey(scopeKey)?.kind;
  if (
    !scopeKind ||
    scopeKind.id !== SCOPE_KIND ||
    scopeKind.owner !== first.owner ||
    scopeKind.facet !== first.facet ||
    scopeKind.owner !== firstWrite.owner ||
    scopeKind.facet !== firstWrite.facet
  )
    return withheld({
      code: "EXPECTED_KEY_INVALID",
      message:
        "the hypothetical first group's write is not an exact key of the registered scope kind in that kind's own owner and facet",
      key: scopeKey,
    });
  if (firstWrite.expected_version !== 0)
    return withheld({
      code: "EXPECTED_NOT_FIRST_WRITE",
      message: "the hypothetical first group's write is not a version-0 first write",
      key: scopeKey,
    });
  const nativeRules = [
    scopeKind.rule,
    scopeKind.legacyRule?.rule,
    ...(scopeKind.laterLegacyRules ?? []).map((l) => l.rule),
    ...(scopeKind.alternateRules ?? []).map((a) => a.rule),
  ];
  for (const rule of nativeRules) {
    if (rule === undefined) continue;
    // P5 Package A: the ratified Q13 citation is registered on the kind as an additive alternate (otherwise no group could carry it
    // through the registry), so it appears in this list. It is the one distinct source rule this predicate exists to link, never the
    // existing publishers' origin: it alone is exempt. Every other registered citation (CPAA, OPTION_A_V9, the legacy rules) still refuses.
    // Exemption by exact identity only: a counterfeit citation of any shape is not the registered rule and falls through to the refusal below.
    if (isP5Q13OriginalPopulationRule(rule)) continue;
    work.canonical_comparisons += 1;
    if (canonicalEqual(rule, first.rule))
      return withheld({
        code: "EXPECTED_RULE_NATIVE_ORIGIN",
        message:
          "the hypothetical first group carries a citation the registry already gives the scope kind (the existing publishers' origin), not a distinct source rule",
        key: scopeKey,
      });
  }

  // 3. The stored scope, read by its exact key at the cut: present, the kind's own owner and facet, and at version 1.
  work.fact_reads += 1;
  const stored = state.facts.get(scopeKey);
  if (!stored)
    return withheld({
      code: "SCOPE_MISSING",
      message: "no scope is stored at the cut: there is no original write to link to",
      key: scopeKey,
    });
  if (stored.owner !== first.owner || stored.facet !== first.facet)
    return withheld({
      code: "SCOPE_FACT_MISMATCH",
      message: "the stored fact is not in the scope kind's owner and facet",
      key: scopeKey,
    });
  if (stored.version !== 1)
    return withheld({
      code: "SCOPE_NOT_VERSION_ONE",
      message:
        "the stored scope is not at version 1, so it is not the one first write the original group made",
      key: scopeKey,
    });

  // 4. The addressed evidence. The core alone mints it and recognises it; a forgery, a copy, a view of another core, campaign or cut, a
  //    fact its history does not prove, and a group no journal holds all prove nothing, so each yields no address.
  if (input.history === undefined || input.history === null || typeof input.history !== "object")
    return withheld({
      code: "HISTORY_ABSENT",
      message: "no addressed history was supplied for this cut",
      key: scopeKey,
    });
  work.fact_revision_lookups += 1;
  const revision = admissionFactRevision(input.history, state, scopeKey);
  if (revision === undefined)
    return withheld({
      code: "HISTORY_NOT_FOR_THIS_CUT",
      message:
        "the supplied history does not prove the stored scope against its original committed group at this cut (absent, forged, stale, detached, another core or campaign, or uncommitted provenance)",
      key: scopeKey,
    });
  work.group_lookups += 1;
  const original = admissionCommittedGroup(input.history, state, stored.provenance.group_id);
  if (!original)
    return withheld({
      code: "ORIGINAL_GROUP_NOT_ADDRESSED",
      message:
        "the stored scope's original group is not addressed by the core's evidence at this cut",
      key: scopeKey,
    });

  // 5. The original committed group IS the hypothetical first group (every field, every member), and its receipt is that group's own.
  work.canonical_comparisons += 1;
  if (!canonicalEqual(original.group, first))
    return withheld({
      code: "ORIGINAL_GROUP_NOT_EXPECTED",
      message: "the stored scope's original committed group is not the hypothetical first group",
      key: scopeKey,
      differs: differences(original.group, first, work),
    });
  // The core's accessor has already proven the receipt is this group's own (its identity, campaign, rule, authority and digest); the one
  // thing left to tie is the receipt to the revision the fact-version proof gave, and that it is a revision this cut has reached.
  const at = original.receipt.revision;
  if (at !== revision || at < 1 || at > state.revision)
    return withheld({
      code: "RECEIPT_MISMATCH",
      message:
        "the original receipt is not at the revision the core proves the stored scope was committed at, or not at one this cut has reached",
      key: scopeKey,
      differs: ["revision"],
    });

  // 6. The proposed second group: collect every defect, so a group with several names them all.
  const defects: LineageRefusal[] = [];
  if (second.group_id === first.group_id || second.intent_id === first.intent_id)
    defects.push({
      code: "SECOND_NOT_DISTINCT",
      message: "the second group reuses the first group's group or intent identity",
    });
  work.group_lookups += 1;
  if (admissionCommittedGroup(input.history, state, second.group_id) !== undefined)
    defects.push({
      code: "SECOND_ALREADY_COMMITTED",
      message: "a group with the second group's identity is already committed at this cut",
    });
  const scopeReads = second.reads.filter((r) => r.key === scopeKey);
  if (scopeReads.length === 0)
    defects.push({
      code: "SECOND_READ_MISSING",
      message: "the second group does not read the scope",
      key: scopeKey,
    });
  else if (scopeReads.length !== 1 || scopeReads[0]!.version !== stored.version)
    defects.push({
      code: "SECOND_READ_WRONG_VERSION",
      message: "the second group does not read the scope exactly once at its stored version",
      key: scopeKey,
    });
  if (!second.depends_on.includes(first.group_id))
    defects.push({
      code: "SECOND_DEPENDENCY_MISSING",
      message: "the second group does not depend on the first group's identity",
    });
  work.canonical_comparisons += 2;
  if (!canonicalEqual(second.rule, first.rule))
    defects.push({
      code: "SECOND_RULE_LINEAGE",
      message: "the second group does not carry the first group's source rule",
    });
  if (!canonicalEqual(second.authority, first.authority))
    defects.push({
      code: "SECOND_AUTHORITY_MISMATCH",
      message: "the second group does not carry the first group's authority",
    });
  // Exactly ONE write: the second Q13 publication is one original fact (the PC representation), as the first is one (the scope), so a
  // group that carries more members is not that publication even if every member is, taken alone, a valid vacant first write. Each
  // member is still judged below, so such a group is also told what else is wrong with it.
  if (second.writes.length !== 1)
    defects.push({
      code: "SECOND_NOT_ONE_WRITE",
      message: `the second group is not exactly one write (it has ${second.writes.length})`,
    });
  const seen = new Set<string>();
  for (const write of second.writes) {
    if (seen.has(write.key)) {
      defects.push({
        code: "SECOND_DUPLICATE_MEMBER",
        message: "the second group writes one key twice",
        key: write.key,
      });
      continue;
    }
    seen.add(write.key);
    work.kind_resolutions += 1;
    const kind = WILDCARD.test(write.key) ? undefined : resolveKey(write.key)?.kind;
    if (
      !kind ||
      kind.id !== SECOND_KIND ||
      kind.owner !== second.owner ||
      kind.facet !== second.facet ||
      kind.owner !== write.owner ||
      kind.facet !== write.facet
    ) {
      defects.push({
        code: "SECOND_KEY_INVALID",
        message:
          "the second group's write is not an exact key of the registered PC representation kind in that kind's own owner and facet",
        key: write.key,
      });
      continue;
    }
    work.fact_reads += 1;
    if (write.expected_version !== 0 || state.facts.get(write.key) !== undefined)
      defects.push({
        code: "SECOND_NOT_FIRST_WRITE",
        message:
          "the second group's write is not a version-0 first write of a slot that is vacant at this cut",
        key: write.key,
      });
  }
  if (defects.length > 0) return withheld(...defects);

  return {
    verdict: "LINKED",
    conditional_only: true,
    scope_key: scopeKey,
    original_revision: revision,
    first_group_id: first.group_id,
    second_group_id: second.group_id,
    work: { ...work },
  };
}
