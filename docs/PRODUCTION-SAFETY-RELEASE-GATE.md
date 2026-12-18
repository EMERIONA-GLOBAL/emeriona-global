# EMERIONA GLOBAL — Production Safety Release Gate

## Controls included in this change

- Production-capable workflows are no longer triggered by ordinary branch pushes or pull-request events.
- Production workflows require an explicit manual dispatch confirmation, a main-branch reference, and the `production` GitHub Environment.
- Production workflows use dedicated `CLOUDFLARE_PRODUCTION_API_TOKEN` and `CLOUDFLARE_PRODUCTION_ACCOUNT_ID` secret names.
- Production workflow concurrency is configured to avoid cancelling an in-flight production operation where applicable.
- Pull-request quality checks remain separate from production deployment and remote D1 operations.

## GitHub repository settings still requiring an administrator

These settings are not stored in the Git tree and cannot be enforced by workflow YAML alone:

1. Protect `main`: require pull requests, at least one approval from someone other than the author, dismiss stale approvals, require conversation resolution, and block force-pushes and branch deletion.
2. Require the exact quality status checks for merge, including `EMERIONA GLOBAL Quality Gates`.
3. Configure the `production` Environment with required reviewers, restrict deployment branches to `main`, and verify that the two production-scoped secrets exist with least-privilege Cloudflare permissions.
4. Keep remote D1 migrations and Worker deployment unavailable to pull-request jobs and untrusted forks.
5. Review and test the emergency rollback procedure before enabling production deployment.

## Acceptance evidence

The candidate must pass the Quality Gates workflow on its exact head commit. The workflow's success does not prove that GitHub branch protection or Environment reviewer settings have been applied; those are repository settings and require separate administrative verification.

## Explicit non-actions

This change does not deploy a Worker, apply a remote D1 migration, write production data, create or rotate credentials, or change repository branch-protection settings.
