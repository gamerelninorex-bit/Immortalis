import { z } from "zod";
import { Id, Sha256 } from "./ids.ts";
import { RefereeDecisionPinSchema } from "./pc-locus-custody.ts";
import { ENDOWMENT_ITEM_ID } from "./referee.ts";
import { EntityId } from "./world-foundation.ts";

/**
 * E-O1b setup acquisition (brief v3 T1, T2): the sealed belief record of one character's accepted Starting Endowment statement,
 * and the one recognition-outcome slot E-O2 writes (brief v2 T9). One create-only slot each per PC identity.
 *
 * It is a belief of that character, not world truth and not recognition. `reserved_id` and `link_hash` are opaque here: the
 * author-side record they name stays in the protected store, and nothing in the journal can authenticate them.
 */
export const setupAcquisitionKey = (pcId: string): string =>
  `epistemic/pc/${pcId}/setup-acquisition`;

export const setupEarnedPlaceKey = (pcId: string): string =>
  `epistemic/pc/${pcId}/setup-earned-place`;

/** One addressed committed group, pinned by identity, position and hash. */
export const CommitPinSchema = z.strictObject({
  group_id: Id,
  revision: z.number().int().positive(),
  group_sha256: Sha256,
});
export type CommitPin = z.infer<typeof CommitPinSchema>;

export const SetupAcquisitionSchema = z.strictObject({
  campaign_id: Id,
  world_id: EntityId,
  pc_id: EntityId,
  reserved_id: z
    .string()
    .min(16)
    .max(96)
    .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/),
  link_hash: Sha256,
  item_id: z.literal(ENDOWMENT_ITEM_ID),
  /** the exact accepted text */
  statement: z.string().min(1).max(500),
  classification: z.literal("ORIGIN_MEMORY"),
  referee: RefereeDecisionPinSchema,
  candidate_digest: Sha256,
  /** the original-activation custody commit this record was taken at: the setup cut */
  custody: CommitPinSchema,
});
export type SetupAcquisition = z.infer<typeof SetupAcquisitionSchema>;

const outcomeCore = {
  campaign_id: Id,
  world_id: EntityId,
  pc_id: EntityId,
  /** one setup cut: campaign, PC and the acquisition's group */
  recognition_id: Sha256,
  /** the admitted game-master ruling this outcome publishes */
  recognition: CommitPinSchema,
  acquisition: CommitPinSchema,
};

/** E-O2 T9: the validated result and, only when recognised, the earned place, in one write. */
export const SetupEarnedPlaceSchema = z.discriminatedUnion("outcome", [
  z.strictObject({
    ...outcomeCore,
    outcome: z.literal("RECOGNIZED"),
    correspondence: CommitPinSchema,
    locus_id: EntityId,
    earned_place_id: Sha256,
  }),
  z.strictObject({ ...outcomeCore, outcome: z.literal("WITHHELD") }),
]);
export type SetupEarnedPlace = z.infer<typeof SetupEarnedPlaceSchema>;
