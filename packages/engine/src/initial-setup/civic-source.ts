import { createPublicKey, verify } from "node:crypto";
import {
  CIVIC_P0_BASIS_SLOT_KEY,
  CIVIC_P0_FIXTURE_METHOD,
  CIVIC_P0_OPERATION_ACTOR,
  CIVIC_P0_OPERATION_COMPETENCE,
  CivicActorSourceEnvelopeSchema,
  CivicGipSourceEnvelopeSchema,
  CivicInitialCompetenceSchema,
  CivicInitialProfileSchema,
  Id,
  canonicalJson,
  civicInitialCompetenceKey,
  civicInitialProfileKey,
  type CivicActorSourceEnvelope,
  type CivicGipSourceEnvelope,
  type CommitGroup,
} from "@immortalis/contracts";
import type { CampaignState, WriteAdmission } from "../commit/campaign-core.ts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import { canonicalBase64, strictEd25519Key } from "../ms-setup/protocol.ts";
import { reject, type Rejection } from "../owners/rejection.ts";
import {
  CIVIC_STAGE_SLOT_KEYS,
  civicPairMatches,
  civicSourceBodyViolation,
  civicStageExpectedWrite,
  civicStageIdentity,
  civicStageSlot,
  isCivicGroup,
  isCivicKey,
  isCivicRule,
} from "./civic-verify.ts";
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
  /** Every authenticated receipt of this immutable set, sorted by hash: what the enrolled custody holds, nothing it does not. */
  readonly receipts: () => readonly CivicSourceEnvelope[];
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
  const listed = Object.freeze(
    [...checked.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, e]) => e),
  );
  const view = Object.freeze({
    trust: pin,
    verifierFingerprint: sha256Canonical({ trust: pin, receipts: [...checked.keys()].sort() }),
    read: (hash: string) => checked.get(hash),
    receipts: () => listed,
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

const civicDenied = (why: string): Rejection =>
  reject(
    "AUTHORITY_DENIED",
    `the civic source requires its enrolled, signed T1 fixture authority: ${why}`,
    {
      reason: "CIVIC_SOURCE",
    },
  );

export function civicSourceViolation(
  envelope: CivicSourceEnvelope | null,
  campaignId: string,
  view: CivicSourceView | undefined,
): Rejection | null {
  if (!view) return civicDenied("no civic source trust is enrolled for this admission");
  if (!envelope) return reject("VALUE_INVALID", "the civic fact carries no strict source envelope");
  const hash = sha256Canonical(envelope);
  const enrolled = view.read(hash);
  if (
    !enrolled ||
    !canonicalEqual(enrolled, envelope) ||
    !authenticateCivicEnvelope(view.trust, envelope, hash) ||
    envelope.body.campaign_id !== campaignId
  )
    return civicDenied("the source is not an enrolled, authenticated receipt of this campaign");
  return null;
}

/**
 * Whether THIS admission enrols exactly this signed source receipt for this campaign (the same judgment the trust layer makes when a civic
 * group is admitted). It answers yes or no and nothing else: the view, the signer and the other receipts stay private to the admission.
 */
export function civicSourceEnrolled(
  envelope: unknown,
  campaignId: string,
  admission?: WriteAdmission,
): boolean {
  const actor = CivicActorSourceEnvelopeSchema.safeParse(envelope);
  const gip = actor.success ? null : CivicGipSourceEnvelopeSchema.safeParse(envelope);
  const typed = actor.success ? actor.data : gip?.success ? gip.data : null;
  return typed !== null && civicSourceViolation(typed, campaignId, civicViewOf(admission)) === null;
}

/**
 * The GIP sources of the ENROLLED receipt set that pair with this ACT source and are sound at this pre-state. The pair is what a first civic
 * operation is qualified against: both independently signed sources must be present in the admission's own custody, and neither becomes a
 * third canonical owner (each stays the evidence its own owner fact carries).
 */
function pairedGipSources(
  view: CivicSourceView,
  state: CampaignState,
  actor: CivicActorSourceEnvelope,
): CivicGipSourceEnvelope[] {
  return view
    .receipts()
    .filter(
      (e): e is CivicGipSourceEnvelope =>
        e.body.operation === CIVIC_P0_OPERATION_COMPETENCE &&
        civicPairMatches(actor.body, e.body as CivicGipSourceEnvelope["body"]) &&
        civicSourceBodyViolation(e, state) === null,
    );
}

const asActor = (e: CivicSourceEnvelope | undefined): CivicActorSourceEnvelope | null =>
  e && e.body.operation === CIVIC_P0_OPERATION_ACTOR ? (e as CivicActorSourceEnvelope) : null;

/**
 * The STAGE identities (the three existing GIP foundations and the existing capability basis, written through the unmodified adapters) are
 * reserved for the exact enrolled source of THIS admission, and for nothing else: a group that carries one of those identities must be
 * exactly the foundation or basis the enrolled, authenticated pair declares, and only after its lawful predecessor (the foundations after
 * the profile P1, the basis after the competence P2). Any other group of those owners, under any other identity, is not touched here.
 */
function civicStageViolation(
  group: CommitGroup,
  state: CampaignState,
  view: CivicSourceView | undefined,
): Rejection | null {
  const claimed = civicStageIdentity(group, state.campaign_id);
  if (!claimed) return null;
  if (!claimed.exact)
    return reject(
      "KEY_NOT_ADMITTED",
      "a civic STAGE identity is reserved for its exact slot: group, intent and cause together",
    );
  if (!view) return civicDenied("no civic source trust is enrolled for this admission");
  const [write, ...extra] = group.writes;
  if (!write || extra.length > 0)
    return reject("VALUE_INVALID", "a civic STAGE group is exactly one write");
  // the lawful predecessor of THIS identity was found for some enrolled pair: the profile for a foundation, the competence for the basis
  let predecessor = false;
  for (const receipt of view.receipts()) {
    const actor = asActor(receipt);
    if (!actor) continue;
    const profile = state.facts.get(civicInitialProfileKey(actor.body.actor_id));
    const carriedProfile = profile ? CivicInitialProfileSchema.safeParse(profile.value) : null;
    // the exact lawful P1: the profile that carries THIS enrolled ACT source, judged by this admission when it committed
    if (!carriedProfile?.success || !canonicalEqual(carriedProfile.data.source, actor)) continue;
    for (const gip of pairedGipSources(view, state, actor)) {
      if (claimed.slotKey === CIVIC_P0_BASIS_SLOT_KEY) {
        // the basis follows P2: the competence that carries THIS enrolled GIP source
        const d = gip.body.declaration;
        const competence = state.facts.get(
          civicInitialCompetenceKey(d.office.institution_id, d.office.office_id),
        );
        const carriedCompetence = competence
          ? CivicInitialCompetenceSchema.safeParse(competence.value)
          : null;
        if (!carriedCompetence?.success || !canonicalEqual(carriedCompetence.data.source, gip))
          continue;
      }
      predecessor = true;
      const expected = civicStageExpectedWrite(claimed.slotKey, actor, gip);
      if (expected && write.key === expected.key && canonicalEqual(write.value, expected.value))
        return null;
    }
  }
  return predecessor
    ? reject(
        "VALUE_INVALID",
        "the civic STAGE group is not the exact foundation or basis the enrolled, authenticated source pair declares, after its lawful predecessor",
      )
    : reject(
        "PREREQUISITE_MISSING",
        "a civic STAGE operation requires its lawful predecessor first: the exact committed civic profile of an enrolled source for a foundation, and the exact committed civic competence for the capability basis",
      );
}

/** The trust layer of a live commit AND of strict replay: the civic structural layer (verify.ts) is the owner admission's. */
export function civicGroupViolation(
  group: CommitGroup,
  state: CampaignState,
  admission?: WriteAdmission,
): Rejection | null {
  const view = civicViewOf(admission);
  const stage = civicStageViolation(group, state, view);
  if (stage) return stage;
  if (!isCivicGroup(group)) return null;
  const write = group.writes.find((w) => isCivicKey(w.key));
  const envelope = carried(write?.value);
  const trust = civicSourceViolation(envelope, state.campaign_id, view);
  if (trust) return trust;
  // the first civic operation is qualified against the intended PAIR: the profile's own source and an enrolled, sound GIP source
  const actor = asActor(envelope ?? undefined);
  if (actor && view && pairedGipSources(view, state, actor).length === 0)
    return civicDenied(
      "no enrolled, authenticated GIP source of this admission pairs with the actor source (both signed sources must be in custody before any civic operation)",
    );
  return null;
}

/** A checkpoint holding any civic fact is trusted warm only when this admission's view authenticates every carried source. */
export function civicCheckpointNeedsReplay(
  state: CampaignState,
  admission?: WriteAdmission,
): boolean {
  const view = civicViewOf(admission);
  const stageGroups = new Set<string>(
    CIVIC_STAGE_SLOT_KEYS.map((slotKey) => civicStageSlot(state.campaign_id, slotKey).group_id),
  );
  for (const fact of state.facts.values()) {
    if (isCivicKey(fact.key) || isCivicRule(fact.provenance.rule)) {
      if (civicSourceViolation(carried(fact.value), state.campaign_id, view)) return true;
    } else if (stageGroups.has(fact.provenance.group_id)) {
      // a STAGE foundation or basis is warm-trusted only where an enrolled view stands behind its civic profile
      if (!view) return true;
      const anchored = view.receipts().some((e) => {
        const actor = asActor(e);
        const profile = actor ? state.facts.get(civicInitialProfileKey(actor.body.actor_id)) : null;
        return !!profile && canonicalEqual(carried(profile.value), e);
      });
      if (!anchored) return true;
    }
  }
  return false;
}
