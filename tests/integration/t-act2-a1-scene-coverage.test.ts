/* eslint-disable @typescript-eslint/no-explicit-any -- tests overlay and tamper with arbitrary committed fact values */
// T-ACT2-A1-R acceptance: a handed-over PC that has left (or is not stationary at) its origin is the ONE continuing PC, never also an
// ACTOR of the origin scene through the retained, consumed coupling. The coverage a scene closure records and re-derives is the
// owners' present coverage; the exclusion rests on the OPERATIVE handover authority (binding, consumed coupling and custody, each by
// exact pin), not on an identity match or on the retained custody record alone. Mechanism evidence (T1): scripted owners and the
// engine's own gateway, no genuine GM, client or retained campaign.
//
// A  the repair: the journey, the unrelated actor, the closure declared while away, the pre-custody window
// B  the authority: the predicate refuses on every missing, stale, foreign or malformed element and on every raw forgery the harness can
//    present; a legitimate world/locus advancement does not defeat it
// H  historical: a package frozen on the unchanged base (closure declared while away) opens, verifies clean, keeps its journal bytes
// D  consumers and cost: in-flight collection refuses movement as before; the coverage derivation reads a bounded number of facts
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  PLAYER_CHARACTER_BINDING_KEY,
  pcExistenceContractKey,
  worldActorCouplingKey,
  worldLocusKey,
  worldPcLocusCustodyKey,
  worldProfileKey,
  type OwnerFact,
} from "@immortalis/contracts";
import { ACTOR_OTHER, FIXTURE_CAMPAIGN, FIXTURE_LOCUS_ID, historyGroup } from "@immortalis/testkit";
import {
  GM_WAIT_CATALOGUE_CURRENT_SHA256,
  GM_WAIT_CATALOGUE_RETAINED_SHA256,
} from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  liveSceneCoverage,
  type ScanFacts,
} from "../../packages/engine/src/pc-collection/determinations.ts";
import { defaultHistoryIds } from "../support/actor.ts";
import * as col from "../support/pc-collection.ts";
import * as cust from "../support/pc-locus-custody.ts";
import * as ea from "../support/existing-actor.ts";
import * as mv from "../support/pc-movement.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

const W = col.W;
const PC = col.PC;
const DEST = mv.DEST_LOCUS_ID;
const BINDING = PLAYER_CHARACTER_BINDING_KEY;
const COUPLING = worldActorCouplingKey(PC);
const CUSTODY = worldPcLocusCustodyKey(PC);
const ELSEWHERE = "locus-elsewhere";

// ---------------------------------------------------------------------------------------------
// support
// ---------------------------------------------------------------------------------------------

const opened = new Set<{ campaign: { close(): Promise<unknown> } }>();
const track = <T extends { campaign: { close(): Promise<unknown> } }>(s: T): T => {
  opened.add(s);
  return s;
};
afterEach(async () => {
  for (const s of opened) await s.campaign.close().catch(() => undefined);
  opened.clear();
});

const sha256 = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");

/** A committed-fact view over a store: what the owners hold now. */
const viewOf = (store: {
  getFact(k: string): OwnerFact | undefined;
  listFacts(): readonly OwnerFact[];
}): ScanFacts => ({
  get: (k) => store.getFact(k),
  has: (k) => store.getFact(k) !== undefined,
  values: () => store.listFacts(),
});

type Edit = (fact: OwnerFact | undefined) => OwnerFact | undefined;

/**
 * A COHERENT overlay: `get`, `has` and `values` all present the edited fact (an edit that returns undefined removes it from all
 * three), so the scan that finds the coupled actors and the exact-key reads that prove the authority see one and the same state.
 */
const overlay = (base: ScanFacts, edits: Readonly<Record<string, Edit>>): ScanFacts => {
  const get = (k: string): OwnerFact | undefined =>
    k in edits ? edits[k]!(base.get(k)) : base.get(k);
  return {
    get,
    has: (k) => get(k) !== undefined,
    *values() {
      for (const f of base.values!()) {
        const shown = f.key in edits ? edits[f.key]!(f) : f;
        if (shown) yield shown;
      }
    },
  };
};
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const mutate =
  (fn: (value: any) => void): Edit =>
  (f) => {
    if (!f) return f;
    const next: any = clone(f);
    fn(next.value);
    return next;
  };
const bumpVersion: Edit = (f) => (f ? ({ ...f, version: f.version + 1 } as OwnerFact) : f);

