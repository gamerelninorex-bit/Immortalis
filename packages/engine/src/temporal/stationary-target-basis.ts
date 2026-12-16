/**
 * T-ACT2-R1 stationary-target basis: the exact committed pins an ordinary active-PC target advance judged its bound PC stationary from.
 *
 * The trusted gateway derives it from live state (the derivation and the exact-pin re-proof live with the movement owner) and hands it,
 * opaque and branded, to the coordinator, which carries it in the durable OPENING group's exact reads and provenance dependencies,
 * adjoining the existing clock prerequisite. This module is only the issuing seal: a basis not issued here is refused.
 */
export interface StationaryTargetBasis {
  readonly pc_id: string;
  readonly reads: readonly { readonly key: string; readonly version: number }[];
  readonly depends_on: readonly string[];
}

const issued = new WeakSet<object>();

/** Issues the branded basis. Importable by path for the movement owner's derivation only; the engine index does not export it. */
export function issueStationaryTargetBasis(parts: {
  readonly pc_id: string;
  readonly reads: readonly { readonly key: string; readonly version: number }[];
  readonly depends_on: readonly string[];
}): StationaryTargetBasis {
  const basis: StationaryTargetBasis = Object.freeze({
    pc_id: parts.pc_id,
    reads: Object.freeze([...parts.reads]),
    depends_on: Object.freeze([...new Set(parts.depends_on)]),
  });
  issued.add(basis);
  return basis;
}

/** Whether `basis` is one this module issued (the coordinator accepts no other). */
export const isIssuedStationaryTargetBasis = (basis: StationaryTargetBasis): boolean =>
  issued.has(basis);
