import {
  ACCESS_CLASS_ENGINE_SEALED,
  FACET_EPISTEMIC_ACCESS,
  FACET_REFEREE_PROVENANCE,
  OWNER_EPISTEMIC_ACCESS,
  OWNER_REFEREE_KERNEL,
  pcExistenceContractKey,
  REFEREE_AUTHORITY,
  REFEREE_OP_SETUP_RECOGNITION,
  refereeDecisionCause,
  refereeDecisionGroupId,
  refereeDecisionIntentId,
  refereeDecisionKey,
  setupAcquisitionKey,
  setupEarnedPlaceKey,
  SetupEarnedPlaceSchema,
  SetupPlaceCorrespondenceSchema,
  setupPlaceCorrespondenceKey,
  setupRecognitionAnswerViolation,
  SetupRecognitionRecordSchema,
  worldPcLocusCustodyKey,
  type CommitGroup,
  type OwnerFact,
  type RefereeInputRef,
  type SetupAbsenceReason,
  type SetupEarnedPlace,
  type SetupPlaceCorrespondence,
  type SetupRecognitionContext,
  type SetupRecognitionRecord,
  type SourceRef,
} from "@immortalis/contracts";
import type { z } from "zod";
import { onlyHandlingTimingSince } from "../pc-collection/delegation.ts";
import {
  admissionCommittedGroup,
  type AdmissionHistory,
  type CampaignState,
} from "../commit/campaign-core.ts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import {
  EPISTEMIC_SETUP_RULE,
  resolveKey,
  SETUP_CORRESPONDENCE_RULE,
  SETUP_RECOGNITION_RULE,
} from "../owners/registry.ts";
import { reject, type Rejection } from "../owners/rejection.ts";
import type { CampaignStore } from "../persistence/store.ts";
import {
  acquisitionViolation,
  committedAcquisition,
  exactReadsViolation,
  invalid,
  pinOf,
  soleWrite,
  unreferenced,
  type CommittedAcquisition,
  type CommittedGroupLookup,
} from "./setup-acquisition.ts";
import {
  correspondenceEvidenceViolation,
  correspondenceViolation,
  establishedPlace,
  linkMatches,
  stationaryLocusOf,
} from "./setup-correspondence.ts";

type FactOf = (key: string) => OwnerFact | undefined;

/** The addressed commits of a loaded campaign, for integrity: one group by its identity, with its receipt. */
export const storeGroupLookup =
  (store: CampaignStore): CommittedGroupLookup =>
  (groupId) => {
    const group = store.committedGroupById?.(groupId);
    const receipt = group ? store.lookupReceipt(group.intent_id) : null;
    return group && receipt ? { group, receipt } : undefined;
  };

export function setupFactIsCurrent(store: CampaignStore, pcId: string, fact: OwnerFact): boolean {
  const receipt = store.lookupReceipt(fact.provenance.intent_id);
  if (!receipt) return false;
  if (receipt.revision === store.head().revision) return true;
  const state = store.canonicalState?.();
  return !!state && onlyHandlingTimingSince(state, pcId, receipt.revision, storeGroupLookup(store));
}

/** One question per cut (T7): derived from the campaign, the character and the acquisition's commit; attempt 0, no reroll. */
export const setupRecognitionTaskId = (
  campaignId: string,
  pcId: string,
  acquisitionGroupId: string,
): string =>
  sha256Canonical({
    operation: REFEREE_OP_SETUP_RECOGNITION,
    campaign_id: campaignId,
    pc_id: pcId,
    acquisition_group_id: acquisitionGroupId,
    attempt: 0,
  });

/** The identity of the one setup cut an outcome closes (T9). */
export const setupRecognitionId = (
  campaignId: string,
  pcId: string,
  acquisitionGroupId: string,
): string =>
  sha256Canonical({
    campaign_id: campaignId,
    pc_id: pcId,
    acquisition_group_id: acquisitionGroupId,
  });

