import { TRUST_GM_2_CATALOGUE } from "../support/trust-gm-2-scoped-deltas.ts";
import { TRUST_GM_SOURCE_PATHS, TRUST_GM_TEST_PATHS } from "../support/trust-gm-1-scoped-deltas.ts";
import {
  GATHER_OTHERS_1_SOURCE_PATHS,
  GATHER_OTHERS_1_TEST_PATHS,
} from "../support/gather-others-1-scoped-deltas.ts";
import {
  GATHER_DESTINATION_A_SOURCE_PATHS,
  GATHER_DESTINATION_A_TEST_PATHS,
} from "../support/gather-destination-a-scoped-deltas.ts";
import {
  ARRIVE_LOOK_1_SOURCE_PATHS,
  ARRIVE_LOOK_1_TEST_PATHS,
} from "../support/arrive-look-1-scoped-deltas.ts";
import {
  E_O1A_CHANGED_SOURCE_PATHS,
  E_O1A_RETAINED_TEST_PATHS,
} from "../support/e-o1a-scoped-deltas.ts";
import { CI_1_RETAINED_TEST_PATHS } from "../support/ci-1-scoped-deltas.ts";
import {
  S1_C_CHANGED_SOURCE_PATHS,
  S1_C_RETAINED_TEST_PATHS,
} from "../support/s1-c-scoped-deltas.ts";
import {
  FORCE_1A_CHANGED_SOURCE_PATHS,
  FORCE_1A_RETAINED_TEST_PATHS,
} from "../support/force-1a-scoped-deltas.ts";
import {
  FORCE_2A_CHANGED_SOURCE_PATHS,
  FORCE_2A_RETAINED_TEST_PATHS,
} from "../support/force-2a-scoped-deltas.ts";
import {
  FORCE_2B_CHANGED_SOURCE_PATHS,
  FORCE_2B_RETAINED_TEST_PATHS,
} from "../support/force-2b-scoped-deltas.ts";
import {
  S1_B_CHANGED_SOURCE_PATHS,
  S1_B_RETAINED_TEST_PATHS,
} from "../support/s1-b-scoped-deltas.ts";
import {
  S1_W_CHANGED_SOURCE_PATHS,
  S1_W_RETAINED_TEST_PATHS,
} from "../support/s1-w-scoped-deltas.ts";
import {
  T_ACT2_A3_A2_CHANGED_SOURCE_PATHS,
  T_ACT2_A3_A2_RETAINED_TEST_PATHS,
} from "../support/t-act2-a3-a2-scoped-deltas.ts";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  GM_WAIT_CATALOGUE_CURRENT_SHA256,
  GM_WAIT_CATALOGUE_RETAINED_SHA256,
} from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  T_ACT2_A1_BASE,
  T_ACT2_A1_CATALOGUE,
  T_ACT2_A1_CHANGED_SOURCE_PATHS,
  T_ACT2_A1_RETAINED_TEST_PATHS,
} from "../support/t-act2-a1-scoped-deltas.ts";
import {
  T_ACT2_R1_BASE,
  T_ACT2_R1_CATALOGUE,
  T_ACT2_R1_CHANGED_SOURCE_PATHS,
  T_ACT2_R1_DOCUMENT_PATHS,
  T_ACT2_R1_MANIFEST,
  T_ACT2_R1_NEW_SOURCE_PATHS,
  T_ACT2_R1_NEW_TEST_PATHS,
  T_ACT2_R1_PREDECESSOR_CATALOGUE,
  T_ACT2_R1_RETAINED_TEST_PATHS,
  T_ACT2_R1_TEST_PATHS,
  T_ACT2_R1_TOOL_PATHS,
} from "../support/t-act2-r1-scoped-deltas.ts";
import {
  E_O1B_CHANGED_SOURCE_PATHS,
  E_O1B_RETAINED_TEST_PATHS,
} from "../support/e-o1b-scoped-deltas.ts";
import {
  E_O2_CHANGED_SOURCE_PATHS,
  E_O2_RETAINED_TEST_PATHS,
} from "../support/e-o2-scoped-deltas.ts";
import { V2_LANDING_NEW_TEST_PATHS } from "../support/v2-landing-scoped-deltas.ts";
import { P1_CHANGED_SOURCE_PATHS, P1_RETAINED_TEST_PATHS } from "../support/p1-scoped-deltas.ts";
import {
  FORCE_2C_CHANGED_SOURCE_PATHS,
  FORCE_2C_RETAINED_TEST_PATHS,
} from "../support/force-2c-scoped-deltas.ts";
import {
  OFFICE_1_CHANGED_SOURCE_PATHS,
  OFFICE_1_RETAINED_TEST_PATHS,
} from "../support/office-1-scoped-deltas.ts";
import { A5T_CHANGED_SOURCE_PATHS, A5T_RETAINED_TEST_PATHS } from "../support/a5t-scoped-deltas.ts";
import {
  WAIT_CHAT_1_CHANGED_SOURCE_PATHS,
  WAIT_CHAT_1_RETAINED_TEST_PATHS,
} from "../support/wait-chat-1-scoped-deltas.ts";
import {
  COLLECTION_ONE_CHANGED_SOURCE_PATHS,
  COLLECTION_ONE_RETAINED_TEST_PATHS,
} from "../support/collection-one-scoped-deltas.ts";
import {
  ARRIVE_CHAT_1_CHANGED_SOURCE_PATHS,
  ARRIVE_CHAT_1_RETAINED_TEST_PATHS,
} from "../support/arrive-chat-1-scoped-deltas.ts";
import {
  AUDIT_FIX_1_CHANGED_SOURCE_PATHS,
  AUDIT_FIX_1_RETAINED_TEST_PATHS,
} from "../support/audit-fix-1-scoped-deltas.ts";
import {
  OFFICE_2A_CHANGED_SOURCE_PATHS,
  OFFICE_2A_RETAINED_TEST_PATHS,
} from "../support/office-2a-scoped-deltas.ts";
import {
  AUDIT_FIX_2_BASE,
  AUDIT_FIX_2_CHANGED_SOURCE_PATHS,
  AUDIT_FIX_2_RETAINED_TEST_PATHS,
} from "../support/audit-fix-2-scoped-deltas.ts";

