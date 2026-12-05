# Product thesis

Status date: 2026-12-05. Every number here is traced in SOURCES.md. Where a figure came from a search summary rather than the primary page, SOURCES.md says so. Treat this document as a set of hypotheses with evidence attached, not as validated market research.

## One sentence

Aptly interviews a professional, finds where AI would save them the most time, builds structured capabilities from their real job (skills, approved context, MCP-served workflows), deploys them into the AI they already use, and measures and improves them.

## The problem, with the evidence we could find

| Claim | Evidence | Strength |
|---|---|---|
| Small-business AI use is wide and shallow | Goldman Sachs 10,000 Small Businesses (Mar 2026): 76% use AI, 14% say it is fully integrated into core operations, 73% say more training would help. Bluehost: 87% use at least one tool, section titled "Wide Use: Thin Mastery". | Moderate. Both reached through search summaries. Definitions of "uses AI" differ, so the percentages are not comparable across sources. |
| "What do I use it for?" is the bottleneck, more than "how do I prompt it?" | Survey of 5,000 knowledge workers (reported 2026) found workers do not know what to use AI for. Docebo 2026: 85% say they cannot apply AI training to their daily jobs. | Moderate to weak. Vendor and research-firm surveys with varying method. We found no direct user quotes from non-technical professionals. |
| Generic AI does not adapt to the user's workflow | MIT NANDA 2025: 95% of enterprise GenAI pilots stall, attributed to a "learning gap". | Weak for individuals. Enterprise pilots, small sample, unclear definition. |
| Skills are easy to write but unreliable to trigger and hard to test | GitHub issue 30387 and several developer blogs report skills not auto-triggering; one blog's "about 50%" is unverified. | Weak to moderate. Developer-skewed (Claude Code), not ordinary professionals. |
| Native memory is unreliable | OpenAI community threads (2026) on lost or reverted memory. | Anecdotal. |

What we did not find: any survey of professionals saying "I feel I underuse my AI", and any evidence that agency owners will pay for personalisation.

## The competitive finding that shaped everything

Generic "set up AI for your business" is being given away by the model vendors.

- Anthropic launched Claude for Small Business on 2026-05-13: a Cowork plugin with 15 skills and 15 agentic workflows, connectors, a free "AI Fluency for Small Business" course and free workshops. Anthropic's own page says small-business usage "often stops at the chat window". We fetched this page directly.
- OpenAI announced a ChatGPT small business program on 2026-07-21 (search summary only).
- All three vendors have user-initiated skill creation: "Create with Claude", the skill-creator skill and "Record a skill" at Anthropic; "Build me a skill" in ChatGPT; Gems at Google. We found no vendor that proactively discovers a user's opportunities from their role and generates personalised capabilities. That is absence of evidence from searches on 2026-12-05, not confirmed absence.

Consequences we designed to:

1. **Do not lead with generation.** Producing a SKILL.md is a commodity. The product is the interview and ranking that decide what to build, the evidence that it works, and the upkeep.
2. **Do not headline portability, versioning or team consistency.** Claude and ChatGPT ship org skill sharing, admin controls and open-standard skills. They are table stakes. We still ship versioning and export because users expect them.
3. **Sell what a generic pack cannot:** capabilities built from this person's actual responsibilities and facts, tested against a fair baseline, kept current.
4. **Platform risk is high and fast.** Anthropic or OpenAI could add a guided "find my use cases" flow cheaply. The only durable asset is role-specific discovery playbooks plus evaluation sets, built from real customers. That asset does not exist yet.

## Segments investigated

Four segments were researched. Details and numbers are in SOURCES.md and the research notes.

