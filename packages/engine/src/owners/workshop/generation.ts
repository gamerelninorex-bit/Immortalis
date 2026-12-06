import {
  GM_WAIT_IF6B_FORWARD_ATTACHMENT_SEGMENT,
  GM_WAIT_IF6B_NEXT_ENROLMENT_SEGMENT,
  GM_WAIT_IF6B_QUIET_AFTERMATH_SEGMENT,
  GM_WAIT_IF6B_QUIET_SEAL_SEGMENT,
  type SourceRef,
} from "@immortalis/contracts";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../gm-wait-catalogue-current.ts";
import { canonicalEqual } from "../../hash.ts";

/**
 * F-014B replay prerequisite: the BOUNDED original-policy resolver for workshop owner history.
 *
 * A workshop owner fact embeds the policy it was published under (`history_verification_id` + `catalogue_sha256`). The original
 * historical verifier must judge a recorded fact by THAT policy, never by whatever policy the replaying build calls current,
 * and never by a pair it merely finds written in the journal. So the policy a recorded lineage was written under is selected
 * by EXACT RECOMPUTATION against a finite, versioned registry, once, at the lineage's first policy-bearing charter; every later
 * group of the lineage is then judged under that bound generation.
 *
 *   - FINITE: a registry entry is a frozen literal plus a frozen recipe in this file. Nothing is parsed out of a recorded string
 *     and nothing is stripped from one; a recorded pair that no entry recomputes to is refused, not interpreted.
 *   - EXACT: an entry's identity is recomputed from the constructed inputs (profile digest, notice-source identity, economy-draft
 *     flag, choice-source identity, terminal IF-6b policy) and its catalogue digest is a literal.
 *   - BOUND: the selection is a function of the committed charter alone. A later group cannot switch generation.
 *   - ORIGINAL ONLY: this resolves how a RECORDED lineage is judged. A live commit is judged under the CURRENT generation only, so
 *     historical selection never grants a capability a later generation introduced and never migrates a lineage.
 *
 * Checkpoint reuse uses the resolver's separate verifier identity. The recorded lineage is never changed to invalidate a cache.
 */

/** A policy as a workshop owner fact records it, selected and exact. */
export interface WorkshopPolicyBinding {
  readonly historyId: string;
  readonly catalogueSha256: string;
}
/**
 * What a derivation needs to spell its policy. A bare string is the identity published under the CURRENT catalogue (every
 * pre-existing caller); an object is an exact selected pair.
 */
export type WorkshopHistoryRef = string | WorkshopPolicyBinding;
export const workshopHistoryIdOf = (h: WorkshopHistoryRef): string =>
  typeof h === "string" ? h : h.historyId;
export const workshopCatalogueOf = (h: WorkshopHistoryRef): string =>
  typeof h === "string" ? GM_WAIT_CATALOGUE_CURRENT_SHA256 : h.catalogueSha256;

/** The constructed inputs a workshop identity is spelled from. Every field is a value the admission was built with. */
export interface WorkshopIdentityInputs {
  /** the composed shared history identity (S-4 .. W2 segments) before any workshop segment */
  readonly base: string;
  readonly profileSha256: string;
  /** the verification identity of the notice source, when one is installed */
  readonly noticeVerificationId?: string;
  readonly laneX?: {
    readonly economyDraft: boolean;
    /** sha256Canonical of the choice source's verification identity, when one is installed */
    readonly choiceSha256?: string;
  };
}

export interface WorkshopGeneration {
  readonly id: string;
  readonly catalogueSha256: string;
  readonly identity: (inputs: WorkshopIdentityInputs) => string;
  readonly economyClass?: "ECONOMY_REALIZED_ACCESS_FORWARD";
}

/** The terminal IF-6b historical-verifier segment as G0 spelled it. A frozen literal, deliberately NOT the live constant. */
export const WORKSHOP_G0_IF6B_POLICY = "F-014B-IF-6b-D2-AD5@2026-11-23T11:42:34.869Z";
/** The workshop catalogue digest G0 published under (the catalogue pointer at main d0bcb615). A frozen literal. */
export const WORKSHOP_G0_CATALOGUE_SHA256 =
  "81f6ccda0499b45c113c91f2c547892299d587da54e8777425f5fd8e61b6212d";

