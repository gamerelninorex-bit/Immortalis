import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import {
  CanonicalCampaign,
  fixtureMsCanonicalAdmission,
  inspectMsFenceView,
  setupIdOf,
} from "@immortalis/engine";
import { authorCharacter, runCli } from "@immortalis/operator";
import {
  FIXTURE_SETUP_MESSAGE,
  FixtureEvidenceVerifier,
  ScriptedIsolatedDriver,
  delegatingScene,
  delegatingScope,
  generateFixtureRunnerKeys,
} from "@immortalis/testkit";
import { afterEach, expect, it, vi } from "vitest";
import { readCharacter } from "../../apps/phone/src/character-evidence.ts";
import { characterRecordPath } from "../../apps/phone/src/character-recovery.ts";
import { pendingPath, readPending } from "../../apps/phone/src/recovery.ts";
import { readRoute } from "../../apps/phone/src/route-evidence.ts";
import { routeRecordPath } from "../../apps/phone/src/route-record.ts";
import { chronologyDocument } from "../../apps/phone/src/route-stages.ts";
import { readPin } from "../../packages/operator/src/locality-pin.ts";
import { defaultOperatorDir } from "../../packages/operator/src/session.ts";
import {
  StrictSetupSelectionStore,
  strictSetupHostTupleHash,
} from "../../packages/operator/src/strict-setup-selection.ts";
import { SHORT, WORDS, bind, offer, referee } from "../support/chat-character.ts";
import { PLAYER, type Human } from "../support/chat-client.ts";
import { MOMENT } from "../support/chat-route.ts";
import { establishViaChat, run, slot, type Running, type Slot } from "../support/chat-setting.ts";
import { admitInput } from "../support/clock-origin.ts";
import { harness } from "../support/initial-setup.ts";
import { seedEmptyLocalityPackage } from "../support/locality.ts";
import { must } from "../support/temporal.ts";

afterEach(() => vi.restoreAllMocks());

const inputWithoutSelection = "with verified MS Input and the selection lost";
const cuts = ["before Input with the selection present", inputWithoutSelection] as const;
type Cut = (typeof cuts)[number];

function retainedBytes(s: Slot) {
  return [characterRecordPath(s.config), routeRecordPath(s.config), pendingPath(s.config)].map(
    (path) => (existsSync(path) ? readFileSync(path) : null),
  );
}

