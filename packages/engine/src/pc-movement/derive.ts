import {
  ExistenceContractSchema,
  FACET_PC_VOLUNTARY_COMMITMENT,
  LogisticsCommitmentSchema,
  LogisticsTransferSchema,
  MovementServiceRequestSchema,
  ORIGINAL_ACTIVATION,
  OWNER_PC_EXISTENCE,
  PLAYER_CHARACTER_BINDING_KEY,
  PcMovementCommitInputSchema,
  PcMovementCommitmentSchema,
  PcPhysicalLocusCustodySchema,
  PlayerCharacterBindingSchema,
  TemporalObjectSchema,
  WorldLocusSchema,
  WorldCorridorIntervalSchema,
  fail,
  ok,
  logisticsCommitmentKey,
  logisticsObjectId,
  logisticsTransferKey,
  pcExistenceContractKey,
  pcMovementCommitmentId,
  pcMovementCommitmentKey,
  pcMovementRequestId,
  pcMovementRequestKey,
  temporalObjectKey,
  worldEntityTransitionKey,
  worldLocusKey,
  worldPcLocusCustodyKey,
  worldProfileKey,
  worldCorridorKey,
  worldCorridorIntervalKey,
  PC_MOVEMENT_INTENT_KIND,
  TEMPORAL_STATE_KEY,
  temporalTransactionAuthorityKey,
  type CommitGroup,
  type MovementServiceRequest,
  type OwnerFact,
  type PcMovementCommitInput,
  type PcMovementCommitment,
  type PcPhysicalLocusCustody,
  type PlayerCharacterBinding,
  type Result,
} from "@immortalis/contracts";
import type { CampaignState } from "../commit/campaign-core.ts";
import { canonicalEqual } from "../hash.ts";
import { resolveEntityLocus, type ResolvedEntityLocus } from "../logistics/locus.ts";
import { pcHasOpenOccupancy } from "../pc-collection/state.ts";
import { PC_MOVEMENT_ORIGINAL_RULE, PC_MOVEMENT_RULE, resolveKey } from "../owners/registry.ts";
import {
  issueStationaryTargetBasis,
  type StationaryTargetBasis,
} from "../temporal/stationary-target-basis.ts";
import { isRejection, reject, requirePrerequisite, type Rejection } from "../owners/rejection.ts";
import {
  isPostHandoverCustody,
  pcPhysicalLocusCustodyViolation,
  type FactView,
} from "../world/pc-locus-custody.ts";

/**
 * The Active-PC voluntary-movement commitment-of-record and the PC-owned Movement Service Request (IM-07; the frozen
 * Post-Handover Physical Locus Ownership & Relocation Contract §4, §8, §10, §14; WS-010 §3.1; I-002 as the current lawful
 * PC-state owner).
 *
 * The PLAYER authors willingness only: one voluntary relocation of the continuing PC to one already-established lawful locus, under
 * role.player + permission.player_choice.commit. That commitment-of-record is not a world result, not a Logistics commitment and
 * not arrival; the PC-owned Movement Service Request is derived from it mechanically and is exactly the existing WS-010 §3.1
 * envelope. Neither invents a route, a duration, a cost, a success or a willingness: Logistics never creates willingness, and the
 * moved physical subject is admitted separately, from the lawful physical custodian (the PC's custody record), never from a
 * fabricated fallback entity.
 */

const refuse = (message: string) => fail("PREREQUISITE_MISSING", message);

/**
 * ACT-2 A3: the ONE basis predicate every movement gate shares (the commitment admission, the stationary-target mirror and the active-PC
 * target advance), so the three cannot drift. A custody record is movement-eligible on exactly two bases: the predecessor
 * EXISTING_ACTOR_HANDOVER, and the ORIGINAL first-activation custody whose operative binding is that same first ACTIVATION. Anything else
 * (an original custody under any other binding, a malformed pairing) is not eligible. It names a basis only: it grants no route,
 * duration, perception or capability, and the custody record stays the immutable origin/provenance.
 */
