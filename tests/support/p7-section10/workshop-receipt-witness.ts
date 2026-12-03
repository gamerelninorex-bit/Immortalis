// F-014B P-7 E2 (BLUE WAIT-6 / P7-E2 brief, issue #180) - the test-local, READ-ONLY native journal witness for the ORIGINAL Workshop
// addressed-notice receipt. MECHANISM ONLY and NON-WRITING; a test diagnostic, never a canonical classification.
//
// WHAT IT DOES. The Epistemic owner derives the receipt of a Workshop addressed notice (`deriveWorkshopReceipt`) only in one window: after the
// original sealed Temporal transaction and the event-specific AVAILABLE AUDITORY Health close, with the by-PC wait index still OPEN and
// before by-PC reconciliation. This module shows the receipt was actually COMMITTED in that window, by the original owner, from the real
// journal. It reads the campaign journal (committed groups, receipts, revisions) and verifies, with the OWNERS' OWN derivation, that
//   - the occurrence is the journal's genuine World-State fact of this campaign and PC, settled in the sealed transaction of its X;
//   - the access event, the actor-accessible packet and the sealed provenance are the three writes of ONE committed group under the receipt
//     stage's own derived group and intent identity, whose journal receipt (campaign, intent, canonical hash, rule, authority, revision)
//     is the group's own;
//   - that group EQUALS (canonically, every field) what `deriveWorkshopReceipt` derives, at the journal prestate just before it, from the
//     prestate's committed facts (Health close, enrolment, wait index, host, PC binding) and the signed recipient authority the caller
//     supplies. The authority is retained SIGNED evidence (public body, signature, trusted fixture public key) that the witness itself
//     qualifies: signature, exact signed-body shape, purpose, occurrence, PC and witnessed PC binding, and the stored sidecar metadata must
//     agree with the signed body. A name-only recipient callback is never accepted here; absent, foreign, forged, rebound or stale it
//     derives nothing, and nothing closes. KNOWN LIMIT (reported, not repaired): the committed group does not record WHICH authority
//     backed it, so authority attribution is conditional on the verified fixture authority (`attribution_limit`);
//   - the order is occurrence < Health close < receipt and sealed transaction < receipt <= cut, with no fact after the cut, and the
//     access-established instant is not later than the instant the sealed transaction stopped at (no future fact). The sealed stop is the
//     EARLIEST the receipt could have been published: the actual canonical receipt time and elapsed latency are NOT established.
//
// WHAT IT DOES NOT DO. It does not classify any section 10 member, closes no obligation of the E0 checker, and is NOT wired into it: the E0
// checker stays exactly as accepted (generic NON_OBSERVATION_ACCESS still derives from a Temporal object declaration, DIRECT_OBSERVATION
// from the E1 native verifier, aggregate NOT_ACCEPTED). It proves no player option, comprehension or first choice, and is no production
// permission. It holds ONLY the store's read methods (the type below has no commit, no close and no listing), so it cannot write.
//
// HISTORY IS NARROW BY DESIGN, EXACTLY AS IN P7-E1. A fact is visible "at a cut" only when the group that committed ITS CURRENT VERSION is
// strictly valid and committed at or before the cut; a fact whose current version moved after the cut is hidden, never reconstructed. So
// the witness holds in the original window and REFUSES once by-PC reconciliation (or any later write) moved a source the derivation reads:
// it never accepts a derivation from a source it cannot show at the original prestate. The evidence is valid only for the journal head it
// was issued at: ANY changed head refuses and the evidence must be reissued; no ancestry is inferred.
import { createPublicKey, verify as verifySignature } from "node:crypto";
import {
  ACCESS_CLASS_ACTOR_ACCESSIBLE,
  ACCESS_CLASS_ENGINE_SEALED,
  AccessDisseminationEventSchema,
  AccessEventSchema,
  AccessiblePacketSchema,
  CANON_WRITE_AUTHORITY,
  CanonicalTimeSchema,
  CommitGroupSchema,
  FACET_EPISTEMIC_ACCESS,
  GmWaitStoredTransactionSchema,
  MODE_BOUNDED_SHARED_ACCESS,
  OWNER_EPISTEMIC_ACCESS,
  OWNER_WORLD_STATE,
  PLAYER_CHARACTER_BINDING_KEY,
  RECIPIENT_ROLE_PLAYER_CHARACTER,
  SealedEngineProvenanceSchema,
  accessEventKey,
  accessPacketKey,
  accessProvenanceKey,
  compareTime,
  temporalGmWaitByPcKey,
  temporalTransactionKey,
  type CanonicalTime,
  type CommitGroup,
  type CommitReceipt,
  type OwnerFact,
} from "@immortalis/contracts";
import {
  WorkshopNoticeOccurrenceSchema,
  WorkshopSensoryCloseSchema,
  workshopCloseKey,
} from "../../../packages/contracts/src/workshop-opening.ts";
import { isBroadcastEvent } from "../../../packages/engine/src/epistemic/derive.ts";
import { gmWaitTransactionId } from "../../../packages/engine/src/gm-wait-identity.ts";
import { canonicalEqual, sha256Canonical } from "../../../packages/engine/src/hash.ts";
import {
  deriveWorkshopReceipt,
  workshopReceiptStage,
  type WorkshopRecipientSource,
} from "../../../packages/engine/src/owners/workshop/epistemic-notice.ts";
import { workshopHost } from "../../../packages/engine/src/owners/workshop/glassbell.ts";
import {
  workshopMatches,
  workshopRef,
  type WorkshopView,
} from "../../../packages/engine/src/owners/workshop/publication.ts";
import { EPISTEMIC_ACCESS_RULE } from "../../../packages/engine/src/owners/registry.ts";
import { stageGroupId, stageIntentId } from "../../../packages/engine/src/temporal/identity.ts";
import type { ReadOnlyStore } from "./native-observation.ts";

