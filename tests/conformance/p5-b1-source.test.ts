import { TRUST_GM_2_CATALOGUE } from "../support/trust-gm-2-scoped-deltas.ts";
import {
  TRUST_GM_MANIFESTS,
  TRUST_GM_SOURCE_PATHS,
  TRUST_GM_TEST_PATHS,
} from "../support/trust-gm-1-scoped-deltas.ts";
import {
  GATHER_OTHERS_1_MANIFEST,
  GATHER_OTHERS_1_SOURCE_PATHS,
  GATHER_OTHERS_1_TEST_PATHS,
} from "../support/gather-others-1-scoped-deltas.ts";
import {
  GATHER_DESTINATION_A_MANIFEST,
  GATHER_DESTINATION_A_SOURCE_PATHS,
  GATHER_DESTINATION_A_TEST_PATHS,
} from "../support/gather-destination-a-scoped-deltas.ts";
import {
  ARRIVE_LOOK_1_MANIFEST,
  ARRIVE_LOOK_1_SOURCE_PATHS,
  ARRIVE_LOOK_1_TEST_PATHS,
} from "../support/arrive-look-1-scoped-deltas.ts";
import {
  E_O1A_MANIFEST,
  E_O1A_SOURCE_PATHS,
  E_O1A_TEST_PATHS,
} from "../support/e-o1a-scoped-deltas.ts";
import { CI_1_TEST_PATHS } from "../support/ci-1-scoped-deltas.ts";
import {
  S1_C_MANIFEST,
  S1_C_SOURCE_PATHS,
  S1_C_TEST_PATHS,
} from "../support/s1-c-scoped-deltas.ts";
import {
  FORCE_1A_MANIFEST,
  FORCE_1A_SOURCE_PATHS,
  FORCE_1A_TEST_PATHS,
} from "../support/force-1a-scoped-deltas.ts";
import {
  FORCE_2A_MANIFEST,
  FORCE_2A_SOURCE_PATHS,
  FORCE_2A_TEST_PATHS,
} from "../support/force-2a-scoped-deltas.ts";
import {
  FORCE_2B_MANIFEST,
  FORCE_2B_SOURCE_PATHS,
  FORCE_2B_TEST_PATHS,
} from "../support/force-2b-scoped-deltas.ts";
import {
  S1_B_MANIFEST,
  S1_B_SOURCE_PATHS,
  S1_B_TEST_PATHS,
} from "../support/s1-b-scoped-deltas.ts";
import {
  S1_W_MANIFEST,
  S1_W_SOURCE_PATHS,
  S1_W_TEST_PATHS,
} from "../support/s1-w-scoped-deltas.ts";
import {
  beforeTActA3A2Over,
  T_ACT2_A3_A2_MANIFEST,
  T_ACT2_A3_A2_SOURCE_PATHS,
  T_ACT2_A3_A2_TEST_PATHS,
} from "../support/t-act2-a3-a2-scoped-deltas.ts";
import {
  T_ACT2_A1_MANIFEST,
  T_ACT2_A1_SOURCE_PATHS,
  T_ACT2_A1_TEST_PATHS,
} from "../support/t-act2-a1-scoped-deltas.ts";
import {
  T_ACT2_R1_SOURCE_PATHS,
  T_ACT2_R1_TEST_PATHS,
  T_ACT2_R1_MANIFEST,
} from "../support/t-act2-r1-scoped-deltas.ts";
import {
  SET_1_RELAY_BASE,
  SET_1_RELAY_MANIFEST,
  SET_1_RELAY_SOURCE_PATHS,
  SET_1_RELAY_TEST_PATHS,
  beforeSet1Relay,
  set1RelayPredecessorSpecDigest,
} from "../support/set-1-relay-scoped-deltas.ts";
import {
  CIVIC_P0_MANIFEST,
  CIVIC_P0_SOURCE_PATHS,
  CIVIC_P0_TEST_PATHS,
} from "../support/act-civic-p0-scoped-deltas.ts";
// P5 Package B1 (conformance half) — the original release message, its default-deny authenticator, the additive V2 retained archive and the
// manual key initializer add no adoption, no activation, no key and no host surface, and their source custody is exactly their declared
// scope. Behaviour is judged in tests/unit/p5-b1-release-message.test.ts and tests/integration/p5-b1-*.test.ts; the static perimeter in
// tests/security/p5-b1-static-boundary.test.ts. MECHANISM ONLY (T1): nothing here claims T2/T3, phase clearance, adoption or authority.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  WorkshopReleaseIssueMessageSchema,
  WorkshopReleaseRevokeMessageSchema,
} from "@immortalis/contracts";
import {
  GM_WAIT_CATALOGUE_CURRENT_SHA256,
  GM_WAIT_CATALOGUE_RETAINED_SHA256,
} from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { P5_ADOPTION_TABLE } from "../../packages/engine/src/owners/p5-profile.ts";
import {
  P5_B1_ARCHIVE_PATH,
  P5_B1_AUTH_PATH,
  P5_B1_BASE,
  P5_B1_CATALOGUE,
  P5_B1_CHANGED_SOURCE_PATHS,
  P5_B1_GENERATOR_PATH,
  P5_B1_INIT_BIN_PATH,
  P5_B1_INITIALIZER_PATH,
  P5_B1_MANIFEST,
  P5_B1_MESSAGE_PATH,
  P5_B1_NEW_SOURCE_PATHS,
  P5_B1_NEW_TEST_PATHS,
  P5_B1_PACKAGE_PATHS,
  P5_B1_PREVIOUS_CATALOGUE,
  P5_B1_RETAINED_TEST_PATHS,
} from "../support/p5-b1-scoped-deltas.ts";
import {
  E_O1B_MANIFEST,
  E_O1B_SOURCE_PATHS,
  E_O1B_TEST_PATHS,
} from "../support/e-o1b-scoped-deltas.ts";
import {
  E_O2_MANIFEST,
  E_O2_SOURCE_PATHS,
  E_O2_TEST_PATHS,
} from "../support/e-o2-scoped-deltas.ts";
import {
  V2_LANDING_MANIFEST,
  V2_LANDING_SOURCE_PATHS,
  V2_LANDING_NEW_TEST_PATHS,
} from "../support/v2-landing-scoped-deltas.ts";
import { P1_MANIFEST, P1_SOURCE_PATHS, P1_TEST_PATHS } from "../support/p1-scoped-deltas.ts";
import {
  FORCE_2C_MANIFEST,
  FORCE_2C_SOURCE_PATHS,
  FORCE_2C_TEST_PATHS,
} from "../support/force-2c-scoped-deltas.ts";
import {
  OFFICE_1_MANIFEST,
  OFFICE_1_SOURCE_PATHS,
  OFFICE_1_TEST_PATHS,
} from "../support/office-1-scoped-deltas.ts";
import { A5T_MANIFEST, A5T_SOURCE_PATHS, A5T_TEST_PATHS } from "../support/a5t-scoped-deltas.ts";
import {
  WAIT_CHAT_1_MANIFEST,
  WAIT_CHAT_1_SOURCE_PATHS,
  WAIT_CHAT_1_TEST_PATHS,
} from "../support/wait-chat-1-scoped-deltas.ts";
import {
  COLLECTION_ONE_MANIFEST,
  COLLECTION_ONE_SOURCE_PATHS,
  COLLECTION_ONE_TEST_PATHS,
} from "../support/collection-one-scoped-deltas.ts";
import {
  ARRIVE_CHAT_1_MANIFEST,
  ARRIVE_CHAT_1_SOURCE_PATHS,
  ARRIVE_CHAT_1_TEST_PATHS,
} from "../support/arrive-chat-1-scoped-deltas.ts";
import {
  AUDIT_FIX_1_MANIFEST,
  AUDIT_FIX_1_SOURCE_PATHS,
  AUDIT_FIX_1_TEST_PATHS,
} from "../support/audit-fix-1-scoped-deltas.ts";
import { HOST_1A_SOURCE_PATHS, HOST_1A_TEST_PATHS } from "../support/host-1a-scoped-deltas.ts";
import {
  OFFICE_2A_MANIFEST,
  OFFICE_2A_SOURCE_PATHS,
  OFFICE_2A_TEST_PATHS,
} from "../support/office-2a-scoped-deltas.ts";
import {
  AUDIT_FIX_2_MANIFEST,
  AUDIT_FIX_2_SOURCE_PATHS,
  AUDIT_FIX_2_TEST_PATHS,
} from "../support/audit-fix-2-scoped-deltas.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: ROOT, maxBuffer: 16 * 1024 * 1024 });
const paths = (out: Buffer) => out.toString("utf8").split("\n").filter(Boolean);
const directory = "packages/engine/gm-wait-catalogue/manifests";
const manifest = (digest: string) =>
  JSON.parse(readFileSync(join(ROOT, directory, `${digest}.json`), "utf8"));
