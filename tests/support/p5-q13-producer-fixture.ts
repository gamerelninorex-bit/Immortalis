import { BUILD_SPEC_IDENTITY, type CommitGroup, type CommitReceipt } from "@immortalis/contracts";
import { CANONICAL_OWNER_REGISTRY, CampaignCore, type WriteAdmission } from "@immortalis/engine";
import { groupSha256 } from "../../packages/engine/src/commit/campaign-core.ts";
import {
  carryP5Q13Verifier,
  p5Q13FixtureEnvelopeFor,
  type P5Q13Binding,
} from "../../packages/engine/src/commit/p5-perimeter.ts";
import { fixtureP5Q13Admission } from "../../packages/engine/src/owners/admission.ts";
import { q13InputOfBinding } from "../../packages/engine/src/owners/p5-q13-admission.ts";
import type { Q13OriginalInput } from "../../packages/engine/src/owners/p5-q13-producer.ts";
import type { CampaignStore } from "../../packages/engine/src/persistence/store.ts";
import { DECLARATION, FIXTURE_WORLD_ID, PC, premises } from "./p5-s3-q13-fixture.ts";
import { stateOf, type SeedBase } from "./p5-s5-lineage-fixture.ts";

/**
 * P5 Package A SYNTHETIC TEST SUPPORT. Everything here is an explicitly NONCANONICAL, DISPOSABLE, TEST-ONLY composition: the owners are
 * the real ones (the collection campaign's real custody, clock and ledger, seeded into a commit core) and the admission is the
 * testkit-only fixture composition of the P5 original Q13 publications under the reserved `fixture:p5-q13:` identity. Nothing here is
 * an adopted profile, a real opening, an original receipt or a production key: the adoption table is empty and stays empty.
 */
export const P5_FIXTURE_CAMPAIGN_ID = "fixture:p5-q13:disposable-opening-1";

/**
 * The keys of every later phase of the fixture's synthetic opening (release, acceptance, possession, occupancy, production start): the
 * original cut requires every one of them vacant, and each is pinned at version 0 in both original groups.
 */
export const FIXTURE_LATER_PHASE_KEYS: readonly string[] = [
  `gip/workshop-pickup-release/${FIXTURE_WORLD_ID}/request:fixture-p5-job`,
  `world/${FIXTURE_WORLD_ID}/entity/durable:request:fixture-p5-job`,
  `world/${FIXTURE_WORLD_ID}/pickup-possession/durable:request:fixture-p5-job`,
  `population-p5-pickup-occupancy/${PC}`,
  "economy/request/request:fixture-p5-job",
].sort();

/** a fixture binding WITH its own verified, labelled fixture envelope (recomputed for whatever the override changed) */
export const p5FixtureBinding = (
  over: Partial<Omit<P5Q13Binding, "fixture_envelope" | "campaign_id">> = {},
  campaignId = P5_FIXTURE_CAMPAIGN_ID,
): P5Q13Binding => {
  const body = {
    campaign_id: campaignId,
    profile_sha256: "0".repeat(64),
    premises: premises(),
    declaration: DECLARATION,
    later_phase_keys: FIXTURE_LATER_PHASE_KEYS,
    ...over,
  };
  return { ...body, fixture_envelope: p5Q13FixtureEnvelopeFor(body) };
};

/** the exact original input a fixture binding fixes (what the producer pair is constructed over) */
export const p5FixtureInput = (binding: P5Q13Binding = p5FixtureBinding()): Q13OriginalInput =>
  q13InputOfBinding(binding);

/**
 * The same real evidence under another campaign identity: every addressed group and receipt is re-identified (and its digest
 * recomputed), so the core's own accessors still prove the facts against their original groups. Facts carry no campaign identity.
 */
