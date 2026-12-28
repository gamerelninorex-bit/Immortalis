import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canonicalJson, JournalEntrySchema } from "@immortalis/contracts";
import { sha256Canonical } from "@immortalis/engine";
import { CheckpointManifestSchema } from "../../packages/engine/src/persistence/checkpoint-package.ts";
import { expect } from "vitest";

const fourth = "4b0deadb2afba96e491ec47ae399e2ad311a0aa0f342f252363c4f3ebe62b601";
const fifth = "bd93fc6ca418c796ed9e3f01ebba4d61fef72fce01e43c032f98166bb3f79641";

/** Recompute the historical byte comparison in memory. The actual journal must use the fifth lock. */
export function fourthLockJournal(dir: string) {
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
  expect(manifest.spec_identity.spec_lock_sha256).toBe(fifth);
  expect(manifest.last_saved_spec_identity.spec_lock_sha256).toBe(fifth);
  const spec_identity = { ...manifest.spec_identity, spec_lock_sha256: fourth };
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
      expect(entry.receipt.basis.spec_lock_sha256).toBe(fifth);
      const { revision, group, receipt, temporal_custody } = entry;
      const body = {
        revision,
        prev_sha256: previous,
        group,
        receipt: { ...receipt, basis: { ...receipt.basis, spec_lock_sha256: fourth } },
        ...(temporal_custody !== undefined ? { temporal_custody } : {}),
      };
      previous = sha256Canonical(body);
      return { ...body, entry_sha256: previous };
    });
  return { entries, spec_identity, bytes: `${entries.map(canonicalJson).join("\n")}\n` };
}
