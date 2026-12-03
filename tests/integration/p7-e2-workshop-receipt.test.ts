// F-014B P-7 E2 - the native addressed-notice receipt witness (BLUE WAIT-6 / P7-E2 brief, issue #180). MECHANISM ONLY, TEST-ONLY.
//
// The REAL signed disposable B3 owner path (tests/support/p7-section10/workshop-receipt-scenario.ts) is driven to the original post-seal,
// pre-reconciliation window; the Epistemic owner publishes its one original receipt (`publishWorkshopReceipt`); and the test-local, read-only
// witness (workshop-receipt-witness.ts) verifies from the journal that it was committed by the original owner. Every negative is a real
// refusal of the real owners or a labelled read-only forgery that only the layer under test can refuse. This proves no player option,
// comprehension or first choice, classifies no section 10 member, closes no E0 obligation and wires nothing into the E0 checker.
import { generateKeyPairSync } from "node:crypto";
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
  workshopReceiptStage,
  type WorkshopRecipientSource,
} from "../../packages/engine/src/owners/workshop/epistemic-notice.ts";
import { stageGroupId, stageIntentId } from "../../packages/engine/src/temporal/identity.ts";
import { signedWorkshopLaneX } from "../support/b3-lane-x.ts";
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
} from "../support/p7-section10/workshop-receipt-witness.ts";

const CUT: CanonicalTime = { unit: WORKSHOP_SECOND, value: 600 };

/** the verdict of the witness for the scenario's occurrence at `store`, evidence issued NOW at the given journal cut */
function verdictAt(
  s: ReceiptScenario,
  store: ReadOnlyStore,
  opts: {
    cutRevision?: number;
    source?: Parameters<typeof verifyWorkshopReceipt>[1]["recipient_source"];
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
      recipient_source:
        "source" in opts ? opts.source : s.signed.fixture.noticeSource.recipientSource,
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
    // access-established versus actual receipt latency: the receipt is published at the sealed stop, the instant the access was established
    expect(w.established_at).toEqual(event.at);
    expect(w.sealed_stop).toEqual(event.at);
    expect(event.at).toEqual(CUT);
    // existing integrity: the one journal verifies, and the original Epistemic integrity holds under the campaign's own Workshop origin
    expect(s.campaign().verify()).toEqual([]);
    expect(
      verifyEpistemicIntegrity(store(), { workshopCampaign: store().head().campaign_id }),
    ).toEqual([]);
    // the derivation is reproduced from RETAINED signed evidence alone: a fresh signer with the same disposable key, the public bodies and
    // signatures exported and imported, on a COLD REOPEN of the same head
    const retained = s.signed.exportAuthorizations();
    const head = store().head();
    await s.reopen();
    expect(store().head()).toEqual(head);
    const fresh = signedWorkshopLaneX(s.keys, true);
    fresh.importAuthorizations(retained);
    expect(
      verdictAt(s, store(), { source: fresh.fixture.noticeSource.recipientSource }).witness,
    ).toEqual(w);
    expect(verdictAt(s, store()).witness).toEqual(w);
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
          recipient_source: s.signed.fixture.noticeSource.recipientSource,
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

    // forged detached evidence: no authority, an authority for another occurrence, a tampered signature and a wrong witness never derive
    expect(verdictAt(s, real), "(control) the genuine store still verifies").toMatchObject({
      ok: true,
      code: "WORKSHOP_RECEIPT_COMMITTED",
    });
    expect(verdictAt(s, real, { source: undefined })).toMatchObject({
      ok: false,
      code: "ORIGINAL_DERIVATION_NOT_REPRODUCED",
    });
    const retained = s.signed.exportAuthorizations();
    const tampered = signedWorkshopLaneX(s.keys, true);
    const signature = Buffer.from(retained.delivered!.body.signature, "base64");
    signature[0] = signature[0]! ^ 0xff;
    tampered.importAuthorizations({
      ...retained,
      delivered: {
        ...retained.delivered!,
        body: { ...retained.delivered!.body, signature: signature.toString("base64") },
      },
    });
    expect(
      verdictAt(s, real, { source: tampered.fixture.noticeSource.recipientSource }),
    ).toMatchObject({ ok: false, code: "ORIGINAL_DERIVATION_NOT_REPRODUCED" });
    const otherKeys = generateKeyPairSync("ed25519");
    const foreignSigner = signedWorkshopLaneX(
      {
        ...s.keys,
        privateKeyPkcs8Base64: otherKeys.privateKey
          .export({ type: "pkcs8", format: "der" })
          .toString("base64"),
        publicKeySpkiBase64: otherKeys.publicKey
          .export({ type: "spki", format: "der" })
          .toString("base64"),
      },
      true,
    );
    expect(
      verdictAt(s, real, { source: foreignSigner.fixture.noticeSource.recipientSource }),
    ).toMatchObject({ ok: false, code: "ORIGINAL_DERIVATION_NOT_REPRODUCED" });
    // SEAM (reported, not closed): the committed receipt does not record WHICH recipient authority backed it. The owner pins the authority's
    // witnesses into the group's reads keyed by fact, and the signed fixture's one witness (the active PC binding) is already pinned by the host,
    // so a detached source that merely NAMES a current fact derives the identical group. The witness therefore proves "this is exactly what the
    // owner derives from the original prestate and the authority supplied", and is as strong as the supplied signed source (absent, foreign-keyed
    // and tampered authorities above derive nothing). This is pinned as observed so a change in the owner's derivation is noticed.
    const nameOnlySource: WorkshopRecipientSource = {
      recipient: (_view, occurrence) => ({ witnesses: [occurrence], capability: null }),
    };
    expect(verdictAt(s, real, { source: nameOnlySource })).toMatchObject({
      ok: true,
      code: "WORKSHOP_RECEIPT_COMMITTED",
    });
    // a record that is not the Workshop occurrence is refused as one (the generic scheduled packet and the E1 observation are no stand-in)
    expect(verdictAt(s, real, { occurrenceKey: eventKey })).toMatchObject({
      code: "NOT_THE_WORKSHOP_OCCURRENCE",
    });
    expect(verdictAt(s, real, { occurrenceKey: PLAYER_CHARACTER_BINDING_KEY })).toMatchObject({
      code: "NOT_THE_WORKSHOP_OCCURRENCE",
    });
  }, 240_000);

  it("keeps broadcast exposure separate from the individualized receipt, using the genuine Epistemic owner's own events", async () => {
    const e = await seededBroadcastCampaign(tempDir());
    const broadcast = await establishBroadcast(e, 3, "event-broadcast");
    const bounded = await establishAccess(e, 4, "event-bounded");
    const store = e.campaign.store;
    const ask = (key: string) =>
      verifyWorkshopReceipt(bindWorkshopReceiptEvidence(store), {
        occurrence_key: key,
        recipient_source: undefined,
        canonical_cut: CUT,
      });
    // a real BROADCAST_EXPOSURE event is never addressed receipt
    expect(ask(accessEventKey(broadcast.event_id))).toMatchObject({
      ok: false,
      code: "BROADCAST_NOT_RECEIPT",
    });
    // a real generic bounded access event is not the Workshop's occurrence either: it is no stand-in
    expect(ask(accessEventKey(bounded.event_id))).toMatchObject({
      ok: false,
      code: "NOT_THE_WORKSHOP_OCCURRENCE",
    });
    await e.campaign.close();
  }, 120_000);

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
        recipient_source: s.signed.fixture.noticeSource.recipientSource,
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
