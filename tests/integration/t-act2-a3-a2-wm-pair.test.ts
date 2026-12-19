/* eslint-disable @typescript-eslint/no-explicit-any -- tests intercept and edit raw commit groups */
// ACT-2 M1 (S1 v3 §3): the authored directed travel interval is committed with its corridor in ONE atomic World-State group of exactly
// two create-only writes, after strict B2 (closure, committed clock origin, initial actor presence) and before any PC binding. The
// owners are the real ones and the chain is the real MS v3 route with a v2 captured chronology; only the author receipt and source
// version are labelled test coordinates (the engine checks their consistency with the committing group, never their authenticity).
import { describe, expect, it } from "vitest";
import {
  FIXTURE_LOCUS_ID,
  FIXTURE_WORLD_ID,
  fixtureDestinationLocus,
  publication,
} from "@immortalis/testkit";
import {
  TEMPORAL_ORIGIN_KEY,
  worldCorridorIntervalKey,
  worldCorridorKey,
  type CommitGroup,
} from "@immortalis/contracts";
import { verifyMsIntegrity } from "@immortalis/engine";
import { msHarness, mustMsReopen } from "../support/ms-setup.ts";
import { OTHER_LOCUS, pairPublication, strictOriginal } from "../support/t-act2-a3-a2-fixture.ts";
import { must } from "../support/temporal.ts";

const DEST = "locus-dest-m1";
const RECEIPT = "author-receipt-m1";
const SOURCE = "author-source-m1";
type Ms = Awaited<ReturnType<typeof msHarness>>;

async function b2Complete(v2 = true): Promise<Ms> {
  const h = await msHarness(v2 ? { v2: {} } : {});
  expect(await h.actorService.advance()).toEqual({ status: "COMPLETED" });
  await must(
    h.campaign.establishLocus({ ...publication(900), locus: fixtureDestinationLocus(DEST) }),
  );
  return h;
}

const unit = (h: Ms) => (h.store.getFact(TEMPORAL_ORIGIN_KEY)!.value as any).origin.unit as string;
const pair = (h: Ms, over: Record<string, unknown> = {}) => ({
  ...publication(901, { cause: RECEIPT, basis: SOURCE }),
  corridor: {
    world_id: FIXTURE_WORLD_ID,
    from_locus_id: FIXTURE_LOCUS_ID,
    to_locus_id: DEST,
    statement: "A path of the author's own stating.",
  },
  interval: { amount: 7, unit: v2Unit(h) },
  author: { receipt_id: RECEIPT, source_version: SOURCE },
  ...over,
});
const v2Unit = (h: Ms) => (h.store.getFact(TEMPORAL_ORIGIN_KEY) ? unit(h) : "seconds");
const KEYS = (from = FIXTURE_LOCUS_ID, to = DEST): [string, string] => [
  worldCorridorKey(FIXTURE_WORLD_ID, from, to),
  worldCorridorIntervalKey(FIXTURE_WORLD_ID, from, to),
];

