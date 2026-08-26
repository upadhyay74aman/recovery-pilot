# RecoveryPilot submission kit

## Suggested application fields

### Project name

**RecoveryPilot — governed AI revenue recovery**

### Short description

RecoveryPilot helps merchants turn at-risk payments into explainable, policy-bounded recovery actions—with approvals, stopping rules, and an auditable outcome.

### 150-word project description

RecoveryPilot is a governed revenue-recovery controller for merchants managing failed payments, abandoned checkouts, and overdue invoices. In a synthetic batch of 60 at-risk events, it observes recorded evidence, diagnoses the loss type, recommends one bounded recovery action, and explains the policy behind it. High-value or low-evidence actions pause for merchant approval; retry, contact, high-risk, dispute, and low-value rules stop unsafe actions altogether. The demo supports a safe local simulation by default. When server-only Razorpay test credentials and a webhook secret are configured, its payment-link route can create one unsent Razorpay test Payment Link after approval. Link creation remains pending, not recovered revenue. Only a matching, signed, idempotent payment-link webhook can update the separate verified-test-recovery metric and audit history. Every case, action, stop, approval, and outcome has an audit record. RecoveryPilot proves that an agent can close the recovery loop while merchants retain control and financial claims remain truthful and safe.

## The standout story

### The problem

Revenue leaks across disconnected queues: failed payments, abandoned checkouts, and overdue invoices. A merchant team must decide whether follow-up is worth it, safe, and compliant. A generic dashboard finds problems; an unbounded agent can create customer harm or misleading financial reporting.

### The solution

RecoveryPilot is an explainable recovery controller, not a chatbot. It turns a batch into one permitted next action per case, shows the evidence and the policy boundary, waits for merchant approval where required, and keeps outcomes honest:

- **At risk** is exposure, not recovered money.
- **Recommended** is a decision, not an executed action.
- **Test link created** is awaiting payment, not recovered revenue.
- **Verified test recovery** is updated only after a matching, signed, idempotent webhook.

The differentiator is visible restraint: it can prove why it acted once, and why it refused to act at all.

## Architecture

```mermaid
flowchart LR
  A[Synthetic recovery batch\n60 events] --> B[RecoveryPilot browser UI]
  B --> C[Deterministic recovery policy\n+ explainable agent plan]
  C --> D{Policy gate}
  D -->|Stopped: risk, dispute,\nretry/contact cap, low value| E[Blocked case + audit]
  D -->|Approval required| F[Merchant approval]
  D -->|Policy-ready| G[One bounded action]
  F --> G
  G -->|Default: no test keys| H[Local deterministic simulation\n+labelled simulated]
  G -->|Optional test credentials| I[Local Node server]
  I --> J[Razorpay Standard Payment Link\nTest Mode only]
  J --> K[Signed payment_link.paid webhook]
  K --> I
  I --> L[In-memory verification ledger\nlink/reference/amount/event ID]
  L --> M[Verified test recovery + audit]
  H --> N[Batch metrics + audit]
  M --> N
```

### Agent decision flow

```mermaid
flowchart TD
  O[Observe recorded case evidence] --> D[Diagnose loss type and recoverability]
  D --> G[Gate against deterministic policy]
  G --> S{Safe and economically eligible?}
  S -->|No| X[Stop: explain boundary\nrecord audit]
  S -->|Yes| A[Select exactly one bounded action]
  A --> P{Merchant approval required?}
  P -->|Yes| W[Wait for explicit approval]
  P -->|No| E[Execute once]
  W --> E
  E --> T{Execution path}
  T -->|Demo fallback| R[Labelled local simulation]
  T -->|Razorpay test link| V[Await signed payment webhook]
  V --> Q{ID, reference and\nfull amount match once?}
  Q -->|Yes| Y[Mark verified test recovery\nappend audit]
  Q -->|No| Z[Keep pending/reject event\nappend safe audit]
  R --> U[Update simulated metric\nappend audit]
```

## Demo scripts

### 90-second judge walkthrough

**0:00–0:12 — Hook**  
“Revenue rarely disappears in one clean step. A failed payment, abandoned checkout, or overdue invoice becomes loss when the merchant has no safe next action.”

**0:12–0:27 — Batch proof**  
Show Overview. “RecoveryPilot triages 60 synthetic at-risk events. It separates exposure, simulated outcomes, pending test links, and verified test recovery so the metrics do not overclaim.”

**0:27–0:47 — Agent proof**  
Open **Agent control loop**, then `RP-1030`. “The agent observes evidence, diagnoses the case, applies explicit policy, and picks one bounded action. This high-value checkout requires merchant approval.”

**0:47–1:05 — Restraint**  
Open stopped case `RP-1045`. “Here it refuses to act because the policy boundary is hit. RecoveryPilot cannot override risk, dispute, retry/contact, or low-value stops.”

**1:05–1:21 — Action truth**  
Return to `RP-1030`, approve it, and run the action. “Default mode is a labelled local simulation. With local Razorpay test keys, this same route creates one unsent test Payment Link; creating it is still not recovery.”

