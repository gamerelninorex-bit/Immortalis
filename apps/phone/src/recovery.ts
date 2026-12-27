import {
  CanonicalTimeSchema,
  REFEREE_OP_OBSERVATION,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  accessEventKey,
  accessPacketKey,
  observationTransactionId,
  temporalTransactionKey,
  type CanonicalTime,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  RefereeAdjudicationAdapter,
  canonicalEqual,
  formObservedPacket,
  observationEventId,
  verifyEpistemicIntegrity,
} from "@immortalis/engine";

import { lstatSync } from "node:fs";
import { join } from "node:path";
import { bindingProblems, releaseProblems } from "../../../packages/operator/src/original-pc.ts";
import {
  authorizePlayerViewHost,
  playerViewDir,
  playerViewSecretPath,
  readPlayerViewConfig,
  readPlayerViewSecretFile,
} from "../../../packages/operator/src/player-view-exchange.ts";
import { sceneHostBound } from "../../../packages/operator/src/scene-resolution.ts";
import { runPlayerViewBindCli } from "../../../packages/operator/src/player-view-mcp.ts";
import {
  CHARACTER_COMMAND,
  openCharacterCampaign,
  validCharacterIdentity,
  type CharacterIdentity,
  type characterOutcome,
  type readCharacter,
} from "./character-evidence.ts";
import {
  captureCollection,
  readActionBinding,
  readDispatchLink,
  runCollectionOperation,
  validCollectionIdentity,
  type CollectionIdentity,
} from "./collection-recovery.ts";
import type { PhoneConfig } from "./config.ts";
import { localityGroupId } from "./locality-evidence.ts";
import { finishRetainedRemoval, readRetainedFile, replaceRetainedFile } from "./retained-file.ts";
import type { StageOutcome } from "./route-evidence.ts";
import { validStageIdentity, type StageIdentity } from "./route-stages.ts";
import {
  validSetupIdentity,
  type SetupIdentity,
  type campaignSetting,
  type localityEvidence,
  type setupEvidence,
} from "./setup-recovery.ts";

/**
 * The chat adapter's trusted pending-operation record (BLUE R3). A player action that may change canon is written here, atomically and
 * BEFORE it is dispatched, with the identity needed to find out later what became of it; it is removed only when the action ended with a
 * definite outcome or when OWNER-SIDE evidence about THAT action shows it settled. It survives a restart, so a lost confirmed outcome
 * keeps every other mutation blocked until the same operation is resolved. If the record cannot be maintained, nothing is dispatched.
 *
 * It is the adapter's own bookkeeping file in the operator directory (never an owner fact, never model-readable, never a model-written
 * value): it holds identities, validated closed command options and the original document for the two document-derived setup classes.
 * It retains no typed authoring replies or keep secret.
 */
export const PENDING_FORMAT = "immortalis-chat-pending-operation";

/**
 * How many answers the shipped observation asks a host for at one basis before it gives up (its own bound, mirrored here: a host's answer
 * that is set aside is asked again as the next attempt, and the answer that finally lands is retained under THAT attempt's task identity).
 * A test pins this to the shipped command's own constant.
 */
export const OBSERVATION_ATTEMPTS = 5;

export interface ObservationIdentity {
  readonly pc_id: string;
  readonly basis: CanonicalTime;
  /** the attempt-0 task identity (kept for the record's readers) */
  readonly task_id: string;
  /** the task identity of EVERY attempt the shipped command may ask at this basis, captured together before dispatch */
  readonly task_ids: readonly string[];
  readonly event_id: string;
}

