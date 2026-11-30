import {
  CanonicalTimeSchema,
  ConsequenceEnvelopeSchema,
  PopulationBasisSchema,
  compareTime,
  fail,
  ok,
  worldLocusKey,
  worldProfileKey,
  type CanonicalTime,
  type ConsequenceEnvelope,
  type PopulationBasis,
  type Result,
} from "@immortalis/contracts";
import {
  applyEnvelopes,
  eligibleEnvelopes,
  type Applied,
  type DeriveErrorCode,
} from "../../packages/engine/src/population/derive.ts";

type LegProposal = {
  readonly ledger: PopulationBasis;
  readonly envelope: ConsequenceEnvelope | null;
};

export interface SettlementPairProposal {
  readonly origin: LegProposal;
  readonly destination: LegProposal;
  readonly resolution_point: CanonicalTime;
  // Proposed observations only. RC-08 has no field that proves realized settlement.
  readonly movement:
    | { readonly kind: "TRANSIT" | "RETURN" | "UNRESOLVED" }
    | {
        readonly kind: "PERMANENT_SETTLEMENT";
        readonly causing_event: ConsequenceEnvelope["causing_event"];
        readonly effective_at: CanonicalTime;
        readonly unit_id: string;
        readonly origin_residence: string;
        readonly destination_residence: string;
        readonly presence: string;
      };
}

interface LegProjection {
  readonly ledger_id: string;
  readonly opening_basis: PopulationBasis["basis_stamp"];
  readonly envelope: ConsequenceEnvelope;
  readonly opening_count: number;
  readonly closing_count: number;
  readonly application: Applied;
}

interface SettlementPairCandidate {
  readonly kind: "SETTLEMENT_PAIR_CANDIDATE";
  readonly resolution_point: CanonicalTime;
  readonly origin: LegProjection;
  readonly destination: LegProjection;
  readonly aggregate_count: number;
}

type SettlementError =
  | DeriveErrorCode
  | "PAIR_REQUIRED"
  | "LEDGER_INVALID"
  | "PAIR_MISMATCH"
  | "ALREADY_CONSUMED"
  | "BASIS_OUTSIDE_OPENING_CUT"
  | "SETTLEMENT_EVIDENCE_INVALID"
  | "BURDEN_ALLOCATION_CHANGE";

function openingPoint(ledger: PopulationBasis): CanonicalTime {
  const basis = ledger.basis_stamp.basis;
  return basis.kind === "ESTABLISHMENT" ? basis.point : basis.resolution_point;
}

function localityKeysMatch(ledger: PopulationBasis): boolean {
  const { world, locus } = ledger.locality;
  return (
    world.fact_key === worldProfileKey(world.entity_id) &&
    locus.fact_key === worldLocusKey(world.entity_id, locus.entity_id)
  );
}

/**
 * Prospective WS-001 §1 arithmetic over two supplied RC-12 snapshots and two proposed RC-08 legs.
 * A candidate carries no register provenance, stage, ledger version or publication authority. A
 * consumed leg requires recovery from durable owner/Population history, which this function cannot read.
 */
