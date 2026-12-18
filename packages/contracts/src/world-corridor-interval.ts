import { z } from "zod";
import { Id, Version } from "./ids.ts";
import {
  EstablishCorridorInputSchema,
  WorldCorridorSchema,
  corridorOfInput,
  worldCorridorKey,
} from "./world-corridor.ts";
import { FactRefSchema, worldLocusKey, worldProfileKey } from "./world-foundation.ts";

/**
 * World-State authored directed travel interval — executable contract (ACT-2 A2 owner fact; M1 / S1 v3 §3).
 *
 * Governing sources (exact pins live in the owner registry): the Sovereign-approved M1 amendment and the S1 v3 design (§§2-7), with
 * the adopted B/H overlay. The scenario author states how long ONE directed corridor takes to travel, once, together with the
 * corridor itself. That is a SEPARATE World-State owner fact: `WorldCorridorSchema` stays topology-only and unchanged (it has no
 * duration field and never gains one), so a corridor authored without an interval is exactly what it was, and a legacy topology-only
 * corridor can never carry one retroactively.
 *
 * The interval is a strictly positive whole number of the campaign's one canonical clock unit. It states nothing else: no reverse
 * direction, default, calibration, estimate, speed, cost, access right, hazard or arrival. Logistics (not this fact) derives its
 * delivery boundary from the first canonical clock read it accepts plus this amount; Temporal keeps chronological advancement.
 *
 * It is committed in ONE atomic World-State group with its topology fact (exactly two create-only writes), never alone, so there is
 * no partial publication and no later attachment. The author-source receipt and source version are cited verbatim; the trusted
 * owner checks them for consistency with the committing group (no engine-side external authentication exists or is implied).
 */

export const FACET_WORLD_CORRIDOR_INTERVAL = "world_corridor_interval";

export const worldCorridorIntervalKey = (
  worldId: string,
  fromLocusId: string,
  toLocusId: string,
): string => `world/${worldId}/corridor-interval/${fromLocusId}/${toLocusId}`;

/** The authored interval as the author stated it: whole units of the one canonical clock unit, nothing derived or defaulted. */
export const AuthoredIntervalSchema = z.strictObject({
  /** a strictly positive whole safe integer */
  amount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  /** the committed canonical clock origin's own opaque unit: never defaulted, never substituted */
  unit: Id,
});

export const WorldCorridorIntervalSchema = z
  .strictObject({
    world: FactRefSchema,
    from: FactRefSchema,
    to: FactRefSchema,
    /** the exact topology fact of this same directed pair, by its own key and committed version (never copied) */
    corridor: z.strictObject({ fact_key: Id, version: Version.min(1) }),
    interval: AuthoredIntervalSchema,
    /** the original scenario-author receipt and source version, cited verbatim */
    author: z.strictObject({ receipt_id: Id, source_version: Id }),
  })
  .superRefine((c, ctx) => {
    const bad = (message: string, path: string[]) =>
      ctx.addIssue({ code: "custom", message, path });
    if (c.world.fact_key !== worldProfileKey(c.world.entity_id))
      bad("the world reference is the world's own key", ["world"]);
    if (c.from.fact_key !== worldLocusKey(c.world.entity_id, c.from.entity_id))
      bad("the origin is an established locus of the world, by its own key", ["from"]);
    if (c.to.fact_key !== worldLocusKey(c.world.entity_id, c.to.entity_id))
      bad("the destination is an established locus of the world, by its own key", ["to"]);
    if (c.from.entity_id === c.to.entity_id) bad("a corridor connects two distinct loci", ["to"]);
    if (c.corridor.fact_key !== worldCorridorKey(c.world.entity_id, c.from.entity_id, c.to.entity_id))
      bad("the corridor pin is this fact's own directed pair", ["corridor"]);
  });
export type WorldCorridorInterval = z.infer<typeof WorldCorridorIntervalSchema>;

/**
 * What the one atomic act names: the existing corridor input (identities and the authored statement) plus the authored interval and
 * the original author receipt and source version. Every field is authored; nothing is defaulted, inferred, reversed or calibrated.
 */
export const EstablishCorridorWithIntervalInputSchema = z.strictObject({
  corridor: EstablishCorridorInputSchema,
  interval: AuthoredIntervalSchema,
  author: z.strictObject({ receipt_id: Id, source_version: Id }),
});
export type EstablishCorridorWithIntervalInput = z.infer<
  typeof EstablishCorridorWithIntervalInputSchema
>;

/** The topology fact the atomic act writes: exactly what the existing establish-corridor writes (shape unchanged). */
export const topologyOfIntervalInput = (i: EstablishCorridorWithIntervalInput) =>
  WorldCorridorSchema.parse(corridorOfInput(i.corridor));

/** The interval fact the atomic act writes, pinned to the topology fact at its first committed version. */
export const intervalOfInput = (i: EstablishCorridorWithIntervalInput): WorldCorridorInterval => {
  const c = i.corridor;
  const t = topologyOfIntervalInput(i);
  return {
    world: t.world,
    from: t.from,
    to: t.to,
    corridor: { fact_key: worldCorridorKey(c.world_id, c.from_locus_id, c.to_locus_id), version: 1 },
    interval: i.interval,
    author: i.author,
  };
};
