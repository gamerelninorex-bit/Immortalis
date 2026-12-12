// P5 Package A — the ORIGINAL Population Q13 producer pair and its mandatory perimeter, MECHANISM ONLY (T1, bounded, pre-adoption).
//
// Everything here runs through the REAL commit core, the REAL owner registry and the REAL typed admission, in a DISPOSABLE, wholly
// NONCANONICAL composition: a `fixture:p5-q13:` campaign identity (which the production admission refuses outright), seeded with the real
// collection campaign's custody, clock and ledger, under the testkit-only fixture P5 admission. There is NO adopted profile, NO real
// opening, NO original player/owner receipt and NO production key here, and the adoption table is empty. A pass proves the mechanism of
// the pair and of its perimeter under a labelled fixture, never an actual Q13, a qualification, an opening or a release. F10 / F11b
// remain HOLD.
/* eslint-disable @typescript-eslint/no-explicit-any -- the tests tamper with raw groups and values */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  PC_REPRESENTATION_INCLUDED,
  PC_REPRESENTATION_OUTSIDE,
  PopulationPcRepresentationSchema,
  PopulationWorkforceScopeSchema,
  TEMPORAL_STATE_KEY,
  popPcRepresentationKey,
  popWorkforceScopeKey,
  type CommitGroup,
} from "@immortalis/contracts";
import {
  canonicalAdmission,
  fixtureCanonicalAdmission,
  type CampaignCore,
} from "@immortalis/engine";
import { groupSha256 } from "../../packages/engine/src/commit/campaign-core.ts";
import { canonicalEqual } from "../../packages/engine/src/hash.ts";
import { fixtureP5Q13Admission } from "../../packages/engine/src/owners/admission.ts";
import {
  P5_FIXTURE_CAMPAIGN_PREFIX,
  issueP5Q13Verifier,
  p5PerimeterViolation,
  p5Q13VerifierOf,
  withP5Q13Verifier,
} from "../../packages/engine/src/commit/p5-perimeter.ts";
import {
  P5_Q13_ORIGINAL_POPULATION_RULE,
  isP5Q13OriginalPopulationRule,
} from "../../packages/engine/src/owners/p5-q13-rule.ts";
import { storeBindings } from "../../packages/engine/src/owners/extension.ts";
import {
  P5Q13Producer,
  buildQ13RepresentationGroup,
  buildQ13ScopeGroup,
  q13OriginalPinsUnchanged,
  q13Publication,
} from "../../packages/engine/src/owners/p5-q13-producer.ts";
import {
  CUSTODY_KEY,
  OTHER_DECLARATION,
  PC,
  editFact,
  plainFact,
  REQUIRED_LEDGER_KEY,
  unit,
} from "../support/p5-s3-q13-fixture.ts";
import { FIXTURE_LOCUS_ID, FIXTURE_WORLD_ID } from "../support/p5-s3-q13-fixture.ts";
import {
  commitInto,
  q13FixtureAt,
  seedBase,
  type SeedBase,
} from "../support/p5-s5-lineage-fixture.ts";
import {
  P5_FIXTURE_CAMPAIGN_ID,
  coreAt,
  coreStore,
  p5CoreAt,
  p5FixtureBinding,
  p5FixtureInput,
  rebased,
  withSyntheticGroups,
} from "../support/p5-q13-producer-fixture.ts";
import { oneWriteGroup } from "../support/p5-s4-roster-fixture.ts";
import { colPublication } from "../support/pc-collection.ts";
import { clockIds } from "../support/p5-s6-same-instant-fixture.ts";
import { INITIAL_COMPLETION_WORKFORCE_SCOPE_RULE } from "../../packages/engine/src/initial-setup/rules.ts";

const SCOPE_KEY = popWorkforceScopeKey(FIXTURE_WORLD_ID, FIXTURE_LOCUS_ID);
const REP_KEY = popPcRepresentationKey(PC);
const SCOPE_PUBLICATION = q13Publication("scope", P5_FIXTURE_CAMPAIGN_ID, p5FixtureInput());
const REPRESENTATION_PUBLICATION = q13Publication(
  "representation",
  P5_FIXTURE_CAMPAIGN_ID,
  p5FixtureInput(),
);

let dir: string;
let vacant: SeedBase;
let cpaaScope: CommitGroup;
let closeFixture: (() => Promise<unknown>) | undefined;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "p5-q13-producer-"));
  const f = await q13FixtureAt(dir);
  const store = f.s.campaign.store;
  vacant = seedBase(store, store.head(), f.vacant);
  await f.withScope();
  cpaaScope = store.committedGroup(colPublication(981).intent_id)!;
  closeFixture = () => f.s.campaign.close();
}, 120_000);

