import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canonicalJson, JournalEntrySchema } from "@immortalis/contracts";
import { sha256Canonical } from "@immortalis/engine";
import { CheckpointManifestSchema } from "../../packages/engine/src/persistence/checkpoint-package.ts";
import {
  ACT_1A1_ARRIVED_LOOK_SPEC_LOCK_SHA256,
  ACT_1A1_GATHER_OTHERS_SPEC_LOCK_SHA256,
  ACT_1A1_TRUST_GM_SPEC_LOCK_SHA256,
} from "../../packages/engine/src/pc-collection/rules.ts";
import { expect } from "vitest";

/** Recompute the historical byte comparison in memory. The actual journal must use the approved sixth lock. */
export const fourthLockJournal = (dir: string) =>
  historicalJournal(dir, ACT_1A1_ARRIVED_LOOK_SPEC_LOCK_SHA256);
export const fifthLockJournal = (dir: string) =>
  historicalJournal(dir, ACT_1A1_GATHER_OTHERS_SPEC_LOCK_SHA256);

function historicalJournal(dir: string, stamp: string) {
  const manifest = CheckpointManifestSchema.parse(
    JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")),
  );
  const {
    format,
    genesis_format_version,
    campaign_id,
    compatibility,
    created_with,
    custody_policy,
  } = manifest;
  expect(manifest.spec_identity.spec_lock_sha256).toBe(ACT_1A1_TRUST_GM_SPEC_LOCK_SHA256);
  expect(manifest.last_saved_spec_identity.spec_lock_sha256).toBe(
    ACT_1A1_TRUST_GM_SPEC_LOCK_SHA256,
  );
  const spec_identity = {
    ...manifest.spec_identity,
    spec_lock_sha256: stamp,
  };
  let previous = sha256Canonical({
    format,
    format_version: genesis_format_version,
    campaign_id,
    compatibility,
    created_with,
    spec_identity,
    ...(custody_policy !== undefined ? { custody_policy } : {}),
  });
  const entries = readFileSync(join(dir, "journal.jsonl"), "utf8")
    .trimEnd()
    .split("\n")
    .map((line) => {
      const entry = JournalEntrySchema.parse(JSON.parse(line));
      expect(entry.receipt.basis.spec_lock_sha256).toBe(ACT_1A1_TRUST_GM_SPEC_LOCK_SHA256);
      const { revision, group, receipt, temporal_custody } = entry;
      const body = {
        revision,
        prev_sha256: previous,
        group,
        receipt: {
          ...receipt,
          basis: { ...receipt.basis, spec_lock_sha256: stamp },
        },
        ...(temporal_custody !== undefined ? { temporal_custody } : {}),
      };
      previous = sha256Canonical(body);
      return { ...body, entry_sha256: previous };
    });
  return { entries, spec_identity, bytes: `${entries.map(canonicalJson).join("\n")}\n` };
}
