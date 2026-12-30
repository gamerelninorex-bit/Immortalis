import {
  TRUST_GM_2_CATALOGUE,
  TRUST_GM_2_MANIFEST,
  TRUST_GM_2_PRODUCTION_PATHS,
  TRUST_GM_2_SOURCE_PATHS,
  TRUST_GM_2_TEST_PATHS,
} from "./trust-gm-2-scoped-deltas.ts";
import { execFileSync } from "node:child_process";

export const TRUST_GM_1_BASE = "39cf4c9f821e06e594fea85298a1c8d00225c3a5";
export const TRUST_GM_1_SEAL = "25ad597725215d1c50861315cba624b3a5cd55d7";
export const TRUST_GM_1_FINGERPRINT =
  "3ef0c2e54d0b08743175a5b390c93a2f00a5fecca7a84f288d217943cfe601cf";
export const TRUST_GM_1_CATALOGUE =
  "0a5edea005d17024a8cad1f0748fffca79e4aac4267079a660b7f979c57a81e3";
export const TRUST_GM_1_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${TRUST_GM_1_CATALOGUE}.json`;
export const TRUST_GM_1_PRODUCTION_PATHS: readonly string[] = [
  "apps/phone/src/chat-tools.ts",
  "apps/phone/src/collection-recovery.ts",
  "apps/phone/src/delayed-continuation.ts",
  "apps/phone/src/goal-record.ts",
  "apps/phone/src/goal.ts",
  "apps/phone/src/play-evidence.ts",
  "apps/phone/src/server.ts",
  "packages/contracts/src/pc-collection.ts",
  "packages/contracts/src/production.ts",
  "packages/contracts/src/referee.ts",
  "packages/contracts/src/source-drawdown.ts",
  "packages/engine/src/pc-collection/adapter.ts",
  "packages/engine/src/pc-collection/admission.ts",
  "packages/engine/src/pc-collection/cessation.ts",
  "packages/engine/src/pc-collection/derive.ts",
  "packages/engine/src/pc-collection/determinations.ts",
  "packages/engine/src/pc-collection/integrity.ts",
  "packages/engine/src/pc-collection/native-finish.ts",
  "packages/engine/src/pc-collection/native-initial-close.ts",
  "packages/engine/src/pc-collection/observation-publication.ts",
  "packages/engine/src/pc-collection/rules.ts",
  "packages/engine/src/referee/derive.ts",
  "packages/engine/src/source-drawdown/admission.ts",
  "packages/engine/src/source-drawdown/derive.ts",
  "packages/engine/src/source-drawdown/integrity.ts",
  "packages/operator/src/closed-setting.ts",
  "packages/operator/src/collection-referee.ts",
  "packages/operator/src/commands.ts",
  "packages/operator/src/referee-exchange.ts",
  "packages/operator/src/referee-mcp.ts",
  "packages/operator/src/referee-session.ts",
  "packages/protocol/src/pc-collection.ts",
  "tools/check-spec.ts",
];
export const TRUST_GM_1_SOURCE_PATHS: readonly string[] = [
  ...TRUST_GM_1_PRODUCTION_PATHS,
  "packages/contracts/src/spec-identity.ts",
  "packages/engine/src/gm-wait-catalogue-current.ts",
  "spec/f027/spec-lock.json",
  TRUST_GM_1_MANIFEST,
];
export const TRUST_GM_1_DOCUMENT_PATHS: readonly string[] = [
  "docs/chat-adapter.md",
  "docs/gm-led-first-play.md",
];

export const TRUST_GM_1_TEST_PATHS: readonly string[] = [
  "tests/conformance/actor-presence-conformance.test.ts",
  "tests/conformance/auditory-premises-conformance.test.ts",
  "tests/conformance/b1-s1-scope-conformance.test.ts",
  "tests/conformance/b1-s2s3-scope-conformance.test.ts",
  "tests/conformance/civic-p0-lock.test.ts",
  "tests/conformance/clock-origin-custody-conformance.test.ts",
  "tests/conformance/current-look-lowering-conformance.test.ts",
  "tests/conformance/gather-others-1-scope.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/initial-locality-c1c2-registration.test.ts",
  "tests/conformance/operator-conformance.test.ts",
  "tests/conformance/original-pc-locus-conformance.test.ts",
  "tests/conformance/p5-a-source.test.ts",
  "tests/conformance/p5-b1-source.test.ts",
  "tests/conformance/p5-s0-source.test.ts",
  "tests/conformance/p5-s1-source.test.ts",
  "tests/conformance/p5-s2-source.test.ts",
  "tests/conformance/p5-s3-source.test.ts",
  "tests/conformance/p5-s4-source.test.ts",
  "tests/conformance/p5-s5-source.test.ts",
  "tests/conformance/p5-s6-source.test.ts",
  "tests/conformance/pc-collection-conformance.test.ts",
  "tests/conformance/s1-b-scope.test.ts",
  "tests/conformance/set-1-relay-lock.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/t-act2-a1-scope.test.ts",
  "tests/conformance/t-act2-a3-a2-scope.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/conformance/trust-gm-1-scope.test.ts",
  "tests/contract/source-drawdown-schemas.test.ts",
  "tests/integration/trust-gm-1-reading.test.ts",
  "tests/integration/chat-adapter.test.ts",
  "tests/integration/chat-independent-consequence.test.ts",
  "tests/integration/chat-original-character.test.ts",
  "tests/integration/chat-original-setting.test.ts",
  "tests/integration/chat-scene.test.ts",
  "tests/integration/current-look-premise.test.ts",
  "tests/integration/delayed-continuation.test.ts",
  "tests/integration/finish-journey.test.ts",
  "tests/integration/formation-captives-detachment.test.ts",
  "tests/integration/formation-cost.test.ts",
  "tests/integration/gather-destination-a.test.ts",
  "tests/integration/initial-population-first-close.test.ts",
  "tests/integration/office-found.test.ts",
  "tests/integration/operator-pc-collection.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/pc-collection-bootstrap-loop.test.ts",
  "tests/integration/pc-collection-cessation.test.ts",
  "tests/integration/pc-collection-enforcement.test.ts",
  "tests/integration/pc-collection-v03-integrity.test.ts",
  "tests/integration/pc-collection-v03.test.ts",
  "tests/integration/population-stage-authority.test.ts",
  "tests/integration/recovery-repair.test.ts",
  "tests/integration/set-1a-authored-cycle.test.ts",
  "tests/integration/set-1b-observation-ingress.test.ts",
  "tests/integration/strict-setup-s3-opening.test.ts",
  "tests/integration/table-1a-continuation.test.ts",
  "tests/security/advance-request-security.test.ts",
  "tests/security/operator-pc-target-security.test.ts",
  "tests/security/operator-security.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/chat-setting.ts",
  "tests/support/expected-surface.ts",
  "tests/support/gather-others-1-journals.ts",
  "tests/support/gather-others-1-scoped-deltas.ts",
  "tests/support/lock.ts",
  "tests/support/present-day-identities.ts",
  "tests/support/trust-gm-1-scoped-deltas.ts",
  "tests/unit/arrive-look-documents.test.ts",
  "tests/unit/delayed-continuation.test.ts",
  "tests/unit/e-o1a-referee.test.ts",
];

export const RECOUNT_BASE = "bc8c84686c4b20fce89c62c4851a842175ad4a03";
export const RECOUNT_CATALOGUE = "2369c802d69527efae2489b1a6479ee565d2b72090b9db9bff3e596804fd27d7";
export const RECOUNT_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${RECOUNT_CATALOGUE}.json`;
export const RECOUNT_GENERATED_PATHS = [
  "packages/engine/src/gm-wait-catalogue-current.ts",
  RECOUNT_MANIFEST,
];
export const RECOUNT_PRODUCTION_PATHS = [
  "apps/phone/src/collection-recovery.ts",
  "packages/engine/src/pc-collection/adapter.ts",
  "packages/engine/src/pc-collection/derive.ts",
  "packages/operator/src/collection-referee.ts",
  "packages/operator/src/commands.ts",
];
export const RECOUNT_TEST_PATHS = [
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/p5-a-source.test.ts",
  "tests/conformance/p5-b1-source.test.ts",
  "tests/conformance/p5-s0-source.test.ts",
  "tests/conformance/p5-s1-source.test.ts",
  "tests/conformance/p5-s2-source.test.ts",
  "tests/conformance/p5-s3-source.test.ts",
  "tests/conformance/p5-s4-source.test.ts",
  "tests/conformance/p5-s5-source.test.ts",
  "tests/conformance/p5-s6-source.test.ts",
  "tests/conformance/pc-collection-conformance.test.ts",
  "tests/conformance/s1-b-scope.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/t-act2-a1-scope.test.ts",
  "tests/conformance/t-act2-a3-a2-scope.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/conformance/trust-gm-1-scope.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/recount-gather.test.ts",
  "tests/support/expected-surface.ts",
  "tests/support/present-day-identities.ts",
  "tests/support/trust-gm-1-scoped-deltas.ts",
];

