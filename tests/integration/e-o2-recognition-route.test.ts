/**
 * E-O2 on the real strict route (brief v2 section 6). The host is scripted: mechanism only, no judgement quality.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { setupAcquisitionKey } from "@immortalis/contracts";
import {
  at,
  bindPlaceHost,
  correspondenceGroup,
  hostAnswers,
  pendingQuestions,
  produce,
  questionDocument,
  recognized,
  withheld,
  localityIdOf,
  PC_ID,
  recognitionGroup,
  setupWithAcquisition,
} from "../support/e-o2-contexts.ts";
import {
  cloneSetup,
  openSetup,
  strictSetupAtCustody,
  unrelatedCommit,
  type StrictSetup,
} from "../support/e-o1b-contexts.ts";

vi.setConfig({ testTimeout: 120_000 });

/** `placed`: the linked locality is established. `bare`: it never was. `custody`: no acquisition is recorded. */
let placed: StrictSetup;
let custody: StrictSetup;
beforeAll(async () => {
  placed = await setupWithAcquisition({ destination: true });
  custody = await strictSetupAtCustody({ destination: true });
}, 240_000);

describe("first check 2 (E v4 E2.2): the correspondence is admitted at the acquisition head and nowhere else", () => {
  it("is admitted at the acquisition head", async () => {
    const campaign = await openSetup(cloneSetup(placed));
    const group = correspondenceGroup(campaign, localityIdOf(placed)).group;
    expect(await campaign.store.commit(group)).toMatchObject({ ok: true });
    await campaign.close();
  });

  it("is refused after an unrelated commit", async () => {
    const campaign = await openSetup(cloneSetup(placed));
    await unrelatedCommit(campaign);
    const group = correspondenceGroup(campaign, localityIdOf(placed)).group;
    expect(await campaign.store.commit(group)).toMatchObject({
      ok: false,
      error: {
        code: "REFERENCE_INVALID",
        message: "the setup cut has closed: something was committed after the acquisition",
      },
    });
    await campaign.close();
  });

  it("is refused with no acquisition at all", async () => {
    const source = await openSetup(cloneSetup(placed));
    const built = correspondenceGroup(source, localityIdOf(placed)).group;
    await source.close();
    const campaign = await openSetup(cloneSetup(custody));
    expect(campaign.store.getFact(setupAcquisitionKey(PC_ID))).toBeUndefined();
    // nothing but the new rule may refuse it: it reads and depends on only what this campaign does hold
    const held = built.reads
      .filter((r) => r.key !== setupAcquisitionKey(PC_ID))
      .map((r) => campaign.store.getFact(r.key)!);
    const group = {
      ...built,
      reads: held.map((f) => ({ key: f.key, version: f.version })),
      depends_on: held.map((f) => f.provenance.group_id),
    };
    expect(await campaign.store.commit(group)).toMatchObject({
      ok: false,
      error: {
        code: "PREREQUISITE_MISSING",
        message: "no setup acquisition of this character is held",
      },
    });
    await campaign.close();
  });
});

describe("first check 2: the recognition record is admitted after the correspondence", () => {
  it("is admitted at the correspondence head", async () => {
    const { campaign } = await at(placed, "recognition");
    const group = recognitionGroup(campaign).group;
    const result = await campaign.store.commit(group);
    expect(result.ok ? "ok" : result.error).toBe("ok");
    await campaign.close();
  });
});

describe("case 1: the producer takes the recognised route: three one-write groups", () => {
  it("publishes the correspondence and one question, then records the ruling and the earned place", async () => {
    const setup = cloneSetup(placed);
    await bindPlaceHost(setup);
    const asked = await produce(setup);
    expect(asked).toMatchObject({ status: "REFEREE_PENDING" });
    const [pending] = await pendingQuestions(setup);
    expect(pending).toMatchObject({ operation: "SETUP_PLACE_RECOGNITION" });
    const document = await questionDocument(setup, pending!.task_id);
    expect(document.context.correspondence_exists).toBe(true);
    expect(await hostAnswers(setup, pending!.task_id, recognized())).toMatchObject({ ok: true });
    expect(await produce(setup)).toMatchObject({ status: "RECORDED", outcome: "RECOGNIZED" });
    expect(await produce(setup)).toMatchObject({ status: "RECORDED", replayed: true });
  });

  it("asks the host even with no place established, and records WITHHELD with no World-State fact", async () => {
    const setup = await setupWithAcquisition({});
    await bindPlaceHost(setup);
    expect(await produce(setup)).toMatchObject({ status: "REFEREE_PENDING" });
    const [pending] = await pendingQuestions(setup);
    expect(await hostAnswers(setup, pending!.task_id, withheld("NO_CORRESPONDENCE"))).toMatchObject(
      {
        ok: true,
      },
    );
    expect(await produce(setup)).toMatchObject({ status: "RECORDED", outcome: "WITHHELD" });
  });
});
