# 0018. Migrate before rollout, with expand-only migrations

- **Status:** Accepted
- **Date:** 2026-12-04
- **Issue / PR:** #46
- **Amended by:** [ADR-0035](0035-cd-releases-the-images-ci-tested.md): the release image is named by its
  digest, not by `sha-<commit>`

## Context

Until now CD rolled out new API images without touching the database; migrations ran by hand, and
nothing checked the result. With real tables (#18) and the first column added to them (`0003`, #56), a
release whose code expects a newer schema than the database has fails at its first query. On
2026-12-04 the Azure API had in fact been unable to reach its database at all — a wrong host in the
Key Vault secret — and nothing reported it until the migration job was built and failed.

A rollout is not atomic: `az containerapp update` starts the new revision while the old one still
serves requests, and the two overlap for a while. Whatever order we pick, for some window one
version of the code runs against the other version's schema.

## Decision

1. **Migrate first.** CD runs the migration job (`caj-kingsturn-migrate`, a manual Container Apps Job)
   on the release's exact API image (`sha-<commit>`) and waits for it to succeed. A failed or timed-out
   migration fails the deploy **before** any app changes.
2. **Then roll out** the API and the web app.
3. **Then verify.** CD polls `GET /api/health/database` through the public web app and fails unless it
   answers `{"status": "ok", "schema_up_to_date": true}`.
4. **Migrations are expand-only.** Because the old API keeps running on the new schema during (and,
   after a failed rollout, beyond) the deploy, a migration may only *add*: new tables, new nullable
   columns or columns with a server default, new indexes. Renaming or dropping a column, tightening a
   constraint, or changing a type is done in two releases: release N adds the new shape and the code
   writes both / reads the new one; release N+1 (once no running code needs the old shape) removes it.
   *Amendment (2026-12-24, #354):* widening a column may be done in one release when PostgreSQL does it
   without rewriting the table and the previous release can still read and write every row, as from
   `varchar(n)` to `text`. Its downgrade fails on a value that no longer fits, instead of cutting it.
5. **Every migration has a working `downgrade()`**, checked by the stairway test (upgrade, downgrade one
   step, upgrade again, for every revision). Downgrades are for development and for undoing a bad
   release by hand; CD never downgrades.

The scripts are `scripts/deploy/migrate-azure.sh` and `scripts/deploy/check-database-health.sh`, both
runnable by hand with the Azure CLI.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Migrate on API start-up | Every replica would race to migrate; a failing migration would crash-loop the API instead of stopping the deploy; the API's identity would need DDL rights at all times. |
| Roll out first, migrate after | The new code would run on the old schema for the whole window, which is exactly the failure to prevent. |
| Migrate inside the CD runner (Python on the GitHub runner) | The runner would need network access to PostgreSQL (a firewall hole for GitHub's IP ranges) and the database password in GitHub. The job runs inside Azure with a managed identity and Key Vault. |
| Allow destructive migrations with a maintenance window | Needs downtime coordination and a "stop everything" step; the expand/contract discipline costs one extra release instead. |

## Consequences

- A deploy can no longer start a new API on an old schema, and a broken database connection fails the
  deploy visibly instead of going unnoticed.
- If PostgreSQL is stopped (it is, when idle, to save money), the deploy fails at the migration step;
  start the server and re-run CD. The deploy identity deliberately has no rights on PostgreSQL to check
  or start it.
- Schema changes that remove or rename something take two releases.
- The migration job is the first Container Apps Job; the Game runner (#35) will be the second, and can
  now be created with the CLI (ADR-0011).
