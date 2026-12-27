import { workshopCampaignFor } from "../owners/workshop/registry.ts";
import {
  CANON_WRITE_AUTHORITY,
  FACET_PC_STANDING_INSTRUCTION_LEDGER,
  InitializePcLedgerTargetSchema,
  OWNER_PC_EXISTENCE,
  PC_LEDGER_FIRST_SEQUENCE,
  PcStandingLedgerHeadSchema,
  PcStandingLedgerVersionSchema,
  QualifyLegacyPcLedgerTargetSchema,
  pcStandingLedgerHeadKey,
  pcStandingLedgerVersionKey,
  type PcStandingLedgerHead,
  type PcStandingLedgerVersion,
  type SourceRef,
  EXISTING_ACTOR_HANDOVER,
  ORIGINAL_ACTIVATION,
  EstablishCorridorInputSchema,
  EstablishCorridorWithIntervalInputSchema,
  EstablishSourceConditionInputSchema,
  ExistenceContractSchema,
  InsertionFactSchema,
  OWNER_WORLD_STATE,
  FACET_WORLD_LOCUS,
  BindingTargetSchema,
  ExistingActorCouplingSchema,
  ExistingActorCouplingTargetSchema,
  PcPhysicalLocusCustodySchema,
  OriginalPcPhysicalLocusCustodyTargetSchema,
  PcPhysicalLocusCustodyTargetSchema,
  MovementServiceRequestSchema,
  PcMovementCommitInputSchema,
  PcMovementCommitmentSchema,
  PcMovementRequestTargetSchema,
  HandoverTargetSchema,
  PLAYER_CHARACTER_BINDING_KEY,
  PlayerCharacterBindingSchema,
  PublicationSchema,
  ENDOWMENT_ITEM_ID,
  RefereeDecisionRecordSchema,
  WorldCorridorSchema,
  WorldCorridorIntervalSchema,
  WorldLocusSchema,
  WorldProfileSchema,
  WorldSourceConditionSchema,
  corridorOfInput,
  intervalOfInput,
  topologyOfIntervalInput,
  TEMPORAL_ORIGIN_KEY,
  worldCorridorIntervalKey,
  worldSetupClosureKey,
  fail,
  ok,
  pcExistenceContractKey,
  setupAcquisitionKey,
  additionalLocalityGroupId,
  refereeDecisionCause,
  refereeDecisionGroupId,
  refereeDecisionIntentId,
  refereeDecisionKey,
  REFEREE_AUTHORITY,
  setupEarnedPlaceKey,
  setupPlaceCorrespondenceKey,
  type SetupAbsenceReason,
  type SetupAcquisition,
  type SetupPlaceCorrespondence,
  type SetupRecognitionAnswer,
  type SetupRecognitionRecord,
  pcMovementCommitmentKey,
  pcMovementRequestKey,
  worldActorCouplingKey,
  worldCorridorKey,
  worldLocusKey,
  worldPcCurrentViewingKey,
  worldPcLocusCustodyKey,
  worldProfileKey,
  worldSourceConditionKey,
  type CommitGroup,
  type ExistenceContract,
  type ExistingActorCoupling,
  type MovementServiceRequest,
  type PcMovementCommitment,
  type PcPhysicalLocusCustody,
  type OwnerFact,
  type PlayerCharacterBinding,
  type Publication,
  type Result,
  type SchemaIssues,
  type ValueSchema,
  type WorldCorridor,
  type WorldLocus,
  type WorldProfile,
  type WorldSourceCondition,
} from "@immortalis/contracts";
import type { FactKindId } from "../owners/registry.ts";
import { canonicalAdmission } from "../owners/admission.ts";
import { msCanonicalAdmission } from "../owners/admission.ts";
import type { InitialSetupPolicy } from "../initial-setup/admission.ts";
import { verifyMsIntegrity } from "../ms-setup/integrity.ts";
import { canonicalEqual } from "../hash.ts";
import { candidateDigest } from "../referee/derive.ts";
import { pinOf } from "../epistemic/setup-acquisition.ts";
import { stationaryLocusOf } from "../epistemic/setup-correspondence.ts";
import {
  currentContract,
  setupAbsenceReason,
  setupEarnedPlaceId,
  setupRecognitionId,
  setupRecognitionQuestion,
  setupRecognitionTaskId,
  storeGroupLookup,
  type SetupRecognitionQuestion,
} from "../epistemic/setup-recognition.ts";
import { withCheckpointHistoryReadCache } from "../persistence/checkpoint-package.ts";
import { ReadVerification } from "./read-verification.ts";
import {
  storeBindings,
  type ExtensionErrorCode,
  type StageOwnerExtension,
} from "../owners/extension.ts";
import {
  CANONICAL_OWNER_REGISTRY,
  EPISTEMIC_SETUP_RULE,
  SETUP_RECOGNITION_RULE,
  PC_LEDGER_BINDING_RULE,
  PC_LEDGER_RULE,
  WORLD_PC_LOCUS_ORIGINAL_ACTIVATION_RULE,
  PC_MOVEMENT_ORIGINAL_RULE,
  WORLD_CORRIDOR_INTERVAL_RULE,
  factKind,
  type FactKind,
} from "../owners/registry.ts";
import {
  PC_LEDGER_BASIS,
  PC_LEDGER_SECRECY,
  deriveLegacyPcLedger,
  deriveNewPcLedger,
  type LedgerFacts,
  type LedgerPlan,
  type WalkableLedgerFacts,
} from "../owners/pc-standing-ledger.ts";
import { verifyNamedActorIntegrity } from "../actor/integrity.ts";
import { verifyPcCapabilityIntegrity } from "../pc-capability/integrity.ts";
import { verifyCausalDrawIntegrity } from "../causal-draw/integrity.ts";
import { verifyEconomyIntegrity } from "../economy/integrity.ts";
import { verifyFreightIntegrity } from "../freight/integrity.ts";
import { verifyEpistemicIntegrity } from "../epistemic/integrity.ts";
import { verifyDiplomacyIntegrity } from "../diplomacy/integrity.ts";
import { verifyGipIntegrity } from "../gip/integrity.ts";
import { verifyCultureIntegrity } from "../culture/integrity.ts";
import { verifyCultureAdjudicationIntegrity } from "../culture-adjudication/integrity.ts";
import { verifyRefereeIntegrity } from "../referee/integrity.ts";
import { verifyKtiIntegrity } from "../kti/integrity.ts";
import { verifyLogisticsIntegrity } from "../logistics/integrity.ts";
import { verifyPopulationIntegrity } from "../population/integrity.ts";
import { verifyProductionIntegrity } from "../production/integrity.ts";
import { verifySourceDrawdownIntegrity } from "../source-drawdown/integrity.ts";
import { verifyTemporalIntegrity } from "../temporal/integrity.ts";
import {
  createFileCampaign,
  openFileCampaign,
  type CreateErrorCode,
  type FileCampaignOptions,
  type FileCampaignStore,
  type OpenErrorCode,
} from "../persistence/file-package.ts";
import type { CommitOutcome, StoreCommitErrorCode } from "../persistence/store.ts";
import { expectedHandoverMigration } from "../owners/admission.ts";
import { deriveExistingActorCoupling } from "./actor-coupling.ts";
import { verifyExistingActorCouplingIntegrity } from "./actor-coupling-integrity.ts";
import { verifyActorPresenceIntegrity } from "./actor-presence-integrity.ts";
import { verifyAuditoryPremisesIntegrity } from "./auditory-premises-integrity.ts";
import { groupSha256, type WriteAdmission } from "../commit/campaign-core.ts";
import { resolveEntityLocus, type ResolvedEntityLocus } from "../logistics/locus.ts";
import { derivePcMovementCommitment, derivePcMovementRequest } from "../pc-movement/derive.ts";
import { verifyPcCollectionIntegrity } from "../pc-collection/integrity.ts";
import { verifyPcMovementIntegrity } from "../pc-movement/integrity.ts";
import {
  derivePcPhysicalLocusCustody,
  deriveOriginalPcPhysicalLocusCustody,
} from "./pc-locus-custody.ts";
import { verifyPcPhysicalLocusCustodyIntegrity } from "./pc-locus-custody-integrity.ts";
import {
  currentViewingRule,
  derivePcCurrentViewing,
  verifySceneIntegrity,
} from "./scene-custody.ts";
import { verifyEntityTransitionIntegrity } from "./entity-transition-integrity.ts";
import { verifyCanonicalIntegrity, type IntegrityViolation } from "./integrity.ts";

/** The owner/facet resolution surface every canonical campaign store is built with. */
export const CANONICAL_STORE_BINDINGS = {
  owners: CANONICAL_OWNER_REGISTRY,
  admission: canonicalAdmission,
} as const satisfies Pick<FileCampaignOptions, "owners" | "admission">;

