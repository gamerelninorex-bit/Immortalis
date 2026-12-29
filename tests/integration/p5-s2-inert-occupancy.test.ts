import { TRUST_GM_2_CATALOGUE } from "../support/trust-gm-2-scoped-deltas.ts";
import { GATHER_OTHERS_1_CATALOGUE } from "../support/gather-others-1-scoped-deltas.ts";
import { ARRIVE_LOOK_1_CHECKPOINT_SUFFIX } from "../support/arrive-look-1-scoped-deltas.ts";
import { FORCE_1A_CHECKPOINT_SEGMENT } from "../support/force-1a-scoped-deltas.ts";
import { FORCE_2A_CHECKPOINT_SEGMENT } from "../support/force-2a-scoped-deltas.ts";
import { FORCE_2B_CHECKPOINT_SEGMENT } from "../support/force-2b-scoped-deltas.ts";
import {
  T_ACT2_A3_A2_CATALOGUE,
  T_ACT2_A3_A2_CHECKPOINT_SEGMENT,
} from "../support/t-act2-a3-a2-scoped-deltas.ts";
import { T_ACT2_A1_CATALOGUE } from "../support/t-act2-a1-scoped-deltas.ts";
import { CIVIC_P0_CATALOGUE } from "../support/act-civic-p0-scoped-deltas.ts";
import { T_ACT2_R1_CATALOGUE, r1CheckpointId } from "../support/t-act2-r1-scoped-deltas.ts";
/* eslint-disable @typescript-eslint/no-explicit-any -- the witnesses poke at raw groups, manifests, snapshots and journal bytes */
// P5 S2 WITNESSES. Everything here is a refusal or an identity witness of the DORMANT typed Population workshop pickup occupancy surface.
// Nothing writes the kind, nothing here is a positive registration, and the values used (tests/support/p5-s2-occupancy-fixture.ts) are
// NONCANONICAL shape fixtures: no profile was adopted, no duration was authored, no election was accepted and no original possession
// receipt exists behind any pin. A structurally valid fixture proves no receipt and publishes nothing: every attempt to publish one refuses.
import { SET_1_STRICT_S1_CATALOGUE } from "../support/set-1-strict-s1-scoped-deltas.ts";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY,
  OOC_HOLD_INSTRUCTION,
  canonicalJson,
  isReservedGipWorkshopPickupReleaseWrite,
  isReservedPopulationWorkshopPickupOccupancyWrite,
  isReservedWorldWorkshopPickupPossessionWrite,
  populationWorkshopPickupOccupancyKey,
  type CommitGroup,
  type JournalEntry,
  type OwnerFact,
} from "@immortalis/contracts";
import {
  CANONICAL_OWNER_REGISTRY,
  CampaignCore,
  canonicalAdmission,
  createFileCampaign,
  emptyState,
  entryHash,
  groupSha256,
  legacyContractAdmission,
  nodeFs,
  openFileCampaign,
  sha256Canonical,
  storeBindings,
  verifyCanonicalIntegrity,
  type CampaignStore,
  type WriteAdmission,
} from "@immortalis/engine";
import { group, write, TEST_OWNERS } from "@immortalis/testkit";
import {
  FIXTURE_ADMISSION,
  SYNTH_EXTENSION,
  copyPackage,
  foreignGroup,
  forgeAppend,
  journalOf,
  manifestOf,
  must,
  openCounting,
  reopen,
  seededRig,
  tempDir,
} from "./b2-support.ts";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import {
  WORKSHOP_G0_FIXTURE_BASE,
  workshopCandidates,
  workshopCurrentGeneration,
  workshopEconomyForwardGeneration,
  selectWorkshopGeneration,
} from "../../packages/engine/src/owners/workshop/generation.ts";
import { WORKSHOP_CHARTER_RULE } from "../../packages/engine/src/owners/workshop/source.ts";
import {
  B3_ECONOMY_FORWARD_HISTORY_SEGMENT,
  IF6B_POLICY,
} from "../../packages/engine/src/temporal/if6b-stage.ts";
import { PICKUP_POSSESSION_CHECKPOINT_SEGMENT } from "../../packages/engine/src/owners/pickup-possession.ts";
import { PICKUP_OCCUPANCY_CHECKPOINT_SEGMENT } from "../../packages/engine/src/owners/pickup-occupancy.ts";
import { PICKUP_RELEASE_CHECKPOINT_SEGMENT } from "../../packages/engine/src/owners/pickup-release.ts";
import {
  HistoryIndex,
  type Location,
} from "../../packages/engine/src/persistence/history-index.ts";
import {
  emptyHealthProjection,
  healthSeedDigest,
} from "../../packages/engine/src/temporal/health-guard.ts";
import { P5_S2_CATALOGUE, P5_S2_PREVIOUS_CATALOGUE } from "../support/p5-s2-scoped-deltas.ts";
import { P5_S1_PREVIOUS_CATALOGUE } from "../support/p5-s1-scoped-deltas.ts";
import { P5_S0_PREVIOUS_CATALOGUE } from "../support/p5-s0-scoped-deltas.ts";
import {
  S2_KEY,
  noncanonicalClosedPossessed,
  noncanonicalClosedRefused,
  noncanonicalClosedUnstarted,
  noncanonicalOpen,
} from "../support/p5-s2-occupancy-fixture.ts";
import { E_OWNER_V2_CHECKPOINT_SEGMENT } from "../support/e-o2-scoped-deltas.ts";
import { FORCE_2C_CHECKPOINT_SEGMENT } from "../support/force-2c-scoped-deltas.ts";
import { OFFICE_1_CHECKPOINT_SEGMENT } from "../support/office-1-scoped-deltas.ts";
import { OFFICE_2A_CHECKPOINT_SEGMENT } from "../support/office-2a-scoped-deltas.ts";

