/* eslint-disable @typescript-eslint/no-explicit-any -- tests read and edit raw facts, and wrap the store's receipt lookup */
// WAIT-4B.2f (#128) — `verifyMsIntegrity` reads the last Completion-chain receipt ONCE per pass, not once per retained fact. T1 MECHANISM ONLY: no live GM wait, AI GM, named client, retained storage or provider; H-07 is UNRUN.
//
// WHAT CHANGED (packages/engine/src/ms-setup/integrity.ts, one loop): `revision(f) < revision(last)` looked the receipt of `last` up again for EVERY fact of the campaign. `last` is a const and the pass is synchronous
// with no write or cut transition, so that receipt is loop-invariant. It is now read lazily, once, AFTER the first `revision(f)` (the original evaluation order), and `revision(f)` is still read for EVERY fact.
// NOTHING ELSE changed: not the predicate, not its order, not any other lookup, not the missing-receipt sentinel (-1), not what a throwing lookup does.
//
// WHAT THIS FILE PROVES, against the VERBATIM BASE. The expectations below were captured from the exact base verifier (9304cf5, blob 15812bbe) run on the very same stores through the very same recording view: a 67-case
// differential (genuine v1/v2 chains, five tampered origins, rogue / late / at-last / just-before / missing-receipt SEALED facts, a missing receipt and a shifted receipt for EVERY fact, a throwing lookup for EVERY fact, and a
// real lane-rig open with extension and Workshop provenance) found identical violations, identical thrown errors and a candidate lookup sequence equal to the base's with only the loop-redundant `last` reads removed.
// That differential needs the base source beside the candidate, so only its captured facts are kept here, as literals; a later change that alters them must say so.
//
// WHY THERE IS NO KIND-FIRST REORDERING (the brief's conditional second step is REJECTED on evidence, not merely not taken): testing the kind before the receipt would stop reading the receipt of every fact that is not a
// registered SEALED kind. On the real lane-rig open, EIGHT retained facts (named-actor, GIP, health and Workshop world-state) have their provenance receipt read by NO verifier but this loop: the canonical verifier skips
// extension-owner facts before its receipt lookup and its Workshop branch continues before it, and their keys are outside the canonical registry. Unique-range counts do not see that elision (another fact in the same journal
// entry is read elsewhere), which is why the per-intent census below, not a range count, is the guard.
import { describe, expect, it } from "vitest";
import {
  CanonicalCampaign,
  factKind,
  resolveKey,
  verifyMsIntegrity,
  type CampaignStore,
} from "@immortalis/engine";
import {
  FACET_TEMPORAL_COORDINATION,
  OWNER_TEMPORAL_KERNEL,
  TEMPORAL_ORIGIN_KEY,
  type OwnerFact,
} from "@immortalis/contracts";
import { governing, syntheticOrigin } from "../support/clock-origin.ts";
import { msHarness } from "../support/ms-setup.ts";
import { laneRig } from "../support/wait-4b1-lane-rig.ts";
import { copyDir as tempCopy } from "../support/tmp.ts";

const kindOf = (key: string) => resolveKey(key)?.kind.id;
const flip = (x: string) => (x[0] === "0" ? "1" : "0") + x.slice(1);
const SEALED_PREFIX =
  "unexpected create-only fact in the historical MS setup prefix: temporal/origin";

interface Edit {
  facts?: (all: OwnerFact[]) => OwnerFact[];
  groups?: Record<string, any>;
  receipts?: Record<string, { revision: number } | null>;
  checked?: readonly string[];
  throwFor?: string;
}
/** a view over the real store that RECORDS every receipt lookup (in order) and can add/edit one fact, group or receipt, or make one lookup throw. Every other fact, receipt and group is the real one. */
function recorded(store: any, edit: Edit = {}) {
  const log: string[] = [];
  const view = new Proxy(store, {
    get(target, prop) {
      if (prop === "listFacts")
        return () => (edit.facts ? edit.facts(target.listFacts()) : target.listFacts());
      if (prop === "committedGroup")
        return (i: string) => edit.groups?.[i] ?? target.committedGroup(i);
      if (prop === "committedGroupById")
        return (id: string) =>
          Object.values(edit.groups ?? {}).find((g: any) => g.group_id === id) ??
          target.committedGroupById(id);
      if (prop === "lookupReceipt")
        return (i: string) => {
          log.push(i);
          if (edit.throwFor === i) throw new Error(`LOOKUP-FAILED:${i}`);
          return edit.receipts && i in edit.receipts ? edit.receipts[i] : target.lookupReceipt(i);
        };
      if (prop === "ruleCheckedGroupIds")
        return () => new Set([...target.ruleCheckedGroupIds(), ...(edit.checked ?? [])]);
      const x = target[prop];
      return typeof x === "function" ? x.bind(target) : x;
    },
  }) as CampaignStore;
  return { view, log };
}
function run(store: any, edit?: Edit) {
  const r = recorded(store, edit);
  try {
    return { violations: verifyMsIntegrity(r.view), error: null as string | null, log: r.log };
  } catch (e) {
    return { violations: null, error: (e as Error).message, log: r.log };
  }
}
const messages = (v: readonly { message: string }[] | null) => (v ?? []).map((x) => x.message);
const intentsOf = (store: any, edit?: Edit) =>
  (edit?.facts ? edit.facts(store.listFacts()) : (store.listFacts() as OwnerFact[])).map(
    (f) => f.provenance.intent_id,
  );