export type EstablishWorldInput = Publication & { readonly world: unknown };
export type EstablishLocusInput = Publication & { readonly locus: unknown };
export type EstablishCorridorPublication = Publication & { readonly corridor: unknown };
/** ACT-2 M1: the one atomic act that establishes a corridor together with its authored travel interval. */
export type EstablishCorridorWithIntervalPublication = Publication & {
  readonly corridor: unknown;
  readonly interval: unknown;
  readonly author: unknown;
};
export type EstablishSourceConditionPublication = Publication & { readonly source: unknown };
export type ReleasePcInput = Publication & {
  readonly contract: unknown;
  /**
   * The key of the committed referee (I-002) decision that qualifies this release. Optional: a release that cites none is simply
   * not attested. When given, the group reads and depends on it, and admission refuses the release unless that decision is CLOSED
   * over exactly the statements of this contract.
   */
  readonly qualified_by?: string;
};
export interface BindPcInput extends Publication {
  readonly pc_id: string;
  readonly world_id: string;
  readonly locus_id: string;
  /**
   * The already-established IR insertion fact that makes this coupling lawful (see
   * InsertionFactSchema). Required and never inferred: the existence of a PC, a world and a locus
   * is not a basis. Anything but the supported native/already-there, explicit player-authored case
   * is rejected, because no other bridge or precedence class is implemented.
   */
  readonly insertion: unknown;
  /** The key of the committed referee (IR) decision that qualifies this first ACTIVATION; see `ReleasePcInput.qualified_by`. */
  readonly qualified_by?: string;
}

/**
 * What an existing-actor coupling names (see ExistingActorCouplingTargetSchema): the actor, the established world and locus,
 * and the pins of the actor's own already-committed Named-Actor state. There is no insertion fact, bridge, player-authored
 * statement or PC reference: the coupling is authoritative pre-existing world state, never newly authored insertion.
 */
export interface CoupleExistingActorInput extends Publication {
  readonly actor_id: string;
  readonly world_id: string;
  readonly locus_id: string;
  readonly actor_state: unknown;
}

/**
 * What an Existing-Actor → PC handover names: the actor (the PC identity), and the world and locus it claims to be coupled
 * to — which must equal the actor's committed coupling exactly. There is no insertion fact, bridge, placement or
 * player-authored statement: the committed coupling is the authoritative basis, and a rival placement is not accepted.
 */
export interface HandoverExistingActorInput extends Publication {
  readonly pc_id: string;
  readonly world_id: string;
  readonly locus_id: string;
}

/**
 * What a post-handover physical-locus custody establishment names: the canonical PC identity only. There is no world, locus,
 * placement, destination or movement field: the stationary locus is read from the handover's consumed coupling.
 */
export interface EstablishPcLocusCustodyInput extends Publication {
  readonly pc_id: string;
}

/**
 * What an ORIGINAL first-activation physical-locus establishment names: the canonical PC identity and the two retained referee
 * decisions by exact key (the native/compatibility decision the binding rests on, and the physical-placement decision). There is
 * no locus, version, verdict, placement or flag: the locus is the qualified binding's, the versions are read from committed state, and
 * the verdicts are the ones the cited records derive, judged by admission.
 */
export interface EstablishOriginalPcLocusCustodyInput extends Publication {
  readonly pc_id: string;
  readonly native_qualified_by: string;
  readonly physical_qualified_by: string;
}

/**
 * What a player's voluntary-movement commitment names (I-001's minimum structured movement intent, already lowered): the PC, ONE
 * already-established destination locus and the authored authority (role.player + permission.player_choice.commit, supplied and
 * never defaulted). There is no route, duration, cost, arrival, leg or success field: the player authors willingness only.
 */
export interface CommitPcVoluntaryMovementInput extends Publication {
  readonly pc_id: string;
  readonly destination: unknown;
  readonly authored_under: unknown;
  /** set only by the corridor route: the journey carries the authored-interval evidence its directed pair has committed */
  readonly interval_journey?: true | undefined;
}

/** What a PC-owned Movement Service Request establishment names: the canonical PC identity only. */
export interface EstablishPcMovementRequestInput extends Publication {
  readonly pc_id: string;
}

/**
 * What a new-PC Standing Instruction ledger initialization names: identities only, the same world and locus the binding will
 * couple. There is no origin, reference, digest, instruction, sequence, publication identity or player-authorship field: the
 * witness and its identity are derived from the committed facts, so none can be supplied (the schema is strict and rejects them).
 */
export interface InitializePcStandingInstructionLedgerInput {
  readonly pc_id: string;
  readonly world_id: string;
  readonly locus_id: string;
}
/** What the L-2 qualifier names: the PC only. The operative binding is read from committed state, never supplied. */
export interface QualifyLegacyPcStandingInstructionLedgerInput {
  readonly pc_id: string;
}

export type CanonicalCommitCode = StoreCommitErrorCode | "INPUT_INVALID";
export type CanonicalOpenCode = OpenErrorCode | "CANON_INTEGRITY" | ExtensionErrorCode;
export type CanonicalCreateCode = CreateErrorCode | ExtensionErrorCode;

export interface Typed<T> {
  readonly fact: OwnerFact;
  readonly value: T;
}

/**
 * The acceptance path of the Canonical World Identity & Owner Foundation.
 *
 * A caller supplies authored content and identities. It never supplies an owner, a facet, an
 * authority or a governing rule: those come from the specification-backed registry (IM-03), and
 * each operation is published only by the authorized archivist path (role.archivist +
 * permission.canon.write). The store underneath additionally enforces key-space exclusivity, typed
 * values, sealing and dependency direction, so the same rules hold for a raw `store.commit`.
 *
 * The four operations are separate publications in dependency order. `bindPlayerCharacter` writes
 * only the binding: it reads and depends on the PC, world and locus already being committed, can
 * neither create them nor commit without them, and commits only with an explicitly supplied,
 * already-established IR coupling basis (never one inferred from the facts' coexistence).
 */
export class CanonicalCampaign {
  /** Exposed for diagnostics and tests. Admission governs every commit made through it. */
  readonly store: FileCampaignStore;

  readonly #extension: StageOwnerExtension | undefined;
  #readVerification:
    { dependencies: ReadVerification; violations: readonly IntegrityViolation[] } | undefined;
  #closed = false;

  readonly #workshopCampaign: string | undefined;

  private constructor(
    store: FileCampaignStore,
    extension: StageOwnerExtension | undefined,
    workshopCampaign?: string,
  ) {
    this.store = store;
    this.#extension = extension;
    this.#workshopCampaign = workshopCampaign;
  }

  /**
   * `extension` registers additional (owner-adapter) owner/facets beside the canonical and IM-02
   * kernel ones. Omit it for a plain canonical campaign. The same extension must be supplied on open.
   */
  static async create(
    dir: string,
    params: Pick<FileCampaignOptions, "buildId" | "fs" | "specIdentity"> & {
      campaignId: string;
      extension?: StageOwnerExtension;
      /** TESTKIT-ONLY (see `storeBindings`): the T1 fixture admission. Production never supplies it. */
      testkitFixtureAdmission?: WriteAdmission;
      msActorBinding?: InitialSetupPolicy["msActorBinding"];
    },
  ): Promise<Result<CanonicalCampaign, CanonicalCreateCode>> {
    const { extension, testkitFixtureAdmission, msActorBinding, ...rest } = params;
    const bindings = storeBindings(
      extension,
      testkitFixtureAdmission ??
        (msActorBinding ? msCanonicalAdmission(msActorBinding) : undefined),
    );
    if (!bindings.ok) return bindings;
    const created = await createFileCampaign(dir, { ...rest, ...bindings.value });
    return created.ok
      ? ok(
          new CanonicalCampaign(
            created.value,
            extension,
            workshopCampaignFor(testkitFixtureAdmission),
          ),
        )
      : created;
  }

  /**
   * Opens and fully re-verifies: package integrity and journal replay (IM-17), then canonical
   * integrity (owner/facet, typed values, governing-rule provenance, dependency direction).
   */
  static async open(
    dir: string,
    options: Pick<FileCampaignOptions, "buildId" | "fs" | "reclaimStaleLock" | "audit"> & {
      extension?: StageOwnerExtension;
      /** TESTKIT-ONLY (see `storeBindings`): the T1 fixture admission. Production never supplies it. */
      testkitFixtureAdmission?: WriteAdmission;
      msActorBinding?: InitialSetupPolicy["msActorBinding"];
      /** Trusted read composer only. Captures actual verification dependencies; never skips validation. */
      captureReadVerification?: boolean;
    } = {},
  ): Promise<Result<CanonicalCampaign, CanonicalOpenCode>> {
    const { extension, testkitFixtureAdmission, msActorBinding, captureReadVerification, ...rest } =
      options;
    const bindings = storeBindings(
      extension,
      testkitFixtureAdmission ??
        (msActorBinding ? msCanonicalAdmission(msActorBinding) : undefined),
    );
    if (!bindings.ok) return bindings;
    const workshopCampaign = workshopCampaignFor(testkitFixtureAdmission);
    const opened = await openFileCampaign(dir, {
      ...rest,
      ...bindings.value,
      beforeMigrationCheck(store) {
        const violations = verifyAll(store, extension, workshopCampaign);
        return violations.length
          ? fail("CANON_INTEGRITY", "the campaign does not match this build's canonical owners", {
              violations: violations.slice(0, 10),
            })
          : ok(undefined);
      },
    });
    if (!opened.ok) return opened;
    let violations: readonly IntegrityViolation[];
    // Extensions and explicit audits retain the strict behavior; pre-migration validation above
    // is unchanged. Only the ordinary reader opts in; other opens pay no capture work.
    let readVerification: ReadVerification | undefined;
    try {
      readVerification =
        captureReadVerification && !extension && !options.audit
          ? new ReadVerification(opened.value)
          : undefined;
      violations = withCheckpointHistoryReadCache(opened.value, () =>
        verifyAll(readVerification?.view ?? opened.value, extension, workshopCampaign),
      );
    } catch (e) {
      readVerification?.release();
      await opened.value.close().catch(() => undefined);
      return fail("CANON_INTEGRITY", "historical owner evidence could not be verified", {
        cause: String(e),
      });
    }
    if (violations.length > 0) {
      readVerification?.release();
      await opened.value.close();
      return fail("CANON_INTEGRITY", "the campaign does not match this build's canonical owners", {
        violations: violations.slice(0, 10),
      });
    }
    const campaign = new CanonicalCampaign(opened.value, extension, workshopCampaign);
    campaign.#readVerification = readVerification
      ? { dependencies: readVerification, violations: Object.freeze(violations) }
      : undefined;
    return ok(campaign);
  }

