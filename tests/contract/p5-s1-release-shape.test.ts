/* eslint-disable @typescript-eslint/no-explicit-any -- the falsifiers poke at deep copies of fixture values */
// P5 S1 (pure half): the dormant typed GIP release contract, its structural lifecycle and identity checks, and its structural join to the S0
// possession. Everything here judges SHAPE and STRUCTURAL TRANSITION only. No test signs, resolves an owner, reads a clock or adopts a
// profile, and every value is a NONCANONICAL fixture (tests/support/p5-s1-release-fixture.ts): passing a check below is never admission,
// never an authority, applicability, time or availability verdict.
import { describe, expect, it } from "vitest";
import {
  FACET_GIP_WORKSHOP_PICKUP_RELEASE,
  GIP_WORKSHOP_PICKUP_RELEASE_KIND,
  GipWorkshopPickupReleaseSchema,
  PickupReleaseConstitutionSchema,
  PICKUP_RELEASE_CONSTITUTION_SECTION,
  gipWorkshopPickupReleaseConstitutionViolation,
  gipWorkshopPickupReleaseIdentityViolation,
  gipWorkshopPickupReleaseKey,
  gipWorkshopPickupReleaseRecordViolation,
  gipWorkshopPickupReleaseSelfGrantViolation,
  gipWorkshopPickupReleaseSetViolation,
  gipWorkshopPickupReleaseTransitionViolation,
  isGipWorkshopPickupReleaseAddress,
  isReservedGipWorkshopPickupReleaseWrite,
  parseGipWorkshopPickupReleaseKey,
  reservedGipWorkshopPickupReleaseKey,
  workshopPickupReleaseSourceJoinViolation,
  type GipWorkshopPickupRelease,
  type GipWorkshopPickupReleaseRecord,
} from "@immortalis/contracts";
import {
  pickupReleaseConstitutionDigest,
  pickupReleaseConstitutionShape,
  pickupReleaseShape,
} from "../../packages/engine/src/owners/pickup-release.ts";
import {
  S1_CONSTITUTION_SHA256,
  S1_KEY,
  S1_OPERATION,
  S1_V1_GROUP,
  S1_WORLD,
  noncanonicalConstitution,
  noncanonicalIssued,
  noncanonicalJoinedPossession,
  noncanonicalRevoked,
  v1Record,
  v2Record,
} from "../support/p5-s1-release-fixture.ts";

/** deep-copy a value and apply a change to the copy: every falsifier is the positive control minus exactly one thing */
const mutated = <T>(base: T, change: (copy: any) => void): T => {
  // a JSON round trip, not structuredClone: structuredClone keeps shared references, so a falsifier would change two fields at once
  const copy = JSON.parse(JSON.stringify(base)) as any;
  change(copy);
  return copy as T;
};
const issued = () => noncanonicalIssued();
const revoked = () => noncanonicalRevoked();
const rec = (value: GipWorkshopPickupRelease, over: Partial<GipWorkshopPickupReleaseRecord> = {}) =>
  ({ ...v1Record(value), ...over }) as GipWorkshopPickupReleaseRecord;

describe("P5 S1 address, facet and reserved surface", () => {
  it("has one dedicated facet and kind id and the one exclusive address of the operation", () => {
    expect(FACET_GIP_WORKSHOP_PICKUP_RELEASE).toBe("gip_workshop_pickup_release");
    expect(GIP_WORKSHOP_PICKUP_RELEASE_KIND).toBe("gip_workshop_pickup_release");
    expect(PICKUP_RELEASE_CONSTITUTION_SECTION).toBe("pickup_release_constitution");
    expect(gipWorkshopPickupReleaseKey("w", "request:d")).toBe(
      "gip/workshop-pickup-release/w/request:d",
    );
    expect(parseGipWorkshopPickupReleaseKey(S1_KEY)).toEqual({
      worldId: S1_WORLD,
      operationId: S1_OPERATION,
    });
  });

  it("reserves the whole subtree and the facet, wider than the one registered address", () => {
    for (const key of [
      S1_KEY,
      `${S1_KEY}/alias`,
      "gip/workshop-pickup-release",
      "gip/workshop-pickup-release/only-one-segment",
    ])
      expect(isGipWorkshopPickupReleaseAddress(key), key).toBe(true);
    for (const key of [
      "gip/workshop-pickup-releases/w/o",
      "gip/instrument/p5",
      "gip/institution/i/identity",
      "world/w/pickup-possession/x",
    ])
      expect(isGipWorkshopPickupReleaseAddress(key), key).toBe(false);
    expect(
      isReservedGipWorkshopPickupReleaseWrite({
        key: "unrelated",
        facet: FACET_GIP_WORKSHOP_PICKUP_RELEASE,
      }),
    ).toBe(true);
    expect(isReservedGipWorkshopPickupReleaseWrite({ key: S1_KEY, facet: "anything" })).toBe(true);
    expect(
      isReservedGipWorkshopPickupReleaseWrite({
        key: "unrelated",
        facet: "gip_institution_identity",
      }),
    ).toBe(false);
  });

  it("only the one registered address parses to an identity; a sibling or alias under the subtree does not", () => {
    for (const key of [
      `${S1_KEY}/alias`,
      "gip/workshop-pickup-release/w",
      "gip/workshop-pickup-release//o",
    ])
      expect(parseGipWorkshopPickupReleaseKey(key), key).toBeNull();
  });

  it("finds the reserved key of a group by key, by facet or by label, and none for a lawful group", () => {
    const w = (key: string, facet = "f") => ({ key, facet });
    expect(reservedGipWorkshopPickupReleaseKey({ facet: "f", writes: [w("a"), w(S1_KEY)] })).toBe(
      S1_KEY,
    );
    expect(
      reservedGipWorkshopPickupReleaseKey({
        facet: "f",
        writes: [w("a", FACET_GIP_WORKSHOP_PICKUP_RELEASE)],
      }),
    ).toBe("a");
    expect(
      reservedGipWorkshopPickupReleaseKey({
        facet: FACET_GIP_WORKSHOP_PICKUP_RELEASE,
        writes: [w("zz")],
      }),
    ).toBe("zz");
    expect(
      reservedGipWorkshopPickupReleaseKey({ facet: FACET_GIP_WORKSHOP_PICKUP_RELEASE, writes: [] }),
    ).toBe("");
    expect(
      reservedGipWorkshopPickupReleaseKey({ facet: "f", writes: [w("a"), w("b")] }),
    ).toBeUndefined();
  });
});

