// F-014B P-7 E2 (BLUE WAIT-6 / P7-E2 brief, issue #180) - TEST-ONLY driver that reaches the ORIGINAL post-seal, pre-reconciliation window of the
// Workshop addressed-notice receipt through the REAL owner path (signed disposable B3 Lane X sources, the real Temporal custody and stage
// owners, the real Health close). Nothing here fabricates a fact, a signature, a seal or a receipt: every journal group is committed by the
// owners' own adapters, and the one receipt is published by `publishWorkshopReceipt` exactly as in the B3 Lane X regression
// (tests/integration/b3-lane-x.test.ts). It mirrors the `positive`, `contrary` and `unknown-hearing` modes of that regression and nothing else.
import {
  PLAYER_CHARACTER_BINDING_KEY,
  type CommitReceipt,
  type OwnerFact,
} from "@immortalis/contracts";
import {
  WorkshopDutySchema,
  WorkshopNoticeEnrolmentSchema,
  WorkshopNoticeOccurrenceSchema,
  WorkshopSensoryCloseSchema,
  WORKSHOP_SECOND,
} from "../../../packages/contracts/src/workshop-opening.ts";
import type { FixtureRunnerKeys } from "@immortalis/testkit";
import {
  GmWaitCustody,
  factKind,
  sha256Canonical,
  type CanonicalCampaign,
} from "@immortalis/engine";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../../packages/engine/src/gm-wait-catalogue-current.ts";
import { gmWaitX } from "../../../packages/engine/src/gm-wait-identity.ts";
import { WorkshopGipAdapter } from "../../../packages/engine/src/owners/workshop/gip-direction.ts";
import { WorkshopHealthAdapter } from "../../../packages/engine/src/owners/workshop/health-sensory.ts";
import { advanceWorkshopWaitStage } from "../../../packages/engine/src/owners/workshop/lane-x.ts";
import { publishWorkshopReceipt } from "../../../packages/engine/src/owners/workshop/epistemic-notice.ts";
import { WorkshopNoticeAdapter } from "../../../packages/engine/src/owners/workshop/notice-publication.ts";
import { workshopNoticeTemporalObject } from "../../../packages/engine/src/owners/workshop/notice-temporal.ts";
import { workshopView } from "../../../packages/engine/src/owners/workshop/publication.ts";
import { signedWorkshopLaneX } from "../b3-lane-x.ts";
import { openWorkshop, openingPublication, registersLegacyNoticeObject } from "../b3-opening.ts";
import { must } from "../temporal.ts";
import { proofOf } from "../../integration/b2-support.ts";

export type ReceiptScenarioMode = "positive" | "contrary" | "unknown-hearing";

/** Everything the E2 witness tests need, at the point the owner could publish (or has refused to publish) the addressed-notice receipt. */
export interface ReceiptScenario {
  readonly mode: ReceiptScenarioMode;
  readonly h: Awaited<ReturnType<typeof openWorkshop>>;
  readonly signed: ReturnType<typeof signedWorkshopLaneX>;
  /** the disposable signing keys of this owner path (public bodies and signatures are what is retained; this lets a test re-derive the SAME signer) */
  readonly keys: FixtureRunnerKeys;
  readonly x: string;
  readonly policy: {
    readonly catalogueSha256: string;
    readonly historyVerificationId: string;
    readonly kernelRule: ReturnType<typeof factKind>["rule"];
  };
  /** the live campaign handle (replaced by `reopen`) */
  campaign(): CanonicalCampaign;
  clock(): GmWaitCustody;
  /** the original occurrence fact, or undefined where the notice did not occur (contrary) */
  readonly occurrence: OwnerFact | undefined;
  readonly event: ReturnType<typeof WorkshopNoticeOccurrenceSchema.parse> | undefined;
  /** the REAL owner publication of the receipt with the signed recipient source as it stands now (undefined: the owner refused) */
  publishReceipt(): ReturnType<typeof publishWorkshopReceipt>;
  /** the signed recipient authority, signed exactly as the B3 regression does */
  authorizeRecipient(): void;
  /** close this campaign and cold-reopen it from disk at the same head; returns the new handle */
  reopen(): Promise<CanonicalCampaign>;
  /** the journal receipt of the sealed Temporal transaction of this wait */
  readonly sealReceipt: CommitReceipt;
}

/**
 * Drives one signed disposable Lane X owner path to the sealed state, then the real Health close: the exact `positive` / `contrary` /
 * `unknown-hearing` prefix of the B3 Lane X regression. It stops BEFORE the receipt: the caller decides whether and when the real owner
 * publishes it, and nothing is reconciled (the by-PC index stays OPEN: the window in which the receipt is published).
 */
