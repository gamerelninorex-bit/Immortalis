import { describe, expect, it } from "vitest";
import {
  TEMPORAL_STATE_KEY,
  temporalTransactionAuthorityKey,
  temporalTransactionKey,
  type CommitReceipt,
} from "@immortalis/contracts";
import { group, write } from "@immortalis/testkit";
import { emptyState, type AcceptedView } from "../../packages/engine/src/commit/campaign-core.ts";
import {
  emptyHealthProjection,
  foldHealthGuard,
  healthAdvanceHeld,
  healthCommitHeld,
  healthSeedDigest,
  healthWorkId,
  isReservedHealthWrite,
  type HealthWork,
} from "../../packages/engine/src/temporal/health-guard.ts";

const campaign = "pure-g4";
const at = (value: number) => ({ unit: "test-time", value });
const event = group(campaign, 1, [write("pure/event", "synthetic")]);
const work: HealthWork = {
  campaign,
  eventKey: event.writes[0]!.key,
  eventVersion: 1,
  eventGroup: event.group_id,
  actor: "actor",
  profileSha256: "a".repeat(64),
  condition: "pure-test-condition",
  at: at(20),
};
const state = emptyState(campaign);
const receiptOf = (g: typeof event, revision: number): CommitReceipt => ({
  outcome: "COMMITTED",
  campaign_id: g.campaign_id,
  group_id: g.group_id,
  intent_id: g.intent_id,
  revision,
  group_sha256: "1".repeat(64),
  state_sha256: "2".repeat(64),
  basis: { spec_lock_sha256: "3".repeat(64), rule: g.rule, authority: g.authority },
  invariants: [],
});
const eventReceipt = receiptOf(event, 1);
const admitted = group(campaign, 2, [write("pure/admission", true)]);
const admission = receiptOf(admitted, 2);
const enrolled = group(campaign, 3, [write("pure/registration", true)]);
const registration = receiptOf(enrolled, 3);
const cut = (revision: number) => ({
  campaignId: campaign,
  revision,
  headSha256: String(revision).repeat(64),
});
const view = (g: typeof event, receipt: CommitReceipt): AcceptedView => ({
  previous: cut(receipt.revision - 1),
  accepted: cut(receipt.revision),
  policy: {},
  prestate: state,
  group: g,
  receipt,
  priorGroup: (id) =>
    id === event.group_id
      ? { group: event, receipt: eventReceipt }
      : id === admitted.group_id
        ? { group: admitted, receipt: admission }
        : undefined,
});

describe("R4-G4 isolated condition predicates", () => {
  it("reserves three exact surfaces and leaves unrelated Workshop and class-free values lawful", () => {
    const key = "world/w/locus/l/acoustic-emission/a";
    expect(isReservedHealthWrite({ key, value: { emission_class_id: null } })).toBe(true);
    expect(isReservedHealthWrite({ key, value: Object.create({ emission_class_id: true }) })).toBe(
      false,
    );
    expect(isReservedHealthWrite({ key, value: { nested: { emission_class_id: true } } })).toBe(
      false,
    );
    expect(isReservedHealthWrite({ key: "health/actor/a/hearing/condition/b", value: null })).toBe(
      true,
    );
    for (const address of [
      "health/pc/a/hearing/condition/b",
      "world/w/opening-glassbell-exposure/a",
      "health/actor/a/hearing/condition/b/more",
    ])
      expect(
        isReservedHealthWrite({
          key: address,
          value: { emission_class_id: null, exposure_condition_profile_v1: null },
        }),
      ).toBe(false);
  });

  it("binds every work identity field, folds a positive exactly once, and requires both original receipts", () => {
    const id = healthWorkId(work);
    for (const variation of [
      { campaign: "other" },
      { eventKey: "pure/other" },
      { eventVersion: 2 },
      { eventGroup: "other" },
      { actor: "other" },
      { profileSha256: "b".repeat(64) },
      { condition: "other" },
    ])
      expect(healthWorkId({ ...work, ...variation })).not.toBe(id);
    const accepted = view(event, eventReceipt);
    const pending = foldHealthGuard(emptyHealthProjection, accepted, { positive: [work, work] });
    expect([...pending]).toEqual([[id, work]]);
    expect(
      foldHealthGuard(emptyHealthProjection, accepted, { positive: [{ ...work, eventVersion: 2 }] })
        .size,
    ).toBe(0);
    const closing = view(enrolled, registration);
    const closure = {
      admission: { workId: id, original: admission },
      registration: { workId: id, originalAdmission: admission, indexed: registration },
    };
    expect(foldHealthGuard(pending, closing, undefined)).toBe(pending);
    expect(
      foldHealthGuard(pending, closing, {
        closure: [{ ...closure, registration: { ...closure.registration, indexed: admission } }],
      }).size,
    ).toBe(1);
    expect(
      foldHealthGuard(pending, closing, {
        closure: [{ ...closure, admission: { ...closure.admission, original: eventReceipt } }],
      }).size,
    ).toBe(1);
    expect(
      foldHealthGuard(pending, { ...closing, priorGroup: () => undefined }, { closure: [closure] })
        .size,
    ).toBe(1);
    expect(foldHealthGuard(pending, closing, { closure: [closure] }).size).toBe(0);
  });

  it("holds an unbounded request and novel authority, state, seal and stages across E", () => {
    const pending = new Map([[healthWorkId(work), work]]);
    expect(healthAdvanceHeld(pending, at(20))).toBe(false);
    expect(healthAdvanceHeld(pending, at(21))).toBe(true);
    expect(healthAdvanceHeld(pending, null)).toBe(true);
    expect(healthAdvanceHeld(pending, { unit: "other", value: 19 })).toBe(true);
    expect(
      healthCommitHeld(
        pending,
        group(campaign, 1, [
          write(TEMPORAL_STATE_KEY, {
            canonical_time: at(21),
            last_transaction: "x",
            continuation: null,
          }),
        ]),
        state,
      ),
    ).toBe(true);
    for (const key of [
      temporalTransactionAuthorityKey("gm-wait:x"),
      temporalTransactionKey("gm-wait:x"),
      "temporal/gm-wait/marker/future",
    ])
      expect(healthCommitHeld(pending, group(campaign, 1, [write(key, {})]), state)).toBe(true);
    expect(
      healthCommitHeld(
        pending,
        { ...event, cause: "transaction:preplanned", group_id: "stage-group:x" },
        state,
      ),
    ).toBe(true);
    expect(healthCommitHeld(pending, event, state)).toBe(false);
    expect(
      healthCommitHeld(emptyHealthProjection, { ...event, cause: "transaction:preplanned" }, state),
    ).toBe(false);
  });

  it("binds seed to the exact campaign, revision, journal head, verifier and membership", () => {
    const pending = new Map([[healthWorkId(work), work]]);
    const digest = healthSeedDigest(campaign, 1, "head", "policy", pending);
    expect(healthSeedDigest(campaign, 1, "head", "policy", new Map(pending))).toBe(digest);
    for (const different of [
      healthSeedDigest("other", 1, "head", "policy", pending),
      healthSeedDigest(campaign, 2, "head", "policy", pending),
      healthSeedDigest(campaign, 1, "stale", "policy", pending),
      healthSeedDigest(campaign, 1, "head", "other", pending),
      healthSeedDigest(campaign, 1, "head", "policy", emptyHealthProjection),
    ])
      expect(different).not.toBe(digest);
  });
});
