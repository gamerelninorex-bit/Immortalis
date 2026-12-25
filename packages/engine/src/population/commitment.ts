import {
  BoundaryIndexSchema,
  CANON_WRITE_AUTHORITY,
  COMMITMENT_LAYER,
  CanonicalTimeSchema,
  CohortFactSchema,
  EXTRACTION_OBJECT_PREFIX,
  EntityId,
  FACET_POPULATION_COMMITMENT,
  MilitaryFormationSchema,
  OWNER_MILITARY,
  OWNER_POPULATION,
  PLAYER_CHARACTER_BINDING_KEY,
  POPULATION_CLOSE_BASIS,
  POPULATION_OPERATION_RECONCILE,
  PlayerCharacterBindingSchema,
  PopulationBasisSchema,
  PopulationCommitmentRegisterSchema,
  PublicationSchema,
  ReconciliationCloseSchema,
  ConsequenceRegisterSchema,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  TEMPORAL_STATE_KEY,
  TemporalObjectSchema,
  TemporalStateSchema,
  compareTime,
  fail,
  militaryFormationKey,
  militaryLossRegisterKey,
  pcCollectionRequestId,
  populationCloseKey,
  populationCohortKey,
  populationCommitmentKey,
  populationLedgerKey,
  productionExtractionKey,
  productionExtractionObjectId,
  temporalObjectKey,
  type BoundaryIndex,
  type CanonicalTime,
  type CommitGroup,
  type OwnerFact,
  type PopulationCommitment,
  type PopulationCommitmentRegister,
  type Publication,
  type Result,
  type SourceFactRef,
  type TemporalObject,
} from "@immortalis/contracts";
import type { CampaignState } from "../commit/campaign-core.ts";
import { canonicalEqual } from "../hash.ts";
import { firstHeld, heldNow } from "../military/capture.ts";
import {
  firstRecordedDead,
  personalHolds,
  recordedDeaths,
  uncountedDeaths,
  type UnitHeld,
} from "../military/loss.ts";
import { factKind } from "../owners/registry.ts";
import { isRejection, reject, requirePrerequisite, type Rejection } from "../owners/rejection.ts";
import { pcOccupancyState } from "../pc-collection/state.ts";
import type { CampaignStore, CommitOutcome, StoreCommitErrorCode } from "../persistence/store.ts";
import type { TemporalCoordinator } from "../temporal/coordinator.ts";
import { populationBarrierEvaluator } from "./barrier.ts";
import { populationReconcileDeclaration, populationTemporalObject } from "./declaration.ts";

/**
 * FORCE-1a — Population's explicit commitments (WS-001 §28; F-017 PC-01 and PCB-01; brief revision 2, T2, T3, T5, T8).
 *
 * One group changes one ledger's register by exactly one claim: it registers a new claim of named units, or releases one. Everything a
 * registration relies on is re-derived from the committed state it is judged against, live and again on strict replay:
 *
 *  - the ledger stands at its own latest ordinary close (T2: before the first close there is none), and no consequence that is already
 *    committed, due and not yet reconciled touches the units (PCB-01, answered by Population's existing evaluator);
 *  - each unit is in the ledger, is not a player character, and is held by no occupancy record and no other claim;
 *  - no unit is recorded dead (FORCE-2a), counted or not: Military's loss register is read here by this rule itself, whatever sources the
 *    claim names. A later producer of Population consequences is not covered by that read and must be added to it before it ships;
 *  - no unit is held captive (FORCE-2b): World-State's custody record is read here by this rule itself, in the same way;
 *  - the GM's ruling is part of the claim (the contract refuses a claim without it).
 *
 * The second half of this module is the count a recorded death calls for. Nothing here reconciles, counts available people, reads a labour
 * figure or moves time.
 */
type Facts = CampaignState["facts"];

const latest = <T>(
  facts: Pick<Facts, "get">,
  key: string,
  schema: { safeParse(v: unknown): { success: boolean; data?: T } },
): { readonly fact: OwnerFact; readonly value: T } | undefined => {
  const fact = facts.get(key);
  const r = fact && schema.safeParse(fact.value);
  return fact && r?.success ? { fact, value: r.data as T } : undefined;
};

