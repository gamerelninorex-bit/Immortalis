/**
 * E-O2 (brief v2 T1, T5, T7, T8, T13): the contracts, the closed answer pairing, the derived identities, the registrations and
 * the question document. No campaign, no journal.
 */
import { describe, expect, it } from "vitest";
import {
  additionalLocalityGroupId,
  RefereeOperationSchema,
  setupAuthorLinkDocument,
  SetupAuthorLinkDocumentSchema,
  setupAcquisitionKey,
  SetupEarnedPlaceSchema,
  setupEarnedPlaceKey,
  setupPlaceCorrespondenceKey,
  SetupRecognitionAnswerSchema,
  setupRecognitionAnswerViolation,
  SetupRecognitionRecordSchema,
  type SetupRecognitionContext,
} from "@immortalis/contracts";
import {
  ALL_FACT_KINDS,
  resolveKey,
  sha256Canonical,
  SETUP_CORRESPONDENCE_RULE,
  SETUP_RECOGNITION_RULE,
} from "@immortalis/engine";
import * as operator from "@immortalis/operator";
import { parseRefereeBindings } from "../../apps/phone/src/referee-startup.ts";
import { soleWrite } from "../../packages/engine/src/epistemic/setup-acquisition.ts";
import {
  setupEarnedPlaceId,
  setupRecognitionId,
  setupRecognitionTaskId,
} from "../../packages/engine/src/epistemic/setup-recognition.ts";
import {
  BOOTSTRAP_SUNSET_POLICY_SETUP_ACQUISITION_V1,
  BOOTSTRAP_SUNSET_POLICY_SETUP_RECOGNITION_V1,
} from "../../packages/engine/src/initial-setup/sunset-policy.ts";
import { identityMismatch } from "../../packages/engine/src/owners/admission.ts";
import { setupRecognitionDocument } from "../../packages/operator/src/setup-recognition.ts";

const accepts = (schema: { safeParse(v: unknown): { success: boolean } }, value: unknown) =>
  schema.safeParse(value).success;

const link = {
  campaign_id: "campaign-e-o2",
  world_id: "world-e-o2",
  pc_id: "pc-e-o2",
  reserved_id: "opaque:reservation-0001",
  locus_id: "locus-flats",
  additional_locality_id: "a".repeat(32),
};

describe("the author link, moved to contracts unchanged", () => {
  it("is the literal document over the six identities, and nothing else is one", () => {
    const document = setupAuthorLinkDocument(link);
    expect(document).toEqual({
      format: "immortalis-setup-author-link",
      format_version: 1,
      campaign_id: "campaign-e-o2",
      world_id: "world-e-o2",
      pc_id: "pc-e-o2",
      reserved_id: "opaque:reservation-0001",
      place: { world_id: "world-e-o2", locus_id: "locus-flats" },
      source: {
        world_id: "world-e-o2",
        locus_id: "locus-flats",
        additional_locality_id: "a".repeat(32),
      },
    });
    expect(accepts(SetupAuthorLinkDocumentSchema, document)).toBe(true);
    expect(accepts(SetupAuthorLinkDocumentSchema, { ...document, extra: 1 })).toBe(false);
  });

  it("names the two establishment groups and the correspondence slot by literal", () => {
    expect(additionalLocalityGroupId("b".repeat(32), "locus")).toBe(
      `operator-additional-locality:${"b".repeat(32)}:locus`,
    );
    expect(additionalLocalityGroupId("b".repeat(32), "source")).toBe(
      `operator-additional-locality:${"b".repeat(32)}:source`,
    );
    expect(setupPlaceCorrespondenceKey("world-e-o2", "pc-e-o2")).toBe(
      "world/world-e-o2/pc/pc-e-o2/setup-place-correspondence",
    );
  });
});

const statement = { fact_key: "epistemic/pc/pc-e-o2/setup-acquisition", version: 1 };
const contract = { fact_key: "pc/pc-e-o2/existence-contract", version: 1 };
const context = (correspondence_exists: boolean): SetupRecognitionContext => ({
  operation: "SETUP_PLACE_RECOGNITION",
  statement: { ref: statement, text: "I remember a lantern held up at dawn." },
  existence_contract: { ref: contract, value: { pc_id: "pc-e-o2" } },
  correspondence_exists,
});