/** The shared spelling of a workshop identity; a generation differs only in the terminal policy segments it passes. */
export function composeWorkshopIdentity(
  inputs: WorkshopIdentityInputs,
  terminal: {
    readonly if6bPolicy: string;
    readonly economyForwardSegment?: string;
    /** G1: the ordinary quiet seal exists only under this segment, which sits immediately before the terminal IF-6b segment */
    readonly quietSealSegment?: string;
    /** WAIT-4A.1: the quiet aftermath (World-State terminal) exists only under this segment, immediately before the G1 segment */
    readonly quietAftermathSegment?: string;
    /** WAIT-4A.2a: the next enrolment after a settled quiet wait exists only under this segment, immediately before the quiet-aftermath segment */
    readonly nextEnrolmentSegment?: string;
    /** WAIT-4A.2b: the genuine Production cue is attached to the OPEN X (no copied-time notice object) only under this segment, immediately before the next-enrolment segment */
    readonly forwardAttachmentSegment?: string;
  },
): string {
  const workshopId = `${inputs.base}+B3-WORKSHOP-OWNER-V1:${inputs.profileSha256}${
    inputs.noticeVerificationId !== undefined ? `:${inputs.noticeVerificationId}` : ""
  }`;
  if (!inputs.laneX) return workshopId;
  return (
    workshopId +
    (!terminal.economyForwardSegment && inputs.laneX.economyDraft
      ? "+FIXTURE-ECONOMY-REALIZATION-DRAFT-V1"
      : "") +
    (inputs.laneX.choiceSha256 !== undefined ? "+B3-CHOICE:" + inputs.laneX.choiceSha256 : "") +
    (terminal.economyForwardSegment ?? "") +
    (terminal.forwardAttachmentSegment ?? "") +
    (terminal.nextEnrolmentSegment ?? "") +
    (terminal.quietAftermathSegment ?? "") +
    (terminal.quietSealSegment ?? "") +
    "+" +
    terminal.if6bPolicy
  );
}

/**
 * G0's shared base: the composed history identity main `d0bcb615` spelled for the fixture admission, BEFORE any workshop segment. Frozen as a literal so a later
 * change to a shared segment constant or to `composeWorkshopIdentity` cannot move what G0 recomputes; a new base is a new generation, never an edit here.
 */
export const WORKSHOP_G0_FIXTURE_BASE =
  "R1-stage-one-v1.1@2026-10-23T09:27:39.157Z+S1-P1@2026-10-23T12:26:49.599Z+GM-INITIAL-BOOTSTRAP-V9@2026-11-01T12:13:53.634Z+C1C2-V0.4@2026-11-03T00:51:23.053Z+INITIAL_LOCALITY_PARSER_V2+INITIAL_LOCALITY_PROVENANCE_V1+fixture-evidence-t1+MS-SETUP-V08@2026-11-09T00:43:08.394Z+MS_ACTOR_PARSER_V1+ROADBED-FREIGHT-FI@2026-11-13T06:14:52.876Z+S4-INITIAL-LEDGER@2026-11-15T13:54:22.606Z/2026-11-15T14:02:45.229Z+BRIEF@2026-11-17T04:59:46.616Z+POPULATION-STAGE-AUTHORITY-V2+CAL-TIME-T1-CLOCK-ORIGIN@2026-11-18T22:23:26.085Z+MS-V3-CLOCK-STEP-B2-ORIGIN+GM-WAIT-W2-CUSTODY-V1@2026-11-22T17:48:36.869Z";

/**
 * G0: the recipe and catalogue main published workshop history under at d0bcb615. Frozen and SELF-CONTAINED: its own base literal and its own inline
 * composition (not `composeWorkshopIdentity`, not the caller's `inputs.base`). Only these variants exist, and only the inputs below choose among them:
 * the notice-source tail, then (Lane X only) the draft-economy flag, the choice-source tail and the terminal IF-6b segment. It has no economy-forward, no
 * quiet-seal and no stage-policy variant, so a historical selection can grant none of them.
 */
export const WORKSHOP_GENERATION_G0: WorkshopGeneration = Object.freeze({
  id: "G0",
  catalogueSha256: WORKSHOP_G0_CATALOGUE_SHA256,
  identity: (inputs: WorkshopIdentityInputs) => {
    const workshopId = `${WORKSHOP_G0_FIXTURE_BASE}+B3-WORKSHOP-OWNER-V1:${inputs.profileSha256}${
      inputs.noticeVerificationId !== undefined ? `:${inputs.noticeVerificationId}` : ""
    }`;
    if (!inputs.laneX) return workshopId;
    return (
      workshopId +
      (inputs.laneX.economyDraft ? "+FIXTURE-ECONOMY-REALIZATION-DRAFT-V1" : "") +
      (inputs.laneX.choiceSha256 !== undefined ? "+B3-CHOICE:" + inputs.laneX.choiceSha256 : "") +
      "+" +
      WORKSHOP_G0_IF6B_POLICY
    );
  },
});

/** The exact pair accepted on main d311bcff (#149) used G0's frozen recipe with a different catalogue. */
export const WORKSHOP_GENERATION_149: WorkshopGeneration = Object.freeze({
  id: "G0_RESOLVER_149",
  catalogueSha256: "f7a4b7ee4094fdf8efa3d17a2f9ee4d3bea36114ce227c6e839489dd10ab9948",
  identity: WORKSHOP_GENERATION_G0.identity,
});

/** The catalogue digest accepted with B3-E (#146, merged at main 7b446df8) for BOTH its draft class and its forward class. A frozen literal. */
export const WORKSHOP_B3E_CATALOGUE_SHA256 =
  "737ad89cf3acb76ee65b16d0c4023f89c1100ecfe4b8e4ddd2d280097b269f0f";
