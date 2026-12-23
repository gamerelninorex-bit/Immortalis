import { FORCE_1A_BASE } from "../support/force-1a-scoped-deltas.ts";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { parse } from "yaml";
import {
  CI_1_BASE,
  CI_1_NEW_TEST_PATHS,
  CI_1_NON_TEST_PATHS,
  CI_1_RETAINED_TEST_PATHS,
  CI_1_WORKFLOW,
} from "../support/ci-1-scoped-deltas.ts";

interface Step {
  run?: string;
  env?: Record<string, string>;
}

interface Job {
  name?: string;
  if?: string;
  needs?: string[];
  "continue-on-error"?: boolean;
  strategy?: { "fail-fast"?: boolean; matrix?: { shard?: number[] } };
  steps: Step[];
}

const dependencies = [
  ["checks", "CHECKS_RESULT"],
  ["integration", "INTEGRATION_RESULT"],
  ["referee-startup", "REFEREE_STARTUP_RESULT"],
] as const;
const integrationFile = /^tests\/integration\/[\w./-]+\.test\.ts$/;

it("CI-1 owns exactly its declared workflow, documentation and conformance paths", () => {
  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "core.fileMode=false", ...args], { encoding: "utf8" })
      .split("\n")
      .filter(Boolean);
  // CI-1's own change is the closed range that ends where the later FORCE-1a slice starts; tests/conformance/force-1a-scope.test.ts polices the rest live
  const actual = git("diff", "--name-status", "--no-renames", CI_1_BASE, FORCE_1A_BASE);
  const expected = [
    ...[...CI_1_NON_TEST_PATHS, ...CI_1_RETAINED_TEST_PATHS].map((path) => `M\t${path}`),
    ...CI_1_NEW_TEST_PATHS.map((path) => `A\t${path}`),
  ];
  expect(actual.sort()).toEqual(expected.sort());
});

it("CI-1 runs every integration file once and requires all test jobs to succeed", () => {
  const { jobs } = parse(readFileSync(CI_1_WORKFLOW, "utf8")) as { jobs: Record<string, Job> };
  const gate = jobs.ci!;
  const integration = jobs.integration!;
  expect(gate?.name, "The combined result must be named ci").toBe("ci");
  expect(gate.if, "The ci gate must run with if: always()").toBe("always()");
  for (const [job] of dependencies) {
    expect(gate.needs, `The ci gate must need ${job}`).toContain(job);
  }
  expect(gate.needs, "The ci gate must need exactly the three test jobs").toHaveLength(3);
  expect(gate.steps, "The ci gate must have one required result check").toHaveLength(1);
  const resultCheck = gate.steps[0]!;
  for (const [job, variable] of dependencies) {
    expect(resultCheck.env?.[variable], `The ci gate must read the ${job} result`).toBe(
      "${{ needs." + job + ".result }}",
    );
  }
  expect(resultCheck.run?.trim(), "The ci gate must require each result to equal success").toBe(
    dependencies.map(([, variable]) => `test "$${variable}" = success`).join(" && "),
  );
  expect(resultCheck, "The ci result check must run without a condition").not.toHaveProperty("if");
  expect(gate, "The ci gate must not continue after an error").not.toHaveProperty(
    "continue-on-error",
  );
  expect(resultCheck, "The ci result check must not continue after an error").not.toHaveProperty(
    "continue-on-error",
  );

  expect(integration, "The integration job must run without an if condition").not.toHaveProperty(
    "if",
  );
  expect(integration, "The integration job must not continue after an error").not.toHaveProperty(
    "continue-on-error",
  );
  expect(integration.strategy?.["fail-fast"], "All integration groups must finish").toBe(false);
  const matrix = integration.strategy?.matrix;
  const shards = matrix?.shard ?? [];
  expect(shards.length, "The integration matrix must have groups").toBeGreaterThan(0);
  expect(matrix, "The integration matrix must contain consecutive groups from 1 through N").toEqual(
    {
      shard: Array.from({ length: shards.length }, (_, index) => index + 1),
    },
  );

  const testSteps = integration.steps.filter((step) =>
    step.run?.startsWith("pnpm run test:integration "),
  );
  expect(testSteps, "The integration job must run one group command").toHaveLength(1);
  const testStep = testSteps[0]!;
  expect(testStep, "The integration test step must run without an if condition").not.toHaveProperty(
    "if",
  );
  expect(testStep, "The integration test step must not continue after an error").not.toHaveProperty(
    "continue-on-error",
  );
  const shardCommand = "pnpm run test:integration --shard=${{ matrix.shard }}/" + shards.length;
  const [command, ...exclusions] = testStep.run!.trim().split(/\s+--exclude\s+/);
  expect(command, "The shard denominator must match the integration matrix size").toBe(
    shardCommand,
  );
  for (const exclusion of exclusions) {
    expect(exclusion, "Each group exclusion must name one integration test file").toMatch(
      integrationFile,
    );
  }

  for (const job of ["checks", "referee-startup"]) {
    expect(jobs[job], `The ${job} job must not continue after an error`).not.toHaveProperty(
      "continue-on-error",
    );
  }

  const namedSteps = [...jobs.checks!.steps, ...jobs["referee-startup"]!.steps];
  for (const step of namedSteps) {
    expect(
      step,
      "A checks or referee-startup step must not continue after an error",
    ).not.toHaveProperty("continue-on-error");
  }
  const namedFiles = namedSteps.flatMap((step) =>
    (step.run ?? "").split(/\s+/).filter((token) => integrationFile.test(token)),
  );
  expect(new Set(namedFiles).size, "Each named integration file must run only once").toBe(
    namedFiles.length,
  );
  expect(
    exclusions.sort(),
    "Group exclusions must equal the integration files run by name",
  ).toEqual(namedFiles.sort());
});
