/**
 * E-O2 on the real strict route (brief v2 section 6). Every setup is a real strict setup to original-activation custody with the
 * E-O1b acquisition recorded by its real producer; the game-master host and both runners are scripted doubles, so this shows
 * mechanism and no judgement quality. Variants: `destination` authors the linked place (the correspondence path); `plain` does not
 * (the absent path); `current` links the place the character stands at.
 */
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync, cpSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  ACCESS_CLASS_ACTOR_ACCESSIBLE,
  ACCESS_CLASS_ENGINE_SEALED,
  pcExistenceContractKey,
  refereeDecisionKey,
  setupAcquisitionKey,
  setupEarnedPlaceKey,
  setupPlaceCorrespondenceKey,
  worldLocusKey,
  worldPcLocusCustodyKey,
  type CommitGroup,
} from "@immortalis/contracts";
import { CanonicalCampaign, EPISTEMIC_SETUP_RULE, nodeFs, type FsOps } from "@immortalis/engine";
import {
  bindTrustedCurrentPlayerContext,
  readCurrentObservationGlance,
} from "@immortalis/protocol";
import { establishedPlace } from "../../packages/engine/src/epistemic/setup-correspondence.ts";
import { storeGroupLookup } from "../../packages/engine/src/epistemic/setup-recognition.ts";
import { observeSurroundings } from "../../packages/operator/src/observation.ts";
import { keepFileName } from "../../packages/operator/src/original-pc-keep.ts";
import {
  characterStatus,
  mirrorItems,
  openSession,
} from "../../packages/operator/src/original-pc.ts";
import {
  absentAt,
  acquisitionOf,
  at,
  bindPlaceHost,
  correspondenceGroup,
  custodyLocusOf,
  deliveredOf,
  expectRefused,
  hostAnswers,
  lawfulGroup,
  linkDir,
  LOCUS_ID,
  localityIdOf,
  NEW_LOCUS_ID,
  NEW_SOURCE_KEY,
  outcomeGroup,
  PC_ID,
  pendingQuestions,
  pinOfValue,
  produce,
  questionDocument,
  rebuildHistory,
  recognitionGroup,
  recognized,
  refereeTools,
  repin,
  retarget,
  RESERVED_ID,
  rewriteReceipt,
  omit,
  second,
  set,
  STEPS,
  BAD_HASH,
  type Step,
  without,
  dropDependency,
  refsOf,
  setupTaskId,
  setupWithAcquisition,
  twoFactLocality,
  valueOf,
  withheld,
  withValue,
  withWrite,
  WORLD_ID,
  type Value,
} from "../support/e-o2-contexts.ts";
import {
  cloneSetup,
  endowmentPolicy,
  openSetup,
  openStore,
  STATEMENT,
  strictSetupAtCustody,
  unrelatedCommit,
  type StrictSetup,
} from "../support/e-o1b-contexts.ts";
import { scriptedTerminal } from "../support/operator.ts";
import { startScriptedHost } from "../support/original-pc.ts";
import { tempDir } from "../support/tmp.ts";
import { must } from "../support/temporal.ts";

vi.setConfig({ testTimeout: 120_000 });

/** `custody`: no acquisition was recorded. `mismatch`: the link names an identity other than the established locality's. */
let placed: StrictSetup;
let plain: StrictSetup;
let current: StrictSetup;
let custody: StrictSetup;
let mismatch: StrictSetup;
beforeAll(async () => {
  placed = await setupWithAcquisition({ destination: true });
  plain = await setupWithAcquisition({});
  current = await setupWithAcquisition({
    link: { locusId: LOCUS_ID, additionalLocalityId: "f".repeat(32) },
  });
  custody = await strictSetupAtCustody({ destination: true });
  mismatch = await setupWithAcquisition({
    destination: true,
    link: { additionalLocalityId: "a".repeat(32) },
  });
}, 600_000);

const absent = () => ({ absence: absentAt(plain, "PLACE_NOT_ESTABLISHED") });
const NOT_ESTABLISHED = "the linked place was not independently established by the author";
const ids = (setup: StrictSetup) => ({
  pc_id: PC_ID,
  locus_id: NEW_LOCUS_ID,
  additional_locality_id: localityIdOf(setup),
});
const publication = (name: string) => ({
  group_id: `e-o2-test:adapter:${name}`,
  intent_id: `e-o2-test:adapter-intent:${name}`,
  cause: "e-o2-test:cause",
  basis: "e-o2-test:basis",
  secrecy: ACCESS_CLASS_ENGINE_SEALED,
});
const recording = (setup: StrictSetup, answer = recognized()) => ({
  ...ids(setup),
  host: { host_id: "gm-setup-place", claimed_model: null },
  answer,
  basis: "e-o2-test:basis",
  secrecy: ACCESS_CLASS_ENGINE_SEALED,
});
const DEPENDS = {
  correspondence:
    "a setup correspondence depends on exactly the groups that committed what it reads",
  recognition: "a setup recognition depends on exactly the groups that committed what it reads",
  outcome: "a setup outcome depends on exactly the groups that committed what it reads",
};
const READS = {
  correspondence:
    "a setup correspondence reads exactly the acquisition, the locus, its source and the custody at their current versions",
  recognition:
    "a setup recognition reads exactly the delivered sources and what its path rests on, at their current versions",
  outcome: "a setup outcome reads exactly what it pins, at its current versions",
};
const CLOSED = {
  acquisition: "the setup cut has closed: something was committed after the acquisition",
  correspondence: "the setup cut has closed: something was committed after the correspondence",
  ruling: "the setup cut has closed: something was committed after the recognition ruling",
};

describe("recomputed locality identity (order item 1; brief D7)", () => {
  it("destination: equals additionalLocalityId over two access facts and two constraints", async () => {
    const doc = twoFactLocality();
    expect(doc.locus.constraints).toHaveLength(2);
    expect(doc.source.access_facts).toHaveLength(2);
    const campaign = await openSetup(cloneSetup(placed));
    const found = (localityId: string) =>
      establishedPlace(
        placed.campaignId,
        acquisitionOf(campaign).record.world_id,
        NEW_LOCUS_ID,
        localityId,
        storeGroupLookup(campaign.store),
      );
    expect(found(localityIdOf(placed))).not.toBeNull();
    const fewer = { ...doc, locus: { ...doc.locus, constraints: [] } };
    expect(found(localityIdOf(placed, fewer))).toBeNull();
    await campaign.close();
  });
});