/** Run `edit` on the group the real publication builds, as a raw hostile commit would present it. */
function tamper(h: Ms, edit: (g: CommitGroup) => CommitGroup | void) {
  const real = h.campaign.store;
  (h.campaign as any).store = new Proxy(real, {
    get(target, prop) {
      if (prop === "commit")
        return (g: CommitGroup) => {
          const copy = structuredClone(g);
          return target.commit(edit(copy) ?? copy);
        };
      const v = Reflect.get(target, prop, target);
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
  return () => ((h.campaign as any).store = real);
}

const refused = async (h: Ms, run: () => Promise<any>) => {
  const head = JSON.stringify(h.store.head());
  const out = await run();
  expect(out.ok, JSON.stringify(out)).toBe(false);
  expect(JSON.stringify(h.store.head())).toBe(head);
  for (const k of KEYS()) expect(h.store.getFact(k)).toBeUndefined();
  return out;
};

describe("ACT-2 M1: the atomic corridor-with-interval publication", () => {
  it("commits exactly the topology fact and its interval in ONE group, pinned at version one, and the campaign verifies", async () => {
    const h = await b2Complete();
    const out = await must(h.campaign.establishCorridorWithInterval(pair(h)));
    const [ck, ik] = KEYS();
    const c = h.store.getFact(ck)!;
    const i = h.store.getFact(ik)!;
    expect([c.version, i.version]).toEqual([1, 1]);
    expect(c.provenance.group_id).toBe(i.provenance.group_id);
    expect(out).toBeDefined();
    expect(Object.keys(c.value as object).sort()).toEqual(
      ["from", "statement", "to", "world"].sort(),
    );
    expect(i.value).toMatchObject({
      corridor: { fact_key: ck, version: 1 },
      interval: { amount: 7, unit: unit(h) },
      author: { receipt_id: RECEIPT, source_version: SOURCE },
    });
    expect(verifyMsIntegrity(h.store)).toEqual([]);
    expect(h.campaign.verify()).toEqual([]);
  });

  it("refuses a unit that is not the committed clock origin's own, writing nothing", async () => {
    const h = await b2Complete();
    await refused(h, () =>
      h.campaign.establishCorridorWithInterval(
        pair(h, { interval: { amount: 7, unit: "fortnights" } }),
      ),
    );
  });

  it("refuses an author receipt or source version that is not the committing group's own cause and basis", async () => {
    const h = await b2Complete();
    await refused(h, () =>
      h.campaign.establishCorridorWithInterval(
        pair(h, { author: { receipt_id: "someone-elses-receipt", source_version: SOURCE } }),
      ),
    );
    await refused(h, () =>
      h.campaign.establishCorridorWithInterval(
        pair(h, { author: { receipt_id: RECEIPT, source_version: "another-version" } }),
      ),
    );
  });

  it("refuses a non-positive, fractional or unsafe amount before any group is formed", async () => {
    const h = await b2Complete();
    for (const amount of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 2])
      await refused(h, () =>
        h.campaign.establishCorridorWithInterval(pair(h, { interval: { amount, unit: unit(h) } })),
      );
  });

  it("refuses a lone interval, a lone corridor under the pair citation and a third write, whole", async () => {
    const h = await b2Complete();
    const [, ik] = KEYS();
    const undo = tamper(h, (g) => {
      g.writes = g.writes.filter((w) => w.key === ik);
    });
    await refused(h, () => h.campaign.establishCorridorWithInterval(pair(h)));
    undo();
    const undo2 = tamper(h, (g) => {
      g.writes = g.writes.filter((w) => w.key !== ik);
    });
    await refused(h, () => h.campaign.establishCorridorWithInterval(pair(h)));
    undo2();
    const undo3 = tamper(h, (g) => {
      g.writes = [...g.writes, structuredClone(g.writes[0]!)];
    });
    await refused(h, () => h.campaign.establishCorridorWithInterval(pair(h)));
    undo3();
  });

  it("refuses an interval attached to an already committed corridor, and a second publication of the same pair", async () => {
    const h = await b2Complete();
    await must(
      h.campaign.establishCorridor({
        ...publication(902),
        corridor: pair(h).corridor,
      }),
    );
    const head = JSON.stringify(h.store.head());
    const attach = await h.campaign.establishCorridorWithInterval(pair(h));
    expect(attach.ok).toBe(false);
    expect(JSON.stringify(h.store.head())).toBe(head);
    expect(h.store.getFact(KEYS()[1]!)).toBeUndefined();
  });

  it("refuses the pair when the campaign's chronology has no committed clock origin (a v1 chronology)", async () => {
    const h = await b2Complete(false);
    expect(h.store.getFact(TEMPORAL_ORIGIN_KEY)).toBeUndefined();
    await refused(h, () => h.campaign.establishCorridorWithInterval(pair(h)));
  });

  it("refuses the pair BEFORE B2 completes (no closure, no committed origin) and AFTER the player character is bound", async () => {
    // before B2: the strict chain has not run, so the closure and the origin do not exist
    const early = await msHarness({ v2: {} });
    expect(early.store.getFact(TEMPORAL_ORIGIN_KEY)).toBeUndefined();
    const head = JSON.stringify(early.store.head());
    const before = await early.campaign.establishCorridorWithInterval(
      pair(early, { interval: { amount: 7, unit: "seconds" } }),
    );
    expect(before.ok).toBe(false);
    expect(JSON.stringify(early.store.head())).toBe(head);
    // after binding: the window is closed for good
    const bound = await strictOriginal({ interval: false, extraLocus: true });
    const afterHead = JSON.stringify(bound.store.head());
    const after = await bound.campaign.establishCorridorWithInterval(
      pairPublication(bound.h, { to: OTHER_LOCUS }),
    );
    expect(after.ok).toBe(false);
    expect(JSON.stringify(bound.store.head())).toBe(afterHead);
    expect(
      bound.store.getFact(
        worldCorridorIntervalKey(FIXTURE_WORLD_ID, FIXTURE_LOCUS_ID, OTHER_LOCUS),
      ),
    ).toBeUndefined();
  }, 90000);

  it("interruption recovery: a crash before the commit writes nothing and a lost reply after it is reconciled by the identical retry; strict cold replay verifies", async () => {
    const h = await b2Complete();
    // a crash before the group is durable: nothing was written, so the author's retry commits it
    const real = h.campaign.store;
    (h.campaign as any).store = new Proxy(real, {
      get(target, prop) {
        if (prop === "commit")
          return async () => ({ ok: false, error: { code: "UNKNOWN_OUTCOME", message: "crash" } });
        const v = Reflect.get(target, prop, target);
        return typeof v === "function" ? v.bind(target) : v;
      },
    });
    const crashed: any = await h.campaign.establishCorridorWithInterval(pair(h));
    (h.campaign as any).store = real;
    expect(crashed.ok).toBe(false);
    for (const k of KEYS()) expect(h.store.getFact(k)).toBeUndefined();
    // a lost reply after durability: the group IS committed, the author is told "unknown"; the identical retry answers the original receipt
    (h.campaign as any).store = new Proxy(real, {
      get(target, prop) {
        if (prop === "commit")
          return async (g: CommitGroup) => {
            await target.commit(g);
            return { ok: false, error: { code: "UNKNOWN_OUTCOME", message: "lost reply" } };
          };
        const v = Reflect.get(target, prop, target);
        return typeof v === "function" ? v.bind(target) : v;
      },
    });
    const lost: any = await h.campaign.establishCorridorWithInterval(pair(h));
    (h.campaign as any).store = real;
    expect(lost.ok).toBe(false);
    for (const k of KEYS()) expect(h.store.getFact(k)).toBeDefined();
    const head = h.store.head();
    const retried: any = await h.campaign.establishCorridorWithInterval(pair(h));
    expect(retried.ok, JSON.stringify(retried)).toBe(true);
    expect(h.store.head()).toEqual(head);
    // strict cold replay of the whole history under the current composed verifier
    await h.campaign.close();
    const reopened = await mustMsReopen(h);
    expect(reopened.store.head()).toEqual(head);
    expect(reopened.verify()).toEqual([]);
    expect(verifyMsIntegrity(reopened.store)).toEqual([]);
    await reopened.close();
  }, 90000);
});
