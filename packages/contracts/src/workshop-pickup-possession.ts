import { z } from "zod";
import { CommitReceiptSchema } from "./commit.ts";
import { OWNER_GIP } from "./gip.ts";
import { Id, Sha256 } from "./ids.ts";
import { FACET_WORLD_FALLBACK_ENTITY, worldFallbackEntityKey } from "./production.ts";
import { CanonicalTimeSchema } from "./temporal.ts";
import { WorkshopFactRefSchema, WorkshopPolicySchema } from "./workshop-opening.ts";
import {
  EntityId,
  FACET_PLAYER_CHARACTER_BINDING,
  FactRefSchema,
  OWNER_ROLE_REGISTRY,
  OWNER_WORLD_STATE,
  PLAYER_CHARACTER_BINDING_KEY,
  worldLocusKey,
  worldProfileKey,
} from "./world-foundation.ts";

/**
 * P5 S0 — the DORMANT World-State workshop pickup possession relation: inert shape only.
 *
 * Governing sources (exact pins live in the owner registry rule of the kind; none is a spec-lock pin):
 *   Sovereign ratification of P5-A + P5-B, 4 Dec 2026, design only (https://app.notion.com/p/42c20af901e0812bae8dd26149ce0545);
 *   RED Independent Source Review §3 clause 5 and §4 (https://app.notion.com/p/42c20af901e0813f8fa4e3387dbfa990), which
 *   resolves that a PC–object physical possession relation is a NEW, express World-State owner-scope grant and not a free
 *   engineering choice; BLUE P5 Assignment C §7 (https://app.notion.com/p/42c20af901e08174a37df85889dbb57f), which pins S0
 *   as the earliest separately qualifiable construction prerequisite.
 *
 * What this is: the typed address and value of ONE separate, create-only fact (SEALED) that a FUTURE, separately authorized
 * writer could record as "this PC physically holds this exact conserved object at its accepted locus". The sole storage
 * address is `world/<worldId>/pickup-possession/<conservedReference>`: the conserved reference alone fixes it, so the same
 * object across release, version and request aliases has ONE address and no second object can be minted. The accepted
 * fallback entity (`FallbackPhysicalEntitySchema`, version 1) is never amended.
 *
 * What this is NOT, and what has no field here: no writer, endpoint, stage, profile, allowlist entry or owner-capability
 * grant admits a write of it in S0 (see the reserved-address perimeter in the commit core); it confers no legal title,
 * Economy holding, GIP authority, price, debt, allocation, inventory, Reserve inflow, carry or transfer, and carries no
 * duration, no election request and no result narrative. Every schema is strict, which is the structural half of those
 * exclusions (IA-02). No actual original cause or release is assumed to exist: a value that parses here is a NONCANONICAL
 * shape fixture only, and the exact joins to the committed owner facts (keys, versions, receipts) belong to the later
 * authorized writer stage, not to this slice. Identifiers and field spellings are technical encodings of the ratified
 * clauses, not source literals.
 */

/** The World-State facet of the possession relation: a separate facet of the existing World-State owner, never the fallback entity's. */
export const FACET_WORLD_WORKSHOP_PICKUP_POSSESSION = "world_workshop_pickup_possession";
/** The registered fact kind id (the registry's `FactKind.id`). */
export const WORLD_WORKSHOP_PICKUP_POSSESSION_KIND = "world_workshop_pickup_possession";

/** The one storage address of a possession: the world and the CONSERVED reference only (never a release, version or request identity). */
export const worldWorkshopPickupPossessionKey = (
  worldId: string,
  conservedReference: string,
): string => `world/${worldId}/pickup-possession/${conservedReference}`;

const RESERVED_ADDRESS = /^world\/[^/]+\/pickup-possession(?:\/|$)/u;

/**
 * Whether a key lies in the reserved possession key space. Deliberately wider than the one registered address pattern: the
 * whole `world/<worldId>/pickup-possession` subtree is reserved, so an alias or a sibling under it cannot be written by any
 * owner or under any admission policy while S0 is inert.
 */
export const isWorldWorkshopPickupPossessionAddress = (key: string): boolean =>
  RESERVED_ADDRESS.test(key);

/**
 * The reserved-surface predicate of the DORMANT facet (S0): a write is reserved when it lies in the reserved key space OR carries
 * the possession facet, so neither a registered address nor a facet label can be used to reach the kind. It reads only the write's
 * own address and facet, never an admission, owner registry, extension binding or recorded policy, which is what lets the commit core
 * apply it identically to every admitted policy (canonical, legacy, extension-wrapped, historical or none).
 */
export const isReservedWorldWorkshopPickupPossessionWrite = (write: {
  readonly key: string;
  readonly facet: string;
}): boolean =>
  write.facet === FACET_WORLD_WORKSHOP_PICKUP_POSSESSION ||
  isWorldWorkshopPickupPossessionAddress(write.key);

/**
 * The first key of a group that touches the dormant surface, or undefined. A group labelled with the possession facet touches it
 * through any key it writes, and is refused even when it names none (the empty string stands for "no key").
 */
