import {
  GIP_SUNSET_ENROLLMENT_KEY,
  GovernanceInstrumentSchema,
  InstitutionIdentitySchema,
  OWNER_GIP,
  OfficeAuthorityLocusSchema,
  OfficeFoundingSchema,
  OfficeHolderChangeSchema,
  PLAYER_CHARACTER_BINDING_KEY,
  ScopeBindingSchema,
  StoredOfficeAuthorityLocusSchema,
  SunsetEnrollmentSchema,
  TEMPORAL_STATE_KEY,
  TemporalObjectSchema,
  TemporalStateSchema,
  compareTime,
  gipInstitutionIdentityKey,
  gipInstrumentKey,
  gipOfficeAuthorityLocusKey,
  gipOfficeFoundingKey,
  gipOfficeHolderChangeKey,
  gipScopeBindingKey,
  gipSunsetInstrumentOfObject,
  gipSunsetObjectId,
  gipSunsetStage,
  parseInstrumentScopeBindingRef,
  parseInstrumentSourceAuthorityRef,
  temporalObjectKey,
  timeEquals,
  type CommitGroup,
  type OwnerFact,
  type StoredOfficeAuthorityLocus,
} from "@immortalis/contracts";
import { civicIntegrityViolations } from "../initial-setup/civic-verify.ts";
import { canonicalEqual } from "../hash.ts";
import { GIP_OFFICE_CHANGE_RULE, GIP_OFFICE_RULING_RULE, resolveKey } from "../owners/registry.ts";
import type { CampaignStore } from "../persistence/store.ts";
import { journaledStageViolation } from "../production/admission.ts";
import type { IntegrityViolation } from "../world/integrity.ts";
import { deriveSunsetExpiry } from "./derive.ts";
import { gipObjectViolation, pendingSunsetEnrollment } from "./declaration.ts";
import {
  activePcOf,
  authoredOf,
  deriveOfficeChange,
  deriveOfficeFounding,
  officeChangeRule,
  officePinValue,
} from "./office-change.ts";

/**
 * Re-verifies, from committed state and the journal alone, that a loaded campaign's GIP state still tells one story (IM-12
 * replay/recovery + IM-06). Replay proves the HISTORY is intact and canonical integrity proves each fact's owner, schema, key
 * identity, governing rule and authority; this proves the GIP facts still cohere:
 *
 *  - an Institution Identity is at the key its canonical `institution_id` derives, is one create-only version and was
 *    committed by a group that wrote exactly that one key and read and depended on nothing foreign (so it is GIP's own
 *    identity record and a loaded campaign cannot hold an identity another path created beside its own);
 *  - an Office / Authority Locus is at the key its exact `institution_id` and `office_id` derive, rests on a committed GIP
 *    Institution Identity with that exact `institution_id` (a label never joins), and was established by a group that wrote
 *    exactly that one key at expected version zero and read and depended on exactly that identity — at the identity's own
 *    version and committing group — and nothing else (so no foreign read, actor, holder state or sibling authority was part
 *    of it); its governing-rule provenance is re-checked with every fact by canonical integrity, and by VERSION here;
 *  - an office past version 1 has exactly its OFFICE-1 change records 2 to n, each re-derived from its own group, and the
 *    chain ends where the office began; no change record exists that such a chain does not reach;
 *  - an office began either by that establishment, with no founding record, or (OFFICE-2a) by a founding during play: its one
 *    founding record and first version, derived again from their own two-write group at its pins;
 *  - a binding, rule, expiry or change that pinned an office at an earlier version is checked against THAT version, found by
 *    exact lookup of the group it names, never against the current one;
 *  - an Authority Scope Binding is at the key its exact `institution_id`, `office_id` and `scope_binding_id` derive, is still its
 *    one first version (no transition is implemented), rests on a committed GIP Office / Authority Locus with that exact
 *    `institution_id` and `office_id` whose own Institution Identity ancestry is still committed, and was committed by a group
 *    that wrote exactly that one key at expected version zero and read and depended on exactly that office — at the office's
 *    own version and committing group — and nothing else (so no foreign read, resolved reference, per-subject copy or sibling
 *    binding was part of it); its governing-rule provenance is re-checked with every fact by canonical integrity;
 *  - a Governance Instrument is at the key its exact `instrument_id` derives, is still its one first version (no transition is
 *    implemented), addresses a committed Office / Authority Locus and a committed Scope Binding of that same office, each with its
 *    exact identities and its Institution Identity ancestry still committed, and was committed by a group that wrote exactly that
 *    one key at expected version zero and read and depended on exactly that office and that binding — each at its own version and
 *    committing group — and nothing else (so no dereferenced authority basis or governing order, foreign read, clause, per-order or
 *    per-recipient copy or sibling Instrument was part of it); its governing-rule provenance is re-checked with every fact by
 *    canonical integrity;
 *  - an Instrument that carries a `sunset_condition` was established by one create-only group that wrote exactly the Instrument
 *    and GIP's enrollment receipt (`active`, the sunset strictly after the canonical time of the commit) and pinned the same two
 *    prerequisites; the only later version it may have is the single `expired` version, which must be exactly the lawful
 *    `active` to `expired` of that Instrument, committed as GIP's own IM-02 stage under an opened transaction's durable
 *    authority and pinning exactly its source office and Scope Binding; while an Instrument is still active, canonical time has
 *    not passed an unregistered sunset (the receipt names an Instrument whose Temporal object is not yet registered only while
 *    canonical time is strictly before its sunset);
 *  - the only temporal object that names GIP is the one sunset object derived from a committed sunset-bearing Instrument: GIP has
 *    no tick, phase, polling loop or other standing object.
 *
 * Cost: lists committed facts once per open (a diagnostic path, CAL-06), like the other verifiers.
 */
