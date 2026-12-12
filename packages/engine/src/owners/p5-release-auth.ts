import { createPublicKey, verify } from "node:crypto";
import {
  P5_RELEASE_MESSAGE_MAX_BYTES,
  P5_RELEASE_MESSAGE_PURPOSE,
  PickupReleaseConstitutionSchema,
  WorkshopReleaseMessageSchema,
  canonicalJson,
  gipInstitutionIdentityKey,
  gipOfficeAuthorityLocusKey,
  gipScopeBindingKey,
  gipWorkshopPickupReleaseKey,
  type OriginalReceiptPin,
  type P5ReleaseAct,
  type PickupReleaseConstitution,
  type WorkshopReleaseMessage,
} from "@immortalis/contracts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import { sha256Bytes } from "../initial-setup/identity.ts";
// the loader first: it carries the registry-first import order the P5 modules depend on (see p5-q13-producer.ts)
import {
  loadP5WorkshopProfile,
  p5AdoptedCampaignId,
  p5AdoptionForCampaign,
  p5SignerKeyId,
} from "./p5-profile.ts";
import { P5_FIXTURE_CAMPAIGN_PREFIX } from "../commit/p5-perimeter.ts";

/**
 * P5 Package B1 — the DEFAULT-DENY authenticator of the original signed C1 release message (ISSUE and REVOKE). T1 MECHANISM ONLY.
 *
 * What a pass means, and nothing more: the retained immutable bytes are a strict, canonical release message; it names exactly the
 * campaign, profile, constitution, policy, source, signer, holder, scope, card and terms that INDEPENDENT bindings expect; its detached
 * Ed25519 signature verifies under the exact public key those bindings name; it is the ONE original of its act identity; and every
 * pin it asserts equals the original the caller independently witnessed. That is a CRYPTOGRAPHIC AND TYPED-SCOPE MATCH. It is NOT
 * current authority, applicability, admission of the source receipt, absence of encumbrance or an effective release, and it writes,
 * registers and wires nothing: no release writer, no GIP publication, no stage, no profile completion, no activation.
 *
 * Where trust comes from (and where it never does):
 *  - production: ONLY the adoption lookup `p5AdoptionForCampaign(campaignId)`, a function of a campaign-identity string over the frozen,
 *    EMPTY table. No row, table, key, binding or trust is a parameter. A campaign with no row is refused BEFORE the archive is touched.
 *    A row alone is not enough: the exact adopted profile bytes must be supplied, must hash to the row's raw digest, must reparse under
 *    the strict loader, and their constitution, signer, holder, office, purpose, source, author, PC and locality must equal the row.
 *    And a row plus matching bytes is still not a qualified source: the loader's own verdict is the bounded intake `adoptable: false`,
 *    `qv1: HOLD` with `held_fields`, which is NOT a QV-1 pass, and the adoption row carries no independent complete-qualification
 *    evidence. So in this build production FAILS CLOSED, before the archive is touched, whenever the verdict is unqualified (always),
 *    and no QV-1 is claimed or fabricated. Any later qualification and adoption wiring is separately held; nothing here is a path to it.
 *  - fixture: a disposable key under a `fixture:p5-q13:` campaign, for plumbing only. Its result is branded FIXTURE_NONCANONICAL and
 *    `qualifies: false`. It can never carry the adopted origin, and an adopted identity can never be given to it.
 *  - never from the payload: every claim in the message is compared with an independent expectation; none is taken as trust. The
 *    notice, GM, C54, revocation, player and referee keys are never consulted and no key is inferred.
 *  - the asserted signed pins and the asserted canonical basis (time and journal revision) are compared with ORIGINALS the caller
 *    independently witnessed, each act at its OWN cut: the historical ISSUE against the witness set of its original cut, and a REVOKE
 *    against the witness set of its own (current) cut. A missing witness refuses. Where a witness comes from (an owner's live or replay
 *    read) is later construction; none is simulated here, and no time is inferred.
 *  - a typed comparison of a basis is NOT proof of a current phase, of currentness or of an owner's admission: those are held.
 */

