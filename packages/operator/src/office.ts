import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, openSync, readFileSync } from "node:fs";
import { z } from "zod";
import {
  LegalPremiseSchema,
  OfficeActSchema,
  OfficeHolderChangeSchema,
  PLAYER_CHARACTER_BINDING_KEY,
  PlayerCharacterBindingSchema,
  StoredOfficeAuthorityLocusSchema,
  canonicalJson,
  fail,
  gipOfficeAuthorityLocusKey,
  gipOfficeHolderChangeKey,
  gipReadinessSealKey,
  namedActorExistenceBasisKey,
  ok,
  type CanonicalTime,
  type OfficeAct,
  type OfficeHolderChange,
  type Result,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  GipAdapter,
  groupRecordsAct,
  officeStateOf,
  planOfficeChange,
  readOpeningAttestation,
  sealIdOfBasis,
  type FsOps,
} from "@immortalis/engine";
import { OPERATOR_PUBLICATION_BASIS, OPERATOR_PUBLICATION_SECRECY } from "./commands.ts";
import { consumeConfirmation, requestOperatorConfirmation, subjectOf } from "./confirmation.ts";
import type { LedgerVersion } from "./ledger.ts";
import { OOC_BANNER } from "./ooc.ts";
import { LocalOperatorSession } from "./session.ts";
import type { OperatorTerminal } from "./terminal.ts";

/**
 * OFFICE-1 — the GM's console path for vacating an office, appointing to a vacant one or replacing its holder, and for reading
 * one office back.
 *
 * One strict file states ONE act. It is shown back whole, each rule relied on in the office's own words beside the ruling, and
 * typed for once. The publication identity is a hash of the campaign and the act, so one file is one act for good: after a crash
 * or a lost reply it finishes or reads back the original, and used again later it changes nothing and says so.
 */
export const OFFICE_ACT_FORMAT = "immortalis-office-act";
const OFFICE_ACT_FORMAT_VERSION = 1;
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const BUILD_ID = "immortalis-operator";

/** D9, in the brief's exact words. Shown whenever the campaign holds a seal. */
export const SEALED_FREIGHT_WARNING =
  "This campaign has a sealed freight opening. Its commands are already closed because a player character is bound. This change also ends the seal's remaining legal steps for good.";

const OfficeActFileSchema = z.strictObject({
  format: z.literal(OFFICE_ACT_FORMAT),
  format_version: z.literal(OFFICE_ACT_FORMAT_VERSION),
  act: OfficeActSchema,
});

export type OfficeStatusCode =
  | "OFFICE_CHANGED"
  | "OFFICE_REFUSED"
  | "OFFICE_OUTCOME_UNKNOWN"
  | "OFFICE_VERIFICATION_FAILED"
  | "OFFICE_REPORT"
  | "OFFICE_NOT_HELD"
  | "OFFICE_FILE_REFUSED"
  | "SESSION_UNAVAILABLE"
  | "DECLINED";

export interface OfficeResult {
  readonly status: OfficeStatusCode;
  readonly message: string;
  readonly code?: string;
  readonly details: readonly string[];
}

const MESSAGES: Record<OfficeStatusCode, string> = {
  OFFICE_CHANGED:
    "the act is committed and an owner-verified reopen of the package reads it back; it records your ruling, never that anyone chose, consented or knew",
  OFFICE_REFUSED: "the act was refused; this run changed nothing",
  OFFICE_OUTCOME_UNKNOWN:
    "the outcome of the write is not known; rerun the same command with the same file (with --reclaim-stale-lock if the package lock was left behind) to reconcile it by its original identity",
  OFFICE_VERIFICATION_FAILED:
    "what the reopened campaign holds could not be verified; the act is NOT reported committed",
  OFFICE_REPORT: "the office, and every holder it has had, in order",
  OFFICE_NOT_HELD: "this campaign holds no such office; nothing was changed",
  OFFICE_FILE_REFUSED:
    "the office file is not a complete, valid act in a regular file you own that nobody else can write; nothing was changed",
  SESSION_UNAVAILABLE: "the campaign cannot be opened for the local operator",
  DECLINED: "not confirmed; this run changed nothing",
};

