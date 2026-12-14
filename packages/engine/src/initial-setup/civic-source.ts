import { createPublicKey, verify } from "node:crypto";
import {
  CIVIC_P0_FIXTURE_METHOD,
  CivicActorSourceEnvelopeSchema,
  CivicGipSourceEnvelopeSchema,
  CivicInitialCompetenceSchema,
  CivicInitialProfileSchema,
  Id,
  canonicalJson,
  type CivicActorSourceEnvelope,
  type CivicGipSourceEnvelope,
  type CommitGroup,
} from "@immortalis/contracts";
import type { CampaignState, WriteAdmission } from "../commit/campaign-core.ts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import { canonicalBase64, strictEd25519Key } from "../ms-setup/protocol.ts";
import { reject, type Rejection } from "../owners/rejection.ts";
import { isCivicGroup, isCivicKey, isCivicRule } from "./civic-verify.ts";
import { CIVIC_P0_HISTORY_SEGMENT } from "./civic-rules.ts";

/**
 * The independent ACT-1B / CIVIC-1A P0 source principal (executable lowering section 3): an enrolled T1 fixture trust tuple, its own
 * method and its own key, never the MS/SET-1 relay trust or grant, never a caller-authorized key id and never current host credentials.
 * Production enrols no view, so a civic fact or a civic rule citation is refused there at admission, startup, load and replay.
 */
export interface CivicSourceTrust {
  readonly campaign_id: string;
  readonly key_id: string;
  readonly public_key: string;
}
export type CivicSourceEnvelope = CivicActorSourceEnvelope | CivicGipSourceEnvelope;

/** The authenticated, immutable receipt set of one T1 policy: exactly the envelopes configured at admission time. */
export interface CivicSourceView {
  readonly verifierFingerprint: string;
  readonly trust: CivicSourceTrust;
  readonly read: (hash: string) => CivicSourceEnvelope | undefined;
}
const verifiedViews = new WeakSet<CivicSourceView>();

/** Authenticate one envelope: strict schema, method, campaign, trusted key, canonical 64-byte signature, hash and Ed25519 over the body. */
export function authenticateCivicEnvelope(
  trust: CivicSourceTrust,
  envelope: unknown,
  hash: string,
): CivicSourceEnvelope | null {
  const actor = CivicActorSourceEnvelopeSchema.safeParse(envelope);
  const gip = actor.success ? null : CivicGipSourceEnvelopeSchema.safeParse(envelope);
  const parsed = actor.success ? actor.data : gip?.success ? gip.data : null;
  if (!parsed) return null;
  const b = parsed.body;
  const signature = canonicalBase64(parsed.signature);
  if (
    b.method_id !== CIVIC_P0_FIXTURE_METHOD ||
    b.campaign_id !== trust.campaign_id ||
    b.source_key_id !== trust.key_id ||
    !trust.key_id.startsWith("fixture:") ||
    !strictEd25519Key(trust.public_key) ||
    signature?.length !== 64 ||
    sha256Canonical(parsed) !== hash
  )
    return null;
  const key = createPublicKey({
    key: Buffer.from(trust.public_key, "base64"),
    format: "der",
    type: "spki",
  });
  return verify(null, Buffer.from(canonicalJson(b), "utf8"), key, signature) ? parsed : null;
}

const deepFreeze = <T>(value: T): T => {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const item of Object.values(value)) deepFreeze(item);
  }
  return value;
};

/** T1 startup accepts a private snapshot. Receipt bytes and caller-owned indexes are never consulted again. */
export function fixtureCivicSourceView(
  trust: CivicSourceTrust,
  receipts: Iterable<readonly [string, unknown]>,
): CivicSourceView {
  const pin = Object.freeze({
    campaign_id: trust.campaign_id,
    key_id: trust.key_id,
    public_key: trust.public_key,
  });
  if (
    !Id.safeParse(pin.campaign_id).success ||
    !Id.safeParse(pin.key_id).success ||
    !pin.key_id.startsWith("fixture:") ||
    !strictEd25519Key(pin.public_key)
  )
    throw new Error("invalid fixture civic source trust enrollment");
  const checked = new Map<string, CivicSourceEnvelope>();
  for (const [hash, envelope] of receipts) {
    const copy = JSON.parse(JSON.stringify(envelope)) as unknown;
    const receipt = authenticateCivicEnvelope(pin, copy, hash);
    if (!receipt || checked.has(hash)) throw new Error("invalid fixture civic source enrollment");
    checked.set(hash, deepFreeze(receipt));
  }
  const view = Object.freeze({
    trust: pin,
    verifierFingerprint: sha256Canonical({ trust: pin, receipts: [...checked.keys()].sort() }),
    read: (hash: string) => checked.get(hash),
  });
  verifiedViews.add(view);
  return view;
}