const locality = (locusId: string) => ({
  world: { fact_key: worldProfileKey(W), entity_id: W },
  locus: { fact_key: worldLocusKey(W, locusId), entity_id: locusId },
});
const cover = (v: ScanFacts, locusId = FIXTURE_LOCUS_ID) => {
  const c = liveSceneCoverage(v, locality(locusId));
  return { actors: [...c.actors], pcs: [...c.pcs] };
};

/** commitment of record, request, Logistics commitment, dispatch and the PC's transfer registration: the PC is away, in transfer */
const depart = async (s: mv.PcMoveSeeded) => {
  await must(mv.commitMove(s, 1));
  await must(mv.requestMove(s, 2));
  await must(mv.logisticsCommit(s, 3));
  await must(mv.logisticsDispatch(s, 4));
  await mv.registerPcTransfer(s, 5);
};
/** the single leg delivered and retired: the PC is stationary at its destination */
const settle = async (s: mv.PcMoveSeeded) => {
  await depart(s);
  await must(mv.advanceToDelivery(s));
};

const declareAway = (s: col.CollectionSeeded, n: number) =>
  col.declareClosedSetting(s, { scope: false, n });
const closureOf = (s: col.CollectionSeeded) => s.collect.sceneClosure(W, FIXTURE_LOCUS_ID);
const isCurrent = (s: col.CollectionSeeded) => s.collect.sceneClosureIsCurrent(W, FIXTURE_LOCUS_ID);
const coveredOf = (s: col.CollectionSeeded) => {
  const c = closureOf(s)?.value.covered;
  return { actors: [...(c?.actors ?? [])], pcs: [...(c?.pcs ?? [])] };
};

/** A campaign whose PC is settled at its destination and which also holds an unrelated actor coupled at the origin. */
const settledWithOtherActor = async () => {
  const s = track(await col.collectionCampaign());
  await ea.establishActorBasis(s, 990, ACTOR_OTHER);
  expect((await ea.coupleActor(s, 990, ACTOR_OTHER)).ok).toBe(true);
  await settle(s);
  return s;
};

// ---------------------------------------------------------------------------------------------
// A. the repair
// ---------------------------------------------------------------------------------------------

