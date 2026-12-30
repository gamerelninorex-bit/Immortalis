import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { ARRIVE_LOOK_1_MERGE } from "../support/arrive-look-1-scoped-deltas.ts";
import {
  BUILD_SPEC_IDENTITY,
  CIVIC_INITIAL_FACT_KIND_IDS,
  CIVIC_P0_ACTOR_RULE_ID,
  CIVIC_P0_GIP_RULE_ID,
} from "@immortalis/contracts";
import { CIVIC_P0_HISTORY_SEGMENT, canonicalAdmission } from "@immortalis/engine";
import {
  ACT_1A1_ADMISSION_SPEC_LOCK_SHA256,
  ACT_1A1_ARRIVED_LOOK_SPEC_LOCK_SHA256,
  ACT_1A1_GATHER_OTHERS_SPEC_LOCK_SHA256,
  ACT_1A1_CIVIC_P0_LOCK_CHECKPOINT_SEGMENT,
  ACT_1A1_CIVIC_P0_SPEC_LOCK_SHA256,
  ACT_1A1_CLOSED_LOCK_CHECKPOINT_SEGMENT,
  ACT_1A1_SET_1_R1_SPEC_LOCK_SHA256,
  isAct1A1AdmissionSpecLock,
} from "../../packages/engine/src/pc-collection/rules.ts";
import {
  ACT_SET_1_LOCK_PATH,
  CIVIC_P0_LINEAGE_ROW,
  CIVIC_P0_LOWERING_ROW,
  checkCivicP0Lock,
} from "../../tools/check-civic-p0-lock.ts";
import { ACT_ORIGINAL_LOCK_PATH } from "../../tools/check-set-1-relay-lock.ts";

/**
 * ACT-1B / CIVIC-1A P0: the third F-027 lock successor. The original ACT-1A.1 bytes and the second (SET-1-R1) bytes are preserved exactly;
 * the third lock is the second plus exactly two appended rows. Nothing else in the lock may change, and no other digest is admitted.
 */
const sha256 = (bytes: string) => createHash("sha256").update(bytes).digest("hex");
const original = readFileSync(ACT_ORIGINAL_LOCK_PATH, "utf8");
const second = readFileSync(ACT_SET_1_LOCK_PATH, "utf8");
const third = readFileSync("spec/f027/act-1a1-civic-p0-spec-lock.json.freeze", "utf8");
const fourth = execFileSync("git", ["show", `${ARRIVE_LOOK_1_MERGE}:spec/f027/spec-lock.json`], {
  encoding: "utf8",
});
const fifth = execFileSync(
  "git",
  ["show", "39cf4c9f821e06e594fea85298a1c8d00225c3a5:spec/f027/spec-lock.json"],
  { encoding: "utf8" },
);
const sixth = readFileSync("spec/f027/spec-lock.json", "utf8");
const approved = "3ef0c2e54d0b08743175a5b390c93a2f00a5fecca7a84f288d217943cfe601cf";

type Lock = Record<string, unknown> & {
  design_lineage_successors: Record<string, unknown>[];
  executable_lowerings: Record<string, unknown>[];
};
const editThird = (edit: (lock: Lock) => void) => {
  const lock: Lock = JSON.parse(third);
  edit(lock);
  return JSON.stringify(lock, null, 2) + "\n";
};

it("preserves the original and the SET-1-R1 lock bytes exactly, each under its recorded digest", () => {
  expect(sha256(original)).toBe(ACT_1A1_ADMISSION_SPEC_LOCK_SHA256);
  expect(sha256(second)).toBe(ACT_1A1_SET_1_R1_SPEC_LOCK_SHA256);
  // the original is the bytes of the first authorizing commit; the second is the lock that main carried at this construction's base
  expect(original).toBe(
    execFileSync(
      "git",
      ["show", "2d564b33a559f0e766ebfafdde902ed1aa3adf96:spec/f027/spec-lock.json"],
      { encoding: "utf8" },
    ),
  );
  expect(second).toBe(
    execFileSync(
      "git",
      ["show", "658feb948e5afb120433d4908bbf6d3867855a71:spec/f027/spec-lock.json"],
      { encoding: "utf8" },
    ),
  );
});