export type { ReadOnlyStore };

/** The opaque evidence: one authentic campaign journal at ONE head and ONE exact cut. Issued only by `bindWorkshopReceiptEvidence`. */
export interface WorkshopReceiptEvidence {
  readonly campaign_id: string;
  readonly cut_revision: number;
}

export interface WorkshopReceiptQuery {
  /** the key of the original World-State notice occurrence the receipt answers */
  readonly occurrence_key: string;
  /**
   * The RETAINED signed recipient authority and the trusted fixture key it must verify under. It is qualified HERE (signature, exact signed
   * body, agreement with the stored metadata, prestate pins): the witness never calls a caller-supplied recipient callback. Absent or
   * unqualified: nothing closes.
   */
  readonly authority: RetainedRecipientAuthority | undefined;
  /** the checker's explicit canonical cut: REQUIRED. Evidence of a past receipt may lie before it, never after */
  readonly canonical_cut?: CanonicalTime | undefined;
}

/**
 * TEST-ONLY retained original recipient authorization of the signed disposable B3 Lane X owner: the PUBLIC signed body and signature and the
 * metadata the fixture stored beside them (never a private key), plus the one trusted disposable public key (SPKI DER, base64).
 */
export interface RetainedRecipientAuthority {
  readonly trusted_public_key_spki_base64: string;
  readonly delivered: {
    readonly body: { readonly bytes: string; readonly signature: string };
    readonly refs: unknown;
    readonly occurrence: unknown;
    readonly host: string;
  } | null;
}

/** What the journal proves when the verdict is ok: every identity and ordering fact of the one receipt. */
export interface WorkshopReceiptWitness {
  readonly campaign_id: string;
  readonly pc_id: string;
  readonly x: string;
  readonly notice_id: string;
  readonly event_key: string;
  readonly packet_key: string;
  readonly provenance_key: string;
  readonly group_id: string;
  readonly intent_id: string;
  readonly group_sha256: string;
  readonly receipt_revision: number;
  readonly occurrence_revision: number;
  readonly close_revision: number;
  readonly seal_revision: number;
  /** the access-established instant (F-014D basis time) */
  readonly established_at: CanonicalTime;
  /**
   * The instant the sealed transaction stopped at: the EARLIEST the receipt can have been published. The receipt group carries no
   * timestamp, so the ACTUAL canonical receipt time (and any elapsed latency after the access was established) is NOT proven here; what is
   * proven is the journal order and the fixture's observed instants.
   */
  readonly earliest_publication_at: CanonicalTime;
  readonly actual_receipt_time: "NOT_ESTABLISHED";
  /** the qualification of the recipient authority: the signed fixture body was verified and agrees with its metadata and the prestate */
  readonly authority: {
    readonly qualification: "FIXTURE_SIGNED_RETAINED_AUTHORITY_VERIFIED";
    readonly signed_body_sha256: string;
    readonly witness_refs: readonly unknown[];
  };
  /**
   * A KNOWN ORIGINAL-OWNER LIMIT, never a PASS of attribution: the committed group does not record which authority backed it (its
   * witnesses collapse into pinned reads), so "the receipt was backed by THIS authority" is conditional on the verified fixture authority.
   */
  readonly attribution_limit: "RECEIPT_GROUP_DOES_NOT_BIND_AUTHORITY";
}

