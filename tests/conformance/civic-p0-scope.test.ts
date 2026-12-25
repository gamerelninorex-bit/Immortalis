import { withoutForce1aKinds } from "../support/force-1a-scoped-deltas.ts";
import { withoutForce2aKinds } from "../support/force-2a-scoped-deltas.ts";
import { withoutForce2bKinds } from "../support/force-2b-scoped-deltas.ts";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CIVIC_INITIAL_FACT_KIND_IDS,
  CIVIC_P0_BASIS,
  CIVIC_P0_SECRECY,
} from "@immortalis/contracts";
import { ALL_FACT_KINDS } from "@immortalis/engine";
import * as sunset from "../../packages/engine/src/initial-setup/sunset-policy.ts";
import { T_ACT2_R1_BASE } from "../support/t-act2-r1-scoped-deltas.ts";
import {
  CIVIC_P0_BASE,
  CIVIC_P0_CHANGED_SOURCE_PATHS,
  CIVIC_P0_SOURCE_PATHS,
  CIVIC_P0_TEST_PATHS,
} from "../support/act-civic-p0-scoped-deltas.ts";

/**
 * ACT-1B / CIVIC-1A P0 scope guard. The construction is bounded: strict T1 setup with an authored seed, S0 signed source, P1, the three
 * existing GIP foundations, P2 and the existing capability BASIS. This file pins what it changed, what it left byte-identical and what it
 * must not have touched, against accepted main at dispatch.
 *
 * T-ACT2-R1 successor treatment: the change set and its additive numstat are judged between the P0 base and the exact main that R1 was
 * dispatched from (the P0 tree as it was accepted); R1's own delta is policed live by tests/conformance/t-act2-r1-scope.test.ts.
 */
