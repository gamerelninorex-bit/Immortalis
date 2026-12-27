import { ARRIVE_LOOK_1_CHECKPOINT_SUFFIX } from "../support/arrive-look-1-scoped-deltas.ts";
/**
 * The V2 landing: the owner history (E-O1b, E-O2) and FORCE-1a on one line of code. Case 5 runs both in one campaign, and
 * case 3 opens a checkpoint earned under each identity that preceded the landing's.
 * Shipped operator code throughout; the admission is the testkit enrolment a strict setup needs, so this is mechanism only.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  OWNER_MILITARY,
  populationCommitmentKey,
  setupAcquisitionKey,
  setupEarnedPlaceKey,
} from "@immortalis/contracts";
import { readPopulationCommitments, type CanonicalCampaign } from "@immortalis/engine";
import { establishInitialPopulation, runCli } from "@immortalis/operator";
import { E_OWNER_V2_CHECKPOINT_SEGMENT } from "../../packages/engine/src/owners/admission.ts";
import { T_ACT2_R1_CUSTODY_CHECKPOINT_SEGMENT } from "../../packages/engine/src/temporal/effect-custody.ts";
import {
  cloneSetup,
  earnCheckpoint,
  manifestOf,
  openSetup,
  unrelatedCommit,
  type StrictSetup,
} from "../support/e-o1b-contexts.ts";
import {
  bindPlaceHost,
  hostAnswers,
  pendingQuestions,
  produce,
  recognized,
  setupWithAcquisition,
} from "../support/e-o2-contexts.ts";
import { FORCE_1A_CHECKPOINT_SEGMENT } from "../support/force-1a-scoped-deltas.ts";
import { FORCE_2A_CHECKPOINT_SEGMENT } from "../support/force-2a-scoped-deltas.ts";
import { FORCE_2B_CHECKPOINT_SEGMENT } from "../support/force-2b-scoped-deltas.ts";
import { FORCE_2C_CHECKPOINT_SEGMENT } from "../support/force-2c-scoped-deltas.ts";
import { OFFICE_1_CHECKPOINT_SEGMENT } from "../support/office-1-scoped-deltas.ts";
import { OFFICE_2A_CHECKPOINT_SEGMENT } from "../support/office-2a-scoped-deltas.ts";
import { LEDGER_ID, populationDoc, writePopulation } from "../support/initial-population.ts";
import { scriptedTerminal } from "../support/operator.ts";
import { must } from "../support/temporal.ts";
import {
  E_O1B_DRAFT_CHECKPOINT_SEGMENT,
  E_O2_DRAFT_CHECKPOINT_SEGMENT,
} from "../support/v2-landing-scoped-deltas.ts";

vi.setConfig({ testTimeout: 180_000 });

/** A strict setup's canonical time is zero, in seconds; the close is the first one Population resolves. */
const T_SETUP = { unit: "seconds", value: 0 };
const T_CLOSE = { unit: "seconds", value: 60 };

const formationFile = (act: unknown) =>
  writePopulation({ format: "immortalis-formation-act", format_version: 1, act });
const MUSTER = {
  kind: "MUSTER",
  ledger_id: LEDGER_ID,
  formation: {
    formation_id: "company",
    command_mechanism: "An elder is followed by consent.",
    purpose: "Watch the ford.",
  },
  unit_ids: ["unit-01", "unit-02"],
  ruling: "The two households nearest the ford answer the elder's call.",
};
const DISBAND = { kind: "DISBAND", ledger_id: LEDGER_ID, formation_id: "company" };

/** The owner history's records, the referee's decisions among them, and FORCE-1a's, as committed (value and version). */
const recordsOf = (campaign: CanonicalCampaign) => {
  const facts = campaign.store.listFacts();
  const pick = (keep: (key: string, owner: string) => boolean) =>
    facts
      .filter((f) => keep(f.key, f.owner))
      .map((f) => ({ key: f.key, version: f.version, value: f.value }))
      .sort((a, b) => a.key.localeCompare(b.key));
  return {
    owner: pick(
      (key, owner) =>
        owner === "epistemic_access" ||
        key.startsWith("referee/") ||
        key.endsWith("/setup-place-correspondence"),
    ),
    force: pick(
      (key, owner) => owner === OWNER_MILITARY || key === populationCommitmentKey(LEDGER_ID),
    ),
  };
};

/** Opens under the landing's admission (canonical integrity runs in every open), counting the revisions replay judges. */
async function judgedOnOpen(setup: StrictSetup) {
  const spy = vi.spyOn(setup.admission(), "verifyHistorical");
  try {
    const campaign = await openSetup(setup);
    const out = {
      judged: spy.mock.calls.length,
      revision: campaign.store.head().revision,
      records: recordsOf(campaign),
    };
    await campaign.close();
    return out;
  } finally {
    spy.mockRestore();
  }
}

let setup: StrictSetup;
beforeAll(async () => {
  const doc = populationDoc();
  const populationFile = writePopulation({
    ...doc,
    ledger: { ...doc.ledger, point: T_SETUP },
    first_close: { at: T_CLOSE, statement: "The evening reckoning." },
  });
  setup = await setupWithAcquisition({
    destination: true,
    beforePlace: async (dirs) => {
      const established = await establishInitialPopulation({
        ...dirs,
        campaignId: "campaign-ashfall",
        populationFile,
        terminal: scriptedTerminal("confirm"),
      });
      expect(established.status).toBe("POPULATION_READY");
    },
  });
}, 600_000);

