// P5 S6 (static half) — the dormant conditional Q13 same-instant premise comparison has NO caller, host, writer, endpoint, stage,
// provider, allowlist entry, owner-capability grant, registry rule, history policy or public export, and it never builds, copies or
// reaches into the commit core's evidence, never reads a clock of its own and never enumerates the cut's facts or the journal. STATIC
// source inspection only: it judges which production files name the check and what the check may import and call. The behaviour is
// judged in tests/integration/p5-s6-same-instant.test.ts, and the surface and source custody in tests/conformance/p5-s6-source.test.ts.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import ts from "typescript";

import { P5_A_S6_READERS } from "../support/p5-a-scoped-deltas.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const PRODUCTION_ROOTS = [
  "apps",
  "packages/contracts/src",
  "packages/engine/src",
  "packages/operator/src",
  "packages/protocol/src",
];
const MODULE = "packages/engine/src/owners/p5-same-instant.ts";
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    if (n === "node_modules") return [];
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".ts") ? [p] : [];
  });
const files = PRODUCTION_ROOTS.flatMap((r) => walk(join(ROOT, r))).map((p) => relative(ROOT, p));
const text = (f: string) => readFileSync(join(ROOT, f), "utf8");

/** every spelling by which production code could reach the check */
const REACHES_MODULE =
  /p5-same-instant|checkQ13SameInstant|SameInstantInput|SameInstantRefusalCode|SameInstantRefusal|SameInstantWork|SameInstantHeld|SameInstantUnavailable|SameInstantWithheld|SameInstantResult/;

/** the last segment of any call (or `new`) a pure, nonwriting, deterministic check must never make */
const WRITING_OR_NONDETERMINISTIC = new Set([
  "commit",
  "prepare",
  "accept",
  "adopt",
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
  // it enumerates nothing: the cut's facts are read by exact key, never iterated
  "values",
  "entries",
  "keys",
  "from",
  // it holds no store: nothing is set, deleted, assigned or defined on anything it did not itself build in the call
  "set",
  "delete",
  "assign",
  "defineProperty",
  // and it neither copies nor rebuilds the core's evidence
  "structuredClone",
  "create",
  "bind",
  "call",
  "apply",
]);

