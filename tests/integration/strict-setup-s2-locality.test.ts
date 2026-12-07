import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CanonicalCampaign, nodeFs } from "@immortalis/engine";
import { LocalitySetupSchema, localitySetupId } from "@immortalis/operator";
import { pinFileName, writePin } from "../../packages/operator/src/locality-pin.ts";
import { StrictSetupSelectionStore } from "../../packages/operator/src/strict-setup-selection.ts";
import {
  LOCALITY_CAMPAIGN,
  establish,
  freshDirs,
  openOrdinary,
  setupDoc,
  writeSetup,
} from "../support/locality.ts";
import { must } from "../support/temporal.ts";

const selectionFor = (campaignDir: string) => ({
  store: new StrictSetupSelectionStore(campaignDir, randomBytes(32)),
  record: {
    format_version: 1 as const,
    campaign_id: LOCALITY_CAMPAIGN,
    setup_id: "a".repeat(64),
    route: "MS" as const,
    host_tuple_hash: "b".repeat(64),
  },
  slot: `${campaignDir}.operator/strict-setup-selection`,
});

describe("S2 R-7 ordinary locality create boundary", () => {
  it.each(["absent", "empty", "earlier retained identity"] as const)(
    "creates normally with an %s package and no selection",
    async (initialState) => {
      const dirs = freshDirs();
      const document = setupDoc();
      if (initialState === "empty") mkdirSync(dirs.campaignDir, { mode: 0o700 });
      if (initialState === "earlier retained identity") {
        mkdirSync(dirs.operatorDir, { mode: 0o700 });
        await must(
          writePin({
            dir: dirs.operatorDir,
            campaignId: LOCALITY_CAMPAIGN,
            operatorUid: process.getuid!(),
            setupId: localitySetupId(LOCALITY_CAMPAIGN, LocalitySetupSchema.parse(document)),
          }),
        );
      }
      const { result, terminal } = await establish(dirs, writeSetup(document));
      expect(result.status).toBe("LOCALITY_READY");
      expect(terminal.asked()).toBe(1);
      expect(existsSync(join(dirs.campaignDir, "manifest.json"))).toBe(true);
    },
  );

  it("resumes an existing ordinary package without another confirmation", async () => {
    const dirs = freshDirs();
    const file = writeSetup(setupDoc());
    expect((await establish(dirs, file)).result.status).toBe("LOCALITY_READY");
    const { result, terminal } = await establish(dirs, file, []);
    expect(result.status).toBe("LOCALITY_READY");
    expect(terminal.asked()).toBe(0);
  });

  it("retains the locality prefix operation on a package created after strict selection", async () => {
    const dirs = freshDirs();
    const { store, record } = selectionFor(dirs.campaignDir);
    expect(await store.create(record)).toBe("CREATED");
    await (
      await must(
        CanonicalCampaign.create(dirs.campaignDir, {
          campaignId: LOCALITY_CAMPAIGN,
        }),
      )
    ).close();
    expect((await establish(dirs, writeSetup(setupDoc()))).result.status).toBe("LOCALITY_READY");
  });

  it.each(["VALID", "CORRUPT", "CONFLICTING", "AMBIGUOUS"] as const)(
    "refuses %s selection before approval, setup pin, or package creation",
    async (state) => {
      const dirs = freshDirs();
      mkdirSync(dirs.campaignDir, { mode: 0o700 });
      const { store, record, slot } = selectionFor(dirs.campaignDir);
      expect(await store.create(record)).toBe("CREATED");
      const [file] = readdirSync(slot);
      if (state === "CORRUPT") writeFileSync(join(slot, file!), "malformed");
      if (state === "CONFLICTING") writeFileSync(join(slot, "extra.json"), "{}");
      if (state === "AMBIGUOUS") {
        renameSync(slot, `${slot}-retained`);
        writeFileSync(slot, "not a directory", { mode: 0o600 });
      }
      expect((await store.read(record)).state).toBe(state);
      const { result, terminal } = await establish(dirs, writeSetup(setupDoc()));
      expect(result.status).toBe("SESSION_UNAVAILABLE");
      expect(terminal.asked()).toBe(0);
      expect(existsSync(join(dirs.operatorDir, pinFileName(LOCALITY_CAMPAIGN)))).toBe(false);
      expect(readdirSync(dirs.campaignDir)).toEqual([]);
      expect((await store.read(record)).state).toBe(state);
    },
  );

  it("refuses before the first stage if selection appeared during ordinary package creation", async () => {
    const dirs = freshDirs();
    const { store, record } = selectionFor(dirs.campaignDir);
    const { result } = await establish(dirs, writeSetup(setupDoc()), ["confirm"], {
      campaignFs: {
        ...nodeFs,
        async mkdirp(dir) {
          await nodeFs.mkdirp(dir);
          if (dir === dirs.campaignDir) expect(await store.create(record)).toBe("CREATED");
        },
      },
    });
    expect((await store.read(record)).state).toBe("VALID");
    expect(result.status).toBe("SESSION_UNAVAILABLE");
    const campaign = await openOrdinary(dirs.campaignDir);
    try {
      expect(campaign.store.head().revision).toBe(0);
      expect(campaign.store.listFacts()).toEqual([]);
    } finally {
      await campaign.close();
    }
  });
});
