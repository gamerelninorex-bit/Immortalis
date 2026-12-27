import { ARRIVE_LOOK_1_CHECKPOINT_SUFFIX } from "../support/arrive-look-1-scoped-deltas.ts";
import { FORCE_1A_CHECKPOINT_SEGMENT } from "../support/force-1a-scoped-deltas.ts";
import { FORCE_2A_CHECKPOINT_SEGMENT } from "../support/force-2a-scoped-deltas.ts";
import { FORCE_2B_CHECKPOINT_SEGMENT } from "../support/force-2b-scoped-deltas.ts";
import { FORCE_2C_CHECKPOINT_SEGMENT } from "../support/force-2c-scoped-deltas.ts";
import { OFFICE_1_CHECKPOINT_SEGMENT } from "../support/office-1-scoped-deltas.ts";
import { OFFICE_2A_CHECKPOINT_SEGMENT } from "../support/office-2a-scoped-deltas.ts";
import { r1CheckpointId } from "../support/t-act2-r1-scoped-deltas.ts";
import { T_ACT2_A3_A2_CHECKPOINT_SEGMENT } from "../support/t-act2-a3-a2-scoped-deltas.ts";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { canonicalJson, TEMPORAL_STATE_KEY, type CommitGroup } from "@immortalis/contracts";
import {
  CampaignCore,
  CanonicalCampaign,
  canonicalAdmission,
  createFileCampaign,
  nodeFs,
  openFileCampaign,
  sha256Canonical,
  type FileCampaignStore,
  type WriteAdmission,
} from "@immortalis/engine";
import { group, write, TEST_OWNERS, fixtureLocus, publication } from "@immortalis/testkit";
import {
  copyPackage,
  foreignGroup,
  forgeAppend,
  journalOf,
  lifecycle,
  manifestOf,
  openCounting,
  reopen,
  seededRig,
  must,
  tempDir,
  FIXTURE_ADMISSION,
  SYNTH_EXTENSION,
} from "./b2-support.ts";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  WORKSHOP_G0_FIXTURE_BASE,
  workshopCandidates,
  workshopCurrentGeneration,
  workshopEconomyForwardGeneration,
  selectWorkshopGeneration,
} from "../../packages/engine/src/owners/workshop/generation.ts";
import { WORKSHOP_CHARTER_RULE } from "../../packages/engine/src/owners/workshop/source.ts";
import {
  B3_ECONOMY_FORWARD_HISTORY_SEGMENT,
  IF6B_POLICY,
} from "../../packages/engine/src/temporal/if6b-stage.ts";
import { E_OWNER_V2_CHECKPOINT_SEGMENT } from "../support/e-o2-scoped-deltas.ts";

const lockMessage = "reserved condition enrollment surface";
const base = "health-guard-g4";
const verifierSegment = "+HEALTH-1A-1-G-CHECKPOINT-V1";
// P5 S0, S1 and S2, then the T-ACT2 A3→A2 combined V1 history verifier, then FORCE-1a and FORCE-2a, append their own additive checkpoint-only segments after G's, in slice order; the pre-G policy these tests rewrite to carries none
const possessionSegment = "+P5-S0-INERT-POSSESSION-V1";
const releaseSegment = "+P5-S1-INERT-RELEASE-V1";
const occupancySegment = "+P5-S2-INERT-OCCUPANCY-V1";
const laterSegments =
  verifierSegment +
  possessionSegment +
  releaseSegment +
  occupancySegment +
  T_ACT2_A3_A2_CHECKPOINT_SEGMENT +
  FORCE_1A_CHECKPOINT_SEGMENT +
  E_OWNER_V2_CHECKPOINT_SEGMENT +
  FORCE_2A_CHECKPOINT_SEGMENT +
  FORCE_2B_CHECKPOINT_SEGMENT +
  OFFICE_1_CHECKPOINT_SEGMENT +
  FORCE_2C_CHECKPOINT_SEGMENT +
  OFFICE_2A_CHECKPOINT_SEGMENT +
  ARRIVE_LOOK_1_CHECKPOINT_SUFFIX;
