/* eslint-disable @typescript-eslint/no-explicit-any -- the witnesses mutate raw copies of fixture values and probe malformed inputs */
// P5 S2 CONTRACT WITNESSES. Pure shape, exact arithmetic, structural transition and structural join of the DORMANT Population workshop pickup
// occupancy and its authored handling-duration source. Every value is a NONCANONICAL fixture (tests/support/p5-s2-occupancy-fixture.ts): no
// profile was adopted, no duration was authored, no election was accepted and no receipt exists behind any pin. A pass here is a structural
// verdict ONLY: it never proves an original receipt, an eligibility, a workforce scope or a premise, and it publishes nothing.
import { describe, expect, it } from "vitest";
import {
  PLAYER_CHARACTER_BINDING_KEY,
  FACET_POPULATION_PC_OCCUPANCY,
  FACET_POPULATION_STATE,
  FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY,
  PICKUP_OCCUPANCY_ARM_POSSESSED,
  PICKUP_OCCUPANCY_ARM_REFUSED,
  PICKUP_OCCUPANCY_ARM_UNSTARTED,
  POPULATION_WORKSHOP_PICKUP_OCCUPANCY_ADDRESS,
  PickupHandlingDurationSourceSchema,
  PopulationPcOccupancySchema,
  PopulationWorkshopPickupOccupancySchema,
  derivePickupHandlingDuration,
  isPopulationWorkshopPickupOccupancyAddress,
  isReservedPopulationWorkshopPickupOccupancyWrite,
  parsePopulationWorkshopPickupOccupancyKey,
  pickupHandlingIntervalViolation,
  popPcOccupancyKey,
  populationCloseKey,
  populationCohortKey,
  populationLedgerKey,
  populationWorkshopPickupOccupancyDurationDigestViolation,
  populationWorkshopPickupOccupancyIdentityViolation,
  populationWorkshopPickupOccupancyKey,
  populationWorkshopPickupOccupancyPossessionJoinViolation,
  populationWorkshopPickupOccupancyRecordViolation,
  populationWorkshopPickupOccupancySelfReferenceViolation,
  populationWorkshopPickupOccupancySetViolation,
  populationWorkshopPickupOccupancyTransitionViolation,
  popWorkforceScopeKey,
  reservedPopulationWorkshopPickupOccupancyKey,
  worldLocusKey,
  worldProfileKey,
} from "@immortalis/contracts";
import { sha256Canonical } from "../../packages/engine/src/hash.ts";
import {
  S2_D,
  S2_I,
  S2_J,
  S2_KEY,
  S2_LOCUS,
  S2_PC,
  S2_S,
  S2_SOURCE_SHA256,
  S2_UNIT,
  S2_V1_GROUP,
  S2_V2_GROUP,
  noncanonicalClosedPossessed,
  noncanonicalClosedRefused,
  noncanonicalClosedUnstarted,
  noncanonicalDurationSource,
  noncanonicalInterval,
  noncanonicalJoinedPossession,
  noncanonicalOpen,
  v1Record,
  v2Record,
} from "../support/p5-s2-occupancy-fixture.ts";

const mutated = <T>(base: T, change: (copy: any) => void): T => {
  const copy = JSON.parse(JSON.stringify(base));
  change(copy);
  return copy;
};
const parse = (v: unknown) => PopulationWorkshopPickupOccupancySchema.safeParse(v);
const parseSource = (v: unknown) => PickupHandlingDurationSourceSchema.safeParse(v);
/** every issue of a failed parse as "path: message", so a test can assert it was refused FOR THE INTENDED REASON and not merely refused */
const issuesOf = (r: { success: boolean; error?: any }): string[] =>
  r.success ? [] : r.error.issues.map((i: any) => `${i.path.join(".")}: ${i.message}`);
const refusedFor = (r: { success: boolean; error?: any }, needle: string): boolean =>
  !r.success && issuesOf(r).some((m) => m.includes(needle));

const MAX = Number.MAX_SAFE_INTEGER;

describe("S2 the authored duration source: exact D = end - start, positive, not below its floor, in one unit", () => {
  it("accepts the noncanonical source and derives D exactly, deterministically and with no clock", () => {
    const source = noncanonicalDurationSource();
    expect(parseSource(source).success).toBe(true);
    const derived = derivePickupHandlingDuration(parseSource(source).data!);
    expect(derived).toEqual({ ok: true, duration: S2_D });
    expect(derivePickupHandlingDuration(parseSource(source).data!)).toEqual(derived);
  });

  const SOURCE_REJECTIONS: readonly (readonly [string, (s: any) => void, string])[] = [
    ["zero (end = start)", (s) => (s.reference.end.at.value = 40), "zero"],
    ["negative (end before start)", (s) => (s.reference.end.at.value = 39), "precedes its start"],
    ["below the diegetic floor", (s) => (s.band.floor.value = 61), "D is below the diegetic floor"],
    [
      "a zero floor (the solitary-handling exemption C2 does not grant)",
      (s) => (s.band.floor.value = 0),
      "solitary-handling exemption",
    ],
    [
      "the end in another unit",
      (s) => (s.reference.end.at.unit = "other-unit"),
      "one canonical unit",
    ],
    [
      "the start in another unit",
      (s) => (s.reference.start.at.unit = "other-unit"),
      "one canonical unit",
    ],
    ["the floor in another unit", (s) => (s.band.floor.unit = "other-unit"), "one canonical unit"],
    [
      "the source unit differing from the span's",
      (s) => (s.unit = "other-unit"),
      "one canonical unit",
    ],
    [
      "two boundaries with one name",
      (s) => (s.reference.end.boundary = s.reference.start.boundary),
      "two distinct observable boundaries",
    ],
  ];
  it.each(SOURCE_REJECTIONS)("rejects %s, for that reason", (_name, change, reason) => {
    expect(refusedFor(parseSource(mutated(noncanonicalDurationSource(), change)), reason)).toBe(
      true,
    );
  });

  it("accepts D exactly equal to the floor and rejects one below it (the boundary is discriminated)", () => {
    expect(
      parseSource(mutated(noncanonicalDurationSource(), (s) => (s.band.floor.value = 60))).success,
    ).toBe(true);
    expect(
      parseSource(mutated(noncanonicalDurationSource(), (s) => (s.band.floor.value = 61))).success,
    ).toBe(false);
  });

  it("derives exactly at the representable extreme: no rounding, no overflow, no implicit floor", () => {
    const extreme = mutated(noncanonicalDurationSource(), (s) => {
      s.reference.start.at.value = 0;
      s.reference.end.at.value = MAX;
      s.band.floor.value = 1;
    });
    expect(derivePickupHandlingDuration(parseSource(extreme).data!)).toEqual({
      ok: true,
      duration: { unit: S2_UNIT, value: MAX },
    });
    const oneBelow = mutated(extreme, (s) => (s.reference.start.at.value = 1));
    expect(derivePickupHandlingDuration(parseSource(oneBelow).data!)).toEqual({
      ok: true,
      duration: { unit: S2_UNIT, value: MAX - 1 },
    });
  });

  const REPRESENTABILITY: readonly (readonly [string, (s: any) => void])[] = [
    ["a fractional end", (s) => (s.reference.end.at.value = 100.5)],
    ["a fractional floor", (s) => (s.band.floor.value = 29.5)],
    ["a negative start", (s) => (s.reference.start.at.value = -1)],
    ["an end beyond the safe integers", (s) => (s.reference.end.at.value = MAX + 1)],
    ["a non-finite end", (s) => (s.reference.end.at.value = null)],
    ["a string end", (s) => (s.reference.end.at.value = "100")],
  ];
  it.each(REPRESENTABILITY)(
    "rejects %s: a coordinate is an exact safe integer, never rounded",
    (_n, change) => {
      expect(parseSource(mutated(noncanonicalDurationSource(), change)).success).toBe(false);
    },
  );

  const MISSING: readonly (readonly [string, (s: any) => void])[] = [
    ["the diegetic floor", (s) => delete s.band.floor],
    ["the floor basis", (s) => delete s.band.basis],
    ["the context band", (s) => delete s.band.context_band],
    ["the reference basis", (s) => delete s.basis],
    ["the premises", (s) => delete s.premises],
    ["the canonical unit", (s) => delete s.unit],
    ["the reference start", (s) => delete s.reference.start],
    ["an empty floor basis", (s) => (s.band.basis = "")],
    ["a floor basis with surrounding whitespace", (s) => (s.band.basis = " padded ")],
  ];
  it.each(MISSING)(
    "rejects a source missing or empty in %s: nothing is defaulted",
    (_n, change) => {
      expect(parseSource(mutated(noncanonicalDurationSource(), change)).success).toBe(false);
    },
  );

  const FOREIGN_BASES = [
    "chat_elapsed_ms",
    "host_measured_ms",
    "fixture_constant",
    "collection_cycle_attestation",
    "presented_at",
    "default_duration",
    "rounding",
    "scale",
  ];
  it.each(FOREIGN_BASES)(
    "rejects a source carrying %s: no chat, host, fixture, attestation or presentation basis has a field",
    (field) => {
      expect(
        refusedFor(
          parseSource(mutated(noncanonicalDurationSource(), (s) => (s[field] = 1))),
          "Unrecognized key",
        ),
      ).toBe(true);
      expect(
        parseSource(mutated(noncanonicalDurationSource(), (s) => (s.band[field] = 1))).success,
      ).toBe(false);
    },
  );

  it("rejects unsorted or duplicate conditions", () => {
    for (const conditions of [
      ["b", "a"],
      ["a", "a"],
    ])
      expect(
        parseSource(
          mutated(noncanonicalDurationSource(), (s) => (s.premises.conditions = conditions)),
        ).success,
      ).toBe(false);
  });

  it("the band is an opaque authored identifier: no band vocabulary is invented (any identifier is accepted, the empty one is not)", () => {
    expect(
      parseSource(
        mutated(noncanonicalDurationSource(), (s) => (s.band.context_band = "any:band.1")),
      ).success,
    ).toBe(true);
    expect(
      parseSource(mutated(noncanonicalDurationSource(), (s) => (s.band.context_band = ""))).success,
    ).toBe(false);
  });
});

