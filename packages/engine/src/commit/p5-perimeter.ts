import {
  popPcRepresentationKey,
  popWorkforceScopeKey,
  type CommitGroup,
} from "@immortalis/contracts";
import { canonicalEqual, sha256Canonical } from "../hash.ts";
import { isP5Q13OriginalPopulationRule } from "../owners/p5-q13-rule.ts";
import { reject, type Rejection } from "../owners/rejection.ts";
import type { AdmissionHistory, CampaignState } from "./campaign-core.ts";

/**
 * P5 Package A — the mandatory campaign-binding perimeter of the original Q13 Population publications, and the ONE trust root of who may
 * be bound to it.
 *
 * Why it lives in the commit core's own validation, not in the optional admission: the core calls it for a live commit AND for every
 * replayed entry, at the actual prestate, BEFORE the owner registry, the admission and any extension early return, so an absent
 * admission, an extension-wrapped one, a malformed owner or a mixed group cannot step round it. Nothing a group supplies activates it:
 *  - whether a campaign is P5-bound is read from the core's own immutable campaign identity (`state.campaign_id`), never from a group;
 *  - the verifier a bound campaign needs is carried by the trusted composition (a module-private marker), never by a group or a flag.
 *
 * Who may be bound (the trust root, all in this module so that nothing outside it can mint trust):
 *  - an ADOPTED campaign (`p5-opening:` identity) is bound only through the frozen `P5_ADOPTION_TABLE` (exported to be read, never to be
 *    extended: the array is frozen and no function here takes another table). No function here,
 *    and none anywhere, takes a row, a table or a binding from a caller and returns an adopted trust: the binding of an adopted campaign
 *    is derived from the table's own row by the campaign id alone, and the table is EMPTY in this build, so every adopted identity is
 *    refused by the perimeter itself;
 *  - a FIXTURE campaign (`fixture:p5-q13:` identity) is bound only through a verified, labelled, noncanonical fixture envelope; it can
 *    never name an adopted identity and an adopted identity can never carry a fixture envelope;
 *  - a verifier exists only if `issueP5Q13Verifier` issued it (a module-private registry), and a marker can be attached only for an issued
 *    verifier, so a hand-built verifier, a copied marker or a verifier issued for another identity attaches nowhere;
 *  - issuance takes ONE input, the binding: the verifier's identity, origin, digest and both protected slots are DERIVED here, its binding
 *    is a private deep-frozen snapshot rebuilt from the six known fields only (any other own property, a judge, a slot, an origin, an id
 *    or a symbol, refuses issuance), and its behaviour is the ONE real judge, which the perimeter itself calls. That judge is installed once
 *    by its own module (`installP5Q13OriginalJudge`: write-once; a second installation of anything throws AND poisons the perimeter, so every
 *    P5 original publication is then refused, even for a verifier issued earlier; nothing is issued before it is installed; no verifier or
 *    binding carries or names a judge), because importing it here would be a runtime import cycle through the owner registry, the S3
 *    kernel and the commit core. It is a trusted-install dependency, not an authenticated judge: the exact residual window is stated
 *    at the installer, and a static test pins the dependency facts and who may name the installer.
 *
 * Fail closed, never a generic fallback:
 *  - a P5-BOUND campaign whose admission carries no verifier for THIS campaign refuses every group;
 *  - an ADOPTED identity with no row in the table refuses every group (the empty table denies every production case);
 *  - a group citing the P5 rule outside a bound campaign with its verifier refuses, so the citation can never be borrowed;
 *  - inside a bound campaign the two protected slots are written only by the P5 pair and only by the exact original derivation,
 *    so a foreign rule (CPAA, OPTION_A_V9, anything) on either slot is refused from genesis.
 * Every other group of every other campaign returns null here at once: non-P5 histories and semantics are unchanged.
 */

/** the immutable campaign-identity forms of a P5-bound campaign: the adopted opening, and the disposable testkit fixture */
export const P5_ADOPTED_CAMPAIGN_PREFIX = "p5-opening:";
export const P5_FIXTURE_CAMPAIGN_PREFIX = "fixture:p5-q13:";

