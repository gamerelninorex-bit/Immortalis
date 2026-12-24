/**
 * E-O1b on reopen. A forger (the store's generic checks only, an admission that permits everything) writes what real admission
 * would refuse; the unmodified testkit-enrolled canonical admission then reopens it. "replay" cases fail strict replay at the
 * forged entry's own revision; "warm" cases open over a checkpoint that already trusts the forgery, so only integrity can see it.
 * Setups are real strict setups to original-activation custody, plain variant; the referee and runners are scripted doubles.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  ACCESS_CLASS_ACTOR_ACCESSIBLE,
  ENDOWMENT_ITEM_ID,
  setupAcquisitionKey,
  setupEarnedPlaceKey,
  type CommitGroup,
} from "@immortalis/contracts";
import { openFileCampaign, storeBindings, type CanonicalCampaign } from "@immortalis/engine";
import { E_OWNER_V2_CHECKPOINT_SEGMENT } from "../../packages/engine/src/owners/admission.ts";
import {
  acquisitionGroup,
  cloneSetup,
  coldOpen,
  earnCheckpoint,
  forceCommit,
  forgedCustody,
  lawfulAcquisition,
  manifestOf,
  openPermissive,
  openSetup,
  rebuild,
  strictSetupAtCustody,
  uncite,
  unrelatedCommit,
  withRecord,
  WRONG_CUSTODY,
  WRONG_EVIDENCE,
  WRONG_PREDECESSOR,
  WRONG_SHAPE,
  type Negative,
  type StrictSetup,
} from "../support/e-o1b-contexts.ts";
import { must } from "../support/temporal.ts";

let plain: StrictSetup;
let bare: StrictSetup;
let lawful: Awaited<ReturnType<typeof lawfulAcquisition>>;
beforeAll(async () => {
  plain = await strictSetupAtCustody();
  bare = await strictSetupAtCustody({ statement: null });
  lawful = await lawfulAcquisition(plain);
}, 120_000);
afterAll(() => vi.restoreAllMocks());

/** The revision a single forged entry lands at when nothing else was added after the custody. */
const atCut = () => lawful.record.custody.revision + 1;

