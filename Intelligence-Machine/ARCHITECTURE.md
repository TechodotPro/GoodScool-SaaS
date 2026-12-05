# Architecture

## Shape

```
Browser (React SPA)  --/api, cookie-->  Hono HTTP app  --> Service --> Engine (pure) 
Claude / MCP client  --/mcp, bearer-->        |                |-----> Store (node:sqlite)
                                              +---- MCP server (per request, scoped to one user)
```

Layering rule: **the engine knows nothing about HTTP, SQLite, React or Claude.** `src/engine` imports only Zod and other engine files, apart from `generator.ts` (HTTPS call to the Messages API) and `export.ts` (platform adapters). Everything above it can be replaced.

| Layer | Path | Responsibility |
|---|---|---|
| Schemas | `src/engine/schemas.ts` | Zod schemas for every record. The single source of truth. |
| Library | `src/engine/library.ts` | Data-driven catalogue: 13 responsibilities, 13 capability patterns, role detection, chips. A new profession is data, not code. |
| Profile | `src/engine/profile.ts` | Provenance-aware statements, sharing rule, bindings, staleness. |
| Interview | `src/engine/interview.ts` | Adaptive state machine. Next question depends on archetype, chosen responsibilities, pains and AI usage. |
| Opportunities | `src/engine/opportunities.ts` | Scoring and explanation from the user's own numbers. |
| Generator | `src/engine/generator.ts` | `TemplateGenerator` (mode `template-demo`) and `AnthropicGenerator` (mode `llm`). Same interface. |
| Validator | `src/engine/validate.ts` | Deterministic structural and safety checks. Errors block activation and export. |
| Evaluation | `src/engine/scenarios.ts`, `evaluation.ts` | 14 scenarios with rubrics, scorer, conditions A to D, fixtures. |
| Export | `src/engine/export.ts` | `PlatformAdapter` implementations. |
| Feedback | `src/engine/feedback.ts` | Feedback becomes `PatchOp` proposals. |
| Entitlements | `src/engine/entitlements.ts` | Plans, limits, feature gates. |
| Store | `src/db/store.ts`, `src/db/migrations` | SQLite persistence. Every read takes a `userId`. |
| Service | `src/app/service.ts` | Orchestration, error model (`AppError`), entitlement gates. |
| HTTP | `src/server/app.ts`, `index.ts` | Routes, headers, body limits, static serving. |
| MCP | `src/mcp/server.ts`, `stdio.ts` | Five tools, scoped to the token's user. |
| Web | `src/web` | React 19 + Vite, hash router, hand-written CSS. |

## Core data model