describe("A. the continuing PC is never also an actor of the origin scene", () => {
  it("A1: the journey, stage by stage and across a cold reopen, never lists the PC as an origin actor", async () => {
    const dir = tmpDir();
    const s = track(await col.collectionCampaign({ dir }));
    const rows: Record<
      string,
      { origin: ReturnType<typeof cover>; dest: ReturnType<typeof cover> }
    > = {};
    const snap = (stage: string, store: mv.PcMoveSeeded["campaign"]["store"]) => {
      const v = viewOf(store);
      rows[stage] = { origin: cover(v), dest: cover(v, DEST) };
    };

    snap("S0 stationary", s.campaign.store);
    expect(isCurrent(s), "S0: the author's closure is current").toBe(true);

    await must(mv.commitMove(s, 1));
    snap("S1 commitment of record", s.campaign.store);
    // the stationary closure, declared while the PC stood at the origin, is STALE from the commitment of record (the PC is no longer a
    // stationary PC there): it stays stale, and nothing about the repair revives it
    expect(isCurrent(s), "S1: the origin closure is stale").toBe(false);

    await must(mv.requestMove(s, 2));
    await must(mv.logisticsCommit(s, 3));
    await must(mv.logisticsDispatch(s, 4));
    await mv.registerPcTransfer(s, 5);
    snap("S2 in transfer", s.campaign.store);
    expect(isCurrent(s)).toBe(false);

    await must(mv.advanceToDelivery(s));
    snap("S3 settled at destination", s.campaign.store);
    expect(isCurrent(s)).toBe(false);

    await s.campaign.close();
    const r = track(await col.reopenCollection(dir));
    snap("S4 cold reopen", r.campaign.store);
    expect(isCurrent(r), "S4: still stale after the reopen").toBe(false);
    expect(r.campaign.verify()).toEqual([]);

    // the ONE continuing PC: a PC at the origin only while it stands there, and never an actor of the origin at any stage
    expect(rows["S0 stationary"]!.origin).toEqual({ actors: [], pcs: [PC] });
    for (const stage of Object.keys(rows)) {
      expect(rows[stage]!.origin.actors, `${stage}: not an origin actor`).not.toContain(PC);
      expect(rows[stage]!.dest.actors, `${stage}: not a destination actor`).not.toContain(PC);
    }
    for (const stage of [
      "S1 commitment of record",
      "S2 in transfer",
      "S3 settled at destination",
      "S4 cold reopen",
    ])
      expect(rows[stage]!.origin, `${stage}: nowhere at the origin`).toEqual({
        actors: [],
        pcs: [],
      });
    // in flight neither stationary list holds the PC; settled, only the continuing PC is present at the destination
    expect(rows["S2 in transfer"]!.dest).toEqual({ actors: [], pcs: [] });
    for (const stage of ["S3 settled at destination", "S4 cold reopen"])
      expect(rows[stage]!.dest).toEqual({ actors: [], pcs: [PC] });
  });

  it("A2: a genuinely unrelated actor coupled at the origin is an actor at every stage and across a reopen", async () => {
    const dir = tmpDir();
    const s = track(await col.collectionCampaign({ dir }));
    await ea.establishActorBasis(s, 990, ACTOR_OTHER);
    expect((await ea.coupleActor(s, 990, ACTOR_OTHER)).ok).toBe(true);
    const seen: string[][] = [];
    const look = (store: mv.PcMoveSeeded["campaign"]["store"]) =>
      seen.push(cover(viewOf(store)).actors);
    look(s.campaign.store);
    await must(mv.commitMove(s, 1));
    look(s.campaign.store);
    await must(mv.requestMove(s, 2));
    await must(mv.logisticsCommit(s, 3));
    await must(mv.logisticsDispatch(s, 4));
    await mv.registerPcTransfer(s, 5);
    look(s.campaign.store);
    await must(mv.advanceToDelivery(s));
    look(s.campaign.store);
    await s.campaign.close();
    look(track(await col.reopenCollection(dir)).campaign.store);
    for (const actors of seen) expect(actors).toEqual([ACTOR_OTHER]);
  });

  it("A3: a closure declared at the origin while the PC is away records no actor, is current, and is replaceable by a version-2 declaration", async () => {
    const s = track(await col.collectionCampaign({ sceneClosure: false, workforceScope: false }));
    await settle(s);
    expect(s.campaign.pcCurrentLocus(PC)?.phase).toBe("DESTINATION_COMMITTED");
    await declareAway(s, 990);
    expect(coveredOf(s)).toEqual({ actors: [], pcs: [] });
    expect(closureOf(s)!.fact.version).toBe(1);
    expect(isCurrent(s)).toBe(true);
    // the first declaration's dependencies name no coupling of the continuing PC
    const first = s.campaign.store.committedGroup(col.colPublication(990).intent_id)!;
    expect([...first.reads.map((r) => r.key), ...first.depends_on]).not.toContain(COUPLING);

    await declareAway(s, 995);
    expect(closureOf(s)!.fact.version).toBe(2);
    expect(coveredOf(s)).toEqual({ actors: [], pcs: [] });
    expect(isCurrent(s)).toBe(true);
  });

  it("A4: between the handover binding and the custody record the PC stays listed (conservative); the custody record excludes it", async () => {
    const s = track(await cust.handedOverCampaign());
    const before = viewOf(s.campaign.store);
    expect(before.get(CUSTODY)).toBeUndefined();
    expect(cover(before)).toEqual({ actors: [PC], pcs: [] });
    await must(cust.establishCustody(s, 1));
    expect(cover(viewOf(s.campaign.store))).toEqual({ actors: [], pcs: [PC] });
  });
});

// ---------------------------------------------------------------------------------------------
// B. the operative handover authority
// ---------------------------------------------------------------------------------------------

