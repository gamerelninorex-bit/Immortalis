import { createHash } from "node:crypto";
import {
  CANON_WRITE_AUTHORITY,
  CIVIC_P0_ACTIVITY_ID,
  CIVIC_P0_ACTOR_RULE_ID,
  CIVIC_P0_BASIS_SLOT_KEY,
  CIVIC_P0_BASIS,
  CIVIC_P0_SECRECY,
  CIVIC_P0_BIOGRAPHY_ASPECT,
  CIVIC_P0_CAPABILITY_ID,
  CIVIC_P0_CHARTER_ASPECT,
  CIVIC_P0_GIP_RULE_ID,
  CIVIC_P0_INSTITUTION_ID,
  CIVIC_P0_OFFICE_ID,
  CIVIC_P0_OPERATION_ACTOR,
  CIVIC_P0_OPERATION_COMPETENCE,
  CIVIC_P0_OPERATION_STAGE,
  CIVIC_P0_ORDER_ID,
  CIVIC_P0_SCOPE_BINDING_ID,
  CIVIC_P0_SLOT_DOMAIN,
  CIVIC_P0_STAGE_INSTITUTION_SLOT_KEY,
  CIVIC_P0_STAGE_OFFICE_SLOT_KEY,
  CIVIC_P0_STAGE_SCOPE_SLOT_KEY,
  CIVIC_P0_ACTOR_SLOT_KEY,
  CIVIC_P0_GIP_SLOT_KEY,
  CivicInitialCompetenceSchema,
  CivicInitialProfileSchema,
  InitialLocalityCompletionSchema,
  InitialSetupInputSchema,
  NamedActorExistenceBasisSchema,
  PLAYER_CHARACTER_BINDING_KEY,
  PlayerCharacterBindingSchema,
  TEMPORAL_ORIGIN_KEY,
  TEMPORAL_STATE_KEY,
  TemporalOriginSchema,
  TemporalStateSchema,
  WorldProfileSchema,
  actorCapabilityBasisKey,
  actorPhysicalPresenceKey,
  actorSetupPlacementKey,
  civicInitialCompetenceKey,
  civicInitialProfileKey,
  deriveTemporalOrigin,
  gipInstitutionIdentityKey,
  gipOfficeAuthorityLocusKey,
  gipScopeBindingKey,
  initialLocalityCompletionKey,
  namedActorExistenceBasisKey,
  worldLocusKey,
  worldPcLocusCustodyKey,
  worldProfileKey,
  worldSetupClosureKey,
  type CivicActorDeclaration,
  type CivicActorSourceEnvelope,
  type CivicGipDeclaration,
  type CivicGipSourceEnvelope,
  type CivicInitialCompetence,
  type CivicPin,
  type CivicSpan,
  type CommitGroup,
  type InitialLocalityCompletion,
  type NamedActorCapabilityBasis,
  type OwnerFact,
} from "@immortalis/contracts";
import type { CanonicalTime } from "@immortalis/contracts";
import { actorBoundaryViolation } from "../actor/derive.ts";
import type { CampaignState } from "../commit/campaign-core.ts";
import type { CampaignStore } from "../persistence/store.ts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import { descriptor, msActorId, msCompletionDigest } from "../ms-setup/protocol.ts";
import { reject, type Rejection } from "../owners/rejection.ts";
import {
  CIVIC_P0_ACTOR_INITIAL_PROFILE_V1_RULE,
  CIVIC_P0_GIP_INITIAL_COMPETENCE_V1_RULE,
} from "./civic-rules.ts";

/**
 * ACT-1B / CIVIC-1A P0 structural verification (executable lowering sections 3 and 4). Pure: a function of (group, state) only, so it
 * holds for a raw `store.commit` and, run at the ACTUAL incremental pre-state, for strict replay of old history. It never reads host
 * state. Whether the source's prose means what its declaration says is the signed source principal's attestation (lowering section 3):
 * this module verifies only bytes, hashes, identities, pins, exact text equality where the schema carries text that is a span, and the
 * closed shape of the groups. Authentication of the signature itself is the trust layer's (source.ts).
 */

const PROFILE_KEY = /^actor\/[^/]+\/civic-initial-profile\/v1$/;
const COMPETENCE_KEY = /^gip\/institution\/[^/]+\/office\/[^/]+\/civic-competence\/v1$/;
export const isCivicKey = (key: string): boolean =>
  PROFILE_KEY.test(key) || COMPETENCE_KEY.test(key);
export const isCivicRule = (rule: unknown): boolean => {
  const clause = (rule as { clause?: unknown } | null)?.clause;
  return clause === CIVIC_P0_ACTOR_RULE_ID || clause === CIVIC_P0_GIP_RULE_ID;
};
export const isCivicGroup = (group: CommitGroup): boolean =>
  isCivicRule(group.rule) || group.writes.some((w) => isCivicKey(w.key));

/** The deterministic, domain-separated slot identities (lowering section 4): no caller alias and no content digest. */
export function civicSlot(campaignId: string, operation: string, slotKey: string) {
  const digest = sha256Canonical({
    domain: CIVIC_P0_SLOT_DOMAIN,
    campaign_id: campaignId,
    operation,
    slot_key: slotKey,
  });
  return {
    digest,
    group_id: `civic-p0:g:${digest}`,
    intent_id: `civic-p0:i:${digest}`,
    cause: `civic-p0:source:${digest}`,
  } as const;
}
export const civicActorSlot = (campaignId: string) =>
  civicSlot(campaignId, CIVIC_P0_OPERATION_ACTOR, CIVIC_P0_ACTOR_SLOT_KEY);
