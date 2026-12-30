import {
  PcCollectionCommitmentSchema,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  extractionReserveCredit,
  type CanonicalTime,
  type OwnerFact,
} from "@immortalis/contracts";
import { PcCollectionAdapter, type CanonicalCampaign } from "@immortalis/engine";
import { journeyStage } from "../../../packages/operator/src/finish-journey.ts";
import {
  characterStateOf,
  openCharacterCampaign,
  type CharacterState,
} from "./character-evidence.ts";
import type { PhoneConfig } from "./config.ts";

/**
 * The OWNER-GROUNDED, READ-ONLY account of the player's gathering, from one owner-verified open of the campaign: what the PC owner,
 * Production, Population and Temporal hold NOW. It replaces nothing an owner decides and carries no cache: it is recomputed from canon
 * every time, so a stale receipt of an earlier request can never be presented as the current state. A status string is never evidence.
 *
 * It names the PHASE of the player's latest attempt and nothing about WHY an attempt was not admitted (the reach and scene readings are
 * sealed owner evidence, and a refusal says nothing about its cause): "NOT_ADMITTED" is the same whether the material was out of reach,
 * the scene was not closed or Population refused. No source or Reserve quantity is read: those belong to their owners and to no
 * player-facing account of this route.
 */
/** the quantity an attempt asked for, exactly as its commitment-of-record holds it (what an adopting goal is compared with) */
export interface AttemptQuantity {
  readonly amount: number;
  readonly unit: string;
}
export type PlayPhase =
  /** no gathering attempt of the character is on record */
  | { readonly phase: "NO_ATTEMPT" }
  /** the player's willingness is committed; the reach reading and Production's admission have not happened */
  | { readonly phase: "COMMITTED"; readonly act_id: string; readonly quantity: AttemptQuantity }
  /** the owners did not admit the work (a denial, or a reach reading that did not establish access); nothing was gathered */
  | { readonly phase: "NOT_ADMITTED"; readonly act_id: string; readonly quantity: AttemptQuantity }
  /** Production admitted the work; canonical time has not yet reached its earned completion */
  | {
      readonly phase: "IN_FLIGHT";
      readonly act_id: string;
      readonly quantity: AttemptQuantity;
      readonly completes_at: CanonicalTime;
    }
  /** the work reached its earned completion and the Reserve inflow is credited */
  | {
      readonly phase: "COMPLETED" | "FAILED";
      readonly act_id: string;
      readonly quantity: AttemptQuantity;
      readonly requested_quantity: AttemptQuantity;
      readonly duration: CanonicalTime | null;
    }
  /** the work stopped and credited no goods (cessation or settled lapse) */
  | { readonly phase: "STOPPED"; readonly act_id: string; readonly quantity: AttemptQuantity }
  /** the work is held and needs the operator or an owner-backed reconcile; nothing this account can settle */
  | { readonly phase: "HELD"; readonly act_id: string; readonly quantity: AttemptQuantity };

export type PlayRead =
  | {
      readonly kind: "OPEN";
      readonly time: CanonicalTime | null;
      readonly attempts: number;
      readonly latest: PlayPhase;
      /** set once the character has left the starting place; no destination, travel time or arrival is ever stated here */
      readonly left_starting_place?: true;
      /** WAIT-CHAT-1: an unfinished remainder is held, so the clock is not told */
      readonly time_unfinished?: true;
      /** ARRIVE-CHAT-1: the character's own journey may be carried on, by the player's choice */
      readonly journey?: ReturnType<typeof journeyStage>;
    }
  | { readonly kind: "UNAVAILABLE"; readonly detail: string };

const BUILD_ID = "immortalis-chat-play-readback";
const COMMITMENT_KEY = /^pc\/([^/]+)\/collection\/([^/]+)\/commitment$/;

/**
 * The play state of an open campaign, using the character reconciliation from the same verified read.
 * Before binding, only the campaign's clock and absence of an attempt can be read.
 */