export type PcMovementBasis = "HANDOVER" | "ORIGINAL";
export function pcMovementBasis(
  binding: PlayerCharacterBinding,
  custody: PcPhysicalLocusCustody,
): PcMovementBasis | null {
  if (isPostHandoverCustody(custody)) return "HANDOVER";
  return custody.basis.established_from === ORIGINAL_ACTIVATION &&
    binding.transition.type === ORIGINAL_ACTIVATION
    ? "ORIGINAL"
    : null;
}

/** The exact interval evidence a commitment must carry: the topology and authored-interval facts of the directed pair, by committed version. */
export type PcJourneyIntervalEvidence = NonNullable<
  PcMovementCommitment["basis"]["corridor_interval"]
>;

/**
 * ACT-2 A2: the authored-interval evidence the AUTHENTICATED PRESTATE determines for the journey custody-origin → destination, never
 * the candidate's claim. `undefined` when World-State holds no authored interval for that directed pair (a topology-only or absent
 * corridor: the predecessor route, unchanged); `null` when one is present but is not a readable, consistent pair; otherwise the exact
 * pins. The reverse direction is a different key and is never consulted.
 */
export function pcJourneyIntervalEvidence(
  facts: FactView,
  custody: PcPhysicalLocusCustody,
  destination: {
    readonly world: { readonly entity_id: string };
    readonly locus: { readonly entity_id: string };
  },
): PcJourneyIntervalEvidence | undefined | null {
  const world = custody.stationary_locus.world.entity_id;
  const from = custody.stationary_locus.locus.entity_id;
  const to = destination.locus.entity_id;
  const intervalFact = facts.get(worldCorridorIntervalKey(world, from, to));
  if (!intervalFact) return undefined;
  const interval = WorldCorridorIntervalSchema.safeParse(intervalFact.value);
  const corridorKey = worldCorridorKey(world, from, to);
  const corridorFact = facts.get(corridorKey);
  if (
    !interval.success ||
    !corridorFact ||
    interval.data.corridor.fact_key !== corridorKey ||
    interval.data.corridor.version !== corridorFact.version
  )
    return null;
  return {
    corridor: { fact_key: corridorKey, version: corridorFact.version },
    interval: { fact_key: intervalFact.key, version: intervalFact.version },
  };
}

/**
 * ACT-2 D1/W8: the exact governing citation the AUTHENTICATED PRESTATE determines for a PC movement group: the predecessor
 * `PC_MOVEMENT_RULE` for a handover custody (unchanged), the D1 original-activation citation for an original custody. Derived from
 * the committed custody and binding (for the request, from the committed commitment's own recorded basis), never from the candidate.
 */
export function pcMovementExpectedRule(
  facts: FactView,
  pcId: string,
  kind: "pc_movement_commitment" | "pc_movement_request",
) {
  if (kind === "pc_movement_request") {
    const c = PcMovementCommitmentSchema.safeParse(facts.get(pcMovementCommitmentKey(pcId))?.value);
    if (!c.success) return null;
    return c.data.basis.custody_basis === ORIGINAL_ACTIVATION
      ? PC_MOVEMENT_ORIGINAL_RULE
      : PC_MOVEMENT_RULE;
  }
  const binding = PlayerCharacterBindingSchema.safeParse(
    facts.get(PLAYER_CHARACTER_BINDING_KEY)?.value,
  );
  const custody = PcPhysicalLocusCustodySchema.safeParse(
    facts.get(worldPcLocusCustodyKey(pcId))?.value,
  );
  if (!binding.success || !custody.success) return null;
  const basis = pcMovementBasis(binding.data, custody.data);
  return basis === null
    ? null
    : basis === "ORIGINAL"
      ? PC_MOVEMENT_ORIGINAL_RULE
      : PC_MOVEMENT_RULE;
}

/**
 * The commitment-of-record a structured lawful player commitment determines. Pure and mechanical: the caller names identities and
 * its authored authority only; every pin is a version read from committed state. Refused when a prerequisite is not committed (a
 * missing referent is never invented; it is pinned at 0 only for the caller to surface as PREREQUISITE_MISSING at admission).
 */
