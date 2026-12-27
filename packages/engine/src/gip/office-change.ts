import {
  CANON_WRITE_AUTHORITY,
  FOUNDED_OFFICE_AUTHORITY_SOURCE,
  InstitutionIdentitySchema,
  OWNER_GIP,
  OfficeFoundingSchema,
  OfficeHolderChangeSchema,
  PLAYER_CHARACTER_BINDING_KEY,
  PlayerCharacterBindingSchema,
  StoredOfficeAuthorityLocusSchema,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  UNSTATED_OFFICE_RULE,
  CIVIC_P0_STAGE_INSTITUTION_SLOT_KEY,
  CIVIC_P0_STAGE_OFFICE_SLOT_KEY,
  civicInitialCompetenceKey,
  gipInstitutionIdentityKey,
  gipOfficeAuthorityLocusKey,
  gipOfficeFoundingKey,
  gipOfficeHolderChangeKey,
  pcExistenceContractKey,
  type CanonicalTime,
  type CommitGroup,
  type OfficeAct,
  type OfficeFounding,
  type OfficeFoundingAct,
  type OfficeHolderAct,
  type OfficeHolderChange,
  type OfficeHolderState,
  type OwnerFact,
  type Publication,
  type SourceRef,
  type StoredOfficeAuthorityLocus,
} from "@immortalis/contracts";
import {
  WorkshopCharterSchema,
  workshopCharterKey,
  type WorkshopCharter,
} from "../../../contracts/src/workshop-opening.ts";
import type { CampaignState } from "../commit/campaign-core.ts";
import { canonicalEqual } from "../hash.ts";
import { civicStageSlot } from "../initial-setup/civic-verify.ts";
import { GIP_OFFICE_CHANGE_RULE, GIP_OFFICE_RULING_RULE, factKind } from "../owners/registry.ts";
import { isRejection, reject, type Rejection } from "../owners/rejection.ts";
import type { CampaignStore } from "../persistence/store.ts";

/**
 * OFFICE-1 — the one way an established office changes hands: the office moves from version n to n+1, and one record of the
 * change is created beside it, in one group. OFFICE-2a adds the founding of an office during play: the office at version 1 and
 * one founding record, in one group. Everything here is a function of committed state. Admission derives both values and compares
 * them whole; load-time verification (integrity.ts) walks the same derivation back to where the office began. No scan.
 */

/**
 * The two fixed Workshop institutions (the B3 opening and the P5 profile). Their offices never change hands: the Workshop's
 * standing instruction ends if its office or post moves, and P5 fixes one initial holder. A guard test holds these names to the
 * files that define them.
 */
export const WORKSHOP_OFFICE_INSTITUTIONS = [
  "b3-qualification-workshop-institution",
  "p5-workshop-institution",
] as const;

export type OfficeChangeRefusalReason =
  | "OFFICE_NOT_ESTABLISHED"
  | "OFFICE_ALREADY_EXISTS"
  | "INSTITUTION_NOT_ESTABLISHED"
  | "NO_PLAYER_CHARACTER"
  | "PLAYER_CHARACTER_HOLDER"
  | "PLAYER_ACCEPTANCE_REQUIRED"
  | "PLAYER_ACCEPTANCE_NOT_APPLICABLE"
  | "INACTIVE_PLAYER_CHARACTER"
  | "OFFICE_VACANT"
  | "OFFICE_NOT_VACANT"
  | "SAME_HOLDER"
  | "WORKSHOP_OFFICE"
  | "CIVIC_SETUP_UNFINISHED"
  | "CIVIC_SETUP_INSTITUTION"
  | "NO_CANONICAL_TIME";

const refuse = (reason: OfficeChangeRefusalReason, message: string, key: string): Rejection =>
  reject("REFERENCE_INVALID", message, { key, reason });
const refused = (reason: OfficeChangeRefusalReason, key: string): Rejection =>
  refuse(reason, REFUSALS[reason], key);

/**
 * The value a pinned fact had at the version a later group pinned it at: the current value while nothing has moved, else exactly
 * what the named group wrote to that key at that version. Undefined when no such write can be found, and so for a store without
 * the exact group lookup: it fails closed.
 */