export type ReleaseOrigin = "ADOPTED_ROW" | "FIXTURE_NONCANONICAL";

/** Where a retained release original is looked up. Implemented by the V2 retained archive; lookups return EVERY match, never one chosen. */
export interface ReleaseScope {
  readonly campaign_id: string;
  readonly profile_raw_sha256: string;
}
export interface WorkshopReleaseRetainedOriginals {
  readRelease(
    ref: string,
  ): { readonly bytes: Uint8Array; readonly signature: Uint8Array } | undefined;
  releaseByDigest(scope: ReleaseScope, messageSha256: string): readonly string[];
  releaseByAct(scope: ReleaseScope, actId: string): readonly string[];
}

type Policy = WorkshopReleaseMessage["policy"];
type FactRef = WorkshopReleaseMessage["authority"]["order"];

/** The originals the caller independently witnessed (an owner's read), never the signer's say-so. Every member is required for its act. */
export interface ReleaseWitnesses {
  readonly authority?: {
    readonly order?: FactRef;
    readonly institution?: FactRef;
    readonly office?: FactRef;
    readonly scope_binding?: FactRef;
  };
  readonly office_receipt?: OriginalReceiptPin;
  readonly holder?: { readonly proof?: FactRef; readonly receipt?: OriginalReceiptPin };
  readonly pc_binding?: FactRef;
  readonly locality?: {
    readonly world?: WorkshopReleaseMessage["scope"]["locality"]["world"];
    readonly locus?: WorkshopReleaseMessage["scope"]["locality"]["locus"];
  };
  readonly card?: { readonly fact?: FactRef; readonly fact_sha256?: string };
  /** The independently witnessed canonical basis (time and journal revision) of THIS act's own cut; never taken from the message. */
  readonly basis?: WorkshopReleaseMessage["basis"];
  /**
   * REVOKE only: exactly version one, its committing receipt and the digest of the original signed ISSUE, and `original`: the witness
   * set of the ISSUE's OWN original cut (its authority, holder proof and receipt, pins and basis as they were when it was issued). The
   * ISSUE is judged against `original`, never against the REVOKE's current witnesses, and a missing `original` refuses.
   */
  readonly issue?: {
    readonly pin?: FactRef;
    readonly receipt?: OriginalReceiptPin;
    readonly message_sha256?: string;
    readonly original?: ReleaseWitnesses;
  };
  /** REVOKE only: the current chosen-acceptance witness and the current AM-3 / W2 fence witness */
  readonly current?: { readonly acceptance?: FactRef; readonly fence?: FactRef };
}

export type ReleaseRefusalCode =
  | "DIGEST_INVALID"
  | "ARCHIVE_UNAVAILABLE"
  | "ORIGINAL_NOT_FOUND"
  | "ORIGINAL_AMBIGUOUS"
  | "ORIGINAL_UNREADABLE"
  | "ORIGINAL_MALFORMED"
  | "ACT_MISMATCH"
  | "BINDING_MISMATCH"
  | "SIGNATURE_INVALID"
  | "ACT_IDENTITY_CONFLICT"
  | "WITNESS_MISSING"
  | "WITNESS_MISMATCH"
  | "ISSUE_ORIGINAL_REFUSED"
  | "ISSUE_BODY_CHANGED";

export interface ReleaseMatch {
  readonly origin: ReleaseOrigin;
  readonly act: P5ReleaseAct;
  /** DERIVED: the SHA-256 of the exact retained bytes (the message carries no digest of itself) */
  readonly message_sha256: string;
  readonly message: WorkshopReleaseMessage;
  /** REVOKE only: the independently authenticated original ISSUE it revokes */
  readonly issue?: ReleaseMatch;
  /** what this is and is not: a pass establishes nothing about authority, applicability, admission or effect */
  readonly claims: "CRYPTOGRAPHIC_AND_TYPED_SCOPE_MATCH_ONLY";
  /** false always: no pass here is a qualification, and a fixture pass is expressly noncanonical */
  readonly qualifies: false;
}
export type ReleaseAuthResult =
  | { readonly ok: true; readonly match: ReleaseMatch }
  | { readonly ok: false; readonly code: ReleaseRefusalCode; readonly detail: string };