export function verifyGipIntegrity(store: CampaignStore): readonly IntegrityViolation[] {
  const out: IntegrityViolation[] = [];
  const bad = (key: string, message: string) => out.push({ key, code: "GIP_STATE", message });
  const all = store.listFacts();
  const byKey = new Map(all.map((f) => [f.key, f] as const));
  const kindOf = (f: OwnerFact) => resolveKey(f.key)?.kind.id;
  // ACT-1B / CIVIC-1A P0: a retained source-qualified initial competence is re-verified against the committed foundations and profile
  for (const v of civicIntegrityViolations(store, "gip")) bad(v.key, v.message);

  for (const f of all) {
    if (kindOf(f) === "gip_institution_identity") {
      const parsed = InstitutionIdentitySchema.safeParse(f.value);
      if (!parsed.success) continue;
      if (f.key !== gipInstitutionIdentityKey(parsed.data.institution_id)) {
        bad(
          f.key,
          "an Institution Identity is at the key derived from its canonical institution_id",
        );
        continue;
      }
      const group = store.committedGroup(f.provenance.intent_id);
      if (
        !group ||
        group.writes.length !== 1 ||
        group.writes[0]!.key !== f.key ||
        group.reads.length !== 0 ||
        group.depends_on.length !== 0
      ) {
        bad(
          f.key,
          "an Institution Identity is GIP's own identity record: one write, no foreign read or dependency",
        );
      }
    } else if (kindOf(f) === "gip_office_authority_locus") {
      verifyOffice(store, f, byKey, bad);
    } else if (kindOf(f) === "gip_office_founding") {
      if (f.version !== 1 || !byKey.has(f.key.slice(0, -"/founding".length)))
        bad(f.key, "a founding record explains the first version of its office");
    } else if (kindOf(f) === "gip_office_holder_change") {
      const [, officeKey, number] = /^(.*)\/holder-change\/(\d+)$/.exec(f.key)!;
      const office = byKey.get(officeKey!);
      if (f.version !== 1 || !office || Number(number) < 2 || Number(number) > office.version)
        bad(f.key, "a change record explains one committed version of its office");
    } else if (kindOf(f) === "gip_scope_binding") {
      verifyScopeBinding(store, f, bad);
    } else if (kindOf(f) === "gip_governance_instrument") {
      verifyInstrument(store, f, byKey, bad);
    } else if (kindOf(f) === "gip_sunset_enrollment") {
      verifyEnrollment(f, byKey, bad);
    } else if (kindOf(f) === "temporal_object") {
      const o = TemporalObjectSchema.safeParse(f.value);
      const violation = o.success ? gipObjectViolation(o.data, { facts: byKey }) : null;
      if (violation) bad(f.key, violation);
      else if (o.success) verifyRegistrationOrder(store, f, o.data.object_id, byKey, bad);
    }
  }
  return out;
}

