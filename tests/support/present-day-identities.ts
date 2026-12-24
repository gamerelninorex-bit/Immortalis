// PRESENT-DAY (PR #94 head) identities of the source files and directory trees that PR #94 changed AFTER the older conformance suites were
// written and that those suites used to pin. THE ONLY PLACE that may state them. They are NOT main pins, NOT base pins and NOT slice-head pins
// of any older slice: the older suites record the originals as history (tests/support/historical-pin-inventory.ts) and never compare these
// files with the working tree. A later change to any of them updates THIS table only. Generated from the census; verified by
// tests/conformance/historical-pin-provenance-conformance.test.ts, which also fails if an older suite or document repeats any value below.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";

export const PRESENT_DAY_CODE_IDENTITIES: Readonly<Record<string, string>> = {
  "packages/contracts/src/index.ts":
    "b3885c47d72addc5ae83278065b0b014961ab4113dbdb06006dd38b35ea023bc",
  "packages/contracts/src/referee.ts":
    "dd4a8a062d31e17ef5879edf8edf6be5ea625209910a70368a5d5a99fcf176f9",
  "packages/engine/src/epistemic/observation.ts":
    "11fccd5aac7da3fb0e09ec0794bb47d26e0f287371ceebcae79af90b20c939ca",
  "packages/engine/src/index.ts":
    "ed5179d7b5cb64a5603a2360ec6117e7ad45cb713a82c1f643bb6ab68ceb4f8c",
  "packages/engine/src/owners/admission.ts":
    "89aea3e03b057f977449a4f2486a52420d25c5f5cd82bf291e80bb438b0e8b45",
  "packages/engine/src/referee/adapter.ts":
    "3ebc0640f6cad202b506ecdc52382dc3c210dcb559ffa97f369ef71c6419b6a0",
  "packages/engine/src/referee/admission.ts":
    "6651f262271fd62dd8259e132a76dc7bcbbee07f7b6a767faf5121706b8ed485",
  "packages/engine/src/referee/derive.ts":
    "9dc9780ad928462b3761ff610db30437fe758a6cf3f50c51be524740a215f18a",
  "packages/engine/src/referee/integrity.ts":
    "b47e379af1de08aad6da77a491b277bfc6476a9c0c5e7b62f5cf874e530d235e",
  "packages/engine/src/world/canonical-campaign.ts":
    "15e6e044f875034cefdb834a10ff534a1e22630c7911d7a8b72ecbe6af17e0f6",
  "packages/engine/src/world/fallback-custody.ts":
    "89a02e4ef44529557c7eb5564e5a3b29b33eb2b11f1aaac1149151c9ef8cf49f",
  "packages/engine/src/world/integrity.ts":
    "cc11fb78fefbcbfd520ee43a7e39aa6a9cb47b1d5600c3771d3a20d43cbe788d",
  "packages/operator/src/cli.ts":
    "03d7bccef51b8b873abe72494dc181fc9e6bffd564800ddcf4ad87455bd5dff2",
  "packages/operator/src/confirmation.ts":
    "f125ba3402ca5d26f60b6aba90a956263757f8417356f8adf87eaddf55bb86ec",
  "packages/operator/src/index.ts":
    "77c6c4c5a077b0edef46b0311fe63149194a8df3b381d4d5a7e12937a96da910",
  "packages/operator/src/observation.ts":
    "57f526733f7b34d0081b421a194a2828df3b60dd2f4244b22d128b118b0cef01",
  "packages/operator/src/original-pc.ts":
    "6230278624c09cba8914302d627a257b4be40f978b19f513996b7fc82768d882",
  "packages/operator/src/referee-exchange.ts":
    "48440b44da2928bc665d336f4ca46184b4ec8cd411c255b80a8d8cff3e9e231f",
  "packages/operator/src/referee-mcp.ts":
    "454dcbccc41aa82c6b9705ba5069dbd3c3b64a20ce37689bbb34fe549e12fcef",
  "packages/operator/src/referee-session.ts":
    "9bcaac5ba355405becb2563f3257f68a7e8b0c50525d6ed3107cd720b1ca973b",
  "packages/protocol/src/current-observation-glance.ts":
    "3cf1c9fa43f111af1f29d35ca60baaebfd585069e95ee9b04258968d4d12f6e8",
  // directory trees (sorted `path\0sha256(bytes)\n`, the algorithm auditory-premises-conformance uses)
  "packages/engine/src/epistemic":
    "a6039c077f0f8977e8b1dcd0f7067b38a0aa7b71e2605b176e6318c982bcc8e9",
  "packages/engine/src/referee": "38464f4285cbc6f737ef25750e08b2478efda376288165196039fa07537d9bf9",
  "packages/operator/src": "ff9793a1b17763aab940e005d52d882347fc05fe429c65985c0da54e5a68150e",
  "packages/protocol/src": "4d3a712e1b8eeaabb562353af8b7deb4fca7abb7c7784ef15c83ab71fbb2cdad",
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
