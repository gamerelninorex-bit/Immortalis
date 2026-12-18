import {
  ORIGINAL_ACTIVATION,
  PLAYER_CHARACTER_BINDING_KEY,
  PcPhysicalLocusCustodySchema,
  PlayerCharacterBindingSchema,
  worldPcLocusCustodyKey,
  type OwnerFact,
} from "@immortalis/contracts";
import { resolveEntityLocus } from "../logistics/locus.ts";

/**
 * ACT-2 A3 / D1 (T1): the ONE statement of when a NEW native current observation, viewing or observation event of the active PC is
 * refused. A PC whose physical-locus custody is ORIGINAL first-activation is observed natively only where that custody stationarily
 * states it is: when the operation's ACTUAL prestate resolves its locus (`resolveEntityLocus`, the one lawful answer) to a unique
 * lawful STATIONARY_AT_ORIGIN of the custody's own locus. Anything else refuses: in transfer, destination committed with retirement
 * pending, destination committed (settled), and an absent, rival or malformed resolution. D1 grants no sensory authority at a
 * destination, so there is none to publish after travel.
 *
 * It is a refusal of NEW publication only and takes the facts as they stand at the operation: an old, fully committed record keeps
 * its own historical truth (nothing here is evaluated by final-map verification), and a handover custody, or a PC without custody, is
 * not this guard's subject. Callers surface the existing generic unavailable result, so no phase text can disclose hidden state.
 */
export const CURRENT_OBSERVATION_UNAVAILABLE_MESSAGE = "the current observation is not available";

type FactSource = { getFact(key: string): OwnerFact | undefined };

export function currentObservationRefused(source: FactSource, pcId: string): boolean {
  const custodyFact = source.getFact(worldPcLocusCustodyKey(pcId));
  if (custodyFact === undefined) return false;
  const custody = PcPhysicalLocusCustodySchema.safeParse(custodyFact.value);
  if (!custody.success || custody.data.basis.established_from !== ORIGINAL_ACTIVATION) return false;
  try {
    const at = resolveEntityLocus(source, custody.data.stationary_locus.world.entity_id, pcId);
    return !(
      at !== undefined &&
      at.phase === "STATIONARY_AT_ORIGIN" &&
      at.authority === "WORLD_STATE" &&
      at.stationary !== null &&
      at.stationary.locus.entity_id === custody.data.stationary_locus.locus.entity_id &&
      at.stationary.world.entity_id === custody.data.stationary_locus.world.entity_id
    );
  } catch {
    // a resolution that cannot be read is never a lawful origin
    return true;
  }
}

/**
 * The same refusal for the ACTIVE PC the committed binding names (an observation event names no PC of its own): a missing or unreadable
 * binding is not this guard's subject, so it refuses nothing here (the event's own checks judge it).
 */
export function activePcCurrentObservationRefused(source: FactSource): boolean {
  const binding = PlayerCharacterBindingSchema.safeParse(
    source.getFact(PLAYER_CHARACTER_BINDING_KEY)?.value,
  );
  return binding.success && currentObservationRefused(source, binding.data.active_pc.entity_id);
}
