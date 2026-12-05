# Integration guide

For someone who wants to reuse part of this prototype inside another product, or extend it. The prototype lives in its own folder, shares no code with the rest of the checkout, and no file outside the folder was modified.

## Module reuse map

| Module | Path | Reuse as-is? | Notes |
|---|---|---|---|
| Schemas | `src/engine/schemas.ts` | Yes | Zod only. |
| Library (catalogue, patterns, examples) | `src/engine/library.ts` | Yes, it is data | Add professions here. |
| Profile, interview, opportunities | `src/engine/profile.ts`, `interview.ts`, `opportunities.ts` | Yes | Pure functions over a `Profile`. |
| Validator | `src/engine/validate.ts` | Yes | Any generator's output goes through it. |
| Scenarios, scorer | `src/engine/scenarios.ts`, `evaluation.ts` | Mostly | `AnthropicChat` and `runLive` call the Messages API. Replace the provider to use another model. |
| Feedback and patch ops | `src/engine/feedback.ts` | Yes | |
| Entitlements | `src/engine/entitlements.ts` | Rewrite the plan table | Plans, prices and limits are product decisions. |
| Generator | `src/engine/generator.ts` | `TemplateGenerator` yes. `AnthropicGenerator` is Claude-specific. | Same `CapabilityGenerator` interface for another model. |
| Export adapters | `src/engine/export.ts` | `ClaudeAdapter` is Claude-specific. `UniversalAdapter` is portable. | Add an adapter per platform. |
| Store | `src/db/store.ts`, migrations | Adapt | `node:sqlite`. Every method takes a `userId`. Reimplement against Postgres with the same signatures. |
| Service | `src/app/service.ts` | Adapt | The orchestration layer. Replace session and identity assumptions. |
| HTTP | `src/server/app.ts` | Adapt | Hono routes. The security middleware is worth keeping. |
| MCP server | `src/mcp/server.ts` | Mostly | Uses `Service` and `Store`. Replace token verification with OAuth. |
| Web | `src/web` | Replace or restyle | React 19, hash router, no state library. |

## Embedding the engine in an existing application

1. Copy `src/engine` and `src/db` or depend on them as a package. They have no framework dependencies.
2. Map your identity to the `userId` that `Store` expects.
3. Call the `Service` methods you need. They throw `AppError(status, code, message, details)` with messages that are safe to show to users.
4. Keep `isShareable` as the only gate for what leaves the system. Do not write a second path to the profile.

## Adding a profession

A profession is data. Steps, with the files:

1. `schemas.ts`: add a value to `Archetype` only if you want a separate catalogue. A role that matches no archetype gets the `general` catalogue plus custom responsibilities from the user's own description, which already works.
2. `library.ts`: add responsibilities to `CATALOG` (title, blurb, pain chips, follow-up questions) with the archetypes they apply to. Update `detectArchetype` keywords. Add tool and constraint chips.
3. `library.ts`: add capability patterns to `PATTERNS` (description of at most 200 characters, workflow steps, quality standards, safety boundaries, edge cases, approval rules) and a synthetic worked example to `EXAMPLES`. Map each responsibility to a pattern.
4. `scenarios.ts`: add evaluation scenarios with synthetic materials and rubrics, including at least one negative scenario. A test asserts every pattern references real scenarios.
5. `demo.ts`: add a synthetic demo business with interview answers and facts. `buildDemoProfile` runs the real interview engine.
6. Run `npm test`. The engine tests generate and validate a capability for every opportunity of every demo profession.

The agency and landscaping examples are the template. They share no code beyond this data.

## Adding a platform

Implement `PlatformAdapter` in `export.ts`:

```ts
{ id, name, formats: [{ id, label, description, verification }], build(format, caps, { profile, baseUrl }) => { filename, mime, data, description } }
```

Set `verification` to `structure-validated-locally` only if a local structure check runs for that format. Anything else is `format-only-unverified-on-platform`. Register it in `ADAPTERS`. Use `renderContext(profile, cap.contextBindings)` so only shareable items are included.

## Adding a generator

Implement `CapabilityGenerator` (`mode`, `generate`). Treat the profile as untrusted data inside the prompt. Return a body that validates against `CapabilityBodySchema`. `generateCapability` assembles bindings and provenance, and the validator rejects unsafe output regardless of who produced it. Set `mode` honestly: the UI and the exports label it.

## Replacing simulated billing

`Service.simulateCheckout` sets a plan. Replace it with a payment provider checkout and a webhook that calls `store.setPlan`. `entitlements.check` already gates features by plan. Do not store card data. Tax and refunds are out of scope here.

## Replacing connector auth with OAuth

`src/server/app.ts` verifies the bearer in one place (`store.verifyToken`). Replace it with an OAuth resource-server check that returns the same `{ userId, scopes, tokenId }`. The MCP server needs nothing else. Serve Protected Resource Metadata and the `WWW-Authenticate` challenge as described in MCP-INTEGRATION.md.

## Things to keep when you adapt this

- The `stated | assumed | inferred` separation and `isShareable`.
- The evidence label on every evaluation run.
- The `generation.mode` and `review.status` labels. They are the difference between honest and misleading.
- Validation before save, before activation and before export.
- Audit rows that never contain content.
- Feedback as a proposal the user approves.
