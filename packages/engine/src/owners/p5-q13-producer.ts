import {
  CANON_WRITE_AUTHORITY,
  CommitGroupSchema,
  PC_REPRESENTATION_INCLUDED,
  PLAYER_CHARACTER_BINDING_KEY,
  PopulationPcRepresentationSchema,
  PopulationWorkforceScopeSchema,
  TEMPORAL_STATE_KEY,
  popPcRepresentationKey,
  popWorkforceScopeKey,
  worldLocusKey,
  worldPcLocusCustodyKey,
  worldProfileKey,
  type CommitGroup,
  type CommitReceipt,
  type OwnerFact,
} from "@immortalis/contracts";
// The registry is imported FIRST on purpose: the registry <-> GM-wait custody <-> commit core cycle is order-sensitive (a module that reaches the
// core before the registry is a failing entry order under Node ESM), and the commit core now reaches this module through the P5 perimeter.
import { resolveKey } from "./registry.ts";
import { groupSha256 } from "../commit/campaign-core.ts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import { P5_Q13_ORIGINAL_POPULATION_RULE, isP5Q13OriginalPopulationRule } from "./p5-q13-rule.ts";
import type { CampaignStore, CommitOutcome, StoreCommitErrorCode } from "../persistence/store.ts";
import {
  deriveQ13Representation,
  deriveQ13Scope,
  type Q13Declaration,
  type Q13Premises,
  type Q13Refusal,
  type Q13Work,
} from "../population/p5-q13-accounting.ts";

/**
 * P5 Package A — the ORIGINAL Population Q13 producer pair (the actual owner path; nothing here is adopted, activated or reachable
 * without a separately adopted profile).
 *
 * Two separately committed first writes, in this order, at one canonical instant (Q13 ratification 2026-12-04, RED §§2–3):
 *   1. `population-establish-p5-workforce-scope`            -> the workforce scope        (kind `population_workforce_scope`)
 *   2. `population-determine-p5-workforce-representation`  -> the PC's representation    (kind `population_pc_representation`)
 * Each is exactly ONE write at `expected_version` 0, committed under `P5_Q13_ORIGINAL_POPULATION_RULE` and the canonical write
 * authority, in the owner and facet its own registered kind names. Nothing about a group is supplied by a caller except the
 * premises the (separately adopted) profile bounds: the value, the reads, the dependencies, the identities, the rule and the
 * authority are all derived here, so the same function is the producer AND the expectation admission compares a proposed group to.
 *
 * Derived from the unchanged S3 kernel over the full enumerable prestate (cost: each S3 derivation makes ONE full enumeration of the facts
 * of the cut's view inside that kernel, O(facts in the view), examining in depth only the Population candidates; this module itself scans no
 * journal and lists no facts: the cut it derives from is the store's own exact canonical state. A complete live operation derives MORE than
 * once, because the admission re-derives the group to judge it: the scope write is 3 derivations in all, the representation write 5; the
 * counts are pinned in tests/integration/p5-q13-cost.test.ts and stated in `owners/p5-q13-admission.ts`). Anything the kernel cannot derive WRITES NOTHING: a
 * missing, extra, malformed or unrecognised carrier, a counted PC, a mismatched bound, a stale or occupied slot, UNKNOWN. INCLUDED is
 * never a canonical write: it is reported as a labelled NONCANONICAL record that qualifies nothing.
 */

/**
 * The exact original input a campaign's two publications are bound to. Everything a group's identity, reads and reconciliation depend on
 * is here and nowhere else: a different profile, premises, declaration, later-phase set or origin is a DIFFERENT request.
 */
export interface Q13OriginalInput {
  /** whether the input is an adopted profile's, or a labelled noncanonical fixture's: part of every identity, never inferred from a group */
  readonly origin: "ADOPTED" | "FIXTURE_NONCANONICAL";
  readonly profile_sha256: string;
  readonly premises: Q13Premises;
  readonly declaration: Q13Declaration;
  /** every later-phase key (release, acceptance, possession, occupancy, production start) that must still be vacant at the original cut */
  readonly later_phase_keys: readonly string[];
}

/**
 * The identities of the two publications: derived from the campaign and the exact original input, so one request has one identity and a
 * changed request can never be mistaken for it (no cross-request reconciliation). `request_fingerprint` is the digest they derive from.
 */