export function officePinValue(
  store: Pick<CampaignStore, "committedGroupById">,
  current: OwnerFact | undefined,
  pin: { readonly key: string; readonly version: number; readonly group_id: string },
): unknown {
  if (current?.version === pin.version && current.provenance.group_id === pin.group_id)
    return current.value;
  return store
    .committedGroupById?.(pin.group_id)
    ?.writes.find((w) => w.key === pin.key && w.expected_version + 1 === pin.version)?.value;
}

const holderState = (office: StoredOfficeAuthorityLocus): OfficeHolderState =>
  "holder_ref" in office
    ? { holder_ref: office.holder_ref }
    : "decision_body_ref" in office
      ? { decision_body_ref: office.decision_body_ref }
      : { vacant: true };

/** The holder an act brings in, with the player's own character resolved to who that is at this state (T5). */
function incomingOf(act: OfficeAct, activePc: string): OfficeHolderState {
  if (act.kind === "VACATE") return { vacant: true };
  if (act.player_character) return { holder_ref: activePc };
  if (act.holder_ref !== undefined) return { holder_ref: act.holder_ref };
  if (act.decision_body_ref !== undefined) return { decision_body_ref: act.decision_body_ref };
  return { vacant: true };
}

/** T5, from a record's own content: the player's words stand exactly when their own character takes the office. */
const acceptanceRefusal = (
  next: OfficeHolderState,
  activePc: string,
  acceptance: string | undefined,
): OfficeChangeRefusalReason | null =>
  "holder_ref" in next && next.holder_ref === activePc
    ? acceptance === undefined
      ? "PLAYER_ACCEPTANCE_REQUIRED"
      : null
    : acceptance === undefined
      ? null
      : "PLAYER_ACCEPTANCE_NOT_APPLICABLE";

/** T6: the citation of a change is decided by its record's own content; OFFICE-1's covers exactly what it always did. */
export const officeChangeRule = (r: OfficeHolderChange): SourceRef =>
  r.rules_relied_on.length === 0 ||
  "decision_body_ref" in r.previous ||
  "decision_body_ref" in r.next ||
  r.player_acceptance !== undefined
    ? GIP_OFFICE_RULING_RULE
    : GIP_OFFICE_CHANGE_RULE;

/** What the GM authored of one change, with the holder it brings in resolved: as its record keeps it. */
type Authored = Pick<OfficeHolderAct, "kind" | "statement" | "relies_on" | "ruling"> & {
  readonly next: OfficeHolderState;
  readonly player_acceptance?: string | undefined;
};

export const authoredOf = (r: OfficeHolderChange): Authored => ({
  kind: r.act,
  statement: r.statement,
  relies_on: r.rules_relied_on.map((x) => x.rule),
  ruling: r.ruling.statement,
  next: r.next,
  player_acceptance: r.player_acceptance,
});

const gmRuling = (statement: string): OfficeHolderChange["ruling"] => ({
  statement,
  authority: { role: "role.gm", permission: "permission.rule.adjudicate" },
});

/**
 * The office after the act and the record of it. Only the holder part moves; each relied-on rule's text is copied from the
 * office and never interpreted. A string is the reason the act does not fit the office as it stands.
 */
export function deriveOfficeChange(
  before: StoredOfficeAuthorityLocus,
  act: Authored,
  at: CanonicalTime,
  activePc: string,
):
  | { readonly office: StoredOfficeAuthorityLocus; readonly record: OfficeHolderChange }
  | OfficeChangeRefusalReason {
  const held = !("vacant" in before);
  if (act.kind === "APPOINT" && held) return "OFFICE_NOT_VACANT";
  if (act.kind !== "APPOINT" && !held) return "OFFICE_VACANT";
  // only a vacating leaves an office empty
  if ((act.kind === "VACATE") !== "vacant" in act.next) return "OFFICE_VACANT";
  if (act.kind === "REPLACE" && canonicalEqual(holderState(before), act.next)) return "SAME_HOLDER";
  const acceptance = acceptanceRefusal(act.next, activePc, act.player_acceptance);
  if (acceptance) return acceptance;
  const common: Record<string, unknown> = { ...before };
  delete common["holder_ref"];
  delete common["decision_body_ref"];
  delete common["vacant"];
  const office = StoredOfficeAuthorityLocusSchema.parse({ ...common, ...act.next });
  return {
    office,
    record: {
      institution_id: before.institution_id,
      office_id: before.office_id,
      act: act.kind,
      previous: holderState(before),
      next: holderState(office),
      statement: act.statement,
      rules_relied_on: act.relies_on.map((rule) => ({ rule, text: before[rule] })),
      ruling: gmRuling(act.ruling),
      ...(act.player_acceptance !== undefined ? { player_acceptance: act.player_acceptance } : {}),
      at,
    },
  };
}

