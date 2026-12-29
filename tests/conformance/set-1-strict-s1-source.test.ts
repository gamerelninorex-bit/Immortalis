import { TRUST_GM_2_CATALOGUE } from "../support/trust-gm-2-scoped-deltas.ts";
import { TRUST_GM_SOURCE_PATHS } from "../support/trust-gm-1-scoped-deltas.ts";
import { TRUST_GM_CATALOGUES } from "../support/trust-gm-1-scoped-deltas.ts";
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
import {
  FORCE_1A_CATALOGUE,
  FORCE_1A_CHANGED_SOURCE_PATHS,
  FORCE_1A_NEW_SOURCE_PATHS,
} from "../support/force-1a-scoped-deltas.ts";
import {
  FORCE_2A_CATALOGUE,
  FORCE_2A_CHANGED_SOURCE_PATHS,
  FORCE_2A_NEW_SOURCE_PATHS,
} from "../support/force-2a-scoped-deltas.ts";
import {
  FORCE_2B_CATALOGUE,
  FORCE_2B_CHANGED_SOURCE_PATHS,
  FORCE_2B_NEW_SOURCE_PATHS,
} from "../support/force-2b-scoped-deltas.ts";
import {
  E_O1A_CATALOGUE,
  E_O1A_CHANGED_SOURCE_PATHS,
  E_O1A_NEW_SOURCE_PATHS,
} from "../support/e-o1a-scoped-deltas.ts";
import { S1_C_CATALOGUE, S1_C_NEW_SOURCE_PATHS } from "../support/s1-c-scoped-deltas.ts";
import {
  S1_B_CATALOGUE,
  S1_B_CHANGED_SOURCE_PATHS,
  S1_B_NEW_SOURCE_PATHS,
} from "../support/s1-b-scoped-deltas.ts";
import {
  S1_W_CATALOGUE,
  S1_W_CHANGED_SOURCE_PATHS,
  S1_W_MANIFEST,
} from "../support/s1-w-scoped-deltas.ts";
import {
  T_ACT2_A3_A2_CATALOGUE,
  T_ACT2_A3_A2_CHANGED_SOURCE_PATHS,
  T_ACT2_A3_A2_NEW_SOURCE_PATHS,
} from "../support/t-act2-a3-a2-scoped-deltas.ts";
import {
  T_ACT2_A1_CATALOGUE,
  T_ACT2_A1_CHANGED_SOURCE_PATHS,
  T_ACT2_A1_NEW_SOURCE_PATHS,
} from "../support/t-act2-a1-scoped-deltas.ts";
import {
  T_ACT2_R1_CHANGED_SOURCE_PATHS,
  T_ACT2_R1_NEW_SOURCE_PATHS,
  T_ACT2_R1_CATALOGUE,
} from "../support/t-act2-r1-scoped-deltas.ts";
import {
  SET_1_RELAY_CATALOGUE,
  SET_1_RELAY_CHANGED_SOURCE_PATHS,
  SET_1_RELAY_NEW_SOURCE_PATHS,
} from "../support/set-1-relay-scoped-deltas.ts";
import {
  CIVIC_P0_CATALOGUE,
  CIVIC_P0_CHANGED_SOURCE_PATHS,
  CIVIC_P0_NEW_SOURCE_PATHS,
} from "../support/act-civic-p0-scoped-deltas.ts";
import {
  P5_A_CATALOGUE,
  P5_A_CHANGED_SOURCE_PATHS,
  P5_A_NEW_SOURCE_PATHS,
} from "../support/p5-a-scoped-deltas.ts";
import {
  P5_B1_CATALOGUE,
  P5_B1_CHANGED_SOURCE_PATHS,
  P5_B1_NEW_SOURCE_PATHS,
} from "../support/p5-b1-scoped-deltas.ts";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { P5_S2_CATALOGUE } from "../support/p5-s2-scoped-deltas.ts";
import { P5_S3_CATALOGUE, P5_S3_NEW_SOURCE_PATHS } from "../support/p5-s3-scoped-deltas.ts";
import { P5_S4_CATALOGUE, P5_S4_NEW_SOURCE_PATHS } from "../support/p5-s4-scoped-deltas.ts";
import { P5_S5_CATALOGUE, P5_S5_NEW_SOURCE_PATHS } from "../support/p5-s5-scoped-deltas.ts";
import { P5_S6_CATALOGUE, P5_S6_NEW_SOURCE_PATHS } from "../support/p5-s6-scoped-deltas.ts";
import {
  SET_1_STRICT_S2_CATALOGUE,
  SET_1_STRICT_S2_CHANGED_SOURCE_PATHS,
  SET_1_STRICT_S2_NEW_SOURCE_PATHS,
} from "../support/set-1-strict-s2-scoped-deltas.ts";
import { SET_1_STRICT_S3_CATALOGUE } from "../support/set-1-strict-s3-scoped-deltas.ts";
import {
  SET_1_STRICT_S1_BASE,
  SET_1_STRICT_S1_CATALOGUE,
  SET_1_STRICT_S1_CATALOGUES,
  SET_1_STRICT_S1_CHANGED_SOURCE_PATHS,
  SET_1_STRICT_S1_PACKAGE_PATHS,
  SET_1_STRICT_S1_NEW_SOURCE_PATHS,
  SET_1_STRICT_S1_REVIEWED_CATALOGUE,
  SET_1_STRICT_S1_REVIEWED_HEAD,
} from "../support/set-1-strict-s1-scoped-deltas.ts";
import { GmWaitCatalogueManifestV2Schema } from "../../packages/engine/src/gm-wait-catalogue.ts";
import {
  E_O1B_CATALOGUE,
  E_O1B_CHANGED_SOURCE_PATHS,
  E_O1B_NEW_SOURCE_PATHS,
} from "../support/e-o1b-scoped-deltas.ts";
import {
  E_O2_CATALOGUE,
  E_O2_CHANGED_SOURCE_PATHS,
  E_O2_NEW_SOURCE_PATHS,
} from "../support/e-o2-scoped-deltas.ts";
import {
  V2_LANDING_CATALOGUE,
  V2_LANDING_SOURCE_PATHS,
} from "../support/v2-landing-scoped-deltas.ts";
import { P1_CATALOGUE, P1_NEW_SOURCE_PATHS } from "../support/p1-scoped-deltas.ts";
import {
  FORCE_2C_CATALOGUE,
  FORCE_2C_NEW_SOURCE_PATHS,
} from "../support/force-2c-scoped-deltas.ts";
import {
  OFFICE_1_CATALOGUE,
  OFFICE_1_CHANGED_SOURCE_PATHS,
  OFFICE_1_NEW_SOURCE_PATHS,
} from "../support/office-1-scoped-deltas.ts";
import {
  A5T_CATALOGUE,
  A5T_CHANGED_SOURCE_PATHS,
  A5T_NEW_SOURCE_PATHS,
} from "../support/a5t-scoped-deltas.ts";
import {
  WAIT_CHAT_1_CATALOGUE,
  WAIT_CHAT_1_CHANGED_SOURCE_PATHS,
  WAIT_CHAT_1_NEW_SOURCE_PATHS,
} from "../support/wait-chat-1-scoped-deltas.ts";
import {
  COLLECTION_ONE_CATALOGUE,
  COLLECTION_ONE_CHANGED_SOURCE_PATHS,
  COLLECTION_ONE_NEW_SOURCE_PATHS,
} from "../support/collection-one-scoped-deltas.ts";
import {
  ARRIVE_CHAT_1_CATALOGUE,
  ARRIVE_CHAT_1_CHANGED_SOURCE_PATHS,
  ARRIVE_CHAT_1_NEW_SOURCE_PATHS,
} from "../support/arrive-chat-1-scoped-deltas.ts";
import {
  AUDIT_FIX_1_CATALOGUE,
  AUDIT_FIX_1_CHANGED_SOURCE_PATHS,
  AUDIT_FIX_1_NEW_SOURCE_PATHS,
} from "../support/audit-fix-1-scoped-deltas.ts";
import { HOST_1A_SOURCE_PATHS } from "../support/host-1a-scoped-deltas.ts";
import {
  OFFICE_2A_CATALOGUE,
  OFFICE_2A_CHANGED_SOURCE_PATHS,
  OFFICE_2A_NEW_SOURCE_PATHS,
} from "../support/office-2a-scoped-deltas.ts";
import {
  AUDIT_FIX_2_CATALOGUE,
  AUDIT_FIX_2_CHANGED_SOURCE_PATHS,
  AUDIT_FIX_2_NEW_SOURCE_PATHS,
} from "../support/audit-fix-2-scoped-deltas.ts";