export interface PendingOperation {
  readonly format: typeof PENDING_FORMAT;
  readonly format_version: 1;
  readonly campaign_id: string;
  readonly run_id: string;
  /** Original exact request dispatch, retained across recovery run identities. */
  readonly request_run_id?: string;
  readonly command: string;
  readonly options: Readonly<Record<string, string>>;
  readonly dispatched_at: number;
  /** DISPATCHED: no definite outcome has been recorded (a restart finds it so); UNCERTAIN: the run itself ended unknown */
  readonly state: "DISPATCHED" | "UNCERTAIN";
  /** why it is still blocked, in plain words (null until a recovery attempt fails) */
  readonly blocker: string | null;
  /** the original observation's basis and record identities, captured before dispatch (observation only) */
  readonly identity: ObservationIdentity | null;
  /** The original collection/ledger identities. Absent in older records, which remain blocked rather than being guessed. */
  readonly collection?: CollectionIdentity | null;
  /** Exact pinned input for the document-derived setup classes and the ORIGINAL locality setup; absent legacy records stay blocked. */
  readonly setup?: SetupIdentity | null;
  /** The exact staged operation of the player's ORIGINAL character (keep and release, or placement); a console-run record carries none. */
  readonly character?: CharacterIdentity | null;
  /**
   * The exact stage of the collection-preparation route this operation is (physical location, chronology, the player's handling duration,
   * the preparation, the declaration, or the finishing stage), with every document, word and version it was dispatched with; a page-run or
   * console record carries none. Never consent: the human confirms each stage afresh at the trusted terminal.
   */
  readonly stage?: StageIdentity | null;
  /**
   * The trusted dispatch identity of a DELAYED collection (Initial Locality Bootstrap v0.9): persisted with the launch frame BEFORE the
   * command starts, so a crash anywhere afterwards can be reconciled by this exact dispatch_ref and never by matching a quantity. Only a
   * `collect` carries it. It is workflow bookkeeping, never consent and never authority by itself.
   */
  readonly dispatch?: DispatchFrame | null;
}

export interface DispatchFrame {
  readonly dispatch_ref: string;
  readonly grant_id: string;
  /** the digest of the complete ActionBinding this dispatch was authorized with */
  readonly binding_digest: string;
}

const validDispatchFrame = (command: unknown, v: unknown): boolean =>
  command === "collect" &&
  record(v) &&
  Object.keys(v).length === 3 &&
  typeof v["dispatch_ref"] === "string" &&
  v["dispatch_ref"].length > 0 &&
  typeof v["grant_id"] === "string" &&
  v["grant_id"].length > 0 &&
  typeof v["binding_digest"] === "string" &&
  HEX64_RE.test(v["binding_digest"]);
const HEX64_RE = /^[0-9a-f]{64}$/;

/** one record per campaign: the operator directory may serve several, and one campaign's block is never another's */
export const pendingPath = (config: PhoneConfig): string =>
  join(config.operatorDir, `chat-pending-operation.${config.campaignId}.json`);

export type PendingRead =
  | { readonly kind: "NONE" }
  | { readonly kind: "UNREADABLE" }
  | { readonly kind: "PENDING"; readonly pending: PendingOperation };

const record = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);

const HEX64 = /^[0-9a-f]{64}$/;
const validIdentity = (v: unknown): boolean =>
  record(v) &&
  typeof v["pc_id"] === "string" &&
  typeof v["event_id"] === "string" &&
  typeof v["task_id"] === "string" &&
  CanonicalTimeSchema.safeParse(v["basis"]).success &&
  Array.isArray(v["task_ids"]) &&
  v["task_ids"].length === OBSERVATION_ATTEMPTS &&
  v["task_ids"].every((t) => typeof t === "string" && HEX64.test(t)) &&
  v["task_ids"][0] === v["task_id"];

