import { z } from "zod";
import { economyRequestId } from "./economy.ts";
import { OWNER_GIP } from "./gip.ts";
import { Sha256 } from "./ids.ts";
import { productionOutputReference, worldFallbackEntityKey } from "./production.ts";
import { WorkshopBasisSchema, WorkshopFactRefSchema } from "./workshop-opening.ts";
import { OriginalReceiptPinSchema } from "./workshop-pickup-possession.ts";
import {
  FACET_GIP_WORKSHOP_PICKUP_RELEASE,
  GipWorkshopPickupReleaseIssuedSchema,
  gipWorkshopPickupReleaseKey,
} from "./workshop-pickup-release.ts";
import {
  EntityId,
  PLAYER_CHARACTER_BINDING_KEY,
  worldLocusKey,
  worldProfileKey,
} from "./world-foundation.ts";

/**
 * P5 Package B1 — the strict ORIGINAL SIGNED MESSAGE of the dormant GIP workshop pickup release (C1): the bytes a competent holder signs
 * to ISSUE, or to REVOKE, the one release. A separate discriminator with its own purpose and domain; the five existing production
 * purposes and the domain `IMMORTALIS:WORKSHOP:PRODUCTION:1` are untouched, and nothing here is a fact kind, a release state or a writer.
 *
 * What it is: an exact, closed wire shape. Every shared value reuses the native strict type of the dormant S1 release
 * (`workshop-pickup-release.ts`, read through the schema's own `shape`, never copied), so a signed field and the release field it will
 * become cannot drift apart. The technical domain string is the encoding E proposed (`IMMORTALIS:WORKSHOP:P5:RELEASE:1`); it is an
 * engineering encoding, not a source literal and not independent authority.
 *
 * What it is NOT: not an authentication (the signer, key, profile and every expected binding are judged elsewhere, against independent
 * values and never against the payload), not a current authority, an applicability, an admission, an absence of encumbrance or an effective
 * release. Every value here is the signer's ASSERTION. The independently witnessed originals it names are compared by the verifier.
 *
 * Deliberately absent (no circularity, nothing fabricated): the message's own digest, and the owner receipt of the commit that will one
 * day carry it. The digest is DERIVED from the exact retained bytes; the receipt is the native source receipt of a later owner admission
 * and is reconciled with the message there, independently.
 *
 * EXACT MAPPING of E `signer_and_original_receipt_requirements.C1_release` (identity_fields, then additional_revoke_fields):
 *   campaign                                  -> campaign_id
 *   adopted_profile_id, adopted_raw_profile_sha256 -> profile.profile_id, profile.raw_sha256
 *   pickup_release_constitution_sha256        -> constitution_sha256
 *   original_history_policy_id, catalogue_identity -> policy (the native WorkshopPolicy: source_rule_ref, history_verification_id, catalogue_sha256)
 *   original_source_ref                       -> original_source_id (the founding source's identity, the constitution's `founding_source_id`)
 *   office and current holder with original receipts -> authority.office + office_receipt; holder.{holder_id, proof, receipt}
 *   scope binding and exact operation/conserved output/locus/PC binding -> authority.scope_binding; scope (native, whole)
 *   release key and expected version         -> release.key, release.expected_version (ISSUE 1, REVOKE 2)
 *   card world fact key/version/digest        -> card (native: fact pin, fact_sha256, text_sha256)
 *   own effect/canonical basis                -> act with release.expected_version (ISSUE writes version 1 ISSUED; REVOKE writes version 2
 *                                                REVOKED: nothing else is an "effect"), and basis (the native canonical basis)
 *   unique original authenticated act identity -> act_id (signer-chosen, unique within campaign and profile)
 *   exact version-one original issue/receipt   -> revoke.target, revoke.target_receipt, revoke.issue_message_sha256
 *   actual current chosen-acceptance and AM-3/W2 witnesses -> revoke.witnesses.acceptance, revoke.witnesses.fence (native exact fact pins,
 *                                                the shape every existing production purpose already uses for its `witnesses`)
 * Also carried, as in the native exercise: the terms, the asserted `signer_key_id`, and `purpose` and `domain` as literals.
 * The wire field names are engineering discretion where the source leaves them open. Where it does not say (the REVOKE witnesses' exact
 * form) the existing native witness shape is used and nothing is invented; BLUE reviews the mapping.
 */