it("installs the third lock as the second plus exactly the two approved rows, under its recorded digest", () => {
  expect(sha256(third)).toBe(ACT_1A1_CIVIC_P0_SPEC_LOCK_SHA256);
  expect(BUILD_SPEC_IDENTITY.spec_lock_sha256).toBe(approved);
  expect(checkCivicP0Lock(second, third)).toEqual([]);
  const prior: Lock = JSON.parse(second);
  const next: Lock = JSON.parse(third);
  expect(next.design_lineage_successors).toEqual([
    ...prior.design_lineage_successors,
    CIVIC_P0_LINEAGE_ROW,
  ]);
  expect(next.executable_lowerings).toEqual([...prior.executable_lowerings, CIVIC_P0_LOWERING_ROW]);
  expect(next.design_lineage_successors).toHaveLength(14);
  expect(next.executable_lowerings).toHaveLength(13);
  const rest = (lock: Lock) =>
    Object.fromEntries(
      Object.entries(lock).filter(
        ([key]) => key !== "design_lineage_successors" && key !== "executable_lowerings",
      ),
    );
  expect(rest(next)).toEqual(rest(prior));
});

it("the appended lowering names exactly the two P0 kinds, their rules and the one history suffix", () => {
  expect(CIVIC_P0_LOWERING_ROW.fact_kinds).toEqual([...CIVIC_INITIAL_FACT_KIND_IDS]);
  expect(CIVIC_P0_LOWERING_ROW.rule_map).toEqual({
    [CIVIC_INITIAL_FACT_KIND_IDS[0]]: CIVIC_P0_ACTOR_RULE_ID,
    [CIVIC_INITIAL_FACT_KIND_IDS[1]]: CIVIC_P0_GIP_RULE_ID,
  });
  expect(CIVIC_P0_LOWERING_ROW.history_policy_suffix).toBe(CIVIC_P0_HISTORY_SEGMENT);
  expect(CIVIC_P0_LOWERING_ROW.does_not).toEqual(
    expect.arrayContaining([
      expect.stringContaining("capability close"),
      expect.stringContaining("Temporal trigger"),
      expect.stringContaining("production activation"),
    ]),
  );
});

it("admits exactly the six closed digests and no other", () => {
  for (const digest of [
    ACT_1A1_ADMISSION_SPEC_LOCK_SHA256,
    ACT_1A1_SET_1_R1_SPEC_LOCK_SHA256,
    ACT_1A1_CIVIC_P0_SPEC_LOCK_SHA256,
    ACT_1A1_ARRIVED_LOOK_SPEC_LOCK_SHA256,
    ACT_1A1_GATHER_OTHERS_SPEC_LOCK_SHA256,
    approved,
  ])
    expect(isAct1A1AdmissionSpecLock(digest)).toBe(true);
  expect(sha256(fourth)).toBe(ACT_1A1_ARRIVED_LOOK_SPEC_LOCK_SHA256);
  expect(sha256(fifth)).toBe(ACT_1A1_GATHER_OTHERS_SPEC_LOCK_SHA256);
  expect(sha256(sixth)).toBe(approved);
  const candidate: Lock = JSON.parse(sixth);
  expect(candidate.design_lineage_successors.pop()).toMatchObject({
    id: "TRUST-GM-1-LINEAGE",
    native_pin: "2026-12-28T18:07:03.794Z",
  });
  expect(candidate.executable_lowerings.pop()).toMatchObject({
    id: "TRUST-GM-1-LOWERING",
    native_pin: "2026-12-28T18:07:03.794Z",
  });
  expect(JSON.stringify(candidate, null, 2) + "\n").toBe(fifth);
  expect(new Set([original, second, third, fourth, fifth, sixth].map(sha256)).size).toBe(6);
  for (const unknown of [
    undefined,
    "",
    "0".repeat(64),
    sha256(third + "\n"),
    sha256(second + "\n"),
    sha256(sixth + "\n"),
    sha256(sixth.replace("2026-12-28T18:07:03.794Z", "2026-12-28T18:07:03.795Z")),
    ACT_1A1_CIVIC_P0_SPEC_LOCK_SHA256.toUpperCase(),
    ACT_1A1_CIVIC_P0_SPEC_LOCK_SHA256.slice(1),
  ])
    expect(isAct1A1AdmissionSpecLock(unknown), String(unknown)).toBe(false);
});

