// P5 B1 (contract half) — the strict ORIGINAL signed message of the dormant C1 release. Shape and structure only: no signature, key, archive
// or owner is involved. MECHANISM ONLY: a message that parses is a well-shaped assertion, never an authority.
import { describe, expect, it } from "vitest";
import {
  GipWorkshopPickupReleaseIssuedSchema,
  P5_RELEASE_MESSAGE_DOMAIN,
  P5_RELEASE_MESSAGE_PURPOSE,
  WorkshopReleaseIssueMessageSchema,
  WorkshopReleaseMessageSchema,
  WorkshopReleaseRevokeMessageSchema,
  gipWorkshopPickupReleaseSelfGrantViolation,
  p5ReleaseMessageViolation,
} from "@immortalis/contracts";
import { WorkshopProductionMessageSchema } from "../../packages/engine/src/owners/workshop/production-auth.ts";
import {
  S1_KEY,
  S1_V1_GROUP,
  noncanonicalIssued,
  v1Record,
} from "../support/p5-s1-release-fixture.ts";
import { disposableKey, rawIssue, rawRevoke, type Raw } from "../support/p5-b1-release-fixture.ts";

const key = disposableKey();
const issue = () => rawIssue(key);
const revoke = () => rawRevoke(key, "c".repeat(64));
const clone = <T>(v: T): T => structuredClone(v);
const edit = (raw: Raw, path: string, value: unknown): Raw => {
  const out = clone(raw);
  const parts = path.split(".");
  let at = out;
  for (const p of parts.slice(0, -1)) at = at[p];
  if (value === undefined) delete at[parts.at(-1)!];
  else at[parts.at(-1)!] = value;
  return out;
};
const accepts = (raw: unknown) => WorkshopReleaseMessageSchema.safeParse(raw).success;