export function readPending(config: PhoneConfig): PendingRead {
  try {
    const text = readRetainedFile(pendingPath(config));
    if (text === null) return { kind: "NONE" };
    const v: unknown = JSON.parse(text);
    if (
      !record(v) ||
      v["format"] !== PENDING_FORMAT ||
      v["format_version"] !== 1 ||
      v["campaign_id"] !== config.campaignId ||
      typeof v["run_id"] !== "string" ||
      (v["request_run_id"] !== undefined && typeof v["request_run_id"] !== "string") ||
      typeof v["command"] !== "string" ||
      !record(v["options"]) ||
      Object.values(v["options"]).some((x) => typeof x !== "string") ||
      typeof v["dispatched_at"] !== "number" ||
      (v["state"] !== "DISPATCHED" && v["state"] !== "UNCERTAIN") ||
      (v["blocker"] !== null && typeof v["blocker"] !== "string") ||
      !(v["identity"] === null || validIdentity(v["identity"])) ||
      !(
        v["collection"] === undefined ||
        v["collection"] === null ||
        validCollectionIdentity(v["collection"])
      ) ||
      !(
        v["setup"] === undefined ||
        v["setup"] === null ||
        validSetupIdentity(config, v["command"], v["setup"])
      ) ||
      !(
        v["character"] === undefined ||
        v["character"] === null ||
        (v["command"] === CHARACTER_COMMAND && validCharacterIdentity(v["character"]))
      ) ||
      !(
        v["stage"] === undefined ||
        v["stage"] === null ||
        validStageIdentity(config, v["command"], v["stage"])
      ) ||
      !(
        v["dispatch"] === undefined ||
        v["dispatch"] === null ||
        validDispatchFrame(v["command"], v["dispatch"])
      )
    )
      return { kind: "UNREADABLE" };
    return { kind: "PENDING", pending: v as unknown as PendingOperation };
  } catch {
    return { kind: "UNREADABLE" };
  }
}

/** False means publication was not acknowledged. The adapter must not dispatch on it. */
export function writePending(config: PhoneConfig, p: PendingOperation): boolean {
  return replaceRetainedFile(pendingPath(config), p);
}

export function clearPending(config: PhoneConfig): boolean {
  return finishRetainedRemoval(pendingPath(config), true);
}

// -- owner-side readback of an observation --------------------------------------------------------------------------------------

export type ObservationEvidence =
  | { readonly kind: "NONE" }
  | { readonly kind: "NEGATIVE" }
  | { readonly kind: "PARTIAL"; readonly detail: string }
  | { readonly kind: "COMPLETE" }
  | { readonly kind: "UNAVAILABLE"; readonly detail: string };

/** the seams a test may replace; the defaults read the real campaign through the engine's own owner-verified open */
export interface RecoveryDeps {
  readonly setupEvidence?: typeof setupEvidence;
  readonly localityEvidence?: typeof localityEvidence;
  readonly campaignSetting?: typeof campaignSetting;
  readonly captureObservation?: (
    config: PhoneConfig,
    pcId: string,
  ) => Promise<ObservationIdentity | null>;
  readonly observationEvidence?: (
    config: PhoneConfig,
    identity: ObservationIdentity,
  ) => Promise<ObservationEvidence>;
  readonly completeObservation?: typeof completeObservation;
  readonly captureCollection?: typeof captureCollection;
  readonly runCollection?: typeof runCollectionOperation;
  readonly readDispatchLink?: typeof readDispatchLink;
  readonly readActionBinding?: typeof readActionBinding;
  readonly characterOutcome?: typeof characterOutcome;
  readonly readCharacter?: typeof readCharacter;
  /** what became of ONE dispatched stage of the collection-preparation route (the owners' own records, read once) */
  readonly stageOutcome?: (config: PhoneConfig, id: StageIdentity) => Promise<StageOutcome>;
}

const BUILD = "immortalis-chat-recovery";

async function observationIdentity(
  config: PhoneConfig,
  campaign: CanonicalCampaign,
  pcId: string,
): Promise<ObservationIdentity | null> {
  const adapter = new RefereeAdjudicationAdapter(campaign.store);
  const taskIds: string[] = [];
  let basis: CanonicalTime | null = null;
  for (let attempt = 0; attempt < OBSERVATION_ATTEMPTS; attempt++) {
    const built = adapter.observationTask({ pc_id: pcId, attempt });
    if (!built.ok) return null;
    if (attempt === 0 && built.value.context.arrival) {
      const operatorUid = process.getuid?.();
      if (
        operatorUid === undefined ||
        !(await sceneHostBound(
          config.campaignId,
          { stateDir: config.operatorDir, operatorUid },
          true,
          config.refereeHostIds,
        ))
      )
        return null;
    }
    basis ??= built.value.context.observed_at;
    taskIds.push(built.value.task_id);
  }
  if (basis === null) return null;
  return {
    pc_id: pcId,
    basis,
    task_id: taskIds[0]!,
    task_ids: taskIds,
    event_id: observationEventId(pcId, basis),
  };
}

