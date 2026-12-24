/**
 * E-O2 on reopen (brief v2 section 6). A forger (the store's generic checks only, an admission that permits everything) writes
 * what real admission would refuse; the unmodified testkit-enrolled canonical admission then reopens it. "replay" cases fail
 * strict replay at the forged entry's own revision with the owner rule's own code; "warm" cases open over a checkpoint that
 * already trusts the forgery, so only integrity can see it. Real strict setups; the host and runners are scripted doubles.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  ACCESS_CLASS_ACTOR_ACCESSIBLE,
  logisticsCommitmentKey,
  LogisticsCommitmentSchema,
  PLAYER_CHOICE_AUTHORITY,
  PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION,
  worldCorridorKey,
  refereeDecisionCause,
  refereeDecisionGroupId,
  refereeDecisionIntentId,
  refereeDecisionKey,
  setupAcquisitionKey,
  setupEarnedPlaceKey,
  setupPlaceCorrespondenceKey,
  worldPcLocusCustodyKey,
  worldSourceConditionKey,
  WorldSourceConditionSchema,
  type CommitGroup,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  EPISTEMIC_SETUP_RULE,
  openFileCampaign,
  ProductionAdapter,
  SourceDrawdownAdapter,
  storeBindings,
  TemporalCoordinator,
} from "@immortalis/engine";
import {
  bindTrustedConfirmedPcCorridorRelocationContext,
  commitConfirmedPcCorridorRelocation,
} from "@immortalis/protocol";
import {
  basisInput,
  drawdownAdvanceRequest,
  drawdownProviders,
  drawdownPublication,
  drawdownRequest,
  prodAdvanceRequest,
  prodPublication,
  PRODUCTION_FIXTURE_EXTENSION,
  requestGroup,
  reserveRawInput,
  SRC_REQ_1,
  startExtractionInput,
  temporalPublication,
} from "@immortalis/testkit";
import {
  E_OWNER_V2_CHECKPOINT_SEGMENT,
  T_ACT2_V1_CHECKPOINT_SEGMENT,
} from "../../packages/engine/src/owners/admission.ts";
import { FORCE_1A_CHECKPOINT_SEGMENT } from "../support/force-1a-scoped-deltas.ts";
import {
  absentAt,
  at,
  BAD_HASH,
  deliveredOf,
  dropDependency,
  lawfulGroup,
  LOCUS_ID,
  NEW_LOCUS_ID,
  NEW_SOURCE_KEY,
  omit,
  outcomeGroup,
  PC_ID,
  pinOfValue,
  recognitionGroup,
  refsOf,
  repin,
  retarget,
  second,
  set,
  setupWithAcquisition,
  STEPS,
  WORLD_ID,
  valueOf,
  withheld,
  without,
  withValue,
  withWrite,
  type RecordOptions,
  type Step,
  type Value,
} from "../support/e-o2-contexts.ts";
import {
  coldOpen,
  earnCheckpoint,
  forceCommit,
  manifestOf,
  openPermissive,
  openSetup,
  rebuild,
  unrelatedCommit,
  type StrictSetup,
} from "../support/e-o1b-contexts.ts";
import { movementProviders } from "../support/pc-movement.ts";
import { RELOCATION_MATERIAL } from "../support/protocol-relocation.ts";
import { must } from "../support/temporal.ts";

vi.setConfig({ testTimeout: 120_000 });

let placed: StrictSetup;
let plain: StrictSetup;
let current: StrictSetup;
beforeAll(async () => {
  placed = await setupWithAcquisition({ destination: true });
  plain = await setupWithAcquisition({});
  current = await setupWithAcquisition({
    link: { locusId: LOCUS_ID, additionalLocalityId: "f".repeat(32) },
  });
}, 600_000);

type Edit = (g: CommitGroup) => CommitGroup;
type Case = readonly [name: string, code: string, edit: Edit];

/** The lawful earlier steps under real admission, then the edited group forced by the permissive writer. */
async function forged(source: StrictSetup, step: Step, edit: Edit, options: RecordOptions = {}) {
  const { copy, campaign } = await at(source, step, options);
  const group = edit(lawfulGroup(copy, campaign, step, options));
  const revision = campaign.store.head().revision + 1;
  await campaign.close();
  await forceCommit(copy, group);
  return { twin: copy, revision, group };
}

async function refusedInReplay(twin: StrictSetup, code: string, revision: number) {
  const reopened = await coldOpen(twin);
  if (reopened.ok) await reopened.value.close();
  expect(reopened).toMatchObject({
    ok: false,
    error: {
      code: "REPLAY_MISMATCH",
      message: `entry fails historical verification: ${code}`,
      details: { revision },
    },
  });
}

const run = async (source: StrictSetup, step: Step, [, code, edit]: Case, options = {}) => {
  const { twin, revision } = await forged(source, step, edit, options);
  await refusedInReplay(twin, code, revision);
};

const value =
  (change: (v: Value) => unknown): Edit =>
  (g) =>
    withValue(g, change);
const under =
  (owner: string): Edit =>
  (g) => ({ ...withWrite(g, { owner, facet: owner }), owner, facet: owner });