export interface Q13Publication {
  readonly group_id: string;
  readonly intent_id: string;
  readonly cause: string;
  readonly basis: string;
  readonly secrecy: string;
  readonly request_fingerprint: string;
}

export const P5_Q13_SCOPE_OPERATION = "population-establish-p5-workforce-scope";
export const P5_Q13_REPRESENTATION_OPERATION = "population-determine-p5-workforce-representation";

export type Q13Which = "scope" | "representation";

export function q13Publication(
  which: Q13Which,
  campaignId: string,
  input: Q13OriginalInput,
): Q13Publication {
  const operation = which === "scope" ? P5_Q13_SCOPE_OPERATION : P5_Q13_REPRESENTATION_OPERATION;
  const fingerprint = sha256Canonical({
    v: 1,
    operation,
    campaign_id: campaignId,
    origin: input.origin,
    profile_sha256: input.profile_sha256,
    premises: input.premises,
    statement: input.declaration.statement,
    later_phase_keys: input.later_phase_keys,
  });
  const base =
    which === "scope"
      ? "p5-q13-original-workforce-scope"
      : "p5-q13-original-workforce-representation";
  return {
    group_id: `${base}-group-${fingerprint.slice(0, 32)}`,
    intent_id: `${base}-intent-${fingerprint.slice(0, 32)}`,
    cause: operation,
    basis: "p5-q13-original-population-rule",
    secrecy: "engine-internal",
    request_fingerprint: fingerprint,
  };
}

/**
 * Every fact the original cut depends on beyond the clock and the ledgers: the world and locus, the PC's physical custody, the operative
 * player-character binding, and the vacancy of every later phase. Each is pinned in both groups at the version the cut holds, so a change
 * to any of them (even to an equal value) is a stale read and can never be completed over.
 */
export function q13OperativeKeys(input: Q13OriginalInput): string[] {
  const { world_id, locus_id } = input.premises.locality;
  return [
    worldProfileKey(world_id),
    worldLocusKey(world_id, locus_id),
    worldPcLocusCustodyKey(input.premises.pc_id),
    PLAYER_CHARACTER_BINDING_KEY,
    ...input.later_phase_keys,
  ];
}

/** the cut a producer reads: the unchanged campaign-state shape (a campaign id and its facts) */
export interface Q13Cut {
  readonly campaign_id: string;
  readonly facts: ReadonlyMap<string, OwnerFact>;
}

/** What a producer says when it writes nothing, and why. `qualifies` is never true: an absence of a write qualifies nothing. */
export interface Q13NoWrite {
  readonly verdict: "NO_WRITE";
  readonly refusals: readonly Q13Refusal[];
  /** a labelled NONCANONICAL record of what the existing derivation observed (INCLUDED or UNKNOWN); recorded here only, never committed, never qualifying */
  readonly noncanonical_observation?: {
    readonly variant: "NONCANONICAL_INCLUDED" | "NONCANONICAL_UNKNOWN";
    readonly status: string;
    readonly qualifies: false;
  };
  readonly work: Q13Work;
}
export interface Q13Group {
  readonly verdict: "GROUP";
  /** the complete one-write group, exactly as it would be committed */
  readonly group: CommitGroup;
  readonly work: Q13Work;
}
export type Q13ProducerResult = Q13Group | Q13NoWrite;

/**
 * One exact one-write group in the shape the native publisher builds: the kind's own owner and facet, the canonical write authority,
 * every read pinned at its current version, the dependencies the distinct groups that last wrote what was read. The kind is the one
 * whose key space contains the key, never inferred from the key's spelling.
 */
