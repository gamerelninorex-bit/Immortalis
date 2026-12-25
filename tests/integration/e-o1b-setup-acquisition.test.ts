/**
 * E-O1b: the sealed setup acquisition on its live paths. "raw" is a hand-built group through real canonical admission;
 * "method" is `CanonicalCampaign.recordSetupAcquisition`; "producer" is the operator module. The campaigns are real
 * strict setups run to original-activation custody; the referee and runners are scripted doubles, so this shows mechanism only.
 * Each test starts from a private byte copy. "plain" has no authored destination; "destination" has one.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  ACCESS_CLASS_ENGINE_SEALED,
  canonicalJson,
  ENDOWMENT_ITEM_ID,
  pcExistenceContractKey,
  RefereeDecisionRecordSchema,
  setupAcquisitionKey,
  setupEarnedPlaceKey,
  worldPcLocusCustodyKey,
  type CommitGroup,
  type RefereeDecisionRecord as Classified,
  type SetupAcquisition,
} from "@immortalis/contracts";
import {
  EPISTEMIC_SETUP_RULE,
  nodeFs,
  type CanonicalCampaign,
  type FsOps,
} from "@immortalis/engine";
import {
  bindTrustedCurrentPlayerContext,
  readCurrentObservationGlance,
} from "@immortalis/protocol";
import { setupEvidenceViolation } from "../../packages/engine/src/epistemic/setup-acquisition.ts";
import { observeSurroundings } from "../../packages/operator/src/observation.ts";
import { keepFileName } from "../../packages/operator/src/original-pc-keep.ts";
import {
  characterStatus,
  mirrorItems,
  openSession,
} from "../../packages/operator/src/original-pc.ts";
import { ProtectedStore } from "../../packages/operator/src/protected-store.ts";
import {
  recordSetupAcquisition,
  type RecordSetupAcquisitionParams,
} from "../../packages/operator/src/setup-acquisition.ts";
import {
  acquisitionGroup,
  cloneSetup,
  custodyOf,
  endowmentPolicy,
  forgedCustody,
  uncite,
  WRONG_CUSTODY,
  WRONG_EVIDENCE,
  WRONG_PREDECESSOR,
  WRONG_SHAPE,
  lawfulAcquisition,
  openSetup,
  openStore,
  rebuild,
  RESERVED_ID,
  STATEMENT,
  strictSetupAtCustody,
  unrelatedCommit,
  withRecord,
  type StrictSetup,
} from "../support/e-o1b-contexts.ts";
import { startScriptedHost } from "../support/original-pc.ts";
import { scriptedTerminal } from "../support/operator.ts";
import { must } from "../support/temporal.ts";

let plain: StrictSetup;
let destination: StrictSetup;
let bare: StrictSetup;
beforeAll(async () => {
  plain = await strictSetupAtCustody();
  destination = await strictSetupAtCustody({ destination: true });
  bare = await strictSetupAtCustody({ statement: null });
}, 120_000);
afterAll(() => vi.restoreAllMocks());

const variants = ["plain", "destination"] as const;
const setupOf = (variant: (typeof variants)[number]) => (variant === "plain" ? plain : destination);

const slot = (campaign: CanonicalCampaign, pcId: string) =>
  campaign.store.getFact(setupAcquisitionKey(pcId));

/** Runs `body` on a private copy, opened under the fixture's own admission. */
async function onCopy<T>(
  source: StrictSetup,
  body: (campaign: CanonicalCampaign, setup: StrictSetup) => Promise<T>,
): Promise<T> {
  const setup = cloneSetup(source);
  const campaign = await openSetup(setup);
  try {
    return await body(campaign, setup);
  } finally {
    await campaign.close();
  }
}

const params = (
  setup: StrictSetup,
  over: Partial<RecordSetupAcquisitionParams> = {},
): RecordSetupAcquisitionParams => ({
  campaignDir: setup.dirs.campaignDir,
  campaignId: setup.campaignId,
  pcId: setup.pcId,
  strictSetupMacKey: setup.strictSetupMacKey,
  ...over,
});

