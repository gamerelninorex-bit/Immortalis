import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { JournalEntrySchema, type CommitReceipt } from "@immortalis/contracts";
import { CanonicalCampaign, sha256Canonical } from "@immortalis/engine";
import { CULTURE_FIXTURE_EXTENSION, SYNTH_EXTENSION, SYNTH_OWNER } from "@immortalis/testkit";
import { WorkshopCharterSchema } from "../../packages/contracts/src/workshop-opening.ts";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { fixtureMsEconomyForwardAdmission } from "../../packages/engine/src/owners/admission.ts";
import {
  WORKSHOP_GENERATION_4A2B_DRAFT,
  WORKSHOP_GENERATION_4A2B_FORWARD,
  WORKSHOP_G0_FIXTURE_BASE,
  selectWorkshopGeneration,
  workshopCandidates,
  workshopCurrentGeneration,
  workshopEconomyForwardGeneration,
  type WorkshopPolicyBinding,
} from "../../packages/engine/src/owners/workshop/generation.ts";
import { advanceWorkshopWaitStage } from "../../packages/engine/src/owners/workshop/lane-x.ts";
import {
  B3_ECONOMY_FORWARD_HISTORY_SEGMENT,
  IF6B_POLICY,
} from "../../packages/engine/src/temporal/if6b-stage.ts";
import { signedWorkshopLaneX, type RetainedLaneXAuthorizations } from "../support/b3-lane-x.ts";
import { openWorkshop } from "../support/b3-opening.ts";
import { reopenCulture, seal, type CultureSeeded } from "../support/culture.ts";
import { deterministicFixtureKeys } from "../support/deterministic-keys.ts";
import { headKey, withoutCheckpoints } from "../support/f014b-original-policy.ts";
import { must } from "../support/temporal.ts";
import { copyDir } from "../support/tmp.ts";

const fixtures = "tests/fixtures/soc-1a-predecessor";
const baseCatalogue = "18bca062afb8b8c92fdf028069fec33111fc2bbbf6146bbc718739976b54683e";
const acceptedBase = process.env.SOC_1A_VERIFY_BASE === "1";
type Head = ReturnType<typeof headKey>;
type WorkshopMeta = {
  keyId: string;
  head: Head;
  pair: WorkshopPolicyBinding;
  authorizations: RetainedLaneXAuthorizations;
};

const metaOf = <T>(name: string): T =>
  JSON.parse(readFileSync(join(fixtures, name, "meta.json"), "utf8"));
const packageOf = (name: string) => join(fixtures, name, "package");
const entriesOf = (name: string) =>
  readFileSync(join(packageOf(name), "journal.jsonl"), "utf8")
    .trimEnd()
    .split("\n")
    .map((line) => JournalEntrySchema.parse(JSON.parse(line)));

async function workshopHarness(keyId: string, forward: boolean) {
  let signed!: ReturnType<typeof signedWorkshopLaneX>;
  const harness = await openWorkshop("glassbell", {
    fixedKeys: deterministicFixtureKeys(keyId),
    ...(forward ? { laneXAdmission: fixtureMsEconomyForwardAdmission } : {}),
    laneX(keys) {
      signed = signedWorkshopLaneX(keys, !forward);
      return signed.fixture;
    },
  });
  return { harness, signed };
}

