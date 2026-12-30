import { TRUST_GM_2_CATALOGUE } from "../support/trust-gm-2-scoped-deltas.ts";
import { TRUST_GM_CATALOGUES, TRUST_GM_SOURCE_PATHS } from "../support/trust-gm-1-scoped-deltas.ts";
import {
  GATHER_OTHERS_1_CATALOGUE,
  GATHER_OTHERS_1_SOURCE_PATHS,
} from "../support/gather-others-1-scoped-deltas.ts";
import {
  GATHER_DESTINATION_A_CATALOGUE,
  GATHER_DESTINATION_A_SOURCE_PATHS,
} from "../support/gather-destination-a-scoped-deltas.ts";
import {
  ARRIVE_LOOK_1_CATALOGUE,
  ARRIVE_LOOK_1_SOURCE_PATHS,
} from "../support/arrive-look-1-scoped-deltas.ts";
import { E_O1A_CATALOGUE, E_O1A_SOURCE_PATHS } from "../support/e-o1a-scoped-deltas.ts";
import { S1_C_CATALOGUE, S1_C_SOURCE_PATHS } from "../support/s1-c-scoped-deltas.ts";
import { FORCE_1A_CATALOGUE, FORCE_1A_SOURCE_PATHS } from "../support/force-1a-scoped-deltas.ts";
import { FORCE_2A_CATALOGUE, FORCE_2A_SOURCE_PATHS } from "../support/force-2a-scoped-deltas.ts";
import { FORCE_2B_CATALOGUE, FORCE_2B_SOURCE_PATHS } from "../support/force-2b-scoped-deltas.ts";
import { S1_B_CATALOGUE, S1_B_SOURCE_PATHS } from "../support/s1-b-scoped-deltas.ts";
import { S1_W_CATALOGUE, S1_W_SOURCE_PATHS } from "../support/s1-w-scoped-deltas.ts";
import {
  T_ACT2_A3_A2_CATALOGUE,
  T_ACT2_A3_A2_SOURCE_PATHS,
} from "../support/t-act2-a3-a2-scoped-deltas.ts";
import { T_ACT2_A1_CATALOGUE, T_ACT2_A1_SOURCE_PATHS } from "../support/t-act2-a1-scoped-deltas.ts";
import { T_ACT2_R1_SOURCE_PATHS, T_ACT2_R1_CATALOGUE } from "../support/t-act2-r1-scoped-deltas.ts";
import {
  SET_1_RELAY_CATALOGUE,
  SET_1_RELAY_SOURCE_PATHS,
  beforeSet1Relay,
  set1RelayPredecessorSpecDigest,
} from "../support/set-1-relay-scoped-deltas.ts";
import {
  CIVIC_P0_CATALOGUE,
  CIVIC_P0_SOURCE_PATHS,
} from "../support/act-civic-p0-scoped-deltas.ts";
import { P5_A_CATALOGUE, P5_A_PACKAGE_PATHS } from "../support/p5-a-scoped-deltas.ts";
import { P5_B1_CATALOGUE, P5_B1_PACKAGE_PATHS } from "../support/p5-b1-scoped-deltas.ts";
import {
  SET_1_STRICT_S2_CATALOGUE,
  SET_1_STRICT_S2_PACKAGE_PATHS,
} from "../support/set-1-strict-s2-scoped-deltas.ts";
import {
  SET_1_STRICT_S3_CATALOGUE,
  SET_1_STRICT_S3_PACKAGE_PATHS,
} from "../support/set-1-strict-s3-scoped-deltas.ts";
import {
  SET_1_STRICT_S1_BASE,
  SET_1_STRICT_S1_CATALOGUES,
  SET_1_STRICT_S1_PACKAGE_PATHS,
} from "../support/set-1-strict-s1-scoped-deltas.ts";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  HEALTH_G_BASE,
  HEALTH_G_CATALOGUE,
  HEALTH_G_PACKAGE_PATHS,
} from "../support/health-g-scoped-deltas.ts";
import { P5_S0_CATALOGUE, P5_S0_PACKAGE_PATHS } from "../support/p5-s0-scoped-deltas.ts";
import { P5_S1_CATALOGUE, P5_S1_PACKAGE_PATHS } from "../support/p5-s1-scoped-deltas.ts";
import { P5_S2_CATALOGUE, P5_S2_PACKAGE_PATHS } from "../support/p5-s2-scoped-deltas.ts";
import { P5_S3_CATALOGUE, P5_S3_PACKAGE_PATHS } from "../support/p5-s3-scoped-deltas.ts";
import { P5_S4_CATALOGUE, P5_S4_PACKAGE_PATHS } from "../support/p5-s4-scoped-deltas.ts";
import { P5_S5_CATALOGUE, P5_S5_PACKAGE_PATHS } from "../support/p5-s5-scoped-deltas.ts";
import { P5_S6_CATALOGUE, P5_S6_PACKAGE_PATHS } from "../support/p5-s6-scoped-deltas.ts";
import { E_O1B_CATALOGUE, E_O1B_SOURCE_PATHS } from "../support/e-o1b-scoped-deltas.ts";
import { E_O2_CATALOGUE, E_O2_SOURCE_PATHS } from "../support/e-o2-scoped-deltas.ts";
import {
  V2_LANDING_CATALOGUE,
  V2_LANDING_SOURCE_PATHS,
} from "../support/v2-landing-scoped-deltas.ts";
import { P1_CATALOGUE, P1_SOURCE_PATHS } from "../support/p1-scoped-deltas.ts";
import { FORCE_2C_CATALOGUE, FORCE_2C_SOURCE_PATHS } from "../support/force-2c-scoped-deltas.ts";
import { OFFICE_1_CATALOGUE, OFFICE_1_SOURCE_PATHS } from "../support/office-1-scoped-deltas.ts";
import { A5T_CATALOGUE, A5T_SOURCE_PATHS } from "../support/a5t-scoped-deltas.ts";
import {
  WAIT_CHAT_1_CATALOGUE,
  WAIT_CHAT_1_SOURCE_PATHS,
} from "../support/wait-chat-1-scoped-deltas.ts";
import {
  COLLECTION_ONE_CATALOGUE,
  COLLECTION_ONE_SOURCE_PATHS,
} from "../support/collection-one-scoped-deltas.ts";
import {
  ARRIVE_CHAT_1_CATALOGUE,
  ARRIVE_CHAT_1_SOURCE_PATHS,
} from "../support/arrive-chat-1-scoped-deltas.ts";
import {
  AUDIT_FIX_1_CATALOGUE,
  AUDIT_FIX_1_SOURCE_PATHS,
} from "../support/audit-fix-1-scoped-deltas.ts";
import { HOST_1A_SOURCE_PATHS } from "../support/host-1a-scoped-deltas.ts";
import { OFFICE_2A_CATALOGUE, OFFICE_2A_SOURCE_PATHS } from "../support/office-2a-scoped-deltas.ts";
import {
  AUDIT_FIX_2_CATALOGUE,
  AUDIT_FIX_2_SOURCE_PATHS,
} from "../support/audit-fix-2-scoped-deltas.ts";

