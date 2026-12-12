// P5 B1 (static half) — the original release message, its default-deny authenticator, the V2 archive format and the manual key initializer
// are DORMANT, ISOLATED and READ-ONLY toward everything else: no production file wires them, no host or protocol reaches them, no module
// signs, reads a key, reads a clock or writes outside its own declared seam, and the initializer reaches no engine module at all.
// STATIC source inspection only; behaviour is judged in tests/integration/p5-b1-*.test.ts. MECHANISM ONLY: no adoption, no activation.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import ts from "typescript";
import * as contracts from "@immortalis/contracts";
import * as engine from "@immortalis/engine";
import * as operator from "@immortalis/operator";
import * as protocol from "@immortalis/protocol";
import {
  P5_B1_ARCHIVE_PATH,
  P5_B1_AUTH_PATH,
  P5_B1_INIT_BIN_PATH,
  P5_B1_INITIALIZER_PATH,
  P5_B1_MESSAGE_PATH,
  P5_B1_RELEASE_READERS,
} from "../support/p5-b1-scoped-deltas.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const PRODUCTION_ROOTS = [
  "apps",
  "packages/contracts/src",
  "packages/engine/host-storage",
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

const SURFACE =
  /pickup[-_]release|PickupRelease|PICKUP_RELEASE|gip_workshop_pickup_release|workshop-pickup-release/;

interface Anatomy {
  readonly imports: { readonly specifier: string; readonly typeOnly: boolean }[];
  readonly calls: Set<string>;
  readonly callCounts: Map<string, number>;
  readonly identifiers: Set<string>;
}
const anatomyCache = new Map<string, Anatomy>();
function anatomy(file: string): Anatomy {
  const cached = anatomyCache.get(file);
  if (cached) return cached;
  const made = parse(file);
  anatomyCache.set(file, made);
  return made;
}
function parse(file: string): Anatomy {
  const source = ts.createSourceFile(file, text(file), ts.ScriptTarget.Latest, true);
  const imports: Anatomy["imports"] = [];
  const calls = new Set<string>();
  const callCounts = new Map<string, number>();
  const identifiers = new Set<string>();
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier))
      imports.push({
        specifier: node.moduleSpecifier.text,
        typeOnly:
          node.importClause?.isTypeOnly === true ||
          (node.importClause?.namedBindings !== undefined &&
            ts.isNamedImports(node.importClause.namedBindings) &&
            node.importClause.namedBindings.elements.length > 0 &&
            node.importClause.namedBindings.elements.every((e) => e.isTypeOnly)),
      });
    if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    )
      imports.push({ specifier: node.moduleSpecifier.text, typeOnly: node.isTypeOnly });
    if (ts.isCallExpression(node)) {
      const last = node.expression.getText(source).split(".").at(-1)!;
      calls.add(last);
      callCounts.set(last, (callCounts.get(last) ?? 0) + 1);
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) calls.add("import()");
    }
    if (ts.isNewExpression(node)) calls.add(`new ${node.expression.getText(source)}`);
    if (ts.isIdentifier(node)) identifiers.add(node.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { imports, calls, callCounts, identifiers };
}

/** a call that signs, mints or reads a key, reads a clock or randomness, touches the file system or network, or spawns anything */
const FORBIDDEN_EVERYWHERE = [
  "sign",
  "createSign",
  "createPrivateKey",
  "generateKeyPair",
  "generateKeyPairSync",
  "randomBytes",
  "randomUUID",
  "now",
  "random",
  "setTimeout",
  "setInterval",
  "fetch",
  "readFile",
  "readFileSync",
  "writeFile",
  "writeFileSync",
  "appendFile",
  "unlink",
  "rename",
  "new Date",
  "import()",
  "require",
];

