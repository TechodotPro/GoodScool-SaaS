# Commercial playbook

Status date: 2026-12-05. **Everything here is a hypothesis to test.** No prospect has been contacted. No price has been validated. Nothing in this document should be sent anywhere without the founder's approval.

## 1. Pricing hypotheses

### What the prototype implements (simulated billing)

| Plan | Price | Includes | Status |
|---|---|---|---|
| Assessment | $0 | Interview, profile, full opportunity map, 1 capability, skill download, report-card scoring | Implemented |
| Implementation | $299 one-time | 3 capabilities, plugin bundle, live connector token, feedback-to-version for 30 days, human review of each capability (an operator action) | Implemented as plan gates. **Price is a hypothesis.** |
| Continuous | $19/month | 25 capabilities, staleness alerts, unlimited versioning, re-evaluation | Implemented as plan gates. **Price is a hypothesis.** |

Checkout is simulated and says so. No payment data is collected.

### What the research suggests the market bears

| Anchor | Number | Source tag |
|---|---|---|
| Self-serve AI subscriptions | about $20 per month | Claude pricing page read directly. Others secondary. |
| Productised AI setup for a small firm | $500 to $3,500 setup | Asking prices from vendor pages, secondary |
| Implementation retainers for small firms | $100 to $500 per month (some UK GBP 400 to 1,000) | Asking prices, secondary |
| Human-led setup for individuals | $1,250 to $5,500 | Provider listings, secondary |
| Context-portability tools | about $99 per year | Secondary |

Reading: there is a wide gap between a $29 downloadable file and white-glove coaching at $1,250 to $5,500. A productised middle exists on paper. Whether anyone pays for it is untested.

A $19 monthly add-on sits at roughly the price of the underlying AI subscription. It is hard to justify unless framed as an outcome (hours saved, voice kept, always current). That framing needs evidence we do not have.

### Margin arithmetic (assumptions labelled)

| Line | Value | Basis |
|---|---|---|
| Model cost per capability, Sonnet 5.5 | about $0.16 | Assumes 30,000 input and 10,000 output tokens (assumption, not measured) at $2 and $10 per million tokens (pricing page, read directly) |
| Three capabilities with a 10x multiplier for retries, mapping and upkeep | about $4.80 | Same assumptions |
| Same on Fable 5.2 | about $19.20 | $8 and $40 per million |
| Payment fees | assume about 3% | **Assumption. Not researched.** |
| Founder review time per customer | assume 2.5 hours at $75 per hour = $187 | **Assumption.** |

| Offer | Revenue | Model | Fees | Review time | Contribution | Margin |
|---|---|---|---|---|---|---|
| $299 with human review | $299 | $5 | $9 | $187 | $98 | about 33% |
| $299 with no human review | $299 | $5 | $9 | $0 | $285 | about 95% |
| $750 with human review | $750 | $5 | $23 | $187 | $535 | about 71% |

The point: **model cost is irrelevant to the margin. Human time decides it.** At $299, human review of every capability does not pay. Either price above it or make review a paid add-on. Acquisition cost and support are not included and will matter more.

## 2. First paid offer (hypothesis, not yet offered)

**Agency Capability Pack, founding-customer price $750** (planned list price $1,500, to be tested).

- A 45 minute call replaces the self-serve interview. The founder runs the same interview in the product while the customer talks.
- Three capabilities from the customer's top-ranked opportunities, each human-reviewed and labelled "expert reviewed" only after the founder has read it.
- A report card on the customer's own real examples, using their own AI. Every score labelled.
- Skill uploads or the live connector, whichever the customer's plan allows, set up on the call.
- 30 days of changes through the feedback loop.
- Optional $49 per month maintenance, billed only if the customer asks after 30 days.

Why this first: it tests H1 (will they pay) and H2 (does the report card matter) with 10 customers, before any more product is built. It reuses the working product. It avoids the unbuilt parts (public hosting, OAuth, real billing) because the founder can deliver by file upload.

Pre-conditions before selling: live-model generation tested with an authorised key, and the founder having read every capability delivered.

## 3. Five-minute demo script

Use the Harbor & Pine Studio demo workspace. All data is fictional.