export const reservedWorldWorkshopPickupPossessionKey = (group: {
  readonly facet: string;
  readonly writes: readonly { readonly key: string; readonly facet: string }[];
}): string | undefined =>
  group.writes.find(isReservedWorldWorkshopPickupPossessionWrite)?.key ??
  (group.facet === FACET_WORLD_WORKSHOP_PICKUP_POSSESSION
    ? (group.writes[0]?.key ?? "")
    : undefined);

/**
 * The identifying part of an ORIGINAL commit receipt (RC-16), by reference: the committing group and intent, the campaign
 * revision it produced and the canonical group hash. Derived from the one receipt schema (`CommitReceiptSchema`), so the pin's
 * field types can never drift from the receipt's, and still strict: a copy of the foreign receipt's other fields is refused
 * (foreign receipts are referenced, never copied; RC-02 guard).
 */
export const OriginalReceiptPinSchema = CommitReceiptSchema.pick({
  group_id: true,
  intent_id: true,
  revision: true,
  group_sha256: true,
});
export type OriginalReceiptPin = z.infer<typeof OriginalReceiptPinSchema>;

/** The accepted fallback entity at its sole version (SEALED; Economy requires the accepted entity at version 1). */
const AcceptedObjectPinSchema = WorkshopFactRefSchema.extend({
  owner: z.literal(OWNER_WORLD_STATE),
  facet: z.literal(FACET_WORLD_FALLBACK_ENTITY),
  version: z.literal(1),
});
/** The ORIGINAL release: a pin on the GIP-owned release (Assignment C §7). Its key and facet joins are verified at the later writer stage. */
const ReleasePinSchema = WorkshopFactRefSchema.extend({ owner: z.literal(OWNER_GIP) });
/** The operative PC binding: the one Role Registry slot. */
const BindingPinSchema = WorkshopFactRefSchema.extend({
  owner: z.literal(OWNER_ROLE_REGISTRY),
  facet: z.literal(FACET_PLAYER_CHARACTER_BINDING),
  key: z.literal(PLAYER_CHARACTER_BINDING_KEY),
});

export const WorldWorkshopPickupPossessionSchema = z
  .strictObject({
    /** campaign, profile and history: the campaign, the exact prospective profile digest and the original policy identity the lineage is judged under */
    campaign_id: Id,
    profile_pin_sha256: Sha256,
    policy: WorkshopPolicySchema,
    /** the conserved reference: the SAME one Production completed and the fallback entity carries; the sole identity component of the address */
    conserved_reference: EntityId,
    /** the original acceptance of the conserved object: the accepted entity by owner/key/version and the receipt of the acceptance */
    accepted: z.strictObject({
      object: AcceptedObjectPinSchema,
      receipt: OriginalReceiptPinSchema,
    }),
    /** the original release pin and the receipt of its original authenticated exercise */
    release: z.strictObject({
      pin: ReleasePinSchema,
      exercise: OriginalReceiptPinSchema,
    }),
    /** the operative PC and the binding it is operative under */
    pc: z.strictObject({ pc_id: EntityId, binding: BindingPinSchema }),
    /** the accepted same-world locus of the object (the entity's accepted locality; history, never rewritten) */
    locality: z.strictObject({ world: FactRefSchema, locus: FactRefSchema }),
    /** the independently committed election / handling result this possession is caused by; never this fact's own address or receipt */
    result_cause: WorkshopFactRefSchema,
    /** the earned result instant */
    earned_at: CanonicalTimeSchema,
  })
  .superRefine((v, ctx) => {
    const bad = (message: string, path: string[]) =>
      ctx.addIssue({ code: "custom", message, path });
    const world = v.locality.world.entity_id;
    if (v.locality.world.fact_key !== worldProfileKey(world))
      bad("the world reference is the world's profile", ["locality", "world"]);
    if (v.locality.locus.fact_key !== worldLocusKey(world, v.locality.locus.entity_id))
      bad("the locus reference is a locus of the same world", ["locality", "locus"]);
    if (v.accepted.object.key !== worldFallbackEntityKey(world, v.conserved_reference))
      bad("the accepted object is the fallback entity of this world and conserved reference", [
        "accepted",
        "object",
        "key",
      ]);
    if (v.accepted.receipt.group_id !== v.accepted.object.group_id)
      bad("the acceptance receipt is the receipt of the group that committed the object", [
        "accepted",
        "receipt",
        "group_id",
      ]);
    if (v.release.exercise.group_id !== v.release.pin.group_id)
      bad("the exercise receipt is the receipt of the group that committed the release", [
        "release",
        "exercise",
        "group_id",
      ]);
  });
export type WorldWorkshopPickupPossession = z.infer<typeof WorldWorkshopPickupPossessionSchema>;

/**
 * The equality/identity rule between a possession's ADDRESS and its value (pure, nonwriting): the address world and
 * conserved reference are the value's, and the cause is not the fact itself. Returns the violated rule, or null.
 */
export function worldWorkshopPickupPossessionIdentityViolation(
  worldId: string,
  conservedReference: string,
  value: WorldWorkshopPickupPossession,
): string | null {
  if (value.conserved_reference !== conservedReference)
    return "conserved reference does not match the key";
  if (value.locality.world.entity_id !== worldId) return "world does not match the key";
  if (value.result_cause.key === worldWorkshopPickupPossessionKey(worldId, conservedReference))
    return "a possession cannot be its own cause";
  return null;
}
