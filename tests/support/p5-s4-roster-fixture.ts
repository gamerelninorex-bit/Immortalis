import {
  CANON_WRITE_AUTHORITY,
  TEMPORAL_STATE_KEY,
  popPcRepresentationKey,
  popWorkforceScopeKey,
  type CommitGroup,
  type OwnerFact,
  type SourceRef,
} from "@immortalis/contracts";
import { factKind, sha256Text, type CampaignState } from "@immortalis/engine";
import { canonicalEqual } from "../../packages/engine/src/hash.ts";
import type {
  ClosedRoster,
  RosterEntry,
  RosterSlot,
} from "../../packages/engine/src/owners/p5-roster-comparison.ts";
import {
  deriveQ13Representation,
  deriveQ13Scope,
} from "../../packages/engine/src/population/p5-q13-accounting.ts";
import {
  DECLARATION,
  FIXTURE_LOCUS_ID,
  FIXTURE_WORLD_ID,
  PC,
  premises,
} from "./p5-s3-q13-fixture.ts";

/**
 * P5-S4 SYNTHETIC TEST SUPPORT. Everything below is an explicitly NONCANONICAL fixture. There is NO Q13 producer, NO adopted profile,
 * NO sealed roster, NO original receipt and NO first-write lineage in this repository: the "profile", the "producer", the "rule"
 * and the identities here are labelled stand-ins, chosen only so a whole-group comparison has an exact expected group to compare
 * with. The VALUES inside each expected group are the unchanged S3 derivations' (`deriveQ13Scope`, `deriveQ13Representation`),
 * never arbitrary strings; the envelope is built exactly as the existing native Population publisher builds its own
 * (`PcCollectionAdapter.#publish`), so the control test can prove the helper reproduces a real committed group.
 */

/** A hypothetical profile digest: the hash of a sentence that says it is not one. */
export const SYNTHETIC_PROFILE_SHA256 = sha256Text(
  "SYNTHETIC NONCANONICAL P5-S4 PROFILE: no profile is adopted, this is not a digest of any adopted bytes",
);
export const OTHER_SYNTHETIC_PROFILE_SHA256 = sha256Text(
  "SYNTHETIC NONCANONICAL P5-S4 PROFILE (a different one)",
);
export const Q13_PRODUCER = "SYNTHETIC-NONCANONICAL-q13-population-producer";
export const Q13_SCOPE_OPERATION = "NONCANONICAL_Q13_SCOPE_FIRST_WRITE";
export const Q13_REPRESENTATION_OPERATION = "NONCANONICAL_Q13_REPRESENTATION_FIRST_WRITE";

/** the "one distinct source rule" a Q13 producer would publish under: a labelled stand-in, never an adopted source reference */
export const Q13_NONCANONICAL_RULE: SourceRef = {
  artifact: "SYNTHETIC-P5-S4-NONCANONICAL-Q13-RULE",
  native_pin: "synthetic-no-native-pin",
  clause: "synthetic-no-clause",
  authority_lineage: ["synthetic-noncanonical-no-lineage"],
  effective_basis: "synthetic-noncanonical-no-basis",
  supersedes: null,
};

export interface Q13Ids {
  readonly group_id: string;
  readonly intent_id: string;
  readonly cause: string;
  readonly basis: string;
  readonly secrecy: string;
}
export const Q13_SCOPE_IDS: Q13Ids = {
  group_id: "p5-s4-synthetic-q13-scope-group",
  intent_id: "p5-s4-synthetic-q13-scope-intent",
  cause: "p5-s4-synthetic-q13-scope-cause",
  basis: "fixture-basis",
  secrecy: "fixture-visibility",
};
export const Q13_REPRESENTATION_IDS: Q13Ids = {
  group_id: "p5-s4-synthetic-q13-representation-group",
  intent_id: "p5-s4-synthetic-q13-representation-intent",
  cause: "p5-s4-synthetic-q13-representation-cause",
  basis: "fixture-basis",
  secrecy: "fixture-visibility",
};

export const SCOPE_FACT_KEY = popWorkforceScopeKey(FIXTURE_WORLD_ID, FIXTURE_LOCUS_ID);
export const REPRESENTATION_FACT_KEY = popPcRepresentationKey(PC);

/** The view every entry derives from: the unchanged `CampaignState` shape (a cut and its facts). */
export type RosterTestView = CampaignState;

export const viewOf = (
  campaign_id: string,
  revision: number,
  facts: ReadonlyMap<string, OwnerFact>,
): RosterTestView => ({ campaign_id, revision, facts });

/**
 * One-write group in the exact shape the native publisher builds: the kind's owner and facet, canonical write authority, every read
 * pinned at its current version (0 when absent), dependencies the distinct groups that last wrote what was read.
 */
