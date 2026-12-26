/**
 * HOST-1a scope guard (issue #254): the exact path list from the base it is built on, nothing under apps/, packages/ or spec/, and
 * the order's production-line and test-file stops. No catalogue custody: this package edits no file the catalogue fingerprints.
 */
import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";
import {
  HOST_1A_BASE,
  HOST_1A_DOCUMENT_PATHS,
  HOST_1A_MERGE,
  HOST_1A_NEW_TEST_PATHS,
  HOST_1A_SOURCE_PATHS,
  HOST_1A_RETAINED_TEST_PATHS,
} from "../support/host-1a-scoped-deltas.ts";

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.fileMode=false", ...args], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);

it("HOST-1a owns exactly its declared paths and stays inside its stops", () => {
  // OFFICE-2a (#245) froze this package's path list and limits at its own merge into `main`
  const paths = git("diff", "--name-status", "--no-renames", HOST_1A_BASE, HOST_1A_MERGE);
  expect(paths.sort()).toEqual(
    [
      ...HOST_1A_RETAINED_TEST_PATHS.map((path) => `M\t${path}`),
      ...[...HOST_1A_SOURCE_PATHS, ...HOST_1A_DOCUMENT_PATHS, ...HOST_1A_NEW_TEST_PATHS].map(
        (path) => `A\t${path}`,
      ),
    ].sort(),
  );
  expect(paths.filter((row) => /^.\t(apps|packages|spec)\/|\tpackage\.json$/.test(row))).toEqual(
    [],
  );
  const lines = HOST_1A_SOURCE_PATHS.map(
    (path) =>
      execFileSync("git", ["show", `${HOST_1A_MERGE}:${path}`], { encoding: "utf8" }).split("\n")
        .length - 1,
  ).reduce((sum, n) => sum + n, 0);
  expect(lines).toBeLessThan(600);
  expect(HOST_1A_NEW_TEST_PATHS.length + HOST_1A_RETAINED_TEST_PATHS.length).toBeLessThanOrEqual(
    40,
  );
});