/**
 * Captures the identity of the observation a dispatch is about to attempt: the character, the canonical basis it would be made at and
 * the task and event identities derived from them. Taken BEFORE the command runs, so a later readback examines the ORIGINAL basis even if
 * the clock has since moved. null (no identity) means nothing may be dispatched.
 */
export async function captureObservation(
  config: PhoneConfig,
  pcId: string,
): Promise<ObservationIdentity | null> {
  const opened = await CanonicalCampaign.open(config.campaignDir, { buildId: BUILD });
  if (!opened.ok) return null;
  const c = opened.value;
  try {
    return c.store.head().campaign_id === config.campaignId
      ? await observationIdentity(config, c, pcId)
      : null;
  } catch {
    return null;
  } finally {
    await c.close().catch(() => undefined);
  }
}

/** The campaign's own active character, for a request that names none (A5-T travel). */
export async function captureActiveCharacter(config: PhoneConfig): Promise<string | null> {
  const opened = await CanonicalCampaign.open(config.campaignDir, { buildId: BUILD });
  if (!opened.ok) return null;
  const c = opened.value;
  try {
    return c.store.head().campaign_id === config.campaignId
      ? (c.binding()?.value.active_pc.entity_id ?? null)
      : null;
  } catch {
    return null;
  } finally {
    await c.close().catch(() => undefined);
  }
}

function readPlayerViewCredential(path: string): string | null {
  const entry = lstatSync(path, { throwIfNoEntry: false });
  if (entry === undefined) return null;
  const secret = entry.isFile() ? readPlayerViewSecretFile(path) : null;
  if (secret === null) throw new Error("the player-view credential cannot be read");
  return secret;
}

/** The trusted service can finish an unpublished same-actor bind through the existing operator action. */
export async function ensurePlayerViewBinding(
  config: PhoneConfig,
  note?: (message: string) => void,
): Promise<{ host: string; secretFile: string } | null> {
  const host = config.playerViewHostId;
  if (host === null) {
    note?.(
      "IMMORTALIS_PLAYER_VIEW_HOST_ID is not set: the earned Glance is disabled and every read returns the opaque refusal",
    );
    return null;
  }
  const uid = process.getuid?.();
  if (uid === undefined) return null;
  const params = { stateDir: config.operatorDir, campaignId: config.campaignId };
  const secretFile = playerViewSecretPath(params, host);
  try {
    const secret = readPlayerViewCredential(secretFile);
    const view = await readPlayerViewConfig(params, uid);
    if (
      !view.ok &&
      (view.error.code !== "NOT_CONFIGURED" ||
        lstatSync(join(playerViewDir(params), "config.json"), { throwIfNoEntry: false }))
    ) {
      note?.("the configured player-view binding cannot be verified");
      return null;
    }
    if (secret === null || !view.ok || !view.value.hosts.some((entry) => entry.host_id === host)) {
      const code = await runPlayerViewBindCli(
        [
          "--campaign",
          config.campaignDir,
          "--campaign-id",
          config.campaignId,
          "--host-id",
          host,
          "--operator-dir",
          config.operatorDir,
        ],
        { out: () => undefined, error: () => undefined },
      );
      if (code !== 0) {
        note?.(`the player-view host ${host} could not be bound (exit ${code}): see the preflight`);
        return null;
      }
    }
    return { host, secretFile };
  } catch {
    note?.("the player-view binding could not be read: see the preflight");
    return null;
  }
}

