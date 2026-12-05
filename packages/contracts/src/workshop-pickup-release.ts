import { z } from "zod";
import { economyRequestId } from "./economy.ts";
import {
  FACET_GIP_INSTITUTION_IDENTITY,
  OWNER_GIP,
  gipInstitutionIdentityKey,
  gipOfficeAuthorityLocusKey,
} from "./gip.ts";
import { gipScopeBindingKey } from "./gip-scope-binding.ts";
import { Sha256 } from "./ids.ts";
import { canonicalJson } from "./json.ts";
import {
  FACET_WORLD_FALLBACK_ENTITY,
  PositiveQuantitySchema,
  productionOutputReference,
  worldFallbackEntityKey,
} from "./production.ts";
import { CanonicalTimeSchema } from "./temporal.ts";
import { WorkshopFactRefSchema, WorkshopPolicySchema } from "./workshop-opening.ts";
import {
  OriginalReceiptPinSchema,
  type WorldWorkshopPickupPossession,
} from "./workshop-pickup-possession.ts";
import {
  EntityId,
  FACET_PLAYER_CHARACTER_BINDING,
  FactRefSchema,
  OWNER_ROLE_REGISTRY,
  OWNER_WORLD_STATE,
  PLAYER_CHARACTER_BINDING_KEY,
  worldLocusKey,
  worldProfileKey,
} from "./world-foundation.ts";

/**
 * P5 S1 — the DORMANT typed GIP workshop pickup RELEASE: inert shape, pure structural lifecycle and identity checks only.
 *
 * Governing sources (exact pins live in the owner registry rule of the kind; none is a spec-lock pin):
 *   Sovereign ratification of P5-A + P5-B, 4 Dec 2026, design only (https://app.notion.com/p/42c20af901e0812bae8dd26149ce0545);
 *   RED Independent Source Review replacement (https://app.notion.com/p/42c20af901e0813f8fa4e3387dbfa990);
 *   Sovereign ratification of P5 C1/C2 (https://app.notion.com/p/42c20af901e081739818c15b0e4ac435) and BLUE P5 Assignment C §§2-6
 *   (https://app.notion.com/p/42c20af901e08174a37df85889dbb57f) as amended by RED clauses A-H
 *   (https://app.notion.com/p/42c20af901e081479e30d39815e800d6): the constitution section (A), the revocation rule (B), the card as
 *   notice and not authority (C) and the closed publication roster (D).
 *
 * What this is: the typed address and value of ONE dedicated GIP fact (ADVANCING; version 1 ISSUED, at most one version 2 REVOKED
 * and terminal) that a FUTURE, separately authorized writer could record as "the competent release office offers the one named
 * PC the one conserved output of the one named operation". The sole storage address is
 * `gip/workshop-pickup-release/<worldId>/<operationId>`: the operation identity alone fixes it, so a release has ONE slot and a
 * second release of the same object has no second address. The generic Instrument and Scope Binding are never amended.
 *
 * What this is NOT: no writer, signer activation, profile adoption, roster enablement, endpoint, stage, provider or horizon
 * admits a write of it in S1 (see the reserved-address perimeter in the commit core). It confers no legal title, price, debt,
 * possession, inventory, carry or transfer and no actor capability. Every comparison below establishes SHAPE and STRUCTURAL
 * TRANSITION only. None verifies a signature, an office exercise, a holder's competence, an applicability, a time, an availability
 * or a profile's adoption, and none infers authority from an opaque string: a value that passes is a well-shaped, internally
 * consistent, NONCANONICAL fixture. Identifiers and field spellings are technical encodings of the ratified clauses, not source
 * literals; they await independent BLUE review.
 */

/** The dedicated GIP facet of the release: a facet of its own, never the Institution Identity facet the other GIP kinds share. */
export const FACET_GIP_WORKSHOP_PICKUP_RELEASE = "gip_workshop_pickup_release";
/** The registered fact kind id (the registry's `FactKind.id`). */
export const GIP_WORKSHOP_PICKUP_RELEASE_KIND = "gip_workshop_pickup_release";
/** The name of the strict constitution section of the founding profile source (RED clause A). */
export const PICKUP_RELEASE_CONSTITUTION_SECTION = "pickup_release_constitution";

/** The one storage address of a release: the world and the ORIGINAL operation only (never a request alias, version or holder). */
export const gipWorkshopPickupReleaseKey = (worldId: string, operationId: string): string =>
  `gip/workshop-pickup-release/${worldId}/${operationId}`;

