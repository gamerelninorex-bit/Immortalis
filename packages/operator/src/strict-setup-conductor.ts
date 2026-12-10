import { mkdirSync } from "node:fs";
import {
  INITIAL_LOCALITY_PARSER_V2,
  InitialSetupInputSchema,
  pcExistenceContractKey,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  canonicalEqual,
  inspectMsFenceView,
  nodeFs,
  setupIdOf,
  setupMessageHash,
  type FsOps,
  type InitialSetupPolicy,
} from "@immortalis/engine";
import {
  captureStartingChronology,
  ChronologyCaptureStore,
  UnavailableEvidenceVerifier,
  type CaptureRequestV2,
  type EvidenceVerifier,
} from "./chronology-capture.ts";
import type { PrivateRunner } from "./initial-runner.ts";
import {
  authorizeOperatorDisposition,
  InitialSetupService,
  type IntakeRequest,
} from "./initial-setup.ts";
import { establishLocality } from "./locality.ts";
import { verifyLocalOperator } from "./local-operator.ts";
import type { MsActorRunner } from "./ms-actor-runner.ts";
import { MsInitialActorService } from "./ms-initial-actor.ts";
import { authorCharacter, type CharacterDraft } from "./original-pc.ts";
import { defaultOperatorDir } from "./session.ts";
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
  "I cannot establish this campaign's starting circumstances reliably yet. Your setting and character choices remain recorded; no play has begun.";
const TERMINAL_OPENING = "This campaign cannot complete its opening. We cannot start play in it.";

type StrictSetupStatus = "UNAVAILABLE" | "PARKED_UNKNOWN" | "REFUSED" | "TERMINAL" | "B2";
export interface StrictSetupResult {
  readonly status: StrictSetupStatus;
  readonly message?: string;
}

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

interface StrictContext {
  readonly request: StrictSetupRequest;
  readonly verifier: EvidenceVerifier;
  readonly runners: NonNullable<StrictSetupEnrollment["runners"]>;
  readonly policy: InitialSetupPolicy;
  readonly record: StrictSetupSelection;
  readonly selections: StrictSetupSelectionStore;
}

const outcome = (status: StrictSetupStatus): StrictSetupResult =>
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

/** Dormant coordinator for steps 1–9. The package and existing owner receipts are its only durable progress. */
export class StrictSetupConductor {
  readonly #enrollment: StrictSetupEnrollment;

  constructor(enrollment: StrictSetupEnrollment) {
    this.#enrollment = enrollment;
  }

  async start(request: StrictSetupRequest): Promise<StrictSetupResult> {
    try {
      const ctx = this.#context(request);
      if (!ctx) return outcome("UNAVAILABLE");
      const selection = await ctx.selections.read(ctx.record);
      if (selection.state === "VALID") return await this.#resume(ctx);
      if (selection.state !== "MISSING") return outcome("REFUSED");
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
      return await this.#resume(ctx);
    } catch {
      return outcome("PARKED_UNKNOWN");
    }
  }

  async resume(request: StrictSetupRequest): Promise<StrictSetupResult> {
    try {
      const ctx = this.#context(request);
      return ctx ? await this.#resume(ctx) : outcome("UNAVAILABLE");
    } catch {
      return outcome("PARKED_UNKNOWN");
    }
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

  #open(ctx: StrictContext) {
    const { campaignFs, reclaimStaleLock } = this.#enrollment;
    return CanonicalCampaign.open(ctx.request.campaignDir, {
      msActorBinding: ctx.runners.actor.binding,
      ...(campaignFs ? { fs: campaignFs } : {}),
      ...(reclaimStaleLock ? { reclaimStaleLock } : {}),
    });
  }

  async #resume(ctx: StrictContext): Promise<StrictSetupResult> {
    const { request, selections, record } = ctx;
    const selection = await selections.read(record);
    const entries = await (this.#enrollment.campaignFs ?? nodeFs).list(request.campaignDir);
    if (selection.state === "MISSING" && entries.length === 0) return outcome("PARKED_UNKNOWN");
    if (selection.state !== "VALID" || !originalSourceMatches(request.original))
      return outcome("REFUSED");
    if (
      !entries.includes("manifest.json") ||
      !verifyLocalOperator(request.campaignDir, "campaign").ok
    )
      return outcome("PARKED_UNKNOWN");

    const opened = await this.#open(ctx);
    if (!opened.ok) return outcome("PARKED_UNKNOWN");
    try {
      const view = inspectMsFenceView(opened.value.store.canonicalState());
      if (!view || view.campaign !== request.campaignId) return outcome("REFUSED");
      if (view.input) return await this.#advance(ctx, opened.value);
    } finally {
      await opened.value.close();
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
    const { worldId, locusId, pcId, draft, review } = request.character;
    const character = await authorCharacter({
      ...campaign,
      worldId,
      locusId,
      pcId,
      terminal: reviewTerminal(review),
      chat: { stage: "KEEP", ...(draft ? { draft } : {}) },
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
      const parsed = InitialSetupInputSchema.safeParse(store.getFact(view.input.fact_key)?.value);
      if (
        !parsed.success ||
        parsed.data.setup_id !== record.setup_id ||
        parsed.data.setup_message !== original.message ||
        !canonicalEqual(parsed.data.author, original.author) ||
        parsed.data.world_id !== character.worldId ||
        parsed.data.locus_id !== character.locusId ||
        parsed.data.pc?.fact_key !== pcExistenceContractKey(character.pcId) ||
        parsed.data.chronology.format_version !== 2 ||
        !this.#sameCapture(parsed.data.chronology, original.chronology)
      )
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
