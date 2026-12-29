import {
  ENDOWMENT_ITEM_ID,
  REFEREE_CANDIDATE_SLOTS,
  type I002HostDecision,
} from "@immortalis/contracts";
import { deriveI002, i002Context, refereeTaskId, type CandidateItem } from "@immortalis/engine";
import { expect, it } from "vitest";
import { publishTask } from "../../packages/operator/src/referee-exchange.ts";
import {
  clarification,
  observation,
  ordinaryContextDigests,
  physical,
  ir,
} from "../support/e-o1a-contexts.ts";
import { snapshotDir, tempDir } from "../support/tmp.ts";

const belief = {
  item_id: ENDOWMENT_ITEM_ID,
  slot: "endowment",
  text: "I remember the red sail.",
} as const;
const candidate = (items: readonly CandidateItem[]) =>
  i002Context({
    campaign_id: "campaign-context",
    pc_id: "pc-context",
    attempt: 0,
    items,
  });
const memory = (item: CandidateItem, taskId: string): I002HostDecision => ({
  task_id: taskId,
  items: [
    {
      item_id: item.item_id,
      slot: item.slot,
      class: "ORIGIN_MEMORY",
      rule_ids: ["I002-7"],
      grounds: "Fixture reading of a memory.",
      evidence_quote: item.text,
      intrinsic_excerpt: null,
      other_classes: [],
      clarification: null,
    },
  ],
});

it.each(REFEREE_CANDIDATE_SLOTS.filter((slot) => slot !== "endowment"))(
  "E-O1a 8: ORIGIN_MEMORY is blocked in the %s slot",
  (slot) => {
    const item = { ...belief, slot, item_id: "existing-slot" };
    const context = candidate([item]);
    expect(deriveI002(context, memory(item, refereeTaskId(context)))).toEqual({
      ok: true,
      verdict: "BLOCKED",
    });
  },
);

it("E-O1a 9: duplicate ids are refused before the candidate becomes a map", () => {
  const context = candidate([belief, belief]);
  expect(deriveI002(context, memory(belief, refereeTaskId(context)))).toEqual({
    ok: false,
    refusal: { code: "COVERAGE_INCOMPLETE", message: "the candidate contains a duplicate item id" },
  });
});

it("E-O1a 9: an endowment with another id is refused", () => {
  const item = { ...belief, item_id: "another-item" };
  const context = candidate([item]);
  expect(deriveI002(context, memory(item, refereeTaskId(context)))).toEqual({
    ok: false,
    refusal: { code: "DECISION_INCOHERENT", message: "the endowment must have the fixed item id" },
  });
});

it.each([
  { ...clarification, candidate: [...clarification.candidate, belief] },
  { ...ir, pc: [...ir.pc, belief] },
  { ...physical, pc: [...physical.pc, belief] },
  { ...observation, pc: [...observation.pc, belief] },
])("E-O1a 9: $operation refuses a delivered endowment outside initial KEEP", async (context) => {
  const stateDir = tempDir();
  expect(
    await publishTask(
      { stateDir, campaignId: context.campaign_id },
      {
        task_id: refereeTaskId(context),
        operation: context.operation,
        context,
      },
    ),
  ).toEqual({
    ok: false,
    error: {
      code: "TASK_MALFORMED",
      message: "only initial character KEEP classifies an endowment",
    },
  });
  expect(snapshotDir(stateDir)).toEqual({});
});

it("E-O1a 9: the unaffected documents retain their bytes and the look uses the approved viewing wording", () => {
  expect(ordinaryContextDigests()).toEqual([
    "6167f3c07a9853a1ebc876b6beb9778f98d8e27dcbb9606e5afa9a8734760e6a",
    "fdbc2d9e15b4a79ec77790371e12331fb09caaf7a8a0e64f6ab515d90b7fc067",
    "8227d538564b0f7cf7a43ee57f4fd6d984b598ff438b0bf54661b4e8cf0d006a",
    "071c4888aa1a6b98b433b0568e7bf7d7476550c9bbabbe0ba9b0463943d37530",
  ]);
});