describe("case 1: the recognised route (destination) and, on the other setup, its two steps (plain)", () => {
  it("producer: the correspondence, one question, the ruling and the earned place, from committed facts", async () => {
    const setup = cloneSetup(placed);
    await bindPlaceHost(setup);
    expect(await produce(setup)).toMatchObject({ status: "REFEREE_PENDING" });
    const [pending] = await pendingQuestions(setup);
    expect(pending).toMatchObject({ operation: "SETUP_PLACE_RECOGNITION" });
    const document = await questionDocument(setup, pending!.task_id);
    expect(document.context.correspondence_exists).toBe(true);
    // a repeat before the answer asks nothing new
    expect(await produce(setup)).toEqual({ status: "REFEREE_PENDING", task_id: pending!.task_id });
    await must(hostAnswers(setup, pending!.task_id, recognized()));
    expect(await produce(setup)).toMatchObject({
      status: "RECORDED",
      outcome: "RECOGNIZED",
      replayed: false,
    });

    const campaign = await openSetup(setup);
    const worldId = acquisitionOf(campaign).record.world_id;
    expect(pending!.task_id).toBe(setupTaskId(campaign));
    const facts = [
      setupPlaceCorrespondenceKey(worldId, PC_ID),
      refereeDecisionKey(setupTaskId(campaign)),
      setupEarnedPlaceKey(PC_ID),
    ].map((key) => campaign.store.getFact(key)!);
    expect(facts[0]!.value).toEqual(correspondenceGroup(campaign, localityIdOf(setup)).record);
    expect(facts[1]!.value).toEqual(recognitionGroup(campaign).record);
    expect(facts[2]!.value).toEqual(outcomeGroup(campaign).record);
    for (const fact of facts) {
      const group = campaign.store.committedGroup(fact.provenance.intent_id)!;
      expect(group.writes).toHaveLength(1);
      expect(fact).toMatchObject({ version: 1, secrecy: ACCESS_CLASS_ENGINE_SEALED });
    }
    expect(campaign.verify()).toEqual([]);
    await campaign.close();
  });

  it("adapter: each step's exact retry returns its original receipt, also after a later commit and a reopen", async () => {
    const setup = cloneSetup(placed);
    let campaign = await openSetup(setup);
    const steps = [
      () => campaign.recordSetupPlaceCorrespondence({ ...publication("c"), ...ids(setup) }),
      () => campaign.recordSetupPlaceRecognition(recording(setup)),
      () => campaign.recordSetupPlaceOutcome({ ...publication("o"), pc_id: PC_ID }),
    ];
    const receipts = [];
    for (const step of steps) {
      const committed = await must(step());
      expect(committed.replayed).toBe(false);
      receipts.push(committed.receipt);
      expect(await must(step())).toEqual({ receipt: committed.receipt, replayed: true });
    }
    await unrelatedCommit(campaign);
    await campaign.close();
    campaign = await openSetup(setup);
    for (const [i, step] of steps.entries())
      expect(await must(step())).toEqual({ receipt: receipts[i], replayed: true });
    expect(campaign.verify()).toEqual([]);
    await campaign.close();
    await bindPlaceHost(setup);
    expect(await produce(setup)).toEqual({
      status: "RECORDED",
      outcome: "RECOGNIZED",
      replayed: true,
      receipt: receipts[2],
    });
  });

  // the plain setup authored no destination before PLACE, so its linked place can have no correspondence
  it("plain, adapter: the two steps each retry to their original receipt, also after a later commit and a reopen", async () => {
    const setup = cloneSetup(plain);
    let campaign = await openSetup(setup);
    const steps = [
      () => campaign.recordSetupPlaceRecognition(recording(setup, withheld("NO_CORRESPONDENCE"))),
      () => campaign.recordSetupPlaceOutcome({ ...publication("o"), pc_id: PC_ID }),
    ];
    const receipts = [];
    for (const step of steps) {
      const committed = await must(step());
      expect(committed.replayed).toBe(false);
      receipts.push(committed.receipt);
      expect(await must(step())).toEqual({ receipt: committed.receipt, replayed: true });
    }
    for (const key of [refereeDecisionKey(setupTaskId(campaign)), setupEarnedPlaceKey(PC_ID)]) {
      const fact = campaign.store.getFact(key)!;
      expect(campaign.store.committedGroup(fact.provenance.intent_id)!.writes).toHaveLength(1);
    }
    await unrelatedCommit(campaign);
    await campaign.close();
    campaign = await openSetup(setup);
    for (const [i, step] of steps.entries())
      expect(await must(step())).toEqual({ receipt: receipts[i], replayed: true });
    expect(campaign.verify()).toEqual([]);
    await campaign.close();
  });
});

describe("what the canonical methods refuse from their caller (adapter)", () => {
  const refusal = (code: string, message: string) => ({ ok: false, error: { code, message } });
  const elsewhere = { locus_id: "locus-elsewhere" };

  it("a retry of the correspondence that names another place is a conflict", async () => {
    const setup = cloneSetup(placed);
    const campaign = await openSetup(setup);
    const input = { ...publication("c"), ...ids(setup) };
    await must(campaign.recordSetupPlaceCorrespondence(input));
    const before = setup.journal();
    expect(await campaign.recordSetupPlaceCorrespondence({ ...input, ...elsewhere })).toMatchObject(
      refusal("INTENT_CONFLICT", "this setup step already holds a different record"),
    );
    expect(setup.journal()).toBe(before);
    await campaign.close();
  });

  it("a ruling before its correspondence, or under a link that names another place", async () => {
    const setup = cloneSetup(placed);
    const campaign = await openSetup(setup);
    let before = setup.journal();
    expect(await campaign.recordSetupPlaceRecognition(recording(setup))).toMatchObject(
      refusal("PREREQUISITE_MISSING", "the correspondence has not been recorded"),
    );
    expect(setup.journal()).toBe(before);
    await must(campaign.recordSetupPlaceCorrespondence({ ...publication("c"), ...ids(setup) }));
    before = setup.journal();
    expect(
      await campaign.recordSetupPlaceRecognition({ ...recording(setup), ...elsewhere }),
    ).toMatchObject(
      refusal("PREREQUISITE_MISSING", "the link does not name the corresponding place"),
    );
    expect(setup.journal()).toBe(before);
    await campaign.close();
  });

  // no admitted history holds such a ruling: the check keeps the method's refusal typed if one ever did
  it("a RECOGNIZED ruling with no correspondence behind it yields no result", async () => {
    const setup = cloneSetup(plain);
    // a copy the harness does not know, so that the permissive admission given here is the one that applies
    const dir = join(tempDir("immortalis-e-o2-forged-"), "campaign");
    cpSync(setup.dirs.campaignDir, dir, { recursive: true });
    const campaign = await must(
      CanonicalCampaign.open(dir, {
        buildId: "e-o2-test",
        testkitFixtureAdmission: {
          ...setup.admission(),
          check: () => null,
          verifyHistorical: () => null,
        },
      }),
    );
    const forced = set({ verdict: "RECOGNIZED", ground: null })(
      recognitionGroup(campaign, absent()).group,
    );
    await must(campaign.store.commit(forced));
    expect(
      await campaign.recordSetupPlaceOutcome({ ...publication("o"), pc_id: PC_ID }),
    ).toMatchObject(
      refusal("PREREQUISITE_MISSING", "a recognised result rests on a recorded correspondence"),
    );
    await campaign.close();
  });
});

describe("the producer picks up where a run stopped", () => {
  it("after the ruling: it records the result without asking again", async () => {
    const setup = cloneSetup(placed);
    await bindPlaceHost(setup);
    const campaign = await openSetup(setup);
    await must(campaign.recordSetupPlaceCorrespondence({ ...publication("c"), ...ids(setup) }));
    await must(campaign.recordSetupPlaceRecognition(recording(setup)));
    await campaign.close();
    expect(await produce(setup)).toMatchObject({
      status: "RECORDED",
      outcome: "RECOGNIZED",
      replayed: false,
    });
    expect(await pendingQuestions(setup)).toEqual([]);
  });

  it("a write whose outcome is unknown is reported as unknown, and the next run proceeds", async () => {
    const setup = cloneSetup(placed);
    await bindPlaceHost(setup);
    const campaignFs: FsOps = { ...nodeFs, appendDurable: () => Promise.reject(new Error("EIO")) };
    expect(await produce(setup, { campaignFs })).toMatchObject({ status: "UNKNOWN_OUTCOME" });
    expect(await produce(setup)).toMatchObject({ status: "REFEREE_PENDING" });
  });
});