/** The registers of pending consequences the ledger's latest close is known to have read or consumed from: none may go unnamed. */
export function knownConsequenceSources(
  facts: Pick<Facts, "get">,
  ledgerId: string,
): SourceFactRef[] {
  const ledger = latest(facts, populationLedgerKey(ledgerId), PopulationBasisSchema);
  const close = latest(facts, populationCloseKey(ledgerId), ReconciliationCloseSchema);
  const known = new Map<string, SourceFactRef>();
  for (const e of [...(close?.value.entries ?? []), ...(close?.value.exits ?? [])])
    known.set(e.source.fact_key, e.source);
  for (const { key } of ledger?.value.basis_stamp.constituents ?? []) {
    const register = latest(facts, key, ConsequenceRegisterSchema);
    if (register?.value.ledger_id === ledgerId)
      known.set(key, { owner: register.fact.owner, fact_key: key });
  }
  return [...known.values()].sort((a, b) => (a.fact_key < b.fact_key ? -1 : 1));
}

/** The committed, due and unreconciled consequences that touch any of these units (PCB-01). */
function pendingFor(
  facts: Facts,
  ledgerId: string,
  claim: PopulationCommitment,
): readonly string[] {
  const sources = claim.basis.consequence_sources;
  if (sources.length === 0) return [];
  const getFact = (key: string) => facts.get(key);
  const answer = populationBarrierEvaluator.evaluate(
    {
      barrier: "PCB-01",
      population: { ledger_id: ledgerId, cohort_id: null },
      discrete_facets: ["MEMBERSHIP"],
      consequence_sources: sources,
      reconciliation_object_id: "population-commitment-check",
      close_basis: POPULATION_CLOSE_BASIS,
    },
    claim.basis.registered_at,
    getFact,
  );
  if (!answer.due) return [];
  const due = new Set(answer.envelope_ids);
  const units = new Set(claim.unit_ids);
  return sources.flatMap(({ fact_key }) =>
    (latest(facts, fact_key, ConsequenceRegisterSchema)?.value.envelopes ?? [])
      .filter((e) => due.has(e.envelope_id) && e.affected.unit_ids.some((u) => units.has(u)))
      .map((e) => e.envelope_id),
  );
}

const incompatible = (reason: string, message: string, more: Record<string, unknown> = {}) =>
  reject("CLAIM_INCOMPATIBLE", message, { reason, ...more });

