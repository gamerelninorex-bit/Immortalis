import {
  FORMATION_NOT_MODELLED,
  MilitaryFormationSchema,
  PopulationBasisSchema,
  militaryFormationKey,
  populationLedgerKey,
  lossEnvelopeId,
  personCustodyKey,
  type CanonicalTime,
  type MilitaryFormation,
  type PersonCustody,
} from "@immortalis/contracts";
import type { CampaignStore } from "../persistence/store.ts";
import { readPopulationCommitments } from "../population/commitment.ts";
import { captureEvents, heldNow } from "./capture.ts";
import { forceEvents, rejoinedThrough } from "./loss.ts";

/**
 * One recorded member as Population holds it now; `presence` is null when the ledger no longer holds the unit. `death` says whether the
 * GM ruled this person dead, and whether Population has counted it: a death is on record from the ruling, not from the count. `held` says
 * whether World-State holds them captive now; Population still counts a captive where they lived, so `presence` does not.
 */
export interface FormationMemberNow {
  readonly unit_id: string;
  readonly presence: string | null;
  readonly death: "COUNTED" | "UNCOUNTED" | null;
  readonly held: boolean;
}

/** One death ruled against this formation's own identifier, whatever has become of the formation since. */
export interface FormationDeath {
  readonly unit_id: string;
  readonly event_id: string;
  readonly statement: string;
  readonly at: CanonicalTime;
  readonly counted: boolean;
}

/** What became of the custody one capture opened for one person. An event without custody holds nobody (FORCE-2b C2). */
export type CaptiveState =
  "HELD" | "RELEASED" | "ESCAPED" | "DIED_WHILE_HELD" | "CUSTODY_NOT_RECORDED";

/**
 * FORCE-2b: one capture ruled against this formation's own identifier, whatever has become of the formation or its people since. FORCE-2c:
 * or against a detachment that has since rejoined it, and then, and only then, `detachment` names the one it was ruled in.
 */
export interface FormationCapture {
  readonly event_id: string;
  readonly detachment?: string;
  readonly statement: string;
  readonly restraint: string;
  readonly at: CanonicalTime;
  readonly people: readonly {
    readonly unit_id: string;
    readonly state: CaptiveState;
    readonly ending: { readonly at: CanonicalTime; readonly statement: string } | null;
  }[];
}

export interface FormationReport {
  readonly formation: MilitaryFormation;
  readonly version: number;
  /** whether Population still holds the claim: it does until the release that follows a stand-down */
  readonly claimed: boolean;
  /** the units recorded in this formation itself; a detachment's are read from the detachment */
  readonly members_recorded: number;
  readonly members_in_ledger: number;
  /** gone from the ledger with no death recorded for them */
  readonly missing: readonly string[];
  readonly members: readonly FormationMemberNow[];
  /** FORCE-2a: a death ruled in a detachment is listed under the detachment */
  readonly deaths: readonly FormationDeath[];
  /** FORCE-2b: a capture ruled in a detachment is listed under the detachment; FORCE-2c: and here too once that detachment has rejoined */
  readonly captures: readonly FormationCapture[];
  /** T7: what this report does not know. Nothing above is an estimate of any of it. */
  readonly not_modelled: readonly string[];
}

/**
 * T7 — a GM-side read of one formation: what is recorded, and what Population's ledger says about those same people now. It writes
 * nothing, corrects nothing and scores nothing: a unit that has left the ledger is shown as missing, or as dead when the GM ruled it so,
 * and stays on the record. Point reads only, whatever else the campaign holds: five records, the custody of each person it names and, since
 * FORCE-2c, each other formation of this ledger that a capture was ruled in, with those it rejoined on the way here.
 */
export function readFormation(
  store: Pick<CampaignStore, "getFact">,
  formationId: string,
): FormationReport | undefined {
  const fact = store.getFact(militaryFormationKey(formationId));
  const parsed = MilitaryFormationSchema.safeParse(fact?.value);
  if (!fact || !parsed.success) return undefined;
  const formation = parsed.data;
  const { ledger_id, formation_id: root } = formation.commitment;
  const ledger = PopulationBasisSchema.safeParse(
    store.getFact(populationLedgerKey(ledger_id))?.value,
  );
  const presence = new Map(
    (ledger.success ? ledger.data.units : []).map((u) => [u.unit_id, u.presence]),
  );
  const consumed = new Set(ledger.success ? ledger.data.consumed_envelopes : []);
  const facts = { get: (key: string) => store.getFact(key) };
  const ruled = forceEvents(facts, ledger_id).flatMap((e) =>
    e.unit_ids.map((unit_id) => ({
      formation_id: e.formation_id,
      death: {
        unit_id,
        event_id: e.event_id,
        statement: e.statement,
        at: e.at,
        counted: consumed.has(lossEnvelopeId(e.event_id, unit_id)),
      },
    })),
  );
  const dead = new Map(
    ruled.map(({ death: d }) => [
      d.unit_id,
      d.counted ? ("COUNTED" as const) : ("UNCOUNTED" as const),
    ]),
  );
  const captive = heldNow(facts, ledger_id);
  const members = formation.members.map((unit_id) => ({
    unit_id,
    presence: presence.get(unit_id) ?? null,
    death: dead.get(unit_id) ?? null,
    held: captive(unit_id) !== undefined,
  }));
  const captiveOf = (event_id: string) => (unit_id: string) => {
    const custody = facts.get(personCustodyKey(ledger_id, unit_id))?.value as
      PersonCustody | undefined;
    const episode = custody?.episodes.find((e) => e.cause.event_id === event_id);
    const state: CaptiveState = !episode
      ? "CUSTODY_NOT_RECORDED"
      : episode.state === "HELD" && dead.has(unit_id)
        ? "DIED_WHILE_HELD"
        : episode.state;
    const ending = episode?.ending;
    return {
      unit_id,
      state,
      ending: ending ? { at: ending.at, statement: ending.statement } : null,
    };
  };
  const through = rejoinedThrough(facts, formation.formation_id);
  const absent = members.filter((m) => m.presence === null);
  return {
    formation,
    version: fact.version,
    claimed: !!readPopulationCommitments(store, ledger_id)?.value.commitments.some(
      (c) => c.formation_id === root,
    ),
    members_recorded: members.length,
    members_in_ledger: members.length - absent.length,
    missing: absent.filter((m) => m.death === null).map((m) => m.unit_id),
    members,
    deaths: ruled.filter((r) => r.formation_id === formation.formation_id).map((r) => r.death),
    captures: captureEvents(facts, ledger_id)
      .filter((e) => through(e.formation_id) !== undefined)
      .map(({ event_id, formation_id, statement, restraint, at, unit_ids }) => ({
        event_id,
        ...(formation_id === formation.formation_id ? {} : { detachment: formation_id }),
        statement,
        restraint,
        at,
        people: unit_ids.map(captiveOf(event_id)),
      })),
    not_modelled: FORMATION_NOT_MODELLED,
  };
}
