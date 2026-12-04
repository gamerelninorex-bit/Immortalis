/* eslint-disable @typescript-eslint/no-explicit-any -- the falsifiers poke at raw, deliberately malformed values */
import { describe, expect, it } from "vitest";
import {
  FACET_WORLD_FALLBACK_ENTITY,
  FACET_WORLD_WORKSHOP_PICKUP_POSSESSION,
  FallbackPhysicalEntitySchema,
  OWNER_WORLD_STATE,
  WorldWorkshopPickupPossessionSchema,
  isReservedWorldWorkshopPickupPossessionWrite,
  isWorldWorkshopPickupPossessionAddress,
  reservedWorldWorkshopPickupPossessionKey,
  worldFallbackEntityKey,
  worldWorkshopPickupPossessionKey,
  worldWorkshopPickupPossessionIdentityViolation,
} from "@immortalis/contracts";
import {
  ALL_FACT_KINDS,
  CANONICAL_OWNER_REGISTRY,
  factKind,
  resolveKey,
} from "../../packages/engine/src/owners/registry.ts";
import { pickupPossessionShape } from "../../packages/engine/src/owners/pickup-possession.ts";
import {
  P5_KEY,
  P5_LOCUS,
  P5_REF,
  P5_WORLD,
  noncanonicalPossession,
} from "../support/p5-s0-possession-fixture.ts";

/**
 * P5 S0 — pure, nonwriting shape and equality/identity checks of the DORMANT possession relation.
 * Every positive below is a well-shaped NONCANONICAL fixture: no original cause or release exists behind it and nothing here writes.
 */

const clone = <T>(v: T): T => structuredClone(v);
const shape = (value: unknown, key = P5_KEY) => pickupPossessionShape(key, value);
const mutate = (f: (v: ReturnType<typeof noncanonicalPossession>) => void) => {
  const v = clone(noncanonicalPossession());
  f(v);
  return v;
};

describe("S0 registered kind, address and field map", () => {
  it("registers exactly one SEALED World-State kind under its own facet, keyed by world and conserved reference only", () => {
    const kinds = ALL_FACT_KINDS.filter((k) => k.facet === FACET_WORLD_WORKSHOP_PICKUP_POSSESSION);
    expect(kinds.map((k) => k.id)).toEqual(["world_workshop_pickup_possession"]);
    const kind = factKind("world_workshop_pickup_possession");
    expect(kind).toMatchObject({
      owner: OWNER_WORLD_STATE,
      facet: "world_workshop_pickup_possession",
      lifecycle: "SEALED",
      im: "IM-03",
    });
    expect(kind.facet).not.toBe(FACET_WORLD_FALLBACK_ENTITY);
    expect(CANONICAL_OWNER_REGISTRY.get(OWNER_WORLD_STATE)?.has(kind.facet)).toBe(true);
    expect(P5_KEY).toBe(`world/${P5_WORLD}/pickup-possession/${P5_REF}`);
    expect(resolveKey(P5_KEY)).toMatchObject({ ids: [P5_WORLD, P5_REF] });
    expect(resolveKey(P5_KEY)?.kind.id).toBe("world_workshop_pickup_possession");
  });

  it("states the field map: campaign/profile/history, acceptance, release, PC/binding, locus, cause, earned instant", () => {
    expect(Object.keys(WorldWorkshopPickupPossessionSchema.shape)).toEqual([
      "campaign_id",
      "profile_pin_sha256",
      "policy",
      "conserved_reference",
      "accepted",
      "release",
      "pc",
      "locality",
      "result_cause",
      "earned_at",
    ]);
    // no field in which a title, holding, inventory, carry, transfer, duration, election request or result narrative could be stated
    for (const forbidden of [
      "title",
      "holder",
      "holding",
      "inventory",
      "carry",
      "transfer",
      "duration",
      "request",
      "quantity",
      "condition",
      "receipt",
    ])
      expect(Object.keys(WorldWorkshopPickupPossessionSchema.shape)).not.toContain(forbidden);
  });

  it("leaves the accepted fallback entity (v1) and its sibling key spaces unchanged", () => {
    expect(Object.keys(FallbackPhysicalEntitySchema.shape)).toEqual([
      "entity_id",
      "entity_class",
      "quantity",
      "condition",
      "locality",
      "custodian",
      "accepted_from",
    ]);
    const entity = factKind("world_fallback_entity");
    expect(entity.keyPattern.test(worldFallbackEntityKey(P5_WORLD, P5_REF))).toBe(true);
    expect(entity.keyPattern.test(P5_KEY)).toBe(false);
    expect(resolveKey(worldFallbackEntityKey(P5_WORLD, P5_REF))?.kind.id).toBe(
      "world_fallback_entity",
    );
    expect(resolveKey(`${worldFallbackEntityKey(P5_WORLD, P5_REF)}/transition`)?.kind.id).toBe(
      "world_entity_transition",
    );
  });
});

