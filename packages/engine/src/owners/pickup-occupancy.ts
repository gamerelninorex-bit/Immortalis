import {
  PickupHandlingDurationSourceSchema,
  PopulationWorkshopPickupOccupancySchema,
  derivePickupHandlingDuration,
  isPopulationWorkshopPickupOccupancyAddress,
  populationWorkshopPickupOccupancyDurationDigestViolation,
  populationWorkshopPickupOccupancyIdentityViolation,
} from "@immortalis/contracts";
import { sha256Canonical } from "../hash.ts";
import { resolveKey } from "./registry.ts";

/**
 * P5 S2 — the DORMANT Population workshop pickup occupancy: the nonwriting verifier and the checkpoint-verifier segment.
 *
 * Nothing here writes, admits, registers or authorizes anything, and nothing here reads a clock. The refusal itself is the commit
 * core's reserved-surface perimeter (`reservedPopulationWorkshopPickupOccupancyKey`, applied in `CampaignCore.#validate` to every
 * live commit and every replayed entry, under every admission policy), the canonical-integrity refusal of any persisted record of
 * the kind (`world/integrity.ts`) and the checkpoint loader's strict-replay trigger. This module only states what the SHAPE is,
 * deterministically, so fixtures can be checked for strict shape, address/value identity, exact duration arithmetic and digest
 * consistency without any write. A passing result is never a receipt, eligibility, workforce, premise, time or adoption verdict: it
 * proves no original possession receipt exists and publishes nothing.
 */

/**
 * The version of the historical verification that refuses the dormant occupancy surface. A checkpoint earned before this segment
 * existed was never judged by that refusal, so the segment is appended to the checkpoint-cache identity (`checkpointVerifierId`)
 * and a checkpoint recorded under any other verifier is replayed strictly once instead of being trusted. It is NEVER part of the
 * RECORDED history verification identity (`historyVerificationId`), which keeps every old journal's original identity.
 */
export const PICKUP_OCCUPANCY_CHECKPOINT_SEGMENT = "+P5-S2-INERT-OCCUPANCY-V1";

export type PickupOccupancyShape =
  { readonly ok: true } | { readonly ok: false; readonly reason: string };

/**
 * Pure strict-shape and address/value equality check of a would-be occupancy fact, including the exact duration arithmetic, the
 * premises equality, the OPEN/CLOSED arm rules and the pinned source digest. A valid result states only that the value is a
 * well-shaped, internally consistent, NONCANONICAL fixture: it is never an admission, never evidence of any original receipt, and no
 * write follows from it (the dormant surface is refused wherever a write is attempted).
 */
export function pickupOccupancyShape(key: string, value: unknown): PickupOccupancyShape {
  if (!isPopulationWorkshopPickupOccupancyAddress(key))
    return { ok: false, reason: "the key is outside the occupancy key space" };
  const resolved = resolveKey(key);
  if (resolved?.kind.id !== "population_workshop_pickup_occupancy")
    return { ok: false, reason: "the key is not the one registered occupancy address" };
  const parsed = PopulationWorkshopPickupOccupancySchema.safeParse(value);
  if (!parsed.success)
    return {
      ok: false,
      reason: `the value violates the occupancy contract: ${parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ")}`,
    };
  const identity = populationWorkshopPickupOccupancyIdentityViolation(key, parsed.data);
  if (identity !== null) return { ok: false, reason: identity };
  const digest = pickupHandlingDurationSourceDigest(parsed.data.duration.source);
  if (digest === null) return { ok: false, reason: "the duration source is not strict" };
  const mismatch = populationWorkshopPickupOccupancyDurationDigestViolation(digest, parsed.data);
  return mismatch === null ? { ok: true } : { ok: false, reason: mismatch };
}

/** The canonical content digest of an authored handling-duration source (the digest an occupancy pins), or null when it is not a strict, valid source. */
export function pickupHandlingDurationSourceDigest(source: unknown): string | null {
  const parsed = PickupHandlingDurationSourceSchema.safeParse(source);
  return parsed.success ? sha256Canonical(parsed.data) : null;
}

/**
 * The exact duration D an authored source derives, or the violated rule. The same exact arithmetic the occupancy interval is
 * checked against: no rounding, scaling, default or implicit floor, and no clock is read.
 */
export function pickupHandlingDuration(
  source: unknown,
):
  | { readonly ok: true; readonly unit: string; readonly value: number }
  | { readonly ok: false; readonly reason: string } {
  const parsed = PickupHandlingDurationSourceSchema.safeParse(source);
  if (!parsed.success)
    return {
      ok: false,
      reason: parsed.error.issues[0]?.message ?? "the duration source is not strict",
    };
  const derived = derivePickupHandlingDuration(parsed.data);
  return derived.ok
    ? { ok: true, unit: derived.duration.unit, value: derived.duration.value }
    : { ok: false, reason: derived.reason };
}