const KEY_ID = "[A-Za-z0-9][A-Za-z0-9._:-]*";
const RESERVED_ADDRESS = /^gip\/workshop-pickup-release(?:\/|$)/u;
const REGISTERED_ADDRESS = new RegExp(`^gip/workshop-pickup-release/(${KEY_ID})/(${KEY_ID})$`, "u");

/**
 * Whether a key lies in the reserved release key space. Deliberately wider than the one registered address pattern: the whole
 * `gip/workshop-pickup-release` subtree is reserved, so an alias or a sibling under it cannot be written by any owner or under
 * any admission policy while S1 is inert.
 */
export const isGipWorkshopPickupReleaseAddress = (key: string): boolean =>
  RESERVED_ADDRESS.test(key);

/** The world and operation of the one registered release address, or null for any other key (including a sibling under the subtree). */
export const parseGipWorkshopPickupReleaseKey = (
  key: string,
): { readonly worldId: string; readonly operationId: string } | null => {
  const m = REGISTERED_ADDRESS.exec(key);
  return m ? { worldId: m[1]!, operationId: m[2]! } : null;
};

/**
 * The reserved-surface predicate of the DORMANT facet (S1): a write is reserved when it lies in the reserved key space OR carries
 * the release facet, so neither a registered address nor a facet label can be used to reach the kind. It reads only the write's
 * own address and facet, never an admission, owner registry, extension binding or recorded policy, which is what lets the commit
 * core apply it identically to every admitted policy (canonical, legacy, extension-wrapped, historical or none).
 */
export const isReservedGipWorkshopPickupReleaseWrite = (write: {
  readonly key: string;
  readonly facet: string;
}): boolean =>
  write.facet === FACET_GIP_WORKSHOP_PICKUP_RELEASE || isGipWorkshopPickupReleaseAddress(write.key);

/**
 * The first key of a group that touches the dormant surface, or undefined. A group labelled with the release facet touches it
 * through any key it writes, and is refused even when it names none (the empty string stands for "no key").
 */
export const reservedGipWorkshopPickupReleaseKey = (group: {
  readonly facet: string;
  readonly writes: readonly { readonly key: string; readonly facet: string }[];
}): string | undefined =>
  group.writes.find(isReservedGipWorkshopPickupReleaseWrite)?.key ??
  (group.facet === FACET_GIP_WORKSHOP_PICKUP_RELEASE ? (group.writes[0]?.key ?? "") : undefined);

// ---------------------------------------------------------------------------------------------
// Terms and constitution (the typed scope the release is compared with).
// ---------------------------------------------------------------------------------------------

/**
 * The exact terms of the release (C1 Terms row). Every field is a single admitted literal: an unsupported term (payment, title,
 * sunset, carry, repeat use, another cut for revocation) has no representable value. The strictness is the structural half of
 * the exclusions (IA-02).
 */
export const PickupReleaseTermsSchema = z.strictObject({
  permission: z.literal("RELEASE_POSSESSION"),
  pickup: z.literal("ONE_UNPAID_SAME_LOCUS_PICKUP"),
  payment: z.literal("NONE"),
  title: z.literal("NOT_GRANTED"),
  sunset: z.literal("NONE"),
  effective: z.literal("AFTER_ORIGINAL_ACCEPTANCE_AND_CURRENT_AVAILABILITY"),
  use: z.literal("SINGLE_USE"),
  carry: z.literal("NONE"),
  revocation: z.literal("HOLDER_BEFORE_DURABLE_ACCEPTANCE_ONLY"),
});
export type PickupReleaseTerms = z.infer<typeof PickupReleaseTermsSchema>;

const OutputTypeSchema = z.strictObject({
  output_class: EntityId,
  quantity: PositiveQuantitySchema,
  condition: EntityId,
});

/** The scope identities of the one operation, as the constitution fixes them before any exercise. */
const ConstitutionScopeSchema = z
  .strictObject({
    world_id: EntityId,
    locus_id: EntityId,
    demand_id: EntityId,
    request_id: EntityId,
    operation_id: EntityId,
    conserved_reference: EntityId,
    pc_id: EntityId,
    output: OutputTypeSchema,
  })
  .superRefine((s, ctx) => {
    const bad = (message: string, path: string[]) =>
      ctx.addIssue({ code: "custom", message, path });
    if (s.request_id !== economyRequestId(s.demand_id))
      bad("the request is the one derived from the demand", ["request_id"]);
    if (s.operation_id !== s.request_id)
      bad("the operation identity is the request identity", ["operation_id"]);
    if (s.conserved_reference !== productionOutputReference(s.operation_id))
      bad("the conserved reference is derived from the operation", ["conserved_reference"]);
  });

