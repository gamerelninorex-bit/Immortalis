// A01: real owner-produced groups, canonical raw admission and verified reopening. No helper-only pass.
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync } from "node:fs";
import { fifthLockJournal, fourthLockJournal } from "../support/gather-others-1-journals.ts";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CANON_WRITE_AUTHORITY,
  FACET_TEMPORAL_COORDINATION,
  OWNER_POPULATION,
  OWNER_TEMPORAL_KERNEL,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  populationCloseKey,
  populationLedgerKey,
  temporalTransactionAuthorityKey,
  type CommitGroup,
  type JournalEntry,
  type ResolutionRequest,
  type TemporalObject,
} from "@immortalis/contracts";
import {
  CANONICAL_OWNER_REGISTRY,
  CanonicalCampaign,
  POPULATION_RULE,
  StageProviderRegistry,
  TemporalCoordinator,
  canonicalAdmission,
  createFileCampaign,
  factKind,
  openFileCampaign,
  populationBarrierEvaluator,
  populationStageProvider,
  stageGroupId,
  stageIntentId,
  transactionAuthorityGroupId,
  transactionAuthorityIntentId,
  transactionCause,
  verifyPopulationIntegrity,
  type CampaignStore,
} from "@immortalis/engine";
import {
  COHORT_BURDEN_L,
  CRITERION_KEY,
  FIXTURE_CAMPAIGN,
  LEDGER_MAIN,
  LEDGER_OTHER,
  POPULATION_FIXTURE_EXTENSION,
  POP_TC,
  POP_TP,
  SYNTH_CRITERION_OWNER,
  SYNTH_CAUSE_OWNER,
  SYNTH_RULE,
  advanceToRequest,
  at,
  criterion,
  popClose1Object,
  popClose2Object,
  populationProviders,
  registerKey,
  temporalPublication,
} from "@immortalis/testkit";
import {
  commitCriterion,
  commitRegister,
  PENDING_ENVELOPE,
  popCoordinator,
  seededPendingConsumer,
  seededPopulationCampaign,
} from "../support/population.ts";
import { codeOf, must } from "../support/temporal.ts";
import { snapshotDir, tempDir } from "../support/tmp.ts";

// Exact policy before A01; an old checkpoint is not evidence that the new rule ran.
const OLD_POLICY =
  "R1-stage-one-v1.1@2026-10-23T09:27:39.157Z+S1-P1@2026-10-23T12:26:49.599Z+GM-INITIAL-BOOTSTRAP-V9@2026-11-01T12:13:53.634Z+C1C2-V0.4@2026-11-03T00:51:23.053Z+INITIAL_LOCALITY_PARSER_V2+INITIAL_LOCALITY_PROVENANCE_V1+MS-SETUP-V08@2026-11-09T00:43:08.394Z+MS_ACTOR_PARSER_V1+ROADBED-FREIGHT-FI@2026-11-13T06:14:52.876Z";
const ledgerKey = populationLedgerKey(LEDGER_MAIN);

/** The real sealed kernel opening, subject to canonical Temporal admission. */
async function openAuthority(
  store: CampaignStore,
  id = "tx-a01",
  target = POP_TP,
  condition: ResolutionRequest["requested"]["condition"] = null,
) {
  const clock = store.getFact(TEMPORAL_STATE_KEY)!;
  const request = { ...advanceToRequest(id, target), requested: { target, condition } };
  await must(
    store.commit({
      campaign_id: FIXTURE_CAMPAIGN,
      group_id: transactionAuthorityGroupId(id),
      intent_id: transactionAuthorityIntentId(id),
      cause: transactionCause(id),
      owner: OWNER_TEMPORAL_KERNEL,
      facet: FACET_TEMPORAL_COORDINATION,
      rule: factKind("temporal_state").rule,
      authority: { ...CANON_WRITE_AUTHORITY },
      reads: [{ key: clock.key, version: clock.version }],
      depends_on: [clock.provenance.group_id],
      writes: [
        {
          key: temporalTransactionAuthorityKey(id),
          owner: OWNER_TEMPORAL_KERNEL,
          facet: FACET_TEMPORAL_COORDINATION,
          expected_version: 0,
          unit: null,
          ...request.publication,
          value: {
            ...request,
            opening: {
              basis_time: TemporalStateSchema.parse(clock.value).canonical_time,
              state_version: clock.version,
            },
          },
        },
      ],
    }),
  );
}

/** Actual Population provider; caller-controlled identity is the attack, not fabricated arithmetic. */
function groupFor(
  store: CampaignStore,
  object = popClose1Object(),
  point = POP_TP,
  tx = "tx-a01",
): CommitGroup {
  const d = object.dependencies[0]!;
  const reads = d.reads.map((r) => {
    const fact = store.getFact(r.source.fact_key)!;
    return {
      fact,
      read: {
        ...r,
        source_basis: { version: fact.version, committed_by: fact.provenance.group_id },
      },
    };
  });
  const prior = new Map(
    d.produces.flatMap((key) => {
      const fact = store.getFact(key);
      return fact ? [[key, fact] as const] : [];
    }),
  );
  const writes = populationStageProvider.compute({
    stage: d.stage,
    produces: d.produces,
    span: {
      from: object.last_resolved_basis,
      to: point,
      elapsed: point.value - object.last_resolved_basis.value,
    },
    reads,
    prior,
  });
  const authority = store.getFact(temporalTransactionAuthorityKey(tx));
  return {
    campaign_id: FIXTURE_CAMPAIGN,
    group_id: stageGroupId(d.stage),
    intent_id: stageIntentId(d.stage),
    cause: transactionCause(tx),
    owner: populationStageProvider.owner,
    facet: populationStageProvider.facet,
    rule: POPULATION_RULE,
    authority: { ...CANON_WRITE_AUTHORITY },
    reads: reads.map(({ fact }) => ({ key: fact.key, version: fact.version })),
    depends_on: [
      ...reads.map(({ fact }) => fact.provenance.group_id),
      ...(authority ? [authority.provenance.group_id] : []),
    ],
    writes: writes.map((w) => ({
      ...w,
      owner: OWNER_POPULATION,
      facet: populationStageProvider.facet,
      expected_version: prior.get(w.key)?.version ?? 0,
    })),
  };
}

