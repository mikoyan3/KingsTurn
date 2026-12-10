# 0035. CD releases the images CI tested, by digest

- **Status:** Accepted
- **Date:** 2026-12-10
- **Issue / PR:** #45

## Context

CI and CD both started on a push to `main` and knew nothing of each other (grill review 2026-12-04, H3,
M7–M9). CD deployed a commit whose CI failed, or was cancelled by the next merge, and a manual run could
deploy any branch. CD also built the images a second time, from base tags that move, so the deployed image
was never the one CI had built. The smoke test ran the API's `dev` image, so the `runtime` image first
started in Azure. Whatever is deployed runs with an identity that can read the database password and spend
model credit.

## Decision

1. **CD starts from CI.** `cd.yml` runs on `workflow_run` of CI and releases only when that run succeeded
   and was a push to `main`. It checks out that run's commit. It has no manual trigger.
2. **CI finishes every run on `main` that started.** Only pull request runs are cancelled by a newer one.
   Runs on `main` go one after another, so releases keep the order of the merges.
3. **Each image is built once, as a file.** CI writes each runtime image to an OCI archive and keeps it as
   an artifact of the run.
4. **The smoke test runs those files.** It pushes them to a registry that lives as long as the job, and
   Compose runs them by digest (`api-prod`, `web-prod`).
5. **CD copies the same files to GHCR** as `sha-<commit>` with `skopeo copy --preserve-digests`, which
   fails rather than change a digest. Azure gets `name@sha256:…`, not a tag.
6. **`latest` means "deployed and healthy".** It moves after the whole deploy succeeded.
7. **Third-party actions are pinned to a commit,** checked by `scripts/check_action_pins.py`. GitHub's own
   `actions/*` stay on major tags. Dependabot raises the pins.

## Alternatives considered

| Option | Why not |
| --- | --- |
| CI pushes `sha-<commit>` to GHCR, CD retags it | The image has to be in the registry before the smoke test can run it by digest, so a commit that then fails is already published. CI would also need write access to the packages. |
| One workflow with the deploy after the checks | CI also runs pull request code. Keeping the token that can publish and the Azure sign-in in another workflow is the simpler boundary. |
| Rebuild in CD from the build cache | Usually the same layers, never a guarantee, and never the same digest. |
| Keep a manual trigger limited to `main` | It would need its own way to find the CI run that verified the commit. Re-running a CD run already does this. |

## Consequences

- A release starts about two minutes later, after CI, and no longer builds anything.
- When several merges arrive while CI is busy, GitHub keeps only the newest waiting run. The commits between
  are never released on their own; the newest one contains them.
- **Re-running is deploying.** Re-running an old CD run deploys that commit again: the rollback, for 30 days
  (GitHub's limit for re-runs, and how long the archives are kept). Re-running an old commit's *CI* run does
  not: CD then publishes the images, sees that a newer commit has passed CI, and skips the deploy.
- In Azure an image is named by digest. The CD run's summary and the image's
  `org.opencontainers.image.revision` label lead back to the commit.
- The branch ruleset and the rules of the `production` environment are repository settings, not files. They
  are listed in the [development workflow](../guides/development-workflow.md#repository-settings).
- Base images are still named by tag. The tested and the deployed image are the same, but a later build of
  the same commit may differ.