describe("S2 the interval's ROLES: I is the earned first-option ordered cut, distinct from the election and from the reconciled discharge (BLUE S2-02)", () => {
  const SEPARATE = "cannot be one and the same pin";
  const refusedMessage = (value: unknown) => {
    const result = parse(value);
    return result.success ? null : result.error.issues.map((i) => i.message).join("; ");
  };

  it("carries I under its own identity: a time AND the original fact that records the earned cut, in a role of its own", () => {
    const value = noncanonicalOpen();
    expect(value.interval.ordered_cut.at).toEqual(S2_I);
    expect(value.interval.ordered_cut.pin).toMatchObject({ key: "p5-fixture/ordered-cut" });
    // the cut is a different fact from the election's choice and action, and from the reconciliation witness
    for (const other of [
      value.election.choice,
      value.election.action,
      value.interval.reconciliation,
    ]) {
      expect(other.key).not.toBe(value.interval.ordered_cut.pin.key);
      expect(other.group_id).not.toBe(value.interval.ordered_cut.pin.group_id);
    }
    expect(parse(value).success).toBe(true);
  });

  it("rejects the superseded shape: I as a bare 'initiated_at' instant with no role of its own", () => {
    expect(
      refusedMessage(
        mutated(noncanonicalOpen(), (v) => {
          v.interval.initiated_at = v.interval.ordered_cut.at;
          delete v.interval.ordered_cut;
        }),
      ),
    ).not.toBeNull();
    // and an extra legacy field beside a lawful cut is an unknown key: the shape is strict
    expect(
      parse(mutated(noncanonicalOpen(), (v) => (v.interval.initiated_at = S2_I))).success,
    ).toBe(false);
  });

  const MISSING: readonly (readonly [string, (v: any) => void])[] = [
    ["the ordered cut", (v) => delete v.interval.ordered_cut],
    ["the ordered cut's instant", (v) => delete v.interval.ordered_cut.at],
    ["the ordered cut's pin", (v) => delete v.interval.ordered_cut.pin],
    ["the reconciliation witness", (v) => delete v.interval.reconciliation],
    ["the reconciled discharge instant", (v) => delete v.interval.start],
  ];
  it.each(MISSING)("rejects a value with no %s", (_n, change) => {
    expect(parse(mutated(noncanonicalOpen(), change)).success).toBe(false);
  });

  const WRONG_SHAPE: readonly (readonly [string, (v: any) => void])[] = [
    [
      "the accepted election's RECEIPT offered as the cut's pin (a receipt is not a fact pin)",
      (v) => (v.interval.ordered_cut.pin = { ...v.election.accepted }),
    ],
    [
      "the accepted election's receipt offered as the reconciliation witness",
      (v) => (v.interval.reconciliation = { ...v.election.accepted }),
    ],
    [
      "a cut pin carrying a receipt's extra field",
      (v) => (v.interval.ordered_cut.pin.revision = 20),
    ],
    ["an instant that is a bare number", (v) => (v.interval.ordered_cut.at = 1000)],
    ["an instant with a non-integer value", (v) => (v.interval.ordered_cut.at.value = 1000.5)],
    [
      "a cut pin of version 0 (no original fact has version 0)",
      (v) => (v.interval.ordered_cut.pin.version = 0),
    ],
    ["a reconciliation witness with no group", (v) => delete v.interval.reconciliation.group_id],
  ];
  it.each(WRONG_SHAPE)("rejects %s", (_n, change) => {
    expect(parse(mutated(noncanonicalOpen(), change)).success).toBe(false);
  });

  // SUBSTITUTION: one pin standing in for two roles. Each row makes exactly one role's pin a copy of another's.
  const SUBSTITUTION: readonly (readonly [string, (v: any) => void, string])[] = [
    [
      "the election's choice offered as the earned cut",
      (v) => (v.interval.ordered_cut.pin = { ...v.election.choice }),
      "election choice and the earned first-option ordered cut",
    ],
    [
      "the election's action offered as the earned cut",
      (v) => (v.interval.ordered_cut.pin = { ...v.election.action }),
      "election action and the earned first-option ordered cut",
    ],
    [
      "the earned cut offered as the reconciled discharge",
      (v) => (v.interval.reconciliation = { ...v.interval.ordered_cut.pin }),
      "earned first-option ordered cut and the reconciled-discharge witness",
    ],
    [
      "the election's choice offered as the reconciled discharge",
      (v) => (v.interval.reconciliation = { ...v.election.choice }),
      "election choice and the reconciled-discharge witness",
    ],
    [
      "the election's action offered as the reconciled discharge",
      (v) => (v.interval.reconciliation = { ...v.election.action }),
      "election action and the reconciled-discharge witness",
    ],
  ];
  it.each(SUBSTITUTION)("rejects %s", (_n, change, roles) => {
    const message = refusedMessage(mutated(noncanonicalOpen(), change));
    expect(message).toContain(SEPARATE);
    expect(message).toContain(roles);
  });
  it("keeps the roles separate on a CLOSED value too (the closure repeats the same immutable body)", () => {
    for (const make of [
      noncanonicalClosedPossessed,
      noncanonicalClosedRefused,
      noncanonicalClosedUnstarted,
    ])
      expect(
        refusedMessage(
          mutated(make(), (v) => (v.interval.reconciliation = { ...v.interval.ordered_cut.pin })),
        ),
      ).toContain(SEPARATE);
  });

  it("separates by the WHOLE pin, never by a string: one fact at another version and another commit is a different pin and is not refused", () => {
    // the pin is owner, facet, key, version and group. A cut and a reconciliation that are two versions of one owner fact are two
    // pins; the contract infers neither that they are the same occurrence nor that they differ in fact.
    const later = mutated(noncanonicalOpen(), (v) => {
      v.interval.reconciliation = {
        ...v.interval.ordered_cut.pin,
        version: v.interval.ordered_cut.pin.version + 1,
        group_id: "p5-fixture-reconciliation-group",
      };
    });
    expect(parse(later).success).toBe(true);
    // and the same version in a different commit group is likewise not "the same pin"
    const otherGroup = mutated(noncanonicalOpen(), (v) => {
      v.interval.reconciliation = {
        ...v.interval.ordered_cut.pin,
        group_id: "p5-fixture-reconciliation-group",
      };
    });
    expect(parse(otherGroup).success).toBe(true);
  });

  it("does not infer I from the election, nor the election from I: each moves alone, and S >= I is the only time relation between the instants", () => {
    // the election's receipt is arbitrary with respect to I: neither its revision nor its digest is compared with any instant
    for (const change of [
      (v: any) => (v.election.accepted.revision = 1),
      (v: any) => (v.election.accepted.revision = 9_999_999),
      (v: any) => (v.election.accepted.group_sha256 = "f".repeat(64)),
    ])
      expect(parse(mutated(noncanonicalOpen(), change)).success).toBe(true);
    // I moves without any change to the election, down and up to S (S >= I admits equality, which is a permission, not an inference)
    for (const value of [0, 1, 999, 1000, 1099, 1100])
      expect(
        parse(mutated(noncanonicalOpen(), (v) => (v.interval.ordered_cut.at.value = value)))
          .success,
        `I = ${value}`,
      ).toBe(true);
    expect(
      parse(mutated(noncanonicalOpen(), (v) => (v.interval.ordered_cut.at.value = 1101))).success,
    ).toBe(false);
  });

  it("distinguishes I from S in the arithmetic: J follows S + D whatever I is, and a changed I never moves S or J", () => {
    const early = mutated(noncanonicalOpen(), (v) => (v.interval.ordered_cut.at.value = 10));
    expect(parse(early).success).toBe(true);
    const parsed = parse(early).data!;
    expect(parsed.interval.start).toEqual(S2_S);
    expect(parsed.interval.end).toEqual(S2_J);
    // J = I + D would be wrong: with I = 1000 the end is 1160 only because S = 1100, not because of I
    expect(
      parse(mutated(noncanonicalOpen(), (v) => (v.interval.end.value = 1000 + 60))).success,
    ).toBe(false);
  });

  it("rejects a cut or reconciliation pin that names the occupancy itself, whatever role it is offered in", () => {
    const own = (change: (v: any) => void) =>
      populationWorkshopPickupOccupancySelfReferenceViolation(
        v1Record(mutated(noncanonicalOpen(), change)),
      );
    expect(own((v) => (v.interval.ordered_cut.pin.key = S2_KEY))).toContain("cannot be its own");
    expect(own((v) => (v.interval.reconciliation.key = S2_KEY))).toContain("cannot be its own");
    expect(own((v) => (v.interval.ordered_cut.pin.group_id = S2_V1_GROUP))).toContain(
      "own commit group",
    );
    expect(own((v) => (v.interval.reconciliation.group_id = S2_V1_GROUP))).toContain(
      "own commit group",
    );
    expect(
      own((v) => {
        v.interval.reconciliation.owner = "population";
        v.interval.reconciliation.facet = FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY;
      }),
    ).toContain("cannot be its own");
  });
});

