import { z } from "zod";
import { OWNER_MILITARY } from "./military.ts";
import { AssemblyRulingSchema, UnitIdsSchema } from "./population-commitment.ts";
import {
  ConsequenceRegisterSchema,
  OWNER_POPULATION,
  type ConsequenceEnvelope,
  type ConsequenceRegister,
} from "./population.ts";
import { CanonicalTimeSchema } from "./temporal.ts";
import { EntityId, Text } from "./world-foundation.ts";

/**
 * FORCE-2a — what Military records when the GM rules that named members of a formation died.
 *
 * Governing sources (exact pins live in the owner registry and spec/f027/spec-lock.json):
 *   WS-009 Military Draft v1 with the F-018 MA-1 overlay  §§2, 4 (Military is the causal owner of a loss and Population consumes it)
 *   WS-001 Population, Labor & Migration (Draft 3)        §1 typed exits, §32 ordinary reconciliation close with PCB-01
 *   F-017 Whole-Engine Dependency Graph v0.3              §5.6, CG-5 (one event is one allocation, never split)
 *   FORCE-2a brief, revision 3                            T1, T2, T5, T7, D1-D3
 *
 * Two records for one ledger, always written together. The force-event record says what happened, to whom, in which formation, on whose
 * ruling and when. The loss register carries the same deaths in Population's existing consequence-register shape, with no field added, so
 * that Population's own later count consumes them. Neither holds a number, an odds figure, an injury or anything about how the living do.
 */
export const FACET_MILITARY_LOSS = "military_loss";

/** One of each for a ledger, at a fixed key: any reader finds them by point read, and none has to be told where to look. */
export const militaryForceEventsKey = (ledgerId: string): string =>
  `military/force-events/${ledgerId}`;
export const militaryLossRegisterKey = (ledgerId: string): string => `military/losses/${ledgerId}`;

/** The causal adapter label of every entry: an outcome the GM adjudicated, not one that a mechanic resolved. */
export const MILITARY_LOSS_ADAPTER = "gm-adjudicated-military-loss";

export const ForceEventSchema = z.strictObject({
  /** the commit group that recorded it */
  event_id: EntityId,
  /** the formation whose own members died; a detachment is its own formation */
  formation_id: EntityId,
  unit_ids: UnitIdsSchema.min(1, "a loss names at least one unit"),
  /** what happened, in the GM's words */
  statement: Text,
  /** the GM's explicit ruling that these people died of it: the same adjudication a muster carries */
  ruling: AssemblyRulingSchema,
  /** the canonical time it was ruled at, taken by the engine */
  at: CanonicalTimeSchema,
});
export type ForceEvent = z.infer<typeof ForceEventSchema>;

export const ForceEventRecordSchema = z
  .strictObject({
    ledger_id: EntityId,
    /** in the order they were ruled; only ever appended to */
    events: z.array(ForceEventSchema).min(1),
    committer: z.strictObject({
      owner: z.literal(OWNER_MILITARY),
      facet: z.literal(FACET_MILITARY_LOSS),
    }),
  })
  .superRefine((r, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: "custom", message, path: ["events"] });
    if (new Set(r.events.map((e) => e.event_id)).size !== r.events.length)
      bad("an event is recorded once");
    const dead = r.events.flatMap((e) => e.unit_ids);
    if (new Set(dead).size !== dead.length) bad("nobody dies twice");
  });
export type ForceEventRecord = z.infer<typeof ForceEventRecordSchema>;

/** The loss register is the existing consequence register and nothing more. */
export const MilitaryLossRegisterSchema = ConsequenceRegisterSchema;

/** One death's identity as Population consumes it. */
export const lossEnvelopeId = (eventId: string, unitId: string): string => `${eventId}:${unitId}`;

const cessation = (ledgerId: string, event: ForceEvent, unitId: string): ConsequenceEnvelope => ({
  envelope_id: lossEnvelopeId(event.event_id, unitId),
  causing_event: { owner: OWNER_MILITARY, event_id: event.event_id },
  affected: { ledger_id: ledgerId, unit_ids: [unitId] },
  basis: { at: event.at },
  consequence: {
    kind: "EXIT",
    adapter: MILITARY_LOSS_ADAPTER,
    disposition: "CESSATION",
    unit_id: unitId,
    continuity_ref: null,
  },
  writer: { owner: OWNER_MILITARY },
  downstream_consumer: { owner: OWNER_POPULATION, ledger_id: ledgerId },
});

/** The register once `event` is recorded: every earlier entry as it is, and exactly one cessation for each unit of the event. */
export const registerAfterLoss = (
  ledgerId: string,
  earlier: readonly ConsequenceEnvelope[],
  event: ForceEvent,
): ConsequenceRegister => ({
  ledger_id: ledgerId,
  envelopes: [...earlier, ...event.unit_ids.map((u) => cessation(ledgerId, event, u))].sort(
    (a, b) => (a.envelope_id < b.envelope_id ? -1 : 1),
  ),
});
