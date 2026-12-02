import type { CommitGroup, CommitReceipt } from "@immortalis/contracts";
import type { CampaignState } from "./commit/campaign-core.ts";

/**
 * WAIT-4B.2b (#128) — the same-core, same-cut evidence of ONE commit core, for the read-only IF-6b recovery frontier (R-8.2).
 *
 * The recovery frontier reads four things that must all belong to one core at one cut: the committed state, the common W2 fence the core CARRIED (with the ordered stage
 * records it accumulated since the OPEN), the core's record of the groups its owner rules ran on, and the core's hash-chained journal evidence. Handed as independent callbacks
 * they could be mixed (a state copied from one place, journal results from another, a fence derived from facts that merely looks carried), and "no credit found" would then read as
 * "no credit exists". A view is the only accepted source instead.
 *
 * Trust. This module has NO runtime export: it is types only, so there is nothing here to mint, register or open a view with. A view is an instance of a class that lives inside
 * the commit core's own module (commit/campaign-core.ts) and is not exported: its constructor refuses unless the core is in the middle of issuing one, its only member is a
 * `#private` field, and the reader (a module-private binding, not a property of any class) recognises a view by that field's brand (`#open in value`), so a copy, a spread, an object inheriting a view, a proxy of one or a structured clone is
 * not a view, and no exported function accepts a caller's closure. The issuing method takes no argument: the state, the carried fence, the rule-checked record and the journal lookups
 * a view reads are the core's own private fields and methods, with no caller-supplied guard, set or callback. A view is bound to the cut at which it was issued: after the core adopts
 * another entry it is STALE and gives nothing. It is read-only and exposes no writer, owner power, terminal, persisted field or public gameplay API. Nothing here is persisted.
 *
 * Only a core seeded at GENESIS (revision 0, no facts, no checkpoint history) can carry ordered interval evidence, because only then is every fence record the core holds one it
 * accumulated by adopting groups itself. A core seeded from any other state, or from caller-supplied checkpoint history that the core cannot authenticate, only DERIVED its fence
 * from facts: that fence carries no interval proof, never gains one by later adoption, and the view says DETACHED.
 */
declare const viewBrand: unique symbol;
export interface CoreRecoveryEvidence {
  readonly [viewBrand]: true;
}

/**
 * WAIT-4B.2d (#128): the SEPARATE, isolated view of a core seeded from an ordinarily verified, inactive checkpoint, for a wait wholly begun AFTER that seed (`CampaignCore.freshIntervalEvidence`).
 * A different brand from `CoreRecoveryEvidence` on purpose: neither view is accepted where the other is expected, so this candidate mechanism can never be read by the public recovery
 * frontier, which keeps refusing every seeded core as DETACHED. Same-core, same-cut and read-only like its sibling; nothing here is persisted or writable.
 */
declare const freshViewBrand: unique symbol;
export interface CoreFreshIntervalEvidence {
  readonly [freshViewBrand]: true;
}

export type CoreEvidenceFailure =
  /** not a view issued by a commit core */
  | "FOREIGN"
  /** the core has adopted another entry since the view was minted */
  | "STALE"
  /** the core was not seeded at genesis: its fence was derived from facts or unauthenticated history, no ordered interval proof */
  | "DETACHED";

/** The evidence of one core at one cut. Every member reads the SAME core. */
export interface CoreRecoveryEvidenceSource<Fence = unknown> {
  readonly state: CampaignState;
  /** the fence the core itself carried (never a fact-derived fallback) */
  readonly fence: Fence;
  /** the core's record of the groups its owner rules ran on, as a read-only ADDRESSED membership test (no enumeration, no size) */
  ruleCheckedGroupIds(): Pick<ReadonlySet<string>, "has">;
  /** the exact group committed under `intentId`, an exact-key lookup */
  committedGroup(intentId: string): CommitGroup | null;
  lookupReceipt(intentId: string): CommitReceipt | null;
  /**
   * WAIT-4B.2d. OPTIONAL. Whether the canonical GROUP id of a stage is already held, under an intent other than `intentId`, by the evidence's authoritative history (an exact-key
   * addressed lookup in the group namespace). The intent lookups alone leave the group namespace unread: a stage whose intent is absent but whose group id is already held is a
   * conflicting identity, not "no credit". A source that defines it is asked before an uncredited stage is read as absent; a failed lookup throws. The PUBLIC recovery source does not
   * define it, so its semantics are exactly as accepted in #168.
   */
  groupHeldUnderOtherIntent?(groupId: string, intentId: string): boolean;
}

export type CoreEvidenceOpening<Fence = unknown> =
  | { readonly ok: true; readonly source: CoreRecoveryEvidenceSource<Fence> }
  | { readonly ok: false; readonly failure: CoreEvidenceFailure };
