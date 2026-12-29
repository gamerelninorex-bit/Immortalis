import {
  TRUST_GM_1_BASE,
  TRUST_GM_1_CATALOGUE,
  TRUST_GM_1_DOCUMENT_PATHS,
  TRUST_GM_1_SOURCE_PATHS,
} from "../support/trust-gm-1-scoped-deltas.ts";
import {
  GATHER_OTHERS_1_CATALOGUE,
  GATHER_OTHERS_1_DOCUMENT_PATHS,
  GATHER_OTHERS_1_SOURCE_PATHS,
  beforeGatherOthersOver,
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
import {
  FORCE_1A_CATALOGUE,
  FORCE_1A_DOCUMENT_PATHS,
  FORCE_1A_SOURCE_PATHS,
} from "../support/force-1a-scoped-deltas.ts";
import {
  FORCE_2A_BASE,
  FORCE_2A_CATALOGUE,
  FORCE_2A_DOCUMENT_PATHS,
  FORCE_2A_SOURCE_PATHS,
} from "../support/force-2a-scoped-deltas.ts";
import {
  FORCE_2B_CATALOGUE,
  FORCE_2B_DOCUMENT_PATHS,
  FORCE_2B_SOURCE_PATHS,
} from "../support/force-2b-scoped-deltas.ts";
import { S1_B_CATALOGUE, S1_B_SOURCE_PATHS } from "../support/s1-b-scoped-deltas.ts";
import { S1_W_CATALOGUE, S1_W_SOURCE_PATHS } from "../support/s1-w-scoped-deltas.ts";
import {
  T_ACT2_A3_A2_CATALOGUE,
  T_ACT2_A3_A2_SOURCE_PATHS,
} from "../support/t-act2-a3-a2-scoped-deltas.ts";
import {
  T_ACT2_A1_APPS_PACKAGES_PATHS,
  T_ACT2_A1_CATALOGUE,
  T_ACT2_A1_SOURCE_PATHS,
} from "../support/t-act2-a1-scoped-deltas.ts";
import {
  T_ACT2_R1_APPS_PACKAGES_PATHS,
  T_ACT2_R1_CATALOGUE,
  T_ACT2_R1_DOCUMENT_PATHS,
  T_ACT2_R1_SOURCE_PATHS,
} from "../support/t-act2-r1-scoped-deltas.ts";
import {
  CIVIC_P0_APPS_PACKAGES_PATHS,
  CIVIC_P0_CATALOGUE,
  CIVIC_P0_SOURCE_PATHS,
} from "../support/act-civic-p0-scoped-deltas.ts";
import {
  SET_1_RELAY_APPS_PACKAGES_PATHS,
  SET_1_RELAY_CATALOGUE,
  SET_1_RELAY_SOURCE_PATHS,
  beforeSet1Relay,
} from "../support/set-1-relay-scoped-deltas.ts";
import { P5_A_CATALOGUE, P5_A_PACKAGE_PATHS } from "../support/p5-a-scoped-deltas.ts";
import {
  P5_B1_APPS_PACKAGES_PATHS,
  P5_B1_CATALOGUE,
  P5_B1_PACKAGE_PATHS,
} from "../support/p5-b1-scoped-deltas.ts";
import {
  SET_1_STRICT_S2_CATALOGUE,
  SET_1_STRICT_S2_PACKAGE_PATHS,
} from "../support/set-1-strict-s2-scoped-deltas.ts";
import {
  SET_1_STRICT_S3_CATALOGUE,
  SET_1_STRICT_S3_PACKAGE_PATHS,
} from "../support/set-1-strict-s3-scoped-deltas.ts";
// BLUE H-PROVENANCE-3: the exhaustive census of the historical identity claims older conformance suites make about the source paths and trees PR #94
// changed. MECHANISM ONLY; a clerical source-faithfulness check, not a behavioural one.
//
// What it proves, in order:
//   1. the inventory (tests/support/historical-pin-inventory.ts) is complete and consistent: every claim is about a changed path in an examined suite;
//   2. a programmatic CENSUS of every examined suite as it is now: a pin on a path or tree PR #94 changed holds only its recorded historical value
//      (never a present-day one); every pin on a path PR #94 did not change still equals the working tree (the "exempted unchanged paths");
//   3. where the Git history is available, every recorded historical value matches its own commit: the value main (8fda533) carried, and where the
//      suite names a base commit, the value at THAT commit. A shallow checkout skips these and says so; it never claims them;
//   4. present-day identities are stated only in tests/support/present-day-identities.ts, and the table matches the working tree;
//   5. a contemporary hash substituted into a historical assertion is caught, and the genuine historical values are not flagged.
import {
  SET_1_STRICT_S1_CATALOGUES,
  SET_1_STRICT_S1_PACKAGE_PATHS,
} from "../support/set-1-strict-s1-scoped-deltas.ts";
import { ACT_1A1_ADMISSION_SPEC_LOCK_SHA256 } from "../../packages/engine/src/pc-collection/rules.ts";
import {
  ACT_1A1_BASE,
  ACT_1A1_INTEGRATION_BASE,
  ACT_1A1_PACKAGE_PATHS,
  predecessorHash,
  predecessorBytes,
  ACT_1A1_RELEASE_SOURCE_PATHS,
  ACT_1A1_SOURCE_PATHS,
  ACT_1A1_LINEAGE,
  ACT_1A1_LOWERING,
} from "../support/act-1a1-predecessor.ts";
import { WAIT_4B1_CATALOGUE, WAIT_4B1_PACKAGE_PATHS } from "../support/wait-4b1-scoped-deltas.ts";
import { WAIT_4B2A_PACKAGE_PATHS } from "../support/wait-4b2a-scoped-deltas.ts";
import {
  SET_1A_BASE,
  SET_1A_CATALOGUE,
  SET_1A_PACKAGE_PATHS,
  SET_1A_SOURCE_PATHS,
} from "../support/set-1a-scoped-deltas.ts";
import {
  SET_1B_BASE,
  SET_1B_CATALOGUE,
  SET_1B_CATALOGUE_SOURCE_PATHS,
  SET_1B_PACKAGE_PATHS,
} from "../support/set-1b-scoped-deltas.ts";
import {
  SET_1C_BASE,
  SET_1C_CATALOGUE,
  SET_1C_PACKAGE_PATHS,
  SET_1C_SOURCE_PATHS,
} from "../support/set-1c-scoped-deltas.ts";
import {
  WAIT_4B2F_BASE,
  WAIT_4B2F_CATALOGUE,
  WAIT_4B2F_PACKAGE_PATHS,
  WAIT_4B2F_PRIOR_CATALOGUE,
  WAIT_4B2F_SOURCE_PATHS,
  WAIT_4B2F_TRANSITION,
} from "../support/wait-4b2f-scoped-deltas.ts";
import {
  TABLE_1A_BASE,
  TABLE_1A_CATALOGUE,
  TABLE_1A_INTEGRATION_BASE,
  TABLE_1A_ORIGINAL_CATALOGUE,
  TABLE_1A_ORIGINAL_HEAD,
  TABLE_1A_PACKAGE_PATHS,
  TABLE_1A_SOURCE_PATHS,
} from "../support/table-1a-scoped-deltas.ts";
import {
  WAIT_4B2B_CATALOGUE,
  WAIT_4B2B_PACKAGE_PATHS,
} from "../support/wait-4b2b-scoped-deltas.ts";
import {
  WAIT_4B2D_AMENDED_CATALOGUE,
  WAIT_4B2D_PACKAGE_PATHS,
} from "../support/wait-4b2d-scoped-deltas.ts";
import {
  atMergedB2,
  IF6B_SHARED_DELTAS,
  if6bSuccessorIdentity,
} from "../support/if6b-scoped-delta.ts";
import { B3_PACKAGE_PATHS, B3_SHARED_DELTAS, gitB3BaseFile } from "../support/b3-scoped-deltas.ts";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { A05_BASE_COMMIT, A05_SOURCE_DELTAS } from "../support/a05-scoped-deltas.ts";
import {
  RP1_STAGE2_BASE,
  RP1_STAGE2_BASE_TREE,
  RP1_STAGE2_DELTAS,
} from "../support/rp1-stage2-deltas.ts";
import { RP2_BASE, RP2_BASE_TREE, RP2_SOURCE_DELTAS } from "../support/rp2-source-deltas.ts";
import { A0_BASE_COMMIT, A0_PACKAGE_PATHS } from "../support/a0-scoped-deltas.ts";
import { A1_1_PACKAGE_PATHS } from "../support/a1-1-scoped-deltas.ts";
import { B2_PACKAGE_PATHS, bytesNowGiven, unionPaths } from "../support/b2-scoped-deltas.ts";
import { B1_S2S3_PACKAGE_PATHS } from "../support/b1-s2s3-scoped-deltas.ts";
import { A1_2A_PACKAGE_PATHS } from "../support/a1-2a-scoped-deltas.ts";
import { A24_ADAPTER_DELTA } from "../support/a24-scoped-delta.ts";
import {
  A26_ADMISSION_DELTAS,
  A26_BASE_COMMIT,
  A26_BASE_COMMIT_DIRECTORY_SHA256,
  A26_CHANGED_SOURCE_FILES,
  A26_DISPATCHER,
} from "../support/a26-scoped-deltas.ts";
import {
  EXAMINED_SUITES,
  HISTORICAL_PIN_CLAIMS,
  HISTORICAL_TREE_CLAIMS,
  PR94_BASE,
  PR94_CHANGED_SOURCE_PATHS,
} from "../support/historical-pin-inventory.ts";
import {
  PEOPLE_1B_BASE,
  PEOPLE_1B_CATALOGUE,
  PEOPLE_1B_ORIGINAL_CATALOGUE,
  PEOPLE_1B_ORIGINAL_HEAD,
  PEOPLE_1B_ORIGINAL_PRODUCTION_PATHS,
  PEOPLE_1B_PREDECESSOR_CATALOGUE,
  PEOPLE_1B_RECONCILIATION_BASE,
  PEOPLE_1B_ECONOMY_ADMISSION,
  PEOPLE_1B_ECONOMY_ADMISSION_SHA256,
  PEOPLE_1B_PRODUCTION_PATHS,
} from "../support/people-1b-scoped-delta.ts";
import { PRESENT_DAY_CODE_IDENTITIES, identityOf } from "../support/present-day-identities.ts";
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
import {
  SOC_1A_BASE,
  SOC_1A_CATALOGUE,
  SOC_1A_CULTURE_VERIFIER,
  SOC_1A_PRODUCTION_PATHS,
  SOC_1A_WORKSHOP_GENERATION,
} from "../support/soc-1a-scoped-delta.ts";
import { E_O1B_CATALOGUE, E_O1B_SOURCE_PATHS } from "../support/e-o1b-scoped-deltas.ts";
import { E_O2_CATALOGUE, E_O2_SOURCE_PATHS } from "../support/e-o2-scoped-deltas.ts";
import {
  V2_LANDING_CATALOGUE,
  V2_LANDING_SOURCE_PATHS,
} from "../support/v2-landing-scoped-deltas.ts";
import { P1_CATALOGUE, P1_SOURCE_PATHS } from "../support/p1-scoped-deltas.ts";
import { FORCE_2C_CATALOGUE, FORCE_2C_SOURCE_PATHS } from "../support/force-2c-scoped-deltas.ts";
import {
  OFFICE_1_CATALOGUE,
  OFFICE_1_DOCUMENT_PATHS,
  OFFICE_1_SOURCE_PATHS,
} from "../support/office-1-scoped-deltas.ts";
import {
  A5T_CATALOGUE,
  A5T_DOCUMENT_PATHS,
  A5T_SOURCE_PATHS,
} from "../support/a5t-scoped-deltas.ts";
import {
  WAIT_CHAT_1_CATALOGUE,
  WAIT_CHAT_1_DOCUMENT_PATHS,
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
import { HOST_1A_DOCUMENT_PATHS, HOST_1A_SOURCE_PATHS } from "../support/host-1a-scoped-deltas.ts";
import { OFFICE_2A_CATALOGUE, OFFICE_2A_SOURCE_PATHS } from "../support/office-2a-scoped-deltas.ts";
import {
  AUDIT_FIX_2_CATALOGUE,
  AUDIT_FIX_2_SOURCE_PATHS,
} from "../support/audit-fix-2-scoped-deltas.ts";

/** A path-to-hash pin, in either shape the older suites use: `"path": "hash"` or `"path": { base: "hash", head: "hash" }`. */
const PIN =
  /"(?<path>(?:packages|apps|tools|spec|\.github)\/[^"]+|package\.json|pnpm-lock\.yaml)"\s*:\s*(?:\{\s*base:\s*"(?<base>[0-9a-f]{64})",\s*head:\s*"(?<head>[0-9a-f]{64})"|"(?<value>[0-9a-f]{64})")/gs;
