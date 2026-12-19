import { ACT_ORIGINAL_LOCK_PATH } from "../../tools/check-set-1-relay-lock.ts";
import {
  ACT_1A1_LINEAGE,
  ACT_1A1_LOWERING,
  preDevelopmentKinds,
} from "../support/act-1a1-predecessor.ts";
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import * as engine from "@immortalis/engine";
import { MS_FACT_KIND_IDS, canonicalJson } from "@immortalis/contracts";
const json = (p: string) => JSON.parse(readFileSync(p, "utf8"));
describe("M-S exact ratified source and additive registration", () => {
  it("expands all ten rule citations from the exact externally bound eleven-entry manifest", () => {
    const m = json("spec/f027/ms-setup-v08-manifest.json");
    expect(engine.sha256Bytes(readFileSync("spec/f027/ms-setup-v08-manifest.json"))).toBe(
      "d5d3bf6d8226a511f2ef22d37877be55dd8575aa27362aa26df607be975724b2",
    );
    expect(m.authority_lineage).toHaveLength(11);
    expect(m.clause).toHaveLength(10);
    for (const clause of m.clause) {
      expect((engine as Record<string, unknown>)[clause]).toEqual({
        ...m.source,
        clause,
        authority_lineage: m.authority_lineage,
        effective_basis: "pinned-by-spec-lock",
        supersedes: null,
      });
    }
    expect(Buffer.byteLength(engine.MS_ACTOR_INSTRUCTION)).toBe(583);
    expect(engine.sha256Bytes(Buffer.from(engine.MS_ACTOR_INSTRUCTION))).toBe(
      "566cf9006c7648f37f9b050b6ae6b7f0f0a7754b5bd92556a6a47be9d1439f1d",
    );
  });
  it("preserves every one of the original 23 sources, seven lowerings and CD1, adding exactly one lineage/lowering", () => {
    const base = json("tests/fixtures/ms-setup-v08/base-spec-lock.json"),
      head = json(ACT_ORIGINAL_LOCK_PATH);
    expect(head.frozen_sources).toEqual(base.frozen_sources);
    expect(head.frozen_sources).toHaveLength(23);
    expect(head.implementation_authority_addenda).toEqual(base.implementation_authority_addenda);
    // ROADBED R3-T25 freight appended one further lineage row and one further lowering row after M-S's (both additive, both last)
    // F-014B A0 appended its own lineage and lowering row after ROADBED's (both additive, both last): ten lowerings
    expect(head.executable_lowerings).toHaveLength(11);
    expect(head.executable_lowerings[10].id).toBe(ACT_1A1_LOWERING);
    expect(head.executable_lowerings.slice(0, 7)).toEqual(base.executable_lowerings);
    expect(head.executable_lowerings[7].id).toBe("MS-SETUP-V08-LOWERING");
    expect(head.executable_lowerings[8].id).toBe("ROADBED-FREIGHT-FI-LOWERING");
    expect(head.executable_lowerings[9].id).toBe("CAL-TIME-T1-CLOCK-ORIGIN-LOWERING");
    expect(head.design_lineage_successors.slice(0, -4)).toEqual(base.design_lineage_successors);
    expect(head.design_lineage_successors[head.design_lineage_successors.length - 4].id).toBe(
      "MS-SETUP-V08-LINEAGE",
    );
    expect(head.design_lineage_successors[head.design_lineage_successors.length - 3].id).toBe(
      "ROADBED-FREIGHT-FI-LINEAGE",
    );
    expect(head.design_lineage_successors[head.design_lineage_successors.length - 2].id).toBe(
      "CAL-TIME-T1-CLOCK-ORIGIN-LINEAGE",
    );
    expect(head.design_lineage_successors.at(-1).id).toBe(ACT_1A1_LINEAGE);
    expect(head.snapshot_files).toEqual(base.snapshot_files);
  });
  it("retains all ninety policy rows verbatim and covers exactly ninety-three registered kinds with the restrictive delta", () => {
    // T-ACT2 A3→A2 (D3) added exactly one later row to the shared V9 table, beside the corridor row: the ninety frozen rows are otherwise verbatim
    const later = (r: { readonly kind: string }) => r.kind !== "world_corridor_interval";
    expect(engine.BOOTSTRAP_SUNSET_POLICY_V9.filter(later)).toEqual(
      json("tests/fixtures/ms-setup-v08/base-sunset-policy.json"),
    );
    const rows = engine.BOOTSTRAP_SUNSET_POLICY_MS_V08.filter(later);
    expect(rows).toHaveLength(93);
    // ROADBED R3-T25 freight registered 26 further kinds after M-S (reviewed in its own sunset delta, tests/conformance/freight-profile-conformance):
    // the M-S table covers exactly the ninety-three kinds registered at M-S
    // (and the S-4 slice two further, the PC ledger head and version, reviewed in its own delta, tests/conformance/pc-standing-ledger-conformance)
    const msKinds = preDevelopmentKinds(engine.ALL_FACT_KINDS).filter(
      (k) =>
        !engine.FREIGHT_FACT_KIND_IDS.includes(k.id as never) &&
        !engine.PC_STANDING_LEDGER_FACT_KIND_IDS.includes(k.id as never) &&
        // F-014B A0 registered the Temporal origin witness after the S-4 ledger (its row is the clock-origin delta,
        // tests/conformance/a0-scope-conformance.test.ts)
        k.id !== "temporal_origin" &&
        // and the two F-014B B2 GM-wait custody kinds (their rows are the GM-wait custody delta, tests/conformance/b2-scope-conformance.test.ts)
        k.id !== "temporal_gm_wait_marker" &&
        k.id !== "temporal_gm_wait_pc_index",
    );
    const msKindsThen = msKinds.filter((k) => k.id !== "world_corridor_interval");
    expect(msKindsThen).toHaveLength(93);
    expect(rows.slice(0, 90)).toEqual(engine.BOOTSTRAP_SUNSET_POLICY_V9.filter(later));
    expect(rows.slice(90).map((r) => r.kind)).toEqual([...MS_FACT_KIND_IDS]);
    expect(rows.slice(90).every((r) => r.policy === "UNREVIEWED_BLOCK")).toBe(true);
    expect(rows.map((r) => r.kind).sort()).toEqual(msKindsThen.map((k) => k.id).sort());
    expect(new Set(rows.map((r) => r.kind)).size).toBe(93);
    expect(canonicalJson(engine.MS_RUNTIME_COMPATIBILITY)).toContain(
      "STRICT_REPLAY_ON_POLICY_CHANGE",
    );
    // Preserve the explicit M-S → freight → S-4 → A01 order for canonical and fixture policies.
    // F-014B A0 appended two additive segments after the A01 suffix, in the same change as the validators they identify
    expect(engine.canonicalAdmission.historyVerificationId).toBe(
      basePolicy +
        engine.MS_HISTORY_POLICY_SUFFIX +
        engine.FREIGHT_HISTORY_POLICY_SUFFIX +
        engine.PC_LEDGER_HISTORY_POLICY_SUFFIX +
        "+POPULATION-STAGE-AUTHORITY-V2" +
        A0_HISTORY_SEGMENTS +
        B2_HISTORY_SEGMENT,
    );
    expect(engine.fixtureCanonicalAdmission.historyVerificationId).toBe(
      basePolicy +
        "+fixture-evidence-t1" +
        engine.MS_HISTORY_POLICY_SUFFIX +
        engine.FREIGHT_HISTORY_POLICY_SUFFIX +
        engine.PC_LEDGER_HISTORY_POLICY_SUFFIX +
        "+POPULATION-STAGE-AUTHORITY-V2" +
        A0_HISTORY_SEGMENTS +
        B2_HISTORY_SEGMENT,
    );
    for (const admission of [engine.canonicalAdmission, engine.fixtureCanonicalAdmission]) {
      expect(engine.legacyContractAdmission(admission).historyVerificationId).toBe(
        `${admission.historyVerificationId}+LEGACY-PRE-V9-RUNTIME-CONTRACT`,
      );
    }
  });
});
// F-014B B2 appended one more additive segment after A0's, in the same change as the GM-wait custody / W2 verifier it identifies
const B2_HISTORY_SEGMENT = "+GM-WAIT-W2-CUSTODY-V1@2026-11-22T17:48:36.869Z";
const A0_HISTORY_SEGMENTS =
  "+CAL-TIME-T1-CLOCK-ORIGIN@2026-11-18T22:23:26.085Z+MS-V3-CLOCK-STEP-B2-ORIGIN";
const basePolicy =
  "R1-stage-one-v1.1@2026-10-23T09:27:39.157Z+S1-P1@2026-10-23T12:26:49.599Z+GM-INITIAL-BOOTSTRAP-V9@2026-11-01T12:13:53.634Z+C1C2-V0.4@2026-11-03T00:51:23.053Z+INITIAL_LOCALITY_PARSER_V2+INITIAL_LOCALITY_PROVENANCE_V1";
