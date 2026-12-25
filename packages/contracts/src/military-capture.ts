import { z } from "zod";
import { OWNER_MILITARY } from "./military.ts";
import { AssemblyRulingSchema, UnitIdsSchema } from "./population-commitment.ts";
import { CanonicalTimeSchema } from "./temporal.ts";
import { EntityId, Text } from "./world-foundation.ts";

/**
 * FORCE-2b — what Military records when the GM rules that named members of a formation were taken.
 *
 * Governing sources (exact pins live in the owner registry):
 *   WS-009 Military Draft v1 with the F-018 MA-1 overlay  §§2, 4 (Military is the causal owner of its own force event), §15
 *   F22-MAT-1 (ratified repair)                           §3.3, §4.2 (cause first; the causing owner never writes custody), §5
 *   FORCE-2b brief, revision 2                            C1, C2, D1-D4
 *
 * One record for one ledger. An event says who was taken, from which formation, how they are restrained in words, on whose ruling and when.
 * It is a cause and holds nobody: whether a person is held is World-State's record alone (`person-custody.ts`). It names no captor and no
 * place, because this slice is only for a holder the campaign does not record.
 */
export const FACET_MILITARY_CAPTURE = "military_capture";

/** One for a ledger, at a fixed key: any reader finds it by point read, and none has to be told where to look. */
export const militaryCaptureEventsKey = (ledgerId: string): string =>
  `military/capture-events/${ledgerId}`;

export const CaptureEventSchema = z.strictObject({
  /** the commit group that recorded it */
  event_id: EntityId,
  /** the formation whose own members were taken; a detachment is its own formation */
  formation_id: EntityId,
  unit_ids: UnitIdsSchema.min(1, "a capture names at least one unit"),
  /** what happened, in the GM's words */
  statement: Text,
  /** how these people are held, in the GM's words: never a type, a place or a legal status */
  restraint: Text,
  /** the GM's explicit ruling that these people were taken: the same adjudication a muster carries */
  ruling: AssemblyRulingSchema,
  /** the canonical time it was ruled at, taken by the engine */
  at: CanonicalTimeSchema,
});
export type CaptureEvent = z.infer<typeof CaptureEventSchema>;

export const CaptureEventRecordSchema = z
  .strictObject({
    ledger_id: EntityId,
    /** in the order they were ruled; only ever appended to. A person can be taken again, so one may be named by several */
    events: z.array(CaptureEventSchema).min(1),
    committer: z.strictObject({
      owner: z.literal(OWNER_MILITARY),
      facet: z.literal(FACET_MILITARY_CAPTURE),
    }),
  })
  .refine((r) => new Set(r.events.map((e) => e.event_id)).size === r.events.length, {
    message: "an event is recorded once",
    path: ["events"],
  });
export type CaptureEventRecord = z.infer<typeof CaptureEventRecordSchema>;
