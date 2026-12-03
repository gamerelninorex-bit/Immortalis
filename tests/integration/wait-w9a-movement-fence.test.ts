/* eslint-disable @typescript-eslint/no-explicit-any -- the harness reads raw groups, facts and error details */
// F-014B WAIT-4 / ACT-2 W9a — the existing W2 protected-wait fence against an otherwise lawful post-handover PC movement commitment, at both
// the native owner operation (`commitPcVoluntaryMovement`) and the raw canonical store boundary. SCRIPTED TESTKIT MECHANISM ONLY (T1).
//
// Test-only, existing law: nothing here adds a rule, a writer or an authority. What is real: the production commit core, the canonical
// owners (the existing-actor handover, PR #41 stationary custody, the PC-owned commitment, Logistics, World-State), the real GM-wait custody
// API (marker, separate OPEN, own seal) and the real file package. What is a labelled double: the origin proof and the GM-wait preparation
// (a synthetic extension-owner fact), and the TESTKIT-ONLY fixture admission whose distinct history identity keeps these journals from ever
// being mistaken for real evidence. No original-PC travel, no D1 lowering, no arbitrary player move DURING a wait is admitted: every
// movement refusal below is the fence doing its job.
//
// Design rule: every negative is ONE change from an accepted control (the same group is accepted when no wait is ACTIVE), and every refusal
// is asserted to change nothing.
import { describe, expect, it } from "vitest";
import {
  PLAYER_CHOICE_AUTHORITY,
  TEMPORAL_STATE_KEY,
  logisticsTransferKey,
  pcMovementCommitmentKey,
  pcMovementRequestKey,
  worldEntityTransitionKey,
  type CommitGroup,
} from "@immortalis/contracts";
import { deriveGmWaitFence } from "@immortalis/engine";
import { DEST_LOCUS_ID, FIXTURE_LOCUS_ID } from "@immortalis/testkit";
import { copyPackage, forgeAppend, journalOf, markerInput, must, tempDir } from "./b2-support.ts";
import { openW9a, reopenW9a, w9aCampaign, type W9aSeeded } from "../support/wait-w9a-movement.ts";
import {
  PC,
  W,
  authorityCensus,
  commitMove,
  movementSummary,
  rawCommitment,
  rawRequest,
  requestMove,
  snapshotFacts,
} from "../support/pc-movement.ts";

const COMMITMENT = pcMovementCommitmentKey(PC);
const REQUEST = pcMovementRequestKey(PC);
const ACTIVE_FOREIGN = "GM_WAIT_ACTIVE_FOREIGN";

/** Marker + the separate OPEN, both through the existing custody API. The wait is ACTIVE afterwards. */
async function openWait(s: W9aSeeded): Promise<{ x: string }> {
  const m = await must(s.custody.publishMarker(markerInput(s.rig)));
  expect(s.custody.status(PC), "a marker alone is not an ACTIVE wait").toEqual({ state: "MARKED" });
  await must(s.custody.open(s.rig.proof));
  expect(s.custody.status(PC)).toEqual({ state: "ACTIVE" });
  return { x: m.x };
}

const activeOf = (s: W9aSeeded) => deriveGmWaitFence(s.campaign.store.canonicalState!()).active;
const clockOf = (s: W9aSeeded) => s.campaign.store.getFact(TEMPORAL_STATE_KEY)!;

/** No movement owner effect of any kind: no commitment, no request, no transfer, no destination, the PC still stationary. */
const noMovementEffect = (s: W9aSeeded) => {
  const store = s.campaign.store;
  expect(store.getFact(COMMITMENT), "no movement commitment").toBeUndefined();
  expect(store.getFact(REQUEST), "no movement request").toBeUndefined();
  expect(store.getFact(logisticsTransferKey(W, PC)), "no Logistics transfer").toBeUndefined();
  expect(
    store.getFact(worldEntityTransitionKey(W, PC)),
    "no destination transition",
  ).toBeUndefined();
  expect(authorityCensus(s)).toMatchObject({
    stationary: 1,
    logistics: 0,
    destination: 0,
    total: 1,
  });
};

