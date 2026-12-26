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

/** OFFICE-2a T1: what a founded office says of a rule the GM did not state. */
export const UNSTATED_OFFICE_RULE = "The game master has not stated this rule.";
/** OFFICE-2a T1: the authority source of every office founded during play. */
export const FOUNDED_OFFICE_AUTHORITY_SOURCE = "gm-ruling";

/** OFFICE-2a T4: empty when the GM rules under none of the office's own rules. */
const reliedOn = z
  .array(z.enum(OFFICE_RULE_NAMES))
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

/** Who comes to hold the office: a person, a council, or the player's own character, who takes it only in their own words (T5). */
const incomingShape = {
  holder_ref: EntityId.optional(),
  decision_body_ref: EntityId.optional(),
  player_character: z.literal(true).optional(),
  player_acceptance: Text.optional(),
} as const;
const INCOMING = ["holder_ref", "decision_body_ref", "player_character"] as const;

const namesOne = (keys: readonly string[]) => (act: object) =>
  keys.filter((k) => (act as Record<string, unknown>)[k] !== undefined).length === 1;
const oneIncoming = [
  namesOne(INCOMING),
  "name exactly one of holder_ref, decision_body_ref and player_character",
] as const;

/** One act, exactly as the GM authors it. It states no time: the engine takes the current canonical time. */
export const OfficeActSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("VACATE"), ...actShape }),
  z
    .strictObject({ kind: z.literal("APPOINT"), ...actShape, ...incomingShape })
    .refine(...oneIncoming),
  z
    .strictObject({ kind: z.literal("REPLACE"), ...actShape, ...incomingShape })
    .refine(...oneIncoming),
  // OFFICE-2a T1: a post founded during play, held or empty
  z
    .strictObject({
      kind: z.literal("FOUND"),
      institution_id: EntityId,
      /** needed only for an institution that is new */
      identity_label: Text.optional(),
      office_id: EntityId,
      competence_scope: Text,
      powers: z.array(Text).optional(),
      duties: z.array(Text).optional(),
      selection_rule: Text.optional(),
      succession_rule: Text.optional(),
      removal_rule: Text.optional(),
      ...incomingShape,
      vacant: z.literal(true).optional(),
      statement: Text,
      ruling: Text,
    })
    .refine(
      namesOne([...INCOMING, "vacant"]),
      "name exactly one of holder_ref, decision_body_ref, player_character and vacant",
    ),
]);
export type OfficeAct = z.infer<typeof OfficeActSchema>;
export type OfficeFoundingAct = Extract<OfficeAct, { kind: "FOUND" }>;
export type OfficeHolderAct = Exclude<OfficeAct, OfficeFoundingAct>;

/** The only part of an office that a change moves. */
export const OfficeHolderStateSchema = z.union([
  z.strictObject({ holder_ref: EntityId }),
  z.strictObject({ decision_body_ref: EntityId }),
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
    .refine((r) => new Set(r.map((x) => x.rule)).size === r.length, "a rule is named once"),
  ruling: AssemblyRulingSchema,
  /** the player's own words, only when their character took the office */
  player_acceptance: Text.optional(),
  /** the canonical time of the change, taken by the engine */
  at: CanonicalTimeSchema,
});
export type OfficeHolderChange = z.infer<typeof OfficeHolderChangeSchema>;

/** OFFICE-2a T2: the one record of a founding during play, created once beside the office at its first version. */
export const OfficeFoundingSchema = z.strictObject({
  institution_id: EntityId,
  office_id: EntityId,
  /** the holder as founded */
  holder: OfficeHolderStateSchema,
  statement: Text,
  ruling: AssemblyRulingSchema,
  player_acceptance: Text.optional(),
  /** when the game recorded the office; no claim that the post is new in the world */
  at: CanonicalTimeSchema,
});
export type OfficeFounding = z.infer<typeof OfficeFoundingSchema>;

export const gipOfficeFoundingKey = (institutionId: string, officeId: string): string =>
  `gip/institution/${institutionId}/office/${officeId}/founding`;

/** `number` is the office version the change produced (2 or later). */
export const gipOfficeHolderChangeKey = (
  institutionId: string,
  officeId: string,
  number: number,
): string => `gip/institution/${institutionId}/office/${officeId}/holder-change/${number}`;
