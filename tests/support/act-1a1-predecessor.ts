import {
  TRUST_GM_1_DOCUMENT_PATHS,
  TRUST_GM_1_SOURCE_PATHS,
  trustGmBaseBytes,
} from "./trust-gm-1-scoped-deltas.ts";
import {
  GATHER_OTHERS_1_DOCUMENT_PATHS,
  GATHER_OTHERS_1_SOURCE_PATHS,
} from "./gather-others-1-scoped-deltas.ts";
import { ARRIVE_LOOK_1_SOURCE_PATHS } from "./arrive-look-1-scoped-deltas.ts";
import { GATHER_DESTINATION_A_SOURCE_PATHS } from "./gather-destination-a-scoped-deltas.ts";
import { E_O1A_SOURCE_PATHS, beforeEO1aOver } from "./e-o1a-scoped-deltas.ts";
import { S1_C_SOURCE_PATHS } from "./s1-c-scoped-deltas.ts";
import {
  FORCE_1A_DOCUMENT_PATHS,
  FORCE_1A_SOURCE_PATHS,
  beforeForce1aOver,
  withoutForce1aKinds,
} from "./force-1a-scoped-deltas.ts";
import {
  FORCE_2A_DOCUMENT_PATHS,
  FORCE_2A_SOURCE_PATHS,
  beforeForce2aOver,
  withoutForce2aKinds,
} from "./force-2a-scoped-deltas.ts";
import {
  FORCE_2B_DOCUMENT_PATHS,
  FORCE_2B_SOURCE_PATHS,
  withoutForce2bKinds,
} from "./force-2b-scoped-deltas.ts";
import { S1_B_SOURCE_PATHS, beforeS1BOver } from "./s1-b-scoped-deltas.ts";
import { S1_W_BASE, S1_W_SOURCE_PATHS } from "./s1-w-scoped-deltas.ts";
import { SET_1_RELAY_SOURCE_PATHS, beforeSet1Relay } from "./set-1-relay-scoped-deltas.ts";
import { CIVIC_P0_SOURCE_PATHS, withoutCivicP0Kinds } from "./act-civic-p0-scoped-deltas.ts";
import { T_ACT2_R1_DOCUMENT_PATHS, T_ACT2_R1_SOURCE_PATHS } from "./t-act2-r1-scoped-deltas.ts";
import { T_ACT2_A1_SOURCE_PATHS } from "./t-act2-a1-scoped-deltas.ts";
import { T_ACT2_A3_A2_SOURCE_PATHS, beforeTActA3A2Over } from "./t-act2-a3-a2-scoped-deltas.ts";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { PEOPLE_1B_PRODUCTION_PATHS } from "./people-1b-scoped-delta.ts";
import { SOC_1A_PRODUCTION_PATHS } from "./soc-1a-scoped-delta.ts";
import { SET_1A_PACKAGE_PATHS } from "./set-1a-scoped-deltas.ts";
import {
  SET_1B_BASE,
  SET_1B_CATALOGUE_SOURCE_PATHS,
  SET_1B_PACKAGE_PATHS,
} from "./set-1b-scoped-deltas.ts";
import { SET_1C_PACKAGE_PATHS } from "./set-1c-scoped-deltas.ts";
import { WAIT_4B2F_PACKAGE_PATHS } from "./wait-4b2f-scoped-deltas.ts";
import { TABLE_1A_PACKAGE_PATHS } from "./table-1a-scoped-deltas.ts";
import {
  HEALTH_G_BASE,
  HEALTH_G_CHANGED_SOURCE_PATHS,
  HEALTH_G_PACKAGE_PATHS,
} from "./health-g-scoped-deltas.ts";
import {
  P5_S0_BASE,
  P5_S0_CHANGED_SOURCE_PATHS,
  P5_S0_PACKAGE_PATHS,
  withoutP5S0Kind,
} from "./p5-s0-scoped-deltas.ts";
import { P5_S1_PACKAGE_PATHS, withoutP5S1Kind } from "./p5-s1-scoped-deltas.ts";
import { P5_S2_PACKAGE_PATHS, withoutP5S2Kind } from "./p5-s2-scoped-deltas.ts";
import { P5_S3_PACKAGE_PATHS } from "./p5-s3-scoped-deltas.ts";
import { P5_S4_PACKAGE_PATHS } from "./p5-s4-scoped-deltas.ts";
import { P5_S5_PACKAGE_PATHS } from "./p5-s5-scoped-deltas.ts";
import { P5_S6_PACKAGE_PATHS } from "./p5-s6-scoped-deltas.ts";
import { beforeP5A, P5_A_CHANGED_SOURCE_PATHS, P5_A_PACKAGE_PATHS } from "./p5-a-scoped-deltas.ts";
import {
  P5_B1_CHANGED_SOURCE_PATHS,
  P5_B1_PACKAGE_PATHS,
  beforeP5B1,
} from "./p5-b1-scoped-deltas.ts";
import {
  beforeStrictSetupS2,
  SET_1_STRICT_S2_PACKAGE_PATHS,
} from "./set-1-strict-s2-scoped-deltas.ts";
import { SET_1_STRICT_S3_PACKAGE_PATHS } from "./set-1-strict-s3-scoped-deltas.ts";
import {
  beforeStrictSetupS1,
  SET_1_STRICT_S1_PACKAGE_PATHS,
} from "./set-1-strict-s1-scoped-deltas.ts";
import { E_O1B_SOURCE_PATHS, beforeEO1bOver } from "./e-o1b-scoped-deltas.ts";
import { E_O2_SOURCE_PATHS, beforeEO2Over } from "./e-o2-scoped-deltas.ts";
import { V2_LANDING_SOURCE_PATHS } from "./v2-landing-scoped-deltas.ts";
import { P1_SOURCE_PATHS, beforeP1Over } from "./p1-scoped-deltas.ts";
import { FORCE_2C_SOURCE_PATHS } from "./force-2c-scoped-deltas.ts";
import {
  OFFICE_1_DOCUMENT_PATHS,
  OFFICE_1_SOURCE_PATHS,
  beforeOffice1Over,
  withoutOffice1Kinds,
} from "./office-1-scoped-deltas.ts";
import { A5T_SOURCE_PATHS } from "./a5t-scoped-deltas.ts";
import { WAIT_CHAT_1_SOURCE_PATHS } from "./wait-chat-1-scoped-deltas.ts";
import { COLLECTION_ONE_SOURCE_PATHS } from "./collection-one-scoped-deltas.ts";
import { ARRIVE_CHAT_1_SOURCE_PATHS } from "./arrive-chat-1-scoped-deltas.ts";
import { AUDIT_FIX_1_SOURCE_PATHS } from "./audit-fix-1-scoped-deltas.ts";
import { OFFICE_2A_SOURCE_PATHS, withoutOffice2aKinds } from "./office-2a-scoped-deltas.ts";
import { AUDIT_FIX_2_SOURCE_PATHS } from "./audit-fix-2-scoped-deltas.ts";

