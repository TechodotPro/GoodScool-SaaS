# Project state

Date: 2026-12-05. Git: the project folder is a subfolder of the existing GoodScool-SaaS checkout, on the session branch `claude/practical-fermi-7p7u5q` (the branch the session environment designates; no existing branch was changed). The folder was not turned into its own repository. Commits are local; nothing has been pushed, and nothing outside `Intelligence-Machine/` was modified.

## Verdict in one paragraph

A working prototype of the full loop exists and is tested: interview, profile, opportunity map, capability generation (template mode), validation, versioning, export, scoring, feedback, plans, share preview, funnel metrics, and an MCP server verified with the official client. It is **not** a sellable self-serve product. It has not run a live model, has not been connected to a real Claude account, has no real accounts or billing, and nobody has been asked whether they would pay. The next step is customer discovery with the founder-led pilot in `COMMERCIAL-PLAYBOOK.md`, preceded by one authorised live-model run.

## Status by component

| Component | Status | Evidence |
|---|---|---|
| Interview engine (adaptive, skippable, consent) | FULLY VERIFIED | Engine tests, browser journey |
| Profile with provenance and sharing rule | FULLY VERIFIED | Tests assert unconfirmed items never leave |
| Opportunity engine | FULLY VERIFIED | Tests on two professions; reasoning shown in UI |
| Capability generator, template mode | FULLY VERIFIED | Every opportunity of both professions generates a valid capability |
| Capability generator, live model mode | IMPLEMENTED | Mocked HTTP tests only. Never called the real API. |
| Validator | FULLY VERIFIED | Blocks injection, secrets, hype, unsupported actions, unapproved external output |
| Versioning, edit, restore | FULLY VERIFIED | API test and browser |
| Skill zip export | FULLY VERIFIED structurally | Checked locally against the documented layout. Not uploaded to a live Claude. |
| Plugin, project pack, JSON, universal markdown export | IMPLEMENTED | Unit tested. Not run on a live platform. |
| MCP server, HTTP and stdio | FULLY VERIFIED at protocol level | 14 tests with the official client, plus browser-created token driving the live server |
| MCP over public HTTPS | BLOCKED | No host, domain or approval |
| MCP in a real Claude account | BLOCKED | Depends on the above |
| MCP OAuth | PLANNED | Static bearer tokens only |
| Evaluation harness and user-reported scoring | FULLY VERIFIED | |
| Live-model evaluation | BLOCKED | Needs key and spend approval |
| Simulated fixtures | DEMONSTRATION MODE | Written by us, labelled SIMULATED, not evidence |
| Feedback to version loop | FULLY VERIFIED | API and browser |
| Plans, entitlements | IMPLEMENTED | Gates tested. Prices are hypotheses. |
| Billing | DEMONSTRATION MODE | Simulated and labelled |
| Share preview and funnel | IMPLEMENTED | Local only; nothing published |
| Data export and delete | FULLY VERIFIED | |
| Web UI | IMPLEMENTED | Browser journey on desktop and phone, accessibility smoke, axe-core scan with 0 violations (automated rules only). No screen-reader testing. |
| ChatGPT and Gemini integration | PLANNED | Export text only |
| Public deployment | BLOCKED | Not approved |
| Real accounts and login | PLANNED | |

## Decisions made independently (and why)

| Decision | Reason | Reversible? |
|---|---|---|
| Product name "Aptly" | Temporary. Not checked for trademarks or domains. | Yes. Find and replace. |
| First segment: small agency owners | Best fit on repeatable work, owner as buyer, price tolerance. Evidence weak to moderate. | Yes, and the interview test in the playbook is meant to challenge it. |
| Second profession: landscaping | Chosen to prove the engine is not agency-shaped, not because the research favours it. | Yes. |
| Lead with discovery and evaluation, not generation | Vendors give generation away. | Core to the thesis. |
| Template mode by default, live model opt-in | No paid calls without approval. Honest labelling instead of a fake. | Yes. |
| Static bearer tokens for MCP now, OAuth later | Claude supports header tokens for custom connectors. OAuth is real work and needs a host. | Yes. |
| `node:sqlite`, one process | Zero setup. | Swap `Store`. |
| Stateless MCP on SDK v2, both protocol eras | Claude docs still describe the 2025 handshake. | |
| Hash-router SPA, hand-written CSS | No extra dependencies. | |
| Self-hosted fonts (fontsource, OFL licence) | No third-party font requests. | |
| Anonymous workspace sessions | Fastest path to a testable prototype. Clear limit documented. | Replace with real auth. |
| Simulated checkout at $0 / $299 / $19 | Exercises entitlement gates. Prices are placeholders. | |
| Commit only inside `Intelligence-Machine/` on the session branch, no push | Brief said not to touch existing files or push. No separate repository was created; the session branch is the one the environment designates. | Yes: copy the folder out to make it its own repository. |

## Honesty rules (also in CLAUDE.md)

Template output is never shown as AI output. Every score has an evidence label. Only confirmed, shareable items leave the system. No claim of a live Claude connection until tested. No market statistics except those in SOURCES.md with their confidence level.

## Open items before a real customer

Ordered by what unblocks the most:

1. **One authorised live run.** `ANTHROPIC_API_KEY=... APTLY_CONFIRM_SPEND=yes npm run live-check` generates one capability with a real model and scores one scenario under conditions A, B and C, then writes `docs/live-check-report.md` to read. The script typechecks and its refusal guards were exercised, but it has never run against the real API, so expect to fix something. Read the output, fix the prompts. This turns the biggest untested claim into a known quantity. Check the provider price list first; the call count is four.
2. **Customer discovery.** Ten agency owners with the script in the playbook. Do not build more until this answers H1 and H2.
3. **Public hosting on HTTPS**, then test the custom connector in a real Claude account with a header token. Decide the hosting provider and domain (needs approval and spend).
4. **Real identity.** Email login or OAuth sign-in and account recovery.
5. **OAuth for the connector** if more than one user per organisation is expected.
6. **Real billing**, only after a customer says yes.
7. **A person reads every capability** before it is delivered, as the pilot offer promises.
8. Privacy basics for real data: retention policy, encryption at rest, a data processing agreement.
9. Further profession patterns from real customers, not guesses.

## Known weaknesses

- Template capabilities are only as good as the patterns we wrote. They read as structured drafts, not tailored writing.
- Rubrics were written by the builder alongside the patterns.
- The interview time ("about ten minutes") is measured per workspace but has not been timed with a real user.
- The Growth page shows only real workspaces, so it is empty until people use it.
- Screenshots are 17 MB in the repository (the phone captures are the large part). The ZIP omits the phone ones.

## How another agent continues

1. Read `CLAUDE.md`, this file, then `ARCHITECTURE.md`.
2. `npm install && npm test && npm run build && npm run test:e2e`. All should pass.
3. Pick from the open items above. For product-direction items, ask the founder.
4. Keep the honesty rules. Add a test for any bug fixed. Commit locally with a meaningful message. Do not push without the founder's say-so.
