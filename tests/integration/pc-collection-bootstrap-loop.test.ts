/* eslint-disable @typescript-eslint/no-explicit-any -- tests read raw facts and scripted-host documents */
// The ORIGINAL-CAMPAIGN BOOTSTRAP and the first consequential loop, driven by the shipped operator commands only — NO testkit owner
// setup, no direct adapter call to establish anything: initialize-time (the author's starting chronology) → prepare-collection (an
// accepted claim projected, an empty Reserve, the physical basis) → declare-closed-setting (the author's closed domain; the owners
// derive the coverage) → attest-cycle → collect → collect-continue → collect-finish → the receipt → reopen → another choice.
//
// WHAT THIS IS NOT: the referee and every console line are SCRIPTED by this test (plumbing only). It proves the mechanism, the
// ordering and the falsifying negatives; it is NOT a real player's choice, NOT a real GM's reading, and NOT First Playable evidence.
// A real transcript needs the Sovereign/player at the console and a connected GM through the authenticated exchange.
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { collectionObservationBroker } from "../../apps/phone/src/collection-observation.ts";
import {
  type FileCampaignStore,
  PcCapabilityAdapter,
  PcCollectionAdapter,
  openCollectionObservation,
  openDevelopmentJudgment,
  refereeHostKeyDigest,
  type CanonicalCampaign,
} from "@immortalis/engine";
import {
  REFEREE_OP_PC_COLLECTION_EXECUTION,
  pcExistenceContractKey,
  refereeDecisionKey,
  REFEREE_OP_I002_DEVELOPMENT,
} from "@immortalis/contracts";
import {
  addressedStoreGroup,
  earnedNativeCollection,
} from "../../packages/engine/src/pc-collection/native-finish.ts";
import {
  attestCycle,
  bindHost,
  readConfig,
  pendingTasks,
  readTask,
  publishRefereeDocument,
  submitDecision,
  vouchedDecision,
  collect,
  collectContinue,
  collectFinish,
  declareClosedSetting,
  initializeTime,
  pcTargetAdvance,
  prepareCollection,
  reconcile,
} from "@immortalis/operator";
import {
  ACCESS,
  LOCALITY_CAMPAIGN,
  LOCUS_ID,
  SOURCE_KEY,
  SOURCE_UNIT,
  WORLD_ID,
  openOrdinary,
} from "../support/locality.ts";
import { BASIS, PC_ID, PC_WORDS, observationCampaign, redScene } from "../support/observation.ts";
import {
  ACTUATOR_WORDS,
  TRAVERSAL_CANNOT,
  cycleAnswer,
  cycleWords,
  hostAnswer,
} from "../support/pc-collection.ts";
import { SALT, SALT_TAU, TAU_UNIT, decideOutcome } from "../support/pc-collection-original.ts";
import { ctxOf, fixedIds, openSession, scriptedTerminal } from "../support/operator.ts";

const fileOf = (c: unknown, mode = 0o600): string => {
  const path = join(mkdtempSync(join(tmpdir(), "immortalis-bootstrap-")), "setup.json");
  writeFileSync(path, JSON.stringify(c));
  chmodSync(path, mode);
  return path;
};
const chronology = {
  format: "immortalis-starting-chronology",
  format_version: 1,
  time: { unit: BASIS.unit, value: BASIS.value },
  statement: "SYNTHETIC FIXTURE: the morning the salt crew first reached the pans",
};
const preparation = {
  format: "immortalis-collection-preparation",
  format_version: 1,
  mechanism: {
    pc_id: PC_ID,
    mechanism_id: SALT.mechanism,
    claims: [{ section: "embodiment_topology", index: 0 }],
    actuator: { statement: ACTUATOR_WORDS },
    traversal: { statement: TRAVERSAL_CANNOT },
    cycle_duration: TAU_UNIT,
    cycle_quote: cycleWords(TAU_UNIT),
  },
  extraction_basis: {
    basis_id: SALT.basis,
    world_id: WORLD_ID,
    source_key: SOURCE_KEY,
    material_class: SALT.material,
    unit: SOURCE_UNIT,
    relies_on: { ...ACCESS },
  },
  reserve: {
    reserve_id: SALT.reserve,
    material_class: SALT.material,
    quantity: { amount: 0, unit: SOURCE_UNIT },
    condition: "dry",
    world_id: WORLD_ID,
    locus_id: LOCUS_ID,
  },
};
const declaration = {
  format: "immortalis-closed-setting-declaration",
  format_version: 1,
  world_id: WORLD_ID,
  locus_id: LOCUS_ID,
  domain: {
    designation: "SYNTHETIC FIXTURE: the salt pans",
    topology: "SYNTHETIC FIXTURE: one pan ringed by cliffs; no passage in or out",
  },
  closure: {
    statement:
      "SYNTHETIC FIXTURE: nothing else acts on the pans beyond what the owners cover; no autonomous process is declared.",
  },
  source_rights: [
    {
      source_key: SOURCE_KEY,
      ground:
        "SYNTHETIC FIXTURE: the loose salt on the pans is held by no one; no claim on it is established.",
    },
  ],
  workforce_scope: {
    statement:
      "SYNTHETIC FIXTURE: the representations held, if any, are all that account workforce for the pans.",
  },
};
const INPUT = (amount: number) => ({
  source: { world_id: WORLD_ID, source_key: SOURCE_KEY },
  reserve_id: SALT.reserve,
  quantity: { amount, unit: SOURCE_UNIT },
  mechanism_id: SALT.mechanism,
  basis_id: SALT.basis,
});
const gm = async (task: Parameters<typeof hostAnswer>[0]) =>
  hostAnswer(task, "OPEN", "NOT_AT_ISSUE");
