// P5 S4 (static half) — the dormant closed whole-group roster comparison mechanism has NO caller, host, writer, endpoint, stage,
// provider, allowlist entry, owner-capability grant, registry rule, profile adoption or public export. STATIC source inspection
// only: it judges which production files name the mechanism and what the mechanism may import and call. The behaviour is judged in
// tests/integration/p5-s4-roster-comparison.test.ts, and the surface and source custody in tests/conformance/p5-s4-source.test.ts.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import ts from "typescript";

const ROOT = join(import.meta.dirname, "..", "..");
const PRODUCTION_ROOTS = [
  "apps",
  "packages/contracts/src",
  "packages/engine/src",
  "packages/operator/src",
  "packages/protocol/src",
];
const MODULE = "packages/engine/src/owners/p5-roster-comparison.ts";
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    if (n === "node_modules") return [];
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".ts") ? [p] : [];
  });
const files = PRODUCTION_ROOTS.flatMap((r) => walk(join(ROOT, r))).map((p) => relative(ROOT, p));
const text = (f: string) => readFileSync(join(ROOT, f), "utf8");

/** every spelling by which production code could reach the mechanism */
const REACHES_MODULE =
  /p5-roster-comparison|compareGroupToRoster|ClosedRoster|RosterEntry|RosterPresentation|RosterComparison|RosterMatched|RosterWithheld|RosterRefusal|RosterSlot|RosterCut|RosterKind|RosterWork|RosterAccountedMember/;

/** the last segment of any call (or `new`) a pure, nonwriting, deterministic comparison must never make */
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
  "setTimeout",
  "setInterval",
  "readFile",
  "readFileSync",
  "getFact",
  "listFacts",
  // it holds no store: nothing is set, deleted, assigned or defined on anything it did not itself build in the call
  "set",
  "delete",
  "assign",
  "defineProperty",
]);

describe("P5 S4 static boundary of the dormant roster comparison mechanism", () => {
  it("[control] the inspection sees the production tree and the mechanism itself", () => {
    expect(files.length).toBeGreaterThan(300);
    expect(files).toContain(MODULE);
    expect(text(MODULE)).toMatch(REACHES_MODULE);
  });

  it("no production file other than the mechanism names it: no caller, writer, host, endpoint, stage, provider, allowlist, profile or capability", () => {
    expect(files.filter((f) => f !== MODULE && REACHES_MODULE.test(text(f)))).toEqual([]);
  });

  it("the shipped hosts, the operator, the protocol, admission, extension, commit, persistence and history do not mention it", () => {
    for (const f of files.filter(
      (f) =>
        f.startsWith("apps/") ||
        f.startsWith("packages/operator/") ||
        f.startsWith("packages/protocol/") ||
        f.startsWith("packages/engine/src/owners/") ||
        f.startsWith("packages/engine/src/population/") ||
        f.startsWith("packages/engine/src/pc-collection/") ||
        f.startsWith("packages/engine/src/temporal/") ||
        f.startsWith("packages/engine/src/commit/") ||
        f.startsWith("packages/engine/src/persistence/") ||
        f.startsWith("packages/engine/src/world/"),
    ))
      if (f !== MODULE) expect(text(f), f).not.toMatch(REACHES_MODULE);
  });

  it("is not exported from the engine package, the extension bindings or any barrel", () => {
    expect(text("packages/engine/src/index.ts")).not.toMatch(REACHES_MODULE);
    expect(text("packages/engine/src/owners/extension.ts")).not.toMatch(REACHES_MODULE);
    for (const f of files.filter((f) => /(?:^|\/)index\.ts$/.test(f)))
      expect(text(f), f).not.toMatch(REACHES_MODULE);
    const pkg = JSON.parse(text("packages/engine/package.json")) as { exports?: unknown };
    expect(JSON.stringify(pkg.exports ?? {})).not.toMatch(/roster|owners/i);
  });

  it("no production file reaches the test fixture or any test support", () => {
    for (const f of files)
      expect(text(f), f).not.toMatch(/p5-s4-roster-fixture|p5-s4-scoped-deltas|tests\/support/);
  });

  it("imports only the contracts, the hash and the key registry, and nothing that writes, signs or reads a clock", () => {
    const allowed = (s: string) =>
      s === "@immortalis/contracts" || s === "../hash.ts" || s === "./registry.ts";
    const source = ts.createSourceFile(MODULE, text(MODULE), ts.ScriptTarget.Latest, true);
    const specifiers: string[] = [];
    const calls = new Set<string>();
    const visit = (node: ts.Node) => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier))
        specifiers.push(node.moduleSpecifier.text);
      if (ts.isCallExpression(node)) calls.add(node.expression.getText(source).split(".").at(-1)!);
      if (ts.isNewExpression(node)) calls.add(`new ${node.expression.getText(source)}`);
      if (ts.isAwaitExpression(node)) calls.add("await");
      ts.forEachChild(node, visit);
    };
    visit(source);
    expect(specifiers.sort()).toEqual(
      ["../hash.ts", "./registry.ts", "@immortalis/contracts"].sort(),
    );
    for (const s of specifiers) expect(allowed(s), s).toBe(true);
    for (const c of calls) expect(WRITING_OR_NONDETERMINISTIC.has(c), c).toBe(false);
    // no host, process, file, timer, global or randomness at all, in any spelling
    expect(text(MODULE)).not.toMatch(
      /\b(?:Date|performance|process|globalThis|window|require|Math\.random|crypto|setTimeout|setInterval|async)\b|node:/,
    );
    // pure and synchronous: no promise, no top-level state that outlives a call
    expect(text(MODULE)).not.toMatch(/\bPromise\b|\blet\s+\w+\s*:\s*Map\b/);
  });

  it("holds no mutable module state: every top-level binding is a constant or a function", () => {
    const source = ts.createSourceFile(MODULE, text(MODULE), ts.ScriptTarget.Latest, true);
    const bad: string[] = [];
    for (const stmt of source.statements) {
      if (ts.isVariableStatement(stmt) && !(stmt.declarationList.flags & ts.NodeFlags.Const))
        bad.push(stmt.getText(source).slice(0, 60));
    }
    expect(bad).toEqual([]);
    // and no top-level constant is itself a container a call could fill (a Map, Set or array that outlives the call)
    const containers = source.statements
      .filter(ts.isVariableStatement)
      .flatMap((stmt) => stmt.declarationList.declarations)
      .filter(
        (d) =>
          d.initializer &&
          /^new\s+(?:Map|Set|WeakMap|WeakSet|Array)\b|^\[/.test(d.initializer.getText(source)),
      )
      .map((d) => d.name.getText(source));
    expect(containers).toEqual([]);
  });

  it("the producers whose derivations it is shown with are not imported, wrapped, patched or told about it", () => {
    const src = text(MODULE);
    // it imports no producer: a derivation reaches it only as a function the caller supplies in an entry
    expect(src).not.toMatch(
      /from "(?:\.\.?\/)+(?:pc-collection|population|workshop|owners\/workshop|commit|persistence)\//,
    );
    expect(src).not.toMatch(
      /deriveNoticeEnrolment|deriveQ13|PcCollectionAdapter|derivePcRepresentation|deriveWorkforceAccounting/,
    );
    // and no producer module is told about it (no registration, no hook)
    for (const producer of [
      "packages/engine/src/owners/workshop/notice-publication.ts",
      "packages/engine/src/pc-collection/adapter.ts",
      "packages/engine/src/population/p5-q13-accounting.ts",
    ])
      expect(text(producer), producer).not.toMatch(/roster/i);
  });
});
