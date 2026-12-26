// HOST-1a rehearsal (issue #254, test 9). A MECHANISM test on local folders over loopback: the phone service runs as its own process,
// the player and the referee hosts are scripts, and the backup and the restore are the shipped command run as a user would run it.
// It proves nothing about a hosted disk, a provider's restart or a real client.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { Chat, PLAYER, chatConfig } from "../support/chat-client.ts";
import {
  COLLECTION_HOST,
  SETUP_HOST,
  courtyard,
  embodiment,
  hosts,
  offer,
  openOrdinary,
  place,
  stage,
  startHosts,
  walk,
  type RouteRun,
  type Slot,
} from "../support/chat-route.ts";
import { draft, slot } from "../support/chat-character.ts";
import { establishViaChat } from "../support/chat-setting.ts";
import { boot, linked } from "../support/phone-startup.ts";
import { tempDir } from "../support/tmp.ts";

const NEW_PLAYER = "rehearsal-changed-player-passphrase-0123456789";
const NEW_REFEREE = "rehearsal-changed-referee-passphrase-012345678";

const command = (...args: string[]) =>
  spawnSync(
    process.execPath,
    [
      "--disable-warning=ExperimentalWarning",
      "--experimental-strip-types",
      "tools/campaign-backup.ts",
      ...args,
    ],
    { encoding: "utf8" },
  );

/** what the campaign holds: its head and every current fact, the character's among them */
async function held(campaignDir: string) {
  const c = await openOrdinary(campaignDir);
  try {
    const h = c.store.head();
    return {
      head: [h.campaign_id, h.revision, h.state_sha256, h.journal_head_sha256],
      binding: c.binding(),
      facts: c.store.listFacts(),
    };
  } finally {
    await c.close();
  }
}

/** what the service tells the player about the character */
const told = async (chat: Chat) => ({
  character: (await chat.call("original_character_status")).data,
  play: (await chat.call("play_status")).data,
});

/** one whole collection by the chat tools */
async function collect(chat: Chat) {
  for (const [tool, args] of [
    ["collect", { amount: 2 }],
    ["continue_collection", {}],
    ["finish_collection", {}],
  ] as const) {
    const done = await stage(chat, tool, args);
    expect(done.finished.data?.exit_code, `${tool}: ${done.finished.text}`).toBe(0);
  }
}

it("set up, act, stop, reopen, back up, restore elsewhere, reopen there and act once more", async () => {
  const made0 = await slot({
    refereeHostIds: [SETUP_HOST, COLLECTION_HOST],
    playerViewHostId: "view-host",
  });
  // the service's own default place for the scenario: inside the operator folder (the test harness keeps it outside)
  const scenarioFile = join(made0.operatorDir, "chat-scenario.json");
  const first: Slot = { ...made0, config: { ...made0.config, scenarioFile } };
  expect(existsSync(first.campaignDir)).toBe(false);

  // set up a game on the empty folder, and act in it
  let scripted = await hosts(first);
  let service = await boot(first);
  expect(service.ready, service.logs()).toBe(true);
  const chat = await linked(first, "player");
  await establishViaChat(chat, courtyard());
  await offer(chat, draft({ embodiment: embodiment(true) }));
  await place(chat);
  await walk({ chat } as RouteRun);
  await collect(chat);
  await service.stop();

  // reopen what was saved, then stop again: this is the state the backup must carry
  service = await boot(first);
  expect(service.ready, service.logs()).toBe(true);
  const toldBefore = await told(await linked(first, "player"));
  await service.stop();
  for (const host of scripted) await host.stop();
  const before = await held(first.campaignDir);
  expect(before.binding).toBeTruthy();

  const root = tempDir("immortalis-host-rehearsal-");
  chmodSync(root, 0o700);
  const campaignDir = join(root, "campaign-restored");
  const operatorDir = join(root, "operator-restored");
  const saved = join(root, "backup");
  const who = ["--campaign-id", first.config.campaignId];
  const from = ["--campaign-dir", first.campaignDir, "--operator-dir", first.operatorDir];
  const into = ["--campaign-dir", campaignDir, "--operator-dir", operatorDir];
  const made = command("backup", ...from, ...who, "--to", saved);
  expect(made.status, made.stdout + made.stderr).toBe(0);
  mkdirSync(campaignDir);
  mkdirSync(operatorDir);
  const restored = command("restore", "--from", saved, ...into, ...who);
  expect(restored.status, restored.stdout + restored.stderr).toBe(0);
  // nothing may reach back to the folders the game came from
  rmSync(first.root, { recursive: true, force: true });
  expect(await held(campaignDir)).toEqual(before);

  const config = await chatConfig({
    campaignDir,
    campaignId: first.config.campaignId,
    operatorDir,
    setupDir: join(operatorDir, "phone-setup"),
    scenarioFile: join(operatorDir, "chat-scenario.json"),
    refereeHostIds: first.config.refereeHostIds,
    playerViewHostId: first.config.playerViewHostId,
  });
  const second: Slot = {
    config,
    root,
    campaignDir,
    operatorDir,
    base: `http://127.0.0.1:${config.port}`,
  };
  scripted = startHosts(second);
  // both lane secrets are changed, as the page requires after a restore
  service = await boot(second, {
    env: { IMMORTALIS_PLAYER_TOKEN: NEW_PLAYER, IMMORTALIS_REFEREE_TOKEN: NEW_REFEREE },
  });
  expect(service.ready, service.logs()).toBe(true);
  expect((await new Chat(second.base).link("player", { player: PLAYER })).ok).toBe(false);
  const again = new Chat(second.base);
  expect((await again.link("player", { player: NEW_PLAYER })).ok).toBe(true);
  await again.init({});
  expect(await told(again)).toEqual(toldBefore);

  await collect(again);
  await service.stop();
  for (const host of scripted) await host.stop();
  const after = await held(campaignDir);
  expect(after.binding).toEqual(before.binding);
  expect(after.head[1]).toBeGreaterThan(before.head[1] as number);
}, 180_000);
