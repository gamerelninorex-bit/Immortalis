// P5 B1 — the operator-only release-key initializer, T1 MECHANISM ONLY. Every key made here is a THROWAWAY in a disposable 0700 directory
// under the OS temp area; no real key, custody, provisioning or attestation is created or implied, and no existing key is read.
/* eslint-disable @typescript-eslint/no-explicit-any -- the tests wrap file handles to inject faults */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createPrivateKey, createPublicKey, sign, verify } from "node:crypto";
import { constants } from "node:fs";
import {
  chmod,
  link,
  mkdir,
  mkdtemp,
  open,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  stat,
  statfs,
  symlink,
  unlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  P5_RELEASE_KEY_ATTESTATION_INPUTS,
  P5_RELEASE_KEY_DEFAULT_FILE,
  initializeP5ReleaseKey,
  initializeP5ReleaseKeyWith,
  type P5ReleaseKeyIo,
  type P5ReleaseKeyInitResult,
} from "../../packages/operator/src/p5-release-key-initializer.ts";
import { P5_ORIGINAL_PINS, p5SignerKeyId } from "../../packages/engine/src/owners/p5-profile.ts";
import { syntheticSuccessor } from "../support/p5-profile-fixture.ts";

const dirs: string[] = [];
async function owned(mode = 0o700): Promise<string> {
  const d = await mkdtemp(join(await realpath(tmpdir()), "p5-b1-keyinit-"));
  await chmod(d, mode);
  dirs.push(d);
  return d;
}
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(
    dirs.splice(0).map(async (d) => {
      await chmod(d, 0o700).catch(() => undefined);
      await rm(d, { recursive: true, force: true });
    }),
  );
});
const realIo = (over: Partial<P5ReleaseKeyIo> = {}): P5ReleaseKeyIo => ({
  platform: process.platform,
  getuid: () => process.getuid?.(),
  statfsType: async (p) => (await statfs(p)).type,
  open: (p, f, m) => open(p, f, m),
  link,
  unlink,
  ...over,
});
const codeOf = (r: P5ReleaseKeyInitResult) => (r.ok ? "OK" : r.code);
const publicOf = (r: P5ReleaseKeyInitResult) => {
  if (!r.ok) throw new Error(`expected success, got ${r.code}: ${r.detail}`);
  return r.public;
};
const hasNoPublic = (r: P5ReleaseKeyInitResult) => expect(Object.keys(r)).not.toContain("public");

