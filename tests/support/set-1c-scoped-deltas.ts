// Issue #175 and its two RED amendments, after TABLE-1A integration.
export const SET_1C_BASE = "f551e5a54afd97bee79d00ffce28d4cc7fe15bba";
export const SET_1C_CATALOGUE = "aaf0c52c75132bed47aad06116829d13f0b2b90f7b39e5122b0247837ca06b33";

export const SET_1C_SOURCE_PATHS: readonly string[] = [
  "apps/phone/src/chat-tools.ts",
  "apps/phone/src/recovery.ts",
];

export const SET_1C_PACKAGE_PATHS: readonly string[] = [
  ...SET_1C_SOURCE_PATHS,
  "packages/engine/src/gm-wait-catalogue-current.ts",
  `packages/engine/gm-wait-catalogue/manifests/${SET_1C_CATALOGUE}.json`,
];
