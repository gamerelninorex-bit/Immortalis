import { BUILD_SPEC_IDENTITY, TEMPORAL_STATE_KEY, type CommitGroup } from "@immortalis/contracts";
import { CANONICAL_OWNER_REGISTRY, CampaignCore, type CampaignState } from "@immortalis/engine";
import {
  checkQ13SameInstant,
  type SameInstantInput,
  type SameInstantResult,
} from "../../packages/engine/src/owners/p5-same-instant.ts";
import { DECLARATION, premises } from "./p5-s3-q13-fixture.ts";
import { oneWriteGroup, type Q13Envelope, type Q13Ids } from "./p5-s4-roster-fixture.ts";
import {
  FIRST_ENVELOPE,
  SECOND_ENVELOPE,
  commitInto,
  handedFor,
  probingAdmission,
  q13RepresentationGroup,
  q13ScopeGroup,
  seededCore,
  type Handed,
  type SeedBase,
} from "./p5-s5-lineage-fixture.ts";

/**
 * P5-S6 SYNTHETIC TEST SUPPORT. Everything below is an explicitly NONCANONICAL, TEST-ONLY fixture. There is NO Q13 producer, NO adopted
 * profile, NO sealed roster, NO original opening and NO real Q13 receipt in this repository. The first group is committed into a TEST
 * core that exists only inside a test, under the S5 stand-in rule and identities, so that the check has a REAL committed group and a
 * REAL receipt (minted by the existing commit core) to judge. A SAME_INSTANT result here is fixture evidence, never actual Q13.
 */

export const S6_CLOCK_TXN = "p5-s6-synthetic-clock-transaction";

/** identities for the groups a test core commits to move or re-write its own canonical clock (never a Q13 identity) */
export const clockIds = (n: number): Q13Ids => ({
  group_id: `p5-s6-synthetic-clock-group-${n}`,
  intent_id: `p5-s6-synthetic-clock-intent-${n}`,
  cause: `p5-s6-synthetic-clock-cause-${n}`,
  basis: "fixture-basis",
  secrecy: "fixture-visibility",
});

/** what a scenario hands a test while it builds the journal: the core, the base evidence it can hide, and a committer that records entries */
export interface S6Context {
  readonly core: CampaignCore;
  /** committed groups of the BASE evidence that the core can no longer address by identity, from this moment on */
  readonly hidden: Set<string>;
  /** commit one group into the core (prepare, then accept) and record its journal entry */
  readonly commit: (group: CommitGroup) => CommitGroup;
}

/**
 * Commit, into a test core, a re-write of the canonical clock: `advance` canonical units later, or 0 for another version of the very
 * same instant (a lawful same-time version change). It reads the clock at its current version, as any writer would.
 */
export function rewriteClock(ctx: S6Context, n: number, advance: number): CommitGroup {
  const fact = ctx.core.state.facts.get(TEMPORAL_STATE_KEY);
  if (!fact) throw new Error("the test core holds no clock");
  const value = structuredClone(fact.value) as {
    canonical_time: { unit: string; value: number };
    last_transaction: string | null;
    continuation: unknown;
  };
  value.canonical_time = {
    unit: value.canonical_time.unit,
    value: value.canonical_time.value + advance,
  };
  value.last_transaction = S6_CLOCK_TXN;
  value.continuation = null;
  return ctx.commit(
    oneWriteGroup(
      ctx.core.state,
      "temporal_state",
      TEMPORAL_STATE_KEY,
      value,
      fact.version,
      [TEMPORAL_STATE_KEY],
      clockIds(n),
    ),
  );
}

/** identities for the groups a test core commits to change a ledger, a custody or another fact (never a Q13 identity) */
export const factIds = (n: number): Q13Ids => ({
  group_id: `p5-s6-synthetic-fact-group-${n}`,
  intent_id: `p5-s6-synthetic-fact-intent-${n}`,
  cause: `p5-s6-synthetic-fact-cause-${n}`,
  basis: "fixture-basis",
  secrecy: "fixture-visibility",
});

/** Commit into a test core a NEW version (or a first write) of one fact of a registered kind, its value changed by `mutate`. */
export function rewriteFact(
  ctx: S6Context,
  kindId: Parameters<typeof oneWriteGroup>[1],
  key: string,
  n: number,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a test edits the raw value of an arbitrary kind
  mutate: (value: any) => void = () => {},
  value?: unknown,
): CommitGroup {
  const fact = ctx.core.state.facts.get(key);
  const next = value ?? structuredClone(fact?.value);
  if (value === undefined) mutate(next);
  return ctx.commit(
    oneWriteGroup(
      ctx.core.state,
      kindId,
      key,
      next,
      fact?.version ?? 0,
      fact ? [key] : [],
      factIds(n),
    ),
  );
}

/** a group with its read pins and dependencies re-derived from `state`, exactly as the S4 builder derives them for the same read keys */
export function repin(group: CommitGroup, state: CampaignState): CommitGroup {
  const reads = group.reads.map((r) => ({
    key: r.key,
    version: state.facts.get(r.key)?.version ?? 0,
  }));
  return {
    ...group,
    reads,
    depends_on: [
      ...new Set(reads.flatMap((r) => state.facts.get(r.key)?.provenance.group_id ?? [])),
    ],
  };
}

export type JournalEntry = ReturnType<typeof commitInto>;

