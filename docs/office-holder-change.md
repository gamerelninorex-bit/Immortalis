# OFFICE-1 and OFFICE-2a — offices in play

The GM can **found** an office during play, **vacate** one, **appoint** someone to a vacant one, or **replace** its holder. A
change of holder keeps the office's powers, duties, reach and existing rules. All of this records the GM's ruling. It is never
evidence that anyone chose, consented or knew.

Console only. Not playable from chat.

## Commands

`change-office --office-file <file>` takes one strict local file stating one act. A change of holder:

```json
{
  "format": "immortalis-office-act",
  "format_version": 1,
  "act": {
    "kind": "REPLACE",
    "institution_id": "institution-1",
    "office_id": "office-1",
    "statement": "what happened",
    "relies_on": ["succession_rule"],
    "ruling": "the GM's ruling, in the GM's own words",
    "holder_ref": "holder-2"
  }
}
```

`kind` is `VACATE` (no holder), `APPOINT` or `REPLACE` (exactly one incoming holder). `relies_on` names any of `selection_rule`,
`succession_rule` and `removal_rule`, or is empty: then none of the office's own rules is relied on, and the GM rules it alone.

A founding:

```json
{
  "format": "immortalis-office-act",
  "format_version": 1,
  "act": {
    "kind": "FOUND",
    "institution_id": "institution-1",
    "identity_label": "The council of the quay",
    "office_id": "office-harbourmaster",
    "competence_scope": "Berths and the keeping of the quay.",
    "statement": "what happened",
    "ruling": "the GM's ruling",
    "holder_ref": "holder-1"
  }
}
```

| Field                                               | Rule                                                                                                   |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `institution_id`, `identity_label`                  | A new institution needs its label. An existing one is used as it is; a different label is refused      |
| `office_id`, `competence_scope`                     | Required                                                                                               |
| `powers`, `duties`                                  | Optional lists; empty if left out                                                                      |
| `selection_rule`, `succession_rule`, `removal_rule` | Optional. One left out reads "The game master has not stated this rule."                               |
| Who holds it                                        | Exactly one of `holder_ref`, `decision_body_ref` (a council), `player_character: true`, `vacant: true` |

No time is stated: the engine takes the current canonical time. For a founding that is when the game records the office, not a
claim that the post is new. The act is shown back, with the office's exact text of each rule relied on beside the ruling, and
typed for once.

**The player's own character** is stated as `player_character: true`, never by identifier. Taking an office needs
`player_acceptance`, the player's own words; they are recorded, and they do not prove who spoke. Losing an office needs nothing.
A resignation is the player's own choice: do not invent one.

One file is one act for good. After a crash or a lost reply it finishes or reads back the original; used again later it changes
nothing, and says so. A repeat of the same words on a later occasion needs a different `statement`.

`office-status` lists every office with its institution's label and holder. With `--institution <id> --office <id>` it reads one
office, its founding and its holders in order. It writes nothing.

## What is committed

- **A founding** writes the institution first, only if it is new, in its own commit. Then one group with two GIP writes: the
  office at version 1 and one `SEALED` record at `gip/institution/<i>/office/<o>/founding`. It pins the institution, canonical
  time and the active character binding.
- **A change** is one group with two GIP writes: the office at its next version, with only the holder part moved, and one
  `SEALED` record at `gip/institution/<i>/office/<o>/holder-change/<version>`. It pins the office, canonical time and the binding.

A vacant office is stored with `vacant: true` and neither `holder_ref` nor `decision_body_ref`. No establishment input accepts it;
an office begins vacant only by a founding.

**Citations.** An office established before play carries an establishment citation and no founding record. A change that cites a
rule, moves only between persons and vacancy, and records no player acceptance carries OFFICE-1's change citation. A founding, a
change that cites no rule, has a council on either side or records a player acceptance carries the GM-ruling citation. Every
wrong pairing is refused live, on strict replay and on open.

## Refused, with nothing written

- no bound player character, or no canonical time;
- founding an office that exists; a new institution without its label, or an existing one under a different label;
- the player's character named by identifier, or taking an office without their acceptance; an acceptance given for anyone else;
- an inactive player character as the incoming holder (removing one always works);
- the same holder again;
- any office of `b3-qualification-workshop-institution` or `p5-workshop-institution`, any office or post an adopted Workshop
  Charter names, and founding under their institutions;
- founding under the institution the civic set-up created;
- changing an office the civic office stage established, while that office's civic competence is not sealed.

A vacant office keeps its bindings and rules, and a registered sunset still runs. A **new** binding or rule under a vacant office
is refused, including one founded empty: fill it first.

## Known limits

- A holder or council is a reference. The GM can name someone the engine records as dead, or a name that matches nobody.
- A holder's death does not empty the office; the GM rules on it.
- An act cannot be undone. Another act corrects it, and both stay in the history.
- Changing an office's powers, duties, reach or rules, renaming or abolishing it, seizure, acting holders, elections and orders
  are not built.
- An old request to add a binding or rule, sent again after a change, gets a conflict and not its original receipt.
- A finished civic set-up cannot be run again after its steward changes (`FOUNDATION_CONFLICT`).
- If the civic competence is sealed but the capability basis is missing, the office can still change, and running the whole civic
  set-up then stops at `FOUNDATION_CONFLICT`; the capability step still works on its own.
- In a campaign with a sealed freight opening a founding or change also ends the seal's remaining legal steps for good. The
  screen says so.
- Where a campaign's closed scene came from the Initial Locality Bootstrap projection, a founded office stops later gathering.
  No shipped command makes such a campaign.
