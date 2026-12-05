# Aptly: give your AI a professional education

**Prototype.** Working name. Interviews a professional, maps where AI could help, builds structured capabilities from their real job, deploys them into the AI they already use (Claude first), then evaluates and improves them. One engine, any profession.

Read in this order: this file, `PROJECT-STATE.md` (what is real), `PRODUCT-THESIS.md` (why), `QA-REPORT.md` (what was tested).

## Run it

Requires Node 22.13 or newer.

```bash
cd Intelligence-Machine
npm install
npm run build
npm start
```

Open http://127.0.0.1:8787. No key, account or network access is needed.

For development with live reload (API on 8787, web on 5173):

```bash
npm run dev
```

Click a demo workspace on the landing page (fictional agency or landscaping business) or start blank.

```bash
npm test             # 50 tests: engine, API, MCP with the official client, stdio
npm run build        # needed before the next two
npm run test:e2e     # real browser journey, desktop and phone, writes docs/screenshots
npm run test:a11y    # accessibility smoke test
npm run test:axe     # axe-core WCAG scan of every page and capability tab
npm run live-check   # needs ANTHROPIC_API_KEY and APTLY_CONFIRM_SPEND=yes; paid calls; NOT run yet
npm run zip          # clean source ZIP (no node_modules, no secrets)
```

Optional settings (see `.env.example`): `PORT`, `APTLY_DB_PATH`, `APTLY_BASE_URL`, `ANTHROPIC_API_KEY` (enables live generation and evaluation, which cost money), `APTLY_MODEL`, `APTLY_OPERATOR_KEY` (enables the operator review endpoint).

## What it does

| Experience | Where | Status |
|---|---|---|
| A. Landing page with an interactive role preview | `/` | IMPLEMENTED, browser-tested |
| B. Adaptive discovery interview | Interview | FULLY VERIFIED |
| C. Editable profile, stated / assumed / inferred kept apart | Profile | FULLY VERIFIED |
| D. AI opportunity map with reasoning | Opportunities | FULLY VERIFIED |
| E. Capability factory (generate, validate, edit, activate) | Opportunities, My AI capabilities | FULLY VERIFIED in demonstration mode. Live model path IMPLEMENTED, not run against the real API. |
| F. Connection centre, skill and plugin export, MCP connector | Connect, Export tab | Export: structure-checked locally. MCP: FULLY VERIFIED at protocol level. Public hosting and real Claude: BLOCKED. |
| G. "My AI capabilities" dashboard | My AI capabilities | FULLY VERIFIED |
| H. Report card, conditions A to D | Report card tab | Harness FULLY VERIFIED. Live comparison BLOCKED (needs a key). Built-in examples are SIMULATED. |
| I. Feedback to a reviewed new version, with history and restore | Improve and Versions tabs | FULLY VERIFIED |
| Pricing and billing | Plans | DEMONSTRATION MODE (simulated) |
| Share preview and funnel metrics | Settings, Growth | IMPLEMENTED (local only) |
| Export and delete your data, audit log | Settings | FULLY VERIFIED |

Status words: **FULLY VERIFIED** (executed and checked in this repository), **IMPLEMENTED** (built, only partly tested), **DEMONSTRATION MODE** (works, but simulated or template-based and labelled so), **PLANNED** (not built), **BLOCKED** (needs something we do not have or are not allowed to use).

## The honest limits

- Capabilities are assembled from templates unless a model key is configured. Every capability shows which. Template output is never presented as AI generation.
- No live-model evaluation has been run. The scores you can load without a key are simulated fixtures and are labelled so.
- It has **not** been connected to a real Claude account. The MCP server works with the official MCP client locally. A public HTTPS host is needed first.
- Billing is simulated. No payment data is touched.
- Identity is an anonymous browser session. There is no email login.

## Documents

| File | Purpose |
|---|---|
| `PROJECT-STATE.md` | Component status, decisions, open items, how to continue |
| `CLAUDE.md` | Instructions for an AI agent working in this repository |
| `PRODUCT-THESIS.md` | Problem, evidence, segment choice, hypotheses and kill criteria |
| `ARCHITECTURE.md` | Layers, schemas, data flows, prototype-grade versus production controls |
| `MCP-INTEGRATION.md` | The four MCP milestones, tools, auth, what remains |
| `EVALUATION-REPORT.md` | What the evaluation harness proves and does not |
| `QA-REPORT.md` | Tests run, results, bugs found, what was skipped |
| `COMMERCIAL-PLAYBOOK.md` | Pricing hypotheses, first offer, demo script, outreach, discovery script, one-pager |
| `INTEGRATION-GUIDE.md` | Reusing modules, adding a profession or platform |
| `SOURCES.md` | Every source with its confidence level |

## Layout

```
src/engine   pure product logic (schemas, library, interview, opportunities, generator, validator, evaluation, export, feedback)
src/db       SQLite store and migrations
src/app      service layer
src/server   HTTP app and entry point
src/mcp      MCP server (HTTP and stdio)
src/web      React interface
tests        vitest suites
scripts      e2e, a11y smoke, seed, zip
docs         screenshots and e2e results
```