describe("the answer", () => {
  const answer = { verdict: "RECOGNIZED", ground: null, cited: [], reason: "It is unequivocal." };

  it("has one strict shape", () => {
    expect(accepts(SetupRecognitionAnswerSchema, answer)).toBe(true);
    for (const over of [
      { verdict: "PROBABLY" },
      { ground: "WHIM" },
      { cited: [statement, contract] },
      { reason: "" },
      { reason: " padded " },
      { reason: "x".repeat(1001) },
      { extra: 1 },
    ])
      expect(
        accepts(SetupRecognitionAnswerSchema, { ...answer, ...over }),
        JSON.stringify(over),
      ).toBe(false);
  });

  it.each([
    [false, "WITHHELD", "NO_CORRESPONDENCE", [], null],
    [
      false,
      "RECOGNIZED",
      null,
      [],
      "with no correspondence the only answer is WITHHELD on NO_CORRESPONDENCE, citing nothing",
    ],
    [true, "RECOGNIZED", null, [], null],
    [true, "RECOGNIZED", null, [statement], "RECOGNIZED carries no ground and cites nothing"],
    [true, "WITHHELD", "REFERENT_AMBIGUOUS", [statement], null],
    [
      true,
      "WITHHELD",
      "REFERENT_AMBIGUOUS",
      [contract],
      "REFERENT_AMBIGUOUS cites the statement at its delivered version",
    ],
    // the answer's own shape also caps citations at one; the pairing does not rely on it
    [
      true,
      "WITHHELD",
      "REFERENT_AMBIGUOUS",
      [statement, contract],
      "REFERENT_AMBIGUOUS cites the statement at its delivered version",
    ],
    [true, "WITHHELD", "ESTABLISHED_INCOMPATIBILITY", [contract], null],
    [
      true,
      "WITHHELD",
      "ESTABLISHED_INCOMPATIBILITY",
      [{ ...contract, version: 2 }],
      "ESTABLISHED_INCOMPATIBILITY cites the Existence Contract at its delivered version",
    ],
    [
      true,
      "WITHHELD",
      "NO_CORRESPONDENCE",
      [],
      "with a correspondence, WITHHELD rests on REFERENT_AMBIGUOUS or ESTABLISHED_INCOMPATIBILITY",
    ],
  ] as const)("correspondence %s: %s on %s", (exists, verdict, ground, cited, why) => {
    expect(
      setupRecognitionAnswerViolation(context(exists), { verdict, ground, cited: [...cited] }),
    ).toBe(why);
  });
});

const record = {
  operation: "SETUP_PLACE_RECOGNITION",
  task_id: "c".repeat(64),
  campaign_id: "campaign-e-o2",
  world_id: "world-e-o2",
  subject: { pc_id: "pc-e-o2" },
  authority: { role: "role.gm", permission: "permission.rule.adjudicate" },
  host: { host_id: "gm-setup-place", claimed_model: null },
  input: {
    digest: "d".repeat(64),
    refs: [
      { ...statement, group_id: "group-acquisition" },
      { ...contract, group_id: "group-release" },
    ],
  },
  correspondence: { group_id: "group-correspondence", revision: 9, group_sha256: "e".repeat(64) },
  verdict: "RECOGNIZED",
  ground: null,
  cited: [],
  reason: "It is unequivocal.",
};
const absence = {
  reason: "PLACE_NOT_ESTABLISHED",
  locus_id: "locus-flats",
  additional_locality_id: "a".repeat(32),
};

describe("the recognition record", () => {
  it("carries its correspondence or the evidence of its absence, never both or neither", () => {
    const without = (field: string) =>
      Object.fromEntries(Object.entries(record).filter(([name]) => name !== field));
    expect(accepts(SetupRecognitionRecordSchema, record)).toBe(true);
    expect(accepts(SetupRecognitionRecordSchema, { ...without("correspondence"), absence })).toBe(
      true,
    );
    expect(accepts(SetupRecognitionRecordSchema, { ...record, absence })).toBe(false);
    expect(accepts(SetupRecognitionRecordSchema, without("correspondence"))).toBe(false);
  });

  it("is not an ordinary referee operation", () => {
    expect(accepts(RefereeOperationSchema, "SETUP_PLACE_RECOGNITION")).toBe(false);
  });
});