describe("[controls] one dedicated Ed25519 key, owner-only, with public output only", () => {
  it("creates the key 0600 in the 0700 directory and prints only the public material and the names an attestation must be about", async () => {
    const dir = await owned();
    const out = publicOf(await initializeP5ReleaseKeyWith(realIo(), { directory: dir }));
    expect(out.key_file).toBe(P5_RELEASE_KEY_DEFAULT_FILE);
    expect(await readdir(dir)).toEqual([P5_RELEASE_KEY_DEFAULT_FILE]);
    const st = await stat(join(dir, out.key_file));
    expect(st.mode & 0o777).toBe(0o600);
    expect(st.isFile()).toBe(true);
    expect(st.uid).toBe(process.getuid?.());
    expect(st.nlink).toBe(1);

    // the public output is the canonical Ed25519 SPKI, and the id is exactly its digest under the repository's own derivation
    const spki = Buffer.from(out.public_key_spki_der_base64, "base64");
    expect(spki.length).toBe(44);
    expect(spki.toString("hex").startsWith("302a300506032b6570032100")).toBe(true);
    expect(spki.toString("base64")).toBe(out.public_key_spki_der_base64);
    expect(p5SignerKeyId(out.public_key_spki_der_base64)).toBe(out.signer_key_id);
    expect(out.signer_key_id).toMatch(/^[0-9a-f]{64}$/u);

    // the file is a real Ed25519 private key whose public half is what was printed
    const pk = createPrivateKey({
      key: await readFile(join(dir, out.key_file)),
      format: "der",
      type: "pkcs8",
    });
    expect(pk.asymmetricKeyType).toBe("ed25519");
    const pub = createPublicKey(pk).export({ format: "der", type: "spki" });
    expect(pub.equals(spki)).toBe(true);
    const sig = sign(null, Buffer.from("probe"), pk);
    expect(
      verify(
        null,
        Buffer.from("probe"),
        createPublicKey({ key: spki, format: "der", type: "spki" }),
        sig,
      ),
    ).toBe(true);
  });

  it("names exactly the authored holder, office, purpose and founding source, for a QUALIFICATION campaign, and attests nothing", async () => {
    expect(P5_RELEASE_KEY_ATTESTATION_INPUTS).toEqual({
      holder: "p5-workshop-release-holder",
      office: "p5-workshop-release-keeper",
      purpose: "P5_WORKSHOP_PICKUP_RELEASE",
      founding_source: "p5-workshop-original-founding-stipulations-v1",
      campaign_class: "QUALIFICATION",
      algorithm: "Ed25519",
    });
    expect(Object.isFrozen(P5_RELEASE_KEY_ATTESTATION_INPUTS)).toBe(true);
    // pinned against the repository's own authored identities, not restated by hand
    expect(P5_RELEASE_KEY_ATTESTATION_INPUTS.holder).toBe(P5_ORIGINAL_PINS.identity.holder);
    expect(P5_RELEASE_KEY_ATTESTATION_INPUTS.office).toBe(P5_ORIGINAL_PINS.identity.release_office);
    const doc = syntheticSuccessor();
    expect(P5_RELEASE_KEY_ATTESTATION_INPUTS.holder).toBe(doc.signer.holder);
    expect(P5_RELEASE_KEY_ATTESTATION_INPUTS.office).toBe(doc.signer.office);
    expect(P5_RELEASE_KEY_ATTESTATION_INPUTS.purpose).toBe(doc.signer.purpose);
    expect(P5_RELEASE_KEY_ATTESTATION_INPUTS.founding_source).toBe(
      doc.constitution.founding_source_id,
    );

    const dir = await owned();
    const out = publicOf(await initializeP5ReleaseKeyWith(realIo(), { directory: dir }));
    expect(out.attestation_inputs).toEqual(P5_RELEASE_KEY_ATTESTATION_INPUTS);
    // no fabricated attestation, custodian or host-use grant: every custody fact is null
    expect(out.custody).toEqual({
      custodian_identity: null,
      custody_attestation: null,
      gm_host_use_authorized: null,
    });
    expect(Object.keys(out).sort()).toEqual([
      "attestation_inputs",
      "custody",
      "key_file",
      "public_key_spki_der_base64",
      "signer_key_id",
    ]);
  });

  it("two runs make two different keys, and a custom plain file name is honoured", async () => {
    const a = await owned();
    const b = await owned();
    const x = publicOf(
      await initializeP5ReleaseKeyWith(realIo(), {
        directory: a,
        keyFileName: "release-holder.der",
      }),
    );
    const y = publicOf(await initializeP5ReleaseKeyWith(realIo(), { directory: b }));
    expect(x.key_file).toBe("release-holder.der");
    expect(x.signer_key_id).not.toBe(y.signer_key_id);
    expect(await readdir(a)).toEqual(["release-holder.der"]);
  });

  it("the real entry (real platform and file system) is the same behaviour", async () => {
    const dir = await owned();
    const out = publicOf(await initializeP5ReleaseKey({ directory: dir }));
    expect((await stat(join(dir, out.key_file))).mode & 0o777).toBe(0o600);
  });

  it("the file is 0600 whatever the process umask", async () => {
    const dir = await owned();
    let previous: number | undefined;
    try {
      previous = process.umask(0);
    } catch {
      return; // a worker thread cannot change the umask: the explicit fchmod in the code is exercised by every other test
    }
    try {
      const out = publicOf(await initializeP5ReleaseKeyWith(realIo(), { directory: dir }));
      expect((await stat(join(dir, out.key_file))).mode & 0o777).toBe(0o600);
    } finally {
      process.umask(previous);
    }
  });
});

