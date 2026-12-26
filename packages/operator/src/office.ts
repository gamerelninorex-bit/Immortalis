import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, openSync, readFileSync } from "node:fs";
import { z } from "zod";
import {
  OfficeActSchema,
  OfficeHolderChangeSchema,
  PLAYER_CHARACTER_BINDING_KEY,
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
  type OfficeFounding,
  type OfficeFoundingAct,
  type OfficeHolderChange,
  type Result,
  type StoredOfficeAuthorityLocus,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  GipAdapter,
  activePcOf,
  groupRecordsAct,
  judgeOfficeFounding,
  officeFoundingOf,
  officeStateOf,
  planOfficeChange,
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
 * one office back. OFFICE-2a adds founding an office during play and listing the offices a campaign holds.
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
  | "OFFICE_LIST"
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
  OFFICE_LIST: "every office this campaign holds, and who holds it now",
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
const holderOf = (o: object, activePc?: string): string =>
  "holder_ref" in o
    ? o.holder_ref === activePc
      ? "the player's own character"
      : `holder reference ${quoted(o.holder_ref as string)}`
    : "decision_body_ref" in o
      ? `decision body ${quoted(o.decision_body_ref as string)} (a council; its members are not recorded)`
      : "vacant: the GM has ruled that nobody holds it";

const activePcIn = (store: Store): string | undefined =>
  activePcOf(store.getFact(PLAYER_CHARACTER_BINDING_KEY)?.value);

/** OFFICE-1's line about the record of a person who comes to hold an office; never about the player's own character. */
const existenceLine = (store: Store, holder: object, activePc: string | undefined): string[] =>
  "holder_ref" in holder && holder.holder_ref !== activePc
    ? [
        `  the engine holds ${store.getFact(namedActorExistenceBasisKey(holder.holder_ref as string)) ? "an" : "NO"} existence record for that exact name; nothing about it is stored either way`,
      ]
    : [];

const acceptedIn = (words: string | undefined): string[] =>
  words === undefined ? [] : [`  the player's own words, accepting it: ${quoted(words)}`];

/** Whether any freight seal is committed in the campaign, whatever world it is in. For the screen's words: the act scans nothing. */
const holdsSeal = (store: Store): boolean =>
  store.listFacts().some((f) => f.key.startsWith(gipReadinessSealKey("")));

const PERMANENT = `It cannot be undone: a mistake is corrected by another act, and both stay in the history.`;

/** The change as it would be committed: everything shown is read from the very record admission judged. */
function described(store: Store, change: OfficeHolderChange): string[] {
  const activePc = activePcIn(store);
  return [
    `${change.act}: office ${quoted(change.office_id)} of institution ${quoted(change.institution_id)}`,
    `  now:        ${holderOf(change.previous, activePc)}`,
    `  afterwards: ${holderOf(change.next, activePc)}`,
    ...existenceLine(store, change.next, activePc),
    ...acceptedIn(change.player_acceptance),
    `  at the campaign's own canonical time, ${timeOf(change.at)}: no other time can be stated`,
    `  what happened: ${quoted(change.statement)}`,
    ``,
    `  your ruling as GM: ${quoted(change.ruling.statement)}`,
    ...(change.rules_relied_on.length === 0
      ? [`  None of the office's own rules is relied on. You rule this yourself.`]
      : [
          `  the office's own words for each rule you rely on:`,
          ...change.rules_relied_on.map((r) => `    ${r.rule}: ${quoted(r.text)}`),
        ]),
    ...(holdsSeal(store) ? [``, SEALED_FREIGHT_WARNING] : []),
    ``,
    `This records that you ruled the change lawful under the office's own order; it is not for a seizure or a disputed claim.`,
    `It changes no power, duty, rule or binding, moves no time, and is no evidence that anyone chose, consented or knew.`,
    PERMANENT,
  ];
}

/** A founding as it would be committed; `label` is the institution's, and `isNew` says whether it is written first. */
function describedFounding(
  store: Store,
  office: StoredOfficeAuthorityLocus,
  record: OfficeFounding,
  label: string,
  isNew: boolean,
): string[] {
  const activePc = activePcIn(store);
  const texts = (l: readonly string[]) => l.map(quoted).join(", ") || "none";
  return [
    `FOUND: office ${quoted(office.office_id)} of institution ${quoted(office.institution_id)}`,
    isNew
      ? `  institution: ${quoted(label)}, new: it is written first, in its own commit`
      : `  institution: ${quoted(label)}, already established`,
    `  competence: ${quoted(office.competence_scope)}`,
    `  powers: ${texts(office.powers)}; duties: ${texts(office.duties)}`,
    `  selection_rule: ${quoted(office.selection_rule)}`,
    `  succession_rule: ${quoted(office.succession_rule)}`,
    `  removal_rule: ${quoted(office.removal_rule)}`,
    `  holder: ${holderOf(record.holder, activePc)}`,
    ...existenceLine(store, record.holder, activePc),
    ...acceptedIn(record.player_acceptance),
    `  recorded at the campaign's own canonical time, ${timeOf(record.at)}: that is when the game records it, not a claim that the post is new`,
    `  what happened: ${quoted(record.statement)}`,
    ``,
    `  your ruling as GM: ${quoted(record.ruling.statement)}`,
    ...(holdsSeal(store) ? [``, SEALED_FREIGHT_WARNING] : []),
    ``,
    `This records that you founded the office by your own ruling; it is no evidence that anyone chose, consented or knew.`,
    `It gives nobody any power, knowledge or skill in the engine, and moves no time.`,
    PERMANENT,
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
  const founding = officeFoundingOf(store, institutionId, officeId);
  const o = office.data;
  const began = founding ? "founded" : "established";
  const accepted = (words: string | undefined) =>
    words === undefined ? "" : `; the player accepted: ${quoted(words)}`;
  // only the player's own character takes an office with an acceptance, so the record itself says who it was
  const took = (holder: object, words: string | undefined) =>
    words === undefined ? holderOf(holder) : "the player's own character";
  return [
    `office ${quoted(officeId)} of institution ${quoted(institutionId)}, record version ${fact.version}`,
    `competence: ${quoted(o.competence_scope)}`,
    `powers: ${o.powers.map(quoted).join(", ") || "none"}; duties: ${o.duties.map(quoted).join(", ") || "none"}`,
    `now: ${holderOf(o, activePcIn(store))}`,
    ...(founding
      ? [
          `founded at canonical time ${timeOf(founding.at)}: ${took(founding.holder, founding.player_acceptance)}; what happened: ${quoted(founding.statement)}; the GM ruled: ${quoted(founding.ruling.statement)}${accepted(founding.player_acceptance)}`,
        ]
      : []),
    changes.length === 0
      ? `its holder has not changed since it was ${began}`
      : `as ${began}: ${holderOf(changes[0]!.previous)}`,
    ...changes.map(
      (c, i) =>
        `  ${i + 1}. at canonical time ${timeOf(c.at)}, ${c.act}: ${took(c.next, c.player_acceptance)}; what happened: ${quoted(c.statement)}; the GM ruled: ${quoted(c.ruling.statement)}; relying on ${c.rules_relied_on.map((r) => r.rule).join(", ") || "none of the office's own rules"}${accepted(c.player_acceptance)}`,
    ),
  ];
}

/** OFFICE-2a T11: every office the campaign holds, with its institution's label and who holds it. The one listing here. */
function listed(store: Store): string[] {
  const activePc = activePcIn(store);
  // an office is a fact that stands at the key its own two ids make
  const offices = [...store.listFacts()]
    .sort((a, b) => (a.key < b.key ? -1 : 1))
    .flatMap((f) => {
      const o = StoredOfficeAuthorityLocusSchema.safeParse(f.value).data;
      return o && f.key === gipOfficeAuthorityLocusKey(o.institution_id, o.office_id) ? [o] : [];
    });
  return offices.length === 0
    ? ["this campaign holds no office"]
    : offices.map(
        (o) =>
          `institution ${quoted(o.institution_id)} (${quoted(labelOf(store, o.institution_id) ?? "")}), office ${quoted(o.office_id)}: ${holderOf(o, activePc)}`,
      );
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

/** Reads one office back to the GM's console, or lists every office. It writes nothing and asks nothing. */
export const officeStatus = (
  params: OfficeParams & { readonly institutionId?: string; readonly officeId?: string },
): Promise<OfficeResult> => {
  const { institutionId, officeId, ...rest } = params;
  return withSession(rest, async ({ campaign }) => {
    if (institutionId === undefined && officeId === undefined)
      return result("OFFICE_LIST", listed(campaign.store));
    const lines = report(campaign.store, institutionId ?? "", officeId ?? "");
    return lines ? result("OFFICE_REPORT", lines) : result("OFFICE_NOT_HELD");
  });
};

const reasonOf = (error: { code: string; details?: unknown }): string =>
  (error.details as { reason?: string } | undefined)?.reason ?? error.code;
const refusedAct = (no: { code: string; message: string; details?: unknown }): OfficeResult =>
  result("OFFICE_REFUSED", [no.message], reasonOf(no));

/** The institution a founding writes first when the campaign does not hold it: its identity and the GM's label, nothing else. */
const institutionOf = (act: OfficeFoundingAct) => ({
  institution_id: act.institution_id,
  identity_label: act.identity_label,
  continuity_status: "continuing",
});

/** An established institution's label, read through its owner; undefined when there is no such institution. */
function labelOf(store: Store, institutionId: string): string | undefined {
  const institutions = new GipAdapter(store);
  return institutions.institutionIdentity(institutionId)?.value.identity_label;
}

/**
 * The whole act judged before its first write, as the lines to show and the record to confirm. The institution's label is
 * compared here: the engine's office files never read one.
 */
function planned(
  store: Store,
  publication: ReturnType<typeof publicationOf>,
  act: OfficeAct,
): OfficeResult | { readonly lines: string[]; readonly shown: object } {
  if (act.kind !== "FOUND") {
    const group = planOfficeChange(officeStateOf(store), publication, act);
    if ("code" in group) return refusedAct(group);
    const change = OfficeHolderChangeSchema.parse(group.writes[1]!.value);
    return { lines: described(store, change), shown: { change } };
  }
  const judged = judgeOfficeFounding(officeStateOf(store), act);
  if ("code" in judged) return refusedAct(judged);
  const held = labelOf(store, act.institution_id);
  if (held === undefined && act.identity_label === undefined)
    return result(
      "OFFICE_REFUSED",
      ["that institution is new: give its identity_label"],
      "INSTITUTION_LABEL_REQUIRED",
    );
  if (held !== undefined && act.identity_label !== undefined && held !== act.identity_label)
    return result(
      "OFFICE_REFUSED",
      [`that institution is already established as ${quoted(held)}: give that label or none`],
      "INSTITUTION_LABEL_DIFFERS",
    );
  const { office, record } = judged;
  const label = held ?? act.identity_label!;
  return {
    lines: describedFounding(store, office, record, label, held === undefined),
    shown: { office, record, label },
  };
}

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
      const plan = planned(store, publication, act);
      if (!("lines" in plan)) return plan;
      const subject = subjectOf({
        verb: "change-office",
        campaign_id: params.campaignId,
        act_id: id,
        ...plan.shown,
      });
      const confirmation = await requestOperatorConfirmation(terminal, "change-office", subject, [
        `CONFIRMATION — OFFICE`,
        OOC_BANNER,
        `  campaign:  ${params.campaignId}`,
        `  operator:  ${session.operator.username} (uid ${session.operator.uid}), acting as GM`,
        ``,
        ...plan.lines,
      ]);
      if (!confirmation || !consumeConfirmation(confirmation, "change-office", subject))
        return result("DECLINED");
    }
    const failed = (error: { code: string; message: string; details?: unknown }) => {
      const unknown = UNKNOWN_OUTCOME.has(error.code);
      if (unknown) session.markAmbiguous();
      return result(
        unknown ? "OFFICE_OUTCOME_UNKNOWN" : "OFFICE_REFUSED",
        [error.message],
        reasonOf(error),
      );
    };
    // T2: a new institution goes first, in its own commit; presenting the same file again finishes what is left
    const done = await new GipAdapter(store).changeOfficeHolder({
      ...publication,
      act,
      ...(act.kind === "FOUND"
        ? {
            newInstitution: {
              ...publicationOf(`${id}-institution`),
              institution: institutionOf(act),
            },
          }
        : {}),
    });
    if (!done.ok) return failed(done.error);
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
