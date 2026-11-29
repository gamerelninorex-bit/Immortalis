import {
  CollectionExecutionObservationAnswerSchema,
  CollectionExecutionObservationSchema,
  REFEREE_OP_PC_COLLECTION_EXECUTION,
  REFEREE_OP_I002_DEVELOPMENT,
  PcDevelopmentJudgmentAnswerSchema,
  canonicalJson,
  refereeDecisionIntentId,
  refereeDecisionKey,
  fail,
  z,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  openCollectionObservation,
  openDevelopmentJudgment,
  matchesAct1a1Answer,
  refereeHostKeyDigest,
  hasAdjudicatedDevelopment,
  type AdjudicatedDevelopment,
  type FileCampaignStore,
  type TrustedObservationCapture,
} from "@immortalis/engine";
import {
  publishRefereeDocument,
  readConfig,
  type ProtectedRefereeExchange,
} from "@immortalis/operator";
import type { NativeCollectionFinish } from "@immortalis/protocol";
import type { PhoneConfig } from "./config.ts";

export function collectionObservationBroker(
  config: Pick<
    PhoneConfig,
    "campaignDir" | "campaignId" | "operatorDir" | "collectionDevelopment" | "refereeBindings"
  >,
) {
  // Explicit opt-in is a statement that this Phone process owns the player-dispatch lane.
  const hosts = new Set(
    config.collectionDevelopment === true
      ? config.refereeBindings
          ?.filter((binding) => binding.operations.includes(REFEREE_OP_PC_COLLECTION_EXECUTION))
          .map((binding) => binding.hostId)
      : [],
  );
  const developmentHosts = new Set(
    config.collectionDevelopment === true
      ? config.refereeBindings
          ?.filter((b) => b.operations.includes(REFEREE_OP_I002_DEVELOPMENT))
          .map((b) => b.hostId)
      : [],
  );
  let pendingDevelopment: AdjudicatedDevelopment | undefined;
  let judgment:
    | {
        readonly question: NonNullable<Awaited<ReturnType<typeof openDevelopmentJudgment>>>;
        readonly host: string;
      }
    | undefined;
  let closed = false;
  const uid = process.getuid?.();
  const exchange = { stateDir: config.operatorDir, campaignId: config.campaignId };
  let sequence = 0;
  let active: TrustedObservationCapture | undefined;
  const submitting = new Set<string>();
  let interaction: string | undefined;
  function serial() {
    let tail: Promise<unknown> = Promise.resolve();
    return <T>(work: () => Promise<T> | T): Promise<T> => {
      const pending = tail.then(work);
      tail = pending.catch(() => undefined);
      return pending;
    };
  }
  const atDispatchCut = serial();
  const adjudicate = serial();
  const unavailable = { ok: false, message: "the observation capture is unavailable" };
  const retained = { ok: true, message: "the original execution observation is retained" };

  const referee: ProtectedRefereeExchange = {
    requestDevelopment(hostId, ids) {
      return adjudicate(async () => {
        if (
          closed ||
          uid === undefined ||
          !developmentHosts.has(hostId) ||
          (pendingDevelopment && hasAdjudicatedDevelopment(pendingDevelopment))
        )
          return unavailable;
        const registry = await readConfig(exchange, uid);
        const configured =
          registry.ok &&
          registry.value.hosts.find(
            (host) =>
              host.host_id === hostId && host.operations.includes(REFEREE_OP_I002_DEVELOPMENT),
          );
        if (closed || !configured) return unavailable;
        const opened = await CanonicalCampaign.open(config.campaignDir);
        if (!opened.ok) return unavailable;
        let question: Awaited<ReturnType<typeof openDevelopmentJudgment>>;
        try {
          if (opened.value.store.head().campaign_id !== config.campaignId) return unavailable;
          question = await openDevelopmentJudgment(opened.value.store, ids, {
            id: hostId,
            keyDigest: refereeHostKeyDigest(configured.secret),
          });
        } finally {
          await opened.value.close();
        }
        if (closed || !question) return unavailable;
        const task = await publishRefereeDocument(exchange, {
          task_id: question.taskId,
          operation: REFEREE_OP_I002_DEVELOPMENT,
          developmentEvidence: question,
          document: (nonce) => ({
            task_id: question.taskId,
            operation: REFEREE_OP_I002_DEVELOPMENT,
            nonce,
            context_digest: question.digest,
            context: question.context,
            response_shape: z.toJSONSchema(PcDevelopmentJudgmentAnswerSchema),
            purpose:
              "Judge I-002/WS-016 §18.B development only from the delivered, immutable retained observations and owner records. A C development requires durable personal adaptation and independently sustained execution compared with the earlier affirmative limitation. Repeated quantities, mere success, elapsed time or external aid do not establish development. Distinguish revelation, expression constraint and insufficient evidence. Cite only supported delivered observations. Give your qualitative grounds and no grade.",
          }),
        });
        if (!task.ok || closed) return unavailable;
        question.bindNonce(task.value.nonce);
        judgment = { question, host: hostId };
        return { ok: true, message: `material reassessment task ${question.taskId}` };
      });
    },
    available(taskId, hostId) {
      return (
        (hosts.has(hostId) && active?.taskId === taskId && active.isOpen()) ||
        (judgment?.host === hostId && judgment.question.taskId === taskId)
      );
    },
    async submit({ task, hostId, vouch }) {
      if (closed || uid === undefined || task.campaign_id !== config.campaignId) return unavailable;
      if (task.operation === REFEREE_OP_I002_DEVELOPMENT) {
        return adjudicate(async () => {
          const current = judgment;
          if (
            !current ||
            current.host !== hostId ||
            current.question.taskId !== task.task_id ||
            task.document["context_digest"] !== current.question.digest
          )
            return unavailable;
          judgment = undefined;
          const adjudicated = await current.question.judge(vouch);
          if (closed) return unavailable;
          pendingDevelopment = adjudicated;
          return {
            ok: true,
            message: adjudicated
              ? "the supported judgment awaits the next eligible player finish"
              : "the answer establishes no development",
          };
        });
      }
      if (!hosts.has(hostId) || task.operation !== REFEREE_OP_PC_COLLECTION_EXECUTION)
        return unavailable;
      if (submitting.has(task.task_id)) return unavailable;
      const capture = active;
      if (capture?.taskId === task.task_id && capture.isOpen()) {
        if (task.document["context_digest"] !== capture.digest) return unavailable;
        submitting.add(capture.taskId);
        try {
          const result = await capture.submit(
            (publish) =>
              atDispatchCut(async () => {
                if (closed || active !== capture)
                  return fail("AUTHORITY_DENIED", unavailable.message);
                const opened = await CanonicalCampaign.open(config.campaignDir);
                if (!opened.ok) return fail("AUTHORITY_DENIED", unavailable.message);
                try {
                  const store = opened.value.store;
                  return store.head().campaign_id === config.campaignId
                    ? await publish(store)
                    : fail("AUTHORITY_DENIED", unavailable.message);
                } finally {
                  await opened.value.close();
                }
              }),
            vouch,
          );
          if (result.ok) return retained;
          return result.error.code === "UNKNOWN_OUTCOME"
            ? {
                ok: false,
                message:
                  "the observation outcome is unknown; retry the identical answer to reconcile",
              }
            : unavailable;
        } finally {
          submitting.delete(capture.taskId);
        }
      }
      const opened = await CanonicalCampaign.open(config.campaignDir);
      if (!opened.ok) return unavailable;
      let old: unknown;
      try {
        const store = opened.value.store;
        if (
          store.head().campaign_id !== config.campaignId ||
          !store.lookupReceipt(refereeDecisionIntentId(task.task_id))
        )
          return unavailable;
        old = store.getFact(refereeDecisionKey(task.task_id))?.value;
      } finally {
        await opened.value.close();
      }
      const decision = CollectionExecutionObservationSchema.safeParse(old);
      if (
        !decision.success ||
        task.document["context_digest"] !== decision.data.input.digest ||
        hostId !== decision.data.host.host_id
      )
        return unavailable;
      const registry = await readConfig(exchange, uid);
      const host =
        registry.ok &&
        registry.value.hosts.find(
          (entry) =>
            entry.host_id === hostId &&
            entry.operations.includes(REFEREE_OP_PC_COLLECTION_EXECUTION),
        );
      if (!host) return unavailable;
      const proof = await vouch();
      return proof &&
        proof.host_id === hostId &&
        proof.claimed_model === decision.data.host.claimed_model &&
        canonicalJson(proof.answer) === canonicalJson(decision.data.decision) &&
        matchesAct1a1Answer(
          proof,
          {
            campaignId: config.campaignId,
            operation: task.operation,
            taskId: task.task_id,
            nonce: task.nonce,
          },
          refereeHostKeyDigest(host.secret),
        )
        ? retained
        : unavailable;
    },
  };

  return {
    referee,
    async beforeDispatch() {
      if (hosts.size === 0) return;
      await atDispatchCut(() => {
        sequence++;
        active?.close();
        active = undefined;
        interaction = undefined;
      });
    },
    finished(store: FileCampaignStore, finish: NativeCollectionFinish, sessionId?: string) {
      if (closed || !finish.fresh || hosts.size === 0 || uid === undefined) return;
      const atFinish = sequence;
      interaction = sessionId;
      void (async () => {
        const botConfig = await readConfig(exchange, uid);
        if (!botConfig.ok) return;
        const enrolled = new Map(
          botConfig.value.hosts
            .filter(
              (host) =>
                hosts.has(host.host_id) &&
                host.operations.includes(REFEREE_OP_PC_COLLECTION_EXECUTION),
            )
            .map((host) => [host.host_id, refereeHostKeyDigest(host.secret)]),
        );
        const capture = await openCollectionObservation(
          store,
          {
            settlementKey: finish.settlementKey,
            receipt: finish.receipt,
          },
          enrolled,
        );
        if (!capture || sequence !== atFinish) return;
        const published = await publishRefereeDocument(exchange, {
          task_id: capture.taskId,
          operation: REFEREE_OP_PC_COLLECTION_EXECUTION,
          document: (nonce) => ({
            task_id: capture.taskId,
            operation: REFEREE_OP_PC_COLLECTION_EXECUTION,
            nonce,
            context_digest: capture.digest,
            context: capture.context,
            purpose:
              "Record only material execution you witnessed in this completed work: initial handling, variation, actual adjustment, later execution, and aids or constraints. Use null where you witnessed nothing. State no grade, verdict, revised outcome or new event.",
            response_shape: z.toJSONSchema(CollectionExecutionObservationAnswerSchema),
          }),
        });
        if (!published.ok || sequence !== atFinish) capture.close();
        else {
          capture.bindNonce(published.value.nonce);
          active = capture;
        }
      })().catch(() => undefined);
    },
    development: () => pendingDevelopment,
    endInteraction(sessionId: string) {
      if (interaction !== sessionId) return;
      sequence++;
      active?.close();
      active = undefined;
      interaction = undefined;
    },
    close() {
      closed = true;
      judgment = undefined;
      pendingDevelopment = undefined;
      sequence++;
      active?.close();
      active = undefined;
    },
  };
}