/**
 * Where the per-fact loop sits in a lookup log: the index at which `[i0, L, i1, i2, ..., i(n-1)]` begins, with the last receipt `L` read ONCE (after the first fact's own, the original order). -1 if it is absent.
 * The base's loop was `[i0, L, i1, L, i2, L, ...]`; that alternating shape is what must not recur.
 */
function collapsedLoopAt(log: readonly string[], intents: readonly string[], last: string) {
  const want = [intents[0]!, last, ...intents.slice(1)];
  outer: for (let p = 0; p + want.length <= log.length; p++) {
    for (let i = 0; i < want.length; i++) if (log[p + i] !== want[i]) continue outer;
    return p;
  }
  return -1;
}
/** the base's alternating re-read of `last` between consecutive facts, anywhere in the log */
const alternatingRereads = (log: readonly string[], intents: readonly string[], last: string) => {
  let n = 0;
  for (let i = 2; i + 1 < intents.length; i++)
    for (let p = 0; p + 3 < log.length; p++)
      if (
        log[p] === intents[i - 1] &&
        log[p + 1] === last &&
        log[p + 2] === intents[i] &&
        log[p + 3] === last
      )
        n++;
  return n;
};

async function lawfulV2() {
  const h = await msHarness({ v2: {} });
  expect(h.setup).toMatchObject({ status: "COMPLETED" });
  expect(await h.actorService.advance()).toEqual({ status: "COMPLETED" });
  return h;
}
async function lawfulV1() {
  const h = await msHarness();
  expect(await h.actorService.advance()).toEqual({ status: "COMPLETED" });
  return h;
}
const presenceOf = (store: any) =>
  (store.listFacts() as OwnerFact[]).find((f) => kindOf(f.key) === "actor_physical_presence")!;

// receipt-lookup totals of the EXACT BASE verifier on these two lawful chains (captured from the verbatim base): 19 and 18 facts
const BASE_LOOKUPS = { v2: { facts: 19, lookups: 115 }, v1: { facts: 18, lookups: 113 } } as const;

