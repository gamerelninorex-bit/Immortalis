// Issue #165 SET-1B, after the test-only integration of Lane 1 PR #168.
export const SET_1B_BASE = "2ea9b6c8a7c1531d505e0f7db3baf4ae2d093135";
export const SET_1B_CATALOGUE = "ff46bd2191cc3d9f62a43397cf8bb5ff7abafe6e9e38f88a6c7f8df0ff1243b5";

export const SET_1B_CATALOGUE_SOURCE_PATHS: readonly string[] = [
  "apps/phone/src/chat-tools.ts",
  "apps/phone/src/locality-evidence.ts",
  "apps/phone/src/recovery.ts",
  "apps/phone/src/scenario.ts",
  "apps/phone/src/server.ts",
  "packages/operator/src/cli.ts",
  "packages/operator/src/observation.ts",
];

export const SET_1B_PACKAGE_PATHS: readonly string[] = [
  ...SET_1B_CATALOGUE_SOURCE_PATHS,
  "packages/operator/src/ordinary-action.ts", // capability documentation only
  "packages/engine/src/gm-wait-catalogue-current.ts",
  `packages/engine/gm-wait-catalogue/manifests/${SET_1B_CATALOGUE}.json`,
];
