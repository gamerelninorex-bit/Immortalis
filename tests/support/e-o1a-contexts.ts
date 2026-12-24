import {
  i002Context,
  refereeTaskId,
  sha256Bytes,
  type IrContext,
  type ObservationContext,
  type PhysicalContext,
} from "@immortalis/engine";
import { taskDocument } from "../../packages/operator/src/referee-exchange.ts";

const character = {
  item_id: "mirror/embodiment/context",
  slot: "embodiment",
  text: "One ordinary human body.",
} as const;
const base = {
  campaign_id: "campaign-context",
  attempt: 0,
  subject: { pc_id: "pc-context", world_id: "world-context", locus_id: "locus-context" },
  statement: "I am already present here.",
  pc: [character],
  facts: [],
  refs: [],
};
export const clarification = i002Context({
  campaign_id: base.campaign_id,
  attempt: base.attempt,
  pc_id: base.subject.pc_id,
  items: [
    {
      item_id: "mirror/clarification-1/context",
      slot: "exception",
      text: "One handling cycle takes sixty seconds.",
    },
  ],
  clarification: {
    branch: "handling",
    question: "How long does the handling cycle take?",
    baseline: [character],
    prior_closures: [],
  },
});
export const ir: IrContext = { ...base, operation: "IR_NATIVE_COMPATIBILITY" };
export const physical: PhysicalContext = { ...base, operation: "IR_PHYSICAL_PLACEMENT" };
export const observation: ObservationContext = {
  ...base,
  operation: "F014D_DIRECT_PERCEPTION",
  observed_at: { unit: "seconds", value: 0 },
};
export const ordinaryContexts = [clarification, ir, physical, observation] as const;

export function ordinaryContextDigests() {
  return ordinaryContexts.map((context) =>
    sha256Bytes(
      Buffer.from(JSON.stringify(taskDocument(refereeTaskId(context), context, "a".repeat(32)))),
    ),
  );
}
