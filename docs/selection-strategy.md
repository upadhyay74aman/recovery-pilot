# RecoveryPilot selection strategy

## The one-line bet

**RecoveryPilot is a governed revenue-recovery controller:** it turns a batch of
at-risk payments into explainable, policy-bounded actions, and reports only
verified recovery as money recovered.

This is deliberately not presented as a generic chatbot, a dashboard that only
finds problems, or an uncontrolled agent that messages customers. The job is to
make a merchant confident enough to let an agent help recover revenue without
losing control of money-moving decisions.

## What the track is asking for

The source event brief supplied to the team describes the **AI Revenue
Recovery** track as an agent that detects revenue at risk, chooses an
intervention, and executes a *bounded* recovery workflow across payment
failures, checkout abandonment, and overdue receivables. Its stated bar is
measured money recovered across a batch, compliant escalation, stopping rules,
and an audit trail. This is the primary scope document for this build.

Razorpay's public direction independently supports this framing: its Agentic
Platform describes active recovery that finds a failed transaction, identifies
the reason, and suggests a fix such as generating a payment link; it also calls
out autonomous guardrails. [Razorpay Agentic
Platform](https://razorpay.com/blog/razorpay-agentic-platform/)

**Inference:** the strongest submission will prove a full, safe decision loop,
not merely display an attractive AI interface.

## Differentiated narrative

### The merchant problem

Operations teams see failed payments, abandoned checkouts, and overdue invoices
as disconnected queues. Each item needs investigation, the next action is
uncertain, and a hasty retry or message can create customer harm, cost, or
compliance risk. Revenue leaks while people manually decide what is safe.

### RecoveryPilot's answer

RecoveryPilot runs this visible control loop:

```text
Observe batch → diagnose cause → rank recoverability → enforce policy
             → recommend a bounded action → obtain approval when needed
             → execute in test mode → verify outcome → update audit + metrics
```

Its important distinction is **truthful outcomes**:

- `at risk` is exposure, not recovered money;
- `recommended` is a decision, not an action;
- `test link created` is pending collection, not success;
- only a verified payment event may increase recovered money.

This aligns with the official Payment Links API: a link can be created with a
reference ID, expiry, notifications and reminders configured, but its response
can initially have `amount_paid: 0` and status `created`. [Create a Standard
Payment Link](https://razorpay.com/docs/api/payments/payment-links/create-standard/)

### Why this can stand out

1. **End-to-end but bounded.** A judge can see a batch decision, a human gate,
   an execution attempt, the outcome state, and the audit evidence in one run.
2. **Agentic without theatre.** The agent has explicit inputs, deterministic
   recovery policies, a limited action vocabulary, stop conditions, and a
   visible reason for every recommendation.
3. **Honest financial measurement.** The product never quietly converts a
   created link or an AI prediction into revenue recovered.
4. **Razorpay-native proof.** The optional test-mode adapter creates a Standard
   Payment Link server-side only; no secret is in the browser and customer
   notifications/reminders are disabled for the demo.
5. **A credible path from prototype to production.** Webhook signature
   verification, idempotency, and out-of-order events are explicitly planned,
   rather than hand-waved. Razorpay says test webhook payloads follow the same
   structure as live payloads and requires signature validation plus
   idempotent, order-tolerant handling. [Validate and Test
   Webhooks](https://razorpay.com/docs/webhooks/validate-test/)

## Concrete proof points for judges

Every claim in the demo should have a screen, an audit entry, or a deterministic
test behind it.

| Judge question | Proof to show | What must be true |
| --- | --- | --- |
| Does it solve a real recovery problem? | Batch with failures, abandonment and overdue invoices, each with rupee exposure and cause. | Fixtures are clearly marked synthetic. |
| Is there a real agent decision? | Case-level reason, confidence/recoverability, chosen action, and rejected alternatives/policy guard. | Rules are explainable, not a mysterious score. |
| Can it act, not just analyse? | Approve one high-value action and show the server-backed test-link creation state, or the conspicuous no-key demo fallback. | No customer is contacted in the demo. |
| Is it safe for money workflows? | Approval threshold, retry cap, high-risk/low-value stop state, immutable-looking audit timeline. | A stopped case cannot be executed from the UI. |
| Are results measured honestly? | Before/after batch metrics and a split between `pending`, `simulated`, and `verified` recovery. | Created link is never counted as recovery. |
| Is the integration credible? | Health state, server-only configuration, `.env.example`, automated adapter fallback test, official API contract. | Test keys only; no secrets committed. |

## Four-day delivery plan

This plan prioritises visible proof over feature count. Complete each day's
acceptance check before expanding scope.

### Day 1 — Turn the prototype into an evaluable agent

**Goal:** Make the recovery loop and its policy decision unmistakable.

- Finalise the agent contract: allowed actions, approval threshold, retry cap,
  hard-stop conditions, and outcome-state definitions.
- Add a compact “Why this action?” panel: signals, policy rule, expected value,
  and safe alternatives that were rejected.
- Add a batch evaluation fixture with expected decisions and a command that
  proves it stays deterministic.
- Make the dashboard distinguish `at risk`, `recoverable`, `pending`,
  `simulated`, and `verified` rather than using a single recovered number.

**Acceptance evidence:** one 60-case run, published expected counts, and a
case-level explanation for a ready, approval-required, and stopped case.

### Day 2 — Complete the Razorpay test-mode loop safely

**Goal:** Move from a mocked button to a credible test integration.

- Use only `rzp_test_` credentials in local `.env`; retain the no-key demo
  fallback.
- Create one Standard Payment Link after approval, with unique reference,
  bounded expiry, and demo-safe notifications/reminders disabled.
- Add a raw-body Razorpay webhook endpoint that verifies
  `X-Razorpay-Signature`, deduplicates by event ID, and tolerates events arriving
  out of order.
- Persist the link/action state sufficiently for the local demo, or make the
  lack of persistence explicit rather than pretending it is production-ready.

**Acceptance evidence:** test payment link opens, a test payment webhook moves
the case to `verified recovered`, repeat webhook does not add money twice, and
an invalid signature changes nothing.

### Day 3 — Make the intelligence and demo resilient

**Goal:** Prove this is an operating system for recovery, not one happy-path.

- Add a deterministic evaluation report: precision of recommended actions,
  policy-block rate, predicted vs realised/replayed recovery, and false-positive
  cost **on synthetic held-out cases**.
- Add a “dry-run batch” mode: the agent proposes actions across all records
  without executing any, followed by a selected approved action.
- Add recovery pathways for at least two distinct loss types (for example,
  overdue invoice + failed subscription/checkout) with different stop rules.
- Test failure states: adapter unavailable, Razorpay API error, invalid webhook,
  duplicate webhook, expired link, and denied approval.

**Acceptance evidence:** a 2–3 minute judge walkthrough survives offline/demo
mode and displays an honest exception list.

### Day 4 — Submission-grade evidence and presentation

**Goal:** Make it easy for a judge to believe, run, and remember.

- Freeze a stable demo dataset and reset path; rehearse from a clean browser.
- Record a short backup demo video; capture 3–4 labelled screenshots.
- Finish README: problem, architecture, agent policy, test-mode setup, what is
  real vs simulated, test command, and roadmap.
- Add a one-page architecture/decision-flow graphic and the 90-second pitch
  below to the submission materials.
- Run the full test/check script and fix only reproducible issues; do not add
  late dependencies or an untested “AI” layer.

**Acceptance evidence:** another person can run the documented demo locally,
see the safe flow, and understand the measured outcome without explanation.

## Prioritised feature backlog

| Priority | Feature | Selection value | Definition of done |
| --- | --- | --- | --- |
| P0 | Signed, idempotent webhook outcome verification | Makes “recovered” technically defensible. | Raw HMAC verification, event-ID dedupe, state transition test. |
| P0 | Decision/explanation panel + policy ledger | Makes the agent explainable and bounded. | Inputs, rule, action, cap, and stop condition shown per case. |
| P0 | Deterministic batch evaluator | Gives judges measurable evidence beyond one cherry-picked record. | One command validates fixture counts and expected outcomes. |
| P0 | Outcome metric split | Prevents misleading recovery claims. | Pending/test/simulated/verified are visually and numerically separate. |
| P1 | Dry-run + approval policy configuration | Shows merchant control and adoption path. | Toggleable policy preview; execution remains gated. |
| P1 | Exception workbench | Proves graceful failure handling. | Invalid/duplicate webhook and adapter failure have auditable outcomes. |
| P1 | Two recovery playbooks | Shows generality within the track. | Two loss types use distinct action/stop logic. |
| P1 | Submission artefacts | Reduces judge friction. | Architecture graphic, video, screenshots, concise README. |
| P2 | LLM-generated explanation layer | Can improve readability but is not needed for core selection. | Never decides or executes; structured policy result remains source of truth. |
| P2 | Actual notification channels | Higher risk and not necessary for an honest demo. | Only after consent, templates, rate limits, and legal review. |
| P2 | Multi-merchant auth/database/deployment scale-out | Useful later, low selection value in four days. | Explicitly out of hackathon MVP unless core flow is already stable. |

## 90-second pitch outline

**0–10s — Hook.** “A merchant doesn’t lose revenue only when a customer says
no. It leaks when a payment fails, checkout drops, or invoice ages — and their
team has no safe next action.”

**10–25s — Product.** “RecoveryPilot is a governed AI recovery controller. It
turns a batch of at-risk revenue into an explainable recommended action, with
human approval and hard policy stops.” Show the batch queue.

**25–45s — Decision proof.** Open one high-value invoice. “The agent explains
the exact signals, chooses a payment-link action, caps retries, and requires
approval because this crosses the merchant’s threshold.” Show a stopped
high-risk case immediately afterwards.

**45–65s — Execution proof.** Approve the case. “The action is created only in
Razorpay test mode from our server; no customer notification is sent in this
demo. A created link is *pending*, not revenue.” Show the audit entry/link
state.

**65–80s — Trust proof.** “A signed, idempotent payment event is the only path
that can mark recovery verified. Duplicate or invalid events do nothing. Every
decision and outcome remains auditable.”

**80–90s — Close.** “RecoveryPilot closes the loop from leakage to safe,
measurable recovery — while the merchant stays in control.”

## Risks to avoid

- **Do not claim a test payment, created link, prediction, or preloaded demo
  result is real money recovered.** Label every demo/synthetic state.
- **Do not make autonomous outreach the headline.** The event brief requires a
  bounded workflow; show consent, approval, and stopping policy first.
- **Do not expose a Razorpay key in frontend code, screenshots, logs, or Git.**
  Test integration remains server-side and test-only.
- **Do not rely solely on a client redirect after payment.** Treat a verified,
  signed webhook as the source of truth and expect retries/duplicate/out-of-order
  delivery, as Razorpay documents.
- **Do not demo a single perfect record.** Start with batch measurement and show
  one meaningful failure/stop condition.
- **Do not add an LLM merely to say the product is AI.** A small policy agent
  with observable state and evaluations is more credible under four-day time
  pressure.
- **Do not build broad infrastructure now.** Auth, CRM integrations, real
  outreach, database scale, and dashboards are lower priority than proof that
  one safe loop works.

## Source notes

- Track requirements above are transcribed from the official-looking event
  material supplied by the team as screenshots; the public event page was not
  independently discoverable during this research, so those requirements are
  treated as the supplied brief rather than a web citation.
- [Razorpay Agentic Platform: Reimagining Merchant
  Payments](https://razorpay.com/blog/razorpay-agentic-platform/) — official
  product direction for active recovery and guardrails.
- [Create a Standard Payment
  Link](https://razorpay.com/docs/api/payments/payment-links/create-standard/)
  — official link API, test-mode limit, amount units, lifecycle fields, and
  notification/reminder parameters.
- [Validate and Test Webhooks](https://razorpay.com/docs/webhooks/validate-test/)
  — official signature, raw-body, idempotency, order, and public-URL testing
  guidance.

