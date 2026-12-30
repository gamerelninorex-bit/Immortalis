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
  GATHER_DESTINATION_A_BASE,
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
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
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
import { SET_1_STRICT_S2_MANIFEST } from "../support/set-1-strict-s2-scoped-deltas.ts";
import {
  SET_1_STRICT_S3_BASE,
  SET_1_STRICT_S3_CATALOGUE,
  SET_1_STRICT_S3_CONDUCTOR,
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

const git = (...args: string[]) => execFileSync("git", args);
const lines = (out: Buffer) => out.toString("utf8").split("\n").filter(Boolean);
const directory = "packages/engine/gm-wait-catalogue/manifests";
const changed = (roots: readonly string[]) =>
  [
    ...new Set([
      ...lines(
        git(
          "-c",
          "core.fileMode=false",
          "diff",
          "--name-only",
          SET_1_STRICT_S3_BASE,
          "--",
          ...roots,
        ),
      ),
      ...lines(git("ls-files", "--others", "--exclude-standard", "--", ...roots)),
    ]),
  ].sort();

describe("SET-1 strict setup S3 source custody", () => {
  it("permits exactly the declared S3 files and preserves frozen sources", () => {
    expect(
      changed([
        "apps",
        "packages",
        "spec",
        "tools",
        ".github",
        ".dockerignore",
        "package.json",
        "pnpm-lock.yaml",
      ]),
    ).toEqual(
      [
        ...new Set([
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
    // the later P5 Package A slice's declared paths (tests/support/p5-a-scoped-deltas.ts): any other path still fails
    expect(changed(["tests"])).toEqual(
      [
        ...new Set([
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
    for (const path of [
      "packages/engine/src/persistence/fs-ops.ts",
      "packages/operator/src/chronology-capture.ts",
      "packages/operator/src/protected-store.ts",
      "packages/operator/src/strict-setup-selection.ts",
      "spec/f027/spec-lock.json",
      "tools/gen-gm-wait-catalogue.ts",
      "tests/integration/strict-setup-s2-conductor.test.ts",
    ]) {
      const before =
        path === "packages/operator/src/strict-setup-selection.ts"
          ? git("show", `${GATHER_DESTINATION_A_BASE}:${path}`)
          : beforeSet1RelayOrP5B1(path);
      expect(before, path).toEqual(git("show", `${SET_1_STRICT_S3_BASE}:${path}`));
    }
  });

  it("retains every prior manifest byte and checks the exact current digest", () => {
    const prior = lines(git("ls-tree", "-r", "--name-only", SET_1_STRICT_S3_BASE, "--", directory));
    expect(
      readdirSync(directory)
        .map((path) => `${directory}/${path}`)
        .sort(),
    ).toEqual(
      [
        ...prior,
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
    for (const path of prior)
      expect(readFileSync(path).equals(git("show", `${SET_1_STRICT_S3_BASE}:${path}`)), path).toBe(
        true,
      );
    // SET-1 strict setup S3's catalogue stays retained and byte-exact below; the current pointer is P5 Package A's, the later slice
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(TRUST_GM_2_CATALOGUE);
    expect(createHash("sha256").update(readFileSync(SET_1_STRICT_S3_MANIFEST)).digest("hex")).toBe(
      SET_1_STRICT_S3_CATALOGUE,
    );
  });

  it("changes only the conductor source fingerprint", () => {
    const read = (path: string) =>
      GmWaitCatalogueManifestV2Schema.parse(JSON.parse(readFileSync(path, "utf8")));
    const before = read(SET_1_STRICT_S2_MANIFEST);
    const after = read(SET_1_STRICT_S3_MANIFEST);
    const { files: beforeFiles, ...beforePolicy } = before.policy.source_policy;
    const { files: afterFiles, ...afterPolicy } = after.policy.source_policy;
    expect({ ...after, policy: { ...after.policy, source_policy: afterPolicy } }).toEqual({
      ...before,
      policy: { ...before.policy, source_policy: beforePolicy },
    });
    const fingerprints = new Map(beforeFiles.map((entry) => [entry.path, entry.sha256]));
    expect(afterFiles.map((entry) => entry.path)).toEqual(beforeFiles.map((entry) => entry.path));
    expect(
      afterFiles
        .filter((entry) => fingerprints.get(entry.path) !== entry.sha256)
        .map((entry) => entry.path),
    ).toEqual([SET_1_STRICT_S3_CONDUCTOR]);
  });
});
