// World-State declares the Temporal object earned by an original notice enrolment.
import {
  ProductionOperationSchema,
  type OwnerFact,
  type TemporalObject,
} from "@immortalis/contracts";
import { WorkshopNoticeEnrolmentSchema } from "../../../../contracts/src/workshop-opening.ts";
import { canonicalEqual } from "../../hash.ts";
import { workshopMatches, type WorkshopView } from "./publication.ts";
import { WORKSHOP_OCCURRENCE_OPERATION } from "./notice-publication.ts";
import { workshopNoticeObject } from "./notice-declaration.ts";

export function workshopNoticeTemporalObject(
  enrolment: OwnerFact,
  operation: OwnerFact,
): TemporalObject | undefined {
  const e = WorkshopNoticeEnrolmentSchema.safeParse(enrolment.value);
  const p = ProductionOperationSchema.safeParse(operation.value);
  if (
    !e.success ||
    !p.success ||
    !workshopMatches(operation, e.data.binding.cue_operation) ||
    e.data.state.status !== "PENDING" ||
    p.data.status.state !== "IN_PROGRESS"
  )
    return undefined;
  const b = e.data.binding;
  return workshopNoticeObject({
    binding: b,
    operationId: p.data.operation_id,
    enrolmentKey: enrolment.key,
    admittedAt: e.data.admitted.at,
    objectId: `obj-workshop-notice-${b.x}`,
    boundary: { boundary_id: `workshop-notice-${b.x}`, at: p.data.timing.completion.at },
  });
}

export function concernsWorkshopNotice(object: TemporalObject) {
  return (
    object.object_id.startsWith("obj-workshop-notice-") ||
    object.owning_ref.process_id.includes("/addressed-notice/enrolment/") ||
    object.dependencies.some(
      ({ stage }) => stage.owner_operation.operation === WORKSHOP_OCCURRENCE_OPERATION,
    )
  );
}

export function workshopNoticeObjectViolation(object: TemporalObject, view: WorkshopView) {
  const enrolment = view.get(object.owning_ref.process_id);
  const e = WorkshopNoticeEnrolmentSchema.safeParse(enrolment?.value);
  const operation = e.success ? view.get(e.data.binding.cue_operation.key) : undefined;
  const expected =
    enrolment && operation ? workshopNoticeTemporalObject(enrolment, operation) : undefined;
  return expected && canonicalEqual(expected, object)
    ? null
    : "World-State event Temporal object must match the original committed notice enrolment and operation";
}
