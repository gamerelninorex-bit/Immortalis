/**
 * P1: the strict setup conductor runs the earned-place chain straight after placement (brief v2 section 6). Every setup is a real
 * strict setup brought to placement by the two owner steps the conductor itself takes; the game-master host and both runners are
 * scripted doubles, so this shows mechanism and no judgement quality.
 */
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  refereeDecisionKey,
  setupAcquisitionKey,
  setupEarnedPlaceKey,
  setupPlaceCorrespondenceKey,
  type CommitGroup,
  type SetupRecognitionContext,
} from "@immortalis/contracts";
import { nodeFs, sha256Canonical, type FsOps } from "@immortalis/engine";
import {
  bindTrustedCurrentPlayerContext,
  readCurrentObservationGlance,
} from "@immortalis/protocol";
import { observeSurroundings } from "../../packages/operator/src/observation.ts";
import { keepFileName } from "../../packages/operator/src/original-pc-keep.ts";
import * as characterOwner from "../../packages/operator/src/original-pc.ts";
import { refereeDir } from "../../packages/operator/src/referee-exchange.ts";
import * as acquisitionOwner from "../../packages/operator/src/setup-acquisition.ts";
import * as authorLinks from "../../packages/operator/src/setup-author-link.ts";
import * as recognitionOwner from "../../packages/operator/src/setup-recognition.ts";
import {
  bindPlaceHost,
  exchangeOf,
  hostAnswers,
  linkDir,
  PC_ID,
  pendingQuestions,
  recognized,
  rewriteReceipt,
  twoFactLocality,
  withheld,
  WORLD_ID,
} from "../support/e-o2-contexts.ts";
import {
  cloneSetup,
  endowmentPolicy,
  openSetup,
  strictSetupAtCustody,
  unrelatedCommit,
  type StrictSetup,
} from "../support/e-o1b-contexts.ts";
import { scriptedTerminal } from "../support/operator.ts";
import { startScriptedHost } from "../support/original-pc.ts";
import { must } from "../support/temporal.ts";

vi.setConfig({ testTimeout: 120_000 });

/** `placed` authored the linked destination; `plain` did not; `none` kept no statement. No setup has a recognition host bound. */
let placed: StrictSetup;
let plain: StrictSetup;
let none: StrictSetup;
beforeAll(async () => {
  placed = await strictSetupAtCustody({ destination: true, locality: twoFactLocality() });
  plain = await strictSetupAtCustody({ locality: twoFactLocality() });
  none = await strictSetupAtCustody({ statement: null });
}, 600_000);

const LOST = { status: "LOCUS_ESTABLISHED", recognition: { chance: "LOST" } };
const NO_HOST = "no game-master host is bound to the setup recognition operation";
const UNPROVED = "the game-master question is unavailable";

const bound = async (setup: StrictSetup) => {
  const copy = cloneSetup(setup);
  await bindPlaceHost(copy);
  return copy;
};
/** The opening, run the way a caller that can still resolve the placement review would run it. */
const open = (setup: StrictSetup, campaignFs?: FsOps) =>
  setup.enrol(campaignFs ? { campaignFs } : {}).completeOpening(setup.request, setup.resolveReview);
/** The opening with no review resolver at all: nothing after placement may need one. */
const blind = (setup: StrictSetup) => setup.enrol().completeOpening(setup.request);

const groupsSince = (setup: StrictSetup, journal: string) =>
  setup
    .journal()
    .slice(journal.length)
    .split("\n")
    .filter(Boolean)
    .map((line) => (JSON.parse(line) as { group: CommitGroup }).group);
const keysSince = (setup: StrictSetup, journal: string) =>
  groupsSince(setup, journal).flatMap((g) => g.writes.map((w) => w.key));

async function later(setup: StrictSetup, n = 1) {
  const campaign = await openSetup(setup);
  await unrelatedCommit(campaign, n);
  await campaign.close();
}

/** The committed outcome's own receipt, read straight from the store. */
async function outcomeReceipt(setup: StrictSetup) {
  const campaign = await openSetup(setup);
  const fact = campaign.store.getFact(setupEarnedPlaceKey(PC_ID));
  const receipt = fact && campaign.store.lookupReceipt(fact.provenance.intent_id);
  await campaign.close();
  return receipt;
}

