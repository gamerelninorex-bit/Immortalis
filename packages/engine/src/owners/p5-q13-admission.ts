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
import {
  P5_ADOPTED_CAMPAIGN_PREFIX,
  installP5Q13OriginalJudge,
  type P5Q13Binding,
} from "../commit/p5-perimeter.ts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import {
  buildQ13RepresentationGroup,
  buildQ13ScopeGroup,
  q13OriginalPinsUnchanged,
  q13Publication,
  type Q13OriginalInput,
} from "./p5-q13-producer.ts";
import { checkQ13SameInstant } from "./p5-same-instant.ts";
import { isP5Q13OriginalPopulationRule } from "./p5-q13-rule.ts";
import { reject, type Rejection } from "./rejection.ts";

/**
 * P5 Package A — the exact original-publication judge of the two Q13 first writes, composed from the unchanged S3 accounting kernel (through
 * the producer's own builders) and the unchanged S6 same-instant check, with the commit core's own addressed accessors for the stored scope.
 * This judge names no S5 symbol and applies its own exact-request comparison (the stored scope must be the original committed group of THIS
 * request's first publication), but the S5 receipt-lineage predicate IS reached, indirectly: the S6 same-instant check, which the
 * representation judge calls, calls S5 once. So S5 is called (through S6) on every representation judgement; it stays a conditional,
 * nonwriting predicate, and the earlier S3/S5/S6 header statements that S5 is uncalled are slice-era history, kept as written.
 *
 * It judges only a group that already cites the P5 rule and writes a protected slot of a campaign bound to this adoption (the commit
 * core's perimeter decides that, ahead of every owner, admission and extension rule). A group is admitted only if it IS the producer's
 * own group at the exact prestate it is judged at: nothing a group carries is trusted, each field is re-derived and compared whole.
 *  - the scope (first write): the S3 derivation over the full enumerable prestate yields a group, and the proposed group equals it;
 *  - the representation (second write): the stored scope is the original committed group of THIS request's first publication, both
 *    were determined at the one current canonical instant with the exact clock, ledger and dependency evidence (S6), every operative pin
 *    of the first group (world, locus, custody, operative binding, ledgers, the later phases vacant) is at the very version it had, and
 *    the proposed group equals the producer's own.
 *
 * The phase. Whether the opening had passed the producer's cut (release, reservation, OPEN) is evidenced only by an authenticated
 * original opening, which does not exist at this scope (S6 states `phase_clearance: "UNAVAILABLE"` in every positive and nothing here
 * claims otherwise; "same time" is not proof of an original opening). So:
 *  - an ADOPTED binding is refused EVERY write, with the reason that the phase evidence is unavailable: production writes stay refused
 *    until the later authenticated opening supplies it, and nothing here treats UNAVAILABLE, a group, a host flag or a synthetic
 *    proof as permission;
 *  - a FIXTURE binding (a labelled, noncanonical, verified fixture envelope) is judged CONDITIONALLY: the later-phase keys must be vacant
 *    at the cut. That is a fixture statement about a disposable test campaign, never a claim about any original opening.
 * Anything that cannot be re-derived, linked or witnessed is refused.
 *
 * Cost, COUNTED (tests/integration/p5-q13-cost.test.ts pins every figure below: observed calls, not an estimate). One S3 derivation makes
 * ONE full enumeration of the facts of the cut's view (O(facts in the view)), examining in depth only the Population candidates; nothing beyond
 * the view (no journal, no history walk) is enumerated. Per JUDGE call (this module): a scope write is 1 derivation; a representation write is
 * 2 derivations (S6's own, then the producer builder's) and 1 call of S5, reached through S6. Per VALIDATION of one P5 group: the perimeter
 * function runs TWICE, once in the commit core and once at the admission's own seam (the same function, for a live commit and for each
 * replayed entry), so a scope entry costs 2 derivations and a representation entry 4 derivations and 2 S5 calls. A COMPLETE live operation
 * adds the producer's own build: the scope write is 3 derivations; the representation write is 5 derivations and 2 S5 calls. A strict
 * replay of an entry costs its validation alone (2; 4 and 2 S5). An extension wrapper adds none, and an exact retry is reconciled by identity
 * at 0. Every other group of every other campaign returns at the perimeter before any of it. This is a statement of cost, not an
 * optimisation: nothing was changed to reduce it.
 */

export type { P5Q13Binding } from "../commit/p5-perimeter.ts";

/** the exact original input a binding fixes (origin by the campaign identity only; the publications' identities derive from it) */
export const q13InputOfBinding = (binding: P5Q13Binding): Q13OriginalInput => ({
  origin: binding.campaign_id.startsWith(P5_ADOPTED_CAMPAIGN_PREFIX)
    ? "ADOPTED"
    : "FIXTURE_NONCANONICAL",
  profile_sha256: binding.profile_sha256,
  premises: binding.premises,
  declaration: binding.declaration,
  later_phase_keys: binding.later_phase_keys,
});

/** The additive history identity of a P5-bound campaign: nothing before it is rewritten, and no non-P5 composition carries it. */
export const P5_Q13_HISTORY_SEGMENT = "+P5-Q13-ORIGINAL-POPULATION-V1";
export const P5_Q13_CHECKPOINT_SEGMENT = "+P5-Q13-ORIGINAL-POPULATION-CHECKPOINT-V1";

export const p5Q13HistorySegment = (binding: P5Q13Binding): string =>
  `${P5_Q13_HISTORY_SEGMENT}:${sha256Canonical({
    campaign_id: binding.campaign_id,
    profile_sha256: binding.profile_sha256,
    premises: binding.premises,
    statement: binding.declaration.statement,
    later_phase_keys: binding.later_phase_keys,
    fixture_envelope: binding.fixture_envelope ?? null,
  })}`;
