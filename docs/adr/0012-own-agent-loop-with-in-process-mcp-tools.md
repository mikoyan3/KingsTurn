# 0012. Own agent loop; Tools served by an in-process KingsTurn MCP server

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

An Agent's Turn is a loop: call the Model, run any Tool it asks for, return the result, and repeat until
it submits a move or breaks a limit. Frameworks exist for this (Microsoft Agent Framework, LangGraph,
OpenAI Agents SDK). They offer tracing, retries and MCP integration. KingsTurn's loop has unusual
requirements:

- the `text` Tool-call protocol (ADR-0007);
- per-Turn limits and Forfeits (ADR-0010);
- Notes (ADR-0008);
- stopping generation after one tool-call block;
- an exact record of every request and response, which is the research data.

## Decision

- KingsTurn implements its **own agent loop** in the application layer, behind a provider-agnostic
  `ModelClient` port.
- Tools are written once as plain functions over the Game state. They are served by a **KingsTurn MCP
  server**, which the loop uses as an MCP client through an in-process transport. The server's tool
  list is turned into native function definitions or text descriptions, depending on the Tool-call
  protocol.
- One adapter for the Foundry OpenAI-compatible endpoint is expected to serve every Model in the lineup.
  The tool-calling check confirms this.
- The raw request and response of every model call is stored in the Turn trace.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Microsoft Agent Framework / LangGraph / OpenAI Agents SDK | No support for the `text` protocol; their own loops conflict with the custom Turn rules; some add instructions or reformat messages, which would silently change the experiment; fast-moving versions make the loop hard to describe exactly in the thesis. |
| Tools as plain function calls, no MCP | Simpler, but the thesis premise is Agents using MCP tools, and a standalone MCP server can be reused by other MCP clients (e.g. for demos). |

## Consequences

- About 200 lines of loop code are ours to test and to describe in full in the thesis.
- OpenTelemetry tracing, if needed later, is added directly rather than through a framework.