export function playOf(
  campaign: CanonicalCampaign,
  character: CharacterState,
  facts: readonly OwnerFact[],
  config?: Pick<PhoneConfig, "chatWait" | "refereeHostIds">,
): PlayRead {
  if (character.kind === "BLOCKED") return playIdentityUnavailable();
  if (character.kind === "UNAVAILABLE") return playUnavailable(false);
  const pc = character.kind === "BOUND" ? character.pc_id : null;
  if (pc === null && campaign.binding()) return playIdentityUnavailable();

  const clock = campaign.store.getFact(TEMPORAL_STATE_KEY);
  const state = clock ? TemporalStateSchema.safeParse(clock.value) : undefined;
  // where setting off is offered, so is finishing: the readout says when, and a held remainder is not told
  const travels = !!config?.refereeHostIds.includes("gm-travel");
  const held =
    (travels || !!config?.chatWait) && !!state?.success && state.data.continuation !== null;
  const time = state?.success && !held ? state.data.canonical_time : null;
  const stage = travels && pc !== null ? journeyStage(campaign, pc) : undefined;
  const unfinished = {
    ...(held ? { time_unfinished: true as const } : {}),
    ...(stage ? { journey: stage } : {}),
  };
  if (pc === null)
    return { kind: "OPEN", time, attempts: 0, latest: { phase: "NO_ATTEMPT" }, ...unfinished };
  const left =
    character.kind === "BOUND" && character.left_starting_place
      ? { left_starting_place: true as const, ...unfinished }
      : unfinished;
  const adapter = new PcCollectionAdapter(campaign.store);
  const commitments = facts
    .filter((f) => {
      const m = COMMITMENT_KEY.exec(f.key);
      return m !== null && m[1] === pc;
    })
    .map((f) => ({ fact: f, parsed: PcCollectionCommitmentSchema.safeParse(f.value) }))
    .filter((c) => c.parsed.success);
  if (commitments.length === 0)
    return { kind: "OPEN", time, attempts: 0, latest: { phase: "NO_ATTEMPT" }, ...left };
  // the latest attempt is the one with the highest commit revision (a real order); never an identifier's spelling
  const byRevision = commitments
    .map((c) => ({
      act: c.parsed.data!.act_id,
      revision: campaign.store.lookupReceipt(c.fact.provenance.intent_id)?.revision ?? 0,
    }))
    .sort((a, b) => a.revision - b.revision);
  const act = byRevision.at(-1)!.act;
  const asked = commitments.find((c) => c.parsed.data!.act_id === act)!.parsed.data!.intent
    .quantity;
  const quantity: AttemptQuantity = { amount: asked.amount, unit: asked.unit };
  const attempts = commitments.length;
  const reach = adapter.reach(pc, act);
  const hold = adapter.hold(pc);
  const occ = adapter.occupancyState(pc);
  const extraction = adapter.extraction(pc, act);
  let latest: PlayPhase;
  const ruling = reach?.value.answer.ruling;
  const work = adapter.work(pc, act)?.value;
  if ((extraction && adapter.closed(pc, act)) || (ruling?.failed && !ruling.duration))
    latest = {
      phase: ruling?.failed ? "FAILED" : "COMPLETED",
      act_id: act,
      quantity: extraction
        ? extractionReserveCredit(extraction.value)
        : { amount: 0, unit: quantity.unit },
      requested_quantity: quantity,
      duration:
        work?.derivation.causal_duration ??
        (ruling?.duration === 0 && time ? { unit: time.unit, value: 0 } : null),
    };
  else if (hold.state === "IN_FLIGHT" && hold.act_id === act && extraction)
    latest = {
      phase: "IN_FLIGHT",
      act_id: act,
      quantity,
      completes_at: extraction.value.timing.boundary.at,
    };
  else if (hold.state !== "NONE") latest = { phase: "HELD", act_id: act, quantity };
  else if (occ.state === "RELEASED" && occ.act_id === act)
    latest =
      occ.why === "DENIED"
        ? { phase: "NOT_ADMITTED", act_id: act, quantity }
        : { phase: "STOPPED", act_id: act, quantity: { amount: 0, unit: quantity.unit } };
  else if (
    reach !== undefined &&
    reach.value.verdict === "NOT_REACHABLE" &&
    !ruling?.failed &&
    !extraction
  )
    latest = { phase: "NOT_ADMITTED", act_id: act, quantity };
  else latest = { phase: "COMMITTED", act_id: act, quantity };
  return { kind: "OPEN", time, attempts, latest, ...left };
}

/** What a play read says when the campaign could not be opened: the same two accounts whoever asked (a setting is absent, or the package is not readable now). */
export const playUnavailable = (
  noSetting: boolean,
): Extract<PlayRead, { readonly kind: "UNAVAILABLE" }> => ({
  kind: "UNAVAILABLE",
  detail: noSetting
    ? "no setting is established yet"
    : "the campaign cannot be read now (a command may be running)",
});

export const PLAY_IDENTITY_UNVERIFIED = "the campaign or active character could not be verified";

export const playIdentityUnavailable = (): Extract<PlayRead, { kind: "UNAVAILABLE" }> => ({
  kind: "UNAVAILABLE",
  detail: PLAY_IDENTITY_UNVERIFIED,
});

/** Reads the player's gathering state. A lock held by a running command, an unverifiable package or an unreadable record is UNAVAILABLE. */
export async function readPlay(config: PhoneConfig): Promise<PlayRead> {
  try {
    const open = await openCharacterCampaign(config, BUILD_ID, true);
    if (!open.ok) {
      if (open.state.kind === "BLOCKED") return playIdentityUnavailable();
      return playUnavailable(open.state.kind === "NO_SETTING");
    }
    const { campaign, pin, keep } = open;
    try {
      if (campaign.store.head().campaign_id !== config.campaignId) return playIdentityUnavailable();
      return await campaign.withReadVerification(async (freshVerification) => {
        const facts = campaign.store.listFacts();
        const violations = freshVerification();
        const character = characterStateOf(campaign, config, pin, keep, {
          facts,
          verify: () => violations,
        });
        return playOf(campaign, character, facts, config);
      });
    } finally {
      await campaign.close().catch(() => undefined);
    }
  } catch {
    return playUnavailable(false);
  }
}
