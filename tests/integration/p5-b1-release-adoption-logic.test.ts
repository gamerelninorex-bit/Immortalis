// P5 B1 — the row-bound path of the production gate, exercised ONLY under a test-local, SYNTHETIC adoption row.
//
// The production adoption table is EMPTY and stays empty; there is no production seam to inject a row. This file replaces the single
// lookup `p5AdoptionForCampaign` for THIS TEST FILE ONLY (the module mock does not exist outside the test process) so the gate's own
// row-binding logic can be shown to refuse every inconsistent supply. The row, the profile and the key are SYNTHETIC and disposable:
// nothing here adopts a profile, creates a key, or qualifies anything. The default-deny proof against the real EMPTY table is in
// `p5-b1-release-auth.test.ts`.
/* eslint-disable @typescript-eslint/no-explicit-any -- the tests tamper with a synthetic authored document */
import { sha256Bytes } from "../../packages/engine/src/initial-setup/identity.ts";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { P5AdoptionRow } from "../../packages/engine/src/commit/p5-perimeter.ts";

const state: { row: P5AdoptionRow | undefined; id: string | undefined } = {
  row: undefined,
  id: undefined,
};
vi.mock("../../packages/engine/src/owners/p5-profile.ts", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../packages/engine/src/owners/p5-profile.ts")>();
  return {
    ...actual,
    p5AdoptionForCampaign: (id: string) => (id === state.id ? state.row : undefined),
  };
});

const { loadP5WorkshopProfile, p5SignerKeyId, p5AdoptedCampaignId } =
  await import("../../packages/engine/src/owners/p5-profile.ts");
const { productionReleaseAuthentication } =
  await import("../../packages/engine/src/owners/workshop/release-auth.ts");
const { openWorkshopReleaseArchive, publishWorkshopReleaseArchive } =
  await import("../../packages/engine/host-storage/workshop-retained-originals.ts");
const { sha256Canonical } = await import("../../packages/engine/src/hash.ts");
const { PROFILE_ID, bytesOf, syntheticSuccessor } =
  await import("../support/p5-profile-fixture.ts");
const { disposableKey, rawIssue, signRaw, witnessesFor } =
  await import("../support/p5-b1-release-fixture.ts");
const { mkdtemp, realpath, rm } = await import("node:fs/promises");
const { tmpdir } = await import("node:os");
const { join } = await import("node:path");