export function derivePcMovementCommitment(
  input: PcMovementCommitInput,
  source: { getFact(key: string): OwnerFact | undefined },
): Result<PcMovementCommitment, "PREREQUISITE_MISSING"> {
  const version = (k: string): number => source.getFact(k)?.version ?? 0;
  const pcId = input.pc_id;
  const worldKey = worldProfileKey(input.destination.world_id);
  const locusKey = worldLocusKey(input.destination.world_id, input.destination.locus_id);
  const custody = PcPhysicalLocusCustodySchema.safeParse(
    source.getFact(worldPcLocusCustodyKey(pcId))?.value,
  );
  const evidence =
    input.interval_journey === true && custody.success
      ? pcJourneyIntervalEvidence(
          { get: (k) => source.getFact(k), has: (k) => source.getFact(k) !== undefined },
          custody.data,
          {
            world: { entity_id: input.destination.world_id },
            locus: { entity_id: input.destination.locus_id },
          },
        )
      : undefined;
  const value = PcMovementCommitmentSchema.safeParse({
    commitment_id: pcMovementCommitmentId(pcId),
    pc_id: pcId,
    authored_under: input.authored_under,
    intent: {
      kind: PC_MOVEMENT_INTENT_KIND,
      destination: {
        world: { fact_key: worldKey, entity_id: input.destination.world_id },
        locus: { fact_key: locusKey, entity_id: input.destination.locus_id },
      },
    },
    basis: {
      pinned_versions: {
        pc: version(pcExistenceContractKey(pcId)),
        binding: version(PLAYER_CHARACTER_BINDING_KEY),
        custody: version(worldPcLocusCustodyKey(pcId)),
        world: version(worldKey),
        locus: version(locusKey),
      },
      // ACT-2 A3: an original custody's commitment restates its basis (absent for a handover: its serialization is unchanged)
      ...(custody?.success && custody.data.basis.established_from === ORIGINAL_ACTIVATION
        ? { custody_basis: ORIGINAL_ACTIVATION }
        : {}),
      // ACT-2 A2: exact authored-interval evidence, only on the corridor-qualified route that asked for it and only when the
      // authenticated prestate holds one for this directed pair
      ...(evidence ? { corridor_interval: evidence } : {}),
    },
    committer: { owner: OWNER_PC_EXISTENCE, facet: FACET_PC_VOLUNTARY_COMMITMENT },
  });
  return value.success ? ok(value.data) : refuse("the result is not a representable commitment");
}

/** Whether a raw structured input is a lawful player commitment shape (exposed for the publication boundary). */
export const parsePcMovementCommitInput = (v: unknown) => PcMovementCommitInputSchema.safeParse(v);

/**
 * The PC-owned Movement Service Request a commitment-of-record determines: exactly the existing envelope, naming the continuing PC
 * as the moved subject by reference to its World-State physical custody record, the commitment-of-record as its cause, and the one
 * destination locus. There is no priority/authority reference (none is representable).
 */
export function derivePcMovementRequest(commitment: PcMovementCommitment): MovementServiceRequest {
  const pcId = commitment.pc_id;
  return {
    request_id: pcMovementRequestId(pcId),
    source: { owner: OWNER_PC_EXISTENCE, cause_ref: pcMovementCommitmentKey(pcId) },
    subject: { fact_key: worldPcLocusCustodyKey(pcId), entity_id: pcId },
    destination: commitment.intent.destination,
    priority_authority_ref: null,
  };
}

