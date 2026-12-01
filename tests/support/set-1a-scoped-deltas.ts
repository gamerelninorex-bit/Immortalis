// Issue #165. Current scope inventory extends these predecessor suites' path sets.
export const SET_1A_BASE = "265b7cf772425e688f0c2b6d9144bceb9af06907";
const SET_1A_REVIEWED_CATALOGUE =
  "e2015a83d8f95a9fbed2651c2df40f101843b31de4905cbed913b986321bf563";
export const SET_1A_CATALOGUE = "014f97bfcb1d3fbe049057e7f76fe2a5b7476320b5adc43a78a2de8db5dca753";

export const SET_1A_SOURCE_PATHS: readonly string[] = [
  "apps/phone/src/chat-tools.ts",
  "apps/phone/src/route-stages.ts",
  "apps/phone/src/route-status.ts",
  "packages/contracts/src/pc-collection.ts",
  "packages/engine/src/pc-collection/adapter.ts",
  "packages/engine/src/pc-collection/admission.ts",
  "packages/engine/src/pc-collection/baseline-duration.ts",
  "packages/engine/src/pc-collection/derive.ts",
  "packages/engine/src/pc-collection/determinations.ts",
  "packages/operator/src/collection-referee.ts",
];

export const SET_1A_PACKAGE_PATHS: readonly string[] = [
  ...SET_1A_SOURCE_PATHS,
  "packages/engine/src/gm-wait-catalogue-current.ts",
  `packages/engine/gm-wait-catalogue/manifests/${SET_1A_REVIEWED_CATALOGUE}.json`,
  `packages/engine/gm-wait-catalogue/manifests/${SET_1A_CATALOGUE}.json`,
];