/** Every record's own shape, as replay alone judges it: no registry, schema or lifecycle check runs there. */
function shape(step: Step): Case[] {
  return [
    ["a second write", "VALUE_INVALID", (g) => second(step, g)],
    ["an extra field", "VALUE_INVALID", set({ extra: true })],
    ["a missing field", "VALUE_INVALID", value((v) => omit(v, "campaign_id"))],
    ["another campaign", "REFERENCE_INVALID", set({ campaign_id: "campaign-other" })],
    ["unsealed", "VALUE_INVALID", (g) => withWrite(g, { secrecy: ACCESS_CLASS_ACTOR_ACCESSIBLE })],
    [
      "another governing rule",
      "REFERENCE_INVALID",
      (g) => ({
        ...g,
        rule: step === "outcome" ? { ...g.rule, clause: "another clause" } : EPISTEMIC_SETUP_RULE,
      }),
    ],
    [
      "another owner writing the key",
      "KEY_NOT_ADMITTED",
      step === "outcome"
        ? (g) => ({
            ...withWrite(g, { owner: "world_state", facet: "world_locus" }),
            owner: "world_state",
            facet: "world_locus",
          })
        : under("epistemic_access"),
    ],
    [
      "a key of another character",
      step === "recognition" ? "REFERENCE_INVALID" : "VALUE_INVALID",
      (g) =>
        withWrite(g, {
          key:
            step === "recognition"
              ? refereeDecisionKey(BAD_HASH)
              : g.writes[0]!.key.replace(`/pc/${PC_ID}/`, "/pc/pc-other/"),
        }),
    ],
    [
      "no dependency on the latest predecessor",
      "REFERENCE_INVALID",
      (g) =>
        dropDependency(
          g,
          step === "correspondence"
            ? pinOfValue(g, "acquisition").group_id
            : step === "recognition"
              ? pinOfValue(g, "correspondence").group_id
              : pinOfValue(g, "recognition").group_id,
        ),
    ],
    [
      "acquisition read omitted",
      "REFERENCE_INVALID",
      (g) => without(g, (k) => k === setupAcquisitionKey(PC_ID)),
    ],
  ];
}

describe("control: the three lawful groups forced the same way reopen, and integrity accepts them", () => {
  it.each(STEPS)("destination: %s", async (step) => {
    const { twin } = await forged(placed, step, (g) => g);
    const reopened = await coldOpen(twin);
    expect(reopened, JSON.stringify(reopened.ok ? null : reopened.error)).toMatchObject({
      ok: true,
    });
    if (!reopened.ok) return;
    expect(reopened.value.verify()).toEqual([]);
    await reopened.value.close();
  });
});

describe("case 4, replay: the shape of each record (destination)", () => {
  for (const step of STEPS)
    it.each(shape(step))(`${step}: %s`, async (...c) => run(placed, step, c));

  it.each([
    [
      "both correspondence and absence",
      value((v) => ({ ...v, absence: absentAt(placed, "PLACE_NOT_ESTABLISHED") })),
    ],
    ["neither", value((v) => omit(v, "correspondence"))],
  ])("recognition: %s", async (name, edit) =>
    run(placed, "recognition", [name, "VALUE_INVALID", edit]),
  );

  it.each(STEPS)("%s: an overwrite at expected_version 1", async (step) => {
    const { copy, campaign } = await at(placed, step);
    const group = lawfulGroup(copy, campaign, step);
    const revision = campaign.store.head().revision + 2;
    await campaign.close();
    await forceCommit(copy, group, {
      ...withWrite(group, { expected_version: 1 }),
      group_id: "e-o2-test:again",
      intent_id: "e-o2-test:again-intent",
    });
    await refusedInReplay(copy, "VALUE_INVALID", revision);
  });
});

describe("case 2, replay: a closed cut (destination)", () => {
  it.each(STEPS)("%s after an unrelated commit", async (step) => {
    const { copy, campaign } = await at(placed, step);
    const group = lawfulGroup(copy, campaign, step);
    await unrelatedCommit(campaign);
    const revision = campaign.store.head().revision + 1;
    await campaign.close();
    await forceCommit(copy, group);
    await refusedInReplay(copy, "REFERENCE_INVALID", revision);
  });
});