/** A diagnostic result: never a canonical classification. */
export interface WorkshopReceiptVerdict {
  readonly ok: boolean;
  readonly code: string;
  readonly detail: string;
  readonly witness?: WorkshopReceiptWitness;
}

class Refusal extends Error {
  readonly code: string;
  readonly detail: string;
  constructor(code: string, detail: string) {
    super(`${code}: ${detail}`);
    this.code = code;
    this.detail = detail;
  }
}
const fail = (code: string, detail: string): never => {
  throw new Refusal(code, detail);
};
const refuse = (code: string, detail: string): WorkshopReceiptVerdict => ({
  ok: false,
  code,
  detail,
});

interface Committed {
  readonly group: CommitGroup;
  readonly receipt: CommitReceipt;
}

/** One committed group of THIS campaign exactly as the journal holds it; the canonical hash is RECOMPUTED here, never trusted. */
function strictCommitted(store: ReadOnlyStore, campaignId: string, groupId: string): Committed {
  if (store.committedGroupById === undefined)
    return fail("JOURNAL_BY_ID_UNAVAILABLE", "the store cannot show a committed group by id");
  const group = store.committedGroupById(groupId);
  if (group === null) return fail("GROUP_NOT_COMMITTED", groupId);
  if (!CommitGroupSchema.safeParse(group).success) return fail("GROUP_INVALID", groupId);
  if (group.group_id !== groupId) return fail("GROUP_IDENTITY_MISMATCH", groupId);
  if (!canonicalEqual(store.committedGroup(group.intent_id), group))
    return fail("GROUP_INDEX_DISAGREES", groupId);
  const receipt = store.lookupReceipt(group.intent_id);
  if (receipt === null) return fail("RECEIPT_MISSING", group.intent_id);
  if (receipt.group_id !== group.group_id || receipt.intent_id !== group.intent_id)
    return fail("RECEIPT_NOT_THIS_GROUP", `${receipt.group_id} / ${receipt.intent_id}`);
  if (group.campaign_id !== campaignId || receipt.campaign_id !== campaignId)
    return fail("CAMPAIGN_MISMATCH", groupId);
  if (sha256Canonical(group) !== receipt.group_sha256) return fail("GROUP_HASH_MISMATCH", groupId);
  if (
    !canonicalEqual(receipt.basis.rule, group.rule) ||
    !canonicalEqual(receipt.basis.authority, group.authority)
  )
    return fail("RECEIPT_BASIS_NOT_THE_GROUP", groupId);
  if (!Number.isInteger(receipt.revision) || receipt.revision < 1)
    return fail("RECEIPT_REVISION_INVALID", String(receipt.revision));
  return { group, receipt };
}

/** Why `fact` is not the exact write of the committed group that names it, or null: every material field, not the value alone. */
function writeViolation(fact: OwnerFact, c: Committed): string | null {
  const writes = c.group.writes.filter((w) => w.key === fact.key);
  if (writes.length !== 1) return "GROUP_DOES_NOT_WRITE_IT";
  const w = writes[0]!;
  if (
    w.owner !== fact.owner ||
    w.facet !== fact.facet ||
    c.group.owner !== fact.owner ||
    c.group.facet !== fact.facet
  )
    return "WRITE_OWNER_FACET_MISMATCH";
  if (
    !canonicalEqual(w.value, fact.value) ||
    w.unit !== fact.unit ||
    w.basis !== fact.basis ||
    w.secrecy !== fact.secrecy
  )
    return "WRITE_PAYLOAD_MISMATCH";
  if (w.expected_version + 1 !== fact.version) return "WRITE_VERSION_MISMATCH";
  if (
    fact.provenance.group_id !== c.group.group_id ||
    fact.provenance.intent_id !== c.group.intent_id ||
    fact.provenance.cause !== c.group.cause ||
    !canonicalEqual(fact.provenance.rule, c.group.rule)
  )
    return "PROVENANCE_NOT_THE_GROUP";
  return null;
}

