// P5 B1 — the default-deny release authenticator, T1 MECHANISM ONLY (bounded, pre-adoption).
//
// Every original here is a DISPOSABLE exercise signed by a throwaway in-memory key under a labelled `fixture:p5-q13:` campaign, published
// through the real V2 archive, REOPENED cold, looked up by exact digest and by scoped act identity, and verified by the dedicated
// verifier. A pass is plumbing evidence only: no profile was adopted, no holder exists, no commit produced a receipt, and the adoption
// table is EMPTY. Nothing here is an original exercise, a qualification, or authority, and a fixture pass is branded noncanonical.
/* eslint-disable @typescript-eslint/no-explicit-any -- the tests tamper with raw signed messages */
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtemp, readFile, readdir, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  WorkshopReleaseMessageSchema,
  canonicalJson,
  gipWorkshopPickupReleaseKey,
} from "@immortalis/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  WorkshopArchiveError,
  openWorkshopReleaseArchive,
  publishWorkshopReleaseArchive,
  type OpenWorkshopReleaseArchive,
} from "../../packages/engine/host-storage/workshop-retained-originals.ts";
import { sha256Canonical } from "../../packages/engine/src/hash.ts";
import { sha256Bytes } from "../../packages/engine/src/initial-setup/identity.ts";
import { P5_ADOPTION_TABLE } from "../../packages/engine/src/owners/p5-profile.ts";
import {
  fixtureReleaseAuthentication,
  productionReleaseAuthentication,
  type ReleaseAuthResult,
  type ReleaseWitnesses,
  type WorkshopReleaseRetainedOriginals,
} from "../../packages/engine/src/owners/p5-release-auth.ts";
import {
  B1_CAMPAIGN,
  B1_POLICY,
  B1_PROFILE,
  disposableKey,
  fixtureConstitution,
  fixtureTrust,
  materialOf,
  rawIssue,
  releaseMaterial,
  rawRevoke,
  signRaw,
  witnessesFor,
  type DisposableKey,
  type Raw,
  type SignedOriginal,
} from "../support/p5-b1-release-fixture.ts";
import { S1_OPERATION, S1_WORLD } from "../support/p5-s1-release-fixture.ts";

const directories: string[] = [];
afterEach(async () => {
  await Promise.all(directories.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});
async function privateDirectory(): Promise<string> {
  const d = await mkdtemp(join(await realpath(tmpdir()), "p5-b1-release-"));
  directories.push(d); // mkdtemp creates the directory 0700
  return d;
}
const clone = <T>(v: T): T => structuredClone(v);
const stable = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** The real round trip: publish through the archive, reopen COLD from disk by the independently held snapshot digest. */
async function reopened(
  originals: readonly (Pick<SignedOriginal, "bytes" | "signature"> & {
    readonly material?: SignedOriginal["material"];
  })[],
): Promise<{ archive: OpenWorkshopReleaseArchive; directory: string; snapshot: string }> {
  const directory = await privateDirectory();
  const snapshot = await publishWorkshopReleaseArchive(
    directory,
    originals.map((o) => ({ bytes: o.bytes, signature: o.signature })),
    materialOf(originals),
  );
  return { archive: await openWorkshopReleaseArchive(directory, snapshot), directory, snapshot };
}
function verifier(
  k: DisposableKey,
  retained: WorkshopReleaseRetainedOriginals,
  policy = B1_POLICY,
) {
  const made = fixtureReleaseAuthentication(fixtureTrust(k), retained, policy as never);
  if (!made.ok) throw new Error(`fixture authenticator refused: ${made.code} ${made.detail}`);
  return made.authenticator;
}
const code = (r: ReleaseAuthResult) => (r.ok ? "OK" : r.code);

/** A store that serves arbitrary bytes, for what the real archive refuses at publication (so the VERIFIER's own refusal is exercised). */
function stubStore(
  entries: { bytes: Uint8Array; signature: Uint8Array; scopeOk?: boolean }[],
  over: Partial<WorkshopReleaseRetainedOriginals> = {},
): WorkshopReleaseRetainedOriginals {
  const byRef = new Map(entries.map((e) => [sha256Bytes(e.bytes), e]));
  return {
    readRelease: (ref) => byRef.get(ref),
    releaseByDigest: (_s, d) => (byRef.has(d) ? [d] : []),
    releaseByAct: (_s, id) =>
      [...byRef.entries()]
        .filter(([, e]) => {
          try {
            return JSON.parse(Buffer.from(e.bytes).toString("utf8")).act_id === id;
          } catch {
            return false;
          }
        })
        .map(([ref]) => ref),
    ...over,
  };
}
/** a raw message whose bytes are NOT checked by the archive's schema: the bytes are exactly what the caller says */
const rawBytes = (k: DisposableKey, text: string) => {
  const bytes = Buffer.from(text, "utf8");
  return { bytes, signature: sign(null, bytes, k.privateKey) };
};

describe("[controls] a real signed ISSUE and REVOKE survive publish → cold reopen → lookup → dedicated verification", () => {
  it("authenticates the ISSUE, then the REVOKE together with the original ISSUE it names, and labels both noncanonical", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const revoke = signRaw(k, rawRevoke(k, issue.sha256));
    const { archive } = await reopened([issue, revoke]);
    // two witness sets: the ISSUE at its own original cut, the REVOKE at its own (current) cut, carrying the ISSUE's original cut inside
    const wi = witnessesFor(issue.raw);
    const w = witnessesFor(issue.raw, revoke.raw);
    expect(wi.basis).not.toEqual(w.basis);
    const auth = verifier(k, archive);

    const a = auth.authenticate("ISSUE", issue.sha256, wi);
    expect(a.ok, JSON.stringify(a)).toBe(true);
    if (!a.ok) return;
    expect(a.match).toMatchObject({
      origin: "FIXTURE_NONCANONICAL",
      act: "ISSUE",
      message_sha256: issue.sha256,
      claims: "CRYPTOGRAPHIC_AND_TYPED_SCOPE_MATCH_ONLY",
      qualifies: false,
    });
    expect(a.match.issue).toBeUndefined();
    expect(a.match.message.act_id).toBe("p5-b1-act-issue-1");

    const b = auth.authenticate("REVOKE", revoke.sha256, w);
    expect(b.ok, JSON.stringify(b)).toBe(true);
    if (!b.ok) return;
    expect(b.match.act).toBe("REVOKE");
    expect(b.match.qualifies).toBe(false);
    expect(b.match.issue?.message_sha256).toBe(issue.sha256);
    expect(b.match.issue?.act).toBe("ISSUE");
    expect(auth.origin).toBe("FIXTURE_NONCANONICAL");
  });

  it("derives the digest from the exact retained bytes: the signed payload carries no self-hash and no receipt of its own commit", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    expect(issue.sha256).toBe(sha256Bytes(issue.bytes));
    expect(Object.keys(issue.raw)).not.toContain("message_sha256");
    expect(Object.keys(issue.raw)).not.toContain("source_receipt");
    expect(issue.bytes.toString("utf8")).toBe(canonicalJson(issue.raw));
  });

  it("returns a deeply frozen, detached result: a caller cannot alter what the verifier concluded or the retained archive", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const { archive } = await reopened([issue]);
    const r = verifier(k, archive).authenticate("ISSUE", issue.sha256, witnessesFor(issue.raw));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(Object.isFrozen(r.match)).toBe(true);
    expect(Object.isFrozen(r.match.message)).toBe(true);
    expect(Object.isFrozen(r.match.message.scope)).toBe(true);
    expect(() => {
      (r.match.message.scope.pc as any).pc_id = "someone-else";
    }).toThrow();
    // the retained bytes are unaffected by anything done with a previous read
    const first = archive.readRelease(issue.sha256)!;
    first.bytes[0] = 0;
    expect(Buffer.from(archive.readRelease(issue.sha256)!.bytes).equals(issue.bytes)).toBe(true);
  });

  it("an exact retry publishes the identical snapshot, changes no file, and verifies the same", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const revoke = signRaw(k, rawRevoke(k, issue.sha256));
    const directory = await privateDirectory();
    const input = [issue, revoke].map((o) => ({ bytes: o.bytes, signature: o.signature }));
    const first = await publishWorkshopReleaseArchive(
      directory,
      input,
      materialOf([issue, revoke]),
    );
    const filesBefore = await readdir(directory);
    const bytesBefore = await readFile(join(directory, `${first}.json`));
    // retry, and the same set in the other order: one content address
    const second = await publishWorkshopReleaseArchive(
      directory,
      input,
      materialOf([issue, revoke]),
    );
    const third = await publishWorkshopReleaseArchive(
      directory,
      [...input].reverse(),
      materialOf([issue, revoke]),
    );
    expect(second).toBe(first);
    expect(third).toBe(first);
    expect(await readdir(directory)).toEqual(filesBefore);
    expect((await readFile(join(directory, `${first}.json`))).equals(bytesBefore)).toBe(true);
    const archive = await openWorkshopReleaseArchive(directory, first);
    expect(
      verifier(k, archive).authenticate("ISSUE", issue.sha256, witnessesFor(issue.raw)).ok,
    ).toBe(true);
  });

  it("a lookup by act identity returns the one original, scoped to its own campaign and profile", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const { archive } = await reopened([issue]);
    const scope = { campaign_id: B1_CAMPAIGN, profile_raw_sha256: B1_PROFILE.raw_sha256 };
    expect(archive.releaseByAct(scope, "p5-b1-act-issue-1")).toEqual([issue.sha256]);
    expect(archive.releaseByDigest(scope, issue.sha256)).toEqual([issue.sha256]);
    expect(
      archive.releaseByAct({ ...scope, campaign_id: "fixture:p5-q13:other" }, "p5-b1-act-issue-1"),
    ).toEqual([]);
    expect(
      archive.releaseByAct({ ...scope, profile_raw_sha256: "b".repeat(64) }, "p5-b1-act-issue-1"),
    ).toEqual([]);
    expect(
      archive.releaseByDigest({ ...scope, campaign_id: "fixture:p5-q13:other" }, issue.sha256),
    ).toEqual([]);
    expect(archive.releaseByDigest(scope, "0".repeat(64))).toEqual([]);
  });
});

