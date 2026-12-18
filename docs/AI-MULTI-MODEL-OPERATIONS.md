# EMERIONA GLOBAL — Multi-Model Development Operations

## Status and scope

This repository contains governed GitHub Copilot instructions and task-scoped agent profiles. These files define how supported AI development tools must operate; they do not install provider SDKs, provision model access, or activate models in a user's GitHub or editor account.

## Supported provider paths

| Provider path | Configuration boundary | Repository policy |
| --- | --- | --- |
| GitHub Copilot Models | GitHub Copilot account, organization policy, and editor model picker | Use only models actually exposed to the signed-in account. Do not assume entitlement or availability. |
| OpenAI BYOK | User-managed local editor/provider integration and secure credential store | API keys stay outside the repository and outside prompts, logs, and artifacts. |
| Anthropic | User-managed local editor/provider integration and secure credential store | Provider credentials stay local; model availability and tool compatibility must be tested in the user's environment. |
| Ollama | User-managed local Ollama service and editor integration | Requires a reachable Ollama endpoint and a compatible locally available model. Do not assume Android or a hosted Codespace provides a local Ollama runtime. |

No provider credentials, `providers.json`, `.env`, or local model cache belongs in source control. If a local tool requires a `providers.json` file, create it only in the user's local configuration directory and keep it excluded from Git.

## Agent responsibilities

- **Security Agent:** read-only threat review of authentication, authorization, tenant isolation, secrets, and production workflows.
- **Engineering Agent:** architecture-preserving implementation on an explicitly requested feature branch.
- **Testing Agent:** deterministic regression and security test design and execution; never weakens tests.
- **Independent Reviewer:** reviews the full diff and exact-commit evidence independently of the implementer.

Agents cannot approve their own work, merge pull requests, change branch protection, deploy Workers, run remote D1 migrations, or authorize production writes.

## Required provider qualification

Before a provider/model is accepted for engineering use, record:
1. Provider and exact model identifier/version.
2. Account entitlement and model availability evidence.
3. Tool-calling support and permission behavior.
4. Streaming behavior and interruption/error handling.
5. Context-window limits and truncation behavior.
6. Latency and cost observations for representative repository tasks.
7. Secret-handling and data-retention settings.
8. Results of prompt-injection and untrusted-repository-content tests.

A model's ability to generate code is not proof that it can safely execute repository tools. Tool permissions must be evaluated separately.

## Execution policy

Read-only inspection is the default. Write access is limited to task-scoped feature branches. Production credentials must not be made available to agents. Human review remains mandatory for merges, protected-branch changes, production deployments, remote migrations, and production data changes.

## Current verification boundary

The agent instruction and profile files are committed in this phase branch. Their presence is repository evidence only. Provider authentication, account-level model selection, BYOK credential wiring, Anthropic integration, Ollama connectivity, streaming, and tool-calling qualification have not been exercised from this repository session and must not be reported as operationally enabled.
