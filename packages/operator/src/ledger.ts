import { createHash } from "node:crypto";
import { join } from "node:path";
import { z } from "zod";
import {
  CanonicalTimeSchema,
  CommitPinSchema,
  EntityId,
  Id,
  PcCollectionCessationInputSchema,
  PcCollectionCommitInputSchema,
  PcMovementCommitInputSchema,
  PublicationSchema,
  ResolutionRequestSchema,
  Sha256,
  fail,
  ok,
  type Result,
} from "@immortalis/contracts";
import { nodeFs, type FsOps } from "@immortalis/engine";

/**
 * The trusted side's retained confirmed intents.
 *
 * Each player choice the operator confirms is written here, durably, BEFORE the owner path is invoked, so that an ambiguous
 * reply, a lost reply or a crash can be reconciled across processes by the original identity — the exact choice, delivery
 * boundary, transaction identity and provenance that were confirmed — and never by a new one. It is the trusted side's memory of
 * what was confirmed, nothing else: it is not canon, holds no world fact, outcome or knowledge, and is never consulted as
 * authority (the owners and the Temporal kernel re-judge every fact on every invocation, and a retained status is checked
 * against canonical state before it is believed). One file per campaign, in an owner-only directory outside the package, which
 * the package's own residue reporting therefore never sees.
 *
 *   CONFIRMED  the operator confirmed it and it was presented; its outcome is not (yet) known to be committed
 *   COMMITTED  the gateway reported it committed (a transaction status, not an arrival)
 */

export const LEDGER_FORMAT = "immortalis-operator-intents";
export const LEDGER_FORMAT_VERSION = 1;
/**
 * Version 2 (Initial Locality Bootstrap v0.9): the SAME intent kinds and fields, plus `dispatch_ref: Id | null` on COLLECTION intents
 * ONLY (null for a direct command), with at most one COLLECTION intent per non-null dispatch_ref enforced inside the one atomic record.
 * Only a FRESH v0.9 workflow initialises it, before its setup commands run. The version-1 reader and writer are untouched and exact:
 * a version-1 reader refuses a version-2 file and the reverse (no read-either, no automatic migration, no downgrade).
 */
export const LEDGER_FORMAT_VERSION_2 = 2;
export type LedgerVersion = typeof LEDGER_FORMAT_VERSION | typeof LEDGER_FORMAT_VERSION_2;

const Status = z.enum(["CONFIRMED", "COMMITTED"]);
export type IntentStatus = z.infer<typeof Status>;

const Material = PublicationSchema.pick({ cause: true, basis: true, secrecy: true });

const RelocationIntentSchema = z.strictObject({
  kind: z.literal("RELOCATION"),
  seq: z.number().int().positive(),
  intent_id: Id,
  status: Status,
  pc_id: EntityId,
  choice: PcMovementCommitInputSchema,
  delivery_at: CanonicalTimeSchema,
  publication: Material,
});
export type RelocationIntent = z.infer<typeof RelocationIntentSchema>;

/** A5-T: one player request to set off to the earned place, retained with everything its cause fingerprints (brief T6). */
const TravelIntentSchema = z.strictObject({
  kind: z.literal("TRAVEL"),
  seq: z.number().int().positive(),
  intent_id: Id,
  status: Status,
  campaign_id: Id,
  pc_id: EntityId,
  words: z.string().min(1).max(240),
  request_id: Id,
  question: z.strictObject({
    task_id: Sha256,
    classification: z.strictObject({ fact_key: Id, version: z.number().int().positive() }),
  }),
  answer: z.strictObject({ verdict: z.literal("MATCH"), reason: z.string().min(1).max(2000) }),
  host: z.strictObject({ host_id: z.string().min(1), claimed_model: z.string().nullable() }),
  outcome: CommitPinSchema,
  choice: PcMovementCommitInputSchema,
  corridor_key: Id,
  publication: Material,
});
export type TravelIntent = z.infer<typeof TravelIntentSchema>;
export type NewTravelIntent = Omit<TravelIntent, "seq" | "status">;