describe("S2 the interval: S >= I, J = S + D exactly, one canonical unit", () => {
  const source = () => parseSource(noncanonicalDurationSource()).data!;
  const interval = () => noncanonicalInterval();

  it("accepts the noncanonical interval", () => {
    expect(pickupHandlingIntervalViolation(interval(), source())).toBeNull();
  });
  it("accepts S equal to I and rejects S before I", () => {
    expect(
      pickupHandlingIntervalViolation(
        { ...interval(), start: S2_I, end: { unit: S2_UNIT, value: 1060 } },
        source(),
      ),
    ).toBeNull();
    expect(
      pickupHandlingIntervalViolation(
        {
          ...interval(),
          start: { unit: S2_UNIT, value: 999 },
          end: { unit: S2_UNIT, value: 1059 },
        },
        source(),
      ),
    ).toContain("not before I");
  });
  it("rejects a duration that is not exactly the source's D, and a J that is not exactly S + D", () => {
    expect(
      pickupHandlingIntervalViolation(
        { ...interval(), duration: { unit: S2_UNIT, value: 61 } },
        source(),
      ),
    ).toContain("not exactly the source's D");
    for (const value of [1159, 1161])
      expect(
        pickupHandlingIntervalViolation({ ...interval(), end: { unit: S2_UNIT, value } }, source()),
      ).toContain("not exactly S + D");
  });
  it("rejects a J that is not representable (S + D beyond the safe integers), and accepts the exact extreme", () => {
    // D = 60, so S = MAX - 60 gives J = MAX exactly, and S = MAX - 59 would need J = MAX + 1
    expect(
      pickupHandlingIntervalViolation(
        {
          ...interval(),
          start: { unit: S2_UNIT, value: MAX - 60 },
          end: { unit: S2_UNIT, value: MAX },
        },
        source(),
      ),
    ).toBeNull();
    expect(
      pickupHandlingIntervalViolation(
        {
          ...interval(),
          start: { unit: S2_UNIT, value: MAX - 59 },
          end: { unit: S2_UNIT, value: MAX },
        },
        source(),
      ),
    ).toContain("not exactly representable");
  });
  it.each(["ordered_cut", "start", "duration", "end"] as const)(
    "rejects %s in another unit than the source's",
    (field) => {
      const base = interval();
      const bad =
        field === "ordered_cut"
          ? { ...base, ordered_cut: { ...base.ordered_cut, at: { ...S2_I, unit: "other-unit" } } }
          : { ...base, [field]: { ...base[field], unit: "other-unit" } };
      expect(pickupHandlingIntervalViolation(bad, source())).toContain("one canonical unit");
    },
  );
  it("rejects an interval over an invalid source rather than computing from it", () => {
    const invalid = {
      ...source(),
      band: { ...source().band, floor: { unit: S2_UNIT, value: 61 } },
    };
    expect(pickupHandlingIntervalViolation(interval(), invalid)).toContain(
      "the duration source is invalid",
    );
  });
  it("rejects a zero duration in the value itself (a duration has no zero)", () => {
    expect(parse(mutated(noncanonicalOpen(), (v) => (v.interval.duration.value = 0))).success).toBe(
      false,
    );
  });
});