export const ACT_1A1_BASE = "5d52b82a39172f715af02c3152d54f1f47c58068";
export const ACT_1A1_INTEGRATION_BASE = "cc9bcb907b96e18266f47e5719437dd17e7f697f";
export const ACT_1A1_PR154_CATALOGUE =
  "55854fa603a6777d8662f686e8f3fef369d9ed729c4098af6a5d1ef55de9a441";
export const ACT_1A1_INTEGRATED_CATALOGUE =
  "1317aed0c35a7bb348a23de7fb47052526df2ca1a9cff47d95d4562177a4b8a9";
export const ACT_1A1_QUALIFICATION_CATALOGUE =
  "d4713343346d8759d850a952c85d286642232aab48f8e3381741a3ef7309af9c";
export const ACT_1A1_COMPATIBILITY_CATALOGUE =
  "faad2644eed242b6cee712c12e948c9f6b4aea419782f89d09c4e57b48df007f";
export const ACT_1A1_REPAIRED_CATALOGUE =
  "29997bc8266b2a0786a8c68d10ce0096a8ae37a7ded124be766f4b1c0d5ed255";
export const ACT_1A1_BASE_CATALOGUE =
  "77158b1d13be14b7df00a58297e8413021c463e20d3a8542f38e8f9a8bf633f8";
