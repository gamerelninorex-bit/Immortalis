import { ARRIVE_LOOK_1_CHECKPOINT_SUFFIX } from "../support/arrive-look-1-scoped-deltas.ts";
/* eslint-disable @typescript-eslint/no-explicit-any -- witnesses present recorded groups to the composed admissions */
// ACT-2 D2 witnesses WW (and the composition half of WC): a Workshop-parameterized composition — a TRUSTED parameter of the admission, never
// a persisted marker — admits no V1 original-journey or authored-interval citation, live or in strict replay. The production and normal
// strict MS compositions compose no Workshop and are unaffected. No Workshop generation is added or disabled, no notice or reservation is
// fabricated, and the Workshop digests keep their position. Mechanism only; no Workshop live acceptance is claimed.
import { describe, expect, it } from "vitest";
import {
  PLAYER_CHOICE_AUTHORITY,
  PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION,
  type CommitGroup,
} from "@immortalis/contracts";
import {
  act2WorkshopExclusion,
  canonicalAdmission,
  fixtureCanonicalAdmission,
  type CampaignState,
} from "@immortalis/engine";
import {
  bindTrustedConfirmedPcCorridorRelocationContext,
  commitConfirmedPcCorridorRelocation,
} from "@immortalis/protocol";
import { FIXTURE_WORLD_ID } from "@immortalis/testkit";
import { openWorkshop } from "../support/b3-opening.ts";
import { RELOCATION_MATERIAL } from "../support/protocol-relocation.ts";
import {
  DEST_LOCUS,
  ORIGIN_LOCUS,
  PAIR_KEY,
  PC_ID,
  strictOriginal,
} from "../support/t-act2-a3-a2-fixture.ts";
import { E_OWNER_V2_CHECKPOINT_SEGMENT } from "../support/e-o2-scoped-deltas.ts";
import { FORCE_1A_CHECKPOINT_SEGMENT } from "../support/force-1a-scoped-deltas.ts";
import { FORCE_2A_CHECKPOINT_SEGMENT } from "../support/force-2a-scoped-deltas.ts";
import { FORCE_2B_CHECKPOINT_SEGMENT } from "../support/force-2b-scoped-deltas.ts";
import { FORCE_2C_CHECKPOINT_SEGMENT } from "../support/force-2c-scoped-deltas.ts";
import { OFFICE_1_CHECKPOINT_SEGMENT } from "../support/office-1-scoped-deltas.ts";
import { OFFICE_2A_CHECKPOINT_SEGMENT } from "../support/office-2a-scoped-deltas.ts";

const W = FIXTURE_WORLD_ID;
const EXCLUDED = "ACT2_V1_WORKSHOP_EXCLUDED";
const OCCUPANCY = "+P5-S2-INERT-OCCUPANCY-V1";
const V1 = "+T-ACT2-A3-D1-A2-B1-HISTORY-V1";
const emptyState = (): CampaignState => ({
  campaign_id: "campaign-bootstrap-1",
  revision: 1,
  facts: new Map(),
});

/** the three citation families a V1 original journey is made of, taken as COMMITTED by a normal strict MS campaign */
async function v1Groups(): Promise<{ name: string; group: CommitGroup }[]> {
  const s = await strictOriginal();
  const out = await commitConfirmedPcCorridorRelocation(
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
  expect(out).toEqual({ ok: true, value: { status: "RELOCATION_COMMITTED" } });
  const get = (intent: string) => structuredClone(s.store.committedGroup(intent)!);
  return [
    { name: "the authored pair (M1)", group: get(`a3a2:pair:${ORIGIN_LOCUS}:${DEST_LOCUS}`) },
    {
      name: "the original PC commitment (D1)",
      group: get("pc-corridor-relocation-intent:commitment:pc-maren"),
    },
    {
      name: "the interval-derived Logistics commitment (B1)",
      group: get("pc-corridor-relocation-intent:movement:pc-maren"),
    },
  ];
}

describe("WW1: production and normal strict compositions compose no Workshop and are not excluded", () => {
  it("the exclusion's own reason never appears for the production, fixture or strict MS admissions", async () => {
    const groups = await v1Groups();
    const s = await strictOriginal({ bind: false });
    for (const [name, a] of [
      ["production", canonicalAdmission],
      ["fixture", fixtureCanonicalAdmission],
      ["strict MS", s.h.admission],
    ] as const)
      for (const { group } of groups) {
        const live: any = a.check(group, emptyState());
        expect(live?.details?.reason, name).not.toBe(EXCLUDED);
        const historical: any = a.verifyHistorical?.(group, emptyState());
        expect(historical?.details?.reason, name).not.toBe(EXCLUDED);
      }
  }, 120000);
});

describe("WW2: a Workshop-parameterized composition refuses the V1 citations live and in strict replay, and nothing else", () => {
  it("each V1 citation is refused with the exclusion's own reason; an ordinary group is not; the pure exclusion agrees", async () => {
    const groups = await v1Groups();
    const w = await openWorkshop("quiet");
    const a = w.admission;
    for (const { name, group } of groups) {
      expect(act2WorkshopExclusion(group), name).toMatchObject({
        code: "REFERENCE_INVALID",
        details: { reason: EXCLUDED },
      });
      const live: any = a.check(group, emptyState());
      expect(live?.details?.reason, `${name} (live)`).toBe(EXCLUDED);
      const historical: any = a.verifyHistorical?.(group, emptyState());
      expect(historical?.details?.reason, `${name} (strict replay)`).toBe(EXCLUDED);
    }
    // an ordinary recorded group (any group of the campaign's own history) is not caught by the exclusion
    const ordinary = structuredClone(
      w.store.committedGroup(w.store.listFacts()[0]!.provenance.intent_id)!,
    );
    expect(act2WorkshopExclusion(ordinary)).toBeNull();
    expect((a.check(ordinary, emptyState()) as any)?.details?.reason).not.toBe(EXCLUDED);
    // the Workshop identities keep their position: the workshop digest precedes ACT-1A.1, the V1 segment follows the P5 S2 occupancy segment, then FORCE-1a's
    const id = a.checkpointVerifierId!;
    expect(id.indexOf("WORKSHOP")).toBeGreaterThan(-1);
    expect(id.indexOf("WORKSHOP")).toBeLessThan(id.indexOf("+ACT-1A.1-V1@"));
    expect(
      id.endsWith(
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
    expect(a.historyVerificationId!.includes(V1)).toBe(false);
  }, 300000);
});