/** The Economy-forward class segment exactly as #146 accepted it. A frozen literal, deliberately NOT the live constant. */
export const WORKSHOP_B3E_FORWARD_SEGMENT =
  "+B3-E-ECONOMY-REALIZED-ACCESS@2026-11-26T23:22:06.437Z";

/** #146's accepted DRAFT-class generation: G0's frozen recipe under the B3-E catalogue. It carries no forward class and no quiet-seal segment. */
export const WORKSHOP_GENERATION_B3E_DRAFT: WorkshopGeneration = Object.freeze({
  id: "B3E_DRAFT_146",
  catalogueSha256: WORKSHOP_B3E_CATALOGUE_SHA256,
  identity: WORKSHOP_GENERATION_G0.identity,
});

/**
 * #146's accepted FORWARD-class generation, frozen and self-contained: G0's literal base, the draft flag dropped, the choice tail, the forward segment
 * as #146 spelled it and the G0 terminal IF-6b segment. Its class authority is its own `economyClass`: only a forward-class admission lists it, so a
 * draft-class build cannot select it and a forward-class build cannot select any draft entry.
 */
export const WORKSHOP_GENERATION_B3E_FORWARD: WorkshopGeneration = Object.freeze({
  id: "B3E_FORWARD_146",
  catalogueSha256: WORKSHOP_B3E_CATALOGUE_SHA256,
  economyClass: "ECONOMY_REALIZED_ACCESS_FORWARD",
  identity: (inputs: WorkshopIdentityInputs) => {
    const workshopId = `${WORKSHOP_G0_FIXTURE_BASE}+B3-WORKSHOP-OWNER-V1:${inputs.profileSha256}${
      inputs.noticeVerificationId !== undefined ? `:${inputs.noticeVerificationId}` : ""
    }`;
    if (!inputs.laneX) return workshopId;
    return (
      workshopId +
      (inputs.laneX.choiceSha256 !== undefined ? "+B3-CHOICE:" + inputs.laneX.choiceSha256 : "") +
      WORKSHOP_B3E_FORWARD_SEGMENT +
      "+" +
      WORKSHOP_G0_IF6B_POLICY
    );
  },
});

/** The catalogue digest G1 (#148, merged at main e866082) published under. A frozen literal. */
export const WORKSHOP_G1_CATALOGUE_SHA256 =
  "6d343dec87934ffba04607a2ebef58e8a101cada9f75245eac142980daf84e24";
/** The G1 quiet-seal segment exactly as #148 accepted it. A frozen literal, deliberately NOT the live constant. */
export const WORKSHOP_G1_QUIET_SEAL_SEGMENT = "+G1-QUIET-SEAL-V1@2026-11-26T23:55:57.797Z";

/**
 * #148's accepted DRAFT-class generation (main e866082), frozen and self-contained: G0's literal base, the draft flag, the choice tail, the G1 quiet-seal
 * segment as #148 spelled it and the G0 terminal IF-6b segment. It carries NO quiet aftermath: a lineage chartered under it replays the ordinary quiet seal
 * and the old refused World-State terminal exactly as before, and a build refuses new live writes under it.
 */
export const WORKSHOP_GENERATION_G1_DRAFT: WorkshopGeneration = Object.freeze({
  id: "G1_DRAFT_148",
  catalogueSha256: WORKSHOP_G1_CATALOGUE_SHA256,
  identity: (inputs: WorkshopIdentityInputs) => {
    const workshopId = `${WORKSHOP_G0_FIXTURE_BASE}+B3-WORKSHOP-OWNER-V1:${inputs.profileSha256}${
      inputs.noticeVerificationId !== undefined ? `:${inputs.noticeVerificationId}` : ""
    }`;
    if (!inputs.laneX) return workshopId;
    return (
      workshopId +
      (inputs.laneX.economyDraft ? "+FIXTURE-ECONOMY-REALIZATION-DRAFT-V1" : "") +
      (inputs.laneX.choiceSha256 !== undefined ? "+B3-CHOICE:" + inputs.laneX.choiceSha256 : "") +
      WORKSHOP_G1_QUIET_SEAL_SEGMENT +
      "+" +
      WORKSHOP_G0_IF6B_POLICY
    );
  },
});

/** #148's accepted FORWARD-class generation (main e866082), frozen and self-contained, with its own class authority. */
export const WORKSHOP_GENERATION_G1_FORWARD: WorkshopGeneration = Object.freeze({
  id: "G1_FORWARD_148",
  catalogueSha256: WORKSHOP_G1_CATALOGUE_SHA256,
  economyClass: "ECONOMY_REALIZED_ACCESS_FORWARD",
  identity: (inputs: WorkshopIdentityInputs) => {
    const workshopId = `${WORKSHOP_G0_FIXTURE_BASE}+B3-WORKSHOP-OWNER-V1:${inputs.profileSha256}${
      inputs.noticeVerificationId !== undefined ? `:${inputs.noticeVerificationId}` : ""
    }`;
    if (!inputs.laneX) return workshopId;
    return (
      workshopId +
      (inputs.laneX.choiceSha256 !== undefined ? "+B3-CHOICE:" + inputs.laneX.choiceSha256 : "") +
      WORKSHOP_B3E_FORWARD_SEGMENT +
      WORKSHOP_G1_QUIET_SEAL_SEGMENT +
      "+" +
      WORKSHOP_G0_IF6B_POLICY
    );
  },
});

