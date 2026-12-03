import {
  InitialLocalityCompletionSchema,
  InitialSetupInputSchema,
  InitialActorSetupIssueSchema,
  InitialActorSetupResponseSchema,
  NamedActorExistenceBasisSchema,
  WorldSetupClosureSchema,
  ActorSetupPlacementSchema,
  ActorPhysicalPresenceSchema,
  msActorIssueKey,
  msActorResponseKey,
  namedActorExistenceBasisKey,
  actorSetupPlacementKey,
  worldSetupClosureKey,
  actorPhysicalPresenceKey,
  FACET_TEMPORAL_COORDINATION,
  OWNER_TEMPORAL_KERNEL,
  TEMPORAL_ORIGIN_KEY,
  TEMPORAL_STATE_KEY,
  canonicalJson,
  deriveTemporalOrigin,
  worldProfileKey,
  worldLocusKey,
  timeEquals,
  type OwnerFact,
  type Pin,
} from "@immortalis/contracts";
import type { CampaignStore } from "../persistence/store.ts";
import type { IntegrityViolation } from "../world/integrity.ts";
import { canonicalEqual } from "../hash.ts";
import { TEMPORAL_CAPTURED_V2_GENESIS_RULE } from "../initial-setup/rules.ts";
import { resolveKey } from "../owners/registry.ts";
import { actorBoundaryViolation } from "../actor/derive.ts";
import { presenceRivalViolation } from "../world/actor-presence.ts";
import { isMsCompletionRule, isMsInputRule, MS_PRE_CLOCK_KINDS } from "./prefix.ts";
import {
  msActorId,
  msCompletionDigest,
  descriptor,
  qualifiedMsResponse,
  deriveMsExistence,
  pinOf,
  MS_ACTOR_INSTRUCTION_HASH,
  strictEd25519Key,
} from "./protocol.ts";
import { reachablePins } from "./admission.ts";
import { MS_R1_PLACEMENT_V1_RULE, MS_R1_CLOSURE_V1_RULE, MS_R1_PRESENCE_V1_RULE } from "./rules.ts";