const REFUSAL = "dormant workshop pickup occupancy surface";
const FACET = FACET_POPULATION_WORKSHOP_PICKUP_OCCUPANCY;
const C = "p5-s2-campaign";
const value = () => noncanonicalOpen();

/** Every way a group can touch the dormant surface: by registered address, by facet, by label, by alias, by subtree root, by the reserved Population leaves, under an OOC instruction basis, or hidden behind a lawful write. */
const SURFACES: readonly (readonly [string, (n: number) => CommitGroup])[] = [
  [
    "the registered address under its own Population owner and facet",
    (n) =>
      group(C, n, [write(S2_KEY, value(), { owner: "population", facet: FACET })], {
        owner: "population",
        facet: FACET,
      }),
  ],
  [
    "the registered address under an unrelated owner and facet",
    (n) => group(C, n, [write(S2_KEY, value())]),
  ],
  [
    "the registered address under another real owner's facet (wrong owner and kind)",
    (n) =>
      group(C, n, [write(S2_KEY, value(), { owner: "world_state", facet: "world_profile" })], {
        owner: "world_state",
        facet: "world_profile",
      }),
  ],
  [
    "the occupancy facet on an unrelated key",
    (n) => group(C, n, [write("p5/unrelated/key", value(), { facet: FACET })], { facet: FACET }),
  ],
  ["an alias below the reserved subtree", (n) => group(C, n, [write(`${S2_KEY}/alias`, value())])],
  [
    "the bare reserved namespace root",
    (n) => group(C, n, [write("population-p5-pickup-occupancy", value())]),
  ],
  [
    "the occupancy slot of a PC whose identifier is `ledger` (an ordinary slot of the namespace, dormant like every other)",
    (n) => group(C, n, [write(populationWorkshopPickupOccupancyKey("ledger"), value())]),
  ],
  [
    "the occupancy slot of a PC whose identifier is `close` (an ordinary slot of the namespace, dormant like every other)",
    (n) => group(C, n, [write(populationWorkshopPickupOccupancyKey("close"), value())]),
  ],
  [
    "a group labelled with the occupancy facet whose writes carry another facet",
    (n) => group(C, n, [write("p5/unrelated/key", value())], { facet: FACET }),
  ],
  [
    "a reserved write hidden behind a lawful first write",
    (n) => group(C, n, [write("p5/lawful/first", 1), write(S2_KEY, value())]),
  ],
  [
    "a reserved write carried inside an OOC instruction group (the out-of-character economy basis is no bypass)",
    (n) =>
      group(C, n, [
        write("p5/ooc/hold", 1, { basis: OOC_HOLD_INSTRUCTION }),
        write(S2_KEY, value(), { basis: OOC_HOLD_INSTRUCTION }),
      ]),
  ],
];

/** The values a writer might offer: every well-formed lifecycle value and malformed ones. A malformed record is refused exactly as a valid one is. */
const VALUES: readonly (readonly [string, () => unknown])[] = [
  ["a well-formed version 1 OPEN value", () => noncanonicalOpen()],
  ["a well-formed version 2 CLOSED value (successful arm)", () => noncanonicalClosedPossessed()],
  ["a well-formed version 2 CLOSED value (refused arm)", () => noncanonicalClosedRefused()],
  [
    "a well-formed version 2 CLOSED value (proved-unstarted arm)",
    () => noncanonicalClosedUnstarted(),
  ],
  ["a value with an extra field", () => ({ ...noncanonicalOpen(), price: 5 })],
  [
    "an OPEN value whose workforce is INCLUDED",
    () => {
      const value = JSON.parse(JSON.stringify(noncanonicalOpen()));
      value.workforce.status = "INCLUDED";
      return value;
    },
  ],
  [
    "a CLOSED value whose terminal is UNKNOWN",
    () => ({ ...noncanonicalClosedPossessed(), terminal: { arm: "UNKNOWN" } }),
  ],
  [
    "a CLOSED refused value carrying an invented refusal receipt",
    () => {
      const value = JSON.parse(JSON.stringify(noncanonicalClosedRefused()));
      value.terminal.receipt = {
        group_id: "g",
        intent_id: "i",
        revision: 1,
        group_sha256: "0".repeat(64),
      };
      return value;
    },
  ],
  [
    "an OPEN value whose duration is zero",
    () => {
      const value = JSON.parse(JSON.stringify(noncanonicalOpen()));
      value.interval.duration.value = 0;
      return value;
    },
  ],
  ["a scalar", () => 1],
  ["null", () => null],
];

