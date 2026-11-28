# ACT-1A.0 PC mastery development candidate

Issue [#150](https://github.com/gamerelninorex-bit/Immortalis/issues/150) authorizes an internal check for one prospective development of an already-established PC capability. The candidate uses the I-002 Intrinsic Amendment Event fields and WS-016's `Development` classification. The actual producing owner establishes the development. I-002 owns the durable mastery result and its visibility begins at the next PC Capability Close, outside the causing resolution.

## Contract

The checker takes one proposed amendment, a snapshot of the cited original event, the referenced development cause, the current initial capability close, and a proposed resolution cut. It compares the full amendment to the supplied original, binds the producer and exact source references, and checks PC and capability identity, the old close and version, and prospective ordering. The input cut identifies the supposed occasion for the next close. The same resolution is refused even at a later coordinate. A different resolution at the same coordinate may be consistent with the supplied ordering. Temporal and the owning operations remain responsible for proving the actual order.

The checker returns a candidate marked `REQUIRES_ORIGINAL_OWNER_ADMISSION` and `causing_resolution_eligible: false`. These fields express the candidate's limits. The snapshots, producer, classification, marker, and times are claims requiring actual owner verification. A KTI transfer package or Epistemic access packet alone is refused even when presented as development. The qualitative marker uses the existing `ComparativeMarker` schema.

When both markers are scalar, the checker requires the proposed grade to be higher in the existing qualitative order `C` → `B` → `A` → `S`. This is a structural check of claimed direction. Any candidate involving `EX` or an ungraded prior still requires owner proof of development. The scalar order has no position for either marker.

The proposed stage uses the existing PC capability target, close name and RC-04 stage shape. Its causal process adds the SHA-256 of the original event's owner, fact key and original committing group. Re-presenting that event gives the same stage across proposed resolution cuts. The exact source version is checked as provenance. Different original events yield distinct stages, and the installed declaration refuses the candidate stage. The candidate lives in test support and has one importer, the focused synthetic test.

## Evidence

The synthetic `C` to `B` case checks identity, retry, and ineligibility for the causing resolution. The focused integration regression publishes the installed initial `C` close, derives a candidate, submits its stage to the existing declaration boundary, and verifies the refusal and identical campaign and journal head. A later ordinary dependent resolution adopts the original close and reads `C`.

The ACT-1A.0-R1 regression refuses a coherent `B` to `C` development claim. A second downgrade (`S` to `A`) and an upward case (`A` to `S`) check the declared order. The `EX` and ungraded-prior cases remain pending owner admission.

Each checker invocation parses five fixed-shape records, compares their supplied references and times, and hashes the prior stage and original identity. Work and temporary allocation scale with the supplied field lengths. Campaign size and journal depth are absent from the inputs. The pure check performs zero campaign reads, writes, or scans.

On Codex Cloud with Node 22.22.2, the repaired checker took a median of 64.9 µs per complete check of the synthetic fixture. Five batches of 25,000 successful derivations took 1.657, 1.658, 1.542, 1.614 and 1.622 seconds after 10,000 warmup calls. Timing covers validation, comparison and hashing with the fixture constructed outside the timed loop.

ACT-1A.1 remains on HOLD pending original producing-owner evidence, versioned I-002 admission and a later consumer and restart witness. Real GM and live mastery-change acceptance remain unrun.

## Sources

- Implementation base `e86608212e81505fe416b404ba19d23ea1015ca3`. [F-027 spec lock at the base](https://github.com/gamerelninorex-bit/Immortalis/blob/e86608212e81505fe416b404ba19d23ea1015ca3/spec/f027/spec-lock.json), [construction order](https://github.com/gamerelninorex-bit/Immortalis/issues/150#issuecomment-7241496072)
- I-002 Draft §23 at `2026-09-25T00:15:54.536Z`. [Intrinsic Amendment Event](https://app.notion.com/p/5a520af901e0829eadb201bccd6c4718)
- WS-016 integration map §2 at `2026-09-24T17:38:59.210Z` and WS-016 Draft §§6, 18–20, 27.1, 29 at `2026-09-25T00:18:34.584Z`. [Integration map](https://app.notion.com/p/3e220af901e08168b37ccee101d23e49), [WS-016 Draft](https://app.notion.com/p/3e220af901e081b881b0ec8b719c0b90)
- KTI v2.1 §§4–5, 9 at `2026-09-24T17:39:04.264Z`. [KTI capability integration](https://app.notion.com/p/3e220af901e08184baadcf689c5266a6)
- BLUE rechecked I-002 v2.1 §5 at `2026-09-25T00:15:56.531Z`. The Builder's connector returned the same §5 requirement at edit `2026-09-25T00:16:16.544Z`. [I-002 v2.1](https://app.notion.com/p/3e220af901e081029b1bd0ea0421d554), [BLUE repair order](https://github.com/gamerelninorex-bit/Immortalis/issues/150#issuecomment-7242146676)