describe("cases 3 and 5, replay: predecessors, pins and the place (destination)", () => {
  const correspondence: Case[] = [
    [
      "acquisition pin hash",
      "REFERENCE_INVALID",
      (g) => repin(g, "acquisition", { group_sha256: BAD_HASH }),
    ],
    [
      "locus pin hash",
      "REFERENCE_INVALID",
      (g) => repin(g, "locus_commit", { group_sha256: BAD_HASH }),
    ],
    [
      "source pin hash",
      "REFERENCE_INVALID",
      (g) => repin(g, "source_commit", { group_sha256: BAD_HASH }),
    ],
    ["an altered locus_id", "REFERENCE_INVALID", set({ locus_id: "locus-elsewhere" })],
    [
      "an altered locality id",
      "REFERENCE_INVALID",
      set({ additional_locality_id: "c".repeat(32) }),
    ],
    ["source read omitted", "REFERENCE_INVALID", (g) => without(g, (k) => k.includes("/source/"))],
    ["another world in the value alone", "VALUE_INVALID", set({ world_id: "world-other" })],
    [
      "another world, key and value",
      "REFERENCE_INVALID",
      (g) =>
        withWrite(set({ world_id: "world-other" })(g), {
          key: setupPlaceCorrespondenceKey("world-other", PC_ID),
        }),
    ],
  ];
  it.each(correspondence)("correspondence: %s", async (...c) => run(placed, "correspondence", c));

  const outcome: Case[] = [
    [
      "ruling pin hash",
      "REFERENCE_INVALID",
      (g) => repin(g, "recognition", { group_sha256: BAD_HASH }),
    ],
    [
      "acquisition pin hash",
      "REFERENCE_INVALID",
      (g) => repin(g, "acquisition", { group_sha256: BAD_HASH }),
    ],
    [
      "correspondence pin hash",
      "REFERENCE_INVALID",
      (g) => repin(g, "correspondence", { group_sha256: BAD_HASH }),
    ],
    ["another recognition identity", "REFERENCE_INVALID", set({ recognition_id: BAD_HASH })],
    ["another earned identity", "VALUE_INVALID", set({ earned_place_id: BAD_HASH })],
    ["another place", "VALUE_INVALID", set({ locus_id: "locus-elsewhere" })],
    ["another world", "REFERENCE_INVALID", set({ world_id: "world-other" })],
  ];
  it.each(outcome)("outcome: %s", async (...c) => run(placed, "outcome", c));

  it("outcome: no ruling behind it", async () => {
    const source = await at(placed, "outcome");
    const built = outcomeGroup(source.campaign).group;
    await source.campaign.close();
    const { copy, campaign } = await at(placed, "recognition");
    const group = retarget(built, campaign);
    const revision = campaign.store.head().revision + 1;
    await campaign.close();
    await forceCommit(copy, group);
    await refusedInReplay(copy, "REFERENCE_INVALID", revision);
  });

  it("outcome: a verdict the game master did not rule", async () => {
    const source = await at(placed, "outcome");
    const recognised = outcomeGroup(source.campaign).group;
    await source.campaign.close();
    const { copy, campaign } = await at(placed, "recognition");
    const cited = [deliveredOf(campaign, true).context.statement.ref];
    const ruled = recognitionGroup(campaign, { answer: withheld("REFERENT_AMBIGUOUS", cited) });
    await campaign.store.commit(ruled.group);
    const built = outcomeGroup(campaign).group;
    const group = withValue(built, (v) => ({
      ...valueOf(recognised),
      recognition: v["recognition"],
      acquisition: v["acquisition"],
      correspondence: ruled.record.correspondence,
    }));
    const revision = campaign.store.head().revision + 1;
    await campaign.close();
    await forceCommit(copy, group);
    await refusedInReplay(copy, "VALUE_INVALID", revision);
  });
});

const refs = (change: (r: Value[]) => unknown) =>
  value((v) => ({
    ...v,
    input: { ...(v["input"] as Value), refs: change((v["input"] as { refs: Value[] }).refs) },
  }));