interface Policy {
  readonly owners: any;
  readonly admission?: WriteAdmission;
}
const extensionWrapped = (): Policy => {
  const bindings = storeBindings(SYNTH_EXTENSION, FIXTURE_ADMISSION);
  if (!bindings.ok) throw new Error("bindings");
  return { owners: bindings.value.owners, admission: bindings.value.admission };
};
/** an admission that would fail the test if it were ever consulted: the refusal must come from the commit core, ahead of every admission */
const NEVER_CONSULTED: WriteAdmission = {
  check: () => {
    throw new Error("the admission was consulted for a dormant surface");
  },
  verifyHistorical: () => {
    throw new Error("the admission was consulted for a dormant surface");
  },
};
/** The admitted policies: raw structural, canonical, legacy-contract wrapper, extension wrapper, an admission recorded under an OLDER identity, and doubles. */
const POLICIES: Readonly<Record<string, () => Policy>> = {
  "no admission (raw structural store)": () => ({ owners: TEST_OWNERS }),
  "canonical admission": () => ({
    owners: CANONICAL_OWNER_REGISTRY,
    admission: canonicalAdmission,
  }),
  "legacy-contract wrapper over canonical": () => ({
    owners: CANONICAL_OWNER_REGISTRY,
    admission: legacyContractAdmission(canonicalAdmission),
  }),
  "extension-wrapped fixture admission": extensionWrapped,
  "canonical admission recorded under an OLDER generation identity": () => ({
    owners: CANONICAL_OWNER_REGISTRY,
    admission: {
      ...canonicalAdmission,
      historyVerificationId: "R1-an-older-generation-identity",
      checkpointVerifierId: "R1-an-older-generation-identity",
    },
  }),
  "an admission that admits everything": () => ({
    owners: CANONICAL_OWNER_REGISTRY,
    admission: { check: () => null, verifyHistorical: () => null },
  }),
  "an admission that must never be consulted": () => ({
    owners: CANONICAL_OWNER_REGISTRY,
    admission: NEVER_CONSULTED,
  }),
};

const bytesOf = (dir: string) =>
  ["manifest.json", "journal.jsonl"].map((f) => readFileSync(join(dir, f)));

describe("S2 live refusal: the dormant surface is refused under every admitted policy, ahead of admission", () => {
  for (const [policyName, policyOf] of Object.entries(POLICIES)) {
    describe(policyName, () => {
      it.each(SURFACES)("refuses %s, leaving the store byte-identical", async (_name, make) => {
        const dir = tempDir();
        const policy = policyOf();
        const store = await must(createFileCampaign(dir, { campaignId: C, ...policy }));
        const head = store.head();
        const facts = store.listFacts();
        const before = bytesOf(dir);
        const attempt = make(9100);
        expect(await store.commit(attempt)).toMatchObject({
          ok: false,
          error: { code: "KEY_NOT_ADMITTED", message: REFUSAL },
        });
        expect(store.head()).toEqual(head);
        expect(store.listFacts()).toEqual(facts);
        expect(store.lookupReceipt(attempt.intent_id)).toBeNull();
        expect(bytesOf(dir)).toEqual(before);
        await store.close();
        const reopened = await must(openFileCampaign(dir, { ...policy }));
        expect(reopened.head()).toEqual(head);
        // a reopened store refuses it too: the refusal is not session state
        expect(await reopened.commit(attempt)).toMatchObject({
          ok: false,
          error: { message: REFUSAL },
        });
        await reopened.close();
      });
    });
  }

  describe("a malformed record is refused exactly as a well-formed one is, without mutation", () => {
    for (const [policyName, policyOf] of Object.entries(POLICIES))
      it.each(VALUES)(
        `${policyName}: refuses %s at the registered address`,
        async (_name, make) => {
          const dir = tempDir();
          const policy = policyOf();
          const store = await must(createFileCampaign(dir, { campaignId: C, ...policy }));
          const head = store.head();
          const before = bytesOf(dir);
          const attempt = group(
            C,
            9150,
            [write(S2_KEY, make() as never, { owner: "population", facet: FACET })],
            {
              owner: "population",
              facet: FACET,
            },
          );
          expect(await store.commit(attempt)).toMatchObject({
            ok: false,
            error: { code: "KEY_NOT_ADMITTED", message: REFUSAL },
          });
          expect(store.head()).toEqual(head);
          expect(bytesOf(dir)).toEqual(before);
          await store.close();
        },
      );
  });

  it("the harness is not vacuous: the same raw and permissive stores commit an ordinary group", async () => {
    for (const name of [
      "no admission (raw structural store)",
      "an admission that admits everything",
    ]) {
      const policy = POLICIES[name]!();
      const owners = name.startsWith("no admission") ? TEST_OWNERS : policy.owners;
      const store = await must(
        createFileCampaign(tempDir(), {
          campaignId: C,
          ...policy,
          owners: name.startsWith("no admission")
            ? owners
            : new Map([...CANONICAL_OWNER_REGISTRY, ...TEST_OWNERS]),
        }),
      );
      expect(await store.commit(group(C, 1, [write("p5/control", 1)]))).toMatchObject({ ok: true });
      await store.close();
    }
  });

  it("the control group commits where the consulting-forbidden admission is not asked, and a lawful write does not trip the refusal", async () => {
    // adjacent key spaces are not in the reserved namespace: the prefix is exact (a sibling spelling, a longer first segment, the
    // ordinary Population ledger of another population, and EVERY address of a Population whose ledger identifier is the old
    // reserved spelling, which S2 no longer reserves)
    const store = await must(createFileCampaign(tempDir(), { campaignId: C, owners: TEST_OWNERS }));
    let n = 1;
    for (const key of [
      "population-p5-pickup-occupancies/x",
      "population-p5-pickup-occupancy-x/ledger",
      "population/p5-other-population/ledger",
      "population/p5-pickup-occupancy/ledger",
      "population/p5-pickup-occupancy/close",
      "population/p5-pickup-occupancy/cohort/c1",
      "population/p5-pickup-occupancy/p5-pc",
      "population-pc/p5-pc/occupancy",
    ])
      expect(await store.commit(group(C, n++, [write(key, 1)])), key).toMatchObject({ ok: true });
    await store.close();
  });

  it("an occupancy-labelled group that names no key is already refused by the group schema, before the surface is even reached", () => {
    const core = new CampaignCore({
      campaignId: C,
      specLockSha256: "0".repeat(64),
      owners: TEST_OWNERS,
      state: emptyState(C),
      headSha256: "0".repeat(64),
    });
    const empty = { ...group(C, 1, []), facet: FACET };
    expect(core.prepare(empty)).toMatchObject({ ok: false, error: { code: "SCHEMA_INVALID" } });
  });

  it("the canonical admission itself also refuses, checked and verified directly (defence in depth behind the core)", () => {
    const state = emptyState(C);
    for (const [name, make] of SURFACES) {
      const attempt = make(9200);
      expect(canonicalAdmission.check(attempt, state), name).toMatchObject({
        code: "KEY_NOT_ADMITTED",
        message: REFUSAL,
      });
      expect(
        canonicalAdmission.verifyHistorical!(attempt, state, undefined as any, undefined as any),
        name,
      ).toMatchObject({ code: "KEY_NOT_ADMITTED", message: REFUSAL });
    }
  });
});