/** The catalogue digest #152 (WAIT-4A.1, merged at main 5d52b82) published under. A frozen literal. */
export const WORKSHOP_4A1_CATALOGUE_SHA256 =
  "77158b1d13be14b7df00a58297e8413021c463e20d3a8542f38e8f9a8bf633f8";
/** The WAIT-4A.1 quiet-aftermath segment exactly as #152 accepted it. A frozen literal, deliberately NOT the live constant. */
export const WORKSHOP_4A1_QUIET_AFTERMATH_SEGMENT =
  "+WAIT-4A1-QUIET-AFTERMATH-V1@2026-11-28T15:14:39.412Z";

/**
 * #152's accepted DRAFT-class generation (main 5d52b82), frozen and self-contained: G0's literal base, the draft flag, the choice tail, the WAIT-4A.1
 * quiet-aftermath segment and the G1 quiet-seal segment as #152 spelled them and the G0 terminal IF-6b segment. It carries NO next-enrolment segment: a
 * lineage chartered under it replays the quiet seal and the quiet terminal exactly as before, and a build refuses a next enrolment under it.
 */
export const WORKSHOP_GENERATION_4A1_DRAFT: WorkshopGeneration = Object.freeze({
  id: "WAIT_4A1_DRAFT_152",
  catalogueSha256: WORKSHOP_4A1_CATALOGUE_SHA256,
  identity: (inputs: WorkshopIdentityInputs) => {
    const workshopId = `${WORKSHOP_G0_FIXTURE_BASE}+B3-WORKSHOP-OWNER-V1:${inputs.profileSha256}${
      inputs.noticeVerificationId !== undefined ? `:${inputs.noticeVerificationId}` : ""
    }`;
    if (!inputs.laneX) return workshopId;
    return (
      workshopId +
      (inputs.laneX.economyDraft ? "+FIXTURE-ECONOMY-REALIZATION-DRAFT-V1" : "") +
      (inputs.laneX.choiceSha256 !== undefined ? "+B3-CHOICE:" + inputs.laneX.choiceSha256 : "") +
      WORKSHOP_4A1_QUIET_AFTERMATH_SEGMENT +
      WORKSHOP_G1_QUIET_SEAL_SEGMENT +
      "+" +
      WORKSHOP_G0_IF6B_POLICY
    );
  },
});

/** #152's accepted FORWARD-class generation (main 5d52b82), frozen and self-contained, with its own class authority. */
export const WORKSHOP_GENERATION_4A1_FORWARD: WorkshopGeneration = Object.freeze({
  id: "WAIT_4A1_FORWARD_152",
  catalogueSha256: WORKSHOP_4A1_CATALOGUE_SHA256,
  economyClass: "ECONOMY_REALIZED_ACCESS_FORWARD",
  identity: (inputs: WorkshopIdentityInputs) => {
    const workshopId = `${WORKSHOP_G0_FIXTURE_BASE}+B3-WORKSHOP-OWNER-V1:${inputs.profileSha256}${
      inputs.noticeVerificationId !== undefined ? `:${inputs.noticeVerificationId}` : ""
    }`;
    if (!inputs.laneX) return workshopId;
    return (
      workshopId +
      (inputs.laneX.choiceSha256 !== undefined ? "+B3-CHOICE:" + inputs.laneX.choiceSha256 : "") +
      WORKSHOP_B3E_FORWARD_SEGMENT +
      WORKSHOP_4A1_QUIET_AFTERMATH_SEGMENT +
      WORKSHOP_G1_QUIET_SEAL_SEGMENT +
      "+" +
      WORKSHOP_G0_IF6B_POLICY
    );
  },
});

/** The catalogue digest #153 (WAIT-4A.2a, merged at main d475229) published under. A frozen literal. */
export const WORKSHOP_4A2A_CATALOGUE_SHA256 =
  "1dd0d3cd037383dc5964e0dbc4288acde002b80b4b7b5e79767c77c654976574";
/** The WAIT-4A.2a next-enrolment segment exactly as #153 accepted it. A frozen literal, deliberately NOT the live constant. */
export const WORKSHOP_4A2A_NEXT_ENROLMENT_SEGMENT =
  "+WAIT-4A2A-NEXT-ENROLMENT-V1@2026-11-29T08:58:21.833Z";

/**
 * #153's accepted DRAFT-class generation (main d475229), frozen and self-contained: G0's literal base, the draft flag, the choice tail, the WAIT-4A.2a
 * next-enrolment segment, the WAIT-4A.1 quiet-aftermath segment and the G1 quiet-seal segment as #153 spelled them and the G0 terminal IF-6b segment. It
 * carries NO forward attachment: a lineage chartered under it replays exactly as before, keeps the copied-time notice object it registered, and a build
 * refuses every new live write under it.
 */
