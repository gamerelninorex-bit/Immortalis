import {
  CaptureEventRecordSchema,
  ForceEventRecordSchema,
  MilitaryFormationSchema,
  PublicationSchema,
  TEMPORAL_STATE_KEY,
  fail,
  militaryForceEventsKey,
  militaryFormationKey,
  militaryLossRegisterKey,
  populationCommitmentKey,
  populationLedgerKey,
  type AssemblyRuling,
  type CanonicalTime,
  type CommitGroup,
  type MilitaryFormation,
  type Publication,
  type Result,
} from "@immortalis/contracts";
import { canonicalEqual } from "../hash.ts";
import type { CampaignStore, CommitOutcome } from "../persistence/store.ts";
import {
  ownerGroup,
  readPopulationCommitments,
  replayOriginal,
  type CommitmentErrorCode,
} from "../population/commitment.ts";
import { COMMITTER, afterDetach, afterRecombine, retired } from "./admission.ts";
import { afterCapture } from "./capture.ts";
import { captivityBasis, firstRecordedDead, lossWrites } from "./loss.ts";

type Outcome = Promise<Result<CommitOutcome, CommitmentErrorCode>>;

export interface FormationStatement {
  readonly formation_id: string;
  readonly command_mechanism: string;
  readonly purpose: string;
}

const refuse = (reason: string, message: string): Outcome =>
  Promise.resolve(fail("PREREQUISITE_MISSING", message, { reason }));

/**
 * FORCE-1a — the Military owner's path. A caller names formations and units and authors a command mechanism and a purpose; every next
 * record is derived from the committed one. Each act is one atomic group, and an exact retry returns the original receipt.
 */
export class MilitaryFormationAdapter {
  readonly #store: CampaignStore;
  constructor(store: CampaignStore) {
    this.#store = store;
  }

