/**
 * Automated WCAG 2.x A/AA scan with axe-core over every main page (desktop and phone), including the capability detail tabs.
 * Automated rules cover only part of WCAG; this is not a conformance claim. Run after `npm run build`.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { chromium, devices } = require("playwright") as any;
const AXE = require.resolve("axe-core/axe.min.js");
const PORT = 8797, BASE = `http://127.0.0.1:${PORT}`;
const PAGES = ["/", "/app/interview", "/app/profile", "/app/opportunities", "/app/capabilities", "/app/connect", "/app/plans", "/app/growth", "/app/settings"];

const server = spawn("npx", ["tsx", "src/server/index.ts"], { env: { ...process.env, NODE_ENV: "production", PORT: String(PORT), APTLY_DB_PATH: join(mkdtempSync(join(tmpdir(), "aptly-axe-")), "a.db"), APTLY_BASE_URL: BASE }, stdio: "ignore" });
const all: unknown[] = [];
let violations = 0;

async function scan(page: any, label: string, where: string) {
  await page.addScriptTag({ path: AXE });
  const res = await page.evaluate(`axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] } }).then(function (r) { return { violations: r.violations.map(function (v) { return { id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 3).map(function (n) { return n.target.join(" ") + " :: " + (n.failureSummary || "").split("\\n").slice(0, 2).join(" ") }) }; }), passes: r.passes.length }; })`);
  violations += res.violations.length;
  console.log(`${res.violations.length ? "FAIL" : "PASS"}  [${label}] ${where}  rules passed ${res.passes}, violations ${res.violations.length}`);
  for (const v of res.violations) console.log(`      ${v.impact} ${v.id}: ${v.help}\n        ${v.nodes.join("\n        ")}`);
  all.push({ label, where, ...res });
}

async function main() {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch { /* wait */ } await new Promise((r) => setTimeout(r, 250)); }
  const browser = await chromium.launch();
  for (const [label, opts] of [["desktop", { viewport: { width: 1280, height: 860 } }], ["mobile", { ...devices["iPhone 13"] }]] as const) {
    const ctx = await browser.newContext({ ...opts, bypassCSP: true }); // test browser only; the app keeps its CSP
    const page = await ctx.newPage();
    await page.goto(BASE);
    await scan(page, label, "/ (before demo)");
    await page.getByRole("button", { name: /Harbor & Pine Studio/ }).click();
    await page.waitForURL(/#\/app/);
    for (const path of PAGES) {
      await page.goto(`${BASE}/#${path}`);
      await page.waitForSelector("h1, h2");
      await page.waitForTimeout(300);
      await scan(page, label, path);
    }
    // capability detail: make sure one exists (generate from the first opportunity), open it and scan each tab
    await page.goto(`${BASE}/#/app/opportunities`);
    await page.waitForSelector("h1");
    const gen = page.getByRole("button", { name: "Generate capability" }).first();
    if (await gen.count()) { await gen.click(); await page.waitForTimeout(1500); }
    await page.goto(`${BASE}/#/app/capabilities`);
    await page.waitForSelector("h1");
    const first = page.locator("main a[href*='capabilities/']").first();
    if (await first.count()) {
      await first.click();
      await page.waitForSelector("[role=tab]");
      const tabs = await page.locator("[role=tab]").allInnerTexts();
      for (const t of tabs) {
        await page.getByRole("tab", { name: t.trim() }).first().click();
        await page.waitForTimeout(250);
        await scan(page, label, `capability tab "${t.trim()}"`);
      }
    } else console.log(`NOTE  [${label}] no capability link found; detail tabs not scanned`);
    await ctx.close();
  }
  await browser.close();
  writeFileSync("docs/axe-results.json", JSON.stringify(all, null, 1));
}
main().catch((e) => { console.error(e); violations++; }).finally(() => { server.kill(); console.log(violations ? `${violations} VIOLATIONS` : "NO AXE VIOLATIONS"); process.exit(violations ? 1 : 0); });
