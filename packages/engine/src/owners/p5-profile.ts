import { createHash } from "node:crypto";
import {
  P5_EXCHANGE_DRAFT_FORMATS,
  P5_WORKSHOP_PC_ID,
  P5WorkshopOpeningProfileSchema,
  PickupHandlingDurationSourceSchema,
  PLAYER_CHARACTER_BINDING_KEY,
  pcStandingLedgerHeadKey,
  pcStandingLedgerVersionKey,
  popPcRepresentationKey,
  popWorkforceScopeKey,
  populationLedgerKey,
  worldPcLocusCustodyKey,
  type P5WorkshopOpeningProfile,
  type PickupHandlingDurationSource,
} from "@immortalis/contracts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import { strictEd25519Key } from "../ms-setup/protocol.ts";
import { P5_Q13_REPRESENTATION_OPERATION, P5_Q13_SCOPE_OPERATION } from "./p5-q13-producer.ts";
import type { Q13Declaration, Q13Premises } from "../population/p5-q13-accounting.ts";
import { P5_Q13_ORIGINAL_POPULATION_RULE, P5_Q13_RULE_NAME } from "./p5-q13-rule.ts";
import { resolveKey } from "./registry.ts";

/**
 * P5 Package A — the strict, pure loader/validator of the SUCCESSOR source of the P5 qualification opening profile (E/Q13), and the
 * EMPTY adoption table.
 *
 * What it does: given the exact bytes of a candidate successor, it either returns the typed, cross-checked profile with the values the
 * engine derives from it (the native handling-duration source, the Q13 premises and declaration), or refuses with every reason found.
 * It reads no clock, no store and no network, creates no key and writes nothing.
 *
 * What it never does:
 *  - it never accepts the original E or either exchange draft (their own format ids are refused by name, and a null signer key, a null
 *    PC or a timing in the draft's shape cannot parse as the successor), so a draft can never be adopted;
 *  - it never adopts anything. A loaded profile is well-shaped, internally consistent SOURCE: its adoption (an exact id and raw digest,
 *    a custodian, a public key) is a separate act that is not made here, and `P5_ADOPTION_TABLE` is empty;
 *  - it never makes up a premise: every derived value is a pure function of the source (no default, no second copy), and a refused
 *    source yields nothing to derive.
 */

const sha256Bytes = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

/** the one fixed authored PC identity of this profile: contract, constitution scope, identity and Q13 must all name it (the contracts' own constant) */
export { P5_WORKSHOP_PC_ID };

/** the four technical identifiers BLUE accepted for the native duration source (ruling 1): no number, no premise, only a name */
export const P5_TIMING_START_BOUNDARY = "voluntary-reach-from-rest-begins";
export const P5_TIMING_END_BOUNDARY = "bracket-clear-of-cradle-and-stabilized";
export const P5_TIMING_PICKUP_POSITION = "workshop-bay-cradle";
export const P5_TIMING_ORDINARY_MEANS = "one-hand-grip-and-lift";

/** the DER prefix of an Ed25519 SubjectPublicKeyInfo: 12 bytes, then the 32-byte key */
const ED25519_SPKI_PREFIX = "302a300506032b6570032100";

export type P5LoadCode =
  | "SOURCE_NOT_UTF8_JSON"
  | "EXCHANGE_DRAFT_REFUSED"
  | "SCHEMA_INVALID"
  | "RECIPE_PRODUCER_SLOT_CARRIES_VALUE"
  | "IDENTITY_DISAGREES"
  | "PC_ID_DISAGREES"
  | "STATIC_KEY_CLASSED_TWICE"
  | "STATIC_KEY_NOT_NATIVE"
  | "RECIPE_SET_INCOMPLETE"
  | "RECIPE_KIND_DISAGREES"
  | "RECIPE_STATIC_REDECLARED"
  | "TIMING_INVALID"
  | "CONSTITUTION_INVALID"
  | "SIGNER_INVALID"
  | "LEDGER_DISAGREES"
  | "Q13_RECIPE_INVALID"
  | "PC_SOURCE_RECIPE_INVALID"
  | "RECIPE_CONTRACT_INCOMPLETE"
  | "ORIGINAL_PIN_CHANGED";

/**
 * The two dependencies of the SECOND Q13 group that are not recipe ids but exact ratified dependency statements, bound byte-for-byte to the
 * amended source draft (a conformance test pins them against the retained exact bytes). The first says the second group depends on the
 * FIRST group's own original scope receipt, version 1, at the same canonical instant; the second says it reverifies every first-group
 * dependency over the unchanged original opening cut. They are the only prose the loader treats as typed, and only by exact equality.
 */
export const P5_Q13_SCOPE_RECEIPT_PREDECESSOR =
  "first original scope receipt, version 1, same canonical instant";
export const P5_Q13_UNCHANGED_CUT_PREDECESSOR =
  "reverify all first-group dependencies and unchanged original opening cut";

/**
 * Fields of the typed recipes that are STILL PROSE ONLY: present, never interpreted, never a gate. They are HOLD, expressly: nothing in this
 * verdict claims the whole roster, a phase wording, an acceptance, a proof or a replay statement as validated.
 */