describe("S2 replay refusal: a recorded entry that holds the surface fails under every admitted policy", () => {
  /** One lawful journal entry from a raw store: the template every forged entry is cut from, and the positive control of the replay harness. */
  async function template() {
    const dir = tempDir();
    const store = await must(createFileCampaign(dir, { campaignId: C, owners: TEST_OWNERS }));
    await must(store.commit(group(C, 1, [write("p5/control", 1)])));
    await store.close();
    const [entry] = journalOf(dir);
    return {
      entry: entry!,
      genesis: manifestOf(dir).genesis_sha256 as string,
      spec: entry!.receipt.basis.spec_lock_sha256,
    };
  }
  const forge = (t: Awaited<ReturnType<typeof template>>, g: CommitGroup): JournalEntry => {
    const partial = {
      revision: 1,
      prev_sha256: t.genesis,
      group: g,
      receipt: {
        ...t.entry.receipt,
        group_id: g.group_id,
        intent_id: g.intent_id,
        group_sha256: groupSha256(g),
      },
    };
    return { ...partial, entry_sha256: entryHash(partial) } as JournalEntry;
  };
  const coreOf = (t: Awaited<ReturnType<typeof template>>, policy: Policy) =>
    new CampaignCore({
      campaignId: C,
      specLockSha256: t.spec,
      owners: policy.owners,
      ...(policy.admission ? { admission: policy.admission } : {}),
      state: emptyState(C),
      headSha256: t.genesis,
    });

  it("replays the lawful template entry (the positive control), so a forged entry is refused for the surface and not for the harness", async () => {
    const t = await template();
    expect(coreOf(t, POLICIES["no admission (raw structural store)"]!()).replay(t.entry)).toEqual({
      ok: true,
      value: undefined,
    });
  });

  for (const [policyName, policyOf] of Object.entries(POLICIES)) {
    it.each(SURFACES)(
      `${policyName}: replay refuses a forged entry holding %s`,
      async (_name, make) => {
        const t = await template();
        const forged = forge(t, make(9300));
        // hash chain, entry hash and receipt are all well formed: the only thing wrong with this entry is the surface it writes
        expect(forged.prev_sha256).toBe(t.genesis);
        expect(entryHash({ ...forged, entry_sha256: undefined } as any)).toBe(forged.entry_sha256);
        expect(coreOf(t, policyOf()).replay(forged)).toMatchObject({
          ok: false,
          error: {
            code: "REPLAY_MISMATCH",
            message: "entry is not a valid transition: KEY_NOT_ADMITTED",
          },
        });
        // and the live path of the very same group says WHY, in the surface's own words
        expect(coreOf(t, policyOf()).prepare(forged.group)).toMatchObject({
          ok: false,
          error: { code: "KEY_NOT_ADMITTED", message: REFUSAL },
        });
      },
    );
  }
});