describe("case 2: the cut closes each gap (raw, adapter, producer)", () => {
  it("destination, acquisition to correspondence", async () => {
    const setup = cloneSetup(placed);
    const campaign = await openSetup(setup);
    await unrelatedCommit(campaign);
    const group = lawfulGroup(setup, campaign, "correspondence");
    await expectRefused(setup, campaign, group, "REFERENCE_INVALID", CLOSED.acquisition);
    const before = setup.journal();
    expect(
      await campaign.recordSetupPlaceCorrespondence({ ...publication("c"), ...ids(setup) }),
    ).toMatchObject({ ok: false, error: { message: CLOSED.acquisition } });
    expect(setup.journal()).toBe(before);
    await campaign.close();
    await bindPlaceHost(setup);
    expect(await produce(setup)).toEqual({
      status: "REFUSED",
      reasons: [`REFERENCE_INVALID: ${CLOSED.acquisition}`],
    });
    expect(setup.journal()).toBe(before);
    expect(await pendingQuestions(setup)).toEqual([]);
  });

  it("destination, correspondence to recognition", async () => {
    const { copy, campaign } = await at(placed, "recognition");
    await unrelatedCommit(campaign);
    const group = lawfulGroup(copy, campaign, "recognition");
    await expectRefused(copy, campaign, group, "REFERENCE_INVALID", CLOSED.correspondence);
    expect(await campaign.recordSetupPlaceRecognition(recording(copy))).toMatchObject({
      ok: false,
      error: { message: CLOSED.correspondence },
    });
    await campaign.close();
    await bindPlaceHost(copy);
    const before = copy.journal();
    expect(await produce(copy)).toEqual({
      status: "REFUSED",
      reasons: ["the setup cut has closed: something was committed since its last step"],
    });
    expect(copy.journal()).toBe(before);
    expect(await pendingQuestions(copy)).toEqual([]);
  });

  it("plain, acquisition to recognition", async () => {
    const { copy, campaign } = await at(plain, "recognition", absent());
    await unrelatedCommit(campaign);
    const group = lawfulGroup(copy, campaign, "recognition", absent());
    await expectRefused(copy, campaign, group, "REFERENCE_INVALID", CLOSED.acquisition);
    await campaign.close();
    await bindPlaceHost(copy);
    const before = copy.journal();
    expect(await produce(copy)).toMatchObject({ status: "REFUSED" });
    expect(copy.journal()).toBe(before);
    expect(await pendingQuestions(copy)).toEqual([]);
  });

  it("destination, recognition to outcome", async () => {
    const { copy, campaign } = await at(placed, "outcome");
    await unrelatedCommit(campaign);
    const group = lawfulGroup(copy, campaign, "outcome");
    await expectRefused(copy, campaign, group, "REFERENCE_INVALID", CLOSED.ruling);
    expect(
      await campaign.recordSetupPlaceOutcome({ ...publication("o"), pc_id: PC_ID }),
    ).toMatchObject({ ok: false, error: { message: CLOSED.ruling } });
    expect(campaign.store.getFact(setupEarnedPlaceKey(PC_ID))).toBeUndefined();
    await campaign.close();
  });

  it("no acquisition (before placement there is none either): no correspondence", async () => {
    const source = await openSetup(cloneSetup(placed));
    const built = correspondenceGroup(source, localityIdOf(placed)).group;
    await source.close();
    const setup = cloneSetup(custody);
    const campaign = await openSetup(setup);
    expect(campaign.store.getFact(setupAcquisitionKey(PC_ID))).toBeUndefined();
    await expectRefused(
      setup,
      campaign,
      retarget(built, campaign),
      "PREREQUISITE_MISSING",
      "no setup acquisition of this character is held",
    );
    await campaign.close();
  });
});

type Fault = readonly [
  name: string,
  code: string,
  message: string,
  edit: (g: CommitGroup) => CommitGroup,
];
describe("case 3: the wrong predecessor, one fault at a time (raw)", () => {
  const acquisitionPin = "the correspondence does not pin the acquisition commit";
  const correspondence: Fault[] = [
    [
      "acquisition pin names another commit",
      "REFERENCE_INVALID",
      acquisitionPin,
      (g) => repin(g, "acquisition", { group_id: "e-o2-test:nothing" }),
    ],
    [
      "acquisition pin revision",
      "REFERENCE_INVALID",
      acquisitionPin,
      (g) => repin(g, "acquisition", { revision: pinOfValue(g, "acquisition").revision - 1 }),
    ],
    [
      "acquisition pin hash",
      "REFERENCE_INVALID",
      acquisitionPin,
      (g) => repin(g, "acquisition", { group_sha256: BAD_HASH }),
    ],
    [
      "no dependency on the acquisition",
      "REFERENCE_INVALID",
      DEPENDS.correspondence,
      (g) => dropDependency(g, pinOfValue(g, "acquisition").group_id),
    ],
    [
      "acquisition read omitted",
      "REFERENCE_INVALID",
      READS.correspondence,
      (g) => without(g, (k) => k === setupAcquisitionKey(PC_ID)),
    ],
    [
      "source read omitted",
      "REFERENCE_INVALID",
      READS.correspondence,
      (g) => without(g, (k) => k.includes("/source/")),
    ],
  ];
  it.each(correspondence)("destination, correspondence: %s", async (_, code, message, edit) => {
    const { copy, campaign } = await at(placed, "correspondence");
    const group = edit(lawfulGroup(copy, campaign, "correspondence"));
    await expectRefused(copy, campaign, group, code, message);
    await campaign.close();
  });

  const pinned = "the recognition record does not pin its correspondence commit";
  const recognition: Fault[] = [
    [
      "correspondence pin names another commit",
      "REFERENCE_INVALID",
      CLOSED.correspondence,
      (g) => repin(g, "correspondence", { group_id: "e-o2-test:nothing" }),
    ],
    [
      "correspondence pin revision",
      "REFERENCE_INVALID",
      pinned,
      (g) => repin(g, "correspondence", { revision: pinOfValue(g, "correspondence").revision - 1 }),
    ],
    [
      "correspondence pin hash",
      "REFERENCE_INVALID",
      pinned,
      (g) => repin(g, "correspondence", { group_sha256: BAD_HASH }),
    ],
    [
      "no dependency on the correspondence",
      "REFERENCE_INVALID",
      DEPENDS.recognition,
      (g) => dropDependency(g, pinOfValue(g, "correspondence").group_id),
    ],
    [
      "correspondence read omitted",
      "REFERENCE_INVALID",
      READS.recognition,
      (g) => without(g, (k) => k.endsWith("/setup-place-correspondence")),
    ],
  ];
  it.each(recognition)("destination, recognition: %s", async (_, code, message, edit) => {
    const { copy, campaign } = await at(placed, "recognition");
    const group = edit(lawfulGroup(copy, campaign, "recognition"));
    await expectRefused(copy, campaign, group, code, message);
    await campaign.close();
  });

  const absentFaults: Fault[] = [
    [
      "no dependency on the acquisition",
      "REFERENCE_INVALID",
      DEPENDS.recognition,
      (g) => dropDependency(g, refsOf(g)[0]!.group_id),
    ],
    [
      "acquisition read omitted",
      "REFERENCE_INVALID",
      READS.recognition,
      (g) => without(g, (k) => k === setupAcquisitionKey(PC_ID)),
    ],
  ];
  it.each(absentFaults)("plain, recognition: %s", async (_, code, message, edit) => {
    const { copy, campaign } = await at(plain, "recognition", absent());
    const group = edit(lawfulGroup(copy, campaign, "recognition", absent()));
    await expectRefused(copy, campaign, group, code, message);
    await campaign.close();
  });

  const ruling = "the outcome does not pin the recognition ruling of this setup cut";
  const outcome: Fault[] = [
    [
      "ruling pin names another commit",
      "REFERENCE_INVALID",
      CLOSED.ruling,
      (g) => repin(g, "recognition", { group_id: "e-o2-test:nothing" }),
    ],
    [
      "ruling pin revision",
      "REFERENCE_INVALID",
      ruling,
      (g) => repin(g, "recognition", { revision: pinOfValue(g, "recognition").revision - 1 }),
    ],
    [
      "ruling pin hash",
      "REFERENCE_INVALID",
      ruling,
      (g) => repin(g, "recognition", { group_sha256: BAD_HASH }),
    ],
    [
      "acquisition pin hash",
      "REFERENCE_INVALID",
      "the outcome does not pin the acquisition commit",
      (g) => repin(g, "acquisition", { group_sha256: BAD_HASH }),
    ],
    [
      "correspondence pin hash",
      "REFERENCE_INVALID",
      "the outcome does not pin the ruled correspondence",
      (g) => repin(g, "correspondence", { group_sha256: BAD_HASH }),
    ],
    [
      "another recognition identity",
      "REFERENCE_INVALID",
      "the recognition identity is not the one this setup cut derives",
      set({ recognition_id: BAD_HASH }),
    ],
    [
      "another earned identity",
      "VALUE_INVALID",
      "the earned place identity is not the one derived",
      set({ earned_place_id: BAD_HASH }),
    ],
    [
      "another place",
      "VALUE_INVALID",
      "the earned place is not the corresponding place",
      set({ locus_id: "locus-elsewhere" }),
    ],
    [
      "another world",
      "REFERENCE_INVALID",
      "the outcome names another world than its acquisition",
      set({ world_id: "world-other" }),
    ],
    [
      "no dependency on the ruling",
      "REFERENCE_INVALID",
      DEPENDS.outcome,
      (g) => dropDependency(g, pinOfValue(g, "recognition").group_id),
    ],
    [
      "acquisition read omitted",
      "REFERENCE_INVALID",
      READS.outcome,
      (g) => without(g, (k) => k === setupAcquisitionKey(PC_ID)),
    ],
  ];
  it.each(outcome)("destination, outcome: %s", async (_, code, message, edit) => {
    const { copy, campaign } = await at(placed, "outcome");
    const group = edit(lawfulGroup(copy, campaign, "outcome"));
    await expectRefused(copy, campaign, group, code, message);
    await campaign.close();
  });
});

