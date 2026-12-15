import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  CIVIC_P0_ACTOR_SLOT_KEY,
  CIVIC_P0_BASIS,
  CIVIC_P0_BASIS_SLOT_KEY,
  CIVIC_P0_CAPABILITY_ID,
  CIVIC_P0_GIP_SLOT_KEY,
  CIVIC_P0_INSTITUTION_ID,
  CIVIC_P0_OFFICE_ID,
  CIVIC_P0_OPERATION_STAGE,
  CIVIC_P0_SECRECY,
  CIVIC_P0_STAGE_INSTITUTION_SLOT_KEY,
  CivicActorSourceEnvelopeSchema,
  TEMPORAL_ORIGIN_KEY,
  TEMPORAL_STATE_KEY,
  TemporalOriginSchema,
  TemporalStateSchema,
  actorCapabilityBasisKey,
  actorCapabilityKey,
  canonicalJson,
  civicInitialCompetenceKey,
  civicInitialProfileKey,
  gipInstitutionIdentityKey,
  worldProfileKey,
  type CivicActorSourceEnvelope,
  type CivicGipSourceEnvelope,
  type CivicSpan,
  type CommitGroup,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  CivicP0Conductor,
  GipAdapter,
  NamedActorAdapter,
  TemporalCoordinator,
  civicCapabilityBasis,
  civicCompetenceGroup,
  civicProfileGroup,
  civicSlot,
  civicStructuralViolation,
  collectSpans,
  fixtureCivicSourceView,
  type CampaignState,
} from "@immortalis/engine";
import {
  CIVIC_CAMPAIGN_ID,
  authorCivicSources,
  civicSpan,
  fixtureCivicSigner,
  syntheticProviders,
  type CivicAuthoring,
  type SignedCivicSource,
} from "@immortalis/testkit";
import { civicOpening, type CivicOpening } from "../support/civic-opening.ts";
import { seededGipCampaign } from "../support/gip.ts";
import { tempDir } from "../support/tmp.ts";

/** A fact of the civic owner surfaces: the profile, the competence or any GIP foundation (the clearing's own ids are not civic facts). */
const CIVIC_OWNER_FACT = /^(?:actor\/[^/]+\/civic-initial-profile\/v1|gip\/.*)$/;

afterEach(() => vi.restoreAllMocks());

type ActorBody = CivicActorSourceEnvelope["body"];
type GipBody = CivicGipSourceEnvelope["body"];
type Campaign = Awaited<ReturnType<CivicOpening["openCampaign"]>>;

/** Recompute the body's span list from its (edited) declaration, so that each variant isolates exactly ONE defect. */
const resync = (body: ActorBody | GipBody) => {
  const seen = new Set<string>();
  body.source_spans = collectSpans(body.declaration).filter((s) => {
    const k = canonicalJson(s);
    return seen.has(k) ? false : (seen.add(k), true);
  }) as CivicSpan[];
};

const stateOf = (campaign: Campaign): CampaignState => {
  const head = campaign.store.head();
  return {
    campaign_id: head.campaign_id,
    revision: head.revision,
    facts: new Map(campaign.store.listFacts().map((f) => [f.key, f] as const)),
  };
};

/** A valid span of the original biography constraint: exact bytes, but not the charter the foundation text must come from. */
let BIOGRAPHY_SPAN: CivicSpan | undefined;

/** Mutations of the one signed ACT body that stay authentic (they ARE signed and enrolled) yet must be refused by the source rules. */
const ACTOR_DEFECTS: Record<string, (b: ActorBody) => void> = {
  "span offset moved one byte": (b) => {
    b.declaration.goals[0]!.spans[0]!.offset_bytes += 1;
    resync(b);
  },
  "span length shortened": (b) => {
    b.declaration.goals[0]!.spans[0]!.length_bytes -= 1;
    resync(b);
  },
  "span hash is not the source bytes": (b) => {
    b.declaration.goals[0]!.spans[0]!.sha256 = "0".repeat(64);
    resync(b);
  },
  "span names the wrong field path": (b) => {
    b.declaration.goals[0]!.spans[0]!.field_path = "premise";
    resync(b);
  },
  "span pin is a stale version": (b) => {
    b.declaration.goals[0]!.spans[0]!.pin.version += 1;
    resync(b);
  },
  "span pin is another group": (b) => {
    b.declaration.goals[0]!.spans[0]!.pin.group_id = "not-the-committing-group";
    resync(b);
  },
  "source_spans omits a declared span": (b) => {
    b.source_spans = b.source_spans.slice(1);
  },
  "a mandatory category is absent (no personality flag)": (b) => {
    b.declaration.personality_flags = [];
    resync(b);
  },
  "a mandatory category is absent (no goal)": (b) => {
    b.declaration.goals = [];
    resync(b);
  },
  "a mandatory category is absent (no commitment)": (b) => {
    b.declaration.commitments = [];
    resync(b);
  },
  "the locus obligation is dropped": (b) => {
    b.declaration.personal_obligations = [];
    resync(b);
  },
  "known context cites the biography but not the charter": (b) => {
    b.declaration.initial_known_context[0]!.spans =
      b.declaration.initial_known_context[0]!.spans.slice(0, 1);
    resync(b);
  },
  "the declaration is changed after the declaration hash": (b) => {
    b.declaration.goals = b.declaration.goals.slice(0, 1);
    resync(b);
  },
  "the body names the other source's slot": (b) => {
    b.slot_key = CIVIC_P0_GIP_SLOT_KEY;
  },
  "the actor is not the derived identity": (b) => {
    b.actor_id = `${b.actor_id}-x`;
  },
  "the actor is the active player character": (b) => {
    b.actor_id = b.active_pc_id;
  },
  "the active player character is another entity": (b) => {
    b.active_pc_id = `${b.active_pc_id}-x`;
  },
  "the seed hash is not the committed seed": (b) => {
    b.seed_sha256 = "f".repeat(64);
  },
  "the Completion hash is not the committed Completion": (b) => {
    b.completion_sha256 = "f".repeat(64);
  },
  "the existence pin is stale": (b) => {
    b.actor_existence.version += 1;
  },
  "the binding pin is another group": (b) => {
    b.active_pc_binding.group_id = "not-the-committing-group";
  },
  "the grant pin is not the Completion's grant": (b) => {
    b.grant.version += 1;
  },
  "the world is not the accepted world": (b) => {
    b.world_id = `${b.world_id}-x`;
  },
};

const GIP_DEFECTS: Record<string, (b: GipBody) => void> = {
  "an office power is not the charter bytes": (b) => {
    b.declaration.office.powers = ["The power is to grant any permission anywhere."];
  },
  "the competence scope is not the charter bytes": (b) => {
    b.declaration.office.competence_scope = "The office may do whatever it wishes.";
  },
  "the selection rule is not the charter bytes": (b) => {
    b.declaration.office.selection_rule = "The office is selected by its holder.";
  },
  "the holder is not the derived actor": (b) => {
    b.declaration.office.holder_ref = b.active_pc_id;
  },
  "the holder binding names the active player character": (b) => {
    b.declaration.holder_binding.holder_actor_id = b.active_pc_id;
  },
  "the order holder is not the actor": (b) => {
    b.declaration.order.holder_actor_id = b.active_pc_id;
  },
  "the order target is not the active player character": (b) => {
    b.declaration.order.target_actor_id = b.actor_id;
  },
  "the scope binding does not concern the original locus": (b) => {
    b.declaration.scope_binding.scope_ref = `${b.locus_id}-x`;
  },
  "an exclusion cites the biography rather than the charter": (b) => {
    b.declaration.exclusions.veto.spans = [BIOGRAPHY_SPAN!];
    resync(b);
  },
  "the body names the other source's slot": (b) => {
    b.slot_key = CIVIC_P0_ACTOR_SLOT_KEY;
  },
};

