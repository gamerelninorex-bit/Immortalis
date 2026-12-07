/* eslint-disable @typescript-eslint/no-explicit-any -- tests build and tamper with arbitrary fact values */
import {
  FACET_POPULATION_WORKFORCE_SCOPE,
  TEMPORAL_STATE_KEY,
  populationLedgerKey,
  popPcRepresentationKey,
  popWorkforceScopeKey,
  worldLocusKey,
  worldPcLocusCustodyKey,
  worldProfileKey,
  type OwnerFact,
} from "@immortalis/contracts";
import { FIXTURE_LOCUS_ID, FIXTURE_WORLD_ID } from "@immortalis/testkit";
import type {
  Q13Declaration,
  Q13Premises,
} from "../../packages/engine/src/population/p5-q13-accounting.ts";
import {
  LEDGER_COL,
  PC,
  collectionCampaign,
  colPublication,
  determineRepresentation,
  type CollectionSeeded,
} from "./pc-collection.ts";
import { snapshotFacts } from "./pc-movement.ts";
import { must } from "./temporal.ts";

/**
 * P5-S3 SYNTHETIC TEST SUPPORT. Every identity and number below is an explicitly NONCANONICAL fixture: nothing here is the adopted
 * Glassbell profile, its author, its ledger slot or its unit identities, and no candidate profile or source data is installed. The
 * owners are the real ones (the collection campaign's real custody, clock, ledger and the EXISTING workforce-scope and
 * representation writers), so the kernel is compared against the existing derivation and never against a hand-made stand-in.
 */
export const STAFF_ID = "unit-fixture-staff-1";
export const OTHER_STAFF_ID = "unit-fixture-staff-2";
export const OTHER_LOCUS = "locus-fixture-elsewhere";
export const OTHER_PLACE = "place-fixture-elsewhere";
export const DECLARATION: Q13Declaration = {
  statement:
    "SYNTHETIC FIXTURE: the one staff unit in the named ledger is the whole aggregate workforce bearing on this place; the PC is not a worker.",
};
export const OTHER_DECLARATION: Q13Declaration = {
  statement:
    "SYNTHETIC FIXTURE (distinct text): a different wording of the same authored assertion that nothing else is relevant.",
};

export const REQUIRED_LEDGER_KEY = populationLedgerKey(LEDGER_COL);
export const SCOPE_KEY = popWorkforceScopeKey(FIXTURE_WORLD_ID, FIXTURE_LOCUS_ID);
export const REP_KEY = popPcRepresentationKey(PC);
export const CUSTODY_KEY = worldPcLocusCustodyKey(PC);
export { PC, TEMPORAL_STATE_KEY, FIXTURE_LOCUS_ID, FIXTURE_WORLD_ID, LEDGER_COL };

export const premises = (over: Partial<Q13Premises> = {}): Q13Premises => ({
  locality: { world_id: FIXTURE_WORLD_ID, locus_id: FIXTURE_LOCUS_ID },
  pc_id: PC,
  required_ledger_key: REQUIRED_LEDGER_KEY,
  bounded_unit_ids: [STAFF_ID],
  ...over,
});

export type Facts = Map<string, OwnerFact>;

export interface Q13Fixture {
  readonly s: CollectionSeeded;
  /** the owners hold the ledger, the PC's custody and the clock; neither of the two Q13 slots holds anything */
  readonly vacant: Facts;
  /** the EXISTING workforce-scope writer has committed the scope (statement `DECLARATION`); the representation slot is vacant */
  readonly withScope: () => Promise<Facts>;
  /** the EXISTING representation writer has committed OUTSIDE_AGGREGATE after the scope */
  readonly withRepresentation: () => Promise<Facts>;
}