describe("DEFAULT DENY: the production gate refuses every campaign while the adoption table is empty, before any archive access", () => {
  const spy = () => {
    const calls: string[] = [];
    const retained: WorkshopReleaseRetainedOriginals = {
      readRelease: (r) => (calls.push(`read:${r}`), undefined),
      releaseByDigest: (_s, d) => (calls.push(`digest:${d}`), []),
      releaseByAct: (_s, a) => (calls.push(`act:${a}`), []),
    };
    return { calls, retained };
  };

  it("the adoption table is empty in this build", () => {
    expect(Object.keys(P5_ADOPTION_TABLE)).toEqual([]);
    expect(Object.isFrozen(P5_ADOPTION_TABLE)).toBe(true);
  });

  it("refuses a would-be adopted identity, with or without bytes, and never touches the archive", () => {
    const { calls, retained } = spy();
    for (const id of [
      `p5-opening:workshop-opening-p5-glassbell-v1:${"a".repeat(64)}`,
      `p5-opening:${B1_PROFILE.profile_id}:${B1_PROFILE.raw_sha256}`,
      "any-campaign",
      "",
    ])
      for (const bytes of [undefined, Buffer.from("{}")]) {
        const r = productionReleaseAuthentication(id, bytes, retained, B1_POLICY as never);
        expect(r.ok, id).toBe(false);
        expect(r.ok ? "" : r.code).toBe("CAMPAIGN_NOT_ADOPTED");
      }
    expect(calls).toEqual([]);
  });

  it("a fixture identity can never be handed to the production gate, and the production gate is not the fixture gate", () => {
    const { calls, retained } = spy();
    const r = productionReleaseAuthentication(B1_CAMPAIGN, undefined, retained, B1_POLICY as never);
    expect(r).toMatchObject({ ok: false, code: "FIXTURE_IDENTITY_FORBIDDEN" });
    expect(calls).toEqual([]);
  });

  it("the fixture gate refuses every non-fixture identity: it can never mint adopted trust", () => {
    const k = disposableKey();
    const { calls, retained } = spy();
    for (const id of [
      `p5-opening:${B1_PROFILE.profile_id}:${B1_PROFILE.raw_sha256}`,
      "campaign:real",
      "FIXTURE:p5-q13:x",
      " fixture:p5-q13:x",
    ]) {
      const r = fixtureReleaseAuthentication(
        fixtureTrust(k, { campaign_id: id }),
        retained,
        B1_POLICY as never,
      );
      expect(r, id).toMatchObject({ ok: false, code: "FIXTURE_IDENTITY_REQUIRED" });
    }
    expect(calls).toEqual([]);
  });

  it("no production result can carry the adopted origin from this build: only a row-backed gate can, and there is no row", () => {
    const k = disposableKey();
    const { retained } = spy();
    const made = fixtureReleaseAuthentication(fixtureTrust(k), retained, B1_POLICY as never);
    expect(made.ok && made.authenticator.origin).toBe("FIXTURE_NONCANONICAL");
  });
});

