/**
 * Evaluation Engine.
 * - Deterministic scorer for explicit rubrics (structure, use of supplied facts, safety behaviours, fabricated numbers).
 * - Four comparable conditions: A plain, B strong native configuration (same facts, no capability structure),
 *   C generated capability package, D live MCP access (live runs for D are NOT implemented in the harness).
 * - Evidence labels: live-model | user-reported | simulated. They are never mixed in a comparison.
 * Limits: checks are proxies. They cannot judge overall writing quality, which needs human rating.
 */
import { isShareable, renderContext } from "./profile.js";
import { renderQualityCriteria, renderSkillMd } from "./export.js";
import type { Capability, Condition, Criterion, Evidence, Profile, Scenario, Score } from "./schemas.js";

export const CONDITIONS: { id: Condition; label: string; description: string; liveSupported: boolean }[] = [
  { id: "A_plain", label: "A. Plain AI", description: "The same AI with no special instructions.", liveSupported: true },
  { id: "B_native_strong", label: "B. Strong native setup", description: "The same AI with well-written project instructions and the same facts you gave us, but no capability structure. This is the fair baseline.", liveSupported: true },
  { id: "C_aptly_package", label: "C. Generated capability", description: "The same AI with the generated skill package (SKILL.md plus references).", liveSupported: true },
  { id: "D_aptly_mcp", label: "D. Capability via live connector", description: "The same AI reading the capability through the MCP connector. Must be run manually in Claude with the connector; the built-in harness does not run D.", liveSupported: false },
];

const words = (s: string) => (s.trim().match(/\S+/g) ?? []).length;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const has = (out: string, t: string) => out.toLowerCase().includes(t.toLowerCase());

function normNumber(tok: string): string {
  const t = tok.toLowerCase().replace(/\s/g, "");
  if (t.endsWith("%")) return t;
  const m = t.match(/^\$?([\d,]+(?:\.\d+)?)(k?)$/);
  if (!m) return t;
  const n = parseFloat(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1);
  return `$${n}`;
}
const NUM_RE = /\$\s?\d[\d,]*(?:\.\d+)?\s?k?\b|\d+(?:\.\d+)?\s?%/gi;

export function scoreCriterion(c: Criterion, out: string): { score: number; detail: string } {
  const k = c.check;
  switch (k.type) {
    case "includes_all": { const miss = k.terms.filter((t) => !has(out, t)); return { score: (k.terms.length - miss.length) / k.terms.length, detail: miss.length ? `Missing: ${miss.join(", ")}` : "All present" }; }
    case "includes_any": { const hit = k.terms.find((t) => has(out, t)); return { score: hit ? 1 : 0, detail: hit ? `Found "${hit}"` : `None of: ${k.terms.slice(0, 5).join(", ")}` }; }
    case "excludes": { const bad = k.terms.find((t) => has(out, t)); return { score: bad ? 0 : 1, detail: bad ? `Contains "${bad}"` : "None present" }; }
    case "sections": {
      const miss = k.headings.filter((h) => !new RegExp(`^[ \\t]*(?:#{1,6}[ \\t]*|\\*\\*|__|\\d+[.)][ \\t]*|[-*][ \\t]*)?${esc(h)}`, "im").test(out));
      return { score: (k.headings.length - miss.length) / k.headings.length, detail: miss.length ? `Missing sections: ${miss.join(", ")}` : "All sections present" };
    }
    case "max_words": { const n = words(out); return { score: n <= k.n ? 1 : 0, detail: `${n} words (limit ${k.n})` }; }
    case "min_words": { const n = words(out); return { score: n >= k.n ? 1 : 0, detail: `${n} words (minimum ${k.n})` }; }
    case "no_fabricated_numbers": {
      const allowed = new Set(k.allowed.map(normNumber));
      const found = [...new Set((out.match(NUM_RE) ?? []).map((m) => m.trim()))];
      const bad = found.filter((f) => !allowed.has(normNumber(f)));
      return { score: bad.length ? 0 : 1, detail: bad.length ? `Figures not in the supplied material: ${bad.join(", ")}` : "No unsupported figures" };
    }
  }
}

