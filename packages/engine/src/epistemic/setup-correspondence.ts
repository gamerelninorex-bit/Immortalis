import {
  ADDITIONAL_LOCALITY_ID_LENGTH,
  ACCESS_CLASS_ENGINE_SEALED,
  additionalLocalityGroupId,
  FACET_WORLD_LOCUS,
  FACET_WORLD_SOURCE_CONDITION,
  OWNER_WORLD_STATE,
  setupAcquisitionKey,
  setupAuthorLinkDocument,
  SetupPlaceCorrespondenceSchema,
  setupPlaceCorrespondenceKey,
  worldLocusKey,
  WorldLocusSchema,
  worldPcLocusCustodyKey,
  worldProfileKey,
  WorldSourceConditionSchema,
  worldSourceConditionKey,
  type CommitGroup,
  type OwnerFact,
  type SetupAcquisition,
  type SetupPlaceCorrespondence,
  type WorldLocus,
  type WorldSourceCondition,
} from "@immortalis/contracts";
import type { CampaignState } from "../commit/campaign-core.ts";
import { onlyHandlingTimingSince } from "../pc-collection/delegation.ts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import { SETUP_CORRESPONDENCE_RULE } from "../owners/registry.ts";
import { reject, type Rejection } from "../owners/rejection.ts";
import {
  committedAcquisition,
  exactReadsViolation,
  invalid,
  pinOf,
  soleWrite,
  unreferenced,
  type AddressedGroup,
  type CommittedGroupLookup,
} from "./setup-acquisition.ts";

/** The identity the author link names: the leading hex characters over exactly the authored locus and source (brief D7). */
export const recomputedLocalityId = (campaignId: string, locus: unknown, source: unknown): string =>
  sha256Canonical({ campaign_id: campaignId, locus, source }).slice(
    0,
    ADDITIONAL_LOCALITY_ID_LENGTH,
  );

/** The identity of these values if they are exactly what the additional-locality command writes for this locus, else null. */
function authoredIdentity(
  campaignId: string,
  worldId: string,
  locusId: string,
  locus: WorldLocus,
  source: WorldSourceCondition,
): string | null {
  const world = { fact_key: worldProfileKey(worldId), entity_id: worldId };
  const { designation, constraints } = locus;
  const { quantity, statement } = source.establishment;
  const { source_key, dimension, material_class, access_facts } = source;
  const wrote = {
    locus: { locus_id: locusId, world, designation, constraints },
    source: {
      source_key,
      locality: {
        world,
        locus: { fact_key: worldLocusKey(worldId, locusId), entity_id: locusId },
      },
      dimension,
      material_class,
      depth: "EXACT_FINITE",
      establishment: { kind: "INITIAL_SETTING_FACT", statement, quantity },
      recoverable: quantity,
      delivered: [],
      access_facts,
      exhaustion: null,
    },
  };
  // a field the authored document cannot carry (an acoustic profile, a delivery) is not covered by its identity
  if (!canonicalEqual(locus, wrote.locus) || !canonicalEqual(source, wrote.source)) return null;
  return recomputedLocalityId(
    campaignId,
    { world_id: worldId, locus_id: locusId, designation, constraints },
    {
      source_key,
      world_id: worldId,
      locus_id: locusId,
      dimension,
      material_class,
      quantity,
      access_facts,
      statement,
    },
  );
}

export interface EstablishedPlace {
  readonly locus: AddressedGroup;
  readonly source: AddressedGroup;
  readonly locusKey: string;
  readonly sourceKey: string;
}

/**
 * E-O2 T4(2): the linked place was established by the author, apart from the statement: the two committed groups under the locality
 * identity, locus first, each typed like a predecessor, whose content recomputes to that identity. Addressed by group id, no scan.
 */
export function establishedPlace(
  campaignId: string,
  worldId: string,
  locusId: string,
  localityId: string,
  groupOf: CommittedGroupLookup,
): EstablishedPlace | null {
  const locus = groupOf(additionalLocalityGroupId(localityId, "locus"));
  const source = groupOf(additionalLocalityGroupId(localityId, "source"));
  if (!locus || !source || locus.receipt.revision >= source.receipt.revision) return null;
  const place = soleWrite(locus, {
    owner: OWNER_WORLD_STATE,
    facet: FACET_WORLD_LOCUS,
    kind: "world_locus",
    schema: WorldLocusSchema,
    campaign_id: campaignId,
    key: worldLocusKey(worldId, locusId),
  });
  const held = soleWrite(source, {
    owner: OWNER_WORLD_STATE,
    facet: FACET_WORLD_SOURCE_CONDITION,
    kind: "world_source_condition",
    schema: WorldSourceConditionSchema,
    campaign_id: campaignId,
  });
  if (!place || !held) return null;
  if (held.key !== worldSourceConditionKey(worldId, held.value.source_key)) return null;
  if (authoredIdentity(campaignId, worldId, locusId, place.value, held.value) !== localityId)
    return null;
  return { locus, source, locusKey: place.key, sourceKey: held.key };
}

/** The locus the character stands at, from the stationary physical-locus custody. */
export const stationaryLocusOf = (custody: OwnerFact | undefined): string | undefined =>
  (custody?.value as { stationary_locus?: { locus?: { entity_id?: string } } } | undefined)
    ?.stationary_locus?.locus?.entity_id;

