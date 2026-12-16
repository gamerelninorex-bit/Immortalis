import { civicViewOf, enrollFixtureCivicAdmission } from "../initial-setup/civic-source.ts";
import { enrollFixtureRelayAdmission, relayViewOf } from "../initial-setup/relay-receipt.ts";
import {
  resolveWorkshopKey,
  withWorkshopOwners,
  workshopCampaignFor,
} from "./workshop/registry.ts";
import { OWNER_HEALTH } from "../../../contracts/src/workshop-opening.ts";
import {
  TemporalObjectSchema,
  fail,
  ok,
  type CanonicalTime,
  type OwnerFact,
  type Result,
  type StageKey,
} from "@immortalis/contracts";
import type {
  OwnerRegistry,
  TemporalCustodyAdmission,
  WriteAdmission,
} from "../commit/campaign-core.ts";
import { stageAuthorityViolation, withStageEvidence } from "../production/admission.ts";
import { stageGroupId } from "../temporal/identity.ts";
import { canonicalAdmission, legacyContractAdmission } from "./admission.ts";
import { isLegacyRuntimeContract } from "../compat.ts";
import { CANONICAL_OWNER_REGISTRY, resolveKey } from "./registry.ts";
import { reject } from "./rejection.ts";
import { msFenceCheck } from "../ms-setup/fence.ts";
import { gmWaitFenceOf, gmWaitFenceViolation } from "../gm-wait-custody.ts";
import { carryP5Q13Verifier } from "../commit/p5-perimeter.ts";

/**
 * T-ACT2-R1: the narrow, test-only ownership proof of an extension owner's stage. An extension owner has no canonical stage validator, so
 * its stage is proven from its FIXED DECLARATIONS: the group must be the stage a committed TemporalObject of that very owner declares
 * (identity derived from the StageKey), under a transaction cause. The common IM-02 stage rule then judges it. Never a group field, a prefix
 * or a count; production registers no extension, so this grants no production authority.
 */
function declaredExtensionStage(
  group: { readonly owner: string; readonly group_id: string; readonly cause: string },
  facts: ReadonlyMap<string, OwnerFact>,
): { readonly stage: StageKey; readonly at: CanonicalTime } | undefined {
  if (!group.group_id.startsWith("stage-group:") || !group.cause.startsWith("transaction:"))
    return undefined;
  for (const fact of facts.values()) {
    if (!fact.key.startsWith("temporal/object/")) continue;
    const object = TemporalObjectSchema.safeParse(fact.value);
    if (!object.success || object.data.owning_ref.owner !== group.owner) continue;
    for (const dependency of object.data.dependencies) {
      if (
        dependency.stage.owner_operation.owner === group.owner &&
        stageGroupId(dependency.stage) === group.group_id
      )
        return {
          stage: dependency.stage,
          at: object.data.next_boundary?.at ??
            object.data.last_resolved_basis ?? { unit: "", value: 0 },
        };
    }
  }
  return undefined;
}

/**
 * Additional owner/facet pairs a build registers beside the canonical and IM-02 kernel ones — the
 * owner adapters whose operations the temporal coordinator resolves (IM-03). The Turnless Temporal
 * Foundation needs one only to prove the coordinator against a substantive owner that is not the
 * kernel: the acceptance fixture registers a SYNTHETIC one from the testkit. Production code never
 * does so, and registering an extension grants no role or permission.
 *
 * An extension may not reuse a canonical/kernel owner name, and it cannot write into a canonical or
 * kernel key space (so it can neither shadow a world/PC/binding fact nor forge kernel state): those
 * key spaces stay bound to their one owner, for a raw `store.commit` as much as for the coordinator.
 */
export interface StageOwnerExtension {
  readonly owners: OwnerRegistry;
  /** Consulted for groups written by an extension owner only. Pure: a function of (group, state). */
  readonly admission?: WriteAdmission;
}

export type ExtensionErrorCode = "EXTENSION_INVALID";

export interface StoreBindings {
  readonly owners: OwnerRegistry;
  readonly admission: WriteAdmission;
  /**
   * The admission under which a package created under a given (older) Runtime Contract is opened and extended. `undefined` means the
   * build's own `admission`. A pre-v0.9 package gets `legacyContractAdmission`: it refuses every v0.9 bootstrap surface.
   */
  readonly admissionFor: (runtimeContractSha256: string) => WriteAdmission | undefined;
}