  /**
   * Consume the opt-in open's real verification for ONE read operation. Every use freshly
   * authenticates the verifier's inputs; a changed/unknown basis permanently falls back to the
   * complete verifier. A final fresh check prevents publication from a basis changed during the
   * callback, including after its last await. No proof survives failure, another scope or close.
   * General verify() is unchanged. This is trusted engineering plumbing, never host authority.
   */
  async withReadVerification<T>(
    read: (verify: () => readonly IntegrityViolation[]) => Promise<T>,
  ): Promise<T> {
    const proof = this.#readVerification;
    this.#readVerification = undefined;
    let active = true;
    try {
      const result = await read(() => {
        if (!active || this.#closed) throw new Error("verification read scope is closed");
        return proof &&
          withCheckpointHistoryReadCache(this.store, () => proof.dependencies.unchanged())
          ? proof.violations
          : this.verify();
      });
      if (this.#closed) throw new Error("verification read scope is closed");
      if (
        proof &&
        !withCheckpointHistoryReadCache(this.store, () => proof.dependencies.unchanged())
      ) {
        this.verify();
        throw new Error("verification read basis changed");
      }
      return result;
    } finally {
      active = false;
      proof?.dependencies.release();
    }
  }

  /** Re-runs the canonical and temporal integrity verification against current state. */
  verify(): readonly IntegrityViolation[] {
    return verifyAll(this.store, this.#extension, this.#workshopCampaign);
  }

  close(): Promise<void> {
    this.#closed = true;
    this.#readVerification?.dependencies.release();
    this.#readVerification = undefined;
    return this.store.close();
  }

  // -- publications --------------------------------------------------------------------------

  /** WG: the World Profile, under World-State ownership. */
  establishWorld(input: EstablishWorldInput): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const world = WorldProfileSchema.safeParse(input.world);
    if (!world.success) return Promise.resolve(inputInvalid("world", world.error));
    return this.#publish(
      input,
      "world_profile",
      worldProfileKey(world.data.world_id),
      world.data,
      [],
    );
  }

  /** WG: the bounded locus of a committed world. Reads and depends on that world. */
  establishLocus(input: EstablishLocusInput): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const locus = WorldLocusSchema.safeParse(input.locus);
    if (!locus.success) return Promise.resolve(inputInvalid("locus", locus.error));
    const key = worldLocusKey(locus.data.world.entity_id, locus.data.locus_id);
    return this.#publish(input, "world_locus", key, locus.data, [locus.data.world.fact_key]);
  }