export const isP5BoundCampaignId = (campaignId: string): boolean =>
  campaignId.startsWith(P5_ADOPTED_CAMPAIGN_PREFIX) ||
  campaignId.startsWith(P5_FIXTURE_CAMPAIGN_PREFIX);

// ---------------------------------------------------------------------------------------------
// The binding, and the verified fixture envelope.
// ---------------------------------------------------------------------------------------------

/** the stamp of a noncanonical fixture envelope: never an authentication of anything, only a label that cannot be mistaken for evidence */
export const P5_Q13_FIXTURE_ENVELOPE_KIND = "P5_Q13_FIXTURE_NONCANONICAL_ENVELOPE_V1";

/**
 * The verified FIXTURE-ONLY envelope of the original inputs. It states, for a labelled disposable campaign only, that the exact
 * original input below is the one the fixture composition is bound to and that the only phase evidence is the CONDITIONAL vacancy of the
 * later-phase keys at the cut. It is neither authenticated, original nor qualifying: it can never be attached to an adopted identity.
 */
export interface P5Q13FixtureEnvelope {
  readonly kind: typeof P5_Q13_FIXTURE_ENVELOPE_KIND;
  readonly campaign_id: string;
  /** SHA-256 of the canonical original input the envelope covers (verified at issuance) */
  readonly input_sha256: string;
  readonly phase_evidence: "FIXTURE_CONDITIONAL_LATER_PHASE_KEYS_VACANT";
  readonly qualifies: false;
}

/**
 * The premises and declaration a binding fixes, in the commit core's own vocabulary (the accounting kernel is never named in this directory:
 * these are structurally the kernel's `premises` and `declaration` arguments, and the producer hands them to it unchanged).
 */
export interface P5BoundPremises {
  readonly locality: { readonly world_id: string; readonly locus_id: string };
  readonly pc_id: string;
  /** the one required Population ledger slot, `population/<ledger_id>/ledger` */
  readonly required_ledger_key: string;
  /** the exact unit identities the required ledger must hold: non-empty, sorted, unique, and never the PC's */
  readonly bounded_unit_ids: readonly string[];
}
export interface P5BoundDeclaration {
  readonly statement: string;
}

/** What a P5-bound campaign binds for the original Q13 publications. Immutable; never taken from a group. */
export interface P5Q13Binding {
  readonly campaign_id: string;
  /** SHA-256 of the adopted profile's raw bytes: identity input only */
  readonly profile_sha256: string;
  readonly premises: P5BoundPremises;
  readonly declaration: P5BoundDeclaration;
  /**
   * The keys of every LATER phase (release, acceptance, possession, occupancy, the production start) that the original opening cut
   * requires to be still vacant. Pinned (as version 0) in every original group, so a phase that advanced is a stale read.
   */
  readonly later_phase_keys: readonly string[];
  /** present ONLY on a fixture binding; verified at issuance; an adopted binding never carries one */
  readonly fixture_envelope?: P5Q13FixtureEnvelope;
}

/** the canonical original input a binding fixes: exactly what an envelope's digest covers */
export const p5Q13InputDigest = (binding: P5Q13Binding): string =>
  sha256Canonical({
    campaign_id: binding.campaign_id,
    profile_sha256: binding.profile_sha256,
    premises: binding.premises,
    statement: binding.declaration.statement,
    later_phase_keys: binding.later_phase_keys,
  });

/** the labelled envelope of a FIXTURE binding (refused at issuance for any other identity) */
export const p5Q13FixtureEnvelopeFor = (
  binding: Omit<P5Q13Binding, "fixture_envelope">,
): P5Q13FixtureEnvelope => ({
  kind: P5_Q13_FIXTURE_ENVELOPE_KIND,
  campaign_id: binding.campaign_id,
  input_sha256: p5Q13InputDigest(binding),
  phase_evidence: "FIXTURE_CONDITIONAL_LATER_PHASE_KEYS_VACANT",
  qualifies: false,
});