export const civicCompetenceSlot = (campaignId: string) =>
  civicSlot(campaignId, CIVIC_P0_OPERATION_COMPETENCE, CIVIC_P0_GIP_SLOT_KEY);

// ---------------------------------------------------------------------------------------------
// The STAGE identities: the three EXISTING GIP foundations and the EXISTING capability basis, written through the unmodified adapters
// ---------------------------------------------------------------------------------------------

/**
 * The four deterministic STAGE slots. They are written by the unmodified `GipAdapter` / `NamedActorAdapter`, so their group shapes and owner
 * rules are the existing ones; what is civic is only the identity space (group, intent and cause of exactly these slots), which the trust
 * layer reserves for the exact enrolled source. Every other group, and every other identity, of those two owners is untouched.
 */
export const CIVIC_STAGE_SLOT_KEYS = [
  CIVIC_P0_STAGE_INSTITUTION_SLOT_KEY,
  CIVIC_P0_STAGE_OFFICE_SLOT_KEY,
  CIVIC_P0_STAGE_SCOPE_SLOT_KEY,
  CIVIC_P0_BASIS_SLOT_KEY,
] as const;
export const civicStageSlot = (campaignId: string, slotKey: string) =>
  civicSlot(campaignId, CIVIC_P0_OPERATION_STAGE, slotKey);

/** Which STAGE slot (if any) a group claims by group, intent or cause; `exact` when it carries all three of that slot. */
export function civicStageIdentity(
  group: CommitGroup,
  campaignId: string,
): { readonly slotKey: string; readonly exact: boolean } | null {
  for (const slotKey of CIVIC_STAGE_SLOT_KEYS) {
    const slot = civicStageSlot(campaignId, slotKey);
    const hits = [
      group.group_id === slot.group_id,
      group.intent_id === slot.intent_id,
      group.cause === slot.cause,
    ];
    if (hits.some(Boolean)) return { slotKey, exact: hits.every(Boolean) };
  }
  return null;
}

/** The sealed capability establishment the signed source attests (lowering section 8): causes are the original seed and Completion. */
export function civicCapabilityBasis(
  envelope: CivicActorSourceEnvelope,
): NamedActorCapabilityBasis {
  const body = envelope.body;
  const source = body.declaration.capability_source;
  return {
    actor_id: body.actor_id,
    capability_id: CIVIC_P0_CAPABILITY_ID,
    marker: source.marker,
    materiality: source.materiality,
    establishment: {
      method: "CAUSALLY_DETERMINED",
      causes: source.source_causes.map((cause) => ({
        aspect: cause.aspect,
        owner: "world_state",
        fact_key: cause.pin.key,
        version: cause.pin.version,
      })),
    },
  };
}

/** The one key and value a STAGE slot may write under this actor source and this GIP source. */
export function civicStageExpectedWrite(
  slotKey: string,
  actor: CivicActorSourceEnvelope,
  gip: CivicGipSourceEnvelope,
): { readonly key: string; readonly value: unknown } | null {
  const d = gip.body.declaration;
  switch (slotKey) {
    case CIVIC_P0_STAGE_INSTITUTION_SLOT_KEY:
      return {
        key: gipInstitutionIdentityKey(d.institution.institution_id),
        value: d.institution,
      };
    case CIVIC_P0_STAGE_OFFICE_SLOT_KEY:
      return {
        key: gipOfficeAuthorityLocusKey(d.office.institution_id, d.office.office_id),
        value: d.office,
      };
    case CIVIC_P0_STAGE_SCOPE_SLOT_KEY:
      return {
        key: gipScopeBindingKey(
          d.scope_binding.institution_id,
          d.scope_binding.office_id,
          d.scope_binding.scope_binding_id,
        ),
        value: d.scope_binding,
      };
    case CIVIC_P0_BASIS_SLOT_KEY:
      return {
        key: actorCapabilityBasisKey(actor.body.actor_id, CIVIC_P0_CAPABILITY_ID),
        value: civicCapabilityBasis(actor),
      };
    default:
      return null;
  }
}

/** The ACT source and the GIP source are the PAIR of one original setup: the same campaign, world, locus, actor, PC, seed, Completion and pins. */
export function civicPairMatches(
  actor: CivicActorSourceEnvelope["body"],
  gip: CivicGipSourceEnvelope["body"],
): boolean {
  return (
    actor.campaign_id === gip.campaign_id &&
    actor.world_id === gip.world_id &&
    actor.locus_id === gip.locus_id &&
    actor.actor_id === gip.actor_id &&
    actor.active_pc_id === gip.active_pc_id &&
    actor.seed_sha256 === gip.seed_sha256 &&
    actor.completion_sha256 === gip.completion_sha256 &&
    canonicalEqual(actor.seed, gip.seed) &&
    canonicalEqual(actor.completion, gip.completion) &&
    canonicalEqual(actor.grant, gip.grant) &&
    canonicalEqual(actor.actor_existence, gip.actor_existence) &&
    canonicalEqual(actor.active_pc_binding, gip.active_pc_binding)
  );
}

// ---------------------------------------------------------------------------------------------
// Exact UTF-8 byte spans
// ---------------------------------------------------------------------------------------------

const ISC_PATH = /^insertion_supporting_constraints\[(0|[1-9][0-9]*)\]\.statement$/;
const LEAF_PATH = "selection.actors.constraints[0]";