const keepPath = (setup: StrictSetup) =>
  join(setup.dirs.operatorDir, keepFileName(setup.campaignId));
const readKeepFile = (setup: StrictSetup) => JSON.parse(readFileSync(keepPath(setup), "utf8"));
const writeKeepFile = (setup: StrictSetup, keep: unknown) =>
  writeFileSync(keepPath(setup), JSON.stringify(keep));

/** The record the test expects, from committed facts plus the reservation the trusted side retained. */
const expectedRecord = (campaign: CanonicalCampaign, setup: StrictSetup): SetupAcquisition => ({
  ...acquisitionGroup(campaign).record,
  reserved_id: RESERVED_ID,
  link_hash: readKeepFile(setup).endowment.link_hash,
});

function expectSealedRecord(campaign: CanonicalCampaign, record: SetupAcquisition) {
  const fact = slot(campaign, record.pc_id)!;
  expect(fact).toMatchObject({
    version: 1,
    owner: "epistemic_access",
    facet: "epistemic_access",
    secrecy: ACCESS_CLASS_ENGINE_SEALED,
  });
  expect(fact.value).toEqual(record);
  expect(record.statement).toBe(STATEMENT);
  expect(record.classification).toBe("ORIGIN_MEMORY");
  const decision = RefereeDecisionRecordSchema.parse(
    campaign.store.getFact(record.referee.fact_key)!.value,
  );
  expect(record.candidate_digest).toBe(
    (decision.input as { candidate_digest: string }).candidate_digest,
  );

  const group = campaign.store.committedGroup(fact.provenance.intent_id)!;
  expect(group.writes).toHaveLength(1);
  expect(group.rule).toEqual(EPISTEMIC_SETUP_RULE);
  const pinned = [
    worldPcLocusCustodyKey(record.pc_id),
    pcExistenceContractKey(record.pc_id),
    record.referee.fact_key,
  ];
  expect(group.reads).toEqual(
    pinned.map((key) => ({ key, version: campaign.store.getFact(key)!.version })),
  );
  expect([...group.depends_on].sort()).toEqual(
    [...new Set(pinned.map((key) => campaign.store.getFact(key)!.provenance.group_id))].sort(),
  );
  expect(campaign.verify()).toEqual([]);
}

describe("case 1: first success", () => {
  it.each(variants)("raw, %s: one sealed write at the custody head", async (variant) => {
    await onCopy(setupOf(variant), async (campaign) => {
      const { group, record } = acquisitionGroup(campaign);
      expect(campaign.store.head().revision).toBe(record.custody.revision);
      const result = await campaign.store.commit(group);
      expect(result, JSON.stringify(result.ok ? null : result.error)).toMatchObject({ ok: true });
      expectSealedRecord(campaign, record);
    });
  });

  it.each(variants)(
    "producer and method, %s: every field equals a committed fact",
    async (variant) => {
      const setup = cloneSetup(setupOf(variant));
      await expect(recordSetupAcquisition(params(setup))).resolves.toMatchObject({
        status: "RECORDED",
        replayed: false,
      });
      const campaign = await openSetup(setup);
      try {
        const record = expectedRecord(campaign, setup);
        expectSealedRecord(campaign, record);
        expect(campaign.store.head().revision).toBe(record.custody.revision + 1);
      } finally {
        await campaign.close();
      }
    },
  );

  it("method, plain: caller-supplied statement, digest and referee pin are ignored", async () => {
    await onCopy(plain, async (campaign, setup) => {
      const record = expectedRecord(campaign, setup);
      await must(
        campaign.recordSetupAcquisition({
          ...methodInput(record),
          statement: "another statement",
          candidate_digest: "c".repeat(64),
          referee: { fact_key: "referee/other", version: 1 },
        } as never),
      );
      expect(slot(campaign, record.pc_id)!.value).toEqual(record);
    });
  });
});