describe("S2 version 1 OPEN: what it pins, and what has no representation", () => {
  it("accepts the noncanonical OPEN value, which is a record of exactly this address", () => {
    expect(parse(noncanonicalOpen()).success).toBe(true);
    expect(
      populationWorkshopPickupOccupancyIdentityViolation(S2_KEY, noncanonicalOpen()),
    ).toBeNull();
    expect(populationWorkshopPickupOccupancyRecordViolation(v1Record())).toBeNull();
    expect(populationWorkshopPickupOccupancyTransitionViolation(null, v1Record())).toBeNull();
  });

  const WORKFORCE: readonly (readonly [string, (v: any) => void, string])[] = [
    ["INCLUDED", (v) => (v.workforce.status = "INCLUDED"), "workforce.status"],
    ["UNKNOWN", (v) => (v.workforce.status = "UNKNOWN"), "workforce.status"],
    ["a missing status", (v) => delete v.workforce.status, "workforce.status"],
    ["a missing scope", (v) => delete v.workforce.scope, "workforce.scope"],
    ["a missing determination", (v) => delete v.workforce.determination, "workforce.determination"],
    [
      "a scope of another locus",
      (v) => (v.workforce.scope.key = "population-scope/p5-world/other-locus/workforce"),
      "workforce scope is the scope of this world's locus",
    ],
    [
      "a determination of another PC",
      (v) => (v.workforce.determination.key = "population-pc/other-pc/representation"),
      "determination of the operative PC",
    ],
    [
      "a scope owned by another owner",
      (v) => (v.workforce.scope.owner = "world_state"),
      "workforce.scope.owner",
    ],
    [
      "a determination under the wrong facet",
      (v) => (v.workforce.determination.facet = "population_state"),
      "workforce.determination.facet",
    ],
    [
      "one fact standing for both the determination and the scope",
      (v) => (v.workforce.scope = { ...v.workforce.determination }),
      "workforce.scope",
    ],
  ];
  it.each(WORKFORCE)("rejects %s, for that reason", (_n, change, reason) => {
    const result = parse(mutated(noncanonicalOpen(), change));
    expect(result.success).toBe(false);
    expect(refusedFor(result, reason)).toBe(true);
  });

  const SLOTS: readonly (readonly [string, (v: any) => void])[] = [
    ["a legacy slot that is OPEN", (v) => (v.read.occupancy.legacy.state = "OPEN")],
    ["an absent legacy slot at version 1", (v) => (v.read.occupancy.legacy.version = 1)],
    ["an existing legacy slot at version 0", (v) => (v.read.occupancy.legacy.state = "NOT_OPEN")],
    ["another PC's legacy slot", (v) => (v.read.occupancy.legacy.key = popPcOccupancyKey("other"))],
    [
      "a pickup slot that already exists (a reopen or second registration)",
      (v) => (v.read.occupancy.pickup.version = 1),
    ],
    [
      "another PC's pickup slot",
      (v) => (v.read.occupancy.pickup.key = populationWorkshopPickupOccupancyKey("other")),
    ],
  ];
  it.each(SLOTS)("rejects %s", (_n, change) => {
    expect(parse(mutated(noncanonicalOpen(), change)).success).toBe(false);
  });
  it("accepts a legacy slot that exists and is not open (a released one), at version 1 or more", () => {
    const released = mutated(noncanonicalOpen(), (v) => {
      v.read.occupancy.legacy.state = "NOT_OPEN";
      v.read.occupancy.legacy.version = 3;
    });
    expect(parse(released).success).toBe(true);
  });

  const IDENTITY: readonly (readonly [string, (v: any) => void])[] = [
    ["a binding at another key", (v) => (v.pc.binding.key = "role-registry/binding/other")],
    ["a binding of another owner", (v) => (v.pc.binding.owner = "gip")],
    [
      "a world reference that is not the world's profile",
      (v) => (v.locality.world.fact_key = "world/x/profile"),
    ],
    [
      "a locus reference of another world",
      (v) => (v.locality.locus.fact_key = "world/other/locus/p5-locus"),
    ],
    [
      "a locus read at the cut that is another locus",
      (v) => (v.read.locus.key = "world/p5-world/locus/other"),
    ],
    ["a locus read under the wrong facet", (v) => (v.read.locus.facet = "world_profile")],
    ["a choice that is also the action", (v) => (v.election.action = { ...v.election.choice })],
    [
      "an acceptance receipt of another group than the choice's",
      (v) => (v.election.accepted.group_id = "other-group"),
    ],
    ["a read cut before the earned first-option ordered cut", (v) => (v.read.basis.at.value = 999)],
    ["a read cut in another unit", (v) => (v.read.basis.at.unit = "other-unit")],
    ["a profile digest that is not a digest", (v) => (v.profile.raw_sha256 = "short")],
  ];
  it.each(IDENTITY)("rejects %s", (_n, change) => {
    expect(parse(mutated(noncanonicalOpen(), change)).success).toBe(false);
  });
  it("accepts a read cut equal to the earned first-option ordered cut (not before it)", () => {
    expect(parse(mutated(noncanonicalOpen(), (v) => (v.read.basis.at.value = 1000))).success).toBe(
      true,
    );
  });

  const PREMISES: readonly (readonly [string, (p: any) => void])[] = [
    ["scenario", (p) => (p.scenario_id = "other-scenario")],
    ["object class", (p) => (p.object.output_class = "other-class")],
    ["object condition", (p) => (p.object.condition = "other-condition")],
    ["pickup position", (p) => (p.pickup_position = "other-position")],
    ["ordinary means", (p) => (p.ordinary_means = "other-means")],
    ["a condition added", (p) => p.conditions.push("p5-fixture-condition-c")],
    ["a condition removed", (p) => p.conditions.pop()],
    ["a condition replaced", (p) => (p.conditions[1] = "p5-fixture-condition-z")],
  ];
  it.each(PREMISES)(
    "withholds the class when the pinned premises change in the %s: conditions match only when the premises are equal",
    (_n, change) => {
      const result = parse(mutated(noncanonicalOpen(), (v) => change(v.premises)));
      expect(result.success).toBe(false);
      expect(refusedFor(result, "changed or doubtful premise withholds the class")).toBe(true);
    },
  );
  it("withholds the class when the SOURCE's premises change instead (the other side of the equality)", () => {
    const result = parse(
      mutated(
        noncanonicalOpen(),
        (v) => (v.duration.source.premises.scenario_id = "other-scenario"),
      ),
    );
    expect(refusedFor(result, "changed or doubtful premise withholds the class")).toBe(true);
  });

  it("refuses every foreign field and every status a later writer might invent", () => {
    for (const field of [
      "price",
      "timeout_at",
      "reopened_from",
      "refusal_receipt",
      "debit",
      "labor_token",
    ])
      expect(parse(mutated(noncanonicalOpen(), (v) => (v[field] = 1))).success, field).toBe(false);
    for (const status of ["UNKNOWN", "TIMED_OUT", "RELEASED", "REOPENED"])
      expect(parse(mutated(noncanonicalOpen(), (v) => (v.status = status))).success, status).toBe(
        false,
      );
  });
});

describe("S2 version 2 CLOSED: three distinct typed arms, and no fourth", () => {
  it("accepts each lawful terminal arm exactly once, with its explicit original evidence pin", () => {
    for (const make of [
      noncanonicalClosedPossessed,
      noncanonicalClosedRefused,
      noncanonicalClosedUnstarted,
    ])
      expect(parse(make()).success).toBe(true);
    expect(noncanonicalClosedPossessed().terminal.arm).toBe(PICKUP_OCCUPANCY_ARM_POSSESSED);
    expect(noncanonicalClosedRefused().terminal.arm).toBe(PICKUP_OCCUPANCY_ARM_REFUSED);
    expect(noncanonicalClosedUnstarted().terminal.arm).toBe(PICKUP_OCCUPANCY_ARM_UNSTARTED);
  });

  const POSSESSED: readonly (readonly [string, (t: any) => void, string])[] = [
    ["earned one before J", (t) => (t.earned_at.value = 1159), "exactly J"],
    ["earned one after J", (t) => (t.earned_at.value = 1161), "exactly J"],
    ["earned in another unit", (t) => (t.earned_at.unit = "other-unit"), "exactly J"],
    [
      "a possession of another world",
      (t) => (t.possession.key = "world/other/pickup-possession/durable:p5-operation"),
      "S0 possession address",
    ],
    [
      "a possession at a sibling address",
      (t) => (t.possession.key = "world/p5-world/pickup-possession/a/b"),
      "S0 possession address",
    ],
    ["a possession that is not version 1", (t) => (t.possession.version = 2), "possession.version"],
    [
      "a possession under another facet",
      (t) => (t.possession.facet = "world_fallback_physical_entity"),
      "possession.facet",
    ],
    ["a possession of another owner", (t) => (t.possession.owner = "gip"), "possession.owner"],
    [
      "a receipt of another group than the possession's",
      (t) => (t.receipt.group_id = "other-group"),
      "receipt of the group that committed the possession",
    ],
    [
      "a possession commit at the registration's own cut revision",
      (t) => (t.receipt.revision = 30),
      "follows the registration's read cut",
    ],
    [
      "a possession commit before the registration's cut",
      (t) => (t.receipt.revision = 29),
      "follows the registration's read cut",
    ],
    ["a missing receipt (a refusal has none, a success must)", (t) => delete t.receipt, "terminal"],
  ];
  it.each(POSSESSED)("rejects a successful terminal with %s", (_n, change, reason) => {
    const result = parse(mutated(noncanonicalClosedPossessed(), (v) => change(v.terminal)));
    expect(result.success).toBe(false);
    expect(refusedFor(result, reason)).toBe(true);
  });
  it("accepts a possession commit one revision after the registration's cut (the boundary is discriminated)", () => {
    expect(
      parse(mutated(noncanonicalClosedPossessed(), (v) => (v.terminal.receipt.revision = 31)))
        .success,
    ).toBe(true);
  });

  const REFUSED: readonly (readonly [string, (t: any) => void, string])[] = [
    ["a refusal one before J", (t) => (t.at.value = 1159), "exactly J"],
    ["a refusal after J", (t) => (t.at.value = 1161), "exactly J"],
    ["a refusal in another unit", (t) => (t.at.unit = "other-unit"), "exactly J"],
    ["no invalidating fact", (t) => (t.invalidating = []), "invalidating"],
    ["a missing invalidating list", (t) => delete t.invalidating, "terminal"],
    [
      "unsorted invalidating facts",
      (t) =>
        (t.invalidating = [
          ...t.invalidating.map((p: any) => ({ ...p, key: "z/key" })),
          ...t.invalidating,
        ]),
      "sorted and unique",
    ],
    [
      "duplicate invalidating facts",
      (t) => (t.invalidating = [t.invalidating[0], t.invalidating[0]]),
      "sorted and unique",
    ],
  ];
  it.each(REFUSED)("rejects a refused terminal with %s", (_n, change, reason) => {
    const result = parse(mutated(noncanonicalClosedRefused(), (v) => change(v.terminal)));
    expect(result.success).toBe(false);
    expect(refusedFor(result, reason)).toBe(true);
  });
  it.each([
    "receipt",
    "refusal_receipt",
    "world_state_refusal",
    "possession",
    "earned_at",
    "reason",
  ])(
    "rejects a refused terminal carrying %s: no refusal receipt or synthetic World-State refusal has a field",
    (field) => {
      const result = parse(
        mutated(noncanonicalClosedRefused(), (v) => (v.terminal[field] = { group_id: "g" })),
      );
      expect(result.success).toBe(false);
      expect(refusedFor(result, "Unrecognized key")).toBe(true);
    },
  );
  it("accepts an invalidating fact owned by Population itself (a premise may be Population's: the PC became included) and by another occupant's possession: no owner list is invented", () => {
    const population = mutated(noncanonicalClosedRefused(), (v) => {
      v.terminal.invalidating = [
        {
          owner: "population",
          facet: FACET_POPULATION_PC_OCCUPANCY,
          key: "population-pc/p5-pc/representation",
          version: 2,
          group_id: "p5-fixture-other-group",
        },
      ];
    });
    expect(parse(population).success).toBe(true);
  });

  const UNSTARTED: readonly (readonly [string, (t: any) => void, string])[] = [
    [
      "no failed premise (an unproven unstarted closure)",
      (t) => delete t.failed_premise,
      "terminal",
    ],
    ["no earned time", (t) => delete t.earned, "terminal"],
    [
      "an earned time before the earned first-option ordered cut",
      (t) => (t.earned.value = 999),
      "not before the earned first-option ordered cut",
    ],
    [
      "an earned time in another unit",
      (t) => (t.earned.unit = "other-unit"),
      "not before the earned first-option ordered cut",
    ],
    [
      "a failed premise with no original group",
      (t) => delete t.failed_premise.group_id,
      "terminal",
    ],
  ];
  it.each(UNSTARTED)("rejects an unstarted terminal with %s", (_n, change, reason) => {
    const result = parse(mutated(noncanonicalClosedUnstarted(), (v) => change(v.terminal)));
    expect(result.success).toBe(false);
    expect(refusedFor(result, reason)).toBe(true);
  });
  it("derives no upper bound for the unstarted earned time (the sources fix none): an earned time before J, at J and after J are all accepted", () => {
    for (const value of [1000, 1100, 1160, 1161, 5000])
      expect(
        parse(mutated(noncanonicalClosedUnstarted(), (v) => (v.terminal.earned.value = value)))
          .success,
        String(value),
      ).toBe(true);
  });

  const NOT_A_TERMINAL: readonly (readonly [string, unknown])[] = [
    ["UNKNOWN", { arm: "UNKNOWN" }],
    ["a timeout", { arm: "TIMED_OUT", at: S2_J }],
    ["a discretionary clearing", { arm: "CLEARED", at: S2_J }],
    ["a reopen", { arm: "REOPENED" }],
    ["an abandonment", { arm: "ABANDONED", at: S2_J }],
    ["a missing terminal", undefined],
    ["a terminal with no arm", { at: S2_J }],
    [
      "a possession arm carrying the refused arm's field",
      { ...noncanonicalClosedPossessed().terminal, invalidating: [] },
    ],
  ];
  it.each(NOT_A_TERMINAL)(
    "rejects %s as a terminal: UNKNOWN stays OPEN and nothing clears a registration",
    (_n, terminal) => {
      expect(parse({ ...noncanonicalClosedPossessed(), terminal }).success).toBe(false);
    },
  );
  it("rejects an OPEN value carrying a terminal and a CLOSED value carrying none", () => {
    expect(
      parse({ ...noncanonicalOpen(), terminal: noncanonicalClosedPossessed().terminal }).success,
    ).toBe(false);
    const closed: any = noncanonicalClosedPossessed();
    delete closed.terminal;
    expect(parse(closed).success).toBe(false);
  });
});

