import { fixtureRelayEvidenceVerifier } from "../../packages/operator/src/relay-evidence.ts";
import { randomBytes } from "node:crypto";
import { expect, it } from "vitest";
import {
  BUILD_SPEC_IDENTITY,
  CHRONOLOGY_DOCUMENT_FORMAT,
  SI_SCALE_DECLARATION,
  type ChronologyDocumentV2,
} from "@immortalis/contracts";
import {
  chronologyDocumentHash,
  fixtureMsRelayAdmission,
  fixtureRelayReceiptView,
  FIXTURE_RELAY_METHOD,
  RELAY_METHOD,
  setupIdOf,
  setupMessageHash,
  verifyRelayReceipt,
  type RelayContext,
} from "@immortalis/engine";
import {
  ChronologyCaptureStore,
  captureStartingChronology,
  type CaptureRequestV2,
} from "@immortalis/operator";
import {
  FixtureRelayReceiptCustody,
  fixtureRelaySigner,
  generateFixtureRunnerKeys,
} from "@immortalis/testkit";
import { tempDir } from "../support/tmp.ts";
import { must } from "../support/temporal.ts";

const campaign_id = "fixture:relay-campaign";
const document: ChronologyDocumentV2 = {
  format: CHRONOLOGY_DOCUMENT_FORMAT,
  format_version: 2,
  scale: SI_SCALE_DECLARATION,
  time: { value: 15, unit: "second" },
  statement: "Fixture first light.",
};
const request = {
  campaign_id,
  client: "fixture:client",
  oauth_grant: "fixture:grant",
  authenticated_setup_request_id: "fixture:session-request",
};
const context: RelayContext = {
  ...request,
  request_ref: "fixture:transport-request",
  route: "MS",
  setup_id: setupIdOf(request),
  original_message_hash: setupMessageHash("Exact message.\né"),
  capture_ref: "fixture:capture",
  chronology_document_hash: chronologyDocumentHash(document),
};

it("authenticates a closed receipt and binds both roles to independently supplied context", () => {
  const signer = fixtureRelaySigner(campaign_id);
  const { receipt, hash } = signer.issue(context);
  const check = (expected: RelayContext, receiptToCheck: unknown = receipt, index = hash) =>
    verifyRelayReceipt(signer.trust, receiptToCheck, index, expected, "INPUT_AUTHOR");
  expect(check(context)).toBe(true);
  expect(verifyRelayReceipt(signer.trust, receipt, hash, context, "CHRONOLOGY_CAPTURE")).toBe(true);
  // Even a correctly signed receipt cannot change the context for either role.
  const mismatches = Object.entries(context).map(([field, value]) => {
    const altered =
      value === "MS"
        ? "CORE"
        : /^[0-9a-f]{64}$/.test(value)
          ? (value[0] === "0" ? "1" : "0") + value.slice(1)
          : value + "x";
    const wrong = { ...context, [field]: altered };
    return [
      field,
      check(wrong),
      verifyRelayReceipt(signer.trust, receipt, hash, wrong, "CHRONOLOGY_CAPTURE"),
    ];
  });
  expect(mismatches).toEqual(Object.keys(context).map((field) => [field, false, false]));
  for (const tampered of [
    { ...receipt, extra: null },
    { ...receipt, body: { ...receipt.body, extra: null } },
    { ...receipt, signature: receipt.signature.replace(/=$/, "") },
    { ...receipt, signature: "A".repeat(84) + "AA==" },
    { ...receipt, body: { ...receipt.body, roles: [...receipt.body.roles].reverse() } },
  ])
    expect(check(context, tampered)).toBe(false);
  const signedWrongMethod = signer.issue(context, (b) => {
    b.method_id = RELAY_METHOD;
  });
  expect(check(context, signedWrongMethod.receipt, signedWrongMethod.hash)).toBe(false);
  const signedWrongKey = signer.issue(context, (b) => {
    b.trust_key_id = "fixture:other-key";
  });
  expect(check(context, signedWrongKey.receipt, signedWrongKey.hash)).toBe(false);
  expect(check(context, receipt, "0".repeat(64))).toBe(false);
  const differentKey = fixtureRelaySigner(campaign_id).trust;
  expect(differentKey.key_id).toBe(signer.trust.key_id);
  expect(verifyRelayReceipt(differentKey, receipt, hash, context, "INPUT_AUTHOR")).toBe(false);
});