/** Presents `attempt` and asserts it is refused by W2 and by nothing else, changing nothing the journal, facts, receipts or clock hold. */
async function refusedByFence(
  s: W9aSeeded,
  attempt: () => Promise<{ ok: boolean; error?: any }>,
  intentId: string,
): Promise<{ code: string; reason: string; message: string }> {
  const before = movementSummary(s);
  const clock = clockOf(s);
  const r = await attempt();
  expect(r.ok, "the attempt must be refused").toBe(false);
  const error = r.error!;
  expect(movementSummary(s), "a refusal changes no journal revision/head, fact or receipt").toEqual(
    before,
  );
  expect(s.campaign.store.lookupReceipt(intentId), "no receipt for the refused intent").toBeNull();
  expect(clockOf(s), "no clock effect").toEqual(clock);
  return { code: error.code, reason: error.details?.reason, message: error.message };
}

describe("W9a — the W2 fence protects an ACTIVE wait from a lawful post-handover PC movement commitment", () => {
  it("[control] the SAME otherwise-lawful commitment is accepted when no wait is ACTIVE: native on one campaign, the equivalent raw group on an independent one", async () => {
    const native = await w9aCampaign();
    const raw = await w9aCampaign();
    // both start from the same lawful post-handover world: PC bound, custody established, a same-world destination distinct from the stationary locus
    expect(DEST_LOCUS_ID).not.toBe(FIXTURE_LOCUS_ID);
    for (const s of [native, raw]) {
      expect(activeOf(s)).toBeNull();
      expect(s.custody.status(PC)).toEqual({ state: "NONE" });
      noMovementEffect(s);
    }
    const g = rawCommitment(raw, 1);
    expect(
      g.authority.role,
      "the raw group carries the existing canonical write authority",
    ).toBeDefined();

    const factsBefore = snapshotFacts(native);
    const n = await commitMove(native, 1);
    expect(n.ok, JSON.stringify((n as any).error)).toBe(true);
    const r = await raw.campaign.store.commit(g);
    expect(r.ok, JSON.stringify((r as any).error)).toBe(true);

    // exactly the commitment-of-record changed on the native path
    const changed = [...native.campaign.store.listFacts()].filter(
      (f) => JSON.stringify(factsBefore.get(f.key)) !== JSON.stringify(f),
    );
    expect(changed.map((f) => f.key)).toEqual([COMMITMENT]);
    // the raw group is mechanically the group the owner builds: the two committed records agree on every owner-visible value
    const nv = native.campaign.store.getFact(COMMITMENT)!.value as any;
    const rv = raw.campaign.store.getFact(COMMITMENT)!.value as any;
    expect(rv).toEqual(nv);
    expect(nv.pc_id).toBe(PC);
    expect(
      nv.intent.destination.locus.fact_key,
      "the established same-world destination",
    ).toContain(DEST_LOCUS_ID);
    expect(nv.intent.destination.world.fact_key).toContain(W);
    expect(nv.authored_under, "an explicit player authority, never defaulted").toEqual({
      ...PLAYER_CHOICE_AUTHORITY,
    });
  });

  it("[W9a witness] on the same setup with a genuine marker + OPEN ACTIVE, the native commitment and a fresh equivalent raw group are BOTH refused by W2 and nothing moves; the same bytes are accepted on an independent inactive campaign", async () => {
    const active = await w9aCampaign();
    const control = await w9aCampaign();
    // the two setups are byte-identical before the wait, so the raw group built on one is the raw group built on the other
    const g = rawCommitment(active, 1);
    expect(g).toEqual(rawCommitment(control, 1));

    await openWait(active);
    expect(
      activeOf(active),
      "a genuine ACTIVE wait, derived from the committed journal",
    ).not.toBeNull();
    noMovementEffect(active);
    const fresh = rawCommitment(active, 1);
    expect(
      fresh,
      "the marker and OPEN write no key the commitment reads: the fresh raw group is the same group",
    ).toEqual(g);

    const nativeRefusal = await refusedByFence(active, () => commitMove(active, 1), "mv-intent-1");
    const rawRefusal = await refusedByFence(
      active,
      () => active.campaign.store.commit(fresh),
      fresh.intent_id,
    );
    // the actual owner error, reported as it is: the native operation surfaces the same store refusal the raw boundary gives
    expect(nativeRefusal).toEqual({
      code: "REFERENCE_INVALID",
      reason: ACTIVE_FOREIGN,
      message: "a GM wait is ACTIVE: only that transaction's own seal is published",
    });
    expect(rawRefusal).toEqual(nativeRefusal);
    noMovementEffect(active);
    expect(active.custody.status(PC), "the wait is still ACTIVE and undisturbed").toEqual({
      state: "ACTIVE",
    });

    // the causal contrast: that very group is lawful and accepted on the independent campaign where no wait is ACTIVE
    const accepted = await control.campaign.store.commit(g);
    expect(accepted.ok, JSON.stringify((accepted as any).error)).toBe(true);
    expect(control.campaign.store.getFact(COMMITMENT)).toBeDefined();
  });

  it("[sole blocker] on one campaign the very same raw group is refused while the wait is ACTIVE and accepted after the wait's own seal: nothing else ever blocked it", async () => {
    const s = await w9aCampaign();
    const { x } = await openWait(s);
    const g = rawCommitment(s, 1);
    expect((await refusedByFence(s, () => s.campaign.store.commit(g), g.intent_id)).reason).toBe(
      ACTIVE_FOREIGN,
    );
    await must(s.custody.sealOwn(x));
    expect(activeOf(s), "the interval is over").toBeNull();
    const r = await s.campaign.store.commit(g);
    expect(r.ok, JSON.stringify((r as any).error)).toBe(true);
    expect(s.campaign.store.getFact(COMMITMENT)).toBeDefined();
  });

  it("[receipts] an exact pre-OPEN accepted commitment replays byte-for-byte during the wait (no new effect); the same intent altered is refused by the per-intent guard; a novel PC-owned request is refused by W2, natively and raw", async () => {
    const s = await w9aCampaign();
    const first = await must(commitMove(s, 1)); // pre-wait: a lawful earlier independent group (a commitment and an OPEN do coexist)
    const original = s.campaign.store.lookupReceipt("mv-intent-1");
    expect(original).toEqual(first.receipt);
    await openWait(s);
    const before = movementSummary(s);

    // the identical, already-accepted group: the ORIGINAL receipt, nothing written
    const again = await commitMove(s, 1);
    expect(again.ok).toBe(true);
    if (again.ok) {
      expect(again.value.replayed).toBe(true);
      expect(again.value.receipt).toEqual(original);
    }
    const rawAgain = await s.campaign.store.commit(s.campaign.store.committedGroup("mv-intent-1")!);
    expect(rawAgain.ok && rawAgain.value.replayed).toBe(true);
    expect(movementSummary(s), "a replay is not another effect").toEqual(before);

    // the same intent with altered content: the per-intent guard (not W2) answers, and nothing changes
    const alteredResult = await commitMove(s, 1, { locus_id: "locus-fixture-other" });
    expect(alteredResult.ok).toBe(false);
    expect((alteredResult as any).error.code).toBe("INTENT_CONFLICT");
    expect(movementSummary(s)).toEqual(before);

    // a NOVEL consequential group (the PC-owned request that would follow) is a new operation: the fence refuses it at both boundaries
    const req = await refusedByFence(s, () => requestMove(s, 2), "mv-intent-2");
    expect(req.reason).toBe(ACTIVE_FOREIGN);
    const rawReq: CommitGroup = rawRequest(s, 2);
    expect(
      (await refusedByFence(s, () => s.campaign.store.commit(rawReq), rawReq.intent_id)).reason,
    ).toBe(ACTIVE_FOREIGN);
    // and a second novel commitment (distinct intent) is refused too; the fence precedes owner validation, so this is labelled the fence's own answer
    const second = await refusedByFence(s, () => commitMove(s, 2), "mv-intent-2");
    expect(second.reason).toBe(ACTIVE_FOREIGN);
  });

  it("[close/reopen] an ACTIVE disposable campaign survives close and reopen under the same fixture policy with identity, clock and owner history unchanged, and the refusals repeat", async () => {
    const dir = tempDir("w9a-");
    const s = await w9aCampaign(dir);
    await must(commitMove(s, 1));
    await openWait(s);
    const before = movementSummary(s);
    const clock = clockOf(s);
    await s.campaign.close();

    const r = await reopenW9a(dir);
    expect(r.custody.status(PC), "the interval survives the reopen").toEqual({ state: "ACTIVE" });
    expect(activeOf(r)).not.toBeNull();
    expect(
      movementSummary(r),
      "identity, revision/head, every fact and receipt are as left",
    ).toEqual(before);
    expect(clockOf(r)).toEqual(clock);
    expect(r.campaign.store.getFact(COMMITMENT), "owner history intact").toBeDefined();

    const fresh = rawCommitment(r, 3);
    expect((await refusedByFence(r, () => commitMove(r, 3), "mv-intent-3")).reason).toBe(
      ACTIVE_FOREIGN,
    );
    expect(
      (await refusedByFence(r, () => r.campaign.store.commit(fresh), fresh.intent_id)).reason,
    ).toBe(ACTIVE_FOREIGN);
    expect((await refusedByFence(r, () => requestMove(r, 2), "mv-intent-2")).reason).toBe(
      ACTIVE_FOREIGN,
    );
    // the exact accepted group still replays after the reopen, with its original receipt
    const replay = await commitMove(r, 1);
    expect(replay.ok && replay.value.replayed).toBe(true);
    await r.campaign.close();
  });

  it("[forged replay] a forged journal entry with a correct hash chain, receipt and state digest that appends the commitment INSIDE the ACTIVE interval is refused by the historical verifier at the actual prestate; the same forgery before the OPEN is lawful history", async () => {
    // inside the interval
    const aDir = tempDir("w9a-");
    const a = await w9aCampaign(aDir);
    await openWait(a);
    const forgedInside = rawCommitment(a, 1);
    await a.campaign.close();
    const insideDir = copyPackage(aDir);
    forgeAppend(insideDir, [forgedInside]);
    const refused = await openW9a(insideDir);
    expect(refused.ok, "the forged package must not open").toBe(false);
    if (!refused.ok) {
      expect(refused.error.code).toBe("REPLAY_MISMATCH");
      expect(refused.error.message).toMatch(/not a valid transition: REFERENCE_INVALID/);
    }

    // [control] the very same forgery appended while only a marker (no OPEN) stands is lawful history
    const bDir = tempDir("w9a-");
    const b = await w9aCampaign(bDir);
    await must(b.custody.publishMarker(markerInput(b.rig)));
    const forgedBefore = rawCommitment(b, 1);
    await b.campaign.close();
    const beforeDir = copyPackage(bDir);
    forgeAppend(beforeDir, [forgedBefore]);
    const opened = await openW9a(beforeDir);
    expect(opened.ok, JSON.stringify((opened as any).error)).toBe(true);
    if (opened.ok) {
      expect(opened.value.store.getFact(COMMITMENT)).toBeDefined();
      expect(journalOf(beforeDir).at(-1)!.group.writes[0]!.key).toBe(COMMITMENT);
      await opened.value.close();
    }
  });
});
