// T1 mechanism: a scripted chat client and referee use the configured exchange and real owners.
import { expect, it } from "vitest";
import {
  ExistenceContractSchema,
  PLAYER_CHARACTER_BINDING_KEY,
  PcCollectionCycleAttestationSchema,
  PcCollectionMechanismSchema,
  ProductionPcCollectionWorkSchema,
  ProductionReserveSchema,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  WorldSourceConditionSchema,
  type PcCollectionCycleTask,
} from "@immortalis/contracts";
import { PcCollectionAdapter, pcCollectionMechanismViolation } from "@immortalis/engine";
import {
  ACTUATOR,
  DECLARATION,
  HANDLING,
  MOMENT,
  TRAVERSAL,
  UNIT,
  cloneSlot,
  openOrdinary,
  preparation,
  resumed,
  routePolicy,
  stage,
  started,
  status,
  type Slot,
} from "../support/chat-route.ts";
import { colPublication, hostAnswer } from "../support/pc-collection.ts";

const WORD_CYCLE = "one handful every seven seconds";
const DURATION = { value: 7, unit: UNIT };
const PREPARATION = { ...preparation(WORD_CYCLE), cycle_value: DURATION.value };
const ALTERNATIVES = [
  "one handful every eight seconds",
  "one handful every seven minutes",
  "one handful every about seven seconds",
  "one handful every seven or eight seconds",
  "one handful every seven seconds or eight minutes",
  "one handful every seven seconds; one handful every eight seconds",
];

const character = (clause: string) => ({
  embodiment: `One ordinary human body; ${ACTUATOR}; ${clause}; ${TRAVERSAL}`,
});

const answer = (task: PcCollectionCycleTask, positive: boolean) => ({
  task_digest: task.digest,
  reading: positive ? "ONE_SAME_FORM_UNIT_ONE_SERIAL_CYCLE" : "NOT_ESTABLISHED",
  actuator_ground: ACTUATOR,
  cycle_ground: task.authored_cycle_quote,
  grounds: [ACTUATOR],
});

const setupPolicy = routePolicy();

async function readCampaign(s: Slot) {
  const campaign = await openOrdinary(s.campaignDir);
  try {
    const store = campaign.store;
    const facts = store.listFacts();
    const ofKind = (facet: string) => facts.filter((fact) => fact.facet === facet);
    const contract = ofKind("existence_contract");
    const mechanism = facts.filter((fact) => fact.key.includes("/collection-mechanism/"));
    const attestations = facts.filter((fact) => fact.key.includes("/collection-attestation/"));
    const work = facts.filter((fact) => fact.key.startsWith("production/pc-collection-work/"));
    const reserves = facts.filter((fact) => fact.key.startsWith("production/reserve/"));
    const source = store.getFact("world/world-courtyard/source/src-loose-stones")!;
    const clock = store.getFact(TEMPORAL_STATE_KEY)!;
    return {
      head: store.head(),
      worldCount: ofKind("world_profile").length,
      contract: contract.map((fact) => ExistenceContractSchema.parse(fact.value)),
      binding: facts.filter((fact) => fact.key === PLAYER_CHARACTER_BINDING_KEY),
      clarifications: facts.filter((fact) =>
        /\/(?:intrinsic|delegated)-clarification\//.test(fact.key),
      ),
      mechanism: mechanism.map((fact) => PcCollectionMechanismSchema.parse(fact.value)),
      attestations: attestations.map((fact) =>
        PcCollectionCycleAttestationSchema.parse(fact.value),
      ),
      attestationGroup: attestations[0]
        ? store.committedGroup(attestations[0].provenance.intent_id)
        : null,
      work: work.map((fact) => ProductionPcCollectionWorkSchema.parse(fact.value)),
      receipts: [...attestations, ...work, source, clock, ...reserves].map((fact) => {
        const receipt = store.lookupReceipt(fact.provenance.intent_id);
        expect(receipt, fact.key).toMatchObject({
          outcome: "COMMITTED",
          group_id: fact.provenance.group_id,
        });
        return receipt;
      }),
      clock: TemporalStateSchema.parse(clock.value).canonical_time,
      source: WorldSourceConditionSchema.parse(source.value).recoverable.amount,
      reserve: reserves.map((fact) => ProductionReserveSchema.parse(fact.value).quantity.amount),
    };
  } finally {
    await campaign.close();
  }
}

