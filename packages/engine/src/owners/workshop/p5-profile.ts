import { createHash } from "node:crypto";
import {
  EstablishLedgerInputSchema,
  P5_EXCHANGE_DRAFT_FORMATS,
  P5WorkshopOpeningProfileSchema,
  PickupHandlingDurationSourceSchema,
  popPcRepresentationKey,
  popWorkforceScopeKey,
  populationLedgerKey,
  type P5WorkshopOpeningProfile,
  type PickupHandlingDurationSource,
} from "@immortalis/contracts";
import { sha256Canonical } from "../../hash.ts";
import { strictEd25519Key } from "../../ms-setup/protocol.ts";
import {
  P5_Q13_REPRESENTATION_OPERATION,
  P5_Q13_SCOPE_OPERATION,
} from "../../population/p5-q13-producer.ts";
import type { Q13Declaration, Q13Premises } from "../../population/p5-q13-accounting.ts";
import { p5Q13AdoptedAdmission } from "../admission.ts";
import { P5_ADOPTED_CAMPAIGN_PREFIX } from "../../commit/p5-perimeter.ts";
import type { P5Q13Binding } from "../p5-q13-admission.ts";
import { P5_Q13_ORIGINAL_POPULATION_RULE, P5_Q13_RULE_NAME } from "../p5-q13-rule.ts";
import { resolveKey } from "../registry.ts";
import type { WriteAdmission } from "../../commit/campaign-core.ts";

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

/** the one fixed authored PC identity of this profile: contract, constitution scope, identity and Q13 must all name it */
export const P5_WORKSHOP_PC_ID = "pc-p5-workshop-visitor";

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
  | "Q13_RECIPE_INVALID";

export interface P5LoadRefusal {
  readonly code: P5LoadCode;
  readonly message: string;
  readonly path?: string;
}

export interface LoadedP5Profile {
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
    const chronology = p.producer_original_inputs.chronology as
      { time?: { unit?: unknown } } | undefined;
    if (chronology?.time?.unit !== t.clock_unit)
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

  // the bounded ledger: the authored ledger input is the one the Q13 input bounds
  const ledger = EstablishLedgerInputSchema.safeParse(p.producer_original_inputs.population_ledger);
  if (!ledger.success)
    out.push(
      R(
        "LEDGER_DISAGREES",
        "the authored population ledger is not a native ledger establishment",
        "producer_original_inputs.population_ledger",
      ),
    );
  else {
    const unitIds = ledger.data.units.map((u) => u.unit_id).sort();
    if (
      populationLedgerKey(ledger.data.ledger_id) !== q.ledger_slot ||
      ledger.data.world_id !== id.world ||
      ledger.data.locus_id !== id.locus ||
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
  }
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
  // Q13: exactly the ratified pair, on exactly the two slots, under the registered rule's identity
  const q13 = p.producer_original_recipes.find((r) => r.id === "Q13");
  const scopeKey = popWorkforceScopeKey(p.identity.world, p.identity.locus);
  const repKey = popPcRepresentationKey(p.identity.pc_slot);
  const groups = q13?.publication_groups;
  if (
    !q13 ||
    !groups ||
    groups.length !== 2 ||
    groups[0]!.operation !== P5_Q13_SCOPE_OPERATION ||
    groups[1]!.operation !== P5_Q13_REPRESENTATION_OPERATION ||
    groups[0]!.writes[0]!.slot !== scopeKey ||
    groups[0]!.writes[0]!.kind !== "population_workforce_scope" ||
    groups[0]!.facet !== "population_workforce_scope" ||
    groups[1]!.writes[0]!.slot !== repKey ||
    groups[1]!.writes[0]!.kind !== "population_pc_representation" ||
    groups[1]!.facet !== "population_pc_occupancy" ||
    q13.writes.length !== 2 ||
    q13.writes[0]!.slot !== scopeKey ||
    q13.writes[1]!.slot !== repKey
  )
    out.push(
      R(
        "Q13_RECIPE_INVALID",
        "Q13 is not exactly the two ratified single-write publication groups on the two slots of this identity",
        "producer_original_recipes.Q13",
      ),
    );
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
    "provenance",
    "expected_scenario",
    "build_prerequisites",
    "signer_and_original_receipt_requirements",
  ].filter((k) => !(k in (raw as object)));
  const refusals = [
    ...missing.map((k) => R("SCHEMA_INVALID", "a required section is absent", k)),
    ...crossChecks(p),
    ...recipeChecks(p),
  ];
  if (refusals.length > 0) return { ok: false, refusals };
  return {
    ok: true,
    value: {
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
// Adoption: the EMPTY table, and the identity that exists only for a row.
// ---------------------------------------------------------------------------------------------

/**
 * One adopted P5 profile: the exact id and raw digest of the adopted bytes, the author and source of the adoption, the pinned signer
 * key and the Q13 bindings. A row exists only by a separate adoption act that is NOT part of Package A.
 */
export interface P5AdoptionRow {
  readonly profile_id: string;
  readonly raw_sha256: string;
  readonly author: string;
  readonly source: string;
  /** the lowercase SHA-256 of the adopted signer's SPKI DER */
  readonly signer_key_id: string;
  readonly pc_id: string;
  readonly locality: { readonly world_id: string; readonly locus_id: string };
  readonly ledger_slot: string;
  readonly bounded_unit_ids: readonly string[];
  readonly declaration_statement: string;
}

/** EMPTY. A profile is adopted only by an explicit, separately authorized act that adds a row here; this build adds none. */
export const P5_ADOPTION_TABLE: readonly P5AdoptionRow[] = Object.freeze([]);

/** the campaign identity an adopted row fixes: never a `fixture:` identity, and yielded only by a row */
export const p5AdoptedCampaignId = (row: P5AdoptionRow): string =>
  `${P5_ADOPTED_CAMPAIGN_PREFIX}${row.profile_id}:${row.raw_sha256}`;

/** the row of an adopted campaign identity, or undefined: with an empty table there is none, for any identity */
export function p5AdoptionForCampaign(
  campaignId: string,
  table: readonly P5AdoptionRow[] = P5_ADOPTION_TABLE,
): P5AdoptionRow | undefined {
  return table.find((row) => p5AdoptedCampaignId(row) === campaignId);
}

export const p5BindingOf = (row: P5AdoptionRow): P5Q13Binding => ({
  campaign_id: p5AdoptedCampaignId(row),
  profile_sha256: row.raw_sha256,
  premises: {
    locality: row.locality,
    pc_id: row.pc_id,
    required_ledger_key: row.ledger_slot,
    bounded_unit_ids: row.bounded_unit_ids,
  },
  declaration: { statement: row.declaration_statement },
});

/**
 * The adoption-gated production composition: the admission of an adopted opening, or undefined when no adopted row names the campaign.
 * Nothing calls it, and the table is empty, so it yields nothing for every identity; a caller that gets undefined for a P5-bound
 * identity has no admission, and the commit core's perimeter refuses every group of such a campaign.
 */
export function p5AdoptedAdmissionFor(
  campaignId: string,
  table: readonly P5AdoptionRow[] = P5_ADOPTION_TABLE,
): WriteAdmission | undefined {
  const row = p5AdoptionForCampaign(campaignId, table);
  return row ? p5Q13AdoptedAdmission(p5BindingOf(row)) : undefined;
}
