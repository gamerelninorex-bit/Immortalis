import {
  FACET_MILITARY_FORMATION,
  MilitaryFormationSchema,
  OWNER_MILITARY,
  PopulationCommitmentRegisterSchema,
  militaryFormationKey,
  populationCommitmentKey,
  type CommitGroup,
  type MilitaryFormation,
} from "@immortalis/contracts";
import type { CampaignState } from "../commit/campaign-core.ts";
import { canonicalEqual } from "../hash.ts";
import { isRejection, reject, requirePrerequisite, type Rejection } from "../owners/rejection.ts";
import { firstHeld } from "./capture.ts";
import { firstRecordedDead } from "./loss.ts";

/**
 * FORCE-1a — the Military owner's whole rule (WS-009 §§3, 5, 7 with MA-1; brief revision 2, T1, T4, T5, T6). Live admission and strict
 * replay call the same pure function on the state each group is judged against. A formation changes in exactly four ways:
 *
 *  MUSTER     one new formation whose members are exactly the units Population's register claims for it, read AS-OF-NOW;
 *  DETACH     part of a formation's own members becomes a new formation beneath it; the parent keeps the remainder;
 *  RECOMBINE  a detachment with none of its own returns every member to its parent and is retired;
 *  DISBAND    the mustered formation, with no detachment left, is retired. Population releases its people afterwards.
 *
 * The next values are derived here from the committed ones and compared whole, so no unit can be added, lost or held twice, and nothing
 * but these changes is representable. Detaching and recombining touch no Population fact.
 *
 * FORCE-2a: a person recorded dead joins no new formation, whether or not Population has counted the death. They stay on the roster they
 * died on, so recombining and disbanding, which only return or end what already stands, are never refused for them. FORCE-2b: the same
 * holds, in both halves, for a person who is held captive.
 */
export const COMMITTER = { owner: OWNER_MILITARY, facet: FACET_MILITARY_FORMATION } as const;

const sorted = (ids: readonly string[]): string[] => [...ids].sort();
const without = (ids: readonly string[], gone: readonly string[]): string[] => {
  const g = new Set(gone);
  return ids.filter((id) => !g.has(id));
};

/** The parent after `child` is detached from it. */
export const afterDetach = (
  parent: MilitaryFormation,
  child: Pick<MilitaryFormation, "formation_id" | "members">,
): MilitaryFormation => ({
  ...parent,
  members: without(parent.members, child.members),
  children: sorted([...parent.children, child.formation_id]),
});

/** The parent after `child` returns to it. */
export const afterRecombine = (
  parent: MilitaryFormation,
  child: MilitaryFormation,
): MilitaryFormation => ({
  ...parent,
  members: sorted([...parent.members, ...child.members]),
  children: without(parent.children, [child.formation_id]),
});

export const retired = (f: MilitaryFormation): MilitaryFormation => ({
  ...f,
  status: "RETIRED",
  members: [],
  children: [],
});

const topology = (reason: string, message: string) =>
  reject("CLAIM_INCOMPATIBLE", message, { reason });

/** FORCE-2a T4, FORCE-2b C5: nobody recorded dead, and nobody held, is taken into a formation that did not already hold them. */
function unableToJoin(state: CampaignState, f: MilitaryFormation): Rejection | null {
  const people = [state.facts, f.commitment.ledger_id, f.members] as const;
  const dead = firstRecordedDead(...people);
  if (dead !== undefined)
    return reject("CLAIM_INCOMPATIBLE", "a person recorded dead joins no new formation", {
      reason: "UNIT_DEAD",
      unit_id: dead,
    });
  const held = firstHeld(...people);
  return held === undefined
    ? null
    : reject("CLAIM_INCOMPATIBLE", `${held} is held captive and joins no new formation`, {
        reason: "UNIT_HELD",
        unit_id: held,
      });
}

