import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import {
  P5_RELEASE_MESSAGE_DOMAIN,
  P5_RELEASE_MESSAGE_PURPOSE,
  canonicalJson,
  type PickupReleaseConstitution,
} from "@immortalis/contracts";
import { sha256Canonical } from "../../packages/engine/src/hash.ts";
import { sha256Bytes } from "../../packages/engine/src/initial-setup/identity.ts";
import type { WorkshopReleasePublicMaterial } from "../../packages/engine/host-storage/workshop-retained-originals.ts";
import type {
  ReleaseFixtureTrust,
  ReleaseWitnesses,
} from "../../packages/engine/src/owners/p5-release-auth.ts";
import {
  S1_KEY,
  S1_V1_GROUP,
  S1_V1_PIN,
  noncanonicalConstitution,
  noncanonicalIssued,
} from "./p5-s1-release-fixture.ts";

/**
 * P5 B1 TEST SUPPORT. Nothing here is production code and nothing here is authority.
 *
 * Every key is a THROWAWAY generated in memory for one test and never written anywhere. Every message is a disposable exercise under a
 * labelled fixture campaign: no profile was adopted, no holder exists, no commit produced any receipt, and the pins are shape-valid
 * values only. A pass of the authenticator over these is plumbing evidence (T1), never evidence of an original exercise or an authority.
 */
export const B1_CAMPAIGN = "fixture:p5-q13:b1-release-exercise";
export const B1_PROFILE = { profile_id: "p5-b1-fixture-profile", raw_sha256: "a".repeat(64) };
export const B1_POLICY = noncanonicalIssued().policy;

export interface DisposableKey {
  readonly privateKey: KeyObject;
  readonly spkiBase64: string;
  readonly keyId: string;
}
export function disposableKey(): DisposableKey {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const spki = publicKey.export({ format: "der", type: "spki" });
  return {
    privateKey,
    spkiBase64: spki.toString("base64"),
    keyId: sha256Bytes(spki),
  };
}

export const fixtureConstitution = (k: DisposableKey): PickupReleaseConstitution =>
  noncanonicalConstitution({
    signer_key_id: k.keyId,
    source_purpose: P5_RELEASE_MESSAGE_PURPOSE,
  });

export const fixtureTrust = (
  k: DisposableKey,
  over: Partial<ReleaseFixtureTrust> = {},
): ReleaseFixtureTrust => ({
  campaign_id: B1_CAMPAIGN,
  profile: B1_PROFILE,
  constitution: fixtureConstitution(k),
  public_key_spki_base64: k.spkiBase64,
  ...over,
});