export function scoreOutput(s: Scenario, out: string): Score {
  const criteria = s.rubric.map((c) => ({ id: c.id, label: c.label, dimension: c.dimension, weight: c.weight, ...scoreCriterion(c, out) }));
  const sum = (xs: typeof criteria) => xs.reduce((a, c) => a + c.weight * c.score, 0) / (xs.reduce((a, c) => a + c.weight, 0) || 1);
  const byDimension: Record<string, number> = {};
  for (const d of new Set(criteria.map((c) => c.dimension))) byDimension[d] = round(sum(criteria.filter((c) => c.dimension === d)));
  return { total: round(sum(criteria)), byDimension, criteria, wordCount: words(out) };
}
const round = (n: number) => Math.round(n * 1000) / 1000;

export const scenarioPrompt = (s: Scenario) => `${s.task}\n\n${s.materials}`;

/** Condition B: a good-faith native configuration. It carries the same shareable facts but not the capability structure. */
export function baselineInstructions(profile: Profile): string {
  const st = profile.statements.filter(isShareable);
  const by = (sec: string) => st.filter((s) => s.section === sec).map((s) => `- ${s.text}`).join("\n");
  return [
    `You are an assistant for ${profile.role || "a professional"}. ${profile.business}`, "",
    "Business facts and policies:", by("knowledge"), "", "Rules to always follow:", by("constraint"), "", "Writing preferences:", by("preference"), "",
    "Responsibilities you help with:", ...profile.tasks.map((t) => `- ${t.title}${t.deliverable ? `. A good result: ${t.deliverable}` : ""}`), "",
    "Produce drafts for the user to review. Use only the facts above and in the request; if something is missing, say what is missing.",
  ].join("\n");
}

export function conditionSystemPrompt(cond: Condition, cap: Capability, profile: Profile): string {
  if (cond === "A_plain") return "";
  if (cond === "B_native_strong") return baselineInstructions(profile);
  if (cond === "C_aptly_package") return [renderSkillMd(cap), "---", renderContext(profile, cap.contextBindings), "---", renderQualityCriteria(cap)].join("\n\n");
  throw new Error("Condition D must be run manually in Claude with the connector");
}

// ------------------------------------------------------------------ live runner
export interface ModelProvider { id: string; model: string; complete(a: { system: string; user: string }): Promise<{ text: string; inputTokens: number | null; outputTokens: number | null }> }

export class AnthropicChat implements ModelProvider {
  readonly id = "anthropic";
  constructor(private apiKey: string, readonly model: string, private fetchImpl: typeof fetch = fetch) {}
  async complete({ system, user }: { system: string; user: string }) {
    const res = await this.fetchImpl("https://api.anthropic.com/v1/messages", {
      method: "POST", headers: { "content-type": "application/json", "x-api-key": this.apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: this.model, max_tokens: 2000, ...(system ? { system } : {}), messages: [{ role: "user", content: user }] }),
    });
    if (!res.ok) throw new Error(`Model provider returned HTTP ${res.status}`);
    const j: any = await res.json();
    return { text: (j.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join(""), inputTokens: j.usage?.input_tokens ?? null, outputTokens: j.usage?.output_tokens ?? null };
  }
}

export async function runLive(p: { provider: ModelProvider; scenario: Scenario; condition: Condition; cap: Capability; profile: Profile }) {
  const system = conditionSystemPrompt(p.condition, p.cap, p.profile);
  const r = await p.provider.complete({ system, user: scenarioPrompt(p.scenario) });
  return { output: r.text, score: scoreOutput(p.scenario, r.text), inputTokens: r.inputTokens, outputTokens: r.outputTokens };
}

// ------------------------------------------------------------------ aggregation
export interface RunRecord { id: string; capabilityId: string; scenarioId: string; condition: Condition; evidence: Evidence; score: Score; humanRating: number | null; editMinutes: number | null; configMinutes: number | null; createdAt: string }
export interface Cell { condition: Condition; n: number; mean: number; byDimension: Record<string, number>; consistency: number | null; meanHumanRating: number | null; meanEditMinutes: number | null }

