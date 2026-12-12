import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { link, open, statfs, unlink, type FileHandle } from "node:fs/promises";
import { join, resolve } from "node:path";
import { canonicalJson, Sha256, z } from "@immortalis/contracts";
import { sha256Bytes } from "../src/initial-setup/identity.ts";
import {
  WorkshopProductionMessageSchema,
  type WorkshopRetainedOriginals,
} from "../src/owners/workshop/production-auth.ts";
import {
  P5_RELEASE_MESSAGE_MAX_BYTES,
  P5_RELEASE_MESSAGE_PURPOSE,
  WorkshopReleaseMessageSchema,
  gipInstitutionIdentityKey,
  gipOfficeAuthorityLocusKey,
  type WorkshopReleaseMessage,
} from "@immortalis/contracts";
import { p5SignerKeyId } from "../src/owners/p5-profile.ts";
import type {
  ReleaseScope,
  WorkshopReleaseRetainedOriginals,
} from "../src/owners/p5-release-auth.ts";

const ArchiveV1Schema = z.strictObject({
  version: z.literal(1),
  originals: z.array(z.strictObject({ ref: Sha256, bytes: z.string(), signature: z.string() })),
  public_verification_metadata: z.string().nullable(),
});

type Original = NonNullable<ReturnType<WorkshopRetainedOriginals["read"]>>;
type Message = z.infer<typeof WorkshopProductionMessageSchema>;

export interface OpenWorkshopArchive extends WorkshopRetainedOriginals {
  readonly snapshotSha256: string;
  readPublicVerificationMetadata(): Uint8Array | undefined;
}

/** A host-side failure. A successfully opened archive can separately report an empty lookup. */
export class WorkshopArchiveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WorkshopArchiveError";
  }
}

const procDescriptors = "/proc/self/fd";
const procSuperMagic = 0x9fa0;
const directoryFlags = constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW;

function directoryEntry(directory: FileHandle, name: string): string {
  return join(procDescriptors, String(directory.fd), name);
}

async function openPrivateDirectory(directory: string): Promise<FileHandle> {
  let handle: FileHandle | undefined;
  try {
    if (process.platform !== "linux" || (await statfs(procDescriptors)).type !== procSuperMagic)
      throw new Error();
    handle = await open("/", directoryFlags);
    // Resolve each component relative to its held parent. O_NOFOLLOW then guards that
    // component, including when an ancestor has been renamed since the previous open.
    for (const component of resolve(directory).split("/").filter(Boolean)) {
      const parent = handle;
      handle = await open(directoryEntry(parent, component), directoryFlags);
      await parent.close();
    }
    const stat = await handle.stat();
    if ((stat.mode & 0o077) !== 0 || stat.uid !== process.getuid?.()) throw new Error();
    return handle;
  } catch {
    await handle?.close().catch(() => undefined);
    throw new WorkshopArchiveError("workshop archive directory is inaccessible or unsafe");
  }
}

async function createPrivateSnapshot(path: string, manifest: string): Promise<void> {
  const temporary = `${path}.${randomUUID()}.tmp`;
  const file = await open(
    temporary,
    constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW,
    0o600,
  );
  try {
    try {
      await file.writeFile(manifest, "utf8");
      await file.sync();
    } finally {
      await file.close();
    }
    await link(temporary, path);
  } finally {
    await unlink(temporary).catch(() => undefined);
  }
}

async function readSnapshot(path: string): Promise<Buffer> {
  try {
    const handle = await open(
      path,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
      if (!(await handle.stat()).isFile()) throw new Error();
      return await handle.readFile();
    } finally {
      await handle.close();
    }
  } catch {
    throw new WorkshopArchiveError("workshop archive snapshot is missing, unreadable or unsafe");
  }
}

function decodeBase64(encoded: string): Buffer {
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.toString("base64") !== encoded)
    throw new WorkshopArchiveError("malformed workshop archive byte encoding");
  return bytes;
}

function jsonFromBytes(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
  } catch {
    throw new WorkshopArchiveError("malformed workshop archive JSON");
  }
}

function originalMessage(original: Original): Message {
  if (original.bytes.length > 65_536 || original.signature.length !== 64)
    throw new WorkshopArchiveError("invalid workshop original or detached signature length");
  const parsed = WorkshopProductionMessageSchema.safeParse(jsonFromBytes(original.bytes));
  if (!parsed.success) throw new WorkshopArchiveError("invalid workshop original message");
  return parsed.data;
}

