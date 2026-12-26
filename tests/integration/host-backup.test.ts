// HOST-1a: the backup and restore tool (issue #254, tests 1 to 8). A MECHANISM test on local folders: one game is set up through the
// scripted chat route and never changed again; every case backs it up, restores it elsewhere or damages a copy of it.
import {
  appendFileSync,
  cpSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { beforeAll, expect, it } from "vitest";
import { CanonicalCampaign, sha256Canonical } from "../../packages/engine/src/index.ts";
import { Refused, backup, main, restore } from "../../tools/campaign-backup.ts";
import { openOrdinary, template, type Slot } from "../support/chat-route.ts";
import { snapshot } from "../support/phone-startup.ts";
import { tempDir } from "../support/tmp.ts";

let game: Slot;
let good: string;

const source = () => ({
  campaignDir: game.campaignDir,
  operatorDir: game.operatorDir,
  campaignId: game.config.campaignId,
});

/** fresh, not yet existing places under one empty folder */
function places() {
  const root = tempDir("immortalis-host-backup-");
  const campaignDir = join(root, "campaign");
  const operatorDir = join(root, "operator");
  const into = { campaignDir, operatorDir, campaignId: game.config.campaignId };
  return { root, campaignDir, operatorDir, into, to: join(root, "backup") };
}

/** every folder (as "") and every file (as its SHA-256) below a folder */
function contents(root: string, at = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of readdirSync(join(root, at)).sort()) {
    const rel = at ? `${at}/${name}` : name;
    const path = join(root, rel);
    if (lstatSync(path).isDirectory()) Object.assign(out, { [`${rel}/`]: "" }, contents(root, rel));
    else out[rel] = createHash("sha256").update(readFileSync(path)).digest("hex");
  }
  return out;
}
const signIn = /^oauth-(ledger|spent)\//;
const carried = (dir: string) =>
  Object.fromEntries(Object.entries(contents(dir)).filter(([path]) => !signIn.test(path)));

async function headOf(campaignDir: string) {
  const campaign = await openOrdinary(campaignDir);
  try {
    return campaign.store.head();
  } finally {
    await campaign.close();
  }
}

/** a private copy of the game's two folders, for a case that damages them */
function copied() {
  const p = places();
  cpSync(game.campaignDir, p.campaignDir, { recursive: true });
  cpSync(game.operatorDir, p.operatorDir, { recursive: true });
  return p;
}

const isWhole = async (campaignDir: string, operatorDir: string) => {
  expect(contents(campaignDir)).toEqual(contents(game.campaignDir));
  expect(contents(operatorDir)).toEqual(carried(game.operatorDir));
};

beforeAll(async () => {
  game = await template("CHARACTER");
  good = places().to;
  await backup({ ...source(), to: good });
}, 120_000);

it("1: a backup then a restore gives the same files and the same campaign head", async () => {
  const p = places();
  await restore({ ...p.into, from: good });
  await isWhole(p.campaignDir, p.operatorDir);
  expect(readdirSync(p.root).sort()).toEqual(["campaign", "operator"]);
  expect(await headOf(p.campaignDir)).toEqual(await headOf(game.campaignDir));
});

it("2: backup changes no byte, mode or time of any source file", async () => {
  const before = [snapshot(game.campaignDir), snapshot(game.operatorDir)];
  await backup({ ...source(), to: places().to });
  expect([snapshot(game.campaignDir), snapshot(game.operatorDir)]).toEqual(before);
});

it("2: a package that could only be opened by changing it is refused and left as it was", async () => {
  // the same game as a not-yet-upgraded package: opening it the ordinary way would rewrite it
  const p = copied();
  const legacy = (name: string) => join(p.campaignDir, `legacy-${name}.v1.backup`);
  const manifest = JSON.parse(readFileSync(legacy("manifest"), "utf8")) as {
    head: { state_file: string };
  };
  renameSync(legacy("manifest"), join(p.campaignDir, "manifest.json"));
  renameSync(legacy("journal"), join(p.campaignDir, "journal.jsonl"));
  renameSync(legacy("state"), join(p.campaignDir, manifest.head.state_file));
  const before = contents(p.campaignDir);
  await expect(backup({ ...p.into, to: p.to })).rejects.toThrow(/upgrade or recovery/);
  expect(contents(p.campaignDir)).toEqual(before);
  expect(existsSync(p.to)).toBe(false);
});

