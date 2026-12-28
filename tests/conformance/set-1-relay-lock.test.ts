import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";
import { BUILD_SPEC_IDENTITY } from "@immortalis/contracts";
import { canonicalAdmission } from "@immortalis/engine";
import {
  ACT_1A1_ADMISSION_SPEC_LOCK_SHA256,
  ACT_1A1_GATHER_OTHERS_SPEC_LOCK_SHA256,
  ACT_1A1_CIVIC_P0_SPEC_LOCK_SHA256,
  ACT_1A1_CLOSED_LOCK_CHECKPOINT_SEGMENT,
  ACT_1A1_SET_1_R1_SPEC_LOCK_SHA256,
  isAct1A1AdmissionSpecLock,
} from "../../packages/engine/src/pc-collection/rules.ts";
import { ACT_ORIGINAL_LOCK_PATH, checkSet1RelayLock } from "../../tools/check-set-1-relay-lock.ts";
import { ACT_SET_1_LOCK_PATH } from "../../tools/check-civic-p0-lock.ts";

const original = readFileSync(ACT_ORIGINAL_LOCK_PATH, "utf8");
// The SET-1 successor is judged on its own frozen bytes: ACT-1B / CIVIC-1A P0 appended a third lock after it (see tests/conformance/civic-p0-lock.test.ts).
const candidate = readFileSync(ACT_SET_1_LOCK_PATH, "utf8");

it("retains the first authorizing bytes and admits the exact closed pair", () => {
  expect(original).toBe(
    execFileSync(
      "git",
      ["show", "2d564b33a559f0e766ebfafdde902ed1aa3adf96:spec/f027/spec-lock.json"],
      { encoding: "utf8" },
    ),
  );
  expect(checkSet1RelayLock(original, candidate)).toEqual([]);
  expect(createHash("sha256").update(candidate).digest("hex")).toBe(
    ACT_1A1_SET_1_R1_SPEC_LOCK_SHA256,
  );
  expect(BUILD_SPEC_IDENTITY.spec_lock_sha256).toBe(ACT_1A1_GATHER_OTHERS_SPEC_LOCK_SHA256);
  expect(isAct1A1AdmissionSpecLock(ACT_1A1_ADMISSION_SPEC_LOCK_SHA256)).toBe(true);
  expect(isAct1A1AdmissionSpecLock(ACT_1A1_SET_1_R1_SPEC_LOCK_SHA256)).toBe(true);
  expect(isAct1A1AdmissionSpecLock(ACT_1A1_CIVIC_P0_SPEC_LOCK_SHA256)).toBe(true);
  expect(isAct1A1AdmissionSpecLock("0".repeat(64))).toBe(false);
  expect(canonicalAdmission.historyVerificationId).not.toContain(
    ACT_1A1_CLOSED_LOCK_CHECKPOINT_SEGMENT,
  );
  expect(canonicalAdmission.checkpointVerifierId).toContain(ACT_1A1_CLOSED_LOCK_CHECKPOINT_SEGMENT);
});

type Lock = Record<string, unknown> & {
  design_lineage_successors: Record<string, unknown>[];
  executable_lowerings: Record<string, unknown>[];
};
const editCandidate = (edit: (lock: Lock) => void) => {
  const lock: Lock = JSON.parse(candidate);
  edit(lock);
  return JSON.stringify(lock, null, 2) + "\n";
};

describePredecessorMutations("R1-STAGE-ONE-V1.1-LOWERING");
describePredecessorMutations("S1-P1-WG-LOWERING");

function describePredecessorMutations(id: string) {
  const edits: Record<string, (exclusions: string[]) => unknown> = {
    pop: (exclusions) => exclusions.pop(),
    reverse: (exclusions) => exclusions.reverse(),
    push: (exclusions) => exclusions.push("added"),
  };
  for (const [editName, edit] of Object.entries(edits)) {
    it(`rejects the historical ${id} does_not ${editName} edit in the successor`, () => {
      const modified = editCandidate((lock) => {
        const row = lock.executable_lowerings.find((candidate) => candidate["id"] === id)!;
        edit(row["does_not"] as string[]);
      });
      expect(checkSet1RelayLock(original, modified)).toContainEqual(
        expect.stringContaining("append exactly"),
      );
    });
  }
}

it("rejects top-level edits, prefix drift and every unauthorized append or precedence change", () => {
  for (const edit of [
    (l: Lock) => {
      l["extra"] = true;
    },
    (l: Lock) => {
      delete l["frozen_sources"];
    },
    (l: Lock) => {
      l["snapshot_files"] = {};
    },
    (l: Lock) => {
      l.design_lineage_successors.shift();
    },
    (l: Lock) => {
      l.executable_lowerings.reverse();
    },
    (l: Lock) => {
      l.executable_lowerings.at(-2)!["superseded_by"] = "SET-1-RELAY-LOWERING";
    },
    (l: Lock) => {
      l.design_lineage_successors.push(l.design_lineage_successors.at(-1)!);
    },
    (l: Lock) => {
      l.executable_lowerings.pop();
    },
    (l: Lock) => {
      l.design_lineage_successors.at(-1)!["native_pin"] = "2026-12-12";
    },
    (l: Lock) => {
      l.executable_lowerings.at(-1)!["precedence"] = "all original-message routes";
    },
    (l: Lock) => {
      l.executable_lowerings.at(-1)!["fact_kinds"] = ["initial_setup_input", "temporal_origin"];
    },
    (l: Lock) => {
      l.executable_lowerings.at(-1)!["extra"] = false;
    },
  ]) {
    expect(checkSet1RelayLock(original, editCandidate(edit))).toEqual([
      expect.stringContaining("successor lock digest"),
      expect.stringContaining("append exactly"),
    ]);
  }
  expect(checkSet1RelayLock(original + "\n", candidate)).toEqual([
    expect.stringContaining("first-authorizing ACT-1A.1 lock digest"),
  ]);
  expect(checkSet1RelayLock(original, candidate + "\n")).toEqual([
    expect.stringContaining("successor lock digest"),
  ]);
});