export const P5_RELEASE_MESSAGE_DOMAIN = "IMMORTALIS:WORKSHOP:P5:RELEASE:1";
export const P5_RELEASE_MESSAGE_PURPOSE = "P5_WORKSHOP_PICKUP_RELEASE";
/** The same bound the existing workshop originals carry: a larger message is refused before any parsing. */
export const P5_RELEASE_MESSAGE_MAX_BYTES = 65_536;

export type P5ReleaseAct = "ISSUE" | "REVOKE";

const native = GipWorkshopPickupReleaseIssuedSchema.shape;

/** Version one of the release, as the REVOKE targets it: the native pin shape of the dedicated release facet. */
const TargetPinSchema = WorkshopFactRefSchema.extend({
  owner: z.literal(OWNER_GIP),
  facet: z.literal(FACET_GIP_WORKSHOP_PICKUP_RELEASE),
  version: z.literal(1),
});

const shared = {
  domain: z.literal(P5_RELEASE_MESSAGE_DOMAIN),
  purpose: z.literal(P5_RELEASE_MESSAGE_PURPOSE),
  schema_version: z.literal(1),
  campaign_id: native.campaign_id,
  profile: native.profile,
  constitution_sha256: native.constitution_sha256,
  policy: native.policy,
  original_source_id: EntityId,
  authority: native.authority,
  /** the original receipt of the group that established the office pin */
  office_receipt: OriginalReceiptPinSchema,
  holder: z.strictObject({
    holder_id: EntityId,
    proof: WorkshopFactRefSchema,
    receipt: OriginalReceiptPinSchema,
  }),
  /** the lowercase SHA-256 of the signer's SPKI DER: an assertion, checked against the adopted key and never trusted */
  signer_key_id: Sha256,
  scope: native.scope,
  card: native.card,
  terms: native.terms,
  basis: WorkshopBasisSchema,
  act_id: EntityId,
};

const INSTITUTION_KEY = /^gip\/institution\/([^/]+)\/identity$/u;
const OFFICE_KEY = /^gip\/institution\/([^/]+)\/office\/([^/]+)$/u;
const BINDING_KEY = /^gip\/institution\/([^/]+)\/office\/([^/]+)\/scope-binding\/([^/]+)$/u;

interface SharedBody {
  readonly authority: z.infer<typeof native.authority>;
  readonly office_receipt: z.infer<typeof OriginalReceiptPinSchema>;
  readonly holder: {
    readonly holder_id: string;
    readonly proof: z.infer<typeof WorkshopFactRefSchema>;
    readonly receipt: z.infer<typeof OriginalReceiptPinSchema>;
  };
  readonly signer_key_id: string;
  readonly scope: z.infer<typeof native.scope>;
  readonly card: z.infer<typeof native.card>;
  readonly release: { readonly key: string };
}

/**
 * The key-independent consistency of the values a message shares with the release, plus the rules only a message has. The first block
 * restates, rule for rule, the release value's own body rules (they are not exported by the pinned native module, and that module is not
 * edited): tests/unit/p5-b1-release-message.test.ts proves the two agree over every mutation of a shared field. Returns the violated rule,
 * or null. Structural only: it resolves no owner, reads no clock, verifies no signature.
 */
