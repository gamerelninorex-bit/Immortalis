import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { open } from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { canonicalJson, TEMPORAL_ORIGIN_KEY, TEMPORAL_STATE_KEY } from "@immortalis/contracts";
import {
  CanonicalCampaign,
  fixtureMsCanonicalAdmission,
  inspectMsFenceView,
  msContextManifestHash,
  nodeFs,
  setupIdOf,
  sha256Bytes,
} from "@immortalis/engine";
import {
  authorCharacter,
  bindHost,
  establishCharacterLocus,
  runCli,
  MsActorRunner,
  MsInitialActorService,
  ProtectedStore,
} from "@immortalis/operator";
import {
  FIXTURE_WORLD_ID,
  FIXTURE_LOCUS_ID,
  FixtureEvidenceVerifier,
  ScriptedIsolatedDriver,
  delegatingScope,
  delegatedSelection,
  fixtureWorld,
  fixtureLocus,
  generateFixtureRunnerKeys,
  publication,
  sourceInput,
} from "@immortalis/testkit";
import {
  StrictSetupSelectionStore,
  ordinarySetupRefused,
  strictSetupHostTupleHash,
  type StrictSetupSelection,
} from "../../packages/operator/src/strict-setup-selection.ts";
import { admitInput } from "../support/clock-origin.ts";
import {
  emptyRoute,
  routeRecordPath,
  writeRouteRecord,
} from "../../apps/phone/src/route-record.ts";
import { writeCharacterRecord } from "../../apps/phone/src/character-recovery.ts";
import { readPending } from "../../apps/phone/src/recovery.ts";
import { observe, PC_WORDS, SCENE } from "../support/observation.ts";
import { FIXTURE_POLICY, harness } from "../support/initial-setup.ts";
import { LOCALITY_CAMPAIGN, seedEmptyLocalityPackage } from "../support/locality.ts";
import { scriptedTerminal } from "../support/operator.ts";
import { locusConsole } from "../support/original-pc-locus.ts";
import {
  HOST_ID,
  PC_ID,
  WORDS,
  respondingConsole,
  startScriptedHost,
} from "../support/original-pc.ts";
import { establishViaChat, slot, run } from "../support/chat-setting.ts";
import { PLAYER } from "../support/chat-client.ts";
import {
  SHORT,
  FOUR_OPS,
  bind,
  ready,
  offer,
  place,
  referee,
  readWords,
} from "../support/chat-character.ts";
import { DECLARATION, MOMENT, hosts, preparation } from "../support/chat-route.ts";
import {
  journey,
  openingCharacter,
  openingSetting,
  openingSettled,
  reviewProposal,
} from "../support/two-review-opening.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

afterEach(() => vi.restoreAllMocks());

const selectionPath = (campaignDir: string) => campaignDir + ".operator/strict-setup-selection";
const recordFile = (campaignDir: string) => {
  const dir = selectionPath(campaignDir);
  const files = readdirSync(dir).filter((name) => name.endsWith(".json"));
  expect(files).toHaveLength(1);
  return join(dir, files[0]!);
};

