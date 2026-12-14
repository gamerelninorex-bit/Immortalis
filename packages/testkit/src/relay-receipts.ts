import { generateKeyPairSync, sign } from "node:crypto";
import { canonicalJson } from "@immortalis/contracts";
import {
  FIXTURE_RELAY_METHOD,
  sha256Canonical,
  type RelayContext,
  type RelayReceipt,
  type RelayTrust,
} from "@immortalis/engine";

/** Simulated custody and T1 reopen. Each instance starts from independent retained fixture bytes. */
export class FixtureRelayReceiptCustody {
  readonly #receipts: ReadonlyMap<string, string>;

  constructor(bytes: Iterable<readonly [string, string]>) {
    this.#receipts = new Map(bytes);
  }

  async readRelayReceipt(hash: string): Promise<unknown> {
    const bytes = this.#receipts.get(hash);
    return bytes === undefined ? undefined : JSON.parse(bytes);
  }

  entries(): readonly (readonly [string, unknown])[] {
    return [...this.#receipts].map(([hash, bytes]) => [hash, JSON.parse(bytes)]);
  }
}

export function fixtureRelaySigner(campaign_id: string) {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const trust: RelayTrust = Object.freeze({
    campaign_id,
    key_id: "fixture:set-1-relay-key",
    public_key: publicKey.export({ format: "der", type: "spki" }).toString("base64"),
  });

  return {
    trust,
    issue(context: RelayContext, edit?: (body: RelayReceipt["body"]) => void) {
      const body: RelayReceipt["body"] = {
        ...context,
        format: "chat-relay-receipt",
        format_version: 1,
        method_id: FIXTURE_RELAY_METHOD,
        roles: ["INPUT_AUTHOR", "CHRONOLOGY_CAPTURE"],
        trust_key_id: trust.key_id,
      };
      edit?.(body);
      const signature = sign(null, Buffer.from(canonicalJson(body), "utf8"), privateKey).toString(
        "base64",
      );
      const receipt: RelayReceipt = { body, signature };
      return { receipt, hash: sha256Canonical(receipt), bytes: canonicalJson(receipt) };
    },
  };
}