export const WORKSHOP_GENERATION_4A2A_DRAFT: WorkshopGeneration = Object.freeze({
  id: "WAIT_4A2A_DRAFT_153",
  catalogueSha256: WORKSHOP_4A2A_CATALOGUE_SHA256,
  identity: (inputs: WorkshopIdentityInputs) => {
    const workshopId = `${WORKSHOP_G0_FIXTURE_BASE}+B3-WORKSHOP-OWNER-V1:${inputs.profileSha256}${
      inputs.noticeVerificationId !== undefined ? `:${inputs.noticeVerificationId}` : ""
    }`;
    if (!inputs.laneX) return workshopId;
    return (
      workshopId +
      (inputs.laneX.economyDraft ? "+FIXTURE-ECONOMY-REALIZATION-DRAFT-V1" : "") +
      (inputs.laneX.choiceSha256 !== undefined ? "+B3-CHOICE:" + inputs.laneX.choiceSha256 : "") +
      WORKSHOP_4A2A_NEXT_ENROLMENT_SEGMENT +
      WORKSHOP_4A1_QUIET_AFTERMATH_SEGMENT +
      WORKSHOP_G1_QUIET_SEAL_SEGMENT +
      "+" +
      WORKSHOP_G0_IF6B_POLICY
    );
  },
});

/** #153's accepted FORWARD-class generation (main d475229), frozen and self-contained, with its own class authority. */
export const WORKSHOP_GENERATION_4A2A_FORWARD: WorkshopGeneration = Object.freeze({
  id: "WAIT_4A2A_FORWARD_153",
  catalogueSha256: WORKSHOP_4A2A_CATALOGUE_SHA256,
  economyClass: "ECONOMY_REALIZED_ACCESS_FORWARD",
  identity: (inputs: WorkshopIdentityInputs) => {
    const workshopId = `${WORKSHOP_G0_FIXTURE_BASE}+B3-WORKSHOP-OWNER-V1:${inputs.profileSha256}${
      inputs.noticeVerificationId !== undefined ? `:${inputs.noticeVerificationId}` : ""
    }`;
    if (!inputs.laneX) return workshopId;
    return (
      workshopId +
      (inputs.laneX.choiceSha256 !== undefined ? "+B3-CHOICE:" + inputs.laneX.choiceSha256 : "") +
      WORKSHOP_B3E_FORWARD_SEGMENT +
      WORKSHOP_4A2A_NEXT_ENROLMENT_SEGMENT +
      WORKSHOP_4A1_QUIET_AFTERMATH_SEGMENT +
      WORKSHOP_G1_QUIET_SEAL_SEGMENT +
      "+" +
      WORKSHOP_G0_IF6B_POLICY
    );
  },
});

/** The accepted WAIT-4A.2b pair on main cc9bcb9, before the ACT-1A.1 catalogue was composed with it. */
export const WORKSHOP_4A2B_CATALOGUE_SHA256 =
  "8558e57dd554eda3d34f9cd62e3dab797a29d4eb80c131be1d7cf365c1ed4e09";
const WORKSHOP_4A2B_FORWARD_ATTACHMENT_SEGMENT =
  "+WAIT-4A2B-FORWARD-ATTACHMENT-V1@2026-11-29T14:12:41.300Z";

function workshop4a2bIdentity(inputs: WorkshopIdentityInputs, forward: boolean): string {
  const workshopId = `${WORKSHOP_G0_FIXTURE_BASE}+B3-WORKSHOP-OWNER-V1:${inputs.profileSha256}${
    inputs.noticeVerificationId !== undefined ? `:${inputs.noticeVerificationId}` : ""
  }`;
  if (!inputs.laneX) return workshopId;
  return (
    workshopId +
    (!forward && inputs.laneX.economyDraft ? "+FIXTURE-ECONOMY-REALIZATION-DRAFT-V1" : "") +
    (inputs.laneX.choiceSha256 !== undefined ? "+B3-CHOICE:" + inputs.laneX.choiceSha256 : "") +
    (forward ? WORKSHOP_B3E_FORWARD_SEGMENT : "") +
    WORKSHOP_4A2B_FORWARD_ATTACHMENT_SEGMENT +
    WORKSHOP_4A2A_NEXT_ENROLMENT_SEGMENT +
    WORKSHOP_4A1_QUIET_AFTERMATH_SEGMENT +
    WORKSHOP_G1_QUIET_SEAL_SEGMENT +
    "+" +
    WORKSHOP_G0_IF6B_POLICY
  );
}

export const WORKSHOP_GENERATION_4A2B_DRAFT: WorkshopGeneration = Object.freeze({
  id: "WAIT_4A2B_DRAFT_155",
  catalogueSha256: WORKSHOP_4A2B_CATALOGUE_SHA256,
  identity: (inputs: WorkshopIdentityInputs) => workshop4a2bIdentity(inputs, false),
});

