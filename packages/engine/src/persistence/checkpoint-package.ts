import { civicCheckpointNeedsReplay } from "../initial-setup/civic-source.ts";
import { relayCheckpointNeedsReplay } from "../initial-setup/relay-receipt.ts";
import type { ObservationWitness } from "../pc-collection/observation-publication.ts";
/** H-07 S1 internal format v2. The manifest rename remains the sole commit point.
 * Checkpoints/indexes are derived verified evidence, never independent canonical owners.
 * Dormant prefix corruption is detected on lookup or explicit strict audit, not every ordinary open.
 */
import { createHash } from "node:crypto";
import { join } from "node:path";
import { z } from "zod";
import {
  BUILD_SPEC_IDENTITY,
  GenesisSchema,
  TEMPORAL_STATE_KEY,
  JournalEntrySchema,
  ManifestSchema,
  StateFileSchema,
  Sha256,
  canonicalJson,
  fail,
  isReservedGipWorkshopPickupReleaseWrite,
  isReservedPopulationWorkshopPickupOccupancyWrite,
  isReservedWorldWorkshopPickupPossessionWrite,
  ok,
  type CommitGroup,
  type CommitReceipt,
  type Manifest,
  type JournalEntry,
  type Result,
} from "@immortalis/contracts";
import {
  CampaignCore,
  type AddressedCommit,
  emptyState,
  stateFromFile,
  stateSha256,
  stateToFile,
  entryHash,
} from "../commit/campaign-core.ts";
import type { CoreFreshIntervalEvidence, CoreRecoveryEvidence } from "../core-evidence.ts";
import { issueVerifiedCheckpointSeed } from "../commit/verified-seed.ts";
import { sha256Canonical } from "../hash.ts";
import { custodyVerifierId, type CustodyRecord } from "../temporal/effect-custody.ts";
import {
  emptyHealthProjection,
  healthProjectionOf,
  healthSeedDigest,
  isReservedHealthWrite,
} from "../temporal/health-guard.ts";
import {
  gmWaitAdmissionInstalled,
  gmWaitCheckpointNeedsStrictReplay,
  gmWaitIsCustodyGroup,
} from "../gm-wait-custody.ts";
import { COMPATIBLE_RUNTIME_CONTRACT_SHA256S } from "../compat.ts";
import { ENGINE_PACKAGE, ENGINE_VERSION } from "../version.ts";
import {
  FILE_PACKAGE_DESCRIPTOR,
  type FileCampaignOptions,
  type FileCampaignStore,
  type OpenErrorCode,
} from "./file-package.ts";
import type { FsOps } from "./fs-ops.ts";
import type { CampaignHead, CommitOutcome, StoreCommitErrorCode } from "./store.ts";
import {
  HistoryIndex,
  RefSchema,
  LocationSchema,
  type IndexRef,
  type Location,
} from "./history-index.ts";

export const CHECKPOINT_INTERVAL = 128;
// The existing reader of this exact opened store; no caller flag or persistent trust summary.
const openHistoryReaders = new WeakMap<FileCampaignStore, HistoryIndex>();
/** Internal bounded owner-verification optimization. Journal entries are still read and authenticated on every lookup. */
export function withCheckpointHistoryReadCache<T>(store: FileCampaignStore, verify: () => T): T {
  const reader = openHistoryReaders.get(store);
  return reader ? reader.withVerifiedReadCache(verify) : verify();
}
const integer = z.number().int().nonnegative();
const CheckpointSchema = z.strictObject({
  revision: integer,
  state_sha256: Sha256,
  journal_entries: integer,
  journal_bytes: integer,
  journal_head_sha256: Sha256,
  index: RefSchema.nullable(),
  last_entry: LocationSchema.nullable(),
  verification_policy: z.string().nullable(),
  health_guard_seed: Sha256.optional(),
});
const HeadSchema = ManifestSchema.shape.head.extend({ checkpoint: CheckpointSchema });
export const CheckpointManifestSchema = ManifestSchema.omit({
  format_version: true,
  head: true,
}).extend({
  format_version: z.literal(2),
  genesis_format_version: z.literal(1),
  head: HeadSchema,
});
type V2Manifest = z.infer<typeof CheckpointManifestSchema>;
interface Lock {
  check(): Promise<"owned" | "lost" | "unverified">;
  release(): Promise<void>;
}
const stateName = (revision: number) => `state.${String(revision).padStart(10, "0")}.json`;
const seal = <T extends object>(m: T) => ({ ...m, self_sha256: sha256Canonical(m) });
/** The effective checkpoint verifier: the admission's, plus the T-ACT2-R1 segment for a custody-policy package only. */
const policy = (o: FileCampaignOptions, m: { readonly custody_policy?: unknown }) =>
  custodyVerifierId(
    o.admission
      ? (o.admission.checkpointVerifierId ?? o.admission.historyVerificationId ?? null)
      : "structural-v1",
    m.custody_policy !== undefined,
  );
const coreOf = (
  m: Manifest | V2Manifest,
  o: FileCampaignOptions,
  state = emptyState(m.campaign_id),
  hash = m.genesis_sha256,
  history?: ConstructorParameters<typeof CampaignCore>[0]["history"],
  verifiedSeed?: ConstructorParameters<typeof CampaignCore>[0]["verifiedSeed"],
) =>
  new CampaignCore({
    campaignId: m.campaign_id,
    specLockSha256: (o.specIdentity ?? BUILD_SPEC_IDENTITY).spec_lock_sha256,
    owners: o.owners ?? new Map(),
    ...(o.admission ? { admission: o.admission } : {}),
    ...(m.custody_policy !== undefined ? { custodyPolicy: true } : {}),
    state,
    headSha256: hash,
    ...(history ? { history } : {}),
    ...(verifiedSeed ? { verifiedSeed } : {}),
  });