// ---------------------------------------------------------------------------------------------
// Adoption: the EMPTY, module-private table and the binding a row (alone) fixes.
// ---------------------------------------------------------------------------------------------

/**
 * One adopted P5 profile: the exact id and raw digest of the adopted bytes, the author and source of the adoption, the pinned signer
 * key and the Q13 bindings. A row exists only by a separate adoption act that is NOT part of Package A.
 */
export interface P5AdoptionRow {
  readonly profile_id: string;
  readonly raw_sha256: string;
  readonly author: string;
  readonly source: string;
  /** the lowercase SHA-256 of the adopted signer's SPKI DER */
  readonly signer_key_id: string;
  readonly pc_id: string;
  readonly locality: { readonly world_id: string; readonly locus_id: string };
  readonly ledger_slot: string;
  readonly bounded_unit_ids: readonly string[];
  readonly declaration_statement: string;
  readonly later_phase_keys: readonly string[];
}

/** EMPTY. A profile is adopted only by an explicit, separately authorized act that adds a row here; this build adds none. */
export const P5_ADOPTION_TABLE: readonly P5AdoptionRow[] = Object.freeze([]);

/** the campaign identity an adopted row fixes: never a `fixture:` identity, and yielded only by a row */
export const p5AdoptedCampaignId = (row: P5AdoptionRow): string =>
  `${P5_ADOPTED_CAMPAIGN_PREFIX}${row.profile_id}:${row.raw_sha256}`;

/** the row of an adopted campaign identity, or undefined: with an empty table there is none, for any identity. No table is ever a parameter. */
export function p5AdoptionForCampaign(campaignId: string): P5AdoptionRow | undefined {
  return P5_ADOPTION_TABLE.find((row) => p5AdoptedCampaignId(row) === campaignId);
}

const bindingOfRow = (row: P5AdoptionRow): P5Q13Binding => ({
  campaign_id: p5AdoptedCampaignId(row),
  profile_sha256: row.raw_sha256,
  premises: {
    locality: row.locality,
    pc_id: row.pc_id,
    required_ledger_key: row.ledger_slot,
    bounded_unit_ids: row.bounded_unit_ids,
  },
  declaration: { statement: row.declaration_statement },
  later_phase_keys: row.later_phase_keys,
});

/**
 * The binding of an ADOPTED campaign, derived from the table's own row by the identity alone; undefined when no row names it (always,
 * while the table is empty). The input is a string, which carries no trust: there is no row, table or binding parameter anywhere.
 */
export function p5AdoptedBindingFor(campaignId: string): P5Q13Binding | undefined {
  const row = p5AdoptionForCampaign(campaignId);
  return row ? bindingOfRow(row) : undefined;
}

// ---------------------------------------------------------------------------------------------
// Verifiers: issued only here, attached only when issued.
// ---------------------------------------------------------------------------------------------

export type P5PerimeterReason =
  | "P5_CAMPAIGN_VERIFIER_MISSING"
  | "P5_CAMPAIGN_NOT_ADOPTED"
  | "P5_RULE_OUTSIDE_QUALIFYING_CAMPAIGN"
  | "P5_RULE_OUTSIDE_PROTECTED_SLOTS"
  | "P5_PROTECTED_SLOT_FOREIGN_WRITE"
  | "P5_ORIGINAL_DERIVATION_REFUSED"
  | "P5_ORIGINAL_PHASE_EVIDENCE_UNAVAILABLE"
  | "P5_ORIGINAL_JUDGE_UNAVAILABLE";

export type P5VerifierOrigin = "ADOPTED_ROW" | "FIXTURE_NONCANONICAL";

/**
 * What a bound campaign's composition carries: its identity, its origin, the digest of the exact original input, the two protected slots
 * (all DERIVED here from the binding, never supplied) and the deep-frozen private snapshot of the binding the judge reads. There is no
 * judge, slot or identity field to supply: the perimeter itself calls the ONE real internal judge (a pure function of this snapshot,
 * the group, the prestate and the core's addressed history), installed once and never replaced (see `installP5Q13OriginalJudge`).
 */
