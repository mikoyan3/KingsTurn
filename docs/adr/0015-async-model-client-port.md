# 0015. The ModelClient port and the Agent loop are asynchronous

- **Status:** Accepted
- **Date:** 2026-12-04
- **Issue / PR:** #40

## Context

ADR-0012 puts the Agent loop in the application layer and serves Tools from an in-process KingsTurn MCP
server. The loop is an MCP client of that server. The Python MCP SDK is async-only: its client and server
sessions run on anyio.

The first `ModelClient` port (#15) was synchronous: `def complete(request) -> ModelResponse`, with the
Foundry adapter on `httpx.Client` and `time.sleep` between retries. An async loop that calls it would
either block the event loop for the whole model call and every backoff sleep (up to a minute or more),
or need `to_thread` wrappers around every call. FastAPI, which will start and read Games, is async too.

The decision was cheapest now: one adapter, one command and about fifteen tests depended on the
synchronous signature, and no loop code existed yet (grill review 2026-12-04, finding H6).

## Decision

- `ModelClient.complete` is `async def`. Every model call in KingsTurn is awaited.
- The Foundry adapter uses `httpx.AsyncClient` and an **injectable async sleep** (`anyio.sleep` by
  default). Tests inject a recording sleep, so retries are checked without real waiting.
- The synchronous Entra token provider (azure-identity) runs in a worker thread
  (`anyio.to_thread.run_sync`), because a token refresh is a network call.
- Async code is written against **anyio**, not asyncio directly. It is what the MCP SDK and httpx use,
  and its pytest plugin (`@pytest.mark.anyio`) runs async tests without another dependency.
- Command-line entry points (the model-access check) start their own event loop with `anyio.run`.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Keep the port synchronous, call it with `to_thread` from the loop | Every caller pays the wrapper; backoff sleeps occupy a worker thread each; two concurrency models in one codebase. |
| Synchronous loop, MCP via the SDK's sync helpers or a hand-rolled tool dispatch | The SDK has no sync client. Dropping MCP contradicts ADR-0012. |
| asyncio + pytest-asyncio | Works, but anyio is already in the dependency tree (httpx, MCP SDK, Starlette) and its test plugin is built in. |

## Consequences

- One concurrency model from the HTTP API through the Agent loop to the Provider and the MCP server.
- Several Games can later run in one process without blocking each other during long model calls or
  retries.
- Tests of async code need `pytestmark = pytest.mark.anyio`. Fakes of the port (`FakeModelClient`, #44)
  are async too.
- Database access stays synchronous SQLAlchemy for now. If it ever blocks the loop noticeably, it moves to
  a worker thread or to SQLAlchemy's async engine; that would be a new ADR.
