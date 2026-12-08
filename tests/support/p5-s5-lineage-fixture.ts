import {
  BUILD_SPEC_IDENTITY,
  type CommitGroup,
  type OwnerFact,
  type SourceRef,
} from "@immortalis/contracts";
import {
  CANONICAL_OWNER_REGISTRY,
  CampaignCore,
  type AdmissionHistory,
  type CampaignState,
  type CoreParams,
  type WriteAdmission,
} from "@immortalis/engine";
import type { LineageResult } from "../../packages/engine/src/owners/p5-receipt-lineage.ts";
import { DECLARATION, STAFF_ID, FIXTURE_LOCUS_ID, FIXTURE_WORLD_ID } from "./p5-s3-q13-fixture.ts";
import { colPublication, collectionCampaign } from "./pc-collection.ts";
import { snapshotFacts } from "./pc-movement.ts";
import { must } from "./temporal.ts";
import {
  q13RepresentationGroup,
  q13ScopeGroup,
  type Q13Ids,
  type Q13Envelope,
} from "./p5-s4-roster-fixture.ts";

/**
 * P5-S5 SYNTHETIC TEST SUPPORT. Everything below is an explicitly NONCANONICAL, TEST-ONLY fixture. There is NO Q13 producer, NO adopted
 * profile, NO sealed roster and NO production writer in this repository. The "Q13 first write" is committed here, into a TEST core that
 * exists only inside a test, under a labelled stand-in source rule and stand-in identities, so that the helper has a REAL committed
 * group and a REAL receipt (minted by the existing commit core) to be linked to. A real original Q13 receipt does not exist, and a
 * green result here proves nothing about one.
 */

/** the "one distinct source rule" a Q13 producer would publish both writes under: a labelled stand-in, never an adopted source reference */
export const S5_NONCANONICAL_RULE: SourceRef = {
  artifact: "SYNTHETIC-P5-S5-NONCANONICAL-Q13-RULE",
  native_pin: "synthetic-no-native-pin",
  clause: "synthetic-no-clause",
  authority_lineage: ["synthetic-noncanonical-no-lineage"],
  effective_basis: "synthetic-noncanonical-no-basis",
  supersedes: null,
};
export const S5_FIRST_IDS: Q13Ids = {
  group_id: "p5-s5-synthetic-q13-scope-group",
  intent_id: "p5-s5-synthetic-q13-scope-intent",
  cause: "p5-s5-synthetic-q13-scope-cause",
  basis: "fixture-basis",
  secrecy: "fixture-visibility",
};
export const S5_SECOND_IDS: Q13Ids = {
  group_id: "p5-s5-synthetic-q13-representation-group",
  intent_id: "p5-s5-synthetic-q13-representation-intent",
  cause: "p5-s5-synthetic-q13-representation-cause",
  basis: "fixture-basis",
  secrecy: "fixture-visibility",
};
export const FIRST_ENVELOPE: Q13Envelope = { ids: S5_FIRST_IDS, rule: S5_NONCANONICAL_RULE };
export const SECOND_ENVELOPE: Q13Envelope = { ids: S5_SECOND_IDS, rule: S5_NONCANONICAL_RULE };

/**
 * The S3 fixture's own campaign, but on a real directory so it can be closed and REOPENED: the real collection campaign's custody,
 * clock and ledger; neither Q13 slot holds anything; `withScope` has the EXISTING native writer commit the scope.
 */
export async function q13FixtureAt(dir: string) {
  const s = await collectionCampaign({
    dir,
    workforceScope: false,
    ledgerUnits: [
      {
        unit_id: STAFF_ID,
        residence: FIXTURE_LOCUS_ID,
        presence: FIXTURE_LOCUS_ID,
        burden_allocation: null,
      },
    ],
  });
  const vacant = snapshotFacts(s);
  const withScope = async () => {
    await must(
      s.collect.establishWorkforceScope({
        ...colPublication(981),
        world_id: FIXTURE_WORLD_ID,
        locus_id: FIXTURE_LOCUS_ID,
        scope: { statement: DECLARATION.statement },
      }),
    );
    return snapshotFacts(s);
  };
  return { s, vacant, withScope };
}

