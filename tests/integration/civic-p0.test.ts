import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CIVIC_INITIAL_FACT_KIND_IDS,
  CIVIC_P0_BASIS,
  CIVIC_P0_CAPABILITY_ID,
  CIVIC_P0_INSTITUTION_ID,
  CIVIC_P0_OFFICE_ID,
  CIVIC_P0_SCOPE_BINDING_ID,
  CIVIC_P0_SECRECY,
  CivicActorSourceEnvelopeSchema,
  CivicInitialCompetenceSchema,
  CivicInitialProfileSchema,
  PLAYER_CHARACTER_BINDING_KEY,
  actorCapabilityBasisKey,
  actorCapabilityKey,
  civicInitialCompetenceKey,
  civicInitialProfileKey,
  gipInstitutionIdentityKey,
  gipOfficeAuthorityLocusKey,
  gipScopeBindingKey,
  pcExistenceContractKey,
  worldLocusKey,
  worldPcLocusCustodyKey,
  worldProfileKey,
} from "@immortalis/contracts";
import {
  CivicP0Conductor,
  civicProfileGroup,
  civicSpanBytes,
  resolveKey,
  type CampaignState,
  type CivicP0Step,
} from "@immortalis/engine";
import {
  CIVIC_CANON,
  CIVIC_CAMPAIGN_ID,
  CIVIC_LOCUS_DESIGNATION,
  CIVIC_LOCUS_ID,
  CIVIC_PC_ID,
  CIVIC_PC_WORDS,
  CIVIC_SOURCE_ACCESS,
  CIVIC_SOURCE_KEY,
  CIVIC_SOURCE_STATEMENT,
  CIVIC_WORLD_ID,
  CIVIC_SEED_BIOGRAPHY,
  CIVIC_SEED_CHARTER,
  CIVIC_SEED_LEAF,
  CIVIC_SEED_PREMISE,
  authorCivicSources,
} from "@immortalis/testkit";
import { civicOpening, type CivicOpening } from "../support/civic-opening.ts";

/** A fact of the civic owner surfaces: the profile, the competence or any GIP foundation (the clearing's own ids are not civic facts). */
const CIVIC_OWNER_FACT = /^(?:actor\/[^/]+\/civic-initial-profile\/v1|gip\/.*)$/;

afterEach(() => vi.restoreAllMocks());

/** Words of the other fixtures' world: the salt marsh, its tides and pans, the stone alcove, the salt-raker. */
const STRAY = /salt|marsh|tide|ashfall|alcove|raker|\bpans?\b|maren|voss/i;

/** An Ed25519 signature or public key in base64: fresh random letters on every run, which can spell a stray word by chance. */
const KEY_MATERIAL = /^(?:[A-Za-z0-9+/]{86}==|MCowBQYDK2VwAyEA[A-Za-z0-9+/]{43}=)$/;

/**
 * What a stored record actually says, for the stray-word search. Signatures and public keys are left out; a base64 payload is read
 * decoded, so the words inside it are searched too. Hex hashes and ids stay: every stray word has a letter that is not a hex digit.
 */
const recordText = (value: unknown): string =>
  JSON.stringify(value, (name, v: unknown) => {
    if (typeof v !== "string") return v;
    if (KEY_MATERIAL.test(v)) return undefined;
    return name.endsWith("_base64") ? Buffer.from(v, "base64").toString("utf8") : v;
  });

type Campaign = Awaited<ReturnType<CivicOpening["openCampaign"]>>;
type Authored = ReturnType<typeof authorCivicSources>;

/** The shipped adapters and conductor over an OPEN campaign, with the receipt view of the CURRENT custody. */
const conductorOf = (f: CivicOpening, campaign: Campaign, authored: Authored) =>
  new CivicP0Conductor(campaign.store, f.civicView(), {
    actor: authored.actor.envelope,
    gip: authored.gip.envelope,
  });

/** The strict original setup, then the two independent signed sources, then a reopen so the admission trusts exactly them. */
async function sourced(f: CivicOpening) {
  await f.finishOpening();
  let campaign = await f.openCampaign();
  const authored = authorCivicSources(campaign.store, f.civicSigner);
  await campaign.close();
  f.retain(authored.actor, authored.gip);
  campaign = await f.openCampaign();
  return { campaign, authored };
}

const stateOf = (campaign: Campaign): CampaignState => {
  const head = campaign.store.head();
  return {
    campaign_id: head.campaign_id,
    revision: head.revision,
    facts: new Map(campaign.store.listFacts().map((x) => [x.key, x] as const)),
  };
};

