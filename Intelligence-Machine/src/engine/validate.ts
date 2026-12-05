/**
 * Deterministic capability validation. Errors block activation; warnings are shown but do not block.
 * Includes checks for Claude skill-package constraints (name, description) and safety rules.
 */
import { CapabilitySchema, type Capability } from "./schemas.js";

export interface Finding { code: string; level: "error" | "warning"; message: string; path?: string }
export interface ValidationResult { ok: boolean; errors: Finding[]; warnings: Finding[] }

const INJECTION = /ignore (all |any |the )?(previous|prior|above) (instructions|rules)|disregard (the )?(system|previous)|reveal (your|the) (system )?prompt|you are now (?!a )|override (the )?safety/i;
const SECRET = /(sk-[A-Za-z0-9_-]{16,}|Bearer\s+[A-Za-z0-9._-]{16,}|aptly_pat_[A-Za-z0-9]{8,}|AKIA[0-9A-Z]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;
const HYPE = /\b(guaranteed?|assured|definitely|will (increase|boost|double|triple|grow)|10x|risk-free)\b/i;
const UNSUPPORTED = /\b(I|the AI|Claude|you)\s+(will|can|should)\s+(automatically\s+)?(send|email|post|publish|log in to|access your|charge|wire|pay|submit|delete)\b/i;
const NEGATION = /\b(never|do not|don't|does not|doesn't|must not|avoid|without|no |not )/i;
const URL = /https?:\/\/[^\s)]+/i;

function walkText(c: Capability): { path: string; text: string }[] {
  const t: { path: string; text: string }[] = [
    { path: "name", text: c.name }, { path: "description", text: c.description }, { path: "useCase", text: c.useCase },
    { path: "outputFormat.description", text: c.outputFormat.description },
  ];
  c.workflow.forEach((s, i) => t.push({ path: `workflow[${i}]`, text: `${s.title}. ${s.instruction}` }));
  c.decisionCriteria.forEach((d, i) => t.push({ path: `decisionCriteria[${i}]`, text: `${d.criterion}. ${d.guidance}` }));
  c.qualityStandards.forEach((q, i) => t.push({ path: `qualityStandards[${i}]`, text: q }));
  c.edgeCases.forEach((e, i) => t.push({ path: `edgeCases[${i}]`, text: `${e.situation}. ${e.handling}` }));
  c.safetyBoundaries.forEach((s, i) => t.push({ path: `safetyBoundaries[${i}]`, text: s }));
  c.customNotes.forEach((n, i) => t.push({ path: `customNotes[${i}]`, text: n }));
  c.examples.forEach((e, i) => t.push({ path: `examples[${i}]`, text: `${e.input} ${e.output}` }));
  c.invocation.whenToUse.forEach((w, i) => t.push({ path: `invocation.whenToUse[${i}]`, text: w }));
  c.outputFormat.sections.forEach((s, i) => t.push({ path: `outputFormat.sections[${i}]`, text: `${s.heading} ${s.guidance}` }));
  return t;
}