export function p5ReleaseMessageViolation(v: SharedBody): string | null {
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
  if (v.card.fact_sha256 === v.card.text_sha256)
    return "the card fact digest is the original fact's, never the card text's";
  // message-only rules: the one address, structural self-grant, and receipts that belong to the pins they accompany
  if (v.release.key !== gipWorkshopPickupReleaseKey(world, job.operation_id))
    return "the release key is the one address its world and operation fix";
  const pins = [
    v.authority.order,
    v.authority.institution,
    v.authority.office,
    v.authority.scope_binding,
    v.card.fact,
    v.holder.proof,
  ];
  for (const p of pins) {
    if (
      p.key === v.release.key ||
      (p.owner === OWNER_GIP && p.facet === FACET_GIP_WORKSHOP_PICKUP_RELEASE)
    )
      return "a release cannot be its own authority, holder proof or card";
    if (p.key === PLAYER_CHARACTER_BINDING_KEY)
      return "the recipient's binding cannot be an authority or a card";
    if (p.key === v.scope.acceptance.key)
      return "the accepted object cannot be an authority or a card";
  }
  if (v.holder.holder_id === v.scope.pc.pc_id || v.signer_key_id === v.scope.pc.pc_id)
    return "the recipient cannot be the releasing holder or signer";
  if (v.office_receipt.group_id !== v.authority.office.group_id)
    return "the office receipt is the receipt of the group that established the office pin";
  if (v.holder.receipt.group_id !== v.holder.proof.group_id)
    return "the holder receipt is the receipt of the group that established the holder proof";
  return null;
}

export const WorkshopReleaseIssueMessageSchema = z
  .strictObject({
    ...shared,
    act: z.literal("ISSUE"),
    release: z.strictObject({ key: z.string().min(1), expected_version: z.literal(1) }),
  })
  .superRefine((v, ctx) => {
    const message = p5ReleaseMessageViolation(v);
    if (message) ctx.addIssue({ code: "custom", message, path: ["scope"] });
  });

export const WorkshopReleaseRevokeMessageSchema = z
  .strictObject({
    ...shared,
    act: z.literal("REVOKE"),
    release: z.strictObject({ key: z.string().min(1), expected_version: z.literal(2) }),
    revoke: z.strictObject({
      /** exactly version one of this release, and the receipt of the commit group that wrote it */
      target: TargetPinSchema,
      target_receipt: OriginalReceiptPinSchema,
      /** the digest of the original signed ISSUE message that version one carries */
      issue_message_sha256: Sha256,
      witnesses: z.strictObject({
        /** the current chosen-acceptance witness and the current AM-3 / W2 fence witness */
        acceptance: WorkshopFactRefSchema,
        fence: WorkshopFactRefSchema,
      }),
    }),
  })
  .superRefine((v, ctx) => {
    const bad = (message: string, path: string[]) =>
      ctx.addIssue({ code: "custom", message, path });
    const message = p5ReleaseMessageViolation(v);
    if (message) bad(message, ["scope"]);
    const { target, target_receipt, witnesses } = v.revoke;
    if (target.key !== v.release.key)
      bad("the revocation targets this release's own address", ["revoke", "target", "key"]);
    if (target_receipt.group_id !== target.group_id)
      bad("the target receipt is the receipt of the group that wrote version one", [
        "revoke",
        "target_receipt",
      ]);
    if (witnesses.acceptance.key === witnesses.fence.key)
      bad("the acceptance and the fence are two witnesses", ["revoke", "witnesses"]);
    for (const [name, w] of Object.entries(witnesses))
      if (w.key === v.release.key)
        bad("a release cannot witness itself", ["revoke", "witnesses", name]);
  });

export const WorkshopReleaseMessageSchema = z.discriminatedUnion("act", [
  WorkshopReleaseIssueMessageSchema,
  WorkshopReleaseRevokeMessageSchema,
]);
export type WorkshopReleaseMessage = z.infer<typeof WorkshopReleaseMessageSchema>;
export type WorkshopReleaseIssueMessage = z.infer<typeof WorkshopReleaseIssueMessageSchema>;
export type WorkshopReleaseRevokeMessage = z.infer<typeof WorkshopReleaseRevokeMessageSchema>;
