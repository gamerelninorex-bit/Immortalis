import { ARRIVE_LOOK_1_CHECKPOINT_SUFFIX } from "../support/arrive-look-1-scoped-deltas.ts";
/* eslint-disable @typescript-eslint/no-explicit-any -- witnesses edit recorded groups to present forged history */
// ACT-2 V1 history witnesses WV: the one combined historical verifier. The RECORDED history identity is unchanged; only the checkpoint
// identity carries the V1 segment, at the one common point. V1 never switches on a persisted checkpoint marker: it rejudges each recorded
// group by its OWN citation, owner and the ACTUAL incremental prestate, so a stale predecessor marker cannot turn a new-law check off and a
// forged predecessor citation cannot make an original journey lawful. Mechanism only; no live-play or release acceptance is claimed.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  canonicalJson,
  PLAYER_CHOICE_AUTHORITY,
  PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION,
  REFEREE_AUTHORITY,
  logisticsCommitmentKey,
  pcMovementCommitmentKey,
  type CommitGroup,
  type OwnerFact,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  RefereeAdjudicationAdapter,
  TemporalCoordinator,
  canonicalAdmission,
  legacyContractAdmission,
  sha256Canonical,
  type CampaignState,
} from "@immortalis/engine";
import {
  bindTrustedConfirmedPcCorridorRelocationContext,
  commitConfirmedPcCorridorRelocation,
} from "@immortalis/protocol";
import { FIXTURE_WORLD_ID, fixtureDestinationLocus, prodAdvanceRequest } from "@immortalis/testkit";
import { copyPackage, manifestOf } from "./b2-support.ts";
import { attributingFs } from "../support/wait-4b2e-reopen-instrument.ts";
import { movementProviders } from "../support/pc-movement.ts";
import { observationAnswer } from "../support/observation.ts";
import { mustMsReopen } from "../support/ms-setup.ts";
import { must } from "../support/temporal.ts";
import { RELOCATION_MATERIAL } from "../support/protocol-relocation.ts";
import {
  DEST_LOCUS,
  PAIR_KEY,
  PC_ID,
  open,
  strictOriginal,
  type StrictOriginal,
} from "../support/t-act2-a3-a2-fixture.ts";
import { E_OWNER_V2_CHECKPOINT_SEGMENT } from "../support/e-o2-scoped-deltas.ts";
import { FORCE_1A_CHECKPOINT_SEGMENT } from "../support/force-1a-scoped-deltas.ts";
import { FORCE_2A_CHECKPOINT_SEGMENT } from "../support/force-2a-scoped-deltas.ts";
import { FORCE_2B_CHECKPOINT_SEGMENT } from "../support/force-2b-scoped-deltas.ts";
import { FORCE_2C_CHECKPOINT_SEGMENT } from "../support/force-2c-scoped-deltas.ts";
import { OFFICE_1_CHECKPOINT_SEGMENT } from "../support/office-1-scoped-deltas.ts";
import { OFFICE_2A_CHECKPOINT_SEGMENT } from "../support/office-2a-scoped-deltas.ts";

const W = FIXTURE_WORLD_ID;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const V1 = "+T-ACT2-A3-D1-A2-B1-HISTORY-V1";
const OCCUPANCY = "+P5-S2-INERT-OCCUPANCY-V1";
/** The checkpoint identity as this slice left it: FORCE-1a, the V2 landing, FORCE-2a and FORCE-2b each append exactly one segment of their own, in that order, and change nothing else in it. */
const beforeForce = (a: { readonly checkpointVerifierId?: string }): string => {
  const parts = a.checkpointVerifierId!.split(
    FORCE_1A_CHECKPOINT_SEGMENT +
      E_OWNER_V2_CHECKPOINT_SEGMENT +
      FORCE_2A_CHECKPOINT_SEGMENT +
      FORCE_2B_CHECKPOINT_SEGMENT +
      OFFICE_1_CHECKPOINT_SEGMENT +
      FORCE_2C_CHECKPOINT_SEGMENT +
      OFFICE_2A_CHECKPOINT_SEGMENT +
      ARRIVE_LOOK_1_CHECKPOINT_SUFFIX,
  );
  expect(parts).toHaveLength(2);
  return parts.join("");
};

