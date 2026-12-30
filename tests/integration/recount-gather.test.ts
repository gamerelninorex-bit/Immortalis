import { dirname, join } from "node:path";
import {
  populationLedgerKey,
  ProductionReserveSchema,
  WorldSceneClosureSchema,
  WorldSourceConditionSchema,
} from "@immortalis/contracts";
import { establishInitialPopulation } from "@immortalis/operator";
import { beforeAll, expect, it } from "vitest";
import { bind } from "../support/chat-character.ts";
import { chatConfig } from "../support/chat-client.ts";
import {
  COLLECTION_HOST,
  COLLECTION_OPS,
  DECLARATION,
  SETUP_HOST,
  embodiment,
  preparation,
  routePolicy,
  run,
  stage,
  startHosts,
} from "../support/chat-route.ts";
import {
  cloneSetup,
  openSetup,
  strictSetupAtCustody,
  type StrictSetup,
} from "../support/e-o1b-contexts.ts";
import {
  bindPlaceHost,
  hostAnswers,
  pendingQuestions,
  recognized,
  twoFactLocality,
} from "../support/e-o2-contexts.ts";
import {
  closeObject,
  LEDGER_ID,
  openWitness,
  populationDoc,
  writePopulation,
} from "../support/initial-population.ts";
import { scriptedTerminal } from "../support/operator.ts";

const at = (value: number) => ({ unit: "seconds", value });
const request = { amount: 2, until: "complete" };
const policy = routePolicy();
let ready: StrictSetup;

async function slotFor(setup: StrictSetup) {
  const { campaignDir, operatorDir } = setup.dirs;
  const config = await chatConfig({
    campaignDir,
    operatorDir,
    campaignId: setup.campaignId,
    setupDir: join(operatorDir, "phone-setup"),
    scenarioFile: join(operatorDir, "scenario.json"),
    refereeHostIds: [SETUP_HOST, COLLECTION_HOST],
    playerViewHostId: "view-host",
    chatWait: true,
  });
  return {
    config,
    campaignDir,
    operatorDir,
    root: dirname(campaignDir),
    base: `http://127.0.0.1:${config.port}`,
  };
}

beforeAll(async () => {
  ready = await strictSetupAtCustody({
    destination: true,
    corridor: true,
    locality: twoFactLocality(),
    embodiment: embodiment(true).replace("12 second", "12 seconds"),
    beforePlace: async (dirs) => {
      const doc = populationDoc();
      const result = await establishInitialPopulation({
        ...dirs,
        campaignId: "campaign-ashfall",
        populationFile: writePopulation({ ...doc, ledger: { ...doc.ledger, point: at(0) } }),
        terminal: scriptedTerminal("confirm"),
      });
      expect(result.status).toBe("POPULATION_READY");
    },
  });
  await bindPlaceHost(ready);
  await ready.enrol().completeOpening(ready.request, ready.resolveReview);
  const [question] = await pendingQuestions(ready);
  if (question) {
    expect((await hostAnswers(ready, question.task_id, recognized())).ok).toBe(true);
    await ready.enrol().completeOpening(ready.request, ready.resolveReview);
  }
  const slot = await slotFor(ready);
  await bind(slot, undefined, SETUP_HOST);
  await bind(slot, COLLECTION_OPS, COLLECTION_HOST);
  const hosts = startHosts(slot, policy);
  const phone = await run(slot, { pollMs: 45 });
  try {
    for (const [tool, args] of [
      ["propose_collection_preparation", preparation("one handful every 12 seconds")],
      ["declare_closed_setting", DECLARATION],
      ["finish_collection_setup", {}],
    ] as const) {
      const { finished } = await stage(phone.chat, tool, args);
      expect(finished.data?.exit_code, finished.text).toBe(0);
    }
  } finally {
    await phone.app.close();
    for (const host of hosts) await host.stop();
  }
}, 120_000);

