import { TRUST_GM_1_CATALOGUE } from "../support/trust-gm-1-scoped-deltas.ts";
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
// P5 S0 WITNESSES. Everything here is a refusal or an identity witness of the DORMANT workshop pickup possession surface. Nothing writes the
// kind, nothing here is a positive possession, and the one value used (tests/support/p5-s0-possession-fixture.ts) is a NONCANONICAL shape
// fixture: no original acceptance, release, exercise, election or handling result exists behind any pin.
import { SET_1_STRICT_S1_CATALOGUE } from "../support/set-1-strict-s1-scoped-deltas.ts";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FACET_WORLD_WORKSHOP_PICKUP_POSSESSION,
  canonicalJson,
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
import { PICKUP_RELEASE_CHECKPOINT_SEGMENT } from "../../packages/engine/src/owners/pickup-release.ts";
import { PICKUP_OCCUPANCY_CHECKPOINT_SEGMENT } from "../../packages/engine/src/owners/pickup-occupancy.ts";
import {
  HistoryIndex,
  type Location,
} from "../../packages/engine/src/persistence/history-index.ts";
import {
  emptyHealthProjection,
  healthSeedDigest,
} from "../../packages/engine/src/temporal/health-guard.ts";
import { P5_S0_PREVIOUS_CATALOGUE, P5_S0_CATALOGUE } from "../support/p5-s0-scoped-deltas.ts";
import { P5_S2_CATALOGUE } from "../support/p5-s2-scoped-deltas.ts";
import {
  P5_KEY,
  P5_REF,
  P5_WORLD,
  noncanonicalPossession,
} from "../support/p5-s0-possession-fixture.ts";
import { E_OWNER_V2_CHECKPOINT_SEGMENT } from "../support/e-o2-scoped-deltas.ts";
import { FORCE_2C_CHECKPOINT_SEGMENT } from "../support/force-2c-scoped-deltas.ts";
import { OFFICE_1_CHECKPOINT_SEGMENT } from "../support/office-1-scoped-deltas.ts";
import { OFFICE_2A_CHECKPOINT_SEGMENT } from "../support/office-2a-scoped-deltas.ts";

const REFUSAL = "dormant workshop pickup possession surface";
const FACET = FACET_WORLD_WORKSHOP_PICKUP_POSSESSION;
const C = "p5-s0-campaign";
const value = () => noncanonicalPossession();

/** Every way a group can touch the dormant surface: by registered address, by facet, by label, by alias, by subtree root, or hidden behind a lawful write. */
const SURFACES: readonly (readonly [string, (n: number) => CommitGroup])[] = [
  [
    "the registered address under its own World-State owner and facet",
    (n) =>
      group(C, n, [write(P5_KEY, value(), { owner: "world_state", facet: FACET })], {
        owner: "world_state",
        facet: FACET,
      }),
  ],
  [
    "the registered address under an unrelated owner and facet",
    (n) => group(C, n, [write(P5_KEY, value())]),
  ],
  [
    "the possession facet on an unrelated key",
    (n) => group(C, n, [write("p5/unrelated/key", value(), { facet: FACET })], { facet: FACET }),
  ],
  ["an alias below the reserved subtree", (n) => group(C, n, [write(`${P5_KEY}/alias`, value())])],
  [
    "the bare reserved subtree root",
    (n) => group(C, n, [write(`world/${P5_WORLD}/pickup-possession`, value())]),
  ],
  [
    "a group labelled with the possession facet whose writes carry another facet",
    (n) => group(C, n, [write("p5/unrelated/key", value())], { facet: FACET }),
  ],
  [
    "a reserved write hidden behind a lawful first write",
    (n) => group(C, n, [write("p5/lawful/first", 1), write(P5_KEY, value())]),
  ],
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
/** The admitted policies: raw structural, canonical, legacy-contract wrapper, extension wrapper and a double that admits everything. */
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
  "an admission that admits everything": () => ({
    owners: CANONICAL_OWNER_REGISTRY,
    admission: { check: () => null, verifyHistorical: () => null },
  }),
};

const bytesOf = (dir: string) =>
  ["manifest.json", "journal.jsonl"].map((f) => readFileSync(join(dir, f)));

