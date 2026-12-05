/**
 * Adaptive professional discovery interview.
 * A deterministic state machine: the next question depends on earlier answers (archetype, chosen tasks,
 * pain points, AI usage). Every step except role/tasks is skippable; sensitive steps are labelled.
 */
import { AI_PAINS, AI_PLATFORMS, CONSTRAINT_CHIPS, TOOL_CHIPS, catalogFor, catalogTask, detectArchetype, type FollowUp } from "./library.js";
import { addStatement, newId, nowIso } from "./profile.js";
import type { Frequency, Profile, Task } from "./schemas.js";

export interface InterviewStep {
  id: string;
  kind: "text" | "tasks" | "taskDetail" | "multi" | "style" | "consent";
  prompt: string;
  why: string; // shown to the user: why we ask
  optional: boolean;
  sensitive?: boolean;
  placeholder?: string;
  suggestions?: string[];
  options?: string[];
  allowCustom?: boolean;
  catalog?: { id: string; title: string; blurb: string }[];
  task?: { key: string; title: string; pains: string[]; followUps: FollowUp[] };
  consent?: { collected: string[]; purposes: string[] };
  index: number;
  total: number;
}

export const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: "daily", label: "Every day" }, { value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" },
  { value: "per-project", label: "Once per project" }, { value: "ad-hoc", label: "Ad hoc" },
];
export const HOURS: { value: string; label: string; hours: number }[] = [
  { value: "lt1", label: "Under an hour", hours: 0.5 }, { value: "1-2", label: "1 to 2 hours", hours: 1.5 },
  { value: "3-5", label: "3 to 5 hours", hours: 4 }, { value: "6+", label: "6 hours or more", hours: 8 },
];
export const TONES = ["Direct and concise", "Warm and personable", "Formal and precise"];
export const FORMATS = ["Short bullet points", "Short paragraphs", "Tables where useful"];
export const LENGTHS = ["brief", "moderate detail", "thorough"];

type Answers = Record<string, any>;
const MAX_DEEP_TASKS = 4;

export function taskKeys(a: Answers): { key: string; title: string; libraryId: string | null }[] {
  const sel = a.tasks;
  if (!sel) return [];
  const out: { key: string; title: string; libraryId: string | null }[] = [];
  for (const id of sel.selected ?? []) {
    const ct = catalogTask(id);
    if (ct) out.push({ key: id, title: ct.title, libraryId: id });
  }
  (sel.custom ?? []).forEach((title: string, i: number) => title.trim() && out.push({ key: `custom-${i + 1}`, title: title.trim().slice(0, 160), libraryId: null }));
  return out.slice(0, MAX_DEEP_TASKS);
}

const archetypeOf = (a: Answers) => detectArchetype(a.role ?? "", "", a.business ?? "");

function order(a: Answers): string[] {
  const ids = ["role", "business", "tasks", ...taskKeys(a).map((t) => `task:${t.key}`), "tools", "ai"];
  const plats: string[] = a.ai?.platforms ?? [];
  if (plats.length && !(plats.length === 1 && plats[0] === "None yet")) ids.push("aiPain");
  ids.push("constraints", "style", "consent");
  return ids;
}