describe("the fixture trust must be strict, consistent and a real Ed25519 key", () => {
  const retained = stubStore([]);
  const refuses = (over: Parameters<typeof fixtureTrust>[1], k = disposableKey()) =>
    fixtureReleaseAuthentication(fixtureTrust(k, over), retained, B1_POLICY as never);

  it("refuses a key that is not the constitution's signer, a key id that is not the SPKI's, and a wrong purpose", () => {
    const k = disposableKey();
    const other = disposableKey();
    expect(refuses({ public_key_spki_base64: other.spkiBase64 }, k)).toMatchObject({
      ok: false,
      code: "FIXTURE_TRUST_INVALID",
    });
    expect(
      refuses({ constitution: { ...fixtureConstitution(k), signer_key_id: other.keyId } }, k),
    ).toMatchObject({ ok: false, code: "FIXTURE_TRUST_INVALID" });
    expect(
      refuses({ constitution: { ...fixtureConstitution(k), source_purpose: "GM_INITIAL" } }, k),
    ).toMatchObject({ ok: false, code: "FIXTURE_TRUST_INVALID" });
    expect(refuses({ constitution: { not: "a constitution" } }, k)).toMatchObject({
      ok: false,
      code: "FIXTURE_TRUST_INVALID",
    });
  });

  it("refuses a wrong-algorithm key (Ed448, P-256), a non-canonical encoding and garbage as the admitted SPKI", () => {
    const k = disposableKey();
    const spkiOf = (type: "ed448" | "ec") =>
      (type === "ec"
        ? generateKeyPairSync("ec", { namedCurve: "P-256" })
        : generateKeyPairSync("ed448")
      ).publicKey
        .export({ format: "der", type: "spki" })
        .toString("base64");
    for (const spki of [
      spkiOf("ed448"),
      spkiOf("ec"),
      `${k.spkiBase64}AA`,
      ` ${k.spkiBase64}`,
      k.spkiBase64.replace(/=+$/u, "") + "\n",
      "not base64!",
      "",
    ])
      expect(refuses({ public_key_spki_base64: spki }, k), spki.slice(0, 20)).toMatchObject({
        ok: false,
        code: "FIXTURE_TRUST_INVALID",
      });
  });
});

describe("a retained original that is not exactly the signed message the key admitted is refused", () => {
  const prime = async (mutate?: (raw: Raw) => void, k = disposableKey()) => {
    const raw = rawIssue(k);
    mutate?.(raw);
    const issue = signRaw(k, raw);
    const { archive } = await reopened([issue]);
    return { k, issue, archive, w: witnessesFor(issue.raw) };
  };

  it("wrong digest requested: not found, malformed hex, wrong case and truncated are refused before any read", async () => {
    const { k, archive, w } = await prime();
    const auth = verifier(k, archive);
    expect(code(auth.authenticate("ISSUE", "0".repeat(64), w))).toBe("ORIGINAL_NOT_FOUND");
    for (const d of [
      "",
      "abc",
      "A".repeat(64),
      "g".repeat(64),
      `${"a".repeat(63)}`,
      `${"a".repeat(65)}`,
    ])
      expect(code(auth.authenticate("ISSUE", d, w)), d).toBe("DIGEST_INVALID");
  });

  it("wrong signature: a flipped bit, another key's signature, an all-zero and a truncated signature all refuse", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const flipped = Buffer.from(issue.signature);
    flipped[7] = (flipped[7] ?? 0) ^ 1;
    const stranger = sign(null, issue.bytes, disposableKey().privateKey);
    for (const signature of [flipped, stranger, Buffer.alloc(64)]) {
      const { archive } = await reopened([{ ...issue, signature }]);
      expect(
        code(verifier(k, archive).authenticate("ISSUE", issue.sha256, witnessesFor(issue.raw))),
      ).toBe("SIGNATURE_INVALID");
    }
    // the archive itself refuses a signature that is not 64 bytes
    for (const signature of [Buffer.alloc(63), Buffer.alloc(65), Buffer.alloc(0)])
      await expect(
        publishWorkshopReleaseArchive(
          await privateDirectory(),
          [{ bytes: issue.bytes, signature }],
          materialOf([issue]),
        ),
      ).rejects.toBeInstanceOf(WorkshopArchiveError);
  });

  it("wrong bytes: a signature made over different bytes does not verify the retained bytes", async () => {
    const k = disposableKey();
    const a = signRaw(k, rawIssue(k));
    const other = rawIssue(k);
    other.act_id = "p5-b1-act-issue-2";
    const b = signRaw(k, other);
    const { archive } = await reopened([{ ...b, signature: a.signature }]);
    expect(code(verifier(k, archive).authenticate("ISSUE", b.sha256, witnessesFor(b.raw)))).toBe(
      "SIGNATURE_INVALID",
    );
  });

  it("wrong digest in the store: bytes filed under a digest that is not theirs are malformed, whatever the signature", async () => {
    const k = disposableKey();
    const a = signRaw(k, rawIssue(k));
    const other = rawIssue(k);
    other.act_id = "p5-b1-act-issue-2";
    const b = signRaw(k, other);
    const store = stubStore([], {
      readRelease: () => ({ bytes: b.bytes, signature: b.signature }),
      releaseByDigest: () => [a.sha256],
      releaseByAct: () => [a.sha256],
    });
    expect(code(verifier(k, store).authenticate("ISSUE", a.sha256, witnessesFor(a.raw)))).toBe(
      "ORIGINAL_MALFORMED",
    );
    const mismatch = stubStore([], {
      readRelease: () => ({ bytes: b.bytes, signature: b.signature }),
      releaseByDigest: () => [b.sha256],
      releaseByAct: () => [b.sha256],
    });
    // the store answered for a digest other than the one asked
    expect(code(verifier(k, mismatch).authenticate("ISSUE", a.sha256, witnessesFor(a.raw)))).toBe(
      "ORIGINAL_MALFORMED",
    );
  });

  it("old purposes, old domains, a wrong schema version, extra fields and a non-canonical encoding are refused by the verifier itself", async () => {
    const k = disposableKey();
    const base = rawIssue(k);
    const variants: [string, string][] = [];
    const add = (name: string, over: Raw) =>
      variants.push([name, canonicalJson({ ...base, ...over })]);
    for (const purpose of [
      "GM_INITIAL",
      "C54_COVERAGE",
      "OFFICE_REVOCATION",
      "NOTICE_RECIPIENT",
      "PLAYER_CHOICE",
    ])
      add(`purpose ${purpose}`, { purpose });
    add("old domain", { domain: "IMMORTALIS:WORKSHOP:PRODUCTION:1" });
    add("next domain", { domain: "IMMORTALIS:WORKSHOP:P5:RELEASE:2" });
    add("schema version", { schema_version: 2 });
    add("extra field", { extra: 1 });
    add("self hash", { message_sha256: "d".repeat(64) });
    add("unknown act", { act: "RELEASE" });
    variants.push(["non canonical (pretty)", JSON.stringify(base, null, 2)]);
    variants.push([
      "non canonical (key order)",
      JSON.stringify({ ...base, act_id: base.act_id, domain: base.domain }),
    ]);
    variants.push(["trailing newline", `${canonicalJson(base)}\n`]);
    variants.push(["not json", "{"]);
    variants.push(["bom", `${String.fromCharCode(0xfeff)}${canonicalJson(base)}`]);
    for (const [name, text] of variants) {
      const o = rawBytes(k, text);
      const store = stubStore([o]);
      const digest = sha256Bytes(o.bytes);
      expect(code(verifier(k, store).authenticate("ISSUE", digest, witnessesFor(base))), name).toBe(
        "ORIGINAL_MALFORMED",
      );
      // and the real archive will not retain any of them
      await expect(
        publishWorkshopReleaseArchive(await privateDirectory(), [o], []),
        name,
      ).rejects.toBeInstanceOf(WorkshopArchiveError);
    }
    // invalid UTF-8
    const bad = { bytes: Buffer.from([0x7b, 0xff, 0x7d]), signature: Buffer.alloc(64) };
    expect(
      code(verifier(k, stubStore([bad])).authenticate("ISSUE", sha256Bytes(bad.bytes), {})),
    ).toBe("ORIGINAL_MALFORMED");
  });

  it("an oversize original is refused", async () => {
    const k = disposableKey();
    const big = { bytes: Buffer.alloc(70_000, 0x20), signature: Buffer.alloc(64) };
    expect(
      code(verifier(k, stubStore([big])).authenticate("ISSUE", sha256Bytes(big.bytes), {})),
    ).toBe("ORIGINAL_MALFORMED");
    await expect(
      publishWorkshopReleaseArchive(await privateDirectory(), [big], []),
    ).rejects.toBeInstanceOf(WorkshopArchiveError);
  });

  it("the requested act must be the retained act: an ISSUE is not a REVOKE and a REVOKE is not an ISSUE", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const revoke = signRaw(k, rawRevoke(k, issue.sha256));
    const { archive } = await reopened([issue, revoke]);
    const w = witnessesFor(issue.raw, revoke.raw);
    const auth = verifier(k, archive);
    expect(code(auth.authenticate("REVOKE", issue.sha256, w))).toBe("ACT_MISMATCH");
    expect(code(auth.authenticate("ISSUE", revoke.sha256, w))).toBe("ACT_MISMATCH");
  });
});