describe("the outcome value", () => {
  const pin = { group_id: "g", revision: 3, group_sha256: "f".repeat(64) };
  const core = {
    campaign_id: "campaign-e-o2",
    world_id: "world-e-o2",
    pc_id: "pc-e-o2",
    recognition_id: "a".repeat(64),
    recognition: pin,
    acquisition: pin,
  };
  const place = { correspondence: pin, locus_id: "locus-flats", earned_place_id: "b".repeat(64) };

  it("RECOGNIZED carries the correspondence and the earned place; WITHHELD carries neither", () => {
    expect(accepts(SetupEarnedPlaceSchema, { ...core, outcome: "WITHHELD" })).toBe(true);
    expect(accepts(SetupEarnedPlaceSchema, { ...core, ...place, outcome: "RECOGNIZED" })).toBe(
      true,
    );
    expect(accepts(SetupEarnedPlaceSchema, { ...core, ...place, outcome: "WITHHELD" })).toBe(false);
    expect(accepts(SetupEarnedPlaceSchema, { ...core, outcome: "RECOGNIZED" })).toBe(false);
    expect(accepts(SetupEarnedPlaceSchema, { pc_id: "pc-e-o2", outcome: "WITHHELD" })).toBe(false);
  });
});

// The predecessor reader judged directly: several of these departures cannot be put into a journal that the core would replay.
describe("the typed predecessor extraction", () => {
  const key = setupAcquisitionKey("pc-e-o2");
  const at = { owner: "epistemic_access", facet: "epistemic_access" };
  const write = { ...at, key, expected_version: 0, value: { kept: "yes" } };
  const group = {
    ...at,
    campaign_id: "campaign-e-o2",
    rule: SETUP_RECOGNITION_RULE,
    writes: [write],
  };
  const expected = {
    ...at,
    campaign_id: "campaign-e-o2",
    kind: "epistemic_setup_acquisition",
    key,
    rule: SETUP_RECOGNITION_RULE,
    // stands in for the record's contract: it accepts exactly the value written above
    schema: {
      safeParse: (v: { kept?: unknown }) =>
        v.kept === "yes" ? { success: true, data: v } : { success: false },
    } as never,
  };
  const read = (changed: object, over: object = {}) =>
    soleWrite({ group: { ...group, ...changed } } as never, { ...expected, ...over });

  it("returns the one write of a commit that matches in every respect", () => {
    expect(read({})).toEqual({ key, value: { kept: "yes" } });
  });

  it.each([
    ["another campaign", { campaign_id: "campaign-other" }, {}],
    ["a second write", { writes: [write, write] }, {}],
    ["another owner", { owner: "world_state" }, {}],
    ["another writing owner", { writes: [{ ...write, owner: "world_state" }] }, {}],
    ["another facet", { facet: "world_locus" }, {}],
    ["an overwrite", { writes: [{ ...write, expected_version: 1 }] }, {}],
    ["another key", { writes: [{ ...write, key: setupAcquisitionKey("pc-other") }] }, {}],
    [
      "a key of another kind",
      { writes: [{ ...write, key: setupEarnedPlaceKey("pc-e-o2") }] },
      { key: undefined },
    ],
    ["another rule", { rule: SETUP_CORRESPONDENCE_RULE }, {}],
    ["a value its contract refuses", { writes: [{ ...write, value: {} }] }, {}],
  ])("returns nothing for %s", (_, changed, over) => {
    expect(read(changed, over)).toBeNull();
  });
});

describe("the derived identities", () => {
  it("are the hashes of the literal objects the brief names, attempt 0", () => {
    expect(setupRecognitionTaskId("c", "p", "g")).toBe(
      sha256Canonical({
        operation: "SETUP_PLACE_RECOGNITION",
        campaign_id: "c",
        pc_id: "p",
        acquisition_group_id: "g",
        attempt: 0,
      }),
    );
    expect(setupRecognitionId("c", "p", "g")).toBe(
      sha256Canonical({ campaign_id: "c", pc_id: "p", acquisition_group_id: "g" }),
    );
    const place = { campaign_id: "c", pc_id: "p", world_id: "w", locus_id: "l" };
    expect(setupEarnedPlaceId(place)).toBe(sha256Canonical(place));
  });
});

