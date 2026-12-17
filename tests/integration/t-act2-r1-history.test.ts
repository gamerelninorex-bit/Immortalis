// T-ACT2-R1 history evidence: the derived custody record is published as a constant-size projection in every successor journal entry,
// re-derived by every open, carried by no one's say-so, and cleared by the matching lawful seal. These drive the real owners and the
// real gateway on the late-sunset rig (the effect is durably committed, the original seal is not).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  TEMPORAL_STATE_KEY,
  temporalTransactionKey,
  gipInstrumentKey,
  type CommitGroup,
} from "@immortalis/contracts";
import { CanonicalCampaign } from "@immortalis/engine";
import { ACTOR_FIXTURE_EXTENSION, INSTRUMENT_A } from "@immortalis/testkit";
import { SUNSET_AT, SUNSET_LATER, at } from "../support/gip-sunset.ts";
import { reopenMovement, type PcMoveSeeded } from "../support/pc-movement.ts";
import {
  PC_TARGET_COMMITTED,
  PC_TARGET_TX,
  PC_TARGET_UNKNOWN,
  advancePcTarget,
  stationarySunsetPcCampaign,
  trustedPcTarget,
} from "../support/pc-target-advance.ts";
import { crashWhen } from "../support/protocol-advance.ts";
import { tempDir } from "../support/tmp.ts";
import { journalOf, manifestOf } from "./b2-support.ts";

const instrumentKey = gipInstrumentKey(INSTRUMENT_A);
const writes = (key: string) => (group: CommitGroup) =>
  group.writes.some((write) => write.key === key);
const opened = new Set<PcMoveSeeded>();
const track = (s: PcMoveSeeded) => {
  opened.add(s);
  return s;
};
afterEach(async () => {
  for (const s of opened) await s.campaign.close();
  opened.clear();
});

/** The GIP effect is committed at clock 100 / version 1 and the original seal is not: custody of that version stands. */
async function effectFirst(dir: string) {
  const s = track(await stationarySunsetPcCampaign(SUNSET_AT, "registered", dir));
  const restore = crashWhen(s, writes(temporalTransactionKey(PC_TARGET_TX)));
  try {
    expect(await advancePcTarget(trustedPcTarget(s))).toEqual(PC_TARGET_UNKNOWN);
  } finally {
    restore();
  }
  return s;
}
async function reopen(s: PcMoveSeeded, dir: string) {
  await s.campaign.close();
  opened.delete(s);
  return track(await reopenMovement(dir));
}

describe("T-ACT2-R1 history: what every entry publishes", () => {
  it("publishes null in every entry but the ones the custody stands across, and a constant-size record in those", async () => {
    const dir = tempDir();
    const s = await effectFirst(dir);
    const held = s.campaign.store.temporalCustody();
    await s.campaign.close();
    opened.delete(s);

    const entries = journalOf(dir);
    // a successor package carries the policy in its genesis and the projection in EVERY entry
    expect(manifestOf(dir).custody_policy).toBe("T-ACT2-R1-CUSTODY-V1");
    expect(entries.every((e) => e.temporal_custody !== undefined)).toBe(true);
    const standing = entries.filter((e) => e.temporal_custody !== null);
    expect(standing.length).toBeGreaterThanOrEqual(1);
    // custody opens with the first owned effect (the instrument's stage) and is still standing at the head: the tail of the journal
    expect(entries.at(-1)!.temporal_custody).toEqual(held);
    expect(held).toMatchObject({ transaction_id: PC_TARGET_TX, count: 1 });
    expect(held!.first).toEqual(held!.latest);
    const firstStanding = entries.findIndex((e) => e.temporal_custody !== null);
    expect(entries.slice(firstStanding).every((e) => e.temporal_custody !== null)).toBe(true);
    expect(entries.slice(0, firstStanding).every((e) => e.temporal_custody === null)).toBe(true);
    // the first standing entry is exactly the owner's stage write
    expect(entries[firstStanding]!.group.writes.map((w) => w.key)).toContain(instrumentKey);
    // constant size: bounded, and independent of everything the campaign holds
    const projectionBytes = Buffer.byteLength(JSON.stringify(held));
    expect(projectionBytes).toBeLessThan(1500);
    const emptyBytes = Buffer.byteLength(`,"temporal_custody":null`);
    console.info(
      JSON.stringify({
        witness: "r1 history bytes",
        entries: entries.length,
        standing: standing.length,
        projection_bytes: projectionBytes,
        empty_entry_added_bytes: emptyBytes,
      }),
    );
  });

  it("clears the record exactly when the matching lawful seal commits, and publishes null again", async () => {
    const dir = tempDir();
    const s = await effectFirst(dir);
    expect(s.campaign.store.temporalCustody()).not.toBeNull();
    const reopened = await reopen(s, dir);
    expect(await advancePcTarget(trustedPcTarget(reopened))).toEqual(PC_TARGET_COMMITTED);
    expect(reopened.campaign.store.temporalCustody()).toBeNull();
    const dirEntries = await (async () => {
      await reopened.campaign.close();
      opened.delete(reopened);
      return journalOf(dir);
    })();
    const last = dirEntries.at(-1)!;
    expect(last.temporal_custody).toBeNull();
    expect(last.group.writes.some((w) => w.key === temporalTransactionKey(PC_TARGET_TX))).toBe(
      true,
    );
    expect(last.group.writes.some((w) => w.key === TEMPORAL_STATE_KEY)).toBe(true);
  });
});