describe("cross-binding: each independent expectation refuses a message that names anything else", () => {
  type Case = [string, (raw: Raw) => void, string];
  const rewriteWorld = (raw: Raw, world: string) => {
    raw.scope.locality.world = { fact_key: `world/${world}/profile`, entity_id: world };
    raw.scope.locality.locus = {
      fact_key: `world/${world}/locus/${raw.scope.locality.locus.entity_id}`,
      entity_id: raw.scope.locality.locus.entity_id,
    };
    raw.scope.acceptance.key = `world/${world}/entity/durable:request:${raw.scope.job.demand_id}`;
    raw.release.key = gipWorkshopPickupReleaseKey(world, raw.scope.job.operation_id);
  };
  const rewriteDemand = (raw: Raw, demand: string) => {
    raw.scope.job = {
      demand_id: demand,
      request_id: `request:${demand}`,
      operation_id: `request:${demand}`,
      conserved_reference: `durable:request:${demand}`,
    };
    raw.scope.acceptance.key = `world/${raw.scope.locality.world.entity_id}/entity/durable:request:${demand}`;
    raw.release.key = gipWorkshopPickupReleaseKey(
      raw.scope.locality.world.entity_id,
      `request:${demand}`,
    );
  };
  const cases: Case[] = [
    ["profile id", (r) => (r.profile.profile_id = "other-profile"), "BINDING_MISMATCH"],
    ["constitution digest", (r) => (r.constitution_sha256 = "9".repeat(64)), "BINDING_MISMATCH"],
    ["original source", (r) => (r.original_source_id = "other-source"), "BINDING_MISMATCH"],
    ["acting holder", (r) => (r.holder.holder_id = "another-holder"), "BINDING_MISMATCH"],
    ["signer key id", (r) => (r.signer_key_id = "8".repeat(64)), "BINDING_MISMATCH"],
    [
      "policy: history verification",
      (r) => (r.policy.history_verification_id = "other"),
      "BINDING_MISMATCH",
    ],
    ["policy: catalogue", (r) => (r.policy.catalogue_sha256 = "c".repeat(64)), "BINDING_MISMATCH"],
    [
      "policy: source rule",
      (r) => (r.policy.source_rule_ref.clause = "another clause"),
      "BINDING_MISMATCH",
    ],
    ["world", (r) => rewriteWorld(r, "other-world"), "BINDING_MISMATCH"],
    [
      "job (demand, request, operation, conserved reference)",
      (r) => rewriteDemand(r, "other-demand"),
      "BINDING_MISMATCH",
    ],
    ["PC", (r) => (r.scope.pc.pc_id = "other-pc"), "BINDING_MISMATCH"],
    ["output quantity", (r) => (r.scope.output.quantity.amount = 2), "BINDING_MISMATCH"],
    ["output class", (r) => (r.scope.output.output_class = "other-class"), "BINDING_MISMATCH"],
    ["card text", (r) => (r.card.text_sha256 = "f".repeat(64)), "BINDING_MISMATCH"],
    [
      "governing order",
      (r) => (r.authority.order.key = "p5-fixture/order/other"),
      "BINDING_MISMATCH",
    ],
    ["pin version: order", (r) => (r.authority.order.version = 2), "WITNESS_MISMATCH"],
    ["pin version: institution", (r) => (r.authority.institution.version = 2), "WITNESS_MISMATCH"],
    [
      "pin group: scope binding",
      (r) => (r.authority.scope_binding.group_id = "elsewhere"),
      "WITNESS_MISMATCH",
    ],
    ["office receipt revision", (r) => (r.office_receipt.revision += 1), "WITNESS_MISMATCH"],
    [
      "holder receipt group digest",
      (r) => (r.holder.receipt.group_sha256 = "1".repeat(64)),
      "WITNESS_MISMATCH",
    ],
    ["holder proof version", (r) => (r.holder.proof.version = 5), "WITNESS_MISMATCH"],
    ["PC binding version", (r) => (r.scope.pc.binding.version = 5), "WITNESS_MISMATCH"],
    ["card fact digest", (r) => (r.card.fact_sha256 = "2".repeat(64)), "WITNESS_MISMATCH"],
    ["card fact version", (r) => (r.card.fact.version = 3), "WITNESS_MISMATCH"],
    // the asserted canonical basis is a claim: each part of it is compared with the independently witnessed basis of this act's own cut
    ["basis time value", (r) => (r.basis.at.value += 1), "WITNESS_MISMATCH"],
    ["basis time unit", (r) => (r.basis.at.unit = "another-time-unit"), "WITNESS_MISMATCH"],
    ["basis journal revision", (r) => (r.basis.journal_revision += 1), "WITNESS_MISMATCH"],
  ];
  it.each(cases)("refuses %s as %s", async (name, mutate, expected) => {
    const k = disposableKey();
    const raw = rawIssue(k);
    const honest = witnessesFor(clone(raw));
    mutate(raw);
    const issue = signRaw(k, raw);
    let store: WorkshopReleaseRetainedOriginals;
    if (raw.signer_key_id === k.keyId) store = (await reopened([issue])).archive;
    else {
      // custody: the real archive will not retain an original that names a key no retained public record carries; the authenticator's
      // own signer check is still judged here, against a stub that retains whatever it is given
      await expect(
        publishWorkshopReleaseArchive(
          await privateDirectory(),
          [{ bytes: issue.bytes, signature: issue.signature }],
          materialOf([issue]),
        ),
      ).rejects.toThrow("no matching retained public verification material");
      store = stubStore([issue]);
    }
    const r = verifier(k, store).authenticate("ISSUE", issue.sha256, honest);
    expect(code(r), `${name}: ${JSON.stringify(r)}`).toBe(expected);
    // a refusal is not partial: nothing is returned that could be mistaken for a match
    expect(r.ok).toBe(false);
  });

  it("cross-campaign and cross-profile originals are not found in this scope (the lookup is scoped, not filtered afterwards)", async () => {
    for (const mutate of [
      (r: Raw) => (r.campaign_id = "fixture:p5-q13:another-exercise"),
      (r: Raw) => (r.profile.raw_sha256 = "b".repeat(64)),
    ]) {
      const k = disposableKey();
      const raw = rawIssue(k);
      mutate(raw);
      const issue = signRaw(k, raw);
      const { archive } = await reopened([issue]);
      expect(
        code(verifier(k, archive).authenticate("ISSUE", issue.sha256, witnessesFor(issue.raw))),
      ).toBe("ORIGINAL_NOT_FOUND");
    }
  });

  it("cross-policy: the same bytes under another expected policy are refused", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const { archive } = await reopened([issue]);
    const other = clone(B1_POLICY) as any;
    other.history_verification_id = "a-different-history";
    expect(
      code(
        verifier(k, archive, other).authenticate("ISSUE", issue.sha256, witnessesFor(issue.raw)),
      ),
    ).toBe("BINDING_MISMATCH");
  });

  it("a message under another key, of the same shape, is refused: no key is inferred from the payload", async () => {
    const k = disposableKey();
    const intruder = disposableKey();
    const issue = signRaw(intruder, rawIssue(intruder));
    const { archive } = await reopened([issue]);
    expect(
      code(verifier(k, archive).authenticate("ISSUE", issue.sha256, witnessesFor(issue.raw))),
    ).toBe("BINDING_MISMATCH");
    // even claiming the admitted key id in the payload, the signature of another key refuses
    const forged = rawIssue(k);
    const f = signRaw(intruder, forged);
    // the claimed key's own public record associates with the message (the archive checks no signature); the signature still refuses
    const second = await reopened([{ ...f, material: releaseMaterial(k) }]);
    expect(
      code(verifier(k, second.archive).authenticate("ISSUE", f.sha256, witnessesFor(forged))),
    ).toBe("SIGNATURE_INVALID");
  });

  it("a different disposable constitution, key and scope all cross-refuse", async () => {
    const k = disposableKey();
    const k2 = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const { archive } = await reopened([issue]);
    const made = fixtureReleaseAuthentication(fixtureTrust(k2), archive, B1_POLICY as never);
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(
      code(made.authenticator.authenticate("ISSUE", issue.sha256, witnessesFor(issue.raw))),
    ).toBe("BINDING_MISMATCH");
    // digest of the constitution is its canonical digest
    expect(sha256Canonical(fixtureConstitution(k))).toBe(issue.raw.constitution_sha256);
  });
});

