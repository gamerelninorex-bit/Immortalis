// Issue #171, after the independent acceptance of SET-1B.
export const TABLE_1A_BASE = "7c5830603308fe12cace04b3bba7f2f60a6ac383";
export const TABLE_1A_CATALOGUE =
  "cfbd6ff50d71b366f7146d3e5a25aace168ebfe604e4b3937757a7b98c4f8e43";

export const TABLE_1A_SOURCE_PATHS: readonly string[] = [
  "apps/phone/src/chat-tools.ts",
  "apps/phone/src/play-context.ts",
  "apps/phone/src/play-evidence.ts",
];

export const TABLE_1A_PACKAGE_PATHS: readonly string[] = [
  ...TABLE_1A_SOURCE_PATHS,
  "packages/engine/src/gm-wait-catalogue-current.ts",
  `packages/engine/gm-wait-catalogue/manifests/${TABLE_1A_CATALOGUE}.json`,
];
