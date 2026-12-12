// P5 Package A — the ACTUAL COST of an original Q13 publication, counted (not asserted from a header), MECHANISM ONLY.
//
// BLUE's second re-review (A4 residual) asked that the cost claim distinguish one S3 derivation, one judge and the complete operation, and
// that the actual calls for scope and representation — replay and wrappers included — be counted. This file counts them: the two S3
// derivations (`deriveQ13Scope`, `deriveQ13Representation`) and the S5 lineage predicate are wrapped by a counting pass-through (the real
// function runs unchanged, over the real fixture composition), and every figure below is what a real run observed. Nothing here optimises
// anything; a change of any count is a change of cost and must be read and re-pinned, not hidden. Wording and numbers in the modules'
// headers and the PR description are the ones pinned here. A labelled, disposable, NONCANONICAL fixture composition; no adoption, no key.
/* eslint-disable @typescript-eslint/no-explicit-any -- the tests read raw groups, entries and counters */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  carryP5Q13Verifier,
  issueP5Q13Verifier,
} from "../../packages/engine/src/commit/p5-perimeter.ts";
import { judgeP5Q13Publication } from "../../packages/engine/src/owners/p5-q13-admission.ts";
import { storeBindings } from "../../packages/engine/src/owners/extension.ts";
import { fixtureP5Q13Admission } from "../../packages/engine/src/owners/admission.ts";
import {
  P5Q13Producer,
  buildQ13RepresentationGroup,
  buildQ13ScopeGroup,
} from "../../packages/engine/src/owners/p5-q13-producer.ts";
import { q13FixtureAt, seedBase, type SeedBase } from "../support/p5-s5-lineage-fixture.ts";
import {
  P5_FIXTURE_CAMPAIGN_ID,
  coreAt,
  coreStore,
  p5CoreAt,
  p5FixtureBinding,
  p5FixtureInput,
  rebased,
} from "../support/p5-q13-producer-fixture.ts";

// an exact retry is reconciled by identity against the store's own committed group: no derivation, no judge, no scan (observed)
const RETRY: { scope: Counted; representation: Counted } = {
  scope: { scope: 0, representation: 0, lineage: 0, scans: 0 },
  representation: { scope: 0, representation: 0, lineage: 0, scans: 0 },
};

const counts = vi.hoisted(() => ({ scope: 0, representation: 0, lineage: 0, scans: 0 }));

vi.mock("../../packages/engine/src/population/p5-q13-accounting.ts", async (original) => {
  const actual =
    await original<typeof import("../../packages/engine/src/population/p5-q13-accounting.ts")>();
  return {
    ...actual,
    deriveQ13Scope: (...args: Parameters<typeof actual.deriveQ13Scope>) => {
      counts.scope += 1;
      const r = actual.deriveQ13Scope(...args);
      counts.scans += r.work.full_scans;
      return r;
    },
    deriveQ13Representation: (...args: Parameters<typeof actual.deriveQ13Representation>) => {
      counts.representation += 1;
      const r = actual.deriveQ13Representation(...args);
      counts.scans += r.work.full_scans;
      return r;
    },
  };
});
vi.mock("../../packages/engine/src/owners/p5-receipt-lineage.ts", async (original) => {
  const actual =
    await original<typeof import("../../packages/engine/src/owners/p5-receipt-lineage.ts")>();
  return {
    ...actual,
    checkQ13ReceiptLineage: (...args: Parameters<typeof actual.checkQ13ReceiptLineage>) => {
      counts.lineage += 1;
      return actual.checkQ13ReceiptLineage(...args);
    },
  };
});

const measure = async <T>(run: () => T | Promise<T>) => {
  const before = { ...counts };
  const value = await run();
  return {
    value,
    scope: counts.scope - before.scope,
    representation: counts.representation - before.representation,
    lineage: counts.lineage - before.lineage,
    scans: counts.scans - before.scans,
  };
};
const only = (m: { scope: number; representation: number; lineage: number; scans: number }) => ({
  scope: m.scope,
  representation: m.representation,
  lineage: m.lineage,
  scans: m.scans,
});