/** The citations under which an office moves or is founded during play: never an establishment's. */
const citedInPlay = (rule: CommitGroup["rule"]) =>
  [GIP_OFFICE_CHANGE_RULE, GIP_OFFICE_RULING_RULE].some((r) => canonicalEqual(rule, r));

/**
 * Load-time verification of a changed office (version n of 2 or more): it has exactly the records 2 to n, each is the one change
 * its own group derives from the version before it, and the chain ends where the office began, which the caller then proves as it
 * proves a version 1 office. A fixed number of exact lookups per change.
 */
function officeHistory(
  store: Pick<CampaignStore, "committedGroup" | "committedGroupById">,
  office: OwnerFact,
  value: StoredOfficeAuthorityLocus,
  byKey: ReadonlyMap<string, OwnerFact>,
): { readonly violation: string } | { readonly established: CommitGroup; readonly value: unknown } {
  const broken = (violation: string) => ({ violation });
  if (!citedInPlay(office.provenance.rule))
    return broken("a changed office carries the change citation");
  let after = value;
  let wrote = office.provenance.group_id;
  for (let version = office.version; version >= 2; version--) {
    const record = byKey.get(
      gipOfficeHolderChangeKey(value.institution_id, value.office_id, version),
    );
    const stated = OfficeHolderChangeSchema.safeParse(record?.value);
    const group = record ? store.committedGroup(record.provenance.intent_id) : null;
    if (!record || !stated.success || !group)
      return broken("an office at version n has exactly its change records 2 to n");
    const [officeWrite, recordWrite] = group.writes;
    const [officeRead, timeRead, bindingRead] = group.reads;
    if (
      group.group_id !== wrote ||
      !canonicalEqual(group.rule, officeChangeRule(stated.data)) ||
      group.writes.length !== 2 ||
      officeWrite?.key !== office.key ||
      officeWrite.expected_version !== version - 1 ||
      !canonicalEqual(officeWrite.value, after) ||
      recordWrite?.key !== record.key ||
      recordWrite.expected_version !== 0 ||
      !canonicalEqual(recordWrite.value, record.value) ||
      group.reads.length !== 3 ||
      group.depends_on.length !== 3 ||
      officeRead?.key !== office.key ||
      officeRead.version !== version - 1 ||
      timeRead?.key !== TEMPORAL_STATE_KEY ||
      bindingRead?.key !== PLAYER_CHARACTER_BINDING_KEY
    )
      return broken(
        "a change was committed as one office version and its one record, with its exact pins",
      );
    const pinned = group.reads.map((read, i) =>
      officePinValue(store, byKey.get(read.key), { ...read, group_id: group.depends_on[i]! }),
    );
    const before = StoredOfficeAuthorityLocusSchema.safeParse(pinned[0]);
    const time = TemporalStateSchema.safeParse(pinned[1]);
    const activePc = activePcOf(pinned[2]);
    if (!before.success || !time.success || activePc === undefined)
      return broken("a change's pins name the groups that wrote those versions");
    const derived = deriveOfficeChange(
      before.data,
      authoredOf(stated.data),
      time.data.canonical_time,
      activePc,
    );
    if (
      typeof derived === "string" ||
      !canonicalEqual(derived.office, after) ||
      !canonicalEqual(derived.record, stated.data)
    )
      return broken(
        "a change record states exactly the change between its two office versions, at its pinned time",
      );
    after = before.data;
    wrote = group.depends_on[0]!;
  }
  const established = store.committedGroupById?.(wrote) ?? null;
  return established
    ? { established, value: after }
    : broken("the group that established this office cannot be found");
}

