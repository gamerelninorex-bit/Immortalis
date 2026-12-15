import { civicGroupViolation, civicSourceEnrolled } from "../initial-setup/civic-source.ts";
import { relayGroupViolation } from "../initial-setup/relay-receipt.ts";
import { isAct1A1AdmissionSpecLock } from "../pc-collection/rules.ts";
import {
  CANON_WRITE_AUTHORITY,
  CommitGroupSchema,
  REFEREE_OP_PC_COLLECTION_EXECUTION,
  fail,
  ok,
  reservedGipWorkshopPickupReleaseKey,
  reservedPopulationWorkshopPickupOccupancyKey,
  reservedWorldWorkshopPickupPossessionKey,
  type CommitGroup,
  type CommitReceipt,
  type Failure,
  type JournalEntry,
  type OwnerFact,
  type Result,
  type StateFile,
} from "@immortalis/contracts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import {
  advanceGmWaitFence,
  deriveGmWaitFence,
  gmWaitFenceViolation,
  registerGmWaitFence,
  type GmWaitFence,
} from "../gm-wait-custody.ts";
import {
  consumeObservationWitness,
  type ObservationWitness,
} from "../pc-collection/observation-publication.ts";
import { IncrementalStateDigest } from "./state-digest.ts";
import { p5PerimeterViolation } from "./p5-perimeter.ts";
import type {
  CoreEvidenceOpening,
  CoreFreshIntervalEvidence,
  CoreRecoveryEvidence,
} from "../core-evidence.ts";
import { readVerifiedCheckpointSeed, type VerifiedCheckpointSeed } from "./verified-seed.ts";
import {
  HEALTH_GUARD_HELD,
  bindHealthProjection,
  emptyHealthProjection,
  foldHealthGuard,
  healthCommitHeld,
  healthSeedDigest,
  isReservedHealthWrite,
  type HealthGuardEvidence,
  type HealthProjection,
} from "../temporal/health-guard.ts";

/**
 * Pure, storage-free commit logic (IM-11 subset). Nothing here touches a filesystem, clock or RNG,
 * so identical inputs always produce identical state, receipts and hashes.
 *
 * Owners are NOT hard-coded: the set of lawful owner/facet pairs is supplied by the caller as an
 * OwnerRegistry (IM-03 will populate it slice by slice). An empty registry makes every write fail
 * closed rather than falling back to a generic owner (IA-02, IA-03).
 */
export type OwnerRegistry = ReadonlyMap<string, ReadonlySet<string>>;

/** An exact journal address proved against the current incremental cut. */
export interface AddressedCommit {
  readonly group: CommitGroup;
  readonly receipt: CommitReceipt;
}

export interface AcceptedPrefix {
  readonly campaignId: string;
  readonly revision: number;
  readonly headSha256: string;
}

export interface AcceptedView {
  readonly previous: AcceptedPrefix;
  readonly accepted: AcceptedPrefix;
  readonly policy: HistoricalPolicyView;
  readonly prestate: CampaignState;
  readonly group: CommitGroup;
  readonly receipt: CommitReceipt;
  /** Addressed evidence at the validated prestate, including every version-checked read and dependency. */
  priorGroup(id: string): AddressedCommit | undefined;
}

interface HistoricalPolicyView {
  readonly historyVerificationId?: string;
  readonly historyCatalogueSha256?: string;
}

interface InitialView {
  readonly prefix: AcceptedPrefix;
  readonly policy: HistoricalPolicyView;
  readonly verifiedCheckpoint: boolean;
  readonly checkpointVerifierId: string | null;
  readonly lastAccepted?: AddressedCommit;
  readonly lookup: (groupId: string) => AddressedCommit | undefined;
}

/** Addressed evidence for one serialized admission. Only this module can construct it. */
class AdmissionHistory {
  readonly #fact: (state: CampaignState, key: string) => number | undefined;
  readonly #group: (state: CampaignState, id: string) => AddressedCommit | undefined;

  constructor(
    fact: (state: CampaignState, key: string) => number | undefined,
    group: (state: CampaignState, id: string) => AddressedCommit | undefined,
  ) {
    this.#fact = fact;
    this.#group = group;
  }

  static factRevision(
    history: AdmissionHistory | undefined,
    state: CampaignState,
    key: string,
  ): number | undefined {
    return history && typeof history === "object" && #fact in history
      ? history.#fact(state, key)
      : undefined;
  }

  static group(
    history: AdmissionHistory | undefined,
    state: CampaignState,
    id: string,
  ): AddressedCommit | undefined {
    return history && typeof history === "object" && #group in history
      ? history.#group(state, id)
      : undefined;
  }
}
export type { AdmissionHistory };
export const admissionFactRevision = AdmissionHistory.factRevision;
export const admissionCommittedGroup = AdmissionHistory.group;

/**
 * IM-03 owner-resolution hook consulted by IM-11 before a group can commit. It receives the parsed
 * group and the current state and returns the first rejection, or null. It must be pure. Like the
 * registry it belongs to the running build, not to history, so replay does not consult it.
 *
 * Without an admission, only owner/facet registration is checked (the Campaign Continuity Foundation
 * behavior). With one, the build can also bind key spaces, typed values and cross-owner
 * prerequisites to the owner that the governing source assigns (IA-03).
 */