export function nextStep(a: Answers, skipped: string[]): InterviewStep | null {
  const ids = order(a);
  const total = a.tasks ? ids.length : ids.length + 2; // before tasks are chosen, assume two deep-dive cards
  const id = ids.find((i) => !(i in a) && !skipped.includes(i));
  if (!id) return null;
  const index = ids.indexOf(id);
  const base = { id, index, total } as const;
  const arch = archetypeOf(a);
  switch (id) {
    case "role":
      return { ...base, kind: "text", prompt: "What do you do for work?", why: "Your role decides which responsibilities we ask about. Nothing else is assumed.", optional: false, placeholder: "e.g. I run a 6-person creative agency", suggestions: ["Creative agency owner", "Landscaping business owner", "Marketing manager", "Independent consultant", "Interior designer", "Operations manager"] };
    case "business":
      return { ...base, kind: "text", prompt: "In a sentence, what does your business or team do?", why: "Gives the AI the context it otherwise lacks. Skip it if you prefer; avoid client names.", optional: true, placeholder: "e.g. We build websites and run paid campaigns for DTC brands" };
    case "tasks":
      return { ...base, kind: "tasks", prompt: "Which of these take real time or cause friction?", why: "We build your AI opportunities from the responsibilities you pick, so pick the ones that matter. Two to four is plenty.", optional: false, catalog: catalogFor(arch).map((t) => ({ id: t.id, title: t.title, blurb: t.blurb })), allowCustom: true };
    case "tools":
      return { ...base, kind: "multi", prompt: "Which tools do you work in?", why: "So workflows refer to tools you actually have. We do not connect to any of them.", optional: true, options: TOOL_CHIPS[arch], allowCustom: true };
    case "ai":
      return { ...base, kind: "multi", prompt: "Which AI do you use today?", why: "Decides which connection guide we show you. We never ask for your AI password.", optional: true, options: AI_PLATFORMS };
    case "aiPain":
      return { ...base, kind: "multi", prompt: "What frustrates you most about AI today?", why: "Tells us what the capabilities must fix first.", optional: true, options: AI_PAINS, allowCustom: true };
    case "constraints":
      return { ...base, kind: "multi", prompt: "Any rules the AI must always follow?", why: "These become safety boundaries in every capability. This can be sensitive: only share what you are comfortable with.", optional: true, sensitive: true, options: CONSTRAINT_CHIPS[arch], allowCustom: true };
    case "style":
      return { ...base, kind: "style", prompt: "How should your AI write for you?", why: "Stored as preferences you can edit later. These are your stated choices, not inferred from anything.", optional: true };
    case "consent":
      return { ...base, kind: "consent", prompt: "Review what will be stored", why: "You stay in control of your information.", optional: false, consent: collectedSummary(a) };
    default: {
      const key = id.slice(5);
      const tk = taskKeys(a).find((t) => t.key === key)!;
      const ct = catalogTask(tk.libraryId);
      return {
        ...base, kind: "taskDetail", prompt: tk.title, why: "A few specifics here make the generated capability fit how you really work.", optional: false,
        task: { key, title: tk.title, pains: ct?.pains ?? ["Takes too long", "Quality is inconsistent", "Hard to get started", "Easy to forget steps"], followUps: ct?.followUps ?? [] },
      };
    }
  }
}

function collectedSummary(a: Answers) {
  const collected = ["Your role and business description", "The responsibilities you selected and your details about them"];
  if (a.tools?.length) collected.push("Tools you listed");
  if (a.ai?.platforms?.length) collected.push("Which AI you use");
  if (a.constraints?.length) collected.push("Rules you want enforced");
  if (a.style) collected.push("Writing preferences");
  return {
    collected,
    purposes: [
      "Build your AI opportunity map and capabilities.",
      "Export capabilities and, only if you create a connection, serve approved context to your AI.",
      "Nothing is used to train models or shown to other users. You can export or delete everything at any time.",
    ],
  };
}

export function applyAnswer(profile: Profile, stepId: string, value: unknown, skip = false): Profile {
  const p = structuredClone(profile);
  if (!p.interview.startedAt) p.interview.startedAt = nowIso();
  const step = nextStep(p.interview.answers, p.interview.skipped);
  if (!step || step.id !== stepId) throw new Error(`Unexpected step ${stepId}`);
  if (skip) {
    if (!step.optional) throw new Error("This question cannot be skipped");
    p.interview.skipped.push(stepId);
  } else {
    p.interview.answers[stepId] = normalise(stepId, value);
  }
  p.updatedAt = nowIso();
  return p;
}

function normalise(stepId: string, v: any): unknown {
  const str = (x: unknown, max = 600) => String(x ?? "").trim().slice(0, max);
  const list = (x: unknown, max = 12) => (Array.isArray(x) ? x.map((i) => str(i, 200)).filter(Boolean).slice(0, max) : []);
  if (stepId === "role" || stepId === "business") {
    const s = str(v, stepId === "role" ? 160 : 800);
    if (stepId === "role" && !s) throw new Error("Please tell us your role");
    return s;
  }
  if (stepId === "tasks") {
    const selected = list(v?.selected).filter((id) => catalogTask(id));
    const custom = list(v?.custom, 3);
    if (!selected.length && !custom.length) throw new Error("Pick at least one responsibility");
    return { selected, custom };
  }
  if (stepId.startsWith("task:")) {
    const details: Record<string, string> = {};
    for (const [k, val] of Object.entries(v?.details ?? {})) details[str(k, 40)] = Array.isArray(val) ? val.map((x) => str(x, 80)).join(", ") : str(val, 200);
    const pain = Number(v?.pain);
    return {
      frequency: FREQUENCIES.some((f) => f.value === v?.frequency) ? v.frequency : "weekly",
      hours: HOURS.some((h) => h.value === v?.hours) ? v.hours : null,
      pain: Number.isFinite(pain) ? Math.min(5, Math.max(1, Math.round(pain))) : 3,
      painPoints: list(v?.painPoints, 6), details, inputs: str(v?.inputs), deliverable: str(v?.deliverable),
    };
  }
  if (stepId === "ai") return { platforms: list(v?.platforms ?? v, 4) };
  if (stepId === "style") return { tone: str(v?.tone, 60), format: str(v?.format, 60), length: str(v?.length, 40) };
  if (stepId === "consent") return { accepted: v?.accepted === true };
  return list(v);
}

