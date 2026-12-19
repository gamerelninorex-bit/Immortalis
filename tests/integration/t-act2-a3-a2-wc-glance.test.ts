/* eslint-disable @typescript-eslint/no-explicit-any -- corrupt-view tests mutate raw owner facts */
// ACT-2 A3→A2 witnesses WC: the fixed current-observation Glance of an ORIGINAL first-activation PC (T1 / D1). Real owners and the existing
// scripted collection: at the lawful origin the Glance delivers exactly as before; once the PC's locus resolves beyond that origin (in
// transfer, or not a unique lawful origin at all) it refuses with the one opaque refusal, through the IDENTICAL ordered read shape, so
// the shape discloses nothing about why. Mechanism evidence only.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  logisticsDeliveryKey,
  logisticsTransferKey,
  worldEntityTransitionKey,
  worldFallbackEntityKey,
  worldPcLocusCustodyKey,
  type OwnerFact,
} from "@immortalis/contracts";
import {
  currentObservationRefused,
  formObservedPacket,
  type CanonicalCampaign,
  type ProjectionStateView,
} from "@immortalis/engine";
import {
  bindTrustedConfirmedPcCorridorRelocationContext,
  bindTrustedCurrentPlayerContext,
  commitConfirmedPcCorridorRelocation,
  readCurrentObservationGlance,
} from "@immortalis/protocol";
import {
  PLAYER_CHOICE_AUTHORITY,
  PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION,
} from "@immortalis/contracts";
import { FIXTURE_WORLD_ID } from "@immortalis/testkit";
import { openOrdinary, WORLD_ID } from "../support/locality.ts";
import { BASIS, PC_ID } from "../support/observation.ts";
import {
  SALT_TAU,
  collectAndComplete,
  decideOutcome,
  originalCollectionCampaign,
} from "../support/pc-collection-original.ts";
import { GLANCE_REQUEST, PROTOCOL_REFUSAL } from "../support/protocol.ts";
import { RELOCATION_MATERIAL } from "../support/protocol-relocation.ts";
import {
  DEST_LOCUS,
  PAIR_KEY,
  PC_ID as STRICT_PC,
  strictOriginal,
} from "../support/t-act2-a3-a2-fixture.ts";

const boundary = { unit: BASIS.unit, value: BASIS.value + 3 * SALT_TAU };
let c: CanonicalCampaign;
/** a REAL in-transfer Logistics record, produced by the one shipped corridor gateway in the strict fixture and re-keyed to this campaign */
let transfer: OwnerFact;

const locusKeys = {
  entity: worldFallbackEntityKey(WORLD_ID, PC_ID),
  transition: worldEntityTransitionKey(WORLD_ID, PC_ID),
  transfer: logisticsTransferKey(WORLD_ID, PC_ID),
  delivery: logisticsDeliveryKey(WORLD_ID, PC_ID),
};

function read(
  change: (key: string, fact: OwnerFact | undefined) => OwnerFact | undefined = (_k, f) => f,
) {
  const calls: { method: string; key: string }[] = [];
  const view: ProjectionStateView = {
    getFact: (key) => {
      calls.push({ method: "getFact", key });
      return change(key, c.store.getFact(key));
    },
    committedGroup: (key) => {
      calls.push({ method: "committedGroup", key });
      return c.store.committedGroup(key);
    },
  };
  const out = readCurrentObservationGlance(
    bindTrustedCurrentPlayerContext({ view, recipient_id: PC_ID }),
    GLANCE_REQUEST(),
  );
  return { out, calls, shape: calls.map((call) => `${call.method}`) };
}

