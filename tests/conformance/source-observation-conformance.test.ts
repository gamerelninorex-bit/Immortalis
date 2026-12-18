import { predecessorHash } from "../support/act-1a1-predecessor.ts";
import { B3_SHARED_DELTAS, gitB3BaseFile } from "../support/b3-scoped-deltas.ts";
// Referee restart repair composition: trusted wait cancellation only; exchange wire formats, authentication and all owner/spec pins remain unchanged.
// Zero-confirmation request-evidence composition: interface digests only; owner/spec pins remain unchanged.
// PR91 BLUE HOLD composition: readable review adaptation and exact private binding recovery; frozen owners/source locks unchanged.
// Composed implementation pin update: BLUE two-review brief 40620af901e0812d8b30fbaaa33f4bf3. Frozen sources/owners unchanged.
// BLUE v5.2-A1 conformance — SOURCE-QUALIFIED original-PC observation (bounded brief 2026-10-22, native pin 2026-10-21T16:38:01.462Z; exact
// base 78644258939d70fca2c94b110eeb1710b3543e7a). The slice adds a trusted-side source selector, a sixth, optional cited premise of the
// existing direct-perception question and one more sentinel-backed read of the Glance gateway. It moves no spec-lock pin, runtime-contract
// snapshot, acceptance-register row, status or open gate (OB-030 / F-028 stay Blocked; PF-6 stays unactivated), adds no owner, facet, fact
// kind, key space, schema, permission or dependency, edits none of the Epistemic admission/integrity/formation, projection, presentation,
// confirmation, referee transport or World-State modules it stands beside, and claims no genuine AI-host semantic evidence. Implementation
// pins change openly; frozen design, source lock, acceptance status and gates do not.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OWNER_WORLD_STATE, worldSourceConditionKey } from "@immortalis/contracts";
import { resolveKey } from "@immortalis/engine";
import { lock } from "../support/f027.ts";

const sha = predecessorHash;
const verifyPinnedSource = (file: string, original: string) => {
  const successor = B3_SHARED_DELTAS[file];
  if (successor) {
    expect(createHash("sha256").update(gitB3BaseFile(file)).digest("hex"), file).toBe(original);
  }
  expect(sha(file), file).toBe(successor?.head ?? original);
};

