import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, openSync, readFileSync } from "node:fs";
import { z } from "zod";
import {
  CanonicalTimeSchema,
  EntityId,
  PopulationBasisSchema,
  TEMPORAL_STATE_KEY,
  TemporalObjectSchema,
  TemporalStateSchema,
  Text,
  canonicalJson,
  fail,
  ok,
  populationCommitmentKey,
  populationLedgerKey,
  temporalObjectKey,
  type CanonicalTime,
  type Publication,
  type Result,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  MilitaryFormationAdapter,
  PopulationCommitmentAdapter,
  PopulationCountAdapter,
  StageProviderRegistry,
  TemporalCoordinator,
  pendingCount,
  readFormation,
  readPopulationCommitments,
  recordedDeaths,
  uncountedDeaths,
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
 * crash or a lost reply finishes the original act and never repeats it. A DISBAND names no claim, only an identifier that can be claimed
 * again, so it also counts its uses: it is finished only when no claim stands there. The operator speaks here as GM: a muster carries the
 * GM's own ruling in words, and no player wish, model or command-line flag can stand for it.
 *
 * FORCE-2a adds two acts under the same rules. LOSSES is the GM's ruling that named members of one formation died, now; Military records
 * it. COUNT is the later time the GM states for Population to count again, once a death calls for it; an explicit advance runs it.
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
  z.strictObject({
    kind: z.literal("LOSSES"),
    formation_id: EntityId,
    unit_ids: Units,
    /** what happened */
    statement: Text,
    /** the GM's ruling that these people died of it, in the GM's own words */
    ruling: Text,
  }),
  z.strictObject({
    kind: z.literal("COUNT"),
    ledger_id: EntityId,
    /** the later canonical time the GM states: never computed, defaulted or suggested */
    at: CanonicalTimeSchema,
    /** why then: confirmed and part of the act's identity; canon does not keep its words */
    reason: Text,
  }),
]);
export type FormationAct = z.infer<typeof FormationActSchema>;

const FormationActFileSchema = z.strictObject({
  format: z.literal(FORMATION_ACT_FORMAT),
  format_version: z.literal(FORMATION_ACT_FORMAT_VERSION),
  act: FormationActSchema,
});

export type FormationStatus =
  | "FORMATION_CHANGED"
  | "FORMATION_LOSSES_RECORDED"
  | "FORMATION_COUNT_REGISTERED"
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
  FORMATION_LOSSES_RECORDED:
    "the deaths are committed and an owner-verified reopen of the package reads them back; Population still counts these people until its next count runs",
  FORMATION_COUNT_REGISTERED:
    "the count is registered and an owner-verified reopen of the package reads it back; registering it moved no time and counted nobody",
  FORMATION_INCOMPLETE:
    "the first owner's part is committed and the second's is NOT; the people named stay claimed; rerun the same command with the same file to finish it (a muster that is refused again is let go with a DISBAND of the same identifier)",
  FORMATION_REFUSED: "an owner refused the act; this run changed nothing",
  FORMATION_OUTCOME_UNKNOWN:
    "the outcome of a write is not known; rerun the same command with the same file (with --reclaim-stale-lock if the package lock was left behind) to reconcile it by its original identities",
  FORMATION_VERIFICATION_FAILED:
    "what the reopened campaign holds could not be verified; the act is NOT reported committed",
  FORMATION_REPORT: "what is recorded, and where Population says those same people are now",
  FORMATION_NOT_HELD: "this campaign holds no formation under that identifier; nothing was changed",
  FORMATION_FILE_REFUSED:
    "the formation file is not a complete, valid act in a regular file you own that nobody else can write; nothing was changed",
  SESSION_UNAVAILABLE: "the campaign cannot be opened for the local operator",
  DECLINED: "not confirmed; this run changed nothing",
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

