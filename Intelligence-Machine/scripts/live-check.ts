/**
 * One-command live-model check. NOT RUN in this repository's build session (no key, no spend approval).
 *
 * What it does with a real key: opens the fictional agency demo in a throwaway database, generates ONE capability with the live model,
 * validates it, then scores the first scenario under conditions A, B and C with live model calls. It writes a human-readable report to
 * docs/live-check-report.md so you can read the actual output and judge the quality yourself.
 * Cost: one generation call plus three evaluation calls (each evaluation call is scored by the deterministic checker, not a model).
 * Check your provider's current price list for the model you set; no figure is asserted here.
 *
 *   ANTHROPIC_API_KEY=... APTLY_CONFIRM_SPEND=yes npm run live-check
 */
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "../src/app/config.js";
import { Service } from "../src/app/service.js";
import { Store } from "../src/db/store.js";

const base = loadConfig(process.env as Record<string, string | undefined>);
if (!base.anthropicKey) { console.error("BLOCKED: set ANTHROPIC_API_KEY. Nothing was run and nothing was charged."); process.exit(2); }
if (process.env.APTLY_CONFIRM_SPEND !== "yes") { console.error(`This will make paid API calls with model ${base.model}. Re-run with APTLY_CONFIRM_SPEND=yes to proceed. Nothing was run.`); process.exit(2); }

const config = { ...base, dbPath: join(mkdtempSync(join(tmpdir(), "aptly-live-")), "live.db") };
const svc = new Service(new Store(config.dbPath), config);
const demo = svc.demoList()[0]!;
const { user } = svc.openDemo(demo.key);
const lines: string[] = [`# Live-model check`, ``, `Model: ${config.model}. Workspace: ${demo.label} (fictional). Run at ${new Date().toISOString()}.`, ``];

const opp = svc.opportunities(user).find((o) => !o.capabilityId);
if (!opp) { console.error("No opportunity without a capability."); process.exit(1); }
console.log(`Generating a live capability for: ${opp.title}`);
const view = await svc.generate(user, opp.id, "llm");
const cap = view.capability;
lines.push(`## Generated capability: ${cap.name}`, ``, `Generation mode recorded: ${cap.provenance.generation.mode}. Validation ok: ${view.validation.ok}.`, ``,
  `Errors: ${JSON.stringify(view.validation.errors ?? [])}`, `Warnings: ${JSON.stringify(view.validation.warnings ?? [])}`, ``, "```json", JSON.stringify({ description: cap.description, workflow: cap.workflow, qualityStandards: cap.qualityStandards, safetyBoundaries: cap.safetyBoundaries }, null, 2), "```", ``);

const scenarioId = cap.evaluationScenarioIds[0];
if (scenarioId) {
  console.log(`Running live evaluation, scenario ${scenarioId}, conditions A, B, C`);
  const runs = await svc.liveEval(user, cap.id, scenarioId, ["A_plain", "B_native_strong", "C_aptly_package"]);
  lines.push(`## Live evaluation, scenario ${scenarioId} (evidence label: live-model)`, ``);
  for (const r of runs) lines.push(`### ${r.condition}`, ``, `Score: ${JSON.stringify(r.score)}`, ``, "```", r.output, "```", ``);
  lines.push(`One scenario and one run per condition is an anecdote, not a result. Repeat across scenarios and runs before drawing conclusions.`);
}
mkdirSync("docs", { recursive: true });
writeFileSync("docs/live-check-report.md", lines.join("\n"));
console.log("Wrote docs/live-check-report.md. Read it and judge the quality yourself.");