/** The record of one founding, from the office as founded and what the GM authored; or why the player's words do not fit. */
export function deriveOfficeFounding(
  office: StoredOfficeAuthorityLocus,
  authored: Pick<OfficeFoundingAct, "statement" | "ruling" | "player_acceptance">,
  at: CanonicalTime,
  activePc: string,
): OfficeFounding | OfficeChangeRefusalReason {
  const holder = holderState(office);
  const acceptance = acceptanceRefusal(holder, activePc, authored.player_acceptance);
  if (acceptance) return acceptance;
  return {
    institution_id: office.institution_id,
    office_id: office.office_id,
    holder,
    statement: authored.statement,
    ruling: gmRuling(authored.ruling),
    ...(authored.player_acceptance !== undefined
      ? { player_acceptance: authored.player_acceptance }
      : {}),
    at,
  };
}

const REFUSALS: Record<OfficeChangeRefusalReason, string> = {
  OFFICE_NOT_ESTABLISHED:
    "no such office is established: check the ids with office-status, or found it with a FOUND act",
  OFFICE_ALREADY_EXISTS: "that office already exists: change its holder instead of founding it",
  INSTITUTION_NOT_ESTABLISHED:
    "no such institution is established: found it with its identity_label",
  NO_PLAYER_CHARACTER:
    "no player character is bound yet: bind one first; before play, the set-up commands make offices",
  PLAYER_CHARACTER_HOLDER:
    "the player's own character is not named by identifier: state player_character: true, with their own words in player_acceptance",
  PLAYER_ACCEPTANCE_REQUIRED:
    "the player's character takes an office only when the player accepts it: give their own words in player_acceptance",
  PLAYER_ACCEPTANCE_NOT_APPLICABLE:
    "player_acceptance is only for the player's own character taking an office: leave it out",
  INACTIVE_PLAYER_CHARACTER:
    "that person is a player character who is not the active one, and cannot take an office: name somebody else",
  OFFICE_VACANT: "the office is vacant: nobody holds it, so fill it with APPOINT",
  OFFICE_NOT_VACANT: "the office is held: change the holder with REPLACE or VACATE",
  SAME_HOLDER: "the named holder already holds the office: name somebody else",
  WORKSHOP_OFFICE:
    "a Workshop or P5 office does not change hands and its institution takes no new office: use another institution",
  CIVIC_SETUP_UNFINISHED:
    "the civic set-up that established this office is unfinished: finish it before the office changes hands",
  CIVIC_SETUP_INSTITUTION:
    "the civic set-up made that institution: found the office under another institution",
  NO_CANONICAL_TIME: "no canonical temporal basis is established: establish canonical time first",
};

/** The founding record of one office, by its exact key; undefined for an office established before play. */
export const officeFoundingOf = (
  store: Pick<CampaignStore, "getFact">,
  institutionId: string,
  officeId: string,
): OfficeFounding | undefined =>
  OfficeFoundingSchema.safeParse(
    store.getFact(gipOfficeFoundingKey(institutionId, officeId))?.value,
  ).data;

/** The active player character the binding names, or undefined before play. */
export const activePcOf = (binding: unknown): string | undefined => {
  const bound = PlayerCharacterBindingSchema.safeParse(binding);
  return bound.success ? bound.data.active_pc.entity_id : undefined;
};

/** T5: an inactive player character is never brought in. Judged against the facts of that moment, never again on open. */
const inactivePc = (state: OfficeState, next: OfficeHolderState, activePc: string) => {
  const ref = "holder_ref" in next ? next.holder_ref : undefined;
  return ref !== undefined && ref !== activePc && state.facts.has(pcExistenceContractKey(ref));
};

/** A Workshop or P5 office, or an institution of one: the fixed names, and whatever an adopted Charter names. */
function workshops(
  state: OfficeState,
  value: { readonly institution_id: string },
  named: (read: WorkshopCharter) => boolean,
): boolean {
  if ((WORKSHOP_OFFICE_INSTITUTIONS as readonly string[]).includes(value.institution_id))
    return true;
  const charter = state.facts.get(workshopCharterKey(state.campaign_id));
  if (!charter) return false;
  const read = WorkshopCharterSchema.safeParse(charter.value);
  // a charter this build cannot read names nothing it can rule out
  return !read.success || named(read.data);
}

