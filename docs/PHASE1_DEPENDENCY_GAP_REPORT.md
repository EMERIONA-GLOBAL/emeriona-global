# Phase 1 Dependency-Gap Report

## Decision

**PHASE 1 NOT ACCEPTED — PHASE 2 STOPPED**

Commercial implementation was not started because the mandatory Phase 1 acceptance gate identified unresolved critical dependencies.

## Repository Verification

- Repository: `EMERIONA-GLOBAL/emeriona-global`
- Verified default branch: `main`
- Verified HEAD before the gate: `ba1e7af3f8774c370100fdafc4f341c4dea326f0`
- HEAD subject: `fix(discovery): replace homepage discovery section with final visual`
- Working tree before the gate: clean
- Baseline branch created for this report: `phase1-dependency-gap-report`
- Baseline dependency installation and test:
  - `npm install --no-audit --no-fund`
  - `npm test`
  - Result: PASS (`tsc -b --pretty false`)

## Production Safety

**Current `main` result: FAILED / NOT ACCEPTED**

The verified `main` production deployment workflow is
`.github/workflows/production-deploy.yml`.

It currently:

- Triggers automatically on pushes to `main`.
- Deploys the Worker and static assets without an explicit production-deploy approval input.
- Uses the general Cloudflare API secret names.
- Does not require a protected production environment approval before deployment.

The verified `main` migration workflow state is not sufficient: the
remote D1 migration workflow must require explicit approval and a protected
production environment. PR #137 contains that proposed control, but that PR is
not merged and the control is absent from `main`.

Evidence:

- `.github/workflows/production-deploy.yml`
- `.github/workflows/d1-migrations.yml`
- PR #137: `security/production-workflow-approval-gates`

Required resolution:

- Merge and verify PR #137 or equivalent controls on `main`.
- Require explicit `yes` confirmation for production deployment.
- Require explicit `yes` confirmation for remote production migration.
- Restrict deployment and migration jobs to `main` and protected production environments.
- Remove automatic production deployment from push triggers.

## Authentication, Sessions, Authorization, and Tenant Isolation

**Current `main` result: FAILED / NOT ACCEPTED**

The verified `main` runtime request path in `apps/api/index.ts`:

- Allows public catalog queries only for a default tenant.
- Accepts `x-tenant-id` and `x-actor-id` as request context in the runtime path.
- Requires a trusted actor ID only for non-public use cases.
- Authorizes a use case through an injected predicate that only checks that the requested use case equals the route use case and that an actor ID is present.
- Does not validate an authenticated Bearer session in the current `main` runtime.
- Does not resolve principal state or permission grants from the identity database in the current request path.
- Does not establish a default-deny permission decision for protected use cases.

The proposed PR #136 implementation adds Bearer session hashing and D1
session validation, active tenant/identity/principal checks, permission lookup,
and authorization audit events. However:

- PR #136 is **OPEN** and **DRAFT**.
- It is not merged into `main`.
- The verified `main` runtime does not contain the proposed runtime controls.

Evidence:

- `apps/api/index.ts`
- `packages/runtime/src/http.ts`
- `packages/application/src/identity-authorization.ts`
- `packages/infrastructure/src/security/d1-identity-authorization.ts`
- PR #136: `security/identity-authorization-runtime`

Required resolution:

- Merge and verify PR #136 or equivalent controls on `main`.
- Remove client-controlled tenant and actor identity headers from protected request trust.
- Validate the Bearer token hash against an active D1 session, tenant, identity,
  and principal.
- Enforce default-deny, permission-specific authorization for every protected use case.
- Preserve tenant isolation throughout each use case and repository adapter.
- Add passing runtime integration and tenant-isolation tests.

## Production Database Writes

**No production database write was executed by this gate.**

The repository contains production smoke and verification scripts that can
execute remote D1 writes and deletes, but they were not run. The only database
action relevant to this gate was source inspection.

## HTML Link Integrity

- PR #139 is OPEN and not merged.
- PR #138 is CLOSED and was not merged.
- The current `main` HEAD is independent of PR #139's branch.
- The requested Phase 1 gate cannot report #139 or #138 as accepted on `main`
  until their final state and `main` integration are verified.

Evidence:

- PR #139: `quality/web-link-integrity-audit-v2`
- PR #138: `fix/homepage-discovery-anchor`
- `apps/web/scripts/audit-html-links.js`
- `apps/web/index.html`

Required resolution:

- Verify and merge or replace PR #139 on `main`.
- Verify the discovery fix represented by PR #138 is present or replaced by an
  equivalent implementation.
- Run the HTML-link integrity audit on the final `main` implementation.

## Pull Request State Summary

| PR | Title | State | Merge state | Phase 1 relevance |
|---|---|---|---|---|
| #137 | Production safety | OPEN, DRAFT | Not merged | BLOCKING |
| #136 | Identity authorization | OPEN, DRAFT | Not merged | BLOCKING |
| #139 | HTML link integrity | OPEN | Not merged | NOT YET VERIFIED |
| #138 | Discovery link fixes | CLOSED | Not merged | NOT YET VERIFIED |