describe("case 8, replay: the recognition record (destination)", () => {
  const cases: Case[] = [
    ["RECOGNIZED with a ground", "VALUE_INVALID", set({ ground: "REFERENT_AMBIGUOUS" })],
    ["WITHHELD without a ground", "VALUE_INVALID", set({ verdict: "WITHHELD" })],
    ["a forged ref version", "REFERENCE_INVALID", refs((r) => [r[0], { ...r[1], version: 2 }])],
    [
      "a forged ref group",
      "REFERENCE_INVALID",
      refs((r) => [r[0], { ...r[1], group_id: "e-o2-test:nothing" }]),
    ],
    ["a missing ref", "VALUE_INVALID", refs((r) => [r[0]])],
    ["an extra ref", "VALUE_INVALID", refs((r) => [...r, r[0]])],
    [
      "a wrong digest",
      "REFERENCE_INVALID",
      value((v) => ({ ...v, input: { ...(v["input"] as Value), digest: BAD_HASH } })),
    ],
    [
      "a wrong task id",
      "REFERENCE_INVALID",
      (g) => ({
        ...withWrite(set({ task_id: BAD_HASH })(g), { key: refereeDecisionKey(BAD_HASH) }),
        group_id: `referee:group:v1:${BAD_HASH}`,
        intent_id: `referee:intent:v1:${BAD_HASH}`,
        cause: `referee:decision:v1:${BAD_HASH}`,
      }),
    ],
    ["another group identity", "REFERENCE_INVALID", (g) => ({ ...g, group_id: "e-o2-test:other" })],
    [
      "an extra read",
      "REFERENCE_INVALID",
      (g) => ({ ...g, reads: [...g.reads, { key: worldPcLocusCustodyKey(PC_ID), version: 1 }] }),
    ],
    [
      "an extra dependency",
      "REFERENCE_INVALID",
      (g) => ({ ...g, depends_on: [...g.depends_on, g.depends_on[0]!] }),
    ],
    [
      "a missing contract read",
      "REFERENCE_INVALID",
      (g) => without(g, (k) => k.includes("existence-contract")),
    ],
    [
      "a missing acquisition dependency",
      "REFERENCE_INVALID",
      (g) => dropDependency(g, refsOf(g)[0]!.group_id),
    ],
    [
      "another authority",
      "VALUE_INVALID",
      value((v) => ({ ...v, authority: { ...(v["authority"] as Value), role: "role.player" } })),
    ],
    [
      "correspondence pin hash",
      "REFERENCE_INVALID",
      (g) => repin(g, "correspondence", { group_sha256: BAD_HASH }),
    ],
    [
      "a forged absence for an eligible place",
      "REFERENCE_INVALID",
      value((v) => ({
        ...omit(v, "correspondence"),
        absence: absentAt(placed, "PLACE_NOT_ESTABLISHED"),
        verdict: "WITHHELD",
        ground: "NO_CORRESPONDENCE",
      })),
    ],
  ];
  it.each(cases)("%s", async (...c) => run(placed, "recognition", c));

  it("plain: a swapped reason", async () => {
    const options = { absence: absentAt(plain, "PLACE_NOT_ESTABLISHED") };
    const swapped = value((v) => ({
      ...v,
      absence: { ...(v["absence"] as Value), reason: "PLACE_IS_CURRENT_LOCUS" },
    }));
    await run(plain, "recognition", ["", "REFERENCE_INVALID", swapped], options);
  });

  it("plain: RECOGNIZED with no correspondence", async () => {
    const options = { absence: absentAt(plain, "PLACE_NOT_ESTABLISHED") };
    const claimed = set({ verdict: "RECOGNIZED", ground: null });
    await run(plain, "recognition", ["", "VALUE_INVALID", claimed], options);
  });

  const custodyKey = worldPcLocusCustodyKey(PC_ID);
  it.each([
    ["read", (g: CommitGroup) => without(g, (k) => k === custodyKey)],
    ["dependency", (g: CommitGroup) => ({ ...g, depends_on: g.depends_on.slice(0, -1) })],
  ])("current: a missing custody %s", async (_, edit) => {
    const options = { absence: absentAt(current, "PLACE_IS_CURRENT_LOCUS") };
    await run(current, "recognition", ["", "REFERENCE_INVALID", edit], options);
  });
});

/** A warm open: the checkpoint already trusts the forged entry under the current verifier identity. */
async function refusedByIntegrity(
  step: Step,
  edit: Edit,
  message: string,
  source = placed,
  options: RecordOptions = {},
) {
  const { twin, group } = await forged(source, step, edit, options);
  await earnCheckpoint(twin, placed.admission().checkpointVerifierId!);
  const opened = await coldOpen(twin);
  if (opened.ok) await opened.value.close();
  expect(opened).toMatchObject({ ok: false, error: { code: "CANON_INTEGRITY" } });
  if (opened.ok) return;
  const { violations } = opened.error.details as {
    violations: { key: string; message: string }[];
  };
  // the finding must be the forged record's own, not a neighbour's
  const own = violations.filter((v) => v.key === group.writes[0]!.key);
  expect(own.map((v) => v.message)).toContain(message);
}

const epistemic = (step: Step) =>
  step === "outcome"
    ? [setupAcquisitionKey(PC_ID), setupEarnedPlaceKey(PC_ID)]
    : [setupAcquisitionKey(PC_ID)];