/**
 * The single statement of what a voluntary-movement commitment-of-record must be, given the committed facts it is judged against
 * (used by admission when it is written and again by load verification against the facts as they stood BEFORE it, so the two cannot
 * drift). It judges identity, ownership, authority and provenance only:
 *
 *  - the fact is at the slot derived from its PC identity, with the identity derived from it (one journey slot per PC);
 *  - the operative binding names this very PC, at exactly the pinned version (an absent, other or stale binding fails);
 *  - the PC's released contract and its one stationary physical-custody record (PR #41, the sole current-locus authority while
 *    stationary) are committed at the pinned versions, and the custody record still holds as the one authority
 *    (`pcPhysicalLocusCustodyViolation`: another current-locus authority, a stale pin or a forged record fails);
 *  - the destination is an established locus of the PC's own world, at the pinned versions, distinct from where the PC stationarily is.
 *
 * Returns a message, or null when the commitment holds.
 */
export function pcMovementCommitmentViolation(
  key: string,
  c: PcMovementCommitment,
  facts: FactView,
): string | null {
  const pcId = c.pc_id;
  if (key !== pcMovementCommitmentKey(pcId) || c.commitment_id !== pcMovementCommitmentId(pcId)) {
    return "a movement commitment is at the slot, and has the identity, derived from its PC identity";
  }
  const bindingFact = facts.get(PLAYER_CHARACTER_BINDING_KEY);
  const binding = bindingFact ? PlayerCharacterBindingSchema.safeParse(bindingFact.value) : null;
  if (!bindingFact || !binding?.success) return "no active PC binding is committed";
  if (binding.data.active_pc.entity_id !== pcId) {
    return "the active PC binding names this very PC: a wrong or inactive PC cannot commit to movement";
  }
  const pcFact = facts.get(pcExistenceContractKey(pcId));
  if (!pcFact || !ExistenceContractSchema.safeParse(pcFact.value).success) {
    return "the PC's released contract is committed";
  }
  const custodyKey = worldPcLocusCustodyKey(pcId);
  const custodyFact = facts.get(custodyKey);
  const custody = custodyFact ? PcPhysicalLocusCustodySchema.safeParse(custodyFact.value) : null;
  if (!custodyFact || !custody?.success) {
    return "the PC's physical-locus custody record is committed: nothing is moved from an invented or inferred locus";
  }
  const movementBasis = pcMovementBasis(binding.data, custody.data);
  if (movementBasis === null) {
    return "voluntary movement is limited to its two lawful bases (an Existing-Actor handover, or an original first-activation custody under its own first ACTIVATION binding): any other custody states where the PC stationarily is and implies no movement";
  }
  const custodyViolation = pcPhysicalLocusCustodyViolation(custodyKey, custody.data, facts);
  if (custodyViolation)
    return `the PC's custody does not hold as the one authority: ${custodyViolation}`;
  // CPAA-C1 v0.2 PROVISIONAL, bilateral exclusion: the movement record shapes and the one-journey slot are unchanged, but a PC that is
  // occupied by an open collection cannot commit to a voluntary movement (a read-only refusal; no cancellation, no abandonment).
  if (pcHasOpenOccupancy(facts, pcId)) {
    return "the PC is occupied by an in-flight collection: it cannot commit to a voluntary movement in the same occupied interval";
  }
  const d = c.intent.destination;
  const worldKey = worldProfileKey(d.world.entity_id);
  const locusKey = worldLocusKey(d.world.entity_id, d.locus.entity_id);
  if (d.world.fact_key !== worldKey || d.locus.fact_key !== locusKey) {
    return "destination references do not match their key identities";
  }
  const world = facts.get(worldKey);
  const locusFact = facts.get(locusKey);
  const locus = locusFact ? WorldLocusSchema.safeParse(locusFact.value) : null;
  if (!world || !locusFact || !locus?.success || locus.data.world.entity_id !== d.world.entity_id) {
    return "the destination is an established lawful locus of its world: a commitment creates none";
  }
  const pins = c.basis.pinned_versions;
  if (
    pins.pc !== pcFact.version ||
    pins.binding !== bindingFact.version ||
    pins.custody !== custodyFact.version ||
    pins.world !== world.version ||
    pins.locus !== locusFact.version
  ) {
    return "the commitment was not authored against the committed contract, binding, custody, world and locus versions: a stale or forged commitment fails";
  }
  if (d.world.entity_id !== custody.data.stationary_locus.world.entity_id) {
    return "a single-leg movement stays within the PC's world";
  }
  if (d.locus.entity_id === custody.data.stationary_locus.locus.entity_id) {
    return "a relocation changes the PC's locus: the destination is not where the PC already is";
  }
  // ACT-2 A3/A2: the basis the commitment states and the authored-interval evidence it carries are what the AUTHENTICATED PRESTATE
  // determines (the custody's own basis; the directed pair's committed interval), never what the candidate presents. An interval-bearing
  // pair cannot be committed without exactly its evidence (no declared-time fallback, even for a handover), and an original custody
  // travels only an author-qualified directed pair.
  const evidence = pcJourneyIntervalEvidence(facts, custody.data, d);
  if (evidence === null) {
    return "the authored interval of this directed pair is not a readable committed fact consistent with its corridor";
  }
  const stated = c.basis.corridor_interval;
  if (movementBasis === "ORIGINAL") {
    if (c.basis.custody_basis !== ORIGINAL_ACTIVATION) {
      return "an original first-activation custody's commitment states its own basis";
    }
    if (evidence === undefined) {
      return "an original first-activation PC travels only a directed corridor with an author-qualified interval: none is committed for this pair";
    }
  } else if (c.basis.custody_basis !== undefined) {
    return "a handover commitment states no original basis";
  }
  if (
    (evidence === undefined) !== (stated === undefined) ||
    (evidence !== undefined && !canonicalEqual(evidence, stated))
  ) {
    return "the commitment carries exactly the authored-interval evidence its directed pair has committed: an interval-bearing pair cannot use a declared-time commitment, and no evidence is invented";
  }
  return null;
}

