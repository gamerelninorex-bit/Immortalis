import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  CIVIC_P0_ACTOR_SLOT_KEY,
  CIVIC_P0_GIP_SLOT_KEY,
  CIVIC_P0_INSTITUTION_ID,
  CivicActorSourceEnvelopeSchema,
  canonicalJson,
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
  civicProfileGroup,
  civicStructuralViolation,
  collectSpans,
  fixtureCivicSourceView,
  type CampaignState,
} from "@immortalis/engine";
import {
  authorCivicSources,
  civicSpan,
  fixtureCivicSigner,
  type CivicAuthoring,
  type SignedCivicSource,
} from "@immortalis/testkit";
import { civicOpening, type CivicOpening } from "../support/civic-opening.ts";
import { LOCALITY_CAMPAIGN } from "../support/locality.ts";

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
    new CivicP0Conductor(
      campaign.store,
      { actor: new NamedActorAdapter(campaign.store), gip: new GipAdapter(campaign.store) },
      f.civicView(),
      { actor, gip },
    );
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
      const wrong = authorCivicSources(campaign.store, fixtureCivicSigner(LOCALITY_CAMPAIGN));
      const stager = authorCivicSources(
        campaign.store,
        fixtureCivicSigner(LOCALITY_CAMPAIGN, "fixture:civic-stager-key"),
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
        new CivicP0Conductor(
          campaign.store,
          { actor: new NamedActorAdapter(campaign.store), gip: new GipAdapter(campaign.store) },
          f.civicView(),
          { actor, gip },
        );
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
          { actor: new NamedActorAdapter(campaign.store), gip: new GipAdapter(campaign.store) },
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
      const adapters = () => ({
        actor: new NamedActorAdapter(campaign.store),
        gip: new GipAdapter(campaign.store),
      });
      const run = new CivicP0Conductor(campaign.store, adapters(), f.civicView(), {
        actor: good.actor.envelope,
        gip: good.gip.envelope,
      });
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

      // production posture: no civic source view is enrolled at all, so history carrying a civic fact is refused outright
      f.clearCivicCustody();
      f.retain(good.actor, good.gip);
      f.enrolCivicView(false);
      const production = await CanonicalCampaign.open(f.dirs.campaignDir);
      expect(production.ok).toBe(false);
      for (const refused of [none, half, production]) {
        expect(refused.ok).toBe(false);
        if (!refused.ok) {
          expect(refused.error.code).toBe("REPLAY_MISMATCH");
          expect(refused.error.message).toContain("AUTHORITY_DENIED");
        }
      }
      // the half-enrolled set trusts P1 (the profile) and refuses the later P2: the verdict is per fact, at its own revision
      if (!none.ok && !half.ok)
        expect((half.error.details as { revision: number }).revision).toBeGreaterThan(
          (none.error.details as { revision: number }).revision,
        );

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
        expect(campaign.store.listFacts().some((x) => x.key.includes("civic-"))).toBe(false);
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
      const run = new CivicP0Conductor(
        campaign.store,
        { actor: new NamedActorAdapter(campaign.store), gip: new GipAdapter(campaign.store) },
        f.civicView(),
        { actor: authored.actor.envelope, gip: authored.gip.envelope },
      );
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