/** The formation a DISBAND stands down: ACTIVE, and resting on the claim the named ledger holds for it. Any other claim is only released. */
function standsOn(store: Store, ledgerId: string, formationId: string): boolean {
  const r = readFormation(store, formationId);
  return (
    !!r?.claimed &&
    r.formation.status === "ACTIVE" &&
    r.formation.commitment.ledger_id === ledgerId &&
    r.formation.commitment.formation_id === formationId
  );
}

const committed = (store: Store, step: Step): boolean =>
  store.committedGroup(step.publication.intent_id) !== null;

const claimedFor = (store: Store, ledgerId: string, formationId: string) =>
  readPopulationCommitments(store, ledgerId)?.value.commitments.find(
    (c) => c.formation_id === formationId,
  );

const gmRuling = (statement: string) => ({
  statement,
  authority: { role: "role.gm" as const, permission: "permission.rule.adjudicate" as const },
});

/** Each owner's part of the act, in the order it must commit. */
function stepsOf(store: Store, id: string, act: FormationAct): readonly Step[] {
  const population = new PopulationCommitmentAdapter(store);
  const military = new MilitaryFormationAdapter(store);
  const step = (name: string, run: (p: Publication) => Step["run"], use = 1): Step => {
    const part = use === 1 ? name : `${name}:${use}`;
    const publication = {
      group_id: `operator-formation:${id}:${part}`,
      intent_id: `operator-formation-intent:${id}:${part}`,
      cause: `operator-formation-cause:${id}`,
      basis: OPERATOR_PUBLICATION_BASIS,
      secrecy: OPERATOR_PUBLICATION_SECRECY,
    };
    return { name, publication, run: run(publication) };
  };
  switch (act.kind) {
    case "MUSTER": {
      const { ledger_id, formation, unit_ids } = act;
      const ruling = gmRuling(act.ruling);
      const claim = { ledger_id, formation_id: formation.formation_id, unit_ids, ruling };
      const claiming = step("claim", (p) => () => population.register({ ...p, claim }));
      const registered_by = claiming.publication.group_id;
      return [
        claiming,
        step("muster", (p) => () => military.muster({ ...p, ledger_id, registered_by, formation })),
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
      const release = (use: number) =>
        step("release", (p) => () => population.release({ ...p, ledger_id, formation_id }), use);
      // An identifier can be claimed again after a release, and this file then says the same words about another claim. So each release it
      // commits is one use of it: a claim that stands is always a use not yet finished, and only when none stands is the last one read back.
      let use = 1;
      while (committed(store, release(use))) use++;
      if (use > 1 && !claimedFor(store, ledger_id, formation_id)) use--;
      const standDown = step(
        "stand-down",
        (p) => () => military.disband({ ...p, formation_id }),
        use,
      );
      // a claim no ACTIVE formation rests on is simply released, and a wrong ledger holds no claim: Population refuses it, nothing written
      return committed(store, standDown) || standsOn(store, ledger_id, formation_id)
        ? [standDown, release(use)]
        : [release(use)];
    }
    // Each of these two names something that happens once: a person dies once, and a stated time is passed once. So one file is one act for
    // good, whatever is recorded after it, and using it again only reads back what it did.
    case "LOSSES": {
      const { formation_id, unit_ids, statement } = act;
      const loss = { formation_id, unit_ids, statement, ruling: gmRuling(act.ruling) };
      return [step("losses", (p) => () => military.recordLosses({ ...p, ...loss }))];
    }
    case "COUNT": {
      const { ledger_id, at } = act;
      const time = new TemporalCoordinator(store, new StageProviderRegistry());
      const counts = new PopulationCountAdapter(store, time);
      return [step("count", (p) => () => counts.register({ ...p, ledger_id, at }))];
    }
  }
}

const factsOf = (store: Store) => ({ get: (key: string) => store.getFact(key) });
const timeOf = (t: CanonicalTime): string => `${t.value} ${quoted(t.unit)}`;

/** What stands between a ledger and its dead: how many are recorded, who is still to be counted, and when that is due. */
function deathsOf(store: Store, ledgerId: string): string[] {
  const facts = factsOf(store);
  const uncounted = uncountedDeaths(facts, ledgerId).flatMap((e) => e.affected.unit_ids);
  const next = pendingCount(facts, ledgerId);
  return [
    `deaths recorded in ledger ${quoted(ledgerId)}: ${recordedDeaths(facts, ledgerId).size}; not yet counted by Population: ${uncounted.length === 0 ? "none" : uncounted.map(quoted).join(", ")}`,
    `next count of this ledger: ${next ? `registered for canonical time ${timeOf(next.at)}, not yet run` : "none registered"}`,
  ];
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
    case "DISBAND": {
      const { ledger_id, formation_id } = act;
      const claimed = people(ledger_id, claimedFor(store, ledger_id, formation_id)?.unit_ids ?? []);
      if (standsOn(store, ledger_id, formation_id))
        return [
          `DISBAND formation ${quoted(formation_id)}, then release its people's claim in ledger ${quoted(ledger_id)}`,
          ...claimed,
        ];
      const f = readFormation(store, formation_id)?.formation;
      return [
        `RELEASE the people claimed for ${quoted(formation_id)} in ledger ${quoted(ledger_id)}; no formation is stood down`,
        ...claimed,
        ...(f?.status === "ACTIVE"
          ? [
              `  formation ${quoted(formation_id)} stays ACTIVE: it rests on its claim in ledger ${quoted(f.commitment.ledger_id)} for ${quoted(f.commitment.formation_id)}`,
            ]
          : []),
      ];
    }
    case "LOSSES": {
      const ledger = readFormation(store, act.formation_id)?.formation.commitment.ledger_id;
      const now = TemporalStateSchema.safeParse(store.getFact(TEMPORAL_STATE_KEY)?.value).data;
      return [
        `LOSSES in formation ${quoted(act.formation_id)}`,
        `  what happened: ${quoted(act.statement)}`,
        `  your ruling as GM that these people died of it: ${quoted(act.ruling)}`,
        `  at the campaign's own canonical time${now ? `, ${timeOf(now.canonical_time)}` : ""}: no other time can be stated`,
        ...people(ledger, act.unit_ids),
        `  A recorded death cannot be taken back.`,
      ];
    }
    case "COUNT":
      return [
        `COUNT the people of ledger ${quoted(act.ledger_id)} again at canonical time ${timeOf(act.at)}`,
        `  because: ${quoted(act.reason)} (part of this act's identity; the campaign does not keep the words)`,
        ...deathsOf(store, act.ledger_id).map((line) => `  ${line}`),
        `  A registered count cannot be withdrawn. The first explicit advance that reaches it runs it, with whatever else is due by then.`,
        `  Afterwards a closed setting declared where these people live is out of date: declare it again before the next gathering there.`,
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
        `  - ${quoted(m.unit_id)}: ${m.death === "COUNTED" ? "DEAD, and counted: no longer in the ledger" : m.death === "UNCOUNTED" ? "DEAD, not yet counted: still in the ledger until its next count" : m.presence === null ? "MISSING from the ledger" : `present at ${quoted(m.presence)}`}`,
    ),
    ...(r.deaths.length > 0 ? [`deaths ruled in this formation: ${r.deaths.length}`] : []),
    ...r.deaths.map(
      (d) =>
        `  - ${quoted(d.unit_id)}: at canonical time ${timeOf(d.at)}, ${d.counted ? "counted" : "not yet counted"}: ${quoted(d.statement)}`,
    ),
    `not modelled, so not reported: ${r.not_modelled.join(", ")}`,
  ];
}