const changedDeclaration = (
  change: (d: TemporalObject["dependencies"][number]) => TemporalObject["dependencies"][number],
): TemporalObject => {
  const o = popClose1Object();
  return { ...o, dependencies: [change(o.dependencies[0]!)] };
};

async function refuseWithoutMutation(dir: string, store: CampaignStore, group: CommitGroup) {
  const head = store.head(),
    facts = store.listFacts(),
    bytes = snapshotDir(dir);
  expect(await codeOf(store.commit(group))).not.toBe("OK");
  expect(store.head()).toEqual(head);
  expect(store.listFacts()).toEqual(facts);
  expect(store.lookupReceipt(group.intent_id)).toBeNull();
  expect(snapshotDir(dir)).toEqual(bytes);
}

describe("A01 Population stage admission is independent of an honest coordinator", () => {
  for (const attack of [
    "arbitrary identity",
    "ghost transaction",
    "no authority dependency",
    "wrong target",
    "unreachable condition",
    "unengaged dormant close",
    "skipped earlier close",
    "undeclared result",
    "omitted declared input",
    "omitted cohort write",
    "wrong resolution point",
    "stale opening",
    "closed transaction",
    "missing predecessor",
    "stale read",
    "stale write",
  ] as const) {
    it(`refuses ${attack} atomically`, async () => {
      const dir = tempDir(),
        s = await seededPopulationCampaign(dir),
        store = s.campaign.store;
      if (attack === "closed transaction") {
        await must(
          new TemporalCoordinator(store, new StageProviderRegistry()).advance(
            advanceToRequest("tx-a01", POP_TP),
          ),
        );
      } else if (attack !== "arbitrary identity" && attack !== "ghost transaction") {
        await openAuthority(
          store,
          "tx-a01",
          attack === "wrong target" ? at(110) : at(300),
          attack === "unreachable condition"
            ? {
                kind: "STOP_AFTER_BOUNDARY",
                object_id: "unrelated-object",
                boundary_id: "unrelated-boundary",
              }
            : null,
        );
      }
      if (attack === "stale opening")
        await must(s.coordinator.advance(advanceToRequest("tx-other", at(110))));
      if (attack === "missing predecessor") {
        const original = popClose1Object();
        await must(
          s.coordinator.registerObject({
            ...temporalPublication(99),
            object: {
              ...original,
              object_id: "criterion-producer",
              owning_ref: { owner: SYNTH_CRITERION_OWNER, process_id: "criterion-producer" },
              dependencies: [
                {
                  stage: {
                    causal_process_id: "criterion-producer",
                    owner_operation: { owner: SYNTH_CRITERION_OWNER, operation: "criterion-close" },
                    prospective_result_id: "criterion-at-tp",
                  },
                  reads: [],
                  produces: [CRITERION_KEY],
                  declares_close: null,
                },
              ],
            },
          }),
        );
      }
      let object = popClose1Object();
      if (attack === "unengaged dormant close" || attack === "skipped earlier close")
        object = popClose2Object();
      if (attack === "undeclared result")
        object = changedDeclaration((d) => ({
          ...d,
          stage: { ...d.stage, prospective_result_id: "undeclared" },
        }));
      if (attack === "omitted declared input")
        object = changedDeclaration((d) => ({ ...d, reads: d.reads.slice(0, 1) }));
      if (attack === "omitted cohort write")
        object = changedDeclaration((d) => ({
          ...d,
          produces: d.produces.filter((k) => !k.endsWith(`/cohort/${COHORT_BURDEN_L}`)),
        }));
      const point =
        attack === "wrong resolution point"
          ? at(121)
          : attack === "skipped earlier close"
            ? POP_TC
            : POP_TP;
      if (attack === "wrong resolution point" || attack === "skipped earlier close")
        await commitCriterion(store, 98, point, ["u-1", "u-2", "u-5"]);
      let group = groupFor(store, object, point);
      if (attack === "arbitrary identity")
        group = { ...group, group_id: "forged", intent_id: "forged", cause: "not-a-transaction" };
      if (attack === "no authority dependency")
        group = { ...group, depends_on: group.depends_on.slice(0, -1) };
      if (attack === "stale read") await commitCriterion(store, 99, POP_TP, ["u-1", "u-2", "u-5"]);
      if (attack === "stale write")
        group = {
          ...group,
          writes: group.writes.map((w, i) =>
            i === 0 ? { ...w, expected_version: w.expected_version + 1 } : w,
          ),
        };
      await refuseWithoutMutation(dir, store, group);
      await s.campaign.close();
    });
  }

  it("admits the real declared stage before the global clock advances; exact replay keeps its receipt and changed content conflicts", async () => {
    const dir = tempDir(),
      s = await seededPopulationCampaign(dir),
      store = s.campaign.store;
    await openAuthority(store);
    const group = groupFor(store),
      first = await must(store.commit(group)),
      head = store.head();
    expect(s.coordinator.state()!.value.canonical_time.value).toBe(100);
    expect(s.campaign.verify()).toEqual([]);
    expect(await must(store.commit(group))).toEqual({ receipt: first.receipt, replayed: true });
    expect(await codeOf(store.commit({ ...group, cause: "changed-content" }))).toBe(
      "INTENT_CONFLICT",
    );
    expect(store.head()).toEqual(head);
    await s.campaign.close();
    const re = await must(CanonicalCampaign.open(dir, { extension: POPULATION_FIXTURE_EXTENSION }));
    expect(re.store.lookupReceipt(group.intent_id)).toEqual(first.receipt);
    expect(await must(re.store.commit(group))).toEqual({ receipt: first.receipt, replayed: true });
    const recovered = await must(
      popCoordinator(re.store).advance(advanceToRequest("tx-a01", POP_TP)),
    );
    // The raw opening uses a different request target only in negative cases; this one is exact.
    expect(recovered.adopted).toContainEqual(popClose1Object().dependencies[0]!.stage);
    expect(re.store.getFact(ledgerKey)!.version).toBe(2);
    await re.close();
  });

  it("preserves a real condition-bounded transaction without using its requested horizon as stage identity", async () => {
    const dir = tempDir(),
      s = await seededPopulationCampaign(dir);
    const object = popClose1Object();
    const request = advanceToRequest("tx-condition", at(300));
    const result = await must(
      s.coordinator.advance({
        ...request,
        requested: {
          ...request.requested,
          condition: {
            kind: "STOP_AFTER_BOUNDARY",
            object_id: object.object_id,
            boundary_id: object.next_boundary!.boundary_id,
          },
        },
      }),
    );
    expect(result.transaction.outcome.stop_reason).toBe("CONDITION_SATISFIED");
    expect(result.transaction.stages[0]!.stage).toEqual(object.dependencies[0]!.stage);
    expect(s.campaign.verify()).toEqual([]);
    await s.campaign.close();
    const re = await must(CanonicalCampaign.open(dir, { extension: POPULATION_FIXTURE_EXTENSION }));
    expect(re.verify()).toEqual([]);
    await re.close();
  });

  for (const mode of ["AS-OF-NOW", "AS-OF-DECLARED-CLOSE"] as const) {
    it(`preserves a genuinely committed engaged ${mode} source predecessor through strict reopen`, async () => {
      const key = mode === "AS-OF-NOW" ? CRITERION_KEY : registerKey(LEDGER_MAIN);
      const owner = mode === "AS-OF-NOW" ? SYNTH_CRITERION_OWNER : SYNTH_CAUSE_OWNER;
      const operation = { owner, operation: "a01-source-close" };
      const sourceStage = {
        causal_process_id: "a01-source",
        owner_operation: operation,
        prospective_result_id: "source-result",
      };
      const basis = { name: "a01-source-close", producer: operation };
      const ordinary = changedDeclaration((d) => ({
        ...d,
        reads: d.reads.map((r) =>
          r.source.fact_key === key && mode === "AS-OF-DECLARED-CLOSE"
            ? { ...r, mode, close_basis: basis }
            : r,
        ),
      }));
      const dir = tempDir(),
        s = await seededPopulationCampaign(dir, { ordinaryObject: ordinary }),
        store = s.campaign.store;
      const source = store.getFact(key)!;
      await must(
        s.coordinator.registerObject({
          ...temporalPublication(99),
          object: {
            ...popClose1Object(),
            object_id: "a01-source-object",
            owning_ref: { owner, process_id: "a01-source" },
            dependencies: [
              {
                stage: sourceStage,
                reads: [],
                produces: [key],
                declares_close: { name: basis.name },
              },
            ],
          },
        }),
      );
      const providers = populationProviders();
      providers.register({
        owner,
        facet: source.facet,
        operation: operation.operation,
        rule: SYNTH_RULE,
        compute: () => [
          {
            key,
            value: source.value,
            unit: source.unit,
            basis: source.basis,
            secrecy: source.secrecy,
          },
        ],
      });
      const result = await must(
        new TemporalCoordinator(store, providers, populationBarrierEvaluator).advance(
          advanceToRequest("tx-source-predecessor", POP_TP),
        ),
      );
      expect(result.rejections).toEqual([]);
      expect(result.transaction.stages.map((s) => s.stage)).toEqual([
        sourceStage,
        ordinary.dependencies[0]!.stage,
      ]);
      expect(
        store
          .committedGroup(stageIntentId(ordinary.dependencies[0]!.stage))!
          .reads.find((r) => r.key === key)!.version,
      ).toBe(source.version + 1);
      const head = store.head();
      await s.campaign.close();
      const strict = await must(
        openFileCampaign(dir, { audit: true, admission: canonicalAdmission }),
      );
      expect(verifyPopulationIntegrity(strict)).toEqual([]);
      expect(strict.head()).toEqual(head);
      await strict.close();
      const verified = await must(
        CanonicalCampaign.open(dir, { extension: POPULATION_FIXTURE_EXTENSION }),
      );
      expect(verified.verify()).toEqual([]);
      await verified.close();
    });
  }

  it("preserves two ordered closes of one ledger inside one open transaction, including strict historical replay", async () => {
    const dir = tempDir(),
      s = await seededPopulationCampaign(dir),
      store = s.campaign.store;
    await commitRegister(store, 10, [PENDING_ENVELOPE()]);
    const operation = { owner: SYNTH_CRITERION_OWNER, operation: "a01-sequential-criteria" };
    for (const [name, point] of [
      ["first", POP_TP],
      ["later", POP_TC],
    ] as const) {
      const object = popClose1Object();
      await must(
        s.coordinator.registerObject({
          ...temporalPublication(name === "first" ? 98 : 99),
          object: {
            ...object,
            object_id: `a01-criterion-${name}`,
            owning_ref: { owner: SYNTH_CRITERION_OWNER, process_id: `a01-criterion-${name}` },
            next_boundary: { boundary_id: `a01-criterion-${name}`, at: point },
            invalidators: [],
            dependencies: [
              {
                stage: {
                  causal_process_id: `a01-criterion-${name}`,
                  owner_operation: operation,
                  prospective_result_id: `criterion-${name}`,
                },
                reads: [],
                produces: [CRITERION_KEY],
                declares_close: null,
              },
            ],
          },
        }),
      );
    }
    const source = store.getFact(CRITERION_KEY)!;
    const providers = populationProviders();
    providers.register({
      owner: source.owner,
      facet: source.facet,
      operation: operation.operation,
      rule: SYNTH_RULE,
      compute: (input) => [
        {
          key: CRITERION_KEY,
          value: criterion(
            input.span.to,
            input.stage.prospective_result_id === "criterion-first"
              ? ["u-1", "u-2", "u-5"]
              : ["u-1", "u-3", "u-5"],
          ) as never,
          unit: source.unit,
          basis: source.basis,
          secrecy: source.secrecy,
        },
      ],
    });
    const request = advanceToRequest("tx-two-closes", POP_TC);
    const done = await must(
      new TemporalCoordinator(store, providers, populationBarrierEvaluator).advance(request),
    );
    expect(done.rejections).toEqual([]);
    expect(
      done.transaction.stages.filter((r) => r.stage.owner_operation.owner === OWNER_POPULATION),
    ).toHaveLength(2);
    expect(store.getFact(ledgerKey)!.version).toBe(3);
    expect(s.campaign.verify()).toEqual([]);
    const head = store.head();
    await s.campaign.close();
    const strict = await must(
      openFileCampaign(dir, { audit: true, admission: canonicalAdmission }),
    );
    expect(strict.head()).toEqual(head);
    expect(verifyPopulationIntegrity(strict)).toEqual([]);
    await strict.close();
    const verified = await must(
      CanonicalCampaign.open(dir, { extension: POPULATION_FIXTURE_EXTENSION }),
    );
    expect(
      (
        await must(
          new TemporalCoordinator(verified.store, providers, populationBarrierEvaluator).advance(
            request,
          ),
        )
      ).replayed,
    ).toBe(true);
    expect(verified.store.head()).toEqual(head);
    await verified.close();
  });
});