const relocate = (s: Pick<StrictOriginal, "campaign">) =>
  commitConfirmedPcCorridorRelocation(
    bindTrustedConfirmedPcCorridorRelocationContext({
      campaign: s.campaign,
      choice: {
        pc_id: PC_ID,
        destination: { world_id: W, locus_id: DEST_LOCUS },
        authored_under: { ...PLAYER_CHOICE_AUTHORITY },
      } as never,
      corridor_key: PAIR_KEY,
      delivery_at: undefined as never,
      publication: RELOCATION_MATERIAL as never,
    }),
    { operation: PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION },
  );

describe("WV1: the identities — recorded history byte-identical, the V1 segment at the one common point, every variant distinct", () => {
  it("the fixture MS composition, the production composition and the legacy composition carry exactly the predicted strings", async () => {
    const s = await strictOriginal({ bind: false });
    const fixture = s.h.admission;
    // the RECORDED history identity is untouched (its digest is the predecessor's)
    expect(sha(fixture.historyVerificationId!)).toBe(
      "4e38842bef27c49fe8c96fc9a4f73aff76909cde04467b6c37953311e811f778",
    );
    expect(sha(beforeForce(fixture))).toBe(
      "c61995060fda5d1d8f9a3a2cb9cc340f7d317674ed364e52ff062f3ff14c77ad",
    );
    // the segment is the checkpoint identity's, after the P5 S2 occupancy segment and before every P5/civic/relay suffix
    expect(
      fixture.checkpointVerifierId!.endsWith(
        OCCUPANCY +
          V1 +
          FORCE_1A_CHECKPOINT_SEGMENT +
          E_OWNER_V2_CHECKPOINT_SEGMENT +
          FORCE_2A_CHECKPOINT_SEGMENT +
          FORCE_2B_CHECKPOINT_SEGMENT +
          OFFICE_1_CHECKPOINT_SEGMENT +
          FORCE_2C_CHECKPOINT_SEGMENT +
          OFFICE_2A_CHECKPOINT_SEGMENT +
          ARRIVE_LOOK_1_CHECKPOINT_SUFFIX,
      ),
    ).toBe(true);
    expect(fixture.historyVerificationId!.includes(V1)).toBe(false);
    expect(fixture.checkpointVerifierId!.split(V1)).toHaveLength(2);
    const ids = new Set<string>();
    for (const [name, a, history, checkpoint] of [
      ["fixture", fixture, "4e38842b", "c6199506"],
      ["canonical", canonicalAdmission, "84d575cd", "6f37f63e"],
    ] as const) {
      expect(sha(a.historyVerificationId!).startsWith(history), name).toBe(true);
      expect(sha(beforeForce(a)).startsWith(checkpoint), name).toBe(true);
      ids.add(a.checkpointVerifierId!);
    }
    const legacy = legacyContractAdmission(canonicalAdmission);
    expect(sha(legacy.historyVerificationId!).startsWith("c2f3b3c1")).toBe(true);
    expect(sha(beforeForce(legacy)).startsWith("bf2a9e26")).toBe(true);
    ids.add(legacy.checkpointVerifierId!);
    expect(ids.size).toBe(3);
  }, 60000);
});

describe("WV2: strict replay (W8) of a real original journey under the CURRENT composed verifier", () => {
  it("a forced strict replay of the whole history — pair, journey, arrival, an earlier ruling — verifies, warm and cold, with the same head", async () => {
    const s = await strictOriginal();
    const ref = new RefereeAdjudicationAdapter(s.store);
    const t = ref.observationTask({ pc_id: PC_ID, attempt: 0 });
    if (!t.ok) throw new Error(JSON.stringify(t.error));
    const answer = JSON.parse(
      JSON.stringify(observationAnswer({ task_id: t.value.task_id, context: t.value.context })),
    );
    expect(
      (
        await ref.recordObservation({
          operation: { ...REFEREE_AUTHORITY },
          host: { host_id: "wv-engine-direct", claimed_model: null },
          pc_id: PC_ID,
          attempt: 0,
          answer,
        })
      ).ok,
    ).toBe(true);
    expect(await relocate(s)).toEqual({ ok: true, value: { status: "RELOCATION_COMMITTED" } });
    const head = s.store.head();
    expect(s.campaign.verify()).toEqual([]);
    await s.campaign.close();
    // a changed historical identity forces a strict replay of the whole journal (no checkpoint reuse)
    const forced = {
      ...s.h.admission,
      historyVerificationId: s.h.admission.historyVerificationId + "+test-force-replay",
    };
    const replayed = await CanonicalCampaign.open(s.h.dir, { testkitFixtureAdmission: forced });
    expect(replayed.ok, JSON.stringify(replayed)).toBe(true);
    if (replayed.ok) {
      expect(replayed.value.store.head()).toEqual(head);
      expect(replayed.value.verify()).toEqual([]);
      await replayed.value.close();
    }
    const reopened = await mustMsReopen(s.h);
    expect(reopened.store.head()).toEqual(head);
    expect(reopened.verify()).toEqual([]);
    await reopened.close();
  }, 180000);
});