  /**
   * WG "Geography / Traversal" and "Edge / Corridor State": ONE directed physical corridor between two established, distinct loci of one
   * committed world, as the scenario author stated it. It reads and depends on the world and both loci (never creating them) and is the
   * topological fact that the first is connected TO the second, in that order, and nothing more: the caller names the three identities
   * and the authored statement, and can state no distance, travel time, rate, access right, hazard, capability or outcome (none has a
   * representation). The reverse connection, intermediate loci and the absence of hazards are never inferred. It is create-only: a second
   * or changed corridor for the same ordered pair is a version conflict.
   */
  establishCorridor(
    input: EstablishCorridorPublication,
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const i = EstablishCorridorInputSchema.safeParse(input.corridor);
    if (!i.success) return Promise.resolve(inputInvalid("corridor", i.error));
    const corridor = WorldCorridorSchema.safeParse(corridorOfInput(i.data));
    if (!corridor.success) return Promise.resolve(inputInvalid("corridor", corridor.error));
    const c = corridor.data;
    return this.#publish(
      input,
      "world_corridor",
      worldCorridorKey(c.world.entity_id, c.from.entity_id, c.to.entity_id),
      c,
      [c.world.fact_key, c.from.fact_key, c.to.fact_key],
    );
  }

  /**
   * ACT-2 M1 (S1 v3 §3): ONE atomic World-State group of exactly two create-only writes — the unchanged topology-only corridor and its
   * separate authored-interval fact — under the interval citation. It is the only way an authored interval comes to exist: there is no
   * attach-to-existing or interval-only act, and `establishCorridor` stays topology-only. The group's cause and basis are the original
   * author receipt and source version, so the owner can check the interval's cited authorship against its own committing group (a
   * trusted-boundary consistency check, not authentication). Admission refuses it outside the window between strict B2 and the
   * operative PC binding, or in any unit but the committed clock origin's.
   */
  establishCorridorWithInterval(
    input: EstablishCorridorWithIntervalPublication,
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const i = EstablishCorridorWithIntervalInputSchema.safeParse({
      corridor: input.corridor,
      interval: input.interval,
      author: input.author,
    });
    if (!i.success) return Promise.resolve(inputInvalid("corridor interval", i.error));
    const topology = topologyOfIntervalInput(i.data);
    const interval = WorldCorridorIntervalSchema.safeParse(intervalOfInput(i.data));
    if (!interval.success)
      return Promise.resolve(inputInvalid("corridor interval", interval.error));
    const c = topology;
    return this.#publishGroup(
      input,
      OWNER_WORLD_STATE,
      FACET_WORLD_LOCUS,
      WORLD_CORRIDOR_INTERVAL_RULE,
      [
        {
          kindId: "world_corridor",
          key: worldCorridorKey(c.world.entity_id, c.from.entity_id, c.to.entity_id),
          value: c,
        },
        {
          kindId: "world_corridor_interval",
          key: worldCorridorIntervalKey(c.world.entity_id, c.from.entity_id, c.to.entity_id),
          value: interval.data,
        },
      ],
      [
        c.world.fact_key,
        c.from.fact_key,
        c.to.fact_key,
        worldSetupClosureKey(c.world.entity_id),
        TEMPORAL_ORIGIN_KEY,
      ],
    );
  }

  /**
   * WG / WS-003 §4A: the canonical World-State Source Condition of one source-resolution key at an established locus — an
   * exact, finite recoverable amount of one material in one unit, with its physically relevant access facts, committed as
   * an INITIAL SETTING FACT under World-State ownership BEFORE any extraction. It reads and depends on the world and locus
   * (never creating them). The caller authors the setting fact; it can neither state a remainder nor a delivery (the
   * Source Condition is created whole and thereafter changes only by World-State's delivery of an actual Production-caused
   * Source Delta), and an estimated, latent, ranged or unestablished condition has no representation.
   */
  establishSourceCondition(
    input: EstablishSourceConditionPublication,
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const s = EstablishSourceConditionInputSchema.safeParse(input.source);
    if (!s.success) return Promise.resolve(inputInvalid("source condition", s.error));
    const worldKey = worldProfileKey(s.data.world_id);
    const locusKey = worldLocusKey(s.data.world_id, s.data.locus_id);
    const value = WorldSourceConditionSchema.safeParse({
      source_key: s.data.source_key,
      locality: {
        world: { fact_key: worldKey, entity_id: s.data.world_id },
        locus: { fact_key: locusKey, entity_id: s.data.locus_id },
      },
      dimension: s.data.dimension,
      material_class: s.data.material_class,
      depth: "EXACT_FINITE",
      establishment: {
        kind: "INITIAL_SETTING_FACT",
        statement: s.data.statement,
        quantity: s.data.quantity,
      },
      recoverable: s.data.quantity,
      delivered: [],
      access_facts: s.data.access_facts,
      exhaustion: null,
    });
    if (!value.success) return Promise.resolve(inputInvalid("source condition", value.error));
    return this.#publish(
      input,
      "world_source_condition",
      worldSourceConditionKey(s.data.world_id, s.data.source_key),
      value.data,
      [worldKey, locusKey],
    );
  }

  /**
   * I-002: one released Existence Contract, under PC-existence ownership. A freshly generated PC depends on nothing; a
   * contract that explicitly compiles an already-existing actor (`existing_actor_compilation`) reads and depends on the
   * pinned actor state, which is never copied, and leaves that actor's prior owner writable (it is no binding).
   */
  releasePlayerCharacter(
    input: ReleasePcInput,
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const contract = ExistenceContractSchema.safeParse(input.contract);
    if (!contract.success) return Promise.resolve(inputInvalid("contract", contract.error));
    return this.#publish(
      input,
      "pc_existence_contract",
      pcExistenceContractKey(contract.data.pc_id),
      contract.data,
      // a fresh PC depends on nothing; an existing-actor compilation pins (reads and depends on) the actor's own state
      [
        ...(contract.data.existing_actor_compilation?.source_state.map((s) => s.fact_key) ?? []),
        ...(input.qualified_by !== undefined ? [input.qualified_by] : []),
      ],
    );
  }

  /**
   * IR + RC-13 + F-014C: activates the single `role.player_character` binding between a released PC
   * and an established world/locus, on the strength of the caller's already-established insertion
   * fact (`input.insertion`). The prerequisites are only *read*; when any is missing the commit is
   * rejected (PREREQUISITE_MISSING), it is never created here.
   *
   * This method does not decide that the coupling is lawful and does not infer it from the
   * coexistence of the three facts: the classification, precedence class, authority and statement
   * are the caller's authored input, rejected unless they are the one supported case. The only thing
   * added here is mechanical: the versions of the committed facts the basis is pinned to.
   */
  bindPlayerCharacter(input: BindPcInput): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const ids = BindingTargetSchema.safeParse({
      pc_id: input.pc_id,
      world_id: input.world_id,
      locus_id: input.locus_id,
    });
    if (!ids.success) return Promise.resolve(inputInvalid("binding", ids.error));
    const insertion = InsertionFactSchema.safeParse(input.insertion);
    if (!insertion.success) return Promise.resolve(inputInvalid("insertion fact", insertion.error));
    const pcKey = pcExistenceContractKey(input.pc_id);
    const worldKey = worldProfileKey(input.world_id);
    const locusKey = worldLocusKey(input.world_id, input.locus_id);
    const versionOf = (key: string): number => this.store.getFact(key)?.version ?? 0;
    const binding: PlayerCharacterBinding = {
      binding_slot: "role.player_character",
      active_pc: { fact_key: pcKey, entity_id: input.pc_id },
      coupling: {
        world: { fact_key: worldKey, entity_id: input.world_id },
        locus: { fact_key: locusKey, entity_id: input.locus_id },
      },
      transition: {
        type: "ACTIVATION",
        basis: {
          ...insertion.data,
          pinned_versions: {
            pc: versionOf(pcKey),
            world: versionOf(worldKey),
            locus: versionOf(locusKey),
          },
        },
      },
      prior_binding: null,
      replacement_binding: null,
      intrinsic_authority_migration: [],
      writer: { role: "role.archivist", permission: "permission.canon.write" },
    };
    const parsed = PlayerCharacterBindingSchema.safeParse(binding);
    if (!parsed.success) return Promise.resolve(inputInvalid("binding", parsed.error));
    return this.#publish(
      input,
      "player_character_binding",
      PLAYER_CHARACTER_BINDING_KEY,
      parsed.data,
      [
        pcKey,
        worldKey,
        locusKey,
        // S-4c: the binding consumes the same PC's qualified ledger head and version, committed strictly earlier (it never creates them)
        pcStandingLedgerHeadKey(input.pc_id),
        pcStandingLedgerVersionKey(input.pc_id, PC_LEDGER_FIRST_SEQUENCE),
        ...(input.qualified_by !== undefined ? [input.qualified_by] : []),
      ],
      PC_LEDGER_BINDING_RULE,
    );
  }

  /**
   * The Existing-Actor → PC Role Registry handover (PC-Control Handover Contract v1 "Single Commit Point" and "Existing
   * Actor → PC"; IR §5 item 3 / §6 Step 6; RC-13): the single binding commit that is the control/writability cutover of an
   * already-existing, lawfully non-PC actor. It is a distinct path from `bindPlayerCharacter` (the first ACTIVATION of a
   * freshly generated PC) and does not widen it.
   *
   * It consumes, and never creates or infers, the already-committed state it rests on: the released I-002 Existence
   * Contract that compiles THIS actor, and the actor's World-State coupling as the authoritative world/locus basis. The
   * caller names identities only; everything else is mechanical (committed versions and the exact references migrated by
   * reference). Admission rejects the commit unless it is the exact lawful handover. Nothing is copied into the Role
   * Registry, no ledger or owner is invented, and no capability is moved, closed or resolved: the actor's prior facts stay
   * as committed provenance/history, and after this commit the Named-Actor owner writes nothing further for the identity.
   */
  handoverExistingActor(
    input: HandoverExistingActorInput,
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const { group_id, intent_id, cause, basis, secrecy, ...named } = input;
    const ids = HandoverTargetSchema.safeParse(named);
    if (!ids.success) return Promise.resolve(inputInvalid("handover", ids.error));
    const pcKey = pcExistenceContractKey(ids.data.pc_id);
    const worldKey = worldProfileKey(ids.data.world_id);
    const locusKey = worldLocusKey(ids.data.world_id, ids.data.locus_id);
    const couplingKey = worldActorCouplingKey(ids.data.pc_id);
    const versionOf = (key: string): number => this.store.getFact(key)?.version ?? 0;
    const contractFact = this.store.getFact(pcKey);
    const contract = contractFact
      ? ExistenceContractSchema.safeParse(contractFact.value)
      : undefined;
    const couplingFact = this.store.getFact(couplingKey);
    // a missing referent is pinned at 0 and admission rejects it (PREREQUISITE_MISSING); it is never created here
    const migration =
      couplingFact && contract?.success
        ? expectedHandoverMigration(couplingFact, contract.data)
        : [{ owner: OWNER_WORLD_STATE, fact_key: couplingKey, version: versionOf(couplingKey) }];
    const binding: PlayerCharacterBinding = {
      binding_slot: "role.player_character",
      active_pc: { fact_key: pcKey, entity_id: ids.data.pc_id },
      coupling: {
        world: { fact_key: worldKey, entity_id: ids.data.world_id },
        locus: { fact_key: locusKey, entity_id: ids.data.locus_id },
      },
      transition: {
        type: EXISTING_ACTOR_HANDOVER,
        basis: {
          pinned_versions: {
            pc: versionOf(pcKey),
            world: versionOf(worldKey),
            locus: versionOf(locusKey),
            coupling: versionOf(couplingKey),
          },
        },
      },
      prior_binding: null,
      replacement_binding: null,
      intrinsic_authority_migration: migration.map((m) => ({ ...m })),
      writer: { role: "role.archivist", permission: "permission.canon.write" },
    };
    const parsed = PlayerCharacterBindingSchema.safeParse(binding);
    if (!parsed.success) return Promise.resolve(inputInvalid("binding", parsed.error));
    return this.#publish(
      { group_id, intent_id, cause, basis, secrecy },
      "player_character_binding",
      PLAYER_CHARACTER_BINDING_KEY,
      parsed.data,
      [
        pcKey,
        worldKey,
        locusKey,
        couplingKey,
        ...migration.map((m) => m.fact_key),
        // S-4c: the handover consumes the same PC's qualified ledger head and version, committed strictly earlier
        pcStandingLedgerHeadKey(ids.data.pc_id),
        pcStandingLedgerVersionKey(ids.data.pc_id, PC_LEDGER_FIRST_SEQUENCE),
      ].filter((k, i, all) => all.indexOf(k) === i),
      PC_LEDGER_BINDING_RULE,
    );
  }

  /**
   * S-4c: the PC-owned, source-qualified, EMPTY Standing Instruction ledger of a PC being created (the sequence-1 version and the
   * PC's head, one atomic `pc_existence` group). Call it AFTER the world's setup is complete (and `world_setup_closure` committed
   * where that predicate is used) and BEFORE the PC's binding: committing it earlier would end setup eligibility, and the binding
   * validators require it as a strictly older fact. The caller names identities only; the ENGINE_ORIGIN_LEDGER_CLOSURE origin, its
   * references, the digest and the group identity are all derived from what is committed, so a retry in any session converges on
   * the same single head (a lost reply is reconciled by that identity), and a changed source conflicts.
   *
   * It records no instruction and no consent, interprets nothing the player said, asks no question and gives the PC no capability,
   * knowledge, movement or time. A head with no binding is inert: if the binding then fails, the PC simply remains unbound.
   */
  initializePcStandingInstructionLedger(
    input: InitializePcStandingInstructionLedgerInput,
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const target = InitializePcLedgerTargetSchema.safeParse(input);
    if (!target.success) return Promise.resolve(inputInvalid("ledger target", target.error));
    // A retry after a lost acknowledgment must converge even once the binding it preceded has committed: that is reconciled against
    // the durable ledger by identity and creates nothing. Without a ledger the PC is still created (or refused) as usual.
    const committed = this.store.getFact(pcStandingLedgerHeadKey(target.data.pc_id));
    const reconcile =
      committed !== undefined && this.store.getFact(PLAYER_CHARACTER_BINDING_KEY) !== undefined;
    const plan = deriveNewPcLedger(
      this.#walkableFacts(),
      target.data,
      reconcile ? "RECONCILE" : "CREATE",
    );
    if (!plan.ok) return Promise.resolve(plan);
    return reconcile ? this.#reconcileLedger(plan.value) : this.#commitLedger(plan.value);
  }

  /**
   * S-4d / L-2: the prospective START_OF_LEDGER witness of an EXISTING bound PC. Its identity is derived only from the PC and its
   * actual operative binding, never from a session, request, clock or horizon, so any number of retries and sessions yield one
   * head. The old binding is cited, never rewritten; no earlier instruction is claimed, backfilled or denied. A trusted internal
   * operation: it adds no player action, question or confirmation, and nothing calls it on open (reopening a save never mutates it).
   */
  qualifyLegacyPcStandingInstructionLedger(
    input: QualifyLegacyPcStandingInstructionLedgerInput,
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const target = QualifyLegacyPcLedgerTargetSchema.safeParse(input);
    if (!target.success) return Promise.resolve(inputInvalid("ledger target", target.error));
    const plan = deriveLegacyPcLedger(this.#pointFacts(), target.data);
    return plan.ok ? this.#commitLedger(plan.value) : Promise.resolve(plan);
  }

  /**
   * World-State fallback custody: the ONE authoritative current coupling of an already-existing, lawfully non-PC actor to an
   * established locus of an established world. It reads and depends on the actor's own Named-Actor state, the world and the
   * locus (never copied) and is rejected unless the actor already exists as a non-PC actor; it never creates a prerequisite.
   *
   * It is a PREREQUISITE only. It binds no `role.player_character`, writes no Existence Contract, closes no owner, moves no
   * capability and is not the first-ACTIVATION insertion path; the Existing-Actor → PC handover that may later consume it is
   * not implemented. The version pins of the world and locus are mechanical; nothing else is inferred or defaulted.
   */
  coupleExistingActor(
    input: CoupleExistingActorInput,
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const target = ExistingActorCouplingTargetSchema.safeParse({
      actor_id: input.actor_id,
      world_id: input.world_id,
      locus_id: input.locus_id,
      actor_state: input.actor_state,
    });
    if (!target.success) return Promise.resolve(inputInvalid("coupling target", target.error));
    const coupling = ExistingActorCouplingSchema.safeParse(
      deriveExistingActorCoupling(target.data, (key) => this.store.getFact(key)?.version ?? 0),
    );
    if (!coupling.success) return Promise.resolve(inputInvalid("coupling", coupling.error));
    return this.#publish(
      input,
      "world_actor_coupling",
      worldActorCouplingKey(target.data.actor_id),
      coupling.data,
      [
        ...coupling.data.actor_state.map((s) => s.fact_key),
        coupling.data.coupling.world.fact_key,
        coupling.data.coupling.locus.fact_key,
      ],
    );
  }

  /**
   * World-State fallback custody: the ONE authoritative stationary current physical locus of the ACTIVE Player Character,
   * established immediately after the completed Existing-Actor → PC handover (frozen Post-Handover Physical Locus Ownership
   * contract §§4–7, 9, 13). The locus is taken only from the handover's consumed `world_actor_coupling` (never from the
   * binding's referent, never from the caller); the binding and the coupling are read and depended on, never rewritten. It is
   * rejected unless the active binding is the lawful completed handover of this PC, and it moves, requests and dispatches
   * nothing: there is no later mutation, relocation or Logistics admission here.
   */
  establishPcPhysicalLocusCustody(
    input: EstablishPcLocusCustodyInput,
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const { group_id, intent_id, cause, basis, secrecy, ...named } = input;
    const target = PcPhysicalLocusCustodyTargetSchema.safeParse(named);
    if (!target.success) return Promise.resolve(inputInvalid("custody target", target.error));
    const derived = derivePcPhysicalLocusCustody(target.data.pc_id, this.store);
    if (!derived.ok) {
      return Promise.resolve(fail("PREREQUISITE_MISSING", derived.error.message));
    }
    const custody = PcPhysicalLocusCustodySchema.safeParse(derived.value);
    if (!custody.success) return Promise.resolve(inputInvalid("custody", custody.error));
    return this.#publish(
      { group_id, intent_id, cause, basis, secrecy },
      "world_pc_locus_custody",
      worldPcLocusCustodyKey(target.data.pc_id),
      custody.data,
      [
        pcExistenceContractKey(target.data.pc_id),
        PLAYER_CHARACTER_BINDING_KEY,
        worldActorCouplingKey(target.data.pc_id),
        custody.data.stationary_locus.world.fact_key,
        custody.data.stationary_locus.locus.fact_key,
      ],
    );
  }

  /**
   * World-State fallback custody: the ONE authoritative stationary current physical locus of an ORIGINAL first-activated Player
   * Character, whose physical, single-locus, originally-present placement the referee qualified (WG "Ownership Guards" / F-016; IR
   * §§2, 7, 12, 14, 17; I-002 §§2, 4.3, 17.2). The exclusive sibling of `establishPcPhysicalLocusCustody` (which stays the
   * post-handover branch, unchanged): the same slot and the same single answer, a different, mutually exclusive basis.
   *
   * The binding's coupling is a binding-time referent; it becomes the PC's current locus only through the two cited, retained,
   * engine-validated decisions. The caller names the identity and the decisions; nothing is inferred, no verdict is submitted, and
   * the role binding, the contract and both decisions are read and depended on, never rewritten. It moves, requests and advances
   * nothing.
   */
  establishOriginalPcPhysicalLocusCustody(
    input: EstablishOriginalPcLocusCustodyInput,
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const { group_id, intent_id, cause, basis, secrecy, ...named } = input;
    const target = OriginalPcPhysicalLocusCustodyTargetSchema.safeParse(named);
    if (!target.success)
      return Promise.resolve(inputInvalid("original custody target", target.error));
    const derived = deriveOriginalPcPhysicalLocusCustody(target.data, this.store);
    if (!derived.ok) {
      return Promise.resolve(fail("PREREQUISITE_MISSING", derived.error.message));
    }
    const custody = PcPhysicalLocusCustodySchema.safeParse(derived.value);
    if (!custody.success) return Promise.resolve(inputInvalid("custody", custody.error));
    return this.#publish(
      { group_id, intent_id, cause, basis, secrecy },
      "world_pc_locus_custody",
      worldPcLocusCustodyKey(target.data.pc_id),
      custody.data,
      [
        pcExistenceContractKey(target.data.pc_id),
        PLAYER_CHARACTER_BINDING_KEY,
        custody.data.stationary_locus.world.fact_key,
        custody.data.stationary_locus.locus.fact_key,
        target.data.native_qualified_by,
        target.data.physical_qualified_by,
      ],
      WORLD_PC_LOCUS_ORIGINAL_ACTIVATION_RULE,
    );
  }

  /**
   * E-O1b: records, once, the optional statement a strict setup retained as origin memory, as an engine-sealed belief record at
   * the setup cut. The caller names the character and the retained reservation; every other value is read from committed facts,
   * and admission judges the whole group again. It makes no head check of its own: an exact retry is the commit core's replay.
   */
  recordSetupAcquisition(
    input: Publication & { pc_id: string; reserved_id: string; link_hash: string },
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const { group_id, intent_id, cause, basis, secrecy, pc_id, reserved_id, link_hash } = input;
    const refuse = (message: string) =>
      Promise.resolve(fail("PREREQUISITE_MISSING" as const, message));
    const custodyKey = worldPcLocusCustodyKey(pc_id);
    const custody = this.store.getFact(custodyKey);
    const receipt = custody && this.store.lookupReceipt(custody.provenance.intent_id);
    if (!custody || !receipt) return refuse("no physical-locus custody of this character is held");
    const contractKey = pcExistenceContractKey(pc_id);
    const contract = this.store.getFact(contractKey);
    const release = contract && this.store.committedGroup(contract.provenance.intent_id);
    const referee = release?.reads.find((r) => r.key.startsWith("referee/"));
    const decision = referee && this.store.getFact(referee.key);
    const classified = RefereeDecisionRecordSchema.safeParse(decision?.value);
    if (!referee || !classified.success)
      return refuse("the release of this character cites no referee classification");
    const candidate = classified.data.input.candidate ?? [];
    const endowment = candidate.find((i) => i.item_id === ENDOWMENT_ITEM_ID);
    if (!endowment) return refuse("the cited classification holds no endowment statement");
    const place = custody.value as unknown as PcPhysicalLocusCustody;
    return this.#publish(
      { group_id, intent_id, cause, basis, secrecy },
      "epistemic_setup_acquisition",
      setupAcquisitionKey(pc_id),
      {
        campaign_id: this.store.head().campaign_id,
        world_id: place.stationary_locus.world.entity_id,
        pc_id,
        reserved_id,
        link_hash,
        item_id: ENDOWMENT_ITEM_ID,
        statement: endowment.text,
        classification: "ORIGIN_MEMORY",
        referee: { fact_key: referee.key, version: referee.version },
        candidate_digest: candidateDigest(candidate),
        custody: {
          group_id: receipt.group_id,
          revision: receipt.revision,
          group_sha256: receipt.group_sha256,
        },
      },
      [custodyKey, contractKey, referee.key],
      EPISTEMIC_SETUP_RULE,
    );
  }

  /** The committed acquisition of one character, with its commit: what every E-O2 step derives from. */
  #setupAcquisition(pcId: string) {
    const fact = this.store.getFact(setupAcquisitionKey(pcId));
    const commit = fact && storeGroupLookup(this.store)(fact.provenance.group_id);
    return fact && commit
      ? { fact, commit, record: fact.value as unknown as SetupAcquisition }
      : undefined;
  }

  /** An exact retry of a completed setup step: the original receipt, however far the campaign has moved since. */
  #setupReplay(
    key: string,
    intentId: string,
    same: (value: unknown) => boolean,
  ): Result<CommitOutcome, CanonicalCommitCode> | undefined {
    const fact = this.store.getFact(key);
    const receipt =
      fact?.provenance.intent_id === intentId ? this.store.lookupReceipt(intentId) : null;
    if (!fact || !receipt) return undefined;
    return same(fact.value)
      ? ok({ receipt, replayed: true })
      : fail("INTENT_CONFLICT", "this setup step already holds a different record");
  }

  /**
   * E-O2 T5: why the linked place cannot correspond at the current head, or null when it can. The two ids come from the author's
   * link; everything else is read from committed facts.
   */
  setupPlaceAbsence(input: {
    pc_id: string;
    locus_id: string;
    additional_locality_id: string;
  }): Result<SetupAbsenceReason | null, CanonicalCommitCode> {
    const acquired = this.#setupAcquisition(input.pc_id);
    const standing = stationaryLocusOf(this.store.getFact(worldPcLocusCustodyKey(input.pc_id)));
    if (!acquired || standing === undefined)
      return fail("PREREQUISITE_MISSING", "no setup acquisition and custody are held");
    return ok(
      setupAbsenceReason({
        campaign_id: acquired.record.campaign_id,
        world_id: acquired.record.world_id,
        locus_id: input.locus_id,
        additional_locality_id: input.additional_locality_id,
        standing_locus: standing,
        groupOf: storeGroupLookup(this.store),
      }),
    );
  }

  /** E-O2 T4: records, once and sealed, that the authored statement and the independently established place correspond. */
  recordSetupPlaceCorrespondence(
    input: Publication & { pc_id: string; locus_id: string; additional_locality_id: string },
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const { pc_id, locus_id, additional_locality_id } = input;
    const refuse = (message: string) =>
      Promise.resolve(fail("PREREQUISITE_MISSING" as const, message));
    const acquired = this.#setupAcquisition(pc_id);
    if (!acquired) return refuse("no setup acquisition of this character is held");
    const { campaign_id, world_id, link_hash } = acquired.record;
    const key = setupPlaceCorrespondenceKey(world_id, pc_id);
    const done = this.#setupReplay(key, input.intent_id, (value) => {
      const held = value as SetupPlaceCorrespondence;
      return held.locus_id === locus_id && held.additional_locality_id === additional_locality_id;
    });
    if (done) return Promise.resolve(done);
    const groupOf = storeGroupLookup(this.store);
    const locus = groupOf(additionalLocalityGroupId(additional_locality_id, "locus"));
    const source = groupOf(additionalLocalityGroupId(additional_locality_id, "source"));
    if (!locus || !source) return refuse("the linked place was not established by the author");
    return this.#publish(
      input,
      "world_setup_place_correspondence",
      key,
      {
        campaign_id,
        world_id,
        pc_id,
        locus_id,
        additional_locality_id,
        link_hash,
        acquisition: pinOf(acquired.commit),
        locus_commit: pinOf(locus),
        source_commit: pinOf(source),
      },
      [
        acquired.fact.key,
        worldLocusKey(world_id, locus_id),
        source.group.writes[0]!.key,
        worldPcLocusCustodyKey(pc_id),
      ],
    );
  }

  /** E-O2 T7: the one question of this setup cut, derived from committed facts. */
  setupPlaceQuestion(pcId: string): Result<SetupRecognitionQuestion, CanonicalCommitCode> {
    const acquired = this.#setupAcquisition(pcId);
    const contract = currentContract((k) => this.store.getFact(k), pcId);
    if (!acquired || !contract)
      return fail("PREREQUISITE_MISSING", "no setup acquisition and character contract are held");
    const held = this.store.getFact(setupPlaceCorrespondenceKey(acquired.record.world_id, pcId));
    return ok(setupRecognitionQuestion(acquired, contract, held !== undefined));
  }

  /**
   * E-O2 T8: records the game master's one final ruling. The caller passes only what is outside the journal: the link's two ids,
   * the answering host and its answer. Admission judges the whole group again.
   */
  recordSetupPlaceRecognition(input: {
    pc_id: string;
    locus_id: string;
    additional_locality_id: string;
    host: SetupRecognitionRecord["host"];
    answer: SetupRecognitionAnswer;
    basis: string;
    secrecy: string;
  }): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const { pc_id, locus_id, additional_locality_id, host, answer, basis, secrecy } = input;
    const refuse = (message: string) =>
      Promise.resolve(fail("PREREQUISITE_MISSING" as const, message));
    const acquired = this.#setupAcquisition(pc_id);
    if (!acquired) return refuse("no setup acquisition of this character is held");
    const { campaign_id, world_id } = acquired.record;
    const taskId = setupRecognitionTaskId(campaign_id, pc_id, acquired.fact.provenance.group_id);
    const key = refereeDecisionKey(taskId);
    const intentId = refereeDecisionIntentId(taskId);
    const corresponding = this.store.getFact(setupPlaceCorrespondenceKey(world_id, pc_id));
    const held = corresponding?.value as unknown as SetupPlaceCorrespondence | undefined;
    const same = (value: unknown) => {
      const r = value as SetupRecognitionRecord;
      const place = r.absence ?? held;
      return (
        canonicalEqual(
          [r.verdict, r.ground, r.cited, r.reason, r.host],
          [answer.verdict, answer.ground, answer.cited, answer.reason, host],
        ) &&
        place?.locus_id === locus_id &&
        place.additional_locality_id === additional_locality_id
      );
    };
    const done = this.#setupReplay(key, intentId, same);
    if (done) return Promise.resolve(done);
    if (
      held &&
      (held.locus_id !== locus_id || held.additional_locality_id !== additional_locality_id)
    )
      return refuse("the link does not name the corresponding place");
    const question = this.setupPlaceQuestion(pc_id);
    if (!question.ok) return Promise.resolve(question);
    let absence: SetupRecognitionRecord["absence"];
    if (!held) {
      const reason = this.setupPlaceAbsence({ pc_id, locus_id, additional_locality_id });
      if (!reason.ok) return Promise.resolve(reason);
      if (reason.value === null) return refuse("the correspondence has not been recorded");
      absence = { reason: reason.value, locus_id, additional_locality_id };
    }
    const record: SetupRecognitionRecord = {
      operation: "SETUP_PLACE_RECOGNITION",
      task_id: taskId,
      campaign_id,
      world_id,
      subject: { pc_id },
      authority: { ...REFEREE_AUTHORITY },
      host,
      input: { digest: question.value.digest, refs: question.value.refs },
      ...(corresponding
        ? {
            correspondence: pinOf(storeGroupLookup(this.store)(corresponding.provenance.group_id)!),
          }
        : { absence }),
      verdict: answer.verdict,
      ground: answer.ground,
      cited: answer.cited,
      reason: answer.reason,
    };
    return this.#publish(
      {
        group_id: refereeDecisionGroupId(taskId),
        intent_id: intentId,
        cause: refereeDecisionCause(taskId),
        basis,
        secrecy,
      },
      "referee_decision",
      key,
      record,
      [
        ...question.value.refs.map((r) => r.fact_key),
        ...(corresponding
          ? [corresponding.key]
          : absence!.reason === "PLACE_IS_CURRENT_LOCUS"
            ? [worldPcLocusCustodyKey(pc_id)]
            : []),
      ],
      SETUP_RECOGNITION_RULE,
    );
  }

  /** E-O2 T9: publishes the validated result of the recorded ruling and, only when recognised, the earned place. */
  recordSetupPlaceOutcome(
    input: Publication & { pc_id: string },
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const { pc_id } = input;
    const refuse = (message: string) =>
      Promise.resolve(fail("PREREQUISITE_MISSING" as const, message));
    const acquired = this.#setupAcquisition(pc_id);
    if (!acquired) return refuse("no setup acquisition of this character is held");
    const { campaign_id, world_id } = acquired.record;
    const acquisitionGroup = acquired.fact.provenance.group_id;
    const key = setupEarnedPlaceKey(pc_id);
    const done = this.#setupReplay(key, input.intent_id, () => true);
    if (done) return Promise.resolve(done);
    const recognitionKey = refereeDecisionKey(
      setupRecognitionTaskId(campaign_id, pc_id, acquisitionGroup),
    );
    const ruling = this.store.getFact(recognitionKey);
    if (!ruling) return refuse("no recognition ruling of this setup cut is held");
    const ruled = ruling.value as unknown as SetupRecognitionRecord;
    const groupOf = storeGroupLookup(this.store);
    const core = {
      campaign_id,
      world_id,
      pc_id,
      recognition_id: setupRecognitionId(campaign_id, pc_id, acquisitionGroup),
      recognition: pinOf(groupOf(ruling.provenance.group_id)!),
      acquisition: pinOf(acquired.commit),
    };
    const correspondenceKey = setupPlaceCorrespondenceKey(world_id, pc_id);
    const corresponding = this.store.getFact(correspondenceKey);
    const held = corresponding?.value as unknown as SetupPlaceCorrespondence | undefined;
    if (ruled.verdict === "RECOGNIZED" && !held)
      return refuse("a recognised result rests on a recorded correspondence");
    return this.#publish(
      input,
      "epistemic_setup_earned_place",
      key,
      ruled.verdict === "RECOGNIZED"
        ? {
            ...core,
            outcome: "RECOGNIZED",
            correspondence: ruled.correspondence,
            locus_id: held!.locus_id,
            earned_place_id: setupEarnedPlaceId({
              campaign_id,
              pc_id,
              world_id,
              locus_id: held!.locus_id,
            }),
          }
        : { ...core, outcome: "WITHHELD" },
      [
        recognitionKey,
        acquired.fact.key,
        ...(ruled.verdict === "RECOGNIZED" ? [correspondenceKey] : []),
      ],
      EPISTEMIC_SETUP_RULE,
    );
  }

  /**
   * World-State physical custody (GM-led first play): publishes the SUPPORTED current viewing circumstance of the active PC from ONE
   * retained \`GM_SCENE_RESOLUTION\` ruling. The caller names the character and the ruling, never a circumstance, verdict or time: the
   * value is derived from the ruling and re-validated against the facts it cited. Sparse and create-only: a negative or unresolved
   * ruling publishes nothing.
   */
  establishPcCurrentViewing(input: {
    group_id: string;
    intent_id: string;
    cause: string;
    basis: string;
    secrecy: string;
    pc_id: string;
    ruling_task_id: string;
  }): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const { group_id, intent_id, cause, basis, secrecy, pc_id, ruling_task_id } = input;
    const derived = derivePcCurrentViewing(this.store, { pc_id, ruling_task_id });
    if (!derived.ok) return Promise.resolve(fail("PREREQUISITE_MISSING", derived.error.message));
    const arrival = derived.value.basis.pinned_versions.arrival;
    return this.#publish(
      { group_id, intent_id, cause, basis, secrecy },
      "world_pc_current_viewing",
      worldPcCurrentViewingKey(pc_id, derived.value.viewing_id),
      derived.value,
      [
        pcExistenceContractKey(pc_id),
        PLAYER_CHARACTER_BINDING_KEY,
        worldPcLocusCustodyKey(pc_id),
        derived.value.ruling.fact_key,
        ...(arrival ? [arrival.fact_key] : []),
      ],
      currentViewingRule(derived.value),
    );
  }

  /**
   * I-002 (the current lawful PC-state owner): the player's voluntary-movement COMMITMENT-OF-RECORD for the active PC (frozen
   * Post-Handover contract §4, §8, §14). It states willingness only: one relocation of the continuing PC to one already-established
   * lawful locus of its own world, authored under role.player + permission.player_choice.commit. It is not a world result, not a
   * Logistics commitment and not arrival, and it invents no route, duration, cost or success. Everything else is read from committed
   * state (the pins are mechanical); admission fails it closed unless the very PC is the active handed-over PC, its stationary
   * custody is the one authority and the destination is an established distinct locus. One slot per PC: a second journey conflicts.
   */
  commitPcVoluntaryMovement(
    input: CommitPcVoluntaryMovementInput,
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const { group_id, intent_id, cause, basis, secrecy, ...named } = input;
    const target = PcMovementCommitInputSchema.safeParse(named);
    if (!target.success) return Promise.resolve(inputInvalid("movement commitment", target.error));
    const derived = derivePcMovementCommitment(target.data, this.store);
    if (!derived.ok) {
      return Promise.resolve(fail("PREREQUISITE_MISSING", derived.error.message));
    }
    const commitment = PcMovementCommitmentSchema.safeParse(derived.value);
    if (!commitment.success) return Promise.resolve(inputInvalid("commitment", commitment.error));
    const d = commitment.data.intent.destination;
    const evidence = commitment.data.basis.corridor_interval;
    return this.#publish(
      { group_id, intent_id, cause, basis, secrecy },
      "pc_movement_commitment",
      pcMovementCommitmentKey(target.data.pc_id),
      commitment.data,
      [
        pcExistenceContractKey(target.data.pc_id),
        PLAYER_CHARACTER_BINDING_KEY,
        worldPcLocusCustodyKey(target.data.pc_id),
        d.world.fact_key,
        d.locus.fact_key,
        ...(evidence ? [evidence.corridor.fact_key, evidence.interval.fact_key] : []),
      ],
      // an original first-activation custody's commitment cites its own governing rule; a handover's is the predecessor's, unchanged
      commitment.data.basis.custody_basis === ORIGINAL_ACTIVATION
        ? PC_MOVEMENT_ORIGINAL_RULE
        : undefined,
    );
  }

  /**
   * The PC-OWNED Movement Service Request (WS-010 §3.1; frozen Post-Handover contract §10): exactly the existing envelope, derived
   * mechanically from the PC's committed commitment-of-record and held in the PC-state owner's own key space. It is rejected unless
   * the commitment-of-record is committed and still holds; Logistics and World-State create no willingness. Naming the PC as the moved
   * subject is a REFERENCE to its physical custody record: no fallback entity is created and no ownership of the locus moves.
   */
  establishPcMovementRequest(
    input: EstablishPcMovementRequestInput,
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const { group_id, intent_id, cause, basis, secrecy, ...named } = input;
    const target = PcMovementRequestTargetSchema.safeParse(named);
    if (!target.success) return Promise.resolve(inputInvalid("movement request", target.error));
    const commitmentFact = this.store.getFact(pcMovementCommitmentKey(target.data.pc_id));
    const commitment = commitmentFact
      ? PcMovementCommitmentSchema.safeParse(commitmentFact.value)
      : undefined;
    if (!commitmentFact || !commitment?.success) {
      return Promise.resolve(
        fail(
          "PREREQUISITE_MISSING",
          "no player movement commitment-of-record is committed for this PC: a request is never created without willingness",
        ),
      );
    }
    const request = MovementServiceRequestSchema.safeParse(
      derivePcMovementRequest(commitment.data),
    );
    if (!request.success) return Promise.resolve(inputInvalid("request", request.error));
    return this.#publish(
      { group_id, intent_id, cause, basis, secrecy },
      "pc_movement_request",
      pcMovementRequestKey(target.data.pc_id),
      request.data,
      [
        pcMovementCommitmentKey(target.data.pc_id),
        request.data.subject.fact_key,
        request.data.destination.locus.fact_key,
      ],
      commitment.data.basis.custody_basis === ORIGINAL_ACTIVATION
        ? PC_MOVEMENT_ORIGINAL_RULE
        : undefined,
    );
  }

  // -- reads (typed, by identity) ---------------------------------------------------------------

  world(worldId: string): Typed<WorldProfile> | undefined {
    return this.#typed(worldProfileKey(worldId), WorldProfileSchema);
  }
  locus(worldId: string, locusId: string): Typed<WorldLocus> | undefined {
    return this.#typed(worldLocusKey(worldId, locusId), WorldLocusSchema);
  }
  /** The directed corridor from one locus to another, or undefined when none is established (the reverse is a different fact). */
  corridor(
    worldId: string,
    fromLocusId: string,
    toLocusId: string,
  ): Typed<WorldCorridor> | undefined {
    return this.#typed(worldCorridorKey(worldId, fromLocusId, toLocusId), WorldCorridorSchema);
  }
  /** The World-State Source Condition, net of every delivery World-State has committed, or undefined when none is established. */
  sourceCondition(worldId: string, sourceKey: string): Typed<WorldSourceCondition> | undefined {
    return this.#typed(worldSourceConditionKey(worldId, sourceKey), WorldSourceConditionSchema);
  }
  playerCharacter(pcId: string): Typed<ExistenceContract> | undefined {
    return this.#typed(pcExistenceContractKey(pcId), ExistenceContractSchema);
  }
  /** The actor's one authoritative current coupling to a world locus, or undefined when none is established. */
  existingActorCoupling(actorId: string): Typed<ExistingActorCoupling> | undefined {
    return this.#typed(worldActorCouplingKey(actorId), ExistingActorCouplingSchema);
  }
  /**
   * The active PC's one stationary physical-locus custody record, or undefined when none is established. This (while stationary)
   * is the only current-locus answer by PC identity: it never falls back to the Role Registry binding's referent or to the
   * consumed coupling, which are provenance and not current physical truth.
   */
  pcPhysicalLocusCustody(pcId: string): Typed<PcPhysicalLocusCustody> | undefined {
    return this.#typed(worldPcLocusCustodyKey(pcId), PcPhysicalLocusCustodySchema);
  }
  /** The PC's voluntary-movement commitment-of-record (willingness only, never a world result), or undefined when none. */
  pcMovementCommitment(pcId: string): Typed<PcMovementCommitment> | undefined {
    return this.#typed(pcMovementCommitmentKey(pcId), PcMovementCommitmentSchema);
  }
  /** The PC-owned Movement Service Request, or undefined when none is established. */
  pcMovementRequest(pcId: string): Typed<MovementServiceRequest> | undefined {
    return this.#typed(pcMovementRequestKey(pcId), MovementServiceRequestSchema);
  }
  /**
   * Where is the active PC now? ONE authority at every durable cut, by PC identity (frozen Post-Handover contract §9): the
   * stationary World-State custody record, or Logistics while an active transfer owns the in-transfer locus, or the destination
   * World-State committed (ECT-01). It never reads the Role Registry binding's referent or the consumed actor coupling. Undefined
   * when the PC has no physical-locus custody record.
   */
  pcCurrentLocus(pcId: string): ResolvedEntityLocus | undefined {
    const custody = this.pcPhysicalLocusCustody(pcId);
    return custody
      ? resolveEntityLocus(this.store, custody.value.stationary_locus.world.entity_id, pcId)
      : undefined;
  }
  /**
   * The PC's Standing Instruction ledger (its head and the sequence-1 version it points at), or undefined when none is committed.
   * An internal exact-key, source-qualified read for the binding validators and the legacy receipt reconciliation: it is no GM
   * reader and no player or NPK disclosure, and nothing here reads an instruction (the carrier holds none).
   */
  standingInstructionLedger(pcId: string):
    | {
        readonly head: Typed<PcStandingLedgerHead>;
        readonly version: Typed<PcStandingLedgerVersion>;
      }
    | undefined {
    const head = this.#typed(pcStandingLedgerHeadKey(pcId), PcStandingLedgerHeadSchema);
    const version = this.#typed(
      pcStandingLedgerVersionKey(pcId, PC_LEDGER_FIRST_SEQUENCE),
      PcStandingLedgerVersionSchema,
    );
    return head && version ? { head, version } : undefined;
  }
  /** The operative binding, or undefined for the NULL state (no active PC). */
  binding(): Typed<PlayerCharacterBinding> | undefined {
    return this.#typed(PLAYER_CHARACTER_BINDING_KEY, PlayerCharacterBindingSchema);
  }

  /** The committed facts as a walkable cut: the store's own canonical state where it exposes one, else a single listing. */
  #walkableFacts(): WalkableLedgerFacts {
    const state = this.store.canonicalState?.();
    return state ? state.facts : new Map(this.store.listFacts().map((f) => [f.key, f]));
  }

  /** Point lookups by exact key (the L-2 derivation reads one binding; it never walks). */
  #pointFacts(): LedgerFacts {
    return {
      get: (key) => this.store.getFact(key),
      has: (key) => this.store.getFact(key) !== undefined,
    };
  }

  /** Commits one derived ledger plan as ONE atomic `pc_existence` group; the identity, value and pins are all derived. */
  #commitLedger(plan: LedgerPlan): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    return this.store.commit(this.#ledgerGroup(plan));
  }

  /**
   * The ledger a PC already holds, recovered by identity: the durable receipt of the very group this plan derives. It is the same
   * single head, so it is returned as a replay; a PC that holds a DIFFERENT ledger is a conflict, never a silent success. Nothing is
   * committed, so a retry after the binding has already committed neither duplicates nor disturbs anything.
   */
  #reconcileLedger(plan: LedgerPlan): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const receipt = this.store.lookupReceipt(plan.publication.intent_id);
    return Promise.resolve(
      receipt && receipt.group_sha256 === groupSha256(this.#ledgerGroup(plan))
        ? ok({ receipt, replayed: true })
        : fail(
            "VERSION_CONFLICT",
            "this PC already holds a different Standing Instruction ledger than the one its committed source facts derive",
            { pc_id: plan.version.pc_id },
          ),
    );
  }

  #ledgerGroup(plan: LedgerPlan): CommitGroup {
    const pcId = plan.version.pc_id;
    const pins = plan.pinned.map((key) => ({ key, fact: this.store.getFact(key) }));
    return {
      campaign_id: this.store.head().campaign_id,
      group_id: plan.publication.group_id,
      intent_id: plan.publication.intent_id,
      owner: OWNER_PC_EXISTENCE,
      facet: FACET_PC_STANDING_INSTRUCTION_LEDGER,
      cause: plan.publication.cause,
      rule: PC_LEDGER_RULE,
      authority: { ...CANON_WRITE_AUTHORITY },
      // each foreign fact is read at its exact version and its group depended on; a fact that must STILL be absent is read at 0
      reads: [
        ...pins.map((p) => ({ key: p.key, version: p.fact?.version ?? 0 })),
        ...plan.absent.map((key) => ({ key, version: 0 })),
      ],
      depends_on: [...new Set(pins.flatMap((p) => (p.fact ? [p.fact.provenance.group_id] : [])))],
      writes: [
        {
          key: pcStandingLedgerHeadKey(pcId),
          owner: OWNER_PC_EXISTENCE,
          facet: FACET_PC_STANDING_INSTRUCTION_LEDGER,
          value: plan.head as unknown as CommitGroup["writes"][number]["value"],
          unit: null,
          basis: PC_LEDGER_BASIS,
          secrecy: PC_LEDGER_SECRECY,
          expected_version: 0,
        },
        {
          key: pcStandingLedgerVersionKey(pcId, PC_LEDGER_FIRST_SEQUENCE),
          owner: OWNER_PC_EXISTENCE,
          facet: FACET_PC_STANDING_INSTRUCTION_LEDGER,
          value: plan.version as unknown as CommitGroup["writes"][number]["value"],
          unit: null,
          basis: PC_LEDGER_BASIS,
          secrecy: PC_LEDGER_SECRECY,
          expected_version: 0,
        },
      ],
    };
  }

  #typed<T>(key: string, schema: ValueSchema<T>): Typed<T> | undefined {
    const fact = this.store.getFact(key);
    return fact ? { fact, value: schema.parse(fact.value) } : undefined;
  }

  async #publish(
    input: Publication,
    kindId: FactKindId,
    key: string,
    value: unknown,
    prerequisiteKeys: readonly string[],
    governingRule?: SourceRef,
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const kind = factKind(kindId);
    return this.#publishGroup(
      input,
      kind.owner,
      kind.facet,
      governingRule ?? kind.rule,
      [{ kindId, key, value }],
      prerequisiteKeys,
    );
  }

  /** The one group-building path: every write is create-only and shares the publication's basis and secrecy. */
  async #publishGroup(
    input: Publication,
    owner: FactKind["owner"],
    facet: FactKind["facet"],
    rule: SourceRef,
    writes: readonly {
      readonly kindId: FactKindId;
      readonly key: string;
      readonly value: unknown;
    }[],
    prerequisiteKeys: readonly string[],
  ): Promise<Result<CommitOutcome, CanonicalCommitCode>> {
    const publication = PublicationSchema.safeParse({
      group_id: input.group_id,
      intent_id: input.intent_id,
      cause: input.cause,
      basis: input.basis,
      secrecy: input.secrecy,
    });
    if (!publication.success) return inputInvalid("publication", publication.error);
    const p = publication.data;
    // Foreign facts are pinned, not copied: read at the current version, depend on the committing
    // group. A missing prerequisite is pinned at version 0 with no dependency, and admission then
    // rejects the group as PREREQUISITE_MISSING (this service never creates it).
    const reads = prerequisiteKeys.map((k) => ({
      key: k,
      version: this.store.getFact(k)?.version ?? 0,
    }));
    const depends_on = prerequisiteKeys.flatMap((k) => {
      const f = this.store.getFact(k);
      return f ? [f.provenance.group_id] : [];
    });
    const group: CommitGroup = {
      campaign_id: this.store.head().campaign_id,
      group_id: p.group_id,
      intent_id: p.intent_id,
      owner,
      facet,
      cause: p.cause,
      rule,
      authority: { ...CANON_WRITE_AUTHORITY },
      reads,
      depends_on: [...new Set(depends_on)],
      writes: writes.map((w) => {
        const kind = factKind(w.kindId);
        return {
          key: w.key,
          owner: kind.owner,
          facet: kind.facet,
          value: w.value as CommitGroup["writes"][number]["value"],
          unit: null,
          basis: p.basis,
          secrecy: p.secrecy,
          expected_version: 0,
        };
      }),
    };
    return this.store.commit(group);
  }
}