/** Which offices are outside a change whatever the act says (point reads only). */
function outOfReach(
  state: OfficeState,
  office: OwnerFact,
  value: StoredOfficeAuthorityLocus,
): OfficeChangeRefusalReason | null {
  const named = (c: WorkshopCharter) => [c.office.key, c.attendant_post.key].includes(office.key);
  if (workshops(state, value, named)) return "WORKSHOP_OFFICE";
  if (
    office.provenance.group_id ===
      civicStageSlot(state.campaign_id, CIVIC_P0_STAGE_OFFICE_SLOT_KEY).group_id &&
    !state.facts.has(civicInitialCompetenceKey(value.institution_id, value.office_id))
  )
    return "CIVIC_SETUP_UNFINISHED";
  return null;
}

/** What one change is judged against: exact keys only, never a listing. */
export type OfficeState = {
  readonly campaign_id: string;
  readonly facts: Pick<CampaignState["facts"], "get" | "has">;
};

/** The committed facts of an open campaign, read one key at a time. */
export const officeStateOf = (store: Pick<CampaignStore, "getFact" | "head">): OfficeState => ({
  campaign_id: store.head().campaign_id,
  facts: {
    get: (key: string) => store.getFact(key),
    has: (key: string) => store.getFact(key) !== undefined,
  },
});

/**
 * The exact pins of one group: the office at its version (for a founding, its institution), canonical time and the active
 * character binding.
 */
function pinsOf(state: OfficeState, firstKey: string) {
  const facts = [firstKey, TEMPORAL_STATE_KEY, PLAYER_CHARACTER_BINDING_KEY].map((key) => ({
    key,
    fact: state.facts.get(key),
  }));
  return {
    reads: facts.map(({ key, fact }) => ({ key, version: fact?.version ?? 0 })),
    depends_on: facts.flatMap(({ fact }) => (fact ? [fact.provenance.group_id] : [])),
  };
}

/** The office one change starts from, or why it cannot start. */
function changeable(
  state: OfficeState,
  institutionId: string,
  officeId: string,
  next: OfficeHolderState,
):
  | Rejection
  | {
      readonly fact: OwnerFact;
      readonly value: StoredOfficeAuthorityLocus;
      readonly at: CanonicalTime;
      readonly activePc: string;
    } {
  const key = gipOfficeAuthorityLocusKey(institutionId, officeId);
  const fact = state.facts.get(key);
  const value = StoredOfficeAuthorityLocusSchema.safeParse(fact?.value);
  if (
    !fact ||
    fact.owner !== OWNER_GIP ||
    !value.success ||
    value.data.institution_id !== institutionId ||
    value.data.office_id !== officeId
  )
    return refused("OFFICE_NOT_ESTABLISHED", key);
  const activePc = activePcOf(state.facts.get(PLAYER_CHARACTER_BINDING_KEY)?.value);
  if (activePc === undefined) return refused("NO_PLAYER_CHARACTER", key);
  if (inactivePc(state, next, activePc)) return refused("INACTIVE_PLAYER_CHARACTER", key);
  const out = outOfReach(state, fact, value.data);
  if (out) return refused(out, key);
  const temporal = TemporalStateSchema.safeParse(state.facts.get(TEMPORAL_STATE_KEY)?.value);
  if (!temporal.success) return refused("NO_CANONICAL_TIME", key);
  return { fact, value: value.data, at: temporal.data.canonical_time, activePc };
}

type Write = CommitGroup["writes"][number];