/**
 * The `pickup_release_constitution` section of the founding profile source (RED clause A): a separately identified strict section
 * whose own canonical digest sits inside the adopted profile bytes. It names the governing order, the authored founding source,
 * the institution, the release office, the competence, the initial holder, the admitted signer key and the signed source purpose,
 * and fixes the typed scope the release is compared with. The verifier derives constitutional values only from this section; a
 * release may repeat them for audit and cannot supply or change them. Nothing here proves the section was adopted.
 */
export const PickupReleaseConstitutionSchema = z.strictObject({
  section: z.literal(PICKUP_RELEASE_CONSTITUTION_SECTION),
  schema_version: z.literal(1),
  governing_order_key: z.string().min(1),
  founding_source_id: EntityId,
  institution_id: EntityId,
  office_id: EntityId,
  scope_binding_id: EntityId,
  competence: z.strictObject({
    offer: z.literal("RELEASE_POSSESSION_OF_CONSERVED_OUTPUT_OF_THE_ONE_OPERATION"),
    withdraw: z.literal("ONLY_BEFORE_DURABLE_ACCEPTANCE_OF_THE_PICKUP"),
  }),
  /** the one holder this qualification profile adopts: shape only, never current competence and never a succession rule (see the constitution check) */
  initial_holder_id: EntityId,
  signer_key_id: EntityId,
  source_purpose: EntityId,
  scope: ConstitutionScopeSchema,
  card: z.strictObject({ text_sha256: Sha256 }),
  terms: PickupReleaseTermsSchema,
});
export type PickupReleaseConstitution = z.infer<typeof PickupReleaseConstitutionSchema>;

// ---------------------------------------------------------------------------------------------
// The release value.
// ---------------------------------------------------------------------------------------------

/** A pin on a committed GIP institution, office or Scope Binding (the existing records, reused). */
const GipPinSchema = WorkshopFactRefSchema.extend({
  owner: z.literal(OWNER_GIP),
  facet: z.literal(FACET_GIP_INSTITUTION_IDENTITY),
});
/** A pin on version 1 of a release: owner, facet, key and the group that committed the original issue. */
const IssuedReleasePinSchema = WorkshopFactRefSchema.extend({
  owner: z.literal(OWNER_GIP),
  facet: z.literal(FACET_GIP_WORKSHOP_PICKUP_RELEASE),
  version: z.literal(1),
});
/** The operative PC binding: the one Role Registry slot (the same pin the S0 possession carries). */
const BindingPinSchema = WorkshopFactRefSchema.extend({
  owner: z.literal(OWNER_ROLE_REGISTRY),
  facet: z.literal(FACET_PLAYER_CHARACTER_BINDING),
  key: z.literal(PLAYER_CHARACTER_BINDING_KEY),
});
/** The accepted conserved entity the release expects (address only: no acceptance exists at issue, so no group or receipt). */
const ExpectedAcceptanceSchema = z.strictObject({
  owner: z.literal(OWNER_WORLD_STATE),
  facet: z.literal(FACET_WORLD_FALLBACK_ENTITY),
  key: z.string().min(1),
  version: z.literal(1),
});
/**
 * The card as the ORIGINAL world fact it is (RED clause C): "the release pins the card's original world fact (owner, key, version,
 * digest), whose text must equal the adopted terms". A notice, never an authority. Two DISTINCT digests, never one standing for the other:
 *   - `fact` + `fact_sha256` identify the committed original fact. `fact` carries owner, facet, key, version and the group that
 *     committed it; `fact_sha256` is the content digest of that fact: the lowercase hex SHA-256 of the UTF-8 canonical JSON
 *     (this repository's `canonicalJson`, as `sha256Canonical` in the engine) of the committed fact's `value` ONLY: never of the
 *     pin, the key, the version, the group or the card text alone. It is the same convention the present reader records as a
 *     fact witness (`factWitnessHash` = `sha256Canonical(fact.value)`). This module computes no hash and reads no fact: it
 *     establishes only that a well-formed digest is pinned, immutably, beside the pin. Resolving the historical fact and
 *     recomputing the digest is the later writer stage's authority.
 *   - `text_sha256` is the digest of the card TEXT, which must equal the adopted terms' (the constitution's card text digest).
 * Equality of text says nothing about which fact carried it, so a release that supplies a text digest alone, or whose fact digest
 * merely repeats the text digest, does not pin the fact.
 */