describe("S0 strict shape: the noncanonical positive", () => {
  it("a well-shaped fixture passes the nonwriting shape and identity check, and only that", () => {
    const value = noncanonicalPossession();
    expect(WorldWorkshopPickupPossessionSchema.safeParse(value).success).toBe(true);
    expect(shape(value)).toEqual({ ok: true });
  });

  it("has one address for one conserved object across distinct release pins, versions and request aliases", () => {
    const a = noncanonicalPossession();
    const b = mutate((v) => {
      v.release.pin.key = "gip/instrument/another-release";
      v.release.pin.version = 9;
      v.release.pin.group_id = "another-release-group";
      v.release.exercise.group_id = "another-release-group";
      v.release.exercise.intent_id = "another-request-alias";
    });
    expect(shape(a)).toEqual({ ok: true });
    expect(shape(b)).toEqual({ ok: true });
    // the address is a function of the world and the conserved reference ALONE: no second storage address exists
    expect(worldWorkshopPickupPossessionKey(P5_WORLD, a.conserved_reference)).toBe(P5_KEY);
    expect(worldWorkshopPickupPossessionKey(P5_WORLD, b.conserved_reference)).toBe(P5_KEY);
    expect(worldWorkshopPickupPossessionKey.length).toBe(2);
    // a release, version or request alias in the address is not a second address: it is not the registered address at all
    for (const alias of [
      `${P5_KEY}/gip/instrument/p5-fixture-release`,
      `${P5_KEY}/1`,
      `world/${P5_WORLD}/pickup-possession/gip-instrument-p5-fixture-release`,
      `world/${P5_WORLD}/pickup-possession/p5-fixture-request-alias`,
    ]) {
      expect(shape(a, alias)).toMatchObject({ ok: false });
    }
  });
});

describe("S0 falsifying canonical refusals of shape and identity", () => {
  it("refuses a wrong key: another world, another conserved reference, another subtree, a missing id", () => {
    const value = noncanonicalPossession();
    expect(shape(value, worldWorkshopPickupPossessionKey("another-world", P5_REF))).toEqual({
      ok: false,
      reason: "world does not match the key",
    });
    expect(shape(value, worldWorkshopPickupPossessionKey(P5_WORLD, "durable:another"))).toEqual({
      ok: false,
      reason: "conserved reference does not match the key",
    });
    for (const key of [
      `world/${P5_WORLD}/entity/${P5_REF}`,
      `world/${P5_WORLD}/pickup-possession`,
      `world/${P5_WORLD}/pickup-possession/`,
      `world/${P5_WORLD}/pickup-possessions/${P5_REF}`,
      `pickup-possession/${P5_REF}`,
    ])
      expect(shape(value, key), key).toMatchObject({ ok: false });
  });

  it("refuses a wrong owner, facet, version or key on each typed pin", () => {
    const cases: [string, (v: ReturnType<typeof noncanonicalPossession>) => void][] = [
      ["accepted owner", (v) => void (v.accepted.object.owner = "production" as never)],
      ["accepted facet", (v) => void (v.accepted.object.facet = "world_locus" as never)],
      [
        "accepted version 2 (the entity is sealed at v1)",
        (v) => void (v.accepted.object.version = 2 as never),
      ],
      ["accepted version 0", (v) => void (v.accepted.object.version = 0 as never)],
      ["release owner", (v) => void (v.release.pin.owner = "world_state" as never)],
      ["binding owner", (v) => void (v.pc.binding.owner = "pc_existence" as never)],
      ["binding facet", (v) => void (v.pc.binding.facet = "existence_contract" as never)],
      ["binding key", (v) => void (v.pc.binding.key = "role-registry/binding/other" as never)],
    ];
    for (const [name, change] of cases)
      expect(shape(mutate(change)), name).toMatchObject({ ok: false });
  });

  it("refuses mismatched pins: the accepted object, the receipts and the locality each equal what they derive from", () => {
    const cases: [string, (v: ReturnType<typeof noncanonicalPossession>) => void][] = [
      [
        "accepted key of another world",
        (v) => void (v.accepted.object.key = worldFallbackEntityKey("other", P5_REF)),
      ],
      [
        "accepted key of another reference",
        (v) => void (v.accepted.object.key = worldFallbackEntityKey(P5_WORLD, "durable:other")),
      ],
      [
        "acceptance receipt of another group",
        (v) => void (v.accepted.receipt.group_id = "another-group"),
      ],
      [
        "exercise receipt of another group",
        (v) => void (v.release.exercise.group_id = "another-group"),
      ],
      [
        "world reference not the world profile",
        (v) => void (v.locality.world.fact_key = `world/${P5_WORLD}/locus/${P5_LOCUS}`),
      ],
      [
        "locus reference of another world",
        (v) => void (v.locality.locus.fact_key = `world/other/locus/${P5_LOCUS}`),
      ],
      [
        "locus reference of another locus",
        (v) => void (v.locality.locus.fact_key = `world/${P5_WORLD}/locus/other`),
      ],
      [
        "conserved reference differs from the accepted object",
        (v) => void (v.conserved_reference = "durable:other"),
      ],
    ];
    for (const [name, change] of cases)
      expect(shape(mutate(change)), name).toMatchObject({ ok: false });
  });

  it("refuses a self-referential cause: the cause is never this fact's own address", () => {
    const value = mutate((v) => void (v.result_cause.key = P5_KEY));
    expect(WorldWorkshopPickupPossessionSchema.safeParse(value).success).toBe(true);
    expect(worldWorkshopPickupPossessionIdentityViolation(P5_WORLD, P5_REF, value)).toBe(
      "a possession cannot be its own cause",
    );
    expect(shape(value)).toEqual({ ok: false, reason: "a possession cannot be its own cause" });
  });

  it("refuses an extra or a missing field at every level, never carrying an unmodelled one", () => {
    const base = noncanonicalPossession();
    const extras: [string, (v: Record<string, any>) => void][] = [
      ["top", (v) => void (v["inventory"] = {})],
      ["policy", (v) => void (v["policy"]["note"] = "x")],
      ["accepted", (v) => void (v["accepted"]["title"] = "x")],
      ["accepted.object", (v) => void (v["accepted"]["object"]["quantity"] = 1)],
      ["accepted.receipt", (v) => void (v["accepted"]["receipt"]["state_sha256"] = "e".repeat(64))],
      ["release", (v) => void (v["release"]["price"] = 1)],
      ["pc", (v) => void (v["pc"]["holder"] = "x")],
      ["locality", (v) => void (v["locality"]["corridor"] = "x")],
      ["result_cause", (v) => void (v["result_cause"]["duration"] = 1)],
      ["earned_at", (v) => void (v["earned_at"]["extra"] = 1)],
    ];
    for (const [name, change] of extras) {
      const v = clone(base) as Record<string, any>;
      change(v);
      expect(shape(v), `extra at ${name}`).toMatchObject({ ok: false });
    }
    for (const field of Object.keys(base)) {
      const v = clone(base) as Record<string, any>;
      delete v[field];
      expect(shape(v), `missing ${field}`).toMatchObject({ ok: false });
    }
    expect(shape(null)).toMatchObject({ ok: false });
    expect(shape([])).toMatchObject({ ok: false });
  });
});