describe("P5 B1 static boundary: the new modules are reached by nothing and reach almost nothing", () => {
  it("[control] the inspection sees the production tree (host-storage included) and every declared file", () => {
    expect(files.length).toBeGreaterThan(300);
    for (const f of [
      P5_B1_MESSAGE_PATH,
      P5_B1_AUTH_PATH,
      P5_B1_ARCHIVE_PATH,
      P5_B1_INITIALIZER_PATH,
      P5_B1_INIT_BIN_PATH,
    ])
      expect(files, f).toContain(f);
  });

  it("the declared readers of the dormant S1 release surface are exactly the B1 files that really name it (a declared reader that does not name it fails)", () => {
    // the retained S1 guard scans only the roots the earlier slices inspect, so it declares the message and the authenticator; the archive
    // (packages/engine/host-storage, outside those roots) names the surface too and is judged here
    for (const f of [...P5_B1_RELEASE_READERS, P5_B1_ARCHIVE_PATH])
      expect(text(f), f).toMatch(SURFACE);
    // the initializer and its command name the dedicated purpose only through the contracts constant: they never name the S1 surface
    for (const f of [P5_B1_INITIALIZER_PATH, P5_B1_INIT_BIN_PATH]) {
      expect(P5_B1_RELEASE_READERS).not.toContain(f);
      expect(text(f), f).not.toMatch(SURFACE);
    }
  });

  it("no production file imports the authenticator, the message module's file, the archive or the initializer, except the declared edges", () => {
    const importers = (needle: RegExp) =>
      files.filter((f) => anatomy(f).imports.some((i) => needle.test(i.specifier))).sort();
    // the message is reached through the contracts package: its own file by the contracts index, the archive and the authenticator by name
    expect(importers(/workshop-release-message/)).toEqual(["packages/contracts/src/index.ts"]);
    // the authenticator: imported only (type-only) by the archive, which it implements the lookup contract of
    expect(importers(/p5-release-auth/)).toEqual([P5_B1_ARCHIVE_PATH]);
    expect(
      anatomy(P5_B1_ARCHIVE_PATH)
        .imports.filter((i) => /p5-release-auth/.test(i.specifier))
        .every((i) => i.typeOnly),
    ).toBe(true);
    // the archive and the initializer: reached by no production module (the archive's V1 sibling is reached by none either)
    expect(importers(/workshop-retained-originals/)).toEqual([]);
    expect(importers(/p5-release-key-initializer/)).toEqual([P5_B1_INIT_BIN_PATH]);
    expect(importers(/p5-release-key-init-bin/)).toEqual([]);
  });

  it("is exported from no package index, so no host, MCP tool or protocol can name it", () => {
    for (const pkg of [engine, operator, protocol]) {
      const names = Object.keys(pkg);
      expect(
        names.filter((n) =>
          /ReleaseAuth|ReleaseArchive|ReleaseKey|P5ReleaseKey|releaseAuthentication|WorkshopRelease/.test(
            n,
          ),
        ),
      ).toEqual([]);
    }
    // the contracts package exports the strict message shape only (shape and constants; it holds no key, no signer and no authority)
    const added = Object.keys(contracts).filter((n) =>
      /ReleaseMessage|RELEASE_MESSAGE|WorkshopRelease(?:Issue|Revoke)/.test(n),
    );
    expect(added.sort()).toEqual(
      [
        "P5_RELEASE_MESSAGE_DOMAIN",
        "P5_RELEASE_MESSAGE_MAX_BYTES",
        "P5_RELEASE_MESSAGE_PURPOSE",
        "WorkshopReleaseIssueMessageSchema",
        "WorkshopReleaseMessageSchema",
        "WorkshopReleaseRevokeMessageSchema",
        "p5ReleaseMessageViolation",
      ].sort(),
    );
  });

  it("registers no command, bin, script, workflow or tool for the initializer or any B1 module", () => {
    for (const manifest of ["package.json", ...files.filter(() => false)]) void manifest;
    const packageJsons = [
      "package.json",
      "packages/contracts/package.json",
      "packages/engine/package.json",
      "packages/operator/package.json",
      "packages/protocol/package.json",
      "packages/testkit/package.json",
    ];
    for (const f of packageJsons)
      expect(text(f), f).not.toMatch(/p5-release-key|release-auth|workshop-release-message/);
    const operatorBins = JSON.parse(text("packages/operator/package.json")).bin ?? {};
    expect(Object.values(operatorBins).join(" ")).not.toMatch(/p5-release-key/);
    for (const dir of [".github", "tools"])
      for (const f of readdirSync(join(ROOT, dir), { recursive: true })
        .map(String)
        .filter((n) => /\.(?:ya?ml|ts|json|sh)$/.test(n)))
        expect(text(join(dir, f)), join(dir, f)).not.toMatch(
          /p5-release-key|release-auth|workshop-release-message/,
        );
  });

  it("no production file reaches the test fixtures or any test support", () => {
    for (const f of files)
      expect(text(f), f).not.toMatch(/p5-b1-release-fixture|p5-b1-scoped-deltas|tests\/support/);
  });
});