function registrationCheck(
  group: CommitGroup,
  state: CampaignState,
  ledgerId: string,
  claim: PopulationCommitment,
  heldElsewhere: UnitHeld,
): Rejection | null {
  const { facts } = state;
  const closeKey = populationCloseKey(ledgerId);
  if (!facts.has(closeKey))
    return reject(
      "PREREQUISITE_MISSING",
      "no Population ordinary close of this ledger is committed: people are claimed only after its first one",
      { reason: "NO_POPULATION_CLOSE", key: closeKey },
    );
  for (const [key, what] of [
    [populationLedgerKey(ledgerId), "the Population ledger"],
    [closeKey, "the ledger's latest ordinary close"],
    [TEMPORAL_STATE_KEY, "the canonical temporal state"],
  ] as const) {
    const held = requirePrerequisite(group, state, key, what);
    if (isRejection(held)) return held;
  }
  const ledger = latest(facts, populationLedgerKey(ledgerId), PopulationBasisSchema);
  const close = latest(facts, closeKey, ReconciliationCloseSchema);
  const clock = latest(facts, TEMPORAL_STATE_KEY, TemporalStateSchema);
  if (
    !ledger ||
    !close ||
    !clock ||
    close.value.closing.ledger_version !== ledger.fact.version ||
    close.fact.provenance.group_id !== ledger.fact.provenance.group_id
  )
    return reject("REFERENCE_INVALID", "the ledger does not stand at its latest ordinary close");
  const { basis } = claim;
  if (
    claim.registered_by !== group.group_id ||
    basis.ledger_version !== ledger.fact.version ||
    basis.close_version !== close.fact.version ||
    !canonicalEqual(basis.registered_at, clock.value.canonical_time)
  )
    return reject(
      "REFERENCE_INVALID",
      "a claim records the committing group, ledger, close and canonical time it was judged on",
    );
  const declared = new Map(basis.consequence_sources.map((s) => [s.fact_key, s.owner]));
  for (const s of knownConsequenceSources(facts, ledgerId))
    if (declared.get(s.fact_key) !== s.owner)
      return reject(
        "REFERENCE_INVALID",
        "a register the latest close read is not among the consequence sources examined",
        { key: s.fact_key },
      );
  for (const [key, owner] of declared) {
    const fact = facts.get(key);
    if ((fact && fact.owner !== owner) || !readsCurrent(group, state, key))
      return reject(
        "REFERENCE_INVALID",
        "a consequence source is read from its own owner, as it is",
        {
          key,
        },
      );
  }
  if (facts.has(militaryFormationKey(claim.formation_id)))
    return incompatible(
      "FORMATION_ID_USED",
      "a formation identifier is used once: this one already has a record",
    );
  const dead = firstRecordedDead(facts, ledgerId, claim.unit_ids);
  if (dead !== undefined)
    return incompatible("UNIT_DEAD", "a person recorded dead is never claimed", { unit_id: dead });
  const captive = firstHeld(facts, ledgerId, claim.unit_ids);
  if (captive !== undefined)
    return incompatible("UNIT_HELD", `${captive} is held captive and is not claimed`, {
      unit_id: captive,
    });
  const inLedger = new Set(ledger.value.units.map((u) => u.unit_id));
  const holdOf = personalHolds(facts, heldElsewhere);
  for (const unit_id of claim.unit_ids) {
    if (!inLedger.has(unit_id))
      return incompatible("UNIT_NOT_IN_LEDGER", "the ledger does not hold this unit", { unit_id });
    const hold = holdOf(unit_id);
    if (hold)
      return incompatible(
        hold,
        hold === "UNIT_OCCUPIED"
          ? "a current occupancy record holds this unit"
          : "a player character is never enlisted",
        { unit_id },
      );
  }
  const pending = pendingFor(facts, ledgerId, claim);
  if (pending.length > 0)
    return incompatible(
      "RECONCILIATION_DUE",
      "a committed consequence for these people is not yet in the latest Population close: that reconciliation is due first",
      { envelope_ids: pending },
    );
  return null;
}

/** The group read the key as it is now: its current version, or its absence. */
const readsCurrent = (group: CommitGroup, state: CampaignState, key: string): boolean =>
  group.reads.some((r) => r.key === key && r.version === (state.facts.get(key)?.version ?? 0));

/** T5: Military retires first. A claim no formation ever rested on may be released as it is. */
function releaseCheck(
  group: CommitGroup,
  state: CampaignState,
  ledgerId: string,
  formationId: string,
): Rejection | null {
  const key = militaryFormationKey(formationId);
  if (!readsCurrent(group, state, key))
    return reject("REFERENCE_INVALID", "a release reads its formation as it is", { key });
  const formation = latest(state.facts, key, MilitaryFormationSchema);
  if (!formation) return null;
  if (
    formation.value.status === "ACTIVE" &&
    formation.value.commitment.ledger_id === ledgerId &&
    formation.value.commitment.formation_id === formationId
  )
    return incompatible(
      "FORMATION_ACTIVE",
      "Military stands the formation down before Population releases its people",
    );
  const held = requirePrerequisite(group, state, key, "the formation that was stood down");
  return isRejection(held) ? held : null;
}

/** IM-04: the whole rule of a commitment-register group, on the state it is judged against. Live admission and strict replay share it. */
export function populationCommitmentGroupCheck(
  group: CommitGroup,
  state: CampaignState,
  heldElsewhere: UnitHeld,
): Rejection | null {
  const w = group.writes[0];
  const next = PopulationCommitmentRegisterSchema.safeParse(w?.value);
  if (!w || group.writes.length !== 1 || !next.success)
    return reject("VALUE_INVALID", "a commitment group writes exactly one lawful register");
  const ledgerId = next.data.ledger_id;
  if (w.key !== populationCommitmentKey(ledgerId))
    return reject("KEY_NOT_ADMITTED", "a register is at its own ledger's key", { key: w.key });
  const prior = latest(state.facts, w.key, PopulationCommitmentRegisterSchema);
  if (prior) {
    const held = requirePrerequisite(group, state, w.key, "the register it advances");
    if (isRejection(held)) return held;
  }
  const was = new Map((prior?.value.commitments ?? []).map((c) => [c.formation_id, c]));
  const now = new Map(next.data.commitments.map((c) => [c.formation_id, c]));
  const added = next.data.commitments.filter((c) => !was.has(c.formation_id));
  const removed = [...was.keys()].filter((id) => !now.has(id));
  if (
    added.length + removed.length !== 1 ||
    [...now].some(([id, c]) => was.has(id) && !canonicalEqual(was.get(id), c))
  )
    return reject(
      "VALUE_INVALID",
      "one group registers one new claim or releases one, and leaves every other claim exactly as it is",
    );
  return added[0]
    ? registrationCheck(group, state, ledgerId, added[0], heldElsewhere)
    : releaseCheck(group, state, ledgerId, removed[0]!);
}

