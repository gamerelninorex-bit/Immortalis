// WAIT-4B.2a (#128): the compatibility witnesses of the Workshop histories that accepted main 8d16f57 (SOC-1A #162) wrote under ITS current catalogue.
//
// Advancing the current catalogue retires the identity `496661…` that main published both Workshop classes under. A Workshop history is recognized only as the current
// catalogue or as a frozen replay-only binding, so this candidate freezes exactly two bindings for it (one per Economy class, both on the unchanged 4.2b recipes) and advances
// the resolver verifier (V10 to V11). The retained packages were written by the exact accepted main (see tests/fixtures/wait-4b2a-predecessor/README.md); they are
// scripted test campaigns, never a live campaign, so this is MECHANISM ONLY evidence (T1).
//
// What it shows, per class: the recipe identity of accepted main's CURRENT equals the retained pair (so the frozen entry is the same recipe, not a new one); the retained
// pair selects the frozen predecessor and nothing else; a mixed pair, another class and an unknown digest select nothing; the journal replays strictly with every
// original receipt and the same head; a fresh write under the retired identity is refused as replay-only; and a base-written checkpoint, earned under V10, is re-verified
// once under V11 and then reused. Run with WAIT_4B2A_VERIFY_BASE=1 in a checkout of 8d16f57 itself to reproduce the same packages against the accepted base.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { JournalEntrySchema } from "@immortalis/contracts";
import { CanonicalCampaign, sha256Canonical } from "@immortalis/engine";
import { SYNTH_EXTENSION, SYNTH_OWNER } from "@immortalis/testkit";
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
import { deterministicFixtureKeys } from "../support/deterministic-keys.ts";
import { headKey, withoutCheckpoints } from "../support/f014b-original-policy.ts";
import { must } from "../support/temporal.ts";
import { copyDir } from "../support/tmp.ts";

const fixtures = "tests/fixtures/wait-4b2a-predecessor";
/** the catalogue accepted main 8d16f57 published both Workshop classes under, and the one this candidate retires */
const baseCatalogue = "496661454a9db720aef976430d10cb7c4a67ab152ecd56cc0ba9e4d06b733825";
const acceptedBase = process.env.WAIT_4B2A_VERIFY_BASE === "1";
type Head = ReturnType<typeof headKey>;
type WorkshopMeta = {
  keyId: string;
  head: Head;
  pair: WorkshopPolicyBinding;
  authorizations: RetainedLaneXAuthorizations;
};
type CheckpointMeta = { keyId: string; head: Head; policy: string };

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

const CLASSES = [
  {
    name: "workshop-draft",
    checkpoint: "workshop-checkpoint",
    forward: false,
    predecessor: "SOC_1A_INTEGRATED_DRAFT_162",
  },
  {
    name: "workshop-forward",
    checkpoint: "workshop-checkpoint-forward",
    forward: true,
    predecessor: "SOC_1A_INTEGRATED_FORWARD_162",
  },
] as const;

describe("WAIT-4B.2a accepted-main fixtures, scripted mechanism", () => {
  it("verifies every retained file against its SHA-256 and byte length", () => {
    const rows = readFileSync(join(fixtures, "SHA256SUMS"), "utf8").trimEnd().split("\n");
    expect(rows).toHaveLength(18);
    for (const row of rows) {
      const [, sha, size, path] = /^(\w{64}) (\d+) (.+)$/.exec(row)!;
      const bytes = readFileSync(join(fixtures, path!));
      expect(bytes.length, path).toBe(Number(size));
      expect(createHash("sha256").update(bytes).digest("hex"), path).toBe(sha);
    }
  });

  it.each(CLASSES)(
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
      // the recipe is not new: this class's CURRENT recipe, the frozen 4.2b recipe the new binding reuses and the identity accepted main wrote are one string
      expect(current.identity(inputs)).toBe(harness.admission.historyVerificationId);
      expect(frozen.identity(inputs)).toBe(meta.pair.historyId);
      expect(current.identity(inputs)).toBe(meta.pair.historyId);
      expect(policy.catalogue_sha256).toBe(baseCatalogue);
      expect(meta.pair.catalogueSha256).toBe(baseCatalogue);
      if (acceptedBase) expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(baseCatalogue);
      else expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).not.toBe(baseCatalogue);
      const candidates = workshopCandidates(inputs, current);
      const select = (pair: typeof policy) =>
        selectWorkshopGeneration(candidates, pair, policy.source_rule_ref);
      // on the accepted base it is CURRENT; on the candidate it is exactly the one frozen replay-only binding
      expect(select(policy)?.id).toBe(acceptedBase ? "CURRENT" : predecessor);
      expect(candidates.filter((c) => c.id === predecessor)).toHaveLength(acceptedBase ? 0 : 1);
      // a mixed pair (another candidate's identity with this catalogue), another digest and an unknown digest select nothing
      const other = candidates.find(({ binding }) => binding.historyId !== meta.pair.historyId)!;
      expect(
        select({ ...policy, history_verification_id: other.binding.historyId }),
      ).toBeUndefined();
      expect(select({ ...policy, catalogue_sha256: "cd".repeat(32) })).toBeUndefined();
      // the other class's candidates never apply: a historical entry of the other class is not a candidate
      const otherClass = forward
        ? workshopCandidates(
            { ...inputs, laneX: { economyDraft: true, choiceSha256: inputs.laneX.choiceSha256 } },
            workshopCurrentGeneration(IF6B_POLICY),
          )
        : workshopCandidates(
            { ...inputs, laneX: { economyDraft: false, choiceSha256: inputs.laneX.choiceSha256 } },
            workshopEconomyForwardGeneration(IF6B_POLICY, B3_ECONOMY_FORWARD_HISTORY_SEGMENT),
          );
      expect(
        selectWorkshopGeneration(otherClass, policy, policy.source_rule_ref),
        "the other class selected this class's history",
      ).toBeUndefined();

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
        // the retired identity is replay-only: continuing the wait under it is refused, and nothing is written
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

  it.each(CLASSES)(
    "re-verifies the base-written V10 checkpoint of $name, then reuses the V11 proof on a warm open",
    async ({ checkpoint: name, forward }) => {
      const meta = metaOf<CheckpointMeta>(name);
      const { harness } = await workshopHarness(meta.keyId, forward);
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
      expect(meta.policy).toMatch(/WORKSHOP-ORIGINAL-POLICY-RESOLVER-V10:/);
      // the candidate's verifier is a different version, so the V10 proof is not trusted; on the accepted base it is the very one that earned it
      expect(admission.checkpointVerifierId === meta.policy).toBe(acceptedBase);
      if (!acceptedBase) {
        expect(admission.checkpointVerifierId).toMatch(/WORKSHOP-ORIGINAL-POLICY-RESOLVER-V11:/);
        expect(admission.checkpointVerifierId).not.toMatch(/RESOLVER-V10:/);
      }
      const open = () =>
        must(
          CanonicalCampaign.open(dir, {
            extension: SYNTH_EXTENSION,
            testkitFixtureAdmission: admission,
          }),
        );
      const first = await open();
      expect(headKey(first.store.head())).toEqual(meta.head);
      // every original-owner entry is judged again under the candidate's verifier; none is taken on the strength of the V10 checkpoint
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
    },
  );
});
