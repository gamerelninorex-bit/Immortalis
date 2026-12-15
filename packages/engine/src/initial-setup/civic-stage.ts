import {
  CANON_WRITE_AUTHORITY,
  CIVIC_P0_BASIS,
  CIVIC_P0_BASIS_SLOT_KEY,
  CIVIC_P0_OPERATION_STAGE,
  CIVIC_P0_SECRECY,
  CIVIC_P0_STAGE_INSTITUTION_SLOT_KEY,
  CIVIC_P0_STAGE_OFFICE_SLOT_KEY,
  CIVIC_P0_STAGE_SCOPE_SLOT_KEY,
  CivicInitialCompetenceSchema,
  CivicInitialProfileSchema,
  civicInitialCompetenceKey,
  civicInitialProfileKey,
  fail,
  gipInstitutionIdentityKey,
  gipOfficeAuthorityLocusKey,
  gipScopeBindingKey,
  ok,
  type CivicActorSourceEnvelope,
  type CivicGipSourceEnvelope,
  type CivicInitialCompetence,
  type CivicInitialProfile,
  type CivicPin,
  type CommitGroup,
  type OwnerFact,
  type Publication,
  type Result,
} from "@immortalis/contracts";
import { NamedActorAdapter, type NamedActorErrorCode } from "../actor/adapter.ts";
import type { CampaignState } from "../commit/campaign-core.ts";
import { GipAdapter, type GipErrorCode } from "../gip/adapter.ts";
import { canonicalEqual } from "../hash.ts";
import type { CampaignStore, CommitOutcome, StoreCommitErrorCode } from "../persistence/store.ts";
import {
  CIVIC_P0_ACTOR_INITIAL_PROFILE_V1_RULE,
  CIVIC_P0_GIP_INITIAL_COMPETENCE_V1_RULE,
} from "./civic-rules.ts";
import { civicSourceViolation, type CivicSourceView } from "./civic-source.ts";
import {
  civicActorSlot,
  civicCapabilityBasis,
  civicCompetenceReadKeys,
  civicCompetenceSlot,
  civicProfileReadKeys,
  civicSlot,
  civicSourceBodyViolation,
  civicOriginCutOf,
  pinGroup,
} from "./civic-verify.ts";

/**
 * The ACT-1B / CIVIC-1A P0 STAGE conductor (lowering section 4). It performs, in this order and only this order:
 *
 *   (ii)  verify both separately signed sources and every exact byte span BEFORE any civic owner operation;
 *   (iii) commit P1, the sealed initial Named-Actor profile;
 *   (iv)  stage the three EXISTING GipAdapter foundations, institution then office then scope binding, with their unmodified group shapes;
 *   (v)   commit P2, the sealed initial office competence, over the actual foundation readback;
 *   (vi)  establish the EXISTING Named-Actor capability BASIS (causally determined; no close).
 *
 * It advances no clock, opens no transaction and issues no instrument, mandate, packet or speech. Every step is reconciled by identity: a
 * retry re-presents the original committed group, never a rebuild on changed facts, and different bytes conflict at the store.
 */
export type CivicP0ErrorCode =
  | StoreCommitErrorCode
  | GipErrorCode
  | NamedActorErrorCode
  | "SOURCE_INVALID"
  | "FOUNDATION_CONFLICT"
  | "STATE_UNAVAILABLE";

export type CivicP0StepName =
  "PROFILE" | "INSTITUTION" | "OFFICE" | "SCOPE_BINDING" | "COMPETENCE" | "CAPABILITY_BASIS";
export interface CivicP0Step {
  readonly step: CivicP0StepName;
  /** `PREEXISTING`: an identical admitted foundation that is not this conductor's, and so not claimed as S0 provenance. */
  readonly status: "COMMITTED" | "REPLAYED" | "PREEXISTING";
  readonly receipt?: CommitOutcome["receipt"];
}

const stateOf = (store: CampaignStore): CampaignState => {
  const state = store.canonicalState?.();
  if (state) return state;
  const head = store.head();
  return {
    campaign_id: head.campaign_id,
    revision: head.revision,
    facts: new Map(store.listFacts().map((f) => [f.key, f] as const)),
  };
};

const pinOf = (fact: OwnerFact): CivicPin => ({
  key: fact.key,
  version: fact.version,
  group_id: fact.provenance.group_id,
});

const publication = (campaignId: string, slotKey: string): Publication => {
  const slot = civicSlot(campaignId, CIVIC_P0_OPERATION_STAGE, slotKey);
  return {
    group_id: slot.group_id,
    intent_id: slot.intent_id,
    cause: slot.cause,
    basis: CIVIC_P0_BASIS,
    secrecy: CIVIC_P0_SECRECY,
  };
};

