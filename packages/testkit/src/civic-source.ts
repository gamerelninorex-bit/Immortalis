import { createHash, generateKeyPairSync, sign } from "node:crypto";
import {
  CIVIC_P0_ACTIVITY_ID,
  CIVIC_P0_ACTOR_SLOT_KEY,
  CIVIC_P0_BIOGRAPHY_ASPECT,
  CIVIC_P0_CAPABILITY_ID,
  CIVIC_P0_CHARTER_ASPECT,
  CIVIC_P0_FIXTURE_METHOD,
  CIVIC_P0_GIP_SLOT_KEY,
  CIVIC_P0_INSTITUTION_ID,
  CIVIC_P0_OFFICE_ID,
  CIVIC_P0_OPERATION_ACTOR,
  CIVIC_P0_OPERATION_COMPETENCE,
  CIVIC_P0_ORDER_ID,
  CIVIC_P0_PROFILE,
  CIVIC_P0_SCOPE_BINDING_ID,
  CIVIC_P0_SOURCE_FORMAT,
  CIVIC_EXCLUSION_FIELDS,
  InitialLocalityCompletionSchema,
  PlayerCharacterBindingSchema,
  PLAYER_CHARACTER_BINDING_KEY,
  actorCapabilityBasisKey,
  canonicalJson,
  initialLocalityCompletionKey,
  namedActorExistenceBasisKey,
  worldProfileKey,
  type CivicActorDeclaration,
  type CivicActorSourceEnvelope,
  type CivicGipDeclaration,
  type CivicGipSourceEnvelope,
  type CivicPin,
  type CivicSpan,
  type OwnerFact,
} from "@immortalis/contracts";
import {
  collectSpans,
  sha256Canonical,
  descriptor,
  msActorId,
  msCompletionDigest,
  type CivicSourceTrust,
} from "@immortalis/engine";

/**
 * TESTKIT ONLY. The independent ACT-1B / CIVIC-1A P0 fixture source principal, the exact authored T1 seed (executable lowering section 2,
 * test-author source premises, not verified human or live data), and builders that locate every Span in the ACTUAL admitted bytes. There
 * is no production-positive factory: production enrols no civic source trust at all.
 */

/** The exact seed premise (lowering section 2). */
export const CIVIC_SEED_PREMISE =
  "SYNTHETIC FIXTURE: an original, bounded woodlot clearing. The clearing is stewarded by the civic-v1-stewardship institution under the original civic-v1-charter. The sole existing office is civic-v1-steward. One named non-player steward holds that office at the clearing. The original charter, biography and initial context are specified in the setting constraints.";
/** The `civic-charter` constraint, in order (lowering section 2). */
export const CIVIC_SEED_CHARTER =
  "The civic-v1-stewardship institution continues under the original civic-v1-charter. Its sole office civic-v1-steward is held by the one existing steward in this clearing. Under that one uncontested charter the office may grant one visitor permission to pitch a temporary shelter in this clearing. This permission does not transfer materials, land, source claims, custody or ownership and is not a command to act. The scope binding civic-v1-shelter-scope concerns this clearing, the visitor and the activity civic-pitch-shelter only. The steward has discretion to grant or refuse. No other order applies to this question; no concurrence, review, veto, override, additional condition, promulgation, individual notice requirement, expiration, sunset or competing claim applies. The original authority is active. The power is to grant permission to pitch a temporary shelter in this clearing. The duty is to keep the clearing usable for future visitors. The original selection rule is appointment by the institution under the charter. The original succession rule is that a successor would be appointed by the institution under the charter. The original removal rule is removal by the institution under the charter. No selection, succession or removal is at issue.";