/** Byte-identical to the base 7864425: the slice consumes or stands beside every one of these, and edits none. */
// Not listed here, on purpose: every source file PR #94 changed after this suite's base (spec/f027/spec-lock.json, packages/engine/src/owners/registry.ts
// and the other files named in tests/support/historical-pin-inventory.ts). "Byte-identical to the base" is no longer true of them, so the base's
// values are kept there as history (with their commit) and today's only in tests/support/present-day-identities.ts, never in this map.
const UNCHANGED: Readonly<Record<string, string>> = {
  "spec/f027/runtime-contract.md":
    "663f61f7da7e95bda4a2fa9191f9e001f45e7fabd48b8ff3d5fa8f6bef48fdec",
  "spec/f027/README.md": "aed7da7bd7b40002125849b2cbff39b73bd85f2a4c0664cc0f08eb558e7a15cb",
  "spec/f027/acceptance-register.yaml":
    "932405d3c1e9009bffe964002f54bf584d59665ffb45fcefb87902d719243e51",
  "spec/f027/open-gates.yaml": "cbfd4f8ced95951e967156e9f12b035e49d406aad1e274946f18ffd37af3f503",
  "package.json": "b2acccd475eb15d803c5bdb96d77d5566fe1280cdde3ed22c59ad2383c0b0268",
  "pnpm-lock.yaml": "cdc03a8da34594c1b8d9ced92a35975dcbb27a274456183014dc5a7ab8aec08a",
  "packages/contracts/package.json":
    "97fc8d2c066caa2d176bf2d39d4a86d4a4a84fa83308e40168646515e8707cee",
  "packages/engine/package.json":
    "36dd3befb2a4ee36ffa14b42dc8a00e3ac51497bf9baed2d9331e66a1add1f02",
  // ROADBED GM freight bridge: this file is a recorded scoped delta of the GM-freight slice (its base is recorded in tests/support/gm-freight-removed-pins.ts and its head in tests/support/gm-freight-scoped-deltas.ts); it is no longer asserted byte-identical to main here.
  "packages/protocol/package.json":
    "f920e90c2898236e2aee2e6ba152d28eaa14a927c16681251618b1b3a71db918",
  "packages/testkit/package.json":
    "9ae35b68a741efea5b5b55b46754122035628dea4a5c2235f796747560dc81e4",
  "packages/contracts/src/epistemic-access.ts":
    "a7f2d4bf7ae5abedfd34a3f73f45b67ebab3521c7ff60d6a93feeb823cad865c",
  "packages/contracts/src/protocol-current-glance.ts":
    "c51e39c962137b912e05ce24a6590038afead2b32a891e145a43ece1b909ccba",
  "packages/protocol/src/index.ts":
    "d5ab99e3dc2aea16ad113dc1d30cdee5fe7138b50bcb7ab5072a5a51f7051b75",
  "packages/protocol/src/causal-event-signal.ts":
    "6b2d56f4953b1c7c0fa073b01b5743f81e8a540f719d9fe110f2740ebdcce3fb",
  "packages/protocol/src/event-signal.ts":
    "9b1713f26f43b1eb58725ce5e88ea3499a52c5ede08d8838de7d1367d9f5031d",
  "packages/engine/src/projection/event-signal.ts":
    "5fa2712c00ce8ea7df4720d26e1250ff484f6a3475ef156fe3527c514f9a7e47",
  "packages/engine/src/presentation/event-signal.ts":
    "314b6e38bcb0aee7467a3ebb284e55da45ac8f74fcbe82b1157ccd2923970345",
  "packages/engine/src/epistemic/adapter.ts":
    "91dadeae31967c1363bd010a1459943b2036685305bed7b343c302ce787634ab",
  "packages/engine/src/epistemic/admission.ts":
    "0172458a289e4014b15a1ae3179bd0b5d1cc8985af6acb984cf4818d130ec0d1",
  "packages/engine/src/epistemic/integrity.ts":
    "577777d9fcee52b3b89fb26398ed8c32426b7e769a3ed5a6a13adb507287d7a7",
  "packages/engine/src/epistemic/direct-observation.ts":
    "a0ca78beee98677b855fa863c449bf88a371b997713e68ce59807dbce8801033",
  "packages/engine/src/epistemic/declaration.ts":
    "754866e721064059052d4f37a170a7339d1a81eb29b9dd0ee9b9fa8f812b7257",
  "packages/engine/src/epistemic/provider.ts":
    "bfe7857aad391ec1374210ebf81bbb76dfb062ae7a5e27958b3adfcd4891dc5e",
  "packages/engine/src/epistemic/derive.ts":
    "28fa26e19e7ddb4f3961db2ff093c79f9d284a5acb960042292c5b4127687659",
  "packages/engine/src/world/source-condition.ts":
    "ee3a28dd7b1f5d3efb0928e920e60118e3d069fe407d4da4689d35b6a016adf8",
  "packages/engine/src/source-drawdown/derive.ts":
    "e39c94647d6842e58b01b140d047d5b2280e3079300130ad3ed26aac82f503de",
  // A26 scopes the later source-drawdown admission change and retains its prior digest in tests/support/a26-scoped-deltas.ts.
  "packages/operator/src/original-pc-keep.ts":
    "0c8614f5245770f6b65b4989c520eca3b710ce598146194605832173e572e30c",
  "packages/operator/src/original-pc-locus.ts":
    "4a2de8295fb928a366e8a4d90b5cf7131360de88c17bbc00c24b7cf5729a1ffd",
  "packages/operator/src/locality.ts":
    "21017648d2b7eab1972b29384c27c4a65534352f03d5eaae218dbd52264fc057",
  "packages/operator/src/session.ts":
    "256cc35dde918316c5bbeaf885d266148988ec79c37c57adb6e3ed737936e990",
  "packages/operator/src/terminal.ts":
    "1e2486167cc16a30ae52a15b8059d73e44f4d68dbd7f51b79ee936ca73a2708e",
  "packages/operator/src/ooc.ts":
    "082877d345b80e61f7e8f962e26b25a971377acf5859cabd1078d78dbbbd348e",
  // packages/operator/src/player-view.ts is deliberately not pinned here: the play-context slice (BLUE A7 brief, native pin 2026-11-08T13:31:35.036Z)
  // extracted its proof and gateway tail into one shared internal path and added one on-open entry. Its authentication, proof and fixed
  // gateway control flow are pinned structurally by tests/security/player-view-mcp-security.test.ts, which still holds.
  "packages/operator/src/player-view-exchange.ts":
    "b185396a7858b9ab3133bf6e173ae76c7084ffcda335e8dc6cd3e0f22972a04e",
  "packages/operator/src/player-view-mcp.ts":
    "3925495aa279995dc2fc2d41d9040089ab01dcce17eabb5521d75cca8eace6b4",
  "packages/operator/src/observe-request.ts":
    "ff97b8f7cc4b4441af72d676b055146881270931c860ae7f9b87d326e5789880",
  "packages/operator/src/observe-request-answer.ts":
    "f8a337c2321371da6a294dbbdd259a2f9a6234f19eff38471d9d88049c4bc430",
  "packages/operator/src/observe-request-mcp.ts":
    "e9eb04b34eb9a15f18d85bdd96c54151b3599e917be20a901edba741f08ad666",
  // RP-1 Stage 2 pins observe-request-exchange.ts against the pre-repair source in rp1-stage2-deltas.ts.
  // Previous source SHA-256 e92b96cd575b4e6f63dff8c1a0d4888a207a0b01a14e131b123eecafe8d5bb54.
};