// ACT-1A.1's own final manifest. It was this table's moving "current" entry while ACT-1A.1 was the last slice to regenerate the catalogue; a later slice
// (WAIT-4B.1) regenerates it, so the retained manifest is named, at the identical value it had, exactly like this slice's earlier manifests above.
export const ACT_1A1_FINAL_CATALOGUE =
  "03a63ef880710c72fa59e6a61c335f3bcb47250b00d6daffa3961025898911ad";

export const ACT_1A1_RELEASE_SOURCE_PATHS = [
  "apps/phone/src/chat-tools.ts",
  "apps/phone/src/collection-observation.ts",
  "apps/phone/src/collection-recovery.ts",
  "apps/phone/src/config.ts",
  "apps/phone/src/goal.ts",
  "apps/phone/src/mcp-http.ts",
  "apps/phone/src/referee-startup.ts",
  "apps/phone/src/referee-tools.ts",
  "apps/phone/src/server.ts",
  "packages/contracts/src/pc-capability.ts",
  "packages/contracts/src/pc-collection.ts",
  "packages/contracts/src/referee.ts",
  "packages/contracts/src/spec-identity.ts",
  "packages/contracts/src/temporal.ts",
  "packages/engine/src/commit/campaign-core.ts",
  "packages/engine/src/epistemic/integrity.ts",
  "packages/engine/src/gm-wait-catalogue-current.ts",
  "packages/engine/src/index.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/engine/src/owners/extension.ts",
  "packages/engine/src/owners/governing-rule.ts",
  "packages/engine/src/owners/registry.ts",
  "packages/engine/src/owners/workshop/generation.ts",
  "packages/engine/src/pc-capability/adapter.ts",
  "packages/engine/src/pc-capability/admission.ts",
  "packages/engine/src/pc-capability/derive.ts",
  "packages/engine/src/pc-collection/adapter.ts",
  "packages/engine/src/pc-collection/admission.ts",
  "packages/engine/src/pc-collection/determinations.ts",
  "packages/engine/src/pc-collection/qualified-cycle.ts",
  "packages/engine/src/pc-collection/timber-basis.ts",
  "packages/engine/src/pc-capability/integrity.ts",
  "packages/engine/src/pc-collection/authenticated-answer.ts",
  "packages/engine/src/pc-collection/development.ts",
  "packages/engine/src/pc-collection/execution-observation.ts",
  "packages/engine/src/pc-collection/native-finish.ts",
  "packages/engine/src/pc-collection/native-initial-close.ts",
  "packages/engine/src/pc-collection/observation-publication.ts",
  "packages/engine/src/pc-collection/rules.ts",
  "packages/engine/src/persistence/checkpoint-package.ts",
  "packages/engine/src/persistence/file-package.ts",
  "packages/engine/src/referee/integrity.ts",
  "packages/engine/src/temporal/coordinator.ts",
  "packages/engine/src/world/integrity.ts",
  "packages/operator/src/collection-referee.ts",
  "packages/operator/src/commands.ts",
  "packages/operator/src/referee-exchange.ts",
  "packages/operator/src/referee-mcp.ts",
  "packages/protocol/src/active-pc-target-advance.ts",
  "spec/f027/spec-lock.json",
  "tools/check-spec.ts",
  `packages/engine/gm-wait-catalogue/manifests/${ACT_1A1_PR154_CATALOGUE}.json`,
  `packages/engine/gm-wait-catalogue/manifests/${ACT_1A1_INTEGRATED_CATALOGUE}.json`,
  `packages/engine/gm-wait-catalogue/manifests/${ACT_1A1_QUALIFICATION_CATALOGUE}.json`,
  `packages/engine/gm-wait-catalogue/manifests/${ACT_1A1_COMPATIBILITY_CATALOGUE}.json`,
  `packages/engine/gm-wait-catalogue/manifests/${ACT_1A1_REPAIRED_CATALOGUE}.json`,
  `packages/engine/gm-wait-catalogue/manifests/${ACT_1A1_FINAL_CATALOGUE}.json`,
] as const;