export const setupEarnedPlaceId = (p: {
  campaign_id: string;
  pc_id: string;
  world_id: string;
  locus_id: string;
}): string =>
  sha256Canonical({
    campaign_id: p.campaign_id,
    pc_id: p.pc_id,
    world_id: p.world_id,
    locus_id: p.locus_id,
  });

/** The Existence Contract as delivered: one committed version of it, and the commit that wrote that version. */
export interface DeliveredContract {
  readonly key: string;
  readonly version: number;
  readonly group_id: string;
  readonly value: unknown;
}

export interface SetupRecognitionQuestion {
  readonly task_id: string;
  readonly context: SetupRecognitionContext;
  readonly refs: RefereeInputRef[];
  readonly digest: string;
}

/**
 * E-O2 T7/T8: the one function the producer and the engine both use: what the host is given, the refs pinned for it and their digest.
 * The statement text is delivered and never the acquisition value; no place fact and no identity beyond the two refs.
 */
export function setupRecognitionQuestion(
  acquired: CommittedAcquisition,
  contract: DeliveredContract,
  correspondenceExists: boolean,
): SetupRecognitionQuestion {
  const { record, fact } = acquired;
  const context: SetupRecognitionContext = {
    operation: REFEREE_OP_SETUP_RECOGNITION,
    statement: { ref: { fact_key: fact.key, version: fact.version }, text: record.statement },
    existence_contract: {
      ref: { fact_key: contract.key, version: contract.version },
      value: contract.value,
    },
    correspondence_exists: correspondenceExists,
  };
  return {
    task_id: setupRecognitionTaskId(record.campaign_id, record.pc_id, fact.provenance.group_id),
    context,
    refs: [
      { fact_key: fact.key, version: fact.version, group_id: fact.provenance.group_id },
      { fact_key: contract.key, version: contract.version, group_id: contract.group_id },
    ],
    digest: sha256Canonical(context),
  };
}

export const currentContract = (factOf: FactOf, pcId: string): DeliveredContract | undefined => {
  const fact = factOf(pcExistenceContractKey(pcId));
  return (
    fact && {
      key: fact.key,
      version: fact.version,
      group_id: fact.provenance.group_id,
      value: fact.value,
    }
  );
};

/**
 * E-O2 T5: the one reason no correspondence can be recorded, in order of precedence, or null when one can. Standing at the linked
 * place comes first whether or not the author's two groups establish it.
 */
export function setupAbsenceReason(p: {
  campaign_id: string;
  world_id: string;
  locus_id: string;
  additional_locality_id: string;
  standing_locus: string | undefined;
  groupOf: CommittedGroupLookup;
}): SetupAbsenceReason | null {
  if (p.standing_locus === p.locus_id) return "PLACE_IS_CURRENT_LOCUS";
  const { campaign_id, world_id, locus_id, additional_locality_id, groupOf } = p;
  return establishedPlace(campaign_id, world_id, locus_id, additional_locality_id, groupOf)
    ? null
    : "PLACE_NOT_ESTABLISHED";
}

/** The correspondence a commit wrote, extracted by type from the addressed group. */
function committedCorrespondence(
  campaignId: string,
  worldId: string,
  pcId: string,
  groupId: string,
  groupOf: CommittedGroupLookup,
) {
  const commit = groupOf(groupId);
  if (!commit) return null;
  const written = soleWrite<SetupPlaceCorrespondence>(commit, {
    owner: "world_state",
    facet: "world_locus",
    kind: "world_setup_place_correspondence",
    schema: SetupPlaceCorrespondenceSchema,
    campaign_id: campaignId,
    key: setupPlaceCorrespondenceKey(worldId, pcId),
    rule: SETUP_CORRESPONDENCE_RULE,
  });
  const v = written?.value;
  return v && v.campaign_id === campaignId && v.world_id === worldId && v.pc_id === pcId
    ? { commit, record: v }
    : null;
}

/**
 * E-O2 T8, T10: what a recognition record pins, judged against the addressed commits only, so integrity can apply it to a campaign
 * whose facts have since moved. It does not re-judge the absence reason or establishment against current facts.
 */
