import { z } from "zod";
import { Version } from "./ids.ts";
import { UnitIdsSchema } from "./population-commitment.ts";
import { EntityId, Text } from "./world-foundation.ts";

/**
 * FORCE-1a — the Military-owned Formation Record: who acts together as one force, under what command and for what.
 *
 * Governing sources (exact pins live in the owner registry and spec/f027/spec-lock.json):
 *   WS-009 Military Draft v1 with the F-018 MA-1 overlay  §3 minimal record, §5 admission, §7 detachment, recomposition and
 *                                                         retirement, §8 as conformed (membership rests on a registered claim)
 *   FORCE-1a brief, revision 2                            T1, T4, T5, T6, T7
 *
 * The record references Population units and copies nothing about them. The draft's cohesion, command-condition, disruption, mission
 * and contingency fields have no lawful producer yet, so they are not representable here, and neither is any strength, morale or
 * readiness figure: a strict schema refuses all of them.
 */
export const OWNER_MILITARY = "military";
export const FACET_MILITARY_FORMATION = "military_formation";

export const militaryFormationKey = (formationId: string): string =>
  `military/formation/${formationId}`;

export const MilitaryFormationSchema = z
  .strictObject({
    formation_id: EntityId,
    status: z.enum(["ACTIVE", "RETIRED"]),
    /** Population's claim this membership rests on, at the register version Military read. A detachment keeps its parent's. */
    commitment: z.strictObject({
      ledger_id: EntityId,
      formation_id: EntityId,
      register_version: Version.min(1),
    }),
    /** the formation this one was detached from; null for the formation that was mustered */
    parent: EntityId.nullable(),
    /** the active formations detached from this one */
    children: UnitIdsSchema,
    /** the units that act in this formation itself: a parent keeps only the remainder its children did not take */
    members: UnitIdsSchema,
    command_mechanism: Text,
    purpose: Text,
    committer: z.strictObject({
      owner: z.literal(OWNER_MILITARY),
      facet: z.literal(FACET_MILITARY_FORMATION),
    }),
  })
  .superRefine((f, ctx) => {
    const bad = (message: string, path: string) =>
      ctx.addIssue({ code: "custom", message, path: [path] });
    const held = f.members.length + f.children.length;
    if (f.status === "ACTIVE" && held === 0)
      bad("an active formation has members or active detachments", "members");
    if (f.status === "RETIRED" && held !== 0)
      bad("a retired formation holds no member and no detachment", "members");
    if (f.parent === f.formation_id || f.children.includes(f.formation_id))
      bad("a formation is not its own parent or detachment", "parent");
    if ((f.parent === null) !== (f.commitment.formation_id === f.formation_id))
      bad("only the mustered formation is the one its commitment names", "commitment");
  });
export type MilitaryFormation = z.infer<typeof MilitaryFormationSchema>;

/** T7: what a formation report says it does not know. Nothing here is estimated from what the record holds. */
export const FORMATION_NOT_MODELLED = [
  "cohesion",
  "command condition",
  "disruption",
  "morale",
  "strength",
  "readiness",
  "training and skill",
  "health and injury",
  "equipment",
  "supply",
  "movement",
  "legal authority and orders",
] as const;