/** The `civic-steward-biography` constraint, in order (lowering section 2). */
export const CIVIC_SEED_BIOGRAPHY =
  "The one steward was trained in the common spoken language and has used it independently and dependably every day for years in ordinary conversations with visitors, with mature independently usable competence and no extraordinary mastery. The steward personally knows the original charter and the duty to keep the clearing usable for future visitors from the original appointment and ordinary practice. The steward is cautious, order-oriented and generous. The steward wants to preserve the clearing for future visitors and also wants to be helpful to travellers. The steward has personally undertaken to keep this clearing usable for future visitors even when they are absent; this obligation concerns the clearing and does not require another named actor. The steward has no other material personal commitment, relationship, loyalty, obligation, temporary condition, recent event or initial belief material to this single question beyond those stated. There is no known material impediment to ordinary conversation at initial setup; no health owner fact or universal absence is asserted.";
/** The single actor leaf, `selection.actors.constraints[0]` (lowering section 2). */
export const CIVIC_SEED_LEAF = "One existing steward of civic-v1-steward at this clearing.";

/** The civic fixture's own identities: an invented woodlot clearing, nothing of any other fixture world. */
export const CIVIC_CAMPAIGN_ID = "campaign-civic-clearing";
export const CIVIC_WORLD_ID = "world-civic-clearing";
export const CIVIC_LOCUS_ID = "locus-civic-clearing";
export const CIVIC_PC_ID = "pc-civic-visitor";
export const CIVIC_SOURCE_KEY = "src-civic-firewood-1";
export const CIVIC_LOCUS_DESIGNATION = "The woodlot clearing";
export const CIVIC_CANON =
  "The woodlot clearing is an invented place; its trees, deadfall and stacked firewood are as authored here.";
export const CIVIC_SOURCE_STATEMENT =
  "Forty lengths of split firewood are stacked at the edge of the clearing.";
export const CIVIC_SOURCE_ACCESS = {
  aspect: "reach",
  statement: "Every stacked length can be reached on foot across the clearing floor.",
} as const;
/** The visitor B the original setup places in the clearing: what the player authors, coherent with the clearing and the one visitor question. */
export const CIVIC_PC_WORDS = {
  identity: "Ilsa Quill, a human wayfarer of about forty winters",
  contact: "A weathered traveller in a rain-dark cloak who speaks the common tongue",
  embodiment: "One ordinary human body",
  continuity: "I remain myself for as long as I live; when my body dies I am dead.",
  possession: "A folded canvas tarpaulin and a coil of rope",
  presence:
    "I am originally present in the woodlot clearing, a traveller who has just arrived at it.",
} as const;

/**
 * The complete authored original setting document of the civic fixture (a fresh copy each call): ONE coherent invented woodlot clearing.
 * The world canon, the premise and the two ratified constraints (exact, in order), the locus designation and the one finite source all
 * describe that clearing, and nothing in it is inherited from another fixture world. The shipped locality admission commits it unchanged.
 */
export function civicSetupDocument() {
  return {
    format: "immortalis-original-locality-setup",
    format_version: 1,
    world: {
      world_id: CIVIC_WORLD_ID,
      premise: CIVIC_SEED_PREMISE,
      reference_causal_basis: { mode: "ORIGINAL", established_canon: CIVIC_CANON },
      material_world_law_departures: [] as unknown[],
      insertion_supporting_constraints: [
        { aspect: CIVIC_P0_CHARTER_ASPECT, statement: CIVIC_SEED_CHARTER },
        { aspect: CIVIC_P0_BIOGRAPHY_ASPECT, statement: CIVIC_SEED_BIOGRAPHY },
      ],
    },
    locus: {
      world_id: CIVIC_WORLD_ID,
      locus_id: CIVIC_LOCUS_ID,
      designation: CIVIC_LOCUS_DESIGNATION,
      constraints: [] as unknown[],
    },
    source: {
      source_key: CIVIC_SOURCE_KEY,
      world_id: CIVIC_WORLD_ID,
      locus_id: CIVIC_LOCUS_ID,
      dimension: "ground-surface",
      material_class: "split-firewood",
      quantity: { amount: 40, unit: "length" },
      access_facts: [{ ...CIVIC_SOURCE_ACCESS }],
      statement: CIVIC_SOURCE_STATEMENT,
    },
  };
}

