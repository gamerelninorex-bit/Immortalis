// P5 B1 — the V2 retained-original archive of release originals: format, refusals, fault injection and lookup cost. T1 MECHANISM ONLY.
//
// The V1 format and read path are additive-only untouched (their own suite, `b3-workshop-retained-originals.test.ts`, runs unchanged, and the
// source conformance test proves the V1 body is byte-for-byte what it was). This file proves what V2 adds. Every original is a DISPOSABLE
// exercise signed by a throwaway key; the public material kept beside them is a record, never trust.
/* eslint-disable @typescript-eslint/no-explicit-any -- the tests tamper with raw manifests */
import {
  chmod,
  link,
  mkdtemp,
  open,
  readFile,
  readdir,
  realpath,
  rm,
  stat,
  statfs,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canonicalJson } from "@immortalis/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  WorkshopArchiveError,
  openWorkshopArchive,
  openWorkshopReleaseArchive,
  publishWorkshopArchive,
  publishWorkshopReleaseArchive,
  type WorkshopReleasePublicMaterial,
} from "../../packages/engine/host-storage/workshop-retained-originals.ts";
import { sha256Bytes } from "../../packages/engine/src/initial-setup/identity.ts";
import {
  B1_CAMPAIGN,
  B1_PROFILE,
  disposableKey,
  rawIssue,
  rawRevoke,
  signRaw,
  type DisposableKey,
  type SignedOriginal,
} from "../support/p5-b1-release-fixture.ts";

