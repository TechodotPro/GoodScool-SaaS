/** Feedback Engine: explicit, user-approved feedback becomes a reviewable change proposal. Nothing is applied silently. */
import { z } from "zod";
import { FeedbackKind, type Capability, type PatchOp } from "./schemas.js";

const T = (n = 600) => z.string().trim().min(1).max(n);
export const PAYLOADS = {
  useful: z.object({ note: z.string().max(600).optional() }),
  misunderstood: z.object({ what: T(), correction: T() }),
  missing_step: z.object({ title: T(120), instruction: T(), afterStepId: z.string().nullable().optional() }),
  process_changed: z.object({ whatChanged: T(), stepId: z.string().optional(), newText: z.string().max(1000).optional() }),
  instruction_obsolete: z.object({ target: z.string().regex(/^(step|quality):.+$/), reason: z.string().max(400).optional() }),
  new_format: z.object({ sections: T(1200), description: z.string().max(400).optional() }),
} as const;

export interface Proposal { summary: string; ops: PatchOp[]; profileSuggestion: string | null }

export function proposeFromFeedback(cap: Capability, kind: z.infer<typeof FeedbackKind>, raw: unknown): Proposal | null {
  const payload: any = PAYLOADS[kind].parse(raw);
  switch (kind) {
    case "useful": return null;
    case "misunderstood":
      return { summary: `Record your correction so the AI stops misreading this: "${payload.correction}"`, profileSuggestion: null, ops: [
        { op: "add_note", text: `Correction: ${payload.correction} (instead of: ${payload.what})` },
        { op: "add_quality_standard", text: `Reflects this correction: ${payload.correction}` },
      ] };
    case "missing_step":
      return { summary: `Add a workflow step: ${payload.title}`, profileSuggestion: null, ops: [{ op: "add_step", afterStepId: payload.afterStepId ?? null, title: payload.title, instruction: payload.instruction }] };
    case "process_changed": {
      if (payload.stepId && payload.newText) {
        if (!cap.workflow.some((s) => s.id === payload.stepId)) throw new Error("Unknown step");
        return { summary: `Update step "${cap.workflow.find((s) => s.id === payload.stepId)!.title}" to reflect the process change`, profileSuggestion: payload.whatChanged, ops: [{ op: "edit_step", stepId: payload.stepId, instruction: payload.newText }] };
      }
      return { summary: "Record the process change as a correction note", profileSuggestion: payload.whatChanged, ops: [{ op: "add_note", text: `Process change: ${payload.whatChanged}` }] };
    }
    case "instruction_obsolete": {
      const [kindOf, key] = [payload.target.split(":")[0], payload.target.slice(payload.target.indexOf(":") + 1)];
      if (kindOf === "step") {
        const st = cap.workflow.find((s) => s.id === key);
        if (!st) throw new Error("Unknown step");
        if (cap.workflow.length <= 3) throw new Error("A capability needs at least 3 workflow steps; edit the step instead of removing it.");
        return { summary: `Remove step "${st.title}"${payload.reason ? ` (${payload.reason})` : ""}`, profileSuggestion: null, ops: [{ op: "remove_step", stepId: key }] };
      }
      const idx = Number(key);
      if (!Number.isInteger(idx) || !cap.qualityStandards[idx]) throw new Error("Unknown quality standard");
      return { summary: `Remove quality standard: "${cap.qualityStandards[idx]}"`, profileSuggestion: null, ops: [{ op: "remove_quality_standard", index: idx }] };
    }
    case "new_format": {
      const sections = String(payload.sections).split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 10).map((l) => {
        const [h, ...g] = l.split(":");
        return { heading: h.trim().slice(0, 100), guidance: (g.join(":").trim() || "As specified by the user.").slice(0, 400) };
      });
      return { summary: `Change the output format to: ${sections.map((s) => s.heading).join(", ")}`, profileSuggestion: null, ops: [{ op: "set_output_format", description: payload.description || "Output format updated by the user.", sections }] };
    }
  }
}

export function applyOps(cap: Capability, ops: PatchOp[]): Capability {
  const c = structuredClone(cap);
  for (const op of ops) {
    switch (op.op) {
      case "add_step": {
        const n = Math.max(0, ...c.workflow.map((s) => Number(s.id.replace(/\D/g, "")) || 0)) + 1;
        const step = { id: `s${n}`, title: op.title, instruction: op.instruction, checkpoint: false };
        const at = op.afterStepId ? c.workflow.findIndex((s) => s.id === op.afterStepId) : c.workflow.length - 1;
        c.workflow.splice(at + 1, 0, step);
        break;
      }
      case "edit_step": {
        const s = c.workflow.find((x) => x.id === op.stepId);
        if (!s) throw new Error(`Unknown step ${op.stepId}`);
        s.instruction = op.instruction; if (op.title) s.title = op.title;
        break;
      }
      case "remove_step": c.workflow = c.workflow.filter((s) => s.id !== op.stepId); break;
      case "add_edge_case": c.edgeCases.push({ situation: op.situation, handling: op.handling }); break;
      case "add_quality_standard": c.qualityStandards.push(op.text); break;
      case "remove_quality_standard": c.qualityStandards.splice(op.index, 1); break;
      case "set_output_format": c.outputFormat = { description: op.description, sections: op.sections }; break;
      case "add_note": c.customNotes.push(op.text); break;
    }
  }
  return c;
}

export function describeOps(cap: Capability, ops: PatchOp[]): string[] {
  return ops.map((op) => {
    switch (op.op) {
      case "add_step": return `+ Add step "${op.title}": ${op.instruction}`;
      case "edit_step": { const s = cap.workflow.find((x) => x.id === op.stepId); return `~ Edit step "${s?.title}": "${s?.instruction}" => "${op.instruction}"`; }
      case "remove_step": return `- Remove step "${cap.workflow.find((x) => x.id === op.stepId)?.title}"`;
      case "add_edge_case": return `+ Add edge case: ${op.situation}`;
      case "add_quality_standard": return `+ Add quality standard: ${op.text}`;
      case "remove_quality_standard": return `- Remove quality standard: ${cap.qualityStandards[op.index]}`;
      case "set_output_format": return `~ Output sections become: ${op.sections.map((s) => s.heading).join(", ")}`;
      case "add_note": return `+ Add note: ${op.text}`;
    }
  });
}
