export const PEOPLE_1B_BASE = "36355b6ac45a836c84c53ec76d4969d2b4b368b8";
export const PEOPLE_1B_RECONCILIATION_BASE = "a1f0c88f077a0359d5990da060d16447d9e7585b";
export const PEOPLE_1B_ORIGINAL_HEAD = "b90bb3f94bbab07df1a83dcb57025a599cdd6d57";
export const PEOPLE_1B_PREDECESSOR_CATALOGUE =
  "03a63ef880710c72fa59e6a61c335f3bcb47250b00d6daffa3961025898911ad";
export const PEOPLE_1B_ORIGINAL_CATALOGUE =
  "3b14a6179033c74bd778bea199130d62e93e303724e2cb873c1d36c7a1aa4cd5";

export const PEOPLE_1B_CATALOGUE =
  "18bca062afb8b8c92fdf028069fec33111fc2bbbf6146bbc718739976b54683e";

export const PEOPLE_1B_ECONOMY_ADMISSION = "packages/engine/src/economy/admission.ts";
export const PEOPLE_1B_ECONOMY_ADMISSION_SHA256 =
  "6db6f2a0361d1f602de9bd0527bb2ae5d83101c03ba239d6887fbd930588c5bd";
export const PEOPLE_1B_ORIGINAL_PRODUCTION_PATHS = [
  PEOPLE_1B_ECONOMY_ADMISSION,
  "packages/engine/src/owners/workshop/generation.ts",
  "packages/engine/src/gm-wait-catalogue-current.ts",
  `packages/engine/gm-wait-catalogue/manifests/${PEOPLE_1B_ORIGINAL_CATALOGUE}.json`,
] as const;

export const PEOPLE_1B_PRODUCTION_PATHS = [
  ...PEOPLE_1B_ORIGINAL_PRODUCTION_PATHS,
  `packages/engine/gm-wait-catalogue/manifests/${PEOPLE_1B_CATALOGUE}.json`,
] as const;