describe("P5 S6 static boundary of the dormant same-instant check", () => {
  it("[control] the inspection sees the production tree and the check itself", () => {
    expect(files.length).toBeGreaterThan(300);
    expect(files).toContain(MODULE);
    expect(text(MODULE)).toMatch(REACHES_MODULE);
  });

  it("no production file other than the check names it: no caller, writer, host, endpoint, stage, provider, allowlist, profile or capability", () => {
    // Package A's one declared reader (the P5 admission segment's verifier: tests/support/p5-a-scoped-deltas.ts) is the only other file that may name it
    expect(
      files.filter(
        (f) => f !== MODULE && !P5_A_S6_READERS.includes(f) && REACHES_MODULE.test(text(f)),
      ),
    ).toEqual([]);
  });

  it("the shipped hosts, the operator, the protocol, admission, extension, commit, persistence, replay and history do not mention it", () => {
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
      if (f !== MODULE && !P5_A_S6_READERS.includes(f))
        expect(text(f), f).not.toMatch(REACHES_MODULE);
  });

  it("is not exported from the engine package, the extension bindings or any barrel", () => {
    expect(text("packages/engine/src/index.ts")).not.toMatch(REACHES_MODULE);
    expect(text("packages/engine/src/owners/extension.ts")).not.toMatch(REACHES_MODULE);
    for (const f of files.filter((f) => /(?:^|\/)index\.ts$/.test(f)))
      expect(text(f), f).not.toMatch(REACHES_MODULE);
    const pkg = JSON.parse(text("packages/engine/package.json")) as { exports?: unknown };
    expect(JSON.stringify(pkg.exports ?? {})).not.toMatch(/same-instant|instant|owners/i);
  });

  it("no production file reaches the test fixture or any test support", () => {
    for (const f of files)
      expect(text(f), f).not.toMatch(
        /p5-s6-same-instant-fixture|p5-s6-scoped-deltas|p5-s5-lineage-fixture|tests\/support/,
      );
  });

  it("imports only the contracts, the hash, the core's two addressed accessors, the S3 derivation and the S5 predicate, and nothing that writes, signs or reads a clock", () => {
    const source = ts.createSourceFile(MODULE, text(MODULE), ts.ScriptTarget.Latest, true);
    const specifiers: string[] = [];
    const named = new Map<string, string[]>();
    const calls = new Set<string>();
    const visit = (node: ts.Node) => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier)) {
        const from = node.moduleSpecifier.text;
        specifiers.push(from);
        const bindings = node.importClause?.namedBindings;
        named.set(
          from,
          bindings && ts.isNamedImports(bindings) ? bindings.elements.map((e) => e.name.text) : [],
        );
      }
      if (ts.isCallExpression(node)) calls.add(node.expression.getText(source).split(".").at(-1)!);
      if (ts.isNewExpression(node)) calls.add(`new ${node.expression.getText(source)}`);
      if (ts.isAwaitExpression(node)) calls.add("await");
      ts.forEachChild(node, visit);
    };
    visit(source);
    expect(specifiers.sort()).toEqual(
      [
        "../commit/campaign-core.ts",
        "../hash.ts",
        "../population/p5-q13-accounting.ts",
        "./p5-receipt-lineage.ts",
        "@immortalis/contracts",
      ].sort(),
    );
    // from the commit core: exactly the two addressed accessors and the two shapes they speak in; never the core, a store, a state builder
    expect(named.get("../commit/campaign-core.ts")!.sort()).toEqual(
      [
        "AdmissionHistory",
        "CampaignState",
        "admissionCommittedGroup",
        "admissionFactRevision",
      ].sort(),
    );
    expect(named.get("../hash.ts")).toEqual(["canonicalEqual"]);
    // from the S3 kernel: its one representation derivation (the one census) and the shapes it speaks in
    expect(named.get("../population/p5-q13-accounting.ts")!.sort()).toEqual(
      ["Q13Declaration", "Q13Premises", "Q13Work", "deriveQ13Representation"].sort(),
    );
    // from the S5 predicate: its one function and its work shape
    expect(named.get("./p5-receipt-lineage.ts")!.sort()).toEqual(
      ["LineageWork", "checkQ13ReceiptLineage"].sort(),
    );
    // from the contracts: the unchanged schemas, the exact key builders, the clock's key and the existing time comparison
    expect(named.get("@immortalis/contracts")!.sort()).toEqual(
      [
        "CanonicalTime",
        "CommitGroup",
        "CommitGroupSchema",
        "PopulationPcRepresentationSchema",
        "PopulationWorkforceScopeSchema",
        "TEMPORAL_STATE_KEY",
        "TemporalStateSchema",
        "compareTime",
        "popPcRepresentationKey",
        "popWorkforceScopeKey",
      ].sort(),
    );
    for (const c of calls) expect(WRITING_OR_NONDETERMINISTIC.has(c), c).toBe(false);
    // no host, process, file, timer, global or randomness at all, in any spelling
    expect(text(MODULE)).not.toMatch(
      /\b(?:Date|performance|process|globalThis|window|require|Math\.random|crypto|setTimeout|setInterval|async)\b|node:/,
    );
    // pure and synchronous: no promise, no top-level state that outlives a call
    expect(text(MODULE)).not.toMatch(/\bPromise\b|\blet\s+\w+\s*:\s*Map\b/);
  });

  it("never builds, copies, reaches into or enumerates the core's evidence or the cut's facts", () => {
    const src = text(MODULE);
    // it neither constructs an evidence object nor names its private fields nor probes its brand
    expect(src).not.toMatch(
      /new\s+AdmissionHistory|new\s+CampaignCore|#fact|#group|#state|#byIntent|#byGroup|\bin\s+(?:input\.)?history\b|Object\.getPrototypeOf|Reflect\.|\.constructor\b/,
    );
    // it only ever asks the accessors, with the very object it was handed
    expect(src).toContain("admissionFactRevision(input.history, state, TEMPORAL_STATE_KEY)");
    expect(src).toContain("admissionCommittedGroup(input.history, state,");
    // it reads the cut's facts by exact key only
    expect(src).not.toMatch(
      /state\.facts\.(?:values|entries|keys|forEach|size)|\[\.\.\.state\.facts|for\s*\(.*of\s+state\.facts/,
    );
  });

  it("holds no mutable module state: every top-level binding is a constant or a function", () => {
    const source = ts.createSourceFile(MODULE, text(MODULE), ts.ScriptTarget.Latest, true);
    const bad: string[] = [];
    for (const stmt of source.statements) {
      if (ts.isVariableStatement(stmt) && !(stmt.declarationList.flags & ts.NodeFlags.Const))
        bad.push(stmt.getText(source).slice(0, 60));
    }
    expect(bad).toEqual([]);
    // and no top-level constant is itself a container a call could fill (a Map or Set that outlives the call); the one fixed
    // field-name list is a read-only tuple, never filled
    const containers = source.statements
      .filter(ts.isVariableStatement)
      .flatMap((stmt) => stmt.declarationList.declarations)
      .filter(
        (d) =>
          d.initializer &&
          (/^new\s+(?:Map|Set|WeakMap|WeakSet|Array)\b/.test(d.initializer.getText(source)) ||
            (/^\[/.test(d.initializer.getText(source)) &&
              !/\bas const\b/.test(d.initializer.getText(source)))),
      )
      .map((d) => d.name.getText(source));
    expect(containers).toEqual([]);
  });

  it("no producer, the core or an earlier mechanism is told about it, imported by it beyond the two it composes, wrapped or patched", () => {
    const src = text(MODULE);
    // it imports no producer, no persistence and no workshop code, and not the S4 comparison
    expect(src).not.toMatch(
      /from "(?:\.\.?\/)+(?:pc-collection|workshop|owners\/workshop|persistence)\//,
    );
    expect(src).not.toMatch(
      /p5-roster-comparison|compareGroupToRoster|PcCollectionAdapter|derivePcRepresentation|deriveWorkforceAccounting|deriveNoticeEnrolment/,
    );
    // and no producer, the core or an earlier mechanism is told about it (no registration, no hook)
    for (const other of [
      "packages/engine/src/owners/workshop/notice-publication.ts",
      "packages/engine/src/pc-collection/adapter.ts",
      "packages/engine/src/pc-collection/determinations.ts",
      "packages/engine/src/population/p5-q13-accounting.ts",
      "packages/engine/src/owners/p5-roster-comparison.ts",
      "packages/engine/src/owners/p5-receipt-lineage.ts",
      "packages/engine/src/commit/campaign-core.ts",
      "packages/engine/src/owners/admission.ts",
    ])
      expect(text(other), other).not.toMatch(REACHES_MODULE);
  });
});