describe("no secret leaves the function: not in the result, a refusal's detail, a thrown error or any output stream", () => {
  const leaks = async (dir: string, name: string, haystack: string) => {
    const secret = await readFile(join(dir, name));
    const seed = secret.subarray(secret.length - 32);
    for (const needle of [
      secret.toString("base64"),
      secret.toString("hex"),
      seed.toString("base64"),
      seed.toString("hex"),
      seed.toString("base64url"),
      secret.toString("base64url"),
    ])
      expect(haystack, needle.slice(0, 8)).not.toContain(needle);
  };

  it("success output, stdout and stderr and the console carry no private bytes", async () => {
    const dir = await owned();
    const writes: string[] = [];
    for (const stream of [process.stdout, process.stderr])
      vi.spyOn(stream, "write").mockImplementation(
        ((chunk: any) => (writes.push(String(chunk)), true)) as any,
      );
    for (const method of ["log", "info", "warn", "error", "debug"] as const)
      vi.spyOn(console, method).mockImplementation(
        (...args: unknown[]) => void writes.push(args.map(String).join(" ")),
      );
    const result = await initializeP5ReleaseKeyWith(realIo(), { directory: dir });
    const out = publicOf(result);
    await leaks(dir, out.key_file, JSON.stringify(result) + writes.join("\n"));
    expect(writes).toEqual([]);
  });

  it("every refusal's text is free of private bytes and names no path", async () => {
    const dir = await owned();
    const failures: P5ReleaseKeyInitResult[] = [];
    failures.push(
      await initializeP5ReleaseKeyWith(
        realIo({
          link: async () => {
            throw Object.assign(new Error(`${dir} secret?`), { code: "EIO" });
          },
        }),
        { directory: dir },
      ),
    );
    failures.push(
      await initializeP5ReleaseKeyWith(
        realIo({
          unlink: async () => {
            throw new Error(dir);
          },
        }),
        { directory: dir },
      ),
    );
    for (const f of failures) {
      expect(f.ok).toBe(false);
      const text = JSON.stringify(f);
      expect(text).not.toContain(dir);
      for (const file of await readdir(dir)) await leaks(dir, file, text);
    }
  });
});