export interface S6Scenario {
  /** the test core that really committed the first group (and whatever `between` did); it has NOT accepted the second */
  readonly core: CampaignCore;
  readonly first: CommitGroup;
  readonly second: CommitGroup;
  /** what the core handed the admission when it checked the second group: the real opaque history and the exact cut */
  readonly handed: Handed;
  readonly base: SeedBase;
  /** every journal entry the test core committed after the base, in order (the first group, whatever `between` did) */
  readonly journal: readonly JournalEntry[];
  /** the entry the core would write for the second group (it has not accepted it) */
  readonly secondEntry: JournalEntry;
}

export interface S6Options {
  readonly firstEnvelope?: Q13Envelope;
  /** what a test core does before the first group is derived (a clock re-write that precedes it) */
  readonly beforeFirst?: (ctx: S6Context) => void;
  /** the hypothetical first group is edited BEFORE it is committed: what the core commits (and the check is told) is the edited group */
  readonly editFirst?: (group: CommitGroup, core: CampaignCore) => CommitGroup;
  /**
   * what a test core does between the first commit and the second's check (a clock re-write, another version of a fact). `hidden`
   * names committed groups of the BASE evidence that the core can no longer address by identity from this moment on.
   */
  readonly between?: (ctx: S6Context) => void;
  /** the proposed second group, where it is not the one the S3 kernel derives over the committed first (a tampered first has none) */
  readonly deriveSecond?: (core: CampaignCore) => CommitGroup;
  /** the proposed second group is edited before the core checks it */
  readonly editSecond?: (group: CommitGroup, core: CampaignCore) => CommitGroup;
}

/**
 * A TEST core seeded at the base commits the noncanonical first group, optionally does `between`, and is then asked to PREPARE the
 * second: its admission is handed the core's own history at the serialized check. Nothing accepts the second.
 */
export function s6Scenario(base: SeedBase, options: S6Options = {}): S6Scenario {
  const admission = probingAdmission(() => {});
  const hidden = new Set<string>();
  const evidence: SeedBase = {
    ...base,
    history: {
      ...base.history,
      byGroup: (id) => (hidden.has(id) ? null : base.history.byGroup(id)),
    },
  };
  const core = seededCore(evidence, admission);
  const journal: JournalEntry[] = [];
  const commit = (group: CommitGroup): CommitGroup => {
    journal.push(commitInto(core, group));
    return group;
  };
  options.beforeFirst?.({ core, hidden, commit });
  const derived = q13ScopeGroup(core.state, options.firstEnvelope ?? FIRST_ENVELOPE);
  if (!derived) throw new Error("the S3 kernel derived no first group at the base");
  const first = options.editFirst ? options.editFirst(derived, core) : derived;
  commit(first);
  options.between?.({ core, hidden, commit });
  const built =
    options.deriveSecond?.(core) ??
    q13RepresentationGroup(core.state, SECOND_ENVELOPE, { lineage: false });
  if (!built) throw new Error("the S3 kernel derived no second group over the committed first");
  const second = options.editSecond ? options.editSecond(built, core) : built;
  const prepared = core.prepare(second);
  if (!prepared.ok || prepared.value.kind !== "apply")
    throw new Error(`test core would not take the second group: ${JSON.stringify(prepared)}`);
  return {
    core,
    first,
    second,
    handed: handedFor(admission, second, "check"),
    base,
    journal,
    secondEntry: prepared.value.entry,
  };
}

/** run the check at the scenario's own serialized cut, overriding any input */
export const checkAt = (
  sc: Pick<S6Scenario, "first" | "second" | "handed">,
  over: Partial<Record<keyof SameInstantInput, unknown>> = {},
): SameInstantResult =>
  checkQ13SameInstant({
    history: sc.handed.history,
    state: sc.handed.state,
    premises: premises(),
    declaration: DECLARATION,
    expected_first: sc.first,
    second: sc.second,
    ...over,
  } as never);

export interface ColdCounts {
  byIntent: number;
  byGroup: number;
  checkedIds: number;
}

/** addressed COLD history over a core's own journal: exact-address lookups only, counted, and never an enumeration */
export function coldHistoryOf(
  a: CampaignCore,
  counts?: ColdCounts,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a test double of the store's record, which a test tampers with
  tamperIntent: (intentId: string, record: any) => any = (_id, r) => r,
) {
  const record = (id: string) => {
    const group = a.lookupGroup(id);
    const receipt = a.lookupReceipt(id);
    return group && receipt ? { group, receipt } : null;
  };
  return {
    byIntent(id: string) {
      if (counts) counts.byIntent += 1;
      return tamperIntent(id, record(id));
    },
    byGroup(id: string) {
      if (counts) counts.byGroup += 1;
      const group = a.lookupGroupById(id);
      return group && record(group.intent_id);
    },
    ruleChecked: () => false,
    checkedIds(): never {
      if (counts) counts.checkedIds += 1;
      throw new Error("unexpected history enumeration");
    },
  };
}

/** a core seeded at another core's present state (or a stated variant of it) with ADDRESSED COLD history; `prepare(group)` makes it check */
export function coldCoreOf(
  a: CampaignCore,
  history: ReturnType<typeof coldHistoryOf>,
  state: CampaignState = a.state,
) {
  const admission = probingAdmission(() => {});
  const core = new CampaignCore({
    owners: CANONICAL_OWNER_REGISTRY,
    campaignId: state.campaign_id,
    specLockSha256: BUILD_SPEC_IDENTITY.spec_lock_sha256,
    headSha256: a.headSha256,
    state,
    history,
    admission,
  });
  return { core, admission };
}
