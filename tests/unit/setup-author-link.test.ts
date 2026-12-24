import { chmodSync, existsSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { retainSetupAuthorLink } from "../../packages/operator/src/setup-author-link.ts";
import { scriptedTerminal } from "../support/operator.ts";
import { tempDir } from "../support/tmp.ts";

const link = {
  format: "immortalis-setup-author-link",
  format_version: 1,
  campaign_id: "campaign-one",
  world_id: "world-one",
  pc_id: "pc-one",
  reserved_id: "opaque:test-slot-001",
  place: { world_id: "world-one", locus_id: "locus-destination" },
  source: {
    world_id: "world-one",
    locus_id: "locus-destination",
    additional_locality_id: "a".repeat(32),
  },
};

const fixture = () => {
  const dir = tempDir();
  const file = join(dir, "link.json");
  writeFileSync(file, JSON.stringify(link), { mode: 0o600 });
  const campaignDir = join(dir, "campaign");
  return {
    file,
    receiptDir: `${campaignDir}.operator/setup-author-links`,
    ctx: {
      campaignDir,
      campaignId: "campaign-one",
      worldId: "world-one",
      pcId: "pc-one",
      setupId: "b".repeat(64),
      proofHash: "c".repeat(64),
      macKey: Buffer.alloc(32, 1),
      cutClosed: false,
    },
  };
};

it.each([
  ["an author block", { ...link, author: {} }],
  ["a receipt claim", { ...link, receipt: {} }],
  ["a confirmation claim", { ...link, confirmed: true }],
  ["an owner claim", { ...link, owner: "world_state" }],
  ["an unrecognized format version", { ...link, format_version: 2 }],
  ["an invalid reserved identifier", { ...link, reserved_id: "not opaque" }],
  ["an invalid source pin", { ...link, source: { ...link.source, additional_locality_id: "a" } }],
])("S1-c refuses %s before prompting", async (_name, input) => {
  const { file, ctx, receiptDir } = fixture();
  writeFileSync(file, JSON.stringify(input));
  const terminal = scriptedTerminal();
  expect(await retainSetupAuthorLink({ file, terminal }, ctx)).toEqual({ kind: "REFUSED" });
  expect(terminal.asked()).toBe(0);
  expect(existsSync(receiptDir)).toBe(false);
});

it("S1-c refuses a schema-valid oversized file before prompting", async () => {
  const { file, ctx, receiptDir } = fixture();
  const json = JSON.stringify(link);
  writeFileSync(file, json + " ".repeat(16 * 1024));
  const oversized = scriptedTerminal("confirm");
  expect(await retainSetupAuthorLink({ file, terminal: oversized }, ctx)).toEqual({
    kind: "REFUSED",
  });
  expect(oversized.asked()).toBe(0);
  expect(existsSync(receiptDir)).toBe(false);

  writeFileSync(file, json);
  const unpadded = scriptedTerminal("confirm");
  expect(await retainSetupAuthorLink({ file, terminal: unpadded }, ctx)).toEqual({
    kind: "CREATED",
  });
  expect(unpadded.asked()).toBe(1);
});

it.each(["foreign-owned", "group-writable", "symbolic link"])(
  "S1-c refuses a %s file before prompting",
  async (kind) => {
    const { file, receiptDir, ctx } = fixture();
    const terminal = scriptedTerminal();
    let path = file;
    const uid =
      kind === "foreign-owned"
        ? vi.spyOn(process, "getuid").mockReturnValue(process.getuid!() + 1)
        : undefined;
    if (kind === "group-writable") chmodSync(file, 0o620);
    if (kind === "symbolic link") {
      path += ".symlink";
      symlinkSync(file, path);
    }
    try {
      expect(await retainSetupAuthorLink({ file: path, terminal }, ctx)).toEqual({
        kind: "REFUSED",
      });
      expect(terminal.asked()).toBe(0);
      expect(existsSync(receiptDir)).toBe(false);
    } finally {
      uid?.mockRestore();
    }
  },
);

it.each([
  ["decline", () => "no"],
  ["wrong verb", (challenge: string) => challenge.replace(/^\S+/, "establish-corridor")],
  ["empty line", () => ""],
  ["EOF", () => null],
  ["free text", () => "I confirm the link"],
] as const)("S1-c declines %s with no callback path", async (_name, reply) => {
  const { file, ctx, receiptDir } = fixture();
  const callbacks = { authorize: vi.fn(), review: vi.fn() };
  const terminal = { ...scriptedTerminal(reply), ...callbacks };
  expect(await retainSetupAuthorLink({ file, terminal }, ctx)).toEqual({ kind: "REFUSED" });
  expect(terminal.asked()).toBe(1);
  expect(callbacks.authorize).not.toHaveBeenCalled();
  expect(callbacks.review).not.toHaveBeenCalled();
  expect(existsSync(receiptDir)).toBe(false);
});

it("S1-c refuses a file changed between display and confirmation", async () => {
  const { file, ctx, receiptDir } = fixture();
  const terminal = scriptedTerminal((challenge) => {
    writeFileSync(file, JSON.stringify({ ...link, reserved_id: "opaque:test-slot-002" }));
    return challenge;
  });
  expect(await retainSetupAuthorLink({ file, terminal }, ctx)).toEqual({ kind: "REFUSED" });
  expect(terminal.asked()).toBe(1);
  expect(existsSync(receiptDir)).toBe(false);
});