const locationOf = (
  entry: JournalEntry,
  offset: number,
  length: number,
  checked: boolean,
): Location => ({
  offset,
  length,
  sha256: entry.entry_sha256,
  checked,
  revision: entry.revision,
});
const additionsOf = (
  entries: readonly { entry: JournalEntry; location: Location }[],
): [string, Location][] =>
  entries.flatMap(({ entry, location }) => [
    [`i:${entry.group.intent_id}`, location] as [string, Location],
    [`g:${entry.group.group_id}`, location] as [string, Location],
  ]);
function parseLines(bytes: Buffer, expected: number): { entry: JournalEntry; length: number }[] {
  const text = bytes.toString("utf8");
  if (Buffer.byteLength(text) !== bytes.length || (text.length && !text.endsWith("\n")))
    throw new Error("invalid journal boundary/UTF-8");
  const lines = text ? text.slice(0, -1).split("\n") : [];
  if (lines.length !== expected) throw new Error("journal count mismatch");
  return lines.map((line) => ({
    entry: JournalEntrySchema.parse(JSON.parse(line)),
    length: Buffer.byteLength(line) + 1,
  }));
}

/**
 * Pre-publication proof that a policy-transition successor describes exactly the strict replay that earned it. It reads only
 * durable files and re-runs no owner rule and recomputes no state (the replay already did, once):
 *  - the committed journal bytes must be byte-identical (SHA-256) to the bytes the strict replay judged;
 *  - for EVERY historical intent and group the hash-directed `lookup` of the successor index must reach exactly the location the
 *    replay derived (so a misrouted branch, a missing identity or a duplicate standing in for one is refused, not merely counted);
 *  - and the tree must hold nothing else: each enumerated leaf is a distinct expected key, and there are exactly as many leaves as
 *    expected keys.
 * Each node is hash-verified as it is read; the verifying reader memoizes the nodes it has verified, so every node is read once.
 */
async function proveSuccessor(
  dir: string,
  fs: FsOps,
  index: HistoryIndex,
  successor: V2Manifest,
  verified: readonly { entry: JournalEntry; location: Location }[],
  strictBytesSha256: string,
): Promise<void> {
  const head = successor.head;
  const journal = await fs.readRange(join(dir, "journal.jsonl"), 0, head.journal_bytes);
  if (createHash("sha256").update(journal).digest("hex") !== strictBytesSha256)
    throw new Error("committed journal changed after strict replay");
  const expected = new Map<string, string>();
  for (const { entry, location } of verified)
    for (const key of [`i:${entry.group.intent_id}`, `g:${entry.group.group_id}`]) {
      if (expected.has(key)) throw new Error("duplicate historical identity in the strict replay");
      expected.set(key, canonicalJson(location));
    }
  if (expected.size !== 2 * head.journal_entries)
    throw new Error("strict replay does not cover every historical identity");
  const root = head.checkpoint.index;
  const reader = new HistoryIndex(dir, fs, index.generation, true);
  for (const [key, location] of expected)
    if (canonicalJson(reader.lookup(root, key)) !== location)
      throw new Error("successor index does not reach a historical identity by its key path");
  const leaves = new Set<string>();
  for (const [key] of reader.entries(root)) {
    if (!expected.has(key)) throw new Error("successor index holds an unexpected identity");
    if (leaves.has(key)) throw new Error("successor index holds a duplicate identity");
    leaves.add(key);
  }
  if (leaves.size !== expected.size) throw new Error("successor index is incomplete");
}

/**
 * Best-effort removal of the checkpoint snapshot a just-published transition superseded, under the R-01 cleanup conditions: held
 * writer authority, the published successor still the authoritative manifest, and the candidate bytes still the very bytes this load
 * verified against the old checkpoint. Any doubt, or any failure, removes nothing and leaves the proved R-01 reconciliation to the
 * next open.
 */
async function removeSuperseded(
  dir: string,
  fs: FsOps,
  lock: Lock,
  published: V2Manifest,
  name: string,
  verifiedSha256: string,
): Promise<void> {
  try {
    if ((await lock.check()) !== "owned") return;
    const onDisk = JSON.parse((await fs.readFile(join(dir, "manifest.json"))).toString("utf8"));
    if (canonicalJson(onDisk) !== canonicalJson(published)) return;
    const bytes = await fs.readFile(join(dir, name));
    if (createHash("sha256").update(bytes).digest("hex") !== verifiedSha256) return;
    await fs.remove(join(dir, name));
  } catch {
    // the commit path's cleanup is equally best effort; an unremoved snapshot is proved and removed by the next open
  }
}

/** R-01: exceptional recovery only. A filename alone never earns clearance for a player read.
 * Re-derive each extra snapshot from the original journal and compare the full canonical digest.
 * An aborted next checkpoint may be proved by one uncommitted entry, but is NEVER adopted: the
 * live core/manifest and journal tail remain untouched until the caller retries its original intent.
 */
