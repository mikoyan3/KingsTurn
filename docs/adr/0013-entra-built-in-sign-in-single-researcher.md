# 0013. Protect the whole app with Entra built-in sign-in; one researcher, desktop-first

- **Status:** Accepted
- **Date:** 2026-12-03
- **Amended by:** [ADR-0034](0034-the-game-runner-job-plays-one-game-per-execution.md): `/api/health/database` stays open
  without sign-in, for CD

## Context

The web Container App has public ingress and no login. Once Games can be started from the UI, anyone
who finds the URL could spend the Azure credit. The app has one real user: the researcher.

## Decision

- Turn on Container Apps **built-in authentication** (Microsoft Entra ID) on the web app. Only the
  researcher's account, and accounts they invite (e.g. the thesis mentor), are allowed in.
- Everything sits behind sign-in. There are no user roles and no login code in KingsTurn.
- The UI is **desktop-first** (laptop width and up). There is no mobile layout.
- The owner enables the sign-in in the portal (a new kind of configuration under ADR-0011); Claude
  writes the guide.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Our own login (users, sessions) | More code and more attack surface, no research benefit. |
| Public read-only view + protected researcher area from day one | Two permission levels before anyone needs them. Can be added later for the thesis committee. |

## Consequences

- The API stays internal-only (ADR-0003), so the web app's sign-in protects the whole system.
- Local development runs without sign-in.