async function withVerifiedPhone(
  cut: Cut,
  keep: boolean,
  attempt: (s: Slot, phone: Running) => Promise<void>,
) {
  const s = await slot();
  const campaignId = s.config.campaignId;
  const keys = generateFixtureRunnerKeys();
  const driver = new ScriptedIsolatedDriver({ scope: delegatingScope(), scene: delegatingScene() });
  const binding = {
    key_id: keys.keyId,
    public_key: keys.publicKeySpkiBase64,
    driver_id: driver.driver_id,
    driver_config_hash: driver.config_hash,
  };
  const requester = new FixtureEvidenceVerifier().authoredEvidence({
    message: FIXTURE_SETUP_MESSAGE,
    request_ref: "fixture:request:1",
  });
  const record = {
    format_version: 1,
    campaign_id: campaignId,
    setup_id: setupIdOf({
      campaign_id: campaignId,
      client: requester.client,
      oauth_grant: requester.oauth_grant,
      authenticated_setup_request_id: "fixture:setup-request:1",
    }),
    route: "MS",
    host_tuple_hash: strictSetupHostTupleHash(binding),
  } as const;
  const selection = new StrictSetupSelectionStore(s.campaignDir, randomBytes(32));
  expect(existsSync(s.campaignDir)).toBe(false);
  expect(await selection.create(record)).toBe("CREATED");
  await seedEmptyLocalityPackage(s.campaignDir, campaignId);

  // Apply the testkit policy only to real opens of this disposable slot, including the phone reads.
  const admission = fixtureMsCanonicalAdmission(binding);
  const originalOpen = CanonicalCampaign.open.bind(CanonicalCampaign);
  vi.spyOn(CanonicalCampaign, "open").mockImplementation((dir, options) =>
    originalOpen(
      dir,
      dir === s.campaignDir ? { ...options, testkitFixtureAdmission: admission } : options,
    ),
  );
  const cli = vi.fn(runCli);
  const author = vi.fn(authorCharacter);
  const phone = await run(s, { ...SHORT, runCli: cli, character: { ...SHORT.character, author } });
  let host: ReturnType<typeof referee> | undefined;
  try {
    expect((await establishViaChat(phone.chat)).finished.data.result.status).toBe("LOCALITY_READY");
    expect(
      await must(readPin({ dir: s.operatorDir, campaignId, operatorUid: process.getuid!() })),
    ).not.toBeNull();

    const input = cut === inputWithoutSelection;
    if (keep || input) {
      await bind(s);
      host = referee(s);
      expect((await offer(phone.chat)).finished.data.result.status).toBe(
        "CHARACTER_RELEASED_UNBOUND",
      );
      expect(await readCharacter(s.config)).toMatchObject({ kind: "RELEASED_UNBOUND" });
    }

    const campaign = await must(CanonicalCampaign.open(s.campaignDir));
    let before;
    try {
      expect(await selection.read(record)).toEqual({ state: "VALID", record });
      if (input) {
        const h = await harness({
          campaignId,
          driver,
          keys,
          open: { campaign, dir: s.campaignDir },
          outboxDir: join(s.root, "input-fixture"),
          route: "MS",
        });
        const admitted = await admitInput(h, { route: "MS" });
        expect(admitted.ok, JSON.stringify(admitted.published)).toBe(true);
        expect(admitted.setup_id).toBe(record.setup_id);
        const dir = join(defaultOperatorDir(s.campaignDir), "strict-setup-selection");
        const files = readdirSync(dir).filter((name) => name.endsWith(".json"));
        expect(files).toHaveLength(1);
        unlinkSync(join(dir, files[0]!));
        expect(await selection.read(record)).toEqual({ state: "MISSING" });
      }
      expect(inspectMsFenceView(campaign.store.canonicalState())).toMatchObject({
        hasMs: input,
        released: false,
      });
      before = campaign.store.head();
    } finally {
      await campaign.close();
    }

    const retained = retainedBytes(s);
    expect(readPending(s.config)).toEqual({ kind: "NONE" });
    cli.mockClear();
    author.mockClear();
    await attempt(s, phone);
    expect(cli).not.toHaveBeenCalled();
    expect(author).not.toHaveBeenCalled();
    expect(retainedBytes(s)).toEqual(retained);
    expect(readPending(s.config)).toEqual({ kind: "NONE" });
    expect(existsSync(join(s.campaignDir, "LOCK"))).toBe(false);
    const after = await must(CanonicalCampaign.open(s.campaignDir));
    try {
      expect(after.store.head()).toEqual(before);
    } finally {
      await after.close();
    }
  } finally {
    await phone.app.close().finally(() => host?.stop());
  }
}

async function expectToolRefusal(phone: Running, tool: string, input: Record<string, unknown>) {
  const approval = vi.fn<Human>(() => {
    throw new Error("a refused setup action cannot request approval");
  });
  const response = await phone.chat.call(tool, input, approval);
  expect(response.isError, response.text).toBe(true);
  expect(response.text).toContain("This setup action is not available.");
  expect(response.elicited).toEqual([]);
  expect(response.result?._meta?.review).toBeUndefined();
  expect(approval).not.toHaveBeenCalled();
}

it.each(cuts)(
  "refuses verified CHRONOLOGY and its page command before dispatch or retention %s",
  async (cut) => {
    await withVerifiedPhone(cut, false, async (s, phone) => {
      expect(await readRoute(s.config)).toMatchObject({ kind: "OPEN" });
      await expectToolRefusal(phone, "state_starting_moment", MOMENT);

      const login = await fetch(`${s.base}/api/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: "player", token: PLAYER }),
      });
      expect(login.status).toBe(200);
      const { csrf } = (await login.json()) as { csrf: string };
      const page = await fetch(`${s.base}/api/play/command`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: login.headers.get("set-cookie")!.split(";")[0]!,
          "x-immortalis-csrf": csrf,
        },
        body: JSON.stringify({ command: "initialize-time", setup: chronologyDocument(MOMENT) }),
      });
      expect(page.status).toBe(409);
      expect(await page.json()).toEqual({ error: "This setup action is not available." });
    });
  },
);

it.each(cuts)("refuses verified explicit PLACE before dispatch or retention %s", async (cut) => {
  await withVerifiedPhone(cut, true, async (s, phone) => {
    expect(await readCharacter(s.config)).toMatchObject({ kind: "RELEASED_UNBOUND" });
    await expectToolRefusal(phone, "place_original_character", { statement: WORDS.presence });
  });
});
