import {
  FIXTURE_RELAY_METHOD,
  relayMethod,
  setupIdOf,
  setupMessageHash,
  verifyRelayReceipt,
  type RelayContext,
  type RelayRole,
  type RelayTrust,
} from "@immortalis/engine";
import type { AuthoredEvidence } from "@immortalis/contracts";
import type { EvidenceVerifier, SourceProofClaim } from "./chronology-capture.ts";

/** Startup supplies read-only receipt custody. The only implementation in this change is a T1 in-memory double. */
export interface RelayReceiptCustody {
  readRelayReceipt(hash: string): Promise<unknown>;
}

export interface RelayVerification {
  readonly context: RelayContext;
  readonly role: RelayRole;
}

export type RelayRequestBinding = Omit<RelayContext, "capture_ref" | "chronology_document_hash">;

export function relayRequestBinding(
  campaign_id: string,
  route: "MS" | undefined,
  request: {
    readonly client: string;
    readonly oauth_grant: string;
    readonly authenticated_setup_request_id: string;
    readonly relayRequestRef?: string;
    readonly message: string;
  },
): RelayRequestBinding | undefined {
  const { client, oauth_grant, authenticated_setup_request_id, relayRequestRef } = request;
  if (route !== "MS" || !relayRequestRef) return undefined;
  const setup = { campaign_id, client, oauth_grant, authenticated_setup_request_id };
  return {
    ...setup,
    request_ref: relayRequestRef,
    route,
    setup_id: setupIdOf(setup),
    original_message_hash: setupMessageHash(request.message),
  };
}

const fixtureRelayVerifiers = new WeakSet<EvidenceVerifier>();

/** TESTKIT ONLY. A separate enrollment pins the fixture public key before any request is read. */
export function fixtureRelayEvidenceVerifier(
  trust: RelayTrust,
  custody: RelayReceiptCustody,
  ordinary?: EvidenceVerifier,
): EvidenceVerifier {
  const pin = Object.freeze({ ...trust });
  const read = custody.readRelayReceipt.bind(custody);
  const verifier: EvidenceVerifier = Object.freeze({
    tier: "T1_DOUBLE",
    async verifyOriginalMessage(
      claim: SourceProofClaim & { readonly message_hash: string },
      verification?: RelayVerification,
    ) {
      if (!relayMethod(claim.method_id)) return ordinary?.verifyOriginalMessage(claim) ?? false;
      if (claim.method_id !== FIXTURE_RELAY_METHOD || !verification) return false;
      const { context, role } = verification;
      if (
        claim.client !== context.client ||
        claim.oauth_grant !== context.oauth_grant ||
        claim.request_ref !== context.request_ref ||
        claim.original_message_hash !== context.original_message_hash ||
        claim.message_hash !== context.original_message_hash
      )
        return false;
      const receipt = await read(claim.attestation_hash);
      return verifyRelayReceipt(pin, receipt, claim.attestation_hash, context, role);
    },
  });
  fixtureRelayVerifiers.add(verifier);
  return verifier;
}

export function verifySourceProof(
  verifier: EvidenceVerifier,
  claim: SourceProofClaim & { readonly message_hash: string },
  relay?: RelayVerification,
): Promise<boolean> {
  if (!relayMethod(claim.method_id)) return verifier.verifyOriginalMessage(claim);
  return relay && fixtureRelayVerifiers.has(verifier)
    ? verifier.verifyOriginalMessage(claim, relay).catch(() => false)
    : Promise.resolve(false);
}

export const authorClaim = (author: AuthoredEvidence, message_hash: string) => ({
  method_id: author.method_id,
  client: author.client,
  oauth_grant: author.oauth_grant,
  request_ref: author.request_ref,
  original_message_hash: author.original_message_hash,
  attestation_hash: author.proof_hash,
  message_hash,
});

export const relayPairMatches = (author: AuthoredEvidence, source: SourceProofClaim): boolean =>
  author.method_id === FIXTURE_RELAY_METHOD &&
  source.method_id === FIXTURE_RELAY_METHOD &&
  author.proof_hash === source.attestation_hash;
