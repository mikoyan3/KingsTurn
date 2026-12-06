# 0020. Record a Notation mismatch instead of rejecting the move

- **Status:** Accepted
- **Date:** 2026-12-06
- **Issue / PR:** #77

## Context

ADR-0007 keeps the harness strict on purpose: no repairing malformed JSON, no hidden leniency that
quietly helps weaker Models. The first real Game (#69) showed a case the strict reading does not
serve well. A Model submitted `Bxf6` onto an empty f6: the move is unambiguous (python-chess resolves
it to `Bf6`), but the capture sign is wrong. A SAN sign is redundant information: the move is fully
named without it. A wrong sign is, however, evidence about the Agent: it believed a piece stood on f6
(or that the move gave check), which means its picture of the board was wrong. That is exactly what
the thesis wants to measure, and a rejection would destroy it: the Agent would be told "illegal",
retry with the same wrong picture, and the attempt would be counted as an Illegal move attempt, a
different failure (an unplayable move) from this one (a playable move with a wrong belief).

## Decision

The move is accepted and played as python-chess resolved it, and a **Notation mismatch** is recorded
on the tool call that submitted it (`tool_calls.notation_mismatch`, a nullable boolean).

The rule, for an accepted SAN move:

- `x` in the text but the move is not a capture (en passant is a capture): mismatch.
- `+` in the text but the move gives no check: mismatch.
- `#` in the text but the move is not checkmate: mismatch.
- `+` on a mating move is not a mismatch (mate is check).
- An **omitted** sign is never a mismatch (`Bg5` for `Bg5+`, `Bxc3` for `Bxc3+`).
- UCI has no signs, so it is never a mismatch. Rejected moves are not judged: they are Illegal move
  attempts.

The column is `true` or `false` on the call that submitted an accepted move and `NULL` for every other
call and for rows recorded before the change (no backfill). What the Agent sees does not change: the
reply "Move accepted: <SAN>." already names the move played. This is a stated exception to ADR-0007's
no-leniency principle: the move is accepted although its text contradicts the board, and the
exception is bounded to redundant signs, never to the move itself.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Strict: reject a wrong sign as an Illegal move attempt | Conflates "cannot play chess legally" with "mis-wrote a redundant sign"; throws away the evidence of a wrong board belief; burns the Illegal move budget on a harmless text difference. |
| Accept silently, record nothing | Loses a cheap, objective signal of board misperception. |
| Also count omitted signs | An omitted sign shows nothing wrong: SAN signs are optional in most written notation, and the Agent is never asked for them. Counting them would measure style, not perception. |
| Tell the Agent about the mismatch | Changes what the Agent sees (a Harness change, ADR-0006) and may teach it the position; the "Move accepted: <SAN>." reply already shows the move actually played. |

## Consequences

- A new metric: the share of an Agent's accepted SAN moves with a Notation mismatch. UCI-only Agents
  have none by construction; compare only like with like.
- The rule lives in the domain (`read_move` returns the move plus the flag), is passed through the
  application layer and stored and served by the adapters.
- Expand-only migration `0006` (ADR-0018). Old rows stay `NULL`, meaning "not recorded".
- ADR-0007's no-leniency principle now has one documented exception; any further one needs its own ADR.