describe("S0 reserved-surface predicate", () => {
  it("reserves the whole possession subtree and the facet, and nothing else", () => {
    const facet = (key: string, f: string) =>
      isReservedWorldWorkshopPickupPossessionWrite({ key, facet: f });
    expect(facet(P5_KEY, "anything")).toBe(true);
    expect(facet(`world/${P5_WORLD}/pickup-possession`, "anything")).toBe(true);
    expect(facet(`world/${P5_WORLD}/pickup-possession/${P5_REF}/alias/deeper`, "anything")).toBe(
      true,
    );
    expect(facet("any/key", FACET_WORLD_WORKSHOP_PICKUP_POSSESSION)).toBe(true);
    expect(isWorldWorkshopPickupPossessionAddress(P5_KEY)).toBe(true);
    for (const key of [
      worldFallbackEntityKey(P5_WORLD, P5_REF),
      `world/${P5_WORLD}/profile`,
      `world/${P5_WORLD}/pickup-possessions/${P5_REF}`,
      `world/${P5_WORLD}/x/pickup-possession/${P5_REF}`,
      `pickup-possession/${P5_REF}`,
    ])
      expect(facet(key, "world_locus"), key).toBe(false);
  });

  it("names the first reserved key of a group, and a possession-facet group through any key it writes", () => {
    const w = (key: string, f = "world_locus") => ({ key, facet: f });
    expect(
      reservedWorldWorkshopPickupPossessionKey({
        facet: "world_locus",
        writes: [w("a"), w(P5_KEY)],
      }),
    ).toBe(P5_KEY);
    expect(
      reservedWorldWorkshopPickupPossessionKey({
        facet: FACET_WORLD_WORKSHOP_PICKUP_POSSESSION,
        writes: [w("unrelated/key")],
      }),
    ).toBe("unrelated/key");
    expect(
      reservedWorldWorkshopPickupPossessionKey({ facet: "world_locus", writes: [w("a"), w("b")] }),
    ).toBeUndefined();
    // the label alone is refused, even for a group that names no key at all (the empty string stands for "no key", never undefined)
    expect(
      reservedWorldWorkshopPickupPossessionKey({
        facet: FACET_WORLD_WORKSHOP_PICKUP_POSSESSION,
        writes: [],
      }),
    ).toBe("");
  });
});