describe("persistent strict selection (T1 mechanism)", () => {
  function vacant(campaignDir = join(tempDir(), "campaign")) {
    const key = randomBytes(32);
    const record: StrictSetupSelection = {
      format_version: 1,
      campaign_id: LOCALITY_CAMPAIGN,
      setup_id: "a".repeat(64),
      route: "MS",
      host_tuple_hash: "b".repeat(64),
    };
    return {
      campaignDir,
      key,
      record,
      open: () => new StrictSetupSelectionStore(campaignDir, key),
    };
  }

  async function selected() {
    const f = vacant();
    expect(await f.open().create(f.record)).toBe("CREATED");
    return { ...f, path: recordFile(f.campaignDir) };
  }

  it("elects only one creator, preserves the first exact bytes and refuses recreation after package creation", async () => {
    const { campaignDir, record, open, path } = await selected();
    const bytes = readFileSync(path);
    expect(await open().create({ ...record, setup_id: "c".repeat(64) })).toBe("REFUSED");
    expect(readFileSync(path)).toEqual(bytes);
    expect(await open().read(record)).toEqual({ state: "VALID", record });
    await (
      await must(
        CanonicalCampaign.create(campaignDir, {
          campaignId: record.campaign_id,
          buildId: "s1-test",
        }),
      )
    ).close();
    unlinkSync(path);
    expect(await open().create(record)).toBe("REFUSED");
    expect(await open().read(record)).toEqual({ state: "MISSING" });

    const race = vacant();
    const competing = { ...record, setup_id: "d".repeat(64) };
    const results = await Promise.all([race.open().create(record), race.open().create(competing)]);
    expect(results.toSorted()).toEqual(["CREATED", "REFUSED"]);
    const winner = results[0] === "CREATED" ? record : competing;
    expect(await race.open().read(winner)).toEqual({ state: "VALID", record: winner });
  });

  it.each(["before publication", "after publication", "at the final barrier"] as const)(
    "reports unknown %s and preserves any exclusive publication on cold reopen",
    async (cut) => {
      const { campaignDir, key, record, open: reopen } = vacant();
      const fault = new Error("synthetic durability cut");
      const syncs: string[] = [];
      const writer = new StrictSetupSelectionStore(
        campaignDir,
        key,
        {
          ...nodeFs,
          async createExclusive(path, data) {
            if (cut === "before publication") throw fault;
            await nodeFs.createExclusive(path, data);
            if (cut === "after publication") throw fault;
          },
        },
        async (dir) => {
          syncs.push(dir);
          if (dir === dirname(campaignDir)) throw fault;
          const handle = await open(dir, "r");
          try {
            await handle.sync();
          } finally {
            await handle.close();
          }
        },
      );
      expect(await writer.create(record)).toBe("UNKNOWN_OUTCOME");
      expect(syncs).toEqual(
        cut === "at the final barrier"
          ? [selectionPath(campaignDir), dirname(selectionPath(campaignDir)), dirname(campaignDir)]
          : [],
      );
      if (cut === "before publication") {
        expect(await reopen().read(record)).toEqual({ state: "MISSING" });
      } else {
        const file = recordFile(campaignDir);
        const bytes = readFileSync(file);
        expect(await reopen().read(record)).toEqual({ state: "VALID", record });
        expect(await reopen().create({ ...record, setup_id: "e".repeat(64) })).toBe("REFUSED");
        expect(readFileSync(file)).toEqual(bytes);
      }
    },
  );

  it("syncs the published entry and newly created directory links before reporting success", async () => {
    const root = tempDir();
    const missingParent = join(root, "new-parent");
    const { campaignDir, key, record, open: reopen } = vacant(join(missingParent, "campaign"));
    const synced: string[] = [];
    const writer = new StrictSetupSelectionStore(campaignDir, key, nodeFs, async (dir) => {
      expect(await reopen().read(record)).toEqual({ state: "VALID", record });
      const handle = await open(dir, "r");
      try {
        await handle.sync();
        synced.push(dir);
      } finally {
        await handle.close();
      }
    });
    expect(await writer.create(record)).toBe("CREATED");
    const selection = selectionPath(campaignDir);
    expect(synced).toEqual([selection, dirname(selection), missingParent, root]);
    expect(await reopen().read(record)).toEqual({ state: "VALID", record });
  });

  it.each(["torn", "content", "serialization", "MAC spelling"] as const)(
    "refuses %s corruption on a fresh open",
    async (kind) => {
      const { path, open, record } = await selected();
      const raw = readFileSync(path, "utf8");
      const altered =
        kind === "torn"
          ? raw.slice(0, -9)
          : kind === "serialization"
            ? raw + " "
            : kind === "MAC spelling"
              ? raw.replace(
                  /("mac":"[0-9]*)([a-f])/,
                  (_, prefix, letter) => prefix + letter.toUpperCase(),
                )
              : raw.replace(record.setup_id, "c" + record.setup_id.slice(1));
      expect(altered).not.toBe(raw);
      writeFileSync(path, altered);
      expect(await open().read(record)).toEqual({ state: "CORRUPT" });
      expect(await open().create(record)).toBe("REFUSED");
      expect(readFileSync(path, "utf8")).toBe(altered);
    },
  );

  it("refuses a different campaign, setup and tuple, duplicate records, and an untrusted lane", async () => {
    const { campaignDir, key, record, open } = await selected();
    for (const changed of [
      { campaign_id: "another" },
      { setup_id: "d".repeat(64) },
      { host_tuple_hash: "d".repeat(64) },
    ])
      expect(await open().read({ ...record, ...changed })).toEqual({ state: "CONFLICTING" });
    const dir = selectionPath(campaignDir);
    const raw = new ProtectedStore({
      dir,
      macKey: key,
      format: "immortalis-strict-setup-selection",
    });
    expect((await raw.create("another", record)).ok).toBe(true);
    expect(await open().read(record)).toEqual({ state: "CONFLICTING" });
    chmodSync(dir, 0o755);
    expect(await open().read(record)).toEqual({ state: "AMBIGUOUS" });
  });

  it.each([
    ["format_version", 2, "CORRUPT"],
    ["route", "OTHER", "CONFLICTING"],
  ] as const)("refuses an authenticated incompatible %s", async (field, value, state) => {
    const { campaignDir, key, record, open, path } = await selected();
    unlinkSync(path);
    const raw = new ProtectedStore({
      dir: selectionPath(campaignDir),
      macKey: key,
      format: "immortalis-strict-setup-selection",
    });
    expect((await raw.create("selection", { ...record, [field]: value })).ok).toBe(true);
    writeFileSync(path, canonicalJson(JSON.parse(readFileSync(path, "utf8"))));
    expect(await open().read(record)).toEqual({ state });
  });
});

async function setupFixture(
  terminalPhase?: "SCOPE" | "SCENE" | "ACTOR",
  root = tempDir(),
  seedPackage = true,
) {
  const s = { root, campaignDir: join(root, "campaign"), operatorDir: join(root, "operator") };
  mkdirSync(s.operatorDir, { mode: 0o700, recursive: true });
  const keys = generateFixtureRunnerKeys();
  const macKey = randomBytes(32);
  const driver = new ScriptedIsolatedDriver({
    scope(input) {
      const base = delegatingScope()(input);
      return terminalPhase === "SCOPE" ? { ...base, message_use: "MIXED_INPUT" } : base;
    },
    scene(input) {
      if (terminalPhase === "SCENE")
        return {
          kind: "UNRESOLVED",
          reason: "INSUFFICIENT_CONSTRAINTS",
          explanation: "SYNTHETIC FIXTURE: no actor basis",
        };
      return {
        kind: "SELECTION",
        selection: delegatedSelection(input, {
          actors: {
            kind: "ACTOR_PRODUCER_REQUIRED",
            constraints: ["SYNTHETIC FIXTURE: one boatwright"],
            ground: "one source-licensed actor",
          },
        }),
      };
    },
  });
  const actorRunner = new MsActorRunner({
    ...keys,
    macKey,
    outboxDir: join(s.root, "outbox"),
    driver: {
      driver_id: driver.driver_id,
      config_hash: driver.config_hash,
      async run({ producerInput }) {
        const task = JSON.parse(Buffer.from(producerInput).toString()) as { task_id: string };
        return {
          raw: Buffer.from(
            JSON.stringify({
              kind: "CONFIRM_INDEX",
              task_id: task.task_id,
              constraint_index: terminalPhase === "ACTOR" ? 9 : 0,
            }),
          ),
          context_manifest_hash: msContextManifestHash(sha256Bytes(producerInput)),
        };
      },
    },
  });
  const campaignId = LOCALITY_CAMPAIGN;
  const selection = new StrictSetupSelectionStore(s.campaignDir, macKey);
  const verifier = new FixtureEvidenceVerifier();
  const author = verifier.authoredEvidence({
    message: "fixture",
    request_ref: "fixture:request:1",
  });
  const record: StrictSetupSelection = {
    format_version: 1,
    campaign_id: campaignId,
    route: "MS",
    setup_id: setupIdOf({
      campaign_id: campaignId,
      client: author.client,
      oauth_grant: author.oauth_grant,
      authenticated_setup_request_id: "fixture:setup-request:1",
    }),
    host_tuple_hash: strictSetupHostTupleHash(actorRunner.binding),
  };
  expect(await selection.create(record)).toBe("CREATED");
  const admission = fixtureMsCanonicalAdmission(actorRunner.binding);
  const originalOpen = CanonicalCampaign.open.bind(CanonicalCampaign);
  vi.spyOn(CanonicalCampaign, "open").mockImplementation((dir, options) =>
    originalOpen(
      dir,
      dir === s.campaignDir ? { ...options, testkitFixtureAdmission: admission } : options,
    ),
  );
  const pc = {
    campaignDir: s.campaignDir,
    campaignId,
    operatorDir: s.operatorDir,
    pcId: PC_ID,
    worldId: FIXTURE_WORLD_ID,
    locusId: FIXTURE_LOCUS_ID,
    refereePolls: 50,
    refereePollMs: 10,
  };
  if (seedPackage) {
    const campaign = await must(
      CanonicalCampaign.create(s.campaignDir, {
        campaignId,
        buildId: "s1-test",
        testkitFixtureAdmission: admission,
      }),
    );
    try {
      await must(campaign.establishWorld({ ...publication(1), world: fixtureWorld() }));
      await must(
        campaign.establishLocus({
          ...publication(2),
          locus: fixtureLocus({
            designation: "A stone alcove",
            constraints: Object.entries(SCENE).map(([aspect, statement]) => ({
              aspect,
              statement,
            })),
          }),
        }),
      );
      await must(campaign.establishSourceCondition({ ...publication(3), source: sourceInput() }));
    } finally {
      await campaign.close();
    }
    await must(
      bindHost({
        stateDir: s.operatorDir,
        campaignId,
        operatorUid: process.getuid!(),
        hostId: HOST_ID,
        operations: [...FOUR_OPS],
      }),
    );
    const host = startScriptedHost(s);
    try {
      const kept = await authorCharacter({
        ...pc,
        chat: {
          stage: "KEEP",
          draft: {
            identity: WORDS.identityFinal,
            contact: { kind: "CONTACT_ANCHOR", surfaces: [WORDS.contact] },
            embodiment: PC_WORDS.embodiment,
            continuity: WORDS.continuity,
            exceptions: [],
            open: [],
            possessions: [WORDS.possession],
          },
        },
        terminal: respondingConsole(),
      });
      expect(kept, JSON.stringify(kept)).toMatchObject({ status: "CHARACTER_RELEASED_UNBOUND" });
    } finally {
      await host.stop();
    }
  } else {
    await seedEmptyLocalityPackage(s.campaignDir, campaignId);
  }
  async function atCut(use: (c: CanonicalCampaign) => Promise<void>) {
    const opened = await must(CanonicalCampaign.open(s.campaignDir));
    try {
      await use(opened);
    } finally {
      await opened.close();
    }
  }
  const path = recordFile(s.campaignDir);
  const clock = join(s.root, "clock.json");
  writeFileSync(
    clock,
    JSON.stringify({
      format: "immortalis-starting-chronology",
      format_version: 1,
      time: { unit: "seconds", value: 0 },
      statement: "SYNTHETIC FIXTURE: noon",
    }),
    { mode: 0o600 },
  );
  const flags = [
    "--campaign",
    s.campaignDir,
    "--operator-dir",
    s.operatorDir,
    "--campaign-id",
    campaignId,
  ];
  const attemptClock = (terminal = scriptedTerminal()) =>
    runCli(["initialize-time", ...flags, "--setup", clock], {
      terminal,
      out: (line) => terminal.say(line),
    });
  const attempts = async () => {
    const before = await must(CanonicalCampaign.open(s.campaignDir));
    const head = before.store.head();
    await before.close();
    const terminal = scriptedTerminal();
    expect(await attemptClock(terminal)).toBe(3);
    expect(terminal.said).toContain("no such action is available");
    for (const chat of [undefined, { stage: "PLACE", presence: WORDS.presence }] as const)
      expect(await authorCharacter({ ...pc, terminal, ...(chat ? { chat } : {}) })).toMatchObject({
        status: "SESSION_UNAVAILABLE",
        details: ["no such action is available"],
      });
    expect(await establishCharacterLocus({ ...pc, terminal })).toMatchObject({
      status: "SESSION_UNAVAILABLE",
      details: ["no such action is available"],
    });
    expect(await ordinarySetupRefused(s.campaignDir, campaignId)).toBe(true);
    expect(terminal.asked()).toBe(0);
    await atCut(async (current) => {
      expect(current.store.head()).toEqual(head);
    });
  };
  const advance = async (target: "input" | "completion" | "b2" | "terminal") => {
    await atCut(async (opened) => {
      if (
        target === "input" ||
        target === "completion" ||
        terminalPhase === "SCOPE" ||
        terminalPhase === "SCENE"
      ) {
        const h = await harness({
          campaignId,
          open: { campaign: opened, dir: s.campaignDir },
          keys,
          driver,
          route: "MS",
        });
        if (target === "input" || terminalPhase) {
          const input = await admitInput(h, { route: "MS" });
          expect(input.ok, JSON.stringify(input.published)).toBe(true);
          expect(input.setup_id).toBe(record.setup_id);
        }
        if (target !== "input") {
          const result = await h.service.advance(record.setup_id);
          expect(result.status).toBe(
            terminalPhase === "SCOPE" || terminalPhase === "SCENE" ? "TERMINAL" : "COMPLETED",
          );
        }
        if (terminalPhase !== "ACTOR" || target !== "terminal") return;
      }
      const result = await new MsInitialActorService(
        opened.store,
        actorRunner,
        FIXTURE_POLICY,
      ).advance();
      expect(result.status).toBe(target === "b2" ? "COMPLETED" : "NON_PRODUCING");
    });
  };
  return { s, macKey, pc, path, record, atCut, advance, attempts, attemptClock };
}

describe("strict initial writers (T1 mechanism)", () => {
  it("refuses selected and corrupt pre-Input entries and exposes the clean-loss residual", async () => {
    const f = await setupFixture();
    await f.attempts();
    const bytes = readFileSync(f.path);
    writeFileSync(f.path, bytes.subarray(0, 20));
    await f.attempts();
    unlinkSync(f.path);
    const terminal = scriptedTerminal("decline");
    expect(await f.attemptClock(terminal)).toBe(2);
    expect(terminal.asked()).toBe(1);
    expect(await ordinarySetupRefused(f.s.campaignDir, LOCALITY_CAMPAIGN)).toBe(false);
  });

  it("derives strictness from the Input, Completion and B2 on cold reopen with a missing or corrupt record", async () => {
    const f = await setupFixture();
    const record = readFileSync(f.path);
    for (const cut of ["input", "completion", "b2"] as const) {
      await f.advance(cut);
      await f.attempts();
      unlinkSync(f.path);
      await f.attempts();
      writeFileSync(f.path, record.subarray(0, 15));
      await f.attempts();
      writeFileSync(f.path, record);
    }
    await f.atCut(async (c) => {
      expect(inspectMsFenceView(c.store.canonicalState())?.released).toBe(true);
      expect(c.store.getFact(TEMPORAL_STATE_KEY)?.provenance.group_id).toBe(
        c.store.getFact(TEMPORAL_ORIGIN_KEY)?.provenance.group_id,
      );
    });

    const host = startScriptedHost(f.s);
    try {
      const place = await authorCharacter({
        ...f.pc,
        terminal: respondingConsole(),
        chat: { stage: "PLACE", presence: PC_WORDS.presence },
        strictSetupMacKey: f.macKey,
      });
      expect(place.status, JSON.stringify(place)).toBe("CHARACTER_BOUND");
      const locus = await establishCharacterLocus({
        ...f.pc,
        terminal: locusConsole(),
        strictSetupMacKey: f.macKey,
      });
      expect(locus.status, JSON.stringify(locus)).toBe("LOCUS_ESTABLISHED");
      const replay = await establishCharacterLocus({
        ...f.pc,
        terminal: scriptedTerminal(),
        strictSetupMacKey: f.macKey,
      });
      expect(replay.status).toBe("LOCUS_ESTABLISHED");
    } finally {
      await host.stop();
    }
    const terminal = scriptedTerminal();
    expect(await f.attemptClock(terminal)).toBe(3);
    expect(terminal.asked()).toBe(0);
    expect((await observe(f.s)).result.status).toBe("OBSERVATION_RECEIVED");
  });

  it.each(["SCOPE", "SCENE", "ACTOR"] as const)(
    "keeps ordinary writers refused after terminal %s and a fresh open",
    async (phase) => {
      const f = await setupFixture(phase);
      if (phase === "ACTOR") await f.advance("completion");
      await f.advance("terminal");
      await f.attempts();
      renameSync(f.path, f.path + ".lost");
      await f.attempts();
    },
  );

  it("refuses qualified PLACE and LOCUS after B2 with a conflicting or ambiguous record", async () => {
    const f = await setupFixture();
    for (const cut of ["input", "completion", "b2"] as const) await f.advance(cut);
    const terminal = scriptedTerminal();
    const args = { ...f.pc, strictSetupMacKey: f.macKey, terminal };
    const head = await must(CanonicalCampaign.open(f.s.campaignDir));
    const before = head.store.head();
    await head.close();
    unlinkSync(f.path);
    const rawStore = new ProtectedStore({
      dir: selectionPath(f.s.campaignDir),
      format: "immortalis-strict-setup-selection",
      macKey: f.macKey,
    });
    await must(rawStore.create("selection", { ...f.record, setup_id: "e".repeat(64) }));
    writeFileSync(f.path, canonicalJson(JSON.parse(readFileSync(f.path, "utf8"))));
    const read = new StrictSetupSelectionStore(f.s.campaignDir, f.macKey);
    for (const state of ["CONFLICTING", "AMBIGUOUS"] as const) {
      if (state === "AMBIGUOUS") chmodSync(selectionPath(f.s.campaignDir), 0o755);
      expect(await read.read(f.record)).toEqual({ state });
      expect(
        await authorCharacter({ ...args, chat: { stage: "PLACE", presence: WORDS.presence } }),
      ).toMatchObject({ status: "SESSION_UNAVAILABLE" });
      expect(await establishCharacterLocus(args)).toMatchObject({ status: "SESSION_UNAVAILABLE" });
    }
    expect(terminal.asked()).toBe(0);
    await f.atCut(async (c) => expect(c.store.head()).toEqual(before));
  });
});

describe("ordinary phone setup launches (T1 mechanism)", () => {
  async function expectPhoneRefusal(s: Awaited<ReturnType<typeof slot>>, cut: string) {
    expect(writeRouteRecord(s.config, { ...emptyRoute(s.config), chronology: MOMENT })).toBe(true);
    const retained = readFileSync(routeRecordPath(s.config));
    const driver = vi.fn();
    const phone = await run(s, { ...SHORT, runCli: driver });
    try {
      for (const [tool, input] of [
        ["place_original_character", { statement: WORDS.presence }],
        ["establish_character_location", {}],
        ["state_starting_moment", MOMENT],
        ["propose_collection_preparation", preparation()],
        ["declare_closed_setting", DECLARATION],
        ["finish_collection_setup", {}],
        ["resume_collection_setup", {}],
      ] as const) {
        const response = await phone.chat.call(tool, input);
        expect(response.isError, cut + " " + tool + ": " + response.text).toBe(true);
        const gathering = [
          "propose_collection_preparation",
          "declare_closed_setting",
          "finish_collection_setup",
        ].includes(tool);
        expect(response.text, cut + " " + tool).toBe(
          gathering
            ? "The start of this game isn't finished yet."
            : "This setup action is not available.",
        );
      }
      const login = await fetch(`${s.base}/api/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: "player", token: PLAYER }),
      });
      expect(login.status).toBe(200);
      const { csrf } = (await login.json()) as { csrf: string };
      for (const command of [
        "author-character",
        "establish-character-locus",
        "initialize-time",
        "prepare-collection",
        "declare-closed-setting",
      ]) {
        const response = await fetch(`${s.base}/api/play/command`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: login.headers.get("set-cookie")!.split(";")[0]!,
            "x-immortalis-csrf": csrf,
          },
          body: JSON.stringify({ command }),
        });
        expect(response.status, `${cut}/${command}`).toBe(409);
        expect(await response.json()).toEqual({ error: "This setup action is not available." });
      }
      expect(readPending(s.config)).toEqual({ kind: "NONE" });
      expect(readFileSync(routeRecordPath(s.config))).toEqual(retained);
      expect(driver).not.toHaveBeenCalled();
    } finally {
      await phone.app.close();
    }
  }

  it("refuses explicit phone and page writers and retained chronology through B2, including canonical-only reopen", async () => {
    const s = await slot();
    const f = await setupFixture(undefined, s.root);
    const record = readFileSync(f.path);
    for (const cut of ["selected", "input", "completion", "b2"] as const) {
      if (cut !== "selected") {
        await f.advance(cut);
        unlinkSync(f.path);
      }
      await expectPhoneRefusal(s, cut);
      if (cut !== "selected") writeFileSync(f.path, record);
    }
  });

  it.each(["SCOPE", "SCENE", "ACTOR"] as const)(
    "refuses each explicit ordinary phone writer after terminal %s on a cold reopen",
    async (phase) => {
      const s = await slot();
      const f = await setupFixture(phase, s.root);
      if (phase === "ACTOR") await f.advance("completion");
      await f.advance("terminal");
      unlinkSync(f.path);
      await expectPhoneRefusal(s, phase);
    },
  );

  it("refuses ordinary grouped opening after authored setup and keeps the lawful KEEP", async () => {
    const s = await slot();
    expect(
      await new StrictSetupSelectionStore(s.campaignDir, randomBytes(32)).create({
        format_version: 1,
        campaign_id: LOCALITY_CAMPAIGN,
        setup_id: "a".repeat(64),
        route: "MS",
        host_tuple_hash: "b".repeat(64),
      }),
    ).toBe("CREATED");
    await seedEmptyLocalityPackage(s.campaignDir, LOCALITY_CAMPAIGN);
    const scripted = await hosts(s);
    const phone = await run(s, SHORT);
    const j = journey();
    try {
      expect(
        (await reviewProposal(phone.chat, j, "propose_original_setting", openingSetting())).isError,
      ).toBe(false);
      expect(
        (await reviewProposal(phone.chat, j, "propose_original_character", openingCharacter()))
          .isError,
      ).toBe(false);
      expect(await openingSettled(phone.chat, j)).toMatchObject({
        state: "BLOCKED",
        detail: "This setup action is not available.",
      });
      const c = await must(CanonicalCampaign.open(s.campaignDir));
      try {
        expect(c.store.listFacts().filter((f) => f.facet === "existence_contract")).toHaveLength(1);
        expect(c.binding()).toBeUndefined();
        expect(c.store.getFact(TEMPORAL_STATE_KEY)).toBeUndefined();
      } finally {
        await c.close();
      }
    } finally {
      for (const h of scripted) await h.stop();
      await phone.app.close();
    }
  });

  it("refuses a retained PLACE for the same grant without changing the earlier words", async () => {
    const phone = await ready();
    const s = phone.s;
    const scripted = referee(s);
    try {
      expect((await offer(phone.chat)).finished.data.result.status).toBe(
        "CHARACTER_RELEASED_UNBOUND",
      );
      const held = readWords(s);
      expect(
        writeCharacterRecord(s.config, { ...held, placement: { statement: WORDS.presence } }),
      ).toBe(true);
      const existing = readWords(s);
      const dir = selectionPath(s.campaignDir);
      mkdirSync(dir, { mode: 0o700, recursive: true });
      // Install saved selection bytes to exercise an earlier accepted origin and its retained PLACE on reopen.
      const saved = new ProtectedStore({
        dir,
        macKey: randomBytes(32),
        format: "immortalis-strict-setup-selection",
      });
      expect(
        (
          await saved.create("selection", {
            format_version: 1,
            campaign_id: LOCALITY_CAMPAIGN,
            setup_id: "a".repeat(64),
            route: "MS",
            host_tuple_hash: "b".repeat(64),
          })
        ).ok,
      ).toBe(true);
      const file = recordFile(s.campaignDir);
      writeFileSync(file, canonicalJson(JSON.parse(readFileSync(file, "utf8"))));
      const response = await phone.chat.call("resume_original_character");
      expect(response.isError).toBe(true);
      expect(response.text).toContain("This setup action is not available.");
      expect(readWords(s)).toEqual(existing);
    } finally {
      await scripted.stop();
      await phone.app.close();
    }
  });

  it("refuses explicit PLACE under an external writer lock without retaining, approving or mutating and allows a clean retry", async () => {
    const phone = await ready();
    const { s } = phone;
    const scripted = referee(s);
    try {
      expect((await offer(phone.chat)).finished.data.result.status).toBe(
        "CHARACTER_RELEASED_UNBOUND",
      );
      const words = readWords(s);
      const before = await must(CanonicalCampaign.open(s.campaignDir));
      const head = before.store.head();
      await before.close();
      expect(readPending(s.config)).toEqual({ kind: "NONE" });
      const holder = spawn(
        process.execPath,
        [
          "--experimental-strip-types",
          "--input-type=module",
          "--eval",
          `import { CanonicalCampaign } from "@immortalis/engine";
        const result = await CanonicalCampaign.open(process.argv[1], { buildId: "s1-external-writer" });
        if (!result.ok) throw new Error(JSON.stringify(result));
        process.once("message", async () => { await result.value.close(); process.disconnect(); });
        process.send("locked");`,
          s.campaignDir,
        ],
        { stdio: ["ignore", "ignore", "inherit", "ipc"] },
      );
      const exited = once(holder, "exit");
      try {
        const [ready] = await Promise.race([once(holder, "message"), exited]);
        expect(ready).toBe("locked");
        const lock = join(s.campaignDir, "LOCK");
        const locked = readFileSync(lock);
        const requested = vi.fn(() => {
          throw new Error("a refused action cannot ask for approval");
        });
        const refusal = await phone.chat.call(
          "place_original_character",
          { statement: WORDS.presence },
          requested,
        );
        expect(refusal.isError).toBe(true);
        expect(refusal.text).toContain("the character's owner records could not be verified now");
        expect(refusal.result?._meta?.review).toBeUndefined();
        expect(requested).not.toHaveBeenCalled();
        expect(readWords(s)).toEqual(words);
        expect(readPending(s.config)).toEqual({ kind: "NONE" });
        expect(readFileSync(lock)).toEqual(locked);
      } finally {
        if (holder.connected) holder.send("release");
        expect(await exited).toEqual([0, null]);
      }
      expect(existsSync(join(s.campaignDir, "LOCK"))).toBe(false);
      const after = await must(CanonicalCampaign.open(s.campaignDir));
      expect(after.store.head()).toEqual(head);
      expect(after.binding()).toBeUndefined();
      await after.close();
      expect((await place(phone.chat)).finished.data.result.status).toBe("CHARACTER_BOUND");
      expect(readPending(s.config)).toEqual({ kind: "NONE" });
      expect(existsSync(join(s.campaignDir, "LOCK"))).toBe(false);
    } finally {
      await scripted.stop();
      await phone.app.close();
    }
  });

  it("refuses retained PLACE on a verified cold restart with present, lost or corrupt selection after Input and through B2", async () => {
    const s = await slot();
    const f = await setupFixture(undefined, s.root, false);
    await bind(s);
    const scripted = referee(s);
    const authored = await run(s, SHORT);
    try {
      expect((await establishViaChat(authored.chat)).finished.data.result.status).toBe(
        "LOCALITY_READY",
      );
      expect((await offer(authored.chat)).finished.data.result.status).toBe(
        "CHARACTER_RELEASED_UNBOUND",
      );
      expect(
        writeCharacterRecord(s.config, {
          ...readWords(s),
          placement: { statement: WORDS.presence },
        }),
      ).toBe(true);
    } finally {
      await authored.app.close();
    }
    try {
      const bytes = readFileSync(f.path);
      const held = readWords(s);
      for (const cut of ["input", "completion", "b2"] as const) {
        await f.advance(cut);
        let before: unknown;
        await f.atCut(async (c) => {
          before = c.store.head();
        });
        for (const selection of ["present", "lost", "corrupt"] as const) {
          if (selection === "lost") unlinkSync(f.path);
          else writeFileSync(f.path, selection === "present" ? bytes : bytes.subarray(0, 19));
          const reopened = await run(s, SHORT);
          try {
            const r = await reopened.chat.call("resume_original_character");
            expect(r.isError, `${cut}/${selection}`).toBe(true);
            expect(r.text).toContain("This setup action is not available.");
            expect(r.elicited).toEqual([]);
            expect(readWords(s)).toEqual(held);
            expect(readPending(s.config)).toEqual({ kind: "NONE" });
          } finally {
            await reopened.app.close();
          }
          await f.atCut(async (c) => expect(c.store.head()).toEqual(before));
        }
        writeFileSync(f.path, bytes);
      }
    } finally {
      await scripted.stop();
    }
  });

  it.each(["input/lost", "completion/corrupt", "b2/lost", "terminal/lost"] as const)(
    "refuses grouped opening with accepted chronology at %s before placement or stage retention",
    async (scenario) => {
      const s = await slot();
      const f = await setupFixture(
        scenario === "terminal/lost" ? "SCOPE" : undefined,
        s.root,
        false,
      );
      const scripted = await hosts(s);
      let before: unknown;
      const author = vi.fn<typeof authorCharacter>(async (args) => {
        const result = await authorCharacter(args);
        if (result.status === "CHARACTER_RELEASED_UNBOUND") {
          const bytes = readFileSync(f.path);
          if (scenario === "terminal/lost") await f.advance("terminal");
          else {
            await f.advance("input");
            if (scenario !== "input/lost") await f.advance("completion");
            if (scenario === "b2/lost") await f.advance("b2");
          }
          if (scenario === "completion/corrupt") writeFileSync(f.path, bytes.subarray(0, 17));
          else unlinkSync(f.path);
          await f.atCut(async (c) => {
            before = c.store.head();
          });
        }
        return result;
      });
      const phone = await run(s, { ...SHORT, character: { ...SHORT.character, author } });
      const j = journey();
      try {
        expect(
          (await reviewProposal(phone.chat, j, "propose_original_setting", openingSetting()))
            .isError,
        ).toBe(false);
        expect(
          (await reviewProposal(phone.chat, j, "propose_original_character", openingCharacter()))
            .isError,
        ).toBe(false);
        expect(await openingSettled(phone.chat, j)).toMatchObject({
          state: "BLOCKED",
          detail: "This setup action is not available.",
        });
        expect(author).toHaveBeenCalledTimes(1);
        expect(readWords(s).placement).toBeNull();
        expect(readPending(s.config)).toEqual({ kind: "NONE" });
        expect(j.reviews).toEqual([]);
        expect(before).toBeDefined();
        await f.atCut(async (c) => {
          expect(c.binding()).toBeUndefined();
          expect(c.store.head()).toEqual(before);
        });
      } finally {
        for (const h of scripted) await h.stop();
        await phone.app.close();
      }
    },
  );
});
