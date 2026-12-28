import { constants, lstatSync, readdirSync, realpathSync } from "node:fs";
import { open } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { z } from "zod";
import {
  canonicalJson,
  ENDOWMENT_ITEM_ID,
  EntityId,
  InitialSetupInputSchema,
  REFEREE_OP_I002,
  RefereeDecisionRecordSchema,
  Sha256,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  type RunnerPin,
} from "@immortalis/contracts";
import {
  CanonicalCampaign,
  inspectMsFenceView,
  nodeFs,
  sha256Canonical,
  type FsOps,
} from "@immortalis/engine";
import { ensureOperatorStateDirectory, verifyLocalOperator } from "./local-operator.ts";
import { ProtectedStore } from "./protected-store.ts";
import { defaultOperatorDir } from "./session.ts";
import { readSetupChain } from "./setup-recognition.ts";

const FORMAT = "immortalis-strict-setup-selection";
const NAME = "selection";
const MAX_RECORD_BYTES = 4096;
const selectionSchema = z.strictObject({
  format_version: z.literal(1),
  campaign_id: EntityId,
  setup_id: Sha256,
  route: z.literal("MS"),
  host_tuple_hash: Sha256,
});
const storedSelectionSchema = selectionSchema.extend({ route: z.string() });

export type StrictSetupSelection = z.infer<typeof selectionSchema>;
export type StrictSetupSelectionRead =
  | { readonly state: "VALID"; readonly record: StrictSetupSelection }
  | { readonly state: "MISSING" | "CORRUPT" | "CONFLICTING" | "AMBIGUOUS" };
type SelectionCreate = "CREATED" | "REFUSED" | "UNKNOWN_OUTCOME";

type HostTuple = Pick<RunnerPin, "key_id" | "public_key" | "driver_id" | "driver_config_hash">;
export const strictSetupHostTupleHash = (tuple: HostTuple): string =>
  sha256Canonical({
    key_id: tuple.key_id,
    public_key: tuple.public_key,
    driver_id: tuple.driver_id,
    driver_config_hash: tuple.driver_config_hash,
  });

const missing = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === "ENOENT";

/** Selection precedes package creation. Resolve existing parents so an alias cannot choose another lane. */
function resolveCampaign(path: string): string {
  try {
    return realpathSync(path);
  } catch (error) {
    if (!missing(error)) throw error;
    try {
      lstatSync(path); // a dangling link is not an absent package
    } catch (statError) {
      if (!missing(statError)) throw statError;
      return join(resolveCampaign(dirname(path)), basename(path));
    }
    throw error;
  }
}

function selectionDirectory(campaignDir: string): string {
  return join(defaultOperatorDir(resolveCampaign(resolve(campaignDir))), "strict-setup-selection");
}

function directoryPresent(dir: string): boolean {
  try {
    if (!lstatSync(dir).isDirectory() || !verifyLocalOperator(dir, "operator-state").ok)
      throw new Error("the selection directory is not an owner-only directory");
    return true;
  } catch (error) {
    if (!missing(error)) throw error;
    return false;
  }
}