it("3: refused when the campaign is open elsewhere or the backup folder is not empty", async () => {
  const p = places();
  const open = await openOrdinary(game.campaignDir);
  try {
    await expect(backup({ ...source(), to: p.to })).rejects.toThrow(/LOCKED/);
  } finally {
    await open.close();
  }
  expect(existsSync(p.to)).toBe(false);
  mkdirSync(p.to);
  writeFileSync(join(p.to, "already"), "here");
  await expect(backup({ ...source(), to: p.to })).rejects.toThrow(/not empty/);
  expect(readdirSync(p.to)).toEqual(["already"]);
  await expect(
    backup({ ...source(), campaignId: "campaign-other", to: places().to }),
  ).rejects.toThrow(/different campaign/);
  await expect(backup({ ...source(), to: join(game.operatorDir, "inside") })).rejects.toThrow(
    /separate/,
  );
});

it("3: refused for a link inside either source folder, or a record this tool cannot move", async () => {
  for (const side of ["campaignDir", "operatorDir"] as const)
    for (const link of [symlinkSync, linkSync]) {
      const p = copied();
      link(join(p.campaignDir, "manifest.json"), join(p[side], "linked"));
      await expect(backup({ ...p.into, to: p.to })).rejects.toThrow(/link or special file/);
      expect(existsSync(p.to)).toBe(false);
    }
  const p = copied();
  mkdirSync(join(`${p.campaignDir}.operator`, "strict-setup-selection"), { recursive: true });
  await expect(backup({ ...p.into, to: p.to })).rejects.toThrow(/strict setup record/);
});

/** rewrites a backup's manifest with a correct seal, as only someone editing it on purpose could */
function reseal(dir: string, edit: (body: Sealed) => void) {
  const path = join(dir, "backup.json");
  const body = JSON.parse(readFileSync(path, "utf8")) as Sealed;
  delete body.self_sha256;
  edit(body);
  writeFileSync(path, JSON.stringify({ ...body, self_sha256: sha256Canonical(body) }));
}
interface Sealed {
  self_sha256?: string;
  dirs: string[];
  head: { revision: number };
}

it("4: a damaged backup or another campaign's is refused with nothing written", async () => {
  const journal = (dir: string) => join(dir, "campaign", "journal.jsonl");
  const damage: Record<string, [(dir: string) => void, RegExp]> = {
    "a changed byte": [
      (dir) => {
        const bytes = readFileSync(journal(dir));
        bytes[10] = bytes[10]! ^ 1;
        writeFileSync(journal(dir), bytes);
      },
      /has changed/,
    ],
    "a longer file": [(dir) => appendFileSync(journal(dir), " "), /has changed/],
    "a missing file": [(dir) => rmSync(journal(dir)), /missing or extra/],
    "an extra file": [
      (dir) => writeFileSync(join(dir, "operator", "more"), ""),
      /missing or extra/,
    ],
    "an extra folder": [(dir) => mkdirSync(join(dir, "operator", "more")), /missing or extra/],
    "a linked file": [
      (dir) => symlinkSync(journal(good), join(dir, "campaign", "also")),
      /link or special file/,
    ],
    "a truncated manifest": [
      (dir) => truncateSync(join(dir, "backup.json"), 200),
      /incomplete or damaged/,
    ],
    "an altered manifest": [
      (dir) => {
        const path = join(dir, "backup.json");
        writeFileSync(path, readFileSync(path, "utf8").replace('"revision"', '"revisioN"'));
      },
      /incomplete or damaged/,
    ],
    "no manifest": [(dir) => rmSync(join(dir, "backup.json")), /backup\.json is missing/],
    "sign-in records": [
      (dir) => {
        mkdirSync(join(dir, "operator", "oauth-spent"));
        reseal(dir, (body) => body.dirs.push("operator/oauth-spent"));
      },
      /sign-in records/,
    ],
    "a campaign that is not at the named head": [
      (dir) => reseal(dir, (body) => (body.head.revision += 1)),
      /does not open at the backup's head/,
    ],
  };
  for (const [name, [harm, why]] of Object.entries(damage)) {
    const p = places();
    cpSync(good, p.to, { recursive: true });
    harm(p.to);
    await expect(restore({ ...p.into, from: p.to }), name).rejects.toThrow(why);
    expect(existsSync(p.campaignDir), name).toBe(false);
    expect(existsSync(p.operatorDir), name).toBe(false);
  }
  const p = places();
  const other = { ...p.into, campaignId: "campaign-other", from: good };
  await expect(restore(other)).rejects.toThrow(/different campaign/);
  expect(readdirSync(p.root)).toEqual([]);
}, 60_000);

