# EMERIONA GLOBAL — Governed AI Development

## Scope
These instructions apply only to the EMERIONA GLOBAL repository. Do not modify or reference the separate MONEY PARTY WORLD / Spin & Win project.

## Engineering rules
- Preserve the existing architecture and approved product scope. Do not rebuild, broaden, or silently reduce scope.
- Inspect the current branch, working tree, relevant code, tests, and workflow effects before proposing changes.
- Prefer small, reviewable changes with explicit rationale. Do not delete or overwrite existing work without proving it is obsolete and obtaining approval where scope may change.
- Never claim a test passed unless it was actually executed against the exact commit under review. Distinguish static inspection, typechecking, unit tests, integration tests, and production verification.
- Add or update tests for every behavior change. Do not weaken, skip, or remove tests to obtain a green check.
- Treat tenant identity, sessions, authorization, payment, catalog publication, and audit data as security-sensitive.

## Production safety
- Default to read-only inspection.
- Never deploy, run remote D1 migrations, mutate production data, rotate secrets, change production bindings, or invoke production smoke workflows without explicit human approval for that exact operation.
- Pull-request workflows must not access production credentials or perform production writes.
- Production workflows must require a protected production environment, explicit manual confirmation, least-privilege production-scoped secrets, and a main-branch guard.
- Never place secrets, access tokens, or private provider credentials in source control, logs, prompts, or artifacts.

## Identity and authorization
- Enforce default-deny. Missing, invalid, expired, revoked, suspended, cross-tenant, or insufficiently privileged identities must be rejected.
- Never trust client-supplied actor or tenant headers as authenticated identity.
- Derive tenant and principal context from a validated server-side session, and enforce tenant scoping at every data boundary.
- Record authorization decisions without logging bearer tokens or other credentials.

## Multi-model usage
- Use only providers and models explicitly enabled by the user or organization.
- Do not assume that a model is available in the current Copilot subscription or runtime.
- Keep provider credentials in local secure credential stores or approved secret managers. Never commit `providers.json`, `.env`, or credential files.
- Agents are advisory and task-scoped. They cannot approve their own work, merge pull requests, deploy, or authorize production changes.
- Require an independent review for security-sensitive changes. Human approval remains mandatory for merge and production operations.

## Required delivery format
For each change, report the exact branch and commit, changed files, commands actually run, exact test results, remaining risks, and links to CI evidence. If execution is unavailable, state that limitation and do not imply validation.