export const P5_HELD_RECIPE_FIELDS: readonly string[] = [
  "Q01.operation, Q01.epoch, Q01.availability, Q01.proof, Q01.requires beyond its typed ids",
  "Q07.operation, Q07.epoch, Q07.availability, Q07.proof, Q07.requires beyond Q04 and Q06",
  "Q13.operation, Q13.epoch, Q13.availability, Q13.proof, Q13.writes_role, Q13.replay",
  "Q13.requires beyond Q01, Q06, Q07, Q09",
  "Q13.publication_groups[0].requires beyond Q01, Q06, Q07, Q09 (declaration, authenticated opening phase and prestate: prose)",
  "Q13.publication_groups[1].requires beyond the scope-receipt and unchanged-cut dependencies",
  "Q13.publication_groups[*].acceptance",
  "Q13.source_rule.authority",
];

export interface P5LoadRefusal {
  readonly code: P5LoadCode;
  readonly message: string;
  readonly path?: string;
}

/**
 * What a successful load IS and is not. It is a bounded INTAKE verdict for Package A's own indispensable source (identity, static source,
 * timing, constitution, signer, chronology, ledger, the PC-source binding recipe and the Q13 pair), never a strict-success, adoptable or
 * QV-1 verdict: every other recipe and every other input has no complete typed contract and is listed here as HOLD, so nothing a placeholder,
 * `{}` or free prose carries can earn QV-1, and no caller can read this as permission to adopt.
 */
export interface P5IntakeVerdict {
  readonly verdict: "BOUNDED_INTAKE_QV1_HOLD";
  readonly adoptable: false;
  readonly qv1: "HOLD";
  /** the recipes with a complete typed contract validated here */
  readonly typed_recipes: readonly string[];
  /** the recipes with NO complete typed contract: explicit HOLD / INCOMPLETE, in order */
  readonly hold_recipes: readonly string[];
  /** producer inputs and sections that are present but not typed or interpreted here: HOLD */
  readonly unvalidated_inputs: readonly string[];
  /** fields of the typed recipes that are still prose only: present, never interpreted, expressly HOLD (no whole-roster PASS is claimed) */
  readonly held_fields: readonly string[];
}

export interface LoadedP5Profile {
  /** the bounded verdict: never adoptable, never QV-1 */
  readonly intake: P5IntakeVerdict;
  readonly profile: P5WorkshopOpeningProfile;
  /** SHA-256 of the exact raw bytes: the identity an adoption would pin */
  readonly raw_sha256: string;
  /** the native handling-duration source, DERIVED from the authored timing section (never stored a second time) */
  readonly timing: PickupHandlingDurationSource;
  readonly q13: { readonly premises: Q13Premises; readonly declaration: Q13Declaration };
}

export type P5LoadResult =
  | { readonly ok: true; readonly value: LoadedP5Profile }
  | { readonly ok: false; readonly refusals: readonly P5LoadRefusal[] };

const R = (code: P5LoadCode, message: string, path?: string): P5LoadRefusal => ({
  code,
  message,
  ...(path !== undefined ? { path } : {}),
});

/** The key id of an Ed25519 SPKI: the lowercase SHA-256 of its DER, or undefined for anything but a strict canonical Ed25519 SPKI. */
export function p5SignerKeyId(spkiBase64: string): string | undefined {
  if (!strictEd25519Key(spkiBase64)) return undefined;
  const der = Buffer.from(spkiBase64, "base64");
  if (der.length !== 44 || der.subarray(0, 12).toString("hex") !== ED25519_SPKI_PREFIX)
    return undefined;
  return createHash("sha256").update(der).digest("hex");
}

/**
 * The ONE pure mapping from the authored timing section to the native duration source (BLUE ruling 1). No default, no second copy: the
 * four technical identifiers are fixed names; every other field is read from the authored section or the authored production start.
 */
export function deriveP5HandlingDurationSource(
  profile: P5WorkshopOpeningProfile,
): PickupHandlingDurationSource {
  const timing = profile.static_exact[3].value;
  const start = profile.producer_original_inputs.production_start.transformation;
  return {
    schema_version: 1,
    source_id: timing.id,
    premises: {
      scenario_id: profile.profile_id,
      object: { output_class: start.output_class, condition: start.output_condition },
      pickup_position: P5_TIMING_PICKUP_POSITION,
      ordinary_means: P5_TIMING_ORDINARY_MEANS,
      conditions: Object.entries(timing.physical_pins)
        .map(([k, v]) => `${k}:${String(v)}`)
        .sort(),
    },
    unit: timing.clock_unit,
    reference: {
      start: { boundary: P5_TIMING_START_BOUNDARY, at: timing.reference_start },
      end: { boundary: P5_TIMING_END_BOUNDARY, at: timing.reference_end },
    },
    band: {
      context_band: timing.coarse_context_band,
      floor: timing.floor,
      basis: timing.floor_basis,
    },
    basis: timing.authored_beats
      .map((b) => `${b.from.value}-${b.to.value}: ${b.motion}`)
      .join(" | "),
  };
}

/**
 * The ORIGINAL authored facts of this one qualification profile, pinned exactly: the identities, the original timing and physical
 * premises, the starting chronology and ledger, the Q13 declaration's author, source, act and digest, and the ancestry (the original E and
 * the v4 ancestor, by digest). They are the values BLUE verified in the original E and the amended source draft; the custody tests pin
 * them against those very bytes. A source that changes any of them (a different clock origin, floor, physical pin, author, statement or
 * ancestor) is another source, not this profile, and is refused: it cannot be offered as the adopted identity.
 */
