// Conformance evidence for the GIP Office / Authority Locus Backbone Foundation (thirteenth slice, holder_ref branch) and, in
// the final blocks, the GIP Decision-Body Office Reference Branch Foundation (fourteenth slice). Each block names its
// register ID; governing lock: spec/f027/spec-lock.json (F-027 v1.0). The rows stay NOT_IMPLEMENTED/BLOCKED (see
// `partial_evidence`): this slice covers only the aspects it names, and every other F-027 open gate is unchanged.
import { createHash } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ALL_FACT_KINDS,
  GIP_FACT_KINDS,
  GIP_OFFICE_RULE,
  GIP_OFFICE_RULE_THIRTEENTH_SLICE,
  GIP_RULE,
  WS007_SOURCE,
  factKind,
  GipAdapter,
} from "@immortalis/engine";
import {
  OFFICE_ACT_KINDS,
  OfficeAuthorityLocusSchema,
  StoredOfficeAuthorityLocusSchema,
} from "@immortalis/contracts";
import { decisionBodyOfficeAuthorityLocus, officeAuthorityLocus } from "@immortalis/testkit";
import { code, gates, lock, register } from "../support/f027.ts";
import { EXPECTED_LEGACY_RULE_KIND_IDS, expectedKindIds } from "../support/expected-surface.ts";
import { adapterMethods } from "../support/surface-checks.ts";
import { PROTOCOL_ONLY_EVENT_SIGNAL_READ, protocolIndexExports } from "../support/protocol.ts";
import { withoutOffice1Allowance } from "../support/office-1-scoped-deltas.ts";
import { withoutOffice2aAllowance } from "../support/office-2a-scoped-deltas.ts";