async function asked(setup: StrictSetup) {
  const [pending] = await pendingQuestions(setup);
  return pending!.task_id;
}

/** Fails the `n`th journal append, either before it lands or after it has. */
function failingAppend(n: number, when: "before" | "after"): FsOps {
  let seen = 0;
  return {
    ...nodeFs,
    appendDurable: async (...args) => {
      const mine = ++seen === n;
      if (mine && when === "before") throw new Error("EIO");
      await nodeFs.appendDurable(...args);
      if (mine) throw new Error("EIO");
    },
  };
}

describe("cases 1, 2 and 10: placement last gets the chain", () => {
  it("incomplete until the host answers, then recognised; the four records follow placement in order", async () => {
    const setup = await bound(placed);
    const atPlacement = setup.journal();
    const first = await open(setup);
    const task = await asked(setup);
    expect(first).toEqual({ status: "RECOGNITION_INCOMPLETE", task_id: task });
    await must(hostAnswers(setup, task, recognized()));
    const done = await open(setup);
    expect(done).toEqual({
      status: "LOCUS_ESTABLISHED",
      recognition: {
        outcome: "RECOGNIZED",
        ground: null,
        absence: null,
        receipt: await outcomeReceipt(setup),
      },
    });
    expect(keysSince(setup, atPlacement)).toEqual([
      setupAcquisitionKey(PC_ID),
      setupPlaceCorrespondenceKey(WORLD_ID, PC_ID),
      refereeDecisionKey(task),
      setupEarnedPlaceKey(PC_ID),
    ]);
  });

  it("no second place: the host is still asked, and the report carries ground, absence reason and receipt", async () => {
    const setup = await bound(plain);
    const first = await open(setup);
    const task = await asked(setup);
    expect(first).toEqual({ status: "RECOGNITION_INCOMPLETE", task_id: task });
    await must(hostAnswers(setup, task, withheld("NO_CORRESPONDENCE")));
    expect(await open(setup)).toEqual({
      status: "LOCUS_ESTABLISHED",
      recognition: {
        outcome: "WITHHELD",
        ground: "NO_CORRESPONDENCE",
        absence: "PLACE_NOT_ESTABLISHED",
        receipt: await outcomeReceipt(setup),
      },
    });
  });
});

describe("case 3: no statement", () => {
  it("result and journal are the pin's: the author link is never read and nothing is asked", async () => {
    const setup = await bound(none);
    const before = setup.journal();
    const reads = [
      vi.spyOn(authorLinks, "readSetupAuthorLinkEvidence"),
      vi.spyOn(authorLinks, "readSetupAuthorLinkPlace"),
    ];
    expect(await open(setup)).toEqual({ status: "LOCUS_ESTABLISHED" });
    for (const read of reads) {
      expect(read).not.toHaveBeenCalled();
      read.mockRestore();
    }
    expect(await pendingQuestions(setup)).toEqual([]);
    expect(setup.journal()).toBe(before);
  });

  it("one failed campaign open inside the recorder, after a later commit, is incomplete and never a lost chance", async () => {
    const setup = cloneSetup(none);
    await later(setup);
    const before = setup.journal();
    const record = acquisitionOwner.recordSetupAcquisition;
    const refusal = { details: ["the campaign cannot be opened"] } as never;
    const once = vi
      .spyOn(acquisitionOwner, "recordSetupAcquisition")
      .mockImplementationOnce(async (params) => {
        const failed = vi
          .spyOn(characterOwner, "openSession")
          .mockResolvedValueOnce({ ok: false, refusal });
        try {
          return await record(params);
        } finally {
          failed.mockRestore();
        }
      });
    expect(await open(setup)).toEqual({
      status: "RECOGNITION_INCOMPLETE",
      reasons: ["the campaign cannot be opened"],
    });
    once.mockRestore();
    expect(await open(setup)).toEqual({ status: "LOCUS_ESTABLISHED" });
    expect(setup.journal()).toBe(before);
  });
});

