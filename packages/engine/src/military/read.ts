import {
  FORMATION_NOT_MODELLED,
  MilitaryFormationSchema,
  PopulationBasisSchema,
  militaryFormationKey,
  populationLedgerKey,
  type MilitaryFormation,
} from "@immortalis/contracts";
import type { CampaignStore } from "../persistence/store.ts";
import { readPopulationCommitments } from "../population/commitment.ts";

/** One recorded member as Population holds it now; `presence` is null when the ledger no longer holds the unit. */
export interface FormationMemberNow {
  readonly unit_id: string;
  readonly presence: string | null;
}

export interface FormationReport {
  readonly formation: MilitaryFormation;
  readonly version: number;
  /** whether Population still holds the claim: it does until the release that follows a stand-down */
  readonly claimed: boolean;
  /** the units recorded in this formation itself; a detachment's are read from the detachment */
  readonly members_recorded: number;
  readonly members_in_ledger: number;
  readonly missing: readonly string[];
  readonly members: readonly FormationMemberNow[];
  /** T7: what this report does not know. Nothing above is an estimate of any of it. */
  readonly not_modelled: readonly string[];
}

/**
 * T7 — a GM-side read of one formation: what is recorded, and what Population's ledger says about those same people now. It writes
 * nothing, corrects nothing and scores nothing: a unit that has left the ledger is shown as missing and stays on the record. Three
 * point reads, whatever else the campaign holds.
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
  const members = formation.members.map((unit_id) => ({
    unit_id,
    presence: presence.get(unit_id) ?? null,
  }));
  const missing = members.filter((m) => m.presence === null).map((m) => m.unit_id);
  return {
    formation,
    version: fact.version,
    claimed: !!readPopulationCommitments(store, ledger_id)?.value.commitments.some(
      (c) => c.formation_id === root,
    ),
    members_recorded: members.length,
    members_in_ledger: members.length - missing.length,
    missing,
    members,
    not_modelled: FORMATION_NOT_MODELLED,
  };
}
