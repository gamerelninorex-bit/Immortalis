import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  ACT_1A1_ADMISSION_SPEC_LOCK_SHA256,
  ACT_1A1_SET_1_R1_SPEC_LOCK_SHA256,
  isAct1A1AdmissionSpecLock,
} from "../packages/engine/src/pc-collection/rules.ts";

export const ACT_ORIGINAL_LOCK_PATH = "spec/f027/act-1a1-original-spec-lock.json.freeze";
const lineageKey = "design_lineage_successors";
const loweringKey = "executable_lowerings";

export const SET_1_RELAY_LINEAGE_ROW = {
  id: "SET-1-RELAY-LINEAGE",
  title: "Trusted chat relay as original-message evidence, source amendment v2",
  url: "https://app.notion.com/p/43420af901e081089302f59b56c2b10c",
  native_pin: "2026-12-12T01:04:58.291Z",
  status: "DESIGN_RATIFIED",
  executable: false,
  narrows_frozen_pin: false,
  supersedes: null,
  superseded_by: null,
  of_frozen_source: null,
  sections: ["Strict setup route and reservations R-1 through R-5"],
  packet: {
    url: "https://app.notion.com/p/43420af901e081789d07e365db7c253a",
    native_pin: "2026-12-12T03:43:29.974Z",
  },
  ratification:
    "https://github.com/gamerelninorex-bit/Immortalis/issues/189#issuecomment-7642695030",
  erratum: "https://github.com/gamerelninorex-bit/Immortalis/issues/199#issuecomment-7643042206",
};

export const SET_1_RELAY_LOWERING_ROW = {
  id: "SET-1-RELAY-LOWERING",
  title: "SET-1-R1 relay receipt authority, route guard and bounded T1 lowering",
  url: "https://app.notion.com/p/43420af901e081d49ebfc641578dee49",
  native_pin: "2026-12-12T14:58:33.350Z",
  section: "Sections 2–8, with BLUE's controlling rider and the effective scope amendment",
  status: "FROZEN_EXECUTABLE_LOWERING",
  executable: true,
  relation: "COMPOSES_WITH",
  composed_with: { id: "F-027", version: "v1.0", package_native_pin: "2026-09-29T00:40:44.707Z" },
  cites_design_lineage: ["SET-1-RELAY-LINEAGE"],
  supersedes: null,
  superseded_by: null,
  primary_im: "IM-03",
  fact_kinds: ["initial_setup_input"],
  owner: "world_state",
  facet: "world_initial_setup",
  rule: "INITIAL_SETUP_INPUT_MS_V3_RELAY_V2_RULE",
  receipt: {
    format: "chat-relay-receipt",
    format_version: 1,
    signature: "Ed25519 over canonical JSON body",
    proof: "SHA-256 of canonical JSON envelope shared by author and chronology",
  },
  history_policy: "+SET-1-R1-RELAY-AUTHORITY-V1",
  precedence:
    "The CORE_V9 original-message exclusion is lifted only for the adopted strict MS v3 relay Input with a v2 chronology and independently verified receipt. All other CORE_V9 exclusions retain effect.",
  does_not: [
    "select production trust, credentials, durable receipt custody or hosting",
    "change an evidence grade, fact kind, existing citation, origin rule or downstream consumer",
    "qualify phone, Workshop, T2 or T3",
  ],
  authority_lineage: [
    "https://github.com/gamerelninorex-bit/Immortalis/issues/199#issuecomment-7643721920",
    "https://github.com/gamerelninorex-bit/Immortalis/issues/199#issuecomment-7654263622",
    "https://github.com/gamerelninorex-bit/Immortalis/issues/201#issuecomment-7655148188",
    "https://github.com/gamerelninorex-bit/Immortalis/issues/199#issuecomment-7654335385",
    "https://github.com/gamerelninorex-bit/Immortalis/issues/201#issuecomment-7661405823",
  ],
};

const normalized = (bytes: string): string => bytes.replace(/\r\n/g, "\n");
const digest = (bytes: string): string =>
  createHash("sha256").update(normalized(bytes)).digest("hex");

/** Compare the entire candidate with the only authorized transformation of the first ACT lock. */
export function checkSet1RelayLock(original: string, candidate: string): string[] {
  const errors: string[] = [];
  const originalHash = digest(original);
  const candidateHash = digest(candidate);
  if (
    originalHash !== ACT_1A1_ADMISSION_SPEC_LOCK_SHA256 ||
    !isAct1A1AdmissionSpecLock(originalHash)
  )
    errors.push("SET-1-R1: the retained first-authorizing ACT-1A.1 lock digest changed");
  if (
    candidateHash === originalHash ||
    candidateHash !== ACT_1A1_SET_1_R1_SPEC_LOCK_SHA256 ||
    !isAct1A1AdmissionSpecLock(candidateHash)
  )
    errors.push("SET-1-R1: candidate does not have the approved successor lock digest");
  try {
    const prior = JSON.parse(original);
    const expected = {
      ...prior,
      [lineageKey]: [...prior[lineageKey], SET_1_RELAY_LINEAGE_ROW],
      [loweringKey]: [...prior[loweringKey], SET_1_RELAY_LOWERING_ROW],
    };
    if (!isDeepStrictEqual(expected, JSON.parse(candidate)))
      errors.push(
        "SET-1-R1: lock must retain every original field and ordered row and append exactly the two approved rows",
      );
  } catch {
    errors.push("SET-1-R1: original or candidate lock is malformed");
  }
  return errors;
}