describe("canonical basis: each act's asserted time and journal revision is compared with an independently witnessed basis of its OWN cut", () => {
  it("refuses a missing basis witness, and a changed time value, unit or journal revision, with a valid signature and an isolated unique act", async () => {
    const k = disposableKey();
    const honestRaw = rawIssue(k);
    const mutations: [string, (r: Raw) => void][] = [
      ["time value", (r) => (r.basis.at.value = 4001)],
      ["time unit", (r) => (r.basis.at.unit = "p5-other-time")],
      ["journal revision", (r) => (r.basis.journal_revision = 41)],
    ];
    for (const [name, mutate] of mutations) {
      const raw = clone(honestRaw);
      mutate(raw);
      const issue = signRaw(k, raw);
      const { archive } = await reopened([issue]);
      // the signature is valid, the act is the one original of its identity, and every other binding and pin matches: only the basis differs
      const auth = verifier(k, archive);
      expect(auth.authenticate("ISSUE", issue.sha256, witnessesFor(issue.raw)).ok, name).toBe(true);
      const r = auth.authenticate("ISSUE", issue.sha256, witnessesFor(honestRaw));
      expect(code(r), `${name}: ${JSON.stringify(r)}`).toBe("WITNESS_MISMATCH");
      expect(r.ok ? "" : r.detail, name).toContain("basis");
    }
    const issue = signRaw(k, clone(honestRaw));
    const { archive } = await reopened([issue]);
    const missing: ReleaseWitnesses = { ...witnessesFor(issue.raw) };
    delete (missing as { basis?: unknown }).basis;
    const r = verifier(k, archive).authenticate("ISSUE", issue.sha256, missing);
    expect(code(r)).toBe("WITNESS_MISSING");
    expect(r.ok ? "" : r.detail).toContain("basis");
  });

  it("judges the ISSUE's basis at its own cut and the REVOKE's at its own: they are distinct and neither lends itself to the other", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const revoke = signRaw(k, rawRevoke(k, issue.sha256));
    expect(issue.raw.basis).not.toEqual(revoke.raw.basis);
    const { archive } = await reopened([issue, revoke]);
    const auth = verifier(k, archive);
    const honest = witnessesFor(issue.raw, revoke.raw);
    expect(auth.authenticate("REVOKE", revoke.sha256, honest).ok).toBe(true);
    // the REVOKE's cut can never authenticate the ISSUE, nor the ISSUE's cut the REVOKE
    expect(code(auth.authenticate("ISSUE", issue.sha256, honest))).toBe("WITNESS_MISMATCH");
    expect(
      code(
        auth.authenticate("REVOKE", revoke.sha256, {
          ...clone(honest),
          basis: clone(issue.raw.basis),
        }),
      ),
    ).toBe("WITNESS_MISMATCH");
    // the historical ISSUE's own basis is compared when a REVOKE is authenticated: a changed, a REVOKE-cut or a missing original basis
    // refuses the ISSUE, and so the REVOKE, however well the REVOKE's own current basis matches
    for (const [name, change] of [
      ["changed", (w: any) => (w.issue.original.basis.at.value += 1)],
      [
        "the REVOKE's cut lent to the ISSUE",
        (w: any) => (w.issue.original.basis = clone(revoke.raw.basis)),
      ],
      ["missing", (w: any) => delete w.issue.original.basis],
      ["no original cut at all", (w: any) => delete w.issue.original],
    ] as [string, (w: any) => void][]) {
      const w: any = clone(honest);
      change(w);
      const r = auth.authenticate("REVOKE", revoke.sha256, w);
      expect(code(r), `${name}: ${JSON.stringify(r)}`).toBe("ISSUE_ORIGINAL_REFUSED");
    }
  });

  it("is a typed comparison only: the result claims no phase, currentness, admission or time, and none is inferred", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const revoke = signRaw(k, rawRevoke(k, issue.sha256));
    const { archive } = await reopened([issue, revoke]);
    const r = verifier(k, archive).authenticate(
      "REVOKE",
      revoke.sha256,
      witnessesFor(issue.raw, revoke.raw),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(Object.keys(r.match).sort()).toEqual(
      ["act", "claims", "issue", "message", "message_sha256", "origin", "qualifies"].sort(),
    );
    expect(r.match).toMatchObject({
      claims: "CRYPTOGRAPHIC_AND_TYPED_SCOPE_MATCH_ONLY",
      qualifies: false,
    });
    // the basis is returned exactly as signed and witnessed; the match adds no clock, ordering or phase of its own
    expect(r.match.message.basis).toEqual(revoke.raw.basis);
    expect(r.match.issue?.message.basis).toEqual(issue.raw.basis);
    expect(JSON.stringify(r.match)).not.toMatch(
      /current_phase|admitted|currentness_proof|inferred/,
    );
  });
});