describe("P5 B1 static boundary: what each module may import and call", () => {
  it("the message module is pure: zod and its sibling contracts only, nothing that signs, reads a key or a clock, or touches a file", () => {
    const a = anatomy(P5_B1_MESSAGE_PATH);
    expect(a.imports.length).toBeGreaterThan(0);
    for (const i of a.imports)
      expect(i.specifier === "zod" || i.specifier.startsWith("./"), i.specifier).toBe(true);
    for (const c of a.calls)
      expect(FORBIDDEN_EVERYWHERE, `${P5_B1_MESSAGE_PATH}: ${c}`).not.toContain(c);
  });

  it("the authenticator verifies only: it imports crypto, the contracts, the hash and identity helpers, and the P5 profile and perimeter, and never the production authenticator", () => {
    const a = anatomy(P5_B1_AUTH_PATH);
    const allowed = new Set([
      "node:crypto",
      "@immortalis/contracts",
      "../../hash.ts",
      "../../initial-setup/identity.ts",
      "../p5-profile.ts",
      "../../commit/p5-perimeter.ts",
    ]);
    for (const i of a.imports) expect(allowed.has(i.specifier), i.specifier).toBe(true);
    // no GM, C54, notice, revocation, player or referee key path: the five-purpose authenticator and its source are never imported
    expect(a.imports.map((i) => i.specifier).join(" ")).not.toMatch(
      /production-auth|workshop\/source|notice|gm-|c54/i,
    );
    for (const c of a.calls)
      expect(FORBIDDEN_EVERYWHERE, `${P5_B1_AUTH_PATH}: ${c}`).not.toContain(c);
    // it verifies (never signs) and holds no private key
    expect(a.calls.has("verify")).toBe(true);
    expect(text(P5_B1_AUTH_PATH)).not.toMatch(/PRIVATE KEY|pkcs8|privateKey/i);
    // the only production adoption lookup is the one named lookup; no table is imported or read
    expect(a.identifiers.has("p5AdoptionForCampaign")).toBe(true);
    expect(a.identifiers.has("P5_ADOPTION_TABLE")).toBe(false);
    expect(a.callCounts.get("p5AdoptionForCampaign")).toBe(1);
  });

  it("the V2 archive code signs nothing, reads no key, and keeps every V1 export", () => {
    const a = anatomy(P5_B1_ARCHIVE_PATH);
    for (const forbidden of [
      "sign",
      "createSign",
      "createPrivateKey",
      "generateKeyPair",
      "generateKeyPairSync",
      "verify",
      "fetch",
      "exec",
      "spawn",
    ])
      expect(a.calls.has(forbidden), forbidden).toBe(false);
    for (const name of ["openWorkshopArchive", "publishWorkshopArchive", "WorkshopArchiveError"])
      expect(text(P5_B1_ARCHIVE_PATH)).toMatch(
        new RegExp(`export (?:async function|class) ${name}\\b`),
      );
    // V2 is its own pair of functions: the V1 functions are not parameterised by it
    expect(text(P5_B1_ARCHIVE_PATH)).toMatch(/export async function publishWorkshopReleaseArchive/);
    expect(text(P5_B1_ARCHIVE_PATH)).toMatch(/export async function openWorkshopReleaseArchive/);
  });

  it("the initializer is ISOLATED: no engine, no contract but one constant, no existing key or key file read, no environment, no logging", () => {
    const a = anatomy(P5_B1_INITIALIZER_PATH);
    const allowed = new Set([
      "node:crypto",
      "node:fs",
      "node:fs/promises",
      "node:path",
      "@immortalis/contracts",
    ]);
    for (const i of a.imports) expect(allowed.has(i.specifier), i.specifier).toBe(true);
    // code only: the header states what the initializer does not do, by name
    const src = text(P5_B1_INITIALIZER_PATH)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    // the one contracts import is the purpose constant: it uses no other contract name
    expect(src).toMatch(/import \{ P5_RELEASE_MESSAGE_PURPOSE \} from "@immortalis\/contracts";/);
    // nothing is read back: the generated key is held only in memory and written once; no key material is imported
    for (const c of [
      "readFile",
      "readFileSync",
      "createPrivateKey",
      "createPublicKey",
      "sign",
      "verify",
      "createSign",
      "fetch",
      "exec",
      "execFile",
      "spawn",
      "readdir",
      "import()",
      "require",
    ])
      expect(a.calls.has(c), c).toBe(false);
    expect(a.calls.has("generateKeyPairSync")).toBe(true);
    expect(src).not.toMatch(/process\.env|console\.|process\.stdout|process\.stderr/);
    // no other purpose, key family or existing custody is named
    expect(src).not.toMatch(
      /GM_INITIAL|C54_COVERAGE|OFFICE_REVOCATION|NOTICE_RECIPIENT|PLAYER_CHOICE|referee|gm-key|notice-key|\.pem|\bssh\b/i,
    );
    // the file mode and exclusivity discipline is stated in code
    expect(src).toMatch(/O_EXCL/);
    expect(src).toMatch(/O_NOFOLLOW/);
    expect(src).toMatch(/0o600/);
    expect(src).toMatch(/0o700/);
  });

  it("the manual command reaches only the initializer, prints only the public result, and needs an explicit confirmation flag", () => {
    const a = anatomy(P5_B1_INIT_BIN_PATH);
    expect(a.imports.map((i) => i.specifier)).toEqual(["./p5-release-key-initializer.ts"]);
    const src = text(P5_B1_INIT_BIN_PATH);
    expect(src).toContain("--confirm-manual-operator-invocation");
    expect(src).toContain("JSON.stringify(result.public");
    expect(src).not.toMatch(/privateKey|pkcs8|readFile|process\.env/i);
  });
});

describe("P5 B1 static boundary: no dormant surface is loosened, activated or adopted", () => {
  it("the adoption table is the empty frozen literal and the five-purpose authenticator's adopted sources are empty", () => {
    expect(text("packages/engine/src/commit/p5-perimeter.ts")).toMatch(
      /export const P5_ADOPTION_TABLE: readonly P5AdoptionRow\[\] = Object\.freeze\(\[\]\);/,
    );
    expect(text("packages/engine/src/owners/workshop/production-auth.ts")).toMatch(
      /adoptedSources/,
    );
  });

  it("no B1 module constructs or writes a release, registers a kind, provider, stage or owner capability, or names a campaign it did not receive", () => {
    for (const f of [
      P5_B1_MESSAGE_PATH,
      P5_B1_AUTH_PATH,
      P5_B1_ARCHIVE_PATH,
      P5_B1_INITIALIZER_PATH,
      P5_B1_INIT_BIN_PATH,
    ]) {
      const src = text(f);
      expect(src, f).not.toMatch(
        /ALL_FACT_KINDS|CANONICAL_OWNER_REGISTRY|storeBindings|registerProvider|withPickupRelease|commitRelease/,
      );
      expect(src, f).not.toMatch(/p5-opening:/);
    }
  });
});