/** The original character and the player view must agree on the same verified campaign open. */
async function readOriginalObservation(
  config: PhoneConfig,
  host: string,
): Promise<ObservationIdentity | "needs-binding" | null> {
  const opened = await openCharacterCampaign(config, BUILD);
  if (!opened.ok) return null;
  const { campaign, pin, keep, stateDir, uid } = opened;
  try {
    if (campaign.store.head().campaign_id !== config.campaignId || keep === null) return null;
    const residue = campaign.store.residue;
    if (residue.journal_tail_bytes > 0 || residue.other_files.length > 0) return null;
    const binding = campaign.binding();
    if (!binding || binding.value.active_pc.entity_id !== keep.pc_id) return null;
    const { world, locus } = binding.value.coupling;
    // The coupled world and locus must be the retained original publications. These are keyed reads of the verified open.
    const pc = campaign.playerCharacter(keep.pc_id);
    const profile = campaign.world(world.entity_id);
    const stationaryLocus = campaign.locus(world.entity_id, locus.entity_id);
    if (
      !pc ||
      profile?.value.reference_causal_basis.mode !== "ORIGINAL" ||
      profile.fact.provenance.group_id !== localityGroupId(pin, "world") ||
      stationaryLocus?.fact.provenance.group_id !== localityGroupId(pin, "locus") ||
      releaseProblems(config.campaignId, pc.fact, keep, campaign.store).length > 0 ||
      bindingProblems({ campaign, campaignId: config.campaignId, keep }, pc.fact).length > 0
    )
      return null;
    const params = { stateDir, campaignId: config.campaignId };
    const secret = readPlayerViewCredential(playerViewSecretPath(params, host));
    if (secret !== null) {
      const view = await authorizePlayerViewHost(params, uid, host, secret);
      if (view.ok)
        return view.value.pc_id === keep.pc_id
          ? await observationIdentity(config, campaign, keep.pc_id)
          : null;
      if (view.error.code !== "NOT_CONFIGURED" && view.error.code !== "HOST_UNKNOWN") return null;
    }
    return (await observationIdentity(config, campaign, keep.pc_id)) === null
      ? null
      : "needs-binding";
  } catch {
    return null;
  } finally {
    await campaign.close().catch(() => undefined);
  }
}

export async function captureOriginalObservation(
  config: PhoneConfig,
): Promise<ObservationIdentity | null> {
  const host = config.playerViewHostId;
  if (host === null) return null;
  const captured = await readOriginalObservation(config, host);
  if (captured !== "needs-binding") return captured;
  // The CLI takes its own campaign lock. Prove the opening before binding and capture the dispatch only from a freshly verified view.
  if (!(await ensurePlayerViewBinding(config))) return null;
  const verified = await readOriginalObservation(config, host);
  return verified === "needs-binding" ? null : verified;
}

/**
 * Every task identity a decision for THIS observation may be retained under: the identities captured before the command ran, and the same
 * attempts rebuilt now. A look that ran the GM scene step asked its perception question under an identity that includes the facts the
 * scene step published (a changed input is a new task), which cannot be known before the command runs. The recovery of an interrupted
 * command is the next thing that happens in the campaign (a pending operation blocks every other action), so the rebuilt identities are
 * those of the same basis; a decision is accepted only if it is for this campaign, character and recorded basis (checked by the callers).
 */
function observationTaskIds(adapter: RefereeAdjudicationAdapter, identity: ObservationIdentity) {
  const rebuilt = identity.task_ids.flatMap((_, attempt) => {
    const built = adapter.observationTask({ pc_id: identity.pc_id, attempt });
    return built.ok ? [built.value.task_id] : [];
  });
  return [...new Set([...identity.task_ids, ...rebuilt])];
}

/**
 * What the owners hold for THAT observation (the recorded basis, never the current one, read under every attempt's task identity): nothing
 * at all; a retained negative reading (the final word at that basis); a retained affirmative reading, an earned event or a packet without
 * the rest of the formation (a partial write that the same command completes by identity, or fails to and stays blocked); or the event,
 * the packet AND the sealed Temporal transaction all formed with the Epistemic owner's own verification clean.
 */