describe("S2 persisted history: a forged package is refused on open, whatever it forges", () => {
  const forgeVariants: readonly (readonly [string, (n: number) => CommitGroup])[] = [
    [
      "an extension-owned write at the registered address",
      (n) => {
        const g = foreignGroup(n, S2_KEY);
        return { ...g, writes: g.writes.map((w) => ({ ...w, value: value() })) };
      },
    ],
    [
      "an extension-owned MALFORMED write at the registered address",
      (n) => {
        const g = foreignGroup(n, S2_KEY);
        return { ...g, writes: g.writes.map((w) => ({ ...w, value: { price: 5 } })) };
      },
    ],
    [
      "a Population write under the occupancy facet",
      (n) => {
        const g = foreignGroup(n, S2_KEY);
        return {
          ...g,
          owner: "population",
          facet: FACET,
          writes: g.writes.map((w) => ({
            ...w,
            owner: "population",
            facet: FACET,
            value: value(),
          })),
        };
      },
    ],
    [
      "a facet-labelled write on an unrelated key",
      (n) => {
        const g = foreignGroup(n, "p5/unrelated/forged");
        return { ...g, facet: FACET, writes: g.writes.map((w) => ({ ...w, facet: FACET })) };
      },
    ],
    ["an alias below the reserved subtree", (n) => foreignGroup(n, `${S2_KEY}/alias`)],
    [
      "the occupancy slot of a PC whose identifier is `ledger`",
      (n) => foreignGroup(n, populationWorkshopPickupOccupancyKey("ledger")),
    ],
  ];

  it.each(forgeVariants)(
    "refuses a journal tail holding %s (strict replay, extension-wrapped policy)",
    async (_name, make) => {
      const rig = await seededRig(tempDir());
      await rig.campaign.close();
      const forged = copyPackage(rig.dir);
      forgeAppend(forged, [make(9400)]);
      for (const audit of [false, true]) {
        const reopened = await reopen(forged, FIXTURE_ADMISSION, { audit });
        if (reopened.ok) await reopened.value.close();
        expect(reopened, `audit=${audit}`).toMatchObject({
          ok: false,
          error: { code: "REPLAY_MISMATCH", message: expect.stringContaining("KEY_NOT_ADMITTED") },
        });
      }
    },
  );

  it("refuses a forged tail BEHIND a verified checkpoint: the v2 package is migrated through one strict replay, which refuses it", async () => {
    const rig = await seededRig(tempDir());
    for (let n = rig.store.head().revision; n < 129; n++)
      await must(rig.store.commit(foreignGroup(n + 4000)));
    await rig.campaign.close();
    expect(manifestOf(rig.dir).head.checkpoint.revision).toBe(128);
    const forged = copyPackage(rig.dir);
    forgeAppend(forged, [forgeVariants[2]![1](9500)]);
    const checked = await openCounting(forged);
    if (checked.opened.ok) await checked.opened.value.close();
    expect(checked.opened).toMatchObject({
      ok: false,
      error: { code: "REPLAY_MISMATCH", message: expect.stringContaining("KEY_NOT_ADMITTED") },
    });
  });

  /**
   * An attacker's tooling: take a lawful package at revision 127, forge the 128th entry, and publish a SELF-CONSISTENT v2 checkpoint over it
   * with the engine's own index writer, so that the manifest seal, the state digest, the last-entry publication proof, the history index and
   * the guard seed all agree. Nothing but the policy the entry is judged under can tell it from an honest checkpoint.
   */
  async function forgeCheckpointedPackage(
    source: string,
    forgedGroup: CommitGroup,
  ): Promise<string> {
    const forged = copyPackage(source);
    forgeAppend(forged, [forgedGroup]); // lowers to v1 and appends one structurally valid entry at revision 128
    const m = manifestOf(forged);
    expect(m.head.revision).toBe(128);
    const lines = readFileSync(join(forged, "journal.jsonl"))
      .subarray(0, m.head.journal_bytes)
      .toString("utf8")
      .split("\n")
      .filter(Boolean);
    const entries = journalOf(forged);
    let offset = 0;
    const additions: [string, Location][] = [];
    let last: Location | null = null;
    entries.forEach((entry, i) => {
      const length = Buffer.byteLength(lines[i]!) + 1;
      const location: Location = {
        offset,
        length,
        sha256: entry.entry_sha256,
        checked: true,
        revision: entry.revision,
      };
      additions.push(
        [`i:${entry.group.intent_id}`, location],
        [`g:${entry.group.group_id}`, location],
      );
      last = location;
      offset += length;
    });
    mkdirSync(join(forged, "history"), { recursive: true });
    const policyId = r1CheckpointId(FIXTURE_ADMISSION.checkpointVerifierId!);
    const index = new HistoryIndex(forged, nodeFs, sha256Canonical(policyId));
    const root = await index.extend(null, additions, 128);
    const { self_sha256: _drop, format_version: _v, ...base } = m;
    void _drop;
    void _v;
    const body = {
      ...base,
      format_version: 2 as const,
      genesis_format_version: 1 as const,
      head: {
        ...m.head,
        checkpoint: {
          revision: m.head.revision,
          state_sha256: m.head.state_sha256,
          journal_entries: m.head.journal_entries,
          journal_bytes: m.head.journal_bytes,
          journal_head_sha256: m.head.journal_head_sha256,
          index: root,
          last_entry: last,
          verification_policy: policyId,
          health_guard_seed: healthSeedDigest(
            m.campaign_id,
            m.head.revision,
            m.head.journal_head_sha256,
            policyId,
            emptyHealthProjection,
          ),
        },
      },
    };
    writeFileSync(
      join(forged, "manifest.json"),
      `${canonicalJson({ ...body, self_sha256: sha256Canonical(body) })}\n`,
    );
    return forged;
  }

  it("a SELF-CONSISTENT forged checkpoint over a LAWFUL 128th entry opens warm with no replay (the forgery tooling is sound, so the surface is the only difference)", async () => {
    const rig = await seededRig(tempDir());
    for (let n = rig.store.head().revision; n < 127; n++)
      await must(rig.store.commit(foreignGroup(n + 4000)));
    expect(rig.store.head().revision).toBe(127);
    await rig.campaign.close();
    const forged = await forgeCheckpointedPackage(rig.dir, foreignGroup(9600));
    const control = await openCounting(forged);
    expect(control.opened.ok).toBe(true);
    expect(control.calls()).toBe(0);
    if (control.opened.ok) {
      expect(control.opened.value.head().revision).toBe(128);
      await control.opened.value.close();
    }
  });

  it.each(forgeVariants)(
    "refuses a SELF-CONSISTENT forged checkpoint whose 128th entry holds %s: the surface forces the strict replay that judges it",
    async (_name, make) => {
      const rig = await seededRig(tempDir());
      for (let n = rig.store.head().revision; n < 127; n++)
        await must(rig.store.commit(foreignGroup(n + 4000)));
      await rig.campaign.close();
      const forged = await forgeCheckpointedPackage(rig.dir, make(9700));
      const cp = manifestOf(forged).head.checkpoint;
      // exactly what a warm open would trust: the current verifier policy, a valid seed, a proof-consistent last entry
      expect(cp.verification_policy).toBe(r1CheckpointId(FIXTURE_ADMISSION.checkpointVerifierId!));
      expect(cp.revision).toBe(128);
      const opened = await openCounting(forged);
      if (opened.opened.ok) await opened.opened.value.close();
      expect(opened.opened).toMatchObject({
        ok: false,
        error: { code: "REPLAY_MISMATCH", message: expect.stringContaining("KEY_NOT_ADMITTED") },
      });
      // the journal was strictly replayed up to the forged entry (a warm open reads none), and the guard is what forced it
      expect(opened.calls()).toBe(127);
    },
  );
});