**1:21–1:30 — Trust close**  
Show Batch report/audit. “Only a signed, matching, idempotent test webhook can move a case to verified recovery. The merchant keeps control, and every decision is reviewable.”

### Two-minute walkthrough

**0:00–0:15 — Problem.** Explain that payment failures, checkout abandonment, and receivables are usually handled manually and inconsistently.

**0:15–0:35 — Batch.** Show the 60-event synthetic batch, at-risk value, recoverable cases, stopped cases, and the clear synthetic/test-mode disclosure.

**0:35–0:55 — Explainability.** Open Agent control loop. Call out the visible `Observe → Diagnose → Gate → Act once → Verify` contract and the fact that structured policy decides; language only explains.

**0:55–1:18 — A decision.** Open `RP-1030`, show the recorded evidence, one payment-link route, approval gate, 72-hour maximum expiry, and the fact that notifications/reminders are disabled in test mode.

**1:18–1:33 — A refusal.** Open `RP-1045`. Show the stop reason and disabled action to prove that the agent is not simply maximising outreach.

**1:33–1:50 — Execution and verification.** Approve `RP-1030`. In default mode, show the labelled simulation and audit. If test mode is configured, show the pending test-link state and state that only the verified webhook route changes verified recovery.

**1:50–2:00 — Close.** Open Batch report. “RecoveryPilot closes the recovery loop safely: it detects leakage, chooses a bounded action, obtains approval, verifies the outcome, and leaves a defensible audit trail.”

## Four screenshot or recording beats

| Beat | Capture | Spoken proof |
| --- | --- | --- |
| 1. Batch control | Overview with synthetic-data disclosure, at-risk value, state split, and guardrails | “This is a batch controller, not a single happy-path demo.” |
| 2. Explainable decision | Agent control loop and `RP-1030` decision detail | “Recorded evidence and deterministic policy select one permitted action.” |
| 3. Safety refusal | `RP-1045` stopped case with its boundary visible | “The agent cannot contact or charge cases outside policy.” |
| 4. Truthful outcome | Batch report/audit after approved demo action; optionally the pending test-link/verified state | “Created is not paid; verified recovery has a separate source of truth.” |

Recording order: reset the demo, capture beats 1–3, approve exactly one case for beat 4, and finish on the audit timeline. Keep the backup video in default demo mode so it is reproducible without credentials.

## Test evidence checklist

Run and record these results before submission:

- [ ] `npm run check` passes: syntax, 60-case policy validation, deterministic agent-plan validation, and webhook verification tests.
- [ ] `npm run test:server` passes: safe no-key fallback, static-file isolation, server-owned policy/approval gates, malformed request handling, and bad-webhook rejection.
- [ ] Fresh-browser smoke test: Overview, Agent control loop, queue, case details, report, and Reset demo state work without console errors.
- [ ] Demonstrate one approval/action only once; metrics and audit change once.
- [ ] Demonstrate one stopped case (`RP-1045`) cannot execute.
- [ ] If using Razorpay Test Mode: show a created link remains pending and does not increase verified recovery; test signature, duplicate-event, wrong-amount, and out-of-order event protections before recording.
- [ ] Search the final submission/repository for secrets; `.env` is uncommitted and contains only local test credentials.

## Real versus synthetic disclosure

Use this wording in the application, video, and README:

> RecoveryPilot uses a synthetic 60-event merchant batch. Demo outcomes are deterministic local simulations. Razorpay functionality is optional, server-side, and **test mode only**; no live charge, live settlement, customer message, SMS, email, or reminder is sent. A Razorpay test Payment Link is a pending test action, not revenue. Only a matching signed webhook can update the separate **Verified test recovery** metric, which is still not a live settlement.

Current MVP boundaries: no authentication, durable database, production messaging, or live payment collection. The verification ledger is intentionally in memory for the local demo and is cleared on server restart.

## Day 4 submission checklist

- [ ] Freeze the synthetic dataset and reset the browser to its baseline state.
- [ ] Run `npm run check` and `npm run test:server` on the final machine.
- [ ] Record a 90-second backup demo in default demo mode.
- [ ] Capture the four labelled screenshot beats above.
- [ ] Fill the application with the project name, short description, 150-word description, architecture, and test evidence from this document.
- [ ] Link the README and include exact local run commands.
- [ ] Include the real-vs-synthetic disclosure verbatim or materially unchanged.
- [ ] Confirm no `.env`, API key, webhook secret, console token, or customer data appears in the repo, screenshots, or video.
- [ ] Rehearse the 90-second story twice; do not add late features or dependencies after the final clean test run.

## Official Razorpay references

- [Create a Standard Payment Link](https://razorpay.com/docs/api/payments/payment-links/create-standard/) — test-mode Payment Link contract, amount units, expiry, reference ID, and notification controls.
- [Create a Payment Link](https://razorpay.com/docs/payments/payment-links/create/) — test-mode flow guidance.
- [Validate and Test Webhooks](https://razorpay.com/docs/webhooks/validate-test/) — raw-body signature validation, idempotency, and handling event delivery safely.
- [Payment Link webhooks](https://razorpay.com/docs/webhooks/payment-links/) — Payment Link event context, including paid-link events.