const result = (
  status: OfficeStatusCode,
  details: readonly string[] = [],
  code?: string,
): OfficeResult => ({ status, message: MESSAGES[status], details, ...(code ? { code } : {}) });

/** Reads the file once, from one open descriptor; what was read is what is shown, confirmed and used. */
export function readOfficeActFile(path: string): Result<OfficeAct, "OFFICE_FILE_REFUSED"> {
  const refuse = (issues: string[]) =>
    fail("OFFICE_FILE_REFUSED", MESSAGES.OFFICE_FILE_REFUSED, { issues });
  try {
    const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const stat = fstatSync(fd);
      if (!stat.isFile() || stat.uid !== process.getuid?.() || (stat.mode & 0o022) !== 0)
        return refuse(["the file is not yours alone to write"]);
      if (stat.size > MAX_FILE_BYTES) return refuse(["the file is too large"]);
      const parsed = OfficeActFileSchema.safeParse(JSON.parse(readFileSync(fd, "utf8")));
      return parsed.success
        ? ok(parsed.data.act)
        : refuse(parsed.error.issues.slice(0, 8).map((i) => `${i.path.join(".")}: ${i.message}`));
    } finally {
      closeSync(fd);
    }
  } catch {
    return refuse(["the file cannot be read as JSON"]);
  }
}

/** The identity of one act in one campaign: exactly its authored content, never a clock or a random value. */
export const officeActId = (campaignId: string, act: OfficeAct): string =>
  createHash("sha256")
    .update(canonicalJson({ campaign_id: campaignId, act }), "utf8")
    .digest("hex")
    .slice(0, 32);

const publicationOf = (id: string) => ({
  group_id: `operator-office:${id}`,
  intent_id: `operator-office-intent:${id}`,
  cause: `operator-office-cause:${id}`,
  basis: OPERATOR_PUBLICATION_BASIS,
  secrecy: OPERATOR_PUBLICATION_SECRECY,
});

type Store = CanonicalCampaign["store"];

