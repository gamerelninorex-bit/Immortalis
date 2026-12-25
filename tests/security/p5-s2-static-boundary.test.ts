import { withoutForce1aKinds } from "../support/force-1a-scoped-deltas.ts";
import { withoutForce2aKinds } from "../support/force-2a-scoped-deltas.ts";
import { withoutForce2bKinds } from "../support/force-2b-scoped-deltas.ts";
// P5 S2 (static half) — the dormant typed Population workshop pickup occupancy surface has NO writer, adopted profile, activation, endpoint,
// stage, provider, allowlist entry or owner-capability grant. STATIC source inspection only: it judges which production files name the
// surface and what the pure modules may import and call. The integration tests judge behaviour (tests/integration/p5-s2-inert-occupancy.test.ts).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import ts from "typescript";
import { sunsetPolicyOf } from "@immortalis/engine";
import { withoutCivicP0Kinds } from "../support/act-civic-p0-scoped-deltas.ts";
import {
  ALL_FACT_KINDS,
  POPULATION_WORKSHOP_PICKUP_OCCUPANCY_FACT_KIND_IDS,
  POPULATION_WORKSHOP_PICKUP_OCCUPANCY_RULE,
} from "../../packages/engine/src/owners/registry.ts";
import { P5_S2_KIND_ID } from "../support/p5-s2-scoped-deltas.ts";
import { P5_S3_SURFACE_READERS } from "../support/p5-s3-scoped-deltas.ts";
import { P5_A_PROFILE_READERS } from "../support/p5-a-scoped-deltas.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const PRODUCTION_ROOTS = [
  "apps",
  "packages/contracts/src",
  "packages/engine/src",
  "packages/operator/src",
  "packages/protocol/src",
];
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    if (n === "node_modules") return [];
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".ts") ? [p] : [];
  });
const files = PRODUCTION_ROOTS.flatMap((r) => walk(join(ROOT, r))).map((p) => relative(ROOT, p));
const text = (f: string) => readFileSync(join(ROOT, f), "utf8");

/** every spelling of the surface: the kind id and facet, its constants, the address helper, the reserved predicates, the shape module and the verifier segment */
const SURFACE =
  /pickup[-_]occupancy|PickupOccupancy|PICKUP_OCCUPANCY|population_workshop_pickup_occupancy|p5-pickup-occupancy|PickupHandling|PICKUP_HANDLING/;
/** the only production files that may name it: the declaration, the registry, the refusals and the pure shape check */
const DECLARES_OR_REFUSES = new Set([
  "packages/contracts/src/index.ts",
  "packages/contracts/src/workshop-pickup-occupancy.ts",
  "packages/engine/src/commit/campaign-core.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/engine/src/owners/pickup-occupancy.ts",
  "packages/engine/src/owners/registry.ts",
  "packages/engine/src/persistence/checkpoint-package.ts",
  "packages/engine/src/world/integrity.ts",
  // P5 S3: the dormant Q13 kernel classifies every registered Population kind, this one included. A reader only: it never constructs,
  // writes, registers or admits one (tests/security/p5-s3-static-boundary.test.ts holds that boundary)
  ...P5_S3_SURFACE_READERS,
  // P5 Package A: the strict successor schema and its loader read the pickup handling duration source the profile derives. Readers only: they
  // never construct, write, register or admit an occupancy (tests/security/p5-a-static-boundary.test.ts holds that boundary)
  ...P5_A_PROFILE_READERS,
]);

/** the last segment of any call (or `new`) a pure, nonwriting, deterministic check must never make */
const WRITING_OR_NONDETERMINISTIC = new Set([
  "commit",
  "prepare",
  "replay",
  "publish",
  "writeFile",
  "writeFileSync",
  "appendFile",
  "appendFileSync",
  "now",
  "random",
  "randomUUID",
  "randomBytes",
  "fetch",
  "sign",
  "verify",
  "createSign",
  "createVerify",
  "new Date",
  "await",
  // rounding or scaling a time would be an implicit rule: the arithmetic is exact integer addition and subtraction only
  "round",
  "floor",
  "ceil",
  "trunc",
]);

