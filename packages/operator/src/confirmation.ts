import { canonicalJson } from "@immortalis/contracts";
import { randomBytes } from "node:crypto";
import {
  consumeOrdinaryAction,
  type OrdinaryAction,
  type OrdinaryVerb,
} from "./ordinary-action.ts";
import { consumeRequestEvidence } from "./request-evidence.ts";
import { consumeReviewEvidence } from "./review-evidence.ts";
import type { LocalOperatorSession } from "./session.ts";
import type { OperatorTerminal } from "./terminal.ts";

/**
 * The explicit, bounded confirmation of ONE exact choice, obtained from the operator's console.
 *
 * The service states the exact content of the choice (derived by the caller from current canonical state and the operator's own
 * input), draws a fresh unpredictable challenge, and accepts only the operator typing back, on the very next line, the verb and
 * that challenge exactly. A line typed before the challenge existed, a recorded "yes", free text, an LLM sentence, an empty line
 * or the end of input cannot match: they all decline. The two player choices use different verbs and different fresh challenges,
 * so the confirmation of the relocation is not, and cannot be presented as, the confirmation of the progression.
 *
 * The result is a one-time token that exists only if this function accepted a line: it is bound to the verb and to the exact
 * subject it was shown for, and is consumed by the first use. Nothing a caller (or a test) writes can stand for it, because it
 * is recognised by module-private identity.
 *
 * Not claimed: that a human typed the line. Anything able to write to the operator's console is the operator.
 */

export type ConfirmationVerb =
  | "relocate"
  | "collect"
  | "prepare-collection"
  | "initialize-time"
  | "capture-chronology"
  | "declare-closed-setting"
  | "cease"
  | "collect-finish"
  | "advance"
  | "null-advance"
  | "null-resume"
  | "pc-target-advance"
  | "pc-target-resume"
  | "establish-locality"
  | "establish-additional-source"
  | "establish-additional-locality"
  | "establish-corridor"
  | "establish-corridor-with-interval"
  | "retain-setup-author-link"
  | "establish-reserve"
  | "establish-population"
  | "establish-timed-governance"
  | "establish-local-demand"
  | "change-formation"
  | "change-office"
  | "keep-character"
  | "place-character"
  | "establish-character-locus"
  | "observe-surroundings"
  | "travel"
  | "wait"
  | "finish-journey"
  | "accept-clarification"
  | "accept-delegation";

export interface OperatorConfirmation {
  readonly verb: ConfirmationVerb;
  readonly subject: string;
}

const live = new WeakSet<object>();

/**
 * The ordinary chat request is already the attempt. Only a private, exact-action capability at the trusted adapter can replace
 * its redundant console challenge. An invalid capability declines; it never falls back to a different choice or a hidden typed reply.
 * Without one, the existing console flow is unchanged. Mandatory generating-owner acceptances do not call this helper.
 */
export async function requestOrdinaryConfirmation(
  terminal: OperatorTerminal,
  verb: OrdinaryVerb,
  subject: string,
  shown: readonly string[],
  use:
    | {
        readonly token: OrdinaryAction;
        readonly session: LocalOperatorSession;
        readonly action: unknown;
        /** the trusted dispatch identity a delayed capability was minted for (absent for a direct command) */
        readonly dispatchRef?: string;
      }
    | undefined,
): Promise<OperatorConfirmation | null> {
  if (!use) return requestOperatorConfirmation(terminal, verb, subject, shown);
  if (!consumeOrdinaryAction(use.token, use.session, verb, use.action, use.dispatchRef))
    return null;
  const token: OperatorConfirmation = Object.freeze({ verb, subject });
  live.add(token);
  return token;
}

/** The canonical text of what a confirmation is bound to. */
export const subjectOf = (content: unknown): string => canonicalJson(content);