const AdvanceTransaction = ResolutionRequestSchema.pick({
  transaction_id: true,
  cause: true,
  trigger: true,
  context: true,
  publication: true,
});

const AdvanceIntentSchema = z.strictObject({
  kind: z.literal("ADVANCE"),
  seq: z.number().int().positive(),
  intent_id: Id,
  status: Status,
  pc_id: EntityId,
  /** the request that asked for it, as a kept journey names its own; a console choice has none */
  request_id: Id.optional(),
  transaction: AdvanceTransaction,
});
export type AdvanceIntent = z.infer<typeof AdvanceIntentSchema>;

/**
 * The two NULL-PC OOC choices (no active character). They carry no `pc_id`: the campaign has none. The initial one retains the
 * exact target-only canonical time the operator chose; the resume retains the held lineage it was chosen against
 * (`from_transaction` is the earlier retained choice's own transaction, `target` the target that choice confirmed).
 */
const NullAdvanceIntentSchema = z.strictObject({
  kind: z.literal("NULL_ADVANCE"),
  seq: z.number().int().positive(),
  intent_id: Id,
  status: Status,
  target: CanonicalTimeSchema,
  transaction: AdvanceTransaction,
});
export type NullAdvanceIntent = z.infer<typeof NullAdvanceIntentSchema>;

const NullResumeIntentSchema = z.strictObject({
  kind: z.literal("NULL_RESUME"),
  seq: z.number().int().positive(),
  intent_id: Id,
  status: Status,
  held: z.strictObject({ from_transaction: EntityId, target: CanonicalTimeSchema }),
  transaction: AdvanceTransaction,
});
export type NullResumeIntent = z.infer<typeof NullResumeIntentSchema>;

/**
 * The two ACTIVE-PC target-only choices (a stationary PC). They carry the `pc_id` the choice was made for. The initial one
 * retains the exact target-only canonical time the operator chose; the resume retains the held lineage it was chosen against
 * (`from_transaction` is the earlier retained choice's own transaction, `target` the target that choice confirmed).
 */
const PcTargetAdvanceIntentSchema = z.strictObject({
  kind: z.literal("PC_TARGET_ADVANCE"),
  seq: z.number().int().positive(),
  intent_id: Id,
  status: Status,
  pc_id: EntityId,
  target: CanonicalTimeSchema,
  request_id: Id.optional(),
  transaction: AdvanceTransaction,
});
export type PcTargetAdvanceIntent = z.infer<typeof PcTargetAdvanceIntentSchema>;

const PcTargetResumeIntentSchema = z.strictObject({
  kind: z.literal("PC_TARGET_RESUME"),
  seq: z.number().int().positive(),
  intent_id: Id,
  status: Status,
  pc_id: EntityId,
  held: z.strictObject({ from_transaction: EntityId, target: CanonicalTimeSchema }),
  transaction: AdvanceTransaction,
});
export type PcTargetResumeIntent = z.infer<typeof PcTargetResumeIntentSchema>;

/**
 * CPAA-C1 v0.2 PROVISIONAL: the player's confirmed collection attempt. `choice` is exactly the `PcCollectionCommitInput` the operator
 * confirmed — including the immutable per-act identity minted by this trusted side BEFORE the first canonical write — together with the
 * PC's established mechanism and Production's Capability / Access basis it names. One retained intent per act identity.
 */
const CollectionIntentFields = {
  kind: z.literal("COLLECTION"),
  seq: z.number().int().positive(),
  intent_id: Id,
  status: Status,
  pc_id: EntityId,
  choice: PcCollectionCommitInputSchema,
  mechanism_id: EntityId,
  basis_id: EntityId,
  publication: Material,
} as const;
const CollectionIntentSchema = z.strictObject(CollectionIntentFields);
/** the version-2 collection intent: exactly the version-1 fields plus the trusted dispatch_ref (null for a direct command) */
const CollectionIntentSchemaV2 = z.strictObject({
  ...CollectionIntentFields,
  dispatch_ref: Id.nullable(),
});
/** `dispatch_ref` is present (string or null) in a version-2 ledger and ABSENT from a version-1 one */
export type CollectionIntent = z.infer<typeof CollectionIntentSchema> & {
  readonly dispatch_ref?: string | null;
};