describe("case 4: the shape of each new record (raw, destination)", () => {
  it.each(STEPS)("%s: a second write", async (step) => {
    const { copy, campaign } = await at(placed, step);
    const group = second(step, lawfulGroup(copy, campaign, step));
    const noun = step === "recognition" ? "recognition" : step;
    await expectRefused(
      copy,
      campaign,
      group,
      "VALUE_INVALID",
      `a setup ${noun} is exactly one create-only write to its own slot`,
    );
    await campaign.close();
  });

  it.each(STEPS)("%s: unsealed", async (step) => {
    const { copy, campaign } = await at(placed, step);
    const group = withWrite(lawfulGroup(copy, campaign, step), {
      secrecy: ACCESS_CLASS_ACTOR_ACCESSIBLE,
    });
    await expectRefused(
      copy,
      campaign,
      group,
      "VALUE_INVALID",
      `a setup ${step} is engine-side: it carries the engine-sealed access class`,
    );
    await campaign.close();
  });

  // the kind's own guards, older than the setup rules, refuse these first; strict replay reaches the setup rules (cold file)
  const contracts: Record<Step, string> = {
    correspondence: "value violates the world_setup_place_correspondence contract",
    recognition: "value violates the referee_decision contract",
    outcome: "value violates the epistemic_setup_earned_place contract",
  };
  const keys: Record<Step, string> = {
    correspondence: "world and PC identity do not match the key",
    recognition: "task_id does not match the key",
    outcome: "PC identity does not match the key",
  };
  it.each(STEPS)("%s: a record of another campaign", async (step) => {
    const { copy, campaign } = await at(placed, step);
    const group = set({ campaign_id: "campaign-other" })(lawfulGroup(copy, campaign, step));
    const noun = step === "recognition" ? "recognition" : step;
    await expectRefused(
      copy,
      campaign,
      group,
      "REFERENCE_INVALID",
      `a setup ${noun} records this campaign only`,
    );
    await campaign.close();
  });

  it.each(STEPS)("%s: a key of another character", async (step) => {
    const { copy, campaign } = await at(placed, step);
    const built = lawfulGroup(copy, campaign, step);
    const key =
      step === "recognition"
        ? refereeDecisionKey(BAD_HASH)
        : built.writes[0]!.key.replace(`/pc/${PC_ID}/`, "/pc/pc-other/");
    await expectRefused(copy, campaign, withWrite(built, { key }), "VALUE_INVALID", keys[step]);
    await campaign.close();
  });
  it.each(STEPS)("%s: an extra field", async (step) => {
    const { copy, campaign } = await at(placed, step);
    const group = set({ extra: true })(lawfulGroup(copy, campaign, step));
    await expectRefused(copy, campaign, group, "VALUE_INVALID", contracts[step]);
    await campaign.close();
  });
  it.each(STEPS)("%s: a missing field", async (step) => {
    const { copy, campaign } = await at(placed, step);
    const group = withValue(lawfulGroup(copy, campaign, step), (v) => omit(v, "campaign_id"));
    await expectRefused(copy, campaign, group, "VALUE_INVALID", contracts[step]);
    await campaign.close();
  });
  it.each(STEPS)("%s: another governing rule", async (step) => {
    const { copy, campaign } = await at(placed, step);
    const built = lawfulGroup(copy, campaign, step);
    const rule =
      step === "outcome" ? { ...built.rule, clause: "another clause" } : EPISTEMIC_SETUP_RULE;
    await expectRefused(
      copy,
      campaign,
      { ...built, rule },
      "REFERENCE_INVALID", // the core citation check refuses first

      "a new write must use a current governing-rule citation for its value class",
    );
    await campaign.close();
  });
  it.each(STEPS)("%s: another owner writing the key", async (step) => {
    const { copy, campaign } = await at(placed, step);
    const built = lawfulGroup(copy, campaign, step);
    const owner = step === "outcome" ? "world_state" : "epistemic_access";
    const facet = step === "outcome" ? "world_locus" : "epistemic_access";
    const group = { ...withWrite(built, { owner, facet }), owner, facet };
    const before = copy.journal();
    expect(await campaign.store.commit(group)).toMatchObject({
      ok: false,
      error: { code: "KEY_NOT_ADMITTED", message: "key belongs to a different owner/facet" },
    });
    expect(copy.journal()).toBe(before);
    await campaign.close();
  });
  it.each(STEPS)("%s: a mixed group, an unrelated write first", async (step) => {
    const { copy, campaign } = await at(placed, step);
    const locus = campaign.store.getFact(worldLocusKey(WORLD_ID, NEW_LOCUS_ID))!;
    const lawful = lawfulGroup(copy, campaign, step);
    const foreign = {
      ...lawful.writes[0]!,
      key: worldLocusKey(WORLD_ID, "locus-mixed"),
      owner: locus.owner,
      facet: locus.facet,
      value: { ...(locus.value as Value), locus_id: "locus-mixed" },
    };
    const group = { ...lawful, writes: [foreign, ...lawful.writes] } as CommitGroup;
    // an older core check refuses first: owner and facet where the step's differ from the foreign write's, else citation
    const older =
      step === "correspondence"
        ? ([
            "REFERENCE_INVALID",
            "a new write must use a current governing-rule citation for its value class",
          ] as const)
        : (["WRITE_OWNER_MISMATCH", "a group may only write its own owner/facet"] as const);
    await expectRefused(copy, campaign, group, older[0], older[1]);
    await campaign.close();
  });

  it.each(STEPS)("%s: a second commit to the same slot", async (step) => {
    const { copy, campaign } = await at(placed, step);
    const group = lawfulGroup(copy, campaign, step);
    await must(campaign.store.commit(group));
    const before = copy.journal();
    const again = { ...group, group_id: "e-o2-test:again", intent_id: "e-o2-test:again-intent" };
    expect(await campaign.store.commit(again)).toMatchObject({
      ok: false,
      error: { code: "VERSION_CONFLICT", message: "expected_version is not current" },
    });
    expect(copy.journal()).toBe(before);
    await campaign.close();
  });

  it.each([
    [
      "both correspondence and absence",
      (v: Value) => ({ ...v, absence: absentAt(plain, "PLACE_NOT_ESTABLISHED") }),
    ],
    ["neither", (v: Value) => omit(v, "correspondence")],
  ])("recognition: %s", async (_, edit) => {
    const { copy, campaign } = await at(placed, "recognition");
    const group = withValue(lawfulGroup(copy, campaign, "recognition"), edit);
    await expectRefused(
      copy,
      campaign,
      group,
      "VALUE_INVALID",
      "value violates the referee_decision contract",
    );
    await campaign.close();
  });
});