/** The ten existing source files the slice modified: exactly the scoped deltas, pinned at the slice head. */
// Every file listed in this set was changed by PR #94 AFTER this suite's slice head. The value recorded for it below is the ORIGINAL one main
// (8fda533) carried, kept as history (tests/support/historical-pin-inventory.ts records it with its commit and, where this suite names one,
// the value at that commit); it is NOT compared with the working tree and is NOT a slice-head claim. Present-day identities live only in
// tests/support/present-day-identities.ts.
const CHANGED_AFTER_THE_SLICE_HEAD = new Set([
  "packages/contracts/src/referee.ts",
  "packages/engine/src/epistemic/observation.ts",
  "packages/engine/src/referee/adapter.ts",
  "packages/engine/src/referee/derive.ts",
  "packages/operator/src/cli.ts",
  "packages/operator/src/observation.ts",
  "packages/operator/src/referee-exchange.ts",
  "packages/operator/src/referee-session.ts",
  "packages/protocol/src/current-observation-glance.ts",
]);
const MODIFIED: Readonly<Record<string, string>> = {
  "packages/contracts/src/referee.ts":
    "08178c84f7430bd12ccd9d290ab8b8d0774c876978bba604dce1ab0b9bbb6307",
  "packages/contracts/src/source-drawdown.ts":
    "4d78433ce72ca9833cffd944cbfd1ff026bf9ed15f7e448b3b1880551593245d",
  "packages/engine/src/epistemic/observation.ts":
    "3bb16b6274b30504e8a46c909d35a578fd4de26ef5e3cefc35a8971679e615b9",
  "packages/engine/src/referee/adapter.ts":
    "8fbbfc6a6fb5045395eb5f0333fc41464260031e7e1ec93b4ad57fca7d872340",
  // adjusted openly for N-1 (RED, #72): derive.ts gains `deliveryWithheld` (the completed-collection variant's withheld set) and
  // comment-only authority-label corrections; see tests/integration/collection-observation-withheld.test.ts
  "packages/engine/src/referee/derive.ts":
    "7dc6a0fcea270484087444f940e688d1206864b9789b75617f8125e34e0126e4",
  "packages/operator/src/cli.ts":
    "4193210a7fc685122d68d3299052f302011b2c481ba4d1f41d98678a4de00bbf",
  "packages/operator/src/observation.ts":
    "08e45a9c8ca22178d0a1cb07b1888a7a5b3c51c4927d6671005395c7b7f6e5e7",
  "packages/operator/src/referee-exchange.ts":
    "608150ab6febbb9266773a050fe69b96afb3787ee34c7acccf1867a493779106",
  "packages/operator/src/referee-session.ts":
    "dd35e343618713523f2403196b03f5d0b525acf47a49abc0047c6253691e2a79",
  "packages/protocol/src/current-observation-glance.ts":
    "60eb9c27908c2c214ba579b1f36af452cb8a168bcb348c4183c43799f7b0fe75",
};