export async function reachReceiptWindow(mode: ReceiptScenarioMode): Promise<ReceiptScenario> {
  let signed!: ReturnType<typeof signedWorkshopLaneX>;
  let signer!: FixtureRunnerKeys;
  const h = await openWorkshop("glassbell", {
    laneX(keys) {
      signer = keys;
      signed = signedWorkshopLaneX(keys, true);
      return signed.fixture;
    },
  });
  const proof = proofOf();
  const x = (gmWaitX("session-original-1", "1") as { x: string }).x;
  const earned = { unit: WORKSHOP_SECOND, value: 600 };
  const policy = {
    catalogueSha256: GM_WAIT_CATALOGUE_CURRENT_SHA256,
    historyVerificationId: h.admission.historyVerificationId!,
    kernelRule: factKind("temporal_state").rule,
  };
  let active = h.campaign;
  let clock = new GmWaitCustody(active.store, policy);
  const store = () => active.store;
  const duty = store()
    .listFacts()
    .find((f) => WorkshopDutySchema.safeParse(f.value).success)!;
  const root = signed.authorize(workshopView(store()), x, duty.key);
  const publisher = new WorkshopNoticeAdapter(
    store(),
    policy.historyVerificationId,
    signed.fixture.noticeSource,
  );
  const enrolled = await must(publisher.enrol(x, duty.key)!);
  const enrolment = store()
    .listFacts()
    .find(
      (f) =>
        f.provenance.group_id === enrolled.receipt.group_id &&
        WorkshopNoticeEnrolmentSchema.safeParse(f.value).success,
    )!;
  const operation = store().getFact(h.charterInput.production_operation)!;
  const object = workshopNoticeTemporalObject(enrolment, operation)!;
  if (registersLegacyNoticeObject(h.admission.historyVerificationId))
    await must(h.register.registerObject({ ...openingPublication("notice-object"), object }));
  if (mode === "contrary") {
    const instruction = store().getFact(
      WorkshopDutySchema.parse(duty.value).issued_instruction.key,
    )!;
    const request = signed.authorizeRevocation(workshopView(store()), instruction);
    const gip = new WorkshopGipAdapter(store(), h.profile, policy.historyVerificationId);
    await must(
      gip.revokeInstruction(
        instruction.key,
        request,
        signed.fixture.noticeSource.revocationSource,
      )!,
    );
  }
  await must(
    clock.publishMarker({
      proof,
      initialRequestSha256: root,
      request: {
        cause: "fixture:addressed-notice",
        triggerRef: "fixture:request",
        target: earned,
        publication: { basis: "fixture-basis", secrecy: "fixture-sealed" },
      },
      preparation: {
        kind: "OWNER_PENDING_ENROLMENT" as const,
        owner: enrolment.owner,
        fact: {
          key: enrolment.key,
          version: enrolment.version,
          group_id: enrolment.provenance.group_id,
        },
        digest: sha256Canonical(enrolment.value),
      },
    }),
  );
  await must(clock.open(proof));
  for (let n = 0; n < 5; n++) {
    const next = await advanceWorkshopWaitStage(store(), x, signed.fixture.noticeSource);
    if (next.status !== "STAGE" || !next.result.ok)
      throw new Error(`stage ${n} did not credit: ${JSON.stringify(next)}`);
  }
  if (
    JSON.stringify(await advanceWorkshopWaitStage(store(), x, signed.fixture.noticeSource)) !==
    JSON.stringify({ status: "READY_TO_SEAL" })
  )
    throw new Error("the wait was not ready to seal");
  const sealReceipt = (await must(clock.sealOwn(x))).receipt;
  const occurrence = store()
    .listFacts()
    .find((f) => WorkshopNoticeOccurrenceSchema.safeParse(f.value).success);
  const event = occurrence ? WorkshopNoticeOccurrenceSchema.parse(occurrence.value) : undefined;
  if (mode === "contrary") {
    if (occurrence) throw new Error("the revoked duty must not produce an occurrence");
  } else {
    if (!occurrence || !event) throw new Error("the notice did not occur");
    const anchor = store().committedGroup(h.anchor.receipt.intent_id)!.writes[0]!.key;
    const health = new WorkshopHealthAdapter(store(), h.profile, policy.historyVerificationId);
    await must(
      health.closeAuditoryFunction(
        occurrence.key,
        mode === "unknown-hearing" ? undefined : anchor,
      )!,
    );
    const closes = store()
      .listFacts()
      .flatMap((f) => {
        const v = WorkshopSensoryCloseSchema.safeParse(f.value);
        return v.success ? [v.data] : [];
      });
    if (
      closes.length !== 1 ||
      closes[0]!.result !== (mode === "unknown-hearing" ? "UNKNOWN" : "AVAILABLE")
    )
      throw new Error("the Health close is not the one the mode names");
  }
  return {
    mode,
    h,
    signed,
    keys: signer,
    x,
    policy,
    campaign: () => active,
    clock: () => clock,
    occurrence,
    event,
    sealReceipt,
    authorizeRecipient() {
      if (!occurrence || !event) throw new Error("no occurrence to address");
      signed.authorizeRecipient(occurrence, event, store().getFact(PLAYER_CHARACTER_BINDING_KEY)!);
    },
    publishReceipt() {
      if (!occurrence) return undefined;
      return publishWorkshopReceipt(
        store(),
        occurrence.key,
        signed.fixture.noticeSource.recipientSource,
      );
    },
    async reopen() {
      await active.close();
      active = await must(h.reopen());
      clock = new GmWaitCustody(active.store, policy);
      return active;
    },
  };
}