const CardPinSchema = z.strictObject({
  fact: WorkshopFactRefSchema.extend({ owner: z.literal(OWNER_WORLD_STATE) }),
  fact_sha256: Sha256,
  text_sha256: Sha256,
});

/** What every signed act carries: the original immutable message digest, the admitted signer and purpose, the acting holder and the source receipt. */
const actFields = {
  message_sha256: Sha256,
  signer_key_id: EntityId,
  purpose: EntityId,
  holder: z.strictObject({ holder_id: EntityId, proof: WorkshopFactRefSchema }),
  source_receipt: OriginalReceiptPinSchema,
};
export const PickupReleaseIssueExerciseSchema = z.strictObject({
  act: z.literal("ISSUE"),
  ...actFields,
});
export const PickupReleaseRevokeExerciseSchema = z.strictObject({
  act: z.literal("REVOKE"),
  /** the exact version the signed message revokes */
  target: IssuedReleasePinSchema,
  ...actFields,
});

const bodyFields = {
  schema_version: z.literal(1),
  /** campaign, adopted profile (id and raw digest), the constitution section's digest and the original policy/history identity */
  campaign_id: EntityId,
  profile: z.strictObject({ profile_id: EntityId, raw_sha256: Sha256 }),
  constitution_sha256: Sha256,
  policy: WorkshopPolicySchema,
  /** the governing order and the existing institution, office and Scope Binding records (pins; their schemas are untouched) */
  authority: z.strictObject({
    order: WorkshopFactRefSchema,
    institution: GipPinSchema,
    office: GipPinSchema,
    scope_binding: GipPinSchema,
  }),
  /** the typed scope: world, locus, job, demand, original request, operation, conserved reference, PC binding, class, quantity, condition and the expected acceptance */
  scope: z.strictObject({
    locality: z.strictObject({ world: FactRefSchema, locus: FactRefSchema }),
    job: z.strictObject({
      demand_id: EntityId,
      request_id: EntityId,
      operation_id: EntityId,
      conserved_reference: EntityId,
    }),
    pc: z.strictObject({ pc_id: EntityId, binding: BindingPinSchema }),
    output: OutputTypeSchema,
    acceptance: ExpectedAcceptanceSchema,
  }),
  card: CardPinSchema,
  terms: PickupReleaseTermsSchema,
  /** the ORIGINAL issue exercise: immutable in every version */
  exercise: PickupReleaseIssueExerciseSchema,
};
type BodyShape = {
  [K in keyof typeof bodyFields]: z.infer<(typeof bodyFields)[K]>;
};

const INSTITUTION_KEY = /^gip\/institution\/([^/]+)\/identity$/u;
const OFFICE_KEY = /^gip\/institution\/([^/]+)\/office\/([^/]+)$/u;
const BINDING_KEY = /^gip\/institution\/([^/]+)\/office\/([^/]+)\/scope-binding\/([^/]+)$/u;

/** Key-independent internal consistency of one release value (derivations and the owner chain). Returns the violated rule, or null. */
const bodyViolation = (v: BodyShape): string | null => {
  const world = v.scope.locality.world.entity_id;
  if (v.scope.locality.world.fact_key !== worldProfileKey(world))
    return "the world reference is the world's profile";
  if (v.scope.locality.locus.fact_key !== worldLocusKey(world, v.scope.locality.locus.entity_id))
    return "the locus reference is a locus of the same world";
  const job = v.scope.job;
  if (job.request_id !== economyRequestId(job.demand_id))
    return "the request is the one derived from the demand";
  if (job.operation_id !== job.request_id) return "the operation identity is the request identity";
  if (job.conserved_reference !== productionOutputReference(job.operation_id))
    return "the conserved reference is derived from the operation";
  if (v.scope.acceptance.key !== worldFallbackEntityKey(world, job.conserved_reference))
    return "the expected acceptance is the fallback entity of this world and conserved reference";
  const inst = INSTITUTION_KEY.exec(v.authority.institution.key);
  const office = OFFICE_KEY.exec(v.authority.office.key);
  const binding = BINDING_KEY.exec(v.authority.scope_binding.key);
  if (!inst) return "the institution pin is an Institution Identity address";
  if (!office || office[1] !== inst[1])
    return "the office pin is an office of the pinned institution";
  if (!binding || binding[1] !== inst[1] || binding[2] !== office[2])
    return "the Scope Binding pin is a binding of the pinned office";
  // text equality alone must not stand for fact identity: the fact digest is a digest of the committed fact's value, so it cannot be the card text's digest
  if (v.card.fact_sha256 === v.card.text_sha256)
    return "the card fact digest is the original fact's, never the card text's";
  return null;
};