export function recognitionEvidenceViolation(
  record: SetupRecognitionRecord,
  factOf: FactOf,
  groupOf: CommittedGroupLookup,
): Rejection | null {
  const key = refereeDecisionKey(record.task_id);
  const pcId = record.subject.pc_id;
  const acquired = committedAcquisition(record.campaign_id, pcId, factOf, groupOf);
  if ("code" in acquired) return acquired;
  if (record.world_id !== acquired.record.world_id)
    return unreferenced("the recognition record names another world than its acquisition", key);
  if (
    record.task_id !==
    setupRecognitionTaskId(record.campaign_id, pcId, acquired.fact.provenance.group_id)
  )
    return unreferenced("the task identity is not the one this setup cut derives", key);
  if (record.correspondence) {
    const held = committedCorrespondence(
      record.campaign_id,
      record.world_id,
      pcId,
      record.correspondence.group_id,
      groupOf,
    );
    if (!held || !canonicalEqual(record.correspondence, pinOf(held.commit)))
      return unreferenced("the recognition record does not pin its correspondence commit", key);
  } else if (
    !linkMatches(acquired.record, record.absence!.locus_id, record.absence!.additional_locality_id)
  )
    return unreferenced("the recorded place is not the one the authored link names", key);
  // the Existence Contract at the delivered version, from the commit that wrote it
  const [, pinned] = record.input.refs;
  const contractKey = pcExistenceContractKey(pcId);
  const wrote = pinned && groupOf(pinned.group_id)?.group.writes.find((w) => w.key === contractKey);
  if (
    !pinned ||
    !wrote ||
    pinned.fact_key !== contractKey ||
    wrote.expected_version + 1 !== pinned.version
  )
    return unreferenced("the input refs do not name a committed Existence Contract version", key);
  const question = setupRecognitionQuestion(
    acquired,
    { key: contractKey, version: pinned.version, group_id: pinned.group_id, value: wrote.value },
    record.correspondence !== undefined,
  );
  const why = setupRecognitionAnswerViolation(question.context, record);
  if (why) return invalid(why, key);
  if (!canonicalEqual(record.input.refs, question.refs))
    return unreferenced(
      "the input refs are not exactly the two delivered sources at their committed versions",
      key,
    );
  if (record.input.digest !== question.digest)
    return unreferenced("the input digest is not that of the delivered context", key);
  return null;
}