it("5: never writes over or merges into an existing game, operator folder or locked campaign", async () => {
  const before = contents(game.campaignDir);
  const fresh = places();
  await expect(
    restore({ ...fresh.into, campaignDir: game.campaignDir, from: good }),
  ).rejects.toThrow(/campaign destination is not empty/);
  expect(contents(game.campaignDir)).toEqual(before);
  expect(existsSync(fresh.operatorDir)).toBe(false);

  const p = places();
  mkdirSync(p.operatorDir);
  writeFileSync(join(p.operatorDir, "mine"), "kept");
  await expect(restore({ ...p.into, from: good })).rejects.toThrow(
    /operator destination is not empty/,
  );
  expect(readdirSync(p.root)).toEqual(["operator"]);
  expect(readdirSync(p.operatorDir)).toEqual(["mine"]);

  const locked = copied();
  const open = await openOrdinary(locked.campaignDir);
  try {
    rmSync(locked.operatorDir, { recursive: true });
    await expect(restore({ ...locked.into, from: good })).rejects.toThrow(
      /campaign destination is not empty/,
    );
  } finally {
    await open.close();
  }
  const nested = places();
  await expect(
    restore({ ...nested.into, operatorDir: join(nested.campaignDir, "in"), from: good }),
  ).rejects.toThrow(/separate/);
});

/** stops a run just after its n-th change to disk */
const cutAfter = (n: number) => {
  let seen = 0;
  return () => {
    if (seen++ === n) throw new Error("cut here");
  };
};

it("6: a backup cut after any write is refused by restore until the manifest is in place", async () => {
  const steps: string[] = [];
  await backup({ ...source(), to: places().to }, (step) => steps.push(step));
  expect(steps.at(-1)).toMatch(/^rename .*backup\.json$/);
  for (const [i, step] of steps.entries()) {
    const p = places();
    await expect(backup({ ...source(), to: p.to }, cutAfter(i))).rejects.toThrow("cut here");
    const restored = restore({ ...p.into, from: p.to });
    if (i === steps.length - 1) await restored;
    else {
      await expect(restored, step).rejects.toThrow(Refused);
      expect(existsSync(p.campaignDir), step).toBe(false);
    }
  }
}, 300_000);

