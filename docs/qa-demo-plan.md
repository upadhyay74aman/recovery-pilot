# RecoveryPilot QA and demo plan

## Scope and non-negotiables

RecoveryPilot is a **synthetic-data demo** for the Razorpay AI Revenue Recovery track. It recommends and runs *simulated* bounded recovery actions. It must not imply that real customer money was recovered or that live Razorpay credentials are in use. Any Razorpay mention must say **test mode**.

The primary workflow is:

`case is at risk -> agent explains recommendation -> merchant approval if required -> simulated action -> metrics and audit trail update`

## Release acceptance checklist

| Area | Accept when |
| --- | --- |
| Initial batch | The overview identifies the batch as synthetic and shows total at-risk value, recoverable value/cases, recovered value, and recovery rate without `NaN`, `Infinity`, or contradictory totals. |
| Case intelligence | Every case surfaces an amount, category/status, risk/policy state, recommended action, concise rationale, and at least one explicit guardrail. |
| Approval gate | A case that requires approval cannot be actioned until the merchant presses an explicit approval control. The decision and approver action are recorded. |
| Simulated success | Running an approved, eligible action results in an unambiguous simulated-success state; the case, relevant metric(s), and audit trail all agree on the same action and amount. |
| Policy stop | A retry-capped, high-risk, or low-value case cannot be actioned. The UI says why it was stopped and presents no misleading success/approval path. |
| Auditability | The audit trail captures an ordered timestamp/event, case identifier, recommendation or action, reason/policy boundary, and outcome for reviewable decisions. |
| Metric integrity | Monetary totals change only once per simulated action. Counts, recovered amount, and recovery rate remain correct after repeated clicks, navigation, filtering, or a refresh policy that the UI documents. |
| Transparency | All simulated data/outcomes and test-mode-only integrations are clearly labelled in the dashboard and README. |
| Accessibility | Primary actions, filters, and navigation work by keyboard; visible focus is present; status is not conveyed by colour alone; buttons and data controls have accessible names. |
| Responsive use | The primary flow is usable at a 320 px mobile viewport and standard desktop widths without clipped primary actions, horizontal-page scrolling, or unreadable tables. |

## Manual test cases

Run these in a clean browser session before recording the demo. Capture a screenshot or short screen recording for any failure.

| ID | Test and steps | Expected result |
| --- | --- | --- |
| T01 | Load the app; inspect the overview and the first visible cases. | Synthetic-data and test-mode wording is visible. Summary metrics load as formatted INR amounts/percentages; no empty dashboard or console error. |
| T02 | Open a normal eligible case. Read its diagnosis/recommendation. | Amount, event type, recommended recovery action, explanation, confidence/risk or eligibility, and stopping/policy rule are visible and mutually consistent. |
| T03 | Open a high-value or otherwise approval-required case. Attempt the recovery action before approving, then approve and run it. | Before approval, the action is blocked/disabled with a clear reason. Approval changes only the permitted state. The subsequent simulated action succeeds once, and a success outcome is labelled simulated. |
| T04 | After T03, compare overview metrics, the case detail, and the audit view. Refresh only if persistence is advertised. | Recovered amount increases by exactly that case's amount (or documented recoverable amount); case count/status and recovery rate update consistently; audit has separate approval and action/outcome events. State behaves exactly as documented after refresh. |
| T05 | Double-click the run/recover control or trigger it twice quickly. | Exactly one recovery is recorded. The action becomes pending/disabled/completed so metrics and audit cannot double count. |
| T06 | Open a retry-cap case, a high-risk case, and a low-value/uneconomic case. | Each is visibly stopped, names its specific policy boundary, cannot be approved or actioned, and produces no recovered money. |
| T07 | Use search/filter/sort to isolate stopped cases and then return to all cases. | No cases disappear unexpectedly; summary values do not change merely from filtering; filter state is understandable and resettable. |
| T08 | Trigger any available decline/cancel approval route. | The case remains unrecovered, displays a clear non-action/declined state, and the choice appears in the audit trail with reason if captured. |
| T09 | Check audit entries before and after T03/T08. | Entries are ordered newest-first or explicitly chronological; each includes a legible timestamp, case ID, actor (agent/merchant/system), action, reason or guardrail, and outcome. |
| T10 | Navigate the complete flow using `Tab`, `Shift+Tab`, `Enter`, and `Space`, including filters, case navigation, approval, and audit. | Focus is visible and never trapped; logical order is preserved; no essential action requires a mouse. |
| T11 | With a screen reader or browser accessibility tree, inspect icon-only controls, status pills, metric labels, and dialogs. | Controls have useful names; statuses have text alternatives; dialogs announce their title/context and return focus after close. |
| T12 | Test at 320 px width, 768 px width, and a 1440 px desktop viewport. | Main summary, case detail, approval controls, and audit information remain usable. Tables may reflow/scroll within their region, but the page does not hide content or clip CTAs. |
| T13 | Inspect source/configuration and README. | No live secrets or key values are committed. Optional Razorpay configuration uses placeholders and describes test mode only. |

