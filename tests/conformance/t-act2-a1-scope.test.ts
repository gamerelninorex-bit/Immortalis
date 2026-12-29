import { TRUST_GM_1_CATALOGUE } from "../support/trust-gm-1-scoped-deltas.ts";
import { GATHER_OTHERS_1_CATALOGUE } from "../support/gather-others-1-scoped-deltas.ts";
import { S1_W_BASE } from "../support/s1-w-scoped-deltas.ts";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  GM_WAIT_CATALOGUE_CURRENT_SHA256,
  GM_WAIT_CATALOGUE_RETAINED_SHA256,
} from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  T_ACT2_A1_BASE,
  T_ACT2_A1_CATALOGUE,
  T_ACT2_A1_CHANGED_SOURCE_PATHS,
  T_ACT2_A1_FIXTURE_DIRECTORY,
  T_ACT2_A1_FIXTURE_SHA256,
  T_ACT2_A1_FORMAT_PATHS,
  T_ACT2_A1_MANIFEST,
  T_ACT2_A1_NEW_SOURCE_PATHS,
  T_ACT2_A1_NEW_TEST_PATHS,
  T_ACT2_A1_PREDECESSOR_CATALOGUE,
  T_ACT2_A1_RETAINED_TEST_PATHS,
  T_ACT2_A1_TEST_PATHS,
} from "../support/t-act2-a1-scoped-deltas.ts";

/**
 * T-ACT2-A1-R scope guard. The construction is bounded: one predicate in `liveSceneCoverage` (operative handover authority), the one
 * generated catalogue leaf it moves, and the bounded tests that prove it. This file pins, against the exact main the construction was
 * dispatched from (never against an exception a later edit could ride), what it changed and in which way, that every retained manifest
 * and the F-027 specification lock are byte-identical, that exactly one catalogue manifest was generated and that it differs from its
 * predecessor in exactly the one source leaf, and that the frozen historical fixture is exactly the six declared files.
 */
const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 });
const sha256 = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
const atBase = (path: string) =>
  execFileSync("git", ["show", `${T_ACT2_A1_BASE}:${path}`], { maxBuffer: 1 << 28 });
const lines = (text: string) => text.split("\n").filter(Boolean);
const MANIFESTS = "packages/engine/gm-wait-catalogue/manifests";
const DETERMINATIONS = "packages/engine/src/pc-collection/determinations.ts";

/** The accepted A1 delta, with live successor scope checked separately by S1-W. */
const changeKinds = (): string[] =>
  lines(
    git(
      "-c",
      "core.fileMode=false",
      "diff",
      "--name-status",
      "--no-renames",
      T_ACT2_A1_BASE,
      S1_W_BASE,
    ),
  )
    .map((l) => l.replace(/\t/, " "))
    .sort();

const expectedKinds = (): string[] =>
  [
    ...T_ACT2_A1_CHANGED_SOURCE_PATHS.map((p) => `M ${p}`),
    ...T_ACT2_A1_NEW_SOURCE_PATHS.map((p) => `A ${p}`),
    ...T_ACT2_A1_RETAINED_TEST_PATHS.map((p) => `M ${p}`),
    ...T_ACT2_A1_FORMAT_PATHS.map((p) => `M ${p}`),
    ...T_ACT2_A1_NEW_TEST_PATHS.map((p) => `A ${p}`),
  ].sort();

const sameSet = (actual: readonly string[], expected: readonly string[]): string[] => [
  ...actual.filter((p) => !expected.includes(p)).map((p) => `unexpected ${p}`),
  ...expected.filter((p) => !actual.includes(p)).map((p) => `missing ${p}`),
];

/** Every leaf at which two parsed JSON documents differ, as a JSON-pointer-like path. */
const leafDifferences = (a: unknown, b: unknown, at = ""): string[] => {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  const isTree = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
  if (isTree(a) && isTree(b) && Array.isArray(a) === Array.isArray(b))
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) =>
      leafDifferences(a[k], b[k], `${at}/${k}`),
    );
  return [at];
};

