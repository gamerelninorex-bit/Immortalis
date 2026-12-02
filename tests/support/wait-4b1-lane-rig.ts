/* eslint-disable @typescript-eslint/no-explicit-any -- the rig pokes at raw facts, stored values and the fact map */
// WAIT-4B.1 (#128) — TEST SUPPORT. The genuine B3 Lane X IF-6b rig of the accepted WAIT-4B.0 characterization (tests/integration/wait-4b0-recovery-witness.test.ts),
// reproduced here so that a second test file can drive the SAME construction: the genuine Lane X identity with its signed DISPOSABLE owner fixture, taken exactly to OPEN
// through the real enrolment, the real marker and the real OPEN, and (optionally) the real GIP revocation route. It is a scripted TESTKIT mechanism exercise (T1), never a
// live GM wait, an AI GM, a named client, retained storage or a production source.
//
// This module deliberately imports ONLY the route that exists on the pre-extraction base (`advanceWorkshopWaitStage`), never the WAIT-4B.1 seam, so the very same file can be
// run unchanged against the unmodified base to capture the BEFORE bytes (see tests/integration/wait-4b1-owner-derivation.test.ts, BASELINE).
import {
  GmWaitMarkerSchema,
  GmWaitTransactionAuthoritySchema,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  canonicalJson,
  TEMPORAL_STATE_KEY,
  temporalGmWaitByPcKey,
  temporalGmWaitMarkerKey,
  temporalTransactionAuthorityKey,
  temporalTransactionKey,
} from "@immortalis/contracts";
import {
  WORKSHOP_SECOND,
  WorkshopDutySchema,
  WorkshopNoticeEnrolmentSchema,
  workshopReservationKey,
} from "../../packages/contracts/src/workshop-opening.ts";
import {
  CanonicalCampaign,
  GmWaitCustody,
  StageProviderRegistry,
  TemporalCoordinator,
  factKind,
  sha256Canonical,
  type CampaignState,
} from "@immortalis/engine";
import { fixtureWorld, publication } from "@immortalis/testkit";
import type { FsOps } from "../../packages/engine/src/persistence/fs-ops.ts";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { gmWaitFenceOf, registerGmWaitFence } from "../../packages/engine/src/gm-wait-custody.ts";
import { gmWaitX } from "../../packages/engine/src/gm-wait-identity.ts";
import { fixtureMsEconomyForwardAdmission } from "../../packages/engine/src/owners/admission.ts";
import { WorkshopGipAdapter } from "../../packages/engine/src/owners/workshop/gip-direction.ts";
import { advanceWorkshopWaitStage } from "../../packages/engine/src/owners/workshop/lane-x.ts";
import { WorkshopNoticeAdapter } from "../../packages/engine/src/owners/workshop/notice-publication.ts";
import { workshopNoticeTemporalObject } from "../../packages/engine/src/owners/workshop/notice-temporal.ts";
import { workshopView } from "../../packages/engine/src/owners/workshop/publication.ts";
import {
  if6bDueForOpenWait,
  if6bOccurrenceBoundary,
  if6bWorkHorizon,
} from "../../packages/engine/src/temporal/if6b-stage.ts";
import { proofOf, txOf } from "../integration/b2-support.ts";
import { signedWorkshopLaneX } from "./b3-lane-x.ts";
import { openWorkshop, openingPublication, registersLegacyNoticeObject } from "./b3-opening.ts";
import { must } from "./temporal.ts";

export const kernelRule = factKind("temporal_state").rule;
/** Economy stage class: the draft, then the realized-access FORWARD constructor */
export const CLASSES = [[false], [true]] as const;

/**
 * The genuine Lane X IF-6b rig taken exactly to OPEN, for a wait whose target is `target` workshop-seconds. `revoke` first ends the original instruction through the ACTUAL
 * GIP revocation route (a signed original-office act), the one actually reachable source of an INELIGIBLE_AT_BOUNDARY contrary (C1).
 */