export interface P5Q13Verifier {
  readonly campaign_id: string;
  readonly origin: P5VerifierOrigin;
  /** SHA-256 of the canonical original input this verifier was issued for */
  readonly input_sha256: string;
  readonly scope_key: string;
  readonly representation_key: string;
  /** the immutable snapshot the judge reads: a caller's later change to its own binding changes nothing here */
  readonly binding: P5Q13Binding;
}

/** the pure judge of an exact original publication: a function of the binding snapshot, the group, the prestate and the addressed history */
export type P5Q13OriginalJudge = (
  binding: P5Q13Binding,
  group: unknown,
  state: CampaignState,
  history: AdmissionHistory | undefined,
) => Rejection | null;

/** ABSENT until the judge's own module loads; INSTALLED once; POISONED for good by any second installation (nothing is then issued or admitted) */
let installedJudge: P5Q13OriginalJudge | undefined;
let judgeState: "ABSENT" | "INSTALLED" | "POISONED" = "ABSENT";

/**
 * Installs THE judge, once. This is a TRUSTED-INSTALL DEPENDENCY, stated as such, not an authenticated judge: a direct static import is
 * impossible here, because the judge reads the S3 accounting kernel, whose module body reads the owner registry at evaluation time, and the
 * registry already reaches the commit core through the GM-wait custody and the temporal stage (core -> perimeter -> judge -> kernel ->
 * registry -> ... -> core): a runtime import cycle that fails module initialisation whenever the registry loads first. So the judge's own
 * module (`owners/p5-q13-admission.ts`, the only module that names this function, pinned statically) installs itself when it loads.
 *  - WRITE-ONCE and FAIL-CLOSED: a second installation, of any function, throws AND POISONS the perimeter for good: nothing more is
 *    issued, every P5 original publication is refused (including by a verifier issued earlier), and the judge's own module fails to load.
 *    Nothing that runs after the real judge can replace, wrap or add to it, and a foreign function installed before it is poisoned the
 *    moment the real module loads, so it cannot survive into any composition that imports the real judge (every canonical composition does).
 *  - Nothing is issued before an installation, and the function is not a parameter of issuance: no verifier, binding or group carries or
 *    names a judge.
 *  - Reachability: the engine package exports only its index, and the index does not export this module, the installer or the judge, so no
 *    other package can name it; only a file inside the engine package (or a test, by relative path) can.
 *  - EXACT RESIDUAL (HOLD): in-package code that installs a function BEFORE the real module loads can issue and judge with it for as long
 *    as the real module has not loaded. The seam cannot be closed here without editing the byte-pinned S3 kernel (see the static boundary
 *    test that pins the dependency facts); it is reported, not hidden.
 */
export function installP5Q13OriginalJudge(judge: P5Q13OriginalJudge): void {
  if (typeof judge !== "function")
    throw new Error("the P5 original-publication judge is a function");
  if (judgeState !== "ABSENT") {
    judgeState = "POISONED";
    installedJudge = undefined;
    throw new Error(
      "the P5 original-publication judge is installed once, at load, and never replaced: the perimeter is now poisoned and admits no original publication",
    );
  }
  installedJudge = judge;
  judgeState = "INSTALLED";
}

const marker = Symbol("P5 Q13 original-population verifier");
/** every verifier this module issued: nothing else can be attached */
const issued = new WeakSet<object>();

const BINDING_FIELDS: ReadonlySet<string> = new Set([
  "campaign_id",
  "profile_sha256",
  "premises",
  "declaration",
  "later_phase_keys",
  "fixture_envelope",
]);

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

/** a plain-data deep copy (strings, numbers, booleans, null, arrays, plain records): anything else in a binding is refused */
function copyData<T>(value: T): T {
  if (Array.isArray(value)) return value.map(copyData) as T;
  if (typeof value === "object" && value !== null) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value)) {
      if (key === "__proto__") throw new Error("a P5 binding is plain data: __proto__ is refused");
      out[key] = copyData((value as Record<string, unknown>)[key]);
    }
    return out as T;
  }
  if (typeof value === "function" || typeof value === "symbol" || typeof value === "bigint")
    throw new Error("a P5 binding is plain data: a function, symbol or bigint is refused");
  return value;
}

