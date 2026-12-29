import { TRUST_GM_2_CATALOGUE } from "../support/trust-gm-2-scoped-deltas.ts";
import { TRUST_GM_1_CATALOGUE, TRUST_GM_MANIFESTS } from "../support/trust-gm-1-scoped-deltas.ts";
import { GATHER_OTHERS_1_MANIFEST } from "../support/gather-others-1-scoped-deltas.ts";
import { GATHER_DESTINATION_A_MANIFEST } from "../support/gather-destination-a-scoped-deltas.ts";
import { ARRIVE_LOOK_1_MANIFEST } from "../support/arrive-look-1-scoped-deltas.ts";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import {
  GM_WAIT_CATALOGUE_CURRENT_SHA256,
  GM_WAIT_CATALOGUE_RETAINED_SHA256,
} from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { FORCE_1A_MANIFEST } from "../support/force-1a-scoped-deltas.ts";
import { FORCE_2A_MANIFEST } from "../support/force-2a-scoped-deltas.ts";
import { FORCE_2B_MANIFEST } from "../support/force-2b-scoped-deltas.ts";
import {
  atS1BBase,
  S1_B_BASE,
  S1_B_CATALOGUE,
  S1_B_CHANGED_SOURCE_PATHS,
  S1_B_MANIFEST,
  S1_B_NEW_SOURCE_PATHS,
  S1_B_NEW_TEST_PATHS,
  S1_B_RETAINED_TEST_PATHS,
  S1_B_SOURCE_PATHS,
} from "../support/s1-b-scoped-deltas.ts";
import {
  S1_C_BASE,
  S1_C_CATALOGUE,
  S1_C_CHANGED_SOURCE_PATHS,
  S1_C_MANIFEST,
  S1_C_NEW_SOURCE_PATHS,
  S1_C_NEW_TEST_PATHS,
  S1_C_RETAINED_TEST_PATHS,
  S1_C_SOURCE_PATHS,
} from "../support/s1-c-scoped-deltas.ts";
import { S1_W_CATALOGUE } from "../support/s1-w-scoped-deltas.ts";
import { E_O1A_BASE, E_O1A_MANIFEST } from "../support/e-o1a-scoped-deltas.ts";
import { E_O1B_MANIFEST } from "../support/e-o1b-scoped-deltas.ts";
import { E_O2_MANIFEST } from "../support/e-o2-scoped-deltas.ts";
import {
  T_ACT2_A3_A2_CATALOGUE,
  T_ACT2_A3_A2_MANIFEST,
} from "../support/t-act2-a3-a2-scoped-deltas.ts";
import { V2_LANDING_MANIFEST } from "../support/v2-landing-scoped-deltas.ts";
import { P1_MANIFEST } from "../support/p1-scoped-deltas.ts";
import { FORCE_2C_MANIFEST } from "../support/force-2c-scoped-deltas.ts";
import { OFFICE_1_MANIFEST } from "../support/office-1-scoped-deltas.ts";
import { A5T_MANIFEST } from "../support/a5t-scoped-deltas.ts";
import { WAIT_CHAT_1_MANIFEST } from "../support/wait-chat-1-scoped-deltas.ts";
import { COLLECTION_ONE_MANIFEST } from "../support/collection-one-scoped-deltas.ts";
import { ARRIVE_CHAT_1_MANIFEST } from "../support/arrive-chat-1-scoped-deltas.ts";
import { AUDIT_FIX_1_MANIFEST } from "../support/audit-fix-1-scoped-deltas.ts";
import { OFFICE_2A_MANIFEST } from "../support/office-2a-scoped-deltas.ts";
import { AUDIT_FIX_2_MANIFEST } from "../support/audit-fix-2-scoped-deltas.ts";

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);

it("S1-b owns exactly the declared operator, generated catalogue and test changes", () => {
  const actual = git("diff", "--name-status", "--no-renames", S1_B_BASE, S1_C_BASE);
  expect(actual.sort()).toEqual(
    [
      ...[...S1_B_CHANGED_SOURCE_PATHS, ...S1_B_RETAINED_TEST_PATHS].map((path) => `M\t${path}`),
      ...[...S1_B_NEW_SOURCE_PATHS, ...S1_B_NEW_TEST_PATHS].map((path) => `A\t${path}`),
    ].sort(),
  );
  expect(
    S1_B_SOURCE_PATHS.filter((path) => path.startsWith("packages/operator/src/")),
  ).toHaveLength(4);
});