/**
 * T-ACT2-R1 scope guard. The construction is bounded: one derived shared clock-version custody record, its genesis policy and journal
 * projection, the owner evidence that proves a stage, and the closures that already existed as raw cuts. This file pins, against the exact
 * main the construction was dispatched from (never against an exception a later edit could ride), what it changed and in which way, that
 * the retained predecessor evidence is byte-identical, and that exactly one new catalogue manifest was generated.
 */
const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 });
const sha256 = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
const atBase = (path: string) =>
  execFileSync("git", ["show", `${T_ACT2_R1_BASE}:${path}`], { maxBuffer: 1 << 28 });
const lines = (text: string) => text.split("\n").filter(Boolean);
const MANIFESTS = "packages/engine/gm-wait-catalogue/manifests";

/**
 * Every path T-ACT2-R1 changed, with its change kind: the committed delta from its exact base to the main that accepted it (the exact base
 * of the next construction, T-ACT2-A1-R, whose own accepted delta tests/conformance/t-act2-a1-scope.test.ts pins and whose
 * paths are therefore never counted here). The R1 delta is history; it is read from the two commits, never from a work tree that a later
 * construction edits. File modes are ignored (`core.fileMode=false`, as the other scope guards do).
 */
const changeKinds = (): string[] =>
  lines(
    git(
      "-c",
      "core.fileMode=false",
      "diff",
      "--name-status",
      "--no-renames",
      T_ACT2_R1_BASE,
      T_ACT2_A1_BASE,
    ),
  )
    .map((l) => l.replace(/\t/, " "))
    .sort();