/**
 * A private, deep-frozen snapshot of a binding, rebuilt from its six known fields only (each read once): any other own property (a
 * judge, a slot, an origin, an id, a symbol) makes the binding unissuable, so nothing but the six fields can ever reach a verifier.
 */
function snapshotOf(binding: P5Q13Binding): P5Q13Binding {
  for (const key of [
    ...Object.getOwnPropertyNames(binding),
    ...Object.getOwnPropertySymbols(binding),
  ])
    if (typeof key !== "string" || !BINDING_FIELDS.has(key))
      throw new Error(`a P5 binding carries no field but its own six: ${String(key)} is refused`);
  return deepFreeze(
    copyData({
      campaign_id: binding.campaign_id,
      profile_sha256: binding.profile_sha256,
      premises: binding.premises,
      declaration: binding.declaration,
      later_phase_keys: binding.later_phase_keys,
      ...(binding.fixture_envelope !== undefined
        ? { fixture_envelope: binding.fixture_envelope }
        : {}),
    }),
  );
}

/**
 * Issues the verifier of a binding, or THROWS. The ONLY input is the binding: the verifier's identity, origin, digest and the two
 * protected slots are derived here from the deep-frozen snapshot, and its behaviour is the one real internal judge, so no caller can
 * supply a judge, a slot, an origin or an id (an extra property on the binding is refused). An adopted identity is issued only for the
 * table's own row, and only for the binding that row fixes (never one a caller built or altered); a fixture identity only for a binding
 * carrying a verified, matching, labelled fixture envelope; anything else, and an adopted identity with a fixture envelope, is refused.
 * With the table empty no adopted verifier exists.
 */
export function issueP5Q13Verifier(given: P5Q13Binding): P5Q13Verifier {
  if (judgeState !== "INSTALLED")
    throw new Error(
      `no P5 original-publication judge is installed (${judgeState}): no verifier is issued`,
    );
  const binding = snapshotOf(given);
  let origin: P5VerifierOrigin;
  if (binding.campaign_id.startsWith(P5_ADOPTED_CAMPAIGN_PREFIX)) {
    const fixed = p5AdoptedBindingFor(binding.campaign_id);
    if (!fixed)
      throw new Error("no adopted profile row names this P5 opening identity: nothing is bound");
    if (!canonicalEqual(fixed, binding) || binding.fixture_envelope !== undefined)
      throw new Error("the binding is not the one the adopted row fixes");
    origin = "ADOPTED_ROW";
  } else if (binding.campaign_id.startsWith(P5_FIXTURE_CAMPAIGN_PREFIX)) {
    const envelope = binding.fixture_envelope;
    if (
      !envelope ||
      !canonicalEqual(envelope, p5Q13FixtureEnvelopeFor(binding)) ||
      envelope.campaign_id !== binding.campaign_id
    )
      throw new Error("a fixture binding needs its own verified, labelled fixture envelope");
    origin = "FIXTURE_NONCANONICAL";
  } else throw new Error("the campaign identity is not a P5-bound identity");
  const verifier: P5Q13Verifier = Object.freeze({
    campaign_id: binding.campaign_id,
    origin,
    input_sha256: p5Q13InputDigest(binding),
    scope_key: popWorkforceScopeKey(
      binding.premises.locality.world_id,
      binding.premises.locality.locus_id,
    ),
    representation_key: popPcRepresentationKey(binding.premises.pc_id),
    binding,
  });
  issued.add(verifier);
  return verifier;
}

/** TRUSTED COMPOSITION ONLY: attaches an ISSUED verifier to an admission, non-enumerably and frozen. Anything not issued here throws. */
export function withP5Q13Verifier<T extends object>(admission: T, verifier: P5Q13Verifier): T {
  if (!issued.has(verifier)) throw new Error("only a verifier issued by the P5 perimeter attaches");
  Object.defineProperty(admission, marker, {
    value: verifier,
    enumerable: false,
    writable: false,
    configurable: false,
  });
  return admission;
}

