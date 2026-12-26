import { isIP } from "node:net";
import { parseRefereeBindings, type RefereeBinding } from "./referee-startup.ts";

/**
 * The phone bridge's configuration, read ONCE from the environment by `main.ts` and passed in as data. There are no defaults for
 * anything secret and no weak fallback: a missing, short, duplicated or malformed secret makes the service REFUSE TO START. Tokens are
 * never logged, never placed in a URL and never echoed back.
 */
export interface PhoneConfig {
  readonly campaignDir: string;
  readonly campaignId: string;
  readonly operatorDir: string;
  /** the PLAYER lane's secret: whoever holds it can make the player's choices and typed confirmations */
  readonly playerToken: string;
  /** the REFEREE lane's separate secret: whoever holds it can read bound tasks and give readings; it is a different lane, not a role of the player */
  readonly refereeToken: string;
  /** the referee host identities the referee lane may serve (each bound by the operator; at most 8) */
  readonly refereeHostIds: readonly string[];
  /** Optional explicit operator scopes for custom host identities; never read from a client. */
  readonly refereeBindings?: readonly RefereeBinding[];
  /**
   * F-014B A1-2a: the operator-ENROLLED GM waiting host identities the phone service may offer the non-writing GM waiting verification
   * to (each enrolled by `immortalis-gm-wait-bind`; at most 4). Empty or absent: the operation does not exist. Never read from a client.
   */
  readonly gmWaitHostIds?: readonly string[];
  readonly bindHost: string;
  readonly port: number;
  /** `proxy`: TLS ends at the platform's edge and every non-health request must say so (`x-forwarded-proto: https`); `insecure-loopback`: plain HTTP on 127.0.0.1 for local development only */
  readonly transport: "proxy" | "insecure-loopback";
  readonly trustProxy: boolean;
  /** where the pasted setting files are written for one command (owner-only; removed afterwards) */
  readonly setupDir: string;
  /**
   * The ordinary-chat adapter (a remote MCP endpoint at `/mcp` with its OAuth 2.1 authorization server) is OFF unless the service's
   * public HTTPS origin is configured: every issuer, audience and redirect is derived from it, never from a request header.
   */
  readonly publicUrl: string | null;
  /** the operator-written, owner-only scenario file (world/source/reserve/mechanism/basis identities the player never has to name) */
  readonly scenarioFile: string;
  /** the player-view host identity used for the earned-Glance read (bound once by the trusted server process); null disables the read */
  readonly playerViewHostId: string | null;
  /**
   * The operator intent ledger this campaign's workflow uses. Absent / 1: the original ledger, byte-for-byte as before. 2: a FRESH v0.9
   * workflow whose COLLECTION intents carry the trusted dispatch_ref (the delayed-action join); chosen by trusted startup only and never
   * switched for an existing campaign (a ledger of the other version is refused, not read or migrated).
   */
  readonly operatorLedgerVersion?: 1 | 2;
  /** This Phone startup owns every accepted player dispatch for the configured interaction. */
  readonly collectionDevelopment?: boolean;
  /**
   * WAIT-CHAT-1: a stated wait from chat, OFF unless the operator turns it on. Its one value says the condition of doing so: time cannot
   * be taken back, so this is for a disposable test campaign only.
   */
  readonly chatWait?: boolean;
}

export type ConfigResult =
  | { readonly ok: true; readonly value: PhoneConfig }
  | { readonly ok: false; readonly problems: readonly string[] };

const ID = /^[A-Za-z0-9._:-]{1,64}$/;
/** a host identity as the referee and player-view exchanges accept it (a looser one would bind nowhere and fail silently) */
const HOST_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const TOKEN = /^[\x21-\x7e]{32,256}$/; // printable, no whitespace, 32+ characters
const PATH = /^\/[^\0\n\r]{1,512}$/;

