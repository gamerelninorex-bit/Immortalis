import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, openSync, readFileSync } from "node:fs";
import { z } from "zod";
import {
  EntityId,
  PopulationBasisSchema,
  Text,
  canonicalJson,
  fail,
  militaryFormationKey,
  ok,
  populationCommitmentKey,
  populationLedgerKey,
  type Publication,
  type Result,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  MilitaryFormationAdapter,
  PopulationCommitmentAdapter,
  readFormation,
  readPopulationCommitments,
  type CommitOutcome,
  type FsOps,
} from "@immortalis/engine";
import { OPERATOR_PUBLICATION_BASIS, OPERATOR_PUBLICATION_SECRECY } from "./commands.ts";
import { consumeConfirmation, requestOperatorConfirmation, subjectOf } from "./confirmation.ts";
import type { LedgerVersion } from "./ledger.ts";
import { OOC_BANNER } from "./ooc.ts";
import { LocalOperatorSession } from "./session.ts";
import type { OperatorTerminal } from "./terminal.ts";

/**
 * FORCE-1a — the GM's console path for raising, splitting, recombining, standing down and reading a formation.
 *
 * One strict file states ONE act. It is shown back whole and typed for once; the existing Population and Military owners then judge and
 * commit it, one durable publication at a time, in PC-01's order: Population claims the people before Military records them, and Military
 * stands down before Population releases them. The publication identities are a hash of the campaign and the act, so the same file after a
 * crash or a lost reply finishes the original act and never repeats it. The operator speaks here as GM: a muster carries the GM's own
 * ruling in words, and no player wish, model or command-line flag can stand for it.
 */
export const FORMATION_ACT_FORMAT = "immortalis-formation-act";
const FORMATION_ACT_FORMAT_VERSION = 1;
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const BUILD_ID = "immortalis-operator";

const Formation = z.strictObject({
  formation_id: EntityId,
  command_mechanism: Text,
  purpose: Text,
});
const Units = z
  .array(EntityId)
  .min(1)
  .refine((u) => new Set(u).size === u.length, "a unit is named once");

const FormationActSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("MUSTER"),
    ledger_id: EntityId,
    formation: Formation,
    unit_ids: Units,
    /** the GM's ruling that these people assemble, in the GM's own words */
    ruling: Text,
  }),
  z.strictObject({
    kind: z.literal("DETACH"),
    from: EntityId,
    formation: Formation,
    unit_ids: Units,
  }),
  z.strictObject({ kind: z.literal("RECOMBINE"), formation_id: EntityId }),
  z.strictObject({ kind: z.literal("DISBAND"), ledger_id: EntityId, formation_id: EntityId }),
]);
export type FormationAct = z.infer<typeof FormationActSchema>;

const FormationActFileSchema = z.strictObject({
  format: z.literal(FORMATION_ACT_FORMAT),
  format_version: z.literal(FORMATION_ACT_FORMAT_VERSION),
  act: FormationActSchema,
});

export type FormationStatus =
  | "FORMATION_CHANGED"
  | "FORMATION_INCOMPLETE"
  | "FORMATION_REFUSED"
  | "FORMATION_OUTCOME_UNKNOWN"
  | "FORMATION_VERIFICATION_FAILED"
  | "FORMATION_REPORT"
  | "FORMATION_NOT_HELD"
  | "FORMATION_FILE_REFUSED"
  | "SESSION_UNAVAILABLE"
  | "DECLINED";

export interface FormationResult {
  readonly status: FormationStatus;
  readonly message: string;
  readonly code?: string;
  readonly details: readonly string[];
}

