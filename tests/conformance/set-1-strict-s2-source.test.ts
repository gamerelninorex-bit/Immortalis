import { TRUST_GM_2_CATALOGUE } from "../support/trust-gm-2-scoped-deltas.ts";
import {
  TRUST_GM_MANIFESTS,
  TRUST_GM_SOURCE_PATHS,
  TRUST_GM_TEST_PATHS,
} from "../support/trust-gm-1-scoped-deltas.ts";
import {
  GATHER_OTHERS_1_MANIFEST,
  GATHER_OTHERS_1_SOURCE_PATHS,
  GATHER_OTHERS_1_TEST_PATHS,
} from "../support/gather-others-1-scoped-deltas.ts";
import {
  GATHER_DESTINATION_A_MANIFEST,
  GATHER_DESTINATION_A_SOURCE_PATHS,
  GATHER_DESTINATION_A_TEST_PATHS,
} from "../support/gather-destination-a-scoped-deltas.ts";
import {
  ARRIVE_LOOK_1_MANIFEST,
  ARRIVE_LOOK_1_SOURCE_PATHS,
  ARRIVE_LOOK_1_TEST_PATHS,
} from "../support/arrive-look-1-scoped-deltas.ts";
import {
  E_O1A_MANIFEST,
  E_O1A_SOURCE_PATHS,
  E_O1A_TEST_PATHS,
} from "../support/e-o1a-scoped-deltas.ts";
import { CI_1_TEST_PATHS } from "../support/ci-1-scoped-deltas.ts";
import {
  S1_C_MANIFEST,
  S1_C_SOURCE_PATHS,
  S1_C_TEST_PATHS,
} from "../support/s1-c-scoped-deltas.ts";
import {
  FORCE_1A_MANIFEST,
  FORCE_1A_SOURCE_PATHS,
  FORCE_1A_TEST_PATHS,
} from "../support/force-1a-scoped-deltas.ts";
import {
  FORCE_2A_MANIFEST,
  FORCE_2A_SOURCE_PATHS,
  FORCE_2A_TEST_PATHS,
} from "../support/force-2a-scoped-deltas.ts";
import {
  FORCE_2B_MANIFEST,
  FORCE_2B_SOURCE_PATHS,
  FORCE_2B_TEST_PATHS,
} from "../support/force-2b-scoped-deltas.ts";
import {
  S1_B_MANIFEST,
  S1_B_SOURCE_PATHS,
  S1_B_TEST_PATHS,
} from "../support/s1-b-scoped-deltas.ts";
import {
  S1_W_MANIFEST,
  S1_W_SOURCE_PATHS,
  S1_W_TEST_PATHS,
} from "../support/s1-w-scoped-deltas.ts";
import {
  T_ACT2_A3_A2_MANIFEST,
  T_ACT2_A3_A2_SOURCE_PATHS,
  T_ACT2_A3_A2_TEST_PATHS,
} from "../support/t-act2-a3-a2-scoped-deltas.ts";
import {
  T_ACT2_A1_MANIFEST,
  T_ACT2_A1_SOURCE_PATHS,
  T_ACT2_A1_TEST_PATHS,
} from "../support/t-act2-a1-scoped-deltas.ts";
import {
  T_ACT2_R1_SOURCE_PATHS,
  T_ACT2_R1_TEST_PATHS,
  T_ACT2_R1_MANIFEST,
} from "../support/t-act2-r1-scoped-deltas.ts";
import {
  SET_1_RELAY_MANIFEST,
  SET_1_RELAY_SOURCE_PATHS,
  SET_1_RELAY_TEST_PATHS,
  beforeSet1RelayOrP5B1,
} from "../support/set-1-relay-scoped-deltas.ts";
import {
  CIVIC_P0_MANIFEST,
  CIVIC_P0_SOURCE_PATHS,
  CIVIC_P0_TEST_PATHS,
} from "../support/act-civic-p0-scoped-deltas.ts";
import {
  P5_A_MANIFEST,
  P5_A_NEW_TEST_PATHS,
  P5_A_PACKAGE_PATHS,
  P5_A_RETAINED_TEST_PATHS,
} from "../support/p5-a-scoped-deltas.ts";
import {
  P5_B1_MANIFEST,
  P5_B1_NEW_TEST_PATHS,
  P5_B1_PACKAGE_PATHS,
  P5_B1_RETAINED_TEST_PATHS,
} from "../support/p5-b1-scoped-deltas.ts";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { P5_S6_CATALOGUE } from "../support/p5-s6-scoped-deltas.ts";
import {
  SET_1_STRICT_S2_BASE,
  SET_1_STRICT_S2_CATALOGUE,
  SET_1_STRICT_S2_CHANGED_SOURCE_PATHS,
  SET_1_STRICT_S2_MANIFEST,
  SET_1_STRICT_S2_NEW_SOURCE_PATHS,
  SET_1_STRICT_S2_PACKAGE_PATHS,
  SET_1_STRICT_S2_TEST_PATHS,
} from "../support/set-1-strict-s2-scoped-deltas.ts";
import {
  SET_1_STRICT_S3_MANIFEST,
  SET_1_STRICT_S3_PACKAGE_PATHS,
  SET_1_STRICT_S3_TEST_PATHS,
} from "../support/set-1-strict-s3-scoped-deltas.ts";
import {
  E_O1B_MANIFEST,
  E_O1B_SOURCE_PATHS,
  E_O1B_TEST_PATHS,
} from "../support/e-o1b-scoped-deltas.ts";
import {
  E_O2_MANIFEST,
  E_O2_SOURCE_PATHS,
  E_O2_TEST_PATHS,
} from "../support/e-o2-scoped-deltas.ts";
import {
  V2_LANDING_MANIFEST,
  V2_LANDING_SOURCE_PATHS,
  V2_LANDING_NEW_TEST_PATHS,
} from "../support/v2-landing-scoped-deltas.ts";
import { P1_MANIFEST, P1_SOURCE_PATHS, P1_TEST_PATHS } from "../support/p1-scoped-deltas.ts";
import {
  FORCE_2C_MANIFEST,
  FORCE_2C_SOURCE_PATHS,
  FORCE_2C_TEST_PATHS,
} from "../support/force-2c-scoped-deltas.ts";
import {
  OFFICE_1_MANIFEST,
  OFFICE_1_SOURCE_PATHS,
  OFFICE_1_TEST_PATHS,
} from "../support/office-1-scoped-deltas.ts";
import { A5T_MANIFEST, A5T_SOURCE_PATHS, A5T_TEST_PATHS } from "../support/a5t-scoped-deltas.ts";
import {
  WAIT_CHAT_1_MANIFEST,
  WAIT_CHAT_1_SOURCE_PATHS,
  WAIT_CHAT_1_TEST_PATHS,
} from "../support/wait-chat-1-scoped-deltas.ts";
import {
  COLLECTION_ONE_MANIFEST,
  COLLECTION_ONE_SOURCE_PATHS,
  COLLECTION_ONE_TEST_PATHS,
} from "../support/collection-one-scoped-deltas.ts";
import {
  ARRIVE_CHAT_1_MANIFEST,
  ARRIVE_CHAT_1_SOURCE_PATHS,
  ARRIVE_CHAT_1_TEST_PATHS,
} from "../support/arrive-chat-1-scoped-deltas.ts";
import {
  AUDIT_FIX_1_MANIFEST,
  AUDIT_FIX_1_SOURCE_PATHS,
  AUDIT_FIX_1_TEST_PATHS,
} from "../support/audit-fix-1-scoped-deltas.ts";
import { HOST_1A_SOURCE_PATHS, HOST_1A_TEST_PATHS } from "../support/host-1a-scoped-deltas.ts";
import {
  OFFICE_2A_MANIFEST,
  OFFICE_2A_SOURCE_PATHS,
  OFFICE_2A_TEST_PATHS,
} from "../support/office-2a-scoped-deltas.ts";
import {
  AUDIT_FIX_2_MANIFEST,
  AUDIT_FIX_2_SOURCE_PATHS,
  AUDIT_FIX_2_TEST_PATHS,
} from "../support/audit-fix-2-scoped-deltas.ts";