async function enrollCount(setup: StrictSetup) {
  const witness = await openWitness(setup.dirs.campaignDir);
  try {
    const original = closeObject();
    const result = await witness.coordinator.registerObject({
      group_id: "recount-fixture",
      intent_id: "recount-fixture",
      cause: "recount-fixture",
      basis: "A Population count at the fifth second",
      secrecy: "local-operator-session",
      object: {
        ...original,
        last_resolved_basis: at(0),
        next_boundary: { ...original.next_boundary!, at: at(5) },
      },
    });
    expect(result.ok, JSON.stringify(result)).toBe(true);
  } finally {
    await witness.campaign.close();
  }
}

async function amounts(setup: StrictSetup) {
  const campaign = await openSetup(setup);
  try {
    const facts = campaign.store.listFacts();
    const closure = facts.flatMap((fact) => {
      const parsed = WorldSceneClosureSchema.safeParse(fact.value);
      return parsed.success ? [parsed.data] : [];
    })[0]!;
    const source = WorldSourceConditionSchema.parse(
      campaign.store.getFact(closure.source_rights[0]!.source_fact_key)?.value,
    );
    const reserve = facts.flatMap((fact) => {
      const parsed = ProductionReserveSchema.safeParse(fact.value);
      return parsed.success ? [parsed.data] : [];
    })[0]!;
    expect(campaign.verify()).toEqual([]);
    return {
      supply: source.recoverable.amount,
      reserve: reserve.quantity.amount,
      ledger: campaign.store.getFact(populationLedgerKey(LEDGER_ID))!.version,
    };
  } finally {
    await campaign.close();
  }
}

it.each(["first recount without movement", "due count after stopped work"])(
  "%s leaves normal chat gathering available",
  async (trial) => {
    const setup = cloneSetup(ready);
    const slot = await slotFor(setup);
    const asked = new Set<string>();
    const hosts = startHosts(slot, (task) => {
      if (task.operation !== "PC_COLLECTION_REACH") return policy(task);
      asked.add(String(task.task_id));
      return {
        ruling: { words: "Two sacks come loose after six seconds.", duration: 6, yield: 2 },
      };
    });
    let phone = await run(slot, { pollMs: 45 });
    const gather = async (until: "start" | "complete") => {
      const sent = await phone.chat.call("gather", { ...request, until });
      expect(sent.isError, sent.text).toBe(false);
      let status = sent.data;
      await expect
        .poll(
          async () => {
            status = (await phone.chat.call("play_status")).data;
            return status?.goal?.outcome;
          },
          { timeout: 15_000 },
        )
        .not.toBe("IN_PROGRESS");
      return status;
    };
    try {
      const before = await amounts(setup);
      const stop = trial === "due count after stopped work";
      if (stop) expect((await gather("start"))?.play?.latest?.phase).toBe("IN_FLIGHT");
      await phone.app.close();
      await enrollCount(setup);
      phone = await run(slot, { pollMs: 45 });
      if (stop) {
        expect((await gather("complete"))?.goal?.returned).toBe("FINISH_REFUSED");
        const stopped = await stage(phone.chat, "cease_collection", {});
        expect(stopped.finished.data?.exit_code, stopped.finished.text).toBe(0);
      }
      const waited = await stage(phone.chat, "wait", { amount: 5, unit: "seconds", clock: 0 });
      expect(waited.finished.data?.exit_code, waited.finished.text).toBe(0);
      await phone.app.close();
      expect(await amounts(setup)).toEqual({ ...before, ledger: before.ledger + 1 });
      phone = await run(slot, { pollMs: 45 });
      const priorQuestions = asked.size;
      const result = await gather("complete");
      expect(result?.goal?.outcome, result?.next).toBe("DONE");
      expect(result?.play?.latest).toMatchObject({ phase: "COMPLETED", quantity: { amount: 2 } });
      expect(asked.size).toBe(priorQuestions + 1);
      await phone.app.close();
      expect(await amounts(setup)).toEqual({
        supply: before.supply - 2,
        reserve: before.reserve + 2,
        ledger: before.ledger + 1,
      });
    } finally {
      await phone.app.close();
      for (const host of hosts) await host.stop();
    }
  },
  90_000,
);