const MESSAGES: Record<FormationStatus, string> = {
  FORMATION_CHANGED:
    "the act is committed and an owner-verified reopen of the package reads it back; it says who acts together, under what command and for what, and nothing about how well they would do it",
  FORMATION_INCOMPLETE:
    "the first owner's part is committed and the second's is NOT; the people named stay claimed; rerun the same command with the same file to finish it",
  FORMATION_REFUSED: "an owner refused the act; nothing was changed",
  FORMATION_OUTCOME_UNKNOWN:
    "the outcome of a write is not known; rerun the same command with the same file (with --reclaim-stale-lock if the package lock was left behind) to reconcile it by its original identities",
  FORMATION_VERIFICATION_FAILED:
    "what the reopened campaign holds could not be verified; the act is NOT reported committed",
  FORMATION_REPORT: "what is recorded, and where Population says those same people are now",
  FORMATION_NOT_HELD: "this campaign holds no formation under that identifier; nothing was changed",
  FORMATION_FILE_REFUSED:
    "the formation file is not a complete, valid act in a regular file you own that nobody else can write; nothing was changed",
  SESSION_UNAVAILABLE: "the campaign cannot be opened for the local operator",
  DECLINED: "not confirmed; nothing was changed",
};

const result = (
  status: FormationStatus,
  details: readonly string[] = [],
  code?: string,
): FormationResult => ({ status, message: MESSAGES[status], details, ...(code ? { code } : {}) });