/** Exact immutable trust tuple and the sorted authenticated receipt hashes: a different set is a different verifier. */
export const civicCheckpointSegment = (view: CivicSourceView): string =>
  "+CIVIC-P0-SOURCE-VIEW-V1:" + view.verifierFingerprint;
export { CIVIC_P0_HISTORY_SEGMENT };

/**
 * The policy lives on the enrolled admission as a private, non-enumerable symbol property: it is carried by the descriptor copy that
 * SET-1 enrolment and the extension composition make, and by nothing else (a spread or a caller's object never carries it).
 */
const POLICY = Symbol("civic-p0-source-policy");

/** Enrol a new T1 composition or its extension with its exact policy identity. */
export function enrollFixtureCivicAdmission(
  definition: WriteAdmission,
  view: CivicSourceView,
): WriteAdmission {
  if (!verifiedViews.has(view)) throw new Error("unverified civic source view");
  if (Object.getOwnPropertyDescriptor(definition, POLICY))
    throw new Error("civic source admission is already enrolled");
  if (
    !definition.historyVerificationId?.includes(CIVIC_P0_HISTORY_SEGMENT) ||
    !definition.checkpointVerifierId?.includes(civicCheckpointSegment(view))
  )
    throw new Error("civic source admission does not name the enrolled fixture policy and view");
  // Do not assign authority to a caller's existing admission, even when identities match.
  return Object.freeze(
    Object.create(Object.getPrototypeOf(definition), {
      ...Object.getOwnPropertyDescriptors(definition),
      [POLICY]: { value: view, enumerable: false, writable: false, configurable: false },
    }) as WriteAdmission,
  );
}
export function civicViewOf(admission?: WriteAdmission): CivicSourceView | undefined {
  if (!admission) return undefined;
  const view = Object.getOwnPropertyDescriptor(admission, POLICY)?.value as
    CivicSourceView | undefined;
  return view && verifiedViews.has(view) ? view : undefined;
}

/** The envelope a civic fact value carries, or null when the value is not one of the two civic values. */
function carried(value: unknown): CivicSourceEnvelope | null {
  const profile = CivicInitialProfileSchema.safeParse(value);
  if (profile.success) return profile.data.source;
  const competence = CivicInitialCompetenceSchema.safeParse(value);
  return competence.success ? competence.data.source : null;
}

export function civicSourceViolation(
  envelope: CivicSourceEnvelope | null,
  campaignId: string,
  view: CivicSourceView | undefined,
): Rejection | null {
  const denied = (why: string) =>
    reject(
      "AUTHORITY_DENIED",
      `the civic source requires its enrolled, signed T1 fixture authority: ${why}`,
      {
        reason: "CIVIC_SOURCE",
      },
    );
  if (!view) return denied("no civic source trust is enrolled for this admission");
  if (!envelope) return reject("VALUE_INVALID", "the civic fact carries no strict source envelope");
  const hash = sha256Canonical(envelope);
  const enrolled = view.read(hash);
  if (
    !enrolled ||
    !canonicalEqual(enrolled, envelope) ||
    !authenticateCivicEnvelope(view.trust, envelope, hash) ||
    envelope.body.campaign_id !== campaignId
  )
    return denied("the source is not an enrolled, authenticated receipt of this campaign");
  return null;
}

/** The trust layer of a live commit AND of strict replay: the civic structural layer (verify.ts) is the owner admission's. */
export function civicGroupViolation(
  group: CommitGroup,
  state: CampaignState,
  admission?: WriteAdmission,
): Rejection | null {
  if (!isCivicGroup(group)) return null;
  const view = civicViewOf(admission);
  const write = group.writes.find((w) => isCivicKey(w.key));
  return civicSourceViolation(carried(write?.value), state.campaign_id, view);
}

/** A checkpoint holding any civic fact is trusted warm only when this admission's view authenticates every carried source. */
export function civicCheckpointNeedsReplay(
  state: CampaignState,
  admission?: WriteAdmission,
): boolean {
  const view = civicViewOf(admission);
  for (const fact of state.facts.values()) {
    if (!isCivicKey(fact.key) && !isCivicRule(fact.provenance.rule)) continue;
    if (civicSourceViolation(carried(fact.value), state.campaign_id, view)) return true;
  }
  return false;
}
