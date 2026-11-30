export const SOC_1A_BASE = "2a410f180555cce165c2d03f2f6182c947930bfa";
export const SOC_1A_CATALOGUE = "496661454a9db720aef976430d10cb7c4a67ab152ecd56cc0ba9e4d06b733825";

export const SOC_1A_CULTURE_VERIFIER = "packages/engine/src/culture/population-scope.ts";
export const SOC_1A_WORKSHOP_GENERATION = "packages/engine/src/owners/workshop/generation.ts";

export const SOC_1A_PRODUCTION_PATHS = [
  SOC_1A_CULTURE_VERIFIER,
  SOC_1A_WORKSHOP_GENERATION,
  "packages/engine/src/gm-wait-catalogue-current.ts",
  `packages/engine/gm-wait-catalogue/manifests/${SOC_1A_CATALOGUE}.json`,
] as const;