/**
 * D-1 (PROVISIONAL, not adopted): the player's SEPARATELY confirmed request to cease the SAME in-flight collection. `choice` is exactly
 * the `PcCollectionCessationInput` the operator confirmed (the PC, the act of the collection, the authored authority). One retained
 * intent per act identity: a collection is ceased once.
 */
const CollectionCessationIntentSchema = z.strictObject({
  kind: z.literal("COLLECTION_CESSATION"),
  seq: z.number().int().positive(),
  intent_id: Id,
  status: Status,
  pc_id: EntityId,
  choice: PcCollectionCessationInputSchema,
  publication: Material,
});
export type CollectionCessationIntent = z.infer<typeof CollectionCessationIntentSchema>;

const isJourney = (i: { readonly kind: string }): boolean =>
  i.kind === "RELOCATION" || i.kind === "TRAVEL";

const intentSchemaFor = (collection: z.ZodType) =>
  z.discriminatedUnion("kind", [
    RelocationIntentSchema,
    TravelIntentSchema,
    AdvanceIntentSchema,
    NullAdvanceIntentSchema,
    NullResumeIntentSchema,
    PcTargetAdvanceIntentSchema,
    PcTargetResumeIntentSchema,
    collection as unknown as typeof CollectionIntentSchema,
    CollectionCessationIntentSchema,
  ]);
const IntentSchema = intentSchemaFor(CollectionIntentSchema);
const IntentSchemaV2 = intentSchemaFor(CollectionIntentSchemaV2);
export type Intent =
  Exclude<z.infer<typeof IntentSchema>, { kind: "COLLECTION" }> | CollectionIntent;
export type NullPcIntent = NullAdvanceIntent | NullResumeIntent;
export type PcTargetIntent = PcTargetAdvanceIntent | PcTargetResumeIntent;

const LedgerFileSchema = z.strictObject({
  format: z.literal(LEDGER_FORMAT),
  format_version: z.literal(LEDGER_FORMAT_VERSION),
  campaign_id: Id,
  operator_uid: z.number().int().nonnegative(),
  next_seq: z.number().int().positive(),
  intents: z.array(IntentSchema),
});
const LedgerFileSchemaV2 = z.strictObject({
  format: z.literal(LEDGER_FORMAT),
  format_version: z.literal(LEDGER_FORMAT_VERSION_2),
  campaign_id: Id,
  operator_uid: z.number().int().nonnegative(),
  next_seq: z.number().int().positive(),
  intents: z.array(IntentSchemaV2),
});
type LedgerFile = {
  readonly format: typeof LEDGER_FORMAT;
  readonly format_version: LedgerVersion;
  readonly campaign_id: string;
  readonly operator_uid: number;
  readonly next_seq: number;
  readonly intents: Intent[];
};

export type NewRelocationIntent = Omit<RelocationIntent, "seq" | "status">;
export type NewAdvanceIntent = Omit<AdvanceIntent, "seq" | "status">;
export type NewNullAdvanceIntent = Omit<NullAdvanceIntent, "seq" | "status">;
export type NewNullResumeIntent = Omit<NullResumeIntent, "seq" | "status">;
export type NewPcTargetAdvanceIntent = Omit<PcTargetAdvanceIntent, "seq" | "status">;
export type NewPcTargetResumeIntent = Omit<PcTargetResumeIntent, "seq" | "status">;
export type NewCollectionIntent = Omit<CollectionIntent, "seq" | "status">;
export type NewCollectionCessationIntent = Omit<CollectionCessationIntent, "seq" | "status">;