describe("the directory must be this user's own, existing, exactly 0700, descriptor-held and free of links", () => {
  it("refuses a missing directory, a file, a symlink to a good directory and a symlinked ancestor", async () => {
    const good = await owned();
    const parent = await owned();
    await writeFile(join(parent, "file"), "x");
    await symlink(good, join(parent, "alias"));
    await mkdir(join(parent, "real"), { mode: 0o700 });
    await chmod(join(parent, "real"), 0o700);
    await symlink(join(parent, "real"), join(parent, "viaalias"));
    for (const directory of [
      join(parent, "absent"),
      join(parent, "file"),
      join(parent, "alias"),
      join(parent, "viaalias"),
      join(parent, "alias", "deeper"),
      "",
    ]) {
      const r = await initializeP5ReleaseKeyWith(realIo(), { directory });
      expect(codeOf(r), directory).toBe("UNSAFE_DIRECTORY");
      hasNoPublic(r);
    }
    expect(await readdir(good)).toEqual([]);
    expect((await readdir(parent)).sort()).toEqual(["alias", "file", "real", "viaalias"]);
    expect(await readdir(join(parent, "real"))).toEqual([]);
  });

  it("refuses every mode other than exactly 0700", async () => {
    for (const mode of [
      0o755, 0o750, 0o770, 0o777, 0o701, 0o710, 0o707, 0o500, 0o300, 0o600, 0o1700, 0o2700,
    ]) {
      const dir = await owned(mode);
      const r = await initializeP5ReleaseKeyWith(realIo(), { directory: dir });
      expect(codeOf(r), mode.toString(8)).toBe("UNSAFE_DIRECTORY");
      await chmod(dir, 0o700);
      expect(await readdir(dir)).toEqual([]);
    }
  });

  it("refuses a directory the caller does not own (wrong effective user) and an unknown user", async () => {
    const dir = await owned();
    const uid = process.getuid?.() ?? 0;
    for (const getuid of [() => uid + 1, () => (0 === uid ? 1 : 0), () => undefined]) {
      const r = await initializeP5ReleaseKeyWith(realIo({ getuid }), { directory: dir });
      expect(codeOf(r)).toBe("UNSAFE_DIRECTORY");
    }
    expect(await readdir(dir)).toEqual([]);
  });

  it("refuses a platform without the Linux descriptor filesystem, whether named or detected", async () => {
    const dir = await owned();
    expect(
      codeOf(await initializeP5ReleaseKeyWith(realIo({ platform: "darwin" }), { directory: dir })),
    ).toBe("UNSUPPORTED_PLATFORM");
    expect(
      codeOf(await initializeP5ReleaseKeyWith(realIo({ platform: "win32" }), { directory: dir })),
    ).toBe("UNSUPPORTED_PLATFORM");
    expect(
      codeOf(
        await initializeP5ReleaseKeyWith(realIo({ statfsType: async () => 0x1234 }), {
          directory: dir,
        }),
      ),
    ).toBe("UNSAFE_DIRECTORY");
    expect(
      codeOf(
        await initializeP5ReleaseKeyWith(
          realIo({
            statfsType: async () => {
              throw new Error("no procfs");
            },
          }),
          { directory: dir },
        ),
      ),
    ).toBe("UNSAFE_DIRECTORY");
    expect(await readdir(dir)).toEqual([]);
  });

  it("refuses names that are not one plain file name", async () => {
    const dir = await owned();
    for (const keyFileName of [
      "",
      ".",
      "..",
      "../x",
      "a/b",
      "/abs",
      ".hidden",
      "a b",
      "a\nb",
      "x.tmp",
      "k".repeat(97),
      "ünï",
      "-x\0",
    ]) {
      const r = await initializeP5ReleaseKeyWith(realIo(), { directory: dir, keyFileName });
      expect(codeOf(r), JSON.stringify(keyFileName)).toBe("INVALID_FILE_NAME");
    }
    expect(await readdir(dir)).toEqual([]);
  });

  it("replacing the directory's name or an ancestor after the check changes nothing: the held directory receives the key", async () => {
    const parent = await owned();
    const target = join(parent, "keys");
    const moved = join(parent, "moved");
    await mkdir(target, { mode: 0o700 });
    await chmod(target, 0o700);
    const r = await initializeP5ReleaseKeyWith(
      realIo({
        link: async (from, to) => {
          await rename(target, moved);
          await mkdir(target, { mode: 0o700 });
          await symlink("/", join(target, "trap"));
          return link(from, to);
        },
      }),
      { directory: target },
    );
    const out = publicOf(r);
    expect(await readdir(target)).toEqual(["trap"]);
    expect(await readdir(moved)).toEqual([out.key_file]);
    expect((await stat(join(moved, out.key_file))).mode & 0o777).toBe(0o600);
  });
});