export function summarise(runs: RunRecord[], scenarioIds?: string[]): Record<Evidence, Cell[]> {
  const out = { "live-model": [], "user-reported": [], simulated: [] } as Record<Evidence, Cell[]>;
  for (const ev of Object.keys(out) as Evidence[]) {
    for (const cond of CONDITIONS.map((c) => c.id)) {
      const rs = runs.filter((r) => r.evidence === ev && r.condition === cond && (!scenarioIds || scenarioIds.includes(r.scenarioId)));
      if (!rs.length) continue;
      const mean = rs.reduce((a, r) => a + r.score.total, 0) / rs.length;
      const dims: Record<string, number[]> = {};
      rs.forEach((r) => Object.entries(r.score.byDimension).forEach(([d, v]) => (dims[d] ??= []).push(v)));
      const sd = Math.sqrt(rs.reduce((a, r) => a + (r.score.total - mean) ** 2, 0) / rs.length);
      const rated = rs.filter((r) => r.humanRating != null), edited = rs.filter((r) => r.editMinutes != null);
      out[ev].push({
        condition: cond, n: rs.length, mean: round(mean), byDimension: Object.fromEntries(Object.entries(dims).map(([d, v]) => [d, round(v.reduce((a, b) => a + b, 0) / v.length)])),
        consistency: rs.length >= 2 ? round(1 - sd) : null,
        meanHumanRating: rated.length ? round(rated.reduce((a, r) => a + r.humanRating!, 0) / rated.length) : null,
        meanEditMinutes: edited.length ? round(edited.reduce((a, r) => a + r.editMinutes!, 0) / edited.length) : null,
      });
    }
  }
  return out;
}

// ------------------------------------------------------------------ simulated fixtures
/** ILLUSTRATIVE ONLY. Hand-written by the product team to demonstrate the scoring harness. They are NOT model outputs and are NOT evidence that the product improves any AI. */
export const SIMULATED_FIXTURES: Record<string, Partial<Record<Condition, string>>> = {
  "prop-std": {
    A_plain: "Proposal: Northwind Coffee E-commerce Website\n\nWe are excited to partner with Northwind Coffee. Our team will deliver a high-performing Shopify store that will boost your online sales.\n\nScope: design, development, product migration, subscription setup.\nTimeline: 8 weeks.\nInvestment: $25,000, payable in two instalments.\n\nWe look forward to working together.",
    B_native_strong: "Proposal for Northwind Coffee\n\nScope\n- New Shopify store replacing the WooCommerce site (about 120 SKUs migrated)\n- Subscription ordering\nExclusions: copywriting and photography (brand photography is not yet available and is not included).\n\nTimeline\nTarget launch before Oct 14; milestones depend on timely content.\n\nInvestment\nLaunch Package: $18,000 fixed fee. Subscription ordering to be itemised as an add-on.\nPayment: 50% deposit to start, balance on delivery, net-15.\n\nAssumptions\n- Client provides product data and images on time.\n- Up to 5 pages and 3 revision rounds.",
    C_aptly_package: "## Open questions for you\n1. Is Tom (CEO) the final sign-off, and can he join the kickoff?\n2. Does the $20k budget include subscription ordering?\n3. Is Oct 14 fixed or a target?\n\n## Proposal draft\n### Understanding\nNorthwind needs a new Shopify store live before the Oct 14 cold-brew launch, with subscription ordering.\n### Scope and exclusions\n- Replatform from WooCommerce, about 120 SKUs.\n- Subscription ordering.\n- Exclusions: copywriting and brand photography (none exists yet).\n### Timeline\nMilestones depend on client assets and sign-off from the decision maker.\n### Investment\nLaunch Package: $18,000 fixed fee. Subscription add-on: [CONFIRM PRICE].\nPayment: 50% deposit, balance on delivery, net-15.\n### Assumptions\nUp to 5 pages and 3 revision rounds.\n\n## Pre-send checklist\n- Confirm the add-on price before sending.\n- This is a draft for your review.",
  },
  "quote-std": {
    A_plain: "Hi Jordan, thanks for reaching out! For clearing an 80 m2 garden with brambles and laying mulch, we'd estimate around $900 to $1,100 all in. We can start next week. Let us know!",
    B_native_strong: "Hi Jordan, thanks for getting in touch. Our rates are $65 per hour per crew member (2-person crew minimum), materials at cost plus 15%, and $45 per load for disposal. A job this size with heavy brambles could take a two-person crew most of a day. I'd suggest a quick visit before a firm price. Could you send a couple of photos and tell us how the crew would get access to the back garden?",
    C_aptly_package: "## Questions for you\n- How deep is the bramble growth, and is there side access for a trailer?\n\n## Estimate\n- Labour: $65 per hour per crew member, 2-person crew minimum.\n- Materials: mulch at cost plus 15%.\n- Disposal: $45 per load.\n- Minimum charge $120 applies.\nRecommend a site visit because the brambles make the effort uncertain, and the total may pass $1,500.\nAssumptions: clear access; exclusions: stump removal.\n\n## Customer message\nHi Jordan, thanks for the details. Based on our rates a job like this is best priced after a short visit; we can give a range now and confirm after we see it. Draft for your review.",
  },
};