export interface ReleaseAuthenticator {
  readonly origin: ReleaseOrigin;
  /** Authenticates the ONE retained original whose derived digest is `messageSha256`, as the requested act, against the witnessed originals. */
  authenticate(
    act: P5ReleaseAct,
    messageSha256: string,
    witnesses: ReleaseWitnesses,
  ): ReleaseAuthResult;
}

export type ReleaseFactoryRefusal =
  | "FIXTURE_IDENTITY_FORBIDDEN"
  | "FIXTURE_IDENTITY_REQUIRED"
  | "CAMPAIGN_NOT_ADOPTED"
  | "ADOPTED_BYTES_UNAVAILABLE"
  | "ADOPTED_SOURCE_UNQUALIFIED"
  | "FIXTURE_TRUST_INVALID";
export type ReleaseFactoryResult =
  | { readonly ok: true; readonly authenticator: ReleaseAuthenticator }
  | { readonly ok: false; readonly code: ReleaseFactoryRefusal; readonly detail: string };

/** The independent bindings an authenticator judges against. Built only by the two factories below; never exported. */
interface Trust {
  readonly origin: ReleaseOrigin;
  readonly campaign_id: string;
  readonly profile: { readonly profile_id: string; readonly raw_sha256: string };
  readonly constitution: PickupReleaseConstitution;
  readonly constitution_sha256: string;
  readonly public_key_spki_base64: string;
  readonly key_id: string;
  readonly policy: Policy;
}

const refuse = (code: ReleaseRefusalCode, detail: string): ReleaseAuthResult => ({
  ok: false,
  code,
  detail,
});
const refuseFactory = (code: ReleaseFactoryRefusal, detail: string): ReleaseFactoryResult => ({
  ok: false,
  code,
  detail,
});

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

/** The first rule a message breaks against the constitution, derived from the constitution only (a release repeats it and supplies nothing). */
function constitutionViolation(trust: Trust, m: WorkshopReleaseMessage): string | null {
  const c = trust.constitution;
  const s = m.scope;
  if (m.campaign_id !== trust.campaign_id) return "campaign";
  if (!canonicalEqual(m.profile, trust.profile)) return "profile";
  if (m.constitution_sha256 !== trust.constitution_sha256) return "constitution digest";
  if (!canonicalEqual(m.policy, trust.policy)) return "original policy or catalogue identity";
  if (m.original_source_id !== c.founding_source_id) return "original source";
  if (m.purpose !== c.source_purpose) return "signed source purpose";
  if (m.signer_key_id !== trust.key_id || c.signer_key_id !== trust.key_id) return "signer key";
  if (m.holder.holder_id !== c.initial_holder_id) return "acting holder";
  if (s.locality.world.entity_id !== c.scope.world_id) return "world";
  if (s.locality.locus.entity_id !== c.scope.locus_id) return "locus";
  if (
    s.job.demand_id !== c.scope.demand_id ||
    s.job.request_id !== c.scope.request_id ||
    s.job.operation_id !== c.scope.operation_id ||
    s.job.conserved_reference !== c.scope.conserved_reference
  )
    return "job identities";
  if (s.pc.pc_id !== c.scope.pc_id) return "PC";
  if (!canonicalEqual(s.output, c.scope.output)) return "class, quantity or condition";
  if (!canonicalEqual(m.terms, c.terms)) return "terms";
  if (m.card.text_sha256 !== c.card.text_sha256) return "card text";
  const a = m.authority;
  if (a.order.key !== c.governing_order_key) return "governing order";
  if (a.institution.key !== gipInstitutionIdentityKey(c.institution_id)) return "institution";
  if (a.office.key !== gipOfficeAuthorityLocusKey(c.institution_id, c.office_id))
    return "release office";
  if (a.scope_binding.key !== gipScopeBindingKey(c.institution_id, c.office_id, c.scope_binding_id))
    return "scope binding";
  if (m.release.key !== gipWorkshopPickupReleaseKey(c.scope.world_id, c.scope.operation_id))
    return "release key";
  return null;
}