let dir: string;
let vacant: SeedBase;
let closeFixture: (() => Promise<unknown>) | undefined;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "p5-q13-cost-"));
  const f = await q13FixtureAt(dir);
  const store = f.s.campaign.store;
  vacant = seedBase(store, store.head(), f.vacant);
  closeFixture = () => f.s.campaign.close();
}, 120_000);

afterAll(async () => {
  await closeFixture?.();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

/** the counts of one measured step, as plain numbers */
type Counted = { scope: number; representation: number; lineage: number; scans: number };

describe("the actual count of S3 derivations: per derivation, per judge, per validation, per complete operation (observed, not estimated)", () => {
  const base = () => rebased(vacant, P5_FIXTURE_CAMPAIGN_ID);
  const scopeGroup = (facts: ReadonlyMap<string, any>, campaign = P5_FIXTURE_CAMPAIGN_ID) => {
    const built = buildQ13ScopeGroup({ campaign_id: campaign, facts }, p5FixtureInput());
    if (built.verdict !== "GROUP") throw new Error("no scope group");
    return built.group;
  };

  it("one S3 derivation is ONE full enumeration of the cut's facts: a scope or a representation build counts exactly one derivation and one scan", async () => {
    const b = base();
    const s = only(
      await measure(() =>
        buildQ13ScopeGroup({ campaign_id: b.campaign_id, facts: b.facts }, p5FixtureInput()),
      ),
    );
    expect(s).toEqual({ scope: 1, representation: 0, lineage: 0, scans: 1 });
    // the representation derivation is counted on a state whose scope exists (after the first write; see the operation test below)
    const core = p5CoreAt(vacant);
    const store = coreStore(core);
    await new P5Q13Producer(store.store, p5FixtureInput()).establishScope();
    const r = only(
      await measure(() =>
        buildQ13RepresentationGroup(
          { campaign_id: core.state.campaign_id, facts: core.state.facts },
          p5FixtureInput(),
        ),
      ),
    );
    expect(r).toEqual({ scope: 0, representation: 1, lineage: 0, scans: 1 });
  });

  it("one JUDGE call: a scope write is one derivation; a representation write is two derivations (S6's own, then the builder's) and one S5 call, reached only through S6", async () => {
    const binding = p5FixtureBinding();
    const verifier = issueP5Q13Verifier(binding);
    const core = p5CoreAt(vacant);
    const b = base();
    const scope = scopeGroup(core.state.facts);
    const judgedScope = only(
      await measure(() =>
        judgeP5Q13Publication(verifier.binding, scope, core.state, b.history as any),
      ),
    );
    expect(judgedScope).toEqual({ scope: 1, representation: 0, lineage: 0, scans: 1 });
    // commit the scope, then judge the representation write ONCE at that prestate, over the very history the core hands its admission
    // (captured from a real validation, so the judge reads real addressed evidence and not a stand-in)
    let capturedState: any;
    let capturedHistory: any;
    const spy = (admission: any): any =>
      carryP5Q13Verifier(admission, {
        ...(admission.initializeView ? { initializeView: admission.initializeView } : {}),
        ...(admission.committedView ? { committedView: admission.committedView } : {}),
        ...(admission.historyVerificationId
          ? { historyVerificationId: admission.historyVerificationId }
          : {}),
        ...(admission.checkpointVerifierId
          ? { checkpointVerifierId: admission.checkpointVerifierId }
          : {}),
        check: (g: any, st: any, h: any) => {
          capturedState = st;
          capturedHistory = h;
          return admission.check(g, st, h);
        },
        verifyHistorical: (g: any, st: any, h: any, r: any) =>
          admission.verifyHistorical?.(g, st, h, r) ?? null,
      });
    const live = coreAt(base(), spy(fixtureP5Q13Admission(binding)));
    const s = coreStore(live);
    await new P5Q13Producer(s.store, p5FixtureInput()).establishScope();
    const built = buildQ13RepresentationGroup(
      { campaign_id: live.state.campaign_id, facts: live.state.facts },
      p5FixtureInput(),
    );
    if (built.verdict !== "GROUP") throw new Error("no representation group");
    expect(live.prepare(built.group).ok).toBe(true);
    expect(capturedHistory).toBeDefined();
    const judgedRepresentation = only(
      await measure(() =>
        judgeP5Q13Publication(verifier.binding, built.group, capturedState, capturedHistory),
      ),
    );
    expect(judgedRepresentation).toEqual({ scope: 0, representation: 2, lineage: 1, scans: 2 });
  });

  it("one VALIDATION of a group runs the perimeter twice (the commit core's, and the admission's own seam): a scope costs 2 derivations, a representation 4 and two S5 calls — live and replayed alike", async () => {
    const core = p5CoreAt(vacant);
    const group = scopeGroup(core.state.facts);
    const validatedScope = only(await measure(() => core.prepare(group)));
    expect(validatedScope).toEqual({ scope: 2, representation: 0, lineage: 0, scans: 2 });
    const live = p5CoreAt(vacant);
    const s = coreStore(live);
    const producer = new P5Q13Producer(s.store, p5FixtureInput());
    await producer.establishScope();
    const built = buildQ13RepresentationGroup(
      { campaign_id: live.state.campaign_id, facts: live.state.facts },
      p5FixtureInput(),
    );
    if (built.verdict !== "GROUP") throw new Error("no representation group");
    const validatedRepresentation = only(await measure(() => live.prepare(built.group)));
    expect(validatedRepresentation).toEqual({ scope: 0, representation: 4, lineage: 2, scans: 4 });
    // a strict replay of the two committed entries at a cold core costs the same per entry
    await producer.determineRepresentation();
    const entries = s.entries() as any[];
    const cold = p5CoreAt(vacant);
    const replayedScope = only(await measure(() => cold.replay(entries[0])));
    const replayedRepresentation = only(await measure(() => cold.replay(entries[1])));
    expect(replayedScope).toEqual({ scope: 2, representation: 0, lineage: 0, scans: 2 });
    expect(replayedRepresentation).toEqual({ scope: 0, representation: 4, lineage: 2, scans: 4 });
  });

  it("the COMPLETE live operation (the producer's own build plus the commit's validation): scope 3 derivations, representation 5 and two S5 calls; an exact retry and an extension wrapper are counted too", async () => {
    const run = async (admissionOf?: () => any) => {
      const core = admissionOf
        ? coreAt(rebased(vacant, P5_FIXTURE_CAMPAIGN_ID), admissionOf())
        : p5CoreAt(vacant);
      const s = coreStore(core);
      const producer = new P5Q13Producer(s.store, p5FixtureInput());
      const scope = only(await measure(() => producer.establishScope()));
      const representation = only(await measure(() => producer.determineRepresentation()));
      const retryScope = only(await measure(() => producer.establishScope()));
      const retryRepresentation = only(await measure(() => producer.determineRepresentation()));
      return { scope, representation, retryScope, retryRepresentation };
    };
    const plain = await run();
    expect(plain.scope).toEqual({ scope: 3, representation: 0, lineage: 0, scans: 3 });
    expect(plain.representation).toEqual({ scope: 0, representation: 5, lineage: 2, scans: 5 });
    // every derivation is exactly one scan: the scans are the derivations, nothing hidden
    for (const c of Object.values(plain) as Counted[])
      expect(c.scans).toBe(c.scope + c.representation);
    // a wrapper (the extension composition that carries the verifier) adds NOTHING: the same counts
    const wrapped = await run(() => {
      const bindings = storeBindings(
        { owners: new Map([["synthetic-ext-owner", new Set(["synthetic-ext-facet"])]]) },
        fixtureP5Q13Admission(p5FixtureBinding()),
      );
      if (!bindings.ok) throw new Error("no wrapper");
      return bindings.value.admission;
    });
    expect(wrapped).toEqual(plain);
    // the observed cost of an exact retry (nothing is written again): recorded, so a change is read
    expect(plain.retryScope).toEqual(RETRY.scope);
    expect(plain.retryRepresentation).toEqual(RETRY.representation);
  });
});