describe("case 5: the link and the independent establishment (raw, store)", () => {
  type History = (groups: CommitGroup[]) => CommitGroup[];
  const locus = () => `operator-additional-locality:${localityIdOf(placed)}:locus`;
  const source = () => `operator-additional-locality:${localityIdOf(placed)}:source`;
  const edit =
    (id: () => string, change: (g: CommitGroup) => CommitGroup): History =>
    (groups) =>
      groups.map((g) => (g.group_id === id() ? change(g) : g));
  const rename =
    (id: () => string): History =>
    (groups) => {
      const from = id();
      const to = `${from}-other`;
      return groups.map((g) => ({
        ...g,
        group_id: g.group_id === from ? to : g.group_id,
        depends_on: g.depends_on.map((d) => (d === from ? to : d)),
      }));
    };
  const value = (change: (v: Value) => unknown) => (g: CommitGroup) => withValue(g, change);
  const owned = (owner: string) => (g: CommitGroup) => ({ ...withWrite(g, { owner }), owner });
  const faceted = (facet: string) => (g: CommitGroup) => ({ ...withWrite(g, { facet }), facet });
  const elsewhere = { fact_key: "world/world-other/profile", entity_id: "world-other" };
  const locality = (v: Value) => v["locality"] as Value;

  async function lawfulCorrespondence() {
    const original = await openSetup(cloneSetup(placed));
    const group = correspondenceGroup(original, localityIdOf(placed)).group;
    await original.close();
    return group;
  }

  it("control: the rebuilt history with nothing altered admits the lawful correspondence", async () => {
    const lawful = await lawfulCorrespondence();
    const store = await openStore(await rebuildHistory(placed, (groups) => groups));
    expect(await store.commit(lawful)).toMatchObject({ ok: true });
    await store.close();
  });

  const cases: [string, History][] = [
    ["the locus under another group id", rename(locus)],
    ["the source under another group id (a locus without its source)", rename(source)],
    [
      "the source naming another locus",
      edit(
        source,
        value((v) => ({
          ...v,
          locality: { ...locality(v), locus: { fact_key: "x", entity_id: "locus-elsewhere" } },
        })),
      ),
    ],
    [
      "the source committed before its locus",
      (groups) => {
        const l = groups.findIndex((g) => g.group_id === locus());
        const s = groups.findIndex((g) => g.group_id === source());
        const next = [...groups];
        next[l] = {
          ...groups[s]!,
          depends_on: groups[s]!.depends_on.filter((d) => d !== locus()),
          reads: groups[s]!.reads.filter((r) => !r.key.includes("/locus/")),
        };
        next[s] = groups[l]!;
        return next;
      },
    ],
    ["the locus under another facet", edit(locus, faceted("world_source_condition"))],
    ["the source under another facet", edit(source, faceted("world_locus"))],
    [
      "the locus of another world",
      edit(
        locus,
        value((v) => ({ ...v, world: elsewhere })),
      ),
    ],
    [
      "the source of another world",
      edit(
        source,
        value((v) => ({ ...v, locality: { ...locality(v), world: elsewhere } })),
      ),
    ],
    [
      "other locus content under the same id",
      edit(
        locus,
        value((v) => ({ ...v, designation: "another designation" })),
      ),
    ],
    [
      "other source content under the same id",
      edit(
        source,
        value((v) => ({ ...v, access_facts: [] })),
      ),
    ],
    [
      "a locus field the authored document cannot carry",
      edit(
        locus,
        value((v) => ({ ...v, acoustic_profile_v1: { any: true } })),
      ),
    ],
    [
      "the source at another key",
      edit(source, (g) =>
        withWrite(g, { key: g.writes[0]!.key.replace(NEW_SOURCE_KEY, "another-source") }),
      ),
    ],
    [
      "the locus at another key",
      (groups) => {
        const key = groups.find((g) => g.group_id === locus())!.writes[0]!.key;
        const moved = `${key}-elsewhere`;
        return groups.map((g) => {
          if (g.group_id === locus()) return withWrite(g, { key: moved });
          return {
            ...g,
            reads: g.reads.map((r) => (r.key === key ? { ...r, key: moved } : r)),
          };
        });
      },
    ],
    [
      "a second write beside the locus",
      edit(locus, (g) => ({
        ...g,
        writes: [...g.writes, { ...g.writes[0]!, key: `${g.writes[0]!.key}-twin` }],
      })),
    ],
  ];
  it.each(cases)("destination: %s", async (_, transform) => {
    const lawful = await lawfulCorrespondence();
    const twin = await rebuildHistory(placed, transform);
    const store = await openStore(twin);
    try {
      const held = lawful.reads.flatMap((r) => store.getFact(r.key) ?? []);
      const group = {
        ...lawful,
        reads: held.map((f) => ({ key: f.key, version: f.version })),
        depends_on: [...new Set(held.map((f) => f.provenance.group_id))],
      };
      await expectRefused(twin, { store } as never, group, "REFERENCE_INVALID", NOT_ESTABLISHED);
    } finally {
      await store.close();
    }
  });

  it.each([
    ["the locus", locus],
    ["the source", source],
  ])("the generic core will not store %s written by another owner", async (_, id) => {
    await expect(rebuildHistory(placed, edit(id, owned("epistemic_access")))).rejects.toThrow(
      "OWNER_NOT_REGISTERED",
    );
  });

  it.each([
    ["the locus", locus],
    ["the source", source],
  ])("the generic core will not store %s written at another expected version", async (_, id) => {
    await expect(
      rebuildHistory(
        placed,
        edit(id, (g) => withWrite(g, { expected_version: 1 })),
      ),
    ).rejects.toThrow("VERSION_CONFLICT");
  });

  it.each([
    ["locus_id", { locus_id: "locus-elsewhere" }],
    ["additional_locality_id", { additional_locality_id: "c".repeat(32) }],
  ])("destination: an altered %s establishes nothing", async (_, patch) => {
    const { copy, campaign } = await at(placed, "correspondence");
    const group = set(patch)(lawfulGroup(copy, campaign, "correspondence"));
    await expectRefused(copy, campaign, group, "REFERENCE_INVALID", NOT_ESTABLISHED);
    await campaign.close();
  });

  it("destination: a recorded link hash that is not the acquisition's is refused", async () => {
    const { copy, campaign } = await at(placed, "correspondence");
    const group = set({ link_hash: BAD_HASH })(lawfulGroup(copy, campaign, "correspondence"));
    await expectRefused(
      copy,
      campaign,
      group,
      "REFERENCE_INVALID",
      "the recorded place is not the one the authored link names",
    );
    await campaign.close();
  });

  it("destination: an established place the authored link does not name is refused", async () => {
    const setup = cloneSetup(mismatch);
    const campaign = await openSetup(setup);
    // the established locality is real; the retained link names another identity
    const lawful = correspondenceGroup(campaign, localityIdOf(setup)).group;
    await expectRefused(
      setup,
      campaign,
      lawful,
      "REFERENCE_INVALID",
      "the recorded place is not the one the authored link names",
    );
    await campaign.close();
  });
});

describe("case 6: no correspondence", () => {
  async function withheldRun(source: StrictSetup, reason: string) {
    const setup = cloneSetup(source);
    await bindPlaceHost(setup);
    expect(await produce(setup)).toMatchObject({ status: "REFEREE_PENDING" });
    const [pending] = await pendingQuestions(setup);
    const { context } = await questionDocument(setup, pending!.task_id);
    expect(context.correspondence_exists).toBe(false);
    await must(hostAnswers(setup, pending!.task_id, withheld("NO_CORRESPONDENCE")));
    expect(await produce(setup)).toMatchObject({ status: "RECORDED", outcome: "WITHHELD" });
    const campaign = await openSetup(setup);
    const acquisition = acquisitionOf(campaign).record;
    expect(campaign.store.getFact(refereeDecisionKey(setupTaskId(campaign)))!.value).toMatchObject({
      absence: { reason },
      verdict: "WITHHELD",
      ground: "NO_CORRESPONDENCE",
    });
    expect(
      campaign.store.getFact(setupPlaceCorrespondenceKey(acquisition.world_id, PC_ID)),
    ).toBeUndefined();
    const earned = campaign.store.getFact(setupEarnedPlaceKey(PC_ID))!.value as Value;
    expect(Object.keys(earned)).not.toContain("earned_place_id");
    expect(campaign.verify()).toEqual([]);
    await campaign.close();
  }

  it("plain: an unestablished place records WITHHELD and no World-State fact", () =>
    withheldRun(plain, "PLACE_NOT_ESTABLISHED"));
  it("current: the current locus records WITHHELD and no World-State fact", () =>
    withheldRun(current, "PLACE_IS_CURRENT_LOCUS"));

  it("destination: a forged absence for an eligible place is refused", async () => {
    const setup = cloneSetup(placed);
    const campaign = await openSetup(setup);
    const group = recognitionGroup(campaign, {
      absence: absentAt(placed, "PLACE_NOT_ESTABLISHED"),
    }).group;
    await expectRefused(
      setup,
      campaign,
      group,
      "REFERENCE_INVALID",
      "a correspondence is possible: the absence of one cannot be recorded",
    );
    await campaign.close();
  });

  it.each([
    ["plain", "PLACE_NOT_ESTABLISHED", "PLACE_IS_CURRENT_LOCUS"],
    ["current", "PLACE_IS_CURRENT_LOCUS", "PLACE_NOT_ESTABLISHED"],
  ] as const)("%s: %s swapped for %s is refused", async (variant, truth, claimed) => {
    const setup = cloneSetup(variant === "plain" ? plain : current);
    const campaign = await openSetup(setup);
    const absence = { ...absentAt(setup, truth), reason: claimed };
    await expectRefused(
      setup,
      campaign,
      recognitionGroup(campaign, { absence }).group,
      "REFERENCE_INVALID",
      "the recorded reason is not the one that applies at this setup cut",
    );
    await campaign.close();
  });

  it("current: no correspondence may name the place the character stands at", async () => {
    const source = await openSetup(cloneSetup(placed));
    const lawful = correspondenceGroup(source, localityIdOf(placed)).group;
    await source.close();
    const setup = cloneSetup(current);
    const campaign = await openSetup(setup);
    expect(custodyLocusOf(campaign)).toBe(LOCUS_ID);
    const { record } = acquisitionOf(campaign);
    const group = set({ locus_id: LOCUS_ID, link_hash: record.link_hash })(
      retarget(lawful, campaign),
    );
    await expectRefused(
      setup,
      campaign,
      group,
      "REFERENCE_INVALID",
      "the linked place is where the character stands: no correspondence is recorded",
    );
    await campaign.close();
  });
});