1. **Landing (30s).** "Your AI is smart, it just doesn't know your job." Type "creative agency owner" in the role box. Point at the preview: these are typical responsibilities, nothing is saved.
2. **Profile (60s).** Open Profile. Show a stated item, an assumed item and an inferred item with its evidence. "Only what you confirm can ever reach your AI." Confirm one, dismiss one.
3. **Opportunity map (60s).** Open the top opportunity. Show the rank reasoning and the assumptions box. "The hours are your own numbers multiplied out. We don't claim a saving."
4. **Capability (60s).** Open Client proposal preparation. Show the workflow, the quality standards, the safety boundaries, the validation panel. Say plainly: this is demonstration mode, assembled from a template with the agency's facts, not written by a model.
5. **Report card (60s).** Show the empty state first: NOT EVALUATED. Load the illustrative examples. Say: these are simulated, they show how scoring works, they are not evidence. Show where the customer pastes their own output.
6. **Connect (30s).** Show the four milestones and the two BLOCKED rows. Say: we haven't connected this to a live Claude account yet.

Do not say: "it saves X hours", "it works in Claude", "it beats ChatGPT", "AI-generated" for template output.

## 4. Outreach message (draft, not sent)

> Subject: Quick question about how you use AI at {agency name}
>
> Hi {first name},
>
> I'm building something for agency owners who already use Claude or ChatGPT and feel it still doesn't know how their agency actually works: the pricing rules, the proposal structure, the way you write to clients.
>
> It's a short interview that maps where AI would save you the most time, then builds a few tested workflows from your own process. I'm not selling it yet. I'm talking to ten agency owners to find out whether it's useful.
>
> Would you give me 20 minutes? I'll show you what it produces for a fictional agency and I'd like to hear where it's wrong for yours.
>
> {sender}

Notes for whoever sends it: use real names only after approval, never send in bulk, and do not describe results we have not measured.

## 5. Customer discovery script (20 minutes)

Listen for what they do today, not what they would do.

1. "Walk me through the last proposal you wrote. Where did the time go?"
2. "Which AI do you use, and for what, this week?" Ask to see a recent chat.
3. "What do you re-explain to the AI every time?"
4. "Has an AI ever produced something you almost sent that was wrong? What happened?"
5. "Have you tried Claude's skills, projects or the small business pack? What happened?" This is the key competitive question.
6. "Who else on your team does this task? Do they get the same result?"
7. Show the demo workspace for five minutes. "What's wrong for your agency here?"
8. "If this existed and worked, what would you have paid for it last month? What would make you pay $750 once? $49 a month?"
9. "What would you need to see before you let it near client information?"
10. "Who else should I talk to?"

Record: did they have a recent concrete example (strong signal), did they name a price unprompted, did they ask to continue (a stronger signal than praise). Do not coach toward yes.

**Success threshold for the first round:** at least 3 of 10 agency owners say they would prepay at $750, and at least 5 have a concrete recent example. Fewer than that means rethinking the segment or the offer, not polishing the product.

## 6. One-page founding-customer offer (draft)

**Aptly founding-customer program for agencies**

You already use Claude or ChatGPT. It still writes like a stranger and forgets how your agency works. We fix that for three of your most repeated tasks.

**What you get**
- A 45 minute working session where we map where AI would save you the most time.
- Three capabilities built from your own process, pricing rules and voice. Each one reviewed by a person before you rely on it.
- A report card using your real examples, with every score labelled so you can see what is measured and what isn't.
- Setup in the AI you already use. We never ask for your AI password.
- 30 days of improvements, applied only when you approve them.

**What we ask**
- $750, once. (Founding price. Planned price $1,500.)
- Your honest feedback, including what's wrong or not worth it.
- Permission to learn from how the process went, without ever using your client information.

**What we promise**
- Your information is used only to build your capabilities. It is never used to train models and never shown to another customer. You can export or delete it at any time.
- You approve everything before it reaches your AI.
- If you don't see the value after 30 days, we refund you.

**What we can't promise yet**
- A specific number of hours saved. We'll measure it with you, not claim it.

Limited to ten agencies. Not yet offered. Requires founder approval and a payment method before use.

## 7. What can be sold now, honestly

Today, with no further build: a founder-led pilot (section 2) delivered by file upload, using demonstration mode plus the founder's review. A self-serve product is not ready: no public hosting, no real accounts, no real billing, live generation untested.
