import type { AddressedCommit, CampaignState } from "./campaign-core.ts";
import type { CustodyRecord } from "../temporal/effect-custody.ts";

/**
 * WAIT-4B.2d (#128) — the provenance of a core seeded from an ORDINARILY VERIFIED checkpoint. INTERNAL: this module is deliberately NOT re-exported from the package index, and
 * `tests/integration/wait-4b2d-fresh-interval-proof.test.ts` pins the import graph (exactly one issuer, exactly one reader), so there is no public token mint.
 *
 * What it is. `loadCheckpoint` (persistence/checkpoint-package.ts) issues ONE brand, after it has itself verified the manifest seal, genesis, compatibility, checkpoint state digest,
 * history-index root, last-entry publication proof and same-policy admission of a NON-audit open, and only for a seed that needs no strict replay (no ACTIVE wait, no custody
 * inconsistency, no interrupted continuation). The brand carries the very objects the loader built the core from. The commit core re-checks, by IDENTITY and not by caller word, that the
 * state, history lookups, admission, head and campaign it was handed are exactly those objects (`CampaignCore` constructor), so a brand cannot be spent on any other core and a
 * `CoreParams.history` that merely looks like checkpoint history is never qualified by it.
 *
 * Limitation, stated explicitly. This is enforced by the static import graph and by object identity, for TRUSTED in-process code. It is NOT cryptographic authentication and NOT a defence against
 * adversarial code running in the same process, and it is no approval for any runtime consumer.
 *
 * What it is not. It is not a trust grant: it only lets the core answer the isolated, read-only FRESH-INTERVAL view (a wait wholly begun AFTER the seed). It does not change the
 * public recovery view (still DETACHED for every seeded core), carries no authority, writer, persisted field or consumer, and cannot be minted by a caller of the engine package.
 */
export interface VerifiedCheckpointSeedFacts {
  readonly campaignId: string;
  /** the verified checkpoint revision the core was seeded at (zero is the verified genesis checkpoint) */
  readonly revision: number;
  /** the verified checkpoint journal head the core was seeded at */
  readonly headSha256: string;
  /** the exact verified seed state object */
  readonly state: CampaignState;
  /** the exact addressed history the loader built from the verified index (identity-compared by the core) */
  readonly history: object;
  /** the exact admission whose policy the checkpoint was verified under (identity-compared by the core) */
  readonly admission: object | undefined;
  /** the resolved spec-lock SHA-256 the loader built the core under (the same value it passes as the core's `specLockSha256`); the core compares it with its own */
  readonly specLockSha256: string;
  /** the verifier policy the checkpoint was verified under: the manifest's recorded `verification_policy`, which the loader required to equal the admission's checkpoint policy; the core re-derives that policy from its own admission and compares */
  readonly verifierId: string;
  readonly healthGuardSeed?: string;
  readonly lastAccepted?: AddressedCommit;
  /**
   * T-ACT2-R1 (custody-policy package only): the derived custody record read from the already-addressed, authenticated LAST journal
   * entry of the checkpoint (`null` when empty) and checked by the loader against the verified prefix and the canonical clock. A bare
   * hash of a caller-supplied empty seed can never stand for it. `undefined` for every predecessor package and every unverified seed.
   */
  readonly custody?: CustodyRecord | null;
}

let issuing = false;
let readSeed: (seed: unknown) => VerifiedCheckpointSeedFacts | null;

/** Opaque, unforgeable by structure: copies, spreads, inheriting objects, proxies and structured clones carry no `#facts`. */
export class VerifiedCheckpointSeed {
  readonly #facts: VerifiedCheckpointSeedFacts;
  constructor(facts: VerifiedCheckpointSeedFacts) {
    if (!issuing)
      throw new Error("a verified checkpoint seed can be issued only by the verified loader");
    this.#facts = Object.freeze({ ...facts });
    Object.freeze(this);
  }
  static {
    readSeed = (seed) =>
      typeof seed === "object" && seed !== null && #facts in seed ? seed.#facts : null;
  }
}

/** ONLY `persistence/checkpoint-package.ts` (the verified loader) may call this, and only after its own verification of the checkpoint it seeds a core from. */
export function issueVerifiedCheckpointSeed(
  facts: VerifiedCheckpointSeedFacts,
): VerifiedCheckpointSeed {
  issuing = true;
  try {
    return new VerifiedCheckpointSeed(facts);
  } finally {
    issuing = false;
  }
}

/** ONLY `commit/campaign-core.ts` may call this: the facts of a genuinely issued brand, or null for anything else. */
export const readVerifiedCheckpointSeed = (seed: unknown): VerifiedCheckpointSeedFacts | null =>
  readSeed(seed);
