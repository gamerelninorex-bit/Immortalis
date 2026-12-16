import { z } from "zod";
import { CommitGroupSchema, CommitReceiptSchema } from "./commit.ts";
import { Id, Revision, Sha256 } from "./ids.ts";
import { OwnerFactSchema } from "./owner-fact.ts";
import { SpecIdentitySchema } from "./spec-identity-schema.ts";
import { CanonicalTimeSchema } from "./temporal.ts";

/** Structured campaign package: portable, independent of any LLM conversation (Roadmap "Save / Load Model"). */
export const PACKAGE_FORMAT = "immortalis.campaign-package";
export const PACKAGE_FORMAT_VERSION = 1;

/**
 * T-ACT2-R1: the immutable package genesis policy that identifies a forward save whose journal entries each carry the derived shared
 * clock-version custody projection (`temporal_custody`). It is derived from the supported canonical build admission at creation and is
 * part of the genesis hash, so a host request, a group or a later save can neither add nor remove it. An untagged predecessor package
 * replays by its recorded policy and byte encoding.
 */
export const TEMPORAL_CUSTODY_POLICY = "T-ACT2-R1-CUSTODY-V1";

export const BuildInfoSchema = z.strictObject({
  package: Id,
  version: Id,
  /** informational only (e.g. a git commit SHA); never used to gate loading */
  build_id: Id.nullable(),
});
export type BuildInfo = z.infer<typeof BuildInfoSchema>;

export const CompatibilitySchema = z.strictObject({
  /** hash of the Runtime Contract snapshot the canon was written under */
  runtime_contract_sha256: Sha256,
});
export type Compatibility = z.infer<typeof CompatibilitySchema>;

/** The immutable identity block. Its hash seeds the journal chain and is recorded in the manifest. */
export const GenesisSchema = z.strictObject({
  format: z.literal(PACKAGE_FORMAT),
  format_version: z.literal(PACKAGE_FORMAT_VERSION),
  campaign_id: Id,
  /** provenance: the spec line the campaign was created under (immutable) */
  spec_identity: SpecIdentitySchema,
  /** compatibility: what the campaign's canon requires of a loading build (immutable) */
  compatibility: CompatibilitySchema,
  created_with: BuildInfoSchema,
  /** T-ACT2-R1 genesis policy; absent for every predecessor package, so their genesis bytes and hash are unchanged */
  custody_policy: z.literal(TEMPORAL_CUSTODY_POLICY).optional(),
});
export type Genesis = z.infer<typeof GenesisSchema>;

export const STATE_FILE_PATTERN = /^state\.[0-9]{10}\.json$/;

export const ManifestSchema = z.strictObject({
  format: z.literal(PACKAGE_FORMAT),
  format_version: z.literal(PACKAGE_FORMAT_VERSION),
  campaign_id: Id,
  spec_identity: SpecIdentitySchema,
  compatibility: CompatibilitySchema,
  created_with: BuildInfoSchema,
  /** T-ACT2-R1 genesis policy, reconstructed into the genesis hash; absent for every predecessor package */
  custody_policy: z.literal(TEMPORAL_CUSTODY_POLICY).optional(),
  last_saved_with: BuildInfoSchema,
  /** provenance of the most recent save; informational, never gates loading */
  last_saved_spec_identity: SpecIdentitySchema,
  genesis_sha256: Sha256,
  /** the commit point: everything not referenced here is uncommitted residue */
  head: z.strictObject({
    revision: Revision,
    state_file: z.string().regex(STATE_FILE_PATTERN),
    state_sha256: Sha256,
    journal_entries: z.number().int().nonnegative(),
    journal_bytes: z.number().int().nonnegative(),
    /** chain hash of the last committed journal entry (genesis hash when there are none) */
    journal_head_sha256: Sha256,
  }),
  /** sha256 of the canonical manifest without this field: corruption detection, not authentication */
  self_sha256: Sha256,
});
export type Manifest = z.infer<typeof ManifestSchema>;

/** Materialized state at one revision. Facts are stored sorted by key. */
export const StateFileSchema = z.strictObject({
  campaign_id: Id,
  revision: Revision,
  facts: z.array(OwnerFactSchema),
});
export type StateFile = z.infer<typeof StateFileSchema>;

/** An exact receipt address of one owned stage of an opening. */
export const CustodyStageRefSchema = z.strictObject({
  group_id: Id,
  intent_id: Id,
  revision: Revision.min(1),
  group_sha256: Sha256,
});
export type CustodyStageRef = z.infer<typeof CustodyStageRefSchema>;

/**
 * T-ACT2-R1: the constant-size derived custody record of one canonical clock version, carried in every successor journal entry
 * (`null` when empty). It is derived, never a second owner fact: the first newly committed owner effect of an opening holds custody of
 * the clock version the opening was opened at until its matching lawful seal commits.
 */
export const TemporalCustodyProjectionSchema = z.strictObject({
  clock: z.strictObject({
    version: z.number().int().min(1),
    time: CanonicalTimeSchema,
    group_id: Id,
    intent_id: Id,
  }),
  authority: z.strictObject({
    key: z.string().min(1),
    group_id: Id,
    intent_id: Id,
    group_sha256: Sha256,
  }),
  transaction_id: Id,
  /** the exact PC an ordinary stationary opening was bound to, when proved; otherwise null */
  stationary_pc: Id.nullable(),
  first: CustodyStageRefSchema,
  latest: CustodyStageRefSchema,
  count: z.number().int().min(1),
  /** domain-separated ordered SHA-256 accumulator over the folded owned stages */
  accumulator: Sha256,
});
export type TemporalCustodyProjection = z.infer<typeof TemporalCustodyProjectionSchema>;

/** One committed group: append-only, hash-chained history (RC-16 recovery identity, RC-09-adjacent replay evidence). */
export const JournalEntrySchema = z.strictObject({
  revision: Revision.min(1),
  prev_sha256: Sha256,
  group: CommitGroupSchema,
  receipt: CommitReceiptSchema,
  /**
   * T-ACT2-R1 only: the custody projection AFTER this entry (`null` when empty). Absent in every predecessor entry (their bytes and
   * hash are unchanged) and required in every entry of a package whose genesis carries the custody policy.
   */
  temporal_custody: TemporalCustodyProjectionSchema.nullable().optional(),
  entry_sha256: Sha256,
});
export type JournalEntry = z.infer<typeof JournalEntrySchema>;
