import { createHash } from "node:crypto";
import { z } from "zod";
import {
  AuthoredIntervalSchema,
  EstablishCorridorInputSchema,
  canonicalJson,
  fail,
  intervalOfInput,
  ok,
  topologyOfIntervalInput,
  worldCorridorIntervalKey,
  worldCorridorKey,
  type CommitReceipt,
  type EstablishCorridorWithIntervalInput,
  type Publication,
  type Result,
} from "@immortalis/contracts";
import { canonicalEqual, type CanonicalCampaign } from "@immortalis/engine";
import { OPERATOR_PUBLICATION_SECRECY } from "./commands.ts";
import { consumeConfirmation, requestOperatorConfirmation, subjectOf } from "./confirmation.ts";
import { readCorridorJson, type CorridorFileErrorCode } from "./corridor.ts";
import { UNKNOWN_OUTCOME } from "./original-pc.ts";
import { LocalOperatorSession } from "./session.ts";
import { strictSetupRefuses } from "./strict-setup-selection.ts";
import type { OperatorTerminal } from "./terminal.ts";

const FORMAT = "immortalis-corridor-with-interval";
const FORMAT_VERSION = 1;
const BASIS = "immortalis-corridor-with-interval:v1";
const VERB = "establish-corridor-with-interval";

export const IntervalCorridorFileSchema = z
  .strictObject({
    format: z.literal(FORMAT),
    format_version: z.literal(FORMAT_VERSION),
    corridor: EstablishCorridorInputSchema,
    interval: AuthoredIntervalSchema,
  })
  .refine(({ corridor }) => corridor.from_locus_id !== corridor.to_locus_id, {
    path: ["corridor", "to_locus_id"],
    message: "a corridor connects two distinct loci",
  });

type IntervalCorridorFile = z.infer<typeof IntervalCorridorFileSchema>;
type FileError = Exclude<CorridorFileErrorCode, "INVALID_CORRIDOR"> | "INPUT_INVALID";

export function readIntervalCorridorFile(path: string): Result<IntervalCorridorFile, FileError> {
  const read = readCorridorJson(path);
  if (!read.ok)
    return fail(
      read.error.code === "INVALID_CORRIDOR" ? "INPUT_INVALID" : read.error.code,
      read.error.message,
    );
  const parsed = IntervalCorridorFileSchema.safeParse(read.value);
  return parsed.success
    ? ok(parsed.data)
    : fail("INPUT_INVALID", "the file is not a valid corridor with an authored interval");
}

export function intervalCorridorIdentity(campaignId: string, doc: IntervalCorridorFile): string {
  return createHash("sha256")
    .update(canonicalJson({ campaign_id: campaignId, document: doc }), "utf8")
    .digest("hex");
}

type RejectedStatus =
  | FileError
  | "SESSION_UNAVAILABLE"
  | "CORRIDOR_INTERVAL_REFUSED"
  | "CORRIDOR_INTERVAL_OUTCOME_UNKNOWN"
  | "CORRIDOR_INTERVAL_VERIFICATION_FAILED"
  | "DECLINED";

export type IntervalCorridorResult =
  | { readonly status: RejectedStatus; readonly message: string; readonly code?: string }
  | {
      readonly status: "CORRIDOR_INTERVAL_READY";
      readonly receipt: CommitReceipt;
      readonly replayed: boolean;
    };

const rejected = (
  status: RejectedStatus,
  message: string,
  code?: string,
): IntervalCorridorResult => (code === undefined ? { status, message } : { status, message, code });

export const intervalCorridorUnavailable = () =>
  rejected("SESSION_UNAVAILABLE", "no such action is available");

const unknown = () =>
  rejected(
    "CORRIDOR_INTERVAL_OUTCOME_UNKNOWN",
    "retry with the same file to reconcile the outcome",
  );

const verificationFailed = () =>
  rejected("CORRIDOR_INTERVAL_VERIFICATION_FAILED", "the confirmed pair could not be verified");

interface StrictAccess {
  readonly campaignDir: string;
  readonly campaignId: string;
  readonly corridorFile: string;
  readonly origin: { readonly worldId: string; readonly locusId: string; readonly pcId: string };
  readonly terminal: OperatorTerminal;
  readonly selectionMacKey: Buffer;
  readonly openCampaign: typeof CanonicalCampaign.open;
  readonly matchesInput: (campaign: CanonicalCampaign) => boolean;
}