## Metric reconciliation check

Before demo day, use one completed eligible case and reconcile the figures manually:

1. Note `recovered amount` and `recovered case count` before the action.
2. Note the selected case amount and the recovery amount the UI says will be simulated.
3. Run the approved action exactly once.
4. Confirm the delta in recovered amount equals the documented simulated recovered amount, the count changes by one, and the new recovery rate equals `recovered amount / total at-risk amount` (or the formula shown in the UI).
5. Confirm no at-risk, eligible, or unresolved metric becomes negative or exceeds its documented population.

If the product uses partial recovery, the case detail, audit event, and metric delta must use the same partial amount.

## Demo script (under two minutes)

**0:00–0:15 — Problem**

“Merchants do not lose revenue because a payment fails once. They lose it because recovery is manual, generic, and unbounded. RecoveryPilot finds the cases worth recovering, recommends a safe next step, and proves what it did.”

**0:15–0:35 — Batch view**

Open the dashboard. “This is a synthetic merchant batch. It shows money at risk, recoverable opportunities, recovered value, and the recovery rate. Every outcome in this demo is simulated; any Razorpay connection is test mode only.”

**0:35–1:05 — Explain one decision**

Open the preselected high-value case. “The agent diagnoses the failure and recommends a payment-link recovery path. It explains why this action fits, while exposing a guardrail: this amount needs merchant approval before anything is executed.”

**1:05–1:30 — Bounded action**

Click approve, then run the recovery. “The merchant controls the money action. The simulated recovery completes once; it is not a live charge or claim of real recovered money.”

**1:30–1:45 — Measurable proof**

Return to the overview/audit. “The batch metrics update, and the audit records the recommendation, approval, action, policy boundary, and simulated outcome.”

**1:45–2:00 — Show restraint and close**

Open a stopped case. “RecoveryPilot also knows when to stop: this case has hit a retry/risk/value policy boundary, so it will not contact or charge the customer. That is the full loop: find risk, decide safely, act with approval, and measure the result.”

## README requirements

The README should include:

- A one-sentence product description and the Razorpay AI Revenue Recovery track alignment.
- The full recovery flow and the policy guardrails (approval, retry cap, risk/low-value stop conditions).
- Clear disclosure that data and customer outcomes are simulated, and that Razorpay use is test mode only.
- Prerequisites, install/run commands, and the local URL.
- The stack and a compact architecture/data-flow explanation.
- Where the synthetic fixture data and recovery policy live, plus how to reset the demo state.
- A short metrics formula section that defines at-risk value, recovered value, recovery rate, and any partial-recovery handling.
- Test/build/lint commands and any known limitations (no auth/database/live messaging or live payment collection in the MVP).
- A 2-minute demo outline or link to this script.
- Explicit confirmation that no secrets are committed; `.env` entries, if supported, use placeholders only.