/** The one P1 group, exactly as the structural rule re-derives it at this state (null: a pinned prerequisite is absent). */
export function civicProfileGroup(
  envelope: CivicActorSourceEnvelope,
  state: CampaignState,
): CommitGroup | null {
  const body = envelope.body;
  const slot = civicActorSlot(state.campaign_id);
  const pins = pinGroup(state, civicProfileReadKeys(body));
  const cut = civicOriginCutOf(state);
  if (!pins || !cut) return null;
  const value: CivicInitialProfile = {
    actor_id: body.actor_id,
    world_id: body.world_id,
    locus_id: body.locus_id,
    initial_cut: cut,
    identity: body.actor_existence,
    active_pc_binding: body.active_pc_binding,
    completion: body.completion,
    seed: body.seed,
    source: envelope,
    capability_dependency: body.declaration.capability_dependency,
  };
  return {
    campaign_id: state.campaign_id,
    group_id: slot.group_id,
    intent_id: slot.intent_id,
    owner: "named_actor",
    facet: "actor_profile",
    cause: slot.cause,
    rule: CIVIC_P0_ACTOR_INITIAL_PROFILE_V1_RULE,
    authority: { ...CANON_WRITE_AUTHORITY },
    reads: pins.reads,
    depends_on: pins.depends_on,
    writes: [
      {
        key: civicInitialProfileKey(body.actor_id),
        owner: "named_actor",
        facet: "actor_profile",
        value: value as CommitGroup["writes"][number]["value"],
        unit: null,
        basis: CIVIC_P0_BASIS,
        secrecy: CIVIC_P0_SECRECY,
        expected_version: 0,
      },
    ],
  };
}

/** The one P2 group over the ACTUAL committed foundations (null: a foundation, the profile or the clock is absent). */
export function civicCompetenceGroup(
  envelope: CivicGipSourceEnvelope,
  state: CampaignState,
): CommitGroup | null {
  const body = envelope.body;
  const d = body.declaration;
  const slot = civicCompetenceSlot(state.campaign_id);
  const institution = state.facts.get(gipInstitutionIdentityKey(d.institution.institution_id));
  const office = state.facts.get(
    gipOfficeAuthorityLocusKey(d.office.institution_id, d.office.office_id),
  );
  const scope = state.facts.get(
    gipScopeBindingKey(
      d.scope_binding.institution_id,
      d.scope_binding.office_id,
      d.scope_binding.scope_binding_id,
    ),
  );
  const cut = civicOriginCutOf(state);
  if (!institution || !office || !scope || !cut) return null;
  const ids = {
    institution_id: d.institution.institution_id,
    office_id: d.office.office_id,
    scope_binding_id: d.scope_binding.scope_binding_id,
  };
  const pins = pinGroup(state, civicCompetenceReadKeys(ids, body));
  if (!pins) return null;
  const value: CivicInitialCompetence = {
    ...ids,
    order_id: d.order.order_id,
    actor_id: body.actor_id,
    target_actor_id: d.order.target_actor_id,
    locus_id: body.locus_id,
    activity_id: d.order.activity_id,
    initial_cut: cut,
    seed: body.seed,
    completion: body.completion,
    actor_identity: body.actor_existence,
    active_pc_binding: body.active_pc_binding,
    institution: pinOf(institution),
    office: pinOf(office),
    scope_binding: pinOf(scope),
    source: envelope,
  };
  return {
    campaign_id: state.campaign_id,
    group_id: slot.group_id,
    intent_id: slot.intent_id,
    owner: "gip",
    facet: "gip_institution_identity",
    cause: slot.cause,
    rule: CIVIC_P0_GIP_INITIAL_COMPETENCE_V1_RULE,
    authority: { ...CANON_WRITE_AUTHORITY },
    reads: pins.reads,
    depends_on: pins.depends_on,
    writes: [
      {
        key: civicInitialCompetenceKey(ids.institution_id, ids.office_id),
        owner: "gip",
        facet: "gip_institution_identity",
        value: value as CommitGroup["writes"][number]["value"],
        unit: null,
        basis: CIVIC_P0_BASIS,
        secrecy: CIVIC_P0_SECRECY,
        expected_version: 0,
      },
    ],
  };
}

export { civicCapabilityBasis };