describe("cases 4 and 5: the journal is the only progress record", () => {
  it("with no host bound the acquisition is the only write; binding one later completes the opening", async () => {
    const setup = cloneSetup(placed);
    const atPlacement = setup.journal();
    expect(await open(setup)).toEqual({ status: "RECOGNITION_INCOMPLETE", reasons: [NO_HOST] });
    expect(keysSince(setup, atPlacement)).toEqual([setupAcquisitionKey(PC_ID)]);
    await bindPlaceHost(setup);
    const waiting = await open(setup);
    const task = await asked(setup);
    expect(waiting).toEqual({ status: "RECOGNITION_INCOMPLETE", task_id: task });
    await must(hostAnswers(setup, task, recognized()));
    expect(await open(setup)).toMatchObject({ recognition: { outcome: "RECOGNIZED" } });
  });

  it("every re-run after placement needs no review, asks nothing again and writes nothing twice", async () => {
    const setup = cloneSetup(placed);
    const unresolvable = vi.fn(async () => {
      throw new Error("the placement review can no longer be resolved");
    });
    /** The same result and no write, with no resolver, a failing resolver and on a copy at another path. */
    const settled = async (from: StrictSetup, result: unknown) => {
      const journal = from.journal();
      expect(await blind(from)).toEqual(result);
      expect(await from.enrol().completeOpening(from.request, unresolvable)).toEqual(result);
      const copy = cloneSetup(from);
      expect(await blind(copy)).toEqual(result);
      for (const each of [from, copy]) expect(each.journal()).toBe(journal);
    };

    const noHost = { status: "RECOGNITION_INCOMPLETE", reasons: [NO_HOST] };
    expect(await blind(setup)).toEqual(noHost);
    await settled(setup, noHost);

    await bindPlaceHost(setup);
    const first = await blind(setup);
    const task = await asked(setup);
    const waiting = { status: "RECOGNITION_INCOMPLETE", task_id: task };
    expect(first).toEqual(waiting);
    await settled(setup, waiting);
    expect(await pendingQuestions(setup)).toHaveLength(1);

    // the ruling lands and the outcome's write does not
    await must(hostAnswers(setup, task, recognized()));
    expect(
      await setup.enrol({ campaignFs: failingAppend(2, "before") }).completeOpening(setup.request),
    ).toMatchObject({ status: "PARKED_UNKNOWN" });
    const done = await blind(setup);
    expect(done).toMatchObject({
      status: "LOCUS_ESTABLISHED",
      recognition: { outcome: "RECOGNIZED", receipt: await outcomeReceipt(setup) },
    });
    await settled(setup, done);
    expect(unresolvable).not.toHaveBeenCalled();
  });
});

describe("cases 6 and 10: anything committed after placement loses the chance, and the opening completes", () => {
  /** Reports the loss twice over, writes nothing and never reports it as a withholding. */
  const lost = async (setup: StrictSetup) => {
    const journal = setup.journal();
    for (const run of [open, blind, open]) {
      const result = await run(setup);
      expect(result).toEqual(LOST);
      expect(JSON.stringify(result)).not.toContain("WITHHELD");
    }
    expect(setup.journal()).toBe(journal);
    expect(await outcomeReceipt(setup)).toBeUndefined();
  };

  it("after placement, with nothing yet recorded", async () => {
    const setup = await bound(placed);
    await later(setup);
    await lost(setup);
    expect(await pendingQuestions(setup)).toEqual([]);
  });

  it("after the acquisition", async () => {
    const setup = cloneSetup(placed);
    await open(setup);
    await bindPlaceHost(setup);
    await later(setup);
    await lost(setup);
    expect(await pendingQuestions(setup)).toEqual([]);
  });

  it.each([
    ["destination", () => placed, recognized()],
    ["plain", () => plain, withheld("NO_CORRESPONDENCE")],
  ])(
    "%s: with the question waiting, even when the host answers afterwards",
    async (_, from, answer) => {
      const setup = await bound(from());
      await open(setup);
      const task = await asked(setup);
      await later(setup);
      await must(hostAnswers(setup, task, answer));
      await lost(setup);
    },
  );

  it("after the ruling", async () => {
    const setup = await bound(placed);
    await open(setup);
    await must(hostAnswers(setup, await asked(setup), recognized()));
    expect(await open(setup, failingAppend(2, "before"))).toMatchObject({
      status: "PARKED_UNKNOWN",
    });
    await later(setup);
    await lost(setup);
  });
});