/** Admission of the one change group (office, then record), from (group, state) alone. */
export function officeChangeCheck(group: CommitGroup, state: OfficeState): Rejection | null {
  const [office, record] = group.writes as [Write, Write];
  const bad = (message: string) => reject("REFERENCE_INVALID", message, { key: office.key });
  const miscited = () =>
    bad("a change to an office is committed under the change citation, not the establishment's");
  if (![GIP_OFFICE_CHANGE_RULE, GIP_OFFICE_RULING_RULE].some((r) => canonicalEqual(group.rule, r)))
    return miscited();
  const stated = OfficeHolderChangeSchema.safeParse(record.value);
  if (!stated.success)
    return reject("VALUE_INVALID", "the change record violates its contract", { key: record.key });
  if (!canonicalEqual(group.rule, officeChangeRule(stated.data))) return miscited();
  const { institution_id, office_id } = stated.data;
  if (
    office.key !== gipOfficeAuthorityLocusKey(institution_id, office_id) ||
    record.key !==
      gipOfficeHolderChangeKey(institution_id, office_id, office.expected_version + 1) ||
    record.expected_version !== 0
  )
    return bad("a change record is created once, at the office version the change produces");
  const authored = authoredOf(stated.data);
  const from = changeable(state, institution_id, office_id, authored.next);
  if (isRejection(from)) return from;
  const derived = deriveOfficeChange(from.value, authored, from.at, from.activePc);
  if (typeof derived === "string") return refused(derived, office.key);
  if (
    !canonicalEqual(office.value, derived.office) ||
    !canonicalEqual(record.value, derived.record)
  )
    return bad(
      "a change moves only the holder, and its record states exactly that change, the office's own rule text and the current canonical time",
    );
  if (
    office.unit !== null ||
    record.unit !== null ||
    office.basis !== from.fact.basis ||
    office.secrecy !== from.fact.secrecy ||
    record.secrecy !== from.fact.secrecy
  )
    return reject("VALUE_INVALID", "a change keeps the office's basis and secrecy", {
      key: office.key,
    });
  const pins = pinsOf(state, office.key);
  if (
    !canonicalEqual(group.reads, pins.reads) ||
    !canonicalEqual(group.depends_on, pins.depends_on)
  )
    return bad(
      "a change pins exactly the office, canonical time and the active character binding, each at its current version",
    );
  return null;
}

/**
 * T9 and T5 for a founding, everything but who the institution is: an office that does not exist yet, in play, for a holder who
 * may take it, outside the set-up machinery. Gives the time and the active character it was judged at.
 */
function foundable(
  state: OfficeState,
  institutionId: string,
  officeId: string,
  holder: OfficeHolderState,
): Rejection | { readonly at: CanonicalTime; readonly activePc: string } {
  const key = gipOfficeAuthorityLocusKey(institutionId, officeId);
  if (state.facts.has(key)) return refused("OFFICE_ALREADY_EXISTS", key);
  const activePc = activePcOf(state.facts.get(PLAYER_CHARACTER_BINDING_KEY)?.value);
  if (activePc === undefined) return refused("NO_PLAYER_CHARACTER", key);
  if (inactivePc(state, holder, activePc)) return refused("INACTIVE_PLAYER_CHARACTER", key);
  // a Charter is adopted only with its office and post under the institution it names, so that one key says which is its own
  const namesIt = (c: WorkshopCharter) =>
    c.institution.key === gipInstitutionIdentityKey(institutionId);
  if (workshops(state, { institution_id: institutionId }, namesIt))
    return refused("WORKSHOP_OFFICE", key);
  if (
    state.facts.get(gipInstitutionIdentityKey(institutionId))?.provenance.group_id ===
    civicStageSlot(state.campaign_id, CIVIC_P0_STAGE_INSTITUTION_SLOT_KEY).group_id
  )
    return refused("CIVIC_SETUP_INSTITUTION", key);
  const temporal = TemporalStateSchema.safeParse(state.facts.get(TEMPORAL_STATE_KEY)?.value);
  if (!temporal.success) return refused("NO_CANONICAL_TIME", key);
  return { at: temporal.data.canonical_time, activePc };
}

/** The office a FOUND act states, holding who it says: an unstated rule says so in words, and nothing else is invented. */
const foundedOffice = (
  act: OfficeFoundingAct,
  holder: OfficeHolderState,
): StoredOfficeAuthorityLocus =>
  StoredOfficeAuthorityLocusSchema.parse({
    institution_id: act.institution_id,
    office_id: act.office_id,
    authority_source_ref: FOUNDED_OFFICE_AUTHORITY_SOURCE,
    competence_scope: act.competence_scope,
    powers: act.powers ?? [],
    duties: act.duties ?? [],
    selection_rule: act.selection_rule ?? UNSTATED_OFFICE_RULE,
    succession_rule: act.succession_rule ?? UNSTATED_OFFICE_RULE,
    removal_rule: act.removal_rule ?? UNSTATED_OFFICE_RULE,
    ...holder,
  });

/**
 * The whole act, judged before its first write (T2): the office and record it would make, whether or not its institution is
 * there yet; or why it cannot be. Writes nothing.
 */