const subjectFormation = (act: Exclude<FormationAct, { kind: "COUNT" }>): string =>
  "formation" in act ? act.formation.formation_id : act.formation_id;

/** What the last screen says the act does not do. */
const LIMITS: Record<"LOSSES" | "COUNT", readonly string[]> = {
  LOSSES: [
    `This records that these people are dead. From now on nobody can claim them, take them into a new unit, play them, occupy them or give`,
    `them a new demand to carry; they stay on this formation's roll. It moves no time, counts nobody, and says nothing about anyone else.`,
  ],
  COUNT: [
    `This states when Population next counts this ledger. It moves no time and counts nobody now. Nothing computed or suggested the time.`,
  ],
};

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
    const pending = steps.filter((s) => !committed(store, s));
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
          ...(act.kind === "LOSSES" || act.kind === "COUNT"
            ? LIMITS[act.kind]
            : [
                `This records who acts together, under what command and for what. It moves nobody, takes no time, and says nothing about`,
                `strength, morale, readiness, equipment, supply or lawful authority. No player character can be named in it.`,
              ]),
        ],
      );
      if (!confirmation || !consumeConfirmation(confirmation, "change-formation", subject))
        return result("DECLINED");
    }
    for (const [ranNow, step] of pending.entries()) {
      const done = await step.run();
      if (!done.ok) {
        const { code, message, details } = done.error;
        const reason = (details as { reason?: string } | undefined)?.reason;
        if (UNKNOWN_OUTCOME.has(code)) session.markAmbiguous();
        const earlier = steps.filter((s) => committed(store, s)).map((s) => s.name);
        // a claim that is gone, or gone and made anew by another act, cannot be finished by asking again; anything else left standing can
        const gone = reason === "NO_COMMITMENT" || reason === "OTHER_COMMITMENT";
        const over = earlier.length === 0 || (ranNow === 0 && gone);
        const status = UNKNOWN_OUTCOME.has(code)
          ? "FORMATION_OUTCOME_UNKNOWN"
          : over
            ? "FORMATION_REFUSED"
            : "FORMATION_INCOMPLETE";
        return result(
          status,
          [
            `${step.name}: ${message}`,
            ...(over && earlier.length > 0
              ? [`committed earlier by this same file: ${earlier.join(", ")}`]
              : []),
          ],
          reason ?? code,
        );
      }
      terminal.say(`PROGRESS ${step.name} COMMITTED`);
    }
    await session.close();
    return verified(params, act, id, pending.length === 0);
  });
}