afterAll(async () => {
  await closeFixture?.();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

const pairOn = (core: ReturnType<typeof p5CoreAt>) => {
  const s = coreStore(core);
  return { ...s, producer: new P5Q13Producer(s.store, p5FixtureInput()) };
};

describe("[controls] the rule and the two publications", () => {
  it("the P5 rule is a distinct registered alternate of exactly the two kinds, never a native rule", () => {
    expect(isP5Q13OriginalPopulationRule(P5_Q13_ORIGINAL_POPULATION_RULE)).toBe(true);
    expect(isP5Q13OriginalPopulationRule(INITIAL_COMPLETION_WORKFORCE_SCOPE_RULE)).toBe(false);
    expect(SCOPE_PUBLICATION.group_id).not.toBe(REPRESENTATION_PUBLICATION.group_id);
    expect(SCOPE_PUBLICATION.intent_id).not.toBe(REPRESENTATION_PUBLICATION.intent_id);
  });

  it("the groups are exact single writes at version 0, in the kinds' own owner and facet, under the P5 rule", () => {
    const base = rebased(vacant, P5_FIXTURE_CAMPAIGN_ID);
    const view = { campaign_id: base.campaign_id, facts: base.facts };
    const scope = buildQ13ScopeGroup(view, p5FixtureInput());
    expect(scope.verdict).toBe("GROUP");
    if (scope.verdict !== "GROUP") return;
    expect(scope.group.writes).toHaveLength(1);
    expect(scope.group.writes[0]!.expected_version).toBe(0);
    expect(scope.group.writes[0]!.key).toBe(SCOPE_KEY);
    expect(scope.group.owner).toBe("population");
    expect(scope.group.facet).toBe("population_workforce_scope");
    expect(canonicalEqual(scope.group.rule, P5_Q13_ORIGINAL_POPULATION_RULE)).toBe(true);
    expect(scope.group.reads.filter((r) => r.key === TEMPORAL_STATE_KEY)).toHaveLength(1);
    expect(scope.group.reads.some((r) => r.key === REQUIRED_LEDGER_KEY)).toBe(true);
    // the representation has no scope yet to follow: nothing is written
    const rep = buildQ13RepresentationGroup(view, p5FixtureInput());
    expect(rep.verdict).toBe("NO_WRITE");
  });
});

describe("F11a — the disposable fixture pair commits, replays and re-verifies (labelled noncanonical)", () => {
  it("scope then representation commit through the real core and admission, live", async () => {
    const core = p5CoreAt(vacant);
    const { producer, entries } = pairOn(core);
    const first = await producer.establishScope();
    expect(first.verdict).toBe("COMMITTED");
    const scope = core.state.facts.get(SCOPE_KEY)!;
    expect(scope.version).toBe(1);
    expect(scope.provenance.group_id).toBe(SCOPE_PUBLICATION.group_id);
    expect(canonicalEqual(scope.provenance.rule, P5_Q13_ORIGINAL_POPULATION_RULE)).toBe(true);
    expect(PopulationWorkforceScopeSchema.safeParse(scope.value).success).toBe(true);
    const second = await producer.determineRepresentation();
    expect(second.verdict).toBe("COMMITTED");
    const rep = core.state.facts.get(REP_KEY)!;
    expect(rep.version).toBe(1);
    expect(rep.provenance.group_id).toBe(REPRESENTATION_PUBLICATION.group_id);
    const parsed = PopulationPcRepresentationSchema.parse(rep.value);
    expect(parsed.status).toBe(PC_REPRESENTATION_OUTSIDE);
    // the same canonical instant: both values carry the one clock reading
    expect(
      canonicalEqual(
        parsed.determined_at,
        PopulationWorkforceScopeSchema.parse(scope.value).determined_at,
      ),
    ).toBe(true);
    expect(entries()).toHaveLength(2);
  });

  it("a strict historical replay of the two entries (a fresh core, the same admission) accepts both, at their own prestates", async () => {
    const core = p5CoreAt(vacant);
    const { producer, entries } = pairOn(core);
    await producer.establishScope();
    await producer.determineRepresentation();
    const cold = p5CoreAt(vacant);
    for (const entry of entries()) {
      const replayed = cold.replay(entry as any);
      expect(replayed.ok, JSON.stringify(replayed)).toBe(true);
    }
    expect(cold.state.facts.get(REP_KEY)?.version).toBe(1);
  });

  it("a replay under an admission that lacks the verifier refuses the first P5 entry (no generic fallback)", async () => {
    const core = p5CoreAt(vacant);
    const { producer, entries } = pairOn(core);
    await producer.establishScope();
    const [entry] = entries();
    const wrongBase = rebased(vacant, P5_FIXTURE_CAMPAIGN_ID);
    for (const admission of [undefined, fixtureCanonicalAdmission, canonicalAdmission]) {
      const cold = coreAt(wrongBase, admission);
      const r = cold.replay(entry as any);
      expect(r.ok).toBe(false);
    }
  });
});

describe("F7 — retries, withheld determinations and what never qualifies", () => {
  it("an exact retry is reconciled by identity: nothing is written again", async () => {
    const core = p5CoreAt(vacant);
    const { producer } = pairOn(core);
    await producer.establishScope();
    const revision = core.state.revision;
    const again = await producer.establishScope();
    expect(again.verdict).toBe("RECONCILED");
    // retrieving an already-earned receipt claims nothing about the present cut
    expect(again).toMatchObject({
      claim: "EARNED_RECEIPT_RETRIEVAL_ONLY",
      current_qualification: "NOT_CLAIMED",
    });
    await producer.determineRepresentation();
    const rev2 = core.state.revision;
    const again2 = await producer.determineRepresentation();
    expect(again2.verdict).toBe("RECONCILED");
    expect(core.state.revision).toBe(rev2);
    expect(rev2).toBe(revision + 1);
  });

  it("a store that exposes no exact canonical state is refused: the producer never scans the journal or lists facts to build a cut, and writes nothing", async () => {
    const core = p5CoreAt(vacant);
    const { store } = coreStore(core);
    const committed: unknown[] = [];
    const blind = {
      ...(store as unknown as Record<string, unknown>),
      canonicalState: undefined,
      commit: async (group: unknown) => {
        committed.push(group);
        throw new Error("nothing may be written without an exact state");
      },
      listFacts: () => {
        throw new Error("the producer must not list facts");
      },
    } as unknown as typeof store;
    const producer = new P5Q13Producer(blind, p5FixtureInput());
    const scope = await producer.establishScope();
    expect(scope).toMatchObject({ verdict: "REFUSED", code: "STATE_UNAVAILABLE" });
    // the determination follows THIS request's earned scope: with no store state and no scope it is refused too, and writes nothing
    const rep = await producer.determineRepresentation();
    expect(rep.verdict).toBe("REFUSED");
    expect(committed).toEqual([]);
  });

  it("the representation cannot be written first, and an occupied scope slot yields no new first write", async () => {
    const core = p5CoreAt(vacant);
    const { producer } = pairOn(core);
    const early = await producer.determineRepresentation();
    expect(early).toMatchObject({ verdict: "REFUSED", code: "ORIGINAL_SCOPE_ABSENT" });
    expect(core.state.facts.has(REP_KEY)).toBe(false);
    // a scope that was NOT this producer's (CPAA) cannot be adopted as the first write
    const cpaa = rebased(vacant, P5_FIXTURE_CAMPAIGN_ID);
    const withCpaa = coreAt(cpaa, fixtureP5Q13Admission(p5FixtureBinding()));
    const foreign = withCpaa.prepare({ ...cpaaScope, campaign_id: P5_FIXTURE_CAMPAIGN_ID });
    expect(foreign.ok).toBe(false);
    if (!foreign.ok)
      expect((foreign.error.details as any)?.reason).toBe("P5_PROTECTED_SLOT_FOREIGN_WRITE");
  });

  it("a counted PC breaches the exact bounds: the scope is withheld and nothing is written", async () => {
    const base = rebased(vacant, P5_FIXTURE_CAMPAIGN_ID);
    const facts = new Map(base.facts);
    const ledger = structuredClone(facts.get(REQUIRED_LEDGER_KEY)!) as any;
    ledger.value.units = [...ledger.value.units, unit(PC, FIXTURE_LOCUS_ID)].sort(
      (a: any, b: any) => (a.unit_id < b.unit_id ? -1 : 1),
    );
    ledger.value.count = { semantics: "EXACT", count: ledger.value.units.length };
    facts.set(REQUIRED_LEDGER_KEY, ledger);
    const result = buildQ13ScopeGroup({ campaign_id: base.campaign_id, facts }, p5FixtureInput());
    expect(result.verdict).toBe("NO_WRITE");
    if (result.verdict === "NO_WRITE") expect(result.refusals.length).toBeGreaterThan(0);
  });

  it("a late retry at a later canonical instant is refused: the original cut is the only cut that completes", async () => {
    const synthetic = new Set([clockIds(1).group_id]);
    const base = rebased(vacant, P5_FIXTURE_CAMPAIGN_ID);
    const core = coreAt(
      base,
      withSyntheticGroups(fixtureP5Q13Admission(p5FixtureBinding()), synthetic),
    );
    const { store } = coreStore(core);
    const producer = new P5Q13Producer(store, p5FixtureInput());
    expect((await producer.establishScope()).verdict).toBe("COMMITTED");
    // the canonical clock moves on before the determination is made
    const clock = core.state.facts.get(TEMPORAL_STATE_KEY)!;
    const value = structuredClone(clock.value) as any;
    value.canonical_time = { ...value.canonical_time, value: value.canonical_time.value + 1 };
    value.continuation = null;
    commitInto(
      core,
      oneWriteGroup(
        core.state,
        "temporal_state",
        TEMPORAL_STATE_KEY,
        value,
        clock.version,
        [TEMPORAL_STATE_KEY],
        clockIds(1),
      ),
    );
    const late = await producer.determineRepresentation();
    expect(late.verdict === "REFUSED" || late.verdict === "NO_WRITE").toBe(true);
    expect(core.state.facts.has(REP_KEY)).toBe(false);
  });

  it("a tampered second group (a changed value, or another group identity) is refused by the original-derivation judge", async () => {
    const core = p5CoreAt(vacant);
    const { producer } = pairOn(core);
    await producer.establishScope();
    const built = buildQ13RepresentationGroup(
      { campaign_id: core.state.campaign_id, facts: core.state.facts },
      p5FixtureInput(),
    );
    expect(built.verdict).toBe("GROUP");
    if (built.verdict !== "GROUP") return;
    const changed = structuredClone(built.group) as any;
    changed.writes[0].value.status = "UNKNOWN";
    expect(core.prepare(changed).ok).toBe(false);
    const renamed = {
      ...structuredClone(built.group),
      group_id: "p5-q13-another-group",
      intent_id: "p5-q13-another-intent",
    };
    const refused = core.prepare(renamed);
    expect(refused.ok).toBe(false);
    const extra = structuredClone(built.group) as any;
    extra.reads = extra.reads.slice(1);
    expect(core.prepare(extra).ok).toBe(false);
    // and the exact group still commits
    expect(core.prepare(built.group).ok).toBe(true);
  });
});

describe("F5 / F6 — the perimeter: foreign writes, unqualified campaigns, absent admissions, extensions", () => {
  const foreignOnSlot = (campaign: string, rule: CommitGroup["rule"]): CommitGroup => ({
    ...cpaaScope,
    campaign_id: campaign,
    group_id: "p5-test-foreign-scope",
    intent_id: "p5-test-foreign-scope-intent",
    rule,
  });

  it("F5: CPAA or OPTION_A_V9 (or any other) citation on a protected slot is refused from the start of an adopted-shape campaign", () => {
    for (const rule of [cpaaScope.rule, INITIAL_COMPLETION_WORKFORCE_SCOPE_RULE]) {
      const core = p5CoreAt(vacant);
      const r = core.prepare(foreignOnSlot(P5_FIXTURE_CAMPAIGN_ID, rule));
      expect(r.ok).toBe(false);
      if (!r.ok) expect((r.error.details as any).reason).toBe("P5_PROTECTED_SLOT_FOREIGN_WRITE");
    }
  });

  it("F5: the refusal precedes an extension-wrapped admission (a foreign group owned by an extension owner cannot step round it)", () => {
    const fixture = fixtureP5Q13Admission(p5FixtureBinding());
    const bindings = storeBindings(
      { owners: new Map([["synthetic-ext-owner", new Set(["synthetic-ext-facet"])]]) },
      fixture,
    );
    expect(bindings.ok).toBe(true);
    if (!bindings.ok) return;
    expect(p5Q13VerifierOf(bindings.value.admission)).toBeDefined();
    const core = coreAt(rebased(vacant, P5_FIXTURE_CAMPAIGN_ID), bindings.value.admission);
    const mixed: CommitGroup = {
      ...foreignOnSlot(P5_FIXTURE_CAMPAIGN_ID, cpaaScope.rule),
      owner: "synthetic-ext-owner",
      facet: "synthetic-ext-facet",
      writes: cpaaScope.writes.map((w) => ({
        ...w,
        owner: "synthetic-ext-owner",
        facet: "synthetic-ext-facet",
      })),
    };
    const r = core.prepare(mixed);
    expect(r.ok).toBe(false);
    if (!r.ok) expect((r.error.details as any).reason).toBe("P5_PROTECTED_SLOT_FOREIGN_WRITE");
  });

  it("F6: the P5 citation outside a qualifying campaign refuses, with a fixture admission, the production admission, or none at all", () => {
    const base = vacant;
    const built = buildQ13ScopeGroup(
      { campaign_id: base.campaign_id, facts: base.facts },
      p5FixtureInput(),
    );
    expect(built.verdict).toBe("GROUP");
    if (built.verdict !== "GROUP") return;
    for (const admission of [undefined, fixtureCanonicalAdmission, canonicalAdmission]) {
      const core = coreAt(base, admission);
      const r = core.prepare(built.group);
      expect(r.ok).toBe(false);
      if (!r.ok)
        expect((r.error.details as any).reason).toBe("P5_RULE_OUTSIDE_QUALIFYING_CAMPAIGN");
    }
  });

  it("a P5-bound campaign with no verifier, or another campaign's, admits NOTHING: no generic fallback", () => {
    const bound = rebased(vacant, P5_FIXTURE_CAMPAIGN_ID);
    const other = rebased(vacant, `${P5_FIXTURE_CAMPAIGN_PREFIX}another-opening`);
    const ordinary = oneWriteGroup(
      bound,
      "temporal_state",
      TEMPORAL_STATE_KEY,
      bound.facts.get(TEMPORAL_STATE_KEY)!.value,
      1,
      [TEMPORAL_STATE_KEY],
      clockIds(9),
    ) as CommitGroup;
    for (const admission of [
      undefined,
      fixtureCanonicalAdmission,
      canonicalAdmission,
      fixtureP5Q13Admission(p5FixtureBinding({}, `${P5_FIXTURE_CAMPAIGN_PREFIX}another-opening`)),
    ]) {
      const r = coreAt(bound, admission).prepare({
        ...ordinary,
        campaign_id: P5_FIXTURE_CAMPAIGN_ID,
      });
      expect(r.ok).toBe(false);
      if (!r.ok) expect((r.error.details as any).reason).toBe("P5_CAMPAIGN_VERIFIER_MISSING");
    }
    // the reverse: another campaign's own verifier does not qualify this one
    const r = coreAt(other, fixtureP5Q13Admission(p5FixtureBinding())).prepare({
      ...ordinary,
      campaign_id: other.campaign_id,
    });
    expect(r.ok).toBe(false);
  });

  it("A1 residual: an always-allow judge, changed slots or an extra origin/id offered at issuance change NOTHING — the issued verifier judges exactly as the real one, refusing a tampered original group and a write to an injected slot", () => {
    const binding = p5FixtureBinding();
    const base = rebased(vacant, binding.campaign_id);
    const core = p5CoreAt(vacant, binding);
    const exact = buildQ13ScopeGroup(
      { campaign_id: core.state.campaign_id, facts: core.state.facts },
      p5FixtureInput(binding),
    );
    expect(exact.verdict).toBe("GROUP");
    if (exact.verdict !== "GROUP") return;
    const alwaysAllow = () => null;
    const injected = (issueP5Q13Verifier as any)(binding, {
      judge: alwaysAllow,
      scope_key: "population/injected/scope",
      representation_key: "population/injected/representation",
      origin: "ADOPTED_ROW",
      campaign_id: "p5-opening:workshop-opening-p5-glassbell-v1:" + "9".repeat(64),
    });
    const real = issueP5Q13Verifier(binding);
    expect(injected.scope_key).toBe(SCOPE_KEY);
    expect(injected.representation_key).toBe(REP_KEY);
    expect(injected.origin).toBe("FIXTURE_NONCANONICAL");
    expect(injected.campaign_id).toBe(binding.campaign_id);
    const tampered = structuredClone(exact.group) as any;
    tampered.writes[0].value = { ...tampered.writes[0].value, tampered: true };
    const retargeted = structuredClone(exact.group) as any;
    retargeted.writes[0].key = "population/injected/scope";
    const foreign = { ...structuredClone(exact.group), rule: cpaaScope.rule } as CommitGroup;
    const judge = (verifier: unknown, group: CommitGroup) => {
      const r = p5PerimeterViolation(
        group,
        core.state,
        withP5Q13Verifier({}, verifier as any),
        () => base.history as any,
      );
      return r === null ? null : [(r.details as any).reason, r.code];
    };
    for (const [label, group] of [
      ["exact", exact.group],
      ["tampered", tampered],
      ["retargeted to the injected slot", retargeted],
      ["foreign rule on the real slot", foreign],
    ] as const)
      expect(judge(injected, group), label).toEqual(judge(real, group));
    // and the discriminators really discriminate: the real judge refuses the tampered and the retargeted group, and the foreign one
    expect(judge(real, tampered)).not.toBeNull();
    expect(judge(real, retargeted)).not.toBeNull();
    expect(judge(real, foreign)?.[0]).toBe("P5_PROTECTED_SLOT_FOREIGN_WRITE");
    // the injected slot is no protected slot of this verifier: a P5-rule write there is outside the two protected slots
    expect(judge(injected, retargeted)?.[0]).toBe("P5_RULE_OUTSIDE_PROTECTED_SLOTS");
  });

  it("A1 final: the judge is a FIXED internal import — in a fresh module graph, whichever module loads first (registry, core, admission, perimeter, judge, producer, kernel), the perimeter judges the exact, a tampered, a retargeted and a foreign-rule group exactly as the live graph does, and no installer exists on any of them", async () => {
    const binding = p5FixtureBinding();
    const core = p5CoreAt(vacant, binding);
    const base = rebased(vacant, binding.campaign_id);
    const exact = buildQ13ScopeGroup(
      { campaign_id: core.state.campaign_id, facts: core.state.facts },
      p5FixtureInput(binding),
    );
    expect(exact.verdict).toBe("GROUP");
    if (exact.verdict !== "GROUP") return;
    const tampered = structuredClone(exact.group) as any;
    tampered.writes[0].value = { ...tampered.writes[0].value, tampered: true };
    const retargeted = structuredClone(exact.group) as any;
    retargeted.writes[0].key = "population/injected/scope";
    const foreign = { ...structuredClone(exact.group), rule: cpaaScope.rule } as CommitGroup;
    const groups = [
      ["exact", exact.group],
      ["tampered", tampered],
      ["retargeted", retargeted],
      ["foreign rule", foreign],
    ] as const;
    const verdict = (
      perimeter: typeof import("../../packages/engine/src/commit/p5-perimeter.ts"),
      group: CommitGroup,
    ) => {
      const r = perimeter.p5PerimeterViolation(
        group,
        core.state,
        perimeter.withP5Q13Verifier({}, perimeter.issueP5Q13Verifier(binding)),
        () => base.history as any,
      );
      return r === null ? null : [(r.details as any).reason, r.code];
    };
    const live = groups.map(([, g]) =>
      verdict({ p5PerimeterViolation, withP5Q13Verifier, issueP5Q13Verifier } as any, g),
    );
    expect(live[0]).toBeNull(); // the exact original is admitted by the real judge
    expect(live[1]).not.toBeNull(); // and the discriminators discriminate
    expect(live[2]).not.toBeNull();
    expect(live[3]?.[0]).toBe("P5_PROTECTED_SLOT_FOREIGN_WRITE");
    const E = "../../packages/engine/src/";
    const paths = {
      registry: E + "owners/registry.ts",
      core: E + "commit/campaign-core.ts",
      admission: E + "owners/admission.ts",
      perimeter: E + "commit/p5-perimeter.ts",
      judge: E + "owners/p5-q13-admission.ts",
      producer: E + "owners/p5-q13-producer.ts",
      kernel: E + "population/p5-q13-accounting.ts",
    } as const;
    try {
      for (const first of Object.keys(paths) as (keyof typeof paths)[]) {
        vi.resetModules();
        const loaded: Record<string, Record<string, unknown>> = {};
        for (const name of [first, ...(Object.keys(paths) as (keyof typeof paths)[])])
          loaded[name] = await import(/* @vite-ignore */ paths[name]);
        const fresh =
          loaded.perimeter as unknown as typeof import("../../packages/engine/src/commit/p5-perimeter.ts");
        groups.forEach(([label, group], i) =>
          expect(verdict(fresh, group), `${first}-first: ${label}`).toEqual(live[i]),
        );
        for (const [name, mod] of Object.entries(loaded))
          expect(
            Object.keys(mod).filter((k) =>
              /install|replace|register(?:Judge)?|setJudge|judgeState/i.test(k),
            ),
            `${first}-first: ${name} exports no installer`,
          ).toEqual([]);
        expect(
          Object.keys(loaded.perimeter!).filter((k) => /judge/i.test(k)),
          first,
        ).toEqual([]);
      }
    } finally {
      vi.resetModules();
    }
  });

  it("the production composition cannot be given a fixture identity, nor the fixture one an adopted identity", () => {
    expect(() => fixtureP5Q13Admission(p5FixtureBinding({}, "p5-opening:x"))).toThrow();
  });
});

describe("F8 — the identity is additive: every non-P5 composition keeps its own", () => {
  it("the P5 checkpoint and history identities extend the fixture identities and nothing else carries them", () => {
    const p5 = fixtureP5Q13Admission(p5FixtureBinding());
    // the history identity is the fixture's own with the P5 segment appended; the checkpoint identity embeds it, so nothing earned
    // under another composition is trusted here (and the reverse)
    expect(p5.checkpointVerifierId).toContain(p5.historyVerificationId!);
    expect(p5.checkpointVerifierId).toContain("+P5-Q13-ORIGINAL-POPULATION-CHECKPOINT-V1");
    expect(p5.checkpointVerifierId).not.toBe(fixtureCanonicalAdmission.checkpointVerifierId);
    expect(p5.historyVerificationId).not.toBe(fixtureCanonicalAdmission.historyVerificationId);
    expect(
      p5.historyVerificationId!.startsWith(fixtureCanonicalAdmission.historyVerificationId!),
    ).toBe(true);
    for (const a of [canonicalAdmission, fixtureCanonicalAdmission]) {
      expect(a.checkpointVerifierId).not.toContain("P5-Q13");
      expect(a.historyVerificationId).not.toContain("P5-Q13");
      expect(p5Q13VerifierOf(a)).toBeUndefined();
    }
    // a different binding is a different identity
    const other = fixtureP5Q13Admission(p5FixtureBinding({ profile_sha256: "1".repeat(64) }));
    expect(other.checkpointVerifierId).not.toBe(p5.checkpointVerifierId);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// A2 — the ORIGINAL CUT and the RETRY: exact request, exact pins, and no completion over a changed opening.
// ---------------------------------------------------------------------------------------------------------------------------------

/** the exact evidence of a test core, addressed by identity only (what a reseeded core can still reach) */
const evidenceOf = (core: CampaignCore) => ({
  committedGroup: (i: string) => core.lookupGroup(i),
  committedGroupById: (i: string) => core.lookupGroupById(i),
  lookupReceipt: (i: string) => core.lookupReceipt(i),
});

/** a core whose prestate is `core`'s with `change` applied to a copy of its facts; every earlier group stays addressable */
function reseeded(core: CampaignCore, change: (facts: Map<string, any>) => void) {
  const facts = new Map(core.state.facts) as Map<string, any>;
  change(facts);
  const base = seedBase(
    evidenceOf(core),
    {
      campaign_id: core.state.campaign_id,
      revision: core.state.revision,
      journal_head_sha256: core.headSha256,
    },
    facts,
  );
  return coreAt(base, fixtureP5Q13Admission(p5FixtureBinding()));
}

const phaseFact = () => plainFact(p5FixtureInput().later_phase_keys[0]!, "world_state");

async function afterScope() {
  const core = p5CoreAt(vacant);
  const pair = pairOn(core);
  expect((await pair.producer.establishScope()).verdict).toBe("COMMITTED");
  return { core, ...pair };
}

describe("A2 — the exact request: a retry is reconciled only against its own original publication", () => {
  it("every identity derives from the exact request: a changed declaration, profile digest, premises, phase set, campaign or origin is another request", () => {
    const base = p5FixtureInput();
    const ids = (input: typeof base, campaign = P5_FIXTURE_CAMPAIGN_ID) =>
      [
        q13Publication("scope", campaign, input),
        q13Publication("representation", campaign, input),
      ].flatMap((p) => [p.group_id, p.intent_id, p.request_fingerprint]);
    const same = ids(base);
    expect(ids({ ...base })).toEqual(same);
    for (const other of [
      { ...base, declaration: OTHER_DECLARATION },
      { ...base, profile_sha256: "2".repeat(64) },
      { ...base, later_phase_keys: base.later_phase_keys.slice(1) },
      { ...base, premises: { ...base.premises, bounded_unit_ids: ["another-unit"] } },
      { ...base, origin: "ADOPTED" as const },
    ])
      expect(ids(other).some((id, i) => id === same[i])).toBe(false);
    expect(
      ids(base, `${P5_FIXTURE_CAMPAIGN_PREFIX}another-opening`).some((id, i) => id === same[i]),
    ).toBe(false);
  });

  it("a retry with a CHANGED input (another declaration) is not reconciled with the earned scope: it is another request and writes nothing", async () => {
    const { core } = await afterScope();
    const other = new P5Q13Producer(
      coreStore(core).store,
      p5FixtureInput(p5FixtureBinding({ declaration: OTHER_DECLARATION })),
    );
    const retried = await other.establishScope();
    expect(retried.verdict).not.toBe("RECONCILED");
    expect(retried.verdict).not.toBe("COMMITTED");
    expect(core.state.facts.get(SCOPE_KEY)?.version).toBe(1);
    // and its own group, handed to the original request's admission, is refused (the judge rebuilds the exact request's group)
    const blank = p5CoreAt(vacant);
    const foreign = buildQ13ScopeGroup(
      { campaign_id: blank.state.campaign_id, facts: blank.state.facts },
      p5FixtureInput(p5FixtureBinding({ declaration: OTHER_DECLARATION })),
    );
    expect(foreign.verdict).toBe("GROUP");
    if (foreign.verdict === "GROUP") expect(blank.prepare(foreign.group).ok).toBe(false);
  });

  it("an unrelated or nonoriginal group that merely shares the identities is never reconciled", async () => {
    const { core } = await afterScope();
    const pub = SCOPE_PUBLICATION;
    const original = core.lookupGroup(pub.intent_id)!;
    const receipt = core.lookupReceipt(pub.intent_id)!;
    const variants: Record<string, { group: CommitGroup; receipt: typeof receipt }> = {};
    const add = (name: string, group: CommitGroup, keepReceipt = false) => {
      variants[name] = {
        group,
        receipt: keepReceipt ? receipt : { ...receipt, group_sha256: groupSha256(group) },
      };
    };
    add("a different rule", { ...original, rule: cpaaScope.rule });
    add("another statement", {
      ...original,
      writes: [
        {
          ...original.writes[0]!,
          value: {
            ...(original.writes[0]!.value as any),
            scope: { statement: OTHER_DECLARATION.statement },
          },
        },
      ],
    });
    add("a missing operative pin", {
      ...original,
      reads: original.reads.filter((r) => r.key !== CUSTODY_KEY),
    });
    add("a later phase not pinned vacant", {
      ...original,
      reads: original.reads.map((r) =>
        r.key === p5FixtureInput().later_phase_keys[0] ? { ...r, version: 1 } : r,
      ),
    });
    add("another campaign", { ...original, campaign_id: "fixture:p5-q13:elsewhere" });
    add("a different slot", {
      ...original,
      writes: [{ ...original.writes[0]!, key: REP_KEY }],
    });
    add("a receipt that is not the group's", { ...original, cause: "another-cause" }, true);
    for (const [name, v] of Object.entries(variants)) {
      const { store } = coreStore(core);
      const lying = {
        ...(store as unknown as Record<string, unknown>),
        lookupReceipt: (id: string) => (id === pub.intent_id ? v.receipt : null),
        committedGroup: (id: string) => (id === pub.intent_id ? v.group : null),
      } as unknown as typeof store;
      const out = await new P5Q13Producer(lying, p5FixtureInput()).establishScope();
      expect(out, name).toMatchObject({ verdict: "REFUSED", code: "LINEAGE_NOT_ORIGINAL" });
    }
    // while the genuine pair is retrieved, as the earned receipt only
    expect((await pairOn(core).producer.establishScope()).verdict).toBe("RECONCILED");
  });
});

describe("A2 — the original cut is the only cut that completes: nothing completes over a changed opening", () => {
  it("a custody (or binding) rewrite between the two writes, even to an EQUAL value, refuses the determination and keeps the earned scope", async () => {
    const synthetic = new Set([clockIds(2).group_id]);
    const core = coreAt(
      rebased(vacant, P5_FIXTURE_CAMPAIGN_ID),
      withSyntheticGroups(fixtureP5Q13Admission(p5FixtureBinding()), synthetic),
    );
    const { store } = coreStore(core);
    const producer = new P5Q13Producer(store, p5FixtureInput());
    expect((await producer.establishScope()).verdict).toBe("COMMITTED");
    const custody = core.state.facts.get(CUSTODY_KEY)!;
    // the custody value is rewritten to exactly the value it had: equal value, new version
    commitInto(
      core,
      oneWriteGroup(
        core.state,
        "world_pc_locus_custody",
        CUSTODY_KEY,
        structuredClone(custody.value),
        custody.version,
        [CUSTODY_KEY],
        clockIds(2),
      ),
    );
    expect(core.state.facts.get(CUSTODY_KEY)!.version).toBe(custody.version + 1);
    const out = await producer.determineRepresentation();
    expect(out).toMatchObject({ verdict: "REFUSED", code: "ORIGINAL_CUT_CHANGED" });
    expect(core.state.facts.has(REP_KEY)).toBe(false);
    // the judge refuses the same group independently of the producer (a hand-submitted completion is refused too)
    const built = buildQ13RepresentationGroup(
      { campaign_id: core.state.campaign_id, facts: core.state.facts },
      p5FixtureInput(),
    );
    expect(built.verdict).toBe("GROUP");
    if (built.verdict === "GROUP") {
      const refused = core.prepare(built.group);
      expect(refused.ok).toBe(false);
      if (!refused.ok)
        expect((refused.error.details as any).reason).toBe("P5_ORIGINAL_DERIVATION_REFUSED");
      expect(
        q13OriginalPinsUnchanged(
          core.lookupGroup(SCOPE_PUBLICATION.intent_id)!,
          built.group,
          p5FixtureInput(),
        ),
      ).toContain(CUSTODY_KEY);
    }
    // the earned scope is durable and unchanged
    expect(core.state.facts.get(SCOPE_KEY)?.version).toBe(1);
    expect(core.lookupReceipt(SCOPE_PUBLICATION.intent_id)).not.toBeNull();
  });

  it("a later phase present at the cut (release, reservation, acceptance, possession, occupancy, OPEN) refuses BOTH writes, whatever else is equal", async () => {
    // before the first write
    const base = rebased(vacant, P5_FIXTURE_CAMPAIGN_ID);
    const early = new Map(base.facts) as Map<string, any>;
    early.set(phaseFact().key, phaseFact());
    const first = buildQ13ScopeGroup(
      { campaign_id: base.campaign_id, facts: early },
      p5FixtureInput(),
    );
    expect(first.verdict).toBe("GROUP");
    if (first.verdict === "GROUP") {
      const r = coreAt(
        { ...base, facts: early },
        fixtureP5Q13Admission(p5FixtureBinding()),
      ).prepare(first.group);
      expect(r.ok).toBe(false);
      if (!r.ok) expect((r.error.details as any).keys).toContain(phaseFact().key);
    }
    // after the first write, at the same canonical instant
    const { core } = await afterScope();
    const advanced = reseeded(core, (facts) => facts.set(phaseFact().key, phaseFact()));
    const second = buildQ13RepresentationGroup(
      { campaign_id: advanced.state.campaign_id, facts: advanced.state.facts },
      p5FixtureInput(),
    );
    expect(second.verdict).toBe("GROUP");
    if (second.verdict === "GROUP") {
      const r = advanced.prepare(second.group);
      expect(r.ok).toBe(false);
      if (!r.ok) expect((r.error.details as any).keys).toContain(phaseFact().key);
      // the producer, too, writes nothing over it
      const out = await new P5Q13Producer(
        coreStore(advanced).store,
        p5FixtureInput(),
      ).determineRepresentation();
      expect(out.verdict).toBe("REFUSED");
      expect(advanced.state.facts.has(REP_KEY)).toBe(false);
    }
  });

  it("a partial prefix replayed where the original phase is absent (the opening already advanced) is refused, and a replay at the original cut is accepted", async () => {
    const { core, entries } = await afterScope();
    const [entry] = entries();
    const base = rebased(vacant, P5_FIXTURE_CAMPAIGN_ID);
    const advanced = new Map(base.facts) as Map<string, any>;
    advanced.set(phaseFact().key, phaseFact());
    const cold = coreAt({ ...base, facts: advanced }, fixtureP5Q13Admission(p5FixtureBinding()));
    expect(cold.replay(entry as any).ok).toBe(false);
    expect(coreAt(base, fixtureP5Q13Admission(p5FixtureBinding())).replay(entry as any).ok).toBe(
      true,
    );
    expect(core.state.facts.get(SCOPE_KEY)?.version).toBe(1);
  });

  it("the representation completes only over the original scope: a scope of another request, or none, refuses it", async () => {
    const { core } = await afterScope();
    // the same state, but the stored scope is another (CPAA) group: the evidence does not address THIS request's first write
    const foreignScope = reseeded(core, (facts) => {
      const stored = structuredClone(facts.get(SCOPE_KEY)!);
      stored.provenance.group_id = cpaaScope.group_id;
      facts.set(SCOPE_KEY, stored);
    });
    const built = buildQ13RepresentationGroup(
      { campaign_id: foreignScope.state.campaign_id, facts: foreignScope.state.facts },
      p5FixtureInput(),
    );
    if (built.verdict === "GROUP") expect(foreignScope.prepare(built.group).ok).toBe(false);
  });
});

describe("A2 — INCLUDED is a labelled noncanonical observation that never qualifies; UNKNOWN writes nothing", () => {
  it("a PC counted after the scope yields NO write (observed-status witness: UNAVAILABLE, the branch is not reached), and no INCLUDED fact can be committed", async () => {
    const { core } = await afterScope();
    const counted = reseeded(core, (facts) => {
      const edited = editFact(facts as any, REQUIRED_LEDGER_KEY, (f: any) => {
        f.value.units = [...f.value.units, unit(PC, FIXTURE_LOCUS_ID)].sort((a: any, b: any) =>
          a.unit_id < b.unit_id ? -1 : 1,
        );
        f.value.count = { semantics: "EXACT", count: f.value.units.length };
        f.version += 1;
      });
      for (const [k, v] of edited) facts.set(k, v);
    });
    const built = buildQ13RepresentationGroup(
      { campaign_id: counted.state.campaign_id, facts: counted.state.facts },
      p5FixtureInput(),
    );
    expect(built.verdict).toBe("NO_WRITE");
    if (built.verdict === "NO_WRITE") {
      expect(built.refusals.length).toBeGreaterThan(0);
      // The observed-status witness is UNAVAILABLE here: a counted PC withholds the scope, so the derivation refuses before any
      // representation status is observed and the producer's labelled noncanonical branch is NOT reached. This test therefore asserts no
      // noncanonical status path; it records the absence (and so would notice if the branch ever became reachable and needed its own witness).
      expect(built.noncanonical_observation).toBeUndefined();
    }
    const out = await new P5Q13Producer(
      coreStore(counted).store,
      p5FixtureInput(),
    ).determineRepresentation();
    expect(out.verdict).toBe("NO_WRITE");
    expect(counted.state.facts.has(REP_KEY)).toBe(false);
    // the one place the producer names INCLUDED is the labelled, never-qualifying observation: there is no canonical INCLUDED writer
    const producerSource = readFileSync(
      join(import.meta.dirname, "../../packages/engine/src/owners/p5-q13-producer.ts"),
      "utf8",
    );
    expect(producerSource.match(/PC_REPRESENTATION_INCLUDED/gu)).toHaveLength(2); // the import and the one observation branch
    expect(producerSource).toMatch(/variant:\s+observed === PC_REPRESENTATION_INCLUDED/u);
    expect(producerSource).toContain("qualifies: false as const");
    // an INCLUDED determination handed to the core as a canonical write is refused (no canonical INCLUDED writer exists)
    const honest = buildQ13RepresentationGroup(
      { campaign_id: core.state.campaign_id, facts: core.state.facts },
      p5FixtureInput(),
    );
    expect(honest.verdict).toBe("GROUP");
    if (honest.verdict === "GROUP") {
      const included = structuredClone(honest.group) as any;
      included.writes[0].value.status = PC_REPRESENTATION_INCLUDED;
      expect(core.prepare(included).ok).toBe(false);
    }
  });
});

describe("the census cost of an original publication (honest accounting)", () => {
  it("each derivation makes ONE full enumeration of the cut's facts (O(facts), per judged group, live and per replayed entry) and examines in depth only the Population carriers", () => {
    const base = rebased(vacant, P5_FIXTURE_CAMPAIGN_ID);
    const scope = buildQ13ScopeGroup(
      { campaign_id: base.campaign_id, facts: base.facts },
      p5FixtureInput(),
    );
    expect(scope.verdict).toBe("GROUP");
    if (scope.verdict !== "GROUP") return;
    // not "no scan": the kernel enumerates every fact of the view once; nothing beyond the view (no journal, no history) is enumerated
    expect(scope.work.full_scans).toBe(1);
    expect(scope.work.facts_enumerated).toBe(base.facts.size);
    // only the Population candidates are parsed against their kind and envelope
    const population = [...base.facts.values()].filter((f) => f.owner === "population").length;
    expect(scope.work.population_candidates).toBeGreaterThanOrEqual(population);
    expect(scope.work.population_candidates).toBeLessThan(scope.work.facts_enumerated);
    expect(scope.work.schema_parses).toBeLessThanOrEqual(scope.work.population_candidates);
    expect(scope.work.envelope_parses).toBeLessThanOrEqual(scope.work.population_candidates);
  });
});