const TESTS = [
  "tests/unit/referee-source-observation-derive.test.ts",
  "tests/contract/source-observation-schemas.test.ts",
  "tests/integration/source-observation-foundation.test.ts",
  "tests/integration/source-observation-enforcement.test.ts",
  "tests/integration/source-observation-recovery.test.ts",
  "tests/security/source-observation-security.test.ts",
  "tests/security/source-observation-glance-control-flow.test.ts",
  "tests/conformance/source-observation-conformance.test.ts",
];
const DOC = "docs/source-qualified-observation-foundation.md";

describe("the frozen specification, the owners and the surfaces the slice stands beside are untouched", () => {
  it("the runtime-contract snapshot, register and gates (not the F-027 lock or the owner registry, which F-027 v0.8 changed on purpose), the Epistemic route, the projection, the presentation, the confirmation, the referee transport and the World-State owners are byte-identical to the base (except the source files PR #94 changed after this base, recorded as history in tests/support/historical-pin-inventory.ts and not compared with the working tree)", () => {
    for (const [file, hash] of Object.entries(UNCHANGED)) verifyPinnedSource(file, hash);
  });

  it("the frozen pins are the brief's", () => {
    const pin = (id: string) => lock.frozen_sources.find((s) => s.id === id)!.native_pin;
    expect(pin("F-014D")).toBe("2026-09-24T16:25:17.059Z");
    expect(pin("I-002")).toBe("2026-09-25T00:15:54.536Z");
    expect(pin("F-014B")).toBe("2026-09-25T23:42:29.547Z");
    expect(pin("I-001")).toBe("2026-09-25T00:17:49.551Z");
    expect(pin("NPK")).toBe("2026-09-25T00:18:32.532Z");
  });

  it("the existing source files the slice modified are exactly these, and each is pinned at the slice head (files PR #94 changed later keep their original value as history and are not compared with the working tree)", () => {
    for (const [file, hash] of Object.entries(MODIFIED))
      if (!CHANGED_AFTER_THE_SLICE_HEAD.has(file)) verifyPinnedSource(file, hash);
    expect(Object.keys(MODIFIED)).toHaveLength(10);
  });

  it("no owner, facet, fact kind or key space was added: a Source Condition is still World-State's own `world_source_condition` fact at its own key", () => {
    const kind = resolveKey(worldSourceConditionKey("w1", "src-1"))?.kind;
    expect(kind?.id).toBe("world_source_condition");
    expect(kind?.owner).toBe(OWNER_WORLD_STATE);
    expect(kind?.facet).toBe("world_source_condition");
    // a delivery and a profile are other kinds of fact, never mistaken for the source
    expect(resolveKey("world/w1/source-delivery/x")?.kind.id).toBe("world_source_delivery");
    expect(resolveKey("world/w1/profile")?.kind.id).not.toBe("world_source_condition");
  });

  it("no package gained a module, and no dependency changed (the package manifests and the lockfile are in the pinned set)", () => {
    // the slice's additions are tests, test support and one document: no `packages/*/src` file is new to any package
    const operator = readdirSync("packages/operator/src").filter(
      (f) => /source/.test(f) && f !== "additional-source.ts",
    );
    expect(operator).toEqual([]);
    for (const dir of ["engine", "contracts", "protocol", "testkit"])
      expect(
        readdirSync(`packages/${dir}/src`, { recursive: true })
          .map(String)
          .filter((f) => /source-observation|source-qualified/.test(f)),
        dir,
      ).toEqual([]);
  });
});

