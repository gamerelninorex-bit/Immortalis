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
    "374a3341ad0be8d1e883be3c972f5dcd176d46da47d3f475de23961bf06053a2",
  "packages/engine/src/epistemic/observation.ts":
    "11fccd5aac7da3fb0e09ec0794bb47d26e0f287371ceebcae79af90b20c939ca",
  "packages/engine/src/index.ts":
    "5650b18d6a8985cd6eff46244ab4a33bdd037887d0d97a44bb3d1ef0585ad6db",
  "packages/engine/src/owners/admission.ts":
    "6d42a9d326bde7e7c37c1d35c1ba2392fae416ec98196d5642711ab41f61b755",
  "packages/engine/src/referee/adapter.ts":
    "aa99209f858c90c59fc65a3ddbef19ff03d884d5bd311944b8f3ffb096b50343",
  "packages/engine/src/referee/admission.ts":
    "dad1e7a8fa8fc37f69524f88709df5e96d9175277d24ebb2d2c82e30ff1fa410",
  "packages/engine/src/referee/derive.ts":
    "aef17e4c2e8faf49d8bbfb043d67f39260dbee7a560ec3a1315dde45a52de9e8",
  "packages/engine/src/referee/integrity.ts":
    "b38bdf168da9865c18ecde6de8e55fb2a72af85b523620dd0ea4048fad8ed9f3",
  "packages/engine/src/world/canonical-campaign.ts":
    "f95d40a5ccb85519539e194f5ddf044dfc7089932938ce1d398572b075a64ca5",
  "packages/engine/src/world/fallback-custody.ts":
    "89a02e4ef44529557c7eb5564e5a3b29b33eb2b11f1aaac1149151c9ef8cf49f",
  "packages/engine/src/world/integrity.ts":
    "cc11fb78fefbcbfd520ee43a7e39aa6a9cb47b1d5600c3771d3a20d43cbe788d",
  "packages/operator/src/cli.ts":
    "0411e89f688d1aa90faf602405c74c72765e2e5e5c6482aae6897a6d288be15c",
  "packages/operator/src/confirmation.ts":
    "57104922f001bda1b26ed46a64937ac9ff4596d2397db71228b8ee57c3a26544",
  "packages/operator/src/index.ts":
    "617daf3ad87a6d39f11758bfcb13a678cab24a6dcfaba69dae372a4bb9296725",
  "packages/operator/src/observation.ts":
    "9ffe9c471f63442666ab8f0e4e7636bcee21f0f070b6409eb105e923c8db4991",
  "packages/operator/src/original-pc.ts":
    "da7ae2c0e081acfe9b7953c5f07933fc396512ae882e0cb48eb4f0023370fe89",
  "packages/operator/src/referee-exchange.ts":
    "321dd4423c8a5c44a6e66ab6245ae81e855ffc3dda5d90692a1ec44e2f5c4c43",
  "packages/operator/src/referee-mcp.ts":
    "908caff31ba88393cd8cad6d8ce592b05c1edbbb3906d4b4dfe72a1f95be1856",
  "packages/operator/src/referee-session.ts":
    "904f41ece5f2eb875eeda33515d01c558f4e295d4bd7749e77b5415bacf17c8d",
  "packages/protocol/src/current-observation-glance.ts":
    "cc56d68a3eb18bc1e9b753b41c98ddea1ab7a221784ef58b9409606c0acc06cb",
  // directory trees (sorted `path\0sha256(bytes)\n`, the algorithm auditory-premises-conformance uses)
  "packages/engine/src/epistemic":
    "12e6ae3b3d329f8efe99e032c6d1d6148825490e9a63e70b9f10e504918842a6",
  "packages/engine/src/referee": "1421e580767ea3db2d222cd0d71b6a6220f652233792c0f1ffd3f80778566ad6",
  "packages/operator/src": "800b17cd10c3ca79c11aaee8faa132dbb70a31fe2b2f41ee4ac68f52af1ae43d",
  "packages/protocol/src": "d95783e39a83cf32370084e03e547de272b473284de7e45abb58f93799ee694e",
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