describe("the registrations", () => {
  it("the correspondence kind owns exactly its own key, sealed, under its own rule", () => {
    const key = setupPlaceCorrespondenceKey("world-e-o2", "pc-e-o2");
    const found = resolveKey(key)!;
    expect(found.ids).toEqual(["world-e-o2", "pc-e-o2"]);
    expect(found.kind).toMatchObject({
      id: "world_setup_place_correspondence",
      owner: "world_state",
      facet: "world_locus",
      im: "IM-03",
      rc: ["RC-02"],
      lifecycle: "SEALED",
      rule: SETUP_CORRESPONDENCE_RULE,
    });
    expect(ALL_FACT_KINDS.filter((k) => k.keyPattern.test(key))).toEqual([found.kind]);
    expect(resolveKey(`${key}/again`)).toBeNull();
    const value = { world_id: "world-e-o2", pc_id: "pc-e-o2" };
    expect(identityMismatch(found.kind, found.ids, value)).toBeNull();
    for (const over of [{ world_id: "world-other" }, { pc_id: "pc-other" }])
      expect(identityMismatch(found.kind, found.ids, { ...value, ...over })).toBe(
        "world and PC identity do not match the key",
      );
  });

  it("the ruling is an alternate rule of the referee record, and both rules cite E v4 as lineage", () => {
    const referee = resolveKey(`referee/${"c".repeat(64)}`)?.kind;
    const kind = referee ?? ALL_FACT_KINDS.find((k) => k.id === "referee_decision")!;
    expect(JSON.stringify(kind)).toContain(SETUP_RECOGNITION_RULE.clause);
    for (const rule of [SETUP_CORRESPONDENCE_RULE, SETUP_RECOGNITION_RULE]) {
      expect(rule).toMatchObject({
        native_pin: "2026-12-18T04:11:18.157Z",
        effective_basis: "ratified-design-brief-not-spec-locked",
      });
      expect(rule.authority_lineage.join(" ")).toContain("not a spec-lock pin");
    }
  });

  it("the sunset successor adds the correspondence and keeps the outcome row", () => {
    const rows = BOOTSTRAP_SUNSET_POLICY_SETUP_RECOGNITION_V1;
    expect(rows).toHaveLength(BOOTSTRAP_SUNSET_POLICY_SETUP_ACQUISITION_V1.length + 1);
    expect(rows.slice(0, -1)).toEqual(BOOTSTRAP_SUNSET_POLICY_SETUP_ACQUISITION_V1);
    expect(rows.at(-1)).toMatchObject({
      kind: "world_setup_place_correspondence",
      policy: "OWNER_CHECKS_ONLY",
    });
    expect(rows.find((r) => r.kind === "epistemic_setup_earned_place")?.policy).toBe(
      "OWNER_CHECKS_ONLY",
    );
  });
});

describe("the host", () => {
  const taskContext = context(true);
  const document = setupRecognitionDocument("c".repeat(64), taskContext, "nonce");

  it("is told the standard, the success-bias guard and their authority, and given the context", () => {
    expect(document["operation"]).toBe("SETUP_PLACE_RECOGNITION");
    expect(document["context"]).toBe(taskContext);
    expect(document["standard"]).toContain("must yield RECOGNIZED");
    expect(document["standard"]).toContain("No preference-based GM veto");
    expect(document["success_bias_guard"]).toContain(
      "hidden game-master, world, host or tool facts are inadmissible",
    );
    expect(document["authority_basis"]).toMatchObject({
      url: "https://app.notion.com/p/43a20af901e08170be3bcb6e9af3f2c2",
      native_pin: "2026-12-18T04:11:18.157Z",
    });
  });

  it("is opt-in: the phone lists it separately, and existing bindings parse unchanged", () => {
    const operation = "SETUP_PLACE_RECOGNITION";
    expect(parseRefereeBindings(["gm-setup-place"])).toEqual([
      { hostId: "gm-setup-place", operations: [operation] },
    ]);
    const without = parseRefereeBindings(["gm-setup", "gm-collection", "gm-scene", "gm-delegate"])!;
    expect(without.flatMap((b) => b.operations)).not.toContain(operation);
    expect(parseRefereeBindings(["host-a"], { "host-a": [operation] })?.[0]?.operations).toEqual([
      operation,
    ]);
  });

  it("has no command, route or export: the operator index does not offer the producer", () => {
    expect(Object.keys(operator)).not.toContain("recordSetupRecognition");
    expect(Object.keys(operator)).not.toContain("setupRecognitionDocument");
  });
});