describe("the release message is a separate, strict, closed wire shape", () => {
  it("accepts a well-formed ISSUE and a well-formed REVOKE", () => {
    expect(accepts(issue())).toBe(true);
    expect(accepts(revoke())).toBe(true);
    expect(WorkshopReleaseIssueMessageSchema.safeParse(issue()).success).toBe(true);
    expect(WorkshopReleaseRevokeMessageSchema.safeParse(revoke()).success).toBe(true);
    // a message is exactly one act: neither parser takes the other's
    expect(WorkshopReleaseIssueMessageSchema.safeParse(revoke()).success).toBe(false);
    expect(WorkshopReleaseRevokeMessageSchema.safeParse(issue()).success).toBe(false);
  });

  it("carries the dedicated purpose and domain as literals, distinct from every existing production purpose and domain", () => {
    expect(P5_RELEASE_MESSAGE_DOMAIN).toBe("IMMORTALIS:WORKSHOP:P5:RELEASE:1");
    expect(P5_RELEASE_MESSAGE_PURPOSE).toBe("P5_WORKSHOP_PICKUP_RELEASE");
    for (const purpose of [
      "GM_INITIAL",
      "C54_COVERAGE",
      "OFFICE_REVOCATION",
      "NOTICE_RECIPIENT",
      "PLAYER_CHOICE",
    ])
      expect(accepts(edit(issue(), "purpose", purpose)), purpose).toBe(false);
    expect(accepts(edit(issue(), "domain", "IMMORTALIS:WORKSHOP:PRODUCTION:1"))).toBe(false);
    expect(accepts(edit(issue(), "domain", "IMMORTALIS:WORKSHOP:P5:RELEASE:2"))).toBe(false);
  });

  it("leaves the five existing production purposes and their domain exactly as they are: the old schema takes no release message", () => {
    expect(WorkshopProductionMessageSchema.safeParse(issue()).success).toBe(false);
    expect(WorkshopProductionMessageSchema.safeParse(revoke()).success).toBe(false);
  });

  it("refuses an unknown act, a wrong schema version and a version that is not the act's own", () => {
    expect(accepts(edit(issue(), "act", "RELEASE"))).toBe(false);
    expect(accepts(edit(issue(), "schema_version", 2))).toBe(false);
    expect(accepts(edit(issue(), "release.expected_version", 2))).toBe(false);
    expect(accepts(edit(revoke(), "release.expected_version", 1))).toBe(false);
  });

  it("is closed: every required top-level field is required and no extra field is tolerated anywhere", () => {
    for (const raw of [issue(), revoke()])
      for (const field of Object.keys(raw)) {
        expect(accepts(edit(raw, field, undefined)), `missing ${field}`).toBe(false);
        expect(accepts({ ...raw, extra: 1 }), "extra top-level").toBe(false);
      }
    for (const path of [
      "profile",
      "policy",
      "authority",
      "holder",
      "scope",
      "scope.locality",
      "scope.job",
      "scope.pc",
      "scope.output",
      "scope.acceptance",
      "card",
      "terms",
      "basis",
      "release",
    ])
      expect(accepts(edit(issue(), `${path}.surplus`, true)), `extra in ${path}`).toBe(false);
    for (const path of ["revoke", "revoke.target", "revoke.target_receipt", "revoke.witnesses"])
      expect(accepts(edit(revoke(), `${path}.surplus`, true)), `extra in ${path}`).toBe(false);
  });

  it("carries neither its own digest nor the owner receipt of its own future commit: a circular self-hash or a fabricated receipt cannot parse", () => {
    for (const field of ["message_sha256", "source_receipt", "digest", "signature", "receipt"])
      expect(accepts({ ...issue(), [field]: "d".repeat(64) }), field).toBe(false);
    expect(accepts(edit(issue(), "holder.message_sha256", "d".repeat(64)))).toBe(false);
  });

  it("binds every E identity field: the message has a place for each, and dropping any of them refuses", () => {
    const fields = [
      "campaign_id",
      "profile",
      "constitution_sha256",
      "policy",
      "original_source_id",
      "authority",
      "office_receipt",
      "holder",
      "scope",
      "release",
      "card",
      "basis",
      "act_id",
    ];
    for (const f of fields) expect(Object.keys(issue()), f).toContain(f);
    for (const f of ["target", "target_receipt", "issue_message_sha256", "witnesses"])
      expect(Object.keys(revoke().revoke), f).toContain(f);
    expect(Object.keys(revoke().revoke.witnesses).sort()).toEqual(["acceptance", "fence"]);
  });

  it("refuses malformed hex, identifiers and a release key that is not the one address of its world and operation", () => {
    expect(accepts(edit(issue(), "profile.raw_sha256", "A".repeat(64)))).toBe(false);
    expect(accepts(edit(issue(), "constitution_sha256", "z".repeat(64)))).toBe(false);
    expect(accepts(edit(issue(), "signer_key_id", "short"))).toBe(false);
    expect(accepts(edit(issue(), "act_id", " padded "))).toBe(false);
    expect(accepts(edit(issue(), "release.key", `${S1_KEY}/alias`))).toBe(false);
    expect(accepts(edit(issue(), "release.key", "gip/workshop-pickup-release/other/op"))).toBe(
      false,
    );
  });

  it("refuses a REVOKE that does not target exactly version one of its own release, with its own receipt, and two distinct witnesses", () => {
    expect(accepts(edit(revoke(), "revoke.target.version", 2))).toBe(false);
    expect(accepts(edit(revoke(), "revoke.target.facet", "gip_institution_identity"))).toBe(false);
    expect(accepts(edit(revoke(), "revoke.target.owner", "world_state"))).toBe(false);
    expect(accepts(edit(revoke(), "revoke.target.key", `${S1_KEY}x`))).toBe(false);
    expect(accepts(edit(revoke(), "revoke.target_receipt.group_id", "another-group"))).toBe(false);
    const same = revoke();
    same.revoke.witnesses.fence.key = same.revoke.witnesses.acceptance.key;
    expect(accepts(same)).toBe(false);
    const self = revoke();
    self.revoke.witnesses.fence.key = S1_KEY;
    expect(accepts(self)).toBe(false);
    // the target's group is the committed version-one group the receipt belongs to
    expect(revoke().revoke.target.group_id).toBe(S1_V1_GROUP);
  });

  it("requires each receipt to belong to the pin it accompanies", () => {
    expect(accepts(edit(issue(), "office_receipt.group_id", "elsewhere"))).toBe(false);
    expect(accepts(edit(issue(), "holder.receipt.group_id", "elsewhere"))).toBe(false);
  });
});