describe("case 12, warm: broken pins where the campaign holds no other epistemic fact (destination)", () => {
  it.each(STEPS)("control: a warm open over the lawful %s is accepted", async (step) => {
    const { twin, group } = await forged(placed, step, (g) => g);
    await earnCheckpoint(twin, placed.admission().checkpointVerifierId!);
    const opened = await coldOpen(twin);
    expect(opened, JSON.stringify(opened.ok ? null : opened.error)).toMatchObject({ ok: true });
    if (!opened.ok) return;
    const held = opened.value.store.listFacts().filter((f) => f.owner === "epistemic_access");
    expect(held.map((f) => f.key).sort()).toEqual(epistemic(step).sort());
    expect(opened.value.store.getFact(group.writes[0]!.key)).toBeDefined();
    await opened.value.close();
  });

  const correspondenceName = "setup correspondence";
  const outcomeName = "setup outcome";
  const cases: [Step, string, Edit, string][] = [
    [
      "correspondence",
      "the acquisition pin",
      (g) => repin(g, "acquisition", { group_sha256: BAD_HASH }),
      "the correspondence does not pin the acquisition commit",
    ],
    [
      "correspondence",
      "the locus pin",
      (g) => repin(g, "locus_commit", { group_sha256: BAD_HASH }),
      "the correspondence does not pin the locus establishment commit",
    ],
    [
      "correspondence",
      "the source pin",
      (g) => repin(g, "source_commit", { group_sha256: BAD_HASH }),
      "the correspondence does not pin the source establishment commit",
    ],
    [
      "correspondence",
      "the seal",
      (g) => withWrite(g, { secrecy: ACCESS_CLASS_ACTOR_ACCESSIBLE }),
      `a persisted ${correspondenceName} carries the engine-sealed access class`,
    ],
    [
      "correspondence",
      "the record's campaign",
      set({ campaign_id: "campaign-other" }),
      `a ${correspondenceName} is at the key of its character, in its own campaign`,
    ],
    [
      "correspondence",
      "the governing rule",
      (g) => ({ ...g, rule: EPISTEMIC_SETUP_RULE }),
      `a ${correspondenceName} was committed alone, under its own governing-rule citation`,
    ],
    [
      "recognition",
      "the correspondence pin",
      (g) => repin(g, "correspondence", { group_sha256: BAD_HASH }),
      "the recognition record does not pin its correspondence commit",
    ],
    [
      "recognition",
      "the digest",
      value((v) => ({ ...v, input: { ...(v["input"] as Value), digest: BAD_HASH } })),
      "the input digest is not that of the delivered context",
    ],
    [
      "recognition",
      "the refs",
      refs((r) => [r[0], { ...r[1], version: 2 }]),
      "the input refs do not name a committed Existence Contract version",
    ],
    [
      "recognition",
      "the seal",
      (g) => withWrite(g, { secrecy: ACCESS_CLASS_ACTOR_ACCESSIBLE }),
      "a persisted setup recognition carries the engine-sealed access class",
    ],
    [
      "recognition",
      "the record's campaign",
      set({ campaign_id: "campaign-other" }),
      "a setup recognition records this campaign only",
    ],
    [
      "recognition",
      "the authority",
      value((v) => ({ ...v, authority: { ...(v["authority"] as Value), role: "role.player" } })),
      "a record carries role.gm + permission.rule.adjudicate",
    ],
    [
      "recognition",
      "the governing rule",
      (g) => ({ ...g, rule: EPISTEMIC_SETUP_RULE }),
      "the record carries the governing citation of its own operation",
    ],
    [
      "recognition",
      "the contract",
      set({ extra: true }),
      "a setup recognition satisfies its record contract",
    ],
    [
      "recognition",
      "the commit identity",
      (g) => ({ ...g, group_id: "e-o2-test:other" }),
      "the record was committed under the deterministic identities of its task",
    ],
    [
      "outcome",
      "the ruling pin",
      (g) => repin(g, "recognition", { group_sha256: BAD_HASH }),
      "the outcome does not pin the recognition ruling of this setup cut",
    ],
    [
      "outcome",
      "the acquisition pin",
      (g) => repin(g, "acquisition", { group_sha256: BAD_HASH }),
      "the outcome does not pin the acquisition commit",
    ],
    [
      "outcome",
      "the seal",
      (g) => withWrite(g, { secrecy: ACCESS_CLASS_ACTOR_ACCESSIBLE }),
      `a persisted ${outcomeName} carries the engine-sealed access class`,
    ],
    [
      "outcome",
      "the governing rule",
      (g) => ({ ...g, rule: { ...g.rule, clause: "another clause" } }),
      `a ${outcomeName} was committed alone, under its own governing-rule citation`,
    ],
  ];
  it.each(cases)("%s: %s", async (step, _, edit, message) =>
    refusedByIntegrity(step, edit, message),
  );

  // values that stay well formed and keyed consistently, so only the pinned-evidence check can see them
  const otherWorld = "world-other";
  const retask: Edit = (g) => ({
    ...withWrite(set({ task_id: BAD_HASH })(g), { key: refereeDecisionKey(BAD_HASH) }),
    group_id: refereeDecisionGroupId(BAD_HASH),
    intent_id: refereeDecisionIntentId(BAD_HASH),
    cause: refereeDecisionCause(BAD_HASH),
  });
  const further: [Step, string, Edit, string][] = [
    [
      "correspondence",
      "the world",
      (g) =>
        withWrite(set({ world_id: otherWorld })(g), {
          key: setupPlaceCorrespondenceKey(otherWorld, PC_ID),
        }),
      "the correspondence names another world than its acquisition",
    ],
    [
      "recognition",
      "the world",
      set({ world_id: otherWorld }),
      "the recognition record names another world than its acquisition",
    ],
    ["recognition", "the task", retask, "the task identity is not the one this setup cut derives"],
    [
      "recognition",
      "the statement's version",
      refs((r) => [{ ...r[0], version: 2 }, r[1]]),
      "the input refs are not exactly the two delivered sources at their committed versions",
    ],
    [
      "recognition",
      "the answer's pairing",
      set({ verdict: "WITHHELD", ground: "NO_CORRESPONDENCE", cited: [] }),
      "with a correspondence, WITHHELD rests on REFERENT_AMBIGUOUS or ESTABLISHED_INCOMPATIBILITY",
    ],
    [
      "outcome",
      "the world",
      set({ world_id: otherWorld }),
      "the outcome names another world than its acquisition",
    ],
    [
      "outcome",
      "the recognition identity",
      set({ recognition_id: BAD_HASH }),
      "the recognition identity is not the one this setup cut derives",
    ],
  ];
  // records that disagree with their own key, owner or commit
  further.push(
    [
      "correspondence",
      "a key that is not its record's",
      set({ pc_id: "pc-other" }),
      "a setup correspondence is at the key of its character, in its own campaign",
    ],
    [
      "outcome",
      "a key that is not its record's",
      set({ pc_id: "pc-other" }),
      "a setup outcome is at the key of its character, in its own campaign",
    ],
    [
      "recognition",
      "a key that is not its task's",
      set({ task_id: BAD_HASH }),
      "a record is at the key its task identity derives",
    ],
    ["recognition", "the owner", under("epistemic_access"), "a record carries the referee owner"],
    [
      "recognition",
      "a second write in its commit",
      (g) => second("recognition", g),
      "the committing group is in the journal and writes only this record",
    ],
  );
  it.each(further)("%s: %s", async (step, _, edit, message) =>
    refusedByIntegrity(step, edit, message),
  );

  // two forged records: the earlier one is wrong but consistently keyed, the later one pins exactly what was committed
  const behind: [Step, Step, string, Edit, "correspondence" | "recognition", string][] = [
    [
      "correspondence",
      "recognition",
      "the pinned correspondence is another campaign's",
      set({ campaign_id: "campaign-other" }),
      "correspondence",
      "the recognition record does not pin its correspondence commit",
    ],
    [
      "correspondence",
      "recognition",
      "the pinned correspondence cites another rule",
      (g) => ({ ...g, rule: EPISTEMIC_SETUP_RULE }),
      "correspondence",
      "the recognition record does not pin its correspondence commit",
    ],
    [
      "recognition",
      "outcome",
      "the pinned ruling cites another rule",
      (g) => ({ ...g, rule: EPISTEMIC_SETUP_RULE }),
      "recognition",
      "the outcome does not pin the recognition ruling of this setup cut",
    ],
    [
      "recognition",
      "outcome",
      "the pinned ruling is about another world",
      set({ world_id: "world-other" }),
      "recognition",
      "the pinned ruling is about another character or world",
    ],
  ];
  it.each(behind)("%s behind %s: %s", async (earlier, later, _, edit, pin, message) => {
    const first = await at(placed, earlier);
    const wrong = edit(lawfulGroup(first.copy, first.campaign, earlier));
    await first.campaign.close();
    const lawful = await at(placed, later);
    const following = lawfulGroup(lawful.copy, lawful.campaign, later);
    await lawful.campaign.close();
    const store = await openPermissive(first.copy);
    await must(store.commit(wrong));
    const { group_sha256 } = store.lookupReceipt(wrong.intent_id)!;
    await must(store.commit(repin(following, pin, { group_sha256 })));
    await store.close();
    await earnCheckpoint(first.copy, placed.admission().checkpointVerifierId!);
    const opened = await coldOpen(first.copy);
    if (opened.ok) await opened.value.close();
    expect(opened).toMatchObject({ ok: false, error: { code: "CANON_INTEGRITY" } });
    if (opened.ok) return;
    const { violations } = opened.error.details as { violations: { message: string }[] };
    expect(violations.map((v) => v.message)).toContain(message);
  });

  it("correspondence: the acquisition behind it names another campaign", async () => {
    const lawful = await at(placed, "correspondence");
    const following = lawfulGroup(lawful.copy, lawful.campaign, "correspondence");
    await lawful.campaign.close();
    let intent = "";
    const twin = await rebuild(placed, (g) => {
      if (g.writes[0]!.key !== setupAcquisitionKey(PC_ID)) return g;
      intent = g.intent_id;
      return set({ campaign_id: "campaign-other" })(g);
    });
    const store = await openPermissive(twin);
    const { group_sha256 } = store.lookupReceipt(intent)!;
    await must(store.commit(repin(following, "acquisition", { group_sha256 })));
    await store.close();
    await earnCheckpoint(twin, placed.admission().checkpointVerifierId!);
    const opened = await coldOpen(twin);
    if (opened.ok) await opened.value.close();
    expect(opened).toMatchObject({ ok: false, error: { code: "CANON_INTEGRITY" } });
    if (opened.ok) return;
    const { violations } = opened.error.details as {
      violations: { key: string; message: string }[];
    };
    const own = violations.filter((v) => v.key === following.writes[0]!.key);
    expect(own.map((v) => v.message)).toContain(
      "the cited commit is not the setup acquisition of this character",
    );
  });

  it("plain, recognition: an absence that names a place the link does not", async () => {
    const absence = absentAt(plain, "PLACE_NOT_ESTABLISHED");
    await refusedByIntegrity(
      "recognition",
      value((v) => ({
        ...v,
        absence: { ...(v["absence"] as Value), locus_id: "locus-elsewhere" },
      })),
      "the recorded place is not the one the authored link names",
      plain,
      { absence },
    );
  });
});

