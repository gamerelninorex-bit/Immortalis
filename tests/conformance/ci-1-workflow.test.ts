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
import { E_O1B_BASE } from "../support/e-o1b-scoped-deltas.ts";

interface Step {
  if?: unknown;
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
  // frozen at CI-1's successor base: E-O1b's own guard (e-o1b-scope.test.ts) polices the live tree from there
  const actual = git("diff", "--name-status", "--no-renames", CI_1_BASE, E_O1B_BASE);
  const expected = [
    ...[...CI_1_NON_TEST_PATHS, ...CI_1_RETAINED_TEST_PATHS].map((path) => `M\t${path}`),
    ...CI_1_NEW_TEST_PATHS.map((path) => `A\t${path}`),
  ];
  expect(actual.sort()).toEqual(expected.sort());
});

it("CI-1 runs every integration file once and requires all test jobs to succeed", () => {
  const workflow = parse(readFileSync(CI_1_WORKFLOW, "utf8")) as { jobs: Record<string, Job> };
  const { jobs } = workflow;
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
  const integrationFiles = (run = "") =>
    run.split(/\s+/).filter((token) => integrationFile.test(token));

  // Naming a file or a suite in a step is not running it: a step can be switched off, have its
  // failure swallowed, or be handed to a shell that runs nothing.
  expect(workflow, "No workflow default may change how steps run").not.toHaveProperty("defaults");
  for (const job of ["checks", "integration", "referee-startup", "ci"]) {
    expect(jobs[job], `No ${job} job default may change how steps run`).not.toHaveProperty(
      "defaults",
    );
  }
  expect(testStep, "The integration test step must use the default shell").not.toHaveProperty(
    "shell",
  );
  expect(resultCheck, "The ci result check must use the default shell").not.toHaveProperty("shell");
  for (const step of namedSteps) {
    expect(step, "A checks or referee-startup step must use the default shell").not.toHaveProperty(
      "shell",
    );
    if (step.if !== undefined) {
      expect(step.if, "A checks or referee-startup step may skip only on cancellation").toBe(
        "${{ !cancelled() }}",
      );
    }
    if (step.run?.includes("tests/integration/")) {
      expect(step.run.trim(), "A step naming integration files must only run them").toBe(
        ["pnpm exec vitest run", ...integrationFiles(step.run)].join(" "),
      );
    }
  }
  // Unit and security tests write durable stores, and a stalled CI disk took two of them past the 5 s default (run 51643170301).
  // Conformance tests read git history and many files, and some take over 4 s on an ordinary run.
  for (const [suite, limit] of [
    ["unit", " --testTimeout=30000"],
    ["contract", ""],
    ["conformance", " --testTimeout=30000"],
    ["security", " --testTimeout=30000"],
  ]) {
    expect(
      namedSteps.filter((step) => step.run?.trim() === `pnpm run test:${suite}${limit}`),
      `The ${suite} tests must run once, by their exact command`,
    ).toHaveLength(1);
  }

  const namedFiles = namedSteps.flatMap((step) => integrationFiles(step.run));
  expect(new Set(namedFiles).size, "Each named integration file must run only once").toBe(
    namedFiles.length,
  );
  expect(
    exclusions.sort(),
    "Group exclusions must equal the integration files run by name",
  ).toEqual(namedFiles.sort());
});