export function rebased(base: SeedBase, campaignId: string): SeedBase {
  const rewrite = (r: { group: CommitGroup; receipt: CommitReceipt } | null) => {
    if (!r) return null;
    const group = { ...r.group, campaign_id: campaignId };
    return {
      group,
      receipt: { ...r.receipt, campaign_id: campaignId, group_sha256: groupSha256(group) },
    };
  };
  return {
    ...base,
    campaign_id: campaignId,
    history: {
      byIntent: (id) => rewrite(base.history.byIntent(id)),
      byGroup: (id) => rewrite(base.history.byGroup(id)),
      ruleChecked: () => false,
      checkedIds() {
        throw new Error("unexpected history enumeration");
      },
    },
  };
}

/** a test core seeded at the (re-identified) base under the given admission: the REAL commit core, registry and admission */
export function coreAt(base: SeedBase, admission?: WriteAdmission): CampaignCore {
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

export const p5CoreAt = (base: SeedBase, binding = p5FixtureBinding()) =>
  coreAt(rebased(base, binding.campaign_id), fixtureP5Q13Admission(binding));

/**
 * The P5 fixture admission with the test's own SYNTHETIC groups (a clock re-write, a ledger edit) let through by identity: the owner
 * kernels would refuse a hand-made one. The verifier is carried onto the wrapper exactly as the production wrappers carry it, and the
 * commit core's perimeter still judges every one of these groups (none touches a protected slot).
 */
export function withSyntheticGroups(
  base: WriteAdmission,
  ids: ReadonlySet<string>,
): WriteAdmission {
  const wrapper: WriteAdmission = {
    ...(base.initializeView ? { initializeView: base.initializeView } : {}),
    ...(base.committedView ? { committedView: base.committedView } : {}),
    ...(base.historyVerificationId ? { historyVerificationId: base.historyVerificationId } : {}),
    ...(base.checkpointVerifierId ? { checkpointVerifierId: base.checkpointVerifierId } : {}),
    check: (g, s, h) => (ids.has(g.group_id) ? null : base.check(g, s, h)),
    verifyHistorical: (g, s, h, r) =>
      ids.has(g.group_id) ? null : (base.verifyHistorical?.(g, s, h, r) ?? null),
  };
  return carryP5Q13Verifier(base, wrapper);
}

/** the narrow store surface a producer uses, over a test core: commit = prepare then accept, as a store does once the entry is durable */
export function coreStore(core: CampaignCore) {
  const acceptOne = (group: unknown) => {
    const prepared = core.prepare(group);
    if (!prepared.ok) return { ok: false as const, error: prepared.error };
    if (prepared.value.kind === "replay")
      return { ok: true as const, value: { receipt: prepared.value.receipt, replayed: true } };
    core.accept(prepared.value);
    return {
      ok: true as const,
      value: { receipt: prepared.value.entry.receipt, replayed: false },
      entry: prepared.value.entry,
    };
  };
  const journal: ReturnType<typeof acceptOne>[] = [];
  const store = {
    descriptor: { kind: "p5-q13-test-core", production: false, provider_acceptance: "NONE" },
    head: () => ({ campaign_id: core.state.campaign_id, revision: core.state.revision }),
    getFact: (key: string) => core.state.facts.get(key),
    listFacts: () => [...core.state.facts.values()].sort((a, b) => (a.key < b.key ? -1 : 1)),
    canonicalState: () => core.state,
    commit: async (group: unknown) => {
      const r = acceptOne(group);
      journal.push(r);
      return r;
    },
    lookupReceipt: (intentId: string) => core.lookupReceipt(intentId),
    committedGroup: (intentId: string) => core.lookupGroup(intentId),
    committedGroupById: (groupId: string) => core.lookupGroupById(groupId),
    close: async () => undefined,
  };
  return {
    store: store as unknown as CampaignStore,
    /** every journal entry this store accepted, in order (what a strict replay would be fed) */
    entries: () => journal.flatMap((r) => ("entry" in r && r.entry ? [r.entry] : [])),
  };
}