/** Source with comments AND string literals removed: only the identifiers and operators of the code remain. */
const identifiers = (file: string): string =>
  code(file)
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '""')
    .replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
    .replace(/`(?:[^`\\]|\\.)*`/g, "``")
    .replace(/z\.infer/g, "z.type");
const GIP_DIR = "packages/engine/src/gip";
const GIP_SOURCES = [
  ...readdirSync(GIP_DIR).map((f) => join(GIP_DIR, f)),
  "packages/contracts/src/gip.ts",
];

describe("IA-01 source/version fidelity (GIP Office / Authority Locus registration aspect)", () => {
  const office = factKind("gip_office_authority_locus");

  it("the office kind cites WS-007 at its exact spec-locked pin and the IM-06 lowering, with the same lineage as the identity kind", () => {
    const ws007 = lock.frozen_sources.find((s) => s.id === "WS-007")!;
    expect(WS007_SOURCE).toEqual({ artifact: ws007.url, native_pin: ws007.native_pin });
    expect(office.rule).toEqual(GIP_OFFICE_RULE);
    expect(office.rule.artifact).toBe(ws007.url);
    expect(office.rule.native_pin).toBe(ws007.native_pin);
    expect(office.rule.native_pin).toBe("2026-09-24T01:42:24.952Z");
    expect(office.rule.effective_basis).toBe("pinned-by-spec-lock");
    expect(office.rule.supersedes).toBeNull();
    expect(office.im).toBe("IM-06");
    expect(office.rule.authority_lineage).toEqual(GIP_RULE.authority_lineage);
  });

  it("the rule names the clauses the state relies on: §3.2 minimum, authority at the office not the holder, §2.1/§2.2, §21 and the Scaling Profile cardinality", () => {
    for (const c of [
      "Draft v2.1 §2.1",
      "office powers, duties, succession, appointment, removal",
      "§2.2 Explicit non-ownership",
      "§3.2 Office / Authority Locus",
      "office_id, institution_id, authority_source_ref, competence_scope, powers[], duties[] where material, selection_rule, succession_rule, removal_rule, holder_ref OR decision_body_ref",
      "authority belongs to the office/order, not personally to the current holder",
      "delegations, concurrence, review/veto/override and conditional authority not implemented",
      "§21.1 Create and §21.2 Update",
      "Scaling Profile v1.1 §3 Cardinality basis (Office/Institution × authority relation",
      "never copied onto holders, actors or subjects",
      "no scan of all institutions or offices",
    ])
      expect(GIP_OFFICE_RULE.clause).toContain(c);
    // the current citation never says the now-implemented branch is unimplemented
    expect(GIP_OFFICE_RULE.clause).not.toMatch(/decision_body_ref[^;]*not implemented/);
  });
});

describe("IA-03 owner exclusivity and the lifecycle guard: an ADVANCING office under the one GIP owner, no sealed or second ledger", () => {
  const office = factKind("gip_office_authority_locus");

  it("the office kind is under the existing GIP owner and facet, with one exclusive key space, and is ADVANCING — not a permanently SEALED identity", () => {
    expect([office.owner, office.facet, office.lifecycle]).toEqual([
      "gip",
      "gip_institution_identity",
      "ADVANCING",
    ]);
    expect(factKind("gip_institution_identity").lifecycle).toBe("SEALED"); // the predecessor is unchanged
    expect(
      ALL_FACT_KINDS.filter((k) => k.keyPattern.test("gip/institution/i1/office/o1")).map(
        (k) => k.id,
      ),
    ).toEqual(["gip_office_authority_locus"]);
    // the office key space never overlaps the identity key space
    expect(office.keyPattern.test("gip/institution/i1/identity")).toBe(false);
    expect(
      factKind("gip_institution_identity").keyPattern.test("gip/institution/i1/office/o1"),
    ).toBe(false);
    // (the GIP kind inventory is the central oracle's: stated against it, not a literal)
    expect(GIP_FACT_KINDS.filter((k) => k.owner === "gip").map((k) => k.id)).toEqual(
      expectedKindIds({ owner: "gip", group: "GIP_FACT_KINDS" }),
    );
  });

  it("no second GIP owner, ledger or sidecar exists, and the one sibling office record is OFFICE-1's holder change: the GIP modules are the earlier ones and office-change.ts", () => {
    expect(GIP_FACT_KINDS.map((k) => k.id).filter((id) => id.includes("office"))).toEqual([
      "gip_office_authority_locus",
      "gip_office_holder_change",
      "gip_office_founding",
    ]);
    expect(readdirSync(GIP_DIR).sort()).toEqual([
      "adapter.ts",
      "admission.ts",
      "declaration.ts",
      "derive.ts",
      "integrity.ts",
      "office-change.ts",
      "provider.ts",
    ]);
  });

  it("admission takes an office written alone only as its establishment, a create at expected version zero; the one other route is OFFICE-1's two-write holder change", () => {
    const admission = code(`${GIP_DIR}/admission.ts`);
    expect(admission).toMatch(/AMENDMENT_NOT_SUPPORTED/);
    expect(admission).toMatch(/expected_version !== 0/);
    expect(admission).toMatch(/group\.writes\.length === 2/);
    expect(admission).toMatch(/office\.expected_version > 0 &&/);
    expect(admission.match(/officeChangeCheck\(group, state\)/g)).toHaveLength(1);
  });
});

describe("IA-03/IA-06 the office joins its institution by exact institution_id and reads no foreign state", () => {
  it("the GIP modules join by the canonical key builders alone: no label, identity_label or text matching appears in code", () => {
    for (const f of GIP_SOURCES.filter((f) => !f.endsWith("contracts/src/gip.ts"))) {
      const text = withoutOffice1Allowance(f, identifiers(f), "exactMembership");
      expect(text, f).not.toMatch(
        /identity_label|\.includes\(|\.startsWith\(\s*[^"')]|localeCompare|toLowerCase|toUpperCase|RegExp\(|\.match\(/,
      );
    }
    // the office's one prerequisite is read by the canonical identity key, through the shared prerequisite pin helper
    const admission = code(`${GIP_DIR}/admission.ts`);
    expect(admission).toMatch(/gipInstitutionIdentityKey\(office\.institution_id\)/);
    expect(admission).toMatch(/requirePrerequisite\(/);
    const adapter = code(`${GIP_DIR}/adapter.ts`);
    expect(adapter).toMatch(/gipInstitutionIdentityKey\(value\.institution_id\)/);
  });

  it("no actor, holder or authority-source resolution exists: authority_source_ref is never looked up, and only OFFICE-1's change reads holder_ref, to move it and to refuse a player character", () => {
    expect(GIP_SOURCES.filter((f) => /\.holder_ref/.test(identifiers(f)))).toEqual([
      `${GIP_DIR}/office-change.ts`,
    ]);
    for (const f of GIP_SOURCES) {
      // (OFFICE-1's change module alone reads the holder, to move it: brief T4)
      const text = withoutOffice1Allowance(f, identifiers(f), "holder");
      expect(text, f).not.toMatch(/\.holder_ref|\.authority_source_ref/);
    }
    const foreign =
      /actorBoundaryViolation|actorCapability|namedActor|OWNER_NAMED_ACTOR|OWNER_POPULATION|OWNER_KTI|OWNER_EPISTEMIC_ACCESS|OWNER_ECONOMY|OWNER_PRODUCTION|OWNER_LOGISTICS|OWNER_WORLD_STATE|OWNER_TEMPORAL_KERNEL|accessEventKey|ktiTransfer|populationLedgerKey/;
    for (const f of GIP_SOURCES.filter((f) => !f.endsWith("integrity.ts")))
      expect(code(f), f).not.toMatch(foreign);
  });
});

describe("IA-02 strict executable contract: the §3.2 minimum with exactly one of holder_ref OR decision_body_ref, nothing uninterpreted is interpreted", () => {
  it("the office schema is a strict object with no optional, default, loose or catch-all construct, and the deferred fields are not named in code", () => {
    // (the Institution Identity's twentieth-slice `constitutive_source_ref` is the one optional construct of the file, and it is not the office's)
    const contract = code("packages/contracts/src/gip.ts").replace(
      /\bconstitutive_source_ref: EntityId\.optional\(\)/g,
      "",
    );
    expect(contract).toMatch(/OfficeAuthorityLocusHolderSchema = z\.strictObject\(/);
    expect(contract).toMatch(/OfficeAuthorityLocusDecisionBodySchema = z\.strictObject\(/);
    expect(contract).toMatch(/OfficeAuthorityLocusSchema = z\.union\(/);
    expect(contract).not.toMatch(
      /z\.object\(|passthrough|looseObject|z\.record|z\.any|z\.unknown|\.optional\(|\.default\(|\.catch\(/,
    );
    const text = identifiers("packages/contracts/src/gip.ts");
    expect(text).not.toMatch(
      /\b(delegations|concurrence_requirements|review_veto_override|conditional_authority)\b/,
    );
  });

  it("the power, duty and rule texts are carried verbatim and never parsed, compared against a vocabulary, classified or executed", () => {
    for (const f of GIP_SOURCES) {
      expect(identifiers(f), f).not.toMatch(
        /\b(switch|JSON\.parse|eval|Function|split|replaceAll)\b|\.split\(|\.trim\(|\.toLowerCase\(/,
      );
    }
  });
});

describe("IA-04 turnless: no tick, clock, RNG, cadence or global scan on the office path; no Issue #11 workaround", () => {
  it("the GIP modules contain no timer, clock, RNG, scheduler, sweep or polling construct, and nothing is randomized or defaulted", () => {
    const forbidden =
      /\b(setInterval|setTimeout|setImmediate|Date\.now|new Date|performance\.now|process\.hrtime|Math\.random|randomUUID|randomBytes|randomInt|globalTick|tickCount|turnCounter|phaseOrder|runPhase|advanceTick|globalPass|pollInterval|cadence|refresh|sweep|periodic|annual|random\w*|rng|roll\w*|seed\w*|prior|dice|chooser|sample\w*|stochastic|probabilit\w*|uncertain\w*)\b/i;
    // (`input.prior` is the Temporal seam's name for an owner's own committed prior state - the sunset slice's sunset stage
    // advances the Instrument - never a probabilistic prior)
    for (const f of GIP_SOURCES)
      expect(identifiers(f).replace(/\binput\.prior\b/g, ""), f).not.toMatch(forbidden);
  });

  it("only the diagnostic integrity verifier lists facts: the establish and read paths never scan all institutions or offices", () => {
    for (const f of GIP_SOURCES.filter((f) => !f.endsWith("integrity.ts")))
      expect(code(f), f).not.toMatch(/listFacts\(|\.entries\(|\.values\(/);
    for (const f of ["adapter.ts", "admission.ts"])
      expect(code(`${GIP_DIR}/${f}`), f).not.toMatch(/\bfor \(|\.forEach\(|\.filter\(|\.find\(/);
    expect(code(`${GIP_DIR}/integrity.ts`).match(/listFacts\(/g)).toHaveLength(1);
  });

  it("the office adds no GIP stage, close or owned object: the only GIP temporal construct is the sunset slice's Instrument sunset stage, which names no office of its own", () => {
    const declaration = code(`${GIP_DIR}/declaration.ts`);
    expect(declaration).not.toMatch(/declares_close:\s*\{|StageProvider\b/);
    expect(declaration.match(/gipSunsetStage\(/g)).toHaveLength(1);
  });
});

describe("scope: nothing outside the bounded slice was implemented", () => {
  it("beyond OFFICE-1's recorded holder change, whose three acts are values of its own contract, no transition, delegation, appointment, instrument amendment, procedure, exercise, applicability, reach or foreign-owner construct exists in the GIP modules (the fifteenth slice's Scope Binding and the sixteenth slice's Governance Instrument core establishment and keyed read are the only scope and instrument constructs)", () => {
    expect(OFFICE_ACT_KINDS).toEqual(["VACATE", "APPOINT", "REPLACE"]);
    for (const f of GIP_SOURCES) {
      const text = identifiers(f)
        .replace(/\bsuccession_rule\b/g, "")
        .replace(/\bconstitutive_source_ref\b/g, "")
        .replace(/\b\w*[Ii]nstrument\w*\b/g, "");
      expect(text, f).not.toMatch(
        /\b(delegat\w*|concurrence|decisionBody|conditional\w*|appoint\w*|exercis\w*|instrument\w*|procedure|veto|override|applicab\w*|politicalRelation|pendingDecision|administrativeReach|implementationStatus|stability|legitimacy|recognition|faction|membership|members|headcount|population|treaty|diplomacy|treasury|kti|militar\w*|territory|jurisdiction|projection|npk|llm|prompt|rename\w*|split\w*|merge\w*|abolish\w*|replac(e|ed|ement)|succe(ed|ssor|ssion)\w*|predecessor\w*|successor\w*|constitutive\w*|supersede\w*)\b/i,
      );
    }
  });

  it("no migration, provider, protocol or host surface was added for the office", () => {
    expect(existsSync("migrations/manifests/gip.json")).toBe(false);
    expect(protocolIndexExports()).toEqual(PROTOCOL_ONLY_EVENT_SIGNAL_READ);
  });
});

describe("acceptance-register and open-gate honesty (thirteenth slice)", () => {
  it("no row was promoted: nothing is PASS/FAIL, and the whole-engine rows stay NOT_IMPLEMENTED/BLOCKED", () => {
    expect(register.filter((r) => r.status === "PASS" || r.status === "FAIL")).toEqual([]);
    for (const id of ["IA-07", "IA-24", "IA-27"])
      expect(register.find((r) => r.id === id)?.status).toBe("BLOCKED");
    expect(
      register.filter((r) => r.status !== "NOT_IMPLEMENTED" && r.status !== "BLOCKED"),
    ).toEqual([]);
  });

  it.each(["IA-01", "IA-02", "IA-03", "IA-06", "IA-22"])(
    "%s gained narrowly scoped partial evidence for the Office / Authority Locus and stayed unpromoted",
    (id) => {
      const row = register.find((r) => r.id === id)!;
      expect(row.status).toBe("NOT_IMPLEMENTED");
      expect(row.evidence).toBeNull();
      expect(row.partial_evidence?.scope).toMatch(
        /GIP Office \/ Authority Locus \(thirteenth slice\)/,
      );
      expect(row.partial_evidence?.tests.some((t) => /gip-office/.test(t))).toBe(true);
    },
  );

  it("only the five rows demonstrated by this slice name the Office / Authority Locus", () => {
    expect(
      register
        .filter((r) => /Office \/ Authority Locus/.test(r.partial_evidence?.scope ?? ""))
        .map((r) => r.id)
        .sort(),
    ).toEqual(["IA-01", "IA-02", "IA-03", "IA-06", "IA-22"]);
  });

  it("the Office / Authority Locus evidence names what stays unimplemented and that GitHub Issue #11 is untouched", () => {
    const scope = register.find((r) => r.id === "IA-02")!.partial_evidence!.scope;
    for (const phrase of [
      "delegation",
      "appointment",
      "holder replacement",
      "GitHub Issue #11 is untouched",
    ])
      expect(scope).toContain(phrase);
  });

  it("every open gate is exactly as the predecessor left it: this slice resolves and changes no gate", () => {
    expect(lock.snapshot_files["spec/f027/open-gates.yaml"]).toBe(
      "cbfd4f8ced95951e967156e9f12b035e49d406aad1e274946f18ffd37af3f503",
    );
    expect(lock.snapshot_files["spec/f027/runtime-contract.md"]).toBe(
      "663f61f7da7e95bda4a2fa9191f9e001f45e7fabd48b8ff3d5fa8f6bef48fdec",
    );
    const statusOf = (id: string) => gates.find((g) => g.id === id)?.status;
    expect(statusOf("PF-6/F-028")).toBe("NOT_ACTIVATED_BLOCKED");
    expect(statusOf("PROVIDER")).toBe("NOT_ADOPTED");
    expect(statusOf("DEPLOYMENT")).toBe("NOT_ACTIVATED");
    expect(statusOf("MIG-01..MIG-10")).toBe("DECLARATIVE_ONLY");
    expect(statusOf("CAL-01")).toBe("UNCALIBRATED");
    expect(statusOf("CAL-03")).toBe("NO_ADOPTED_PRODUCTION_NUMBER");
    expect(statusOf("OB-016")).toBe("OPEN_CODE_ERA_CONFORMANCE");
  });
});

describe("fourteenth slice — the decision_body_ref branch of the same Office / Authority Locus (IA-01, IA-02, IA-03, IA-06, IA-22)", () => {
  it("the decision-body branch added no fact kind, owner, facet or key space: the identity and office kinds are the same two (the fifteenth slice later adds only the scope-binding kind), and the office kind is unchanged", () => {
    // (the exact GIP kind inventory and order are the central oracle's: stated against it, not a literal)
    expect(GIP_FACT_KINDS.map((k) => k.id).slice(0, 2)).toEqual(
      expectedKindIds({ group: "GIP_FACT_KINDS" }).slice(0, 2),
    );
    const office = factKind("gip_office_authority_locus");
    expect(office.lifecycle).toBe("ADVANCING");
    expect(office.owner).toBe("gip");
    expect(office.facet).toBe("gip_institution_identity");
    expect(office.keyPattern.test("gip/institution/i-1/office/o-1")).toBe(true);
    expect(office.keyPattern.test("gip/institution/i-1/office/o-1/body/b-1")).toBe(false);
    expect(office.keyPattern.test("gip/institution/i-1/decision-body/b-1")).toBe(false);
  });

  it("the superseded thirteenth-slice citation is kept byte-for-byte, so existing holder-branch saves still load without migration or reinterpretation", () => {
    // Every thirteenth-slice office records this exact citation and is re-verified against it on load, so its text is
    // frozen. This is the sha256 of the citation as committed by that slice.
    expect(
      createHash("sha256").update(JSON.stringify(GIP_OFFICE_RULE_THIRTEENTH_SLICE)).digest("hex"),
    ).toBe("794f072b5a78d20f054ed809fe62693e1998bcf7eaa6e401d295d592fd9da9c8");
    expect(GIP_OFFICE_RULE_THIRTEENTH_SLICE.clause).toContain("decision_body_ref not implemented");
  });

  it("the current citation truthfully reflects the implemented holder_ref OR decision_body_ref surface, with the same source artifact, exact native pin and authority lineage", () => {
    const old = GIP_OFFICE_RULE_THIRTEENTH_SLICE;
    expect(GIP_OFFICE_RULE.clause).not.toBe(old.clause);
    expect(GIP_OFFICE_RULE.clause).toContain("holder_ref OR decision_body_ref");
    expect(GIP_OFFICE_RULE.clause).not.toContain("decision_body_ref not implemented");
    for (const k of [
      "artifact",
      "native_pin",
      "authority_lineage",
      "effective_basis",
      "supersedes",
    ] as const)
      expect(GIP_OFFICE_RULE[k], k).toEqual(old[k]);
    expect(GIP_OFFICE_RULE.native_pin).toBe("2026-09-24T01:42:24.952Z");
    expect(createHash("sha256").update(JSON.stringify(GIP_OFFICE_RULE)).digest("hex")).toBe(
      "580f849a52c8467718a7f5593d253a8881122c60534ae1bd390e3578736cb4b7",
    );
  });

  it("the historical compatibility is narrow: the office kind registers its superseded citation (alongside the Instrument's, twenty-first slice), only that whole citation, and only for the holder-branch value class", () => {
    // (the inventory is the central oracle's, EXPECTED_LEGACY_RULE_KIND_IDS: stated against it, not a literal)
    expect(ALL_FACT_KINDS.filter((k) => k.legacyRule).map((k) => k.id)).toEqual([
      ...EXPECTED_LEGACY_RULE_KIND_IDS,
    ]);
    const legacy = factKind("gip_office_authority_locus").legacyRule!;
    expect(legacy.rule).toEqual(GIP_OFFICE_RULE_THIRTEENTH_SLICE);
    expect(legacy.admits(officeAuthorityLocus())).toBe(true);
    for (const v of [
      decisionBodyOfficeAuthorityLocus(),
      { ...officeAuthorityLocus(), decision_body_ref: "body-1" },
      { ...officeAuthorityLocus(), extra: 1 },
      {},
      null,
    ])
      expect(legacy.admits(v), JSON.stringify(v)).toBe(false);
    // admission requires the current citation for every new office; the superseded one is never stamped on a write
    const admission = code(`${GIP_DIR}/admission.ts`);
    expect(admission).toMatch(/canonicalEqual\(group\.rule, GIP_OFFICE_RULE\)/);
    expect(identifiers(`${GIP_DIR}/admission.ts`)).not.toMatch(/THIRTEENTH/);
    expect(identifiers(`${GIP_DIR}/adapter.ts`)).not.toMatch(/THIRTEENTH/);
  });

  it("decision_body_ref is never read, resolved or dereferenced by any GIP engine module, and no body-side construct exists", () => {
    for (const f of GIP_SOURCES.filter((f) => !f.endsWith("contracts/src/gip.ts")))
      // (OFFICE-2a's founding carries a body reference with the office, in the change module alone)
      expect(withoutOffice2aAllowance(f, identifiers(f), "bodyRef"), f).not.toMatch(
        /\bdecision_body_ref\b|decisionBody/i,
      );
    // the contract names each reference only as the one exclusive field of its branch
    const contract = identifiers("packages/contracts/src/gip.ts");
    expect(contract.match(/\bdecision_body_ref\b/g)).toHaveLength(1);
    expect(contract.match(/\bholder_ref\b/g)).toHaveLength(1);
  });

  it("there is no source-invented discriminator, refinement or catch-all: an established branch is the one reference field present, and the vacant form is OFFICE-1's stored form alone", () => {
    const vacant: Record<string, unknown> = { ...officeAuthorityLocus(), vacant: true };
    delete vacant["holder_ref"];
    expect(OfficeAuthorityLocusSchema.safeParse(vacant).success).toBe(false);
    expect(StoredOfficeAuthorityLocusSchema.safeParse(vacant).success).toBe(true);
    // (the Institution Identity's twentieth-slice explicit-undefined refusal is its own, not an office branch refinement)
    expect(
      identifiers("packages/contracts/src/gip.ts").replace(
        /\.refine\(noExplicitUndefined, ""\)/g,
        "",
      ),
    ).not.toMatch(
      /discriminatedUnion|z\.enum\(|\.superRefine\(|\.refine\(|\.transform\(|referenceKind|branchKind/,
    );
  });

  it("the engine establishment path is unchanged in shape, still one method, one create-only write and one pinned prerequisite for both branches; a change of holder is its own one method", () => {
    expect(adapterMethods(GipAdapter).filter((m) => /^changeOffice/.test(m))).toEqual([
      "changeOfficeHolder",
    ]);
    const admission = code(`${GIP_DIR}/admission.ts`);
    expect(admission).toMatch(/group\.reads\.length !== 1 \|\| group\.depends_on\.length !== 1/);
    expect(admission).toMatch(/w\.expected_version !== 0/);
    // (the GIP adapter's writer cardinality is the central oracle's: registered-surface-conformance)
    expect(adapterMethods(GipAdapter).filter((m) => /^establishOffice$/.test(m))).toHaveLength(1);
  });

  it("no GitHub Issue #11 workaround: the GIP modules introduce no randomness, clock, seed, roll or probability, and the decision-body tests use none", () => {
    const forbidden =
      /\b(setInterval|setTimeout|Date\.now|new Date|Math\.random|randomUUID|randomBytes|rng|roll\w*|seed\w*|prior|dice|chooser|stochastic|probabilit\w*|uncertain\w*)\b/i;
    // (`input.prior` is the Temporal seam's name for an owner's own committed prior state - the sunset slice's sunset stage
    // advances the Instrument - never a probabilistic prior)
    for (const f of GIP_SOURCES)
      expect(identifiers(f).replace(/\binput\.prior\b/g, ""), f).not.toMatch(forbidden);
    // the tests may name a "seeded" fixture campaign, so only the actual clock / randomness constructs are checked there
    for (const f of [
      "tests/contract/gip-office-decision-body-schemas.test.ts",
      "tests/integration/gip-office-decision-body.test.ts",
    ])
      expect(identifiers(f), f).not.toMatch(
        /\b(setInterval|setTimeout|Date\.now|new Date|Math\.random|randomUUID|randomBytes|performance\.now)\b/,
      );
  });

  it.each(["IA-01", "IA-02", "IA-03", "IA-06", "IA-22"])(
    "%s gained narrowly scoped partial evidence for the decision-body branch, names its tests, and stayed unpromoted",
    (id) => {
      const row = register.find((r) => r.id === id)!;
      expect(row.status).toBe("NOT_IMPLEMENTED");
      expect(row.evidence).toBeNull();
      expect(row.partial_evidence?.scope).toMatch(
        /GIP Decision-Body Office Reference Branch \(fourteenth slice\)/,
      );
      expect(row.partial_evidence?.tests.some((t) => /gip-office-decision-body/.test(t))).toBe(
        true,
      );
    },
  );

  it("only those five rows name the decision-body branch, and the evidence names what stays unrepresentable and that GitHub Issue #11 is untouched", () => {
    expect(
      register
        .filter((r) =>
          /Decision-Body Office Reference Branch/.test(r.partial_evidence?.scope ?? ""),
        )
        .map((r) => r.id)
        .sort(),
    ).toEqual(["IA-01", "IA-02", "IA-03", "IA-06", "IA-22"]);
    const scope = register.find((r) => r.id === "IA-02")!.partial_evidence!.scope;
    for (const phrase of [
      "holder_ref OR decision_body_ref",
      "never resolved against any owner",
      "membership or roster",
      "Autonomous Collective or Named-Actor state",
      "vote",
      "holder/body switch",
      "GitHub Issue #11 is untouched",
    ])
      expect(scope).toContain(phrase);
  });

  it("the unrelated gates are untouched: the open-gates and runtime-contract snapshots are byte-identical to the predecessor's, and PF-6/F-028 stays NOT_ACTIVATED_BLOCKED", () => {
    expect(lock.snapshot_files["spec/f027/open-gates.yaml"]).toBe(
      "cbfd4f8ced95951e967156e9f12b035e49d406aad1e274946f18ffd37af3f503",
    );
    expect(lock.snapshot_files["spec/f027/runtime-contract.md"]).toBe(
      "663f61f7da7e95bda4a2fa9191f9e001f45e7fabd48b8ff3d5fa8f6bef48fdec",
    );
    expect(gates.find((g) => g.id === "PF-6/F-028")?.status).toBe("NOT_ACTIVATED_BLOCKED");
    expect(gates.find((g) => g.id === "PROVIDER")?.status).toBe("NOT_ADOPTED");
    expect(gates.find((g) => g.id === "DEPLOYMENT")?.status).toBe("NOT_ACTIVATED");
  });
});
