import { fixtureRelayEvidenceVerifier } from "../../packages/operator/src/relay-evidence.ts";
import { randomBytes } from "node:crypto";
import { vi, expect, it } from "vitest";
import {
  BUILD_SPEC_IDENTITY,
  CHRONOLOGY_DOCUMENT_FORMAT,
  SI_SCALE_DECLARATION,
  type ChronologyDocumentV2,
} from "@immortalis/contracts";
import * as engine from "@immortalis/engine";
import {
  CanonicalCampaign,
  canonicalAdmission,
  chronologyDocumentHash,
  fixtureMsRelayAdmission,
  fixtureRelayReceiptView,
  FIXTURE_RELAY_METHOD,
  RELAY_METHOD,
  setupIdOf,
  setupMessageHash,
  scanInitialSetup,
  storeBindings,
  verifyRelayReceipt,
  type RelayContext,
} from "@immortalis/engine";
import {
  enrollFixtureRelayAdmission,
  relayViewOf,
} from "../../packages/engine/src/initial-setup/relay-receipt.ts";
import {
  ChronologyCaptureStore,
  InitialSetupService,
  PrivateRunner,
  UnavailableEvidenceVerifier,
  captureStartingChronology,
  type CaptureRequestV2,
} from "@immortalis/operator";
import {
  FixtureEvidenceVerifier,
  FixtureRelayReceiptCustody,
  ScriptedIsolatedDriver,
  SYNTH_EXTENSION,
  delegatingScene,
  delegatingScope,
  fixtureRelaySigner,
  generateFixtureRunnerKeys,
} from "@immortalis/testkit";
import { factsOf, openFixtureCampaign } from "../support/initial-setup.ts";
import { snapshotDir, tempDir } from "../support/tmp.ts";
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

const captureRequest = (
  expected: RelayContext,
  hash: string,
  method_id: string = FIXTURE_RELAY_METHOD,
): CaptureRequestV2 => ({
  capture_ref: expected.capture_ref,
  authored: { statement: document.statement, ...document.time },
  declares_one_si_second_per_unit: true,
  grade: "ORIGINAL_MESSAGE_VERIFIED",
  source: {
    method_id,
    client: expected.client,
    oauth_grant: expected.oauth_grant,
    request_ref: expected.request_ref,
    original_message_hash: expected.original_message_hash,
    attestation_hash: hash,
  },
});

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
      captureRequest(expected, hash),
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

it("checks the target campaign before consulting receipt custody or the capture store", async () => {
  const dir = tempDir();
  const store = new ChronologyCaptureStore({ dir, macKey: randomBytes(32) });
  const signer = fixtureRelaySigner(campaign_id);
  const { hash, bytes } = signer.issue(context);
  const custody = new FixtureRelayReceiptCustody([[hash, bytes]]);
  const readReceipt = vi.spyOn(custody, "readRelayReceipt");
  const verifier = fixtureRelayEvidenceVerifier(signer.trust, custody);
  const request = captureRequest(context, hash);
  const valid = {
    campaignId: campaign_id,
    store,
    verifier,
    policy: { syntheticEvidence: "REQUIRE" } as const,
    relayRequest: context,
  };
  const original = await must(captureStartingChronology(valid, request));
  expect(await must(captureStartingChronology(valid, request))).toEqual(original);
  const before = snapshotDir(dir);
  readReceipt.mockClear();
  const all = vi.spyOn(store, "all");
  const read = vi.spyOn(store, "read");
  const create = vi.spyOn(store, "create");
  expect(
    await captureStartingChronology({ ...valid, campaignId: "fixture:other-campaign" }, request),
  ).toMatchObject({ ok: false, error: { code: "UNRESOLVED_AUTHORITY" } });
  for (const operation of [readReceipt, all, read, create])
    expect(operation).not.toHaveBeenCalled();
  expect(snapshotDir(dir)).toEqual(before);
});

