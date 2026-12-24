import { lstatSync } from "node:fs";
import { join } from "node:path";
import {
  canonicalJson,
  Sha256,
  fail,
  ok,
  SetupAuthorLinkDocumentSchema,
  type Result,
} from "@immortalis/contracts";
import {
  canonicalEqual,
  nodeFs,
  sha256Bytes,
  sha256Canonical,
  type FsOps,
} from "@immortalis/engine";
import { z } from "zod";
import { consumeConfirmation, requestOperatorConfirmation, subjectOf } from "./confirmation.ts";
import { readCorridorJson } from "./corridor.ts";
import { ensureOperatorStateDirectory, verifyLocalOperator } from "./local-operator.ts";
import { ProtectedStore, type ProtectedStoreErrorCode } from "./protected-store.ts";
import { defaultOperatorDir } from "./session.ts";
import type { OperatorTerminal } from "./terminal.ts";

const VERB = "retain-setup-author-link";
const ReceiptSchema = z.strictObject({
  link: SetupAuthorLinkDocumentSchema,
  link_hash: Sha256,
  verb: z.literal(VERB),
  subject_hash: Sha256,
  setup_id: Sha256,
  proof_hash: Sha256,
});

export type SetupAuthorLinkReceipt = z.infer<typeof ReceiptSchema>;
export type SetupAuthorLinkPins = Pick<SetupAuthorLinkReceipt, "link_hash" | "subject_hash"> &
  Pick<SetupAuthorLinkReceipt["link"], "reserved_id">;
export interface SetupAuthorLink {
  readonly file: string;
  readonly terminal: OperatorTerminal;
}

interface SetupAuthorLinkContext {
  readonly campaignDir: string;
  readonly campaignId: string;
  readonly worldId: string;
  readonly pcId: string;
  readonly setupId: string;
  readonly proofHash: string;
  readonly macKey: Buffer;
  readonly cutClosed: boolean;
  readonly fs?: FsOps;
}

type RetentionResult =
  | { readonly kind: "CREATED" }
  | { readonly kind: "REPLAYED"; readonly receipt: SetupAuthorLinkReceipt }
  | { readonly kind: "REFUSED" | "UNKNOWN" };

type LinkReadError =
  | ProtectedStoreErrorCode
  | "RECEIPT_MISSING"
  | "RECEIPT_MALFORMED"
  | "CAMPAIGN_MISMATCH"
  | "WORLD_MISMATCH"
  | "PC_MISMATCH";

type ReadContext = Pick<
  SetupAuthorLinkContext,
  "campaignDir" | "campaignId" | "worldId" | "pcId" | "macKey" | "fs"
>;

/** One read of the retained receipt with every check, so that whatever a reader returns comes from the same bytes. */
async function readReceipt(
  ctx: ReadContext,
): Promise<Result<SetupAuthorLinkReceipt, LinkReadError>> {
  const dir = join(defaultOperatorDir(ctx.campaignDir), "setup-author-links");
  const fs = ctx.fs ?? nodeFs;
  const size = await fs.fileSize(dir, { followSymlinks: false }).catch(() => undefined);
  if (size === null) return fail("RECEIPT_MISSING", "there is no retained author link");
  if (size === undefined || !verifyLocalOperator(dir, "operator-state").ok)
    return fail("STORE_UNREADABLE", "the author link store is unavailable");
  const store = new ProtectedStore({
    dir,
    format: "immortalis-setup-author-link-store",
    macKey: ctx.macKey,
    fs,
  });
  const retained = await store.get(canonicalJson([ctx.campaignId, ctx.pcId]));
  if (!retained.ok) return retained;
  if (retained.value === null) return fail("RECEIPT_MISSING", "there is no retained author link");
  const receipt = ReceiptSchema.safeParse(retained.value);
  if (!receipt.success) return fail("RECEIPT_MALFORMED", "the retained author link is malformed");
  const { link } = receipt.data;
  if (link.campaign_id !== ctx.campaignId)
    return fail("CAMPAIGN_MISMATCH", "the receipt belongs to another campaign");
  if (link.world_id !== ctx.worldId)
    return fail("WORLD_MISMATCH", "the receipt belongs to another world");
  if (link.pc_id !== ctx.pcId)
    return fail("PC_MISMATCH", "the receipt belongs to another character");
  return ok(receipt.data);
}

/** Reads the authenticated receipt for this character without creating or repairing any state. */
export async function readSetupAuthorLinkPins(
  ctx: ReadContext,
): Promise<Result<SetupAuthorLinkPins, LinkReadError>> {
  const receipt = await readReceipt(ctx);
  if (!receipt.ok) return receipt;
  const { link, link_hash, subject_hash } = receipt.value;
  return ok({ reserved_id: link.reserved_id, link_hash, subject_hash });
}

/**
 * E-O1b: the same authenticated receipt with the setup identity it was retained under, for a consumer that reconciles it with
 * the journaled Input. The pins above are sealed whole into the keep, so their fields stay exactly as they are.
 */