describe("case 7: a recorded outcome is final", () => {
  it.each([
    ["RECOGNIZED", () => placed, recognized()],
    ["WITHHELD", () => plain, withheld("NO_CORRESPONDENCE")],
  ])(
    "%s survives later commits, an altered or removed link and an unbound host",
    async (word, from, answer) => {
      const setup = await bound(from());
      await open(setup);
      await must(hostAnswers(setup, await asked(setup), answer));
      const done = await open(setup);
      expect(done).toMatchObject({ recognition: { outcome: word } });
      const recorders = [
        vi.spyOn(acquisitionOwner, "recordSetupAcquisition"),
        vi.spyOn(recognitionOwner, "recordSetupRecognition"),
      ];
      const still = async () => {
        const journal = setup.journal();
        expect(await open(setup)).toEqual(done);
        expect(await blind(setup)).toEqual(done);
        expect(setup.journal()).toBe(journal);
      };
      await later(setup);
      await still();
      await rewriteReceipt(setup, (r) => ({ ...r, reserved_id: "opaque:altered" }));
      await still();
      writeFileSync(
        join(refereeDir(exchangeOf(setup)), "config.json"),
        JSON.stringify({ hosts: [] }),
      );
      await still();
      rmSync(linkDir(setup), { recursive: true });
      await still();
      for (const recorder of recorders) {
        expect(recorder).not.toHaveBeenCalled();
        recorder.mockRestore();
      }
    },
  );
});

describe("case 8: no outcome and a missing or altered author link", () => {
  it.each([
    [
      "the host unbound",
      (setup: StrictSetup) =>
        writeFileSync(
          join(refereeDir(exchangeOf(setup)), "config.json"),
          JSON.stringify({ hosts: [] }),
        ),
    ],
    ["the link removed", (setup: StrictSetup) => rmSync(linkDir(setup), { recursive: true })],
  ])(
    "the ruling recorded and the outcome not, then %s: incomplete, and the journal unchanged",
    async (_, take) => {
      const setup = await bound(placed);
      await open(setup);
      await must(hostAnswers(setup, await asked(setup), recognized()));
      expect(await open(setup, failingAppend(2, "before"))).toMatchObject({
        status: "PARKED_UNKNOWN",
      });
      take(setup);
      const journal = setup.journal();
      expect(await open(setup)).toMatchObject({ status: "RECOGNITION_INCOMPLETE" });
      expect(setup.journal()).toBe(journal);
    },
  );

  it("removed before anything: incomplete on every run, with no question and no write", async () => {
    const setup = await bound(placed);
    rmSync(linkDir(setup), { recursive: true });
    const journal = setup.journal();
    const first = await open(setup);
    expect(first).toEqual({
      status: "RECOGNITION_INCOMPLETE",
      reasons: ["there is no retained author link"],
    });
    expect(await open(setup)).toEqual(first);
    expect(await pendingQuestions(setup)).toEqual([]);
    expect(setup.journal()).toBe(journal);
  });

  it("altered after the acquisition: incomplete on every run, with no question and no further write", async () => {
    const setup = cloneSetup(placed);
    await open(setup);
    await bindPlaceHost(setup);
    await rewriteReceipt(setup, (r) => ({ ...r, reserved_id: "opaque:altered" }));
    const journal = setup.journal();
    const first = await open(setup);
    expect(first).toEqual({
      status: "RECOGNITION_INCOMPLETE",
      reasons: ["the retained author link is malformed"],
    });
    expect(await open(setup)).toEqual(first);
    expect(await pendingQuestions(setup)).toEqual([]);
    expect(setup.journal()).toBe(journal);
  });
});

