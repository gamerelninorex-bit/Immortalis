import {
  ACT_1A1_INTEGRATION_BASE,
  ACT_1A1_BASE_CATALOGUE,
  ACT_1A1_SOURCE_PATHS,
  predecessorBytes,
} from "../support/act-1a1-predecessor.ts";
import { B3_PACKAGE_PATHS, B3_SOURCE_PATHS } from "../support/b3-scoped-deltas.ts";
import { WAIT_4B1_NEW_PATHS } from "../support/wait-4b1-scoped-deltas.ts";
import { WAIT_4B2A_NEW_PATHS } from "../support/wait-4b2a-scoped-deltas.ts";
import { WAIT_4B2B_NEW_PATHS } from "../support/wait-4b2b-scoped-deltas.ts";
import { WAIT_4B2D_NEW_PATHS } from "../support/wait-4b2d-scoped-deltas.ts";
import { createHash } from "node:crypto";
import { atMergedB2, IF6B_SHARED_DELTAS } from "../support/if6b-scoped-delta.ts";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { IF6B_BASE_COMMIT } from "../support/if6b-scoped-delta.ts";

const gitLines = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8" }).split("\n").filter(Boolean);

describe("IF-6b independent draft scope", () => {
  it("adds only the prospective owner witness module and census over merged B2", () => {
    const roots = [
      "apps",
      "packages",
      ".github",
      "tools",
      "spec",
      "package.json",
      "pnpm-lock.yaml",
    ];
    const delta = [
      ...gitLines(
        "-c",
        "core.fileMode=false",
        "diff",
        "--name-only",
        IF6B_BASE_COMMIT,
        ACT_1A1_INTEGRATION_BASE,
        "--",
        ...roots,
      ),
      ...gitLines("ls-files", "--others", "--exclude-standard", "--", ...roots).filter(
        (path) => !ACT_1A1_SOURCE_PATHS.some((allowed) => path === allowed),
      ),
    ];
    // this range ends at the ACT-1A.1 integration base, so a LATER slice's new path (tests/support/wait-4b{1,2a}-scoped-deltas.ts) is registered for the sibling suites
    // but is not in it; every other expected path must still be present exactly
    const later = new Set([
      ...WAIT_4B1_NEW_PATHS,
      ...WAIT_4B2A_NEW_PATHS,
      ...WAIT_4B2B_NEW_PATHS,
      ...WAIT_4B2D_NEW_PATHS,
    ]);
    expect(delta.sort()).toEqual(
      [...B3_PACKAGE_PATHS, ...B3_SOURCE_PATHS].filter((path) => !later.has(path)).sort(),
    );
  });
  it("keeps the exact B2 registry, providers, extension fence and deny policy", () => {
    const readCatalogue = (digest: string) =>
      JSON.parse(
        readFileSync(`packages/engine/gm-wait-catalogue/manifests/${digest}.json`, "utf8"),
      );
    // Keep the reviewed B3 comparison snapshot separate from the released B2 archives.
    const baseline = readCatalogue(
      "3c5c47d88ea90e74861d68987c44dda9a94656b5bb88ab18b23a6bcb2ba41ecd",
    );
    const current = readCatalogue(ACT_1A1_BASE_CATALOGUE);
    for (const field of ["rules", "providers", "extension_dispatch", "event_triggers", "sites"])
      expect(current[field], field).toEqual(baseline[field]);
    const kindIndex = baseline.kinds.findIndex(
      (kind: { id: string }) => kind.id === "resolution_transaction",
    );
    expect(kindIndex).toBeGreaterThanOrEqual(0);
    expect(current.kinds[kindIndex].value_schema_fp).not.toBe(
      baseline.kinds[kindIndex].value_schema_fp,
    );
    expect(current.kinds).toEqual(
      baseline.kinds.map((kind: { id: string }, i: number) =>
        i === kindIndex ? { ...kind, value_schema_fp: current.kinds[i].value_schema_fp } : kind,
      ),
    );
    const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
    for (const [path, pins] of Object.entries(IF6B_SHARED_DELTAS)) {
      expect(hash(atMergedB2(path)), path).toBe(pins.base);
      expect(hash(predecessorBytes(path)), path).toBe(pins.head);
    }
    expect(current.policy).toMatchObject({
      evaluator: baseline.policy.evaluator,
      historical_verification: baseline.policy.historical_verification,
      live_admission: baseline.policy.live_admission,
    });
  });

  it("keeps caller-selected Workshop trust pins out of production call sites", () => {
    const gate = "packages/engine/src/owners/workshop/production-auth.ts";
    const source = readFileSync(gate, "utf8");
    expect(source).not.toMatch(
      /\bexport\s+(?:function\s+verifyWorkshopOriginal|\{[^}]*\bverifyWorkshopOriginal\b)/,
    );
    for (const file of gitLines("ls-files", "--", "apps", "packages")) {
      if (!file.endsWith(".ts") || file === gate) continue;
      expect(readFileSync(file, "utf8"), file).not.toMatch(
        /\b(?:verifyWorkshopOriginal|createWorkshopAuthentication)\b/,
      );
    }
  });
});
