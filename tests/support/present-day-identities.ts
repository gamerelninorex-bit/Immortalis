// PRESENT-DAY (PR #94 head) identities of the source files and directory trees that PR #94 changed AFTER the older conformance suites were
// written and that those suites used to pin. THE ONLY PLACE that may state them. They are NOT main pins, NOT base pins and NOT slice-head pins
// of any older slice: the older suites record the originals as history (tests/support/historical-pin-inventory.ts) and never compare these
// files with the working tree. A later change to any of them updates THIS table only. Generated from the census; verified by
// tests/conformance/historical-pin-provenance-conformance.test.ts, which also fails if an older suite or document repeats any value below.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";

export const PRESENT_DAY_CODE_IDENTITIES: Readonly<Record<string, string>> = {
  "packages/contracts/src/index.ts":
    "26357b48ff62b9301b28e22c295c19e0ef313062c69631b3653fba61f61eaa15",
  "packages/contracts/src/referee.ts":
    "5b441d651fae83f0c19a4d1092ff7a04ee39863ae4ff5ccb3a1550dbc7641de3",
  "packages/engine/src/epistemic/observation.ts":
    "11fccd5aac7da3fb0e09ec0794bb47d26e0f287371ceebcae79af90b20c939ca",
  "packages/engine/src/index.ts":
    "5650b18d6a8985cd6eff46244ab4a33bdd037887d0d97a44bb3d1ef0585ad6db",
  "packages/engine/src/owners/admission.ts":
    "6398ffd9b9674dc1fd0be16925fe0d58ea6e834ee5feb9021464237b7ee3147c",
  "packages/engine/src/referee/adapter.ts":
    "3ebc0640f6cad202b506ecdc52382dc3c210dcb559ffa97f369ef71c6419b6a0",
  "packages/engine/src/referee/admission.ts":
    "90d81846126b715e860550709fa6aa9a2be710069f660e94ff95614452c5c5fa",
  "packages/engine/src/referee/derive.ts":
    "682f59d0c34d912551c2987784415a806a6465de8af9af4717a7f059438c2cc4",
  "packages/engine/src/referee/integrity.ts":
    "b38bdf168da9865c18ecde6de8e55fb2a72af85b523620dd0ea4048fad8ed9f3",
  "packages/engine/src/world/canonical-campaign.ts":
    "e2f24ea789840b02fec357de84e6e5cb73f870dd322d5006b2b547497fe22b0f",
  "packages/engine/src/world/fallback-custody.ts":
    "89a02e4ef44529557c7eb5564e5a3b29b33eb2b11f1aaac1149151c9ef8cf49f",
  "packages/engine/src/world/integrity.ts":
    "cc11fb78fefbcbfd520ee43a7e39aa6a9cb47b1d5600c3771d3a20d43cbe788d",
  "packages/operator/src/cli.ts":
    "874d6e1de01464fdaf1e3396b4bbdbff6db8f1751c489781fe799c036a2e2f04",
  "packages/operator/src/confirmation.ts":
    "86835a92ff9fc677681e4f6b3dc6c2fc63abf3ad08e9056ac1f7d90363ed916a",
  "packages/operator/src/index.ts":
    "617daf3ad87a6d39f11758bfcb13a678cab24a6dcfaba69dae372a4bb9296725",
  "packages/operator/src/observation.ts":
    "57f526733f7b34d0081b421a194a2828df3b60dd2f4244b22d128b118b0cef01",
  "packages/operator/src/original-pc.ts":
    "da7ae2c0e081acfe9b7953c5f07933fc396512ae882e0cb48eb4f0023370fe89",
  "packages/operator/src/referee-exchange.ts":
    "abcd3eeff063cb1f73030f33a797b56a80a744065169de699f6670aa79955716",
  "packages/operator/src/referee-mcp.ts":
    "cf85741e97e076df8449c87673e89e98ce28fccf02eb4938063537b7e3fcdb5b",
  "packages/operator/src/referee-session.ts":
    "9bcaac5ba355405becb2563f3257f68a7e8b0c50525d6ed3107cd720b1ca973b",
  "packages/protocol/src/current-observation-glance.ts":
    "3cf1c9fa43f111af1f29d35ca60baaebfd585069e95ee9b04258968d4d12f6e8",
  // directory trees (sorted `path\0sha256(bytes)\n`, the algorithm auditory-premises-conformance uses)
  "packages/engine/src/epistemic":
    "cc307551593a63952c4d4304d4cd460efe131bb10f3631da9ad250be1ebdfbd7",
  "packages/engine/src/referee": "f3437f65448d5841a60b1e64c54870c13f6be07c72fe097e80de0317c798ed16",
  "packages/operator/src": "f4abb883bc06a422f66d4dd5edcf71b983fcdf6f4e305bb57f11b9ad9807f214",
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
