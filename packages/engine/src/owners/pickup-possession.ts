import {
  WorldWorkshopPickupPossessionSchema,
  isWorldWorkshopPickupPossessionAddress,
  worldWorkshopPickupPossessionIdentityViolation,
} from "@immortalis/contracts";
import { resolveKey } from "./registry.ts";

/**
 * P5 S0 — the DORMANT workshop pickup possession relation: the nonwriting verifier and the checkpoint-verifier segment.
 *
 * Nothing here writes, admits or authorizes anything. The refusal itself is the commit core's reserved-surface perimeter
 * (`reservedWorldWorkshopPickupPossessionKey`, applied in `CampaignCore.#validate` to every live commit and every replayed entry,
 * under every admission policy), the canonical-integrity refusal of any persisted record of the kind (`world/integrity.ts`) and
 * the checkpoint loader's strict-replay trigger. This module only states what the SHAPE is, deterministically, so fixtures can
 * be checked for strict shape and address/value identity without any write.
 */

/**
 * The version of the historical verification that refuses the dormant surface. A checkpoint earned before this segment existed
 * was never judged by that refusal, so the segment is appended to the checkpoint-cache identity (`checkpointVerifierId`) and a
 * checkpoint recorded under any other verifier is replayed strictly once instead of being trusted. It is NEVER part of the
 * RECORDED history verification identity (`historyVerificationId`), which keeps every old journal's original identity.
 */
export const PICKUP_POSSESSION_CHECKPOINT_SEGMENT = "+P5-S0-INERT-POSSESSION-V1";

export type PickupPossessionShape =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string };

/**
 * Pure strict-shape and address/value equality check of a would-be possession fact. A valid result states only that the value is
 * a well-shaped, internally consistent, NONCANONICAL fixture: it is never an admission, never evidence of any original cause or
 * release, and no write follows from it (the dormant surface is refused wherever a write is attempted).
 */
export function pickupPossessionShape(key: string, value: unknown): PickupPossessionShape {
  if (!isWorldWorkshopPickupPossessionAddress(key))
    return { ok: false, reason: "the key is outside the possession key space" };
  const resolved = resolveKey(key);
  if (resolved?.kind.id !== "world_workshop_pickup_possession")
    return { ok: false, reason: "the key is not the one registered possession address" };
  const parsed = WorldWorkshopPickupPossessionSchema.safeParse(value);
  if (!parsed.success)
    return {
      ok: false,
      reason: `the value violates the possession contract: ${parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ")}`,
    };
  const mismatch = worldWorkshopPickupPossessionIdentityViolation(
    resolved.ids[0]!,
    resolved.ids[1]!,
    parsed.data,
  );
  return mismatch === null ? { ok: true } : { ok: false, reason: mismatch };
}
