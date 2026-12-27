// H-07 scope pins the snapshot artifacts, receipt computation and the reviewed writer arbitration.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { AUDIT_FIX_2_BASE } from "../support/audit-fix-2-scoped-deltas.ts";
import { T_ACT2_R1_BASE } from "../support/t-act2-r1-scoped-deltas.ts";
const sha = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");
const source = (p: string) => readFileSync(p, "utf8");
// Not listed here, on purpose: every source file PR #94 changed after this suite's base (spec/f027/spec-lock.json, packages/engine/src/owners/registry.ts
// and the other files named in tests/support/historical-pin-inventory.ts). "Byte-identical to the base" is no longer true of them, so the base's
// values are kept there as history (with their commit) and today's only in tests/support/present-day-identities.ts, never in this map.
const unchanged = {
  "spec/f027/runtime-contract.md":
    "663f61f7da7e95bda4a2fa9191f9e001f45e7fabd48b8ff3d5fa8f6bef48fdec",
  "spec/f027/acceptance-register.yaml":
    "932405d3c1e9009bffe964002f54bf584d59665ffb45fcefb87902d719243e51",
  "spec/f027/open-gates.yaml": "cbfd4f8ced95951e967156e9f12b035e49d406aad1e274946f18ffd37af3f503",
  "packages/contracts/src/commit.ts":
    "a99df55a0c1efbe2ab366a0d3d55cea52496a0ed1e0cdf5974e37c5a8f20d2c8",
  // Restored R1 implementation pin at the authorized MS composition.
  "packages/engine/src/world/actor-presence.ts":
    "9f53460f72c03e5953ec2c80e49455bd59b910b0bb041ba38e54705878743ad5",
  "packages/engine/src/world/auditory-premises.ts":
    "4de3420c206f0522a7af3221912fccdf9e3189facff7ffe8a4dbf3c28fdac6e6",
};
it("the frozen snapshot artifacts, S1-P1 implementation and explicit MS-composed R1 implementation retain their regression identities", () => {
  for (const [file, hash] of Object.entries(unchanged)) expect(sha(source(file)), file).toBe(hash);
});
// T-ACT2-R1 successor treatment of the one file in the map above that the construction intentionally changes (the strict, optional custody
// policy and `temporal_custody` journal field): its predecessor identity is retained exactly at the base the construction was dispatched
// from, and its successor identity is pinned here.
const CAMPAIGN_PACKAGE = "packages/contracts/src/campaign-package.ts";
it("the campaign package contract keeps its predecessor identity at the R1 base and has exactly its R1 successor identity", () => {
  expect(
    sha(
      execFileSync("git", ["show", `${T_ACT2_R1_BASE}:${CAMPAIGN_PACKAGE}`], {
        maxBuffer: 1 << 26,
      }),
    ),
  ).toBe("3aba7a80634026009c1e3331f9d676b784452b0ee072d4aae2233425b4d1d265");
  expect(sha(source(CAMPAIGN_PACKAGE))).toBe(
    "9ce28bc78be6882ee73e8461990c74d4c697f4bcfa16bd25030fe9c312f98346",
  );
});
it("pins the H-01 lock arbiter before and after the AUDIT-FIX-2 repair", () => {
  const path = "packages/engine/src/persistence/file-package.ts";
  const arbiter = (s: string) =>
    s.slice(s.indexOf("const LOCK_NAME ="), s.indexOf("export async function openFileCampaign("));
  const before = execFileSync("git", ["show", `${AUDIT_FIX_2_BASE}:${path}`], { encoding: "utf8" });
  expect(sha(arbiter(before))).toBe(
    "4bce741a625e8b05e6e48c0764e940a2c2d7f81335c2f51488d06f51ef961bd2",
  );
  expect(sha(arbiter(source(path)))).toBe(
    "2a705749c486f25cc6cf2268cc929e8bad83f7b70cd40f9e043a1060754fda18",
  );
});
it("canonical full-state receipt computation remains byte-identical", () => {
  const s = source("packages/engine/src/commit/campaign-core.ts");
  expect(sha(s.slice(s.indexOf("  #compute(\n"), s.indexOf("  #validate(\n")))).toBe(
    "27b16bb068f5078ac130b88cbb9b295ffbe688670d8eed651ac1f7f9fc942e8a",
  );
});