/**
 * The single statement of what the PC-owned Movement Service Request must be: exactly the request the committed commitment-of-record
 * determines (so a forged, altered or foreign request has no lawful value), and the commitment it derives from still holds.
 */
export function pcMovementRequestViolation(
  key: string,
  r: MovementServiceRequest,
  facts: FactView,
): string | null {
  const pcId = r.subject.entity_id;
  if (key !== pcMovementRequestKey(pcId)) {
    return "a PC-owned movement request is at the slot derived from its PC identity";
  }
  const commitmentKey = pcMovementCommitmentKey(pcId);
  const commitmentFact = facts.get(commitmentKey);
  const commitment = commitmentFact
    ? PcMovementCommitmentSchema.safeParse(commitmentFact.value)
    : null;
  if (!commitmentFact || !commitment?.success) {
    return "a PC-owned request exists only for a committed player commitment: Logistics and World-State create no willingness";
  }
  const violation = pcMovementCommitmentViolation(commitmentKey, commitment.data, facts);
  if (violation) return `the commitment-of-record does not hold: ${violation}`;
  if (!canonicalEqual(r, derivePcMovementRequest(commitment.data))) {
    return "a PC-owned request is exactly what the player's commitment-of-record determines: the PC, to the committed destination, once";
  }
  return null;
}

/** The one refusal when a PC movement group's governing citation is not the one its authenticated prestate selects (live and history). */
export function pcMovementRuleViolation(
  group: { readonly rule: unknown },
  facts: FactView,
  pcId: string,
  kind: "pc_movement_commitment" | "pc_movement_request",
  key: string,
): Rejection | null {
  const expected = pcMovementExpectedRule(facts, pcId, kind);
  return expected !== null && canonicalEqual(group.rule, expected)
    ? null
    : reject(
        "REFERENCE_INVALID",
        "the group's governing citation is the one the committed custody basis selects: the predecessor citation for a handover, the original-activation citation for an original custody",
        { key },
      );
}

/**
 * IM-11 admission of the PC-movement facet (a third facet of the one PC owner). Exactly one write: the commitment-of-record, or the
 * PC-owned request. Each reads and depends on every foreign fact it references at its current version (never copied) and
 * re-derives its rule, so Logistics, World-State, a consumer or a raw `store.commit` cannot create, alter or duplicate either.
 */
