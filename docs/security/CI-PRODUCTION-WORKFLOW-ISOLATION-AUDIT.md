# CI / Production Workflow Isolation Audit

Audit baseline: `main` at `5d424cad419d6fea413774e49bf3b476732153f0`
Working branch: `safety/ci-production-isolation`

## Scope and safety boundary

This change set isolates GitHub Actions production operations from pull-request and automatic main-push execution. It changes workflow triggers and job-level Environment gates; it does not modify application runtime, D1 schema/data, Cloudflare resources, or production deployments.

No production workflow was executed. Draft PR #152 is open for review. No merge or production deployment has occurred.

## Remediation applied

- All existing production workflows that perform remote D1 operations, Worker deploys, production smoke tests, or production data mutations now use `workflow_dispatch` rather than pull-request or automatic main-push triggers.
- Remote-operation jobs are attached to the GitHub Environment named `production`.
- The four payment verification workflows, cart item/update, and partner-service verification were explicitly corrected after review so their jobs remain runnable only from manual dispatch.
- `quality-gates.yml` retains push/PR execution for local install, typecheck, unit tests, and builds. Its C11 remote migration/deploy/smoke job is isolated behind manual dispatch and the `production` Environment.
- `production-deploy.yml` and `cover-alias-deploy.yml` are manual-only and use the `production` Environment.
- `d1-migrations.yml` is manual-only and uses the `production` Environment.
- A read-only, manual `claude-assistant.yml` workflow is included; it grants read permissions and restricts Claude to Read/Glob/Grep.
- The Market Center integration branch has a separate local-only workflow for build, unit checks, and browser verification. It does not deploy or access remote D1.

## Market Center deployment verification

The production deployment workflow now builds the web workspace first, producing the same-origin Three.js bundle, then verifies:
- the dedicated `/market-center/` route and required page markup;
- the generated 3D runtime bundle is present and non-empty;
- all eleven original GLB files return valid glTF binary headers and version 2;
- the flagship panorama returns a valid WebP payload;
- existing homepage, Discovery, and health checks.

These checks run only when a human manually dispatches the production deployment workflow after the code has been merged and the protected Environment allows it.

## Remaining account-level controls

YAML cannot configure GitHub Environment protection. A repository owner must confirm that the `production` Environment has required reviewers enabled and that the intended reviewer(s) are selected. Branch protection / rulesets for `main` must also be verified in repository settings. These settings have not been independently verified from this branch.

## Validation status

- Workflow files were reviewed for automatic remote-operation triggers.
- All remote-operation workflows identified in the audit are now manual-dispatch only and have a job-level `environment: production` gate.
- Local Market Center build and test workflow is configured separately; browser proof is pending its next GitHub Actions run.
- No production workflow was run.
- Draft PR #152 is open; no merge or deployment has occurred.
