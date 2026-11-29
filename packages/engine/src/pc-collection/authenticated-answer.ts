import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import {
  REFEREE_OP_PC_COLLECTION_EXECUTION,
  REFEREE_OP_I002_DEVELOPMENT,
  canonicalJson,
} from "@immortalis/contracts";

export interface Act1a1AnswerProof {
  readonly act1a1AnswerProof: never;
}

type Operation =
  | typeof REFEREE_OP_PC_COLLECTION_EXECUTION
  | typeof REFEREE_OP_I002_DEVELOPMENT
  | "PC_COLLECTION_CYCLE";
interface Answer {
  readonly host_id: string;
  readonly claimed_model: string | null;
  readonly answer: unknown;
}

const accepted = new WeakMap<
  Act1a1AnswerProof,
  {
    readonly answer: Answer;
    readonly campaignId: string;
    readonly operation: Operation;
    readonly taskId: string;
    readonly nonce: string;
    readonly hostKey: string;
  }
>();

export const refereeHostKeyDigest = (key: string): string =>
  createHash("sha256").update(key, "utf8").digest("hex");

/** Protected referee exchanges carry a proof across the trusted process boundary. */
export function verifyAct1a1Answer(input: {
  readonly campaignId: string;
  readonly operation: Operation;
  readonly taskId: string;
  readonly nonce: string;
  readonly decision: Answer;
  readonly secret: string;
  readonly proof: string;
}): Act1a1AnswerProof | undefined {
  if (!/^[0-9a-f]{64}$/.test(input.secret) || !/^[0-9a-f]{64}$/.test(input.proof)) return undefined;
  const expected = createHmac("sha256", input.secret)
    .update(
      canonicalJson({
        task_id: input.taskId,
        nonce: input.nonce,
        claimed_model: input.decision.claimed_model,
        answer: input.decision.answer,
      }),
      "utf8",
    )
    .digest();
  if (!timingSafeEqual(expected, Buffer.from(input.proof, "hex"))) return undefined;
  const handle = Object.freeze({}) as Act1a1AnswerProof;
  accepted.set(handle, {
    answer: structuredClone(input.decision),
    campaignId: input.campaignId,
    operation: input.operation,
    taskId: input.taskId,
    nonce: input.nonce,
    hostKey: refereeHostKeyDigest(input.secret),
  });
  return handle;
}

export function matchesAct1a1Answer(
  decision: Answer & { readonly protectedProof?: Act1a1AnswerProof },
  scope: {
    readonly campaignId: string;
    readonly operation: Operation;
    readonly taskId: string;
    readonly nonce: string;
  },
  hostKey: string | undefined,
): boolean {
  const proven = decision.protectedProof && accepted.get(decision.protectedProof);
  return (
    proven !== undefined &&
    proven.hostKey === hostKey &&
    proven.campaignId === scope.campaignId &&
    proven.operation === scope.operation &&
    proven.taskId === scope.taskId &&
    proven.nonce === scope.nonce &&
    decision.host_id === proven.answer.host_id &&
    decision.claimed_model === proven.answer.claimed_model &&
    canonicalJson(decision.answer) === canonicalJson(proven.answer.answer)
  );
}
