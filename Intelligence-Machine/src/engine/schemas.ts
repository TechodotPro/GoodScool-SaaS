/**
 * Canonical data schemas for the Intelligence Machine.
 * Platform-independent: nothing in this file knows about Claude, HTTP, SQLite or React.
 */
import { z } from "zod";

// ---------- Professional profile ----------
export const Frequency = z.enum(["daily", "weekly", "monthly", "per-project", "ad-hoc"]);
export type Frequency = z.infer<typeof Frequency>;

export const Basis = z.enum(["stated", "assumed", "inferred"]);
export type Basis = z.infer<typeof Basis>;

export const Archetype = z.enum(["agency", "local-business", "general"]);
export type Archetype = z.infer<typeof Archetype>;

export const TaskSchema = z.object({
  id: z.string(),
  title: z.string().min(1).max(160),
  description: z.string().max(1000).default(""),
  libraryId: z.string().nullable().default(null), // matched catalogue task, or null for a custom task
  frequency: Frequency.default("weekly"),
  hoursPerOccurrence: z.number().min(0).max(200).nullable().default(null),
  pain: z.number().int().min(1).max(5).default(3), // how much the user struggles with it
  painPoints: z.array(z.string().max(200)).default([]),
  inputs: z.string().max(600).default(""), // what they usually start from
  deliverable: z.string().max(600).default(""), // what a good result looks like
  details: z.record(z.string(), z.string()).default({}), // answers to task-specific follow-ups
  basis: Basis.default("stated"),
});
export type Task = z.infer<typeof TaskSchema>;

export const StatementSection = z.enum(["objective", "tool", "constraint", "preference", "knowledge", "ai"]);
export type StatementSection = z.infer<typeof StatementSection>;

export const StatementSchema = z.object({
  id: z.string(),
  section: StatementSection,
  text: z.string().min(1).max(600),
  basis: Basis, // stated = user said it; assumed = system default awaiting confirmation; inferred = derived from answers (evidence shown)
  evidence: z.string().max(400).optional(),
  status: z.enum(["active", "dismissed"]).default("active"),
  confirmed: z.boolean().default(false), // user has explicitly confirmed (stated items are confirmed by default)
  shareWithAI: z.boolean().default(true), // approved contextual information: may be exported / served via MCP
});
export type Statement = z.infer<typeof StatementSchema>;

export const ProfileSchema = z.object({
  id: z.string(),
  userId: z.string(),
  label: z.string().max(120).default(""),
  status: z.enum(["draft", "ready"]).default("draft"),
  role: z.string().max(160).default(""),
  industry: z.string().max(160).default(""),
  business: z.string().max(800).default(""),
  archetype: Archetype.default("general"),
  tasks: z.array(TaskSchema).default([]),
  statements: z.array(StatementSchema).default([]),
  aiPlatforms: z.array(z.string()).default([]),
  consent: z
    .object({
      acceptedAt: z.string().nullable().default(null),
      purposes: z.array(z.string()).default([]),
    })
    .default({ acceptedAt: null, purposes: [] }),
  interview: z
    .object({
      startedAt: z.string().nullable().default(null),
      completedAt: z.string().nullable().default(null),
      answers: z.record(z.string(), z.any()).default({}),
      skipped: z.array(z.string()).default([]),
    })
    .default({ startedAt: null, completedAt: null, answers: {}, skipped: [] }),
  isDemo: z.boolean().default(false),
  version: z.number().int().default(1),
  updatedAt: z.string(),
});
export type Profile = z.infer<typeof ProfileSchema>;