describe("WAIT-4B.2f: the last receipt is read once per pass; every fact's own receipt is still read, in the original order", () => {
  it.each([
    ["v2", lawfulV2],
    ["v1", lawfulV1],
  ] as const)(
    "the genuine %s MS chain: no violation, the loop reads [first fact, last, every other fact] once, and exactly (facts - 1) fewer receipt lookups than the base",
    async (name, make) => {
      const h = await make();
      const store = h.store as any;
      const intents = intentsOf(store);
      const last = presenceOf(store).provenance.intent_id;
      const r = run(store);
      expect(r.error).toBeNull();
      expect(r.violations).toEqual([]);
      expect(intents, `${name}: the genuine chain the base counts were captured on`).toHaveLength(
        BASE_LOOKUPS[name].facts,
      );
      const at = collapsedLoopAt(r.log, intents, last);
      expect(
        at,
        `${name}: the loop reads the first fact, then last, then every other fact`,
      ).toBeGreaterThanOrEqual(0);
      expect(
        alternatingRereads(r.log, intents, last),
        `${name}: no re-read of last between facts`,
      ).toBe(0);
      // the last receipt is read twice inside the loop: once hoisted, once as that fact's OWN revision(f)
      expect(
        r.log.slice(at, at + intents.length + 1).filter((i) => i === last),
        `${name}: last inside the loop`,
      ).toHaveLength(2);
      // every retained fact's own provenance receipt is looked up
      for (const i of intents) expect(r.log, `${name}: ${i}`).toContain(i);
      expect(r.log.length, `${name}: the base's lookups less one per fact but the first`).toBe(
        BASE_LOOKUPS[name].lookups - (BASE_LOOKUPS[name].facts - 1),
      );
      await h.campaign.close();
    },
    120_000,
  );

  it("the outcomes the base gave are the outcomes given: a rogue SEALED fact before the last is flagged, one at or after it is not, a missing receipt keeps its sentinel, every tampered origin is flagged", async () => {
    const h = await lawfulV2();
    const store = h.store as any;
    const last = presenceOf(store);
    const lastIntent = last.provenance.intent_id;
    const lastRev = store.lookupReceipt(lastIntent).revision;
    const origin = store.getFact(TEMPORAL_ORIGIN_KEY)!;
    const realGroup = store.committedGroup(origin.provenance.intent_id)!;
    const campaign = store.head().campaign_id;
    const stray = (rev: number | null): Edit => {
      const f: OwnerFact = {
        key: TEMPORAL_ORIGIN_KEY,
        version: 1,
        owner: OWNER_TEMPORAL_KERNEL,
        facet: FACET_TEMPORAL_COORDINATION,
        value: syntheticOrigin(campaign) as never,
        unit: null,
        basis: "original-message-captured-starting-chronology",
        secrecy: "engine-internal",
        provenance: {
          group_id: "stray:g",
          intent_id: "stray:i",
          cause: "stray:c",
          rule: factKind("temporal_origin").rule,
        },
      };
      return {
        facts: (a) => [...a, f],
        groups: {
          "stray:i": {
            campaign_id: campaign,
            group_id: "stray:g",
            intent_id: "stray:i",
            owner: OWNER_TEMPORAL_KERNEL,
            facet: FACET_TEMPORAL_COORDINATION,
            cause: "stray:c",
            rule: factKind("temporal_origin").rule,
            authority: { role: "role.archivist", permission: "permission.canon.write" },
            reads: [],
            depends_on: [],
            writes: [],
          },
        },
        receipts: { "stray:i": rev === null ? null : { revision: rev } },
        checked: ["stray:g"],
      };
    };
    // SEALED-late / at-last pass, just-before / pre-last / missing receipt (-1) are flagged: the base's verdicts, exactly
    const verdicts: [string, Edit, string[]][] = [
      ["stray SEALED origin at revision 1", stray(1), [SEALED_PREFIX]],
      ["stray SEALED origin one before last", stray(lastRev - 1), [SEALED_PREFIX]],
      ["stray SEALED origin at last's own revision", stray(lastRev), []],
      ["stray SEALED origin late (after last)", stray(lastRev + 5), []],
      ["stray SEALED origin with no receipt (sentinel -1)", stray(null), [SEALED_PREFIX]],
    ];
    for (const [label, edit, expected] of verdicts) {
      const r = run(store, edit);
      expect(r.error, label).toBeNull();
      expect(messages(r.violations), label).toEqual(expected);
      // a flagged fact is reported against `last`'s key, exactly as before
      for (const v of r.violations ?? []) expect(v.key, label).toBe(last.key);
    }
    // the missing LAST receipt (sentinel -1): the base's five source-order verdicts, in the base's order
    expect(messages(run(store, { receipts: { [lastIntent]: null } }).violations)).toEqual([
      "unverified source order: world/world-fixture-1/profile",
      "unverified source order: world/world-fixture-1/locus/locus-fixture-1",
      `unverified source order: world-state/actor/${last.key.split("/")[2]}/setup-placement`,
      "unverified source order: world/world-fixture-1/setup-closure",
      "unverified source order: temporal/state",
    ]);
    // a SEALED fact moved past last, and every fact's receipt missing in turn, never turn a lawful chain into a flagged one except where the base did
    const v = origin.value as any;
    const tampered = (over: Partial<OwnerFact>): Edit => ({
      facts: (a) => a.map((f) => (f.key === TEMPORAL_ORIGIN_KEY ? { ...f, ...over } : f)),
    });
    for (const [label, edit] of [
      [
        "an origin value the Input and Completion do not imply",
        tampered({
          value: {
            ...v,
            chronology: { ...v.chronology, capture_hash: flip(v.chronology.capture_hash) },
          },
        }),
      ],
      [
        "an origin whose group is not one the presence depends on",
        {
          groups: { [origin.provenance.intent_id]: { ...realGroup, group_id: "elsewhere:g" } },
          checked: ["elsewhere:g"],
        },
      ],
      [
        "an origin whose group is a third write",
        {
          groups: {
            [origin.provenance.intent_id]: {
              ...realGroup,
              writes: [
                ...realGroup.writes,
                { ...realGroup.writes[0]!, key: "temporal/boundary-index" },
              ],
            },
          },
        },
      ],
      [
        "an origin whose group cites the kernel rule",
        {
          groups: {
            [origin.provenance.intent_id]: { ...realGroup, rule: factKind("temporal_state").rule },
          },
        },
      ],
      ["an origin that is not at version one", tampered({ version: 2 })],
    ] as [string, Edit][]) {
      expect(messages(run(store, edit).violations), label).toEqual([SEALED_PREFIX]);
    }
    expect(governing(h).input.chronology.format_version).toBe(2);
    await h.campaign.close();
  }, 120_000);

  it("a lookup that throws surfaces from the SAME lookup as before, for every fact: the log up to it is the lawful run's log up to its first read, the loop's order unchanged", async () => {
    const h = await lawfulV2();
    const store = h.store as any;
    const full = run(store);
    expect(full.error).toBeNull();
    const intents = intentsOf(store);
    let inLoop = 0;
    for (const intent of new Set(intents)) {
      const r = run(store, { throwFor: intent });
      expect(r.error, intent).toBe(`LOOKUP-FAILED:${intent}`);
      // the pass stopped at the first read of that intent, having read exactly what the lawful pass read before it
      expect(r.log, intent).toEqual(full.log.slice(0, full.log.indexOf(intent) + 1));
      if (
        full.log.indexOf(intent) >=
        collapsedLoopAt(full.log, intents, presenceOf(store).provenance.intent_id)
      )
        inLoop++;
    }
    expect(inLoop, "some thrown lookups are inside the per-fact loop").toBeGreaterThan(0);
    await h.campaign.close();
  }, 120_000);

  it("a missing receipt (sentinel -1) or a receipt shifted past the last, for EACH fact in turn, gives exactly the violation count the base gave (captured per kind from the verbatim base)", async () => {
    const h = await lawfulV2();
    const store = h.store as any;
    const all = store.listFacts() as OwnerFact[];
    const lastRev = store.lookupReceipt(presenceOf(store).provenance.intent_id).revision;
    // violations the EXACT BASE reported for the lawful v2 chain with that one fact's receipt missing / moved to lastRev + 7, sorted per kind (a kind held by two facts lists both)
    const BASE = {
      missing: {
        named_actor_existence_basis: [8],
        referee_decision: [0],
        temporal_origin: [1],
        temporal_state: [1],
        actor_physical_presence: [5],
        actor_setup_placement: [6],
        world_locus: [6],
        initial_actor_setup_issue: [8],
        initial_actor_setup_response: [3],
        initial_setup_grant: [3],
        initial_setup_input: [10],
        initial_setup_response: [0, 1],
        initial_setup_invocation: [0, 0],
        initial_locality_completion: [7],
        world_profile: [7],
        world_setup_closure: [4],
        world_source_condition: [3],
      },
      shifted: {
        named_actor_existence_basis: [1],
        referee_decision: [0],
        temporal_origin: [1],
        temporal_state: [1],
        actor_physical_presence: [0],
        actor_setup_placement: [3],
        world_locus: [6],
        initial_actor_setup_issue: [2],
        initial_actor_setup_response: [1],
        initial_setup_grant: [3],
        initial_setup_input: [4],
        initial_setup_response: [0, 1],
        initial_setup_invocation: [0, 0],
        initial_locality_completion: [4],
        world_profile: [7],
        world_setup_closure: [2],
        world_source_condition: [3],
      },
    } as const;
    for (const [label, receipt] of [
      ["missing", () => null],
      ["shifted", () => ({ revision: lastRev + 7 })],
    ] as const) {
      const got: Record<string, number[]> = {};
      for (const f of all) {
        const intent = f.provenance.intent_id;
        const r = run(store, { receipts: { [intent]: receipt() } });
        expect(r.error, `${label} ${f.key}`).toBeNull();
        // the fact's OWN receipt is still read (it is the edited one): the verdict follows it
        expect(r.log, `${label} ${f.key}: still read`).toContain(intent);
        (got[kindOf(f.key) ?? "?"] ??= []).push((r.violations ?? []).length);
      }
      for (const k of Object.keys(got)) got[k]!.sort((x, y) => x - y);
      expect(got, label).toEqual(BASE[label]);
    }
    await h.campaign.close();
  }, 120_000);
});