describe("P5 S1 positive fixtures (noncanonical shape only)", () => {
  it("parses a well-formed version 1 ISSUED and version 2 REVOKED release and the constitution section", () => {
    expect(GipWorkshopPickupReleaseSchema.safeParse(issued()).success).toBe(true);
    expect(GipWorkshopPickupReleaseSchema.safeParse(revoked()).success).toBe(true);
    expect(PickupReleaseConstitutionSchema.safeParse(noncanonicalConstitution()).success).toBe(
      true,
    );
  });

  it("passes the record, transition, constitution, set and self-grant structural checks", () => {
    expect(gipWorkshopPickupReleaseRecordViolation(v1Record())).toBeNull();
    expect(gipWorkshopPickupReleaseRecordViolation(v2Record())).toBeNull();
    expect(gipWorkshopPickupReleaseTransitionViolation(null, v1Record())).toBeNull();
    expect(gipWorkshopPickupReleaseTransitionViolation(v1Record(), v2Record())).toBeNull();
    expect(gipWorkshopPickupReleaseIdentityViolation(S1_KEY, issued())).toBeNull();
    expect(gipWorkshopPickupReleaseSelfGrantViolation(v1Record())).toBeNull();
    expect(gipWorkshopPickupReleaseSelfGrantViolation(v2Record())).toBeNull();
    expect(gipWorkshopPickupReleaseSetViolation([v1Record(), v2Record()])).toBeNull();
    expect(
      gipWorkshopPickupReleaseConstitutionViolation(
        noncanonicalConstitution(),
        S1_CONSTITUTION_SHA256,
        issued(),
      ),
    ).toBeNull();
    expect(
      gipWorkshopPickupReleaseConstitutionViolation(
        noncanonicalConstitution(),
        S1_CONSTITUTION_SHA256,
        revoked(),
      ),
    ).toBeNull();
  });

  it("joins structurally to the S0 possession's ORIGINAL version 1 release pin and exercise identity", () => {
    expect(
      workshopPickupReleaseSourceJoinViolation(noncanonicalJoinedPossession(), v1Record()),
    ).toBeNull();
  });

  it("the engine shape check states the same, and recomputes the constitution digest", () => {
    expect(pickupReleaseShape(S1_KEY, issued())).toEqual({ ok: true });
    expect(pickupReleaseShape(S1_KEY, revoked())).toEqual({ ok: true });
    expect(pickupReleaseConstitutionDigest(noncanonicalConstitution())).toBe(
      S1_CONSTITUTION_SHA256,
    );
    expect(pickupReleaseConstitutionShape(noncanonicalConstitution(), issued())).toEqual({
      ok: true,
    });
  });
});

describe("P5 S1 strictness: nothing outside the typed contract is representable", () => {
  it("refuses an extra field at every level and every unsupported term", () => {
    const cases: [string, (v: any) => void][] = [
      ["a top-level extra field", (v) => (v.price = 1)],
      ["a nested scope extra field", (v) => (v.scope.job.discount = 1)],
      ["a payment term", (v) => (v.terms.payment = "PRICE")],
      ["a title term", (v) => (v.terms.title = "GRANTED")],
      ["a sunset", (v) => (v.terms.sunset = "7_DAYS")],
      ["a carry term", (v) => (v.terms.carry = "TRANSFERABLE")],
      ["a repeat-use term", (v) => (v.terms.use = "REPEATABLE")],
      ["another revocation cut", (v) => (v.terms.revocation = "ANYTIME")],
      ["another effectivity", (v) => (v.terms.effective = "IMMEDIATE")],
      ["another permission", (v) => (v.terms.permission = "TRANSFER_TITLE")],
      ["an unknown status", (v) => (v.status = "SUSPENDED")],
      ["a missing exercise", (v) => delete v.exercise],
      ["a zero quantity", (v) => (v.scope.output.quantity.amount = 0)],
      ["a second schema version", (v) => (v.schema_version = 2)],
      ["a non-hex profile digest", (v) => (v.profile.raw_sha256 = "xyz")],
    ];
    for (const [name, change] of cases)
      expect(
        GipWorkshopPickupReleaseSchema.safeParse(mutated(issued(), change)).success,
        name,
      ).toBe(false);
  });

  it("refuses a constitution section that is not strict or grants another competence", () => {
    const cases: [string, (c: any) => void][] = [
      ["another section name", (c) => (c.section = "other_section")],
      ["an extra field", (c) => (c.general_property_power = true)],
      ["another offer competence", (c) => (c.competence.offer = "GENERAL_PROPERTY")],
      ["another withdrawal competence", (c) => (c.competence.withdraw = "ANYTIME")],
      ["a request not derived from the demand", (c) => (c.scope.request_id = "request:other")],
      ["an operation that is not the request", (c) => (c.scope.operation_id = "op-other")],
      [
        "a conserved reference not derived from the operation",
        (c) => (c.scope.conserved_reference = "durable:x"),
      ],
    ];
    for (const [name, change] of cases)
      expect(
        PickupReleaseConstitutionSchema.safeParse(mutated(noncanonicalConstitution(), change))
          .success,
        name,
      ).toBe(false);
  });
});

