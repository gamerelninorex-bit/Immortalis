// SET-1 strict setup S1's production delta. Retained cumulative scopes include only these successor paths.
import { execFileSync } from "node:child_process";
import { beforeCivicP0 } from "./act-civic-p0-scoped-deltas.ts";
import { basename } from "node:path";

export const SET_1_STRICT_S1_BASE = "e7e618391621eb42286a2582ac4f554b0c8ac5f2";
export const SET_1_STRICT_S1_REVIEWED_HEAD = "f627ad5326ff902e7c66789b76c9984144affb82";
export const SET_1_STRICT_S1_REVIEWED_CATALOGUE =
  "0820a85c8cf5af0a49029efb869a881c5543af52d69723705416f655bd934c81";
export const SET_1_STRICT_S1_CATALOGUE =
  "73d9976988abc715db281738aa76a97f73d428063a1ee2878d56430e2a6f3c98";
export const SET_1_STRICT_S1_CATALOGUES = [
  SET_1_STRICT_S1_REVIEWED_CATALOGUE,
  SET_1_STRICT_S1_CATALOGUE,
] as const;

export const SET_1_STRICT_S1_CHANGED_SOURCE_PATHS: readonly string[] = [
  "apps/phone/src/character-evidence.ts",
  "apps/phone/src/route-evidence.ts",
  "apps/phone/src/server.ts",
  "packages/engine/src/gm-wait-catalogue-current.ts",
  "packages/operator/src/index.ts",
  "packages/operator/src/original-pc-locus.ts",
  "packages/operator/src/original-pc.ts",
  "packages/operator/src/session.ts",
  "packages/operator/src/time-initialization.ts",
];

export const SET_1_STRICT_S1_NEW_SOURCE_PATHS: readonly string[] = [
  "packages/operator/src/strict-setup-selection.ts",
];

export const SET_1_STRICT_S1_PACKAGE_PATHS: readonly string[] = [
  ...SET_1_STRICT_S1_CHANGED_SOURCE_PATHS,
  ...SET_1_STRICT_S1_NEW_SOURCE_PATHS,
  ...SET_1_STRICT_S1_CATALOGUES.map(
    (digest) => `packages/engine/gm-wait-catalogue/manifests/${digest}.json`,
  ),
];

export const SET_1_STRICT_S1_NEW_OPERATOR_MODULES = SET_1_STRICT_S1_NEW_SOURCE_PATHS.filter(
  (path) => path.startsWith("packages/operator/src/"),
).map((path) => basename(path));

/** Compare historical pins to the last bytes before S1, only for files in S1's exact scope. */
export function beforeStrictSetupS1(path: string): Buffer {
  return SET_1_STRICT_S1_CHANGED_SOURCE_PATHS.includes(path)
    ? execFileSync("git", ["show", `${SET_1_STRICT_S1_BASE}:${path}`])
    : beforeCivicP0(path);
}