// Exact historical scope above, plus separately qualified successor paths for cumulative guards.
export const ACT_1A1_SOURCE_PATHS = [
  ...new Set([
    ...ACT_1A1_RELEASE_SOURCE_PATHS,
    ...PEOPLE_1B_PRODUCTION_PATHS,
    ...SOC_1A_PRODUCTION_PATHS,
    ...SET_1A_PACKAGE_PATHS,
    ...SET_1B_PACKAGE_PATHS,
    ...TABLE_1A_PACKAGE_PATHS,
    ...SET_1C_PACKAGE_PATHS,
    ...WAIT_4B2F_PACKAGE_PATHS,
    ...HEALTH_G_PACKAGE_PATHS,
    ...P5_S0_PACKAGE_PATHS,
    ...P5_S1_PACKAGE_PATHS,
    ...P5_S2_PACKAGE_PATHS,
    ...P5_S3_PACKAGE_PATHS,
    ...P5_S4_PACKAGE_PATHS,
    ...P5_S5_PACKAGE_PATHS,
    ...P5_S6_PACKAGE_PATHS,
    ...SET_1_STRICT_S1_PACKAGE_PATHS,
    ...SET_1_STRICT_S2_PACKAGE_PATHS,
    ...SET_1_STRICT_S3_PACKAGE_PATHS,
    ...P5_A_PACKAGE_PATHS,
    ...P5_B1_PACKAGE_PATHS,
    ...SET_1_RELAY_SOURCE_PATHS,
    ...CIVIC_P0_SOURCE_PATHS,
    ...T_ACT2_R1_SOURCE_PATHS,
    ...T_ACT2_R1_DOCUMENT_PATHS,
    ...T_ACT2_A1_SOURCE_PATHS,
    ...S1_W_SOURCE_PATHS,
    ...T_ACT2_A3_A2_SOURCE_PATHS,
    ...S1_B_SOURCE_PATHS,
    ...S1_C_SOURCE_PATHS,
    ...E_O1A_SOURCE_PATHS,
    ...E_O1B_SOURCE_PATHS,
    ...E_O2_SOURCE_PATHS,
    ...FORCE_1A_SOURCE_PATHS,
    ...FORCE_2A_SOURCE_PATHS,
    ...P1_SOURCE_PATHS,
    ...FORCE_2B_SOURCE_PATHS,
    ...OFFICE_1_SOURCE_PATHS,
    ...FORCE_2C_SOURCE_PATHS,
    ...A5T_SOURCE_PATHS,
    ...WAIT_CHAT_1_SOURCE_PATHS,
    ...COLLECTION_ONE_SOURCE_PATHS,
    ...ARRIVE_CHAT_1_SOURCE_PATHS,
    ...AUDIT_FIX_1_SOURCE_PATHS,
    ...OFFICE_2A_SOURCE_PATHS,
    ...AUDIT_FIX_2_SOURCE_PATHS,
    ...ARRIVE_LOOK_1_SOURCE_PATHS,
    ...GATHER_DESTINATION_A_SOURCE_PATHS,
    ...GATHER_OTHERS_1_SOURCE_PATHS,
    ...TRUST_GM_1_SOURCE_PATHS,
    ...GATHER_OTHERS_1_DOCUMENT_PATHS,
    ...TRUST_GM_1_DOCUMENT_PATHS,
    ...FORCE_1A_DOCUMENT_PATHS,
    ...V2_LANDING_SOURCE_PATHS,
    ...FORCE_2A_DOCUMENT_PATHS,
    ...FORCE_2B_DOCUMENT_PATHS,
    ...OFFICE_1_DOCUMENT_PATHS,
  ]),
];
export const ACT_1A1_PACKAGE_PATHS = ACT_1A1_SOURCE_PATHS.filter(
  (path) => path.startsWith("apps/") || path.startsWith("packages/"),
);
export const ACT_1A1_NON_PACKAGE_PATHS = ACT_1A1_SOURCE_PATHS.filter(
  (path) => path.startsWith("spec/") || path.startsWith("tools/"),
);
export const ACT_1A1_LINEAGE = "ACT-1A.1-L1-RETENTION-V0.3-LINEAGE";
export const ACT_1A1_LOWERING = "ACT-1A.1-V1-LOWERING";
export const ACT_1A1_CHECKPOINT_SUFFIX =
  "+ACT-1A.1-V1@2026-11-29T09:21:47.349Z+TIMBER-QUALIFICATION-V1+ACT-1A.1-CLOSED-LOCK-PAIR-V1+ACT-1A.1-CLOSED-LOCK-THIRD-CIVIC-P0-V1";
const predecessorPaths: ReadonlySet<string> = new Set(ACT_1A1_RELEASE_SOURCE_PATHS);

