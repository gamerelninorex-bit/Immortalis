import { z } from "zod";
import { OWNER_MILITARY } from "./military.ts";
import { AssemblyRulingSchema } from "./population-commitment.ts";
import { CanonicalTimeSchema } from "./temporal.ts";
import { EntityId, OWNER_WORLD_STATE, Text } from "./world-foundation.ts";

/**
 * FORCE-2b — World-State's record that one person is physically held, and how that ended.
 *
 * Governing sources (exact pins live in the owner registry):
 *   World Generation, Ownership Guards                    the fallback objective physical custodian, extended to persons by
 *   F22-MAT-1 (ratified repair)                           §3.1 owner, §3.2 minimum record, §3.3 cause before custody, §3.4 lifecycle
 *   F-016 and F-017 overlays of F22-MAT-1                 §§2, 3 (Person Custody Close)
 *   FORCE-2b brief, revision 2                            C2, C3, D1, D4
 *
 * One record for one person, at a fixed key, holding every time they were held. Each episode rests on the Military event that caused it and
 * carries that event's own words and time. It names no holder and no place, because the campaign records neither in this slice, and it holds
 * no motive, legal status, membership, injury or population fact: a strict schema refuses all of them. A recorded death ends custody by
 * reading, with no second write here, so an episode still marked `HELD` is not by itself proof that a living person is held.
 */
export const FACET_WORLD_PERSON_CUSTODY = "world_person_custody";

/** `world-state/`, not `world/`: a person belongs to a ledger and not to one world's own tree. */
export const personCustodyKey = (ledgerId: string, unitId: string): string =>
  `world-state/person-custody/${ledgerId}/${unitId}`;

/** How custody ended: the world event the GM ruled, recorded as the cause inside the group that ends the episode. */
export const CustodyEndingSchema = z.strictObject({
  /** what happened, in the GM's words */
  statement: Text,
  ruling: AssemblyRulingSchema,
  /** the canonical time it was ruled at, taken by the engine */
  at: CanonicalTimeSchema,
  /** the commit group that ended the episode */
  recorded_by: EntityId,
});

export const CustodyEpisodeSchema = z
  .strictObject({
    state: z.enum(["HELD", "RELEASED", "ESCAPED"]),
    /** the committed event that caused it */
    cause: z.strictObject({ owner: z.literal(OWNER_MILITARY), event_id: EntityId }),
    /** how the person is held, exactly as the event states it */
    restraint: Text,
    /** the event's own time */
    held_since: CanonicalTimeSchema,
    /** the commit group that opened the episode */
    recorded_by: EntityId,
    ending: CustodyEndingSchema.nullable(),
  })
  .refine((e) => (e.state === "HELD") === (e.ending === null), {
    message: "an episode has an ending exactly when it is no longer held",
    path: ["ending"],
  });
export type CustodyEpisode = z.infer<typeof CustodyEpisodeSchema>;

export const PersonCustodySchema = z
  .strictObject({
    ledger_id: EntityId,
    unit_id: EntityId,
    /** in the order they began; only the last may still be open */
    episodes: z.array(CustodyEpisodeSchema).min(1),
    committer: z.strictObject({
      owner: z.literal(OWNER_WORLD_STATE),
      facet: z.literal(FACET_WORLD_PERSON_CUSTODY),
    }),
  })
  .superRefine((c, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: "custom", message, path: ["episodes"] });
    if (c.episodes.slice(0, -1).some((e) => e.state === "HELD"))
      bad("a person is held once at a time: only the last episode may still be open");
    if (new Set(c.episodes.map((e) => e.cause.event_id)).size !== c.episodes.length)
      bad("an event opens at most one episode for a person, ever");
  });
export type PersonCustody = z.infer<typeof PersonCustodySchema>;

/** The episode that still stands open, whatever has become of the person since: a death is recorded elsewhere. */
export const openEpisode = (custody: PersonCustody | undefined): CustodyEpisode | undefined => {
  const last = custody?.episodes.at(-1);
  return last?.state === "HELD" ? last : undefined;
};
