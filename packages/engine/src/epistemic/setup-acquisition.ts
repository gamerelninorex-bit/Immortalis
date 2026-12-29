import {
  ACCESS_CLASS_ENGINE_SEALED,
  ENDOWMENT_ITEM_ID,
  FACET_EPISTEMIC_ACCESS,
  FACET_WORLD_FALLBACK_ENTITY,
  ORIGINAL_ACTIVATION,
  OWNER_EPISTEMIC_ACCESS,
  OWNER_PC_EXISTENCE,
  OWNER_REFEREE_KERNEL,
  PC_CLARIFICATION_BRANCH,
  OWNER_WORLD_STATE,
  PcPhysicalLocusCustodySchema,
  REFEREE_OP_I002,
  RefereeDecisionRecordSchema,
  SetupAcquisitionSchema,
  setupAcquisitionKey,
  pcDelegatedClarificationKey,
  pcIntrinsicClarificationKey,
  worldPcLocusCustodyKey,
  type CommitGroup,
  type CommitPin,
  type CommitReceipt,
  type OwnerFact,
  type SetupAcquisition,
  type SourceRef,
} from "@immortalis/contracts";
import type { z } from "zod";
import type { CampaignState } from "../commit/campaign-core.ts";
import { canonicalEqual } from "../hash.ts";
import {
  EPISTEMIC_SETUP_RULE,
  resolveKey,
  WORLD_PC_LOCUS_ORIGINAL_ACTIVATION_RULE,
} from "../owners/registry.ts";
import { reject, type Rejection } from "../owners/rejection.ts";
import { candidateDigest } from "../referee/derive.ts";
import { pcClarificationIdOf } from "../pc-collection/clarification.ts";
import { pcDelegationIdOf } from "../pc-collection/delegation.ts";

/** How committed groups are addressed: admission history at a prestate, or the journal of a loaded campaign. */
export type CommittedGroupLookup = (
  groupId: string,
) => { readonly group: CommitGroup; readonly receipt: CommitReceipt } | undefined;

export const invalid = (message: string, key?: string) =>
  reject("VALUE_INVALID", message, key === undefined ? undefined : { key });
export const unreferenced = (message: string, key?: string) =>
  reject("REFERENCE_INVALID", message, key === undefined ? undefined : { key });
export const missing = (message: string, key?: string) =>
  reject("PREREQUISITE_MISSING", message, key === undefined ? undefined : { key });

export type AddressedGroup = NonNullable<ReturnType<CommittedGroupLookup>>;

export const pinOf = ({ group, receipt }: AddressedGroup): CommitPin => ({
  group_id: group.group_id,
  revision: receipt.revision,
  group_sha256: receipt.group_sha256,
});

/**
 * E-O2 T2: the one write of an addressed commit, extracted by type: owner, facet, exactly one create-only write, kind, key, strict
 * value, governing rule and campaign. The caller judges the world and character the value names.
 */
export function soleWrite<T>(
  { group }: AddressedGroup,
  expected: {
    readonly owner: string;
    readonly facet: string;
    readonly kind: string;
    readonly schema: z.ZodType<T>;
    readonly campaign_id: string;
    readonly key?: string;
    readonly rule?: SourceRef;
  },
): { readonly key: string; readonly value: T } | null {
  const { owner, facet, kind, key, rule } = expected;
  if (group.campaign_id !== expected.campaign_id || group.writes.length !== 1) return null;
  const w = group.writes[0]!;
  if ([group, w].some((x) => x.owner !== owner || x.facet !== facet) || w.expected_version !== 0)
    return null;
  if (resolveKey(w.key)?.kind.id !== kind || (key !== undefined && w.key !== key)) return null;
  if (rule && !canonicalEqual(group.rule, rule)) return null;
  const parsed = expected.schema.safeParse(w.value);
  return parsed.success ? { key: w.key, value: parsed.data } : null;
}

export interface CommittedAcquisition {
  readonly record: SetupAcquisition;
  readonly fact: OwnerFact;
  readonly commit: AddressedGroup;
}

/** The setup acquisition of one character, extracted by type from the commit that wrote it. */
export function committedAcquisition(
  campaignId: string,
  pcId: string,
  factOf: (key: string) => OwnerFact | undefined,
  groupOf: CommittedGroupLookup,
): CommittedAcquisition | Rejection {
  const key = setupAcquisitionKey(pcId);
  const fact = factOf(key);
  const commit = fact && groupOf(fact.provenance.group_id);
  if (!fact || !commit) return missing("no setup acquisition of this character is held", key);
  const written = soleWrite(commit, {
    owner: OWNER_EPISTEMIC_ACCESS,
    facet: FACET_EPISTEMIC_ACCESS,
    kind: "epistemic_setup_acquisition",
    schema: SetupAcquisitionSchema,
    campaign_id: campaignId,
    key,
    rule: EPISTEMIC_SETUP_RULE,
  });
  if (!written || written.value.pc_id !== pcId || written.value.campaign_id !== campaignId)
    return unreferenced("the cited commit is not the setup acquisition of this character", key);
  return { record: written.value, fact, commit };
}

