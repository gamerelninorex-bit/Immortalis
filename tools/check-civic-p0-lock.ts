import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  ACT_1A1_CIVIC_P0_SPEC_LOCK_SHA256,
  ACT_1A1_SET_1_R1_SPEC_LOCK_SHA256,
  isAct1A1AdmissionSpecLock,
} from "../packages/engine/src/pc-collection/rules.ts";

/** The exact second lock (SET-1-R1), retained byte-for-byte as the only lawful predecessor of the third lock. */
export const ACT_SET_1_LOCK_PATH = "spec/f027/act-1a1-set-1-r1-spec-lock.json.freeze";
const lineageKey = "design_lineage_successors";
const loweringKey = "executable_lowerings";

export const CIVIC_P0_LINEAGE_ROW = {
  id: "ACT-1B-CIVIC-1A-LINEAGE",
  title: "ACT-1B / CIVIC-1A ratified composite v0.1–v0.7",
  url: "https://app.notion.com/p/43620af901e08190af7ce27760f5dfd2",
  native_pin: "2026-12-14T09:10:37.091Z",
  status: "DESIGN_RATIFIED",
  executable: false,
  narrows_frozen_pin: false,
  supersedes: null,
  superseded_by: null,
  of_frozen_source: null,
  sections: [
    "S0/P1/P2 original setup source, actor profile and competence; first-use civic inquiry composite (P0 lowering only)",
  ],
  packet: {
    url: "https://app.notion.com/p/43620af901e08142a4eeeb438122fd15",
    native_pin: "2026-12-14T09:15:21.316Z",
  },
  ratification: "https://app.notion.com/p/43620af901e08142a4eeeb438122fd15",
};

export const CIVIC_P0_LOWERING_ROW = {
  id: "ACT-1B-CIVIC-1A-P0-LOWERING",
  title: "Original source, profile, competence and capability basis — P0 only",
  url: "https://app.notion.com/p/43620af901e081bb9d8fe8e39d0427f9",
  native_pin: "2026-12-14T09:38:37.488Z",
  section: "Sections 1–8; P0 only, later packages expressly held",
  status: "FROZEN_EXECUTABLE_LOWERING",
  executable: true,
  relation: "COMPOSES_WITH",
  composed_with: {
    id: "F-027",
    version: "v1.0",
    package_native_pin: "2026-09-29T00:40:44.707Z",
  },
  cites_design_lineage: ["ACT-1B-CIVIC-1A-LINEAGE"],
  supersedes: null,
  superseded_by: null,
  primary_im: "IM-07",
  composing_im: ["IM-03", "IM-06", "IM-11", "IM-12", "IM-17"],
  fact_kinds: ["named_actor_civic_initial_profile_v1", "gip_civic_initial_competence_v1"],
  rule_map: {
    named_actor_civic_initial_profile_v1: "CIVIC_P0_ACTOR_INITIAL_PROFILE_V1",
    gip_civic_initial_competence_v1: "CIVIC_P0_GIP_INITIAL_COMPETENCE_V1",
  },
  history_policy_suffix: "+CIVIC-P0-SOURCE-V1",
  scope:
    "Isolated T1 only; accepted strict MS setup, signed original source, existing GIP foundation establishment, P1/P2 and existing capability basis without close.",
  does_not: [
    "admit a speech event, access packet, capability close, mandate, governance instrument or permission check",
    "add a Temporal trigger, open transaction, civic fence or general source-lock authority",
    "authorize live trust, production activation, hosting, T2 or T3",
    "change existing ACT-1A.1 or SET-1 behavior",
  ],
  authority_lineage: [
    "https://app.notion.com/p/43620af901e08142a4eeeb438122fd15",
    "https://github.com/gamerelninorex-bit/Immortalis/issues/150#issuecomment-7693473696",
    "https://github.com/gamerelninorex-bit/Immortalis/issues/150#issuecomment-7693870323",
  ],
};

const normalized = (bytes: string): string => bytes.replace(/\r\n/g, "\n");
const digest = (bytes: string): string =>
  createHash("sha256").update(normalized(bytes)).digest("hex");

/** Compare the entire candidate with the only authorized transformation of the second ACT lock. */
export function checkCivicP0Lock(second: string, candidate: string): string[] {
  const errors: string[] = [];
  const secondHash = digest(second);
  const candidateHash = digest(candidate);
  if (secondHash !== ACT_1A1_SET_1_R1_SPEC_LOCK_SHA256 || !isAct1A1AdmissionSpecLock(secondHash))
    errors.push("CIVIC-P0: the retained second ACT-1A.1 (SET-1-R1) lock digest changed");
  if (
    candidateHash === secondHash ||
    candidateHash !== ACT_1A1_CIVIC_P0_SPEC_LOCK_SHA256 ||
    !isAct1A1AdmissionSpecLock(candidateHash)
  )
    errors.push("CIVIC-P0: candidate does not have the approved third successor lock digest");
  try {
    const prior = JSON.parse(second);
    const expected = {
      ...prior,
      [lineageKey]: [...prior[lineageKey], CIVIC_P0_LINEAGE_ROW],
      [loweringKey]: [...prior[loweringKey], CIVIC_P0_LOWERING_ROW],
    };
    if (!isDeepStrictEqual(expected, JSON.parse(candidate)))
      errors.push(
        "CIVIC-P0: lock must retain every second-lock field and ordered row and append exactly the two approved rows",
      );
  } catch {
    errors.push("CIVIC-P0: second or candidate lock is malformed");
  }
  return errors;
}
