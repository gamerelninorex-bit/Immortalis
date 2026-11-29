import {
  BoundaryIndexSchema,
  OWNER_PRODUCTION,
  TEMPORAL_BOUNDARY_INDEX_KEY,
  gmWaitHistoryCarriesForwardAttachment,
  gmWaitHistoryCarriesNextEnrolment,
  gmWaitHistoryCarriesQuietAftermath,
} from "@immortalis/contracts";
import { productionObjectViolation } from "../../production/admission.ts";
import {
  AccessDisseminationEventSchema,
  AccessEventSchema,
  OWNER_EPISTEMIC_ACCESS,
  OWNER_TEMPORAL_KERNEL,
  TemporalObjectSchema,
  type CommitGroup,
} from "@immortalis/contracts";
import {
  WorkshopCharterSchema,
  WorkshopDutySchema,
  WorkshopNoticeEnrolmentSchema,
  WorkshopNoticeReservationSchema,
  WorkshopSensoryCloseSchema,
  workshopReservationKey,
} from "../../../../contracts/src/workshop-opening.ts";
import type { CampaignState } from "../../commit/campaign-core.ts";
import { deriveWorkshopDuty } from "./actor-duty.ts";
import {
  deriveWorkshopCharter,
  deriveWorkshopInstruction,
  deriveWorkshopRevocation,
} from "./gip-direction.ts";
import {
  concernsWorkshopHealth,
  deriveWorkshopAnchor,
  deriveWorkshopClose,
  deriveWorkshopCondition,
  verifyWorkshopRecovery,
  workshopHealthObjectViolation,
} from "./health-sensory.ts";
import { canonicalEqual } from "../../hash.ts";
import { resolveKey } from "../registry.ts";
import { resolveWorkshopKey } from "./registry.ts";
import { reject, type Rejection } from "../rejection.ts";
import { deriveWorkshopExposure } from "./glassbell.ts";
import {
  deriveNoticeEnrolment,
  deriveNoticeOccurrence,
  deriveNoticeSettlement,
  noticeSettlementIsQuiet,
  type WorkshopNoticeSource,
} from "./notice-publication.ts";
import { concernsWorkshopNotice, workshopNoticeObjectViolation } from "./notice-temporal.ts";
import { deriveWorkshopReceipt, type WorkshopRecipientSource } from "./epistemic-notice.ts";
import { workshopHistoryIdOf, type WorkshopHistoryRef } from "./generation.ts";
import type { WorkshopFixtureIdentity } from "./source.ts";

/** An addressed workshop receipt: an Epistemic Access group that publishes to, or disseminates, a workshop notice occurrence. */
export function concernsWorkshopReceipt(group: CommitGroup): boolean {
  return (
    group.owner === OWNER_EPISTEMIC_ACCESS &&
    group.writes.some((w) => {
      if (w.key.startsWith("access/workshop-notice:")) return true;
      const event = AccessDisseminationEventSchema.safeParse(w.value);
      return (
        event.success &&
        resolveWorkshopKey(event.data.source.fact_key)?.id === "world_addressed_notice_occurrence"
      );
    })
  );
}

/** Every group a workshop owner publishes or judges: a workshop-keyed write or an addressed receipt. */
export const workshopBearing = (group: CommitGroup): boolean =>
  concernsWorkshopReceipt(group) ||
  group.writes.some((w) => resolveWorkshopKey(w.key) !== undefined);