export const GipWorkshopPickupReleaseIssuedSchema = z
  .strictObject({ status: z.literal("ISSUED"), ...bodyFields })
  .superRefine((v, ctx) => {
    const message = bodyViolation(v);
    if (message) ctx.addIssue({ code: "custom", message, path: ["scope"] });
  });

export const GipWorkshopPickupReleaseRevokedSchema = z
  .strictObject({
    status: z.literal("REVOKED"),
    ...bodyFields,
    /** the fresh original revocation of exactly version 1 and its effective cut (the canonical time of lawful publication) */
    revocation: z.strictObject({
      exercise: PickupReleaseRevokeExerciseSchema,
      effective_cut: z.strictObject({ at: CanonicalTimeSchema, release: IssuedReleasePinSchema }),
    }),
  })
  .superRefine((v, ctx) => {
    const bad = (message: string, path: string[]) =>
      ctx.addIssue({ code: "custom", message, path });
    const message = bodyViolation(v);
    if (message) bad(message, ["scope"]);
    const { exercise, effective_cut } = v.revocation;
    if (canonicalJson(exercise.target) !== canonicalJson(effective_cut.release))
      bad("the effective cut references exactly the version the signed message revokes", [
        "revocation",
        "effective_cut",
      ]);
    const issued = v.exercise;
    if (exercise.message_sha256 === issued.message_sha256)
      bad("the revocation is a fresh message, not the issue message", [
        "revocation",
        "exercise",
        "message_sha256",
      ]);
    const r = exercise.source_receipt;
    const i = issued.source_receipt;
    if (
      r.group_id === i.group_id ||
      r.intent_id === i.intent_id ||
      r.group_sha256 === i.group_sha256
    )
      bad("the revocation receipt is distinct from the issue receipt", [
        "revocation",
        "exercise",
        "source_receipt",
      ]);
    if (r.revision <= i.revision)
      bad("the revocation receipt is fresher than the issue receipt", [
        "revocation",
        "exercise",
        "source_receipt",
        "revision",
      ]);
  });

export const GipWorkshopPickupReleaseSchema = z.discriminatedUnion("status", [
  GipWorkshopPickupReleaseIssuedSchema,
  GipWorkshopPickupReleaseRevokedSchema,
]);
export type GipWorkshopPickupRelease = z.infer<typeof GipWorkshopPickupReleaseSchema>;

/** One release fact as a store would hold it: its address, its fact version, the group that committed it and its value. */
export interface GipWorkshopPickupReleaseRecord {
  readonly key: string;
  readonly version: number;
  readonly group_id: string;
  readonly value: GipWorkshopPickupRelease;
}

// ---------------------------------------------------------------------------------------------
// Pure structural comparisons. Each returns the first violated rule, or null. None writes, reads a clock, verifies a signature,
// resolves an owner or infers authority from a string.
// ---------------------------------------------------------------------------------------------

/**
 * The equality/identity rule between a release's ADDRESS and its value: the address world and operation are the value's. A key
 * outside the one registered address is itself a violation.
 */
export function gipWorkshopPickupReleaseIdentityViolation(
  key: string,
  value: GipWorkshopPickupRelease,
): string | null {
  const parsed = parseGipWorkshopPickupReleaseKey(key);
  if (!parsed) return "the key is not the one registered release address";
  if (value.scope.locality.world.entity_id !== parsed.worldId)
    return "world does not match the key";
  if (value.scope.job.operation_id !== parsed.operationId)
    return "operation does not match the key";
  return null;
}

/**
 * Structural self-grant: the release, its recipient or its own acceptance appearing as its own authority, source or card. The
 * rules are STRUCTURAL ONLY (an address, owner, facet or identity coinciding); whether any pinned owner fact really grants anything
 * is the later verifier's judgement and is never inferred here.
 */
