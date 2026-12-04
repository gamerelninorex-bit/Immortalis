/** G3a cumulative source scope for the dispatched successor. Earlier slices retain their own pins. */
export const HEALTH_G_BASE = "1d734c68b36b64bbb3e7cbe19e7a53aa64d8b223";
export const HEALTH_G_CATALOGUE =
  "0553860119c313dc1bdca8f3c3a8f2390e39843d5f53d62a1540e9fa32ded078";
export const HEALTH_G_CHANGED_SOURCE_PATHS: readonly string[] = [
  "packages/engine/src/commit/campaign-core.ts",
  "packages/engine/src/commit/verified-seed.ts",
  "packages/engine/src/gm-wait-catalogue-current.ts",
  "packages/engine/src/gm-wait-custody.ts",
  "packages/engine/src/owners/admission.ts",
  "packages/engine/src/owners/extension.ts",
  "packages/engine/src/owners/workshop/generation.ts",
  "packages/engine/src/persistence/checkpoint-package.ts",
  "packages/engine/src/temporal/coordinator.ts",
];
export const HEALTH_G_PACKAGE_PATHS = [
  ...HEALTH_G_CHANGED_SOURCE_PATHS,
  "packages/engine/src/temporal/health-guard.ts",
  `packages/engine/gm-wait-catalogue/manifests/${HEALTH_G_CATALOGUE}.json`,
];