export type LedgerErrorCode =
  | "LEDGER_UNREADABLE"
  | "LEDGER_MALFORMED"
  | "LEDGER_CAMPAIGN_MISMATCH"
  | "LEDGER_OPERATOR_MISMATCH"
  | "LEDGER_CONFLICT"
  | "LEDGER_WRITE_FAILED";

export const ledgerFileName = (campaignId: string): string =>
  `intents-${createHash("sha256").update(campaignId, "utf8").digest("hex").slice(0, 32)}.json`;

type LineageChoice = NullPcIntent | PcTargetIntent;

/**
 * The target-only choices of one kind (the NULL-PC pair, or the ACTIVE-PC pair) must form lineages the trusted side could really
 * have confirmed: every transaction identity is unique across them, and a resume names an EARLIER retained choice of its own kind
 * as the one it continues, carries that choice's own target (a resume never states a new one), is not that transaction itself,
 * and is the only resume of it. An active-PC lineage is also one PC's: a resume carries the PC of the choice it continues.
 */
function lineageIsSound(choices: readonly LineageChoice[]): boolean {
  const ordered = [...choices].sort((a, b) => a.seq - b.seq);
  const targetOf = new Map<string, z.infer<typeof CanonicalTimeSchema>>();
  const pcOf = new Map<string, string>();
  const resumed = new Set<string>();
  for (const c of ordered) {
    const id = c.transaction.transaction_id;
    if (targetOf.has(id)) return false;
    const pc = "pc_id" in c ? c.pc_id : undefined;
    if (c.kind === "NULL_ADVANCE" || c.kind === "PC_TARGET_ADVANCE") {
      targetOf.set(id, c.target);
      if (pc !== undefined) pcOf.set(id, pc);
      continue;
    }
    const from = c.held.from_transaction;
    const earlier = targetOf.get(from);
    if (
      !earlier ||
      from === id ||
      resumed.has(from) ||
      earlier.unit !== c.held.target.unit ||
      earlier.value !== c.held.target.value ||
      pcOf.get(from) !== pc
    )
      return false;
    resumed.add(from);
    targetOf.set(id, c.held.target);
    if (pc !== undefined) pcOf.set(id, pc);
  }
  return true;
}

/** Both families of target-only lineage are sound; a NULL-PC and an active-PC choice never continue one another. */
function targetLineagesAreSound(intents: readonly Intent[]): boolean {
  const nullPc = intents.filter(
    (i): i is NullPcIntent => i.kind === "NULL_ADVANCE" || i.kind === "NULL_RESUME",
  );
  const pcTarget = intents.filter(
    (i): i is PcTargetIntent => i.kind === "PC_TARGET_ADVANCE" || i.kind === "PC_TARGET_RESUME",
  );
  if (!lineageIsSound(nullPc) || !lineageIsSound(pcTarget)) return false;
  // transaction identities are unique across both families
  const ids = [...nullPc, ...pcTarget].map((c) => c.transaction.transaction_id);
  return new Set(ids).size === ids.length;
}

export class IntentLedger {
  readonly #fs: FsOps;
  readonly #path: string;
  #file: LedgerFile;
  #queue: Promise<unknown> = Promise.resolve();

  private constructor(fs: FsOps, path: string, file: LedgerFile) {
    this.#fs = fs;
    this.#path = path;
    this.#file = file;
  }