describe("B. the exclusion rests on the operative handover authority, by exact pin", () => {
  /** Each case mutates the settled-destination facts; the PC must then stay listed at the locality its coupling states. */
  const cases: readonly [string, Record<string, Edit>, string?, boolean?][] = [
    ["B1 operative binding absent (custody retained)", { [BINDING]: () => undefined }],
    ["B2 custody record absent", { [CUSTODY]: () => undefined }],
    [
      "B3 binding names another identity",
      {
        [BINDING]: mutate((v) => {
          v.active_pc = { fact_key: pcExistenceContractKey(ACTOR_OTHER), entity_id: ACTOR_OTHER };
        }),
      },
    ],
    [
      "B4 binding transition is ACTIVATION",
      {
        [BINDING]: mutate((v) => {
          v.transition.type = "ACTIVATION";
        }),
      },
    ],
    [
      "B5 migration lacks the consumed coupling",
      {
        [BINDING]: mutate((v) => {
          v.intrinsic_authority_migration = v.intrinsic_authority_migration.filter(
            (m: any) => m.fact_key !== COUPLING,
          );
        }),
      },
    ],
    [
      "B6 migration names the coupling at a stale version",
      {
        [BINDING]: mutate((v) => {
          for (const m of v.intrinsic_authority_migration)
            if (m.fact_key === COUPLING) m.version += 1;
        }),
      },
    ],
    ["B7 coupling version advanced past the pins", { [COUPLING]: bumpVersion }],
    [
      "B8 coupling states another locus",
      {
        [COUPLING]: mutate((v) => {
          v.coupling.locus = { fact_key: worldLocusKey(W, ELSEWHERE), entity_id: ELSEWHERE };
        }),
      },
      ELSEWHERE,
    ],
    [
      "B9 custody pins a stale binding version",
      {
        [CUSTODY]: mutate((v) => {
          v.basis.pinned_versions.binding += 1;
        }),
      },
    ],
    [
      "B10 custody pins a stale coupling version",
      {
        [CUSTODY]: mutate((v) => {
          v.basis.pinned_versions.coupling += 1;
        }),
      },
    ],
    [
      "B11 custody is a well-formed original-activation record",
      {
        [CUSTODY]: mutate((v) => {
          const { pc, binding, world, locus } = v.basis.pinned_versions;
          v.basis = {
            established_from: "ACTIVATION",
            pinned_versions: { pc, binding, world, locus },
            qualified_by: {
              native: { fact_key: "referee/decision-native", version: 1 },
              physical: { fact_key: "referee/decision-physical", version: 1 },
            },
          };
        }),
      },
    ],
    [
      "B12 custody states another locus",
      {
        [CUSTODY]: mutate((v) => {
          v.stationary_locus.locus = {
            fact_key: worldLocusKey(W, ELSEWHERE),
            entity_id: ELSEWHERE,
          };
        }),
      },
    ],
    // owner, slot, reference, world and shape: the migration entry, the references and the records are each exact
    [
      "B13 migration entry names the wrong owner",
      {
        [BINDING]: mutate((v) => {
          for (const m of v.intrinsic_authority_migration)
            if (m.fact_key === COUPLING) m.owner = "population";
        }),
      },
    ],
    [
      "B14 binding's PC reference names the wrong slot",
      {
        [BINDING]: mutate((v) => {
          v.active_pc.fact_key = pcExistenceContractKey(ACTOR_OTHER);
        }),
      },
    ],
    [
      "B15 binding states another world than the coupling",
      {
        [BINDING]: mutate((v) => {
          v.coupling.world = {
            fact_key: worldProfileKey("world-elsewhere"),
            entity_id: "world-elsewhere",
          };
        }),
      },
    ],
    [
      "B16 binding states the locus under another slot",
      {
        [BINDING]: mutate((v) => {
          v.coupling.locus.fact_key = worldLocusKey(W, ELSEWHERE);
        }),
      },
    ],
    [
      "B20 binding, coupling and custody all state the locus under a foreign slot",
      {
        [BINDING]: mutate((v) => {
          v.coupling.locus.fact_key = worldLocusKey(W, ELSEWHERE);
        }),
        [COUPLING]: mutate((v) => {
          v.coupling.locus.fact_key = worldLocusKey(W, ELSEWHERE);
        }),
        [CUSTODY]: mutate((v) => {
          v.stationary_locus.locus.fact_key = worldLocusKey(W, ELSEWHERE);
        }),
      },
    ],
    [
      "B21 binding's transition pins a stale coupling version (migration intact)",
      {
        [BINDING]: mutate((v) => {
          v.transition.basis.pinned_versions.coupling += 1;
        }),
      },
    ],
    [
      "B22 migration entry has the right owner and version but names another fact",
      {
        [BINDING]: mutate((v) => {
          for (const m of v.intrinsic_authority_migration)
            if (m.fact_key === COUPLING) m.fact_key = worldActorCouplingKey(ACTOR_OTHER);
        }),
      },
    ],
    [
      "B17 custody names another PC",
      {
        [CUSTODY]: mutate((v) => {
          v.pc_id = ACTOR_OTHER;
        }),
      },
      FIXTURE_LOCUS_ID,
      // the scan reads a custody record as the PC it names: that identity is then a stationary PC here, whatever it also is elsewhere
      false,
    ],
    [
      "B18 custody record is malformed",
      {
        [CUSTODY]: mutate((v) => {
          delete v.custodian;
        }),
      },
    ],
    [
      "B19 binding record is malformed",
      {
        [BINDING]: mutate((v) => {
          v.writer = { role: "role.player", permission: "permission.none" };
        }),
      },
    ],
  ];

  it("B1-B22: the settled PC is listed as an actor of the locality its coupling states under every one, and an unrelated actor never leaves", async () => {
    const s = await settledWithOtherActor();
    const base = viewOf(s.campaign.store);
    // control: the unmutated settled facts exclude the PC from the origin (and keep the unrelated actor)
    expect(cover(base)).toEqual({ actors: [ACTOR_OTHER], pcs: [] });
    for (const [name, edits, at = FIXTURE_LOCUS_ID, keepsOther = true] of cases) {
      const view = overlay(base, edits);
      const here = cover(view, at);
      expect(here.actors, name).toContain(PC);
      // absence of positive proof lists the PC; it never hides a different actor or invents one
      if (at === FIXTURE_LOCUS_ID && keepsOther) expect(here.actors, name).toContain(ACTOR_OTHER);
    }
  });

  it("B-control: the same mutations at the pre-handover and in-transfer stages also keep the PC listed (the window is unchanged)", async () => {
    const s = track(await col.collectionCampaign());
    const view = viewOf(s.campaign.store);
    // S0: the PC is a stationary PC at the origin; with the binding gone it is still not an actor (it is a PC there)
    expect(cover(overlay(view, { [BINDING]: () => undefined }))).toEqual({ actors: [], pcs: [PC] });
    await depart(s);
    const away = viewOf(s.campaign.store);
    expect(cover(away)).toEqual({ actors: [], pcs: [] });
    for (const [name, edits, at = FIXTURE_LOCUS_ID] of cases)
      expect(cover(overlay(away, edits), at).actors, `in transfer: ${name}`).toContain(PC);
  });

  it("B-slot: a coupling record that claims another identity is judged as that identity, which no operative binding names: it is listed, never hidden", async () => {
    const s = await settledWithOtherActor();
    const base = viewOf(s.campaign.store);
    // the PC's coupling slot now states the unrelated actor's identity and the genuine unrelated coupling is gone: the scan finds that
    // identity at the origin, and the binding names the PC, not it
    const view = overlay(base, {
      [COUPLING]: mutate((v) => {
        v.actor_id = ACTOR_OTHER;
      }),
      [worldActorCouplingKey(ACTOR_OTHER)]: () => undefined,
    });
    expect(cover(view)).toEqual({ actors: [ACTOR_OTHER], pcs: [] });
  });

  it("B-slot2: a coupling that states the PC's identity under another slot is not the PC's own coupling: the PC is listed", async () => {
    const s = await settledWithOtherActor();
    const base = viewOf(s.campaign.store);
    // the scan finds the PC identity in a record under the unrelated actor's slot; the PC's own slot states the unrelated identity
    const pcRecord = base.get(COUPLING)!;
    const view = overlay(base, {
      [worldActorCouplingKey(ACTOR_OTHER)]: () => clone(pcRecord),
      [COUPLING]: mutate((v) => {
        v.actor_id = ACTOR_OTHER;
      }),
    });
    expect(cover(view)).toEqual({ actors: [ACTOR_OTHER, PC].sort(), pcs: [] });
  });

  it("B-advance: a legitimate advance of the world or the locus does not defeat the operative authority (no live rejudgement of historical versions)", async () => {
    const s = await settledWithOtherActor();
    const base = viewOf(s.campaign.store);
    expect(base.get(worldProfileKey(W))).toBeDefined();
    expect(base.get(worldLocusKey(W, FIXTURE_LOCUS_ID))).toBeDefined();
    for (const key of [
      worldProfileKey(W),
      worldLocusKey(W, FIXTURE_LOCUS_ID),
      worldLocusKey(W, DEST),
    ]) {
      const advanced = overlay(base, { [key]: bumpVersion });
      expect(cover(advanced), `advanced ${key}`).toEqual({ actors: [ACTOR_OTHER], pcs: [] });
    }
  });

  it("B-identity: an actor whose identity merely equals the handed-over PC's, with no operative authority, is not hidden", async () => {
    const s = await settledWithOtherActor();
    const base = viewOf(s.campaign.store);
    // the binding no longer names the other actor and never did: coupling it at the origin does not make it the continuing PC
    const forged = overlay(base, {
      [worldActorCouplingKey(ACTOR_OTHER)]: (f) => f,
      [BINDING]: mutate((v) => {
        v.active_pc = { fact_key: pcExistenceContractKey(PC), entity_id: PC };
      }),
    });
    expect(cover(forged).actors).toEqual([ACTOR_OTHER]);
  });

  it("B-raw: the owner and the store still refuse a forged custody or a forged handover; refusing changes nothing the coverage reads", async () => {
    // a forged custody against the settled facts (the immutable record exists; any rival is refused by the store)
    const s = await settledWithOtherActor();
    const before = cover(viewOf(s.campaign.store));
    const custodyForgeries: Record<string, (v: any) => void> = {
      "stale pinned binding": (v) => {
        v.basis.pinned_versions.binding += 1;
      },
      "stale pinned coupling": (v) => {
        v.basis.pinned_versions.coupling += 1;
      },
      "another locus": (v) => {
        v.stationary_locus.locus = { fact_key: worldLocusKey(W, ELSEWHERE), entity_id: ELSEWHERE };
      },
    };
    let n = 700;
    for (const [name, edit] of Object.entries(custodyForgeries)) {
      const r = await s.campaign.store.commit(cust.rawCustody(s, n++, PC, edit));
      expect(r.ok, `custody: ${name}`).toBe(false);
    }
    expect(cover(viewOf(s.campaign.store))).toEqual(before);
    expect(s.campaign.verify()).toEqual([]);

    // a forged handover before any binding exists (the PC is only a coupled actor): every forgery is refused, and the actor stays listed
    const h = track(await ea.seededExistingActorCampaign(tempDir(), {}));
    await ea.readyForHandover(h);
    const handoverForgeries: Record<string, (v: any) => void> = {
      "coupling pinned stale": (v) => {
        v.transition.basis.pinned_versions.coupling += 1;
      },
      "migration without the coupling": (v) => {
        v.intrinsic_authority_migration = v.intrinsic_authority_migration.filter(
          (m: any) => m.fact_key !== COUPLING,
        );
      },
      "migration at the wrong owner": (v) => {
        for (const m of v.intrinsic_authority_migration)
          if (m.fact_key === COUPLING) m.owner = "population";
      },
    };
    for (const [name, edit] of Object.entries(handoverForgeries)) {
      const r = await h.campaign.store.commit(ea.rawHandover(h, n++, PC, edit));
      expect(r.ok, `handover: ${name}`).toBe(false);
    }
    expect(h.campaign.binding()).toBeUndefined();
    expect(cover(viewOf(h.campaign.store))).toEqual({ actors: [PC], pcs: [] });
  });
});

