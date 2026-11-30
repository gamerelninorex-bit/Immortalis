import { describe, expect, it } from "vitest";
import {
  diplomacyDisputeKey,
  diplomacyRecognitionKey,
  gipInstrumentKey,
  gipSunsetBoundaryId,
  gipSunsetObjectId,
  gipSunsetStage,
  temporalObjectKey,
  type CommitGroup,
  type CommitReceipt,
  type OwnerFact,
} from "@immortalis/contracts";
import { CanonicalCampaign, DiplomacyAdapter, stageGroupId } from "@immortalis/engine";
import {
  DISPUTE_A,
  DISPUTE_B,
  INSTRUMENT_A,
  INSTRUMENT_B,
  RECOGNITION_A,
  RECOGNITION_B,
  diplomacyPublication,
  externalRecognition,
  externalizedClaimDispute,
} from "@immortalis/testkit";
import { diplomacyFacts } from "../support/diplomacy.ts";
import {
  OTHER_SUNSET_AT,
  SUNSET_AT,
  SUNSET_MID,
  advanceTo,
  establishSunset,
  seededSunsetCampaign,
  sunsetInstrument,
  wireSunset,
} from "../support/gip-sunset.ts";
import { codeOf, must, spyStore } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

describe("CIVIC-2A: native GIP sunset and keyed Diplomacy dependency invalidation", () => {
  it("qualifies both conclusions at the earned sunset and preserves their original outcomes through replay", async () => {
    const dir = tempDir();
    const { campaign, gip, coordinator } = await seededSunsetCampaign(dir);
    const { store } = campaign;
    const instrument = sunsetInstrument();
    const instrumentKey = gipInstrumentKey(INSTRUMENT_A);
    const otherKey = gipInstrumentKey(INSTRUMENT_B);
    const sunset = await establishSunset({ gip }, 4, instrument);
    await establishSunset({ gip }, 5, sunsetInstrument(INSTRUMENT_B, OTHER_SUNSET_AT));
    expect(sunset.instrument.replayed).toBe(false);
    expect(sunset.registration.replayed).toBe(false);
    expect(store.getFact(temporalObjectKey(gipSunsetObjectId(INSTRUMENT_A)))).toMatchObject({
      owner: "temporal_kernel",
      provenance: { group_id: sunset.registration.receipt.group_id },
      value: { next_boundary: { boundary_id: gipSunsetBoundaryId(INSTRUMENT_A), at: SUNSET_AT } },
    });
    const active = gip.governanceInstrument(INSTRUMENT_A)!;
    expect(active).toMatchObject({
      fact: {
        owner: "gip",
        key: instrumentKey,
        version: 1,
        provenance: { group_id: sunset.instrument.receipt.group_id },
      },
      value: { lifecycle_status: "active" },
    });
    expect(active.value).toEqual(instrument);
    const otherInstrument = structuredClone(gip.governanceInstrument(INSTRUMENT_B));
    expect(otherInstrument).toMatchObject({
      fact: { version: 1 },
      value: { lifecycle_status: "active" },
    });

    // These authored fixtures exercise the owner's admission and reads using the exact GIP keys.
    const recognition = {
      ...diplomacyPublication(1),
      recognition: externalRecognition(RECOGNITION_A, { dependency_refs: [instrumentKey] }),
    };
    const dispute = {
      ...diplomacyPublication(2),
      dispute: externalizedClaimDispute(DISPUTE_A, { dependency_refs: [instrumentKey] }),
    };
    const baseline = {
      ...diplomacyPublication(3),
      recognition: externalRecognition(RECOGNITION_B),
    };
    const unrelated = {
      ...diplomacyPublication(4),
      dispute: externalizedClaimDispute(DISPUTE_B, { dependency_refs: [otherKey] }),
    };
    const records = [
      {
        key: diplomacyRecognitionKey(RECOGNITION_A),
        dependency: instrumentKey,
        publication: recognition,
        value: recognition.recognition,
        publish: (d: DiplomacyAdapter) => d.establishExternalRecognition(recognition),
        read: (d: DiplomacyAdapter) => d.externalRecognition(RECOGNITION_A),
      },
      {
        key: diplomacyDisputeKey(DISPUTE_A),
        dependency: instrumentKey,
        publication: dispute,
        value: dispute.dispute,
        publish: (d: DiplomacyAdapter) => d.establishExternalizedClaimDispute(dispute),
        read: (d: DiplomacyAdapter) => d.externalizedClaimDispute(DISPUTE_A),
      },
      {
        key: diplomacyRecognitionKey(RECOGNITION_B),
        dependency: null,
        publication: baseline,
        value: baseline.recognition,
        publish: (d: DiplomacyAdapter) => d.establishExternalRecognition(baseline),
        read: (d: DiplomacyAdapter) => d.externalRecognition(RECOGNITION_B),
      },
      {
        key: diplomacyDisputeKey(DISPUTE_B),
        dependency: otherKey,
        publication: unrelated,
        value: unrelated.dispute,
        publish: (d: DiplomacyAdapter) => d.establishExternalizedClaimDispute(unrelated),
        read: (d: DiplomacyAdapter) => d.externalizedClaimDispute(DISPUTE_B),
      },
    ];
    const diplomacy = new DiplomacyAdapter(store);
    const originals: ((typeof records)[number] & {
      fact: OwnerFact;
      group: CommitGroup;
      receipt: CommitReceipt;
    })[] = [];
    for (const record of records) {
      const { group_id, intent_id } = record.publication;
      const { replayed, receipt } = await must(record.publish(diplomacy));
      expect(replayed).toBe(false);
      const prerequisite = record.dependency ? store.getFact(record.dependency)! : null;
      const group = store.committedGroup(intent_id)!;
      expect(group).toMatchObject({
        group_id,
        intent_id,
        owner: "diplomacy",
        reads: prerequisite ? [{ key: prerequisite.key, version: 1 }] : [],
        depends_on: prerequisite ? [prerequisite.provenance.group_id] : [],
        writes: [{ key: record.key, expected_version: 0, value: record.value }],
      });
      expect(receipt).toMatchObject({ outcome: "COMMITTED", group_id, intent_id });
      expect(store.lookupReceipt(intent_id)).toEqual(receipt);
      const fact = store.getFact(record.key)!;
      expect(fact).toMatchObject({
        owner: "diplomacy",
        version: 1,
        provenance: { group_id, intent_id },
      });
      originals.push({ ...record, ...structuredClone({ fact, group, receipt }) });
    }
    const originalFacts = structuredClone(diplomacyFacts({ campaign }));

    const expectDiplomacy = (currentCampaign: CanonicalCampaign, expired: boolean) => {
      const before = currentCampaign.store.head();
      for (const record of originals) {
        const spy = spyStore(currentCampaign.store);
        const invalidated = expired && record.dependency === instrumentKey ? [instrumentKey] : [];
        expect(record.read(new DiplomacyAdapter(spy.store)), record.key).toEqual({
          fact: record.fact,
          value: record.value,
          dependencies: { current: invalidated.length === 0, invalidated },
        });
        expect(spy.getFacts).toEqual(
          record.dependency ? [record.key, record.dependency] : [record.key],
        );
        expect(spy.listCalls()).toBe(0);
        expect(spy.commits).toEqual([]);
        expect(currentCampaign.store.committedGroup(record.publication.intent_id)).toEqual(
          record.group,
        );
        expect(currentCampaign.store.lookupReceipt(record.publication.intent_id)).toEqual(
          record.receipt,
        );
      }
      expect(diplomacyFacts({ campaign: currentCampaign })).toEqual(originalFacts);
      expect(currentCampaign.store.head()).toEqual(before);
    };

    const expectOriginalRetries = async (currentCampaign: CanonicalCampaign) => {
      const before = currentCampaign.store.head();
      const adapter = new DiplomacyAdapter(currentCampaign.store);
      for (const record of originals.filter((r) => r.dependency === instrumentKey)) {
        expect(await must(record.publish(adapter)), record.key).toEqual({
          replayed: true,
          receipt: record.receipt,
        });
      }
      expect(currentCampaign.store.head()).toEqual(before);
    };

    expectDiplomacy(campaign, false);
    const early = await must(coordinator.advance(advanceTo("civic-2a-before-sunset", SUNSET_MID)));
    expect(early.transaction.outcome.actual_stop).toEqual(SUNSET_MID);
    expect(early.transaction.stages).toEqual([]);
    expect(gip.governanceInstrument(INSTRUMENT_A)).toEqual(active);
    expectDiplomacy(campaign, false);

    const { transaction } = await must(
      coordinator.advance(advanceTo("civic-2a-sunset", SUNSET_AT)),
    );
    expect(transaction.outcome.actual_stop).toEqual(SUNSET_AT);
    expect(transaction.boundaries_crossed).toEqual([
      {
        object_id: gipSunsetObjectId(INSTRUMENT_A),
        boundary_id: gipSunsetBoundaryId(INSTRUMENT_A),
        at: SUNSET_AT,
      },
    ]);
    const stage = gipSunsetStage(INSTRUMENT_A);
    expect(transaction.stages.map(({ stage, writes }) => ({ stage, writes }))).toEqual([
      { stage, writes: [{ key: instrumentKey, version: 2 }] },
    ]);
    const expired = gip.governanceInstrument(INSTRUMENT_A)!;
    expect(expired.fact).toMatchObject({
      owner: "gip",
      key: instrumentKey,
      version: 2,
      provenance: { group_id: stageGroupId(stage), cause: "transaction:civic-2a-sunset" },
    });
    expect(expired.value).toEqual({ ...instrument, lifecycle_status: "expired" });
    expect(gip.governanceInstrument(INSTRUMENT_B)).toEqual(otherInstrument);
    expectDiplomacy(campaign, true);
    await expectOriginalRetries(campaign);
    expectDiplomacy(campaign, true);
    const settledHead = store.head();
    await campaign.close();

    const reopened = wireSunset(await must(CanonicalCampaign.open(dir, { audit: true })));
    expect(reopened.campaign.store.head()).toEqual(settledHead);
    expect(reopened.gip.governanceInstrument(INSTRUMENT_A)).toEqual(expired);
    expectDiplomacy(reopened.campaign, true);
    await expectOriginalRetries(reopened.campaign);
    expectDiplomacy(reopened.campaign, true);
    expect(reopened.campaign.verify()).toEqual([]);
    await reopened.campaign.close();
  });

  it("refuses missing and invalid dependency keys without committing either conclusion", async () => {
    const { campaign, gip } = await seededSunsetCampaign(tempDir());
    await establishSunset({ gip });
    const { store } = campaign;
    const diplomacy = new DiplomacyAdapter(store);
    const before = store.head();
    const recognitionPublication = diplomacyPublication(1);
    const disputePublication = diplomacyPublication(2);
    for (const [key, error] of [
      [gipInstrumentKey(INSTRUMENT_B), "PREREQUISITE_MISSING"],
      ["", "INPUT_INVALID"],
    ] as const) {
      expect(
        await codeOf(
          diplomacy.establishExternalRecognition({
            ...recognitionPublication,
            recognition: externalRecognition(RECOGNITION_A, { dependency_refs: [key] }),
          }),
        ),
      ).toBe(error);
      expect(
        await codeOf(
          diplomacy.establishExternalizedClaimDispute({
            ...disputePublication,
            dispute: externalizedClaimDispute(DISPUTE_A, { dependency_refs: [key] }),
          }),
        ),
      ).toBe(error);
    }
    expect(diplomacyFacts({ campaign })).toEqual([]);
    for (const { intent_id } of [recognitionPublication, disputePublication]) {
      expect(store.committedGroup(intent_id)).toBeNull();
      expect(store.lookupReceipt(intent_id)).toBeNull();
    }
    expect(store.head()).toEqual(before);
    await campaign.close();
  });
});