describe("independent witnesses: an asserted pin is only ever compared with an original witnessed elsewhere", () => {
  const paths: [string, (w: any) => void][] = [
    ["authority.order", (w) => delete w.authority.order],
    ["authority.institution", (w) => delete w.authority.institution],
    ["authority.office", (w) => delete w.authority.office],
    ["authority.scope_binding", (w) => delete w.authority.scope_binding],
    ["authority (all)", (w) => delete w.authority],
    ["office_receipt", (w) => delete w.office_receipt],
    ["holder.proof", (w) => delete w.holder.proof],
    ["holder.receipt", (w) => delete w.holder.receipt],
    ["holder (all)", (w) => delete w.holder],
    ["pc_binding", (w) => delete w.pc_binding],
    ["locality.world", (w) => delete w.locality.world],
    ["locality.locus", (w) => delete w.locality.locus],
    ["card.fact", (w) => delete w.card.fact],
    ["card.fact_sha256", (w) => delete w.card.fact_sha256],
  ];
  it.each(paths)("an ISSUE with no witness for %s is refused as missing", async (_n, drop) => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const { archive } = await reopened([issue]);
    const w: any = witnessesFor(issue.raw);
    drop(w);
    expect(code(verifier(k, archive).authenticate("ISSUE", issue.sha256, w))).toBe(
      "WITNESS_MISSING",
    );
  });

  it("no witnesses at all, and witnesses that are an empty object, refuse", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const { archive } = await reopened([issue]);
    expect(code(verifier(k, archive).authenticate("ISSUE", issue.sha256, {}))).toBe(
      "WITNESS_MISSING",
    );
    expect(
      code(
        verifier(k, archive).authenticate(
          "ISSUE",
          issue.sha256,
          undefined as unknown as ReleaseWitnesses,
        ),
      ),
    ).toBe("WITNESS_MISSING");
  });

  it("a witness that differs in any single member refuses as mismatched", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const { archive } = await reopened([issue]);
    const changes: ((w: any) => void)[] = [
      (w) => (w.authority.order.version += 1),
      (w) => (w.authority.office.group_id = "x"),
      (w) => (w.office_receipt.intent_id = "x"),
      (w) => (w.holder.receipt.revision += 1),
      (w) => (w.pc_binding.key = "role-registry/binding/other"),
      (w) => (w.locality.locus.fact_key = "world/p5-world/locus/other"),
      (w) => (w.card.fact_sha256 = "3".repeat(64)),
    ];
    for (const change of changes) {
      const w: any = clone(witnessesFor(issue.raw));
      change(w);
      expect(code(verifier(k, archive).authenticate("ISSUE", issue.sha256, w))).toBe(
        "WITNESS_MISMATCH",
      );
    }
  });
});

describe("act identity: one act identity is carried by exactly one retained original", () => {
  it("two different signed originals sharing an act identity both refuse (ACT_IDENTITY_CONFLICT), whichever is asked for", async () => {
    const k = disposableKey();
    const a = signRaw(k, rawIssue(k));
    const raw = rawIssue(k);
    raw.basis.journal_revision += 1;
    const b = signRaw(k, raw);
    expect(a.sha256).not.toBe(b.sha256);
    const { archive } = await reopened([a, b]);
    const auth = verifier(k, archive);
    expect(code(auth.authenticate("ISSUE", a.sha256, witnessesFor(a.raw)))).toBe(
      "ACT_IDENTITY_CONFLICT",
    );
    expect(code(auth.authenticate("ISSUE", b.sha256, witnessesFor(b.raw)))).toBe(
      "ACT_IDENTITY_CONFLICT",
    );
    // and the lookup returned ALL of them: nothing was chosen
    const scope = { campaign_id: B1_CAMPAIGN, profile_raw_sha256: B1_PROFILE.raw_sha256 };
    expect([...archive.releaseByAct(scope, "p5-b1-act-issue-1")].sort()).toEqual(
      [a.sha256, b.sha256].sort(),
    );
  });

  it("a REVOKE that reuses its ISSUE's act identity is refused", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const raw = rawRevoke(k, issue.sha256);
    raw.act_id = issue.raw.act_id;
    const revoke = signRaw(k, raw);
    const { archive } = await reopened([issue, revoke]);
    const r = verifier(k, archive).authenticate(
      "REVOKE",
      revoke.sha256,
      witnessesFor(issue.raw, raw),
    );
    expect(code(r)).toBe("ACT_IDENTITY_CONFLICT");
  });

  it("an ambiguous digest lookup (more than one candidate) refuses without choosing, and a duplicate of one candidate does not", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const base = stubStore([issue]);
    const w = witnessesFor(issue.raw);
    const ambiguous = { ...base, releaseByDigest: () => [issue.sha256, "e".repeat(64)] };
    expect(code(verifier(k, ambiguous).authenticate("ISSUE", issue.sha256, w))).toBe(
      "ORIGINAL_AMBIGUOUS",
    );
    const doubled = { ...base, releaseByDigest: () => [issue.sha256, issue.sha256] };
    expect(code(verifier(k, doubled).authenticate("ISSUE", issue.sha256, w))).toBe("OK");
    // an act lookup that returns anything but exactly this original refuses
    for (const acts of [
      [],
      ["e".repeat(64)],
      [issue.sha256, "e".repeat(64)],
      ["e".repeat(64), issue.sha256],
    ])
      expect(
        code(
          verifier(k, { ...base, releaseByAct: () => acts }).authenticate("ISSUE", issue.sha256, w),
        ),
      ).toBe("ACT_IDENTITY_CONFLICT");
  });

  it("the archive refuses two different signatures for one content digest", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const other = sign(null, issue.bytes, disposableKey().privateKey);
    await expect(
      publishWorkshopReleaseArchive(
        await privateDirectory(),
        [
          { bytes: issue.bytes, signature: issue.signature },
          { bytes: issue.bytes, signature: other },
        ],
        materialOf([issue]),
      ),
    ).rejects.toBeInstanceOf(WorkshopArchiveError);
  });
});