export class CivicP0Conductor {
  readonly #store: CampaignStore;
  readonly #actor: NamedActorAdapter;
  readonly #gip: GipAdapter;
  readonly #view: CivicSourceView;
  readonly #sources: {
    readonly actor: CivicActorSourceEnvelope;
    readonly gip: CivicGipSourceEnvelope;
  };

  /**
   * The conductor is bound to ONE store: it builds its own unmodified adapters over that store, so no adapter of another campaign can be
   * supplied. The `view` is the caller's PREFLIGHT only: it refuses early, before any write, and confers no authority. The authority is
   * the store's own enrolled admission, which judges every civic group (P1, P2 and the reserved STAGE identities) when it commits.
   */
  constructor(
    store: CampaignStore,
    view: CivicSourceView,
    sources: { readonly actor: CivicActorSourceEnvelope; readonly gip: CivicGipSourceEnvelope },
  ) {
    this.#store = store;
    this.#actor = new NamedActorAdapter(store);
    this.#gip = new GipAdapter(store);
    this.#view = view;
    this.#sources = sources;
  }

  /**
   * Evidence from THIS store that its own admission judged exactly this conductor's source at its slot: the committed civic fact carries
   * the same envelope, was written by the slot's own group, and that group is one the store's core demonstrably rule-checked (live
   * admission, strict replay or a verified checkpoint). A store that cannot say so proves nothing, and the step does not start.
   */
  #judged(kind: "PROFILE" | "COMPETENCE"): Result<null, CivicP0ErrorCode> {
    const campaign = this.#store.head().campaign_id;
    const profile = kind === "PROFILE";
    const d = this.#sources.gip.body.declaration;
    const key = profile
      ? civicInitialProfileKey(this.#sources.actor.body.actor_id)
      : civicInitialCompetenceKey(d.office.institution_id, d.office.office_id);
    const fact = this.#store.getFact(key);
    const parsed = fact
      ? profile
        ? CivicInitialProfileSchema.safeParse(fact.value)
        : CivicInitialCompetenceSchema.safeParse(fact.value)
      : null;
    const slot = profile ? civicActorSlot(campaign) : civicCompetenceSlot(campaign);
    const source = profile ? this.#sources.actor : this.#sources.gip;
    if (
      !fact ||
      !parsed?.success ||
      !canonicalEqual(parsed.data.source, source) ||
      fact.provenance.group_id !== slot.group_id ||
      this.#store.ruleCheckedGroupIds?.().has(slot.group_id) !== true
    )
      return fail(
        "PREREQUISITE_MISSING",
        profile
          ? "the exact civic profile of this source is not committed and judged by this campaign's admission"
          : "the exact civic competence of this source is not committed and judged by this campaign's admission",
        { key },
      );
    return ok(null);
  }

  /**
   * (ii) The signatures and the exact byte spans of BOTH sources, before any civic owner operation, and the exact membership of BOTH receipts in
   * THIS store's own enrolled admission. The caller view is a preflight; the membership is the store's own judgment, never a caller assertion,
   * and a store that cannot give it proves nothing, so nothing starts.
   */
  verifySources(): Result<null, CivicP0ErrorCode> {
    const state = stateOf(this.#store);
    for (const envelope of [this.#sources.actor, this.#sources.gip]) {
      const violation =
        civicSourceViolation(envelope, state.campaign_id, this.#view) ??
        civicSourceBodyViolation(envelope, state);
      if (violation) return fail("SOURCE_INVALID", violation.message, violation.details);
    }
    for (const envelope of [this.#sources.actor, this.#sources.gip])
      if (this.#store.civicSourceEnrolled?.(envelope) !== true)
        return fail(
          "AUTHORITY_DENIED",
          "this campaign's own admission does not enrol this exact source receipt, so no civic step starts",
          { operation: envelope.body.operation },
        );
    return ok(null);
  }

  /** Commit one exact group; a retry re-presents the ORIGINAL committed group when it is the same source. */
  async #commitSlot(
    step: CivicP0StepName,
    fresh: CommitGroup | null,
  ): Promise<Result<CivicP0Step, CivicP0ErrorCode>> {
    if (!fresh) return fail("PREREQUISITE_MISSING", "a pinned civic prerequisite is not committed");
    const committed = this.#store.committedGroup(fresh.intent_id);
    const same =
      committed !== null &&
      committed.group_id === fresh.group_id &&
      canonicalEqual(committed.writes, fresh.writes) &&
      canonicalEqual(committed.rule, fresh.rule);
    const result = await this.#store.commit(same ? committed : fresh);
    if (!result.ok) return fail(result.error.code, result.error.message, result.error.details);
    return ok({
      step,
      status: result.value.replayed ? "REPLAYED" : "COMMITTED",
      receipt: result.value.receipt,
    });
  }

  /** (iii) P1: the sealed initial Named-Actor profile. */
  async commitProfile(): Promise<Result<CivicP0Step, CivicP0ErrorCode>> {
    const checked = this.verifySources();
    if (!checked.ok) return checked;
    return this.#commitSlot(
      "PROFILE",
      civicProfileGroup(this.#sources.actor, stateOf(this.#store)),
    );
  }

  /** (iv) The three EXISTING GIP foundations, in order, each through its unmodified adapter operation. */
  async stageFoundations(): Promise<Result<readonly CivicP0Step[], CivicP0ErrorCode>> {
    const checked = this.verifySources();
    if (!checked.ok) return checked;
    const profile = this.#judged("PROFILE");
    if (!profile.ok) return profile;
    const d = this.#sources.gip.body.declaration;
    const campaign = this.#store.head().campaign_id;
    const stages = [
      {
        step: "INSTITUTION",
        key: gipInstitutionIdentityKey(d.institution.institution_id),
        value: d.institution,
        slot: CIVIC_P0_STAGE_INSTITUTION_SLOT_KEY,
        publish: (p: Publication) =>
          this.#gip.establishInstitution({ ...p, institution: d.institution }),
      },
      {
        step: "OFFICE",
        key: gipOfficeAuthorityLocusKey(d.office.institution_id, d.office.office_id),
        value: d.office,
        slot: CIVIC_P0_STAGE_OFFICE_SLOT_KEY,
        publish: (p: Publication) => this.#gip.establishOffice({ ...p, office: d.office }),
      },
      {
        step: "SCOPE_BINDING",
        key: gipScopeBindingKey(
          d.scope_binding.institution_id,
          d.scope_binding.office_id,
          d.scope_binding.scope_binding_id,
        ),
        value: d.scope_binding,
        slot: CIVIC_P0_STAGE_SCOPE_SLOT_KEY,
        publish: (p: Publication) =>
          this.#gip.establishScopeBinding({ ...p, scope_binding: d.scope_binding }),
      },
    ] as const;
    const steps: CivicP0Step[] = [];
    for (const stage of stages) {
      const p = publication(campaign, stage.slot);
      const existing = this.#store.getFact(stage.key);
      if (existing && existing.provenance.group_id !== p.group_id) {
        // an identical admitted foundation is verified and used, never claimed as this source's; any other value stops the conductor
        if (!canonicalEqual(existing.value, stage.value))
          return fail("FOUNDATION_CONFLICT", "a conflicting foundation is already committed", {
            key: stage.key,
          });
        steps.push({ step: stage.step, status: "PREEXISTING" });
        continue;
      }
      const committed = await stage.publish(p);
      if (!committed.ok)
        return fail(committed.error.code, committed.error.message, committed.error.details);
      steps.push({
        step: stage.step,
        status: committed.value.replayed ? "REPLAYED" : "COMMITTED",
        receipt: committed.value.receipt,
      });
    }
    return ok(steps);
  }

  /** (v) P2: the sealed initial office competence, over the actual foundation readback. */
  async commitCompetence(): Promise<Result<CivicP0Step, CivicP0ErrorCode>> {
    const checked = this.verifySources();
    if (!checked.ok) return checked;
    return this.#commitSlot(
      "COMPETENCE",
      civicCompetenceGroup(this.#sources.gip, stateOf(this.#store)),
    );
  }

  /** (vi) The existing Named-Actor capability BASIS only: no capability close, and the capability key stays absent. */
  async establishBasis(): Promise<Result<CivicP0Step, CivicP0ErrorCode>> {
    const checked = this.verifySources();
    if (!checked.ok) return checked;
    for (const kind of ["PROFILE", "COMPETENCE"] as const) {
      const judged = this.#judged(kind);
      if (!judged.ok) return judged;
    }
    const envelope = this.#sources.actor;
    const basis = civicCapabilityBasis(envelope);
    const published = await this.#actor.establishCapabilityBasis({
      ...publication(this.#store.head().campaign_id, CIVIC_P0_BASIS_SLOT_KEY),
      capability: basis,
    });
    if (!published.ok)
      return fail(published.error.code, published.error.message, published.error.details);
    return ok({
      step: "CAPABILITY_BASIS",
      status: published.value.replayed ? "REPLAYED" : "COMMITTED",
      receipt: published.value.receipt,
    });
  }

  /** The whole P0 sequence, in order; it stops at the first refusal and leaves every committed step as it is. */
  async run(): Promise<Result<readonly CivicP0Step[], CivicP0ErrorCode>> {
    const steps: CivicP0Step[] = [];
    const profile = await this.commitProfile();
    if (!profile.ok) return profile;
    steps.push(profile.value);
    const foundations = await this.stageFoundations();
    if (!foundations.ok) return foundations;
    steps.push(...foundations.value);
    const competence = await this.commitCompetence();
    if (!competence.ok) return competence;
    steps.push(competence.value);
    const basis = await this.establishBasis();
    if (!basis.ok) return basis;
    steps.push(basis.value);
    return ok(steps);
  }
}
