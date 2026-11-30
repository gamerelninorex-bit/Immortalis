# WAIT-4B.2a predecessor replay (accepted main 8d16f57)

These packages were written by accepted main `8d16f57895779963f89b3cfee84b744e895a3c8c` (SOC-1A #162) under Node 22.23.5 and pnpm 10.33.0, in an unmodified checkout of that exact commit. At that commit the current GM-wait catalogue is `496661454a9db720aef976430d10cb7c4a67ab152ecd56cc0ba9e4d06b733825`, and that digest is what every journal here records. They contain only scripted test campaigns and public fixture authorizations; nothing here is a live campaign. `SHA256SUMS` records each retained file's SHA-256, byte length and path (18 files). The tests open copies so recovery cannot alter the retained bytes.

They exist because the WAIT-4B.2a candidate advances the current catalogue, which retires `496661…`. A Workshop history is recognized only as the current catalogue or as a frozen binding, so without a frozen binding for `496661…` these histories would no longer replay. This is the same defect SOC-1A repaired for `18bca062…`; its own fixtures are retained verbatim under `tests/fixtures/soc-1a-predecessor`.

- `workshop-draft` and `workshop-forward` come from `writeLaneXLineage` (tests/support/f014b-original-policy.ts) with `advance: 0` and, for the forward class, `forward: true`. They retain the charter and the OPEN wait.
- `workshop-checkpoint` and `workshop-checkpoint-forward` come from the same `openWorkshop` opening of each class (41 revisions), followed by 90 `syntheticSourceGroup` publications through the existing test extension. The journal passes the 128-revision checkpoint interval, so the base wrote a checkpoint at revision 128 under its V10 resolver verifier, with a head of 131.

The generator that wrote them is below. It is a throwaway test file, run once in an unmodified checkout of `8d16f57` with `OUT` set, and is not part of the repository's tests. Fresh signing material is not used: the keys are deterministic, so a rerun reproduces the same journal bytes.

```ts
/* SCRATCH GENERATOR (never committed): writes the WAIT-4B.2a base-written witnesses on exact accepted main. */
import { cpSync, mkdirSync, readdirSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { CanonicalCampaign } from "@immortalis/engine";
import {
  SYNTH_EXTENSION,
  syntheticSourceGroup,
  generateFixtureRunnerKeys,
} from "@immortalis/testkit";
import { fixtureMsEconomyForwardAdmission } from "../../packages/engine/src/owners/admission.ts";
import { GM_WAIT_CATALOGUE_CURRENT_SHA256 } from "../../packages/engine/src/gm-wait-catalogue-current.ts";
import { signedWorkshopLaneX } from "../support/b3-lane-x.ts";
import { openWorkshop } from "../support/b3-opening.ts";
import { deterministicFixtureKeys } from "../support/deterministic-keys.ts";
import {
  headKey,
  withoutCheckpoints,
  writeLaneXLineage,
} from "../support/f014b-original-policy.ts";
import { copyDir } from "../support/tmp.ts";
import { must } from "../support/temporal.ts";

const OUT = process.env.OUT!;
const keep = (dir: string, to: string) => {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (
      statSync(p).isFile() &&
      (name === "journal.jsonl" || name === "manifest.json" || /^state\.\d+\.json$/.test(name))
    )
      cpSync(p, join(to, name));
    if (statSync(p).isDirectory() && name === "history") {
      const files = readdirSync(p);
      if (files.length) {
        mkdirSync(join(to, "history"), { recursive: true });
        for (const f of files) cpSync(join(p, f), join(to, "history", f));
      }
    }
  }
};

describe("generate", () => {
  for (const [label, forward] of [
    ["draft", false],
    ["forward", true],
  ] as const)
    it(`${label} journal`, async () => {
      expect(GM_WAIT_CATALOGUE_CURRENT_SHA256).toBe(
        "496661454a9db720aef976430d10cb7c4a67ab152ecd56cc0ba9e4d06b733825",
      );
      const f = await writeLaneXLineage({
        advance: 0,
        ...(forward ? { forward: true as const } : {}),
      });
      const name = `workshop-${label}`;
      keep(withoutCheckpoints(copyDir(f.dir)), join(OUT, name, "package"));
      writeFileSync(
        join(OUT, name, "meta.json"),
        JSON.stringify({
          keyId: f.keys.keyId,
          authorizations: f.signed.exportAuthorizations(),
          head: headKey(f.head),
          pair: f.pair,
        }),
      );
    }, 300000);

  for (const [label, forward] of [
    ["draft", false],
    ["forward", true],
  ] as const)
    it(`${label} checkpoint`, async () => {
      const keys = deterministicFixtureKeys(generateFixtureRunnerKeys().keyId);
      const mk = async () => {
        let signed!: ReturnType<typeof signedWorkshopLaneX>;
        const h = await openWorkshop("glassbell", {
          ...(forward ? { laneXAdmission: fixtureMsEconomyForwardAdmission } : {}),
          fixedKeys: keys,
          laneX(k) {
            signed = signedWorkshopLaneX(k, !forward);
            return signed.fixture;
          },
        });
        return { h, signed };
      };
      const a = await mk();
      const base = a.h.dir as string;
      const openRev = a.h.campaign.store.head().revision;
      await a.h.campaign.close();
      const b = await mk();
      b.signed.importAuthorizations(a.signed.exportAuthorizations());
      const dir = withoutCheckpoints(copyDir(base));
      const opened = await must(
        CanonicalCampaign.open(dir, {
          testkitFixtureAdmission: b.h.admission,
          extension: SYNTH_EXTENSION,
        }),
      );
      const campaignId = opened.store.head().campaign_id;
      const n = 90;
      for (let i = 0; i < n; i++)
        await must(
          opened.store.commit(
            syntheticSourceGroup(campaignId, 700 + i, `foreign-${i}`, 0, `synthetic/foreign/${i}`),
          ),
        );
      const head = opened.store.head();
      await opened.close();
      const policy = (b.h.admission as { checkpointVerifierId?: string }).checkpointVerifierId;
      await b.h.campaign.close();
      const name = `workshop-checkpoint${forward ? "-forward" : ""}`;
      keep(dir, join(OUT, name, "package"));
      writeFileSync(
        join(OUT, name, "meta.json"),
        JSON.stringify({
          keyId: a.signed ? keys.keyId : "",
          authorizations: a.signed.exportAuthorizations(),
          head: headKey(head),
          policy,
          openRevision: openRev,
          synthetic: n,
        }),
      );
    }, 300000);
});
```

On the candidate, run the exact replay and custody probe from the repository root.

```sh
pnpm exec vitest run tests/integration/wait-4b2a-predecessor.test.ts
```

For the accepted-base control, use a separate checkout at the exact commit above. Copy this fixture directory and `tests/integration/wait-4b2a-predecessor.test.ts` from the candidate into the corresponding paths, install the frozen dependencies and run the same probe with the base expectation.

```sh
pnpm install --frozen-lockfile
WAIT_4B2A_VERIFY_BASE=1 pnpm exec vitest run tests/integration/wait-4b2a-predecessor.test.ts
```