export async function requestOperatorConfirmation(
  terminal: OperatorTerminal,
  verb: ConfirmationVerb,
  subject: string,
  shown: readonly string[],
  proposal?: unknown,
): Promise<OperatorConfirmation | null> {
  if (terminal.authorize) {
    const evidence = await terminal.authorize({
      verb,
      subject,
      shown,
      ...(proposal ? { proposal } : {}),
    });
    if (evidence) {
      if (!consumeRequestEvidence(evidence, verb, subject)) return null;
      const token = Object.freeze({ verb, subject });
      live.add(token);
      return token;
    }
    if (!terminal.review) return null;
  }
  if (terminal.review) {
    const evidence = await terminal.review({
      verb,
      subject,
      shown,
      ...(proposal ? { proposal } : {}),
    });
    if (!evidence || !consumeReviewEvidence(evidence, verb, subject)) return null;
    const token = Object.freeze({ verb, subject });
    live.add(token);
    return token;
  }
  const challenge = randomBytes(6).toString("hex");
  const phrase = `${verb} ${challenge}`;
  for (const line of shown) terminal.say(line);
  terminal.say(`To confirm, type exactly "${phrase}". Anything else declines.`);
  const typed = await terminal.ask(">");
  if (typed === null || typed.trim() !== phrase) return null;
  const token: OperatorConfirmation = Object.freeze({ verb, subject });
  live.add(token);
  return token;
}

/** True exactly once for a token this module issued, for the verb and subject it was issued for. */
export function consumeConfirmation(
  token: OperatorConfirmation,
  verb: ConfirmationVerb,
  subject: string,
): boolean {
  if (!live.has(token) || token.verb !== verb || token.subject !== subject) return false;
  live.delete(token);
  return true;
}

export type OperatorDecision =
  | { readonly kind: "CONFIRMED"; readonly confirmation: OperatorConfirmation }
  | { readonly kind: "LINE"; readonly line: string }
  | { readonly kind: "END_OF_INPUT" };

/**
 * The same confirmation as `requestOperatorConfirmation`, for a console decision that has ONE other lawful answer (revising what was
 * shown). The service states the exact content, draws a fresh unpredictable challenge, and reads the very next line: the verb and that
 * challenge typed back exactly is the confirmation (a one-time token, module-private, bound to the verb and the exact subject shown);
 * any other line is returned untouched for the caller to judge as its alternative, and is never a confirmation; the end of input is
 * returned as such and is a decline. A pre-typed, stale, recorded or free-text line cannot match a challenge that did not exist yet.
 */
export async function requestOperatorDecision(
  terminal: OperatorTerminal,
  verb: ConfirmationVerb,
  subject: string,
  shown: readonly string[],
  otherwise: string,
  interpretation?: unknown,
): Promise<OperatorDecision> {
  if (terminal.authorize) {
    const evidence = await terminal.authorize({
      verb,
      subject,
      shown,
      ...(interpretation ? { interpretation } : {}),
    });
    if (evidence) {
      if (!consumeRequestEvidence(evidence, verb, subject)) return { kind: "END_OF_INPUT" };
      const token = Object.freeze({ verb, subject });
      live.add(token);
      return { kind: "CONFIRMED", confirmation: token };
    }
    if (!terminal.review) return { kind: "END_OF_INPUT" };
  }
  if (terminal.review) {
    const evidence = await terminal.review({
      verb,
      subject,
      shown,
      ...(interpretation ? { interpretation } : {}),
    });
    if (!evidence || !consumeReviewEvidence(evidence, verb, subject))
      return { kind: "END_OF_INPUT" };
    const token = Object.freeze({ verb, subject });
    live.add(token);
    return { kind: "CONFIRMED", confirmation: token };
  }
  const challenge = randomBytes(6).toString("hex");
  const phrase = `${verb} ${challenge}`;
  for (const line of shown) terminal.say(line);
  terminal.say(`To confirm, type exactly "${phrase}". ${otherwise}`);
  const typed = await terminal.ask(">");
  if (typed === null) return { kind: "END_OF_INPUT" };
  if (typed.trim() !== phrase) return { kind: "LINE", line: typed };
  const token: OperatorConfirmation = Object.freeze({ verb, subject });
  live.add(token);
  return { kind: "CONFIRMED", confirmation: token };
}