export function p5Q13VerifierOf(admission: unknown): P5Q13Verifier | undefined {
  if (typeof admission !== "object" || admission === null) return undefined;
  const verifier = (admission as { readonly [marker]?: P5Q13Verifier })[marker];
  return verifier !== undefined && issued.has(verifier) ? verifier : undefined;
}

/** carries the verifier of `from` (if any) onto a wrapper built from it: a wrapper can neither drop nor invent one */
export function carryP5Q13Verifier<T extends object>(from: unknown, to: T): T {
  const verifier = p5Q13VerifierOf(from);
  return verifier === undefined ? to : withP5Q13Verifier(to, verifier);
}

const refuse = (reason: P5PerimeterReason, message: string, key?: string): Rejection =>
  reject("KEY_NOT_ADMITTED", message, { reason, ...(key !== undefined ? { key } : {}) });

/**
 * The perimeter. Pure: a function of (group, prestate, the admission's verifier, the core's addressed history, taken only when a P5 group needs it). The same function
 * judges a live commit and each replayed entry.
 */
export function p5PerimeterViolation(
  group: CommitGroup,
  state: CampaignState,
  admission: unknown,
  history: () => AdmissionHistory | undefined,
): Rejection | null {
  const cites = isP5Q13OriginalPopulationRule(group.rule);
  const bound = isP5BoundCampaignId(state.campaign_id);
  if (!bound && !cites) return null;
  // an adopted identity is bound only by a row of the (empty) table: no verifier, marker or composition can stand in for one
  if (
    state.campaign_id.startsWith(P5_ADOPTED_CAMPAIGN_PREFIX) &&
    p5AdoptionForCampaign(state.campaign_id) === undefined
  )
    return refuse(
      "P5_CAMPAIGN_NOT_ADOPTED",
      "no adopted profile row names this P5 opening identity: nothing is admitted",
    );
  const verifier = p5Q13VerifierOf(admission);
  const qualified =
    bound &&
    verifier !== undefined &&
    verifier.campaign_id === state.campaign_id &&
    verifier.origin ===
      (state.campaign_id.startsWith(P5_ADOPTED_CAMPAIGN_PREFIX)
        ? "ADOPTED_ROW"
        : "FIXTURE_NONCANONICAL");
  if (bound && !qualified)
    return refuse(
      "P5_CAMPAIGN_VERIFIER_MISSING",
      "a P5-bound campaign is judged only under its own original-policy verifier: none is present, so nothing is admitted and nothing falls back to a generic policy",
    );
  if (!qualified)
    return refuse(
      "P5_RULE_OUTSIDE_QUALIFYING_CAMPAIGN",
      "the P5 original Population source rule is cited outside a qualifying P5-bound campaign",
    );
  const slots = new Set([verifier.scope_key, verifier.representation_key]);
  const touched = group.writes.find((w) => slots.has(w.key));
  if (touched === undefined)
    return cites
      ? refuse(
          "P5_RULE_OUTSIDE_PROTECTED_SLOTS",
          "the P5 original Population source rule governs only the two protected slots",
        )
      : null;
  if (!cites)
    return refuse(
      "P5_PROTECTED_SLOT_FOREIGN_WRITE",
      "a protected P5 Population slot is written only by its original producer under the P5 source rule: no other rule, producer or alternative source",
      touched.key,
    );
  // a verifier is judged only by the installed judge, read here at judgment time: a poisoned or absent judge admits nothing, including for
  // a verifier issued earlier (a second installation poisons every P5 original publication, never only the later ones)
  if (judgeState !== "INSTALLED" || installedJudge === undefined)
    return refuse(
      "P5_ORIGINAL_JUDGE_UNAVAILABLE",
      `the P5 original-publication judge is ${judgeState === "POISONED" ? "poisoned by a second installation" : "not installed"}: nothing is admitted`,
    );
  return installedJudge(verifier.binding, group, state, history());
}
