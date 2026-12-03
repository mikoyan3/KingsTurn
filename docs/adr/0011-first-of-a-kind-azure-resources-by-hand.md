# 0011. New kinds of Azure resources are built by hand; repeats may use the CLI

- **Status:** Accepted
- **Date:** 2026-12-03
- **Amends:** the "Provisioning" row of [ADR-0003](0003-azure-serverless-hosting.md) and rule 10 in `CLAUDE.md`

## Context

ADR-0003 and `CLAUDE.md` said every Azure resource is created by the owner in the portal, as a learning
goal, and that Claude never provisions anything. With the first resources built, repeating the same
portal steps teaches nothing new and slows the project down.

## Decision

- The owner builds the **first resource of each kind** (e.g. the first Container App, the first
  Container Apps Job, the first Foundry deployment) by hand in the portal, following a guide Claude
  writes in `docs/guides/`.
- Once a kind exists, Claude may create or change **further resources of that kind** with the Azure CLI.
  The exact commands are recorded in the relevant guide.
- Region policy and cost limits are unchanged: only the five allowed regions, no SKU larger than what
  the owner chose, and cost is stated before anything that adds spend.

## Consequences

- The portal guide stays the learning record. CLI commands accumulate next to it and become the base
  for a later export to infrastructure as code (`infra/`).
- ADR-0003 is left as written. This ADR is the current rule for provisioning.