/** A read-only view of the campaign AS OF one journal revision, strict about every fact it shows. */
interface View {
  get(key: string): OwnerFact | undefined;
  why(key: string): string | undefined;
  committed(groupId: string): Committed;
  /** the journal revision at which the group that committed the fact's current version committed */
  revisionOf(fact: OwnerFact): number;
}

function makeView(store: ReadOnlyStore, campaignId: string, cut: number): View {
  const groups = new Map<string, Committed | Refusal>();
  const facts = new Map<string, OwnerFact | undefined>();
  const hidden = new Map<string, string>();
  const committed = (groupId: string): Committed => {
    let hit = groups.get(groupId);
    if (hit === undefined) {
      try {
        hit = strictCommitted(store, campaignId, groupId);
      } catch (e) {
        if (!(e instanceof Refusal)) throw e;
        hit = e;
      }
      groups.set(groupId, hit);
    }
    if (hit instanceof Refusal) throw hit;
    return hit;
  };
  const get = (key: string): OwnerFact | undefined => {
    if (facts.has(key)) return facts.get(key);
    let shown: OwnerFact | undefined;
    const fact = store.getFact(key);
    if (fact !== undefined) {
      try {
        const c = committed(fact.provenance.group_id);
        const why = writeViolation(fact, c);
        if (why !== null) hidden.set(key, why);
        else if (c.receipt.revision > cut) hidden.set(key, "AFTER_CUT");
        else shown = fact;
      } catch (e) {
        if (!(e instanceof Refusal)) throw e;
        hidden.set(key, e.code);
      }
    }
    facts.set(key, shown);
    return shown;
  };
  return {
    get,
    why: (k) => hidden.get(k),
    committed,
    revisionOf: (fact) => committed(fact.provenance.group_id).receipt.revision,
  };
}

interface Bound {
  readonly store: ReadOnlyStore;
  readonly campaign_id: string;
  readonly head_revision: number;
  readonly head_journal_sha256: string;
  readonly head_state_sha256: string;
  readonly cut_revision: number;
  readonly cut_error: string | null;
}
/** The registry of issued evidence: an object that is not here was not issued here. */
const ISSUED = new WeakMap<object, Bound>();

/**
 * Binds one campaign journal at its CURRENT head and one exact cut into one opaque evidence value. `cutRevision` defaults to the head; an
 * explicit cut must be an integer from 0 to the head revision, otherwise the evidence is issued INVALID and every verification refuses it
 * (a future, negative, fractional or non-numeric cut is never clamped or reinterpreted).
 */
export function bindWorkshopReceiptEvidence(
  store: ReadOnlyStore,
  opts: { readonly cutRevision?: number } = {},
): WorkshopReceiptEvidence {
  const head = store.head();
  const requested = opts.cutRevision ?? head.revision;
  const cutError =
    typeof requested !== "number" || !Number.isInteger(requested)
      ? "the cut is not an integer journal revision"
      : requested < 0
        ? "the cut precedes the journal"
        : requested > head.revision
          ? `the cut ${requested} is beyond the journal head ${head.revision}`
          : null;
  const evidence: WorkshopReceiptEvidence = Object.freeze({
    campaign_id: head.campaign_id,
    cut_revision: requested,
  });
  ISSUED.set(evidence, {
    store,
    campaign_id: head.campaign_id,
    head_revision: head.revision,
    head_journal_sha256: head.journal_head_sha256,
    head_state_sha256: head.state_sha256,
    cut_revision: cutError === null ? requested : head.revision,
    cut_error: cutError,
  });
  return evidence;
}

/**
 * Verifies that the original receipt of one Workshop addressed notice was actually committed, in its original window, at the evidence's
 * cut. Returns a diagnostic verdict; never throws for a refusal.
 */