function candidateKey(message: Message): string | undefined {
  if (message.purpose === "C54_COVERAGE") {
    return message.phase === "PREPARATION"
      ? canonicalJson(["prepare", message.campaign, message.x, message.duty])
      : canonicalJson(["boundary", message.campaign, message.x, message.preparation_sha256]);
  }
  if (message.purpose === "NOTICE_RECIPIENT")
    return canonicalJson(["recipient", message.campaign, message.occurrence]);
  return undefined;
}

/** Publish explicitly supplied originals in an existing owner-only local directory. */
export async function publishWorkshopArchive(
  directory: string,
  source: readonly Original[],
  publicVerificationMetadata?: Uint8Array,
): Promise<string> {
  const records = new Map<string, { ref: string; bytes: string; signature: string }>();
  for (const original of source) {
    const bytes = Buffer.from(original.bytes);
    const signature = Buffer.from(original.signature);
    originalMessage({ bytes, signature });
    const ref = sha256Bytes(bytes);
    const record = {
      ref,
      bytes: bytes.toString("base64"),
      signature: signature.toString("base64"),
    };
    const existing = records.get(ref);
    if (existing && (existing.bytes !== record.bytes || existing.signature !== record.signature))
      throw new WorkshopArchiveError("conflicting retained originals for one content digest");
    records.set(ref, record);
  }
  const manifest = canonicalJson({
    version: 1,
    originals: [...records.keys()].sort().map((ref) => records.get(ref)!),
    public_verification_metadata: publicVerificationMetadata
      ? Buffer.from(publicVerificationMetadata).toString("base64")
      : null,
  });
  const bytes = Buffer.from(manifest, "utf8");
  const snapshotSha256 = sha256Bytes(bytes);
  const root = await openPrivateDirectory(directory);
  try {
    // The validated descriptor stays open through creation, link, retry, cleanup and sync.
    const path = directoryEntry(root, `${snapshotSha256}.json`);
    try {
      await createPrivateSnapshot(path, manifest);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST")
        throw new WorkshopArchiveError("workshop archive snapshot could not be published");
      // A retry after an unknown outcome succeeds only for the same complete snapshot.
      if (!(await readSnapshot(path)).equals(bytes))
        throw new WorkshopArchiveError("conflicting workshop archive snapshot at content address");
    }
    try {
      await root.sync();
    } catch {
      throw new WorkshopArchiveError("workshop archive publication durability is unconfirmed");
    }
    return snapshotSha256;
  } finally {
    await root.close();
  }
}