const methodInput = (record: SetupAcquisition) => ({
  group_id: "e-o1b-test:method",
  intent_id: "e-o1b-test:method-intent",
  cause: "e-o1b-test:cause",
  basis: "e-o1b-test:basis",
  secrecy: ACCESS_CLASS_ENGINE_SEALED,
  pc_id: record.pc_id,
  reserved_id: record.reserved_id,
  link_hash: record.link_hash,
});

const CUT = {
  code: "REFERENCE_INVALID",
  message: "the setup cut has closed: something was committed after the custody",
};

describe("case 2: the setup cut", () => {
  it.each(variants)("raw, %s: an unrelated commit closes the slot for good", async (variant) => {
    await onCopy(setupOf(variant), async (campaign, setup) => {
      const { group } = acquisitionGroup(campaign);
      await unrelatedCommit(campaign, 1);
      const before = setup.journal();
      await expect(campaign.store.commit(group)).resolves.toMatchObject({ ok: false, error: CUT });
      expect(setup.journal()).toBe(before);
      await unrelatedCommit(campaign, 2);
      const distinct = { ...group, group_id: "e-o1b-test:again", intent_id: "e-o1b-test:again-i" };
      await expect(campaign.store.commit(distinct)).resolves.toMatchObject({
        ok: false,
        error: CUT,
      });
      expect(slot(campaign, setup.pcId)).toBeUndefined();
    });
  });

  it("method, plain: refused after an unrelated commit, journal unchanged, slot empty", async () => {
    await onCopy(plain, async (campaign, setup) => {
      const record = expectedRecord(campaign, setup);
      await unrelatedCommit(campaign);
      const before = setup.journal();
      await expect(campaign.recordSetupAcquisition(methodInput(record))).resolves.toMatchObject({
        ok: false,
        error: CUT,
      });
      expect(setup.journal()).toBe(before);
      expect(slot(campaign, setup.pcId)).toBeUndefined();
    });
  });

  it("producer, plain: reports the closed cut and writes nothing", async () => {
    const setup = cloneSetup(plain);
    const campaign = await openSetup(setup);
    await unrelatedCommit(campaign);
    await campaign.close();
    const before = setup.journal();
    await expect(recordSetupAcquisition(params(setup))).resolves.toEqual({
      status: "REFUSED",
      reasons: [`${CUT.code}: ${CUT.message}`],
    });
    expect(setup.journal()).toBe(before);
  });
});

/** One refused raw group: its own code and message, journal byte-identical, slot empty. */
async function refusedRaw(
  source: StrictSetup,
  edit: (group: CommitGroup, record: SetupAcquisition, campaign: CanonicalCampaign) => CommitGroup,
  code: string,
  message: string,
) {
  await onCopy(source, async (campaign, setup) => {
    const { group, record } = acquisitionGroup(campaign);
    const bad = edit(group, record, campaign);
    const before = setup.journal();
    await expect(campaign.store.commit(bad)).resolves.toMatchObject({
      ok: false,
      error: { code, message },
    });
    expect(setup.journal()).toBe(before);
    expect(slot(campaign, setup.pcId)).toBeUndefined();
  });
}

describe("case 3: the wrong predecessor, one thing wrong at a time (raw, plain)", () => {
  it.each(WRONG_PREDECESSOR)("$name", async ({ live, edit }) => refusedRaw(plain, edit, ...live));

  it.each(WRONG_CUSTODY)("forged history, store only: $name", async ({ message, forge }) => {
    const { twin, acquisition } = await forgedCustody(plain, forge);
    const store = await openStore(twin);
    try {
      const before = twin.journal();
      await expect(store.commit(acquisition)).resolves.toMatchObject({
        ok: false,
        error: { code: "REFERENCE_INVALID", message },
      });
      expect(twin.journal()).toBe(before);
    } finally {
      await store.close();
    }
  });
});

