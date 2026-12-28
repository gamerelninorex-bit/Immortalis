import * as fileCampaign from "../../packages/engine/src/persistence/file-package.ts";
import {
  ACT_1A1_ADMISSION_SPEC_LOCK_SHA256,
  ACT_1A1_GATHER_OTHERS_SPEC_LOCK_SHA256,
} from "../../packages/engine/src/pc-collection/rules.ts";
/* eslint-disable @typescript-eslint/no-explicit-any -- tests read raw facts and scripted-host documents */
// The ORIGINAL-CAMPAIGN BOOTSTRAP and the first consequential loop, driven by the shipped operator commands only — NO testkit owner
// setup, no direct adapter call to establish anything: initialize-time (the author's starting chronology) → prepare-collection (an
// accepted claim projected, an empty Reserve, the physical basis) → declare-closed-setting (the author's closed domain; the owners
// derive the coverage) → attest-cycle → collect → collect-continue → collect-finish → the receipt → reopen → another choice.
//
// WHAT THIS IS NOT: the referee and every console line are SCRIPTED by this test (plumbing only). It proves the mechanism, the
// ordering and the falsifying negatives; it is NOT a real player's choice, NOT a real GM's reading, and NOT First Playable evidence.
// A real transcript needs the Sovereign/player at the console and a connected GM through the authenticated exchange.
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  CampaignCore,
  emptyState,
  entryHash,
  groupSha256,
  stateSha256,
} from "../../packages/engine/src/commit/campaign-core.ts";
import { pcCapabilityGroupCheck } from "../../packages/engine/src/pc-capability/admission.ts";
import { PC_CAPABILITY_RULE } from "../../packages/engine/src/owners/registry.ts";
import { collectionObservationBroker } from "../../apps/phone/src/collection-observation.ts";
import {
  CANONICAL_OWNER_REGISTRY,
  canonicalAdmission,
  type FileCampaignStore,
  PcCapabilityAdapter,
  PcCollectionAdapter,
  openCollectionObservation,
  openDevelopmentJudgment,
  nativeDevelopmentPlan,
  refereeHostKeyDigest,
  CanonicalCampaign,
} from "@immortalis/engine";
import {
  REFEREE_OP_PC_COLLECTION_EXECUTION,
  BUILD_SPEC_IDENTITY,
  CANON_WRITE_AUTHORITY,
  OWNER_PC_EXISTENCE,
  FACET_PC_CAPABILITY_PROFILE,
  PC_ESTABLISHMENT_ACCEPTED_GENERATION_HISTORY,
  pcCapabilityBasisKey,
  type CommitGroup,
  type JournalEntry,
  pcExistenceContractKey,
  pcCapabilityKey,
  PLAYER_CHARACTER_BINDING_KEY,
  TEMPORAL_STATE_KEY,
  type OwnerFact,
  refereeDecisionKey,
  REFEREE_OP_I002_DEVELOPMENT,
} from "@immortalis/contracts";
import { collectionExecutionCut } from "../../packages/engine/src/pc-collection/execution-observation.ts";
import {
  addressedStoreGroup,
  earnedNativeCollection,
} from "../../packages/engine/src/pc-collection/native-finish.ts";
import {
  askCollection,
  collectionRefereeHosts,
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
      collectionExecutionCut(
        LOCALITY_CAMPAIGN,
        captured.settlement,
        (key) => store.getFact(key),
        groupAt,
        (key) => {
          const fact = store.getFact(key);
          return fact && groupAt(fact.provenance.group_id)?.receipt.revision;
        },
      ),
    ).toBeUndefined();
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
  {
    name: "supported development after interruption at attestation",
    develops: true,
    lostAcknowledgment: null,
    race: null,
  },
  {
    name: "ACT closed lock pair across a cold reopen and authenticated successor publication",
    develops: true,
    lostAcknowledgment: null,
    race: null,
  },
  {
    name: "live ACT publication rejects an unapproved spec lock",
    develops: true,
    lostAcknowledgment: null,
    race: null,
  },
  {
    name: "ordinary timber with an unvouched classification",
    develops: false,
    lostAcknowledgment: null,
    race: null,
  },
  { name: "aided execution", develops: false, lostAcknowledgment: null, race: null },
  {
    name: "lost acknowledgment before amendment",
    develops: true,
    lostAcknowledgment: "before",
    race: null,
  },
  {
    name: "lost acknowledgment after amendment",
    develops: true,
    lostAcknowledgment: "after",
    race: null,
  },
  {
    name: "dispatch before answer verification",
    develops: false,
    lostAcknowledgment: null,
    race: "dispatch-first",
  },
  {
    name: "dispatch after publication starts",
    develops: false,
    lostAcknowledgment: null,
    race: "publication-first",
  },
  {
    name: "interaction ends before publication",
    develops: false,
    lostAcknowledgment: null,
    race: "session-ended",
  },
] as const)(
  "preserves physical credit through $name",
  async ({ name, develops, lostAcknowledgment, race }) => {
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
    const mixedLock = name.startsWith("ACT closed lock pair");
    const unapprovedLock = name === "live ACT publication rejects an unapproved spec lock";
    const readFileCampaign = fileCampaign.openFileCampaign;
    const predecessor = mixedLock
      ? vi.spyOn(fileCampaign, "openFileCampaign").mockImplementation((dir, options) =>
          readFileCampaign(
            dir,
            dir === dirs.campaignDir
              ? {
                  ...options,
                  specIdentity: {
                    ...BUILD_SPEC_IDENTITY,
                    spec_lock_sha256: ACT_1A1_ADMISSION_SPEC_LOCK_SHA256,
                  },
                }
              : options,
          ),
        )
      : undefined;
    let s = await open(dirs);
    let store = s.campaign.store;
    let earlierObservation: string | undefined;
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
      const ordinary = name === "ordinary timber with an unvouched classification";
      const interrupted = name === "supported development after interruption at attestation";
      const collection = new PcCollectionAdapter(store);
      const cycle = collection.cycleTask(PC_ID, SALT.mechanism)!;
      const answer = { ...cycleAnswer(cycle), timber_handling: { faculty, limitation } };
      let attestHost: (task: typeof cycle) => Promise<unknown> = async () => answer;
      if (!ordinary) {
        const p = {
          stateDir: dirs.operatorDir,
          campaignId: LOCALITY_CAMPAIGN,
          operatorUid: s.operator.uid,
          polls: 0,
          pollMs: 0,
        };
        const binding = await bindHost({
          ...p,
          hostId: "gm-cycle",
          operations: ["PC_COLLECTION_CYCLE"],
        });
        if (!binding.ok) throw new Error(binding.error.message);
        const config = await readConfig(p, s.operator.uid);
        if (!config.ok) throw new Error(config.error.message);
        const pending = await askCollection(p, "PC_COLLECTION_CYCLE", cycle);
        if (pending.kind !== "PENDING") throw new Error(JSON.stringify(pending));
        expect(
          (
            await submitDecision(p, {
              host_id: "gm-cycle",
              secret: config.value.hosts.find((h) => h.host_id === "gm-cycle")!.secret,
              task_id: pending.task_id,
              claimed_model: null,
              answer,
            })
          ).ok,
        ).toBe(true);
        if (interrupted) {
          // Model termination after the attestation's durable write and before optional basis publication.
          expect(
            (
              await collection.attestCycle({
                pc_id: PC_ID,
                mechanism_id: SALT.mechanism,
                answer: await collectionRefereeHosts(p).attestHost(cycle),
              })
            ).ok,
          ).toBe(true);
        }
        attestHost = collectionRefereeHosts(p).attestHost;
      }
      const basisKey = pcCapabilityBasisKey(PC_ID, "timber-handling");
      if (interrupted) {
        expect(collection.attestation(PC_ID, SALT.mechanism)).toBeDefined();
        expect(store.getFact(basisKey)).toBeUndefined();
        await s.close();
        s = await open(dirs);
        store = s.campaign.store;
        attestHost = async () => {
          throw new Error("the retained attestation already answers this task");
        };
      }
      expect(
        (await attestCycle({ ...confirm("attest"), attestHost }, { mechanism_id: SALT.mechanism }))
          .status,
      ).toBe("COLLECTION_COMMITTED");
      const attestation = new PcCollectionAdapter(store).attestation(PC_ID, SALT.mechanism)!;
      expect(attestation.value.timber_handling).toEqual(
        ordinary ? undefined : { faculty, limitation },
      );
      expect(store.getFact(basisKey)).toBeUndefined();
      expect(capability()).toBeUndefined();

      if (ordinary || interrupted) {
        // An accepted but unrelated claim cannot substitute for the referee's classified limitation.
        // Both the old claim-only form and a pinned attestation with substituted content are refused.
        const contract = store.getFact(pcExistenceContractKey(PC_ID))!;
        const pinned = ordinary
          ? [contract]
          : [contract, attestation.fact, store.getFact(PLAYER_CHARACTER_BINDING_KEY)!];
        const claimSubstitution: CommitGroup = {
          campaign_id: LOCALITY_CAMPAIGN,
          owner: OWNER_PC_EXISTENCE,
          facet: FACET_PC_CAPABILITY_PROFILE,
          group_id: `pc-timber-basis-group:${PC_ID}`,
          intent_id: `pc-timber-basis-intent:${PC_ID}`,
          cause: `pc-timber-basis-cause:${PC_ID}`,
          rule: PC_CAPABILITY_RULE,
          authority: CANON_WRITE_AUTHORITY,
          reads: pinned.map((fact) => ({ key: fact.key, version: fact.version })),
          depends_on: [...new Set(pinned.map((fact) => fact.provenance.group_id))],
          writes: [
            {
              key: basisKey,
              owner: OWNER_PC_EXISTENCE,
              facet: FACET_PC_CAPABILITY_PROFILE,
              expected_version: 0,
              unit: null,
              basis: "referee-host-decision",
              secrecy: "engine-internal",
              value: {
                pc_id: PC_ID,
                capability_id: "timber-handling",
                marker: null,
                establishment: {
                  method: PC_ESTABLISHMENT_ACCEPTED_GENERATION_HISTORY,
                  contract: { fact_key: contract.key, version: contract.version },
                  claims: [faculty, { section: "continuity_rule", index: 0 }],
                  ...(ordinary
                    ? {}
                    : {
                        timber_qualification: {
                          attestation: {
                            fact_key: attestation.fact.key,
                            version: attestation.fact.version,
                          },
                          binding: {
                            fact_key: PLAYER_CHARACTER_BINDING_KEY,
                            version: pinned[2]!.version,
                          },
                        },
                      }),
                },
              },
            },
          ],
        };
        expect(pcCapabilityGroupCheck(claimSubstitution, store.canonicalState())).toMatchObject({
          code: "REFERENCE_INVALID",
          message: expect.stringContaining("exact retained GM cycle qualification"),
        });
      }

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
      expect(reserveOf(s.campaign)).toBe(3);
      if (ordinary) {
        expect(store.getFact(basisKey)).toBeUndefined();
        expect(capability()).toBeUndefined();
        return;
      }
      expect(capability()?.value.marker).toBeNull();
      expect(capability()?.fact.version).toBe(1);
      expect(store.getFact(basisKey)?.value).toMatchObject({
        establishment: {
          claims: [faculty, limitation],
          timber_qualification: {
            attestation: { fact_key: attestation.fact.key, version: attestation.fact.version },
            binding: {
              fact_key: PLAYER_CHARACTER_BINDING_KEY,
              version: store.getFact(PLAYER_CHARACTER_BINDING_KEY)!.version,
            },
          },
        },
      });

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
          await empty.submit(
            (publish) => publish(store),
            () =>
              authenticated(
                REFEREE_OP_PC_COLLECTION_EXECUTION,
                empty.taskId,
                race === "dispatch-first"
                  ? { ...emptyAnswer, initial_execution: "x".repeat(601) }
                  : race === "publication-first"
                    ? { ...emptyAnswer, unexpected: true }
                    : emptyAnswer,
                empty.bindNonce,
              ),
          )
        ).ok,
      ).toBe(false);
      const secondAttempt = vi.fn(async () => undefined);
      expect((await empty.submit((publish) => publish(store), secondAttempt)).ok).toBe(false);
      expect(secondAttempt).not.toHaveBeenCalled();
      expect(store.getFact(refereeDecisionKey(empty.taskId))).toBeUndefined();

      const brokerConfig = {
        ...dirs,
        campaignId: LOCALITY_CAMPAIGN,
        collectionDevelopment: true,
        refereeBindings: [
          { hostId, operations: [REFEREE_OP_PC_COLLECTION_EXECUTION, REFEREE_OP_I002_DEVELOPMENT] },
        ],
      } as const;
      if (lostAcknowledgment || race) {
        const broker = collectionObservationBroker(brokerConfig);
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
        const invalidAnswer = vi.fn(vouch);
        for (const request of [
          { task, hostId: "another-host" },
          { task: { ...task, campaign_id: "another-campaign" }, hostId },
          { task: { ...task, operation: REFEREE_OP_I002_DEVELOPMENT }, hostId },
        ] as const)
          expect((await broker.referee.submit({ ...request, vouch: invalidAnswer })).ok).toBe(
            false,
          );
        expect(invalidAnswer).not.toHaveBeenCalled();
        if (race) {
          let reached = () => {};
          let proceed = () => {};
          const entered = new Promise<void>((resolve) => {
            reached = resolve;
          });
          const gate = new Promise<void>((resolve) => {
            proceed = resolve;
          });
          const fault =
            race === "publication-first"
              ? vi
                  .spyOn(prototype, "commitCollectionObservation")
                  .mockImplementationOnce(async function (this: FileCampaignStore, group, witness) {
                    reached();
                    await gate;
                    return original.call(this, group, witness);
                  })
              : undefined;
          try {
            const submission = broker.referee.submit({
              task,
              hostId,
              vouch:
                race === "publication-first"
                  ? vouch
                  : async () => {
                      reached();
                      await gate;
                      return vouch();
                    },
            });
            await Promise.race([
              entered,
              submission.then(() => {
                throw new Error("submission stopped before the controlled cut");
              }),
            ]);
            const reopen = vi.spyOn(CanonicalCampaign, "open");
            try {
              expect((await broker.referee.submit({ task, hostId, vouch })).ok).toBe(false);
              expect(reopen).not.toHaveBeenCalled();
            } finally {
              reopen.mockRestore();
            }
            let dispatched = false;
            const next =
              race === "session-ended"
                ? Promise.resolve(broker.endInteraction("original-player")).then(() => {
                    dispatched = true;
                  })
                : broker.beforeDispatch().then(() => {
                    dispatched = true;
                  });
            if (race !== "publication-first") {
              await vi.waitFor(() => expect(dispatched).toBe(true));
            } else {
              await new Promise<void>((resolve) => setImmediate(resolve));
              expect(dispatched).toBe(false);
            }
            proceed();
            expect((await submission).ok).toBe(race === "publication-first");
            await next;
          } finally {
            proceed();
            fault?.mockRestore();
            broker.close();
          }
          s = await open(dirs);
          store = s.campaign.store;
          expect(store.getFact(refereeDecisionKey(task.task_id))?.version).toBe(
            race === "publication-first" ? 1 : undefined,
          );
        } else {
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
          const restarted = collectionObservationBroker(brokerConfig);
          const retry = vi.fn(vouch);
          expect((await restarted.referee.submit({ task, hostId, vouch: retry })).ok).toBe(
            lostAcknowledgment === "after",
          );
          expect(retry).toHaveBeenCalledTimes(lostAcknowledgment === "after" ? 1 : 0);
          if (lostAcknowledgment === "after") {
            const unbranded = async () => ({ host_id: hostId, claimed_model: null, answer });
            expect((await restarted.referee.submit({ task, hostId, vouch: unbranded })).ok).toBe(
              false,
            );
          }
          restarted.close();
          s = await open(dirs);
          store = s.campaign.store;
          expect(store.getFact(refereeDecisionKey(task.task_id))?.version).toBe(
            lostAcknowledgment === "after" ? 1 : undefined,
          );
          if (lostAcknowledgment === "after") earlierObservation = task.task_id;
        }
      } else {
        const silent = await finishAndCapture("silent-observation");
        if (develops) {
          const afterDeadline = performance.now() + 60_000;
          const clock = vi.spyOn(performance, "now").mockReturnValue(afterDeadline);
          try {
            expect(silent.isOpen()).toBe(false);
            const lateAnswer = vi.fn(async () => undefined);
            expect((await silent.submit((publish) => publish(store), lateAnswer)).ok).toBe(false);
            expect(lateAnswer).not.toHaveBeenCalled();
          } finally {
            clock.mockRestore();
          }
        } else {
          const basis = silent.context.basis;
          expect(
            (
              await pcTargetAdvance(confirm("superseding-time"), {
                target: { ...basis, value: basis.value + 1 },
              })
            ).status,
          ).toBe("PC_TARGET_ADVANCE_COMMITTED");
          expect(
            (
              await silent.submit(
                (publish) => publish(store),
                () =>
                  authenticated(
                    REFEREE_OP_PC_COLLECTION_EXECUTION,
                    silent.taskId,
                    {
                      ...emptyAnswer,
                      task_id: silent.taskId,
                      initial_execution: "An earlier grip changed.",
                    },
                    silent.bindNonce,
                  ),
              )
            ).ok,
          ).toBe(false);
        }
        expect(store.getFact(refereeDecisionKey(silent.taskId))).toBeUndefined();
      }
      expect(capability()?.fact.version).toBe(1);
      expect(reserveOf(s.campaign)).toBe(9);

      const captured = await finishAndCapture("practice");
      if (develops && !lostAcknowledgment) {
        const key = captured.context.refs[2]!.fact_key;
        const at = (id: string) => addressedStoreGroup(store, id);
        const issued = (factKey: string) => {
          const fact = store.getFact(factKey);
          return fact && at(fact.provenance.group_id)?.receipt.revision;
        };
        const cut = (replace: (fact: OwnerFact) => OwnerFact = (fact) => fact, revision = issued) =>
          collectionExecutionCut(
            LOCALITY_CAMPAIGN,
            key,
            (factKey) => {
              const fact = store.getFact(factKey);
              return fact && replace(fact);
            },
            at,
            revision,
          );
        expect(cut()?.digest).toBe(captured.digest);
        const cap = pcCapabilityKey(PC_ID, "timber-handling");
        for (const [changed, value] of [
          [cap, { marker: "C" }],
          [cap, { capability_id: "another-capability" }],
        ] as const) {
          expect(
            cut((fact) =>
              fact.key === changed
                ? { ...fact, value: { ...(fact.value as Record<string, unknown>), ...value } }
                : fact,
            ),
          ).toBeUndefined();
        }
        const native = cut()!.finish;
        for (const changed of [
          cap,
          PLAYER_CHARACTER_BINDING_KEY,
          TEMPORAL_STATE_KEY,
          native.work.pins.mechanism.fact_key,
        ]) {
          expect(
            cut((fact) => (fact.key === changed ? { ...fact, version: fact.version + 1 } : fact)),
          ).toBeUndefined();
        }
        const source = native.extraction.source.fact_key;
        expect(
          cut(undefined, (factKey) =>
            factKey === source ? native.settlement.receipt.revision + 1 : issued(factKey),
          ),
        ).toBeUndefined();
      }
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
      const observed = await captured.submit(
        async (publish) => {
          if (!unapprovedLock) return publish(store);

          const observationKey = refereeDecisionKey(captured.taskId);
          const journalPath = join(dirs.campaignDir, "journal.jsonl");
          const before = {
            head: store.head(),
            state: stateSha256(store.canonicalState()),
            journal: readFileSync(journalPath),
          };
          const expectUnchanged = () => {
            expect(store.head()).toEqual(before.head);
            expect(stateSha256(store.canonicalState())).toBe(before.state);
            expect(readFileSync(journalPath).equals(before.journal)).toBe(true);
          };
          await s.close();
          const thirdLock = vi
            .spyOn(fileCampaign, "openFileCampaign")
            .mockImplementation((dir, options) =>
              readFileCampaign(
                dir,
                dir === dirs.campaignDir
                  ? {
                      ...options,
                      specIdentity: { ...BUILD_SPEC_IDENTITY, spec_lock_sha256: "0".repeat(64) },
                    }
                  : options,
              ),
            );
          try {
            s = await open(dirs);
          } finally {
            thirdLock.mockRestore();
          }
          store = s.campaign.store;
          expectUnchanged();
          const blocked = vi.spyOn(store, "commitCollectionObservation");
          expect(await publish(store)).toEqual({
            ok: false,
            error: {
              code: "AUTHORITY_DENIED",
              message: "an ACT-1A.1 publication requires its adopted source lock",
            },
          });
          expect(blocked).toHaveBeenCalledTimes(1);
          expectUnchanged();
          expect(store.getFact(observationKey)).toBeUndefined();

          await s.close();
          s = await open(dirs);
          store = s.campaign.store;
          expectUnchanged();
          // The trusted publication callback mints a fresh one-use witness for this open store.
          const control = vi.spyOn(store, "commitCollectionObservation");
          const admitted = await publish(store);
          expect(control).toHaveBeenCalledTimes(1);
          const [group, witness] = control.mock.calls[0]!;
          expect(group).toEqual(blocked.mock.calls[0]![0]);
          expect(witness).not.toBe(blocked.mock.calls[0]![1]);
          expect(admitted).toMatchObject({
            ok: true,
            value: {
              replayed: false,
              receipt: { basis: { spec_lock_sha256: ACT_1A1_GATHER_OTHERS_SPEC_LOCK_SHA256 } },
            },
          });
          expect(store.getFact(observationKey)).toBeDefined();
          return admitted;
        },
        () =>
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
      if (!observed.ok || unapprovedLock) return;
      if (mixedLock) {
        expect(observed.value.receipt.basis.spec_lock_sha256).toBe(
          ACT_1A1_ADMISSION_SPEC_LOCK_SHA256,
        );
        await s.close();
        predecessor?.mockRestore();
        const checked = await CanonicalCampaign.open(dirs.campaignDir, { audit: true });
        expect(checked.ok).toBe(true);
        if (!checked.ok) throw new Error(checked.error.message);
        await checked.value.close();
        s = await open(dirs);
        store = s.campaign.store;
        expect(store.lookupReceipt(observed.value.receipt.intent_id)).toEqual(
          observed.value.receipt,
        );
      }
      const retained = store.committedGroup(observed.value.receipt.intent_id);
      expect((await store.commit(retained)).ok).toBe(false);
      expect(
        (
          await captured.submit(
            (publish) => publish(store),
            async () => undefined,
          )
        ).ok,
      ).toBe(false);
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
      if (earlierObservation) {
        await s.close();
        const first = collectionObservationBroker(brokerConfig);
        const selected = await first.referee.requestDevelopment!(hostId, [captured.taskId]);
        expect(selected.ok).toBe(true);
        const id = selected.message.split(" ").at(-1)!;
        const task = await readTask(exchange, id);
        if (!task.ok) throw new Error("the development task is unavailable");
        const vouch = async () => {
          const stored = await submitDecision(exchange, {
            host_id: hostId,
            secret,
            task_id: id,
            claimed_model: null,
            answer: {
              task_id: id,
              classification: "DEVELOPMENT",
              supported_observation_task_ids: [captured.taskId],
              grounds:
                "Repeated unsupported handling used an independent adjustment after the established limitation.",
            },
          });
          if (!stored.ok && stored.error.code !== "ANSWERED") return undefined;
          const proof = await vouchedDecision(exchange, task.value);
          return proof.ok ? (proof.value ?? undefined) : undefined;
        };
        expect((await first.referee.submit({ task: task.value, hostId, vouch })).ok).toBe(true);
        expect(first.development()).toBeDefined();
        first.close();
        const restarted = collectionObservationBroker(brokerConfig);
        expect((await restarted.referee.submit({ task: task.value, hostId, vouch })).ok).toBe(
          false,
        );
        expect(
          (
            await restarted.referee.requestDevelopment!(hostId, [
              earlierObservation,
              captured.taskId,
            ])
          ).ok,
        ).toBe(false);
        const sameEvidence = await restarted.referee.requestDevelopment!(hostId, [captured.taskId]);
        expect(sameEvidence.ok).toBe(true);
        expect(sameEvidence.message).not.toBe(selected.message);
        expect(restarted.development()).toBeUndefined();
        restarted.close();
        s = await open(dirs);
        store = s.campaign.store;
      }
      if (develops && !lostAcknowledgment) {
        const journal: JournalEntry[] = readFileSync(
          join(dirs.campaignDir, "journal.jsonl"),
          "utf8",
        )
          .trim()
          .split("\n")
          .map((line) => JSON.parse(line));
        const recordIndex = observed.value.receipt.revision - 1;
        const record = journal[recordIndex]!;
        const replay = new CampaignCore({
          campaignId: LOCALITY_CAMPAIGN,
          specLockSha256: BUILD_SPEC_IDENTITY.spec_lock_sha256,
          owners: CANONICAL_OWNER_REGISTRY,
          admission: canonicalAdmission,
          state: emptyState(LOCALITY_CAMPAIGN),
          headSha256: journal[0]!.prev_sha256,
        });
        for (const entry of journal.slice(0, recordIndex))
          expect(replay.replay(entry).ok).toBe(true);
        const write = record.group.writes[0]!;
        for (const group of [
          { ...record.group, reads: record.group.reads.slice(0, -1) },
          {
            ...record.group,
            rule: { ...record.group.rule, native_pin: "2026-11-29T09:21:47.350Z" },
          },
          {
            ...record.group,
            writes: [
              {
                ...write,
                value: { ...(write.value as Record<string, unknown>), verdict: "ALTERED" },
              },
            ],
          },
        ]) {
          const body = {
            ...record,
            group,
            receipt: { ...record.receipt, group_sha256: groupSha256(group) },
          };
          expect(replay.replay({ ...body, entry_sha256: entryHash(body) })).toMatchObject({
            ok: false,
            error: { message: "entry fails historical verification: REFERENCE_INVALID" },
          });
        }
        const wrongBasis = {
          revision: record.revision,
          prev_sha256: record.prev_sha256,
          group: record.group,
          receipt: {
            ...record.receipt,
            basis: { ...record.receipt.basis, spec_lock_sha256: "0".repeat(64) },
          },
        };
        expect(replay.replay({ ...wrongBasis, entry_sha256: entryHash(wrongBasis) })).toMatchObject(
          {
            ok: false,
            error: { message: "entry fails historical verification: REFERENCE_INVALID" },
          },
        );
        expect(replay.replay(record).ok).toBe(true);
      }
      const judgmentHost = { id: hostId, keyDigest: refereeHostKeyDigest(secret) };
      expect(
        await openDevelopmentJudgment(store, [captured.taskId, captured.taskId], judgmentHost),
      ).toBeUndefined();
      const question = await openDevelopmentJudgment(store, [captured.taskId], judgmentHost);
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
      if (selected) {
        const evidenceCarrier = s.ledger.pcTargetChoices().at(-1)!;
        expect(
          await nativeDevelopmentPlan(
            store,
            {
              ...evidenceCarrier.transaction,
              continues: null,
              requested: { target: captured.context.basis, condition: null },
            },
            selected,
          ),
        ).toBeUndefined();
      }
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
      if (mixedLock) {
        const receipt = store.lookupReceipt(capability()!.fact.provenance.intent_id);
        expect(receipt?.basis.spec_lock_sha256).toBe(ACT_1A1_GATHER_OTHERS_SPEC_LOCK_SHA256);
      }
    } finally {
      predecessor?.mockRestore();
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