function oneWrite(
  cut: Q13Cut,
  key: string,
  value: unknown,
  readKeys: readonly string[],
  publication: Q13Publication,
): CommitGroup {
  const kind = resolveKey(key)!.kind;
  const reads = [...new Set(readKeys)];
  return {
    campaign_id: cut.campaign_id,
    group_id: publication.group_id,
    intent_id: publication.intent_id,
    owner: kind.owner,
    facet: kind.facet,
    cause: publication.cause,
    rule: P5_Q13_ORIGINAL_POPULATION_RULE,
    authority: { ...CANON_WRITE_AUTHORITY },
    reads: reads.map((k) => ({ key: k, version: cut.facts.get(k)?.version ?? 0 })),
    depends_on: [...new Set(reads.flatMap((k) => cut.facts.get(k)?.provenance.group_id ?? []))],
    writes: [
      {
        key,
        owner: kind.owner,
        facet: kind.facet,
        value: value as CommitGroup["writes"][number]["value"],
        unit: null,
        basis: publication.basis,
        secrecy: publication.secrecy,
        expected_version: 0,
      },
    ],
  };
}

/** Group 1: the original workforce scope at the cut, or nothing. The authored statement is the only declaration input. */
export function buildQ13ScopeGroup(cut: Q13Cut, input: Q13OriginalInput): Q13ProducerResult {
  const { premises, declaration } = input;
  const derived = deriveQ13Scope(cut.facts, premises, declaration);
  if (derived.verdict !== "DERIVED")
    return { verdict: "NO_WRITE", refusals: derived.refusals, work: derived.work };
  const key = popWorkforceScopeKey(premises.locality.world_id, premises.locality.locus_id);
  return {
    verdict: "GROUP",
    group: oneWrite(
      cut,
      key,
      derived.scope_candidate,
      [
        TEMPORAL_STATE_KEY,
        ...q13OperativeKeys(input),
        ...derived.accounting.representations.map((r) => r.fact_key),
      ],
      q13Publication("scope", cut.campaign_id, input),
    ),
    work: derived.work,
  };
}

/**
 * Group 2: the PC's original determination at the cut, over a stored scope that must be THIS producer's own first write at the
 * same instant. Only OUTSIDE_AGGREGATE from a current complete scope is a write; UNKNOWN writes nothing; INCLUDED is reported as a
 * labelled noncanonical observation that never qualifies.
 */
export function buildQ13RepresentationGroup(
  cut: Q13Cut,
  input: Q13OriginalInput,
): Q13ProducerResult {
  const { premises } = input;
  const derived = deriveQ13Representation(cut.facts, premises);
  if (derived.verdict !== "DERIVED") {
    const observed = derived.observed_status;
    return {
      verdict: "NO_WRITE",
      refusals: derived.refusals,
      ...(observed !== undefined
        ? {
            noncanonical_observation: {
              variant:
                observed === PC_REPRESENTATION_INCLUDED
                  ? ("NONCANONICAL_INCLUDED" as const)
                  : ("NONCANONICAL_UNKNOWN" as const),
              status: observed,
              qualifies: false as const,
            },
          }
        : {}),
      work: derived.work,
    };
  }
  const rep = derived.representation_candidate;
  const key = popPcRepresentationKey(premises.pc_id);
  return {
    verdict: "GROUP",
    group: oneWrite(
      cut,
      key,
      rep,
      [
        TEMPORAL_STATE_KEY,
        ...q13OperativeKeys(input),
        ...rep.ledgers.map((l) => l.fact_key),
        ...(rep.scope ? [rep.scope.fact_key] : []),
      ],
      q13Publication("representation", cut.campaign_id, input),
    ),
    work: derived.work,
  };
}

/**
 * The cut-INDEPENDENT shape of an original publication, checked against the exact request: its identity (derived from the request
 * fingerprint), receipt, rule, authority, slot, kind, first-write version, value bounds and the pins of every operative fact (the later
 * phases pinned vacant). It cannot be re-derived at a later cut, so it is what retrieving an already-earned receipt may rest on. Returns a
 * reason, or null when the group IS this request's original publication.
 */
