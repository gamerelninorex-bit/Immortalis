import { TRUST_GM_2_CATALOGUE } from "../support/trust-gm-2-scoped-deltas.ts";
import { TRUST_GM_MANIFESTS } from "../support/trust-gm-1-scoped-deltas.ts";
import { TRUST_GM_SOURCE_PATHS } from "../support/trust-gm-1-scoped-deltas.ts";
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
import {
  FORCE_1A_CATALOGUE,
  FORCE_1A_SOURCE_PATHS,
  withoutForce1aKinds,
} from "../support/force-1a-scoped-deltas.ts";
import {
  FORCE_2A_CATALOGUE,
  FORCE_2A_SOURCE_PATHS,
  withoutForce2aKinds,
} from "../support/force-2a-scoped-deltas.ts";
import {
  FORCE_2B_CATALOGUE,
  FORCE_2B_SOURCE_PATHS,
  withoutForce2bKinds,
} from "../support/force-2b-scoped-deltas.ts";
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
  beforeSet1RelayOrP5B1,
} from "../support/set-1-relay-scoped-deltas.ts";
import {
  CIVIC_P0_CATALOGUE,
  CIVIC_P0_SOURCE_PATHS,
  withoutCivicP0Kinds,
} from "../support/act-civic-p0-scoped-deltas.ts";
import { P5_A_CATALOGUE, P5_A_PACKAGE_PATHS } from "../support/p5-a-scoped-deltas.ts";
import { P5_B1_CATALOGUE, P5_B1_PACKAGE_PATHS } from "../support/p5-b1-scoped-deltas.ts";
import {
  SET_1_STRICT_S2_CATALOGUE,
  SET_1_STRICT_S2_PACKAGE_PATHS,
} from "../support/set-1-strict-s2-scoped-deltas.ts";
import {
  SET_1_STRICT_S3_MANIFEST,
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
import {
  beforeSet1Relay,
  set1RelayPredecessorSpecDigest,
} from "../support/set-1-relay-scoped-deltas.ts";
import { sunsetPolicyOf } from "@immortalis/engine";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  ALL_FACT_KINDS,
  WORLD_WORKSHOP_PICKUP_POSSESSION_FACT_KINDS,
  WORLD_WORKSHOP_PICKUP_POSSESSION_RULE,
} from "../../packages/engine/src/owners/registry.ts";
import {
  P5_S0_BASE,
  P5_S0_CATALOGUE,
  P5_S0_KIND_ID,
  P5_S0_PACKAGE_PATHS,
  P5_S0_PREVIOUS_CATALOGUE,
} from "../support/p5-s0-scoped-deltas.ts";
import {
  P5_S1_CATALOGUE,
  P5_S1_PACKAGE_PATHS,
  withoutP5S1Kind,
} from "../support/p5-s1-scoped-deltas.ts";
import {
  P5_S2_CATALOGUE,
  P5_S2_PACKAGE_PATHS,
  withoutP5S2Kind,
} from "../support/p5-s2-scoped-deltas.ts";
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
const directory = "packages/engine/gm-wait-catalogue/manifests";
const manifest = (digest: string) =>
  JSON.parse(readFileSync(`${directory}/${digest}.json`, "utf8"));