/** Defects the CLOSED strict schemas refuse: such a source cannot be enrolled at all, however authentically it is signed. */
const ACTOR_CLOSED: Record<string, (b: ActorBody) => void> = {
  "the capability's occupation cause is dropped": (b) => {
    b.declaration.capability_source.source_causes =
      b.declaration.capability_source.source_causes.slice(
        0,
        1,
      ) as unknown as typeof b.declaration.capability_source.source_causes;
    resync(b);
  },
  "an invented relationship is declared": (b) => {
    b.declaration.relationships = [
      {
        counterparty_actor_id: b.active_pc_id,
        description: b.declaration.goals[0]!,
      },
    ] as unknown as ActorBody["declaration"]["relationships"];
    resync(b);
  },
};

const GIP_CLOSED: Record<string, (b: GipBody) => void> = {
  "an exclusion cites no source span": (b) => {
    b.declaration.exclusions.veto.spans = [];
    resync(b);
  },
  "the foundation mapping cites no span": (b) => {
    b.declaration.source_mapping.office_holder = [];
    resync(b);
  },
  "the institution continuity is not the charter's": (b) => {
    b.declaration.institution.continuity_status = "dissolved" as never;
  },
};

describe("ACT-1B / CIVIC-1A P0: refused sources (authentic but unsound)", () => {
  let f: CivicOpening;
  let campaign: Campaign;
  let good: ReturnType<typeof authorCivicSources>;
  let actorSigned: Map<string, SignedCivicSource<CivicActorSourceEnvelope>>;
  let gipSigned: Map<string, SignedCivicSource<CivicGipSourceEnvelope>>;
  let baseline: { revision: number; keys: string[] };

  beforeAll(async () => {
    f = await civicOpening();
    await f.finishOpening();
    campaign = await f.openCampaign();
    good = authorCivicSources(campaign.store, f.civicSigner);
    BIOGRAPHY_SPAN = civicSpan(
      campaign.store.getFact(worldProfileKey(good.world))!,
      good.spans.biographyPath,
      "preserve the clearing for future visitors",
    );
    actorSigned = new Map();
    gipSigned = new Map();
    for (const [name, defect] of Object.entries(ACTOR_DEFECTS)) {
      const stale = name === "the declaration is changed after the declaration hash";
      const authoring: CivicAuthoring = {
        actor: (b) => defect(b),
        ...(stale ? { keepDeclarationHash: true } : {}),
      };
      actorSigned.set(name, authorCivicSources(campaign.store, f.civicSigner, authoring).actor);
    }
    for (const [name, defect] of Object.entries(GIP_DEFECTS))
      gipSigned.set(
        name,
        authorCivicSources(campaign.store, f.civicSigner, { gip: (b) => defect(b) }).gip,
      );
    await campaign.close();
    // every variant is enrolled: it is validly signed by the enrolled principal. Refusal must come from the rules, not the signature.
    f.retain(good.actor, good.gip, ...actorSigned.values(), ...gipSigned.values());
    campaign = await f.openCampaign();
    baseline = {
      revision: campaign.store.head().revision,
      keys: campaign.store.listFacts().map((x) => x.key),
    };
  }, 180_000);

  afterAll(async () => {
    await campaign?.close();
    await f?.host.stop();
    vi.restoreAllMocks();
  });

  const conductor = (actor: CivicActorSourceEnvelope, gip: CivicGipSourceEnvelope) =>
    new CivicP0Conductor(campaign.store, f.civicView(), { actor, gip });
  const unchanged = () => {
    expect(campaign.store.head().revision).toBe(baseline.revision);
    expect(campaign.store.listFacts().map((x) => x.key)).toEqual(baseline.keys);
  };

  it("the unedited pair is accepted by the same checks (the controls are sound)", () => {
    expect(conductor(good.actor.envelope, good.gip.envelope).verifySources().ok).toBe(true);
    // the defects below are every one of them enrolled receipts: the view is exactly this set
    expect(f.civicView().read(good.actor.hash)).toBeDefined();
  });

  it.each(Object.keys(ACTOR_DEFECTS))("refuses the ACT source: %s", async (name) => {
    const envelope = actorSigned.get(name)!.envelope;
    expect(f.civicView().read(actorSigned.get(name)!.hash), "enrolled").toBeDefined();
    const run = conductor(envelope, good.gip.envelope);
    const verdict = run.verifySources();
    expect(verdict.ok, name).toBe(false);
    if (!verdict.ok) expect(verdict.error.code).toBe("SOURCE_INVALID");
    for (const result of [
      await run.commitProfile(),
      await run.stageFoundations(),
      await run.commitCompetence(),
      await run.establishBasis(),
    ])
      expect(result.ok, name).toBe(false);
    // the shipped builder's group is refused by the admission too (the raw route), and nothing is written
    const raw = civicProfileGroup(envelope, stateOf(campaign));
    if (raw) expect((await campaign.store.commit(raw)).ok, `${name} (raw)`).toBe(false);
    unchanged();
  });

  it.each(Object.keys(GIP_DEFECTS))("refuses the GIP source: %s", async (name) => {
    const envelope = gipSigned.get(name)!.envelope;
    expect(f.civicView().read(gipSigned.get(name)!.hash), "enrolled").toBeDefined();
    const run = conductor(good.actor.envelope, envelope);
    const verdict = run.verifySources();
    expect(verdict.ok, name).toBe(false);
    if (!verdict.ok) expect(verdict.error.code).toBe("SOURCE_INVALID");
    // the existing GIP foundations are never staged on a defective source, and the profile is not committed either
    for (const result of [
      await run.commitProfile(),
      await run.stageFoundations(),
      await run.commitCompetence(),
      await run.establishBasis(),
    ])
      expect(result.ok, name).toBe(false);
    unchanged();
  });

  it("refuses every raw group that does not carry exactly its slot, pins, rule, authority and create-only write", async () => {
    const group = civicProfileGroup(good.actor.envelope, stateOf(campaign))!;
    expect(group).toBeTruthy();
    // the control: the shipped builder's own group satisfies the structural rule at this very state
    expect(civicStructuralViolation(group, stateOf(campaign))).toBeNull();
    const mutated: Record<string, [CommitGroup, string]> = {
      "foreign group id": [{ ...group, group_id: "other-group" }, "REFERENCE_INVALID"],
      "foreign intent id": [{ ...group, intent_id: "other-intent" }, "REFERENCE_INVALID"],
      "foreign cause": [{ ...group, cause: "other-cause" }, "REFERENCE_INVALID"],
      "stale pinned read": [
        {
          ...group,
          reads: group.reads.map((r, i) => (i === 0 ? { ...r, version: r.version + 1 } : r)),
        },
        "STALE_READ",
      ],
      "omitted pinned read": [{ ...group, reads: group.reads.slice(1) }, "REFERENCE_INVALID"],
      "depends on nothing": [{ ...group, depends_on: [] }, "REFERENCE_INVALID"],
      "not a canonical owner write": [
        {
          ...group,
          authority: { ...group.authority, kind: "OTHER" } as unknown as CommitGroup["authority"],
        },
        "SCHEMA_INVALID",
      ],
      "amends instead of creating": [
        { ...group, writes: group.writes.map((w) => ({ ...w, expected_version: 1 })) },
        "VERSION_CONFLICT",
      ],
      "wrong basis": [
        { ...group, writes: group.writes.map((w) => ({ ...w, basis: "free-form" })) },
        "VALUE_INVALID",
      ],
      "wrong secrecy": [
        { ...group, writes: group.writes.map((w) => ({ ...w, secrecy: "public" as never })) },
        "VALUE_INVALID",
      ],
      "two writes in one group": [
        { ...group, writes: [...group.writes, ...group.writes] },
        "DUPLICATE_KEY_IN_GROUP",
      ],
      "the existing capability rule on the civic key": [
        { ...group, rule: { ...group.rule, clause: "NAMED_ACTOR_CAPABILITY_BASIS" } },
        "REFERENCE_INVALID",
      ],
      "no rule at all": [{ ...group, rule: { ...group.rule, clause: "" } }, "SCHEMA_INVALID"],
    };
    for (const [name, [raw, code]] of Object.entries(mutated)) {
      const result = await campaign.store.commit(raw);
      expect(result.ok, name).toBe(false);
      if (!result.ok) expect(result.error.code, name).toBe(code);
    }
    unchanged();
  });

  it("the same slot cannot be reached through the legacy GIP institution route with civic text", async () => {
    // a GIP foundation for a different institution, written through the unmodified adapter, is the adapter's own business and
    // changes nothing about the civic slots: the civic competence stays unreachable without the signed foundations and profile.
    const run = conductor(good.actor.envelope, good.gip.envelope);
    const premature = await run.commitCompetence();
    expect(premature.ok).toBe(false);
    if (!premature.ok) expect(premature.error.code).toBe("PREREQUISITE_MISSING");
    unchanged();
    expect(
      campaign.store.getFact(gipInstitutionIdentityKey(CIVIC_P0_INSTITUTION_ID)),
    ).toBeUndefined();
  });
});