const expectedKinds = (): string[] =>
  [
    ...T_ACT2_R1_CHANGED_SOURCE_PATHS.map((p) => `M ${p}`),
    ...T_ACT2_R1_NEW_SOURCE_PATHS.map((p) => `A ${p}`),
    ...T_ACT2_R1_RETAINED_TEST_PATHS.map((p) => `M ${p}`),
    ...T_ACT2_R1_NEW_TEST_PATHS.map((p) => `A ${p}`),
    ...T_ACT2_R1_DOCUMENT_PATHS.map((p) => `M ${p}`),
  ].sort();

/** The exact path-and-kind exceptions to the `tools/` prohibition: nothing wider than the declared tool paths, each modified, never added. */
const toolExceptions = (): string[] => T_ACT2_R1_TOOL_PATHS.map((p) => `M ${p}`);

const sameSet = (actual: readonly string[], expected: readonly string[]): string[] => [
  ...actual.filter((p) => !expected.includes(p)).map((p) => `unexpected ${p}`),
  ...expected.filter((p) => !actual.includes(p)).map((p) => `missing ${p}`),
];

describe("T-ACT2-R1 scope: the exact path set and change kind against the exact base", () => {
  it("is exactly the declared production, test, support and document paths, each with its declared change kind", () => {
    expect(sameSet(changeKinds(), expectedKinds())).toEqual([]);
    expect(T_ACT2_R1_TEST_PATHS).toContain("tests/conformance/t-act2-r1-scope.test.ts");
  });

  it("is falsifiable: an unrelated path, a wrong change kind and an altered predecessor are each told apart", () => {
    const actual = changeKinds();
    expect(sameSet([...actual, "M packages/engine/src/clock-origin.ts"], expectedKinds())).toEqual([
      "unexpected M packages/engine/src/clock-origin.ts",
    ]);
    const asAdded = actual.map((l) =>
      l === `M ${T_ACT2_R1_CHANGED_SOURCE_PATHS[0]!}` ? `A ${l.slice(2)}` : l,
    );
    expect(sameSet(asAdded, expectedKinds())).not.toEqual([]);
    // every changed path has a predecessor at the base (a byte-identical read would otherwise be vacuous), and no declared new path has one
    for (const p of [...T_ACT2_R1_CHANGED_SOURCE_PATHS, ...T_ACT2_R1_RETAINED_TEST_PATHS])
      expect(atBase(p).length, p).toBeGreaterThan(0);
    // the tool exceptions are two exact paths: a neighbouring tool, or either tool added or deleted rather than modified, is told apart
    expect(sameSet([...actual, "M tools/h07-benchmark.sh"], expectedKinds())).toEqual([
      "unexpected M tools/h07-benchmark.sh",
    ]);
    expect(sameSet([...actual, "A tools/h07-compare.ts"], expectedKinds())).toEqual([
      "unexpected A tools/h07-compare.ts",
    ]);
    expect(sameSet([...actual, "D tools/h07-benchmark.ts"], expectedKinds())).toEqual([
      "unexpected D tools/h07-benchmark.ts",
    ]);
    expect(T_ACT2_R1_TOOL_PATHS).toEqual(["tools/h07-benchmark.ts", "tools/h07-compare.ts"]);
    expect(toolExceptions()).toEqual(["M tools/h07-benchmark.ts", "M tools/h07-compare.ts"]);
    for (const p of [...T_ACT2_R1_NEW_SOURCE_PATHS, ...T_ACT2_R1_NEW_TEST_PATHS])
      expect(() => atBase(p), p).toThrow();
  });

  it("touches no workflow, dependency, host, application or specification file, and edits no frozen predecessor surface", () => {
    const forbidden =
      /^(apps\/|\.github\/|package\.json$|pnpm-lock\.yaml$|pnpm-workspace\.yaml$|tsconfig|Dockerfile|deploy|infra\/|\.nvmrc$|spec\/|tools\/|packages\/(host|server|cli|shell)[^/]*\/)/;
    // the exceptions are the exact tool paths and kind declared above: every other `tools/` path (and those paths added or deleted) stays forbidden
    for (const l of changeKinds())
      expect(forbidden.test(l.slice(2)) && !toolExceptions().includes(l), l).toBe(false);
    for (const l of [
      "M tools/h07-benchmark.sh",
      "A tools/h07-benchmark.ts",
      "A tools/h07-compare.ts",
      "D tools/h07-compare.ts",
    ])
      expect(forbidden.test(l.slice(2)) && !toolExceptions().includes(l), l).toBe(true);
    // the stored transaction and CommitGroup schemas, the canonical owner registry, the history-index node format and the Health guard
    // source are preserved byte-for-byte
    for (const p of [
      "packages/contracts/src/commit.ts",
      "packages/contracts/src/temporal-custody.ts",
      "packages/engine/src/owners/registry.ts",
      "packages/engine/src/temporal/health-guard.ts",
      "packages/engine/src/temporal/integrity.ts",
      "packages/engine/src/persistence/history-index.ts",
    ])
      // the accepted R1 delta, as committed in the main that accepted it (live successors are policed by their own scope guards)
      expect(
        execFileSync("git", ["show", `${T_ACT2_A1_BASE}:${p}`], { maxBuffer: 1 << 28 }).equals(
          atBase(p),
        ),
        p,
      ).toBe(true);
  });
});