export function pcMovementGroupCheck(group: CommitGroup, state: CampaignState): Rejection | null {
  if (group.writes.length !== 1) {
    return reject("VALUE_INVALID", "one publication establishes exactly one PC movement fact");
  }
  const w = group.writes[0]!;
  const kind = resolveKey(w.key)?.kind.id;
  const need = (key: string, what: string) => requirePrerequisite(group, state, key, what);
  if (kind === "pc_movement_commitment") {
    const c = PcMovementCommitmentSchema.parse(w.value);
    const d = c.intent.destination;
    const prerequisites: readonly (readonly [string, string])[] = [
      [pcExistenceContractKey(c.pc_id), "the PC's released contract"],
      [PLAYER_CHARACTER_BINDING_KEY, "the operative PC binding"],
      [worldPcLocusCustodyKey(c.pc_id), "the PC's physical-locus custody record"],
      [d.world.fact_key, "the destination world profile"],
      [d.locus.fact_key, "the destination locus"],
    ];
    const evidencePins = c.basis.corridor_interval;
    const evidencePrerequisites: readonly (readonly [string, string])[] = evidencePins
      ? [
          [evidencePins.corridor.fact_key, "the directed pair's World-State corridor"],
          [evidencePins.interval.fact_key, "the directed pair's authored interval"],
        ]
      : [];
    for (const [key, what] of [...prerequisites, ...evidencePrerequisites]) {
      const p = need(key, what);
      if (isRejection(p)) return p;
    }
    const violation = pcMovementCommitmentViolation(w.key, c, state.facts);
    if (violation) return reject("REFERENCE_INVALID", violation, { key: w.key });
    return pcMovementRuleViolation(group, state.facts, c.pc_id, "pc_movement_commitment", w.key);
  }
  if (kind === "pc_movement_request") {
    const r = MovementServiceRequestSchema.parse(w.value);
    const prerequisites: readonly (readonly [string, string])[] = [
      [pcMovementCommitmentKey(r.subject.entity_id), "the player's movement commitment-of-record"],
      [r.subject.fact_key, "the PC's physical-locus custody record"],
      [r.destination.locus.fact_key, "the destination locus"],
    ];
    for (const [key, what] of prerequisites) {
      const p = need(key, what);
      if (isRejection(p)) return p;
    }
    const violation = pcMovementRequestViolation(w.key, r, state.facts);
    if (violation) return reject("REFERENCE_INVALID", violation, { key: w.key });
    return pcMovementRuleViolation(
      group,
      state.facts,
      r.subject.entity_id,
      "pc_movement_request",
      w.key,
    );
  }
  return reject("VALUE_INVALID", "the PC movement facet holds only the commitment and the request");
}

/* ------------------------------------------------------------------------------------------------------------------------------ *
 * T-ACT2-R1 stationary-target basis. The exact committed facts an ordinary active-PC target advance judged the bound PC's
 * stationarity from, as pins (version 0 is recorded absence; a present fact is pinned by its exact version, which names its exact
 * provenance). Nothing here reads an index, scans a campaign or accepts a flag: eligibility is a pure function of these facts, so
 * the pins unchanged at the first owned effect prove the original eligibility unchanged, and any change proves the bare opening
 * permanently dead for this class.
 * ------------------------------------------------------------------------------------------------------------------------------ */

type FactReader = (key: string) => OwnerFact | undefined;

/** The exact key set the stationary predicate is a function of, for one PC in one world. */
export function stationaryTargetKeys(pcId: string, worldId: string): readonly string[] {
  return [
    PLAYER_CHARACTER_BINDING_KEY,
    worldPcLocusCustodyKey(pcId),
    pcMovementCommitmentKey(pcId),
    pcMovementRequestKey(pcId),
    logisticsCommitmentKey(worldId, pcId),
    logisticsTransferKey(worldId, pcId),
    worldEntityTransitionKey(worldId, pcId),
    temporalObjectKey(logisticsObjectId(pcMovementRequestId(pcId))),
  ];
}