async function reconcileCheckpointStates(
  dir: string,
  fs: FsOps,
  lock: Lock,
  options: FileCampaignOptions,
  m: V2Manifest,
  store: FileCampaignStore,
  size: number,
  residue: string[],
): Promise<Result<string[], OpenErrorCode>> {
  const candidates = residue.filter((name) => /^state\.[0-9]{10}\.json$/.test(name));
  if (!candidates.length) return ok(residue);
  const authoritative = async () =>
    canonicalJson(JSON.parse((await fs.readFile(join(dir, "manifest.json"))).toString("utf8"))) ===
    canonicalJson(m);
  if (!(await authoritative()))
    return fail("INTEGRITY_MANIFEST", "checkpoint recovery manifest is no longer authoritative");
  if ((await lock.check()) !== "owned")
    return fail("LOCKED", "checkpoint recovery lost writer authority");
  const snapshots = new Map<number, { name: string; bytes: Buffer; digest: string }>();
  for (const name of candidates) {
    try {
      const bytes = await fs.readFile(join(dir, name));
      const file = StateFileSchema.parse(JSON.parse(bytes.toString("utf8")));
      const parsed = stateFromFile(file);
      if (
        !parsed.ok ||
        file.campaign_id !== m.campaign_id ||
        name !== stateName(file.revision) ||
        (file.revision > m.head.revision &&
          (file.revision !== m.head.revision + 1 ||
            file.revision - m.head.checkpoint.revision !== CHECKPOINT_INTERVAL))
      )
        return ok(residue);
      snapshots.set(file.revision, { name, bytes, digest: stateSha256(parsed.value) });
    } catch {
      // Unknown/corrupt extras keep their refusal-producing residue status, byte-for-byte.
      return ok(residue);
    }
  }
  const proof = coreOf(m, options);
  if (snapshots.has(0) && snapshots.get(0)!.digest !== stateSha256(proof.state)) return ok(residue);
  const journal = await fs.readRange(join(dir, "journal.jsonl"), 0, m.head.journal_bytes);
  for (const { entry } of parseLines(journal, m.head.journal_entries)) {
    const replayed = proof.replay(entry);
    if (!replayed.ok) return replayed;
    if (
      snapshots.has(entry.revision) &&
      snapshots.get(entry.revision)!.digest !== stateSha256(proof.state)
    )
      return ok(residue);
  }
  if (
    proof.headSha256 !== m.head.journal_head_sha256 ||
    proof.state.revision !== m.head.revision ||
    stateSha256(proof.state) !== m.head.state_sha256
  )
    return fail("INTEGRITY_STATE", "checkpoint recovery disagrees with authoritative head");
  const owners = options.beforeMigrationCheck?.(store);
  if (owners && !owners.ok) return owners;
  if (snapshots.has(m.head.revision + 1)) {
    try {
      const bytes = await fs.readRange(
        join(dir, "journal.jsonl"),
        m.head.journal_bytes,
        size - m.head.journal_bytes,
      );
      const entry = parseLines(bytes, 1)[0]!.entry;
      // Only this isolated proof sees the uncommitted transition. No accept/publication occurs.
      const replayed = proof.replay(entry);
      if (!replayed.ok || stateSha256(proof.state) !== snapshots.get(entry.revision)?.digest)
        return ok(residue);
    } catch {
      return ok(residue);
    }
  }
  for (const { name, bytes } of snapshots.values()) {
    if ((await lock.check()) !== "owned")
      return fail("LOCKED", "checkpoint recovery lost writer authority");
    if (!(await authoritative()) || !(await fs.readFile(join(dir, name))).equals(bytes))
      return fail("INTEGRITY_STATE", "checkpoint recovery evidence changed before cleanup");
    await fs.remove(join(dir, name));
  }
  return ok(residue.filter((name) => !candidates.includes(name)));
}

/** Called only after the original strict v1 loader verified the complete legacy save. */
export async function migrateLegacy(
  dir: string,
  fs: FsOps,
  lock: Lock,
  legacy: FileCampaignStore,
  options: FileCampaignOptions,
): Promise<Result<FileCampaignStore, OpenErrorCode>> {
  try {
    const ownersVerified = options.beforeMigrationCheck?.(legacy);
    if (ownersVerified && !ownersVerified.ok) return ownersVerified;
    const manifestBytes = await fs.readFile(join(dir, "manifest.json"));
    const m = ManifestSchema.parse(JSON.parse(manifestBytes.toString("utf8")));
    const journal = await fs.readFile(join(dir, "journal.jsonl"));
    const stateBytes = await fs.readFile(join(dir, m.head.state_file));
    // These exact bytes are inert: no backup has a live manifest.json or a separately writable save.
    for (const [name, bytes] of [
      ["manifest", manifestBytes],
      ["state", stateBytes],
      ["journal", journal],
    ] as const)
      await fs.writeFileDurable(join(dir, `legacy-${name}.v1.backup`), bytes);
    await fs.mkdirp(join(dir, "history"));
    const index = new HistoryIndex(dir, fs, sha256Canonical(policy(options, m)));
    let root: IndexRef | null = null;
    let offset = 0;
    let lastEntry: Location | null = null;
    let batch: { entry: JournalEntry; location: Location }[] = [];
    for (const { entry, length } of parseLines(
      journal.subarray(0, m.head.journal_bytes),
      m.head.journal_entries,
    )) {
      batch.push({
        entry,
        location: locationOf(
          entry,
          offset,
          length,
          legacy.ruleCheckedGroupIds?.().has(entry.group.group_id) ?? false,
        ),
      });
      lastEntry = batch[batch.length - 1]!.location;
      offset += length;
      if (batch.length === CHECKPOINT_INTERVAL || entry.revision === m.head.revision) {
        root = await index.extend(root, additionsOf(batch), entry.revision);
        batch = [];
      }
    }
    const { self_sha256: oldSeal, format_version: oldVersion, ...base } = m;
    void oldSeal;
    void oldVersion;
    const successorStateFile = stateName(m.head.revision);
    const state = legacy.canonicalState?.();
    const pending = state && healthProjectionOf(state);
    if (!pending) throw new Error("legacy replay did not establish the condition guard prefix");
    if (successorStateFile !== m.head.state_file)
      await fs.writeFileDurable(join(dir, successorStateFile), stateBytes);
    const next = seal({
      ...base,
      format_version: 2 as const,
      genesis_format_version: 1 as const,
      head: {
        ...m.head,
        state_file: successorStateFile,
        checkpoint: {
          revision: m.head.revision,
          state_sha256: m.head.state_sha256,
          journal_entries: m.head.journal_entries,
          journal_bytes: m.head.journal_bytes,
          journal_head_sha256: m.head.journal_head_sha256,
          index: root,
          last_entry: lastEntry,
          verification_policy: policy(options, m),
          health_guard_seed: healthSeedDigest(
            m.campaign_id,
            m.head.revision,
            m.head.journal_head_sha256,
            policy(options, m),
            pending,
          ),
        },
      },
    });
    // Independently replay the successor and check every old identity/index BEFORE activation.
    const verified = await loadCheckpoint(
      dir,
      fs,
      lock,
      {
        ...options,
        audit: true,
        compatibleRuntimeContracts: [m.compatibility.runtime_contract_sha256],
      },
      next,
      true,
    );
    if (!verified.ok) return verified;
    if (
      canonicalJson(verified.value.listFacts()) !== canonicalJson(legacy.listFacts()) ||
      canonicalJson(verified.value.head()) !== canonicalJson(legacy.head())
    )
      return fail("REPLAY_MISMATCH", "successor does not preserve legacy state/head");
    if ((await lock.check()) !== "owned")
      return fail("LOCKED", "writer authority lost during migration");
    await fs.writeFileDurable(join(dir, "manifest.json"), `${canonicalJson(next)}\n`);
    return verified.value.residue.other_files.some((name) => /^state\.[0-9]{10}\.json$/.test(name))
      ? loadCheckpoint(dir, fs, lock, options, next)
      : verified;
  } catch (e) {
    return fail("REPLAY_MISMATCH", "legacy conversion did not complete; reconcile by reopening", {
      cause: String(e),
    });
  }
}