describe("case 5: the owner history and FORCE-1a in one campaign", () => {
  it("recognises the place, advances to the first close, raises and stands down a company", async () => {
    await bindPlaceHost(setup);
    expect(await produce(setup)).toMatchObject({ status: "REFEREE_PENDING" });
    const [pending] = await pendingQuestions(setup);
    await must(hostAnswers(setup, pending!.task_id, recognized()));
    expect(await produce(setup)).toMatchObject({ status: "RECORDED", outcome: "RECOGNIZED" });
    const recognised = (await judgedOnOpen(setup)).records;
    expect(recognised.owner.map((r) => r.key)).toEqual(
      expect.arrayContaining([setupAcquisitionKey(setup.pcId), setupEarnedPlaceKey(setup.pcId)]),
    );
    expect(recognised.force).toEqual([]);

    const where = ["--campaign", setup.dirs.campaignDir, "--campaign-id", setup.campaignId];
    const shipped = async (...argv: string[]) => {
      const lines: string[] = [];
      const code = await runCli(argv, {
        terminal: scriptedTerminal("confirm"),
        out: (line) => lines.push(line),
      });
      return { code, out: lines.join("\n") };
    };
    const change = (act: unknown) =>
      shipped("change-formation", ...where, "--formation-file", formationFile(act));

    // nobody can be claimed before Population's first close, which establish-population registered and nothing has run
    const before = setup.journal();
    expect((await change(MUSTER)).out).toContain("FORMATION_REFUSED NO_POPULATION_CLOSE");
    expect(setup.journal()).toBe(before);

    const advanced = await shipped(
      "pc-target-advance",
      ...where,
      "--target-unit",
      T_CLOSE.unit,
      "--target-value",
      String(T_CLOSE.value),
    );
    expect(advanced.out).toContain("PC_TARGET_ADVANCE_COMMITTED");
    for (const act of [MUSTER, DISBAND]) {
      const done = await change(act);
      expect(done.out).toContain("STATUS FORMATION_CHANGED");
      expect(done.code).toBe(0);
    }

    const warm = await judgedOnOpen(setup);
    expect(warm.records.owner).toEqual(expect.arrayContaining(recognised.owner));
    expect(warm.records.force.map((r) => r.key)).toEqual([
      "military/formation/company",
      populationCommitmentKey(LEDGER_ID),
    ]);
    const campaign = await openSetup(setup);
    expect(readPopulationCommitments(campaign.store, LEDGER_ID)?.value.commitments).toEqual([]);
    await campaign.close();

    // a strict replay: a copy whose checkpoint was earned under an unrelated identity is judged from the first revision
    const twin = cloneSetup(setup);
    await earnCheckpoint(twin, "v2-landing-test:unrelated");
    const strict = await judgedOnOpen(twin);
    expect(strict.judged).toBe(strict.revision);
    expect(strict.records).toEqual(warm.records);
  });
});

describe("case 3: a checkpoint earned before the switch", () => {
  const earlier: readonly [name: string, identity: (landing: string) => string][] = [
    ["main (FORCE-1a)", (v) => v.replace(E_OWNER_V2_CHECKPOINT_SEGMENT, "")],
    [
      "the E-O1b draft head",
      (v) =>
        v
          .replace(FORCE_1A_CHECKPOINT_SEGMENT, "")
          .replace(E_OWNER_V2_CHECKPOINT_SEGMENT, E_O1B_DRAFT_CHECKPOINT_SEGMENT),
    ],
    [
      "the E-O2 draft head",
      (v) =>
        v
          .replace(FORCE_1A_CHECKPOINT_SEGMENT, "")
          .replace(E_OWNER_V2_CHECKPOINT_SEGMENT, E_O2_DRAFT_CHECKPOINT_SEGMENT),
    ],
  ];

  it.each(earlier)("under %s: replays strictly once, then only the tail", async (_, identity) => {
    const twin = cloneSetup(setup);
    const current = twin.admission().checkpointVerifierId!;
    // each earlier identity as it was: none of them carried FORCE-2a's, FORCE-2b's, OFFICE-1's or FORCE-2c's segment, which this build
    // appends after the landing's
    const landing = current.replace(
      FORCE_2A_CHECKPOINT_SEGMENT +
        FORCE_2B_CHECKPOINT_SEGMENT +
        OFFICE_1_CHECKPOINT_SEGMENT +
        FORCE_2C_CHECKPOINT_SEGMENT +
        OFFICE_2A_CHECKPOINT_SEGMENT +
        ARRIVE_LOOK_1_CHECKPOINT_SUFFIX,
      "",
    );
    expect(landing).not.toBe(current);
    const stamped = (id: string) => `${id}${T_ACT2_R1_CUSTODY_CHECKPOINT_SEGMENT}`;
    expect(identity(landing)).not.toBe(landing);
    await earnCheckpoint(twin, identity(landing));
    const { head } = manifestOf(twin);
    expect(head.revision).toBeGreaterThan(0);
    expect(head.checkpoint.verification_policy).toBe(stamped(identity(landing)));

    const first = await judgedOnOpen(twin);
    expect(first).toMatchObject({ judged: head.revision, revision: head.revision });
    expect(manifestOf(twin).head.checkpoint.verification_policy).toBe(stamped(current));
    expect((await judgedOnOpen(twin)).judged).toBe(0);

    const campaign = await openSetup(twin);
    await unrelatedCommit(campaign);
    await campaign.close();
    const after = await judgedOnOpen(twin);
    expect(after.revision).toBeGreaterThan(head.revision);
    expect(after.judged).toBeLessThanOrEqual(after.revision - head.revision);
    expect(after.records).toEqual(first.records);
  });
});