const REGISTER_KEY_LEDGER = /^population\/([^/]+)\/ledger$/;

/**
 * T3 and T8, the other direction: a person any ledger's register claims, any ledger's loss register records dead (FORCE-2a), or
 * World-State holds as a captive from any ledger (FORCE-2b) is neither taken into a personal occupied interval nor made a player
 * character. Used only when one of those is written. The ledgers are found the way the occupancy's own aggregate check already finds
 * them; two registers and this person's custody record are then read for each.
 */
export function claimedPersonViolation(facts: Facts, unitId: string): Rejection | null {
  for (const key of facts.keys()) {
    const ledgerId = REGISTER_KEY_LEDGER.exec(key)?.[1];
    if (ledgerId && recordedDeaths(facts, ledgerId).has(unitId))
      return incompatible("UNIT_DEAD", "this person is recorded dead", { unit_id: unitId });
    if (ledgerId && heldNow(facts, ledgerId)(unitId))
      return incompatible("UNIT_HELD", "this person is held captive", { unit_id: unitId });
    const register =
      ledgerId &&
      latest(facts, populationCommitmentKey(ledgerId), PopulationCommitmentRegisterSchema);
    const claim = register && register.value.commitments.find((c) => c.unit_ids.includes(unitId));
    if (claim)
      return incompatible(
        "PERSON_COMMITTED",
        "a formation's commitment already claims this person",
        {
          unit_id: unitId,
          formation_id: claim.formation_id,
        },
      );
  }
  return null;
}

// -- the count a recorded death calls for (FORCE-2a, brief revision 5, T3) ------------------------------------------

/** One later count of a ledger that already had its first: its identity and the time the GM states for it. */
export interface PopulationCount {
  readonly ledger_id: string;
  readonly count_id: string;
  readonly at: CanonicalTime;
}

/** The indexed boundary of a reconciliation of this ledger that is registered and has not run, whoever registered it. */
export function pendingCount(
  facts: Pick<Facts, "get">,
  ledgerId: string,
): BoundaryIndex["entries"][number] | undefined {
  const ledgerKey = populationLedgerKey(ledgerId);
  return latest(facts, TEMPORAL_BOUNDARY_INDEX_KEY, BoundaryIndexSchema)?.value.entries.find((e) =>
    latest(facts, temporalObjectKey(e.object_id), TemporalObjectSchema)?.value.dependencies.some(
      (d) => d.stage.owner_operation.owner === OWNER_POPULATION && d.produces.includes(ledgerKey),
    ),
  );
}

/**
 * The one object a count may be: Population's own reconciliation of the ledger, resolved so far to its latest close, reading Military's loss
 * register, and recomposing exactly the Cohorts that close recomposed. Every count is held to that, so they are the ones the first count's
 * declaration named.
 */
function countObject(
  facts: Pick<Facts, "get">,
  { ledger_id, count_id, at }: PopulationCount,
): TemporalObject | undefined {
  const close = latest(facts, populationCloseKey(ledger_id), ReconciliationCloseSchema)?.value;
  return (
    close &&
    populationTemporalObject({
      objectId: count_id,
      ledgerId: ledger_id,
      lastResolvedBasis: close.resolution_point,
      nextBoundary: { boundary_id: `${count_id}:boundary`, at },
      declaration: populationReconcileDeclaration({
        ledgerId: ledger_id,
        resultId: count_id,
        cohortIds: close.cohorts.map((c) => c.cohort_id),
        criteria: [],
        consequenceSources: [
          { owner: OWNER_MILITARY, fact_key: militaryLossRegisterKey(ledger_id) },
        ],
      }),
    })
  );
}

