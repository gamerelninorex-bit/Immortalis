// FORCE-1a — brief revision 2, §6 cases 9 and 10: what a muster costs, and that a campaign with no formation is byte-for-byte unchanged.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { CommitGroup, OwnerFact } from "@immortalis/contracts";
import { canonicalAdmission, type CampaignState, type CampaignStore } from "@immortalis/engine";
import { LEDGER_MAIN, POP_TP, advanceToRequest } from "@immortalis/testkit";
import { seededPopulationCampaign } from "../support/population.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";
import {
  claimOf,
  forcePublication,
  muster,
  ordinaryCampaign,
  owners,
  statementOf,
} from "../support/military.ts";

/** Every fact read an owner's rule makes while it judges one group, by key, and any walk over the whole state. */
function judged(state: CampaignState, group: CommitGroup) {
  const reads: string[] = [];
  let walks = 0;
  const facts = new Proxy(state.facts as Map<string, OwnerFact>, {
    get(target, name) {
      if (name === "get" || name === "has")
        return (key: string) => {
          reads.push(key);
          return target[name](key);
        };
      if (name === "size") return target.size;
      const member = Reflect.get(target, name) as unknown;
      if (typeof member !== "function") return member;
      return (...args: unknown[]) => {
        walks += 1;
        return (member as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  });
  const view = { ...state, facts };
  // the common fences derive their transient views once for each new state object, whoever writes; the store carries them forward
  canonicalAdmission.initializeView!(view, () => true);
  canonicalAdmission.check(group, view);
  reads.length = walks = 0;
  const started = performance.now();
  expect(canonicalAdmission.check(group, view)).toBeNull();
  return { reads, walks, ms: performance.now() - started };
}

/** The two groups of one muster, each with the exact state it was judged on. */
async function capture(store: CampaignStore, act: (s: CampaignStore) => Promise<unknown>) {
  const seen: { group: CommitGroup; state: CampaignState }[] = [];
  const commit = store.commit.bind(store);
  store.commit = (g) => {
    seen.push({ group: g as CommitGroup, state: store.canonicalState!() });
    return commit(g);
  };
  await act(store);
  store.commit = commit;
  return seen;
}

describe("case 9: the cost of a muster", () => {
  it("follows the units engaged at 10, 1,000 and 10,000, with no walk over the campaign", async () => {
    const perUnit: number[] = [];
    for (const size of [10, 1_000, 10_000]) {
      const { campaign, unitIds } = await ordinaryCampaign(tempDir(), size);
      const groups = await capture(campaign.store, (s) => must(muster(s, "company", unitIds)));
      const [claim, formation] = groups.map((g) => judged(g.state, g.group));
      const ofUnits = claim!.reads.filter((k) => /\bp-\d{6}\b/.test(k)).length;
      perUnit.push(ofUnits / size);
      // the rest of the claim, and the whole membership, are the same few reads whatever the size
      expect(claim!.reads.length - ofUnits, String(size)).toBeLessThan(40);
      expect(formation!.reads.length, String(size)).toBeLessThan(10);
      expect([claim!.walks, formation!.walks]).toEqual([0, 0]);
      console.log(
        `FORCE-1a cost: ${size} units: claim ${claim!.reads.length} reads ${claim!.ms.toFixed(1)} ms, membership ${formation!.reads.length} reads ${formation!.ms.toFixed(1)} ms`,
      );
      await campaign.close();
    }
    expect(perUnit).toEqual([3, 3, 3]);
  }, 240_000);

  it("unrelated formations add no read", async () => {
    const { campaign, unitIds } = await ordinaryCampaign(tempDir(), 200);
    const { store } = campaign;
    const probe = async (name: string, unit_ids: string[]) => {
      const groups = await capture(store, async (s) => {
        await must(muster(s, name, unit_ids));
        await must(
          owners(s).military.detach({
            ...forcePublication(`${name}-d`),
            from: name,
            formation: statementOf(`${name}-picket`),
            unit_ids: unit_ids.slice(0, 1),
          }),
        );
      });
      return groups.map((g) => judged(g.state, g.group));
    };
    const alone = await probe("first", unitIds.slice(0, 5));
    for (let i = 1; i < 30; i++)
      await must(muster(store, `other-${i}`, unitIds.slice(i * 5, i * 5 + 5)));
    const crowded = await probe("last", unitIds.slice(190, 195));
    for (const [i, c] of crowded.entries()) {
      expect(c.reads.some((k) => k.includes("other-"))).toBe(false);
      // the register now exists, so the claim also reads the register it advances; nothing else is added
      expect(c.reads.length - alone[i]!.reads.length).toBeLessThanOrEqual(i === 0 ? 4 : 0);
      expect(c.walks).toBe(alone[i]!.walks);
    }
  });
});

describe("case 10: a campaign with no formation", () => {
  // computed at the base commit f71debf66c0122add9d034ec6a168c0449b6d97f by the very same steps
  const BASE_JOURNAL_SHA256 = "ad5382ceae0c33600e6048532b4220d6a634de5a5d2abdcdfd1a1ec5995cfd78";
  it("writes the journal the base commit wrote, byte for byte", async () => {
    const dir = tempDir();
    const { campaign, coordinator } = await seededPopulationCampaign(dir);
    await must(coordinator.advance(advanceToRequest("tx-pop-1", POP_TP)));
    await campaign.close();
    const bytes = readFileSync(join(dir, "journal.jsonl"));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(BASE_JOURNAL_SHA256);
  });

  it("a refused muster leaves it so", async () => {
    const dir = tempDir();
    const { campaign } = await ordinaryCampaign(dir, 3);
    const before = readFileSync(join(dir, "journal.jsonl"), "utf8");
    const r = await owners(campaign.store).population.register({
      ...forcePublication("x"),
      claim: claimOf("company", ["nobody"], LEDGER_MAIN),
    });
    expect(r.ok).toBe(false);
    expect(readFileSync(join(dir, "journal.jsonl"), "utf8")).toBe(before);
  });
});