describe("P5 S0 scoped source custody", () => {
  it("accounts for the exact shipped scope: production paths only, no spec, tool, workflow or generator edit", () => {
    const roots = ["apps", "packages", "spec", "tools", ".github", ".dockerignore"];
    const actual = new Set([
      ...paths(git("-c", "core.fileMode=false", "diff", "--name-only", P5_S0_BASE, "--", ...roots)),
      ...paths(git("ls-files", "--others", "--exclude-standard", "--", ...roots)),
    ]);
    // S0's own scope, plus the later P5 S1, S2, S3, S4, S5 and S6 slices' declared paths and the SET-1 strict setup S1 successor: any other path still fails
    expect([...actual].sort()).toEqual(
      [
        ...new Set([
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
        ]),
      ].sort(),
    );
  });

  it("preserves the spec lock, the generated spec identity and the unmodified census generator byte for byte", () => {
    for (const file of [
      "spec/f027/spec-lock.json",
      "packages/contracts/src/spec-identity.ts",
      "tools/gen-gm-wait-catalogue.ts",
      "tools/check-spec.ts",
    ])
      expect(beforeSet1RelayOrP5B1(file), file).toEqual(git("show", `${P5_S0_BASE}:${file}`));
    expect(set1RelayPredecessorSpecDigest()).toBe(
      createHash("sha256").update(beforeSet1Relay("spec/f027/spec-lock.json")).digest("hex"),
    );
  });

  it("rotates the census once: every manifest the base retained is byte-identical, and exactly one is added per declared rotation", () => {
    const archived = paths(git("ls-tree", "-r", "--name-only", P5_S0_BASE, "--", directory));
    expect([
      ...paths(git("diff", "--name-only", "--diff-filter=DMRT", P5_S0_BASE, "--", directory)),
      ...paths(
        git("diff", "--name-only", "--diff-filter=DMRT", SET_1_STRICT_S1_BASE, "--", directory),
      ),
    ]).toEqual([]);
    expect(
      readdirSync(directory)
        .map((name) => `${directory}/${name}`)
        .filter((path) => !archived.includes(path)),
    ).toEqual(
      [
        `${directory}/${P5_S0_CATALOGUE}.json`,
        `${directory}/${P5_S1_CATALOGUE}.json`,
        `${directory}/${P5_S2_CATALOGUE}.json`,
        ...SET_1_STRICT_S1_CATALOGUES.map((digest) => `${directory}/${digest}.json`),
        `${directory}/${P5_S3_CATALOGUE}.json`,
        `${directory}/${P5_S4_CATALOGUE}.json`,
        `${directory}/${P5_S5_CATALOGUE}.json`,
        `${directory}/${P5_S6_CATALOGUE}.json`,
        `${directory}/${SET_1_STRICT_S2_CATALOGUE}.json`,
        SET_1_STRICT_S3_MANIFEST,
        `${directory}/${P5_A_CATALOGUE}.json`,
        `${directory}/${P5_B1_CATALOGUE}.json`,
        `${directory}/${SET_1_RELAY_CATALOGUE}.json`,
        `${directory}/${CIVIC_P0_CATALOGUE}.json`,
        `${directory}/${T_ACT2_R1_CATALOGUE}.json`,
        `${directory}/${T_ACT2_A1_CATALOGUE}.json`,
        `${directory}/${S1_W_CATALOGUE}.json`,
        `${directory}/${T_ACT2_A3_A2_CATALOGUE}.json`,
        `${directory}/${S1_B_CATALOGUE}.json`,
        `${directory}/${S1_C_CATALOGUE}.json`,
        `${directory}/${E_O1A_CATALOGUE}.json`,
        `${directory}/${E_O1B_CATALOGUE}.json`,
        `${directory}/${E_O2_CATALOGUE}.json`,
        `${directory}/${FORCE_1A_CATALOGUE}.json`,
        `${directory}/${V2_LANDING_CATALOGUE}.json`,
        `${directory}/${FORCE_2A_CATALOGUE}.json`,
        `${directory}/${P1_CATALOGUE}.json`,
        `${directory}/${FORCE_2B_CATALOGUE}.json`,
        `${directory}/${OFFICE_1_CATALOGUE}.json`,
        `${directory}/${FORCE_2C_CATALOGUE}.json`,
        `${directory}/${A5T_CATALOGUE}.json`,
        `${directory}/${WAIT_CHAT_1_CATALOGUE}.json`,
        `${directory}/${COLLECTION_ONE_CATALOGUE}.json`,
        `${directory}/${ARRIVE_CHAT_1_CATALOGUE}.json`,
        `${directory}/${AUDIT_FIX_1_CATALOGUE}.json`,
        `${directory}/${OFFICE_2A_CATALOGUE}.json`,
        `${directory}/${AUDIT_FIX_2_CATALOGUE}.json`,
        `${directory}/${ARRIVE_LOOK_1_CATALOGUE}.json`,
        `${directory}/${GATHER_DESTINATION_A_CATALOGUE}.json`,
        `${directory}/${GATHER_OTHERS_1_CATALOGUE}.json`,
        ...TRUST_GM_MANIFESTS,
      ].sort(),
    );
    expect(archived).toContain(`${directory}/${P5_S0_PREVIOUS_CATALOGUE}.json`);
    // S0's catalogue stays retained, with SET-1 strict setup S1's; the current one is P5 Package A's (SET-1 strict setup S3's is retained above).
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(TRUST_GM_2_CATALOGUE);
  });
});

