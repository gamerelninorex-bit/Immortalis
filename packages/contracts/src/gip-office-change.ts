import { z } from "zod";
import {
  OfficeAuthorityLocusDecisionBodySchema,
  OfficeAuthorityLocusHolderSchema,
  officeCommonShape,
} from "./gip.ts";
import { AssemblyRulingSchema } from "./population-commitment.ts";
import { CanonicalTimeSchema } from "./temporal.ts";
import { EntityId, Text } from "./world-foundation.ts";

/**
 * OFFICE-1 — an existing office changes hands (GIP Draft v2.1 §2.1 succession, appointment and removal; §3.2; §21.2; §22).
 *
 * The GM rules; the record states the ruling. It is never evidence that any person decided, consented or knew.
 */

/**
 * VACANT means that the GM has ruled that nobody holds the office. It never means unknown, disputed, dead or absent. The source
 * names vacancy as a trigger (§22) and gives it no field (§3.2); this marker fills that gap by the Sovereign's decision.
 */
export const OfficeAuthorityLocusVacantSchema = z.strictObject({
  ...officeCommonShape,
  vacant: z.literal(true),
});
export type OfficeAuthorityLocusVacant = z.infer<typeof OfficeAuthorityLocusVacantSchema>;

/**
 * The form a STORED office is read with. Establishment inputs keep `OfficeAuthorityLocusSchema`, so no establishment path can
 * state a vacant office.
 */
export const StoredOfficeAuthorityLocusSchema = z.union([
  OfficeAuthorityLocusHolderSchema,
  OfficeAuthorityLocusDecisionBodySchema,
  OfficeAuthorityLocusVacantSchema,
]);
export type StoredOfficeAuthorityLocus = z.infer<typeof StoredOfficeAuthorityLocusSchema>;

export const OFFICE_ACT_KINDS = ["VACATE", "APPOINT", "REPLACE"] as const;
export const OFFICE_RULE_NAMES = ["selection_rule", "succession_rule", "removal_rule"] as const;
export type OfficeRuleName = (typeof OFFICE_RULE_NAMES)[number];

const reliedOn = z
  .array(z.enum(OFFICE_RULE_NAMES))
  .min(1)
  .refine((r) => new Set(r).size === r.length, "a rule is named once");

const actShape = {
  institution_id: EntityId,
  office_id: EntityId,
  /** what happened */
  statement: Text,
  /** which of the office's own rules the ruling relies on */
  relies_on: reliedOn,
  /** the GM's ruling, in the GM's own words */
  ruling: Text,
} as const;

/** One act, exactly as the GM authors it. It states no time: the engine takes the current canonical time. */
export const OfficeActSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("VACATE"), ...actShape }),
  z.strictObject({ kind: z.literal("APPOINT"), ...actShape, holder_ref: EntityId }),
  z.strictObject({ kind: z.literal("REPLACE"), ...actShape, holder_ref: EntityId }),
]);
export type OfficeAct = z.infer<typeof OfficeActSchema>;

/** The only part of an office that a change moves. */
export const OfficeHolderStateSchema = z.union([
  z.strictObject({ holder_ref: EntityId }),
  z.strictObject({ vacant: z.literal(true) }),
]);
export type OfficeHolderState = z.infer<typeof OfficeHolderStateSchema>;

/** The one record of one change, created once beside the office version it explains. */
export const OfficeHolderChangeSchema = z.strictObject({
  institution_id: EntityId,
  office_id: EntityId,
  act: z.enum(OFFICE_ACT_KINDS),
  previous: OfficeHolderStateSchema,
  next: OfficeHolderStateSchema,
  statement: Text,
  /** each rule relied on, with the office's exact text of it */
  rules_relied_on: z
    .array(z.strictObject({ rule: z.enum(OFFICE_RULE_NAMES), text: Text }))
    .min(1)
    .refine((r) => new Set(r.map((x) => x.rule)).size === r.length, "a rule is named once"),
  ruling: AssemblyRulingSchema,
  /** the canonical time of the change, taken by the engine */
  at: CanonicalTimeSchema,
});
export type OfficeHolderChange = z.infer<typeof OfficeHolderChangeSchema>;

/** `number` is the office version the change produced (2 or later). */
export const gipOfficeHolderChangeKey = (
  institutionId: string,
  officeId: string,
  number: number,
): string => `gip/institution/${institutionId}/office/${officeId}/holder-change/${number}`;