export const P5_ORIGINAL_PINS = Object.freeze({
  profile_id: "workshop-opening-p5-glassbell-v1",
  identity: Object.freeze({
    world: "p5-qualification-workshop-world",
    locus: "p5-workshop-bay",
    pc_slot: P5_WORKSHOP_PC_ID,
    institution: "p5-workshop-institution",
    release_office: "p5-workshop-release-keeper",
    holder: "p5-workshop-release-holder",
    demand: "p5-workshop-bracket-job",
    operation: "request:p5-workshop-bracket-job",
    conserved_reference: "durable:request:p5-workshop-bracket-job",
  }),
  clock_unit: "b3-qualification-in-world-second-v1",
  clock_origin: 0,
  timing: Object.freeze({
    id: "p5-one-bracket-handling-span-v1",
    coarse_context_band: "BRIEF_STATIONARY_ONE_OBJECT_HANDLING",
    reference_start: 0,
    reference_end: 5,
    D: 5,
    floor: 3,
    beats: Object.freeze([
      Object.freeze([0, 2]),
      Object.freeze([2, 3]),
      Object.freeze([3, 5]),
    ] as const),
    physical_pins: Object.freeze({
      reach_cm: 25,
      mass_g: 180,
      longest_edge_cm: 10,
      free_hands_used: 1,
      stationary: true,
      latch_or_tool: false,
      material_counterparty: false,
    }),
  }),
  production_start: Object.freeze({
    request_key: "economy/request/request:p5-workshop-bracket-job",
    reserve_id: "p5-workshop-bracket-stock",
    completion_at: 600,
    output_class: "bracket",
    output_condition: "finished",
  }),
  ledger: Object.freeze({
    ledger_id: "p5-workshop-local-demand-ledger",
    unit_class: "HUMAN_WORKSHOP_STAFF",
    bounded_unit_ids: Object.freeze(["p5-workshop-local-demand-carrier"]),
  }),
  q13: Object.freeze({
    author: "Sovereign, creator of Immortalis",
    original_source_id: "p5-workshop-original-founding-stipulations-v1",
    governing_order_id: "p5-workshop-opening-order-v1",
    author_act:
      "https://github.com/gamerelninorex-bit/Immortalis/issues/124#issuecomment-7600332001",
    author_act_form:
      "BLUE transcription of affirmative Sovereign chat approval, not a signed digital message",
    /** SHA-256 of the exact UTF-8 bytes of the authored workforce declaration */
    declaration_sha256: "30dbf748d279ea73f51e7c41b79cf7e9a1afb5224d449cbf0d442cbe9335b59a",
  }),
  ancestry: Object.freeze({
    original_e_file: "workshop-opening-p5-glassbell-v1-candidate.json",
    original_e_bytes: 67668,
    original_e_sha256: "39b1dd897a7be2f19cd97507a4705750f645a5c78af1a46159a4b3de154c27ac",
    v4_ancestor_profile: "workshop-opening-glassbell-v4",
    v4_ancestor_sha256: "cb39da2c4099526954ae182e4a206a627ad62cbb47f760b1c14c2d4612a4007b",
  }),
});

function pinChecks(p: P5WorkshopOpeningProfile): P5LoadRefusal[] {
  const out: P5LoadRefusal[] = [];
  const pins = P5_ORIGINAL_PINS;
  const changed = (ok: boolean, what: string, path: string) => {
    if (!ok)
      out.push(
        R("ORIGINAL_PIN_CHANGED", `${what}: this is not the original source's premise`, path),
      );
  };
  changed(p.profile_id === pins.profile_id, "the profile identity", "profile_id");
  for (const [k, v] of Object.entries(pins.identity))
    changed(
      (p.identity as Record<string, string>)[k] === v,
      `the identity's ${k}`,
      `identity.${k}`,
    );
  const t = p.static_exact[3].value;
  const tp = pins.timing;
  const at = (x: { unit: string; value: number }) => x.unit === pins.clock_unit;
  changed(
    t.id === tp.id &&
      t.clock_unit === pins.clock_unit &&
      t.coarse_context_band === tp.coarse_context_band,
    "the timing's identity, clock unit or context band",
    "static_exact[3]",
  );
  changed(
    at(t.reference_start) &&
      at(t.reference_end) &&
      at(t.D) &&
      at(t.floor) &&
      t.reference_start.value === tp.reference_start &&
      t.reference_end.value === tp.reference_end &&
      t.D.value === tp.D &&
      t.floor.value === tp.floor,
    "the timing's reference span, D or floor",
    "static_exact[3]",
  );
  changed(
    t.authored_beats.length === tp.beats.length &&
      t.authored_beats.every(
        (b, i) =>
          at(b.from) &&
          at(b.to) &&
          b.from.value === tp.beats[i]![0] &&
          b.to.value === tp.beats[i]![1],
      ),
    "the authored beats",
    "static_exact[3].authored_beats",
  );
  changed(
    canonicalEqual(t.physical_pins, tp.physical_pins),
    "the physical premises",
    "static_exact[3].physical_pins",
  );
  const inputs = p.producer_original_inputs;
  changed(
    inputs.chronology.time.unit === pins.clock_unit &&
      inputs.chronology.time.value === pins.clock_origin,
    "the starting chronology",
    "producer_original_inputs.chronology",
  );
  const ps = inputs.production_start;
  changed(
    ps.request_key === pins.production_start.request_key &&
      ps.reserve_id === pins.production_start.reserve_id &&
      ps.completion_at.unit === pins.clock_unit &&
      ps.completion_at.value === pins.production_start.completion_at &&
      ps.transformation.output_class === pins.production_start.output_class &&
      ps.transformation.output_condition === pins.production_start.output_condition,
    "the production start",
    "producer_original_inputs.production_start",
  );
  const ledger = inputs.population_ledger;
  changed(
    ledger.ledger_id === pins.ledger.ledger_id &&
      ledger.unit_class === pins.ledger.unit_class &&
      ledger.point.unit === pins.clock_unit &&
      ledger.point.value === pins.clock_origin &&
      JSON.stringify(ledger.units.map((u) => u.unit_id).sort()) ===
        JSON.stringify(pins.ledger.bounded_unit_ids),
    "the bounded workforce ledger",
    "producer_original_inputs.population_ledger",
  );
  const q = p.q13_adoption_input;
  changed(
    q.author === pins.q13.author &&
      q.original_source_id === pins.q13.original_source_id &&
      q.governing_order_id === pins.q13.governing_order_id &&
      q.author_act === pins.q13.author_act &&
      q.author_act_form === pins.q13.author_act_form &&
      q.source_ancestor_sha256 === pins.ancestry.original_e_sha256,
    "the Q13 declaration's author, source, act or ancestor",
    "q13_adoption_input",
  );
  changed(
    sha256Bytes(new TextEncoder().encode(inputs.workforce_scope.scope.statement)) ===
      pins.q13.declaration_sha256,
    "the authored workforce declaration (its digest)",
    "producer_original_inputs.workforce_scope.scope.statement",
  );
  const e = p.provenance.original_E;
  changed(
    e.file === pins.ancestry.original_e_file &&
      e.bytes === pins.ancestry.original_e_bytes &&
      e.sha256 === pins.ancestry.original_e_sha256 &&
      p.provenance.ancestor_profile === pins.ancestry.v4_ancestor_profile &&
      p.provenance.ancestor_sha256 === pins.ancestry.v4_ancestor_sha256,
    "the original ancestry (the original E and the v4 ancestor, by digest)",
    "provenance",
  );
  return out;
}