/** Tier 2 only: immutable relations + corroborated historical evidence. No historical projection/hash from advanced current values. */
export function verifyMsIntegrity(store: CampaignStore): readonly IntegrityViolation[] {
  const all = store.listFacts(),
    facts = new Map(all.map((f) => [f.key, f])),
    out: IntegrityViolation[] = [];
  const checked = store.ruleCheckedGroupIds?.();
  const bad = (key: string, message: string) =>
    out.push({ key, code: "REFERENCE_INVALID", message });
  const revision = (f: OwnerFact) => store.lookupReceipt(f.provenance.intent_id)?.revision ?? -1;
  const relevant = all.filter(
    (f) =>
      isMsInputRule(f.provenance.rule) ||
      isMsCompletionRule(f.provenance.rule) ||
      [
        "initial_actor_setup_issue",
        "initial_actor_setup_response",
        "named_actor_existence_basis",
      ].includes(resolveKey(f.key)?.kind.id ?? "") ||
      [MS_R1_PLACEMENT_V1_RULE, MS_R1_CLOSURE_V1_RULE, MS_R1_PRESENCE_V1_RULE].some((r) =>
        canonicalEqual(r, f.provenance.rule),
      ),
  );
  // Pair every Completion with its own Input, including the direction where the Completion
  // carries the legacy citation and would otherwise be absent from `relevant`.
  for (const f of all) {
    if (resolveKey(f.key)?.kind.id !== "initial_locality_completion") continue;
    const c = InitialLocalityCompletionSchema.safeParse(f.value);
    if (!c.success) continue;
    const input = facts.get(c.data.input.fact_key);
    if (input && isMsInputRule(input.provenance.rule) !== isMsCompletionRule(f.provenance.rule))
      bad(f.key, "MS Input/Completion route pairing differs");
  }
  if (!relevant.length) return out;
  function provePins(f: OwnerFact, pins: readonly Pin[], exact: boolean) {
    const group = store.committedGroup(f.provenance.intent_id);
    if (!group) {
      bad(f.key, "missing committed source group");
      return;
    }
    const unique = new Map(pins.map((p) => [p.fact_key, p.version]));
    if (pins.some((p) => unique.get(p.fact_key) !== p.version))
      bad(f.key, "conflicting historical source pins");
    if (
      exact &&
      (group.reads.length !== unique.size ||
        group.reads.some((r) => unique.get(r.key) !== r.version))
    )
      bad(f.key, "historical reads differ from the exact required pins");
    const used = new Set<string>();
    for (const [key, version] of unique) {
      if (!group.reads.some((r) => r.key === key && r.version === version)) {
        bad(f.key, "missing exact historical read: " + key);
        continue;
      }
      const sources = group.depends_on.flatMap((id) => {
        const source = store.committedGroupById?.(id);
        return source?.writes.some((w) => w.key === key && w.expected_version + 1 === version)
          ? [source]
          : [];
      });
      if (sources.length !== 1) {
        bad(f.key, "unproved historical source/dependency: " + key);
        continue;
      }
      const source = sources[0]!,
        receipt = store.lookupReceipt(source.intent_id);
      if (!receipt || receipt.revision >= revision(f) || !checked?.has(source.group_id))
        bad(f.key, "unverified source order: " + key);
      used.add(source.group_id);
    }
    if (
      exact &&
      (used.size !== group.depends_on.length || group.depends_on.some((id) => !used.has(id)))
    )
      bad(f.key, "extra/missing historical committing dependency");
  }
  for (const f of relevant) {
    const committed = store.committedGroup(f.provenance.intent_id);
    if (
      !committed ||
      committed.writes.length !== 1 ||
      committed.writes[0]!.key !== f.key ||
      !canonicalEqual(committed.writes[0]!.value, f.value) ||
      !canonicalEqual(committed.rule, f.provenance.rule)
    )
      bad(f.key, "snapshot fact differs from its exact committed source group");
    if (!checked?.has(f.provenance.group_id))
      bad(f.key, "MS chain lacks ruleCheckedGroupIds evidence");
    const kind = resolveKey(f.key)?.kind;
    if (
      !kind ||
      f.owner !== kind.owner ||
      f.facet !== kind.facet ||
      !kind.valueSchema.safeParse(f.value).success
    )
      bad(f.key, "MS source kind/owner/facet/schema differs");
    if (isMsInputRule(f.provenance.rule)) {
      const input = InitialSetupInputSchema.safeParse(f.value);
      if (input.success) provePins(f, input.data.genesis, true);
    }
  }
  const completions = relevant.filter((f) => isMsCompletionRule(f.provenance.rule));
  if (
    completions.length > 1 ||
    (completions.length !== 1 && relevant.some((f) => !isMsInputRule(f.provenance.rule)))
  )
    bad(
      relevant[0]!.key,
      "MS derived evidence requires exactly one source-qualified governing Completion",
    );
  for (const cf of completions) {
    const cp = InitialLocalityCompletionSchema.safeParse(cf.value);
    if (!cp.success) continue;
    const c = cp.data,
      i = facts.get(c.input.fact_key),
      g = facts.get(c.grant.fact_key),
      ip = InitialSetupInputSchema.safeParse(i?.value);
    if (
      !i ||
      !g ||
      !ip.success ||
      !isMsInputRule(i.provenance.rule) ||
      i.version !== c.input.version ||
      g.version !== c.grant.version
    ) {
      bad(cf.key, "MS Input/Completion pair and source pins are not qualified");
      continue;
    }
    provePins(i, ip.data.genesis, true);
    provePins(cf, [c.input, c.grant, c.scene_response], true);
    const digest = msCompletionDigest(descriptor(cf)),
      actor = msActorId(digest);
    const q = facts.get(msActorIssueKey(c.world_id, c.locus_id, digest));
    const r = facts.get(msActorResponseKey(c.world_id, c.locus_id, digest));
    const b = facts.get(namedActorExistenceBasisKey(actor));
    const p = facts.get(actorSetupPlacementKey(actor));
    const closure = facts.get(worldSetupClosureKey(c.world_id));
    const presence = facts.get(actorPhysicalPresenceKey(actor));
    if (q) {
      const qp = InitialActorSetupIssueSchema.safeParse(q.value);
      if (!qp.success) continue;
      const v = qp.data;
      if (
        v.completion_digest !== digest ||
        !canonicalEqual(v.completion, pinOf(cf)) ||
        !canonicalEqual(v.input, c.input) ||
        !canonicalEqual(v.grant, c.grant) ||
        v.runner.instruction_hash !== MS_ACTOR_INSTRUCTION_HASH ||
        !strictEd25519Key(v.runner.public_key) ||
        !canonicalEqual(
          {
            key_id: v.runner.key_id,
            public_key: v.runner.public_key,
            driver_id: v.runner.driver_id,
            driver_config_hash: v.runner.driver_config_hash,
          },
          {
            key_id: ip.data.runner.key_id,
            public_key: ip.data.runner.public_key,
            driver_id: ip.data.runner.driver_id,
            driver_config_hash: ip.data.runner.driver_config_hash,
          },
        )
      )
        bad(q.key, "sealed issue source/profile relationships differ");
      provePins(q, [...reachablePins(q.value), ...ip.data.genesis], true);
    }
    if (r) provePins(r, reachablePins(r.value), true);
    if (b) {
      const rp = InitialActorSetupResponseSchema.safeParse(r?.value),
        bp = NamedActorExistenceBasisSchema.safeParse(b.value);
      if (
        !q ||
        !r ||
        !rp.success ||
        !bp.success ||
        !qualifiedMsResponse(rp.data, q, store.head().campaign_id) ||
        !canonicalEqual(bp.data, deriveMsExistence(i, g, cf, q, r))
      )
        bad(b.key, "sealed existence proof differs");
      provePins(b, reachablePins(b.value), true);
      if (actorBoundaryViolation(facts, actor) || presenceRivalViolation(actor, all))
        bad(b.key, "rival actor/PC/Population identity");
    }
    if (p) {
      const pp = ActorSetupPlacementSchema.safeParse(p.value);
      const world = { fact_key: worldProfileKey(c.world_id), entity_id: c.world_id },
        locus = { fact_key: worldLocusKey(c.world_id, c.locus_id), entity_id: c.locus_id };
      if (
        !b ||
        !pp.success ||
        !canonicalEqual(pp.data, {
          actor_id: actor,
          world,
          locus,
          actor_state: [{ owner: "named_actor", fact_key: b.key, version: 1 }],
          pinned_versions: { world: 1, locus: 1 },
          statement: canonicalJson({
            format: "ms-initial-placement",
            format_version: 1,
            actor_id: actor,
            world_id: c.world_id,
            locus_id: c.locus_id,
          }),
        })
      )
        bad(p.key, "MS B1 lacks its single sealed existence source");
      if (pp.success)
        provePins(
          p,
          [
            { fact_key: pp.data.world.fact_key, version: 1 },
            { fact_key: pp.data.locus.fact_key, version: 1 },
            ...(b ? [pinOf(b)] : []),
          ],
          true,
        );
    }
    if (closure) {
      const cv = WorldSetupClosureSchema.safeParse(closure.value);
      if (!p || !cv.success || !canonicalEqual(cv.data.placements, [pinOf(p)]))
        bad(closure.key, "MS closure inventory differs");
      if (cv.success)
        provePins(
          closure,
          [{ fact_key: cv.data.world.fact_key, version: 1 }, ...cv.data.placements],
          true,
        );
    }
    if (presence) {
      const pv = ActorPhysicalPresenceSchema.safeParse(presence.value);
      if (
        !pv.success ||
        !p ||
        !closure ||
        presence.version !== 1 ||
        !timeEquals(pv.data.effective_instant, ip.data.chronology.document.time)
      )
        bad(presence.key, "MS initial presence/time differs");
      if (pv.success && p) {
        const pp = ActorSetupPlacementSchema.safeParse(p.value);
        if (
          !pp.success ||
          pv.data.actor_id !== actor ||
          !canonicalEqual(pv.data.world, pp.data.world) ||
          !canonicalEqual(pv.data.locus, pp.data.locus) ||
          !canonicalEqual(pv.data.pinned_versions, { world: 1, locus: 1, placement: 1, closure: 1 })
        )
          bad(presence.key, "MS B2 sealed location/pin relationships differ");
      }
      if (pv.success && p && closure)
        provePins(
          presence,
          [
            { fact_key: pv.data.world.fact_key, version: 1 },
            { fact_key: pv.data.locus.fact_key, version: 1 },
            pinOf(p),
            pinOf(closure),
            { fact_key: TEMPORAL_STATE_KEY, version: 1 },
          ],
          true,
        );
    }
    // SEALED before-revision set is exact. ADVANCING membership/absence remains tier-1 history evidence.
    const last = presence ?? closure ?? p ?? b ?? r ?? q ?? cf;
    // CAL-TIME T-1 grant 5 (F-014B A0): the origin witness is the ONE SEALED fact allowed in the B2 prefix, and only the authentic one:
    // the origin of the clock-step genesis group that the B2 presence group itself depends on, resolved from the journal. That group is
    // exactly the two version-zero writes {temporal/state, temporal/origin} under the genesis rule and the Temporal owner/facet, the
    // committed value equals the origin the original v2 MS Input and Completion imply, and the group's exact reads / depends_on (the
    // original MS time pins) are proved below with the existing time-group proof. Any other SEALED origin is still flagged.
    const authenticClockOrigin = (o: OwnerFact): boolean => {
      if (o.key !== TEMPORAL_ORIGIN_KEY || o.version !== 1 || !presence) return false;
      const g = store.committedGroup(o.provenance.intent_id);
      const pg = store.committedGroup(presence.provenance.intent_id);
      if (!g || !pg || !checked?.has(g.group_id) || !pg.depends_on.includes(g.group_id))
        return false;
      const stateWrite = g.writes.find((w) => w.key === TEMPORAL_STATE_KEY);
      const originWrite = g.writes.find((w) => w.key === TEMPORAL_ORIGIN_KEY);
      if (
        g.writes.length !== 2 ||
        !stateWrite ||
        !originWrite ||
        stateWrite.expected_version !== 0 ||
        originWrite.expected_version !== 0 ||
        g.owner !== OWNER_TEMPORAL_KERNEL ||
        g.facet !== FACET_TEMPORAL_COORDINATION ||
        !canonicalEqual(g.rule, TEMPORAL_CAPTURED_V2_GENESIS_RULE) ||
        !canonicalEqual(originWrite.value, o.value)
      )
        return false;
      const expected = deriveTemporalOrigin(store.head().campaign_id, ip.data, pinOf(cf), pinOf(i));
      return expected !== null && canonicalEqual(o.value, expected);
    };
    // WAIT-4B.2f (#128; tier 2, read cost only): `last` is a const and this pass is synchronous with no write or cut transition, so its receipt revision is loop-invariant. It is read once per
    // Completion, lazily and after the first `revision(f)` (the original evaluation order), so a missing receipt keeps the -1 sentinel and a throwing lookup surfaces from the same call as before.
    // `revision(f)` is still read for EVERY fact (each is a distinct authenticated provenance read) and the predicate is untouched. Do NOT test the kind first: extension-owner and Workshop facts are
    // skipped by the canonical verifier before its receipt lookup, so this read can be the only one their provenance gets.
    let lastRevision: number | undefined;
    const revisionOfLast = () => (lastRevision ??= revision(last));
    for (const f of all) {
      const kind = resolveKey(f.key)?.kind;
      if (
        revision(f) < revisionOfLast() &&
        kind?.lifecycle === "SEALED" &&
        !MS_PRE_CLOCK_KINDS.has(kind.id) &&
        !(kind.id === "temporal_origin" && authenticClockOrigin(f))
      )
        bad(last.key, "unexpected create-only fact in the historical MS setup prefix: " + f.key);
    }
    const clock = facts.get(TEMPORAL_STATE_KEY);
    if (closure && clock) {
      // The original time group is addressed through the B2 dependency when current time advanced.
      const group = presence ? store.committedGroup(presence.provenance.intent_id) : null;
      const timeGroups =
        group?.depends_on.flatMap((id) => {
          const x = store.committedGroupById?.(id);
          return x?.writes.some((w) => w.key === TEMPORAL_STATE_KEY && w.expected_version === 0)
            ? [x]
            : [];
        }) ?? [];
      const tg =
        timeGroups[0] ??
        (clock.version === 1 ? store.committedGroup(clock.provenance.intent_id) : null);
      if (!tg || !checked?.has(tg.group_id))
        bad(clock.key, "MS initial time group lacks historical evidence");
      else {
        const receipt = store.lookupReceipt(tg.intent_id),
          write = tg.writes.find((w) => w.key === TEMPORAL_STATE_KEY)!;
        if (receipt)
          provePins(
            {
              ...clock,
              value: write.value,
              version: 1,
              provenance: { ...clock.provenance, group_id: tg.group_id, intent_id: tg.intent_id },
            },
            [pinOf(cf), pinOf(i), pinOf(closure), ...(p ? [pinOf(p)] : [])],
            true,
          );
      }
    }
  }
  return out;
}
