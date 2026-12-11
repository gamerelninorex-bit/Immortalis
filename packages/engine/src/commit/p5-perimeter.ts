import type { CommitGroup } from "@immortalis/contracts";
import { isP5Q13OriginalPopulationRule } from "../owners/p5-q13-rule.ts";
import { reject, type Rejection } from "../owners/rejection.ts";
import type { AdmissionHistory, CampaignState } from "./campaign-core.ts";

/**
 * P5 Package A — the mandatory campaign-binding perimeter of the original Q13 Population publications.
 *
 * Why it lives in the commit core's own validation, not in the optional admission: the core calls it for a live commit AND for every
 * replayed entry, at the actual prestate, BEFORE the owner registry, the admission and any extension early return, so an absent
 * admission, an extension-wrapped one, a malformed owner or a mixed group cannot step round it. Nothing a group supplies activates it:
 *  - whether a campaign is P5-bound is read from the core's own immutable campaign identity (`state.campaign_id`), never from a group;
 *  - the verifier a bound campaign needs is carried by the trusted composition (a module-private marker), never by a group or a flag.
 *
 * Fail closed, never a generic fallback:
 *  - a P5-BOUND campaign whose admission carries no verifier for THIS campaign refuses every group;
 *  - a group citing the P5 rule outside a bound campaign with its verifier refuses, so the citation can never be borrowed;
 *  - inside a bound campaign the two protected slots are written only by the P5 pair and only by the exact original derivation,
 *    so a foreign rule (CPAA, OPTION_A_V9, anything) on either slot is refused from genesis.
 * Every other group of every other campaign returns null here at once: non-P5 histories and semantics are unchanged.
 */

/** the immutable campaign-identity forms of a P5-bound campaign: the adopted opening, and the disposable testkit fixture */
export const P5_ADOPTED_CAMPAIGN_PREFIX = "p5-opening:";
export const P5_FIXTURE_CAMPAIGN_PREFIX = "fixture:p5-q13:";

export const isP5BoundCampaignId = (campaignId: string): boolean =>
  campaignId.startsWith(P5_ADOPTED_CAMPAIGN_PREFIX) ||
  campaignId.startsWith(P5_FIXTURE_CAMPAIGN_PREFIX);

export type P5PerimeterReason =
  | "P5_CAMPAIGN_VERIFIER_MISSING"
  | "P5_RULE_OUTSIDE_QUALIFYING_CAMPAIGN"
  | "P5_RULE_OUTSIDE_PROTECTED_SLOTS"
  | "P5_PROTECTED_SLOT_FOREIGN_WRITE"
  | "P5_ORIGINAL_DERIVATION_REFUSED";

/** What a bound campaign's composition supplies: its identity, the two protected slots and the judge of an exact original publication. */
export interface P5Q13Verifier {
  readonly campaign_id: string;
  readonly scope_key: string;
  readonly representation_key: string;
  /** pure: judges a group that cites the P5 rule and writes a protected slot, at the exact prestate it is given */
  readonly judge: (
    group: CommitGroup,
    state: CampaignState,
    history: AdmissionHistory | undefined,
  ) => Rejection | null;
}

const marker = Symbol("P5 Q13 original-population verifier");

/** TRUSTED COMPOSITION ONLY (never exported from the package): attaches the verifier to an admission, non-enumerably and frozen. */
export function withP5Q13Verifier<T extends object>(admission: T, verifier: P5Q13Verifier): T {
  Object.defineProperty(admission, marker, {
    value: Object.freeze({ ...verifier }),
    enumerable: false,
    writable: false,
    configurable: false,
  });
  return admission;
}

export function p5Q13VerifierOf(admission: unknown): P5Q13Verifier | undefined {
  if (typeof admission !== "object" || admission === null) return undefined;
  return (admission as { readonly [marker]?: P5Q13Verifier })[marker];
}

/** carries the verifier of `from` (if any) onto a wrapper built from it, so an admission wrapper can neither drop nor invent one */
export function carryP5Q13Verifier<T extends object>(from: unknown, to: T): T {
  const verifier = p5Q13VerifierOf(from);
  return verifier === undefined ? to : withP5Q13Verifier(to, verifier);
}

const refuse = (reason: P5PerimeterReason, message: string, key?: string): Rejection =>
  reject("KEY_NOT_ADMITTED", message, { reason, ...(key !== undefined ? { key } : {}) });

/**
 * The perimeter. Pure: a function of (group, prestate, the admission's verifier, the core's addressed history, taken only when a P5 group needs it). The same function
 * judges a live commit and each replayed entry.
 */
export function p5PerimeterViolation(
  group: CommitGroup,
  state: CampaignState,
  admission: unknown,
  history: () => AdmissionHistory | undefined,
): Rejection | null {
  const cites = isP5Q13OriginalPopulationRule(group.rule);
  const bound = isP5BoundCampaignId(state.campaign_id);
  if (!bound && !cites) return null;
  const verifier = p5Q13VerifierOf(admission);
  const qualified = bound && verifier !== undefined && verifier.campaign_id === state.campaign_id;
  if (bound && !qualified)
    return refuse(
      "P5_CAMPAIGN_VERIFIER_MISSING",
      "a P5-bound campaign is judged only under its own original-policy verifier: none is present, so nothing is admitted and nothing falls back to a generic policy",
    );
  if (!qualified)
    return refuse(
      "P5_RULE_OUTSIDE_QUALIFYING_CAMPAIGN",
      "the P5 original Population source rule is cited outside a qualifying P5-bound campaign",
    );
  const slots = new Set([verifier.scope_key, verifier.representation_key]);
  const touched = group.writes.find((w) => slots.has(w.key));
  if (touched === undefined)
    return cites
      ? refuse(
          "P5_RULE_OUTSIDE_PROTECTED_SLOTS",
          "the P5 original Population source rule governs only the two protected slots",
        )
      : null;
  if (!cites)
    return refuse(
      "P5_PROTECTED_SLOT_FOREIGN_WRITE",
      "a protected P5 Population slot is written only by its original producer under the P5 source rule: no other rule, producer or alternative source",
      touched.key,
    );
  return verifier.judge(group, state, history());
}