const reserved = [
  ["health/actor/pc bad/hearing/condition/condition", false],
  ["world/w/locus/l/acoustic-emission/a", { emission_class_id: null }],
  ["world/w/locus/l", { emission_class_id: null, exposure_condition_profile_v1: null }],
] as const;

function writeAsExtension(n: number, key: string, value: CommitGroup["writes"][number]["value"]) {
  const g = foreignGroup(n, key);
  return { ...g, writes: g.writes.map((w) => ({ ...w, value })) };
}

describe("R4-G0 / B-1: shared reservation on real inputs and replay", () => {
  it.each(reserved)(
    "refuses %s before canonical and live extension admission",
    async (key, value) => {
      const rig = await seededRig(tempDir());
      const { store, dir } = rig;
      const committed = store.head();
      const facts = store.listFacts();
      const bytes = ["manifest.json", "journal.jsonl"].map((f) => readFileSync(join(dir, f)));
      const attempt = writeAsExtension(3000, key, value);
      expect(await store.commit(attempt)).toMatchObject({
        ok: false,
        error: { message: lockMessage },
      });
      const { owner, facet } = fixtureLocusOwner();
      expect(
        await store.commit({
          ...attempt,
          owner,
          facet,
          writes: attempt.writes.map((w) => ({ ...w, owner, facet })),
        }),
      ).toMatchObject({
        ok: false,
        error: { message: lockMessage },
      });
      expect(store.head()).toEqual(committed);
      expect(store.listFacts()).toEqual(facts);
      expect(store.lookupReceipt(attempt.intent_id)).toBeNull();
      expect(store.committedGroupById!(attempt.group_id)).toBeNull();
      expect(["manifest.json", "journal.jsonl"].map((f) => readFileSync(join(dir, f)))).toEqual(
        bytes,
      );
      await rig.campaign.close();
      const reopened = await must(reopen(dir));
      expect(await reopened.store.commit(attempt)).toMatchObject({
        ok: false,
        error: { message: lockMessage },
      });
      expect(reopened.store.head()).toEqual(committed);
      await reopened.close();
    },
  );

  it.each(reserved)("refuses persisted extension history at %s", async (key, value) => {
    const rig = await seededRig(tempDir());
    await rig.campaign.close();
    const forged = copyPackage(rig.dir);
    forgeAppend(forged, [writeAsExtension(3000, key, value)]);
    const reopened = await reopen(forged);
    if (reopened.ok) await reopened.value.close();
    expect(reopened).toMatchObject({
      ok: false,
      error: { code: "REPLAY_MISMATCH", message: expect.stringContaining("KEY_NOT_ADMITTED") },
    });
  });

  it("also refuses an exact reserved address in a raw structural store", async () => {
    const store = await must(
      createFileCampaign(tempDir(), { campaignId: base, owners: TEST_OWNERS }),
    );
    const before = store.head();
    expect(await store.commit(group(base, 1, [write(reserved[0][0], null)]))).toMatchObject({
      ok: false,
      error: { message: lockMessage },
    });
    expect(store.head()).toEqual(before);
    await store.close();
  });

  it("retains the normal World-State path", async () => {
    const rig = await seededRig(tempDir());
    const locus = fixtureLocus();
    expect(
      rig.store.getFact(`world/${locus.world.entity_id}/locus/${locus.locus_id}`)?.value,
    ).not.toHaveProperty("exposure_condition_profile_v1");
    const normal = await rig.campaign.establishLocus({
      ...publication(31),
      locus: fixtureLocus({ locus_id: "health-guard-control" }),
    });
    expect(normal.ok).toBe(true);
    await rig.campaign.close();
  });
});

const fixtureLocusOwner = () => ({ owner: "world_state", facet: "world_locus" });