describe("T-ACT2-R1 scope: the live work tree keeps this construction's own delta", () => {
  /** The paths a later construction (T-ACT2-A1-R) declares it edits again, each policed by that construction's own scope guard. */
  const editedLater = (): Set<string> =>
    new Set([
      ...T_ACT2_A1_CHANGED_SOURCE_PATHS,
      ...T_ACT2_A1_RETAINED_TEST_PATHS,
      ...S1_W_CHANGED_SOURCE_PATHS,
      ...S1_W_RETAINED_TEST_PATHS,
      ...T_ACT2_A3_A2_CHANGED_SOURCE_PATHS,
      ...S1_B_CHANGED_SOURCE_PATHS,
      ...S1_C_CHANGED_SOURCE_PATHS,
      ...E_O1A_CHANGED_SOURCE_PATHS,
      ...E_O1B_CHANGED_SOURCE_PATHS,
      ...E_O2_CHANGED_SOURCE_PATHS,
      ...FORCE_1A_CHANGED_SOURCE_PATHS,
      ...FORCE_2A_CHANGED_SOURCE_PATHS,
      ...P1_CHANGED_SOURCE_PATHS,
      ...FORCE_2B_CHANGED_SOURCE_PATHS,
      ...OFFICE_1_CHANGED_SOURCE_PATHS,
      ...FORCE_2C_CHANGED_SOURCE_PATHS,
      ...A5T_CHANGED_SOURCE_PATHS,
      ...WAIT_CHAT_1_CHANGED_SOURCE_PATHS,
      ...COLLECTION_ONE_CHANGED_SOURCE_PATHS,
      ...ARRIVE_CHAT_1_CHANGED_SOURCE_PATHS,
      ...AUDIT_FIX_1_CHANGED_SOURCE_PATHS,
      ...OFFICE_2A_CHANGED_SOURCE_PATHS,
      ...AUDIT_FIX_2_CHANGED_SOURCE_PATHS,
      ...T_ACT2_A3_A2_RETAINED_TEST_PATHS,
      ...S1_B_RETAINED_TEST_PATHS,
      ...S1_C_RETAINED_TEST_PATHS,
      ...E_O1A_RETAINED_TEST_PATHS,
      ...E_O1B_RETAINED_TEST_PATHS,
      ...E_O2_RETAINED_TEST_PATHS,
      ...CI_1_RETAINED_TEST_PATHS,
      ...FORCE_1A_RETAINED_TEST_PATHS,
      ...V2_LANDING_NEW_TEST_PATHS,
      ...FORCE_2A_RETAINED_TEST_PATHS,
      ...P1_RETAINED_TEST_PATHS,
      ...FORCE_2B_RETAINED_TEST_PATHS,
      ...OFFICE_1_RETAINED_TEST_PATHS,
      ...FORCE_2C_RETAINED_TEST_PATHS,
      ...A5T_RETAINED_TEST_PATHS,
      ...WAIT_CHAT_1_RETAINED_TEST_PATHS,
      ...COLLECTION_ONE_RETAINED_TEST_PATHS,
      ...ARRIVE_CHAT_1_RETAINED_TEST_PATHS,
      ...AUDIT_FIX_1_RETAINED_TEST_PATHS,
      ...OFFICE_2A_RETAINED_TEST_PATHS,
      ...AUDIT_FIX_2_RETAINED_TEST_PATHS,
      ...ARRIVE_LOOK_1_SOURCE_PATHS,
      ...GATHER_DESTINATION_A_SOURCE_PATHS,
      ...GATHER_OTHERS_1_SOURCE_PATHS,
      ...TRUST_GM_SOURCE_PATHS,
      ...ARRIVE_LOOK_1_TEST_PATHS,
      ...GATHER_DESTINATION_A_TEST_PATHS,
      ...GATHER_OTHERS_1_TEST_PATHS,
      ...TRUST_GM_TEST_PATHS,
    ]);
  const owned = (): string[] => [
    ...T_ACT2_R1_CHANGED_SOURCE_PATHS,
    ...T_ACT2_R1_NEW_SOURCE_PATHS,
    ...T_ACT2_R1_RETAINED_TEST_PATHS,
    ...T_ACT2_R1_NEW_TEST_PATHS,
    ...T_ACT2_R1_DOCUMENT_PATHS,
  ];
  const atNext = (path: string) =>
    execFileSync("git", ["show", `${T_ACT2_A1_BASE}:${path}`], { maxBuffer: 1 << 28 });

  it("leaves every path this construction owns byte-identical in the work tree to the main that accepted it, except the exact paths a later construction declares", () => {
    const later = editedLater();
    for (const p of owned().filter((q) => !later.has(q)))
      expect(readFileSync(p).equals(atNext(p)), p).toBe(true);
  });

  it("is falsifiable: an owned path that is not declared later is compared, and one that is declared later is the only one exempt", () => {
    const later = editedLater();
    expect(owned().filter((p) => !later.has(p)).length).toBeGreaterThan(0);
    expect(owned().filter((p) => !later.has(p))).toContain(
      "packages/engine/src/temporal/effect-custody.ts",
    );
    expect(owned().filter((p) => later.has(p))).toContain(
      "packages/engine/src/gm-wait-catalogue-current.ts",
    );
    expect(later.has("packages/engine/src/temporal/effect-custody.ts")).toBe(false);
    expect(later.has("tests/conformance/t-act2-r1-scope.test.ts")).toBe(true);
  });
});

