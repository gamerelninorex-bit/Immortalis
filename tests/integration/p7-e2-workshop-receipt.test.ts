// F-014B P-7 E2 - the native addressed-notice receipt witness (BLUE WAIT-6 / P7-E2 brief, issue #180). MECHANISM ONLY, TEST-ONLY.
//
// The REAL signed disposable B3 owner path (tests/support/p7-section10/workshop-receipt-scenario.ts) is driven to the original post-seal,
// pre-reconciliation window; the Epistemic owner publishes its one original receipt (`publishWorkshopReceipt`); and the test-local, read-only
// witness (workshop-receipt-witness.ts) verifies from the journal that it was committed by the original owner. Every negative is a real
// refusal of the real owners or a labelled read-only forgery that only the layer under test can refuse. This proves no player option,
// comprehension or first choice, classifies no section 10 member, closes no E0 obligation and wires nothing into the E0 checker.
import { createPrivateKey, generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  ACCESS_CLASS_ACTOR_ACCESSIBLE,
  ACCESS_CLASS_ENGINE_SEALED,
  AccessiblePacketSchema,
  GmWaitByPcIndexSchema,
  accessEventKey,
  accessPacketKey,
  accessProvenanceKey,
  temporalGmWaitByPcKey,
  PLAYER_CHARACTER_BINDING_KEY,
  type CanonicalTime,
} from "@immortalis/contracts";
import { WORKSHOP_SECOND } from "../../packages/contracts/src/workshop-opening.ts";
import { verifyEpistemicIntegrity } from "@immortalis/engine";
import { sha256Canonical } from "../../packages/engine/src/hash.ts";
import {
  deriveWorkshopReceipt,
  workshopReceiptStage,
  type WorkshopRecipientSource,
} from "../../packages/engine/src/owners/workshop/epistemic-notice.ts";
import { stageGroupId, stageIntentId } from "../../packages/engine/src/temporal/identity.ts";
import {
  establishAccess,
  establishBroadcast,
  seededBroadcastCampaign,
} from "../support/epistemic.ts";
import { proofOf } from "./b2-support.ts";
import { tempDir } from "../support/tmp.ts";
import {
  forgeConsistently,
  forgeGroupConsistently,
  overlayStore,
} from "../support/p7-section10/native-observation.ts";
import {
  reachReceiptWindow,
  type ReceiptScenario,
} from "../support/p7-section10/workshop-receipt-scenario.ts";
import {
  bindWorkshopReceiptEvidence,
  verifyWorkshopReceipt,
  type ReadOnlyStore,
  type RetainedRecipientAuthority,
} from "../support/p7-section10/workshop-receipt-witness.ts";

const CUT: CanonicalTime = { unit: WORKSHOP_SECOND, value: 600 };

/** the RETAINED signed recipient authority of the scenario's owner path (public body and signature, never a key) and the one trusted fixture key */
function retainedAuthority(s: ReceiptScenario): RetainedRecipientAuthority {
  return {
    trusted_public_key_spki_base64: s.keys.publicKeySpkiBase64,
    delivered: s.signed.exportAuthorizations().delivered,
  };
}

/** the verdict of the witness for the scenario's occurrence at `store`, evidence issued NOW at the given journal cut */
function verdictAt(
  s: ReceiptScenario,
  store: ReadOnlyStore,
  opts: {
    cutRevision?: number;
    authority?: RetainedRecipientAuthority | undefined;
    cut?: CanonicalTime | undefined;
    occurrenceKey?: string;
  } = {},
) {
  return verifyWorkshopReceipt(
    bindWorkshopReceiptEvidence(
      store,
      opts.cutRevision === undefined ? {} : { cutRevision: opts.cutRevision },
    ),
    {
      occurrence_key: opts.occurrenceKey ?? s.occurrence!.key,
      authority: "authority" in opts ? opts.authority : retainedAuthority(s),
      canonical_cut: "cut" in opts ? opts.cut : CUT,
    },
  );
}