export function judgeOfficeFounding(
  state: OfficeState,
  act: OfficeFoundingAct,
): Rejection | { readonly office: StoredOfficeAuthorityLocus; readonly record: OfficeFounding } {
  const key = gipOfficeAuthorityLocusKey(act.institution_id, act.office_id);
  const activePc = activePcOf(state.facts.get(PLAYER_CHARACTER_BINDING_KEY)?.value);
  const holder = incomingOf(act, activePc ?? "");
  const from = foundable(state, act.institution_id, act.office_id, holder);
  if ("code" in from) return from;
  if (act.holder_ref === from.activePc) return refused("PLAYER_CHARACTER_HOLDER", key);
  const office = foundedOffice(act, holder);
  const record = deriveOfficeFounding(office, act, from.at, from.activePc);
  return typeof record === "string" ? refused(record, key) : { office, record };
}

/** Admission of the one founding group (office at version 1, then its record), from (group, state) alone. */
export function officeFoundingCheck(group: CommitGroup, state: OfficeState): Rejection | null {
  const [office, record] = group.writes as [Write, Write];
  const bad = (message: string) => reject("REFERENCE_INVALID", message, { key: office.key });
  if (!canonicalEqual(group.rule, GIP_OFFICE_RULING_RULE))
    return bad("an office is founded during play under the GM-ruling citation");
  const stated = OfficeFoundingSchema.safeParse(record.value);
  const value = StoredOfficeAuthorityLocusSchema.safeParse(office.value);
  if (!stated.success || !value.success)
    return reject("VALUE_INVALID", "the founded office or its record violates its contract", {
      key: record.key,
    });
  const { institution_id, office_id, authority_source_ref } = value.data;
  if (
    office.key !== gipOfficeAuthorityLocusKey(institution_id, office_id) ||
    record.key !== gipOfficeFoundingKey(institution_id, office_id) ||
    office.expected_version !== 0 ||
    record.expected_version !== 0 ||
    authority_source_ref !== FOUNDED_OFFICE_AUTHORITY_SOURCE
  )
    return bad("an office is founded once, at its own key, with its one founding record");
  const from = foundable(state, institution_id, office_id, holderState(value.data));
  if ("code" in from) return from;
  const identityKey = gipInstitutionIdentityKey(institution_id);
  const identity = state.facts.get(identityKey);
  const named = InstitutionIdentitySchema.safeParse(identity?.value);
  if (
    identity?.owner !== OWNER_GIP ||
    !named.success ||
    named.data.institution_id !== institution_id
  )
    return refused("INSTITUTION_NOT_ESTABLISHED", office.key);
  const derived = deriveOfficeFounding(
    value.data,
    {
      statement: stated.data.statement,
      ruling: stated.data.ruling.statement,
      player_acceptance: stated.data.player_acceptance,
    },
    from.at,
    from.activePc,
  );
  if (typeof derived === "string") return refused(derived, office.key);
  if (!canonicalEqual(record.value, derived))
    return bad("a founding record states exactly the office's first holder and the current time");
  if (
    office.unit !== null ||
    record.unit !== null ||
    office.basis !== record.basis ||
    office.secrecy !== record.secrecy
  )
    return reject("VALUE_INVALID", "a founding writes one basis and secrecy on both", {
      key: office.key,
    });
  const pins = pinsOf(state, identityKey);
  if (
    !canonicalEqual(group.reads, pins.reads) ||
    !canonicalEqual(group.depends_on, pins.depends_on)
  )
    return bad(
      "a founding pins exactly the institution, canonical time and the active character binding, each at its current version",
    );
  return null;
}

/** One GIP write of a change or founding group: every GIP kind has the one owner and facet. */
function writeOf(
  key: string,
  value: unknown,
  basis: string,
  secrecy: Write["secrecy"],
  expected_version: number,
): Write {
  const { owner, facet } = factKind("gip_office_holder_change");
  const stated = value as Write["value"];
  return { key, owner, facet, value: stated, unit: null, basis, secrecy, expected_version };
}

function groupOf(
  state: OfficeState,
  p: Publication,
  rule: SourceRef,
  pinned: string,
  writes: Write[],
): CommitGroup {
  const { owner, facet } = factKind("gip_office_holder_change");
  const { group_id, intent_id, cause } = p;
  const authority = { ...CANON_WRITE_AUTHORITY };
  return {
    campaign_id: state.campaign_id,
    group_id,
    intent_id,
    owner,
    facet,
    cause,
    rule,
    authority,
    ...pinsOf(state, pinned),
    writes,
  };
}