const cycleHost = async (task: any) => cycleAnswer(task);
const amountOf = (c: CanonicalCampaign) =>
  (c.store.getFact(`world/${WORLD_ID}/source/${SOURCE_KEY}`)!.value as any).recoverable.amount;
const reserveOf = (c: CanonicalCampaign) =>
  (c.store.getFact(`production/reserve/${SALT.reserve}`)!.value as any).quantity.amount;
const open = (dirs: { campaignDir: string; operatorDir: string }) =>
  openSession(dirs, { expectedCampaignId: LOCALITY_CAMPAIGN });

describe("the original-campaign bootstrap and the first consequential loop, by the shipped commands only", () => {
  it("a campaign begins with NO canonical time; every step is a separate, confirmed, owner-derived act; the loop then runs to a conserved, observable consequence and survives reopen", async () => {
    const embodiment = `${PC_WORDS.embodiment}; ${ACTUATOR_WORDS}; ${cycleWords(TAU_UNIT)}; ${TRAVERSAL_CANNOT}`;
    const { dirs } = await observationCampaign({ time: false, words: { embodiment } });
    const s = await open(dirs);
    const head = () => s.campaign.store.head().state_sha256;
    const confirm = (id: string) => ctxOf(s, scriptedTerminal("confirm"), fixedIds(id));

    // 0. nothing can be prepared or declared without the origin of time; nothing is written
    const begin = head();
    expect((await prepareCollection(confirm("p0"), fileOf(preparation))).status).toBe(
      "UNAVAILABLE",
    );
    expect((await declareClosedSetting(confirm("d0"), fileOf(declaration))).status).toBe(
      "UNAVAILABLE",
    );
    expect(head()).toBe(begin);

    // 1. the author states the starting chronology, once
    expect((await initializeTime(confirm("t0"), fileOf(chronology))).status).toBe(
      "TIME_ESTABLISHED",
    );

    // 2. the physical preparation (an accepted claim projected, an EMPTY reserve, the basis): no material, no right, no scene
    expect((await prepareCollection(confirm("p1"), fileOf(preparation))).status).toBe(
      "COLLECTION_COMMITTED",
    );
    expect(reserveOf(s.campaign)).toBe(0);
    expect(amountOf(s.campaign)).toBe(120);

    // 3. the exact act is not offered until the cycle is attested; nothing is asked of the player
    const unattested = scriptedTerminal("confirm");
    expect((await collect(ctxOf(s, unattested, fixedIds("c0")), INPUT(3))).status).toBe(
      "UNAVAILABLE",
    );
    expect(unattested.asked()).toBe(0);
    expect(
      (
        await attestCycle(
          { ...ctxOf(s, scriptedTerminal()), attestHost: cycleHost },
          { mechanism_id: SALT.mechanism },
        )
      ).status,
    ).toBe("COLLECTION_COMMITTED");

    // 4. the player's own confirmed attempt is committed (a willingness only)…
    expect((await collect(confirm("c1"), INPUT(3))).status).toBe("COLLECTION_COMMITTED");
    // …but with no closed-setting declaration the scene is not established: the reading is never asked for, nothing starts
    const before = head();
    expect((await collectContinue({ ...ctxOf(s, scriptedTerminal()), reachHost: gm })).status).toBe(
      "UNAVAILABLE",
    );
    expect(head()).toBe(before);
    expect(new PcCollectionAdapter(s.campaign.store).hold(PC_ID)).toEqual({ state: "NONE" });

    // 5. the author declares the setting closed; the owners derive what it covers
    expect((await declareClosedSetting(confirm("d1"), fileOf(declaration))).status).toBe(
      "SETTING_DECLARED",
    );
    const adapter = new PcCollectionAdapter(s.campaign.store);
    const closure = adapter.sceneClosure(WORLD_ID, LOCUS_ID)!.value;
    expect(closure.covered.pcs).toEqual([PC_ID]);
    expect(closure.covered.actors).toEqual([]);
    expect(closure.covered.population_ledgers).toEqual([]);
    // an identical re-declaration is recognised as current: nothing is written, no new version re-opens anything
    const declared = head();
    expect((await declareClosedSetting(confirm("d2"), fileOf(declaration))).status).toBe(
      "SETTING_DECLARED",
    );
    expect(head()).toBe(declared);

    // 6. now the reading is asked for and Production starts the work
    expect((await collectContinue({ ...ctxOf(s, scriptedTerminal()), reachHost: gm })).status).toBe(
      "COLLECTION_COMMITTED",
    );
    expect(adapter.hold(PC_ID)).toMatchObject({ state: "IN_FLIGHT" });
    expect(amountOf(s.campaign)).toBe(120);

    // 7. while the work is pending the arbitrary-target route refuses WHATEVER horizon is asked
    for (const value of [
      BASIS.value + 1,
      BASIS.value + 3 * SALT_TAU - 1,
      BASIS.value + 3 * SALT_TAU,
      BASIS.value + 10_000,
    ]) {
      const t = scriptedTerminal("confirm");
      expect(
        (
          await pcTargetAdvance(ctxOf(s, t, fixedIds(`h${value}`)), {
            target: { unit: BASIS.unit, value },
          })
        ).status,
      ).toBe("UNAVAILABLE");
      expect(t.asked()).toBe(0);
    }

    // 8. the player's separately confirmed FINISH: no horizon, the target derived from the admitted work
    const finish = scriptedTerminal("confirm");
    const received: { work: string; settlement: string; group: string }[] = [];
    expect(
      (
        await collectFinish({
          ...ctxOf(s, finish, fixedIds("f1")),
          nativeCollectionFinished(completion) {
            received.push({
              work: completion.workKey,
              settlement: completion.settlementKey,
              group: completion.receipt.group_id,
            });
          },
        })
      ).status,
    ).toBe("PC_TARGET_ADVANCE_COMMITTED");
    expect(received).toHaveLength(1);
    const captured = received[0]!;
    const store = s.campaign.store;
    const groupAt = (id: string) => addressedStoreGroup(store, id);
    const settlement = groupAt(captured.group)!;
    const work = groupAt(store.getFact(captured.work)!.provenance.group_id)!;
    const earned = earnedNativeCollection(settlement, captured.settlement, work, groupAt);
    expect(earned?.work.pc_id).toBe(PC_ID);
    expect(earned?.physical).toHaveLength(3);
    expect(
      earnedNativeCollection(settlement, captured.settlement, work, (id) =>
        id === earned?.credit.group.group_id ? undefined : groupAt(id),
      ),
    ).toBeUndefined();
    expect(finish.said.join("\n")).toContain(`${BASIS.value + 3 * SALT_TAU} ${BASIS.unit}`);
    expect(amountOf(s.campaign)).toBe(117);
    expect(reserveOf(s.campaign)).toBe(3);
    await s.close();

    // 9. canonical truth alone is not knowledge: the character learns of the gathering only through the direct-perception receipt
    const c = await openOrdinary(dirs.campaignDir);
    try {
      expect(c.store.listFacts().filter((f) => f.key.startsWith("access/"))).toEqual([]);
      expect(amountOf(c)).toBe(117);
      const d = await decideOutcome(c, { of: "outcome" });
      expect(d.recorded.ok, JSON.stringify(d.recorded)).toBe(true);
      expect(d.context.facts.map((f) => f.fact_id)).toContain("outcome.collection");
    } finally {
      await c.close();
    }

    // 10. reopen: the consequence is durable, and the PC's NEXT choice meets the real remainder (Production alone decides scarcity)
    const r = await open(dirs);
    expect(amountOf(r.campaign)).toBe(117);
    expect(reserveOf(r.campaign)).toBe(3);
    expect(
      (await collect(ctxOf(r, scriptedTerminal("confirm"), fixedIds("c2")), INPUT(118))).status,
    ).toBe("COLLECTION_COMMITTED");
    expect((await collectContinue({ ...ctxOf(r, scriptedTerminal()), reachHost: gm })).status).toBe(
      "UNAVAILABLE",
    );
    expect(amountOf(r.campaign)).toBe(117);
    expect(reserveOf(r.campaign)).toBe(3);
    await r.close();
  }, 300_000);
});