/** an exact cold view of one real campaign at one revision: what a core seeded there can address, and nothing later */
export interface SeedBase {
  readonly campaign_id: string;
  readonly revision: number;
  readonly journal_head_sha256: string;
  readonly facts: ReadonlyMap<string, OwnerFact>;
  readonly history: NonNullable<CoreParams["history"]>;
}

/** the real store's evidence, addressed only at or below `revision` (the pattern of the lapse admission test) */
export function seedBase(
  store: {
    committedGroup(intentId: string): CommitGroup | null;
    committedGroupById?(groupId: string): CommitGroup | null;
    lookupReceipt(intentId: string): ReturnType<CampaignCore["lookupReceipt"]>;
  },
  head: { campaign_id: string; revision: number; journal_head_sha256: string },
  facts: ReadonlyMap<string, OwnerFact>,
): SeedBase {
  const byIntent = (id: string) => {
    const group = store.committedGroup(id);
    const receipt = store.lookupReceipt(id);
    return group && receipt && receipt.revision <= head.revision ? { group, receipt } : null;
  };
  return {
    campaign_id: head.campaign_id,
    revision: head.revision,
    journal_head_sha256: head.journal_head_sha256,
    facts,
    history: {
      byIntent,
      byGroup(id) {
        const group = store.committedGroupById!(id);
        return group && byIntent(group.intent_id);
      },
      ruleChecked: () => false,
      checkedIds() {
        throw new Error("unexpected history enumeration");
      },
    },
  };
}

export const stateOf = (base: SeedBase): CampaignState => ({
  campaign_id: base.campaign_id,
  revision: base.revision,
  facts: base.facts,
});

/** a TEST core seeded at the base, with the real owner registry and the build's own spec lock, and the given admission (if any) */
export function seededCore(base: SeedBase, admission?: WriteAdmission): CampaignCore {
  return new CampaignCore({
    owners: CANONICAL_OWNER_REGISTRY,
    campaignId: base.campaign_id,
    specLockSha256: BUILD_SPEC_IDENTITY.spec_lock_sha256,
    headSha256: base.journal_head_sha256,
    state: stateOf(base),
    history: base.history,
    ...(admission ? { admission } : {}),
  });
}

/** What an admission was handed by the core: the real opaque history and the exact cut. Recorded, never constructed. */
export interface Handed {
  readonly via: "check" | "verifyHistorical";
  readonly group: CommitGroup;
  readonly state: CampaignState;
  readonly history: AdmissionHistory | undefined;
}

/**
 * A test admission that records what the commit core hands it at a serialized check, and at an incremental replay step, and lets the
 * test decide what to do with it. It never refuses (it adds no rule): its only purpose is to receive the core's own evidence.
 */
export function probingAdmission(
  on: (handed: Handed) => void,
): WriteAdmission & { readonly handed: Handed[] } {
  const handed: Handed[] = [];
  const take = (
    via: Handed["via"],
    group: CommitGroup,
    state: CampaignState,
    history?: AdmissionHistory,
  ) => {
    const h: Handed = { via, group, state, history };
    handed.push(h);
    on(h);
  };
  return {
    handed,
    check(group, state, history) {
      take("check", group, state, history);
      return null;
    },
    verifyHistorical(group, state, history) {
      take("verifyHistorical", group, state, history);
      return null;
    },
  };
}

/** the one record the core handed an admission for a group (matched by identity: the core parses a group before checking it) */
export function handedFor(
  admission: { readonly handed: readonly Handed[] },
  group: CommitGroup,
  via: Handed["via"],
): Handed {
  const found = admission.handed.find((h) => h.via === via && h.group.group_id === group.group_id);
  if (!found) throw new Error(`the core handed no ${via} for ${group.group_id}`);
  return found;
}

/** commits one group into a test core (prepare, then accept, as a store does once the entry is durable) and returns its journal entry */
export function commitInto(core: CampaignCore, group: CommitGroup) {
  const prepared = core.prepare(group);
  if (!prepared.ok) throw new Error(`test core refused: ${JSON.stringify(prepared.error)}`);
  if (prepared.value.kind !== "apply") throw new Error("test core replayed instead of applying");
  core.accept(prepared.value);
  return prepared.value.entry;
}

export { q13RepresentationGroup, q13ScopeGroup };
export type { LineageResult };