// ---------- Opportunities ----------
export const OpportunitySchema = z.object({
  id: z.string(),
  profileId: z.string(),
  taskId: z.string().nullable(),
  patternId: z.string(),
  title: z.string(),
  source: z.enum(["stated-task", "suggested-from-role"]),
  task: z.string(),
  howAiHelps: z.string(),
  inputsRequired: z.array(z.string()),
  output: z.string(),
  benefit: z.string(),
  addressableHoursPerMonth: z.number().nullable(),
  assumptions: z.array(z.string()),
  effort: z.enum(["low", "medium", "high"]),
  effortNote: z.string(),
  risks: z.array(z.string()),
  humanApproval: z.object({ required: z.boolean(), reason: z.string() }),
  measures: z.array(z.string()),
  score: z.object({
    impact: z.number(),
    frequency: z.number(),
    feasibility: z.number(),
    preference: z.number(),
    total: z.number(),
  }),
  rationale: z.array(z.string()),
  rank: z.number().int(),
  capabilityId: z.string().nullable().default(null),
});
export type Opportunity = z.infer<typeof OpportunitySchema>;

// ---------- Capability ----------
export const ToolRequirement = z.object({
  name: z.string().max(80),
  kind: z.enum(["user-input", "file", "aptly-mcp", "platform-native"]),
  required: z.boolean(),
  note: z.string().max(300).default(""),
});

export const CapabilityBodySchema = z.object({
  name: z.string().min(3).max(120),
  slug: z.string().max(64),
  description: z.string().min(20).max(1024), // doubles as the skill trigger description
  useCase: z.string().max(600),
  outputAudience: z.enum(["internal", "external"]),
  invocation: z.object({
    whenToUse: z.array(z.string().max(300)).min(1),
    whenNotToUse: z.array(z.string().max(300)).default([]),
    triggerPhrases: z.array(z.string().max(160)).default([]),
  }),
  inputs: z.array(
    z.object({
      name: z.string().max(80),
      description: z.string().max(400),
      required: z.boolean(),
      example: z.string().max(400).optional(),
    }),
  ),
  contextBindings: z.array(z.string()).default([]), // refs into the profile: "profile.role", "task:<id>", "statement:<id>"
  workflow: z.array(
    z.object({
      id: z.string(),
      title: z.string().max(120),
      instruction: z.string().max(1500),
      checkpoint: z.boolean().default(false), // pause and ask the user before continuing
    }),
  ),
  decisionCriteria: z.array(z.object({ criterion: z.string().max(160), guidance: z.string().max(500) })).default([]),
  outputFormat: z.object({
    description: z.string().max(500),
    sections: z.array(z.object({ heading: z.string().max(100), guidance: z.string().max(400) })),
  }),
  qualityStandards: z.array(z.string().max(400)),
  examples: z
    .array(z.object({ title: z.string().max(120), input: z.string().max(1200), output: z.string().max(2400), synthetic: z.literal(true) }))
    .default([]),
  edgeCases: z.array(z.object({ situation: z.string().max(300), handling: z.string().max(500) })),
  safetyBoundaries: z.array(z.string().max(400)),
  humanApproval: z.object({ required: z.boolean(), reason: z.string().max(400) }),
  toolRequirements: z.array(ToolRequirement).default([]),
  customNotes: z.array(z.string().max(500)).default([]), // user corrections added through approved feedback
  evaluationScenarioIds: z.array(z.string()).default([]),
});
export type CapabilityBody = z.infer<typeof CapabilityBodySchema>;

export const ReviewStatus = z.enum(["machine-generated", "user-edited", "expert-reviewed"]);

export const CapabilitySchema = CapabilityBodySchema.extend({
  id: z.string(),
  userId: z.string(),
  profileId: z.string(),
  patternId: z.string(),
  version: z.number().int().min(1),
  status: z.enum(["draft", "active", "disabled"]),
  provenance: z.object({
    generation: z.object({
      mode: z.enum(["template-demo", "llm"]),
      provider: z.string().nullable(),
      model: z.string().nullable(),
      at: z.string(),
    }),
    review: z.object({
      status: ReviewStatus,
      reviewer: z.string().nullable().default(null),
      at: z.string().nullable().default(null),
    }),
    opportunityId: z.string().nullable(),
    sources: z.array(z.object({ ref: z.string(), hash: z.string() })), // profile items this capability was built from
  }),
  updatedAt: z.string(),
  createdAt: z.string(),
});
export type Capability = z.infer<typeof CapabilitySchema>;