function musterCheck(
  group: CommitGroup,
  state: CampaignState,
  f: MilitaryFormation,
): Rejection | null {
  const { ledger_id, register_version } = f.commitment;
  const held = requirePrerequisite(
    group,
    state,
    populationCommitmentKey(ledger_id),
    "Population's register of commitments",
  );
  if (isRejection(held)) return held;
  const claim = PopulationCommitmentRegisterSchema.parse(held.fact.value).commitments.find(
    (c) => c.formation_id === f.formation_id,
  );
  if (!claim)
    return reject(
      "PREREQUISITE_MISSING",
      "Population has registered no commitment for this formation: membership never comes first",
      { reason: "NO_COMMITMENT" },
    );
  return register_version === held.fact.version && canonicalEqual(f.members, claim.unit_ids)
    ? unableToJoin(state, f)
    : reject(
        "REFERENCE_INVALID",
        "a mustered formation holds exactly the units its commitment claims, at the register version it read",
      );
}

export function militaryGroupCheck(group: CommitGroup, state: CampaignState): Rejection | null {
  const next: MilitaryFormation[] = [];
  const prior = new Map<string, MilitaryFormation>();
  for (const w of group.writes) {
    const f = MilitaryFormationSchema.safeParse(w.value);
    if (!f.success) return reject("VALUE_INVALID", "not a lawful formation record", { key: w.key });
    if (w.key !== militaryFormationKey(f.data.formation_id))
      return reject("KEY_NOT_ADMITTED", "a formation is at its own identifier's key", {
        key: w.key,
      });
    next.push(f.data);
    if (!state.facts.has(w.key)) continue;
    const held = requirePrerequisite(group, state, w.key, "the formation it changes");
    if (isRejection(held)) return held;
    prior.set(f.data.formation_id, MilitaryFormationSchema.parse(held.fact.value));
  }
  const was = (f: MilitaryFormation) => prior.get(f.formation_id);
  if ([...prior.values()].some((f) => f.status === "RETIRED"))
    return topology("FORMATION_RETIRED", "a retired formation never changes or returns");
  const refused = topology(
    "NOT_A_FORMATION_CHANGE",
    "a formation is mustered, detached, recombined with its parent or disbanded, and changes in no other way",
  );

  if (next.length === 1) {
    const f = next[0]!;
    const before = was(f);
    if (!before)
      return f.parent === null && f.status === "ACTIVE" && f.children.length === 0
        ? musterCheck(group, state, f)
        : refused;
    if (!canonicalEqual(f, retired(before)) || before.parent !== null) return refused;
    return before.children.length === 0
      ? null
      : topology("DETACHMENTS_REMAIN", "a formation recombines its detachments before it disbands");
  }

  const child = next.find(
    (f) => f.parent !== null && next.some((p) => p.formation_id === f.parent),
  );
  const parent = child && next.find((f) => f.formation_id === child.parent);
  const parentWas = parent && was(parent);
  if (next.length !== 2 || !child || !parent || !parentWas) return refused;
  const childWas = was(child);
  if (!childWas) {
    const lawful =
      child.status === "ACTIVE" &&
      child.children.length === 0 &&
      child.members.length > 0 &&
      without(child.members, parentWas.members).length === 0 &&
      canonicalEqual(child.commitment, parentWas.commitment) &&
      canonicalEqual(parent, afterDetach(parentWas, child));
    return lawful
      ? unableToJoin(state, child)
      : topology(
          "UNITS_NOT_CONSERVED",
          "a detachment takes units its parent itself holds, and the parent keeps exactly the rest",
        );
  }
  if (childWas.children.length > 0)
    return topology("DETACHMENTS_REMAIN", "a formation recombines its own detachments first");
  return canonicalEqual(child, retired(childWas)) &&
    canonicalEqual(parent, afterRecombine(parentWas, childWas))
    ? null
    : topology("UNITS_NOT_CONSERVED", "a recombined formation returns every unit to its parent");
}