const recordingFs = () => {
  const touched: string[] = [];
  const fs = new Proxy(nodeFs, {
    get: (target, name) => {
      const value = Reflect.get(target, name) as unknown;
      return typeof value !== "function"
        ? value
        : (path: string, ...rest: unknown[]) => {
            touched.push(String(path));
            return (value as (...a: unknown[]) => unknown).call(target, path, ...rest);
          };
    },
  }) as FsOps;
  return { fs, touched };
};

describe("case 7: invalid evidence is not a negative (producer, destination)", () => {
  async function stops(setup: StrictSetup, reason: string | RegExp) {
    const before = setup.journal();
    const result = await produce(setup);
    expect(result).toMatchObject({ status: "REFUSED" });
    const reasons = (result as { reasons: readonly string[] }).reasons.join("; ");
    if (typeof reason === "string") expect(reasons).toBe(reason);
    else expect(reasons).toMatch(reason);
    expect(setup.journal()).toBe(before);
    expect(await pendingQuestions(setup)).toEqual([]);
  }
  const bound = async () => {
    const setup = cloneSetup(placed);
    await bindPlaceHost(setup);
    return setup;
  };

  it("another strict-setup key: the setup is not verified, so the link is never read", async () => {
    const setup = await bound();
    const before = setup.journal();
    expect(await produce(setup, { strictSetupMacKey: Buffer.alloc(32, 1) })).toEqual({
      status: "REFUSED",
      reasons: ["the strict setup of this campaign is not verified"],
    });
    expect(setup.journal()).toBe(before);
    expect(await pendingQuestions(setup)).toEqual([]);
  });

  it("a missing receipt", async () => {
    const setup = await bound();
    rmSync(linkDir(setup), { recursive: true });
    await stops(setup, "there is no retained author link");
  });
  it("an unreadable receipt", async () => {
    const setup = await bound();
    for (const name of readdirSync(linkDir(setup))) writeFileSync(join(linkDir(setup), name), "x");
    await stops(setup, /.+/);
  });
  it("a malformed receipt", async () => {
    const setup = await bound();
    await rewriteReceipt(setup, (r) => ({ ...r, extra: true }));
    await stops(setup, "the retained author link is malformed");
  });
  it.each([
    ["campaign_id", "the receipt belongs to another campaign"],
    ["world_id", "the receipt belongs to another world"],
    ["pc_id", "the receipt belongs to another character"],
  ])("a receipt for another %s", async (field, reason) => {
    const setup = await bound();
    await rewriteReceipt(setup, (r) => ({ ...r, link: { ...r.link, [field]: "other-identity" } }));
    await stops(setup, reason);
  });
  it.each(["setup_id", "proof_hash", "reserved_id", "link_hash"])(
    "a receipt whose %s differs",
    async (field) => {
      const setup = await bound();
      await rewriteReceipt(setup, (r) =>
        field === "reserved_id"
          ? { ...r, link: { ...r.link, reserved_id: `${RESERVED_ID}-other` } }
          : { ...r, [field]: "d".repeat(64) },
      );
      await stops(setup, `the retained author link differs in ${field}`);
    },
  );
  it("no host bound to the operation: nothing is written", async () => {
    await stops(
      cloneSetup(placed),
      "no game-master host is bound to the setup recognition operation",
    );
  });

  it("custody without an acquisition: NOT_APPLICABLE with no link read, question or write", async () => {
    const setup = cloneSetup(custody);
    await bindPlaceHost(setup);
    const before = setup.journal();
    const { fs, touched } = recordingFs();
    expect(await produce(setup, { ledgerFs: fs })).toEqual({ status: "NOT_APPLICABLE" });
    expect(touched.filter((path) => path.startsWith(linkDir(setup)))).toEqual([]);
    expect(touched.filter((path) => path.includes("referee-"))).toEqual([]);
    expect(setup.journal()).toBe(before);
    expect(await pendingQuestions(setup)).toEqual([]);
  });
  it("control: the same recorder sees the link read and the exchange once there is an acquisition", async () => {
    const setup = await bound();
    const { fs, touched } = recordingFs();
    await produce(setup, { ledgerFs: fs });
    expect(touched.filter((path) => path.startsWith(linkDir(setup))).length).toBeGreaterThan(0);
    expect(touched.filter((path) => path.includes("referee-")).length).toBeGreaterThan(0);
  });
});