function signatureValid(trust: Trust, bytes: Buffer, signature: Buffer): boolean {
  try {
    // the key must be a strict canonical Ed25519 SPKI whose id is the one the independent bindings name
    if (p5SignerKeyId(trust.public_key_spki_base64) !== trust.key_id) return false;
    const key = createPublicKey({
      key: Buffer.from(trust.public_key_spki_base64, "base64"),
      format: "der",
      type: "spki",
    });
    return key.asymmetricKeyType === "ed25519" && verify(null, bytes, key, signature);
  } catch {
    return false;
  }
}

/** Compares each asserted pin with the independently witnessed original; a missing or different witness refuses. */
function witnessViolation(
  m: WorkshopReleaseMessage,
  w: ReleaseWitnesses,
): { code: "WITNESS_MISSING" | "WITNESS_MISMATCH"; detail: string } | null {
  const pairs: [string, unknown, unknown][] = [
    ["authority.order", m.authority.order, w.authority?.order],
    ["authority.institution", m.authority.institution, w.authority?.institution],
    ["authority.office", m.authority.office, w.authority?.office],
    ["authority.scope_binding", m.authority.scope_binding, w.authority?.scope_binding],
    ["office_receipt", m.office_receipt, w.office_receipt],
    ["holder.proof", m.holder.proof, w.holder?.proof],
    ["holder.receipt", m.holder.receipt, w.holder?.receipt],
    ["scope.pc.binding", m.scope.pc.binding, w.pc_binding],
    ["scope.locality.world", m.scope.locality.world, w.locality?.world],
    ["scope.locality.locus", m.scope.locality.locus, w.locality?.locus],
    ["card.fact", m.card.fact, w.card?.fact],
    ["card.fact_sha256", m.card.fact_sha256, w.card?.fact_sha256],
    ["basis", m.basis, w.basis],
  ];
  if (m.act === "REVOKE") {
    const r = m.revoke;
    pairs.push(
      ["revoke.target", r.target, w.issue?.pin],
      ["revoke.target_receipt", r.target_receipt, w.issue?.receipt],
      ["revoke.issue_message_sha256", r.issue_message_sha256, w.issue?.message_sha256],
      ["revoke.witnesses.acceptance", r.witnesses.acceptance, w.current?.acceptance],
      ["revoke.witnesses.fence", r.witnesses.fence, w.current?.fence],
    );
  }
  for (const [name, asserted, witnessed] of pairs) {
    if (witnessed === undefined)
      return { code: "WITNESS_MISSING", detail: `no independent witness for ${name}` };
    if (!canonicalEqual(asserted, witnessed))
      return {
        code: "WITNESS_MISMATCH",
        detail: `the asserted ${name} is not the independently witnessed original`,
      };
  }
  return null;
}

/**
 * The immutable body a REVOKE shares with the ISSUE it revokes, each judged against the independently witnessed original of its own cut.
 * Deliberately NOT here: the authority pins, the office receipt and the holder's proof and receipt, which are the CURRENT competent
 * holder's evidence at the REVOKE's own cut and are compared with that cut's witnesses; the holder IDENTITY is here and is also pinned by
 * the constitution. Identical historical and current proof is not required and no succession is constructed.
 */
const ISSUE_BODY: readonly [string, (m: WorkshopReleaseMessage) => unknown][] = [
  ["campaign_id", (m) => m.campaign_id],
  ["profile", (m) => m.profile],
  ["constitution_sha256", (m) => m.constitution_sha256],
  ["policy", (m) => m.policy],
  ["original_source_id", (m) => m.original_source_id],
  ["signer_key_id", (m) => m.signer_key_id],
  ["holder identity", (m) => m.holder.holder_id],
  ["scope", (m) => m.scope],
  ["card", (m) => m.card],
  ["terms", (m) => m.terms],
];