/**
 * TRUSTED: the basis the coordinator carries in the opening group of an ordinary stationary advance of the operative PC.
 *  - a transaction with no committed opening judges the PC from live committed facts (`undefined` when it has no stationary custody);
 *  - a transaction whose opening is already committed re-presents exactly that opening: its own recorded pins (never re-derived from
 *    facts that may since have changed, which is what a dead opening is), or `null` when it carried none (a predecessor's opening).
 */
export function deriveStationaryTargetBasis(
  store: {
    getFact(key: string): OwnerFact | undefined;
    committedGroup(intentId: string): CommitGroup | null;
  },
  transactionId: string,
  pcId: string,
): StationaryTargetBasis | null | undefined {
  const opened = store.getFact(temporalTransactionAuthorityKey(transactionId));
  if (opened) {
    const group = store.committedGroup(opened.provenance.intent_id);
    if (!group || !group.reads.some((r) => r.key === PLAYER_CHARACTER_BINDING_KEY)) return null;
    const pins = group.reads.filter((r) => r.key !== TEMPORAL_STATE_KEY);
    return issueStationaryTargetBasis({
      pc_id: pcId,
      reads: pins,
      depends_on: group.depends_on.slice(1),
    });
  }
  const get = (key: string) => store.getFact(key);
  const binding = PlayerCharacterBindingSchema.safeParse(get(PLAYER_CHARACTER_BINDING_KEY)?.value);
  if (!binding.success || binding.data.active_pc.entity_id !== pcId) return undefined;
  const custody = PcPhysicalLocusCustodySchema.safeParse(get(worldPcLocusCustodyKey(pcId))?.value);
  if (!custody.success) return undefined;
  const keys = stationaryTargetKeys(pcId, custody.data.stationary_locus.world.entity_id);
  return issueStationaryTargetBasis({
    pc_id: pcId,
    reads: keys.map((key) => ({ key, version: get(key)?.version ?? 0 })),
    depends_on: keys.flatMap((key) => {
      const fact = get(key);
      return fact ? [fact.provenance.group_id] : [];
    }),
  });
}

/**
 * ACT-2 A3: an ORIGINAL first-activation custody's one lawful journey is an author-qualified one: its commitment states the original
 * basis and the exact authored-interval evidence of its directed pair. Only such a journey, once settled, returns the PC to stationary
 * eligibility; any other original-custody movement record is not recognised (never settled).
 */
export const isAuthoredOriginalJourney = (
  commitment: PcMovementCommitment | null | undefined,
): boolean =>
  commitment !== undefined &&
  commitment !== null &&
  commitment.basis.custody_basis === ORIGINAL_ACTIVATION &&
  commitment.basis.corridor_interval !== undefined;

/**
 * The ordinary stationary eligibility of the bound PC, rederived from the pinned facts alone. It is the protocol gateway's own
 * predicate and states nothing broader: an ORIGINAL first-activation custody at its origin, or a handover at its origin or at a
 * committed destination whose Logistics transfer is retired, with the PC's own transfer object holding no pending earned boundary.
 * The one read the gateway makes beyond the pins, the active-index scan, is not repeated: Temporal's object/index consistency
 * invariant makes the exact object's own `next_boundary` the same answer. A fact that is present but unreadable is not eligibility.
 */