describe("case 4: the shape (raw, plain)", () => {
  it.each(WRONG_SHAPE)("$name", async ({ live, edit }) => refusedRaw(plain, edit, ...live));

  it.each([
    [
      1,
      "AMENDMENT_NOT_SUPPORTED",
      "sealed canon cannot be overwritten; no amendment mechanism is implemented",
    ],
    [0, "VERSION_CONFLICT", "expected_version is not current"],
  ])(
    "a second group at expected_version %i is refused before the owner rule",
    async (version, code, message) => {
      await onCopy(plain, async (campaign, setup) => {
        const { group } = acquisitionGroup(campaign);
        await must(campaign.store.commit(group));
        const before = setup.journal();
        const again = {
          ...group,
          group_id: "e-o1b-test:again",
          intent_id: "e-o1b-test:again-i",
          writes: [{ ...group.writes[0]!, expected_version: version }],
        };
        await expect(campaign.store.commit(again)).resolves.toMatchObject({
          ok: false,
          error: { code, message },
        });
        expect(setup.journal()).toBe(before);
      });
    },
  );
});

const NO_ENDOWMENT = "the cited classification holds no single endowment item";

/** The release citing its classification twice: a citation count of two, where exactly one is lawful. */
const citeTwice = (group: CommitGroup): CommitGroup =>
  group.writes.some((w) => w.key.endsWith("/existence-contract"))
    ? {
        ...group,
        reads: group.reads.flatMap((r) => (r.key.startsWith("referee/") ? [r, r] : [r])),
      }
    : group;

describe("case 5: the evidence", () => {
  it.each(WRONG_EVIDENCE)("raw, plain: $name", async ({ live, edit }) =>
    refusedRaw(plain, edit, ...live),
  );

  it("raw, a real no-statement setup: there is no endowment item to record", async () => {
    await refusedRaw(bare, (g) => g, "VALUE_INVALID", NO_ENDOWMENT);
  });

  it("raw, forged history (store only): a release that does not cite the classification", async () => {
    const twin = await rebuild(plain, uncite);
    const { group, record } = await lawfulAcquisition(plain);
    const store = await openStore(twin);
    try {
      const receipt = store.lookupReceipt(
        store.committedGroupById!(record.custody.group_id)!.intent_id,
      )!;
      const before = twin.journal();
      await expect(
        store.commit(
          withRecord(group, () => custodyOf(record, { group_sha256: receipt.group_sha256 })),
        ),
      ).resolves.toMatchObject({
        ok: false,
        error: {
          code: "REFERENCE_INVALID",
          message: "the release of this character does not cite exactly one referee classification",
        },
      });
      expect(twin.journal()).toBe(before);
    } finally {
      await store.close();
    }
  });

  it("raw, forged history (store only): a release that cites it twice", async () => {
    const twin = await rebuild(plain, citeTwice);
    const { group, record } = await lawfulAcquisition(plain);
    const store = await openStore(twin);
    try {
      const receipt = store.lookupReceipt(
        store.committedGroupById!(record.custody.group_id)!.intent_id,
      )!;
      const before = twin.journal();
      await expect(
        store.commit(
          withRecord(group, () => custodyOf(record, { group_sha256: receipt.group_sha256 })),
        ),
      ).resolves.toMatchObject({
        ok: false,
        error: {
          code: "REFERENCE_INVALID",
          message: "the release of this character does not cite exactly one referee classification",
        },
      });
      expect(twin.journal()).toBe(before);
    } finally {
      await store.close();
    }
  });

  it.each([
    [
      "a real no-statement setup",
      "the cited classification holds no endowment statement",
      async () => cloneSetup(bare),
    ],
    [
      "a forged release that does not cite the classification (the journal does open)",
      "the release of this character cites no referee classification",
      () => rebuild(plain, uncite),
    ],
    [
      "a campaign with no custody",
      "no physical-locus custody of this character is held",
      () => rebuild(plain, (g) => (g.writes[0]!.key.endsWith("/locus-custody") ? null : g)),
    ],
  ])("method: %s is refused", async (_, message, source) => {
    const setup = await source();
    const campaign = await openSetup(setup);
    try {
      const before = setup.journal();
      await expect(
        campaign.recordSetupAcquisition({
          ...methodInput({ pc_id: setup.pcId } as SetupAcquisition),
          reserved_id: RESERVED_ID,
          link_hash: "a".repeat(64),
        }),
      ).resolves.toMatchObject({ ok: false, error: { code: "PREREQUISITE_MISSING", message } });
      expect(setup.journal()).toBe(before);
      expect(slot(campaign, setup.pcId)).toBeUndefined();
    } finally {
      await campaign.close();
    }
  });

  // These guards cannot be reached through a journal that replays; the pure rule is asked directly, over real facts with
  // exactly one of them altered.
  it.each([
    [
      "another class in the classification",
      "the classification does not class the endowment as ORIGIN_MEMORY",
      (v: Classified) => {
        const decision = v.decision as Extract<Classified["decision"], { items: unknown }>;
        const items = decision.items.map((i) =>
          i.item_id === ENDOWMENT_ITEM_ID ? { ...i, class: "SETTING_PREMISE" } : i,
        );
        return { ...v, decision: { ...decision, items } };
      },
    ],
    [
      "a classification that did not close",
      "the cited record is not a CLOSED I-002 classification of this character",
      (v: Classified) => ({ ...v, verdict: "BLOCKED" }),
    ],
  ])("rule only, real facts with one altered: %s", async (_, message, alter) => {
    await onCopy(plain, async (campaign) => {
      const { record } = acquisitionGroup(campaign);
      const store = campaign.store;
      const lookup = (id: string) => {
        const group = store.committedGroupById!(id)!;
        return { group, receipt: store.lookupReceipt(group.intent_id)! };
      };
      const factOf = (key: string) => {
        const fact = store.getFact(key);
        return fact && key === record.referee.fact_key
          ? { ...fact, value: alter(fact.value as unknown as Classified) as never }
          : fact;
      };
      expect(setupEvidenceViolation(record, (k) => store.getFact(k), lookup)).toBeNull();
      expect(setupEvidenceViolation(record, factOf, lookup)?.message).toBe(message);
      expect(
        setupEvidenceViolation(
          record,
          (k) => (k === pcExistenceContractKey(record.pc_id) ? undefined : store.getFact(k)),
          lookup,
        )?.message,
      ).toBe("no release of this character is in the journal");
    });
  });
});