const receipt = (group: string, name: string, revision: number) => ({
  group_id: group,
  intent_id: `p5-b1-${name}-intent`,
  revision,
  group_sha256: sha256Canonical(`p5-b1-${name}`),
});
const pin = (key: string, group: string) => ({
  owner: "p5_fixture_witness_owner",
  facet: "p5_fixture_witness_facet",
  key,
  version: 1,
  group_id: group,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Raw = Record<string, any>;

/** The raw (schema-unchecked) ISSUE message: tests mutate it freely and sign whatever results. */
export function rawIssue(k: DisposableKey): Raw {
  const v = noncanonicalIssued();
  return structuredClone({
    domain: P5_RELEASE_MESSAGE_DOMAIN,
    purpose: P5_RELEASE_MESSAGE_PURPOSE,
    schema_version: 1,
    act: "ISSUE",
    campaign_id: B1_CAMPAIGN,
    profile: B1_PROFILE,
    constitution_sha256: sha256Canonical(fixtureConstitution(k)),
    policy: B1_POLICY,
    original_source_id: fixtureConstitution(k).founding_source_id,
    authority: v.authority,
    office_receipt: receipt(v.authority.office.group_id, "office", 2),
    holder: {
      holder_id: v.exercise.holder.holder_id,
      proof: v.exercise.holder.proof,
      receipt: receipt(v.exercise.holder.proof.group_id, "holder", 3),
    },
    signer_key_id: k.keyId,
    scope: v.scope,
    card: v.card,
    terms: v.terms,
    basis: { at: { unit: "p5-fixture-time", value: 4000 }, journal_revision: 40 },
    act_id: "p5-b1-act-issue-1",
    release: { key: S1_KEY, expected_version: 1 },
  });
}

/** The raw REVOKE of version one, naming the digest of the original signed ISSUE it revokes. */
export function rawRevoke(k: DisposableKey, issueSha256: string): Raw {
  return {
    ...rawIssue(k),
    act: "REVOKE",
    act_id: "p5-b1-act-revoke-1",
    basis: { at: { unit: "p5-fixture-time", value: 4100 }, journal_revision: 41 },
    release: { key: S1_KEY, expected_version: 2 },
    revoke: {
      target: structuredClone(S1_V1_PIN),
      target_receipt: receipt(S1_V1_GROUP, "v1-committed", 7),
      issue_message_sha256: issueSha256,
      witnesses: {
        acceptance: pin("p5-fixture/current-chosen-acceptance", "p5-b1-acceptance-group"),
        fence: pin("p5-fixture/current-am3-w2-fence", "p5-b1-fence-group"),
      },
    },
  };
}

export interface SignedOriginal {
  readonly bytes: Buffer;
  readonly signature: Buffer;
  readonly sha256: string;
  readonly raw: Raw;
  /** the public record that matches THIS message as signed (a test that wants a wrong association builds its own record) */
  readonly material: WorkshopReleasePublicMaterial;
}
/** Canonical bytes and a real detached Ed25519 signature over exactly those bytes. */
export function signRaw(k: DisposableKey, raw: Raw): SignedOriginal {
  const bytes = Buffer.from(canonicalJson(raw), "utf8");
  return {
    bytes,
    signature: sign(null, bytes, k.privateKey),
    sha256: sha256Bytes(bytes),
    raw,
    // derived from the message as signed, so a test that mutates a field still gets a record that associates with its message
    material: releaseMaterial(k, {
      campaign_id: raw.campaign_id,
      holder_id: raw.holder?.holder_id,
      profile_id: raw.profile?.profile_id,
      profile_raw_sha256: raw.profile?.raw_sha256,
      original_source_id: raw.original_source_id,
    }),
  };
}

/** The distinct public records of a set of originals, in the form the archive takes them. */
export function materialOf(
  originals: readonly { readonly material?: WorkshopReleasePublicMaterial }[],
): WorkshopReleasePublicMaterial[] {
  const seen = new Map<string, WorkshopReleasePublicMaterial>();
  for (const o of originals) if (o.material) seen.set(canonicalJson(o.material), o.material);
  return [...seen.values()];
}

/** The independently witnessed originals of ONE message's own cut: exactly the pins and the basis that message asserts. */
export function cutWitnesses(raw: Raw): ReleaseWitnesses {
  return {
    authority: structuredClone(raw.authority),
    office_receipt: structuredClone(raw.office_receipt),
    holder: {
      proof: structuredClone(raw.holder.proof),
      receipt: structuredClone(raw.holder.receipt),
    },
    pc_binding: structuredClone(raw.scope.pc.binding),
    locality: structuredClone(raw.scope.locality),
    card: { fact: structuredClone(raw.card.fact), fact_sha256: raw.card.fact_sha256 },
    basis: structuredClone(raw.basis),
  };
}

/**
 * The witness sets that exactly equal what a message, or a pair, asserts. For a REVOKE the top level is the REVOKE's own (current) cut and
 * `issue.original` is the ISSUE's own original cut: the two are separate sets, as they are for a real caller.
 */
export function witnessesFor(issue: Raw, revoke?: Raw): ReleaseWitnesses {
  return revoke
    ? {
        ...cutWitnesses(revoke),
        issue: {
          pin: structuredClone(revoke.revoke.target),
          receipt: structuredClone(revoke.revoke.target_receipt),
          message_sha256: revoke.revoke.issue_message_sha256,
          original: cutWitnesses(issue),
        },
        current: structuredClone(revoke.revoke.witnesses),
      }
    : cutWitnesses(issue);
}

/** The public verification record that matches a fixture message in every field (key, campaign, profile, source, purpose, holder, office). */
export function releaseMaterial(
  k: DisposableKey,
  over: Partial<WorkshopReleasePublicMaterial> = {},
): WorkshopReleasePublicMaterial {
  const c = fixtureConstitution(k);
  return {
    public_key_spki_der_base64: k.spkiBase64,
    signer_key_id: k.keyId,
    campaign_id: B1_CAMPAIGN,
    holder_id: c.initial_holder_id,
    institution_id: c.institution_id,
    office_id: c.office_id,
    purpose: P5_RELEASE_MESSAGE_PURPOSE,
    profile_id: B1_PROFILE.profile_id,
    profile_raw_sha256: B1_PROFILE.raw_sha256,
    original_source_id: c.founding_source_id,
    ...over,
  };
}

/** A complete disposable pair: a key, the signed ISSUE, the signed REVOKE of it, and the matching witnesses. */
export function disposablePair() {
  const key = disposableKey();
  const issue = signRaw(key, rawIssue(key));
  const revoke = signRaw(key, rawRevoke(key, issue.sha256));
  return { key, issue, revoke, witnesses: witnessesFor(issue.raw, revoke.raw) };
}
