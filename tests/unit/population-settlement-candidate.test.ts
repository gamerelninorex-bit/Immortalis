import { describe, expect, it } from "vitest";
import {
  ConsequenceRegisterSchema,
  OWNER_POPULATION,
  POPULATION_CLOSE_BASIS,
  burdenLocus,
  canonicalJson,
  worldLocusKey,
  worldProfileKey,
  type ConsequenceEnvelope,
  type PopulationBasis,
  type PopulationUnit,
} from "@immortalis/contracts";
import { sha256Text } from "../../packages/engine/src/hash.ts";
import {
  deriveSettlementPairCandidate,
  type SettlementPairProposal,
} from "../../packages/engine/candidates/population/settlement-candidate.ts";
import { SYNTH_CAUSE_OWNER, at, envelope, unit } from "@immortalis/testkit";

const originId = "settlement-origin";
const destinationId = "settlement-destination";
const originPlace = "origin-place";
const destinationPlace = "destination-place";
const movingId = "unit-moving";
const effectiveAt = at(120);

function ledger(ledger_id: string, locus: string, units: PopulationUnit[]): PopulationBasis {
  const world = "settlement-fixture-world";
  return {
    ledger_id,
    unit_class: "synthetic-unit-class",
    count_custodian: OWNER_POPULATION,
    locality: {
      world: { entity_id: world, fact_key: worldProfileKey(world) },
      locus: { entity_id: locus, fact_key: worldLocusKey(world, locus) },
    },
    overlap: "DISJOINT_RESIDENT_POPULATION",
    units,
    count: { semantics: "EXACT", count: units.length },
    consumed_envelopes: [],
    basis_stamp: { basis: { kind: "ESTABLISHMENT", point: at(100) }, constituents: [] },
  };
}

// Proposed fixture data only. The synthetic identity is never registered or used to author a fact.
function proposal(burden: string | null = null) {
  const causing_event = { owner: SYNTH_CAUSE_OWNER, event_id: "proposed-settlement-event" };
  const moving = unit(movingId, originPlace, destinationPlace, burden);
  const settled = unit(movingId, destinationPlace, destinationPlace, burden);
  const from = ledger(originId, originPlace, [unit("unit-left", originPlace, "away"), moving]);
  const to = ledger(destinationId, destinationPlace, [
    unit("unit-right", destinationPlace, destinationPlace, "third-place"),
  ]);
  return {
    origin: {
      ledger: from,
      envelope: envelope(
        "proposed-origin-exit",
        originId,
        {
          kind: "EXIT",
          adapter: "proposed-emigration",
          disposition: "REVERSIBLE_MEMBERSHIP_EXIT",
          continuity_ref: "original-unit-continuity",
          unit_id: movingId,
        },
        effectiveAt,
        { causing_event },
      ),
    },
    destination: {
      ledger: to,
      envelope: envelope(
        "proposed-destination-entry",
        destinationId,
        { kind: "ENTRY", adapter: "proposed-immigration", unit: settled },
        effectiveAt,
        { causing_event },
      ),
    },
    resolution_point: effectiveAt,
    movement: {
      kind: "PERMANENT_SETTLEMENT",
      causing_event,
      effective_at: effectiveAt,
      unit_id: movingId,
      origin_residence: originPlace,
      destination_residence: destinationPlace,
      presence: destinationPlace,
    },
  } satisfies SettlementPairProposal;
}

function refuse(input: SettlementPairProposal, code: string) {
  const before = structuredClone(input);
  const result = deriveSettlementPairCandidate(input);
  expect(result).toMatchObject({ ok: false, error: { code } });
  expect(result).not.toHaveProperty("value");
  expect(input).toEqual(before);
  return result;
}

