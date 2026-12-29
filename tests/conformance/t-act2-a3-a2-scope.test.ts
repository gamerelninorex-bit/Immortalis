import { TRUST_GM_1_CATALOGUE } from "../support/trust-gm-1-scoped-deltas.ts";
import { GATHER_OTHERS_1_CATALOGUE } from "../support/gather-others-1-scoped-deltas.ts";
import { S1_B_BASE } from "../support/s1-b-scoped-deltas.ts";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  T_ACT2_A3_A2_BASE,
  T_ACT2_A3_A2_CATALOGUE,
  T_ACT2_A3_A2_CHANGED_SOURCE_PATHS,
  T_ACT2_A3_A2_DOCUMENT_PATHS,
  T_ACT2_A3_A2_MANIFEST,
  T_ACT2_A3_A2_PREDECESSOR_CATALOGUE,
  T_ACT2_A3_A2_NEW_SOURCE_PATHS,
  T_ACT2_A3_A2_NEW_TEST_PATHS,
  T_ACT2_A3_A2_RETAINED_TEST_PATHS,
  T_ACT2_A3_A2_SOURCE_PATHS,
  T_ACT2_A3_A2_TEST_PATHS,
} from "../support/t-act2-a3-a2-scoped-deltas.ts";
import {
  GM_WAIT_CATALOGUE_CURRENT_SHA256,
  GM_WAIT_CATALOGUE_RETAINED_SHA256,
} from "../../packages/engine/src/gm-wait-catalogue-current.ts";

/**
 * T-ACT2 A3→A2 V1 scope guard. The construction is one bounded integrated change: the original-custody movement (A3), the derived-boundary
 * Logistics commitment (A2), the corridor-interval owner pair (M1) and the current-basis observation guard (T1), with the tests that prove
 * them. This file pins, against the exact main the construction was dispatched from (never against an exception a later edit could ride),
 * which paths changed and in which way, that nothing it is forbidden to touch moved (the operator and host applications, the specification
 * lock, the handover and checkpoint machinery; the generated GM-wait catalogue is rotated once, to the one manifest named here, with every earlier manifest byte-identical), and that the production footprint stays inside its ceiling.
 */
const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], {
    encoding: "utf8",
    maxBuffer: 1 << 28,
  });
const atBase = (path: string) =>
  execFileSync("git", ["show", `${T_ACT2_A3_A2_BASE}:${path}`], { maxBuffer: 1 << 28 });
const lines = (text: string) => text.split("\n").filter(Boolean);

/** The accepted V1 change set, with its change kinds, against its own exact base. */
const changeKinds = (): string[] =>
  lines(git("diff", "--name-status", "--no-renames", T_ACT2_A3_A2_BASE, S1_B_BASE))
    .map((line) => line.replace("\t", " "))
    .sort();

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

  it("keeps the production footprint inside its ceiling: three new modules and one generated manifest, no new owner directory, and no operator, host or tool path", () => {
    // 22 modified + 3 new modules + the catalogue pointer (modified) and its one new manifest = 27, inside the approved ceiling of 28
    expect(T_ACT2_A3_A2_SOURCE_PATHS.length).toBeLessThanOrEqual(28);
    expect(T_ACT2_A3_A2_NEW_SOURCE_PATHS).toEqual([
      "packages/contracts/src/world-corridor-interval.ts",
      T_ACT2_A3_A2_MANIFEST,
      "packages/engine/src/pc-movement/current-observation.ts",
      "packages/engine/src/world/corridor-interval.ts",
    ]);
    expect(T_ACT2_A3_A2_CHANGED_SOURCE_PATHS).toContain(
      "packages/engine/src/gm-wait-catalogue-current.ts",
    );
    const forbidden =
      /^(apps\/|\.github\/|docs\/|package\.json$|pnpm-lock\.yaml$|pnpm-workspace\.yaml$|tsconfig|Dockerfile|deploy|infra\/|\.nvmrc$|spec\/|tools\/|packages\/(operator|host|server|cli|shell)[^/]*\/)/;
    for (const l of changeKinds()) expect(forbidden.test(l.slice(2)), l).toBe(false);
  });
});

describe("T-ACT2 A3→A2 scope: what the construction must not change is byte-identical to the base", () => {
  it("preserves the F-027 specification lock and the specification tree", () => {
    expect(
      git("rev-parse", `${S1_B_BASE}:spec/f027/spec-lock.json`).trim(),
      "the accepted V1 specification lock",
    ).toBe(git("rev-parse", `${T_ACT2_A3_A2_BASE}:spec/f027/spec-lock.json`).trim());
    expect(git("diff", "--name-only", T_ACT2_A3_A2_BASE, S1_B_BASE, "--", "spec/")).toBe("");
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

describe("T-ACT2 A3→A2 scope: the generated catalogue is rotated once and every earlier manifest is preserved", () => {
  const directory = "packages/engine/gm-wait-catalogue/manifests";
  const blob = (ref: string, path: string) =>
    execFileSync("git", ["show", `${ref}:${path}`], { maxBuffer: 1 << 28 });

  it("adds exactly one manifest to the accepted main's directory, byte-for-byte retains every earlier one, and names it as current", () => {
    const prior = git("ls-tree", "-r", "--name-only", T_ACT2_A3_A2_BASE, directory)
      .split("\n")
      .filter(Boolean);
    expect(lines(git("ls-tree", "-r", "--name-only", S1_B_BASE, directory)).sort()).toEqual(
      [...prior, T_ACT2_A3_A2_MANIFEST].sort(),
    );
    // every manifest of the accepted main, the previous construction's included, is the exact bytes it was
    for (const path of prior)
      expect(readFileSync(path).equals(blob(T_ACT2_A3_A2_BASE, path)), path).toBe(true);
    // the one new manifest is the file its digest names, and the pointer names it, retaining the predecessor
    expect(createHash("sha256").update(readFileSync(T_ACT2_A3_A2_MANIFEST)).digest("hex")).toBe(
      T_ACT2_A3_A2_CATALOGUE,
    );
    expect(
      blob(S1_B_BASE, "packages/engine/src/gm-wait-catalogue-current.ts").toString(),
    ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${T_ACT2_A3_A2_CATALOGUE}"`);
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(TRUST_GM_1_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(T_ACT2_A3_A2_PREDECESSOR_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(T_ACT2_A3_A2_CATALOGUE);
    expect(
      blob(T_ACT2_A3_A2_BASE, "packages/engine/src/gm-wait-catalogue-current.ts").toString(),
    ).toContain(T_ACT2_A3_A2_PREDECESSOR_CATALOGUE);
  });
});
