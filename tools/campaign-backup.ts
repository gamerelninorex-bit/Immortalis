// HOST-1a: back up a campaign with its operator folder, and restore the pair into empty folders (docs/backup-restore.md). Stop the
// service first. A backup is a folder holding campaign/, operator/ and backup.json, written LAST: without it the folder is no backup.
import { createHash } from "node:crypto";
import {
  chmod,
  lstat,
  mkdir,
  open,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
} from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { CanonicalCampaign, nodeFs, sha256Canonical, type FsOps } from "@immortalis/engine";
import { defaultOperatorDir } from "../packages/operator/src/session.ts";

const FORMAT = "immortalis-campaign-backup";
const MANIFEST = "backup.json";
const PART = ".restore-part";
/** sign-in grants and spent-token records: an older copy could bring a revoked or used token back */
const NOT_COPIED = ["oauth-ledger", "oauth-spent"];

/** a refusal in this tool's own words; only these messages are ever printed in full */
export class Refused extends Error {}
const refuse = (why: string): never => {
  throw new Refused(why);
};

export interface Where {
  readonly campaignDir: string;
  readonly operatorDir: string;
  readonly campaignId: string;
}
/** told after every change this tool makes on disk, so a test can stop a run exactly there */
export type Step = (done: string) => void;

interface FileEntry {
  readonly path: string;
  readonly size: number;
  readonly sha256: string;
}
interface Head {
  readonly revision: number;
  readonly state_sha256: string;
  readonly journal_entries: number;
  readonly journal_head_sha256: string;
}
export interface Manifest {
  readonly format: typeof FORMAT;
  readonly format_version: 1;
  readonly campaign_id: string;
  readonly head: Head;
  readonly dirs: readonly string[];
  readonly files: readonly FileEntry[];
  readonly self_sha256: string;
}

const sha256 = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex");
const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
  JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const isLock = (rel: string): boolean => rel === "LOCK" || rel.startsWith("LOCK.");