it("keys checkpoint reuse on copied trust and validated receipt contents while leaving recorded history stable", () => {
  const signer = fixtureRelaySigner(campaign_id);
  const first = signer.issue(context);
  const second = signer.issue({ ...context, capture_ref: "fixture:another-capture" });
  const input = new Map([[first.hash, structuredClone(first.receipt)]]);
  const pin = { ...signer.trust };
  const view = fixtureRelayReceiptView(pin, input);
  const key = generateFixtureRunnerKeys();
  const actor = {
    key_id: key.keyId,
    public_key: key.publicKeySpkiBase64,
    driver_id: "fixture:actor",
    driver_config_hash: BUILD_SPEC_IDENTITY.spec_lock_sha256,
  };
  const initial = fixtureMsRelayAdmission(actor, view);
  const other = fixtureRelaySigner(campaign_id);
  pin.public_key = other.trust.public_key;
  input.get(first.hash)!.signature = second.receipt.signature;
  input.clear();
  expect(view.trust).toEqual(signer.trust);
  expect(view.read(first.hash)).toEqual(first.receipt);
  expect(Object.isFrozen(view.read(first.hash)?.body)).toBe(true);
  const restarted = fixtureMsRelayAdmission(
    actor,
    fixtureRelayReceiptView(
      signer.trust,
      new FixtureRelayReceiptCustody([[first.hash, first.bytes]]).entries(),
    ),
  );
  const enlarged = fixtureMsRelayAdmission(
    actor,
    fixtureRelayReceiptView(signer.trust, [
      [second.hash, second.receipt],
      [first.hash, first.receipt],
    ]),
  );
  const dropped = fixtureMsRelayAdmission(actor, fixtureRelayReceiptView(signer.trust, []));
  const keySwap = fixtureMsRelayAdmission(actor, fixtureRelayReceiptView(other.trust, []));
  expect(restarted.checkpointVerifierId).toBe(initial.checkpointVerifierId);
  expect(enlarged.historyVerificationId).toBe(initial.historyVerificationId);
  expect(dropped.historyVerificationId).toBe(initial.historyVerificationId);
  expect(enlarged.checkpointVerifierId).not.toBe(initial.checkpointVerifierId);
  expect(dropped.checkpointVerifierId).not.toBe(initial.checkpointVerifierId);
  expect(keySwap.checkpointVerifierId).not.toBe(dropped.checkpointVerifierId);
  expect(() => fixtureRelayReceiptView(pin, [[first.hash, first.receipt]])).toThrow();
  expect(() => fixtureRelayReceiptView(signer.trust, [[first.hash, second.receipt]])).toThrow();
});

it("re-proves an exact capture before reuse and skips a foreign capture of the same document and grade", async () => {
  const signer = fixtureRelaySigner(campaign_id);
  const secondContext = {
    ...context,
    capture_ref: "fixture:other-capture",
    request_ref: "fixture:other-transport",
  };
  const first = signer.issue(context);
  const second = signer.issue(secondContext);
  const retained = [
    [first.hash, first.bytes],
    [second.hash, second.bytes],
  ] as const;
  const store = new ChronologyCaptureStore({ dir: tempDir(), macKey: randomBytes(32) });
  const capture = (
    expected: RelayContext,
    hash: string,
    bytes: typeof retained | [] = retained,
  ) => {
    const req: CaptureRequestV2 = {
      capture_ref: expected.capture_ref,
      authored: { statement: document.statement, ...document.time },
      declares_one_si_second_per_unit: true,
      grade: "ORIGINAL_MESSAGE_VERIFIED",
      source: {
        method_id: FIXTURE_RELAY_METHOD,
        client: expected.client,
        oauth_grant: expected.oauth_grant,
        request_ref: expected.request_ref,
        original_message_hash: expected.original_message_hash,
        attestation_hash: hash,
      },
    };
    const verifier = fixtureRelayEvidenceVerifier(
      signer.trust,
      new FixtureRelayReceiptCustody(bytes),
    );
    return captureStartingChronology(
      {
        campaignId: campaign_id,
        store,
        policy: { syntheticEvidence: "REQUIRE" },
        verifier,
        relayRequest: expected,
      },
      req,
    );
  };
  const accepted = await must(capture(context, first.hash));
  expect(await must(capture(context, first.hash))).toEqual(accepted);
  expect(await capture(context, first.hash, [])).toMatchObject({
    ok: false,
    error: { code: "UNRESOLVED_AUTHORITY" },
  });
  expect(await capture(secondContext, first.hash)).toMatchObject({
    ok: false,
    error: { code: "UNRESOLVED_AUTHORITY" },
  });
  expect(await must(capture(secondContext, second.hash))).toMatchObject({
    capture_ref: secondContext.capture_ref,
    document_hash: accepted.document_hash,
    source: { attestation_hash: second.hash, request_ref: secondContext.request_ref },
  });
});
