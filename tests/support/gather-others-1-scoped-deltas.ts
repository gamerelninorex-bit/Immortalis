import { TRUST_GM_1_PRODUCTION_PATHS, trustGmBaseBytes } from "./trust-gm-1-scoped-deltas.ts";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { GATHER_DESTINATION_A_MERGE } from "./gather-destination-a-scoped-deltas.ts";

export const GATHER_OTHERS_1_BASE = GATHER_DESTINATION_A_MERGE;
export const GATHER_OTHERS_1_CATALOGUE =
  "4cc95bce8850c7f840b177fa7ca2d04d549f89bc179bf859f2dd84df31c93a0c";
export const GATHER_OTHERS_1_MANIFEST = `packages/engine/gm-wait-catalogue/manifests/${GATHER_OTHERS_1_CATALOGUE}.json`;
export const GATHER_OTHERS_1_PRODUCTION_PATHS: readonly string[] = [
  "apps/phone/src/chat-tools.ts",
  "apps/phone/src/collection-recovery.ts",
  "apps/phone/src/request-commitments.ts",
  "apps/phone/src/route-plan.ts",
  "apps/phone/src/route-status.ts",
  "apps/phone/src/server.ts",
  "packages/contracts/src/spec-identity.ts",
  "packages/engine/src/initial-setup/projection.ts",
  "packages/engine/src/pc-collection/adapter.ts",
  "packages/engine/src/pc-collection/admission.ts",
  "packages/engine/src/pc-collection/determinations.ts",
  "packages/engine/src/pc-collection/lapse.ts",
  "packages/engine/src/pc-collection/rules.ts",
  "packages/operator/src/closed-setting.ts",
  "packages/operator/src/collection-referee.ts",
  "packages/operator/src/commands.ts",
];
export const GATHER_OTHERS_1_SOURCE_PATHS: readonly string[] = [
  ...GATHER_OTHERS_1_PRODUCTION_PATHS,
  "packages/engine/src/gm-wait-catalogue-current.ts",
  GATHER_OTHERS_1_MANIFEST,
  "spec/f027/spec-lock.json",
  "tools/check-spec.ts",
];
export const GATHER_OTHERS_1_DOCUMENT_PATHS: readonly string[] = [
  "docs/chat-adapter.md",
  "docs/pc-collection-foundation.md",
];
export const GATHER_OTHERS_1_TEST_PATHS: readonly string[] = [
  "tests/conformance/a1-1-scope-conformance.test.ts",
  "tests/conformance/actor-presence-conformance.test.ts",
  "tests/conformance/arrived-look-lock.test.ts",
  "tests/conformance/auditory-premises-conformance.test.ts",
  "tests/conformance/b1-s1-scope-conformance.test.ts",
  "tests/conformance/b1-s2s3-scope-conformance.test.ts",
  "tests/conformance/civic-p0-lock.test.ts",
  "tests/conformance/clock-origin-custody-conformance.test.ts",
  "tests/conformance/current-look-lowering-conformance.test.ts",
  "tests/conformance/gather-destination-a-scope.test.ts",
  "tests/conformance/gather-others-1-scope.test.ts",
  "tests/conformance/health-g-source.test.ts",
  "tests/conformance/historical-pin-provenance-conformance.test.ts",
  "tests/conformance/initial-locality-c1c2-registration.test.ts",
  "tests/conformance/operator-conformance.test.ts",
  "tests/conformance/p5-a-source.test.ts",
  "tests/conformance/p5-b1-source.test.ts",
  "tests/conformance/p5-s0-source.test.ts",
  "tests/conformance/p5-s1-source.test.ts",
  "tests/conformance/p5-s2-source.test.ts",
  "tests/conformance/p5-s3-source.test.ts",
  "tests/conformance/p5-s4-source.test.ts",
  "tests/conformance/p5-s5-source.test.ts",
  "tests/conformance/p5-s6-source.test.ts",
  "tests/conformance/s1-b-scope.test.ts",
  "tests/conformance/set-1-relay-lock.test.ts",
  "tests/conformance/set-1-strict-s1-source.test.ts",
  "tests/conformance/set-1-strict-s2-source.test.ts",
  "tests/conformance/set-1-strict-s3-source.test.ts",
  "tests/conformance/t-act2-a1-scope.test.ts",
  "tests/conformance/t-act2-a3-a2-scope.test.ts",
  "tests/conformance/t-act2-r1-scope.test.ts",
  "tests/integration/formation-captives-detachment.test.ts",
  "tests/integration/formation-cost.test.ts",
  "tests/integration/gather-destination-a.test.ts",
  "tests/integration/initial-population-first-close.test.ts",
  "tests/integration/office-found.test.ts",
  "tests/integration/p5-s0-inert-possession.test.ts",
  "tests/integration/p5-s1-inert-release.test.ts",
  "tests/integration/p5-s2-inert-occupancy.test.ts",
  "tests/integration/pc-collection-bootstrap-loop.test.ts",
  "tests/integration/population-stage-authority.test.ts",
  "tests/integration/strict-setup-s3-opening.test.ts",
  "tests/support/act-1a1-predecessor.ts",
  "tests/support/gather-destination-a-scoped-deltas.ts",
  "tests/support/gather-others-1-journals.ts",
  "tests/support/gather-others-1-scoped-deltas.ts",
  "tests/support/present-day-identities.ts",
];

/** Give earlier source-scope witnesses the exact predecessor bytes for this package's later changes. */
export const beforeGatherOthersOver =
  (read: (path: string) => Buffer) =>
  (path: string): Buffer => {
    const readBytes = read(path);
    const live = readFileSync(path);
    const successor = TRUST_GM_1_PRODUCTION_PATHS.includes(path) ? trustGmBaseBytes(path) : live;
    const earlier = readBytes.equals(live) ? successor : readBytes;
    return GATHER_OTHERS_1_PRODUCTION_PATHS.includes(path) && earlier.equals(successor)
      ? execFileSync("git", ["show", `${GATHER_OTHERS_1_BASE}:${path}`], {
          maxBuffer: 16 * 1024 * 1024,
        })
      : earlier;
  };