describe("case 6: retry", () => {
  it("producer: the original receipt before and after a later commit, across reopens", async () => {
    const setup = cloneSetup(plain);
    const first = await recordSetupAcquisition(params(setup));
    if (first.status !== "RECORDED") throw new Error(JSON.stringify(first));
    expect(first.replayed).toBe(false);
    const again = { ...first, replayed: true };
    await expect(recordSetupAcquisition(params(setup))).resolves.toEqual(again);
    const campaign = await openSetup(setup);
    await unrelatedCommit(campaign);
    await campaign.close();
    const before = setup.journal();
    await expect(recordSetupAcquisition(params(setup))).resolves.toEqual(again);
    expect(setup.journal()).toBe(before);
  });

  it("raw and method: other content conflicts by intent, a new intent by group", async () => {
    await onCopy(plain, async (campaign, setup) => {
      const record = expectedRecord(campaign, setup);
      const input = methodInput(record);
      const first = await must(campaign.recordSetupAcquisition(input));
      await unrelatedCommit(campaign);
      const before = setup.journal();
      await expect(must(campaign.recordSetupAcquisition(input))).resolves.toEqual({
        receipt: first.receipt,
        replayed: true,
      });
      await expect(
        campaign.recordSetupAcquisition({ ...input, reserved_id: `${RESERVED_ID}-other` }),
      ).resolves.toMatchObject({ ok: false, error: { code: "INTENT_CONFLICT" } });
      await expect(
        campaign.recordSetupAcquisition({ ...input, intent_id: "e-o1b-test:other-intent" }),
      ).resolves.toMatchObject({ ok: false, error: { code: "GROUP_ID_CONFLICT" } });
      expect(setup.journal()).toBe(before);
    });
  });
});

