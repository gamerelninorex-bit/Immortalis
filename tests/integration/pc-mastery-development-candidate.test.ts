import assert from "node:assert/strict";
import { describe, expect, it } from "vitest";
import {
  OWNER_EPISTEMIC_ACCESS,
  OWNER_KTI,
  OWNER_PC_EXISTENCE,
  PC_CAPABILITY_CLOSE,
  accessPacketKey,
  ktiTransferPackageKey,
  pcCapabilityBasisKey,
  pcCapabilityKey,
  pcCapabilityStage,
} from "@immortalis/contracts";
import {
  CAP_SAILING,
  FIXTURE_PC_ID,
  at,
  consumerAdvanceRequest,
  consumerResultKey,
  continuationInput,
  pcCapabilityConsumerObject,
  temporalPublication,
} from "@immortalis/testkit";
import { stageGroupId, stageIntentId } from "../../packages/engine/src/temporal/identity.ts";
import {
  pcCapabilitySummary,
  receiveBasis,
  registerPcConsumer,
  seededPcCapabilityCampaign,
} from "../support/pc-capability.ts";
import {
  derivePcMasteryDevelopmentCandidate,
  type PcMasteryDevelopmentCandidateInput as CandidateInput,
} from "../support/pc-mastery-development-candidate.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

const pc = FIXTURE_PC_ID;
const capability = CAP_SAILING;
const key = pcCapabilityKey(pc, capability);
const stage = pcCapabilityStage(pc, capability);
const source = (owner: string, fact_key: string, committed_by: string) => ({
  source: { owner, fact_key },
  source_basis: { version: 1, committed_by },
});

/** SYNTHETIC FIXTURE. These records assert a development outcome for the checker only. */
function syntheticDevelopment(
  priorMarker: CandidateInput["prior"]["value"]["marker"] = "C",
  proposedMarker: CandidateInput["amendment"]["new_intrinsic_state"]["marker"] = "B",
): CandidateInput {
  const producer = { owner: "synthetic-attainment", operation: "synthetic-demonstrate" };
  const original = source(producer.owner, "synthetic/amendment/one", "synthetic-original-group");
  const cause = {
    classification: "DEVELOPMENT" as const,
    pc_id: pc,
    capability_id: capability,
    reference: source(producer.owner, "synthetic/attainment/one", "synthetic-cause-group"),
    cut: { resolution_id: "synthetic-training", at: at(150) },
  };
  const prior: CandidateInput["prior"] = {
    reference: source(OWNER_PC_EXISTENCE, key, stageGroupId(stage)),
    closed_at: at(140),
    value: {
      pc_id: pc,
      capability_id: capability,
      marker: priorMarker,
      basis: { fact_key: pcCapabilityBasisKey(pc, capability), version: 1 },
      close: { name: PC_CAPABILITY_CLOSE, stage },
    },
  };
  const amendment: CandidateInput["amendment"] = {
    producer,
    causal_basis: { reference: cause.reference, resolution_id: cause.cut.resolution_id },
    effective_time: at(155),
    old_intrinsic_state: { reference: prior.reference, close: prior.value.close },
    new_intrinsic_state: { pc_id: pc, capability_id: capability, marker: proposedMarker },
    provenance: original,
  };
  return {
    amendment: structuredClone(amendment),
    original: { reference: structuredClone(original), amendment: structuredClone(amendment) },
    cause,
    prior: structuredClone(prior),
    proposed_close: { resolution_id: "synthetic-next-resolution", at: at(165) },
  };
}

function candidateFor(input: CandidateInput) {
  const result = derivePcMasteryDevelopmentCandidate(input);
  if (!result.ok) assert.fail(result.error.message);
  return result.value;
}