const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 });
const atBase = (path: string) => git("show", `${CIVIC_P0_BASE}:${path}`);
const sha256 = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
const codeOf = (path: string) =>
  readFileSync(path, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

/**
 * The change set is what the tracked tree holds against the base: exactly what a pull request carries, judged by content. File modes are
 * ignored (`core.fileMode=false`, as the other scope guards do): `pnpm install` marks the operator `*-bin.ts` entry shims executable in a CI
 * work tree, which `git diff` would otherwise report as twelve changed files that this change did not touch. Untracked files are not part of a
 * pull request and are not read.
 */
const changeSet = () =>
  git(
    "-c",
    "core.fileMode=false",
    "diff",
    "--name-only",
    "--no-renames",
    CIVIC_P0_BASE,
    T_ACT2_R1_BASE,
  )
    .split("\n")
    .filter(Boolean)
    .sort();

describe("the changed set", () => {
  it("is exactly the declared production and test scope", () => {
    // the retained and new tests include this file itself
    expect(CIVIC_P0_TEST_PATHS).toContain("tests/conformance/civic-p0-scope.test.ts");
    expect(changeSet()).toEqual([...CIVIC_P0_SOURCE_PATHS, ...CIVIC_P0_TEST_PATHS].sort());
  });

  it("touches no operator, protocol, host, deployment, workflow, dependency or app surface", () => {
    const present = changeSet();
    const forbidden =
      /^(apps\/|\.github\/|packages\/(operator|protocol|host|server|cli|shell)[^/]*\/|package\.json$|pnpm-lock\.yaml$|pnpm-workspace\.yaml$|tsconfig|Dockerfile|deploy|infra\/|\.nvmrc$|IMPLEMENTATION_CHARTER|CONTRIBUTING)/;
    expect(present.filter((path) => forbidden.test(path))).toEqual([]);
    for (const path of present)
      expect(
        /^(packages\/(contracts|engine|testkit)\/|spec\/f027\/|tools\/|tests\/)/.test(path),
        path,
      ).toBe(true);
  });

  it("edits existing production files additively, with the deletions of each pinned", () => {
    const stat = Object.fromEntries(
      git(
        "-c",
        "core.fileMode=false",
        "diff",
        "--numstat",
        "--no-renames",
        CIVIC_P0_BASE,
        T_ACT2_R1_BASE,
        "--",
        ...CIVIC_P0_CHANGED_SOURCE_PATHS,
      )
        .split("\n")
        .filter(Boolean)
        .map((line) => {
          const [added, deleted, path] = line.split("\t");
          return [path!, { added: Number(added), deleted: Number(deleted) }] as const;
        }),
    );
    expect(Object.keys(stat).sort()).toEqual([...CIVIC_P0_CHANGED_SOURCE_PATHS].sort());
    // A deletion is a replaced line: the spec identity digest, the catalogue digest, the composition (one history and one checkpoint segment
    // threaded through the admission builder), the lock-digest predicate, the extension re-enrolment and the check-spec lock chain.
    const deleted: Record<string, number> = {
      "packages/contracts/src/spec-identity.ts": 1,
      "packages/engine/src/gm-wait-catalogue-current.ts": 1,
      "packages/engine/src/owners/admission.ts": 10,
      "packages/engine/src/owners/extension.ts": 1,
      "packages/engine/src/pc-collection/rules.ts": 1,
      "tools/check-spec.ts": 3,
    };
    for (const [path, { deleted: n }] of Object.entries(stat))
      expect(n, path).toBe(deleted[path] ?? 0);
  });
});

describe("the Named-Actor tree", () => {
  const actorDir = "packages/engine/src/actor";
  const baseFiles = git("ls-tree", "-r", "--name-only", CIVIC_P0_BASE, actorDir)
    .split("\n")
    .filter(Boolean)
    .sort();

  it("was, at the P0 base, the tree the earlier auditory guard pinned", () => {
    const tree = createHash("sha256");
    for (const file of baseFiles) tree.update(`${file}\0${sha256(Buffer.from(atBase(file)))}\n`);
    expect(tree.digest("hex")).toBe(
      "d79ba9f8d376c92586ce34ad2013137b5c624b0ff6ff37469b374169bd8e4d21",
    );
  });

  it("is today the base tree plus exactly the two civic branches (adapter, declaration, derive, provider and randomized are byte-identical)", () => {
    const present = readdirSync(actorDir)
      .map((name) => `${actorDir}/${name}`)
      .sort();
    expect(present).toEqual(baseFiles);
    for (const file of baseFiles)
      if (!file.endsWith("/admission.ts") && !file.endsWith("/integrity.ts"))
        expect(readFileSync(file, "utf8"), file).toBe(atBase(file));
    const added = (file: string) => {
      const diff = git(
        "-c",
        "core.fileMode=false",
        "diff",
        "--unified=0",
        CIVIC_P0_BASE,
        "--",
        file,
      )
        .split("\n")
        .filter((line) => /^[+-]/.test(line) && !/^(\+\+\+|---)/.test(line));
      expect(
        diff.filter((line) => line.startsWith("-")),
        file,
      ).toEqual([]);
      return diff.map((line) => line.slice(1));
    };
    expect(added(`${actorDir}/admission.ts`)).toEqual([
      'import { civicStructuralViolation } from "../initial-setup/civic-verify.ts";',
      "    // ACT-1B / CIVIC-1A P0: the one sealed, source-qualified initial profile, judged by its exact structural rule",
      '    if (kindOf(w.key) === "named_actor_civic_initial_profile_v1")',
      "      return civicStructuralViolation(group, state);",
    ]);
    expect(added(`${actorDir}/integrity.ts`)).toEqual([
      'import { civicIntegrityViolations } from "../initial-setup/civic-verify.ts";',
      "  // ACT-1B / CIVIC-1A P0: a retained source-qualified initial profile is re-verified, whether or not any capability exists",
      '  for (const v of civicIntegrityViolations(store, "named_actor")) bad(v.key, v.message);',
    ]);
  });
});

describe("the module and kind surface", () => {
  it("adds no engine directory (the civic modules live in the existing initial-setup directory)", () => {
    const dirs = (names: string[]) => names.filter((name) => !name.includes(".")).sort();
    const base = git("ls-tree", "--name-only", CIVIC_P0_BASE, "packages/engine/src/")
      .split("\n")
      .filter(Boolean)
      .map((path) => path.replace("packages/engine/src/", ""));
    const present = readdirSync("packages/engine/src");
    // (the later FORCE-1a slice adds the one Military directory)
    expect(dirs(present)).toEqual([...dirs(base), "military"].sort());
  });

  it("registers exactly the two sealed civic kinds, last, under their own owners", () => {
    expect(
      withoutForce1aKinds(withoutForce2aKinds(withoutForce2bKinds(ALL_FACT_KINDS)))
        .slice(-2)
        .map((kind) => kind.id),
    ).toEqual([...CIVIC_INITIAL_FACT_KIND_IDS]);
    const [profile, competence] = withoutForce1aKinds(
      withoutForce2aKinds(withoutForce2bKinds(ALL_FACT_KINDS)),
    ).slice(-2);
    expect([profile!.owner, profile!.facet]).toEqual(["named_actor", "actor_profile"]);
    expect([competence!.owner, competence!.facet]).toEqual(["gip", "gip_institution_identity"]);
    for (const kind of [profile!, competence!]) expect(kind.lifecycle, kind.id).toBeDefined();
    expect(CIVIC_P0_BASIS).toBe("civic-p0-signed-source-v1");
    expect(CIVIC_P0_SECRECY).toBe("engine-sealed");
  });

  it("gives the civic kinds no sunset row, so no setup or advance route can reach them", () => {
    const rows = Object.values(sunset)
      .flatMap((value) => (Array.isArray(value) ? (value as readonly unknown[]) : []))
      .filter(
        (row): row is { kind: string } => typeof row === "object" && row !== null && "kind" in row,
      );
    expect(rows.length).toBeGreaterThan(100);
    for (const id of CIVIC_INITIAL_FACT_KIND_IDS)
      expect(
        rows.filter((row) => row.kind === id),
        id,
      ).toEqual([]);
  });
});

describe("what P0 does not build", () => {
  const civicSources = CIVIC_P0_SOURCE_PATHS.filter(
    (path) => /civic/.test(path) && path.endsWith(".ts") && !path.startsWith("tools/"),
  );

  it("has civic production sources to inspect", () => {
    expect(civicSources).toEqual([
      "packages/contracts/src/civic-p0.ts",
      "packages/engine/src/initial-setup/civic-rules.ts",
      "packages/engine/src/initial-setup/civic-source.ts",
      "packages/engine/src/initial-setup/civic-stage.ts",
      "packages/engine/src/initial-setup/civic-verify.ts",
      "packages/testkit/src/civic-source.ts",
    ]);
  });

  it("establishes the capability BASIS only: no capability close, speech, access, mandate, instrument, check, clock, transaction or production surface", () => {
    for (const path of civicSources) {
      const code = codeOf(path);
      expect(code, path).not.toMatch(
        /closeCapability|establishCapability\b|actorCapabilityKey\(|speech|access[_ ]?packet|\bmandate|instrument|permission[_ ]?check|advanceClock|openTransaction|beginTransaction|TemporalTrigger|temporal[_-]?fence|HOST-1|process\.env|createServer|listen\(/i,
      );
    }
    // the one capability route the conductor uses is the existing establishCapabilityBasis
    const stage = codeOf("packages/engine/src/initial-setup/civic-stage.ts");
    expect(stage).toContain("establishCapabilityBasis(");
    expect(stage.match(/this\.#actor\.\w+\(/g)).toEqual(["this.#actor.establishCapabilityBasis("]);
    expect(stage.match(/this\.#gip\.\w+\(/g)?.sort()).toEqual([
      "this.#gip.establishInstitution(",
      "this.#gip.establishOffice(",
      "this.#gip.establishScopeBinding(",
    ]);
  });

  it("reads the Temporal state and never writes it", () => {
    for (const path of civicSources) {
      const uses = codeOf(path)
        .split("\n")
        .filter((line) => line.includes("TEMPORAL_STATE_KEY"))
        .map((line) => line.trim());
      // an import, the pinned-prerequisite key table, and the one read of the clock for the initial cut
      for (const use of uses)
        expect(use, path).toMatch(
          /^(TEMPORAL_STATE_KEY,|time: TEMPORAL_STATE_KEY,|const parsed = TemporalStateSchema\.safeParse\(state\.facts\.get\(TEMPORAL_STATE_KEY\)\?\.value\);)$/,
        );
    }
  });

  it("holds no secret, key material or environment in the repository sources", () => {
    for (const path of civicSources) {
      const code = readFileSync(path, "utf8");
      expect(code, path).not.toMatch(
        /BEGIN (EC |RSA |OPENSSH )?PRIVATE KEY|ghp_[A-Za-z0-9]{20}|sk-[A-Za-z0-9]{20}/,
      );
    }
    // the testkit signer generates its key pair per instance and exports no private key
    const testkit = codeOf("packages/testkit/src/civic-source.ts");
    expect(testkit).toContain("generateKeyPairSync");
    expect(testkit).not.toMatch(/privateKey\.export|privateKey:/);
  });
});