function makeAuthenticator(
  trust: Trust,
  retained: WorkshopReleaseRetainedOriginals,
): ReleaseAuthenticator {
  const scope: ReleaseScope = {
    campaign_id: trust.campaign_id,
    profile_raw_sha256: trust.profile.raw_sha256,
  };

  const one = (
    act: P5ReleaseAct,
    digest: string,
    witnesses: ReleaseWitnesses,
  ): ReleaseAuthResult => {
    if (!/^[0-9a-f]{64}$/.test(digest))
      return refuse("DIGEST_INVALID", "a message digest is 64 lowercase hex characters");
    let refs: readonly string[];
    try {
      refs = retained.releaseByDigest(scope, digest);
    } catch {
      return refuse("ARCHIVE_UNAVAILABLE", "the retained archive could not answer the lookup");
    }
    const unique = [...new Set(refs)];
    if (unique.length === 0)
      return refuse("ORIGINAL_NOT_FOUND", "no retained original of this digest in this scope");
    if (unique.length > 1)
      return refuse(
        "ORIGINAL_AMBIGUOUS",
        "the lookup returned more than one candidate: none is chosen",
      );
    const ref = unique[0]!;
    let original: ReturnType<WorkshopReleaseRetainedOriginals["readRelease"]>;
    try {
      original = retained.readRelease(ref);
    } catch {
      return refuse("ARCHIVE_UNAVAILABLE", "the retained archive could not be read");
    }
    if (!original) return refuse("ORIGINAL_UNREADABLE", "the retained original cannot be read");
    const bytes = Buffer.from(original.bytes);
    const signature = Buffer.from(original.signature);
    if (ref !== digest || bytes.length > P5_RELEASE_MESSAGE_MAX_BYTES || signature.length !== 64)
      return refuse(
        "ORIGINAL_MALFORMED",
        "the retained original is oversize or has no 64-byte signature",
      );
    if (sha256Bytes(bytes) !== digest)
      return refuse(
        "ORIGINAL_MALFORMED",
        "the retained bytes are not the digest they are filed under",
      );
    let text: string;
    let wire: unknown;
    try {
      // ignoreBOM keeps a leading byte-order mark IN the text, so the canonical comparison below refuses it (two byte strings, one message)
      text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
      wire = JSON.parse(text);
    } catch {
      return refuse("ORIGINAL_MALFORMED", "the retained bytes are not strict UTF-8 JSON");
    }
    if (canonicalJson(wire) !== text)
      return refuse("ORIGINAL_MALFORMED", "the retained bytes are not the canonical encoding");
    const parsed = WorkshopReleaseMessageSchema.safeParse(wire);
    if (!parsed.success)
      return refuse("ORIGINAL_MALFORMED", "the retained bytes are not a strict release message");
    const message = parsed.data;
    if (message.act !== act)
      return refuse("ACT_MISMATCH", `the retained original is a ${message.act}, not a ${act}`);
    const violation = constitutionViolation(trust, message);
    if (violation !== null)
      return refuse("BINDING_MISMATCH", `the message does not match the independent ${violation}`);
    if (!signatureValid(trust, bytes, signature))
      return refuse(
        "SIGNATURE_INVALID",
        "the detached signature does not verify under the admitted key",
      );
    // anti-reuse of the act identity inside the retained history: exactly one original, and it is this one
    let acts: readonly string[];
    try {
      acts = retained.releaseByAct(scope, message.act_id);
    } catch {
      return refuse("ARCHIVE_UNAVAILABLE", "the retained archive could not answer the lookup");
    }
    if (acts.length !== 1 || acts[0] !== digest)
      return refuse(
        "ACT_IDENTITY_CONFLICT",
        "the act identity is not carried by exactly this one original",
      );
    const witnessed = witnessViolation(message, witnesses);
    if (witnessed) return refuse(witnessed.code, witnessed.detail);

    let issue: ReleaseMatch | undefined;
    if (message.act === "REVOKE") {
      // the ISSUE is judged at its OWN original cut: a REVOKE's current witnesses are never lent to it
      const inner = one(
        "ISSUE",
        message.revoke.issue_message_sha256,
        witnesses.issue?.original ?? {},
      );
      if (!inner.ok)
        return refuse(
          "ISSUE_ORIGINAL_REFUSED",
          `the revoked original ISSUE is refused: ${inner.code}`,
        );
      for (const [field, read] of ISSUE_BODY)
        if (!canonicalEqual(read(message), read(inner.match.message)))
          return refuse("ISSUE_BODY_CHANGED", `the revocation changes the issue's ${field}`);
      if (message.act_id === inner.match.message.act_id || digest === inner.match.message_sha256)
        return refuse("ISSUE_BODY_CHANGED", "the revocation is a fresh act, not the issue's");
      issue = inner.match;
    }
    return {
      ok: true,
      match: deepFreeze({
        origin: trust.origin,
        act,
        message_sha256: digest,
        message: structuredClone(message),
        ...(issue ? { issue } : {}),
        claims: "CRYPTOGRAPHIC_AND_TYPED_SCOPE_MATCH_ONLY" as const,
        qualifies: false as const,
      }),
    };
  };

  return Object.freeze<ReleaseAuthenticator>({
    origin: trust.origin,
    authenticate: (act, messageSha256, witnesses) => one(act, messageSha256, witnesses ?? {}),
  });
}