describe("ACT-1A.0 candidate from one intrinsic amendment", () => {
  it("proposes C → B at a distinct close and leaves inputs and provenance untouched", () => {
    const input = syntheticDevelopment();
    const before = structuredClone(input);
    const candidate = candidateFor(input);

    expect(candidate).toMatchObject({
      amendment: { new_intrinsic_state: { marker: "B" } },
      status: "REQUIRES_ORIGINAL_OWNER_ADMISSION",
      causing_resolution_eligible: false,
    });
    expect(candidate.proposed_close.name).toBe(PC_CAPABILITY_CLOSE);
    expect(candidate.proposed_close.stage.prospective_result_id).toBe(key);
    expect(stageGroupId(candidate.proposed_close.stage)).not.toBe(stageGroupId(stage));
    expect(derivePcMasteryDevelopmentCandidate(structuredClone(input))).toEqual({
      ok: true,
      value: candidate,
    });
    expect(input).toEqual(before);
    expect(candidate.amendment).not.toBe(input.amendment);
  });

  it("uses the original event identity across presenting resolutions and distinguishes other original events", () => {
    const input = syntheticDevelopment();
    const first = candidateFor(input).proposed_close.stage;
    input.proposed_close = { resolution_id: "another-synthetic-consumer", at: at(180) };
    expect(candidateFor(input).proposed_close.stage).toEqual(first);

    // A separate event may originate in the same group.
    input.original.reference.source.fact_key = "synthetic/amendment/two";
    input.amendment.provenance = structuredClone(input.original.reference);
    input.original.amendment = structuredClone(input.amendment);
    const second = candidateFor(input).proposed_close.stage;
    expect(stageGroupId(second)).not.toBe(stageGroupId(first));
    expect(stageGroupId(second)).not.toBe(stageGroupId(stage));
  });

  it.each([
    ["B", "C"],
    ["S", "A"],
  ] as const)("refuses coherent scalar development from %s to %s", (prior, proposed) => {
    expect(
      derivePcMasteryDevelopmentCandidate(syntheticDevelopment(prior, proposed)),
    ).toMatchObject({ ok: false, error: { code: "INVALID_DEVELOPMENT" } });
  });

  it("allows A to S as a scalar development claim pending owner admission", () => {
    expect(candidateFor(syntheticDevelopment("A", "S")).status).toBe(
      "REQUIRES_ORIGINAL_OWNER_ADMISSION",
    );
  });

  it.each([
    [null, "B"],
    ["B", { ex: "Synthetic exceptional mastery" }],
    [{ ex: "Synthetic exceptional mastery" }, "C"],
  ] as const)("leaves %j to %j for owner admission", (prior, proposed) => {
    expect(candidateFor(syntheticDevelopment(prior, proposed)).status).toBe(
      "REQUIRES_ORIGINAL_OWNER_ADMISSION",
    );
  });

  it("allows a distinct proposed resolution at the effective time", () => {
    const input = syntheticDevelopment();
    input.proposed_close.at = input.amendment.effective_time;
    expect(candidateFor(input).causing_resolution_eligible).toBe(false);
  });

  it.each([
    "EXPRESSION_CONSTRAINT",
    "TEACHER_GRADE",
    "ELAPSED_TIME",
    "SINGLE_SUCCESS",
    "TRANSFER_RECEIPT",
    "REVELATION",
    "MASTERY_LOSS",
  ])("refuses %s as evidence of development", (classification) => {
    const input = syntheticDevelopment();
    expect(
      derivePcMasteryDevelopmentCandidate({ ...input, cause: { ...input.cause, classification } }),
    ).toMatchObject({
      ok: false,
      error: { code: "INVALID_SHAPE" },
    });
  });

  it.each([
    source(OWNER_KTI, ktiTransferPackageKey("synthetic-package"), "synthetic-transfer"),
    source(OWNER_EPISTEMIC_ACCESS, accessPacketKey("synthetic-event", pc), "synthetic-packet"),
  ])("refuses the existing transfer/packet key even when labelled development", (reference) => {
    const input = syntheticDevelopment();
    input.amendment.causal_basis.reference = reference;
    input.cause.reference = reference;
    input.original.amendment = structuredClone(input.amendment);
    expect(derivePcMasteryDevelopmentCandidate(input)).toMatchObject({
      ok: false,
      error: { code: "INVALID_CAUSE" },
    });
  });

  it.each<{
    label: string;
    edit: (input: CandidateInput) => void;
    error: string;
  }>([
    {
      label: "a replacement marker on re-presentation",
      edit: (i) => {
        i.amendment.new_intrinsic_state.marker = "A";
      },
      error: "CONFLICTING_ORIGINAL",
    },
    {
      label: "a different original commit",
      edit: (i) => {
        i.original.reference.source_basis.committed_by = "synthetic-other-group";
      },
      error: "CONFLICTING_ORIGINAL",
    },
    {
      label: "a different claimed producer",
      edit: (i) => {
        i.amendment.producer.owner = "synthetic-other-owner";
        i.original.amendment = structuredClone(i.amendment);
      },
      error: "CONFLICTING_ORIGINAL",
    },
    {
      label: "the wrong PC",
      edit: (i) => {
        i.prior.value.pc_id = "other-pc";
      },
      error: "INVALID_PRIOR",
    },
    {
      label: "the wrong capability",
      edit: (i) => {
        i.prior.value.capability_id = "other-capability";
      },
      error: "INVALID_PRIOR",
    },
    {
      label: "a stale prior version",
      edit: (i) => {
        i.amendment.old_intrinsic_state.reference.source_basis.version = 2;
        i.original.amendment = structuredClone(i.amendment);
      },
      error: "INVALID_PRIOR",
    },
    {
      label: "a wrong close stage",
      edit: (i) => {
        i.amendment.old_intrinsic_state.close.stage = pcCapabilityStage(pc, "another-capability");
        i.original.amendment = structuredClone(i.amendment);
      },
      error: "INVALID_PRIOR",
    },
    {
      label: "a wrong close commit",
      edit: (i) => {
        i.prior.reference.source_basis.committed_by = "synthetic-other-close";
      },
      error: "INVALID_PRIOR",
    },
    {
      label: "an unchanged marker",
      edit: (i) => {
        i.prior.value.marker = "B";
      },
      error: "INVALID_PRIOR",
    },
    {
      label: "a different cause commit",
      edit: (i) => {
        i.cause.reference.source_basis.committed_by = "synthetic-unrelated";
      },
      error: "INVALID_CAUSE",
    },
    {
      label: "a different cause resolution",
      edit: (i) => {
        i.cause.cut.resolution_id = "synthetic-unrelated";
      },
      error: "INVALID_CAUSE",
    },
    {
      label: "another capability’s cause",
      edit: (i) => {
        i.cause.capability_id = "other-capability";
      },
      error: "INVALID_CAUSE",
    },
    {
      label: "consumption within the causing resolution",
      edit: (i) => {
        i.proposed_close.resolution_id = i.cause.cut.resolution_id;
      },
      error: "INVALID_TIMING",
    },
    {
      label: "a cause before the old close",
      edit: (i) => {
        i.cause.cut.at = at(139);
      },
      error: "INVALID_TIMING",
    },
    {
      label: "a backdated effective time",
      edit: (i) => {
        i.amendment.effective_time = at(149);
        i.original.amendment = structuredClone(i.amendment);
      },
      error: "INVALID_TIMING",
    },
    {
      label: "a close before the effective time",
      edit: (i) => {
        i.proposed_close.at = at(154);
      },
      error: "INVALID_TIMING",
    },
    {
      label: "incomparable time coordinates",
      edit: (i) => {
        i.proposed_close.at.unit = "other-coordinate";
      },
      error: "INVALID_TIMING",
    },
  ])("refuses $label", ({ edit, error }) => {
    const input = syntheticDevelopment();
    edit(input);
    expect(derivePcMasteryDevelopmentCandidate(input)).toMatchObject({
      ok: false,
      error: { code: error },
    });
  });

  it("refuses missing cause and extra inputs for ambiguity, retries or numeric progression", () => {
    const input = syntheticDevelopment();
    for (const invalid of [
      { ...input, cause: { ...input.cause, reference: undefined } },
      { ...input, original: [input.original, input.original] },
      { ...input, retry: 2 },
      {
        ...input,
        amendment: {
          ...input.amendment,
          new_intrinsic_state: { ...input.amendment.new_intrinsic_state, xp: 1 },
        },
      },
    ]) {
      expect(derivePcMasteryDevelopmentCandidate(invalid)).toMatchObject({
        ok: false,
        error: { code: "INVALID_SHAPE" },
      });
    }
  });
});