export function storeBindings(
  extension?: StageOwnerExtension,
  /**
   * TESTKIT-ONLY: the T1 fixture admission (`fixtureCanonicalAdmission`). Never supplied by production code (apps/, the operator, the
   * protocol, serving startup): a static security test enforces it, and the fixture admission carries a distinct
   * `historyVerificationId`, so its journals can never be mistaken for real evidence.
   */
  admissionOverride?: WriteAdmission,
): Result<StoreBindings, ExtensionErrorCode> {
  const base = admissionOverride ?? canonicalAdmission;
  const registered =
    workshopCampaignFor(admissionOverride) === undefined
      ? CANONICAL_OWNER_REGISTRY
      : withWorkshopOwners(CANONICAL_OWNER_REGISTRY);
  const forContract =
    (admission: WriteAdmission) =>
    (runtimeContractSha256: string): WriteAdmission | undefined =>
      isLegacyRuntimeContract(runtimeContractSha256)
        ? legacyContractAdmission(admission)
        : undefined;
  if (!extension)
    return ok({
      owners: registered,
      admission: base,
      admissionFor: forContract(base),
    });
  for (const [owner, facets] of extension.owners) {
    if (registered.has(owner) || owner === OWNER_HEALTH) {
      return fail("EXTENSION_INVALID", "an extension may not reuse a canonical or kernel owner", {
        owner,
      });
    }
    if (facets.size === 0)
      return fail("EXTENSION_INVALID", "an extension owner needs at least one facet", { owner });
  }
  const owners = new Map([...registered, ...extension.owners]);
  const admission: WriteAdmission = {
    ...(base.initializeView ? { initializeView: base.initializeView } : {}),
    ...(base.committedView ? { committedView: base.committedView } : {}),
    ...(base.healthGuardEvidence
      ? { healthGuardEvidence: (view) => base.healthGuardEvidence!(view) }
      : {}),
    // T-ACT2-R1: the qualification passes through the early return. An extension owner's stage is proven by that owner's own (test-only)
    // validator through the same scoped capture; every other group by the base dispatch. An extension grants no ownership by itself.
    ...(base.temporalCustody
      ? {
          temporalCustody: {
            policy: base.temporalCustody.policy,
            stationaryPcOfOpening: base.temporalCustody.stationaryPcOfOpening,
            movesPc: base.temporalCustody.movesPc,
            ownerStage(group, state, history) {
              if (!extension.owners.has(group.owner))
                return base.temporalCustody!.ownerStage(group, state, history);
              const { value, stages } = withStageEvidence(group, () =>
                admission.check(group, state, history),
              );
              return { failure: value, stages };
            },
          } satisfies TemporalCustodyAdmission,
        }
      : {}),
    ...(base.historyCatalogueSha256 ? { historyCatalogueSha256: base.historyCatalogueSha256 } : {}),
    ...(base.historyVerificationId ? { historyVerificationId: base.historyVerificationId } : {}),
    ...(base.checkpointVerifierId ? { checkpointVerifierId: base.checkpointVerifierId } : {}),
    ...(base.historicalFenceAdmission
      ? { historicalFenceAdmission: (g, s) => base.historicalFenceAdmission!(g, s) }
      : {}),
    check(group, state, history) {
      const fence = msFenceCheck(group, state);
      if (fence) return fence;
      // F-014B B2 W2: the common fence PRECEDES the extension branch below. An extension owner's group is a novel canonical
      // publication like any other: while a GM wait is ACTIVE it is refused unless it is a stage of that exact transaction.
      const w2 = gmWaitFenceViolation(group, gmWaitFenceOf(state), base, true);
      if (w2) return w2;
      if (!extension.owners.has(group.owner)) return base.check(group, state, history);
      for (const w of group.writes) {
        if (resolveKey(w.key) || resolveWorkshopKey(w.key)) {
          return reject(
            "KEY_NOT_ADMITTED",
            "an extension owner may not write a canonical or kernel key space",
            { key: w.key },
          );
        }
      }
      // T-ACT2-R1: the test-only ownership proof of an extension stage (see `declaredExtensionStage`). It changes no verdict: the common stage rule
      // either passes, and the scoped capture records the StageKey, or it does not and there is simply no evidence.
      const declared = declaredExtensionStage(group, state.facts);
      if (declared !== undefined)
        stageAuthorityViolation(group, declared.stage, state.facts, declared.at, "ADMISSION");
      return extension.admission?.check(group, state) ?? null;
    },
    // the canonical historical verification is forwarded unchanged: an extension owner's groups write no canonical key
    verifyHistorical(group, state, history, receipt) {
      const fence = msFenceCheck(group, state);
      if (fence) return fence;
      // F-014B B2 W2: ahead of the extension early return, in original-policy historical verification too, judged at the ACTUAL
      // incremental prestate. Only the owner-specific verification of an extension group stays skipped (as the census records).
      const w2 = gmWaitFenceViolation(group, gmWaitFenceOf(state), base, false);
      if (w2) return w2;
      if (extension.owners.has(group.owner)) {
        if (group.writes.some((w) => resolveWorkshopKey(w.key)))
          return reject(
            "KEY_NOT_ADMITTED",
            "extension history cannot interpret a reserved workshop key",
          );
        return null;
      }
      return base.verifyHistorical?.(group, state, history, receipt) ?? null;
    },
  };
  // P5 Package A: a wrapper can neither drop the base admission's original-publication verifier nor add one. The commit core's perimeter
  // reads it from the admission it was given, ahead of this wrapper's early returns.
  const wrapped = carryP5Q13Verifier(base, admission);
  const relay = relayViewOf(base);
  // ACT-1B / CIVIC-1A P0: the civic policy is re-enrolled first, so the SET-1 descriptor copy (which names its own suffix last) carries it
  const civic = civicViewOf(base);
  const civicWrapped = civic ? enrollFixtureCivicAdmission(wrapped, civic) : wrapped;
  const composed = relay ? enrollFixtureRelayAdmission(civicWrapped, relay) : civicWrapped;
  return ok({ owners, admission: composed, admissionFor: forContract(composed) });
}