export async function readSetupAuthorLinkEvidence(
  ctx: ReadContext,
): Promise<Result<SetupAuthorLinkPins & { setup_id: string; proof_hash: string }, LinkReadError>> {
  const receipt = await readReceipt(ctx);
  if (!receipt.ok) return receipt;
  const { link, link_hash, subject_hash, setup_id, proof_hash } = receipt.value;
  return ok({ reserved_id: link.reserved_id, link_hash, subject_hash, setup_id, proof_hash });
}

/**
 * E-O2: the same authenticated receipt with the two identities of the linked place, for the recognition producer alone. The
 * readers above stay exactly as they are: their results are sealed or compared whole.
 */
export async function readSetupAuthorLinkPlace(ctx: ReadContext): Promise<
  Result<
    SetupAuthorLinkPins & {
      setup_id: string;
      proof_hash: string;
      locus_id: string;
      additional_locality_id: string;
    },
    LinkReadError
  >
> {
  const receipt = await readReceipt(ctx);
  if (!receipt.ok) return receipt;
  const { link, link_hash, subject_hash, setup_id, proof_hash } = receipt.value;
  return ok({
    reserved_id: link.reserved_id,
    link_hash,
    subject_hash,
    setup_id,
    proof_hash,
    locus_id: link.source.locus_id,
    additional_locality_id: link.source.additional_locality_id,
  });
}

// Read file content once. Check its identity and change times around the read and the console wait.
function fileStamp(path: string): string | null {
  try {
    const stat = lstatSync(path, { bigint: true });
    return stat.isFile()
      ? `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}`
      : null;
  } catch {
    return null;
  }
}

/** Called with the verified setup and the campaign's exclusive operator session still open. */
export async function retainSetupAuthorLink(
  { file, terminal }: SetupAuthorLink,
  ctx: SetupAuthorLinkContext,
): Promise<RetentionResult> {
  const refused = { kind: "REFUSED" } as const;
  const stamp = fileStamp(file);
  if (stamp === null) return refused;
  const candidate = readCorridorJson(file);
  if (!candidate.ok || fileStamp(file) !== stamp) return refused;
  const parsed = SetupAuthorLinkDocumentSchema.safeParse(candidate.value);
  if (!parsed.success) return refused;
  const link = parsed.data;
  if (
    link.campaign_id !== ctx.campaignId ||
    link.world_id !== ctx.worldId ||
    link.pc_id !== ctx.pcId ||
    link.place.world_id !== ctx.worldId ||
    link.source.world_id !== link.place.world_id ||
    link.source.locus_id !== link.place.locus_id
  )
    return refused;

  const subject = subjectOf({
    verb: VERB,
    link,
    setup_id: ctx.setupId,
    proof_hash: ctx.proofHash,
  });
  const expected: SetupAuthorLinkReceipt = {
    link,
    link_hash: sha256Canonical(link),
    verb: VERB,
    subject_hash: sha256Bytes(Buffer.from(subject, "utf8")),
    setup_id: ctx.setupId,
    proof_hash: ctx.proofHash,
  };
  const dir = join(defaultOperatorDir(ctx.campaignDir), "setup-author-links");
  const fs = ctx.fs ?? nodeFs;
  const store = new ProtectedStore({
    dir,
    format: "immortalis-setup-author-link-store",
    macKey: ctx.macKey,
    fs: {
      ...fs,
      mkdirp: async (path) => {
        ensureOperatorStateDirectory(path);
        if (!verifyLocalOperator(path, "operator-state").ok)
          throw new Error("the setup author link directory is not operator-owned");
        await fs.mkdirp(path);
      },
    },
  });
  const name = canonicalJson([ctx.campaignId, ctx.pcId]);
  const directorySize = await fs.fileSize(dir, { followSymlinks: false }).catch(() => undefined);
  if (
    directorySize === undefined ||
    (directorySize !== null && !verifyLocalOperator(dir, "operator-state").ok)
  )
    return refused;
  const retained = await store.get(name);
  if (!retained.ok) return refused;
  if (retained.value !== null) {
    const receipt = ReceiptSchema.safeParse(retained.value);
    return receipt.success && canonicalEqual(receipt.data, expected)
      ? { kind: "REPLAYED", receipt: receipt.data }
      : refused;
  }
  if (ctx.cutClosed) return refused;

  const confirmation = await requestOperatorConfirmation(
    {
      say: (line) => terminal.say(line),
      ask: (prompt) => terminal.ask(prompt),
      close: () => terminal.close(),
    },
    VERB,
    subject,
    ["Author link for this strict setup", JSON.stringify(link, null, 2)],
  );
  if (
    !confirmation ||
    !consumeConfirmation(confirmation, VERB, subject) ||
    fileStamp(file) !== stamp
  )
    return refused;
  const created = await store.create(name, expected);
  if (created.ok) return { kind: "CREATED" };
  return created.error.code === "STORE_EXISTS" ? refused : { kind: "UNKNOWN" };
}