describe("S0 live refusal: the dormant surface is refused under every admitted policy, ahead of admission", () => {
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

  it("a possession-labelled group that names no key is already refused by the group schema, before the surface is even reached", () => {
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

describe("S0 replay refusal: a recorded entry that holds the surface fails under every admitted policy", () => {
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

describe("S0 persisted history: a forged package is refused on open, whatever it forges", () => {
  const forgeVariants: readonly (readonly [string, (n: number) => CommitGroup])[] = [
    [
      "an extension-owned write at the registered address",
      (n) => {
        const g = foreignGroup(n, P5_KEY);
        return { ...g, writes: g.writes.map((w) => ({ ...w, value: value() })) };
      },
    ],
    [
      "a World-State write under the possession facet",
      (n) => {
        const g = foreignGroup(n, P5_KEY);
        return {
          ...g,
          owner: "world_state",
          facet: FACET,
          writes: g.writes.map((w) => ({
            ...w,
            owner: "world_state",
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
    [
      "an alias below the reserved subtree",
      (n) => foreignGroup(n, `world/${P5_WORLD}/pickup-possession/${P5_REF}/alias`),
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
    forgeAppend(forged, [forgeVariants[1]![1](9500)]);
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

describe("S0 canonical integrity: a persisted record of the kind is fabricated by construction", () => {
  const factOf = (key: string): OwnerFact =>
    ({
      key,
      owner: "world_state",
      facet: FACET,
      value: value(),
      unit: null,
      basis: "b",
      secrecy: "s",
      version: 1,
      provenance: { group_id: "g", intent_id: "i", cause: "c", rule: {} },
    }) as unknown as OwnerFact;
  const storeOf = (facts: OwnerFact[]) => ({ listFacts: () => facts }) as unknown as CampaignStore;

  it("reports the registered address however well the value is shaped", () => {
    expect(verifyCanonicalIntegrity(storeOf([factOf(P5_KEY)]))).toEqual([
      expect.objectContaining({ key: P5_KEY, code: "POSSESSION_NOT_ADMITTED" }),
    ]);
  });

  it("reports an alias below the reserved subtree as outside every registered key space", () => {
    const alias = `${P5_KEY}/alias`;
    expect(verifyCanonicalIntegrity(storeOf([factOf(alias)]))).toEqual([
      expect.objectContaining({ key: alias, code: "UNREGISTERED_KEY" }),
    ]);
  });
});

describe("S0 checkpoint identity: the verifier segment is additive and the selected history identity is untouched", () => {
  // the recorded history identities of the two admissions at the S0 base: S0 appends a checkpoint-only segment and rewrites neither
  const CANONICAL_HISTORY =
    "R1-stage-one-v1.1@2026-10-23T09:27:39.157Z+S1-P1@2026-10-23T12:26:49.599Z+GM-INITIAL-BOOTSTRAP-V9@2026-11-01T12:13:53.634Z+C1C2-V0.4@2026-11-03T00:51:23.053Z+INITIAL_LOCALITY_PARSER_V2+INITIAL_LOCALITY_PROVENANCE_V1+MS-SETUP-V08@2026-11-09T00:43:08.394Z+MS_ACTOR_PARSER_V1+ROADBED-FREIGHT-FI@2026-11-13T06:14:52.876Z+S4-INITIAL-LEDGER@2026-11-15T13:54:22.606Z/2026-11-15T14:02:45.229Z+BRIEF@2026-11-17T04:59:46.616Z+POPULATION-STAGE-AUTHORITY-V2+CAL-TIME-T1-CLOCK-ORIGIN@2026-11-18T22:23:26.085Z+MS-V3-CLOCK-STEP-B2-ORIGIN+GM-WAIT-W2-CUSTODY-V1@2026-11-22T17:48:36.869Z";
  const ACT =
    "+ACT-1A.1-V1@2026-11-29T09:21:47.349Z+TIMBER-QUALIFICATION-V1+ACT-1A.1-CLOSED-LOCK-PAIR-V1+ACT-1A.1-CLOSED-LOCK-THIRD-CIVIC-P0-V1";
  const HEALTH = "+HEALTH-1A-1-G-CHECKPOINT-V1";

  it("appends exactly one segment after the health guard's (S1's and S2's own additive segments follow it), and leaves historyVerificationId byte-identical", () => {
    expect(PICKUP_POSSESSION_CHECKPOINT_SEGMENT).toBe("+P5-S0-INERT-POSSESSION-V1");
    expect(canonicalAdmission.historyVerificationId).toBe(CANONICAL_HISTORY);
    // S0's segment is unchanged and still immediately after the health guard's; the later S1 and S2 slices append their own after it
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
    expect(FIXTURE_ADMISSION.historyVerificationId).not.toContain("P5-S0");
    expect(canonicalAdmission.historyVerificationId).not.toContain("P5-S0");
  });

  it("migrates a package recorded under the earlier policy by ONE strict replay, then reuses its seed with none", async () => {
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
    // a checkpoint verified under the policy of the base: G's segment, none of S0's
    rewrite(rig.dir, (cp) => {
      cp.verification_policy = String(cp.verification_policy).replace(
        PICKUP_POSSESSION_CHECKPOINT_SEGMENT,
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

describe("S0 catalogue rotation: histories recorded under the previous catalogue keep resolving", () => {
  it("rotated the current catalogue once, to the one S0 names, and keeps every retained manifest (later P5 and SET-1 rotations follow)", () => {
    expect(P5_S0_PREVIOUS_CATALOGUE).not.toBe(P5_S0_CATALOGUE);
    // S0's catalogue is retained and byte-identical; the latest rotation (SET-1 strict setup S2's) is the current one, and S2's and SET-1's are retained
    expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(TRUST_GM_1_CATALOGUE);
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
    expect(retained).toContain(`${P5_S2_CATALOGUE}.json`);
    expect(retained).toContain(`${SET_1_STRICT_S1_CATALOGUE}.json`);
    expect(retained).toContain(`${P5_S0_PREVIOUS_CATALOGUE}.json`);
    expect(retained).toContain(`${P5_S0_CATALOGUE}.json`);
  });

  it("resolves both Workshop generations recorded under the PREVIOUS catalogue by their retained recipe, and refuses an altered recorded identity", () => {
    const inputs = {
      base: WORKSHOP_G0_FIXTURE_BASE,
      profileSha256: "1".repeat(64),
      laneX: { economyDraft: true, choiceSha256: "2".repeat(64) },
      noticeVerificationId: "proof",
    };
    for (const generation of [
      workshopCurrentGeneration(IF6B_POLICY),
      workshopEconomyForwardGeneration(IF6B_POLICY, B3_ECONOMY_FORWARD_HISTORY_SEGMENT),
    ]) {
      const candidates = workshopCandidates(inputs, generation);
      const recorded = {
        source_rule_ref: WORKSHOP_CHARTER_RULE,
        history_verification_id: generation.identity(inputs),
        catalogue_sha256: P5_S0_PREVIOUS_CATALOGUE,
      };
      const selected = selectWorkshopGeneration(candidates, recorded, WORKSHOP_CHARTER_RULE);
      expect(selected?.binding).toEqual({
        historyId: generation.identity(inputs),
        catalogueSha256: P5_S0_PREVIOUS_CATALOGUE,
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