/** The group one act would commit at this state, already judged; or why it is refused. Writes nothing. */
export function planOfficeChange(
  state: OfficeState,
  p: Publication,
  act: OfficeAct,
): CommitGroup | Rejection {
  if (act.kind === "FOUND") {
    const judged = judgeOfficeFounding(state, act);
    if ("code" in judged) return judged;
    const key = gipOfficeAuthorityLocusKey(act.institution_id, act.office_id);
    const foundingKey = gipOfficeFoundingKey(act.institution_id, act.office_id);
    const identityKey = gipInstitutionIdentityKey(act.institution_id);
    const group = groupOf(state, p, GIP_OFFICE_RULING_RULE, identityKey, [
      writeOf(key, judged.office, p.basis, p.secrecy, 0),
      writeOf(foundingKey, judged.record, p.basis, p.secrecy, 0),
    ]);
    return officeFoundingCheck(group, state) ?? group;
  }
  const activePc = activePcOf(state.facts.get(PLAYER_CHARACTER_BINDING_KEY)?.value);
  const next = incomingOf(act, activePc ?? "");
  const from = changeable(state, act.institution_id, act.office_id, next);
  if (isRejection(from)) return from;
  if (act.kind !== "VACATE" && act.holder_ref === from.activePc)
    return refused("PLAYER_CHARACTER_HOLDER", from.fact.key);
  const derived = deriveOfficeChange(
    from.value,
    { ...act, next, player_acceptance: act.kind === "VACATE" ? undefined : act.player_acceptance },
    from.at,
    from.activePc,
  );
  if (typeof derived === "string") return refused(derived, from.fact.key);
  const { secrecy, basis, version, key } = from.fact;
  const recordKey = gipOfficeHolderChangeKey(act.institution_id, act.office_id, version + 1);
  const group = groupOf(state, p, officeChangeRule(derived.record), key, [
    writeOf(key, derived.office, basis, secrecy, version),
    writeOf(recordKey, derived.record, p.basis, secrecy, 0),
  ]);
  return officeChangeCheck(group, state) ?? group;
}

/** Whether a record states the holder the act names: the player's character is named by the words it came with. */
function namesHolder(
  stated: OfficeHolderState,
  acceptance: string | undefined,
  act: Exclude<OfficeAct, { kind: "VACATE" }>,
): boolean {
  if (acceptance !== act.player_acceptance) return false;
  if (act.player_character) return "holder_ref" in stated;
  return canonicalEqual(stated, incomingOf(act, ""));
}

/** Whether a committed group records exactly this act: what makes presenting one file again a read-back and not a second change. */
export function groupRecordsAct(group: CommitGroup, act: OfficeAct): boolean {
  if (act.kind === "FOUND") {
    const record = OfficeFoundingSchema.safeParse(group.writes[1]?.value);
    return (
      record.success &&
      record.data.statement === act.statement &&
      record.data.ruling.statement === act.ruling &&
      namesHolder(record.data.holder, record.data.player_acceptance, act) &&
      canonicalEqual(group.writes[0]!.value, foundedOffice(act, record.data.holder))
    );
  }
  const record = OfficeHolderChangeSchema.safeParse(group.writes[1]?.value);
  if (!record.success) return false;
  const was = authoredOf(record.data);
  return (
    record.data.institution_id === act.institution_id &&
    record.data.office_id === act.office_id &&
    was.kind === act.kind &&
    was.statement === act.statement &&
    was.ruling === act.ruling &&
    canonicalEqual(was.relies_on, act.relies_on) &&
    (act.kind === "VACATE" || namesHolder(was.next, was.player_acceptance, act))
  );
}

/**
 * Whether a committed group was published exactly as this is (audit finding 6): the same group, cause and record basis. A founding
 * takes its secrecy from the publication too; a change keeps the office's own and ignores the caller's.
 */
export function publishedAs(group: CommitGroup, p: Publication, act: OfficeAct): boolean {
  const record = group.writes[1];
  return (
    group.group_id === p.group_id &&
    group.cause === p.cause &&
    record?.basis === p.basis &&
    (act.kind !== "FOUND" || record.secrecy === p.secrecy)
  );
}