it("7: a restore cut after any write or rename opens no game, and running it again completes it", async () => {
  const steps: string[] = [];
  await restore({ ...places().into, from: good }, (step) => steps.push(step));
  expect(steps.at(-1)).toBe("campaign in place");
  for (const [i, step] of steps.entries()) {
    const p = places();
    const run = { ...p.into, from: good };
    await expect(restore(run, cutAfter(i))).rejects.toThrow("cut here");
    if (i === steps.length - 1) {
      // the last change is the one rename that puts the whole game in place: there is nothing left to complete
      await expect(restore(run)).rejects.toThrow(/not empty/);
    } else {
      expect((await CanonicalCampaign.open(p.campaignDir)).ok, step).toBe(false);
      // a process killed while it held the staged campaign's lock leaves that file behind
      for (const name of readdirSync(p.root))
        if (name.includes(".restoring-")) writeFileSync(join(p.root, name, "LOCK"), "{}");
      await restore(run);
    }
    await isWhole(p.campaignDir, p.operatorDir);
    expect(readdirSync(p.root).sort(), step).toEqual(["campaign", "operator"]);
  }
}, 300_000);

it("7: a cut restore is not completed over anything that is not this backup's own", async () => {
  const steps: string[] = [];
  await restore({ ...places().into, from: good }, (step) => steps.push(step));
  const p = places();
  const late = steps.length - 2;
  await expect(restore({ ...p.into, from: good }, cutAfter(late))).rejects.toThrow("cut here");
  const theirs = join(p.operatorDir, "theirs");
  writeFileSync(theirs, "not from the backup");
  await expect(restore({ ...p.into, from: good })).rejects.toThrow(
    /operator destination is not empty/,
  );
  expect(readFileSync(theirs, "utf8")).toBe("not from the backup");
  expect(existsSync(p.campaignDir)).toBe(false);
});

/** owner-only: every folder 0700, every file 0600 */
function ownerOnly(root: string) {
  expect(lstatSync(root).mode & 0o777, root).toBe(0o700);
  for (const name of readdirSync(root)) {
    const path = join(root, name);
    if (lstatSync(path).isDirectory()) ownerOnly(path);
    else expect(lstatSync(path).mode & 0o777, path).toBe(0o600);
  }
}

it("8: no sign-in record is copied, both results are owner-only and nothing secret is printed", async () => {
  const names = Object.keys(contents(game.operatorDir));
  expect(names.some((n) => n.startsWith("oauth-ledger/") && n.length > 13)).toBe(true);
  expect(names.some((n) => n.startsWith("oauth-spent/") && n.length > 12)).toBe(true);
  const secrets = names
    .filter((n) => /\.secret$|ledger\.key$|request-key/.test(n))
    .map((n) => readFileSync(join(game.operatorDir, n), "utf8").trim());
  expect(secrets.length).toBeGreaterThan(2);

  const p = places();
  const said: string[] = [];
  const run = (...args: string[]) => main(args, (line) => said.push(line));
  const who = ["--campaign-id", game.config.campaignId];
  const from = ["--campaign-dir", game.campaignDir, "--operator-dir", game.operatorDir];
  const into = ["--campaign-dir", p.campaignDir, "--operator-dir", p.operatorDir];
  expect(await run("backup", ...from, ...who, "--to", p.to)).toBe(0);
  expect(Object.keys(contents(p.to)).filter((n) => /oauth/.test(n))).toEqual([]);
  expect(await run("restore", "--from", p.to, ...into, ...who)).toBe(0);
  expect(said.join("\n")).toMatch(/change BOTH lane secrets/);
  ownerOnly(p.to);
  ownerOnly(p.campaignDir);
  ownerOnly(p.operatorDir);

  writeFileSync(join(p.to, "backup.json"), `{"format": ${secrets[0]}`);
  expect(await run("restore", "--from", p.to, ...into, ...who)).toBe(1);
  expect(said.at(-1)).toBe("refused: backup.json is incomplete or damaged");
  writeFileSync(join(p.root, "file"), "");
  expect(await run("backup", ...from, ...who, "--to", join(p.root, "file", "under"))).toBe(2);
  expect(said.at(-1)).toMatch(/^failed: ENOTDIR/);
  expect(await run("backup", ...from, ...who)).toBe(64);
  expect(await run("erase", ...from, ...who, "--to", p.to)).toBe(64);
  expect(await run("backup", "--force")).toBe(64);
  for (const secret of secrets) expect(said.join("\n").includes(secret)).toBe(false);
});