  /**
   * The formation whose people Population has already registered under this identifier (T5: the register comes first). `registered_by` is
   * the group that registered them: an identifier can be claimed again after a release, and a muster never rests on another act's claim.
   */
  muster(
    input: Publication & {
      readonly ledger_id: string;
      readonly registered_by: string;
      readonly formation: FormationStatement;
    },
  ): Outcome {
    const { ledger_id, registered_by, formation, ...p } = input;
    const authored = (f: MilitaryFormation) =>
      f.commitment.ledger_id === ledger_id && f.parent === null && stated(f, formation);
    return this.#act(
      p,
      [formation.formation_id],
      ([f]) => !!f && authored(f),
      () => {
        const register = readPopulationCommitments(this.#store, ledger_id);
        const claim = register?.value.commitments.find(
          (c) => c.formation_id === formation.formation_id,
        );
        if (!register || !claim)
          return refuse(
            "NO_COMMITMENT",
            "Population has registered no commitment for this formation: membership never comes first",
          );
        if (claim.registered_by !== registered_by)
          return refuse(
            "OTHER_COMMITMENT",
            "the claim that stands for this formation was registered by another act: its people and ruling are not this one's",
          );
        return this.#commit(
          p,
          [populationCommitmentKey(ledger_id)],
          [
            {
              ...formation,
              status: "ACTIVE",
              commitment: {
                ledger_id,
                formation_id: formation.formation_id,
                register_version: register.fact.version,
              },
              parent: null,
              children: [],
              members: claim.unit_ids,
              committer: COMMITTER,
            },
          ],
        );
      },
    );
  }

  detach(
    input: Publication & {
      readonly from: string;
      readonly formation: FormationStatement;
      readonly unit_ids: readonly string[];
    },
  ): Outcome {
    const { from, formation, unit_ids, ...p } = input;
    const members = [...unit_ids].sort();
    const same = ([, child]: readonly MilitaryFormation[]) =>
      child?.parent === from && stated(child, formation) && canonicalEqual(child.members, members);
    return this.#act(p, [from, formation.formation_id], same, () => {
      const parent = this.#formation(from);
      if (!parent) return refuse("NO_FORMATION", "the formation to detach from is not committed");
      const child: MilitaryFormation = {
        ...formation,
        status: "ACTIVE",
        commitment: parent.commitment,
        parent: from,
        children: [],
        members,
        committer: COMMITTER,
      };
      return this.#commit(p, [], [afterDetach(parent, child), child]);
    });
  }

  /** The detachment returns to the formation it was detached from. */
  recombine(input: Publication & { readonly formation_id: string }): Outcome {
    const { formation_id, ...p } = input;
    const child = this.#formation(formation_id);
    if (!child?.parent)
      return refuse("NO_FORMATION", "only a committed detachment recombines with its parent");
    const parentId = child.parent;
    return this.#act(
      p,
      [parentId, formation_id],
      ([, c]) => c?.status === "RETIRED",
      () => {
        const parent = this.#formation(parentId);
        if (!parent) return refuse("NO_FORMATION", "the parent formation is not committed");
        return this.#commit(p, [], [afterRecombine(parent, child), retired(child)]);
      },
    );
  }

  /** The mustered formation stands down. Its people stay claimed until Population releases them. */
  disband(input: Publication & { readonly formation_id: string }): Outcome {
    const { formation_id, ...p } = input;
    return this.#act(
      p,
      [formation_id],
      ([f]) => f?.status === "RETIRED",
      () => {
        const f = this.#formation(formation_id);
        if (!f) return refuse("NO_FORMATION", "the formation is not committed");
        return this.#commit(p, [], [retired(f)]);
      },
    );
  }

  /**
   * FORCE-2a: the GM's ruling that these members of one formation died, now. The caller names people and says what happened; the time is the
   * campaign's own and is never stated. The formation record, the ledger and every other owner's facts are left exactly as they are.
   * FORCE-2b D9: once the formation has stood down, it can only be of people taken from it who are held now, and the group reads that too.
   * FORCE-2c: taken from it, or from a detachment that has rejoined it, whose record the group then reads as well.
   */
  recordLosses(
    input: Publication & {
      readonly formation_id: string;
      readonly unit_ids: readonly string[];
      readonly statement: string;
      readonly ruling: AssemblyRuling;
    },
  ): Outcome {
    const { formation_id, unit_ids, statement, ruling, ...rest } = input;
    const p = PublicationSchema.safeParse(rest);
    if (!p.success) return Promise.resolve(fail("INPUT_INVALID", "publication failed validation"));
    const authored = { formation_id, unit_ids: [...unit_ids].sort(), statement, ruling };
    const store = this.#store;
    const replayed = replayOriginal(store, p.data, (g) => {
      const last = ForceEventRecordSchema.safeParse(g.writes[0]?.value).data?.events.at(-1);
      return (
        !!last &&
        canonicalEqual(last, { ...authored, event_id: g.group_id, at: last.at }) &&
        g.writes.length === 2
      );
    });
    if (replayed) return replayed;
    const formation = this.#formation(formation_id);
    if (!formation) return refuse("NO_FORMATION", "the formation is not committed");
    const ledgerId = formation.commitment.ledger_id;
    const clock = store.getFact(TEMPORAL_STATE_KEY)?.value as
      { canonical_time: CanonicalTime } | undefined;
    if (!clock) return refuse("NO_CANONICAL_TIME", "no canonical time is committed");
    const facts = { get: (key: string) => store.getFact(key) };
    // the record's own contract refuses a second death as well; here the answer names the person
    const dead = firstRecordedDead(facts, ledgerId, authored.unit_ids);
    if (dead)
      return Promise.resolve(
        fail("CLAIM_INCOMPATIBLE", `${dead}'s death is already recorded`, {
          reason: "UNIT_DEAD",
          unit_id: dead,
        }),
      );
    const event = { ...authored, event_id: p.data.group_id, at: clock.canonical_time };
    const records = [
      militaryForceEventsKey(ledgerId),
      militaryLossRegisterKey(ledgerId),
      ...(formation.status === "ACTIVE" ? [] : captivityBasis(facts, ledgerId, authored).keys),
    ];
    return store.commit(
      ownerGroup(
        store,
        "military_force_events",
        p.data,
        [
          militaryFormationKey(formation_id),
          populationLedgerKey(ledgerId),
          TEMPORAL_STATE_KEY,
          ...records.filter((key) => store.getFact(key)),
        ],
        lossWrites(facts, ledgerId, event),
      ),
    );
  }

  /**
   * FORCE-2b: the GM's ruling that these members of one formation were taken, now. It records the event alone. Nobody is held until
   * World-State's own group, resting on this one, says so (`PersonCustodyAdapter.hold`), and the formation keeps them on its roll.
   */
  recordCapture(
    input: Publication & {
      readonly formation_id: string;
      readonly unit_ids: readonly string[];
      readonly statement: string;
      readonly restraint: string;
      readonly ruling: AssemblyRuling;
    },
  ): Outcome {
    const { formation_id, unit_ids, statement, restraint, ruling, ...rest } = input;
    const p = PublicationSchema.safeParse(rest);
    if (!p.success) return Promise.resolve(fail("INPUT_INVALID", "publication failed validation"));
    const store = this.#store;
    const authored = { formation_id, unit_ids: [...unit_ids].sort(), statement, restraint, ruling };
    const replayed = replayOriginal(store, p.data, (g) => {
      const last = CaptureEventRecordSchema.safeParse(g.writes[0]?.value).data?.events.at(-1);
      return !!last && canonicalEqual(last, { ...authored, event_id: g.group_id, at: last.at });
    });
    if (replayed) return replayed;
    const formation = this.#formation(formation_id);
    if (!formation) return refuse("NO_FORMATION", "the formation is not committed");
    const ledgerId = formation.commitment.ledger_id;
    const clock = store.getFact(TEMPORAL_STATE_KEY)?.value as
      { canonical_time: CanonicalTime } | undefined;
    if (!clock) return refuse("NO_CANONICAL_TIME", "no canonical time is committed");
    const event = { ...authored, event_id: p.data.group_id, at: clock.canonical_time };
    const write = afterCapture({ get: (key) => store.getFact(key) }, ledgerId, event);
    return store.commit(
      ownerGroup(
        store,
        "military_capture_events",
        p.data,
        [
          militaryFormationKey(formation_id),
          populationLedgerKey(ledgerId),
          TEMPORAL_STATE_KEY,
          ...(store.getFact(write.key) ? [write.key] : []),
        ],
        [write],
      ),
    );
  }

  #formation(id: string): MilitaryFormation | undefined {
    const r = MilitaryFormationSchema.safeParse(
      this.#store.getFact(militaryFormationKey(id))?.value,
    );
    return r.success ? r.data : undefined;
  }

  /** Validates the identities, returns an exact retry's original receipt, and only otherwise acts. */
  #act(
    publication: Publication,
    ids: readonly string[],
    same: (written: readonly MilitaryFormation[]) => boolean,
    act: () => Outcome,
  ): Outcome {
    const p = PublicationSchema.safeParse(publication);
    if (!p.success) return Promise.resolve(fail("INPUT_INVALID", "publication failed validation"));
    const written = (g: CommitGroup) =>
      g.writes.map((w) => MilitaryFormationSchema.safeParse(w.value).data);
    const isSame = (g: CommitGroup) => {
      const values = written(g).filter((f) => f !== undefined);
      return (
        canonicalEqual(
          g.writes.map((w) => w.key),
          ids.map(militaryFormationKey),
        ) && same(values)
      );
    };
    return replayOriginal(this.#store, p.data, isSame) ?? act();
  }

  #commit(p: Publication, reads: readonly string[], formations: readonly MilitaryFormation[]) {
    const writes = formations.map((value) => ({
      key: militaryFormationKey(value.formation_id),
      value,
    }));
    const existing = writes.map((w) => w.key).filter((k) => this.#store.getFact(k));
    return this.#store.commit(
      ownerGroup(this.#store, "military_formation", p, [...reads, ...existing], writes),
    );
  }
}

const stated = (f: MilitaryFormation, s: FormationStatement): boolean =>
  f.formation_id === s.formation_id &&
  f.command_mechanism === s.command_mechanism &&
  f.purpose === s.purpose;