/** the producer inputs and sections the successor carries key-set-only: present, never typed or interpreted here (HOLD, never QV-1) */
const P5_UNTYPED_PRODUCER_INPUTS = [
  "chalk_source",
  "expected_workforce_case",
  "demand",
  "demand_terms",
  "reserve",
  "institution",
  "institution_original_source_binding",
  "offices",
  "scopes",
  "card_locator",
  "example_player_posture",
  "actual_actor_source",
  "expected_actor_job",
] as const;
const P5_UNTYPED_SECTIONS = [
  "expected_scenario",
  "build_prerequisites",
  "signer_and_original_receipt_requirements",
] as const;

const TEMPLATE = /\{[A-Z0-9_]+\}/u;

function crossChecks(p: P5WorkshopOpeningProfile): P5LoadRefusal[] {
  const out: P5LoadRefusal[] = [];
  const id = p.identity;
  const [world, locus, terms, timingEntry] = p.static_exact;
  const c = p.constitution;
  const q = p.q13_adoption_input;
  const s = p.signer;
  const disagree = (ok: boolean, what: string, path: string) => {
    if (!ok) out.push(R("IDENTITY_DISAGREES", what, path));
  };

  // identity: every statement of the same fact is one fact
  disagree(
    world.value.world_id === id.world,
    "the world profile is not the identity's world",
    "static_exact[0]",
  );
  disagree(
    world.key === `world/${id.world}/profile`,
    "the world profile key is not its world's slot",
    "static_exact[0].key",
  );
  disagree(
    locus.value.locus_id === id.locus && locus.value.world.entity_id === id.world,
    "the locus is not the identity's locus in its world",
    "static_exact[1]",
  );
  disagree(
    locus.key === `world/${id.world}/locus/${id.locus}`,
    "the locus key is not its slot",
    "static_exact[1].key",
  );
  disagree(
    c.scope.world_id === id.world && c.scope.locus_id === id.locus,
    "the constitution scope is not the identity's world and locus",
    "constitution.scope",
  );
  disagree(
    c.scope.demand_id === id.demand &&
      c.scope.request_id === id.operation &&
      c.scope.operation_id === id.operation &&
      c.scope.conserved_reference === id.conserved_reference,
    "the constitution scope does not name the identity's demand, operation and conserved reference",
    "constitution.scope",
  );
  disagree(
    c.institution_id === id.institution &&
      c.office_id === id.release_office &&
      c.initial_holder_id === id.holder,
    "the constitution's institution, office and holder are not the identity's",
    "constitution",
  );
  disagree(
    terms.value.institution_id === id.institution &&
      terms.value.office_id === id.release_office &&
      terms.value.initial_holder_id === id.holder,
    "the authored terms' institution, office and holder are not the identity's",
    "static_exact[2]",
  );
  disagree(
    terms.value.world_id === id.world &&
      terms.value.locus_id === id.locus &&
      terms.value.operation_id === id.operation &&
      terms.value.conserved_output_reference === id.conserved_reference,
    "the authored terms' world, locus, operation and conserved reference are not the identity's",
    "static_exact[2]",
  );
  disagree(
    terms.value.scope_binding_id === c.scope_binding_id && terms.value.purpose === c.source_purpose,
    "the authored terms' scope binding and purpose are not the constitution's",
    "static_exact[2]",
  );
  disagree(
    terms.value.authored_source_id === c.founding_source_id &&
      c.founding_source_id === q.original_source_id,
    "the authored source is not one source across the terms, the constitution and the Q13 input",
    "q13_adoption_input.original_source_id",
  );
  disagree(
    terms.value.governing_order_id === q.governing_order_id,
    "the governing order is not one order across the terms and the Q13 input",
    "q13_adoption_input.governing_order_id",
  );
  disagree(
    q.world === id.world && q.locus === id.locus,
    "the Q13 input does not bound the identity's locality",
    "q13_adoption_input",
  );
  disagree(
    p.producer_original_inputs.workforce_scope.world_id === id.world &&
      p.producer_original_inputs.workforce_scope.locus_id === id.locus,
    "the workforce declaration is not for the identity's locality",
    "producer_original_inputs.workforce_scope",
  );
  disagree(
    id.release_key === `gip/workshop-pickup-release/${id.world}/${id.operation}`,
    "the release key is not the one address its world and operation fix",
    "identity.release_key",
  );
  disagree(
    id.occupancy_key === `population-p5-pickup-occupancy/${id.pc_slot}`,
    "the occupancy key is not the one slot its PC fixes",
    "identity.occupancy_key",
  );

  // the PC: one fixed authored identity everywhere, never an expected slot standing in for an actual binding
  const pcs = [id.pc_slot, c.scope.pc_id, q.pc_slot, terms.value.eligible_pc_slot];
  if (pcs.some((x) => x !== P5_WORKSHOP_PC_ID))
    out.push(
      R(
        "PC_ID_DISAGREES",
        `the contract, constitution scope, identity and Q13 input must all name the one fixed PC ${P5_WORKSHOP_PC_ID}`,
        "identity.pc_slot",
      ),
    );

  // static key classes (D-4): the class of a key is decided only by static_exact, once
  const keys = p.static_exact.map((e) => e.key);
  if (new Set(keys).size !== keys.length)
    out.push(
      R("STATIC_KEY_CLASSED_TWICE", "a key is classed twice in the static source", "static_exact"),
    );
  for (const entry of [world, locus]) {
    const resolved = resolveKey(entry.key);
    if (!resolved || resolved.kind.id !== entry.kind || resolved.kind.owner !== entry.owner)
      out.push(
        R(
          "STATIC_KEY_NOT_NATIVE",
          "a native static source is not the registered kind and owner of its key",
          entry.key,
        ),
      );
  }

  // constitution: card, governing order, key
  const card = locus.value.constraints.find((k) => k.aspect === "pickup-terms-card");
  if (!card || sha256Bytes(new TextEncoder().encode(card.statement)) !== c.card.text_sha256)
    out.push(
      R(
        "CONSTITUTION_INVALID",
        "the constitution's card digest is not the SHA-256 of the authored card text",
        "constitution.card.text_sha256",
      ),
    );
  const order = resolveKey(c.governing_order_key);
  if (
    !order ||
    order.kind.id !== "gip_institution_identity" ||
    c.governing_order_key !== `gip/institution/${id.institution}/identity`
  )
    out.push(
      R(
        "CONSTITUTION_INVALID",
        "the governing order key is not the identity of this institution in the native institution kind",
        "constitution.governing_order_key",
      ),
    );

  // the signer: a strict canonical Ed25519 SPKI, whose key id is the one the constitution names
  const keyId = p5SignerKeyId(s.public_key_spki_der_base64);
  if (keyId === undefined)
    out.push(
      R(
        "SIGNER_INVALID",
        "the public key is not a strict canonical Ed25519 SubjectPublicKeyInfo",
        "signer.public_key_spki_der_base64",
      ),
    );
  else if (keyId !== s.signer_key_id_sha256_der || keyId !== c.signer_key_id)
    out.push(
      R(
        "SIGNER_INVALID",
        "the key id is not the lowercase SHA-256 of the key's DER, or the constitution names another",
        "signer.signer_key_id_sha256_der",
      ),
    );
  if (s.holder !== id.holder || s.office !== id.release_office || s.purpose !== c.source_purpose)
    out.push(
      R(
        "SIGNER_INVALID",
        "the signer's holder, office and purpose are not the constitution's",
        "signer",
      ),
    );
  if (s.gm_host_use_authorized)
    out.push(
      R(
        "SIGNER_INVALID",
        "a GM-host use of the release key is an adoption permission this source cannot assert",
        "signer.gm_host_use_authorized",
      ),
    );

  // timing: the pure derivation must parse natively and every authored part must agree
  const t = timingEntry.value;
  const times = [
    t.reference_start,
    t.reference_end,
    t.D,
    t.floor,
    ...t.authored_beats.flatMap((b) => [b.from, b.to]),
  ];
  if (times.some((x) => x.unit !== t.clock_unit))
    out.push(
      R("TIMING_INVALID", "every authored time is in the one clock unit", "static_exact[3]"),
    );
  else {
    if (t.D.value !== t.reference_end.value - t.reference_start.value)
      out.push(
        R(
          "TIMING_INVALID",
          "D is not exactly reference_end minus reference_start",
          "static_exact[3].D",
        ),
      );
    let at = t.reference_start.value;
    const contiguous = t.authored_beats.every((b) => {
      const ok = b.from.value === at && b.to.value > b.from.value;
      at = b.to.value;
      return ok;
    });
    if (!contiguous || at !== t.reference_end.value)
      out.push(
        R(
          "TIMING_INVALID",
          "the authored beats are not contiguous from the reference start to the reference end",
          "static_exact[3].authored_beats",
        ),
      );
    if (t.floor.value > t.D.value)
      out.push(R("TIMING_INVALID", "D is below the diegetic floor", "static_exact[3].floor"));
    if (p.producer_original_inputs.chronology.time.unit !== t.clock_unit)
      out.push(
        R(
          "TIMING_INVALID",
          "the starting chronology is not in the timing's clock unit",
          "producer_original_inputs.chronology",
        ),
      );
  }
  const native = PickupHandlingDurationSourceSchema.safeParse(deriveP5HandlingDurationSource(p));
  if (!native.success)
    out.push(
      R(
        "TIMING_INVALID",
        `the derived native duration source is refused: ${native.error.issues[0]?.message ?? "invalid"}`,
        "static_exact[3]",
      ),
    );

  // the bounded ledger: the authored ledger input (typed natively by the schema) is the one the Q13 input bounds
  const ledger = p.producer_original_inputs.population_ledger;
  const unitIds = ledger.units.map((u) => u.unit_id).sort();
  if (
    populationLedgerKey(ledger.ledger_id) !== q.ledger_slot ||
    ledger.world_id !== id.world ||
    ledger.locus_id !== id.locus ||
    JSON.stringify(unitIds) !== JSON.stringify(q.bounded_unit_ids)
  )
    out.push(
      R(
        "LEDGER_DISAGREES",
        "the authored ledger is not the exact ledger slot, locality and unit identities the Q13 input bounds",
        "q13_adoption_input",
      ),
    );
  if (unitIds.includes(id.pc_slot))
    out.push(
      R(
        "LEDGER_DISAGREES",
        "the PC is a counted unit of the bounded ledger",
        "producer_original_inputs.population_ledger",
      ),
    );
  return out;
}