interface Pin {
  readonly path: string;
  readonly value: string;
}
const pinsIn = (text: string): Pin[] =>
  [...text.matchAll(PIN)].map((m) => ({
    path: m.groups!["path"]!,
    value: (m.groups!["head"] ?? m.groups!["value"])!,
  }));

const changed = new Set(PR94_CHANGED_SOURCE_PATHS);
const act1a1ChangedPaths: ReadonlySet<string> = new Set(ACT_1A1_SOURCE_PATHS);
const predecessorIdentity = (path: string): string =>
  act1a1ChangedPaths.has(path) ? predecessorHash(path) : identityOf(path);
const changedTrees = new Set(HISTORICAL_TREE_CLAIMS.map((c) => c.dir));
const isChanged = (path: string): boolean => changed.has(path) || changedTrees.has(path);
const sha256 = (v: string | Buffer): string => createHash("sha256").update(v).digest("hex");

/** Every present-day identity (file or tree) a historical assertion must never carry. */
const contemporary = (): string[] => Object.values(PRESENT_DAY_CODE_IDENTITIES);
const contemporizedIn = (text: string): string[] => contemporary().filter((h) => text.includes(h));

// -- Git-backed verification ----------------------------------------------------------------------------------------------------------------
const git = (...args: string[]): Buffer | null => {
  try {
    return execFileSync("git", args, {
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch {
    return null;
  }
};
const reachable = (ref: string): boolean => git("cat-file", "-e", `${ref}^{commit}`) !== null;
const fileAt = (ref: string, path: string): string | null => {
  const b = git("show", `${ref}:${path}`);
  return b === null ? null : sha256(b);
};
const treeAt = (ref: string, dir: string): string | null => {
  const names = git("ls-tree", "-r", "--name-only", ref, "--", dir);
  if (names === null) return null;
  const h = createHash("sha256");
  for (const f of names.toString("utf8").split("\n").filter(Boolean).sort()) {
    const b = git("show", `${ref}:${f}`);
    if (b === null) return null;
    h.update(`${f}\0${sha256(b)}\n`);
  }
  return h.digest("hex");
};
const historyAvailable = reachable(PR94_BASE.sha);

describe("the inventory is the census: complete, consistent and about paths PR #94 really changed", () => {
  it("every examined suite exists, every claim is about an examined suite and a changed path, and no claim is listed twice", () => {
    expect(EXAMINED_SUITES).toHaveLength(28);
    expect(HISTORICAL_PIN_CLAIMS).toHaveLength(131);
    expect(HISTORICAL_TREE_CLAIMS).toHaveLength(4);
    for (const suite of EXAMINED_SUITES) expect(existsSync(suite), suite).toBe(true);
    const seen = new Set<string>();
    for (const c of HISTORICAL_PIN_CLAIMS) {
      expect(EXAMINED_SUITES, c.suite).toContain(c.suite);
      expect(changed.has(c.path), `${c.suite} ${c.path}`).toBe(true);
      expect(c.main_carried).toMatch(/^[0-9a-f]{64}$/);
      if (c.named_value !== null) expect(c.named_ref, `${c.suite} ${c.path}`).not.toBeNull();
      const key = `${c.suite}\0${c.path}\0${c.map}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
    for (const c of HISTORICAL_TREE_CLAIMS) {
      expect(existsSync(c.dir), c.dir).toBe(true);
      expect(c.main_carried).toMatch(/^[0-9a-f]{64}$/);
    }
    // 23 distinct changed paths carry claims: the two F-027 sources, the owner registry and the 21 files of the present-day table
    expect(new Set(HISTORICAL_PIN_CLAIMS.map((c) => c.path)).size).toBe(23);
    expect(
      Object.keys(PRESENT_DAY_CODE_IDENTITIES).filter((p) => !statSync(p).isDirectory()),
    ).toHaveLength(21);
  });

  it("no recorded historical value is a present-day identity: every claim, and every tree, differs from what the working tree holds now", () => {
    for (const c of HISTORICAL_PIN_CLAIMS) {
      expect(c.main_carried, `${c.suite} ${c.path}`).not.toBe(identityOf(c.path));
      if (c.named_value !== null)
        expect(c.named_value, `${c.suite} ${c.path}`).not.toBe(identityOf(c.path));
    }
    for (const c of HISTORICAL_TREE_CLAIMS)
      expect(c.main_carried, c.dir).not.toBe(identityOf(c.dir));
  });
});

describe("census of the examined suites as they stand: changed paths hold only history, unchanged paths still equal the working tree", () => {
  const rows = EXAMINED_SUITES.flatMap((suite) =>
    pinsIn(readFileSync(suite, "utf8")).map((pin) => ({ suite, ...pin })),
  );

  it("scans every pin of every examined suite: 495 pins, 40 on changed paths (history kept), 455 on unchanged paths (exempted, still true)", () => {
    const onChanged = rows.filter((r) => isChanged(r.path));
    const exempt = rows.filter((r) => !isChanged(r.path));
    // 578 = 581 less the three byte-identity pins of packages/operator/src/player-view.ts that the observe-request, advance-request and
    // source-observation suites carried: the play-context slice deliberately changed that file (see the comment in each suite's map)
    // F-2: the five removed guards are restored, including the duplicate H-07 R1 pin.
    // 526 = 578 less 52 pins of paths the ROADBED R3-T25 freight slice changed (coordinator/admission, logistics, persistence, economy and
    // production modules): each older suite replaced that pin with a comment, as the M-S slice did, and the paths are pinned instead as scoped
    // deltas in tests/support/freight-scoped-deltas.ts. All 52 were on unchanged-since-main paths, so the 40 history pins are untouched.
    // 518 = 526 less 8 pins of paths the ROADBED GM freight bridge slice changed (the two NULL-PC gateways, which additionally register the shipped
    // first-profile freight receipt provider, and the operator manifest, which gains two entry points): each older suite replaced that pin with a
    // comment and the paths are pinned instead as scoped deltas in tests/support/gm-freight-scoped-deltas.ts. All 8 were on unchanged-since-main paths.
    // 516 = 518 less A01's two unchanged-since-base assertions: initial-population's Population admission
    // and integrity pins. That suite preserves the original digests in comments, never new source identities.
    // 513 = 516 less A26's three former live pins: the commit directory and two source-drawdown admission pins.
    // The original digests are verified against the exact A26 base below.
    // 505 = 510 (the count before F-014B B2) less F-014B B2's five pins of packages/engine/src/temporal/integrity.ts, which the
    // GM-wait custody slice changed: the observation suite and the four protocol suites each replaced that pin with a comment (ms-setup-regression-pins did the same, but it is not an examined suite), and the path
    // is pinned instead as a scoped delta in tests/support/b2-scoped-deltas.ts. All five were on unchanged-since-main paths, so the 40 history pins are untouched.
    // 504 = 505 less the auditory suite's one pin of the tree packages/engine/src/actor, which ACT-1B / CIVIC-1A P0 changed (one civic branch in each of
    // admission.ts and integrity.ts): that suite replaced the pin with a comment and the tree is pinned instead as a scoped delta in
    // tests/conformance/civic-p0-scope.test.ts. It was on an unchanged-since-main path, so the 40 history pins are untouched.
    // 503 = 504 less the H-07 suite's one pin of packages/contracts/src/campaign-package.ts, which T-ACT2-R1 changed (the strict, optional custody
    // policy and the `temporal_custody` journal field): that suite replaced the pin with a comment and the file is pinned instead at its exact
    // predecessor identity (the base R1 was dispatched from) and its exact successor identity in tests/conformance/h07-source-boundaries.test.ts
    // and tests/conformance/t-act2-r1-scope.test.ts. It was on an unchanged-since-main path, so the 40 history pins are untouched.
    for (const [path, count] of [
      ["packages/engine/src/temporal", 0],
      ["packages/engine/src/commit", 0],
      ["packages/engine/src/actor", 0],
      ["packages/engine/src/world/actor-presence.ts", 2],
      ["packages/engine/src/world/actor-presence-integrity.ts", 1],
    ] as const)
      expect(
        rows.filter((r) => r.path === path),
        path,
      ).toHaveLength(count);
    // RP-1 Stage 2 retains the two former live Observe Exchange pins in the Stage 2 baseline.
    // RP-2 retains the former live Population derivation pin at the initial Population suite's base below.
    // 495 = 503 less the eight suites' one pin of packages/operator/src/ledger.ts, which A5-T changed (the travel intent): each replaced that
    // pin with a comment, and the file is pinned at its exact predecessor and successor in tests/support/a5t-scoped-deltas.ts, checked by
    // tests/conformance/a5t-scope.test.ts. All eight were on unchanged-since-main paths, so the 40 history pins are untouched.
    expect(rows).toHaveLength(495);
    expect(onChanged).toHaveLength(40);
    expect(exempt).toHaveLength(455);
    // the exempted unchanged paths are exactly that: not touched by PR #94, and the pin is still what the working tree holds
    for (const r of exempt) {
      expect(existsSync(r.path), `${r.suite} ${r.path}`).toBe(true);
      const successor = IF6B_SHARED_DELTAS[r.path] ?? B3_SHARED_DELTAS[r.path];
      if (successor) {
        expect(r.value, r.path).toBe(sha256(atMergedB2(r.path)));
        expect(predecessorHash(r.path), r.path).toBe(successor.head);
      } else if (r.path === PEOPLE_1B_ECONOMY_ADMISSION) {
        expect(r.value, r.path).toBe(fileAt(PEOPLE_1B_BASE, r.path));
        // as it stood before the later FORCE-2a slice added its one rule here: tests/conformance/force-2a-scope.test.ts
        expect(fileAt(FORCE_2A_BASE, r.path), r.path).toBe(PEOPLE_1B_ECONOMY_ADMISSION_SHA256);
      } else {
        expect(r.value, `${r.suite} ${r.path}`).toBe(predecessorIdentity(r.path));
      }
    }
  });

  it("every pin left on a changed path or tree is a recorded historical value of that suite, and none is a present-day identity", () => {
    const kept = HISTORICAL_PIN_CLAIMS.filter((c) => c.action === "kept-as-history");
    for (const r of rows.filter((x) => isChanged(x.path))) {
      const claim = kept.find(
        (c) => c.suite === r.suite && c.path === r.path && c.main_carried === r.value,
      );
      expect(
        claim,
        `${r.suite} ${r.path}: a pin on a changed path must be its recorded history`,
      ).toBeDefined();
      expect(r.value).not.toBe(predecessorIdentity(r.path));
    }
    // and every "removed" claim is really gone from its suite's pins (the path is no longer asserted there)
    for (const c of HISTORICAL_PIN_CLAIMS.filter((x) => x.action === "removed"))
      expect(
        rows.some((r) => r.suite === c.suite && r.path === c.path),
        `${c.suite} ${c.path} must not be pinned any more`,
      ).toBe(false);
  });

  it("no examined suite and no document anywhere states a present-day identity of a changed file or tree", () => {
    const allowed = new Set([
      "tests/support/present-day-identities.ts",
      "tests/conformance/historical-pin-provenance-conformance.test.ts",
    ]);
    const found: string[] = [];
    const walk = (dir: string): void => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, e.name);
        if (e.isDirectory()) walk(path);
        else if (/\.(ts|md)$/.test(e.name) && !allowed.has(path)) {
          const hits = contemporizedIn(readFileSync(path, "utf8"));
          if (hits.length > 0) found.push(`${path}: ${hits.join(", ")}`);
        }
      }
    };
    walk("tests");
    walk("docs");
    expect(found).toEqual([]);
  });
});

describe("A26-CB1 preserves the historical identities and pins the current admission delta", () => {
  it("pins each current file of the admission delta", () => {
    for (const [path, identity] of Object.entries(A26_ADMISSION_DELTAS))
    // (F-014B B2, a later slice, changed the commit core again: the A26 head is then exactly B2's base, tests/conformance/b2-scope-conformance.test.ts)
    {
      const b2Identity = bytesNowGiven(path, identity.head);
      const successor = B3_SHARED_DELTAS[path];
      if (successor) {
        expect(sha256(gitB3BaseFile(path)), path).toBe(b2Identity);
        expect(predecessorIdentity(path), path).toBe(successor.head);
      } else {
        const earlier =
          path === "packages/engine/src/pc-collection/lapse.ts"
            ? sha256(beforeGatherOthersOver(predecessorBytes)(path))
            : predecessorIdentity(path);
        expect(earlier, path).toBe(if6bSuccessorIdentity(path, b2Identity));
      }
    }
  });

  it.skipIf(!reachable(A26_BASE_COMMIT) || !reachable(A24_ADAPTER_DELTA.baseCommit))(
    "preserves the original pins and changes only the recorded package files",
    () => {
      expect(treeAt(A26_BASE_COMMIT, "packages/engine/src/commit")).toBe(
        A26_BASE_COMMIT_DIRECTORY_SHA256,
      );
      expect(fileAt(A26_BASE_COMMIT, A26_DISPATCHER.path)).toBe(A26_DISPATCHER.base);
      for (const [path, identity] of Object.entries(A26_ADMISSION_DELTAS))
        expect(fileAt(A26_BASE_COMMIT, path), path).toBe(identity.base);
      const changed = git(
        "-c",
        "core.fileMode=false",
        "diff",
        "--name-only",
        A26_BASE_COMMIT,
        A24_ADAPTER_DELTA.baseCommit,
        "--",
        "packages",
      );
      expect(changed?.toString("utf8").trim().split("\n").sort()).toEqual(
        [...A26_CHANGED_SOURCE_FILES].sort(),
      );
    },
  );
});

describe("A24-CB1 pins the bounded Diplomacy adapter correction", () => {
  it("pins the exact current adapter bytes", () => {
    expect(identityOf(A24_ADAPTER_DELTA.path)).toBe(A24_ADAPTER_DELTA.headSha256);
  });

  it.skipIf(!reachable(A24_ADAPTER_DELTA.baseCommit) || !reachable(A05_BASE_COMMIT))(
    "preserves the original adapter pin and bounds the A24 package delta to that path",
    () => {
      const { baseCommit, path, baseSha256 } = A24_ADAPTER_DELTA;
      expect(fileAt(baseCommit, path)).toBe(baseSha256);
      const changed = git(
        "-c",
        "core.fileMode=false",
        "diff",
        "--name-only",
        baseCommit,
        A05_BASE_COMMIT,
        "--",
        "packages",
      );
      expect(changed?.toString("utf8").trim()).toBe(path);
    },
  );
});

describe("RP-1 A05 pins the protected-store delta", () => {
  it("pins the exact current private-store source and filesystem seam", () => {
    for (const [path, d] of Object.entries(A05_SOURCE_DELTAS))
      expect(createHash("sha256").update(beforeSet1Relay(path)).digest("hex"), path).toBe(d.head);
  });

  it.skipIf(!reachable(A05_BASE_COMMIT))(
    "preserves each base pin and bounds the Stage 1 package delta to the recorded paths",
    () => {
      for (const [path, d] of Object.entries(A05_SOURCE_DELTAS))
        expect(fileAt(A05_BASE_COMMIT, path), path).toBe(d.base);
      const changed = git(
        "-c",
        "core.fileMode=false",
        "diff",
        "--name-only",
        A05_BASE_COMMIT,
        RP1_STAGE2_BASE_TREE,
        "--",
        "packages",
      );
      expect(changed?.toString("utf8").trim().split("\n").sort()).toEqual(
        Object.keys(A05_SOURCE_DELTAS).sort(),
      );
    },
  );
});

describe("RP-1 Stage 2 pins the request binding and retained-file delta", () => {
  it("keeps the exact baseline bytes and only the recorded production delta", () => {
    if (reachable(RP1_STAGE2_BASE))
      expect(git("rev-parse", `${RP1_STAGE2_BASE}^{tree}`)?.toString("utf8").trim()).toBe(
        RP1_STAGE2_BASE_TREE,
      );
    for (const [path, delta] of Object.entries(RP1_STAGE2_DELTAS)) {
      expect(fileAt(RP1_STAGE2_BASE_TREE, path), path).toBe(delta.base);
      expect(fileAt(RP2_BASE_TREE, path), path).toBe(delta.head);
      const later = SET_1B_CATALOGUE_SOURCE_PATHS.includes(path);
      const beforeTrust = TRUST_GM_1_SOURCE_PATHS.includes(path)
        ? fileAt(TRUST_GM_1_BASE, path)
        : identityOf(path);
      expect(later ? fileAt(SET_1B_BASE, path) : beforeTrust, path).toBe(delta.head);
    }
    const output = git(
      "diff",
      "--name-only",
      RP1_STAGE2_BASE_TREE,
      RP2_BASE_TREE,
      "--",
      "apps",
      "packages",
    );
    expect(output?.toString("utf8").trim().split("\n").sort()).toEqual(
      Object.keys(RP1_STAGE2_DELTAS).sort(),
    );
  });
});

describe("RP-2 pins the four authorized production repairs", () => {
  it("verifies the baseline, current blobs and exact production scope", () => {
    expect(git("rev-parse", `${RP2_BASE}^{tree}`)?.toString("utf8").trim()).toBe(RP2_BASE_TREE);
    for (const [path, delta] of Object.entries(RP2_SOURCE_DELTAS)) {
      expect(git("rev-parse", `${RP2_BASE_TREE}:${path}`)?.toString("utf8").trim(), path).toBe(
        delta.base,
      );
      expect(git("rev-parse", `${ACT_1A1_BASE}:${path}`)?.toString("utf8").trim(), path).toBe(
        delta.head,
      );
    }
    const changed: string[] = [];
    for (const [command, args] of [
      ["diff", ["--name-only", RP2_BASE_TREE]],
      ["ls-files", ["--others", "--exclude-standard"]],
    ] as const) {
      const output = git("-c", "core.fileMode=false", command, ...args, "--", "apps", "packages");
      expect(output).not.toBeNull();
      changed.push(...output!.toString("utf8").trim().split("\n").filter(Boolean));
    }
    // F-014B A0 (a later slice, based on the tree after RP-2) added its own recorded paths under packages/: its table and
    // tests/conformance/a0-scope-conformance.test.ts police them; the four RP-2 repairs above are checked exactly as before
    // Declared inclusion (F-014B B0, PR #117): the one new pure GM waiting request module. It is not exported from the package index and changes no existing file.
    // Declared inclusion (F-014B A1-1): the two existing operator files in tests/support/a1-1-scoped-deltas.ts (the strict version 2 capture and the
    // widened intake type); no new file. That slice's own table and tests/conformance/a1-1-scope-conformance.test.ts police them.
    // Declared inclusion (F-014B B2, a later slice): its recorded paths, policed by its own table and tests/conformance/b2-scope-conformance.test.ts.
    expect([...new Set(changed)].sort()).toEqual(
      unionPaths(
        Object.keys(RP2_SOURCE_DELTAS),
        A0_PACKAGE_PATHS,
        ["packages/contracts/src/temporal-gm-wait.ts"],
        A1_1_PACKAGE_PATHS,
        B1_S2S3_PACKAGE_PATHS,
        A1_2A_PACKAGE_PATHS,
        B2_PACKAGE_PATHS,
        B3_PACKAGE_PATHS,
        ACT_1A1_PACKAGE_PATHS,
        T_ACT2_A1_SOURCE_PATHS,
      ),
    );
    const lockPath = "spec/f027/spec-lock.json";
    const baselineLock = git("rev-parse", `${RP2_BASE_TREE}:${lockPath}`)?.toString("utf8").trim();
    expect(baselineLock).toMatch(/^[0-9a-f]{40}$/);
    // RP-2 left the lock exactly as its base tree had it: main after RP-2 (and PR #115), the A0 base, carries the very same blob. F-014B A0
    // then extended the lock ADDITIVELY (one lineage row and one lowering row, appended last); that change is policed by tools/check-spec.ts,
    // tests/conformance/clock-origin-custody-conformance.test.ts and tests/conformance/a0-scope-conformance.test.ts, not by this RP-2 claim.
    expect(git("rev-parse", `${A0_BASE_COMMIT}:${lockPath}`)?.toString("utf8").trim()).toBe(
      baselineLock,
    );
    expect(git("hash-object", lockPath)?.toString("utf8").trim()).not.toBe(baselineLock);
  });

  it("verifies the original initial Population and pre-RP-2 referee identities at their historical trees", () => {
    expect(
      fileAt(
        "40527749b68781f008c6b59e97f5cf90db24618b",
        "packages/engine/src/population/derive.ts",
      ),
    ).toBe("8a632d495e294e8e3d421190945755fee80d82f58fb673b5b02bacdc38158e0f");
    expect(fileAt(RP2_BASE_TREE, "packages/operator/src/referee-exchange.ts")).toBe(
      "4a90c9c2fbd76ca69611652d4af86d172d4e3155b245eea835e8b411b1d5a4ed",
    );
    expect(treeAt(RP2_BASE_TREE, "packages/operator/src")).toBe(
      "7f0ba91b496d58ccb382fee13fe3833e93c562b735c63affc30608734cbe4752",
    );
  });
});

describe("the recorded history is true: each value matches its own Git commit (verified where the history is present)", () => {
  // CI's shallow checkout has no history: these are SKIPPED there and reported as skipped, never as passed.
  const only = it.skipIf(!historyAvailable);

  only(
    "the value each suite carried at main is the SHA-256 of the path at main, and the main text of the suite contains it",
    () => {
      for (const c of HISTORICAL_PIN_CLAIMS) {
        expect(fileAt(PR94_BASE.sha, c.path), `${c.path} at ${PR94_BASE.ref}`).toBe(c.main_carried);
        const suiteAtMain = git("show", `${PR94_BASE.sha}:${c.suite}`);
        expect(suiteAtMain, `${c.suite} at ${PR94_BASE.ref}`).not.toBeNull();
        expect(suiteAtMain!.toString("utf8"), `${c.suite} carried ${c.path}`).toContain(
          c.main_carried,
        );
      }
    },
  );

  only(
    "where a suite names a base commit that is reachable, the recorded value is the SHA-256 of the path AT THAT commit",
    () => {
      let checked = 0;
      for (const c of HISTORICAL_PIN_CLAIMS.filter((x) => x.named_ref !== null)) {
        if (!reachable(c.named_ref!)) continue;
        expect(fileAt(c.named_ref!, c.path), `${c.path} at ${c.named_ref}`).toBe(c.named_value);
        checked += 1;
      }
      expect(checked).toBeGreaterThan(0);
    },
  );

  only(
    "the tree values are the trees main carried (same algorithm as auditory-premises-conformance)",
    () => {
      for (const c of HISTORICAL_TREE_CLAIMS)
        expect(treeAt(PR94_BASE.sha, c.dir), `${c.dir} at ${PR94_BASE.ref}`).toBe(c.main_carried);
    },
  );

  it("the suites that name a base commit are exactly those the inventory records it for (shape check; the Git proof is above)", () => {
    const named = HISTORICAL_PIN_CLAIMS.filter((c) => c.named_ref !== null);
    expect(named.length).toBeGreaterThan(0);
    for (const c of named) expect(c.named_ref).toMatch(/^[0-9a-f]{7,40}$/);
  });
});

describe("present-day identities live in ONE table, which matches the working tree, and a contemporary hash in a historical assertion is caught", () => {
  it("the present-day table (21 files and 4 trees) equals the working tree; it is the only place that states them", () => {
    for (const [path, expected] of Object.entries(PRESENT_DAY_CODE_IDENTITIES))
      expect(identityOf(path), path).toBe(expected);
    expect(Object.keys(PRESENT_DAY_CODE_IDENTITIES)).toHaveLength(25);
  });

  it("a present-day hash substituted into a base, slice-head or scoped-delta assertion is caught for EVERY changed file and tree", () => {
    for (const [path, today] of Object.entries(PRESENT_DAY_CODE_IDENTITIES)) {
      const asBase = `/** Byte-identical to the base e799fb8 */\nconst UNCHANGED = {\n  "${path}":\n    "${today}",\n};`;
      const asHead = `// pinned at the slice head\nconst MODIFIED = { "${path}": "${today}" };`;
      const asDelta = `const SCOPED_DELTAS = { "${path}": { base: "${"0".repeat(64)}", head: "${today}" } };`;
      for (const text of [asBase, asHead, asDelta])
        expect(contemporizedIn(text), `${path} in ${text.slice(0, 40)}`).toEqual([today]);
    }
  });

  it("the genuine historical values (main-carried and at the named commits) are never flagged", () => {
    for (const c of HISTORICAL_PIN_CLAIMS) {
      const values = [c.main_carried, ...(c.named_value ? [c.named_value] : [])];
      for (const v of values)
        expect(
          contemporizedIn(`// pinned at the slice head\n"${c.path}": "${v}",`),
          `${c.suite} ${c.path}`,
        ).toEqual([]);
    }
    for (const c of HISTORICAL_TREE_CLAIMS)
      expect(contemporizedIn(`"${c.dir}": "${c.main_carried}",`), c.dir).toEqual([]);
  });

  it("the census parser sees what the guard guards: a synthetic suite re-pinned to today is reported by BOTH checks", () => {
    const path = "packages/operator/src/cli.ts";
    const text = `const UNCHANGED = { "${path}": "${PRESENT_DAY_CODE_IDENTITIES[path]}" };`;
    expect(pinsIn(text)).toEqual([{ path, value: PRESENT_DAY_CODE_IDENTITIES[path] }]);
    expect(isChanged(path)).toBe(true);
    expect(pinsIn(text)[0]!.value).toBe(identityOf(path)); // a changed path pinned at today's value: exactly what the census forbids
    expect(contemporizedIn(text)).toEqual([PRESENT_DAY_CODE_IDENTITIES[path]]);
  });
});

describe("ACT-1A.1 source custody", () => {
  it("keeps the contracted lock as exact history and adds only the adopted lineage and lowering", () => {
    const path = "spec/f027/spec-lock.json";
    expect(git("rev-parse", `${ACT_1A1_BASE}:${path}`)?.toString().trim()).toBe(
      "ecdf06fffa647ee9165940d7de2b2487de1ba41c",
    );
    const source = beforeSet1Relay(path).toString("utf8");
    expect(sha256(source)).toBe(ACT_1A1_ADMISSION_SPEC_LOCK_SHA256);
    const current = JSON.parse(source);
    expect(current.design_lineage_successors.pop().id).toBe(ACT_1A1_LINEAGE);
    expect(current.executable_lowerings.pop().id).toBe(ACT_1A1_LOWERING);
    expect(JSON.stringify(current, null, 2) + "\n").toBe(predecessorBytes(path).toString("utf8"));
  });

  it("pins the ACT-1A.1 release and the exact cumulative production scopes", () => {
    const roots = [
      "apps",
      "packages",
      "spec",
      "docs",
      "tools",
      ".github",
      "package.json",
      "pnpm-lock.yaml",
    ];
    const lines = (output: Buffer | null) => {
      expect(output).not.toBeNull();
      return output!.toString("utf8").trim().split("\n").filter(Boolean);
    };
    const changedFrom = (...revisions: string[]) =>
      lines(git("-c", "core.fileMode=false", "diff", "--name-only", ...revisions, "--", ...roots));
    expect(changedFrom(ACT_1A1_INTEGRATION_BASE, PEOPLE_1B_BASE).sort()).toEqual(
      [...ACT_1A1_RELEASE_SOURCE_PATHS].sort(),
    );
    expect(changedFrom(PEOPLE_1B_BASE, PEOPLE_1B_ORIGINAL_HEAD).sort()).toEqual(
      [...PEOPLE_1B_ORIGINAL_PRODUCTION_PATHS].sort(),
    );
    expect(changedFrom(PEOPLE_1B_BASE, PEOPLE_1B_RECONCILIATION_BASE).sort()).toEqual(
      [...WAIT_4B1_PACKAGE_PATHS, "packages/engine/src/gm-wait-catalogue-current.ts"].sort(),
    );
    expect(changedFrom(PEOPLE_1B_RECONCILIATION_BASE, SOC_1A_BASE).sort()).toEqual(
      [...PEOPLE_1B_PRODUCTION_PATHS].sort(),
    );
    const changed = changedFrom(ACT_1A1_INTEGRATION_BASE);
    const untracked = lines(git("ls-files", "--others", "--exclude-standard", "--", ...roots));
    // ACT-1A.1's own recorded paths, plus the later WAIT-4B.1 and WAIT-4B.2a slices' declared paths (tests/support/wait-4b{1,2a}-scoped-deltas.ts): any other path still fails
    expect([...new Set([...changed, ...untracked])].sort()).toEqual(
      [
        ...new Set([
          ...ACT_1A1_SOURCE_PATHS,
          ...T_ACT2_A1_SOURCE_PATHS,
          ...WAIT_4B1_PACKAGE_PATHS,
          ...WAIT_4B2A_PACKAGE_PATHS,
          ...WAIT_4B2B_PACKAGE_PATHS,
          ...WAIT_4B2D_PACKAGE_PATHS,
          ...A5T_DOCUMENT_PATHS,
          ...WAIT_CHAT_1_DOCUMENT_PATHS,
          ...HOST_1A_DOCUMENT_PATHS,
          ...HOST_1A_SOURCE_PATHS,
        ]),
      ].sort(),
    );
    // everything changed since the PEOPLE-1B reconciliation is PEOPLE-1B's and SOC-1A's own production paths plus the later WAIT-4B.2a slice's declared paths: any other path still fails
    expect(
      [...new Set([...changedFrom(PEOPLE_1B_RECONCILIATION_BASE), ...untracked])].sort(),
    ).toEqual(
      unionPaths(
        PEOPLE_1B_PRODUCTION_PATHS,
        SOC_1A_PRODUCTION_PATHS,
        WAIT_4B2A_PACKAGE_PATHS,
        WAIT_4B2B_PACKAGE_PATHS,
        WAIT_4B2D_PACKAGE_PATHS,
        SET_1A_PACKAGE_PATHS,
        SET_1B_PACKAGE_PATHS,
        TABLE_1A_PACKAGE_PATHS,
        SET_1C_PACKAGE_PATHS,
        WAIT_4B2F_PACKAGE_PATHS,
        HEALTH_G_PACKAGE_PATHS,
        P5_S0_PACKAGE_PATHS,
        P5_S1_PACKAGE_PATHS,
        P5_S2_PACKAGE_PATHS,
        P5_S3_PACKAGE_PATHS,
        P5_S4_PACKAGE_PATHS,
        P5_S5_PACKAGE_PATHS,
        P5_S6_PACKAGE_PATHS,
        SET_1_STRICT_S1_PACKAGE_PATHS,
        SET_1_STRICT_S2_PACKAGE_PATHS,
        SET_1_STRICT_S3_PACKAGE_PATHS,
        P5_A_PACKAGE_PATHS,
        P5_B1_PACKAGE_PATHS,
        SET_1_RELAY_SOURCE_PATHS,
        CIVIC_P0_SOURCE_PATHS,
        T_ACT2_R1_SOURCE_PATHS,
        T_ACT2_A1_SOURCE_PATHS,
        S1_W_SOURCE_PATHS,
        T_ACT2_A3_A2_SOURCE_PATHS,
        S1_B_SOURCE_PATHS,
        S1_C_SOURCE_PATHS,
        E_O1A_SOURCE_PATHS,
        E_O1B_SOURCE_PATHS,
        E_O2_SOURCE_PATHS,
        T_ACT2_R1_DOCUMENT_PATHS,
        FORCE_1A_SOURCE_PATHS,
        V2_LANDING_SOURCE_PATHS,
        FORCE_2A_SOURCE_PATHS,
        P1_SOURCE_PATHS,
        FORCE_2B_SOURCE_PATHS,
        OFFICE_1_SOURCE_PATHS,
        FORCE_2C_SOURCE_PATHS,
        A5T_SOURCE_PATHS,
        WAIT_CHAT_1_SOURCE_PATHS,
        COLLECTION_ONE_SOURCE_PATHS,
        ARRIVE_CHAT_1_SOURCE_PATHS,
        AUDIT_FIX_1_SOURCE_PATHS,
        OFFICE_2A_SOURCE_PATHS,
        AUDIT_FIX_2_SOURCE_PATHS,
        ARRIVE_LOOK_1_SOURCE_PATHS,
        GATHER_DESTINATION_A_SOURCE_PATHS,
        GATHER_OTHERS_1_SOURCE_PATHS,
        TRUST_GM_1_SOURCE_PATHS,
        GATHER_OTHERS_1_DOCUMENT_PATHS,
        TRUST_GM_1_DOCUMENT_PATHS,
        FORCE_1A_DOCUMENT_PATHS,
        FORCE_2A_DOCUMENT_PATHS,
        FORCE_2B_DOCUMENT_PATHS,
        OFFICE_1_DOCUMENT_PATHS,
        A5T_DOCUMENT_PATHS,
        WAIT_CHAT_1_DOCUMENT_PATHS,
        HOST_1A_DOCUMENT_PATHS,
        HOST_1A_SOURCE_PATHS,
      ),
    );
    expect([...new Set([...changedFrom(SOC_1A_BASE), ...untracked])].sort()).toEqual(
      unionPaths(
        SOC_1A_PRODUCTION_PATHS,
        WAIT_4B2A_PACKAGE_PATHS,
        WAIT_4B2B_PACKAGE_PATHS,
        WAIT_4B2D_PACKAGE_PATHS,
        SET_1A_PACKAGE_PATHS,
        SET_1B_PACKAGE_PATHS,
        TABLE_1A_PACKAGE_PATHS,
        SET_1C_PACKAGE_PATHS,
        WAIT_4B2F_PACKAGE_PATHS,
        HEALTH_G_PACKAGE_PATHS,
        P5_S0_PACKAGE_PATHS,
        P5_S1_PACKAGE_PATHS,
        P5_S2_PACKAGE_PATHS,
        P5_S3_PACKAGE_PATHS,
        P5_S4_PACKAGE_PATHS,
        P5_S5_PACKAGE_PATHS,
        P5_S6_PACKAGE_PATHS,
        SET_1_STRICT_S1_PACKAGE_PATHS,
        SET_1_STRICT_S2_PACKAGE_PATHS,
        SET_1_STRICT_S3_PACKAGE_PATHS,
        P5_A_PACKAGE_PATHS,
        P5_B1_PACKAGE_PATHS,
        SET_1_RELAY_SOURCE_PATHS,
        CIVIC_P0_SOURCE_PATHS,
        T_ACT2_R1_SOURCE_PATHS,
        T_ACT2_A1_SOURCE_PATHS,
        S1_W_SOURCE_PATHS,
        T_ACT2_A3_A2_SOURCE_PATHS,
        S1_B_SOURCE_PATHS,
        S1_C_SOURCE_PATHS,
        E_O1A_SOURCE_PATHS,
        E_O1B_SOURCE_PATHS,
        E_O2_SOURCE_PATHS,
        T_ACT2_R1_DOCUMENT_PATHS,
        FORCE_1A_SOURCE_PATHS,
        V2_LANDING_SOURCE_PATHS,
        FORCE_2A_SOURCE_PATHS,
        P1_SOURCE_PATHS,
        FORCE_2B_SOURCE_PATHS,
        OFFICE_1_SOURCE_PATHS,
        FORCE_2C_SOURCE_PATHS,
        A5T_SOURCE_PATHS,
        WAIT_CHAT_1_SOURCE_PATHS,
        COLLECTION_ONE_SOURCE_PATHS,
        ARRIVE_CHAT_1_SOURCE_PATHS,
        AUDIT_FIX_1_SOURCE_PATHS,
        OFFICE_2A_SOURCE_PATHS,
        AUDIT_FIX_2_SOURCE_PATHS,
        ARRIVE_LOOK_1_SOURCE_PATHS,
        GATHER_DESTINATION_A_SOURCE_PATHS,
        GATHER_OTHERS_1_SOURCE_PATHS,
        TRUST_GM_1_SOURCE_PATHS,
        GATHER_OTHERS_1_DOCUMENT_PATHS,
        TRUST_GM_1_DOCUMENT_PATHS,
        FORCE_1A_DOCUMENT_PATHS,
        FORCE_2A_DOCUMENT_PATHS,
        FORCE_2B_DOCUMENT_PATHS,
        OFFICE_1_DOCUMENT_PATHS,
        A5T_DOCUMENT_PATHS,
        WAIT_CHAT_1_DOCUMENT_PATHS,
        HOST_1A_DOCUMENT_PATHS,
        HOST_1A_SOURCE_PATHS,
      ),
    );
  });
});

it("pins SET-1A source scope and retains the integrated Lane 1 catalogue", () => {
  const changed = git(
    "-c",
    "core.fileMode=false",
    "diff",
    "--name-only",
    SET_1A_BASE,
    SET_1B_BASE,
    "--",
    "apps",
    "packages",
  );
  expect(changed).not.toBeNull();
  expect(changed!.toString("utf8").split("\n").filter(Boolean).sort()).toEqual(
    [...SET_1A_PACKAGE_PATHS].sort(),
  );

  const pathOf = (digest: string) => `packages/engine/gm-wait-catalogue/manifests/${digest}.json`;
  const prior = readFileSync(pathOf(WAIT_4B2B_CATALOGUE));
  const next = readFileSync(pathOf(SET_1A_CATALOGUE));
  expect(fileAt(SET_1A_BASE, pathOf(WAIT_4B2B_CATALOGUE))).toBe(WAIT_4B2B_CATALOGUE);
  expect(sha256(prior)).toBe(WAIT_4B2B_CATALOGUE);
  expect(sha256(next)).toBe(SET_1A_CATALOGUE);
  const baseline = JSON.parse(prior.toString("utf8"));
  const current = JSON.parse(next.toString("utf8"));
  const priorFiles = baseline.policy.source_policy.files as { path: string; sha256: string }[];
  const nextFiles = current.policy.source_policy.files as { path: string; sha256: string }[];
  const before = new Map(priorFiles.map(({ path, sha256 }) => [path, sha256]));
  const after = new Map(nextFiles.map(({ path, sha256 }) => [path, sha256]));
  const delta = unionPaths([...before.keys()], [...after.keys()]).filter(
    (path) => before.get(path) !== after.get(path),
  );
  expect(delta).toEqual([...SET_1A_SOURCE_PATHS].sort());
  current.policy.source_policy.files = priorFiles;
  expect(current).toEqual(baseline);
});

it("pins SET-1B source scope and preserves every predecessor catalogue", () => {
  const changed = git(
    "-c",
    "core.fileMode=false",
    "diff",
    "--name-only",
    SET_1B_BASE,
    TABLE_1A_BASE,
    "--",
    "apps",
    "packages",
  );
  expect(changed).not.toBeNull();
  expect(changed!.toString("utf8").split("\n").filter(Boolean).sort()).toEqual(
    [...SET_1B_PACKAGE_PATHS].sort(),
  );
  const integrated = git(
    "diff",
    "--name-only",
    SET_1B_BASE,
    TABLE_1A_INTEGRATION_BASE,
    "--",
    "apps",
    "packages",
  );
  expect(integrated).not.toBeNull();
  expect(integrated!.toString("utf8").split("\n").filter(Boolean).sort()).toEqual(
    unionPaths(SET_1B_PACKAGE_PATHS, WAIT_4B2D_PACKAGE_PATHS),
  );

  const directory = "packages/engine/gm-wait-catalogue/manifests";
  const retained = git("ls-tree", "-r", "--name-only", SET_1B_BASE, "--", directory);
  expect(retained).not.toBeNull();
  for (const path of retained!.toString("utf8").split("\n").filter(Boolean)) {
    expect(sha256(readFileSync(path)), path).toBe(fileAt(SET_1B_BASE, path));
  }

  const beforeBytes = readFileSync(`${directory}/${SET_1A_CATALOGUE}.json`);
  const afterBytes = readFileSync(`${directory}/${SET_1B_CATALOGUE}.json`);
  expect(sha256(beforeBytes)).toBe(SET_1A_CATALOGUE);
  expect(sha256(afterBytes)).toBe(SET_1B_CATALOGUE);
  const before = JSON.parse(beforeBytes.toString("utf8"));
  const after = JSON.parse(afterBytes.toString("utf8"));
  const beforeFiles = before.policy.source_policy.files as { path: string; sha256: string }[];
  const afterFiles = after.policy.source_policy.files as typeof beforeFiles;
  expect(afterFiles.map(({ path }) => path)).toEqual(beforeFiles.map(({ path }) => path));
  expect(
    afterFiles.filter((file, i) => file.sha256 !== beforeFiles[i]?.sha256).map(({ path }) => path),
  ).toEqual([...SET_1B_CATALOGUE_SOURCE_PATHS].sort());
  after.policy.source_policy.files = beforeFiles;
  expect(after).toEqual(before);
});

it("pins TABLE-1A source scope and preserves every predecessor catalogue", () => {
  const roots = ["apps", "packages"];
  const accepted = git(
    "diff",
    "--name-only",
    TABLE_1A_INTEGRATION_BASE,
    SET_1C_BASE,
    "--",
    ...roots,
  );
  expect(accepted).not.toBeNull();
  expect(accepted!.toString("utf8").split("\n").filter(Boolean).sort()).toEqual(
    [...TABLE_1A_PACKAGE_PATHS].sort(),
  );
  const changed = git(
    "-c",
    "core.fileMode=false",
    "diff",
    "--name-only",
    TABLE_1A_INTEGRATION_BASE,
    "--",
    ...roots,
  );
  const untracked = git("ls-files", "--others", "--exclude-standard", "--", ...roots);
  expect(changed).not.toBeNull();
  expect(untracked).not.toBeNull();
  expect(
    unionPaths(
      changed!.toString("utf8").split("\n").filter(Boolean),
      untracked!.toString("utf8").split("\n").filter(Boolean),
    ),
  ).toEqual(
    unionPaths(
      TABLE_1A_PACKAGE_PATHS,
      SET_1C_PACKAGE_PATHS,
      WAIT_4B2F_PACKAGE_PATHS,
      HEALTH_G_PACKAGE_PATHS,
      P5_S0_PACKAGE_PATHS,
      P5_S1_PACKAGE_PATHS,
      P5_S2_PACKAGE_PATHS,
      P5_S3_PACKAGE_PATHS,
      P5_S4_PACKAGE_PATHS,
      P5_S5_PACKAGE_PATHS,
      P5_S6_PACKAGE_PATHS,
      SET_1_STRICT_S1_PACKAGE_PATHS,
      SET_1_STRICT_S2_PACKAGE_PATHS,
      SET_1_STRICT_S3_PACKAGE_PATHS,
      P5_A_PACKAGE_PATHS,
      P5_B1_APPS_PACKAGES_PATHS,
      SET_1_RELAY_APPS_PACKAGES_PATHS,
      CIVIC_P0_APPS_PACKAGES_PATHS,
      T_ACT2_R1_APPS_PACKAGES_PATHS,
      T_ACT2_A1_APPS_PACKAGES_PATHS,
      S1_W_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      T_ACT2_A3_A2_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      S1_B_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      S1_C_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      E_O1A_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      E_O1B_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      E_O2_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      FORCE_1A_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      V2_LANDING_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      FORCE_2A_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      P1_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      FORCE_2B_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      OFFICE_1_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      FORCE_2C_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      A5T_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      WAIT_CHAT_1_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      COLLECTION_ONE_SOURCE_PATHS.filter((path) =>
        roots.some((root) => path.startsWith(`${root}/`)),
      ),
      ARRIVE_CHAT_1_SOURCE_PATHS.filter((path) =>
        roots.some((root) => path.startsWith(`${root}/`)),
      ),
      AUDIT_FIX_1_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      OFFICE_2A_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      AUDIT_FIX_2_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      ARRIVE_LOOK_1_SOURCE_PATHS.filter((path) =>
        roots.some((root) => path.startsWith(`${root}/`)),
      ),
      GATHER_DESTINATION_A_SOURCE_PATHS.filter((path) =>
        roots.some((root) => path.startsWith(`${root}/`)),
      ),
      GATHER_OTHERS_1_SOURCE_PATHS.filter((path) =>
        roots.some((root) => path.startsWith(`${root}/`)),
      ),
      TRUST_GM_1_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
    ),
  );

  const directory = "packages/engine/gm-wait-catalogue/manifests";
  const retained = git("ls-tree", "-r", "--name-only", TABLE_1A_INTEGRATION_BASE, "--", directory);
  expect(retained).not.toBeNull();
  for (const path of retained!.toString("utf8").split("\n").filter(Boolean)) {
    expect(sha256(readFileSync(path)), path).toBe(fileAt(TABLE_1A_INTEGRATION_BASE, path));
  }

  const original = `${directory}/${TABLE_1A_ORIGINAL_CATALOGUE}.json`;
  expect(fileAt(TABLE_1A_ORIGINAL_HEAD, original)).toBe(TABLE_1A_ORIGINAL_CATALOGUE);
  expect(sha256(readFileSync(original))).toBe(TABLE_1A_ORIGINAL_CATALOGUE);
  const beforeBytes = readFileSync(`${directory}/${WAIT_4B2D_AMENDED_CATALOGUE}.json`);
  const afterBytes = readFileSync(`${directory}/${TABLE_1A_CATALOGUE}.json`);
  expect(sha256(beforeBytes)).toBe(WAIT_4B2D_AMENDED_CATALOGUE);
  expect(sha256(afterBytes)).toBe(TABLE_1A_CATALOGUE);
  const before = JSON.parse(beforeBytes.toString("utf8"));
  const after = JSON.parse(afterBytes.toString("utf8"));
  const beforeFiles = before.policy.source_policy.files as { path: string; sha256: string }[];
  const afterFiles = after.policy.source_policy.files as typeof beforeFiles;
  expect(afterFiles.map(({ path }) => path)).toEqual(beforeFiles.map(({ path }) => path));
  expect(
    afterFiles.filter((file, i) => file.sha256 !== beforeFiles[i]?.sha256).map(({ path }) => path),
  ).toEqual([...TABLE_1A_SOURCE_PATHS].sort());
  after.policy.source_policy.files = beforeFiles;
  expect(after).toEqual(before);
});

it("pins SET-1C source scope and preserves the integrated TABLE-1A archive", () => {
  const roots = ["apps", "packages"];
  const changed = git(
    "-c",
    "core.fileMode=false",
    "diff",
    "--name-only",
    SET_1C_BASE,
    "--",
    ...roots,
  );
  const untracked = git("ls-files", "--others", "--exclude-standard", "--", ...roots);
  expect(changed).not.toBeNull();
  expect(untracked).not.toBeNull();
  expect(
    unionPaths(
      changed!.toString("utf8").split("\n").filter(Boolean),
      untracked!.toString("utf8").split("\n").filter(Boolean),
    ),
  ).toEqual(
    unionPaths(
      SET_1C_PACKAGE_PATHS,
      WAIT_4B2F_PACKAGE_PATHS,
      HEALTH_G_PACKAGE_PATHS,
      P5_S0_PACKAGE_PATHS,
      P5_S1_PACKAGE_PATHS,
      P5_S2_PACKAGE_PATHS,
      P5_S3_PACKAGE_PATHS,
      P5_S4_PACKAGE_PATHS,
      P5_S5_PACKAGE_PATHS,
      P5_S6_PACKAGE_PATHS,
      SET_1_STRICT_S1_PACKAGE_PATHS,
      SET_1_STRICT_S2_PACKAGE_PATHS,
      SET_1_STRICT_S3_PACKAGE_PATHS,
      P5_A_PACKAGE_PATHS,
      P5_B1_APPS_PACKAGES_PATHS,
      SET_1_RELAY_APPS_PACKAGES_PATHS,
      CIVIC_P0_APPS_PACKAGES_PATHS,
      T_ACT2_R1_APPS_PACKAGES_PATHS,
      T_ACT2_A1_APPS_PACKAGES_PATHS,
      S1_W_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      T_ACT2_A3_A2_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      S1_B_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      S1_C_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      E_O1A_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      E_O1B_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      E_O2_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      FORCE_1A_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      V2_LANDING_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      FORCE_2A_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      P1_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      FORCE_2B_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      OFFICE_1_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      FORCE_2C_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      A5T_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      WAIT_CHAT_1_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      COLLECTION_ONE_SOURCE_PATHS.filter((path) =>
        roots.some((root) => path.startsWith(`${root}/`)),
      ),
      ARRIVE_CHAT_1_SOURCE_PATHS.filter((path) =>
        roots.some((root) => path.startsWith(`${root}/`)),
      ),
      AUDIT_FIX_1_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      OFFICE_2A_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      AUDIT_FIX_2_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      ARRIVE_LOOK_1_SOURCE_PATHS.filter((path) =>
        roots.some((root) => path.startsWith(`${root}/`)),
      ),
      GATHER_DESTINATION_A_SOURCE_PATHS.filter((path) =>
        roots.some((root) => path.startsWith(`${root}/`)),
      ),
      GATHER_OTHERS_1_SOURCE_PATHS.filter((path) =>
        roots.some((root) => path.startsWith(`${root}/`)),
      ),
      TRUST_GM_1_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
    ),
  );

  const directory = "packages/engine/gm-wait-catalogue/manifests";
  const retained = git("ls-tree", "-r", "--name-only", SET_1C_BASE, "--", directory);
  expect(retained).not.toBeNull();
  for (const path of retained!.toString("utf8").split("\n").filter(Boolean)) {
    expect(sha256(readFileSync(path)), path).toBe(fileAt(SET_1C_BASE, path));
  }
  const beforeBytes = readFileSync(`${directory}/${TABLE_1A_CATALOGUE}.json`);
  const afterBytes = readFileSync(`${directory}/${SET_1C_CATALOGUE}.json`);
  expect(sha256(beforeBytes)).toBe(TABLE_1A_CATALOGUE);
  expect(sha256(afterBytes)).toBe(SET_1C_CATALOGUE);
  const before = JSON.parse(beforeBytes.toString("utf8"));
  const after = JSON.parse(afterBytes.toString("utf8"));
  const beforeFiles = before.policy.source_policy.files as { path: string; sha256: string }[];
  const afterFiles = after.policy.source_policy.files as typeof beforeFiles;
  expect(afterFiles.map(({ path }) => path)).toEqual(beforeFiles.map(({ path }) => path));
  expect(
    afterFiles.filter((file, i) => file.sha256 !== beforeFiles[i]?.sha256).map(({ path }) => path),
  ).toEqual([...SET_1C_SOURCE_PATHS].sort());
  after.policy.source_policy.files = beforeFiles;
  expect(after).toEqual(before);
});

it("pins WAIT-4B.2f source scope, its exact one-leaf catalogue delta and the recorded transition of the one production file", () => {
  const roots = ["apps", "packages"];
  const changed = git(
    "-c",
    "core.fileMode=false",
    "diff",
    "--name-only",
    WAIT_4B2F_BASE,
    "--",
    ...roots,
  );
  const untracked = git("ls-files", "--others", "--exclude-standard", "--", ...roots);
  expect(changed).not.toBeNull();
  expect(untracked).not.toBeNull();
  expect(
    unionPaths(
      changed!.toString("utf8").split("\n").filter(Boolean),
      untracked!.toString("utf8").split("\n").filter(Boolean),
    ),
  ).toEqual(
    unionPaths(
      WAIT_4B2F_PACKAGE_PATHS,
      HEALTH_G_PACKAGE_PATHS,
      P5_S0_PACKAGE_PATHS,
      P5_S1_PACKAGE_PATHS,
      P5_S2_PACKAGE_PATHS,
      P5_S3_PACKAGE_PATHS,
      P5_S4_PACKAGE_PATHS,
      P5_S5_PACKAGE_PATHS,
      P5_S6_PACKAGE_PATHS,
      SET_1_STRICT_S1_PACKAGE_PATHS,
      SET_1_STRICT_S2_PACKAGE_PATHS,
      SET_1_STRICT_S3_PACKAGE_PATHS,
      P5_A_PACKAGE_PATHS,
      P5_B1_APPS_PACKAGES_PATHS,
      SET_1_RELAY_APPS_PACKAGES_PATHS,
      CIVIC_P0_APPS_PACKAGES_PATHS,
      T_ACT2_R1_APPS_PACKAGES_PATHS,
      T_ACT2_A1_APPS_PACKAGES_PATHS,
      S1_W_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      T_ACT2_A3_A2_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      S1_B_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      S1_C_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      E_O1A_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      E_O1B_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      E_O2_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      FORCE_1A_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      V2_LANDING_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      FORCE_2A_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      P1_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      FORCE_2B_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      OFFICE_1_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      FORCE_2C_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      A5T_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      WAIT_CHAT_1_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      COLLECTION_ONE_SOURCE_PATHS.filter((path) =>
        roots.some((root) => path.startsWith(`${root}/`)),
      ),
      ARRIVE_CHAT_1_SOURCE_PATHS.filter((path) =>
        roots.some((root) => path.startsWith(`${root}/`)),
      ),
      AUDIT_FIX_1_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      OFFICE_2A_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      AUDIT_FIX_2_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
      ARRIVE_LOOK_1_SOURCE_PATHS.filter((path) =>
        roots.some((root) => path.startsWith(`${root}/`)),
      ),
      GATHER_DESTINATION_A_SOURCE_PATHS.filter((path) =>
        roots.some((root) => path.startsWith(`${root}/`)),
      ),
      GATHER_OTHERS_1_SOURCE_PATHS.filter((path) =>
        roots.some((root) => path.startsWith(`${root}/`)),
      ),
      TRUST_GM_1_SOURCE_PATHS.filter((path) => roots.some((root) => path.startsWith(`${root}/`))),
    ),
  );

  // every manifest the base retained is byte-identical now (immutable history); this slice adds exactly one
  const directory = "packages/engine/gm-wait-catalogue/manifests";
  const retained = git("ls-tree", "-r", "--name-only", WAIT_4B2F_BASE, "--", directory);
  expect(retained).not.toBeNull();
  const retainedPaths = retained!.toString("utf8").split("\n").filter(Boolean);
  for (const path of retainedPaths) {
    expect(sha256(readFileSync(path)), path).toBe(fileAt(WAIT_4B2F_BASE, path));
  }
  const added = readdirSync(directory)
    .map((name) => `${directory}/${name}`)
    .filter((path) => !retainedPaths.includes(path));
  expect(added.sort()).toEqual(
    [
      WAIT_4B2F_CATALOGUE,
      HEALTH_G_CATALOGUE,
      P5_S0_CATALOGUE,
      P5_S1_CATALOGUE,
      P5_S2_CATALOGUE,
      ...SET_1_STRICT_S1_CATALOGUES,
      P5_S3_CATALOGUE,
      P5_S4_CATALOGUE,
      P5_S5_CATALOGUE,
      P5_S6_CATALOGUE,
      SET_1_STRICT_S2_CATALOGUE,
      SET_1_STRICT_S3_CATALOGUE,
      P5_A_CATALOGUE,
      P5_B1_CATALOGUE,
      SET_1_RELAY_CATALOGUE,
      CIVIC_P0_CATALOGUE,
      T_ACT2_R1_CATALOGUE,
      T_ACT2_A1_CATALOGUE,
      S1_W_CATALOGUE,
      T_ACT2_A3_A2_CATALOGUE,
      S1_B_CATALOGUE,
      S1_C_CATALOGUE,
      E_O1A_CATALOGUE,
      E_O1B_CATALOGUE,
      E_O2_CATALOGUE,
      FORCE_1A_CATALOGUE,
      V2_LANDING_CATALOGUE,
      FORCE_2A_CATALOGUE,
      P1_CATALOGUE,
      FORCE_2B_CATALOGUE,
      OFFICE_1_CATALOGUE,
      FORCE_2C_CATALOGUE,
      A5T_CATALOGUE,
      WAIT_CHAT_1_CATALOGUE,
      COLLECTION_ONE_CATALOGUE,
      ARRIVE_CHAT_1_CATALOGUE,
      AUDIT_FIX_1_CATALOGUE,
      OFFICE_2A_CATALOGUE,
      AUDIT_FIX_2_CATALOGUE,
      ARRIVE_LOOK_1_CATALOGUE,
      GATHER_DESTINATION_A_CATALOGUE,
      GATHER_OTHERS_1_CATALOGUE,
      TRUST_GM_1_CATALOGUE,
    ]
      .map((digest) => `${directory}/${digest}.json`)
      .sort(),
  );

  // the base's current manifest and this slice's differ in exactly the one source leaf, and in nothing else
  const beforeBytes = readFileSync(`${directory}/${WAIT_4B2F_PRIOR_CATALOGUE}.json`);
  const afterBytes = readFileSync(`${directory}/${WAIT_4B2F_CATALOGUE}.json`);
  expect(sha256(beforeBytes)).toBe(WAIT_4B2F_PRIOR_CATALOGUE);
  expect(sha256(afterBytes)).toBe(WAIT_4B2F_CATALOGUE);
  const before = JSON.parse(beforeBytes.toString("utf8"));
  const after = JSON.parse(afterBytes.toString("utf8"));
  const beforeFiles = before.policy.source_policy.files as { path: string; sha256: string }[];
  const afterFiles = after.policy.source_policy.files as typeof beforeFiles;
  expect(afterFiles.map(({ path }) => path)).toEqual(beforeFiles.map(({ path }) => path));
  expect(
    afterFiles.filter((file, i) => file.sha256 !== beforeFiles[i]?.sha256).map(({ path }) => path),
  ).toEqual([...WAIT_4B2F_SOURCE_PATHS].sort());
  after.policy.source_policy.files = beforeFiles;
  expect(after).toEqual(before);

  // the one production file: its base is exactly the recorded A0 end state, its present bytes the recorded transition, and the diff is the recorded scope
  for (const [path, t] of Object.entries(WAIT_4B2F_TRANSITION)) {
    const base = git("show", `${WAIT_4B2F_BASE}:${path}`);
    expect(base, path).not.toBeNull();
    expect(sha256(base!), `${path}: base`).toBe(t.baseSha256);
    expect(base!.length, `${path}: base length`).toBe(t.baseBytes);
    const now = git("show", `${HEALTH_G_BASE}:${path}`)!;
    expect(sha256(now), `${path}: now`).toBe(t.sha256);
    expect(now.length, `${path}: length`).toBe(t.bytes);
    const numstat = git("diff", "--numstat", WAIT_4B2F_BASE, HEALTH_G_BASE, "--", path);
    expect(numstat?.toString("utf8").trim().split(/\s+/).slice(0, 2), path).toEqual([
      String(t.added),
      String(t.deleted),
    ]);
  }
});

it("retains the original lane catalogues and reproduces the combined source fingerprints", () => {
  const pathOf = (digest: string) => `packages/engine/gm-wait-catalogue/manifests/${digest}.json`;
  for (const [head, digest] of [
    [PEOPLE_1B_BASE, PEOPLE_1B_PREDECESSOR_CATALOGUE],
    [PEOPLE_1B_RECONCILIATION_BASE, WAIT_4B1_CATALOGUE],
    [PEOPLE_1B_ORIGINAL_HEAD, PEOPLE_1B_ORIGINAL_CATALOGUE],
  ] as const) {
    expect(fileAt(head, pathOf(digest))).toBe(digest);
    expect(sha256(readFileSync(pathOf(digest)))).toBe(digest);
  }

  const wait = JSON.parse(readFileSync(pathOf(WAIT_4B1_CATALOGUE), "utf8"));
  const people = JSON.parse(readFileSync(pathOf(PEOPLE_1B_ORIGINAL_CATALOGUE), "utf8"));
  const combinedBytes = readFileSync(pathOf(PEOPLE_1B_CATALOGUE));
  expect(sha256(combinedBytes)).toBe(PEOPLE_1B_CATALOGUE);
  const combined = JSON.parse(combinedBytes.toString("utf8"));
  const fingerprints = (manifest: typeof combined) =>
    manifest.policy.source_policy.files as { path: string; sha256: string }[];
  const waitFiles = fingerprints(wait);
  const peopleFiles = fingerprints(people);
  const combinedFiles = fingerprints(combined);
  expect(combinedFiles.map(({ path }) => path)).toEqual(waitFiles.map(({ path }) => path));
  expect(
    combinedFiles
      .filter((entry, i) => entry.sha256 !== waitFiles[i]?.sha256)
      .map(({ path }) => path),
  ).toEqual([PEOPLE_1B_ECONOMY_ADMISSION, "packages/engine/src/owners/workshop/generation.ts"]);
  expect(combinedFiles.find(({ path }) => path === PEOPLE_1B_ECONOMY_ADMISSION)).toEqual(
    peopleFiles.find(({ path }) => path === PEOPLE_1B_ECONOMY_ADMISSION),
  );
  combined.policy.source_policy.files = waitFiles;
  expect(combined).toEqual(wait);
});

it("retains the accepted SOC-1A base catalogue and binds exactly the two changed sources", () => {
  const directory = "packages/engine/gm-wait-catalogue/manifests";
  const basePath = `${directory}/${PEOPLE_1B_CATALOGUE}.json`;
  const baseBytes = readFileSync(basePath);
  const successorBytes = readFileSync(`${directory}/${SOC_1A_CATALOGUE}.json`);
  expect(fileAt(SOC_1A_BASE, basePath)).toBe(PEOPLE_1B_CATALOGUE);
  expect(sha256(baseBytes)).toBe(PEOPLE_1B_CATALOGUE);
  expect(sha256(successorBytes)).toBe(SOC_1A_CATALOGUE);
  const base = JSON.parse(baseBytes.toString("utf8"));
  const successor = JSON.parse(successorBytes.toString("utf8"));
  const baseFiles = base.policy.source_policy.files as { path: string; sha256: string }[];
  const successorFiles = successor.policy.source_policy.files as typeof baseFiles;
  expect(successorFiles.map(({ path }) => path)).toEqual(baseFiles.map(({ path }) => path));
  expect(
    successorFiles
      .filter((file, i) => file.sha256 !== baseFiles[i]?.sha256)
      .map(({ path }) => path),
  ).toEqual([SOC_1A_CULTURE_VERIFIER, SOC_1A_WORKSHOP_GENERATION]);
  successor.policy.source_policy.files = baseFiles;
  expect(successor).toEqual(base);
});