/** a module's header comment with its comment wrapping removed, so a claim cannot hide in a line break */
const header = (path: string) => {
  const src = read(path);
  return src
    .slice(src.indexOf("/**"), src.indexOf("*/"))
    .replace(/\s*\n\s*\*\s*/g, " ")
    .replace(/\s+/g, " ");
};
const lines = (out: Buffer) => out.toString("utf8").split("\n");
const added = (file: string) =>
  lines(git("diff", "--unified=0", P5_B1_BASE, "--", file)).filter(
    (l) => l.startsWith("+") && !l.startsWith("+++"),
  );
const removed = (file: string) =>
  lines(git("diff", "--unified=0", P5_B1_BASE, "--", file)).filter(
    (l) => l.startsWith("-") && !l.startsWith("---"),
  );

describe("P5 Package B1 scoped source custody", () => {
  it("accounts for the exact shipped scope: production paths only, and no spec, workflow, host, protocol or package manifest edit", () => {
    const roots = ["apps", "packages", "spec", "tools", ".github", ".dockerignore"];
    const actual = new Set([
      ...paths(git("-c", "core.fileMode=false", "diff", "--name-only", P5_B1_BASE, "--", ...roots)),
      ...paths(git("ls-files", "--others", "--exclude-standard", "--", ...roots)),
    ]);
    expect([...actual].sort()).toEqual(
      [
        ...new Set([
          ...P5_B1_PACKAGE_PATHS,
          ...SET_1_RELAY_SOURCE_PATHS,
          ...CIVIC_P0_SOURCE_PATHS,
          ...T_ACT2_R1_SOURCE_PATHS,
          ...T_ACT2_A1_SOURCE_PATHS,
          ...S1_W_SOURCE_PATHS,
          ...T_ACT2_A3_A2_SOURCE_PATHS,
          ...S1_B_SOURCE_PATHS,
          ...S1_C_SOURCE_PATHS,
          ...E_O1A_SOURCE_PATHS,
          ...E_O1B_SOURCE_PATHS,
          ...E_O2_SOURCE_PATHS,
          ...FORCE_1A_SOURCE_PATHS,
          ...V2_LANDING_SOURCE_PATHS,
          ...FORCE_2A_SOURCE_PATHS,
          ...P1_SOURCE_PATHS,
          ...FORCE_2B_SOURCE_PATHS,
          ...OFFICE_1_SOURCE_PATHS,
          ...FORCE_2C_SOURCE_PATHS,
          ...A5T_SOURCE_PATHS,
          ...WAIT_CHAT_1_SOURCE_PATHS,
          ...COLLECTION_ONE_SOURCE_PATHS,
          ...ARRIVE_CHAT_1_SOURCE_PATHS,
          ...AUDIT_FIX_1_SOURCE_PATHS,
          ...HOST_1A_SOURCE_PATHS,
          ...OFFICE_2A_SOURCE_PATHS,
          ...AUDIT_FIX_2_SOURCE_PATHS,
          ...ARRIVE_LOOK_1_SOURCE_PATHS,
          ...GATHER_DESTINATION_A_SOURCE_PATHS,
          ...GATHER_OTHERS_1_SOURCE_PATHS,
          ...TRUST_GM_SOURCE_PATHS,
        ]),
      ].sort(),
    );
    const b1Paths = paths(git("diff", "--name-only", P5_B1_BASE, SET_1_RELAY_BASE, "--", ...roots));
    expect(b1Paths.sort()).toEqual([...P5_B1_PACKAGE_PATHS].sort());
    // every declared changed path exists at the base; every declared new path is absent there
    for (const path of P5_B1_CHANGED_SOURCE_PATHS)
      expect(() => git("cat-file", "-e", `${P5_B1_BASE}:${path}`), path).not.toThrow();
    for (const path of P5_B1_NEW_SOURCE_PATHS)
      expect(() => git("cat-file", "-e", `${P5_B1_BASE}:${path}`), path).toThrow();
    // nothing under apps/ or the protocol moved; the operator gained exactly the two isolated initializer files and no manifest edit
    expect(b1Paths.filter((p) => /^(?:apps\/|packages\/(?:protocol|testkit)\/)/.test(p))).toEqual(
      [],
    );
    expect(b1Paths.filter((p) => p.startsWith("packages/operator/")).sort()).toEqual(
      [P5_B1_INITIALIZER_PATH, P5_B1_INIT_BIN_PATH].sort(),
    );
    expect([...actual].filter((p) => p.endsWith("package.json"))).toEqual([]);
    // the root manifests, lockfile and workspace definition are untouched (no dependency, script or bin was added)
    expect(
      paths(
        git(
          "-c",
          "core.fileMode=false",
          "diff",
          "--name-only",
          P5_B1_BASE,
          "--",
          "package.json",
          "pnpm-lock.yaml",
          "pnpm-workspace.yaml",
          "tsconfig.json",
          "vitest.config.ts",
        ),
      ),
    ).toEqual([]);
  });

  it("edits no test but the declared retained ones: every other existing test is byte-identical to the base", () => {
    const actual = new Set([
      ...paths(git("-c", "core.fileMode=false", "diff", "--name-only", P5_B1_BASE, "--", "tests")),
      ...paths(git("ls-files", "--others", "--exclude-standard", "--", "tests")),
    ]);
    expect([...actual].sort()).toEqual(
      [
        ...new Set([
          ...P5_B1_RETAINED_TEST_PATHS,
          ...P5_B1_NEW_TEST_PATHS,
          ...SET_1_RELAY_TEST_PATHS,
          ...CIVIC_P0_TEST_PATHS,
          ...T_ACT2_R1_TEST_PATHS,
          ...T_ACT2_A1_TEST_PATHS,
          ...S1_W_TEST_PATHS,
          ...T_ACT2_A3_A2_TEST_PATHS,
          ...S1_B_TEST_PATHS,
          ...S1_C_TEST_PATHS,
          ...E_O1A_TEST_PATHS,
          ...E_O1B_TEST_PATHS,
          ...E_O2_TEST_PATHS,
          ...CI_1_TEST_PATHS,
          ...FORCE_1A_TEST_PATHS,
          ...V2_LANDING_NEW_TEST_PATHS,
          ...FORCE_2A_TEST_PATHS,
          ...P1_TEST_PATHS,
          ...FORCE_2B_TEST_PATHS,
          ...OFFICE_1_TEST_PATHS,
          ...FORCE_2C_TEST_PATHS,
          ...A5T_TEST_PATHS,
          ...WAIT_CHAT_1_TEST_PATHS,
          ...COLLECTION_ONE_TEST_PATHS,
          ...ARRIVE_CHAT_1_TEST_PATHS,
          ...AUDIT_FIX_1_TEST_PATHS,
          ...HOST_1A_TEST_PATHS,
          ...OFFICE_2A_TEST_PATHS,
          ...AUDIT_FIX_2_TEST_PATHS,
          ...ARRIVE_LOOK_1_TEST_PATHS,
          ...GATHER_DESTINATION_A_TEST_PATHS,
          ...GATHER_OTHERS_1_TEST_PATHS,
          ...TRUST_GM_TEST_PATHS,
        ]),
      ].sort(),
    );
    for (const path of P5_B1_RETAINED_TEST_PATHS)
      expect(git("cat-file", "-e", `${P5_B1_BASE}:${path}`), path).toBeDefined();
    for (const path of P5_B1_NEW_TEST_PATHS)
      expect(() => git("cat-file", "-e", `${P5_B1_BASE}:${path}`), path).toThrow();
  });

  it("preserves the spec lock (no edit, no byte), the generated spec identity and the spec checker byte for byte", () => {
    for (const file of [
      "spec/f027/spec-lock.json",
      "packages/contracts/src/spec-identity.ts",
      "tools/check-spec.ts",
    ])
      expect(beforeSet1Relay(file), file).toEqual(git("show", `${P5_B1_BASE}:${file}`));
    expect(
      git("rev-parse", `${SET_1_RELAY_BASE}:spec/f027/spec-lock.json`).toString("utf8").trim(),
    ).toBe(git("rev-parse", `${P5_B1_BASE}:spec/f027/spec-lock.json`).toString("utf8").trim());
    expect(set1RelayPredecessorSpecDigest()).toBe(
      createHash("sha256").update(beforeSet1Relay("spec/f027/spec-lock.json")).digest("hex"),
    );
  });

  it("leaves every earlier surface byte-identical to the base: the five-purpose authenticator, the dormant S0 to S2 surfaces, the profile loader, the perimeter and the runner", () => {
    for (const file of [
      // the five-purpose production authenticator and the Workshop owner: no key, signer, purpose or adoption is touched
      "packages/engine/src/owners/workshop/production-auth.ts",
      "packages/engine/src/owners/workshop/source.ts",
      "packages/engine/src/owners/workshop/admission.ts",
      "packages/engine/src/owners/workshop/notice-publication.ts",
      "packages/engine/src/owners/workshop/lane-x.ts",
      // the dormant S0, S1 and S2 surfaces and their contracts (the S1 release guards are NOT loosened: only reader lists were extended)
      "packages/engine/src/owners/pickup-possession.ts",
      "packages/engine/src/owners/pickup-release.ts",
      "packages/engine/src/owners/pickup-occupancy.ts",
      "packages/contracts/src/workshop-pickup-possession.ts",
      "packages/contracts/src/workshop-pickup-release.ts",
      "packages/contracts/src/workshop-pickup-occupancy.ts",
      // Package A's loader, perimeter, producer and admission: the adoption table, lookup and verifier issuance are unchanged
      "packages/engine/src/owners/p5-profile.ts",
      "packages/engine/src/commit/p5-perimeter.ts",
      "packages/engine/src/owners/p5-q13-producer.ts",
      "packages/engine/src/owners/p5-q13-admission.ts",
      "packages/contracts/src/workshop-p5-profile.ts",
      // the host's own runner and every package index: nothing is exported or wired
      "packages/operator/src/initial-runner.ts",
      "packages/engine/src/index.ts",
      "packages/operator/src/index.ts",
      "packages/protocol/src/index.ts",
      // the commit core and persistence: no release writer, stage or capability
      "packages/engine/src/commit/campaign-core.ts",
      "packages/engine/src/owners/registry.ts",
      "packages/engine/src/owners/extension.ts",
      "packages/engine/src/owners/admission.ts",
      "packages/engine/src/persistence/checkpoint-package.ts",
      "packages/engine/src/persistence/store.ts",
      "packages/engine/src/world/integrity.ts",
      "packages/engine/src/hash.ts",
    ])
      expect(beforeTActA3A2Over(beforeSet1Relay)(file), file).toEqual(
        git("show", `${P5_B1_BASE}:${file}`),
      );
  }, 60_000); // one `git show` per file: a loaded runner must not turn the default 5 s into a false failure

  it("the adoption table is still EMPTY and frozen, and adds no allowlist entry", () => {
    expect(P5_ADOPTION_TABLE).toEqual([]);
    expect(Object.isFrozen(P5_ADOPTION_TABLE)).toBe(true);
    expect(read("packages/engine/src/commit/p5-perimeter.ts")).toMatch(
      /export const P5_ADOPTION_TABLE: readonly P5AdoptionRow\[\] = Object\.freeze\(\[\]\);/,
    );
  });

  it("edits the shared files only at their declared seams: each is a pure addition and no existing line is removed or reworded", () => {
    // V1 of the retained archive is untouched: nothing is removed, so every V1 byte of semantics, format and read path is exactly as it was
    expect(removed(P5_B1_ARCHIVE_PATH)).toEqual([]);
    expect(removed("packages/contracts/src/index.ts")).toEqual([]);
    expect(added("packages/contracts/src/index.ts")).toEqual([
      // ACT-1B / CIVIC-1A P0: the one additive export of the civic contracts (the later slice's declared seam)
      '+export * from "./civic-p0.ts";',
      // OFFICE-1: the one additive export of the office act and record contracts (the later slice's declared seam)
      '+export * from "./gip-office-change.ts";',
      // FORCE-1a: the two additive exports of the commitment register and the formation (the later slice's declared seam)
      '+export * from "./population-commitment.ts";',
      '+export * from "./military.ts";',
      // FORCE-2a: the one additive export of the loss records (the later slice's declared seam)
      '+export * from "./military-loss.ts";',
      // FORCE-2b: the two additive exports of the capture and custody records (the later slice's declared seam)
      '+export * from "./military-capture.ts";',
      '+export * from "./person-custody.ts";',
      // E-O1b: the one additive export of the setup acquisition contract (the later slice's declared seam)
      '+export * from "./setup-acquisition.ts";',
      // E-O2: the one additive export of the setup recognition contract (the later slice's declared seam)
      '+export * from "./setup-recognition.ts";',
      // T-ACT2 A3→A2: the one additive export of the author-qualified corridor interval (the later slice's declared seam)
      '+export * from "./world-corridor-interval.ts";',
      '+export * from "./workshop-release-message.ts";',
    ]);
    // the generator gains exactly one additive root and nothing else
    expect(removed(P5_B1_GENERATOR_PATH)).toEqual([]);
    expect(added(P5_B1_GENERATOR_PATH)).toEqual(['+  "packages/engine/host-storage",']);
    // the V1 body is verbatim: every base line is still there, in order (a pure insertion keeps the base as a subsequence)
    const base = lines(git("show", `${P5_B1_BASE}:${P5_B1_ARCHIVE_PATH}`));
    const now = lines(Buffer.from(read(P5_B1_ARCHIVE_PATH)));
    let at = 0;
    for (const line of base) {
      at = now.indexOf(line, at);
      expect(at, line).toBeGreaterThanOrEqual(0);
      at += 1;
    }
    // V1's public functions keep their signatures
    expect(read(P5_B1_ARCHIVE_PATH)).toMatch(
      /export async function publishWorkshopArchive\(\s*directory: string,\s*source: readonly Original\[\],/,
    );
    expect(read(P5_B1_ARCHIVE_PATH)).toMatch(
      /export async function openWorkshopArchive\(\s*directory: string,\s*expectedSha256: string,/,
    );
  });

  it("states what each new module is not, in its own header (no adoption, no authority, no key, no activation, no phase claim)", () => {
    const message = header(P5_B1_MESSAGE_PATH);
    expect(message).toMatch(/What it is NOT: not an authentication/);
    expect(message).toMatch(/not a current authority, an applicability, an admission/);
    expect(message).toMatch(/nothing here is a fact kind, a release state or a writer/);
    const auth = header(P5_B1_AUTH_PATH);
    expect(auth).toMatch(/DEFAULT-DENY/);
    expect(auth).toMatch(/T1 MECHANISM ONLY/);
    expect(auth).toMatch(/NOT current authority/);
    expect(auth).toMatch(/writes, registers and wires nothing/);
    expect(auth).toMatch(/EMPTY table/);
    const init = header(P5_B1_INITIALIZER_PATH);
    expect(init).toMatch(/MECHANISM ONLY/);
    expect(init).toMatch(/BY HAND/);
    expect(init).toMatch(/fabricates no attestation/);
    expect(init).toMatch(/reuses no existing GM, C54, notice, revocation, player or referee key/);
    expect(init).toMatch(/never run at startup/);
    expect(read(P5_B1_INIT_BIN_PATH)).toMatch(/MANUAL OPERATOR COMMAND/);
    expect(read(P5_B1_INIT_BIN_PATH)).toMatch(/registered in no package\.json/);
  });

  it("the signed payload carries no self-hash and no receipt of its own future commit (the digest is derived from the exact retained bytes)", () => {
    for (const schema of [WorkshopReleaseIssueMessageSchema, WorkshopReleaseRevokeMessageSchema]) {
      const keys = Object.keys(schema.shape);
      for (const forbidden of [
        "message_sha256",
        "source_receipt",
        "digest",
        "signature",
        "receipt",
      ])
        expect(keys, forbidden).not.toContain(forbidden);
    }
    expect(header(P5_B1_MESSAGE_PATH)).toMatch(
      /Deliberately absent \(no circularity, nothing fabricated\): the message's own digest/,
    );
  });
});

describe("P5 Package B1 catalogue chain", () => {
  it("rotates the census once: every manifest the base retained is byte-identical, and exactly one is added", () => {
    const archived = paths(git("ls-tree", "-r", "--name-only", P5_B1_BASE, "--", directory));
    expect(
      paths(git("diff", "--name-only", "--diff-filter=DMRT", P5_B1_BASE, "--", directory)),
    ).toEqual([]);
    expect(
      readdirSync(join(ROOT, directory))
        .map((name) => `${directory}/${name}`)
        .filter((path) => !archived.includes(path))
        .sort(),
    ).toEqual(
      [
        P5_B1_MANIFEST,
        SET_1_RELAY_MANIFEST,
        CIVIC_P0_MANIFEST,
        T_ACT2_R1_MANIFEST,
        T_ACT2_A1_MANIFEST,
        S1_W_MANIFEST,
        T_ACT2_A3_A2_MANIFEST,
        S1_B_MANIFEST,
        S1_C_MANIFEST,
        E_O1A_MANIFEST,
        E_O1B_MANIFEST,
        E_O2_MANIFEST,
        FORCE_1A_MANIFEST,
        V2_LANDING_MANIFEST,
        FORCE_2A_MANIFEST,
        P1_MANIFEST,
        FORCE_2B_MANIFEST,
        OFFICE_1_MANIFEST,
        FORCE_2C_MANIFEST,
        A5T_MANIFEST,
        WAIT_CHAT_1_MANIFEST,
        COLLECTION_ONE_MANIFEST,
        ARRIVE_CHAT_1_MANIFEST,
        AUDIT_FIX_1_MANIFEST,
        OFFICE_2A_MANIFEST,
        AUDIT_FIX_2_MANIFEST,
        ARRIVE_LOOK_1_MANIFEST,
        GATHER_DESTINATION_A_MANIFEST,
        GATHER_OTHERS_1_MANIFEST,
        ...TRUST_GM_MANIFESTS,
      ].sort(),
    );
    expect(archived).toContain(`${directory}/${P5_B1_PREVIOUS_CATALOGUE}.json`);
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(TRUST_GM_2_CATALOGUE);
  });

  it("chains the catalogue after Package A's: the previous identity is the pointer at the base, and both stay retained", () => {
    expect(
      git("show", `${P5_B1_BASE}:packages/engine/src/gm-wait-catalogue-current.ts`).toString(
        "utf8",
      ),
    ).toMatch(new RegExp(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\\s*"${P5_B1_PREVIOUS_CATALOGUE}"`));
    expect(P5_B1_CATALOGUE).not.toBe(P5_B1_PREVIOUS_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(P5_B1_PREVIOUS_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(P5_B1_CATALOGUE);
  });
});

describe("P5 Package B1 census: no kind, provider, stage, route or site; one additive AST root; the source fingerprints", () => {
  const before = manifest(P5_B1_PREVIOUS_CATALOGUE);
  const after = manifest(P5_B1_CATALOGUE);

  it("registers no kind, rule, source, provider, stage, site, route or trigger: only the source policy's files and the AST roots moved", () => {
    expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
    for (const part of Object.keys(before).filter((k) => !["policy", "scope"].includes(k)))
      expect(after[part], part).toEqual(before[part]);
    const { source_policy: _a, ...restBefore } = before.policy;
    const { source_policy: _b, ...restAfter } = after.policy;
    void _a;
    void _b;
    expect(restAfter).toEqual(restBefore);
    // the source policy itself differs only in its file fingerprints
    const { files: _c, ...sourceBefore } = before.policy.source_policy;
    const { files: _d, ...sourceAfter } = after.policy.source_policy;
    void _c;
    void _d;
    expect(sourceAfter).toEqual(sourceBefore);
    // the scope differs only by the one narrow, additive AST root, and the census counts did not move (the archive adds no declaration)
    expect(after.scope.ast_roots).toEqual(
      [...before.scope.ast_roots, "packages/engine/host-storage"].sort(),
    );
    const { ast_roots: _e, ...scopeBefore } = before.scope;
    const { ast_roots: _f, ...scopeAfter } = after.scope;
    void _e;
    void _f;
    expect(scopeAfter).toEqual(scopeBefore);
  });

  it("changes the source fingerprints only of the declared files: five new, one moved, none removed", () => {
    type Fingerprint = { path: string; sha256: string };
    const files = (m: typeof after) => m.policy.source_policy.files as Fingerprint[];
    const [was, now] = [
      new Map(files(before).map((f) => [f.path, f.sha256])),
      new Map(files(after).map((f) => [f.path, f.sha256])),
    ];
    const addedPaths = [...now.keys()].filter((p) => !was.has(p)).sort();
    const moved = [...was]
      .filter(([p, h]) => now.has(p) && now.get(p) !== h)
      .map(([p]) => p)
      .sort();
    expect([...was.keys()].filter((p) => !now.has(p))).toEqual([]);
    expect(addedPaths).toEqual(
      [
        P5_B1_MESSAGE_PATH,
        P5_B1_AUTH_PATH,
        P5_B1_ARCHIVE_PATH,
        P5_B1_INITIALIZER_PATH,
        P5_B1_INIT_BIN_PATH,
      ].sort(),
    );
    expect(moved).toEqual(["packages/contracts/src/index.ts"]);
    // the catalogue binds the archive's code identity: it is a fingerprint in the source policy, and the policy's own digest names it
    expect(now.get(P5_B1_ARCHIVE_PATH)).toMatch(/^[0-9a-f]{64}$/);
    // whether each is CURRENT is what `gen-gm-wait-catalogue.ts --check` proves, and the retained census tests run it
  });
});