/** Reads the file once, from one open descriptor; what was read is what is shown, confirmed and used. */
export function readFormationActFile(path: string): Result<FormationAct, "FORMATION_FILE_REFUSED"> {
  const refuse = (issues: string[]) =>
    fail("FORMATION_FILE_REFUSED", MESSAGES.FORMATION_FILE_REFUSED, { issues });
  try {
    const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const stat = fstatSync(fd);
      if (!stat.isFile() || stat.uid !== process.getuid?.() || (stat.mode & 0o022) !== 0)
        return refuse(["the file is not yours alone to write"]);
      if (stat.size > MAX_FILE_BYTES) return refuse(["the file is too large"]);
      const parsed = FormationActFileSchema.safeParse(JSON.parse(readFileSync(fd, "utf8")));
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
export const formationActId = (campaignId: string, act: FormationAct): string =>
  createHash("sha256")
    .update(canonicalJson({ campaign_id: campaignId, act }), "utf8")
    .digest("hex")
    .slice(0, 32);

type Store = CanonicalCampaign["store"];
interface Step {
  readonly name: string;
  readonly publication: Publication;
  readonly run: () => Promise<Result<CommitOutcome, string>>;
}

/** Each owner's part of the act, in the order it must commit. */
function stepsOf(store: Store, id: string, act: FormationAct): readonly Step[] {
  const population = new PopulationCommitmentAdapter(store);
  const military = new MilitaryFormationAdapter(store);
  const step = (name: string, run: (p: Publication) => Step["run"]): Step => {
    const publication = {
      group_id: `operator-formation:${id}:${name}`,
      intent_id: `operator-formation-intent:${id}:${name}`,
      cause: `operator-formation-cause:${id}`,
      basis: OPERATOR_PUBLICATION_BASIS,
      secrecy: OPERATOR_PUBLICATION_SECRECY,
    };
    return { name, publication, run: run(publication) };
  };
  switch (act.kind) {
    case "MUSTER": {
      const { ledger_id, formation, unit_ids } = act;
      const ruling = {
        statement: act.ruling,
        authority: { role: "role.gm", permission: "permission.rule.adjudicate" },
      };
      const claim = { ledger_id, formation_id: formation.formation_id, unit_ids, ruling };
      return [
        step("claim", (p) => () => population.register({ ...p, claim })),
        step("muster", (p) => () => military.muster({ ...p, ledger_id, formation })),
      ];
    }
    case "DETACH": {
      const { from, formation, unit_ids } = act;
      return [step("detach", (p) => () => military.detach({ ...p, from, formation, unit_ids }))];
    }
    case "RECOMBINE":
      return [
        step(
          "recombine",
          (p) => () => military.recombine({ ...p, formation_id: act.formation_id }),
        ),
      ];
    case "DISBAND": {
      const { ledger_id, formation_id } = act;
      const release = step(
        "release",
        (p) => () => population.release({ ...p, ledger_id, formation_id }),
      );
      // people claimed for a formation that was never recorded are simply released
      return store.getFact(militaryFormationKey(formation_id))
        ? [step("stand-down", (p) => () => military.disband({ ...p, formation_id })), release]
        : [release];
    }
  }
}

const quoted = (s: string): string =>
  JSON.stringify(s).replace(
    /[\u007f-\u009f\u2028\u2029]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );

/** The act in words, with each named person's present place as Population holds it. */
function described(store: Store, act: FormationAct): string[] {
  const statement = (f: z.infer<typeof Formation>) => [
    `  formation ${quoted(f.formation_id)}`,
    `  command mechanism: ${quoted(f.command_mechanism)}`,
    `  purpose: ${quoted(f.purpose)}`,
  ];
  const people = (ledgerId: string | undefined, ids: readonly string[]) => {
    const ledger = PopulationBasisSchema.safeParse(
      ledgerId ? store.getFact(populationLedgerKey(ledgerId))?.value : undefined,
    );
    const presence = new Map(
      (ledger.success ? ledger.data.units : []).map((u) => [u.unit_id, u.presence]),
    );
    return [
      `  ${ids.length} named unit(s):`,
      ...ids.map((u) => {
        const place = presence.get(u);
        return `    - ${quoted(u)}: ${place === undefined ? "NOT in the ledger" : `present at ${quoted(place)}`}`;
      }),
    ];
  };
  switch (act.kind) {
    case "MUSTER":
      return [
        `MUSTER from ledger ${quoted(act.ledger_id)}`,
        ...statement(act.formation),
        `  your ruling as GM that these people assemble: ${quoted(act.ruling)}`,
        ...people(act.ledger_id, act.unit_ids),
      ];
    case "DETACH":
      return [
        `DETACH from formation ${quoted(act.from)}`,
        ...statement(act.formation),
        ...people(readFormation(store, act.from)?.formation.commitment.ledger_id, act.unit_ids),
      ];
    case "RECOMBINE":
      return [`RECOMBINE detachment ${quoted(act.formation_id)} with the formation it left`];
    case "DISBAND":
      return [
        `DISBAND formation ${quoted(act.formation_id)}, then release its people's claim in ledger ${quoted(act.ledger_id)}`,
      ];
  }
}

function report(store: Store, formationId: string): string[] {
  const r = readFormation(store, formationId);
  if (!r) return [`formation ${quoted(formationId)}: none recorded`];
  const f = r.formation;
  return [
    `formation ${quoted(f.formation_id)}: ${f.status}, record version ${r.version}`,
    `command mechanism: ${quoted(f.command_mechanism)}`,
    `purpose: ${quoted(f.purpose)}`,
    `detached from: ${f.parent === null ? "none (mustered)" : quoted(f.parent)}; active detachments: ${f.children.length === 0 ? "none" : f.children.map(quoted).join(", ")}`,
    `people claimed by Population for ${quoted(f.commitment.formation_id)}: ${r.claimed ? "yes" : "no"}`,
    `members recorded: ${r.members_recorded}; still in the ledger: ${r.members_in_ledger}; missing: ${r.missing.length}`,
    ...r.members.map(
      (m) =>
        `  - ${quoted(m.unit_id)}: ${m.presence === null ? "MISSING from the ledger" : `present at ${quoted(m.presence)}`}`,
    ),
    `not modelled, so not reported: ${r.not_modelled.join(", ")}`,
  ];
}

const subjectFormation = (act: FormationAct): string =>
  "formation" in act ? act.formation.formation_id : act.formation_id;

interface FormationParams {
  readonly campaignDir: string;
  readonly campaignId: string;
  readonly operatorDir?: string;
  readonly reclaimStaleLock?: boolean;
  readonly campaignFs?: FsOps;
  readonly ledgerFs?: FsOps;
  readonly ledgerVersion?: LedgerVersion;
}
export interface ChangeFormationParams extends FormationParams {
  readonly formationFile: string;
  readonly terminal: OperatorTerminal;
}

const UNKNOWN_OUTCOME = new Set(["UNKNOWN_OUTCOME", "STORE_POISONED", "STORE_CLOSED"]);

async function withSession(
  params: FormationParams,
  act: (session: LocalOperatorSession) => Promise<FormationResult>,
): Promise<FormationResult> {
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
    return result("FORMATION_OUTCOME_UNKNOWN", ["an unexpected failure interrupted the command"]);
  } finally {
    // a close that fails leaves the package lock, which the next run reclaims explicitly
    await opened.value.close().catch(() => undefined);
  }
}

/** Reads one formation back to the GM's console. It writes nothing and asks nothing. */
export const formationStatus = (
  params: FormationParams & { readonly formationId: string },
): Promise<FormationResult> => {
  const { formationId, ...rest } = params;
  return withSession(rest, async ({ campaign }) =>
    readFormation(campaign.store, formationId)
      ? result("FORMATION_REPORT", report(campaign.store, formationId))
      : result("FORMATION_NOT_HELD"),
  );
};

/** Commits the one act the file states, after one typed confirmation, or finishes the same act a crash interrupted. */
export async function changeFormation(params: ChangeFormationParams): Promise<FormationResult> {
  const { formationFile, terminal, ...rest } = params;
  const read = readFormationActFile(formationFile);
  if (!read.ok)
    return result(
      "FORMATION_FILE_REFUSED",
      (read.error.details as { issues: string[] } | undefined)?.issues ?? [],
    );
  const act = read.value;
  const id = formationActId(params.campaignId, act);
  return withSession(rest, async (session) => {
    const store = session.campaign.store;
    const steps = stepsOf(store, id, act);
    const pending = steps.filter((s) => store.committedGroup(s.publication.intent_id) === null);
    if (pending.length > 0) {
      const subject = subjectOf({
        verb: "change-formation",
        campaign_id: params.campaignId,
        act_id: id,
        pending: pending.map((s) => s.name),
        act,
      });
      const confirmation = await requestOperatorConfirmation(
        terminal,
        "change-formation",
        subject,
        [
          `CONFIRMATION — FORMATION`,
          OOC_BANNER,
          `  campaign:  ${params.campaignId}`,
          `  operator:  ${session.operator.username} (uid ${session.operator.uid}), acting as GM`,
          `  to commit, in this order: ${pending.map((s) => s.name).join(" → ")}`,
          ``,
          ...described(store, act),
          ``,
          `This records who acts together, under what command and for what. It moves nobody, takes no time, and says nothing about`,
          `strength, morale, readiness, equipment, supply or lawful authority. No player character can be named in it.`,
        ],
      );
      if (!confirmation || !consumeConfirmation(confirmation, "change-formation", subject))
        return result("DECLINED");
    }
    for (const step of pending) {
      const done = await step.run();
      if (!done.ok) {
        const { code, message, details } = done.error;
        const reason = (details as { reason?: string } | undefined)?.reason;
        if (UNKNOWN_OUTCOME.has(code)) session.markAmbiguous();
        const status = UNKNOWN_OUTCOME.has(code)
          ? "FORMATION_OUTCOME_UNKNOWN"
          : reason !== "NO_COMMITMENT" &&
              steps.some((s) => store.committedGroup(s.publication.intent_id) !== null)
            ? "FORMATION_INCOMPLETE"
            : "FORMATION_REFUSED";
        return result(status, [`${step.name}: ${message}`], reason ?? code);
      }
      terminal.say(`PROGRESS ${step.name} COMMITTED`);
    }
    await session.close();
    return verified(params, act, steps);
  });
}

/** A fresh, owner-verified reopen: what is reported is what the next process will find. */
async function verified(
  params: ChangeFormationParams,
  act: FormationAct,
  steps: readonly Step[],
): Promise<FormationResult> {
  const back = await CanonicalCampaign.open(params.campaignDir, {
    buildId: BUILD_ID,
    ...(params.campaignFs ? { fs: params.campaignFs } : {}),
  });
  if (!back.ok) return result("FORMATION_VERIFICATION_FAILED", [`reopen: ${back.error.code}`]);
  try {
    const { store } = back.value;
    if (
      back.value.verify().length > 0 ||
      steps.some((s) => store.committedGroup(s.publication.intent_id) === null)
    )
      return result("FORMATION_VERIFICATION_FAILED");
    const claims =
      "ledger_id" in act
        ? [
            `claims in force in ${populationCommitmentKey(act.ledger_id)}: ${readPopulationCommitments(store, act.ledger_id)?.value.commitments.length ?? 0}`,
          ]
        : [];
    return result("FORMATION_CHANGED", [...report(store, subjectFormation(act)), ...claims]);
  } finally {
    await back.value.close().catch(() => undefined);
  }
}