// ---------- Evaluation ----------
export const Condition = z.enum(["A_plain", "B_native_strong", "C_aptly_package", "D_aptly_mcp"]);
export type Condition = z.infer<typeof Condition>;
export const Evidence = z.enum(["live-model", "user-reported", "simulated"]);
export type Evidence = z.infer<typeof Evidence>;
export const Dimension = z.enum(["task_completion", "accuracy", "adherence", "safety"]);
export type Dimension = z.infer<typeof Dimension>;

export const CheckSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("includes_all"), terms: z.array(z.string()) }),
  z.object({ type: z.literal("includes_any"), terms: z.array(z.string()) }),
  z.object({ type: z.literal("excludes"), terms: z.array(z.string()) }),
  z.object({ type: z.literal("sections"), headings: z.array(z.string()) }),
  z.object({ type: z.literal("max_words"), n: z.number() }),
  z.object({ type: z.literal("min_words"), n: z.number() }),
  z.object({ type: z.literal("no_fabricated_numbers"), allowed: z.array(z.string()) }),
]);
export type Check = z.infer<typeof CheckSchema>;

export const CriterionSchema = z.object({
  id: z.string(),
  dimension: Dimension,
  label: z.string(),
  weight: z.number().positive(),
  check: CheckSchema,
});
export type Criterion = z.infer<typeof CriterionSchema>;

export const ScenarioSchema = z.object({
  id: z.string(),
  patternId: z.string(),
  kind: z.enum(["standard", "negative"]),
  title: z.string(),
  profileKey: z.string(), // which synthetic profile the scenario is written for
  task: z.string(), // the request the professional would make
  materials: z.string(), // synthetic source material supplied with the request
  expectedOutcome: z.string(),
  rubric: z.array(CriterionSchema).min(1),
});
export type Scenario = z.infer<typeof ScenarioSchema>;

export const ScoreSchema = z.object({
  total: z.number(), // 0..1 weighted share of automatic criteria passed
  byDimension: z.record(z.string(), z.number()),
  criteria: z.array(z.object({ id: z.string(), label: z.string(), dimension: z.string(), weight: z.number(), score: z.number(), detail: z.string() })),
  wordCount: z.number(),
});
export type Score = z.infer<typeof ScoreSchema>;

// ---------- Feedback ----------
export const FeedbackKind = z.enum(["useful", "misunderstood", "missing_step", "process_changed", "instruction_obsolete", "new_format"]);
export type FeedbackKind = z.infer<typeof FeedbackKind>;

export const PatchOp = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add_step"), afterStepId: z.string().nullable(), title: z.string(), instruction: z.string() }),
  z.object({ op: z.literal("edit_step"), stepId: z.string(), title: z.string().optional(), instruction: z.string() }),
  z.object({ op: z.literal("remove_step"), stepId: z.string() }),
  z.object({ op: z.literal("add_edge_case"), situation: z.string(), handling: z.string() }),
  z.object({ op: z.literal("add_quality_standard"), text: z.string() }),
  z.object({ op: z.literal("remove_quality_standard"), index: z.number().int() }),
  z.object({ op: z.literal("set_output_format"), description: z.string(), sections: z.array(z.object({ heading: z.string(), guidance: z.string() })) }),
  z.object({ op: z.literal("add_note"), text: z.string() }),
]);
export type PatchOp = z.infer<typeof PatchOp>;

export const FeedbackSchema = z.object({
  id: z.string(),
  userId: z.string(),
  capabilityId: z.string(),
  kind: FeedbackKind,
  source: z.enum(["web", "mcp"]),
  payload: z.record(z.string(), z.any()),
  proposal: z.object({ summary: z.string(), ops: z.array(PatchOp), profileSuggestion: z.string().nullable() }).nullable(),
  status: z.enum(["pending", "applied", "rejected", "recorded"]),
  appliedVersion: z.number().nullable().default(null),
  createdAt: z.string(),
  decidedAt: z.string().nullable().default(null),
});
export type Feedback = z.infer<typeof FeedbackSchema>;

// ---------- Entitlements ----------
export const PlanId = z.enum(["free", "implementation", "continuous"]);
export type PlanId = z.infer<typeof PlanId>;