/** T4(1): the author link rebuilt from journal data plus the two ids hashes to what the acquisition pinned. */
export const linkMatches = (
  acquisition: SetupAcquisition,
  locusId: string,
  localityId: string,
): boolean =>
  sha256Canonical(
    setupAuthorLinkDocument({
      campaign_id: acquisition.campaign_id,
      world_id: acquisition.world_id,
      pc_id: acquisition.pc_id,
      reserved_id: acquisition.reserved_id,
      locus_id: locusId,
      additional_locality_id: localityId,
    }),
  ) === acquisition.link_hash;

/**
 * What a committed correspondence pins, judged against the addressed commits only: integrity applies it to the loaded campaign.
 * It does not re-judge establishment or the current locus: the character may later travel there and the source be drawn down.
 */
export function correspondenceEvidenceViolation(
  record: SetupPlaceCorrespondence,
  factOf: (key: string) => OwnerFact | undefined,
  groupOf: CommittedGroupLookup,
): Rejection | null {
  const key = setupPlaceCorrespondenceKey(record.world_id, record.pc_id);
  const acquired = committedAcquisition(record.campaign_id, record.pc_id, factOf, groupOf);
  if ("code" in acquired) return acquired;
  if (!canonicalEqual(record.acquisition, pinOf(acquired.commit)))
    return unreferenced("the correspondence does not pin the acquisition commit", key);
  if (record.world_id !== acquired.record.world_id)
    return unreferenced("the correspondence names another world than its acquisition", key);
  if (
    record.link_hash !== acquired.record.link_hash ||
    !linkMatches(acquired.record, record.locus_id, record.additional_locality_id)
  )
    return unreferenced("the recorded place is not the one the authored link names", key);
  for (const [stage, pin] of [
    ["locus", record.locus_commit],
    ["source", record.source_commit],
  ] as const) {
    const commit = groupOf(additionalLocalityGroupId(record.additional_locality_id, stage));
    if (!commit || !canonicalEqual(pin, pinOf(commit)))
      return unreferenced(`the correspondence does not pin the ${stage} establishment commit`, key);
  }
  return null;
}

/** E-O2 T2, T4: the one positive correspondence, at the acquisition head. */
export function correspondenceViolation(
  group: CommitGroup,
  state: CampaignState,
  groupOf: CommittedGroupLookup,
): Rejection | null {
  const w = group.writes[0]!;
  if (group.writes.length !== 1 || w.expected_version !== 0)
    return invalid(
      "a setup correspondence is exactly one create-only write to its own slot",
      w.key,
    );
  if ([group, w].some((x) => x.owner !== OWNER_WORLD_STATE || x.facet !== FACET_WORLD_LOCUS))
    return reject(
      "KEY_NOT_ADMITTED",
      "a setup correspondence is written only by the world_state owner and world_locus facet",
      { key: w.key },
    );
  const parsed = SetupPlaceCorrespondenceSchema.safeParse(w.value);
  if (!parsed.success) return invalid("the setup correspondence violates its contract", w.key);
  const record = parsed.data;
  if (w.key !== setupPlaceCorrespondenceKey(record.world_id, record.pc_id))
    return invalid("the setup correspondence key names another character than its record", w.key);
  if (!canonicalEqual(group.rule, SETUP_CORRESPONDENCE_RULE))
    return unreferenced(
      "a setup correspondence is committed under its own governing-rule citation",
      w.key,
    );
  if (w.secrecy !== ACCESS_CLASS_ENGINE_SEALED)
    return invalid(
      "a setup correspondence is engine-side: it carries the engine-sealed access class",
      w.key,
    );
  if (record.campaign_id !== state.campaign_id || group.campaign_id !== state.campaign_id)
    return unreferenced("a setup correspondence records this campaign only", w.key);

  const factOf = (k: string) => state.facts.get(k);
  const acquired = committedAcquisition(state.campaign_id, record.pc_id, factOf, groupOf);
  if ("code" in acquired) return acquired;
  if (!onlyHandlingTimingSince(state, record.pc_id, acquired.commit.receipt.revision, groupOf))
    return unreferenced(
      "the setup cut has closed: something was committed after the acquisition",
      w.key,
    );
  const custodyKey = worldPcLocusCustodyKey(record.pc_id);
  // the acquisition pins the custody commit, so the custody is held; an absent one would fail the exact reads below
  if (stationaryLocusOf(factOf(custodyKey)) === record.locus_id)
    return unreferenced(
      "the linked place is where the character stands: no correspondence is recorded",
      w.key,
    );
  const place = establishedPlace(
    state.campaign_id,
    record.world_id,
    record.locus_id,
    record.additional_locality_id,
    groupOf,
  );
  if (!place)
    return unreferenced("the linked place was not independently established by the author", w.key);
  const evidence = correspondenceEvidenceViolation(record, factOf, groupOf);
  if (evidence) return evidence;
  return exactReadsViolation(
    group,
    state,
    [setupAcquisitionKey(record.pc_id), place.locusKey, place.sourceKey, custodyKey],
    {
      reads:
        "a setup correspondence reads exactly the acquisition, the locus, its source and the custody at their current versions",
      depends: "a setup correspondence depends on exactly the groups that committed what it reads",
    },
  );
}