function verifyOffice(
  store: CampaignStore,
  f: OwnerFact,
  byKey: ReadonlyMap<string, OwnerFact>,
  bad: (key: string, message: string) => void,
): void {
  const parsed = StoredOfficeAuthorityLocusSchema.safeParse(f.value);
  if (!parsed.success) return; // canonical integrity reports a value that violates its contract
  const office = parsed.data;
  if (f.key !== gipOfficeAuthorityLocusKey(office.institution_id, office.office_id)) {
    bad(f.key, "an office is at the key derived from its exact institution_id and office_id");
    return;
  }
  const identityKey = gipInstitutionIdentityKey(office.institution_id);
  const identity = store.getFact(identityKey);
  const identityValue = identity ? InstitutionIdentitySchema.safeParse(identity.value) : undefined;
  if (
    !identity ||
    identity.owner !== OWNER_GIP ||
    !identityValue?.success ||
    identityValue.data.institution_id !== office.institution_id
  ) {
    bad(f.key, "an office rests on a committed Institution Identity with its exact institution_id");
    return;
  }
  let group: CommitGroup | null;
  let established: unknown = f.value;
  const founding = byKey.get(gipOfficeFoundingKey(office.institution_id, office.office_id));
  if (f.version === 1) {
    group = store.committedGroup(f.provenance.intent_id);
  } else {
    const history = officeHistory(store, f, office, byKey);
    if ("violation" in history) {
      bad(f.key, history.violation);
      return;
    }
    group = history.established;
    established = history.value;
  }
  if (founding) {
    // the office began during play: its first version and founding record are proved from their own group
    const violation = group && foundingViolation(store, group, f.key, established, founding, byKey);
    if (violation !== null) bad(f.key, violation);
    return;
  }
  if (group && citedInPlay(group.rule)) {
    bad(f.key, "a version 1 office carries an establishment citation, never the change citation");
    return;
  }
  if (
    !OfficeAuthorityLocusSchema.safeParse(established).success ||
    !group ||
    group.writes.length !== 1 ||
    group.writes[0]!.key !== f.key ||
    group.writes[0]!.expected_version !== 0 ||
    group.reads.length !== 1 ||
    group.reads[0]!.key !== identityKey ||
    group.reads[0]!.version !== identity.version ||
    group.depends_on.length !== 1 ||
    group.depends_on[0] !== identity.provenance.group_id
  ) {
    bad(
      f.key,
      "an office was established by one create-only write that pinned exactly its committed Institution Identity and nothing else",
    );
  }
}

/**
 * OFFICE-2a T8: a founded office's first version and founding record, derived again from their own group at its pins. Who is a
 * player character today is never asked: only the active character the group pinned.
 */
function foundingViolation(
  store: CampaignStore,
  group: CommitGroup,
  officeKey: string,
  established: unknown,
  record: OwnerFact,
  byKey: ReadonlyMap<string, OwnerFact>,
): string | null {
  const broken =
    "a founded office was committed as one first version and its one record, with its exact pins";
  const office = StoredOfficeAuthorityLocusSchema.safeParse(established);
  const stated = OfficeFoundingSchema.safeParse(record.value);
  const [officeWrite, recordWrite] = group.writes;
  if (
    !office.success ||
    !stated.success ||
    !canonicalEqual(group.rule, GIP_OFFICE_RULING_RULE) ||
    group.group_id !== record.provenance.group_id ||
    group.writes.length !== 2 ||
    officeWrite?.key !== officeKey ||
    officeWrite.expected_version !== 0 ||
    !canonicalEqual(officeWrite.value, established) ||
    recordWrite?.key !== record.key ||
    recordWrite.expected_version !== 0 ||
    !canonicalEqual(recordWrite.value, record.value) ||
    group.reads.length !== 3 ||
    group.depends_on.length !== 3 ||
    group.reads[0]!.key !== gipInstitutionIdentityKey(office.data.institution_id) ||
    group.reads[1]!.key !== TEMPORAL_STATE_KEY ||
    group.reads[2]!.key !== PLAYER_CHARACTER_BINDING_KEY
  )
    return broken;
  const pinned = group.reads.map((read, i) =>
    officePinValue(store, byKey.get(read.key), { ...read, group_id: group.depends_on[i]! }),
  );
  const time = TemporalStateSchema.safeParse(pinned[1]);
  const activePc = activePcOf(pinned[2]);
  if (!InstitutionIdentitySchema.safeParse(pinned[0]).success || !time.success || !activePc)
    return "a founding's pins name the groups that wrote those versions";
  const derived = deriveOfficeFounding(
    office.data,
    {
      statement: stated.data.statement,
      ruling: stated.data.ruling.statement,
      player_acceptance: stated.data.player_acceptance,
    },
    time.data.canonical_time,
    activePc,
  );
  return typeof derived !== "string" && canonicalEqual(derived, stated.data)
    ? null
    : "a founding record states exactly the office's first holder, at its pinned time";
}

