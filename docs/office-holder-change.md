# OFFICE-1 — an office that can change hands

The GM can **vacate** an established office, **appoint** someone to a vacant one, or **replace** its holder. The office keeps its
powers, duties, reach and existing rules. This records the GM's ruling. It is never evidence that anyone chose, consented or knew.

## Commands

`change-office --office-file <file>` takes one strict local file stating one act:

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

`kind` is `VACATE` (no `holder_ref`), `APPOINT` or `REPLACE`. `relies_on` names at least one of `selection_rule`,
`succession_rule` and `removal_rule`. No time is stated: the engine takes the current canonical time. The act is shown back with
the office's exact text of each rule relied on, beside the ruling, and typed for once.

One file is one act for good. After a crash or a lost reply it finishes or reads back the original; used again later it changes
nothing. A repeat of the same words on a later occasion needs a different `statement`.

`office-status --institution <id> --office <id>` reads one office and its holders in order. It writes nothing.

## What is committed

One group with two GIP writes: the office at its next version, with only the holder part moved, and one `SEALED` record at
`gip/institution/<i>/office/<o>/holder-change/<version>`. It pins the office, canonical time and the active character binding.
A vacant office is stored with `vacant: true` and neither `holder_ref` nor `decision_body_ref`. No establishment input accepts it.

A change carries its own governing-rule citation. A version 1 office carries an establishment citation; version 2 or later carries
the change citation. Either wrong pairing is refused live, on strict replay and on open.

## Refused, with nothing written

- no bound player character;
- an office held by a decision body;
- a current or former player character as outgoing or incoming holder;
- the same holder again;
- any office of `b3-qualification-workshop-institution` or `p5-workshop-institution`, and any office or post an adopted Workshop
  Charter names;
- an office the civic office stage established, while that office's civic competence is not sealed.

A vacant office keeps its bindings and rules, and a registered sunset still runs. A **new** binding or rule under a vacant office
is refused.

## Known limits

- The new holder is a reference. The GM can name someone the engine records as dead, or a name that matches nobody.
- A holder's death does not empty the office; the GM rules on it.
- An act cannot be undone. Another act corrects it, and both stay in the history.
- An old request to add a binding or rule, sent again after a change, gets a conflict and not its original receipt.
- A finished civic set-up cannot be run again after its steward changes (`FOUNDATION_CONFLICT`).
- If the civic competence is sealed but the capability basis is missing, the office can still change, and running the whole civic
  set-up then stops at `FOUNDATION_CONFLICT`; the capability step still works on its own.
- In a campaign with a sealed freight opening the change also ends the seal's remaining legal steps for good. The screen says so.

Not playable from chat.