describe("P5 S1 falsifiers: identity, key, world, operation, campaign, profile, pins", () => {
  it("refuses a value whose address, world or operation is not its own", () => {
    expect(
      gipWorkshopPickupReleaseRecordViolation(
        v1Record(issued(), { key: gipWorkshopPickupReleaseKey("other-world", S1_OPERATION) }),
      ),
    ).toBe("world does not match the key");
    expect(
      gipWorkshopPickupReleaseRecordViolation(
        v1Record(issued(), { key: gipWorkshopPickupReleaseKey(S1_WORLD, "request:other") }),
      ),
    ).toBe("operation does not match the key");
    for (const key of [`${S1_KEY}/alias`, "gip/institution/i/identity", "unrelated"])
      expect(gipWorkshopPickupReleaseRecordViolation(v1Record(issued(), { key }))).toBe(
        "the key is not the one registered release address",
      );
    expect(pickupReleaseShape(`${S1_KEY}/alias`, issued())).toMatchObject({ ok: false });
    expect(pickupReleaseShape("unrelated", issued())).toMatchObject({ ok: false });
  });

  it("refuses version and status that disagree, a version gap and a version beyond two", () => {
    expect(gipWorkshopPickupReleaseRecordViolation(v1Record(revoked()))).toBe(
      "version 1 is the ISSUED record",
    );
    expect(gipWorkshopPickupReleaseRecordViolation(v2Record(issued()))).toBe(
      "version 2 is the REVOKED record",
    );
    for (const version of [0, 3, 4, -1])
      expect(
        gipWorkshopPickupReleaseRecordViolation(v1Record(issued(), { version })),
        String(version),
      ).toBe("a release has only versions 1 and 2");
  });

  it("refuses every identity that is not derived from the one demand, operation and world", () => {
    const cases: [string, (v: any) => void][] = [
      ["a request that is not the demand's", (v) => (v.scope.job.request_id = "request:other")],
      ["an operation that is not the request", (v) => (v.scope.job.operation_id = "op-other")],
      [
        "a conserved reference not derived from the operation",
        (v) => (v.scope.job.conserved_reference = "durable:other"),
      ],
      [
        "an expected acceptance at another key",
        (v) => (v.scope.acceptance.key = "world/w/entity/other"),
      ],
      [
        "a world reference that is not the world's profile",
        (v) => (v.scope.locality.world.fact_key = "world/x/profile"),
      ],
      [
        "a locus reference of another world",
        (v) => (v.scope.locality.locus.fact_key = "world/x/locus/p5-locus"),
      ],
      [
        "an institution pin that is not an identity address",
        (v) => (v.authority.institution.key = "gip/institution/i"),
      ],
      [
        "an office of another institution",
        (v) => (v.authority.office.key = "gip/institution/other/office/p5-fixture-release-office"),
      ],
      [
        "a Scope Binding of another office",
        (v) =>
          (v.authority.scope_binding.key =
            "gip/institution/p5-fixture-institution/office/other/scope-binding/b"),
      ],
      [
        "a binding pin that is not the one PC slot",
        (v) => (v.scope.pc.binding.key = "role-registry/binding/other"),
      ],
      ["a card not owned by World-State", (v) => (v.card.fact.owner = "gip")],
    ];
    for (const [name, change] of cases)
      expect(gipWorkshopPickupReleaseRecordViolation(rec(mutated(issued(), change))), name).toBe(
        "the value violates the release contract",
      );
  });

  it("refuses a self-grant, structurally: the release, its recipient or its acceptance as its own authority, holder proof, signer or source", () => {
    const OWN = "a release cannot be its own authority, holder proof or card";
    const BINDING = "the recipient's binding cannot be an authority or a card";
    const ACCEPTED = "the accepted object cannot be an authority or a card";
    const RECIPIENT = "the recipient cannot be the releasing holder or signer";
    const SOURCE = "a release cannot be sourced from its own commit group";
    const cases: [string, (v: any) => void, string][] = [
      ["the release as its own governing order", (v) => (v.authority.order.key = S1_KEY), OWN],
      [
        "the release facet as an authority",
        (v) =>
          (v.authority.order = {
            ...v.authority.order,
            owner: "gip",
            facet: FACET_GIP_WORKSHOP_PICKUP_RELEASE,
          }),
        OWN,
      ],
      ["the release as the holder's proof", (v) => (v.exercise.holder.proof.key = S1_KEY), OWN],
      ["the release as its own card", (v) => (v.card.fact.key = S1_KEY), OWN],
      [
        "the recipient's binding as an authority",
        (v) => (v.authority.order.key = "role-registry/binding/role.player_character"),
        BINDING,
      ],
      [
        "the recipient's binding as the holder's proof",
        (v) => (v.exercise.holder.proof.key = "role-registry/binding/role.player_character"),
        BINDING,
      ],
      [
        "the accepted object as the card",
        (v) => (v.card.fact.key = v.scope.acceptance.key),
        ACCEPTED,
      ],
      [
        "the accepted object as the governing order",
        (v) => (v.authority.order.key = v.scope.acceptance.key),
        ACCEPTED,
      ],
      [
        "the recipient as the releasing holder",
        (v) => (v.exercise.holder.holder_id = v.scope.pc.pc_id),
        RECIPIENT,
      ],
      [
        "the recipient as the signer",
        (v) => (v.exercise.signer_key_id = v.scope.pc.pc_id),
        RECIPIENT,
      ],
      [
        "the release's own commit group as its source",
        (v) => (v.exercise.source_receipt.group_id = S1_V1_GROUP),
        SOURCE,
      ],
    ];
    for (const [name, change, message] of cases) {
      const record = rec(mutated(issued(), change));
      expect(gipWorkshopPickupReleaseSelfGrantViolation(record), name).toBe(message);
      // the record-level check carries the same refusal (these values are well-shaped: only the self-grant is wrong)
      expect(gipWorkshopPickupReleaseRecordViolation(record), name).toBe(message);
    }
    // the same applies to the act a revocation performs
    for (const [name, change, message] of [
      [
        "a revoking recipient",
        (v: any) => (v.revocation.exercise.holder.holder_id = v.scope.pc.pc_id),
        RECIPIENT,
      ],
      [
        "a revocation sourced from the revoking commit group",
        (v: any) => (v.revocation.exercise.source_receipt.group_id = "p5-fixture-release-v2-group"),
        SOURCE,
      ],
    ] as const)
      expect(
        gipWorkshopPickupReleaseSelfGrantViolation(v2Record(mutated(revoked(), change))),
        name,
      ).toBe(message);
  });
});