export async function loadCheckpoint(
  dir: string,
  fs: FsOps,
  lock: Lock,
  options: FileCampaignOptions,
  input: unknown,
  preparing = false,
): Promise<Result<FileCampaignStore, OpenErrorCode>> {
  const parsed = CheckpointManifestSchema.safeParse(input);
  if (!parsed.success)
    return fail("SCHEMA_INVALID", "invalid v2 manifest", {
      issues: parsed.error.issues.slice(0, 5),
    });
  let m = parsed.data;
  // What the caller asked for. An untrusted/changed policy forces ONE strict replay below, but that is not the caller's audit
  // request: the verified successor is reopened with the caller's own options, as any later ordinary open would be.
  const requested = options;
  const verifier = policy(options, m);
  const previous = m.head.checkpoint;
  const seedingHealthGuard = previous.health_guard_seed === undefined;
  const transition =
    verifier !== null && (verifier !== previous.verification_policy || seedingHealthGuard);
  const emptySeedMatches =
    previous.health_guard_seed ===
    healthSeedDigest(
      m.campaign_id,
      previous.revision,
      previous.journal_head_sha256,
      verifier,
      emptyHealthProjection,
    );
  if (verifier === null || transition || !emptySeedMatches) options = { ...options, audit: true };
  const { self_sha256, ...unsealed } = m;
  if (sha256Canonical(unsealed) !== self_sha256)
    return fail("INTEGRITY_MANIFEST", "v2 manifest hash mismatch");
  const genesis = GenesisSchema.parse({
    format: m.format,
    format_version: m.genesis_format_version,
    campaign_id: m.campaign_id,
    spec_identity: m.spec_identity,
    compatibility: m.compatibility,
    created_with: m.created_with,
    ...(m.custody_policy !== undefined ? { custody_policy: m.custody_policy } : {}),
  });
  if (sha256Canonical(genesis) !== m.genesis_sha256)
    return fail("INTEGRITY_MANIFEST", "v2 genesis mismatch");
  if (
    !(options.compatibleRuntimeContracts ?? COMPATIBLE_RUNTIME_CONTRACT_SHA256S).includes(
      m.compatibility.runtime_contract_sha256,
    )
  )
    return fail("RUNTIME_CONTRACT_INCOMPATIBLE", "runtime contract incompatible");
  const h = m.head,
    cp = h.checkpoint;
  if (
    h.revision !== h.journal_entries ||
    cp.revision !== cp.journal_entries ||
    cp.revision > h.revision ||
    h.revision - cp.revision >= CHECKPOINT_INTERVAL ||
    cp.journal_bytes > h.journal_bytes ||
    h.state_file !== stateName(cp.revision)
  )
    return fail("INTEGRITY_MANIFEST", "invalid checkpoint/tail boundary");
  const size = await fs.fileSize(join(dir, "journal.jsonl"));
  if (size === null) return fail("MISSING_JOURNAL", "missing journal");
  if (size < h.journal_bytes) return fail("JOURNAL_TRUNCATED", "committed journal is truncated");
  if ((await fs.fileSize(join(dir, h.state_file))) === null)
    return fail("MISSING_STATE", "checkpoint state missing");
  let state;
  let snapshotSha256 = "";
  try {
    const snapshot = await fs.readFile(join(dir, h.state_file));
    if (transition) snapshotSha256 = createHash("sha256").update(snapshot).digest("hex");
    const raw: unknown = JSON.parse(snapshot.toString("utf8"));
    const file = StateFileSchema.safeParse(raw);
    if (!file.success) return fail("SCHEMA_INVALID", "checkpoint state schema mismatch");
    const from = stateFromFile(file.data);
    if (!from.ok) return fail("INTEGRITY_STATE", from.error.message);
    state = from.value;
  } catch (e) {
    return fail("MALFORMED", "checkpoint is not readable JSON", { cause: String(e) });
  }
  if (
    state.campaign_id !== m.campaign_id ||
    state.revision !== cp.revision ||
    stateSha256(state) !== cp.state_sha256
  )
    return fail("INTEGRITY_STATE", "checkpoint state digest mismatch");
  if (!options.audit && relayCheckpointNeedsReplay(state, options.admission))
    options = { ...options, audit: true };
  if (!options.audit && civicCheckpointNeedsReplay(state, options.admission))
    options = { ...options, audit: true };
  if (!options.audit && [...state.facts.values()].some(isReservedHealthWrite))
    options = { ...options, audit: true };
  // P5 S0: no writer of the dormant possession surface exists, so a checkpoint state that holds any fact on it is never trusted warm:
  // one strict replay from genesis judges every entry at its actual prestate, where the commit core refuses the surface.
  if (
    !options.audit &&
    [...state.facts.values()].some(isReservedWorldWorkshopPickupPossessionWrite)
  )
    options = { ...options, audit: true };
  // P5 S1: likewise for the dormant typed GIP release surface: a checkpoint state holding any fact on it is replayed strictly from genesis.
  if (!options.audit && [...state.facts.values()].some(isReservedGipWorkshopPickupReleaseWrite))
    options = { ...options, audit: true };
  // P5 S2: likewise for the dormant Population pickup occupancy surface: a checkpoint state holding any fact on it is replayed strictly from genesis.
  if (
    !options.audit &&
    [...state.facts.values()].some(isReservedPopulationWorkshopPickupOccupancyWrite)
  )
    options = { ...options, audit: true };
  // F-014B B2 W2: a checkpoint that holds an ACTIVE GM wait (or custody facts that do not cohere) carries no ordered original-interval
  // proof, so it is never trusted warm: ONE strict replay from genesis rebuilds the interval at its actual prestates before any
  // writable access. (The commit core also holds such a state HELD, as defence in depth.)
  if (!options.audit && gmWaitCheckpointNeedsStrictReplay(state))
    options = { ...options, audit: true };
  const index = new HistoryIndex(dir, fs, sha256Canonical(policy(options, m)));
  const readLocation = (loc: Location): JournalEntry => {
    if (loc.offset + loc.length > cp.journal_bytes || loc.revision > cp.revision)
      throw new Error("uncommitted history index location");
    const bytes = fs.readRangeSync(join(dir, "journal.jsonl"), loc.offset, loc.length);
    const entry = parseLines(bytes, 1)[0]!.entry;
    if (
      entry.entry_sha256 !== loc.sha256 ||
      entryHash(entry) !== loc.sha256 ||
      entry.revision !== loc.revision ||
      entry.group.campaign_id !== m.campaign_id ||
      entry.receipt.campaign_id !== m.campaign_id ||
      sha256Canonical(entry.group) !== entry.receipt.group_sha256 ||
      entry.receipt.revision !== entry.revision ||
      entry.receipt.group_id !== entry.group.group_id ||
      entry.receipt.intent_id !== entry.group.intent_id
    )
      throw new Error("historical journal evidence mismatch");
    return entry;
  };
  const lookup = (namespace: "i" | "g", id: string) => {
    const loc = index.lookup(cp.index, `${namespace}:${id}`);
    if (!loc) return null;
    const entry = readLocation(loc);
    if ((namespace === "i" ? entry.group.intent_id : entry.group.group_id) !== id)
      throw new Error("index identity mismatch");
    return { entry, loc };
  };
  const history = {
    byIntent: (id: string) => {
      const r = lookup("i", id);
      return r ? { group: r.entry.group, receipt: r.entry.receipt } : null;
    },
    byGroup: (id: string) => {
      const r = lookup("g", id);
      return r ? { group: r.entry.group, receipt: r.entry.receipt } : null;
    },
    ruleChecked: (id: string) => lookup("g", id)?.loc.checked ?? false,
    *checkedIds() {
      const records = [...index.entries(cp.index)]
        .filter(([key, loc]) => key.startsWith("g:") && loc.checked)
        .sort((a, b) => a[1].revision - b[1].revision);
      for (const [key] of records) {
        lookup("g", key.slice(2));
        yield key.slice(2);
      }
    },
  };
  try {
    let lastAccepted: AddressedCommit | undefined;
    // T-ACT2-R1: the custody record of the checkpoint, read from its authenticated last journal entry (empty at the verified genesis)
    let seedCustody: CustodyRecord | null | undefined =
      m.custody_policy === undefined ? undefined : null;
    if (cp.index) index.read(cp.index);
    if ((cp.revision === 0) !== (cp.index === null))
      return fail("INTEGRITY_JOURNAL", "checkpoint has no verified history index");
    if (cp.revision === 0) {
      if (
        cp.last_entry !== null ||
        cp.journal_bytes !== 0 ||
        cp.journal_head_sha256 !== m.genesis_sha256 ||
        cp.state_sha256 !== stateSha256(emptyState(m.campaign_id))
      )
        return fail("INTEGRITY_STATE", "genesis checkpoint is inconsistent");
    } else {
      if (!cp.last_entry) return fail("INTEGRITY_JOURNAL", "checkpoint lacks last entry proof");
      const last = readLocation(cp.last_entry);
      const indexed = index.lookup(cp.index, `i:${last.group.intent_id}`);
      if (
        canonicalJson(indexed) !== canonicalJson(cp.last_entry) ||
        last.revision !== cp.revision ||
        cp.last_entry.offset + cp.last_entry.length !== cp.journal_bytes ||
        last.entry_sha256 !== cp.journal_head_sha256 ||
        last.receipt.state_sha256 !== cp.state_sha256
      )
        return fail("INTEGRITY_JOURNAL", "checkpoint publication proof mismatch");
      lastAccepted = { group: last.group, receipt: last.receipt };
      if (m.custody_policy !== undefined) {
        const projected = last.temporal_custody;
        if (projected === undefined)
          return fail("INTEGRITY_JOURNAL", "checkpoint last entry carries no custody projection");
        const stateClock = state.facts.get(TEMPORAL_STATE_KEY);
        const addressed = (ref: { group_id: string; revision: number; group_sha256: string }) => {
          const found = history.byGroup(ref.group_id);
          return (
            found !== null &&
            found.receipt.revision === ref.revision &&
            found.receipt.group_sha256 === ref.group_sha256 &&
            ref.revision <= cp.revision
          );
        };
        if (
          projected !== null &&
          (!stateClock ||
            stateClock.version !== projected.clock.version ||
            stateClock.provenance.group_id !== projected.clock.group_id ||
            stateClock.provenance.intent_id !== projected.clock.intent_id ||
            history.byGroup(projected.authority.group_id)?.receipt.group_sha256 !==
              projected.authority.group_sha256 ||
            !addressed(projected.first) ||
            !addressed(projected.latest))
        )
          return fail(
            "INTEGRITY_JOURNAL",
            "checkpoint custody projection does not match its verified prefix",
          );
        seedCustody = projected;
      }
    }
    // WAIT-4B.2d: ONLY here, after the manifest seal, genesis, compatibility, checkpoint state digest, index root, last-entry publication proof, same-policy admission and the inactive-seed
    // gate above have all passed on a NON-audit open, the loader issues the provenance of the core it seeds. The core re-checks it by identity (commit/verified-seed.ts).
    const core = options.audit
      ? coreOf(m, options)
      : coreOf(
          m,
          options,
          state,
          cp.journal_head_sha256,
          history,
          cp.verification_policy !== null && cp.health_guard_seed !== undefined
            ? issueVerifiedCheckpointSeed({
                campaignId: m.campaign_id,
                revision: cp.revision,
                headSha256: cp.journal_head_sha256,
                state,
                history,
                admission: options.admission,
                specLockSha256: (options.specIdentity ?? BUILD_SPEC_IDENTITY).spec_lock_sha256,
                verifierId: cp.verification_policy,
                healthGuardSeed: cp.health_guard_seed,
                ...(lastAccepted ? { lastAccepted } : {}),
                ...(seedCustody !== undefined ? { custody: seedCustody } : {}),
              })
            : undefined,
        );
    const offsetStart = options.audit ? 0 : cp.journal_bytes;
    const count = options.audit ? h.journal_entries : h.journal_entries - cp.journal_entries;
    const bytes = await fs.readRange(
      join(dir, "journal.jsonl"),
      offsetStart,
      h.journal_bytes - offsetStart,
    );
    // The exact committed bytes this strict replay judges. The successor proof below must see the same bytes.
    const strictBytesSha256 = transition ? createHash("sha256").update(bytes).digest("hex") : "";
    const tail: { entry: JournalEntry; location: Location }[] = [];
    let offset = offsetStart;
    const verifiedEntries: { entry: JournalEntry; location: Location }[] = [];
    for (const { entry, length } of parseLines(bytes, count)) {
      // F-014B B2 (RED T93): a journal that holds GM-wait custody is replayed only under an admission that carries the W2 custody verifier
      if (gmWaitIsCustodyGroup(entry.group) && !gmWaitAdmissionInstalled(options.admission)) {
        return fail(
          "PROTECTED_STORE_REQUIRES_ADMISSION",
          "this campaign holds GM-wait custody and opens only under an admission that carries the W2 custody verifier",
        );
      }
      const replayed = core.replay(entry);
      if (!replayed.ok) return replayed;
      const loc = locationOf(
        entry,
        offset,
        length,
        core.ruleCheckedGroupIds().has(entry.group.group_id),
      );
      if (options.audit) verifiedEntries.push({ entry, location: loc });
      if (options.audit && entry.revision <= cp.revision) {
        for (const key of [`i:${entry.group.intent_id}`, `g:${entry.group.group_id}`]) {
          const stored = index.lookup(cp.index, key);
          if (
            !stored ||
            stored.offset !== offset ||
            stored.length !== length ||
            stored.sha256 !== entry.entry_sha256 ||
            stored.revision !== entry.revision ||
            (stored.checked &&
              !loc.checked &&
              cp.verification_policy === policy(options, m) &&
              cp.verification_policy !== null)
          )
            return fail("INTEGRITY_JOURNAL", "strict index/journal comparison failed");
        }
        if (entry.revision === cp.revision && stateSha256(core.state) !== cp.state_sha256)
          return fail("INTEGRITY_STATE", "strict checkpoint replay mismatch");
      } else tail.push({ entry, location: loc });
      offset += length;
    }
    // The strict replay is over: return the memory of the per-fact bytes and hash states it used (derived, never observable).
    core.endReplay();
    if (core.headSha256 !== h.journal_head_sha256)
      return fail("INTEGRITY_JOURNAL", "tail chain head mismatch");
    if (core.state.revision !== h.revision || stateSha256(core.state) !== h.state_sha256)
      return fail("INTEGRITY_STATE", "tail state mismatch");
    // F-014B B2 (RED T93): a protected store never opens writable without the admission hook that carries the W2 custody verifier
    if (core.gmWaitFence.protected && !gmWaitAdmissionInstalled(options.admission)) {
      return fail(
        "PROTECTED_STORE_REQUIRES_ADMISSION",
        "this campaign holds GM-wait custody and opens only under an admission that carries the W2 custody verifier",
      );
    }
    if (transition) {
      const before = options.beforeMigrationCheck?.(
        new CheckpointStore(dir, fs, lock, core, m, options, size, tail, []),
      );
      if (before && !before.ok) return before;
      // A changed/untrusted verifier cannot inherit checked flags. Strict replay above earned each
      // proof anew. Build a separate generation, compare it, then publish one verified anchor.
      // A pre-G package checkpointed at genesis can have a journal tail and no history directory.
      if (seedingHealthGuard && cp.index === null && verifiedEntries.length > 0)
        await fs.mkdirp(join(dir, "history"));
      let root: IndexRef | null = null;
      for (let start = 0; start < verifiedEntries.length; start += CHECKPOINT_INTERVAL) {
        const batch = verifiedEntries.slice(start, start + CHECKPOINT_INTERVAL);
        root = await index.extend(
          root,
          additionsOf(batch),
          batch[batch.length - 1]!.entry.revision,
        );
      }
      const stateFile = stateName(h.revision);
      if (core.healthProjection === null)
        return fail(
          "INTEGRITY_STATE",
          "strict replay did not establish the condition guard prefix",
        );
      // The strict replay already verified a snapshot at this revision. During the first G seed
      // upgrade, keep the published file intact if the successor would use the same path.
      if (!seedingHealthGuard || stateFile !== h.state_file)
        await fs.writeFileDurable(
          join(dir, stateFile),
          `${canonicalJson(stateToFile(core.state))}\n`,
        );
      const { self_sha256: oldSeal, ...body } = m;
      void oldSeal;
      const fresh = seal({
        ...body,
        head: {
          ...h,
          state_file: stateFile,
          checkpoint: {
            revision: h.revision,
            state_sha256: h.state_sha256,
            journal_entries: h.journal_entries,
            journal_bytes: h.journal_bytes,
            journal_head_sha256: h.journal_head_sha256,
            index: root,
            last_entry: verifiedEntries[verifiedEntries.length - 1]?.location ?? null,
            verification_policy: policy(options, m),
            health_guard_seed: healthSeedDigest(
              m.campaign_id,
              h.revision,
              h.journal_head_sha256,
              policy(options, m),
              core.healthProjection,
            ),
          },
        },
      });
      if ((await lock.check()) !== "owned")
        throw new Error("writer authority lost during checkpoint verification");
      const successor = await loadCheckpoint(
        dir,
        fs,
        lock,
        { ...requested, audit: false },
        fresh,
        true,
      );
      if (!successor.ok) return successor;
      await proveSuccessor(dir, fs, index, fresh, verifiedEntries, strictBytesSha256);
      if ((await lock.check()) !== "owned")
        throw new Error("writer authority lost before checkpoint publication");
      await fs.writeFileDurable(join(dir, "manifest.json"), `${canonicalJson(fresh)}\n`);
      // The superseded checkpoint snapshot is now unreferenced derived evidence: remove it, under the R-01 cleanup conditions, as
      // an ordinary checkpoint commit removes its predecessor, so the reopen below finds no residue. A crash or failure here
      // leaves the exceptional, fully proved R-01 reconciliation to the next open; nothing is ever removed unproved.
      if (h.state_file !== stateFile)
        await removeSuperseded(dir, fs, lock, fresh, h.state_file, snapshotSha256);
      // Keep the separate audit of a policy-only successor. A strict G seed upgrade already replayed every entry.
      if (
        !seedingHealthGuard ||
        (!requested.audit &&
          core.healthProjection.size === 0 &&
          !gmWaitCheckpointNeedsStrictReplay(core.state))
      )
        return loadCheckpoint(dir, fs, lock, requested, fresh);
      m = fresh;
      tail.length = 0;
    }
    const known = new Set([
      "manifest.json",
      "journal.jsonl",
      m.head.state_file,
      "history",
      "legacy-manifest.v1.backup",
      "legacy-journal.v1.backup",
      "legacy-state.v1.backup",
    ]);
    const residue = (await fs.list(dir))
      .filter((name) => !known.has(name) && name !== "LOCK" && !name.startsWith("LOCK."))
      .sort();
    const store = new CheckpointStore(dir, fs, lock, core, m, options, size, tail, residue);
    // Only a published manifest may authorize automatic residue reconciliation.
    const reconciled = preparing
      ? ok(residue)
      : await reconcileCheckpointStates(dir, fs, lock, options, m, store, size, residue);
    if (!reconciled.ok) return reconciled;
    const result =
      reconciled.value === residue
        ? store
        : new CheckpointStore(dir, fs, lock, core, m, options, size, tail, reconciled.value);
    openHistoryReaders.set(result, index);
    return ok(result);
  } catch (e) {
    return fail("INTEGRITY_JOURNAL", "checkpoint/index/tail verification failed", {
      cause: String(e),
    });
  }
}