export async function laneRig(
  o: {
    target?: number;
    forward?: boolean;
    revoke?: boolean;
    /**
     * WAIT-4B.2c TESTKIT ONLY: ascending journal revisions to which UNRELATED, ordinary canonical world publications (the real `establishWorld` owner route; an extension cannot be
     * used, its wrapper drops the IF-6b runtime so every owner stage is refused) lengthen the journal BEFORE the wait is enrolled.
     * Reaching a multiple of the checkpoint interval makes the package write a real, non-genesis checkpoint; after each target the campaign is cold-reopened in the ordinary
     * (non-audit) way, so the wait is begun on a core seeded from that checkpoint. Absent, the rig is exactly the WAIT-4B.1 rig.
     */
    pad?: readonly number[];
    /**
     * WAIT-4B.2d TESTKIT ONLY: like `pad`, but the unrelated publications (and the cold reopen) come AFTER the real marker and BEFORE the real OPEN, so a real non-genesis checkpoint is written that
     * already holds the wait's immutable marker (index MARKED, no OPEN, nothing ACTIVE). Absent, the rig is unchanged.
     */
    padBeforeOpen?: readonly number[];
  } = {},
) {
  const forward = o.forward ?? false;
  let signed!: ReturnType<typeof signedWorkshopLaneX>;
  const h0 = await openWorkshop("glassbell", {
    ...(forward ? { laneXAdmission: fixtureMsEconomyForwardAdmission } : {}),
    laneX(k) {
      signed = signedWorkshopLaneX(k, !forward);
      return signed.fixture;
    },
  });
  /** the same cold open the harness does, optionally through a byte-counting filesystem */
  const openAgain = (audit: boolean, fs?: FsOps) =>
    must(
      CanonicalCampaign.open(h0.dir, {
        ...(audit ? { audit: true as const } : {}),
        testkitFixtureAdmission: h0.admission,
        ...(fs ? { fs } : {}),
      }),
    );
  let active0 = h0.campaign;
  let padded = 0;
  for (const to of o.pad ?? []) {
    while (active0.store.head().revision < to)
      await must(
        active0.establishWorld({
          ...publication(3000 + padded),
          world: fixtureWorld({ world_id: `wait-4b2c-unrelated-world-${padded++}` }),
        }),
      );
    await active0.close();
    active0 = await openAgain(false);
  }
  const h = {
    ...h0,
    campaign: active0,
    store: active0.store,
    register: new TemporalCoordinator(active0.store, new StageProviderRegistry()),
  };
  const proof = proofOf();
  const x = (gmWaitX("session-original-1", "1") as { x: string }).x;
  const target = { unit: WORKSHOP_SECOND, value: o.target ?? 600 };
  const policy = {
    catalogueSha256: GM_WAIT_CATALOGUE_CURRENT_SHA256,
    historyVerificationId: h.admission.historyVerificationId!,
    kernelRule,
  };
  const store0 = h.campaign.store;
  const duty = store0.listFacts().find((f) => WorkshopDutySchema.safeParse(f.value).success)!;
  const root = signed.authorize(workshopView(store0), x, duty.key);
  const enrolled = await must(
    new WorkshopNoticeAdapter(
      store0,
      policy.historyVerificationId,
      signed.fixture.noticeSource,
    ).enrol(x, duty.key)!,
  );
  const enrolment = store0
    .listFacts()
    .find(
      (f) =>
        f.provenance.group_id === enrolled.receipt.group_id &&
        WorkshopNoticeEnrolmentSchema.safeParse(f.value).success,
    )!;
  if (registersLegacyNoticeObject(h.admission.historyVerificationId))
    await must(
      h.register.registerObject({
        ...openingPublication("notice-object"),
        object: workshopNoticeTemporalObject(
          enrolment,
          store0.getFact(h.charterInput.production_operation)!,
        )!,
      }),
    );
  if (o.revoke) {
    const instruction = store0.getFact(
      WorkshopDutySchema.parse(duty.value).issued_instruction.key,
    )!;
    const request = signed.authorizeRevocation(workshopView(store0), instruction);
    await must(
      new WorkshopGipAdapter(store0, h.profile, policy.historyVerificationId).revokeInstruction(
        instruction.key,
        request,
        signed.fixture.noticeSource.revocationSource,
      )!,
    );
  }
  let clock0 = new GmWaitCustody(store0, policy);
  await must(
    clock0.publishMarker({
      proof,
      initialRequestSha256: root,
      request: {
        cause: "fixture:addressed-notice",
        triggerRef: "fixture:request",
        target,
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
  if (o.padBeforeOpen?.length) {
    for (const to of o.padBeforeOpen) {
      while (h.campaign.store.head().revision < to)
        await must(
          h.campaign.establishWorld({
            ...publication(5000 + padded),
            world: fixtureWorld({ world_id: `wait-4b2d-unrelated-world-${padded++}` }),
          }),
        );
      await h.campaign.close();
      h.campaign = await openAgain(false);
      h.store = h.campaign.store;
      h.register = new TemporalCoordinator(h.campaign.store, new StageProviderRegistry());
    }
    clock0 = new GmWaitCustody(h.campaign.store, policy);
  }
  await must(clock0.open(proof));
  const rig = {
    h,
    signed,
    proof,
    x,
    target,
    policy,
    duty,
    enrolment,
    pc: h.source.pc.id,
    /** the package directory (read-only use) */
    dir: h0.dir as string,
    forward,
    active: h.campaign,
    store: h.campaign.store,
    clock: clock0,
    /** a cold restart: close, then reopen from the retained journal (optionally under the strict audit replay) */
    async reopen(audit = false, fs?: FsOps) {
      const head = rig.store.head();
      await rig.active.close();
      rig.active = fs
        ? await openAgain(audit, fs)
        : await must(audit ? h.reopen({ audit: true }) : h.reopen());
      rig.store = rig.active.store;
      rig.clock = new GmWaitCustody(rig.store, policy);
      return head;
    },
    /** the actual owner route: derive the next due stage from the committed prestate and commit it through the common store */
    advance: () => advanceWorkshopWaitStage(rig.store, x, signed.fixture.noticeSource),
    close: () => rig.active.close().catch(() => undefined),
  };
  return rig;
}
export type LaneRig = Awaited<ReturnType<typeof laneRig>>;

/** every durable fact a pure derivation must leave byte-equal, plus the head and the derived fence */
export function snap(r: LaneRig) {
  const get = (key: string) => r.store.getFact(key);
  return {
    head: r.store.head(),
    clock: get(TEMPORAL_STATE_KEY),
    boundaries: get(TEMPORAL_BOUNDARY_INDEX_KEY),
    index: get(temporalGmWaitByPcKey(r.pc)),
    marker: get(temporalGmWaitMarkerKey(r.x)),
    authority: get(temporalTransactionAuthorityKey(txOf(r.x))),
    seal: get(temporalTransactionKey(txOf(r.x))),
    enrolment: get(r.enrolment.key),
    slot: get(workshopReservationKey(r.store.head().campaign_id, r.pc)),
    fence: gmWaitFenceOf(r.store.canonicalState!()),
  };
}
export const credited = (r: LaneRig) =>
  gmWaitFenceOf(r.store.canonicalState!()).stages?.length ?? 0;
export const stateOf = (r: LaneRig) => r.store.canonicalState!();
/** a doctored COPY of the committed state (the fence is re-registered so the copy is judged as the original would be); nothing is written to the store */
export const copyWith = (state: CampaignState, edit: (facts: Map<string, any>) => void) => {
  const facts = new Map(state.facts);
  edit(facts);
  const changed = { ...state, facts } as CampaignState;
  registerGmWaitFence(changed, gmWaitFenceOf(state));
  return changed;
};

/** the declarations of the OPEN X as the ACTUAL boundary index and objects declare them, in the order the owner route credits them */
export function roster(r: LaneRig) {
  const state = stateOf(r);
  const marker = GmWaitMarkerSchema.parse(state.facts.get(temporalGmWaitMarkerKey(r.x))!.value);
  const authority = GmWaitTransactionAuthoritySchema.parse(
    state.facts.get(temporalTransactionAuthorityKey(txOf(r.x)))!.value,
  );
  const due = if6bDueForOpenWait(state, marker, authority.requested.target)!;
  return due.flatMap(({ entry, object }) =>
    (object?.dependencies ?? []).map((decl) => ({
      at: entry.at.value,
      op: `${decl.stage.owner_operation.owner}:${decl.stage.owner_operation.operation}`,
      decl,
    })),
  );
}
export const EXPECTED_ROSTER = [
  [300, "health:health-retire-glassbell-condition"],
  [600, "production:production-complete-operation"],
  [600, "world_state:world-state-accept-fallback-durable"],
  [600, "economy:economy-record-realized-access"],
  [600, "world_state:world-state-occur-addressed-notice"],
] as const;

/** the governing horizon the actual owner route uses: the cut stays CLOSED at the cue instant until the occurrence stage is credited with a contrary */
export const horizonOf = (r: LaneRig) => {
  const state = stateOf(r);
  const marker = GmWaitMarkerSchema.parse(state.facts.get(temporalGmWaitMarkerKey(r.x))!.value);
  return if6bWorkHorizon(
    if6bOccurrenceBoundary(state, marker),
    r.target,
    gmWaitFenceOf(state).stages ?? [],
  ).value;
};

/**
 * A run-independent fingerprint of a commit group. The disposable owner fixture is signed with fresh material on every run, so every identity derived from it
 * (`fixture:C54:<hash>`, `B3-CHOICE:<hash>`, each `workshop-group:<hash>`, the witness and binding digests) differs from run to run even for identical code. Every 64-hex
 * identifier is therefore renamed by first appearance in the canonical JSON before hashing: two groups share a fingerprint exactly when they are structurally identical
 * AND relate their identities identically. It cannot tell one consistent identity from another, so the stable identity fields (`group_id`, `intent_id`, `cause`) are
 * asserted raw alongside it, never through it.
 */
export function normalizedGroupSha256(group: unknown): string {
  const seen = new Map<string, string>();
  const text = canonicalJson(group).replace(/[0-9a-f]{64}/g, (h) => {
    let n = seen.get(h);
    if (n === undefined) {
      n = `<H${seen.size}>`;
      seen.set(h, n);
    }
    return n;
  });
  return sha256Canonical({ normalized_group: text });
}
