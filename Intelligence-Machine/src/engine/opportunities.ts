/** Opportunity Discovery Engine: converts stated responsibilities into prioritised, explainable AI opportunities. */
import { buildCtx } from "./generator.js";
import { PATTERNS, patternForTask, type Pattern } from "./library.js";
import type { Opportunity, Profile, Task } from "./schemas.js";

const OCCURRENCES: Record<Task["frequency"], number> = { daily: 21, weekly: 4.3, monthly: 1, "per-project": 2, "ad-hoc": 2 };
const FREQ_LABEL: Record<Task["frequency"], string> = { daily: "daily", weekly: "weekly", monthly: "monthly", "per-project": "once per project (assumed 2 projects a month)", "ad-hoc": "ad hoc (assumed 2 a month)" };
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const r2 = (n: number) => Math.round(n * 100) / 100;

export function monthlyHours(t: Task): number | null {
  if (t.hoursPerOccurrence == null) return null;
  return r2(OCCURRENCES[t.frequency] * t.hoursPerOccurrence);
}

function scoreTask(p: Profile, t: Task, pat: Pattern) {
  const occ = OCCURRENCES[t.frequency];
  const hrs = monthlyHours(t);
  const impact = clamp(0.5 * (hrs == null ? 0.3 : Math.log1p(hrs) / Math.log1p(40)) + 0.5 * ((t.pain - 1) / 4));
  const frequency = clamp(Math.log1p(occ) / Math.log1p(21));
  const feasibility = clamp(pat.feasibility * (t.inputs ? 1 : 0.9));
  const hasReview = p.statements.some((s) => s.section === "constraint" && s.status === "active" && /review|approval/i.test(s.text));
  const preference = clamp(0.4 + (t.pain >= 4 ? 0.15 : 0) + (p.aiPlatforms.length ? 0.15 : 0) + (pat.approval.required && hasReview ? 0.15 : 0) + (t.painPoints.length ? 0.15 : 0));
  const total = clamp(0.4 * impact + 0.2 * frequency + 0.25 * feasibility + 0.15 * preference);
  return { impact: r2(impact), frequency: r2(frequency), feasibility: r2(feasibility), preference: r2(preference), total: r2(total), occ, hrs };
}

export function discoverOpportunities(p: Profile): Opportunity[] {
  const out: Omit<Opportunity, "rank">[] = [];
  const usedPatterns = new Set<string>();
  for (const t of p.tasks) {
    const pat = patternForTask(t);
    usedPatterns.add(pat.id);
    const s = scoreTask(p, t, pat);
    const assumptions = [`Time figures are your own estimates for "${t.title}"; they are not verified.`];
    if (s.hrs == null) assumptions.push("You did not give hours per occurrence, so no time figure is shown.");
    if (t.frequency === "per-project" || t.frequency === "ad-hoc") assumptions.push("Monthly frequency for this task is assumed at 2 occurrences.");
    assumptions.push("Which share of this time AI could take over is not claimed. Measure it with the report card on your own tasks.");
    const rationale = [
      s.hrs != null ? `You spend about ${s.hrs} hours a month on this (${FREQ_LABEL[t.frequency]}, about ${t.hoursPerOccurrence}h each time).` : `You do this ${FREQ_LABEL[t.frequency]}.`,
      `You rated the difficulty ${t.pain} out of 5${t.painPoints.length ? `, naming: ${t.painPoints.slice(0, 3).join("; ")}` : ""}.`,
      pat.id === "custom-task" ? "No domain template exists for this task, so the capability is built from your own description." : `A tested structure exists for this kind of work (${pat.name}).`,
    ];
    out.push({
      id: `opp_${t.id}`, profileId: p.id, taskId: t.id, patternId: pat.id, title: pat.id === "custom-task" ? t.title : pat.name, source: "stated-task",
      task: t.title, howAiHelps: pat.howAiHelps, inputsRequired: [], output: "", benefit: s.hrs != null ? `Addressable time: about ${s.hrs} hours a month (your estimate). The saving is not yet measured.` : "Time not estimated. Benefit is qualitative until you measure it.",
      addressableHoursPerMonth: s.hrs, assumptions, effort: pat.effort, effortNote: pat.effortNote, risks: pat.risks, humanApproval: pat.approval, measures: pat.measures,
      score: { impact: s.impact, frequency: s.frequency, feasibility: s.feasibility, preference: s.preference, total: s.total }, rationale, capabilityId: null,
    });
  }
  // Overlooked opportunities: common for the archetype but not mentioned. Lower confidence by construction.
  const extras = PATTERNS.filter((pt) => pt.archetypes.includes(p.archetype) && !usedPatterns.has(pt.id)).sort((a, b) => b.feasibility - a.feasibility).slice(0, 2);
  for (const pt of extras) {
    const total = r2(0.7 * (0.4 * 0.35 + 0.2 * 0.3 + 0.25 * pt.feasibility + 0.15 * 0.4));
    out.push({
      id: `opp_role_${pt.id}`, profileId: p.id, taskId: null, patternId: pt.id, title: pt.name, source: "suggested-from-role", task: pt.name,
      howAiHelps: pt.howAiHelps, inputsRequired: [], output: "", benefit: "Unknown: you did not mention this responsibility, so no time figure is shown.", addressableHoursPerMonth: null,
      assumptions: [`Included because it is common for roles like yours (${p.archetype}). This is an assumption, not something you told us.`, "Remove it if it does not apply."],
      effort: pt.effort, effortNote: pt.effortNote, risks: pt.risks, humanApproval: pt.approval, measures: pt.measures,
      score: { impact: 0.35, frequency: 0.3, feasibility: r2(pt.feasibility), preference: 0.4, total },
      rationale: ["Suggested from your role, not from your answers. Lower confidence."], capabilityId: null,
    });
  }
  const sorted = out.sort((a, b) => b.score.total - a.score.total).map((o, i) => ({ ...o, rank: i + 1 }));
  return withIO(p, sorted);
}

/** Inputs and output description come from the pattern's own build, so the opportunity matches the capability it will generate. */
export function describeIO(p: Profile, o: Opportunity): { inputs: string[]; output: string } {
  const task = p.tasks.find((t) => t.id === o.taskId) ?? null;
  const pat = PATTERNS.find((x) => x.id === o.patternId) ?? patternForTask(task!);
  const body = pat.build(buildCtx(p, task, pat));
  return { inputs: body.inputs.map((i) => `${i.name}${i.required ? "" : " (optional)"}`), output: body.outputFormat.sections.map((s) => s.heading).join(", ") };
}
export function withIO(p: Profile, ops: Opportunity[]): Opportunity[] {
  return ops.map((o) => {
    const io = describeIO(p, o);
    return { ...o, inputsRequired: io.inputs, output: io.output };
  });
}
