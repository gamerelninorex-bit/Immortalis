import {
  PC_OPERATION_PUBLISH_CAPABILITY_DEVELOPMENT_CLOSE,
  PcCapabilitySchema,
  REFEREE_OP_PC_COLLECTION_EXECUTION,
  type SourceRef,
} from "@immortalis/contracts";
import {
  PC_COLLECTION_EXECUTION_OBSERVATION_RULE,
  PC_CAPABILITY_DEVELOPMENT_CLOSE_RULE,
} from "../pc-collection/rules.ts";
import { canonicalEqual } from "../hash.ts";
import type { FactKind } from "./registry.ts";

/**
 * Exact registered citation and value-class compatibility (RC-01/07). Classification grants no
 * owner authority: callers still enforce the kind's schema, lifecycle and substantive admission.
 * Historical citations remain load-only; an alternate is current only for its registered class.
 */
export function classifyGoverningRule(
  kind: FactKind,
  citation: SourceRef,
  value: unknown,
): "CURRENT" | "ALTERNATE" | "HISTORICAL" | "INVALID" {
  if (
    kind.id === "referee_decision" &&
    (value as { operation?: unknown } | null)?.operation === REFEREE_OP_PC_COLLECTION_EXECUTION
  ) {
    const branch = kind.alternateRules?.find((candidate) =>
      canonicalEqual(candidate.rule, PC_COLLECTION_EXECUTION_OBSERVATION_RULE),
    );
    return branch && canonicalEqual(citation, branch.rule) && branch.admits(value)
      ? "ALTERNATE"
      : "INVALID";
  }
  if (kind.id === "pc_capability") {
    const profile = PcCapabilitySchema.safeParse(value);
    if (
      profile.success &&
      profile.data.close.stage.owner_operation.operation ===
        PC_OPERATION_PUBLISH_CAPABILITY_DEVELOPMENT_CLOSE
    )
      return canonicalEqual(citation, PC_CAPABILITY_DEVELOPMENT_CLOSE_RULE) &&
        kind.alternateRules?.some(
          (branch) => canonicalEqual(branch.rule, citation) && branch.admits(value),
        )
        ? "ALTERNATE"
        : "INVALID";
  }
  if (canonicalEqual(citation, kind.rule)) return "CURRENT";
  if (kind.alternateRules?.some((r) => canonicalEqual(citation, r.rule) && r.admits(value))) {
    return "ALTERNATE";
  }
  const legacy = kind.legacyRule;
  if (
    (legacy !== undefined && canonicalEqual(citation, legacy.rule) && legacy.admits(value)) ||
    kind.laterLegacyRules?.some((r) => canonicalEqual(citation, r.rule) && r.admits(value))
  ) {
    return "HISTORICAL";
  }
  return "INVALID";
}