describe("A01 preserves pre-S-4 records and post-S-4 seeds independently", () => {
  // Captured by the disposable baseline source investigation, before any implementation edits.
  const golden = {
    ordinary: [
      "6101bfd0fcd5ac37887f19853400b7dabd3f3e397381d544b9901de8e545df91",
      "dfbd13d02efeaa703922eefcc97a3eec400ea176bbb7029608f45314a96de819",
    ],
    pcb: [
      "710e868d55b2882cc7656b5e4989be194ee0b47db3869a3281081ec0c50bbced",
      "76eecf5e73f095143d8fe3d96ed7ffb5b6c380f4cc52017404b3c31fe0dabc8a",
    ],
    interrupted: [
      "793fd9f8eb36783193e1e99f5fa119d7e51fac62ba072b53acaa4dc2ded7fee6",
      "6528409b884cfdb634e188c458011e58c1bcce72c121e9b80d6aba1b989666ed",
    ],
  };
  for (const mode of ["ordinary", "pcb", "interrupted"] as const) {
    it(`preserves the retained pre-S-4 ${mode} package and every original receipt without re-citing or backfilling`, async () => {
      const dir = tempDir();
      cpSync(join(import.meta.dirname, "../fixtures/r02-a01-pre-s4", mode), dir, {
        recursive: true,
      });
      mkdirSync(join(dir, "history"), { recursive: true });
      const journal = readFileSync(join(dir, "journal.jsonl"));
      const entries = entriesOf(dir);
      const c = await must(
        CanonicalCampaign.open(dir, { extension: POPULATION_FIXTURE_EXTENSION }),
      );
      expect([c.store.head().state_sha256, c.store.head().journal_head_sha256]).toEqual(
        golden[mode],
      );
      expect(c.verify()).toEqual([]);
      expect(c.standingInstructionLedger(c.binding()!.value.active_pc.entity_id)).toBeUndefined();
      for (const e of entries) expect(c.store.lookupReceipt(e.group.intent_id)).toEqual(e.receipt);
      await c.close();
      expect(readFileSync(join(dir, "journal.jsonl"))).toEqual(journal);
      const re = await must(
        CanonicalCampaign.open(dir, { extension: POPULATION_FIXTURE_EXTENSION }),
      );
      expect([re.store.head().state_sha256, re.store.head().journal_head_sha256]).toEqual(
        golden[mode],
      );
      if (mode === "interrupted") {
        const resumed = await must(
          popCoordinator(re.store).advance(advanceToRequest("tx-baseline-interrupted", POP_TP)),
        );
        expect(resumed.adopted).toContainEqual(popClose1Object().dependencies[0]!.stage);
        expect(re.store.getFact(ledgerKey)!.version).toBe(2);
        expect(re.verify()).toEqual([]);
      }
      await re.close();
    });
  }

  // Independently measured on pristine merged main bdc46e7: S-4 adds a ledger and cites its binding rule.
  // These new-seed identities do not replace the old goldens checked against retained packages above.
  // F-014B A0 (declared re-pin): a NEW campaign's journal head commits to the build's spec identity (file-package.ts passes
  // `spec_lock_sha256` into the genesis), and A0's two additive lock rows changed that identity. The canonical STATE hashes below are
  // exactly the ones measured on main (the seeds' state is unchanged); only the three journal heads were re-measured at the A0 head.
  // The retained pre-S-4 packages above are old journals and keep their original goldens.
  // The ACT-1A.1 lock changes the journal chain of new seeds again. The A0 heads are
  // retained at 5d52b82 in this test, and the Population state hashes remain identical.
  const act1a1Golden = {
    ordinary: [
      "ed7f4c62d0e4958b89cce8800d46125fc06eed81110636dd1ef3c8ed5f93db8e",
      "c81cf5f93c32569de399226d0c64809f428e3ebc2b573116c5fbef1bdd6329bf",
    ],
    pcb: [
      "8a5a1de9c255d364117c9576aba2ad6af0d2849c49f6a46a0183be34409cd028",
      "e920010d8656e5068abfe227f564ed0bcb4d26e8af408325f23708daeaba78c5",
    ],
    interrupted: [
      "b863a5e1945c9ae735cc30daa88580b0edd8aa3d067f7f0b945f90acc5b22507",
      "debdcd1a2e0b3150840fb75aa297db4c12a0b83494ea67cb6495588369347688",
    ],
  };
  // SET-1-R1's additive lock changes the genesis digest and the chain of new seeds. These
  // journal heads were measured on the SET-1-R1 build. The ACT-1A.1 state pins still apply.
  const set1R1Golden = {
    ordinary: [
      act1a1Golden.ordinary[0],
      "e4aa7cace6abc3dcd47fcdec84c6348ed85ff18a84d2e812e132e8c6dcbc01e9",
    ],
    pcb: [act1a1Golden.pcb[0], "c67eb446f2ef9fe90c295d5dcdbca27a09aebb99b4b552e1f7bd0fe628f12991"],
    interrupted: [
      act1a1Golden.interrupted[0],
      "e25c9d537c302f1d94bb4781dc41556521bfe5a316b0dbbb842453b431f04407",
    ],
  };
  // ACT-1B / CIVIC-1A P0's third additive lock changes the genesis digest and the chain of new seeds once more (a new campaign's genesis
  // commits to the build's spec identity). The canonical STATE hashes are exactly the ACT-1A.1 ones (the seeds' state is unchanged: only the
  // three journal heads move); the heads below were measured on the P0 build and the SET-1-R1 heads above are retained as history.
  const currentGolden = {
    ordinary: [
      act1a1Golden.ordinary[0],
      "79ff4d52a4c2bcdb2f5bb5ef4dfaf8607c77ac64ed6b8724e116f12fbdfec379",
    ],
    pcb: [act1a1Golden.pcb[0], "1a9e6025c7bb33a3070a4e1a3a213c951d415519ede544fa84890d7f1dd7f973"],
    interrupted: [
      act1a1Golden.interrupted[0],
      "40e2f57cb02c7520a090fa22563c6502b88153e87e4c497c8aee18513b84193c",
    ],
  };
  // T-ACT2-R1: a new custody-policy campaign names the policy in its genesis and writes `temporal_custody` into every successor entry
  // (`null` while nothing stands, the projection while a first-stage opening is held); the entry hash commits to it, so the three journal
  // heads move once more while the canonical STATE hashes do not. The R1 heads below are NOT replaced by an observation: the derivation
  // helpers state the hash rules themselves (no engine code) and the test (1) re-chains the SAME groups and receipts under the
  // predecessor encoding, which must reproduce the P0 head above exactly, (2) re-chains them under the R1 encoding, which must reproduce
  // the pinned R1 head, and (3) re-derives every stored projection from the journal's own groups (identities, hashes, count, ordered
  // accumulator where the group itself carries its stage key). The consumer's accumulator needs the stage record's key (which lives in
  // state, not in its group) and is proven in t-act2-r1-custody.test.ts instead.
  const CUSTODY_DOMAIN = "immortalis/t-act2-r1/custody-accumulator/v1";
  const canonicalOf = (v: unknown): string =>
    v === null || typeof v !== "object"
      ? JSON.stringify(v)
      : Array.isArray(v)
        ? `[${v.map(canonicalOf).join(",")}]`
        : `{${Object.keys(v)
            .sort()
            .map((k) => `${JSON.stringify(k)}:${canonicalOf((v as Record<string, unknown>)[k])}`)
            .join(",")}}`;
  const shaText = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex");
  const sha = (v: unknown): string => shaText(canonicalOf(v));
  const manifestOfDir = (dir: string): Record<string, unknown> =>
    JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as Record<string, unknown>;
  const genesisOf = (dir: string, custody: boolean) => {
    const m = manifestOfDir(dir);
    return {
      format: m.format,
      format_version: m.genesis_format_version,
      campaign_id: m.campaign_id,
      spec_identity: m.spec_identity,
      compatibility: m.compatibility,
      created_with: m.created_with,
      ...(custody ? { custody_policy: m.custody_policy } : {}),
    };
  };
  /** the head of the chain of these groups and receipts under the predecessor (no policy, no field) or the R1 encoding */
  const rechain = (
    dir: string,
    encoding: "predecessor" | "r1",
    fourth?: ReturnType<typeof fourthLockJournal>,
  ): string => {
    const genesis = genesisOf(dir, encoding === "r1");
    let prev = sha(fourth ? { ...genesis, spec_identity: fourth.spec_identity } : genesis);
    for (const e of fourth?.entries ?? entriesOf(dir))
      prev = sha({
        revision: e.revision,
        prev_sha256: prev,
        group: e.group,
        receipt: e.receipt,
        ...(encoding === "r1" ? { temporal_custody: e.temporal_custody } : {}),
      });
    return prev;
  };
  const foldStage = (accumulator: string, stage: unknown, ref: unknown): string =>
    shaText(`${CUSTODY_DOMAIN}\0${accumulator}\0${canonicalOf({ stage, ref })}`);
  const stageKeyOf = (group: CommitGroup): unknown => {
    for (const w of group.writes) {
      const v = w.value as { close_stage?: unknown } | null;
      if (v && typeof v === "object" && "close_stage" in v) return v.close_stage;
    }
    return undefined;
  };
  /** every non-null projection must be exactly what the committed groups prove */
  const expectProjectionsProved = (dir: string): number => {
    const entries = entriesOf(dir);
    const byGroup = new Map(entries.map((e) => [e.group.group_id, e] as const));
    let proved = 0;
    entries.forEach((e, i) => {
      const t = e.temporal_custody;
      expect(t === null || typeof t === "object").toBe(true);
      if (t === null || t === undefined) return;
      proved++;
      const tx = t.transaction_id;
      const authority = byGroup.get(`transaction-authority-group:${tx}`)!;
      expect(t.authority).toEqual({
        key: `temporal/transaction-authority/${tx}`,
        group_id: authority.group.group_id,
        intent_id: authority.group.intent_id,
        group_sha256: sha(authority.group),
      });
      expect(t.latest).toEqual({
        group_id: e.group.group_id,
        intent_id: e.group.intent_id,
        revision: e.revision,
        group_sha256: sha(e.group),
      });
      expect(t.stationary_pc).toBeNull();
      expect(byGroup.get(t.clock.group_id)).toBeDefined();
      const earlier = i > 0 ? entries[i - 1]!.temporal_custody : null;
      const held =
        earlier && earlier.transaction_id === tx && earlier.clock.version === t.clock.version
          ? earlier
          : null;
      expect(t.count).toBe(held ? held.count + 1 : 1);
      expect(t.first).toEqual(held ? held.first : t.latest);
      const key = stageKeyOf(e.group);
      if (key !== undefined)
        expect(t.accumulator).toBe(
          foldStage(held ? held.accumulator : shaText(`${CUSTODY_DOMAIN}\0origin`), key, t.latest),
        );
    });
    return proved;
  };
  const r1Golden = {
    ordinary: [
      act1a1Golden.ordinary[0],
      "3d3576a3e04e510e61e0e4ab2f0ba0981f954f265078a9c3eecc8d99450450e3",
    ],
    pcb: [act1a1Golden.pcb[0], "52a0c0ddeb38ea29f7ec591d8ae6f1425f5164d6b41a207eee7dadb74da66cfe"],
    interrupted: [
      act1a1Golden.interrupted[0],
      "55d92950d1be55413402762fcc321d05df44472362cd1d468e051c2b100af215",
    ],
  };
  const fourthLockHead = {
    ordinary: "d206da3f719566cd1aa29461fe9d41fc47c841c2a4e38c9d1722c0df78f87b2d",
    pcb: "b3da0e3a33f846421aeae55d9bc5d324719db25980f640cde0a5e2ea7e1a267d",
    interrupted: "c9a0c7765cc5a24f8ff886d167e3bd40ba0c042ac4e9f0c72d57f31a8d45e41d",
  };
  const fourthLockPredecessorEncodingHead = {
    ordinary: "59b7b2d4a75aa7ec9ca08de4032c5fa67db825dba353b6c5f5242e833fa481a1",
    pcb: "23265abccf3ae8a60eb4980752af50b2c60ed0a7569889513e1439af9df085c6",
    interrupted: "81d2701725a753481c8669740cd3b3031334bcd8761de7e002aba5ca504f0194",
  };
  const fifthLockHead = {
    ordinary: "334536507ea09266ae4df1832cede0dc563af472c2f7d09bbb11417250848db1",
    pcb: "b125d24c47e34ab6178535e2ccdf7f73ae9e61f1cc845e925a667aae47546fb5",
    interrupted: "b46c404ac2840937a1ad0319a90408a1531660acd152775e2d7a2dc19641b157",
  };
  const sixthLockHead = {
    ordinary: "c555b8c9a2c06b85e40926fb6ea3e8b15e09844245feb21e75d81fc6ee0c1aaa",
    pcb: "7fc3a86448f1fe9a1205ffdc37b9c534df34027cf0ec6c303687c3c6b3e7e66a",
    interrupted: "87a5164be4f4c33294afa32bb6a97c99e90e6b7df896b27d84d6d029a84d6653",
  };
  const fifthLockPredecessorEncodingHead = {
    ordinary: "b132a262bb2c9a5aae447f1f2ceae0b98534bc4a7472b48c848f4f8f2b84fec1",
    pcb: "0937529a15ed7cab102b6c8b4ac4bfc4dd4f57fc6d4a3573d100b2a1fb69de51",
    interrupted: "89614096bf52919a2e6822076902b244a24226e7f4e694a13a66485c5bed0816",
  };
  for (const mode of ["ordinary", "pcb", "interrupted"] as const) {
    it(`preserves the post-S-4 ${mode} canonical seed under the current lock`, async () => {
      const dir = tempDir(),
        s = mode === "pcb" ? await seededPendingConsumer(dir) : await seededPopulationCampaign(dir);
      if (mode === "interrupted") {
        const store = s.campaign.store;
        const interrupted = new Proxy(store, {
          get(target, key) {
            if (key === "commit")
              return async (group: CommitGroup) => {
                const result = await target.commit(group);
                if (group.owner === OWNER_POPULATION && result.ok)
                  throw new Error("interrupted after Population commit");
                return result;
              };
            const value: unknown = Reflect.get(target, key);
            return typeof value === "function" ? value.bind(target) : value;
          },
        });
        await expect(
          popCoordinator(interrupted).advance(advanceToRequest("tx-baseline-interrupted", POP_TP)),
        ).rejects.toThrow("interrupted after Population commit");
      } else
        await must(
          s.coordinator.advance(
            advanceToRequest(
              mode === "pcb" ? "tx-consumer-1" : "tx-baseline-ordinary",
              mode === "pcb" ? POP_TC : POP_TP,
            ),
          ),
        );
      const head = s.campaign.store.head();
      expect([head.state_sha256, head.journal_head_sha256]).toEqual([
        r1Golden[mode][0],
        sixthLockHead[mode],
      ]);
      const fifthJournal = fifthLockJournal(dir);
      expect(fifthJournal.entries.at(-1)?.entry_sha256).toBe(fifthLockHead[mode]);
      const fourthJournal = fourthLockJournal(dir);
      expect(fourthJournal.entries.at(-1)?.entry_sha256).toBe(fourthLockHead[mode]);
      expect(head.journal_head_sha256).not.toBe(r1Golden[mode][1]);
      expect(rechain(dir, "predecessor", fourthJournal)).toBe(
        fourthLockPredecessorEncodingHead[mode],
      );
      expect(rechain(dir, "predecessor", fifthJournal)).toBe(
        fifthLockPredecessorEncodingHead[mode],
      );
      expect(rechain(dir, "r1")).toBe(head.journal_head_sha256);
      expect(expectProjectionsProved(dir)).toBe(mode === "pcb" ? 3 : 1);
      expect(head.journal_head_sha256).not.toBe(currentGolden[mode][1]);
      expect(head.journal_head_sha256).not.toBe(act1a1Golden[mode][1]);
      expect(head.journal_head_sha256).not.toBe(set1R1Golden[mode][1]);
      expect(s.campaign.verify()).toEqual([]);
      const entries = entriesOf(dir),
        journal = readFileSync(join(dir, "journal.jsonl"));
      await s.campaign.close();
      const re = await must(
        CanonicalCampaign.open(dir, { extension: POPULATION_FIXTURE_EXTENSION }),
      );
      for (const e of entries) expect(re.store.lookupReceipt(e.group.intent_id)).toEqual(e.receipt);
      expect(re.store.head().state_sha256).toBe(head.state_sha256);
      if (mode === "interrupted") {
        const recovered = await must(
          popCoordinator(re.store).advance(advanceToRequest("tx-baseline-interrupted", POP_TP)),
        );
        expect(recovered.adopted).toContainEqual(popClose1Object().dependencies[0]!.stage);
        expect(re.store.getFact(ledgerKey)!.version).toBe(2);
      } else expect(readFileSync(join(dir, "journal.jsonl"))).toEqual(journal);
      await re.close();
    });
  }
});