describe("T-ACT2-A1-R scope: the exact path set and change kind against the exact base", () => {
  it("is exactly the declared production, test, support and fixture paths, each with its declared change kind", () => {
    expect(sameSet(changeKinds(), expectedKinds())).toEqual([]);
    expect(T_ACT2_A1_TEST_PATHS).toContain("tests/conformance/t-act2-a1-scope.test.ts");
  });

  it("is falsifiable: an unrelated path, a wrong change kind and a missing path are each told apart", () => {
    const actual = changeKinds();
    expect(
      sameSet([...actual, "M packages/engine/src/pc-collection/derive.ts"], expectedKinds()),
    ).toEqual(["unexpected M packages/engine/src/pc-collection/derive.ts"]);
    const asAdded = actual.map((l) =>
      l === `M ${T_ACT2_A1_CHANGED_SOURCE_PATHS[0]!}` ? `A ${l.slice(2)}` : l,
    );
    expect(sameSet(asAdded, expectedKinds())).not.toEqual([]);
    expect(
      sameSet(
        actual.filter((l) => l !== `M ${DETERMINATIONS}`),
        expectedKinds(),
      ),
    ).toEqual([`missing M ${DETERMINATIONS}`]);
    // every changed path has a predecessor at the base (a byte-identical read would otherwise be vacuous), and no declared new path has one
    for (const p of [...T_ACT2_A1_CHANGED_SOURCE_PATHS, ...T_ACT2_A1_RETAINED_TEST_PATHS])
      expect(atBase(p).length, p).toBeGreaterThan(0);
    for (const p of [...T_ACT2_A1_NEW_SOURCE_PATHS, ...T_ACT2_A1_NEW_TEST_PATHS])
      expect(() => atBase(p), p).toThrow();
  });

  it("changes exactly one runtime semantic file and no workflow, dependency, host, application, tool, document or specification file", () => {
    const forbidden =
      /^(apps\/|\.github\/|docs\/|package\.json$|pnpm-lock\.yaml$|pnpm-workspace\.yaml$|tsconfig|Dockerfile|deploy|infra\/|\.nvmrc$|spec\/|tools\/|packages\/(host|server|cli|shell)[^/]*\/)/;
    for (const l of changeKinds()) expect(forbidden.test(l.slice(2)), l).toBe(false);
    // the only package path that is neither the generated catalogue pointer nor a generated manifest is the one derivation file
    expect(
      changeKinds()
        .map((l) => l.slice(2))
        .filter((p) => p.startsWith("packages/"))
        .filter(
          (p) => !p.startsWith(`${MANIFESTS}/`) && !p.endsWith("gm-wait-catalogue-current.ts"),
        ),
    ).toEqual([DETERMINATIONS]);
  });

  it("preserves the F-027 specification lock, the acceptance register and the owner registry byte-for-byte", () => {
    // the lock is compared with the base's own blob, never with a literal identity stated here (today's identities live only in the
    // current-look conformance suite, which forbids any other suite from stating them)
    expect(
      git("hash-object", "spec/f027/act-1a1-civic-p0-spec-lock.json.freeze").trim(),
      "the specification lock retained from this slice",
    ).toBe(git("rev-parse", `${T_ACT2_A1_BASE}:spec/f027/spec-lock.json`).trim());
    expect(git("diff", "--name-only", T_ACT2_A1_BASE, S1_W_BASE, "--", "spec/")).toBe("");
    for (const p of [
      "packages/engine/src/index.ts",
      "packages/engine/src/owners/registry.ts",
      "packages/engine/src/pc-collection/derive.ts",
      "packages/engine/src/pc-collection/adapter.ts",
      "packages/contracts/src/world-foundation.ts",
      "packages/contracts/src/pc-locus-custody.ts",
    ])
      // the accepted A1 delta, as committed (the live successor's scope is checked by its own guard)
      expect(
        execFileSync("git", ["show", `${S1_W_BASE}:${p}`], { maxBuffer: 1 << 28 }).equals(
          atBase(p),
        ),
        p,
      ).toBe(true);
  });
});

/** The exact added and removed lines of one file against the base (zero context lines, headers dropped). */
const lineDelta = (path: string): { added: string[]; removed: string[] } => {
  const body = lines(
    git("diff", "--no-color", "-U0", T_ACT2_A1_BASE, S1_W_BASE, "--", path),
  ).filter((l) => !l.startsWith("+++") && !l.startsWith("---") && !l.startsWith("@@"));
  return {
    added: body.filter((l) => l.startsWith("+")).map((l) => l.slice(1)),
    removed: body.filter((l) => l.startsWith("-")).map((l) => l.slice(1)),
  };
};
describe("T-ACT2-A1-R scope: the amended shared support, formatter and rotation files carry only their declared lines", () => {
  it("adds to the shared aggregator exactly its import and its one spread, and removes nothing", () => {
    expect(lineDelta("tests/support/act-1a1-predecessor.ts")).toEqual({
      added: [
        'import { T_ACT2_A1_SOURCE_PATHS } from "./t-act2-a1-scoped-deltas.ts";',
        "    ...T_ACT2_A1_SOURCE_PATHS,",
      ],
      removed: [],
    });
  });

  it("excludes from the formatter exactly the one frozen manifest, with its comment: no wider pattern, nothing removed", () => {
    const delta = lineDelta(".prettierignore");
    expect(delta.removed).toEqual([]);
    const exact = `${T_ACT2_A1_FIXTURE_DIRECTORY}/manifest.json`;
    // every added line is blank, an explanatory comment, or that one exact path
    for (const l of delta.added) expect(l === "" || l.startsWith("#") || l === exact, l).toBe(true);
    expect(delta.added.filter((l) => l === exact)).toHaveLength(1);
    expect(delta.added.filter((l) => l.startsWith("#")).length).toBeGreaterThan(0);
    expect(delta.added.join("\n")).not.toMatch(/[*?]/);
  });

  it("advances each of the three P5 rotation checks from R1's digest to this construction's, keeps R1's retained, and changes nothing else", () => {
    for (const name of ["p5-s0-inert-possession", "p5-s1-inert-release", "p5-s2-inert-occupancy"]) {
      const delta = lineDelta(`tests/integration/${name}.test.ts`);
      expect(delta.removed, name).toEqual([
        "    // the Civic P0 catalogue is the retained predecessor; the T-ACT2-R1 generated catalogue is the current pointer",
        "    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(T_ACT2_R1_CATALOGUE);",
      ]);
      expect(delta.added, name).toEqual([
        'import { T_ACT2_A1_CATALOGUE } from "../support/t-act2-a1-scoped-deltas.ts";',
        "    // the Civic P0 and T-ACT2-R1 catalogues are retained predecessors; the T-ACT2-A1-R generated catalogue is the current pointer",
        "    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(T_ACT2_A1_CATALOGUE);",
        '    expect(readdirSync("packages/engine/gm-wait-catalogue/manifests")).toContain(',
        "      `${T_ACT2_R1_CATALOGUE}.json`,",
        "    );",
      ]);
    }
  });

  it("is falsifiable: a wider formatter pattern or an extra removed line in a rotation file would be told apart", () => {
    const widened = { added: ["tests/fixtures/t-act2-a1-away-closure/*.json"], removed: [] };
    expect(widened.added.join("\n")).toMatch(/[*?]/);
    expect(lineDelta("tests/integration/p5-s0-inert-possession.test.ts").removed.length).toBe(2);
  });
});