/** A fresh, owner-verified reopen: what is reported is what the next process will find. */
async function verified(
  params: ChangeFormationParams,
  act: FormationAct,
  id: string,
  usedBefore: boolean,
): Promise<FormationResult> {
  const back = await CanonicalCampaign.open(params.campaignDir, {
    buildId: BUILD_ID,
    ...(params.campaignFs ? { fs: params.campaignFs } : {}),
  });
  if (!back.ok) return result("FORMATION_VERIFICATION_FAILED", [`reopen: ${back.error.code}`]);
  try {
    const { store } = back.value;
    // the act's steps are derived again from what was reopened: a claim that still stands leaves a DISBAND one step it has not committed
    if (back.value.verify().length > 0 || stepsOf(store, id, act).some((s) => !committed(store, s)))
      return result("FORMATION_VERIFICATION_FAILED");
    const again = usedBefore
      ? [`this file was used before: its act was already committed, and this run recorded nothing`]
      : [];
    if (act.kind === "LOSSES") {
      const ledger = readFormation(store, act.formation_id)!.formation.commitment.ledger_id;
      return result("FORMATION_LOSSES_RECORDED", [
        ...again,
        ...report(store, act.formation_id),
        ...deathsOf(store, ledger),
      ]);
    }
    if (act.kind === "COUNT") {
      const [step] = stepsOf(store, id, act);
      const object = TemporalObjectSchema.parse(
        store.getFact(temporalObjectKey(step!.publication.group_id))?.value,
      );
      return result("FORMATION_COUNT_REGISTERED", [
        ...again,
        `this file's count, for canonical time ${timeOf(act.at)}: ${object.next_boundary ? "not yet run" : "has run"}`,
        ...deathsOf(store, act.ledger_id),
      ]);
    }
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
