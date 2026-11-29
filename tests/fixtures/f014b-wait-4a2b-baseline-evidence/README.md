# WAIT-4A.2b baseline characterization: retained evidence (old policy, mechanism only)

Evidence-only directory. **Not production code and not part of any test selection**: the harness is stored as `*.ts.txt`, the JSON is under `json/`, and nothing here is imported or run by CI. The JSON bytes are retained verbatim (see `.prettierignore`); never reformat them.

## What this is

The twelve final-run JSON files, the five harness sources and the original filed report from the WAIT-4A.2b baseline characterization (Issue #128), preserved mechanically (by file copy, never hand-transcribed) at the order of BLUE (construction brief, 2026-11-29T16:51:15.322Z native pin).

- Characterized base: main `d475229313d5c529b9efb6e555bf32bbcdbe5832` (WAIT-4A.2a, #153), engine **unchanged**.
- Push CI of that base: <https://github.com/gamerelninorex-bit/Immortalis/actions/runs/46267268122> (ci + Referee SUCCESS, H-07 skipped). The F-027 lock blob was verified unchanged by the baseline preflight (see the filed report).
- Runtime: Node v22.23.5, pnpm 10.33.0, Vitest 5.0.2, `pnpm install --frozen-lockfile`.
- Filed report: Issue #128 comment 7257399950 (`report-7257399950.md.txt`, identical to the posted body apart from a trailing newline). Filed harness appendix: comment 7257421360.
- This is a **characterization of the old policy only**. It is not R-7(2) forward qualification and adopts no behaviour. Mechanism only; no live GM, client, retained storage or production claim. H-07 is separate.

## Integrity

`SHA256SUMS` lists the SHA256 of all 17 retained files. All 17 were independently matched, by script, against the SHA256 values stated in the filed report (comment 7257399950) before this commit. Verify:

```
sha256sum -c SHA256SUMS
```

| File                                                            |  Bytes |
| --------------------------------------------------------------- | -----: |
| `json/A1-forward-false-target-600.json`                         | 56,374 |
| `json/A1-forward-true-target-600.json`                          | 56,373 |
| `json/A1q-supplementary-quiet-x2-forward-false-target-250.json` | 56,398 |
| `json/A1q-supplementary-quiet-x2-forward-true-target-250.json`  | 56,397 |
| `json/A2-forward-false.json`                                    |  6,686 |
| `json/A2-forward-true.json`                                     |  6,685 |
| `json/A2b-forward-false.json`                                   |  2,132 |
| `json/A2b-forward-true.json`                                    |  2,131 |
| `json/C0-forward-false.json`                                    |  8,556 |
| `json/C0-forward-true.json`                                     |  8,555 |
| `json/N1-forward-false.json`                                    |  6,640 |
| `json/N1-forward-true.json`                                     |  6,639 |

## Reproduction (from the exact base)

```
git worktree add --detach <dir> d475229313d5c529b9efb6e555bf32bbcdbe5832
cd <dir> && pnpm install --frozen-lockfile        # then: git diff --name-only | xargs chmod 644 (mode-only artifact)
# copy harness/zz-baseline-*.ts.txt into tests/integration/ as zz-baseline-*.ts (untracked)
BASELINE_EVIDENCE_DIR=<evidence-dir> pnpm exec vitest run \
  tests/integration/wait-4a2a-next-enrolment.test.ts tests/integration/zz-baseline-{a1,a2,a2b,n1}.test.ts
```

Expected: 5 files, 31 tests pass; the twelve JSON files regenerate byte-identically. **Note (BLUE, 2026-11-29):** 31/31 passing is not itself verification of the recorded outcomes, because the harness records its critical outcomes into JSON rather than asserting them. The strict executable assertion regressions of those outcomes are `tests/integration/wait-4a2b-baseline-old-policy.test.ts`.

## Reported outcomes (old policy, unmodified engine at the base)

- **A1**: signed x2 (marker target 600) with no x2 own notice object: OPEN commits; stage driver returns `UNRESOLVED`; `sealOwn` refused `GM_WAIT_NOT_IN_STATE` ("the due owner stages are incomplete", `gm-wait-custody.ts` seal path via `if6bSettlement`); all facts byte-identical across the refused steps; clock not advanced. **A1q** (x2 target 250): identical.
- **A2**: BLOCKED/UNRUN end to end. Registration of the old-policy copied-x2 notice object through the original route after the first wait settles is refused `GM_WAIT_STAGE_CLAIM_UNSOURCED` (the registration depends on the clock's last writer, x1's seal group); an unrelated synthetic object is refused identically. Accepted by BLUE as the original-route characterization limit. **No claim of an executable stale-x1 crossing.**
- **N-1** (single-PC fixture): a lawful foreign due Production cue is refused at admission after Health work is credited; the seal is refused; the clock and twelve watched facts are unchanged. Multi-PC and shared-cue are UNRUN.
- **C0** control: a fresh first wait with its own object stages five groups and seals `TARGET_REACHED`.

## Limits

Raw JSON was not independently read by BLUE before this commit; the draft PR carries it for independent readback. The original files were present in the baseline session's scratchpad and hash-matched the filed report.