describe("the slot key is the record's own", () => {
  it("plain: an absent path leaves no correspondence key behind", async () => {
    const { campaign } = await at(plain, "outcome", {
      absence: absentAt(plain, "PLACE_NOT_ESTABLISHED"),
    });
    const worldId = (
      campaign.store.getFact(setupAcquisitionKey(PC_ID))!.value as { world_id: string }
    ).world_id;
    expect(campaign.store.getFact(setupPlaceCorrespondenceKey(worldId, PC_ID))).toBeUndefined();
    await campaign.close();
  });
});

describe("case 13: the verifier identity (destination)", () => {
  const E_O1B = "+T-ACT2-E-OWNER-HISTORY-V2-DRAFT-E-O1B";
  const current = () => placed.admission().checkpointVerifierId!;
  const preRule = () => {
    expect(current()).toContain(E_OWNER_V2_CHECKPOINT_SEGMENT);
    return current().replace(E_OWNER_V2_CHECKPOINT_SEGMENT, E_O1B);
  };

  /** A closed cut, which final state cannot show: only replay under the rule can refuse it. */
  async function badJournal() {
    const { copy, campaign } = await at(placed, "correspondence");
    const group = lawfulGroup(copy, campaign, "correspondence");
    await unrelatedCommit(campaign);
    const revision = campaign.store.head().revision + 1;
    await campaign.close();
    await forceCommit(copy, group);
    return { twin: copy, revision };
  }

  it("the V1 segment and the recorded history identity carry no setup segment", () => {
    expect(E_OWNER_V2_CHECKPOINT_SEGMENT).toBe("+T-ACT2-E-OWNER-HISTORY-V2");
    expect(T_ACT2_V1_CHECKPOINT_SEGMENT).toBe("+T-ACT2-A3-D1-A2-B1-HISTORY-V1");
    expect(current()).toContain(
      T_ACT2_V1_CHECKPOINT_SEGMENT + FORCE_1A_CHECKPOINT_SEGMENT + E_OWNER_V2_CHECKPOINT_SEGMENT,
    );
    expect(current()).not.toContain(E_O1B);
    expect(placed.admission().historyVerificationId).not.toContain("E-O");
  });

  it("an E-O1b checkpoint is replayed strictly, and the bad entry is refused", async () => {
    const { twin, revision } = await badJournal();
    await earnCheckpoint(twin, preRule());
    await refusedInReplay(twin, "REFERENCE_INVALID", revision);
  });

  it("control: with the identity unmoved the same bad journal opens unchecked", async () => {
    const { twin } = await badJournal();
    await earnCheckpoint(twin, current());
    const opened = await coldOpen(twin);
    expect(opened, JSON.stringify(opened.ok ? null : opened.error)).toMatchObject({ ok: true });
    if (opened.ok) await opened.value.close();
  });

  it("a good pre-rule journal replays once under the new identity, then only its tail", async () => {
    const { twin } = await forged(placed, "outcome", (g) => g);
    await earnCheckpoint(twin, preRule());
    const revisions = manifestOf(twin).head.revision;
    const base = placed.admission();
    const judged = vi.fn(base.verifyHistorical!);
    const bindings = storeBindings(undefined, { ...base, verifyHistorical: judged });
    if (!bindings.ok) throw new Error(JSON.stringify(bindings.error));
    const open = () =>
      must(
        openFileCampaign(twin.dirs.campaignDir, {
          buildId: "e-o2-test-counting",
          ...bindings.value,
        }),
      );

    await (await open()).close();
    expect(judged).toHaveBeenCalledTimes(revisions);
    expect(manifestOf(twin).head.checkpoint.verification_policy).toContain(
      E_OWNER_V2_CHECKPOINT_SEGMENT,
    );

    judged.mockClear();
    await (await open()).close();
    expect(judged).toHaveBeenCalledTimes(0);

    const campaign = await openSetup(twin);
    await unrelatedCommit(campaign, 2);
    await campaign.close();
    await (await open()).close();
    expect(judged).toHaveBeenCalledTimes(1);
  });
});