describe("S2 the address, the record and the lifecycle", () => {
  it("fixes one PC slot: the PC alone is the address, in a namespace of its own, and it is not the legacy CPAA-C1 slot", () => {
    expect(S2_KEY).toBe(`population-p5-pickup-occupancy/${S2_PC}`);
    expect(parsePopulationWorkshopPickupOccupancyKey(S2_KEY)).toEqual({ pcId: S2_PC });
    expect(popPcOccupancyKey(S2_PC)).not.toBe(S2_KEY);
    expect(isPopulationWorkshopPickupOccupancyAddress(popPcOccupancyKey(S2_PC))).toBe(false);
    expect(FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY).not.toBe(FACET_POPULATION_PC_OCCUPANCY);
  });

  it("registers exactly one address pattern and excludes nothing: every PC id, `ledger` and `close` included, is an ordinary slot", () => {
    for (const id of ["pc-1", "p5-pc", "a.b:c-d", "ledger", "close", "ledger-2", "cohort"]) {
      const key = populationWorkshopPickupOccupancyKey(id);
      expect(POPULATION_WORKSHOP_PICKUP_OCCUPANCY_ADDRESS.test(key), id).toBe(true);
      expect(parsePopulationWorkshopPickupOccupancyKey(key), id).toEqual({ pcId: id });
      expect(isPopulationWorkshopPickupOccupancyAddress(key), id).toBe(true);
    }
  });

  it("shares no key with any pre-existing Population key space: a ledger, close or Cohort named for the occupancy keeps its original address, unreserved", () => {
    const LEDGER = "p5-pickup-occupancy";
    for (const key of [
      populationLedgerKey(LEDGER),
      populationCloseKey(LEDGER),
      populationCohortKey(LEDGER, "c1"),
      populationCohortKey(LEDGER, "ledger"),
      populationCohortKey("ledger", LEDGER),
      populationLedgerKey("close"),
      populationCloseKey("ledger"),
    ]) {
      expect(isPopulationWorkshopPickupOccupancyAddress(key), key).toBe(false);
      expect(POPULATION_WORKSHOP_PICKUP_OCCUPANCY_ADDRESS.test(key), key).toBe(false);
      expect(parsePopulationWorkshopPickupOccupancyKey(key), key).toBeNull();
      expect(
        isReservedPopulationWorkshopPickupOccupancyWrite({ key, facet: FACET_POPULATION_STATE }),
        key,
      ).toBe(false);
    }
    // and no occupancy key is a Population key: the PC ids that coincide with Population leaf names still resolve to the occupancy only
    for (const pc of ["ledger", "close", LEDGER]) {
      const key = populationWorkshopPickupOccupancyKey(pc);
      expect(key).not.toBe(populationLedgerKey(pc));
      expect(key).not.toBe(populationCloseKey(pc));
      expect(key.startsWith("population/")).toBe(false);
    }
  });

  const OUTSIDE: readonly string[] = [
    "population-p5-pickup-occupancy/p5-pc/alias",
    "population-p5-pickup-occupancy/",
    "population-p5-pickup-occupancy",
    "population-p5-pickup-occupancy/p5-pc/ledger",
    "population-p5-pickup-occupancies/p5-pc",
    "population/p5-pickup-occupancy/p5-pc",
    "population/p5-pickup-occupancy/ledger",
    "population/other/p5-pc",
    "xpopulation-p5-pickup-occupancy/p5-pc",
    "population-pc/p5-pc/occupancy",
  ];
  it.each(OUTSIDE)("treats %s as not the registered address", (key) => {
    expect(parsePopulationWorkshopPickupOccupancyKey(key)).toBeNull();
    expect(populationWorkshopPickupOccupancyIdentityViolation(key, noncanonicalOpen())).toContain(
      "not the one registered occupancy address",
    );
  });
  it("reserves the whole namespace and exactly it: the old spelling, a sibling prefix, every Population address and the legacy slot are not reserved", () => {
    for (const key of [
      "population-p5-pickup-occupancy",
      "population-p5-pickup-occupancy/",
      "population-p5-pickup-occupancy/p5-pc",
      "population-p5-pickup-occupancy/p5-pc/alias",
      "population-p5-pickup-occupancy/ledger",
      "population-p5-pickup-occupancy/close",
    ])
      expect(isPopulationWorkshopPickupOccupancyAddress(key), key).toBe(true);
    for (const key of [
      "population-p5-pickup-occupancies/x",
      "population-p5-pickup-occupancy-x/x",
      "population/p5-pickup-occupancy",
      "population/p5-pickup-occupancy/p5-pc",
      "population/p5-pickup-occupancy/ledger",
      "population/p5-pickup-occupancy/close",
      "population/p5-pickup-occupancy/cohort/c1",
      "population/other-ledger/ledger",
      "population-pc/p5-pc/occupancy",
      "x/population-p5-pickup-occupancy/p5-pc",
    ])
      expect(isPopulationWorkshopPickupOccupancyAddress(key), key).toBe(false);
  });
  it("reserves by key OR by facet: a facet label alone reaches the kind", () => {
    expect(
      isReservedPopulationWorkshopPickupOccupancyWrite({
        key: "p5/unrelated",
        facet: FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY,
      }),
    ).toBe(true);
    expect(
      isReservedPopulationWorkshopPickupOccupancyWrite({ key: S2_KEY, facet: "anything" }),
    ).toBe(true);
    expect(
      isReservedPopulationWorkshopPickupOccupancyWrite({
        key: "p5/unrelated",
        facet: FACET_POPULATION_PC_OCCUPANCY,
      }),
    ).toBe(false);
    expect(
      reservedPopulationWorkshopPickupOccupancyKey({
        facet: FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY,
        writes: [],
      }),
    ).toBe("");
    expect(
      reservedPopulationWorkshopPickupOccupancyKey({
        facet: "x",
        writes: [
          { key: "ok", facet: "x" },
          { key: S2_KEY, facet: "x" },
        ],
      }),
    ).toBe(S2_KEY);
    expect(
      reservedPopulationWorkshopPickupOccupancyKey({
        facet: "x",
        writes: [{ key: "ok", facet: "x" }],
      }),
    ).toBeUndefined();
  });

  it("rejects a value at the address of another PC, and any PC but the operative one", () => {
    expect(
      populationWorkshopPickupOccupancyIdentityViolation(
        populationWorkshopPickupOccupancyKey("other-pc"),
        noncanonicalOpen(),
      ),
    ).toBe("PC does not match the key");
  });

  it("pairs status and version: 1 is OPEN, 2 is CLOSED, and no other version exists", () => {
    expect(
      populationWorkshopPickupOccupancyRecordViolation(v1Record(noncanonicalClosedPossessed())),
    ).toBe("version 1 is the OPEN record");
    expect(populationWorkshopPickupOccupancyRecordViolation(v2Record(noncanonicalOpen()))).toBe(
      "version 2 is the CLOSED record",
    );
    for (const version of [0, 3, 4, -1])
      expect(
        populationWorkshopPickupOccupancyRecordViolation(v1Record(noncanonicalOpen(), { version })),
      ).toBe("an occupancy has only versions 1 and 2");
  });
  it("rejects a record whose value does not parse", () => {
    expect(populationWorkshopPickupOccupancyRecordViolation(v1Record({ price: 5 } as any))).toBe(
      "the value violates the occupancy contract",
    );
  });

  describe("self-reference: an occupancy is never its own cause, basis or outcome", () => {
    it("rejects a pin at its own address, under its own facet, or committed by its own group", () => {
      const own = (change: (v: any) => void, over = {}) =>
        populationWorkshopPickupOccupancySelfReferenceViolation(
          v1Record(mutated(noncanonicalOpen(), change), over),
        );
      expect(own((v) => (v.election.choice.key = S2_KEY))).toContain("cannot be its own cause");
      expect(
        own((v) => {
          v.election.action.owner = "population";
          v.election.action.facet = FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY;
        }),
      ).toContain("cannot be its own cause");
      expect(own((v) => (v.election.action.group_id = S2_V1_GROUP))).toContain("own commit group");
      expect(own((v) => (v.workforce.scope.group_id = S2_V1_GROUP))).toContain("own commit group");
      expect(
        own(
          (v) => ((v.election.accepted.group_id = S2_V1_GROUP), (v.election.choice.group_id = "x")),
        ),
      ).toBeTruthy();
      expect(
        own((v) => (v.election.choice.key = "role-registry/binding/role.player_character")),
      ).toContain("binding slot");
    });
    describe("the PC binding slot (BLUE S2-02): barred as a fake cause, allowed as the original owner fact that invalidates or fails a premise", () => {
      const BINDING = {
        owner: "role_registry",
        facet: "player_character_binding",
        key: PLAYER_CHARACTER_BINDING_KEY,
        version: 2,
        group_id: "p5-fixture-binding-change-group",
      };
      const selfRef = (make: () => any, change: (v: any) => void) =>
        populationWorkshopPickupOccupancySelfReferenceViolation(
          make().status === "OPEN"
            ? v1Record(mutated(make(), change))
            : v2Record(mutated(make(), change)),
        );

      // BARRED: the binding slot is never the election, the cut, the reconciliation, a basis or the successful result's cause
      const CAUSES: readonly (readonly [string, (v: any) => void])[] = [
        ["the election's choice", (v) => (v.election.choice = { ...BINDING })],
        ["the election's accepted action", (v) => (v.election.action = { ...BINDING })],
        [
          "the earned first-option ordered cut",
          (v) => (v.interval.ordered_cut.pin = { ...BINDING }),
        ],
        ["the reconciled-discharge witness", (v) => (v.interval.reconciliation = { ...BINDING })],
        ["the locus read at the cut", (v) => (v.read.locus.key = PLAYER_CHARACTER_BINDING_KEY)],
        [
          "Population's workforce determination",
          (v) => (v.workforce.determination.key = PLAYER_CHARACTER_BINDING_KEY),
        ],
        ["the workforce scope", (v) => (v.workforce.scope.key = PLAYER_CHARACTER_BINDING_KEY)],
      ];
      it.each(CAUSES)("still bars the binding slot as %s", (_n, change) => {
        expect(selfRef(noncanonicalOpen, change)).toContain("binding slot");
      });
      it("still bars the binding slot as the successful possession (the result cause)", () => {
        expect(
          selfRef(noncanonicalClosedPossessed, (v) => (v.terminal.possession = { ...BINDING })),
        ).toContain("binding slot");
      });
      it("bars it as a cause even when the owner and facet are the Role Registry's own: the slot is the PC's standing record, not an election", () => {
        const verdict = selfRef(noncanonicalOpen, (v) => (v.election.choice = { ...BINDING }));
        expect(verdict).toBe(
          "the PC binding slot is not an election, cut, reconciliation, basis or result-cause fact",
        );
      });

      // ALLOWED: the exact original Role Registry binding fact, as an invalidating or failed-premise pin
      it("allows the exact Role Registry binding fact as an invalidating pin of a refused result, alone and beside another owner's pin", () => {
        const alone = mutated(
          noncanonicalClosedRefused(),
          (v) => (v.terminal.invalidating = [{ ...BINDING }]),
        );
        expect(parse(alone).success).toBe(true);
        expect(populationWorkshopPickupOccupancySelfReferenceViolation(v2Record(alone))).toBeNull();
        expect(populationWorkshopPickupOccupancyRecordViolation(v2Record(alone))).toBeNull();
        const beside = mutated(noncanonicalClosedRefused(), (v) => {
          v.terminal.invalidating = [{ ...BINDING }, v.terminal.invalidating[0]];
        });
        expect(parse(beside).success).toBe(true);
        expect(populationWorkshopPickupOccupancyRecordViolation(v2Record(beside))).toBeNull();
      });
      it("allows the exact Role Registry binding fact as the failed premise of a proved-unstarted terminal", () => {
        const failed = mutated(
          noncanonicalClosedUnstarted(),
          (v) => (v.terminal.failed_premise = { ...BINDING }),
        );
        expect(parse(failed).success).toBe(true);
        expect(
          populationWorkshopPickupOccupancySelfReferenceViolation(v2Record(failed)),
        ).toBeNull();
        expect(populationWorkshopPickupOccupancyRecordViolation(v2Record(failed))).toBeNull();
      });
      it("derives no failure from the key: the allowed pin proves nothing, and the verdict is still only null or a rule", () => {
        // the binding fact at the SAME version the registration read (no change at all) is structurally the same as any other pin:
        // whether it is a change, and whether the premise failed, is the later verifier's judgement against the original owner fact
        const sameVersion = mutated(noncanonicalClosedUnstarted(), (v) => {
          v.terminal.failed_premise = { ...v.pc.binding };
        });
        expect(parse(sameVersion).success).toBe(true);
      });

      // FALSIFIERS: the allowance is the EXACT binding fact only
      const NOT_THE_BINDING_FACT: readonly (readonly [string, (b: any) => void])[] = [
        ["another owner", (b) => (b.owner = "gip")],
        ["another facet", (b) => (b.facet = "role_registry_assignment")],
        [
          "the occupancy's own owner and facet",
          (b) => ((b.owner = "population"), (b.facet = FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY)),
        ],
      ];
      it.each(NOT_THE_BINDING_FACT)(
        "refuses the binding KEY under %s as an invalidating or failed-premise pin: the string alone is not the Role Registry's fact",
        (_n, change) => {
          const pin = () => {
            const copy: any = { ...BINDING };
            change(copy);
            return copy;
          };
          const refused = selfRef(
            noncanonicalClosedRefused,
            (v) => (v.terminal.invalidating = [pin()]),
          );
          const unstarted = selfRef(
            noncanonicalClosedUnstarted,
            (v) => (v.terminal.failed_premise = pin()),
          );
          for (const verdict of [refused, unstarted]) expect(verdict).not.toBeNull();
        },
      );
      it("still refuses the allowed binding pin when it is the occupancy's own commit group or the occupancy's own address", () => {
        expect(
          selfRef(
            noncanonicalClosedRefused,
            (v) => (v.terminal.invalidating = [{ ...BINDING, group_id: S2_V2_GROUP }]),
          ),
        ).toContain("own commit group");
        expect(
          selfRef(
            noncanonicalClosedUnstarted,
            (v) => (v.terminal.failed_premise = { ...BINDING, group_id: S2_V2_GROUP }),
          ),
        ).toContain("own commit group");
      });
      it("keeps the registration's own binding (pc.binding) out of the occupancy's commit group too", () => {
        expect(selfRef(noncanonicalOpen, (v) => (v.pc.binding.group_id = S2_V1_GROUP))).toContain(
          "own commit group",
        );
      });
    });

    it("rejects a closure whose terminal pins itself, or whose possession is committed by the closing group or the election's group", () => {
      const closed = (make: () => any, change: (v: any) => void) =>
        populationWorkshopPickupOccupancySelfReferenceViolation(v2Record(mutated(make(), change)));
      expect(
        closed(noncanonicalClosedPossessed, (v) => (v.terminal.possession.key = S2_KEY)),
      ).toContain("cannot be its own");
      expect(
        closed(noncanonicalClosedPossessed, (v) => {
          v.terminal.possession.group_id = S2_V2_GROUP;
          v.terminal.receipt.group_id = S2_V2_GROUP;
        }),
      ).toContain("own commit group");
      expect(
        closed(noncanonicalClosedPossessed, (v) => {
          v.terminal.possession.group_id = v.election.choice.group_id;
          v.terminal.receipt.group_id = v.election.choice.group_id;
        }),
      ).toContain("different commit from the election");
      expect(
        closed(noncanonicalClosedRefused, (v) => (v.terminal.invalidating[0].key = S2_KEY)),
      ).toContain("cannot be its own");
      expect(
        closed(
          noncanonicalClosedUnstarted,
          (v) => (v.terminal.failed_premise.group_id = S2_V2_GROUP),
        ),
      ).toContain("own commit group");
    });
  });

  describe("lifecycle transitions: OPEN version 1 to at most one terminal CLOSED version 2", () => {
    const arms = [
      ["successful", noncanonicalClosedPossessed],
      ["refused", noncanonicalClosedRefused],
      ["proved unstarted", noncanonicalClosedUnstarted],
    ] as const;
    it.each(arms)(
      "allows the first write to be version 1 and the only successor to be the %s closure",
      (_n, make) => {
        expect(populationWorkshopPickupOccupancyTransitionViolation(null, v1Record())).toBeNull();
        expect(
          populationWorkshopPickupOccupancyTransitionViolation(v1Record(), v2Record(make())),
        ).toBeNull();
      },
    );
    it("refuses a first write that is not version 1 OPEN, a gap, a reopen and a second registration", () => {
      const t = populationWorkshopPickupOccupancyTransitionViolation;
      expect(t(null, v2Record())).toBe("the first write of an occupancy is version 1 OPEN");
      expect(t(null, v1Record(noncanonicalOpen(), { version: 3 }))).toBe(
        "an occupancy has only versions 1 and 2",
      );
      // a reopen / second registration: version 1 again over an existing version 1, or an OPEN over a CLOSED
      expect(t(v1Record(), v1Record(noncanonicalOpen(), { group_id: "g-other" }))).toBe(
        "an occupancy version advances by exactly one",
      );
      expect(t(v2Record(), v1Record(noncanonicalOpen(), { group_id: "g-other" }))).toBe(
        "a closed occupancy is terminal",
      );
      expect(t(v2Record(), v2Record(noncanonicalClosedRefused(), { group_id: "g-other" }))).toBe(
        "a closed occupancy is terminal",
      );
      expect(t(v1Record(), v2Record(noncanonicalOpen()))).toBe("version 2 is the CLOSED record");
    });
    it("refuses a successor committed by the same group, at another address, or over an invalid prior record", () => {
      const t = populationWorkshopPickupOccupancyTransitionViolation;
      expect(
        t(v1Record(), v2Record(noncanonicalClosedPossessed(), { group_id: S2_V1_GROUP })),
      ).toBe("a successor is committed by a different group");
      expect(
        t(
          v1Record(),
          v2Record(noncanonicalClosedPossessed(), {
            key: populationWorkshopPickupOccupancyKey("other"),
          }),
        ),
      ).toBe("PC does not match the key");
      expect(t(v1Record(noncanonicalClosedPossessed()), v2Record())).toContain(
        "the prior record is invalid",
      );
    });

    // Each row alters ONE original-registration field on a closure that is VALID BY ITSELF (the alteration is made consistently), so
    // only the immutability rule can refuse it. (schema_version is the literal 1: no other value can be written to compare.)
    const IMMUTABLE: readonly (readonly [string, (v: any) => void])[] = [
      ["campaign_id", (v) => (v.campaign_id = "other-campaign")],
      ["profile", (v) => (v.profile.profile_id = "other-profile")],
      ["policy", (v) => (v.policy.history_verification_id = "other-history")],
      ["pc", (v) => (v.pc.binding.version = 2)],
      [
        "locality",
        (v) => {
          v.locality.world = { fact_key: worldProfileKey("other-world"), entity_id: "other-world" };
          v.locality.locus.fact_key = worldLocusKey("other-world", S2_LOCUS);
          v.read.locus.key = worldLocusKey("other-world", S2_LOCUS);
          v.workforce.scope.key = popWorkforceScopeKey("other-world", S2_LOCUS);
        },
      ],
      ["election", (v) => (v.election.accepted.revision = 21)],
      ["read", (v) => (v.read.basis.journal_revision = 29)],
      ["workforce", (v) => (v.workforce.scope.version = 2)],
      [
        "premises",
        (v) => {
          v.premises.conditions = ["p5-fixture-condition-a"];
          v.duration.source.premises.conditions = ["p5-fixture-condition-a"];
        },
      ],
      ["duration", (v) => (v.duration.source.source_id = "other-source")],
      // the earned first-option ordered cut's own pin, and the reconciled-discharge witness, are part of the immutable interval
      ["interval", (v) => (v.interval.ordered_cut.pin.version = 2)],
      ["interval", (v) => (v.interval.reconciliation.version = 2)],
      [
        "interval",
        (v) => {
          v.interval.start.value = 1101;
          v.interval.end.value = 1161;
          v.terminal.at.value = 1161; // the refused arm is earned at exactly J, so it moves with J
        },
      ],
    ];
    it.each(IMMUTABLE)(
      "refuses a closure that alters the original registration's %s, and only for that reason",
      (field, change) => {
        const next = mutated(noncanonicalClosedRefused(), change);
        expect(parse(next).success, `${field}: the altered closure must be valid by itself`).toBe(
          true,
        );
        expect(
          populationWorkshopPickupOccupancyTransitionViolation(v1Record(), v2Record(next)),
        ).toBe(`the original registration is immutable: ${field} changed`);
      },
    );
    it("refuses an altered closure that is not valid by itself on its own record rule first (the order is the contract's)", () => {
      const next = mutated(noncanonicalClosedRefused(), (v) => (v.interval.start.value = 1101));
      expect(populationWorkshopPickupOccupancyTransitionViolation(v1Record(), v2Record(next))).toBe(
        "the value violates the occupancy contract",
      );
    });
  });

  describe("sets: duplicates and reuse across records", () => {
    it("accepts one PC's version 1 and version 2 (the positive control)", () => {
      expect(populationWorkshopPickupOccupancySetViolation([v1Record(), v2Record()])).toBeNull();
    });
    it("refuses a version written twice, a commit group shared by two records, a second address for one PC", () => {
      const s = populationWorkshopPickupOccupancySetViolation;
      expect(s([v1Record(), v1Record()])).toBe("a version is written once at an address");
      expect(
        s([v1Record(), v2Record(noncanonicalClosedPossessed(), { group_id: S2_V1_GROUP })]),
      ).toBe("a commit group writes one occupancy record");
      expect(
        s([
          v1Record(),
          v1Record(noncanonicalOpen(), {
            key: populationWorkshopPickupOccupancyKey("pc-b"),
            group_id: "g-b",
          }),
        ]),
      ).toBe("one PC has one occupancy address");
    });
    it("refuses one accepted election registering two occupancies, and one possession closing two", () => {
      const s = populationWorkshopPickupOccupancySetViolation;
      const other = (pc: string, group: string) =>
        v1Record(
          mutated(noncanonicalOpen(), (v) => {
            v.pc.pc_id = pc;
            v.workforce.determination.key = `population-pc/${pc}/representation`;
            v.read.occupancy.legacy.key = popPcOccupancyKey(pc);
            v.read.occupancy.pickup.key = populationWorkshopPickupOccupancyKey(pc);
          }),
          { key: populationWorkshopPickupOccupancyKey(pc), group_id: group },
        );
      expect(s([v1Record(), other("pc-b", "g-b")])).toBe(
        "one accepted election registers one occupancy",
      );
      const closure = (pc: string, group: string) =>
        v2Record(
          mutated(noncanonicalClosedPossessed(), (v) => {
            v.pc.pc_id = pc;
            v.election.choice.key = `p5-fixture/election/choice-${pc}`;
            v.election.action.key = `p5-fixture/election/action-${pc}`;
            v.workforce.determination.key = `population-pc/${pc}/representation`;
            v.read.occupancy.legacy.key = popPcOccupancyKey(pc);
            v.read.occupancy.pickup.key = populationWorkshopPickupOccupancyKey(pc);
          }),
          { key: populationWorkshopPickupOccupancyKey(pc), group_id: group },
        );
      expect(s([closure("pc-b", "g-b"), closure("pc-c", "g-c")])).toBe(
        "one possession closes one occupancy",
      );
    });
  });

  describe("the pinned duration digest", () => {
    it("accepts the digest of the source the occupancy embeds and refuses any other", () => {
      expect(
        populationWorkshopPickupOccupancyDurationDigestViolation(
          S2_SOURCE_SHA256,
          noncanonicalOpen(),
        ),
      ).toBeNull();
      const altered = mutated(noncanonicalDurationSource(), (s) => (s.band.floor.value = 31));
      expect(sha256Canonical(altered)).not.toBe(S2_SOURCE_SHA256);
      expect(
        populationWorkshopPickupOccupancyDurationDigestViolation(
          sha256Canonical(altered),
          noncanonicalOpen(),
        ),
      ).toBe("the occupancy does not pin the duration source's digest");
    });
  });
});