export function verifyWorkshopReceipt(
  evidence: WorkshopReceiptEvidence,
  q: WorkshopReceiptQuery,
): WorkshopReceiptVerdict {
  const bound = ISSUED.get(evidence);
  if (bound === undefined)
    return refuse("WORKSHOP_EVIDENCE_NOT_ISSUED", "the evidence was not issued by this witness");
  try {
    return verifyBound(bound, q);
  } catch (e) {
    if (e instanceof Refusal) return refuse(e.code, e.detail);
    throw e;
  }
}

/**
 * Qualifies the RETAINED signed recipient authority independently of the owner's callback: the signature verifies under the trusted
 * disposable key; the signed body is exactly {purpose, exact, pc, refs}; the body names THIS occurrence at its prestate version, THIS PC and
 * witness refs that are each the prestate fact (and include the Role Registry PC binding); and the metadata stored beside the signed body
 * (refs, occurrence, host) AGREES with the signed body. Only then is a recipient source built here from the validated refs, so a name-only
 * callback, a detached or rebound metadata record, or a validly signed body for something else never derives a receipt.
 */
function qualifyRecipientAuthority(
  authority: RetainedRecipientAuthority | undefined,
  prestate: WorkshopView,
  occurrence: OwnerFact,
  pcId: string,
): { source: WorkshopRecipientSource; signed_body_sha256: string; refs: readonly unknown[] } {
  if (authority === undefined || authority.delivered === null)
    return fail("RECIPIENT_AUTHORITY_ABSENT", "no retained signed recipient authority");
  const { delivered } = authority;
  let bytes: Buffer;
  let signature: Buffer;
  try {
    bytes = Buffer.from(delivered.body.bytes, "base64");
    signature = Buffer.from(delivered.body.signature, "base64");
    const key = createPublicKey({
      key: Buffer.from(authority.trusted_public_key_spki_base64, "base64"),
      type: "spki",
      format: "der",
    });
    if (!verifySignature(null, bytes, key, signature))
      return fail("RECIPIENT_SIGNATURE_INVALID", "not signed by the trusted fixture key");
  } catch (e) {
    if (e instanceof Refusal) throw e;
    return fail("RECIPIENT_SIGNATURE_INVALID", "the retained authority cannot be verified");
  }
  let body: unknown;
  try {
    body = JSON.parse(bytes.toString("utf8"));
  } catch {
    return fail("RECIPIENT_BODY_NOT_PARSABLE", "the signed bytes are not JSON");
  }
  const b = body as { purpose?: unknown; exact?: unknown; pc?: unknown; refs?: unknown };
  if (
    typeof body !== "object" ||
    body === null ||
    !canonicalEqual(Object.keys(body).sort(), ["exact", "pc", "purpose", "refs"])
  )
    return fail("RECIPIENT_BODY_NOT_THE_SIGNED_SHAPE", "unexpected fields in the signed body");
  if (b.purpose !== "fixture:recipient") return fail("RECIPIENT_BODY_PURPOSE", String(b.purpose));
  if (!canonicalEqual(b.exact, workshopRef(occurrence)))
    return fail("RECIPIENT_BODY_NOT_THIS_OCCURRENCE", occurrence.key);
  if (b.pc !== pcId) return fail("RECIPIENT_BODY_NOT_THIS_PC", String(b.pc));
  if (
    !canonicalEqual(delivered.refs, b.refs) ||
    !canonicalEqual(delivered.occurrence, b.exact) ||
    delivered.host !== b.pc
  )
    return fail("RECIPIENT_METADATA_DISAGREES_WITH_THE_SIGNED_BODY", occurrence.key);
  const refs = b.refs;
  if (!Array.isArray(refs) || refs.length === 0)
    return fail("RECIPIENT_BODY_NO_WITNESS", "the signed body names no witness");
  const facts: OwnerFact[] = [];
  for (const ref of refs as Parameters<typeof workshopMatches>[1][]) {
    const fact = prestate.get(ref.key);
    if (!workshopMatches(fact, ref))
      return fail("RECIPIENT_WITNESS_NOT_AT_PRESTATE", String(ref.key));
    facts.push(fact);
  }
  if (!facts.some((f) => f.key === PLAYER_CHARACTER_BINDING_KEY))
    return fail("RECIPIENT_BINDING_NOT_WITNESSED", PLAYER_CHARACTER_BINDING_KEY);
  return {
    source: { recipient: () => ({ witnesses: facts, capability: null }) },
    signed_body_sha256: sha256Canonical(bytes.toString("base64")),
    refs,
  };
}