export function loadConfig(env: Readonly<Record<string, string | undefined>>): ConfigResult {
  const problems: string[] = [];
  const need = (name: string): string => {
    const v = env[name];
    if (v === undefined || v === "") problems.push(`${name} is required`);
    return v ?? "";
  };
  const campaignDir = need("IMMORTALIS_CAMPAIGN_DIR");
  const campaignId = need("IMMORTALIS_CAMPAIGN_ID");
  const operatorDir = need("IMMORTALIS_OPERATOR_DIR");
  const playerToken = need("IMMORTALIS_PLAYER_TOKEN");
  const refereeToken = need("IMMORTALIS_REFEREE_TOKEN");
  const hostIds = need("IMMORTALIS_REFEREE_HOST_IDS")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "");
  for (const [name, v] of [
    ["IMMORTALIS_CAMPAIGN_DIR", campaignDir],
    ["IMMORTALIS_OPERATOR_DIR", operatorDir],
  ] as const)
    if (v !== "" && !PATH.test(v)) problems.push(`${name} must be an absolute path`);
  if (campaignId !== "" && !ID.test(campaignId))
    problems.push("IMMORTALIS_CAMPAIGN_ID is not a valid identity");
  if (playerToken !== "" && !TOKEN.test(playerToken))
    problems.push("IMMORTALIS_PLAYER_TOKEN must be 32 to 256 printable characters, no spaces");
  if (refereeToken !== "" && !TOKEN.test(refereeToken))
    problems.push("IMMORTALIS_REFEREE_TOKEN must be 32 to 256 printable characters, no spaces");
  if (playerToken !== "" && playerToken === refereeToken)
    problems.push("the player and referee tokens must differ: they are separate lanes");
  if (hostIds.length === 0 || hostIds.length > 8 || new Set(hostIds).size !== hostIds.length)
    problems.push("IMMORTALIS_REFEREE_HOST_IDS must list 1 to 8 distinct host identities");
  if (hostIds.some((h) => !HOST_ID.test(h))) problems.push("a referee host identity is not valid");
  const bindingsRaw = env["IMMORTALIS_REFEREE_BINDINGS"];
  let refereeBindings: readonly RefereeBinding[] | undefined;
  if (bindingsRaw !== undefined) {
    try {
      refereeBindings = parseRefereeBindings(hostIds, JSON.parse(bindingsRaw)) ?? undefined;
    } catch {
      // The input may contain secrets or arbitrary text. Never echo it or a parser diagnostic.
    }
    if (!refereeBindings)
      problems.push(
        "IMMORTALIS_REFEREE_BINDINGS must map every listed host to explicit supported operations",
      );
  }
  const collectionDevelopment = env["IMMORTALIS_COLLECTION_DEVELOPMENT"];
  if (collectionDevelopment !== undefined && collectionDevelopment !== "exclusive-phone")
    problems.push("IMMORTALIS_COLLECTION_DEVELOPMENT must be exclusive-phone when enabled");
  const chatWait = env["IMMORTALIS_CHAT_WAIT"];
  if (chatWait !== undefined && chatWait !== "disposable-test-campaign")
    problems.push("IMMORTALIS_CHAT_WAIT must be disposable-test-campaign when enabled");
  const gmWaitHostIds = (env["IMMORTALIS_GM_WAIT_HOST_IDS"] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "");
  if (gmWaitHostIds.length > 4 || new Set(gmWaitHostIds).size !== gmWaitHostIds.length)
    problems.push("IMMORTALIS_GM_WAIT_HOST_IDS must list at most 4 distinct host identities");
  if (gmWaitHostIds.some((h) => !HOST_ID.test(h)))
    problems.push("a GM waiting host identity is not valid");
  if (gmWaitHostIds.some((h) => hostIds.includes(h)))
    problems.push("a GM waiting host identity must not also be a referee host identity");
  const transportRaw = env["IMMORTALIS_TRANSPORT"] ?? "proxy";
  if (transportRaw !== "proxy" && transportRaw !== "insecure-loopback")
    problems.push("IMMORTALIS_TRANSPORT must be proxy or insecure-loopback");
  const transport = transportRaw === "insecure-loopback" ? "insecure-loopback" : "proxy";
  const bindHost = env["IMMORTALIS_BIND_HOST"] ?? (transport === "proxy" ? "0.0.0.0" : "127.0.0.1");
  if (isIP(bindHost) === 0) problems.push("IMMORTALIS_BIND_HOST must be an IP address");
  if (transport === "insecure-loopback" && bindHost !== "127.0.0.1" && bindHost !== "::1")
    problems.push("plain HTTP is allowed only on a loopback address");
  const publicRaw = env["IMMORTALIS_PUBLIC_URL"];
  let publicUrl: string | null = null;
  if (publicRaw !== undefined && publicRaw !== "") {
    try {
      const u = new URL(publicRaw);
      const loopback = u.hostname === "127.0.0.1" || u.hostname === "localhost";
      if (
        (u.protocol !== "https:" && !(transport === "insecure-loopback" && loopback)) ||
        u.pathname !== "/" ||
        u.search !== "" ||
        u.hash !== "" ||
        u.username !== "" ||
        u.password !== ""
      )
        problems.push("IMMORTALIS_PUBLIC_URL must be the service's bare https origin");
      else publicUrl = u.origin;
    } catch {
      problems.push("IMMORTALIS_PUBLIC_URL is not a valid URL");
    }
  }
  const scenarioRaw = env["IMMORTALIS_SCENARIO_FILE"];
  if (scenarioRaw !== undefined && scenarioRaw !== "" && !PATH.test(scenarioRaw))
    problems.push("IMMORTALIS_SCENARIO_FILE must be an absolute path");
  const viewRaw = env["IMMORTALIS_PLAYER_VIEW_HOST_ID"];
  const playerViewHostId = viewRaw === undefined || viewRaw === "" ? null : viewRaw;
  if (playerViewHostId !== null && !HOST_ID.test(playerViewHostId))
    problems.push("IMMORTALIS_PLAYER_VIEW_HOST_ID is not a valid identity");
  const ledgerRaw = env["IMMORTALIS_OPERATOR_LEDGER_VERSION"];
  if (ledgerRaw !== undefined && ledgerRaw !== "" && ledgerRaw !== "1" && ledgerRaw !== "2")
    problems.push("IMMORTALIS_OPERATOR_LEDGER_VERSION must be 1 or 2");
  const portRaw = env["PORT"] ?? "8080";
  const port = /^[0-9]{1,5}$/.test(portRaw) ? Number(portRaw) : -1;
  if (port < 1 || port > 65535) problems.push("PORT is not a valid port");
  if (problems.length > 0) return { ok: false, problems };
  return {
    ok: true,
    value: {
      ...(collectionDevelopment === "exclusive-phone" ? { collectionDevelopment: true } : {}),
      ...(chatWait === "disposable-test-campaign" ? { chatWait: true } : {}),
      campaignDir,
      campaignId,
      operatorDir,
      playerToken,
      refereeToken,
      refereeHostIds: hostIds,
      ...(refereeBindings ? { refereeBindings } : {}),
      ...(gmWaitHostIds.length > 0 ? { gmWaitHostIds } : {}),
      bindHost,
      port,
      transport,
      trustProxy: transport === "proxy" && env["IMMORTALIS_TRUST_PROXY"] !== "0",
      setupDir: env["IMMORTALIS_SETUP_DIR"] ?? `${operatorDir}/phone-setup`,
      publicUrl,
      scenarioFile: env["IMMORTALIS_SCENARIO_FILE"] ?? `${operatorDir}/chat-scenario.json`,
      playerViewHostId,
      ...(ledgerRaw === "2" ? { operatorLedgerVersion: 2 as const } : {}),
    },
  };
}