describe("P5 S1 amend S1-01: the card pins the ORIGINAL fact's digest, distinct from the card text digest (RED clause C)", () => {
  const parse = (value: unknown) => GipWorkshopPickupReleaseSchema.safeParse(value);
  const messages = (value: unknown) => {
    const result = parse(value);
    return result.success ? [] : result.error.issues.map((i) => i.message);
  };

  it("is the positive control: the pin names the fact (owner, facet, key, version, group) and its content digest, beside the text digest", () => {
    const { card } = issued();
    expect(card.fact).toMatchObject({ owner: "world_state", key: "p5-fixture/card", version: 1 });
    expect(card.fact_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(card.text_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(card.fact_sha256).not.toBe(card.text_sha256);
    expect(parse(issued()).success).toBe(true);
    expect(parse(revoked()).success).toBe(true);
    expect(gipWorkshopPickupReleaseRecordViolation(v1Record())).toBeNull();
    expect(gipWorkshopPickupReleaseRecordViolation(v2Record())).toBeNull();
  });

  it("refuses a card that pins the text digest alone, at either lifecycle status: text equality does not stand for fact identity", () => {
    for (const base of [issued, revoked]) {
      const textOnly = mutated(base(), (v) => delete v.card.fact_sha256);
      expect(parse(textOnly).success, base.name).toBe(false);
      expect(
        gipWorkshopPickupReleaseRecordViolation(
          base === issued ? v1Record(textOnly) : v2Record(textOnly),
        ),
        base.name,
      ).toBe("the value violates the release contract");
      expect(pickupReleaseShape(S1_KEY, textOnly), base.name).toMatchObject({ ok: false });
    }
  });

  it("refuses a missing, malformed or aliased fact digest and any extra key beside the pin", () => {
    const bad: [string, (v: any) => void][] = [
      ["null", (v) => (v.card.fact_sha256 = null)],
      ["an empty string", (v) => (v.card.fact_sha256 = "")],
      ["a number", (v) => (v.card.fact_sha256 = 7)],
      ["a short digest", (v) => (v.card.fact_sha256 = "7".repeat(63))],
      ["a long digest", (v) => (v.card.fact_sha256 = "7".repeat(65))],
      ["an uppercase digest", (v) => (v.card.fact_sha256 = "A".repeat(64))],
      ["a non-hex digest", (v) => (v.card.fact_sha256 = "g".repeat(64))],
      ["a prefixed digest", (v) => (v.card.fact_sha256 = `sha256:${"7".repeat(64)}`)],
      ["a digest on the pin instead", (v) => (v.card.fact.fact_sha256 = "7".repeat(64))],
      [
        "an aliased digest name",
        (v) => ((v.card.fact_digest = v.card.fact_sha256), delete v.card.fact_sha256),
      ],
      ["an extra key beside the pin", (v) => (v.card.price = 1)],
    ];
    for (const [name, change] of bad)
      expect(parse(mutated(issued(), change)).success, name).toBe(false);
  });

  it("refuses a fact digest that merely repeats the card text digest: the digest of a fact's value is not the digest of its text", () => {
    for (const value of [
      mutated(issued(), (v) => (v.card.fact_sha256 = v.card.text_sha256)),
      mutated(revoked(), (v) => (v.card.fact_sha256 = v.card.text_sha256)),
    ]) {
      expect(messages(value)).toContain(
        "the card fact digest is the original fact's, never the card text's",
      );
      expect(
        gipWorkshopPickupReleaseRecordViolation(v1Record(value as GipWorkshopPickupRelease)),
      ).toBe("the value violates the release contract");
    }
  });

  it("holds the original card fact and its digest immutable from version 1 to version 2", () => {
    const changes: [string, (v: any) => void][] = [
      ["the fact digest", (v) => (v.card.fact_sha256 = "8".repeat(64))],
      ["the fact key", (v) => (v.card.fact.key = "p5-fixture/other-card")],
      ["the fact version", (v) => (v.card.fact.version = 2)],
      [
        "the fact's committing group",
        (v) => (v.card.fact.group_id = "p5-fixture-other-card-group"),
      ],
      ["the card text digest", (v) => (v.card.text_sha256 = "c".repeat(64))],
    ];
    for (const [name, change] of changes) {
      const next = v2Record(GipWorkshopPickupReleaseSchema.parse(mutated(revoked(), change)));
      expect(gipWorkshopPickupReleaseTransitionViolation(v1Record(), next), name).toBe(
        "the original issue is immutable: card changed",
      );
    }
    // the control: an unchanged card carries through unchanged, digest included
    expect(revoked().card).toEqual(issued().card);
    expect(gipWorkshopPickupReleaseTransitionViolation(v1Record(), v2Record())).toBeNull();
  });

  it("keeps the constitution out of fact identity: it adopts the card TEXT, so a matching text never establishes which fact carries it", () => {
    const c = noncanonicalConstitution();
    expect("fact_sha256" in c.card).toBe(false);
    // the constitution check judges text only and is silent about the fact digest: it neither requires nor vouches for it
    expect(
      gipWorkshopPickupReleaseConstitutionViolation(
        c,
        S1_CONSTITUTION_SHA256,
        mutated(issued(), (v) => (v.card.fact_sha256 = "8".repeat(64))),
      ),
    ).toBeNull();
    expect(
      gipWorkshopPickupReleaseConstitutionViolation(
        c,
        S1_CONSTITUTION_SHA256,
        mutated(issued(), (v) => (v.card.text_sha256 = "9".repeat(64))),
      ),
    ).toBe("the card text is not the constitution's");
    // a constitution section that tried to supply the fact digest is not representable
    expect(
      PickupReleaseConstitutionSchema.safeParse(
        mutated(c, (v) => (v.card.fact_sha256 = "7".repeat(64))),
      ).success,
    ).toBe(false);
  });
});

describe("P5 S1 constitution: the release repeats and never supplies", () => {
  const c = noncanonicalConstitution();
  const check = (
    value: GipWorkshopPickupRelease,
    constitution = c,
    digest = S1_CONSTITUTION_SHA256,
  ) => gipWorkshopPickupReleaseConstitutionViolation(constitution, digest, value);

  it("refuses a release that pins another digest, and a section altered after the digest was taken", () => {
    expect(check(mutated(issued(), (v) => (v.constitution_sha256 = "f".repeat(64))))).toBe(
      "the release does not pin the constitution section's digest",
    );
    const altered = noncanonicalConstitution({ source_purpose: "p5-altered-purpose" });
    expect(pickupReleaseConstitutionDigest(altered)).not.toBe(S1_CONSTITUTION_SHA256);
    expect(pickupReleaseConstitutionShape(altered, issued())).toMatchObject({ ok: false });
    expect(check(issued(), altered)).not.toBeNull();
  });

  it("refuses every value the release supplies that the constitution does not grant", () => {
    const cases: [string, (v: any) => void, string][] = [
      [
        "another world",
        (v) => {
          // a coherent move of the whole locality, so only the constitution (not the release's own derivations) can refuse it
          v.scope.locality.world.entity_id = "other";
          v.scope.locality.world.fact_key = "world/other/profile";
          v.scope.locality.locus.fact_key = "world/other/locus/p5-locus";
          v.scope.acceptance.key = "world/other/entity/durable:request:p5-demand";
        },
        "world is not the constitution's",
      ],
      [
        "another locus",
        (v) => {
          v.scope.locality.locus.entity_id = "other";
          v.scope.locality.locus.fact_key = "world/p5-world/locus/other";
        },
        "locus is not the constitution's",
      ],
      ["another PC", (v) => (v.scope.pc.pc_id = "other-pc"), "the PC is not the constitution's"],
      [
        "another class",
        (v) => (v.scope.output.output_class = "other"),
        "class, quantity or condition is not the constitution's",
      ],
      [
        "another quantity",
        (v) => (v.scope.output.quantity.amount = 2),
        "class, quantity or condition is not the constitution's",
      ],
      [
        "another condition",
        (v) => (v.scope.output.condition = "other"),
        "class, quantity or condition is not the constitution's",
      ],
      [
        "another card text",
        (v) => (v.card.text_sha256 = "9".repeat(64)),
        "the card text is not the constitution's",
      ],
      [
        "another governing order",
        (v) => (v.authority.order.key = "p5-other/order"),
        "the governing order is not the constitution's",
      ],
      [
        "another institution (the whole owner chain moved coherently)",
        (v) => {
          v.authority.institution.key = "gip/institution/other/identity";
          v.authority.office.key = "gip/institution/other/office/p5-fixture-release-office";
          v.authority.scope_binding.key =
            "gip/institution/other/office/p5-fixture-release-office/scope-binding/p5-fixture-scope-binding";
        },
        "the institution is not the constitution's",
      ],
      [
        "another office (its Scope Binding moved with it)",
        (v) => {
          v.authority.office.key = "gip/institution/p5-fixture-institution/office/other";
          v.authority.scope_binding.key =
            "gip/institution/p5-fixture-institution/office/other/scope-binding/p5-fixture-scope-binding";
        },
        "the release office is not the constitution's",
      ],
      [
        "another Scope Binding",
        (v) =>
          (v.authority.scope_binding.key =
            "gip/institution/p5-fixture-institution/office/p5-fixture-release-office/scope-binding/other"),
        "the Scope Binding is not the constitution's",
      ],
      [
        "another signer",
        (v) => (v.exercise.signer_key_id = "other-signer"),
        "the signer key is not the admitted one",
      ],
      [
        "another purpose",
        (v) => (v.exercise.purpose = "other-purpose"),
        "the signed source purpose is not the constitution's",
      ],
      [
        "another acting holder",
        (v) => (v.exercise.holder.holder_id = "other-holder"),
        "the acting holder is not the constitution's holder",
      ],
    ];
    for (const [name, change, message] of cases) {
      const value = GipWorkshopPickupReleaseSchema.parse(mutated(issued(), change));
      expect(check(value), name).toBe(message);
    }
  });

  it("holds a revocation to the same signer, purpose and holder", () => {
    const base = revoked();
    for (const [name, change, message] of [
      [
        "signer",
        (v: any) => (v.revocation.exercise.signer_key_id = "other"),
        "the signer key is not the admitted one",
      ],
      [
        "purpose",
        (v: any) => (v.revocation.exercise.purpose = "other"),
        "the signed source purpose is not the constitution's",
      ],
      [
        "holder",
        (v: any) => (v.revocation.exercise.holder.holder_id = "other"),
        "the acting holder is not the constitution's holder",
      ],
    ] as const)
      expect(check(GipWorkshopPickupReleaseSchema.parse(mutated(base, change))), name).toBe(
        message,
      );
  });
});

describe("P5 S1 lifecycle: version 1 ISSUED, at most one terminal version 2 REVOKED, original issue immutable", () => {
  it("refuses a first write that is not version 1, and any record that is itself invalid", () => {
    expect(gipWorkshopPickupReleaseTransitionViolation(null, v2Record())).toBe(
      "the first write of a release is version 1 ISSUED",
    );
    expect(gipWorkshopPickupReleaseTransitionViolation(null, v1Record(revoked()))).toBe(
      "version 1 is the ISSUED record",
    );
  });

  it("refuses a reissue, a competing issue, a version gap, a successor to a revocation and a successor at another address", () => {
    expect(
      gipWorkshopPickupReleaseTransitionViolation(
        v1Record(),
        v1Record(issued(), { group_id: "g2" }),
      ),
    ).toBe("a release version advances by exactly one");
    expect(
      gipWorkshopPickupReleaseTransitionViolation(
        v1Record(),
        v1Record(mutated(issued(), (v) => (v.exercise.message_sha256 = "7".repeat(64)))),
      ),
    ).toBe("a release version advances by exactly one");
    expect(
      gipWorkshopPickupReleaseTransitionViolation(v1Record(), v1Record(issued(), { version: 3 })),
    ).toBe("a release has only versions 1 and 2");
    expect(
      gipWorkshopPickupReleaseTransitionViolation(
        v2Record(),
        v2Record(revoked(), { group_id: "g3" }),
      ),
    ).toBe("a revoked release is terminal");
    expect(gipWorkshopPickupReleaseTransitionViolation(v2Record(), v1Record())).toBe(
      "a revoked release is terminal",
    );
    expect(
      gipWorkshopPickupReleaseTransitionViolation(
        v1Record(),
        v2Record(revoked(), { key: gipWorkshopPickupReleaseKey(S1_WORLD, "request:other") }),
      ),
    ).toEqual(expect.any(String));
  });

  it("refuses a revocation committed by the group that committed the issue", () => {
    expect(
      gipWorkshopPickupReleaseTransitionViolation(
        v1Record(),
        v2Record(revoked(), { group_id: S1_V1_GROUP }),
      ),
    ).toEqual(expect.any(String));
  });

  it("refuses a successor that changes any original field (scope, terms and original issue never change)", () => {
    const fields: [string, (v: any) => void][] = [
      ["campaign_id", (v) => (v.campaign_id = "other-campaign")],
      ["profile", (v) => (v.profile.raw_sha256 = "c".repeat(64))],
      ["constitution_sha256", (v) => (v.constitution_sha256 = "c".repeat(64))],
      ["policy", (v) => (v.policy.history_verification_id = "other-history")],
      ["authority", (v) => (v.authority.order.version = 2)],
      ["scope", (v) => (v.scope.output.quantity.amount = 2)],
      ["card", (v) => (v.card.text_sha256 = "c".repeat(64))],
      ["terms", (v) => (v.terms.payment = "NONE")], // control: an identical value is no change
      ["exercise", (v) => (v.exercise.message_sha256 = "c".repeat(64))],
    ];
    for (const [field, change] of fields) {
      const next = v2Record(GipWorkshopPickupReleaseSchema.parse(mutated(revoked(), change)));
      const result = gipWorkshopPickupReleaseTransitionViolation(v1Record(), next);
      if (field === "terms") expect(result).toBeNull();
      else expect(result, field).toBe(`the original issue is immutable: ${field} changed`);
    }
  });

  it("requires a fresh signed message and receipt, referencing exactly the committed version 1", () => {
    const revision = (change: (v: any) => void) =>
      gipWorkshopPickupReleaseRecordViolation(v2Record(mutated(revoked(), change)));
    expect(
      revision((v) => (v.revocation.exercise.message_sha256 = v.exercise.message_sha256)),
    ).toBe("the value violates the release contract");
    expect(
      revision((v) => (v.revocation.exercise.source_receipt = { ...v.exercise.source_receipt })),
    ).toBe("the value violates the release contract");
    expect(
      revision(
        (v) => (v.revocation.exercise.source_receipt.revision = v.exercise.source_receipt.revision),
      ),
    ).toBe("the value violates the release contract");
    expect(revision((v) => (v.revocation.effective_cut.release.group_id = "other"))).toBe(
      "the value violates the release contract",
    );
    expect(revision((v) => (v.revocation.exercise.target.version = 2))).toBe(
      "the value violates the release contract",
    );
    const wrongTarget = (change: (v: any) => void) =>
      gipWorkshopPickupReleaseTransitionViolation(v1Record(), v2Record(mutated(revoked(), change)));
    expect(
      wrongTarget((v) => {
        v.revocation.exercise.target.group_id = "g-other";
        v.revocation.effective_cut.release.group_id = "g-other";
      }),
    ).toBe("the revocation references exactly the committed version 1");
    expect(
      wrongTarget((v) => {
        v.revocation.exercise.target.key = gipWorkshopPickupReleaseKey(S1_WORLD, "request:other");
        v.revocation.effective_cut.release.key = v.revocation.exercise.target.key;
      }),
    ).toEqual(expect.any(String));
    expect(wrongTarget((v) => (v.revocation.exercise.signer_key_id = "other-signer"))).toBe(
      "the revocation is signed under the admitted signer key of the issue",
    );
    expect(wrongTarget((v) => (v.revocation.exercise.purpose = "other-purpose"))).toBe(
      "the revocation carries the signed source purpose of the issue",
    );
  });
});

describe("P5 S1 duplicate and reuse across records", () => {
  it("refuses a version written twice, a shared commit group, a reused message, a reused receipt and a second address for one object", () => {
    expect(
      gipWorkshopPickupReleaseSetViolation([v1Record(), v1Record(issued(), { group_id: "g9" })]),
    ).toBe("a version is written once at an address");
    expect(
      gipWorkshopPickupReleaseSetViolation([
        v1Record(),
        v2Record(revoked(), { group_id: S1_V1_GROUP }),
      ]),
    ).toBe("a commit group writes one release record");
    const other = (change: (v: any) => void, over: Partial<GipWorkshopPickupReleaseRecord> = {}) =>
      v1Record(GipWorkshopPickupReleaseSchema.parse(mutated(issued(), change)), {
        key: gipWorkshopPickupReleaseKey("other-world", S1_OPERATION),
        group_id: "g-other",
        ...over,
      });
    const moved = (v: any) => {
      v.scope.locality.world = { fact_key: "world/other-world/profile", entity_id: "other-world" };
      v.scope.locality.locus = {
        fact_key: "world/other-world/locus/p5-locus",
        entity_id: "p5-locus",
      };
      v.scope.acceptance.key = "world/other-world/entity/durable:request:p5-demand";
    };
    expect(gipWorkshopPickupReleaseSetViolation([v1Record(), other(moved)])).toBe(
      "a signed message authorizes one act",
    );
    expect(
      gipWorkshopPickupReleaseSetViolation([
        v1Record(),
        other((v) => {
          moved(v);
          v.exercise.message_sha256 = "8".repeat(64);
        }),
      ]),
    ).toBe("a source receipt carries one act");
    expect(
      gipWorkshopPickupReleaseSetViolation([
        v1Record(),
        other((v) => {
          moved(v);
          v.exercise.message_sha256 = "8".repeat(64);
          v.exercise.source_receipt.group_id = "g-new";
          v.exercise.source_receipt.intent_id = "i-new";
        }),
      ]),
    ).toBeNull();
    // a second address for the SAME object (same world and conserved reference) under another key
    const twin = rec(issued(), {
      key: `${S1_KEY.replace(S1_OPERATION, "request:p5-demand-alias")}`,
      group_id: "g-twin",
    });
    expect(
      gipWorkshopPickupReleaseSetViolation([
        v1Record(),
        {
          ...twin,
          value: mutated(twin.value, (v: any) => {
            v.exercise.message_sha256 = "6".repeat(64);
            v.exercise.source_receipt.group_id = "g-new2";
            v.exercise.source_receipt.intent_id = "i-new2";
          }),
        },
      ]),
    ).toBe("one conserved object has one release address");
  });
});

describe("P5 S1 structural join to the S0 possession's original v1 release pin and exercise identity", () => {
  const join = (possessionChange: (p: any) => void, record = v1Record(), release = issued()) =>
    workshopPickupReleaseSourceJoinViolation(
      mutated(noncanonicalJoinedPossession(release), possessionChange),
      record,
    );

  it("is the positive control, and S0's own fixture (opaque release pin, another operation) is NOT structurally compatible", () => {
    expect(join(() => {})).toBeNull();
  });

  it("refuses a possession that does not pin the dedicated facet, this address, version 1 or the committing group", () => {
    expect(join((p) => (p.release.pin.facet = "gip_institution_identity"))).toBe(
      "the release pin is in the dedicated release facet",
    );
    expect(join((p) => (p.release.pin.key = "gip/instrument/p5-fixture-release"))).toBe(
      "the release pin is the address derived from the possession's world and operation",
    );
    expect(join((p) => (p.release.pin.version = 2))).toBe("the release pin is version 1");
    expect(join((p) => (p.release.pin.group_id = "other-group"))).toBe(
      "the release pin is the group that committed the original issue",
    );
    expect(join((p) => (p.release.exercise.group_id = "other-group"))).toBe(
      "the exercise receipt is the receipt of the group that committed the original issue",
    );
  });

  it("refuses a possession that restates anything the release fixed differently", () => {
    expect(join((p) => (p.conserved_reference = "durable:other"))).toBe(
      "conserved reference differs from the release's",
    );
    expect(join((p) => (p.campaign_id = "other-campaign"))).toBe(
      "campaign differs from the release's",
    );
    expect(join((p) => (p.profile_pin_sha256 = "d".repeat(64)))).toBe(
      "profile digest differs from the release's",
    );
    expect(join((p) => (p.policy.history_verification_id = "other"))).toBe(
      "original policy identity differs from the release's",
    );
    expect(join((p) => (p.accepted.object.key = "world/p5-world/entity/durable:other"))).toBe(
      "the accepted object is not the release's expected acceptance",
    );
    expect(join((p) => (p.pc.pc_id = "other-pc"))).toBe("PC or binding differs from the release's");
    expect(join((p) => (p.pc.binding.version = 2))).toBe(
      "PC or binding differs from the release's",
    );
    expect(join((p) => (p.locality.locus.entity_id = "other-locus"))).toBe(
      "locality differs from the release's",
    );
  });

  it("refuses an acceptance, source or cause that coincides with the release", () => {
    expect(
      join((p) => {
        p.accepted.receipt.group_id = S1_V1_GROUP;
        p.accepted.object.group_id = S1_V1_GROUP;
      }),
    ).toBe("the acceptance is a different commit from the release");
    expect(join((p) => (p.result_cause.key = S1_KEY))).toBe(
      "a release cannot be the cause of the possession it releases",
    );
    expect(join((p) => (p.accepted.receipt.group_id = "p5-fixture-issue-source-group"))).toBe(
      "the acceptance receipt is not the release's source receipt",
    );
  });

  it("keeps two receipt roles distinct: the GIP committed-issue receipt and the signed-source receipt are never equated", () => {
    const possession = noncanonicalJoinedPossession();
    const signedSource = issued().exercise.source_receipt;
    // the join passes while the two receipts differ in every field: no equality between the roles is required or invented
    expect(possession.release.exercise.group_id).toBe(S1_V1_GROUP);
    expect(signedSource.group_id).not.toBe(possession.release.exercise.group_id);
    expect(signedSource.intent_id).not.toBe(possession.release.exercise.intent_id);
    expect(signedSource.revision).not.toBe(possession.release.exercise.revision);
    expect(signedSource.group_sha256).not.toBe(possession.release.exercise.group_sha256);
    expect(workshopPickupReleaseSourceJoinViolation(possession, v1Record())).toBeNull();
    // the join compares the possession's exercise to the commit that wrote version 1, and does NOT accept the signed-source receipt in its place
    expect(
      join((p) => {
        p.release.exercise = { ...p.release.exercise, ...signedSource };
      }),
    ).toBe("the exercise receipt is the receipt of the group that committed the original issue");
    // and a release that cites its own commit as the signed source is refused by the release itself (the roles cannot coincide)
    expect(
      gipWorkshopPickupReleaseSelfGrantViolation(
        v1Record(mutated(issued(), (v) => (v.exercise.source_receipt.group_id = S1_V1_GROUP))),
      ),
    ).toBe("a release cannot be sourced from its own commit group");
  });

  it("joins only the ORIGINAL version 1, never the revocation, and never an invalid release record", () => {
    expect(
      workshopPickupReleaseSourceJoinViolation(noncanonicalJoinedPossession(), v2Record()),
    ).toBe("a possession pins the ORIGINAL version 1 issue");
    expect(
      workshopPickupReleaseSourceJoinViolation(
        noncanonicalJoinedPossession(),
        v1Record(issued(), { key: `${S1_KEY}/alias` }),
      ),
    ).toMatch(/^the release record is invalid/);
  });

  it("does not alter S0: the S0 possession keeps parsing exactly as it did, and its own noncanonical fixture is not a release join", async () => {
    const { noncanonicalPossession } = await import("../support/p5-s0-possession-fixture.ts");
    expect(workshopPickupReleaseSourceJoinViolation(noncanonicalPossession(), v1Record())).toEqual(
      expect.any(String),
    );
  });
});
