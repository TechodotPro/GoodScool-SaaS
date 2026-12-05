# Project instructions

Aptly (working name): a prototype that interviews a professional, maps AI opportunities, generates personalised capabilities, deploys them to the AI the customer already uses (Claude first), and evaluates and improves them. Read PROJECT-STATE.md first for what is real and what is not.

## Commands

```bash
npm install
npm run dev          # API on :8787 and Vite on :5173 (proxying /api and /mcp)
npm run build        # typecheck + production web build into dist/
npm start            # production server on 127.0.0.1:8787 (serves dist/)
npm test             # vitest: engine, API, MCP (real client), stdio
npm run test:e2e     # Playwright journey + screenshots. Needs `npm run build` first
npm run test:a11y    # accessibility smoke
npm run test:axe     # axe-core scan, needs build first
npm run seed         # create the two demo workspaces in data/aptly.db
npm run mcp:stdio    # MCP over stdio. Needs APTLY_TOKEN
npm run zip          # clean source ZIP from git-tracked files
```

Node 22.13 or newer (uses `node:sqlite`). Copy `.env.example` to `.env` if you need to change anything. No key is needed to run.

## Rules that must not be broken

1. **Never present template or demo output as live AI generation.** `generation.mode` is `template-demo` or `llm` and is shown everywhere.
2. **Every evaluation score carries an evidence label** (`live-model`, `user-reported`, `simulated`). Simulated is never evidence.
3. **Only shareable profile items leave the system.** Use `isShareable`. Unconfirmed assumptions and inferences never go to exports or MCP.
4. **No secrets in source.** Environment variables and `.env.example` only. Do not log tokens, profile text or capability content. The audit log stores action, subject and metadata only.
5. **Do not claim a live Claude integration** until it has been tested in a real account. MCP milestones 3 and 4 are BLOCKED.
6. **Billing is simulated.** Do not add real payment handling without explicit approval.
7. **No paid API calls, no deployment, no outbound messages to prospects without the founder's approval.**
8. **Do not claim certification or absolute security, retraining of foundation models, or market statistics that are not in SOURCES.md.**
9. **No push to any remote** unless the founder says so. The project lives in the `Intelligence-Machine/` subfolder of the GoodScool-SaaS checkout. Commit only paths inside it and do not modify anything outside it.

## Conventions

- TypeScript strict, ES modules, Zod 4 for every boundary. `AppError(status, code, message)` for user-safe errors; internal errors log the error name only.
- Every `Store` read takes a `userId`. A record from another user must be indistinguishable from a missing one.
- The engine (`src/engine`) imports no HTTP, DB or UI code. Keep it that way.
- A new profession is data in `library.ts`, `scenarios.ts` and `demo.ts`. See INTEGRATION-GUIDE.md.
- Descriptions of capabilities are 200 characters or fewer (claude.ai upload limit per one support article; the open spec allows 1,024).
- UI: hand-written CSS in `src/web/styles.css`. Colour pairs were checked for WCAG AA contrast (see QA-REPORT.md). Use `--amber-ink` for amber text, not `--amber`.
- Copy: direct, no hype, no emojis. Say what is simulated, untested or blocked.
- Add a test for every bug you fix. The browser journey (`scripts/e2e.ts`) found three real bugs the unit tests did not.

## Where things are

See ARCHITECTURE.md. Quick map: engine in `src/engine`, persistence in `src/db`, orchestration in `src/app/service.ts`, HTTP in `src/server/app.ts`, MCP in `src/mcp`, UI in `src/web`, tests in `tests`, scripts in `scripts`.

## Gotchas

- The operator route is registered before the authenticated sub-app on purpose. Moving it breaks it (401).
- `/api/sharing/*` is separate from `/api/share/:id` (public view). Do not collide them.
- Demo workspaces emit no funnel events, so the Growth page counts only real workspaces.
- The CSP needs `font-src 'self' data:` because Vite inlines small fonts.
- The MCP handler is built per request. Do not cache a server across users.