/** Simulated custody and T1 reopen. Each instance starts from independent retained fixture bytes. */
export class FixtureCivicSourceCustody {
  readonly #receipts: ReadonlyMap<string, string>;

  constructor(bytes: Iterable<readonly [string, string]>) {
    this.#receipts = new Map(bytes);
  }

  entries(): readonly (readonly [string, unknown])[] {
    return [...this.#receipts].map(([hash, bytes]) => [hash, JSON.parse(bytes)]);
  }
}

export type CivicSourceBody = CivicActorSourceEnvelope["body"] | CivicGipSourceEnvelope["body"];
export interface SignedCivicSource<E> {
  readonly envelope: E;
  readonly hash: string;
  readonly bytes: string;
}

/** The independent source principal. Its key is enrolled by the T1 admission, never authorized by a caller. */
export function fixtureCivicSigner(campaign_id: string, keyId = "fixture:civic-source-key") {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const trust: CivicSourceTrust = Object.freeze({
    campaign_id,
    key_id: keyId,
    public_key: publicKey.export({ format: "der", type: "spki" }).toString("base64"),
  });
  return {
    trust,
    /** Sign exactly this body (the declaration hash is NOT recomputed here). */
    seal<B extends CivicSourceBody>(body: B) {
      const signature = sign(null, Buffer.from(canonicalJson(body), "utf8"), privateKey).toString(
        "base64",
      );
      const envelope = { body, signature };
      return { envelope, hash: sha256Canonical(envelope), bytes: canonicalJson(envelope) };
    },
  };
}
export type FixtureCivicSigner = ReturnType<typeof fixtureCivicSigner>;

interface SpanSubject {
  readonly premise: string;
  readonly selection: { readonly actors: { readonly constraints: readonly string[] } };
  readonly insertion_supporting_constraints: readonly { readonly statement: string }[];
}

const textOf = (fact: OwnerFact, path: string): string => {
  const v = fact.value as unknown as SpanSubject;
  if (path === "premise") return v.premise;
  if (path === "selection.actors.constraints[0]") return v.selection.actors.constraints[0]!;
  const m = /^insertion_supporting_constraints\[(\d+)\]\.statement$/.exec(path);
  if (!m) throw new Error(`unsupported span path ${path}`);
  return v.insertion_supporting_constraints[Number(m[1])]!.statement;
};

/** Locate `needle` in the ACTUAL admitted bytes of one source field and return its exact UTF-8 span. */
export function civicSpan(
  fact: OwnerFact,
  field_path: string,
  needle: string,
  occurrence = 0,
): CivicSpan {
  const text = textOf(fact, field_path);
  let at = -1;
  for (let i = 0; i <= occurrence; i++) {
    at = text.indexOf(needle, at + 1);
    if (at < 0) throw new Error(`civic span not found: ${JSON.stringify(needle)}`);
  }
  return {
    pin: { key: fact.key, version: fact.version, group_id: fact.provenance.group_id },
    field_path,
    offset_bytes: Buffer.byteLength(text.slice(0, at), "utf8"),
    length_bytes: Buffer.byteLength(needle, "utf8"),
    sha256: createHash("sha256").update(Buffer.from(needle, "utf8")).digest("hex"),
  };
}

export interface CivicSourceStore {
  getFact(key: string): OwnerFact | undefined;
  head(): { readonly campaign_id: string };
}

export interface CivicAuthoring {
  /** Edit the ACT body before it is hashed and signed. */
  readonly actor?: (body: CivicActorSourceEnvelope["body"]) => void;
  /** Edit the GIP body before it is hashed and signed. */
  readonly gip?: (body: CivicGipSourceEnvelope["body"]) => void;
  /** Keep the declaration hash of the unedited declaration (a tampered declaration with a stale hash). */
  readonly keepDeclarationHash?: boolean;
}

const pin = (fact: OwnerFact): CivicPin => ({
  key: fact.key,
  version: fact.version,
  group_id: fact.provenance.group_id,
});

/** What the actual admitted setup makes of the one steward and the operative PC. */
export function civicIdentities(store: CivicSourceStore) {
  const campaign = store.head().campaign_id;
  const binding = store.getFact(PLAYER_CHARACTER_BINDING_KEY);
  if (!binding) throw new Error("no player-character binding is committed");
  const bound = PlayerCharacterBindingSchema.parse(binding.value);
  const completionKey = initialLocalityCompletionKey(
    bound.coupling.world.entity_id,
    bound.coupling.locus.entity_id,
  );
  const completion = store.getFact(completionKey);
  if (!completion) throw new Error("no original Completion is committed");
  const done = InitialLocalityCompletionSchema.parse(completion.value);
  const actor = msActorId(msCompletionDigest(descriptor(completion)));
  return {
    campaign,
    world: done.world_id,
    locus: done.locus_id,
    pc: bound.active_pc.entity_id,
    actor,
    binding,
    completion,
    done,
  };
}

/** Author and sign BOTH sources from the actual admitted bytes (never illustrative offsets). */
export function authorCivicSources(
  store: CivicSourceStore,
  signer: FixtureCivicSigner,
  authoring: CivicAuthoring = {},
) {
  const id = civicIdentities(store);
  const seed = store.getFact(worldProfileKey(id.world));
  const existence = store.getFact(namedActorExistenceBasisKey(id.actor));
  const grant = store.getFact(id.done.grant.fact_key);
  if (!seed || !existence || !grant) throw new Error("the original setup facts are not committed");
  const isc = (seed.value as { insertion_supporting_constraints: { aspect: string }[] })
    .insertion_supporting_constraints;
  const path = (aspect: string) => {
    const i = isc.findIndex((c) => c.aspect === aspect);
    if (i < 0) throw new Error(`no ${aspect} constraint`);
    return `insertion_supporting_constraints[${i}].statement`;
  };
  const charterPath = path(CIVIC_P0_CHARTER_ASPECT);
  const biographyPath = path(CIVIC_P0_BIOGRAPHY_ASPECT);
  const charter = (needle: string, occurrence = 0) =>
    civicSpan(seed, charterPath, needle, occurrence);
  const biography = (needle: string, occurrence = 0) =>
    civicSpan(seed, biographyPath, needle, occurrence);
  const leaf = civicSpan(id.completion, "selection.actors.constraints[0]", CIVIC_SEED_LEAF);
  const entry = (text: string, span: CivicSpan) => ({ text, spans: [span] });

  const trained =
    "The one steward was trained in the common spoken language and has used it independently and dependably every day for years in ordinary conversations with visitors, with mature independently usable competence and no extraordinary mastery.";
  const knows =
    "The steward personally knows the original charter and the duty to keep the clearing usable for future visitors from the original appointment and ordinary practice.";
  const undertaking =
    "The steward has personally undertaken to keep this clearing usable for future visitors even when they are absent; this obligation concerns the clearing and does not require another named actor.";
  const noOther =
    "The steward has no other material personal commitment, relationship, loyalty, obligation, temporary condition, recent event or initial belief material to this single question beyond those stated.";

  const declaration: CivicActorDeclaration = {
    biography_context: entry(trained, biography(trained)),
    personality_flags: ["cautious", "order-oriented", "generous"].map((flag) =>
      entry(flag, biography(flag)),
    ),
    goals: [
      entry(
        "preserve the clearing for future visitors",
        biography("preserve the clearing for future visitors"),
      ),
      entry("be helpful to travellers", biography("be helpful to travellers")),
    ],
    commitments: [
      entry(
        "keep this clearing usable for future visitors even when they are absent",
        biography("keep this clearing usable for future visitors even when they are absent"),
      ),
    ],
    relationships: [],
    loyalties: [],
    personal_obligations: [
      {
        subject_kind: "LOCUS",
        subject_ref: id.locus,
        description: entry(undertaking, biography(undertaking)),
        counterparty: null,
      },
    ],
    initial_known_context: [
      {
        text: "the original charter and the duty to keep the clearing usable for future visitors",
        spans: [
          biography(knows),
          charter("The duty is to keep the clearing usable for future visitors."),
        ],
      },
    ],
    belief_refs: [],
    epistemic_refs: [],
    temporary_state_refs: [],
    recent_event_refs: [],
    other_owner_refs: [],
    capability_dependency: {
      capability_id: CIVIC_P0_CAPABILITY_ID,
      basis_key: actorCapabilityBasisKey(id.actor, CIVIC_P0_CAPABILITY_ID),
      required_read: "AS-OF-DECLARED-CLOSE",
    },
    capability_source: {
      capability_id: CIVIC_P0_CAPABILITY_ID,
      marker: "C",
      materiality: "MATERIALLY_CONSEQUENTIAL",
      source_causes: [
        { aspect: "BIOGRAPHY_HISTORY", pin: pin(seed), spans: [biography(trained)] },
        { aspect: "OCCUPATION_ROLE", pin: pin(id.completion), spans: [leaf] },
      ],
    },
    coverage: "COMPLETE_MATERIAL_INITIAL_SCOPE",
    coverage_spans: [biography(noOther)],
  };

  const sentence = (s: string) => charter(s);
  const orderSource =
    "The civic-v1-stewardship institution continues under the original civic-v1-charter.";
  const holderSentence =
    "Its sole office civic-v1-steward is held by the one existing steward in this clearing.";
  const competenceSentence =
    "Under that one uncontested charter the office may grant one visitor permission to pitch a temporary shelter in this clearing.";
  const powerSentence =
    "The power is to grant permission to pitch a temporary shelter in this clearing.";
  const dutySentence = "The duty is to keep the clearing usable for future visitors.";
  const selectionSentence =
    "The original selection rule is appointment by the institution under the charter.";
  const successionSentence =
    "The original succession rule is that a successor would be appointed by the institution under the charter.";
  const removalSentence =
    "The original removal rule is removal by the institution under the charter.";
  const scopeSentence =
    "The scope binding civic-v1-shelter-scope concerns this clearing, the visitor and the activity civic-pitch-shelter only.";
  const needles: Record<(typeof CIVIC_EXCLUSION_FIELDS)[number], string> = {
    concurrence: "concurrence",
    review: "review",
    veto: "veto",
    override: "override",
    additional_condition: "additional condition",
    promulgation: "promulgation",
    individual_notice: "individual notice requirement",
    expiration: "expiration",
    sunset: "sunset",
    competing_claim: "competing claim",
  };
  const exclusions = Object.fromEntries(
    CIVIC_EXCLUSION_FIELDS.map((field) => [
      field,
      { value: false as const, spans: [sentence(needles[field])] },
    ]),
  ) as CivicGipDeclaration["exclusions"];

  const gipDeclaration: CivicGipDeclaration = {
    institution: {
      institution_id: CIVIC_P0_INSTITUTION_ID,
      identity_label: "civic-v1-stewardship",
      continuity_status: "continuing",
      constitutive_source_ref: CIVIC_P0_ORDER_ID,
    },
    office: {
      office_id: CIVIC_P0_OFFICE_ID,
      institution_id: CIVIC_P0_INSTITUTION_ID,
      authority_source_ref: CIVIC_P0_ORDER_ID,
      competence_scope: competenceSentence,
      powers: [powerSentence],
      duties: [dutySentence],
      selection_rule: selectionSentence,
      succession_rule: successionSentence,
      removal_rule: removalSentence,
      holder_ref: id.actor,
    },
    scope_binding: {
      scope_binding_id: CIVIC_P0_SCOPE_BINDING_ID,
      institution_id: CIVIC_P0_INSTITUTION_ID,
      office_id: CIVIC_P0_OFFICE_ID,
      scope_type: "locus",
      scope_ref: id.locus,
      target_condition: scopeSentence,
    },
    source_mapping: {
      institution_identity_label: [charter("civic-v1-stewardship")],
      institution_constitutive_source: [sentence(orderSource)],
      office_authority_source: [sentence(orderSource)],
      office_holder: [sentence(holderSentence)],
      office_competence_scope: [sentence(competenceSentence)],
      office_powers: [[sentence(powerSentence)]],
      office_duties: [[sentence(dutySentence)]],
      office_selection_rule: [sentence(selectionSentence)],
      office_succession_rule: [sentence(successionSentence)],
      office_removal_rule: [sentence(removalSentence)],
      scope_binding_scope: [sentence(scopeSentence)],
      scope_binding_target_condition: [sentence(scopeSentence)],
    },
    order: {
      order_id: CIVIC_P0_ORDER_ID,
      original_order_source: [sentence(orderSource)],
      holder_actor_id: id.actor,
      target_actor_id: id.pc,
      locus_id: id.locus,
      activity_id: CIVIC_P0_ACTIVITY_ID,
      operation: "PERMISSION",
      procedure: "SINGLE_OFFICE",
      original_authority_active: true,
      relevant_orders: [CIVIC_P0_ORDER_ID],
      competence_scope: entry(competenceSentence, sentence(competenceSentence)),
    },
    exclusions,
    holder_binding: { holder_actor_id: id.actor, spans: [sentence(holderSentence)] },
  };

  const common = {
    format: CIVIC_P0_SOURCE_FORMAT,
    method_id: CIVIC_P0_FIXTURE_METHOD,
    version: 1,
    campaign_id: id.campaign,
    world_id: id.world,
    locus_id: id.locus,
    profile: CIVIC_P0_PROFILE,
    source_key_id: signer.trust.key_id,
    seed: pin(seed),
    seed_sha256: sha256Canonical(seed.value),
    completion: pin(id.completion),
    completion_sha256: sha256Canonical(id.completion.value),
    grant: pin(grant),
    actor_existence: pin(existence),
    actor_id: id.actor,
    active_pc_id: id.pc,
    active_pc_binding: pin(id.binding),
  } as const;
  const uniq = (spans: CivicSpan[]) =>
    spans.filter((s, i) => spans.findIndex((o) => canonicalJson(o) === canonicalJson(s)) === i);

  const actorBody: CivicActorSourceEnvelope["body"] = {
    ...common,
    operation: CIVIC_P0_OPERATION_ACTOR,
    owner: "named_actor",
    slot_key: CIVIC_P0_ACTOR_SLOT_KEY,
    source_spans: uniq(collectSpans(declaration)),
    declaration_sha256: sha256Canonical(declaration),
    declaration,
  };
  const gipBody: CivicGipSourceEnvelope["body"] = {
    ...common,
    operation: CIVIC_P0_OPERATION_COMPETENCE,
    owner: "gip",
    slot_key: CIVIC_P0_GIP_SLOT_KEY,
    source_spans: uniq(collectSpans(gipDeclaration)),
    declaration_sha256: sha256Canonical(gipDeclaration),
    declaration: gipDeclaration,
  };
  const staleActor = actorBody.declaration_sha256;
  const staleGip = gipBody.declaration_sha256;
  authoring.actor?.(actorBody);
  authoring.gip?.(gipBody);
  if (!authoring.keepDeclarationHash) {
    actorBody.declaration_sha256 = sha256Canonical(actorBody.declaration);
    gipBody.declaration_sha256 = sha256Canonical(gipBody.declaration);
  } else {
    actorBody.declaration_sha256 = staleActor;
    gipBody.declaration_sha256 = staleGip;
  }
  return {
    ...id,
    actorBody,
    gipBody,
    actor: signer.seal(actorBody) as SignedCivicSource<CivicActorSourceEnvelope>,
    gip: signer.seal(gipBody) as SignedCivicSource<CivicGipSourceEnvelope>,
    spans: { charterPath, biographyPath, leaf },
  };
}
