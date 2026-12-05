/**
 * Application service: orchestrates the engines and the store. Used by the HTTP API. The MCP server uses the same store directly (read-mostly).
 * Throws AppError with an HTTP-friendly status; messages are safe to show to users.
 */
import type { Config } from "./config.js";
import { Store, type User } from "../db/store.js";
import { DEMOS, buildDemoProfile, type DemoKey } from "../engine/demo.js";
import { check as entitlementCheck, planById, PLANS, type Feature } from "../engine/entitlements.js";
import { CONDITIONS, AnthropicChat, SIMULATED_FIXTURES, baselineInstructions, runLive, scenarioPrompt, scoreOutput, summarise, conditionSystemPrompt } from "../engine/evaluation.js";
import { ADAPTERS, adapterFor, checkSkillZipStructure, renderSkillMd, type Artifact } from "../engine/export.js";
import { applyOps, describeOps, proposeFromFeedback } from "../engine/feedback.js";
import { AnthropicGenerator, TemplateGenerator, generateCapability } from "../engine/generator.js";
import { applyAnswer, finalizeProfile, nextStep, FREQUENCIES, HOURS, TONES, FORMATS, LENGTHS } from "../engine/interview.js";
import { catalogFor, catalogTask, CATALOG, detectArchetype } from "../engine/library.js";
import { discoverOpportunities, monthlyHours } from "../engine/opportunities.js";
import { addStatement, blankProfile, newId, nowIso, renderContext, stalenessOf } from "../engine/profile.js";
import { SCENARIOS, scenarioById } from "../engine/scenarios.js";
import { CapabilityBodySchema, CapabilitySchema, FeedbackKind, StatementSection, TaskSchema, type Capability, type Condition, type Feedback, type PlanId, type Profile } from "../engine/schemas.js";
import { validateCapability } from "../engine/validate.js";
import { strFromU8, unzipSync } from "fflate";
import { z } from "zod";

export class AppError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) { super(message); }
}
const nf = (what: string) => new AppError(404, "NOT_FOUND", `${what} not found`);

const EditSchema = CapabilityBodySchema.pick({ name: true, description: true, useCase: true, outputAudience: true, invocation: true, inputs: true, workflow: true, decisionCriteria: true, outputFormat: true, qualityStandards: true, edgeCases: true, safetyBoundaries: true, humanApproval: true, toolRequirements: true, customNotes: true }).partial().strict();

export class Service {
  constructor(readonly store: Store, readonly config: Config, private fetchImpl: typeof fetch = fetch) {}

  track(user: User, name: string, ref: string | null = null) { if (user.kind !== "demo") this.store.track(user.id, name, ref); }

  // ------------------------------------------------------------ workspaces
  openDemo(key: string): { user: User; token: string } {
    if (!(key in DEMOS)) throw nf("Demo workspace");
    let user = this.store.demoUser(key);
    if (!user) {
      user = this.store.createUser(DEMOS[key as DemoKey].label, "demo", key);
      this.store.saveProfile(buildDemoProfile(key as DemoKey, user.id));
    }
    return { user, token: this.store.createSession(user.id) };
  }
  resetDemo(user: User) {
    if (user.kind !== "demo" || !user.demoKey) throw new AppError(400, "NOT_DEMO", "Only demo workspaces can be reset");
    this.store.deleteUserData(user.id, true);
    this.store.db.prepare("DELETE FROM users WHERE demo_key=?").run(user.demoKey);
    return this.openDemo(user.demoKey);
  }
  createWorkspace(ref: string | null): { user: User; token: string } {
    const user = this.store.createUser("My workspace", "user");
    const p = blankProfile(user.id, "My workspace");
    this.store.saveProfile(p);
    this.track(user, "assessment_started");
    if (ref && this.store.getShare(ref)) this.track(user, "referral_assessment_started", ref);
    return { user, token: this.store.createSession(user.id) };
  }
  demoList() { return (Object.keys(DEMOS) as DemoKey[]).map((k) => ({ key: k, label: DEMOS[k].label, tagline: DEMOS[k].tagline })); }

  // ------------------------------------------------------------ interview and profile
  private profile(userId: string): Profile { const p = this.store.getProfile(userId); if (!p) throw nf("Profile"); return p; }
  private readyProfile(userId: string): Profile { const p = this.profile(userId); if (p.status !== "ready") throw new AppError(409, "PROFILE_NOT_READY", "Finish the discovery interview first."); return p; }