describe("T-ACT2-A1-R scope: the generated catalogue", () => {
  it("adds exactly one manifest, retains every earlier manifest byte-for-byte and keeps the predecessor digest", () => {
    const now = lines(git("ls-tree", "--name-only", S1_W_BASE, `${MANIFESTS}/`))
      .map((p) => p.slice(MANIFESTS.length + 1))
      .sort();
    const base = lines(git("ls-tree", "--name-only", T_ACT2_A1_BASE, `${MANIFESTS}/`))
      .map((p) => p.slice(MANIFESTS.length + 1))
      .sort();
    expect(now.filter((n) => !base.includes(n))).toEqual([`${T_ACT2_A1_CATALOGUE}.json`]);
    expect(base.filter((n) => !now.includes(n))).toEqual([]);
    for (const name of base)
      expect(
        readFileSync(`${MANIFESTS}/${name}`).equals(atBase(`${MANIFESTS}/${name}`)),
        name,
      ).toBe(true);
    expect(base).toContain(`${T_ACT2_A1_PREDECESSOR_CATALOGUE}.json`);
    expect(T_ACT2_A1_MANIFEST).toBe(`${MANIFESTS}/${T_ACT2_A1_CATALOGUE}.json`);
  });

  it("points the current catalogue at the generated digest and retains the predecessor among the archived manifests", () => {
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(TRUST_GM_1_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(T_ACT2_A1_PREDECESSOR_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(T_ACT2_A1_CATALOGUE);
  });

  it("moves exactly one source leaf: the one derivation file's tree hash, and nothing else, differs from the predecessor manifest", () => {
    const next = JSON.parse(readFileSync(T_ACT2_A1_MANIFEST, "utf8"));
    const previous = JSON.parse(
      readFileSync(`${MANIFESTS}/${T_ACT2_A1_PREDECESSOR_CATALOGUE}.json`, "utf8"),
    );
    const differences = leafDifferences(previous, next);
    expect(differences).toHaveLength(1);
    const [only] = differences;
    const match = /^\/policy\/source_policy\/files\/(\d+)\/sha256$/.exec(only!);
    expect(match, only).not.toBeNull();
    expect(next.policy.source_policy.files[Number(match![1])].path).toBe(DETERMINATIONS);
    expect(previous.policy.source_policy.files[Number(match![1])].path).toBe(DETERMINATIONS);
    // the control: the same comparison tells a second moved leaf apart
    const moved = structuredClone(next);
    moved.policy.source_policy.files[0].sha256 = "0".repeat(64);
    expect(leafDifferences(previous, moved)).toHaveLength(2);
  });
});

describe("T-ACT2-A1-R scope: the frozen historical fixture", () => {
  it("is exactly the six declared files, each byte-identical to the digest the brief records for it", () => {
    expect(readdirSync(T_ACT2_A1_FIXTURE_DIRECTORY).sort()).toEqual(
      Object.keys(T_ACT2_A1_FIXTURE_SHA256).sort(),
    );
    for (const [name, digest] of Object.entries(T_ACT2_A1_FIXTURE_SHA256))
      expect(sha256(readFileSync(`${T_ACT2_A1_FIXTURE_DIRECTORY}/${name}`)), name).toBe(digest);
  });

  it("is not vacuous: the one derivation file really differs from the base, and the two legacy copies of the genesis state are one file", () => {
    expect(T_ACT2_A1_FIXTURE_SHA256["legacy-state.v1.backup"]).toBe(
      T_ACT2_A1_FIXTURE_SHA256["state.0000000000.json"],
    );
    expect(sha256(atBase(DETERMINATIONS))).not.toBe(sha256(readFileSync(DETERMINATIONS)));
  });
});
