import {
  TEMPORAL_STATE_KEY,
  type CanonicalTime,
  type CommitGroup,
  type CustodyStageRef,
  type OwnerFact,
  type StageKey,
  type TemporalCustodyProjection,
} from "@immortalis/contracts";
import { canonicalJson } from "@immortalis/contracts";
import { sha256Text } from "../hash.ts";

/**
 * T-ACT2-R1 shared clock-version custody (Sovereign ratifications of 16 Dec 2026: amended prospective effect custody and shared
 * clock-version custody). At any canonical clock version, the first transaction opened at that version to durably commit an owned
 * effect holds custody of that version until its matching lawful seal commits. While custody stands, no other transaction's first
 * owned effect and no other transaction's clock publication is admitted at that version. This is a technical non-admission, not a
 * player decision, cancellation, rebase or fabricated seal.
 *
 * Nothing here is an owner fact. The record is DERIVED from the committed owner groups, carried forward by the commit core one entry
 * at a time, published as the constant-size `temporal_custody` projection of every successor journal entry, and re-derived by strict
 * replay at the actual prestate. This module is pure: it holds the record type, the ordered accumulator and the seal-clearance
 * comparison, and reads no state.
 */
export type CustodyRecord = TemporalCustodyProjection;

/** A receipt address together with the StageKey the owner's own validator qualified for it. */
export interface OwnedStage {
  readonly stage: StageKey;
  readonly ref: CustodyStageRef;
}

const DOMAIN = "immortalis/t-act2-r1/custody-accumulator/v1";

/** The accumulator of an opening with no folded stage: a fixed domain-separated origin value. */
export const CUSTODY_ACCUMULATOR_ORIGIN = sha256Text(`${DOMAIN}\0origin`);

/** Folds one owned stage (StageKey, group and intent identity, revision and group hash) into an ordered accumulator. */
export function foldCustodyStage(accumulator: string, owned: OwnedStage): string {
  return sha256Text(
    `${DOMAIN}\0${accumulator}\0${canonicalJson({ stage: owned.stage, ref: owned.ref })}`,
  );
}

export interface CustodyClock {
  readonly version: number;
  readonly time: CanonicalTime;
  readonly group_id: string;
  readonly intent_id: string;
}

/** The clock the canonical `temporal/state` fact currently holds, or undefined when no temporal basis is established. */
export function clockOf(
  facts: ReadonlyMap<string, OwnerFact>,
  time: CanonicalTime | undefined,
): CustodyClock | undefined {
  const fact = facts.get(TEMPORAL_STATE_KEY);
  if (!fact || !time) return undefined;
  return {
    version: fact.version,
    time,
    group_id: fact.provenance.group_id,
    intent_id: fact.provenance.intent_id,
  };
}

/** The first owned effect of an opening: a record holding exactly that stage. */
export function openCustody(input: {
  readonly clock: CustodyClock;
  readonly authority: CustodyRecord["authority"];
  readonly transactionId: string;
  readonly stationaryPc: string | null;
  readonly owned: OwnedStage;
}): CustodyRecord {
  return {
    clock: {
      version: input.clock.version,
      time: input.clock.time,
      group_id: input.clock.group_id,
      intent_id: input.clock.intent_id,
    },
    authority: input.authority,
    transaction_id: input.transactionId,
    stationary_pc: input.stationaryPc,
    first: input.owned.ref,
    latest: input.owned.ref,
    count: 1,
    accumulator: foldCustodyStage(CUSTODY_ACCUMULATOR_ORIGIN, input.owned),
  };
}

/** A later owned stage of the same opening. */
export function extendCustody(record: CustodyRecord, owned: OwnedStage): CustodyRecord {
  return {
    ...record,
    latest: owned.ref,
    count: record.count + 1,
    accumulator: foldCustodyStage(record.accumulator, owned),
  };
}

/** The ordered fold of the distinct owned stages a seal accounts for, comparable with an active record. */
export function foldOwnedStages(owned: readonly OwnedStage[]): {
  readonly count: number;
  readonly first: CustodyStageRef | null;
  readonly latest: CustodyStageRef | null;
  readonly accumulator: string;
} {
  const ordered = [...owned].sort((a, b) => a.ref.revision - b.ref.revision);
  let accumulator = CUSTODY_ACCUMULATOR_ORIGIN;
  for (const stage of ordered) accumulator = foldCustodyStage(accumulator, stage);
  return {
    count: ordered.length,
    first: ordered[0]?.ref ?? null,
    latest: ordered[ordered.length - 1]?.ref ?? null,
    accumulator,
  };
}

export const sameStageRef = (a: CustodyStageRef, b: CustodyStageRef): boolean =>
  a.group_id === b.group_id &&
  a.intent_id === b.intent_id &&
  a.revision === b.revision &&
  a.group_sha256 === b.group_sha256;

/** Whether an ordered fold of owned stages is exactly the one the active record holds, including count, first and last. */
export function settlesCustody(
  record: CustodyRecord,
  folded: ReturnType<typeof foldOwnedStages>,
): boolean {
  return (
    folded.count === record.count &&
    folded.first !== null &&
    folded.latest !== null &&
    sameStageRef(folded.first, record.first) &&
    sameStageRef(folded.latest, record.latest) &&
    folded.accumulator === record.accumulator
  );
}

/** Whether a group is shaped as an IM-02 owner stage by its identity (not proof of ownership: that is the owner validator's). */
export const isStageShaped = (
  group: Pick<CommitGroup, "group_id" | "intent_id" | "cause">,
): boolean =>
  group.group_id.startsWith("stage-group:") &&
  group.intent_id.startsWith("stage-intent:") &&
  custodyTransactionOf(group.cause) !== undefined;

export function custodyTransactionOf(cause: string): string | undefined {
  return cause.startsWith("transaction:") && cause.length > "transaction:".length
    ? cause.slice("transaction:".length)
    : undefined;
}

/** Appended to the checkpoint verifier of a custody-policy (R1 genesis) package ONLY, so a checkpoint earned without the verifier is never trusted by one. */
export const T_ACT2_R1_CUSTODY_CHECKPOINT_SEGMENT = "+T-ACT2-R1-CUSTODY-CHECKPOINT-V1";

/** The ONE effective checkpoint verifier selection, shared by the loaders and the core's checkpoint-state comparison. */
export const custodyVerifierId = <T extends string | null>(base: T, custodyPolicy: boolean): T =>
  (custodyPolicy && base !== null ? `${base}${T_ACT2_R1_CUSTODY_CHECKPOINT_SEGMENT}` : base) as T;