const quoted = (s: string): string =>
  JSON.stringify(s).replace(
    /[\u007f-\u009f\u2028\u2029]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
const timeOf = (t: CanonicalTime): string => `${t.value} ${quoted(t.unit)}`;
const holderOf = (o: object): string =>
  "holder_ref" in o
    ? `holder reference ${quoted(o.holder_ref as string)}`
    : "decision_body_ref" in o
      ? `decision body ${quoted(o.decision_body_ref as string)}`
      : "vacant: the GM has ruled that nobody holds it";

/** Whether the campaign holds a sealed freight opening, by exact keys from the bound character's world. */
function holdsSeal(store: Store): boolean {
  const bound = PlayerCharacterBindingSchema.safeParse(
    store.getFact(PLAYER_CHARACTER_BINDING_KEY)?.value,
  );
  if (!bound.success) return false;
  const attested = readOpeningAttestation(store, bound.data.coupling.world.entity_id);
  return (attested?.value.envelope.slices ?? []).some((slice) => {
    const legal = LegalPremiseSchema.safeParse(slice.premise);
    return (
      slice.slice_kind === "legal" &&
      legal.success &&
      store.getFact(gipReadinessSealKey(sealIdOfBasis(legal.data.basis_id))) !== undefined
    );
  });
}

/** The change as it would be committed: everything shown is read from the very record admission judged. */
function described(store: Store, change: OfficeHolderChange): string[] {
  const incoming = "holder_ref" in change.next ? change.next.holder_ref : undefined;
  return [
    `${change.act}: office ${quoted(change.office_id)} of institution ${quoted(change.institution_id)}`,
    `  now:        ${holderOf(change.previous)}`,
    `  afterwards: ${holderOf(change.next)}`,
    ...(incoming === undefined
      ? []
      : [
          `  the engine holds ${store.getFact(namedActorExistenceBasisKey(incoming)) ? "an" : "NO"} existence record for that exact name; nothing about it is stored either way`,
        ]),
    `  at the campaign's own canonical time, ${timeOf(change.at)}: no other time can be stated`,
    `  what happened: ${quoted(change.statement)}`,
    ``,
    `  your ruling as GM: ${quoted(change.ruling.statement)}`,
    `  the office's own words for each rule you rely on:`,
    ...change.rules_relied_on.map((r) => `    ${r.rule}: ${quoted(r.text)}`),
    ...(holdsSeal(store) ? [``, SEALED_FREIGHT_WARNING] : []),
    ``,
    `This records that you ruled the change lawful under the office's own order; it is not for a seizure or a disputed claim.`,
    `It changes no power, duty, rule or binding, moves no time, and is no evidence that anyone chose, consented or knew.`,
    `It cannot be undone: a mistake is corrected by another act, and both stay in the history.`,
  ];
}

/** One office and its holders in order, read by number from the current version down. Null when there is no such office. */
function report(store: Store, institutionId: string, officeId: string): string[] | null {
  const fact = store.getFact(gipOfficeAuthorityLocusKey(institutionId, officeId));
  const office = StoredOfficeAuthorityLocusSchema.safeParse(fact?.value);
  if (!fact || !office.success) return null;
  const changes: OfficeHolderChange[] = [];
  for (let version = fact.version; version >= 2; version--) {
    const key = gipOfficeHolderChangeKey(institutionId, officeId, version);
    changes.unshift(OfficeHolderChangeSchema.parse(store.getFact(key)?.value));
  }
  const o = office.data;
  return [
    `office ${quoted(officeId)} of institution ${quoted(institutionId)}, record version ${fact.version}`,
    `competence: ${quoted(o.competence_scope)}`,
    `powers: ${o.powers.map(quoted).join(", ") || "none"}; duties: ${o.duties.map(quoted).join(", ") || "none"}`,
    `now: ${holderOf(o)}`,
    changes.length === 0
      ? `its holder has not changed since it was established`
      : `as established: ${holderOf(changes[0]!.previous)}`,
    ...changes.map(
      (c, i) =>
        `  ${i + 1}. at canonical time ${timeOf(c.at)}, ${c.act}: ${holderOf(c.next)}; what happened: ${quoted(c.statement)}; the GM ruled: ${quoted(c.ruling.statement)}; relying on ${c.rules_relied_on.map((r) => r.rule).join(", ")}`,
    ),
  ];
}

interface OfficeParams {
  readonly campaignDir: string;
  readonly campaignId: string;
  readonly operatorDir?: string;
  readonly reclaimStaleLock?: boolean;
  readonly campaignFs?: FsOps;
  readonly ledgerFs?: FsOps;
  readonly ledgerVersion?: LedgerVersion;
}
export interface ChangeOfficeParams extends OfficeParams {
  readonly officeFile: string;
  readonly terminal: OperatorTerminal;
}

const UNKNOWN_OUTCOME = new Set(["UNKNOWN_OUTCOME", "STORE_POISONED", "STORE_CLOSED"]);

async function withSession(
  params: OfficeParams,
  act: (session: LocalOperatorSession) => Promise<OfficeResult>,
): Promise<OfficeResult> {
  const { campaignId, ...rest } = params;
  const opened = await LocalOperatorSession.open({
    ...rest,
    expectedCampaignId: campaignId,
    buildId: BUILD_ID,
  });
  if (!opened.ok) return result("SESSION_UNAVAILABLE", [opened.error.message], opened.error.code);
  try {
    return await act(opened.value);
  } catch {
    return result("OFFICE_OUTCOME_UNKNOWN", ["an unexpected failure interrupted the command"]);
  } finally {
    // a close that fails leaves the package lock, which the next run reclaims explicitly
    await opened.value.close().catch(() => undefined);
  }
}

/** Reads one office back to the GM's console. It writes nothing and asks nothing. */
export const officeStatus = (
  params: OfficeParams & { readonly institutionId: string; readonly officeId: string },
): Promise<OfficeResult> => {
  const { institutionId, officeId, ...rest } = params;
  return withSession(rest, async ({ campaign }) => {
    const lines = report(campaign.store, institutionId, officeId);
    return lines ? result("OFFICE_REPORT", lines) : result("OFFICE_NOT_HELD");
  });
};

/** Commits the one act the file states, after one typed confirmation, or reads back the same act committed before. */
export async function changeOffice(params: ChangeOfficeParams): Promise<OfficeResult> {
  const { officeFile, terminal, ...rest } = params;
  const read = readOfficeActFile(officeFile);
  if (!read.ok)
    return result(
      "OFFICE_FILE_REFUSED",
      (read.error.details as { issues: string[] } | undefined)?.issues ?? [],
    );
  const act = read.value;
  const id = officeActId(params.campaignId, act);
  const publication = publicationOf(id);
  return withSession(rest, async (session) => {
    const store = session.campaign.store;
    const usedBefore = store.committedGroup(publication.intent_id) !== null;
    if (!usedBefore) {
      const planned = planOfficeChange(officeStateOf(store), publication, act);
      if ("code" in planned) {
        const reason = (planned.details as { reason?: string } | undefined)?.reason;
        return result("OFFICE_REFUSED", [planned.message], reason ?? planned.code);
      }
      const change = OfficeHolderChangeSchema.parse(planned.writes[1]!.value);
      const subject = subjectOf({
        verb: "change-office",
        campaign_id: params.campaignId,
        act_id: id,
        change,
      });
      const confirmation = await requestOperatorConfirmation(terminal, "change-office", subject, [
        `CONFIRMATION — OFFICE`,
        OOC_BANNER,
        `  campaign:  ${params.campaignId}`,
        `  operator:  ${session.operator.username} (uid ${session.operator.uid}), acting as GM`,
        ``,
        ...described(store, change),
      ]);
      if (!confirmation || !consumeConfirmation(confirmation, "change-office", subject))
        return result("DECLINED");
    }
    const done = await new GipAdapter(store).changeOfficeHolder({ ...publication, act });
    if (!done.ok) {
      const { code, message, details } = done.error;
      if (UNKNOWN_OUTCOME.has(code)) session.markAmbiguous();
      return result(
        UNKNOWN_OUTCOME.has(code) ? "OFFICE_OUTCOME_UNKNOWN" : "OFFICE_REFUSED",
        [message],
        (details as { reason?: string } | undefined)?.reason ?? code,
      );
    }
    await session.close();
    return verified(params, act, publication.intent_id, usedBefore);
  });
}

/** A fresh, owner-verified reopen: what is reported is what the next process will find. */
async function verified(
  params: ChangeOfficeParams,
  act: OfficeAct,
  intentId: string,
  usedBefore: boolean,
): Promise<OfficeResult> {
  const back = await CanonicalCampaign.open(params.campaignDir, {
    buildId: BUILD_ID,
    ...(params.campaignFs ? { fs: params.campaignFs } : {}),
  });
  if (!back.ok) return result("OFFICE_VERIFICATION_FAILED", [`reopen: ${back.error.code}`]);
  try {
    const { store } = back.value;
    const group = store.committedGroup(intentId);
    const lines = report(store, act.institution_id, act.office_id);
    if (back.value.verify().length > 0 || !group || !groupRecordsAct(group, act) || !lines)
      return result("OFFICE_VERIFICATION_FAILED");
    return result("OFFICE_CHANGED", [
      ...(usedBefore
        ? [
            `this file was used before: its act was already committed, and this run recorded nothing`,
          ]
        : []),
      ...lines,
    ]);
  } finally {
    await back.value.close().catch(() => undefined);
  }
}