| Segment | Fit | Why |
|---|---|---|
| **Small agency owners (1 to 20 people)** | **Chosen first** | Repeatable, documentable client workflows (proposals, scope, status updates, QA, reporting). Owner is buyer and user, so no procurement. Strongest recurring-value case: new clients, new brand voices and model changes force refreshes. Concentrated, nameable communities. Published productised AI-setup offers cluster at $750 to $2,500 for small firms. Highest DIY risk, since agency owners are the most AI-savvy. |
| Independent consultants and freelancers | Close second, as a self-serve tail | 74 to 76% use AI per MBO Partners and Fiverr (secondary). Shortest sales cycle, lowest price tolerance, highest competition from free vendor content. |
| Small local-service businesses (trades, interior design) | Not first | Vendor platforms embed their own AI. Many are not paying Claude or ChatGPT users, which breaks the premise of configuring the AI you already use. Slower, hands-on sales. |
| Small e-commerce operators | Not recommended | Platform AI built into Shopify and similar tools, price-sensitive, weak evidence of willingness to pay for services. |

**Evidence strength for the choice: weak to moderate.** Strong: AI use is high and depth is low across small business, and the vendors themselves are validating the need. Weak: nothing shows agency owners will pay for personalisation. Agency-specific surveys are small, vendor-reported and skew to larger agencies.

## Professions in the prototype

| Profession | Why it is here |
|---|---|
| Agency owner ("Harbor & Pine Studio", fictional) | The chosen first segment. Primary demo. |
| Local landscaping business owner ("Greenline Garden Co.", fictional) | Deliberately different: field work, customer-facing quotes, safety. It exists to prove the engine is not agency-shaped. It is not our recommended market (see the table above). |
| Blank profile | Any other professional, using the same engine. Unknown roles get a generic catalogue plus custom responsibilities described in their own words. |

## The defensible core

| Element | Verdict | Where it lives |
|---|---|---|
| Discovery by interview and ranked opportunity map | Strongest differentiator. Real unmet need, weak native coverage. Risk: vendors can copy it. | `interview.ts`, `opportunities.ts` |
| Independent evaluation against a fair baseline | Strong in principle, unproven willingness to pay. Nobody found selling it to non-technical users. | `evaluation.ts`, report card |
| Maintenance (staleness, feedback to new version) | Moderate to strong. Natural subscription shape. Needs measurable regressions to justify a fee. | `profile.ts` staleness, `feedback.ts` |
| Capability generation | Weak as a standalone claim. Commodity. | `generator.ts` |

## What we do and do not claim

We claim: the engine runs end to end, outputs are validated and inspectable, MCP works at the protocol level with the official client, and every score says where it came from.

We do not claim: that Aptly capabilities outperform a strong native setup (not measured with a live model), that anyone will pay, that it works in a real Claude account (not tested), or any market size.

## Hypotheses to test, and what would kill them

| Hypothesis | Test | Kill criterion |
|---|---|---|
| H1. Agency owners will pay for personalised capabilities despite free vendor tooling | 10 conversations per segment, pre-sell at two prices | Fewer than 3 of 10 agency owners prepay at the lower price |
| H2. A visible before/after report card moves buyers | Show the report card in the demo, ask what they would pay with and without | Buyers ignore it or distrust automatic scores |
| H3. Capabilities beat a strong native baseline (condition B) on real tasks | Live comparison with a real key and real tasks | C does not beat B by a margin a user would notice |
| H4. Setup plus maintenance retains | 30, 60 and 90 day retention of the monthly tier | Most customers stop after setup |
| H5. A shared assessment card drives referrals | Funnel metrics on real users | Referred assessments rarely complete the interview |
| H6. Interview takes about ten minutes | Timer is measured per workspace | Median above 15 minutes |

## Biggest risks

1. Vendors ship a guided discovery flow and the wedge disappears.
2. Willingness to pay is unproven. Free vendor content competes directly.
3. Template-mode capabilities are only as good as the patterns. A live model path exists but is untested against the real API.
4. Trust: users are asked to describe their work to a third party. Privacy controls help but do not replace a track record.
5. Human review does not scale. The "expert reviewed" label is an operator action, not automation.