describe("case 11: after the character walks to the place, or the source is drawn down (destination)", () => {
  it("warm open, strict replay and integrity still accept the three records", async () => {
    const walked = await setupWithAcquisition({ destination: true, corridor: true });
    const { copy, campaign } = await at(walked, "outcome");
    await must(campaign.store.commit(lawfulGroup(copy, campaign, "outcome")));
    const relocation = await commitConfirmedPcCorridorRelocation(
      bindTrustedConfirmedPcCorridorRelocationContext({
        campaign,
        choice: {
          pc_id: PC_ID,
          destination: { world_id: WORLD_ID, locus_id: NEW_LOCUS_ID },
          authored_under: { ...PLAYER_CHOICE_AUTHORITY },
        } as never,
        corridor_key: worldCorridorKey(WORLD_ID, LOCUS_ID, NEW_LOCUS_ID),
        delivery_at: undefined as never,
        publication: RELOCATION_MATERIAL as never,
      }),
      { operation: PROTOCOL_OP_COMMIT_CONFIRMED_PC_CORRIDOR_RELOCATION },
    );
    expect(relocation, JSON.stringify(relocation)).toMatchObject({
      ok: true,
      value: { status: "RELOCATION_COMMITTED" },
    });
    const commitment = LogisticsCommitmentSchema.parse(
      campaign.store.getFact(logisticsCommitmentKey(WORLD_ID, PC_ID))!.value,
    );
    const advanced = await new TemporalCoordinator(campaign.store, movementProviders()).advance(
      prodAdvanceRequest("e-o2-test:arrival", commitment.delivery.at),
    );
    expect(advanced).toMatchObject({ ok: true });
    // the character really is at the place now: a replay that re-judged the current place would refuse the correspondence
    const where = JSON.stringify(campaign.pcCurrentLocus(PC_ID));
    expect(where).toContain("DESTINATION_COMMITTED");
    expect(where).toContain(NEW_LOCUS_ID);
    expect(campaign.verify()).toEqual([]);
    await campaign.close();

    const warm = await coldOpen(copy);
    expect(warm, JSON.stringify(warm.ok ? null : warm.error)).toMatchObject({ ok: true });
    if (!warm.ok) return;
    expect(warm.value.verify()).toEqual([]);
    await warm.value.close();

    // strict replay of every entry, forced by another checkpoint identity
    const judged = vi.fn(copy.admission().verifyHistorical!);
    const bindings = storeBindings(undefined, {
      ...copy.admission(),
      checkpointVerifierId: "e-o2-test:replay-again",
      verifyHistorical: judged,
    });
    if (!bindings.ok) throw new Error(JSON.stringify(bindings.error));
    const replayed = await must(
      openFileCampaign(copy.dirs.campaignDir, { buildId: "e-o2-test", ...bindings.value }),
    );
    expect(judged).toHaveBeenCalledTimes(replayed.head().revision);
    await replayed.close();
  });

  it("warm open, strict replay and integrity still accept them after the source is drawn down", async () => {
    const drawn = await setupWithAcquisition({ destination: true });
    const { copy, campaign } = await at(drawn, "outcome");
    await must(campaign.store.commit(lawfulGroup(copy, campaign, "outcome")));
    await campaign.close();
    // the testkit's synthetic requester joins the composition: it asks for the established material
    const open = () =>
      CanonicalCampaign.open(copy.dirs.campaignDir, {
        buildId: "e-o2-test",
        testkitFixtureAdmission: copy.admission(),
        extension: PRODUCTION_FIXTURE_EXTENSION,
      });
    const live = await must(open());
    const sourceKey = worldSourceConditionKey(WORLD_ID, NEW_SOURCE_KEY);
    const before = live.store.getFact(sourceKey)!;
    const source = WorldSourceConditionSchema.parse(before.value);
    const unit = source.recoverable.unit;
    const amount = { amount: 4, unit };
    await must(
      live.store.commit(
        requestGroup(
          live.store.head().campaign_id,
          1,
          SRC_REQ_1,
          drawdownRequest(SRC_REQ_1, amount.amount, {
            requested_output: { output_class: source.material_class, quantity: amount },
            scope: source.locality,
          }),
        ),
      ),
    );
    const drawdown = new SourceDrawdownAdapter(live.store);
    await must(
      drawdown.establishBasis({
        ...drawdownPublication(1),
        extraction_basis: basisInput({
          world_id: WORLD_ID,
          source_key: NEW_SOURCE_KEY,
          material_class: source.material_class,
          unit,
          relies_on: source.access_facts[0],
        }),
      }),
    );
    await must(
      new ProductionAdapter(live.store).establishReserve({
        ...prodPublication(1),
        reserve: {
          ...reserveRawInput(),
          world_id: WORLD_ID,
          locus_id: NEW_LOCUS_ID,
          material_class: source.material_class,
          quantity: { amount: 0, unit },
        },
      }),
    );
    const seconds = (value: number) => ({ unit: "seconds", value }) as never;
    await must(
      drawdown.startExtraction({
        ...drawdownPublication(11),
        start: startExtractionInput(`synthetic-request/${SRC_REQ_1}`, {
          world_id: WORLD_ID,
          source_key: NEW_SOURCE_KEY,
          boundary_at: seconds(200),
        }),
      }),
    );
    const clock = new TemporalCoordinator(live.store, drawdownProviders());
    await must(
      clock.registerObject({
        ...temporalPublication(21),
        object: drawdown.temporalObject(SRC_REQ_1)!,
      }),
    );
    await must(clock.advance(drawdownAdvanceRequest("e-o2-test:draw", seconds(300))));
    // the established source really has moved: a check that re-judged establishment would refuse the correspondence
    const after = live.store.getFact(sourceKey)!;
    expect(after.version).toBeGreaterThan(before.version);
    expect(WorldSourceConditionSchema.parse(after.value).recoverable.amount).toBe(
      source.recoverable.amount - amount.amount,
    );
    expect(live.verify()).toEqual([]);
    await live.close();

    const warm = await must(open());
    expect(warm.verify()).toEqual([]);
    await warm.close();

    // strict replay of every entry, forced by another checkpoint identity
    const judged = vi.fn(copy.admission().verifyHistorical!);
    const bindings = storeBindings(PRODUCTION_FIXTURE_EXTENSION, {
      ...copy.admission(),
      checkpointVerifierId: "e-o2-test:replay-again",
      verifyHistorical: judged,
    });
    if (!bindings.ok) throw new Error(JSON.stringify(bindings.error));
    const replayed = await must(
      openFileCampaign(copy.dirs.campaignDir, { buildId: "e-o2-test", ...bindings.value }),
    );
    // every canonical entry is judged again; the one exception is the synthetic requester's own commit (owners/extension.ts)
    expect(judged).toHaveBeenCalledTimes(replayed.head().revision - 1);
    await replayed.close();
  });
});