const dirs: string[] = [];
afterEach(async () => {
  state.row = undefined;
  state.id = undefined;
  await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

/** A synthetic adopted document under a DISPOSABLE key, and the row a (hypothetical) adoption would hold for it. */
function adopted(mutateDoc?: (doc: any) => void) {
  const k = disposableKey();
  const doc = syntheticSuccessor();
  doc.signer.public_key_spki_der_base64 = k.spkiBase64;
  doc.signer.signer_key_id_sha256_der = k.keyId;
  doc.constitution.signer_key_id = k.keyId;
  mutateDoc?.(doc);
  const bytes = Buffer.from(bytesOf(doc));
  const loaded = loadP5WorkshopProfile(bytes);
  const c = doc.constitution;
  const row: P5AdoptionRow = {
    profile_id: PROFILE_ID,
    raw_sha256: sha256Bytes(bytes),
    author: "Sovereign, creator of Immortalis",
    source: "p5-workshop-original-founding-stipulations-v1",
    signer_key_id: k.keyId,
    pc_id: c.scope.pc_id,
    locality: { world_id: c.scope.world_id, locus_id: c.scope.locus_id },
    ledger_slot: "unused-by-the-release-gate",
    bounded_unit_ids: [],
    declaration_statement: "unused-by-the-release-gate",
    later_phase_keys: [],
  };
  return { k, doc, bytes, row, loaded, id: p5AdoptedCampaignId(row) };
}
const policy = rawIssue(disposableKey()).policy;
const retained = (calls: string[]) => ({
  readRelease: (r: string) => (calls.push(`read:${r}`), undefined),
  releaseByDigest: (_s: unknown, d: string) => (calls.push(`digest:${d}`), [] as string[]),
  releaseByAct: (_s: unknown, a: string) => (calls.push(`act:${a}`), [] as string[]),
});

describe("[controls] a synthetic row and its exact synthetic profile bytes build an ADOPTED_ROW verifier (and nothing more)", () => {
  it("the disposable-key synthetic document loads under the strict loader, which is not QV-1", () => {
    const a = adopted();
    expect(a.loaded.ok, JSON.stringify(a.loaded)).toBe(true);
    if (!a.loaded.ok) return;
    expect(p5SignerKeyId(a.doc.signer.public_key_spki_der_base64)).toBe(a.k.keyId);
  });

  it("with the row, the exact bytes and a real round trip it authenticates, branded ADOPTED_ROW yet never qualified", async () => {
    const a = adopted();
    state.row = a.row;
    state.id = a.id;
    // the signed message is bound to THIS campaign, THIS profile, THIS constitution and key, from the synthetic profile itself
    const raw = rawIssue(a.k);
    raw.campaign_id = a.id;
    raw.profile = { profile_id: a.row.profile_id, raw_sha256: a.row.raw_sha256 };
    raw.constitution_sha256 = sha256Canonical(a.doc.constitution);
    raw.original_source_id = a.doc.constitution.founding_source_id;
    raw.scope.locality.world = {
      fact_key: `world/${a.doc.constitution.scope.world_id}/profile`,
      entity_id: a.doc.constitution.scope.world_id,
    };
    raw.scope.locality.locus = {
      fact_key: `world/${a.doc.constitution.scope.world_id}/locus/${a.doc.constitution.scope.locus_id}`,
      entity_id: a.doc.constitution.scope.locus_id,
    };
    const c = a.doc.constitution;
    raw.scope.job = {
      demand_id: c.scope.demand_id,
      request_id: c.scope.request_id,
      operation_id: c.scope.operation_id,
      conserved_reference: c.scope.conserved_reference,
    };
    raw.scope.pc.pc_id = c.scope.pc_id;
    raw.scope.output = c.scope.output;
    raw.scope.acceptance.key = `world/${c.scope.world_id}/entity/${c.scope.conserved_reference}`;
    const {
      gipWorkshopPickupReleaseKey,
      gipInstitutionIdentityKey,
      gipOfficeAuthorityLocusKey,
      gipScopeBindingKey,
    } = await import("@immortalis/contracts");
    raw.release.key = gipWorkshopPickupReleaseKey(c.scope.world_id, c.scope.operation_id);
    raw.holder.holder_id = c.initial_holder_id;
    raw.terms = c.terms;
    raw.card.text_sha256 = c.card.text_sha256;
    raw.authority.order.key = c.governing_order_key;
    raw.authority.institution.key = gipInstitutionIdentityKey(c.institution_id);
    raw.authority.office.key = gipOfficeAuthorityLocusKey(c.institution_id, c.office_id);
    raw.authority.scope_binding.key = gipScopeBindingKey(
      c.institution_id,
      c.office_id,
      c.scope_binding_id,
    );
    const issue = signRaw(a.k, raw);
    const dir = await mkdtemp(join(await realpath(tmpdir()), "p5-b1-adopt-"));
    dirs.push(dir);
    const snap = await publishWorkshopReleaseArchive(dir, [
      { bytes: issue.bytes, signature: issue.signature },
    ]);
    const archive = await openWorkshopReleaseArchive(dir, snap);
    const made = productionReleaseAuthentication(a.id, a.bytes, archive, policy as never);
    expect(made.ok, JSON.stringify(made)).toBe(true);
    if (!made.ok) return;
    expect(made.authenticator.origin).toBe("ADOPTED_ROW");
    const r = made.authenticator.authenticate("ISSUE", issue.sha256, witnessesFor(issue.raw));
    expect(r.ok, JSON.stringify(r)).toBe(true);
    if (!r.ok) return;
    expect(r.match.origin).toBe("ADOPTED_ROW");
    expect(r.match.qualifies).toBe(false);
    expect(r.match.claims).toBe("CRYPTOGRAPHIC_AND_TYPED_SCOPE_MATCH_ONLY");
  });
});

describe("a row is necessary but never sufficient: every inconsistent supply is refused BEFORE the archive is touched", () => {
  it("refuses an identity that no row names, even with a row present for another identity", () => {
    const a = adopted();
    state.row = a.row;
    state.id = a.id;
    const calls: string[] = [];
    const r = productionReleaseAuthentication(
      `${a.id}x`,
      a.bytes,
      retained(calls),
      policy as never,
    );
    expect(r).toMatchObject({ ok: false, code: "CAMPAIGN_NOT_ADOPTED" });
    expect(calls).toEqual([]);
  });

  it("refuses when the adopted bytes are not supplied, are different bytes, or are the right profile with any change", () => {
    const a = adopted();
    state.row = a.row;
    state.id = a.id;
    const calls: string[] = [];
    expect(
      productionReleaseAuthentication(a.id, undefined, retained(calls), policy as never),
    ).toMatchObject({
      ok: false,
      code: "ADOPTED_BYTES_UNAVAILABLE",
    });
    for (const bytes of [
      Buffer.from("{}"),
      Buffer.concat([a.bytes, Buffer.from(" ")]),
      Buffer.alloc(0),
    ])
      expect(
        productionReleaseAuthentication(a.id, bytes, retained(calls), policy as never),
      ).toMatchObject({
        ok: false,
        code: "ADOPTED_SOURCE_UNQUALIFIED",
      });
    expect(calls).toEqual([]);
  });

  it("refuses when the row disagrees with the profile it names (key, PC, locality, source, author, profile id, identity)", () => {
    const a = adopted();
    const wrong: Partial<P5AdoptionRow>[] = [
      { signer_key_id: "9".repeat(64) },
      { pc_id: "another-pc" },
      { locality: { world_id: "another-world", locus_id: a.row.locality.locus_id } },
      { locality: { world_id: a.row.locality.world_id, locus_id: "another-locus" } },
      { source: "another-source" },
      { author: "someone else" },
      { profile_id: "another-profile" },
    ];
    for (const change of wrong) {
      const row = { ...a.row, ...change };
      state.row = row;
      state.id = p5AdoptedCampaignId(row);
      const calls: string[] = [];
      const r = productionReleaseAuthentication(
        state.id,
        a.bytes,
        retained(calls),
        policy as never,
      );
      expect(r.ok, JSON.stringify(change)).toBe(false);
      expect(calls).toEqual([]);
    }
  });

  it("refuses a profile whose signer is not the release purpose, holder, office or key, or that authorises GM host use", () => {
    const edits: ((doc: any) => void)[] = [
      (d) => (d.signer.purpose = "GM_INITIAL"),
      (d) => (d.signer.holder = "someone-else"),
      (d) => (d.signer.office = "another-office"),
      (d) => (d.signer.gm_host_use_authorized = true),
      (d) => (d.constitution.source_purpose = "GM_INITIAL"),
      (d) => (d.constitution.founding_source_id = "another-source"),
      (d) => (d.signer.signer_key_id_sha256_der = "9".repeat(64)),
    ];
    for (const edit of edits) {
      const a = adopted(edit);
      state.row = a.row;
      state.id = a.id;
      const calls: string[] = [];
      const r = productionReleaseAuthentication(a.id, a.bytes, retained(calls), policy as never);
      expect(r.ok).toBe(false);
      expect(r.ok ? "" : r.code).toBe("ADOPTED_SOURCE_UNQUALIFIED");
      expect(calls).toEqual([]);
    }
  });

  it("never reads the old keys: a profile signed for the GM initial purpose with the same key is not a release verifier", () => {
    const a = adopted((d) => {
      d.signer.purpose = "GM_INITIAL";
      d.constitution.source_purpose = "GM_INITIAL";
    });
    state.row = a.row;
    state.id = a.id;
    expect(
      productionReleaseAuthentication(a.id, a.bytes, retained([]), policy as never),
    ).toMatchObject({
      ok: false,
      code: "ADOPTED_SOURCE_UNQUALIFIED",
    });
  });
});