export function stationaryEligible(
  get: FactReader,
  pcId: string,
  binding: PlayerCharacterBinding,
  custody: PcPhysicalLocusCustody,
  arrival?: ResolvedEntityLocus,
): boolean {
  try {
    const worldId = custody.stationary_locus.world.entity_id;
    const locus = arrival ?? resolveEntityLocus({ getFact: get }, worldId, pcId);
    if (!locus || locus.stationary === null) return false;
    const movementBasis = pcMovementBasis(binding, custody);
    const handover = movementBasis === "HANDOVER";
    const original = movementBasis === "ORIGINAL";
    if (!handover && !original) return false;
    // present-and-readable (the value), absent (undefined), or present-and-unreadable (null: never eligible)
    const read = <T>(
      key: string,
      schema: { safeParse(v: unknown): { success: true; data: T } | { success: false } },
    ): T | undefined | null => {
      const fact = get(key);
      if (!fact) return undefined;
      const parsed = schema.safeParse(fact.value);
      return parsed.success ? parsed.data : null;
    };
    const willingness = read(pcMovementCommitmentKey(pcId), PcMovementCommitmentSchema);
    const request = read(pcMovementRequestKey(pcId), MovementServiceRequestSchema);
    const commitment = read(logisticsCommitmentKey(worldId, pcId), LogisticsCommitmentSchema);
    const transfer = read(logisticsTransferKey(worldId, pcId), LogisticsTransferSchema);
    const object = read(
      temporalObjectKey(logisticsObjectId(pcMovementRequestId(pcId))),
      TemporalObjectSchema,
    );
    if ([willingness, request, commitment, transfer, object].some((v) => v === null)) return false;
    if (object?.next_boundary || (arrival && (!original || !object))) return false;
    switch (locus.phase) {
      case "STATIONARY_AT_ORIGIN":
        // no movement of any kind has been started: no willingness, request, Logistics commitment, transfer or registered object
        return !willingness && !request && !commitment && !transfer && !object;
      case "DESTINATION_COMMITTED":
        // the one single-leg movement is fully settled. A handover, or (ACT-2 A3) an original custody whose commitment carries its
        // author-qualified interval evidence, can be settled; an original custody without that evidence never is.
        return (
          (handover || (original && isAuthoredOriginalJourney(willingness))) &&
          willingness !== undefined &&
          request !== undefined &&
          commitment !== undefined &&
          commitment!.moved.entity_id === pcId &&
          transfer?.state.status === "RETIRED"
        );
      default:
        // in transfer, or a destination commit still awaiting retirement: the PC's own movement is engaged
        return false;
    }
  } catch {
    return false;
  }
}

/**
 * The bound PC of a group that carries a stationary basis (an opening's reads, or a stage-free seal's), proved from those reads against
 * the committed facts. `undefined` when the group does not claim the class (it reads no operative binding): an ordinary non-stationary
 * transaction can own a clock version without owning a PC-movement exclusion. `null` when it claims the class and the claim is not
 * lawful: an incomplete or mismatched key set, a binding the PC does not match, any pin that is no longer the committed version, or
 * pins that are exact but state a PC that is not stationary-eligible (the route is rederived here, never taken from the claim).
 */
export function stationaryPcOfOpening(
  reads: readonly { readonly key: string; readonly version: number }[],
  get: FactReader,
): string | null | undefined {
  if (!reads.some((r) => r.key === PLAYER_CHARACTER_BINDING_KEY)) return undefined;
  const binding = PlayerCharacterBindingSchema.safeParse(get(PLAYER_CHARACTER_BINDING_KEY)?.value);
  if (!binding.success) return null;
  const pcId = binding.data.active_pc.entity_id;
  const custody = PcPhysicalLocusCustodySchema.safeParse(get(worldPcLocusCustodyKey(pcId))?.value);
  if (!custody.success) return null;
  const expected = stationaryTargetKeys(pcId, custody.data.stationary_locus.world.entity_id);
  for (const key of expected) {
    const pinned = reads.filter((r) => r.key === key);
    if (pinned.length !== 1 || pinned[0]!.version !== (get(key)?.version ?? 0)) return null;
  }
  return stationaryEligible(get, pcId, binding.data, custody.data) ? pcId : null;
}

/** Whether `group` writes a brand-new voluntary movement commitment of exactly `pcId` (the one write an unaccounted opening refuses). */
export function writesFreshMovementCommitment(
  group: {
    readonly writes: readonly { readonly key: string; readonly expected_version: number }[];
  },
  pcId: string,
): boolean {
  const key = pcMovementCommitmentKey(pcId);
  return group.writes.some((w) => w.key === key && w.expected_version === 0);
}