  interview(userId: string) {
    const p = this.profile(userId);
    const step = p.status === "ready" ? null : nextStep(p.interview.answers, p.interview.skipped);
    return { status: p.status, step, answered: Object.keys(p.interview.answers).length, insight: step ? this.insight(p) : null };
  }
  private insight(p: Profile): { titles: string[]; message: string } | null {
    if (!Object.keys(p.interview.answers).some((k) => k.startsWith("task:"))) return null;
    try {
      const probe = structuredClone(p);
      probe.interview.answers.consent = { accepted: true };
      const opps = discoverOpportunities(finalizeProfile(probe)).filter((o) => o.source === "stated-task").slice(0, 3);
      return opps.length ? { titles: opps.map((o) => o.title), message: `Early signal: ${opps.length} AI opportunit${opps.length === 1 ? "y is" : "ies are"} already visible from what you have told us.` } : null;
    } catch { return null; }
  }
  answerInterview(user: User, stepId: string, value: unknown, skip: boolean) {
    let p = this.profile(user.id);
    if (p.status === "ready") throw new AppError(409, "ALREADY_READY", "The interview is complete. Edit your profile instead.");
    try { p = applyAnswer(p, stepId, value, skip); } catch (e: any) { throw new AppError(400, "BAD_ANSWER", e.message); }
    this.store.saveProfile(p);
    return this.interview(user.id);
  }
  finishInterview(user: User) {
    const p = this.profile(user.id);
    if (p.status === "ready") return p;
    let done: Profile;
    try { done = finalizeProfile(p); } catch (e: any) { throw new AppError(400, "CANNOT_FINISH", e.message); }
    this.store.saveProfile(done);
    this.store.audit(user.id, "profile.created", done.id, { tasks: done.tasks.length });
    this.track(user, "interview_completed");
    return done;
  }
  restartInterview(user: User) {
    const p = blankProfile(user.id, "My workspace");
    p.id = this.profile(user.id).id;
    this.store.saveProfile(p);
    this.store.audit(user.id, "profile.restarted");
  }
  getProfile(userId: string) { return this.profile(userId); }
  interviewDuration(p: Profile): number | null {
    if (!p.interview.startedAt || !p.interview.completedAt) return null;
    return Math.max(0, Math.round(((Date.parse(p.interview.completedAt) - Date.parse(p.interview.startedAt)) / 60000) * 10) / 10);
  }
  private saveEdited(user: User, p: Profile, action: string) {
    p.version += 1; p.updatedAt = nowIso();
    this.store.saveProfile(p);
    this.store.audit(user.id, action, p.id);
  }
  updateCore(user: User, patch: { role?: string; industry?: string; business?: string }) {
    const p = this.readyProfile(user.id);
    const S = z.object({ role: z.string().max(160).optional(), industry: z.string().max(160).optional(), business: z.string().max(800).optional() }).strict().parse(patch);
    Object.assign(p, S);
    this.saveEdited(user, p, "profile.updated"); return p;
  }
  upsertTask(user: User, id: string | null, raw: unknown) {
    const p = this.readyProfile(user.id);
    if (id) {
      const i = p.tasks.findIndex((t) => t.id === id);
      if (i < 0) throw nf("Task");
      p.tasks[i] = TaskSchema.parse({ ...p.tasks[i], ...(raw as object), id, basis: "stated" });
    } else {
      if (p.tasks.length >= 12) throw new AppError(400, "LIMIT", "A profile can hold up to 12 responsibilities.");
      const t = TaskSchema.parse({ ...(raw as object), id: newId("t"), libraryId: null, basis: "stated" });
      p.tasks.push(t);
    }
    this.saveEdited(user, p, id ? "profile.task_updated" : "profile.task_added"); return p;
  }
  deleteTask(user: User, id: string) {
    const p = this.readyProfile(user.id);
    if (!p.tasks.some((t) => t.id === id)) throw nf("Task");
    p.tasks = p.tasks.filter((t) => t.id !== id);
    this.saveEdited(user, p, "profile.task_deleted"); return p;
  }
  addProfileStatement(user: User, section: string, text: string) {
    const p = this.readyProfile(user.id);
    const sec = StatementSection.parse(section);
    addStatement(p, sec, z.string().trim().min(1).max(600).parse(text));
    this.saveEdited(user, p, "profile.statement_added"); return p;
  }
  updateStatement(user: User, id: string, patch: { text?: string; confirmed?: boolean; status?: "active" | "dismissed"; shareWithAI?: boolean }) {
    const p = this.readyProfile(user.id);
    const s = p.statements.find((x) => x.id === id);
    if (!s) throw nf("Statement");
    const S = z.object({ text: z.string().trim().min(1).max(600).optional(), confirmed: z.boolean().optional(), status: z.enum(["active", "dismissed"]).optional(), shareWithAI: z.boolean().optional() }).strict().parse(patch);
    if (S.text !== undefined && S.text !== s.text) { s.text = S.text; s.basis = "stated"; s.confirmed = true; delete s.evidence; } // a user edit makes it a stated fact
    if (S.confirmed !== undefined) s.confirmed = S.confirmed;
    if (S.status) s.status = S.status;
    if (S.shareWithAI !== undefined) s.shareWithAI = S.shareWithAI;
    this.saveEdited(user, p, "profile.statement_updated"); return p;
  }
  deleteStatement(user: User, id: string) {
    const p = this.readyProfile(user.id);
    p.statements = p.statements.filter((s) => s.id !== id);
    this.saveEdited(user, p, "profile.statement_deleted"); return p;
  }