async function stat(path: string) {
  try {
    return await lstat(path);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

/** resolves links in whatever part of a path already exists, so an alias cannot hide that two folders overlap */
async function real(path: string): Promise<string> {
  const full = resolve(path);
  if (await stat(full)) return realpath(full);
  return join(await real(dirname(full)), basename(full));
}

async function apart(...paths: string[]): Promise<void> {
  const all = await Promise.all(paths.map(real));
  const overlap = all.some((a, i) =>
    all.some((b, j) => i !== j && (a === b || a.startsWith(b + sep))),
  );
  if (overlap) refuse("the folders named must be separate: none may be inside another");
}

async function directory(dir: string, what: string): Promise<void> {
  if (!(await stat(dir))?.isDirectory()) refuse(`${what} is not a folder: ${dir}`);
}

async function emptyOrAbsent(dir: string): Promise<boolean> {
  const s = await stat(dir);
  return !s || (s.isDirectory() && (await readdir(dir)).length === 0);
}

/** every folder and file below root, as "/"-separated relative paths; a link or special file refuses the whole run */
async function walk(root: string, skip: (rel: string) => boolean = () => false) {
  const tree = { dirs: [] as string[], files: [] as string[] };
  const visit = async (at: string): Promise<void> => {
    for (const name of (await readdir(join(root, at))).sort()) {
      const rel = at ? `${at}/${name}` : name;
      if (skip(rel)) continue;
      const s = await lstat(join(root, rel));
      if (s.isDirectory()) {
        tree.dirs.push(rel);
        await visit(rel);
      } else if (s.isFile() && s.nlink === 1) tree.files.push(rel);
      else refuse(`a link or special file is not allowed: ${join(root, rel)}`);
    }
  };
  await visit("");
  return tree;
}

async function syncDir(dir: string): Promise<void> {
  const handle = await open(dir, "r");
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

async function makeDir(dir: string, step: Step): Promise<void> {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await chmod(dir, 0o700);
  await syncDir(dirname(dir));
  step(`folder ${dir}`);
}

/** an owner-only file that appears complete or not at all */
async function writePrivate(path: string, bytes: Buffer, step: Step): Promise<void> {
  const part = `${path}${PART}`;
  const handle = await open(part, "w", 0o600);
  try {
    await handle.chmod(0o600);
    await handle.writeFile(bytes);
    await handle.sync();
  } finally {
    await handle.close();
  }
  step(`write ${part}`);
  await rename(part, path);
  await syncDir(dirname(path));
  step(`rename ${path}`);
}

/**
 * Opens a campaign (replaying and verifying it, under its writer lock) through a file layer that can write the lock and nothing else.
 * A package that could only be opened by changing it (an upgrade or a crash recovery) is refused, so no byte of it ever changes here.
 */
async function openUnchanged(dir: string): Promise<CanonicalCampaign> {
  let wanted = false;
  const never = async (): Promise<never> => {
    wanted = true;
    throw new Error("this open may not change the campaign");
  };
  const lockOnly = async (path: string): Promise<void> => {
    if (!isLock(basename(path))) await never();
  };
  const fs: FsOps = {
    ...nodeFs,
    mkdirp: never,
    writeFileDurable: never,
    appendDurable: never,
    truncate: never,
    remove: async (path) => {
      await lockOnly(path);
      await nodeFs.remove(path);
    },
    createExclusive: async (path, data) => {
      await lockOnly(path);
      await nodeFs.createExclusive(path, data);
    },
  };
  const needs =
    "the campaign needs an upgrade or recovery that would change it: run `operator status` on it once, then run this again (docs/backup-restore.md)";
  let opened;
  try {
    opened = await CanonicalCampaign.open(dir, { fs });
  } catch (e) {
    if (wanted) refuse(needs);
    throw e;
  }
  if (opened.ok) return opened.value;
  if (wanted) refuse(needs);
  // the lock's own message is a fixed sentence; any other failure may quote the package, so only its code is shown
  const why = opened.error.code === "LOCKED" ? `: ${opened.error.message}` : "";
  return refuse(
    `the campaign cannot be opened (${opened.error.code})${why}; stop the service first (docs/backup-restore.md)`,
  );
}

function headOf(campaign: CanonicalCampaign): Head {
  const h = campaign.store.head();
  return {
    revision: h.revision,
    state_sha256: h.state_sha256,
    journal_entries: h.journal_entries,
    journal_head_sha256: h.journal_head_sha256,
  };
}

export async function backup(
  p: Where & { readonly to: string },
  step: Step = () => undefined,
): Promise<Manifest> {
  await directory(p.campaignDir, "the campaign folder");
  await directory(p.operatorDir, "the operator folder");
  await apart(p.campaignDir, p.operatorDir, p.to);
  if (!(await emptyOrAbsent(p.to))) refuse("the backup folder exists and is not empty");
  // this one record sits beside the campaign and is tied to its path: a moved copy would silently lose it
  const beside = defaultOperatorDir(await real(p.campaignDir));
  if (await stat(join(beside, "strict-setup-selection")))
    refuse(
      "this campaign has a strict setup record tied to its folder, which this tool cannot move",
    );

  const campaign = await openUnchanged(p.campaignDir);
  try {
    if (campaign.store.head().campaign_id !== p.campaignId)
      refuse("the campaign folder holds a different campaign");
    // both folders are listed, and any link refused, before anything is written
    const sides = [
      ["campaign", p.campaignDir, await walk(p.campaignDir, isLock)],
      ["operator", p.operatorDir, await walk(p.operatorDir, (rel) => NOT_COPIED.includes(rel))],
    ] as const;
    const dirs: string[] = [];
    const files: FileEntry[] = [];
    await makeDir(p.to, step);
    for (const [side, from, tree] of sides) {
      for (const rel of ["", ...tree.dirs]) {
        const path = rel ? `${side}/${rel}` : side;
        await makeDir(join(p.to, path), step);
        dirs.push(path);
      }
      for (const rel of tree.files) {
        const bytes = await readFile(join(from, rel));
        await writePrivate(join(p.to, side, rel), bytes, step);
        files.push({ path: `${side}/${rel}`, size: bytes.length, sha256: sha256(bytes) });
      }
    }
    const body = {
      format: FORMAT,
      format_version: 1,
      campaign_id: p.campaignId,
      head: headOf(campaign),
      dirs,
      files,
    } as const;
    const manifest: Manifest = { ...body, self_sha256: sha256Canonical(body) };
    const text = `${JSON.stringify(manifest, null, 2)}\n`;
    await writePrivate(join(p.to, MANIFEST), Buffer.from(text), step);
    return manifest;
  } finally {
    await campaign.close();
  }
}

/** the whole backup is checked here, before restore writes anything anywhere */
async function readBackup(from: string, campaignId: string): Promise<Manifest> {
  await directory(from, "the backup");
  const tree = await walk(from);
  if (!tree.files.includes(MANIFEST)) refuse("not a complete backup: backup.json is missing");
  let m: Manifest | undefined;
  try {
    const parsed = JSON.parse(await readFile(join(from, MANIFEST), "utf8")) as Manifest;
    const { self_sha256, ...body } = parsed;
    if (
      body.format === FORMAT &&
      body.format_version === 1 &&
      sha256Canonical(body) === self_sha256
    )
      m = parsed;
  } catch {
    // unreadable or truncated: refused below, without quoting what it holds
  }
  if (!m) return refuse("backup.json is incomplete or damaged");
  if (m.campaign_id !== campaignId) refuse("the backup is of a different campaign");
  const listed = m.files.map((f) => f.path);
  if (!sameSet(tree.files, [...listed, MANIFEST]) || !sameSet(tree.dirs, m.dirs))
    refuse("the backup has a missing or extra file or folder");
  for (const f of m.files) {
    const bytes = await readFile(join(from, f.path));
    if (bytes.length !== f.size || sha256(bytes) !== f.sha256)
      refuse(`a file in the backup has changed: ${f.path}`);
  }
  if (NOT_COPIED.some((name) => m.dirs.includes(`operator/${name}`)))
    refuse("the backup holds sign-in records, which this tool never copies");
  return m;
}

/** true when everything in the operator folder is this backup's own, as a cut restore leaves it */
async function partOf(dir: string, m: Manifest): Promise<boolean> {
  const tree = await walk(dir);
  if (tree.dirs.some((rel) => !m.dirs.includes(`operator/${rel}`))) return false;
  for (const rel of tree.files) {
    const whole = m.files.find((f) => f.path === `operator/${rel}`);
    if (whole) {
      if (sha256(await readFile(join(dir, rel))) !== whole.sha256) return false;
    } else if (!m.files.some((f) => `${f.path}${PART}` === `operator/${rel}`)) return false;
  }
  return true;
}

/** copies one side of a backup ("campaign" or "operator") into a folder */
async function place(m: Manifest, from: string, side: string, into: string, step: Step) {
  const under = (path: string) => join(into, path.slice(side.length + 1));
  await makeDir(into, step);
  for (const dir of m.dirs) if (dir.startsWith(`${side}/`)) await makeDir(under(dir), step);
  for (const f of m.files)
    if (f.path.startsWith(`${side}/`))
      await writePrivate(under(f.path), await readFile(join(from, f.path)), step);
}

export async function restore(
  p: Where & { readonly from: string },
  step: Step = () => undefined,
): Promise<Manifest> {
  const m = await readBackup(p.from, p.campaignId);
  const campaignDir = resolve(p.campaignDir);
  const operatorDir = resolve(p.operatorDir);
  await apart(p.from, campaignDir, operatorDir);
  // The campaign is built beside its destination and moved into place LAST, in one rename. That folder, named after the backup, is
  // also what says a non-empty operator destination is a cut restore of THIS backup and not someone's game.
  const staging = `${campaignDir}.restoring-${m.self_sha256.slice(0, 16)}`;
  const resuming = (await stat(staging))?.isDirectory() === true;
  if (!(await emptyOrAbsent(campaignDir))) refuse("the campaign destination is not empty");
  if (!(await emptyOrAbsent(operatorDir)) && !(resuming && (await partOf(operatorDir, m))))
    refuse("the operator destination is not empty");

  if (resuming)
    for (const name of await readdir(staging))
      await rm(join(staging, name), { recursive: true, force: true });
  await place(m, p.from, "campaign", staging, step);
  const staged = await openUnchanged(staging);
  try {
    const head = staged.store.head();
    if (
      head.campaign_id !== m.campaign_id ||
      sha256Canonical(headOf(staged)) !== sha256Canonical(m.head)
    )
      refuse("the restored campaign does not open at the backup's head");
  } finally {
    await staged.close();
  }
  await place(m, p.from, "operator", operatorDir, step);
  await rename(staging, campaignDir);
  await syncDir(dirname(campaignDir));
  step("campaign in place");
  return m;
}

const USAGE = `usage (stop the service first):
  campaign-backup.ts backup  --campaign-dir <dir> --operator-dir <dir> --campaign-id <id> --to <new folder>
  campaign-backup.ts restore --from <backup> --campaign-dir <dir> --operator-dir <dir> --campaign-id <id>`;

export async function main(
  argv: string[],
  out: (line: string) => void = (line) => process.stdout.write(`${line}\n`),
): Promise<number> {
  const string = { type: "string" } as const;
  const options = {
    "campaign-dir": string,
    "operator-dir": string,
    "campaign-id": string,
    to: string,
    from: string,
  };
  let parsed;
  try {
    parsed = parseArgs({ args: argv, allowPositionals: true, options });
  } catch {
    out(USAGE);
    return 64;
  }
  const v = parsed.values;
  const [action, extra] = parsed.positionals;
  const folder = action === "backup" ? v.to : action === "restore" ? v.from : undefined;
  const campaignDir = v["campaign-dir"];
  const operatorDir = v["operator-dir"];
  const campaignId = v["campaign-id"];
  const stray = action === "backup" ? v.from : v.to;
  if (extra || stray || !folder || !campaignDir || !operatorDir || !campaignId) {
    out(USAGE);
    return 64;
  }
  const where = { campaignDir, operatorDir, campaignId };
  try {
    const m =
      action === "backup"
        ? await backup({ ...where, to: folder })
        : await restore({ ...where, from: folder });
    out(
      `${action} complete: campaign ${m.campaign_id}, revision ${m.head.revision}, ${m.files.length} files`,
    );
    if (action === "restore")
      out("Before starting the service, change BOTH lane secrets (docs/backup-restore.md).");
    return 0;
  } catch (e) {
    // another error's own text is never printed: a parser or library message can quote what a file holds
    if (e instanceof Refused) {
      out(`refused: ${e.message}`);
      return 1;
    }
    const f = e as NodeJS.ErrnoException;
    out(`failed: ${f.code ?? "unexpected error"}${f.path ? ` at ${f.path}` : ""}`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exitCode = await main(process.argv.slice(2));