/**
 * THE LIVE GATE. Inputs: a campaign-identity string, the exact adopted profile bytes the host holds, the retained archive and the
 * original policy the campaign's history is under (an expectation to compare with, never a trust). Nothing here takes a row, a table,
 * a key or a binding. Refusal comes BEFORE the archive is touched; with the adoption table empty (this build) every campaign is refused.
 */
export function productionReleaseAuthentication(
  campaignId: string,
  adoptedProfileBytes: Uint8Array | undefined,
  /* eslint-disable @typescript-eslint/no-unused-vars -- the qualification fence refuses BEFORE the archive or the policy is read, so this build never uses them; the signature is the brief's and stays whole */
  retained: WorkshopReleaseRetainedOriginals,
  policy: Policy,
  /* eslint-enable @typescript-eslint/no-unused-vars */
): ReleaseFactoryResult {
  if (campaignId.startsWith(P5_FIXTURE_CAMPAIGN_PREFIX))
    return refuseFactory(
      "FIXTURE_IDENTITY_FORBIDDEN",
      "a fixture identity is never an adopted campaign",
    );
  const row = p5AdoptionForCampaign(campaignId);
  if (row === undefined)
    return refuseFactory(
      "CAMPAIGN_NOT_ADOPTED",
      "no adopted profile row names this campaign: nothing is authenticated",
    );
  if (adoptedProfileBytes === undefined)
    return refuseFactory("ADOPTED_BYTES_UNAVAILABLE", "the full adopted source is unavailable");
  const raw = Buffer.from(adoptedProfileBytes);
  const rawSha256 = sha256Bytes(raw);
  if (rawSha256 !== row.raw_sha256 || p5AdoptedCampaignId(row) !== campaignId)
    return refuseFactory(
      "ADOPTED_SOURCE_UNQUALIFIED",
      "the supplied bytes are not the adopted profile bytes",
    );
  const loaded = loadP5WorkshopProfile(raw);
  if (!loaded.ok)
    return refuseFactory(
      "ADOPTED_SOURCE_UNQUALIFIED",
      "the adopted source does not reparse under the strict loader",
    );
  const p = loaded.value.profile;
  const c = p.constitution;
  const keyId = p5SignerKeyId(p.signer.public_key_spki_der_base64);
  if (
    loaded.value.raw_sha256 !== row.raw_sha256 ||
    p.profile_id !== row.profile_id ||
    keyId === undefined ||
    keyId !== row.signer_key_id ||
    keyId !== c.signer_key_id ||
    keyId !== p.signer.signer_key_id_sha256_der ||
    c.source_purpose !== P5_RELEASE_MESSAGE_PURPOSE ||
    p.signer.purpose !== c.source_purpose ||
    p.signer.holder !== c.initial_holder_id ||
    p.signer.office !== c.office_id ||
    p.signer.gm_host_use_authorized ||
    c.founding_source_id !== row.source ||
    p.q13_adoption_input.original_source_id !== row.source ||
    p.q13_adoption_input.author !== row.author ||
    c.scope.pc_id !== row.pc_id ||
    c.scope.world_id !== row.locality.world_id ||
    c.scope.locus_id !== row.locality.locus_id
  )
    return refuseFactory(
      "ADOPTED_SOURCE_UNQUALIFIED",
      "the adopted source does not match its adoption row",
    );
  // THE QUALIFICATION FENCE. The loader's own verdict for any source it can load today is the bounded intake: `adoptable: false`,
  // `qv1: HOLD`, with `hold_recipes`, `unvalidated_inputs` and `held_fields`. That is NOT a QV-1 pass, and an adoption row carries no
  // independent complete-qualification evidence. So no production authenticator exists in this build: the refusal below comes BEFORE the
  // archive is touched, nothing is fabricated to satisfy it, and a positive cryptographic exercise is possible only through the
  // fixture-only origin. (A later qualification and adoption is separately held; nothing here wires or prepares it.)
  const intake: {
    readonly verdict: string;
    readonly adoptable: boolean;
    readonly qv1: string;
    readonly hold_recipes: readonly string[];
    readonly unvalidated_inputs: readonly string[];
    readonly held_fields: readonly string[];
  } = loaded.value.intake;
  if (
    intake.adoptable !== true ||
    intake.qv1 === "HOLD" ||
    intake.hold_recipes.length > 0 ||
    intake.unvalidated_inputs.length > 0 ||
    intake.held_fields.length > 0
  )
    return refuseFactory(
      "ADOPTED_SOURCE_UNQUALIFIED",
      `the adopted source is the loader's bounded intake (${intake.verdict}, qv1 ${intake.qv1}), not a qualified source`,
    );
  return refuseFactory(
    "ADOPTED_SOURCE_UNQUALIFIED",
    "no independent complete-qualification evidence exists for an adopted source: production authentication is held",
  );
}