/** the facts as they stood BEFORE the group committed: a recorded write is judged at the time it was made */
const prestateOf = (
  s: StrictOriginal,
  intentId: string,
): { state: CampaignState; receipt: any } => {
  const receipt = s.store.lookupReceipt(intentId)!;
  const facts = new Map<string, OwnerFact>();
  for (const f of s.store.listFacts()) {
    const r = s.store.lookupReceipt(f.provenance.intent_id);
    if (r && r.revision < receipt.revision) facts.set(f.key, f);
  }
  const state: CampaignState = {
    campaign_id: receipt.campaign_id,
    revision: receipt.revision - 1,
    facts,
  };
  // the derived views the common fence reads (MS fence, GIP owner head) are rebuilt from the prestate exactly as the core does on a load
  s.h.admission.initializeView?.(state, () => true);
  return { state, receipt };
};
const recorded = (s: StrictOriginal, intentId: string): CommitGroup =>
  structuredClone(s.store.committedGroup(intentId)!);
const judged = (
  s: StrictOriginal,
  intentId: string,
  edit?: (g: CommitGroup) => void,
): { code: string; message?: string } | null => {
  const { state, receipt } = prestateOf(s, intentId);
  const g = recorded(s, intentId);
  edit?.(g);
  // replay judges every recorded entry by the admission's own rule at the actual incremental prestate AND by its historical verifier
  return (s.h.admission.check(g, state) ??
    s.h.admission.verifyHistorical!(g, state, undefined, receipt)) as never;
};

const PC_INTENT = "pc-corridor-relocation-intent:commitment:pc-maren";
const REQ_INTENT = "pc-corridor-relocation-intent:request:pc-maren";
const LOG_INTENT = "pc-corridor-relocation-intent:movement:pc-maren";
const PAIR_INTENT = (from: string, to: string) => `a3a2:pair:${from}:${to}`;

describe("WV3: V1 rejudges each recorded group by its OWN citation and the ACTUAL prestate — never a marker", () => {
  it("the genuine recorded groups pass; a forged predecessor citation, a swapped or removed B1 evidence and a damaged pair are each refused", async () => {
    const s = await strictOriginal();
    expect(await relocate(s)).toEqual({ ok: true, value: { status: "RELOCATION_COMMITTED" } });
    // controls: every genuine group of the journey verifies at its own prestate
    for (const intent of [
      PC_INTENT,
      REQ_INTENT,
      LOG_INTENT,
      PAIR_INTENT("locus-fixture-1", DEST_LOCUS),
    ])
      expect(judged(s, intent), intent).toBeNull();

    // an ORIGINAL journey presented under the predecessor (handover) citation
    expect(
      judged(s, PC_INTENT, (g) => {
        g.rule = { ...g.rule, native_pin: "2026-10-08T01:25:36.611Z" } as never;
      }),
    ).not.toBeNull();

    // the PC's own request under the wrong citation
    expect(
      judged(s, REQ_INTENT, (g) => {
        g.rule = { ...g.rule, native_pin: "2026-10-08T01:25:36.611Z" } as never;
      }),
    ).not.toBeNull();

    // Logistics: the B1 citation removed, or the interval evidence dropped (a declared-time commitment of an interval pair)
    expect(
      judged(s, LOG_INTENT, (g) => {
        g.rule = { ...g.rule, native_pin: "2026-10-18T00:00:00.000Z" } as never;
      }),
    ).not.toBeNull();
    expect(
      judged(s, LOG_INTENT, (g) => {
        for (const w of g.writes)
          if (w.key === logisticsCommitmentKey(W, PC_ID)) delete (w.value as any).corridor_interval;
      }),
    ).not.toBeNull();
    // the PC commitment's interval evidence dropped or pointing at another version (swapped / mixed evidence)
    expect(
      judged(s, PC_INTENT, (g) => {
        for (const w of g.writes)
          if (w.key === pcMovementCommitmentKey(PC_ID))
            delete (w.value as any).basis.corridor_interval;
      }),
    ).not.toBeNull();
    expect(
      judged(s, PC_INTENT, (g) => {
        for (const w of g.writes)
          if (w.key === pcMovementCommitmentKey(PC_ID))
            (w.value as any).basis.corridor_interval.interval.version = 7;
      }),
    ).not.toBeNull();
    // the authored pair: a missing half, and a third write
    expect(
      judged(s, PAIR_INTENT("locus-fixture-1", DEST_LOCUS), (g) => {
        g.writes = g.writes.slice(0, 1);
      }),
    ).not.toBeNull();
  }, 180000);
});