describe("case 9: an interrupted write in either recorder", () => {
  const writes = [
    ["the acquisition", 1, false],
    ["the correspondence", 2, false],
    ["the ruling", 1, true],
    ["the outcome", 2, true],
  ] as const;
  it.each(
    writes.flatMap(([name, n, answered]) =>
      (["before", "after"] as const).map((when) => [name, when, n, answered] as const),
    ),
  )("%s, %s the write lands", async (_, when, n, answered) => {
    const setup = await bound(placed);
    const atPlacement = setup.journal();
    if (answered) {
      await open(setup);
      await must(hostAnswers(setup, await asked(setup), recognized()));
    }
    const interrupted = setup.journal();
    expect(await open(setup, failingAppend(n, when))).toMatchObject({ status: "PARKED_UNKNOWN" });
    const after = setup.journal();
    expect(groupsSince(setup, interrupted)).toHaveLength(when === "before" ? n - 1 : n);
    await open(setup);
    if (!answered) await must(hostAnswers(setup, await asked(setup), recognized()));
    expect(await open(setup)).toMatchObject({
      recognition: { outcome: "RECOGNIZED", receipt: await outcomeReceipt(setup) },
    });
    // what had landed is untouched, and each of the four records was committed once
    expect(setup.journal().startsWith(after)).toBe(true);
    expect(keysSince(setup, atPlacement)).toHaveLength(4);
    expect(new Set(keysSince(setup, atPlacement)).size).toBe(4);
  });
});

const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });

describe("case 11: the report reaches the trusted caller only", () => {
  it("none of it is in the Mirror, status, observation, player view, another referee file or the phone", async () => {
    const setup = await bound(plain);
    await open(setup);
    const task = await asked(setup);
    await must(hostAnswers(setup, task, withheld("NO_CORRESPONDENCE")));
    const done = await open(setup);
    const host = startScriptedHost(setup.dirs, endowmentPolicy());
    const observed = await observeSurroundings({
      campaignDir: setup.dirs.campaignDir,
      campaignId: setup.campaignId,
      pcId: setup.pcId,
      terminal: scriptedTerminal("confirm"),
    }).finally(() => host.stop());
    expect(observed.status).toBe("OBSERVATION_RECEIVED");
    const opened = await characterOwner.openSession({
      campaignDir: setup.dirs.campaignDir,
      campaignId: setup.campaignId,
    });
    if (!opened.ok) throw new Error(JSON.stringify(opened.refusal));
    const status = await characterOwner.characterStatus(opened.session, setup.dirs.operatorDir);
    await opened.session.close();
    const campaign = await openSetup(setup);
    const view = readCurrentObservationGlance(
      bindTrustedCurrentPlayerContext({ view: campaign.store, recipient_id: setup.pcId }),
      { operation: "read_current_observation_glance" },
    );
    expect(view).toMatchObject({ ok: true });
    await campaign.close();
    const keep = join(setup.dirs.operatorDir, keepFileName(setup.campaignId));
    const mirror = characterOwner.mirrorItems(JSON.parse(readFileSync(keep, "utf8")).contract);
    const report = (done as { recognition: { receipt: { group_id: string } } }).recognition;
    const others = filesUnder(setup.dirs.operatorDir)
      .filter((path) => path.includes("referee") && !path.includes(task))
      .map((path) => readFileSync(path, "utf8"));
    expect(others.length).toBeGreaterThan(0);
    const shown = JSON.stringify([mirror, status, observed, view, others]);
    const marks = [
      "WITHHELD",
      "NO_CORRESPONDENCE",
      "PLACE_NOT_ESTABLISHED",
      report.receipt.group_id,
      (await outcomeReceipt(setup))!.group_sha256,
    ];
    // each mark is really in the report, so its absence elsewhere means something
    for (const mark of marks) {
      expect(JSON.stringify(report), mark).toContain(mark);
      expect(shown, mark).not.toContain(mark);
    }
    // the phone has no way to the conductor or either recorder, so no response of its can carry the report
    const phone = filesUnder("apps/phone/src").map((path) => readFileSync(path, "utf8"));
    for (const module of ["strict-setup-conductor", "setup-recognition", "setup-acquisition"])
      expect(phone.join("\n")).not.toContain(module);
  });
});

describe("case 12: closed is told from open without reading any message", () => {
  it("holds with every refusal text of both recorders replaced", async () => {
    const acquire = acquisitionOwner.recordSetupAcquisition;
    const recognise = recognitionOwner.recordSetupRecognition;
    const muffle = <R extends object>(r: R): R =>
      "reasons" in r ? { ...r, reasons: ["(text replaced)"] } : r;
    const spies = [
      vi
        .spyOn(acquisitionOwner, "recordSetupAcquisition")
        .mockImplementation(async (p) => muffle(await acquire(p))),
      vi
        .spyOn(recognitionOwner, "recordSetupRecognition")
        .mockImplementation(async (p) => muffle(await recognise(p))),
    ];
    const setup = cloneSetup(placed);
    expect(await open(setup)).toEqual({
      status: "RECOGNITION_INCOMPLETE",
      reasons: ["(text replaced)"],
    });
    await later(setup);
    expect(await open(setup)).toEqual(LOST);
    for (const spy of spies) spy.mockRestore();
  });
});