export async function observationEvidence(
  config: PhoneConfig,
  identity: ObservationIdentity,
): Promise<ObservationEvidence> {
  const opened = await CanonicalCampaign.open(config.campaignDir, { buildId: BUILD });
  if (!opened.ok)
    return { kind: "UNAVAILABLE", detail: `the campaign did not open: ${opened.error.code}` };
  const c = opened.value;
  try {
    if (c.store.head().campaign_id !== config.campaignId)
      return { kind: "UNAVAILABLE", detail: "the campaign identity does not match" };
    const adapter = new RefereeAdjudicationAdapter(c.store);
    // the answer that landed is retained under the task identity of the attempt that produced it: every attempt asked at this basis is read
    const decisions = observationTaskIds(adapter, identity).flatMap((id) => {
      const d = adapter.decision(id);
      return d &&
        d.value.operation === REFEREE_OP_OBSERVATION &&
        d.value.campaign_id === config.campaignId &&
        d.value.subject.pc_id === identity.pc_id &&
        canonicalEqual(d.value.input.observed_at, identity.basis)
        ? [d]
        : [];
    });
    const event = c.store.getFact(accessEventKey(identity.event_id));
    const packet = c.store.getFact(accessPacketKey(identity.event_id, identity.pc_id));
    // the sealed Temporal transaction is the last write of packet formation: a packet without it is a formation the same command finishes
    const sealed = c.store.getFact(
      temporalTransactionKey(observationTransactionId(identity.event_id)),
    );
    if (
      event &&
      packet &&
      sealed &&
      decisions.some((d) => d.value.verdict === "OBSERVATION_ESTABLISHED")
    ) {
      const problems = verifyEpistemicIntegrity(c.store);
      return problems.length === 0
        ? { kind: "COMPLETE" }
        : {
            kind: "UNAVAILABLE",
            detail: "the Epistemic owner's integrity check reports violations (store-wide)",
          };
    }
    // the detail is deliberately neutral: it reaches the assistant, and what a half-formed observation holds is sealed referee material
    if (event || packet || sealed)
      return { kind: "PARTIAL", detail: "the observation's owner records are incomplete" };
    if (decisions.some((d) => d.value.verdict === "OBSERVATION_ESTABLISHED"))
      return { kind: "PARTIAL", detail: "the observation's owner records are incomplete" };
    if (decisions.length > 0) return { kind: "NEGATIVE" };
    return { kind: "NONE" };
  } catch {
    return { kind: "UNAVAILABLE", detail: "the owner readback failed" };
  } finally {
    await c.close().catch(() => undefined);
  }
}

/** Complete only the original retained affirmative decision through the existing owner's idempotent formation path. No CLI
 * re-selection of the current basis, confirmation, exchange publication or referee invocation occurs here. */
export async function completeObservation(
  config: PhoneConfig,
  identity: ObservationIdentity,
): Promise<ObservationEvidence> {
  const opened = await CanonicalCampaign.open(config.campaignDir, { buildId: BUILD });
  if (!opened.ok)
    return { kind: "UNAVAILABLE", detail: "the original observation cannot be opened" };
  try {
    const c = opened.value;
    if (c.store.head().campaign_id !== config.campaignId)
      return { kind: "UNAVAILABLE", detail: "the campaign identity does not match" };
    const adapter = new RefereeAdjudicationAdapter(c.store);
    const state = TemporalStateSchema.safeParse(c.store.getFact(TEMPORAL_STATE_KEY)?.value);
    if (
      c.binding()?.value.active_pc.entity_id !== identity.pc_id ||
      !state.success ||
      !canonicalEqual(state.data.canonical_time, identity.basis)
    )
      return { kind: "UNAVAILABLE", detail: "the original character or canonical basis changed" };
    const decisions = observationTaskIds(adapter, identity).flatMap((id) => {
      const d = adapter.decision(id);
      return d &&
        d.value.operation === REFEREE_OP_OBSERVATION &&
        d.value.campaign_id === config.campaignId &&
        d.value.subject.pc_id === identity.pc_id &&
        canonicalEqual(d.value.input.observed_at, identity.basis) &&
        d.value.verdict === "OBSERVATION_ESTABLISHED"
        ? [d]
        : [];
    });
    if (decisions.length !== 1)
      return {
        kind: "UNAVAILABLE",
        detail: "the original retained decision cannot be identified uniquely",
      };
    await formObservedPacket(c.store, decisions[0]!.fact.key);
  } catch {
    return { kind: "UNAVAILABLE", detail: "the original observation's owner completion failed" };
  } finally {
    await opened.value.close();
  }
  return observationEvidence(config, identity);
}
