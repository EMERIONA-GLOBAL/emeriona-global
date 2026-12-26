# Open Code Review integration — EMERIONA GLOBAL

## Status

Prepared on an isolated branch for review. This is a **manual, advisory skill integration only**. It does not install the OCR CLI, add dependencies, modify application code, change GitHub Actions, or grant deployment permissions.

## Upstream provenance

- Project: https://github.com/alibaba/open-code-review
- Upstream branch snapshot: `428089487c36fb6a6212076958ef53b389d25ff9`
- Upstream skill manifest: `skills/open-code-review/SKILL.md` (blob `1918823dfe5b2ab67a09a9fcd022ec63014c3a8a`)
- Upstream PR helper: `skills/open-code-review/scripts/review_pr.py` (blob `6c6d1882f81c8fb6c0a2d2758f0cccb251c637b8`)
- Upstream delegated skill: `skills/open-code-review-delegate/SKILL.md` (blob `5c3d0f1c961a32ff6d412a0ef1144ed8ad8fb115`)
- License: Apache-2.0; upstream LICENSE is included with the native skill.

The two upstream SKILL files are retained with an EMERIONA-specific safety overlay. The PR helper is copied unchanged. Review the upstream source before future updates; do not auto-update this vendored copy without a diff review.

## Included files

- `.agents/skills/open-code-review/SKILL.md` — native OCR workflow and verification/reporting requirements.
- `.agents/skills/open-code-review/scripts/review_pr.py` — isolated, SHA-pinned GitHub PR snapshot helper.
- `.agents/skills/open-code-review/LICENSE` — upstream Apache-2.0 license text.
- `.agents/skills/open-code-review-delegate/SKILL.md` — delegated review using the host agent model, without an OCR-side provider key.

## Security assessment

- Native mode requires the `ocr` CLI and a separately configured supported model provider. Do not paste credentials into chat.
- Delegation mode still requires the `ocr` CLI and host-agent authentication; it avoids a separate OCR provider credential.
- PR mode additionally requires Python 3 and authenticated GitHub CLI (`gh`). The helper resolves PR identity, fetches and verifies exact base/head SHAs into an isolated bare repository/worktree, refuses selected Git-filtering metadata changes and non-empty OCR MCP server configuration, and retains review artifacts for inspection.
- The helper launches the OCR CLI for the review itself. Treat it and its dependencies as executable third-party software; install/run only after a maintainer has reviewed the version and local environment.
- The helper's cleanup operation can remove its retained snapshot; the EMERIONA overlay requires explicit user consent before cleanup.
- The OCR tool sends reviewed source/diffs and context to the configured model provider. Reviewers must confirm provider data handling and applicable confidentiality requirements before reviewing private code.
- The OCR result is advisory. It does not replace CI, security testing, independent human approval, branch protection, or the production release gate.

## EMERIONA operating constraints

- Manual invocation only; no GitHub Actions or automatic PR/push integration is added here.
- No automatic fixes, commits, pushes, merges, production deployments, Cloudflare operations, D1 migrations, or secret changes.
- GitHub PR reviews must explicitly target `EMERIONA-GLOBAL/emeriona-global` and record base/head SHAs.
- Never execute untrusted PR code, tests, builds, package scripts, or binaries as part of verification.
- Keep original OCR findings and artifacts. Report reproduced and uncertain claims separately, preserving severity and coverage gaps.
- Obtain separate explicit approval before fixes, commits, pushes, merge, cleanup, or any deployment-related action.

## Installation and activation

The skills are placed in the repository's `.agents/skills/` discovery directory. This commit does **not** install the OCR CLI or configure an LLM provider. Once this PR is reviewed and merged, an authorized maintainer can install the CLI locally if needed:

```bash
npm install -g @alibaba-group/open-code-review
```

For native mode, configure the provider locally using OCR's documented interactive configuration. For delegated mode, use the host agent's configured model. Do not commit local OCR configuration, credentials, caches, snapshots, or reports.

Before first operational use, verify Git >= 2.41, Python 3 and authenticated `gh` for PR mode, the OCR CLI version, provider policy, and data-handling approval. Start with a non-sensitive test repository/PR; do not point the tool at production-sensitive changes until the maintainer approves the provider and workflow.

## Validation performed for this integration

- Source files fetched from the public upstream repository at the recorded blob revisions.
- Upstream skill manifest and PR helper inspected.
- Repository root package configuration inspected: no OCR dependency or install script is added.
- No application source, workflows, Cloudflare configuration, production settings, or secrets are changed by this integration.
- Runtime installation and OCR execution are intentionally not performed in this preparation step.
