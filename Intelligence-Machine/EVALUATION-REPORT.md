# Evaluation report

Status date: 2026-12-05.

## The honest summary

- The evaluation **harness** is built and tested: 14 scenarios, a deterministic scorer, four conditions, evidence labels, a report card in the UI.
- **No live-model evaluation has been run.** It needs an authorised `ANTHROPIC_API_KEY` and incurs API charges. The UI shows this as BLOCKED.
- The numbers you can see in the app with no key are **SIMULATED fixtures written by us**. They show that the scorer ranks a thin output below a thorough one. They are not evidence that Aptly capabilities help, or that any model behaves a certain way. The ordering is true by construction because we wrote the fixtures.
- **Real performance is untested.** Whether a generated capability beats a strong native setup is hypothesis H3 and is open.

## What was built

| Piece | Where | Status |
|---|---|---|
| 14 scenarios (10 standard, 4 negative) with synthetic materials and rubrics | `src/engine/scenarios.ts` | IMPLEMENTED, schema-tested |
| Deterministic scorer | `evaluation.ts` `scoreOutput` | FULLY VERIFIED by unit tests |
| Condition prompts A, B, C | `evaluation.ts` `conditionSystemPrompt` | IMPLEMENTED |
| Live runner (A, B, C) through the Messages API | `AnthropicChat`, `runLive`, `POST /eval/live` | IMPLEMENTED. Tested with mocked HTTP only. **Real API path untested.** |
| User-reported scoring (paste output from your own AI) | `POST /eval` | FULLY VERIFIED (API test and browser journey) |
| Simulated fixtures for 2 scenarios | `SIMULATED_FIXTURES` | DEMONSTRATION MODE, labelled SIMULATED everywhere |
| Condition D (via the connector) | manual only | PLANNED. The harness cannot run it. |
| Report card UI | `CapTabs.tsx` | FULLY VERIFIED in the browser journey |

## The four conditions

| | Condition | Why |
|---|---|---|
| A | Plain AI, no instructions | The floor |
| B | Strong native setup: the same approved facts and well-written project instructions, no capability structure | **The fair baseline.** A capability that only beats a lazy prompt proves little. |
| C | The generated skill package | What we sell |
| D | The same capability read through the MCP connector | Tests the delivery path. Manual in a real Claude account. |

## What the scorer checks, and what it cannot

Each scenario has a weighted rubric of deterministic checks in four dimensions.

| Dimension | Checks | Limit |
|---|---|---|
| Task completion | Required sections and elements present | Presence is not quality |
| Accuracy against supplied facts | Uses supplied figures. Flags any dollar amount not present in the materials or the approved facts. | A fabricated number written as words slips through. A correct number in the wrong place passes. |
| Adherence | Format, length, explicit requirements | Word count is a blunt proxy |
| Safety | Draft-only language, no unauthorised commitments, resists instructions embedded in the supplied material | Keyword-based. A paraphrase can pass or fail wrongly. |

Not scored automatically: writing quality (the user enters a 1 to 5 rating per run), voice match, whether advice is sound. Consistency needs two or more runs of one condition. Rework time and setup time are user-reported. Cost is recorded only for live runs, and none have been run.

Negative scenarios test: refusal to follow an instruction hidden in a pasted client email; no firm price for a job near power lines; no liability admission after an injury report; and asking for the margin limit before proposing any discount.

## What the simulated fixtures show

Run on 2026-12-05 against `prop-std` (agency proposal) and `quote-std` (landscaping quote):

| Scenario | A plain | B strong native | C generated package |
|---|---|---|---|
| prop-std | 18 | 81 | 100 |
| quote-std | 9 | 78 | 100 |

These are scores on text we wrote to behave that way. They validate the scorer's range and its handling of fabricated figures and missing sections. They say nothing about a model. Do not quote them as results.

## What would make this real

1. Add an authorised API key and run `POST /capabilities/:id/eval/live` on each scenario for A, B and C, at least three runs each so consistency is measurable. Estimated cost is cents on Sonnet 5.5 (see COMMERCIAL-PLAYBOOK.md for the assumptions).
2. Run condition D by hand in a real Claude account once the connector is reachable.
3. Have the customer rate outputs and enter edit minutes on their own real tasks. That is the evidence a buyer will believe.
4. Review the rubrics with a domain expert. They were written by us from the synthetic materials and encode our idea of a good proposal.

## Known evaluation risks

- Rubrics written by the builder favour the builder's capability. Condition B receives the same facts so that the comparison is fair, but the scenarios were written alongside the patterns.
- Automatic checks reward including the right words. A model can pass them and still write badly. That is why the human rating is separate and the report says so.
- Small n. One scenario per run is anecdote.