/** The enrolled conductor is the sole caller. The session lock spans the window check, confirmation and owner commit. */
export async function establishIntervalCorridor(
  access: StrictAccess,
): Promise<IntervalCorridorResult> {
  const read = readIntervalCorridorFile(access.corridorFile);
  if (!read.ok) return rejected(read.error.code, read.error.message, read.error.code);

  const { campaignDir, campaignId, openCampaign, origin, terminal } = access;
  const opened = await LocalOperatorSession.open(
    { campaignDir, expectedCampaignId: campaignId },
    openCampaign,
  );
  if (!opened.ok) return intervalCorridorUnavailable();
  const session = opened.value;

  try {
    const campaign = session.campaign;
    const store = campaign.store;
    if (
      (await strictSetupRefuses(campaign, campaignDir, access.selectionMacKey)) ||
      !access.matchesInput(campaign) ||
      !campaign.playerCharacter(origin.pcId)
    )
      return intervalCorridorUnavailable();

    const doc = read.value;
    const { world_id, from_locus_id, to_locus_id } = doc.corridor;
    if (
      world_id !== origin.worldId ||
      from_locus_id !== origin.locusId ||
      !campaign.locus(world_id, from_locus_id) ||
      !campaign.locus(world_id, to_locus_id)
    )
      return rejected(
        "CORRIDOR_INTERVAL_REFUSED",
        "the pair must lead from the Input locus to another committed locus in its world",
      );

    const identity = intervalCorridorIdentity(campaignId, doc);
    const cause = `operator-corridor-interval-cause:${identity}`;
    const publication: Publication & EstablishCorridorWithIntervalInput = {
      group_id: `operator-corridor-interval:${identity}`,
      intent_id: `operator-corridor-interval-intent:${identity}`,
      cause,
      basis: BASIS,
      secrecy: OPERATOR_PUBLICATION_SECRECY,
      corridor: doc.corridor,
      interval: doc.interval,
      author: { receipt_id: cause, source_version: BASIS },
    };
    const intervalKey = worldCorridorIntervalKey(world_id, from_locus_id, to_locus_id);
    const expected = [
      [
        worldCorridorKey(world_id, from_locus_id, to_locus_id),
        topologyOfIntervalInput(publication),
      ],
      [intervalKey, intervalOfInput(publication)],
    ] as const;

    const receiptOf = (held: CanonicalCampaign): CommitReceipt | undefined => {
      const group = held.store.committedGroup(publication.intent_id);
      if (
        held.store.head().campaign_id !== campaignId ||
        group?.group_id !== publication.group_id ||
        group.cause !== cause ||
        group.writes.length !== expected.length ||
        !expected.every(([key, value]) => {
          const fact = held.store.getFact(key);
          return (
            fact?.version === 1 &&
            fact.provenance.group_id === group.group_id &&
            fact.provenance.intent_id === publication.intent_id &&
            fact.provenance.cause === cause &&
            fact.basis === BASIS &&
            canonicalEqual(fact.value, value)
          );
        })
      )
        return undefined;
      return held.store.lookupReceipt(publication.intent_id) ?? undefined;
    };

    if (store.committedGroup(publication.intent_id)) {
      const receipt = receiptOf(campaign);
      return receipt
        ? { status: "CORRIDOR_INTERVAL_READY", receipt, replayed: true }
        : verificationFailed();
    }

    const before = store.listFacts();
    // A second pair is outside M1. For a changed submission to this same pair, the
    // create-only owner returns VERSION_CONFLICT on the topology or interval key.
    if (
      before.some(
        ({ key }) => key !== intervalKey && /^world\/[^/]+\/corridor-interval\//.test(key),
      )
    )
      return rejected(
        "CORRIDOR_INTERVAL_REFUSED",
        "the campaign already holds its authored corridor",
      );

    const subject = subjectOf({ verb: VERB, campaign_id: campaignId, identity });
    const confirmation = await requestOperatorConfirmation(
      {
        say: (line) => terminal.say(line),
        ask: (prompt) => terminal.ask(prompt),
        close: () => terminal.close(),
      },
      VERB,
      subject,
      [`Campaign ${JSON.stringify(campaignId)}`, JSON.stringify(doc, null, 2)],
    );
    if (!confirmation || !consumeConfirmation(confirmation, VERB, subject))
      return rejected("DECLINED", "the authored corridor and interval were not confirmed");

    const revision = store.head().revision;
    const committed = await campaign.establishCorridorWithInterval(publication);
    if (!committed.ok) {
      if (UNKNOWN_OUTCOME.has(committed.error.code)) {
        session.markAmbiguous();
        return unknown();
      }
      return rejected("CORRIDOR_INTERVAL_REFUSED", committed.error.message, committed.error.code);
    }

    await session.close();
    const reopened = await openCampaign(campaignDir, { audit: true });
    if (!reopened.ok) return verificationFailed();
    try {
      const receipt = receiptOf(reopened.value);
      const after = reopened.value.store;
      if (
        !receipt ||
        !canonicalEqual(receipt, committed.value.receipt) ||
        after.head().revision !== revision + 1 ||
        after.listFacts().length !== before.length + expected.length ||
        !before.every((fact) => {
          const held = after.getFact(fact.key);
          return held !== undefined && canonicalEqual(held, fact);
        })
      )
        return verificationFailed();
      return { status: "CORRIDOR_INTERVAL_READY", receipt, replayed: committed.value.replayed };
    } finally {
      await reopened.value.close();
    }
  } catch {
    return unknown();
  } finally {
    await session.close().catch(() => undefined);
  }
}