function rewriteCheckpoint(dir: string, change: (checkpoint: Record<string, unknown>) => void) {
  const m = manifestOf(dir);
  change(m.head.checkpoint);
  const { self_sha256: old, ...body } = m;
  void old;
  writeFileSync(
    join(dir, "manifest.json"),
    canonicalJson({ ...body, self_sha256: sha256Canonical(body) }),
  );
}

describe("WV4: a stale PREDECESSOR checkpoint marker is never trusted by a V1 opener (strict replay under the current verifier)", () => {
  it("a checkpoint earned under the V1 identity is reused; the same checkpoint stamped with the predecessor identity is replayed strictly, with the same result", async () => {
    const s = await strictOriginal();
    expect(await relocate(s)).toEqual({ ok: true, value: { status: "RELOCATION_COMMITTED" } });
    // grow the history past one checkpoint interval with the kernel's own target-only advances (each its own committed group)
    const co = new TemporalCoordinator(s.store, movementProviders());
    for (let n = 10; s.store.head().revision < 130; n++)
      expect(
        (await co.advance(prodAdvanceRequest(`tx-wv-${n}`, { unit: "seconds", value: n }))).ok,
      ).toBe(true);
    const head = s.store.head();
    const facts = s.store.listFacts();
    await s.campaign.close();
    const counting = (dir: string) => {
      let calls = 0;
      const base = s.h.admission;
      const counted = {
        ...base,
        verifyHistorical: (g: any, st: any, hs: any, r: any) => {
          calls++;
          return base.verifyHistorical!.call(base, g, st, hs, r);
        },
      };
      return {
        opened: CanonicalCampaign.open(dir, { testkitFixtureAdmission: counted }),
        calls: () => calls,
      };
    };
    // the package as written carries a checkpoint earned under THIS verifier, V1 segment included
    const written = copyPackage(s.h.dir);
    expect(String(manifestOf(written).head.checkpoint.verification_policy)).toContain(V1);
    const warm = counting(written);
    const warmOpen: any = await warm.opened;
    expect(warmOpen.ok, JSON.stringify(warmOpen)).toBe(true);
    const reused = warm.calls();
    expect(reused).toBeLessThan(head.revision);
    expect(warmOpen.value.store.head()).toEqual(head);
    await warmOpen.value.close();

    // the same package whose checkpoint is stamped with the PREDECESSOR identity (no V1 segment): never trusted, replayed from the start
    const stale = copyPackage(s.h.dir);
    rewriteCheckpoint(stale, (cp) => {
      cp.verification_policy = String(cp.verification_policy).replace(V1, "");
    });
    expect(String(manifestOf(stale).head.checkpoint.verification_policy)).not.toContain(V1);
    const strict = counting(stale);
    const strictOpen: any = await strict.opened;
    expect(strictOpen.ok, JSON.stringify(strictOpen)).toBe(true);
    expect(strict.calls()).toBe(head.revision);
    expect(strict.calls()).toBeGreaterThan(reused);
    expect(strictOpen.value.store.head()).toEqual(head);
    expect(strictOpen.value.store.listFacts()).toEqual(facts);
    expect(strictOpen.value.verify()).toEqual([]);
    await strictOpen.value.close();
  }, 300000);
});