/** The only parts of a committed seed or Completion that a source Span may name. */
interface SpanSubject {
  readonly premise?: unknown;
  readonly selection?: { readonly actors?: { readonly constraints?: readonly unknown[] } };
  readonly insertion_supporting_constraints?: readonly { readonly statement?: unknown }[];
}

function fieldText(value: unknown, path: string): string | null {
  const v: SpanSubject | null = typeof value === "object" && value !== null ? value : null;
  if (path === "premise") return typeof v?.premise === "string" ? v.premise : null;
  if (path === LEAF_PATH) {
    const leaf = v?.selection?.actors?.constraints?.[0];
    return typeof leaf === "string" ? leaf : null;
  }
  const m = ISC_PATH.exec(path);
  if (!m) return null;
  const index = Number(m[1]);
  if (!Number.isSafeInteger(index)) return null;
  const statement = v?.insertion_supporting_constraints?.[index]?.statement;
  return typeof statement === "string" ? statement : null;
}

/** The sha256 of exactly these bytes, as lowercase hex. */
export const sha256Utf8 = (bytes: Uint8Array): string =>
  createHash("sha256").update(bytes).digest("hex");

const isBoundary = (bytes: Uint8Array, at: number): boolean =>
  at === 0 || at === bytes.length || (bytes[at]! & 0xc0) !== 0x80;

export interface SourceFacts {
  readonly seed: OwnerFact;
  readonly completion: OwnerFact;
}
export type SpanResult = { readonly bytes: Buffer } | { readonly error: string };

/** Verify one Span against the exact committed bytes it names: pin, field path, UTF-8 codepoint boundaries and hash. */
export function civicSpanBytes(span: CivicSpan, facts: SourceFacts): SpanResult {
  const fact = span.field_path === LEAF_PATH ? facts.completion : facts.seed;
  if (
    span.pin.key !== fact.key ||
    span.pin.version !== fact.version ||
    span.pin.group_id !== fact.provenance.group_id
  )
    return { error: "the span pin is not the exact committed source fact for its field" };
  const text = fieldText(fact.value, span.field_path);
  if (text === null) return { error: "the span field path does not resolve to a source string" };
  const bytes = Buffer.from(text, "utf8");
  const end = span.offset_bytes + span.length_bytes;
  if (!Number.isSafeInteger(end) || end > bytes.length)
    return { error: "the span lies outside the source field" };
  if (!isBoundary(bytes, span.offset_bytes) || !isBoundary(bytes, end))
    return { error: "the span does not lie on UTF-8 codepoint boundaries" };
  const slice = bytes.subarray(span.offset_bytes, end);
  if (sha256Utf8(slice) !== span.sha256) return { error: "the span hash is not the source bytes" };
  return { bytes: Buffer.from(slice) };
}