describe("the message restates the native release body rules exactly (differential against the dormant S1 schema)", () => {
  // Each entry mutates a field BOTH shapes share. The message and the native release value must be refused by the same rule, in the same words.
  const shared: [string, string, unknown][] = [
    ["world reference", "scope.locality.world.fact_key", "world/not-the-profile"],
    ["locus reference", "scope.locality.locus.fact_key", "world/p5-world/locus/not-this-one"],
    ["request derivation", "scope.job.request_id", "request:other"],
    ["operation identity", "scope.job.operation_id", "request:other"],
    ["conserved reference", "scope.job.conserved_reference", "durable:other"],
    ["expected acceptance", "scope.acceptance.key", "world/p5-world/entity/not-it"],
    ["institution pin", "authority.institution.key", "gip/institution/x/office/y"],
    ["office of another institution", "authority.office.key", "gip/institution/other/office/o"],
    [
      "binding of another office",
      "authority.scope_binding.key",
      "gip/institution/p5-fixture-institution/office/other/scope-binding/b",
    ],
    ["card digest equals text digest", "card.fact_sha256", "e".repeat(64)],
  ];
  it.each(shared)("%s", (_name, path, value) => {
    const native = noncanonicalIssued();
    const nativeEdited = clone(native) as unknown as Raw;
    const messageEdited = edit(issue(), path, value);
    // native paths coincide with the message's for every shared field
    edit(nativeEdited, path, value);
    const at = (root: Raw) => path.split(".").reduce((o, p) => o[p], root);
    expect(at(edit(nativeEdited, path, value))).toEqual(value);
    const nativeResult = GipWorkshopPickupReleaseIssuedSchema.safeParse(
      edit(nativeEdited, path, value),
    );
    const messageResult = WorkshopReleaseIssueMessageSchema.safeParse(messageEdited);
    expect(nativeResult.success).toBe(false);
    expect(messageResult.success).toBe(false);
    const rule = (r: typeof nativeResult | typeof messageResult) =>
      r.success ? null : r.error.issues[0]!.message;
    expect(rule(messageResult)).toBe(rule(nativeResult));
    expect(p5ReleaseMessageViolation(messageEdited as never)).toBe(rule(nativeResult));
  });

  it("both accept the unmutated shared body", () => {
    expect(GipWorkshopPickupReleaseIssuedSchema.safeParse(noncanonicalIssued()).success).toBe(true);
    expect(p5ReleaseMessageViolation(issue() as never)).toBeNull();
  });

  // the structural self-grant rules of the native record check, restated for the message
  const grants: [string, (m: Raw) => void, (v: Raw) => void][] = [
    [
      "authority at the release's own address",
      (m) => (m.authority.order.key = S1_KEY),
      (v) => (v.authority.order.key = S1_KEY),
    ],
    [
      "authority in the release facet",
      (m) => {
        m.authority.order.owner = "gip";
        m.authority.order.facet = "gip_workshop_pickup_release";
      },
      (v) => {
        v.authority.order.owner = "gip";
        v.authority.order.facet = "gip_workshop_pickup_release";
      },
    ],
    [
      "the recipient's binding as an authority",
      (m) => (m.card.fact.key = m.scope.pc.binding.key),
      (v) => (v.card.fact.key = v.scope.pc.binding.key),
    ],
    [
      "the accepted object as a card",
      (m) => (m.card.fact.key = m.scope.acceptance.key),
      (v) => (v.card.fact.key = v.scope.acceptance.key),
    ],
    [
      "the recipient as the releasing holder",
      (m) => (m.holder.holder_id = m.scope.pc.pc_id),
      (v) => (v.exercise.holder.holder_id = v.scope.pc.pc_id),
    ],
  ];
  it.each(grants)("%s", (_name, onMessage, onNative) => {
    const message = issue();
    onMessage(message);
    const value = clone(noncanonicalIssued()) as unknown as Raw;
    onNative(value);
    const nativeRule = gipWorkshopPickupReleaseSelfGrantViolation(
      v1Record(value as never, { key: S1_KEY }),
    );
    expect(nativeRule).not.toBeNull();
    expect(p5ReleaseMessageViolation(message as never)).toBe(nativeRule);
    expect(accepts(message)).toBe(false);
  });
});