describe("WV5: matched full-operation cost — the fixed original journey and a warm reopen read the same few records whatever the unrelated history", () => {
  /** the same strict campaign, with `padding` unrelated established loci behind it; the journey and the pair exist only when `journey` */
  async function built(padding: number, journey: boolean) {
    const s = await strictOriginal({ interval: journey });
    for (let i = 0; i < padding; i++)
      await must(
        s.campaign.establishLocus({
          ...open(`pad-${padding}-${journey}-${i}`),
          locus: fixtureDestinationLocus(`locus-pad-${i}`),
        }),
      );
    await s.campaign.close();
    return s;
  }
  const instrumentedOpen = async (s: StrictOriginal) => {
    const io = attributingFs();
    try {
      const opened = await must(
        CanonicalCampaign.open(s.h.dir, { testkitFixtureAdmission: s.h.admission, fs: io.fs }),
      );
      return { opened, io };
    } finally {
      io.restore();
    }
  };
  const mark = (io: ReturnType<typeof attributingFs>) => ({
    addressed: io.journal.length,
    index: io.index.length,
    bulk: io.bulk.calls,
  });
  const measure = async (padding: number, journey: boolean) => {
    const s = await built(padding, journey);
    const manifest = manifestOf(s.h.dir);
    const warm = await instrumentedOpen(s);
    const afterOpen = mark(warm.io);
    const reopen = {
      addressed: afterOpen.addressed,
      index: afterOpen.index,
      bulk: afterOpen.bulk,
      tail: manifest.head.revision - manifest.head.checkpoint.revision,
    };
    let action: { addressed: number; index: number; bulk: number } | undefined;
    if (journey) {
      const before = mark(warm.io);
      const committed = await relocate({ campaign: warm.opened } as never);
      expect(committed).toEqual({ ok: true, value: { status: "RELOCATION_COMMITTED" } });
      const after = mark(warm.io);
      action = {
        addressed: after.addressed - before.addressed,
        index: after.index - before.index,
        bulk: after.bulk - before.bulk,
      };
    }
    await warm.opened.close();
    return { reopen, action, head: manifest.head.revision };
  };

  it("the added warm-reopen reads and the journey's own admission reads are the same at a small and a large unrelated history, and bounded", async () => {
    // two histories 256 revisions apart: the checkpoint cadence is 128, so the tail past the checkpoint is the same at both
    const [small, large] = [148, 404];
    const withSmall = await measure(small, true);
    const bareSmall = await measure(small, false);
    const withLarge = await measure(large, true);
    const bareLarge = await measure(large, false);
    expect(withLarge.head - withSmall.head).toBe(large - small);
    expect(withLarge.reopen.tail).toBe(withSmall.reopen.tail);
    // what the pair and the journey add to a warm reopen: the same number of addressed journal reads at either history, never history-sized
    const addedSmall = withSmall.reopen.addressed - bareSmall.reopen.addressed;
    const addedLarge = withLarge.reopen.addressed - bareLarge.reopen.addressed;
    expect(addedLarge).toBe(addedSmall);
    expect(addedSmall).toBeGreaterThan(0);
    expect(addedSmall).toBeLessThanOrEqual(32);
    // the fixed action: its admission reads the same addressed entries at either history, and never a bulk range
    expect(withLarge.action!.addressed).toBe(withSmall.action!.addressed);
    expect(withLarge.action!.bulk).toBe(withSmall.action!.bulk);
    expect(withLarge.action!.addressed).toBeLessThanOrEqual(24);
    // index lookups follow the index depth, not the history length
    expect(withLarge.action!.index).toBeLessThanOrEqual(2 * Math.max(1, withSmall.action!.index));
    console.info(
      `T-ACT2-A3-A2 COST ${JSON.stringify({
        heads: [withSmall.head, withLarge.head],
        tail: withSmall.reopen.tail,
        reopenAddressedAdded: [addedSmall, addedLarge],
        action: [withSmall.action, withLarge.action],
      })}`,
    );
  }, 600000);
});
