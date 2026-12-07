import { TEMPORAL_STATE_KEY } from "@immortalis/contracts";
import { CanonicalCampaign } from "@immortalis/engine";
import { fixtureLocus, publication } from "@immortalis/testkit";
import { expect, it, vi } from "vitest";
import { readCharacter } from "../../apps/phone/src/character-evidence.ts";
import { SHORT, offer, place, ready, referee } from "../support/chat-character.ts";
import { follow, reader, type Slot } from "../support/chat-setting.ts";
import { countReplays } from "../support/policy-transition.ts";
import { must } from "../support/temporal.ts";
import {
  openingCharacter,
  openingSetting,
  openingSettled,
  reviewProposal,
  supportedOpening,
} from "../support/two-review-opening.ts";

// Identical T1 workload at the dispatch base, reviewed S1 and repaired S1. Growth uses real owner
// commits in the setting's own world before the measured call, without changing the target locus.
async function prepareHistory(s: Slot, growth: number): Promise<number> {
  const character = await readCharacter(s.config);
  if (character.kind !== "NONE" && character.kind !== "RELEASED_UNBOUND")
    throw new Error(`the opening fixture is not ready: ${character.kind}`);
  const c = await must(CanonicalCampaign.open(s.campaignDir));
  try {
    for (let i = 0; i < growth; i++) {
      await must(
        c.establishLocus({
          ...publication(i + 1),
          locus: fixtureLocus({
            locus_id: `s1-measured-locus-${i}`,
            world: {
              fact_key: `world/${character.world_id}/profile`,
              entity_id: character.world_id,
            },
          }),
        }),
      );
    }
    return c.store.head().revision;
  } finally {
    await c.close();
  }
}

async function measure(dir: string, action: () => Promise<void>) {
  const open = vi.spyOn(CanonicalCampaign, "open");
  try {
    const start = performance.now();
    const { entries, cores } = await countReplays(action);
    const calls = open.mock.calls.filter(([path]) => path === dir);
    const opens = calls.length;
    expect(opens).toBeGreaterThan(0);
    expect(cores).toBeGreaterThan(0);
    const builds = new Map<string, number>();
    for (const [, options] of calls) {
      const name = options?.buildId ?? "default";
      builds.set(name, (builds.get(name) ?? 0) + 1);
    }
    return {
      opens,
      replays: entries,
      cores,
      ms: Math.round(performance.now() - start),
      builds: Object.fromEntries(builds),
    };
  } finally {
    open.mockRestore();
  }
}

it.each([0, 32])(
  "measures ordinary explicit PLACE and retained resume with %i added commits",
  async (growth) => {
    for (const entry of ["explicit PLACE", "retained resume"] as const) {
      const phone = await ready();
      const { s } = phone;
      const host = referee(s);
      try {
        expect((await offer(phone.chat)).finished.data.result.status).toBe(
          "CHARACTER_RELEASED_UNBOUND",
        );
        if (entry === "retained resume") {
          const interrupted = vi
            .spyOn(CanonicalCampaign.prototype, "bindPlayerCharacter")
            .mockRejectedValueOnce(new Error("synthetic interruption before binding"));
          try {
            expect((await place(phone.chat)).finished.data.result.status).toBe(
              "CHARACTER_OUTCOME_UNKNOWN",
            );
          } finally {
            interrupted.mockRestore();
          }
          expect((await phone.chat.call("original_character_status")).data.character.state).toBe(
            "RELEASED_UNBOUND",
          );
        }
        const revision = await prepareHistory(s, growth);
        const counted = await measure(s.campaignDir, async () => {
          if (entry === "explicit PLACE") {
            expect((await place(phone.chat)).finished.data.result.status).toBe("CHARACTER_BOUND");
          } else {
            const launched = await phone.chat.call("resume_original_character");
            expect(launched.isError).toBe(false);
            expect((await follow(phone.chat, reader, 20)).data.result.status).toBe(
              "CHARACTER_BOUND",
            );
          }
        });
        console.log("S1 opening cost", JSON.stringify({ entry, growth, revision, ...counted }));
      } finally {
        await host.stop();
        await phone.app.close();
      }
    }
  },
);

it.each([0, 32])(
  "measures grouped opening through chronology with %i added commits",
  async (growth) => {
    const phone = await supportedOpening(SHORT);
    const { s, chat, j } = phone;
    try {
      expect(
        (await reviewProposal(chat, j, "propose_original_setting", openingSetting())).isError,
      ).toBe(false);
      const revision = await prepareHistory(s, growth);
      const counted = await measure(s.campaignDir, async () => {
        expect(
          (await reviewProposal(chat, j, "propose_original_character", openingCharacter())).isError,
        ).toBe(false);
        expect(await openingSettled(chat, j)).toMatchObject({ state: "PREPARED" });
      });
      const c = await must(CanonicalCampaign.open(s.campaignDir));
      try {
        expect(c.store.getFact(TEMPORAL_STATE_KEY)).toBeDefined();
      } finally {
        await c.close();
      }
      console.log(
        "S1 opening cost",
        JSON.stringify({ entry: "grouped", growth, revision, ...counted }),
      );
    } finally {
      await phone.stop();
    }
  },
);
