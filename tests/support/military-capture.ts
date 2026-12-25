import {
  militaryCaptureEventsKey,
  personCustodyKey,
  type CaptureEventRecord,
  type CommitGroup,
  type OwnerFact,
  type PersonCustody,
} from "@immortalis/contracts";
import {
  MilitaryFormationAdapter,
  PersonCustodyAdapter,
  canonicalAdmission,
  type CampaignState,
  type CampaignStore,
} from "@immortalis/engine";
import { LEDGER_MAIN } from "@immortalis/testkit";
import { DEATH_RULING } from "./military-loss.ts";
import { forcePublication, owners, statementOf } from "./military.ts";
import { must } from "./temporal.ts";

/** SYNTHETIC statements for the FORCE-2b proofs; none is canon. */
export const TAKEN = {
  statement: "Riders took them at the ford.",
  restraint: "Hands bound, on foot behind the horses.",
  ruling: { ...DEATH_RULING, statement: "They are taken." },
};
export const FREED = {
  statement: "The riders let them go at the crossroads.",
  ruling: { ...DEATH_RULING, statement: "They are free." },
};

/** Military's part alone: what a cut before World-State's leaves behind. */
export const ruleCapture = (
  store: CampaignStore,
  name: string,
  formation_id: string,
  unit_ids: readonly string[],
) =>
  new MilitaryFormationAdapter(store).recordCapture({
    ...forcePublication(`${name}-event`),
    formation_id,
    unit_ids,
    ...TAKEN,
  });

/** World-State's part alone, resting on the event that name recorded. */
export const hold = (store: CampaignStore, name: string, ledger_id = LEDGER_MAIN) =>
  new PersonCustodyAdapter(store).hold({
    ...forcePublication(`${name}-custody`),
    ledger_id,
    event_id: forcePublication(`${name}-event`).group_id,
  });

/** Both parts of one capture in their order; the first refusal stops it. */
export async function capture(
  store: CampaignStore,
  name: string,
  formation_id: string,
  unit_ids: readonly string[],
  ledger_id = LEDGER_MAIN,
) {
  const ruled = await ruleCapture(store, name, formation_id, unit_ids);
  return ruled.ok ? hold(store, name, ledger_id) : ruled;
}

export const free = (
  store: CampaignStore,
  name: string,
  unit_ids: readonly string[],
  state: "RELEASED" | "ESCAPED" = "RELEASED",
  ledger_id = LEDGER_MAIN,
) =>
  new PersonCustodyAdapter(store).end({
    ...forcePublication(name),
    ledger_id,
    unit_ids,
    state,
    ...FREED,
  });

export const custodyOf = (store: CampaignStore, unitId: string, ledger_id = LEDGER_MAIN) =>
  store.getFact(personCustodyKey(ledger_id, unitId))?.value as PersonCustody | undefined;
export const eventsOf = (store: CampaignStore, ledger_id = LEDGER_MAIN) =>
  (store.getFact(militaryCaptureEventsKey(ledger_id))?.value as CaptureEventRecord | undefined)
    ?.events ?? [];

export const detach = (
  store: CampaignStore,
  id: string,
  unit_ids: readonly string[],
  from = "company",
) =>
  owners(store).military.detach({
    ...forcePublication(`detach-${id}`),
    from,
    formation: statementOf(id),
    unit_ids,
  });
export const recombine = (store: CampaignStore, formation_id: string) =>
  owners(store).military.recombine({
    ...forcePublication(`recombine-${formation_id}`),
    formation_id,
  });
/** Both owners' steps of a stand-down. */
export async function disband(store: CampaignStore, formation_id = "company") {
  const { military, population } = owners(store);
  await must(military.disband({ ...forcePublication(`down-${formation_id}`), formation_id }));
  await must(
    population.release({
      ...forcePublication(`free-${formation_id}`),
      ledger_id: LEDGER_MAIN,
      formation_id,
    }),
  );
}

export interface Admitted {
  readonly group: CommitGroup;
  readonly state: CampaignState;
}
/** The groups an act commits, each with the exact state it was admitted on. */
export async function admittedBy(store: CampaignStore, act: () => Promise<unknown>) {
  const seen: Admitted[] = [];
  const commit = store.commit.bind(store);
  store.commit = (g) => {
    seen.push({ group: g as CommitGroup, state: store.canonicalState!() });
    return commit(g);
  };
  await act();
  store.commit = commit;
  return seen;
}

/** One committed state with one more fact laid over it: FIXTURE evidence for states no shipped path can reach. */
export function withFact(state: CampaignState, key: string, value: unknown): CampaignState {
  const like = [...state.facts.values()][0]!;
  const fact = { ...(state.facts.get(key) ?? { ...like, key, version: 1 }), value } as OwnerFact;
  const laid = { ...state, facts: new Map([...state.facts, [key, fact]]) };
  canonicalAdmission.initializeView!(laid, () => true);
  return laid;
}
/** Judged live and again on strict replay: both answers, null when admitted. */
export const judged = (group: CommitGroup, state: CampaignState) => [
  canonicalAdmission.check(group, state) ?? null,
  canonicalAdmission.verifyHistorical!(group, state) ?? null,
];
export const both = (reason: string) => [{ details: { reason } }, { details: { reason } }];