/** Turn completed interview answers into a ready profile. Idempotent for the same answers. */
export function finalizeProfile(profile: Profile): Profile {
  const p = structuredClone(profile);
  const a = p.interview.answers;
  if (!a.consent?.accepted) throw new Error("Consent is required to create your profile");
  p.role = a.role ?? "";
  p.business = a.business ?? "";
  p.archetype = archetypeOf(a);
  p.aiPlatforms = (a.ai?.platforms ?? []).filter((x: string) => x !== "None yet");
  p.statements = [];
  p.tasks = taskKeys(a).map((tk): Task => {
    const d = a[`task:${tk.key}`] ?? {};
    const hours = HOURS.find((h) => h.value === d.hours)?.hours ?? null;
    return {
      id: `t_${tk.key}`, title: tk.title, description: "", libraryId: tk.libraryId, frequency: d.frequency ?? "weekly",
      hoursPerOccurrence: hours, pain: d.pain ?? 3, painPoints: d.painPoints ?? [], inputs: d.inputs ?? "", deliverable: d.deliverable ?? "",
      details: d.details ?? {}, basis: "stated",
    };
  });
  for (const t of a.tools ?? []) addStatement(p, "tool", t);
  for (const c of a.constraints ?? []) addStatement(p, "constraint", c);
  for (const x of a.aiPain ?? []) addStatement(p, "ai", `AI frustration: ${x}`);
  if (a.style?.tone) addStatement(p, "preference", `Tone: ${a.style.tone.toLowerCase()}`);
  if (a.style?.format) addStatement(p, "preference", `Format: ${a.style.format.toLowerCase()}`);
  if (a.style?.length) addStatement(p, "preference", `Length: ${a.style.length}`);
  for (const t of p.tasks) {
    for (const [k, v] of Object.entries(t.details)) if (v) addStatement(p, "knowledge", `${titleCase(k)} for "${t.title}": ${v}`);
  }
  // Assumptions: defaults the user has not stated. Excluded from exports until the user confirms them.
  if (!p.statements.some((s) => s.section === "constraint" && /review|approval|before/i.test(s.text)))
    addStatement(p, "constraint", "You review every draft before anything reaches a client or customer.", "assumed", "Default for roles that send external communications. Confirm or remove.");
  addStatement(p, "preference", "You want drafts and checklists from your AI, not autonomous actions in your accounts.", "assumed", "Default safe behaviour for this prototype. Confirm or remove.");
  // Inferences: derived from stated answers with visible evidence. No psychological or sensitive inference.
  const toneTasks = p.tasks.filter((t) => t.painPoints.some((x) => /tone|voice|generic|consistent/i.test(x)));
  if (toneTasks.length >= 1) addStatement(p, "preference", "Matching your own voice matters to you.", "inferred", `You flagged tone or voice difficulty on: ${toneTasks.map((t) => t.title).join("; ")}.`);
  const scopeTasks = p.tasks.filter((t) => t.painPoints.some((x) => /scope|creep|pricing|under-pricing|margin/i.test(x)));
  if (scopeTasks.length >= 1) addStatement(p, "objective", "Protecting margin and scope is a priority.", "inferred", `You flagged scope or pricing difficulty on: ${scopeTasks.map((t) => t.title).join("; ")}.`);
  if ((a.aiPain ?? []).includes("I re-explain my context every time")) addStatement(p, "preference", "Persistent, reusable context matters more to you than one-off prompts.", "inferred", "You said you re-explain your context every time.");
  p.status = "ready";
  p.interview.completedAt = nowIso();
  p.consent = { acceptedAt: nowIso(), purposes: collectedSummary(a).purposes };
  p.version += 1;
  p.updatedAt = nowIso();
  return p;
}

const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export { newId };