/** Read an earlier slice's pinned bytes from before the successor that changed them. */
export function predecessorBytes(path: string, base = ACT_1A1_BASE): Buffer {
  const commit = predecessorPaths.has(path)
    ? base
    : SET_1B_CATALOGUE_SOURCE_PATHS.includes(path)
      ? SET_1B_BASE
      : HEALTH_G_CHANGED_SOURCE_PATHS.includes(path)
        ? HEALTH_G_BASE
        : P5_S0_CHANGED_SOURCE_PATHS.includes(path)
          ? P5_S0_BASE
          : path === "packages/operator/src/additional-locality.ts"
            ? S1_W_BASE
            : null;
  const bytes =
    commit === null
      ? SET_1_STRICT_S1_PACKAGE_PATHS.includes(path)
        ? beforeStrictSetupS1(path)
        : (beforeStrictSetupS2(path) ??
          // P5 Package A: a shared file it edits is read as it was before Package A (the base it was dispatched from)
          (P5_A_CHANGED_SOURCE_PATHS.includes(path)
            ? beforeP5A(path)
            : // P5 Package B1: a shared file it edits (and Package A did not) is read as it was before Package B1
              P5_B1_CHANGED_SOURCE_PATHS.includes(path)
              ? beforeP5B1(path)
              : beforeOffice1Over(
                  beforeP1Over(
                    beforeForce2aOver(
                      beforeEO2Over(
                        beforeEO1bOver(
                          beforeEO1aOver(
                            beforeForce1aOver(beforeS1BOver(beforeTActA3A2Over(beforeSet1Relay))),
                          ),
                        ),
                      ),
                    ),
                  ),
                )(path)))
      : execFileSync("git", ["show", `${commit}:${path}`], { maxBuffer: 16 * 1024 * 1024 });
  if (TRUST_GM_1_SOURCE_PATHS.includes(path) && bytes.equals(readFileSync(path)))
    return trustGmBaseBytes(path);
  return bytes;
}

export function predecessorHash(path: string): string {
  return createHash("sha256")
    .update(predecessorBytes(path).toString("utf8").replace(/\r\n/g, "\n"))
    .digest("hex");
}

export function predecessorCode(path: string): string {
  return predecessorBytes(path)
    .toString("utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

/**
 * The kinds every retained sunset-policy table was written against. Six later kinds are deliberately NOT in any table: ACT-1A.1's
 * development kind, P5 S0's one dormant possession kind, P5 S1's one dormant release kind, P5 S2's one dormant occupancy kind and the two
 * sealed civic kinds of ACT-1B / CIVIC-1A P0 (profile and competence). None
 * has a policy row, so `sunsetPolicyOf` is undefined and the guard withholds it (fail closed); p5-s0-inert-possession.test.ts,
 * p5-s1-inert-release.test.ts and p5-s2-inert-occupancy.test.ts pin exactly that for the S0, S1 and S2 kinds.
 * FORCE-1a's, FORCE-2a's and FORCE-2b's two kinds each are also later than every one of those tables; unlike the six they DO have rows, all withholding,
 * in each slice's own delta (tests/conformance/force-1a-scope.test.ts, force-2a-scope.test.ts and force-2b-scope.test.ts).
 * OFFICE-1's one kind is the same (office-1-scope.test.ts).
 */
export const preDevelopmentKinds = <T extends { readonly id: string }>(kinds: readonly T[]): T[] =>
  withoutForce1aKinds(
    withoutCivicP0Kinds(
      withoutP5S0Kind(
        withoutP5S1Kind(
          withoutP5S2Kind(
            withoutForce2aKinds(
              withoutForce2bKinds(withoutOffice1Kinds(withoutOffice2aKinds(kinds))),
            ),
          ),
        ),
      ),
    ),
  ).filter(
    (kind) =>
      kind.id !== "pc_intrinsic_amendment" &&
      // E-O1b's two setup slots and E-O2's correspondence post-date every retained table; their rows are the successor tables' own
      // deltas, judged in tests/conformance/e-o1b-scope.test.ts and tests/conformance/e-o2-scope.test.ts
      kind.id !== "world_setup_place_correspondence" &&
      kind.id !== "epistemic_setup_acquisition" &&
      kind.id !== "epistemic_setup_earned_place",
  );