it.each([
  { name: "supported development", develops: true, lostAcknowledgment: null },
  { name: "aided execution", develops: false, lostAcknowledgment: null },
  { name: "lost acknowledgment before amendment", develops: true, lostAcknowledgment: "before" },
  { name: "lost acknowledgment after amendment", develops: true, lostAcknowledgment: "after" },
] as const)(
  "preserves physical credit through $name",
  async ({ develops, lostAcknowledgment }) => {
    const faculty = { section: "embodiment_topology", index: 0 };
    const limitation = { section: "identity_agency", index: 0 };
    const { dirs } = await observationCampaign({
      time: false,
      scene: (doc) => {
        redScene()(doc);
        doc.source.material_class = "timber";
        doc.source.statement = "The clearing holds exactly 120 pieces of loose timber.";
      },
      words: {
        embodiment: `${PC_WORDS.embodiment}; ${ACTUATOR_WORDS}; ${cycleWords(TAU_UNIT)}; ${TRAVERSAL_CANNOT}; I have practiced handling timber one piece at a time with these hands.`,
        identity:
          "I am a person who used to keep an extra support under rough pieces of timber because I could not hold a steady grip on them alone.",
      },
    });
    let s = await open(dirs);
    let store = s.campaign.store;
    const confirm = (id: string) => ctxOf(s, scriptedTerminal("confirm"), fixedIds(id));
    const capability = () =>
      new PcCapabilityAdapter(s.campaign.store).capability(PC_ID, "timber-handling");
    const timberSetup = {
      ...preparation,
      mechanism: { ...preparation.mechanism, claims: [faculty, limitation] },
      extraction_basis: { ...preparation.extraction_basis, material_class: "timber" },
      reserve: { ...preparation.reserve, material_class: "timber" },
    };
    try {
      expect((await initializeTime(confirm("time"), fileOf(chronology))).status).toBe(
        "TIME_ESTABLISHED",
      );
      expect((await prepareCollection(confirm("prep"), fileOf(timberSetup))).status).toBe(
        "COLLECTION_COMMITTED",
      );
      expect((await declareClosedSetting(confirm("closed"), fileOf(declaration))).status).toBe(
        "SETTING_DECLARED",
      );
      expect(
        (
          await attestCycle(
            {
              ...confirm("attest"),
              attestHost: async (task) => ({
                ...cycleAnswer(task),
                timber_handling: { faculty, limitation },
              }),
            },
            { mechanism_id: SALT.mechanism },
          )
        ).status,
      ).toBe("COLLECTION_COMMITTED");
      expect(capability()).toBeUndefined();

      async function start(id: string) {
        expect((await collect(confirm(id), INPUT(3))).status).toBe("COLLECTION_COMMITTED");
        expect((await collectContinue({ ...confirm(id), reachHost: gm })).status).toBe(
          "COLLECTION_COMMITTED",
        );
      }
      await start("initial");
      expect((await collectFinish(confirm("initial-finish"))).status).toBe(
        "PC_TARGET_ADVANCE_COMMITTED",
      );
      expect(capability()?.value.marker).toBeNull();
      expect(capability()?.fact.version).toBe(1);

      const exchange = {
        stateDir: dirs.operatorDir,
        campaignId: LOCALITY_CAMPAIGN,
        operatorUid: s.operator.uid,
      };
      const hostId = "gm-timber";
      const bound = await bindHost({
        ...exchange,
        hostId,
        operations: [REFEREE_OP_PC_COLLECTION_EXECUTION, REFEREE_OP_I002_DEVELOPMENT],
      });
      expect(bound.ok, JSON.stringify(bound.ok ? { ok: true } : bound.error)).toBe(true);
      if (!bound.ok) return;
      const config = await readConfig(exchange, s.operator.uid);
      expect(config.ok).toBe(true);
      if (!config.ok) return;
      const secret = config.value.hosts.find((h) => h.host_id === hostId)!.secret;
      async function authenticated(
        operation: typeof REFEREE_OP_PC_COLLECTION_EXECUTION | typeof REFEREE_OP_I002_DEVELOPMENT,
        taskId: string,
        answer: unknown,
        bindNonce: (nonce: string) => void,
      ) {
        const task = await publishRefereeDocument(exchange, {
          operation,
          task_id: taskId,
          document: (nonce) => ({ operation, task_id: taskId, nonce }),
        });
        expect(task.ok).toBe(true);
        if (!task.ok) return undefined;
        bindNonce(task.value.nonce);
        const submitted = await submitDecision(exchange, {
          host_id: hostId,
          secret,
          task_id: taskId,
          claimed_model: null,
          answer,
        });
        expect(submitted.ok).toBe(true);
        const proof = await vouchedDecision(exchange, task.value);
        return proof.ok ? (proof.value ?? undefined) : undefined;
      }

      async function finishAndCapture(id: string) {
        await start(id);
        const openings: Promise<Awaited<ReturnType<typeof openCollectionObservation>>>[] = [];
        expect(
          (
            await collectFinish({
              ...confirm(`${id}-finish`),
              nativeCollectionFinished(finish) {
                openings.push(
                  openCollectionObservation(
                    store,
                    { settlementKey: finish.settlementKey, receipt: finish.receipt },
                    new Map([[hostId, refereeHostKeyDigest(secret)]]),
                  ),
                );
              },
            })
          ).status,
        ).toBe("PC_TARGET_ADVANCE_COMMITTED");
        expect(openings).toHaveLength(1);
        const opened = await openings[0];
        expect(opened).toBeDefined();
        return opened!;
      }
      const empty = await finishAndCapture("empty-observation");
      const emptyAnswer = {
        task_id: empty.taskId,
        initial_execution: null,
        observed_variation: null,
        observed_adjustment: null,
        subsequent_execution: null,
        aids_or_constraints: null,
      };
      expect(
        (
          await empty.submit(store, () =>
            authenticated(
              REFEREE_OP_PC_COLLECTION_EXECUTION,
              empty.taskId,
              emptyAnswer,
              empty.bindNonce,
            ),
          )
        ).ok,
      ).toBe(false);
      const secondAttempt = vi.fn(async () => undefined);
      expect((await empty.submit(store, secondAttempt)).ok).toBe(false);
      expect(secondAttempt).not.toHaveBeenCalled();
      expect(store.getFact(refereeDecisionKey(empty.taskId))).toBeUndefined();

      if (lostAcknowledgment) {
        const config = {
          ...dirs,
          campaignId: LOCALITY_CAMPAIGN,
          collectionDevelopment: true,
          refereeBindings: [{ hostId, operations: [REFEREE_OP_PC_COLLECTION_EXECUTION] }],
        } as const;
        const broker = collectionObservationBroker(config);
        await start("observation-ack");
        expect(
          (
            await collectFinish({
              ...confirm("observation-ack-finish"),
              nativeCollectionFinished: (finish) =>
                broker.finished(store, finish, "original-player"),
            })
          ).status,
        ).toBe("PC_TARGET_ADVANCE_COMMITTED");
        const task = await vi.waitFor(async () => {
          const pending = await pendingTasks(exchange);
          const selected = pending.find((entry) => broker.referee.available(entry.task_id, hostId));
          if (!selected) throw new Error("the native finish did not open an observation");
          const task = await readTask(exchange, selected.task_id);
          if (!task.ok) throw new Error("the bound observation task is unavailable");
          return task.value;
        });
        await s.close();
        const answer = {
          ...emptyAnswer,
          task_id: task.task_id,
          initial_execution: "A single rough piece shifted before the grip.",
        };
        const vouch = async () => {
          const result = await submitDecision(exchange, {
            host_id: hostId,
            secret,
            task_id: task.task_id,
            claimed_model: null,
            answer,
          });
          if (!result.ok && result.error.code !== "ANSWERED") return undefined;
          const proof = await vouchedDecision(exchange, task);
          return proof.ok ? (proof.value ?? undefined) : undefined;
        };
        const prototype: Pick<FileCampaignStore, "commitCollectionObservation"> =
          Object.getPrototypeOf(store);
        const original = prototype.commitCollectionObservation;
        const fault = vi
          .spyOn(prototype, "commitCollectionObservation")
          .mockImplementationOnce(async function (this: FileCampaignStore, group, witness) {
            if (lostAcknowledgment === "after")
              expect((await original.call(this, group, witness)).ok).toBe(true);
            return { ok: false, error: { code: "UNKNOWN_OUTCOME", message: "reply lost" } };
          });
        try {
          expect(await broker.referee.submit({ task, hostId, vouch })).toMatchObject({
            ok: false,
            message: expect.stringContaining("unknown"),
          });
          expect(fault).toHaveBeenCalledTimes(1);
        } finally {
          fault.mockRestore();
          broker.close();
        }
        const restarted = collectionObservationBroker(config);
        const retry = vi.fn(vouch);
        expect((await restarted.referee.submit({ task, hostId, vouch: retry })).ok).toBe(
          lostAcknowledgment === "after",
        );
        expect(retry).toHaveBeenCalledTimes(lostAcknowledgment === "after" ? 1 : 0);
        restarted.close();
        s = await open(dirs);
        store = s.campaign.store;
        expect(store.getFact(refereeDecisionKey(task.task_id))?.version).toBe(
          lostAcknowledgment === "after" ? 1 : undefined,
        );
      } else {
        const silent = await finishAndCapture("silent-observation");
        const afterDeadline = performance.now() + 60_000;
        const clock = vi.spyOn(performance, "now").mockReturnValue(afterDeadline);
        try {
          expect(silent.isOpen()).toBe(false);
          const lateAnswer = vi.fn(async () => undefined);
          expect((await silent.submit(store, lateAnswer)).ok).toBe(false);
          expect(lateAnswer).not.toHaveBeenCalled();
        } finally {
          clock.mockRestore();
        }
        expect(store.getFact(refereeDecisionKey(silent.taskId))).toBeUndefined();
      }
      expect(capability()?.fact.version).toBe(1);
      expect(reserveOf(s.campaign)).toBe(9);

      const captured = await finishAndCapture("practice");
      const contractKey = pcExistenceContractKey(PC_ID);
      const contract = store.getFact(contractKey)!;
      const unrelated = await new PcCapabilityAdapter(store).receiveCapabilityBasis({
        group_id: "fixture-unrelated-basis-group",
        intent_id: "fixture-unrelated-basis-intent",
        cause: "fixture-unrelated-basis",
        basis: "fixture",
        secrecy: "engine-internal",
        capability: {
          pc_id: PC_ID,
          capability_id: "separate-accepted-faculty",
          marker: null,
          establishment: {
            method: "ACCEPTED_GENERATION_HISTORY",
            contract: { fact_key: contractKey, version: contract.version },
            claims: [faculty],
          },
        },
      });
      expect(unrelated.ok).toBe(true);
      const observed = await captured.submit(store, () =>
        authenticated(
          REFEREE_OP_PC_COLLECTION_EXECUTION,
          captured.taskId,
          {
            task_id: captured.taskId,
            initial_execution: "At first the rough end rolled away from her.",
            observed_variation: "One piece tapered sharply compared with the others.",
            observed_adjustment: "She shifted her initial grip to balance the tapered piece.",
            subsequent_execution: develops
              ? "She repeated that grip steadily through later handling of the tapered piece."
              : "She finished with a fixed extra support helping on every piece.",
            aids_or_constraints: develops
              ? "She managed the grip unaided."
              : "The extra support carried the load.",
          },
          captured.bindNonce,
        ),
      );
      expect(observed.ok, JSON.stringify(observed)).toBe(true);
      expect(capability()?.fact.version).toBe(1);
      if (!observed.ok) return;
      const retained = store.committedGroup(observed.value.receipt.intent_id);
      expect((await store.commit(retained)).ok).toBe(false);
      expect((await captured.submit(store, async () => undefined)).ok).toBe(false);
      const observation = store.getFact(refereeDecisionKey(captured.taskId))!;
      const ownerGroup = store.committedGroup(
        unrelated.ok ? unrelated.value.receipt.intent_id : "",
      )!;
      const blockedConsumer = await store.commit({
        ...ownerGroup,
        group_id: "fixture-unrelated-consumer-group",
        intent_id: "fixture-unrelated-consumer-intent",
        reads: [...ownerGroup.reads, { key: observation.key, version: observation.version }],
        depends_on: [...ownerGroup.depends_on, observation.provenance.group_id],
        writes: ownerGroup.writes.map((w) => ({ ...w, expected_version: 1 })),
      });
      expect(blockedConsumer).toMatchObject({
        ok: false,
        error: {
          message: "only the exact I-002 development stage may consume an execution observation",
        },
      });
      const question = await openDevelopmentJudgment(store, [captured.taskId], {
        id: hostId,
        keyDigest: refereeHostKeyDigest(secret),
      });
      expect(question).toBeDefined();
      if (!question) return;
      const selected = await question.judge(() =>
        authenticated(
          REFEREE_OP_I002_DEVELOPMENT,
          question.taskId,
          {
            task_id: question.taskId,
            classification: develops ? "DEVELOPMENT" : "INSUFFICIENT",
            supported_observation_task_ids: [captured.taskId],
            grounds: !develops
              ? "The same credited quantity still depended on the extra support and shows no durable independent change."
              : "The earlier affirmative limitation required an extra support. The retained handling distinguishes a balance adjustment on a tapered piece from the initial slip and records independent sustained use of the adapted grip.",
          },
          question.bindNonce,
        ),
      );
      expect(selected !== undefined).toBe(develops);
      await start("later");
      const publish = store.commitNativeDevelopment.bind(store);
      let originalAmendment: string | undefined;
      const fault = lostAcknowledgment
        ? vi
            .spyOn(store, "commitNativeDevelopment")
            .mockImplementationOnce(async (group, witness) => {
              if (lostAcknowledgment === "after") {
                const committed = await publish(group, witness);
                expect(committed.ok).toBe(true);
                originalAmendment = group.group_id;
              }
              return { ok: false, error: { code: "UNKNOWN_OUTCOME", message: "reply lost" } };
            })
        : undefined;
      const finished = await collectFinish({
        ...confirm("later-finish"),
        nativeCollectionFinished() {},
        ...(selected ? { development: selected } : {}),
      });
      fault?.mockRestore();
      const amendmentExpected = develops && lostAcknowledgment !== "before";
      if (lostAcknowledgment) {
        expect(finished.status).toBe("PC_TARGET_ADVANCE_OUTCOME_UNKNOWN");
        expect(capability()?.fact.version).toBe(lostAcknowledgment === "before" ? 1 : undefined);
        await s.close();
        s = await open(dirs);
        expect(capability()?.fact.version).toBe(lostAcknowledgment === "before" ? 1 : undefined);
        const recoveryHook = vi.fn();
        expect(
          (
            await reconcile({
              ...ctxOf(s, scriptedTerminal(), fixedIds("no-new-finish")),
              nativeCollectionFinished: recoveryHook,
            })
          ).map((result) => result.status),
        ).toEqual(["PC_TARGET_ADVANCE_COMMITTED"]);
        expect(recoveryHook).not.toHaveBeenCalled();
        if (originalAmendment)
          expect(capability()?.fact.provenance.group_id).toBe(originalAmendment);
      } else {
        expect(finished.status).toBe("PC_TARGET_ADVANCE_COMMITTED");
      }
      expect(capability()?.value.marker).toBe(amendmentExpected ? "C" : null);
      expect(capability()?.fact.version).toBe(amendmentExpected ? 2 : 1);
      expect(reserveOf(s.campaign)).toBe(15);
    } finally {
      await s.close();
    }
    const reopened = await openOrdinary(dirs.campaignDir);
    try {
      expect(
        new PcCapabilityAdapter(reopened.store).capability(PC_ID, "timber-handling")?.value.marker,
      ).toBe(develops && lostAcknowledgment !== "before" ? "C" : null);
    } finally {
      await reopened.close();
    }
  },
  300_000,
);