export async function q13Fixture(): Promise<Q13Fixture> {
  const s = await collectionCampaign({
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
  const vacant = snapshotFacts(s) as Facts;
  let scoped: Facts | undefined;
  let full: Facts | undefined;
  const withScope = async () => {
    if (!scoped) {
      await must(
        s.collect.establishWorkforceScope({
          ...colPublication(981),
          world_id: FIXTURE_WORLD_ID,
          locus_id: FIXTURE_LOCUS_ID,
          scope: { statement: DECLARATION.statement },
        }),
      );
      scoped = snapshotFacts(s) as Facts;
    }
    return scoped;
  };
  const withRepresentation = async () => {
    if (!full) {
      await withScope();
      await must(determineRepresentation(s, 982));
      full = snapshotFacts(s) as Facts;
    }
    return full;
  };
  return { s, vacant, withScope, withRepresentation };
}

export const cloneFacts = (m: ReadonlyMap<string, OwnerFact>): Facts =>
  new Map([...m].map(([k, f]) => [k, structuredClone(f)]));

/** A copy of `m` after `fn` has changed it. The original is never touched. */
export const edit = (m: ReadonlyMap<string, OwnerFact>, fn: (c: Facts) => void): Facts => {
  const c = cloneFacts(m);
  fn(c);
  return c;
};
export const editFact = (m: ReadonlyMap<string, OwnerFact>, key: string, fn: (f: any) => void) =>
  edit(m, (c) => {
    const f = c.get(key);
    if (!f) throw new Error(`no fact ${key}`);
    fn(f);
  });

export const localityOf = (worldId: string, locusId: string) => ({
  world: { fact_key: worldProfileKey(worldId), entity_id: worldId },
  locus: { fact_key: worldLocusKey(worldId, locusId), entity_id: locusId },
});

export const unit = (
  unit_id: string,
  presence: string,
  burden_allocation: string | null = null,
  residence = presence,
) => ({ unit_id, residence, presence, burden_allocation });

/** Another lawful Population ledger, cloned from the real one (so its shape is the real shape) and re-identified. */
export const addLedger = (
  m: ReadonlyMap<string, OwnerFact>,
  ledgerId: string,
  units: readonly ReturnType<typeof unit>[],
  at: { world: string; locus: string } = { world: FIXTURE_WORLD_ID, locus: FIXTURE_LOCUS_ID },
  version = 1,
): Facts =>
  edit(m, (c) => {
    const real = c.get(REQUIRED_LEDGER_KEY)!;
    const f: any = structuredClone(real);
    f.key = populationLedgerKey(ledgerId);
    f.version = version;
    f.value.ledger_id = ledgerId;
    f.value.locality = localityOf(at.world, at.locus);
    f.value.units = [...units].sort((a, b) => (a.unit_id < b.unit_id ? -1 : 1));
    f.value.count = { semantics: "EXACT", count: units.length };
    c.set(f.key, f);
  });

export const plainFact = (key: string, owner: string, value: unknown = { n: 1 }): OwnerFact =>
  ({
    key,
    owner,
    facet: "fixture_facet",
    value,
    unit: null,
    basis: "fixture-basis",
    secrecy: "fixture-visibility",
    version: 1,
    provenance: {
      group_id: "fixture-group",
      intent_id: "fixture-intent",
      cause: "fixture-cause",
      // a complete RC-02 SourceRef: the kernel validates the whole committed-fact envelope, so a hand-made fact must be a lawful one
      rule: {
        artifact: "fixture-artifact",
        native_pin: "fixture-pin",
        clause: "fixture-clause",
        authority_lineage: ["fixture-lineage"],
        effective_basis: "fixture-effective-basis",
        supersedes: null,
      },
    },
  }) as OwnerFact;

/** Views that are not a plain Map. */
export const withoutEnumeration = (m: ReadonlyMap<string, OwnerFact>) => ({
  get: (k: string) => m.get(k),
  has: (k: string) => m.has(k),
});
export const enumeratingTwice = (m: ReadonlyMap<string, OwnerFact>, key: string) => ({
  get: (k: string) => m.get(k),
  has: (k: string) => m.has(k),
  values: () => [...m.values(), m.get(key)!],
});
export const enumerationHiding = (m: ReadonlyMap<string, OwnerFact>, key: string) => ({
  get: (k: string) => m.get(k),
  has: (k: string) => m.has(k),
  values: () => [...m.values()].filter((f) => f.key !== key),
});
export const readHiding = (m: ReadonlyMap<string, OwnerFact>, key: string) => ({
  get: (k: string) => (k === key ? undefined : m.get(k)),
  has: (k: string) => k !== key && m.has(k),
  values: () => m.values(),
});
export const counting = (m: ReadonlyMap<string, OwnerFact>) => {
  const calls = { values: 0, get: 0 };
  return {
    calls,
    view: {
      get: (k: string) => {
        calls.get += 1;
        return m.get(k);
      },
      has: (k: string) => m.has(k),
      values: () => {
        calls.values += 1;
        return m.values();
      },
    },
  };
};

export const scopeFactFields = {
  facet: FACET_POPULATION_WORKFORCE_SCOPE,
};