describe("P5 S0 census: one kind, UNDECLARED, and nothing else moved", () => {
  const before = manifest(P5_S0_PREVIOUS_CATALOGUE);
  const after = manifest(P5_S0_CATALOGUE);
  const byId = (m: typeof after) =>
    new Map((m.kinds as { id: string }[]).map((k) => [k.id, k] as const));

  it("adds exactly the one kind, and no earlier kind changed", () => {
    const [was, now] = [byId(before), byId(after)];
    expect([...now.keys()].filter((id) => !was.has(id))).toEqual([P5_S0_KIND_ID]);
    expect([...was.keys()].filter((id) => !now.has(id))).toEqual([]);
    for (const [id, kind] of was) expect(now.get(id), id).toEqual(kind);
  });

  it("classifies the new kind SEALED and UNDECLARED: no provider, no stage, no route and no site was added", () => {
    const kind = byId(after).get(P5_S0_KIND_ID) as Record<string, unknown>;
    expect(kind).toMatchObject({
      id: P5_S0_KIND_ID,
      owner: "world_state",
      facet: P5_S0_KIND_ID,
      lifecycle: "SEALED",
      disposition: "UNDECLARED",
      im: "IM-03",
      rc: ["RC-02"],
    });
    for (const part of [
      "providers",
      "sites",
      "object_routes",
      "event_triggers",
      "culture_route",
      "extension_dispatch",
      "closes",
      "unresolved_declarations",
      "scope",
      "format",
      "manifest_version",
    ])
      expect(after[part], part).toEqual(before[part]);
  });

  it("changes the policy only by the one World-State facet and the source fingerprints of the files S0 edits or adds", () => {
    const owner = (m: typeof after, name: string) =>
      m.policy.owner_policy.owners.find((o: { owner: string }) => o.owner === name);
    expect(owner(after, "world_state").facets).toEqual([
      ...owner(before, "world_state").facets,
      P5_S0_KIND_ID,
    ]);
    for (const o of before.policy.owner_policy.owners)
      if (o.owner !== "world_state") expect(owner(after, o.owner), o.owner).toEqual(o);
    const policyRest = (m: typeof after) => {
      const { owner_policy: _o, source_policy: _s, ...rest } = m.policy;
      void _o;
      void _s;
      return rest;
    };
    expect(policyRest(after)).toEqual(policyRest(before));
    type Fingerprint = { path: string; sha256: string };
    const fingerprints = (m: typeof after) =>
      new Map((m.policy.source_policy.files as Fingerprint[]).map((f) => [f.path, f.sha256]));
    const [was, now] = [fingerprints(before), fingerprints(after)];
    const touched = [...now.keys()].filter((p) => was.get(p) !== now.get(p)).sort();
    expect(touched).toEqual(
      P5_S0_PACKAGE_PATHS.filter(
        (p) => p.endsWith(".ts") && !p.endsWith("gm-wait-catalogue-current.ts"),
      ).sort(),
    );
    expect([...was.keys()].filter((p) => !now.has(p))).toEqual([]);
  });

  it("adds exactly the one governing rule and the one source citation the kind owns", () => {
    const ruleIds = (m: typeof after) =>
      new Set((m.rules as { rule_id: string }[]).map((r) => r.rule_id));
    const added = [...ruleIds(after)].filter((id) => !ruleIds(before).has(id));
    expect(added).toHaveLength(1);
    const sourcesAdded = (after.sources as { rule_ids?: string[] }[]).filter((s) =>
      (s.rule_ids ?? []).some((id) => added.includes(id)),
    );
    expect(sourcesAdded).toHaveLength(1);
    expect(after.sources).toHaveLength(before.sources.length + 1);
    expect(after.rules).toHaveLength(before.rules.length + 1);
  });
});

describe("P5 S0 registry: one dormant sealed kind of the existing owner, and no sunset grant", () => {
  it("registers exactly one kind, last, of the existing World-State owner under its own facet, create-only", () => {
    expect(
      WORLD_WORKSHOP_PICKUP_POSSESSION_FACT_KINDS.map((k) => [k.id, k.owner, k.facet, k.lifecycle]),
    ).toEqual([[P5_S0_KIND_ID, "world_state", P5_S0_KIND_ID, "SEALED"]]);
    // last as S0 registered it: the later S1 slice appends its own one dormant kind after it (tests/conformance/p5-s1-source.test.ts)
    expect(
      withoutForce1aKinds(
        withoutCivicP0Kinds(
          withoutP5S2Kind(
            withoutP5S1Kind(withoutForce2aKinds(withoutForce2bKinds(ALL_FACT_KINDS))),
          ),
        ),
      ).at(-1)?.id,
    ).toBe(P5_S0_KIND_ID);
    expect(ALL_FACT_KINDS.filter((k) => k.id === P5_S0_KIND_ID)).toHaveLength(1);
    expect(WORLD_WORKSHOP_PICKUP_POSSESSION_FACT_KINDS[0]!.rule).toBe(
      WORLD_WORKSHOP_PICKUP_POSSESSION_RULE,
    );
  });

  it("carries no sunset-policy row, so the bootstrap sunset guard withholds it (fail closed), exactly as an unreviewed kind", () => {
    expect(sunsetPolicyOf(P5_S0_KIND_ID)).toBeUndefined();
  });
});