export const WORKSHOP_GENERATION_4A2B_FORWARD: WorkshopGeneration = Object.freeze({
  id: "WAIT_4A2B_FORWARD_155",
  catalogueSha256: WORKSHOP_4A2B_CATALOGUE_SHA256,
  economyClass: "ECONOMY_REALIZED_ACCESS_FORWARD",
  identity: (inputs: WorkshopIdentityInputs) => workshop4a2bIdentity(inputs, true),
});

/** The two accepted Workshop classes used the same identity recipes on main 36355b6,
 * with the combined ACT-1A.1 catalogue. Retain those exact pairs when the catalogue advances. */
const WORKSHOP_158_CATALOGUE_SHA256 =
  "03a63ef880710c72fa59e6a61c335f3bcb47250b00d6daffa3961025898911ad";

export const WORKSHOP_GENERATION_158_DRAFT: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_DRAFT,
  id: "PEOPLE_1A_DRAFT_158",
  catalogueSha256: WORKSHOP_158_CATALOGUE_SHA256,
});

export const WORKSHOP_GENERATION_158_FORWARD: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_FORWARD,
  id: "PEOPLE_1A_FORWARD_158",
  catalogueSha256: WORKSHOP_158_CATALOGUE_SHA256,
});

/** The two lane heads kept the 4A.2b identity recipes and published their own catalogues. */
const WORKSHOP_159_CATALOGUE_SHA256 =
  "a17fe6c2507bdba0091ef1c4e493bf33fc5259be28cd6d3c368210d6929cfb8d";
const WORKSHOP_160_PRE_RECONCILIATION_CATALOGUE_SHA256 =
  "3b14a6179033c74bd778bea199130d62e93e303724e2cb873c1d36c7a1aa4cd5";

export const WORKSHOP_GENERATION_159_DRAFT: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_DRAFT,
  id: "WAIT_4B1_DRAFT_159",
  catalogueSha256: WORKSHOP_159_CATALOGUE_SHA256,
});

export const WORKSHOP_GENERATION_159_FORWARD: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_FORWARD,
  id: "WAIT_4B1_FORWARD_159",
  catalogueSha256: WORKSHOP_159_CATALOGUE_SHA256,
});

export const WORKSHOP_GENERATION_160_DRAFT: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_DRAFT,
  id: "PEOPLE_1B_DRAFT_160",
  catalogueSha256: WORKSHOP_160_PRE_RECONCILIATION_CATALOGUE_SHA256,
});

export const WORKSHOP_GENERATION_160_FORWARD: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_FORWARD,
  id: "PEOPLE_1B_FORWARD_160",
  catalogueSha256: WORKSHOP_160_PRE_RECONCILIATION_CATALOGUE_SHA256,
});

/** The integrated #160 main published both existing Workshop classes under this combined catalogue. */
const WORKSHOP_160_INTEGRATED_CATALOGUE_SHA256 =
  "18bca062afb8b8c92fdf028069fec33111fc2bbbf6146bbc718739976b54683e";

const WORKSHOP_GENERATION_160_INTEGRATED_DRAFT: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_DRAFT,
  id: "PEOPLE_1B_INTEGRATED_DRAFT_160",
  catalogueSha256: WORKSHOP_160_INTEGRATED_CATALOGUE_SHA256,
});

const WORKSHOP_GENERATION_160_INTEGRATED_FORWARD: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_FORWARD,
  id: "PEOPLE_1B_INTEGRATED_FORWARD_160",
  catalogueSha256: WORKSHOP_160_INTEGRATED_CATALOGUE_SHA256,
});

/** The integrated SOC-1A (#162) main published both existing Workshop classes under this combined catalogue; both classes kept the 4.2b identity recipes. */
const WORKSHOP_162_INTEGRATED_CATALOGUE_SHA256 =
  "496661454a9db720aef976430d10cb7c4a67ab152ecd56cc0ba9e4d06b733825";

const WORKSHOP_GENERATION_162_INTEGRATED_DRAFT: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_DRAFT,
  id: "SOC_1A_INTEGRATED_DRAFT_162",
  catalogueSha256: WORKSHOP_162_INTEGRATED_CATALOGUE_SHA256,
});

const WORKSHOP_GENERATION_162_INTEGRATED_FORWARD: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_FORWARD,
  id: "SOC_1A_INTEGRATED_FORWARD_162",
  catalogueSha256: WORKSHOP_162_INTEGRATED_CATALOGUE_SHA256,
});

/** Main 1d734c6 used the 4A.2b identities for both classes under this exact catalogue. */
const WORKSHOP_PRE_HEALTH_G_CATALOGUE_SHA256 =
  "1e4e1913b51cf7a24796c9489717784f151712f67d9b83a2b0fae748f8b1b18f";
