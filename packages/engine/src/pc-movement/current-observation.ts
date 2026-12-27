import {
  ORIGINAL_ACTIVATION,
  LogisticsTransferSchema,
  logisticsTransferKey,
  PLAYER_CHARACTER_BINDING_KEY,
  PcPhysicalLocusCustodySchema,
  PlayerCharacterBindingSchema,
  isObservationArrivalKey,
  worldEntityTransitionKey,
  worldPcLocusCustodyKey,
  type OwnerFact,
} from "@immortalis/contracts";
import { resolveEntityLocus } from "../logistics/locus.ts";
import { stationaryEligible } from "./derive.ts";

export const CURRENT_OBSERVATION_UNAVAILABLE_MESSAGE = "the current observation is not available";

type FactSource = { getFact(key: string): OwnerFact | undefined };
type Pin = { readonly fact_key: string; readonly version: number };
type ObservationBasis =
  { kind: "HOME" } | { kind: "ARRIVED"; arrival: OwnerFact } | { kind: "REFUSED" };

/**
 * The live basis for a new observation, viewing ruling or earned event, evaluated against the operation's prestate.
 * Original first-activation custody must resolve to its own stationary origin or the destination of a fully settled
 * authored journey. Transit, pending retirement and an unreadable or rival position refuse.
 *
 * Other custody passes through to the caller's own checks. Replay uses the prestate of each publication, so a later
 * move cannot invalidate a committed look. The common refusal message reveals no movement phase.
 */
export function currentObservationBasis(source: FactSource, pcId: string): ObservationBasis {
  try {
    const custody = PcPhysicalLocusCustodySchema.safeParse(
      source.getFact(worldPcLocusCustodyKey(pcId))?.value,
    );
    if (!custody.success || custody.data.basis.established_from !== ORIGINAL_ACTIVATION)
      return { kind: "HOME" };
    const origin = custody.data.stationary_locus;
    const world = origin.world.entity_id;
    const at = resolveEntityLocus(source, world, pcId);
    if (
      at?.phase === "STATIONARY_AT_ORIGIN" &&
      at.authority === "WORLD_STATE" &&
      at.stationary?.locus.entity_id === origin.locus.entity_id &&
      at.stationary.world.entity_id === world &&
      LogisticsTransferSchema.safeParse(source.getFact(logisticsTransferKey(world, pcId))?.value)
        .data?.state.status !== "RETIRED"
    )
      return { kind: "HOME" };
    if (at?.phase === "DESTINATION_COMMITTED") {
      const binding = PlayerCharacterBindingSchema.safeParse(
        source.getFact(PLAYER_CHARACTER_BINDING_KEY)?.value,
      );
      const arrival = source.getFact(worldEntityTransitionKey(world, pcId));
      if (
        arrival &&
        binding.success &&
        binding.data.active_pc.entity_id === pcId &&
        stationaryEligible((key) => source.getFact(key), pcId, binding.data, custody.data, at)
      )
        return { kind: "ARRIVED", arrival };
    }
  } catch {
    // A failed read never supplies a lawful arrival or origin.
  }
  return { kind: "REFUSED" };
}

/** With cited premises, also require that they belong to the live basis. */
export function currentObservationRefused(
  source: FactSource,
  pcId: string,
  refs?: readonly Pin[],
): boolean {
  const basis = currentObservationBasis(source, pcId);
  if (basis.kind === "REFUSED") return true;
  if (!refs) return false;
  const cited = refs.at(-1);
  return basis.kind === "ARRIVED"
    ? cited?.fact_key !== basis.arrival.key || cited.version !== basis.arrival.version
    : isObservationArrivalKey(cited?.fact_key);
}

export function activePcCurrentObservationRefused(
  source: FactSource,
  refs?: readonly Pin[],
): boolean {
  const binding = PlayerCharacterBindingSchema.safeParse(
    source.getFact(PLAYER_CHARACTER_BINDING_KEY)?.value,
  );
  return (
    binding.success && currentObservationRefused(source, binding.data.active_pc.entity_id, refs)
  );
}
