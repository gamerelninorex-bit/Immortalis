// FORCE-1a — brief revision 2, §6 cases 9 and 10: what a muster costs, and that a campaign with no formation is byte-for-byte unchanged.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  militaryCaptureEventsKey,
  type CaptureEventRecord,
  type CommitGroup,
  type OwnerFact,
} from "@immortalis/contracts";
import {
  PopulationAdapter,
  canonicalAdmission,
  readFormation,
  type CampaignState,
  type CampaignStore,
} from "@immortalis/engine";
import {
  LEDGER_MAIN,
  PLACE_L,
  POP_TP,
  advanceToRequest,
  at,
  fixtureContract,
  ledgerInput,
  popPublication,
  unit as popUnit,
} from "@immortalis/testkit";
import {
  capture as takeCaptive,
  eventsOf,
  free,
  ruleCapture,
  withFact,
} from "../support/military-capture.ts";
import { advance, count, lose } from "../support/military-loss.ts";
import { fifthLockJournal, fourthLockJournal } from "../support/gather-others-1-journals.ts";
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

const CUSTODY = "world-state/person-custody/";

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
      const [claim, formation] = groups.map((g) => {
        const { reads, ...rest } = judged(g.state, g.group);
        const custody = reads.filter((k) => k.startsWith(CUSTODY));
        // FORCE-2b C5: each owner asks once of each person whether they are held; every bound below is on the rest, as it was before
        expect([custody.length, new Set(custody).size], String(size)).toEqual([size, size]);
        return { ...rest, reads: reads.filter((k) => !k.startsWith(CUSTODY)) };
      });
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

describe("FORCE-2a, §7 case 9: the cost of a loss, of what a recorded death refuses, and of a count", () => {
  it("follows the units engaged and the ledger's two records at 10, 1,000 and 10,000 recorded deaths", async () => {
    const said: string[] = [];
    const reads: Record<string, number[]> = {};
    for (const size of [10, 1_000, 10_000]) {
      const { campaign, unitIds } = await ordinaryCampaign(tempDir(), size + 10);
      const { store } = campaign;
      await must(muster(store, "company", unitIds.slice(0, size + 5)));
      const measure = async (name: string, engaged: number, act: () => Promise<unknown>) => {
        const [first] = await capture(store, () => must(act() as never));
        const j = judged(first!.state, first!.group);
        expect(j.walks, name).toBe(0);
        said.push(`${size} deaths, ${name}: ${j.reads.length} reads, ${j.ms.toFixed(1)} ms`);
        (reads[name] ??= []).push(Math.floor(j.reads.length / engaged));
      };
      await measure("recording them", size, () =>
        lose(store, "all", "company", unitIds.slice(0, size)),
      );
      await measure("one more death", 1, () => lose(store, "one", "company", [unitIds[size]!]));
      await measure("a claim of two living", 1, () =>
        owners(store).population.register({
          ...forcePublication("late"),
          claim: claimOf("late", unitIds.slice(size + 6, size + 8)),
        }),
      );
      await measure("registering the count", 1, () => count(store, "count", at(150)));
      const started = performance.now();
      await advance(store, "tx-count", at(150));
      said.push(
        `${size} deaths, running the count: ${(performance.now() - started).toFixed(0)} ms`,
      );
      expect(readFormation(store, "company")!.deaths.filter((d) => !d.counted)).toEqual([]);
      await campaign.close();
    }
    console.log(`FORCE-2a cost:\n${said.join("\n")}`);
    // the same whatever is recorded: only a loss's own people are read one by one
    for (const [name, [small, middle, large]] of Object.entries(reads)) {
      expect(large, name).toBe(middle);
      expect(small! - large!, name).toBeLessThan(3);
    }
  }, 240_000);

  it("D7: making a player character passes over every ledger once, two records each and, since FORCE-2b, that person's custody", async () => {
    const perLedger: number[] = [];
    const custody: number[] = [];
    for (const ledgers of [1, 5, 25]) {
      const { campaign } = await ordinaryCampaign(tempDir(), 3);
      for (let i = 1; i < ledgers; i++)
        await must(
          new PopulationAdapter(campaign.store).establishLedger({
            ...popPublication(500 + i),
            ledger: ledgerInput(`ledger-${i}`, [popUnit(`x-${i}`, PLACE_L, PLACE_L)]),
          }),
        );
      const [release] = await capture(campaign.store, () =>
        must(
          campaign.releasePlayerCharacter({
            ...forcePublication("pc"),
            contract: fixtureContract({ pc_id: "p-000000" }),
          }),
        ),
      );
      const j = judged(release!.state, release!.group);
      perLedger.push(
        j.reads.filter((k) => /commitments|military\/losses/.test(k)).length / ledgers,
      );
      custody.push(j.reads.filter((k) => k.startsWith(CUSTODY)).length / ledgers);
      console.log(
        `FORCE-2a cost: ${ledgers} ledgers: a release ${j.reads.length} reads, ${j.walks} walks, ${j.ms.toFixed(1)} ms`,
      );
      await campaign.close();
    }
    expect(perLedger).toEqual([2, 2, 2]);
    expect(custody).toEqual([1, 1, 1]);
  });
});

