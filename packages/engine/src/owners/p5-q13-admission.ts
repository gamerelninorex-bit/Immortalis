import {
  CommitGroupSchema,
  popPcRepresentationKey,
  popWorkforceScopeKey,
} from "@immortalis/contracts";
import type { CommitGroup } from "@immortalis/contracts";
import {
  admissionCommittedGroup,
  type AdmissionHistory,
  type CampaignState,
} from "../commit/campaign-core.ts";
import type { P5Q13Verifier } from "../commit/p5-perimeter.ts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import {
  P5_Q13_SCOPE_PUBLICATION,
  buildQ13RepresentationGroup,
  buildQ13ScopeGroup,
} from "../population/p5-q13-producer.ts";
import type { Q13Declaration, Q13Premises } from "../population/p5-q13-accounting.ts";
import { checkQ13SameInstant } from "./p5-same-instant.ts";
import { isP5Q13OriginalPopulationRule } from "./p5-q13-rule.ts";
import { reject, type Rejection } from "./rejection.ts";

/**
 * P5 Package A — the exact original-publication judge of the two Q13 first writes, composed from the unchanged S3, S5 and S6 mechanisms.
 *
 * It judges only a group that already cites the P5 rule and writes a protected slot of a campaign bound to this adoption (the commit
 * core's perimeter decides that, ahead of every owner, admission and extension rule). A group is admitted only if it IS the producer's
 * own group at the exact prestate it is judged at: nothing a group carries is trusted, each field is re-derived and compared whole.
 *  - the scope (first write): the S3 derivation over the full enumerable prestate yields a group, and the proposed group equals it;
 *  - the representation (second write): the stored scope is the original committed group of the first publication (S5), both were
 *    determined at the one current canonical instant with the exact clock, ledger and dependency evidence (S6), and the proposed group
 *    equals the producer's own.
 * Anything that cannot be re-derived, linked or witnessed is refused; there is no UNAVAILABLE-as-permission. Full original-opening
 * phase clearance is not established here (S6 states it UNAVAILABLE) and is NOT claimed: it belongs to the later authenticated opening.
 */

/** What an adopted profile binds for the original Q13 publications. Immutable; never taken from a group. */
export interface P5Q13Binding {
  readonly campaign_id: string;
  /** SHA-256 of the adopted profile's raw bytes: identity input only */
  readonly profile_sha256: string;
  readonly premises: Q13Premises;
  readonly declaration: Q13Declaration;
}

/** The additive history identity of a P5-bound campaign: nothing before it is rewritten, and no non-P5 composition carries it. */
export const P5_Q13_HISTORY_SEGMENT = "+P5-Q13-ORIGINAL-POPULATION-V1";
export const P5_Q13_CHECKPOINT_SEGMENT = "+P5-Q13-ORIGINAL-POPULATION-CHECKPOINT-V1";

export const p5Q13HistorySegment = (binding: P5Q13Binding): string =>
  `${P5_Q13_HISTORY_SEGMENT}:${sha256Canonical({
    campaign_id: binding.campaign_id,
    profile_sha256: binding.profile_sha256,
    premises: binding.premises,
    statement: binding.declaration.statement,
  })}`;
export const p5Q13CheckpointSegment = (binding: P5Q13Binding): string =>
  `${P5_Q13_CHECKPOINT_SEGMENT}:${sha256Canonical({
    history: p5Q13HistorySegment(binding),
  })}`;

const refuse = (message: string, details: Record<string, unknown> = {}): Rejection =>
  reject("REFERENCE_INVALID", message, { reason: "P5_ORIGINAL_DERIVATION_REFUSED", ...details });

function judgeScope(
  group: CommitGroup,
  state: CampaignState,
  binding: P5Q13Binding,
): Rejection | null {
  const built = buildQ13ScopeGroup(state, binding.premises, binding.declaration);
  if (built.verdict !== "GROUP")
    return refuse("the original workforce scope cannot be derived at this cut: it writes nothing", {
      cause: built.refusals.map((r) => r.code),
    });
  if (!canonicalEqual(group, built.group))
    return refuse(
      "the group is not the original workforce scope the unchanged derivation yields at this cut",
      {
        key: group.writes[0]!.key,
      },
    );
  return null;
}

function judgeRepresentation(
  group: CommitGroup,
  state: CampaignState,
  history: AdmissionHistory | undefined,
  binding: P5Q13Binding,
): Rejection | null {
  const scopeKey = popWorkforceScopeKey(
    binding.premises.locality.world_id,
    binding.premises.locality.locus_id,
  );
  const stored = state.facts.get(scopeKey);
  if (!stored)
    return refuse(
      "no original workforce scope is stored: the determination has no first write to follow",
      {
        key: scopeKey,
      },
    );
  const original = admissionCommittedGroup(history, state, stored.provenance.group_id);
  if (
    !original ||
    original.group.group_id !== P5_Q13_SCOPE_PUBLICATION.group_id ||
    original.group.intent_id !== P5_Q13_SCOPE_PUBLICATION.intent_id ||
    !isP5Q13OriginalPopulationRule(original.group.rule)
  )
    return refuse(
      "the stored scope is not the P5 original first write, as the core's own evidence addresses it",
      { key: scopeKey },
    );
  const same = checkQ13SameInstant({
    history,
    state,
    premises: binding.premises,
    declaration: binding.declaration,
    expected_first: original.group,
    second: group,
  });
  if (same.verdict !== "SAME_INSTANT")
    return refuse(
      same.verdict === "UNAVAILABLE"
        ? "the original same-instant basis cannot be established at this cut: nothing is admitted on what cannot be proven"
        : "the determination does not follow the original scope at the same canonical instant",
      {
        verdict: same.verdict,
        ...(same.verdict === "WITHHELD" ? { cause: same.refusals.map((r) => r.code) } : {}),
      },
    );
  const built = buildQ13RepresentationGroup(state, binding.premises);
  if (built.verdict !== "GROUP")
    return refuse(
      "the original PC determination cannot be derived at this cut: it writes nothing",
      {
        cause: built.refusals.map((r) => r.code),
      },
    );
  if (!canonicalEqual(group, built.group))
    return refuse(
      "the group is not the original PC determination the unchanged derivation yields at this cut",
      {
        key: group.writes[0]!.key,
      },
    );
  return null;
}

/** the verifier a bound campaign's composition carries: judge only; the perimeter decides when it applies */
export function p5Q13Verifier(binding: P5Q13Binding): P5Q13Verifier {
  const scope_key = popWorkforceScopeKey(
    binding.premises.locality.world_id,
    binding.premises.locality.locus_id,
  );
  const representation_key = popPcRepresentationKey(binding.premises.pc_id);
  return {
    campaign_id: binding.campaign_id,
    scope_key,
    representation_key,
    judge(group, state, history) {
      const parsed = CommitGroupSchema.safeParse(group);
      if (!parsed.success || parsed.data.writes.length !== 1)
        return refuse("a P5 original publication is exactly one write");
      const g = parsed.data;
      const key = g.writes[0]!.key;
      if (key === scope_key) return judgeScope(g, state, binding);
      if (key === representation_key) return judgeRepresentation(g, state, history, binding);
      return refuse("the group writes no protected slot", { key });
    },
  };
}