describe("S2 legacy history: a valid history that never touched the surface reopens unchanged, cold and under the strict audit", () => {
  it("reopens a lawful package byte-identically in head and facts, holds nothing on any dormant surface, and reports no integrity violation", async () => {
    const rig = await seededRig(tempDir());
    for (let n = rig.store.head().revision; n < 129; n++)
      await must(rig.store.commit(foreignGroup(n + 4000)));
    const head = rig.store.head();
    const facts = rig.store.listFacts();
    const journal = readFileSync(join(rig.dir, "journal.jsonl"));
    await rig.campaign.close();
    expect(
      facts.filter(
        (f) =>
          isReservedGipWorkshopPickupReleaseWrite(f) ||
          isReservedWorldWorkshopPickupPossessionWrite(f) ||
          isReservedPopulationWorkshopPickupOccupancyWrite(f),
      ),
    ).toEqual([]);
    for (const audit of [false, true]) {
      const reopened = await must(reopen(rig.dir, FIXTURE_ADMISSION, { audit }));
      expect(reopened.store.head(), `audit=${audit}`).toEqual(head);
      expect(reopened.store.listFacts(), `audit=${audit}`).toEqual(facts);
      expect(verifyCanonicalIntegrity(reopened.store)).not.toContainEqual(
        expect.objectContaining({ code: "OCCUPANCY_NOT_ADMITTED" }),
      );
      await reopened.close();
    }
    // opening, even strictly, writes nothing to the journal
    expect(readFileSync(join(rig.dir, "journal.jsonl"))).toEqual(journal);
  });
});

describe("S2 canonical integrity: a persisted record of the kind is fabricated by construction", () => {
  const factOf = (
    key: string,
    v: unknown = value(),
    owner = "population",
    facet = FACET,
  ): OwnerFact =>
    ({
      key,
      owner,
      facet,
      value: v,
      unit: null,
      basis: "b",
      secrecy: "s",
      version: 1,
      provenance: { group_id: "g", intent_id: "i", cause: "c", rule: {} },
    }) as unknown as OwnerFact;
  const storeOf = (facts: OwnerFact[]) =>
    ({ listFacts: () => facts, lookupReceipt: () => null }) as unknown as CampaignStore;
  const fabricated = (key: string) => [
    expect.objectContaining({ key, code: "OCCUPANCY_NOT_ADMITTED" }),
  ];

  it("reports the registered address however well the value is shaped, at either lifecycle version and in every terminal arm", () => {
    for (const v of [
      noncanonicalOpen(),
      noncanonicalClosedPossessed(),
      noncanonicalClosedRefused(),
      noncanonicalClosedUnstarted(),
    ])
      expect(verifyCanonicalIntegrity(storeOf([factOf(S2_KEY, v)]))).toEqual(fabricated(S2_KEY));
  });

  it("reports the registered address however badly the value or the owner and facet are shaped", () => {
    for (const fact of [
      factOf(S2_KEY, { price: 5 }),
      factOf(S2_KEY, 1),
      factOf(S2_KEY, value(), "world_state", "world_profile"),
    ])
      expect(verifyCanonicalIntegrity(storeOf([fact]))).toEqual(fabricated(S2_KEY));
  });

  it("reports an alias, and the slots of PCs named `ledger` and `close`, inside the namespace: the whole namespace is the reserved surface", () => {
    for (const key of [
      `${S2_KEY}/alias`,
      populationWorkshopPickupOccupancyKey("ledger"),
      populationWorkshopPickupOccupancyKey("close"),
    ])
      expect(verifyCanonicalIntegrity(storeOf([factOf(key)])), key).toEqual(fabricated(key));
  });

  it("reports the occupancy facet on another owner's key, never as an admitted fact", () => {
    expect(
      verifyCanonicalIntegrity(
        storeOf([factOf("gip/institution/i/identity", value(), "gip", FACET)]),
      ),
    ).toEqual(fabricated("gip/institution/i/identity"));
  });

  it("does not report the neighbouring key spaces: the refusal is exact", () => {
    for (const key of [
      "population-p5-pickup-occupancies/x",
      "population-pc/p5-pc/occupancy",
      "population/p5-pickup-occupancy/ledger",
      "population/p5-pickup-occupancy/close",
      "population/p5-pickup-occupancy/cohort/c1",
    ])
      expect(
        verifyCanonicalIntegrity(
          storeOf([factOf(key, 1, "population", "population_pc_occupancy")]),
        ),
        key,
      ).not.toContainEqual(expect.objectContaining({ code: "OCCUPANCY_NOT_ADMITTED" }));
  });
});