describe("ACT-1B / CIVIC-1A P0: refused sources (not an enrolled authentic receipt)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("refuses the wrong signer, a stager's own key, an unsigned or tampered source and a cross-campaign source", async () => {
    const f = await civicOpening();
    try {
      await f.finishOpening();
      let campaign = await f.openCampaign();
      const good = authorCivicSources(campaign.store, f.civicSigner);
      const wrong = authorCivicSources(campaign.store, fixtureCivicSigner(CIVIC_CAMPAIGN_ID));
      const stager = authorCivicSources(
        campaign.store,
        fixtureCivicSigner(CIVIC_CAMPAIGN_ID, "fixture:civic-stager-key"),
      );
      const otherCampaign = authorCivicSources(
        campaign.store,
        fixtureCivicSigner("campaign-elsewhere"),
        {
          actor: (b) => {
            b.campaign_id = "campaign-elsewhere";
          },
          gip: (b) => {
            b.campaign_id = "campaign-elsewhere";
          },
        },
      );
      const unsigned = {
        ...good.actor.envelope,
        signature: "",
      } as unknown as CivicActorSourceEnvelope;
      const tampered = {
        body: { ...good.actor.envelope.body, goals: [] },
        signature: good.actor.envelope.signature,
      } as unknown as CivicActorSourceEnvelope;
      const tamperedGoals = authorCivicSources(campaign.store, f.civicSigner).actor.envelope;
      const resigned = {
        body: {
          ...tamperedGoals.body,
          declaration: {
            ...tamperedGoals.body.declaration,
            goals: tamperedGoals.body.declaration.goals.slice(0, 1),
          },
        },
        signature: tamperedGoals.signature,
      } as unknown as CivicActorSourceEnvelope;
      expect(CivicActorSourceEnvelopeSchema.safeParse(resigned).success).toBe(true);
      await campaign.close();
      // only the genuine pair is in custody; a source from any other principal is not an enrolled receipt
      f.retain(good.actor, good.gip);
      campaign = await f.openCampaign();
      const head = campaign.store.head();
      const run = (actor: CivicActorSourceEnvelope, gip: CivicGipSourceEnvelope) =>
        new CivicP0Conductor(campaign.store, f.civicView(), { actor, gip });
      const cases: [string, CivicActorSourceEnvelope, CivicGipSourceEnvelope][] = [
        ["wrong signer (same key id, other key)", wrong.actor.envelope, good.gip.envelope],
        ["a stager's own key id", stager.actor.envelope, good.gip.envelope],
        ["unsigned", unsigned, good.gip.envelope],
        ["body changed after signing", tampered, good.gip.envelope],
        ["a re-created declaration under the old signature", resigned, good.gip.envelope],
        ["a different campaign", otherCampaign.actor.envelope, good.gip.envelope],
        ["wrong signer for GIP", good.actor.envelope, wrong.gip.envelope],
        ["a stager's own key for GIP", good.actor.envelope, stager.gip.envelope],
        ["a different campaign for GIP", good.actor.envelope, otherCampaign.gip.envelope],
      ];
      for (const [name, actor, gip] of cases) {
        const conductor = run(actor, gip);
        const verdict = conductor.verifySources();
        expect(verdict.ok, name).toBe(false);
        if (!verdict.ok) expect(verdict.error.code, name).toBe("SOURCE_INVALID");
        expect((await conductor.run()).ok, name).toBe(false);
      }
      expect(run(good.actor.envelope, good.gip.envelope).verifySources().ok).toBe(true);
      expect(campaign.store.head()).toEqual(head);
      expect(campaign.verify()).toEqual([]);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });

  it("a signed source outside the closed schemas cannot be enrolled, and the conductor refuses it", async () => {
    const f = await civicOpening();
    try {
      await f.finishOpening();
      let campaign = await f.openCampaign();
      const good = authorCivicSources(campaign.store, f.civicSigner);
      const closed = [
        ...Object.entries(ACTOR_CLOSED).map(([name, defect]) => ({
          name,
          bad: authorCivicSources(campaign.store, f.civicSigner, { actor: (b) => defect(b) }).actor,
          pair: (bad: SignedCivicSource<CivicActorSourceEnvelope>) => ({
            actor: bad.envelope,
            gip: good.gip.envelope,
          }),
        })),
        ...Object.entries(GIP_CLOSED).map(([name, defect]) => ({
          name,
          bad: authorCivicSources(campaign.store, f.civicSigner, { gip: (b) => defect(b) }).gip,
          pair: (bad: SignedCivicSource<CivicGipSourceEnvelope>) => ({
            actor: good.actor.envelope,
            gip: bad.envelope,
          }),
        })),
      ];
      expect(closed.length).toBe(Object.keys(ACTOR_CLOSED).length + Object.keys(GIP_CLOSED).length);
      await campaign.close();
      f.retain(good.actor, good.gip);
      campaign = await f.openCampaign();
      const head = campaign.store.head();
      for (const { name, bad, pair } of closed) {
        const run = new CivicP0Conductor(
          campaign.store,
          f.civicView(),
          pair(bad as never) as never,
        );
        const verdict = run.verifySources();
        expect(verdict.ok, name).toBe(false);
        if (!verdict.ok) expect(verdict.error.code, name).toBe("SOURCE_INVALID");
        expect((await run.run()).ok, name).toBe(false);
        // the enrolment itself refuses it: no admission can ever be built around such a receipt
        expect(
          () => fixtureCivicSourceView(f.civicSigner.trust, [[bad.hash, bad.envelope]]),
          name,
        ).toThrow();
      }
      expect(campaign.store.head()).toEqual(head);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });

  it("an authentic source is not trusted by an admission whose custody does not hold it, or holds a different set", async () => {
    const f = await civicOpening();
    try {
      await f.finishOpening();
      let campaign = await f.openCampaign();
      const good = authorCivicSources(campaign.store, f.civicSigner);
      await campaign.close();
      f.retain(good.actor, good.gip);
      campaign = await f.openCampaign();
      const run = new CivicP0Conductor(campaign.store, f.civicView(), {
        actor: good.actor.envelope,
        gip: good.gip.envelope,
      });
      const beforeCivic = campaign.store.head().revision;
      expect((await run.run()).ok).toBe(true);
      const keys = campaign.store.listFacts().map((x) => x.key);
      await campaign.close();

      // checkpoint trust: the committed civic facts are re-authenticated at every open; a changed receipt set is a different verifier
      f.clearCivicCustody();
      const none = await CanonicalCampaign.open(f.dirs.campaignDir);
      expect(none.ok).toBe(false);
      f.retain(good.actor);
      const half = await CanonicalCampaign.open(f.dirs.campaignDir);
      expect(half.ok).toBe(false);
      f.clearCivicCustody();
      f.retain(good.gip);
      const gipOnly = await CanonicalCampaign.open(f.dirs.campaignDir);
      expect(gipOnly.ok).toBe(false);

      // production posture: no civic source view is enrolled at all, so history carrying a civic fact is refused outright
      f.clearCivicCustody();
      f.retain(good.actor, good.gip);
      f.enrolCivicView(false);
      const production = await CanonicalCampaign.open(f.dirs.campaignDir);
      expect(production.ok).toBe(false);
      for (const refused of [none, half, gipOnly, production]) {
        expect(refused.ok).toBe(false);
        if (!refused.ok) {
          expect(refused.error.code).toBe("REPLAY_MISMATCH");
          expect(refused.error.message).toContain("AUTHORITY_DENIED");
        }
      }
      // A first civic operation is qualified against the PAIR of signed sources, so a half-enrolled custody no longer passes P1 and refuses
      // only P2: it is refused at P1's own revision (the first civic commit), the same as the empty custody (an actor receipt alone cannot
      // pair; a GIP receipt alone cannot authenticate the profile's own source). The earlier per-fact ordering (P1 trusted, P2 refused) is
      // gone because P1 is stricter. Replay carries the refusal CODE and revision only; the exact reasons are asserted live, on a fresh
      // campaign, in the authority-boundary tests below.
      if (!none.ok && !half.ok && !gipOnly.ok) {
        const at = (r: { error: { details?: unknown } }) =>
          (r.error.details as { revision: number }).revision;
        expect(at(half)).toBe(at(none));
        expect(at(gipOnly)).toBe(at(none));
        expect(at(none)).toBe(beforeCivic + 1);
      }

      // and the restored trust opens the very same campaign, with every fact intact
      f.enrolCivicView(true);
      campaign = await f.openCampaign();
      expect(campaign.store.listFacts().map((x) => x.key)).toEqual(keys);
      expect(campaign.verify()).toEqual([]);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });
});