/** Every filesystem path the producer touched through the trusted-state seam. */
function recordingFs() {
  const touched: string[] = [];
  const fs = new Proxy(nodeFs, {
    get: (target, name) => {
      const value = Reflect.get(target, name) as unknown;
      return typeof value !== "function"
        ? value
        : (path: string, ...rest: unknown[]) => {
            touched.push(String(path));
            return (value as (...a: unknown[]) => unknown).call(target, path, ...rest);
          };
    },
  }) as FsOps;
  return { fs, touched };
}

const linkDir = (setup: StrictSetup) => join(setup.dirs.operatorDir, "setup-author-links");

/** Replaces the retained, authenticated author-link receipt with an edited one, sealed under the same key. */
interface Receipt {
  readonly link: Readonly<Record<string, unknown>>;
  readonly [field: string]: unknown;
}
async function rewriteReceipt(setup: StrictSetup, alter: (receipt: Receipt) => unknown) {
  const dir = linkDir(setup);
  const store = () =>
    new ProtectedStore({
      dir,
      format: "immortalis-setup-author-link-store",
      macKey: setup.strictSetupMacKey,
      fs: nodeFs,
    });
  const name = canonicalJson([setup.campaignId, setup.pcId]);
  const held = await must(store().get(name));
  rmSync(dir, { recursive: true });
  mkdirSync(dir, { mode: 0o700 });
  await must(store().create(name, alter(held as Receipt)));
}

async function stops(
  setup: StrictSetup,
  reason: string | RegExp,
  over: Partial<RecordSetupAcquisitionParams> = {},
) {
  const before = setup.journal();
  const result = await recordSetupAcquisition(params(setup, over));
  expect(result).toMatchObject({ status: "REFUSED" });
  const reasons = (result as { reasons: readonly string[] }).reasons.join("; ");
  if (typeof reason === "string") expect(reasons).toBe(reason);
  else expect(reasons).toMatch(reason);
  expect(setup.journal()).toBe(before);
}

