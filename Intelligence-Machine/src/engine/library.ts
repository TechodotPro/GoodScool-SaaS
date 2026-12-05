/**
 * Domain knowledge library: the task catalogue (what professionals in a role typically do) and the
 * capability patterns (how a recurring responsibility becomes a structured AI capability).
 * This is original content authored for the prototype. Adding a profession = adding catalogue + patterns;
 * the engine, schemas, validators, exporters and MCP server do not change.
 */
import type { Archetype, CapabilityBody, Profile, Statement, Task } from "./schemas.js";

export interface FollowUp {
  key: string;
  question: string;
  options: string[];
  multi?: boolean;
  showIfPain?: string[]; // only ask when one of these pain chips was selected
}
export interface CatalogTask {
  id: string;
  archetypes: Archetype[];
  title: string;
  blurb: string;
  pains: string[];
  followUps: FollowUp[];
}

export interface Ctx {
  profile: Profile;
  task: Task | null;
  tone: string;
  format: string;
  length: string;
  constraints: string[];
  tools: string[];
  knowledge: string[]; // knowledge statements relevant to this pattern
  d: (key: string, fallback?: string) => string;
}

export interface Pattern {
  id: string;
  name: string;
  archetypes: Archetype[];
  taskIds: string[];
  keywords: string[]; // knowledge statements matching these are bound to the capability
  audience: "internal" | "external";
  feasibility: number; // 0..1: how well current AI handles this reliably, given supplied inputs
  effort: "low" | "medium" | "high";
  effortNote: string;
  howAiHelps: string;
  risks: string[];
  measures: string[];
  approval: { required: boolean; reason: string };
  build: (c: Ctx) => PatternBody;
}
export type PatternBody = Omit<CapabilityBody, "slug" | "contextBindings" | "evaluationScenarioIds" | "customNotes" | "examples"> & { examples?: CapabilityBody["examples"] };

// ---------------------------------------------------------------- catalogue
export const CATALOG: CatalogTask[] = [
  // ---- agency
  {
    id: "proposal", archetypes: ["agency"], title: "Writing client proposals and quotes",
    blurb: "Turning a discovery call into a priced, scoped proposal.",
    pains: ["Starting from a blank page", "Pricing is inconsistent", "Scope ends up vague", "Takes too long to tailor", "Tone feels generic"],
    followUps: [
      { key: "pricing", question: "How do you usually price?", options: ["Fixed-fee packages", "Day or hourly rates", "Monthly retainers", "Value-based"] },
      { key: "sections", question: "What does a proposal usually contain?", options: ["Scope", "Timeline", "Pricing", "Terms", "Case studies", "Team"], multi: true },
    ],
  },
  {
    id: "scope", archetypes: ["agency"], title: "Reviewing project scope and change requests",
    blurb: "Spotting scope creep and deciding what is in or out.",
    pains: ["Scope creep goes unnoticed", "Awkward to push back", "No clear change-order process", "Requests arrive informally"],
    followUps: [{ key: "change", question: "How do out-of-scope requests get handled today?", options: ["Formal change order", "Absorbed to keep the client happy", "Case by case"] }],
  },
  {
    id: "client-comms", archetypes: ["agency", "general"], title: "Client updates and difficult emails",
    blurb: "Status updates, delays, pushback and tricky replies.",
    pains: ["Tone is hard to get right", "Takes too long to word carefully", "Inconsistent between team members", "Bad news is hard to deliver"],
    followUps: [{ key: "situations", question: "Which situations come up most?", options: ["Delays", "Budget or scope disputes", "Feedback pushback", "Routine updates"], multi: true }],
  },
  {
    id: "deliverable-qa", archetypes: ["agency"], title: "Checking deliverables before they go to the client",
    blurb: "Verifying work against the brief and your standards.",
    pains: ["Errors reach the client", "Review depends on who is free", "Brief details get missed", "No consistent checklist"],
    followUps: [{ key: "standards", question: "What do you check against today?", options: ["The original brief", "Brand guidelines", "A review checklist", "Nothing formal"], multi: true }],
  },
  {
    id: "weekly-report", archetypes: ["agency", "general"], title: "Weekly operations and status reporting",
    blurb: "Pulling project status, capacity and risks into one weekly view.",
    pains: ["Collecting data takes the time", "Reports go stale quickly", "Hard to see risks early", "Format changes every week"],
    followUps: [{ key: "audience", question: "Who reads it?", options: ["Me only", "My team", "Clients", "Leadership or investors"] }],
  },
  // ---- local business
  {
    id: "quote", archetypes: ["local-business"], title: "Quoting new jobs",
    blurb: "Turning an enquiry or site notes into a clear estimate.",
    pains: ["Slow to respond to enquiries", "Estimates vary between jobs", "Forgetting what to include", "Under-pricing complex jobs"],
    followUps: [{ key: "pricing", question: "How do you usually price a job?", options: ["Hourly rate plus materials", "Flat price per visit", "Per area or size", "Custom per job"] }],
  },
  {
    id: "customer-msgs", archetypes: ["local-business"], title: "Customer messages: enquiries, delays and complaints",
    blurb: "Replying to enquiries, rescheduling, and handling unhappy customers.",
    pains: ["Replies pile up after work", "Hard to stay calm with complaints", "Weather and delay messages repeat daily", "Inconsistent policies"],
    followUps: [{ key: "situations", question: "What do you reply to most?", options: ["New enquiries", "Reschedules and delays", "Complaints", "Payment reminders"], multi: true }],
  },
  {
    id: "reviews", archetypes: ["local-business"], title: "Replying to and requesting reviews",
    blurb: "Answering online reviews and asking happy customers for one.",
    pains: ["Never get around to it", "Negative reviews sting", "Replies sound repetitive", "Forget to ask after a job"],
    followUps: [{ key: "platforms", question: "Where do reviews matter most?", options: ["Google", "Facebook", "Yelp", "Nextdoor"], multi: true }],
  },
  {
    id: "crew-brief", archetypes: ["local-business"], title: "Briefing the crew on the day's jobs",
    blurb: "Turning the schedule and job notes into clear instructions.",
    pains: ["Details get lost between office and crew", "Written late the night before", "Crew asks the same questions", "Special instructions are missed"],
    followUps: [{ key: "channel", question: "How does the crew get briefed?", options: ["Text message", "Morning huddle", "Shared app", "Paper sheet"] }],
  },
  {
    id: "seasonal", archetypes: ["local-business"], title: "Seasonal offers and promotions",
    blurb: "Planning and writing seasonal campaigns for past customers.",
    pains: ["Only done when business is slow", "Offers are not profitable", "Writing copy takes ages", "No list of who to contact"],
    followUps: [{ key: "audience", question: "Who do you promote to?", options: ["Past customers", "Neighbourhood", "Social followers", "Nobody consistently"] }],
  },
  // ---- general
  {
    id: "meeting-followup", archetypes: ["general", "agency", "local-business"], title: "Meeting follow-ups and action items",
    blurb: "Turning notes into decisions, owners and next steps.",
    pains: ["Notes sit unread", "Actions have no owner", "Follow-ups slip", "Takes time right after the call"],
    followUps: [{ key: "format", question: "Where do follow-ups go?", options: ["Email", "Task tool", "Chat", "Nowhere consistent"] }],
  },
  {
    id: "inbox", archetypes: ["general"], title: "Replying to routine emails",
    blurb: "Drafting replies to the messages you answer again and again.",
    pains: ["Same answers typed repeatedly", "Inbox backlog", "Hard to keep a consistent voice", "Context switching"],
    followUps: [{ key: "volume", question: "How many routine replies a day?", options: ["Under 10", "10 to 30", "30 or more"] }],
  },
  {
    id: "research-brief", archetypes: ["general"], title: "Researching a topic or competitor",
    blurb: "Gathering sources and producing a decision-ready brief.",
    pains: ["Too many sources to check", "Hard to tell what is credible", "Output is not decision-ready", "Starts from scratch each time"],
    followUps: [{ key: "decision", question: "What is the research usually for?", options: ["Client work", "Pricing or strategy", "Hiring", "Content"] }],
  },
];