/** Open exactly the independently selected snapshot and validate it before serving any lookup. */
export async function openWorkshopArchive(
  directory: string,
  expectedSha256: string,
): Promise<OpenWorkshopArchive> {
  if (!Sha256.safeParse(expectedSha256).success)
    throw new WorkshopArchiveError("invalid workshop archive snapshot digest");
  const root = await openPrivateDirectory(directory);
  let bytes: Buffer;
  try {
    bytes = await readSnapshot(directoryEntry(root, `${expectedSha256}.json`));
  } finally {
    await root.close();
  }
  if (sha256Bytes(bytes) !== expectedSha256)
    throw new WorkshopArchiveError("workshop archive snapshot digest mismatch");

  const parsed = ArchiveV1Schema.safeParse(jsonFromBytes(bytes));
  if (!parsed.success || canonicalJson(parsed.data) !== bytes.toString("utf8"))
    throw new WorkshopArchiveError("invalid workshop archive manifest");

  const originals = new Map<string, Original>();
  const candidates = new Map<string, string[]>();
  let previous = "";
  for (const record of parsed.data.originals) {
    const original = {
      bytes: decodeBase64(record.bytes),
      signature: decodeBase64(record.signature),
    };
    if (record.ref <= previous || sha256Bytes(original.bytes) !== record.ref)
      throw new WorkshopArchiveError("invalid workshop archive content digest or record order");
    const key = candidateKey(originalMessage(original));
    originals.set(record.ref, original);
    if (key !== undefined) {
      const refs = candidates.get(key);
      if (refs) refs.push(record.ref);
      else candidates.set(key, [record.ref]);
    }
    previous = record.ref;
  }
  const metadata = parsed.data.public_verification_metadata;
  const retainedMetadata = metadata === null ? undefined : decodeBase64(metadata);
  const lookup = (key: readonly unknown[]) => [...(candidates.get(canonicalJson(key)) ?? [])];

  // Lookups use only validated memory and return defensive copies of retained data.
  return Object.freeze<OpenWorkshopArchive>({
    snapshotSha256: expectedSha256,
    read(ref) {
      const original = originals.get(ref);
      return (
        original && {
          bytes: Buffer.from(original.bytes),
          signature: Buffer.from(original.signature),
        }
      );
    },
    prepare: (campaign, x, duty) => lookup(["prepare", campaign, x, duty]),
    atBoundary: (campaign, x, preparation) => lookup(["boundary", campaign, x, preparation]),
    recipient: (campaign, occurrence) => lookup(["recipient", campaign, occurrence]),
    readPublicVerificationMetadata: () => retainedMetadata && Buffer.from(retainedMetadata),
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------
// P5 Package B1 — the ADDITIVE V2 archive format of retained release originals (the dedicated P5_WORKSHOP_PICKUP_RELEASE purpose).
//
// Everything above this line is the V1 format and is unchanged: V1 bytes, V1 semantics and the V1 read path are exactly as they were. V2 is
// a separate, explicitly versioned format with its own strict parser, so no V1 reader can accept a V2 snapshot (its `version` literal is
// 1, and the manifest is refused as invalid) and V2 never reinterprets a V1 digest: the five old purposes are not parsed here at all.
// The directory discipline (descriptor-held private directory, no-follow, exclusive creation, fsync, link-without-overwrite, retry only for
// the identical snapshot) is the V1 discipline, reused. Nothing here is wired to production, a remote store or a host acceptance, and no
// archived metadata is trust: the retained public material is kept so a later verifier can still check an original after a key is
// retired, and only an independent adoption can make any of it count.
// ---------------------------------------------------------------------------------------------------------------------------------

const ReleaseOriginalRecordSchema = z.strictObject({
  ref: Sha256,
  bytes: z.string(),
  signature: z.string(),
});
/**
 * The public verification material kept beside the originals: what a later verifier needs to re-check them. A record, never trust.
 * Each retained original must have exactly one record that names the same campaign, profile, source, purpose, holder, institution and
 * office and the same signer key (see `requireAssociation`); the association is a custody check, not an adoption, and confers no trust.
 */
const ReleasePublicMaterialSchema = z.strictObject({
  public_key_spki_der_base64: z.string().min(1),
  signer_key_id: Sha256,
  campaign_id: z.string().min(1),
  holder_id: z.string().min(1),
  institution_id: z.string().min(1),
  office_id: z.string().min(1),
  purpose: z.literal(P5_RELEASE_MESSAGE_PURPOSE),
  profile_id: z.string().min(1),
  profile_raw_sha256: Sha256,
  original_source_id: z.string().min(1),
});
const ArchiveV2Schema = z.strictObject({
  version: z.literal(2),
  family: z.literal(P5_RELEASE_MESSAGE_PURPOSE),
  originals: z.array(ReleaseOriginalRecordSchema),
  public_verification_material: z.array(ReleasePublicMaterialSchema),
});

export type WorkshopReleasePublicMaterial = z.infer<typeof ReleasePublicMaterialSchema>;

export interface OpenWorkshopReleaseArchive extends WorkshopReleaseRetainedOriginals {
  readonly snapshotSha256: string;
  readPublicVerificationMaterial(): readonly WorkshopReleasePublicMaterial[];
  /** cumulative work this open archive has done: for regression tests of lookup cost, never for any decision */
  counters(): {
    readonly lookups: number;
    readonly index_probes: number;
    readonly candidates_returned: number;
    readonly bytes_copied: number;
  };
}

/** The strict, canonical release message of one retained original, or a refusal of the whole archive. */
function releaseMessage(original: Original): WorkshopReleaseMessage {
  if (original.bytes.length > P5_RELEASE_MESSAGE_MAX_BYTES || original.signature.length !== 64)
    throw new WorkshopArchiveError(
      "invalid workshop release original or detached signature length",
    );
  let text: string;
  let wire: unknown;
  try {
    // ignoreBOM keeps a leading byte-order mark IN the text, so the canonical comparison below refuses it (two byte strings, one message)
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(original.bytes);
    wire = JSON.parse(text);
  } catch {
    throw new WorkshopArchiveError("malformed workshop archive JSON");
  }
  const parsed = WorkshopReleaseMessageSchema.safeParse(wire);
  if (!parsed.success || canonicalJson(wire) !== text)
    throw new WorkshopArchiveError("invalid workshop release original message");
  return parsed.data;
}

/** The identity one public record answers for: one key, for one profile, in one campaign. A second, different record under it conflicts. */
const materialIdentity = (item: {
  readonly signer_key_id: string;
  readonly profile_raw_sha256: string;
  readonly campaign_id: string;
}): string => canonicalJson([item.signer_key_id, item.profile_raw_sha256, item.campaign_id]);

function checkedMaterial(
  material: readonly WorkshopReleasePublicMaterial[],
): WorkshopReleasePublicMaterial[] {
  const byIdentity = new Map<string, WorkshopReleasePublicMaterial>();
  for (const item of material) {
    const parsed = ReleasePublicMaterialSchema.safeParse(item);
    if (!parsed.success)
      throw new WorkshopArchiveError("invalid workshop release public verification material");
    // self-consistent only: the id is the SHA-256 of the strict canonical key. This proves no adoption and confers no trust.
    if (p5SignerKeyId(parsed.data.public_key_spki_der_base64) !== parsed.data.signer_key_id)
      throw new WorkshopArchiveError("workshop release public key does not match its key id");
    const key = materialIdentity(parsed.data);
    const existing = byIdentity.get(key);
    if (existing && canonicalJson(existing) !== canonicalJson(parsed.data))
      throw new WorkshopArchiveError(
        "conflicting public verification material for one key, profile and campaign",
      );
    byIdentity.set(key, parsed.data);
  }
  return [...byIdentity.keys()].sort().map((k) => byIdentity.get(k)!);
}

/** True only if the public record names exactly what the original message names: every field compared, none taken as trust. */
function associates(message: WorkshopReleaseMessage, item: WorkshopReleasePublicMaterial): boolean {
  return (
    message.signer_key_id === item.signer_key_id &&
    message.campaign_id === item.campaign_id &&
    message.holder.holder_id === item.holder_id &&
    message.purpose === item.purpose &&
    message.profile.profile_id === item.profile_id &&
    message.profile.raw_sha256 === item.profile_raw_sha256 &&
    message.original_source_id === item.original_source_id &&
    message.authority.institution.key === gipInstitutionIdentityKey(item.institution_id) &&
    message.authority.office.key === gipOfficeAuthorityLocusKey(item.institution_id, item.office_id)
  );
}

/**
 * Every retained original must have EXACTLY ONE matching retained public record: a missing record, a record of an unrelated key, any wrong
 * association and an ambiguous pair all refuse the whole archive. Applied at publication AND at cold reopen, so a forged or incomplete
 * snapshot at its own correct digest is refused too. An archive with no originals needs no record. No trust or adoption derives from this.
 * One record answers for one key, profile and campaign (a second, different one is refused as conflicting), so the record an original
 * could match is found by that identity at a fixed cost per original, and then every field of it is compared.
 */
function requireAssociation(
  messages: readonly WorkshopReleaseMessage[],
  material: readonly WorkshopReleasePublicMaterial[],
): void {
  const byIdentity = new Map(material.map((item) => [materialIdentity(item), item]));
  if (byIdentity.size !== material.length)
    throw new WorkshopArchiveError(
      "more than one public verification record names one key, profile and campaign",
    );
  for (const message of messages) {
    const item = byIdentity.get(
      materialIdentity({
        signer_key_id: message.signer_key_id,
        profile_raw_sha256: message.profile.raw_sha256,
        campaign_id: message.campaign_id,
      }),
    );
    if (item === undefined || !associates(message, item))
      throw new WorkshopArchiveError(
        "a retained release original has no matching retained public verification material",
      );
  }
}

/** Publish explicitly supplied release originals and the public material of each, in an existing owner-only local directory. */
export async function publishWorkshopReleaseArchive(
  directory: string,
  source: readonly Original[],
  publicMaterial: readonly WorkshopReleasePublicMaterial[],
): Promise<string> {
  const records = new Map<string, { ref: string; bytes: string; signature: string }>();
  const messages: WorkshopReleaseMessage[] = [];
  for (const original of source) {
    const bytes = Buffer.from(original.bytes);
    const signature = Buffer.from(original.signature);
    messages.push(releaseMessage({ bytes, signature }));
    const ref = sha256Bytes(bytes);
    const record = {
      ref,
      bytes: bytes.toString("base64"),
      signature: signature.toString("base64"),
    };
    const existing = records.get(ref);
    if (existing && (existing.bytes !== record.bytes || existing.signature !== record.signature))
      throw new WorkshopArchiveError("conflicting retained originals for one content digest");
    records.set(ref, record);
  }
  const material = checkedMaterial(publicMaterial);
  requireAssociation(messages, material);
  const manifest = canonicalJson({
    version: 2,
    family: P5_RELEASE_MESSAGE_PURPOSE,
    originals: [...records.keys()].sort().map((ref) => records.get(ref)!),
    public_verification_material: material,
  });
  const bytes = Buffer.from(manifest, "utf8");
  const snapshotSha256 = sha256Bytes(bytes);
  const root = await openPrivateDirectory(directory);
  try {
    // the validated descriptor stays open through creation, link, retry, cleanup and sync
    const path = directoryEntry(root, `${snapshotSha256}.json`);
    try {
      await createPrivateSnapshot(path, manifest);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST")
        throw new WorkshopArchiveError("workshop archive snapshot could not be published");
      // a retry after an unknown outcome succeeds only for the same complete snapshot
      if (!(await readSnapshot(path)).equals(bytes))
        throw new WorkshopArchiveError("conflicting workshop archive snapshot at content address");
    }
    try {
      await root.sync();
    } catch {
      throw new WorkshopArchiveError("workshop archive publication durability is unconfirmed");
    }
    return snapshotSha256;
  } finally {
    await root.close();
  }
}

/** Open exactly the independently selected V2 snapshot and validate all of it before serving any lookup. */
export async function openWorkshopReleaseArchive(
  directory: string,
  expectedSha256: string,
): Promise<OpenWorkshopReleaseArchive> {
  if (!Sha256.safeParse(expectedSha256).success)
    throw new WorkshopArchiveError("invalid workshop archive snapshot digest");
  const root = await openPrivateDirectory(directory);
  let bytes: Buffer;
  try {
    bytes = await readSnapshot(directoryEntry(root, `${expectedSha256}.json`));
  } finally {
    await root.close();
  }
  if (sha256Bytes(bytes) !== expectedSha256)
    throw new WorkshopArchiveError("workshop archive snapshot digest mismatch");
  const parsed = ArchiveV2Schema.safeParse(jsonFromBytes(bytes));
  if (!parsed.success || canonicalJson(parsed.data) !== bytes.toString("utf8"))
    throw new WorkshopArchiveError("invalid workshop archive manifest");

  const originals = new Map<string, { original: Original; message: WorkshopReleaseMessage }>();
  const acts = new Map<string, string[]>();
  const messages: WorkshopReleaseMessage[] = [];
  let previous = "";
  for (const record of parsed.data.originals) {
    const original = {
      bytes: decodeBase64(record.bytes),
      signature: decodeBase64(record.signature),
    };
    if (record.ref <= previous || sha256Bytes(original.bytes) !== record.ref)
      throw new WorkshopArchiveError("invalid workshop archive content digest or record order");
    const message = releaseMessage(original);
    messages.push(message);
    originals.set(record.ref, { original, message });
    const key = canonicalJson([message.campaign_id, message.profile.raw_sha256, message.act_id]);
    const refs = acts.get(key);
    if (refs) refs.push(record.ref);
    else acts.set(key, [record.ref]);
    previous = record.ref;
  }
  const material = checkedMaterial(parsed.data.public_verification_material);
  if (canonicalJson(material) !== canonicalJson(parsed.data.public_verification_material))
    throw new WorkshopArchiveError("invalid workshop archive public material order");
  // custody completeness is judged on the independently selected snapshot itself, not on what a publisher said it checked
  requireAssociation(messages, material);

  const work = { lookups: 0, index_probes: 0, candidates_returned: 0, bytes_copied: 0 };
  // Lookups use only validated memory, return EVERY match (none is chosen) and return defensive copies of retained data.
  return Object.freeze<OpenWorkshopReleaseArchive>({
    snapshotSha256: expectedSha256,
    readRelease(ref) {
      work.index_probes += 1;
      const entry = originals.get(ref);
      if (!entry) return undefined;
      work.bytes_copied += entry.original.bytes.length + entry.original.signature.length;
      return {
        bytes: Buffer.from(entry.original.bytes),
        signature: Buffer.from(entry.original.signature),
      };
    },
    releaseByDigest(scope: ReleaseScope, messageSha256) {
      work.lookups += 1;
      work.index_probes += 1;
      const entry = originals.get(messageSha256);
      const found =
        entry &&
        entry.message.campaign_id === scope.campaign_id &&
        entry.message.profile.raw_sha256 === scope.profile_raw_sha256
          ? [messageSha256]
          : [];
      work.candidates_returned += found.length;
      return found;
    },
    releaseByAct(scope: ReleaseScope, actId) {
      work.lookups += 1;
      work.index_probes += 1;
      const found = [
        ...(acts.get(canonicalJson([scope.campaign_id, scope.profile_raw_sha256, actId])) ?? []),
      ];
      work.candidates_returned += found.length;
      return found;
    },
    readPublicVerificationMaterial: () => material.map((item) => ({ ...item })),
    counters: () => ({ ...work }),
  });
}
