import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  PcCollectionReachDecisionSchema,
  PopulationWorkforceScopeSchema,
  populationLedgerKey,
  popWorkforceScopeKey,
  worldSceneClosureKey,
  type SourceFactRef,
  ProductionReserveSchema,
  WorldSceneClosureSchema,
  WorldSourceConditionSchema,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  PcCollectionAdapter,
  populationReconcileDeclaration,
  populationTemporalObject,
} from "@immortalis/engine";
import { bindHost, establishInitialPopulation, REFEREE_OP_KNOWN_PLACE } from "@immortalis/operator";
import {
  POPULATION_FIXTURE_EXTENSION,
  SYNTH_CAUSE_OWNER,
  entryEnvelope,
  exitEnvelope,
  register,
  registerKey,
  syntheticGroup,
  unit,
} from "@immortalis/testkit";
import { beforeAll, expect, it, vi } from "vitest";
import { bind } from "../support/chat-character.ts";
import { Chat, REFEREE, chatConfig } from "../support/chat-client.ts";
import { runCollectionOperation } from "../../apps/phone/src/collection-recovery.ts";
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
  COHORT_ID,
  LEDGER_ID,
  LOCUS_ID,
  openWitness,
  populationDoc,
  writePopulation,
} from "../support/initial-population.ts";
import { count, lose } from "../support/military-loss.ts";
import { muster } from "../support/military.ts";
import { startScriptedHost } from "../support/original-pc.ts";
import { scriptedTerminal } from "../support/operator.ts";

const at = (value: number) => ({ unit: "seconds", value });
const request = { amount: 2, until: "complete" };
const policy = routePolicy();
let ready: StrictSetup;

