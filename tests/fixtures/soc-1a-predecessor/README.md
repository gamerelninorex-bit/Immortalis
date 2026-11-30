# SOC-1A predecessor replay

These packages were written by `2a410f180555cce165c2d03f2f6182c947930bfa` under Node 22.22.2 and pnpm 10.33.0. They contain only scripted test campaigns and public fixture authorizations. `SHA256SUMS` records each retained file's SHA-256, byte length and path. The tests open copies so recovery cannot alter the retained bytes.

- `culture` comes from `seededCultureCampaign`, `judgedCulture` and `advanceCulture`. It retains the settled convention and original seal receipt.
- `workshop-draft` and `workshop-forward` come from `writeLaneXLineage` with `advance: 0` and their respective existing Economy constructors. They retain the charter and OPEN wait under the accepted combined catalogue.
- `workshop-checkpoint` comes from the draft `openWorkshop` opening, followed by 90 `syntheticSourceGroup` publications through the existing test extension. The accepted base wrote its V9 checkpoint at revision 128. The synthetic publications lengthen the journal so the checkpoint covers the genuine fixture charter.

On the successor, run the exact replay and custody probe from the repository root.

```sh
pnpm exec vitest run tests/integration/soc-1a-predecessor.test.ts
```

For the accepted-base control, use a separate checkout at the exact commit above. Copy this fixture directory and `tests/integration/soc-1a-predecessor.test.ts` from the successor into the corresponding paths, install the frozen dependencies and run the same probe with the base expectation.

```sh
pnpm install --frozen-lockfile
SOC_1A_VERIFY_BASE=1 pnpm exec vitest run tests/integration/soc-1a-predecessor.test.ts
```