export function deriveSettlementPairCandidate(
  input: SettlementPairProposal,
): Result<SettlementPairCandidate, SettlementError> {
  if (input.origin.envelope == null || input.destination.envelope == null) {
    return fail("PAIR_REQUIRED", "settlement requires both a proposed exit and a proposed entry");
  }
  const exit = ConsequenceEnvelopeSchema.safeParse(input.origin.envelope);
  const entry = ConsequenceEnvelopeSchema.safeParse(input.destination.envelope);
  if (!exit.success || !entry.success) {
    return fail("ENVELOPE_INVALID", "both legs must satisfy RC-08", {
      origin: exit.success ? [] : exit.error.issues,
      destination: entry.success ? [] : entry.error.issues,
    });
  }
  const origin = PopulationBasisSchema.safeParse(input.origin.ledger);
  const destination = PopulationBasisSchema.safeParse(input.destination.ledger);
  if (!origin.success || !destination.success) {
    return fail("LEDGER_INVALID", "both opening ledgers must satisfy the exact RC-12 basis", {
      origin: origin.success ? [] : origin.error.issues,
      destination: destination.success ? [] : destination.error.issues,
    });
  }

  const from = origin.data;
  const to = destination.data;
  const debit = exit.data;
  const credit = entry.data;
  const leaving = debit.consequence;
  const arriving = credit.consequence;
  if (
    from.ledger_id === to.ledger_id ||
    from.unit_class !== to.unit_class ||
    from.locality.world.entity_id !== to.locality.world.entity_id ||
    !localityKeysMatch(from) ||
    !localityKeysMatch(to) ||
    debit.downstream_consumer.ledger_id !== from.ledger_id ||
    credit.downstream_consumer.ledger_id !== to.ledger_id
  ) {
    return fail("PAIR_MISMATCH", "the legs must address distinct compatible ledgers in one world");
  }
  if (
    leaving.kind !== "EXIT" ||
    leaving.disposition !== "REVERSIBLE_MEMBERSHIP_EXIT" ||
    arriving.kind !== "ENTRY" ||
    leaving.unit_id !== arriving.unit.unit_id ||
    debit.envelope_id === credit.envelope_id ||
    debit.causing_event.owner !== credit.causing_event.owner ||
    debit.causing_event.event_id !== credit.causing_event.event_id ||
    debit.writer.owner !== debit.causing_event.owner ||
    credit.writer.owner !== credit.causing_event.owner
  ) {
    return fail(
      "PAIR_MISMATCH",
      "the legs must be distinct reversible-exit and entry envelopes for one unit and causal writer/event",
    );
  }

  const exitConsumed = from.consumed_envelopes.includes(debit.envelope_id);
  const entryConsumed = to.consumed_envelopes.includes(credit.envelope_id);
  const consumedAtWrongLedger =
    from.consumed_envelopes.includes(credit.envelope_id) ||
    to.consumed_envelopes.includes(debit.envelope_id);
  if (exitConsumed || entryConsumed || consumedAtWrongLedger) {
    return fail("ALREADY_CONSUMED", "a consumed identity needs durable reconciliation evidence", {
      exit_consumed_at_origin: exitConsumed,
      entry_consumed_at_destination: entryConsumed,
      consumed_at_wrong_ledger: consumedAtWrongLedger,
    });
  }

  const cut = debit.basis.at;
  const cuts = compareTime(cut, credit.basis.at);
  const point = CanonicalTimeSchema.safeParse(input.resolution_point);
  const fromCut = compareTime(openingPoint(from), cut);
  const toCut = compareTime(openingPoint(to), cut);
  if (!point.success || cuts === null || fromCut === null || toCut === null) {
    return fail(
      "BASIS_INCOMPARABLE",
      "the opening, effective and resolution cuts must be comparable",
    );
  }
  if (cuts !== 0) return fail("PAIR_MISMATCH", "both legs must have the same effective cut");
  if (fromCut !== -1 || toCut !== -1) {
    return fail(
      "BASIS_OUTSIDE_OPENING_CUT",
      "the effective cut must follow both opening snapshots",
    );
  }
  const originEligible = eligibleEnvelopes([debit], from, point.data);
  if (!originEligible.ok) return originEligible;
  const destinationEligible = eligibleEnvelopes([credit], to, point.data);
  if (!destinationEligible.ok) return destinationEligible;
  if (originEligible.value.length !== 1 || destinationEligible.value.length !== 1) {
    return fail("BASIS_OUTSIDE_OPENING_CUT", "both legs must be effective by the resolution point");
  }

  const member = from.units.find((unit) => unit.unit_id === leaving.unit_id);
  if (!member) return fail("UNIT_ABSENT", "the origin does not account for the departing unit");
  const originIds = new Set(from.units.map((unit) => unit.unit_id));
  const overlap = to.units.find((unit) => originIds.has(unit.unit_id));
  if (overlap) {
    return fail("DUPLICATE_UNIT", "the opening resident populations must be disjoint", {
      unit_id: overlap.unit_id,
    });
  }

  const movement = input.movement;
  const settled = arriving.unit;
  if (
    movement?.kind !== "PERMANENT_SETTLEMENT" ||
    movement.causing_event?.owner !== debit.causing_event.owner ||
    movement.causing_event?.event_id !== debit.causing_event.event_id ||
    movement.unit_id !== member.unit_id ||
    !CanonicalTimeSchema.safeParse(movement.effective_at).success ||
    compareTime(movement.effective_at, cut) !== 0 ||
    movement.origin_residence !== member.residence ||
    movement.destination_residence !== settled.residence ||
    movement.presence !== settled.presence ||
    // RC-12 supplies an exact locus reference, but no mapping from arbitrary place labels to loci.
    member.residence !== from.locality.locus.entity_id ||
    settled.residence !== to.locality.locus.entity_id ||
    member.residence === settled.residence ||
    settled.presence !== settled.residence
  ) {
    return fail(
      "SETTLEMENT_EVIDENCE_INVALID",
      "the proposal must describe realized settlement at the destination for this unit, event and cut",
    );
  }
  if (member.burden_allocation !== settled.burden_allocation) {
    return fail(
      "BURDEN_ALLOCATION_CHANGE",
      "settlement alone does not establish a change in recorded burden allocation",
    );
  }

  const originApplied = applyEnvelopes(from.units, originEligible.value);
  if (!originApplied.ok) return originApplied;
  const destinationApplied = applyEnvelopes(to.units, destinationEligible.value);
  if (!destinationApplied.ok) return destinationApplied;
  return ok({
    kind: "SETTLEMENT_PAIR_CANDIDATE",
    resolution_point: point.data,
    origin: {
      ledger_id: from.ledger_id,
      opening_basis: from.basis_stamp,
      envelope: debit,
      opening_count: from.count.count,
      closing_count: originApplied.value.units.length,
      application: originApplied.value,
    },
    destination: {
      ledger_id: to.ledger_id,
      opening_basis: to.basis_stamp,
      envelope: credit,
      opening_count: to.count.count,
      closing_count: destinationApplied.value.units.length,
      application: destinationApplied.value,
    },
    aggregate_count: originApplied.value.units.length + destinationApplied.value.units.length,
  });
}
