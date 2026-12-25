import {
  CANON_WRITE_AUTHORITY,
  OWNER_GIP,
  OfficeHolderChangeSchema,
  PLAYER_CHARACTER_BINDING_KEY,
  PlayerCharacterBindingSchema,
  StoredOfficeAuthorityLocusSchema,
  TEMPORAL_STATE_KEY,
  TemporalStateSchema,
  CIVIC_P0_STAGE_OFFICE_SLOT_KEY,
  civicInitialCompetenceKey,
  gipOfficeAuthorityLocusKey,
  gipOfficeHolderChangeKey,
  pcExistenceContractKey,
  type CanonicalTime,
  type CommitGroup,
  type OfficeAct,
  type OfficeHolderChange,
  type OfficeHolderState,
  type OwnerFact,
  type Publication,
  type StoredOfficeAuthorityLocus,
} from "@immortalis/contracts";
import {
  WorkshopCharterSchema,
  workshopCharterKey,
} from "../../../contracts/src/workshop-opening.ts";
import type { CampaignState } from "../commit/campaign-core.ts";
import { canonicalEqual } from "../hash.ts";
import { civicStageSlot } from "../initial-setup/civic-verify.ts";
import { GIP_OFFICE_CHANGE_RULE, factKind } from "../owners/registry.ts";
import { isRejection, reject, type Rejection } from "../owners/rejection.ts";
import type { CampaignStore } from "../persistence/store.ts";

/**
 * OFFICE-1 — the one way an established office changes hands: the office moves from version n to n+1, and one record of the
 * change is created beside it, in one group. Everything here is a function of committed state. Admission derives both values and
 * compares them whole; load-time verification (integrity.ts) walks the same derivation back to the establishment. No scan.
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
  | "NO_PLAYER_CHARACTER"
  | "DECISION_BODY_OFFICE"
  | "PLAYER_CHARACTER_HOLDER"
  | "OFFICE_VACANT"
  | "OFFICE_NOT_VACANT"
  | "SAME_HOLDER"
  | "WORKSHOP_OFFICE"
  | "CIVIC_SETUP_UNFINISHED"
  | "NO_CANONICAL_TIME";

const refuse = (reason: OfficeChangeRefusalReason, message: string, key: string): Rejection =>
  reject("REFERENCE_INVALID", message, { key, reason });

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
  "holder_ref" in office ? { holder_ref: office.holder_ref } : { vacant: true };

/** What the GM authored of one change, as an act states it and as its record keeps it. */
type Authored = Pick<OfficeAct, "kind" | "statement" | "relies_on" | "ruling"> & {
  readonly holder_ref?: string | undefined;
};

export const authoredOf = (r: OfficeHolderChange): Authored => ({
  kind: r.act,
  statement: r.statement,
  relies_on: r.rules_relied_on.map((x) => x.rule),
  ruling: r.ruling.statement,
  holder_ref: "holder_ref" in r.next ? r.next.holder_ref : undefined,
});

/**
 * The office after the act and the record of it. Only the holder part moves; each relied-on rule's text is copied from the
 * office and never interpreted. A string is the reason the act does not fit the office as it stands.
 */
export function deriveOfficeChange(
  before: StoredOfficeAuthorityLocus,
  act: Authored,
  at: CanonicalTime,
):
  | { readonly office: StoredOfficeAuthorityLocus; readonly record: OfficeHolderChange }
  | OfficeChangeRefusalReason {
  if ("decision_body_ref" in before) return "DECISION_BODY_OFFICE";
  const held = "holder_ref" in before;
  if (act.kind === "APPOINT" && held) return "OFFICE_NOT_VACANT";
  if (act.kind !== "APPOINT" && !held) return "OFFICE_VACANT";
  if (held && act.kind === "REPLACE" && act.holder_ref === before.holder_ref) return "SAME_HOLDER";
  const common: Record<string, unknown> = { ...before };
  delete common["holder_ref"];
  delete common["vacant"];
  const office = StoredOfficeAuthorityLocusSchema.parse(
    act.kind === "VACATE" ? { ...common, vacant: true } : { ...common, holder_ref: act.holder_ref },
  );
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
      ruling: {
        statement: act.ruling,
        authority: { role: "role.gm", permission: "permission.rule.adjudicate" },
      },
      at,
    },
  };
}

const REFUSALS: Record<OfficeChangeRefusalReason, string> = {
  OFFICE_NOT_ESTABLISHED: "no such office is established",
  NO_PLAYER_CHARACTER:
    "an office changes hands only once a player character is bound: setting up and changing are kept apart",
  DECISION_BODY_OFFICE: "an office held by a decision body does not change hands here",
  PLAYER_CHARACTER_HOLDER:
    "a current or former player character is never appointed to or removed from an office",
  OFFICE_VACANT: "the office is vacant: nobody holds it",
  OFFICE_NOT_VACANT: "the office is held: only a vacant office is appointed to",
  SAME_HOLDER: "the named holder already holds the office",
  WORKSHOP_OFFICE: "a Workshop or P5 office does not change hands",
  CIVIC_SETUP_UNFINISHED:
    "the civic set-up that established this office is unfinished: finish it before the office changes hands",
  NO_CANONICAL_TIME: "no canonical temporal basis is established",
};