export const p5Q13CheckpointSegment = (binding: P5Q13Binding): string =>
  `${P5_Q13_CHECKPOINT_SEGMENT}:${sha256Canonical({
    history: p5Q13HistorySegment(binding),
  })}`;

const refuse = (message: string, details: Record<string, unknown> = {}): Rejection =>
  reject("REFERENCE_INVALID", message, { reason: "P5_ORIGINAL_DERIVATION_REFUSED", ...details });

/**
 * The phase gate, ahead of every derivation. An adopted binding has no authenticated original-phase evidence at this scope, so it is
 * refused outright: this is not a verdict on the group but the absence of the evidence that could admit it. A fixture binding is judged
 * CONDITIONALLY, on the vacancy of the later-phase keys at the cut (a noncanonical, fixture-only statement).
 */
function phaseRefusal(
  state: CampaignState,
  binding: P5Q13Binding,
  input: Q13OriginalInput,
): Rejection | null {
  if (input.origin === "ADOPTED")
    return reject(
      "REFERENCE_INVALID",
      "the original opening's phase evidence (before any release, reservation or OPEN) is unavailable at this scope: production writes stay refused until the authenticated opening supplies it, and nothing here treats a group, a flag or UNAVAILABLE as permission",
      { reason: "P5_ORIGINAL_PHASE_EVIDENCE_UNAVAILABLE" },
    );
  const advanced = binding.later_phase_keys.filter((k) => state.facts.has(k));
  if (advanced.length > 0)
    return refuse(
      "a later phase of the opening is already present at this cut: the original opening phase has passed",
      { keys: advanced },
    );
  return null;
}

function judgeScope(
  group: CommitGroup,
  state: CampaignState,
  binding: P5Q13Binding,
  input: Q13OriginalInput,
): Rejection | null {
  const phase = phaseRefusal(state, binding, input);
  if (phase) return phase;
  const built = buildQ13ScopeGroup(state, input);
  if (built.verdict !== "GROUP")
    return refuse("the original workforce scope cannot be derived at this cut: it writes nothing", {
      cause: built.refusals.map((r) => r.code),
    });
  if (!canonicalEqual(group, built.group))
    return refuse(
      "the group is not the original workforce scope the unchanged derivation yields at this cut for this exact request",
      { key: group.writes[0]!.key },
    );
  return null;
}

function judgeRepresentation(
  group: CommitGroup,
  state: CampaignState,
  history: AdmissionHistory | undefined,
  binding: P5Q13Binding,
  input: Q13OriginalInput,
): Rejection | null {
  const phase = phaseRefusal(state, binding, input);
  if (phase) return phase;
  const scopeKey = popWorkforceScopeKey(
    binding.premises.locality.world_id,
    binding.premises.locality.locus_id,
  );
  const stored = state.facts.get(scopeKey);
  if (!stored)
    return refuse(
      "no original workforce scope is stored: the determination has no first write to follow",
      { key: scopeKey },
    );
  const original = admissionCommittedGroup(history, state, stored.provenance.group_id);
  const first = q13Publication("scope", state.campaign_id, input);
  if (
    !original ||
    original.group.group_id !== first.group_id ||
    original.group.intent_id !== first.intent_id ||
    !isP5Q13OriginalPopulationRule(original.group.rule)
  )
    return refuse(
      "the stored scope is not this exact request's original first write, as the core's own evidence addresses it",
      { key: scopeKey },
    );
  // the operative pins of the first group must be unchanged versions: an input that changed and returned to an equal value is still a
  // changed input, and an opening that advanced past the producer's cut cannot be completed over
  const drift = q13OriginalPinsUnchanged(original.group, group, input);
  if (drift) return refuse(drift, { key: group.writes[0]!.key });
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
  const built = buildQ13RepresentationGroup(state, input);
  if (built.verdict !== "GROUP")
    return refuse(
      "the original PC determination cannot be derived at this cut: it writes nothing",
      { cause: built.refusals.map((r) => r.code) },
    );
  if (!canonicalEqual(group, built.group))
    return refuse(
      "the group is not the original PC determination the unchanged derivation yields at this cut for this exact request",
      { key: group.writes[0]!.key },
    );
  return null;
}

/**
 * The ONE real judge of an original publication: a pure, deterministic function of an ISSUED binding (the perimeter calls it with the
 * verifier's own deep-frozen snapshot, never with anything a caller supplied), the group, the prestate and the core's addressed history.
 * The protected slots are derived from the binding here, never taken from a caller. Calling it directly grants nothing: it is a verdict,
 * and only the perimeter's issued verifier makes a verdict count.
 */
export function judgeP5Q13Publication(
  binding: P5Q13Binding,
  group: unknown,
  state: CampaignState,
  history: AdmissionHistory | undefined,
): Rejection | null {
  const input = q13InputOfBinding(binding);
  const scopeKey = popWorkforceScopeKey(
    binding.premises.locality.world_id,
    binding.premises.locality.locus_id,
  );
  const representationKey = popPcRepresentationKey(binding.premises.pc_id);
  const parsed = CommitGroupSchema.safeParse(group);
  if (!parsed.success || parsed.data.writes.length !== 1)
    return refuse("a P5 original publication is exactly one write");
  const g = parsed.data;
  const key = g.writes[0]!.key;
  if (key === scopeKey) return judgeScope(g, state, binding, input);
  if (key === representationKey) return judgeRepresentation(g, state, history, binding, input);
  return refuse("the group writes no protected slot", { key });
}

// The ONE installation of the ONE real judge (write-once: see `installP5Q13OriginalJudge`). Nothing else installs a judge.
installP5Q13OriginalJudge(judgeP5Q13Publication);