export interface WriteAdmission extends HistoricalPolicyView {
  /** Internal transient-view lifecycle, never a group field or persisted authority. */
  initializeView?(state: CampaignState, checked: (id: string) => boolean, view?: InitialView): void;
  committedView?(
    before: CampaignState,
    after: CampaignState,
    group: CommitGroup,
    view?: AcceptedView,
  ): void;
  /** Optional qualified evidence at a checked transition; canonical G composes no producer. */
  healthGuardEvidence?(view: AcceptedView): HealthGuardEvidence | undefined;
  /** Stable identity of the historical verifier. Absent => checkpoint history cannot be trusted. */
  readonly historyVerificationId?: string;
  /**
   * OPTIONAL. The identity checkpoint reuse is keyed on, when it must differ from `historyVerificationId`. The latter is the identity RECORDED in history
   * (markers and owner facts carry it, and the W2 fence compares markers with it), so it can never move without rewriting recorded bytes. A
   * historical verifier that changes while the recorded identity does not (the workshop original-policy resolver) declares its version here, so a
   * checkpoint earned by the earlier verifier is not trusted and the first open replays strictly. Absent, checkpoint reuse uses `historyVerificationId`.
   */
  readonly checkpointVerifierId?: string;
  check(
    group: CommitGroup,
    state: CampaignState,
    history?: AdmissionHistory,
  ): Failure<CommitErrorCode> | null;
  /**
   * OPTIONAL pure historical verification (R1 Stage-One v1.1). Replay runs it on each journal group against the ACTUAL
   * incremental pre-state, so a rule that depends on a fact that later advanced (the Temporal state, for one) is judged against
   * what was committed at that revision, not against the final snapshot. It is deliberately narrow: it returns null at once for
   * a group that writes no fact of a kind that needs it, so legacy journals replay exactly as before; it never re-runs the
   * whole of today's write admission over history. A `check` that applies the same rule keeps admission and replay one rule.
   */
  verifyHistorical?(
    group: CommitGroup,
    state: CampaignState,
    history?: AdmissionHistory,
    receipt?: CommitReceipt,
  ): Failure<CommitErrorCode> | null;
  /**
   * OPTIONAL. The identity-bearing view the common W2 fence consults for a REPLAYED group. A build whose historical policy is selected
   * per recorded lineage (the workshop original-policy generations) answers with the lineage's own view, so the fence that the core
   * itself runs before every owner rule judges a recorded stage under the policy it was written under. Absent, the fence consults the
   * admission itself, exactly as before. A live commit never asks: it is judged under the admission's own (current) identity.
   */
  historicalFenceAdmission?(group: CommitGroup, state: CampaignState): HistoricalPolicyView;
}

export const CommitErrorCodes = [
  "SCHEMA_INVALID",
  "CAMPAIGN_MISMATCH",
  "AUTHORITY_DENIED",
  "OWNER_NOT_REGISTERED",
  "WRITE_OWNER_MISMATCH",
  "DUPLICATE_KEY_IN_GROUP",
  "FACT_OWNER_CONFLICT",
  "VERSION_CONFLICT",
  "STALE_READ",
  "MISSING_DEPENDENCY",
  "INTENT_CONFLICT",
  "GROUP_ID_CONFLICT",
  /** the key is outside the key space of the group's owner/facet (or of every registered owner) */
  "KEY_NOT_ADMITTED",
  /** the value violates the owner/facet's typed contract, or disagrees with its own key identity */
  "VALUE_INVALID",
  /** a required foreign fact is not committed: a dependent write may not precede or create it */
  "PREREQUISITE_MISSING",
  /** a reference does not match the referenced fact, or the group does not pin it (reads/depends_on) */
  "REFERENCE_INVALID",
  /** overwriting sealed canon needs an owner-defined amendment mechanism that is not implemented */
  "AMENDMENT_NOT_SUPPORTED",
  /** RC-06: a claim the conserved quantity does not support receives no credit; nothing is recorded */
  "CLAIM_INCOMPATIBLE",
] as const;
export type CommitErrorCode = (typeof CommitErrorCodes)[number];

/** Invariants asserted by every successful commit (RC-07 "invariant results"). */
const INVARIANTS = [
  "authority-present",
  "owner-registered",
  "owner-exclusive",
  "unique-keys-in-group",
  "expected-versions-current",
  "reads-current",
  "dependencies-committed",
] as const;

export interface CampaignState {
  readonly campaign_id: string;
  readonly revision: number;
  readonly facts: ReadonlyMap<string, OwnerFact>;
}

export const emptyState = (campaignId: string): CampaignState => ({
  campaign_id: campaignId,
  revision: 0,
  facts: new Map(),
});

export function stateToFile(state: CampaignState): StateFile {
  const facts = [...state.facts.values()].sort((a, b) =>
    a.key < b.key ? -1 : a.key > b.key ? 1 : 0,
  );
  return { campaign_id: state.campaign_id, revision: state.revision, facts };
}

export function stateFromFile(file: StateFile): Result<CampaignState, "SCHEMA_INVALID"> {
  const facts = new Map<string, OwnerFact>();
  for (const fact of file.facts) {
    if (facts.has(fact.key))
      return fail("SCHEMA_INVALID", `duplicate fact key "${fact.key}" in state`);
    facts.set(fact.key, fact);
  }
  return ok({ campaign_id: file.campaign_id, revision: file.revision, facts });
}

/** The canonical full-state digest, computed from scratch: the SHA-256 of `canonicalJson(stateToFile(state))`. */
const referenceStateSha256 = (state: CampaignState): string => sha256Canonical(stateToFile(state));

/**
 * H-07 S3. Normally `stateSha256` IS `referenceStateSha256`. For the one synchronous instant in which a strict replay step is
 * re-deriving a receipt (see `CampaignCore.replay`), it is answered by that step's incremental evaluator instead, which hashes
 * the very same bytes. The hook is set and cleared inside `replay` around `#compute`, answers one call, and is cleared on
 * every exit (including a throw), so `#compute`, every live commit and every other caller are exactly as before.
 */
let replayStepDigest: ((state: CampaignState) => string) | null = null;
export const stateSha256 = (state: CampaignState): string =>
  replayStepDigest === null ? referenceStateSha256(state) : replayStepDigest(state);
export const groupSha256 = (group: CommitGroup): string => sha256Canonical(group);

export function entryHash(entry: Omit<JournalEntry, "entry_sha256">): string {
  return sha256Canonical({
    revision: entry.revision,
    prev_sha256: entry.prev_sha256,
    group: entry.group,
    receipt: entry.receipt,
  });
}

interface LedgerRecord {
  readonly group_id: string;
  readonly group_sha256: string;
  readonly revision: number;
  readonly receipt: CommitReceipt;
  /** the committed group itself: IM-12 cold-history lookup (evidence, never a second source of truth) */
  readonly group: CommitGroup;
}

/** What a successful `prepare` produced. `replayed` means nothing changes and no entry is written. */
export type Prepared =
  | { readonly kind: "replay"; readonly receipt: CommitReceipt }
  | {
      readonly kind: "apply";
      readonly nextState: CampaignState;
      readonly entry: JournalEntry;
      readonly healthProjection: HealthProjection | null;
    };

