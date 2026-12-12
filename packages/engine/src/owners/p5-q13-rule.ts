import type { SourceRef } from "@immortalis/contracts";
import { canonicalEqual } from "../hash.ts";

/**
 * P5 Package A — the ONE governing citation of the ratified Q13 original Population producer.
 *
 * This is a source citation and nothing else: a pure constant and one equality test. It writes, admits and authorizes nothing, reads no
 * clock, store or environment, and is not a receipt, permission, adoption or eligibility verdict. A fact or group carrying it is
 * admitted only by the Q13 producer admission (`owners/p5-q13-admission.ts`), which in turn answers only for a campaign bound to an
 * exactly adopted profile; with the adoption table empty (the production state) no campaign qualifies and every citation is refused.
 *
 * Authority (design only; construction authority is the separate Sovereign order of 11 December 2026): the Sovereign's ratification
 * of 4 December 2026 of the exact RED §2 replacement clause and §3 conforming edits ("Ratified"), the Sovereign's authoring of the
 * original setting of 11 December 2026 PHT (issue #124 comment 7600332001), and the D-4 / AD-4(B) typed original-producer clarification
 * of 23 November 2026. It is DISTINCT from the CPAA publishers' citations and from `OPTION_A_V9`: it is registered as an additive
 * alternate on the two existing Population kinds (the workforce scope and the PC representation), so nothing is superseded and no
 * existing citation, publisher, admission result or replay result changes for any other campaign or policy.
 */

/** The technical name BLUE fixed for the rule (the ratified clause is cited by this name in the profile source). */
export const P5_Q13_RULE_NAME = "P5_Q13_ORIGINAL_POPULATION_RULE";

const Q13_RATIFICATION = "https://app.notion.com/p/42c20af901e08194b23acf73ffef6a23";
const Q13_RED_SECTIONS_2_3 = "https://app.notion.com/p/42c20af901e0817e82e7c60b347955db";
const SOVEREIGN_SETTING_AUTHORSHIP =
  "https://github.com/gamerelninorex-bit/Immortalis/issues/124#issuecomment-7600332001";
const D4_TYPED_ORIGINAL_PRODUCER = "https://app.notion.com/p/42120af901e0811ca412e09374ae5c18";

export const P5_Q13_ORIGINAL_POPULATION_RULE: SourceRef = Object.freeze({
  artifact: Q13_RATIFICATION,
  native_pin: "2026-12-04T10:27:00.382Z",
  clause: `${P5_Q13_RULE_NAME}: RED Independent Review §2 (the exact replacement clause for BLUE Assignment F §1) and §3 (conforming edits), ratified by the Sovereign on 4 December 2026 — for the single separately adopted disposable qualification profile workshop-opening-p5-glassbell-v1 only, Population originates the existing workforce scope and then, at the same canonical instant, the existing PC representation determination as two separately committed first-write groups under this one distinct source rule; derived from an enumerable complete parsed prestate against the digest-pinned adopted bounds; UNKNOWN writes nothing and INCLUDED never qualifies`,
  authority_lineage: Object.freeze([
    `Sovereign ratification of the exact amended Q13 profile-only authority, 4 December 2026 PHT, native pin 2026-12-04T10:27:00.382Z (${Q13_RATIFICATION})`,
    `RED Independent Review §§2–3, fetch pin 2026-12-04T10:27:00.339Z (${Q13_RED_SECTIONS_2_3})`,
    `Sovereign authored the original setting for E/Q13, 11 December 2026 PHT (${SOVEREIGN_SETTING_AUTHORSHIP})`,
    `Sovereign D-4 / AD-4(B) typed original-producer clarification, native pin 2026-11-23T11:42:34.869Z (${D4_TYPED_ORIGINAL_PRODUCER})`,
  ]) as string[],
  effective_basis: "sovereign-ratified-design-prospective-profile-adoption-gated-disposable-only",
  supersedes: null,
});

/** Whether a citation is exactly the Q13 rule (field for field). A matching string anywhere else is not this rule. */
export const isP5Q13OriginalPopulationRule = (citation: unknown): boolean =>
  canonicalEqual(citation, P5_Q13_ORIGINAL_POPULATION_RULE);
