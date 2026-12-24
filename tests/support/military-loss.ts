/* eslint-disable @typescript-eslint/no-explicit-any -- a test wraps the store's own methods */
import type { AssemblyRuling, CanonicalTime } from "@immortalis/contracts";
import {
  MilitaryFormationAdapter,
  PopulationCountAdapter,
  StageProviderRegistry,
  TemporalCoordinator,
  populationBarrierEvaluator,
  populationStageProvider,
  type CampaignStore,
} from "@immortalis/engine";
import { LEDGER_MAIN, advanceToRequest } from "@immortalis/testkit";
import { forcePublication } from "./military.ts";
import { must } from "./temporal.ts";

/** SYNTHETIC words for the FORCE-2a proofs; none is canon. */
export const DEATH_RULING: AssemblyRuling = {
  statement: "They drowned at the ford; I rule them dead.",
  authority: { role: "role.gm", permission: "permission.rule.adjudicate" },
};

/** The store, except that `act` runs once, the instant the first transaction opened through it has committed its authority. */
export function onFirstOpening(store: CampaignStore, act: () => Promise<unknown>): CampaignStore {
  let fired = false;
  return new Proxy(store, {
    get(target, prop) {
      const member = (target as any)[prop];
      if (prop !== "commit") return typeof member === "function" ? member.bind(target) : member;
      return async (group: any) => {
        const out = await target.commit(group);
        const opened = group.writes.some((w: any) =>
          String(w.key).startsWith("temporal/transaction-authority/"),
        );
        if (!fired && out.ok && opened) {
          fired = true;
          await act();
        }
        return out;
      };
    },
  });
}

/** Runs `act` over a store whose next commit throws once `writes` groups have landed: what a crash there leaves behind. */
export async function cutAfter(
  store: CampaignStore,
  writes: number,
  act: () => Promise<unknown>,
): Promise<void> {
  const commit = store.commit;
  let landed = 0;
  let cut = false;
  store.commit = async (group) => {
    if (landed === writes) {
      cut = true;
      throw new Error(`SYNTHETIC cut after ${writes} writes`);
    }
    landed += 1;
    return commit.call(store, group);
  };
  await act().catch(() => undefined);
  store.commit = commit;
  if (!cut) throw new Error(`the act ended after ${landed} writes, before its cut`);
}

/** One loss through Military's own path, under a fixture publication named `name`. */
export const lose = (
  store: CampaignStore,
  name: string,
  formation_id: string,
  unit_ids: string[],
  statement = "The far bank gave way under them.",
) =>
  new MilitaryFormationAdapter(store).recordLosses({
    ...forcePublication(name),
    formation_id,
    unit_ids,
    statement,
    ruling: DEATH_RULING,
  });

/** The canonical clock over Population's own provider and evaluator, as every shipped advance builds it. */
export const clock = (store: CampaignStore) =>
  new TemporalCoordinator(
    store,
    new StageProviderRegistry([populationStageProvider]),
    populationBarrierEvaluator,
  );

/** One later count through Population's own path. */
export const count = (
  store: CampaignStore,
  name: string,
  at: CanonicalTime,
  ledger_id = LEDGER_MAIN,
) =>
  new PopulationCountAdapter(store, clock(store)).register({
    ...forcePublication(name),
    ledger_id,
    at,
  });

export const advance = (store: CampaignStore, name: string, to: CanonicalTime) =>
  must(clock(store).advance(advanceToRequest(name, to)));

export const refusal = (reason: string) => ({ ok: false, error: { details: { reason } } });