describe("FORCE-2b, §7 case 9: the cost of a capture, its custody, a release and what being held refuses", () => {
  it("follows the units engaged and the ledger's capture record at 10, 1,000 and 10,000 earlier events", async () => {
    const said: string[] = [];
    const reads: Record<string, number[]> = {};
    for (const size of [10, 1_000, 10_000]) {
      const { campaign, unitIds } = await ordinaryCampaign(tempDir(), 40);
      const { store } = campaign;
      await must(muster(store, "company", unitIds.slice(0, 30)));
      // FIXTURE: that many earlier events, none with custody, are laid over the state each group is judged on, not recorded one by one
      await must(ruleCapture(store, "early", "company", unitIds.slice(0, 1)));
      const [early] = eventsOf(store);
      const earlier = Array.from({ length: size }, (_, i) => ({ ...early!, event_id: `old-${i}` }));
      const crowded = (state: CampaignState, group: CommitGroup) => {
        const key = militaryCaptureEventsKey(LEDGER_MAIN);
        const record = state.facts.get(key)!.value as CaptureEventRecord;
        const laid = withFact(state, key, { ...record, events: [...earlier, ...record.events] });
        const writes = group.writes.map((w) => {
          if (w.key !== key) return w;
          const value = w.value as unknown as CaptureEventRecord;
          return { ...w, value: { ...value, events: [...earlier, ...value.events] } };
        });
        return judged(laid, { ...group, writes } as unknown as CommitGroup);
      };
      const measure = async (name: string, engaged: number, act: () => Promise<unknown>) => {
        const groups = await capture(store, () => must(act() as never));
        for (const [i, { state, group }] of groups.entries()) {
          const j = crowded(state, group);
          const step = groups.length > 1 ? `${name}, step ${i + 1}` : name;
          expect(j.walks, step).toBe(0);
          said.push(`${size} events, ${step}: ${j.reads.length} reads, ${j.ms.toFixed(1)} ms`);
          (reads[step] ??= []).push(j.reads.length / engaged);
        }
      };
      await measure("a capture of ten", 10, () =>
        takeCaptive(store, "ten", "company", unitIds.slice(10, 20)),
      );
      await measure("a capture of one", 1, () =>
        takeCaptive(store, "one", "company", unitIds.slice(20, 21)),
      );
      await measure("a release of ten", 10, () => free(store, "free", unitIds.slice(10, 20)));
      await measure("a claim of two who are free", 1, () =>
        owners(store).population.register({
          ...forcePublication("late"),
          claim: claimOf("late", unitIds.slice(32, 34)),
        }),
      );
      await campaign.close();
    }
    console.log(`FORCE-2b cost:\n${said.join("\n")}`);
    expect(Object.keys(reads)).toHaveLength(6);
    // the same reads however many events came before: only an act's own people are read one by one
    for (const [name, [small, middle, large]] of Object.entries(reads)) {
      expect([middle, large], name).toEqual([small, small]);
      expect(small, name).toBeLessThan(60);
    }
  }, 240_000);

  it("the formation read lists every event with one read of the record and one of each person it names", async () => {
    const { campaign, unitIds } = await ordinaryCampaign(tempDir(), 10);
    const { store } = campaign;
    await must(muster(store, "company", unitIds.slice(0, 5)));
    await must(takeCaptive(store, "ford", "company", unitIds.slice(0, 1)));
    const key = militaryCaptureEventsKey(LEDGER_MAIN);
    const fact = store.getFact(key)!;
    const [event] = eventsOf(store);
    for (const size of [10, 1_000, 10_000]) {
      const events = Array.from({ length: size }, (_, i) => ({ ...event!, event_id: `old-${i}` }));
      const laid = { ...fact, value: { ...(fact.value as CaptureEventRecord), events } };
      const reads: string[] = [];
      const getFact = (k: string) => {
        reads.push(k);
        return k === key ? laid : store.getFact(k);
      };
      const started = performance.now();
      expect(
        readFormation({ getFact } as Pick<CampaignStore, "getFact">, "company")!.captures,
      ).toHaveLength(size);
      console.log(
        `FORCE-2b cost: ${size} events listed in ${(performance.now() - started).toFixed(1)} ms`,
      );
      expect(reads.filter((k) => k === key)).toHaveLength(1);
      expect(reads.length - size).toBeLessThan(20);
    }
    await campaign.close();
  });
});

describe("case 10: a campaign with no formation", () => {
  // computed at the base commit f71debf66c0122add9d034ec6a168c0449b6d97f by the very same steps
  const journalSha256 = {
    base: "ad5382ceae0c33600e6048532b4220d6a634de5a5d2abdcdfd1a1ec5995cfd78",
    fourthLock: "c5c7e557a6c2536c1d280cbc9aa13b0aa4e5d18ca440dc0be927862c73911017",
    fifthLock: "b1bb591b306baf60f650f30bf2834feef289a9a8e8112cb01ba44ad286c5e9a9",
    sixthLock: "f79e72d1d6ce22a11a2dd2774f630a1b28615bc9d84d4b22d07b7f7654c23453",
  };
  it("writes the exact sixth-lock journal and reproduces the two previous byte sequences", async () => {
    const dir = tempDir();
    const { campaign, coordinator } = await seededPopulationCampaign(dir);
    await must(coordinator.advance(advanceToRequest("tx-pop-1", POP_TP)));
    await campaign.close();
    const bytes = readFileSync(join(dir, "journal.jsonl"));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(journalSha256.sixthLock);
    expect(createHash("sha256").update(fifthLockJournal(dir).bytes).digest("hex")).toBe(
      journalSha256.fifthLock,
    );
    expect(createHash("sha256").update(fourthLockJournal(dir).bytes).digest("hex")).toBe(
      journalSha256.fourthLock,
    );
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