const directory = "packages/engine/gm-wait-catalogue/manifests";
/**
 * The revision the reviewed S1 manifest is read from: accepted main after #190, permanent history (an ancestor of every later main).
 * #190 was squash-merged, so SET_1_STRICT_S1_REVIEWED_HEAD (the Lane 2 PR head) is NOT an ancestor of main and is reachable only while
 * that feature branch exists; no assertion depends on it. The git blob of the reviewed manifest, 0820a85c…, is
 * 10ad5b7217b81c3ba0a35f16d2e12a7e26dda12b at all three of: the reviewed head, this accepted main revision and the P5 S3 candidate
 * (5a2f3845), so comparing against this revision compares the very bytes that were reviewed. The reviewed head stays below as
 * historical provenance only: it is named in a failure message and is never read from git.
 */
const SET_1_ACCEPTED_MAIN = "577fc74c229c1fc90c91290cabc95a83f3d7d9f6";
const manifestPath = (digest: string) => `${directory}/${digest}.json`;
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" });
const lines = (text: string) => text.split("\n").filter(Boolean);
const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

describe("SET-1 strict setup S1 source custody", () => {
  it("allows exactly the declared additions and modifications in the live production tree", () => {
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
    const changed = lines(
      git(
        "-c",
        "core.fileMode=false",
        "diff",
        "--name-status",
        "--no-renames",
        SET_1_STRICT_S1_BASE,
        "--",
        ...roots,
      ),
    );
    const untracked = lines(git("ls-files", "--others", "--exclude-standard", "--", ...roots));
    const alreadyAdded = new Set([
      ...SET_1_STRICT_S1_NEW_SOURCE_PATHS,
      ...S1_C_NEW_SOURCE_PATHS,
      // E-O1b added these after S1's base, so E-O2's edits to them are still additions from here
      ...E_O1B_NEW_SOURCE_PATHS,
      // ARRIVE-CHAT-1 added finish-journey.ts after S1's base.
      ...ARRIVE_CHAT_1_NEW_SOURCE_PATHS,
    ]);
    const expected = [
      ...new Set(
        [
          ...SET_1_STRICT_S1_CHANGED_SOURCE_PATHS,
          ...SET_1_STRICT_S2_CHANGED_SOURCE_PATHS,
          // P5 Package A's edited shared files (tests/support/p5-a-scoped-deltas.ts); the catalogue pointer is the same one
          // (a path P5 added after S1's base, like S3's kernel and S5's predicate, is an addition there, not a modification: it is listed below)
          ...P5_A_CHANGED_SOURCE_PATHS.filter(
            (path) =>
              !P5_S5_NEW_SOURCE_PATHS.includes(path) && !P5_S3_NEW_SOURCE_PATHS.includes(path),
          ),
          // and P5 Package B1's (tests/support/p5-b1-scoped-deltas.ts): the retained archive and the generator's one additive root
          ...P5_B1_CHANGED_SOURCE_PATHS,
          ...SET_1_RELAY_CHANGED_SOURCE_PATHS.filter(
            (path) => !SET_1_STRICT_S2_NEW_SOURCE_PATHS.includes(path),
          ),
          // and ACT-1B / CIVIC-1A P0's edited shared files (tests/support/act-civic-p0-scoped-deltas.ts)
          ...CIVIC_P0_CHANGED_SOURCE_PATHS,
          // and T-ACT2-R1's (tests/support/t-act2-r1-scoped-deltas.ts), policed live against its exact base by t-act2-r1-scope.test.ts
          ...T_ACT2_R1_CHANGED_SOURCE_PATHS,
          // and T-ACT2-A1-R's (tests/support/t-act2-a1-scoped-deltas.ts), policed live against its exact base by t-act2-a1-scope.test.ts
          ...T_ACT2_A1_CHANGED_SOURCE_PATHS,
          ...S1_W_CHANGED_SOURCE_PATHS.filter(
            (path) => !SET_1_STRICT_S2_NEW_SOURCE_PATHS.includes(path),
          ),
          // and T-ACT2 A3→A2's (tests/support/t-act2-a3-a2-scoped-deltas.ts), policed live against its exact base by t-act2-a3-a2-scope.test.ts
          ...T_ACT2_A3_A2_CHANGED_SOURCE_PATHS,
          ...E_O1A_CHANGED_SOURCE_PATHS.filter(
            (path) => !SET_1_STRICT_S2_NEW_SOURCE_PATHS.includes(path),
          ),
          // and FORCE-1a's (tests/support/force-1a-scoped-deltas.ts), policed live against its exact base by force-1a-scope.test.ts; a path a P5
          // slice added after S1's base is an addition there and is listed below
          ...FORCE_1A_CHANGED_SOURCE_PATHS.filter((path) => !P5_S3_NEW_SOURCE_PATHS.includes(path)),
          // and FORCE-2a's, on the same terms (force-2a-scope.test.ts); a path FORCE-1a added is likewise an addition there
          ...FORCE_2A_CHANGED_SOURCE_PATHS.filter(
            (path) =>
              !P5_S3_NEW_SOURCE_PATHS.includes(path) && !FORCE_1A_NEW_SOURCE_PATHS.includes(path),
          ),
          // and FORCE-2b's, on the same terms (force-2b-scope.test.ts); a path either earlier FORCE slice added is likewise an addition there
          ...FORCE_2B_CHANGED_SOURCE_PATHS.filter(
            (path) =>
              !P5_S3_NEW_SOURCE_PATHS.includes(path) &&
              !FORCE_1A_NEW_SOURCE_PATHS.includes(path) &&
              !FORCE_2A_NEW_SOURCE_PATHS.includes(path),
          ),
          ...S1_B_CHANGED_SOURCE_PATHS.filter(
            (path) => !SET_1_STRICT_S2_NEW_SOURCE_PATHS.includes(path),
          ),
          // and E-O1b's (tests/support/e-o1b-scoped-deltas.ts), policed live against its exact base by e-o1b-scope.test.ts
          ...E_O1B_CHANGED_SOURCE_PATHS,
          ...E_O2_CHANGED_SOURCE_PATHS,
          // and OFFICE-1's (tests/support/office-1-scoped-deltas.ts), policed live against its exact base by office-1-scope.test.ts
          // a path CIVIC-1A P0 added after S1's base is an addition there, listed below
          ...OFFICE_1_CHANGED_SOURCE_PATHS.filter(
            (path) => !CIVIC_P0_NEW_SOURCE_PATHS.includes(path),
          ),
          // and A5-T's (tests/support/a5t-scoped-deltas.ts), policed live against its exact base by a5t-scope.test.ts
          ...A5T_CHANGED_SOURCE_PATHS,
          ...WAIT_CHAT_1_CHANGED_SOURCE_PATHS,
          ...COLLECTION_ONE_CHANGED_SOURCE_PATHS,
          // some of these files were added after S1's base, by OFFICE-1, A5-T and WAIT-CHAT-1: they stay additions from here
          ...[
            ...ARRIVE_CHAT_1_CHANGED_SOURCE_PATHS,
            ...AUDIT_FIX_1_CHANGED_SOURCE_PATHS,
            ...OFFICE_2A_CHANGED_SOURCE_PATHS,
            ...AUDIT_FIX_2_CHANGED_SOURCE_PATHS,
          ].filter(
            (path) =>
              !OFFICE_1_NEW_SOURCE_PATHS.includes(path) &&
              !A5T_NEW_SOURCE_PATHS.includes(path) &&
              !WAIT_CHAT_1_NEW_SOURCE_PATHS.includes(path),
          ),
        ]
          .filter((path) => !alreadyAdded.has(path))
          .map((path) => `M\t${path}`),
      ),
      ...SET_1_STRICT_S1_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...SET_1_STRICT_S2_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...SET_1_STRICT_S1_CATALOGUES.map((digest) => `A\t${manifestPath(digest)}`),
      `A\t${manifestPath(SET_1_STRICT_S2_CATALOGUE)}`,
      `A\t${manifestPath(SET_1_STRICT_S3_CATALOGUE)}`,
      // P5 S3's later successor (tests/support/p5-s3-scoped-deltas.ts) adds its kernel and its own manifest; the catalogue pointer is
      // already declared above as modified. Any other live change still fails here.
      ...P5_S3_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      // and P5 S4's (tests/support/p5-s4-scoped-deltas.ts): its mechanism and its own manifest, the same pointer
      ...P5_S4_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      // and P5 S5's (tests/support/p5-s5-scoped-deltas.ts): its predicate and its own manifest, the same pointer
      ...P5_S5_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      // and P5 S6's (tests/support/p5-s6-scoped-deltas.ts): its check and its own manifest, the same pointer
      ...P5_S6_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      // and P5 Package A's: its new modules and its own manifest (tests/support/p5-a-scoped-deltas.ts)
      ...P5_A_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      // and P5 Package B1's: its new modules and its own manifest (tests/support/p5-b1-scoped-deltas.ts)
      ...P5_B1_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...SET_1_RELAY_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      // and ACT-1B / CIVIC-1A P0's: its new modules, its frozen second lock and its own manifest
      ...CIVIC_P0_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      // and T-ACT2-R1's: its new modules and its own manifest (tests/support/t-act2-r1-scoped-deltas.ts)
      ...T_ACT2_R1_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      // and T-ACT2-A1-R's: its one generated manifest (tests/support/t-act2-a1-scoped-deltas.ts)
      ...T_ACT2_A1_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      `A\t${S1_W_MANIFEST}`,
      // and T-ACT2 A3→A2's: its new modules and its one generated manifest
      ...T_ACT2_A3_A2_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...S1_B_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...S1_C_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...E_O1A_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...E_O1B_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...E_O2_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...FORCE_1A_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...V2_LANDING_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...FORCE_2A_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...P1_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...FORCE_2B_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...OFFICE_1_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...FORCE_2C_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...A5T_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...WAIT_CHAT_1_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...COLLECTION_ONE_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...ARRIVE_CHAT_1_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...AUDIT_FIX_1_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...HOST_1A_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...OFFICE_2A_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...AUDIT_FIX_2_NEW_SOURCE_PATHS.map((path) => `A\t${path}`),
      ...ARRIVE_LOOK_1_SOURCE_PATHS.filter((path) =>
        roots.some(
          (root) => path === root || path.startsWith(root.endsWith("/") ? root : `${root}/`),
        ),
      ).map(
        (path) =>
          `${git("ls-tree", SET_1_STRICT_S1_BASE, "--", path).length > 0 ? "M" : "A"}\t${path}`,
      ),
      ...GATHER_DESTINATION_A_SOURCE_PATHS.filter((path) =>
        roots.some(
          (root) => path === root || path.startsWith(root.endsWith("/") ? root : `${root}/`),
        ),
      ).map(
        (path) =>
          `${git("ls-tree", SET_1_STRICT_S1_BASE, "--", path).length > 0 ? "M" : "A"}\t${path}`,
      ),
      ...GATHER_OTHERS_1_SOURCE_PATHS.filter((path) =>
        roots.some(
          (root) => path === root || path.startsWith(root.endsWith("/") ? root : `${root}/`),
        ),
      ).map(
        (path) =>
          `${git("ls-tree", SET_1_STRICT_S1_BASE, "--", path).length > 0 ? "M" : "A"}\t${path}`,
      ),
      ...TRUST_GM_SOURCE_PATHS.filter((path) =>
        roots.some(
          (root) => path === root || path.startsWith(root.endsWith("/") ? root : `${root}/`),
        ),
      ).map(
        (path) =>
          `${git("ls-tree", SET_1_STRICT_S1_BASE, "--", path).length > 0 ? "M" : "A"}\t${path}`,
      ),
    ];
    expect([...changed, ...untracked.map((path) => `A\t${path}`)].sort()).toEqual(
      [...new Set(expected)].sort(),
    );
  });

  it("keeps the dispatch archive and the reviewed S1 manifest identical and pins the repaired pointer", () => {
    const archived = lines(
      git("ls-tree", "-r", "--name-only", SET_1_STRICT_S1_BASE, "--", directory),
    );
    expect(
      lines(
        git("diff", "--name-only", "--diff-filter=DMRT", SET_1_STRICT_S1_BASE, "--", directory),
      ),
    ).toEqual([]);
    const currentArchive = readdirSync(directory)
      .map((name) => `${directory}/${name}`)
      .sort();
    expect(currentArchive).toEqual(
      [
        ...archived,
        ...SET_1_STRICT_S1_CATALOGUES.map(manifestPath),
        // P5 S3's one later rotation; SET-1's two manifests stay retained and byte-identical alongside it
        manifestPath(P5_S3_CATALOGUE),
        // and P5 S4's, then P5 S5's and P5 S6's
        manifestPath(P5_S4_CATALOGUE),
        manifestPath(P5_S5_CATALOGUE),
        manifestPath(P5_S6_CATALOGUE),
        manifestPath(SET_1_STRICT_S2_CATALOGUE),
        manifestPath(SET_1_STRICT_S3_CATALOGUE),
        manifestPath(P5_A_CATALOGUE),
        manifestPath(P5_B1_CATALOGUE),
        manifestPath(SET_1_RELAY_CATALOGUE),
        manifestPath(CIVIC_P0_CATALOGUE),
        manifestPath(T_ACT2_R1_CATALOGUE),
        manifestPath(T_ACT2_A1_CATALOGUE),
        manifestPath(S1_W_CATALOGUE),
        manifestPath(T_ACT2_A3_A2_CATALOGUE),
        manifestPath(S1_B_CATALOGUE),
        manifestPath(S1_C_CATALOGUE),
        manifestPath(E_O1A_CATALOGUE),
        manifestPath(E_O1B_CATALOGUE),
        manifestPath(E_O2_CATALOGUE),
        manifestPath(FORCE_1A_CATALOGUE),
        manifestPath(V2_LANDING_CATALOGUE),
        manifestPath(FORCE_2A_CATALOGUE),
        manifestPath(P1_CATALOGUE),
        manifestPath(FORCE_2B_CATALOGUE),
        manifestPath(OFFICE_1_CATALOGUE),
        manifestPath(FORCE_2C_CATALOGUE),
        manifestPath(A5T_CATALOGUE),
        manifestPath(WAIT_CHAT_1_CATALOGUE),
        manifestPath(COLLECTION_ONE_CATALOGUE),
        manifestPath(ARRIVE_CHAT_1_CATALOGUE),
        manifestPath(AUDIT_FIX_1_CATALOGUE),
        manifestPath(OFFICE_2A_CATALOGUE),
        manifestPath(AUDIT_FIX_2_CATALOGUE),
        manifestPath(ARRIVE_LOOK_1_CATALOGUE),
        manifestPath(GATHER_DESTINATION_A_CATALOGUE),
        manifestPath(GATHER_OTHERS_1_CATALOGUE),
        ...TRUST_GM_CATALOGUES.map(manifestPath),
      ].sort(),
    );
    expect(currentArchive).toContain(manifestPath(SET_1_STRICT_S1_CATALOGUE));
    const reviewed = manifestPath(SET_1_STRICT_S1_REVIEWED_CATALOGUE);
    const reviewedBytes = execFileSync("git", ["show", `${SET_1_ACCEPTED_MAIN}:${reviewed}`]);
    expect(
      readFileSync(reviewed).equals(reviewedBytes),
      `${reviewed} must stay byte-identical to the manifest reviewed at ${SET_1_STRICT_S1_REVIEWED_HEAD} and accepted at ${SET_1_ACCEPTED_MAIN}`,
    ).toBe(true);
    // P5 Package B1 carries the current pointer, after P5 Package A, SET-1 strict setup S3 and P5 S6.
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(TRUST_GM_2_CATALOGUE);
    for (const path of currentArchive)
      expect(sha256(readFileSync(path)), path).toBe(path.slice(directory.length + 1, -5));
  });

  it("changes only source fingerprints for the declared runtime files", () => {
    const read = (digest: string) =>
      GmWaitCatalogueManifestV2Schema.parse(JSON.parse(readFileSync(manifestPath(digest), "utf8")));
    const before = read(P5_S2_CATALOGUE);
    const after = read(SET_1_STRICT_S1_CATALOGUE);
    const { source_policy: previousSource, ...previousPolicy } = before.policy;
    const { source_policy: currentSource, ...currentPolicy } = after.policy;
    expect({ ...after, policy: currentPolicy }).toEqual({ ...before, policy: previousPolicy });
    expect({ ...currentSource, files: [] }).toEqual({ ...previousSource, files: [] });
    const previous = new Map(previousSource.files.map(({ path, sha256 }) => [path, sha256]));
    const current = new Map(currentSource.files.map(({ path, sha256 }) => [path, sha256]));
    expect([...previous.keys()].filter((path) => !current.has(path))).toEqual([]);
    expect(
      [...current]
        .filter(([path, hash]) => previous.get(path) !== hash)
        .map(([path]) => path)
        .sort(),
    ).toEqual(
      SET_1_STRICT_S1_PACKAGE_PATHS.filter(
        (path) => path.endsWith(".ts") && !path.endsWith("gm-wait-catalogue-current.ts"),
      ).sort(),
    );
  });
});
