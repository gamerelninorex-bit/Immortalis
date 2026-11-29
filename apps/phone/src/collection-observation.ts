import {
  CollectionExecutionObservationAnswerSchema,
  CollectionExecutionObservationSchema,
  REFEREE_OP_PC_COLLECTION_EXECUTION,
  REFEREE_OP_I002_DEVELOPMENT,
  PcDevelopmentJudgmentAnswerSchema,
  canonicalJson,
  refereeDecisionIntentId,
  refereeDecisionKey,
  z,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  openCollectionObservation,
  openDevelopmentJudgment,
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
  const selectedEvidence = new Map<string, string>();
  const uid = process.getuid?.();
  const exchange = { stateDir: config.operatorDir, campaignId: config.campaignId };
  let sequence = 0;
  let active: TrustedObservationCapture | undefined;
  let interaction: string | undefined;
  let queue: Promise<unknown> = Promise.resolve();

  function exclusive<T>(work: () => Promise<T> | T): Promise<T> {
    const pending = queue.then(work);
    queue = pending.catch(() => undefined);
    return pending;
  }
  const unavailable = { ok: false, message: "the observation capture is unavailable" };
  const retained = { ok: true, message: "the original execution observation is retained" };

  const referee: ProtectedRefereeExchange = {
    requestDevelopment(hostId, ids) {
      return exclusive(async () => {
        if (
          uid === undefined ||
          !developmentHosts.has(hostId) ||
          (pendingDevelopment && hasAdjudicatedDevelopment(pendingDevelopment))
        )
          return unavailable;
        const opened = await CanonicalCampaign.open(config.campaignDir);
        if (!opened.ok) return unavailable;
        try {
          if (opened.value.store.head().campaign_id !== config.campaignId) return unavailable;
          const registry = await readConfig(exchange, uid);
          const configured =
            registry.ok &&
            registry.value.hosts.find(
              (h) => h.host_id === hostId && h.operations.includes(REFEREE_OP_I002_DEVELOPMENT),
            );
          if (!configured) return unavailable;
          const question = await openDevelopmentJudgment(opened.value.store, ids, {
            id: hostId,
            keyDigest: refereeHostKeyDigest(configured.secret),
          });
          if (!question) return unavailable;
          const entry = `${question.finalCredit}/${question.predecessor}`;
          const prior = selectedEvidence.get(entry);
          if (prior && prior !== question.digest) return unavailable;
          const task = await publishRefereeDocument(exchange, {
            task_id: question.taskId,
            operation: REFEREE_OP_I002_DEVELOPMENT,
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
          if (!task.ok) return unavailable;
          question.bindNonce(task.value.nonce);
          selectedEvidence.set(entry, question.digest);
          judgment = { question, host: hostId };
          return { ok: true, message: `material reassessment task ${question.taskId}` };
        } finally {
          await opened.value.close();
        }
      });
    },
    available(taskId, hostId) {
      return (
        (hosts.has(hostId) && active?.taskId === taskId && active.isOpen()) ||
        (judgment?.host === hostId && judgment.question.taskId === taskId)
      );
    },
    submit({ task, hostId, vouch }) {
      return exclusive(async () => {
        if (task.operation === REFEREE_OP_I002_DEVELOPMENT) {
          const current = judgment;
          if (
            !current ||
            current.host !== hostId ||
            task.campaign_id !== config.campaignId ||
            current.question.taskId !== task.task_id ||
            task.document["context_digest"] !== current.question.digest
          )
            return unavailable;
          judgment = undefined;
          pendingDevelopment = await current.question.judge(vouch);
          return {
            ok: true,
            message: pendingDevelopment
              ? "the supported judgment awaits the next eligible player finish"
              : "the answer establishes no development",
          };
        }
        if (
          !hosts.has(hostId) ||
          task.campaign_id !== config.campaignId ||
          task.operation !== REFEREE_OP_PC_COLLECTION_EXECUTION
        )
          return unavailable;
        const opened = await CanonicalCampaign.open(config.campaignDir);
        if (!opened.ok) return unavailable;
        const { store } = opened.value;
        try {
          if (store.head().campaign_id !== config.campaignId) return unavailable;
          const old = store.getFact(refereeDecisionKey(task.task_id));
          if (old && store.lookupReceipt(refereeDecisionIntentId(task.task_id))) {
            const proof = await vouch();
            const decision = CollectionExecutionObservationSchema.safeParse(old.value);
            return proof &&
              decision.success &&
              proof.host_id === decision.data.host.host_id &&
              proof.claimed_model === decision.data.host.claimed_model &&
              canonicalJson(proof.answer) === canonicalJson(decision.data.decision)
              ? retained
              : unavailable;
          }
          const capture = active;
          if (
            !capture ||
            capture.taskId !== task.task_id ||
            task.document["context_digest"] !== capture.digest
          )
            return unavailable;
          const result = await capture.submit(store, vouch);
          if (result.ok) return retained;
          if (result.error.code === "UNKNOWN_OUTCOME")
            return {
              ok: false,
              message:
                "the observation outcome is unknown; retry the identical answer to reconcile",
            };
          return unavailable;
        } finally {
          await opened.value.close();
        }
      });
    },
  };

  return {
    referee,
    async beforeDispatch() {
      if (hosts.size === 0) return;
      await exclusive(() => {
        sequence++;
        active?.close();
        active = undefined;
        interaction = undefined;
      });
    },
    finished(store: FileCampaignStore, finish: NativeCollectionFinish, sessionId?: string) {
      if (!finish.fresh || hosts.size === 0 || uid === undefined) return;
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
      judgment = undefined;
      pendingDevelopment = undefined;
      sequence++;
      active?.close();
      active = undefined;
    },
  };
}