/** Canonical (world/PC/binding) integrity, the IM-02 kernel's temporal integrity, then IM-04 Population, IM-05 Production, IM-06 Economy, World-State entity-transition, IM-05 Logistics, IM-07 Named-Actor capability, IM-07 PC capability profile, IM-10 Epistemic Access, IM-09 KTI, IM-06 GIP Institution Identity, IM-06 Diplomacy External Recognition IM-12 Causal Draw provenance and IM-12 Culture adjudication provenance integrity. */
function verifyAll(
  store: FileCampaignStore,
  extension: StageOwnerExtension | undefined,
  workshopCampaign?: string,
): readonly IntegrityViolation[] {
  const workshopOptions = workshopCampaign !== undefined ? { workshopCampaign } : {};
  return [
    ...verifyCanonicalIntegrity(store, {
      ...workshopOptions,
      isExtensionFact: (f) => extension?.owners.get(f.owner)?.has(f.facet) === true,
    }),
    ...verifyTemporalIntegrity(store),
    ...verifyPopulationIntegrity(store),
    ...verifyProductionIntegrity(store),
    ...verifySourceDrawdownIntegrity(store),
    ...verifyEconomyIntegrity(store),
    ...verifyFreightIntegrity(store),
    ...verifyEntityTransitionIntegrity(store),
    ...verifyExistingActorCouplingIntegrity(store),
    ...verifyActorPresenceIntegrity(store),
    ...verifyMsIntegrity(store),
    ...verifyAuditoryPremisesIntegrity(store),
    ...verifyPcPhysicalLocusCustodyIntegrity(store),
    ...verifySceneIntegrity(store),
    ...verifyPcMovementIntegrity(store),
    ...verifyPcCollectionIntegrity(store),
    ...verifyLogisticsIntegrity(store),
    ...verifyNamedActorIntegrity(store),
    ...verifyPcCapabilityIntegrity(store),
    ...verifyEpistemicIntegrity(store, workshopOptions),
    ...verifyKtiIntegrity(store),
    ...verifyCultureIntegrity(store),
    ...verifyGipIntegrity(store),
    ...verifyDiplomacyIntegrity(store),
    ...verifyCausalDrawIntegrity(store),
    ...verifyCultureAdjudicationIntegrity(store),
    ...verifyRefereeIntegrity(store),
  ];
}

function inputInvalid(what: string, error: SchemaIssues) {
  return fail("INPUT_INVALID", `${what} failed validation`, {
    issues: error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`),
  });
}