function verifyBound(bound: Bound, q: WorkshopReceiptQuery): WorkshopReceiptVerdict {
  if (bound.cut_error !== null) return fail("CUT_INVALID", bound.cut_error);
  const { store } = bound;
  const head = store.head();
  if (head.campaign_id !== bound.campaign_id)
    return fail("CAMPAIGN_MISMATCH", `${head.campaign_id} is not ${bound.campaign_id}`);
  if (head.revision < bound.head_revision)
    return fail("JOURNAL_REWOUND", `${head.revision} < ${bound.head_revision}`);
  if (head.revision > bound.head_revision)
    return fail(
      "JOURNAL_HEAD_ADVANCED",
      `${head.revision} > ${bound.head_revision}: no ancestry is proven, reissue the evidence on the new head`,
    );
  if (
    head.journal_head_sha256 !== bound.head_journal_sha256 ||
    head.state_sha256 !== bound.head_state_sha256
  )
    return fail("JOURNAL_NOT_THE_PINNED_ONE", `revision ${head.revision}`);
  if (q.canonical_cut === undefined)
    return fail("CANONICAL_CUT_ABSENT", "the checker supplied no canonical cut");
  if (!CanonicalTimeSchema.safeParse(q.canonical_cut).success)
    return fail("CANONICAL_CUT_INVALID", "the checker's canonical cut is not a canonical time");
  const canonicalCut = q.canonical_cut;
  const cut = bound.cut_revision;
  const view = makeView(store, bound.campaign_id, cut);
  const need = (key: string, absent: string): OwnerFact => {
    const f = view.get(key);
    if (f !== undefined) return f;
    const why = view.why(key);
    return why !== undefined && why !== "AFTER_CUT"
      ? fail(why, key)
      : fail(absent, `${key} @${cut}`);
  };

  // route separation: only the Workshop's own original occurrence answers here. A broadcast exposure is never individual receipt, and no
  // other record (a generic scheduled packet, an E1 observation, an audience projection) is a stand-in for it.
  const occurrence = need(q.occurrence_key, "OCCURRENCE_ABSENT_AT_CUT");
  const dissemination = AccessDisseminationEventSchema.safeParse(occurrence.value);
  if (dissemination.success && isBroadcastEvent(dissemination.data))
    return fail("BROADCAST_NOT_RECEIPT", occurrence.key);
  const parsed = WorkshopNoticeOccurrenceSchema.safeParse(occurrence.value);
  if (!parsed.success || occurrence.owner !== OWNER_WORLD_STATE)
    return fail("NOT_THE_WORKSHOP_OCCURRENCE", occurrence.key);
  const e = parsed.data;
  if (e.campaign_id !== bound.campaign_id) return fail("OCCURRENCE_OTHER_CAMPAIGN", e.campaign_id);
  const occurrenceRevision = view.revisionOf(occurrence);

  // one clock: the checker's canonical cut and the access instant compare, and the access is not after the cut
  const against = compareTime(e.at, canonicalCut);
  if (against === null)
    return fail("CLOCK_NOT_ONE_BASIS", "the access time and the canonical cut are incomparable");
  if (against > 0) return fail("EVIDENCE_AFTER_CANONICAL_CUT", occurrence.key);

  // the receipt: ONE group, under the receipt stage's own derived identity, writing exactly the event, the packet and the provenance
  const eventId = `workshop-notice:${e.notice_id}`;
  const eventKey = accessEventKey(eventId);
  const packetKey = accessPacketKey(eventId, e.pc_id);
  const provenanceKey = accessProvenanceKey(eventId, e.pc_id);
  const eventFact = need(eventKey, "RECEIPT_ABSENT_AT_CUT");
  const packet = need(packetKey, "PACKET_ABSENT_AT_CUT");
  const provenance = need(provenanceKey, "PROVENANCE_ABSENT_AT_CUT");
  const stage = workshopReceiptStage(e);
  const groupId = stageGroupId(stage);
  if (
    eventFact.provenance.group_id !== groupId ||
    packet.provenance.group_id !== groupId ||
    provenance.provenance.group_id !== groupId
  )
    return fail(
      "RECEIPT_NOT_ONE_STAGE_GROUP",
      [eventFact, packet, provenance].map((f) => f.provenance.group_id).join(" / "),
    );
  const receipt = view.committed(groupId);
  if (receipt.group.intent_id !== stageIntentId(stage))
    return fail("RECEIPT_INTENT_NOT_DERIVED", receipt.group.intent_id);
  const keys = receipt.group.writes.map((w) => w.key);
  if (!canonicalEqual(keys, [eventKey, packetKey, provenanceKey]))
    return fail("RECEIPT_GROUP_WRITES_OTHER_KEYS", keys.join(","));
  if (
    receipt.group.owner !== OWNER_EPISTEMIC_ACCESS ||
    receipt.group.facet !== FACET_EPISTEMIC_ACCESS ||
    !canonicalEqual(receipt.group.rule, EPISTEMIC_ACCESS_RULE) ||
    !canonicalEqual(receipt.group.authority, CANON_WRITE_AUTHORITY)
  )
    return fail("RECEIPT_NOT_THE_EPISTEMIC_OWNER_GROUP", groupId);
  if (receipt.group.writes.some((w) => w.expected_version !== 0))
    return fail("RECEIPT_NOT_CREATE_ONLY", groupId);
  if (
    eventFact.secrecy !== ACCESS_CLASS_ENGINE_SEALED ||
    packet.secrecy !== ACCESS_CLASS_ACTOR_ACCESSIBLE ||
    provenance.secrecy !== ACCESS_CLASS_ENGINE_SEALED
  )
    return fail(
      "SECRECY_CLASS_NOT_SEPARATED",
      `${eventFact.secrecy} / ${packet.secrecy} / ${provenance.secrecy}`,
    );
  const receiptRevision = receipt.receipt.revision;
  if (receiptRevision > cut) return fail("RECEIPT_AFTER_CUT", `${receiptRevision} > ${cut}`);

  // the receipt is individualized: a bounded shared access, addressed to the one PC, sourced at THIS occurrence
  const event = AccessEventSchema.safeParse(eventFact.value);
  if (!event.success) return fail("EVENT_NOT_BOUNDED_ACCESS", eventKey);
  if (
    event.data.mode !== MODE_BOUNDED_SHARED_ACCESS ||
    event.data.recipient_role !== RECIPIENT_ROLE_PLAYER_CHARACTER ||
    event.data.participants.length !== 1 ||
    event.data.participants[0] !== e.pc_id
  )
    return fail("WRONG_RECIPIENT", eventKey);
  if (
    event.data.source.owner !== occurrence.owner ||
    event.data.source.fact_key !== occurrence.key ||
    event.data.source.version !== occurrence.version
  )
    return fail("RECEIPT_NOT_SOURCED_AT_THE_OCCURRENCE", eventKey);
  if (compareTime(event.data.established_at, e.at) !== 0)
    return fail("ACCESS_INSTANT_NOT_THE_OCCURRENCE", eventKey);
  const packetValue = AccessiblePacketSchema.safeParse(packet.value);
  const provenanceValue = SealedEngineProvenanceSchema.safeParse(provenance.value);
  if (!packetValue.success || !provenanceValue.success)
    return fail("RECEIPT_PRODUCTS_INVALID", packetKey);

  // the original sealed transaction of this X settles the occurrence's group, and the receipt is committed AFTER it (post-seal)
  const atCut: WorkshopView = { campaign_id: bound.campaign_id, revision: cut, get: view.get };
  const host = workshopHost(atCut);
  if (host === undefined || host.pc !== e.pc_id) return fail("PC_NOT_THE_BOUND_HOST", e.pc_id);
  const sealKey = temporalTransactionKey(gmWaitTransactionId(e.x));
  const seal = need(sealKey, "SEAL_ABSENT_AT_CUT");
  const settled = GmWaitStoredTransactionSchema.safeParse(seal.value);
  if (!settled.success || settled.data.x !== e.x || !("stage_policy" in settled.data))
    return fail("SEAL_NOT_THE_STAGED_TRANSACTION_OF_X", sealKey);
  if (!settled.data.stages.some((s) => s.group_id === occurrence.provenance.group_id))
    return fail("OCCURRENCE_NOT_SETTLED_BY_THE_SEAL", occurrence.key);
  const sealRevision = view.revisionOf(seal);
  if (sealRevision >= receiptRevision)
    return fail("RECEIPT_NOT_AFTER_THE_SEAL", `${sealRevision} >= ${receiptRevision}`);
  const sealedStop = settled.data.outcome.actual_stop;
  const stopped = compareTime(e.at, sealedStop);
  if (stopped === null) return fail("CLOCK_NOT_ONE_BASIS", "the access and the seal stop differ");
  if (stopped > 0) return fail("ACCESS_AFTER_THE_SEALED_STOP", occurrence.key);

  // the event-specific Health close is committed before the receipt and says AVAILABLE for THIS occurrence (the owner derivation re-reads it)
  const closeKey = workshopCloseKey(
    e.pc_id,
    sha256Canonical([bound.campaign_id, occurrence.key, host.host.key, "AUDITORY"]),
  );
  const close = need(closeKey, "HEALTH_CLOSE_ABSENT_AT_CUT");
  const closeValue = WorkshopSensoryCloseSchema.safeParse(close.value);
  if (!closeValue.success || closeValue.data.result !== "AVAILABLE")
    return fail("HEALTH_NOT_AVAILABLE", closeKey);
  const closeRevision = view.revisionOf(close);
  if (!(occurrenceRevision < closeRevision && closeRevision < receiptRevision))
    return fail(
      "NOT_OCCURRENCE_THEN_CLOSE_THEN_RECEIPT",
      `${occurrenceRevision} < ${closeRevision} < ${receiptRevision}`,
    );

  // the original window: every source the owner read is at the version the receipt group pinned (a moved source is never reconstructed)
  for (const r of receipt.group.reads) {
    const now = store.getFact(r.key);
    if (now === undefined) return fail("ORIGINAL_SOURCE_ABSENT", r.key);
    if (now.version !== r.version)
      return fail("ORIGINAL_SOURCE_VERSION_MOVED", `${r.key}@${r.version} is now @${now.version}`);
  }
  const indexKey = temporalGmWaitByPcKey(e.pc_id);
  if (!receipt.group.reads.some((r) => r.key === indexKey))
    return fail("RECEIPT_DID_NOT_READ_THE_OPEN_INDEX", indexKey);

  // THE owner's own derivation, at the journal prestate just before the receipt, from the retained recipient authority: the committed
  // group must equal it exactly. At that prestate the receipt's own writes do not exist, so the owner's duplicate guard is exercised
  const before = makeView(store, bound.campaign_id, receiptRevision - 1);
  const prestate: WorkshopView = {
    campaign_id: bound.campaign_id,
    revision: receiptRevision - 1,
    get: before.get,
  };
  const qualified = qualifyRecipientAuthority(q.authority, prestate, occurrence, e.pc_id);
  const derived = deriveWorkshopReceipt(prestate, occurrence.key, qualified.source);
  if (derived === undefined)
    return fail(
      "ORIGINAL_DERIVATION_NOT_REPRODUCED",
      "the owner derives no receipt from the prestate and the supplied recipient authority",
    );
  if (!canonicalEqual(derived, receipt.group))
    return fail("RECEIPT_NOT_THE_OWNER_DERIVATION", groupId);
  return {
    ok: true,
    code: "WORKSHOP_RECEIPT_COMMITTED",
    detail: `cut ${cut}`,
    witness: {
      campaign_id: bound.campaign_id,
      pc_id: e.pc_id,
      x: e.x,
      notice_id: e.notice_id,
      event_key: eventKey,
      packet_key: packetKey,
      provenance_key: provenanceKey,
      group_id: groupId,
      intent_id: receipt.group.intent_id,
      group_sha256: receipt.receipt.group_sha256,
      receipt_revision: receiptRevision,
      occurrence_revision: occurrenceRevision,
      close_revision: closeRevision,
      seal_revision: sealRevision,
      established_at: event.data.established_at,
      earliest_publication_at: sealedStop,
      actual_receipt_time: "NOT_ESTABLISHED",
      authority: {
        qualification: "FIXTURE_SIGNED_RETAINED_AUTHORITY_VERIFIED",
        signed_body_sha256: qualified.signed_body_sha256,
        witness_refs: qualified.refs,
      },
      attribution_limit: "RECEIPT_GROUP_DOES_NOT_BIND_AUTHORITY",
    },
  };
}