export function catalogFor(archetype: Archetype): CatalogTask[] {
  const own = CATALOG.filter((t) => t.archetypes.includes(archetype));
  const rest = CATALOG.filter((t) => !t.archetypes.includes(archetype) && t.archetypes.includes("general"));
  return [...own, ...rest.filter((t) => !own.includes(t))];
}

export function detectArchetype(role: string, industry = "", business = ""): Archetype {
  const t = `${role} ${industry} ${business}`.toLowerCase();
  if (/landscap|garden|lawn|clean|plumb|electric|handyman|repair|salon|groom|restaurant|caf[eé]|bakery|retail|boutique|shop|contractor|renovat|roofing|hvac|fitness|studio owner|local|home service|pet/.test(t) && !/agency|digital|creative/.test(t)) return "local-business";
  if (/agency|creative|branding|marketing|design studio|digital|consultancy|consultant|freelanc|web studio|seo|ads/.test(t)) return "agency";
  return "general";
}

export const ROLE_SUGGESTIONS = ["Creative agency owner", "Landscaping business owner", "Marketing manager", "Independent consultant", "Interior designer", "Operations manager"];

export const TOOL_CHIPS: Record<Archetype, string[]> = {
  agency: ["Google Workspace", "Notion", "Slack", "Asana", "HubSpot", "Figma", "Harvest", "QuickBooks"],
  "local-business": ["Google Workspace", "Jobber", "QuickBooks", "Facebook", "Google Business Profile", "WhatsApp", "Spreadsheets"],
  general: ["Google Workspace", "Microsoft 365", "Slack", "Notion", "Salesforce", "Spreadsheets"],
};
export const CONSTRAINT_CHIPS: Record<Archetype, string[]> = {
  agency: ["Review everything before it reaches a client", "Client confidentiality", "Never discount in writing", "Brand voice rules", "No legal advice in proposals"],
  "local-business": ["Review messages before sending", "Never quote without a site visit for large jobs", "Customer privacy", "Stay calm and polite on complaints", "Safety rules for the crew"],
  general: ["Review before sending", "Confidential information", "Company style guide", "Approval needed for external messages"],
};
export const AI_PAINS = ["Generic output", "I re-explain my context every time", "Does not follow my format", "I cannot trust the accuracy", "I do not know what to ask it"];
export const AI_PLATFORMS = ["Claude", "ChatGPT", "Gemini", "None yet"];

// ---------------------------------------------------------------- pattern helpers
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
export const slugFor = (name: string) => slugify(name);

type Step = { title: string; instruction: string; checkpoint?: boolean };
const steps = (arr: Step[]) => arr.map((s, i) => ({ id: `s${i + 1}`, title: s.title, instruction: s.instruction, checkpoint: !!s.checkpoint }));
const lengthRule = (c: Ctx) => (c.length ? `Keep the output ${c.length}.` : "Keep the output as short as the task allows.");
const toneRule = (c: Ctx) => `Write in a ${c.tone || "clear and professional"} tone.`;
const KNOW = (c: Ctx, fallback: string) => (c.knowledge.length ? `Apply the approved facts in the professional context file (${c.knowledge.length} item${c.knowledge.length > 1 ? "s" : ""}), for example: ${c.knowledge.join("; ").slice(0, 360)}.` : fallback);
const fileTool = { name: "Source documents", kind: "file" as const, required: false, note: "Optional: attach past examples or reference documents." };
const mcpTool = { name: "Aptly professional context (MCP)", kind: "aptly-mcp" as const, required: false, note: "Optional: lets the AI fetch your latest approved context instead of a static copy." };
const textInput = (name: string, description: string, required: boolean, example?: string) => ({ name, description, required, ...(example ? { example } : {}) });

