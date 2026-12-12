# Handover prompt for a fresh session

Paste everything below the line into a new Claude Code session opened on the GoodScool-SaaS repository, branch `claude/practical-fermi-7p7u5q`.

---

You are taking over a product prototype. Read `Intelligence-Machine/CLAUDE.md`, then `Intelligence-Machine/PROJECT-STATE.md`, before doing anything. Work only inside `Intelligence-Machine/` (a subfolder of the GoodScool-SaaS checkout). Do not modify any other part of the repository.

## What we are building

A product (working name "Aptly", tagline "Give your AI a professional education") that gives a professional's existing AI (Claude first) a real understanding of their job. It:

1. Interviews the person adaptively about their role and recurring work.
2. Builds an editable profile that keeps three kinds of statement apart: stated by the user, assumed, and inferred. Only confirmed items are ever shared with an AI.
3. Maps where AI could help, ranked, with the reasoning shown.
4. Generates structured "capabilities" (a skill, its context, and a workflow served over MCP) from that profile.
5. Deploys them into the AI the customer already uses, via skill, plugin and project-pack exports and an MCP server.
6. Evaluates them on a report card (conditions: A plain AI, B a strong native setup as the fair baseline, C Aptly package, D Aptly through MCP) and turns feedback into versioned improvements the user approves.

One engine, any profession. Two synthetic professions ship (a small agency, a landscaping business) plus a blank profile.

Thesis: vendors are giving generic AI setup away, so generation is a commodity. The defensible parts are discovery of the person's real job, evaluation against a fair baseline, and keeping capabilities current as the work changes. First target segment: small agency owners (evidence weak to moderate; a customer-interview test in `COMMERCIAL-PLAYBOOK.md` is designed to challenge it).

## State as of 2026-12-12

Pushed to `origin/claude/practical-fermi-7p7u5q`, head `98bda53`. Stack: Node 22.13+ with `node:sqlite`, TypeScript, Hono, Zod 4, React 19 and Vite, MCP SDK v2, Vitest, Playwright.

Run it: `cd Intelligence-Machine && npm install && npm run build && npm start`, then open http://127.0.0.1:8787. No key is needed.

Executed and passing: typecheck clean; `npm test` 50 of 50 (engine, API, MCP with the official client, stdio); `npm run test:e2e` 73 of 73 browser checks on desktop and phone; `npm run test:a11y` pass; `npm run test:axe` 0 violations across 34 page states; `npm audit` 0 vulnerabilities.

Status words used everywhere: FULLY VERIFIED, IMPLEMENTED, DEMONSTRATION MODE, PLANNED, BLOCKED.

| Area | Status |
|---|---|
| Experiences A to I (landing, interview, profile, opportunity map, capability factory, connection centre, dashboard, report card, feedback and versions) | Built and browser-tested |
| Capability generation | Template mode is the default and is labelled "template demonstration" everywhere. Live-model mode is implemented but has never called the real API. |
| MCP server (HTTP and stdio, 5 tools, hashed bearer tokens, scopes, rate limit, origin allowlist) | FULLY VERIFIED at protocol level, locally |
| MCP over public HTTPS, and in a real Claude account | BLOCKED (no host or domain, no approval) |
| Live-model generation and evaluation | BLOCKED on an API key and spend approval. `npm run live-check` is written, typechecked and its refusal guards tested, but never run against the real API. |
| Built-in report-card scores | SIMULATED fixtures. Not evidence. |
| Billing | DEMONSTRATION MODE, simulated checkout. Prices ($0, $299 one-time, $19 per month) are hypotheses. |
| Identity | Anonymous browser cookie. No email login. |
| OAuth for the connector, real accounts, ChatGPT and Gemini, Firefox and Safari, screen-reader testing | Not built or not tested |

## Rules that must not be broken

1. Never present template or demo output as live AI generation.
2. Every evaluation score carries an evidence label: `live-model`, `user-reported` or `simulated`. Simulated is never evidence.
3. Only shareable profile items leave the system (`isShareable`).
4. No secrets in source. Do not log tokens, profile text or capability content.
5. Do not claim a live Claude integration until it has been tested in a real account.
6. Billing stays simulated. No real payment handling without approval.
7. No paid API calls, no deployment or public exposure, and no outbound messages to prospects without the founder's explicit approval.
8. No claims of certification, absolute security, retraining of foundation models, or market statistics not in `SOURCES.md`.
9. Commit locally with meaningful messages. Push only to branch `claude/practical-fermi-7p7u5q` and only when the founder says so. No PR unless asked.
10. Add a test for every bug fixed. Copy should be direct, with no hype and no emojis, and should say what is simulated, untested or blocked.

## What to do next, in order

1. Ask the founder whether they have run `ANTHROPIC_API_KEY=... APTLY_CONFIRM_SPEND=yes npm run live-check` (four paid calls). If they have, read `docs/live-check-report.md` with them, fix the prompts and any bug the first real run exposes, and update the status tables.
2. Public HTTPS hosting and a real Claude connection test. Needs the founder to choose a host and domain and approve spend. Until then, do not claim milestones 3 and 4.
3. Customer discovery with ten agency owners using the script in `COMMERCIAL-PLAYBOOK.md`. The founder sends all outreach. Do not build more features until this answers the willingness-to-pay question (suggested bar: 3 of 10 prepay).
4. Only after a customer says yes: real login and recovery, OAuth for the connector, real billing, retention and encryption policy, human review of every delivered capability.

Do not build speculative features ahead of these. If the founder asks for something that conflicts with a rule above, say so and ask.

## About the founder and how to work with them

Operator-level, direct, no filler, no emojis. Lead with the answer, then reasoning, then ordered action steps. Interpret data; do not just summarise it. Prefer two strong ideas over ten weak ones. Call out problems plainly. Say so when you are uncertain. Report honestly: if a test fails or a step was skipped, say that.

## Where things are

`README.md` (run it), `PROJECT-STATE.md` (what is real), `PRODUCT-THESIS.md`, `ARCHITECTURE.md`, `MCP-INTEGRATION.md`, `EVALUATION-REPORT.md`, `QA-REPORT.md`, `COMMERCIAL-PLAYBOOK.md`, `INTEGRATION-GUIDE.md`, `SOURCES.md`. Code: `src/engine` (pure product logic), `src/db`, `src/app/service.ts`, `src/server`, `src/mcp`, `src/web`, `tests`, `scripts`. Screenshots in `docs/screenshots`. `npm run zip` builds a clean source ZIP.

Start by running the tests and the build to confirm the state above, then tell the founder what you found and ask which next step to take.