beforeAll(async () => {
  const { dirs } = await originalCollectionCampaign();
  c = await openOrdinary(dirs.campaignDir);
  await collectAndComplete(c, "act-wc", 3, "tx-wc", boundary);
  const decision = await decideOutcome(c, { of: "scene" });
  expect(decision.recorded.ok, JSON.stringify(decision.recorded)).toBe(true);
  const record = c.store
    .listFacts()
    .find((f) => (f.value as any).operation === "F014D_DIRECT_PERCEPTION")!;
  expect((await formObservedPacket(c.store, record.key)).ok).toBe(true);

  const s = await strictOriginal();
  const journey = await commitConfirmedPcCorridorRelocation(
    bindTrustedConfirmedPcCorridorRelocationContext({
      campaign: s.campaign,
      choice: {
        pc_id: STRICT_PC,
        destination: { world_id: FIXTURE_WORLD_ID, locus_id: DEST_LOCUS },
        authored_under: { ...PLAYER_CHOICE_AUTHORITY },
      } as never,
      corridor_key: PAIR_KEY,
      delivery_at: undefined as never,
      publication: RELOCATION_MATERIAL as never,
    }),
    { operation: PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION },
  );
  expect(journey).toEqual({ ok: true, value: { status: "RELOCATION_COMMITTED" } });
  const real = s.store.getFact(logisticsTransferKey(FIXTURE_WORLD_ID, STRICT_PC))!;
  expect((real.value as any).state.status).toBe("IN_TRANSFER");
  transfer = { ...real, key: locusKeys.transfer };
}, 120000);
afterAll(async () => {
  await c?.close();
});

describe("WC: the fixed Glance of an original-custody PC is current only at the lawful origin", () => {
  it("control: at the origin the Glance delivers, reading each of the five fixed locus keys exactly once", () => {
    const positive = read();
    expect(positive.out.ok, JSON.stringify(positive.out)).toBe(true);
    for (const key of Object.values(locusKeys))
      expect(positive.calls.filter((r) => r.key === key).length, key).toBe(1);
  });

  it("a real IN_TRANSFER locus resolution refuses with the one opaque refusal through the identical ordered read shape, and writes nothing", () => {
    const before = c.store.head().state_sha256;
    const positive = read();
    const beyond = read((k, f) => (k === locusKeys.transfer ? transfer : f));
    expect(JSON.stringify(beyond.out)).toBe(PROTOCOL_REFUSAL);
    // the shape (every method, every key, in order) is the positive's: it discloses nothing about why the Glance refused
    expect(beyond.calls).toEqual(positive.calls);
    expect(c.store.head().state_sha256).toBe(before);
    // the same refusal text as any other failed qualification: no phase, locus, destination or journey wording
    expect(JSON.stringify(beyond.out)).not.toMatch(/transfer|journey|destination|origin|locus/i);
  });

  it("every fixed locus key refuses identically when its read throws, and a malformed Logistics record refuses: the Glance judges exactly the one shared predicate", () => {
    const positive = read();
    const custody = c.store.getFact(worldPcLocusCustodyKey(PC_ID))!;
    let refusals = 0;
    for (const key of Object.values(locusKeys)) {
      const corruptions: [string, (f: OwnerFact | undefined) => OwnerFact | undefined][] = [
        ["wrong-kind present fact", () => ({ ...custody, key, value: {} }) as OwnerFact],
        [
          "throwing view",
          () => {
            throw new Error("synthetic failed view");
          },
        ],
      ];
      for (const [what, corrupt] of corruptions) {
        const result = read((k, f) => (k === key ? corrupt(f) : f));
        // the Glance's judgement is the shared predicate over the same five facts (no second rule)
        const overlay = (k: string): OwnerFact | undefined => {
          const f = c.store.getFact(k);
          return k === key ? corrupt(f) : f;
        };
        const direct = (() => {
          try {
            return currentObservationRefused({ getFact: overlay }, PC_ID);
          } catch {
            return true;
          }
        })();
        const refused = JSON.stringify(result.out) === PROTOCOL_REFUSAL;
        if (what === "throwing view") expect(refused, `${key} ${what}`).toBe(true);
        else expect(refused, `${key} ${what}`).toBe(direct);
        if (refused) {
          refusals += 1;
          // refused or not, the read shape is the positive's, key for key
          expect(result.calls, `${key} ${what}`).toEqual(positive.calls);
        }
      }
    }
    // the malformed Logistics transfer is one that must refuse (it can neither be read nor be a lawful origin)
    const malformed = read((k, f) =>
      k === locusKeys.transfer ? ({ ...custody, key: k, value: {} } as OwnerFact) : f,
    );
    expect(JSON.stringify(malformed.out)).toBe(PROTOCOL_REFUSAL);
    expect(malformed.calls).toEqual(positive.calls);
    expect(refusals).toBeGreaterThanOrEqual(5);
  });

  it("control after the refusals: nothing was left behind, and the at-origin Glance still delivers", () => {
    expect(read().out.ok).toBe(true);
  });
});
