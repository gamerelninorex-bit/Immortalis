// P5 Package A (static half) — the strict successor profile source and the original Q13 Population producer pair have NO caller, host,
// operator, protocol, endpoint, stage, provider, adoption row, key, signer or public export beyond the declared ones; the adoption
// table is empty; the testkit-only fixture admission and the adoption-gated admission are named only where declared; and the new modules
// import and call only what a pure, journal-free, keyless, clockless producer or loader may (the one enumeration of a cut's facts is the S3
// kernel's, reached only through the derivations, and is stated as such: these modules do not claim "no scan"). STATIC source inspection only: it judges which
// production files name each new surface and what each new module may import and call. The behaviour is judged in
// tests/integration/p5-q13-producer.test.ts and tests/unit/p5-profile-loader.test.ts, and the source custody in
// tests/conformance/p5-a-source.test.ts.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import ts from "typescript";
import {
  P5_A_ADMISSION_PATH,
  P5_A_LOADER_PATH,
  P5_A_PERIMETER_PATH,
  P5_A_PRODUCER_PATH,
  P5_A_PROFILE_READERS,
  P5_A_RULE_PATH,
  P5_A_S3_READERS,
  P5_A_S6_READERS,
  P5_A_SCHEMA_PATH,
} from "../support/p5-a-scoped-deltas.ts";
import { P5_S6_COMPOSERS } from "../support/p5-s6-scoped-deltas.ts";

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

  it("the testkit-only fixture admission is named in exactly admission.ts; the adoption-gated admission is id-only and named only there; the table is read only by the perimeter and the loader's re-export", () => {
    expect(naming(/fixtureP5Q13Admission/)).toEqual([ADMISSION]);
    // the old arbitrary-binding builder and the loader's own binding helper no longer exist anywhere: no entry takes a binding from a caller
    expect(naming(/p5Q13AdoptedAdmission|p5BindingOf/)).toEqual([]);
    // the one adopted admission entry takes a campaign id string (no row, table or binding) and derives the binding from the table's own row
    expect(naming(/p5AdoptedAdmissionFor/)).toEqual([ADMISSION]);
    expect(code(ADMISSION)).toMatch(
      /export function p5AdoptedAdmissionFor\(\s*campaignId: string\s*\): WriteAdmission \| undefined/,
    );
    expect(naming(/p5AdoptedBindingFor/)).toEqual([ADMISSION, P5_A_PERIMETER_PATH].sort());
    expect(code(P5_A_PERIMETER_PATH)).toMatch(
      /export function p5AdoptedBindingFor\(campaignId: string\): P5Q13Binding \| undefined/,
    );
    expect(code(P5_A_PERIMETER_PATH)).toMatch(
      /export function p5AdoptionForCampaign\(campaignId: string\): P5AdoptionRow \| undefined/,
    );
    expect(naming(/p5AdoptionForCampaign|P5_ADOPTION_TABLE|p5AdoptedCampaignId/)).toEqual(
      [P5_A_PERIMETER_PATH, P5_A_LOADER_PATH].sort(),
    );
    // the table is defined once, in the perimeter, as the frozen EMPTY literal; the loader only re-exports it and never defines one
    expect(code(P5_A_PERIMETER_PATH)).toMatch(
      /export const P5_ADOPTION_TABLE: readonly P5AdoptionRow\[\] = Object\.freeze\(\[\]\);/,
    );
    expect(code(P5_A_LOADER_PATH)).not.toMatch(/P5_ADOPTION_TABLE\s*[:=]/);
    // no caller, host, operator or protocol uses the adoption path: the loader's and the admission's entries are named by nothing else
    expect(naming(/loadP5WorkshopProfile|deriveP5HandlingDurationSource|p5SignerKeyId/)).toEqual([
      P5_A_LOADER_PATH,
    ]);
  });

  it("A1: trust is minted, attached and carried only where declared: issuance in the perimeter and the P5 admission segment, attachment in the perimeter and admission.ts, carrying in the extension wrapper", () => {
    expect(naming(/issueP5Q13Verifier/)).toEqual([P5_A_PERIMETER_PATH, ADMISSION].sort());
    expect(naming(/withP5Q13Verifier/)).toEqual([P5_A_PERIMETER_PATH, ADMISSION].sort());
    expect(naming(/carryP5Q13Verifier/)).toEqual([P5_A_PERIMETER_PATH, EXTENSION].sort());
    expect(naming(/p5Q13VerifierOf/)).toEqual([P5_A_PERIMETER_PATH]);
    expect(naming(/p5Q13FixtureEnvelopeFor|p5Q13InputDigest/)).toEqual([P5_A_PERIMETER_PATH]);
    // the old two-argument issuance and the P5 admission segment's own issuer no longer exist: issuance is the perimeter's, from ONE input
    expect(naming(/\bp5Q13Verifier\b/)).toEqual([]);
    expect(code(P5_A_PERIMETER_PATH)).toMatch(
      /export function issueP5Q13Verifier\(given: P5Q13Binding\): P5Q13Verifier \{/,
    );
    // issuance takes no judge, slot, origin or id, and the verifier type has no judge field
    expect(code(P5_A_PERIMETER_PATH)).not.toMatch(/readonly judge\b|parts:|\.\.\.parts/);
    // the ONE judge is installed once, by its own module and by nothing else; it is never a parameter of issuance
    expect(naming(/installP5Q13OriginalJudge/)).toEqual(
      [P5_A_PERIMETER_PATH, P5_A_ADMISSION_PATH].sort(),
    );
    expect(code(P5_A_ADMISSION_PATH).match(/installP5Q13OriginalJudge\(/g)).toHaveLength(1);
    expect(code(P5_A_ADMISSION_PATH)).toMatch(
      /^installP5Q13OriginalJudge\(judgeP5Q13Publication\);$/m,
    );
    expect(naming(/judgeP5Q13Publication/)).toEqual([P5_A_ADMISSION_PATH]);
    // admission.ts hands the perimeter the binding and nothing else
    expect(code(ADMISSION)).toMatch(/issueP5Q13Verifier\(p5\)/);
    // neither the P5 admission segment nor admission.ts names the table, so neither can add, alias or promote a row
    for (const f of [P5_A_ADMISSION_PATH, ADMISSION])
      expect(code(f), f).not.toMatch(/P5_ADOPTION_TABLE|p5AdoptionForCampaign|p5AdoptedCampaignId/);
  });

  it("A1 residual: the judge is installed, not imported, because the perimeter cannot import it without a load cycle that only an edit to the byte-pinned S3 kernel removes (the exact dependency facts, pinned so a change to any of them is seen)", () => {
    const E = "packages/engine/src/";
    const CORE_PATH = `${E}commit/campaign-core.ts`;
    const JUDGE = P5_A_ADMISSION_PATH;
    const KERNEL = `${E}population/p5-q13-accounting.ts`;
    // 1. the commit core value-imports the perimeter, and the registry reaches the core by VALUE (gm-wait-custody -> if6b-stage -> core)
    expect(valueChain(CORE_PATH, P5_A_PERIMETER_PATH)).toEqual([CORE_PATH, P5_A_PERIMETER_PATH]);
    expect(valueChain(REGISTRY, CORE_PATH)).toEqual([
      REGISTRY,
      `${E}gm-wait-custody.ts`,
      `${E}temporal/if6b-stage.ts`,
      CORE_PATH,
    ]);
    // 2. the judge reaches the registry (and the S3 kernel) by value, and the kernel reaches the registry back
    expect(valueChain(JUDGE, REGISTRY)).toEqual([JUDGE, P5_A_PRODUCER_PATH, REGISTRY]);
    expect(valueChain(JUDGE, KERNEL)).toEqual([JUDGE, P5_A_PRODUCER_PATH, KERNEL]);
    expect(valueChain(KERNEL, REGISTRY)).toEqual([KERNEL, REGISTRY]);
    // 3. so a perimeter -> judge value import would close core -> perimeter -> judge -> producer -> kernel -> registry -> ... -> core,
    //    and the kernel READS the registry's table at its own top level (so a registry-first load sees it undefined)
    expect(code(KERNEL)).toMatch(/^const DEFAULT_POPULATION_KINDS = ALL_FACT_KINDS\.filter\(/m);
    expect(code(KERNEL)).toMatch(/^const REGISTERED_KINDS\b[^\n]*= new Set\(ALL_FACT_KINDS\);$/m);
    expect(code(KERNEL)).toMatch(
      /^const REGISTERED_KIND_IDS\b[^\n]*= new Set\(ALL_FACT_KINDS\.map\(/m,
    );
    // 4. and the perimeter today has no value path to the judge, the producer, the kernel or the registry (the chain above is the reason)
    for (const target of [JUDGE, P5_A_PRODUCER_PATH, KERNEL, REGISTRY])
      expect(valueChain(P5_A_PERIMETER_PATH, target), target).toBeUndefined();
    // 5. the S3 kernel is held byte-identical to its base by the retained Package A custody (the lazy edit that would remove the cycle
    //    is therefore a separate, authorized change to S3 and to every pin that holds it)
    expect(text("tests/conformance/p5-a-source.test.ts")).toMatch(/leaves the S3 kernel/);
    // 6. the install seam is not reachable from outside the engine package: its exports map is the index only, and the index names none of it
    expect(JSON.parse(text("packages/engine/package.json")).exports).toEqual({
      ".": "./src/index.ts",
    });
    expect(code("packages/engine/src/index.ts")).not.toMatch(
      /installP5Q13OriginalJudge|judgeP5Q13Publication|p5-perimeter|p5-q13-admission/,
    );
    // 7. the install is the write-once, poisoning, fail-closed cell the behaviour tests exercise: no replacement path, no reset, no getter
    const perimeter = code(P5_A_PERIMETER_PATH);
    expect(perimeter).toMatch(/judgeState = "POISONED"/);
    expect(perimeter).toMatch(/P5_ORIGINAL_JUDGE_UNAVAILABLE/);
    expect(perimeter.match(/judgeState = "INSTALLED"/g)).toHaveLength(1);
    expect(perimeter).not.toMatch(/judgeState = "ABSENT"/);
    expect(perimeter).not.toMatch(
      /export (?:function|const|let) (?:reset|get|replace|clear)\w*Judge/i,
    );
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

  it("each declared reader of an earlier slice's dormant surface really names it, and no other production file does (a declared reader that does not name it fails here)", () => {
    const S3_KERNEL = "packages/engine/src/population/p5-q13-accounting.ts";
    const S3 =
      /p5-q13-accounting|deriveQ13Scope|deriveQ13Representation|verifyQ13Currentness|censusPopulationCarriers|Q13_POPULATION_CARRIER_ROLES|Q13Premises|Q13Declaration|Q13Withheld/;
    expect(files.filter((f) => S3.test(text(f))).sort()).toEqual(
      [S3_KERNEL, ...P5_S6_COMPOSERS, ...P5_A_S3_READERS].sort(),
    );
    const S6 =
      /p5-same-instant|checkQ13SameInstant|SameInstantInput|SameInstantRefusalCode|SameInstantRefusal|SameInstantWork|SameInstantHeld|SameInstantUnavailable|SameInstantWithheld|SameInstantResult/;
    expect(files.filter((f) => S6.test(text(f))).sort()).toEqual(
      [...P5_S6_COMPOSERS, ...P5_A_S6_READERS].sort(),
    );
    const S1 =
      /pickup[-_]release|PickupRelease|PICKUP_RELEASE|gip_workshop_pickup_release|workshop-pickup-release/;
    const S2 =
      /pickup[-_]occupancy|PickupOccupancy|PICKUP_OCCUPANCY|population_workshop_pickup_occupancy|p5-pickup-occupancy|PickupHandling|PICKUP_HANDLING/;
    for (const f of P5_A_PROFILE_READERS)
      expect(S1.test(text(f)) || S2.test(text(f)), f).toBe(true);
    // the commit directory names none of them (the perimeter speaks its own vocabulary, never the kernel's)
    for (const f of files.filter((f) => f.startsWith("packages/engine/src/commit/")))
      expect(S3.test(text(f)) || S6.test(text(f)), f).toBe(false);
  });

  it("S5 is reached INDIRECTLY: its predicate is named by its own module and by S6 only, and S6 is named by its own module and the P5 admission judge only (the chain: perimeter -> installed judge -> S6 -> S5)", () => {
    const S5 = /checkQ13ReceiptLineage|p5-receipt-lineage/;
    const S6_MODULE = "packages/engine/src/owners/p5-same-instant.ts";
    expect(files.filter((f) => S5.test(code(f))).sort()).toEqual(
      [RECEIPT_LINEAGE, S6_MODULE].sort(),
    );
    expect(files.filter((f) => /checkQ13SameInstant/.test(code(f))).sort()).toEqual(
      [S6_MODULE, P5_A_ADMISSION_PATH].sort(),
    );
    // S6 really calls S5 (so "S5 has no caller" would be false), and the judge really calls S6
    expect(code(S6_MODULE)).toMatch(/checkQ13ReceiptLineage\(\{/);
    expect(code(P5_A_ADMISSION_PATH)).toMatch(/checkQ13SameInstant\(\{/);
    // the judge itself reaches no S5 name directly
    expect(code(P5_A_ADMISSION_PATH)).not.toMatch(S5);
    // no touched header may claim S5 has no caller, is "not called", or is unimported while the chain above exists
    const headerOf = (f: string) =>
      text(f)
        .slice(0, text(f).indexOf("*/"))
        .replace(/\s*\n\s*\*\s*/g, " ")
        .replace(/\s+/g, " ");
    for (const f of [P5_A_ADMISSION_PATH, P5_A_PRODUCER_PATH])
      expect(headerOf(f), f).not.toMatch(
        /no caller|NOT called here|is not called|does not import it/,
      );
    const lineageHeader = headerOf(RECEIPT_LINEAGE);
    expect(lineageHeader).toContain("it is called by exactly one production module, S6");
    expect(lineageHeader).toContain("reached INDIRECTLY, through S6");
    expect(lineageHeader).not.toContain("it still has no caller outside tests");
    expect(lineageHeader).not.toContain("the Q13 producer admission does not import it");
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

/** the shortest chain of VALUE imports (type-only imports and exports are erased at run time) from one module to another, or undefined */
function valueChain(start: string, goal: string): string[] | undefined {
  const valueImportsOf = (path: string): string[] => {
    const source = ts.createSourceFile(path, text(path), ts.ScriptTarget.Latest, true);
    const out: string[] = [];
    for (const node of source.statements) {
      if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier)) {
        const clause = node.importClause;
        if (clause?.isTypeOnly) continue;
        const bindings = clause?.namedBindings;
        const named = bindings && ts.isNamedImports(bindings) ? bindings.elements : [];
        if (clause && !clause.name && named.length > 0 && named.every((e) => e.isTypeOnly))
          continue;
        out.push(node.moduleSpecifier.text);
      } else if (
        ts.isExportDeclaration(node) &&
        !node.isTypeOnly &&
        node.moduleSpecifier &&
        ts.isStringLiteralLike(node.moduleSpecifier)
      )
        out.push(node.moduleSpecifier.text);
    }
    return out.filter((s) => s.startsWith("."));
  };
  const previous = new Map<string, string>();
  const queue = [start];
  const seen = new Set(queue);
  while (queue.length > 0) {
    const from = queue.shift()!;
    if (from === goal) {
      const chain = [from];
      for (let at = from; previous.has(at);) {
        at = previous.get(at)!;
        chain.unshift(at);
      }
      return chain;
    }
    for (const spec of valueImportsOf(from)) {
      const to = relative(ROOT, join(ROOT, dirname(from), spec));
      if (seen.has(to) || !files.includes(to)) continue;
      seen.add(to);
      previous.set(to, from);
      queue.push(to);
    }
  }
  return undefined;
}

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

describe("P5 Package A modules are pure, keyless, clockless and journal-free", () => {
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

  it("none lists a store or walks the journal, and none iterates a cut's fact map itself: the one enumeration of the cut's facts is the S3 kernel's, reached only through its derivations", () => {
    for (const path of [P5_A_PERIMETER_PATH, P5_A_ADMISSION_PATH, P5_A_PRODUCER_PATH]) {
      const { calls } = surfaceOf(path);
      for (const c of ["listFacts", "getFact", "listEntries", "entries", "readJournal", "journal"])
        expect(calls.has(c), `${path}: ${c}`).toBe(false);
      // a cut's fact map is never iterated, listed or keyed in these modules (a local read map or a frozen record is not a fact map)
      expect(code(path), path).not.toMatch(
        /for\s*\(\s*const\s+\[[^\]]*\]\s+of\s+(?:\w+\.)*facts\b|\bfacts\s*\.\s*(?:values|keys|entries|forEach)\s*\(|\bfacts\b\s*\)\s*\]|\.\.\.\s*(?:\w+\.)*facts\b/,
      );
    }
    // the enumeration is stated for what it is, and no module claims there is none
    for (const path of [P5_A_ADMISSION_PATH, P5_A_PRODUCER_PATH])
      expect(text(path), path).toContain("ONE full enumeration of the facts");
    for (const path of [
      P5_A_PERIMETER_PATH,
      P5_A_ADMISSION_PATH,
      P5_A_PRODUCER_PATH,
      P5_A_LOADER_PATH,
    ])
      expect(text(path), path).not.toMatch(
        /\bno scan\b|nonscanning|never enumerates the (?:cut|view)/i,
      );
    // the derivations are the S3 kernel's own (the producer composes them; the perimeter and the admission segment do not import the kernel's values)
    expect(surfaceOf(P5_A_PRODUCER_PATH).calls.has("deriveQ13Scope")).toBe(true);
    expect(surfaceOf(P5_A_PRODUCER_PATH).calls.has("deriveQ13Representation")).toBe(true);
  });

  it("the producer reads only the store's exact state, its head and its two addressed lookups, and its only write is one commit of a group it built", () => {
    const { calls, specifiers, typeOnly } = surfaceOf(P5_A_PRODUCER_PATH);
    expect(specifiers).toEqual(
      [
        "../commit/campaign-core.ts",
        "../hash.ts",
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

  it("the perimeter imports only the contracts' types, the hash, the rule predicate, the rejection vocabulary and the core's types, and never constructs or copies the core's evidence", () => {
    const { specifiers, typeOnly } = surfaceOf(P5_A_PERIMETER_PATH);
    expect(specifiers).toEqual(
      [
        "../hash.ts",
        "../owners/p5-q13-rule.ts",
        "../owners/rejection.ts",
        "./campaign-core.ts",
        "@immortalis/contracts",
      ].sort(),
    );
    // type-only from the core: no cycle through the core, no value the core could be told about. The contracts supply only the two PURE slot-key
    // builders (the slots are derived, never supplied) and types; the perimeter imports no owner module that reaches the core (the judge installs
    // itself, write-once, from its own module — a direct import would be a runtime import cycle through the owner registry)
    expect(typeOnly.has("./campaign-core.ts")).toBe(true);
    expect(code(P5_A_PERIMETER_PATH)).toMatch(
      /import \{\s*popPcRepresentationKey,\s*popWorkforceScopeKey,\s*type CommitGroup,?\s*\} from "@immortalis\/contracts";/,
    );
    expect(code(P5_A_PERIMETER_PATH)).not.toMatch(
      /p5-q13-admission|p5-q13-producer|population\/|registry/,
    );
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
    // a loaded profile is never turned into an adoption here: the loader defines no table, imports no admission and only re-exports the perimeter's
    expect(code(P5_A_LOADER_PATH)).not.toMatch(/Object\.freeze\(\[\]\)/);
    expect(surfaceOf(P5_A_LOADER_PATH).specifiers).not.toContain("./admission.ts");
    expect(code(P5_A_LOADER_PATH)).toMatch(
      /export\s*\{[^}]*P5_ADOPTION_TABLE[^}]*\}\s*from\s*"\.\.\/commit\/p5-perimeter\.ts"/,
    );
  });

  it("the admission segment and the producer name no host, endpoint, stage, provider or capability", () => {
    for (const path of [P5_A_ADMISSION_PATH, P5_A_PRODUCER_PATH, P5_A_PERIMETER_PATH])
      expect(code(path), path).not.toMatch(
        /\b(?:prompt|player_view|client|operator|endpoint|http|stage|provider|capability)\b/i,
      );
  });
});