export function gipWorkshopPickupReleaseSelfGrantViolation(
  record: GipWorkshopPickupReleaseRecord,
): string | null {
  const v = record.value;
  const acts = v.status === "REVOKED" ? [v.exercise, v.revocation.exercise] : [v.exercise];
  const pins = [
    v.authority.order,
    v.authority.institution,
    v.authority.office,
    v.authority.scope_binding,
    v.card.fact,
    ...acts.map((a) => a.holder.proof),
  ];
  for (const p of pins) {
    if (
      p.key === record.key ||
      (p.owner === OWNER_GIP && p.facet === FACET_GIP_WORKSHOP_PICKUP_RELEASE)
    )
      return "a release cannot be its own authority, holder proof or card";
    if (p.key === PLAYER_CHARACTER_BINDING_KEY)
      return "the recipient's binding cannot be an authority or a card";
    if (p.key === v.scope.acceptance.key)
      return "the accepted object cannot be an authority or a card";
  }
  for (const a of acts) {
    if (a.holder.holder_id === v.scope.pc.pc_id || a.signer_key_id === v.scope.pc.pc_id)
      return "the recipient cannot be the releasing holder or signer";
    if (a.source_receipt.group_id === record.group_id)
      return "a release cannot be sourced from its own commit group";
  }
  return null;
}

/** Whether a record is internally well-formed as the version it claims: the status/version pairing and the address and self-grant rules. */
export function gipWorkshopPickupReleaseRecordViolation(
  record: GipWorkshopPickupReleaseRecord,
): string | null {
  const parsed = GipWorkshopPickupReleaseSchema.safeParse(record.value);
  if (!parsed.success) return "the value violates the release contract";
  if (record.version === 1 && record.value.status !== "ISSUED")
    return "version 1 is the ISSUED record";
  if (record.version === 2 && record.value.status !== "REVOKED")
    return "version 2 is the REVOKED record";
  if (record.version !== 1 && record.version !== 2) return "a release has only versions 1 and 2";
  const identity = gipWorkshopPickupReleaseIdentityViolation(record.key, record.value);
  if (identity) return identity;
  if (record.value.status === "REVOKED") {
    const target = record.value.revocation.exercise.target;
    if (target.key !== record.key) return "the revocation targets this release's own address";
    if (target.group_id === record.group_id)
      return "the revoked version 1 is a different commit group from the revocation";
  }
  return gipWorkshopPickupReleaseSelfGrantViolation(record);
}

const BODY_FIELDS = [
  "schema_version",
  "campaign_id",
  "profile",
  "constitution_sha256",
  "policy",
  "authority",
  "scope",
  "card",
  "terms",
  "exercise",
] as const;

/**
 * The structural lifecycle transition (never a time, availability or authority verdict). `prev` is the record currently at the
 * address (null when there is none) and `next` the record that would follow it: the first write is version 1 ISSUED; the only
 * successor is one version 2 REVOKED of exactly that version 1, with a fresh signed message and receipt and an unchanged body
 * (scope, terms and original issue never change); version 2 is terminal; a gap, a reissue or any other successor is refused.
 */
export function gipWorkshopPickupReleaseTransitionViolation(
  prev: GipWorkshopPickupReleaseRecord | null,
  next: GipWorkshopPickupReleaseRecord,
): string | null {
  const own = gipWorkshopPickupReleaseRecordViolation(next);
  if (own) return own;
  if (prev === null)
    return next.version === 1 ? null : "the first write of a release is version 1 ISSUED";
  const before = gipWorkshopPickupReleaseRecordViolation(prev);
  if (before) return `the prior record is invalid: ${before}`;
  if (next.key !== prev.key) return "a transition stays at one address";
  if (prev.value.status === "REVOKED") return "a revoked release is terminal";
  if (next.version !== prev.version + 1) return "a release version advances by exactly one";
  if (next.value.status !== "REVOKED") return "the only successor of an issue is its revocation";
  if (next.group_id === prev.group_id) return "a successor is committed by a different group";
  for (const f of BODY_FIELDS)
    if (canonicalJson(next.value[f]) !== canonicalJson(prev.value[f]))
      return `the original issue is immutable: ${f} changed`;
  const { exercise, effective_cut } = next.value.revocation;
  if (
    exercise.target.key !== prev.key ||
    exercise.target.version !== prev.version ||
    exercise.target.group_id !== prev.group_id ||
    effective_cut.release.group_id !== prev.group_id
  )
    return "the revocation references exactly the committed version 1";
  if (exercise.signer_key_id !== prev.value.exercise.signer_key_id)
    return "the revocation is signed under the admitted signer key of the issue";
  if (exercise.purpose !== prev.value.exercise.purpose)
    return "the revocation carries the signed source purpose of the issue";
  return null;
}