describe("S2 checkpoint identity: the verifier segment is additive and the selected history identity is untouched", () => {
  // the recorded history identity of the canonical admission at the S2 base (unchanged since): S2 appends a checkpoint-only segment and rewrites nothing
  const CANONICAL_HISTORY =
    "R1-stage-one-v1.1@2026-10-23T09:27:39.157Z+S1-P1@2026-10-23T12:26:49.599Z+GM-INITIAL-BOOTSTRAP-V9@2026-11-01T12:13:53.634Z+C1C2-V0.4@2026-11-03T00:51:23.053Z+INITIAL_LOCALITY_PARSER_V2+INITIAL_LOCALITY_PROVENANCE_V1+MS-SETUP-V08@2026-11-09T00:43:08.394Z+MS_ACTOR_PARSER_V1+ROADBED-FREIGHT-FI@2026-11-13T06:14:52.876Z+S4-INITIAL-LEDGER@2026-11-15T13:54:22.606Z/2026-11-15T14:02:45.229Z+BRIEF@2026-11-17T04:59:46.616Z+POPULATION-STAGE-AUTHORITY-V2+CAL-TIME-T1-CLOCK-ORIGIN@2026-11-18T22:23:26.085Z+MS-V3-CLOCK-STEP-B2-ORIGIN+GM-WAIT-W2-CUSTODY-V1@2026-11-22T17:48:36.869Z";
  const ACT =
    "+ACT-1A.1-V1@2026-11-29T09:21:47.349Z+TIMBER-QUALIFICATION-V1+ACT-1A.1-CLOSED-LOCK-PAIR-V1+ACT-1A.1-CLOSED-LOCK-THIRD-CIVIC-P0-V1";
  const HEALTH = "+HEALTH-1A-1-G-CHECKPOINT-V1";

  it("appends exactly one segment after S1's, and leaves historyVerificationId byte-identical", () => {
    expect(PICKUP_OCCUPANCY_CHECKPOINT_SEGMENT).toBe("+P5-S2-INERT-OCCUPANCY-V1");
    expect(PICKUP_RELEASE_CHECKPOINT_SEGMENT).toBe("+P5-S1-INERT-RELEASE-V1");
    expect(PICKUP_POSSESSION_CHECKPOINT_SEGMENT).toBe("+P5-S0-INERT-POSSESSION-V1");
    expect(canonicalAdmission.historyVerificationId).toBe(CANONICAL_HISTORY);
    expect(canonicalAdmission.checkpointVerifierId).toBe(
      CANONICAL_HISTORY +
        ACT +
        HEALTH +
        PICKUP_POSSESSION_CHECKPOINT_SEGMENT +
        PICKUP_RELEASE_CHECKPOINT_SEGMENT +
        PICKUP_OCCUPANCY_CHECKPOINT_SEGMENT +
        T_ACT2_A3_A2_CHECKPOINT_SEGMENT +
        FORCE_1A_CHECKPOINT_SEGMENT +
        E_OWNER_V2_CHECKPOINT_SEGMENT +
        FORCE_2A_CHECKPOINT_SEGMENT +
        FORCE_2B_CHECKPOINT_SEGMENT +
        OFFICE_1_CHECKPOINT_SEGMENT +
        FORCE_2C_CHECKPOINT_SEGMENT +
        OFFICE_2A_CHECKPOINT_SEGMENT +
        ARRIVE_LOOK_1_CHECKPOINT_SUFFIX,
    );
    expect(FIXTURE_ADMISSION.checkpointVerifierId).toBe(
      FIXTURE_ADMISSION.historyVerificationId! +
        ACT +
        HEALTH +
        PICKUP_POSSESSION_CHECKPOINT_SEGMENT +
        PICKUP_RELEASE_CHECKPOINT_SEGMENT +
        PICKUP_OCCUPANCY_CHECKPOINT_SEGMENT +
        T_ACT2_A3_A2_CHECKPOINT_SEGMENT +
        FORCE_1A_CHECKPOINT_SEGMENT +
        E_OWNER_V2_CHECKPOINT_SEGMENT +
        FORCE_2A_CHECKPOINT_SEGMENT +
        FORCE_2B_CHECKPOINT_SEGMENT +
        OFFICE_1_CHECKPOINT_SEGMENT +
        FORCE_2C_CHECKPOINT_SEGMENT +
        OFFICE_2A_CHECKPOINT_SEGMENT +
        ARRIVE_LOOK_1_CHECKPOINT_SUFFIX,
    );
    for (const id of [
      FIXTURE_ADMISSION.historyVerificationId!,
      canonicalAdmission.historyVerificationId!,
    ])
      for (const needle of ["P5-S0", "P5-S1", "P5-S2"]) expect(id).not.toContain(needle);
  });

  it("migrates a package recorded under S1's policy by ONE strict replay, then reuses its seed with none", async () => {
    const rig = await seededRig(tempDir());
    for (let n = rig.store.head().revision; n < 129; n++)
      await must(rig.store.commit(foreignGroup(n + 4000)));
    const head = rig.store.head();
    const facts = rig.store.listFacts();
    await rig.campaign.close();
    const rewrite = (dir: string, change: (cp: Record<string, unknown>) => void) => {
      const m = manifestOf(dir);
      change(m.head.checkpoint);
      const { self_sha256: _drop, ...body } = m;
      void _drop;
      writeFileSync(
        join(dir, "manifest.json"),
        canonicalJson({ ...body, self_sha256: sha256Canonical(body) }),
      );
    };
    // a checkpoint verified under the policy of the base: S0's and S1's segments, none of S2's
    rewrite(rig.dir, (cp) => {
      cp.verification_policy = String(cp.verification_policy).replace(
        PICKUP_OCCUPANCY_CHECKPOINT_SEGMENT,
        "",
      );
    });
    const upgrade = await openCounting(rig.dir);
    expect(upgrade.opened.ok).toBe(true);
    expect(upgrade.calls()).toBe(head.revision);
    if (upgrade.opened.ok) {
      expect(upgrade.opened.value.head()).toEqual(head);
      expect(upgrade.opened.value.listFacts()).toEqual(facts);
      await upgrade.opened.value.close();
    }
    expect(manifestOf(rig.dir).head.checkpoint.verification_policy).toBe(
      r1CheckpointId(FIXTURE_ADMISSION.checkpointVerifierId!),
    );
    const warm = await openCounting(rig.dir);
    expect(warm.opened.ok).toBe(true);
    expect(warm.calls()).toBe(0);
    if (warm.opened.ok) await warm.opened.value.close();
  });
});