const entriesOf = (dir: string): JournalEntry[] =>
  readFileSync(join(dir, "journal.jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s) as JournalEntry);

/** Reconstruct an earlier policy's package, with real groups/receipts and optional bounded corruption. */
async function oldPolicyCopy(source: string, badFirstClose: boolean, checkpoint: boolean) {
  const dir = tempDir();
  const store = await must(
    createFileCampaign(dir, {
      campaignId: FIXTURE_CAMPAIGN,
      buildId: "pop-seed",
      owners: new Map([...CANONICAL_OWNER_REGISTRY, ...POPULATION_FIXTURE_EXTENSION.owners]),
      admission: {
        historyVerificationId: OLD_POLICY,
        check: () => null,
        verifyHistorical: () => null,
      },
    }),
  );
  const renamed = new Map<string, string>();
  let changed = false;
  for (const e of entriesOf(source)) {
    let text = JSON.stringify(e.group);
    for (const [old, next] of renamed) text = text.replaceAll(old, next);
    let group = JSON.parse(text) as CommitGroup;
    if (
      badFirstClose &&
      !changed &&
      group.owner === OWNER_POPULATION &&
      group.writes.some((w) => w.key === populationCloseKey(LEDGER_MAIN))
    ) {
      group = { ...group, cause: "transaction:ghost" };
      changed = true;
    }
    const { receipt } = await must(store.commit(group));
    renamed.set(e.receipt.group_sha256, receipt.group_sha256);
  }
  if (checkpoint)
    for (let i = 0; i < 130; i++) await commitRegister(store, 1000 + i, [], LEDGER_OTHER);
  const head = store.head(),
    facts = store.listFacts();
  await store.close();
  return { dir, head, facts };
}

describe("A01 historical authority is checked at each incremental pre-state", () => {
  it("fails closed when a loaded Population history has no owner-rule verification evidence", async () => {
    const dir = tempDir(),
      s = await seededPopulationCampaign(dir);
    await must(s.coordinator.advance(advanceToRequest("tx-unverified", POP_TP)));
    await s.campaign.close();
    const store = await must(openFileCampaign(dir, { audit: true }));
    expect(
      verifyPopulationIntegrity(store).some((v) =>
        v.message.includes("no current historical-verification or admission evidence"),
      ),
    ).toBe(true);
    await store.close();
  });

  it("continues a held same-basis Population boundary across restart, strict replay and verified reopen", async () => {
    const dir = tempDir(),
      s = await seededPopulationCampaign(dir);
    await must(s.coordinator.advance(advanceToRequest("tx-pop-1", POP_TP)));
    await commitRegister(s.campaign.store, 10, [PENDING_ENVELOPE()]);
    const request = advanceToRequest("tx-held", POP_TC);
    const held = await must(s.coordinator.advance(request));
    expect(held.transaction.outcome.stop_reason).toBe("DEPENDENCY_UNRESOLVED");
    await s.campaign.close();
    const re = await must(CanonicalCampaign.open(dir, { extension: POPULATION_FIXTURE_EXTENSION }));
    await commitCriterion(re.store, 11, POP_TC, ["u-1", "u-3", "u-5"]);
    const continuing = { ...request, transaction_id: "tx-continued", continues: "tx-held" };
    const done = await must(popCoordinator(re.store).advance(continuing));
    expect(done.transaction.outcome.stop_reason).toBe("TARGET_REACHED");
    expect(re.store.getFact(ledgerKey)!.version).toBe(3);
    const head = re.store.head();
    await re.close();
    const strict = await must(
      openFileCampaign(dir, { audit: true, admission: canonicalAdmission }),
    );
    expect(strict.head()).toEqual(head);
    expect(verifyPopulationIntegrity(strict)).toEqual([]);
    await strict.close();
    const verified = await must(
      CanonicalCampaign.open(dir, { extension: POPULATION_FIXTURE_EXTENSION }),
    );
    expect((await must(popCoordinator(verified.store).advance(continuing))).replayed).toBe(true);
    expect(verified.store.head()).toEqual(head);
    expect(verified.verify()).toEqual([]);
    await verified.close();
  });

  for (const checkpoint of [false, true]) {
    it(`refuses an earlier bad close hidden by a later lawful PCB-01 close (${checkpoint ? "checkpoint" : "strict journal"})`, async () => {
      const original = tempDir(),
        s = await seededPendingConsumer(original);
      await must(s.coordinator.advance(advanceToRequest("tx-consumer-1", POP_TC)));
      await s.campaign.close();
      const saved = await oldPolicyCopy(original, true, checkpoint);
      expect(
        saved.facts.find((f) => f.key === populationCloseKey(LEDGER_MAIN))!.provenance.cause,
      ).toBe("transaction:tx-consumer-1");
      const before = snapshotDir(saved.dir);
      const r = await CanonicalCampaign.open(saved.dir, {
        extension: POPULATION_FIXTURE_EXTENSION,
      });
      if (r.ok) await r.value.close();
      expect(r).toMatchObject({ ok: false, error: { code: "REPLAY_MISMATCH" } });
      expect(snapshotDir(saved.dir)).toEqual(before);
    });
  }

  it("changes the historical policy identity and preserves lawful old checkpoint facts, journal bytes, digests and every original receipt", async () => {
    expect(canonicalAdmission.historyVerificationId).not.toBe(OLD_POLICY);
    const original = tempDir(),
      s = await seededPendingConsumer(original);
    await must(s.coordinator.advance(advanceToRequest("tx-consumer-1", POP_TC)));
    await s.campaign.close();
    const saved = await oldPolicyCopy(original, false, true),
      entries = entriesOf(saved.dir);
    const journal = readFileSync(join(saved.dir, "journal.jsonl"));
    for (const audit of [false, true, false]) {
      const store = await must(
        openFileCampaign(saved.dir, { admission: canonicalAdmission, audit }),
      );
      expect(store.head()).toEqual(saved.head);
      expect(store.listFacts()).toEqual(saved.facts);
      expect(verifyPopulationIntegrity(store)).toEqual([]);
      for (const e of entries) expect(store.lookupReceipt(e.group.intent_id)).toEqual(e.receipt);
      const stage = entries.find(
        (e) =>
          e.group.owner === OWNER_POPULATION &&
          e.group.writes.some((w) => w.key === populationCloseKey(LEDGER_MAIN)),
      )!;
      expect(await must(store.commit(stage.group))).toEqual({
        receipt: stage.receipt,
        replayed: true,
      });
      await store.close();
      expect(readFileSync(join(saved.dir, "journal.jsonl"))).toEqual(journal);
    }
    const re = await must(
      CanonicalCampaign.open(saved.dir, { extension: POPULATION_FIXTURE_EXTENSION }),
    );
    expect(re.verify()).toEqual([]);
    await re.close();
  }, 30_000);
});
