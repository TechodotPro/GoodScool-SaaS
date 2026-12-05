/** Entitlement Engine: plans, limits and feature gates. Billing is SIMULATED in this prototype (see server billing routes). */
import type { PlanId } from "./schemas.js";

export interface Plan {
  id: PlanId; name: string; price: string; cadence: "free" | "one-time" | "monthly"; hypothesis: boolean;
  summary: string; limits: { capabilities: number; mcp: boolean; applyFeedback: boolean; pluginExport: boolean }; includes: string[];
}
export const PLANS: Plan[] = [
  { id: "free", name: "Assessment", price: "$0", cadence: "free", hypothesis: false, summary: "See what AI could do for your job, and try one capability.",
    limits: { capabilities: 1, mcp: false, applyFeedback: false, pluginExport: false },
    includes: ["Discovery interview and editable profile", "Full AI opportunity map", "1 generated capability, fully inspectable", "Claude skill download for that capability", "Report-card scoring on your own outputs"] },
  { id: "implementation", name: "Implementation", price: "$299", cadence: "one-time", hypothesis: true, summary: "Three capabilities configured around your costliest recurring work.",
    limits: { capabilities: 3, mcp: true, applyFeedback: true, pluginExport: true },
    includes: ["Up to 3 capabilities", "Plugin bundle and live context connector token", "Feedback-to-new-version loop for 30 days", "Human review of each capability before delivery (operator action, not automatic)"] },
  { id: "continuous", name: "Continuous", price: "$19", cadence: "monthly", hypothesis: true, summary: "Keep your AI current as your business changes.",
    limits: { capabilities: 25, mcp: true, applyFeedback: true, pluginExport: true },
    includes: ["Up to 25 capabilities", "Staleness alerts when your profile changes", "Unlimited versioning and approved improvements", "Re-evaluation after each change"] },
];
export const planById = (id: PlanId) => PLANS.find((p) => p.id === id)!;

export type Feature = "generate_capability" | "mcp_token" | "apply_feedback" | "plugin_export";
export interface Usage { capabilityCount: number }
export interface Decision { allowed: boolean; reason?: string; upgradeTo?: PlanId }

export function check(plan: PlanId, feature: Feature, usage: Usage): Decision {
  const l = planById(plan).limits;
  switch (feature) {
    case "generate_capability":
      return usage.capabilityCount < l.capabilities ? { allowed: true } : { allowed: false, reason: `Your ${planById(plan).name} plan includes ${l.capabilities} capabilit${l.capabilities === 1 ? "y" : "ies"}.`, upgradeTo: plan === "free" ? "implementation" : "continuous" };
    case "mcp_token": return l.mcp ? { allowed: true } : { allowed: false, reason: "Live connection tokens are part of a paid plan.", upgradeTo: "implementation" };
    case "apply_feedback": return l.applyFeedback ? { allowed: true } : { allowed: false, reason: "Applying improvements as new versions is part of a paid plan. You can still record feedback.", upgradeTo: "implementation" };
    case "plugin_export": return l.pluginExport ? { allowed: true } : { allowed: false, reason: "The plugin bundle is part of a paid plan. The single skill download stays free.", upgradeTo: "implementation" };
  }
}

/** Approximate model cost. Prices are inputs read from Anthropic's pricing page on 2026-12-05 by the research step; verify before relying on them. */
export const MODEL_PRICES_PER_MTOK: Record<string, { in: number; out: number }> = {
  "claude-sonnet-5-5": { in: 2, out: 10 }, "claude-opus-5-5": { in: 4, out: 20 }, "claude-haiku-5-5": { in: 0.1, out: 0.5 },
};
export const generationCostUsd = (model: string, inTok: number, outTok: number): number | null => {
  const p = MODEL_PRICES_PER_MTOK[model];
  return p ? Math.round(((inTok * p.in + outTok * p.out) / 1_000_000) * 10000) / 10000 : null;
};
