// P5 S3 (static half) — the dormant Population Q13 strict accounting and currentness kernel has NO caller, host, writer, endpoint,
// stage, provider, allowlist entry, owner-capability grant, registry rule or public export. STATIC source inspection only: it judges
// which production files name the kernel and what the kernel may import and call. The behaviour is judged in
// tests/integration/p5-s3-q13-accounting.test.ts, and the carrier classification in tests/conformance/p5-s3-source.test.ts.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import ts from "typescript";
import { P5_S6_COMPOSERS } from "../support/p5-s6-scoped-deltas.ts";
import { P5_A_S3_READERS } from "../support/p5-a-scoped-deltas.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const PRODUCTION_ROOTS = [
  "apps",
  "packages/contracts/src",
  "packages/engine/src",
  "packages/operator/src",
  "packages/protocol/src",
];
const KERNEL = "packages/engine/src/population/p5-q13-accounting.ts";
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    if (n === "node_modules") return [];
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".ts") ? [p] : [];
  });
const files = PRODUCTION_ROOTS.flatMap((r) => walk(join(ROOT, r))).map((p) => relative(ROOT, p));
const text = (f: string) => readFileSync(join(ROOT, f), "utf8");

/** every spelling by which production code could reach the kernel */
const REACHES_KERNEL =
  /p5-q13-accounting|deriveQ13Scope|deriveQ13Representation|verifyQ13Currentness|censusPopulationCarriers|Q13_POPULATION_CARRIER_ROLES|Q13Premises|Q13Declaration|Q13Withheld/;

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
  // the kernel measures nothing and rounds nothing: it compares canonical values and counts operations
  "round",
  "floor",
  "ceil",
  "trunc",
  "setTimeout",
  "setInterval",
  "readFile",
  "readFileSync",
  "getFact",
  "listFacts",
]);

describe("P5 S3 static boundary of the dormant Q13 kernel", () => {
  it("[control] the inspection sees the production tree and the kernel itself", () => {
    expect(files.length).toBeGreaterThan(300);
    expect(files).toContain(KERNEL);
    expect(text(KERNEL)).toMatch(REACHES_KERNEL);
  });

  it("no production file other than the kernel names it: no caller, writer, host, endpoint, stage, provider, allowlist, profile or capability", () => {
    // the one declared composer (P5 S6: tests/support/p5-s6-scoped-deltas.ts) and Package A's two declared readers (the producer and the
    // loader: tests/support/p5-a-scoped-deltas.ts; tests/security/p5-a-static-boundary.test.ts pins both to the files that really name it)
    // are the only other files that may name it
    expect(
      files.filter(
        (f) =>
          f !== KERNEL &&
          !P5_S6_COMPOSERS.includes(f) &&
          !P5_A_S3_READERS.includes(f) &&
          REACHES_KERNEL.test(text(f)),
      ),
    ).toEqual([]);
  });

  it("the shipped hosts, the operator, the protocol, Population admission and the legacy determinations do not mention it", () => {
    for (const f of files.filter(
      (f) =>
        f.startsWith("apps/") ||
        f.startsWith("packages/operator/") ||
        f.startsWith("packages/protocol/") ||
        f.startsWith("packages/engine/src/population/") ||
        f.startsWith("packages/engine/src/pc-collection/") ||
        f.startsWith("packages/engine/src/temporal/") ||
        f.startsWith("packages/engine/src/commit/"),
    ))
      if (f !== KERNEL) expect(text(f), f).not.toMatch(REACHES_KERNEL);
  });

  it("is not exported from the engine package, the extension bindings or any barrel", () => {
    expect(text("packages/engine/src/index.ts")).not.toMatch(REACHES_KERNEL);
    expect(text("packages/engine/src/owners/extension.ts")).not.toMatch(REACHES_KERNEL);
    for (const f of files.filter((f) => /(?:^|\/)index\.ts$/.test(f)))
      expect(text(f), f).not.toMatch(REACHES_KERNEL);
    const pkg = JSON.parse(text("packages/engine/package.json")) as { exports?: unknown };
    expect(JSON.stringify(pkg.exports ?? {})).not.toMatch(/population|q13/i);
  });

  it("no production file reaches the test fixture or any test support", () => {
    for (const f of files)
      expect(text(f), f).not.toMatch(/p5-s3-q13-fixture|p5-s3-scoped-deltas|tests\/support/);
  });

  it("imports only the contracts, the hash, the registry and the legacy determinations, and nothing that writes, signs, rounds or reads a clock", () => {
    const allowed = (s: string) =>
      s === "@immortalis/contracts" ||
      s === "../hash.ts" ||
      s === "../owners/registry.ts" ||
      s === "../pc-collection/determinations.ts";
    const source = ts.createSourceFile(KERNEL, text(KERNEL), ts.ScriptTarget.Latest, true);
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
      [
        "../hash.ts",
        "../owners/registry.ts",
        "../pc-collection/determinations.ts",
        "@immortalis/contracts",
      ].sort(),
    );
    for (const s of specifiers) expect(allowed(s), s).toBe(true);
    for (const c of calls) expect(WRITING_OR_NONDETERMINISTIC.has(c), c).toBe(false);
    // no host, process, file, timer, global or randomness at all, in any spelling
    expect(text(KERNEL)).not.toMatch(
      /\b(?:Date|performance|process|globalThis|window|require|Math\.random|crypto|setTimeout|setInterval|async)\b|node:/,
    );
    // pure and synchronous: no promise, no top-level state that outlives a call
    expect(text(KERNEL)).not.toMatch(/\bPromise\b|\blet\s+\w+\s*:\s*Map\b/);
  });

  it("holds no mutable module state: every top-level binding is a constant or a function", () => {
    const source = ts.createSourceFile(KERNEL, text(KERNEL), ts.ScriptTarget.Latest, true);
    const bad: string[] = [];
    for (const stmt of source.statements) {
      if (ts.isVariableStatement(stmt) && !(stmt.declarationList.flags & ts.NodeFlags.Const))
        bad.push(stmt.getText(source).slice(0, 60));
    }
    expect(bad).toEqual([]);
  });

  it("the legacy derivations it reuses are not wrapped, patched or reassigned: it calls them and nothing else of theirs", () => {
    const src = text(KERNEL);
    for (const legacy of [
      "derivePcRepresentation",
      "deriveWorkforceAccounting",
      "pcRepresentationViolation",
      "pcStationaryLocus",
      "workforceScopeStatus",
      "workforceScopeViolation",
    ])
      expect(src, legacy).not.toMatch(new RegExp(`${legacy}\\s*=[^=]`));
    // and the legacy module is not told about the kernel (no registration, no hook)
    expect(text("packages/engine/src/pc-collection/determinations.ts")).not.toMatch(/q13/i);
  });
});