export function q13OriginalGroupViolation(
  which: Q13Which,
  campaignId: string,
  input: Q13OriginalInput,
  group: CommitGroup,
  receipt: CommitReceipt,
): string | null {
  const parsed = CommitGroupSchema.safeParse(group);
  if (!parsed.success) return "the stored group is not a commit group";
  const g = parsed.data;
  const publication = q13Publication(which, campaignId, input);
  if (
    receipt.campaign_id !== campaignId ||
    receipt.group_id !== g.group_id ||
    receipt.intent_id !== g.intent_id ||
    receipt.group_sha256 !== groupSha256(g)
  )
    return "the receipt is not the receipt of this group";
  if (
    g.campaign_id !== campaignId ||
    g.group_id !== publication.group_id ||
    g.intent_id !== publication.intent_id ||
    g.cause !== publication.cause
  )
    return "the group is not the publication of this exact request";
  if (!isP5Q13OriginalPopulationRule(g.rule)) return "the group does not cite the P5 original rule";
  if (!canonicalEqual(g.authority, CANON_WRITE_AUTHORITY))
    return "the group does not carry the canonical write authority";
  const { premises, declaration } = input;
  const key =
    which === "scope"
      ? popWorkforceScopeKey(premises.locality.world_id, premises.locality.locus_id)
      : popPcRepresentationKey(premises.pc_id);
  const kind = resolveKey(key)?.kind;
  if (!kind || g.owner !== kind.owner || g.facet !== kind.facet)
    return "the group is not in its slot's own owner and facet";
  const w = g.writes[0];
  if (
    g.writes.length !== 1 ||
    !w ||
    w.key !== key ||
    w.expected_version !== 0 ||
    w.owner !== kind.owner ||
    w.facet !== kind.facet ||
    w.unit !== null ||
    w.basis !== publication.basis ||
    w.secrecy !== publication.secrecy
  )
    return "the group is not exactly one first write of its slot";
  const pins = new Map(g.reads.map((r) => [r.key, r.version] as const));
  for (const k of [TEMPORAL_STATE_KEY, ...q13OperativeKeys(input)])
    if (!pins.has(k)) return "the group does not pin every operative fact of the original cut";
  for (const k of input.later_phase_keys)
    if (pins.get(k) !== 0) return "the group does not pin every later phase as vacant";
  if (which === "scope") {
    const v = PopulationWorkforceScopeSchema.safeParse(w.value);
    if (
      !v.success ||
      v.data.locality.world_id !== premises.locality.world_id ||
      v.data.locality.locus_id !== premises.locality.locus_id ||
      v.data.scope.statement !== declaration.statement
    )
      return "the stored scope is not the one this request's locality and declaration fix";
  } else {
    const v = PopulationPcRepresentationSchema.safeParse(w.value);
    if (
      !v.success ||
      v.data.pc_id !== premises.pc_id ||
      v.data.locality.world_id !== premises.locality.world_id ||
      v.data.locality.locus_id !== premises.locality.locus_id
    )
      return "the stored determination is not the one this request's PC and locality fix";
  }
  return null;
}

/**
 * Whether the operative pins of a later group are exactly those of the original first group: the same keys at the same versions, the clock
 * and the scope itself aside (the clock's same-instant proof is S6's, the scope is the first group's own write). A version that moved and
 * moved back is a different version: only an UNCHANGED version proves an unchanged input.
 */
export function q13OriginalPinsUnchanged(
  first: CommitGroup,
  later: CommitGroup,
  input: Q13OriginalInput,
): string | null {
  const a = new Map(first.reads.map((r) => [r.key, r.version] as const));
  const b = new Map(later.reads.map((r) => [r.key, r.version] as const));
  const keys = new Set([
    ...q13OperativeKeys(input),
    ...[...a.keys()].filter((k) => k !== TEMPORAL_STATE_KEY),
  ]);
  for (const k of keys) {
    if (a.get(k) === undefined || b.get(k) === undefined)
      return `an original pin is missing from one of the two groups: ${k}`;
    if (a.get(k) !== b.get(k)) return `an original input changed since the first write: ${k}`;
  }
  return null;
}

export type Q13ProducerErrorCode =
  | StoreCommitErrorCode
  | "NO_WRITE"
  | "LINEAGE_NOT_ORIGINAL"
  | "ORIGINAL_SCOPE_ABSENT"
  | "ORIGINAL_CUT_CHANGED"
  | "STATE_UNAVAILABLE";