it("production composition carries the third-lock checkpoint segment and no civic history segment", () => {
  expect(canonicalAdmission.historyVerificationId).not.toContain(CIVIC_P0_HISTORY_SEGMENT);
  expect(canonicalAdmission.checkpointVerifierId).toContain(
    ACT_1A1_CLOSED_LOCK_CHECKPOINT_SEGMENT + ACT_1A1_CIVIC_P0_LOCK_CHECKPOINT_SEGMENT,
  );
  expect(canonicalAdmission.checkpointVerifierId).not.toContain("CIVIC-P0-SOURCE-VIEW");
});

it("rejects every tampered, reordered, extra, missing or stale lock", () => {
  const edits: Record<string, (l: Lock) => void> = {
    "an extra top-level field": (l) => {
      l["extra"] = true;
    },
    "a removed top-level field": (l) => {
      delete l["frozen_sources"];
    },
    "a dropped lineage row": (l) => {
      l.design_lineage_successors.pop();
    },
    "a dropped lowering row": (l) => {
      l.executable_lowerings.pop();
    },
    "a dropped inherited lineage row": (l) => {
      l.design_lineage_successors.shift();
    },
    "reordered lowerings": (l) => {
      l.executable_lowerings.reverse();
    },
    "a duplicated lowering row": (l) => {
      l.executable_lowerings.push(l.executable_lowerings.at(-1)!);
    },
    "a changed lineage pin": (l) => {
      l.design_lineage_successors.at(-1)!["native_pin"] = "2026-12-14T00:00:00.000Z";
    },
    "a changed lowering pin": (l) => {
      l.executable_lowerings.at(-1)!["native_pin"] = "2026-12-14T00:00:00.000Z";
    },
    "a third fact kind": (l) => {
      (l.executable_lowerings.at(-1)!["fact_kinds"] as string[]).push("named_actor_extra_v1");
    },
    "a changed rule map": (l) => {
      (l.executable_lowerings.at(-1)!["rule_map"] as Record<string, string>)[
        CIVIC_INITIAL_FACT_KIND_IDS[0]
      ] = "OTHER_RULE";
    },
    "a changed history suffix": (l) => {
      l.executable_lowerings.at(-1)!["history_policy_suffix"] = "+CIVIC-P0-SOURCE-V2";
    },
    "a weakened does_not": (l) => {
      (l.executable_lowerings.at(-1)!["does_not"] as string[]).pop();
    },
    "an extra field on the lowering": (l) => {
      l.executable_lowerings.at(-1)!["extra"] = false;
    },
    "a supersession of an earlier lowering": (l) => {
      l.executable_lowerings.at(-3)!["superseded_by"] = "ACT-1B-CIVIC-1A-P0-LOWERING";
    },
    "a changed earlier lowering": (l) => {
      l.executable_lowerings.at(-2)!["precedence"] = "all original-message routes";
    },
  };
  for (const [name, edit] of Object.entries(edits))
    expect(checkCivicP0Lock(second, editThird(edit)), name).toEqual([
      expect.stringContaining("approved third successor lock digest"),
      expect.stringContaining("append exactly the two approved rows"),
    ]);
  // the candidate must be the exact approved bytes; the retained second must be the exact SET-1-R1 bytes
  expect(checkCivicP0Lock(second, third + "\n")).toEqual([
    expect.stringContaining("approved third successor lock digest"),
  ]);
  expect(checkCivicP0Lock(second + "\n", third)).toEqual([
    expect.stringContaining("retained second ACT-1A.1 (SET-1-R1) lock digest changed"),
  ]);
  expect(checkCivicP0Lock(original, third)).toEqual([
    expect.stringContaining("retained second ACT-1A.1 (SET-1-R1) lock digest changed"),
    expect.stringContaining("append exactly the two approved rows"),
  ]);
  // the second lock is not the third: an unmodified second presented as the candidate has the wrong digest
  expect(checkCivicP0Lock(second, second)).toEqual([
    expect.stringContaining("approved third successor lock digest"),
    expect.stringContaining("append exactly the two approved rows"),
  ]);
  expect(checkCivicP0Lock(second, "{")).toEqual([
    expect.stringContaining("approved third successor lock digest"),
    expect.stringContaining("malformed"),
  ]);
});