describe("S2 catalogue rotation: histories recorded under every previous catalogue keep resolving", () => {
  it("keeps S2's catalogue and every predecessor while later rotations advance the current pointer (SET-1's, then S3's, then S4's, then S5's, then S6's, then SET-1 strict setup S2's)", () => {
    expect(P5_S2_PREVIOUS_CATALOGUE).not.toBe(P5_S2_CATALOGUE);
    // S2's and SET-1 strict setup S1's catalogues are retained and byte-identical; the latest slice's rotation (SET-1 strict setup S2's) is the current one
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(TRUST_GM_2_CATALOGUE);
    expect(readdirSync("packages/engine/gm-wait-catalogue/manifests")).toContain(
      `${GATHER_OTHERS_1_CATALOGUE}.json`,
    );
    expect(readdirSync("packages/engine/gm-wait-catalogue/manifests")).toContain(
      `${T_ACT2_A1_CATALOGUE}.json`,
    );
    expect(readdirSync("packages/engine/gm-wait-catalogue/manifests")).toContain(
      `${T_ACT2_R1_CATALOGUE}.json`,
    );
    expect(readdirSync("packages/engine/gm-wait-catalogue/manifests")).toContain(
      `${CIVIC_P0_CATALOGUE}.json`,
    );
    expect(readdirSync("packages/engine/gm-wait-catalogue/manifests")).toContain(
      `${T_ACT2_A3_A2_CATALOGUE}.json`,
    );
    const retained = readdirSync("packages/engine/gm-wait-catalogue/manifests");
    for (const sha of [
      P5_S0_PREVIOUS_CATALOGUE,
      P5_S1_PREVIOUS_CATALOGUE,
      P5_S2_PREVIOUS_CATALOGUE,
      P5_S2_CATALOGUE,
      SET_1_STRICT_S1_CATALOGUE,
    ])
      expect(retained).toContain(`${sha}.json`);
  });

  it("resolves both Workshop generations recorded under the S2-previous (and the S1- and S0-previous) catalogue by their retained recipe, and refuses an altered recorded identity", () => {
    const inputs = {
      base: WORKSHOP_G0_FIXTURE_BASE,
      profileSha256: "1".repeat(64),
      laneX: { economyDraft: true, choiceSha256: "2".repeat(64) },
      noticeVerificationId: "proof",
    };
    for (const previous of [
      P5_S2_PREVIOUS_CATALOGUE,
      P5_S1_PREVIOUS_CATALOGUE,
      P5_S0_PREVIOUS_CATALOGUE,
    ])
      for (const generation of [
        workshopCurrentGeneration(IF6B_POLICY),
        workshopEconomyForwardGeneration(IF6B_POLICY, B3_ECONOMY_FORWARD_HISTORY_SEGMENT),
      ]) {
        const candidates = workshopCandidates(inputs, generation);
        const recorded = {
          source_rule_ref: WORKSHOP_CHARTER_RULE,
          history_verification_id: generation.identity(inputs),
          catalogue_sha256: previous,
        };
        const selected = selectWorkshopGeneration(candidates, recorded, WORKSHOP_CHARTER_RULE);
        expect(selected?.binding).toEqual({
          historyId: generation.identity(inputs),
          catalogueSha256: previous,
        });
        expect(selected).not.toBe(candidates[0]);
        expect(selected?.economyClass).toBe(generation.economyClass);
        expect(
          selectWorkshopGeneration(
            candidates,
            { ...recorded, history_verification_id: "altered" },
            WORKSHOP_CHARTER_RULE,
          ),
        ).toBeUndefined();
      }
  });
});
