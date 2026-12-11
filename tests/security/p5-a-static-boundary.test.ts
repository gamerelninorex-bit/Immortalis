// P5 Package A (static half) — the strict successor profile source and the original Q13 Population producer pair have NO caller, host,
// operator, protocol, endpoint, stage, provider, adoption row, key, signer or public export beyond the declared ones; the adoption
// table is empty; the testkit-only fixture admission and the adoption-gated admission are named only where declared; and the new modules
// import and call only what a pure, nonscanning, keyless, clockless producer or loader may. STATIC source inspection only: it judges which
// production files name each new surface and what each new module may import and call. The behaviour is judged in
// tests/integration/p5-q13-producer.test.ts and tests/unit/p5-profile-loader.test.ts, and the source custody in
// tests/conformance/p5-a-source.test.ts.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import ts from "typescript";
import {
  P5_A_ADMISSION_PATH,
  P5_A_LOADER_PATH,
  P5_A_PERIMETER_PATH,
  P5_A_PRODUCER_PATH,
  P5_A_RULE_PATH,
  P5_A_SCHEMA_PATH,
} from "../support/p5-a-scoped-deltas.ts";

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
/** code only: a name in a comment is a statement ABOUT a surface, never a use of it */
const code = (f: string) =>
  text(f)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const naming = (pattern: RegExp) => files.filter((f) => pattern.test(code(f))).sort();

const REGISTRY = "packages/engine/src/owners/registry.ts";
const ADMISSION = "packages/engine/src/owners/admission.ts";
const EXTENSION = "packages/engine/src/owners/extension.ts";
const CORE = "packages/engine/src/commit/campaign-core.ts";
const RECEIPT_LINEAGE = "packages/engine/src/owners/p5-receipt-lineage.ts";
const CONTRACTS_INDEX = "packages/contracts/src/index.ts";