/**
 * Has the bound character a gathering whose start was cut short: its work recorded, its finish never scheduled? Read by fixed key. The
 * occupancy is asked by the engine's own rule, because the stored status stays `OPEN` after an ordinary finish; and a finish that was ever
 * scheduled keeps its temporal object, so a gathering that was stopped or settled, even partway, is never taken for this.
 */
function hasCutStart(facts: Pick<Facts, "get">): boolean {
  const has = (key: string) => facts.get(key) !== undefined;
  const pcId = latest(facts, PLAYER_CHARACTER_BINDING_KEY, PlayerCharacterBindingSchema)?.value
    .active_pc.entity_id;
  if (pcId === undefined) return false;
  const occupancy = pcOccupancyState({ get: (key) => facts.get(key), has }, pcId);
  if (occupancy.state !== "OPEN") return false;
  const work = pcCollectionRequestId(pcId, occupancy.act_id);
  return (
    has(productionExtractionKey(work)) &&
    !has(temporalObjectKey(productionExtractionObjectId(work)))
  );
}

/** Why this ledger cannot be counted at this time, or null. Nothing here proposes another. */
export function countViolation(
  facts: Pick<Facts, "get">,
  { ledger_id, at }: PopulationCount,
): Rejection | null {
  const close = latest(facts, populationCloseKey(ledger_id), ReconciliationCloseSchema)?.value;
  const now = latest(facts, TEMPORAL_STATE_KEY, TemporalStateSchema)?.value.canonical_time;
  if (!close || !now)
    return reject(
      "PREREQUISITE_MISSING",
      "no Population ordinary close of this ledger is committed: a later count follows a first one",
      { reason: "NO_POPULATION_CLOSE" },
    );
  const pending = pendingCount(facts, ledger_id);
  if (pending)
    return incompatible(
      "COUNT_PENDING",
      `a count of this ledger is already registered for ${pending.at.value} ${pending.at.unit} and has not run`,
      { at: pending.at },
    );
  if (uncountedDeaths(facts, ledger_id).length === 0)
    return incompatible(
      "NO_UNCOUNTED_DEATH",
      "no recorded death of this ledger is still to be counted: a count is called for by a death, never by a calendar",
    );
  if (compareTime(now, at) !== -1)
    return incompatible(
      "COUNT_NOT_LATER",
      `a count is stated for a time after the campaign's own, ${now.value} ${now.unit}, in the same unit`,
      { now },
    );
  const external = close.cohorts.find(
    ({ cohort_id }) =>
      latest(facts, populationCohortKey(ledger_id, cohort_id), CohortFactSchema)?.value.ref
        .criterion.ref !== null,
  );
  if (external)
    return incompatible(
      "EXTERNAL_CRITERION",
      "a Cohort this count recomposes depends on another owner's criterion, which nothing here can supply",
      { cohort_id: external.cohort_id },
    );
  // Whatever time is stated. A count moves the ledger a gathering in progress has pinned, and is one more boundary to cross: an advance of
  // that gathering left unfinished or held keeps its first target, and could then never be finished, resumed or settled.
  const gathering = latest(
    facts,
    TEMPORAL_BOUNDARY_INDEX_KEY,
    BoundaryIndexSchema,
  )?.value.entries.find((e) => e.object_id.startsWith(EXTRACTION_OBJECT_PREFIX));
  if (gathering)
    return incompatible(
      "GATHERING_IN_PROGRESS",
      `a gathering is in progress, due to finish at ${gathering.at.value} ${gathering.at.unit}: wait until it has ended, whatever time is stated`,
      { at: gathering.at },
    );
  // A finish scheduled after the count was registered would get round the rule that none may fall at or after one.
  return hasCutStart(facts)
    ? incompatible(
        "GATHERING_IN_PROGRESS",
        "a gathering's start was cut short, and waiting does not end that: present the confirmed start again (collect-continue), which completes it",
      )
    : null;
}

/**
 * T3, live and on replay. It judges only the registration of a count that reads a loss register: a first count reads none, so every
 * campaign without a recorded death is registered and replayed exactly as before. Such a count is registered alone: everything here is
 * judged on the state before the group, where two counts, or a count and a gathering, would not see each other.
 */