export interface CoreParams {
  /** Verified checkpoint evidence, lazily addressed; never a second state owner. */
  readonly history?: {
    byIntent(id: string): { group: CommitGroup; receipt: CommitReceipt } | null;
    byGroup(id: string): { group: CommitGroup; receipt: CommitReceipt } | null;
    ruleChecked(id: string): boolean;
    checkedIds(): Iterable<string>;
  };
  /**
   * WAIT-4B.2d: provenance issued ONLY by the verified checkpoint loader (commit/verified-seed.ts, not exported from the package). Absent or not genuine, the core is exactly what it was:
   * `history` alone never qualifies anything. It is checked by identity against this core's own state, history, admission, head and campaign (see `#freshSeed`).
   */
  readonly verifiedSeed?: VerifiedCheckpointSeed;
  readonly campaignId: string;
  /** sha256 of the spec-lock in force for new commits (IA-01); recorded in each new receipt. */
  readonly specLockSha256: string;
  readonly owners: OwnerRegistry;
  /** optional IM-03 admission (key spaces, typed values, prerequisites); see WriteAdmission */
  readonly admission?: WriteAdmission;
  readonly state: CampaignState;
  /** chain head: genesis hash when the journal is empty */
  readonly headSha256: string;
}

/**
 * WAIT-4B.2b: the only issuer of a recovery-evidence view. NOT exported: nothing outside this module can construct one, and the constructor refuses unless a core is issuing it right
 * now (so `new (Object.getPrototypeOf(view).constructor)(...)` throws too). The one member is a `#private` closure over the issuing core's own fields, and the reader (a module-private
 * binding, not a property of the class) recognises a view by that brand, which a copy, a spread, an inheriting object, a proxy or a structured clone does not have.
 */
let issuingRecoveryEvidence = false;
/** The branded reader. A module-private binding assigned once by the class's static initialiser: there is no property of the class (or of a view) to replace, so reaching the class through a view's constructor offers no reader to substitute. */
let readEvidenceView: (view: unknown) => CoreEvidenceOpening<GmWaitFence>;
class CoreEvidenceView {
  readonly #open: () => CoreEvidenceOpening<GmWaitFence>;
  constructor(open: () => CoreEvidenceOpening<GmWaitFence>) {
    if (!issuingRecoveryEvidence)
      throw new Error("a recovery evidence view can be issued only by the commit core");
    this.#open = open;
    Object.freeze(this);
  }
  static {
    readEvidenceView = (view) =>
      typeof view === "object" && view !== null && #open in view
        ? view.#open()
        : { ok: false, failure: "FOREIGN" };
  }
}
/** Opens a view: refuses anything that is not a view issued by a commit core, a stale view, and a view of a core that carried no interval proof. It cannot issue one. */
export const openCoreRecoveryEvidence = (view: unknown): CoreEvidenceOpening<GmWaitFence> =>
  readEvidenceView(view);

/**
 * WAIT-4B.2d: the issuer of the FRESH-INTERVAL view. Same construction discipline as `CoreEvidenceView` (module-private class, `#private` closure, constructor refuses unless a core is issuing,
 * branded reader that is a module-private binding), but a DIFFERENT brand: `openCoreRecoveryEvidence` refuses it as FOREIGN and `openCoreFreshIntervalEvidence` refuses a public view.
 */
let issuingFreshEvidence = false;
let readFreshView: (view: unknown) => CoreEvidenceOpening<GmWaitFence>;
class CoreFreshEvidenceView {
  readonly #open: () => CoreEvidenceOpening<GmWaitFence>;
  constructor(open: () => CoreEvidenceOpening<GmWaitFence>) {
    if (!issuingFreshEvidence)
      throw new Error("a fresh-interval evidence view can be issued only by the commit core");
    this.#open = open;
    Object.freeze(this);
  }
  static {
    readFreshView = (view) =>
      typeof view === "object" && view !== null && #open in view
        ? view.#open()
        : { ok: false, failure: "FOREIGN" };
  }
}
/** Opens a fresh-interval view: refuses anything that is not one issued by a commit core, a stale one, and a view of a core whose seed was not genuinely verified. It cannot issue one. */
export const openCoreFreshIntervalEvidence = (view: unknown): CoreEvidenceOpening<GmWaitFence> =>
  readFreshView(view);

/** A fresh-interval history lookup failed or contradicted the core's own ledger: nothing may be read from it, least of all as absent credit. */
export class FreshIntervalHistoryError extends Error {}
const guarded = <T>(read: () => T): T => {
  try {
    return read();
  } catch (e) {
    throw e instanceof FreshIntervalHistoryError
      ? e
      : new FreshIntervalHistoryError("the seed's authoritative history could not be read", {
          cause: e,
        });
  }
};

