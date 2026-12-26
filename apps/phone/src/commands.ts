import { randomBytes } from "node:crypto";
import { chmodSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PhoneConfig } from "./config.ts";

/**
 * The player lane's CLOSED command set. A request names one of these commands and values for ITS options only; the argument vector is
 * built here from the configured campaign, never from the request, so the request cannot name a campaign, a directory, a role, a
 * permission, an identity of another lane, an "already confirmed" flag or any option that is not listed. There is no shell, no
 * free-text command and no file path from the phone: a pasted setting is written to a fresh owner-only file the server names.
 */
type Kind = "id" | "int" | "unit" | "attention" | "words" | "whole";
interface Spec {
  /** option → kind of value */
  readonly options: Readonly<Record<string, Kind>>;
  readonly optional?: readonly string[];
  /** the command reads one pasted setting document (`--setup <file>` is set by the server) */
  readonly setup?: true;
}

const ID = /^[A-Za-z0-9._:-]{1,128}$/;
const INT = /^(0|[1-9][0-9]{0,8})$/;
const UNIT = /^[A-Za-z0-9._ :-]{1,64}$/;
/**
 * What the player said they look at or how: bounded plain text, delivered to the GM scene host as DATA. No control character, no leading
 * hyphen (it travels as one argv element and must never read as an option), no surrounding whitespace (the context builder requires it).
 */
const ATTENTION = /^[^\p{Cc}\s-](?:[^\p{Cc}]{0,238}[^\p{Cc}\s])?$/u;
const VALUE: Record<Kind, RegExp> = {
  id: ID,
  int: INT,
  unit: UNIT,
  attention: ATTENTION,
  // the player's words for where to go: the same bounded plain text as attention
  words: ATTENTION,
  // a campaign's clock is not bounded by the nine digits of a quantity
  whole: /^(0|[1-9][0-9]{0,15})$/,
};

export const PLAYER_COMMANDS: Readonly<Record<string, Spec>> = {
  status: { options: {} },
  "locality-status": { options: {} },
  "character-status": { options: {} },
  "establish-locality": { options: {}, setup: true },
  "author-character": {
    options: { world: "id", locus: "id", "player-character": "id", "referee-wait": "int" },
    optional: ["referee-wait"],
  },
  "establish-character-locus": {
    options: { "player-character": "id", "referee-wait": "int" },
    optional: ["referee-wait"],
  },
  "initialize-time": { options: {}, setup: true },
  // R-5: the player's own words for the one unresolved handling cycle (typed at the console prompt, never in this request)
  "clarify-collection-cycle": {
    options: { "player-character": "id", "referee-wait": "int" },
    optional: ["referee-wait"],
  },
  // H1: the delegated choice of the same branch (the scope is committed in the retained stage identity, never in this request)
  "delegate-collection-cycle": {
    options: { "player-character": "id", "referee-wait": "int" },
    optional: ["referee-wait"],
  },
  "prepare-collection": { options: {}, setup: true },
  "declare-closed-setting": { options: {}, setup: true },
  "attest-cycle": {
    options: { mechanism: "id", "referee-wait": "int" },
    optional: ["referee-wait"],
  },
  collect: {
    options: {
      world: "id",
      source: "id",
      reserve: "id",
      amount: "int",
      "quantity-unit": "unit",
      mechanism: "id",
      basis: "id",
    },
  },
  "collect-continue": { options: { "referee-wait": "int" }, optional: ["referee-wait"] },
  "collect-finish": { options: {} },
  cease: { options: {} },
  "settle-collection-lapse": { options: {} },
  "observe-surroundings": {
    options: { "player-character": "id", "referee-wait": "int", attention: "attention" },
    optional: ["referee-wait", "attention"],
  },
  "go-to-known-place": {
    options: { words: "words", "referee-wait": "int" },
    optional: ["referee-wait"],
  },
  // offered, like the one above, only by a deployment that lists the travel host
  "finish-journey": { options: {} },
  // offered only by a deployment that switched chat waiting on
  wait: { options: { amount: "whole", unit: "unit", clock: "whole" } },
  reconcile: { options: {} },
};

export const MAX_SETUP_BYTES = 64 * 1024;
const MAX_REFEREE_WAIT = 3600;

export interface BuiltCommand {
  readonly argv: readonly string[];
  /** removes the pasted setting file (idempotent) */
  readonly cleanup: () => void;
}

export type BuildResult =
  | { readonly ok: true; readonly value: BuiltCommand }
  | { readonly ok: false; readonly reason: string };

export interface CommandRequest {
  readonly command: unknown;
  readonly options?: unknown;
  readonly setup?: unknown;
}

/** Validates a phone request against the closed set and builds the argument vector the shipped CLI parses (it re-validates strictly). */
export function buildPlayerCommand(config: PhoneConfig, request: CommandRequest): BuildResult {
  const name = typeof request.command === "string" ? request.command : "";
  const offered =
    Object.hasOwn(PLAYER_COMMANDS, name) &&
    (name !== "wait" || !!config.chatWait) &&
    (name !== "finish-journey" || config.refereeHostIds.includes("gm-travel"));
  const spec = offered ? PLAYER_COMMANDS[name] : undefined;
  if (!spec) return { ok: false, reason: "that is not a command this front end offers" };
  const given =
    request.options && typeof request.options === "object" && !Array.isArray(request.options)
      ? (request.options as Record<string, unknown>)
      : {};
  for (const key of Object.keys(given))
    if (!Object.hasOwn(spec.options, key))
      return { ok: false, reason: `option ${key} is not accepted` };
  const argv: string[] = [
    name,
    "--campaign",
    config.campaignDir,
    "--campaign-id",
    config.campaignId,
    "--operator-dir",
    config.operatorDir,
  ];
  for (const [option, kind] of Object.entries(spec.options)) {
    const raw = given[option];
    if (raw === undefined || raw === "") {
      if (spec.optional?.includes(option)) continue;
      return { ok: false, reason: `option ${option} is required` };
    }
    if (typeof raw !== "string" || !VALUE[kind].test(raw))
      return { ok: false, reason: `option ${option} is not valid` };
    if (option === "referee-wait" && Number(raw) > MAX_REFEREE_WAIT)
      return { ok: false, reason: "referee-wait is too long" };
    argv.push(`--${option}`, raw);
  }
  if (!spec.setup) {
    if (request.setup !== undefined)
      return { ok: false, reason: "that command reads no setting document" };
    return { ok: true, value: { argv, cleanup: () => undefined } };
  }
  const text = request.setup;
  if (
    typeof text !== "string" ||
    text.trim() === "" ||
    Buffer.byteLength(text, "utf8") > MAX_SETUP_BYTES
  )
    return { ok: false, reason: "paste the setting document (JSON, at most 64 KB)" };
  try {
    JSON.parse(text);
  } catch {
    return { ok: false, reason: "the pasted setting is not valid JSON" };
  }
  mkdirSync(config.setupDir, { recursive: true, mode: 0o700 });
  chmodSync(config.setupDir, 0o700);
  const file = join(config.setupDir, `${randomBytes(16).toString("hex")}.json`);
  writeFileSync(file, text, { mode: 0o600, flag: "wx" });
  chmodSync(file, 0o600);
  return {
    ok: true,
    value: {
      argv: [...argv, "--setup", file],
      cleanup: () => rmSync(file, { force: true }),
    },
  };
}