describe("never overwrites, and fails closed whenever an outcome cannot be established", () => {
  it("refuses an existing file, a dangling symlink and a symlink to a file, leaving them exactly as they were", async () => {
    const dir = await owned();
    await writeFile(join(dir, P5_RELEASE_KEY_DEFAULT_FILE), "precious", { mode: 0o600 });
    const first = await initializeP5ReleaseKeyWith(realIo(), { directory: dir });
    expect(codeOf(first)).toBe("ALREADY_EXISTS");
    hasNoPublic(first);
    expect(await readFile(join(dir, P5_RELEASE_KEY_DEFAULT_FILE), "utf8")).toBe("precious");

    await writeFile(join(dir, "target"), "other secret");
    await symlink("target", join(dir, "linked.der"));
    await symlink("/nonexistent/place", join(dir, "dangling.der"));
    for (const keyFileName of ["linked.der", "dangling.der", "target"]) {
      const r = await initializeP5ReleaseKeyWith(realIo(), { directory: dir, keyFileName });
      expect(codeOf(r), keyFileName).toBe("ALREADY_EXISTS");
    }
    expect(await readFile(join(dir, "target"), "utf8")).toBe("other secret");
    // no temporary is left behind by any refusal
    expect((await readdir(dir)).filter((n) => n.endsWith(".tmp"))).toEqual([]);
  });

  it("concurrent calls for one name: exactly one wins, the others refuse, and the file is the winner's", async () => {
    const dir = await owned();
    const results = await Promise.all(
      Array.from({ length: 8 }, () => initializeP5ReleaseKeyWith(realIo(), { directory: dir })),
    );
    const ok = results.filter((r) => r.ok);
    expect(ok.length).toBe(1);
    expect(results.filter((r) => !r.ok).map(codeOf)).toEqual(Array(7).fill("ALREADY_EXISTS"));
    expect(await readdir(dir)).toEqual([P5_RELEASE_KEY_DEFAULT_FILE]);
    const winner = publicOf(ok[0]!);
    const pk = createPrivateKey({
      key: await readFile(join(dir, winner.key_file)),
      format: "der",
      type: "pkcs8",
    });
    expect(createPublicKey(pk).export({ format: "der", type: "spki" }).toString("base64")).toBe(
      winner.public_key_spki_der_base64,
    );
  });

  it("concurrent calls for different names all succeed with different keys in one directory", async () => {
    const dir = await owned();
    const results = await Promise.all(
      ["a.der", "b.der", "c.der"].map((keyFileName) =>
        initializeP5ReleaseKeyWith(realIo(), { directory: dir, keyFileName }),
      ),
    );
    expect(new Set(results.map((r) => publicOf(r).signer_key_id)).size).toBe(3);
    expect((await readdir(dir)).sort()).toEqual(["a.der", "b.der", "c.der"]);
  });

  it("an interrupted write publishes nothing, returns no public material and removes its temporary", async () => {
    const dir = await owned();
    const r = await initializeP5ReleaseKeyWith(
      realIo({
        open: async (p, f, m) => {
          const handle = await open(p, f, m);
          if (p.endsWith(".tmp"))
            handle.writeFile = (async () => {
              await handle.write(Buffer.from("partial"));
              throw Object.assign(new Error("test interrupted write"), { code: "EIO" });
            }) as any;
          return handle;
        },
      }),
      { directory: dir },
    );
    expect(codeOf(r)).toBe("NOT_PUBLISHED");
    hasNoPublic(r);
    expect(await readdir(dir)).toEqual([]);
  });

  it("a temporary that cannot be created exclusively, or whose mode is not 0600, publishes nothing", async () => {
    const dir = await owned();
    const exists = await initializeP5ReleaseKeyWith(
      realIo({
        open: async (p, f, m) =>
          p.endsWith(".tmp")
            ? Promise.reject(Object.assign(new Error("exists"), { code: "EEXIST" }))
            : open(p, f, m),
      }),
      { directory: dir },
    );
    expect(codeOf(exists)).toBe("NOT_PUBLISHED");
    const wrongMode = await initializeP5ReleaseKeyWith(
      realIo({
        open: async (p, f, m) => {
          const handle = await open(p, f, m);
          if (p.endsWith(".tmp")) {
            handle.chmod = (async () => undefined) as any;
            handle.stat = (async () => ({ mode: 0o100644 })) as any;
          }
          return handle;
        },
      }),
      { directory: dir },
    );
    expect(codeOf(wrongMode)).toBe("NOT_PUBLISHED");
    hasNoPublic(wrongMode);
    expect(await readdir(dir)).toEqual([]);
  });

  it("opens the temporary exclusively, without following links, and 0600", async () => {
    const dir = await owned();
    const seen: { path: string; flags: number; mode: number | undefined }[] = [];
    await initializeP5ReleaseKeyWith(
      realIo({ open: (p, f, m) => (seen.push({ path: p, flags: f, mode: m }), open(p, f, m)) }),
      { directory: dir },
    );
    const tmp = seen.find((s) => s.path.endsWith(".tmp"))!;
    expect(tmp.mode).toBe(0o600);
    expect(tmp.flags & constants.O_EXCL).toBe(constants.O_EXCL);
    expect(tmp.flags & constants.O_CREAT).toBe(constants.O_CREAT);
    expect(tmp.flags & constants.O_NOFOLLOW).toBe(constants.O_NOFOLLOW);
    // every directory component is opened as a directory without following links
    for (const s of seen.filter((x) => !x.path.endsWith(".tmp"))) {
      expect(s.flags & constants.O_DIRECTORY).toBe(constants.O_DIRECTORY);
      expect(s.flags & constants.O_NOFOLLOW).toBe(constants.O_NOFOLLOW);
    }
    // the temporary is addressed through the held descriptor, never by the operator's path
    expect(tmp.path.startsWith("/proc/self/fd/")).toBe(true);
    expect(tmp.path).not.toContain(dir);
  });

  it("a link whose outcome is unknown, or a cleanup or sync that fails after publication, returns NO public material", async () => {
    for (const make of [
      () =>
        realIo({
          link: async (a, b) => {
            await link(a, b);
            throw Object.assign(new Error("lost ack"), { code: "EIO" });
          },
        }),
      () =>
        realIo({
          link: async () => {
            throw Object.assign(new Error("lost"), { code: "EIO" });
          },
        }),
      () =>
        realIo({
          unlink: async () => {
            throw Object.assign(new Error("cannot clean"), { code: "EIO" });
          },
        }),
    ]) {
      const dir = await owned();
      const r = await initializeP5ReleaseKeyWith(make(), { directory: dir });
      expect(codeOf(r)).toBe("UNKNOWN_OUTCOME");
      hasNoPublic(r);
      expect(JSON.stringify(r)).not.toMatch(/MC4CAQ|302a3005/u);
    }
  });

  it("an unpublished temporary secret is removed when it can be, and a published key is never removed", async () => {
    const dir = await owned();
    const r = await initializeP5ReleaseKeyWith(
      realIo({
        link: async () => {
          throw Object.assign(new Error("denied"), { code: "EACCES" });
        },
      }),
      { directory: dir },
    );
    expect(codeOf(r)).toBe("UNKNOWN_OUTCOME");
    expect(await readdir(dir)).toEqual([]);
    const done = publicOf(await initializeP5ReleaseKeyWith(realIo(), { directory: dir }));
    const before = await readFile(join(dir, done.key_file));
    const again = await initializeP5ReleaseKeyWith(
      realIo({
        unlink: async () => {
          throw new Error("x");
        },
      }),
      { directory: dir },
    );
    expect(codeOf(again)).toBe("ALREADY_EXISTS");
    expect((await readFile(join(dir, done.key_file))).equals(before)).toBe(true);
  });
});