describe("prospective exact permanent settlement", () => {
  it("derives both legs at one cut, preserves continuity and unrelated units, and conserves the total", () => {
    const input = proposal();
    const before = structuredClone(input);
    const result = deriveSettlementPairCandidate(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const { origin, destination, aggregate_count } = result.value;
    expect(result.value.kind).toBe("SETTLEMENT_PAIR_CANDIDATE");
    expect(result.value.resolution_point).toEqual(effectiveAt);
    expect([origin.opening_count, origin.closing_count]).toEqual([2, 1]);
    expect([destination.opening_count, destination.closing_count]).toEqual([1, 2]);
    expect(aggregate_count).toBe(3);
    expect(origin.application).toEqual({
      units: [unit("unit-left", originPlace, "away")],
      entries: [],
      exits: [
        {
          envelope_id: "proposed-origin-exit",
          effective_at: effectiveAt,
          causing_event: input.movement.causing_event,
          adapter: "proposed-emigration",
          unit_id: movingId,
          disposition: "REVERSIBLE_MEMBERSHIP_EXIT",
          continuity_ref: "original-unit-continuity",
        },
      ],
      consumed: ["proposed-origin-exit"],
    });
    expect(destination.application).toEqual({
      units: [
        unit(movingId, destinationPlace, destinationPlace),
        unit("unit-right", destinationPlace, destinationPlace, "third-place"),
      ],
      entries: [
        {
          envelope_id: "proposed-destination-entry",
          effective_at: effectiveAt,
          causing_event: input.movement.causing_event,
          adapter: "proposed-immigration",
          unit_id: movingId,
        },
      ],
      exits: [],
      consumed: ["proposed-destination-entry"],
    });
    expect(input).toEqual(before);
    expect(deriveSettlementPairCandidate(input)).toStrictEqual(result);

    // Exact UTF-8 receipts over the inline proposal and result, using the engine's canonical JSON.
    const bytes = [input, result.value].map(canonicalJson);
    expect(bytes.map((value) => [Buffer.byteLength(value), sha256Text(value)]))
      .toMatchInlineSnapshot(`
      [
        [
          3007,
          "43cba86ab580647b38914e8cdfe65893eb4e976bb6bf9c8905eb09591b9108ba",
        ],
        [
          2748,
          "409fed4b074a8e706414bffd432083fab9d9af823c56c53153e92ca7d54af1f5",
        ],
      ]
    `);
  });

  it("keeps a known explicit burden allocation separate from destination residence and presence", () => {
    const result = deriveSettlementPairCandidate(proposal("third-place"));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const member = result.value.destination.application.units.find((u) => u.unit_id === movingId);
    expect(member).toEqual(unit(movingId, destinationPlace, destinationPlace, "third-place"));
    expect(member && burdenLocus(member)).toBe("third-place");
  });

  it("counts unallocated burden at the recorded presence before and after", () => {
    const input = proposal();
    const member = unit(movingId, originPlace, originPlace);
    input.origin.ledger.units[1] = member;
    expect(burdenLocus(member)).toBe(originPlace);
    const result = deriveSettlementPairCandidate(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const settled = result.value.destination.application.units.find((u) => u.unit_id === movingId);
    expect(settled?.burden_allocation).toBeNull();
    expect(settled && burdenLocus(settled)).toBe(destinationPlace);
  });

  it("uses two representable single-ledger RC-08 carriers; one register cannot carry the pair", () => {
    const { origin, destination } = proposal();
    expect(
      ConsequenceRegisterSchema.safeParse({ ledger_id: originId, envelopes: [origin.envelope] })
        .success,
    ).toBe(true);
    expect(
      ConsequenceRegisterSchema.safeParse({
        ledger_id: destinationId,
        envelopes: [destination.envelope],
      }).success,
    ).toBe(true);
    expect(
      ConsequenceRegisterSchema.safeParse({
        ledger_id: destinationId,
        envelopes: [destination.envelope, origin.envelope],
      }).success,
    ).toBe(false);
  });

  it.each(["origin", "destination"] as const)("refuses a missing %s leg", (leg) => {
    const input = proposal();
    refuse({ ...input, [leg]: { ...input[leg], envelope: null } }, "PAIR_REQUIRED");
  });

  it("refuses absent origin membership and a preexisting destination member", () => {
    const input = proposal();
    const from = input.origin;
    const to = input.destination;
    refuse(
      { ...input, origin: { ...from, ledger: ledger(originId, originPlace, []) } },
      "UNIT_ABSENT",
    );
    const alreadyThere = unit(movingId, destinationPlace, destinationPlace);
    refuse(
      {
        ...input,
        destination: { ...to, ledger: ledger(destinationId, destinationPlace, [alreadyThere]) },
      },
      "DUPLICATE_UNIT",
    );
  });

  it("refuses an inexact ledger count, bad locality key, identical ledger, or the wrong ledger address", () => {
    const input = proposal();
    const { origin, destination } = input;
    const original = origin.ledger;
    refuse(
      {
        ...input,
        origin: { ...origin, ledger: { ...original, count: { semantics: "EXACT", count: 99 } } },
      },
      "LEDGER_INVALID",
    );
    const badLocus = { ...original.locality.locus, fact_key: "world/unrelated/locus/origin-place" };
    refuse(
      {
        ...input,
        origin: {
          ...origin,
          ledger: { ...original, locality: { ...original.locality, locus: badLocus } },
        },
      },
      "PAIR_MISMATCH",
    );
    refuse({ ...input, destination: { ...destination, ledger: original } }, "PAIR_MISMATCH");
    const e = destination.envelope;
    const wrongAddress = {
      ...e,
      affected: { ...e.affected, ledger_id: originId },
      downstream_consumer: { ...e.downstream_consumer, ledger_id: originId },
    };
    refuse({ ...input, destination: { ...destination, envelope: wrongAddress } }, "PAIR_MISMATCH");
  });

  it("refuses mismatched event identity, causal owner, declared writer, unit, cut and reused envelope ID", () => {
    const input = proposal();
    const e = input.destination.envelope;
    const otherOwner = "other-proposed-owner";
    const unexpectedUnit = unit("other-unit", destinationPlace, destinationPlace);
    const variants: ConsequenceEnvelope[] = [
      { ...e, causing_event: { ...e.causing_event, event_id: "another-event" } },
      {
        ...e,
        causing_event: { ...e.causing_event, owner: otherOwner },
        writer: { owner: otherOwner },
      },
      { ...e, writer: { owner: otherOwner } },
      {
        ...e,
        affected: { ...e.affected, unit_ids: [unexpectedUnit.unit_id] },
        consequence: { kind: "ENTRY", adapter: "proposed-immigration", unit: unexpectedUnit },
      },
      { ...e, basis: { at: at(119) } },
      { ...e, envelope_id: input.origin.envelope.envelope_id },
    ];
    for (const changed of variants) {
      refuse(
        { ...input, destination: { ...input.destination, envelope: changed } },
        "PAIR_MISMATCH",
      );
    }
  });

  it("refuses cessation, missing continuity, and Population-authored legs", () => {
    const input = proposal();
    const e = input.origin.envelope;
    const consequence = {
      kind: "EXIT",
      adapter: "proposed-emigration",
      unit_id: movingId,
      continuity_ref: null,
    } as const;
    refuse(
      {
        ...input,
        origin: {
          ...input.origin,
          envelope: { ...e, consequence: { ...consequence, disposition: "CESSATION" } },
        },
      },
      "PAIR_MISMATCH",
    );
    refuse(
      {
        ...input,
        origin: {
          ...input.origin,
          envelope: {
            ...e,
            consequence: { ...consequence, disposition: "REVERSIBLE_MEMBERSHIP_EXIT" },
          },
        },
      },
      "ENVELOPE_INVALID",
    );
    refuse(
      {
        ...input,
        origin: { ...input.origin, envelope: { ...e, writer: { owner: OWNER_POPULATION } } },
      },
      "ENVELOPE_INVALID",
    );
  });

  it("refuses future, incomparable, or already-past opening cuts", () => {
    const input = proposal();
    refuse({ ...input, resolution_point: at(119) }, "BASIS_OUTSIDE_OPENING_CUT");
    const incomparable = { unit: "unrelated-time", value: 120 };
    refuse({ ...input, resolution_point: incomparable }, "BASIS_INCOMPARABLE");
    for (const [point, reason] of [
      [at(121), "BASIS_OUTSIDE_OPENING_CUT"],
      [effectiveAt, "BASIS_OUTSIDE_OPENING_CUT"],
      [incomparable, "BASIS_INCOMPARABLE"],
    ] as const) {
      const opening = {
        ...input.origin.ledger,
        basis_stamp: { basis: { kind: "ESTABLISHMENT", point } as const, constituents: [] },
      };
      refuse({ ...input, origin: { ...input.origin, ledger: opening } }, reason);
    }
  });

  it.each([
    [true, false],
    [false, true],
    [true, true],
  ])(
    "withholds both projections after observed consumption (origin %s, destination %s)",
    (exitConsumed, entryConsumed) => {
      const input = proposal();
      const applied = (
        base: PopulationBasis,
        envelopeId: string,
        units: PopulationUnit[],
      ): PopulationBasis => ({
        ...base,
        units,
        count: { semantics: "EXACT", count: units.length },
        consumed_envelopes: [envelopeId],
        basis_stamp: {
          basis: {
            kind: "RECONCILIATION_CLOSE",
            close_basis: POPULATION_CLOSE_BASIS,
            resolution_point: effectiveAt,
          },
          constituents: [],
        },
      });
      const { origin, destination } = input;
      if (exitConsumed) {
        origin.ledger = applied(origin.ledger, origin.envelope.envelope_id, [
          unit("unit-left", originPlace, "away"),
        ]);
      }
      if (entryConsumed) {
        destination.ledger = applied(destination.ledger, destination.envelope.envelope_id, [
          unit(movingId, destinationPlace, destinationPlace),
          ...destination.ledger.units,
        ]);
      }
      const result = refuse(input, "ALREADY_CONSUMED");
      expect(result).toMatchObject({
        error: {
          details: {
            exit_consumed_at_origin: exitConsumed,
            entry_consumed_at_destination: entryConsumed,
          },
        },
      });
    },
  );

  it.each(["TRANSIT", "RETURN", "UNRESOLVED"] as const)(
    "does not convert %s into settlement",
    (kind) => {
      refuse({ ...proposal(), movement: { kind } }, "SETTLEMENT_EVIDENCE_INVALID");
    },
  );

  it("checks proposed residence, presence and realization evidence against the actual legs and opening member", () => {
    const input = proposal();
    for (const changed of [
      { origin_residence: "wrong-origin" },
      { destination_residence: "wrong-destination" },
      { presence: "a-transit-stop" },
      { effective_at: at(119) },
      { unit_id: "other-unit" },
      { causing_event: { ...input.movement.causing_event, event_id: "other-event" } },
    ]) {
      refuse(
        { ...input, movement: { ...input.movement, ...changed } },
        "SETTLEMENT_EVIDENCE_INVALID",
      );
    }
    const e = input.destination.envelope;
    const change = (residence: string, presence: string) =>
      ({
        ...input,
        destination: {
          ...input.destination,
          envelope: {
            ...e,
            consequence: {
              kind: "ENTRY",
              adapter: "proposed-immigration",
              unit: unit(movingId, residence, presence),
            },
          },
        },
        movement: { ...input.movement, destination_residence: residence, presence },
      }) satisfies SettlementPairProposal;
    refuse(change(originPlace, originPlace), "SETTLEMENT_EVIDENCE_INVALID");
    refuse(change(destinationPlace, "a-transit-stop"), "SETTLEMENT_EVIDENCE_INVALID");
    refuse(change("another-locus", "another-locus"), "SETTLEMENT_EVIDENCE_INVALID");
  });

  it("refuses missing burden inputs and changes without an authoritative allocation route", () => {
    const input = proposal("third-place");
    const e = input.destination.envelope;
    const change = (member: PopulationUnit): SettlementPairProposal => ({
      ...input,
      destination: {
        ...input.destination,
        envelope: {
          ...e,
          consequence: { kind: "ENTRY", adapter: "proposed-immigration", unit: member },
        },
      },
    });
    const member = unit(movingId, destinationPlace, destinationPlace);
    const missing = { ...member };
    Reflect.deleteProperty(missing, "burden_allocation");
    refuse(change(missing), "ENVELOPE_INVALID");
    refuse(change(member), "BURDEN_ALLOCATION_CHANGE");
    refuse(
      change(unit(movingId, destinationPlace, destinationPlace, destinationPlace)),
      "BURDEN_ALLOCATION_CHANGE",
    );
  });
});
