import type {
  BuildInfo,
  CommitGroup,
  CommitReceipt,
  Failure,
  OwnerFact,
  Result,
  SpecIdentity,
} from "@immortalis/contracts";
import type { CampaignState, CommitErrorCode } from "../commit/campaign-core.ts";
import type { CoreFreshIntervalEvidence, CoreRecoveryEvidence } from "../core-evidence.ts";

/**
 * IM-17 — provider-neutral persistence contract for one open campaign.
 *
 * `provider_acceptance: "NONE"` is a literal type on purpose: no implementation of this interface
 * available at this horizon may claim provider, restart/failover/PITR/backup/archive-restore
 * acceptance (IA-07, CAL-09 remain BLOCKED/UNRUN). Local success is not provider acceptance.
 */
export interface StoreDescriptor {
  readonly kind: string;
  readonly production: false;
  readonly provider_acceptance: "NONE";
}

export interface CampaignHead {
  readonly campaign_id: string;
  readonly revision: number;
  readonly state_sha256: string;
  readonly journal_entries: number;
  readonly journal_head_sha256: string;
  /** spec line the campaign was created under (immutable provenance) */
  readonly spec_identity: SpecIdentity;
  /** spec line in force at the most recent save (provenance; never gates loading) */
  readonly last_saved_spec_identity: SpecIdentity;
  readonly created_with: BuildInfo;
  readonly last_saved_with: BuildInfo;
}

/** Failure classes a commit can return besides domain rejections (kept distinct: Charter principle 20). */
export type StoreCommitErrorCode =
  CommitErrorCode | "UNKNOWN_OUTCOME" | "STORE_POISONED" | "STORE_CLOSED";

export interface CommitOutcome {
  readonly receipt: CommitReceipt;
  /** true when the same identity + same intent had already committed; nothing changed */
  readonly replayed: boolean;
}

export interface CampaignStore {
  readonly descriptor: StoreDescriptor;
  head(): CampaignHead;
  getFact(key: string): OwnerFact | undefined;
  /** All committed facts sorted by key. Full listing is an exceptional/diagnostic path (CAL-06). */
  listFacts(): readonly OwnerFact[];
  /**
   * Validates and atomically publishes one group. Domain rejections are returned. If the durable
   * outcome is not known the result is `UNKNOWN_OUTCOME`: do not retry blindly — reopen and call
   * `lookupReceipt(intent_id)` (RC-16: reconcile by identity before retry).
   */
  commit(group: unknown): Promise<Result<CommitOutcome, StoreCommitErrorCode>>;
  lookupReceipt(intentId: string): CommitReceipt | null;
  /**
   * IM-12 cold-history lookup: the exact group that committed under `intentId`, as recorded in the
   * hash-chained journal, or null. Read-only evidence; it is the same record the receipt attests.
   */
  committedGroup(intentId: string): CommitGroup | null;
  /**
   * The exact group committed under `groupId` (the same hash-chained record, by its group identity), or null. Read-only
   * evidence for historical-source proofs (F-027-CJA1): an exact-key lookup, never a scan. OPTIONAL so that a store without
   * it fails every dependent historical proof CLOSED rather than being assumed truthful.
   */
  committedGroupById?(groupId: string): CommitGroup | null;
  /**
   * The ids of the groups with demonstrable owner-rule evidence: live admission, historical replay, or a verified
   * checkpoint anchored under the same historical verification policy. OPTIONAL: a store without it proves nothing, so an R1-bearing history fails CLOSED.
   */
  ruleCheckedGroupIds?(): ReadonlySet<string>;
  /**
   * ACT-1B / CIVIC-1A P0: whether this store's OWN admission enrols exactly this signed civic source receipt for this campaign. A read-only yes/no that exposes no
   * view, signer or receipt and writes nothing. OPTIONAL: a store without it proves nothing, so the civic conductor fails CLOSED.
   */
  civicSourceEnrolled?(envelope: unknown): boolean;
  /**
   * The store's current canonical state object, READ-ONLY. OPTIONAL: it lets a derived, memoized pure function of committed
   * state (the GIP owner head) be shared between admission and an owner operation instead of being recomputed by a full
   * listing. It exposes nothing `getFact`/`listFacts` do not already expose, and a store without it is simply read by listing.
   */
  canonicalState?(): CampaignState;
  /**
   * WAIT-4B.2b: an opaque, read-only, process-local view of this store's own commit core at its current cut, the only accepted source for the IF-6b recovery frontier. OPTIONAL:
   * a store without it gives the frontier nothing. It exposes no writer and is minted only by the core (see core-evidence.ts).
   */
  recoveryEvidence?(): CoreRecoveryEvidence;
  /**
   * WAIT-4B.2d: the separate, isolated, read-only FRESH-INTERVAL view of this store's own core (a wait wholly begun after an ordinarily verified, inactive checkpoint seed). OPTIONAL and a
   * CANDIDATE mechanism only: no runtime consumer or invoker uses it, the public recovery view is unchanged, and a store without it gives the proof nothing.
   */
  freshIntervalEvidence?(): CoreFreshIntervalEvidence;
  /** Releases the campaign. Committed state is already durable; close never "saves". */
  close(): Promise<void>;
}

export type StoreFailure = Failure<string>;
