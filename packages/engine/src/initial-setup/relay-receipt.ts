import { createPublicKey, verify } from "node:crypto";
import {
  FACET_WORLD_INITIAL_SETUP,
  Id,
  InitialSetupInputSchema,
  OWNER_WORLD_STATE,
  Sha256,
  canonicalJson,
  initialSetupInputKey,
  type CommitGroup,
  type InitialSetupInput,
} from "@immortalis/contracts";
import { z } from "zod";
import type { CampaignState, WriteAdmission } from "../commit/campaign-core.ts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import { canonicalBase64, strictEd25519Key } from "../ms-setup/protocol.ts";
import { reject, type Rejection } from "../owners/rejection.ts";
import { chronologyDocumentHash, setupIdOf, setupMessageHash } from "./identity.ts";
import { INITIAL_SETUP_INPUT_MS_V3_RELAY_V2_RULE, SET_1_RELAY_HISTORY_SEGMENT } from "./rules.ts";

export const RELAY_METHOD = "chat-relay-trusted-v1";
export const FIXTURE_RELAY_METHOD = "fixture:chat-relay-trusted-v1";
export const relayMethod = (method: unknown): boolean =>
  method === RELAY_METHOD || method === FIXTURE_RELAY_METHOD;

const ReceiptContext = z.strictObject({
  client: Id,
  oauth_grant: Id,
  request_ref: Id,
  authenticated_setup_request_id: Id,
  campaign_id: Id,
  route: z.literal("MS"),
  setup_id: Sha256,
  original_message_hash: Sha256,
  capture_ref: Id,
  chronology_document_hash: Sha256,
});
const Receipt = z.strictObject({
  body: ReceiptContext.extend({
    format: z.literal("chat-relay-receipt"),
    format_version: z.literal(1),
    method_id: z.enum([RELAY_METHOD, FIXTURE_RELAY_METHOD]),
    roles: z.tuple([z.literal("INPUT_AUTHOR"), z.literal("CHRONOLOGY_CAPTURE")]),
    trust_key_id: Id,
  }),
  signature: z.string(),
});

export type RelayReceipt = z.infer<typeof Receipt>;
export type RelayContext = Readonly<z.infer<typeof ReceiptContext>>;
export type RelayRole = RelayReceipt["body"]["roles"][number];
export interface RelayTrust {
  readonly campaign_id: string;
  readonly key_id: string;
  readonly public_key: string;
}

function authenticate(trust: RelayTrust, envelope: unknown, hash: string): RelayReceipt | null {
  const parsed = Receipt.safeParse(envelope);
  if (!parsed.success) return null;
  const receipt = parsed.data;
  const b = receipt.body;
  const signature = canonicalBase64(receipt.signature);
  if (
    b.method_id !== FIXTURE_RELAY_METHOD ||
    b.campaign_id !== trust.campaign_id ||
    b.trust_key_id !== trust.key_id ||
    !trust.key_id.startsWith("fixture:") ||
    !strictEd25519Key(trust.public_key) ||
    signature?.length !== 64 ||
    sha256Canonical(receipt) !== hash ||
    setupIdOf({
      campaign_id: b.campaign_id,
      client: b.client,
      oauth_grant: b.oauth_grant,
      authenticated_setup_request_id: b.authenticated_setup_request_id,
    }) !== b.setup_id
  )
    return null;
  const key = createPublicKey({
    key: Buffer.from(trust.public_key, "base64"),
    format: "der",
    type: "spki",
  });
  return verify(null, Buffer.from(canonicalJson(b), "utf8"), key, signature) ? receipt : null;
}

/** The shared T1 verdict. The expected context must come from the authenticated request or the committed Input. */
export function verifyRelayReceipt(
  trust: RelayTrust,
  envelope: unknown,
  proofHash: string,
  expected: RelayContext,
  role: RelayRole,
): boolean {
  const receipt = authenticate(trust, envelope, proofHash);
  if (!receipt) return false;
  const context = ReceiptContext.safeParse(expected);
  return (
    context.success &&
    receipt.body.roles.includes(role) &&
    Object.entries(context.data).every(
      ([field, value]) => receipt.body[field as keyof RelayContext] === value,
    )
  );
}

export interface RelayReceiptView {
  readonly verifierFingerprint: string;
  readonly trust: RelayTrust;
  readonly read: (hash: string) => RelayReceipt | undefined;
}
const verifiedViews = new WeakSet<RelayReceiptView>();

/** T1 startup accepts a private snapshot. Receipt bytes and caller-owned indexes are never consulted again. */
export function fixtureRelayReceiptView(
  trust: RelayTrust,
  receipts: Iterable<readonly [string, unknown]>,
): RelayReceiptView {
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
    throw new Error("invalid fixture relay trust enrollment");
  const checked = new Map<string, RelayReceipt>();
  for (const [hash, envelope] of receipts) {
    const receipt = authenticate(pin, envelope, hash);
    if (!receipt || checked.has(hash)) throw new Error("invalid fixture relay receipt enrollment");
    Object.freeze(receipt.body.roles);
    Object.freeze(receipt.body);
    checked.set(hash, Object.freeze(receipt));
  }
  const view = Object.freeze({
    trust: pin,
    verifierFingerprint: sha256Canonical({ trust: pin, receipts: [...checked.keys()].sort() }),
    read: (hash: string) => checked.get(hash),
  });
  verifiedViews.add(view);
  return view;
}

const policies = new WeakMap<WriteAdmission, RelayReceiptView>();
export const relayReceiptCheckpointSegment = (view: RelayReceiptView): string =>
  "+SET-1-R1-RECEIPT-VIEW-V1:" + view.verifierFingerprint;