**Profile.** `role`, `business`, `archetype`, `tasks[]` (the user's stated responsibilities with frequency, hours, pain 1 to 5, pain points, inputs, deliverable, details), `statements[]`, `aiPlatforms`, `consent`, `interview` (answers, skipped steps, start and end time).

**Statement.** `section` (objective, tool, constraint, preference, knowledge, ai), `text`, `basis`, `evidence`, `status`, `confirmed`, `shareWithAI`.

- `stated`: the user said it.
- `assumed`: a safe default we added. Starts unconfirmed.
- `inferred`: derived from stated answers, always with visible evidence text. We make no psychological or sensitive inference.

**Sharing rule (`isShareable`).** A statement leaves the system (export, MCP) only if it is active, `shareWithAI` is true, and it is `stated` or `confirmed`. This single function is used by every exporter and the MCP server. Tests assert that unconfirmed assumptions never appear.

**Capability.** The body (name, slug, description, use case, invocation, inputs, workflow steps, decision criteria, output format, quality standards, examples, edge cases, safety boundaries, human approval, tool requirements, custom notes, scenario ids) plus: `status` (draft, active, disabled), `version`, and `provenance`:

- `generation.mode`: `template-demo` or `llm`, plus provider and model. Never blurred.
- `review.status`: `machine-generated`, `user-edited` or `expert-reviewed`. Only the operator endpoint can set the last one, and any later user edit drops it back to `user-edited`.
- `sources`: references to the profile items it was built from, each with a hash.

**Bindings and staleness.** Capabilities do not copy profile text. They hold references (`profile.role`, `task:<id>`, `statement:<id>`). Context is rendered from the current profile at export and at MCP read time, using only shareable items. Each reference's hash is stored at generation time. If the hash no longer matches, the capability is reported as possibly out of date and the UI says which items changed.

**Versions.** `capability_versions` stores the full capability JSON per version with a note and a source (`generated`, `user-edit`, `feedback`, `restore`). Writes use a version conflict check. Restore creates a new version.

## Data flows

**Interview to profile.** `GET /interview` returns the next step. `POST /interview/answer` validates and stores the answer. After the consent step, `POST /interview/finish` runs `finalizeProfile`, which writes stated statements, adds assumptions (excluded until confirmed) and evidenced inferences.

**Profile to opportunity map.** `discoverOpportunities` maps each stated responsibility to a capability pattern and scores it: impact 40%, feasibility 25%, frequency 20%, fit 15%. Inputs are the user's own frequency, hours and difficulty. Up to two "suggested from role" opportunities are added with lower confidence and no time figure. Time shown is the user's number multiplied out. We never claim a saving.

**Opportunity to capability.** `generateCapability` builds a context from the profile, calls a `CapabilityGenerator`, assembles the capability with bindings and provenance, and runs the validator. A capability that fails validation is not saved. The plan limit is checked first.

**Capability to Claude.** Two routes, both from the same stored capability:
1. Export (`ClaudeAdapter`): `skill-zip` (folder at zip root, `SKILL.md` with frontmatter limited to the fields claude.ai accepts, `references/` for workflow, quality criteria, context, examples), `plugin-zip` (skills plus `.mcp.json` only for an https base URL), `project-pack` (instructions and knowledge text to paste), `capability-json`. The skill zip is structure-checked before it is returned.
2. MCP: the live connector.

**Feedback to new version.** Feedback is a typed payload. `proposeFromFeedback` returns a summary and `PatchOp[]` (add step, edit step, remove step, add edge case, add or remove quality standard, set output format, add note). Nothing changes until the user approves. Approval applies the ops, validates, saves a new version and records which version it produced. Feedback that tries to smuggle in an injection or secret fails validation and nothing is saved.

**Evaluation.** Each scenario has a task, synthetic source material and a rubric of deterministic checks (required terms, forbidden terms, sections, word limits, no figures that are not in the material). Four conditions: A plain, B strong native baseline (same approved facts, well-written instructions, no capability structure), C generated package, D connector (manual only). Every stored run carries an evidence label: `live-model`, `user-reported` or `simulated`.

## Interfaces designed to be swapped

| Interface | Implementations today | To add another |
|---|---|---|
| `CapabilityGenerator` | `TemplateGenerator`, `AnthropicGenerator` | Implement `generate(ctx, pattern)` returning a body. The validator is the safety net for any generator. |
| `ModelProvider` (evaluation) | `AnthropicChat` | Implement `complete(system, user)`. |
| `PlatformAdapter` | `ClaudeAdapter`, `UniversalAdapter` | Implement `build(format, caps, ctx)`. |
| Entitlements | `PLANS` and `check` | Replace `simulateCheckout` with a payment provider webhook. |

## Prototype-grade versus production controls

| Concern | In the prototype | What production needs |
|---|---|---|
| User identity | Anonymous cookie session bound to a workspace. No email, no password. Clearing cookies loses a non-demo workspace. | Real accounts, email verification or OAuth sign-in, account recovery. |
| Connector auth | Hashed static bearer tokens, scoped, revocable. | OAuth 2.1 per the MCP authorization spec. |
| CSRF | SameSite=Lax httpOnly cookie plus JSON-only writes (415 otherwise). | Same, plus CSRF tokens if cross-site embedding is ever needed. |
| Transport | HTTP on localhost by default. | TLS everywhere, HSTS, reverse proxy. The cookie is `Secure` automatically when the base URL is https. |
| Rate limiting | In-memory, MCP only. | Shared store, applied to the whole API. |
| Storage | One SQLite file. Not encrypted at rest. | Managed database, encryption at rest, backups, per-tenant keys for sensitive fields. |
| Logging | Name-only error logging, audit log of actions without content. | Structured logs with redaction tests, retention policy. |
| Billing | Simulated. No payment data touched. | Payment provider, webhooks, tax. |
| Privacy | Export and delete are implemented. | Retention schedule, DPA, subprocessor list, data residency decisions. |
| Operator tooling | One header-key endpoint for expert review, off unless a key is set. | A real operator console with identity and audit. |
| Live model | Mocked-HTTP tests only. | Real-key tests, cost caps, retries with backoff, output moderation. |

We do not claim certification or absolute security. See QA-REPORT.md for what was actually probed.

## Scaling notes

SQLite and a single Node process fit hundreds of users, not thousands. Moving to Postgres means reimplementing `Store` against the same method signatures. The MCP handler is stateless, so it scales horizontally once tokens and rate limits live in shared storage.