describe("P5 S2 static boundary of the dormant occupancy surface", () => {
  it("[control] the inspection sees the production tree and every declared file", () => {
    expect(files.length).toBeGreaterThan(300);
    for (const f of DECLARES_OR_REFUSES) expect(files, f).toContain(f);
  });

  it("names the surface in exactly the declared files: no writer, activation, endpoint, stage, provider, profile, allowlist or capability grant mentions it", () => {
    expect(files.filter((f) => SURFACE.test(text(f))).sort()).toEqual(
      [...DECLARES_OR_REFUSES].sort(),
    );
  });

  it("the shipped hosts, the operator, the protocol, every Temporal module, the Workshop owner, the GIP and Population admission have no mention at all", () => {
    for (const f of files.filter(
      (f) =>
        f.startsWith("apps/") ||
        f.startsWith("packages/operator/") ||
        f.startsWith("packages/protocol/") ||
        f.startsWith("packages/engine/src/temporal/") ||
        f.startsWith("packages/engine/src/owners/workshop/") ||
        f.startsWith("packages/engine/src/gip/") ||
        f.startsWith("packages/engine/src/population/") ||
        f.startsWith("packages/engine/src/pc-collection/"),
    ))
      if (!P5_S3_SURFACE_READERS.includes(f)) expect(text(f), f).not.toMatch(SURFACE);
  });

  it("no production file reaches the test fixture or any test support", () => {
    for (const f of files)
      expect(text(f), f).not.toMatch(/p5-s2-occupancy-fixture|p5-s2-scoped-deltas|tests\/support/);
  });

  it("the occupancy contract and the shape module are pure: they import only the contracts, the key registry and the hash, and nothing that writes, signs, rounds or reads a clock", () => {
    const modules: [string, (specifier: string) => boolean][] = [
      [
        "packages/contracts/src/workshop-pickup-occupancy.ts",
        (s) => s === "zod" || s.startsWith("./"),
      ],
      [
        "packages/engine/src/owners/pickup-occupancy.ts",
        (s) => s === "@immortalis/contracts" || s === "../hash.ts" || s === "./registry.ts",
      ],
    ];
    for (const [file, allowed] of modules) {
      const source = ts.createSourceFile(file, text(file), ts.ScriptTarget.Latest, true);
      const specifiers: string[] = [];
      const calls = new Set<string>();
      const visit = (node: ts.Node) => {
        if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier))
          specifiers.push(node.moduleSpecifier.text);
        if (ts.isCallExpression(node))
          calls.add(node.expression.getText(source).split(".").at(-1)!);
        if (ts.isNewExpression(node)) calls.add(`new ${node.expression.getText(source)}`);
        if (ts.isAwaitExpression(node)) calls.add("await");
        ts.forEachChild(node, visit);
      };
      visit(source);
      expect(specifiers.length, file).toBeGreaterThan(0);
      for (const s of specifiers) expect(allowed(s), `${file}: ${s}`).toBe(true);
      for (const c of calls)
        expect(WRITING_OR_NONDETERMINISTIC.has(c), `${file}: ${c}`).toBe(false);
    }
  });

  it("the contract computes no hash and reads no clock: the engine passes the digest in, and no time is read from the host", () => {
    const source = text("packages/contracts/src/workshop-pickup-occupancy.ts");
    expect(source).not.toMatch(
      /\b(?:Date|performance|process\.hrtime|createHash|sha256Canonical)\b/,
    );
  });

  it("is not registered as an extension binding, a stage provider or an owner-capability entry (the registry declares it once, as a fact kind)", () => {
    expect(text("packages/engine/src/owners/extension.ts")).not.toMatch(SURFACE);
    expect(text("packages/engine/src/index.ts")).not.toMatch(SURFACE);
  });

  it("registers exactly one kind, last, in its own facet of the existing Population owner, and no sunset grant exists for it", () => {
    expect(POPULATION_WORKSHOP_PICKUP_OCCUPANCY_FACT_KIND_IDS).toEqual([P5_S2_KIND_ID]);
    expect(
      ALL_FACT_KINDS.filter((k) => k.id === P5_S2_KIND_ID).map((k) => [
        k.id,
        k.owner,
        k.facet,
        k.lifecycle,
        k.rule,
      ]),
    ).toEqual([
      [
        P5_S2_KIND_ID,
        "population",
        P5_S2_KIND_ID,
        "ADVANCING",
        POPULATION_WORKSHOP_PICKUP_OCCUPANCY_RULE,
      ],
    ]);
    // last as S2 registered it: the later ACT-1B / CIVIC-1A P0 slice appends its two sealed civic kinds after it
    expect(
      withoutForce1aKinds(
        withoutCivicP0Kinds(withoutForce2aKinds(withoutForce2bKinds(ALL_FACT_KINDS))),
      ).at(-1)?.id,
    ).toBe(P5_S2_KIND_ID);
    // none of the other Population kinds moved into, or out of, the new facet
    expect(
      ALL_FACT_KINDS.filter((k) => k.owner === "population" && k.facet === P5_S2_KIND_ID).map(
        (k) => k.id,
      ),
    ).toEqual([P5_S2_KIND_ID]);
    expect(sunsetPolicyOf(P5_S2_KIND_ID)).toBeUndefined();
  });

  it("the rule is a design-only citation: it never claims a spec-lock pin and names no active authority", () => {
    expect(POPULATION_WORKSHOP_PICKUP_OCCUPANCY_RULE.effective_basis).toBe(
      "sovereign-ratified-design-only-prospective-inert-shape-only",
    );
    expect(POPULATION_WORKSHOP_PICKUP_OCCUPANCY_RULE.effective_basis).not.toMatch(/spec-lock/);
    expect(POPULATION_WORKSHOP_PICKUP_OCCUPANCY_RULE.supersedes).toBeNull();
  });
});
