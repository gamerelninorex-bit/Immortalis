import {
  CanonicalTimeSchema,
  type CanonicalTime,
  type CommitGroup,
  type Result,
} from "@immortalis/contracts";
import {
  GmWaitCustody,
  openFileCampaign,
  type CampaignStore,
  type WriteAdmission,
} from "@immortalis/engine";
import { storeBindings } from "../../../packages/engine/src/owners/extension.ts";
import {
  healthWorkId,
  type HealthWork,
} from "../../../packages/engine/src/temporal/health-guard.ts";
import {
  FIXTURE_ADMISSION,
  SYNTH_EXTENSION,
  custodyPolicy,
  foreignGroup,
  markerInput,
  must,
  seededRig,
  tempDir,
} from "../../integration/b2-support.ts";

// Disposable synthetic evidence. Its own cases inhabit a disjoint namespace and use the B2 testkit's existing preparation.
const owner = "health_g_rehearsal_owner";
const facet = "health_g_rehearsal_facet";
const prefix = "rehearsal/g/";
const historyId = FIXTURE_ADMISSION.historyVerificationId + "+HEALTH-G-REHEARSAL-HISTORY-V1";
const verifierId = FIXTURE_ADMISSION.checkpointVerifierId + "+HEALTH-G-REHEARSAL-CHECKPOINT-V1";
const fixtureAdmission: WriteAdmission = {
  ...FIXTURE_ADMISSION,
  historyVerificationId: historyId,
  checkpointVerifierId: verifierId,
  healthGuardEvidence(view) {
    if (view.group.owner !== owner) return;
    const w = view.group.writes[0]!;
    if (w.key === prefix + "evidence") {
      const work = workOf(view.group);
      return { positive: [work] };
    }
    if (w.key !== prefix + "indexed") return;
    const [original, evidence] = view.group.depends_on.map(view.priorGroup);
    if (!original || !evidence) return;
    if (original.group.owner !== owner || original.group.writes[0]?.key !== prefix + "admission")
      return;
    if (evidence.group.owner !== owner || evidence.group.writes[0]?.key !== prefix + "evidence")
      return;
    if (
      original.group.depends_on.length !== 1 ||
      original.group.depends_on[0] !== evidence.group.group_id
    )
      return;
    const workId = healthWorkId(workOf(evidence.group));
    return {
      closure: [
        {
          admission: { workId, original: original.receipt },
          registration: { workId, originalAdmission: original.receipt, indexed: view.receipt },
        },
      ],
    };
  },
};

function workOf(g: CommitGroup): HealthWork {
  const write = g.writes[0]!;
  const value = write.value as { at: CanonicalTime };
  return {
    campaign: g.campaign_id,
    eventKey: write.key,
    eventVersion: write.expected_version + 1,
    eventGroup: g.group_id,
    actor: "synthetic-actor",
    profileSha256: "a".repeat(64),
    condition: "synthetic-only",
    at: value.at,
  };
}

const invalid = {
  code: "VALUE_INVALID",
  message: "unrecognized synthetic rehearsal evidence",
} as const;
const validate = (g: CommitGroup) => {
  const w = g.writes[0];
  const value = w?.value as { at?: unknown; verification?: unknown } | undefined;
  return g.writes.length === 1 &&
    w &&
    w.facet === facet &&
    w.expected_version === 0 &&
    ["evidence", "admission", "indexed"].some((key) => w.key === prefix + key) &&
    value?.verification === historyId &&
    CanonicalTimeSchema.safeParse(value.at).success
    ? null
    : invalid;
};
const extension = {
  owners: new Map([...SYNTH_EXTENSION.owners, [owner, new Set([facet])]]),
  admission: {
    check: (g: CommitGroup, state: Parameters<WriteAdmission["check"]>[1]) =>
      g.owner === owner ? validate(g) : SYNTH_EXTENSION.admission!.check(g, state),
  },
};

export function rehearsalGroup(
  kind: "evidence" | "admission" | "indexed",
  at: CanonicalTime,
  depends_on: string[] = [],
) {
  const g = foreignGroup(6000 + ["evidence", "admission", "indexed"].indexOf(kind), prefix + kind);
  return {
    ...g,
    owner,
    facet,
    depends_on,
    writes: g.writes.map((w) => ({ ...w, owner, facet, value: { at, verification: historyId } })),
  };
}

function assertOk<T>(result: Result<T, string>): T {
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

export function openRehearsal(dir: string, audit = false) {
  const bound = assertOk(storeBindings(extension, fixtureAdmission));
  return openFileCampaign(dir, {
    ...bound,
    audit,
    admission: {
      ...bound.admission,
      // Ordinary extension replay returns early. This test-only composition verifies its own records separately.
      verifyHistorical(g, state, history, receipt) {
        return (
          bound.admission.verifyHistorical?.(g, state, history, receipt) ??
          (g.owner === owner ? validate(g) : null)
        );
      },
    },
  });
}

export const rehearsalCustody = (store: CampaignStore) =>
  new GmWaitCustody(store, custodyPolicy(fixtureAdmission));

export async function rehearsal() {
  const rig = await seededRig(tempDir());
  // The existing B2 marker carries the B2 fixture's original policy. Plain canonical replay refuses its synthetic preparation.
  const marker = await must(rig.custody.publishMarker(markerInput(rig)));
  await rig.campaign.close();
  const store = await must(openRehearsal(rig.dir));
  const custody = rehearsalCustody(store);
  return { store, custody, marker, proof: rig.proof, dir: rig.dir };
}
