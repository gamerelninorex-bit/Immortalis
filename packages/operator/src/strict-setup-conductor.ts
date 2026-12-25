import { mkdirSync } from "node:fs";
import {
  INITIAL_LOCALITY_PARSER_V2,
  InitialSetupInputSchema,
  PLAYER_CHARACTER_BINDING_KEY,
  pcExistenceContractKey,
  type InitialSetupInput,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  canonicalEqual,
  inspectMsFenceView,
  nodeFs,
  relayMethod,
  setupIdOf,
  setupMessageHash,
  type FsOps,
  type InitialSetupPolicy,
} from "@immortalis/engine";
import {
  captureStartingChronology,
  relayCaptureContext,
  ChronologyCaptureStore,
  UnavailableEvidenceVerifier,
  type CaptureRequestV2,
  type EvidenceVerifier,
} from "./chronology-capture.ts";
import {
  authorClaim,
  relayPairMatches,
  relayRequestBinding,
  verifySourceProof,
} from "./relay-evidence.ts";
import type { PrivateRunner } from "./initial-runner.ts";
import {
  authorizeOperatorDisposition,
  InitialSetupService,
  type IntakeRequest,
} from "./initial-setup.ts";
import {
  establishAdditionalLocality,
  type AdditionalLocalityResult,
} from "./additional-locality.ts";
import {
  establishIntervalCorridor,
  intervalCorridorUnavailable,
  type IntervalCorridorResult,
} from "./corridor-interval.ts";
import { establishLocality } from "./locality.ts";
import { verifyLocalOperator } from "./local-operator.ts";
import type { MsActorRunner } from "./ms-actor-runner.ts";
import { MsInitialActorService } from "./ms-initial-actor.ts";
import { readKeep } from "./original-pc-keep.ts";
import { establishCharacterLocus } from "./original-pc-locus.ts";
import { authorCharacter, judgeStatement, type CharacterDraft } from "./original-pc.ts";
import { defaultOperatorDir, LocalOperatorSession } from "./session.ts";
import { recordSetupAcquisition } from "./setup-acquisition.ts";
import {
  readSetupAuthorLinkPins,
  retainSetupAuthorLink,
  type SetupAuthorLink,
  type SetupAuthorLinkReceipt,
  type SetupAuthorLinkPins,
} from "./setup-author-link.ts";
import {
  readSetupChain,
  recordSetupRecognition,
  type SetupRecognitionReport,
} from "./setup-recognition.ts";
import {
  continuityProved,
  UnavailableSetupContinuity,
  type SetupContinuityPort,
  type SetupSendGate,
} from "./strict-setup-continuity.ts";
import {
  StrictSetupSelectionStore,
  strictSetupHostTupleHash,
  type StrictSetupSelection,
} from "./strict-setup-selection.ts";
import type { OperatorTerminal } from "./terminal.ts";

export const STRICT_SETUP_NOT_READY =
  "I cannot establish this campaign's starting circumstances reliably yet. No play has begun.";
const TERMINAL_OPENING = "This campaign cannot complete its opening. We cannot start play in it.";

type StrictSetupStatus = "UNAVAILABLE" | "PARKED_UNKNOWN" | "REFUSED" | "TERMINAL" | "B2";
export type StrictSetupResult =
  | { readonly status: StrictSetupStatus; readonly message?: string }
  | { readonly status: "AUTHOR_LINK_RETAINED"; readonly receipt: SetupAuthorLinkReceipt };

type TrustedReview = NonNullable<OperatorTerminal["review"]>;

/** Trusted evidence and review custody supplied by startup, with no serialized tool or player ingress. */
export interface StrictSetupRequest {
  readonly campaignId: string;
  readonly campaignDir: string;
  readonly locality: { readonly setupFile: string; readonly review: TrustedReview };
  readonly character: {
    readonly worldId: string;
    readonly locusId: string;
    readonly pcId: string;
    readonly draft?: CharacterDraft;
    readonly review: TrustedReview;
  };
  readonly original: Omit<IntakeRequest, "chronology"> & { readonly chronology: CaptureRequestV2 };
}

