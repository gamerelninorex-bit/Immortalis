import {
  CANON_WRITE_AUTHORITY,
  PC_REPRESENTATION_INCLUDED,
  TEMPORAL_STATE_KEY,
  popPcRepresentationKey,
  popWorkforceScopeKey,
  type CommitGroup,
  type OwnerFact,
} from "@immortalis/contracts";
import { P5_Q13_ORIGINAL_POPULATION_RULE } from "./p5-q13-rule.ts";
import { resolveKey } from "./registry.ts";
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
 * Derived from the unchanged S3 kernel over the full enumerable prestate. Anything the kernel cannot derive WRITES NOTHING: a
 * missing, extra, malformed or unrecognised carrier, a counted PC, a mismatched bound, a stale or occupied slot, UNKNOWN. INCLUDED is
 * never a canonical write: it is reported as a labelled NONCANONICAL record that qualifies nothing.
 */

/** Opaque, fixed identities of the two publications: one original scope and one original determination per campaign, so a retry IS a replay. */
export interface Q13Publication {
  readonly group_id: string;
  readonly intent_id: string;
  readonly cause: string;
  readonly basis: string;
  readonly secrecy: string;
}

export const P5_Q13_SCOPE_OPERATION = "population-establish-p5-workforce-scope";
export const P5_Q13_REPRESENTATION_OPERATION = "population-determine-p5-workforce-representation";

export const P5_Q13_SCOPE_PUBLICATION: Q13Publication = Object.freeze({
  group_id: "p5-q13-original-workforce-scope-group",
  intent_id: "p5-q13-original-workforce-scope-intent",
  cause: P5_Q13_SCOPE_OPERATION,
  basis: "p5-q13-original-population-rule",
  secrecy: "engine-internal",
});
export const P5_Q13_REPRESENTATION_PUBLICATION: Q13Publication = Object.freeze({
  group_id: "p5-q13-original-workforce-representation-group",
  intent_id: "p5-q13-original-workforce-representation-intent",
  cause: P5_Q13_REPRESENTATION_OPERATION,
  basis: "p5-q13-original-population-rule",
  secrecy: "engine-internal",
});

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
export function buildQ13ScopeGroup(
  cut: Q13Cut,
  premises: Q13Premises,
  declaration: Q13Declaration,
): Q13ProducerResult {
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
      [TEMPORAL_STATE_KEY, ...derived.accounting.representations.map((r) => r.fact_key)],
      P5_Q13_SCOPE_PUBLICATION,
    ),
    work: derived.work,
  };
}

/**
 * Group 2: the PC's original determination at the cut, over a stored scope that must be THIS producer's own first write at the
 * same instant. Only OUTSIDE_AGGREGATE from a current complete scope is a write; UNKNOWN writes nothing; INCLUDED is reported as a
 * labelled noncanonical observation that never qualifies.
 */
export function buildQ13RepresentationGroup(cut: Q13Cut, premises: Q13Premises): Q13ProducerResult {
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
        ...rep.ledgers.map((l) => l.fact_key),
        ...(rep.scope ? [rep.scope.fact_key] : []),
      ],
      P5_Q13_REPRESENTATION_PUBLICATION,
    ),
    work: derived.work,
  };
}

export type Q13ProducerErrorCode =
  StoreCommitErrorCode | "NO_WRITE" | "LINEAGE_NOT_ORIGINAL" | "STATE_UNAVAILABLE";

export type Q13Published =
  | {
      readonly verdict: "COMMITTED";
      readonly outcome: CommitOutcome;
    }
  | {
      /** the same identity had already committed: reconciled by identity, nothing was written again */
      readonly verdict: "RECONCILED";
      readonly outcome: CommitOutcome;
    }
  | { readonly verdict: "NO_WRITE"; readonly result: Q13NoWrite }
  | { readonly verdict: "REFUSED"; readonly code: Q13ProducerErrorCode; readonly message: string };

/**
 * The producer pair over one campaign store. It never chooses a rule, owner, facet or authority and has no way to write anything
 * but the two groups above. A retry is made by IDENTITY first (RC-16): an already-committed original is reconciled, never re-derived
 * at a later cut.
 */
export class P5Q13Producer {
  readonly #store: CampaignStore;
  readonly #premises: Q13Premises;
  readonly #declaration: Q13Declaration;

  constructor(store: CampaignStore, premises: Q13Premises, declaration: Q13Declaration) {
    this.#store = store;
    this.#premises = premises;
    this.#declaration = declaration;
  }

  /** The cut is the store's own exact canonical state. There is no fallback that scans the journal or lists facts. */
  #cut(): Q13Cut | undefined {
    const state = this.#store.canonicalState?.();
    return state ? { campaign_id: this.#store.head().campaign_id, facts: state.facts } : undefined;
  }

  async #publish(
    build: (cut: Q13Cut) => Q13ProducerResult,
    publication: Q13Publication,
  ): Promise<Q13Published> {
    const prior = this.#store.lookupReceipt(publication.intent_id);
    if (prior) {
      const committed = this.#store.committedGroup(publication.intent_id);
      if (!committed || committed.group_id !== publication.group_id)
        return {
          verdict: "REFUSED",
          code: "LINEAGE_NOT_ORIGINAL",
          message: "the intent identity belongs to a different committed group",
        };
      return { verdict: "RECONCILED", outcome: { receipt: prior, replayed: true } };
    }
    const cut = this.#cut();
    if (!cut)
      return {
        verdict: "REFUSED",
        code: "STATE_UNAVAILABLE",
        message: "the store exposes no exact canonical state, and the producer never scans for one",
      };
    const built = build(cut);
    if (built.verdict === "NO_WRITE") return { verdict: "NO_WRITE", result: built };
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
    return this.#publish(
      (cut) => buildQ13ScopeGroup(cut, this.#premises, this.#declaration),
      P5_Q13_SCOPE_PUBLICATION,
    );
  }

  /** `population-determine-p5-workforce-representation` */
  determineRepresentation(): Promise<Q13Published> {
    return this.#publish(
      (cut) => buildQ13RepresentationGroup(cut, this.#premises),
      P5_Q13_REPRESENTATION_PUBLICATION,
    );
  }
}