describe("case 7: the producer", () => {
  it("no retained statement is NOT_APPLICABLE: no author-link access and no write", async () => {
    const setup = cloneSetup(bare);
    expect(readKeepFile(setup).endowment).toBeUndefined();
    expect(statSync(linkDir(setup)).isDirectory()).toBe(true);
    const before = setup.journal();
    const { fs, touched } = recordingFs();
    await expect(recordSetupAcquisition(params(setup, { ledgerFs: fs }))).resolves.toEqual({
      status: "NOT_APPLICABLE",
    });
    // the recorder does see the trusted state the producer reads
    expect(touched).toContain(keepPath(setup));
    expect(touched.filter((path) => path.startsWith(linkDir(setup)))).toEqual([]);
    expect(setup.journal()).toBe(before);
  });

  it("an altered seal stops it", async () => {
    const setup = cloneSetup(plain);
    const keep = readKeepFile(setup);
    writeKeepFile(setup, {
      ...keep,
      endowment: { ...keep.endowment, seal: "f".repeat(64) },
    });
    await stops(setup, "the kept endowment seal does not verify");
  });

  it("a missing keep stops it", async () => {
    const setup = cloneSetup(plain);
    rmSync(keepPath(setup));
    await stops(setup, /no keep at this console is on record/);
  });

  it("a statement in the classification but not in the keep, or the reverse, stops it", async () => {
    const omitted = cloneSetup(plain);
    const { endowment, ...rest } = readKeepFile(omitted);
    writeKeepFile(omitted, rest);
    await stops(omitted, /the release evidence includes an endowment absent from the keep/);
    const added = cloneSetup(bare);
    writeKeepFile(added, { ...readKeepFile(added), endowment });
    await stops(added, /the release evidence omits the kept endowment/);
  });

  it("a missing receipt stops it", async () => {
    const setup = cloneSetup(plain);
    rmSync(linkDir(setup), { recursive: true });
    await stops(setup, "there is no retained author link");
  });

  it.each([
    ["campaign_id", "the receipt belongs to another campaign"],
    ["world_id", "the receipt belongs to another world"],
    ["pc_id", "the receipt belongs to another character"],
  ])("a receipt for another %s stops it", async (field, reason) => {
    const setup = cloneSetup(plain);
    await rewriteReceipt(setup, (r) => ({ ...r, link: { ...r.link, [field]: "other-identity" } }));
    await stops(setup, reason);
  });

  it.each(["setup_id", "proof_hash", "reserved_id", "link_hash", "subject_hash"])(
    "a receipt whose %s differs stops it",
    async (field) => {
      const setup = cloneSetup(plain);
      await rewriteReceipt(setup, (r) =>
        field === "reserved_id"
          ? { ...r, link: { ...r.link, reserved_id: `${RESERVED_ID}-other` } }
          : { ...r, [field]: "d".repeat(64) },
      );
      await stops(setup, `the retained author link differs in ${field}`);
    },
  );

  it("one receipt is judged: a file that changes after the first read cannot lend it two values", async () => {
    const setup = cloneSetup(plain);
    const retained = () => {
      const files = readdirSync(linkDir(setup));
      expect(files).toHaveLength(1);
      return join(linkDir(setup), files[0]!);
    };
    // the later file: right setup identity, another character. The first file: right in everything but the setup identity
    await rewriteReceipt(setup, (r) => ({ ...r, link: { ...r.link, pc_id: "pc-other" } }));
    const later = readFileSync(retained());
    await rewriteReceipt(setup, (r) => ({
      ...r,
      link: { ...r.link, pc_id: setup.pcId },
      setup_id: "d".repeat(64),
      proof_hash: "e".repeat(64),
    }));
    let reads = 0;
    const fs: FsOps = Object.create(nodeFs, {
      readFile: {
        value: async (path: string) => {
          if (!path.startsWith(linkDir(setup))) return nodeFs.readFile(path);
          reads += 1;
          return reads === 1 ? nodeFs.readFile(path) : later;
        },
      },
    }) as FsOps;
    await stops(setup, "the retained author link differs in setup_id, proof_hash", {
      ledgerFs: fs,
    });
    expect(reads).toBe(1);
  });

  it("another key, another character or another campaign stops it", async () => {
    const setup = cloneSetup(plain);
    await stops(setup, "the strict setup of this campaign is not verified", {
      strictSetupMacKey: Buffer.alloc(32, 1),
    });
    await stops(setup, "no released character is held", { pcId: "pc-other" });
    await stops(setup, /campaign/, { campaignId: "campaign-other" });
  });

  it("a campaign with no custody stops it", async () => {
    const setup = await rebuild(plain, (g) =>
      g.writes[0]!.key.endsWith("/locus-custody") ? null : g,
    );
    await stops(setup, "no physical-locus custody is held for the character");
  });

  it("a write whose outcome is unknown is reported as unknown, never as recorded", async () => {
    const setup = cloneSetup(plain);
    const campaignFs: FsOps = {
      ...nodeFs,
      appendDurable: () => Promise.reject(new Error("EIO")),
    };
    await expect(recordSetupAcquisition(params(setup, { campaignFs }))).resolves.toMatchObject({
      status: "UNKNOWN_OUTCOME",
    });
  });
});

/** A ruled outcome of the live shape, with nothing committed behind it. */
const unruledOutcome = (r: SetupAcquisition, outcome: "RECOGNIZED" | "WITHHELD") => {
  const pin = { group_id: "e-o1b-test:none", revision: 1, group_sha256: "d".repeat(64) };
  return {
    campaign_id: r.campaign_id,
    world_id: r.world_id,
    pc_id: r.pc_id,
    recognition_id: "e".repeat(64),
    recognition: pin,
    acquisition: pin,
    outcome,
    ...(outcome === "RECOGNIZED"
      ? { correspondence: pin, locus_id: "locus-nowhere", earned_place_id: "f".repeat(64) }
      : {}),
  };
};