/**
 * Whether a release repeats the constitution exactly, and supplies nothing the constitution does not grant (RED clause A). The
 * caller passes the constitution section and ITS canonical digest (computed by the engine; this module computes no hash). A
 * constitution that was altered after the digest was taken, or a release value that differs from it, is refused. This is
 * consistency with a typed section, not proof the section is the adopted one.
 */
export function gipWorkshopPickupReleaseConstitutionViolation(
  constitution: PickupReleaseConstitution,
  constitutionSha256: string,
  value: GipWorkshopPickupRelease,
): string | null {
  if (value.constitution_sha256 !== constitutionSha256)
    return "the release does not pin the constitution section's digest";
  const c = constitution;
  const s = value.scope;
  if (s.locality.world.entity_id !== c.scope.world_id) return "world is not the constitution's";
  if (s.locality.locus.entity_id !== c.scope.locus_id) return "locus is not the constitution's";
  if (
    s.job.demand_id !== c.scope.demand_id ||
    s.job.request_id !== c.scope.request_id ||
    s.job.operation_id !== c.scope.operation_id ||
    s.job.conserved_reference !== c.scope.conserved_reference
  )
    return "job identities are not the constitution's";
  if (s.pc.pc_id !== c.scope.pc_id) return "the PC is not the constitution's";
  if (canonicalJson(s.output) !== canonicalJson(c.scope.output))
    return "class, quantity or condition is not the constitution's";
  if (canonicalJson(value.terms) !== canonicalJson(c.terms))
    return "terms are not the constitution's";
  if (value.card.text_sha256 !== c.card.text_sha256)
    return "the card text is not the constitution's";
  const a = value.authority;
  if (a.order.key !== c.governing_order_key) return "the governing order is not the constitution's";
  if (a.institution.key !== gipInstitutionIdentityKey(c.institution_id))
    return "the institution is not the constitution's";
  if (a.office.key !== gipOfficeAuthorityLocusKey(c.institution_id, c.office_id))
    return "the release office is not the constitution's";
  if (a.scope_binding.key !== gipScopeBindingKey(c.institution_id, c.office_id, c.scope_binding_id))
    return "the Scope Binding is not the constitution's";
  const acts =
    value.status === "REVOKED" ? [value.exercise, value.revocation.exercise] : [value.exercise];
  for (const act of acts) {
    if (act.signer_key_id !== c.signer_key_id) return "the signer key is not the admitted one";
    if (act.purpose !== c.source_purpose)
      return "the signed source purpose is not the constitution's";
    // This profile adopts exactly ONE holder (and signer): the equality below is the narrow qualification-profile boundary, not a rule
    // of succession. It shows only that the act names the one holder this constitution section names. It cannot establish that holder's
    // CURRENT competence, and it does not forbid an otherwise lawful successor holder under a different profile or constitution
    // section. No holder-transition authority is created, assumed or requested here.
    if (act.holder.holder_id !== c.initial_holder_id)
      return "the acting holder is not the constitution's holder";
  }
  return null;
}

/**
 * Duplicate and reuse across a set of release records: one version at one address, a commit group shared by two records, a
 * signed message or source receipt reused by a second act, and a second address for the one conserved object. Pure, and only over
 * the records passed in.
 */
export function gipWorkshopPickupReleaseSetViolation(
  records: readonly GipWorkshopPickupReleaseRecord[],
): string | null {
  const versions = new Set<string>();
  const groups = new Set<string>();
  const messages = new Set<string>();
  const receipts = new Set<string>();
  const objects = new Map<string, string>();
  for (const r of records) {
    const slot = `${r.key}@${r.version}`;
    if (versions.has(slot)) return "a version is written once at an address";
    versions.add(slot);
    if (groups.has(r.group_id)) return "a commit group writes one release record";
    groups.add(r.group_id);
    const v = r.value;
    const object = `${v.scope.locality.world.entity_id}|${v.scope.job.conserved_reference}`;
    const holder = objects.get(object);
    if (holder !== undefined && holder !== r.key)
      return "one conserved object has one release address";
    objects.set(object, r.key);
    // version 2 repeats the immutable issue exercise by design: only the act a record itself performs is counted
    const own = v.status === "REVOKED" ? [v.revocation.exercise] : [v.exercise];
    for (const a of own) {
      if (messages.has(a.message_sha256)) return "a signed message authorizes one act";
      messages.add(a.message_sha256);
      const receipt = `${a.source_receipt.group_id}|${a.source_receipt.intent_id}`;
      if (receipts.has(receipt)) return "a source receipt carries one act";
      receipts.add(receipt);
    }
  }
  return null;
}