/**
 * The group reads exactly these facts, in this order, at their current versions, and depends on exactly the groups that committed
 * them: every committing group present and no more ids than groups, so a repeated id cannot stand in for a missing one.
 */
export function exactReadsViolation(
  group: CommitGroup,
  state: CampaignState,
  keys: readonly string[],
  messages: { readonly reads: string; readonly depends: string },
): Rejection | null {
  const key = group.writes[0]!.key;
  const pinned = keys.map((k) => state.facts.get(k));
  if (
    group.reads.length !== pinned.length ||
    pinned.some(
      (f, i) => !f || group.reads[i]!.key !== f.key || group.reads[i]!.version !== f.version,
    )
  )
    return unreferenced(messages.reads, key);
  const committed = new Set(pinned.map((f) => f!.provenance.group_id));
  if (
    group.depends_on.length !== committed.size ||
    [...committed].some((id) => !group.depends_on.includes(id))
  )
    return unreferenced(messages.depends, key);
  return null;
}

/** The character's contract as the custody commit itself pinned it: the custody stands on exactly this fact. */
export const contractPinnedBy = (custody: CommitGroup, pcId: string): string | undefined =>
  custody.reads.find((read) => {
    const found = resolveKey(read.key);
    return found?.kind.id === "pc_existence_contract" && found.ids[0] === pcId;
  })?.key;

/**
 * E-O1b T5 and the custody half of T4: what an acquisition record pins, judged against the committed facts and the addressed
 * commits. Admission applies it at the actual prestate; integrity applies it to the loaded campaign. It says nothing about the
 * setup cut, which final state cannot show.
 */
export function setupEvidenceViolation(
  record: SetupAcquisition,
  factOf: (key: string) => OwnerFact | undefined,
  groupOf: CommittedGroupLookup,
): Rejection | null {
  const custodyKey = worldPcLocusCustodyKey(record.pc_id);
  const custody = groupOf(record.custody.group_id);
  if (!custody) return missing("the cited custody commit is not in the journal", custodyKey);
  const { group, receipt } = custody;
  if (receipt.group_sha256 !== record.custody.group_sha256)
    return unreferenced("the acquisition does not record the custody commit's hash", custodyKey);
  if (receipt.revision !== record.custody.revision)
    return unreferenced(
      "the acquisition does not record the custody commit's revision",
      custodyKey,
    );
  if (group.owner !== OWNER_WORLD_STATE || group.facet !== FACET_WORLD_FALLBACK_ENTITY)
    return unreferenced("the cited commit is not a World-State fallback custody commit");
  const written = group.writes.length === 1 ? group.writes[0]! : undefined;
  const held = written && PcPhysicalLocusCustodySchema.safeParse(written.value);
  if (!held?.success || resolveKey(written!.key)?.kind.id !== "world_pc_locus_custody")
    return unreferenced("the cited commit does not write a physical-locus custody");
  if (written!.key !== custodyKey || held.data.pc_id !== record.pc_id)
    return unreferenced("the cited custody belongs to another character", custodyKey);
  if (!canonicalEqual(group.rule, WORLD_PC_LOCUS_ORIGINAL_ACTIVATION_RULE))
    return unreferenced(
      "the cited custody was not committed under the original-activation citation",
      custodyKey,
    );
  if (held.data.basis.established_from !== ORIGINAL_ACTIVATION)
    return unreferenced("the cited custody is not an original-activation custody", custodyKey);
  if (held.data.stationary_locus.world.entity_id !== record.world_id)
    return unreferenced("the acquisition names another world than its custody", custodyKey);

  const contractKey = contractPinnedBy(group, record.pc_id);
  const contract = contractKey === undefined ? undefined : factOf(contractKey);
  const release = contract && groupOf(contract.provenance.group_id);
  if (!release) return missing("no release of this character is in the journal", contractKey);
  const cited = release.group.reads.filter((r) => r.key.startsWith("referee/"));
  if (cited.length !== 1)
    return unreferenced(
      "the release of this character does not cite exactly one referee classification",
      contractKey,
    );
  if (!canonicalEqual(record.referee, { fact_key: cited[0]!.key, version: cited[0]!.version }))
    return unreferenced(
      "the acquisition's referee pin is not the classification the release cites",
      record.referee.fact_key,
    );
  const fact = factOf(record.referee.fact_key);
  const parsed =
    fact?.version === record.referee.version
      ? RefereeDecisionRecordSchema.safeParse(fact.value)
      : undefined;
  const classified = parsed?.success ? parsed.data : undefined;
  if (
    classified?.operation !== REFEREE_OP_I002 ||
    classified.verdict !== "CLOSED" ||
    classified.subject.pc_id !== record.pc_id
  )
    return unreferenced(
      "the cited record is not a CLOSED I-002 classification of this character",
      record.referee.fact_key,
    );
  const candidate = classified.input.candidate ?? [];
  const items = candidate.filter((i) => i.item_id === ENDOWMENT_ITEM_ID);
  if (items.length !== 1 || items[0]!.slot !== "endowment")
    return invalid("the cited classification holds no single endowment item");
  if (items[0]!.text !== record.statement)
    return invalid("the statement is not the endowment text that was classified");
  const ruled = classified.decision.items.filter((i) => i.item_id === ENDOWMENT_ITEM_ID);
  if (ruled.length !== 1 || ruled[0]!.class !== record.classification)
    return invalid("the classification does not class the endowment as ORIGIN_MEMORY");
  if (
    record.candidate_digest !== candidateDigest(candidate) ||
    classified.input.candidate_digest !== record.candidate_digest
  )
    return invalid("the recorded digest is not the classification's candidate digest");
  return null;
}