/** Every Span object inside a (schema-validated) value. */
export function collectSpans(value: unknown, out: CivicSpan[] = []): CivicSpan[] {
  if (Array.isArray(value)) {
    for (const item of value) collectSpans(item, out);
  } else if (value !== null && typeof value === "object") {
    const o = value as Record<string, unknown>;
    if ("field_path" in o && "offset_bytes" in o) out.push(o as unknown as CivicSpan);
    else for (const item of Object.values(o)) collectSpans(item, out);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Shared body verification
// ---------------------------------------------------------------------------------------------

type Body = CivicActorSourceEnvelope["body"] | CivicGipSourceEnvelope["body"];

const atPin = (state: CampaignState, pin: CivicPin): OwnerFact | undefined => {
  const fact = state.facts.get(pin.key);
  return fact && fact.version === pin.version && fact.provenance.group_id === pin.group_id
    ? fact
    : undefined;
};
const bad = (message: string, details?: Record<string, unknown>) =>
  reject("VALUE_INVALID", message, details);
const ref = (message: string, details?: Record<string, unknown>) =>
  reject("REFERENCE_INVALID", message, details);

interface Verified {
  readonly body: Body;
  readonly facts: SourceFacts;
  readonly actor: string;
  readonly pc: string;
  readonly world: string;
  readonly locus: string;
  readonly keys: ReturnType<typeof baseKeys>;
  /** The ORIGINAL cut: the committed Temporal origin witness of this very Completion and its own Input, re-derived (never trusted). */
  readonly origin: CanonicalTime;
  readonly seedAspect: (span: CivicSpan) => string | null;
  readonly spanText: (spans: readonly CivicSpan[]) => string | null;
}

function baseKeys(body: Body) {
  return {
    seed: worldProfileKey(body.world_id),
    completion: initialLocalityCompletionKey(body.world_id, body.locus_id),
    existence: namedActorExistenceBasisKey(body.actor_id),
    binding: PLAYER_CHARACTER_BINDING_KEY,
    locus: worldLocusKey(body.world_id, body.locus_id),
    time: TEMPORAL_STATE_KEY,
    origin: TEMPORAL_ORIGIN_KEY,
    placement: actorSetupPlacementKey(body.actor_id),
    presence: actorPhysicalPresenceKey(body.actor_id),
    custody: worldPcLocusCustodyKey(body.active_pc_id),
    closure: worldSetupClosureKey(body.world_id),
  } as const;
}

/**
 * The original initial cut (lowering section 4: "source/identity/cut must be exact original admitted setup"). It is the sealed Temporal
 * origin witness the strict setup committed at genesis, and it is accepted only when it equals the origin that THIS Completion and its
 * own Input (and that Input's v2 captured chronology) imply: the very derivation the MS B2 prefix and the historical verifiers apply, so
 * no caller-supplied value can enter. Whether the clock is still at that cut is a separate, live-only question (the P1/P2 rules below).
 */
function originalCutOf(
  state: CampaignState,
  completion: OwnerFact,
  done: InitialLocalityCompletion,
): CanonicalTime | Rejection {
  const witness = state.facts.get(TEMPORAL_ORIGIN_KEY);
  const parsed = TemporalOriginSchema.safeParse(witness?.value);
  if (!witness || witness.version !== 1 || !parsed.success)
    return reject(
      "PREREQUISITE_MISSING",
      "the original Temporal origin witness is not committed; a civic source cannot precede a captured-chronology strict setup",
      { key: TEMPORAL_ORIGIN_KEY },
    );
  const inputFact = state.facts.get(done.input.fact_key);
  const input =
    inputFact && inputFact.version === done.input.version
      ? InitialSetupInputSchema.safeParse(inputFact.value)
      : null;
  if (!inputFact || !input?.success)
    return ref("the Completion's own Input is not committed at its pinned version");
  const expected = deriveTemporalOrigin(
    state.campaign_id,
    input.data,
    { fact_key: completion.key, version: completion.version },
    { fact_key: inputFact.key, version: inputFact.version },
  );
  if (!expected || !canonicalEqual(parsed.data, expected))
    return ref("the Temporal origin witness is not the origin of this Completion and its Input");
  return expected.origin;
}

function verifyBody(body: Body, state: CampaignState, slotKey: string): Verified | Rejection {
  if (body.campaign_id !== state.campaign_id)
    return bad("the source body is bound to a different campaign");
  if (body.slot_key !== slotKey) return bad("the source body names a different civic slot");
  const keys = baseKeys(body);
  for (const [name, key] of Object.entries(keys)) {
    if (!state.facts.has(key))
      return reject(
        "PREREQUISITE_MISSING",
        `the original setup fact (${name}) is not committed; a civic source cannot precede strict setup`,
        { key },
      );
  }
  const seed = atPin(state, body.seed);
  const completion = atPin(state, body.completion);
  if (
    !seed ||
    !completion ||
    body.seed.key !== keys.seed ||
    body.completion.key !== keys.completion
  )
    return ref("the seed and Completion pins are not the exact committed original setup facts");
  const profile = WorldProfileSchema.safeParse(seed.value);
  const done = InitialLocalityCompletionSchema.safeParse(completion.value);
  if (!profile.success || !done.success)
    return ref("the seed or the Completion is not a typed original setup fact");
  if (
    profile.data.world_id !== body.world_id ||
    done.data.world_id !== body.world_id ||
    done.data.locus_id !== body.locus_id
  )
    return ref("the source world or locus is not the accepted original setup");
  if (
    sha256Canonical(seed.value) !== body.seed_sha256 ||
    sha256Canonical(completion.value) !== body.completion_sha256
  )
    return bad("the source hashes are not the committed seed and Completion values");
  const grantFact = state.facts.get(done.data.grant.fact_key);
  if (
    !grantFact ||
    grantFact.version !== done.data.grant.version ||
    body.grant.key !== grantFact.key ||
    body.grant.version !== grantFact.version ||
    body.grant.group_id !== grantFact.provenance.group_id
  )
    return ref("the grant pin is not the Completion's own committed grant");
  // A is DERIVED, never preselected: the MS actor identity of the actual Completion (lowering section 2).
  const actor = msActorId(msCompletionDigest(descriptor(completion)));
  if (body.actor_id !== actor)
    return ref("the actor is not the identity derived from the original Completion");
  const existence = atPin(state, body.actor_existence);
  const basis = existence ? NamedActorExistenceBasisSchema.safeParse(existence.value) : null;
  if (
    !existence ||
    existence.key !== keys.existence ||
    !basis?.success ||
    basis.data.actor_id !== actor ||
    basis.data.origin.completion.fact_key !== completion.key ||
    basis.data.origin.completion.version !== completion.version
  )
    return ref("the actor existence pin is not the exact committed existence basis of the actor");
  const binding = atPin(state, body.active_pc_binding);
  const bound = binding ? PlayerCharacterBindingSchema.safeParse(binding.value) : null;
  if (
    !binding ||
    binding.key !== keys.binding ||
    !bound?.success ||
    bound.data.active_pc.entity_id !== body.active_pc_id
  )
    return ref("the active player-character binding pin is not the committed operative binding");
  if (body.active_pc_id === actor)
    return reject("KEY_NOT_ADMITTED", "the actor and the active player character are one entity");
  const boundary = actorBoundaryViolation(state.facts, actor);
  if (boundary) return reject("KEY_NOT_ADMITTED", boundary);
  // Exactly one source leaf: the Completion selected exactly the one steward (lowering section 2).
  if (done.data.selection.actors.constraints.length !== 1)
    return ref("the original Completion does not select exactly one actor leaf");
  const origin = originalCutOf(state, completion, done.data);
  if ("code" in origin) return origin;
  if (sha256Canonical(body.declaration) !== body.declaration_sha256)
    return bad("the declaration hash is not the canonical declaration");

  const facts: SourceFacts = { seed, completion };
  const declared = collectSpans(body.declaration);
  const listed = body.source_spans;
  for (const span of [...listed, ...declared]) {
    const result = civicSpanBytes(span, facts);
    if ("error" in result) return bad(result.error, { field_path: span.field_path });
  }
  for (const span of declared)
    if (!listed.some((s) => canonicalEqual(s, span)))
      return bad("a declaration span is not listed in the signed source spans");

  const aspects = profile.data.insertion_supporting_constraints.map((c) => c.aspect);
  return {
    body,
    facts,
    actor,
    pc: body.active_pc_id,
    world: body.world_id,
    locus: body.locus_id,
    keys,
    origin,
    seedAspect: (span) => {
      const m = ISC_PATH.exec(span.field_path);
      return m ? (aspects[Number(m[1])] ?? null) : null;
    },
    spanText: (spans) => {
      const parts: Buffer[] = [];
      for (const span of spans) {
        const result = civicSpanBytes(span, facts);
        if ("error" in result) return null;
        parts.push(result.bytes);
      }
      return Buffer.concat(parts).toString("utf8");
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Declaration semantics (the closed fixture shape; prose entailment is the signer's attestation)
// ---------------------------------------------------------------------------------------------

function actorDeclarationViolation(d: CivicActorDeclaration, v: Verified): string | null {
  const emptyCategories = [
    d.relationships,
    d.loyalties,
    d.belief_refs,
    d.epistemic_refs,
    d.temporary_state_refs,
    d.recent_event_refs,
    d.other_owner_refs,
  ];
  if (emptyCategories.some((c) => c.length !== 0))
    return "the P0 fixture declares no relationship, loyalty, belief, epistemic, temporary, recent or other-owner reference";
  if (d.personality_flags.length !== 3) return "the fixture declares exactly the three named flags";
  if (d.goals.length !== 2) return "the fixture declares exactly the two explicit aspirations";
  if (d.commitments.length < 1) return "the single personal undertaking is also a commitment";
  const [obligation] = d.personal_obligations;
  if (
    d.personal_obligations.length !== 1 ||
    obligation?.subject_kind !== "LOCUS" ||
    obligation.subject_ref !== v.locus ||
    obligation.counterparty !== null
  )
    return "the fixture declares exactly one personal LOCUS undertaking for this locus, with no counterparty";
  if (d.initial_known_context.length < 1) return "the actor's lawfully known context is declared";
  const known = new Set(
    d.initial_known_context.flatMap((e) => e.spans.map((s) => v.seedAspect(s) ?? "")),
  );
  if (!known.has(CIVIC_P0_CHARTER_ASPECT) || !known.has(CIVIC_P0_BIOGRAPHY_ASPECT))
    return "the known context must quote both the original biography and the original charter";
  if (
    d.capability_dependency.basis_key !== actorCapabilityBasisKey(v.actor, CIVIC_P0_CAPABILITY_ID)
  )
    return "the capability dependency names a different basis slot";
  const [biography, occupation] = d.capability_source.source_causes;
  if (
    !canonicalEqual(biography.pin, v.body.seed) ||
    !canonicalEqual(occupation.pin, v.body.completion) ||
    biography.spans.some((s) => !canonicalEqual(s.pin, v.body.seed)) ||
    occupation.spans.some((s) => !canonicalEqual(s.pin, v.body.completion))
  )
    return "the capability source causes are not the original seed and Completion";
  return null;
}

function gipDeclarationViolation(d: CivicGipDeclaration, v: Verified): string | null {
  const i = d.institution,
    o = d.office,
    s = d.scope_binding,
    m = d.source_mapping;
  if (
    i.institution_id !== CIVIC_P0_INSTITUTION_ID ||
    i.constitutive_source_ref !== CIVIC_P0_ORDER_ID ||
    o.institution_id !== CIVIC_P0_INSTITUTION_ID ||
    o.office_id !== CIVIC_P0_OFFICE_ID ||
    o.authority_source_ref !== CIVIC_P0_ORDER_ID ||
    o.holder_ref !== v.actor ||
    s.institution_id !== CIVIC_P0_INSTITUTION_ID ||
    s.office_id !== CIVIC_P0_OFFICE_ID ||
    s.scope_binding_id !== CIVIC_P0_SCOPE_BINDING_ID ||
    s.scope_type !== "locus" ||
    s.scope_ref !== v.locus ||
    s.inheritance_rule !== undefined ||
    s.exception_refs !== undefined ||
    s.priority_or_conflict_rule_ref !== undefined
  )
    return "the declared foundations are not the fixed scenario institution, office, holder and locus scope";
  const x = d.order;
  if (
    x.order_id !== CIVIC_P0_ORDER_ID ||
    x.holder_actor_id !== v.actor ||
    x.target_actor_id !== v.pc ||
    x.locus_id !== v.locus ||
    x.activity_id !== CIVIC_P0_ACTIVITY_ID ||
    d.holder_binding.holder_actor_id !== v.actor
  )
    return "the declared original order does not bind the derived steward, the operative PC and this locus";
  const charter = (spans: readonly CivicSpan[]) =>
    spans.every((sp) => v.seedAspect(sp) === CIVIC_P0_CHARTER_ASPECT);
  const exact = (text: string, spans: readonly CivicSpan[]) =>
    charter(spans) && v.spanText(spans) === text;
  if (
    !exact(i.identity_label, m.institution_identity_label) ||
    !charter(m.institution_constitutive_source) ||
    !charter(m.office_authority_source) ||
    !charter(m.office_holder) ||
    !exact(o.competence_scope, m.office_competence_scope) ||
    o.powers.length !== m.office_powers.length ||
    o.powers.some((p, k) => !exact(p, m.office_powers[k]!)) ||
    o.duties.length !== m.office_duties.length ||
    o.duties.some((p, k) => !exact(p, m.office_duties[k]!)) ||
    !exact(o.selection_rule, m.office_selection_rule) ||
    !exact(o.succession_rule, m.office_succession_rule) ||
    !exact(o.removal_rule, m.office_removal_rule) ||
    !charter(m.scope_binding_scope) ||
    !exact(s.target_condition, m.scope_binding_target_condition) ||
    !charter(x.original_order_source) ||
    !charter(x.competence_scope.spans) ||
    !charter(d.holder_binding.spans)
  )
    return "a declared foundation text is not the exact charter bytes its spans name";
  for (const exclusion of Object.values(d.exclusions))
    if (!charter(exclusion.spans)) return "every declared exclusion must cite the original charter";
  return null;
}

// ---------------------------------------------------------------------------------------------
// Group shape
// ---------------------------------------------------------------------------------------------

/** Exact ordered unique reads (sorted by key) and the unique groups that committed them, in the same first-seen order. */
export function pinGroup(state: CampaignState, keys: readonly string[]) {
  const sorted = [...new Set(keys)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const facts = sorted.map((k) => state.facts.get(k));
  if (facts.some((f) => f === undefined)) return null;
  const present = facts as OwnerFact[];
  return {
    reads: present.map((f) => ({ key: f.key, version: f.version })),
    depends_on: [...new Set(present.map((f) => f.provenance.group_id))],
  };
}

function slotViolation(group: CommitGroup, slot: ReturnType<typeof civicSlot>): Rejection | null {
  if (
    group.group_id !== slot.group_id ||
    group.intent_id !== slot.intent_id ||
    group.cause !== slot.cause
  )
    return ref("the civic group does not use its deterministic slot identity");
  if (!canonicalEqual(group.authority, CANON_WRITE_AUTHORITY))
    return reject("AUTHORITY_DENIED", "the civic group is a canonical owner write");
  return null;
}

function shapeViolation(
  group: CommitGroup,
  state: CampaignState,
  slot: ReturnType<typeof civicSlot>,
  keys: readonly string[],
): Rejection | null {
  const slotted = slotViolation(group, slot);
  if (slotted) return slotted;
  const expected = pinGroup(state, keys);
  if (!expected)
    return reject("PREREQUISITE_MISSING", "a pinned civic prerequisite is not committed");
  if (!canonicalEqual(group.reads, expected.reads))
    return ref(
      "the civic group must read exactly its ordered unique pins at their current versions",
    );
  if (!canonicalEqual(group.depends_on, expected.depends_on))
    return ref("the civic group must depend on exactly the groups that committed its pins");
  return null;
}

export const civicTimeOf = (state: CampaignState) => {
  const parsed = TemporalStateSchema.safeParse(state.facts.get(TEMPORAL_STATE_KEY)?.value);
  return parsed.success ? parsed.data.canonical_time : null;
};

/** The origin coordinate a builder stamps as the initial cut (null: no origin witness). The verifier re-derives and compares it, never trusts it. */
export const civicOriginCutOf = (state: CampaignState): CanonicalTime | null => {
  const parsed = TemporalOriginSchema.safeParse(state.facts.get(TEMPORAL_ORIGIN_KEY)?.value);
  return parsed.success ? parsed.data.origin : null;
};

// ---------------------------------------------------------------------------------------------
// P1 and P2
// ---------------------------------------------------------------------------------------------

/** Every key a civic group must pin: the original setup facts, the actor, the binding, the clock, and (P2) the foundations and the profile. */
const setupReadKeys = (body: Body): string[] => {
  const k = baseKeys(body);
  return [
    k.seed,
    k.completion,
    body.grant.key,
    k.existence,
    k.binding,
    k.locus,
    k.time,
    k.origin,
    k.placement,
    k.presence,
    k.custody,
    k.closure,
  ];
};
export function civicProfileReadKeys(body: CivicActorSourceEnvelope["body"]): string[] {
  const d = body.declaration;
  return [
    ...setupReadKeys(body),
    ...[
      ...d.relationships.map((r) => r.lawful_binding),
      ...d.loyalties.map((r) => r.lawful_binding),
      ...d.belief_refs,
      ...d.epistemic_refs,
      ...d.temporary_state_refs,
      ...d.recent_event_refs,
      ...d.other_owner_refs,
    ].map((pin) => pin.key),
  ];
}
export function civicCompetenceReadKeys(
  c: Pick<CivicInitialCompetence, "institution_id" | "office_id" | "scope_binding_id">,
  body: CivicGipSourceEnvelope["body"],
): string[] {
  return [
    ...setupReadKeys(body),
    gipInstitutionIdentityKey(c.institution_id),
    gipOfficeAuthorityLocusKey(c.institution_id, c.office_id),
    gipScopeBindingKey(c.institution_id, c.office_id, c.scope_binding_id),
    civicInitialProfileKey(body.actor_id),
  ];
}

function profileViolation(
  group: CommitGroup,
  state: CampaignState,
  retained: boolean,
): Rejection | null {
  const w = group.writes[0]!;
  const parsed = CivicInitialProfileSchema.safeParse(w.value);
  if (!parsed.success) return bad("the civic initial profile violates its strict contract");
  const p = parsed.data;
  const body = p.source.body;
  if (
    group.owner !== "named_actor" ||
    group.facet !== "actor_profile" ||
    w.owner !== "named_actor" ||
    w.facet !== "actor_profile" ||
    !canonicalEqual(group.rule, CIVIC_P0_ACTOR_INITIAL_PROFILE_V1_RULE)
  )
    return reject("KEY_NOT_ADMITTED", "the civic profile is a Named-Actor profile fact");
  const v = verifyBody(body, state, CIVIC_P0_ACTOR_SLOT_KEY);
  if ("code" in v) return v;
  if (w.key !== civicInitialProfileKey(v.actor))
    return ref("the civic profile is at the key derived from its actor", { key: w.key });
  const issue = actorDeclarationViolation(body.declaration, v);
  if (issue) return bad(issue);
  if (
    p.actor_id !== v.actor ||
    p.world_id !== v.world ||
    p.locus_id !== v.locus ||
    !canonicalEqual(p.identity, body.actor_existence) ||
    !canonicalEqual(p.active_pc_binding, body.active_pc_binding) ||
    !canonicalEqual(p.completion, body.completion) ||
    !canonicalEqual(p.seed, body.seed) ||
    !canonicalEqual(p.capability_dependency, body.declaration.capability_dependency)
  )
    return bad("the civic profile does not repeat its signed source exactly");
  if (!canonicalEqual(p.initial_cut, v.origin))
    return ref(
      "the civic profile's initial cut is not the original Temporal origin of the accepted setup",
    );
  if (!retained) {
    const now = civicTimeOf(state);
    if (!now || !canonicalEqual(now, v.origin))
      return ref(
        "the clock has advanced since the original setup: the civic profile can only be initialized at the original cut",
      );
  }
  const reads = civicProfileReadKeys(body);
  return retained
    ? slotViolation(group, civicActorSlot(state.campaign_id))
    : shapeViolation(group, state, civicActorSlot(state.campaign_id), reads);
}

/** The exact lookup of one committed group, for the pins of a retained fact. */
type EarlierGroups = (groupId: string) => CommitGroup | null;

function competenceViolation(
  group: CommitGroup,
  state: CampaignState,
  retained: boolean,
  earlier?: EarlierGroups,
): Rejection | null {
  const w = group.writes[0]!;
  const parsed = CivicInitialCompetenceSchema.safeParse(w.value);
  if (!parsed.success) return bad("the civic initial competence violates its strict contract");
  const c = parsed.data;
  const body = c.source.body;
  if (
    group.owner !== "gip" ||
    group.facet !== "gip_institution_identity" ||
    w.owner !== "gip" ||
    w.facet !== "gip_institution_identity" ||
    !canonicalEqual(group.rule, CIVIC_P0_GIP_INITIAL_COMPETENCE_V1_RULE)
  )
    return reject("KEY_NOT_ADMITTED", "the civic competence is a GIP institution-identity fact");
  const v = verifyBody(body, state, CIVIC_P0_GIP_SLOT_KEY);
  if ("code" in v) return v;
  const d = body.declaration;
  if (w.key !== civicInitialCompetenceKey(d.office.institution_id, d.office.office_id))
    return ref("the civic competence is at the key derived from its institution and office", {
      key: w.key,
    });
  const issue = gipDeclarationViolation(d, v);
  if (issue) return bad(issue);
  if (
    c.institution_id !== d.institution.institution_id ||
    c.office_id !== d.office.office_id ||
    c.order_id !== d.order.order_id ||
    c.scope_binding_id !== d.scope_binding.scope_binding_id ||
    c.actor_id !== v.actor ||
    c.target_actor_id !== v.pc ||
    c.locus_id !== v.locus ||
    c.activity_id !== d.order.activity_id ||
    !canonicalEqual(c.seed, body.seed) ||
    !canonicalEqual(c.completion, body.completion) ||
    !canonicalEqual(c.actor_identity, body.actor_existence) ||
    !canonicalEqual(c.active_pc_binding, body.active_pc_binding)
  )
    return bad("the civic competence does not repeat its signed source exactly");
  // the three actual GIP foundations: exactly the signed declaration, at the pins this fact names
  const foundations: readonly [string, unknown, CivicPin][] = [
    [gipInstitutionIdentityKey(c.institution_id), d.institution, c.institution],
    [gipOfficeAuthorityLocusKey(c.institution_id, c.office_id), d.office, c.office],
    [
      gipScopeBindingKey(c.institution_id, c.office_id, c.scope_binding_id),
      d.scope_binding,
      c.scope_binding,
    ],
  ];
  for (const [key, declared, pin] of foundations) {
    // OFFICE-1: a retained competence stays a record of the INITIAL holder, so an office since changed is read at the pinned version
    const value =
      atPin(state, pin)?.value ??
      earlier?.(pin.group_id)?.writes.find(
        (w) => w.key === pin.key && w.expected_version + 1 === pin.version,
      )?.value;
    if (pin.key !== key || value === undefined || !canonicalEqual(value, declared))
      return ref("a GIP foundation is not committed exactly as the signed source declares it", {
        key,
      });
  }
  const profile = state.facts.get(civicInitialProfileKey(v.actor));
  const profileValue = profile ? CivicInitialProfileSchema.safeParse(profile.value) : null;
  if (!profile || !profileValue?.success)
    return reject("PREREQUISITE_MISSING", "the civic initial profile is not committed", {
      key: civicInitialProfileKey(v.actor),
    });
  const pb = profileValue.data.source.body;
  if (
    !canonicalEqual(profileValue.data.initial_cut, c.initial_cut) ||
    pb.campaign_id !== body.campaign_id ||
    pb.actor_id !== body.actor_id ||
    pb.active_pc_id !== body.active_pc_id ||
    !canonicalEqual(pb.seed, body.seed) ||
    !canonicalEqual(pb.completion, body.completion) ||
    !canonicalEqual(pb.active_pc_binding, body.active_pc_binding) ||
    !canonicalEqual(pb.actor_existence, body.actor_existence)
  )
    return ref("the competence and the profile do not bind one original setup and one initial cut");
  if (!canonicalEqual(c.initial_cut, v.origin))
    return ref(
      "the civic competence's initial cut is not the original Temporal origin of the accepted setup",
    );
  if (!retained) {
    const now = civicTimeOf(state);
    if (!now || !canonicalEqual(now, v.origin))
      return ref(
        "the clock has advanced since the original setup: the civic competence can only be initialized at the original cut",
      );
  }
  const reads = civicCompetenceReadKeys(c, body);
  return retained
    ? slotViolation(group, civicCompetenceSlot(state.campaign_id))
    : shapeViolation(group, state, civicCompetenceSlot(state.campaign_id), reads);
}

/**
 * The civic structural verdict for one group at one pre-state. Null for a group that is not civic. A civic group is refused unless it is
 * exactly one create-only P1 or P2 write under its own exact rule, slot identity, pins, source bytes, spans and declaration.
 */
export function civicStructuralViolation(
  group: CommitGroup,
  state: CampaignState,
  /** Integrity re-verification of a RETAINED fact: the same source, identity and binding rules, without the live clock and read-currency rules. */
  retained = false,
  earlier?: EarlierGroups,
): Rejection | null {
  const civicWrites = group.writes.filter((w) => isCivicKey(w.key));
  if (civicWrites.length === 0 && !isCivicRule(group.rule)) return null;
  const w = group.writes[0];
  if (group.writes.length !== 1 || !w || civicWrites.length !== 1)
    return reject(
      "KEY_NOT_ADMITTED",
      "a civic source fact is one create-only write in its own group",
    );
  if (w.basis !== CIVIC_P0_BASIS || w.secrecy !== CIVIC_P0_SECRECY)
    return reject(
      "VALUE_INVALID",
      "a civic source fact carries its exact authored basis and secrecy",
    );
  if (w.expected_version !== 0 || w.unit !== null)
    return reject(
      "AMENDMENT_NOT_SUPPORTED",
      "a civic source fact is create-only: no amendment or reinitialization exists",
      { key: w.key },
    );
  if (PROFILE_KEY.test(w.key)) {
    return (group.rule as { clause?: unknown }).clause === CIVIC_P0_ACTOR_RULE_ID
      ? profileViolation(group, state, retained)
      : reject("REFERENCE_INVALID", "the civic profile is governed by its exact rule");
  }
  return (group.rule as { clause?: unknown }).clause === CIVIC_P0_GIP_RULE_ID
    ? competenceViolation(group, state, retained, earlier)
    : reject("REFERENCE_INVALID", "the civic competence is governed by its exact rule");
}

/**
 * Integrity (run on every open): each retained civic fact of the named owner still tells one story, re-verified from committed state and
 * the journal alone. It has no admission and so no trust view: signature authority is the trust layer's, judged by strict replay under the
 * enrolled admission. Everything else (key identity, source bytes, spans, hashes, declaration, binding to the foundations and the profile)
 * is re-derived here.
 */
export function civicIntegrityViolations(
  store: Pick<CampaignStore, "listFacts" | "committedGroup" | "committedGroupById" | "head">,
  owner: "named_actor" | "gip",
): readonly { readonly key: string; readonly message: string }[] {
  const all = store.listFacts();
  const mine = all.filter((f) => isCivicKey(f.key) && f.owner === owner);
  if (mine.length === 0) return [];
  const head = store.head();
  const state: CampaignState = {
    campaign_id: head.campaign_id,
    revision: head.revision,
    facts: new Map(all.map((f) => [f.key, f] as const)),
  };
  return mine.flatMap((fact) => {
    const group = store.committedGroup(fact.provenance.intent_id);
    if (!group || group.writes.length !== 1 || group.writes[0]!.key !== fact.key)
      return [
        { key: fact.key, message: "a civic fact is the one create-only write of its slot group" },
      ];
    const violation = civicStructuralViolation(
      group,
      state,
      true,
      (id) => store.committedGroupById?.(id) ?? null,
    );
    return violation ? [{ key: fact.key, message: violation.message }] : [];
  });
}

/**
 * The pure source verdict the conductor takes BEFORE any civic owner operation (lowering section 4 order (ii)): the body is bound to the
 * accepted original setup, every span names the exact committed bytes, and the declaration is the closed fixture shape. It judges one
 * envelope at one state; the signature itself is the trust layer's.
 */
export function civicSourceBodyViolation(
  envelope: CivicActorSourceEnvelope | CivicGipSourceEnvelope,
  state: CampaignState,
): Rejection | null {
  const body = envelope.body;
  if (body.operation === CIVIC_P0_OPERATION_ACTOR) {
    const v = verifyBody(body, state, CIVIC_P0_ACTOR_SLOT_KEY);
    if ("code" in v) return v;
    const issue = actorDeclarationViolation(body.declaration, v);
    return issue ? bad(issue) : null;
  }
  const v = verifyBody(body, state, CIVIC_P0_GIP_SLOT_KEY);
  if ("code" in v) return v;
  const issue = gipDeclarationViolation(body.declaration, v);
  return issue ? bad(issue) : null;
}
