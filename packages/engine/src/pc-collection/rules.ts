import type { SourceRef } from "@immortalis/contracts";

/** Receipt basis of the lock that first authorizes both protected ACT-1A.1 publications. */
export const ACT_1A1_ADMISSION_SPEC_LOCK_SHA256 =
  "1ec9c543a6768b20b3f539a3d24be172a94224313b7a05bf834352cbb8006c46";

/** The reviewed SET-1-R1 additive-only successor. Future digests require a new source decision. */
export const ACT_1A1_SET_1_R1_SPEC_LOCK_SHA256 =
  "e24054e4dc6258d66dabd35e26c2c83afe6f0f79d0ee720cd97d409a65e24929";
export const ACT_1A1_CLOSED_LOCK_CHECKPOINT_SEGMENT = "+ACT-1A.1-CLOSED-LOCK-PAIR-V1";

/**
 * The reviewed ACT-1B / CIVIC-1A P0 additive-only third successor (exact SET-1-R1 lock plus its lineage and lowering rows). Future digests
 * require a new source decision. The closed lock set is now exactly three digests, so the checkpoint identity names the third.
 */
export const ACT_1A1_CIVIC_P0_SPEC_LOCK_SHA256 =
  "6c0839133d3baf584ef772cd30f42808c48db20e02e39aec3d83a461beab4fc1";
export const ACT_1A1_CIVIC_P0_LOCK_CHECKPOINT_SEGMENT = "+ACT-1A.1-CLOSED-LOCK-THIRD-CIVIC-P0-V1";

/** The exact additive fourth lock ratified for ARRIVE-LOOK-1. */
export const ACT_1A1_ARRIVED_LOOK_SPEC_LOCK_SHA256 =
  "4b0deadb2afba96e491ec47ae399e2ad311a0aa0f342f252363c4f3ebe62b601";
export const ACT_1A1_ARRIVED_LOOK_LOCK_CHECKPOINT_SEGMENT =
  "+ACT-1A.1-CLOSED-LOCK-FOURTH-ARRIVED-LOOK-V1";

export const ACT_1A1_GATHER_OTHERS_SPEC_LOCK_SHA256 =
  "bd93fc6ca418c796ed9e3f01ebba4d61fef72fce01e43c032f98166bb3f79641";

export const ACT_1A1_TRUST_GM_SPEC_LOCK_SHA256 =
  "3ef0c2e54d0b08743175a5b390c93a2f00a5fecca7a84f288d217943cfe601cf";

export const isAct1A1AdmissionSpecLock = (hash: string | undefined): boolean =>
  hash === ACT_1A1_ADMISSION_SPEC_LOCK_SHA256 ||
  hash === ACT_1A1_SET_1_R1_SPEC_LOCK_SHA256 ||
  hash === ACT_1A1_CIVIC_P0_SPEC_LOCK_SHA256 ||
  hash === ACT_1A1_ARRIVED_LOOK_SPEC_LOCK_SHA256 ||
  hash === ACT_1A1_GATHER_OTHERS_SPEC_LOCK_SHA256 ||
  hash === ACT_1A1_TRUST_GM_SPEC_LOCK_SHA256;

export const PC_COLLECTION_EXECUTION_OBSERVATION_RULE: SourceRef = {
  artifact: "https://app.notion.com/p/42720af901e08193ba4aedc3acc73986",
  native_pin: "2026-11-29T01:11:27.032Z",
  clause:
    "Adoptable replacement text items 1–5 and Acceptance and limitations (PC_COLLECTION_EXECUTION_OBSERVATION only)",
  authority_lineage: [
    "Sovereign ratification https://app.notion.com/p/42720af901e0812bab36caff4e7a2cec @ 2026-11-29T08:58:06.890Z",
    "ACT-1A.1-V1-LOWERING https://app.notion.com/p/42720af901e0817e9688cc59c590629c @ 2026-11-29T09:21:47.349Z",
    "F-027 v1.0 IM-02/03/07/11/12/17; RC-02/04/05/07/09/10/16",
  ],
  effective_basis: "ACT-1A.1-L1-RETENTION-V0.3-LINEAGE",
  supersedes: null,
};

export const PC_CAPABILITY_DEVELOPMENT_CLOSE_RULE: SourceRef = {
  artifact: "https://app.notion.com/p/42720af901e0817e9688cc59c590629c",
  native_pin: "2026-11-29T09:21:47.349Z",
  clause: "Section 3, authenticated I-002 judgment and distinct v2 close",
  authority_lineage: [
    "I-002 operational draft v2 §23 @ 2026-09-25T00:15:54.536Z and v2.1 §5 @ 2026-09-25T00:15:56.531Z",
    "WS-016 §§18.B, 19, 26 and 27.1 @ 2026-09-25T00:18:34.584Z",
    "F-016 PCC-01–03 @ 2026-09-21T23:18:36.650Z and F-017 §§3–4 @ 2026-09-25T23:42:27.802Z",
    "ACT-1A.1 Consolidated v0.3 @ 2026-11-29T00:36:35.137Z; L-1 Sovereign ratification @ 2026-11-29T08:58:06.890Z",
    "F-027 v1.0 IM-02/03/07/11/12/17; RC-02/04/05/07/09/10/16",
  ],
  effective_basis: "ACT-1A.1-V1-LOWERING",
  supersedes: null,
};