function isHandlingReading(fact: OwnerFact, pcId: string): boolean {
  const record = RefereeDecisionRecordSchema.safeParse(fact.value).data;
  return (
    record?.operation === REFEREE_OP_I002 &&
    record.subject.pc_id === pcId &&
    record.input.clarification?.branch === PC_CLARIFICATION_BRANCH &&
    record.verdict === "CLOSED"
  );
}

/** Every revision in the gap must be a create-only timing entry for this character.
 * The player's words have a separate scoped I-002 reading which may already be durable on reopen.
 * A commit that also writes placement, the contract, world facts or a knowledge decision still closes the cut.
 */
export function setupStepIsCurrent(
  state: CampaignState,
  pcId: string,
  revision: number,
  groupOf: CommittedGroupLookup,
): boolean {
  if (revision === state.revision) return true;
  const clarification = pcIntrinsicClarificationKey(pcId, pcClarificationIdOf(pcId));
  const delegation = pcDelegatedClarificationKey(pcId, pcDelegationIdOf(pcId));
  const timing = new Set<number>();
  for (const fact of state.facts.values()) {
    if (fact.version !== 1) continue;
    const isTimingSlot =
      fact.owner === OWNER_PC_EXISTENCE && (fact.key === clarification || fact.key === delegation);
    if (!isTimingSlot && (fact.owner !== OWNER_REFEREE_KERNEL || !fact.key.startsWith("referee/")))
      continue;
    const commit = groupOf(fact.provenance.group_id);
    if (!commit || commit.receipt.revision <= revision || commit.receipt.revision > state.revision)
      continue;
    const [write] = commit.group.writes;
    if (commit.group.writes.length !== 1 || write?.key !== fact.key || write.expected_version !== 0)
      continue;
    if (isTimingSlot || isHandlingReading(fact, pcId)) timing.add(commit.receipt.revision);
  }
  return timing.size === state.revision - revision;
}

/** E-O1b T2 and T4: the one acquisition write, at the setup cut. */
export function acquisitionViolation(
  group: CommitGroup,
  state: CampaignState,
  groupOf: CommittedGroupLookup,
): Rejection | null {
  const w = group.writes[0]!;
  if (group.writes.length !== 1 || w.expected_version !== 0)
    return invalid("a setup acquisition is exactly one create-only write to its own slot", w.key);
  if (
    [group, w].some((x) => x.owner !== OWNER_EPISTEMIC_ACCESS || x.facet !== FACET_EPISTEMIC_ACCESS)
  )
    return reject(
      "KEY_NOT_ADMITTED",
      "a setup acquisition is written only by the epistemic_access owner and facet",
      { key: w.key },
    );
  const parsed = SetupAcquisitionSchema.safeParse(w.value);
  if (!parsed.success) return invalid("the setup acquisition violates its contract", w.key);
  const record = parsed.data;
  if (w.key !== setupAcquisitionKey(record.pc_id))
    return invalid("the setup acquisition key names another character than its record", w.key);
  if (!canonicalEqual(group.rule, EPISTEMIC_SETUP_RULE))
    return unreferenced(
      "a setup acquisition is committed under its own governing-rule citation",
      w.key,
    );
  if (w.secrecy !== ACCESS_CLASS_ENGINE_SEALED)
    return invalid(
      "a setup acquisition is engine-side: it carries the engine-sealed access class",
      w.key,
    );
  if (record.campaign_id !== state.campaign_id || group.campaign_id !== state.campaign_id)
    return unreferenced("a setup acquisition records this campaign only", w.key);

  const evidence = setupEvidenceViolation(record, (k) => state.facts.get(k), groupOf);
  if (evidence) return evidence;

  const custody = groupOf(record.custody.group_id)!;
  if (!setupStepIsCurrent(state, record.pc_id, custody.receipt.revision, groupOf))
    return unreferenced(
      "the setup cut has closed: something was committed after the custody",
      w.key,
    );

  return exactReadsViolation(
    group,
    state,
    [
      worldPcLocusCustodyKey(record.pc_id),
      contractPinnedBy(custody.group, record.pc_id)!,
      record.referee.fact_key,
    ],
    {
      reads:
        "a setup acquisition reads exactly the custody, the character and the cited classification at their current versions",
      depends: "a setup acquisition depends on exactly the groups that committed what it reads",
    },
  );
}