export function workshopGroupCheck(
  group: CommitGroup,
  state: CampaignState,
  profile: WorkshopFixtureIdentity | undefined,
  historyId: WorkshopHistoryRef,
  noticeSource?: WorkshopNoticeSource & { readonly recipientSource?: WorkshopRecipientSource },
): Rejection | null | undefined {
  const found = group.writes.find((write) => resolveWorkshopKey(write.key));
  if (!found && group.owner !== OWNER_EPISTEMIC_ACCESS) return undefined;
  const view = {
    campaign_id: state.campaign_id,
    revision: state.revision,
    get: (key: string) => state.facts.get(key),
  };
  if (concernsWorkshopReceipt(group)) {
    const e = AccessEventSchema.safeParse(group.writes[0]?.value);
    const expected =
      profile && e.success && state.campaign_id === profile.campaignId
        ? deriveWorkshopReceipt(view, e.data.source.fact_key, noticeSource?.recipientSource)
        : undefined;
    return expected && canonicalEqual(group, expected)
      ? null
      : reject(
          "REFERENCE_INVALID",
          "an addressed workshop receipt requires original occurrence, Health Close and recipient evidence",
        );
  }
  if (!found) return undefined;
  if (!profile || state.campaign_id !== profile.campaignId) {
    return reject(
      "KEY_NOT_ADMITTED",
      "B3 source requires an isolated byte-bound qualification Profile",
      {
        reason: "WORKSHOP_PROFILE_NOT_ADMITTED",
      },
    );
  }
  const kind = resolveWorkshopKey(found.key)!;
  if (
    group.owner !== kind.owner ||
    group.facet !== kind.facet ||
    found.owner !== kind.owner ||
    found.facet !== kind.facet
  )
    return reject(
      "KEY_NOT_ADMITTED",
      "workshop fact is owned by a different original owner/facet",
      { key: found.key },
    );
  let expected: CommitGroup | undefined;
  switch (kind.id) {
    case "gip_local_completion_notice_charter": {
      const c = WorkshopCharterSchema.safeParse(found.value);
      if (c.success)
        expected = deriveWorkshopCharter(
          view,
          {
            institution: c.data.institution.key,
            office: c.data.office.key,
            scope: c.data.scope.key,
            world: c.data.world.key,
            locus: c.data.locus.key,
            attendant_existence: c.data.attendant_existence.key,
            attendant_post: c.data.attendant_post.key,
            production_operation: c.data.production_operation.key,
          },
          profile,
          historyId,
        );
      break;
    }
    case "gip_local_completion_notice_instruction":
      expected =
        found.expected_version === 0
          ? deriveWorkshopInstruction(view, historyId)
          : group.cause.startsWith("workshop-revocation:")
            ? deriveWorkshopRevocation(
                view,
                found.key,
                group.cause.slice("workshop-revocation:".length),
                noticeSource?.revocationSource,
              )
            : undefined;
      break;
    case "named_actor_local_notice_duty": {
      const duty = WorkshopDutySchema.safeParse(found.value);
      if (duty.success)
        expected = deriveWorkshopDuty(view, duty.data.issued_instruction.key, profile, historyId);
      break;
    }
    case "world_opening_glassbell_exposure":
      expected = deriveWorkshopExposure(view, profile, historyId);
      break;
    case "health_pc_relevant_condition":
      if (found.expected_version > 0) {
        if (
          group.owner === kind.owner &&
          group.facet === kind.facet &&
          found.owner === kind.owner &&
          found.facet === kind.facet &&
          group.campaign_id === view.campaign_id &&
          canonicalEqual(group.rule, kind.rule) &&
          verifyWorkshopRecovery(group, state)
        )
          return null;
        break;
      }
      expected = deriveWorkshopCondition(view, profile, historyId);
      break;
    case "health_pc_sensory_coverage_anchor":
      expected = deriveWorkshopAnchor(view, profile, historyId);
      break;
    case "world_addressed_notice_enrolment": {
      const parsed = WorkshopNoticeEnrolmentSchema.safeParse(found.value);
      if (!parsed.success) break;
      const e = parsed.data;
      if (e.state.status === "PENDING")
        expected =
          // WAIT-4A.2a: a NEW enrolment over a SETTLED predecessor reservation exists only under the selected generation that carries the next-enrolment segment
          found.expected_version === 0 &&
          WorkshopNoticeReservationSchema.safeParse(
            view.get(workshopReservationKey(view.campaign_id, e.binding.pc_id))?.value,
          ).data?.state.status === "SETTLED_NOT_OCCURRED" &&
          !gmWaitHistoryCarriesNextEnrolment(workshopHistoryIdOf(historyId))
            ? undefined
            : deriveNoticeEnrolment(view, e.binding.x, e.binding.duty.key, historyId, noticeSource);
      else if (e.state.status === "OCCURRED" || e.state.status === "INELIGIBLE_AT_BOUNDARY")
        expected = deriveNoticeOccurrence(view, found.key, noticeSource);
      else if (
        // WAIT-4A.1: the terminal of an ORDINARY quiet seal exists only under the selected generation that carries the quiet-aftermath segment
        e.state.status === "SETTLED_NOT_OCCURRED" &&
        noticeSettlementIsQuiet(view, found.key) &&
        !gmWaitHistoryCarriesQuietAftermath(workshopHistoryIdOf(historyId))
      )
        expected = undefined;
      else
        expected = deriveNoticeSettlement(
          view,
          found.key,
          e.state.status === "ABORTED_BEFORE_MARKER",
        );
      break;
    }
    case "health_pc_sensory_function_close": {
      const close = WorkshopSensoryCloseSchema.safeParse(found.value);
      if (close.success)
        expected = deriveWorkshopClose(
          view,
          close.data.notice_occurrence.key,
          close.data.coverage.anchor?.key,
          profile,
          historyId,
        );
      break;
    }
  }
  return expected && canonicalEqual(expected, group)
    ? null
    : reject(
        "REFERENCE_INVALID",
        "B3 owner publication does not match independently committed source",
        { key: found.key },
      );
}

