// PRESENT-DAY (PR #94 head) identities of the source files and directory trees that PR #94 changed AFTER the older conformance suites were
// written and that those suites used to pin. THE ONLY PLACE that may state them. They are NOT main pins, NOT base pins and NOT slice-head pins
// of any older slice: the older suites record the originals as history (tests/support/historical-pin-inventory.ts) and never compare these
// files with the working tree. A later change to any of them updates THIS table only. Generated from the census; verified by
// tests/conformance/historical-pin-provenance-conformance.test.ts, which also fails if an older suite or document repeats any value below.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";

export const PRESENT_DAY_CODE_IDENTITIES: Readonly<Record<string, string>> = {
  "packages/contracts/src/index.ts":
    "08022ca580f5df7ace0f3e57add5db29b4d4e903ac19a25040d7ce6233b747c6",
  "packages/contracts/src/referee.ts":
    "dd4a8a062d31e17ef5879edf8edf6be5ea625209910a70368a5d5a99fcf176f9",
  "packages/engine/src/epistemic/observation.ts":
    "11fccd5aac7da3fb0e09ec0794bb47d26e0f287371ceebcae79af90b20c939ca",
  "packages/engine/src/index.ts":
    "84182ad66c8127c6d32c18d8cee01a79d77359e0fed66eaea0883d01d7318ecb",
  "packages/engine/src/owners/admission.ts":
    "6bfed4a5c6adeef93939a9f297fa36436ddca65e790c5f386752d576c395f5e6",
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
    "4991f3158b9dbd18805fd5282546399243ebab3423d2fc04bb0203232986c284",
  "packages/operator/src/cli.ts":
    "16308641df121ebd22cce835dcfb1d6e72b7a73cbc382cefdb5d8e4bedcbfe73",
  "packages/operator/src/confirmation.ts":
    "7283bae5d6144fd44f7ea6ec17a3d7e44040745339766e6b72ce274dc8ba16c7",
  "packages/operator/src/index.ts":
    "d953989c3c761f0dd4c7d0611fc1381b2d756b532b3cee8d0b3c58279fbfbe55",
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
    "7c0354e4ecc73ff6329a5c781f3b273ede3f55ae67393bba3a814ea4bf6e633d",
  // directory trees (sorted `path\0sha256(bytes)\n`, the algorithm auditory-premises-conformance uses)
  "packages/engine/src/epistemic":
    "6ec2d8413006cc72e4f1e40d610602e7e07f4b04a4ae2298e753c84a9b5d53f0",
  "packages/engine/src/referee": "fe497e9047e5477e2dfbe4787a8742c961028dc25e8f5a554ea60bf6e5589c8c",
  "packages/operator/src": "48bf66e3ec82c176332f4d6f395a30f7be3bac45808174bd4173407d54cb600e",
  "packages/protocol/src": "47e770e76dafd16c9c90fdf7ab83d059a680c61a8c79999407535aa9df779d9f",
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
