/**
 * A5-T: one chat request sets the character off to a place they know (brief revision 4, section 6). Every campaign is a real strict
 * setup with a recorded, recognised earned place and an authored road to it; the game-master hosts are scripted doubles, so this
 * shows mechanism and no judgement quality.
 */
import { dirname, join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  PLAYER_CHOICE_AUTHORITY,
  PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION,
  worldCorridorKey,
} from "@immortalis/contracts";
import {
  bindTrustedConfirmedPcCorridorRelocationContext,
  commitConfirmedPcCorridorRelocation,
} from "@immortalis/protocol";
import { chatConfig } from "../support/chat-client.ts";
import { run, type Slot } from "../support/chat-setting.ts";
import {
  cloneSetup,
  openSetup,
  strictSetupAtCustody,
  type StrictSetup,
} from "../support/e-o1b-contexts.ts";
import {
  bindPlaceHost,
  hostAnswers,
  LOCUS_ID,
  NEW_LOCUS_ID,
  PC_ID,
  pendingQuestions,
  recognized,
  twoFactLocality,
  WORLD_ID,
} from "../support/e-o2-contexts.ts";
import { RELOCATION_MATERIAL } from "../support/protocol-relocation.ts";
import { must } from "../support/temporal.ts";

vi.setConfig({ testTimeout: 120_000 });

/** A strict setup whose character knows one place, with the road and its interval authored. */
let earned: StrictSetup;
beforeAll(async () => {
  earned = await strictSetupAtCustody({
    destination: true,
    corridor: true,
    locality: twoFactLocality(),
  });
  await bindPlaceHost(earned);
  const open = () => earned.enrol().completeOpening(earned.request, earned.resolveReview);
  await open();
  const [pending] = await pendingQuestions(earned);
  await must(hostAnswers(earned, pending!.task_id, recognized()));
  expect(await open()).toMatchObject({ recognition: { outcome: "RECOGNIZED" } });
}, 600_000);

/** The real phone service over a copy of a strict setup. */
async function service(setup: StrictSetup, refereeHostIds: readonly string[] = ["gm-travel"]) {
  const config = await chatConfig({
    campaignDir: setup.dirs.campaignDir,
    campaignId: setup.campaignId,
    operatorDir: setup.dirs.operatorDir,
    setupDir: join(setup.dirs.operatorDir, "phone-setup"),
    scenarioFile: join(setup.dirs.operatorDir, "no-scenario.json"),
    refereeHostIds,
    playerViewHostId: null,
  });
  const slot: Slot = {
    config,
    root: dirname(setup.dirs.campaignDir),
    campaignDir: setup.dirs.campaignDir,
    operatorDir: setup.dirs.operatorDir,
    base: `http://127.0.0.1:${config.port}`,
  };
  return run(slot);
}
const toolNames = async (chat: Awaited<ReturnType<typeof service>>["chat"]) =>
  ((await chat.rpc("tools/list")).json.result.tools as { name: string }[]).map((t) => t.name);

/** A journey made by the shipped corridor gateway alone, with no A5-T code. */
async function departByGateway(setup: StrictSetup) {
  const campaign = await openSetup(setup);
  const done = await commitConfirmedPcCorridorRelocation(
    bindTrustedConfirmedPcCorridorRelocationContext({
      campaign,
      choice: {
        pc_id: PC_ID,
        destination: { world_id: WORLD_ID, locus_id: NEW_LOCUS_ID },
        authored_under: { ...PLAYER_CHOICE_AUTHORITY },
      } as never,
      corridor_key: worldCorridorKey(WORLD_ID, LOCUS_ID, NEW_LOCUS_ID),
      publication: RELOCATION_MATERIAL,
    }),
    { operation: PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION },
  );
  await campaign.close();
  expect(done).toMatchObject({ ok: true, value: { status: "RELOCATION_COMMITTED" } });
}

describe("section 5, check 2", () => {
  it("chat offers a way to travel once gm-travel is listed", async () => {
    const r = await service(cloneSetup(earned));
    try {
      expect(await toolNames(r.chat)).toContain("go_to_known_place");
    } finally {
      await r.app.close();
    }
  });

  it("after a journey through the gateway, character status says the character has left", async () => {
    const setup = cloneSetup(earned);
    await departByGateway(setup);
    const r = await service(setup);
    try {
      const status = await r.chat.call("original_character_status");
      expect(status.data.character).toMatchObject({ state: "BOUND", left_starting_place: true });
    } finally {
      await r.app.close();
    }
  });
});