it("S1-b rotates after V1, retains every historical byte, and changes only operator fingerprints", () => {
  const directory = "packages/engine/gm-wait-catalogue/manifests";
  const beforePaths = git("ls-tree", "-r", "--name-only", S1_B_BASE, directory);
  expect(git("ls-tree", "-r", "--name-only", S1_C_BASE, directory).sort()).toEqual(
    [...beforePaths, S1_B_MANIFEST].sort(),
  );
  expect(
    git("diff", "--name-only", "--diff-filter=DMRT", S1_B_BASE, S1_C_BASE, "--", directory),
  ).toEqual([]);
  // main's live listing, with both sides' manifests and the landing's
  expect(
    readdirSync(directory)
      .map((name) => `${directory}/${name}`)
      .sort(),
  ).toEqual(
    [
      ...beforePaths,
      S1_B_MANIFEST,
      S1_C_MANIFEST,
      E_O1A_MANIFEST,
      E_O1B_MANIFEST,
      E_O2_MANIFEST,
      FORCE_1A_MANIFEST,
      V2_LANDING_MANIFEST,
      FORCE_2A_MANIFEST,
      P1_MANIFEST,
      FORCE_2B_MANIFEST,
      OFFICE_1_MANIFEST,
      FORCE_2C_MANIFEST,
      A5T_MANIFEST,
      WAIT_CHAT_1_MANIFEST,
      COLLECTION_ONE_MANIFEST,
      ARRIVE_CHAT_1_MANIFEST,
      AUDIT_FIX_1_MANIFEST,
      OFFICE_2A_MANIFEST,
      AUDIT_FIX_2_MANIFEST,
      ARRIVE_LOOK_1_MANIFEST,
      GATHER_DESTINATION_A_MANIFEST,
      GATHER_OTHERS_1_MANIFEST,
      ...TRUST_GM_MANIFESTS,
    ].sort(),
  );
  for (const path of beforePaths)
    expect(readFileSync(path).equals(atS1BBase(path)), path).toBe(true);
  const bytes = readFileSync(S1_B_MANIFEST);
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(S1_B_CATALOGUE);
  expect(
    git("show", `${S1_C_BASE}:packages/engine/src/gm-wait-catalogue-current.ts`).join("\n"),
  ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${S1_B_CATALOGUE}"`);
  expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(TRUST_GM_2_CATALOGUE);
  expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
    expect.arrayContaining([S1_W_CATALOGUE, T_ACT2_A3_A2_CATALOGUE, S1_B_CATALOGUE]),
  );

  const parse = (input: Buffer) =>
    GmWaitCatalogueManifestV2Schema.parse(JSON.parse(input.toString()));
  const prior = parse(atS1BBase(T_ACT2_A3_A2_MANIFEST));
  const current = parse(bytes);
  const oldFiles = new Map(prior.policy.source_policy.files.map((f) => [f.path, f.sha256]));
  const newFiles = new Map(current.policy.source_policy.files.map((f) => [f.path, f.sha256]));
  expect([...oldFiles.keys()].filter((path) => !newFiles.has(path))).toEqual([]);
  expect(
    [...newFiles]
      .filter(([path, digest]) => oldFiles.get(path) !== digest)
      .map(([path]) => path)
      .sort(),
  ).toEqual(S1_B_SOURCE_PATHS.filter((path) => path.startsWith("packages/operator/src/")).sort());
  current.policy.source_policy.files = prior.policy.source_policy.files;
  expect(current).toEqual(prior);
});

it("S1-c owns exactly its declared successor paths and retains all prior catalogue bytes", () => {
  const actual = git("diff", "--name-status", "--no-renames", S1_C_BASE, E_O1A_BASE);
  expect(actual.sort()).toEqual(
    [
      ...[...S1_C_CHANGED_SOURCE_PATHS, ...S1_C_RETAINED_TEST_PATHS].map((path) => `M\t${path}`),
      ...[...S1_C_NEW_SOURCE_PATHS, ...S1_C_NEW_TEST_PATHS].map((path) => `A\t${path}`),
    ].sort(),
  );

  const directory = "packages/engine/gm-wait-catalogue/manifests";
  const retained = git("ls-tree", "-r", "--name-only", S1_C_BASE, directory);
  expect(git("ls-tree", "-r", "--name-only", E_O1A_BASE, directory).sort()).toEqual(
    [...retained, S1_C_MANIFEST].sort(),
  );
  expect(git("diff", "--name-only", "--diff-filter=DMRT", S1_C_BASE, "--", directory)).toEqual([]);

  const bytes = readFileSync(S1_C_MANIFEST);
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(S1_C_CATALOGUE);
  expect(
    git("show", `${E_O1A_BASE}:packages/engine/src/gm-wait-catalogue-current.ts`).join("\n"),
  ).toContain(`GM_WAIT_CATALOGUE_CURRENT_SHA256 =\n  "${S1_C_CATALOGUE}"`);
  expect(GM_WAIT_CATALOGUE_RETAINED_SHA256).toEqual(
    expect.arrayContaining([S1_B_CATALOGUE, S1_C_CATALOGUE]),
  );
  const parse = (input: Buffer) =>
    GmWaitCatalogueManifestV2Schema.parse(JSON.parse(input.toString()));
  const prior = parse(readFileSync(S1_B_MANIFEST));
  const current = parse(bytes);
  const oldFiles = new Map(prior.policy.source_policy.files.map((f) => [f.path, f.sha256]));
  const newFiles = new Map(current.policy.source_policy.files.map((f) => [f.path, f.sha256]));
  expect([...oldFiles.keys()].filter((path) => !newFiles.has(path))).toEqual([]);
  expect(
    [...newFiles]
      .filter(([path, digest]) => oldFiles.get(path) !== digest)
      .map(([path]) => path)
      .sort(),
  ).toEqual(S1_C_SOURCE_PATHS.filter((path) => path.startsWith("packages/operator/src/")).sort());
  current.policy.source_policy.files = prior.policy.source_policy.files;
  expect(current).toEqual(prior);
});