it("qualifies and uses the original seven-second words once, after a separate action request, across cold reopen", async () => {
  const delivered: PcCollectionCycleTask[] = [];
  const policy: typeof setupPolicy = (doc) => {
    if (doc.operation !== "PC_COLLECTION_CYCLE") return setupPolicy(doc);
    const task = doc.context as PcCollectionCycleTask;
    delivered.push(task);
    return answer(task, true);
  };
  const original = await started({ characterWords: character(WORD_CYCLE), policy });
  try {
    await stage(original.chat, "establish_character_location");
    await stage(original.chat, "state_starting_moment", MOMENT);
    const planned = (await status(original.chat)).route;
    expect(planned.next.tool).toBe("propose_collection_preparation");
    expect(planned.next.ask_the_player.join(" ")).not.toMatch(/duration|handling cycle/);
    const prep = await stage(original.chat, "propose_collection_preparation", PREPARATION);
    expect(prep.finished.isError, prep.finished.text).toBe(false);
    expect(prep.finished.data.exit_code).toBe(0);
    expect(prep.finished.elicited).toEqual([]);
    expect((await status(original.chat)).route.stages).toContainEqual({
      stage: "handling_duration",
      state: "NOT_NEEDED",
    });
    expect(
      (await stage(original.chat, "declare_closed_setting", DECLARATION)).finished.data.exit_code,
    ).toBe(0);
  } finally {
    await original.stop();
  }

  const before = await readCampaign(original.s);
  expect(before).toMatchObject({
    worldCount: 1,
    contract: [
      {
        embodiment_topology: {
          statement: character(WORD_CYCLE).embodiment,
          provenance: "PLAYER-AUTHORED",
        },
      },
    ],
    clarifications: [],
    mechanism: [
      {
        authored_from: { claims: [{ section: "embodiment_topology", index: 0 }] },
        cycle: { authored_quote: WORD_CYCLE, duration: DURATION },
      },
    ],
    attestations: [],
    work: [],
    clock: { value: MOMENT.value, unit: UNIT },
    source: 12,
    reserve: [0],
  });
  expect(before.binding).toHaveLength(1);
  const mechanism = before.mechanism[0]!;
  const copy = await cloneSlot(original.s);
  const campaign = await openOrdinary(original.s.campaignDir);
  try {
    const adapter = new PcCollectionAdapter(campaign.store);
    const { pc_id, mechanism_id } = mechanism;
    const task = adapter.cycleTask(pc_id, mechanism_id)!;
    expect(
      await adapter.attestCycle({ pc_id, mechanism_id, answer: answer(task, true) }),
    ).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining("authenticated cycle reading") },
    });
    const stale = structuredClone(mechanism);
    stale.authored_from.contract.version++;
    const mechanismKey = task.mechanism.fact_key;
    const facts = new Map(campaign.store.listFacts().map((fact) => [fact.key, fact]));
    const check = (candidate: typeof mechanism) =>
      pcCollectionMechanismViolation(mechanismKey, candidate, facts);
    expect(check(stale)).toContain("committed version");
    expect(
      check({
        ...mechanism,
        cycle: { ...mechanism.cycle, authored_quote: "one stone every seven seconds" },
      }),
    ).toContain("verbatim quotation");
    expect(
      check({
        ...mechanism,
        authored_from: {
          ...mechanism.authored_from,
          claims: [{ section: "embodiment_topology", index: 1 }],
        },
      }),
    ).toContain("accepted claim");
    expect(
      check({
        ...mechanism,
        cycle: { ...mechanism.cycle, duration: { ...DURATION, unit: "seconds" } },
      }),
    ).toContain("canonical time unit");
  } finally {
    await campaign.close();
  }

  const r = await resumed(original.s, { policy });
  try {
    const setup = await stage(r.chat, "finish_collection_setup");
    expect(setup.finished.data.exit_code, setup.finished.text).toBe(0);
    expect(setup.finished.elicited).toEqual([]);
    expect(new Set(delivered.map((task) => task.digest)).size).toBe(1);
    expect(delivered[0]).toMatchObject({ authored_cycle_quote: WORD_CYCLE, cycle: DURATION });
    expect(await readCampaign(r.s)).toMatchObject({ source: 12, reserve: [0], work: [] });
    for (const [tool, args] of [
      ["collect", { amount: 1 }],
      ["continue_collection", {}],
      ["finish_collection", {}],
    ] as const) {
      const action = await stage(r.chat, tool, args);
      expect(action.finished.data.exit_code, action.finished.text).toBe(0);
      expect(action.finished.elicited).toEqual([]);
    }
  } finally {
    await r.stop();
  }

  const earned = await readCampaign(original.s);
  expect(earned).toMatchObject({
    worldCount: 1,
    contract: before.contract,
    binding: before.binding,
    clarifications: [],
    mechanism: before.mechanism,
    attestations: [
      {
        cycle_ground: WORD_CYCLE,
        task_digest: delivered[0]!.digest,
        temporal_hook: { per_cycle: DURATION },
      },
    ],
    work: [
      {
        derivation: {
          cycles: 1,
          per_cycle: DURATION,
          causal_duration: DURATION,
          completes_at: { unit: UNIT, value: MOMENT.value + DURATION.value },
        },
      },
    ],
    clock: { value: MOMENT.value + DURATION.value, unit: UNIT },
    source: 11,
    reserve: [1],
  });

  // The actual owner group is rejected on an identical pre-attestation save outside the authenticated publication.
  const forged = await openOrdinary(copy.campaignDir);
  try {
    expect(earned.attestationGroup).not.toBeNull();
    expect(await forged.store.commit(earned.attestationGroup)).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining("authenticated cycle reading") },
    });
  } finally {
    await forged.close();
  }

  const deliveredBeforeRetry = delivered.length;
  const retry = await resumed(original.s, { policy });
  try {
    for (const [tool, args] of [
      ["propose_collection_preparation", PREPARATION],
      ["finish_collection_setup", {}],
      ["finish_collection", {}],
    ] as const) {
      const repeated = await stage(retry.chat, tool, args);
      expect(repeated.finished.elicited).toEqual([]);
    }
  } finally {
    await retry.stop();
  }
  expect(delivered).toHaveLength(deliveredBeforeRetry);
  expect(await readCampaign(original.s)).toEqual(earned);
}, 180_000);