/** Which offices and people are outside this slice whatever the act says (point reads only). */
function outOfReach(
  state: OfficeState,
  office: OwnerFact,
  value: StoredOfficeAuthorityLocus,
  incoming: string | undefined,
): OfficeChangeRefusalReason | null {
  const bound = PlayerCharacterBindingSchema.safeParse(
    state.facts.get(PLAYER_CHARACTER_BINDING_KEY)?.value,
  );
  if (!bound.success) return "NO_PLAYER_CHARACTER";
  if ("decision_body_ref" in value) return "DECISION_BODY_OFFICE";
  const outgoing = "holder_ref" in value ? value.holder_ref : undefined;
  const playerCharacter = (ref: string | undefined) =>
    ref !== undefined &&
    (ref === bound.data.active_pc.entity_id || state.facts.has(pcExistenceContractKey(ref)));
  if ([outgoing, incoming].some(playerCharacter)) return "PLAYER_CHARACTER_HOLDER";
  if ((WORKSHOP_OFFICE_INSTITUTIONS as readonly string[]).includes(value.institution_id))
    return "WORKSHOP_OFFICE";
  const charter = state.facts.get(workshopCharterKey(state.campaign_id));
  if (charter) {
    const named = WorkshopCharterSchema.safeParse(charter.value);
    // a charter this build cannot read names nothing it can rule out
    if (
      !named.success ||
      [named.data.office.key, named.data.attendant_post.key].includes(office.key)
    )
      return "WORKSHOP_OFFICE";
  }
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

/** The exact pins of one change: the office at its version, canonical time and the active character binding. */
function pinsOf(state: OfficeState, officeKey: string) {
  const facts = [officeKey, TEMPORAL_STATE_KEY, PLAYER_CHARACTER_BINDING_KEY].map((key) => ({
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
  incoming: string | undefined,
):
  | Rejection
  | {
      readonly fact: OwnerFact;
      readonly value: StoredOfficeAuthorityLocus;
      readonly at: CanonicalTime;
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
    return refuse("OFFICE_NOT_ESTABLISHED", REFUSALS.OFFICE_NOT_ESTABLISHED, key);
  const out = outOfReach(state, fact, value.data, incoming);
  if (out) return refuse(out, REFUSALS[out], key);
  const temporal = TemporalStateSchema.safeParse(state.facts.get(TEMPORAL_STATE_KEY)?.value);
  if (!temporal.success) return refuse("NO_CANONICAL_TIME", REFUSALS.NO_CANONICAL_TIME, key);
  return { fact, value: value.data, at: temporal.data.canonical_time };
}

/** Admission of the one change group (office, then record), from (group, state) alone. */
export function officeChangeCheck(group: CommitGroup, state: OfficeState): Rejection | null {
  const [office, record] = group.writes as [
    CommitGroup["writes"][number],
    CommitGroup["writes"][number],
  ];
  const bad = (message: string) => reject("REFERENCE_INVALID", message, { key: office.key });
  if (!canonicalEqual(group.rule, GIP_OFFICE_CHANGE_RULE))
    return bad(
      "a change to an office is committed under the change citation, not the establishment's",
    );
  const stated = OfficeHolderChangeSchema.safeParse(record.value);
  if (!stated.success)
    return reject("VALUE_INVALID", "the change record violates its contract", { key: record.key });
  const { institution_id, office_id } = stated.data;
  if (
    office.key !== gipOfficeAuthorityLocusKey(institution_id, office_id) ||
    record.key !==
      gipOfficeHolderChangeKey(institution_id, office_id, office.expected_version + 1) ||
    record.expected_version !== 0
  )
    return bad("a change record is created once, at the office version the change produces");
  const authored = authoredOf(stated.data);
  const from = changeable(state, institution_id, office_id, authored.holder_ref);
  if (isRejection(from)) return from;
  const derived = deriveOfficeChange(from.value, authored, from.at);
  if (typeof derived === "string") return refuse(derived, REFUSALS[derived], office.key);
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

/** The group one act would commit at this state, already judged; or why it is refused. Writes nothing. */
export function planOfficeChange(
  state: OfficeState,
  p: Publication,
  act: OfficeAct,
): CommitGroup | Rejection {
  const incoming = act.kind === "VACATE" ? undefined : act.holder_ref;
  const from = changeable(state, act.institution_id, act.office_id, incoming);
  if (isRejection(from)) return from;
  const derived = deriveOfficeChange(from.value, { ...act, holder_ref: incoming }, from.at);
  if (typeof derived === "string") return refuse(derived, REFUSALS[derived], from.fact.key);
  const kind = factKind("gip_office_holder_change");
  const write = (key: string, value: unknown, basis: string, expected_version: number) => ({
    key,
    owner: kind.owner,
    facet: kind.facet,
    value: value as CommitGroup["writes"][number]["value"],
    unit: null,
    basis,
    secrecy: from.fact.secrecy,
    expected_version,
  });
  const group: CommitGroup = {
    campaign_id: state.campaign_id,
    group_id: p.group_id,
    intent_id: p.intent_id,
    owner: kind.owner,
    facet: kind.facet,
    cause: p.cause,
    rule: GIP_OFFICE_CHANGE_RULE,
    authority: { ...CANON_WRITE_AUTHORITY },
    ...pinsOf(state, from.fact.key),
    writes: [
      write(from.fact.key, derived.office, from.fact.basis, from.fact.version),
      write(
        gipOfficeHolderChangeKey(act.institution_id, act.office_id, from.fact.version + 1),
        derived.record,
        p.basis,
        0,
      ),
    ],
  };
  return officeChangeCheck(group, state) ?? group;
}

/** Whether a committed group records exactly this act: what makes presenting one file again a read-back and not a second change. */
export function groupRecordsAct(group: CommitGroup, act: OfficeAct): boolean {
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
    was.holder_ref === (act.kind === "VACATE" ? undefined : act.holder_ref)
  );
}
