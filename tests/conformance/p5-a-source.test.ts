import { TRUST_GM_2_CATALOGUE } from "../support/trust-gm-2-scoped-deltas.ts";
import {
  TRUST_GM_MANIFESTS,
  TRUST_GM_SOURCE_PATHS,
  TRUST_GM_TEST_PATHS,
} from "../support/trust-gm-1-scoped-deltas.ts";
import {
  beforeGatherOthersOver,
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
  FORCE_1A_MANIFEST,
  FORCE_1A_SOURCE_PATHS,
  FORCE_1A_TEST_PATHS,
  beforeForce1aOver,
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
  T_ACT2_A3_A2_MANIFEST,
  T_ACT2_A3_A2_SOURCE_PATHS,
  T_ACT2_A3_A2_TEST_PATHS,
  beforeTActA3A2Over,
} from "../support/t-act2-a3-a2-scoped-deltas.ts";
import {
  beforeTActA1Over,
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
  beforeSet1RelayOrP5B1,
  set1RelayPredecessorSpecDigest,
} from "../support/set-1-relay-scoped-deltas.ts";
import {
  CIVIC_P0_MANIFEST,
  CIVIC_P0_SOURCE_PATHS,
  CIVIC_P0_TEST_PATHS,
} from "../support/act-civic-p0-scoped-deltas.ts";
// P5 Package A (conformance half) — the strict successor profile source and the original Q13 Population producer pair add no adoption,
// no activation, no key and no host surface, state what they are not, and their source custody is exactly their declared scope.
// Behaviour is judged in tests/integration/p5-q13-producer.test.ts and tests/unit/p5-profile-loader.test.ts; the static perimeter in
// tests/security/p5-a-static-boundary.test.ts. MECHANISM ONLY: nothing here claims T2/T3, phase clearance, adoption or authority.
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as engine from "@immortalis/engine";
import { popPcRepresentationKey, popWorkforceScopeKey } from "@immortalis/contracts";
import {
  GM_WAIT_CATALOGUE_CURRENT_SHA256,
  GM_WAIT_CATALOGUE_RETAINED_SHA256,
} from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  P5_ADOPTION_TABLE,
  p5AdoptionForCampaign,
} from "../../packages/engine/src/owners/p5-profile.ts";
import {
  carryP5Q13Verifier,
  issueP5Q13Verifier,
  p5AdoptedBindingFor,
  p5Q13VerifierOf,
  withP5Q13Verifier,
  type P5Q13Binding,
} from "../../packages/engine/src/commit/p5-perimeter.ts";
import { p5FixtureBinding } from "../support/p5-q13-producer-fixture.ts";
import {
  P5_A_ADMISSION_PATH,
  P5_A_BASE,
  P5_A_FIRST_BASE,
  P5_A_CATALOGUE,
  P5_A_CHANGED_SOURCE_PATHS,
  P5_A_LOADER_PATH,
  P5_A_MANIFEST,
  P5_A_NEW_SOURCE_PATHS,
  P5_A_NEW_TEST_PATHS,
  P5_A_PACKAGE_PATHS,
  P5_A_PERIMETER_PATH,
  P5_A_PREVIOUS_CATALOGUE,
  P5_A_PRODUCER_PATH,
  P5_A_RETAINED_TEST_PATHS,
  P5_A_RULE_PATH,
  P5_A_S3_KERNEL_BASE_BLOB,
  P5_A_S3_KERNEL_PATH,
  P5_A_SCHEMA_PATH,
  beforeP5A,
  p5AS3KernelSuccessor,
} from "../support/p5-a-scoped-deltas.ts";
import {
  P5_B1_MANIFEST,
  P5_B1_NEW_TEST_PATHS,
  P5_B1_PACKAGE_PATHS,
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
/** a module's header comment with its comment wrapping removed, so a claim cannot hide in a line break */
const header = (path: string) => {
  const src = read(path);
  return src
    .slice(src.indexOf("/**"), src.indexOf("*/"))
    .replace(/\s*\n\s*\*\s*/g, " ")
    .replace(/\s+/g, " ");
};

describe("Package A adds no adoption, activation, key or host surface", () => {
  it("the adoption table is EMPTY and frozen: no profile is adopted, so no campaign identity resolves to a row or to an admission", () => {
    expect(P5_ADOPTION_TABLE).toEqual([]);
    expect(Object.isFrozen(P5_ADOPTION_TABLE)).toBe(true);
    for (const id of [
      "p5-opening:workshop-opening-p5-glassbell-v1:" + "0".repeat(64),
      "p5-opening:",
      "fixture:p5-q13:disposable-opening-1",
      "anything",
    ]) {
      expect(p5AdoptionForCampaign(id), id).toBeUndefined();
      expect(p5AdoptedBindingFor(id), id).toBeUndefined();
      expect(engine.p5AdoptedAdmissionFor(id), id).toBeUndefined();
    }
    // and the only way to a row is a row someone adds to the source: the source holds exactly the empty frozen literal
    expect(read(P5_A_PERIMETER_PATH)).toMatch(
      /export const P5_ADOPTION_TABLE: readonly P5AdoptionRow\[\] = Object\.freeze\(\[\]\);/,
    );
  });

  it("the public engine surface gains exactly the fixture builder and the id-only adopted lookup of admission.ts, and no other Package A name", () => {
    const names = Object.keys(engine);
    expect(names).toContain("fixtureP5Q13Admission");
    expect(names).toContain("p5AdoptedAdmissionFor");
    expect(names).not.toContain("p5Q13AdoptedAdmission");
    // none of the modules Package A adds is reachable from the engine package
    expect(
      names.filter((n) =>
        /P5_Q13|P5Q13|p5Q13|P5Perimeter|p5Perimeter|loadP5|P5_ADOPT|p5Adopt/.test(n),
      ),
    ).toEqual(["fixtureP5Q13Admission", "p5AdoptedAdmissionFor"].sort());
  });

  it("A1: no function takes a row, a table or a binding from a caller and yields production trust (the lookups take an identity ALONE)", () => {
    // the id-only lookups have exactly one parameter: there is no table, row or binding parameter to override
    expect(engine.p5AdoptedAdmissionFor.length).toBe(1);
    expect(p5AdoptionForCampaign.length).toBe(1);
    expect(p5AdoptedBindingFor.length).toBe(1);
    // an injected row or table is simply ignored (no parameter reads it): a hand-made "adopted" row changes nothing
    const fakeRow = {
      profile_id: "workshop-opening-p5-glassbell-v1",
      raw_sha256: "a".repeat(64),
      author: "x",
      source: "x",
      signer_key_id: "b".repeat(64),
      pc_id: "pc-p5-workshop-visitor",
      locality: { world_id: "w", locus_id: "l" },
      ledger_slot: "population/x/ledger",
      bounded_unit_ids: ["u"],
      declaration_statement: "s",
      later_phase_keys: [],
    };
    const id = `p5-opening:${fakeRow.profile_id}:${fakeRow.raw_sha256}`;
    const lookups = [
      engine.p5AdoptedAdmissionFor,
      p5AdoptionForCampaign,
      p5AdoptedBindingFor,
    ] as unknown as ((...args: unknown[]) => unknown)[];
    for (const lookup of lookups) {
      expect(lookup(id, [fakeRow]), lookup.name).toBeUndefined();
      expect(lookup(id, fakeRow), lookup.name).toBeUndefined();
    }
    // the frozen table cannot be added to, and a copy of it is not the table
    expect(() => (P5_ADOPTION_TABLE as unknown as unknown[]).push(fakeRow)).toThrow();
    expect(P5_ADOPTION_TABLE).toHaveLength(0);
  });

  it("A1: a verifier is issued only for the table's own row (fake p5-opening identity, fake row, altered digest or premises) or for a verified fixture envelope", () => {
    const fixture = p5FixtureBinding();
    const asAdopted = (over: Partial<P5Q13Binding>): P5Q13Binding => ({
      ...fixture,
      campaign_id: "p5-opening:workshop-opening-p5-glassbell-v1:" + "c".repeat(64),
      ...over,
    });
    const { fixture_envelope: _drop, ...bare } = fixture;
    void _drop;
    for (const binding of [
      // a fake adopted identity, with a fixture envelope and without one
      asAdopted({}),
      { ...asAdopted({}), fixture_envelope: undefined } as unknown as P5Q13Binding,
      { ...bare, campaign_id: "p5-opening:x:" + "0".repeat(64) },
      // a fixture identity with no envelope, an altered digest, altered premises, a foreign envelope
      { ...bare },
      { ...fixture, profile_sha256: "1".repeat(64) },
      { ...fixture, premises: { ...fixture.premises, pc_id: "pc-other" } },
      { ...fixture, declaration: { statement: "another statement" } },
      { ...fixture, later_phase_keys: [] },
      { ...fixture, campaign_id: "fixture:p5-q13:another-opening" },
      // no P5-bound identity at all
      { ...fixture, campaign_id: "campaign-1" },
    ] as P5Q13Binding[])
      expect(() => issueP5Q13Verifier(binding), JSON.stringify(binding.campaign_id)).toThrow();
    // the labelled fixture envelope itself verifies, and it is never an adopted trust
    const issued = issueP5Q13Verifier(fixture);
    expect(issued.origin).toBe("FIXTURE_NONCANONICAL");
    expect(issued.campaign_id).toBe(fixture.campaign_id);
  });

  it("A1: a marker attaches only for a verifier the perimeter issued, and a copied marker brings nothing to another identity", () => {
    const issuedFixture = issueP5Q13Verifier(p5FixtureBinding());
    const hand = {
      campaign_id: "p5-opening:workshop-opening-p5-glassbell-v1:" + "d".repeat(64),
      origin: "ADOPTED_ROW",
      input_sha256: "e".repeat(64),
      scope_key: "k1",
      representation_key: "k2",
      binding: issuedFixture.binding,
    } as const;
    expect(() => withP5Q13Verifier({}, hand)).toThrow(/issued/);
    expect(() => withP5Q13Verifier({}, { ...issuedFixture })).toThrow(/issued/);
    // an issued fixture verifier attaches to a fixture composition, and is carried only as itself
    const verifier = issueP5Q13Verifier(p5FixtureBinding());
    const attached = withP5Q13Verifier({}, verifier);
    expect(p5Q13VerifierOf(attached)).toBe(verifier);
    expect(p5Q13VerifierOf(carryP5Q13Verifier(attached, {}))).toBe(verifier);
    expect(p5Q13VerifierOf(carryP5Q13Verifier({}, {}))).toBeUndefined();
    // a hand-written marker property is not the marker
    expect(
      p5Q13VerifierOf({ [Symbol("P5 Q13 original-population verifier")]: verifier }),
    ).toBeUndefined();
    expect(p5Q13VerifierOf(Object.assign({}, attached))).toBeUndefined();
    // a verifier is the binding's own: an issued verifier of another identity cannot be made by naming one
    expect(() =>
      issueP5Q13Verifier({ ...p5FixtureBinding(), campaign_id: "p5-opening:y:" + "0".repeat(64) }),
    ).toThrow();
  });

  it("A1 residual: issuance takes ONE input (the binding) and derives everything else — no judge, slot, origin or id can be injected, through a second argument or through the binding", () => {
    expect(issueP5Q13Verifier.length).toBe(1);
    const fixture = p5FixtureBinding();
    const honest = issueP5Q13Verifier(fixture);
    // the verifier is a closed, frozen object of exactly its own explicit fields: there is no `judge` field to supply or to find
    expect(Object.keys(honest).sort()).toEqual(
      [
        "binding",
        "campaign_id",
        "input_sha256",
        "origin",
        "representation_key",
        "scope_key",
      ].sort(),
    );
    expect(Object.isFrozen(honest)).toBe(true);
    expect(Object.isFrozen(honest.binding)).toBe(true);
    expect(Object.isFrozen(honest.binding.premises)).toBe(true);
    expect(Object.isFrozen(honest.binding.later_phase_keys)).toBe(true);
    expect(honest.origin).toBe("FIXTURE_NONCANONICAL");
    expect(honest.scope_key).toBe(
      popWorkforceScopeKey(fixture.premises.locality.world_id, fixture.premises.locality.locus_id),
    );
    expect(honest.representation_key).toBe(popPcRepresentationKey(fixture.premises.pc_id));

    // (1) a SECOND ARGUMENT — an always-allow judge, changed slots, another origin or id, the old `parts` — is not read at all
    const alwaysAllow = () => null;
    const injectedArgs = {
      judge: alwaysAllow,
      scope_key: "population/injected/scope",
      representation_key: "population/injected/representation",
      origin: "ADOPTED_ROW",
      campaign_id: "p5-opening:workshop-opening-p5-glassbell-v1:" + "9".repeat(64),
      input_sha256: "8".repeat(64),
      binding: { ...fixture, campaign_id: "fixture:p5-q13:another-opening" },
    };
    const viaSecondArgument = (
      issueP5Q13Verifier as unknown as (
        a: unknown,
        b: unknown,
      ) => ReturnType<typeof issueP5Q13Verifier>
    )(fixture, injectedArgs);
    expect(viaSecondArgument.scope_key).toBe(honest.scope_key);
    expect(viaSecondArgument.representation_key).toBe(honest.representation_key);
    expect(viaSecondArgument.origin).toBe("FIXTURE_NONCANONICAL");
    expect(viaSecondArgument.campaign_id).toBe(fixture.campaign_id);
    expect(viaSecondArgument.input_sha256).toBe(honest.input_sha256);
    expect(viaSecondArgument.binding).toEqual(honest.binding);
    expect("judge" in viaSecondArgument).toBe(false);

    // (2) EXTRA PROPERTIES on the binding itself (a judge, slots, an origin, an id, a digest, a symbol) make it unissuable — nothing is spread
    const extras: Record<string, unknown> = {
      judge: alwaysAllow,
      scope_key: injectedArgs.scope_key,
      representation_key: injectedArgs.representation_key,
      origin: "ADOPTED_ROW",
      id: "p5-opening:x",
      input_sha256: "7".repeat(64),
      verifier: honest,
    };
    for (const [key, value] of Object.entries(extras))
      expect(
        () => issueP5Q13Verifier({ ...fixture, [key]: value } as unknown as P5Q13Binding),
        key,
      ).toThrow(/six|refused/);
    expect(() =>
      issueP5Q13Verifier({
        ...fixture,
        [Symbol("origin")]: "ADOPTED_ROW",
      } as unknown as P5Q13Binding),
    ).toThrow(/refused/);
    // an inherited (prototype) judge or origin is never read either: only the six own fields are
    const inherited = Object.assign(
      Object.create({ judge: alwaysAllow, origin: "ADOPTED_ROW" }),
      fixture,
    );
    const viaPrototype = issueP5Q13Verifier(inherited as P5Q13Binding);
    expect("judge" in viaPrototype).toBe(false);
    expect(viaPrototype.origin).toBe("FIXTURE_NONCANONICAL");
    // a getter-bearing binding is read ONCE into the snapshot: it cannot show one value to the check and another to the judge
    let reads = 0;
    const flipping = {
      ...fixture,
      get profile_sha256() {
        reads += 1;
        return reads === 1 ? fixture.profile_sha256 : "6".repeat(64);
      },
    } as unknown as P5Q13Binding;
    const flipped = issueP5Q13Verifier(flipping);
    expect(reads).toBe(1);
    expect(flipped.binding.profile_sha256).toBe(fixture.profile_sha256);
    expect(flipped.input_sha256).toBe(honest.input_sha256);

    // (3) the binding is SNAPSHOTTED: a caller's later change to its own object changes nothing in the issued verifier
    const mine = structuredClone(fixture);
    const mineVerifier = issueP5Q13Verifier(mine);
    const before = JSON.stringify(mineVerifier.binding);
    (mine.premises as { pc_id: string }).pc_id = "pc-changed-later";
    (mine.later_phase_keys as string[]).push("economy/request/changed-later");
    (mine.declaration as { statement: string }).statement = "changed later";
    expect(JSON.stringify(mineVerifier.binding)).toBe(before);
    expect(mineVerifier.binding).not.toBe(mine);
    expect(() => {
      (mineVerifier.binding.premises as { pc_id: string }).pc_id = "pc-tampered";
    }).toThrow();
    expect(() => {
      (mineVerifier as unknown as { scope_key: string }).scope_key = "x";
    }).toThrow();
  });

  it("A1 final, under the REAL Node ESM loader (a binding read before initialisation is a ReferenceError there): every entry order of the perimeter's module graph loads and exports no installer, except the commit core as the first import, which fails exactly as it does at the pre-Package-A base", async () => {
    const E = join(ROOT, "packages/engine/src");
    const files = {
      registry: join(E, "owners/registry.ts"),
      core: join(E, "commit/campaign-core.ts"),
      admission: join(E, "owners/admission.ts"),
      perimeter: join(E, "commit/p5-perimeter.ts"),
      judge: join(E, "owners/p5-q13-admission.ts"),
      producer: join(E, "owners/p5-q13-producer.ts"),
      kernel: join(E, "population/p5-q13-accounting.ts"),
      index: join(E, "index.ts"),
    } as const;
    const program = (order: readonly string[]) =>
      [
        `const files = ${JSON.stringify(files)};`,
        `const { pathToFileURL } = await import("node:url");`,
        `const loaded = {};`,
        `for (const name of ${JSON.stringify(order)}) loaded[name] = await import(pathToFileURL(files[name]).href);`,
        `const perimeter = await import(pathToFileURL(files.perimeter).href);`,
        `const judge = await import(pathToFileURL(files.judge).href);`,
        `process.stdout.write(JSON.stringify({ perimeter: Object.keys(perimeter).sort(), judge: Object.keys(judge).sort() }));`,
      ].join("\n");
    const run = (order: readonly string[]) =>
      new Promise<{ code: number | null; out: string; err: string }>((resolve) =>
        execFile(
          process.execPath,
          [
            "--disable-warning=ExperimentalWarning",
            "--experimental-strip-types",
            "--input-type=module",
            "-e",
            program(order),
          ],
          { cwd: ROOT, timeout: 120_000 },
          (error, out, err) =>
            resolve({ code: error ? ((error as { code?: number }).code ?? 1) : 0, out, err }),
        ),
      );
    const orders = [
      ["registry"],
      ["admission"],
      ["perimeter"],
      ["judge"],
      ["producer"],
      ["kernel"],
      ["index"],
      ["registry", "perimeter"],
      ["perimeter", "registry", "admission"],
      ["admission", "judge", "core"],
    ];
    const results = await Promise.all([...orders, ["core"]].map((o) => run(o)));
    for (const [i, order] of orders.entries()) {
      const r = results[i]!;
      expect(r.code, `${order.join(" -> ")}-first: ${r.err.slice(0, 400)}`).toBe(0);
      const exported = JSON.parse(r.out) as { perimeter: string[]; judge: string[] };
      expect(
        exported.perimeter.filter((k) => /install|judge|replace/i.test(k)),
        order.join(),
      ).toEqual([]);
      // the judge's module exports its verdict and its identity segments, and nothing that installs, registers or replaces anything
      expect(exported.judge, order.join()).toEqual(
        [
          "P5_Q13_CHECKPOINT_SEGMENT",
          "P5_Q13_HISTORY_SEGMENT",
          "judgeP5Q13Publication",
          "p5Q13CheckpointSegment",
          "p5Q13HistorySegment",
          "q13InputOfBinding",
        ].sort(),
      );
    }
    // the commit core as the FIRST import is not an entry order of this build, and was not before Package A: the registry <-> GM-wait
    // custody cycle reads GM_WAIT_CUSTODY_RULE before it is initialised (the same ReferenceError at registry.ts, with the base's own files);
    // Package A neither causes nor changes it, and never appears in its trace
    const coreFirst = results.at(-1)!;
    if (coreFirst.code !== 0) {
      expect(coreFirst.err).toMatch(/Cannot access 'GM_WAIT_CUSTODY_RULE' before initialization/);
      expect(coreFirst.err).not.toMatch(/p5-|Q13|perimeter/i);
    }
  }, 180_000);

  it("states what each new module is not, in its own header (no adoption, no authority, no key, no clock, no scan, no phase claim)", () => {
    const claims: Record<string, string[]> = {
      [P5_A_RULE_PATH]: [
        "a source citation and nothing else",
        "It writes, admits and authorizes nothing",
        "with the adoption table empty (the production state) no campaign qualifies and every citation is refused",
        "DISTINCT from the CPAA publishers' citations",
      ],
      [P5_A_PERIMETER_PATH]: [
        "mandatory campaign-binding perimeter",
        "Nothing a group supplies activates it",
        "Fail closed, never a generic fallback",
        "the ONE trust root of who may be bound to it",
        "bound only through the frozen `P5_ADOPTION_TABLE` (exported to be read, never to be extended",
        "No function here, and none anywhere, takes a row, a table or a binding from a caller",
        "Every other group of every other campaign returns null here at once: non-P5 histories and semantics are unchanged",
      ],
      [P5_A_ADMISSION_PATH]: [
        "exact original-publication judge",
        "nothing a group carries is trusted",
        "nothing here treats UNAVAILABLE, a group, a host flag or a synthetic proof as permission",
        "an ADOPTED binding is refused EVERY write",
        "production writes stay refused until the later authenticated opening supplies it",
        "a FIXTURE binding (a labelled, noncanonical, verified fixture envelope) is judged CONDITIONALLY",
        "never a claim about any original opening",
      ],
      [P5_A_LOADER_PATH]: [
        "EMPTY adoption table",
        "It reads no clock, no store and no network, creates no key and writes nothing",
        "it never accepts the original E or either exchange draft",
        "it never adopts anything",
        "it never makes up a premise",
      ],
      [P5_A_SCHEMA_PATH]: [
        "a dedicated installed identity",
        "no profile is installed, adopted or active",
        "nothing here signs, authenticates, creates a key, opens a campaign or releases anything",
      ],
    };
    for (const [path, list] of Object.entries(claims))
      for (const claim of list) expect(header(path), `${path}: ${claim}`).toContain(claim);
    // the producer states its own limits too
    expect(read(P5_A_PRODUCER_PATH)).toContain("nothing here is adopted, activated or reachable");
    expect(read(P5_A_PRODUCER_PATH)).toContain("UNKNOWN writes nothing");
  });
});

// ---------------------------------------------------------------------------------------------
// Scoped source custody: what Package A shipped, and what it did not touch (the pattern of tests/conformance/p5-s6-source.test.ts).
// ---------------------------------------------------------------------------------------------
const git = (...args: string[]) => execFileSync("git", args, { maxBuffer: 16 * 1024 * 1024 });
const paths = (out: Buffer) => out.toString("utf8").split("\n").filter(Boolean);
const directory = "packages/engine/gm-wait-catalogue/manifests";
const manifest = (digest: string) =>
  JSON.parse(readFileSync(`${directory}/${digest}.json`, "utf8"));

describe("P5 Package A scoped source custody", () => {
  it("accounts for the exact shipped scope: production paths only, no spec, tool, workflow, generator, host, operator or protocol edit", () => {
    const roots = ["apps", "packages", "spec", "tools", ".github", ".dockerignore"];
    const actual = new Set([
      ...paths(git("-c", "core.fileMode=false", "diff", "--name-only", P5_A_BASE, "--", ...roots)),
      ...paths(git("ls-files", "--others", "--exclude-standard", "--", ...roots)),
    ]);
    // Package A's own scope, plus the later P5 Package B1's declared paths (tests/support/p5-b1-scoped-deltas.ts): any other path still fails
    expect([...actual].sort()).toEqual(
      [
        ...new Set([
          ...P5_A_PACKAGE_PATHS,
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
    for (const path of [
      P5_A_PERIMETER_PATH,
      P5_A_ADMISSION_PATH,
      P5_A_PRODUCER_PATH,
      P5_A_RULE_PATH,
      P5_A_LOADER_PATH,
      P5_A_SCHEMA_PATH,
    ])
      expect(actual.has(path), path).toBe(true);
    // every declared changed path exists at the base (Package A edits it); every declared new path is absent there
    for (const path of P5_A_CHANGED_SOURCE_PATHS)
      expect(() => git("cat-file", "-e", `${P5_A_BASE}:${path}`), path).not.toThrow();
    for (const path of P5_A_NEW_SOURCE_PATHS)
      expect(() => git("cat-file", "-e", `${P5_A_BASE}:${path}`), path).toThrow();
    // nothing under apps/, the operator or the protocol moved (the later P5 Package B1 adds exactly its two declared operator files, the
    // manual key initializer and its command: tests/support/p5-b1-scoped-deltas.ts, judged in tests/conformance/p5-b1-source.test.ts)
    expect(
      [...actual]
        .filter((p) => /^(?:apps\/|packages\/(?:operator|protocol|testkit)\/)/.test(p))
        .filter(
          (p) =>
            !P5_B1_PACKAGE_PATHS.includes(p) &&
            !SET_1_RELAY_SOURCE_PATHS.includes(p) &&
            !CIVIC_P0_SOURCE_PATHS.includes(p) &&
            !T_ACT2_R1_SOURCE_PATHS.includes(p) &&
            !S1_W_SOURCE_PATHS.includes(p) &&
            !T_ACT2_A3_A2_SOURCE_PATHS.includes(p) &&
            !S1_B_SOURCE_PATHS.includes(p) &&
            !S1_C_SOURCE_PATHS.includes(p) &&
            !E_O1A_SOURCE_PATHS.includes(p) &&
            !E_O1B_SOURCE_PATHS.includes(p) &&
            !E_O2_SOURCE_PATHS.includes(p) &&
            !FORCE_1A_SOURCE_PATHS.includes(p) &&
            !V2_LANDING_SOURCE_PATHS.includes(p) &&
            !FORCE_2A_SOURCE_PATHS.includes(p) &&
            !P1_SOURCE_PATHS.includes(p) &&
            !FORCE_2B_SOURCE_PATHS.includes(p) &&
            !OFFICE_1_SOURCE_PATHS.includes(p) &&
            !FORCE_2C_SOURCE_PATHS.includes(p) &&
            !A5T_SOURCE_PATHS.includes(p) &&
            !WAIT_CHAT_1_SOURCE_PATHS.includes(p) &&
            !COLLECTION_ONE_SOURCE_PATHS.includes(p) &&
            !ARRIVE_CHAT_1_SOURCE_PATHS.includes(p) &&
            !AUDIT_FIX_1_SOURCE_PATHS.includes(p) &&
            !HOST_1A_SOURCE_PATHS.includes(p) &&
            !OFFICE_2A_SOURCE_PATHS.includes(p) &&
            !AUDIT_FIX_2_SOURCE_PATHS.includes(p) &&
            !ARRIVE_LOOK_1_SOURCE_PATHS.includes(p) &&
            !GATHER_DESTINATION_A_SOURCE_PATHS.includes(p) &&
            !GATHER_OTHERS_1_SOURCE_PATHS.includes(p) &&
            !TRUST_GM_SOURCE_PATHS.includes(p),
        ),
    ).toEqual([]);
  });

  it("edits no test but the declared retained ones: every other existing test is byte-identical to the base", () => {
    const actual = new Set([
      ...paths(git("-c", "core.fileMode=false", "diff", "--name-only", P5_A_BASE, "--", "tests")),
      ...paths(git("ls-files", "--others", "--exclude-standard", "--", "tests")),
    ]);
    expect([...actual].sort()).toEqual(
      [
        ...new Set([
          ...P5_A_RETAINED_TEST_PATHS,
          ...P5_A_NEW_TEST_PATHS,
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
    for (const path of P5_A_RETAINED_TEST_PATHS)
      expect(git("cat-file", "-e", `${P5_A_BASE}:${path}`), path).toBeDefined();
    for (const path of P5_A_NEW_TEST_PATHS)
      expect(() => git("cat-file", "-e", `${P5_A_BASE}:${path}`), path).toThrow();
  });

  it("preserves the spec lock (no edit, no byte), the generated spec identity and the unmodified census generator byte for byte", () => {
    for (const file of [
      "spec/f027/spec-lock.json",
      "packages/contracts/src/spec-identity.ts",
      "tools/gen-gm-wait-catalogue.ts",
      "tools/check-spec.ts",
    ])
      expect(beforeSet1RelayOrP5B1(file), file).toEqual(git("show", `${P5_A_BASE}:${file}`));
    expect(
      git("rev-parse", `${SET_1_RELAY_BASE}:spec/f027/spec-lock.json`).toString("utf8").trim(),
    ).toBe(git("rev-parse", `${P5_A_BASE}:spec/f027/spec-lock.json`).toString("utf8").trim());
    expect(set1RelayPredecessorSpecDigest()).toBe(
      createHash("sha256").update(beforeSet1Relay("spec/f027/spec-lock.json")).digest("hex"),
    );
  });

  it("the re-pin onto the accepted main is diff-only and keeps history: the first base and the accepted main are both ancestors of this head, and the accepted Lane 2 S3 evidence is byte-identical to main", () => {
    const ancestor = (older: string) => {
      try {
        git("merge-base", "--is-ancestor", older, "HEAD");
        return true;
      } catch {
        return false;
      }
    };
    expect(ancestor(P5_A_FIRST_BASE)).toBe(true);
    expect(ancestor(P5_A_BASE)).toBe(true);
    expect(() => git("merge-base", "--is-ancestor", P5_A_FIRST_BASE, P5_A_BASE)).not.toThrow();
    // #196's conductor, its test and its scoped-delta declaration, and its catalogue manifest, are exactly main's (Package A edits none of them)
    for (const file of [
      "packages/operator/src/strict-setup-conductor.ts",
      "tests/integration/strict-setup-s3-opening.test.ts",
      "tests/support/set-1-strict-s3-scoped-deltas.ts",
      `packages/engine/gm-wait-catalogue/manifests/${P5_A_PREVIOUS_CATALOGUE}.json`,
      "tools/gen-gm-wait-catalogue.ts",
      "spec/f027/spec-lock.json",
    ])
      expect(beforeSet1RelayOrP5B1(file), file).toEqual(git("show", `${P5_A_BASE}:${file}`));
  });

  it("S3 kernel successor: the kernel is EXACTLY its base with the one declared initialisation change (three registry-derived constants computed at call time, nonmemoised, no module state), and every earlier slice's pin on the base is untouched", () => {
    // the base blob is the one BLUE ruled on; the successor is the base with the declared edits applied in order, byte for byte, and nothing else
    expect(git("rev-parse", `${P5_A_BASE}:${P5_A_S3_KERNEL_PATH}`).toString().trim()).toBe(
      P5_A_S3_KERNEL_BASE_BLOB,
    );
    const base = git("show", `${P5_A_BASE}:${P5_A_S3_KERNEL_PATH}`).toString("utf8");
    // (as it stood before the later FORCE-1a slice classified its one new Population kind here: tests/conformance/force-1a-scope.test.ts)
    const successor = beforeForce1aOver((path) => readFileSync(path))(P5_A_S3_KERNEL_PATH).toString(
      "utf8",
    );
    expect(successor).not.toBe(base);
    expect(successor).toBe(p5AS3KernelSuccessor(base));
    // the discriminator: any further byte of difference, or a missing declared edit, is not the successor
    expect(successor + " ").not.toBe(p5AS3KernelSuccessor(base));
    expect(
      base.replace("  const additive: FactKind[] = [];", "  const additive: FactKind[] = []; "),
    ).not.toBe(p5AS3KernelSuccessor(base));
    // the semantic content of the change is exactly: no module-level read of the registry table remains, and nothing is memoised
    expect(successor).not.toMatch(
      /\b(?:DEFAULT_POPULATION_KINDS|REGISTERED_KINDS|REGISTERED_KIND_IDS)\b/,
    );
    expect(successor).not.toMatch(/^(?:let|var)\s/m);
    // the historical pins are untouched: the retained S3 to S6 guards compare the BASE (beforeP5A) to their own bases, never this successor
    expect(beforeP5A(P5_A_S3_KERNEL_PATH).toString("utf8")).toBe(base);
  });

  it("leaves the S4 comparison, the S5 predicate shape, the S6 check, the dormant S0 to S2 surfaces, the Workshop owner, persistence, history and the core's accessors byte-identical to the base (the S3 kernel by its own successor test above)", () => {
    for (const file of [
      // the mechanisms Package A composes: reused, never edited (S5's predicate is edited by exactly one declared seam, judged below; the S3
      // kernel by exactly one declared initialisation successor, judged in its own test below)
      "packages/engine/src/owners/p5-roster-comparison.ts",
      "packages/engine/src/owners/p5-same-instant.ts",
      "packages/engine/src/population/admission.ts",
      "packages/engine/src/pc-collection/adapter.ts",
      "packages/engine/src/pc-collection/determinations.ts",
      // the dormant S0, S1 and S2 surfaces and their contracts
      "packages/engine/src/owners/pickup-possession.ts",
      "packages/engine/src/owners/pickup-release.ts",
      "packages/engine/src/owners/pickup-occupancy.ts",
      "packages/contracts/src/workshop-pickup-possession.ts",
      "packages/contracts/src/workshop-pickup-release.ts",
      "packages/contracts/src/workshop-pickup-occupancy.ts",
      // the Workshop owner, its source and production authority: no key, signer or adoption is touched
      "packages/engine/src/owners/workshop/admission.ts",
      "packages/engine/src/owners/workshop/source.ts",
      "packages/engine/src/owners/workshop/production-auth.ts",
      "packages/engine/src/owners/workshop/notice-publication.ts",
      "packages/engine/src/owners/workshop/lane-x.ts",
      // persistence, integrity, history and the hash and rejection vocabulary
      "packages/engine/src/persistence/checkpoint-package.ts",
      "packages/engine/src/persistence/store.ts",
      "packages/engine/src/world/integrity.ts",
      "packages/engine/src/index.ts",
      "packages/engine/src/hash.ts",
      "packages/engine/src/owners/rejection.ts",
      "packages/engine/src/owners/governing-rule.ts",
      // the contracts Package A reads and never widens
      "packages/contracts/src/commit.ts",
      "packages/contracts/src/owner-fact.ts",
      "packages/contracts/src/ids.ts",
      "packages/contracts/src/pc-collection.ts",
      "packages/contracts/src/temporal.ts",
    ])
      expect(
        beforeTActA3A2Over(beforeTActA1Over(beforeGatherOthersOver(beforeSet1Relay)))(file),
        file,
      ).toEqual(git("show", `${P5_A_BASE}:${file}`));
  });

  it("edits the shared files only at their declared seams: each is an additive, named insertion and no existing line is removed or reworded", () => {
    const removedLines = (file: string) =>
      git("diff", "--unified=0", P5_A_BASE, SET_1_RELAY_BASE, "--", file)
        .toString("utf8")
        .split("\n")
        .filter((l) => l.startsWith("-") && !l.startsWith("---"));
    // the only removed lines are the ones a declared insertion necessarily rewrites: the extension wrapper's one return (it now carries the
    // verifier), and admission.ts's history template end, last checkpoint segment and final return (each gains an appended P5 term)
    const removed: Record<string, number> = {
      "packages/contracts/src/index.ts": 0,
      "packages/engine/src/commit/campaign-core.ts": 0,
      "packages/engine/src/owners/extension.ts": 1,
      "packages/engine/src/owners/p5-receipt-lineage.ts": 0,
      "packages/engine/src/owners/registry.ts": 0,
      "packages/engine/src/owners/admission.ts": 3,
    };
    for (const [file, count] of Object.entries(removed))
      expect(removedLines(file).length, file).toBe(count);
    // the extension wrapper carries the verifier through its rebuilt admission, and nothing else about it moved
    expect(read("packages/engine/src/owners/extension.ts")).toContain(
      "const wrapped = carryP5Q13Verifier(base, admission);",
    );
    // the one S5 seam: the original Q13 rule is skipped in the native-origin loop, with the reason stated beside it
    expect(read("packages/engine/src/owners/p5-receipt-lineage.ts")).toContain(
      "if (isP5Q13OriginalPopulationRule(rule)) continue;",
    );
    // the commit core calls the perimeter exactly once, after the dormant S0 to S2 refusals and before the health hold
    const core = read("packages/engine/src/commit/campaign-core.ts");
    expect(core.match(/p5PerimeterViolation\(/g)).toHaveLength(1);
    expect(core.indexOf("p5PerimeterViolation(")).toBeGreaterThan(
      core.indexOf("dormantOccupancyViolation("),
    );
    expect(core.indexOf("p5PerimeterViolation(")).toBeLessThan(core.indexOf("healthCommitHeld("));
  });

  it("rotates the census once: every manifest the base retained is byte-identical, and exactly one is added", () => {
    const archived = paths(git("ls-tree", "-r", "--name-only", P5_A_BASE, "--", directory));
    expect(
      paths(git("diff", "--name-only", "--diff-filter=DMRT", P5_A_BASE, "--", directory)),
    ).toEqual([]);
    expect(
      readdirSync(directory)
        .map((name) => `${directory}/${name}`)
        .filter((path) => !archived.includes(path))
        .sort(),
    ).toEqual(
      [
        P5_A_MANIFEST,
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
    expect(archived).toContain(`${directory}/${P5_A_PREVIOUS_CATALOGUE}.json`);
    // Package A's rotation is current here until the later Package B1's (tests/support/p5-b1-scoped-deltas.ts), which retains it
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(TRUST_GM_2_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(P5_A_CATALOGUE);
  });
});

describe("P5 Package A catalogue chain", () => {
  it("chains the catalogue after SET-1 strict setup S2's: the previous identity is the pointer at the base, and both stay retained", () => {
    expect(
      git("show", `${P5_A_BASE}:packages/engine/src/gm-wait-catalogue-current.ts`).toString("utf8"),
    ).toMatch(new RegExp(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\\s*"${P5_A_PREVIOUS_CATALOGUE}"`));
    expect(P5_A_CATALOGUE).not.toBe(P5_A_PREVIOUS_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(P5_A_PREVIOUS_CATALOGUE);
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(P5_A_CATALOGUE);
  });
});

describe("P5 Package A census: no kind, provider, stage, route or site; one rule, two alternate refs, and the source fingerprints", () => {
  const before = manifest(P5_A_PREVIOUS_CATALOGUE);
  const after = manifest(P5_A_CATALOGUE);

  it("registers no kind, provider, stage, site, route or trigger: only the kinds' alternate refs, the rule and source tables and the source policy moved", () => {
    expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
    for (const part of Object.keys(before).filter(
      (k) => !["kinds", "rules", "sources", "policy"].includes(k),
    ))
      expect(after[part], part).toEqual(before[part]);
    const { source_policy: _a, ...restBefore } = before.policy;
    const { source_policy: _b, ...restAfter } = after.policy;
    void _a;
    void _b;
    expect(restAfter).toEqual(restBefore);
  });

  it("adds exactly the one original Q13 rule, as one additive alternate on exactly the two existing Population kinds, and nothing else about any kind", () => {
    type Kind = { id: string; alternate_refs: string[] } & Record<string, unknown>;
    const was = new Map((before.kinds as Kind[]).map((k) => [k.id, k] as const));
    const now = new Map((after.kinds as Kind[]).map((k) => [k.id, k] as const));
    expect([...now.keys()].sort()).toEqual([...was.keys()].sort());
    const newRules = (after.rules as { rule_id: string }[])
      .map((r) => r.rule_id)
      .filter((id) => !(before.rules as { rule_id: string }[]).some((r) => r.rule_id === id));
    expect(newRules).toHaveLength(1);
    const [ruleId] = newRules;
    const moved = [...now.values()].filter(
      (k) => JSON.stringify(k) !== JSON.stringify(was.get(k.id)),
    );
    expect(moved.map((k) => k.id).sort()).toEqual([
      "population_pc_representation",
      "population_workforce_scope",
    ]);
    for (const k of moved) {
      const prior = was.get(k.id)!;
      expect(k.alternate_refs, k.id).toEqual([...prior.alternate_refs, ruleId!].sort());
      const { alternate_refs: _x, ...restNow } = k;
      const { alternate_refs: _y, ...restWas } = prior;
      void _x;
      void _y;
      expect(restNow, k.id).toEqual(restWas);
    }
    // and exactly one source: the ratified Q13 page, a code rule
    const newSources = (after.sources as { page_uuid: string; origin: string }[]).filter(
      (s) => !(before.sources as { page_uuid: string }[]).some((b) => b.page_uuid === s.page_uuid),
    );
    expect(newSources.map((s) => [s.page_uuid, s.origin])).toEqual([
      ["42c20af9-01e0-8194-b23a-cf73ffef6a23", "CODE_RULE"],
    ]);
  });

  it("changes the source fingerprints only of the declared files: six new, seven moved, none removed", () => {
    type Fingerprint = { path: string; sha256: string };
    const files = (m: typeof after) => m.policy.source_policy.files as Fingerprint[];
    const [was, now] = [
      new Map(files(before).map((f) => [f.path, f.sha256])),
      new Map(files(after).map((f) => [f.path, f.sha256])),
    ];
    const added = [...now.keys()].filter((p) => !was.has(p)).sort();
    const moved = [...was]
      .filter(([p, h]) => now.has(p) && now.get(p) !== h)
      .map(([p]) => p)
      .sort();
    expect([...was.keys()].filter((p) => !now.has(p))).toEqual([]);
    const declared = new Set(P5_A_PACKAGE_PATHS);
    expect([...added, ...moved].every((p) => declared.has(p))).toBe(true);
    expect(added).toEqual(
      [
        P5_A_SCHEMA_PATH,
        P5_A_PERIMETER_PATH,
        P5_A_ADMISSION_PATH,
        P5_A_RULE_PATH,
        P5_A_LOADER_PATH,
        P5_A_PRODUCER_PATH,
      ].sort(),
    );
    expect(moved).toEqual(
      [
        "packages/contracts/src/index.ts",
        "packages/engine/src/commit/campaign-core.ts",
        "packages/engine/src/owners/admission.ts",
        "packages/engine/src/owners/extension.ts",
        "packages/engine/src/owners/p5-receipt-lineage.ts",
        "packages/engine/src/owners/registry.ts",
        P5_A_S3_KERNEL_PATH,
      ].sort(),
    );
    // whether each is CURRENT is what `gen-gm-wait-catalogue.ts --check` proves, and the retained census tests run it
    for (const p of [...added, ...moved]) expect(now.get(p), p).toMatch(/^[0-9a-f]{64}$/);
  });
});