// ---------------------------------------------------------------------------------------------
// H. historical: a package frozen on the unchanged base
// ---------------------------------------------------------------------------------------------

/** The package the unchanged base (bbbfb53) wrote: a closure declared at the origin AFTER the PC settled elsewhere, so it recorded the PC as an actor. */
const FROZEN = "tests/fixtures/t-act2-a1-away-closure";
const FROZEN_SHA256: Readonly<Record<string, string>> = {
  "journal.jsonl": "2ea422c3df1ccb7936231e5352c233a50291bdbe5fe4e1d8921811c9047b7a01",
  "legacy-journal.v1.backup": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "legacy-manifest.v1.backup": "9e56013cb788c6baeac6ff1dd7cb3496cd96eac77ef72854aec18f3e486d564b",
  "legacy-state.v1.backup": "6ff4d42b5144ebe29621baa1e5ee2efecbd485b0bff06d596276a81c0e69d621",
  "manifest.json": "e03445c4432424a20a01e7f1d1ccdcb3bc249835a971232b04b08a21a27e6cb7",
  "state.0000000000.json": "6ff4d42b5144ebe29621baa1e5ee2efecbd485b0bff06d596276a81c0e69d621",
};
const copyFrozen = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "immortalis-a1-frozen-"));
  cpSync(FROZEN, dir, { recursive: true });
  // the base's package holds an EMPTY history/ directory (checkpoint indexes are written there); git cannot store an empty directory
  mkdirSync(join(dir, "history"), { recursive: true });
  return dir;
};
function tmpDir(): string {
  return tempDir();
}