it("keeps the initial close and repeat adoption, and refuses to register the candidate as a stage", async () => {
  const s = await seededPcCapabilityCampaign(tempDir());
  const basis = await receiveBasis(s, 1);
  await registerPcConsumer(s, "first", basis, 2);
  const first = await must(
    s.coordinator.advance(consumerAdvanceRequest("first-resolution", "first")),
  );
  expect(first.transaction.stages[0]?.stage).toEqual(stage);
  const established = s.pcs.capability(pc, capability)!;
  expect(established.value.marker).toBe("C");
  const receipt = s.campaign.store.lookupReceipt(stageIntentId(stage));
  expect(receipt).toBeDefined();

  const input = syntheticDevelopment();
  input.prior.value = established.value;
  const before = pcCapabilitySummary(s.campaign, s.coordinator);
  const candidate = candidateFor(input);
  const later = pcCapabilityConsumerObject("later", basis, {
    last_resolved_basis: at(140),
    next_boundary: { boundary_id: "boundary-later", at: at(170) },
  });
  const [close, consumer] = later.dependencies;
  const attempt = await s.coordinator.registerObject({
    ...temporalPublication(50),
    object: {
      ...later,
      dependencies: [{ ...close!, stage: candidate.proposed_close.stage }, consumer!],
    },
  });
  expect(attempt).toMatchObject({
    ok: false,
    error: { message: expect.stringContaining("exactly the declaration") },
  });
  expect(pcCapabilitySummary(s.campaign, s.coordinator)).toEqual(before);
  expect(s.campaign.store.lookupReceipt(stageIntentId(candidate.proposed_close.stage))).toBeNull();

  await must(s.coordinator.registerObject({ ...temporalPublication(50), object: later }));
  const repeat = await must(s.coordinator.continueRemainder(continuationInput("later-resolution")));
  expect(repeat.adopted).toEqual([stage]);
  expect(s.pcs.capability(pc, capability)).toEqual(established);
  expect(s.campaign.store.lookupReceipt(stageIntentId(stage))).toEqual(receipt);
  expect(s.campaign.store.getFact(consumerResultKey("later"))?.value).toMatchObject({
    observed_marker: "C",
    observed_close_group: stageGroupId(stage),
  });
  expect(s.campaign.verify()).toEqual([]);
});
