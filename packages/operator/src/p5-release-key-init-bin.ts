import { initializeP5ReleaseKey } from "./p5-release-key-initializer.ts";

/**
 * MANUAL OPERATOR COMMAND — never started by the engine, MCP, chat or any default host execution, and registered in no package.json.
 *
 *   node --disable-warning=ExperimentalWarning --experimental-strip-types \
 *     packages/operator/src/p5-release-key-init-bin.ts --confirm-manual-operator-invocation <existing-0700-directory>
 *
 * Prints PUBLIC material only (canonical DER SPKI base64, key id, attestation inputs) on standard output. The private key stays in the
 * operator's directory and is never printed. See p5-release-key-initializer.ts for everything this does and does not do.
 */
const [flag, directory, ...extra] = process.argv.slice(2);
if (flag !== "--confirm-manual-operator-invocation" || !directory || extra.length > 0) {
  process.stderr.write(
    "usage: p5-release-key-init-bin.ts --confirm-manual-operator-invocation <existing-0700-directory>\n",
  );
  process.exitCode = 2;
} else {
  const result = await initializeP5ReleaseKey({ directory });
  if (result.ok) {
    process.stdout.write(`${JSON.stringify(result.public, null, 2)}\n`);
  } else {
    process.stderr.write(`${result.code}: ${result.detail}\n`);
    process.exitCode = 1;
  }
}
