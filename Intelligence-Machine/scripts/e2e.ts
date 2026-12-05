/**
 * End-to-end journey + visual/accessibility smoke test.
 * Starts the production server on a temp database, drives the real UI with Playwright (desktop and phone),
 * exercises the real MCP endpoint with the official MCP client, and writes screenshots + a JSON results file.
 *
 *   npm run build && npm run test:e2e
 *
 * Playwright must be resolvable (pre-installed in the build container; otherwise `npm i -D playwright`).
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { chromium, devices } = require("playwright") as any;
type Browser = any;

const PORT = Number(process.env.E2E_PORT ?? 8799);
const BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = join(process.cwd(), "docs", "screenshots");
mkdirSync(SHOTS, { recursive: true });

type Result = { name: string; status: "pass" | "fail"; detail?: string };
const results: Result[] = [];
const check = (name: string, ok: boolean, detail?: string) => { results.push({ name, status: ok ? "pass" : "fail", detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail && !ok ? `  -> ${detail}` : ""}`); };

async function startServer(): Promise<ChildProcess> {
  const dir = mkdtempSync(join(tmpdir(), "aptly-e2e-"));
  const child = spawn("npx", ["tsx", "src/server/index.ts"], { env: { ...process.env, NODE_ENV: "production", PORT: String(PORT), APTLY_DB_PATH: join(dir, "e2e.db"), APTLY_BASE_URL: BASE, ANTHROPIC_API_KEY: "" }, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout?.on("data", (d) => (log += d)); child.stderr?.on("data", (d) => (log += d));
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`${BASE}/api/health`); if (r.ok) return child; } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  child.kill(); throw new Error(`server did not start: ${log}`);
}

async function main() {
  const server = await startServer();
  const browser = await chromium.launch();
  try {
    for (const profile of ["desktop", "mobile"] as const) if (!process.env.E2E_ONLY || process.env.E2E_ONLY === profile) await journey(browser, profile);
    if (mcpToken) await mcpAgainstRunningServer();
  } finally {
    await browser.close(); server.kill();
  }
  const failed = results.filter((r) => r.status === "fail");
  writeFileSync(join(process.cwd(), "docs", "e2e-results.json"), JSON.stringify({ ranAt: new Date().toISOString(), passed: results.length - failed.length, failed: failed.length, results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}

let mcpToken = "";
let journeysCounted = 0;

async function journey(browser: Browser, kind: "desktop" | "mobile") {
  const ctx = await browser.newContext(kind === "mobile" ? { ...devices["iPhone 13"] } : { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e: Error) => errors.push(`pageerror: ${e.message}`));
  // Expected API refusals (401 before a workspace exists, 402 on plan gates) show up as browser "Failed to load resource" noise; those are asserted explicitly elsewhere.
  page.on("console", (m: any) => { if (m.type() === "error" && !/status of 40[12]/.test(m.text())) errors.push(`console: ${m.text()}`); });
  const tag = (s: string) => `[${kind}] ${s}`;
  const shot = async (name: string) => { await page.waitForTimeout(250); await page.screenshot({ path: join(SHOTS, `${kind}-${name}.jpg`), type: "jpeg", quality: 80, fullPage: true }); };
  const noOverflow = async (name: string) => {
    const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    let detail = `${w.sw} > ${w.cw}`;
    if (w.sw > w.cw + 1) detail += " :: " + (await page.evaluate(() => { const cw = document.documentElement.clientWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.right > cw + 0.5 && !e.closest(".nav,.tablewrap,pre"); }).slice(0, 4).map((e) => `${e.tagName}.${e.className}:${Math.round(e.getBoundingClientRect().right)}:${(e.textContent || "").slice(0, 30)}`).join(" | "); }));
    check(tag(`no horizontal overflow: ${name}`), w.sw <= w.cw + 1, detail);
  };

  // ---- A. landing
  await page.goto(BASE);
  await page.getByRole("heading", { level: 1 }).waitFor();
  check(tag("landing renders hero"), /doesn't know/.test(await page.locator("h1").innerText()));
  await page.keyboard.press("Tab");
  check(tag("first Tab reaches skip link"), (await page.evaluate(() => document.activeElement?.textContent ?? "")).includes("Skip"));
  await page.getByLabel("Your role").fill("creative agency owner");
  await page.locator(".preview-list li").first().waitFor({ timeout: 5000 });
  check(tag("role box shows preview opportunities"), (await page.locator(".preview-list li").count()) >= 3);
  await noOverflow("landing");
  await shot("1-landing");


  // ---- B. interview (real UI, blank workspace)
  await page.getByRole("button", { name: "Start the free assessment" }).first().click();
  await page.locator("#q-title").waitFor();
  check(tag("interview opens"), /work/i.test(await page.locator("#q-title").innerText()));
  await shot("2-interview-first");
  const seen: string[] = [];
  for (let i = 0; i < 20; i++) {
    if (await page.getByRole("button", { name: "Build my profile" }).isVisible().catch(() => false)) break;
    const title = await page.locator("#q-title").innerText();
    seen.push(title);
    if (await page.locator("textarea").first().isVisible().catch(() => false)) {
      await page.locator("textarea").first().fill(i === 0 ? "Creative agency owner" : "We build websites and run paid campaigns for DTC brands");
    } else if (await page.locator(".pick input").first().isVisible().catch(() => false)) {
      const boxes = page.locator(".pick input"); for (let k = 0; k < 3; k++) await boxes.nth(k).check();
      await shot("3-interview-tasks");
    } else if (title && (await page.locator(".scale").count())) {
      await page.locator(".scale button").nth(3).click();
      const chips = page.locator(".chip"); if (await chips.count()) await chips.first().click();
    } else {
      const chips = page.locator(".chip"); if (await chips.count()) await chips.first().click();
    }
    await page.getByRole("button", { name: /^Continue/ }).click();
    await page.waitForFunction((t: string) => document.querySelector("#q-title")?.textContent !== t, title, { timeout: 8000 });
  }
  check(tag("interview is adaptive (asked a per-task deep dive)"), seen.length >= 6, seen.join(" | "));
  await noOverflow("interview-consent");
  await shot("4-interview-consent");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Build my profile" }).click();

  // ---- D. opportunity map
  await page.waitForURL(/#\/app\/opportunities/, { timeout: 15000 });
  await page.getByRole("heading", { name: "Your AI opportunity map" }).waitFor();
  check(tag("opportunity map shows ranked opportunities"), (await page.locator("article.opp").count()) >= 3);
  await noOverflow("opportunities");
  await shot("5-opportunities");

  // ---- C. profile
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Profile" }).click();
  await page.getByRole("heading", { name: "Your professional profile" }).waitFor();
  check(tag("profile separates assumed/inferred for confirmation"), (await page.locator(".basis.assumed").count()) >= 1);
  await shot("6-profile");
  const confirmBtn = page.getByRole("button", { name: "Confirm", exact: true }).first();
  if (await confirmBtn.isVisible()) { await confirmBtn.click(); await page.waitForTimeout(400); }

  // ---- E. generate (demonstration mode)
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Opportunities" }).click();
  await page.getByRole("button", { name: "Generate capability" }).first().click();
  await page.waitForURL(/#\/app\/capabilities\/.+/, { timeout: 15000 });
  await page.getByRole("tab", { name: "Overview" }).waitFor();
  check(tag("capability labelled as template demo, not live AI"), (await page.getByText("Demonstration mode.").count()) >= 1);
  await noOverflow("capability");
  await shot("7-capability");

  // second generation must hit the free-plan limit with a clear upgrade message
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Opportunities" }).click();
  await page.getByRole("button", { name: "Generate capability" }).first().click();
  await page.getByText(/plan includes 1 capability/).waitFor({ timeout: 8000 });
  check(tag("free plan blocks a 2nd capability with upgrade prompt"), true);
  const capUrl = await (async () => { await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "My AI capabilities" }).click(); await page.locator("article h3 a").first().click(); await page.getByRole("tab", { name: "Overview" }).waitFor(); return page.url(); })();

  // activate
  await page.getByRole("button", { name: "Activate" }).click();
  await page.getByRole("button", { name: "Disable" }).waitFor();
  check(tag("capability activates"), true);

  // edit workflow -> new version
  await page.getByRole("tab", { name: "Edit workflow" }).click();
  await page.getByLabel("Step 1 title").fill("Gather the brief and facts");
  await page.getByRole("button", { name: /Save as version 2/ }).click();
  await page.getByRole("button", { name: /Save as version 3/ }).waitFor();
  check(tag("edit creates version 2"), true);
  await page.getByRole("tab", { name: "Versions" }).click();
  await page.locator("#tabpanel .card b", { hasText: /^Version \d+$/ }).first().waitFor();
  const vcount = await page.locator("#tabpanel .card b", { hasText: /^Version \d+$/ }).count();
  check(tag("version history lists 2 versions"), vcount === 2, String(vcount));
  await shot("8-versions");

  // ---- G/F export
  await page.getByRole("tab", { name: "Export" }).click();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download" }).first().click()]);
  const path = await dl.path();
  const head = path ? require("node:fs").readFileSync(path).subarray(0, 2).toString() : "";
  check(tag("skill download is a real zip"), head === "PK" && dl.suggestedFilename().endsWith(".zip"), `${dl.suggestedFilename()} ${head}`);
  await shot("9-export");

  // ---- H report card
  await page.getByRole("tab", { name: "Report card" }).click();
  await page.getByRole("heading", { name: "Results" }).waitFor();
  check(tag("report card starts as NOT EVALUATED"), (await page.getByText("Not evaluated").count()) >= 1);
  const loadSim = page.getByRole("button", { name: "Load illustrative examples" });
  if (await loadSim.isEnabled()) {
    await loadSim.click();
    await page.locator("td .badge.sim").first().waitFor();
    check(tag("simulated results are labelled SIMULATED"), (await page.locator(".badge.sim").count()) >= 1);
  }
  // user-reported run
  await page.getByLabel("Paste the AI's output").fill("Subject: Proposal\n\nScope: five pages and three revisions. Investment: $18,000, 50% deposit, net-15. Draft for your review before it is sent.\n\nNext step: confirm the scope call.");
  await page.getByRole("button", { name: "Score it" }).click();
  await page.locator("td .badge.user").first().waitFor({ timeout: 8000 });
  check(tag("pasted output is scored and labelled user-reported"), true);
  check(tag("live run is clearly blocked without a key"), (await page.getByText("Blocked: no model key configured.").count()) === 1);
  await noOverflow("report-card");
  await shot("10-report-card");

  // ---- I feedback needs paid plan to apply
  await page.getByRole("tab", { name: "Improve" }).click();
  await page.getByLabel("What did it get wrong?").fill("It quoted a rush fee we do not charge");
  await page.getByLabel("What should it do instead?").fill("Never mention rush fees");
  await page.getByRole("button", { name: "Submit feedback" }).click();
  await page.getByRole("button", { name: "Approve and create new version" }).waitFor();
  check(tag("feedback becomes a proposal with a visible diff"), (await page.locator(".diff div").count()) >= 1);
  await shot("11-feedback-proposal");
  await page.getByRole("button", { name: "Approve and create new version" }).click();
  await page.getByText(/part of a paid plan/).first().waitFor({ timeout: 8000 });
  check(tag("applying feedback is gated on the free plan"), true);

  // ---- simulated checkout -> apply
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Plans" }).click();
  await page.getByRole("heading", { name: "Plans" }).waitFor();
  check(tag("billing is labelled simulated"), (await page.getByText("Simulated billing.").count()) === 1);
  await shot("12-plans");
  await page.getByRole("button", { name: "Try simulated checkout" }).first().click();
  await page.getByRole("dialog").getByText("Test mode.").waitFor();
  await page.getByRole("button", { name: "Confirm (simulated)" }).click();
  await page.getByText("current plan").waitFor();
  await page.goto(capUrl.replace(/\?.*/, "") + "?tab=feedback");
  await page.getByRole("button", { name: "Approve and create new version" }).click();
  await page.getByText(/applied · v3/).waitFor({ timeout: 8000 });
  check(tag("approved feedback creates a new version (v3)"), true);

  // ---- F connect
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Connect" }).click();
  await page.getByRole("heading", { name: "Connection centre" }).waitFor();
  check(tag("remote + real-Claude milestones are BLOCKED"), (await page.locator(".badge.bad", { hasText: "BLOCKED" }).count()) === 2);
  await page.getByRole("button", { name: "Create token" }).click();
  const tok = await page.locator("code", { hasText: "aptly_pat_" }).first().innerText();
  check(tag("token is created and shown once"), /^aptly_pat_[0-9a-f]{48}$/.test(tok));
  if (kind === "desktop") mcpToken = tok;
  await noOverflow("connect");
  await shot("13-connect");

  // ---- sharing + growth
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Preview what would be shared" }).click();
  await page.getByText("Never included:").waitFor();
  await shot("14-share-preview");
  await page.getByRole("button", { name: "Create local share link" }).click();
  const shareHref = await page.getByRole("link", { name: /#\/share\// }).getAttribute("href");
  check(tag("share preview excludes details and creates a local link"), !!shareHref);
  const anon = await browser.newContext(kind === "mobile" ? { ...devices["iPhone 13"] } : { viewport: { width: 1280, height: 860 } });
  const ap = await anon.newPage();
  await ap.goto(`${BASE}/${shareHref}`);
  await ap.getByRole("button", { name: "Start my free assessment" }).waitFor();
  const shareText = await ap.locator("main").innerText();
  check(tag("share page shows no profile details"), !/Harbor|\$18,000|creative agency/i.test(shareText));
  await ap.screenshot({ path: join(SHOTS, `${kind}-15-share-page.jpg`), type: "jpeg", quality: 80, fullPage: true });
  await ap.getByRole("button", { name: "Start my free assessment" }).click();
  await ap.locator("#q-title").waitFor();
  await anon.close();

  await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Growth" }).click();
  await page.getByRole("heading", { name: "Funnel metrics" }).waitFor();
  const text = await page.locator(".funnel").innerText();
  const num = (label: string) => Number(new RegExp(`${label}[\\s\\S]*?\\n(\\d+)\\s*(?:users|visits)`).exec(text)?.[1] ?? -1);
  const want = ++journeysCounted; // runs share one database, so counts accumulate
  check(tag("funnel counts the real journey"), num("Interview completed") >= want && num("Referred assessment started") >= want && num("Share opened") >= want, text.replace(/\n+/g, " ").slice(0, 400));
  await shot("16-growth");

  // ---- demo workspaces
  await page.goto(BASE);
  await page.getByRole("button", { name: "Open demo: Greenline Garden Co." }).click();
  await page.waitForURL(/#\/app\/capabilities/);
  await page.getByRole("heading", { name: "My AI capabilities" }).waitFor();
  await shot("17-demo-landscaping-dashboard");
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Opportunities" }).click();
  await page.locator("article.opp").first().waitFor();
  const oppTitle = await page.locator("article.opp h3").first().innerText();
  check(tag("landscaping demo yields different opportunities from the agency"), /quote|estimate|customer|job|review|crew|seasonal/i.test(oppTitle), oppTitle);
  await shot("18-demo-landscaping-opportunities");

  check(tag("no console or page errors"), errors.length === 0, errors.slice(0, 3).join(" ; "));
  await ctx.close();
}

async function mcpAgainstRunningServer() {
  // The same HTTP server the browser used, driven by the official MCP client with the token the UI created.
  const transport = new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${mcpToken}` } } });
  const client = new Client({ name: "e2e", version: "1" });
  await client.connect(transport);
  const tools = (await client.listTools()).tools.map((t) => t.name).sort();
  check("[mcp] tools listed over the running server", tools.join() === ["check_output", "get_capability", "get_professional_profile", "list_capabilities", "submit_feedback"].join(), tools.join());
  const list: any = await client.callTool({ name: "list_capabilities", arguments: {} });
  const caps = list.structuredContent?.capabilities ?? [];
  check("[mcp] token created in the UI sees the capability activated in the UI", caps.length === 1, JSON.stringify(list.structuredContent).slice(0, 200));
  const cap: any = await client.callTool({ name: "get_capability", arguments: { capability: caps[0]?.id, section: "workflow" } });
  check("[mcp] get_capability returns the user-edited step title", JSON.stringify(cap.structuredContent).includes("Gather the brief and facts"));
  const w: any = await client.callTool({ name: "submit_feedback", arguments: { capability: caps[0]?.id, kind: "useful", user_confirmed: true } });
  check("[mcp] read-only token cannot submit feedback", w.isError === true, JSON.stringify(w).slice(0, 200));
  await client.close();
  const bad = await fetch(`${BASE}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", Authorization: "Bearer aptly_pat_" + "0".repeat(48) }, body: "{}" });
  check("[mcp] unknown token is rejected with 401", bad.status === 401, String(bad.status));
}

main().catch((e) => { console.error(e); process.exit(1); });
