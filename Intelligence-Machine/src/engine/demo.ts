/** Synthetic demonstration professions. All names, figures and facts are invented. They run through the real interview engine. */
import { applyAnswer, finalizeProfile, nextStep } from "./interview.js";
import { addStatement, blankProfile } from "./profile.js";
import type { Profile } from "./schemas.js";

export type DemoKey = "agency" | "landscaping";

export const DEMOS: Record<DemoKey, { label: string; tagline: string; answers: Record<string, unknown>; knowledge: string[] }> = {
  agency: {
    label: "Harbor & Pine Studio (agency owner)",
    tagline: "A 7-person digital agency: proposals, scope, client comms, reviews.",
    answers: {
      role: "Founder and creative director of a 7-person digital agency",
      business: "Harbor & Pine Studio builds Shopify stores and runs paid campaigns for direct-to-consumer food and lifestyle brands.",
      tasks: { selected: ["proposal", "scope", "client-comms", "deliverable-qa"], custom: [] },
      "task:proposal": { frequency: "weekly", hours: "3-5", pain: 4, painPoints: ["Pricing is inconsistent", "Takes too long to tailor"], details: { pricing: "Fixed-fee packages", sections: ["Scope", "Timeline", "Pricing", "Terms"] }, inputs: "Call notes and the prospect's brief", deliverable: "A short proposal with scope, exclusions, price and timeline" },
      "task:scope": { frequency: "per-project", hours: "1-2", pain: 4, painPoints: ["Scope creep goes unnoticed", "Awkward to push back"], details: { change: "Absorbed to keep the client happy" }, inputs: "The signed scope and the client's email", deliverable: "A clear in or out of scope call and a reply" },
      "task:client-comms": { frequency: "daily", hours: "lt1", pain: 3, painPoints: ["Tone is hard to get right", "Bad news is hard to deliver"], details: { situations: ["Delays", "Budget or scope disputes"] }, inputs: "", deliverable: "" },
      "task:deliverable-qa": { frequency: "weekly", hours: "1-2", pain: 3, painPoints: ["Brief details get missed", "No consistent checklist"], details: { standards: ["The original brief", "Brand guidelines"] }, inputs: "", deliverable: "" },
      tools: ["Google Workspace", "Notion", "Slack", "Figma", "QuickBooks"],
      ai: { platforms: ["Claude", "ChatGPT"] },
      aiPain: ["Generic output", "I re-explain my context every time"],
      constraints: ["Review everything before it reaches a client", "Client confidentiality", "Never discount in writing"],
      style: { tone: "Direct and concise", format: "Short bullet points", length: "brief" },
      consent: { accepted: true },
    },
    knowledge: [
      "Pricing: Launch Package is a $18,000 fixed fee; Growth Package is a $32,000 fixed fee; minimum project fee is $12,000.",
      "Payment terms: 50% deposit to start, balance on delivery, net-15.",
      "Proposals exclude copywriting and photography unless they are itemised.",
      "Standard scope: up to 5 pages and 3 revision rounds; anything beyond needs a change order.",
      "Client email voice: plain and specific; avoid jargon such as 'synergy'.",
    ],
  },
  landscaping: {
    label: "Greenline Garden Co. (local service business)",
    tagline: "A 4-person landscaping crew: quotes, customer messages, reviews, crew briefs.",
    answers: {
      role: "Owner of a local landscaping and garden maintenance company",
      business: "Greenline Garden Co. is a 4-person crew doing lawn care, hedge trimming, clearances and mulching for homeowners.",
      tasks: { selected: ["quote", "customer-msgs", "reviews", "crew-brief"], custom: [] },
      "task:quote": { frequency: "weekly", hours: "1-2", pain: 4, painPoints: ["Slow to respond to enquiries", "Under-pricing complex jobs"], details: { pricing: "Hourly rate plus materials" }, inputs: "The customer's message and photos", deliverable: "A clear written estimate with assumptions" },
      "task:customer-msgs": { frequency: "daily", hours: "lt1", pain: 3, painPoints: ["Replies pile up after work", "Weather and delay messages repeat daily"], details: { situations: ["Reschedules and delays", "Complaints"] }, inputs: "", deliverable: "" },
      "task:reviews": { frequency: "weekly", hours: "lt1", pain: 2, painPoints: ["Never get around to it", "Forget to ask after a job"], details: { platforms: ["Google"] }, inputs: "", deliverable: "" },
      "task:crew-brief": { frequency: "daily", hours: "lt1", pain: 3, painPoints: ["Written late the night before", "Special instructions are missed"], details: { channel: "Text message" }, inputs: "", deliverable: "" },
      tools: ["Google Business Profile", "WhatsApp", "Spreadsheets"],
      ai: { platforms: ["ChatGPT"] },
      aiPain: ["I do not know what to ask it"],
      constraints: ["Review messages before sending", "Never quote without a site visit for large jobs", "Stay calm and polite on complaints"],
      style: { tone: "Warm and personable", format: "Short paragraphs", length: "brief" },
      consent: { accepted: true },
    },
    knowledge: [
      "Rate card pricing: $65 per hour per crew member, 2-person crew minimum; materials at cost plus 15%; minimum charge $120; disposal $45 per load.",
      "Site visit required before a firm quote on jobs over $1,500.",
      "Rescheduling policy: rain delays are rescheduled within 5 working days at no charge; deposits are not refunded but carry over to the new date.",
      "Review replies go out within 3 days and never offer incentives.",
    ],
  },
};

export function buildDemoProfile(key: DemoKey, userId: string): Profile {
  const demo = DEMOS[key];
  let p = blankProfile(userId, demo.label, true);
  for (let guard = 0; guard < 40; guard++) {
    const step = nextStep(p.interview.answers, p.interview.skipped);
    if (!step) break;
    p = applyAnswer(p, step.id, demo.answers[step.id], !(step.id in demo.answers));
  }
  p = finalizeProfile(p);
  for (const k of demo.knowledge) addStatement(p, "knowledge", k);
  return p;
}
