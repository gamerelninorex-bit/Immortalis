/* eslint-disable @typescript-eslint/no-explicit-any -- tests read raw facts and scripted tool answers */
// ARRIVE-CHAT-1: the character finishes a journey from chat (issue #250, brief section 6). The cases are numbered as the brief's.
// MECHANISM ONLY: the game master and the chat host are scripts; no live model read any sentence.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { PLAYER_CHOICE_AUTHORITY, TemporalStateSchema } from "@immortalis/contracts";
import { nodeFs, type FsOps } from "@immortalis/engine";
import {
  LocalOperatorSession,
  REFEREE_OP_KNOWN_PLACE,
  bindHost,
  refereeDir,
  relocate,
} from "@immortalis/operator";

import { cloneSetup, strictSetupAtCustody, type StrictSetup } from "../support/e-o1b-contexts.ts";
import {
  bindPlaceHost,
  exchangeOf,
  hostAnswers,
  NEW_LOCUS_ID,
  PC_ID,
  pendingQuestions,
  produce,
  recognized,
  setupWithAcquisition,
  twoFactLocality,
  WORLD_ID,
} from "../support/e-o2-contexts.ts";
import { ctxOf, scriptedTerminal } from "../support/operator.ts";
import { RELOCATION_MATERIAL } from "../support/protocol-relocation.ts";
import { must } from "../support/temporal.ts";

vi.setConfig({ testTimeout: 180_000 });

const HOST_ID = "gm-travel";
const spies: { mockRestore(): void }[] = [];
const spy = <T extends { mockRestore(): void }>(made: T): T => {
  spies.push(made);
  return made;
};
afterEach(() => {
  for (const made of spies.splice(0)) made.mockRestore();
});

const sessionOf = (s: StrictSetup, ledgerFs?: FsOps) =>
  must(
    LocalOperatorSession.open({
      campaignDir: s.dirs.campaignDir,
      operatorDir: s.dirs.operatorDir,
      expectedCampaignId: s.campaignId,
      ...(ledgerFs ? { ledgerFs } : {}),
    }),
  );
/** The engine's clock holding a remainder, for a campaign that is already open: replay would refuse the made-up state. */
function stubRemainder() {
  const real = TemporalStateSchema.parse.bind(TemporalStateSchema);
  return spy(vi.spyOn(TemporalStateSchema, "parse")).mockImplementation((value, params) => ({
    ...real(value, params),
    continuation: { from_transaction: "stub" } as any,
  }));
}

/** A real strict setup: a stationary character and a road of seven seconds to one other place. */
let base: StrictSetup;
beforeAll(async () => {
  base = await strictSetupAtCustody({
    destination: true,
    corridor: true,
    locality: twoFactLocality(),
  });
  await must(
    bindHost({ ...exchangeOf(base), hostId: HOST_ID, operations: [REFEREE_OP_KNOWN_PLACE] }),
  );
}, 600_000);

describe("case 14: the two leftovers", () => {
  it("an answer that cannot be read is not called malformed, so P1's recognition leaves it to be read again", async () => {
    const s = await setupWithAcquisition({ destination: true, corridor: true });
    await bindPlaceHost(s);
    expect((await produce(s)).status).toBe("REFEREE_PENDING");
    const [pending] = await pendingQuestions(s);
    await must(hostAnswers(s, pending!.task_id, recognized()));
    const answer = join(refereeDir(exchangeOf(s)), "decisions", `${pending!.task_id}.json`);
    const unreadable: FsOps = {
      ...nodeFs,
      readFile: async (path, ...rest) => {
        if (String(path) === answer) throw new Error("EIO");
        return nodeFs.readFile(path, ...rest);
      },
    };
    const refused = await produce(s, { ledgerFs: unreadable });
    expect(JSON.stringify(refused)).toContain("the answer cannot be read");
    expect(existsSync(answer)).toBe(true);
    expect((await produce(s)).status).toBe("RECORDED");
  });

  it("relocate beside a held clock keeps a record that says it was committed", async () => {
    const s = cloneSetup(base);
    const session = await sessionOf(s);
    try {
      const destination = { world_id: WORLD_ID, locus_id: NEW_LOCUS_ID };
      const delivery_at = { unit: "seconds", value: 9 };
      const kept = await must(
        session.ledger.record({
          kind: "RELOCATION",
          intent_id: "operator-intent:leftover",
          pc_id: PC_ID,
          choice: { pc_id: PC_ID, destination, authored_under: { ...PLAYER_CHOICE_AUTHORITY } },
          delivery_at,
          publication: RELOCATION_MATERIAL,
        }),
      );
      await must(session.ledger.markCommitted(kept.intent_id));
      stubRemainder();
      const out = await relocate(ctxOf(session, scriptedTerminal("confirm")), {
        destination,
        delivery_at,
      });
      expect(out.status).toBe("STALE_INTENT");
      expect(session.ledger.relocation()?.status).toBe("COMMITTED");
    } finally {
      await session.close();
    }
  });
});