const roots = [
  "apps",
  "packages",
  "spec",
  "tools",
  ".github",
  ".dockerignore",
  "package.json",
  "pnpm-lock.yaml",
];
const directory = "packages/engine/gm-wait-catalogue/manifests";
const git = (...args: string[]) => execFileSync("git", args);
const lines = (bytes: Buffer) => bytes.toString("utf8").split("\n").filter(Boolean);
const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

function changed(scope: string[]) {
  return [
    ...new Set([
      ...lines(
        git(
          "-c",
          "core.fileMode=false",
          "diff",
          "--name-only",
          SET_1_STRICT_S2_BASE,
          "--",
          ...scope,
        ),
      ),
      ...lines(git("ls-files", "--others", "--exclude-standard", "--", ...scope)),
    ]),
  ].sort();
}

describe("SET-1 strict setup S2 source custody", () => {
  it("allows exactly the declared production and test paths in the live tree", () => {
    // the later P5 slices' declared paths (SET-1 strict setup S3, then P5 Package A: tests/support/*-scoped-deltas.ts): any other path still fails
    expect(changed(roots)).toEqual(
      [
        ...new Set([
          ...SET_1_STRICT_S2_PACKAGE_PATHS,
          ...SET_1_STRICT_S3_PACKAGE_PATHS,
          ...P5_A_PACKAGE_PATHS,
          ...P5_B1_PACKAGE_PATHS,
          ...SET_1_RELAY_SOURCE_PATHS,
          ...CIVIC_P0_SOURCE_PATHS,
          ...T_ACT2_R1_SOURCE_PATHS,
          ...T_ACT2_A1_SOURCE_PATHS,
          ...S1_W_SOURCE_PATHS,
          ...T_ACT2_A3_A2_SOURCE_PATHS,
          ...S1_B_SOURCE_PATHS,
          ...S1_C_SOURCE_PATHS,
          ...E_O1A_SOURCE_PATHS,
          ...E_O1B_SOURCE_PATHS,
          ...E_O2_SOURCE_PATHS,
          ...FORCE_1A_SOURCE_PATHS,
          ...V2_LANDING_SOURCE_PATHS,
          ...FORCE_2A_SOURCE_PATHS,
          ...P1_SOURCE_PATHS,
          ...FORCE_2B_SOURCE_PATHS,
          ...OFFICE_1_SOURCE_PATHS,
          ...FORCE_2C_SOURCE_PATHS,
          ...A5T_SOURCE_PATHS,
          ...WAIT_CHAT_1_SOURCE_PATHS,
          ...COLLECTION_ONE_SOURCE_PATHS,
          ...ARRIVE_CHAT_1_SOURCE_PATHS,
          ...AUDIT_FIX_1_SOURCE_PATHS,
          ...HOST_1A_SOURCE_PATHS,
          ...OFFICE_2A_SOURCE_PATHS,
          ...AUDIT_FIX_2_SOURCE_PATHS,
          ...ARRIVE_LOOK_1_SOURCE_PATHS,
          ...GATHER_DESTINATION_A_SOURCE_PATHS,
          ...GATHER_OTHERS_1_SOURCE_PATHS,
          ...TRUST_GM_SOURCE_PATHS,
        ]),
      ].sort(),
    );
    expect(changed(["tests"])).toEqual(
      [
        ...new Set([
          ...SET_1_STRICT_S2_TEST_PATHS,
          ...SET_1_STRICT_S3_TEST_PATHS,
          ...P5_A_RETAINED_TEST_PATHS,
          ...P5_A_NEW_TEST_PATHS,
          ...P5_B1_RETAINED_TEST_PATHS,
          ...P5_B1_NEW_TEST_PATHS,
          ...SET_1_RELAY_TEST_PATHS,
          ...CIVIC_P0_TEST_PATHS,
          ...T_ACT2_R1_TEST_PATHS,
          ...T_ACT2_A1_TEST_PATHS,
          ...S1_W_TEST_PATHS,
          ...T_ACT2_A3_A2_TEST_PATHS,
          ...S1_B_TEST_PATHS,
          ...S1_C_TEST_PATHS,
          ...E_O1A_TEST_PATHS,
          ...E_O1B_TEST_PATHS,
          ...E_O2_TEST_PATHS,
          ...CI_1_TEST_PATHS,
          ...FORCE_1A_TEST_PATHS,
          ...V2_LANDING_NEW_TEST_PATHS,
          ...FORCE_2A_TEST_PATHS,
          ...P1_TEST_PATHS,
          ...FORCE_2B_TEST_PATHS,
          ...OFFICE_1_TEST_PATHS,
          ...FORCE_2C_TEST_PATHS,
          ...A5T_TEST_PATHS,
          ...WAIT_CHAT_1_TEST_PATHS,
          ...COLLECTION_ONE_TEST_PATHS,
          ...ARRIVE_CHAT_1_TEST_PATHS,
          ...AUDIT_FIX_1_TEST_PATHS,
          ...HOST_1A_TEST_PATHS,
          ...OFFICE_2A_TEST_PATHS,
          ...AUDIT_FIX_2_TEST_PATHS,
          ...ARRIVE_LOOK_1_TEST_PATHS,
          ...GATHER_DESTINATION_A_TEST_PATHS,
          ...GATHER_OTHERS_1_TEST_PATHS,
          ...TRUST_GM_TEST_PATHS,
        ]),
      ].sort(),
    );
    for (const unchanged of [
      "packages/engine/src/persistence/fs-ops.ts",
      "packages/operator/src/chronology-capture.ts",
      "packages/operator/src/protected-store.ts",
      "spec/f027/spec-lock.json",
      "tools/gen-gm-wait-catalogue.ts",
    ])
      expect(beforeSet1RelayOrP5B1(unchanged), unchanged).toEqual(
        git("show", `${SET_1_STRICT_S2_BASE}:${unchanged}`),
      );
  });

  it("retains every predecessor byte and pins the exact current pointer", () => {
    const prior = lines(git("ls-tree", "-r", "--name-only", SET_1_STRICT_S2_BASE, "--", directory));
    expect(
      readdirSync(directory)
        .map((file) => `${directory}/${file}`)
        .sort(),
    ).toEqual(
      [
        ...prior,
        SET_1_STRICT_S2_MANIFEST,
        SET_1_STRICT_S3_MANIFEST,
        P5_A_MANIFEST,
        P5_B1_MANIFEST,
        SET_1_RELAY_MANIFEST,
        CIVIC_P0_MANIFEST,
        T_ACT2_R1_MANIFEST,
        T_ACT2_A1_MANIFEST,
        S1_W_MANIFEST,
        T_ACT2_A3_A2_MANIFEST,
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
    for (const path of prior) {
      const predecessor = git("show", `${SET_1_STRICT_S2_BASE}:${path}`);
      expect(readFileSync(path).equals(predecessor), path).toBe(true);
    }
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(TRUST_GM_2_CATALOGUE);
    expect(sha256(readFileSync(SET_1_STRICT_S2_MANIFEST))).toBe(SET_1_STRICT_S2_CATALOGUE);
  });

  it("changes only the fingerprints of the declared runtime files", () => {
    const manifest = (path: string) =>
      GmWaitCatalogueManifestV2Schema.parse(JSON.parse(readFileSync(path, "utf8")));
    const before = manifest(`${directory}/${P5_S6_CATALOGUE}.json`);
    const after = manifest(SET_1_STRICT_S2_MANIFEST);
    const left = before.policy.source_policy.files;
    const right = after.policy.source_policy.files;
    expect({
      ...after,
      policy: { ...after.policy, source_policy: { ...after.policy.source_policy, files: [] } },
    }).toEqual({
      ...before,
      policy: { ...before.policy, source_policy: { ...before.policy.source_policy, files: [] } },
    });
    const previous = new Map(left.map(({ path, sha256 }) => [path, sha256]));
    const current = new Map(right.map(({ path, sha256 }) => [path, sha256]));
    expect([...previous.keys()].filter((path) => !current.has(path))).toEqual([]);
    expect(
      [...current]
        .filter(([path, hash]) => previous.get(path) !== hash)
        .map(([path]) => path)
        .sort(),
    ).toEqual(
      [...SET_1_STRICT_S2_CHANGED_SOURCE_PATHS, ...SET_1_STRICT_S2_NEW_SOURCE_PATHS].sort(),
    );
  });
});