function recipeChecks(p: P5WorkshopOpeningProfile): P5LoadRefusal[] {
  const out: P5LoadRefusal[] = [];
  const staticKeys = new Map(p.static_exact.map((e) => [e.key, e] as const));
  const ids = p.producer_original_recipes.map((r) => r.id);
  const wanted = Array.from({ length: 24 }, (_, i) => `Q${String(i + 1).padStart(2, "0")}`);
  if (ids.length !== wanted.length || wanted.some((w, i) => ids[i] !== w))
    out.push(
      R(
        "RECIPE_SET_INCOMPLETE",
        "the recipes are not exactly Q01 to Q24, once each, in order",
        "producer_original_recipes",
      ),
    );
  for (const recipe of p.producer_original_recipes) {
    const own = new Set<string>();
    for (const w of recipe.writes) {
      const path = `producer_original_recipes.${recipe.id}.writes`;
      if (own.has(w.slot))
        out.push(R("RECIPE_KIND_DISAGREES", "a recipe writes one slot twice", path));
      own.add(w.slot);
      const stat = staticKeys.get(w.slot);
      if (stat && (stat.owner !== w.owner || stat.kind !== w.kind || stat.kind !== w.facet))
        out.push(
          R(
            "RECIPE_STATIC_REDECLARED",
            "a static source key is re-declared under another owner, facet or kind",
            w.slot,
          ),
        );
      if (TEMPLATE.test(w.slot)) continue;
      const resolved = resolveKey(w.slot);
      if (!resolved) {
        out.push(
          R("RECIPE_KIND_DISAGREES", "a recipe slot is outside every registered key space", w.slot),
        );
        continue;
      }
      if (
        resolved.kind.owner !== w.owner ||
        resolved.kind.facet !== w.facet ||
        resolved.kind.id !== w.kind
      )
        out.push(
          R(
            "RECIPE_KIND_DISAGREES",
            "a recipe's owner, facet or kind disagrees with what the registry resolves the slot to",
            w.slot,
          ),
        );
    }
  }
  // Package A's typed recipe contracts (each is the exact write set and predecessor ids, never prose): Q01 (the static world and locus),
  // Q07 (the PC-source binding recipe: the original PC's binding, custody and standing ledger, all of THIS PC) and Q13 (below)
  const byId = new Map(p.producer_original_recipes.map((r) => [r.id, r] as const));
  const sameWrites = (
    actual: readonly { owner: string; facet: string; kind: string; slot: string }[],
    expected: readonly { owner: string; facet: string; kind: string; slot: string }[],
  ) => actual.length === expected.length && expected.every((e, i) => canonicalEqual(actual[i], e));
  const predecessors = (
    recipe: { requires: readonly string[] } | undefined,
    ids: readonly string[],
  ) => recipe !== undefined && ids.every((id, i) => recipe.requires[i] === id);
  const q01 = byId.get("Q01");
  if (
    !q01 ||
    !sameWrites(q01.writes, [
      {
        owner: "world_state",
        facet: "world_profile",
        kind: "world_profile",
        slot: p.static_exact[0].key,
      },
      {
        owner: "world_state",
        facet: "world_locus",
        kind: "world_locus",
        slot: p.static_exact[1].key,
      },
    ])
  )
    out.push(
      R(
        "RECIPE_CONTRACT_INCOMPLETE",
        "Q01 is not exactly the publication of the two static source keys (world profile, then locus)",
        "producer_original_recipes.Q01",
      ),
    );
  const pc = p.identity.pc_slot;
  const q07 = byId.get("Q07");
  if (
    !q07 ||
    !sameWrites(q07.writes, [
      {
        owner: "referee_adjudication_kernel",
        facet: "referee_provenance",
        kind: "referee_decision",
        slot: "referee/{IR_DECISION}/decision",
      },
      {
        owner: "pc_existence",
        facet: "standing_instruction_ledger",
        kind: "pc_standing_instruction_ledger_version",
        slot: pcStandingLedgerVersionKey(pc, 1),
      },
      {
        owner: "pc_existence",
        facet: "standing_instruction_ledger",
        kind: "pc_standing_instruction_ledger_head",
        slot: pcStandingLedgerHeadKey(pc),
      },
      {
        owner: "role_registry",
        facet: "player_character_binding",
        kind: "player_character_binding",
        slot: PLAYER_CHARACTER_BINDING_KEY,
      },
      {
        owner: "referee_adjudication_kernel",
        facet: "referee_provenance",
        kind: "referee_decision",
        slot: "referee/{PLACEMENT_DECISION}/decision",
      },
      {
        owner: "world_state",
        facet: "world_fallback_physical_entity",
        kind: "world_pc_locus_custody",
        slot: worldPcLocusCustodyKey(pc),
      },
    ]) ||
    !predecessors(q07, ["Q04", "Q06"])
  )
    out.push(
      R(
        "PC_SOURCE_RECIPE_INVALID",
        "the PC-source binding recipe (Q07) is missing or does not bind THIS PC's original binding, custody and standing ledger, after Q04 and Q06",
        "producer_original_recipes.Q07",
      ),
    );
  if (p.producer_original_inputs.actual_original_pc_source.pc_id !== pc)
    out.push(
      R(
        "PC_SOURCE_RECIPE_INVALID",
        "the PC-source binding recipe names another PC than the identity's",
        "producer_original_inputs.actual_original_pc_source.pc_id",
      ),
    );
  // Q13: exactly the ratified pair, on exactly the two slots, under the registered rule's identity. Every typed part of BOTH groups is bound
  // to the canonical whole-group write and to the other group: owners, facets, kinds, slots, versions and the dependency order. A field
  // that is still only prose is not checked here and is listed as HOLD (P5_HELD_RECIPE_FIELDS), never as validated.
  const q13 = p.producer_original_recipes.find((r) => r.id === "Q13");
  const scopeKey = popWorkforceScopeKey(p.identity.world, p.identity.locus);
  const repKey = popPcRepresentationKey(p.identity.pc_slot);
  const groups = q13?.publication_groups;
  const SCOPE = {
    owner: "population",
    facet: "population_workforce_scope",
    kind: "population_workforce_scope",
    slot: scopeKey,
  } as const;
  const REPRESENTATION = {
    owner: "population",
    facet: "population_pc_occupancy",
    kind: "population_pc_representation",
    slot: repKey,
  } as const;
  const q13Refusal = (message: string, path: string) =>
    out.push(R("Q13_RECIPE_INVALID", message, `producer_original_recipes.Q13${path}`));
  if (!q13 || !groups || groups.length !== 2) {
    q13Refusal(
      "Q13 is not exactly the two ratified single-write publication groups on the two slots of this identity",
      "",
    );
  } else {
    const first = groups[0]!;
    const second = groups[1]!;
    if (!sameWrites(q13.writes, [SCOPE, REPRESENTATION]))
      q13Refusal(
        "the Q13 milestone's finite write list is not exactly the scope write then the representation write (owner, facet, kind, slot)",
        ".writes",
      );
    // each group: its own operation, its OWN owner and facet, and exactly one nested write that is the canonical whole-group write
    for (const [index, group, operation, expected] of [
      [0, first, P5_Q13_SCOPE_OPERATION, SCOPE],
      [1, second, P5_Q13_REPRESENTATION_OPERATION, REPRESENTATION],
    ] as const) {
      const at = `.publication_groups[${index}]`;
      if (group.operation !== operation)
        q13Refusal(
          `Q13 group ${index + 1} is not the ratified ${index === 0 ? "scope" : "representation"} operation, in order`,
          `${at}.operation`,
        );
      if (group.owner !== expected.owner || group.facet !== expected.facet)
        q13Refusal(
          `Q13 group ${index + 1} is not owned by the Population owner on its ratified facet`,
          `${at}.owner`,
        );
      const nested = group.writes[0]!;
      if (
        group.writes.length !== 1 ||
        nested.expected_version !== 0 ||
        !canonicalEqual(
          { owner: nested.owner, facet: nested.facet, kind: nested.kind, slot: nested.slot },
          expected,
        )
      )
        q13Refusal(
          `Q13 group ${index + 1}'s one nested write is not exactly the canonical whole-group write (owner, facet, kind, slot) at expected version 0`,
          `${at}.writes[0]`,
        );
      else if (nested.owner !== group.owner || nested.facet !== group.facet)
        q13Refusal(
          `Q13 group ${index + 1}'s nested write contradicts its own group's owner or facet`,
          `${at}.writes[0]`,
        );
    }
    // dependencies: the first group and the milestone depend on exactly Q01, Q06, Q07, Q09 (in order); the second depends on the FIRST group's own
    // original scope receipt at the same instant, and reverifies the unchanged cut — it never repeats the first group's dependencies as its own
    if (!predecessors(q13, ["Q01", "Q06", "Q07", "Q09"]))
      q13Refusal("the Q13 milestone does not follow Q01, Q06, Q07 and Q09, in order", ".requires");
    if (!predecessors(first, ["Q01", "Q06", "Q07", "Q09"]))
      q13Refusal(
        "Q13 group 1 does not depend on Q01, Q06, Q07 and Q09, in order",
        ".publication_groups[0].requires",
      );
    if (
      second.requires[0] !== P5_Q13_SCOPE_RECEIPT_PREDECESSOR ||
      second.requires[1] !== P5_Q13_UNCHANGED_CUT_PREDECESSOR
    )
      q13Refusal(
        "Q13 group 2 does not depend, first, on the first original scope receipt (version 1, same canonical instant) and, second, on the reverified first-group dependencies over the unchanged original opening cut",
        ".publication_groups[1].requires",
      );
    for (const [path, requires] of [
      [".requires", q13.requires],
      [".publication_groups[0].requires", first.requires],
    ] as const)
      if (
        requires.includes(P5_Q13_SCOPE_RECEIPT_PREDECESSOR) ||
        requires.includes(P5_Q13_UNCHANGED_CUT_PREDECESSOR)
      )
        q13Refusal(
          "the first group (and the milestone) cannot depend on the second group's own scope-receipt or unchanged-cut dependency",
          path,
        );
  }
  const rule = q13?.source_rule;
  if (
    !rule ||
    rule.working_symbol !== P5_Q13_RULE_NAME ||
    rule.actual_registered_rule_identity !== sha256Canonical(P5_Q13_ORIGINAL_POPULATION_RULE)
  )
    out.push(
      R(
        "Q13_RECIPE_INVALID",
        "Q13's source rule is not the registered P5_Q13_ORIGINAL_POPULATION_RULE by its identity",
        "producer_original_recipes.Q13.source_rule",
      ),
    );
  const ex = p.closed_roster.q13_slot_exclusivity;
  if (
    ex.slots[0] !== scopeKey ||
    ex.slots[1] !== repKey ||
    ex.only_permitted_groups[0] !== P5_Q13_SCOPE_OPERATION ||
    ex.only_permitted_groups[1] !== P5_Q13_REPRESENTATION_OPERATION
  )
    out.push(
      R(
        "Q13_RECIPE_INVALID",
        "the slot exclusivity is not exactly the two slots and the two permitted operations",
        "closed_roster.q13_slot_exclusivity",
      ),
    );
  return out;
}