/** Deterministic core: validates a group against current state and computes the next state. */
export class CampaignCore {
  #state: CampaignState;
  #headSha256: string;
  #healthProjection: HealthProjection | null;
  readonly #byIntent = new Map<string, LedgerRecord>();
  readonly #byGroup = new Map<string, string>(); // group_id -> intent_id
  /**
   * The groups whose admission rules demonstrably ran: a live commit that passed `admission.check`, or a replayed
   * entry that `admission.verifyHistorical` judged. Verified checkpoint evidence is addressed through CoreParams.history. It is evidence, not configuration: a group that is not here was adopted
   * without the owner's rule being applied to it.
   */
  readonly #ruleChecked = new Set<string>();
  readonly #params: CoreParams;
  /**
   * H-07 S3: process-local evaluator of the same canonical full-state digest, used only while a strict replay advances this core one
   * committed entry at a time. Derived and ephemeral: dropped when the replay ends (`endReplay`) or a live commit is accepted.
   */
  #replayDigest: IncrementalStateDigest | null = null;
  /**
   * F-014B B2: the common W2 fence, DERIVED from the committed facts of the current state and carried forward by each adopted
   * group. It lives in the core, not in the pluggable admission, so no admission wrapper, extension binding or missing admission can
   * route a group around it. A checkpoint state that already holds an ACTIVE interval carries no ordered interval proof: the view
   * is then HELD (it publishes nothing) until a strict replay from genesis has rebuilt it.
   */
  #fence: GmWaitFence;
  /**
   * WAIT-4B.2b: whether the fence this core carries can have ordered interval evidence. True only for a core seeded at GENESIS (revision 0, no facts) with NO checkpoint history,
   * then advanced by adopting groups: every fence record it holds is one it accumulated itself. A core seeded from any other state, or from checkpoint history (which the core cannot
   * authenticate: a caller may pass any lookups), only DERIVED its fence from facts and never gains the proof, by adoption or otherwise. Fixed at construction; read by
   * `recoveryEvidence` only.
   */
  readonly #intervalProof: boolean;
  /**
   * WAIT-4B.2d: the VERIFIED seed this core was built from, or null. Set only when the brand is genuine (issued by the verified loader), names exactly this core's own state, history, admission, head
   * and campaign by identity, and the seed is inactive (no ACTIVE wait, no custody inconsistency) as this core itself derived it. It never affects `#intervalProof` or `recoveryEvidence`.
   */
  readonly #freshSeed: {
    readonly history: NonNullable<CoreParams["history"]>;
    readonly revision: number;
  } | null;

  constructor(params: CoreParams) {
    this.#params = params;
    this.#state = params.state;
    this.#headSha256 = params.headSha256;
    this.#intervalProof =
      params.history === undefined && params.state.revision === 0 && params.state.facts.size === 0;
    const derived = deriveGmWaitFence(params.state);
    this.#fence =
      params.history !== undefined && derived.active !== null && derived.unknown === null
        ? {
            ...derived,
            unknown:
              "an ACTIVE interval in a checkpoint has no ordered original-interval proof: a strict replay is required before any write",
          }
        : derived;
    registerGmWaitFence(params.state, this.#fence);
    const sealed = readVerifiedCheckpointSeed(params.verifiedSeed);
    const verifierId = params.admission
      ? (params.admission.checkpointVerifierId ?? params.admission.historyVerificationId ?? null)
      : "structural-v1";
    const verifiedCheckpoint =
      sealed !== null &&
      params.history !== undefined &&
      sealed.history === params.history &&
      sealed.admission === params.admission &&
      sealed.state === params.state &&
      sealed.headSha256 === params.headSha256 &&
      sealed.campaignId === params.campaignId &&
      sealed.campaignId === params.state.campaign_id &&
      sealed.revision === params.state.revision &&
      sealed.specLockSha256 === params.specLockSha256 &&
      verifierId !== null &&
      sealed.verifierId === verifierId &&
      derived.active === null &&
      derived.unknown === null;
    this.#freshSeed =
      verifiedCheckpoint && params.admission !== undefined && params.history !== undefined
        ? { history: params.history, revision: sealed.revision }
        : null;
    const guardSeedMatches =
      verifiedCheckpoint &&
      sealed.healthGuardSeed ===
        healthSeedDigest(
          params.campaignId,
          params.state.revision,
          params.headSha256,
          verifierId,
          emptyHealthProjection,
        );
    this.#healthProjection = this.#intervalProof || guardSeedMatches ? emptyHealthProjection : null;
    bindHealthProjection(params.state, this.#healthFenceProjection);
    const lastAccepted = verifiedCheckpoint ? sealed.lastAccepted : undefined;
    const originalPolicy = lastAccepted
      ? this.#fenceAdmission(lastAccepted.group, params.state)
      : params.admission;
    // Only genesis or the existing policy-bound verified checkpoint history can seed a view.
    // A caller's detached non-genesis state is not verified-open evidence.
    if (params.state.revision === 0 || params.history !== undefined)
      params.admission?.initializeView?.(
        params.state,
        (id) => params.history?.ruleChecked(id) ?? false,
        {
          prefix: this.#prefix(params.state, params.headSha256),
          policy: originalPolicy ?? {},
          verifiedCheckpoint,
          checkpointVerifierId: verifiedCheckpoint ? verifierId : null,
          ...(lastAccepted ? { lastAccepted } : {}),
          lookup: (id) => this.#addressedGroup(params.state, id),
        },
      );
  }

  get state(): CampaignState {
    return this.#state;
  }
  get headSha256(): string {
    return this.#headSha256;
  }
  get healthProjection(): HealthProjection | null {
    return this.#healthProjection;
  }
  get #healthFenceProjection(): HealthProjection | null {
    // An inert admission has no positive inputs at any prefix. The checkpoint loader still
    // requires verified seed evidence before warm reuse. An evidence reader needs a known fold.
    return (
      this.#healthProjection ??
      (this.#params.admission?.healthGuardEvidence === undefined ? emptyHealthProjection : null)
    );
  }
  /** The derived W2 custody view of the current state (read-only). */
  get gmWaitFence(): GmWaitFence {
    return this.#fence;
  }

  /**
   * WAIT-4B.2b: a read-only, opaque view of THIS core at its current cut (state, carried fence, rule-checked record and journal evidence), the only accepted source for the IF-6b
   * recovery frontier. It takes NO argument: every member it reads is this core's own, with no caller-supplied set, guard or callback. It is stale once this core adopts another entry,
   * and DETACHED when the core was not seeded at genesis (see `#intervalProof`). A genesis-seeded core has no checkpoint history, so a view reads nothing a cold read could fail on. It
   * exposes no writer and changes nothing.
   */
  recoveryEvidence(): CoreRecoveryEvidence {
    const state = this.#state;
    const head = this.#headSha256;
    const fence = this.#fence;
    const byIntent = this.#byIntent;
    const ruleChecked = this.#ruleChecked;
    issuingRecoveryEvidence = true;
    try {
      return new CoreEvidenceView(() => {
        if (this.#state !== state || this.#headSha256 !== head || this.#fence !== fence)
          return { ok: false, failure: "STALE" };
        if (!this.#intervalProof) return { ok: false, failure: "DETACHED" };
        return {
          ok: true,
          source: {
            state,
            fence,
            // the core's own private ledger and journal map, read directly (a qualified core has no checkpoint history), never through publicly dispatchable methods
            ruleCheckedGroupIds: () => ({ has: (id: string) => ruleChecked.has(id) }),
            committedGroup: (intentId) => byIntent.get(intentId)?.group ?? null,
            lookupReceipt: (intentId) => byIntent.get(intentId)?.receipt ?? null,
          },
        };
      }) as unknown as CoreRecoveryEvidence;
    } finally {
      issuingRecoveryEvidence = false;
    }
  }

  /**
   * WAIT-4B.2d (#128): the isolated, read-only FRESH-INTERVAL view of THIS core at its current cut, for a wait wholly begun AFTER an ordinarily verified, inactive checkpoint seed. It takes NO
   * argument, exposes no writer, and the PUBLIC `recoveryEvidence()` is unchanged (still DETACHED for a seeded core). It is DETACHED unless this core holds a genuine verified seed.
   *
   * Why this is a proof and not a reconstruction. The seed is inactive, so the fence this core carries began EMPTY of any wait; every marker, OPEN, index and stage group of the wait was
   * adopted by this very core after the seed, so each is in the core's own ledger and in its own record of the groups its owner rules ran on. The view therefore reads ONLY that local
   * record: a group the seed already held is not "rule-checked" here, so a wait whose opening predates the seed is UNQUALIFIED. Absence is then established against the seed's own authoritative
   * addressed history index, and fails CLOSED: a group or intent identity the seed's history already holds is a prior identity (not absent credit), and an unreadable index or journal throws
   * `FreshIntervalHistoryError`, never null.
   */
  freshIntervalEvidence(): CoreFreshIntervalEvidence {
    const state = this.#state;
    const head = this.#headSha256;
    const fence = this.#fence;
    const byIntent = this.#byIntent;
    const byGroup = this.#byGroup;
    const ruleChecked = this.#ruleChecked;
    const seed = this.#freshSeed;
    issuingFreshEvidence = true;
    try {
      return new CoreFreshEvidenceView(() => {
        if (this.#state !== state || this.#headSha256 !== head || this.#fence !== fence)
          return { ok: false, failure: "STALE" };
        if (seed === null) return { ok: false, failure: "DETACHED" };
        const history = {
          // every read of the seed's authoritative history is typed: a failure is never an absence
          byIntent: (id: string) => guarded(() => seed.history.byIntent(id)),
          byGroup: (id: string) => guarded(() => seed.history.byGroup(id)),
        };
        const prior = (intentId: string) => {
          const cold = history.byIntent(intentId);
          const local = byIntent.get(intentId);
          // an identity may live in exactly one place: this core's post-seed ledger OR the seed's history, never both
          if (cold && local)
            throw new FreshIntervalHistoryError("identity held on both sides of the seed");
          return { cold, local };
        };
        return {
          ok: true,
          source: {
            state,
            fence,
            ruleCheckedGroupIds: () => ({
              // only a group this core's own admission or strict replay judged after the seed; and not one the seed's history already holds under the same group id
              has: (id: string) => ruleChecked.has(id) && history.byGroup(id) === null,
            }),
            committedGroup: (intentId) => {
              const { cold, local } = prior(intentId);
              return (local?.group ?? cold?.group) || null;
            },
            lookupReceipt: (intentId) => {
              const { cold, local } = prior(intentId);
              return (local?.receipt ?? cold?.receipt) || null;
            },
            // the second canonical namespace: a group id held under ANOTHER intent, in this core's own ledger or in the seed's authoritative history (an exact-key addressed lookup; any
            // answer, even a mismatched one, is a conflict). The core itself refuses such an identity for any group it admits or replays, so locally this is the closed namespace made visible.
            groupHeldUnderOtherIntent: (groupId, intentId) => {
              const local = byGroup.get(groupId);
              if (local !== undefined && local !== intentId) return true;
              return history.byGroup(groupId) !== null;
            },
          },
        };
      }) as unknown as CoreFreshIntervalEvidence;
    } finally {
      issuingFreshEvidence = false;
    }
  }

  lookupReceipt(intentId: string): CommitReceipt | null {
    return (
      this.#byIntent.get(intentId)?.receipt ??
      this.#params.history?.byIntent(intentId)?.receipt ??
      null
    );
  }

  /** The exact group committed under `intentId` (hash-chained journal evidence), or null. */
  lookupGroup(intentId: string): CommitGroup | null {
    return (
      this.#byIntent.get(intentId)?.group ?? this.#params.history?.byIntent(intentId)?.group ?? null
    );
  }

  /** The exact group committed under `group_id` (hash-chained journal evidence), or null. An exact-key lookup, never a scan. */
  lookupGroupById(groupId: string): CommitGroup | null {
    const intent = this.#byGroup.get(groupId);
    return intent === undefined
      ? (this.#params.history?.byGroup(groupId)?.group ?? null)
      : this.lookupGroup(intent);
  }

  /** Re-registers an already-committed entry (used when replaying a journal on load). */
  adopt(entry: JournalEntry, nextState: CampaignState, replaying = false): void {
    const before = this.#state;
    this.#state = nextState;
    this.#headSha256 = entry.entry_sha256;
    this.#register(entry.group, entry.receipt);
    this.#fence = advanceGmWaitFence(
      this.#fence,
      entry.group,
      nextState,
      before,
      replaying ? this.#fenceAdmission(entry.group, before) : this.#params.admission,
      entry.receipt,
    );
    registerGmWaitFence(nextState, this.#fence);
  }

  /**
   * Ends a strict replay: drops the derived per-fact bytes and SHA-256 prefix states the replay kept. Optional (a live commit also
   * drops them) and never observable in any result; it only returns the memory.
   */
  endReplay(): void {
    this.#replayDigest?.release();
    this.#replayDigest = null;
  }

  /** Called by a store after the entry is durable. */
  accept(prepared: Extract<Prepared, { kind: "apply" }>): void {
    this.endReplay();
    this.#acceptViews(prepared, false);
    if (this.#params.admission !== undefined) this.#ruleChecked.add(prepared.entry.group.group_id);
  }

  #prefix(state: CampaignState, headSha256: string): AcceptedPrefix {
    return { campaignId: state.campaign_id, revision: state.revision, headSha256 };
  }

  #acceptedView(entry: JournalEntry, replaying: boolean): AcceptedView {
    const before = this.#state;
    const policy = replaying ? this.#fenceAdmission(entry.group, before) : this.#params.admission;
    return {
      previous: this.#prefix(before, entry.prev_sha256),
      accepted: {
        campaignId: before.campaign_id,
        revision: entry.revision,
        headSha256: entry.entry_sha256,
      },
      policy: {
        ...(policy?.historyVerificationId
          ? { historyVerificationId: policy.historyVerificationId }
          : {}),
        ...(policy?.historyCatalogueSha256
          ? { historyCatalogueSha256: policy.historyCatalogueSha256 }
          : {}),
      },
      prestate: before,
      group: entry.group,
      receipt: entry.receipt,
      priorGroup: (id) => this.#addressedGroup(before, id),
    };
  }

  #projectHealth(entry: JournalEntry, replaying: boolean): HealthProjection | null {
    const pending = this.#healthProjection;
    const read = this.#params.admission?.healthGuardEvidence;
    if (pending === null || read === undefined) return pending;
    const view = this.#acceptedView(entry, replaying);
    return foldHealthGuard(pending, view, read.call(this.#params.admission, view));
  }

  #acceptViews(prepared: Extract<Prepared, { kind: "apply" }>, replaying: boolean): void {
    const { entry, nextState, healthProjection } = prepared;
    const before = this.#state;
    const callback = this.#params.admission?.committedView;
    const view = callback && this.#acceptedView(entry, replaying);
    this.adopt(entry, nextState, replaying);
    this.#healthProjection = healthProjection;
    bindHealthProjection(nextState, this.#healthFenceProjection);
    if (callback && view)
      callback.call(this.#params.admission, before, nextState, entry.group, view);
  }

  /** ACT-1B / CIVIC-1A P0: whether this core's own admission enrols exactly this signed civic source receipt (read-only yes/no). */
  civicSourceEnrolled(envelope: unknown): boolean {
    return civicSourceEnrolled(envelope, this.#state.campaign_id, this.#params.admission);
  }

  /** The ids of groups with live, replayed or verified checkpoint owner-rule evidence (see `#ruleChecked`). */
  ruleCheckedGroupIds(): ReadonlySet<string> {
    const local = this.#ruleChecked;
    const history = this.#params.history;
    if (!history) return local;
    // has() is addressed. Explicit enumeration/size are diagnostic operations and may visit history.
    function* values(): Generator<string, undefined> {
      const seen = new Set<string>();
      for (const id of history!.checkedIds())
        if (!seen.has(id)) {
          seen.add(id);
          yield id;
        }
      for (const id of local)
        if (!seen.has(id)) {
          seen.add(id);
          yield id;
        }
      return undefined;
    }
    const view: ReadonlySet<string> = {
      has: (id) => local.has(id) || history.ruleChecked(id),
      get size() {
        return [...values()].length;
      },
      values,
      keys: values,
      *entries(): Generator<[string, string], undefined> {
        for (const id of values()) yield [id, id] as [string, string];
        return undefined;
      },
      [Symbol.iterator]: values,
      forEach(fn, thisArg) {
        for (const id of values()) fn.call(thisArg, id, id, view);
      },
    };
    return view;
  }

  #register(group: CommitGroup, receipt: CommitReceipt): void {
    this.#byIntent.set(group.intent_id, {
      group_id: group.group_id,
      group_sha256: receipt.group_sha256,
      revision: receipt.revision,
      receipt,
      group,
    });
    this.#byGroup.set(group.group_id, group.intent_id);
  }

  #admissionHistory(state: CampaignState): AdmissionHistory {
    const current = (cut: CampaignState) => cut === state && state === this.#state;
    return new AdmissionHistory(
      (cut, key) => (current(cut) ? this.#factRevision(state, key) : undefined),
      (cut, id) => (current(cut) ? this.#addressedGroup(state, id) : undefined),
    );
  }

  #addressedGroup(state: CampaignState, id: string): AddressedCommit | undefined {
    const group = this.lookupGroupById(id);
    const receipt = group && this.lookupReceipt(group.intent_id);
    if (
      !group ||
      !receipt ||
      group.group_id !== id ||
      receipt.group_id !== id ||
      receipt.intent_id !== group.intent_id ||
      group.campaign_id !== state.campaign_id ||
      receipt.campaign_id !== state.campaign_id ||
      receipt.revision < 1 ||
      receipt.revision > state.revision ||
      !canonicalEqual(receipt.basis.rule, group.rule) ||
      !canonicalEqual(receipt.basis.authority, group.authority) ||
      receipt.group_sha256 !== groupSha256(group)
    )
      return undefined;
    return { group, receipt };
  }

  /** Prove the current fact version against its original hot group or verified cold address. */
  #factRevision(state: CampaignState, key: string): number | undefined {
    const fact = state.facts.get(key);
    if (!fact) return undefined;
    const hot = this.#byIntent.get(fact.provenance.intent_id);
    const record = hot ?? this.#params.history?.byIntent(fact.provenance.intent_id);
    if (!record) return undefined;
    const { group, receipt } = record;
    const revision = hot?.revision ?? receipt.revision;
    const digest = hot?.group_sha256 ?? receipt.group_sha256;
    if (
      receipt.campaign_id !== state.campaign_id ||
      group.campaign_id !== state.campaign_id ||
      receipt.group_id !== group.group_id ||
      receipt.intent_id !== group.intent_id ||
      receipt.revision !== revision ||
      !Number.isSafeInteger(revision) ||
      revision < 1 ||
      revision > state.revision ||
      receipt.group_sha256 !== digest ||
      groupSha256(group) !== digest
    )
      return undefined;
    const write = group.writes.find((w) => w.key === key);
    if (
      !write ||
      !canonicalEqual(fact, {
        key: write.key,
        owner: write.owner,
        facet: write.facet,
        value: write.value,
        unit: write.unit,
        basis: write.basis,
        secrecy: write.secrecy,
        version: write.expected_version + 1,
        provenance: {
          group_id: group.group_id,
          intent_id: group.intent_id,
          cause: group.cause,
          rule: group.rule,
        },
      })
    )
      return undefined;
    return revision;
  }

  prepare(input: unknown, witness?: ObservationWitness): Result<Prepared, CommitErrorCode> {
    const parsed = CommitGroupSchema.safeParse(input);
    if (!parsed.success) {
      return fail("SCHEMA_INVALID", "commit group failed schema validation", {
        issues: parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`),
      });
    }
    const group = parsed.data;
    const state = this.#state;
    const relay = relayGroupViolation(group, state.campaign_id, this.#params.admission);
    if (relay) return { ok: false, error: relay };
    const civic = civicGroupViolation(group, state, this.#params.admission);
    if (civic) return { ok: false, error: civic };
    const digest = groupSha256(group);
    const actsUnderDevelopmentAuthority = group.writes.some(
      (w) =>
        (w.value as { operation?: unknown } | null)?.operation ===
          REFEREE_OP_PC_COLLECTION_EXECUTION || /^pc\/[^/]+\/capability-amendment\//.test(w.key),
    );
    if (actsUnderDevelopmentAuthority) {
      if (!consumeObservationWitness(witness, group, state))
        return fail(
          "AUTHORITY_DENIED",
          "an ACT-1A.1 publication requires its authenticated witness",
        );
      if (!isAct1A1AdmissionSpecLock(this.#params.specLockSha256))
        return fail("AUTHORITY_DENIED", "an ACT-1A.1 publication requires its adopted source lock");
    }

    // Idempotence / identity (RC-16, CAL-07): same identity + same intent replays; anything else is rejected.
    const cold = this.#params.history?.byIntent(group.intent_id);
    const prior =
      this.#byIntent.get(group.intent_id) ??
      (cold ? { ...cold, group_sha256: cold.receipt.group_sha256 } : undefined);
    if (prior) {
      if (prior.group_sha256 === digest) return ok({ kind: "replay", receipt: prior.receipt });
      return fail("INTENT_CONFLICT", "intent_id was already committed with different content", {
        intent_id: group.intent_id,
      });
    }
    const priorIntent = this.#byGroup.get(group.group_id);
    if (priorIntent !== undefined || this.#params.history?.byGroup(group.group_id)) {
      return fail("GROUP_ID_CONFLICT", "group_id already belongs to a different intent", {
        group_id: group.group_id,
      });
    }

    const rejection = this.#validate(state, group, true);
    if (rejection) return { ok: false, error: rejection };
    const computed = this.#compute(group, digest, this.#params.specLockSha256);
    return ok({
      kind: "apply",
      ...computed,
      healthProjection: this.#projectHealth(computed.entry, false),
    });
  }

  /**
   * Verifies one journal entry against current state and adopts it (used when loading). Owner
   * registration is NOT re-checked: the registry belongs to the running build, not to history.
   * Everything structural (chain, hashes, versions, reads, dependencies, receipt) is re-derived.
   */
  replay(entry: JournalEntry): Result<void, "REPLAY_MISMATCH"> {
    const mismatch = (message: string) =>
      fail("REPLAY_MISMATCH", message, { revision: entry.revision });
    if (entry.revision !== this.#state.revision + 1) return mismatch("non-consecutive revision");
    if (entry.prev_sha256 !== this.#headSha256) return mismatch("broken hash chain");
    const { entry_sha256: recorded, ...rest } = entry;
    if (entryHash(rest) !== recorded) return mismatch("entry hash does not match content");
    const digest = groupSha256(entry.group);
    if (this.lookupReceipt(entry.group.intent_id) || this.lookupGroupById(entry.group.group_id)) {
      return mismatch("duplicate intent or group identity");
    }
    const relay = relayGroupViolation(entry.group, this.#state.campaign_id, this.#params.admission);
    if (relay) return mismatch(`entry is not a valid transition: ${relay.code}`);
    const civic = civicGroupViolation(entry.group, this.#state, this.#params.admission);
    if (civic) return mismatch(`entry is not a valid transition: ${civic.code}`);
    const rejection = this.#validate(this.#state, entry.group, false);
    if (rejection) return mismatch(`entry is not a valid transition: ${rejection.code}`);
    const historical = this.#params.admission?.verifyHistorical;
    if (historical !== undefined) {
      const failed = historical.call(
        this.#params.admission,
        entry.group,
        this.#state,
        this.#admissionHistory(this.#state),
        entry.receipt,
      );
      if (failed) return mismatch(`entry fails historical verification: ${failed.code}`);
    }
    // The lock hash in force at commit time is recorded (and hash-chained) in the receipt; replay
    // takes it from there so a later evidence-only lock change cannot alter history.
    // The receipt's full-state SHA-256 is re-derived over the exact same canonical bytes as at commit time. Only the cost of
    // re-producing those bytes while a strict replay advances one entry at a time differs (see IncrementalStateDigest): `#compute`
    // below is the unchanged receipt construction and asks `stateSha256` for the digest as it always does.
    const evaluator = (this.#replayDigest ??= new IncrementalStateDigest());
    const pre = this.#state;
    replayStepDigest = (next) => {
      replayStepDigest = null; // answers this one call; any other digest requested in this window is the reference
      const written: OwnerFact[] = [];
      for (const key of new Set(entry.group.writes.map((w) => w.key))) {
        const fact = next.facts.get(key);
        if (fact === undefined) return referenceStateSha256(next);
        written.push(fact);
      }
      return evaluator.digest(pre, next, written, referenceStateSha256);
    };
    let computed: { nextState: CampaignState; entry: JournalEntry };
    try {
      computed = this.#compute(entry.group, digest, entry.receipt.basis.spec_lock_sha256);
    } finally {
      replayStepDigest = null;
    }
    if (canonicalEqual(computed.entry, entry) === false)
      return mismatch("recomputed entry differs");
    this.#acceptViews(
      {
        kind: "apply",
        ...computed,
        healthProjection: this.#projectHealth(computed.entry, true),
      },
      true,
    );
    if (historical !== undefined) this.#ruleChecked.add(entry.group.group_id);
    return ok(undefined);
  }

  /** the admission view the fence consults for a REPLAYED group: the lineage's own when the admission selects one */
  #fenceAdmission(group: CommitGroup, state: CampaignState) {
    const admission = this.#params.admission;
    return admission?.historicalFenceAdmission?.(group, state) ?? admission;
  }

  #compute(
    group: CommitGroup,
    digest: string,
    specLockSha256: string,
  ): { nextState: CampaignState; entry: JournalEntry } {
    const state = this.#state;
    const facts = new Map(state.facts);
    for (const w of group.writes) {
      const current = state.facts.get(w.key);
      facts.set(w.key, {
        key: w.key,
        owner: w.owner,
        facet: w.facet,
        value: w.value,
        unit: w.unit,
        basis: w.basis,
        secrecy: w.secrecy,
        version: (current?.version ?? 0) + 1,
        provenance: {
          group_id: group.group_id,
          intent_id: group.intent_id,
          cause: group.cause,
          rule: group.rule,
        },
      });
    }
    const nextState: CampaignState = {
      campaign_id: state.campaign_id,
      revision: state.revision + 1,
      facts,
    };
    const receipt: CommitReceipt = {
      outcome: "COMMITTED",
      campaign_id: group.campaign_id,
      group_id: group.group_id,
      intent_id: group.intent_id,
      revision: nextState.revision,
      group_sha256: digest,
      state_sha256: stateSha256(nextState),
      basis: {
        spec_lock_sha256: specLockSha256,
        rule: group.rule,
        authority: group.authority,
      },
      invariants: INVARIANTS.map((name) => ({ name, passed: true as const })),
    };
    const partial = { revision: nextState.revision, prev_sha256: this.#headSha256, group, receipt };
    return { nextState, entry: { ...partial, entry_sha256: entryHash(partial) } };
  }

  #validate(
    state: CampaignState,
    group: CommitGroup,
    checkRegistry: boolean,
  ): Failure<CommitErrorCode> | null {
    const bad = (code: CommitErrorCode, message: string, details?: Record<string, unknown>) =>
      details === undefined ? { code, message } : { code, message, details };

    if (group.campaign_id !== state.campaign_id) {
      return bad("CAMPAIGN_MISMATCH", "group targets a different campaign", {
        expected: state.campaign_id,
        actual: group.campaign_id,
      });
    }
    const reserved = group.writes.find(isReservedHealthWrite)?.key;
    if (reserved !== undefined)
      return bad("KEY_NOT_ADMITTED", "reserved condition enrollment surface", { key: reserved });
    // P5 S0: the dormant workshop pickup possession surface. Like the reservation above it reads only the group's own addresses and facet,
    // never an admission, owner registry, extension binding or recorded policy, so a live commit AND a replayed entry are refused under
    // every admitted policy (canonical, legacy, extension-wrapped or none), at the actual incremental prestate. No writer exists in S0.
    const dormant = reservedWorldWorkshopPickupPossessionKey(group);
    if (dormant !== undefined)
      return bad("KEY_NOT_ADMITTED", "dormant workshop pickup possession surface", {
        key: dormant,
      });
    // P5 S1: the dormant typed GIP workshop pickup release surface, refused by the same rule and at the same point: before any admission,
    // extension early return or recorded policy, for a live commit AND a replayed entry, with no writer in S1.
    const dormantRelease = reservedGipWorkshopPickupReleaseKey(group);
    if (dormantRelease !== undefined)
      return bad("KEY_NOT_ADMITTED", "dormant workshop pickup release surface", {
        key: dormantRelease,
      });
    // P5 S2: the dormant Population workshop pickup occupancy surface, refused by the same rule and at the same point: before any
    // admission, extension early return or recorded policy, for a live commit AND a replayed entry, with no writer in S2.
    const dormantOccupancy = reservedPopulationWorkshopPickupOccupancyKey(group);
    if (dormantOccupancy !== undefined)
      return bad("KEY_NOT_ADMITTED", "dormant workshop pickup occupancy surface", {
        key: dormantOccupancy,
      });
    // P5 Package A: the mandatory campaign-binding perimeter of the original Q13 Population publications. Like the dormant refusals above it
    // reads only the group, the core's own immutable campaign identity and the verifier its own admission carries, never a group-supplied
    // policy or flag, and it runs for a live commit AND a replayed entry before the registry, the admission and any extension early return.
    // It returns null at once for every group of every campaign that is not P5-bound and does not cite the P5 rule.
    const p5 = p5PerimeterViolation(group, state, this.#params.admission, () =>
      this.#admissionHistory(state),
    );
    if (p5) return p5;
    if (healthCommitHeld(this.#healthFenceProjection, group, state)) return HEALTH_GUARD_HELD;
    if (
      group.authority.role !== CANON_WRITE_AUTHORITY.role ||
      group.authority.permission !== CANON_WRITE_AUTHORITY.permission
    ) {
      return bad(
        "AUTHORITY_DENIED",
        "canonical publication requires role.archivist + permission.canon.write",
      );
    }
    // F-014B B2 W2: the common fence precedes every owner, registry and admission rule, for a live publication AND for a replayed entry.
    const fenced = gmWaitFenceViolation(
      group,
      this.#fence,
      checkRegistry ? this.#params.admission : this.#fenceAdmission(group, state),
      checkRegistry,
      state,
    );
    if (fenced) return fenced;
    if (checkRegistry && !this.#params.owners.get(group.owner)?.has(group.facet)) {
      return bad("OWNER_NOT_REGISTERED", "no registered owner/facet; there is no fallback owner", {
        owner: group.owner,
        facet: group.facet,
      });
    }
    const seen = new Set<string>();
    for (const w of group.writes) {
      if (w.owner !== group.owner || w.facet !== group.facet) {
        return bad("WRITE_OWNER_MISMATCH", "a group may only write its own owner/facet", {
          key: w.key,
        });
      }
      if (seen.has(w.key))
        return bad("DUPLICATE_KEY_IN_GROUP", "key written twice in one group", { key: w.key });
      seen.add(w.key);
      const current = state.facts.get(w.key);
      if (current && (current.owner !== w.owner || current.facet !== w.facet)) {
        return bad("FACT_OWNER_CONFLICT", "fact belongs to a different owner/facet", {
          key: w.key,
          owner: current.owner,
          facet: current.facet,
        });
      }
      const currentVersion = current?.version ?? 0;
      if (w.expected_version !== currentVersion) {
        return bad("VERSION_CONFLICT", "expected_version is not current", {
          key: w.key,
          expected: w.expected_version,
          current: currentVersion,
        });
      }
    }
    for (const r of group.reads) {
      const currentVersion = state.facts.get(r.key)?.version ?? 0;
      if (r.version !== currentVersion) {
        return bad("STALE_READ", "a fact read by this group changed", {
          key: r.key,
          read: r.version,
          current: currentVersion,
        });
      }
    }
    for (const dep of group.depends_on) {
      if (!this.lookupGroupById(dep))
        return bad("MISSING_DEPENDENCY", "dependency group not committed", { group_id: dep });
    }
    if (checkRegistry && this.#params.admission) {
      return this.#params.admission.check(group, state, this.#admissionHistory(state));
    }
    return null;
  }
}