export const TRUST_GM_CATALOGUES = [TRUST_GM_1_CATALOGUE, TRUST_GM_2_CATALOGUE, RECOUNT_CATALOGUE];
export const TRUST_GM_MANIFESTS = [TRUST_GM_1_MANIFEST, TRUST_GM_2_MANIFEST, RECOUNT_MANIFEST];
export const TRUST_GM_SOURCE_PATHS = [
  ...new Set([
    ...TRUST_GM_1_SOURCE_PATHS,
    ...TRUST_GM_2_SOURCE_PATHS,
    ...RECOUNT_PRODUCTION_PATHS,
    ...RECOUNT_GENERATED_PATHS,
  ]),
];
export const TRUST_GM_PRODUCTION_PATHS = [
  ...new Set([...TRUST_GM_1_PRODUCTION_PATHS, ...TRUST_GM_2_PRODUCTION_PATHS]),
];
export const TRUST_GM_TEST_PATHS = [
  ...new Set([...TRUST_GM_1_TEST_PATHS, ...TRUST_GM_2_TEST_PATHS, ...RECOUNT_TEST_PATHS]),
];

export function trustGmBaseBytes(path: string): Buffer {
  return execFileSync("git", ["show", `${TRUST_GM_1_BASE}:${path}`], {
    maxBuffer: 16 * 1024 * 1024,
  });
}
