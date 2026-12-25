import { timingSafeEqual } from "node:crypto";
import {
  InitialSetupInputSchema,
  type CommitReceipt,
  type InitialSetupInput,
} from "@immortalis/contracts";
import { msChain, type CanonicalCampaign, type FsOps } from "@immortalis/engine";
import type { LedgerVersion } from "./ledger.ts";
import { endowmentSeal, readKeep } from "./original-pc-keep.ts";
import { custodyProblems } from "./original-pc-locus.ts";
import {
  UNKNOWN_OUTCOME,
  acquisitionIdOf,
  closeQuietly,
  openSession,
  publicationOf,
  releaseProblems,
} from "./original-pc.ts";
import { defaultOperatorDir } from "./session.ts";
import { readSetupAuthorLinkEvidence } from "./setup-author-link.ts";
import { strictSetupRefuses } from "./strict-setup-selection.ts";

/**
 * E-O1b: the trusted producer of the one setup acquisition. It reads the retained evidence, reconciles it with what is committed
 * and publishes the engine-sealed record at the setup cut; anything missing, changed or ambiguous stops it before it writes.
 * The strict setup conductor calls it after placement (P1); no command or route does, and the operator index does not export it.
 */

export interface RecordSetupAcquisitionParams {
  readonly campaignDir: string;
  readonly campaignId: string;
  readonly pcId: string;
  /** trusted operator custody: verifies the keep's endowment seal and authenticates the retained author link */
  readonly strictSetupMacKey: Buffer;
  readonly operatorDir?: string;
  readonly reclaimStaleLock?: boolean;
  readonly buildId?: string;
  readonly campaignFs?: FsOps;
  readonly ledgerFs?: FsOps;
  readonly ledgerVersion?: LedgerVersion;
}

export type SetupAcquisitionResult =
  | { readonly status: "RECORDED"; readonly replayed: boolean; readonly receipt: CommitReceipt }
  | { readonly status: "NOT_APPLICABLE" }
  | { readonly status: "REFUSED" | "UNKNOWN_OUTCOME"; readonly reasons: readonly string[] };

const refused = (...reasons: string[]): SetupAcquisitionResult => ({ status: "REFUSED", reasons });

/** The one journaled Input that this campaign's setup completion pins. */
function journaledInput(campaign: CanonicalCampaign): InitialSetupInput | undefined {
  const input = msChain(campaign.store.canonicalState())?.i;
  return InitialSetupInputSchema.safeParse(input?.value).data;
}

export async function recordSetupAcquisition(
  p: RecordSetupAcquisitionParams,
): Promise<SetupAcquisitionResult> {
  const { campaignDir, campaignId, pcId, strictSetupMacKey: key } = p;
  const opened = await openSession(p);
  if (!opened.ok) return refused(...opened.refusal.details);
  const session = opened.session;
  const { campaign } = session;
  try {
    // 1. the session, the release and the custody
    if (await strictSetupRefuses(campaign, campaignDir, key))
      return refused("the strict setup of this campaign is not verified");
    const keepRead = await readKeep({
      dir: p.operatorDir ?? defaultOperatorDir(campaignDir),
      campaignId,
      operatorUid: session.operator.uid,
      ...(p.ledgerFs ? { fs: p.ledgerFs } : {}),
    });
    if (!keepRead.ok) return refused(keepRead.error.message);
    const keep = keepRead.value;
    const pc = campaign.playerCharacter(pcId);
    if (!pc) return refused("no released character is held");
    // includes: the cited classification and the keep hold the same endowment, or neither holds one
    const released = releaseProblems(campaignId, pc.fact, keep, campaign.store);
    if (released.length > 0 || keep === null) return refused(...released);
    const placed = custodyProblems(campaign, campaignId, pcId, keep);
    if (placed.length > 0) return refused(...placed);

    // 2. no retained statement: nothing to record, and the author link is never read
    const held = keep.endowment;
    if (!held) return { status: "NOT_APPLICABLE" };

    // 3. the keep's own seal over the retained reservation
    if (
      !timingSafeEqual(
        Buffer.from(held.seal, "hex"),
        Buffer.from(endowmentSeal(key, keep, held), "hex"),
      )
    )
      return refused("the kept endowment seal does not verify");

    // 4. the protected receipt, reconciled with the journaled Input and with the keep
    const receipt = await readSetupAuthorLinkEvidence({
      campaignDir,
      campaignId,
      worldId: campaign.pcPhysicalLocusCustody(pcId)!.value.stationary_locus.world.entity_id,
      pcId,
      macKey: key,
      ...(p.ledgerFs ? { fs: p.ledgerFs } : {}),
    });
    if (!receipt.ok) return refused(receipt.error.message);
    // an absent Input matches no receipt
    const input = journaledInput(campaign);
    const expected = {
      setup_id: input?.setup_id,
      proof_hash: input?.author.proof_hash,
      reserved_id: held.reserved_id,
      link_hash: held.link_hash,
      subject_hash: held.subject_hash,
    };
    const differing = (Object.keys(expected) as (keyof typeof expected)[]).filter(
      (field) => receipt.value[field] !== expected[field],
    );
    if (differing.length > 0)
      return refused(`the retained author link differs in ${differing.join(", ")}`);

    // 5. publish; every other value is derived from committed facts
    const committed = await campaign.recordSetupAcquisition({
      ...publicationOf("acquisition", acquisitionIdOf(keep.secret, campaignId, pcId)),
      pc_id: pcId,
      reserved_id: held.reserved_id,
      link_hash: held.link_hash,
    });
    if (committed.ok)
      return {
        status: "RECORDED",
        replayed: committed.value.replayed,
        receipt: committed.value.receipt,
      };
    const { code, message } = committed.error;
    if (!UNKNOWN_OUTCOME.has(code)) return refused(`${code}: ${message}`);
    session.markAmbiguous();
    return { status: "UNKNOWN_OUTCOME", reasons: [`${code}: ${message}`] };
  } catch {
    session.markAmbiguous();
    return {
      status: "UNKNOWN_OUTCOME",
      reasons: ["an unexpected failure interrupted the command"],
    };
  } finally {
    await closeQuietly(session);
  }
}
