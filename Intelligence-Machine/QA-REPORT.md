# QA report

Run date: 2026-12-05. Environment: Linux container, Node 22, Chromium via Playwright. Everything below was executed in this session; commands and counts are exact. Nothing was run against a live Claude account, a live model, a public host or real payments.

## Results at a glance

| Check | Command | Result |
|---|---|---|
| Typecheck | `npx tsc --noEmit` | Clean |
| Unit, API and MCP tests | `npm test` | **50 of 50 passed** (4 files: engine 27, API 9, MCP 13, stdio 1) |
| Production build | `npm run build` | Succeeds. JS 322 kB (94 kB gzip), CSS 28 kB |
| Browser journey, desktop and phone | `npm run test:e2e` | **73 of 73 checks passed** |
| Accessibility smoke | `npm run test:a11y` | All passed (see limits below) |
| axe-core scan (WCAG 2.x A and AA plus best-practice rules) | `npm run test:axe` | **0 violations across 34 page states** (9 pages plus the 7 capability tabs, desktop and phone). First run found 39; all fixed. Raw output in `docs/axe-results.json`. |
| Dependency audit | `npm audit` | 0 vulnerabilities |
| Clean install from the ZIP | `npm ci`, `npm run build`, `npm test` in an empty directory | 0 vulnerabilities, build ok, 49 of 49 tests at that time (the stdio test was added afterwards) |
| Dev mode | `vite` proxying to the API | `/api/health` through the Vite proxy returned ok; page served |
| Live security probes | curl against the production server | See below |

## What the browser journey covers

Run twice, on a 1280 px desktop and an iPhone 13 profile, against the production build and a throwaway database.

- Landing page renders. The role box returns preview responsibilities without saving anything.
- First Tab key reaches the skip link.
- The interview is driven through the real UI on a blank workspace: adaptive deep-dive cards, consent, profile creation.
- The opportunity map shows ranked opportunities. The profile separates assumed and inferred items for confirmation.
- A capability is generated, is labelled as a template demonstration (not live AI), and activates.
- The free plan blocks a second capability with an upgrade prompt.
- Editing the workflow creates a new version. The version list shows both.
- The skill download is a real ZIP.
- Report card: starts as NOT EVALUATED. Simulated rows are labelled SIMULATED. A pasted output is scored and labelled user-reported. The live run is blocked without a key and says so.
- Feedback becomes a proposal with a visible diff. Applying it on the free plan is blocked. After the simulated checkout it applies and creates the next version.
- Connect page: the two remote milestones show BLOCKED. A token is created and shown once. That token is then used against the same running server with the official MCP client: tools list, the activated capability is visible, the user-edited step text is served, a read-only token cannot submit feedback, and an unknown token gets 401.
- Share preview excludes details. An anonymous visitor sees no profile content, can start an assessment from it, and the funnel counts the referred start.
- Landscaping demo yields different opportunities from the agency.
- No horizontal overflow on landing, interview, opportunities, capability, report card and connect, at both sizes.
- No unexpected console or page errors. Expected 401 and 402 responses (no workspace yet, plan gate) appear in the browser console as "Failed to load resource" and are filtered because they are asserted explicitly elsewhere.

## Bugs the browser run found, now fixed

| Bug | How it showed | Fix |
|---|---|---|
| Content-Security-Policy blocked the fonts. Vite inlines small fonts as data URIs and the policy had no `font-src`. Production would have silently fallen back to system fonts. | Console errors in the production run | Added `font-src 'self' data:` |
| Header overflowed horizontally on a narrow phone once the plan badge got longer ("implementation plan") | Overflow check failed on the Connect page at 390 px | Header wraps |
| axe-core found 39 issues the hand-written smoke test missed: prototype banner outside any landmark, skipped heading levels (h1 to h3) on seven pages and every capability tab, empty table header cells, demo cards whose accessible name did not contain the visible text, horizontally scrollable tables and code blocks not reachable by keyboard | `npm run test:axe` | Banner is an `aside` landmark, headings renumbered, header cells labelled, aria-label removed from demo cards, scroll regions focusable |
| Interview and the completed-interview screen had no `h1` | Accessibility smoke | Question title is now the `h1` |
| Amber text on its tint failed WCAG AA contrast (3.7 to 3.85 against a 4.5 requirement for small text) | Computed contrast ratios | Added a darker `--amber-ink` (5.7) for text |