/** the scenario driven through the REAL owner publication of the one original receipt */
async function receipted(mode: "positive" = "positive") {
  const s = await reachReceiptWindow(mode);
  const store = () => s.campaign().store;
  // before the signed recipient authority exists the real owner publishes nothing, and the witness shows no receipt
  const before = store().head();
  expect(s.publishReceipt()).toBeUndefined();
  expect(store().head()).toEqual(before);
  expect(verdictAt(s, store())).toMatchObject({ ok: false, code: "RECEIPT_ABSENT_AT_CUT" });
  s.authorizeRecipient();
  const published = s.publishReceipt();
  expect(published).toBeDefined();
  const result = await published!;
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return { s, store, receipt: result.value.receipt };
}

describe("P7-E2: the Workshop addressed-notice receipt is witnessed from the journal [mechanism only]", () => {
  it("proves the ONE original receipt from the real signed owner path: identity, group, order, history and cold reopen", async () => {
    const { s, store, receipt } = await receipted();
    const verdict = verdictAt(s, store());
    expect(verdict, JSON.stringify(verdict)).toMatchObject({
      ok: true,
      code: "WORKSHOP_RECEIPT_COMMITTED",
    });
    const w = verdict.witness!;
    const event = s.event!;
    const eventId = `workshop-notice:${event.notice_id}`;
    const stage = workshopReceiptStage(event);
    const group = store().committedGroup(receipt.intent_id)!;
    // exact owner / facet / keys / versions of the one group of the event, the actor-accessible packet and the sealed provenance
    expect(w).toMatchObject({
      campaign_id: store().head().campaign_id,
      pc_id: event.pc_id,
      x: s.x,
      notice_id: event.notice_id,
      event_key: accessEventKey(eventId),
      packet_key: accessPacketKey(eventId, event.pc_id),
      provenance_key: accessProvenanceKey(eventId, event.pc_id),
      group_id: stageGroupId(stage),
      intent_id: stageIntentId(stage),
      group_sha256: receipt.group_sha256,
      receipt_revision: receipt.revision,
    });
    expect(receipt).toMatchObject({ group_id: w.group_id, intent_id: w.intent_id });
    expect(sha256Canonical(group)).toBe(receipt.group_sha256);
    expect(group).toMatchObject({ owner: "epistemic_access", facet: "epistemic_access" });
    expect(group.writes.map((x) => [x.key, x.expected_version, x.secrecy])).toEqual([
      [w.event_key, 0, ACCESS_CLASS_ENGINE_SEALED],
      [w.packet_key, 0, ACCESS_CLASS_ACTOR_ACCESSIBLE],
      [w.provenance_key, 0, ACCESS_CLASS_ENGINE_SEALED],
    ]);
    for (const key of [w.event_key, w.packet_key, w.provenance_key])
      expect(store().getFact(key)).toMatchObject({
        version: 1,
        provenance: { group_id: w.group_id },
      });
    // only the packet is actor accessible: no public sealed disclosure
    expect(
      store()
        .listFacts()
        .filter((f) => f.secrecy === ACCESS_CLASS_ACTOR_ACCESSIBLE && f.key.includes(eventId))
        .map((f) => f.key),
    ).toEqual([w.packet_key]);
    expect(AccessiblePacketSchema.parse(store().getFact(w.packet_key)!.value).access).toMatchObject(
      {
        established_at: event.at,
      },
    );
    // original order, and the receipt is post-seal and pre-reconciliation: the by-PC index is still the OPEN one of this X
    expect(w.occurrence_revision).toBeLessThan(w.close_revision);
    expect(w.close_revision).toBeLessThan(w.receipt_revision);
    expect(w.seal_revision).toBeLessThan(w.receipt_revision);
    expect(w.receipt_revision).toBe(store().head().revision);
    expect(
      GmWaitByPcIndexSchema.parse(store().getFact(temporalGmWaitByPcKey(event.pc_id))!.value),
    ).toMatchObject({ state: "OPEN", x: s.x });
    // Observed fixture instants and journal order only. The sealed stop is the EARLIEST the receipt could have been published: the receipt
    // group carries no timestamp, so the ACTUAL canonical receipt time and any elapsed latency after the access was established are NOT
    // proven, and no generic latency certification is made.
    expect(w.established_at).toEqual(event.at);
    expect(w.earliest_publication_at).toEqual(event.at);
    expect(w.actual_receipt_time).toBe("NOT_ESTABLISHED");
    expect(event.at).toEqual(CUT);
    // the recipient authority is the verified retained signed fixture body; the owner limit is carried on every success, never dropped
    expect(w.authority).toMatchObject({
      qualification: "FIXTURE_SIGNED_RETAINED_AUTHORITY_VERIFIED",
      witness_refs: [expect.objectContaining({ key: PLAYER_CHARACTER_BINDING_KEY })],
    });
    expect(w.attribution_limit).toBe("RECEIPT_GROUP_DOES_NOT_BIND_AUTHORITY");
    // existing integrity: the one journal verifies, and the original Epistemic integrity holds under the campaign's own Workshop origin
    expect(s.campaign().verify()).toEqual([]);
    expect(
      verifyEpistemicIntegrity(store(), { workshopCampaign: store().head().campaign_id }),
    ).toEqual([]);
    // the derivation is reproduced from RETAINED signed evidence alone (public body, signature and the trusted public key; no signer, no
    // callback), on a COLD REOPEN of the same head
    const retained = retainedAuthority(s);
    const head = store().head();
    await s.reopen();
    expect(store().head()).toEqual(head);
    expect(verdictAt(s, store(), { authority: retained }).witness).toEqual(w);
  }, 120_000);

  it("replay and duplicate effects: the exact receipt replays without a new revision, no second writer is admitted, and nothing is published twice", async () => {
    const { s, store, receipt } = await receipted();
    const w0 = verdictAt(s, store()).witness!;
    const head = store().head();
    // the owner will not derive a second receipt for the same occurrence
    expect(s.publishReceipt()).toBeUndefined();
    const group = store().committedGroup(receipt.intent_id)!;
    expect(await store().commit(group)).toMatchObject({
      ok: true,
      value: { receipt, replayed: true },
    });
    expect(
      await store().commit({
        ...group,
        group_id: "duplicate:second-receipt",
        intent_id: "duplicate:second-receipt",
      }),
    ).toMatchObject({ ok: false });
    expect(store().head()).toEqual(head);
    expect(verdictAt(s, store()).witness).toEqual(w0);
  }, 120_000);

  it("refuses the earlier cuts and the same-instant order: every earlier journal cut shows no receipt, and only the cut at the receipt revision shows it", async () => {
    const { s, store } = await receipted();
    const w = verdictAt(s, store()).witness!;
    // occurrence, Health close and receipt all happen at the ONE canonical instant 600; only the journal order separates them
    for (const [label, at] of [
      ["before the occurrence", w.occurrence_revision - 1],
      ["at the occurrence", w.occurrence_revision],
      ["at the Health close", w.close_revision],
      ["just before the receipt", w.receipt_revision - 1],
    ] as const)
      expect(verdictAt(s, store(), { cutRevision: at }), label).toMatchObject({
        ok: false,
        code: expect.stringMatching(/_AT_CUT$/),
      });
    expect(verdictAt(s, store(), { cutRevision: w.receipt_revision }).ok).toBe(true);
    // a future, negative, fractional or non-numeric journal cut is never clamped
    for (const cutRevision of [w.receipt_revision + 1, -1, 1.5, Number.NaN])
      expect(verdictAt(s, store(), { cutRevision }), String(cutRevision)).toMatchObject({
        ok: false,
        code: "CUT_INVALID",
      });
    // the canonical cut is required, valid and not before the access
    expect(verdictAt(s, store(), { cut: undefined })).toMatchObject({
      code: "CANONICAL_CUT_ABSENT",
    });
    expect(verdictAt(s, store(), { cut: { unit: "other-clock", value: 600 } })).toMatchObject({
      code: "CLOCK_NOT_ONE_BASIS",
    });
    expect(verdictAt(s, store(), { cut: { unit: WORKSHOP_SECOND, value: 599 } })).toMatchObject({
      code: "EVIDENCE_AFTER_CANONICAL_CUT",
    });
  }, 120_000);

  it("refuses the actual negatives: no occurrence, withheld recipient and UNKNOWN Health each publish no receipt, and the witness shows none", async () => {
    // no occurrence: the revoked duty never earns the notice, so there is no receipt to prove and nothing to address
    const contrary = await reachReceiptWindow("contrary");
    expect(contrary.occurrence).toBeUndefined();
    expect(contrary.publishReceipt()).toBeUndefined();
    expect(
      contrary
        .campaign()
        .store.listFacts()
        .some((f) => f.key.startsWith("access/")),
    ).toBe(false);
    expect(
      verdictAt(contrary, contrary.campaign().store, { occurrenceKey: "world/none/occurrence" }),
    ).toMatchObject({ ok: false, code: "OCCURRENCE_ABSENT_AT_CUT" });
    await contrary.campaign().close();

    // UNKNOWN Health, even WITH the signed recipient authority: the owner derives nothing and the witness shows no receipt
    const unknown = await reachReceiptWindow("unknown-hearing");
    unknown.authorizeRecipient();
    const head = unknown.campaign().store.head();
    expect(unknown.publishReceipt()).toBeUndefined();
    expect(unknown.campaign().store.head()).toEqual(head);
    expect(verdictAt(unknown, unknown.campaign().store)).toMatchObject({
      ok: false,
      code: "RECEIPT_ABSENT_AT_CUT",
    });
    await unknown.campaign().close();

    // withheld recipient: the occurrence and the AVAILABLE close exist, but no signed authority yet - the owner publishes nothing
    const withheld = await reachReceiptWindow("positive");
    const wh = withheld.campaign().store.head();
    expect(withheld.publishReceipt()).toBeUndefined();
    expect(withheld.campaign().store.head()).toEqual(wh);
    expect(verdictAt(withheld, withheld.campaign().store)).toMatchObject({
      ok: false,
      code: "RECEIPT_ABSENT_AT_CUT",
    });
    await withheld.campaign().close();
  }, 240_000);

  it("refuses forged, foreign, stale, altered and detached evidence; each is refused by its own layer, none accepted", async () => {
    const { s, store, receipt } = await receipted();
    const real = store();
    const w = verdictAt(s, real).witness!;
    const groupId = w.group_id;
    const eventKey = w.event_key;
    const packetKey = w.packet_key;
    const refused = (label: string, forged: ReadOnlyStore, code: string) =>
      expect(verdictAt(s, forged), label).toMatchObject({ ok: false, code });

    // evidence the witness did not issue is nothing, however well formed
    expect(
      verifyWorkshopReceipt(
        { campaign_id: real.head().campaign_id, cut_revision: real.head().revision },
        {
          occurrence_key: s.occurrence!.key,
          authority: retainedAuthority(s),
          canonical_cut: CUT,
        },
      ),
    ).toMatchObject({ ok: false, code: "WORKSHOP_EVIDENCE_NOT_ISSUED" });

    // foreign campaign / journal identity: another campaign's journal under the same bytes never shows the receipt of this one
    refused(
      "foreign campaign",
      overlayStore(real, { campaignId: "foreign-campaign" }),
      "CAMPAIGN_MISMATCH",
    );
    // the group, receipt and index must agree and be the journal's own
    refused(
      "group id displaced",
      overlayStore(real, {
        groups: { [groupId]: { ...real.committedGroupById!(groupId)!, group_id: "foreign-group" } },
      }),
      "GROUP_IDENTITY_MISMATCH",
    );
    refused(
      "intent index disagrees (forked)",
      overlayStore(real, {
        indexGroups: {
          [receipt.intent_id]: { ...real.committedGroup(receipt.intent_id)!, cause: "forked" },
        },
      }),
      "GROUP_INDEX_DISAGREES",
    );
    refused(
      "foreign receipt hash",
      overlayStore(real, { receipts: { [receipt.intent_id]: { group_sha256: "0".repeat(64) } } }),
      "GROUP_HASH_MISMATCH",
    );
    refused(
      "foreign receipt campaign",
      overlayStore(real, {
        receipts: { [receipt.intent_id]: { campaign_id: "foreign-campaign" } },
      }),
      "CAMPAIGN_MISMATCH",
    );
    // a self-consistent forgery of the group is caught by the layer that owns the field
    refused(
      "foreign rule",
      forgeGroupConsistently(real, groupId, (g) => {
        g.rule = { ...g.rule, clause: g.rule.clause + " (foreign)" };
      }),
      "RECEIPT_NOT_THE_EPISTEMIC_OWNER_GROUP",
    );
    refused(
      "foreign owner",
      forgeGroupConsistently(real, groupId, (g) => {
        g.owner = "world_state";
      }),
      "WRITE_OWNER_FACET_MISMATCH",
    );
    refused(
      "other keys written",
      forgeGroupConsistently(real, groupId, (g) => {
        g.writes = [...g.writes, { ...g.writes[0]!, key: "access/foreign-extra-write" }];
      }),
      "RECEIPT_GROUP_WRITES_OTHER_KEYS",
    );
    refused(
      "a write of the group dropped",
      forgeGroupConsistently(real, groupId, (g) => {
        g.writes = g.writes.slice(0, 2);
      }),
      "GROUP_DOES_NOT_WRITE_IT",
    );
    refused(
      "not create-only (a different version)",
      forgeConsistently(real, [[eventKey, (f) => void (f.version = 2)]]),
      "RECEIPT_NOT_CREATE_ONLY",
    );
    refused(
      "wrong secrecy class",
      forgeConsistently(real, [[packetKey, (f) => void (f.secrecy = ACCESS_CLASS_ENGINE_SEALED)]]),
      "SECRECY_CLASS_NOT_SEPARATED",
    );
    // wrong PC / binding / campaign / X / source / instant in the event
    const eventOf = (f: { value: unknown }) => f.value as Record<string, unknown>;
    refused(
      "wrong PC",
      forgeConsistently(real, [
        [eventKey, (f) => void (eventOf(f).participants = ["another-character"])],
      ]),
      "WRONG_RECIPIENT",
    );
    refused(
      "a role the owner schema does not admit",
      forgeConsistently(real, [
        [eventKey, (f) => void (eventOf(f).recipient_role = "role.named_actor")],
      ]),
      "EVENT_NOT_BOUNDED_ACCESS",
    );
    refused(
      "wrong source version",
      forgeConsistently(real, [
        [eventKey, (f) => void ((eventOf(f).source as { version: number }).version += 1)],
      ]),
      "RECEIPT_NOT_SOURCED_AT_THE_OCCURRENCE",
    );
    refused(
      "wrong instant",
      forgeConsistently(real, [
        [eventKey, (f) => void ((eventOf(f).established_at as { value: number }).value += 1)],
      ]),
      "ACCESS_INSTANT_NOT_THE_OCCURRENCE",
    );
    refused(
      "wrong X",
      forgeConsistently(real, [[s.occurrence!.key, (f) => void (eventOf(f).x = "f".repeat(64))]]),
      "RECEIPT_NOT_ONE_STAGE_GROUP",
    );
    refused(
      "wrong campaign recorded in the occurrence",
      forgeConsistently(real, [
        [s.occurrence!.key, (f) => void (eventOf(f).campaign_id = "other-campaign")],
      ]),
      "OCCURRENCE_OTHER_CAMPAIGN",
    );
    refused(
      "wrong binding",
      forgeConsistently(real, [
        [
          PLAYER_CHARACTER_BINDING_KEY,
          (f) =>
            void ((f.value as { active_pc: { entity_id: string } }).active_pc.entity_id =
              "another-character"),
        ],
      ]),
      "PC_NOT_THE_BOUND_HOST",
    );
    // an altered packet or provenance is no longer what the owner derives
    refused(
      "altered packet",
      forgeConsistently(real, [
        [
          packetKey,
          (f) =>
            void ((f.value as { payload: { content: string } }).payload.content =
              "A different notice."),
        ],
      ]),
      "RECEIPT_NOT_THE_OWNER_DERIVATION",
    );
    // stale original source: every source the receipt read, moved from its pinned version by a self-consistent forgery, is refused; the by-PC
    // index (the one source that really moves, at reconciliation) is refused by the original-window layer itself
    for (const read of real.committedGroup(receipt.intent_id)!.reads) {
      const verdict = verdictAt(
        s,
        forgeConsistently(real, [[read.key, (f) => void (f.version += 1)]]),
      );
      expect(verdict, `stale ${read.key}`).toMatchObject({ ok: false });
      if (read.key === temporalGmWaitByPcKey(w.pc_id))
        expect(verdict.code).toBe("ORIGINAL_SOURCE_VERSION_MOVED");
    }
    for (const read of real.committedGroup(receipt.intent_id)!.reads) {
      const verdict = verdictAt(s, overlayStore(real, { facts: { [read.key]: null } }));
      expect(verdict, `absent ${read.key}`).toMatchObject({ ok: false });
      if (read.key === temporalGmWaitByPcKey(w.pc_id))
        expect(verdict.code).toBe("ORIGINAL_SOURCE_ABSENT");
    }

    // detached / forged recipient authority: the witness qualifies the RETAINED signed body itself, never an owner callback
    expect(verdictAt(s, real), "(control) the genuine store still verifies").toMatchObject({
      ok: true,
      code: "WORKSHOP_RECEIPT_COMMITTED",
    });
    const good = retainedAuthority(s);
    const delivered = good.delivered!;
    const body = JSON.parse(Buffer.from(delivered.body.bytes, "base64").toString("utf8")) as {
      purpose: string;
      exact: { version: number };
      pc: string;
      refs: { key: string; version: number }[];
    };
    const privateKey = createPrivateKey({
      key: Buffer.from(s.keys.privateKeyPkcs8Base64, "base64"),
      type: "pkcs8",
      format: "der",
    });
    // a body signed by the REAL disposable key but saying something else: only the witness's own checks can refuse it
    const resigned = (changed: unknown) => {
      const bytes = Buffer.from(JSON.stringify(changed));
      return {
        bytes: bytes.toString("base64"),
        signature: sign(null, bytes, privateKey).toString("base64"),
      };
    };
    const using = (d: Partial<NonNullable<RetainedRecipientAuthority["delivered"]>>) => ({
      ...good,
      delivered: { ...delivered, ...d },
    });
    const flipped = Buffer.from(delivered.body.signature, "base64");
    flipped[0] = flipped[0]! ^ 0xff;
    const strangerKey = generateKeyPairSync("ed25519")
      .publicKey.export({ type: "spki", format: "der" })
      .toString("base64");
    const binding = body.refs.find((r) => r.key === PLAYER_CHARACTER_BINDING_KEY)!;
    const unqualified: [string, RetainedRecipientAuthority | undefined, string][] = [
      [
        "no authority at all (a name-only callback has nowhere to go)",
        undefined,
        "RECIPIENT_AUTHORITY_ABSENT",
      ],
      ["authority never retained", { ...good, delivered: null }, "RECIPIENT_AUTHORITY_ABSENT"],
      [
        "tampered signature",
        using({ body: { ...delivered.body, signature: flipped.toString("base64") } }),
        "RECIPIENT_SIGNATURE_INVALID",
      ],
      [
        "a stranger's key is the trusted one",
        { ...good, trusted_public_key_spki_base64: strangerKey },
        "RECIPIENT_SIGNATURE_INVALID",
      ],
      [
        "valid signature, other purpose",
        using({ body: resigned({ ...body, purpose: "fixture:other" }) }),
        "RECIPIENT_BODY_PURPOSE",
      ],
      [
        "valid signature, extra field",
        using({ body: resigned({ ...body, extra: 1 }) }),
        "RECIPIENT_BODY_NOT_THE_SIGNED_SHAPE",
      ],
      [
        "valid signature, another occurrence version",
        using({
          body: resigned({ ...body, exact: { ...body.exact, version: body.exact.version + 1 } }),
        }),
        "RECIPIENT_BODY_NOT_THIS_OCCURRENCE",
      ],
      [
        "valid signature, another PC",
        using({ body: resigned({ ...body, pc: "another-character" }) }),
        "RECIPIENT_BODY_NOT_THIS_PC",
      ],
      [
        "valid signature, no witness",
        using({ body: resigned({ ...body, refs: [] }), refs: [] }),
        "RECIPIENT_BODY_NO_WITNESS",
      ],
      [
        "valid signature, a witness that is not the PC binding",
        using({ body: resigned({ ...body, refs: [body.exact] }), refs: [body.exact] }),
        "RECIPIENT_BINDING_NOT_WITNESSED",
      ],
      [
        "valid signature, stale witness version",
        using({
          body: resigned({ ...body, refs: [{ ...binding, version: binding.version + 1 }] }),
          refs: [{ ...binding, version: binding.version + 1 }],
        }),
        "RECIPIENT_WITNESS_NOT_AT_PRESTATE",
      ],
      // the retained metadata stored beside a VALID signed body is rebound: refs, occurrence and host each must agree with the signed body
      [
        "valid signature, rebound witness metadata",
        using({ refs: [body.exact] }),
        "RECIPIENT_METADATA_DISAGREES_WITH_THE_SIGNED_BODY",
      ],
      [
        "valid signature, rebound occurrence metadata",
        using({ occurrence: { ...body.exact, version: body.exact.version + 1 } }),
        "RECIPIENT_METADATA_DISAGREES_WITH_THE_SIGNED_BODY",
      ],
      [
        "valid signature, rebound host metadata",
        using({ host: "another-character" }),
        "RECIPIENT_METADATA_DISAGREES_WITH_THE_SIGNED_BODY",
      ],
    ];
    for (const [label, authority, code] of unqualified)
      expect(verdictAt(s, real, { authority }), label).toMatchObject({ ok: false, code });

    // KNOWN ORIGINAL-OWNER LIMIT, labelled and NOT a pass of attribution: the owner trusts a `WorkshopRecipientSource` callback and the committed
    // group does not record which authority backed it (the witnesses collapse into the group's pinned reads, the PC binding already being one).
    // So the OWNER derives the IDENTICAL committed group from a callback that merely names an existing fact. The witness above therefore
    // refuses every such source and is only a CONDITIONAL group-reproduction diagnostic on the verified signed fixture authority; the owner's
    // equivalence is pinned here as observed so a change in the owner's derivation is noticed. No production repair is made or implied.
    const receiptKeys = new Set([eventKey, packetKey, w.provenance_key]);
    const prestate = {
      campaign_id: real.head().campaign_id,
      revision: real.head().revision - 1,
      get: (key: string) => (receiptKeys.has(key) ? undefined : real.getFact(key)),
    };
    const committed = real.committedGroup(receipt.intent_id)!;
    const nameOnly: WorkshopRecipientSource = {
      recipient: (_view, occurrence) => ({ witnesses: [occurrence], capability: null }),
    };
    expect(
      deriveWorkshopReceipt(
        prestate,
        s.occurrence!.key,
        s.signed.fixture.noticeSource.recipientSource,
      ),
    ).toEqual(committed);
    expect(deriveWorkshopReceipt(prestate, s.occurrence!.key, nameOnly)).toEqual(committed);
    // a record that is not the Workshop occurrence is refused as one (the generic scheduled packet and the E1 observation are no stand-in)
    expect(verdictAt(s, real, { occurrenceKey: eventKey })).toMatchObject({
      code: "NOT_THE_WORKSHOP_OCCURRENCE",
    });
    expect(verdictAt(s, real, { occurrenceKey: PLAYER_CHARACTER_BINDING_KEY })).toMatchObject({
      code: "NOT_THE_WORKSHOP_OCCURRENCE",
    });
  }, 240_000);

  it("keeps broadcast exposure and generic bounded access routed away from the individualized receipt (ROUTE SEPARATION ONLY, not an audience-projection control)", async () => {
    const e = await seededBroadcastCampaign(tempDir());
    const broadcast = await establishBroadcast(e, 3, "event-broadcast");
    const bounded = await establishAccess(e, 4, "event-bounded");
    const store = e.campaign.store;
    const ask = (key: string) =>
      verifyWorkshopReceipt(bindWorkshopReceiptEvidence(store), {
        occurrence_key: key,
        authority: undefined,
        canonical_cut: CUT,
      });
    // a real BROADCAST_EXPOSURE event is never addressed receipt
    expect(ask(accessEventKey(broadcast.event_id))).toMatchObject({
      ok: false,
      code: "BROADCAST_NOT_RECEIPT",
    });
    // a real generic bounded access event is not the Workshop's occurrence either: it is no stand-in. This is route separation by occurrence
    // type only; it is NOT a control that a different audience or a wrong-recipient projection is refused (see the OPEN todo below).
    expect(ask(accessEventKey(bounded.event_id))).toMatchObject({
      ok: false,
      code: "NOT_THE_WORKSHOP_OCCURRENCE",
    });
    await e.campaign.close();
  }, 120_000);

  // OPEN, not run: no genuine audience-projection reader is readily reusable here. The Epistemic owner's BROADCAST audience is a coarse locus or
  // population reference (F-014D 4.4), never an individual recipient, so it cannot discriminate "this PC received the notice" from "another PC
  // did". A wrong-audience / wrong-recipient projection control therefore stays OPEN; no pass of the receipt witness is a claim about it.
  it.todo(
    "OPEN: a genuine audience-projection control (wrong audience / wrong recipient refused by an owner projection) is not run by this PR",
  );

  it("is valid only at the head it was issued at and only in the original window: a later head or reconciliation is refused, never reconstructed", async () => {
    const { s, store } = await receipted();
    const w = verdictAt(s, store()).witness!;
    const stale = bindWorkshopReceiptEvidence(store());
    // the by-PC reconciliation (the owner's next write) moves a source the receipt read
    const proof = proofOf();
    expect((await s.clock().reconcile(proof)).ok).toBe(true);
    expect(store().head().revision).toBeGreaterThan(w.receipt_revision);
    expect(
      verifyWorkshopReceipt(stale, {
        occurrence_key: s.occurrence!.key,
        authority: retainedAuthority(s),
        canonical_cut: CUT,
      }),
    ).toMatchObject({ ok: false, code: "JOURNAL_HEAD_ADVANCED" });
    // reissued on the new head, the witness refuses rather than reconstruct the OPEN prestate it can no longer show
    expect(verdictAt(s, store())).toMatchObject({
      ok: false,
      code: "ORIGINAL_SOURCE_VERSION_MOVED",
    });
    expect(
      GmWaitByPcIndexSchema.parse(store().getFact(temporalGmWaitByPcKey(s.event!.pc_id))!.value)
        .state,
    ).toBe("SEALED_RECONCILED");
    expect(s.campaign().verify()).toEqual([]);
  }, 120_000);
});