describe("the manual command", () => {
  const run = promisify(execFile);
  const bin = join(process.cwd(), "packages/operator/src/p5-release-key-init-bin.ts");
  const node = (args: string[]) =>
    run(
      process.execPath,
      ["--disable-warning=ExperimentalWarning", "--experimental-strip-types", bin, ...args],
      { cwd: process.cwd() },
    ).then(
      (r) => ({ code: 0, stdout: r.stdout, stderr: r.stderr }),
      (e) => ({ code: e.code as number, stdout: String(e.stdout), stderr: String(e.stderr) }),
    );

  it("prints public JSON only, after an explicit confirmation flag and an existing 0700 directory", async () => {
    const dir = await owned();
    const r = await node(["--confirm-manual-operator-invocation", dir]);
    expect(r.code, r.stderr).toBe(0);
    const out = JSON.parse(r.stdout);
    expect(Object.keys(out).sort()).toEqual([
      "attestation_inputs",
      "custody",
      "key_file",
      "public_key_spki_der_base64",
      "signer_key_id",
    ]);
    expect(p5SignerKeyId(out.public_key_spki_der_base64)).toBe(out.signer_key_id);
    const secret = await readFile(join(dir, out.key_file));
    expect(r.stdout + r.stderr).not.toContain(secret.toString("base64"));
    expect(r.stdout + r.stderr).not.toContain(secret.toString("hex"));
    expect((await stat(join(dir, out.key_file))).mode & 0o777).toBe(0o600);
  });

  it("does nothing without the confirmation flag, with extra arguments, or without a directory (exit 2), and exits 1 on a refusal", async () => {
    const dir = await owned();
    for (const args of [
      [],
      [dir],
      ["--confirm", dir],
      ["--confirm-manual-operator-invocation"],
      ["--confirm-manual-operator-invocation", dir, "extra"],
    ]) {
      const r = await node(args);
      expect(r.code, args.join(" ")).toBe(2);
      expect(r.stdout).toBe("");
    }
    expect(await readdir(dir)).toEqual([]);
    const loose = await owned(0o755);
    const refused = await node(["--confirm-manual-operator-invocation", loose]);
    expect(refused.code).toBe(1);
    expect(refused.stdout).toBe("");
    expect(refused.stderr).toContain("UNSAFE_DIRECTORY");
    expect(refused.stderr).not.toContain(loose);
  });
});