export type Q13Published =
  | {
      readonly verdict: "COMMITTED";
      readonly outcome: CommitOutcome;
    }
  | {
      /**
       * the exact request's own original publication had already committed: its already-earned receipt is RETRIEVED, nothing was written
       * again, and NOTHING about the present cut is claimed: retrieving a receipt is not a current qualification.
       */
      readonly verdict: "RECONCILED";
      readonly outcome: CommitOutcome;
      readonly claim: "EARNED_RECEIPT_RETRIEVAL_ONLY";
      readonly current_qualification: "NOT_CLAIMED";
    }
  | { readonly verdict: "NO_WRITE"; readonly result: Q13NoWrite }
  | { readonly verdict: "REFUSED"; readonly code: Q13ProducerErrorCode; readonly message: string };

/**
 * The producer pair over one campaign store and one exact original input. It never chooses a rule, owner, facet or authority and has no
 * way to write anything but the two groups above. A retry is made by IDENTITY first (RC-16), and an identity is a request fingerprint:
 * only the exact request's own, structurally original publication is reconciled, never one that merely shares an id, and never
 * re-derived at a later cut. The second group is written only over THE first group's unchanged original pins.
 */
export class P5Q13Producer {
  readonly #store: CampaignStore;
  readonly #input: Q13OriginalInput;

  constructor(store: CampaignStore, input: Q13OriginalInput) {
    this.#store = store;
    this.#input = input;
  }

  /** The cut is the store's own exact canonical state. There is no fallback that scans the journal or lists facts. */
  #cut(): Q13Cut | undefined {
    const state = this.#store.canonicalState?.();
    return state ? { campaign_id: this.#store.head().campaign_id, facts: state.facts } : undefined;
  }

  /** the request's own earned publication of `which`: its receipt and group, or the reason it is not one */
  #earned(
    which: Q13Which,
  ): { receipt: CommitReceipt; group: CommitGroup } | { reason: string } | null {
    const campaignId = this.#store.head().campaign_id;
    const publication = q13Publication(which, campaignId, this.#input);
    const receipt = this.#store.lookupReceipt(publication.intent_id);
    if (!receipt) return null;
    const group = this.#store.committedGroup(publication.intent_id);
    if (!group) return { reason: "the receipt has no committed group" };
    const reason = q13OriginalGroupViolation(which, campaignId, this.#input, group, receipt);
    return reason ? { reason } : { receipt, group };
  }

  async #publish(
    which: Q13Which,
    build: (cut: Q13Cut) => Q13ProducerResult,
  ): Promise<Q13Published> {
    const prior = this.#earned(which);
    if (prior && "reason" in prior)
      return { verdict: "REFUSED", code: "LINEAGE_NOT_ORIGINAL", message: prior.reason };
    if (prior)
      return {
        verdict: "RECONCILED",
        outcome: { receipt: prior.receipt, replayed: true },
        claim: "EARNED_RECEIPT_RETRIEVAL_ONLY",
        current_qualification: "NOT_CLAIMED",
      };
    const first = which === "representation" ? this.#earned("scope") : null;
    if (which === "representation" && (!first || "reason" in first))
      return {
        verdict: "REFUSED",
        code: "ORIGINAL_SCOPE_ABSENT",
        message: first
          ? first.reason
          : "this request's original scope has not been committed: the determination follows it",
      };
    const cut = this.#cut();
    if (!cut)
      return {
        verdict: "REFUSED",
        code: "STATE_UNAVAILABLE",
        message: "the store exposes no exact canonical state, and the producer never scans for one",
      };
    const built = build(cut);
    if (built.verdict === "NO_WRITE") return { verdict: "NO_WRITE", result: built };
    if (first && !("reason" in first)) {
      const drift = q13OriginalPinsUnchanged(first.group, built.group, this.#input);
      if (drift) return { verdict: "REFUSED", code: "ORIGINAL_CUT_CHANGED", message: drift };
    }
    const committed = await this.#store.commit(built.group);
    if (!committed.ok)
      return {
        verdict: "REFUSED",
        code: committed.error.code,
        message: committed.error.message,
      };
    return { verdict: "COMMITTED", outcome: committed.value };
  }

  /** `population-establish-p5-workforce-scope` */
  establishScope(): Promise<Q13Published> {
    return this.#publish("scope", (cut) => buildQ13ScopeGroup(cut, this.#input));
  }

  /** `population-determine-p5-workforce-representation` */
  determineRepresentation(): Promise<Q13Published> {
    return this.#publish("representation", (cut) => buildQ13RepresentationGroup(cut, this.#input));
  }
}