async function slotFor(setup: StrictSetup, travel = false) {
  const { campaignDir, operatorDir } = setup.dirs;
  const config = await chatConfig({
    campaignDir,
    operatorDir,
    campaignId: setup.campaignId,
    setupDir: join(operatorDir, "phone-setup"),
    scenarioFile: join(operatorDir, "scenario.json"),
    refereeHostIds: [SETUP_HOST, COLLECTION_HOST, ...(travel ? ["gm-travel"] : [])],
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

async function enrollCount(
  setup: StrictSetup,
  second = 5,
  previous = 0,
  consequenceSources: readonly SourceFactRef[] = [],
) {
  const witness = await openWitness(setup.dirs.campaignDir);
  const id = `recount-fixture-${second}`;
  try {
    const result = await witness.coordinator.registerObject({
      group_id: id,
      intent_id: id,
      cause: id,
      basis: "A Population count in the disposable test",
      secrecy: "local-operator-session",
      object: populationTemporalObject({
        objectId: id,
        ledgerId: LEDGER_ID,
        lastResolvedBasis: at(previous),
        nextBoundary: { boundary_id: `${id}-due`, at: at(second) },
        declaration: populationReconcileDeclaration({
          ledgerId: LEDGER_ID,
          resultId: id,
          cohortIds: [COHORT_ID],
          criteria: [],
          consequenceSources,
        }),
      }),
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

async function waitInChat(chat: Chat, from: number, to: number) {
  const waited = await stage(chat, "wait", { amount: to - from, unit: "seconds", clock: from });
  expect(waited.finished.data?.exit_code, waited.finished.text).toBe(0);
}

async function settled(chat: Chat) {
  let state = (await chat.call("play_status")).data;
  await expect
    .poll(
      async () => {
        state = (await chat.call("play_status")).data;
        return state?.goal?.outcome;
      },
      { timeout: 16_000 },
    )
    .toMatch(/^(DONE|RETURNED)$/);
  return state;
}

async function referee(base: string) {
  const chat = new Chat(base);
  expect((await chat.link("referee", { referee: REFEREE })).ok).toBe(true);
  await chat.init({});
  return chat;
}

type GatheringQuestion = { task_id: string; operation: string };
const filter = { host_id: COLLECTION_HOST };
async function questions(gm: Chat): Promise<GatheringQuestion[]> {
  const reply = await gm.call("referee_list_tasks", filter);
  expect(reply.isError, reply.text).toBe(false);
  return (reply.data?.tasks as GatheringQuestion[]).filter(
    (t) => t.operation === "PC_COLLECTION_REACH",
  );
}

async function question(gm: Chat) {
  let pending: GatheringQuestion[] = [];
  await expect
    .poll(
      async () => {
        pending = await questions(gm);
        return pending.length;
      },
      { timeout: 16_000 },
    )
    .toBe(1);
  const ref = { ...filter, task_id: pending[0]!.task_id };
  const reply = await gm.call("referee_get_task", ref);
  expect(reply.isError, reply.text).toBe(false);
  return { ref, document: reply.data };
}

async function coverage(setup: StrictSetup) {
  const campaign = await openSetup(setup);
  try {
    const facts = campaign.store.listFacts();
    const closure = facts.find((f) => WorldSceneClosureSchema.safeParse(f.value).success)!;
    const scope = facts.find((f) => PopulationWorkforceScopeSchema.safeParse(f.value).success)!;
    const old = (groupId: string) => campaign.store.committedGroupById!(groupId);
    const ledger = campaign.store.getFact(populationLedgerKey(LEDGER_ID))!;
    const scene = WorldSceneClosureSchema.parse(closure.value);
    const workforce = PopulationWorkforceScopeSchema.parse(scope.value);
    const rulings = facts.flatMap((f) => {
      const v = PcCollectionReachDecisionSchema.safeParse(f.value);
      return v.success ? [v.data.answer.ruling] : [];
    });
    expect(campaign.verify()).toEqual([]);
    return {
      pins: [
        scene.covered.population_ledgers.find((pin) => pin.fact_key === ledger.key)?.version,
        workforce.representations.find((pin) => pin.fact_key === ledger.key)?.version,
      ],
      closure: {
        key: closure.key,
        version: closure.version,
        value: closure.value,
        group: old(closure.provenance.group_id),
      },
      scope: {
        key: scope.key,
        version: scope.version,
        value: scope.value,
        group: old(scope.provenance.group_id),
      },
      ledger: ledger.version,
      rulings,
    };
  } finally {
    await campaign.close();
  }
}

const success = { words: "Two sacks come loose after six seconds.", duration: 6, yield: 2 };

it("refreshes both records once after several quiet counts, and keeps their original groups", async () => {
  const setup = cloneSetup(ready);
  const slot = await slotFor(setup);
  const before = await coverage(setup);
  for (const from of [0, 5, 10]) {
    await enrollCount(setup, from + 5, from);
    const phone = await run(slot, { pollMs: 45 });
    try {
      await waitInChat(phone.chat, from, from + 5);
    } finally {
      await phone.app.close();
    }
  }
  let phone = await run(slot, { pollMs: 45 });
  try {
    const gm = await referee(slot.base);
    expect((await phone.chat.call("gather", request)).isError).toBe(false);
    const task = await question(gm);
    expect(task.document?.workforce_question).toBeUndefined();
    expect(
      (await gm.call("referee_submit_decision", { ...task.ref, answer: success })).isError,
    ).toBe(false);
    expect((await settled(phone.chat))?.play?.latest?.phase).toBe("COMPLETED");
    await phone.app.close();
    const after = await coverage(setup);
    expect(after.pins).toEqual([before.ledger + 3, before.ledger + 3]);
    expect(after.closure.version).toBe(before.closure.version + 1);
    expect(after.scope.version).toBe(before.scope.version + 1);
    expect(after.rulings).toEqual([{ ...success, failed: false }]);
    const campaign = await openSetup(setup);
    try {
      for (const { group } of [before.closure, before.scope]) {
        expect(campaign.store.committedGroupById!(group!.group_id)).toEqual(group);
      }
    } finally {
      await campaign.close();
    }
    phone = await run(slot, { pollMs: 45 });
    expect((await phone.chat.call("play_status")).data?.play?.latest?.phase).toBe("COMPLETED");
  } finally {
    await phone.app.close();
  }
}, 120_000);

it("takes the original GM answer once after a recount between question and answer and two reopens", async () => {
  const setup = cloneSetup(ready);
  const slot = await slotFor(setup);
  const initial = await amounts(setup);
  // Run all the shipped chat handlers, with a short idle referee timeout for this disposable game.
  const start = () =>
    run(slot, {
      pollMs: 45,
      recovery: {
        runCollection: (config, pending, ...rest) =>
          runCollectionOperation(
            config,
            pending.command === "collect-continue"
              ? { ...pending, options: { ...pending.options, "referee-wait": "4" } }
              : pending,
            ...rest,
          ),
      },
    });
  let phone = await start();
  try {
    let gm = await referee(slot.base);
    expect((await phone.chat.call("gather", request)).isError).toBe(false);
    const sent = await question(gm);
    expect((await settled(phone.chat))?.play?.latest?.phase).toBe("COMMITTED");
    await phone.app.close();
    await enrollCount(setup);
    phone = await start();
    await waitInChat(phone.chat, 0, 5);
    await phone.app.close();
    phone = await start();
    gm = await referee(slot.base);
    expect((await question(gm)).ref).toEqual(sent.ref);
    const answer = { ...success, task_digest: sent.document?.context.digest };
    expect((await gm.call("referee_submit_decision", { ...sent.ref, answer })).isError).toBe(false);
    expect((await gm.call("referee_submit_decision", { ...sent.ref, answer })).text).toContain(
      "this task already has an answer",
    );
    await phone.app.close();
    phone = await start();
    gm = await referee(slot.base);
    expect((await phone.chat.call("gather", request)).isError).toBe(false);
    const result = await settled(phone.chat);
    expect(result?.play?.latest?.phase).toBe("COMPLETED");
    expect(result?.play?.time.value).toBe(11);
    expect(JSON.stringify(result)).not.toContain(success.words);
    expect(await questions(gm)).toEqual([]);
    expect((await coverage(setup)).rulings).toEqual([{ ...success, failed: false }]);
    expect(await amounts(setup)).toEqual({
      ledger: initial.ledger + 1,
      supply: initial.supply - 2,
      reserve: initial.reserve + 2,
    });
  } finally {
    await phone.app.close();
  }
}, 120_000);

async function deathCount(setup: StrictSetup) {
  const campaign = await openSetup(setup);
  try {
    expect(await muster(campaign.store, "crew", ["unit-01", "unit-04"], LEDGER_ID)).toMatchObject({
      ok: true,
    });
    expect(await lose(campaign.store, "fall-at-the-quay", "crew", ["unit-01"])).toMatchObject({
      ok: true,
    });
    expect(await count(campaign.store, "count-the-loss", at(10), LEDGER_ID)).toMatchObject({
      ok: true,
    });
  } finally {
    await campaign.close();
  }
}

it.each([false, true])(
  "asks once after a death, including a ruling that nobody can work (%s)",
  async (failed) => {
    const setup = cloneSetup(ready);
    const slot = await slotFor(setup);
    const initial = await amounts(setup);
    await enrollCount(setup);
    let phone = await run(slot, { pollMs: 45 });
    try {
      await waitInChat(phone.chat, 0, 5);
      await phone.app.close();
      await deathCount(setup);
      phone = await run(slot, { pollMs: 45 });
      await waitInChat(phone.chat, 5, 10);
      await phone.app.close();
      phone = await run(slot, { pollMs: 45 });
      const gm = await referee(slot.base);
      expect((await phone.chat.call("gather", request)).isError).toBe(false);
      const task = await question(gm);
      expect(task.document?.workforce_question).toMatch(
        /who can still do this work, and does it go on/,
      );
      expect(JSON.stringify(task.document?.sightings)).toContain("unit-04");
      expect(JSON.stringify(task.document?.sightings)).not.toContain("unit-01");
      const answer = failed
        ? {
            words: "It fails. Nobody can do the work. The death is private.",
            failed: true,
            duration: 0,
            yield: 0,
          }
        : {
            ...success,
            words: "The remaining work continues. Two sacks come loose after six seconds.",
          };
      expect((await gm.call("referee_submit_decision", { ...task.ref, answer })).isError).toBe(
        false,
      );
      const result = await settled(phone.chat);
      expect(result?.play?.latest?.phase).toBe(failed ? "FAILED" : "COMPLETED");
      expect(JSON.stringify(result)).not.toMatch(/unit-01|unit-04|death is private/);
      expect(await questions(gm)).toEqual([]);
      expect((await coverage(setup)).rulings).toEqual([{ ...answer, failed }]);
      expect(await amounts(setup)).toEqual({
        ledger: initial.ledger + 2,
        supply: initial.supply - (failed ? 0 : 2),
        reserve: initial.reserve + (failed ? 0 : 2),
      });
      if (failed) await waitInChat(phone.chat, 10, 11);
    } finally {
      await phone.app.close();
    }
  },
  120_000,
);

it("rejects an altered saved scene before it can award anything through chat", async () => {
  const setup = cloneSetup(ready);
  const slot = await slotFor(setup);
  const journal = join(setup.dirs.campaignDir, "journal.jsonl");
  const original = readFileSync(journal, "utf8");
  const scene = (await coverage(setup)).closure.group!;
  const text = JSON.stringify(scene.writes[0]!.value);
  expect(original).toContain(text);
  writeFileSync(journal, original.replace(text, text.replace("UNENCUMBERED", "COUNTERFEIT")));
  expect(
    (await CanonicalCampaign.open(setup.dirs.campaignDir, { buildId: "recount-damage-check" })).ok,
  ).toBe(false);
  const phone = await run(slot, { pollMs: 45 });
  try {
    const gm = await referee(slot.base);
    const sent = await phone.chat.call("gather", request);
    expect(sent.isError || (await settled(phone.chat))?.goal?.outcome !== "DONE").toBe(true);
    expect(await questions(gm)).toEqual([]);
  } finally {
    await phone.app.close();
  }
}, 60_000);

it("asks the GM about a departure and an arrival without putting the newcomer to work", async () => {
  const setup = cloneSetup(ready);
  const slot = await slotFor(setup);
  const dir = setup.dirs.campaignDir;
  // Testkit supplies the causal owner of migration. The shipped Population close and chat handlers consume it.
  const installed = vi.mocked(CanonicalCampaign.open).getMockImplementation()!;
  const opener = vi
    .mocked(CanonicalCampaign.open)
    .mockImplementation((path, options) =>
      installed(
        path,
        path === dir ? { ...options, extension: POPULATION_FIXTURE_EXTENSION } : options,
      ),
    );
  try {
    const campaign = await openSetup(setup);
    try {
      const envelopes = [
        exitEnvelope("left", "unit-01", at(3), "REVERSIBLE_MEMBERSHIP_EXIT", LEDGER_ID),
        entryEnvelope("arrived", unit("unit-new", LOCUS_ID, LOCUS_ID), at(3), LEDGER_ID),
      ];
      const receipt = await campaign.store.commit(
        syntheticGroup(
          setup.campaignId,
          SYNTH_CAUSE_OWNER,
          901,
          registerKey(LEDGER_ID),
          register(LEDGER_ID, envelopes),
          0,
        ),
      );
      expect(receipt, JSON.stringify(receipt)).toMatchObject({ ok: true });
    } finally {
      await campaign.close();
    }
    await enrollCount(setup, 5, 0, [
      { owner: SYNTH_CAUSE_OWNER, fact_key: registerKey(LEDGER_ID) },
    ]);
    let phone = await run(slot, { pollMs: 45 });
    try {
      await waitInChat(phone.chat, 0, 5);
      await phone.app.close();
      phone = await run(slot, { pollMs: 45 });
      const gm = await referee(slot.base);
      expect((await phone.chat.call("gather", request)).isError).toBe(false);
      const task = await question(gm);
      expect(task.document?.workforce_question).toMatch(
        /Leave any newcomers for the player to choose/,
      );
      expect(JSON.stringify(task.document?.sightings)).toContain("unit-new");
      expect(JSON.stringify(task.document?.sightings)).not.toContain("unit-01");
      const ruling = { ...success, words: "The newcomer watches. The character gathers alone." };
      expect(
        (await gm.call("referee_submit_decision", { ...task.ref, answer: ruling })).isError,
      ).toBe(false);
      const result = await settled(phone.chat);
      expect(result?.play?.latest).toMatchObject({ phase: "COMPLETED", quantity: { amount: 2 } });
      expect(JSON.stringify(result)).not.toMatch(/unit-new|The newcomer watches/);
      expect(await questions(gm)).toEqual([]);
      expect((await coverage(setup)).rulings).toEqual([{ ...ruling, failed: false }]);
      const witness = await openSetup(setup);
      try {
        expect(
          witness.store.listFacts().some((f) => f.key === `population/${LEDGER_ID}/commitments`),
        ).toBe(false);
      } finally {
        await witness.close();
      }
    } finally {
      await phone.app.close();
    }
  } finally {
    opener.mockImplementation(installed);
  }
}, 120_000);

it("keeps the second place's records separate, and shows the existing limit on returning", async () => {
  const setup = cloneSetup(ready);
  const slot = await slotFor(setup, true);
  const campaign = await openSetup(setup);
  const second = campaign.store.listFacts().flatMap((f) => {
    const source = WorldSourceConditionSchema.safeParse(f.value).data;
    return source && source.locality.locus.entity_id !== LOCUS_ID ? [{ f, source }] : [];
  })[0]!;
  const world_id = second.source.locality.world.entity_id;
  const locus_id = second.source.locality.locus.entity_id;
  const keys = [worldSceneClosureKey(world_id, locus_id), popWorkforceScopeKey(world_id, locus_id)];
  const records = (state: CanonicalCampaign) => keys.map((key) => state.store.getFact(key));
  let before: ReturnType<typeof records>;
  try {
    const adapter = new PcCollectionAdapter(campaign.store);
    const pub = (name: string) => ({
      world_id,
      locus_id,
      group_id: name,
      intent_id: name,
      cause: name,
      basis: "Test author of the second place",
      secrecy: "local-operator-session",
    });
    expect(
      await adapter.establishSceneClosure({
        ...pub("second-scene"),
        domain: { designation: "The flats", topology: "One open shore" },
        closure: { statement: "The shore holds only what the owner records." },
        source_rights: [{ source_fact_key: second.f.key, ground: "Nothing bars this source." }],
      }),
    ).toMatchObject({ ok: true });
    expect(
      await adapter.establishWorkforceScope({
        ...pub("second-workforce"),
        scope: { statement: "Account for the representations at the flats." },
      }),
    ).toMatchObject({ ok: true });
    before = records(campaign);
  } finally {
    await campaign.close();
  }
  await enrollCount(setup);
  expect(
    await bindHost({
      stateDir: slot.operatorDir,
      campaignId: setup.campaignId,
      operatorUid: process.getuid!(),
      hostId: "gm-travel",
      operations: [REFEREE_OP_KNOWN_PLACE],
    }),
  ).toMatchObject({ ok: true });
  const travel = startScriptedHost(
    setup.dirs,
    (task) =>
      task.operation === REFEREE_OP_KNOWN_PLACE
        ? { verdict: "MATCH", reason: "The words mean the flats down the plank walk." }
        : null,
    "gm-travel",
  );
  const phone = await run(slot, { pollMs: 45 });
  try {
    await waitInChat(phone.chat, 0, 5);
    const gm = await referee(slot.base);
    await phone.chat.call("gather", request);
    const task = await question(gm);
    expect(
      (await gm.call("referee_submit_decision", { ...task.ref, answer: success })).isError,
    ).toBe(false);
    expect((await settled(phone.chat))?.play?.latest?.phase).toBe("COMPLETED");
    const witness = await openSetup(setup);
    try {
      expect(records(witness)).toEqual(before);
    } finally {
      await witness.close();
    }
    const leaving = await stage(phone.chat, "go_to_known_place", {
      words: "the flats down the plank walk",
    });
    expect(leaving.finished.data?.exit_code, leaving.finished.text).toBe(0);
    const arrived = await stage(phone.chat, "finish_journey");
    expect(arrived.finished.data?.exit_code, arrived.finished.text).toBe(0);
    const position = (await phone.chat.call("get_play_context")).data?.briefing?.out_of_character
      ?.position;
    expect(position).toMatch(/at .*reed flats/i);
    // This build has one journey slot. A second chat trip cannot exercise the return.
    const back = await stage(phone.chat, "go_to_known_place", {
      words: "back to the starting courtyard",
    });
    expect(back.finished.data?.exit_code, back.finished.text).not.toBe(0);
    expect(
      (await phone.chat.call("get_play_context")).data?.briefing?.out_of_character?.position,
    ).toBe(position);
  } finally {
    await phone.app.close();
    await travel.stop();
  }
}, 120_000);