describe("H. the historical package written by the unchanged base", () => {
  it("H1: opens under the repaired code without migration, verifies clean, keeps its journal bytes; the old closure is stale and is replaced by version 2", async () => {
    // the freeze is the one the brief recorded: six files, each by its SHA-256
    for (const [name, digest] of Object.entries(FROZEN_SHA256))
      expect(sha256(readFileSync(join(FROZEN, name))), name).toBe(digest);

    const dir = copyFrozen();
    const journalBefore = readFileSync(join(dir, "journal.jsonl"));
    expect(sha256(journalBefore)).toBe(FROZEN_SHA256["journal.jsonl"]);

    const s = track(await col.reopenCollection(dir));
    // verified clean, journal untouched, BEFORE any redeclaration
    expect(s.campaign.verify()).toEqual([]);
    expect(sha256(readFileSync(join(dir, "journal.jsonl")))).toBe(FROZEN_SHA256["journal.jsonl"]);
    expect(s.campaign.pcCurrentLocus(PC)?.phase).toBe("DESTINATION_COMMITTED");
    // the stored closure is what the base recorded: the PC as an origin actor. It is history, byte for byte...
    expect(closureOf(s)!.fact.version).toBe(1);
    expect(coveredOf(s).actors).toEqual([PC]);
    // ...and it is now reported STALE (the owners' present coverage lists no actor), not corrupt
    expect(isCurrent(s)).toBe(false);
    expect(cover(viewOf(s.campaign.store))).toEqual({ actors: [], pcs: [] });

    // the author can now make the origin scene both current and correct: version 2, no actor, one exact receipt
    const declared = await s.collect.establishSceneClosure({
      ...col.colPublication(995),
      world_id: W,
      locus_id: FIXTURE_LOCUS_ID,
      domain: {
        designation: "SYNTHETIC FIXTURE: a closed hollow",
        topology: "SYNTHETIC FIXTURE: one open floor ringed by sheer walls; no passage in or out",
      },
      closure: {
        statement:
          "SYNTHETIC FIXTURE: nothing else acts in this hollow beyond what the owners cover; no autonomous process is declared.",
      },
      source_rights: [
        {
          source_fact_key: `world/${W}/source/${col.SRC_SOURCE_KEY}`,
          ground:
            "SYNTHETIC FIXTURE: the loose material here is held by no one; no claim on it is established.",
        },
      ],
    });
    expect(declared.ok).toBe(true);
    if (!declared.ok) return;
    expect(declared.value.replayed).toBe(false);
    expect(closureOf(s)!.fact.version).toBe(2);
    expect(coveredOf(s)).toEqual({ actors: [], pcs: [] });
    expect(isCurrent(s)).toBe(true);
    // the journal only grew: the frozen bytes are its exact prefix
    const grown = readFileSync(join(dir, "journal.jsonl"));
    expect(grown.subarray(0, journalBefore.length).equals(journalBefore)).toBe(true);
    expect(grown.length).toBeGreaterThan(journalBefore.length);

    // exact replay: the same publication re-presented returns the same receipt and changes nothing
    const receipt = s.campaign.store.lookupReceipt(col.colPublication(995).intent_id);
    expect(receipt).not.toBeNull();
    const again = await s.collect.establishSceneClosure({
      ...col.colPublication(995),
      world_id: W,
      locus_id: FIXTURE_LOCUS_ID,
      domain: { designation: "x", topology: "x" },
      closure: { statement: "x" },
      source_rights: [],
    });
    expect(again.ok && again.value.replayed).toBe(true);
    expect(again.ok && again.value.receipt).toEqual(receipt);

    // and a cold reopen strictly replays the grown history to the same receipt, clean
    await s.campaign.close();
    const r = track(await col.reopenCollection(dir));
    expect(r.campaign.verify()).toEqual([]);
    expect(r.campaign.store.lookupReceipt(col.colPublication(995).intent_id)).toEqual(receipt);
    expect(closureOf(r)!.fact.version).toBe(2);
    expect(isCurrent(r)).toBe(true);
  });

  it("H1b: the frozen package was recorded under a catalogue digest that stays accepted (retained), and the current digest is the repair's", () => {
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(GM_WAIT_CATALOGUE_CURRENT_SHA256);
    // the base's catalogue (the digest the package's build carried) is retained, never replaced
    expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toContain(
      "ca4aa01ce5103bb65f9d5637cb64d0a6247ed6f98112b4c170b941b765f81fde",
    );
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).not.toBe(
      "ca4aa01ce5103bb65f9d5637cb64d0a6247ed6f98112b4c170b941b765f81fde",
    );
  });
});

