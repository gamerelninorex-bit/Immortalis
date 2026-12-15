import type { SourceRef } from "@immortalis/contracts";

/**
 * ACT-1B / CIVIC-1A P0 governing rules. The executable lowering is https://app.notion.com/p/43620af901e081bb9d8fe8e39d0427f9
 * (native pin 2026-12-14T09:38:37.488Z), adopted by the Sovereign P0 construction authorization
 * (https://app.notion.com/p/43620af901e081a6bd12e967bc54f971, pin 2026-12-14T09:43:27.283Z), over the ratified composite design v0.1-v0.7
 * (https://app.notion.com/p/43620af901e08142a4eeeb438122fd15, pin 2026-12-14T09:15:21.316Z). Both rows are recorded in spec/f027/spec-lock.json.
 */
export const CIVIC_P0_SOURCE = {
  artifact: "https://app.notion.com/p/43620af901e081bb9d8fe8e39d0427f9",
  native_pin: "2026-12-14T09:38:37.488Z",
} as const;
export const CIVIC_P0_AUTHORITY_LINEAGE: readonly string[] = [
  "F-027 v1.0 — https://app.notion.com/p/3ea20af901e081bc9c55d2c5a49cf639 @ 2026-09-29T00:40:44.707Z; original frozen sources preserved",
  "ACT-1B / CIVIC-1A ratified composite v0.1-v0.7 — https://app.notion.com/p/43620af901e08142a4eeeb438122fd15 @ 2026-12-14T09:15:21.316Z; later clauses supersede earlier; P0 lowering only",
  "ACT-1B / CIVIC-1A P0 exact third F-027 lock and construction decision — https://app.notion.com/p/43620af901e081d8ae4acdd6b9432b46 @ 2026-12-14T09:39:50.219Z",
  "Sovereign P0 construction authorization — https://app.notion.com/p/43620af901e081a6bd12e967bc54f971 @ 2026-12-14T09:43:27.283Z",
  "F-014A Named Actors v3.1 concept and operational, v3.3 holder-relative — personality, goals, relationship/obligation, cognition/access, role/capability, temporary state and life history stay distinct; no retroactive motive invention",
  "WS-016 Character Capability Protocol v1 §§6, 16, 27.1 — original causes sufficient before dependent use; an actual close is required and is NOT part of P0",
  "WS-007 GIP v2.1 §§3.1, 3.2, 7 and Scaling Profile v1.1 — source qualification is not exercised power; foundations stay GIP's own",
  "Canonical Role Registry v1 §5 — role.archivist + permission.canon.write owner-admitted publication; role.gm never self-signs the original source",
];
const rule = (clause: string): SourceRef => ({
  ...CIVIC_P0_SOURCE,
  clause,
  authority_lineage: [...CIVIC_P0_AUTHORITY_LINEAGE],
  effective_basis: "pinned-by-spec-lock",
  supersedes: null,
});
export const CIVIC_P0_ACTOR_INITIAL_PROFILE_V1_RULE = rule("CIVIC_P0_ACTOR_INITIAL_PROFILE_V1");
export const CIVIC_P0_GIP_INITIAL_COMPETENCE_V1_RULE = rule("CIVIC_P0_GIP_INITIAL_COMPETENCE_V1");
/** The one stable history-policy suffix, appended only when this exact T1 civic source policy is enrolled. */
export const CIVIC_P0_HISTORY_SEGMENT = "+CIVIC-P0-SOURCE-V1";
