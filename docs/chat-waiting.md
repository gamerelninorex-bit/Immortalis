# Waiting from chat (WAIT-CHAT-1; off unless switched on)

A player may say "I wait 3 days". The world's clock moves by exactly that number, by the same advance the console's `pc-target-advance` uses.

## Switching it on

Set `IMMORTALIS_CHAT_WAIT=disposable-test-campaign`. The value states the condition: **time cannot be taken back**, so switch it on only for a test campaign you can throw away. Without it the `wait` tool does not exist and nothing changes. No deployment sets it.

## The request

`wait { amount, unit, clock }`, player scope only.

- `amount` is a whole number of at least 1. `unit` is exactly the campaign's own; nothing converts one unit to another.
- `clock` is the reading the chat was last given. It is only a check. If the clock reads otherwise, nothing moves and the reply does not invite the request again, so a wait whose reply was lost is not waited twice.
- The player chooses to wait; the Game Master never starts a wait on its own. A stated length is the number. For a vague one the Game Master picks a sensible length and says what it picked. No typed confirmation; the request is good for one use.
- A successful reply states the number, the unit and the new clock.

At the console: `wait --amount 3 --unit days --clock 10`, with the usual typed confirmation.

## What may be waiting meanwhile (stage A)

Nothing interrupts a wait, so only what cannot reach the character may be waiting.

- The character is stationary, with no journey under way, no gathering open and no earlier action to reconcile.
- Everything scheduled is looked at, however far off. Every step an item declares must be on a short reviewed list, which holds one entry: Population's own reconciliation (the population count).
- Nothing is committed but not yet scheduled that the engine would judge by the length of the wait: an end-dated rule not yet registered, a freight dispatch not fully enrolled, a pending health hold.

The character's own reasons are told plainly. Anything hidden gets one refusal, the same for every length. A refusal shows that something is there, not what or when. The health hold is read directly from the engine's own module, which the engine does not publish.

## If a wait is cut short

The wait is kept in the operator's ledger before its first write, marked with its own trigger kind, and `reconcile` finishes it once. If nothing of it is in the journal yet, the stage A rule is judged again first, and a wait that no longer passes is dropped.

If the engine kept an unfinished remainder, chat says the operator must finish it, refuses new waits and tells no clock reading. The operator finishes it with `pc-target-resume`. No departure is possible while it is held.

## How this differs from the approved waiting design

This is a smaller first stage for switched-off test play, not the approved F-014B waiting route (v0.6), which it does not build or claim. It differs in three ways: the Game Master calls the player time route; the operator, not the Game Master, finishes a held wait; and any campaign unit is accepted, where v0.6 names seconds, minutes and hours.

The advance gateway's foundation page (`protocol-active-pc-target-advance-foundation.md`) says that route is not a natural-language wait and asks for a separate confirmation. That still holds for the gateway itself: it reads no words and knows no durations. Here the chat host turns the player's words into a number, and the service turns the number into the gateway's exact target; the player's request stands as the confirmation, for this stage only.