const WORKSHOP_PRE_HEALTH_G_DRAFT: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_DRAFT,
  id: "PRE_HEALTH_G_DRAFT",
  catalogueSha256: WORKSHOP_PRE_HEALTH_G_CATALOGUE_SHA256,
});
const WORKSHOP_PRE_HEALTH_G_FORWARD: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_FORWARD,
  id: "PRE_HEALTH_G_FORWARD",
  catalogueSha256: WORKSHOP_PRE_HEALTH_G_CATALOGUE_SHA256,
});

/** Main 66662cf (HEALTH-1A-1-G, #182) used the 4A.2b identities for both classes under this exact catalogue; P5 S0 rotates it. */
const WORKSHOP_PRE_P5_S0_CATALOGUE_SHA256 =
  "6bed6d7d616934c9e9086dace445e51fa2f022a31d2f798fe08927cb495b67ec";
const WORKSHOP_PRE_P5_S0_DRAFT: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_DRAFT,
  id: "PRE_P5_S0_DRAFT",
  catalogueSha256: WORKSHOP_PRE_P5_S0_CATALOGUE_SHA256,
});
const WORKSHOP_PRE_P5_S0_FORWARD: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_FORWARD,
  id: "PRE_P5_S0_FORWARD",
  catalogueSha256: WORKSHOP_PRE_P5_S0_CATALOGUE_SHA256,
});

/** Main 703febb (P5 S0, #184) used the 4A.2b identities for both classes under this exact catalogue; P5 S1 rotates it. */
const WORKSHOP_PRE_P5_S1_CATALOGUE_SHA256 =
  "5411b38a5cc2bc57d5c38f2c874c9b71c118a99ed4ad994c8810a6c33b260ed1";
const WORKSHOP_PRE_P5_S1_DRAFT: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_DRAFT,
  id: "PRE_P5_S1_DRAFT",
  catalogueSha256: WORKSHOP_PRE_P5_S1_CATALOGUE_SHA256,
});
const WORKSHOP_PRE_P5_S1_FORWARD: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_FORWARD,
  id: "PRE_P5_S1_FORWARD",
  catalogueSha256: WORKSHOP_PRE_P5_S1_CATALOGUE_SHA256,
});

/** Main 0a446b0 (P5 S1, #186) used the 4A.2b identities for both classes under this exact catalogue; P5 S2 rotates it. */
const WORKSHOP_PRE_P5_S2_CATALOGUE_SHA256 =
  "744b54fb434dc467dcadb863c8b2922c0bfdfc67c6716b5d02bd7de06b2ddd2e";
const WORKSHOP_PRE_P5_S2_DRAFT: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_DRAFT,
  id: "PRE_P5_S2_DRAFT",
  catalogueSha256: WORKSHOP_PRE_P5_S2_CATALOGUE_SHA256,
});
const WORKSHOP_PRE_P5_S2_FORWARD: WorkshopGeneration = Object.freeze({
  ...WORKSHOP_GENERATION_4A2B_FORWARD,
  id: "PRE_P5_S2_FORWARD",
  catalogueSha256: WORKSHOP_PRE_P5_S2_CATALOGUE_SHA256,
});

/**
 * The generation a build writes NEW history under. Today it spells exactly G0's recipe from the live constants; a successor
 * generation changes THIS entry (its recipe and its catalogue pointer) in the same change that appends G0's frozen entry above
 * to the historical set, which is why G0 above is a literal and not derived from here.
 */
export const workshopCurrentGeneration = (liveIf6bPolicy: string): WorkshopGeneration =>
  Object.freeze({
    id: "CURRENT",
    catalogueSha256: GM_WAIT_CATALOGUE_CURRENT_SHA256,
    identity: (inputs: WorkshopIdentityInputs) =>
      composeWorkshopIdentity(inputs, {
        if6bPolicy: liveIf6bPolicy,
        forwardAttachmentSegment: GM_WAIT_IF6B_FORWARD_ATTACHMENT_SEGMENT,
        nextEnrolmentSegment: GM_WAIT_IF6B_NEXT_ENROLMENT_SEGMENT,
        quietAftermathSegment: GM_WAIT_IF6B_QUIET_AFTERMATH_SEGMENT,
        quietSealSegment: GM_WAIT_IF6B_QUIET_SEAL_SEGMENT,
      }),
  });

export const workshopEconomyForwardGeneration = (
  if6bPolicy: string,
  economyForwardSegment: string,
): WorkshopGeneration =>
  Object.freeze({
    id: "CURRENT",
    catalogueSha256: GM_WAIT_CATALOGUE_CURRENT_SHA256,
    economyClass: "ECONOMY_REALIZED_ACCESS_FORWARD",
    identity: (inputs: WorkshopIdentityInputs) =>
      composeWorkshopIdentity(inputs, {
        if6bPolicy,
        economyForwardSegment,
        forwardAttachmentSegment: GM_WAIT_IF6B_FORWARD_ATTACHMENT_SEGMENT,
        nextEnrolmentSegment: GM_WAIT_IF6B_NEXT_ENROLMENT_SEGMENT,
        quietAftermathSegment: GM_WAIT_IF6B_QUIET_AFTERMATH_SEGMENT,
        quietSealSegment: GM_WAIT_IF6B_QUIET_SEAL_SEGMENT,
      }),
  });