/** The held (never vacant) office a binding or rule was made under, at the very version its group pinned. */
function heldAt(
  store: CampaignStore,
  current: OwnerFact,
  version: number,
  group_id: string,
): boolean {
  return OfficeAuthorityLocusSchema.safeParse(
    officePinValue(store, current, { key: current.key, version, group_id }),
  ).success;
}

function verifyScopeBinding(
  store: CampaignStore,
  f: OwnerFact,
  bad: (key: string, message: string) => void,
): void {
  const parsed = ScopeBindingSchema.safeParse(f.value);
  if (!parsed.success) return; // canonical integrity reports a value that violates its contract
  const binding = parsed.data;
  if (
    f.key !==
    gipScopeBindingKey(binding.institution_id, binding.office_id, binding.scope_binding_id)
  ) {
    bad(
      f.key,
      "a scope binding is at the key derived from its exact institution_id, office_id and scope_binding_id",
    );
    return;
  }
  if (f.version !== 1) {
    bad(
      f.key,
      "no scope binding transition is implemented: a binding is still the version it was established as",
    );
    return;
  }
  const officeKey = gipOfficeAuthorityLocusKey(binding.institution_id, binding.office_id);
  const office = store.getFact(officeKey);
  const officeValue = office ? StoredOfficeAuthorityLocusSchema.safeParse(office.value) : undefined;
  if (
    !office ||
    office.owner !== OWNER_GIP ||
    !officeValue?.success ||
    officeValue.data.institution_id !== binding.institution_id ||
    officeValue.data.office_id !== binding.office_id
  ) {
    bad(
      f.key,
      "a scope binding rests on a committed Office / Authority Locus with its exact institution_id and office_id",
    );
    return;
  }
  const identity = store.getFact(gipInstitutionIdentityKey(binding.institution_id));
  const identityValue = identity ? InstitutionIdentitySchema.safeParse(identity.value) : undefined;
  if (
    !identity ||
    identity.owner !== OWNER_GIP ||
    !identityValue?.success ||
    identityValue.data.institution_id !== binding.institution_id
  ) {
    bad(
      f.key,
      "a scope binding's office rests on a committed Institution Identity with its exact institution_id",
    );
    return;
  }
  const group = store.committedGroup(f.provenance.intent_id);
  if (
    !group ||
    group.writes.length !== 1 ||
    group.writes[0]!.key !== f.key ||
    group.writes[0]!.expected_version !== 0 ||
    group.reads.length !== 1 ||
    group.reads[0]!.key !== officeKey ||
    group.depends_on.length !== 1 ||
    !heldAt(store, office, group.reads[0]!.version, group.depends_on[0]!)
  ) {
    bad(
      f.key,
      "a scope binding was established by one create-only write that pinned exactly its committed parent office and nothing else",
    );
  }
}