describe("T-ACT2-R1 history: what every open re-derives", () => {
  it("re-derives the identical record on a cold reopen and by strict replay, writing nothing", async () => {
    const dir = tempDir();
    const s = await effectFirst(dir);
    const held = s.campaign.store.temporalCustody();
    const head = s.campaign.store.head();
    const reopened = await reopen(s, dir);
    expect(reopened.campaign.store.temporalCustody()).toEqual(held);
    expect(reopened.campaign.store.head()).toEqual(head);
    expect(reopened.campaign.verify()).toEqual([]);
    expect(reopened.campaign.store.head()).toEqual(head);
    // and a second cold reopen answers the same
    const again = await reopen(reopened, dir);
    expect(again.campaign.store.temporalCustody()).toEqual(held);
  });

  it("refuses a package whose recorded projection is altered, nulled or stripped, with the loader's own reason, instead of trusting it", async () => {
    const dir = tempDir();
    const s = await effectFirst(dir);
    const held = s.campaign.store.temporalCustody();
    await s.campaign.close();
    opened.delete(s);
    const journal = join(dir, "journal.jsonl");
    const original = readFileSync(journal, "utf8");
    const lines = original.split("\n").filter(Boolean);
    const lastIndex = lines.length - 1;
    expect(JSON.parse(lines[lastIndex]!).temporal_custody).not.toBeNull();
    // `temporal_custody` is the last key of the canonically sorted entry line; every edit keeps the file's byte length so the refusal
    // is the custody evidence's own and not a shortened or grown journal
    const PROJECTION = /,"temporal_custody":.*(?=\}$)/;
    const blank = (text: string, replacement: string) =>
      replacement + " ".repeat(text.length - replacement.length);
    const edits: Record<string, (line: string) => string> = {
      count: (l) => l.replace(/"count":1/, '"count":2'),
      stripped: (l) => l.replace(PROJECTION, (m) => blank(m, "")),
      nulled: (l) => l.replace(PROJECTION, (m) => blank(m, ',"temporal_custody":null')),
    };
    const attempt = async (edit: (line: string) => string) => {
      const edited = edit(lines[lastIndex]!);
      expect(edited.length).toBe(lines[lastIndex]!.length);
      expect(edited).not.toBe(lines[lastIndex]);
      writeFileSync(journal, [...lines.slice(0, lastIndex), edited].join("\n") + "\n");
      try {
        const r = await CanonicalCampaign.open(dir, {
          buildId: "r1-history",
          extension: ACTOR_FIXTURE_EXTENSION,
        });
        if (r.ok) {
          await r.value.close();
          return { opened: true };
        }
        return { opened: false, code: r.error.code, message: r.error.message };
      } finally {
        writeFileSync(journal, original);
      }
    };
    const refused = {
      opened: false,
      code: "REPLAY_MISMATCH",
      message: "entry hash does not match content",
    };
    expect(await attempt(edits.count!)).toEqual(refused);
    expect(await attempt(edits.stripped!)).toEqual(refused);
    expect(await attempt(edits.nulled!)).toEqual(refused);
    // control: the untouched journal still opens and answers the same record
    const control = track(await reopenMovement(dir));
    expect(control.campaign.store.temporalCustody()).toEqual(held);
  });
});

describe("T-ACT2-R1 history: failure and loss around the append", () => {
  it("a failure before the durable append publishes and holds nothing", async () => {
    const dir = tempDir();
    const s = track(await stationarySunsetPcCampaign(SUNSET_AT, "registered", dir));
    const restore = crashWhen(s, writes(instrumentKey));
    try {
      expect(await advancePcTarget(trustedPcTarget(s))).toEqual(PC_TARGET_UNKNOWN);
    } finally {
      restore();
    }
    // the bare opening is committed; no owned effect is, so no custody stands in the live record or the journal
    expect(s.campaign.store.temporalCustody()).toBeNull();
    const reopened = await reopen(s, dir);
    expect(reopened.campaign.store.temporalCustody()).toBeNull();
    expect(journalOf(dir).every((e) => e.temporal_custody === null)).toBe(true);
  });

  it("a committed append whose reply is lost is found by identity: the record stands, and the original retry seals once", async () => {
    const dir = tempDir();
    const s = track(await stationarySunsetPcCampaign(SUNSET_AT, "registered", dir));
    const real = s.campaign.store;
    let lost = false;
    (s.campaign as { store: unknown }).store = new Proxy(real, {
      get(target, prop) {
        if (prop === "commit")
          return async (g: CommitGroup) => {
            const committed = await target.commit(g);
            if (!lost && writes(instrumentKey)(g)) {
              lost = true;
              return {
                ok: false,
                error: {
                  code: "UNKNOWN_OUTCOME",
                  message: "simulated lost reply after the append",
                },
              } as never;
            }
            return committed;
          };
        const v = Reflect.get(target, prop, target);
        return typeof v === "function" ? v.bind(target) : v;
      },
    });
    expect(await advancePcTarget(trustedPcTarget(s))).toEqual(PC_TARGET_UNKNOWN);
    expect(lost).toBe(true);
    (s.campaign as { store: unknown }).store = real;
    expect(real.temporalCustody()).toMatchObject({ transaction_id: PC_TARGET_TX, count: 1 });
    const reopened = await reopen(s, dir);
    expect(reopened.campaign.store.temporalCustody()).toMatchObject({
      transaction_id: PC_TARGET_TX,
    });
    expect(await advancePcTarget(trustedPcTarget(reopened))).toEqual(PC_TARGET_COMMITTED);
    expect(reopened.campaign.store.temporalCustody()).toBeNull();
    expect(reopened.coordinator.state()!.value.canonical_time).toEqual(SUNSET_LATER);
    // exactly one effect and one seal: the exact replay writes nothing
    const head = reopened.campaign.store.head();
    expect(await advancePcTarget(trustedPcTarget(reopened))).toEqual(PC_TARGET_COMMITTED);
    expect(reopened.campaign.store.head()).toEqual(head);
    expect(at(0)).toBeDefined();
  });
});