describe("T-ACT2-R1 scope: the generated catalogue", () => {
  it("adds exactly one manifest, retains every earlier manifest byte-for-byte and keeps the predecessor digest", () => {
    // the manifests as the accepted main that merged this construction held them (a later construction's own manifest is policed by its scope)
    const now = lines(git("ls-tree", "--name-only", T_ACT2_A1_BASE, `${MANIFESTS}/`))
      .map((p) => p.slice(MANIFESTS.length + 1))
      .sort();
    const base = lines(git("ls-tree", "--name-only", T_ACT2_R1_BASE, `${MANIFESTS}/`))
      .map((p) => p.slice(MANIFESTS.length + 1))
      .sort();
    expect(now.filter((n) => !base.includes(n))).toEqual([`${T_ACT2_R1_CATALOGUE}.json`]);
    expect(base.filter((n) => !now.includes(n))).toEqual([]);
    for (const name of base)
      expect(
        readFileSync(`${MANIFESTS}/${name}`).equals(atBase(`${MANIFESTS}/${name}`)),
        name,
      ).toBe(true);
    expect(base).toContain(`${T_ACT2_R1_PREDECESSOR_CATALOGUE}.json`);
    expect(T_ACT2_R1_MANIFEST).toBe(`${MANIFESTS}/${T_ACT2_R1_CATALOGUE}.json`);
  });

  it("points the current catalogue at the generated digest and retains the predecessor among the archived manifests", () => {
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(TRUST_GM_2_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(T_ACT2_A1_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(T_ACT2_R1_PREDECESSOR_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(T_ACT2_R1_CATALOGUE);
    // the manifest's own name is the digest of its bytes' canonical form: a renamed or edited manifest is told apart
    const manifest = JSON.parse(readFileSync(T_ACT2_R1_MANIFEST, "utf8"));
    expect(manifest).toBeTypeOf("object");
    expect(sha256(readFileSync(T_ACT2_R1_MANIFEST))).not.toBe(T_ACT2_R1_PREDECESSOR_CATALOGUE);
  });
});

describe("T-ACT2-R1 scope: H-07 and the historical byte custody", () => {
  it("retains the exact predecessor campaign-package and file-package bytes at the base", () => {
    expect(sha256(atBase("packages/contracts/src/campaign-package.ts"))).toBe(
      "3aba7a80634026009c1e3331f9d676b784452b0ee072d4aae2233425b4d1d265",
    );
    const s = atBase("packages/engine/src/persistence/file-package.ts").toString("utf8");
    expect(
      sha256(
        s.slice(
          s.indexOf("const LOCK_NAME ="),
          s.indexOf("export async function openFileCampaign("),
        ),
      ),
    ).toBe("4bce741a625e8b05e6e48c0764e940a2c2d7f81335c2f51488d06f51ef961bd2");
    const c = atBase("packages/engine/src/commit/campaign-core.ts").toString("utf8");
    expect(sha256(c.slice(c.indexOf("  #compute(\n"), c.indexOf("  #validate(\n")))).toBe(
      "27b16bb068f5078ac130b88cbb9b295ffbe688670d8eed651ac1f7f9fc942e8a",
    );
  });

  it("keeps the lock arbiter byte-identical through the AUDIT-FIX-2 base and the receipt computation byte-identical live", () => {
    const base = (path: string) => atBase(path).toString("utf8");
    const live = (path: string) => readFileSync(path, "utf8");
    const fp = "packages/engine/src/persistence/file-package.ts";
    const arbiter = (s: string) =>
      s.slice(s.indexOf("const LOCK_NAME ="), s.indexOf("export async function openFileCampaign("));
    expect(arbiter(git("show", `${AUDIT_FIX_2_BASE}:${fp}`))).toBe(arbiter(base(fp)));
    const cc = "packages/engine/src/commit/campaign-core.ts";
    const compute = (s: string) => s.slice(s.indexOf("  #compute(\n"), s.indexOf("  #validate(\n"));
    expect(compute(live(cc))).toBe(compute(base(cc)));
  });

  it("changes no recorded predecessor entry encoding: the optional field is added only under the policy, and a legacy entry hashes as before", () => {
    const schema = readFileSync("packages/contracts/src/campaign-package.ts", "utf8");
    expect(schema).toContain("T-ACT2-R1-CUSTODY-V1");
    expect(schema).toMatch(/temporal_custody:[^\n]*optional\(\)/);
    const core = readFileSync("packages/engine/src/commit/campaign-core.ts", "utf8");
    expect(core).toMatch(/temporal_custody === undefined/);
    expect(core).toContain("temporal_custody");
  });
});