/** E-O2 T2, T5, T8: the one recognition ruling, at its predecessor's head. */
export function recognitionViolation(
  group: CommitGroup,
  state: CampaignState,
  groupOf: CommittedGroupLookup,
): Rejection | null {
  const w = group.writes[0]!;
  if (group.writes.length !== 1 || w.expected_version !== 0)
    return invalid("a setup recognition is exactly one create-only write to its own slot", w.key);
  if (
    [group, w].some((x) => x.owner !== OWNER_REFEREE_KERNEL || x.facet !== FACET_REFEREE_PROVENANCE)
  )
    return reject(
      "KEY_NOT_ADMITTED",
      "a setup recognition is written only by the referee_adjudication_kernel owner and facet",
      { key: w.key },
    );
  const parsed = SetupRecognitionRecordSchema.safeParse(w.value);
  if (!parsed.success) return invalid("the setup recognition record violates its contract", w.key);
  const record = parsed.data;
  if (
    w.key !== refereeDecisionKey(record.task_id) ||
    group.group_id !== refereeDecisionGroupId(record.task_id) ||
    group.intent_id !== refereeDecisionIntentId(record.task_id) ||
    group.cause !== refereeDecisionCause(record.task_id)
  )
    return unreferenced(
      "the record is at the key and under the identities its task derives",
      w.key,
    );
  if (!canonicalEqual(group.rule, SETUP_RECOGNITION_RULE))
    return unreferenced(
      "a setup recognition is committed under its own governing-rule citation",
      w.key,
    );
  if (w.secrecy !== ACCESS_CLASS_ENGINE_SEALED)
    return invalid(
      "a setup recognition is engine-side: it carries the engine-sealed access class",
      w.key,
    );
  if (record.campaign_id !== state.campaign_id || group.campaign_id !== state.campaign_id)
    return unreferenced("a setup recognition records this campaign only", w.key);
  if (!canonicalEqual(record.authority, REFEREE_AUTHORITY))
    return invalid("a setup recognition carries role.gm + permission.rule.adjudicate", w.key);

  const factOf = (k: string) => state.facts.get(k);
  const pcId = record.subject.pc_id;
  const acquired = committedAcquisition(state.campaign_id, pcId, factOf, groupOf);
  if ("code" in acquired) return acquired;
  const custodyKey = worldPcLocusCustodyKey(pcId);
  if (record.correspondence) {
    const held = groupOf(record.correspondence.group_id);
    if (!held || !onlyHandlingTimingSince(state, pcId, held.receipt.revision, groupOf))
      return unreferenced(
        "the setup cut has closed: something was committed after the correspondence",
        w.key,
      );
  } else {
    if (!onlyHandlingTimingSince(state, pcId, acquired.commit.receipt.revision, groupOf))
      return unreferenced(
        "the setup cut has closed: something was committed after the acquisition",
        w.key,
      );
    const { locus_id, additional_locality_id, reason } = record.absence!;
    const applies = setupAbsenceReason({
      campaign_id: state.campaign_id,
      world_id: record.world_id,
      locus_id,
      additional_locality_id,
      standing_locus: stationaryLocusOf(factOf(custodyKey)),
      groupOf,
    });
    if (applies === null)
      return unreferenced(
        "a correspondence is possible: the absence of one cannot be recorded",
        w.key,
      );
    if (applies !== reason)
      return unreferenced(
        "the recorded reason is not the one that applies at this setup cut",
        w.key,
      );
  }
  // the custody commit pins the contract, so an acquired character holds one
  const contract = currentContract(factOf, pcId)!;
  const delivered = setupRecognitionQuestion(
    acquired,
    contract,
    record.correspondence !== undefined,
  );
  if (!canonicalEqual(record.input.refs, delivered.refs))
    return unreferenced(
      "the input refs are not exactly the two delivered sources at their committed versions",
      w.key,
    );
  const evidence = recognitionEvidenceViolation(record, factOf, groupOf);
  if (evidence) return evidence;
  return exactReadsViolation(
    group,
    state,
    [
      acquired.fact.key,
      contract.key,
      ...(record.correspondence
        ? [setupPlaceCorrespondenceKey(record.world_id, pcId)]
        : record.absence!.reason === "PLACE_IS_CURRENT_LOCUS"
          ? [custodyKey]
          : []),
    ],
    {
      reads:
        "a setup recognition reads exactly the delivered sources and what its path rests on, at their current versions",
      depends: "a setup recognition depends on exactly the groups that committed what it reads",
    },
  );
}

/** The recognition ruling an outcome names, extracted by type from the addressed group. */
function committedRecognition(campaignId: string, taskId: string, groupOf: CommittedGroupLookup) {
  const commit = groupOf(refereeDecisionGroupId(taskId));
  if (!commit) return null;
  const written = soleWrite<SetupRecognitionRecord>(commit, {
    owner: OWNER_REFEREE_KERNEL,
    facet: FACET_REFEREE_PROVENANCE,
    kind: "referee_decision",
    schema: SetupRecognitionRecordSchema,
    campaign_id: campaignId,
    key: refereeDecisionKey(taskId),
    rule: SETUP_RECOGNITION_RULE,
  });
  return written && written.value.task_id === taskId ? { commit, record: written.value } : null;
}