it("refuses unbranded relay evidence and both relay methods at the production capture boundary", async () => {
  const dir = tempDir();
  const store = new ChronologyCaptureStore({ dir, macKey: randomBytes(32) });
  const { hash } = fixtureRelaySigner(campaign_id).issue(context);
  const noProof = vi.fn(async () => false);
  const capture = { campaignId: campaign_id, store, relayRequest: context };
  expect(
    await captureStartingChronology(
      {
        ...capture,
        policy: { syntheticEvidence: "REQUIRE" },
        verifier: { tier: "T1_DOUBLE", verifyOriginalMessage: noProof },
      },
      captureRequest(context, hash),
    ),
  ).toMatchObject({ ok: false, error: { code: "UNRESOLVED_AUTHORITY" } });
  expect(noProof).not.toHaveBeenCalled();
  const production = {
    ...capture,
    policy: { syntheticEvidence: "REJECT" } as const,
    verifier: UnavailableEvidenceVerifier,
  };
  for (const [method, code] of [
    [RELAY_METHOD, "UNRESOLVED_AUTHORITY"],
    [FIXTURE_RELAY_METHOD, "RESERVED_NAMESPACE"],
  ] as const) {
    expect(
      await captureStartingChronology(production, captureRequest(context, hash, method)),
    ).toMatchObject({ ok: false, error: { code } });
  }
  expect(snapshotDir(dir)).toEqual({});
});

it("keeps relay admission and extension checkpoint bindings private and immutable", async () => {
  const signer = fixtureRelaySigner(campaign_id);
  const enrolled = fixtureRelayReceiptView(signer.trust, []);
  const keys = generateFixtureRunnerKeys();
  const actor = {
    key_id: keys.keyId,
    public_key: keys.publicKeySpkiBase64,
    driver_id: "fixture:actor",
    driver_config_hash: BUILD_SPEC_IDENTITY.spec_lock_sha256,
  };
  expect(engine).not.toHaveProperty("bindRelayReceiptView");
  expect(engine).not.toHaveProperty("enrollFixtureRelayAdmission");
  expect(engine).not.toHaveProperty("relayViewOf");
  expect(() => fixtureMsRelayAdmission(actor, { ...enrolled })).toThrow(
    "unverified relay receipt view",
  );
  const bound = fixtureMsRelayAdmission(actor, enrolled);
  const boundId = bound.checkpointVerifierId;
  const wrapped = (await must(Promise.resolve(storeBindings(SYNTH_EXTENSION, bound)))).admission;
  const ordinary = (await must(Promise.resolve(storeBindings(SYNTH_EXTENSION)))).admission;
  const ordinaryId = ordinary.checkpointVerifierId;
  for (const candidate of [
    canonicalAdmission,
    ordinary,
    { ...ordinary, checkpointVerifierId: boundId! },
  ])
    expect(() => enrollFixtureRelayAdmission(candidate, enrolled)).toThrow(
      "does not name the enrolled fixture policy and receipt view",
    );
  expect(relayViewOf(canonicalAdmission)).toBeUndefined();
  expect(relayViewOf(ordinary)).toBeUndefined();
  expect(relayViewOf({ ...ordinary, checkpointVerifierId: boundId! })).toBeUndefined();
  expect(ordinary.checkpointVerifierId).toBe(ordinaryId);
  const otherView = fixtureRelayReceiptView(fixtureRelaySigner(campaign_id).trust, []);
  for (const current of [bound, wrapped]) {
    expect(() => enrollFixtureRelayAdmission(current, otherView)).toThrow(
      "relay admission is already enrolled",
    );
    expect(relayViewOf(current)).toBe(enrolled);
    expect(Reflect.set(current, "checkpointVerifierId", "fixture:replacement")).toBe(false);
    expect(current.checkpointVerifierId).toBe(boundId);
    expect(relayViewOf({ ...current })).toBeUndefined();
  }
});