function verifyInstrument(
  store: CampaignStore,
  f: OwnerFact,
  byKey: ReadonlyMap<string, OwnerFact>,
  bad: (key: string, message: string) => void,
): void {
  const parsed = GovernanceInstrumentSchema.safeParse(f.value);
  if (!parsed.success) return; // canonical integrity reports a value that violates its contract
  const instrument = parsed.data;
  if (f.key !== gipInstrumentKey(instrument.instrument_id)) {
    bad(f.key, "an Instrument is at the key derived from its exact instrument_id");
    return;
  }
  if (f.version > 2 || (f.version === 2 && instrument.sunset_condition === undefined)) {
    bad(
      f.key,
      "the only Instrument transition is the one sunset expiry of an Instrument that carries a sunset_condition",
    );
    return;
  }
  const officeRef = parseInstrumentSourceAuthorityRef(instrument.source_authority_ref);
  const bindingRef = parseInstrumentScopeBindingRef(instrument.scope_binding_ref);
  if (
    !officeRef ||
    !bindingRef ||
    bindingRef.institution_id !== officeRef.institution_id ||
    bindingRef.office_id !== officeRef.office_id
  ) {
    bad(
      f.key,
      "an Instrument's scope_binding_ref addresses a Scope Binding of the same authority as its source_authority_ref",
    );
    return;
  }
  const officeKey = gipOfficeAuthorityLocusKey(officeRef.institution_id, officeRef.office_id);
  const office = store.getFact(officeKey);
  const officeValue = office ? StoredOfficeAuthorityLocusSchema.safeParse(office.value) : undefined;
  if (
    !office ||
    office.owner !== OWNER_GIP ||
    !officeValue?.success ||
    officeValue.data.institution_id !== officeRef.institution_id ||
    officeValue.data.office_id !== officeRef.office_id
  ) {
    bad(
      f.key,
      "an Instrument rests on a committed Office / Authority Locus with its exact institution_id and office_id",
    );
    return;
  }
  const bindingKey = gipScopeBindingKey(
    bindingRef.institution_id,
    bindingRef.office_id,
    bindingRef.scope_binding_id,
  );
  const binding = store.getFact(bindingKey);
  const bindingValue = binding ? ScopeBindingSchema.safeParse(binding.value) : undefined;
  if (
    !binding ||
    binding.owner !== OWNER_GIP ||
    !bindingValue?.success ||
    bindingValue.data.institution_id !== officeRef.institution_id ||
    bindingValue.data.office_id !== officeRef.office_id ||
    bindingValue.data.scope_binding_id !== bindingRef.scope_binding_id
  ) {
    bad(
      f.key,
      "an Instrument rests on a committed Scope Binding of the same office authority, with its exact scope_binding_id",
    );
    return;
  }
  const identity = store.getFact(gipInstitutionIdentityKey(officeRef.institution_id));
  const identityValue = identity ? InstitutionIdentitySchema.safeParse(identity.value) : undefined;
  if (
    !identity ||
    identity.owner !== OWNER_GIP ||
    !identityValue?.success ||
    identityValue.data.institution_id !== officeRef.institution_id
  ) {
    bad(
      f.key,
      "an Instrument's source office rests on a committed Institution Identity with its exact institution_id",
    );
    return;
  }
  const group = store.committedGroup(f.provenance.intent_id);
  if (f.version === 2) {
    verifyExpiry(store, f, instrument, byKey, bad);
    return;
  }
  const officeRead = group?.reads.find((r) => r.key === officeKey);
  const readsOk =
    !!group &&
    group.reads.length === 2 &&
    !!officeRead &&
    group.reads.some((r) => r.key === bindingKey && r.version === binding.version);
  const dependsOk =
    !!group &&
    !!officeRead &&
    group.depends_on.length === 2 &&
    group.depends_on.some((d) => heldAt(store, office, officeRead.version, d)) &&
    group.depends_on.some((d) => d === binding.provenance.group_id);
  // an Instrument that carries a sunset was established together with GIP's enrollment receipt, and only so
  const writesOk =
    !!group &&
    (instrument.sunset_condition === undefined
      ? group.writes.length === 1
      : group.writes.length === 2 &&
        group.writes[1]!.key === GIP_SUNSET_ENROLLMENT_KEY &&
        instrument.lifecycle_status === "active") &&
    group.writes[0]!.key === f.key &&
    group.writes[0]!.expected_version === 0;
  if (!group || !writesOk || !readsOk || !dependsOk) {
    bad(
      f.key,
      "an Instrument was established by one create-only write (with GIP's enrollment receipt when it carries a sunset) that pinned exactly its committed source office and its committed Scope Binding and nothing else",
    );
  }
}

