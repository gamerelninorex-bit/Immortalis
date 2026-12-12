// P5 S0 (static half) — the dormant workshop pickup possession surface has NO writer, endpoint, stage, profile, allowlist entry or owner-capability
// grant. STATIC source inspection only: it judges which production files name the surface and what the shape module may import and call. The
// integration tests judge behaviour (tests/integration/p5-s0-inert-possession.test.ts).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import ts from "typescript";
import { P5_B1_POSSESSION_READERS } from "../support/p5-b1-scoped-deltas.ts";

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
  /pickup[-_]possession|PickupPossession|PICKUP_POSSESSION|world_workshop_pickup_possession/;
/** the only production files that may name it: the declaration, the registry, the refusals and the pure shape check */
const DECLARES_OR_REFUSES = new Set([
  "packages/contracts/src/index.ts",
  "packages/contracts/src/workshop-pickup-possession.ts",
  // P5 S1 (dormant, inert): the release contract names S0's possession type once, for its pure structural join (S0's meaning unchanged)
  "packages/contracts/src/workshop-pickup-release.ts",
  // P5 S2 (dormant, inert): the occupancy contract names S0's possession type for its pure structural join to a successful terminal (S0's meaning unchanged)
  "packages/contracts/src/workshop-pickup-occupancy.ts",
  "packages/engine/src/commit/campaign-core.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/engine/src/owners/pickup-possession.ts",
  "packages/engine/src/owners/registry.ts",
  "packages/engine/src/persistence/checkpoint-package.ts",
  "packages/engine/src/world/integrity.ts",
  // P5 Package B1 (dormant, inert): the strict original release message reuses S0's original-receipt pin type, a pure structural join
  // (S0's meaning unchanged; tests/security/p5-b1-static-boundary.test.ts holds that it only reads it).
  ...P5_B1_POSSESSION_READERS,
]);

/** the last segment of any call (or `new`) a pure, nonwriting, deterministic shape check must never make */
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
  "new Date",
  "await",
]);

describe("P5 S0 static boundary of the dormant possession surface", () => {
  it("[control] the inspection sees the production tree and every declared file", () => {
    expect(files.length).toBeGreaterThan(300);
    for (const f of DECLARES_OR_REFUSES) expect(files, f).toContain(f);
  });

  it("names the surface in exactly the declared files: no writer, endpoint, stage, profile, allowlist or capability grant mentions it", () => {
    expect(files.filter((f) => SURFACE.test(text(f))).sort()).toEqual(
      [...DECLARES_OR_REFUSES].sort(),
    );
  });

  it("the shipped hosts, the operator, the protocol and every Temporal and stage module have no mention at all", () => {
    for (const f of files.filter(
      (f) =>
        f.startsWith("apps/") ||
        f.startsWith("packages/operator/") ||
        f.startsWith("packages/protocol/") ||
        f.startsWith("packages/engine/src/temporal/") ||
        f.startsWith("packages/engine/src/owners/workshop/"),
    ))
      expect(text(f), f).not.toMatch(SURFACE);
  });

  it("no production file reaches the test fixture or any test support", () => {
    for (const f of files)
      expect(text(f), f).not.toMatch(/p5-s0-possession-fixture|tests\/support/);
  });

  it("the possession contract and the shape module are pure: they import only the contracts and the key registry, and nothing that writes", () => {
    const modules: [string, (specifier: string) => boolean][] = [
      [
        "packages/contracts/src/workshop-pickup-possession.ts",
        (s) => s === "zod" || s.startsWith("./"),
      ],
      [
        "packages/engine/src/owners/pickup-possession.ts",
        (s) => s === "@immortalis/contracts" || s === "./registry.ts",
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

  it("is not registered as an extension binding, a stage provider or an owner-capability entry (the registry declares it once, as a fact kind)", () => {
    expect(text("packages/engine/src/owners/extension.ts")).not.toMatch(SURFACE);
    expect(text("packages/engine/src/index.ts")).not.toMatch(SURFACE);
  });
});