export interface StrictSetupEnrollment {
  readonly verifier?: EvidenceVerifier;
  readonly runners?: { readonly private: PrivateRunner; readonly actor: MsActorRunner };
  readonly continuity?: SetupContinuityPort;
  readonly continuityTimeoutMs?: number;
  readonly selectionMacKey: Buffer;
  readonly chronologyMacKey: Buffer;
  readonly campaignFs?: FsOps;
  readonly selectionFs?: FsOps;
  readonly reclaimStaleLock?: boolean;
}

type OpeningStage = "PLACE" | "LOCUS";

/** Accepted entry evidence and current authority supplied by the trusted internal review adapter. */
export interface StrictOpeningReview {
  readonly client: string;
  readonly oauthGrant: string;
  readonly source: {
    readonly author: InitialSetupInput["author"];
    readonly campaignId: string;
    readonly pcId: string;
    readonly worldId: string;
    readonly locusId: string;
    readonly presence: string;
  };
  readonly review: TrustedReview;
}

/** Resolve the original acceptance under the current client and grant. This adapter cannot ask for review. */
export type ResolveStrictOpeningReview = (
  stage: OpeningStage,
) => Promise<StrictOpeningReview | null>;

export type StrictOpeningResult =
  | { readonly status: "UNAVAILABLE" | "PARKED_UNKNOWN" | "REFUSED"; readonly message?: string }
  | { readonly status: "REVIEW_BLOCKED" }
  | {
      readonly status: "LOCUS_ESTABLISHED";
      /** For the trusted caller only; absent where no statement was kept. */
      readonly recognition?: SetupRecognitionReport | { readonly chance: "LOST" };
    }
  /** The opening is not finished and no play may start. Running it again is the retry. */
  | {
      readonly status: "RECOGNITION_INCOMPLETE";
      readonly task_id?: string;
      readonly reasons?: readonly string[];
    };

interface StrictContext {
  readonly request: StrictSetupRequest;
  readonly verifier: EvidenceVerifier;
  readonly runners: NonNullable<StrictSetupEnrollment["runners"]>;
  readonly policy: InitialSetupPolicy;
  readonly record: StrictSetupSelection;
  readonly selections: StrictSetupSelectionStore;
}

const outcome = <T extends StrictSetupStatus>(status: T): { status: T; message?: string } =>
  status === "B2"
    ? { status }
    : { status, message: status === "TERMINAL" ? TERMINAL_OPENING : STRICT_SETUP_NOT_READY };

/** Existing owners ask only the trusted review adapter. A missing review declines without a typed fallback. */
const reviewTerminal = (review: TrustedReview): OperatorTerminal => ({
  review,
  say() {},
  ask: async () => null,
  close() {},
});

/** Once placement is committed the owner only verifies it, so no review is resolved and any request for one is declined. */
const PLACED = { terminal: reviewTerminal(async () => null), blocked: () => false };

function originalSourceMatches(req: StrictSetupRequest["original"]): boolean {
  const {
    author,
    chronology: { source },
  } = req;
  return (
    author.grade === "ORIGINAL_MESSAGE_VERIFIED" &&
    req.chronology.grade === author.grade &&
    author.original_message_hash === setupMessageHash(req.message) &&
    author.client === req.client &&
    author.oauth_grant === req.oauth_grant &&
    source.client === author.client &&
    source.oauth_grant === author.oauth_grant &&
    source.request_ref === author.request_ref &&
    source.original_message_hash === author.original_message_hash
  );
}

/** Dormant coordinator. The package and existing owner receipts are its only durable progress. */
export class StrictSetupConductor {
  readonly #enrollment: StrictSetupEnrollment;

  constructor(enrollment: StrictSetupEnrollment) {
    this.#enrollment = enrollment;
  }

