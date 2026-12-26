# CI / Production Workflow Isolation Audit

Audit baseline: `main` at `5d424cad419d6fea413774e49bf3b476732153f0`
Working branch: `safety/ci-production-isolation`

## Scope and safety boundary

This audit covers GitHub Actions workflow definitions only. No application source, UI, assets, D1 schema/data, Cloudflare configuration, or production resources are changed. No workflow was executed as part of this audit.

## Findings

The workflow directory contains 41 YAML workflow files. Multiple workflows combine local checks with remote production operations. In particular:

- `billing-query-production-verification.yml` is triggered by `pull_request` to `main` and includes Worker deployment plus remote D1 reads/writes.
- `c11-partner-intelligence-verification.yml` and `c9-marketplace-publication-verification.yml` include `pull_request` triggers and production migration/deploy/smoke steps.
- `cart-item-add-verification.yml`, `cart-update-verification.yml`, `catalog-product-update-production-verification.yml`, `catalog-service-update-production-verification.yml`, `checkout-execute-verification.yml`, `fulfillment-execute-verification.yml`, `order-create-verification.yml`, `order-update-verification.yml`, `partner-product-update-production-verification.yml`, `partner-service-update-verification.yml`, `partner-update-production-verification.yml`, and payment verification workflows also combine PR triggers with remote D1 migrations and/or Worker deployment.
- `quality-gates.yml` contains a PR-number-specific job that applies a remote D1 migration, deploys a Worker, and runs a production smoke test. Therefore, the otherwise local quality workflow is not fully local-only.
- `c12-order-lifecycle-verification.yml` is triggered on pushes to `main` and performs remote D1 migration, deployment, and data mutation.
- `production-deploy.yml` and `cover-alias-deploy.yml` deploy automatically on pushes to `main`.
- `c1` through `c8`, `e2`, `ha1`, and several production-smoke workflows contain Cloudflare operations or production smoke tests. Some are currently restricted to branch pushes or manual dispatch, but do not yet consistently require a protected GitHub Environment.

## Required remediation design

1. Keep `quality-gates.yml` as the PR validation path: install, typecheck, unit tests, and builds only. Remove its PR-number-specific remote production job without deleting the local test coverage.
2. For workflows with remote D1, Cloudflare deploy, production smoke, or production data mutation, remove PR and automatic main-push execution paths. Retain a deliberate `workflow_dispatch` path.
3. Attach the protected `production` Environment to every job that can access production secrets or perform remote production operations. Configure required reviewers in GitHub Environment settings; YAML alone cannot create the reviewer policy.
4. Preserve existing test scripts and assertions. Where production verification currently includes local checks, keep equivalent local checks in PR quality gates.
5. Inspect all changed workflow diffs and validate YAML plus trigger/job conditions before opening any PR. Do not run production workflows during validation.

## Current status

Audit only. No workflow files have been modified yet. No PR has been opened. No merge or deployment has occurred.