## Acceptance Result

| Gate criterion | Result |
|---|---|
| Repository/branch/HEAD/working tree verified | PASS |
| Production deployment blocked by explicit approval | FAIL on `main` |
| Remote production database migration blocked | FAIL on `main` |
| Trusted session validation in runtime | FAIL on `main` |
| Default-deny permission authorization | FAIL on `main` |
| Tenant isolation in protected runtime path | FAIL on `main` |
| Relevant automated baseline test | PASS |
| PR #137 verified and integrated | BLOCKED |
| PR #136 verified and integrated | BLOCKED |
| PR #139 verified and integrated | BLOCKED |
| PR #138 verified and integrated | BLOCKED |

## Required Gate Re-entry

Do not begin Phase 2 implementation until all of the following are present on
the verified branch:

1. Merged and passing production approval controls.
2. Merged and passing trusted identity/session/permission controls.
3. Passing tenant-isolation and authorization integration tests.
4. Verified HTML integrity and discovery fixes.
5. A clean dedicated feature branch based on the accepted `main` state.

No production deployment, remote migration, payment-credential test, or
production database write occurred during this gate.

## Remediation Status at 2026-12-15

The live repository was refreshed. `main` remains at
`ba1e7af3f8774c370100fdafc4f341c4dea326f0`. The dedicated integration branch
`phase1-security-integration` was created from that verified `main`.

### Repository-wide pull request disposition

| PR | Live state | Disposition | Evidence |
|---|---|---|---|
| #137 | OPEN, DRAFT | Combined in integration branch; not merged to `main` | Commit `05dca38` |
| #136 | OPEN, DRAFT | Combined in integration branch; not merged to `main` | Commit `1f7e7f2` |
| #139 | OPEN | Combined in integration branch; not merged to `main` | Commit `8e8dbca` |
| #138 | CLOSED, not merged | Resolved in the integration branch by the same verified `#discovery` anchor fix | Added in `apps/web/index.html`; PR remains closed |
| #135 | CLOSED, not merged | Superseded by PR #136 and not retained separately | Open PR #136 is the corrected replacement |
| #134 | CLOSED, not merged | Superseded by later identity-runtime work | PR #136 contains the consolidated implementation |
| #119/#118/#115/#111/#78/#77/#76/#75/#73/#65 etc. | CLOSED/merged or abandoned | Obsolete/superseded visual or implementation branches; no unresolved evidence requires reopening | Live branch inventory reviewed |

The repository has many historical feature, verification, and closeout branches.
They are retained where they contain reproducible history and were not deleted.
No branch was force-pushed or deleted.

### Pending operations

- No remote production deployment was initiated.
- No remote production migration was initiated.
- No production database write was initiated.
- No real or sandbox payment transaction was initiated.
- PRs were not merged into `main` because required human approvals/reviews and
  protected-environment verification are not available in the local evidence.
- The integration branch is ready for review and approval.

### Implemented and tested on the integration branch

| Control or check | Status | Evidence |
|---|---|---|
| Bearer/session runtime authorization | PASS in isolated local test | `scripts/ha1-runtime-security-verification.sh` |
| Default-deny authorization | PASS | HA-1 script printed `unauthenticated: default-deny context verified` |
| Expired-session rejection | PASS | HA-1 script printed `expired-session: rejected` |
| Unauthorized-principal rejection | PASS | HA-1 script printed `unauthorized-principal: rejected` |
| Suspended-principal rejection | PASS | HA-1 script printed `suspended-principal: rejected` |
| Tenant-header spoof prevention | PASS | HA-1 script printed `cross-tenant-headers: ignored` |
| Active trusted-session tenant principal | PASS | HA-1 script printed `authorized-trusted-session tenant=ha1-tenant-b` |
| Production explicit approval inputs | IMPLEMENTED in branch | PR #137 workflow changes |
| HTML fragment integrity audit | PASS | Five HTML files audited, all fragment links passed |
| TypeScript/build | PASS | `npm test` and `npm run build` |
| Web build | PASS | `npm run build --workspace apps/web` |
| Workflow YAML parse | PASS | Ruby YAML parser parsed all workflow files |
| Local D1 migration validation | PASS | HA-1 isolated local migration and verification script |

### Required external approval

The following remain external and cannot be established by source code alone:

- GitHub branch protection and required review configuration for `main`.
- GitHub protected `production` environment approval requirements.
- Cloudflare production API token/account secrets with least privilege.
- Owner confirmation for merging PR #136, #137, and #139 onto `main`.
- Owner verification of actual production runtime behavior.
- Cloudflare environment binding verification for the D1 database.

### Phase 1 acceptance decision

**IMPLEMENTED ON WORKING BRANCH: PASS**

**MERGED INTO `main`: NOT VERIFIED**

**APPROVED FOR PRODUCTION: NOT VERIFIED**

Because external GitHub/Cloudflare configuration and production approval cannot
be independently proven from source evidence, Phase 1 is not accepted for
production. Phase 2 commercial implementation remains ineligible.