/**
 * The version of the historical verifier that selects an original policy. A workshop admission's checkpoint-cache identity is its recorded identity plus
 * this segment and a digest of the candidate registry, so a checkpoint earned under a different resolver or registry is replayed
 * strictly instead of being trusted. A change to the binding algorithm must move this version.
 */
export const WORKSHOP_RESOLVER_VERIFIER_SEGMENT = "+WORKSHOP-ORIGINAL-POLICY-RESOLVER-V11";

/** One candidate: a registry entry with its identity recomputed for THIS admission's constructed inputs. */
export interface WorkshopGenerationCandidate {
  readonly id: string;
  readonly binding: WorkshopPolicyBinding;
  readonly economyClass?: WorkshopGeneration["economyClass"];
}

/**
 * The finite candidate set, current first. Two entries that recompute to the same pair are one candidate (today CURRENT is G0).
 * `current` is injectable ONLY so a testkit admission can stand in for a successor build; production uses the default.
 */
export function workshopCandidates(
  inputs: WorkshopIdentityInputs,
  current: WorkshopGeneration,
  historical: readonly WorkshopGeneration[] = [
    WORKSHOP_GENERATION_4A2A_FORWARD,
    WORKSHOP_GENERATION_4A2A_DRAFT,
    WORKSHOP_GENERATION_4A1_FORWARD,
    WORKSHOP_GENERATION_4A1_DRAFT,
    WORKSHOP_GENERATION_G1_FORWARD,
    WORKSHOP_GENERATION_G1_DRAFT,
    WORKSHOP_GENERATION_B3E_FORWARD,
    WORKSHOP_GENERATION_B3E_DRAFT,
    WORKSHOP_GENERATION_149,
    WORKSHOP_GENERATION_G0,
    WORKSHOP_GENERATION_4A2B_FORWARD,
    WORKSHOP_GENERATION_4A2B_DRAFT,
    WORKSHOP_GENERATION_158_FORWARD,
    WORKSHOP_GENERATION_158_DRAFT,
    WORKSHOP_GENERATION_159_FORWARD,
    WORKSHOP_GENERATION_159_DRAFT,
    WORKSHOP_GENERATION_160_FORWARD,
    WORKSHOP_GENERATION_160_DRAFT,
    WORKSHOP_GENERATION_160_INTEGRATED_FORWARD,
    WORKSHOP_GENERATION_160_INTEGRATED_DRAFT,
    WORKSHOP_GENERATION_162_INTEGRATED_FORWARD,
    WORKSHOP_GENERATION_162_INTEGRATED_DRAFT,
    WORKSHOP_PRE_HEALTH_G_FORWARD,
    WORKSHOP_PRE_HEALTH_G_DRAFT,
    WORKSHOP_PRE_P5_S0_FORWARD,
    WORKSHOP_PRE_P5_S0_DRAFT,
    WORKSHOP_PRE_P5_S1_FORWARD,
    WORKSHOP_PRE_P5_S1_DRAFT,
    WORKSHOP_PRE_P5_S2_FORWARD,
    WORKSHOP_PRE_P5_S2_DRAFT,
  ],
): readonly WorkshopGenerationCandidate[] {
  const out: WorkshopGenerationCandidate[] = [];
  // class authority comes from the CONSTRUCTOR (the current generation's class), never from a recorded lineage: a historical entry of the other class is not a candidate
  for (const g of [current, ...historical.filter((h) => h.economyClass === current.economyClass)]) {
    const binding = Object.freeze({
      historyId: g.identity(inputs),
      catalogueSha256: g.catalogueSha256,
    });
    if (
      !out.some(
        (c) =>
          c.binding.historyId === binding.historyId &&
          c.binding.catalogueSha256 === binding.catalogueSha256,
      )
    )
      out.push(
        Object.freeze({
          id: g.id,
          binding,
          ...(g.economyClass ? { economyClass: g.economyClass } : {}),
        }),
      );
  }
  return Object.freeze(out);
}

export interface RecordedWorkshopPolicy {
  readonly source_rule_ref: SourceRef;
  readonly history_verification_id: string;
  readonly catalogue_sha256: string;
}

/**
 * Select the candidate a recorded policy recomputes to, EXACTLY: the whole policy object (rule citation, identity and catalogue
 * together) must equal what the candidate publishes for `rule`. A recorded identity with another generation's catalogue (a pair
 * that is valid in each half and wrong together), an unknown digest, or any other string selects nothing.
 */
export function selectWorkshopGeneration(
  candidates: readonly WorkshopGenerationCandidate[],
  recorded: RecordedWorkshopPolicy,
  rule: SourceRef,
): WorkshopGenerationCandidate | undefined {
  return candidates.find((c) =>
    canonicalEqual(recorded, {
      source_rule_ref: rule,
      history_verification_id: c.binding.historyId,
      catalogue_sha256: c.binding.catalogueSha256,
    }),
  );
}