/** The single `expired` version of a sunset-bearing Instrument: exactly the lawful expiry, committed as GIP's own stage. */
function verifyExpiry(
  store: CampaignStore,
  f: OwnerFact,
  instrument: ReturnType<typeof GovernanceInstrumentSchema.parse>,
  byKey: ReadonlyMap<string, OwnerFact>,
  bad: (key: string, message: string) => void,
): void {
  const sunset = instrument.sunset_condition!;
  const active = deriveSunsetExpiry({ ...instrument, lifecycle_status: "active" });
  if (
    instrument.lifecycle_status !== "expired" ||
    !active.ok ||
    !canonicalEqual(active.value, instrument)
  ) {
    bad(f.key, "a second Instrument version is exactly the sunset expiry active to expired");
    return;
  }
  const stage = journaledStageViolation(
    store,
    byKey,
    f,
    gipSunsetStage(instrument.instrument_id),
    sunset,
  );
  if (stage) {
    bad(f.key, stage);
    return;
  }
  const group = store.committedGroup(f.provenance.intent_id);
  const officeRef = parseInstrumentSourceAuthorityRef(instrument.source_authority_ref)!;
  const bindingRef = parseInstrumentScopeBindingRef(instrument.scope_binding_ref)!;
  const officeKey = gipOfficeAuthorityLocusKey(officeRef.institution_id, officeRef.office_id);
  const bindingKey = gipScopeBindingKey(
    bindingRef.institution_id,
    bindingRef.office_id,
    bindingRef.scope_binding_id,
  );
  const office = byKey.get(officeKey);
  const binding = byKey.get(bindingKey);
  if (
    !group ||
    group.writes.length !== 1 ||
    group.writes[0]!.key !== f.key ||
    group.writes[0]!.expected_version !== 1 ||
    group.reads.length !== 2 ||
    group.reads[0]!.key !== officeKey ||
    group.reads[1]!.key !== bindingKey ||
    group.reads[1]!.version !== binding?.version ||
    group.depends_on.length !== 3 ||
    // a sunset may have run while the office was held, changed or vacant: it is checked against the version it pinned
    !office ||
    !StoredOfficeAuthorityLocusSchema.safeParse(
      officePinValue(store, office, { ...group.reads[0]!, group_id: group.depends_on[0]! }),
    ).success ||
    group.depends_on[1] !== binding?.provenance.group_id
  ) {
    bad(
      f.key,
      "a sunset expiry was committed by one stage write that pinned exactly its committed source office and Scope Binding and the authority of its transaction",
    );
    return;
  }
  const object = byKey.get(temporalObjectKey(gipSunsetObjectId(instrument.instrument_id)));
  if (!object)
    bad(f.key, "an expired Instrument's sunset was held by a registered Temporal object");
}

/**
 * Source order: a sunset object was registered by the kernel AFTER the Instrument it enrolls was committed by GIP (the Instrument
 * still at the version GIP established it as; once expired, its establishing group is no longer the fact's provenance, and the
 * kernel admitted the registration against that committed Instrument and receipt).
 */
function verifyRegistrationOrder(
  store: CampaignStore,
  object: OwnerFact,
  objectId: string,
  byKey: ReadonlyMap<string, OwnerFact>,
  bad: (key: string, message: string) => void,
): void {
  const instrumentId = gipSunsetInstrumentOfObject(objectId);
  const instrument = instrumentId ? byKey.get(gipInstrumentKey(instrumentId)) : undefined;
  if (!instrument || instrument.version !== 1) return;
  const established = store.lookupReceipt(instrument.provenance.intent_id)?.revision;
  const registered = store.lookupReceipt(object.provenance.intent_id)?.revision;
  if (established === undefined || registered === undefined || registered <= established) {
    bad(
      object.key,
      "a sunset object was registered with the Temporal kernel after GIP committed the Instrument it enrolls",
    );
  }
}

/** GIP's enrollment receipt: it names a committed sunset-bearing Instrument at that exact sunset, and time has not passed it unregistered. */
function verifyEnrollment(
  f: OwnerFact,
  byKey: ReadonlyMap<string, OwnerFact>,
  bad: (key: string, message: string) => void,
): void {
  const parsed = SunsetEnrollmentSchema.safeParse(f.value);
  if (!parsed.success) return;
  const receipt = parsed.data;
  if (f.key !== GIP_SUNSET_ENROLLMENT_KEY) {
    bad(f.key, "the sunset enrollment receipt is the one fixed-key slot");
    return;
  }
  const instrumentFact = byKey.get(gipInstrumentKey(receipt.instrument_id));
  const instrument = instrumentFact
    ? GovernanceInstrumentSchema.safeParse(instrumentFact.value)
    : undefined;
  if (
    !instrument?.success ||
    instrument.data.sunset_condition === undefined ||
    !timeEquals(instrument.data.sunset_condition, receipt.sunset_at) ||
    compareTime(receipt.basis_time, receipt.sunset_at) !== -1
  ) {
    bad(
      f.key,
      "an enrollment receipt names a committed Instrument that carries exactly that sunset, committed strictly before it",
    );
    return;
  }
  // the receipt is pending until the kernel registers the object; time may not have reached a still-unregistered sunset
  if (pendingSunsetEnrollment(byKey)) {
    const stateFact = byKey.get(TEMPORAL_STATE_KEY);
    const state = stateFact ? TemporalStateSchema.safeParse(stateFact.value) : undefined;
    const c = state?.success ? compareTime(state.data.canonical_time, receipt.sunset_at) : null;
    if (c === 0 || c === 1) {
      bad(
        f.key,
        "canonical time has reached a sunset that was never registered with the Temporal kernel",
      );
    }
  }
}