class CheckpointStore implements FileCampaignStore {
  readonly descriptor = FILE_PACKAGE_DESCRIPTOR;
  readonly residue;
  readonly provenanceDrift;
  #closed = false;
  #poisoned = false;
  #lost = false;
  #queue: Promise<unknown> = Promise.resolve();
  readonly #dir: string;
  readonly #fs: FsOps;
  readonly #lock: Lock;
  readonly #core: CampaignCore;
  #manifest: V2Manifest;
  readonly #options: FileCampaignOptions;
  #journalSize: number;
  #tail: { entry: JournalEntry; location: Location }[];
  constructor(
    dir: string,
    fs: FsOps,
    lock: Lock,
    core: CampaignCore,
    manifest: V2Manifest,
    options: FileCampaignOptions,
    journalSize: number,
    tail: { entry: JournalEntry; location: Location }[],
    residue: string[],
  ) {
    this.#dir = dir;
    this.#fs = fs;
    this.#lock = lock;
    this.#core = core;
    this.#manifest = manifest;
    this.#options = options;
    this.#journalSize = journalSize;
    this.#tail = tail;
    this.residue = {
      journal_tail_bytes: journalSize - manifest.head.journal_bytes,
      other_files: residue,
    };
    this.provenanceDrift =
      sha256Canonical(manifest.last_saved_spec_identity) !==
      sha256Canonical(options.specIdentity ?? BUILD_SPEC_IDENTITY);
  }
  head(): CampaignHead {
    const m = this.#manifest;
    return {
      campaign_id: m.campaign_id,
      revision: m.head.revision,
      state_sha256: m.head.state_sha256,
      journal_entries: m.head.journal_entries,
      journal_head_sha256: m.head.journal_head_sha256,
      spec_identity: m.spec_identity,
      last_saved_spec_identity: m.last_saved_spec_identity,
      created_with: m.created_with,
      last_saved_with: m.last_saved_with,
    };
  }
  getFact(key: string) {
    return this.#core.state.facts.get(key);
  }
  canonicalState() {
    return this.#core.state;
  }
  temporalCustody() {
    return this.#core.custodyActive ? this.#core.temporalCustody : undefined;
  }
  listFacts() {
    return stateToFile(this.#core.state).facts;
  }
  lookupReceipt(id: string): CommitReceipt | null {
    return this.#checked(() => this.#core.lookupReceipt(id));
  }
  committedGroup(id: string): CommitGroup | null {
    return this.#checked(() => this.#core.lookupGroup(id));
  }
  committedGroupById(id: string): CommitGroup | null {
    return this.#checked(() => this.#core.lookupGroupById(id));
  }
  #checked<T>(read: () => T): T {
    try {
      return read();
    } catch (e) {
      this.#poisoned = true;
      throw e;
    }
  }
  civicSourceEnrolled(envelope: unknown): boolean {
    return this.#checked(() => this.#core.civicSourceEnrolled(envelope));
  }
  ruleCheckedGroupIds(): ReadonlySet<string> {
    const base = this.#core.ruleCheckedGroupIds();
    const guarded = <T>(read: () => T) => this.#checked(read);
    const poison = () => {
      this.#poisoned = true;
    };
    function* values(): Generator<string, undefined> {
      try {
        yield* base;
      } catch (e) {
        poison();
        throw e;
      }
      return undefined;
    }
    const view: ReadonlySet<string> = {
      has: (id) => guarded(() => base.has(id)),
      get size() {
        return guarded(() => base.size);
      },
      values,
      keys: values,
      [Symbol.iterator]: values,
      *entries(): Generator<[string, string], undefined> {
        for (const id of values()) yield [id, id];
        return undefined;
      },
      forEach(fn, arg) {
        for (const id of values()) fn.call(arg, id, id, view);
      },
    };
    return view;
  }
  /** WAIT-4B.2b: the opaque, read-only view of this store's own commit core. A core opened from a checkpoint is DETACHED (no interval proof), so the view reads nothing from cold history. */
  recoveryEvidence(): CoreRecoveryEvidence {
    return this.#core.recoveryEvidence();
  }
  /** WAIT-4B.2d: the isolated, read-only FRESH-INTERVAL view (a wait wholly begun after a verified, inactive checkpoint seed). A CANDIDATE mechanism: no runtime consumer or invoker is wired to it. */
  freshIntervalEvidence(): CoreFreshIntervalEvidence {
    return this.#core.freshIntervalEvidence();
  }
  commit(group: unknown): Promise<Result<CommitOutcome, StoreCommitErrorCode>> {
    return this.#enqueue(group);
  }
  commitCollectionObservation(group: CommitGroup, witness: ObservationWitness) {
    return this.#enqueue(group, witness);
  }
  commitNativeDevelopment(group: CommitGroup, witness: ObservationWitness) {
    return this.#enqueue(group, witness);
  }
  #enqueue(group: unknown, witness?: ObservationWitness) {
    const run = this.#queue.then(() => this.#apply(group, witness));
    this.#queue = run.catch(() => undefined);
    return run;
  }
  async #apply(
    group: unknown,
    witness?: ObservationWitness,
  ): Promise<Result<CommitOutcome, StoreCommitErrorCode>> {
    if (this.#closed || this.#lost)
      return fail("STORE_CLOSED", "campaign is closed or writer lock lost");
    if (this.#poisoned) return fail("STORE_POISONED", "reopen and reconcile original intent");
    const owned = await this.#lock.check();
    if (owned !== "owned") {
      this.#lost = owned === "lost";
      return fail("STORE_CLOSED", "writer authority unavailable", {
        reason: owned === "lost" ? "WRITER_LOCK_LOST" : "WRITER_LOCK_UNVERIFIED",
      });
    }
    let prepared;
    try {
      prepared = this.#core.prepare(group, witness);
    } catch (e) {
      this.#poisoned = true;
      return fail("STORE_POISONED", "historical evidence unavailable", { cause: String(e) });
    }
    if (!prepared.ok) return prepared;
    if (prepared.value.kind === "replay")
      return ok({ receipt: prepared.value.receipt, replayed: true });
    const { entry, nextState } = prepared.value;
    const line = `${canonicalJson(entry)}\n`,
      previous = this.#manifest;
    const loc = locationOf(
      entry,
      previous.head.journal_bytes,
      Buffer.byteLength(line),
      this.#options.admission !== undefined,
    );
    const tail = [...this.#tail, { entry, location: loc }];
    let checkpoint = previous.head.checkpoint;
    let stateFile = previous.head.state_file;
    try {
      if (this.#journalSize > previous.head.journal_bytes)
        await this.#fs.truncate(join(this.#dir, "journal.jsonl"), previous.head.journal_bytes);
      await this.#fs.appendDurable(join(this.#dir, "journal.jsonl"), line);
      const journalBytes = loc.offset + loc.length;
      if (tail.length >= CHECKPOINT_INTERVAL) {
        if (prepared.value.healthProjection === null)
          throw new Error("cannot checkpoint an unverified condition guard prefix");
        const index = await new HistoryIndex(
          this.#dir,
          this.#fs,
          sha256Canonical(policy(this.#options, this.#manifest)),
        ).extend(checkpoint.index, additionsOf(tail), entry.revision);
        stateFile = stateName(entry.revision);
        await this.#fs.writeFileDurable(
          join(this.#dir, stateFile),
          `${canonicalJson(stateToFile(nextState))}\n`,
        );
        checkpoint = {
          revision: entry.revision,
          state_sha256: entry.receipt.state_sha256,
          journal_entries: entry.revision,
          journal_bytes: journalBytes,
          journal_head_sha256: entry.entry_sha256,
          index,
          last_entry: loc,
          verification_policy: policy(this.#options, this.#manifest),
          health_guard_seed: healthSeedDigest(
            entry.group.campaign_id,
            entry.revision,
            entry.entry_sha256,
            policy(this.#options, this.#manifest),
            prepared.value.healthProjection,
          ),
        };
      }
      const { self_sha256: oldSeal, ...base } = previous;
      void oldSeal;
      const next = seal({
        ...base,
        last_saved_with: {
          package: ENGINE_PACKAGE,
          version: ENGINE_VERSION,
          build_id: this.#options.buildId ?? null,
        },
        last_saved_spec_identity: this.#options.specIdentity ?? BUILD_SPEC_IDENTITY,
        head: {
          revision: entry.revision,
          state_file: stateFile,
          state_sha256: entry.receipt.state_sha256,
          journal_entries: entry.revision,
          journal_bytes: journalBytes,
          journal_head_sha256: entry.entry_sha256,
          checkpoint,
        },
      });
      if ((await this.#lock.check()) !== "owned")
        throw new Error("writer authority lost before head publication");
      await this.#fs.writeFileDurable(join(this.#dir, "manifest.json"), `${canonicalJson(next)}\n`);
      this.#manifest = next;
      this.#journalSize = journalBytes;
      this.#tail = checkpoint.revision === entry.revision ? [] : tail;
    } catch (e) {
      this.#poisoned = true;
      return fail(
        "UNKNOWN_OUTCOME",
        "durable outcome unknown; reopen and reconcile original intent",
        { intent_id: entry.group.intent_id, cause: String(e) },
      );
    }
    this.#core.accept(prepared.value);
    if (previous.head.state_file !== this.#manifest.head.state_file)
      await this.#fs.remove(join(this.#dir, previous.head.state_file)).catch(() => undefined);
    return ok({ receipt: entry.receipt, replayed: false });
  }
  async close() {
    await this.#queue.catch(() => undefined);
    if (this.#closed) return;
    this.#closed = true;
    await this.#lock.release();
  }
}
