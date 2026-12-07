import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { code } from "../support/f027.ts";

const conductor = "packages/operator/src/strict-setup-conductor.ts";
const prohibited =
  /\.commit\(|\.registerObject\(|\bTemporalCoordinator\b|continueRemainder|\bStageProviderRegistry\b|establishCanonicalTime|commitPcVoluntaryMovement|establishPcMovementRequest|commitMovement|\.dispatch\(|establishWorld|establishLocus|releasePlayerCharacter|bindPlayerCharacter|handoverExistingActor|coupleExistingActor|establishPcPhysicalLocusCustody|createFileCampaign|CANON_WRITE_AUTHORITY|OWNER_|FACET_|\bfactKind\b|receiveCapabilityBasis/;

function assertSetupAuthority(source: string) {
  expect(source.match(/\bCanonicalCampaign\.create\(/g)).toHaveLength(1);
  expect(source.match(/\.advance\(/g)).toHaveLength(2);
  expect(source.match(/\bsetup\.advance\(record\.setup_id\)/g)).toHaveLength(1);
  expect(
    source.match(
      /new MsInitialActorService\(\s*store,\s*runners\.actor,\s*policy,\s*beforeSend,?\s*\)\.advance\(\)/g,
    ),
  ).toHaveLength(1);
  expect(source).not.toMatch(prohibited);
}

const sources = (root: string): string[] =>
  readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const path = join(root, entry.name);
    return entry.isDirectory() ? sources(path) : entry.name.endsWith(".ts") ? [path] : [];
  });

describe("SET-1 S2 conductor authority and dormancy", () => {
  it("permits one bound create and two exact setup service advances", () => {
    assertSetupAuthority(code(conductor));
  });

  it("detects an extra advance and a Temporal coordinator", () => {
    const source = code(conductor);
    expect(() => assertSetupAuthority(`${source}\nsetup.advance(record.setup_id);`)).toThrow();
    expect(() => assertSetupAuthority(`${source}\nnew TemporalCoordinator(store);`)).toThrow();
  });

  it("has no application or ordinary CLI route to the conductor or continuity port", () => {
    for (const path of [
      ...sources("apps"),
      "packages/operator/src/cli.ts",
      "packages/operator/src/index.ts",
    ])
      expect(readFileSync(path, "utf8"), path).not.toMatch(
        /strict-setup-conductor|strict-setup-continuity|StrictSetupConductor/,
      );
  });
});