async function syncSelectionDirectory(dir: string): Promise<void> {
  // Open an existing directory. A lost directory must never be recreated by the barrier.
  const handle = await open(dir, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

/** The record is outside the package, in its fixed operator sidecar even when an ordinary command overrides its intent directory. */
export class StrictSetupSelectionStore {
  readonly #campaignDir: string;
  readonly #dir: string;
  readonly #macKey: Buffer;
  readonly #fs: FsOps;
  readonly #syncDirectory: (dir: string) => Promise<void>;

  constructor(
    campaignDir: string,
    macKey: Buffer,
    fs: FsOps = nodeFs,
    syncDirectory = syncSelectionDirectory,
  ) {
    this.#campaignDir = resolveCampaign(resolve(campaignDir));
    this.#dir = selectionDirectory(this.#campaignDir);
    this.#macKey = macKey;
    this.#fs = fs;
    this.#syncDirectory = syncDirectory;
  }

  #protectedStore(fs: FsOps): ProtectedStore {
    return new ProtectedStore({
      dir: this.#dir,
      format: FORMAT,
      macKey: this.#macKey,
      fs,
    });
  }

  /** Trusted startup only. UNKNOWN_OUTCOME requires inspection. There is no overwrite, repair or delete path. */
  async create(record: StrictSetupSelection): Promise<SelectionCreate> {
    const parsed = selectionSchema.safeParse(record);
    if (!parsed.success) return "REFUSED";
    let publicationAttempted = false;
    try {
      // Only a new identity can be selected. An open, partial, or completed package cannot be re-selected.
      try {
        if (readdirSync(this.#campaignDir).length > 0) return "REFUSED";
      } catch (error) {
        if (!missing(error)) return "REFUSED";
      }
      const parent = dirname(this.#dir);
      // Recursive mkdir can also create a previously absent campaign ancestor. Sync bottom-up
      // through its first existing ancestor, as well as the fixed selection and operator directories.
      const dirs = [this.#dir, parent];
      for (let dir = dirname(parent); ; dir = dirname(dir)) {
        dirs.push(dir);
        try {
          lstatSync(dir);
          break;
        } catch (error) {
          if (!missing(error)) throw error;
        }
      }
      if (!directoryPresent(parent)) ensureOperatorStateDirectory(parent);
      if (!directoryPresent(parent)) return "REFUSED";
      if (!directoryPresent(this.#dir)) ensureOperatorStateDirectory(this.#dir);
      if (readSlot(this.#dir) !== "MISSING") return "REFUSED";
      // The existing store seals canonical JSON. Choose a single on-disk representation for this lane.
      const store = this.#protectedStore({
        ...this.#fs,
        createExclusive: (path, data) => {
          const bytes = canonicalJson(JSON.parse(data));
          publicationAttempted = true;
          return this.#fs.createExclusive(path, bytes);
        },
      });
      const created = await store.create(NAME, parsed.data);
      if (!created.ok) {
        return created.error.code === "STORE_EXISTS" || !publicationAttempted
          ? "REFUSED"
          : "UNKNOWN_OUTCOME";
      }
      for (const dir of dirs) await this.#syncDirectory(dir);
      return (await this.read(parsed.data)).state === "VALID" ? "CREATED" : "UNKNOWN_OUTCOME";
    } catch {
      return publicationAttempted ? "UNKNOWN_OUTCOME" : "REFUSED";
    }
  }

  async read(
    expected: Pick<StrictSetupSelection, "campaign_id" | "setup_id" | "route" | "host_tuple_hash">,
  ): Promise<StrictSetupSelectionRead> {
    const slot = readSlot(this.#dir);
    if (slot !== "PRESENT") return { state: slot };
    let exactEncoding = true;
    const store = this.#protectedStore({
      ...this.#fs,
      readFile: async (path) => {
        const raw = await this.#fs.readFile(path);
        try {
          const envelope = JSON.parse(raw.toString("utf8"));
          exactEncoding &&=
            typeof envelope?.mac === "string" &&
            /^[0-9a-f]{64}$/.test(envelope.mac) &&
            raw.equals(Buffer.from(canonicalJson(envelope), "utf8"));
        } catch {
          exactEncoding = false;
        }
        // Authenticate the same bytes checked above, with no second filesystem read.
        return raw;
      },
    });
    const records = await store.all();
    if (!exactEncoding) return { state: "CORRUPT" };
    if (!records.ok)
      return { state: records.error.code === "STORE_CORRUPT" ? "CORRUPT" : "AMBIGUOUS" };
    if (records.value.length !== 1)
      return { state: records.value.length > 1 ? "CONFLICTING" : "AMBIGUOUS" };
    const [entry] = records.value;
    if (entry!.name !== NAME) return { state: "CONFLICTING" };
    const parsed = storedSelectionSchema.safeParse(entry!.record);
    if (!parsed.success) return { state: "CORRUPT" };
    const record = parsed.data;
    if (
      record.campaign_id !== expected.campaign_id ||
      record.setup_id !== expected.setup_id ||
      record.route !== expected.route ||
      record.host_tuple_hash !== expected.host_tuple_hash
    )
      return { state: "CONFLICTING" };
    return { state: "VALID", record: { ...record, route: expected.route } };
  }
}

function readSlot(dir: string): "PRESENT" | "MISSING" | "CORRUPT" | "CONFLICTING" | "AMBIGUOUS" {
  try {
    if (!directoryPresent(dirname(dir)) || !directoryPresent(dir)) return "MISSING";
    const entries = readdirSync(dir, { withFileTypes: true }).filter((file) =>
      file.name.endsWith(".json"),
    );
    if (entries.length === 0) return "MISSING";
    if (entries.length !== 1) return "CONFLICTING";
    const entry = entries[0]!;
    if (!entry.isFile() || lstatSync(join(dir, entry.name)).size > MAX_RECORD_BYTES)
      return "CORRUPT";
    return "PRESENT";
  } catch {
    return "AMBIGUOUS";
  }
}

/** A new ordinary package requires a cleanly absent selection slot. This check never opens a campaign. */
export function strictSetupSelectionBlocksCreate(campaignDir: string): boolean {
  try {
    return readSlot(selectionDirectory(campaignDir)) !== "MISSING";
  } catch {
    return true;
  }
}

/** Any retained selection is enough to deny ordinary setup. The only release uses both the verified fence and exact protected record. */
export async function strictSetupRefuses(
  campaign: CanonicalCampaign,
  campaignDir: string,
  placementMacKey?: Buffer,
): Promise<boolean> {
  try {
    const view = inspectMsFenceView(campaign.store.canonicalState());
    if (!view) return true;
    const state = readSlot(selectionDirectory(campaignDir));
    if (!view.hasMs && state === "MISSING") return false;
    if (!placementMacKey || state !== "PRESENT" || !view.released || !view.input) return true;
    const input = InitialSetupInputSchema.safeParse(
      campaign.store.getFact(view.input.fact_key)?.value,
    );
    if (!input.success || input.data.chronology.format_version !== 2) return true;
    const selection = new StrictSetupSelectionStore(campaignDir, placementMacKey);
    return (
      (
        await selection.read({
          campaign_id: view.campaign,
          setup_id: input.data.setup_id,
          route: "MS",
          host_tuple_hash: strictSetupHostTupleHash(input.data.runner),
        })
      ).state !== "VALID"
    );
  } catch {
    return true;
  }
}

/** The release classifies the character's own words, including whether an endowment was kept. */
function strictStartFinished(campaign: CanonicalCampaign): boolean {
  const pcId = campaign.binding()?.value.active_pc.entity_id;
  if (!pcId || !campaign.pcPhysicalLocusCustody(pcId)) return false;
  const { store } = campaign;
  if (!TemporalStateSchema.safeParse(store.getFact(TEMPORAL_STATE_KEY)?.value).success)
    return false;
  const chain = readSetupChain(campaign, pcId);
  if (chain.report || chain.closed) return true;
  const character = campaign.playerCharacter(pcId);
  const release = character && store.committedGroup(character.fact.provenance.intent_id);
  const citation = release?.reads.find(({ key }) => key.startsWith("referee/"));
  const classification = RefereeDecisionRecordSchema.safeParse(
    citation && store.getFact(citation.key)?.value,
  ).data;
  return (
    classification?.operation === REFEREE_OP_I002 &&
    classification.input.candidate?.some(({ item_id }) => item_id === ENDOWMENT_ITEM_ID) === false
  );
}

/** Ordinary phone routes check before retaining inputs or dispatching. */
export async function ordinarySetupRefused(
  campaignDir: string,
  campaignId: string,
  verified?: CanonicalCampaign,
  entry: "START" | "GATHER" = "START",
): Promise<boolean> {
  try {
    if (verified) {
      if (verified.store.head().campaign_id !== campaignId) return true;
      if (entry === "GATHER" && inspectMsFenceView(verified.store.canonicalState())?.hasMs)
        return !strictStartFinished(verified);
      return await strictSetupRefuses(verified, campaignDir);
    }
    const selected = readSlot(selectionDirectory(campaignDir)) !== "MISSING";
    if (entry === "START" && selected) return true;
    try {
      lstatSync(campaignDir);
    } catch (error) {
      return selected || !missing(error);
    }
    if (!verifyLocalOperator(campaignDir, "campaign").ok) return true;
    const opened = await CanonicalCampaign.open(campaignDir);
    if (!opened.ok) return true;
    try {
      return await ordinarySetupRefused(campaignDir, campaignId, opened.value, entry);
    } finally {
      await opened.value.close();
    }
  } catch {
    return true;
  }
}
