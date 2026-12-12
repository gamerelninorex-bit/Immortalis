// P5 B1 — the row-bound path and the QUALIFICATION FENCE of the production gate, exercised ONLY under a test-local, SYNTHETIC adoption row.
//
// The production adoption table is EMPTY and stays empty; there is no production seam to inject a row. This file replaces the single
// lookup `p5AdoptionForCampaign` (and, in one test, the loader's verdict) for THIS TEST FILE ONLY (the module mock does not exist outside
// the test process) so the gate's own logic can be shown to refuse. The row, the profile and the key are SYNTHETIC and disposable: nothing
// here adopts a profile, creates a key or qualifies anything, and NO test here asserts a production success: the loader's verdict for
// the source is the bounded intake HOLD (not QV-1) and the row carries no qualification evidence, so production fails closed before the
// archive is touched even for a row and exact source bytes that are otherwise perfectly consistent. A positive cryptographic exercise
// exists only through the fixture-only origin (`p5-b1-release-auth.test.ts`, which also holds the default-deny proof against the real
// EMPTY table).
/* eslint-disable @typescript-eslint/no-explicit-any -- the tests tamper with a synthetic authored document */
import { sha256Bytes } from "../../packages/engine/src/initial-setup/identity.ts";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { P5AdoptionRow } from "../../packages/engine/src/commit/p5-perimeter.ts";

const state: { row: P5AdoptionRow | undefined; id: string | undefined; qualifiedVerdict: boolean } =
  {
    row: undefined,
    id: undefined,
    qualifiedVerdict: false,
  };
vi.mock("../../packages/engine/src/owners/p5-profile.ts", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../packages/engine/src/owners/p5-profile.ts")>();
  return {
    ...actual,
    p5AdoptionForCampaign: (id: string) => (id === state.id ? state.row : undefined),
    // a HYPOTHETICAL qualified verdict, for the one test that shows even that mints no production verifier; off by default
    loadP5WorkshopProfile: (bytes: Uint8Array) => {
      const loaded = actual.loadP5WorkshopProfile(bytes);
      if (!state.qualifiedVerdict || !loaded.ok) return loaded;
      return {
        ok: true as const,
        value: {
          ...loaded.value,
          intake: {
            ...loaded.value.intake,
            verdict: "HYPOTHETICAL_QUALIFIED",
            adoptable: true,
            qv1: "PASS",
            hold_recipes: [],
            unvalidated_inputs: [],
            held_fields: [],
          },
        },
      };
    },
  };
});

const { loadP5WorkshopProfile, p5SignerKeyId, p5AdoptedCampaignId } =
  await import("../../packages/engine/src/owners/p5-profile.ts");
// the unmocked loader, to read the verdict the real loader gives for the synthetic source
const realLoader = (
  await vi.importActual<typeof import("../../packages/engine/src/owners/p5-profile.ts")>(
    "../../packages/engine/src/owners/p5-profile.ts",
  )
).loadP5WorkshopProfile;
const { productionReleaseAuthentication } =
  await import("../../packages/engine/src/owners/p5-release-auth.ts");
const { PROFILE_ID, bytesOf, syntheticSuccessor } =
  await import("../support/p5-profile-fixture.ts");
const { disposableKey, rawIssue } = await import("../support/p5-b1-release-fixture.ts");

afterEach(() => {
  state.row = undefined;
  state.id = undefined;
  state.qualifiedVerdict = false;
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

/** What each refusal says: a consistency refusal names the mismatch; the fence names the verdict or the missing qualification evidence. */
const FENCE = /bounded intake|complete-qualification evidence/;
const CONSISTENCY =
  /does not match its adoption row|not the adopted profile bytes|does not reparse/;

describe("[controls] a consistent synthetic row and its exact source bytes still reach the QUALIFICATION FENCE: no production verifier exists", () => {
  it("the disposable-key synthetic document loads under the strict loader, whose verdict is the bounded intake HOLD, not QV-1", () => {
    const a = adopted();
    expect(a.loaded.ok, JSON.stringify(a.loaded)).toBe(true);
    if (!a.loaded.ok) return;
    expect(p5SignerKeyId(a.doc.signer.public_key_spki_der_base64)).toBe(a.k.keyId);
    // the real loader's verdict for this source: held, never adoptable, never QV-1, with held fields named
    const real = realLoader(a.bytes);
    expect(real.ok).toBe(true);
    if (!real.ok) return;
    expect(real.value.intake).toMatchObject({
      verdict: "BOUNDED_INTAKE_QV1_HOLD",
      adoptable: false,
      qv1: "HOLD",
    });
    expect(real.value.intake.held_fields.length).toBeGreaterThan(0);
  });

  it("a row, the exact held source bytes and every consistency check passing are REFUSED before the archive is touched: no verifier, no origin", () => {
    const a = adopted();
    state.row = a.row;
    state.id = a.id;
    const calls: string[] = [];
    const made = productionReleaseAuthentication(a.id, a.bytes, retained(calls), policy as never);
    expect(made.ok).toBe(false);
    if (made.ok) return;
    expect(made.code).toBe("ADOPTED_SOURCE_UNQUALIFIED");
    expect(made.detail).toMatch(/bounded intake/);
    expect(made.detail).toMatch(/BOUNDED_INTAKE_QV1_HOLD/);
    expect(made).not.toHaveProperty("authenticator");
    // the archive was never asked anything: not a lookup, not a read
    expect(calls).toEqual([]);
  });

  it("even a HYPOTHETICAL qualified loader verdict mints no production verifier: the row carries no qualification evidence, and nothing here supplies one", () => {
    const a = adopted();
    state.row = a.row;
    state.id = a.id;
    state.qualifiedVerdict = true;
    const calls: string[] = [];
    const made = productionReleaseAuthentication(a.id, a.bytes, retained(calls), policy as never);
    expect(made.ok).toBe(false);
    if (made.ok) return;
    expect(made.code).toBe("ADOPTED_SOURCE_UNQUALIFIED");
    expect(made.detail).toMatch(/complete-qualification evidence/);
    expect(calls).toEqual([]);
  });

  it("a fixture-only exercise is the only origin a verifier can have: no production call returns an authenticator for any supply here", () => {
    const calls: string[] = [];
    for (const mutate of [undefined, (d: any) => (d.signer.gm_host_use_authorized = true)]) {
      const a = adopted(mutate);
      state.row = a.row;
      state.id = a.id;
      for (const bytes of [a.bytes, undefined, Buffer.from("{}")]) {
        const made = productionReleaseAuthentication(a.id, bytes, retained(calls), policy as never);
        expect(made.ok).toBe(false);
      }
    }
    expect(calls).toEqual([]);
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
        detail: expect.stringMatching(/not the adopted profile bytes/),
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
      // refused by the row-consistency check itself, not merely by the fence behind it
      expect(r.ok ? "" : r.detail, JSON.stringify(change)).toMatch(CONSISTENCY);
      expect(r.ok ? "" : r.detail, JSON.stringify(change)).not.toMatch(FENCE);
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
      // refused by the profile and row consistency checks themselves, not merely by the fence behind them
      expect(r.ok ? "" : r.detail).toMatch(CONSISTENCY);
      expect(r.ok ? "" : r.detail).not.toMatch(FENCE);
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
      detail: expect.stringMatching(CONSISTENCY),
    });
  });
});