it.each(ALTERNATIVES)(
  "refuses to project mismatched or qualified author wording: %s",
  async (words) => {
    const r = await started({ characterWords: character(words) });
    try {
      await stage(r.chat, "establish_character_location");
      await stage(r.chat, "state_starting_moment", MOMENT);
      const wrong = await stage(r.chat, "propose_collection_preparation", {
        ...PREPARATION,
        cycle_quote: words.includes("seven seconds") ? "seven seconds" : words,
      });
      expect(wrong.finished.isError, wrong.finished.text).toBe(true);
      expect(wrong.finished.text).toContain("The requested gathering setup step did not start");
      expect(wrong.finished.elicited).toEqual([]);
      expect((await readCampaign(r.s)).mechanism).toEqual([]);
    } finally {
      await r.stop();
    }
  },
  120_000,
);

it("a literal duration elsewhere in the baseline gives no collection without a positive semantic reading", async () => {
  const unrelated = "Opening my eyes takes seven seconds";
  const r = await started({
    characterWords: character(unrelated),
    policy: (doc) =>
      doc.operation === "PC_COLLECTION_CYCLE"
        ? answer(doc.context as PcCollectionCycleTask, false)
        : setupPolicy(doc),
  });
  try {
    await stage(r.chat, "establish_character_location");
    await stage(r.chat, "state_starting_moment", MOMENT);
    const prepare = await stage(r.chat, "propose_collection_preparation", {
      ...PREPARATION,
      cycle_quote: unrelated,
    });
    expect(prepare.finished.data.exit_code, prepare.finished.text).toBe(0);
    await stage(r.chat, "declare_closed_setting", DECLARATION);
    const finish = await stage(r.chat, "finish_collection_setup");
    expect(finish.finished.data.result.status).toBe("FINISH_NOT_ATTESTED");
    expect((await r.chat.call("collect", { amount: 1 })).isError).toBe(true);
    expect(await readCampaign(r.s)).toMatchObject({
      attestations: [],
      work: [],
      source: 12,
      reserve: [0],
      clock: { value: MOMENT.value, unit: UNIT },
    });
  } finally {
    await r.stop();
  }
}, 120_000);

