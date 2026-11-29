// PRESENT-DAY (PR #94 head) identities of the source files and directory trees that PR #94 changed AFTER the older conformance suites were
// written and that those suites used to pin. THE ONLY PLACE that may state them. They are NOT main pins, NOT base pins and NOT slice-head pins
// of any older slice: the older suites record the originals as history (tests/support/historical-pin-inventory.ts) and never compare these
// files with the working tree. A later change to any of them updates THIS table only. Generated from the census; verified by
// tests/conformance/historical-pin-provenance-conformance.test.ts, which also fails if an older suite or document repeats any value below.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";

export const PRESENT_DAY_CODE_IDENTITIES: Readonly<Record<string, string>> = {
  "packages/contracts/src/index.ts":
    "e51ad3adbea3a7d850a626ce84f08e13b42f691acc7c023b66bbd4d37c20480e",
  "packages/contracts/src/referee.ts":
    "dd4a8a062d31e17ef5879edf8edf6be5ea625209910a70368a5d5a99fcf176f9",
  "packages/engine/src/epistemic/observation.ts":
    "11fccd5aac7da3fb0e09ec0794bb47d26e0f287371ceebcae79af90b20c939ca",
  "packages/engine/src/index.ts":
    "eceef22d0045ce18c13e3ff29ea8b1fc0330e06c28d8becb1e278612b94d9973",
  "packages/engine/src/owners/admission.ts":
    "42fe5e54124e379c2c0bf3d4ede08563273400a615d6019ab16658c06539e25c",
  "packages/engine/src/referee/adapter.ts":
    "366444215f6558c8a407407b86a8a2332560e5093640ab30830d116e39a74314",
  "packages/engine/src/referee/admission.ts":
    "848f24a880dbab2e4f73eab5d5ce326d04255742d08c9f2b686b8461e3a7e079",
  "packages/engine/src/referee/derive.ts":
    "9dc9780ad928462b3761ff610db30437fe758a6cf3f50c51be524740a215f18a",
  "packages/engine/src/referee/integrity.ts":
    "b47e379af1de08aad6da77a491b277bfc6476a9c0c5e7b62f5cf874e530d235e",
  "packages/engine/src/world/canonical-campaign.ts":
    "7a660bc40025c015224a06f1c9bb69ef82970c8832be080fb70da1d68f485495",
  "packages/engine/src/world/fallback-custody.ts":
    "89a02e4ef44529557c7eb5564e5a3b29b33eb2b11f1aaac1149151c9ef8cf49f",
  "packages/engine/src/world/integrity.ts":
    "09cbd5bd9f32fd2e9648067f3b87eafca1dd1d98032b4fa77ff44abdcaebee5e",
  "packages/operator/src/cli.ts":
    "70a1da62e1df7de9c4d9e5cee047a4e8489fe17c20e4907303855ff9afe2b778",
  "packages/operator/src/confirmation.ts":
    "7283bae5d6144fd44f7ea6ec17a3d7e44040745339766e6b72ce274dc8ba16c7",
  "packages/operator/src/index.ts":
    "12b217c21778585ae2400402ed5a3fd63b2d12dedcb8cbcdd057f30fb2721245",
  "packages/operator/src/observation.ts":
    "afb54d18665a1527335cea3cb5c22ceccfbe106e68e708a6f63d2575d7b61669",
  "packages/operator/src/original-pc.ts":
    "eeeb2f272bee74d1f1c37a32c342820247b04598ace307514dc6bfe041356d17",
  "packages/operator/src/referee-exchange.ts":
    "48440b44da2928bc665d336f4ca46184b4ec8cd411c255b80a8d8cff3e9e231f",
  "packages/operator/src/referee-mcp.ts":
    "454dcbccc41aa82c6b9705ba5069dbd3c3b64a20ce37689bbb34fe549e12fcef",
  "packages/operator/src/referee-session.ts":
    "9bcaac5ba355405becb2563f3257f68a7e8b0c50525d6ed3107cd720b1ca973b",
  "packages/protocol/src/current-observation-glance.ts":
    "7c0354e4ecc73ff6329a5c781f3b273ede3f55ae67393bba3a814ea4bf6e633d",
  // directory trees (sorted `path\0sha256(bytes)\n`, the algorithm auditory-premises-conformance uses)
  "packages/engine/src/epistemic":
    "6ec2d8413006cc72e4f1e40d610602e7e07f4b04a4ae2298e753c84a9b5d53f0",
  "packages/engine/src/referee": "fe497e9047e5477e2dfbe4787a8742c961028dc25e8f5a554ea60bf6e5589c8c",
  "packages/operator/src": "d23f3de2d094ad22e72a5bf8530831b27d5d38976b957cc2d54b3a02f54515e6",
  "packages/protocol/src": "077f30be43335217e97655b69d48997530e933a016d61993532a1421044d25d5",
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