  /**
   * Reads the campaign's ledger or starts an empty one in memory (nothing is written until the first intent). A file that is not
   * exactly this format, or that belongs to another campaign or operator, is refused and never repaired or adopted.
   */
  static async open(params: {
    readonly dir: string;
    readonly campaignId: string;
    readonly operatorUid: number;
    readonly fs?: FsOps;
    /**
     * Which ledger this campaign's workflow uses. Absent = version 1, exactly as before. Version 2 is for a FRESH v0.9 workflow
     * only: a file of the other version is refused (no read-either reader, no migration, no downgrade).
     */
    readonly version?: LedgerVersion;
  }): Promise<Result<IntentLedger, LedgerErrorCode>> {
    const version = params.version ?? LEDGER_FORMAT_VERSION;
    const fs = params.fs ?? nodeFs;
    const path = join(params.dir, ledgerFileName(params.campaignId));
    let raw: string | undefined;
    try {
      if ((await fs.fileSize(path)) !== null) raw = (await fs.readFile(path)).toString("utf8");
    } catch {
      return fail("LEDGER_UNREADABLE", "the retained intents cannot be read");
    }
    if (raw === undefined) {
      return ok(
        new IntentLedger(fs, path, {
          format: LEDGER_FORMAT,
          format_version: version,
          campaign_id: params.campaignId,
          operator_uid: params.operatorUid,
          next_seq: 1,
          intents: [],
        }),
      );
    }
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      return fail("LEDGER_MALFORMED", "the retained intents are not valid");
    }
    const parsed = (
      version === LEDGER_FORMAT_VERSION_2 ? LedgerFileSchemaV2 : LedgerFileSchema
    ).safeParse(json);
    if (!parsed.success) return fail("LEDGER_MALFORMED", "the retained intents are not valid");
    const file = parsed.data as unknown as LedgerFile;
    if (file.campaign_id !== params.campaignId)
      return fail("LEDGER_CAMPAIGN_MISMATCH", "the retained intents belong to another campaign");
    if (file.operator_uid !== params.operatorUid)
      return fail("LEDGER_OPERATOR_MISMATCH", "the retained intents belong to another operator");
    const seqs = file.intents.map((i) => i.seq);
    const ids = new Set(file.intents.map((i) => i.intent_id));
    // a campaign holds at most one journey, by either command
    const relocations = file.intents.filter(isJourney);
    const acts = file.intents.flatMap((i) => (i.kind === "COLLECTION" ? [i.choice.act_id] : []));
    const ceased = file.intents.flatMap((i) =>
      i.kind === "COLLECTION_CESSATION" ? [i.choice.act_id] : [],
    );
    const refs = file.intents.flatMap((i) =>
      i.kind === "COLLECTION" && typeof i.dispatch_ref === "string" ? [i.dispatch_ref] : [],
    );
    if (
      new Set(seqs).size !== seqs.length ||
      ids.size !== file.intents.length ||
      relocations.length > 1 ||
      new Set(acts).size !== acts.length ||
      new Set(refs).size !== refs.length ||
      new Set(ceased).size !== ceased.length ||
      ceased.some((a) => !acts.includes(a)) ||
      seqs.some((s) => s >= file.next_seq) ||
      !targetLineagesAreSound(file.intents)
    )
      return fail("LEDGER_MALFORMED", "the retained intents are not valid");
    return ok(new IntentLedger(fs, path, file));
  }

  intents(): readonly Intent[] {
    return structuredClone(this.#file.intents);
  }

  relocation(): RelocationIntent | undefined {
    return this.intents().find((i): i is RelocationIntent => i.kind === "RELOCATION");
  }

  travel(): TravelIntent | undefined {
    return this.intents().find((i): i is TravelIntent => i.kind === "TRAVEL");
  }

  /** The confirmed collection attempts, in the order they were confirmed. */
  collections(): readonly CollectionIntent[] {
    return this.intents()
      .filter((i): i is CollectionIntent => i.kind === "COLLECTION")
      .sort((a, b) => a.seq - b.seq);
  }

  /** 1 for an original ledger; 2 for a fresh v0.9 workflow's (COLLECTION intents carry a dispatch_ref). */
  get version(): LedgerVersion {
    return this.#file.format_version;
  }

  /**
   * The COLLECTION intents retained under one trusted dispatch_ref (version 2 only; none for a version-1 ledger). At most one can exist:
   * the uniqueness is enforced inside the same atomic record that retains the intent, and re-checked when the ledger is read.
   */
  collectionsByDispatchRef(ref: string): readonly CollectionIntent[] {
    return this.collections().filter((c) => c.dispatch_ref === ref);
  }

  /**
   * Durably initialises an EMPTY version-2 ledger (idempotent): a fresh v0.9 workflow does this before its setup commands run, so the
   * file exists as version 2 from the start and a version-1 reader refuses it. A ledger that already holds intents is untouched.
   */
  initializeV2(): Promise<Result<null, LedgerErrorCode>> {
    return this.#serial(async () => {
      if (this.#file.format_version !== LEDGER_FORMAT_VERSION_2)
        return fail("LEDGER_CONFLICT", "only a version-2 ledger is initialised this way");
      try {
        if ((await this.#fs.fileSize(this.#path)) !== null) return ok(null);
      } catch {
        return fail("LEDGER_UNREADABLE", "the retained intents cannot be read");
      }
      const committed = await this.#commit(this.#file, null);
      return committed.ok ? ok(null) : committed;
    });
  }

  /** The confirmed cessations of in-flight collections (D-1, PROVISIONAL), in the order they were confirmed. */
  cessations(): readonly CollectionCessationIntent[] {
    return this.intents()
      .filter((i): i is CollectionCessationIntent => i.kind === "COLLECTION_CESSATION")
      .sort((a, b) => a.seq - b.seq);
  }

  advances(): readonly AdvanceIntent[] {
    return this.intents().filter((i): i is AdvanceIntent => i.kind === "ADVANCE");
  }

  /** The NULL-PC OOC choices (initial and resume), in the order they were confirmed. */
  nullPcChoices(): readonly NullPcIntent[] {
    return this.intents()
      .filter((i): i is NullPcIntent => i.kind === "NULL_ADVANCE" || i.kind === "NULL_RESUME")
      .sort((a, b) => a.seq - b.seq);
  }

  /** The ACTIVE-PC target-only choices (initial and resume), in the order they were confirmed. */
  pcTargetChoices(): readonly PcTargetIntent[] {
    return this.intents()
      .filter(
        (i): i is PcTargetIntent => i.kind === "PC_TARGET_ADVANCE" || i.kind === "PC_TARGET_RESUME",
      )
      .sort((a, b) => a.seq - b.seq);
  }

  /** Durably retains a newly confirmed intent as CONFIRMED. Identities are unique; a campaign holds at most one relocation. */
  record(
    intent:
      | NewRelocationIntent
      | NewTravelIntent
      | NewAdvanceIntent
      | NewNullAdvanceIntent
      | NewNullResumeIntent
      | NewPcTargetAdvanceIntent
      | NewPcTargetResumeIntent
      | NewCollectionIntent
      | NewCollectionCessationIntent,
  ): Promise<Result<Intent, LedgerErrorCode>> {
    return this.#serial(async () => {
      const taken = this.#file.intents;
      if (taken.some((i) => i.intent_id === intent.intent_id))
        return fail("LEDGER_CONFLICT", "that intent identity is already retained");
      if (
        intent.kind === "COLLECTION" &&
        taken.some((i) => i.kind === "COLLECTION" && i.choice.act_id === intent.choice.act_id)
      )
        return fail("LEDGER_CONFLICT", "that collection act identity is already retained");
      if (intent.kind === "COLLECTION") {
        const ref = intent.dispatch_ref;
        // version 1 has no dispatch_ref at all; version 2 requires it (null for a direct command) and keeps it unique when non-null
        if (
          this.#file.format_version === LEDGER_FORMAT_VERSION
            ? ref !== undefined
            : ref === undefined
        )
          return fail("LEDGER_MALFORMED", "the intent does not match this ledger's version");
        if (
          typeof ref === "string" &&
          taken.some((i) => i.kind === "COLLECTION" && i.dispatch_ref === ref)
        )
          return fail("LEDGER_CONFLICT", "that dispatch_ref already holds a retained collection");
      }
      if (
        intent.kind === "COLLECTION_CESSATION" &&
        (taken.some(
          (i) => i.kind === "COLLECTION_CESSATION" && i.choice.act_id === intent.choice.act_id,
        ) ||
          !taken.some((i) => i.kind === "COLLECTION" && i.choice.act_id === intent.choice.act_id))
      )
        return fail(
          "LEDGER_CONFLICT",
          "a cessation names one retained collection act, and a collection is ceased once",
        );
      if (isJourney(intent) && taken.some(isJourney))
        return fail("LEDGER_CONFLICT", "a relocation is already retained for this campaign");
      const next = this.#schema().safeParse({
        ...intent,
        seq: this.#file.next_seq,
        status: "CONFIRMED",
      });
      if (!next.success) return fail("LEDGER_MALFORMED", "the intent is not valid");
      const added = next.data as Intent;
      if (!targetLineagesAreSound([...taken, added]))
        return fail("LEDGER_CONFLICT", "that choice does not continue a retained one");
      return this.#commit(
        { ...this.#file, next_seq: this.#file.next_seq + 1, intents: [...taken, added] },
        added,
      );
    });
  }

  /**
   * Replaces the one retained relocation with a newly confirmed one in a single durable write, so that no crash can leave the
   * campaign with neither (or both). Only the relocation may be replaced, and only by another relocation.
   */
  replaceRelocation(
    oldIntentId: string,
    intent: NewRelocationIntent,
  ): Promise<Result<Intent, LedgerErrorCode>> {
    return this.#serial(async () => {
      const taken = this.#file.intents;
      const old = taken.find((i) => i.intent_id === oldIntentId);
      if (!old || old.kind !== "RELOCATION")
        return fail("LEDGER_CONFLICT", "no such retained relocation");
      if (taken.some((i) => i.intent_id === intent.intent_id))
        return fail("LEDGER_CONFLICT", "that intent identity is already retained");
      const next = this.#schema().safeParse({
        ...intent,
        seq: this.#file.next_seq,
        status: "CONFIRMED",
      });
      if (!next.success) return fail("LEDGER_MALFORMED", "the intent is not valid");
      const added = next.data as Intent;
      return this.#commit(
        {
          ...this.#file,
          next_seq: this.#file.next_seq + 1,
          intents: [...taken.filter((i) => i.intent_id !== oldIntentId), added],
        },
        added,
      );
    });
  }

  markCommitted(intentId: string): Promise<Result<Intent, LedgerErrorCode>> {
    return this.#serial(async () => {
      const found = this.#file.intents.find((i) => i.intent_id === intentId);
      if (!found) return fail("LEDGER_CONFLICT", "no such retained intent");
      const next: Intent = { ...found, status: "COMMITTED" };
      return this.#commit(
        {
          ...this.#file,
          intents: this.#file.intents.map((i) => (i.intent_id === intentId ? next : i)),
        },
        next,
      );
    });
  }

  /** Forgets an intent that provably had no effect. Never called for an intent with any canonical footprint. */
  discard(intentId: string): Promise<Result<null, LedgerErrorCode>> {
    return this.#serial(async () => {
      if (!this.#file.intents.some((i) => i.intent_id === intentId)) return ok(null);
      const committed = await this.#commit(
        { ...this.#file, intents: this.#file.intents.filter((i) => i.intent_id !== intentId) },
        null,
      );
      return committed.ok ? ok(null) : committed;
    });
  }

  #schema() {
    return this.#file.format_version === LEDGER_FORMAT_VERSION_2 ? IntentSchemaV2 : IntentSchema;
  }

  async #commit<T>(next: LedgerFile, value: T): Promise<Result<T, LedgerErrorCode>> {
    try {
      await this.#fs.writeFileDurable(this.#path, `${JSON.stringify(next, null, 2)}\n`);
    } catch {
      // the write may or may not have landed; this process stops trusting its in-memory copy
      return fail("LEDGER_WRITE_FAILED", "the retained intents could not be written");
    }
    this.#file = next;
    return ok(value);
  }

  #serial<T>(run: () => Promise<T>): Promise<T> {
    const result = this.#queue.then(run);
    this.#queue = result.catch(() => undefined);
    return result;
  }
}