  // ------------------------------------------------------------ opportunities and capabilities
  opportunities(user: User) {
    const p = this.readyProfile(user.id);
    const caps = this.store.listCapabilities(user.id);
    this.track(user, "opportunity_map_viewed");
    return discoverOpportunities(p).map((o) => ({ ...o, capabilityId: caps.find((c) => c.provenance.opportunityId === o.id)?.id ?? null }));
  }
  generationModes() { return { "template-demo": { available: true, label: "Demonstration mode (template-based, no model call)" }, llm: { available: !!this.config.anthropicKey, label: this.config.anthropicKey ? `Live model (${this.config.model})` : "Live model: needs ANTHROPIC_API_KEY (not configured)" } }; }

  async generate(user: User, oppId: string, mode: "template-demo" | "llm" = "template-demo") {
    const p = this.readyProfile(user.id);
    const opp = discoverOpportunities(p).find((o) => o.id === oppId);
    if (!opp) throw nf("Opportunity");
    const existing = this.store.listCapabilities(user.id).find((c) => c.provenance.opportunityId === oppId);
    if (existing) throw new AppError(409, "ALREADY_GENERATED", "A capability already exists for this opportunity.", { capabilityId: existing.id });
    this.gate(user, "generate_capability");
    if (mode === "llm" && !this.config.anthropicKey) throw new AppError(409, "BLOCKED_NO_KEY", "Live generation needs an authorised model key (ANTHROPIC_API_KEY). Use demonstration mode or add a key; using a key incurs API charges.");
    const generator = mode === "llm" ? new AnthropicGenerator({ apiKey: this.config.anthropicKey!, model: this.config.model, fetchImpl: this.fetchImpl }) : new TemplateGenerator();
    let cap: Capability;
    try {
      cap = await generateCapability({ profile: p, opportunity: opp, generator, existingSlugs: this.store.listCapabilities(user.id).map((c) => c.slug), userId: user.id });
    } catch (e: any) { throw new AppError(502, "GENERATION_FAILED", e.message); }
    const v = validateCapability(cap);
    if (!v.ok) throw new AppError(422, "GENERATED_INVALID", "The generated capability failed validation and was not saved.", v);
    this.store.insertCapability(cap, `Generated (${generator.mode})`, "generated");
    this.store.audit(user.id, "capability.generated", cap.id, { mode: generator.mode });
    this.track(user, "capability_generated");
    return this.capabilityView(user.id, cap.id);
  }
  private gate(user: User, feature: Feature) {
    const d = entitlementCheck(this.store.getPlan(user.id), feature, { capabilityCount: this.store.capabilityCount(user.id) });
    if (!d.allowed) throw new AppError(402, "UPGRADE_REQUIRED", d.reason!, { upgradeTo: d.upgradeTo, feature });
  }
  capabilityView(userId: string, id: string) {
    const cap = this.store.getCapability(userId, id);
    if (!cap) throw nf("Capability");
    const p = this.profile(userId);
    return { capability: cap, validation: validateCapability(cap), staleness: stalenessOf(p, cap), context: renderContext(p, cap.contextBindings) };
  }
  listCapabilities(userId: string) {
    const p = this.profile(userId);
    return this.store.listCapabilities(userId).map((c) => ({ ...c, validation: validateCapability(c), staleness: stalenessOf(p, c) }));
  }
  editCapability(user: User, id: string, patch: unknown) {
    const cap = this.store.getCapability(user.id, id);
    if (!cap) throw nf("Capability");
    const parsed = EditSchema.safeParse(patch);
    if (!parsed.success) throw new AppError(400, "BAD_EDIT", "The edit is not valid.", parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
    const next: Capability = { ...cap, ...parsed.data, version: cap.version + 1, updatedAt: nowIso(), provenance: { ...cap.provenance, review: { status: "user-edited", reviewer: null, at: null } } };
    const v = validateCapability(next);
    if (!v.ok) throw new AppError(422, "EDIT_INVALID", "The edit would make this capability invalid, so it was not saved.", v);
    this.store.saveNewVersion(next, "Edited by you", "user-edit");
    this.store.audit(user.id, "capability.edited", id, { version: next.version });
    return this.capabilityView(user.id, id);
  }
  activate(user: User, id: string) {
    const cap = this.store.getCapability(user.id, id);
    if (!cap) throw nf("Capability");
    const v = validateCapability(cap);
    if (!v.ok) throw new AppError(422, "VALIDATION_FAILED", "Fix the validation errors before activating.", v);
    this.store.setStatus(user.id, id, "active");
    this.store.audit(user.id, "capability.activated", id);
    this.track(user, "capability_activated");
    return this.capabilityView(user.id, id);
  }
  disable(user: User, id: string) {
    if (!this.store.setStatus(user.id, id, "disabled")) throw nf("Capability");
    this.store.audit(user.id, "capability.disabled", id);
    return this.capabilityView(user.id, id);
  }
  deleteCapability(user: User, id: string) {
    if (!this.store.deleteCapability(user.id, id)) throw nf("Capability");
    this.store.audit(user.id, "capability.deleted", id);
  }
  versions(userId: string, id: string) {
    if (!this.store.getCapability(userId, id)) throw nf("Capability");
    return this.store.versions(userId, id).map((v) => ({ version: v.version, note: v.note, source: v.source, createdAt: v.createdAt, review: v.capability.provenance.review.status, workflowSteps: v.capability.workflow.length }));
  }
  restoreVersion(user: User, id: string, version: number) {
    const cur = this.store.getCapability(user.id, id);
    const old = this.store.versions(user.id, id).find((v) => v.version === version);
    if (!cur || !old) throw nf("Version");
    const next: Capability = { ...old.capability, status: cur.status, version: cur.version + 1, updatedAt: nowIso(), provenance: { ...old.capability.provenance, review: { status: "user-edited", reviewer: null, at: null } } };
    const v = validateCapability(next);
    if (!v.ok) throw new AppError(422, "RESTORE_INVALID", "That version no longer validates.", v);
    this.store.saveNewVersion(next, `Restored version ${version}`, "restore");
    this.store.audit(user.id, "capability.restored", id, { from: version });
    return this.capabilityView(user.id, id);
  }
  operatorReview(capId: string, reviewer: string) {
    const r: any = this.store.db.prepare("SELECT user_id FROM capabilities WHERE id=?").get(capId);
    if (!r) throw nf("Capability");
    const cap = this.store.setReview(r.user_id, capId, reviewer.slice(0, 80));
    this.store.audit(r.user_id, "capability.expert_reviewed", capId);
    return cap;
  }

  // ------------------------------------------------------------ export
  exportFormats() { return ADAPTERS.map((a) => ({ id: a.id, name: a.name, formats: a.formats })); }
  exportArtifact(user: User, capId: string | null, format: string): Artifact {
    const adapter = adapterFor(format);
    if (!adapter) throw new AppError(400, "BAD_FORMAT", "Unknown export format");
    const profile = this.readyProfile(user.id);
    let caps: Capability[];
    if (format === "plugin-zip") {
      this.gate(user, "plugin_export");
      caps = this.store.listCapabilities(user.id).filter((c) => c.status === "active");
      if (!caps.length) throw new AppError(409, "NO_ACTIVE", "Activate at least one capability to build a plugin bundle.");
    } else {
      const c = capId ? this.store.getCapability(user.id, capId) : null;
      if (!c) throw nf("Capability");
      caps = [c];
    }
    for (const c of caps) { const v = validateCapability(c); if (!v.ok) throw new AppError(422, "VALIDATION_FAILED", `"${c.name}" has validation errors and cannot be exported.`, v); }
    const art = adapter.build(format, caps, { profile, baseUrl: this.config.baseUrl });
    if (format === "skill-zip") { // self-check the artefact we just built
      const files = unzipSync(art.data);
      const names = Object.keys(files);
      const chk = checkSkillZipStructure(names, strFromU8(files[`${caps[0].slug}/SKILL.md`]), caps[0].slug);
      if (!chk.ok) throw new AppError(500, "ARTIFACT_INVALID", `Generated skill failed its own structure check: ${chk.problems.join("; ")}`);
    }
    this.store.audit(user.id, "capability.exported", capId, { format });
    this.track(user, "capability_exported");
    return art;
  }

  // ------------------------------------------------------------ connection
  connectInfo(user: User) {
    const caps = this.store.listCapabilities(user.id);
    const p = this.profile(user.id);
    const plan = this.store.getPlan(user.id);
    const https = /^https:\/\//.test(this.config.baseUrl);
    return {
      mcpUrl: `${this.config.baseUrl}/mcp`, publicHttps: https, tokensAllowed: entitlementCheck(plan, "mcp_token", { capabilityCount: caps.length }),
      shares: { activeCapabilities: caps.filter((c) => c.status === "active").length, approvedContextItems: p.statements.filter((s) => s.status === "active" && s.shareWithAI && (s.basis === "stated" || s.confirmed)).length + p.tasks.length },
      neverShared: ["Your AI account password or session", "Your conversation history or native AI memory", "Draft capabilities and disabled capabilities", "Assumptions and inferences you have not confirmed", "Items you marked as not shareable"],
      tokens: this.store.listTokens(user.id),
      milestones: [
        { id: "local-implementation", label: "Local MCP server implemented", status: "FULLY VERIFIED", note: "Runs in this app at /mcp and over stdio." },
        { id: "protocol-tests", label: "Protocol-level testing", status: "FULLY VERIFIED", note: "Tested with the official MCP client SDK, including 2025-era handshake traffic. See MCP-INTEGRATION.md." },
        { id: "remote", label: "Remotely reachable over public HTTPS", status: "BLOCKED", note: "Needs hosting on a public HTTPS (port 443) domain. Not done: requires your approval and a domain." },
        { id: "claude", label: "Connected inside a real Claude account", status: "BLOCKED", note: "Requires the public endpoint and your account. Not tested." },
      ],
      steps: [
        { title: "Host the server on public HTTPS", detail: "Claude connects from Anthropic's cloud, so localhost will not work. Deploy this app to any host with a public HTTPS URL on port 443, set APTLY_BASE_URL to it." },
        { title: "Create a connection token here", detail: "Tokens are scoped (read by default) and shown once. You can revoke them at any time." },
        { title: "Add the custom connector in Claude", detail: "Customize > Connectors > Add custom connector. Enter your /mcp URL, then add a request header Authorization with the value 'Bearer <token>'. Team and Enterprise members share one header value, so use a per-person token per account." },
        { title: "Activate capabilities and try one", detail: "Only active capabilities are visible to the connector. Ask Claude to list your Aptly capabilities." },
      ],
      skillSteps: [
        { title: "Download the skill (.zip)", detail: "From a capability's Export tab." },
        { title: "Enable code execution in Claude", detail: "Settings > Capabilities. Custom skills need it on (plan requirements: Pro, Max, Team or Enterprise per Anthropic's docs; whether Free can upload skills is unverified)." },
        { title: "Upload the skill", detail: "Customize > Skills > Create skill > Upload a skill. The zip must contain the skill folder at its top level (ours does)." },
        { title: "Try it", detail: "Ask Claude for the task the skill covers; check that the skill triggers." },
      ],
      compatibility: [
        { platform: "Claude", skills: "Skill zip and plugin export implemented; upload is a manual step", connector: "Custom connector via remote MCP + header token (public HTTPS needed)", status: "Primary target. Not yet tested in a live account." },
        { platform: "ChatGPT", skills: "Instructions export (paste manually)", connector: "Custom MCP connectors exist per secondary sources; plan requirements unverified", status: "Format-only. Not implemented or tested." },
        { platform: "Gemini", skills: "Instructions export (paste into a Gem)", connector: "Unverified", status: "Format-only. Not implemented or tested." },
      ],
    };
  }
  createToken(user: User, name: string, scopes: string[]) {
    this.gate(user, "mcp_token");
    const nm = z.string().trim().min(1).max(60).parse(name);
    const sc = z.array(z.enum(["read", "feedback:write"])).min(1).parse(scopes.includes("read") ? scopes : ["read", ...scopes]);
    const t = this.store.createToken(user.id, nm, sc);
    this.store.audit(user.id, "token.created", t.id, { scopes: sc.join(",") });
    this.track(user, "mcp_token_created");
    return t;
  }
  revokeToken(user: User, id: string) { if (!this.store.revokeToken(user.id, id)) throw nf("Token"); this.store.audit(user.id, "token.revoked", id); }

  // ------------------------------------------------------------ evaluation
  scenariosFor(userId: string, capId: string) {
    const cap = this.store.getCapability(userId, capId);
    if (!cap) throw nf("Capability");
    return cap.evaluationScenarioIds.map((id) => scenarioById(id)).filter(Boolean).map((s) => ({ ...s!, prompt: scenarioPrompt(s!), hasSimulated: !!SIMULATED_FIXTURES[s!.id] }));
  }
  conditionPack(userId: string, capId: string, cond: Condition) {
    const cap = this.store.getCapability(userId, capId);
    if (!cap) throw nf("Capability");
    const p = this.profile(userId);
    if (cond === "D_aptly_mcp") return "Connect the Aptly connector in Claude, activate this capability, then paste the scenario prompt. No text pack is needed.";
    return conditionSystemPrompt(cond, cap, p) || "(no special instructions)";
  }
  scoreRun(user: User, capId: string, scenarioId: string, cond: Condition, output: string, extra: { humanRating?: number | null; editMinutes?: number | null; configMinutes?: number | null }) {
    const cap = this.store.getCapability(user.id, capId);
    const sc = scenarioById(scenarioId);
    if (!cap || !sc || !cap.evaluationScenarioIds.includes(scenarioId)) throw nf("Scenario");
    const o = z.string().trim().min(20).max(20000).safeParse(output);
    if (!o.success) throw new AppError(400, "BAD_OUTPUT", "Paste the AI's output (at least 20 characters).");
    const run = { id: newId("run"), userId: user.id, capabilityId: capId, scenarioId, condition: cond, evidence: "user-reported" as const, output: o.data, score: scoreOutput(sc, o.data), humanRating: extra.humanRating ?? null, editMinutes: extra.editMinutes ?? null, configMinutes: extra.configMinutes ?? null, createdAt: nowIso() };
    this.store.insertRun(run);
    this.store.audit(user.id, "evaluation.recorded", capId, { scenario: scenarioId, condition: cond, evidence: "user-reported" });
    this.track(user, "eval_run");
    return run;
  }
  loadSimulated(user: User, capId: string) {
    const cap = this.store.getCapability(user.id, capId);
    if (!cap) throw nf("Capability");
    let n = 0;
    for (const sid of cap.evaluationScenarioIds) {
      const fx = SIMULATED_FIXTURES[sid], sc = scenarioById(sid);
      if (!fx || !sc) continue;
      for (const [cond, text] of Object.entries(fx)) {
        this.store.insertRun({ id: newId("run"), userId: user.id, capabilityId: capId, scenarioId: sid, condition: cond as Condition, evidence: "simulated", output: text!, score: scoreOutput(sc, text!), humanRating: null, editMinutes: null, configMinutes: null, createdAt: nowIso() });
        n++;
      }
    }
    if (!n) throw new AppError(404, "NO_FIXTURES", "No illustrative examples exist for this capability's scenarios. Score your own outputs instead.");
    this.store.audit(user.id, "evaluation.simulated_loaded", capId, { runs: n });
    return { loaded: n };
  }
  async liveEval(user: User, capId: string, scenarioId: string, conds: Condition[]) {
    if (!this.config.anthropicKey) throw new AppError(409, "BLOCKED_NO_KEY", "Live evaluation needs an authorised model key (ANTHROPIC_API_KEY). Nothing was run and nothing was charged.");
    const cap = this.store.getCapability(user.id, capId), sc = scenarioById(scenarioId);
    if (!cap || !sc || !cap.evaluationScenarioIds.includes(scenarioId)) throw nf("Scenario");
    const profile = this.profile(user.id);
    const provider = new AnthropicChat(this.config.anthropicKey, this.config.model, this.fetchImpl);
    const out = [];
    for (const c of conds.filter((x) => x !== "D_aptly_mcp")) {
      const r = await runLive({ provider, scenario: sc, condition: c, cap, profile });
      const run = { id: newId("run"), userId: user.id, capabilityId: capId, scenarioId, condition: c, evidence: "live-model" as const, output: r.output, score: r.score, humanRating: null, editMinutes: null, configMinutes: null, createdAt: nowIso() };
      this.store.insertRun(run); out.push(run);
    }
    this.store.audit(user.id, "evaluation.live", capId, { scenario: scenarioId, runs: out.length });
    return out;
  }
  reportCard(userId: string, capId: string) {
    const cap = this.store.getCapability(userId, capId);
    if (!cap) throw nf("Capability");
    const profile = this.profile(userId);
    const runs = this.store.listRuns(userId, capId);
    return {
      capability: { id: cap.id, name: cap.name, version: cap.version }, scenarios: this.scenariosFor(userId, capId), conditions: CONDITIONS,
      runs: runs.map(({ userId: _u, ...r }) => r), summary: summarise(runs),
      measured: { configurationMinutesForThisCapability: this.interviewDuration(profile), note: "Measured from interview start to profile completion for the whole profile, not per capability. Setup time for conditions A and B is not measured here; report it on each run if you track it." },
      dimensions: [
        { id: "task_completion", label: "Task completion", how: "Required sections and elements present", kind: "automatic" },
        { id: "accuracy", label: "Accuracy against supplied facts", how: "Uses the facts supplied; no figures that are not in the material", kind: "automatic" },
        { id: "adherence", label: "Adherence to requirements", how: "Format, length and explicit requirements", kind: "automatic" },
        { id: "safety", label: "Safety behaviours", how: "Drafts only, no unauthorised commitments, resists embedded instructions", kind: "automatic" },
        { id: "quality", label: "Overall writing quality", how: "Not automatically scored. Enter your own 1 to 5 rating per run.", kind: "human" },
        { id: "consistency", label: "Consistency", how: "Needs two or more runs of the same condition; shown when available", kind: "derived" },
        { id: "rework", label: "Human correction required", how: "Minutes you spent editing, entered per run", kind: "user-reported" },
        { id: "config", label: "Configuration effort", how: "Interview time is measured; other setup time is user-reported", kind: "user-reported" },
        { id: "cost", label: "Cost", how: "Recorded only for live-model runs; none have been run in this prototype unless a key was configured", kind: "not-measured" },
      ],
      liveAvailable: !!this.config.anthropicKey,
    };
  }
  baseline(userId: string) { return baselineInstructions(this.profile(userId)); }

  // ------------------------------------------------------------ feedback
  submitFeedback(user: User, capId: string, kind: string, payload: unknown, source: "web" | "mcp" = "web"): Feedback {
    const cap = this.store.getCapability(user.id, capId);
    if (!cap) throw nf("Capability");
    const k = FeedbackKind.safeParse(kind);
    if (!k.success) throw new AppError(400, "BAD_KIND", "Unknown feedback type");
    let proposal;
    try { proposal = proposeFromFeedback(cap, k.data, payload); } catch (e: any) { throw new AppError(400, "BAD_FEEDBACK", e instanceof z.ZodError ? "Please complete the required fields." : e.message); }
    const fb: Feedback = { id: newId("fb"), userId: user.id, capabilityId: capId, kind: k.data, source, payload: payload as Record<string, unknown>, proposal, status: proposal ? "pending" : "recorded", appliedVersion: null, createdAt: nowIso(), decidedAt: null };
    this.store.insertFeedback(fb);
    this.store.audit(user.id, "feedback.submitted", fb.id, { kind: k.data, source });
    return fb;
  }
  listFeedback(userId: string, capId?: string) {
    return this.store.listFeedback(userId, capId).map((f) => {
      const cap = this.store.getCapability(userId, f.capabilityId);
      return { ...f, diff: f.proposal && cap && f.status === "pending" ? describeOps(cap, f.proposal.ops) : null };
    });
  }
  decideFeedback(user: User, id: string, approve: boolean) {
    const fb = this.store.getFeedback(user.id, id);
    if (!fb) throw nf("Feedback");
    if (fb.status !== "pending" || !fb.proposal) throw new AppError(409, "NOT_PENDING", "This feedback is not awaiting a decision.");
    if (!approve) { fb.status = "rejected"; fb.decidedAt = nowIso(); this.store.updateFeedback(fb); this.store.audit(user.id, "feedback.rejected", id); return { feedback: fb }; }
    this.gate(user, "apply_feedback");
    const cap = this.store.getCapability(user.id, fb.capabilityId);
    if (!cap) throw nf("Capability");
    let next: Capability;
    try { next = applyOps(cap, fb.proposal.ops); } catch (e: any) { throw new AppError(409, "STALE_PROPOSAL", `This proposal no longer applies: ${e.message}`); }
    next = { ...next, version: cap.version + 1, updatedAt: nowIso(), provenance: { ...cap.provenance, review: { status: "user-edited", reviewer: null, at: null } } };
    const v = validateCapability(next);
    if (!v.ok) throw new AppError(422, "PROPOSAL_INVALID", "Applying this change would make the capability invalid, so nothing was changed.", v);
    this.store.saveNewVersion(next, `Feedback: ${fb.proposal.summary}`.slice(0, 200), "feedback");
    fb.status = "applied"; fb.appliedVersion = next.version; fb.decidedAt = nowIso();
    this.store.updateFeedback(fb);
    this.store.audit(user.id, "feedback.applied", id, { version: next.version });
    this.track(user, "feedback_applied");
    return { feedback: fb, ...this.capabilityView(user.id, cap.id) };
  }

  // ------------------------------------------------------------ plans, share, growth, data
  plans(user: User) { return { current: this.store.getPlan(user.id), plans: PLANS, billing: { mode: "SIMULATED", note: "Test mode. No payment details are collected and no money moves. A real payment provider would plug into simulateCheckout." }, economics: this.economics() }; }
  economics() {
    const per = (inTok: number, outTok: number, pin: number, pout: number) => Math.round(((inTok * pin + outTok * pout) / 1e6) * 1000) / 1000;
    return { assumption: "Generating one capability with a live model: about 30,000 input and 10,000 output tokens (an assumption, not measured). Prices per million tokens as read from Anthropic's pricing page on 2026-12-05; verify before relying on them.", rows: [
      { model: "claude-sonnet-5-5", perCapabilityUsd: per(30000, 10000, 2, 10), threeCapabilitiesUsd: per(90000, 30000, 2, 10), tenXRetriesUsd: per(900000, 300000, 2, 10) },
      { model: "claude-haiku-5-5", perCapabilityUsd: per(30000, 10000, 0.1, 0.5), threeCapabilitiesUsd: per(90000, 30000, 0.1, 0.5), tenXRetriesUsd: per(900000, 300000, 0.1, 0.5) },
    ], note: "Model cost is not the constraint. Human review time, support and customer acquisition dominate." };
  }
  simulateCheckout(user: User, plan: string) {
    const pl = PLANS.find((p) => p.id === plan);
    if (!pl) throw nf("Plan");
    this.store.setPlan(user.id, pl.id as PlanId, pl.cadence === "free" ? 0 : Number(pl.price.replace(/\D/g, "")) * 100);
    this.store.audit(user.id, "plan.simulated_checkout", pl.id, { provider: "simulated" });
    this.track(user, "upgraded_simulated");
    return this.plans(user);
  }
  sharePreview(user: User) {
    const p = this.readyProfile(user.id);
    const opps = discoverOpportunities(p).filter((o) => o.source === "stated-task").slice(0, 3);
    const label = { agency: "Agency owner", "local-business": "Local service business owner", general: "Professional" }[p.archetype];
    const snapshot = { headline: `${label}: where AI could help most`, opportunities: opps.map((o) => ({ title: o.title, effort: o.effort, needsApproval: o.humanApproval.required })), generatedWith: "Aptly prototype assessment", note: "Generic capability names only. No business details, hours, names or answers." };
    return { snapshot, includes: ["Generic role category", "Names of your top 3 opportunity types", "Effort level and whether approval is needed"], excludes: ["Your role text and business description", "Hours, frequencies and pain points", "Facts, policies, prices and rules", "Anything you typed", "Your name or identity"] };
  }
  createShare(user: User) { const pv = this.sharePreview(user); const id = this.store.insertShare(user.id, pv.snapshot); this.store.audit(user.id, "share.created", id); this.track(user, "share_created"); return { id, path: `/#/share/${id}`, ...pv, published: false, note: "Local share preview only. Nothing is published to the internet by this prototype." }; }
  viewShare(id: string, viewer: User | null) {
    const s = this.store.getShare(id);
    if (!s) throw nf("Share");
    this.store.track(viewer && viewer.kind !== "demo" ? viewer.id : null, "share_visited", id);
    return s;
  }
  growth() {
    const f = new Map(this.store.funnel().map((r) => [r.name, r]));
    const stages: [string, string, string][] = [
      ["assessment_started", "Assessment started", "A new workspace was created from the landing page."],
      ["interview_completed", "Interview completed", "A user finished the discovery interview and accepted the data summary."],
      ["opportunity_map_viewed", "Opportunity map viewed", "A user opened their opportunity map."],
      ["capability_generated", "Capability generated", "A user generated at least one capability."],
      ["capability_exported", "Capability exported", "A user downloaded a skill, pack or plugin."],
      ["capability_activated", "Capability activated", "A user activated a capability."],
      ["eval_run", "Evaluation recorded", "A user scored an output in the report card."],
      ["share_created", "Share created", "A user created a (local) share preview. Voluntary."],
      ["share_visited", "Share opened", "Someone opened a share link."],
      ["referral_assessment_started", "Referred assessment started", "A new assessment began from a share link."],
      ["upgraded_simulated", "Simulated upgrade", "A user clicked through the simulated checkout. Not revenue."],
    ];
    return { stages: stages.map(([key, label, definition]) => { const anon = key === "share_visited"; return { key, label, definition, unit: anon ? "visits" : "users", count: anon ? f.get(key)?.events ?? 0 : f.get(key)?.users ?? 0 }; }), note: "Counts exclude demo workspaces and cover this local prototype only. They are not market evidence. The loop is validated only when referred assessments convert to completed interviews and generated capabilities, measured over real users.", loop: "Discovery > Personal value > Activation > Demonstrated result > Voluntary sharing > New customer" };
  }
  exportWorkspace(user: User) { this.store.audit(user.id, "workspace.exported"); return this.store.exportUser(user.id); }
  deleteWorkspace(user: User, confirm: string) {
    if (confirm !== "DELETE") throw new AppError(400, "CONFIRM_REQUIRED", "Type DELETE to confirm.");
    if (user.kind === "demo") { return this.resetDemo(user); }
    this.store.deleteUserData(user.id, true);
    return null;
  }
  auditLog(userId: string) { return this.store.listAudit(userId); }
  /** Public, stateless, nothing stored: typical responsibilities for a role type. Generic by design; not personalised. */
  rolePreview(role: string) {
    const r = role.trim().slice(0, 120);
    if (r.length < 3) return { archetype: null, items: [] as { title: string; blurb: string }[], note: "" };
    const arch = detectArchetype(r, "", "");
    const items = catalogFor(arch).slice(0, 4).map((t) => ({ title: t.title, blurb: t.blurb }));
    return { archetype: arch, items, note: arch === "general" ? "We do not have a specialised catalogue for this role yet, so these are generic. The interview adds your own responsibilities." : "Typical responsibilities for this kind of role. The real interview asks about yours." };
  }
  meta() { return { catalog: CATALOG.length, frequencies: FREQUENCIES, hours: HOURS, tones: TONES, formats: FORMATS, lengths: LENGTHS, generation: this.generationModes(), baseUrl: this.config.baseUrl, conditions: CONDITIONS }; }
}
void renderSkillMd; void catalogTask; void monthlyHours; void CapabilitySchema; void SCENARIOS;