it("the established reach refusal withholds output and elapsed time with word-duration setup", async () => {
  const r = await started({
    characterWords: character(WORD_CYCLE),
    mutateSetting: (doc) => {
      doc.source.access_facts = [
        {
          aspect: "reach",
          statement: "All stones lie behind a sealed solid barrier with no opening",
        },
      ];
    },
    policy: (doc) => {
      if (doc.operation === "PC_COLLECTION_CYCLE")
        return answer(doc.context as PcCollectionCycleTask, true);
      if (doc.operation === "PC_COLLECTION_REACH")
        return hostAnswer(doc.context, "CLOSED", "UNABLE_TO_PASS");
      return setupPolicy(doc);
    },
  });
  try {
    await stage(r.chat, "establish_character_location");
    await stage(r.chat, "state_starting_moment", MOMENT);
    await stage(r.chat, "propose_collection_preparation", PREPARATION);
    await stage(r.chat, "declare_closed_setting", DECLARATION);
    expect((await stage(r.chat, "finish_collection_setup")).finished.data.exit_code).toBe(0);
    await stage(r.chat, "collect", { amount: 1 });
    await stage(r.chat, "continue_collection");
    expect(await readCampaign(r.s)).toMatchObject({
      work: [],
      source: 12,
      reserve: [0],
      clock: { value: MOMENT.value, unit: UNIT },
    });
  } finally {
    await r.stop();
  }
}, 120_000);

it("a literal cycle cannot replace missing World-State source access evidence", async () => {
  const r = await started({
    characterWords: character(WORD_CYCLE),
    mutateSetting: (doc) => {
      doc.source.access_facts = [];
    },
  });
  try {
    await stage(r.chat, "establish_character_location");
    await stage(r.chat, "state_starting_moment", MOMENT);
    const prep = await stage(r.chat, "propose_collection_preparation", PREPARATION);
    expect(prep.finished.isError).toBe(true);
    expect(prep.finished.text).toContain("no physical access fact for its source");
    expect(await readCampaign(r.s)).toMatchObject({
      mechanism: [],
      work: [],
      source: 12,
      reserve: [],
    });
  } finally {
    await r.stop();
  }
}, 120_000);

it("the original word duration cannot supply a missing referee grant", async () => {
  const r = await started({ characterWords: character(WORD_CYCLE), which: ["setup"] });
  try {
    await stage(r.chat, "establish_character_location");
    await stage(r.chat, "state_starting_moment", MOMENT);
    const prep = await stage(r.chat, "propose_collection_preparation", PREPARATION);
    expect(prep.finished.data.exit_code, prep.finished.text).toBe(0);
    await stage(r.chat, "declare_closed_setting", DECLARATION);
    const finish = await stage(r.chat, "finish_collection_setup");
    expect(finish.finished.isError).toBe(true);
    expect(finish.finished.text).toMatch(/no .*referee|referee.*not bound/i);
    expect((await r.chat.call("collect", { amount: 1 })).isError).toBe(true);
    expect(await readCampaign(r.s)).toMatchObject({
      attestations: [],
      work: [],
      source: 12,
      reserve: [0],
    });
  } finally {
    await r.stop();
  }
}, 120_000);

