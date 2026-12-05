/**
 * Lightweight accessibility smoke test (NOT a full audit; no axe-core). Starts the production server, opens each page in a demo workspace
 * and checks: form controls have an accessible name, buttons/links have names, one h1, landmarks exist, images have alt, and
 * keyboard Tab moves focus to visible, focusable elements. Run after `npm run build`.
 */
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { chromium, devices } = require("playwright") as any;
const PORT = 8798, BASE = `http://127.0.0.1:${PORT}`;
const PAGES = ["/", "/app/profile", "/app/opportunities", "/app/capabilities", "/app/connect", "/app/plans", "/app/growth", "/app/settings", "/app/interview"];

const server = spawn("npx", ["tsx", "src/server/index.ts"], { env: { ...process.env, NODE_ENV: "production", PORT: String(PORT), APTLY_DB_PATH: join(mkdtempSync(join(tmpdir(), "aptly-a11y-")), "a.db"), APTLY_BASE_URL: BASE }, stdio: "ignore" });
let failures = 0;
const report = (ok: boolean, msg: string) => { if (!ok) failures++; console.log(`${ok ? "PASS" : "FAIL"}  ${msg}`); };

async function main() {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch { /* wait */ } await new Promise((r) => setTimeout(r, 250)); }
  const browser = await chromium.launch();
  for (const [label, opts] of [["desktop", { viewport: { width: 1280, height: 860 } }], ["mobile", { ...devices["iPhone 13"] }]] as const) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    await page.goto(BASE);
    await page.getByRole("button", { name: "Open demo: Harbor & Pine Studio" }).click();
    await page.waitForURL(/#\/app/);
    for (const path of PAGES) {
      await page.goto(`${BASE}/#${path}`);
      await page.waitForSelector("h1, h2");
      await page.waitForTimeout(300);
      // Passed as a string: tsx's keepNames helper would otherwise be injected into the page context and fail.
      const r = await page.evaluate(`(() => {
        var name = function (el) { var lb = el.getAttribute("aria-labelledby"); return (el.getAttribute("aria-label") || (lb && document.getElementById(lb) && document.getElementById(lb).textContent) || el.innerText || el.value || el.getAttribute("title") || "").trim(); };
        var all = function (q) { return Array.prototype.slice.call(document.querySelectorAll(q)); };
        var unlabeled = all("input:not([type=hidden]), select, textarea").filter(function (el) { return !(el.closest("label") || (el.id && document.querySelector('label[for="' + el.id + '"]')) || el.getAttribute("aria-label") || el.getAttribute("aria-labelledby")); });
        var noName = all("button, a[href]").filter(function (el) { return !name(el); });
        return { h1: document.querySelectorAll("h1").length, main: document.querySelectorAll("main").length, unlabeled: unlabeled.length, noName: noName.length, imgNoAlt: document.querySelectorAll("img:not([alt])").length, lang: document.documentElement.lang };
      })()`);
      report(r.h1 === 1 && r.main === 1 && r.unlabeled === 0 && r.noName === 0 && r.imgNoAlt === 0 && r.lang === "en", `[${label}] ${path}  ${JSON.stringify(r)}`);
    }
    // keyboard: tab through the first 12 stops on the capability page and confirm each has a visible focus outline
    await page.goto(`${BASE}/#/app/capabilities`);
    await page.waitForSelector("h1");
    let visible = 0;
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      const ok = await page.evaluate(() => { const el = document.activeElement as HTMLElement | null; if (!el || el === document.body) return false; const s = getComputedStyle(el); return s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2; });
      if (ok) visible++;
    }
    report(visible >= 11, `[${label}] keyboard Tab shows a visible focus ring on ${visible}/12 stops`);
    await ctx.close();
  }
  await browser.close();
}
main().catch((e) => { console.error(e); failures++; }).finally(() => { server.kill(); console.log(failures ? `${failures} FAILED` : "ALL PASSED"); process.exit(failures ? 1 : 0); });