describe("REVOKE: the original ISSUE it names is itself authenticated, unchanged, and every receipt and witness must match", () => {
  const trio = async (mutateRevoke?: (raw: Raw) => void, issueOnly = false) => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const raw = rawRevoke(k, issue.sha256);
    const honest = witnessesFor(issue.raw, clone(raw));
    mutateRevoke?.(raw);
    const revoke = signRaw(k, raw);
    const { archive } = await reopened(issueOnly ? [revoke] : [issue, revoke]);
    return { k, issue, revoke, archive, honest };
  };

  it("refuses a REVOKE whose original ISSUE is not retained", async () => {
    const { k, revoke, archive, honest } = await trio(undefined, true);
    expect(code(verifier(k, archive).authenticate("REVOKE", revoke.sha256, honest))).toBe(
      "ISSUE_ORIGINAL_REFUSED",
    );
  });

  it("refuses a REVOKE that names a digest that is not the witnessed ISSUE (mismatch) or is not retained (witnessed but absent)", async () => {
    const wrong = await trio((r) => (r.revoke.issue_message_sha256 = "4".repeat(64)));
    expect(
      code(
        verifier(wrong.k, wrong.archive).authenticate("REVOKE", wrong.revoke.sha256, wrong.honest),
      ),
    ).toBe("WITNESS_MISMATCH");
    const absent = await trio((r) => (r.revoke.issue_message_sha256 = "4".repeat(64)));
    const w: any = clone(absent.honest);
    w.issue.message_sha256 = "4".repeat(64);
    expect(
      code(verifier(absent.k, absent.archive).authenticate("REVOKE", absent.revoke.sha256, w)),
    ).toBe("ISSUE_ORIGINAL_REFUSED");
  });

  it("refuses a REVOKE that names a REVOKE as its issue, and one whose issue was signed by another key", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const first = signRaw(k, rawRevoke(k, issue.sha256));
    const raw2 = rawRevoke(k, first.sha256);
    raw2.act_id = "p5-b1-act-revoke-2";
    const second = signRaw(k, raw2);
    const { archive } = await reopened([issue, first, second]);
    const w = witnessesFor(issue.raw, raw2);
    expect(code(verifier(k, archive).authenticate("REVOKE", second.sha256, w))).toBe(
      "ISSUE_ORIGINAL_REFUSED",
    );

    const stranger = disposableKey();
    const forgedIssueRaw = rawIssue(k);
    const forgedIssue = signRaw(stranger, forgedIssueRaw);
    const revokeRaw = rawRevoke(k, forgedIssue.sha256);
    const revoke = signRaw(k, revokeRaw);
    const other = await reopened([forgedIssue, revoke]);
    expect(
      code(
        verifier(k, other.archive).authenticate(
          "REVOKE",
          revoke.sha256,
          witnessesFor(forgedIssueRaw, revokeRaw),
        ),
      ),
    ).toBe("ISSUE_ORIGINAL_REFUSED");
  });

  it("refuses missing or changed target, target receipt and the two current witnesses", async () => {
    const t = await trio();
    const auth = verifier(t.k, t.archive);
    const drop: [string, (w: any) => void, string][] = [
      ["issue (all)", (w) => delete w.issue, "WITNESS_MISSING"],
      ["issue.pin", (w) => delete w.issue.pin, "WITNESS_MISSING"],
      ["issue.receipt", (w) => delete w.issue.receipt, "WITNESS_MISSING"],
      ["issue.message_sha256", (w) => delete w.issue.message_sha256, "WITNESS_MISSING"],
      // the ISSUE is judged at its OWN original cut: without that witness set (or without any member of it) the ISSUE is refused
      ["issue.original (all)", (w) => delete w.issue.original, "ISSUE_ORIGINAL_REFUSED"],
      ["issue.original.basis", (w) => delete w.issue.original.basis, "ISSUE_ORIGINAL_REFUSED"],
      [
        "issue.original.holder.proof",
        (w) => delete w.issue.original.holder.proof,
        "ISSUE_ORIGINAL_REFUSED",
      ],
      ["basis (the REVOKE's own cut)", (w) => delete w.basis, "WITNESS_MISSING"],
      ["current (all)", (w) => delete w.current, "WITNESS_MISSING"],
      ["current.acceptance", (w) => delete w.current.acceptance, "WITNESS_MISSING"],
      ["current.fence", (w) => delete w.current.fence, "WITNESS_MISSING"],
      ["issue.pin changed", (w) => (w.issue.pin.group_id = "other"), "WITNESS_MISMATCH"],
      ["issue.receipt changed", (w) => (w.issue.receipt.revision += 1), "WITNESS_MISMATCH"],
      ["acceptance changed", (w) => (w.current.acceptance.version += 1), "WITNESS_MISMATCH"],
      [
        "fence changed",
        (w) => (w.current.fence.key = "p5-fixture/other-fence"),
        "WITNESS_MISMATCH",
      ],
    ];
    for (const [name, change, expected] of drop) {
      const w: any = clone(t.honest);
      change(w);
      expect(code(auth.authenticate("REVOKE", t.revoke.sha256, w)), name).toBe(expected);
    }
    // the ISSUE-only witnesses never satisfy a REVOKE: even given the REVOKE's own basis they carry no target, receipt or current witness
    expect(
      code(
        auth.authenticate("REVOKE", t.revoke.sha256, {
          ...witnessesFor(t.issue.raw),
          basis: clone(t.revoke.raw.basis),
        }),
      ),
    ).toBe("WITNESS_MISSING");
    // and as they stand they carry the ISSUE's basis, which is not the REVOKE's own cut
    expect(code(auth.authenticate("REVOKE", t.revoke.sha256, witnessesFor(t.issue.raw)))).toBe(
      "WITNESS_MISMATCH",
    );
  });

  it("a REVOKE that changes any bound field of the ISSUE it names is refused; the current holder's evidence is judged at its own cut, never equated with the ISSUE's", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const authenticate = async (mutate: (r: Raw) => void, witness: "own" | "issue-cut") => {
      const raw = rawRevoke(k, issue.sha256);
      mutate(raw);
      const revoke = signRaw(k, raw);
      // a stub that retains whatever it is given: the real archive refuses some of these (one key and campaign cannot carry two public
      // records), which is judged in the archive tests; here the AUTHENTICATOR's comparisons are the subject
      const archive = stubStore([issue, revoke]);
      // "own": the witnesses of the REVOKE's own cut, which equal what the mutated REVOKE asserts. "issue-cut": the unchanged (old) evidence only.
      const w =
        witness === "own"
          ? witnessesFor(issue.raw, raw)
          : witnessesFor(issue.raw, rawRevoke(k, issue.sha256));
      return verifier(k, archive).authenticate("REVOKE", revoke.sha256, w);
    };
    // fields of the immutable body: each is independently witnessed at each cut, so a change that both cuts accept is caught by the
    // comparison of the two bodies (ISSUE_BODY_CHANGED is reachable; nothing silently equates the historical and the current pin)
    for (const [name, mutate] of [
      ["card fact digest", (r: Raw) => (r.card.fact_sha256 = "5".repeat(64))],
      ["card fact version", (r: Raw) => (r.card.fact.version = 3)],
      ["PC binding version", (r: Raw) => (r.scope.pc.binding.version = 5)],
    ] as [string, (r: Raw) => void][]) {
      const r = await authenticate(mutate, "own");
      expect(code(r), `${name}: ${JSON.stringify(r)}`).toBe("ISSUE_BODY_CHANGED");
    }
    // fields the constitution or the policy pins: refused before the bodies are even compared
    for (const mutate of [
      (r: Raw) => (r.profile.profile_id = "changed"),
      (r: Raw) => (r.policy.catalogue_sha256 = "d".repeat(64)),
    ])
      expect(code(await authenticate(mutate, "own"))).toBe("BINDING_MISMATCH");
    // a REVOKE by another holder is no succession: the constitution names the one holder and key (and the real archive would not even
    // retain it beside the ISSUE's public record, since one key and campaign cannot carry two holders)
    const rawSuccessor = rawRevoke(k, issue.sha256);
    rawSuccessor.holder.holder_id = "a-successor";
    const successor = signRaw(k, rawSuccessor);
    expect(
      code(
        verifier(k, stubStore([issue, successor])).authenticate(
          "REVOKE",
          successor.sha256,
          witnessesFor(issue.raw, rawSuccessor),
        ),
      ),
    ).toBe("BINDING_MISMATCH");
    await expect(reopened([issue, successor])).rejects.toThrow(
      "conflicting public verification material",
    );
    // the CURRENT holder's evidence at the REVOKE's own cut may differ from the ISSUE's (C1: the current competent holder): each is
    // compared with the REVOKE's own witnessed original and the holder identity and key stay the constitution's. No succession is built.
    for (const mutate of [
      (r: Raw) => (r.authority.order.version = 2),
      (r: Raw) => (r.holder.receipt.revision = 99),
      (r: Raw) => (r.holder.proof.version = 5),
      (r: Raw) => (r.office_receipt.revision += 4),
    ]) {
      const ok = await authenticate(mutate, "own");
      expect(ok.ok, JSON.stringify(ok)).toBe(true);
      // but never inferred from the old proof: witnessed only at the ISSUE's cut, the same current evidence is refused
      expect(code(await authenticate(mutate, "issue-cut"))).toBe("WITNESS_MISMATCH");
    }
  });

  it("the one body field neither the constitution nor a witness pins (the expected acceptance's version) is closed by the shape itself", async () => {
    // ISSUE_BODY_CHANGED is reached when the independently witnessed historical and current cuts differ in an immutable body field (see the
    // test above). This field is the exception: neither the constitution nor a witness pins it, and the closed shape does, so a
    // schema-valid REVOKE cannot carry another value. The test records WHY, so a later loosening of the shape fails here, not silently.
    const k = disposableKey();
    const raw = rawRevoke(k, "c".repeat(64));
    raw.scope.acceptance.version = 2;
    expect(WorkshopReleaseMessageSchema.safeParse(raw).success).toBe(false);
    const issue = signRaw(k, rawIssue(k));
    const revoke = signRaw(k, rawRevoke(k, issue.sha256));
    const altered = {
      ...clone(revoke.raw),
      scope: {
        ...clone(revoke.raw.scope),
        acceptance: { ...revoke.raw.scope.acceptance, version: 2 },
      },
    };
    const bytes = rawBytes(k, canonicalJson(altered));
    const r = verifier(k, stubStore([issue, bytes])).authenticate(
      "REVOKE",
      sha256Bytes(bytes.bytes),
      witnessesFor(issue.raw, revoke.raw),
    );
    expect(code(r)).toBe("ORIGINAL_MALFORMED");
  });

  it("the revocation is a fresh signed act: its digest and act identity are never the issue's", async () => {
    const t = await trio();
    const r = verifier(t.k, t.archive).authenticate("REVOKE", t.revoke.sha256, t.honest);
    expect(r.ok && r.match.message_sha256).not.toBe(t.issue.sha256);
    expect(r.ok && r.match.message.act_id).not.toBe(t.issue.raw.act_id);
  });
});

