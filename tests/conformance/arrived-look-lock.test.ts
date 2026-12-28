import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { ARRIVE_LOOK_1_MERGE } from "../support/arrive-look-1-scoped-deltas.ts";
import { expect, it } from "vitest";
import { WORLD_PC_ARRIVED_VIEWING_RULE } from "../../packages/engine/src/owners/registry.ts";
import {
  ACT_CIVIC_P0_LOCK_PATH,
  ARRIVED_LOOK_LINEAGE_ROW,
  ARRIVED_LOOK_LOWERING_ROW,
  checkArrivedLookLock,
} from "../../tools/check-arrived-look-lock.ts";

const third = readFileSync(ACT_CIVIC_P0_LOCK_PATH, "utf8");
const fourth = execFileSync("git", ["show", `${ARRIVE_LOOK_1_MERGE}:spec/f027/spec-lock.json`], {
  encoding: "utf8",
});

it("retains the approved base's third lock and appends the exact fourth-lock rows", () => {
  expect(third).toBe(
    execFileSync(
      "git",
      ["show", "5fe12127dfaf696bc6b55465289c12493550edbb:spec/f027/spec-lock.json"],
      { encoding: "utf8" },
    ),
  );
  expect(checkArrivedLookLock(third, fourth)).toEqual([]);
  expect(WORLD_PC_ARRIVED_VIEWING_RULE).toMatchObject({
    artifact: ARRIVED_LOOK_LOWERING_ROW.url,
    native_pin: ARRIVED_LOOK_LOWERING_ROW.native_pin,
    clause: ARRIVED_LOOK_LOWERING_ROW.section,
  });
});

const tables = [
  ["design_lineage_successors", ARRIVED_LOOK_LINEAGE_ROW],
  ["executable_lowerings", ARRIVED_LOOK_LOWERING_ROW],
] as const;

for (const [table, row] of tables) {
  it.each(Object.keys(row))(`rejects deleting the %s field of the new ${table} row`, (key) => {
    const lock: Record<string, Record<string, unknown>[]> = JSON.parse(fourth);
    delete lock[table]!.at(-1)![key];
    expect(checkArrivedLookLock(third, JSON.stringify(lock, null, 2) + "\n")).toContain(
      "ARRIVE-LOOK-1: retain every third-lock field and append exactly the two approved rows",
    );
  });
}

it.each(["operation", "does_not", "cites_design_lineage"])(
  "rejects extra or reordered %s",
  (key) => {
    const lock = JSON.parse(fourth);
    const row = lock.executable_lowerings.at(-1);
    if (key === "operation") row[key] = "GM_SCENE_RESOLUTION";
    else row[key].reverse();
    expect(checkArrivedLookLock(third, JSON.stringify(lock, null, 2) + "\n")).toContain(
      "ARRIVE-LOOK-1: retain every third-lock field and append exactly the two approved rows",
    );
  },
);
