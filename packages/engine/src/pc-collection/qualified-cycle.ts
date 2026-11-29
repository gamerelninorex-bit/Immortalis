import { AsyncLocalStorage } from "node:async_hooks";
import type { CommitGroup } from "@immortalis/contracts";
import { sha256Canonical } from "../hash.ts";
import type { CampaignStore } from "../persistence/store.ts";
import { matchesAct1a1Answer } from "./authenticated-answer.ts";

const readings = new WeakMap<object, { campaignId: string; answer: unknown }>();

/** The existing campaign-bound cycle exchange verified this answer for its exact task and nonce. */
export function vouchedCycleReading(
  decision: Parameters<typeof matchesAct1a1Answer>[0],
  scope: Omit<Parameters<typeof matchesAct1a1Answer>[1], "operation">,
  hostKey: string,
): object | undefined {
  if (!matchesAct1a1Answer(decision, { ...scope, operation: "PC_COLLECTION_CYCLE" }, hostKey))
    return undefined;
  const reading = Object.freeze({});
  readings.set(reading, { campaignId: scope.campaignId, answer: structuredClone(decision.answer) });
  return reading;
}

export function readVouchedCycle(input: unknown, campaignId: string) {
  const item = typeof input === "object" && input !== null ? readings.get(input) : undefined;
  return item?.campaignId === campaignId ? item : undefined;
}

const publishing = new AsyncLocalStorage<{ digest: string; consumed: boolean }>();

/** A qualification can cross only this adapter's exact queued I-002 attestation commit. */
export function commitQualifiedCycle(store: CampaignStore, group: CommitGroup) {
  return publishing.run({ digest: sha256Canonical(group), consumed: false }, () =>
    store.commit(group),
  );
}

export function consumeQualifiedCycle(group: CommitGroup): boolean {
  const publication = publishing.getStore();
  if (!publication || publication.consumed || publication.digest !== sha256Canonical(group))
    return false;
  publication.consumed = true;
  return true;
}