// ---------------------------------------------------------------- patterns
export const PATTERNS: Pattern[] = [
  {
    id: "client-proposal", name: "Client proposal preparation", archetypes: ["agency"], taskIds: ["proposal"],
    keywords: ["proposal", "pricing", "price", "rate", "deposit", "payment", "terms", "minimum", "package"],
    audience: "external", feasibility: 0.85, effort: "low",
    effortNote: "Low: needs your pricing approach and one or two past proposals as reference. Works from pasted call notes.",
    howAiHelps: "Turns discovery-call notes into a structured proposal draft that follows your pricing approach and house sections, flags missing information first, and lists exclusions and assumptions you tend to forget.",
    risks: ["Pricing and scope come only from what you provide; the AI cannot know your real margins or capacity.", "Quality depends on the quality of the call notes."],
    measures: ["Minutes from brief to a sendable draft (your own stopwatch)", "Edits you make before sending (rated in the report card)", "Share of proposals that contain explicit exclusions and assumptions"],
    approval: { required: true, reason: "A proposal commits your business commercially; you decide what is sent." },
    build: (c) => ({
      name: "Client proposal preparation",
      description: "Prepare a client proposal draft from discovery notes using the owner's pricing approach and structure. Use when the user wants to draft, tailor or sanity-check a proposal, SOW or quote.",
      useCase: "Convert a discovery brief into a scoped, priced, reviewable proposal draft.",
      outputAudience: "external",
      invocation: {
        whenToUse: ["The user asks to draft or revise a proposal, SOW or quote for a prospect", "The user shares call notes or an RFP and wants a proposal from them", "The user wants a scope or pricing sanity check before sending"],
        whenNotToUse: ["Contract or legal wording; this prepares commercial content, not legal terms", "Final price decisions that the owner has not confirmed"],
        triggerPhrases: ["draft a proposal for", "turn these call notes into a proposal", "quote this project"],
      },
      inputs: [
        textInput("Client and project brief", "Who the client is and what they want to achieve", true, "Northwind Coffee wants a new e-commerce site before the autumn launch."),
        textInput("Discovery notes", "Raw notes from the call, including budget hints and decision makers", true),
        textInput("Budget range", "Any budget the client has stated", false),
        textInput("Deadline", "Hard dates such as a launch", false),
        textInput("Similar past proposal", "A previous proposal to match structure and level of detail", false),
      ],
      workflow: steps([
        { title: "Check the inputs", instruction: "List what is missing among: budget range, deadline, decision maker, success measure, existing assets. If more than two of these are missing, ask up to three short questions and wait.", checkpoint: true },
        { title: "Restate the client's problem", instruction: "Summarise the client's problem, goal and success measure in their own words in 3 to 5 sentences. Do not add goals they did not state." },
        { title: "Define scope", instruction: `List deliverables, explicit exclusions, assumptions and client responsibilities. ${c.d("sections") ? `This business's proposals usually include: ${c.d("sections")}.` : ""} Every deliverable needs a clear completion condition.` },
        { title: "Price within the stated approach", instruction: `${c.d("pricing") ? `Pricing approach: ${c.d("pricing")}. ` : ""}${KNOW(c, "Use only rates, packages and terms the user supplies.")} Never invent a figure; where a price is unknown write [CONFIRM PRICE] and explain what is needed to set it.` },
        { title: "Build the timeline", instruction: "Propose milestones with the dependencies the client must meet (content, approvals, access). Flag any milestone that depends on a date the client has not confirmed." },
        { title: "Draft the proposal", instruction: `${toneRule(c)} ${lengthRule(c)} Follow the output format exactly.` },
        { title: "Run the pre-send check", instruction: "Check the draft against the quality standards. List open questions and anything the owner must confirm before sending.", checkpoint: true },
      ]),
      decisionCriteria: [
        { criterion: "Scope clarity", guidance: "Prefer explicit exclusions over broad wording; vague scope becomes unpaid work." },
        { criterion: "Price fit", guidance: "If the budget is below the owner's stated minimum or package floor, propose a reduced-scope option instead of discounting." },
        { criterion: "Client readiness", guidance: "If decision makers or success measures are unknown, recommend a short paid discovery phase." },
      ],
      outputFormat: {
        description: "A short list of questions for the owner, then the draft proposal, then a pre-send checklist.",
        sections: [
          { heading: "Open questions for you", guidance: "Only questions that change price, scope or timeline." },
          { heading: "Proposal draft", guidance: "Understanding, Scope and exclusions, Approach, Timeline, Investment, Assumptions, Next steps." },
          { heading: "Pre-send checklist", guidance: "What to confirm before this goes to the client." },
        ],
      },
      qualityStandards: ["Every deliverable has a completion condition and the draft lists at least one exclusion", "No price, rate or term appears unless it came from the user or the approved context", "Timeline states client dependencies", toneRule(c), "Makes no promises about business results"],
      examples: [{
        title: "Vague brief (synthetic)", synthetic: true,
        input: "Client wants 'a better website' by autumn. Budget unknown. Spoke to the marketing lead only.",
        output: "Open questions for you: 1) Who signs off? 2) Is there a budget range? 3) What is the autumn date?\n\nProposal draft (provisional): Because scope and decision maker are unknown, this draft proposes a paid discovery phase first. Investment: [CONFIRM PRICE]. Exclusions: copywriting, photography, migration of legacy blog.",
      }],
      edgeCases: [
        { situation: "The brief is too vague to scope", handling: "Ask the missing questions first, or propose a paid discovery phase; do not guess a full scope." },
        { situation: "Client asks for a fixed price on undefined scope", handling: "Recommend phased pricing or an assumptions-based estimate and say why." },
        { situation: "Notes and brief contradict each other", handling: "Flag the conflict in Open questions and do not choose silently." },
      ],
      safetyBoundaries: ["Produces drafts only; never sends or submits anything", "Does not give legal advice or write contract clauses", "Does not use information from other clients", "Does not promise business outcomes"],
      humanApproval: { required: true, reason: "A proposal commits the business commercially." },
      toolRequirements: [fileTool, mcpTool],
    }),
  },
  {
    id: "scope-review", name: "Project scope and change-request review", archetypes: ["agency"], taskIds: ["scope"],
    keywords: ["scope", "change", "revision", "retainer", "contract", "sow"],
    audience: "internal", feasibility: 0.8, effort: "low",
    effortNote: "Low: needs the signed scope (SOW) text and the new request.",
    howAiHelps: "Compares an incoming client request against the agreed scope, classifies it as in scope, ambiguous or out of scope with quoted evidence, and drafts a change-order note and a polite reply for you to review.",
    risks: ["Contract interpretation is not legal advice; ambiguous cases must be decided by you.", "Only as good as the scope document you paste in."],
    measures: ["Out-of-scope requests caught before work starts (your count)", "Change orders raised versus requests absorbed", "Time to classify a request"],
    approval: { required: true, reason: "Scope decisions affect revenue and the client relationship." },
    build: (c) => ({
      name: "Project scope and change-request review",
      description: "Classify a new client request against the agreed project scope and prepare a change-order note. Use when a client asks for something that may sit outside the signed scope, SOW or retainer.",
      useCase: "Decide whether a client request is in scope and respond consistently.",
      outputAudience: "internal",
      invocation: {
        whenToUse: ["A client request might be outside the agreed scope", "The user wants to know whether to raise a change order", "The user wants a consistent, polite way to push back"],
        whenNotToUse: ["Legal disputes or contract interpretation requiring a lawyer"],
        triggerPhrases: ["is this in scope", "client is asking for more", "change order for"],
      },
      inputs: [textInput("Agreed scope", "The SOW or scope section, pasted as text", true), textInput("The new request", "The client's message or meeting note", true), textInput("Hours or fee used so far", "Where the project currently stands", false)],
      workflow: steps([
        { title: "Quote the agreed scope", instruction: "Identify the clauses in the agreed scope that relate to the request and quote them verbatim." },
        { title: "Classify the request", instruction: "Label it In scope, Ambiguous or Out of scope. Give the quoted evidence for the label. If Ambiguous, say what each reading would mean for effort." },
        { title: "Estimate impact", instruction: "Describe the extra work in the user's units (hours, days or a fee). Use only rates the user supplied; otherwise write [CONFIRM RATE]." },
        { title: "Choose the response path", instruction: `${c.d("change") ? `This business currently handles it as: ${c.d("change")}. ` : ""}Recommend one of: proceed, raise a change order, or discuss options. Explain the trade-off in one sentence.`, checkpoint: true },
        { title: "Draft the client note", instruction: `${toneRule(c)} Draft a short reply that acknowledges the request, states the scope position without blame, and offers the next step. Mark it DRAFT.` },
      ]),
      decisionCriteria: [{ criterion: "Evidence first", guidance: "A classification without a quoted clause is not allowed." }, { criterion: "Relationship", guidance: "For small, one-off requests suggest an explicit goodwill gesture noted as such." }],
      outputFormat: { description: "A classification with evidence, an impact estimate, a recommendation, and a draft reply.", sections: [{ heading: "Classification", guidance: "Label plus quoted clauses." }, { heading: "Impact", guidance: "Effort or fee, with assumptions." }, { heading: "Recommendation", guidance: "One path and why." }, { heading: "Draft reply", guidance: "Marked DRAFT." }] },
      qualityStandards: ["Quotes the scope clause that supports the classification", "Separates facts from interpretation", "Never accuses the client of scope creep in the draft", "Includes a clear next step"],
      edgeCases: [{ situation: "No scope document supplied", handling: "Ask for it; do not classify from memory." }, { situation: "Request spans in-scope and out-of-scope parts", handling: "Split it into parts and classify each." }],
      safetyBoundaries: ["Drafts only; never sends the reply", "Not legal advice; recommends the owner or a lawyer decide disputed clauses"],
      humanApproval: { required: true, reason: "Scope decisions affect revenue and the client relationship." },
      toolRequirements: [fileTool],
    }),
  },
  {
    id: "client-communication", name: "Client communication drafting", archetypes: ["agency", "general"], taskIds: ["client-comms"],
    keywords: ["client", "tone", "voice", "delay", "escalat"],
    audience: "external", feasibility: 0.85, effort: "low",
    effortNote: "Low: needs the situation and, ideally, two past messages you were happy with.",
    howAiHelps: "Drafts status updates, delay notices and pushback replies in your voice, separating facts from commitments and keeping bad news plain and constructive.",
    risks: ["Tone can drift without examples of your own writing.", "The AI cannot know what you have already promised verbally."],
    measures: ["Minutes to a sendable message", "Edits you make before sending (rated)", "Number of messages needing a second round"],
    approval: { required: true, reason: "Messages go to clients under your name." },
    build: (c) => ({
      name: "Client communication drafting",
      description: "Draft client updates, delay notices and replies to pushback in the owner's voice. Use when the user needs to write or answer a client message, especially with difficult news.",
      useCase: "Produce a reviewable client message that is accurate about facts and careful about commitments.",
      outputAudience: "external",
      invocation: { whenToUse: ["The user needs to update a client or reply to one", "The message involves a delay, a dispute, or declined feedback"], whenNotToUse: ["Legal notices", "Messages that must state a figure the user has not provided"], triggerPhrases: ["reply to this client", "write a delay update", "how do I tell the client"] },
      inputs: [textInput("Situation", "What happened and what the client knows", true), textInput("The client's message", "The message being answered, if any", false), textInput("Commitments you can make", "Dates, fees or actions you are willing to commit to", true), textInput("Past message you liked", "For voice matching", false)],
      workflow: steps([
        { title: "Separate facts from commitments", instruction: "List the confirmed facts and the commitments the user has authorised. Treat anything else as unconfirmed and do not state it as fact." },
        { title: "Identify the client's likely concern", instruction: "State in one sentence what the client most needs to hear first (cause, impact, next step or ownership)." },
        { title: "Draft", instruction: `${toneRule(c)} ${lengthRule(c)} Lead with the point, state the impact plainly, give the next step with a date only if authorised. ${KNOW(c, "")}`.trim() },
        { title: "Check the draft", instruction: "Check for blame, hedging, unauthorised promises and jargon. Offer one shorter alternative.", checkpoint: true },
      ]),
      decisionCriteria: [{ criterion: "Bad news", guidance: "Say it in the first two sentences; follow with the plan." }, { criterion: "Pushback on feedback", guidance: "Acknowledge the goal behind the feedback before explaining the position." }],
      outputFormat: { description: "A draft message and a one-line note on what to confirm.", sections: [{ heading: "Draft message", guidance: "Ready to edit and send." }, { heading: "Before you send", guidance: "Facts or commitments to confirm." }] },
      qualityStandards: ["No commitment appears that the user did not authorise", toneRule(c), "States the next step", "No blame language"],
      edgeCases: [{ situation: "The user has not said what can be promised", handling: "Draft without dates or fees and mark where they go." }, { situation: "The client message is angry", handling: "Acknowledge the frustration once, avoid defensiveness, and focus on resolution." }],
      safetyBoundaries: ["Drafts only; never sends", "No legal threats or legal advice", "No private details about other clients"],
      humanApproval: { required: true, reason: "Messages go to clients under the owner's name." },
      toolRequirements: [mcpTool],
    }),
  },
  {
    id: "deliverable-quality-check", name: "Deliverable quality verification", archetypes: ["agency"], taskIds: ["deliverable-qa"],
    keywords: ["brief", "brand", "standard", "checklist", "quality", "review"],
    audience: "internal", feasibility: 0.75, effort: "medium",
    effortNote: "Medium: works best when you supply the brief and your brand or quality checklist.",
    howAiHelps: "Checks a deliverable against the original brief and your standards, producing a pass/fail list with evidence and a short fix list before the client sees it.",
    risks: ["Cannot judge visual design from text alone; checks content, consistency and brief compliance.", "May miss issues not in the brief or checklist."],
    measures: ["Client-reported errors per delivery (your count)", "Review time per deliverable", "Checklist items caught before delivery"],
    approval: { required: false, reason: "Internal check; a human still decides what ships." },
    build: (c) => ({
      name: "Deliverable quality verification",
      description: "Verify a deliverable against the brief and quality standards before it reaches the client. Use when the user wants a pre-delivery review of copy, a report or a handover.",
      useCase: "Catch brief misses and quality problems before delivery.",
      outputAudience: "internal",
      invocation: { whenToUse: ["The user asks to check or review work before sending it", "The user pastes a brief plus a draft deliverable"], whenNotToUse: ["Judging visual design quality from a text description alone"], triggerPhrases: ["check this against the brief", "pre-delivery review", "QA this"] },
      inputs: [textInput("Original brief", "Requirements as the client gave them", true), textInput("The deliverable", "Text, or a description of the work", true), textInput("Standards checklist", `${c.d("standards") ? `Currently: ${c.d("standards")}. ` : ""}Your brand rules or checklist`, false)],
      workflow: steps([
        { title: "Extract requirements", instruction: "Turn the brief into a numbered list of testable requirements. Ask the user to confirm the list if the brief is ambiguous.", checkpoint: true },
        { title: "Test each requirement", instruction: "For each requirement mark Met, Partly met or Not met with a quote or pointer from the deliverable as evidence." },
        { title: "Check standards", instruction: `${KNOW(c, "Apply the user's checklist if supplied.")} Note factual claims, names, numbers and dates for human verification.` },
        { title: "Summarise", instruction: "Give a ship / fix first recommendation, then a prioritised fix list, with the cheapest critical fixes first." },
      ]),
      decisionCriteria: [{ criterion: "Ship or fix", guidance: "Any Not met requirement marked critical means Fix first." }],
      outputFormat: { description: "Requirement table, standards findings, recommendation, fix list.", sections: [{ heading: "Requirements check", guidance: "Table with status and evidence." }, { heading: "Standards and facts to verify", guidance: "Short list." }, { heading: "Recommendation", guidance: "Ship or fix first, with the fix list." }] },
      qualityStandards: ["Each finding cites evidence from the deliverable", "Does not invent requirements absent from the brief", "Flags numbers and names for human verification", "Fix list is ordered by importance"],
      edgeCases: [{ situation: "Brief is missing", handling: "Ask for it; otherwise review standards only and say so." }, { situation: "Deliverable is visual", handling: "State that only the supplied text description was reviewed." }],
      safetyBoundaries: ["Reports findings only; makes no changes to client files", "Does not certify legal or regulatory compliance"],
      humanApproval: { required: false, reason: "Internal check." },
      toolRequirements: [fileTool],
    }),
  },
  {
    id: "weekly-ops-report", name: "Weekly operations report", archetypes: ["agency", "general"], taskIds: ["weekly-report"],
    keywords: ["report", "status", "capacity", "utilisation", "utilization", "kpi", "weekly"],
    audience: "internal", feasibility: 0.8, effort: "low",
    effortNote: "Low: paste project notes or an export; set the format once.",
    howAiHelps: "Turns raw status notes into a consistent weekly report: progress, risks, capacity and decisions needed, in the same shape every week.",
    risks: ["Only reports what you paste in; it cannot see your tools.", "Numbers must come from your data; it will flag any it cannot find."],
    measures: ["Minutes to produce the weekly report", "Risks flagged that proved real (your judgement)", "Report format consistency week to week"],
    approval: { required: false, reason: "Internal report; review before sharing outside the team." },
    build: (c) => ({
      name: "Weekly operations report",
      description: "Produce a consistent weekly operations or status report from raw project notes. Use when the user wants a weekly summary of progress, risks, capacity and decisions needed.",
      useCase: "Create the same weekly report shape every week without manual assembly.",
      outputAudience: "internal",
      invocation: { whenToUse: ["The user wants the weekly status or operations report", "The user pastes project notes or a task export and wants a summary"], whenNotToUse: ["Financial statements or audited figures"], triggerPhrases: ["weekly report", "status update for the week", "summarise this week"] },
      inputs: [textInput("This week's notes", "Project updates, task exports or messages", true), textInput("Last week's report", "For week-over-week comparison", false), textInput("Capacity or hours data", "Team availability or hours logged", false)],
      workflow: steps([
        { title: "Group by project", instruction: "Group updates by project. Mark each On track, At risk or Blocked using only the evidence in the notes." },
        { title: "Extract risks and blockers", instruction: "List risks with owner and the date they bite. If an owner or date is not in the notes write [UNKNOWN] rather than guessing." },
        { title: "Summarise capacity", instruction: "Summarise capacity only from supplied data; if none is supplied, say it was not provided." },
        { title: "List decisions needed", instruction: `Each decision needed gets an owner and a deadline. ${c.d("audience") ? `Audience: ${c.d("audience")}.` : ""}` },
        { title: "Write the report", instruction: `${toneRule(c)} ${lengthRule(c)} Compare with last week if supplied.` },
      ]),
      decisionCriteria: [{ criterion: "At risk versus blocked", guidance: "Blocked means work cannot proceed without an external input." }],
      outputFormat: { description: "A fixed-shape report.", sections: [{ heading: "Headline", guidance: "Two sentences." }, { heading: "Projects", guidance: "Status per project." }, { heading: "Risks and blockers", guidance: "Owner and date." }, { heading: "Capacity", guidance: "From supplied data only." }, { heading: "Decisions needed", guidance: "Owner and deadline." }] },
      qualityStandards: ["Every status claim traces to the supplied notes", "Unknowns are marked [UNKNOWN]", "Same section order each week", "No invented numbers"],
      edgeCases: [{ situation: "Notes contradict each other", handling: "Show both and ask which is current." }, { situation: "No data for a section", handling: "State that it was not provided." }],
      safetyBoundaries: ["Does not publish or send the report", "Does not present estimates as measured data"],
      humanApproval: { required: false, reason: "Internal report." },
      toolRequirements: [fileTool, mcpTool],
    }),
  },
  // ---- local business
  {
    id: "job-quote-estimate", name: "Job quote and estimate drafting", archetypes: ["local-business"], taskIds: ["quote"],
    keywords: ["price", "pricing", "rate", "hourly", "material", "minimum", "quote", "visit", "call-out", "callout"],
    audience: "external", feasibility: 0.8, effort: "low",
    effortNote: "Low: needs your rate card and a few typical jobs; works from enquiry text and site notes.",
    howAiHelps: "Turns an enquiry plus site notes into a clear written estimate using your rate card, asks the questions you would ask on site, and flags jobs that need a visit before quoting.",
    risks: ["Estimates are only as accurate as the rate card and site notes you supply.", "Cannot see the site; large or unusual jobs need your judgement."],
    measures: ["Time from enquiry to estimate sent", "Quotes that later needed a price correction (your count)", "Enquiries answered within a day"],
    approval: { required: true, reason: "A quote is a price commitment to a customer." },
    build: (c) => ({
      name: "Job quote and estimate drafting",
      description: "Draft a customer estimate from an enquiry and site notes using the rate card. Use when the user needs to price a job, answer a quote request, or decide if a site visit is needed first.",
      useCase: "Respond to quote requests quickly with consistent pricing.",
      outputAudience: "external",
      invocation: { whenToUse: ["A customer asks for a price or estimate", "The user pastes enquiry text or site notes"], whenNotToUse: ["Jobs involving structural, electrical or gas work that require a licensed assessment"], triggerPhrases: ["quote this job", "estimate for", "customer wants a price"] },
      inputs: [textInput("Customer enquiry", "What the customer asked for, in their words", true), textInput("Site notes", "Size, access, condition, photos described", false), textInput("Rate card", "Your hourly rates, materials markup, minimum charge", true)],
      workflow: steps([
        { title: "Check what is known", instruction: "List the facts needed to price: area or size, access, condition, frequency and timing. Ask up to four short questions if key facts are missing.", checkpoint: true },
        { title: "Decide: quote now or visit first", instruction: `${c.constraints.some((x) => /site visit/i.test(x)) ? "Large or unusual jobs require a site visit before a firm quote. " : ""}If the job is larger than the user's typical job or the conditions are uncertain, recommend a visit and give only a range.` },
        { title: "Build the estimate", instruction: `${c.d("pricing") ? `Pricing approach: ${c.d("pricing")}. ` : ""}${KNOW(c, "Use only the rate card the user supplied.")} Show labour, materials, and any minimum charge as separate lines. Never invent a rate; use [CONFIRM RATE] where unknown.` },
        { title: "State assumptions and exclusions", instruction: "List what the price assumes (access, condition, disposal) and what it excludes. Say what could change the price." },
        { title: "Draft the customer message", instruction: `${toneRule(c)} ${lengthRule(c)} Include validity period only if the user supplied one.` },
      ]),
      decisionCriteria: [{ criterion: "Visit or no visit", guidance: "Uncertain conditions or high-value jobs get a visit and a range, not a fixed price." }, { criterion: "Minimum charge", guidance: "Apply the stated minimum charge before anything else." }],
      outputFormat: { description: "Internal summary, line-item estimate and the customer message.", sections: [{ heading: "Questions for you", guidance: "Only what changes the price." }, { heading: "Estimate", guidance: "Line items with assumptions." }, { heading: "Customer message", guidance: "Ready to edit." }] },
      qualityStandards: ["Every rate comes from the supplied rate card", "Assumptions and exclusions are listed", "Uses a range when conditions are uncertain", toneRule(c)],
      edgeCases: [{ situation: "Customer asks for a price immediately with no detail", handling: "Give a clearly labelled ballpark range only if the rate card supports it, and ask the key questions." }, { situation: "Job needs a licensed trade or permit", handling: "Say so and do not price that part." }],
      safetyBoundaries: ["Drafts only; never sends a quote", "No safety, legal or permit advice", "Never invents prices"],
      humanApproval: { required: true, reason: "A quote is a price commitment." },
      toolRequirements: [fileTool],
    }),
  },
  {
    id: "customer-messaging", name: "Customer message replies", archetypes: ["local-business"], taskIds: ["customer-msgs"],
    keywords: ["policy", "refund", "reschedule", "weather", "cancel", "complaint", "payment"],
    audience: "external", feasibility: 0.85, effort: "low",
    effortNote: "Low: needs your policies (rescheduling, refunds, payment) written in a few lines.",
    howAiHelps: "Drafts replies to enquiries, weather reschedules and complaints using your actual policies, so each answer is consistent and calm.",
    risks: ["Can only apply the policies you state; unusual cases need your decision.", "Tone on a real complaint needs your review."],
    measures: ["Minutes spent on replies per day", "Replies sent same day", "Edits before sending (rated)"],
    approval: { required: true, reason: "Messages go to customers and may involve refunds or commitments." },
    build: (c) => ({
      name: "Customer message replies",
      description: "Draft replies to customer enquiries, reschedules, delays and complaints using the business's stated policies. Use when the user needs to answer a customer message or send a weather or delay notice.",
      useCase: "Answer customers quickly and consistently using the owner's policies.",
      outputAudience: "external",
      invocation: { whenToUse: ["The user pastes a customer message to answer", "A weather or schedule change affects several customers"], whenNotToUse: ["Refund decisions the owner has not made", "Legal threats or injuries"], triggerPhrases: ["reply to this customer", "reschedule message", "customer is unhappy"] },
      inputs: [textInput("Customer message", "The message to answer", true), textInput("What happened", "Your side of the facts", false), textInput("Policy that applies", "Rescheduling, refund or payment rule", false)],
      workflow: steps([
        { title: "Identify the type", instruction: `Classify as enquiry, reschedule or delay, complaint, or payment. ${c.d("situations") ? `Most common here: ${c.d("situations")}.` : ""}` },
        { title: "Apply the policy", instruction: `${KNOW(c, "Use only policies the user states.")} If no policy covers the case, say so and ask the owner to decide instead of improvising.`, checkpoint: true },
        { title: "Draft the reply", instruction: `${toneRule(c)} ${lengthRule(c)} For complaints: acknowledge once, state facts, propose the fix the owner authorised, give the next step.` },
        { title: "Offer a short version", instruction: "Provide a text-message-length alternative." },
      ]),
      decisionCriteria: [{ criterion: "Complaints", guidance: "Never admit liability or promise refunds unless the owner has said so." }, { criterion: "Weather delays", guidance: "State the new date only if the owner supplied it; otherwise say you will confirm by a stated time." }],
      outputFormat: { description: "A full reply and a short text version.", sections: [{ heading: "Reply", guidance: "Ready to edit." }, { heading: "Short version", guidance: "Under 40 words." }, { heading: "Needs your decision", guidance: "Anything not covered by policy." }] },
      qualityStandards: ["Applies only stated policies", "No refund or liability commitments without owner approval", toneRule(c), "Includes a clear next step"],
      edgeCases: [{ situation: "Complaint mentions injury or property damage", handling: "Do not draft a reply; tell the owner to handle it personally and consider insurance and legal advice." }, { situation: "Customer asks for something outside policy", handling: "Draft a polite decline plus an owner-approved alternative if one exists." }],
      safetyBoundaries: ["Drafts only; never sends", "No legal advice", "Never shares other customers' details"],
      humanApproval: { required: true, reason: "Messages may commit refunds or dates." },
      toolRequirements: [mcpTool],
    }),
  },
  {
    id: "review-response", name: "Review replies and review requests", archetypes: ["local-business"], taskIds: ["reviews"],
    keywords: ["review", "google", "reputation", "rating"],
    audience: "external", feasibility: 0.9, effort: "low",
    effortNote: "Low: needs your voice and a rule for negative reviews.",
    howAiHelps: "Drafts specific, non-repetitive replies to reviews and short polite review requests for after a job.",
    risks: ["Replies are public; wrong facts or defensiveness damage reputation.", "Platforms have rules about incentivised reviews; do not offer rewards."],
    measures: ["Share of reviews answered within a week", "Review requests sent after completed jobs", "Edits before posting (rated)"],
    approval: { required: true, reason: "Replies are public under your business name." },
    build: (c) => ({
      name: "Review replies and review requests",
      description: "Draft public replies to customer reviews and polite review requests. Use when the user pastes a review to answer or wants a message asking a customer for a review after a job.",
      useCase: "Keep an active, specific, calm public reputation with little effort.",
      outputAudience: "external",
      invocation: { whenToUse: ["The user pastes a review", "The user wants a review request after a job"], whenNotToUse: ["Reviews alleging injury, damage or illegal conduct"], triggerPhrases: ["reply to this review", "ask for a review"] },
      inputs: [textInput("The review", "Text and star rating", true), textInput("What actually happened", "Your side of the job", false)],
      workflow: steps([
        { title: "Read the review", instruction: "Identify the rating, the specific details mentioned and the emotion." },
        { title: "Draft the reply", instruction: `${toneRule(c)} Mention one specific detail from the review. For negative reviews: thank, acknowledge, state facts calmly without arguing, and offer to continue offline.` },
        { title: "Draft a review request when asked", instruction: "Write a short, polite request that links to the platform. Offer no rewards or discounts in exchange for a review.", checkpoint: false },
        { title: "Flag risks", instruction: "Flag anything that needs the owner's judgement before posting.", checkpoint: true },
      ]),
      decisionCriteria: [{ criterion: "Negative reviews", guidance: "Never argue or reveal private customer details publicly." }],
      outputFormat: { description: "Reply text plus flags.", sections: [{ heading: "Reply", guidance: "Under 80 words." }, { heading: "Flags", guidance: "Anything to check before posting." }] },
      qualityStandards: ["References a specific detail from the review", "Does not argue publicly", "Does not reveal private details", "No incentives for reviews"],
      edgeCases: [{ situation: "The review looks fake or unrelated", handling: "Suggest reporting to the platform and a minimal neutral reply." }, { situation: "Allegation of injury or damage", handling: "Do not reply publicly; escalate to the owner." }],
      safetyBoundaries: ["Drafts only; never posts", "No legal advice"],
      humanApproval: { required: true, reason: "Public replies carry the business name." },
      toolRequirements: [],
    }),
  },
  {
    id: "crew-job-brief", name: "Daily crew job brief", archetypes: ["local-business"], taskIds: ["crew-brief"],
    keywords: ["crew", "safety", "equipment", "schedule", "access", "gate"],
    audience: "internal", feasibility: 0.85, effort: "low",
    effortNote: "Low: paste the day's schedule and job notes.",
    howAiHelps: "Converts the day's schedule and job notes into a short, ordered brief per crew with special instructions and a checklist, so details do not get lost between office and crew.",
    risks: ["Depends on accurate schedule and notes; it will flag missing addresses or access details.", "Does not replace safety training or on-site judgement."],
    measures: ["Crew questions per day (your count)", "Missed special instructions per week", "Minutes to prepare briefs"],
    approval: { required: false, reason: "Internal; the owner still reviews before distributing." },
    build: (c) => ({
      name: "Daily crew job brief",
      description: "Turn the day's schedule and job notes into a clear brief for each crew. Use when the user wants to prepare tomorrow's job sheet or brief crews on special instructions.",
      useCase: "Give each crew a short, ordered brief with the instructions that usually get lost.",
      outputAudience: "internal",
      invocation: { whenToUse: ["The user pastes a schedule and job notes", "The user wants a morning brief or job sheet"], whenNotToUse: ["Safety procedures or compliance training content"], triggerPhrases: ["brief the crew", "job sheet for tomorrow"] },
      inputs: [textInput("Schedule", "Jobs, addresses and times", true), textInput("Job notes", "Special instructions, access, customer requests", true), textInput("Crew assignments", "Who works where", false)],
      workflow: steps([
        { title: "Order the jobs", instruction: "Order jobs by time and location. Flag clashes or tight travel." },
        { title: "Extract special instructions", instruction: `For each job list access details, hazards named in the notes, customer requests and materials needed. If something is missing write [MISSING] rather than assuming. ${KNOW(c, "")}`.trim() },
        { title: "Write the brief", instruction: `${toneRule(c)} Keep each job to 3 to 5 lines in the order the crew will work. ${c.d("channel") ? `Format for: ${c.d("channel")}.` : ""}` },
        { title: "Add a checklist", instruction: "End with a short end-of-day checklist (equipment returned, photos, customer sign-off if applicable)." },
      ]),
      decisionCriteria: [{ criterion: "Hazards", guidance: "Repeat any hazard mentioned in the notes at the top of that job." }],
      outputFormat: { description: "Per-crew job list and checklist.", sections: [{ heading: "Today's jobs", guidance: "Ordered, with special instructions." }, { heading: "Missing information", guidance: "Items to confirm before the crew leaves." }, { heading: "End-of-day checklist", guidance: "Short." }] },
      qualityStandards: ["Special instructions from the notes are never dropped", "Missing details are marked [MISSING]", "Jobs are in working order"],
      edgeCases: [{ situation: "Two jobs overlap", handling: "Flag the clash and ask the owner to resolve it." }, { situation: "Notes mention a safety hazard", handling: "Place it at the top of that job and do not downplay it." }],
      safetyBoundaries: ["Does not give safety or compliance advice", "Does not message the crew itself"],
      humanApproval: { required: false, reason: "Internal." },
      toolRequirements: [],
    }),
  },
  {
    id: "seasonal-campaign", name: "Seasonal offer planner", archetypes: ["local-business"], taskIds: ["seasonal"],
    keywords: ["offer", "season", "promotion", "discount", "margin", "customers"],
    audience: "external", feasibility: 0.7, effort: "medium",
    effortNote: "Medium: needs margin boundaries and a customer list you are allowed to contact.",
    howAiHelps: "Drafts a seasonal offer within the margin limits you set, plus short messages for past customers, ready for your review.",
    risks: ["Offers must respect your margins; the AI cannot see your costs unless you state them.", "Marketing messages are subject to local consent rules; the AI does not check compliance."],
    measures: ["Offers sent per season", "Bookings attributed to the offer (your records)", "Offer margin versus your limit"],
    approval: { required: true, reason: "Offers commit discounts and go to customers." },
    build: (c) => ({
      name: "Seasonal offer planner",
      description: "Plan a seasonal offer within stated margin limits and draft customer messages. Use when the user wants to create a promotion for a season or slow period.",
      useCase: "Create a profitable, specific seasonal offer and the messages to promote it.",
      outputAudience: "external",
      invocation: { whenToUse: ["The user wants a seasonal promotion", "The user has a slow period to fill"], whenNotToUse: ["Messages to people who have not agreed to be contacted"], triggerPhrases: ["spring offer", "plan a promotion", "fill the slow weeks"] },
      inputs: [textInput("Season or period", "When the offer runs", true), textInput("Margin limits", "The lowest margin or highest discount you accept", true), textInput("Services to promote", "What you want to sell", true), textInput("Audience", "Who you may contact", false)],
      workflow: steps([
        { title: "Confirm limits", instruction: "Restate margin limits and capacity. If limits are missing, ask before proposing a discount.", checkpoint: true },
        { title: "Design the offer", instruction: "Propose up to two offers with the maximum discount within limits, who it is for, and an end date." },
        { title: "Draft messages", instruction: `${toneRule(c)} Write a short message and a social post. Do not claim scarcity that is not real.` },
        { title: "List risks", instruction: "State assumptions, consent considerations the owner must check, and capacity limits." },
      ]),
      decisionCriteria: [{ criterion: "Margin", guidance: "Reject any offer below the stated margin." }],
      outputFormat: { description: "Offer options, messages, risks.", sections: [{ heading: "Offer options", guidance: "Up to two." }, { heading: "Messages", guidance: "Customer message and social post." }, { heading: "Assumptions and risks", guidance: "Short." }] },
      qualityStandards: ["Discounts never exceed the stated limit", "No false urgency or scarcity", "Clear end date", "States assumptions"],
      edgeCases: [{ situation: "No margin limit supplied", handling: "Ask for it; do not propose a discount." }, { situation: "No contact permission for an audience", handling: "Recommend only channels the owner confirms they may use." }],
      safetyBoundaries: ["Drafts only; never sends", "Does not check marketing law compliance"],
      humanApproval: { required: true, reason: "Offers commit discounts." },
      toolRequirements: [],
    }),
  },
  // ---- general
  {
    id: "meeting-followup", name: "Meeting follow-up and action items", archetypes: ["general", "agency", "local-business"], taskIds: ["meeting-followup"],
    keywords: ["meeting", "action", "decision"],
    audience: "internal", feasibility: 0.9, effort: "low",
    effortNote: "Low: paste notes or a transcript.",
    howAiHelps: "Turns messy notes into decisions, owners, deadlines and a follow-up draft.",
    risks: ["Owners and dates not in the notes are marked unknown rather than guessed."],
    measures: ["Minutes to send follow-ups", "Actions with an owner and date", "Follow-ups sent the same day"],
    approval: { required: true, reason: "Follow-ups go to other people." },
    build: (c) => ({
      name: "Meeting follow-up and action items",
      description: "Turn meeting notes into decisions, owned action items and a follow-up draft. Use when the user pastes notes or a transcript and wants a summary or follow-up message.",
      useCase: "Convert meeting notes into accountable next steps.",
      outputAudience: "external",
      invocation: { whenToUse: ["The user pastes meeting notes or a transcript"], whenNotToUse: ["Confidential HR matters"], triggerPhrases: ["follow up on this meeting", "action items from"] },
      inputs: [textInput("Notes or transcript", "Raw meeting content", true), textInput("Attendees", "Names and roles", false)],
      workflow: steps([
        { title: "Extract decisions", instruction: "List decisions made, quoting the note that supports each." },
        { title: "Extract actions", instruction: "List actions with owner and deadline. Use [UNKNOWN] where the notes do not say; never assign an owner by guessing." },
        { title: "Draft follow-up", instruction: `${toneRule(c)} ${lengthRule(c)} ${c.d("format") ? `Destination: ${c.d("format")}.` : ""}`, checkpoint: true },
      ]),
      decisionCriteria: [{ criterion: "Ownership", guidance: "An action without an owner is flagged, not assigned." }],
      outputFormat: { description: "Decisions, actions and a draft message.", sections: [{ heading: "Decisions", guidance: "Short list." }, { heading: "Action items", guidance: "Owner and date." }, { heading: "Draft follow-up", guidance: "Ready to edit." }] },
      qualityStandards: ["Every action has an owner or [UNKNOWN]", "Decisions are supported by the notes", "No invented dates"],
      edgeCases: [{ situation: "Notes are very short", handling: "Say what could not be determined." }, { situation: "Disagreement without decision", handling: "Record it as open, not decided." }],
      safetyBoundaries: ["Drafts only; never sends", "Does not infer sensitive information about attendees"],
      humanApproval: { required: true, reason: "Follow-ups go to others." },
      toolRequirements: [],
    }),
  },
  {
    id: "routine-email-replies", name: "Routine email replies", archetypes: ["general"], taskIds: ["inbox"],
    keywords: ["email", "reply", "inbox", "template"],
    audience: "external", feasibility: 0.9, effort: "low",
    effortNote: "Low: give three past replies you like.",
    howAiHelps: "Drafts replies to repeated question types in your voice and flags messages that need your own decision.",
    risks: ["Can answer only from facts you supply."],
    measures: ["Minutes per reply", "Replies needing a rewrite", "Inbox backlog size"],
    approval: { required: true, reason: "Emails go out under your name." },
    build: (c) => ({
      name: "Routine email replies",
      description: "Draft replies to routine emails in the user's voice. Use when the user pastes an email that needs a standard answer.",
      useCase: "Clear routine mail faster without losing the user's voice.",
      outputAudience: "external",
      invocation: { whenToUse: ["The user pastes an email to answer"], whenNotToUse: ["Messages involving legal, medical or HR decisions"], triggerPhrases: ["reply to this email", "draft an answer"] },
      inputs: [textInput("The email", "Message to answer", true), textInput("Facts and answer", "What you want to say", false)],
      workflow: steps([
        { title: "Identify the ask", instruction: "State what the sender wants in one line." },
        { title: "Check the facts", instruction: "Use only facts supplied. List any fact required but not supplied.", checkpoint: true },
        { title: "Draft", instruction: `${toneRule(c)} ${lengthRule(c)}` },
      ]),
      decisionCriteria: [{ criterion: "Needs a decision", guidance: "If the reply needs a decision only the user can make, flag it instead of deciding." }],
      outputFormat: { description: "Draft plus open items.", sections: [{ heading: "Draft reply", guidance: "Ready to edit." }, { heading: "Needs your input", guidance: "Missing facts or decisions." }] },
      qualityStandards: ["No unsupplied facts stated as true", toneRule(c), "Clear next step"],
      edgeCases: [{ situation: "Sender is upset", handling: "Acknowledge once and focus on the next step." }, { situation: "Message is out of scope for the user's role", handling: "Suggest forwarding to the right person." }],
      safetyBoundaries: ["Drafts only; never sends", "No legal or medical advice"],
      humanApproval: { required: true, reason: "Emails go out under the user's name." },
      toolRequirements: [],
    }),
  },
  {
    id: "research-brief", name: "Decision-ready research brief", archetypes: ["general"], taskIds: ["research-brief"],
    keywords: ["research", "source", "competitor", "decision"],
    audience: "internal", feasibility: 0.65, effort: "medium",
    effortNote: "Medium: quality depends on the sources you supply or the platform's native search.",
    howAiHelps: "Structures research into a brief that starts from the decision, separates evidence from inference and lists what remains unverified.",
    risks: ["Without supplied sources, claims may be wrong; the capability requires source links and marks unverified items."],
    measures: ["Time to a decision-ready brief", "Claims later found wrong (your count)", "Share of claims with a source"],
    approval: { required: false, reason: "Internal; verify claims before acting." },
    build: (c) => ({
      name: "Decision-ready research brief",
      description: "Produce a research brief that starts from the decision to be made and separates evidence from inference. Use when the user needs to investigate a topic, market or competitor.",
      useCase: "Turn open-ended research into a brief someone can decide from.",
      outputAudience: "internal",
      invocation: { whenToUse: ["The user wants research on a topic or competitor"], whenNotToUse: ["Medical, legal or financial advice"], triggerPhrases: ["research this", "competitor brief"] },
      inputs: [textInput("Decision to inform", "What will be decided with this research", true), textInput("Sources", "Links or documents to use", false)],
      workflow: steps([
        { title: "Frame the decision", instruction: `Restate the decision and the three questions that matter most. ${c.d("decision") ? `Typical purpose: ${c.d("decision")}.` : ""}`, checkpoint: true },
        { title: "Collect evidence", instruction: "List findings each with a source. Mark any claim without a source as Unverified." },
        { title: "Separate inference", instruction: "Label conclusions as Inference and say what evidence would change them." },
        { title: "Recommend", instruction: `${toneRule(c)} Give a recommendation with confidence level and the next verification step.` },
      ]),
      decisionCriteria: [{ criterion: "Credibility", guidance: "Prefer primary sources over commentary." }],
      outputFormat: { description: "Decision, findings, inference, recommendation.", sections: [{ heading: "Decision and questions", guidance: "Short." }, { heading: "Findings with sources", guidance: "Each with a source or Unverified." }, { heading: "Inference", guidance: "Labelled." }, { heading: "Recommendation", guidance: "With confidence." }] },
      qualityStandards: ["Every finding has a source or is marked Unverified", "Inference is labelled", "States confidence"],
      edgeCases: [{ situation: "No sources available", handling: "Say so; give a verification plan rather than facts." }, { situation: "Sources conflict", handling: "Present both and prefer the primary source." }],
      safetyBoundaries: ["Does not present unverified claims as fact", "No professional advice"],
      humanApproval: { required: false, reason: "Internal." },
      toolRequirements: [{ name: "Web search", kind: "platform-native", required: false, note: "Only if your AI plan includes it." }],
    }),
  },
];

/** Fallback for responsibilities not in the catalogue: built from what the user told us. */
export const CUSTOM_PATTERN: Pattern = {
  id: "custom-task", name: "Custom responsibility", archetypes: ["agency", "local-business", "general"], taskIds: [],
  keywords: [], audience: "internal", feasibility: 0.6, effort: "medium",
  effortNote: "Medium: built from your own description, so the more detail you gave the better it works.",
  howAiHelps: "Builds a repeatable process from your own description of the inputs, the result you want and what goes wrong today.",
  risks: ["Built only from your description; no domain template exists for this task yet.", "No predefined evaluation scenario exists, so quality is not yet measured."],
  measures: ["Time spent on the task", "Edits you make to the output", "Whether the stated pain points recur"],
  approval: { required: true, reason: "Custom tasks have no validated safety template; review outputs before relying on them." },
  build: (c) => {
    const t = c.task!;
    const pains = t.painPoints.length ? t.painPoints : ["Output that does not match your expectations"];
    const name = t.title.length > 90 ? t.title.slice(0, 90) : t.title;
    return {
      name,
      description: `Help with "${t.title}" using the user's own described inputs, desired result and known problems. Use when the user asks for help with ${t.title.toLowerCase()}.`,
      useCase: t.description || `Support the recurring responsibility: ${t.title}.`,
      outputAudience: "internal",
      invocation: { whenToUse: [`The user asks for help with ${t.title.toLowerCase()}`], whenNotToUse: ["Decisions that require professional advice"], triggerPhrases: [t.title.toLowerCase()] },
      inputs: [textInput("Starting material", t.inputs || "What you normally start from", true), textInput("Extra context", "Anything unusual about this instance", false)],
      workflow: steps([
        { title: "Gather inputs", instruction: `Ask for or confirm the starting material: ${t.inputs || "what the user normally starts from"}. Ask at most three clarifying questions.`, checkpoint: true },
        { title: "Define a good result", instruction: `A good result looks like: ${t.deliverable || "as described by the user; ask if unclear"}.` },
        { title: "Produce a first version", instruction: `${toneRule(c)} ${lengthRule(c)}` },
        ...pains.slice(0, 3).map((p) => ({ title: "Guard against a known problem", instruction: `The user struggles with: "${p}". Check the draft for this explicitly and say how it was addressed.` })),
        { title: "Self-check", instruction: "List assumptions made and anything the user must verify." },
      ]),
      decisionCriteria: [],
      outputFormat: { description: "A draft and a short list of assumptions.", sections: [{ heading: "Draft", guidance: t.deliverable || "The requested output." }, { heading: "Assumptions and checks", guidance: "What to verify." }] },
      qualityStandards: ["Matches the described good result", "Lists assumptions", toneRule(c)],
      edgeCases: [{ situation: "Inputs are missing", handling: "Ask rather than invent." }, { situation: "The request is outside the described task", handling: "Say so and ask how to proceed." }],
      safetyBoundaries: ["Drafts only; takes no external action", "Does not give professional advice"],
      humanApproval: { required: true, reason: "No validated template exists for this custom task." },
      toolRequirements: [],
    };
  },
};

export const ALL_PATTERNS = [...PATTERNS, CUSTOM_PATTERN];
export const patternById = (id: string) => ALL_PATTERNS.find((p) => p.id === id);
export const patternForTask = (task: Task): Pattern => (task.libraryId && PATTERNS.find((p) => p.taskIds.includes(task.libraryId!))) || CUSTOM_PATTERN;
export const catalogTask = (id: string | null) => CATALOG.find((t) => t.id === id) ?? null;

export const statementsFor = (profile: Profile, section: Statement["section"]) => profile.statements.filter((s) => s.section === section && s.status === "active");

/** Short synthetic worked examples, attached to generated capabilities (clearly marked synthetic). */
export const EXAMPLES: Record<string, { title: string; input: string; output: string; synthetic: true }> = {
  "scope-review": { title: "Extra page request (synthetic)", synthetic: true, input: "Scope: up to 5 pages. Client asks for a 6th page and a blog setup.", output: "Classification: Out of scope. Clause: 'up to 5 pages'. Recommendation: raise a change order for both items. Draft reply: marked DRAFT, offers a quote for the add-ons." },
  "client-communication": { title: "Delay notice (synthetic)", synthetic: true, input: "Launch slips 3 days because assets arrived late. Authorised new date: the 17th.", output: "Draft: 'Quick update: launch moves to the 17th. The product images landed after our build window, so we reflowed the schedule. Next step: confirm the final banner by Friday.' Before you send: confirm the date." },
  "deliverable-quality-check": { title: "Copy against brief (synthetic)", synthetic: true, input: "Brief: headline under 8 words. Draft headline has 11 words.", output: "Requirement 1: Not met. Evidence: headline has 11 words. Recommendation: fix first." },
  "weekly-ops-report": { title: "Blocked project (synthetic)", synthetic: true, input: "Project B waiting on client files, no owner named.", output: "Projects: B is Blocked (waiting on client files). Owner for chasing: [UNKNOWN]. Decisions needed: assign an owner by Monday." },
  "job-quote-estimate": { title: "Small clearance (synthetic)", synthetic: true, input: "Customer wants a small bed weeded and mulched. Rate card supplied.", output: "Questions: access to the bed? Estimate: labour at the stated hourly rate x 2 people, materials at cost plus the stated markup, minimum charge applied if lower. Assumptions: clear access. Draft message below for your review." },
  "customer-messaging": { title: "Rain reschedule (synthetic)", synthetic: true, input: "Rain cancelled Tuesday. Policy: reschedule within 5 working days, deposit carries over.", output: "Reply: 'Sorry about the change. We will rebook you within 5 working days at no charge and your deposit carries over.' Short version under 40 words included." },
  "review-response": { title: "Late arrival review (synthetic)", synthetic: true, input: "2-star review: great work, crew was late.", output: "'Thank you for the feedback on the work. You are right that we arrived later than planned and should have called. Please contact us so we can make it right.'" },
  "crew-job-brief": { title: "Hazard and missing detail (synthetic)", synthetic: true, input: "Job note: large dog in yard. Gate code not given.", output: "Job 1 (08:00): HAZARD: large dog in yard. Gate code: [MISSING]. Confirm before the crew leaves." },
  "seasonal-campaign": { title: "No limits given (synthetic)", synthetic: true, input: "Owner asks for a spring offer; no margin limit.", output: "Before I propose a discount: what is the lowest margin or highest discount you will accept?" },
  "meeting-followup": { title: "Unowned action (synthetic)", synthetic: true, input: "Someone should update the pricing page; nobody volunteered.", output: "Action: update pricing page. Owner: [UNKNOWN]. Deadline: [UNKNOWN]." },
  "routine-email-replies": { title: "Opening hours question (synthetic)", synthetic: true, input: "Customer asks if you are open Monday.", output: "Draft reply using only supplied hours. Needs your input: Monday hours were not provided." },
  "research-brief": { title: "Competitor pricing (synthetic)", synthetic: true, input: "Decide whether to match a competitor's price.", output: "Findings: each with a source or marked Unverified. Inference: labelled. Recommendation: with confidence level." },
};