/**
 * Structural compatibility of an S0 possession's ORIGINAL release pin and exercise identity with a release's original version 1
 * (S0 meaning is unchanged: S0 pinned only `owner = gip`, an opaque key and a receipt; the exact joins were deferred to this
 * stage). It establishes that the possession names this release address, version 1 and the group that committed it, and repeats
 * the release's campaign, profile, policy, object, PC and locality. It never establishes that the release is validly signed, in
 * force, applicable, accepted or revoked, and it orders nothing in time.
 *
 * TWO DISTINCT RECEIPT ROLES, never equated here:
 *   - the GIP committed-issue receipt: `possession.release.exercise`, the receipt of the commit group that WROTE version 1 of this
 *     release (compared to `record.group_id`, the group that committed the original issue);
 *   - the signed-source receipt: `value.exercise.source_receipt`, the receipt of the commit that carried the signed ISSUE message
 *     the release cites. It is a different commit by construction (a release cannot be sourced from its own commit group).
 * No equality between the two is required, implied or invented: the join compares the first to the release's own commit group and
 * leaves the second to the release's own checks. Whether either receipt's integrity holds is the writer stage's verification.
 */
export function workshopPickupReleaseSourceJoinViolation(
  possession: WorldWorkshopPickupPossession,
  record: GipWorkshopPickupReleaseRecord,
): string | null {
  const own = gipWorkshopPickupReleaseRecordViolation(record);
  if (own) return `the release record is invalid: ${own}`;
  const v = record.value;
  if (record.version !== 1 || v.status !== "ISSUED")
    return "a possession pins the ORIGINAL version 1 issue";
  const world = possession.locality.world.entity_id;
  const pin = possession.release.pin;
  if (pin.facet !== FACET_GIP_WORKSHOP_PICKUP_RELEASE)
    return "the release pin is in the dedicated release facet";
  if (pin.key !== gipWorkshopPickupReleaseKey(world, v.scope.job.operation_id))
    return "the release pin is the address derived from the possession's world and operation";
  if (pin.key !== record.key) return "the release pin is this release's address";
  if (pin.version !== 1) return "the release pin is version 1";
  if (pin.group_id !== record.group_id)
    return "the release pin is the group that committed the original issue";
  if (possession.release.exercise.group_id !== record.group_id)
    return "the exercise receipt is the receipt of the group that committed the original issue";
  if (possession.conserved_reference !== v.scope.job.conserved_reference)
    return "conserved reference differs from the release's";
  if (possession.campaign_id !== v.campaign_id) return "campaign differs from the release's";
  if (possession.profile_pin_sha256 !== v.profile.raw_sha256)
    return "profile digest differs from the release's";
  if (canonicalJson(possession.policy) !== canonicalJson(v.policy))
    return "original policy identity differs from the release's";
  const accepted = possession.accepted.object;
  if (
    accepted.owner !== v.scope.acceptance.owner ||
    accepted.facet !== v.scope.acceptance.facet ||
    accepted.key !== v.scope.acceptance.key ||
    accepted.version !== v.scope.acceptance.version
  )
    return "the accepted object is not the release's expected acceptance";
  if (canonicalJson(possession.pc) !== canonicalJson(v.scope.pc))
    return "PC or binding differs from the release's";
  if (canonicalJson(possession.locality) !== canonicalJson(v.scope.locality))
    return "locality differs from the release's";
  if (
    accepted.group_id === record.group_id ||
    possession.accepted.receipt.group_id === record.group_id
  )
    return "the acceptance is a different commit from the release";
  if (possession.result_cause.key === record.key)
    return "a release cannot be the cause of the possession it releases";
  // a third role, kept apart from the two above: the durable ACCEPTANCE receipt is neither the signed-source receipt nor the release's own commit
  const signedSource = v.exercise.source_receipt.group_id;
  if (signedSource === possession.accepted.receipt.group_id)
    return "the acceptance receipt is not the release's source receipt";
  return null;
}
