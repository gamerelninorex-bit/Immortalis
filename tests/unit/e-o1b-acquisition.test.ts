/**
 * E-O1b T1 and T2: the sealed record's contract and the two registrations. No campaign, no journal.
 */
import { describe, expect, it } from "vitest";
import {
  ENDOWMENT_ITEM_ID,
  SetupAcquisitionSchema,
  SetupEarnedPlaceSchema,
  setupAcquisitionKey,
  setupEarnedPlaceKey,
} from "@immortalis/contracts";
import {
  ALL_FACT_KINDS,
  EPISTEMIC_ACCESS_FACT_KINDS,
  EPISTEMIC_SETUP_FACT_KINDS,
  EPISTEMIC_SETUP_RULE,
  resolveKey,
} from "@immortalis/engine";
import { identityMismatch } from "../../packages/engine/src/owners/admission.ts";

const record = {
  campaign_id: "campaign-e-o1b",
  world_id: "world-e-o1b",
  pc_id: "pc-e-o1b",
  reserved_id: "opaque:reservation-0001",
  link_hash: "a".repeat(64),
  item_id: ENDOWMENT_ITEM_ID,
  statement: "I remember a lantern held up at dawn.",
  classification: "ORIGIN_MEMORY",
  referee: { fact_key: "referee/decision-e-o1b", version: 1 },
  candidate_digest: "b".repeat(64),
  custody: { group_id: "group-custody", revision: 7, group_sha256: "c".repeat(64) },
};

describe("the record contract", () => {
  const accepts = (value: unknown) => SetupAcquisitionSchema.safeParse(value).success;

  it("accepts the whole record and no other shape", () => {
    expect(SetupAcquisitionSchema.parse(record)).toEqual(record);
    expect(accepts({ ...record, extra: 1 })).toBe(false);
    for (const field of Object.keys(record)) {
      const partial: Record<string, unknown> = { ...record };
      delete partial[field];
      expect(accepts(partial), `without ${field}`).toBe(false);
    }
    // none of the identifiers that stay on the trusted side has a place in it
    for (const field of ["subject_hash", "setup_id", "proof_hash"])
      expect(accepts({ ...record, [field]: "d".repeat(64) }), field).toBe(false);
  });

  it.each<[string, Record<string, unknown>]>([
    ["another item", { item_id: "mirror/body" }],
    ["another class", { classification: "SETTING_PREMISE" }],
    ["a short identifier", { reserved_id: "a".repeat(15) }],
    ["a long identifier", { reserved_id: "a".repeat(97) }],
    ["an identifier with a space", { reserved_id: "opaque reservation 0001" }],
    ["a link hash that is no digest", { link_hash: "a".repeat(63) }],
    ["an empty statement", { statement: "" }],
    ["an over-long statement", { statement: "a".repeat(501) }],
    ["a revision of zero", { custody: { ...record.custody, revision: 0 } }],
    ["an extra custody field", { custody: { ...record.custody, basis: "x" } }],
  ])("refuses %s", (_, over) => {
    expect(accepts({ ...record, ...over })).toBe(false);
  });

  it("the outcome value is a ruled result with its pins, not a bare outcome", () => {
    const pin = { group_id: "group-ruling", revision: 9, group_sha256: "d".repeat(64) };
    const withheld = {
      campaign_id: "campaign-e-o1b",
      world_id: "world-e-o1b",
      pc_id: "pc-e-o1b",
      recognition_id: "e".repeat(64),
      recognition: pin,
      acquisition: pin,
      outcome: "WITHHELD",
    };
    const accepts = (value: unknown) => SetupEarnedPlaceSchema.safeParse(value).success;
    expect(accepts(withheld)).toBe(true);
    for (const outcome of ["RECOGNIZED", "WITHHELD"])
      expect(accepts({ pc_id: "pc-e-o1b", outcome })).toBe(false);
    expect(accepts({ ...withheld, outcome: "OTHER" })).toBe(false);
    expect(accepts({ ...withheld, why: "" })).toBe(false);
  });
});

describe("the two registrations", () => {
  const slots = [
    ["epistemic_setup_acquisition", setupAcquisitionKey("pc-e-o1b")],
    ["epistemic_setup_earned_place", setupEarnedPlaceKey("pc-e-o1b")],
  ] as const;

  it.each(slots)("%s owns exactly its own key", (id, key) => {
    const found = resolveKey(key)!;
    expect(found.ids).toEqual(["pc-e-o1b"]);
    expect(found.kind).toMatchObject({
      id,
      owner: "epistemic_access",
      facet: "epistemic_access",
      im: "IM-10",
      lifecycle: "SEALED",
      rule: EPISTEMIC_SETUP_RULE,
    });
    expect(ALL_FACT_KINDS.filter((k) => k.keyPattern.test(key))).toEqual([found.kind]);
    expect(resolveKey(`${key}/again`)).toBeNull();
    expect(identityMismatch(found.kind, found.ids, { pc_id: "pc-e-o1b" })).toBeNull();
    expect(identityMismatch(found.kind, found.ids, { pc_id: "pc-other" })).toBe(
      "PC identity does not match the key",
    );
  });

  it("sit directly after the Epistemic access kinds", () => {
    const first = ALL_FACT_KINDS.indexOf(EPISTEMIC_ACCESS_FACT_KINDS[0]!);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(EPISTEMIC_SETUP_FACT_KINDS.map((k) => k.id)).toEqual(slots.map(([id]) => id));
    expect(
      ALL_FACT_KINDS.slice(
        first,
        first + EPISTEMIC_ACCESS_FACT_KINDS.length + EPISTEMIC_SETUP_FACT_KINDS.length,
      ),
    ).toEqual([...EPISTEMIC_ACCESS_FACT_KINDS, ...EPISTEMIC_SETUP_FACT_KINDS]);
  });

  it("cite E v4 as design lineage, not as a spec lock", () => {
    expect(EPISTEMIC_SETUP_RULE).toMatchObject({
      native_pin: "2026-12-18T04:11:18.157Z",
      effective_basis: "ratified-design-brief-not-spec-locked",
    });
    expect(EPISTEMIC_SETUP_RULE.authority_lineage.join(" ")).toContain("not a spec-lock pin");
  });
});