describe("S2 the structural S0 join: the POSSESSED closure and the possession it pins", () => {
  const join = (possession = noncanonicalJoinedPossession(), record = v2Record()) =>
    populationWorkshopPickupOccupancyPossessionJoinViolation(possession, record);
  it("accepts a possession that repeats the occupancy's identity and is earned at exactly J", () => {
    expect(join()).toBeNull();
  });
  const JOIN: readonly (readonly [string, (p: any) => void, string])[] = [
    ["another campaign", (p) => (p.campaign_id = "other"), "campaign differs"],
    [
      "another profile digest",
      (p) => (p.profile_pin_sha256 = "e".repeat(64)),
      "profile digest differs",
    ],
    [
      "another original policy",
      (p) => (p.policy.history_verification_id = "other"),
      "policy identity differs",
    ],
    ["another PC", (p) => (p.pc.pc_id = "other-pc"), "PC or binding differs"],
    ["another binding", (p) => (p.pc.binding.version = 9), "PC or binding differs"],
    ["another locality", (p) => (p.locality.locus.entity_id = "other-locus"), "locality differs"],
    [
      "a possession earned one after J",
      (p) => (p.earned_at.value = 1161),
      "earned instant is not the occupancy's",
    ],
    [
      "a possession earned one before J",
      (p) => (p.earned_at.value = 1159),
      "earned instant is not the occupancy's",
    ],
    [
      "a possession of another conserved reference",
      (p) => (p.conserved_reference = "durable:other"),
      "address derived from the possession's world",
    ],
    [
      "a possession of another world",
      (p) => (p.locality.world.entity_id = "other-world"),
      "address derived from the possession's world",
    ],
  ];
  it.each(JOIN)("refuses a possession of %s", (_n, change, reason) => {
    expect(join(mutated(noncanonicalJoinedPossession(), change))).toContain(reason);
  });
  it("refuses to join an OPEN record, a refused or unstarted closure, and a version-2 pin that is not version 1", () => {
    expect(join(undefined, v1Record())).toContain("CLOSED version 2");
    expect(join(undefined, v2Record(noncanonicalClosedRefused()))).toBe(
      "only the POSSESSED terminal joins a possession",
    );
    expect(join(undefined, v2Record(noncanonicalClosedUnstarted()))).toBe(
      "only the POSSESSED terminal joins a possession",
    );
    expect(join(undefined, v2Record(noncanonicalOpen()))).toContain(
      "the occupancy record is invalid",
    );
  });
  it("proves NO same election and NO same object: a possession whose cause, acceptance and release are unrelated to the election still joins structurally (BLUE review of the S0 join)", () => {
    // the join compares campaign, profile, policy, PC, locality, the address the closure pins, and J. It compares no election identity
    // and no object identity, because neither value carries the other's: so these changes are invisible to it, by design.
    const unrelated = mutated(noncanonicalJoinedPossession(), (p) => {
      p.result_cause = {
        owner: "p5_fixture_unrelated_owner",
        facet: "p5_fixture_unrelated_facet",
        key: "p5-fixture/some/other/handling-result",
        version: 7,
        group_id: "p5-fixture-unrelated-group",
      };
      p.accepted.receipt = {
        group_id: p.accepted.object.group_id,
        intent_id: "p5-fixture-unrelated-intent",
        revision: 3,
        group_sha256: "9".repeat(64),
      };
      p.release.exercise = {
        group_id: p.release.pin.group_id,
        intent_id: "p5-fixture-unrelated-exercise",
        revision: 4,
        group_sha256: "8".repeat(64),
      };
    });
    expect(join(unrelated)).toBeNull();
    // and the occupancy's election pins appear nowhere in the possession: there is nothing in it to compare them with
    const occupancy = noncanonicalClosedPossessed();
    expect(JSON.stringify(unrelated)).not.toContain(occupancy.election.choice.key);
    expect(JSON.stringify(unrelated)).not.toContain(occupancy.election.action.key);
    expect(JSON.stringify(unrelated)).not.toContain(occupancy.interval.ordered_cut.pin.key);
  });
  it("joins the exact value the receipts name, and never proves the possession genuine: the verdict carries no receipt, only null or a rule", () => {
    const verdict = join();
    expect(verdict === null || typeof verdict === "string").toBe(true);
  });
});

describe("S2 distinctness from the legacy CPAA-C1 occupancy", () => {
  it("the legacy schema refuses the new value and the new schema refuses the legacy value", () => {
    expect(PopulationPcOccupancySchema.safeParse(noncanonicalOpen()).success).toBe(false);
    const legacy = {
      pc_id: S2_PC,
      act_id: "act-1",
      status: "OPEN",
      interval: { from: S2_S, to: S2_J },
      commitment: { fact_key: "k", version: 1 },
      mechanism: { fact_key: "m", version: 1 },
      representation: { fact_key: "r", version: 1 },
      committer: { owner: "population", facet: FACET_POPULATION_PC_OCCUPANCY },
    };
    expect(PopulationPcOccupancySchema.safeParse(legacy).success).toBe(true);
    expect(parse(legacy).success).toBe(false);
  });
  it("the new value binds no CPAA act, commitment or mechanism: none of those fields has a representation", () => {
    for (const field of ["act_id", "commitment", "mechanism", "representation", "committer"])
      expect(parse(mutated(noncanonicalOpen(), (v) => (v[field] = "x"))).success, field).toBe(
        false,
      );
  });
});
