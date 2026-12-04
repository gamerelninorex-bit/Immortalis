import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUILD_SPEC_IDENTITY } from "@immortalis/contracts";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  HEALTH_G_BASE,
  HEALTH_G_CATALOGUE,
  HEALTH_G_PACKAGE_PATHS,
} from "../support/health-g-scoped-deltas.ts";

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
    expect([...actual].sort()).toEqual([...HEALTH_G_PACKAGE_PATHS, ".dockerignore"].sort());
    const lock = "spec/f027/spec-lock.json";
    expect(readFileSync(lock)).toEqual(git("show", `${HEALTH_G_BASE}:${lock}`));
    const identity = "packages/contracts/src/spec-identity.ts";
    expect(readFileSync(identity)).toEqual(git("show", `${HEALTH_G_BASE}:${identity}`));
    expect(BUILD_SPEC_IDENTITY.spec_lock_sha256).toBe(
      createHash("sha256").update(readFileSync(lock)).digest("hex"),
    );
  });

  it("preserves the archived manifests and the authority inventory after the rotation", () => {
    const directory = "packages/engine/gm-wait-catalogue/manifests";
    const archived = new Set(
      paths(git("ls-tree", "-r", "--name-only", HEALTH_G_BASE, "--", directory)),
    );
    expect(
      paths(git("diff", "--name-only", "--diff-filter=DMRT", HEALTH_G_BASE, "--", directory)),
    ).toEqual([]);
    expect(readdirSync(directory).filter((name) => !archived.has(`${directory}/${name}`))).toEqual([
      `${HEALTH_G_CATALOGUE}.json`,
    ]);
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(HEALTH_G_CATALOGUE);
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