describe("ACT-1B / CIVIC-1A P0: the original setup is the fence", () => {
  afterEach(() => vi.restoreAllMocks());

  it("cannot source a steward before B2, before the actor exists, or from an original that selected two leaves", async () => {
    for (const cut of ["pre-B2", "pre-actor"] as const) {
      const f = await civicOpening(cut);
      try {
        expect(f.startedStatus(), cut).not.toBe("B2");
        const campaign = await f.openCampaign();
        // no Completion, no binding, no existence basis: there is nothing a source could honestly pin
        expect(() => authorCivicSources(campaign.store, f.civicSigner), cut).toThrow();
        expect(campaign.store.listFacts().some((x) => CIVIC_OWNER_FACT.test(x.key))).toBe(false);
        await campaign.close();
      } finally {
        await f.host.stop();
        vi.restoreAllMocks();
      }
    }
    // the strict chain itself refuses an original whose one-steward selection names two leaves: no Completion exists to source from
    await expect(
      civicOpening("B2", {
        leaves: ["One existing steward of civic-v1-steward at this clearing.", "A second steward."],
      }),
    ).rejects.toThrow(/did not reach B2: TERMINAL/);
    vi.restoreAllMocks();
  });

  it("stops at a conflicting GIP foundation instead of overwriting or adopting it", async () => {
    const f = await civicOpening();
    try {
      await f.finishOpening();
      let campaign = await f.openCampaign();
      const authored = authorCivicSources(campaign.store, f.civicSigner);
      await campaign.close();
      f.retain(authored.actor, authored.gip);
      campaign = await f.openCampaign();
      const d = authored.gipBody.declaration;
      // another route (the unmodified GipAdapter, for some other source) has already committed a DIFFERENT institution of this id
      const other = await new GipAdapter(campaign.store).establishInstitution({
        group_id: "other:g:1",
        intent_id: "other:i:1",
        cause: "other:cause:1",
        basis: "other-source",
        secrecy: "engine-sealed",
        institution: { ...d.institution, identity_label: "a different charter" },
      });
      expect(other.ok).toBe(true);
      const head = campaign.store.head();
      const run = new CivicP0Conductor(campaign.store, f.civicView(), {
        actor: authored.actor.envelope,
        gip: authored.gip.envelope,
      });
      expect((await run.commitProfile()).ok).toBe(true);
      const staged = await run.stageFoundations();
      expect(staged.ok).toBe(false);
      if (!staged.ok) expect(staged.error.code).toBe("FOUNDATION_CONFLICT");
      expect((await run.commitCompetence()).ok).toBe(false);
      expect((await run.run()).ok).toBe(false);
      // the profile committed; the office and scope binding were never staged, no competence exists, and the conflict is untouched
      expect(
        campaign.store.getFact(gipInstitutionIdentityKey(CIVIC_P0_INSTITUTION_ID))?.value,
      ).toEqual({ ...d.institution, identity_label: "a different charter" });
      expect(campaign.store.head().revision).toBe(head.revision + 1);
      expect(campaign.verify()).toEqual([]);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });
});

// ---------------------------------------------------------------------------------------------
// The ORIGINAL initial cut (lowering section 4): the sealed Temporal origin witness of the accepted setup, never "whatever time it is now"
// ---------------------------------------------------------------------------------------------

/** A REAL post-setup advance: the shipped Temporal coordinator, one ordinary resolution transaction toward a later canonical time. */
async function advanceClock(campaign: Campaign, id: string, by = 5) {
  const coordinator = new TemporalCoordinator(campaign.store, syntheticProviders());
  const before = coordinator.state()!.value.canonical_time;
  const target = { unit: before.unit, value: before.value + by };
  const advanced = await coordinator.advance({
    transaction_id: id,
    cause: `cause-${id}`,
    trigger: { kind: "fixture-advance-request", ref: `ref-${id}` },
    continues: null,
    requested: { target, condition: null },
    context: { role: "role.player", permission: "permission.player_choice.commit" },
    publication: { basis: "fixture-basis", secrecy: "fixture-visibility" },
  });
  expect(advanced.ok).toBe(true);
  expect(coordinator.state()!.value.canonical_time).toEqual(target);
  return { before, target };
}

const originOf = (campaign: Campaign) =>
  TemporalOriginSchema.parse(campaign.store.getFact(TEMPORAL_ORIGIN_KEY)!.value);
const clockOf = (campaign: Campaign) =>
  TemporalStateSchema.parse(campaign.store.getFact(TEMPORAL_STATE_KEY)!.value).canonical_time;
const withCut = (group: CommitGroup, cut: { unit: string; value: number }): CommitGroup => ({
  ...group,
  writes: [
    {
      ...group.writes[0]!,
      value: { ...(group.writes[0]!.value as Record<string, unknown>), initial_cut: cut } as never,
    },
  ],
});

async function sourcedCampaign(f: CivicOpening) {
  await f.finishOpening();
  let campaign = await f.openCampaign();
  const authored = authorCivicSources(campaign.store, f.civicSigner);
  await campaign.close();
  f.retain(authored.actor, authored.gip);
  campaign = await f.openCampaign();
  const run = () =>
    new CivicP0Conductor(campaign.store, f.civicView(), {
      actor: authored.actor.envelope,
      gip: authored.gip.envelope,
    });
  return { campaign, authored, run };
}

describe("ACT-1B / CIVIC-1A P0: the initial cut is the ORIGINAL Temporal origin", () => {
  afterEach(() => vi.restoreAllMocks());

  it("pins the actual original origin evidence: the witness, its governing pins and the genesis clock all agree at the original cut", async () => {
    const f = await civicOpening();
    try {
      const { campaign, authored } = await sourcedCampaign(f);
      const origin = originOf(campaign);
      const completion = authored.completion;
      // the sealed, genesis-only witness is of THIS campaign and governs THIS Completion and its own Input at their committed versions
      expect(origin.campaign_id).toBe(campaign.store.head().campaign_id);
      expect(origin.governing.completion).toEqual({
        fact_key: completion.key,
        version: completion.version,
      });
      const input = (completion.value as { input: { fact_key: string; version: number } }).input;
      expect(origin.governing.input).toEqual({ fact_key: input.fact_key, version: input.version });
      expect(campaign.store.getFact(TEMPORAL_ORIGIN_KEY)!.version).toBe(1);
      // before anything is advanced, the origin IS the canonical clock and the state's first version
      expect(clockOf(campaign)).toEqual(origin.origin);
      expect(campaign.store.getFact(TEMPORAL_STATE_KEY)!.version).toBe(1);
      // the builder stamps exactly that origin, and the group reads it (create-only, so version one)
      const group = civicProfileGroup(authored.actor.envelope, stateOf(campaign))!;
      expect((group.writes[0]!.value as { initial_cut: unknown }).initial_cut).toEqual(
        origin.origin,
      );
      expect(group.reads.find((r) => r.key === TEMPORAL_ORIGIN_KEY)).toMatchObject({ version: 1 });
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });

  it("refuses a late civic profile after a real clock advance — stamped with the original cut or with the current time, raw and through the conductor", async () => {
    const f = await civicOpening();
    try {
      const { campaign, authored, run } = await sourcedCampaign(f);
      const origin = originOf(campaign).origin;
      const { target } = await advanceClock(campaign, "tx-late-profile");
      // the valid post-setup advance moved the clock, never the witness
      expect(clockOf(campaign)).toEqual(target);
      expect(originOf(campaign).origin).toEqual(origin);
      expect(campaign.verify()).toEqual([]);
      const head = campaign.store.head();
      const legal = civicProfileGroup(authored.actor.envelope, stateOf(campaign))!;
      expect((legal.writes[0]!.value as { initial_cut: unknown }).initial_cut).toEqual(origin);

      // raw: the original cut, but the clock is no longer there
      const late = await campaign.store.commit(legal);
      expect(late.ok).toBe(false);
      if (!late.ok) {
        expect(late.error.code).toBe("REFERENCE_INVALID");
        expect(late.error.message).toMatch(/clock has advanced since the original setup/);
      }
      // raw: re-stamped with the current time (a fresh "now" cut)
      const stamped = await campaign.store.commit(withCut(legal, target));
      expect(stamped.ok).toBe(false);
      if (!stamped.ok) {
        expect(stamped.error.code).toBe("REFERENCE_INVALID");
        expect(stamped.error.message).toMatch(/not the original Temporal origin/);
      }
      // the conductor: the same refusal, with no step committed
      const viaConductor = await run().commitProfile();
      expect(viaConductor.ok).toBe(false);
      if (!viaConductor.ok) {
        expect(viaConductor.error.code).toBe("REFERENCE_INVALID");
        expect(viaConductor.error.message).toMatch(/clock has advanced/);
      }
      const whole = await run().run();
      expect(whole.ok).toBe(false);
      expect(campaign.store.getFact(civicInitialProfileKey(authored.actorBody.actor_id))).toBe(
        undefined,
      );
      expect(campaign.store.head().revision).toBe(head.revision);
      expect(campaign.verify()).toEqual([]);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });

  it("refuses a competence whose cut changed, or that arrives after the clock moved; the profile and foundations stay, nothing else commits", async () => {
    const f = await civicOpening();
    try {
      const { campaign, authored, run } = await sourcedCampaign(f);
      const origin = originOf(campaign).origin;
      expect((await run().commitProfile()).ok).toBe(true);
      expect((await run().stageFoundations()).ok).toBe(true);
      // at the original clock, a competence stamped with ANY other cut is not the profile's cut and not the origin
      const group = civicCompetenceGroup(authored.gip.envelope, stateOf(campaign))!;
      expect((group.writes[0]!.value as { initial_cut: unknown }).initial_cut).toEqual(origin);
      const changed = await campaign.store.commit(
        withCut(group, { unit: origin.unit, value: origin.value + 1 }),
      );
      expect(changed.ok).toBe(false);
      if (!changed.ok) {
        expect(changed.error.code).toBe("REFERENCE_INVALID");
        expect(changed.error.message).toMatch(/one initial cut/);
      }

      // a real advance, then the competence at the original cut and at the current time
      const { target } = await advanceClock(campaign, "tx-late-competence");
      const head = campaign.store.head();
      const late = civicCompetenceGroup(authored.gip.envelope, stateOf(campaign))!;
      const lateRaw = await campaign.store.commit(late);
      expect(lateRaw.ok).toBe(false);
      if (!lateRaw.ok) {
        expect(lateRaw.error.code).toBe("REFERENCE_INVALID");
        expect(lateRaw.error.message).toMatch(/clock has advanced since the original setup/);
      }
      const nowStamped = await campaign.store.commit(withCut(late, target));
      expect(nowStamped.ok).toBe(false);
      if (!nowStamped.ok) expect(nowStamped.error.code).toBe("REFERENCE_INVALID");
      const viaConductor = await run().commitCompetence();
      expect(viaConductor.ok).toBe(false);
      if (!viaConductor.ok) expect(viaConductor.error.code).toBe("REFERENCE_INVALID");
      expect((await run().run()).ok).toBe(false);
      expect(
        campaign.store.getFact(
          civicInitialCompetenceKey(CIVIC_P0_INSTITUTION_ID, CIVIC_P0_OFFICE_ID),
        ),
      ).toBe(undefined);
      const actor = authored.actorBody.actor_id;
      expect(campaign.store.getFact(actorCapabilityBasisKey(actor, CIVIC_P0_CAPABILITY_ID))).toBe(
        undefined,
      );
      expect(campaign.store.getFact(actorCapabilityKey(actor, CIVIC_P0_CAPABILITY_ID))).toBe(
        undefined,
      );
      expect(campaign.store.head().revision).toBe(head.revision);
      // the profile committed at the original cut is untouched by the advance
      const profile = campaign.store.getFact(civicInitialProfileKey(actor))!;
      expect((profile.value as { initial_cut: unknown }).initial_cut).toEqual(origin);
      expect(campaign.verify()).toEqual([]);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });

  it("a valid advance AFTER the whole P0 is not an error: strict replay and reopen still verify, the cut stays the origin, and a retry recovers the original groups", async () => {
    const f = await civicOpening();
    try {
      const built = await sourcedCampaign(f);
      let campaign = built.campaign;
      const origin = originOf(campaign).origin;
      const whole = await built.run().run();
      expect(whole.ok).toBe(true);
      const { target } = await advanceClock(campaign, "tx-after-p0");
      await campaign.close();
      // reopen = strict replay of the history under the trusted admission, then the integrity pass over the retained civic facts
      campaign = await f.openCampaign();
      expect(campaign.verify()).toEqual([]);
      expect(clockOf(campaign)).toEqual(target);
      const actor = built.authored.actorBody.actor_id;
      const profile = campaign.store.getFact(civicInitialProfileKey(actor))!.value as {
        initial_cut: unknown;
      };
      const competence = campaign.store.getFact(
        civicInitialCompetenceKey(CIVIC_P0_INSTITUTION_ID, CIVIC_P0_OFFICE_ID),
      )!.value as { initial_cut: unknown };
      expect(profile.initial_cut).toEqual(origin);
      expect(competence.initial_cut).toEqual(origin);
      expect(profile.initial_cut).not.toEqual(target);
      // an exact retry after the advance replays the original committed groups; nothing is re-initialized
      const head = campaign.store.head();
      const retry = await new CivicP0Conductor(campaign.store, f.civicView(), {
        actor: built.authored.actor.envelope,
        gip: built.authored.gip.envelope,
      }).run();
      expect(retry.ok).toBe(true);
      expect(campaign.store.head().revision).toBe(head.revision);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });

  it("re-derives the origin from the committed records: a missing, shifted, re-governed, foreign or re-versioned witness is refused", async () => {
    const f = await civicOpening();
    try {
      const { campaign, authored } = await sourcedCampaign(f);
      const state = stateOf(campaign);
      const group = civicProfileGroup(authored.actor.envelope, state)!;
      expect(civicStructuralViolation(group, state)).toBeNull();
      const witness = state.facts.get(TEMPORAL_ORIGIN_KEY)!;
      const origin = originOf(campaign);
      const variant = (mutate: (v: typeof origin) => unknown, version = witness.version) => {
        const facts = new Map(state.facts);
        facts.set(TEMPORAL_ORIGIN_KEY, { ...witness, version, value: mutate(origin) as never });
        return civicStructuralViolation(group, { ...state, facts });
      };
      const missing = new Map(state.facts);
      missing.delete(TEMPORAL_ORIGIN_KEY);
      expect(civicStructuralViolation(group, { ...state, facts: missing })?.code).toBe(
        "PREREQUISITE_MISSING",
      );
      expect(variant(() => origin, 2)?.code).toBe("PREREQUISITE_MISSING");
      const shifted = variant((o) => ({
        ...o,
        origin: { ...o.origin, value: o.origin.value + 1 },
      }));
      expect(shifted?.code).toBe("REFERENCE_INVALID");
      expect(shifted?.message).toMatch(/not the origin of this Completion and its Input/);
      expect(
        variant((o) => ({
          ...o,
          governing: { ...o.governing, input: { ...o.governing.input, version: 2 } },
        }))?.code,
      ).toBe("REFERENCE_INVALID");
      expect(
        variant((o) => ({
          ...o,
          governing: {
            ...o.governing,
            completion: { ...o.governing.completion, version: o.governing.completion.version + 1 },
          },
        }))?.code,
      ).toBe("REFERENCE_INVALID");
      expect(variant((o) => ({ ...o, campaign_id: "campaign-elsewhere" }))?.code).toBe(
        "REFERENCE_INVALID",
      );
      expect(variant((o) => ({ ...o, extra: true }))?.code).toBe("PREREQUISITE_MISSING");
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });
});

// ---------------------------------------------------------------------------------------------
// The conductor's authority is the CAMPAIGN'S OWN enrolled admission, never a caller-supplied view or adapter
// ---------------------------------------------------------------------------------------------

describe("ACT-1B / CIVIC-1A P0: no civic step starts on a campaign whose own enrolled custody does not hold the exact pair", () => {
  afterEach(() => vi.restoreAllMocks());

  const snapshot = (campaign: Campaign) => ({
    revision: campaign.store.head().revision,
    keys: campaign.store
      .listFacts()
      .map((x) => x.key)
      .sort(),
  });
  const stagePublication = (campaignId: string, slotKey: string) => {
    const slot = civicSlot(campaignId, CIVIC_P0_OPERATION_STAGE, slotKey);
    return {
      group_id: slot.group_id,
      intent_id: slot.intent_id,
      cause: slot.cause,
      basis: CIVIC_P0_BASIS,
      secrecy: CIVIC_P0_SECRECY,
    };
  };
  const basisKey = (actorId: string) => actorCapabilityBasisKey(actorId, CIVIC_P0_CAPABILITY_ID);
  /** Everything civic that the campaign holds: the profile, the competence, the three foundations, or the capability basis. */
  const civicFacts = (campaign: Campaign) =>
    campaign.store
      .listFacts()
      .filter(
        (x) =>
          (CIVIC_OWNER_FACT.test(x.key) && !x.key.includes("ordinary-")) ||
          x.key.includes("capability-basis/civic-common-language"),
      );
  /** A sound caller-minted view of exactly these receipts: valid signatures, and NOT the campaign's own custody. */
  const callerView = (f: CivicOpening, ...signed: readonly SignedCivicSource<unknown>[]) =>
    fixtureCivicSourceView(
      f.civicSigner.trust,
      signed.map((x) => [x.hash, x.envelope] as const),
    );

  it("refuses at every entry when the enrolled custody is absent or half, however valid the signatures and the caller's own view", async () => {
    const f = await civicOpening();
    try {
      await f.finishOpening();
      let campaign = await f.openCampaign();
      const good = authorCivicSources(campaign.store, f.civicSigner);
      await campaign.close();
      const sources = { actor: good.actor.envelope, gip: good.gip.envelope };
      const own = callerView(f, good.actor, good.gip);

      const cases = [
        { name: "none", held: [], reason: /not an enrolled, authenticated receipt/ },
        { name: "ACT only", held: [good.actor], reason: /pairs with the actor source/ },
        { name: "GIP only", held: [good.gip], reason: /not an enrolled, authenticated receipt/ },
      ] as const;
      for (const c of cases) {
        f.clearCivicCustody();
        f.retain(...c.held);
        campaign = await f.openCampaign();
        const before = snapshot(campaign);
        const run = new CivicP0Conductor(campaign.store, own, sources);
        // the caller's own view is perfectly sound (the signatures and spans pass: this is AUTHORITY_DENIED, not SOURCE_INVALID), yet the
        // campaign's own admission does not enrol the exact receipt, and that is refused at the conductor's entry, before any write
        const entry = run.verifySources();
        expect(entry.ok, c.name).toBe(false);
        if (!entry.ok) {
          expect(entry.error.code, c.name).toBe("AUTHORITY_DENIED");
          expect(entry.error.message, c.name).toMatch(/does not enrol this exact source receipt/);
        }
        const profile = await run.commitProfile();
        expect(profile.ok, c.name).toBe(false);
        if (!profile.ok) {
          expect(profile.error.code, c.name).toBe("AUTHORITY_DENIED");
          expect(profile.error.message, c.name).toMatch(/does not enrol this exact source receipt/);
        }
        // the admission itself, with the conductor out of the picture: the raw P1 group is refused for the exact custody reason
        const rawGroup = civicProfileGroup(good.actor.envelope, stateOf(campaign));
        expect(rawGroup, c.name).not.toBeNull();
        const rawProfile = await campaign.store.commit(rawGroup);
        expect(rawProfile.ok, c.name).toBe(false);
        if (!rawProfile.ok) {
          expect(rawProfile.error.code, c.name).toBe("AUTHORITY_DENIED");
          expect(rawProfile.error.message, c.name).toMatch(c.reason);
        }
        for (const step of [
          () => run.stageFoundations(),
          () => run.commitCompetence(),
          () => run.establishBasis(),
          () => run.run(),
        ]) {
          const refused = await step();
          expect(refused.ok, c.name).toBe(false);
        }
        const stage = await run.stageFoundations();
        const basis = await run.establishBasis();
        if (!stage.ok) expect(stage.error.code, c.name).toBe("AUTHORITY_DENIED");
        if (!basis.ok) expect(basis.error.code, c.name).toBe("AUTHORITY_DENIED");

        // the unmodified adapters, presented with the reserved civic STAGE identities, are refused as well
        const d = good.gipBody.declaration;
        const id = campaign.store.head().campaign_id;
        const rawInstitution = await new GipAdapter(campaign.store).establishInstitution({
          ...stagePublication(id, CIVIC_P0_STAGE_INSTITUTION_SLOT_KEY),
          institution: d.institution,
        });
        expect(rawInstitution.ok, c.name).toBe(false);
        if (!rawInstitution.ok)
          expect(rawInstitution.error.code, c.name).toBe("PREREQUISITE_MISSING");
        const rawBasis = await new NamedActorAdapter(campaign.store).establishCapabilityBasis({
          ...stagePublication(id, CIVIC_P0_BASIS_SLOT_KEY),
          capability: civicCapabilityBasis(good.actor.envelope),
        });
        expect(rawBasis.ok, c.name).toBe(false);
        if (!rawBasis.ok) expect(rawBasis.error.code, c.name).toBe("PREREQUISITE_MISSING");

        // no new civic write of any kind, and the head and every key are exactly as they were
        expect(snapshot(campaign), c.name).toEqual(before);
        expect(civicFacts(campaign), c.name).toEqual([]);
        expect(campaign.verify(), c.name).toEqual([]);

        // an ordinary, unrelated GIP foundation of the same owner is untouched by the reservation
        const ordinary = await new GipAdapter(campaign.store).establishInstitution({
          group_id: `ordinary:g:${c.name}`,
          intent_id: `ordinary:i:${c.name}`,
          cause: `ordinary:cause:${c.name}`,
          basis: "ordinary-source",
          secrecy: "engine-sealed",
          institution: {
            ...d.institution,
            institution_id: `ordinary-institution-${c.name.replace(/ /g, "-")}`,
          },
        });
        expect(ordinary.ok, c.name).toBe(true);
        await campaign.close();
      }
    } finally {
      await f.host.stop();
    }
  });

  it("refuses a pair that is authentic but signed by a different principal than the one this admission enrols", async () => {
    const f = await civicOpening();
    try {
      await f.finishOpening();
      let campaign = await f.openCampaign();
      const enrolled = authorCivicSources(campaign.store, f.civicSigner);
      const stranger = fixtureCivicSigner(CIVIC_CAMPAIGN_ID);
      const foreign = authorCivicSources(campaign.store, stranger);
      await campaign.close();
      expect(foreign.actor.hash).not.toBe(enrolled.actor.hash);
      f.retain(enrolled.actor, enrolled.gip);
      campaign = await f.openCampaign();
      const before = snapshot(campaign);
      const view = fixtureCivicSourceView(stranger.trust, [
        [foreign.actor.hash, foreign.actor.envelope],
        [foreign.gip.hash, foreign.gip.envelope],
      ]);
      const run = new CivicP0Conductor(campaign.store, view, {
        actor: foreign.actor.envelope,
        gip: foreign.gip.envelope,
      });
      // the stranger's signatures and spans are sound in its own view (AUTHORITY_DENIED, not SOURCE_INVALID); this admission enrols another signer
      const entry = run.verifySources();
      expect(entry.ok).toBe(false);
      if (!entry.ok) expect(entry.error.code).toBe("AUTHORITY_DENIED");
      const profile = await run.commitProfile();
      expect(profile.ok).toBe(false);
      if (!profile.ok) expect(profile.error.code).toBe("AUTHORITY_DENIED");
      expect((await run.stageFoundations()).ok).toBe(false);
      expect((await run.establishBasis()).ok).toBe(false);
      expect((await run.run()).ok).toBe(false);
      // mixing the two principals (an enrolled ACT envelope with the stranger's GIP) cannot pair either
      const mixed = new CivicP0Conductor(campaign.store, view, {
        actor: enrolled.actor.envelope,
        gip: foreign.gip.envelope,
      });
      expect((await mixed.run()).ok).toBe(false);
      expect(snapshot(campaign)).toEqual(before);
      expect(civicFacts(campaign)).toEqual([]);

      // the control: the enrolled pair, with its own view, still completes on this very campaign
      const lawful = new CivicP0Conductor(campaign.store, f.civicView(), {
        actor: enrolled.actor.envelope,
        gip: enrolled.gip.envelope,
      });
      expect((await lawful.run()).ok).toBe(true);
      expect(campaign.verify()).toEqual([]);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });

  it("refuses a second receipt that the genuine signer signed but this admission does not enrol, though another enrolled receipt carries identical foundations", async () => {
    const f = await civicOpening();
    try {
      await f.finishOpening();
      let campaign = await f.openCampaign();
      const enrolled = authorCivicSources(campaign.store, f.civicSigner);
      // the SAME signer signs a second, structurally sound GIP source: identical declaration and foundation values, a different envelope
      const sibling = authorCivicSources(campaign.store, f.civicSigner, {
        gip: (body) => {
          body.source_spans = [...body.source_spans].reverse();
        },
      });
      await campaign.close();
      expect(sibling.gip.hash).not.toBe(enrolled.gip.hash);
      expect(sibling.gip.envelope.body.declaration).toEqual(enrolled.gip.envelope.body.declaration);
      f.retain(enrolled.actor, enrolled.gip);
      campaign = await f.openCampaign();
      const before = snapshot(campaign);
      // the caller's own view holds the ACT source and ONLY the sibling: every preflight check passes
      const view = callerView(f, enrolled.actor, sibling.gip);
      const run = new CivicP0Conductor(campaign.store, view, {
        actor: enrolled.actor.envelope,
        gip: sibling.gip.envelope,
      });
      // the ACT receipt is enrolled and the sibling's signature and spans are sound, so the refusal names exactly the GIP receipt
      const entry = run.verifySources();
      expect(entry.ok).toBe(false);
      if (!entry.ok) {
        expect(entry.error.code).toBe("AUTHORITY_DENIED");
        expect((entry.error.details as { operation: string }).operation).toBe(
          sibling.gip.envelope.body.operation,
        );
      }
      const profile = await run.commitProfile();
      expect(profile.ok).toBe(false);
      if (!profile.ok) expect(profile.error.code).toBe("AUTHORITY_DENIED");
      for (const refused of [
        await run.stageFoundations(),
        await run.commitCompetence(),
        await run.establishBasis(),
        await run.run(),
      ])
        expect(refused.ok).toBe(false);
      // not one civic write: the profile, the foundations and everything else are exactly as they were
      expect(snapshot(campaign)).toEqual(before);
      expect(civicFacts(campaign)).toEqual([]);

      // the control: the genuinely enrolled receipt still completes on this same campaign, and an exact retry replays
      const lawful = new CivicP0Conductor(campaign.store, f.civicView(), {
        actor: enrolled.actor.envelope,
        gip: enrolled.gip.envelope,
      });
      expect((await lawful.run()).ok).toBe(true);
      const retry = await lawful.run();
      expect(retry.ok).toBe(true);
      if (retry.ok) expect(retry.value.every((step) => step.status !== "COMMITTED")).toBe(true);
      // and the sibling can never be the competence of this admission afterwards either
      expect((await run.commitCompetence()).ok).toBe(false);
      expect(campaign.verify()).toEqual([]);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });

  it("is bound to its own store: no adapter of another campaign can be supplied, and a store of another campaign refuses the sources", async () => {
    const f = await civicOpening();
    const other = await seededGipCampaign(tempDir(), { canonical: false });
    try {
      await f.finishOpening();
      let campaign = await f.openCampaign();
      const good = authorCivicSources(campaign.store, f.civicSigner);
      await campaign.close();
      f.retain(good.actor, good.gip);
      campaign = await f.openCampaign();
      const sources = { actor: good.actor.envelope, gip: good.gip.envelope };
      const otherBefore = snapshot(other.campaign);

      // a caller that still tries to hand over adapters of ANOTHER campaign: the argument is not read at all
      const Smuggled = CivicP0Conductor as unknown as new (...args: unknown[]) => CivicP0Conductor;
      const smuggled = new Smuggled(campaign.store, f.civicView(), sources, {
        actor: new NamedActorAdapter(other.campaign.store),
        gip: other.gip,
      });
      const done = await smuggled.run();
      expect(done.ok).toBe(true);
      expect(snapshot(other.campaign)).toEqual(otherBefore);
      expect(civicFacts(other.campaign)).toEqual([]);
      expect(civicFacts(campaign).length).toBeGreaterThan(0);
      expect(campaign.verify()).toEqual([]);
      await campaign.close();

      // and the strict campaign's sources, a sound view and a conductor over the OTHER campaign's store write nothing there
      const foreign = new CivicP0Conductor(other.campaign.store, f.civicView(), sources);
      expect(foreign.verifySources().ok).toBe(false);
      expect((await foreign.commitProfile()).ok).toBe(false);
      expect((await foreign.run()).ok).toBe(false);
      expect(snapshot(other.campaign)).toEqual(otherBefore);
    } finally {
      await other.campaign.close();
      await f.host.stop();
    }
  });

  it("starts a stage or basis step only on evidence from its own store that its admission judged the exact predecessor", async () => {
    const f = await civicOpening();
    try {
      await f.finishOpening();
      let campaign = await f.openCampaign();
      const good = authorCivicSources(campaign.store, f.civicSigner);
      await campaign.close();
      f.retain(good.actor, good.gip);
      campaign = await f.openCampaign();
      const sources = { actor: good.actor.envelope, gip: good.gip.envelope };
      const lawful = new CivicP0Conductor(campaign.store, f.civicView(), sources);
      expect((await lawful.commitProfile()).ok).toBe(true);

      // a store that cannot say its own admission rule-checked a group: the conductor must not take any later step on its word
      let attempts = 0;
      const mute = new Proxy(campaign.store, {
        get(target, key) {
          if (key === "ruleCheckedGroupIds") return undefined;
          const value: unknown = Reflect.get(target, key);
          if (key === "commit")
            return (...args: Parameters<typeof target.commit>) => {
              attempts += 1;
              return target.commit(...args);
            };
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      const blind = new CivicP0Conductor(mute, f.civicView(), sources);
      const staged = await blind.stageFoundations();
      expect(staged.ok).toBe(false);
      if (!staged.ok) expect(staged.error.code).toBe("PREREQUISITE_MISSING");
      expect(attempts).toBe(0);
      expect(
        campaign.store.getFact(gipInstitutionIdentityKey(CIVIC_P0_INSTITUTION_ID)),
      ).toBeUndefined();

      // the lawful conductor over the real store proceeds as far as the competence; the blind one still takes no basis step on its word
      expect((await lawful.stageFoundations()).ok).toBe(true);
      expect((await lawful.commitCompetence()).ok).toBe(true);
      const head = campaign.store.head().revision;
      const unjudged = await blind.establishBasis();
      expect(unjudged.ok).toBe(false);
      if (!unjudged.ok) expect(unjudged.error.code).toBe("PREREQUISITE_MISSING");
      expect(attempts).toBe(0);
      expect(campaign.store.head().revision).toBe(head);
      expect(
        campaign.store.getFact(
          actorCapabilityBasisKey(good.actorBody.actor_id, CIVIC_P0_CAPABILITY_ID),
        ),
      ).toBeUndefined();
      expect((await lawful.establishBasis()).ok).toBe(true);
      expect(campaign.verify()).toEqual([]);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });

  it("starts nothing on a store that cannot say its own admission enrols the exact receipts", async () => {
    const f = await civicOpening();
    try {
      await f.finishOpening();
      let campaign = await f.openCampaign();
      const good = authorCivicSources(campaign.store, f.civicSigner);
      await campaign.close();
      f.retain(good.actor, good.gip);
      campaign = await f.openCampaign();
      const sources = { actor: good.actor.envelope, gip: good.gip.envelope };
      let attempts = 0;
      const mute = new Proxy(campaign.store, {
        get(target, key) {
          if (key === "civicSourceEnrolled") return undefined;
          const value: unknown = Reflect.get(target, key);
          if (key === "commit")
            return (...args: Parameters<typeof target.commit>) => {
              attempts += 1;
              return target.commit(...args);
            };
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      const before = snapshot(campaign);
      const blind = new CivicP0Conductor(mute, f.civicView(), sources);
      // the caller's view is sound and the campaign really enrols the pair, but a store that cannot say so proves nothing
      for (const refused of [
        blind.verifySources(),
        await blind.commitProfile(),
        await blind.stageFoundations(),
        await blind.commitCompetence(),
        await blind.establishBasis(),
        await blind.run(),
      ]) {
        expect(refused.ok).toBe(false);
        if (!refused.ok) expect(refused.error.code).toBe("AUTHORITY_DENIED");
      }
      expect(attempts).toBe(0);
      expect(snapshot(campaign)).toEqual(before);
      // the same conductor over the real store proceeds
      expect((await new CivicP0Conductor(campaign.store, f.civicView(), sources).run()).ok).toBe(
        true,
      );
      expect(campaign.verify()).toEqual([]);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });

  it("cannot be entered out of order, by the conductor or by the unmodified adapters carrying the reserved identities", async () => {
    const f = await civicOpening();
    try {
      await f.finishOpening();
      let campaign = await f.openCampaign();
      const good = authorCivicSources(campaign.store, f.civicSigner);
      await campaign.close();
      f.retain(good.actor, good.gip);
      campaign = await f.openCampaign();
      const sources = { actor: good.actor.envelope, gip: good.gip.envelope };
      const d = good.gipBody.declaration;
      const id = campaign.store.head().campaign_id;
      const run = new CivicP0Conductor(campaign.store, f.civicView(), sources);
      const gip = new GipAdapter(campaign.store);
      const actor = new NamedActorAdapter(campaign.store);
      const refusedAt = async (
        code: string,
        label: string,
        attempt: () => Promise<{ ok: boolean; error?: { code: string } }>,
      ) => {
        const before = snapshot(campaign);
        const result = await attempt();
        expect(result.ok, label).toBe(false);
        expect(result.error?.code, label).toBe(code);
        expect(snapshot(campaign), label).toEqual(before);
      };
      const rawInstitution = (
        over: Partial<Record<"group_id" | "intent_id" | "cause", string>> = {},
        value = d.institution,
      ) =>
        gip.establishInstitution({
          ...stagePublication(id, CIVIC_P0_STAGE_INSTITUTION_SLOT_KEY),
          ...over,
          institution: value,
        });
      const rawBasis = () =>
        actor.establishCapabilityBasis({
          ...stagePublication(id, CIVIC_P0_BASIS_SLOT_KEY),
          capability: civicCapabilityBasis(good.actor.envelope),
        });

      // 1. before the profile: the stage and the basis both refuse, through the conductor and through the raw adapters
      await refusedAt("PREREQUISITE_MISSING", "conductor stage before P1", () =>
        run.stageFoundations(),
      );
      await refusedAt("PREREQUISITE_MISSING", "conductor basis before P1", () =>
        run.establishBasis(),
      );
      await refusedAt("PREREQUISITE_MISSING", "raw institution before P1", () => rawInstitution());
      await refusedAt("PREREQUISITE_MISSING", "raw basis before P1", () => rawBasis());

      // 2. the exact lawful profile, then the stage may begin; the basis may not (no competence yet)
      expect((await run.commitProfile()).ok).toBe(true);
      await refusedAt("PREREQUISITE_MISSING", "conductor basis before P2", () =>
        run.establishBasis(),
      );
      await refusedAt("PREREQUISITE_MISSING", "raw basis before P2", () => rawBasis());
      // a reserved identity must carry the EXACT declared value, and may not be partly aliased onto another group
      await refusedAt("VALUE_INVALID", "raw institution with another value", () =>
        rawInstitution({}, { ...d.institution, identity_label: "a different charter" }),
      );
      await refusedAt("KEY_NOT_ADMITTED", "raw institution, group id aliased", () =>
        rawInstitution({ intent_id: "other:i:aliased" }),
      );
      await refusedAt("KEY_NOT_ADMITTED", "raw institution, cause aliased", () =>
        rawInstitution({ cause: "other:cause:aliased" }),
      );
      // the competence needs the foundations it pins
      expect((await run.commitCompetence()).ok).toBe(false);

      // 3. the lawful order completes; exact retries and a reopen keep every fact
      expect((await run.stageFoundations()).ok).toBe(true);
      expect((await run.commitCompetence()).ok).toBe(true);
      expect((await run.establishBasis()).ok).toBe(true);
      const keys = snapshot(campaign).keys;
      const retry = await new CivicP0Conductor(campaign.store, f.civicView(), sources).run();
      expect(retry.ok).toBe(true);
      if (retry.ok) expect(retry.value.every((step) => step.status !== "COMMITTED")).toBe(true);
      expect(snapshot(campaign).keys).toEqual(keys);
      expect(campaign.store.getFact(basisKey(good.actorBody.actor_id))).toBeDefined();
      expect(
        campaign.store.getFact(actorCapabilityKey(good.actorBody.actor_id, CIVIC_P0_CAPABILITY_ID)),
      ).toBeUndefined();
      await campaign.close();
      campaign = await f.openCampaign();
      expect(snapshot(campaign).keys).toEqual(keys);
      expect(campaign.verify()).toEqual([]);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });
});
