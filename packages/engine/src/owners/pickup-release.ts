import {
  GipWorkshopPickupReleaseSchema,
  PickupReleaseConstitutionSchema,
  gipWorkshopPickupReleaseConstitutionViolation,
  gipWorkshopPickupReleaseIdentityViolation,
  isGipWorkshopPickupReleaseAddress,
} from "@immortalis/contracts";
import { sha256Canonical } from "../hash.ts";
import { resolveKey } from "./registry.ts";

/**
 * P5 S1 — the DORMANT typed GIP workshop pickup release: the nonwriting verifier and the checkpoint-verifier segment.
 *
 * Nothing here writes, admits or authorizes anything. The refusal itself is the commit core's reserved-surface perimeter
 * (`reservedGipWorkshopPickupReleaseKey`, applied in `CampaignCore.#validate` to every live commit and every replayed entry, under
 * every admission policy), the canonical-integrity refusal of any persisted record of the kind (`world/integrity.ts`) and the
 * checkpoint loader's strict-replay trigger. This module only states what the SHAPE is, deterministically, so fixtures can be
 * checked for strict shape, address/value identity and constitution consistency without any write. A passing result is never a
 * signature, authority, applicability, time, availability or adoption verdict.
 */

/**
 * The version of the historical verification that refuses the dormant release surface. A checkpoint earned before this segment
 * existed was never judged by that refusal, so the segment is appended to the checkpoint-cache identity (`checkpointVerifierId`)
 * and a checkpoint recorded under any other verifier is replayed strictly once instead of being trusted. It is NEVER part of the
 * RECORDED history verification identity (`historyVerificationId`), which keeps every old journal's original identity.
 */
export const PICKUP_RELEASE_CHECKPOINT_SEGMENT = "+P5-S1-INERT-RELEASE-V1";

export type PickupReleaseShape =
  { readonly ok: true } | { readonly ok: false; readonly reason: string };

/**
 * Pure strict-shape and address/value equality check of a would-be release fact. A valid result states only that the value is a
 * well-shaped, internally consistent, NONCANONICAL fixture: it is never an admission, never evidence of any original exercise, and
 * no write follows from it (the dormant surface is refused wherever a write is attempted).
 */
export function pickupReleaseShape(key: string, value: unknown): PickupReleaseShape {
  if (!isGipWorkshopPickupReleaseAddress(key))
    return { ok: false, reason: "the key is outside the release key space" };
  const resolved = resolveKey(key);
  if (resolved?.kind.id !== "gip_workshop_pickup_release")
    return { ok: false, reason: "the key is not the one registered release address" };
  const parsed = GipWorkshopPickupReleaseSchema.safeParse(value);
  if (!parsed.success)
    return {
      ok: false,
      reason: `the value violates the release contract: ${parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ")}`,
    };
  const mismatch = gipWorkshopPickupReleaseIdentityViolation(key, parsed.data);
  return mismatch === null ? { ok: true } : { ok: false, reason: mismatch };
}

/** The canonical content digest of a `pickup_release_constitution` section (the digest a release pins), or null when it is not a strict section. */
export function pickupReleaseConstitutionDigest(constitution: unknown): string | null {
  const parsed = PickupReleaseConstitutionSchema.safeParse(constitution);
  return parsed.success ? sha256Canonical(parsed.data) : null;
}

/**
 * Whether a would-be release repeats a constitution section exactly and supplies nothing it does not grant. The digest is
 * recomputed from the section as given, so a section altered after a release pinned its digest is refused. Consistency with a
 * typed section only: it never proves the section is the adopted one.
 */
export function pickupReleaseConstitutionShape(
  constitution: unknown,
  value: unknown,
): PickupReleaseShape {
  const section = PickupReleaseConstitutionSchema.safeParse(constitution);
  if (!section.success) return { ok: false, reason: "the constitution section is not strict" };
  const release = GipWorkshopPickupReleaseSchema.safeParse(value);
  if (!release.success) return { ok: false, reason: "the value violates the release contract" };
  const mismatch = gipWorkshopPickupReleaseConstitutionViolation(
    section.data,
    sha256Canonical(section.data),
    release.data,
  );
  return mismatch === null ? { ok: true } : { ok: false, reason: mismatch };
}