/** E-O2 T9, T10: what an outcome pins, judged against the addressed commits only. */
export function outcomeEvidenceViolation(
  record: SetupEarnedPlace,
  factOf: FactOf,
  groupOf: CommittedGroupLookup,
): Rejection | null {
  const key = setupEarnedPlaceKey(record.pc_id);
  const acquired = committedAcquisition(record.campaign_id, record.pc_id, factOf, groupOf);
  if ("code" in acquired) return acquired;
  if (record.world_id !== acquired.record.world_id)
    return unreferenced("the outcome names another world than its acquisition", key);
  const acquisitionGroup = acquired.fact.provenance.group_id;
  if (!canonicalEqual(record.acquisition, pinOf(acquired.commit)))
    return unreferenced("the outcome does not pin the acquisition commit", key);
  if (
    record.recognition_id !== setupRecognitionId(record.campaign_id, record.pc_id, acquisitionGroup)
  )
    return unreferenced("the recognition identity is not the one this setup cut derives", key);
  const taskId = setupRecognitionTaskId(record.campaign_id, record.pc_id, acquisitionGroup);
  const ruled = committedRecognition(record.campaign_id, taskId, groupOf);
  if (!ruled || !canonicalEqual(record.recognition, pinOf(ruled.commit)))
    return unreferenced("the outcome does not pin the recognition ruling of this setup cut", key);
  if (ruled.record.subject.pc_id !== record.pc_id || ruled.record.world_id !== record.world_id)
    return unreferenced("the pinned ruling is about another character or world", key);
  if (record.outcome !== ruled.record.verdict)
    return invalid("the outcome is not the verdict the game master ruled", key);
  if (record.outcome !== "RECOGNIZED") return null;
  const held = committedCorrespondence(
    record.campaign_id,
    record.world_id,
    record.pc_id,
    record.correspondence.group_id,
    groupOf,
  );
  if (!held || !canonicalEqual(record.correspondence, ruled.record.correspondence))
    return unreferenced("the outcome does not pin the ruled correspondence", key);
  if (record.locus_id !== held.record.locus_id)
    return invalid("the earned place is not the corresponding place", key);
  if (record.earned_place_id !== setupEarnedPlaceId(record))
    return invalid("the earned place identity is not the one derived", key);
  return null;
}

/** E-O2 T9: the validated result and the entitlement, one create-only write at the recognition ruling's head. */
export function outcomeViolation(
  group: CommitGroup,
  state: CampaignState,
  groupOf: CommittedGroupLookup,
): Rejection | null {
  const w = group.writes[0]!;
  if (group.writes.length !== 1 || w.expected_version !== 0)
    return invalid("a setup outcome is exactly one create-only write to its own slot", w.key);
  if (
    [group, w].some((x) => x.owner !== OWNER_EPISTEMIC_ACCESS || x.facet !== FACET_EPISTEMIC_ACCESS)
  )
    return reject(
      "KEY_NOT_ADMITTED",
      "a setup outcome is written only by the epistemic_access owner and facet",
      { key: w.key },
    );
  const parsed = SetupEarnedPlaceSchema.safeParse(w.value);
  if (!parsed.success) return invalid("the setup outcome violates its contract", w.key);
  const record = parsed.data;
  if (w.key !== setupEarnedPlaceKey(record.pc_id))
    return invalid("the setup outcome key names another character than its record", w.key);
  if (!canonicalEqual(group.rule, EPISTEMIC_SETUP_RULE))
    return unreferenced(
      "a setup outcome is committed under its own governing-rule citation",
      w.key,
    );
  if (w.secrecy !== ACCESS_CLASS_ENGINE_SEALED)
    return invalid(
      "a setup outcome is engine-side: it carries the engine-sealed access class",
      w.key,
    );
  if (record.campaign_id !== state.campaign_id || group.campaign_id !== state.campaign_id)
    return unreferenced("a setup outcome records this campaign only", w.key);
  const factOf = (k: string) => state.facts.get(k);
  const ruled = groupOf(record.recognition.group_id);
  if (!ruled || !onlyHandlingTimingSince(state, record.pc_id, ruled.receipt.revision, groupOf))
    return unreferenced(
      "the setup cut has closed: something was committed after the recognition ruling",
      w.key,
    );
  const evidence = outcomeEvidenceViolation(record, factOf, groupOf);
  if (evidence) return evidence;
  return exactReadsViolation(
    group,
    state,
    [
      ruled.group.writes[0]!.key,
      setupAcquisitionKey(record.pc_id),
      ...(record.outcome === "RECOGNIZED"
        ? [setupPlaceCorrespondenceKey(record.world_id, record.pc_id)]
        : []),
    ],
    {
      reads: "a setup outcome reads exactly what it pins, at its current versions",
      depends: "a setup outcome depends on exactly the groups that committed what it reads",
    },
  );
}

