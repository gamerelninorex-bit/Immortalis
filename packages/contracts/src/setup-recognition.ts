import { z } from "zod";
import { AuthoritySchema } from "./commit.ts";
import { Id, Sha256 } from "./ids.ts";
import { RefereeInputRefSchema, RefereeTaskIdSchema } from "./referee.ts";
import { CommitPinSchema } from "./setup-acquisition.ts";
import { EntityId } from "./world-foundation.ts";

/**
 * E-O2 (brief v2 T1, T4, T5, T7, T8): the author link's strict shape, the sealed World-State correspondence of one statement and
 * one independently established place, and the strict recognition alternate of the referee decision record. Knowledge only:
 * nothing here is a route, a permission, travel or arrival.
 */

// ---- the author link (moved unchanged from the operator so the engine can rebuild it; same bytes, same hash) ----

export const SETUP_AUTHOR_LINK_FORMAT = "immortalis-setup-author-link";
/** An additional locality's identity is this many hex characters (brief D7). */
export const ADDITIONAL_LOCALITY_ID_LENGTH = 32;
export const AdditionalLocalityIdSchema = z
  .string()
  .regex(new RegExp(`^[a-f0-9]{${ADDITIONAL_LOCALITY_ID_LENGTH}}$`));
const PlaceIdentitySchema = z.strictObject({ world_id: EntityId, locus_id: EntityId });

export const SetupAuthorLinkDocumentSchema = z.strictObject({
  format: z.literal(SETUP_AUTHOR_LINK_FORMAT),
  format_version: z.literal(1),
  campaign_id: EntityId,
  world_id: EntityId,
  pc_id: EntityId,
  reserved_id: z
    .string()
    .min(16)
    .max(96)
    .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/),
  place: PlaceIdentitySchema,
  source: PlaceIdentitySchema.extend({ additional_locality_id: AdditionalLocalityIdSchema }),
});
export type SetupAuthorLinkDocument = z.infer<typeof SetupAuthorLinkDocumentSchema>;

/** The one lawful link over these identities: retention admits only a place and source that name the same world and locus. */
export const setupAuthorLinkDocument = (p: {
  campaign_id: string;
  world_id: string;
  pc_id: string;
  reserved_id: string;
  locus_id: string;
  additional_locality_id: string;
}): SetupAuthorLinkDocument => ({
  format: SETUP_AUTHOR_LINK_FORMAT,
  format_version: 1,
  campaign_id: p.campaign_id,
  world_id: p.world_id,
  pc_id: p.pc_id,
  reserved_id: p.reserved_id,
  place: { world_id: p.world_id, locus_id: p.locus_id },
  source: {
    world_id: p.world_id,
    locus_id: p.locus_id,
    additional_locality_id: p.additional_locality_id,
  },
});

/** The two groups the additional-locality command publishes for one confirmed locality, locus first. */
export const additionalLocalityGroupId = (id: string, stage: "locus" | "source"): string =>
  `operator-additional-locality:${id}:${stage}`;

// ---- the correspondence ----

export const setupPlaceCorrespondenceKey = (worldId: string, pcId: string): string =>
  `world/${worldId}/pc/${pcId}/setup-place-correspondence`;

export const SetupPlaceCorrespondenceSchema = z.strictObject({
  campaign_id: Id,
  world_id: EntityId,
  pc_id: EntityId,
  locus_id: EntityId,
  additional_locality_id: AdditionalLocalityIdSchema,
  link_hash: Sha256,
  acquisition: CommitPinSchema,
  locus_commit: CommitPinSchema,
  source_commit: CommitPinSchema,
});
export type SetupPlaceCorrespondence = z.infer<typeof SetupPlaceCorrespondenceSchema>;

// ---- the recognition question, answer and record ----

export const REFEREE_OP_SETUP_RECOGNITION = "SETUP_PLACE_RECOGNITION";

/** Why no correspondence could be recorded, in this order of precedence. */
export const SETUP_ABSENCE_REASONS = ["PLACE_IS_CURRENT_LOCUS", "PLACE_NOT_ESTABLISHED"] as const;
export type SetupAbsenceReason = (typeof SETUP_ABSENCE_REASONS)[number];
export const SetupAbsenceSchema = z.strictObject({
  reason: z.enum(SETUP_ABSENCE_REASONS),
  locus_id: EntityId,
  additional_locality_id: AdditionalLocalityIdSchema,
});

