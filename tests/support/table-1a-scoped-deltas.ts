// Issue #171, after the independent acceptance of SET-1B.
export const TABLE_1A_BASE = "7c5830603308fe12cace04b3bba7f2f60a6ac383";
export const TABLE_1A_ORIGINAL_HEAD = "65100e4ea5e0542111245f635b7f62f578a1dadc";
export const TABLE_1A_INTEGRATION_BASE = "f7744a3126fae5d13c3d8859f100fafe00a27216";
export const TABLE_1A_ORIGINAL_CATALOGUE =
  "cfbd6ff50d71b366f7146d3e5a25aace168ebfe604e4b3937757a7b98c4f8e43";
export const TABLE_1A_CATALOGUE =
  "bf9c3de21f9208085b2c7289b2e94671723b2751bf9aabe60526fded4f26fc16";

export const TABLE_1A_SOURCE_PATHS: readonly string[] = [
  "apps/phone/src/chat-tools.ts",
  "apps/phone/src/play-context.ts",
  "apps/phone/src/play-evidence.ts",
];

export const TABLE_1A_PACKAGE_PATHS: readonly string[] = [
  ...TABLE_1A_SOURCE_PATHS,
  "packages/engine/src/gm-wait-catalogue-current.ts",
  `packages/engine/gm-wait-catalogue/manifests/${TABLE_1A_ORIGINAL_CATALOGUE}.json`,
  `packages/engine/gm-wait-catalogue/manifests/${TABLE_1A_CATALOGUE}.json`,
];