it.each(["relay", "ordinary"] as const)(
  "recovers the exact Input across restarts and refuses collisions after a %s Input",
  async (firstMethod) => {
    const message = "Exact message.\né";
    const signer = fixtureRelaySigner(campaign_id);
    const contexts = [
      context,
      { ...context, request_ref: "fixture:second-transport", capture_ref: "fixture:second" },
      (() => {
        const tuple = { ...request, authenticated_setup_request_id: "fixture:second-setup" };
        return {
          ...context,
          ...tuple,
          setup_id: setupIdOf(tuple),
          request_ref: "fixture:third-transport",
          capture_ref: "fixture:third",
        };
      })(),
    ];
    const receipts = contexts.map((entry) => signer.issue(entry));
    const retained = new FixtureRelayReceiptCustody(
      receipts.map(({ hash, bytes }) => [hash, bytes]),
    );
    const ordinary = new FixtureEvidenceVerifier();
    const verifier = fixtureRelayEvidenceVerifier(signer.trust, retained, ordinary);
    const capture = {
      campaignId: campaign_id,
      store: new ChronologyCaptureStore({ dir: tempDir(), macKey: randomBytes(32) }),
      verifier,
      policy: { syntheticEvidence: "REQUIRE" } as const,
    };
    const relay = await Promise.all(
      contexts.map(async (entry, i) => {
        const request = captureRequest(entry, receipts[i]!.hash);
        return {
          ...entry,
          relayRequestRef: entry.request_ref,
          message,
          author: {
            ...ordinary.authoredEvidence({
              message,
              request_ref: entry.request_ref,
              client: entry.client,
              oauth_grant: entry.oauth_grant,
            }),
            method_id: FIXTURE_RELAY_METHOD,
            proof_hash: request.source.attestation_hash,
          },
          chronology: await must(
            captureStartingChronology({ ...capture, relayRequest: entry }, request),
          ),
        };
      }),
    );
    const author = ordinary.authoredEvidence({ message, request_ref: "fixture:ordinary" });
    const oldRoute = {
      client: author.client,
      oauth_grant: author.oauth_grant,
      authenticated_setup_request_id: "fixture:ordinary-setup",
      message,
      author,
      chronology: await must(
        captureStartingChronology(capture, {
          ...captureRequest(context, author.proof_hash, author.method_id),
          capture_ref: "fixture:ordinary-capture",
          source: {
            method_id: author.method_id,
            client: author.client,
            oauth_grant: author.oauth_grant,
            request_ref: author.request_ref,
            original_message_hash: author.original_message_hash,
            attestation_hash: author.proof_hash,
          },
        }),
      ),
    };
    const driver = new ScriptedIsolatedDriver({
      scope: delegatingScope(),
      scene: delegatingScene(),
    });
    const runnerOptions = {
      ...generateFixtureRunnerKeys(),
      driver,
      outboxDir: tempDir(),
      macKey: randomBytes(32),
    };
    const pin = new PrivateRunner(runnerOptions).pin;
    const { key_id, public_key, driver_id, driver_config_hash } = pin;
    const admission = () =>
      fixtureMsRelayAdmission(
        { key_id, public_key, driver_id, driver_config_hash },
        fixtureRelayReceiptView(signer.trust, retained.entries()),
      );
    const { campaign, dir } = await openFixtureCampaign(campaign_id, {}, admission());
    const service = (current: CanonicalCampaign) =>
      new InitialSetupService({
        campaignId: campaign_id,
        route: "MS",
        store: current.store,
        runner: new PrivateRunner(runnerOptions),
        verifier,
        policy: capture.policy,
      });
    const exact = firstMethod === "relay" ? relay[0]! : oldRoute;
    const different = firstMethod === "relay" ? [relay[1]!, relay[2]!, oldRoute] : [relay[0]!];
    const refused = { status: "REFUSED", reason: "RELAY_RECOVERY_MISMATCH" };
    let setupId: string | undefined;
    try {
      const first = service(campaign);
      const admitted = await first.intake(exact);
      expect(admitted).toMatchObject({ status: "ADMITTED" });
      setupId = admitted.setup_id;
      const originalHead = campaign.store.head();
      expect(await first.intake(exact)).toMatchObject({ status: "REPEATED", setup_id: setupId });
      for (const request of different) {
        const response = await first.intake(request);
        expect(response).toMatchObject(refused);
        expect(response).not.toHaveProperty("setup_id");
      }
      expect(campaign.store.head()).toEqual(originalHead);
    } finally {
      await campaign.close();
    }
    const reopened = await must(
      CanonicalCampaign.open(dir, { audit: true, testkitFixtureAdmission: admission() }),
    );
    try {
      const restarted = service(reopened);
      const before = reopened.store.head();
      expect(await restarted.intake(exact)).toMatchObject({
        status: "REPEATED",
        setup_id: setupId,
      });
      for (const request of different) {
        const response = await restarted.intake(request);
        expect(response).toMatchObject(refused);
        expect(response).not.toHaveProperty("setup_id");
      }
      expect(reopened.store.head()).toEqual(before);
      expect(scanInitialSetup(factsOf(reopened.store)).count).toBe(1);
      expect(driver.calls).toHaveLength(0);
    } finally {
      await reopened.close();
    }
  },
);