describe("P5 Package A static boundary", () => {
  it("[control] the inspection sees the production tree and every new module", () => {
    expect(files.length).toBeGreaterThan(300);
    for (const f of [
      P5_A_ADMISSION_PATH,
      P5_A_LOADER_PATH,
      P5_A_PERIMETER_PATH,
      P5_A_PRODUCER_PATH,
      P5_A_RULE_PATH,
      P5_A_SCHEMA_PATH,
    ])
      expect(files, f).toContain(f);
  });

  it("the one named rule is reached only by the registry, the S5 seam and Package A's own modules", () => {
    expect(
      naming(
        /p5-q13-rule|P5_Q13_ORIGINAL_POPULATION_RULE|isP5Q13OriginalPopulationRule|P5_Q13_RULE_NAME/,
      ),
    ).toEqual(
      [
        P5_A_RULE_PATH,
        REGISTRY,
        RECEIPT_LINEAGE,
        P5_A_PERIMETER_PATH,
        P5_A_ADMISSION_PATH,
        P5_A_PRODUCER_PATH,
        P5_A_LOADER_PATH,
      ].sort(),
    );
  });

  it("the perimeter is reached only by the commit core, the admission, the extension wrapper and Package A's own modules; never by a host, the operator or the protocol", () => {
    expect(
      naming(
        /p5-perimeter|p5PerimeterViolation|withP5Q13Verifier|carryP5Q13Verifier|p5Q13VerifierOf|isP5BoundCampaignId|P5_ADOPTED_CAMPAIGN_PREFIX|P5_FIXTURE_CAMPAIGN_PREFIX|P5Q13Verifier/,
      ),
    ).toEqual(
      [
        CORE,
        P5_A_PERIMETER_PATH,
        ADMISSION,
        EXTENSION,
        P5_A_LOADER_PATH,
        P5_A_ADMISSION_PATH,
      ].sort(),
    );
  });

  it("the module-private verifier marker can neither be named nor forged outside the perimeter: it is a local Symbol and is never exported", () => {
    const src = code(P5_A_PERIMETER_PATH);
    expect(src).toMatch(/const\s+\w+\s*=\s*Symbol\(/);
    expect(src).not.toMatch(/export\s+(?:const|let|var)\s+\w+\s*=\s*Symbol\(/);
    expect(src).not.toMatch(/Symbol\.for\(/);
    expect(src).not.toMatch(/export\s*\{/);
    // it is installed non-enumerable and frozen, and read only through the one accessor
    expect(src).toMatch(/enumerable:\s*false/);
    expect(src).toMatch(/Object\.freeze\(/);
    // a group, a flag or an environment variable activates nothing: the perimeter reads the core's own campaign identity
    expect(src).toMatch(/state\.campaign_id/);
    expect(src).not.toMatch(/process\.|\.env\b|globalThis|group\.\w*campaign/);
  });

  it("the testkit-only fixture admission is named in exactly admission.ts; the adoption-gated admission only there and in the loader that nothing calls", () => {
    expect(naming(/fixtureP5Q13Admission/)).toEqual([ADMISSION]);
    expect(naming(/p5Q13AdoptedAdmission/)).toEqual([ADMISSION, P5_A_LOADER_PATH].sort());
    // the loader's entry that reaches it is named by nothing in production: no caller, host, operator or protocol uses the adoption path
    expect(
      naming(/p5AdoptedAdmissionFor|p5AdoptionForCampaign|p5BindingOf|P5_ADOPTION_TABLE/),
    ).toEqual([P5_A_LOADER_PATH]);
    expect(naming(/loadP5WorkshopProfile|deriveP5HandlingDurationSource|p5SignerKeyId/)).toEqual([
      P5_A_LOADER_PATH,
    ]);
  });

  it("the producer pair is reached only by its own admission judge and the loader's binding; nothing calls it", () => {
    expect(
      naming(
        /p5-q13-producer|P5Q13Producer|buildQ13ScopeGroup|buildQ13RepresentationGroup|P5_Q13_SCOPE_PUBLICATION|P5_Q13_REPRESENTATION_PUBLICATION/,
      ),
    ).toEqual([P5_A_ADMISSION_PATH, P5_A_LOADER_PATH, P5_A_PRODUCER_PATH].sort());
    // nobody in production constructs one or calls its two methods (the native adapter's own, unrelated `determineRepresentation` is a
    // different class and is not matched: the producer's methods are reached only through an instance of this class)
    expect(naming(/new\s+P5Q13Producer\(/)).toEqual([]);
    expect(naming(/\.establishScope\(|P5Q13Producer[^;]*\.determineRepresentation\(/)).toEqual([]);
  });

  it("the successor schema is exported by the contracts index and read only by the loader; the engine admission segment names no schema", () => {
    expect(
      naming(
        /workshop-p5-profile|P5WorkshopOpeningProfileSchema|P5_WORKSHOP_PROFILE_FORMAT|P5_EXCHANGE_DRAFT_FORMATS/,
      ),
    ).toEqual([CONTRACTS_INDEX, P5_A_SCHEMA_PATH, P5_A_LOADER_PATH].sort());
  });

  it("no host, operator or protocol file, and no testkit package, names any new surface at all", () => {
    const SURFACE =
      /p5-q13|p5-perimeter|p5-profile|workshop-p5-profile|P5Q13|p5Q13|P5_Q13|P5_ADOPT|p5Adopt|loadP5|P5Perimeter|P5_WORKSHOP|P5_EXCHANGE/;
    for (const f of files.filter(
      (f) =>
        f.startsWith("apps/") ||
        f.startsWith("packages/operator/") ||
        f.startsWith("packages/protocol/"),
    ))
      expect(code(f), f).not.toMatch(SURFACE);
  });

  it("is not exported from the engine package index, any barrel or the package exports map beyond the two declared admission builders", () => {
    const REACH =
      /p5-q13-rule|p5-q13-admission|p5-q13-producer|p5-perimeter|owners\/p5-profile|P5_ADOPTION_TABLE|loadP5WorkshopProfile|withP5Q13Verifier/;
    expect(code("packages/engine/src/index.ts")).not.toMatch(REACH);
    for (const f of files.filter((f) => /(?:^|\/)index\.ts$/.test(f)))
      expect(code(f), f).not.toMatch(REACH);
    const pkg = JSON.parse(text("packages/engine/package.json")) as { exports?: unknown };
    expect(JSON.stringify(pkg.exports ?? {})).not.toMatch(/p5|q13|perimeter|profile/i);
  });

  it("no production file reaches the test fixtures or any test support", () => {
    for (const f of files)
      expect(text(f), f).not.toMatch(
        /p5-profile-fixture|p5-q13-producer-fixture|p5-a-scoped-deltas|tests\/support/,
      );
  });
});

/** every import specifier and call name of a module, from its syntax */
function surfaceOf(path: string) {
  const source = ts.createSourceFile(path, text(path), ts.ScriptTarget.Latest, true);
  const specifiers: string[] = [];
  const typeOnly = new Set<string>();
  const calls = new Set<string>();
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier)) {
      specifiers.push(node.moduleSpecifier.text);
      if (node.importClause?.isTypeOnly) typeOnly.add(node.moduleSpecifier.text);
    }
    if (ts.isCallExpression(node)) calls.add(node.expression.getText(source).split(".").at(-1)!);
    if (ts.isNewExpression(node)) calls.add(`new ${node.expression.getText(source)}`);
    if (ts.isAwaitExpression(node)) calls.add("await");
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { specifiers: specifiers.sort(), typeOnly, calls };
}

/** what none of the new modules may call, in any of them: a clock, randomness, the network, a file, a timer, a key operation */
const NEVER = new Set([
  "now",
  "random",
  "randomUUID",
  "randomBytes",
  "randomInt",
  "getRandomValues",
  "fetch",
  "new Date",
  "setTimeout",
  "setInterval",
  "readFile",
  "readFileSync",
  "writeFile",
  "writeFileSync",
  "appendFile",
  "appendFileSync",
  "generateKeyPair",
  "generateKeyPairSync",
  "createPrivateKey",
  "createPublicKey",
  "createSign",
  "createVerify",
  "sign",
  "verify",
  "createSecretKey",
  "scrypt",
  "pbkdf2",
]);
const ENVIRONMENT =
  /\b(?:process|globalThis|window|require|performance|crypto\.subtle|XMLHttpRequest)\b|node:(?:fs|child_process|net|http|https|os|worker_threads|vm)/;

describe("P5 Package A modules are pure, keyless, clockless and nonscanning", () => {
  const modules = [
    P5_A_RULE_PATH,
    P5_A_PERIMETER_PATH,
    P5_A_ADMISSION_PATH,
    P5_A_PRODUCER_PATH,
    P5_A_LOADER_PATH,
    P5_A_SCHEMA_PATH,
  ];

  it("none calls a clock, a random source, the network, a file, a timer or any key operation, and none names a host or process", () => {
    for (const path of modules) {
      const { calls } = surfaceOf(path);
      for (const c of calls) expect(NEVER.has(c), `${path}: ${c}`).toBe(false);
      expect(code(path), path).not.toMatch(ENVIRONMENT);
    }
  });

  it("none enumerates the journal or the cut's facts: no scan, no iteration over a store or a state's fact map", () => {
    for (const path of [P5_A_PERIMETER_PATH, P5_A_ADMISSION_PATH, P5_A_PRODUCER_PATH]) {
      const { calls } = surfaceOf(path);
      for (const c of ["listFacts", "getFact", "listEntries", "entries", "values", "keys"])
        expect(calls.has(c), `${path}: ${c}`).toBe(false);
      expect(code(path), path).not.toMatch(
        /for\s*\(\s*const\s+\[[^\]]*\]\s+of\s+(?:\w+\.)*facts\b/,
      );
    }
  });

  it("the producer reads only the store's exact state, its head and its two addressed lookups, and its only write is one commit of a group it built", () => {
    const { calls, specifiers, typeOnly } = surfaceOf(P5_A_PRODUCER_PATH);
    expect(specifiers).toEqual(
      [
        "../persistence/store.ts",
        "../population/p5-q13-accounting.ts",
        "./p5-q13-rule.ts",
        "./registry.ts",
        "@immortalis/contracts",
      ].sort(),
    );
    // the store is a TYPE the producer is handed, never a module it constructs
    expect(typeOnly.has("../persistence/store.ts")).toBe(true);
    for (const c of ["commit", "canonicalState", "head", "lookupReceipt", "committedGroup"])
      expect(calls.has(c), c).toBe(true);
    for (const c of ["prepare", "accept", "replay", "adopt", "publish", "close", "open"])
      expect(calls.has(c), c).toBe(false);
    // exactly one commit call site
    expect(code(P5_A_PRODUCER_PATH).match(/\.commit\(/g)).toHaveLength(1);
  });

  it("the perimeter imports only the contracts, the rule predicate, the rejection vocabulary and the core's types, and never constructs or copies the core's evidence", () => {
    const { specifiers, typeOnly } = surfaceOf(P5_A_PERIMETER_PATH);
    expect(specifiers).toEqual(
      [
        "../owners/p5-q13-rule.ts",
        "../owners/rejection.ts",
        "./campaign-core.ts",
        "@immortalis/contracts",
      ].sort(),
    );
    // type-only from the core: no cycle through the core, no value the core could be told about
    expect(typeOnly.has("./campaign-core.ts")).toBe(true);
    expect(code(P5_A_PERIMETER_PATH)).not.toMatch(
      /new\s+AdmissionHistory|new\s+CampaignCore|structuredClone|Object\.getPrototypeOf|Reflect\./,
    );
  });

  it("the rule module imports only the hash and the contracts: it is a citation and one equality test", () => {
    expect(surfaceOf(P5_A_RULE_PATH).specifiers).toEqual(["../hash.ts", "@immortalis/contracts"]);
  });

  it("the schema imports only zod and the contracts' own modules: it names no engine, host or store", () => {
    for (const s of surfaceOf(P5_A_SCHEMA_PATH).specifiers)
      expect(s === "zod" || s.startsWith("./"), s).toBe(true);
  });

  it("the loader keeps its one crypto use to hashing (createHash), signs and verifies nothing, and creates no key", () => {
    const { calls, specifiers } = surfaceOf(P5_A_LOADER_PATH);
    expect(specifiers.filter((s) => s.startsWith("node:"))).toEqual(["node:crypto"]);
    expect(code(P5_A_LOADER_PATH)).toMatch(/import\s*\{\s*createHash\s*\}\s*from\s*"node:crypto"/);
    expect(calls.has("createHash")).toBe(true);
    expect(code(P5_A_LOADER_PATH)).not.toMatch(
      /privateKey|private_key|secretKey|secret_key|BEGIN (?:EC |RSA |)PRIVATE|PKCS8|generateKey|seed\b/i,
    );
    // a loaded profile is never turned into an adoption here: the adoption table is the empty frozen literal
    expect(code(P5_A_LOADER_PATH)).toMatch(
      /P5_ADOPTION_TABLE: readonly P5AdoptionRow\[\] = Object\.freeze\(\[\]\);/,
    );
  });

  it("the admission segment and the producer name no host, endpoint, stage, provider or capability", () => {
    for (const path of [P5_A_ADMISSION_PATH, P5_A_PRODUCER_PATH, P5_A_PERIMETER_PATH])
      expect(code(path), path).not.toMatch(
        /\b(?:prompt|player_view|client|operator|endpoint|http|stage|provider|capability)\b/i,
      );
  });
});