it("an accepted R-5 closure remains the route for that cycle", async () => {
  const unrelated = "Opening my eyes takes seven seconds";
  const r = await started({ characterWords: character(unrelated) });
  try {
    await stage(r.chat, "establish_character_location");
    await stage(r.chat, "state_starting_moment", MOMENT);
    const clarification = await stage(r.chat, "state_handling_duration", { words: HANDLING });
    expect(clarification.finished.data.exit_code, clarification.finished.text).toBe(0);
    const branch = await stage(r.chat, "propose_collection_preparation", {
      ...PREPARATION,
      cycle_quote: unrelated,
    });
    expect(branch.finished.isError).toBe(true);
    const original = await stage(r.chat, "propose_collection_preparation", preparation(HANDLING));
    expect(original.finished.data.exit_code, original.finished.text).toBe(0);
    const kept = await readCampaign(r.s);
    expect(kept.clarifications).toHaveLength(1);
    expect(kept.mechanism[0]?.cycle.authored_quote).toBe(HANDLING);
  } finally {
    await r.stop();
  }
}, 120_000);

it("rejects two literal durations for the same action across different units", async () => {
  const delivered: PcCollectionCycleTask[] = [];
  const r = await started({
    characterWords: character(`${WORD_CYCLE}; one handful every eight minutes`),
    policy: (doc) => {
      if (doc.operation !== "PC_COLLECTION_CYCLE") return setupPolicy(doc);
      const task = doc.context as PcCollectionCycleTask;
      delivered.push(task);
      return answer(task, true);
    },
  });
  try {
    await stage(r.chat, "establish_character_location");
    await stage(r.chat, "state_starting_moment", MOMENT);
    const before = await readCampaign(r.s);
    const prep = await stage(r.chat, "propose_collection_preparation", PREPARATION);
    expect(prep.finished.isError, prep.finished.text).toBe(true);
    expect(prep.finished.text).toContain("The requested gathering setup step did not start");
    expect(prep.finished.elicited).toEqual([]);

    const campaign = await openOrdinary(r.s.campaignDir);
    try {
      const adapter = new PcCollectionAdapter(campaign.store);
      const pc_id = before.contract[0]!.pc_id;
      const direct = await adapter.establishMechanism({
        ...colPublication(91801),
        mechanism: {
          pc_id,
          mechanism_id: "cross-unit-cycle",
          claims: [{ section: "embodiment_topology", index: 0 }],
          actuator: { statement: ACTUATOR },
          traversal: { statement: TRAVERSAL },
          cycle_duration: DURATION,
          cycle_quote: WORD_CYCLE,
        },
      });
      expect(direct).toMatchObject({
        ok: false,
        error: { message: expect.stringContaining("quoted authored words") },
      });
      expect(adapter.cycleTask(pc_id, "cross-unit-cycle")).toBeUndefined();
    } finally {
      await campaign.close();
    }

    expect((await stage(r.chat, "finish_collection_setup")).finished.isError).toBe(true);
    expect((await r.chat.call("collect", { amount: 1 })).isError).toBe(true);
    expect(delivered).toEqual([]);
    expect(await readCampaign(r.s)).toEqual(before);
  } finally {
    await r.stop();
  }
}, 120_000);

it("keeps a different action's literal duration in the same accepted claim", async () => {
  const words = `${WORD_CYCLE}; one stretch every eight minutes`;
  const r = await started({
    characterWords: character(words),
    policy: (doc) =>
      doc.operation === "PC_COLLECTION_CYCLE"
        ? answer(doc.context as PcCollectionCycleTask, true)
        : setupPolicy(doc),
  });
  try {
    await stage(r.chat, "establish_character_location");
    await stage(r.chat, "state_starting_moment", MOMENT);
    const prep = await stage(r.chat, "propose_collection_preparation", PREPARATION);
    expect(prep.finished.data?.exit_code, prep.finished.text).toBe(0);
    await stage(r.chat, "declare_closed_setting", DECLARATION);
    const finish = await stage(r.chat, "finish_collection_setup");
    expect(finish.finished.data?.exit_code, finish.finished.text).toBe(0);
    expect(await readCampaign(r.s)).toMatchObject({
      contract: [{ embodiment_topology: { statement: character(words).embodiment } }],
      attestations: [{ cycle_ground: WORD_CYCLE, temporal_hook: { per_cycle: DURATION } }],
    });
  } finally {
    await r.stop();
  }
}, 120_000);