const sealedSlot = <T>(
  name: string,
  schema: z.ZodType<T>,
  keyOf: (record: T) => string,
  rule: SourceRef,
  evidence: (record: T, factOf: FactOf, groupOf: CommittedGroupLookup) => Rejection | null,
) => {
  return (
    f: OwnerFact,
    campaignId: string,
    factOf: FactOf,
    groupOf: CommittedGroupLookup,
  ): string[] => {
    const why: string[] = [];
    if (f.secrecy !== ACCESS_CLASS_ENGINE_SEALED)
      why.push(`a persisted ${name} carries the engine-sealed access class`);
    const parsed = schema.safeParse(f.value);
    if (
      !parsed.success ||
      f.key !== keyOf(parsed.data) ||
      (parsed.data as { campaign_id?: string }).campaign_id !== campaignId
    )
      return [...why, `a ${name} is at the key of its character, in its own campaign`];
    const group = groupOf(f.provenance.group_id)?.group;
    if (
      !group ||
      group.writes.length !== 1 ||
      group.writes[0]!.key !== f.key ||
      !canonicalEqual(group.rule, rule)
    )
      why.push(`a ${name} was committed alone, under its own governing-rule citation`);
    const broken = evidence(parsed.data, factOf, groupOf);
    return broken ? [...why, broken.message] : why;
  };
};

const SLOT_INTEGRITY: Partial<Record<string, ReturnType<typeof sealedSlot>>> = {
  world_setup_place_correspondence: sealedSlot(
    "setup correspondence",
    SetupPlaceCorrespondenceSchema,
    (r) => setupPlaceCorrespondenceKey(r.world_id, r.pc_id),
    SETUP_CORRESPONDENCE_RULE,
    correspondenceEvidenceViolation,
  ),
  epistemic_setup_earned_place: sealedSlot(
    "setup outcome",
    SetupEarnedPlaceSchema,
    (r) => setupEarnedPlaceKey(r.pc_id),
    EPISTEMIC_SETUP_RULE,
    outcomeEvidenceViolation,
  ),
};

/** E-O2 T10: what final state shows of the correspondence and the outcome. The recognition record is referee integrity's. */
export const setupSlotIntegrity = (
  f: OwnerFact,
  campaignId: string,
  facts: ReadonlyMap<string, OwnerFact>,
  groupOf: CommittedGroupLookup,
): string[] =>
  SLOT_INTEGRITY[resolveKey(f.key)?.kind.id ?? ""]?.(f, campaignId, (k) => facts.get(k), groupOf) ??
  [];

/** The slot a write belongs to, by its key (a referee record also by its operation), never by the group's own owner. */
function slotOf(w: CommitGroup["writes"][number]) {
  switch (resolveKey(w.key)?.kind.id) {
    case "epistemic_setup_acquisition":
      return acquisitionViolation;
    case "world_setup_place_correspondence":
      return correspondenceViolation;
    case "epistemic_setup_earned_place":
      return outcomeViolation;
    case "referee_decision":
      return (w.value as { operation?: unknown } | null)?.operation === REFEREE_OP_SETUP_RECOGNITION
        ? recognitionViolation
        : undefined;
    default:
      return undefined;
  }
}

/**
 * The one admission entry for the setup slots, selected by written key: `undefined` when the group touches none. It runs from live
 * admission and, explicitly, from historical verification, which reruns no registry, schema, lifecycle or referee group check.
 */
export function setupSlotViolation(
  group: CommitGroup,
  state: CampaignState,
  history: AdmissionHistory | undefined,
): Rejection | null | undefined {
  for (const w of group.writes) {
    const rule = slotOf(w);
    if (rule) return rule(group, state, (id) => admissionCommittedGroup(history, state, id));
  }
  return undefined;
}