/** the id prefix of the legacy copied-time notice object (notice-temporal.ts) */
const NOTICE_OBJECT_PREFIX = "obj-workshop-notice-";

export function workshopTemporalHistoryCheck(
  group: CommitGroup,
  state: CampaignState,
  profile: WorkshopFixtureIdentity | undefined,
  historyId?: string,
) {
  if (group.owner !== OWNER_TEMPORAL_KERNEL) return null;
  // WAIT-4A.2b (R2.1/R2.6): under the forward-attachment identity a copied-time notice object is DEFAULT-DENIED, before or after OPEN, live and on replay. The
  // genuine Production cue is attached from committed state; there is no notice object to register, no index entry to name and no retirement of either.
  const attachment = gmWaitHistoryCarriesForwardAttachment(historyId);
  for (const write of group.writes) {
    if (attachment && write.key === TEMPORAL_BOUNDARY_INDEX_KEY) {
      const index = BoundaryIndexSchema.safeParse(write.value);
      if (
        index.success &&
        index.data.entries.some((e) => e.object_id.startsWith(NOTICE_OBJECT_PREFIX))
      )
        return reject(
          "REFERENCE_INVALID",
          "the forward-attachment generation indexes no copied-time notice object",
          { key: write.key, reason: "WORKSHOP_NOTICE_OBJECT_DENIED" },
        );
    }
    if (resolveKey(write.key)?.kind.id !== "temporal_object") continue;
    const o = TemporalObjectSchema.safeParse(write.value);
    if (!o.success) continue;
    const health = concernsWorkshopHealth(o.data);
    const notice = concernsWorkshopNotice(o.data);
    if (attachment && notice)
      return reject(
        "REFERENCE_INVALID",
        "the forward-attachment generation registers no copied-time notice object",
        { key: write.key, reason: "WORKSHOP_NOTICE_OBJECT_DENIED" },
      );
    if (!health && !notice) {
      if (
        profile &&
        write.expected_version === 0 &&
        (o.data.owning_ref.owner !== OWNER_PRODUCTION ||
          !!productionObjectViolation(o.data, state, true))
      )
        return reject(
          "REFERENCE_INVALID",
          "qualification Temporal object owner has no matching validator",
          { key: write.key, reason: "WORKSHOP_OBJECT_OWNER_UNVALIDATED" },
        );
      continue;
    }
    if (!profile || state.campaign_id !== profile.campaignId)
      return reject(
        "KEY_NOT_ADMITTED",
        "B3 Temporal history requires its original qualification Profile",
      );
    const view = {
      campaign_id: state.campaign_id,
      revision: state.revision,
      get: (key: string) => state.facts.get(key),
    };
    if (write.expected_version > 0 && notice) {
      const previous = TemporalObjectSchema.safeParse(state.facts.get(write.key)?.value);
      if (
        previous.success &&
        previous.data.next_boundary &&
        group.writes.some((w) => {
          const v = w.value;
          return !!v && typeof v === "object" && "stage_policy" in v;
        }) &&
        canonicalEqual(o.data, {
          ...previous.data,
          next_boundary: null,
          last_resolved_basis: previous.data.next_boundary.at,
        })
      )
        continue;
    }
    const why = health
      ? workshopHealthObjectViolation(o.data, view, write.expected_version === 0)
      : workshopNoticeObjectViolation(o.data, view);
    if (why)
      return reject("REFERENCE_INVALID", why, {
        key: write.key,
        reason: health ? "HEALTH_OBJECT_SOURCE" : "NOTICE_OBJECT_SOURCE",
      });
  }
  return null;
}