/** a producer-valued slot is never legal: a recipe write that carries a value (or values) is refused by name before the strict schema reports it */
function carriedValue(raw: unknown): string | undefined {
  const recipes = (raw as { producer_original_recipes?: unknown })?.producer_original_recipes;
  if (!Array.isArray(recipes)) return undefined;
  for (const r of recipes as { id?: unknown; writes?: unknown }[]) {
    if (!Array.isArray(r?.writes)) continue;
    for (const w of r.writes as Record<string, unknown>[])
      if (w && typeof w === "object" && ("value" in w || "values" in w))
        return `${String(r.id)}:${String(w.slot)}`;
  }
  return undefined;
}

/** The loader. Pure over the bytes: no clock, no store, no key. */
export function loadP5WorkshopProfile(bytes: Uint8Array): P5LoadResult {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf)
    return {
      ok: false,
      refusals: [R("SOURCE_NOT_UTF8_JSON", "the source is UTF-8 WITHOUT a byte-order mark")],
    };
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return { ok: false, refusals: [R("SOURCE_NOT_UTF8_JSON", "the source is not UTF-8 JSON")] };
  }
  const format = (raw as { packet_format?: unknown; schema?: unknown } | null)?.packet_format;
  if (
    typeof format === "string" &&
    (P5_EXCHANGE_DRAFT_FORMATS as readonly string[]).includes(format)
  )
    return {
      ok: false,
      refusals: [
        R(
          "EXCHANGE_DRAFT_REFUSED",
          "an exchange draft is candidate material, never an installed or adoptable source",
          "packet_format",
        ),
      ],
    };
  const value = carriedValue(raw);
  if (value !== undefined)
    return {
      ok: false,
      refusals: [
        R(
          "RECIPE_PRODUCER_SLOT_CARRIES_VALUE",
          "a producer-original slot carries a value: only a static source key can be a publication of fixed content",
          value,
        ),
      ],
    };
  const parsed = P5WorkshopOpeningProfileSchema.safeParse(raw);
  if (!parsed.success)
    return {
      ok: false,
      refusals: parsed.error.issues
        .slice(0, 8)
        .map((i) => R("SCHEMA_INVALID", i.message, i.path.join("."))),
    };
  const p = parsed.data;
  // every key-set-only section must be PRESENT (an absent section is not an empty one)
  const missing = [
    "expected_scenario",
    "build_prerequisites",
    "signer_and_original_receipt_requirements",
  ].filter((k) => !(k in (raw as object)));
  const refusals = [
    ...missing.map((k) => R("SCHEMA_INVALID", "a required section is absent", k)),
    ...crossChecks(p),
    ...pinChecks(p),
    ...recipeChecks(p),
  ];
  if (refusals.length > 0) return { ok: false, refusals };
  const typed = ["Q01", "Q07", "Q13"];
  return {
    ok: true,
    value: {
      intake: {
        verdict: "BOUNDED_INTAKE_QV1_HOLD",
        adoptable: false,
        qv1: "HOLD",
        typed_recipes: typed,
        hold_recipes: p.producer_original_recipes
          .map((r) => r.id)
          .filter((id) => !typed.includes(id)),
        unvalidated_inputs: [
          ...P5_UNTYPED_PRODUCER_INPUTS.map((k) => `producer_original_inputs.${k}`),
          ...P5_UNTYPED_SECTIONS,
        ],
        held_fields: P5_HELD_RECIPE_FIELDS,
      },
      profile: p,
      raw_sha256: sha256Bytes(bytes),
      timing: deriveP5HandlingDurationSource(p),
      q13: {
        premises: {
          locality: { world_id: p.identity.world, locus_id: p.identity.locus },
          pc_id: p.identity.pc_slot,
          required_ledger_key: p.q13_adoption_input.ledger_slot,
          bounded_unit_ids: p.q13_adoption_input.bounded_unit_ids,
        },
        declaration: { statement: p.producer_original_inputs.workforce_scope.scope.statement },
      },
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Adoption: the EMPTY table lives in the commit perimeter (the one trust root); it is only named here.
// ---------------------------------------------------------------------------------------------

export {
  P5_ADOPTION_TABLE,
  p5AdoptedCampaignId,
  p5AdoptionForCampaign,
  type P5AdoptionRow,
} from "../commit/p5-perimeter.ts";
