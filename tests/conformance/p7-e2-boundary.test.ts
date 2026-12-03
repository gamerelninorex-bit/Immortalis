// F-014B P-7 E2 - the static boundary of the Workshop receipt witness: test-only, read-only, outside every shared surface. MECHANISM ONLY.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AST_ROOTS, REPO_ROOT } from "../../tools/gen-gm-wait-catalogue.ts";

const text = (rel: string): string => readFileSync(join(REPO_ROOT, rel), "utf8");
const dir = "tests/support/p7-section10";
const witness = `${dir}/workshop-receipt-witness.ts`;
const scenario = `${dir}/workshop-receipt-scenario.ts`;
const test = "tests/integration/p7-e2-workshop-receipt.test.ts";

describe("P7-E2 boundary: the receipt witness is read-only test support, never production code and never part of the E0 checker [mechanism only]", () => {
  it("the witness holds only the store's read methods and has no write, clock, randomness, filesystem or process access", () => {
    const source = text(witness);
    expect(source).toMatch(/import type \{ ReadOnlyStore \} from "\.\/native-observation\.ts";/);
    for (const token of [
      ".commit(",
      ".close(",
      ".listFacts",
      "listFacts(",
      "writeFile",
      "appendFile",
      "Date.now",
      "Math.random",
      "process.",
      "node:fs",
    ])
      expect(source.includes(token), token).toBe(false);
    expect(source).not.toMatch(/^let\s/m);
    expect(source).toMatch(/const ISSUED = new WeakMap</);
    expect([...source.matchAll(/ISSUED\.set\(/g)]).toHaveLength(1);
    expect(
      [...source.matchAll(/^export (?:async )?(?:function|const|class) (\w+)/gm)]
        .map((m) => m[1])
        .sort(),
    ).toEqual(["bindWorkshopReceiptEvidence", "verifyWorkshopReceipt"]);
  });

  it("the E0 checker and the E1 native verifier are untouched: neither imports the E2 modules, and the E2 witness never imports the checker", () => {
    for (const rel of [`${dir}/proof.ts`, `${dir}/evaluator.ts`, `${dir}/native-observation.ts`])
      expect(text(rel).includes("workshop-receipt"), rel).toBe(false);
    const imports = [...text(witness).matchAll(/from "([^"]+)";/g)].map((m) => m[1]!);
    for (const i of imports) {
      expect(i.includes("/proof.ts") || i.endsWith("evaluator.ts"), i).toBe(false);
      expect(/gm-wait-catalogue|gen-gm-wait-catalogue|production\/|\/commit\//.test(i), i).toBe(
        false,
      );
    }
  });

  it("every new E2 file lives under tests/ and outside every catalogue AST root, so no shared digest or path-lock moves", () => {
    for (const f of [witness, scenario, test, "tests/conformance/p7-e2-boundary.test.ts"]) {
      expect(f.startsWith("tests/"), f).toBe(true);
      expect(
        AST_ROOTS.some((r) => f.startsWith(`${r}/`)),
        f,
      ).toBe(false);
    }
  });
});