it("R4-G1 carries the actual receipt and validated checked cut before the legacy marker is set", async () => {
  const dir = tempDir();
  const seen: unknown[] = [];
  const start: unknown[] = [];
  let liveStore: FileCampaignStore | undefined;
  const admission: WriteAdmission = {
    ...canonicalAdmission,
    check: () => null,
    verifyHistorical: () => null,
    initializeView(_state, _checked, view) {
      start.push(view?.prefix);
    },
    committedView(before, after, g, view) {
      if (liveStore) expect(liveStore.ruleCheckedGroupIds!().has(g.group_id)).toBe(false);
      seen.push({
        before: before.revision,
        after: after.revision,
        checkedRevision: view?.prestate.facts.get("g4/read")?.version,
        predecessor: view?.priorGroup("group-1")?.receipt.group_id,
        receipt: view?.receipt,
        group: view?.group,
        policy: view?.policy.historyVerificationId,
        previous: view?.previous.headSha256,
        accepted: view?.accepted.headSha256,
      });
      expect(view?.priorGroup(g.group_id)).toBeUndefined();
    },
  };
  const options = { owners: TEST_OWNERS, admission };
  const store = await must(createFileCampaign(dir, { ...options, campaignId: base }));
  liveStore = store;
  const first = group(base, 1, [write("g4/read", 1)]);
  const second = group(base, 2, [write("g4/result", 2)], {
    reads: [{ key: "g4/read", version: 1 }],
    depends_on: [first.group_id],
  });
  await must(store.commit(first));
  const { receipt } = await must(store.commit(second));
  const [a, b] = journalOf(dir);
  const live = seen.slice();
  expect(live.at(-1)).toEqual({
    before: 1,
    after: 2,
    checkedRevision: 1,
    predecessor: first.group_id,
    receipt,
    group: second,
    policy: canonicalAdmission.historyVerificationId,
    previous: a!.entry_sha256,
    accepted: b!.entry_sha256,
  });
  expect(start[0]).toMatchObject({ campaignId: base, revision: 0, headSha256: a!.prev_sha256 });
  await store.close();
  liveStore = undefined;
  seen.length = 0;
  const replayed = await must(openFileCampaign(dir, { ...options, audit: true }));
  expect(seen).toEqual(live);
  expect(replayed.head().journal_head_sha256).toBe(b!.entry_sha256);
  await replayed.close();
});

function rewriteCheckpoint(dir: string, change: (checkpoint: Record<string, unknown>) => void) {
  const m = manifestOf(dir);
  change(m.head.checkpoint);
  const { self_sha256: old, ...body } = m;
  void old;
  writeFileSync(
    join(dir, "manifest.json"),
    canonicalJson({ ...body, self_sha256: sha256Canonical(body) }),
  );
}