  async start(
    request: StrictSetupRequest,
    authorLink?: SetupAuthorLink,
  ): Promise<StrictSetupResult> {
    try {
      const ctx = this.#context(request);
      if (!ctx) return outcome("UNAVAILABLE");
      const selection = await ctx.selections.read(ctx.record);
      if (selection.state === "VALID") return await this.#resume(ctx, authorLink);
      if (selection.state !== "MISSING") return outcome("REFUSED");
      if (!(await this.#verifyRelay(ctx))) return outcome("UNAVAILABLE");
      if (!(await this.#prove(ctx.record, { phase: "START" }))) return outcome("UNAVAILABLE");

      const selected = await ctx.selections.create(ctx.record);
      if (selected !== "CREATED")
        return outcome(selected === "REFUSED" ? "REFUSED" : "PARKED_UNKNOWN");

      mkdirSync(request.campaignDir, { recursive: true, mode: 0o700 });
      if (!verifyLocalOperator(request.campaignDir, "campaign").ok)
        return outcome("PARKED_UNKNOWN");
      const created = await CanonicalCampaign.create(request.campaignDir, {
        campaignId: request.campaignId,
        msActorBinding: ctx.runners.actor.binding,
        ...(this.#enrollment.campaignFs ? { fs: this.#enrollment.campaignFs } : {}),
      });
      if (!created.ok) return outcome("PARKED_UNKNOWN");
      await created.value.close();
      return await this.#resume(ctx, authorLink);
    } catch {
      return outcome("PARKED_UNKNOWN");
    }
  }

  async resume(
    request: StrictSetupRequest,
    authorLink?: SetupAuthorLink,
  ): Promise<StrictSetupResult> {
    try {
      const ctx = this.#context(request);
      return ctx ? await this.#resume(ctx, authorLink) : outcome("UNAVAILABLE");
    } catch {
      return outcome("PARKED_UNKNOWN");
    }
  }

  /** Operator-authored destination between strict B2 and PLACE. */
  async establishDestination(
    request: StrictSetupRequest,
    localityFile: string,
    terminal: OperatorTerminal,
  ): Promise<AdditionalLocalityResult> {
    const ctx = this.#context(request);
    if (!ctx || !originalSourceMatches(request.original) || !(await this.#verifyRelay(ctx)))
      return { status: "SESSION_UNAVAILABLE", message: "no such action is available", details: [] };
    return establishAdditionalLocality(
      { campaignDir: request.campaignDir, campaignId: request.campaignId, localityFile, terminal },
      {
        selectionMacKey: this.#enrollment.selectionMacKey,
        openCampaign: () => this.#open(ctx),
        matchesInput: ({ store }) => {
          const input = inspectMsFenceView(store.canonicalState())?.input;
          return !!input && this.#matchesInput(ctx, store.getFact(input.fact_key)?.value);
        },
      },
    );
  }

  /** One authored corridor and interval after strict B2, before PLACE. */
  async establishCorridorWithInterval(
    request: StrictSetupRequest,
    corridorFile: string,
    terminal: OperatorTerminal,
  ): Promise<IntervalCorridorResult> {
    const ctx = this.#context(request);
    if (!ctx || !originalSourceMatches(request.original) || !(await this.#verifyRelay(ctx)))
      return intervalCorridorUnavailable();
    return establishIntervalCorridor({
      campaignDir: request.campaignDir,
      campaignId: request.campaignId,
      origin: request.character,
      corridorFile,
      terminal,
      selectionMacKey: this.#enrollment.selectionMacKey,
      openCampaign: (_dir, options) => this.#open(ctx, options?.audit),
      matchesInput: ({ store }) => {
        const input = inspectMsFenceView(store.canonicalState())?.input;
        return !!input && this.#matchesInput(ctx, store.getFact(input.fact_key)?.value);
      },
    });
  }

  /** Resume a verified B2 campaign at its first outstanding owner step. Never start or advance S2 here. */
  async completeOpening(
    request: StrictSetupRequest,
    resolveReview?: ResolveStrictOpeningReview,
  ): Promise<StrictOpeningResult> {
    try {
      const ctx = this.#context(request);
      if (!ctx) return outcome("UNAVAILABLE");
      const local = verifyLocalOperator(request.campaignDir, "campaign");
      if (
        (await ctx.selections.read(ctx.record)).state !== "VALID" ||
        !originalSourceMatches(request.original) ||
        !(await this.#verifyRelay(ctx)) ||
        !local.ok
      )
        return outcome("REFUSED");

      const opened = await this.#open(ctx);
      if (!opened.ok) return outcome("PARKED_UNKNOWN");
      const { character } = request;
      let boundPresence: string | undefined;
      let placed = false;
      try {
        const { store } = opened.value;
        const view = inspectMsFenceView(store.canonicalState());
        if (
          view?.campaign !== request.campaignId ||
          !view.released ||
          !view.input ||
          !this.#matchesInput(ctx, store.getFact(view.input.fact_key)?.value)
        )
          return outcome("REFUSED");
        const binding = opened.value.binding()?.value;
        if (binding) {
          if (
            binding.active_pc.entity_id !== character.pcId ||
            binding.coupling.world.entity_id !== character.worldId ||
            binding.coupling.locus.entity_id !== character.locusId ||
            binding.transition.type !== "ACTIVATION"
          )
            return outcome("REFUSED");
          boundPresence = binding.transition.basis.statement;
          placed = opened.value.pcPhysicalLocusCustody(character.pcId) !== undefined;
        }
      } finally {
        await opened.value.close();
      }

      if (!placed && !resolveReview) return { status: "REVIEW_BLOCKED" };
      const { selectionMacKey, campaignFs, reclaimStaleLock } = this.#enrollment;
      const ownerParams = {
        campaignDir: request.campaignDir,
        campaignId: request.campaignId,
        pcId: character.pcId,
        strictSetupMacKey: selectionMacKey,
        ...(campaignFs ? { campaignFs } : {}),
        ...(reclaimStaleLock ? { reclaimStaleLock } : {}),
      };
      if (boundPresence === undefined) {
        const entry = await this.#openingReview(request, resolveReview!, "PLACE");
        if (!entry) return { status: "REVIEW_BLOCKED" };
        const placed = await authorCharacter({
          ...ownerParams,
          worldId: character.worldId,
          locusId: character.locusId,
          terminal: entry.terminal,
          chat: { stage: "PLACE", presence: entry.presence },
        });
        if (entry.blocked()) return { status: "REVIEW_BLOCKED" };
        if (placed.status !== "CHARACTER_BOUND")
          return outcome(
            placed.status === "CHARACTER_OUTCOME_UNKNOWN" ||
              placed.status === "CHARACTER_VERIFICATION_FAILED"
              ? "PARKED_UNKNOWN"
              : "REFUSED",
          );
        boundPresence = entry.presence;
      }

      const entry = placed
        ? PLACED
        : await this.#openingReview(request, resolveReview!, "LOCUS", boundPresence);
      if (!entry) return { status: "REVIEW_BLOCKED" };
      const locus = await establishCharacterLocus({ ...ownerParams, terminal: entry.terminal });
      if (entry.blocked()) return { status: "REVIEW_BLOCKED" };
      if (locus.status === "LOCUS_ESTABLISHED")
        return await this.#earnedPlace(ctx, ownerParams, local.value.uid);
      return outcome(
        locus.status === "CHARACTER_OUTCOME_UNKNOWN" || locus.status === "LOCUS_VERIFICATION_FAILED"
          ? "PARKED_UNKNOWN"
          : "REFUSED",
      );
    } catch {
      return outcome("PARKED_UNKNOWN");
    }
  }

  /**
   * P1: placement is committed, so the two built recorders run, the acquisition first and nothing between them. A committed
   * outcome is told from the records and neither is called. The journal is the only progress record.
   */
  async #earnedPlace(
    ctx: StrictContext,
    owner: Parameters<typeof recordSetupRecognition>[0],
    operatorUid: number,
  ): Promise<StrictOpeningResult> {
    const before = await this.#chain(ctx);
    if (!before) return outcome("PARKED_UNKNOWN");
    if (before.report) return { status: "LOCUS_ESTABLISHED", recognition: before.report };
    const acquisition = await recordSetupAcquisition(owner);
    const result =
      acquisition.status === "RECORDED" ? await recordSetupRecognition(owner) : acquisition;
    if (result.status === "NOT_APPLICABLE") return { status: "LOCUS_ESTABLISHED" };
    if (result.status === "UNKNOWN_OUTCOME") return outcome("PARKED_UNKNOWN");
    if (result.status === "REFEREE_PENDING")
      return { status: "RECOGNITION_INCOMPLETE", task_id: result.task_id };
    const after = await this.#chain(ctx);
    if (after?.report) return { status: "LOCUS_ESTABLISHED", recognition: after.report };
    if (result.status === "RECORDED") return outcome("PARKED_UNKNOWN");
    // a chance is reported lost only where a kept statement is shown: by the acquisition, or before it by the keep
    if (after?.closed && (after.acquired || (await this.#statementKept(owner, operatorUid))))
      return { status: "LOCUS_ESTABLISHED", recognition: { chance: "LOST" } };
    return { status: "RECOGNITION_INCOMPLETE", reasons: result.reasons };
  }

  /** One read of the committed records; undefined when the campaign cannot be opened. */
  async #chain(ctx: StrictContext) {
    const opened = await this.#open(ctx);
    if (!opened.ok) return undefined;
    try {
      return readSetupChain(opened.value, ctx.request.character.pcId);
    } finally {
      await opened.value.close();
    }
  }

  async #statementKept(
    { campaignDir, campaignId }: { campaignDir: string; campaignId: string },
    operatorUid: number,
  ) {
    const dir = defaultOperatorDir(campaignDir);
    const keep = await readKeep({ dir, campaignId, operatorUid });
    return keep.ok && keep.value?.endowment !== undefined;
  }

  async #openingReview(
    { original, campaignId, character }: StrictSetupRequest,
    resolveReview: ResolveStrictOpeningReview,
    stage: OpeningStage,
    boundPresence?: string,
  ) {
    const resolve = async () => {
      const accepted = await resolveReview(stage).catch(() => null);
      if (!accepted) return null;
      const { client, oauthGrant, source } = accepted;
      if (
        client !== original.client ||
        oauthGrant !== original.oauth_grant ||
        !canonicalEqual(source.author, original.author) ||
        source.campaignId !== campaignId ||
        source.pcId !== character.pcId ||
        source.worldId !== character.worldId ||
        source.locusId !== character.locusId ||
        (boundPresence !== undefined && boundPresence !== source.presence)
      )
        return null;
      return accepted;
    };
    const accepted = await resolve();
    if (!accepted) return null;
    const presence = accepted.source.presence;
    const judged = judgeStatement(presence);
    if (!judged.ok || judged.text !== presence) return null;

    let blocked = false;
    const verb = stage === "PLACE" ? "place-character" : "establish-character-locus";
    const terminal = reviewTerminal(async (reviewRequest) => {
      const current = await resolve();
      // The owner produces this canonical subject. Pass it and its evidence through unchanged.
      const subject = JSON.parse(reviewRequest.subject) as Record<string, unknown>;
      const evidence =
        current?.source.presence === presence &&
        reviewRequest.verb === verb &&
        subject.campaign_id === campaignId &&
        subject.pc_id === character.pcId &&
        subject.world_id === character.worldId &&
        subject.locus_id === character.locusId &&
        subject.statement === presence
          ? await current.review(reviewRequest).catch(() => null)
          : null;
      if (evidence?.verb === reviewRequest.verb && evidence.subject === reviewRequest.subject)
        return evidence;
      blocked = true;
      return null;
    });
    return { terminal, presence, blocked: () => blocked };
  }

  #context(request: StrictSetupRequest): StrictContext | undefined {
    const {
      runners,
      verifier = UnavailableEvidenceVerifier,
      selectionMacKey,
      selectionFs,
    } = this.#enrollment;
    if (
      !runners ||
      verifier === UnavailableEvidenceVerifier ||
      runners.private.parser !== INITIAL_LOCALITY_PARSER_V2
    )
      return undefined;
    const { client, oauth_grant, authenticated_setup_request_id } = request.original;
    const setupId = setupIdOf({
      campaign_id: request.campaignId,
      client,
      oauth_grant,
      authenticated_setup_request_id,
    });
    const tupleHash = strictSetupHostTupleHash(runners.actor.binding);
    if (strictSetupHostTupleHash(runners.private.pin) !== tupleHash) return undefined;
    const record = {
      format_version: 1,
      campaign_id: request.campaignId,
      setup_id: setupId,
      route: "MS",
      host_tuple_hash: tupleHash,
    } as const;
    return {
      request,
      verifier,
      runners,
      record,
      selections: new StrictSetupSelectionStore(request.campaignDir, selectionMacKey, selectionFs),
      policy: {
        syntheticEvidence: verifier.tier === "T1_DOUBLE" ? "REQUIRE" : "REJECT",
        msActorBinding: runners.actor.binding,
      },
    };
  }

  async #verifyRelay({ request, verifier }: StrictContext): Promise<boolean> {
    const { original, campaignId } = request;
    const { author, chronology } = original;
    if (!relayMethod(author.method_id) && !relayMethod(chronology.source.method_id)) return true;
    if (!originalSourceMatches(original) || !relayPairMatches(author, chronology.source))
      return false;
    const context = relayCaptureContext(
      relayRequestBinding(campaignId, "MS", original),
      chronology,
    );
    return (
      context !== undefined &&
      (await verifySourceProof(verifier, authorClaim(author, context.original_message_hash), {
        context,
        role: "INPUT_AUTHOR",
      })) &&
      (await verifySourceProof(
        verifier,
        { ...chronology.source, message_hash: context.original_message_hash },
        {
          context,
          role: "CHRONOLOGY_CAPTURE",
        },
      ))
    );
  }

  #prove(
    record: StrictSetupSelection,
    operation: Parameters<SetupContinuityPort["prove"]>[0]["operation"],
  ) {
    return continuityProved(
      this.#enrollment.continuity ?? UnavailableSetupContinuity,
      {
        campaignId: record.campaign_id,
        setupId: record.setup_id,
        hostTupleHash: record.host_tuple_hash,
        operation,
      },
      this.#enrollment.continuityTimeoutMs ?? 1_000,
    );
  }

  #open(ctx: StrictContext, audit?: boolean) {
    const { campaignFs, reclaimStaleLock } = this.#enrollment;
    return CanonicalCampaign.open(ctx.request.campaignDir, {
      msActorBinding: ctx.runners.actor.binding,
      ...(audit ? { audit } : {}),
      ...(campaignFs ? { fs: campaignFs } : {}),
      ...(reclaimStaleLock ? { reclaimStaleLock } : {}),
    });
  }

  async #resume(ctx: StrictContext, authorLink?: SetupAuthorLink): Promise<StrictSetupResult> {
    const { request, selections, record } = ctx;
    const selection = await selections.read(record);
    const entries = await (this.#enrollment.campaignFs ?? nodeFs).list(request.campaignDir);
    if (selection.state === "MISSING" && entries.length === 0) return outcome("PARKED_UNKNOWN");
    if (
      selection.state !== "VALID" ||
      !originalSourceMatches(request.original) ||
      !(await this.#verifyRelay(ctx))
    )
      return outcome("REFUSED");
    if (
      !entries.includes("manifest.json") ||
      !verifyLocalOperator(request.campaignDir, "campaign").ok
    )
      return outcome("PARKED_UNKNOWN");

    if (authorLink) {
      const linkResult = await this.#retainAuthorLink(ctx, authorLink);
      if (linkResult) return linkResult;
    }

    const opened = await this.#open(ctx);
    if (!opened.ok) return outcome("PARKED_UNKNOWN");
    try {
      const view = inspectMsFenceView(opened.value.store.canonicalState());
      if (!view || view.campaign !== request.campaignId) return outcome("REFUSED");
      if (view.input) return await this.#advance(ctx, opened.value);
    } finally {
      await opened.value.close();
    }

    const { worldId, locusId, pcId, draft, review } = request.character;
    const { selectionMacKey, selectionFs } = this.#enrollment;
    let offer: CharacterDraft | undefined = draft;
    let pins: SetupAuthorLinkPins | undefined;
    if (draft?.endowment !== undefined) {
      const statement = judgeStatement(draft.endowment);
      if (!statement.ok) return outcome("REFUSED");
      const receipt = await readSetupAuthorLinkPins({
        campaignDir: request.campaignDir,
        campaignId: request.campaignId,
        worldId,
        pcId,
        macKey: selectionMacKey,
        ...(selectionFs ? { fs: selectionFs } : {}),
      });
      if (!receipt.ok) return outcome("REFUSED");
      pins = receipt.value;
      offer = { ...draft, endowment: statement.text };
    }
    const campaign = {
      campaignDir: request.campaignDir,
      campaignId: request.campaignId,
      ...(this.#enrollment.campaignFs ? { campaignFs: this.#enrollment.campaignFs } : {}),
    };
    const locality = await establishLocality({
      ...campaign,
      setupFile: request.locality.setupFile,
      terminal: reviewTerminal(request.locality.review),
    });
    if (locality.status !== "LOCALITY_READY")
      return outcome(locality.status === "LOCALITY_OUTCOME_UNKNOWN" ? "PARKED_UNKNOWN" : "REFUSED");
    const character = await authorCharacter({
      ...campaign,
      worldId,
      locusId,
      pcId,
      terminal: reviewTerminal(review),
      chat: { stage: "KEEP", ...(offer ? { draft: offer } : {}) },
      strictSetupMacKey: selectionMacKey,
      ...(pins ? { endowmentPins: pins } : {}),
    });
    if (character.status !== "CHARACTER_RELEASED_UNBOUND")
      return outcome(
        character.status === "CHARACTER_OUTCOME_UNKNOWN" ? "PARKED_UNKNOWN" : "REFUSED",
      );

    const ready = await this.#open(ctx);
    if (!ready.ok) return outcome("PARKED_UNKNOWN");
    try {
      return await this.#advance(ctx, ready.value);
    } finally {
      await ready.value.close();
    }
  }

  async #retainAuthorLink(
    ctx: StrictContext,
    authorLink: SetupAuthorLink,
  ): Promise<StrictSetupResult | undefined> {
    const { request, record, selections, verifier } = ctx;
    const { author, chronology, message } = request.original;
    if (!relayMethod(author.method_id) && !relayMethod(chronology.source.method_id)) {
      // originalSourceMatches already checked the grade and exact message hash. Use Input's proof verifier.
      const verified = await Promise.resolve()
        .then(() => verifySourceProof(verifier, authorClaim(author, setupMessageHash(message))))
        .catch(() => false);
      if (!verified) return outcome("REFUSED");
    }

    const { campaignId, campaignDir, character } = request;
    const { selectionMacKey, selectionFs } = this.#enrollment;
    const opened = await LocalOperatorSession.open(
      { campaignDir, expectedCampaignId: campaignId },
      () => this.#open(ctx),
    );
    if (!opened.ok) return outcome("REFUSED");
    const session = opened.value;
    try {
      const { store } = session.campaign;
      const view = inspectMsFenceView(store.canonicalState());
      if (
        !view ||
        (await selections.read(record)).state !== "VALID" ||
        (view.input && !this.#matchesInput(ctx, store.getFact(view.input.fact_key)?.value))
      )
        return outcome("REFUSED");
      const result = await retainSetupAuthorLink(authorLink, {
        campaignDir,
        campaignId,
        worldId: character.worldId,
        pcId: character.pcId,
        setupId: record.setup_id,
        proofHash: author.proof_hash,
        macKey: selectionMacKey,
        cutClosed: !!view.input || !!store.getFact(PLAYER_CHARACTER_BINDING_KEY),
        ...(selectionFs ? { fs: selectionFs } : {}),
      });
      if (result.kind === "CREATED") return undefined;
      if (result.kind === "REPLAYED")
        return { status: "AUTHOR_LINK_RETAINED", receipt: result.receipt };
      if (result.kind === "UNKNOWN") session.markAmbiguous();
      return outcome(result.kind === "UNKNOWN" ? "PARKED_UNKNOWN" : "REFUSED");
    } finally {
      await session.close();
    }
  }

  async #advance(ctx: StrictContext, campaign: CanonicalCampaign): Promise<StrictSetupResult> {
    const { request, record, verifier, runners, policy } = ctx;
    const { store } = campaign;
    const view = inspectMsFenceView(store.canonicalState());
    if (!view || view.campaign !== request.campaignId) return outcome("REFUSED");
    let continuityDenied = false;
    const beforeSend: SetupSendGate = async (phase, taskId) => {
      const proved = await this.#prove(record, { phase, taskId });
      if (!proved) continuityDenied = true;
      return proved;
    };
    const refused = () => outcome(continuityDenied ? "PARKED_UNKNOWN" : "REFUSED");
    const setup = new InitialSetupService({
      route: "MS",
      campaignId: request.campaignId,
      store,
      runner: runners.private,
      verifier,
      policy,
      beforeSend,
    });
    const { original, character } = request;
    if (view.input) {
      if (!this.#matchesInput(ctx, store.getFact(view.input.fact_key)?.value))
        return outcome("REFUSED");
      if (view.released) return outcome("B2");
    } else {
      if (
        setup.position().sessions.size !== 0 ||
        !store.getFact(pcExistenceContractKey(character.pcId))
      )
        return outcome("REFUSED");
      const capture = await captureStartingChronology(
        {
          campaignId: request.campaignId,
          verifier,
          policy,
          relayRequest: relayRequestBinding(request.campaignId, "MS", original),
          store: new ChronologyCaptureStore({
            dir: defaultOperatorDir(request.campaignDir),
            macKey: this.#enrollment.chronologyMacKey,
          }),
        },
        original.chronology,
      );
      if (!capture.ok || !this.#sameCapture(capture.value, original.chronology))
        return outcome("REFUSED");
      const intake = await setup.intake({ ...original, chronology: capture.value });
      if (
        (intake.status !== "ADMITTED" && intake.status !== "REPEATED") ||
        intake.setup_id !== record.setup_id
      )
        return outcome("REFUSED");
    }

    const initial = await setup.advance(record.setup_id);
    if (
      initial.status === "SCOPE_RESERVED_UNRESOLVED" ||
      initial.status === "SCENE_RESERVED_UNRESOLVED"
    ) {
      await setup.parkUnknown(record.setup_id, authorizeOperatorDisposition());
      return outcome("PARKED_UNKNOWN");
    }
    if (initial.status === "TERMINAL")
      return outcome(initial.reason === "PARKED_UNKNOWN" ? "PARKED_UNKNOWN" : "TERMINAL");
    if (initial.status !== "COMPLETED") return refused();
    const actor = await new MsInitialActorService(
      store,
      runners.actor,
      policy,
      beforeSend,
    ).advance();
    if (actor.status === "NON_PRODUCING") return outcome("TERMINAL");
    if (actor.status === "COMPLETED" && inspectMsFenceView(store.canonicalState())?.released)
      return outcome("B2");
    return actor.status === "REFUSED" ? refused() : outcome("PARKED_UNKNOWN");
  }

  #matchesInput({ request: { original, character }, record }: StrictContext, value: unknown) {
    const parsed = InitialSetupInputSchema.safeParse(value);
    return (
      parsed.success &&
      parsed.data.setup_id === record.setup_id &&
      parsed.data.setup_message === original.message &&
      canonicalEqual(parsed.data.author, original.author) &&
      parsed.data.world_id === character.worldId &&
      parsed.data.locus_id === character.locusId &&
      parsed.data.pc?.fact_key === pcExistenceContractKey(character.pcId) &&
      parsed.data.chronology.format_version === 2 &&
      this.#sameCapture(parsed.data.chronology, original.chronology)
    );
  }

  #sameCapture(
    capture: {
      readonly document: {
        readonly statement: string;
        readonly time: { readonly unit: string; readonly value: number };
      };
      readonly source: CaptureRequestV2["source"];
      readonly capture_ref: string;
    },
    request: CaptureRequestV2,
  ): boolean {
    return (
      request.declares_one_si_second_per_unit === true &&
      capture.capture_ref === request.capture_ref &&
      canonicalEqual(capture.source, request.source) &&
      canonicalEqual(
        { statement: capture.document.statement, ...capture.document.time },
        request.authored,
      )
    );
  }
}