describe("WAIT-4B.2f: on a real open with extension and Workshop provenance, EVERY retained fact's receipt is still read by this verifier, and some are read by no other (why there is no kind-first reordering)", () => {
  it("the per-intent census over the real verify(): all retained facts are read by verifyMsIntegrity; facts outside the canonical registry have no other reader", async () => {
    const r: any = await laneRig({ target: 900, pad: [128] });
    for (let k = 0; k < 2; k++) expect(((await r.advance()) as any).result.ok).toBe(true);
    await r.active.close();
    const dir = tempCopy(r.dir);
    const opened: any = await CanonicalCampaign.open(dir, {
      testkitFixtureAdmission: r.h.admission,
    });
    if (!opened.ok) throw new Error(JSON.stringify(opened.error));
    const store = opened.value.store as any;
    const facts = store.listFacts() as OwnerFact[];
    const seen: { phase: string; intent: string }[] = [];
    const real = store.lookupReceipt.bind(store);
    const keep = Error.stackTraceLimit;
    Error.stackTraceLimit = 60;
    store.lookupReceipt = (intent: string) => {
      const names = [
        ...(new Error().stack ?? "").matchAll(
          /at (?:async )?(?:new )?(?:Object\.|Generator\.)?([A-Za-z0-9_$#]+)/g,
        ),
      ].map((m) => m[1]!);
      seen.push({
        phase: names.find((n) => /^verify[A-Za-z]*Integrity$/.test(n)) ?? "other",
        intent,
      });
      return real(intent);
    };
    let violations: readonly unknown[];
    try {
      violations = opened.value.verify();
    } finally {
      store.lookupReceipt = real;
      Error.stackTraceLimit = keep;
    }
    try {
      expect(violations, "the ordinary open of a lawful rig verifies").toEqual([]);
      const readers = new Map<string, Set<string>>();
      for (const x of seen)
        (readers.get(x.intent) ?? readers.set(x.intent, new Set()).get(x.intent)!).add(x.phase);
      // 1. NO RETAINED FACT LOSES ITS READ: verifyMsIntegrity looks up every one's own receipt. A kind-first predicate fails exactly here.
      const notReadByMs = facts.filter(
        (f) => !readers.get(f.provenance.intent_id)?.has("verifyMsIntegrity"),
      );
      expect(
        notReadByMs.map((f) => f.key),
        "retained facts whose receipt verifyMsIntegrity did not read",
      ).toEqual([]);
      // 2. WHY kind-first is unsafe on this very open: facts whose ONLY reader is this loop, and which the canonical registry does not resolve (so a registered-SEALED test is false for them)
      const onlyMs = facts.filter((f) => {
        const s = readers.get(f.provenance.intent_id);
        return !!s && s.size === 1 && s.has("verifyMsIntegrity");
      });
      expect(
        onlyMs.length,
        "a fact whose receipt only this loop reads exists in a real open",
      ).toBeGreaterThan(0);
      for (const f of onlyMs)
        expect(resolveKey(f.key) ?? null, `${f.key}: outside the canonical registry`).toBeNull();
      // 3. ONE read of the last receipt: the number of lookups this verifier made is the facts plus the fixed chain work, not facts x 2
      const ms = seen.filter((x) => x.phase === "verifyMsIntegrity");
      const perIntent = new Map<string, number>();
      for (const x of ms) perIntent.set(x.intent, (perIntent.get(x.intent) ?? 0) + 1);
      const mostRead = Math.max(...perIntent.values());
      expect(mostRead, "no receipt is read once per fact any more").toBeLessThan(facts.length / 2);
      console.info(
        `WAIT-4B.2f CENSUS (lane rig, depth 128, two of five credited, T1 mechanism): ${JSON.stringify({ retainedFacts: facts.length, verifyMsIntegrityLookups: ms.length, mostReadReceiptCount: mostRead, factsReadByMs: facts.length - notReadByMs.length, factsWhoseOnlyReaderIsMs: onlyMs.length, onlyMsOwners: [...new Set(onlyMs.map((f) => f.owner))].sort(), phases: Object.fromEntries([...new Set(seen.map((x) => x.phase))].map((p) => [p, seen.filter((x) => x.phase === p).length])) })}`,
      );
    } finally {
      await opened.value.close();
      await r.close();
    }
  }, 300_000);
});
