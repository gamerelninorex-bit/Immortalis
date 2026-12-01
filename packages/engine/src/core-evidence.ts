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
 * Trust. A view is an opaque, frozen, process-local object. The commit core is its only minter (see `CampaignCore.recoveryEvidence`); the closure it registers reads the core's own
 * private state, so a caller can neither supply nor assert any of the evidence, and a plain object, a copy or a proxy of a view is not one (it is not in the registry). A view is
 * bound to the cut at which it was minted: after the core adopts another entry it is STALE and gives nothing. It is read-only: it exposes lookups and the carried fence, and no
 * writer, owner power, terminal, persisted field or public gameplay API. Nothing here is persisted.
 *
 * Only a core that was seeded from genesis, or from verified checkpoint history, and has carried its fence forward by adopting groups has ordered interval evidence. A core built
 * over a detached non-genesis state (no history) only DERIVED its fence from facts: that fence carries no interval proof and the view says DETACHED.
 */
declare const viewBrand: unique symbol;
export interface CoreRecoveryEvidence {
  readonly [viewBrand]: true;
}

export type CoreEvidenceFailure =
  /** not a view minted by a commit core */
  | "FOREIGN"
  /** the core has adopted another entry since the view was minted */
  | "STALE"
  /** the core's fence was derived from facts alone: no ordered interval proof */
  | "DETACHED";

/** The evidence of one core at one cut. Every member reads the SAME core. */
export interface CoreRecoveryEvidenceSource<Fence = unknown> {
  readonly state: CampaignState;
  /** the fence the core itself carried (never a fact-derived fallback) */
  readonly fence: Fence;
  /** the core's record of the groups its owner rules ran on; `has` is addressed */
  ruleCheckedGroupIds(): ReadonlySet<string>;
  /** the exact group committed under `intentId`, an exact-key lookup */
  committedGroup(intentId: string): CommitGroup | null;
  lookupReceipt(intentId: string): CommitReceipt | null;
}

export type CoreEvidenceOpening<Fence = unknown> =
  | { readonly ok: true; readonly source: CoreRecoveryEvidenceSource<Fence> }
  | { readonly ok: false; readonly failure: CoreEvidenceFailure };

const views = new WeakMap<object, () => CoreEvidenceOpening>();

/** ONLY the commit core calls this (guarded by tests/security): it registers the closure that opens a view over that core's private cut. */
export function mintCoreRecoveryEvidence<Fence>(
  open: () => CoreEvidenceOpening<Fence>,
): CoreRecoveryEvidence {
  const view = Object.freeze(Object.create(null)) as CoreRecoveryEvidence;
  views.set(view, open as () => CoreEvidenceOpening);
  return view;
}

/** Opens a view: refuses anything that is not a view of a commit core, a stale view, and a view of a core that carried no interval proof. */
export function openCoreRecoveryEvidence<Fence = unknown>(
  view: unknown,
): CoreEvidenceOpening<Fence> {
  const open = typeof view === "object" && view !== null ? views.get(view as object) : undefined;
  return open ? (open() as CoreEvidenceOpening<Fence>) : { ok: false, failure: "FOREIGN" };
}