it("R4-G3 upgrades an earlier policy, then reuses its matched seed and strictly rebuilds an invalid one", async () => {
  const rig = await seededRig(tempDir());
  for (let n = rig.store.head().revision; n < 129; n++)
    await must(rig.store.commit(foreignGroup(n + 4000)));
  const head = rig.store.head();
  const facts = rig.store.listFacts();
  await rig.campaign.close();
  expect(FIXTURE_ADMISSION.checkpointVerifierId).toBe(
    FIXTURE_ADMISSION.historyVerificationId +
      "+ACT-1A.1-V1@2026-11-29T09:21:47.349Z+TIMBER-QUALIFICATION-V1+ACT-1A.1-CLOSED-LOCK-PAIR-V1+ACT-1A.1-CLOSED-LOCK-THIRD-CIVIC-P0-V1" +
      laterSegments,
  );
  rewriteCheckpoint(rig.dir, (cp) => {
    cp.verification_policy = String(cp.verification_policy).replace(laterSegments, "");
    delete cp.health_guard_seed;
  });
  const auditDir = copyPackage(rig.dir);
  const audit = await openCounting(auditDir, FIXTURE_ADMISSION, { audit: true });
  const audited = mustResult(audit.opened);
  expect(audit.calls()).toBe(head.revision);
  expect(audited.head()).toEqual(head);
  expect(audited.listFacts()).toEqual(facts);
  await audited.close();
  expect(manifestOf(auditDir).head.checkpoint.revision).toBe(head.revision);
  expect(manifestOf(auditDir).head.checkpoint.verification_policy).toBe(
    r1CheckpointId(FIXTURE_ADMISSION.checkpointVerifierId!),
  );
  const upgrade = await openCounting(rig.dir);
  const upgraded = mustResult(upgrade.opened);
  expect(upgrade.calls()).toBe(head.revision);
  expect(upgraded.head()).toEqual(head);
  expect(upgraded.listFacts()).toEqual(facts);
  await upgraded.close();
  expect(manifestOf(rig.dir).head.checkpoint.health_guard_seed).toMatch(/^[0-9a-f]{64}$/);
  const initialized: unknown[] = [];
  const warm = await openCounting(rig.dir, {
    ...FIXTURE_ADMISSION,
    initializeView(state, checked, view) {
      FIXTURE_ADMISSION.initializeView?.(state, checked, view);
      initialized.push(view);
    },
  });
  expect(warm.calls()).toBe(0);
  expect(mustResult(warm.opened).head()).toEqual(head);
  const last = journalOf(rig.dir).at(-1)!;
  expect(initialized).toEqual([
    expect.objectContaining({
      verifiedCheckpoint: true,
      checkpointVerifierId: r1CheckpointId(FIXTURE_ADMISSION.checkpointVerifierId!),
      prefix: {
        campaignId: head.campaign_id,
        revision: head.revision,
        headSha256: head.journal_head_sha256,
      },
      lastAccepted: { group: last.group, receipt: last.receipt },
    }),
  ]);
  await mustResult(warm.opened).close();
  rewriteCheckpoint(rig.dir, (cp) => {
    cp.health_guard_seed = "f".repeat(64);
  });
  const stale = await openCounting(rig.dir);
  const rebuilt = mustResult(stale.opened);
  expect(stale.calls()).toBe(head.revision);
  expect(rebuilt.head()).toEqual(head);
  expect(rebuilt.listFacts()).toEqual(facts);
  await rebuilt.close();
});

it.each([128, 129])(
  "R4-G3 refuses a successor at revision %i that fails its preparing open before replacing the old checkpoint",
  async (revision) => {
    const rig = await seededRig(tempDir());
    for (let n = rig.store.head().revision; n < revision; n++)
      await must(rig.store.commit(foreignGroup(n + 6000)));
    const head = rig.store.head();
    await rig.campaign.close();
    rewriteCheckpoint(rig.dir, (cp) => {
      cp.verification_policy = String(cp.verification_policy).replace(laterSegments, "");
      delete cp.health_guard_seed;
    });
    const manifestPath = join(rig.dir, "manifest.json");
    const snapshotPath = join(rig.dir, manifestOf(rig.dir).head.state_file);
    const successorPath = join(rig.dir, `state.${String(head.revision).padStart(10, "0")}.json`);
    const oldManifest = readFileSync(manifestPath);
    // Valid JSON whose bytes would change if the upgrade rewrote the published snapshot in place.
    const oldSnapshot = Buffer.concat([readFileSync(snapshotPath), Buffer.from("\n")]);
    writeFileSync(snapshotPath, oldSnapshot);
    let lookups = 0;

    const opened = await CanonicalCampaign.open(rig.dir, {
      audit: true,
      extension: SYNTH_EXTENSION,
      testkitFixtureAdmission: FIXTURE_ADMISSION,
      fs: {
        ...nodeFs,
        // The byte read-back alone can succeed. The successor's own open must also find the snapshot.
        fileSize: (path, options) =>
          path === successorPath && ++lookups > (successorPath === snapshotPath ? 1 : 0)
            ? Promise.resolve(null)
            : nodeFs.fileSize(path, options),
      },
    });
    if (opened.ok) await opened.value.close();
    expect(readFileSync(manifestPath).equals(oldManifest)).toBe(true);
    expect(readFileSync(snapshotPath).equals(oldSnapshot)).toBe(true);
    expect(opened).toMatchObject({ ok: false, error: { code: "MISSING_STATE" } });
    const retried = await must(reopen(rig.dir));
    expect(retried.store.head()).toEqual(head);
    await retried.close();
  },
);

