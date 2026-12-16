// T-ACT2-R1 contract evidence: the package genesis policy and the journal-entry custody projection are strict, optional and additive.
// A predecessor package carries neither and keeps its exact bytes and hashes; a successor package carries the one immutable policy, and its
// entries carry either `null` or the exact constant-size projection and nothing else.
import { describe, expect, it } from "vitest";
import {
  CustodyStageRefSchema,
  GenesisSchema,
  JournalEntrySchema,
  ManifestSchema,
  TEMPORAL_CUSTODY_POLICY,
  TemporalCustodyProjectionSchema,
} from "@immortalis/contracts";

const sha = (c: string) => c.repeat(64);
const stage = (n: number) => ({
  group_id: `stage-group:${sha("a")}-${n}`,
  intent_id: `stage-intent:${sha("b")}-${n}`,
  revision: n,
  group_sha256: sha("c"),
});
const projection = () => ({
  clock: {
    version: 3,
    time: { unit: "seconds", value: 100 },
    group_id: "g-clock",
    intent_id: "i-clock",
  },
  authority: {
    key: "temporal/transaction-authority/tx-1",
    group_id: "g-open",
    intent_id: "i-open",
    group_sha256: sha("d"),
  },
  transaction_id: "tx-1",
  stationary_pc: null,
  first: stage(5),
  latest: stage(7),
  count: 2,
  accumulator: sha("e"),
});

describe("T-ACT2-R1 package schema: the genesis policy", () => {
  it("is one immutable literal, optional in the genesis and the manifest, and rejects any other value", () => {
    expect(TEMPORAL_CUSTODY_POLICY).toBe("T-ACT2-R1-CUSTODY-V1");
    for (const schema of [GenesisSchema, ManifestSchema]) {
      const shape = (
        schema as unknown as {
          shape: Record<string, { safeParse(v: unknown): { success: boolean } }>;
        }
      ).shape;
      expect(shape.custody_policy!.safeParse(TEMPORAL_CUSTODY_POLICY).success).toBe(true);
      expect(shape.custody_policy!.safeParse(undefined).success).toBe(true);
      expect(shape.custody_policy!.safeParse("T-ACT2-R1-CUSTODY-V2").success).toBe(false);
      expect(shape.custody_policy!.safeParse(null).success).toBe(false);
      expect(shape.custody_policy!.safeParse(true).success).toBe(false);
    }
  });
});

describe("T-ACT2-R1 package schema: the custody projection", () => {
  it("accepts the exact constant-size projection, and a stationary PC only as an exact id or null", () => {
    expect(TemporalCustodyProjectionSchema.safeParse(projection()).success).toBe(true);
    expect(
      TemporalCustodyProjectionSchema.safeParse({ ...projection(), stationary_pc: "pc-1" }).success,
    ).toBe(true);
    expect(
      TemporalCustodyProjectionSchema.safeParse({ ...projection(), stationary_pc: undefined })
        .success,
    ).toBe(false);
  });

  it("is strict: an extra key anywhere, a missing key, a zero count or revision and a non-hash accumulator are all refused", () => {
    const bad = (mutate: (p: ReturnType<typeof projection>) => unknown) =>
      TemporalCustodyProjectionSchema.safeParse(mutate(projection())).success;
    expect(bad((p) => ({ ...p, extra: 1 }))).toBe(false);
    expect(bad((p) => ({ ...p, clock: { ...p.clock, extra: 1 } }))).toBe(false);
    expect(bad((p) => ({ ...p, authority: { ...p.authority, extra: 1 } }))).toBe(false);
    expect(bad((p) => ({ ...p, first: { ...p.first, extra: 1 } }))).toBe(false);
    const { accumulator: _a, ...withoutAccumulator } = projection();
    void _a;
    expect(bad(() => withoutAccumulator)).toBe(false);
    expect(bad((p) => ({ ...p, count: 0 }))).toBe(false);
    expect(bad((p) => ({ ...p, count: 1.5 }))).toBe(false);
    expect(bad((p) => ({ ...p, clock: { ...p.clock, version: 0 } }))).toBe(false);
    expect(bad((p) => ({ ...p, first: { ...p.first, revision: 0 } }))).toBe(false);
    expect(bad((p) => ({ ...p, accumulator: "not-a-hash" }))).toBe(false);
    expect(CustodyStageRefSchema.safeParse({ ...stage(1), extra: 1 }).success).toBe(false);
  });

  it("is constant-size: the encoded projection does not grow with the number of folded owned stages", () => {
    const small = JSON.stringify(projection());
    const many = JSON.stringify({ ...projection(), count: 1_000_000, latest: stage(9_999_999) });
    expect(Math.abs(many.length - small.length)).toBeLessThan(40);
  });
});

describe("T-ACT2-R1 package schema: the journal entry field", () => {
  const entryShape = (
    JournalEntrySchema as unknown as {
      shape: { temporal_custody: { safeParse(v: unknown): { success: boolean } } };
    }
  ).shape;

  it("is optional (a predecessor entry carries none), nullable (empty) or the exact projection, and nothing else", () => {
    expect(entryShape.temporal_custody.safeParse(undefined).success).toBe(true);
    expect(entryShape.temporal_custody.safeParse(null).success).toBe(true);
    expect(entryShape.temporal_custody.safeParse(projection()).success).toBe(true);
    expect(entryShape.temporal_custody.safeParse({}).success).toBe(false);
    expect(entryShape.temporal_custody.safeParse({ ...projection(), extra: 1 }).success).toBe(
      false,
    );
    expect(entryShape.temporal_custody.safeParse("held").success).toBe(false);
  });

  it("leaves every predecessor field of the entry in place: the new field adds no required key", () => {
    const shape = (JournalEntrySchema as unknown as { shape: Record<string, unknown> }).shape;
    for (const key of ["revision", "prev_sha256", "group", "receipt", "entry_sha256"])
      expect(Object.keys(shape), key).toContain(key);
    expect(Object.keys(shape)).toContain("temporal_custody");
  });
});