describe("case 8: the answers", () => {
  it.each(["REFERENT_AMBIGUOUS", "ESTABLISHED_INCOMPATIBILITY"] as const)(
    "destination: a lawful %s is a durable WITHHELD with a correspondence recorded",
    async (ground) => {
      const setup = cloneSetup(placed);
      await bindPlaceHost(setup);
      await produce(setup);
      const [pending] = await pendingQuestions(setup);
      const { context } = await questionDocument(setup, pending!.task_id);
      const ref =
        ground === "REFERENT_AMBIGUOUS" ? context.statement.ref : context.existence_contract.ref;
      await must(hostAnswers(setup, pending!.task_id, withheld(ground, [ref])));
      expect(await produce(setup)).toMatchObject({ status: "RECORDED", outcome: "WITHHELD" });
      const campaign = await openSetup(setup);
      expect(campaign.store.getFact(refereeDecisionKey(pending!.task_id))!.value).toMatchObject({
        ground,
        cited: [ref],
      });
      expect(campaign.verify()).toEqual([]);
      await campaign.close();
    },
  );

  it("destination: a refused answer changes nothing and may be given again", async () => {
    const setup = cloneSetup(placed);
    await bindPlaceHost(setup);
    await produce(setup);
    const [pending] = await pendingQuestions(setup);
    await must(hostAnswers(setup, pending!.task_id, withheld("NO_CORRESPONDENCE")));
    const before = setup.journal();
    expect(await produce(setup)).toMatchObject({ status: "REFUSED" });
    expect(setup.journal()).toBe(before);
    expect(await pendingQuestions(setup)).toMatchObject([{ task_id: pending!.task_id }]);
    await must(hostAnswers(setup, pending!.task_id, recognized()));
    expect(await produce(setup)).toMatchObject({ status: "RECORDED", outcome: "RECOGNIZED" });
  });

  it("destination: the referee tool refuses a malformed or ill-paired answer and keeps the question open", async () => {
    const setup = cloneSetup(placed);
    await bindPlaceHost(setup);
    await produce(setup);
    const [pending] = await pendingQuestions(setup);
    const tools = refereeTools(setup);
    const shapeless = await tools.submit(pending!.task_id, { ...recognized(), verdict: "MAYBE" });
    expect(shapeless.refused).toBe(true);
    expect(shapeless.text).toMatch(/^the answer does not satisfy the shape: verdict/);
    expect(await tools.submit(pending!.task_id, withheld("NO_CORRESPONDENCE"))).toEqual({
      refused: true,
      text: "with a correspondence, WITHHELD rests on REFERENT_AMBIGUOUS or ESTABLISHED_INCOMPATIBILITY",
    });
    expect(await pendingQuestions(setup)).toMatchObject([{ task_id: pending!.task_id }]);
    expect((await tools.submit(pending!.task_id, recognized())).refused).toBe(false);
    await tools.end();
    expect(await produce(setup)).toMatchObject({ status: "RECORDED", outcome: "RECOGNIZED" });
  });

  const verdicts = ["RECOGNIZED", "WITHHELD"] as const;
  const grounds = [
    null,
    "REFERENT_AMBIGUOUS",
    "ESTABLISHED_INCOMPATIBILITY",
    "NO_CORRESPONDENCE",
  ] as const;
  const citations = [
    "none",
    "statement",
    "contract",
    "stale statement",
    "an undelivered fact",
  ] as const;
  /** The whole lawful set, as literals: verdict, ground, citation. */
  const LAWFUL = {
    present: [
      "RECOGNIZED/null/none",
      "WITHHELD/REFERENT_AMBIGUOUS/statement",
      "WITHHELD/ESTABLISHED_INCOMPATIBILITY/contract",
    ],
    absent: ["WITHHELD/NO_CORRESPONDENCE/none"],
  };

  it.each(["present", "absent"] as const)(
    "every other verdict, ground and citation is refused (correspondence %s, raw)",
    async (path) => {
      const source = path === "present" ? placed : plain;
      const options = path === "present" ? {} : absent();
      const { copy, campaign } = await at(source, "recognition", options);
      const { context } = deliveredOf(campaign, path === "present");
      const cited = {
        none: [],
        statement: [context.statement.ref],
        contract: [context.existence_contract.ref],
        "stale statement": [{ ...context.statement.ref, version: 2 }],
        "an undelivered fact": [{ fact_key: worldPcLocusCustodyKey(PC_ID), version: 1 }],
      };
      const lawful = lawfulGroup(copy, campaign, "recognition", options);
      const before = copy.journal();
      let refused = 0;
      for (const verdict of verdicts)
        for (const ground of grounds)
          for (const citation of citations) {
            const name = `${verdict}/${ground}/${citation}`;
            if (LAWFUL[path].includes(name)) continue;
            const group = set({ verdict, ground, cited: cited[citation] })(lawful);
            const result = await campaign.store.commit(group);
            expect(result.ok ? "committed" : result.error.code, name).toBe("VALUE_INVALID");
            refused += 1;
          }
      expect(refused).toBe(path === "present" ? 37 : 39);
      expect(copy.journal()).toBe(before);
      expect(await campaign.store.commit(lawful)).toMatchObject({ ok: true });
      await campaign.close();
    },
  );

  it("destination: no second record, reroll or overwrite, and one of two racing answers wins", async () => {
    const { copy, campaign } = await at(placed, "recognition");
    const { context } = deliveredOf(campaign, true);
    const answers = [recognized(), withheld("REFERENT_AMBIGUOUS", [context.statement.ref])];
    const raced = await Promise.all(
      answers.map((answer) => campaign.recordSetupPlaceRecognition(recording(copy, answer))),
    );
    expect(raced.filter((r) => r.ok)).toHaveLength(1);
    const loser = answers[raced[0]!.ok ? 1 : 0]!;
    const before = copy.journal();
    expect(await campaign.recordSetupPlaceRecognition(recording(copy, loser))).toMatchObject({
      ok: false,
      error: { code: "INTENT_CONFLICT" },
    });
    expect(campaign.store.getFact(refereeDecisionKey(setupTaskId(campaign)))!.version).toBe(1);
    expect(copy.journal()).toBe(before);
    await campaign.close();
  });

  const refs = (change: (r: Value[]) => unknown) => (g: CommitGroup) =>
    withValue(g, (v) => ({
      ...v,
      input: { ...(v["input"] as Value), refs: change((v["input"] as { refs: Value[] }).refs) },
    }));
  const inexact =
    "the input refs are not exactly the two delivered sources at their committed versions";
  const contractViolation = "value violates the referee_decision contract";
  const forged: Fault[] = [
    [
      "a forged ref version",
      "REFERENCE_INVALID",
      inexact,
      refs((r) => [r[0], { ...r[1], version: 2 }]),
    ],
    [
      "a forged ref group",
      "REFERENCE_INVALID",
      inexact,
      refs((r) => [r[0], { ...r[1], group_id: "e-o2-test:nothing" }]),
    ],
    ["a missing ref", "VALUE_INVALID", contractViolation, refs((r) => [r[0]])],
    ["an extra ref", "VALUE_INVALID", contractViolation, refs((r) => [...r, r[0]])],
    ["swapped refs", "REFERENCE_INVALID", inexact, refs((r) => [r[1], r[0]])],
    [
      "a wrong digest",
      "REFERENCE_INVALID",
      "the input digest is not that of the delivered context",
      (g) => withValue(g, (v) => ({ ...v, input: { ...(v["input"] as Value), digest: BAD_HASH } })),
    ],
    [
      "a wrong task id",
      "REFERENCE_INVALID",
      "the task identity is not the one this setup cut derives",
      (g) => ({
        ...withWrite(set({ task_id: BAD_HASH })(g), { key: refereeDecisionKey(BAD_HASH) }),
        group_id: `referee:group:v1:${BAD_HASH}`,
        intent_id: `referee:intent:v1:${BAD_HASH}`,
        cause: `referee:decision:v1:${BAD_HASH}`,
      }),
    ],
    [
      "another group identity",
      "REFERENCE_INVALID",
      "the record is at the key and under the identities its task derives",
      (g) => ({ ...g, group_id: "e-o2-test:other" }),
    ],
    [
      "another intent identity",
      "REFERENCE_INVALID",
      "the record is at the key and under the identities its task derives",
      (g) => ({ ...g, intent_id: "e-o2-test:other-intent" }),
    ],
    [
      "another cause",
      "REFERENCE_INVALID",
      "the record is at the key and under the identities its task derives",
      (g) => ({ ...g, cause: "e-o2-test:other-cause" }),
    ],
    [
      "an extra read",
      "REFERENCE_INVALID",
      READS.recognition,
      (g) => ({
        ...g,
        reads: [...g.reads, { key: worldPcLocusCustodyKey(PC_ID), version: 1 }],
      }),
    ],
    [
      "an extra dependency",
      "REFERENCE_INVALID",
      DEPENDS.recognition,
      // the generic core refuses a dependency that is not committed, so a committed one is repeated
      (g) => ({ ...g, depends_on: [...g.depends_on, g.depends_on[0]!] }),
    ],
    [
      "a missing contract read",
      "REFERENCE_INVALID",
      READS.recognition,
      (g) => without(g, (k) => k === pcExistenceContractKey(PC_ID)),
    ],
    [
      "a missing dependency",
      "REFERENCE_INVALID",
      DEPENDS.recognition,
      (g) => ({ ...g, depends_on: g.depends_on.slice(1) }),
    ],
    [
      "an authority that is not the game master's",
      "VALUE_INVALID",
      "a setup recognition carries role.gm + permission.rule.adjudicate",
      (g) =>
        withValue(g, (v) => ({
          ...v,
          authority: { ...(v["authority"] as Value), role: "role.player" },
        })),
    ],
  ];
  it.each(forged)("destination: %s is refused (raw)", async (_, code, message, edit) => {
    const { copy, campaign } = await at(placed, "recognition");
    const group = edit(lawfulGroup(copy, campaign, "recognition"));
    await expectRefused(copy, campaign, group, code, message);
    await campaign.close();
  });

  it("current: without the custody read or dependency the current-locus absence is refused", async () => {
    const setup = cloneSetup(current);
    const campaign = await openSetup(setup);
    const options = { absence: absentAt(setup, "PLACE_IS_CURRENT_LOCUS") };
    const group = recognitionGroup(campaign, options).group;
    const custodyKey = worldPcLocusCustodyKey(PC_ID);
    expect(group.reads.map((r) => r.key)).toContain(custodyKey);
    await expectRefused(
      setup,
      campaign,
      without(group, (k) => k === custodyKey),
      "REFERENCE_INVALID",
      READS.recognition,
    );
    await expectRefused(
      setup,
      campaign,
      dropDependency(group, campaign.store.getFact(custodyKey)!.provenance.group_id),
      "REFERENCE_INVALID",
      DEPENDS.recognition,
    );
    expect(await campaign.store.commit(group)).toMatchObject({ ok: true });
    await campaign.close();
  });
});