describe("an unavailable, unreadable or lying archive refuses and is never trusted", () => {
  it("a lookup or read that throws is ARCHIVE_UNAVAILABLE; a missing body is ORIGINAL_UNREADABLE", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const w = witnessesFor(issue.raw);
    const good = stubStore([issue]);
    const boom = () => {
      throw new Error("disk on fire");
    };
    expect(
      code(verifier(k, { ...good, releaseByDigest: boom }).authenticate("ISSUE", issue.sha256, w)),
    ).toBe("ARCHIVE_UNAVAILABLE");
    expect(
      code(verifier(k, { ...good, readRelease: boom }).authenticate("ISSUE", issue.sha256, w)),
    ).toBe("ARCHIVE_UNAVAILABLE");
    expect(
      code(verifier(k, { ...good, releaseByAct: boom }).authenticate("ISSUE", issue.sha256, w)),
    ).toBe("ARCHIVE_UNAVAILABLE");
    expect(
      code(
        verifier(k, { ...good, readRelease: () => undefined }).authenticate(
          "ISSUE",
          issue.sha256,
          w,
        ),
      ),
    ).toBe("ORIGINAL_UNREADABLE");
    expect(
      code(
        verifier(k, {
          ...good,
          readRelease: () => ({ bytes: issue.bytes, signature: Buffer.alloc(10) }),
        }).authenticate("ISSUE", issue.sha256, w),
      ),
    ).toBe("ORIGINAL_MALFORMED");
  });

  it("an archive that cannot be opened, is unknown, or whose file was corrupted never yields a verifier input", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const { directory, snapshot } = await reopened([issue]);
    await expect(openWorkshopReleaseArchive(directory, "0".repeat(64))).rejects.toBeInstanceOf(
      WorkshopArchiveError,
    );
    await expect(openWorkshopReleaseArchive(directory, "not-a-digest")).rejects.toBeInstanceOf(
      WorkshopArchiveError,
    );
    // flip a byte of the retained snapshot: the independently held digest no longer matches
    const { writeFile, chmod } = await import("node:fs/promises");
    const path = join(directory, `${snapshot}.json`);
    const bytes = await readFile(path);
    bytes[bytes.length - 3] = (bytes[bytes.length - 3] ?? 0) ^ 1;
    await chmod(path, 0o600);
    await writeFile(path, bytes);
    await expect(openWorkshopReleaseArchive(directory, snapshot)).rejects.toBeInstanceOf(
      WorkshopArchiveError,
    );
  });
});

describe("the result of a fixture pass cannot be confused with adopted authority", () => {
  it("never claims more than a cryptographic and typed-scope match, and is never qualified", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const { archive } = await reopened([issue]);
    const r = verifier(k, archive).authenticate("ISSUE", issue.sha256, witnessesFor(issue.raw));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const flat = JSON.stringify(stable(r.match));
    expect(flat).not.toContain('"ADOPTED_ROW"');
    expect(r.match.qualifies).toBe(false);
    expect(r.match.claims).toBe("CRYPTOGRAPHIC_AND_TYPED_SCOPE_MATCH_ONLY");
    expect(S1_WORLD).toBe(r.match.message.scope.locality.world.entity_id);
    expect(S1_OPERATION).toBe(r.match.message.scope.job.operation_id);
  });

  it("is a spy-free pure function of its inputs: repeated authentication of the same retained original is identical", async () => {
    const k = disposableKey();
    const issue = signRaw(k, rawIssue(k));
    const { archive } = await reopened([issue]);
    const auth = verifier(k, archive);
    const w = witnessesFor(issue.raw);
    const a = auth.authenticate("ISSUE", issue.sha256, w);
    const b = auth.authenticate("ISSUE", issue.sha256, w);
    expect(stable(a)).toEqual(stable(b));
    expect(vi.isMockFunction(auth.authenticate)).toBe(false);
  });
});
