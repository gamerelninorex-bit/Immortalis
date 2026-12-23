import { z } from "zod";
import { Id, Sha256 } from "./ids.ts";
import { RefereeDecisionPinSchema } from "./pc-locus-custody.ts";
import { ENDOWMENT_ITEM_ID } from "./referee.ts";
import { EntityId } from "./world-foundation.ts";

/**
 * E-O1b setup acquisition (brief v3 T1, T2): the sealed belief record of one character's accepted Starting Endowment statement,
 * and the dormant outcome slot E-O2 will enable. One create-only slot each per PC identity.
 *
 * It is a belief of that character, not world truth and not recognition. `reserved_id` and `link_hash` are opaque here: the
 * author-side record they name stays in the protected store, and nothing in the journal can authenticate them.
 */
export const setupAcquisitionKey = (pcId: string): string =>
  `epistemic/pc/${pcId}/setup-acquisition`;

export const setupEarnedPlaceKey = (pcId: string): string =>
  `epistemic/pc/${pcId}/setup-earned-place`;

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
  custody: z.strictObject({
    group_id: Id,
    revision: z.number().int().positive(),
    group_sha256: Sha256,
  }),
});
export type SetupAcquisition = z.infer<typeof SetupAcquisitionSchema>;

/** DORMANT: no writer exists. E-O2 may replace this shape. */
export const SetupEarnedPlaceSchema = z.strictObject({
  pc_id: EntityId,
  outcome: z.enum(["RECOGNIZED", "WITHHELD"]),
});