/** Enrol a new T1 composition or its extension with its exact policy and checkpoint identity. */
export function enrollFixtureRelayAdmission(
  definition: WriteAdmission,
  view: RelayReceiptView,
): WriteAdmission {
  if (!verifiedViews.has(view)) throw new Error("unverified relay receipt view");
  if (policies.has(definition)) throw new Error("relay admission is already enrolled");
  if (
    !definition.historyVerificationId?.endsWith(SET_1_RELAY_HISTORY_SEGMENT) ||
    !definition.checkpointVerifierId?.endsWith(relayReceiptCheckpointSegment(view))
  )
    throw new Error("relay admission does not name the enrolled fixture policy and receipt view");
  // Do not assign authority to a caller's existing admission, even when identities match.
  const admission = Object.freeze(
    Object.create(
      Object.getPrototypeOf(definition),
      Object.getOwnPropertyDescriptors(definition),
    ) as WriteAdmission,
  );
  policies.set(admission, view);
  return admission;
}
export const relayViewOf = (admission?: WriteAdmission): RelayReceiptView | undefined =>
  admission && policies.get(admission);

const relayCitation = (rule: unknown): boolean =>
  (rule as { clause?: unknown } | null)?.clause ===
    INITIAL_SETUP_INPUT_MS_V3_RELAY_V2_RULE.clause &&
  canonicalEqual(rule, INITIAL_SETUP_INPUT_MS_V3_RELAY_V2_RULE);

export function relayInputViolation(
  value: unknown,
  rule: unknown,
  campaignId: string,
  view?: RelayReceiptView,
): Rejection | null {
  const probe = value as {
    author?: { method_id?: unknown };
    chronology?: { source?: { method_id?: unknown } };
  } | null;
  const cited = relayCitation(rule);
  if (
    !cited &&
    !relayMethod(probe?.author?.method_id) &&
    !relayMethod(probe?.chronology?.source?.method_id)
  )
    return null;

  const parsed = InitialSetupInputSchema.safeParse(value);
  if (
    cited &&
    parsed.success &&
    view &&
    verifiedViews.has(view) &&
    relayInputVerified(parsed.data, campaignId, view)
  )
    return null;

  return reject(
    "AUTHORITY_DENIED",
    "the MS relay Input requires enrolled, request-bound fixture receipt authority",
    {
      reason: "RELAY_RECEIPT",
    },
  );
}

function relayInputVerified(
  input: InitialSetupInput,
  campaignId: string,
  view: RelayReceiptView,
): boolean {
  const { author, chronology } = input;
  const source = chronology.source;
  if (
    chronology.format_version !== 2 ||
    chronology.campaign_id !== campaignId ||
    author.grade !== "ORIGINAL_MESSAGE_VERIFIED" ||
    chronology.grade !== "ORIGINAL_MESSAGE_VERIFIED" ||
    author.method_id !== FIXTURE_RELAY_METHOD ||
    source.method_id !== FIXTURE_RELAY_METHOD ||
    author.client !== source.client ||
    author.oauth_grant !== source.oauth_grant ||
    author.request_ref !== source.request_ref ||
    author.proof_hash !== source.attestation_hash ||
    author.original_message_hash !== source.original_message_hash ||
    author.original_message_hash !== setupMessageHash(input.setup_message) ||
    chronology.document_hash !== chronologyDocumentHash(chronology.document)
  )
    return false;

  const receipt = view.read(author.proof_hash);
  return (
    receipt !== undefined &&
    verifyRelayReceipt(
      view.trust,
      receipt,
      author.proof_hash,
      {
        campaign_id: campaignId,
        client: author.client,
        oauth_grant: author.oauth_grant,
        request_ref: author.request_ref,
        authenticated_setup_request_id: receipt.body.authenticated_setup_request_id,
        route: "MS",
        setup_id: input.setup_id,
        original_message_hash: author.original_message_hash,
        capture_ref: chronology.capture_ref,
        chronology_document_hash: chronology.document_hash,
      },
      "INPUT_AUTHOR",
    )
  );
}

const setupInputAddress = /^world\/[^/]+\/locus\/[^/]+\/initial-setup\/[^/]+\/input$/;
export function relayGroupViolation(
  group: CommitGroup,
  campaignId: string,
  admission?: WriteAdmission,
): Rejection | null {
  const cited = relayCitation(group.rule);
  if (cited) {
    const write = group.writes[0];
    const parsed = InitialSetupInputSchema.safeParse(write?.value);
    if (
      group.writes.length !== 1 ||
      !write ||
      !parsed.success ||
      write.expected_version !== 0 ||
      group.owner !== OWNER_WORLD_STATE ||
      write.owner !== OWNER_WORLD_STATE ||
      group.facet !== FACET_WORLD_INITIAL_SETUP ||
      write.facet !== FACET_WORLD_INITIAL_SETUP ||
      write.key !==
        initialSetupInputKey(parsed.data.world_id, parsed.data.locus_id, parsed.data.setup_id)
    )
      return reject(
        "KEY_NOT_ADMITTED",
        "the relay citation is scoped to one initial setup Input create",
      );
    return relayInputViolation(write.value, group.rule, campaignId, relayViewOf(admission));
  }
  for (const write of group.writes) {
    if (!setupInputAddress.test(write.key)) continue;
    const violation = relayInputViolation(write.value, group.rule, campaignId);
    if (violation) return violation;
  }
  return null;
}

export function relayCheckpointNeedsReplay(
  state: CampaignState,
  admission?: WriteAdmission,
): boolean {
  const view = relayViewOf(admission);
  for (const fact of state.facts.values()) {
    if (!setupInputAddress.test(fact.key) && !relayCitation(fact.provenance.rule)) continue;
    if (relayInputViolation(fact.value, fact.provenance.rule, state.campaign_id, view)) return true;
  }
  return false;
}
