import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  T_ACT2_A3_A2_BASE,
  T_ACT2_A3_A2_CHANGED_SOURCE_PATHS,
  T_ACT2_A3_A2_DOCUMENT_PATHS,
  T_ACT2_A3_A2_NEW_SOURCE_PATHS,
  T_ACT2_A3_A2_NEW_TEST_PATHS,
  T_ACT2_A3_A2_RETAINED_TEST_PATHS,
  T_ACT2_A3_A2_SOURCE_PATHS,
  T_ACT2_A3_A2_TEST_PATHS,
} from "../support/t-act2-a3-a2-scoped-deltas.ts";

/**
 * T-ACT2 A3→A2 V1 scope guard. The construction is one bounded integrated change: the original-custody movement (A3), the derived-boundary
 * Logistics commitment (A2), the corridor-interval owner pair (M1) and the current-basis observation guard (T1), with the tests that prove
 * them. This file pins, against the exact main the construction was dispatched from (never against an exception a later edit could ride),
 * which paths changed and in which way, that nothing it is forbidden to touch moved (the operator and host applications, the specification
 * lock, the handover and checkpoint machinery; the generated GM-wait catalogue is covered by the exact path set, which names no manifest or pointer), and that the production footprint stays inside its ceiling.
 */
const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], {
    encoding: "utf8",
    maxBuffer: 1 << 28,
  });
const atBase = (path: string) =>
  execFileSync("git", ["show", `${T_ACT2_A3_A2_BASE}:${path}`], { maxBuffer: 1 << 28 });
const lines = (text: string) => text.split("\n").filter(Boolean);

/** Every path that differs from the exact base, tracked or not, with its change kind (file modes ignored, as the other scope guards do). */
const changeKinds = (): string[] =>
  [
    ...lines(git("diff", "--name-status", "--no-renames", T_ACT2_A3_A2_BASE)).map((l) =>
      l.replace(/\t/, " "),
    ),
    ...lines(git("ls-files", "--others", "--exclude-standard")).map((p) => `A ${p}`),
  ].sort();

const expectedKinds = (): string[] =>
  [
    ...T_ACT2_A3_A2_CHANGED_SOURCE_PATHS.map((p) => `M ${p}`),
    ...T_ACT2_A3_A2_NEW_SOURCE_PATHS.map((p) => `A ${p}`),
    ...T_ACT2_A3_A2_DOCUMENT_PATHS.map((p) => `M ${p}`),
    ...T_ACT2_A3_A2_RETAINED_TEST_PATHS.map((p) => `M ${p}`),
    ...T_ACT2_A3_A2_NEW_TEST_PATHS.map((p) => `A ${p}`),
  ].sort();

const sameSet = (actual: readonly string[], expected: readonly string[]): string[] => [
  ...actual.filter((p) => !expected.includes(p)).map((p) => `unexpected ${p}`),
  ...expected.filter((p) => !actual.includes(p)).map((p) => `missing ${p}`),
];

describe("T-ACT2 A3→A2 scope: the exact path set and change kind against the exact base", () => {
  it("is exactly the declared production, test and support paths, each with its declared change kind", () => {
    expect(sameSet(changeKinds(), expectedKinds())).toEqual([]);
    expect(T_ACT2_A3_A2_TEST_PATHS).toContain("tests/conformance/t-act2-a3-a2-scope.test.ts");
    expect(T_ACT2_A3_A2_TEST_PATHS).toContain("tests/support/t-act2-a3-a2-scoped-deltas.ts");
  });

  it("is falsifiable: an unrelated path, a wrong change kind and a missing path are each told apart", () => {
    const actual = changeKinds();
    expect(
      sameSet([...actual, "M packages/engine/src/world/entity-transition.ts"], expectedKinds()),
    ).toEqual(["unexpected M packages/engine/src/world/entity-transition.ts"]);
    const first = T_ACT2_A3_A2_CHANGED_SOURCE_PATHS[0]!;
    const asAdded = actual.map((l) => (l === `M ${first}` ? `A ${first}` : l));
    expect(sameSet(asAdded, expectedKinds())).not.toEqual([]);
    expect(
      sameSet(
        actual.filter((l) => l !== `M ${first}`),
        expectedKinds(),
      ),
    ).toEqual([`missing M ${first}`]);
    // every changed path has a predecessor at the base (a byte-identical read would otherwise be vacuous), and no declared new path has one
    for (const p of [...T_ACT2_A3_A2_CHANGED_SOURCE_PATHS, ...T_ACT2_A3_A2_RETAINED_TEST_PATHS])
      expect(atBase(p).length, p).toBeGreaterThan(0);
    for (const p of [...T_ACT2_A3_A2_NEW_SOURCE_PATHS, ...T_ACT2_A3_A2_NEW_TEST_PATHS])
      expect(() => atBase(p), p).toThrow();
  });

  it("keeps the production footprint inside its ceiling: three new modules, no new owner directory, and no operator, host or tool path", () => {
    // 22 modified + 3 new production paths; the shared generated catalogue pair stays reserved and is not part of this footprint
    expect(T_ACT2_A3_A2_SOURCE_PATHS.length).toBeLessThanOrEqual(26);
    expect(T_ACT2_A3_A2_NEW_SOURCE_PATHS).toEqual([
      "packages/contracts/src/world-corridor-interval.ts",
      "packages/engine/src/pc-movement/current-observation.ts",
      "packages/engine/src/world/corridor-interval.ts",
    ]);
    const forbidden =
      /^(apps\/|\.github\/|docs\/|package\.json$|pnpm-lock\.yaml$|pnpm-workspace\.yaml$|tsconfig|Dockerfile|deploy|infra\/|\.nvmrc$|spec\/|tools\/|packages\/(operator|host|server|cli|shell)[^/]*\/)/;
    for (const l of changeKinds()) expect(forbidden.test(l.slice(2)), l).toBe(false);
  });
});

describe("T-ACT2 A3→A2 scope: what the construction must not change is byte-identical to the base", () => {
  it("preserves the F-027 specification lock and the specification tree", () => {
    expect(
      git("hash-object", "spec/f027/spec-lock.json").trim(),
      "the working specification lock",
    ).toBe(git("rev-parse", `${T_ACT2_A3_A2_BASE}:spec/f027/spec-lock.json`).trim());
    expect(git("diff", "--name-only", T_ACT2_A3_A2_BASE, "--", "spec/")).toBe("");
  });

  it("leaves the handover machinery, the sibling gateways, the checkpoint package and every other owner module as accepted main had them", () => {
    for (const p of [
      "packages/engine/src/world/pc-locus-custody.ts",
      "packages/engine/src/world/entity-transition.ts",
      "packages/engine/src/world/corridor.ts",
      "packages/engine/src/logistics/locus.ts",
      "packages/engine/src/persistence/checkpoint-package.ts",
      "packages/protocol/src/pc-relocation.ts",
      "packages/contracts/src/protocol-relocation.ts",
      "packages/contracts/src/commit.ts",
      "packages/contracts/src/world-foundation.ts",
      "packages/contracts/src/pc-locus-custody.ts",
    ])
      expect(readFileSync(p).equals(atBase(p)), p).toBe(true);
  });
});