it("R4-G2 preserves inert detached-core progress and holds an unseeded evidence reader", async () => {
  const dir = tempDir();
  const store = await must(createFileCampaign(dir, { campaignId: base, owners: TEST_OWNERS }));
  await must(store.commit(group(base, 1, [write("g4/before", 1)])));
  const head = store.head();
  const params = {
    campaignId: base,
    specLockSha256: head.spec_identity.spec_lock_sha256,
    owners: TEST_OWNERS,
    state: store.canonicalState(),
    headSha256: head.journal_head_sha256,
  };
  const progress = group(base, 2, [
    write(TEMPORAL_STATE_KEY, {
      canonical_time: { unit: "test", value: 1 },
      last_transaction: null,
      continuation: null,
    }),
  ]);
  await must(store.commit(progress));
  const entry = journalOf(dir).at(-1)!;
  await store.close();

  const detached = new CampaignCore(params);
  expect(detached.healthProjection).toBeNull();
  expect(detached.prepare(progress)).toMatchObject({ ok: true });
  expect(detached.replay(entry)).toEqual({ ok: true, value: undefined });
  const evidenceReader = new CampaignCore({
    ...params,
    admission: {
      check: () => null,
      healthGuardEvidence: () => undefined,
    },
  });
  expect(evidenceReader.healthProjection).toBeNull();
  expect(evidenceReader.prepare(progress)).toMatchObject({
    ok: false,
    error: { code: "PREREQUISITE_MISSING" },
  });
  expect(evidenceReader.replay(entry)).toMatchObject({
    ok: false,
    error: { code: "REPLAY_MISMATCH" },
  });
});

it("R4-G3 still strictly replays a matched ACTIVE wait checkpoint", async () => {
  const rig = await seededRig(tempDir());
  for (let n = rig.store.head().revision; n < 126; n++)
    await must(rig.store.commit(foreignGroup(n + 5000)));
  await lifecycle(rig, "open");
  const head = rig.store.head();
  await rig.campaign.close();
  expect(manifestOf(rig.dir).head.checkpoint.revision).toBe(128);
  const checked = await openCounting(rig.dir);
  const reopened = mustResult(checked.opened);
  expect(checked.calls()).toBe(128);
  expect(reopened.head()).toEqual(head);
  await reopened.close();
});

function mustResult<T>(result: { ok: true; value: T } | { ok: false; error: unknown }): T {
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

it("R4-G3 rotates the catalogue and resolves both original Workshop pairs by their retained recipe", () => {
  const previous = "1e4e1913b51cf7a24796c9489717784f151712f67d9b83a2b0fae748f8b1b18f";
  expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).not.toBe(previous);
  const inputs = {
    base: WORKSHOP_G0_FIXTURE_BASE,
    profileSha256: "1".repeat(64),
    laneX: { economyDraft: true, choiceSha256: "2".repeat(64) },
    noticeVerificationId: "proof",
  };
  for (const generation of [
    workshopCurrentGeneration(IF6B_POLICY),
    workshopEconomyForwardGeneration(IF6B_POLICY, B3_ECONOMY_FORWARD_HISTORY_SEGMENT),
  ]) {
    const candidates = workshopCandidates(inputs, generation);
    const recorded = {
      source_rule_ref: WORKSHOP_CHARTER_RULE,
      history_verification_id: generation.identity(inputs),
      catalogue_sha256: previous,
    };
    const selected = selectWorkshopGeneration(candidates, recorded, WORKSHOP_CHARTER_RULE);
    expect(selected?.binding).toEqual({
      historyId: generation.identity(inputs),
      catalogueSha256: previous,
    });
    expect(selected).not.toBe(candidates[0]);
    expect(selected?.economyClass).toBe(generation.economyClass);
    expect(
      selectWorkshopGeneration(
        candidates,
        { ...recorded, history_verification_id: "altered" },
        WORKSHOP_CHARTER_RULE,
      ),
    ).toBeUndefined();
  }
});
