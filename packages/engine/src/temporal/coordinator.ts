import {
  BoundaryIndexSchema,
  CANON_WRITE_AUTHORITY,
  PC_COLLECTION_FINISH_TRIGGER,
  PC_OPERATION_PUBLISH_CAPABILITY_DEVELOPMENT_CLOSE,
  REFEREE_OP_PC_COLLECTION_EXECUTION,
  TransactionAuthoritySchema,
  ResolutionRequestSchema,
  ResolutionTransactionSchema,
  ResolutionTransactionStoredSchema,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_ORIGIN_KEY,
  TEMPORAL_STATE_KEY,
  TemporalObjectSchema,
  TemporalOriginSchema,
  TemporalStateSchema,
  PublicationSchema,
  temporalTransactionAuthorityKey,
  compareTime,
  fail,
  ok,
  temporalObjectKey,
  temporalTransactionKey,
  timeAtOrBefore,
  timeEquals,
  timeBefore,
  type BoundaryIndex,
  type CanonicalTime,
  type CommitGroup,
  type CommitReceipt,
  type DependencyDeclaration,
  type Failure,
  type OwnerFact,
  type NativeCollectionCloseDeclaration,
  type Pcb01Evidence,
  type PendingConsequenceBarrier,
  type Publication,
  type ResolutionRequest,
  type ResolutionTransaction,
  type Result,
  type SchemaIssues,
  type SourceRef,
  type StageKey,
  type StageRecord,
  type TemporalObject,
  type TemporalOrigin,
  type TemporalRead,
  type TemporalState,
  type TransactionAuthority,
  type UnresolvedDependent,
  type UnresolvedReason,
} from "@immortalis/contracts";
import { canonicalEqual } from "../hash.ts";
import { gipEnrollmentPendingViolation } from "../gip/declaration.ts";
import { TEMPORAL_CAPTURED_V2_GENESIS_RULE } from "../initial-setup/rules.ts";
import { continuationRequestViolation } from "./admission.ts";
import { HEALTH_GUARD_HELD, healthAdvanceHeldAtStore } from "./health-guard.ts";
import { freightDispatchPendingViolation } from "../freight/dispatch-fence.ts";
import {
  TEMPORAL_PC_COLLECTION_LAPSE_RETIREMENT_RULE,
  TEMPORAL_PC_COLLECTION_RETIREMENT_RULE,
  factKind,
} from "../owners/registry.ts";
import {
  recognizeNativeCollectionFinish,
  type PreparedDevelopment,
} from "../pc-collection/observation-publication.ts";
import { addressedStoreGroup } from "../pc-collection/native-finish.ts";
import {
  declareNativeInitialClose,
  nativePhysicalCommits,
} from "../pc-collection/native-initial-close.ts";
import type { CampaignStore, CommitOutcome, StoreCommitErrorCode } from "../persistence/store.ts";
import { analyzeStageGraph, type GraphEdge, type GraphNode } from "./graph.ts";
import {
  stageGroupId,
  stageId,
  stageIntentId,
  transactionAuthorityGroupId,
  transactionAuthorityIntentId,
  transactionCause,
  transactionGroupId,
  transactionIntentId,
} from "./identity.ts";
import type { StationaryTargetBasis } from "./stationary-target-basis.ts";
import { exactElapsed } from "./partition.ts";
import {
  StageUnresolvedError,
  type ConsequenceBarrierEvaluator,
  type ResolvedRead,
  type StageProvider,
  type StageProviderRegistry,
  type StageWrite,
} from "./providers.ts";

export type TemporalErrorCode =
  | StoreCommitErrorCode
  | "INPUT_INVALID"
  | "TEMPORAL_STATE_ABSENT"
  | "TRANSACTION_CONFLICT"
  | "CONTINUATION_MISMATCH"
  | "CONTINUATION_HELD"
  | "NO_REMAINDER"
  | "TARGET_BEFORE_BASIS"
  | "UNIT_MISMATCH"
  | "CONDITION_NOT_REACHABLE"
  | "OBJECT_INVALID"
  | "ENROLLMENT_PENDING"
  | "EXECUTION_INVALID"
  | "PROVIDER_FAILED"
  | "STAGE_OUTPUT_MISMATCH";

/** Execution-only options. None of them is part of the transaction or of any identity. */
export interface AdvanceOptions {
  /** execution slice points inside the advance; never persisted, never identity, never a boundary */
  readonly slices?: readonly CanonicalTime[];
  /** From the trusted active-PC gateway, bound to the original confirmed collection. */
  readonly nativeCollectionPc?: string;
  readonly preparedDevelopment?: PreparedDevelopment;
  /**
   * T-ACT2-R1: the trusted ordinary-stationary-PC basis (see `stationary-target-basis.ts`), carried in the durable opening group's exact
   * reads and provenance dependencies. Never a request field and never part of any identity beyond the opening's own reads.
   */
  readonly stationaryBasis?: StationaryTargetBasis;
  /**
   * Inspection seam: called after a stage is staged and before its group is published, so a caller
   * can observe (or, in a test, change) what the stage read. Staged work is transient and is never
   * current truth.
   */
  readonly afterStaged?: (stage: StageKey) => Promise<void>;
}

export interface TransactionOutcome {
  readonly transaction: ResolutionTransaction;
  /** the transaction had already committed: nothing was re-resolved and nothing was written */
  readonly replayed: boolean;
  /** the receipt of the kernel group that recorded the transaction (RC-16) */
  readonly receipt: CommitReceipt;
  /** transient evidence: stages recomputed in place, under the same StageKey, before commit */
  readonly recomputed_in_place: readonly StageKey[];
  /** transient evidence: stages already committed (by an earlier attempt) and adopted, never redone */
  readonly adopted: readonly StageKey[];
  /** transient evidence: IM-11 rejections of staged groups (nothing was published for them) */
  readonly rejections: readonly { stage: StageKey; code: string }[];
}

interface Typed<T> {
  readonly fact: OwnerFact;
  readonly value: T;
}

/** A stage of the transaction's transient graph. */
interface Node extends GraphNode {
  readonly declaration: DependencyDeclaration;
  readonly objectKey: string;
  readonly object: Pick<TemporalObject, "last_resolved_basis">;
  readonly provider: StageProvider | undefined;
  /**
   * For each CLOSE read (by source fact key): the group id of the producer commit that constitutes
   * the named close. Derived from the producer's StageKey alone.
   */
  readonly closeGroups: Map<string, string>;
}

type StageAttempt =
  | { readonly kind: "staged"; readonly staged: Staged }
  | { readonly kind: "unresolved"; readonly reason: UnresolvedReason }
  | { readonly kind: "mismatch"; readonly error: Failure<TemporalErrorCode> };

interface Staged {
  readonly group: CommitGroup;
  readonly reads: readonly TemporalRead[];
  /** the versions every read and invalidator had when the stage was computed */
  readonly inputs: ReadonlyMap<string, number>;
}

const failure = (code: TemporalErrorCode, message: string, details?: Record<string, unknown>) =>
  fail(code, message, details);