vi.mock("node:fs/promises", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs/promises")>();
  return { ...fs, link: vi.fn(fs.link), open: vi.fn(fs.open), statfs: vi.fn(fs.statfs) };
});
const realFs = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
const directories: string[] = [];
async function privateDirectory(): Promise<string> {
  const d = await mkdtemp(join(await realpath(tmpdir()), "p5-b1-archive-"));
  directories.push(d);
  return d;
}
afterEach(async () => {
  vi.resetAllMocks();
  await Promise.all(directories.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

const SCOPE = { campaign_id: B1_CAMPAIGN, profile_raw_sha256: B1_PROFILE.raw_sha256 };
const input = (o: SignedOriginal) => ({ bytes: o.bytes, signature: o.signature });
const material = (
  k: DisposableKey,
  over: Partial<WorkshopReleasePublicMaterial> = {},
): WorkshopReleasePublicMaterial => ({
  public_key_spki_der_base64: k.spkiBase64,
  signer_key_id: k.keyId,
  holder_id: "p5-workshop-release-holder",
  office_id: "p5-workshop-release-keeper",
  purpose: "P5_WORKSHOP_PICKUP_RELEASE",
  profile_id: B1_PROFILE.profile_id,
  profile_raw_sha256: B1_PROFILE.raw_sha256,
  original_source_id: "p5-workshop-original-founding-stipulations-v1",
  ...over,
});
const without = (o: Record<string, unknown>, key: string) =>
  Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));
function pair() {
  const k = disposableKey();
  const issue = signRaw(k, rawIssue(k));
  const revoke = signRaw(k, rawRevoke(k, issue.sha256));
  return { k, issue, revoke };
}
const unrelated = (k: DisposableKey, i: number) => {
  const raw = rawIssue(k);
  raw.campaign_id = `fixture:p5-q13:unrelated-${i}`;
  raw.act_id = `p5-b1-unrelated-act-${i}`;
  return input(signRaw(k, raw));
};

describe("V2 is a separate, strict, canonical format; V1 and V2 never read each other", () => {
  it("publishes a content-addressed canonical snapshot that a cold reopen serves, with defensive copies", async () => {
    const { k, issue, revoke } = pair();
    const directory = await privateDirectory();
    const digest = await publishWorkshopReleaseArchive(
      directory,
      [input(revoke), input(issue)],
      [material(k)],
    );
    const file = await readFile(join(directory, `${digest}.json`));
    expect(sha256Bytes(file)).toBe(digest);
    const parsed = JSON.parse(file.toString("utf8"));
    expect(Object.keys(parsed)).toEqual([
      "family",
      "originals",
      "public_verification_material",
      "version",
    ]);
    expect(parsed.version).toBe(2);
    expect(parsed.family).toBe("P5_WORKSHOP_PICKUP_RELEASE");
    expect(file.toString("utf8")).toBe(canonicalJson(parsed));
    expect(parsed.originals.map((o: any) => o.ref)).toEqual([issue.sha256, revoke.sha256].sort());
    expect((await stat(join(directory, `${digest}.json`))).mode & 0o777).toBe(0o600);

    const archive = await openWorkshopReleaseArchive(directory, digest);
    expect(archive.snapshotSha256).toBe(digest);
    const read = archive.readRelease(issue.sha256)!;
    expect(Buffer.from(read.bytes).equals(issue.bytes)).toBe(true);
    expect(Buffer.from(read.signature).equals(issue.signature)).toBe(true);
    read.bytes[0] = (read.bytes[0] ?? 0) ^ 0xff;
    read.signature[0] = (read.signature[0] ?? 0) ^ 0xff;
    expect(Buffer.from(archive.readRelease(issue.sha256)!.bytes).equals(issue.bytes)).toBe(true);
    expect(archive.readRelease("0".repeat(64))).toBeUndefined();
    const m = archive.readPublicVerificationMaterial();
    expect(m).toEqual([material(k)]);
    (m[0] as any).holder_id = "mutated";
    expect(archive.readPublicVerificationMaterial()).toEqual([material(k)]);
    expect(Object.isFrozen(archive)).toBe(true);
  });

  it("an empty V2 archive is valid and answers every lookup with nothing", async () => {
    const directory = await privateDirectory();
    const digest = await publishWorkshopReleaseArchive(directory, []);
    const archive = await openWorkshopReleaseArchive(directory, digest);
    expect(archive.releaseByAct(SCOPE, "any")).toEqual([]);
    expect(archive.releaseByDigest(SCOPE, "a".repeat(64))).toEqual([]);
    expect(archive.readPublicVerificationMaterial()).toEqual([]);
  });

  it("the V1 reader refuses a V2 snapshot and the V2 reader refuses a V1 snapshot", async () => {
    const { k, issue } = pair();
    const v2dir = await privateDirectory();
    const v2 = await publishWorkshopReleaseArchive(v2dir, [input(issue)], [material(k)]);
    await expect(openWorkshopArchive(v2dir, v2)).rejects.toBeInstanceOf(WorkshopArchiveError);
    const v1dir = await privateDirectory();
    const v1 = await publishWorkshopArchive(v1dir, []);
    await expect(openWorkshopReleaseArchive(v1dir, v1)).rejects.toBeInstanceOf(
      WorkshopArchiveError,
    );
    // the V1 bytes of an empty corpus are exactly as the V1 writer has always produced them
    expect((await readFile(join(v1dir, `${v1}.json`))).toString("utf8")).toBe(
      canonicalJson({ version: 1, originals: [], public_verification_metadata: null }),
    );
  });

  it("V2 does not parse any of the five old purposes: an old-purpose original is refused at publication", async () => {
    const k = disposableKey();
    for (const purpose of [
      "GM_INITIAL",
      "C54_COVERAGE",
      "OFFICE_REVOCATION",
      "NOTICE_RECIPIENT",
      "PLAYER_CHOICE",
    ]) {
      const raw = { ...rawIssue(k), purpose };
      await expect(
        publishWorkshopReleaseArchive(await privateDirectory(), [input(signRaw(k, raw))]),
        purpose,
      ).rejects.toThrow("invalid workshop release original message");
    }
  });
});

describe("refusals: the whole archive is refused on any malformed, stale, partial, conflicting or path-unsafe state", () => {
  it("refuses every broken manifest, however small the damage", async () => {
    const { k, issue, revoke } = pair();
    const directory = await privateDirectory();
    const digest = await publishWorkshopReleaseArchive(
      directory,
      [input(issue), input(revoke)],
      [material(k)],
    );
    const valid = JSON.parse((await readFile(join(directory, `${digest}.json`))).toString("utf8"));
    const [first, second] = valid.originals;
    const badOriginal = Buffer.from("{}");
    const other = disposableKey();
    const variants: [string, string][] = [
      ["truncated", "{"],
      ["wrong version", canonicalJson({ ...valid, version: 3 })],
      ["V1 version", canonicalJson({ ...valid, version: 1 })],
      ["wrong family", canonicalJson({ ...valid, family: "GM_INITIAL" })],
      ["missing family", canonicalJson(without(valid, "family"))],
      ["extra field", canonicalJson({ ...valid, extra: 1 })],
      ["missing material", canonicalJson(without(valid, "public_verification_material"))],
      ["duplicate original", canonicalJson({ ...valid, originals: [first, first] })],
      ["unsorted originals", canonicalJson({ ...valid, originals: [second, first] })],
      [
        "bytes of another ref",
        canonicalJson({ ...valid, originals: [{ ...first, bytes: second.bytes }] }),
      ],
      [
        "short signature",
        canonicalJson({ ...valid, originals: [{ ...first, signature: "AA==" }] }),
      ],
      ["bad base64", canonicalJson({ ...valid, originals: [{ ...first, signature: "bad!" }] })],
      ["extra original field", canonicalJson({ ...valid, originals: [{ ...first, note: "x" }] })],
      [
        "malformed original",
        canonicalJson({
          ...valid,
          originals: [
            {
              ref: sha256Bytes(badOriginal),
              bytes: badOriginal.toString("base64"),
              signature: first.signature,
            },
          ],
        }),
      ],
      ["pretty printed", JSON.stringify(valid, null, 2)],
      [
        "material key id mismatch",
        canonicalJson({
          ...valid,
          public_verification_material: [material(k, { signer_key_id: other.keyId })],
        }),
      ],
      [
        "material wrong purpose",
        canonicalJson({
          ...valid,
          public_verification_material: [material(k, { purpose: "GM_INITIAL" as never })],
        }),
      ],
      [
        "material extra field",
        canonicalJson({ ...valid, public_verification_material: [{ ...material(k), extra: 1 }] }),
      ],
      [
        "material not a key",
        canonicalJson({
          ...valid,
          public_verification_material: [material(k, { public_key_spki_der_base64: "AAAA" })],
        }),
      ],
      [
        "material unsorted",
        canonicalJson({
          ...valid,
          public_verification_material: [material(k), material(other)].sort((a, b) =>
            canonicalJson([a.signer_key_id, a.profile_raw_sha256]) <
            canonicalJson([b.signer_key_id, b.profile_raw_sha256])
              ? 1
              : -1,
          ),
        }),
      ],
      [
        "material duplicate key and profile",
        canonicalJson({
          ...valid,
          public_verification_material: [material(k), material(k, { holder_id: "x" })],
        }),
      ],
    ];
    for (const [name, text] of variants) {
      const exact = sha256Bytes(Buffer.from(text));
      await writeFile(join(directory, `${exact}.json`), text);
      await expect(openWorkshopReleaseArchive(directory, exact), name).rejects.toBeInstanceOf(
        WorkshopArchiveError,
      );
    }
    // the digest is the independently held one: a snapshot whose bytes do not hash to it is refused
    const forged = canonicalJson(valid);
    await writeFile(join(directory, `${"1".repeat(64)}.json`), forged);
    await expect(openWorkshopReleaseArchive(directory, "1".repeat(64))).rejects.toThrow(
      "digest mismatch",
    );
    await expect(openWorkshopReleaseArchive(directory, "../escape")).rejects.toThrow(
      "invalid workshop archive snapshot digest",
    );
    await expect(openWorkshopReleaseArchive(directory, "A".repeat(64))).rejects.toThrow(
      "invalid workshop archive snapshot digest",
    );
    await expect(openWorkshopReleaseArchive(directory, "2".repeat(64))).rejects.toThrow(
      "missing, unreadable or unsafe",
    );
  });

  it("refuses conflicting publication input before anything is written", async () => {
    const { k, issue } = pair();
    const other = disposableKey();
    const directory = await privateDirectory();
    await expect(
      publishWorkshopReleaseArchive(directory, [
        input(issue),
        { ...input(issue), signature: Buffer.alloc(64) },
      ]),
    ).rejects.toThrow("conflicting retained originals");
    await expect(
      publishWorkshopReleaseArchive(
        directory,
        [input(issue)],
        [material(k), material(k, { holder_id: "x" })],
      ),
    ).rejects.toThrow("conflicting public verification material");
    await expect(
      publishWorkshopReleaseArchive(
        directory,
        [input(issue)],
        [material(k, { signer_key_id: other.keyId })],
      ),
    ).rejects.toThrow("does not match its key id");
    await expect(
      publishWorkshopReleaseArchive(
        directory,
        [input(issue)],
        [{ ...material(k), extra: 1 } as never],
      ),
    ).rejects.toThrow("invalid workshop release public verification material");
    expect(await readdir(directory)).toEqual([]);
  });

  it("refuses interrupted, symlinked and unsafe locations", async () => {
    const { issue } = pair();
    const directory = await privateDirectory();
    const digest = await publishWorkshopReleaseArchive(directory, [input(issue)]);
    const path = join(directory, `${digest}.json`);
    const valid = await readFile(path);
    const other = await privateDirectory();
    await writeFile(join(other, `${digest}.interrupted.tmp`), valid);
    await expect(openWorkshopReleaseArchive(other, digest)).rejects.toThrow(
      "missing, unreadable or unsafe",
    );
    await symlink(path, join(other, `${digest}.json`));
    await expect(openWorkshopReleaseArchive(other, digest)).rejects.toThrow(
      "missing, unreadable or unsafe",
    );
    await symlink(directory, join(other, "alias"));
    await expect(openWorkshopReleaseArchive(join(other, "alias"), digest)).rejects.toThrow(
      "directory is inaccessible or unsafe",
    );
    await expect(
      publishWorkshopReleaseArchive(join(other, "alias"), [input(issue)]),
    ).rejects.toThrow("directory is inaccessible or unsafe");
    await chmod(other, 0o755);
    await expect(publishWorkshopReleaseArchive(other, [input(issue)])).rejects.toThrow(
      "directory is inaccessible or unsafe",
    );
    await expect(openWorkshopReleaseArchive(other, digest)).rejects.toThrow(
      "directory is inaccessible or unsafe",
    );
    await expect(openWorkshopReleaseArchive(join(directory, "missing"), digest)).rejects.toThrow(
      "directory is inaccessible or unsafe",
    );
  });

  it("refuses storage without the Linux descriptor filesystem and leaves nothing behind", async () => {
    const { issue } = pair();
    const directory = await privateDirectory();
    vi.mocked(statfs).mockRejectedValueOnce(new Error("missing procfs"));
    await expect(publishWorkshopReleaseArchive(directory, [input(issue)])).rejects.toThrow(
      "directory is inaccessible or unsafe",
    );
    expect(await readdir(directory)).toEqual([]);
  });
});

describe("fault injection: publication is atomic, never overwrites, and a retry only succeeds for the identical snapshot", () => {
  it("retries a lost publication acknowledgment, concurrent identical publishers converge, and a corrupt address is never overwritten", async () => {
    const { k, issue, revoke } = pair();
    const directory = await privateDirectory();
    const originals = [input(issue), input(revoke)];
    vi.mocked(link).mockImplementationOnce(async (from, to) => {
      await realFs.link(from, to);
      throw Object.assign(new Error("test lost acknowledgment"), { code: "EIO" });
    });
    await expect(
      publishWorkshopReleaseArchive(directory, originals, [material(k)]),
    ).rejects.toThrow("could not be published");
    const [left, right] = await Promise.all([
      publishWorkshopReleaseArchive(directory, originals, [material(k)]),
      publishWorkshopReleaseArchive(directory, originals, [material(k)]),
    ]);
    expect(left).toBe(right);
    expect(await readdir(directory)).toEqual([`${left}.json`]);
    const archive = await openWorkshopReleaseArchive(directory, left);
    expect(archive.releaseByAct(SCOPE, "p5-b1-act-issue-1")).toEqual([issue.sha256]);
    const address = join(directory, `${left}.json`);
    await writeFile(address, "corrupt existing address");
    await expect(
      publishWorkshopReleaseArchive(directory, originals, [material(k)]),
    ).rejects.toThrow("conflicting workshop archive snapshot");
    expect(await readFile(address, "utf8")).toBe("corrupt existing address");
  });

  it("an interrupted write leaves no published address and no readable partial snapshot", async () => {
    const { issue } = pair();
    const directory = await privateDirectory();
    vi.mocked(open).mockImplementation(async (...args: any[]) => {
      const handle = await (realFs.open as any)(...args);
      if (String(args[0]).endsWith(".tmp"))
        handle.writeFile = async () => {
          await handle.write('{"partial":');
          throw Object.assign(new Error("test interrupted write"), { code: "EIO" });
        };
      return handle;
    });
    await expect(publishWorkshopReleaseArchive(directory, [input(issue)])).rejects.toBeInstanceOf(
      WorkshopArchiveError,
    );
    expect(await readdir(directory)).toEqual([]);
    vi.mocked(open).mockImplementation(realFs.open as any);
    // a clean retry then publishes the one complete snapshot
    const digest = await publishWorkshopReleaseArchive(directory, [input(issue)]);
    expect(await readdir(directory)).toEqual([`${digest}.json`]);
  });

  it("a replaced directory name cannot redirect a held publication", async () => {
    const { issue } = pair();
    const parent = await privateDirectory();
    const target = join(parent, "archive");
    const moved = join(parent, "moved");
    await realFs.mkdir(target, { mode: 0o700 });
    await realFs.chmod(target, 0o700);
    vi.mocked(link).mockImplementationOnce(async (from, to) => {
      await realFs.rename(target, moved);
      await realFs.mkdir(target, { mode: 0o700 });
      return realFs.link(from, to);
    });
    const digest = await publishWorkshopReleaseArchive(target, [input(issue)]);
    expect(await readdir(target)).toEqual([]);
    expect((await readdir(moved)).filter((n) => n.endsWith(".json"))).toEqual([`${digest}.json`]);
    expect((await readdir(moved)).filter((n) => n.endsWith(".tmp"))).toEqual([]);
  });
});

describe("lookups return ALL matches and cost a fixed amount however many unrelated records the archive holds", () => {
  it("returns every original of a scoped act identity and none outside the scope, and never chooses", async () => {
    const k = disposableKey();
    const a = signRaw(k, rawIssue(k));
    const raw = rawIssue(k);
    raw.basis.journal_revision += 1;
    const b = signRaw(k, raw);
    const otherCampaign = rawIssue(k);
    otherCampaign.campaign_id = "fixture:p5-q13:elsewhere";
    const c = signRaw(k, otherCampaign);
    const otherProfile = rawIssue(k);
    otherProfile.profile.raw_sha256 = "b".repeat(64);
    const d = signRaw(k, otherProfile);
    const directory = await privateDirectory();
    const digest = await publishWorkshopReleaseArchive(directory, [a, b, c, d].map(input));
    const archive = await openWorkshopReleaseArchive(directory, digest);
    expect([...archive.releaseByAct(SCOPE, "p5-b1-act-issue-1")].sort()).toEqual(
      [a.sha256, b.sha256].sort(),
    );
    expect(
      archive.releaseByAct(
        { ...SCOPE, campaign_id: "fixture:p5-q13:elsewhere" },
        "p5-b1-act-issue-1",
      ),
    ).toEqual([c.sha256]);
    expect(
      archive.releaseByAct({ ...SCOPE, profile_raw_sha256: "b".repeat(64) }, "p5-b1-act-issue-1"),
    ).toEqual([d.sha256]);
    for (const [o, own] of [
      [a, SCOPE],
      [c, { ...SCOPE, campaign_id: "fixture:p5-q13:elsewhere" }],
      [d, { ...SCOPE, profile_raw_sha256: "b".repeat(64) }],
    ] as const) {
      expect(archive.releaseByDigest(own, o.sha256)).toEqual([o.sha256]);
      // never found through another scope
      expect(
        archive.releaseByDigest(
          { campaign_id: "fixture:p5-q13:none", profile_raw_sha256: SCOPE.profile_raw_sha256 },
          o.sha256,
        ),
      ).toEqual([]);
    }
  });

  it("keeps candidate work fixed as unrelated archive records grow (retained regression counters)", async () => {
    const { k, issue, revoke } = pair();
    const directory = await privateDirectory();
    const measurements: object[] = [];
    let baseline: ReturnType<typeof counterSample> | undefined;
    const counterSample = (archive: Awaited<ReturnType<typeof openWorkshopReleaseArchive>>) => {
      const before = archive.counters();
      for (let i = 0; i < 100; i++) {
        expect(archive.releaseByDigest(SCOPE, issue.sha256)).toEqual([issue.sha256]);
        expect(archive.releaseByAct(SCOPE, "p5-b1-act-revoke-1")).toEqual([revoke.sha256]);
        expect(archive.readRelease(issue.sha256)!.bytes.length).toBe(issue.bytes.length);
      }
      const after = archive.counters();
      return {
        lookups: after.lookups - before.lookups,
        index_probes: after.index_probes - before.index_probes,
        candidates_returned: after.candidates_returned - before.candidates_returned,
        bytes_copied: after.bytes_copied - before.bytes_copied,
      };
    };
    for (const grown of [0, 128, 512]) {
      const records = [
        input(issue),
        input(revoke),
        ...Array.from({ length: grown }, (_, i) => unrelated(k, i)),
      ];
      const start = performance.now();
      const digest = await publishWorkshopReleaseArchive(directory, records, [material(k)]);
      const published = performance.now();
      const archive = await openWorkshopReleaseArchive(directory, digest);
      const opened = performance.now();
      const work = counterSample(archive);
      const lookupMs = performance.now() - opened;
      baseline ??= work;
      // the counters are EXACT and independent of the number of unrelated records
      expect(work).toEqual(baseline);
      expect(work).toEqual({
        lookups: 200,
        index_probes: 300,
        candidates_returned: 200,
        bytes_copied: 100 * (issue.bytes.length + issue.signature.length),
      });
      measurements.push({
        unrelated: grown,
        records: records.length,
        snapshotBytes: (await stat(join(directory, `${digest}.json`))).size,
        publishMs: Number((published - start).toFixed(2)),
        reopenMs: Number((opened - published).toFixed(2)),
        lookupMs: Number(lookupMs.toFixed(2)),
        ...work,
      });
    }
    console.info(
      "P5-B1 local release-archive evidence (100 digest + 100 act + 100 read calls per row)",
      JSON.stringify(measurements),
    );
  });
});