export const SETUP_RECOGNITION_VERDICTS = ["RECOGNIZED", "WITHHELD"] as const;
export const SETUP_WITHHELD_GROUNDS = [
  "REFERENT_AMBIGUOUS",
  "ESTABLISHED_INCOMPATIBILITY",
  "NO_CORRESPONDENCE",
] as const;
const CitedSchema = z.strictObject({ fact_key: Id, version: z.number().int().positive() });

const answerShape = {
  verdict: z.enum(SETUP_RECOGNITION_VERDICTS),
  ground: z.enum(SETUP_WITHHELD_GROUNDS).nullable(),
  cited: z.array(CitedSchema).max(1),
  reason: z
    .string()
    .min(1)
    .max(1000)
    .refine((s) => s === s.trim(), "text must not have surrounding whitespace"),
};
export const SetupRecognitionAnswerSchema = z.strictObject(answerShape);
export type SetupRecognitionAnswer = z.infer<typeof SetupRecognitionAnswerSchema>;

/** Everything the host is told about the setup: the two pinned premises and one flag. No place fact and no hidden identity. */
export interface SetupRecognitionContext {
  readonly operation: typeof REFEREE_OP_SETUP_RECOGNITION;
  readonly statement: {
    readonly ref: { readonly fact_key: string; readonly version: number };
    readonly text: string;
  };
  readonly existence_contract: {
    readonly ref: { readonly fact_key: string; readonly version: number };
    readonly value: unknown;
  };
  readonly correspondence_exists: boolean;
}

/**
 * The closed pairing of verdict, ground and cited premise (T7). One rule for the engine and for the host tool: a refused answer may
 * be given again, an admitted record is final.
 */
export function setupRecognitionAnswerViolation(
  context: SetupRecognitionContext,
  answer: Pick<SetupRecognitionAnswer, "verdict" | "ground" | "cited">,
): string | null {
  const { verdict, ground, cited } = answer;
  const cites = (ref: { fact_key: string; version: number }) =>
    cited.length === 1 && cited[0]!.fact_key === ref.fact_key && cited[0]!.version === ref.version;
  if (!context.correspondence_exists)
    return verdict === "WITHHELD" && ground === "NO_CORRESPONDENCE" && cited.length === 0
      ? null
      : "with no correspondence the only answer is WITHHELD on NO_CORRESPONDENCE, citing nothing";
  if (verdict === "RECOGNIZED")
    return ground === null && cited.length === 0
      ? null
      : "RECOGNIZED carries no ground and cites nothing";
  if (ground === "REFERENT_AMBIGUOUS")
    return cites(context.statement.ref)
      ? null
      : "REFERENT_AMBIGUOUS cites the statement at its delivered version";
  if (ground === "ESTABLISHED_INCOMPATIBILITY")
    return cites(context.existence_contract.ref)
      ? null
      : "ESTABLISHED_INCOMPATIBILITY cites the Existence Contract at its delivered version";
  return "with a correspondence, WITHHELD rests on REFERENT_AMBIGUOUS or ESTABLISHED_INCOMPATIBILITY";
}

export const SetupRecognitionRecordSchema = z
  .strictObject({
    operation: z.literal(REFEREE_OP_SETUP_RECOGNITION),
    task_id: RefereeTaskIdSchema,
    campaign_id: Id,
    world_id: EntityId,
    subject: z.strictObject({ pc_id: EntityId }),
    /** the trusted operation context under which the engine accepted the answer; never read from the answer */
    authority: AuthoritySchema,
    host: z.strictObject({ host_id: Id, claimed_model: z.string().min(1).max(160).nullable() }),
    input: z.strictObject({
      /** sha256 over the canonical context the host was given */
      digest: Sha256,
      /** the statement's acquisition and the Existence Contract, at the versions delivered */
      refs: z.array(RefereeInputRefSchema).length(2),
    }),
    correspondence: CommitPinSchema.optional(),
    absence: SetupAbsenceSchema.optional(),
    ...answerShape,
  })
  .refine(
    (r) => (r.correspondence === undefined) !== (r.absence === undefined),
    "a recognition record carries its correspondence or the evidence of its absence, never both or neither",
  );
export type SetupRecognitionRecord = z.infer<typeof SetupRecognitionRecordSchema>;