export function populationCountCheck(group: CommitGroup, state: CampaignState): Rejection | null {
  const lossRegister = factKind("military_loss_register");
  for (const w of group.writes) {
    if (w.expected_version !== 0 || !factKind("temporal_object").keyPattern.test(w.key)) continue;
    const object = TemporalObjectSchema.safeParse(w.value).data;
    const declaration = object?.dependencies.find(
      (d) =>
        d.stage.owner_operation.owner === OWNER_POPULATION &&
        d.stage.owner_operation.operation === POPULATION_OPERATION_RECONCILE &&
        d.reads.some((r) => lossRegister.keyPattern.test(r.source.fact_key)),
    );
    if (!object || !declaration) continue;
    if (
      group.writes.length !== 2 ||
      !group.writes.some(({ key }) => key === TEMPORAL_BOUNDARY_INDEX_KEY)
    )
      return reject(
        "VALUE_INVALID",
        "a group that registers a later count writes that count's object and the temporal boundary index, and nothing else",
        { reason: "COUNT_NOT_ALONE" },
      );
    const count = {
      ledger_id: declaration.reads
        .map((r) => lossRegister.keyPattern.exec(r.source.fact_key)?.[1])
        .find((id) => id !== undefined)!,
      count_id: object.object_id,
      at: object.next_boundary?.at ?? object.last_resolved_basis,
    };
    const refused = countViolation(state.facts, count);
    if (refused) return refused;
    if (!canonicalEqual(object, countObject(state.facts, count)))
      return reject(
        "VALUE_INVALID",
        "a later count is exactly Population's own reconciliation of the ledger its deaths are recorded against, at one stated time",
      );
  }
  return null;
}

// -- the owner path -----------------------------------------------------------------------------------------

export type CommitmentErrorCode = StoreCommitErrorCode | "INPUT_INVALID";
type Outcome = Promise<Result<CommitOutcome, CommitmentErrorCode>>;

/**
 * RC-16: an act already committed under this intent is returned as its original receipt when it is the same act, and refused as a
 * conflict when it is not. `same` compares what the caller authored; the group's own saved pins are evidence, not input.
 */
export function replayOriginal(
  store: CampaignStore,
  p: Publication,
  same: (group: CommitGroup) => boolean,
): Outcome | null {
  const group = store.committedGroup(p.intent_id);
  if (!group) return null;
  const [w] = group.writes;
  return group.group_id === p.group_id &&
    group.cause === p.cause &&
    w?.basis === p.basis &&
    w.secrecy === p.secrecy &&
    same(group)
    ? store.commit(group)
    : Promise.resolve(
        fail("INTENT_CONFLICT", "this intent is already committed with different content", {
          intent_id: p.intent_id,
        }),
      );
}

/** The group one owner publishes: its own kind's facet and rule, the facts it read, and the groups that committed them. */
export function ownerGroup(
  store: CampaignStore,
  kindId: Parameters<typeof factKind>[0],
  p: Publication,
  readKeys: readonly string[],
  writes: readonly { readonly key: string; readonly value: unknown }[],
): CommitGroup {
  const kind = factKind(kindId);
  const facts = [...new Set(readKeys)].map((key) => ({ key, fact: store.getFact(key) }));
  return {
    campaign_id: store.head().campaign_id,
    group_id: p.group_id,
    intent_id: p.intent_id,
    owner: kind.owner,
    facet: kind.facet,
    cause: p.cause,
    rule: kind.rule,
    authority: { ...CANON_WRITE_AUTHORITY },
    reads: facts.map(({ key, fact }) => ({ key, version: fact?.version ?? 0 })),
    depends_on: [...new Set(facts.flatMap(({ fact }) => (fact ? [fact.provenance.group_id] : [])))],
    writes: writes.map(({ key, value }) => ({
      key,
      owner: kind.owner,
      facet: kind.facet,
      value: value as CommitGroup["writes"][number]["value"],
      unit: null,
      basis: p.basis,
      secrecy: p.secrecy,
      expected_version: store.getFact(key)?.version ?? 0,
    })),
  };
}