Also found earlier by tests and fixed: operator route shadowed by the auth middleware, a route collision between share preview and share view, and anonymous share visits being counted as zero.

## Security probes (production server, 2026-12-05)

| Probe | Result |
|---|---|
| Security headers | CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer` present |
| Unauthenticated API call | 401 |
| Form-encoded POST | 415 |
| 600 KB body | 413 |
| Path traversal attempts against static serving (plain, encoded, via `/assets/..`) | Always returned the SPA `index.html`, never a file |
| MCP with no token | 401 |
| MCP with a token that does not exist | 401 |
| MCP request with a foreign `Origin` | 403 |
| Session cookie | `HttpOnly; SameSite=Lax; Path=/` (`Secure` is added when the base URL is https) |
| Operator review route with no key configured | 404 |
| Token or key strings in the server log | 0 |

Covered by automated tests: tenant isolation by guessing ids (API and MCP), revoked tokens, scope enforcement on `submit_feedback`, audit log holding no arguments or content, exports containing no secrets or unconfirmed assumptions, prompt-injection and secret strings rejected by the validator, the live-generation path never echoing the key or the response body.

**Not done:** third-party penetration test (`npm audit` reports 0 known vulnerabilities, which is not a substitute), fuzzing, load testing, TLS and HSTS (no TLS in the prototype), review of SQLite file permissions. We make no claim of certification or absolute security.

## Accessibility

Executed: `scripts/a11y-smoke.ts` on nine pages at two sizes. Each page has exactly one `h1` and one `main`, every form control has an accessible name, every button and link has a name, no image lacks alt text, `lang` is set. Keyboard Tab showed a visible focus ring on 11 of 12 stops on the dashboard at both sizes (the twelfth stop is not identified). Modals trap Escape and restore focus. Reduced-motion is respected in CSS.

Contrast ratios computed by formula for the main colour pairs: body text 16.9, muted text 5.1, link 9.0, primary button 9.9, badge text 5.7 to 8.3 after the amber fix.

Executed after the smoke test: an axe-core scan (`scripts/axe-audit.ts`) of nine pages and seven capability tabs at both sizes with the wcag2a, wcag2aa, wcag21a, wcag21aa and best-practice rule sets. Automated rules detect only part of the WCAG criteria, so zero violations is not a conformance claim.

**Not done:** screen-reader testing (VoiceOver, NVDA), zoom to 400%, forced-colours mode, a check of every state of every page. The smoke test is not a WCAG conformance claim.

## Visual review

Screenshots were reviewed by eye for the landing page, interview (mobile), opportunity map, capability (mobile), report card and connection centre. Layout, hierarchy and wording held up. Known cosmetic quirks: full-page captures show the sticky header mid-page and stacked toasts over content. Those are artefacts of capturing a full page, not of normal use. 36 screenshots are in `docs/screenshots` (desktop and phone).

## Skipped or blocked

| Item | Status | Reason |
|---|---|---|
| Live-model generation | BLOCKED (`npm run live-check` is ready; typechecked, guards tested, never run against the API) | Needs an authorised `ANTHROPIC_API_KEY` and incurs charges. Only a mocked-HTTP test ran. |
| Live-model evaluation | BLOCKED | Same. |
| MCP over public HTTPS | BLOCKED | No public host or domain. Needs approval. |
| Real Claude account connection | BLOCKED | Depends on the item above. |
| Skill and plugin upload into a live Claude | NOT TESTED | Structure was checked locally against the documented layout only. |
| OAuth for the connector | PLANNED | Not built. |
| Real payments | NOT BUILT | Simulated by design. |
| ChatGPT and Gemini integration | NOT BUILT | Export format only. |
| Other browsers (Firefox, Safari) | NOT TESTED | Chromium only. |
| Load and soak testing | NOT DONE | |
| Data migration and backup | NOT DONE | Single SQLite file. |

## Known limitations found while testing

- A non-demo workspace is tied to the browser cookie. Clearing cookies loses it. Export first. There is no email login.
- Templates, not a model, write capabilities in demonstration mode, so text quality is only as good as the patterns.
- The share preview creates only a local link. Nothing is published.
- The Growth page is empty for a fresh install by design (demo workspaces are excluded).
- The 13 opportunity patterns cover agency and local-service work well. Other professions get the generic catalogue plus custom responsibilities, which works but is less specific.