const steps = (result: {
  readonly ok: boolean;
  readonly value?: CivicP0Step | readonly CivicP0Step[];
}) => (result.value === undefined ? [] : [result.value].flat());

describe("ACT-1B / CIVIC-1A P0: strict setup with the authored seed", () => {
  it("the stray-word search catches a word in what a record says, and not the same letters in a signature or key", () => {
    const signature = `${"A".repeat(40)}Ti4KosaltXD9S${"A".repeat(33)}==`;
    const publicKey = `MCowBQYDK2VwAyEAsalt${"A".repeat(39)}=`;
    expect(recordText({ envelope: { signature }, public_key: publicKey })).not.toMatch(STRAY);
    expect(recordText({ premise: "A clearing beside a salt marsh." })).toMatch(STRAY);
    expect(recordText({ signature: "the salt-raker's mark" })).toMatch(STRAY);
    const payload = Buffer.from('{"note":"the salt pans"}').toString("base64");
    expect(recordText({ raw_response_base64: payload })).toMatch(STRAY);
  });

  it("opens through the actual strict chain with the exact authored seed, one steward leaf, and A distinct from the PC", async () => {
    const f = await civicOpening();
    try {
      const { campaign, authored } = await sourced(f);
      const seed = campaign.store.getFact(worldProfileKey(authored.world))!;
      const value = seed.value as {
        premise: string;
        insertion_supporting_constraints: { aspect: string; statement: string }[];
      };
      expect(value.premise).toBe(CIVIC_SEED_PREMISE);
      const statements = Object.fromEntries(
        value.insertion_supporting_constraints.map((c) => [c.aspect, c.statement]),
      );
      expect(statements["civic-charter"]).toBe(CIVIC_SEED_CHARTER);
      expect(statements["civic-steward-biography"]).toBe(CIVIC_SEED_BIOGRAPHY);
      const completion = authored.completion.value as {
        selection: { actors: { constraints: string[] } };
      };
      expect(completion.selection.actors.constraints).toEqual([CIVIC_SEED_LEAF]);
      // A is DERIVED from the actual Completion; B is the active operative PC; they are two entities
      expect(authored.actorBody.actor_id).not.toBe(authored.pc);
      expect(authored.actorBody.active_pc_id).toBe(authored.pc);
      expect(authored.gipBody.actor_id).toBe(authored.actorBody.actor_id);
      // no civic fact exists before the conductor runs, and the capability key is absent
      expect(campaign.store.listFacts().some((x) => CIVIC_OWNER_FACT.test(x.key))).toBe(false);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });

  it("the accepted original setup reads back as ONE coherent woodlot clearing: canon, locus, finite source, visitor and steward agree, and no other fixture world remains", async () => {
    const f = await civicOpening();
    try {
      const { campaign, authored } = await sourced(f);
      const store = campaign.store;
      const text = (value: unknown) => JSON.stringify(value);
      expect(store.head().campaign_id).toBe(CIVIC_CAMPAIGN_ID);
      // world: the exact canon, premise and the two ratified constraints, in order
      const world = store.getFact(worldProfileKey(CIVIC_WORLD_ID))!.value as {
        world_id: string;
        premise: string;
        reference_causal_basis: { mode: string; established_canon: string };
        insertion_supporting_constraints: { aspect: string; statement: string }[];
      };
      expect(world.world_id).toBe(CIVIC_WORLD_ID);
      expect(world.premise).toBe(CIVIC_SEED_PREMISE);
      expect(world.reference_causal_basis).toEqual({
        mode: "ORIGINAL",
        established_canon: CIVIC_CANON,
      });
      expect(world.insertion_supporting_constraints.map((c) => c.statement)).toEqual([
        CIVIC_SEED_CHARTER,
        CIVIC_SEED_BIOGRAPHY,
      ]);
      // locus: the clearing itself, with nothing else authored into it
      const locus = store.getFact(worldLocusKey(CIVIC_WORLD_ID, CIVIC_LOCUS_ID))!.value as {
        designation: string;
        constraints: unknown[];
      };
      expect(locus.designation).toBe(CIVIC_LOCUS_DESIGNATION);
      expect(locus.constraints).toEqual([]);
      // the ONE finite source: the stacked firewood at that clearing, exactly as authored, under its own source key
      const sources = store
        .listFacts()
        .filter((fact) => (fact.value as { source_key?: string }).source_key === CIVIC_SOURCE_KEY);
      expect(sources.map((fact) => fact.key)).toEqual([
        `world/${CIVIC_WORLD_ID}/source/${CIVIC_SOURCE_KEY}`,
      ]);
      expect(sources[0]!.value).toMatchObject({
        material_class: "split-firewood",
        dimension: "ground-surface",
        depth: "EXACT_FINITE",
        recoverable: { amount: 40, unit: "length" },
        access_facts: [{ ...CIVIC_SOURCE_ACCESS }],
        establishment: {
          kind: "INITIAL_SETTING_FACT",
          quantity: { amount: 40, unit: "length" },
          statement: CIVIC_SOURCE_STATEMENT,
        },
        locality: {
          locus: {
            entity_id: CIVIC_LOCUS_ID,
            fact_key: worldLocusKey(CIVIC_WORLD_ID, CIVIC_LOCUS_ID),
          },
          world: { entity_id: CIVIC_WORLD_ID, fact_key: worldProfileKey(CIVIC_WORLD_ID) },
        },
      });
      // the visitor B: the operative PC of the accepted original, present at THIS clearing in the player's own words
      const binding = store.getFact(PLAYER_CHARACTER_BINDING_KEY)!.value as {
        active_pc: { entity_id: string };
      };
      expect(binding.active_pc.entity_id).toBe(CIVIC_PC_ID);
      expect(authored.pc).toBe(CIVIC_PC_ID);
      const contract = text(store.getFact(pcExistenceContractKey(CIVIC_PC_ID))!.value);
      expect(contract).toContain(CIVIC_PC_WORDS.identity);
      expect(contract).toContain(CIVIC_PC_WORDS.possession);
      expect(text(store.getFact(worldPcLocusCustodyKey(CIVIC_PC_ID))!.value)).toContain(
        CIVIC_LOCUS_ID,
      );
      // the steward A: derived from the Completion that selected exactly the one steward leaf at this clearing
      expect(authored.completion.value).toMatchObject({
        world_id: CIVIC_WORLD_ID,
        locus_id: CIVIC_LOCUS_ID,
        selection: { actors: { constraints: [CIVIC_SEED_LEAF] } },
      });
      // nothing of the other fixtures' world (the salt marsh, its tides and pans, the stone alcove, the salt-raker) survives anywhere
      for (const fact of store.listFacts())
        expect(recordText(fact.value), fact.key).not.toMatch(STRAY);
      for (const key of store.listFacts().map((fact) => fact.key)) expect(key).not.toMatch(STRAY);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });

  it("both signed sources name exact UTF-8 spans of the actual persisted bytes", async () => {
    const f = await civicOpening();
    try {
      const { campaign, authored } = await sourced(f);
      const facts = {
        seed: campaign.store.getFact(worldProfileKey(authored.world))!,
        completion: authored.completion,
      };
      for (const body of [authored.actorBody, authored.gipBody]) {
        expect(body.source_spans.length).toBeGreaterThan(0);
        for (const span of body.source_spans) {
          const bytes = civicSpanBytes(span, facts);
          expect("bytes" in bytes).toBe(true);
          if ("bytes" in bytes) expect(bytes.bytes.length).toBe(span.length_bytes);
        }
      }
      expect(authored.actorBody.operation).not.toBe(authored.gipBody.operation);
      expect(authored.actor.hash).not.toBe(authored.gip.hash);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });
});

describe("ACT-1B / CIVIC-1A P0: construction", () => {
  it("builds P1, the three GIP foundations, P2 and the capability basis in order, with a strict reopen at every owner boundary", async () => {
    const f = await civicOpening();
    try {
      const opened = await sourced(f);
      let campaign = opened.campaign;
      const authored = opened.authored;
      const actorId = authored.actorBody.actor_id;
      const revisions: number[] = [campaign.store.head().revision];
      const before = new Map(campaign.store.listFacts().map((x) => [x.key, x.version] as const));
      const reopen = async () => {
        expect(campaign.verify()).toEqual([]);
        await campaign.close();
        campaign = await f.openCampaign();
        expect(campaign.verify()).toEqual([]);
        revisions.push(campaign.store.head().revision);
      };

      // (iii) P1 — the sealed actor profile — under the Named-Actor owner
      const profile = await conductorOf(f, campaign, authored).commitProfile();
      expect(profile.ok).toBe(true);
      expect(steps(profile).map((s) => [s.step, s.status])).toEqual([["PROFILE", "COMMITTED"]]);
      await reopen();

      // (iv) the three EXISTING GIP foundations through the unmodified adapter, in order
      const stage = await conductorOf(f, campaign, authored).stageFoundations();
      expect(stage.ok).toBe(true);
      expect(steps(stage).map((s) => [s.step, s.status])).toEqual([
        ["INSTITUTION", "COMMITTED"],
        ["OFFICE", "COMMITTED"],
        ["SCOPE_BINDING", "COMMITTED"],
      ]);
      await reopen();

      // (v) P2 — the sealed office competence — over the actual foundation readback
      const competence = await conductorOf(f, campaign, authored).commitCompetence();
      expect(competence.ok).toBe(true);
      expect(steps(competence).map((s) => [s.step, s.status])).toEqual([
        ["COMPETENCE", "COMMITTED"],
      ]);
      await reopen();

      // (vi) the EXISTING capability BASIS only
      const basis = await conductorOf(f, campaign, authored).establishBasis();
      expect(basis.ok).toBe(true);
      expect(steps(basis).map((s) => [s.step, s.status])).toEqual([
        ["CAPABILITY_BASIS", "COMMITTED"],
      ]);
      await reopen();

      // exactly the six constructed facts were added; no setup fact was amended; no clock, capability close, instrument or mandate exists
      const after = new Map(campaign.store.listFacts().map((x) => [x.key, x.version] as const));
      for (const [key, version] of before) expect(after.get(key), key).toBe(version);
      expect([...after.keys()].filter((key) => !before.has(key)).sort()).toEqual(
        [
          civicInitialProfileKey(actorId),
          civicInitialCompetenceKey(CIVIC_P0_INSTITUTION_ID, CIVIC_P0_OFFICE_ID),
          gipInstitutionIdentityKey(CIVIC_P0_INSTITUTION_ID),
          gipOfficeAuthorityLocusKey(CIVIC_P0_INSTITUTION_ID, CIVIC_P0_OFFICE_ID),
          gipScopeBindingKey(
            CIVIC_P0_INSTITUTION_ID,
            CIVIC_P0_OFFICE_ID,
            CIVIC_P0_SCOPE_BINDING_ID,
          ),
          actorCapabilityBasisKey(actorId, CIVIC_P0_CAPABILITY_ID),
        ].sort(),
      );
      // strictly increasing revisions: one committed group per step, nothing else
      for (let i = 1; i < revisions.length; i++)
        expect(revisions[i]!).toBeGreaterThan(revisions[i - 1]!);

      // keyed readback of every constructed fact, through the owner registry
      const readKind = (key: string) => {
        const fact = campaign.store.getFact(key);
        return { fact, kind: resolveKey(key)?.kind };
      };
      const p1 = readKind(civicInitialProfileKey(actorId));
      expect(p1.kind?.id).toBe(CIVIC_INITIAL_FACT_KIND_IDS[0]);
      expect(p1.kind?.owner).toBe("named_actor");
      expect(p1.fact?.owner).toBe("named_actor");
      expect(p1.fact?.version).toBe(1);
      const p1Value = CivicInitialProfileSchema.parse(p1.fact?.value);
      expect(p1Value.actor_id).toBe(actorId);
      expect(p1Value.source).toEqual(authored.actor.envelope);
      expect(CivicActorSourceEnvelopeSchema.parse(p1Value.source)).toEqual(authored.actor.envelope);

      const p2Key = civicInitialCompetenceKey(CIVIC_P0_INSTITUTION_ID, CIVIC_P0_OFFICE_ID);
      const p2 = readKind(p2Key);
      expect(p2.kind?.id).toBe(CIVIC_INITIAL_FACT_KIND_IDS[1]);
      expect(p2.kind?.owner).toBe("gip");
      expect(p2.fact?.owner).toBe("gip");
      const p2Value = CivicInitialCompetenceSchema.parse(p2.fact?.value);
      expect(p2Value.source).toEqual(authored.gip.envelope);
      expect(p2Value.actor_id).toBe(actorId);
      expect(p2Value.target_actor_id).toBe(authored.pc);
      for (const fact of [p1.fact, p2.fact]) {
        expect(fact?.provenance.rule.clause).toMatch(/^CIVIC_P0_/);
      }
      // the foundations are exactly the signed declaration, committed by GIP under its own keys
      const d = authored.gipBody.declaration;
      expect(
        campaign.store.getFact(gipInstitutionIdentityKey(CIVIC_P0_INSTITUTION_ID))?.value,
      ).toEqual(d.institution);
      expect(
        campaign.store.getFact(
          gipOfficeAuthorityLocusKey(CIVIC_P0_INSTITUTION_ID, CIVIC_P0_OFFICE_ID),
        )?.value,
      ).toEqual(d.office);
      expect(
        campaign.store.getFact(
          gipScopeBindingKey(
            CIVIC_P0_INSTITUTION_ID,
            CIVIC_P0_OFFICE_ID,
            CIVIC_P0_SCOPE_BINDING_ID,
          ),
        )?.value,
      ).toEqual(d.scope_binding);
      // the capability BASIS exists; the capability itself (a close) does NOT
      expect(
        campaign.store.getFact(actorCapabilityBasisKey(actorId, CIVIC_P0_CAPABILITY_ID)),
      ).toBeDefined();
      expect(
        campaign.store.getFact(actorCapabilityKey(actorId, CIVIC_P0_CAPABILITY_ID)),
      ).toBeUndefined();
      // sealed publication metadata
      expect(CIVIC_P0_BASIS).toBe("civic-p0-signed-source-v1");
      expect(CIVIC_P0_SECRECY).toBe("engine-sealed");
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });

  it("the whole sequence runs as one conductor and a second run re-presents every committed group, changing nothing", async () => {
    const f = await civicOpening();
    try {
      const opened = await sourced(f);
      let campaign = opened.campaign;
      const authored = opened.authored;
      const first = await conductorOf(f, campaign, authored).run();
      expect(first.ok).toBe(true);
      expect(steps(first).map((s) => [s.step, s.status])).toEqual([
        ["PROFILE", "COMMITTED"],
        ["INSTITUTION", "COMMITTED"],
        ["OFFICE", "COMMITTED"],
        ["SCOPE_BINDING", "COMMITTED"],
        ["COMPETENCE", "COMMITTED"],
        ["CAPABILITY_BASIS", "COMMITTED"],
      ]);
      const head = campaign.store.head();
      const facts = campaign.store.listFacts().map((x) => [x.key, x.version]);

      // an unknown outcome (the caller never saw the result): the same slot is re-presented and replayed, never rebuilt
      const again = await conductorOf(f, campaign, authored).run();
      expect(again.ok).toBe(true);
      expect(steps(again).map((s) => s.status)).toEqual(Array(6).fill("REPLAYED"));
      expect(campaign.store.head()).toEqual(head);
      expect(campaign.store.listFacts().map((x) => [x.key, x.version])).toEqual(facts);

      // strict reopen, then the retry again: still the same committed facts and an empty verification
      await campaign.close();
      campaign = await f.openCampaign();
      expect(campaign.verify()).toEqual([]);
      const reopened = await conductorOf(f, campaign, authored).run();
      expect(reopened.ok).toBe(true);
      expect(steps(reopened).map((s) => s.status)).toEqual(Array(6).fill("REPLAYED"));
      expect(campaign.store.head()).toEqual(head);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });

  it("a different, equally enrolled source for an occupied slot is refused, and at the store it is a conflict, never an amendment", async () => {
    const f = await civicOpening();
    try {
      const opened = await sourced(f);
      let campaign = opened.campaign;
      const authored = opened.authored;
      expect((await conductorOf(f, campaign, authored).run()).ok).toBe(true);
      const head = campaign.store.head();
      // a second, validly signed and structurally sound profile for the same slot (one more goal)
      const other = authorCivicSources(campaign.store, f.civicSigner, {
        actor: (body) => {
          body.declaration.goals = body.declaration.goals.slice(0, 1);
        },
      });
      await campaign.close();
      f.retain(other.actor);
      campaign = await f.openCampaign();
      const conflicting = new CivicP0Conductor(campaign.store, f.civicView(), {
        actor: other.actor.envelope,
        gip: authored.gip.envelope,
      });
      const result = await conflicting.commitProfile();
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe("SOURCE_INVALID");
      // the raw route: the same slot with different bytes is a conflict at the store, never a second version
      const raw = civicProfileGroup(other.actor.envelope, stateOf(campaign));
      expect(raw).not.toBeNull();
      const direct = await campaign.store.commit(raw);
      expect(direct.ok).toBe(false);
      if (!direct.ok) expect(direct.error.code).toBe("INTENT_CONFLICT");
      expect(campaign.store.head()).toEqual(head);
      expect(campaign.verify()).toEqual([]);
      await campaign.close();
    } finally {
      await f.host.stop();
    }
  });
});
