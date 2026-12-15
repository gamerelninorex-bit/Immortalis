import { describe, expect, it } from "vitest";
import type { CivicSpan, OwnerFact } from "@immortalis/contracts";
import { civicSpanBytes, sha256Utf8 } from "@immortalis/engine";

/**
 * The exact UTF-8 byte span rule of ACT-1B / CIVIC-1A P0 (executable lowering section 3), against deliberately multibyte source text:
 * offsets and lengths count BYTES of the persisted UTF-8 string, never UTF-16 units or characters, and both ends sit on codepoint boundaries.
 */
const TEXT = "café ✓ clearing \u{1F332} ok";
const fact = (value: unknown, version = 3, group = "g-seed"): OwnerFact =>
  ({ key: "world/w1/profile", version, provenance: { group_id: group }, value }) as OwnerFact;
const seed = fact({ premise: TEXT, insertion_supporting_constraints: [{ statement: TEXT }] });
const completion = fact({ selection: { actors: { constraints: [TEXT] } } }, 2, "g-completion");
const facts = { seed, completion };

const byteSpan = (needle: string, path = "premise", over: Partial<CivicSpan> = {}): CivicSpan => {
  const bytes = Buffer.from(TEXT, "utf8");
  const at = Buffer.from(needle, "utf8");
  const offset = bytes.indexOf(at);
  return {
    pin: { key: seed.key, version: 3, group_id: "g-seed" },
    field_path: path,
    offset_bytes: offset,
    length_bytes: at.length,
    sha256: sha256Utf8(at),
    ...over,
  };
};

describe("civic source spans are exact UTF-8 byte spans", () => {
  it("resolves multibyte spans by byte offset and length", () => {
    for (const needle of ["café", "é", "✓", "\u{1F332}", "clearing", TEXT]) {
      const result = civicSpanBytes(byteSpan(needle), facts);
      expect("bytes" in result, needle).toBe(true);
      if ("bytes" in result) expect(result.bytes.toString("utf8")).toBe(needle);
    }
    const path = "insertion_supporting_constraints[0].statement";
    expect("bytes" in civicSpanBytes(byteSpan("✓", path), facts)).toBe(true);
  });

  it("resolves the leaf of the Completion only under its own pin", () => {
    const leaf = byteSpan("café", "selection.actors.constraints[0]", {
      pin: { key: completion.key, version: 2, group_id: "g-completion" },
    });
    expect("bytes" in civicSpanBytes(leaf, facts)).toBe(true);
    // the same span pinned to the seed's pin is not the Completion's leaf
    expect("error" in civicSpanBytes({ ...leaf, pin: byteSpan("café").pin }, facts)).toBe(true);
  });

  it("refuses a character or UTF-16 offset where the byte offset differs", () => {
    const needle = "clearing";
    const charOffset = TEXT.indexOf(needle);
    const span = byteSpan(needle);
    expect(charOffset).not.toBe(span.offset_bytes);
    expect("error" in civicSpanBytes({ ...span, offset_bytes: charOffset }, facts)).toBe(true);
  });

  it("refuses a span that begins or ends inside a codepoint", () => {
    const accent = byteSpan("é");
    const inside = civicSpanBytes(
      { ...accent, offset_bytes: accent.offset_bytes + 1, length_bytes: 1 },
      facts,
    );
    expect("error" in inside).toBe(true);
    if ("error" in inside) expect(inside.error).toMatch(/codepoint boundaries/);
    const early = civicSpanBytes({ ...accent, length_bytes: 1 }, facts);
    expect("error" in early).toBe(true);
    if ("error" in early) expect(early.error).toMatch(/codepoint boundaries/);
    const tree = byteSpan("\u{1F332}");
    expect(
      "error" in
        civicSpanBytes({ ...tree, offset_bytes: tree.offset_bytes + 2, length_bytes: 2 }, facts),
    ).toBe(true);
  });

  it("refuses an overrun, a wrong hash, a stale pin, another group and an unsupported path", () => {
    const span = byteSpan("clearing");
    const total = Buffer.byteLength(TEXT, "utf8");
    expect("error" in civicSpanBytes({ ...span, length_bytes: total }, facts)).toBe(true);
    expect("error" in civicSpanBytes({ ...span, offset_bytes: total + 1 }, facts)).toBe(true);
    expect("error" in civicSpanBytes({ ...span, offset_bytes: -1 } as CivicSpan, facts)).toBe(true);
    expect("error" in civicSpanBytes({ ...span, sha256: "0".repeat(64) }, facts)).toBe(true);
    expect(
      "error" in
        civicSpanBytes({ ...span, pin: { ...span.pin, version: span.pin.version + 1 } }, facts),
    ).toBe(true);
    expect(
      "error" in civicSpanBytes({ ...span, pin: { ...span.pin, group_id: "g-other" } }, facts),
    ).toBe(true);
    for (const path of [
      "premise.x",
      "world_id",
      "insertion_supporting_constraints[01].statement",
      "constructor",
    ])
      expect("error" in civicSpanBytes({ ...span, field_path: path }, facts), path).toBe(true);
    // a non-string field is not a source
    expect("error" in civicSpanBytes(span, { seed: fact({ premise: 7 }), completion })).toBe(true);
  });
});