export function oneWriteGroup(
  view: RosterTestView,
  kindId: Parameters<typeof factKind>[0],
  key: string,
  value: unknown,
  expectedVersion: number,
  readKeys: readonly string[],
  ids: Q13Ids,
  rule: SourceRef = factKind(kindId).rule,
): CommitGroup {
  const kind = factKind(kindId);
  return {
    campaign_id: view.campaign_id,
    group_id: ids.group_id,
    intent_id: ids.intent_id,
    owner: kind.owner,
    facet: kind.facet,
    cause: ids.cause,
    rule,
    authority: { ...CANON_WRITE_AUTHORITY },
    reads: readKeys.map((k) => ({ key: k, version: view.facts.get(k)?.version ?? 0 })),
    depends_on: [...new Set(readKeys.flatMap((k) => view.facts.get(k)?.provenance.group_id ?? []))],
    writes: [
      {
        key,
        owner: kind.owner,
        facet: kind.facet,
        value: value as CommitGroup["writes"][number]["value"],
        unit: null,
        basis: ids.basis,
        secrecy: ids.secrecy,
        expected_version: expectedVersion,
      },
    ],
  };
}

export interface Q13Envelope {
  readonly ids: Q13Ids;
  readonly rule: SourceRef;
}
const NONCANONICAL: Q13Envelope = { ids: Q13_SCOPE_IDS, rule: Q13_NONCANONICAL_RULE };

/**
 * The noncanonical Q13 SCOPE first-write group at a cut: the S3-derived candidate value in a one-write group. Undefined when S3
 * derives no scope (any carrier problem, an occupied slot): nothing is invented to fill the gap.
 */
export function q13ScopeGroup(
  view: RosterTestView,
  envelope: Q13Envelope = NONCANONICAL,
  declaration = DECLARATION,
): CommitGroup | undefined {
  const derived = deriveQ13Scope(view.facts, premises(), declaration);
  if (derived.verdict !== "DERIVED") return undefined;
  return oneWriteGroup(
    view,
    "population_workforce_scope",
    SCOPE_FACT_KEY,
    derived.scope_candidate,
    0,
    [TEMPORAL_STATE_KEY, ...derived.accounting.representations.map((r) => r.fact_key)],
    envelope.ids,
    envelope.rule,
  );
}

/** the scope the representation pins is THIS roster's own first write: same group, intent, cause and rule (the lineage a Q13 second write needs) */
export const scopeIsThisRostersFirstWrite = (scope: OwnerFact | undefined): boolean =>
  !!scope &&
  scope.provenance.group_id === Q13_SCOPE_IDS.group_id &&
  scope.provenance.intent_id === Q13_SCOPE_IDS.intent_id &&
  scope.provenance.cause === Q13_SCOPE_IDS.cause &&
  canonicalEqual(scope.provenance.rule, Q13_NONCANONICAL_RULE);

/**
 * The noncanonical Q13 REPRESENTATION second-write group at a cut. It derives only over a stored scope that is this roster's own
 * first write: a scope written by any other publisher (the existing CPAA writer included), or none, yields NOTHING, so a missing
 * first receipt can never stand in as the second write's authority. `lineage: false` is the S3 derivation alone (used by tests to
 * build the group a wrong publisher would present).
 */
export function q13RepresentationGroup(
  view: RosterTestView,
  envelope: Q13Envelope = { ids: Q13_REPRESENTATION_IDS, rule: Q13_NONCANONICAL_RULE },
  options: { readonly lineage?: boolean } = {},
): CommitGroup | undefined {
  if ((options.lineage ?? true) && !scopeIsThisRostersFirstWrite(view.facts.get(SCOPE_FACT_KEY)))
    return undefined;
  const derived = deriveQ13Representation(view.facts, premises());
  if (derived.verdict !== "DERIVED") return undefined;
  const rep = derived.representation_candidate;
  return oneWriteGroup(
    view,
    "population_pc_representation",
    REPRESENTATION_FACT_KEY,
    rep,
    0,
    [
      TEMPORAL_STATE_KEY,
      ...rep.ledgers.map((l) => l.fact_key),
      ...(rep.scope ? [rep.scope.fact_key] : []),
    ],
    envelope.ids,
    envelope.rule,
  );
}

export const slotOfKinds = (...kindIds: Parameters<typeof factKind>[0][]): RosterSlot => {
  const first = factKind(kindIds[0]!);
  return { owner: first.owner, facet: first.facet, kinds: [...kindIds].sort() };
};

export const q13ScopeEntry = (): RosterEntry<RosterTestView> => ({
  operation: Q13_SCOPE_OPERATION,
  producer: Q13_PRODUCER,
  slot: slotOfKinds("population_workforce_scope"),
  derive: (view) => q13ScopeGroup(view),
});
export const q13RepresentationEntry = (): RosterEntry<RosterTestView> => ({
  operation: Q13_REPRESENTATION_OPERATION,
  producer: Q13_PRODUCER,
  slot: slotOfKinds("population_pc_representation"),
  derive: (view) => q13RepresentationGroup(view),
});

/** the hypothetical roster of the two noncanonical Q13 first writes, for the cut a view stands at; the CPAA and OPTION_A_V9 publishers are NOT in it */
export const q13Roster = (
  view: RosterTestView,
  over: Partial<ClosedRoster<RosterTestView>> = {},
): ClosedRoster<RosterTestView> => ({
  profile_sha256: SYNTHETIC_PROFILE_SHA256,
  cut: { campaign_id: view.campaign_id, revision: view.revision },
  qualified_producers: [Q13_PRODUCER],
  entries: [q13ScopeEntry(), q13RepresentationEntry()],
  ...over,
});

/** a deep copy a test may edit without touching the original */
export const copyOf = <T>(value: T): T => structuredClone(value);