describe("case 8: the outcome slot, live under E-O2 (raw, plain)", () => {
  it.each(["RECOGNIZED", "WITHHELD"] as const)(
    "a %s outcome with no acquisition or ruling behind it is refused",
    async (outcome) => {
      await refusedRaw(
        plain,
        (g, r) => ({
          ...g,
          writes: [
            {
              ...g.writes[0]!,
              key: setupEarnedPlaceKey(r.pc_id),
              value: unruledOutcome(r, outcome),
            },
          ],
        }),
        "REFERENCE_INVALID",
        // the live rule's cut check answers first: there is no ruling for this outcome to follow
        "the setup cut has closed: something was committed after the recognition ruling",
      );
    },
  );
});

describe("case 11: the ordinary path", () => {
  it("the two owner steps, with or without a statement, end at custody with no epistemic record and no new slot", async () => {
    for (const source of [plain, bare])
      await onCopy(source, async (campaign, setup) => {
        const custody = campaign.store.getFact(worldPcLocusCustodyKey(setup.pcId))!;
        expect(campaign.store.lookupReceipt(custody.provenance.intent_id)!.revision).toBe(
          campaign.store.head().revision,
        );
        expect(campaign.store.listFacts().filter((f) => f.owner === "epistemic_access")).toEqual(
          [],
        );
        expect(campaign.verify()).toEqual([]);
      });
  });
});

const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });

describe("case 12: the reserved identifier stays in the sealed record", () => {
  it("is in no other fact, Mirror, status, observation, player view or referee file", async () => {
    const setup = cloneSetup(plain);
    await expect(recordSetupAcquisition(params(setup))).resolves.toMatchObject({
      status: "RECORDED",
    });

    // an observation after the acquisition gives the referee a fresh input and the player a view
    const host = startScriptedHost(setup.dirs, endowmentPolicy());
    const observed = await observeSurroundings({
      campaignDir: setup.dirs.campaignDir,
      campaignId: setup.campaignId,
      pcId: setup.pcId,
      terminal: scriptedTerminal("confirm"),
    }).finally(() => host.stop());
    expect(observed.status).toBe("OBSERVATION_RECEIVED");

    const opened = await openSession({
      campaignDir: setup.dirs.campaignDir,
      campaignId: setup.campaignId,
    });
    if (!opened.ok) throw new Error(JSON.stringify(opened.refusal));
    const status = await characterStatus(opened.session, setup.dirs.operatorDir);
    expect(status.details.length).toBeGreaterThan(0);
    await opened.session.close();

    const campaign = await openSetup(setup);
    try {
      const holders = campaign.store
        .listFacts()
        .filter((f) => JSON.stringify(f.value).includes(RESERVED_ID));
      expect(holders.map((f) => f.key)).toEqual([setupAcquisitionKey(setup.pcId)]);
      const mirror = mirrorItems(readKeepFile(setup).contract);
      expect(mirror.length).toBeGreaterThan(0);
      const view = readCurrentObservationGlance(
        bindTrustedCurrentPlayerContext({ view: campaign.store, recipient_id: setup.pcId }),
        { operation: "read_current_observation_glance" },
      );
      expect(view).toMatchObject({ ok: true });
      for (const shown of [mirror, status, observed, view])
        expect(JSON.stringify(shown)).not.toContain(RESERVED_ID);
    } finally {
      await campaign.close();
    }

    // trusted-side state holds it in the keep and the receipt only; nothing sent to or received from a referee does
    const files = filesUnder(setup.dirs.operatorDir);
    const holding = files.filter((path) => readFileSync(path, "utf8").includes(RESERVED_ID));
    expect(holding.sort()).toEqual([keepPath(setup), ...filesUnder(linkDir(setup))].sort());
    expect(files.filter((path) => path.includes("referee")).length).toBeGreaterThan(0);
  });
});