export interface RegisterCommitmentInput {
  readonly ledger_id: string;
  readonly formation_id: string;
  readonly unit_ids: readonly string[];
  readonly ruling: unknown;
  /** further registers of pending consequences the caller knows of; those the latest close read are always examined */
  readonly consequence_sources?: readonly SourceFactRef[];
}

const views = (store: CampaignStore): Pick<Facts, "get"> => ({ get: (k) => store.getFact(k) });

/** One ledger's register as committed, or undefined when nothing was ever claimed from it. A point read. */
export const readPopulationCommitments = (
  store: Pick<CampaignStore, "getFact">,
  ledgerId: string,
) =>
  latest<PopulationCommitmentRegister>(
    { get: (k) => store.getFact(k) },
    populationCommitmentKey(ledgerId),
    PopulationCommitmentRegisterSchema,
  );

export class PopulationCommitmentAdapter {
  readonly #store: CampaignStore;
  constructor(store: CampaignStore) {
    this.#store = store;
  }

  /** Registers one claim. The unit list is taken exactly as given: a unit named twice is refused, never merged. */
  register(input: Publication & { readonly claim: RegisterCommitmentInput }): Outcome {
    const store = this.#store;
    const { claim, ...rest } = input;
    const p = PublicationSchema.safeParse(rest);
    if (!p.success) return Promise.resolve(fail("INPUT_INVALID", "publication failed validation"));
    const key = populationCommitmentKey(claim.ledger_id);
    const unit_ids = [...claim.unit_ids].sort();
    const authored = (c: PopulationCommitment | undefined) =>
      !!c &&
      canonicalEqual(c.unit_ids, unit_ids) &&
      canonicalEqual(c.ruling, claim.ruling) &&
      (claim.consequence_sources ?? []).every((s) =>
        c.basis.consequence_sources.some((x) => canonicalEqual(x, s)),
      );
    const replayed = replayOriginal(store, p.data, (g) => {
      const r = PopulationCommitmentRegisterSchema.safeParse(g.writes[0]?.value);
      return (
        g.writes[0]?.key === key &&
        r.success &&
        authored(
          r.data.commitments.find(
            (c) => c.formation_id === claim.formation_id && c.registered_by === g.group_id,
          ),
        )
      );
    });
    if (replayed) return replayed;
    const ledgerKey = populationLedgerKey(claim.ledger_id);
    const closeKey = populationCloseKey(claim.ledger_id);
    const sources = new Map(
      [
        ...(claim.consequence_sources ?? []),
        ...knownConsequenceSources(views(store), claim.ledger_id),
      ].map((s) => [s.fact_key, s]),
    );
    const prior = readPopulationCommitments(store, claim.ledger_id);
    // said here by name: the register's contract cannot hold a unit twice, and would refuse the whole value without saying whom
    const named = new Set(unit_ids);
    const claimed = (prior?.value.commitments ?? [])
      .flatMap(({ formation_id, unit_ids: held }) =>
        held.filter((u) => named.has(u)).map((unit_id) => ({ unit_id, formation_id })),
      )
      .sort((a, b) => (a.unit_id < b.unit_id ? -1 : 1));
    if (claimed.length > 0)
      return Promise.resolve(
        fail(
          "CLAIM_INCOMPATIBLE",
          `already claimed: ${claimed.map((c) => `${c.unit_id} (for ${c.formation_id})`).join(", ")}`,
          { reason: "UNIT_ALREADY_CLAIMED", claimed },
        ),
      );
    const standing = prior?.value.commitments.find((c) => c.formation_id === claim.formation_id);
    if (standing)
      return Promise.resolve(
        fail(
          "CLAIM_INCOMPATIBLE",
          `${claim.formation_id} already holds a claim, on ${standing.unit_ids.join(", ")}: release it first, or use another identifier`,
          {
            reason: "FORMATION_ALREADY_CLAIMED",
            formation_id: claim.formation_id,
            unit_ids: standing.unit_ids,
          },
        ),
      );
    const clock = store.getFact(TEMPORAL_STATE_KEY)?.value as
      { canonical_time?: unknown } | undefined;
    const added = {
      layer: COMMITMENT_LAYER,
      formation_id: claim.formation_id,
      unit_ids,
      ruling: claim.ruling,
      registered_by: p.data.group_id,
      basis: {
        ledger_version: store.getFact(ledgerKey)?.version ?? 0,
        close_version: store.getFact(closeKey)?.version ?? 0,
        registered_at: clock?.canonical_time ?? null,
        consequence_sources: [...sources.values()].sort((a, b) =>
          a.fact_key < b.fact_key ? -1 : 1,
        ),
      },
    };
    if (!store.getFact(closeKey))
      return Promise.resolve(
        fail(
          "PREREQUISITE_MISSING",
          "no Population ordinary close of this ledger is committed: people are claimed only after its first one",
          { reason: "NO_POPULATION_CLOSE", key: closeKey },
        ),
      );
    const commitments = [...(prior?.value.commitments ?? []), added].sort((a, b) =>
      a.formation_id < b.formation_id ? -1 : 1,
    );
    return store.commit(
      ownerGroup(
        store,
        "population_commitment",
        p.data,
        [ledgerKey, closeKey, TEMPORAL_STATE_KEY, ...sources.keys(), ...(prior ? [key] : [])],
        [{ key, value: registerValue(claim.ledger_id, commitments) }],
      ),
    );
  }