/** The reopen refuses in replay, at exactly `revision`, with the owner rule's own code. */
async function refusedInReplay(forged: StrictSetup, code: string, revision = atCut()) {
  const reopened = await coldOpen(forged);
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

async function forge(source: StrictSetup, ...groups: CommitGroup[]) {
  const twin = cloneSetup(source);
  await forceCommit(twin, ...groups);
  return twin;
}

/** A negative's edit, applied against the lawful campaign it was built from. */
async function edited({ edit }: Negative): Promise<CommitGroup> {
  const campaign = await openSetup(cloneSetup(plain));
  try {
    const { group, record } = acquisitionGroup(campaign);
    return edit(group, record, campaign);
  } finally {
    await campaign.close();
  }
}

it("control: the lawful acquisition forced the same way reopens, and integrity accepts it", async () => {
  const reopened = await coldOpen(await forge(plain, lawful.group));
  expect(reopened, JSON.stringify(reopened.ok ? null : reopened.error)).toMatchObject({ ok: true });
  if (!reopened.ok) return;
  expect(reopened.value.verify()).toEqual([]);
  await reopened.value.close();
});

it("case 2, replay: an acquisition after an unrelated commit is refused at its own revision", async () => {
  const twin = cloneSetup(plain);
  const campaign = await openSetup(twin);
  await unrelatedCommit(campaign);
  await campaign.close();
  await forceCommit(twin, lawful.group);
  await refusedInReplay(twin, "REFERENCE_INVALID", atCut() + 1);
});

describe("cases 3 to 5, replay: one thing wrong at a time", () => {
  const forced = [...WRONG_PREDECESSOR, ...WRONG_SHAPE, ...WRONG_EVIDENCE].filter(
    (n) => n.cold !== null,
  );
  it.each(forced)("$name", async (negative) => {
    await refusedInReplay(await forge(plain, await edited(negative)), negative.cold!);
  });

  it.each(WRONG_CUSTODY)("forged history: $name", async ({ forge: rewrite }) => {
    const { twin, acquisition } = await forgedCustody(plain, rewrite);
    await forceCommit(twin, acquisition);
    await refusedInReplay(twin, "REFERENCE_INVALID");
  });

  it("an overwrite at expected_version 1", async () => {
    const again = {
      ...lawful.group,
      group_id: "e-o1b-test:again",
      intent_id: "e-o1b-test:again-i",
      writes: [{ ...lawful.group.writes[0]!, expected_version: 1 }],
    };
    await refusedInReplay(await forge(plain, lawful.group, again), "VALUE_INVALID", atCut() + 1);
  });

  it("a second group at version 0 cannot be forced: the generic core refuses it", async () => {
    const twin = await forge(plain, lawful.group);
    const store = await openPermissive(twin);
    try {
      await expect(
        store.commit({
          ...lawful.group,
          group_id: "e-o1b-test:again",
          intent_id: "e-o1b-test:again-i",
        }),
      ).resolves.toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
    } finally {
      await store.close();
    }
  });

  it("a real no-statement setup carrying a forced acquisition", async () => {
    const forced = await lawfulAcquisition(bare);
    await refusedInReplay(
      await forge(bare, forced.group),
      "VALUE_INVALID",
      forced.record.custody.revision + 1,
    );
  });

  it("a release that does not cite the classification", async () => {
    const { twin, acquisition } = await uncitedWithAcquisition();
    await forceCommit(twin, acquisition);
    await refusedInReplay(twin, "REFERENCE_INVALID");
  });
});

async function uncitedWithAcquisition() {
  const twin = await rebuild(plain, uncite);
  // the forged release changes no other receipt the acquisition records
  return { twin, acquisition: lawful.group };
}

const outcomeGroup = (): CommitGroup => ({
  ...lawful.group,
  writes: [
    {
      ...lawful.group.writes[0]!,
      key: setupEarnedPlaceKey(lawful.record.pc_id),
      value: { pc_id: lawful.record.pc_id, outcome: "RECOGNIZED" },
    },
  ],
});

/** A warm open: the checkpoint already trusts the forged entry under the current verifier identity. */
async function warmOpen(group: CommitGroup) {
  const twin = await forge(plain, group);
  await earnCheckpoint(twin, plain.admission().checkpointVerifierId!);
  return { twin, opened: await coldOpen(twin) };
}

async function refusedByIntegrity(group: CommitGroup, message: string) {
  const { opened } = await warmOpen(group);
  if (opened.ok) await opened.value.close();
  expect(opened).toMatchObject({ ok: false, error: { code: "CANON_INTEGRITY" } });
  if (opened.ok) return;
  const { violations } = opened.error.details as { violations: { message: string }[] };
  expect(violations.map((v) => v.message)).toContain(message);
}

describe("case 8: a persisted outcome", () => {
  it("is refused by strict replay", async () => {
    // the live outcome rule: a bare value is not the ruled shape
    await refusedInReplay(await forge(plain, outcomeGroup()), "VALUE_INVALID");
  });

  it("is reported by integrity on a warm open", async () => {
    await refusedByIntegrity(
      outcomeGroup(),
      "a setup outcome is at the key of its character, in its own campaign",
    );
  });
});

const epistemicFacts = (campaign: CanonicalCampaign) =>
  campaign.store.listFacts().filter((f) => f.owner === "epistemic_access");

describe("case 9, warm: broken pins where the campaign holds no other epistemic fact", () => {
  it("control: the lawful acquisition is the only epistemic fact, and the warm open accepts it", async () => {
    const { opened } = await warmOpen(lawful.group);
    expect(opened, JSON.stringify(opened.ok ? null : opened.error)).toMatchObject({ ok: true });
    if (!opened.ok) return;
    expect(epistemicFacts(opened.value).map((f) => f.key)).toEqual([
      setupAcquisitionKey(lawful.record.pc_id),
    ]);
    await opened.value.close();
  });

  const record = () => lawful.record;
  it.each([
    [
      "the custody hash",
      "the acquisition does not record the custody commit's hash",
      () => ({ ...record(), custody: { ...record().custody, group_sha256: "b".repeat(64) } }),
    ],
    [
      "the referee pin",
      "the acquisition's referee pin is not the classification the release cites",
      () => ({ ...record(), referee: { fact_key: "referee/other", version: 1 } }),
    ],
    [
      "the statement",
      "the statement is not the endowment text that was classified",
      () => ({ ...record(), statement: `another ${ENDOWMENT_ITEM_ID}` }),
    ],
    [
      "the digest",
      "the recorded digest is not the classification's candidate digest",
      () => ({ ...record(), candidate_digest: "c".repeat(64) }),
    ],
    [
      "the campaign claim",
      "a setup acquisition is at the key of its character, in its own campaign",
      () => ({ ...record(), campaign_id: "campaign-other" }),
    ],
    [
      "the contract",
      "a setup acquisition is at the key of its character, in its own campaign",
      () => ({ ...record(), extra: 1 }),
    ],
  ])("%s", async (_, message, value) => {
    await refusedByIntegrity(withRecord(lawful.group, value), message);
  });

  it("the access class: a record that lost its seal", async () => {
    await refusedByIntegrity(
      {
        ...lawful.group,
        writes: [{ ...lawful.group.writes[0]!, secrecy: ACCESS_CLASS_ACTOR_ACCESSIBLE }],
      },
      "a persisted setup acquisition carries the engine-sealed access class",
    );
  });
});

describe("case 10: the verifier identity", () => {
  const current = () => plain.admission().checkpointVerifierId!;
  const preRule = () => {
    expect(current()).toContain(E_OWNER_V2_CHECKPOINT_SEGMENT);
    return current().replace(E_OWNER_V2_CHECKPOINT_SEGMENT, "");
  };

  /** A closed cut, which final state cannot show: only replay under the rule can refuse it. */
  async function badJournal() {
    const twin = cloneSetup(plain);
    const campaign = await openSetup(twin);
    await unrelatedCommit(campaign);
    await campaign.close();
    await forceCommit(twin, lawful.group);
    return twin;
  }

  it("a pre-rule checkpoint is replayed strictly, and the bad entry is refused", async () => {
    const twin = await badJournal();
    await earnCheckpoint(twin, preRule());
    await refusedInReplay(twin, "REFERENCE_INVALID", atCut() + 1);
  });

  it("control: with the identity unmoved the same bad journal opens unchecked", async () => {
    const twin = await badJournal();
    await earnCheckpoint(twin, current());
    const opened = await coldOpen(twin);
    expect(opened, JSON.stringify(opened.ok ? null : opened.error)).toMatchObject({ ok: true });
    if (opened.ok) await opened.value.close();
  });

  it("a good pre-rule journal replays once under the new identity, then only its tail", async () => {
    const twin = await forge(plain, lawful.group);
    await earnCheckpoint(twin, preRule());
    const base = plain.admission();
    const judged = vi.fn(base.verifyHistorical!);
    const bindings = storeBindings(undefined, { ...base, verifyHistorical: judged });
    if (!bindings.ok) throw new Error(JSON.stringify(bindings.error));
    const open = () =>
      must(
        openFileCampaign(twin.dirs.campaignDir, {
          buildId: "e-o1b-test-counting",
          ...bindings.value,
        }),
      );

    // the checkpoint earned before the rule is not trusted: every entry is judged again
    await (await open()).close();
    expect(judged).toHaveBeenCalledTimes(atCut());
    expect(manifestOf(twin).head.checkpoint.verification_policy).toContain(
      E_OWNER_V2_CHECKPOINT_SEGMENT,
    );

    judged.mockClear();
    const store = await open();
    expect(judged).toHaveBeenCalledTimes(0);
    await store.close();

    const campaign = await openSetup(twin);
    await unrelatedCommit(campaign, 2);
    await campaign.close();
    await (await open()).close();
    expect(judged).toHaveBeenCalledTimes(1);
  });
});