const git = (...args: string[]) => execFileSync("git", args, { maxBuffer: 16 * 1024 * 1024 });
const paths = (out: Buffer) => out.toString("utf8").split("\n").filter(Boolean);

describe("R4-G3a scoped source custody", () => {
  it("accounts for the exact shipped scope and preserves the lock and generated spec identity", () => {
    const roots = ["apps", "packages", "spec", "tools", ".github", ".dockerignore"];
    const actual = new Set([
      ...paths(
        git("-c", "core.fileMode=false", "diff", "--name-only", HEALTH_G_BASE, "--", ...roots),
      ),
      ...paths(git("ls-files", "--others", "--exclude-standard", "--", ...roots)),
    ]);
    // G's own scope, plus the later P5 S0, S1, S2, S3, S4, S5 and S6 slices' declared paths (tests/support/p5-s{0,1,2,3,4,5,6}-scoped-deltas.ts) and the SET-1 strict setup S1 successor: any other path still fails
    expect([...actual].sort()).toEqual(
      [
        ...new Set([
          ...HEALTH_G_PACKAGE_PATHS,
          ...P5_S0_PACKAGE_PATHS,
          ...P5_S1_PACKAGE_PATHS,
          ...P5_S2_PACKAGE_PATHS,
          ...P5_S3_PACKAGE_PATHS,
          ...P5_S4_PACKAGE_PATHS,
          ...P5_S5_PACKAGE_PATHS,
          ...P5_S6_PACKAGE_PATHS,
          ...SET_1_STRICT_S1_PACKAGE_PATHS,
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
          ".dockerignore",
        ]),
      ].sort(),
    );
    const lock = "spec/f027/spec-lock.json";
    expect(beforeSet1Relay(lock)).toEqual(git("show", `${HEALTH_G_BASE}:${lock}`));
    const identity = "packages/contracts/src/spec-identity.ts";
    expect(beforeSet1Relay(identity)).toEqual(git("show", `${HEALTH_G_BASE}:${identity}`));
    expect(set1RelayPredecessorSpecDigest()).toBe(
      createHash("sha256").update(beforeSet1Relay(lock)).digest("hex"),
    );
  });

  it("preserves the archived manifests and the authority inventory after the rotation", () => {
    const directory = "packages/engine/gm-wait-catalogue/manifests";
    const archived = new Set(
      paths(git("ls-tree", "-r", "--name-only", HEALTH_G_BASE, "--", directory)),
    );
    expect([
      ...paths(git("diff", "--name-only", "--diff-filter=DMRT", HEALTH_G_BASE, "--", directory)),
      ...paths(
        git("diff", "--name-only", "--diff-filter=DMRT", SET_1_STRICT_S1_BASE, "--", directory),
      ),
    ]).toEqual([]);
    // G's manifest, then the declared P5 (S0, S1, S2, S3, S4, S5, S6) and SET-1 successor manifests (G's stays retained and byte-identical: the diffs above are empty)
    expect(
      readdirSync(directory)
        .filter((name) => !archived.has(`${directory}/${name}`))
        .sort(),
    ).toEqual(
      [
        `${HEALTH_G_CATALOGUE}.json`,
        `${P5_S0_CATALOGUE}.json`,
        `${P5_S1_CATALOGUE}.json`,
        `${P5_S2_CATALOGUE}.json`,
        ...SET_1_STRICT_S1_CATALOGUES.map((digest) => `${digest}.json`),
        `${P5_S3_CATALOGUE}.json`,
        `${P5_S4_CATALOGUE}.json`,
        `${P5_S5_CATALOGUE}.json`,
        `${P5_S6_CATALOGUE}.json`,
        `${SET_1_STRICT_S2_CATALOGUE}.json`,
        `${SET_1_STRICT_S3_CATALOGUE}.json`,
        `${P5_A_CATALOGUE}.json`,
        `${P5_B1_CATALOGUE}.json`,
        `${SET_1_RELAY_CATALOGUE}.json`,
        `${CIVIC_P0_CATALOGUE}.json`,
        `${T_ACT2_R1_CATALOGUE}.json`,
        `${T_ACT2_A1_CATALOGUE}.json`,
        `${S1_W_CATALOGUE}.json`,
        `${T_ACT2_A3_A2_CATALOGUE}.json`,
        `${S1_B_CATALOGUE}.json`,
        `${S1_C_CATALOGUE}.json`,
        `${E_O1A_CATALOGUE}.json`,
        `${E_O1B_CATALOGUE}.json`,
        `${E_O2_CATALOGUE}.json`,
        `${FORCE_1A_CATALOGUE}.json`,
        `${V2_LANDING_CATALOGUE}.json`,
        `${FORCE_2A_CATALOGUE}.json`,
        `${P1_CATALOGUE}.json`,
        `${FORCE_2B_CATALOGUE}.json`,
        `${OFFICE_1_CATALOGUE}.json`,
        `${FORCE_2C_CATALOGUE}.json`,
        `${A5T_CATALOGUE}.json`,
        `${WAIT_CHAT_1_CATALOGUE}.json`,
        `${COLLECTION_ONE_CATALOGUE}.json`,
        `${ARRIVE_CHAT_1_CATALOGUE}.json`,
        `${AUDIT_FIX_1_CATALOGUE}.json`,
        `${OFFICE_2A_CATALOGUE}.json`,
        `${AUDIT_FIX_2_CATALOGUE}.json`,
        `${ARRIVE_LOOK_1_CATALOGUE}.json`,
        `${GATHER_DESTINATION_A_CATALOGUE}.json`,
        `${GATHER_OTHERS_1_CATALOGUE}.json`,
        ...TRUST_GM_CATALOGUES.map((digest) => `${digest}.json`),
      ].sort(),
    );
    expect(archived.has(`${directory}/${HEALTH_G_CATALOGUE}.json`)).toBe(false);
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(TRUST_GM_2_CATALOGUE);
    const manifest = (digest: string) =>
      JSON.parse(readFileSync(`${directory}/${digest}.json`, "utf8"));
    const original = manifest("1e4e1913b51cf7a24796c9489717784f151712f67d9b83a2b0fae748f8b1b18f");
    const current = manifest(HEALTH_G_CATALOGUE);
    type Fingerprint = { readonly path: string; readonly sha256: string };
    const originals = original.policy.source_policy.files as Fingerprint[];
    const fingerprints = current.policy.source_policy.files as Fingerprint[];
    const before = new Map(originals.map(({ path, sha256 }) => [path, sha256]));
    const after = new Map(fingerprints.map(({ path, sha256 }) => [path, sha256]));
    const changed = [...new Set([...before.keys(), ...after.keys()])].filter(
      (p) => before.get(p) !== after.get(p),
    );
    expect(changed.sort()).toEqual(
      HEALTH_G_PACKAGE_PATHS.filter(
        (p) => p.endsWith(".ts") && !p.endsWith("gm-wait-catalogue-current.ts"),
      ).sort(),
    );
    current.policy.source_policy.files = originals;
    expect(current).toEqual(original);
  });
});