  /** Releases one claim whose formation was stood down, or that no formation ever rested on. */
  release(
    input: Publication & { readonly ledger_id: string; readonly formation_id: string },
  ): Outcome {
    const store = this.#store;
    const { ledger_id, formation_id, ...rest } = input;
    const p = PublicationSchema.safeParse(rest);
    if (!p.success) return Promise.resolve(fail("INPUT_INVALID", "publication failed validation"));
    const key = populationCommitmentKey(ledger_id);
    const formationKey = militaryFormationKey(formation_id);
    const replayed = replayOriginal(
      store,
      p.data,
      (g) => g.writes[0]?.key === key && g.reads.some((r) => r.key === formationKey),
    );
    if (replayed) return replayed;
    const prior = readPopulationCommitments(store, ledger_id);
    if (!prior?.value.commitments.some((c) => c.formation_id === formation_id))
      return Promise.resolve(
        fail("PREREQUISITE_MISSING", "the ledger's register holds no claim for this formation", {
          reason: "NO_COMMITMENT",
        }),
      );
    return store.commit(
      ownerGroup(
        store,
        "population_commitment",
        p.data,
        [key, formationKey],
        [
          {
            key,
            value: registerValue(
              ledger_id,
              prior.value.commitments.filter((c) => c.formation_id !== formation_id),
            ),
          },
        ],
      ),
    );
  }
}

const registerValue = (ledger_id: string, commitments: readonly unknown[]) => ({
  ledger_id,
  commitments,
  committer: { owner: OWNER_POPULATION, facet: FACET_POPULATION_COMMITMENT },
});

/** Registers the later count of a ledger the GM stated a time for. It runs nothing: an explicit advance that reaches the time does. */
export class PopulationCountAdapter {
  readonly #store: CampaignStore;
  readonly #time: Pick<TemporalCoordinator, "registerObject">;
  constructor(store: CampaignStore, time: Pick<TemporalCoordinator, "registerObject">) {
    this.#store = store;
    this.#time = time;
  }

  register(
    input: Publication & { readonly ledger_id: string; readonly at: CanonicalTime },
  ): Promise<Result<CommitOutcome, string>> {
    const { ledger_id, at, ...rest } = input;
    const p = PublicationSchema.safeParse(rest);
    const time = CanonicalTimeSchema.safeParse(at);
    const id = EntityId.safeParse(rest.group_id);
    if (!p.success || !time.success || !id.success)
      return Promise.resolve(fail("INPUT_INVALID", "publication failed validation"));
    const count = { ledger_id, count_id: id.data, at: time.data };
    const replayed = replayOriginal(this.#store, p.data, (g) => {
      const o = TemporalObjectSchema.safeParse(g.writes[0]?.value).data;
      return (
        o?.object_id === count.count_id &&
        canonicalEqual(o.next_boundary?.at, count.at) &&
        o.dependencies.some((d) => d.produces.includes(populationLedgerKey(ledger_id)))
      );
    });
    if (replayed) return replayed;
    const facts = views(this.#store);
    const refused = countViolation(facts, count);
    if (refused) return Promise.resolve({ ok: false, error: refused });
    return this.#time.registerObject({ ...p.data, object: countObject(facts, count) });
  }
}