describe("SOC-1A accepted-base fixtures, scripted mechanism", () => {
  it("verifies every retained file against its SHA-256 and byte length", () => {
    const rows = readFileSync(join(fixtures, "SHA256SUMS"), "utf8").trimEnd().split("\n");
    expect(rows).toHaveLength(17);
    for (const row of rows) {
      const [, sha, size, path] = /^(\w{64}) (\d+) (.+)$/.exec(row)!;
      const bytes = readFileSync(join(fixtures, path!));
      expect(bytes.length, path).toBe(Number(size));
      expect(createHash("sha256").update(bytes).digest("hex"), path).toBe(sha);
    }
  });

  it("strictly reopens the Culture convention and returns the original seal receipt", async () => {
    const meta = metaOf<{
      head: Head;
      receipt: CommitReceipt;
      slot: string;
      meaning: ReturnType<CultureSeeded["culture"]["sharedMeaning"]>;
    }>("culture");
    const dir = withoutCheckpoints(copyDir(packageOf("culture")));
    const audited = await must(
      CanonicalCampaign.open(dir, { audit: true, extension: CULTURE_FIXTURE_EXTENSION }),
    );
    expect(headKey(audited.store.head())).toEqual(meta.head);
    await audited.close();
    const reopened = await reopenCulture(dir);
    expect(reopened.culture.sharedMeaning(meta.slot)).toEqual(meta.meaning);
    expect(await must(seal(reopened))).toEqual({ receipt: meta.receipt, replayed: true });
    expect(headKey(reopened.campaign.store.head())).toEqual(meta.head);
    await reopened.campaign.close();
  });

  it.each([
    { name: "workshop-draft", forward: false, predecessor: "PEOPLE_1B_INTEGRATED_DRAFT_160" },
    { name: "workshop-forward", forward: true, predecessor: "PEOPLE_1B_INTEGRATED_FORWARD_160" },
  ])(
    "replays $name under its exact class and original receipts",
    async ({ name, forward, predecessor }) => {
      const meta = metaOf<WorkshopMeta>(name);
      const { harness, signed } = await workshopHarness(meta.keyId, forward);
      signed.importAuthorizations(meta.authorizations);
      const entries = entriesOf(name);
      const charter = entries
        .flatMap((entry) => entry.group.writes)
        .find((write) => write.key.endsWith("/charter"))!;
      const policy = WorkshopCharterSchema.parse(charter.value).policy;
      const inputs = {
        base: harness.admission.historyVerificationId!.split("+B3-WORKSHOP-OWNER-V1:")[0]!,
        profileSha256: harness.profile.sha256,
        noticeVerificationId: signed.fixture.noticeSource.verificationId,
        laneX: {
          economyDraft: !forward,
          choiceSha256: sha256Canonical(signed.fixture.choiceSource!.verificationId),
        },
      };
      const current = forward
        ? workshopEconomyForwardGeneration(IF6B_POLICY, B3_ECONOMY_FORWARD_HISTORY_SEGMENT)
        : workshopCurrentGeneration(IF6B_POLICY);
      const frozen = forward ? WORKSHOP_GENERATION_4A2B_FORWARD : WORKSHOP_GENERATION_4A2B_DRAFT;
      expect(inputs.base).toBe(WORKSHOP_G0_FIXTURE_BASE);
      expect(current.identity(inputs)).toBe(harness.admission.historyVerificationId);
      expect(frozen.identity(inputs)).toBe(meta.pair.historyId);
      expect(current.identity(inputs)).toBe(meta.pair.historyId);
      expect(policy.catalogue_sha256).toBe(baseCatalogue);
      if (acceptedBase) expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(baseCatalogue);
      else expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).not.toBe(baseCatalogue);
      const candidates = workshopCandidates(inputs, current);
      const select = (pair: typeof policy) =>
        selectWorkshopGeneration(candidates, pair, policy.source_rule_ref);
      expect(select(policy)?.id).toBe(acceptedBase ? "CURRENT" : predecessor);
      const other = candidates.find(({ binding }) => binding.historyId !== meta.pair.historyId)!;
      expect(
        select({ ...policy, history_verification_id: other.binding.historyId }),
      ).toBeUndefined();
      expect(select({ ...policy, catalogue_sha256: "cd".repeat(32) })).toBeUndefined();

      const reopened = await must(
        CanonicalCampaign.open(withoutCheckpoints(copyDir(packageOf(name))), {
          audit: true,
          testkitFixtureAdmission: harness.admission,
        }),
      );
      expect(headKey(reopened.store.head())).toEqual(meta.head);
      for (const { group, receipt } of entries) {
        expect(reopened.store.lookupReceipt(group.intent_id), group.intent_id).toEqual(receipt);
      }
      const last = entries.at(-1)!;
      expect(await must(reopened.store.commit(last.group))).toEqual({
        receipt: last.receipt,
        replayed: true,
      });
      if (!acceptedBase) {
        const x = meta.authorizations.proofs[0]!.x;
        const attempted = await advanceWorkshopWaitStage(
          reopened.store,
          x,
          signed.fixture.noticeSource,
        );
        expect(attempted).toMatchObject({
          status: "STAGE",
          result: {
            ok: false,
            error: { details: { reason: "WORKSHOP_ORIGINAL_POLICY_REPLAY_ONLY" } },
          },
        });
      }
      expect(headKey(reopened.store.head())).toEqual(meta.head);
      await reopened.close();
      await harness.campaign.close();

      const wrongClass = await workshopHarness(meta.keyId, !forward);
      const refused = await CanonicalCampaign.open(withoutCheckpoints(copyDir(packageOf(name))), {
        audit: true,
        testkitFixtureAdmission: wrongClass.harness.admission,
      });
      expect(refused).toMatchObject({ ok: false, error: { code: "REPLAY_MISMATCH" } });
      await wrongClass.harness.campaign.close();
    },
  );

  it("re-verifies a base-written V9 checkpoint, then reuses the V10 proof on a warm open", async () => {
    const name = "workshop-checkpoint";
    const meta = metaOf<{ keyId: string; head: Head; policy: string }>(name);
    const { harness } = await workshopHarness(meta.keyId, false);
    const verifyHistorical = harness.admission.verifyHistorical!;
    const calls: string[] = [];
    const admission = {
      ...harness.admission,
      verifyHistorical(...args: Parameters<typeof verifyHistorical>) {
        calls.push(args[0].intent_id);
        return verifyHistorical.apply(harness.admission, args);
      },
    };
    const dir = copyDir(packageOf(name));
    const checkpoint = () =>
      JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")).head.checkpoint as {
        revision: number;
        verification_policy: string;
      };
    expect(checkpoint()).toMatchObject({ revision: 128, verification_policy: meta.policy });
    expect(meta.policy).toMatch(/WORKSHOP-ORIGINAL-POLICY-RESOLVER-V9:/);
    expect(admission.checkpointVerifierId === meta.policy).toBe(acceptedBase);
    const open = () =>
      must(
        CanonicalCampaign.open(dir, {
          extension: SYNTH_EXTENSION,
          testkitFixtureAdmission: admission,
        }),
      );
    const first = await open();
    expect(headKey(first.store.head())).toEqual(meta.head);
    expect(calls).toEqual(
      acceptedBase
        ? []
        : entriesOf(name)
            .filter(({ group }) => group.owner !== SYNTH_OWNER)
            .map(({ group }) => group.intent_id),
    );
    await first.close();
    expect(checkpoint().verification_policy).toBe(admission.checkpointVerifierId);
    calls.length = 0;
    const warm = await open();
    expect(headKey(warm.store.head())).toEqual(meta.head);
    expect(calls).toEqual([]);
    await warm.close();
    await harness.campaign.close();
  });
});
