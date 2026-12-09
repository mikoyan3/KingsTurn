# 0031. Queueing is idempotent by key, and the lists are keyset-paged

- **Status:** Accepted
- **Date:** 2026-12-09
- **Issue / PR:** #166 (spec #146, audit finding API-6)

## Context

`POST /api/games` and `POST /api/experiments/{id}/game-pairs` queue Games, and every queued Game
spends Provider credit when it is played. A client that retries after a timeout, a lost response or a
double click queued the Games twice, and spent twice. HTTP has no retry-safe POST of its own; the IETF
draft *The Idempotency-Key HTTP Header Field* (draft-ietf-httpapi-idempotency-key-header) and Stripe's
API use a client-chosen key per operation.

The list endpoints `GET /api/experiments`, `GET /api/harness-versions` and
`GET /api/games/{id}/evaluations` serve every item in one response. That is fine today (a handful of
each), but the thesis data grows, and the standards (API-6) ask for pagination. The screens must not
change in this ticket.

## Decision

### Idempotent queueing

1. **The header.** Both queueing POSTs take an optional `Idempotency-Key` header (1 to 255
   characters; the web app will send a UUID). Without it a request queues as before.
2. **Storage.** A new table `idempotency_keys` (migration `0014`, expand-only per ADR-0018) holds the
   key, a fingerprint of the request, the ids of the Games it queued in queue order, and when. The
   response of a queueing POST is a pure function of those ids (each Game `queued`), so storing the
   ids stores the response: a repeat rebuilds it byte for byte. The row is written by
   `GameRepository.queue_games` **in the same transaction** as the Games, so there is never a key
   without its Games or Games without their key.
3. **The fingerprint** is a SHA-256 of what was asked, computed in `application/game_queue.py`: the
   operation (`game` or `game-pairs`), the Experiment, the Agents (or "every Agent") and the number
   of pairs. It ignores JSON formatting and field order.
4. **A repeat** with a stored key and the same fingerprint queues nothing and answers what the first
   request answered: `201` with the same body. Only a request that queued Games stores its key; a
   refused request (404, 422, 503) stores nothing, so it can be retried with the same key once fixed.
5. **A key reused for a different request** (another body, another Experiment, or the other
   endpoint) is refused with `422 idempotency_key_reused` (ADR-0029), as the IETF draft recommends,
   and queues nothing. The client must send a new key for a new request.
6. **Scope.** Keys are global, not per user: there is one researcher (ADR-0013). Two different
   requests cannot share a key, so a key names one request across both endpoints.
7. **Concurrency.** Two requests with one key at the same time queue once. The first inserts the key
   with `INSERT … ON CONFLICT DO NOTHING`; PostgreSQL makes the second's insert wait on the first's
   uncommitted row. When the first commits, the second sees the conflict, reads the stored row and
   answers the replay; if the first rolls back, the second inserts and queues. So there is no
   "request in progress" state and no `409`. `test_requests_sent_at_once_with_one_key_queue_once`
   sends six at once.
8. **Retention.** Keys are kept for good. They are a few hundred bytes per user action, and the
   whole thesis queues thousands of Games at most, so an expiry would add a purge job and a "retry
   after the expiry queues again" rule for no gain. `created_at` is stored, so a purge can be added
   later without a schema change.
9. **The web app** creates one key per user action that queues Games (e.g. "Queue Game pairs") and
   sends the same key when it retries that action, and a new key for the next action. No screen
   queues Games yet; the Experiment screens (#30) do this when they add the action.

### Paged lists

1. **Parameters.** The three lists take `limit` (1 to 500) and `cursor`. **Without `limit` the whole
   list is served**, exactly as before, so today's screens and the golden `GET /api/experiments`
   test are unchanged.
2. **The body stays a JSON array.** When more items follow, the response carries a
   `Link: </api/...?cursor=…&limit=…>; rel="next"` header (RFC 8288), with a relative URL so it
   holds behind the web app's proxy. The last page has no `next` link.
3. **Keyset, not offset.** The cursor is the id of the last item served; the repository reads the
   items after that item in the list's own order: Experiments by (`created_at`, `id`), Harness
   versions by (`created_at`, `name`), Evaluation sets by (`evaluated_at`, `id`). An item added while
   a client pages does not shift or repeat the items it has not read yet. The id is an
   implementation detail: clients copy the `next` link and never build a cursor.
4. **A cursor that names no item of the list** (deleted, from another list, or another Game's
   Evaluation set) is `422 invalid_cursor`.
5. **The ports** take `after` and `limit` (`application/ports/pages.py`); the route reads `limit + 1`
   items to know whether a `next` link is due.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Store the raw response body and status per key, in the HTTP adapter | Generic, but the store would be a second transaction after the queueing one, so a crash between them double-queues on retry: the very failure this prevents. The ids in the queueing transaction are atomic, and the body is a function of them. |
| A `game_ids` column on `games` (`idempotency_key`) instead of a table | Touches the hot table and its writes; the fingerprint would need a home anyway. |
| Deduplicate by request body (no key) | Two deliberate, identical requests ("queue one more pair") are legitimate and must both queue. |
| `409 Conflict` for a reused key | The IETF draft uses 409 for a request still in progress and 422 for a reused key; with the waiting insert there is no in-progress case. |
| Expire keys after 24 hours | A purge job and a rule to explain, for a table that stays tiny. |
| A page envelope `{items, next_cursor}` | Changes every list response and the generated client at once; the `Link` header adds paging without changing what any client reads today. |
| Offset paging (`offset`, `limit`) | Items added while paging shift the pages and repeat or skip items. |
| A default `limit` | Would truncate today's screens silently as the data grows; the screens adopt paging explicitly when they need it. |

## Consequences

- A retried queueing request never queues or spends twice, provided the client sends a key. The web
  app has no queueing action yet; #30 must send a key per action.
- A new error code each: `idempotency_key_reused` and `invalid_cursor` (ADR-0029's list, the
  frontend's sentences).
- `idempotency_keys` grows by one row per keyed request and is never purged.
- A list client that wants pages follows `Link` `rel="next"`; the generated Zod contract does not
  describe headers, so a frontend that pages reads the header itself.