// ---------------------------------------------------------------------------------------------
// D. consumers and cost
// ---------------------------------------------------------------------------------------------

describe("D. consumers and whole-operation cost", () => {
  it("D1: a movement commitment is still refused while a collection is in flight (the lapse side channel stays closed)", async () => {
    const s = track(await col.collectionCampaign());
    const run = await col.confirmAndStart(s, col.ACT_A, 3);
    expect(run).toBeDefined();
    const refused = await mv.commitMove(s, 1);
    expect(refused.ok).toBe(false);
    expect(JSON.stringify(refused)).toContain("occupied by an in-flight collection");
    // nothing about the PC's coverage changed: it is still the stationary PC at the origin
    expect(cover(viewOf(s.campaign.store))).toEqual({ actors: [], pcs: [PC] });
  });

  it("D2: the base's own away-declared closure group is refused at admission by the repaired derivation, and the same group was lawful on the base", async () => {
    // the exact group the unchanged base wrote (read from the frozen package), re-presented to an identical campaign in which the PC has
    // settled elsewhere and no closure exists yet: its covered evidence names the PC as an origin actor, the owners' coverage no longer does
    const frozen = track(await col.reopenCollection(copyFrozen()));
    const baseGroup = frozen.campaign.store.committedGroup(col.colPublication(990).intent_id);
    expect(baseGroup).not.toBeNull();
    expect((baseGroup!.writes[0]!.value as any).covered.actors).toEqual([PC]);
    expect(baseGroup!.reads.map((r) => r.key)).toContain(COUPLING);

    const s = track(await col.collectionCampaign({ sceneClosure: false, workforceScope: false }));
    await settle(s);
    const refused = await s.campaign.store.commit(baseGroup);
    expect(refused.ok).toBe(false);
    expect(closureOf(s)).toBeUndefined();
    expect(s.campaign.verify()).toEqual([]);
    // the owner path, the same function on the publishing side, declares the correct closure in the same campaign
    await declareAway(s, 990);
    expect(coveredOf(s)).toEqual({ actors: [], pcs: [] });
    expect(isCurrent(s)).toBe(true);
  });

  /** An unrelated, lawful Named Actor (history committed by the fixture's own history source, then basis and coupling by their owners). */
  const addUnrelatedActor = async (s: col.CollectionSeeded, i: number, locusId: string) => {
    const id = `actor-unrelated-${i}`;
    let h = 3000 + i * 10;
    for (const hid of defaultHistoryIds(id))
      await must(s.campaign.store.commit(historyGroup(FIXTURE_CAMPAIGN, h++, hid)));
    await ea.establishActorBasis(s, 800 + i, id);
    expect((await ea.coupleActor(s, 800 + i, id, { locus_id: locusId })).ok).toBe(true);
    return id;
  };

  /**
   * What the base's derivation read on this very fixture, counted on the unchanged base (bbbfb53) with these counters: 5 exact-key
   * `get`, 1 `has` and 2 scans of the committed facts (the actor/PC scan and Population's ledger scan), the same at 0, 8 and 16 unrelated
   * actors elsewhere and with 8 unrelated actors at the origin itself.
   */
  const BASE = { get: 5, has: 1, values: 2 } as const;

  it("D3: the derivation adds no scan and at most the operative binding, coupling and custody reads, whatever unrelated actors or facts the world holds", async () => {
    const measure = async (unrelated: number, where: string) => {
      const s = track(await col.collectionCampaign());
      const ids: string[] = [];
      for (let i = 0; i < unrelated; i++) ids.push(await addUnrelatedActor(s, i, where));
      await settle(s);
      const store = s.campaign.store;
      const counts = { get: 0, has: 0, values: 0, yielded: 0 };
      const view: ScanFacts = {
        get: (k) => (counts.get++, store.getFact(k)),
        has: (k) => (counts.has++, store.getFact(k) !== undefined),
        *values() {
          counts.values++;
          for (const f of store.listFacts()) {
            counts.yielded++;
            yield f;
          }
        },
      };
      const c = cover(view);
      expect(c.actors).not.toContain(PC);
      expect(c.actors).toEqual(where === FIXTURE_LOCUS_ID ? ids.sort() : []);
      return { ...counts, total: store.listFacts().length };
    };
    const none = await measure(0, DEST);
    const elsewhere = await measure(8, DEST);
    const atOrigin = await measure(8, FIXTURE_LOCUS_ID);
    for (const m of [none, elsewhere, atOrigin]) {
      // no additional scan: the base's two scans, each yielding the facts once
      expect(m.values).toBe(BASE.values);
      expect(m.yielded).toBe(BASE.values * m.total);
      expect(m.has).toBe(BASE.has);
      // the repair's own reads: the one operative binding, then that PC's coupling and custody: at most three exact-key reads
      expect(m.get).toBeGreaterThan(BASE.get);
      expect(m.get).toBeLessThanOrEqual(BASE.get + 3);
    }
    // the cost does not grow with unrelated facts (the world roughly doubles) or with unrelated actors at the origin itself
    expect(elsewhere.total).toBeGreaterThan(none.total);
    expect(elsewhere.get).toBe(none.get);
    expect(atOrigin.get).toBe(none.get);
  });
});