describe("case 15: before placement is committed the review is still required", () => {
  it("a missing review or a changed client or grant blocks and writes nothing, before and after PLACE", async () => {
    const checked = new Error("checked");
    await expect(
      strictSetupAtCustody({
        locality: twoFactLocality(),
        beforePlace: async (_, { request, enrol, resolveReview, journal }) => {
          const changed = (over: object) => async () => ({ ...(await resolveReview()), ...over });
          const blocked = async () => {
            const before = journal();
            for (const resolver of [
              undefined,
              async () => null,
              changed({ client: "another-client" }),
              changed({ oauthGrant: "another-grant" }),
            ])
              expect(await enrol().completeOpening(request, resolver)).toEqual({
                status: "REVIEW_BLOCKED",
              });
            expect(journal()).toBe(before);
          };
          await blocked();
          const unbound = journal();
          expect(
            await enrol().completeOpening(request, async (stage) =>
              stage === "PLACE" ? resolveReview() : null,
            ),
          ).toEqual({ status: "REVIEW_BLOCKED" });
          expect(journal()).not.toBe(unbound);
          await blocked();
          throw checked;
        },
      }),
    ).rejects.toBe(checked);
  });
});

/** The context the digest below is pinned over. Changing the question's wording strands a waiting question (T10). */
const FIXED: SetupRecognitionContext = {
  operation: "SETUP_PLACE_RECOGNITION",
  statement: { ref: { fact_key: "fixed/statement", version: 1 }, text: "A fixed statement." },
  existence_contract: { ref: { fact_key: "fixed/contract", version: 1 }, value: { fixed: true } },
  correspondence_exists: true,
};

describe("case 16: the question's wording is frozen", () => {
  it("the whole question for one fixed context, answer schema included, has this digest", () => {
    const question = recognitionOwner.setupRecognitionDocument("a".repeat(64), FIXED, "nonce");
    expect(sha256Canonical(question)).toBe(
      "992149e40f29879707e2532c5e954fae5fe5aa929d7ff5105a9c2e82f49ce302",
    );
  });

  it("a waiting question stored with other wording is incomplete, before and after the answer", async () => {
    const setup = await bound(placed);
    await open(setup);
    const task = await asked(setup);
    const file = join(refereeDir(exchangeOf(setup)), "tasks", `${task}.json`);
    const stored = JSON.parse(readFileSync(file, "utf8")) as { document: { purpose: string } };
    stored.document.purpose += " An earlier wording.";
    writeFileSync(file, JSON.stringify(stored));
    const journal = setup.journal();
    const unavailable = { status: "RECOGNITION_INCOMPLETE", reasons: [UNPROVED] };
    expect(await open(setup)).toEqual(unavailable);
    await must(hostAnswers(setup, task, recognized()));
    expect(await open(setup)).toEqual(unavailable);
    expect(setup.journal()).toBe(journal);
  });
});

describe("case 17: a refused host answer", () => {
  it("is withdrawn, can be given again, and the opening then completes", async () => {
    const setup = await bound(placed);
    await open(setup);
    const task = await asked(setup);
    await must(hostAnswers(setup, task, withheld("NO_CORRESPONDENCE")));
    const journal = setup.journal();
    expect(await open(setup)).toEqual({
      status: "RECOGNITION_INCOMPLETE",
      reasons: [
        "with a correspondence, WITHHELD rests on REFERENT_AMBIGUOUS or ESTABLISHED_INCOMPATIBILITY",
      ],
    });
    expect(setup.journal()).toBe(journal);
    expect(await asked(setup)).toBe(task);
    await must(hostAnswers(setup, task, recognized()));
    expect(await open(setup)).toMatchObject({ recognition: { outcome: "RECOGNIZED" } });
  });
});
