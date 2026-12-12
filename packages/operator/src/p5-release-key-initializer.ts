import { generateKeyPairSync, createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { link, open, statfs, unlink, type FileHandle } from "node:fs/promises";
import { join, resolve } from "node:path";
import { P5_RELEASE_MESSAGE_PURPOSE } from "@immortalis/contracts";

/**
 * P5 Package B1 — the DEDICATED, ISOLATED, OPERATOR-ONLY initializer of the qualification-only P5 release holder key. T1 MECHANISM ONLY.
 *
 * What it is: a function an authorized operator runs BY HAND, on the operator's own host, when separately permitted, to create ONE
 * dedicated Ed25519 key for the one P5 release holder, kept in an owner-only directory. It prints only PUBLIC material: the canonical DER
 * SPKI (base64), the key id derived from it, and the NAMES an attestation must be about.
 *
 * What it is not, and never does:
 *  - it is never run at startup, from MCP, from chat, from the host's default execution or by any other module (nothing imports it, and
 *    `package.json` registers no command for it: it is invoked only by its own file, with an explicit confirmation flag);
 *  - it fabricates no attestation, selects no custodian, adopts nothing, signs nothing, transfers no private key and runs no signing
 *    service. The custody facts remain null here; a real custodian, a real attestation and the adoption of the key are separate acts;
 *  - it reuses no existing GM, C54, notice, revocation, player or referee key, and it reads none. Even a GM-host use of this dedicated
 *    key would need express adoption;
 *  - it does not run in this repository's tests with anything but throwaway credentials in disposable directories.
 *
 * Custody convention (initial-runner.ts, the private runner): the private key lives only in an operator-owned file and is never exposed to
 * MCP, a model, campaign content, the repository or any output. Here the private key is written once, to a 0600 file in an already
 * existing 0700 directory the operator owns, and no function returns, logs or throws its bytes.
 *
 * Linux private-directory descriptor safety (the retained archive's discipline, restated for an exact 0700 directory): every path
 * component is opened with O_NOFOLLOW|O_DIRECTORY relative to its held parent, the final directory must be owned by this user and be
 * exactly 0700, and every later operation goes through the HELD directory descriptor, so replacing or re-linking any component of the
 * path after the check changes nothing. The key is created exclusively (O_EXCL|O_NOFOLLOW) under a temporary name with mode 0600,
 * synced, then published atomically by LINKING it to its final name, which can never overwrite; the directory is synced last. Any
 * outcome that cannot be established fails closed: no public material is returned for a key whose publication is unknown.
 */

/** The names an attestation of this key must be about. Pinned to the authored identities by tests; code attests nothing. */
export const P5_RELEASE_KEY_ATTESTATION_INPUTS = Object.freeze({
  holder: "p5-workshop-release-holder",
  office: "p5-workshop-release-keeper",
  purpose: P5_RELEASE_MESSAGE_PURPOSE,
  founding_source: "p5-workshop-original-founding-stipulations-v1",
  campaign_class: "QUALIFICATION",
  algorithm: "Ed25519",
});

export const P5_RELEASE_KEY_DEFAULT_FILE = "p5-workshop-release-holder.ed25519.pkcs8.der";

export interface P5ReleaseKeyPublicOutput {
  readonly public_key_spki_der_base64: string;
  readonly signer_key_id: string;
  /** the file NAME inside the operator's directory; never a path, never the key */
  readonly key_file: string;
  readonly attestation_inputs: typeof P5_RELEASE_KEY_ATTESTATION_INPUTS;
  /** nothing is attested, no custodian is selected, no host use is granted: all remain separate acts */
  readonly custody: {
    readonly custodian_identity: null;
    readonly custody_attestation: null;
    readonly gm_host_use_authorized: null;
  };
}

export type P5ReleaseKeyInitRefusal =
  | "UNSUPPORTED_PLATFORM"
  | "INVALID_FILE_NAME"
  | "UNSAFE_DIRECTORY"
  | "ALREADY_EXISTS"
  | "NOT_PUBLISHED"
  | "UNKNOWN_OUTCOME";
export type P5ReleaseKeyInitResult =
  | { readonly ok: true; readonly public: P5ReleaseKeyPublicOutput }
  | { readonly ok: false; readonly code: P5ReleaseKeyInitRefusal; readonly detail: string };

/** The only file-system and platform operations the initializer performs: the seam tests use to inject faults and races. */
export interface P5ReleaseKeyIo {
  readonly platform: string;
  getuid(): number | undefined;
  statfsType(path: string): Promise<number>;
  open(path: string, flags: number, mode?: number): Promise<FileHandle>;
  link(existing: string, created: string): Promise<void>;
  unlink(path: string): Promise<void>;
}

const nodeIo: P5ReleaseKeyIo = {
  platform: process.platform,
  getuid: () => process.getuid?.(),
  statfsType: async (path) => (await statfs(path)).type,
  open: (path, flags, mode) => open(path, flags, mode),
  link,
  unlink,
};

const procDescriptors = "/proc/self/fd";
const procSuperMagic = 0x9fa0;
const directoryFlags = constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW;
const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/u;
const ED25519_SPKI_PREFIX = "302a300506032b6570032100";

const fail = (code: P5ReleaseKeyInitRefusal, detail: string): P5ReleaseKeyInitResult => ({
  ok: false,
  code,
  detail,
});
const entry = (directory: FileHandle, name: string): string =>
  join(procDescriptors, String(directory.fd), name);

/** Opens the operator's directory by held-parent, no-follow components and requires it to be this user's and exactly 0700. */
async function openOwnerOnlyDirectory(io: P5ReleaseKeyIo, directory: string): Promise<FileHandle> {
  let handle: FileHandle | undefined;
  try {
    if (io.platform !== "linux" || (await io.statfsType(procDescriptors)) !== procSuperMagic)
      throw new Error();
    handle = await io.open("/", directoryFlags);
    for (const component of resolve(directory).split("/").filter(Boolean)) {
      const parent = handle;
      handle = await io.open(entry(parent, component), directoryFlags);
      await parent.close();
    }
    const stat = await handle.stat();
    // the whole permission field, special bits included: a setgid or sticky directory is not the exact 0700 the operator was told to make
    if (!stat.isDirectory() || (stat.mode & 0o7777) !== 0o700 || stat.uid !== io.getuid())
      throw new Error();
    return handle;
  } catch {
    await handle?.close().catch(() => undefined);
    throw new Error("unsafe");
  }
}

/**
 * Creates the one dedicated qualification-only release key in `options.directory` (which must already exist as this user's 0700
 * directory). Returns public material only. Never overwrites; never returns public material for an unconfirmed publication.
 */
export async function initializeP5ReleaseKeyWith(
  io: P5ReleaseKeyIo,
  options: { readonly directory: string; readonly keyFileName?: string },
): Promise<P5ReleaseKeyInitResult> {
  const name = options.keyFileName ?? P5_RELEASE_KEY_DEFAULT_FILE;
  if (!FILE_NAME.test(name) || name.endsWith(".tmp"))
    return fail("INVALID_FILE_NAME", "the key file name is a plain name inside the directory");
  if (io.platform !== "linux")
    return fail("UNSUPPORTED_PLATFORM", "descriptor-held private directories need Linux procfs");
  let root: FileHandle;
  try {
    root = await openOwnerOnlyDirectory(io, options.directory);
  } catch {
    return fail(
      "UNSAFE_DIRECTORY",
      "the directory is missing, unsafe, not owner-only 0700 or not yours",
    );
  }

  // The private key exists only in these two buffers; both are zeroed before return. Nothing below returns or logs either one.
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const spki = publicKey.export({ format: "der", type: "spki" });
  const secret = privateKey.export({ format: "der", type: "pkcs8" });
  const temporary = `${name}.${randomUUID()}.tmp`;
  let temporaryCreated = false;
  let published = false;
  try {
    if (spki.length !== 44 || spki.subarray(0, 12).toString("hex") !== ED25519_SPKI_PREFIX)
      return fail("NOT_PUBLISHED", "the generated key is not a canonical Ed25519 SPKI");
    try {
      const file = await io.open(
        entry(root, temporary),
        constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW,
        0o600,
      );
      temporaryCreated = true;
      try {
        await file.chmod(0o600);
        if (((await file.stat()).mode & 0o777) !== 0o600) throw new Error();
        await file.writeFile(secret);
        await file.sync();
      } finally {
        await file.close();
      }
    } catch {
      return fail("NOT_PUBLISHED", "the key could not be written; nothing was published");
    }
    try {
      await io.link(entry(root, temporary), entry(root, name));
      published = true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST")
        return fail("ALREADY_EXISTS", "a file of that name exists: it is never overwritten");
      // the link may or may not have been applied: the outcome is unknown, so nothing is reported as made
      return fail(
        "UNKNOWN_OUTCOME",
        "publication outcome is unknown: inspect the directory before any retry",
      );
    }
    try {
      await io.unlink(entry(root, temporary));
      temporaryCreated = false;
      await root.sync();
    } catch {
      return fail(
        "UNKNOWN_OUTCOME",
        "publication durability is unconfirmed: inspect the directory before any retry",
      );
    }
    return {
      ok: true,
      public: {
        public_key_spki_der_base64: spki.toString("base64"),
        signer_key_id: createHash("sha256").update(spki).digest("hex"),
        key_file: name,
        attestation_inputs: P5_RELEASE_KEY_ATTESTATION_INPUTS,
        custody: {
          custodian_identity: null,
          custody_attestation: null,
          gm_host_use_authorized: null,
        },
      },
    };
  } finally {
    secret.fill(0);
    // an unpublished temporary holds a secret nobody will use: remove it when we can; a published key is never touched here
    if (temporaryCreated && !published)
      await io.unlink(entry(root, temporary)).catch(() => undefined);
    await root.close().catch(() => undefined);
  }
}

/** The one entry an operator uses: real file system, real platform. */
export function initializeP5ReleaseKey(options: {
  readonly directory: string;
  readonly keyFileName?: string;
}): Promise<P5ReleaseKeyInitResult> {
  return initializeP5ReleaseKeyWith(nodeIo, options);
}
