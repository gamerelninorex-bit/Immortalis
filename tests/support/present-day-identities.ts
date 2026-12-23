// PRESENT-DAY (PR #94 head) identities of the source files and directory trees that PR #94 changed AFTER the older conformance suites were
// written and that those suites used to pin. THE ONLY PLACE that may state them. They are NOT main pins, NOT base pins and NOT slice-head pins
// of any older slice: the older suites record the originals as history (tests/support/historical-pin-inventory.ts) and never compare these
// files with the working tree. A later change to any of them updates THIS table only. Generated from the census; verified by
// tests/conformance/historical-pin-provenance-conformance.test.ts, which also fails if an older suite or document repeats any value below.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";

export const PRESENT_DAY_CODE_IDENTITIES: Readonly<Record<string, string>> = {
  "packages/contracts/src/index.ts":
    "dcae1fd6a23e8c44cf069bc4b2b79b60740f46a4189cb6a7cd0615d6aa7c69ed",
  "packages/contracts/src/referee.ts":
    "5b441d651fae83f0c19a4d1092ff7a04ee39863ae4ff5ccb3a1550dbc7641de3",
  "packages/engine/src/epistemic/observation.ts":
    "11fccd5aac7da3fb0e09ec0794bb47d26e0f287371ceebcae79af90b20c939ca",
  "packages/engine/src/index.ts":
    "17e728c1b466e9aa1d1900e4f23b619b8c9a853f7b3f0ba28edaf57a050b3890",
  "packages/engine/src/owners/admission.ts":
    "1254fbd28eb9a843f7ac31b6742ed3b501730cc117a2b5ebe370fc3dbff88d49",
  "packages/engine/src/referee/adapter.ts":
    "3ebc0640f6cad202b506ecdc52382dc3c210dcb559ffa97f369ef71c6419b6a0",
  "packages/engine/src/referee/admission.ts":
    "90d81846126b715e860550709fa6aa9a2be710069f660e94ff95614452c5c5fa",
  "packages/engine/src/referee/derive.ts":
    "682f59d0c34d912551c2987784415a806a6465de8af9af4717a7f059438c2cc4",
  "packages/engine/src/referee/integrity.ts":
    "b47e379af1de08aad6da77a491b277bfc6476a9c0c5e7b62f5cf874e530d235e",
  "packages/engine/src/world/canonical-campaign.ts":
    "15e6e044f875034cefdb834a10ff534a1e22630c7911d7a8b72ecbe6af17e0f6",
  "packages/engine/src/world/fallback-custody.ts":
    "89a02e4ef44529557c7eb5564e5a3b29b33eb2b11f1aaac1149151c9ef8cf49f",
  "packages/engine/src/world/integrity.ts":
    "cc11fb78fefbcbfd520ee43a7e39aa6a9cb47b1d5600c3771d3a20d43cbe788d",
  "packages/operator/src/cli.ts":
    "ef581c26d4826ed6e8b70de16e9a9b4044448b13c21e00b3ca51a2c5b8923abf",
  "packages/operator/src/confirmation.ts":
    "f72fe095cc892116c2cbac727193047b435e3778573860a868288bb364fb29de",
  "packages/operator/src/index.ts":
    "77c6c4c5a077b0edef46b0311fe63149194a8df3b381d4d5a7e12937a96da910",
  "packages/operator/src/observation.ts":
    "57f526733f7b34d0081b421a194a2828df3b60dd2f4244b22d128b118b0cef01",
  "packages/operator/src/original-pc.ts":
    "7acf2ec8723bd150264e116ca00e9add3511d2a7cf522a41d3abaf862d713a35",
  "packages/operator/src/referee-exchange.ts":
    "0d2c711688d2de1b02964aa7d88ba503040699b73915d1849cb5d8e4cc5a4799",
  "packages/operator/src/referee-mcp.ts":
    "454dcbccc41aa82c6b9705ba5069dbd3c3b64a20ce37689bbb34fe549e12fcef",
  "packages/operator/src/referee-session.ts":
    "9bcaac5ba355405becb2563f3257f68a7e8b0c50525d6ed3107cd720b1ca973b",
  "packages/protocol/src/current-observation-glance.ts":
    "3cf1c9fa43f111af1f29d35ca60baaebfd585069e95ee9b04258968d4d12f6e8",
  // directory trees (sorted `path\0sha256(bytes)\n`, the algorithm auditory-premises-conformance uses)
  "packages/engine/src/epistemic":
    "a6039c077f0f8977e8b1dcd0f7067b38a0aa7b71e2605b176e6318c982bcc8e9",
  "packages/engine/src/referee": "1c78e6491ba7a4c4e8eea0a39ca38566faa300a7e64ce40142fa8c6d099bcd40",
  "packages/operator/src": "49021ad9251c149b770df327f851a93cb02a800dd06a8f53abf2c9125f4720d9",
  "packages/protocol/src": "325c8b339a489771eb9cf2a186399cd129a5727d9e867f4489509afefaf960f5",
};

const fileSha256 = (path: string): string =>
  createHash("sha256").update(readFileSync(path)).digest("hex");
const walkFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walkFiles(`${dir}/${e.name}`) : [`${dir}/${e.name}`],
  );

/** Present-day identity of a file or of a directory tree. */
export const identityOf = (path: string): string => {
  if (!statSync(path).isDirectory()) return fileSha256(path);
  const h = createHash("sha256");
  for (const f of walkFiles(path).sort()) h.update(`${f}\0${fileSha256(f)}\n`);
  return h.digest("hex");
};
