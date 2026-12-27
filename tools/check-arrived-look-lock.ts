import { createHash } from "node:crypto";
import {
  ACT_1A1_ARRIVED_LOOK_SPEC_LOCK_SHA256,
  ACT_1A1_CIVIC_P0_SPEC_LOCK_SHA256,
} from "../packages/engine/src/pc-collection/rules.ts";

export const ACT_CIVIC_P0_LOCK_PATH = "spec/f027/act-1a1-civic-p0-spec-lock.json.freeze";

export const ARRIVED_LOOK_LINEAGE_ROW = {
  id: "PC-ARRIVED-LOOK-PREMISE-LINEAGE",
  of_frozen_source: null,
  url: "https://app.notion.com/p/44220af901e08185bfebf9400ecf02d6",
  native_pin: "2026-12-26T02:48:29.169Z",
  sections: [
    "§1 — Active-PC Current-Look After a Settled Arrival — Additive Clauses 9 and 10 — 26 December 2026",
  ],
  status: "DESIGN_RATIFIED",
  executable: false,
  narrows_frozen_pin: false,
  supersedes: null,
  superseded_by: null,
  note: "Section-scoped, ratified design lineage only. It adds clauses 9 and 10 to the 31 October 2026 current-look section for a settled arrival. It is not executable authority and re-pins no page.",
};

export const ARRIVED_LOOK_LOWERING_ROW = {
  id: "PC-ARRIVED-LOOK-WORLD-LOWERING",
  title:
    "IMMORTALIS — F-027 Arrived-Look Source Text v0.1 — Clauses 9–10 and One Executable Lowering — 2026-12-26",
  url: "https://app.notion.com/p/44220af901e08185bfebf9400ecf02d6",
  native_pin: "2026-12-26T02:48:29.169Z",
  section:
    "§2 — Frozen executable lowering: World-State current-look premise after a settled arrival",
  status: "FROZEN_EXECUTABLE_LOWERING",
  executable: true,
  relation: "COMPOSES_WITH",
  composed_with: {
    id: "F-027",
    version: "v1.0",
    package_native_pin: "2026-09-29T00:40:44.707Z",
  },
  cites_design_lineage: ["PC-CURRENT-LOOK-PREMISE-LINEAGE", "PC-ARRIVED-LOOK-PREMISE-LINEAGE"],
  supersedes: null,
  superseded_by: null,
  primary_im: "IM-03",
  fact_kinds: ["world_pc_current_viewing"],
  scope:
    "Only the sealed GM_SCENE_RESOLUTION Referee verdict VIEWING_SUPPORTED for an ordinary LOOK after a settled arrival, at one exact pc_id, canonical observed_at instant and six pinned PC/binding/custody/world/destination-locus/arrival versions, permits the lawful physical owner to publish one sparse, SEALED, create-only world_pc_current_viewing fact with exact ruling provenance. It covers only values whose basis pins the arrival record; PC-CURRENT-LOOK-WORLD-LOWERING governs every other value of the kind. That fact is the owner-published current-viewing feasibility circumstance only. By itself it is not a position, facing, sightline, eye-state, sensory-function, target visibility, source appearance, perception, recipient knowledge or Health fact; a perception decision may establish position for an arrived look only when its references include both this fact and the arrival record it pins.",
  does_not: [
    "does not replace, narrow, supersede or restate any of the 23 frozen F-027 source pins or the original WG/F-014D citations",
    "does not originate new GM-owned physical, position, target-visibility, Health, Epistemic, or intrinsic PC facts",
    "does not enable a legacy reader, a journal cutover, read-either acceptance, or a migration",
    "does not settle historical L5/F014D-6-MAIN, Health S1, H3/D-2, H-07, or live host, named-client and retained-storage acceptance",
    "does not change, narrow or restate PC-CURRENT-LOOK-WORLD-LOWERING or GM-CURRENT-LOOK-SCENE-LOWERING, or the five-version identity of any look that is not an arrived look",
    "does not permit an arrived look before the journey is settled or on the original placement statement, and does not establish faculty, exact spot, distance, sightline, light, open path, hidden things or appearance",
  ],
};

const digest = (bytes: string): string => createHash("sha256").update(bytes).digest("hex");

/** The fourth lock is the exact third lock plus one appended row in each of the two tables. */
export function checkArrivedLookLock(third: string, candidate: string): string[] {
  const errors: string[] = [];
  if (digest(third) !== ACT_1A1_CIVIC_P0_SPEC_LOCK_SHA256)
    errors.push("ARRIVE-LOOK-1: the retained third lock digest changed");
  if (digest(candidate) !== ACT_1A1_ARRIVED_LOOK_SPEC_LOCK_SHA256)
    errors.push("ARRIVE-LOOK-1: candidate does not have the approved fourth lock digest");
  try {
    const expected = JSON.parse(third);
    expected.design_lineage_successors.push(ARRIVED_LOOK_LINEAGE_ROW);
    expected.executable_lowerings.push(ARRIVED_LOOK_LOWERING_ROW);
    if (candidate !== JSON.stringify(expected, null, 2) + "\n")
      errors.push(
        "ARRIVE-LOOK-1: retain every third-lock field and append exactly the two approved rows",
      );
  } catch {
    errors.push("ARRIVE-LOOK-1: the retained third lock is malformed");
  }
  return errors;
}