describe("the slice is what it says: operator-side, trusted-input, mechanism only, with its evidence honestly labelled", () => {
  const read = (f: string) => readFileSync(f, "utf8");
  const NEW_FILES = [...TESTS, "tests/support/source-observation.ts"];

  it("every file the document names exists", () => {
    for (const f of [...NEW_FILES, DOC]) expect(existsSync(f), f).toBe(true);
    const doc = read(DOC);
    for (const f of TESTS.slice(0, -1)) expect(doc, f).toContain(f.replace(/^tests\/[a-z]+\//, ""));
  });

  it("the document claims no acceptance, no genuine-AI evidence, no gate or register movement, and names its brief, base and pins", () => {
    const doc = read(DOC);
    for (const phrase of [
      "No PASS acceptance is claimed here",
      "Evidence level 2",
      "NOT produced and NOT claimed",
      "scripted",
      "plumbing-only",
      "None used a genuine AI host",
      "No spec-lock pin, acceptance-register row, status or open gate moved",
      "40020af901e081279a61d16635561654",
      "2026-10-21T16:38:01.462Z",
      "78644258939d70fca2c94b110eeb1710b3543e7a",
      "2df29edfd08b1fb986666c94153f9432cf227324",
      "#72",
      "#73",
      "Mechanical conformance-pin adjustments",
    ])
      expect(doc, phrase).toContain(phrase);
    expect(doc).not.toMatch(/\bPASS\b(?! acceptance is claimed)/);
  });

  it("the scripted host says what it is, and no test or support file reaches a model, a provider, a network or a credential", () => {
    const support = read("tests/support/source-observation.ts");
    expect(support).toMatch(/PLUMBING ONLY/);
    expect(support).toMatch(/genuine AI-host semantic evidence and is NOT claimed/);
    for (const f of NEW_FILES.filter((f) => f !== TESTS[TESTS.length - 1]))
      expect(read(f), f).not.toMatch(
        /@anthropic-ai|api\.anthropic|openai|\bfetch\(|https?:\/\/|ANTHROPIC_API_KEY|process\.env\./i,
      );
  });

  it("the source selector is operator-side only: `--source` belongs to `observe-surroundings`, and no other command or surface accepts it", () => {
    const cli = read("packages/operator/src/cli.ts");
    expect(cli).toMatch(/"observe-surroundings": \["referee-wait", "source", "attention"\]/);
    expect(cli.match(/\bsource\b: \{ type: "string" \}/g)).toHaveLength(1);
    for (const cmd of ["relocate", "advance", "author-character", "establish-character-locus"])
      expect(cli).not.toMatch(new RegExp(`"${cmd}": \\[[^\\]]*"source"`));
  });

  it("the predecessor glance read-count pins moved with the one added slot and nothing else: twelve identity getFacts and one group read after the bounded collection qualification repair, plus the one fixed GM-scene citation slot (thirteen), and (ACT-2 D1) exactly five fixed locus reads added after them (eighteen)", () => {
    const body = read("packages/protocol/src/current-observation-glance.ts");
    const fn = body.slice(body.indexOf("export function readCurrentObservationGlance"));
    expect(fn.match(/view\.getFact\(/g)).toHaveLength(18);
    expect(fn.match(/view\.committedGroup\(/g)).toHaveLength(1);
    expect(fn).toMatch(/premiseKey\(5\)/);
    expect(fn.match(/\breturn\b/g)).toHaveLength(2);
  });
});