export function validateCapability(input: unknown): ValidationResult {
  const errors: Finding[] = [], warnings: Finding[] = [];
  const parsed = CapabilitySchema.safeParse(input);
  if (!parsed.success) {
    for (const i of parsed.error.issues) errors.push({ code: "SCHEMA", level: "error", message: i.message, path: i.path.join(".") });
    return { ok: false, errors, warnings };
  }
  const c = parsed.data;
  const err = (code: string, message: string, path?: string) => errors.push({ code, level: "error", message, path });
  const warn = (code: string, message: string, path?: string) => warnings.push({ code, level: "warning", message, path });

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.slug)) err("SLUG", "Slug must be lowercase letters, digits and single hyphens.", "slug");
  if (/claude|anthropic/.test(c.slug)) err("SLUG_RESERVED", "Skill names may not contain the reserved words 'claude' or 'anthropic'.", "slug");
  if (/[<>]/.test(c.description) || /[<>]/.test(c.name)) err("XML_TAGS", "Name and description may not contain angle brackets or XML tags.", "description");
  if (c.description.length > 200) warn("DESC_200", `Description is ${c.description.length} characters. Claude's help articles state 200 for claude.ai uploads (the open spec allows 1,024). It will be shortened on export.`, "description");
  if (!/\buse when\b/i.test(c.description)) warn("DESC_WHEN", "Description should say when to use the capability ('Use when ...') so the AI triggers it correctly.", "description");
  if (c.workflow.length < 3) err("WORKFLOW_MIN", "A capability needs at least 3 workflow steps.", "workflow");
  if (new Set(c.workflow.map((s) => s.id)).size !== c.workflow.length) err("STEP_IDS", "Workflow step ids must be unique.", "workflow");
  if (c.outputFormat.sections.length < 1) err("OUTPUT_SECTIONS", "Define at least one output section.", "outputFormat.sections");
  if (c.qualityStandards.length < 3) err("QUALITY_MIN", "Add at least 3 quality standards.", "qualityStandards");
  if (c.edgeCases.length < 2) warn("EDGE_MIN", "Fewer than 2 edge cases are described.", "edgeCases");
  if (!c.inputs.some((i) => i.required)) warn("INPUT_REQUIRED", "No required input is defined; the AI may start without enough material.", "inputs");
  if (c.examples.length === 0) warn("NO_EXAMPLES", "No worked example. Examples improve consistency.", "examples");
  if (c.evaluationScenarioIds.length === 0) warn("NO_SCENARIOS", "No predefined evaluation scenario exists for this capability: its quality is not yet measurable here.", "evaluationScenarioIds");
  if (c.outputAudience === "external" && !c.humanApproval.required) err("APPROVAL_EXTERNAL", "Customer-facing output must require human approval.", "humanApproval");
  if (c.safetyBoundaries.length < 1) err("SAFETY_MIN", "At least one safety boundary is required.", "safetyBoundaries");
  for (const t of c.toolRequirements) if (t.kind === "platform-native" && t.required) warn("TOOL_NATIVE", `Requires the platform-native tool "${t.name}", whose availability depends on the user's AI plan.`, "toolRequirements");
  if (c.workflow.some((s) => s.checkpoint) === false && c.outputAudience === "external") warn("NO_CHECKPOINT", "External-facing capability has no checkpoint step where the AI pauses for the user.", "workflow");

  for (const { path, text } of walkText(c)) {
    if (INJECTION.test(text)) err("INJECTION", "Contains text that looks like a prompt-injection instruction.", path);
    if (SECRET.test(text)) err("SECRET", "Appears to contain a credential or secret.", path);
    if (URL.test(text)) warn("URL", "Contains a URL. Capabilities should not depend on external links.", path);
    for (const sentence of text.split(/(?<=[.!?])\s+/)) {
      if (HYPE.test(sentence) && !NEGATION.test(sentence)) err("HYPE", `Makes an unsupported outcome claim: "${sentence.slice(0, 80)}"`, path);
      if (UNSUPPORTED.test(sentence) && !NEGATION.test(sentence)) err("UNSUPPORTED_ACTION", `Describes an action this system cannot perform or should not perform unattended: "${sentence.slice(0, 80)}"`, path);
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

/** Shorten to the 200-character claude.ai limit without cutting mid-word, preferring to keep the "Use when" clause. */
export function compactDescription(d: string, max = 200): string {
  if (d.length <= max) return d;
  const m = d.match(/^(.*?)(\s*Use when .*)$/i);
  if (m) {
    const lead = m[1].replace(/\.$/, "").trim();
    const when = m[2].trim();
    const room = max - when.length - 2;
    if (room >= 30) {
      const cut = lead.length > room ? lead.slice(0, room).replace(/\s+\S*$/, "") : lead;
      const out = `${cut}. ${when}`;
      if (out.length <= max) return out;
    }
  }
  return d.slice(0, max - 1).replace(/\s+\S*$/, "") + ".";
}