const issues = (error: SchemaIssues) =>
  error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`);

const isStoreFatal = (code: string): boolean =>
  code === "UNKNOWN_OUTCOME" || code === "STORE_POISONED" || code === "STORE_CLOSED";

/**
 * IM-02 — Temporal / Dependency Coordinator.
 *
 * For one causally engaged ResolutionTransaction it begins from the canonical temporal basis, finds
 * the earliest earned boundary by querying the ACTIVE boundary index (never by scanning or polling
 * world state), imports the engaged objects' declared dependencies with their exact NOW/CLOSE reads,
 * materializes a transient stage-indexed graph, resolves only what its predecessors allow, publishes
 * each stage as the owner's own commit group through the existing IM-11/IM-17 store, and then commits
 * the transaction record, the new canonical time and the stop/remainder continuation in ONE kernel
 * group. It is coordination: it owns the shared temporal state and nothing else, and it never writes a
 * substantive world fact.
 *
 * Reuse, not replacement: every write — stage or kernel — goes through `store.commit`, so validation,
 * owner/facet enforcement, expected-version checks, RC-16 receipts, idempotent replay, unknown-outcome
 * reconciliation, the hash-chained journal and package persistence are the existing ones. There is no
 * second journal, save, sidecar or recovery identity.
 *
 * Retry and recovery are by identity. Stage and transaction identities are derived only from the
 * StageKey / caller-supplied transaction identity, so after a lost reply or a crash the same call
 * reaches the existing receipt; a stage that an earlier attempt already committed is adopted from the
 * journal, never recomputed under a newer source version and never recreated as a sibling.
 */
export class TemporalCoordinator {
  readonly #store: CampaignStore;
  readonly #providers: StageProviderRegistry;
  readonly #barrier: ConsequenceBarrierEvaluator | undefined;

  /**
   * `barrier` is the IM-04 PCB-01 evaluation seam. Without it, a stage that declares a barrier is not
   * resolvable (`PROVIDER_ABSENT`): the coordinator never evaluates a Population barrier itself.
   */
  constructor(
    store: CampaignStore,
    providers: StageProviderRegistry,
    barrier?: ConsequenceBarrierEvaluator,
  ) {
    this.#store = store;
    this.#providers = providers;
    this.#barrier = barrier;
  }

  // -- typed reads (by identity; none scans) --------------------------------------------------

  state(): Typed<TemporalState> | undefined {
    const fact = this.#store.getFact(TEMPORAL_STATE_KEY);
    return fact ? { fact, value: TemporalStateSchema.parse(fact.value) } : undefined;
  }
  boundaryIndex(): BoundaryIndex {
    const fact = this.#store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY);
    return fact ? BoundaryIndexSchema.parse(fact.value) : { entries: [] };
  }
  object(objectId: string): Typed<TemporalObject> | undefined {
    const fact = this.#store.getFact(temporalObjectKey(objectId));
    return fact ? { fact, value: TemporalObjectSchema.parse(fact.value) } : undefined;
  }
  #continuationSource(transactionId: string) {
    const fact = this.#store.getFact(temporalTransactionKey(transactionId));
    return fact ? ResolutionTransactionStoredSchema.parse(fact.value) : undefined;
  }

  transaction(transactionId: string): Typed<ResolutionTransaction> | undefined {
    const fact = this.#store.getFact(temporalTransactionKey(transactionId));
    if (!fact) return undefined;
    // F-014B B2: a stored GM-origin transaction is the strict prospective variant, not a legacy one. This reader is the legacy
    // player-origin reader, so it does not return one; every legacy value is parsed exactly as before (a corrupt one still throws).
    if ((fact.value as { origin?: unknown } | null)?.origin !== undefined) return undefined;
    return { fact, value: ResolutionTransactionSchema.parse(fact.value) };
  }

  // -- establishment and registration (explicit authored publications) --------------------------

  /**
   * Establishes the campaign's initial canonical temporal basis. The coordinate is authored input:
   * how a real campaign originates its time is not decided here. After this the basis moves only
   * through a committed ResolutionTransaction.
   */
  async establishCanonicalTime(
    input: Publication & {
      readonly time: unknown;
      /** v0.9 bootstrap branch only: the governing Completion/Input pins and their committing groups (plain initialization omits them) */
      readonly reads?: CommitGroup["reads"];
      readonly depends_on?: readonly string[];
    },
  ): Promise<Result<CommitOutcome, TemporalErrorCode>> {
    const p = PublicationSchema.safeParse({
      group_id: input.group_id,
      intent_id: input.intent_id,
      cause: input.cause,
      basis: input.basis,
      secrecy: input.secrecy,
    });
    if (!p.success)
      return failure("INPUT_INVALID", "publication failed validation", { issues: issues(p.error) });
    const value = TemporalStateSchema.safeParse({
      canonical_time: input.time,
      last_transaction: null,
      continuation: null,
    });
    if (!value.success)
      return failure("INPUT_INVALID", "time failed validation", { issues: issues(value.error) });
    return this.#store.commit(
      this.#kernelGroup(
        p.data,
        [{ key: TEMPORAL_STATE_KEY, value: value.data, expected_version: 0 }],
        {
          ...(input.reads ? { reads: input.reads } : {}),
          ...(input.depends_on ? { depends_on: input.depends_on } : {}),
        },
      ),
    );
  }

  /**
   * CAL-TIME T-1 §3 (F-014B A0): the PAIRED genesis of a v2 captured chronology. Exactly one group of exactly two version-zero writes,
   * `temporal/state` (the initial basis) and `temporal/origin` (the SEALED witness), under the genesis rule, one owner/facet and the same
   * basis and secrecy on both. The origin value is supplied by the trusted captured writer, derived solely from the governing
   * Completion, its own Input and that Input's v2 capture; admission and the historical verifier re-derive and compare it, so a caller
   * cannot supply a field that is not the committed one. Reads and dependencies are the caller's, exactly as for the v1 genesis.
   */
  async establishCanonicalTimeWithOrigin(
    input: Publication & {
      readonly time: unknown;
      readonly origin: TemporalOrigin;
      readonly reads: CommitGroup["reads"];
      readonly depends_on: readonly string[];
    },
  ): Promise<Result<CommitOutcome, TemporalErrorCode>> {
    const p = PublicationSchema.safeParse({
      group_id: input.group_id,
      intent_id: input.intent_id,
      cause: input.cause,
      basis: input.basis,
      secrecy: input.secrecy,
    });
    if (!p.success)
      return failure("INPUT_INVALID", "publication failed validation", { issues: issues(p.error) });
    const value = TemporalStateSchema.safeParse({
      canonical_time: input.time,
      last_transaction: null,
      continuation: null,
    });
    if (!value.success)
      return failure("INPUT_INVALID", "time failed validation", { issues: issues(value.error) });
    const origin = TemporalOriginSchema.safeParse(input.origin);
    if (!origin.success)
      return failure("INPUT_INVALID", "origin failed validation", { issues: issues(origin.error) });
    return this.#store.commit(
      this.#kernelGroup(
        p.data,
        [
          { key: TEMPORAL_STATE_KEY, value: value.data, expected_version: 0 },
          { key: TEMPORAL_ORIGIN_KEY, value: origin.data, expected_version: 0 },
        ],
        {
          reads: input.reads,
          depends_on: input.depends_on,
          rule: TEMPORAL_CAPTURED_V2_GENESIS_RULE,
        },
      ),
    );
  }

  /**
   * Registers one engaged-or-dormant temporal object. A boundary is indexed only when the object
   * carries one earned next boundary (F-014B §13); a dormant object has none and never enters the
   * index. Registration resolves nothing and advances nothing.
   */
  async registerObject(
    input: Publication & { readonly object: unknown },
  ): Promise<Result<CommitOutcome, TemporalErrorCode>> {
    const p = PublicationSchema.safeParse({
      group_id: input.group_id,
      intent_id: input.intent_id,
      cause: input.cause,
      basis: input.basis,
      secrecy: input.secrecy,
    });
    if (!p.success)
      return failure("INPUT_INVALID", "publication failed validation", { issues: issues(p.error) });
    const object = TemporalObjectSchema.safeParse(input.object);
    if (!object.success)
      return failure("INPUT_INVALID", "object failed validation", { issues: issues(object.error) });
    const state = this.state();
    if (!state)
      return failure("TEMPORAL_STATE_ABSENT", "no canonical temporal basis is established");
    const o = object.data;
    // RC-16: a registration whose acknowledgement was lost is reconciled by IDENTITY. The group is rebuilt from the boundary index
    // as it stands NOW, which already holds this object once it committed; so a re-presented registration of the very object the
    // original group wrote is answered by that original group (its original receipt), never by a new, different one.
    const prior = this.#store.committedGroup(p.data.intent_id);
    if (prior && prior.group_id === p.data.group_id) {
      const original = prior.writes.find((w) => w.key === temporalObjectKey(o.object_id));
      if (original && canonicalEqual(original.value, o)) return this.#store.commit(prior);
    }
    const writes: KernelWrite[] = [
      { key: temporalObjectKey(o.object_id), value: o, expected_version: 0 },
    ];
    if (o.next_boundary) {
      const indexFact = this.#store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY);
      const entries = [
        ...this.boundaryIndex().entries,
        {
          object_id: o.object_id,
          boundary_id: o.next_boundary.boundary_id,
          at: o.next_boundary.at,
        },
      ].sort(entryOrder);
      writes.push({
        key: TEMPORAL_BOUNDARY_INDEX_KEY,
        value: { entries },
        expected_version: indexFact?.version ?? 0,
      });
    }
    return this.#store.commit(
      this.#kernelGroup(p.data, writes, {
        reads: [{ key: TEMPORAL_STATE_KEY, version: state.fact.version }],
        depends_on: [state.fact.provenance.group_id],
      }),
    );
  }

  /**
   * D-1 (PROVISIONAL, not adopted): retires the pending earned boundary of one TERMINATED object (superseded, never resolved) and
   * removes it from the boundary index, as ONE group under the provisional retirement rule. The kernel knows no owner's state: the
   * caller names the object and the one committed fact that terminated its work, and admission re-derives that this retirement is
   * lawful for exactly that pair (and refuses any other). It advances nothing and resolves nothing; re-presenting the same intent
   * reconciles by identity.
   */
  async retireTerminatedObject(
    input: Publication & { readonly object_id: string; readonly evidence_key: string },
  ): Promise<Result<CommitOutcome, TemporalErrorCode>> {
    return this.#retireEvidenced(input, TEMPORAL_PC_COLLECTION_RETIREMENT_RULE);
  }

  /**
   * R-4 (NEWLY AUTHORIZED, BLUE Lapse Settlement v1.2 (d)(2)): the same bounded retirement of one extraction object's pending earned boundary,
   * but on the evidence of Production's sealed LAPSE of that act, under the Temporal lapse-retirement rule. Admission independently requires
   * that the held lineage an existing held-resume gateway would accept is the one the lapse pinned (RED C-2). It moves no canonical time and
   * does not write the held state or the sealed transaction: the held continuation is left untouched, to be consumed only by the player's
   * later, separate resume.
   */
  async retireLapsedObject(
    input: Publication & { readonly object_id: string; readonly evidence_key: string },
  ): Promise<Result<CommitOutcome, TemporalErrorCode>> {
    return this.#retireEvidenced(input, TEMPORAL_PC_COLLECTION_LAPSE_RETIREMENT_RULE);
  }

  async #retireEvidenced(
    input: Publication & { readonly object_id: string; readonly evidence_key: string },
    rule: typeof TEMPORAL_PC_COLLECTION_RETIREMENT_RULE,
  ): Promise<Result<CommitOutcome, TemporalErrorCode>> {
    const p = PublicationSchema.safeParse({
      group_id: input.group_id,
      intent_id: input.intent_id,
      cause: input.cause,
      basis: input.basis,
      secrecy: input.secrecy,
    });
    if (!p.success)
      return failure("INPUT_INVALID", "publication failed validation", { issues: issues(p.error) });
    const replay = this.#store.committedGroup(p.data.intent_id);
    if (replay) return this.#store.commit(replay);
    const objectKey = temporalObjectKey(input.object_id);
    const object = this.object(input.object_id);
    const evidence = this.#store.getFact(input.evidence_key);
    const indexFact = this.#store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY);
    if (!object || !object.value.next_boundary || !evidence || !indexFact)
      return failure(
        "OBJECT_INVALID",
        "only a terminated object with a pending earned boundary is retired",
      );
    const entries = this.boundaryIndex().entries.filter(
      (e) => e.object_id !== object.value.object_id,
    );
    return this.#store.commit(
      this.#kernelGroup(
        p.data,
        [
          {
            key: objectKey,
            value: { ...object.value, next_boundary: null },
            expected_version: object.fact.version,
          },
          {
            key: TEMPORAL_BOUNDARY_INDEX_KEY,
            value: { entries },
            expected_version: indexFact.version,
          },
        ],
        {
          reads: [
            { key: evidence.key, version: evidence.version },
            { key: objectKey, version: object.fact.version },
            { key: TEMPORAL_BOUNDARY_INDEX_KEY, version: indexFact.version },
          ],
          depends_on: [evidence.provenance.group_id],
          rule,
        },
      ),
    );
  }

  // -- the resolution transaction --------------------------------------------------------------

  /**
   * Continues the persisted stop: opens a new transaction from the committed stop basis toward the
   * remainder the state holds. The target is taken from the persisted continuation, not supplied, so
   * a continuation can neither replay the completed stage nor change what remained.
   */
  async continueRemainder(
    input: Omit<ResolutionRequest, "continues" | "requested">,
    options: AdvanceOptions = {},
  ): Promise<Result<TransactionOutcome, TemporalErrorCode>> {
    const held = this.state()?.value.continuation;
    if (!held || held.toward === null) {
      return failure("NO_REMAINDER", "the temporal state holds no remainder toward a target");
    }
    // Unresolved work is continued with its original request (target and condition); a plain
    // target remainder is continued toward that target.
    const prior = this.#continuationSource(held.from_transaction);
    const requested =
      prior && prior.outcome.unresolved_dependents.length > 0
        ? prior.requested
        : { target: held.toward, condition: null };
    return this.advance({ ...input, continues: held.from_transaction, requested }, options);
  }

  async advance(
    rawRequest: unknown,
    options: AdvanceOptions = {},
  ): Promise<Result<TransactionOutcome, TemporalErrorCode>> {
    const parsed = ResolutionRequestSchema.safeParse(rawRequest);
    if (!parsed.success) {
      return failure("INPUT_INVALID", "resolution request failed validation", {
        issues: issues(parsed.error),
      });
    }
    const req = parsed.data;

    // Identity first: a transaction that already committed is returned, never re-resolved.
    const existing = this.transaction(req.transaction_id);
    if (existing) return this.#replay(req, existing);

    const stateTyped = this.state();
    if (!stateTyped)
      return failure("TEMPORAL_STATE_ABSENT", "no canonical temporal basis is established");
    const state = stateTyped.value;
    const t0 = state.canonical_time;
    const target = req.requested.target;
    if (healthAdvanceHeldAtStore(this.#store, target))
      return failure("ENROLLMENT_PENDING", HEALTH_GUARD_HELD.message);

    if (target) {
      const c = compareTime(t0, target);
      if (c === null)
        return failure(
          "UNIT_MISMATCH",
          "the target is in a different unit than the canonical time",
        );
      if (c === 1)
        return failure(
          "TARGET_BEFORE_BASIS",
          "a target may not precede the canonical time: nothing is rewound",
        );
    }
    // Canonical time may not be requested past a material sunset GIP has committed but not yet registered here: nothing would
    // engage it, so the advance is refused before anything is opened - before any transaction authority or owner stage can commit
    // (a request with no target is refused whole while an enrollment is pending). Completing GIP's enrollment lifts the refusal.
    const unregistered = gipEnrollmentPendingViolation(
      { get: (k) => this.#store.getFact(k), has: (k) => this.#store.getFact(k) !== undefined },
      target,
    );
    if (unregistered) return failure("ENROLLMENT_PENDING", unregistered);
    // The same holds for a committed first dispatch that is not yet enrolled and consumed: its original delivery boundary may
    // not be reached, and the advance is refused before anything is opened. Completing the enrollment lifts the refusal.
    const undispatched = freightDispatchPendingViolation(
      { get: (k) => this.#store.getFact(k) },
      target,
    );
    if (undispatched) return failure("ENROLLMENT_PENDING", undispatched);
    // A held continuation is consumed or it stays. This slice authorizes continuation and has no
    // cancellation/supersession mechanism, so unrelated progress cannot silently abandon it.
    const held = state.continuation;
    if (held && req.continues === null) {
      return failure(
        "CONTINUATION_HELD",
        "the temporal state holds an unresolved continuation; it must be consumed by the next transaction, not abandoned",
        { held: held.from_transaction },
      );
    }
    if (req.continues !== null) {
      if (!held || held.from_transaction !== req.continues) {
        return failure(
          "CONTINUATION_MISMATCH",
          "a continuing transaction must consume exactly the persisted continuation",
        );
      }
      // the continuation is the sealed prior transaction's unfinished request: carry it forward
      const priorTx = this.#continuationSource(held.from_transaction);
      const violation = priorTx
        ? continuationRequestViolation(priorTx, req.requested)
        : "the held continuation's sealed transaction is not committed";
      if (violation) return failure("CONTINUATION_MISMATCH", violation);
    }
    const slices = options.slices ?? [];
    for (const s of slices) {
      if (compareTime(t0, s) === null)
        return failure("EXECUTION_INVALID", "an execution slice is in a different unit");
    }

    // Earliest causally relevant boundary: the ACTIVE index only (F-014B §6 step 2, §13). No whole-world
    // scan, no polling, and no object is read unless the index says its earned boundary is due.
    const index = this.boundaryIndex();
    for (const e of index.entries) {
      if (compareTime(t0, e.at) === null)
        return failure("UNIT_MISMATCH", "the boundary index is in a different unit");
    }
    const due = index.entries.filter((e) => (target ? timeAtOrBefore(e.at, target) : true));
    const cond = req.requested.condition;
    if (
      cond &&
      !due.some((e) => e.object_id === cond.object_id && e.boundary_id === cond.boundary_id)
    ) {
      return failure(
        "CONDITION_NOT_REACHABLE",
        "the stop condition names no due earned boundary; nothing was resolved",
      );
    }

    const instants = groupByInstant(due);
    const existingOpen = this.#store.getFact(temporalTransactionAuthorityKey(req.transaction_id));
    const opening = existingOpen && TransactionAuthoritySchema.safeParse(existingOpen.value);
    const candidate =
      req.trigger.kind === PC_COLLECTION_FINISH_TRIGGER &&
      options.nativeCollectionPc !== undefined &&
      req.trigger.ref.startsWith(
        `production/pc-collection-work/pc-collect:${options.nativeCollectionPc}:`,
      )
        ? declareNativeInitialClose({ get: (k) => this.#store.getFact(k) }, req)
        : undefined;
    const nativeClose = existingOpen
      ? opening && opening.success
        ? opening.data.native_pc_close
        : undefined
      : (options.preparedDevelopment?.plan ?? candidate);
    const ctx: Run = {
      req,
      nativeClose,
      stateTyped,
      t0,
      slices,
      options,
      stages: [],
      ruleVersions: [kernelRule()],
      unresolved: [],
      resolved: [],
      engagedAll: [],
      dueEngaged: [],
      recomputed: [],
      adopted: [],
      rejections: [],
      authority: { current: undefined },
    };

    // F-017 §§3–4: a provider-qualified current-state event can trigger its
    // own owner stage without entering the material-boundary index. The owner
    // derives the declaration from committed sources; no caller supplies it.
    const triggerProvider = this.#providers.forTrigger?.(req.trigger.kind);
    if (triggerProvider?.eventTrigger) {
      if (
        !target ||
        !timeEquals(target, t0) ||
        req.requested.condition !== null ||
        req.continues !== null
      )
        return failure(
          "OBJECT_INVALID",
          "an event trigger resolves only at the unchanged current basis",
        );
      const qualified = triggerProvider.eventTrigger.derive(req, t0, (k) => this.#store.getFact(k));
      if (!qualified.ok) return failure("OBJECT_INVALID", qualified.error.message);
      const { declaration, sourceKey } = qualified.value;
      // This seam is intentionally one NOW-only stage, never an elapsed process,
      // declared close, barrier, arbitrary group or a new owner operation.
      if (
        declaration.stage.owner_operation.owner !== triggerProvider.owner ||
        declaration.stage.owner_operation.operation !== triggerProvider.operation ||
        declaration.declares_close !== null ||
        declaration.pending_consequence_barrier ||
        declaration.reads.some((r) => r.mode !== "AS-OF-NOW") ||
        !declaration.reads.some((r) => r.source.fact_key === sourceKey)
      )
        return failure("OBJECT_INVALID", "unsupported current-state trigger declaration");
      const node: Node = {
        id: stageId(declaration.stage),
        stage: declaration.stage,
        declaration,
        objectKey: sourceKey,
        object: { last_resolved_basis: t0 },
        provider: triggerProvider,
        closeGroups: new Map(),
      };
      const edges: GraphEdge[] = declaration.reads
        .filter((r) => declaration.produces.includes(r.source.fact_key))
        .map(() => ({ from: node.id, to: node.id, mode: "NOW" as const }));
      if (analyzeStageGraph([node], edges).blocked.size !== 0)
        return failure("OBJECT_INVALID", "a current-state trigger cannot feed its own result back");
      const resolved = await this.#resolveStage(ctx, node, t0);
      if (!resolved.ok) return resolved;
      // A failed trigger creates no immortal pending object or credited result.
      // A genuinely opened authority remains recoverable under the same identity.
      if (resolved.value !== "RESOLVED")
        return failure("OBJECT_INVALID", `event-triggered formation unresolved: ${resolved.value}`);
      return this.#commitTransaction(ctx, t0, "TARGET_REACHED");
    }

    let stop: CanonicalTime | undefined;
    let stopReason: ResolutionTransaction["outcome"]["stop_reason"] | undefined;
    for (const instant of instants) {
      const tb = instant[0]!.at;
      const r = await this.#resolveInstant(ctx, instant);
      if (!r.ok) return r;
      const reached = timeBefore(t0, tb) ? tb : t0;
      if (ctx.unresolved.length > 0) {
        stop = reached;
        stopReason = "DEPENDENCY_UNRESOLVED";
        break;
      }
      if (
        cond &&
        instant.some((e) => e.object_id === cond.object_id && e.boundary_id === cond.boundary_id)
      ) {
        stop = reached;
        stopReason = "CONDITION_SATISFIED";
        break;
      }
    }
    if (!stop || !stopReason) {
      // Nothing earned remains before the target: carry engaged stable state to it. The carry is exact
      // and lazy — objects with no boundary are not touched, because time advanced.
      if (!target)
        return failure("CONDITION_NOT_REACHABLE", "no target and the condition was not reached");
      stop = target;
      stopReason = "TARGET_REACHED";
    }
    return this.#commitTransaction(ctx, stop, stopReason);
  }

  // -- per-instant resolution ------------------------------------------------------------------

  async #resolveInstant(
    ctx: Run,
    instant: BoundaryIndex["entries"],
  ): Promise<Result<void, TemporalErrorCode>> {
    // 1. import the engaged objects: only the ones whose earned boundary is due.
    const nodes: Node[] = [];
    const objects = new Map<string, Typed<TemporalObject>>();
    const seenStage = new Set<string>();
    for (const e of instant) {
      const typed = this.object(e.object_id);
      if (
        !typed ||
        !typed.value.next_boundary ||
        typed.value.next_boundary.boundary_id !== e.boundary_id ||
        !timeEquals(typed.value.next_boundary.at, e.at)
      ) {
        return failure(
          "OBJECT_INVALID",
          "the boundary index names an object whose earned boundary it does not hold",
          { object_id: e.object_id },
        );
      }
      objects.set(e.object_id, typed);
      for (const d of typed.value.dependencies) {
        const id = stageId(d.stage);
        if (seenStage.has(id))
          return failure("OBJECT_INVALID", "a stage is declared by two engaged objects", {
            stage: d.stage,
          });
        seenStage.add(id);
        nodes.push({
          id,
          stage: d.stage,
          declaration: d,
          objectKey: temporalObjectKey(e.object_id),
          object: typed.value,
          provider: this.#providers.find(
            d.stage.owner_operation.owner,
            d.stage.owner_operation.operation,
          ),
          closeGroups: new Map(),
        });
      }
    }

    // 1b. PCB-01 (F-017; WS-001 §32). Only for an ENGAGED consumer that declares a barrier: ask the
    // Population adapter whether an eligible, unconsumed consequence envelope that precedes and
    // materially intersects the consumer's engaged scope makes the next reconciliation due. If so, import
    // that reconciliation object's declared stage into THIS transient graph (it has no earned boundary and
    // is not in the index); the consumer then reads its named Close. Otherwise nothing is scanned,
    // staged or imported and the consumer reads the latest committed close. No cadence, no global scan.
    const tb = instant[0]!.at;
    const getFact = (key: string) => this.#store.getFact(key);
    const barrierOf = new Map<string, { barrier: PendingConsequenceBarrier; due: boolean }>();
    const barrierBlock = new Map<string, UnresolvedReason>();
    const dueObjects = new Map<
      string,
      { typed: Typed<TemporalObject>; dueFor: StageKey; barrier: PendingConsequenceBarrier }
    >();
    for (const n of [...nodes]) {
      const barrier = n.declaration.pending_consequence_barrier;
      if (!barrier) continue;
      if (!this.#barrier) {
        barrierBlock.set(n.id, "PROVIDER_ABSENT");
        continue;
      }
      const dueId = barrier.reconciliation_object_id;
      const typed = this.object(dueId);
      // Idempotent re-engagement: a reconciliation whose every declared stage already committed under its
      // derived identity but whose object is still unresolved was interrupted before its transaction
      // committed. The envelope it consumed is now consumed, so the barrier would read "nothing pending";
      // yet the transaction that re-presents must still record — and adopt, never recompute — that
      // reconciliation. Identity, not a fresh evaluation, decides.
      // An object advances only inside a committed transaction, so version 1 is "never resolved": a
      // reconciliation object that already resolved is spent and is never selected again.
      const interrupted =
        typed !== undefined &&
        typed.fact.version === 1 &&
        typed.value.next_boundary === null &&
        compareTime(typed.value.last_resolved_basis, tb) === -1 &&
        typed.value.dependencies.every(
          (d) => this.#store.lookupReceipt(stageIntentId(d.stage)) !== null,
        );
      const ev = interrupted
        ? ({ due: true, envelope_ids: [] } as const)
        : this.#barrier.evaluate(barrier, tb, getFact);
      barrierOf.set(n.id, { barrier, due: ev.due });
      if (!ev.due) continue;
      const known = dueObjects.get(dueId);
      if (known) continue;
      if (
        !typed ||
        typed.value.next_boundary !== null ||
        typed.fact.version !== 1 ||
        objects.has(dueId) ||
        compareTime(typed.value.last_resolved_basis, tb) !== -1
      ) {
        // no next eligible reconciliation exists to make due: the consumer is not credited
        barrierBlock.set(n.id, "PREDECESSOR_ABSENT");
        continue;
      }
      dueObjects.set(dueId, { typed, dueFor: n.stage, barrier });
      for (const d of typed.value.dependencies) {
        const id = stageId(d.stage);
        if (seenStage.has(id))
          return failure("OBJECT_INVALID", "a stage is declared by two engaged objects", {
            stage: d.stage,
          });
        seenStage.add(id);
        nodes.push({
          id,
          stage: d.stage,
          declaration: d,
          objectKey: temporalObjectKey(dueId),
          object: typed.value,
          provider: this.#providers.find(
            d.stage.owner_operation.owner,
            d.stage.owner_operation.operation,
          ),
          closeGroups: new Map(),
        });
      }
    }

    // 2. index the transient graph by stage identity; classify every read as NOW or named CLOSE.
    const producedBy = new Map<string, Node>();
    for (const n of nodes) for (const k of n.declaration.produces) producedBy.set(k, n);
    const edges: GraphEdge[] = [];
    const pre = new Map<string, UnresolvedReason>(barrierBlock);
    const block = (n: Node, reason: UnresolvedReason) => {
      if (!pre.has(n.id)) pre.set(n.id, reason);
    };
    for (const n of nodes) {
      if (!n.provider) block(n, "PROVIDER_ABSENT");
      for (const r of n.declaration.reads) {
        const producer = producedBy.get(r.source.fact_key);
        if (producer) {
          if (producer.declaration.stage.owner_operation.owner !== r.source.owner)
            block(n, "SOURCE_OWNER_MISMATCH");
          if (r.mode === "AS-OF-DECLARED-CLOSE") {
            // The Close Basis must be the one the PRODUCER declares: a horizon or slice token cannot stand in.
            const declared = producer.declaration.declares_close;
            if (
              !declared ||
              declared.name !== r.close_basis.name ||
              !canonicalEqual(r.close_basis.producer, producer.stage.owner_operation)
            ) {
              block(n, "CLOSE_BASIS_UNDECLARED");
            }
            n.closeGroups.set(r.source.fact_key, stageGroupId(producer.stage));
          }
          edges.push({
            from: producer.id,
            to: n.id,
            mode: r.mode === "AS-OF-NOW" ? "NOW" : "CLOSE",
          });
        } else if (r.mode === "AS-OF-DECLARED-CLOSE") {
          // No engaged producer. Lawful only for a barrier consumer whose barrier found nothing due: it
          // reads the LATEST committed close, if the Population adapter vouches that the fact is a
          // stamped close of exactly the named basis for the engaged scope. A missing or stale close is
          // never read as though it were current.
          const b = barrierOf.get(n.id);
          const fact = b && !b.due ? this.#store.getFact(r.source.fact_key) : undefined;
          if (
            !b ||
            b.due ||
            !canonicalEqual(r.close_basis, b.barrier.close_basis) ||
            !fact ||
            fact.owner !== r.source.owner ||
            !this.#barrier!.closeSourceLawful(b.barrier, fact, getFact)
          ) {
            block(n, "PREDECESSOR_ABSENT");
          } else {
            n.closeGroups.set(r.source.fact_key, fact.provenance.group_id);
          }
        } else {
          const fact = this.#store.getFact(r.source.fact_key);
          if (!fact) block(n, "SOURCE_ABSENT");
          else if (fact.owner !== r.source.owner) block(n, "SOURCE_OWNER_MISMATCH");
        }
      }
    }
    const analysis = analyzeStageGraph(nodes, edges, pre);

    // 3. resolve in dependency order; incomparable work is independent, and a blocked component does
    // not stop independent components.
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const done = new Set<string>();
    const dead = new Map<string, UnresolvedReason>(analysis.blocked);
    for (const id of analysis.order) {
      const n = byId.get(id)!;
      if (edges.some((e) => e.to === id && dead.has(e.from))) {
        dead.set(id, "PREDECESSOR_BLOCKED");
        continue;
      }
      const r = await this.#resolveStage(ctx, n, tb);
      if (!r.ok) return r;
      if (r.value === "RESOLVED") done.add(id);
      else dead.set(id, r.value);
    }
    for (const n of nodes) {
      const reason = dead.get(n.id);
      if (reason) ctx.unresolved.push({ stage: n.stage, reason });
    }

    // 4. every object whose due boundary was selected is causally engaged (RC-05). It is RETIRED only
    // when every stage it declared is committed; otherwise it stays due, untouched, and is recorded as
    // STILL_ACTIVE.
    for (const e of instant) {
      const typed = objects.get(e.object_id)!;
      const retired = nodes
        .filter((n) => n.objectKey === temporalObjectKey(e.object_id))
        .every((n) => done.has(n.id));
      ctx.engagedAll.push({ typed, entry: e, retired });
      if (retired) ctx.resolved.push({ typed, entry: e });
    }
    // PCB-01 due reconciliations are engaged too: reconciled only when every declared stage committed.
    for (const [dueId, { typed, dueFor, barrier }] of dueObjects) {
      const resolved = nodes
        .filter((n) => n.objectKey === temporalObjectKey(dueId))
        .every((n) => done.has(n.id));
      ctx.dueEngaged.push({ typed, dueFor, resolved, at: tb, barrier });
    }
    return ok(undefined);
  }

  /** Resolves one stage; returns RESOLVED, or the reason it is unresolved. Store-fatal errors propagate. */
  async #resolveStage(
    ctx: Run,
    node: Node,
    tb: CanonicalTime,
  ): Promise<Result<"RESOLVED" | UnresolvedReason, TemporalErrorCode>> {
    const intentId = stageIntentId(node.stage);

    // A committed stage is never recreated, recomputed or re-published: adopt it from the journal.
    const receipt = this.#store.lookupReceipt(intentId);
    if (receipt) {
      const record = this.#adopt(node, receipt);
      if (!record.ok) return record;
      ctx.stages.push(record.value);
      ctx.adopted.push(node.stage);
      pushRule(ctx, this.#store.committedGroup(intentId)!.rule);
      return ok("RESOLVED");
    }

    // Stage (transient), let an observer see it, and recompute IN PLACE under the same StageKey if an
    // unresolved source changed before commit. A recompute is never a sibling stage: identity does
    // not involve the source version.
    let staged: Staged;
    for (;;) {
      const s = this.#stage(ctx, node, tb);
      if (s.kind === "mismatch") return { ok: false, error: s.error };
      if (s.kind === "unresolved") return ok(s.reason);
      // F-014B §6 step 1: the transaction is opened durably BEFORE its first owner stage commits, and the stage
      // depends on that authority (the group that committed it).
      const authorized = await this.#authorize(ctx, s.staged);
      if (!authorized.ok) return authorized;
      staged = authorized.value;
      await ctx.options.afterStaged?.(node.stage);
      if (!this.#stale(staged)) break;
      ctx.recomputed.push(node.stage);
    }

    const development = ctx.options.preparedDevelopment;
    const committed =
      development && canonicalEqual(development.plan.declaration.stage, node.stage)
        ? await development.commit(staged.group)
        : await this.#store.commit(staged.group);
    if (!committed.ok) {
      if (isStoreFatal(committed.error.code)) return committed;
      // T-ACT2-R1: a technical custody refusal is not an owner rejection. It surfaces as itself, ahead of the generic VALIDATION_REJECTED
      // and the partial-seal path: nothing was published or credited, and the stage is neither an unresolved dependent nor a rejection.
      if (committed.error.code === "CUSTODY_HELD") return committed;
      // IM-11 rejected the group: nothing was published or credited; dependents wait, independents proceed.
      ctx.rejections.push({ stage: node.stage, code: committed.error.code });
      return ok("VALIDATION_REJECTED");
    }
    ctx.stages.push(this.#record(node.stage, staged.group, staged.reads, committed.value.receipt));
    pushRule(ctx, staged.group.rule);
    return ok("RESOLVED");
  }

  /** Builds the staged group for a stage against the CURRENT committed state. Pure apart from reads. */
  #stage(ctx: Run, node: Node, tb: CanonicalTime): StageAttempt {
    const unresolved = (reason: UnresolvedReason): StageAttempt => ({ kind: "unresolved", reason });
    const provider = node.provider!;
    const reads: ResolvedRead[] = [];
    const inputs = new Map<string, number>();
    for (const r of node.declaration.reads) {
      const fact = this.#store.getFact(r.source.fact_key);
      if (!fact) return unresolved("SOURCE_ABSENT");
      if (
        (fact.value as { operation?: unknown } | null)?.operation ===
          REFEREE_OP_PC_COLLECTION_EXECUTION &&
        (node.stage.owner_operation.operation !==
          PC_OPERATION_PUBLISH_CAPABILITY_DEVELOPMENT_CLOSE ||
          !ctx.nativeClose?.development ||
          !canonicalEqual(node.stage, ctx.nativeClose.declaration.stage))
      )
        return unresolved("SOURCE_INVALID");
      if (fact.owner !== r.source.owner) return unresolved("SOURCE_OWNER_MISMATCH");
      if (r.mode === "AS-OF-DECLARED-CLOSE") {
        // AS-OF-DECLARED-CLOSE reads the named producer close itself, not whatever came after it.
        if (fact.provenance.group_id !== node.closeGroups.get(r.source.fact_key)) {
          return unresolved("CLOSE_SOURCE_ADVANCED");
        }
      }
      reads.push({
        read: {
          ...r,
          source_basis: { version: fact.version, committed_by: fact.provenance.group_id },
        } as TemporalRead,
        fact,
      });
      inputs.set(r.source.fact_key, fact.version);
      for (const inv of r.invalidators)
        inputs.set(inv.fact_key, this.#store.getFact(inv.fact_key)?.version ?? 0);
    }
    const from = node.object.last_resolved_basis;
    const elapsed = exactElapsed(from, tb, ctx.slices);
    // The owner's own prior state of what it produces: not a read of another stage, so no self-edge. Its
    // version is an input like any other: if it moved before commit the stage is recomputed in place.
    const prior = new Map<string, OwnerFact>();
    for (const key of node.declaration.produces) {
      const f = this.#store.getFact(key);
      if (f) prior.set(key, f);
      inputs.set(key, f?.version ?? 0);
    }
    let writes: readonly StageWrite[];
    try {
      writes = provider.compute({
        stage: node.stage,
        produces: node.declaration.produces,
        span: { from, to: tb, elapsed },
        reads,
        prior,
      });
    } catch (e) {
      // The owner operation cannot lawfully produce a result at this basis (e.g. mixed-time inputs): fail
      // closed and publish nothing.
      if (e instanceof StageUnresolvedError) return unresolved(e.reason);
      // An owner adapter that throws has published nothing; the stage is not credited and the
      // transaction fails closed rather than committing a partial consequence.
      return {
        kind: "mismatch",
        error: failure("PROVIDER_FAILED", "the owner operation failed", { cause: String(e) }).error,
      };
    }
    const produced = [...node.declaration.produces].sort();
    if (!canonicalEqual(writes.map((w) => w.key).sort(), produced)) {
      return {
        kind: "mismatch",
        error: failure(
          "STAGE_OUTPUT_MISMATCH",
          "an owner operation must write exactly the facts its declaration produces",
          {
            stage: node.stage,
          },
        ).error,
      };
    }
    const group: CommitGroup = {
      campaign_id: this.#store.head().campaign_id,
      group_id: stageGroupId(node.stage),
      intent_id: stageIntentId(node.stage),
      owner: provider.owner,
      facet: provider.facet,
      cause: transactionCause(ctx.req.transaction_id),
      rule: provider.rule,
      authority: { ...CANON_WRITE_AUTHORITY },
      // One entry per declared read, in declared order: `reads[i]` pins the version read and
      // `depends_on[i]` the group that committed it, so the evidence can be rebuilt from the journal.
      reads: reads.map((r) => ({ key: r.fact.key, version: r.fact.version })),
      depends_on: reads.map((r) => r.fact.provenance.group_id),
      writes: writes.map((w) => ({
        key: w.key,
        owner: provider.owner,
        facet: provider.facet,
        value: w.value,
        unit: w.unit,
        basis: w.basis,
        secrecy: w.secrecy,
        expected_version: this.#store.getFact(w.key)?.version ?? 0,
      })),
    };
    return { kind: "staged", staged: { group, reads: reads.map((r) => r.read), inputs } };
  }

  /** True when any source a staged stage read, or declared as an invalidator, is no longer at that version. */
  #stale(staged: Staged): boolean {
    for (const [key, version] of staged.inputs) {
      if ((this.#store.getFact(key)?.version ?? 0) !== version) return true;
    }
    return false;
  }

  #record(
    stage: StageKey,
    group: CommitGroup,
    reads: readonly TemporalRead[],
    receipt: CommitReceipt,
  ): StageRecord {
    return {
      stage,
      reads: [...reads],
      group_id: group.group_id,
      intent_id: group.intent_id,
      revision: receipt.revision,
      group_sha256: receipt.group_sha256,
      writes: group.writes.map((w) => ({ key: w.key, version: w.expected_version + 1 })),
      validation: { invariants: receipt.invariants.map((i) => i.name) },
    };
  }

  /**
   * Rebuilds a committed stage's evidence from the journal (IM-12 cold-history lookup). A committed stage is adopted
   * by identity — whether it was committed by an earlier attempt of THIS transaction or by an earlier transaction
   * that stopped with it — but only if it was genuinely authorized: it depends, last, on the durable authority of a
   * transaction the kernel opened before it. Owner admission already required that when the stage committed.
   */
  #adopt(node: Node, receipt: CommitReceipt): Result<StageRecord, TemporalErrorCode> {
    const group = this.#store.committedGroup(receipt.intent_id);
    const decl = node.declaration.reads;
    // declared reads in declared order; dependencies in declared order, then the stage's transaction authority
    if (
      !group ||
      group.group_id !== stageGroupId(node.stage) ||
      group.reads.length !== decl.length ||
      group.depends_on.length !== decl.length + 1 ||
      decl.some((d, i) => group.reads[i]!.key !== d.source.fact_key)
    ) {
      return failure("OBJECT_INVALID", "a committed stage does not match its declaration", {
        stage: node.stage,
      });
    }
    const authGroup = group.depends_on[decl.length]!;
    const prefix = "transaction-authority-group:";
    const authFact = authGroup.startsWith(prefix)
      ? this.#store.getFact(temporalTransactionAuthorityKey(authGroup.slice(prefix.length)))
      : undefined;
    if (!authFact || authFact.provenance.group_id !== authGroup) {
      return failure(
        "OBJECT_INVALID",
        "a committed stage was not authorized by an opened transaction",
        {
          stage: node.stage,
        },
      );
    }
    const reads = decl.map(
      (d, i) =>
        ({
          ...d,
          source_basis: { version: group.reads[i]!.version, committed_by: group.depends_on[i]! },
        }) as TemporalRead,
    );
    return ok(this.#record(node.stage, group, reads, receipt));
  }

  /** What this request opens: exactly the RC-05 opening fields the kernel already owns. */
  #authorityValue(ctx: Run): TransactionAuthority {
    const { req, stateTyped, t0 } = ctx;
    return {
      transaction_id: req.transaction_id,
      cause: req.cause,
      trigger: req.trigger,
      continues: req.continues,
      opening: { basis_time: t0, state_version: stateTyped.fact.version },
      requested: req.requested,
      context: req.context,
      publication: req.publication,
      ...(ctx.nativeClose ? { native_pc_close: ctx.nativeClose } : {}),
    };
  }

  /**
   * Opens the transaction durably (once per call, by identity): one sealed kernel fact, committed through the same
   * store and so idempotent and recoverable like every other group. Re-presenting the same request after a crash
   * reaches the existing receipt; the same identity under a different request is a conflict, never a second opening.
   */
  async #openAuthority(ctx: Run): Promise<Result<OwnerFact, TemporalErrorCode>> {
    if (ctx.authority.current) return ok(ctx.authority.current);
    const { req, stateTyped } = ctx;
    const id = req.transaction_id;
    const key = temporalTransactionAuthorityKey(id);
    const group = this.#kernelGroup(
      {
        group_id: transactionAuthorityGroupId(id),
        intent_id: transactionAuthorityIntentId(id),
        cause: transactionCause(id),
        basis: req.publication.basis,
        secrecy: req.publication.secrecy,
      },
      [{ key, value: this.#authorityValue(ctx), expected_version: 0 }],
      {
        reads: [
          { key: TEMPORAL_STATE_KEY, version: stateTyped.fact.version },
          ...(ctx.options.stationaryBasis?.reads ?? []),
        ],
        depends_on: [
          stateTyped.fact.provenance.group_id,
          ...(ctx.options.stationaryBasis?.depends_on ?? []),
        ],
      },
    );
    const committed = await this.#store.commit(group);
    if (!committed.ok) {
      if (isStoreFatal(committed.error.code)) return committed;
      return failure(
        "TRANSACTION_CONFLICT",
        "this transaction identity was opened under a different request",
        { transaction_id: id, code: committed.error.code },
      );
    }
    const fact = this.#store.getFact(key)!;
    ctx.authority.current = fact;
    return ok(fact);
  }

  /**
   * Attaches the transaction's durable authority to a staged group as its last group dependency (the group that
   * committed it). The reads stay exactly the declared reads: owners stamp and re-derive from those.
   */
  async #authorize(ctx: Run, staged: Staged): Promise<Result<Staged, TemporalErrorCode>> {
    const opened = await this.#openAuthority(ctx);
    if (!opened.ok) return opened;
    const auth = opened.value;
    return ok({
      ...staged,
      group: {
        ...staged.group,
        depends_on: [...staged.group.depends_on, auth.provenance.group_id],
      },
    });
  }

  // -- commit of the transaction ----------------------------------------------------------------

  async #commitTransaction(
    ctx: Run,
    stop: CanonicalTime,
    stopReason: ResolutionTransaction["outcome"]["stop_reason"],
  ): Promise<Result<TransactionOutcome, TemporalErrorCode>> {
    const { req, stateTyped, t0 } = ctx;
    const target = req.requested.target;
    const remainder = target && timeBefore(stop, target) ? { from: stop, to: target } : null;
    const unresolved = dedupe(ctx.unresolved);
    const resolved = [...ctx.resolved].sort((a, b) =>
      a.entry.object_id < b.entry.object_id ? -1 : 1,
    );

    const plan = ctx.nativeClose;
    if (plan) {
      const archived = this.#store.committedGroup(stageIntentId(plan.declaration.stage));
      const carried = archived?.cause === transactionCause(req.transaction_id);
      const physical =
        stopReason === "TARGET_REACHED" &&
        remainder === null &&
        unresolved.length === 0 &&
        req.continues === null &&
        nativePhysicalCommits(plan, req.transaction_id, (id) =>
          addressedStoreGroup(this.#store, id),
        );
      const object =
        physical &&
        resolved.find(
          (entry) =>
            timeEquals(entry.entry.at, stop) &&
            plan.physical_stages.every((stage) =>
              entry.typed.value.dependencies.some((declaration) =>
                canonicalEqual(stage, declaration.stage),
              ),
            ),
        );
      // An earlier draft could open an optional stage without retained qualification.
      // Preserve any stage it actually committed. Withhold an uncommitted optional stage
      // that lacks current provenance and let the three physical owner commits seal.
      const currentInitial =
        plan.development || carried
          ? undefined
          : declareNativeInitialClose({ get: (key) => this.#store.getFact(key) }, req);
      const initialAuthorized =
        carried || (currentInitial !== undefined && canonicalEqual(plan, currentInitial));
      const provider = plan.development
        ? ctx.options.preparedDevelopment?.provider
        : initialAuthorized
          ? this.#providers.find(
              plan.declaration.stage.owner_operation.owner,
              plan.declaration.stage.owner_operation.operation,
            )
          : undefined;
      const groupIds = physical && physical.map((commit) => commit.group.group_id);
      const interacts = ctx.stages.some(
        (stage) =>
          stage.writes.some((w) => plan.declaration.produces.includes(w.key)) ||
          stage.reads.some((r) => plan.declaration.produces.includes(r.source.fact_key)),
      );
      if (
        object &&
        (provider || carried) &&
        groupIds &&
        groupIds.every((id) => ctx.stages.some((stage) => stage.group_id === id)) &&
        !interacts
      ) {
        const stages = [...plan.physical_stages, plan.declaration.stage];
        const ids = stages.map(stageId);
        const graph = analyzeStageGraph(
          stages.map((stage) => ({ id: stageId(stage), stage })),
          [
            { from: ids[0]!, to: ids[1]!, mode: "NOW" },
            { from: ids[1]!, to: ids[2]!, mode: "NOW" },
            { from: ids[2]!, to: ids[3]!, mode: "NOW" },
          ],
        );
        if (graph.blocked.size === 0 && new Set(ids).size === ids.length) {
          const close = await this.#resolveStage(
            ctx,
            {
              id: ids[3]!,
              stage: plan.declaration.stage,
              declaration: plan.declaration,
              objectKey: object.typed.fact.key,
              object: object.typed.value,
              provider,
              closeGroups: new Map(),
            },
            stop,
          );
          if (!close.ok) return close;
        }
      }
      if (carried && !ctx.stages.some((s) => s.group_id === archived.group_id))
        return failure("OBJECT_INVALID", "an original native capability stage needs its own seal");
    }

    // PCB-01: the retained evidence of every reconciled due object, derived from what its COMMITTED
    // stage group wrote (the journal is the single source), so admission and load can re-derive it.
    const evidenceOf = new Map<string, Pcb01Evidence>();
    for (const d of ctx.dueEngaged) {
      if (!d.resolved) continue;
      const closeDecl = d.typed.value.dependencies.find(
        (x) =>
          x.declares_close?.name === d.barrier.close_basis.name &&
          x.stage.owner_operation.owner === d.barrier.close_basis.producer.owner &&
          x.stage.owner_operation.operation === d.barrier.close_basis.producer.operation,
      );
      const rec = closeDecl && ctx.stages.find((s) => canonicalEqual(s.stage, closeDecl.stage));
      const group = rec ? this.#store.committedGroup(rec.intent_id) : null;
      const writes = new Map((group?.writes ?? []).map((w) => [w.key, w.value]));
      const ev = this.#barrier?.evidence(d.barrier, d.at, (k) => writes.get(k));
      if (!ev) {
        return failure(
          "OBJECT_INVALID",
          "a due reconciliation is recorded only when its committed stage supports a PCB-01 trigger",
          { object_id: d.typed.value.object_id },
        );
      }
      evidenceOf.set(d.typed.value.object_id, ev);
    }
    const transaction: ResolutionTransaction = {
      transaction_id: req.transaction_id,
      cause: req.cause,
      trigger: req.trigger,
      continues: req.continues,
      opening: { basis_time: t0, state_version: stateTyped.fact.version },
      requested: req.requested,
      context: req.context,
      engaged: [
        ...ctx.engagedAll.map((r) => ({
          id: r.entry.object_id,
          e: r.retired
            ? {
                boundary: "RETIRED" as const,
                object_id: r.entry.object_id,
                fact_key: temporalObjectKey(r.entry.object_id),
                version_before: r.typed.fact.version,
                version_after: r.typed.fact.version + 1,
              }
            : {
                boundary: "STILL_ACTIVE" as const,
                object_id: r.entry.object_id,
                fact_key: temporalObjectKey(r.entry.object_id),
                version_before: r.typed.fact.version,
              },
        })),
        ...ctx.dueEngaged.map((d) => {
          const base = {
            object_id: d.typed.value.object_id,
            fact_key: temporalObjectKey(d.typed.value.object_id),
            version_before: d.typed.fact.version,
            due_for: d.dueFor,
            trigger: "PCB-01" as const,
          };
          return {
            id: d.typed.value.object_id,
            e: d.resolved
              ? {
                  boundary: "DUE_RECONCILED" as const,
                  ...base,
                  version_after: d.typed.fact.version + 1,
                  evidence: evidenceOf.get(d.typed.value.object_id)!,
                }
              : { boundary: "DUE_UNRESOLVED" as const, ...base },
          };
        }),
      ]
        .sort((a, b) => (a.id < b.id ? -1 : 1))
        .map((x) => x.e),
      boundaries_crossed: resolved.map((r) => ({
        object_id: r.entry.object_id,
        boundary_id: r.entry.boundary_id,
        at: r.entry.at,
      })),
      stages: ctx.stages,
      rule_versions: ctx.ruleVersions,
      outcome: {
        actual_stop: stop,
        stop_reason: stopReason,
        remainder,
        unresolved_dependents: unresolved,
      },
    };
    const checked = ResolutionTransactionSchema.safeParse(transaction);
    if (!checked.success) {
      return failure(
        "INPUT_INVALID",
        "the resolved transaction is not a valid ResolutionTransaction",
        { issues: issues(checked.error) },
      );
    }

    const nextState: TemporalState = {
      canonical_time: stop,
      last_transaction: req.transaction_id,
      continuation:
        remainder || unresolved.length > 0
          ? {
              from_transaction: req.transaction_id,
              toward: remainder ? remainder.to : null,
              unresolved_dependents: unresolved,
            }
          : null,
    };
    const writes: KernelWrite[] = [
      { key: temporalTransactionKey(req.transaction_id), value: checked.data, expected_version: 0 },
      { key: TEMPORAL_STATE_KEY, value: nextState, expected_version: stateTyped.fact.version },
    ];
    for (const r of resolved) {
      writes.push({
        key: temporalObjectKey(r.entry.object_id),
        value: {
          ...r.typed.value,
          last_resolved_basis: r.entry.at,
          next_boundary: null,
        },
        expected_version: r.typed.fact.version,
      });
    }
    for (const d of ctx.dueEngaged) {
      if (!d.resolved) continue;
      // PCB-01: only the resolved basis moves, to the consumer's boundary instant. No index change.
      writes.push({
        key: temporalObjectKey(d.typed.value.object_id),
        value: { ...d.typed.value, last_resolved_basis: d.at },
        expected_version: d.typed.fact.version,
      });
    }
    if (resolved.length > 0) {
      const engagedIds = new Set(resolved.map((r) => r.entry.object_id));
      const indexFact = this.#store.getFact(TEMPORAL_BOUNDARY_INDEX_KEY)!;
      writes.push({
        key: TEMPORAL_BOUNDARY_INDEX_KEY,
        value: {
          entries: this.boundaryIndex().entries.filter((e) => !engagedIds.has(e.object_id)),
        },
        expected_version: indexFact.version,
      });
    }
    // The sealed record pins the transaction's own durable authority (F-014B §6 step 1; RC-05). Normally it was opened
    // before its first owner stage; a transaction that only adopts stages an earlier transaction committed opens it
    // here, so every transaction that cites stages is itself genuinely opened and sealed against what it opened.
    let auth: OwnerFact | undefined;
    if (ctx.stages.length > 0) {
      const opened = await this.#openAuthority(ctx);
      if (!opened.ok) return opened;
      auth = opened.value;
    }
    const group = this.#kernelGroup(
      {
        group_id: transactionGroupId(req.transaction_id),
        intent_id: transactionIntentId(req.transaction_id),
        cause: transactionCause(req.transaction_id),
        basis: req.publication.basis,
        secrecy: req.publication.secrecy,
      },
      writes,
      {
        reads: [
          { key: TEMPORAL_STATE_KEY, version: stateTyped.fact.version },
          ...(auth ? [{ key: auth.key, version: auth.version }] : []),
          // T-ACT2-R1: a stage-free ordinary stationary scope opens nothing durable, so its one atomic seal carries the exact basis its bound PC
          // was judged stationary from, adjoining the clock prerequisite exactly as the opening does for a stage-bearing scope
          ...(auth ? [] : (ctx.options.stationaryBasis?.reads ?? [])),
        ],
        depends_on: [
          stateTyped.fact.provenance.group_id,
          ...(auth ? [auth.provenance.group_id] : []),
          ...ctx.stages.map((s) => s.group_id),
          ...(auth ? [] : (ctx.options.stationaryBasis?.depends_on ?? [])),
        ],
      },
    );
    const committed = await this.#store.commit(group);
    if (!committed.ok) return committed;
    if (
      req.trigger.kind === PC_COLLECTION_FINISH_TRIGGER &&
      ctx.options.nativeCollectionPc !== undefined &&
      !committed.value.replayed &&
      ctx.adopted.length === 0
    )
      recognizeNativeCollectionFinish(this.#store, committed.value.receipt);
    return ok({
      transaction: checked.data,
      replayed: committed.value.replayed,
      receipt: committed.value.receipt,
      recomputed_in_place: ctx.recomputed,
      adopted: ctx.adopted,
      rejections: ctx.rejections,
    });
  }

  #replay(
    req: ResolutionRequest,
    existing: Typed<ResolutionTransaction>,
  ): Result<TransactionOutcome, TemporalErrorCode> {
    const t = existing.value;
    const same =
      t.cause === req.cause &&
      canonicalEqual(t.trigger, req.trigger) &&
      t.continues === req.continues &&
      canonicalEqual(t.requested, req.requested) &&
      canonicalEqual(t.context, req.context) &&
      this.#publicationMatches(req, existing);
    if (!same) {
      return failure(
        "TRANSACTION_CONFLICT",
        "this transaction identity already committed with different content",
        {
          transaction_id: req.transaction_id,
        },
      );
    }
    const receipt = this.#store.lookupReceipt(transactionIntentId(req.transaction_id));
    if (!receipt)
      return failure("OBJECT_INVALID", "a committed transaction has no receipt", {
        transaction_id: req.transaction_id,
      });
    return ok({
      transaction: t,
      replayed: true,
      receipt,
      recomputed_in_place: [],
      adopted: [],
      rejections: [],
    });
  }

  /**
   * The immutable publication metadata (RC-02 `basis`, `secrecy`) of a committed transaction is part
   * of its identity: it is compared with the authoritative committed fact and with the journaled
   * group, never with the caller's claim alone.
   */
  #publicationMatches(req: ResolutionRequest, existing: Typed<ResolutionTransaction>): boolean {
    const { basis, secrecy } = req.publication;
    if (existing.fact.basis !== basis || existing.fact.secrecy !== secrecy) return false;
    const group = this.#store.committedGroup(transactionIntentId(req.transaction_id));
    return group !== null && group.writes.every((w) => w.basis === basis && w.secrecy === secrecy);
  }

  // -- kernel group assembly --------------------------------------------------------------------

  #kernelGroup(
    p: Publication,
    writes: readonly KernelWrite[],
    extra: {
      reads?: CommitGroup["reads"];
      depends_on?: readonly string[];
      rule?: SourceRef;
    } = {},
  ): CommitGroup {
    const kind = factKind("temporal_state");
    return {
      campaign_id: this.#store.head().campaign_id,
      group_id: p.group_id,
      intent_id: p.intent_id,
      owner: kind.owner,
      facet: kind.facet,
      cause: p.cause,
      rule: extra.rule ?? kind.rule,
      authority: { ...CANON_WRITE_AUTHORITY },
      reads: [...(extra.reads ?? [])],
      depends_on: [...new Set(extra.depends_on ?? [])],
      writes: writes.map((w) => ({
        key: w.key,
        owner: kind.owner,
        facet: kind.facet,
        value: w.value as CommitGroup["writes"][number]["value"],
        unit: null,
        basis: p.basis,
        secrecy: p.secrecy,
        expected_version: w.expected_version,
      })),
    };
  }
}

interface KernelWrite {
  readonly key: string;
  readonly value: unknown;
  readonly expected_version: number;
}

/** Per-transaction working set. Transient: none of it outlives the call except what the kernel group commits. */
interface Run {
  readonly nativeClose: NativeCollectionCloseDeclaration | undefined;
  readonly req: ResolutionRequest;
  readonly stateTyped: Typed<TemporalState>;
  readonly t0: CanonicalTime;
  readonly slices: readonly CanonicalTime[];
  readonly options: AdvanceOptions;
  readonly stages: StageRecord[];
  readonly ruleVersions: SourceRef[];
  readonly unresolved: UnresolvedDependent[];
  /** objects whose boundary was retired (the only ones ever mutated) */
  readonly resolved: { typed: Typed<TemporalObject>; entry: BoundaryIndex["entries"][number] }[];
  /** every causally engaged object, retired or still active */
  readonly engagedAll: {
    typed: Typed<TemporalObject>;
    entry: BoundaryIndex["entries"][number];
    retired: boolean;
  }[];
  /** PCB-01 due reconciliation objects engaged by a consumer's declared barrier */
  readonly dueEngaged: {
    typed: Typed<TemporalObject>;
    dueFor: StageKey;
    resolved: boolean;
    at: CanonicalTime;
    barrier: PendingConsequenceBarrier;
  }[];
  readonly recomputed: StageKey[];
  readonly adopted: StageKey[];
  readonly rejections: { stage: StageKey; code: string }[];
  /** the transaction's durable authority, once opened (or found already opened) */
  readonly authority: { current: OwnerFact | undefined };
}

const kernelRule = (): SourceRef => factKind("temporal_state").rule;

function pushRule(ctx: Run, rule: SourceRef): void {
  if (!ctx.ruleVersions.some((r) => canonicalEqual(r, rule))) ctx.ruleVersions.push(rule);
}

const entryOrder = (
  a: { at: CanonicalTime; object_id: string },
  b: { at: CanonicalTime; object_id: string },
): number =>
  a.at.value !== b.at.value
    ? a.at.value - b.at.value
    : a.object_id < b.object_id
      ? -1
      : a.object_id > b.object_id
        ? 1
        : 0;

function groupByInstant(entries: BoundaryIndex["entries"]): BoundaryIndex["entries"][] {
  const out: BoundaryIndex["entries"][] = [];
  for (const e of entries) {
    const last = out[out.length - 1];
    if (last && timeEquals(last[0]!.at, e.at)) last.push(e);
    else out.push([e]);
  }
  return out;
}

const dedupe = (list: readonly UnresolvedDependent[]): UnresolvedDependent[] => {
  const seen = new Set<string>();
  return list.filter((u) => {
    const k = stageId(u.stage);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};