describe("case 9: the result precedes the entitlement (raw, destination)", () => {
  async function neither(
    setup: StrictSetup,
    campaign: Awaited<ReturnType<typeof openSetup>>,
    group: CommitGroup,
    code: string,
    message: string,
  ) {
    await expectRefused(setup, campaign, group, code, message);
    expect(campaign.store.getFact(setupEarnedPlaceKey(PC_ID))).toBeUndefined();
    await campaign.close();
  }
  async function recognisedElsewhere() {
    const source = await at(placed, "outcome");
    const built = outcomeGroup(source.campaign).group;
    await source.campaign.close();
    return built;
  }

  it("a missing result: an entitlement with no ruling behind it", async () => {
    const built = await recognisedElsewhere();
    const { copy, campaign } = await at(placed, "recognition");
    const group = retarget(built, campaign);
    await neither(copy, campaign, group, "REFERENCE_INVALID", CLOSED.ruling);
  });
  it("an invalid result: RECOGNIZED over a WITHHELD ruling", async () => {
    const recognised = await recognisedElsewhere();
    const { copy, campaign } = await at(placed, "recognition");
    const cited = [deliveredOf(campaign, true).context.statement.ref];
    const ruled = recognitionGroup(campaign, {
      answer: withheld("REFERENT_AMBIGUOUS", cited),
    });
    await must(campaign.store.commit(ruled.group));
    const built = outcomeGroup(campaign).group;
    // the reads and dependencies a RECOGNIZED result needs, taken here, so that only the verdict rule stands in its way
    const { reads, depends_on } = retarget(recognised, campaign);
    expect(reads.map((r) => r.key)).toEqual(recognised.reads.map((r) => r.key));
    const forged = withValue({ ...built, reads, depends_on }, (v) => ({
      ...valueOf(recognised),
      recognition: v["recognition"],
      acquisition: v["acquisition"],
      correspondence: ruled.record.correspondence,
    }));
    await neither(
      copy,
      campaign,
      forged,
      "VALUE_INVALID",
      "the outcome is not the verdict the game master ruled",
    );
  });
  it("a forged result: the entitlement pins another ruling", async () => {
    const { copy, campaign } = await at(placed, "outcome");
    const forged = repin(lawfulGroup(copy, campaign, "outcome"), "recognition", {
      group_sha256: BAD_HASH,
    });
    await neither(
      copy,
      campaign,
      forged,
      "REFERENCE_INVALID",
      "the outcome does not pin the recognition ruling of this setup cut",
    );
  });
});

describe("case 10: the question (destination)", () => {
  it("holds the statement's text and no acquisition value, hidden id or place fact", async () => {
    const setup = cloneSetup(placed);
    await bindPlaceHost(setup);
    await produce(setup);
    const [pending] = await pendingQuestions(setup);
    const document = await questionDocument(setup, pending!.task_id);
    const campaign = await openSetup(setup);
    const { record, fact } = acquisitionOf(campaign);
    const contract = campaign.store.getFact(pcExistenceContractKey(PC_ID))!;
    await campaign.close();
    const shown = JSON.stringify(document);
    expect(shown).toContain(STATEMENT);
    const doc = twoFactLocality();
    const hidden = [
      record.reserved_id,
      record.link_hash,
      record.candidate_digest,
      record.referee.fact_key,
      "ORIGIN_MEMORY",
      record.custody.group_id,
      fact.provenance.group_id,
      localityIdOf(setup),
      NEW_LOCUS_ID,
      NEW_SOURCE_KEY,
      record.world_id,
      doc.locus.designation,
      ...[...doc.locus.constraints, ...doc.source.access_facts].map(
        (c: { statement: string }) => c.statement,
      ),
    ];
    // each is really present on the trusted side, so its absence from the question means something
    const trusted = setup.journal();
    for (const value of hidden) {
      expect(trusted, value).toContain(value);
      expect(shown, value).not.toContain(value);
    }
    // the delivered Existence Contract carries its own character identity (order item 3)
    expect(JSON.stringify(contract.value)).toContain(PC_ID);
    expect(document.context.statement).toEqual({
      ref: { fact_key: setupAcquisitionKey(PC_ID), version: 1 },
      text: STATEMENT,
    });
    expect(Object.keys(document.context)).toEqual([
      "operation",
      "statement",
      "existence_contract",
      "correspondence_exists",
    ]);
  });
});

const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });

describe("case 10: the three records reach nothing the player or another referee is shown", () => {
  it("destination: not the Mirror, status, observation, player view or any other referee file", async () => {
    const setup = cloneSetup(placed);
    await bindPlaceHost(setup);
    await produce(setup);
    const [pending] = await pendingQuestions(setup);
    await must(hostAnswers(setup, pending!.task_id, recognized()));
    expect(await produce(setup)).toMatchObject({ status: "RECORDED" });

    // an observation afterwards gives the referee a fresh input and the player a view
    const host = startScriptedHost(setup.dirs, endowmentPolicy());
    const observed = await observeSurroundings({
      campaignDir: setup.dirs.campaignDir,
      campaignId: setup.campaignId,
      pcId: setup.pcId,
      terminal: scriptedTerminal("confirm"),
    }).finally(() => host.stop());
    expect(observed.status).toBe("OBSERVATION_RECEIVED");
    const opened = await openSession({
      campaignDir: setup.dirs.campaignDir,
      campaignId: setup.campaignId,
    });
    if (!opened.ok) throw new Error(JSON.stringify(opened.refusal));
    const status = await characterStatus(opened.session, setup.dirs.operatorDir);
    expect(status.details.length).toBeGreaterThan(0);
    await opened.session.close();

    const campaign = await openSetup(setup);
    const earned = campaign.store.getFact(setupEarnedPlaceKey(PC_ID))!.value as Value;
    const marks = [
      recognized().reason,
      earned["earned_place_id"] as string,
      earned["recognition_id"] as string,
      "setup-place-correspondence",
      "setup-earned-place",
    ];
    const keep = join(setup.dirs.operatorDir, keepFileName(setup.campaignId));
    const mirror = mirrorItems(JSON.parse(readFileSync(keep, "utf8")).contract);
    expect(mirror.length).toBeGreaterThan(0);
    const view = readCurrentObservationGlance(
      bindTrustedCurrentPlayerContext({ view: campaign.store, recipient_id: setup.pcId }),
      { operation: "read_current_observation_glance" },
    );
    expect(view).toMatchObject({ ok: true });
    await campaign.close();
    // each mark is really in the journal or the exchange, so its absence elsewhere means something
    const exchange = filesUnder(setup.dirs.operatorDir).map((path) => ({
      path,
      text: readFileSync(path, "utf8"),
    }));
    const truth = setup.journal() + exchange.map((f) => f.text).join("");
    for (const mark of marks) {
      expect(truth, mark).toContain(mark);
      expect(JSON.stringify([mirror, status, observed, view]), mark).not.toContain(mark);
    }
    // referee files that are not this question's own say nothing of it
    const others = exchange.filter(
      (f) => f.path.includes("referee") && !f.path.includes(pending!.task_id),
    );
    expect(others.length).toBeGreaterThan(0);
    for (const mark of marks)
      for (const file of others) expect(file.text, `${mark} in ${file.path}`).not.toContain(mark);
  });
});

describe("case 14: the ordinary path is untouched", () => {
  it("a no-statement setup ends at custody; the producer reads no link, asks nothing, writes nothing", async () => {
    const setup = await strictSetupAtCustody({ statement: null });
    await bindPlaceHost(setup);
    const campaign = await openSetup(cloneSetup(setup));
    const custodyFact = campaign.store.getFact(worldPcLocusCustodyKey(PC_ID))!;
    expect(campaign.store.lookupReceipt(custodyFact.provenance.intent_id)!.revision).toBe(
      campaign.store.head().revision,
    );
    expect(campaign.store.listFacts().filter((f) => f.owner === "epistemic_access")).toEqual([]);
    await campaign.close();
    const before = setup.journal();
    const { fs, touched } = recordingFs();
    expect(await produce(setup, { ledgerFs: fs })).toEqual({ status: "NOT_APPLICABLE" });
    expect(touched.filter((path) => path.startsWith(linkDir(setup)))).toEqual([]);
    expect(touched.filter((path) => path.includes("referee-"))).toEqual([]);
    expect(setup.journal()).toBe(before);
    expect(await pendingQuestions(setup)).toEqual([]);
  });
});

describe("case 15: the rules address what they need", () => {
  it("destination: admitting the three steps lists no facts", async () => {
    const setup = cloneSetup(placed);
    const campaign = await openSetup(setup);
    const listed = vi.spyOn(campaign.store, "listFacts");
    for (const step of STEPS) await must(campaign.store.commit(lawfulGroup(setup, campaign, step)));
    expect(listed).not.toHaveBeenCalled();
    listed.mockRestore();
    await campaign.close();
  });
});