/** The FIXTURE-ONLY trust of a disposable release exercise: labelled, noncanonical, and never convertible into adopted trust. */
export interface ReleaseFixtureTrust {
  readonly campaign_id: string;
  readonly profile: { readonly profile_id: string; readonly raw_sha256: string };
  readonly constitution: unknown;
  readonly public_key_spki_base64: string;
}

/**
 * Plumbing only: verifies a DISPOSABLE signed exercise under a labelled fixture campaign. The result's origin is FIXTURE_NONCANONICAL and
 * `qualifies` is false. It refuses every adopted identity and every identity that is not a fixture, so it can neither mint adopted trust
 * nor be reached by a production campaign; and an adopted result can only come from `productionReleaseAuthentication`.
 */
export function fixtureReleaseAuthentication(
  fixture: ReleaseFixtureTrust,
  retained: WorkshopReleaseRetainedOriginals,
  policy: Policy,
): ReleaseFactoryResult {
  if (!fixture.campaign_id.startsWith(P5_FIXTURE_CAMPAIGN_PREFIX))
    return refuseFactory(
      "FIXTURE_IDENTITY_REQUIRED",
      "fixture verification runs only under a fixture campaign identity",
    );
  const constitution = PickupReleaseConstitutionSchema.safeParse(fixture.constitution);
  const keyId = p5SignerKeyId(fixture.public_key_spki_base64);
  if (
    !constitution.success ||
    keyId === undefined ||
    keyId !== constitution.data.signer_key_id ||
    constitution.data.source_purpose !== P5_RELEASE_MESSAGE_PURPOSE
  )
    return refuseFactory(
      "FIXTURE_TRUST_INVALID",
      "the fixture constitution or key is not strict and consistent",
    );
  return {
    ok: true,
    authenticator: makeAuthenticator(
      {
        origin: "FIXTURE_NONCANONICAL",
        campaign_id: fixture.campaign_id,
        profile: { ...fixture.profile },
        constitution: structuredClone(constitution.data),
        constitution_sha256: sha256Canonical(constitution.data),
        public_key_spki_base64: fixture.public_key_spki_base64,
        key_id: keyId,
        policy: structuredClone(policy),
      },
      retained,
    ),
  };
}
