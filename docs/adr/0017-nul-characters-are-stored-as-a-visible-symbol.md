# 0017. Store NUL characters from Model and Provider text as a visible symbol, and flag the row

- **Status:** Accepted
- **Date:** 2026-12-04
- **Issue / PR:** #56

## Context

Postgres `text` columns reject the NUL character (U+0000). Model output reaches storage in several
places: tool-call arguments, tool results that echo the Model's move text (`Illegal move: e4<NUL> cannot
be read…` — python-chess does not strip it), tool names and call ids, and Provider bodies and error
messages stored on infrastructure events. Before this decision, one NUL made `add_turn` fail, which
aborted the Game (since #54) and lost the Turn's trace.

The thesis promises that raw requests and responses are stored byte for byte. Two facts narrow where a NUL
can actually appear:

- every raw request KingsTurn sends is `json.dumps` output, which always writes NUL as the escape
  `\u0000`; and a model call is only stored when its response parsed as JSON, which cannot contain a raw
  NUL either;
- so a raw NUL can only appear in *derived* text (a decoded argument echoed in a tool result) or in a
  Provider body that was **not** JSON (stored on an infrastructure event).

## Decision

- The persistence adapter passes every Model- or Provider-fed text field through one helper that replaces
  U+0000 with U+2400 (␀, SYMBOL FOR NULL).
- Each `model_calls`, `tool_calls` and `infrastructure_events` row has a `nul_replaced` flag, set when any
  of its fields had a NUL replaced. The flag is returned by `GET /api/games/{id}`.
- The domain is unchanged: what the Model was sent and what it sent back are unaffected; only storage
  differs.

## Alternatives considered

| Option | Why not |
| --- | --- |
| `bytea` columns | Exact, but every reader (API, notebooks, exports) must decode; the raw JSON fields would stop being readable in SQL. A NUL is rare enough not to pay that everywhere. |
| Escape as `\u0000` | Ambiguous: JSON text already contains literal `\u0000` sequences, so the original cannot be told apart from an escape. |
| Strip NUL silently | Loses information without a trace; the flag would have nothing visible to point to. |
| Reject the tool call as Malformed | Charges the Agent for a storage limit of KingsTurn, which ADR-0010 forbids for platform faults. |

## Consequences

- A NUL never aborts a Game any more; the Turn plays on and its trace is kept.
- The byte-for-byte guarantee holds for every raw request and every stored model-call response. It can
  only be broken for a non-JSON Provider body on an infrastructure event, and that row says so
  (`nul_replaced = true`). Analysis code must treat ␀ in a flagged row as a replaced NUL.
- A genuine ␀ in Model output is indistinguishable from a replaced NUL unless the row is flagged; on an
  unflagged row it is genuine.
