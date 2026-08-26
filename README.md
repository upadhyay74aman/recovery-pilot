# RecoveryPilot

RecoveryPilot is a hackathon MVP for the **Razorpay AI Revenue Recovery** track. It helps a merchant triage a batch of at-risk payments, choose a bounded recovery action, require approval for sensitive cases, and report the result with an audit trail.

> **Important:** all payment events, customer identities, actions, and outcomes are synthetic. Any Razorpay reference is **test mode only**. The app never makes a live payment request, contacts a customer, or claims to collect real money.

For a beginner-friendly explanation of the architecture, screens, Razorpay Test
Mode setup, full demo scripts, and judge answers, see
[the complete project guide](docs/complete-project-guide.md).

## What it demonstrates

`Observe batch → diagnose recorded evidence → enforce policy gate → recommend one bounded action → obtain approval → execute in test mode → verify outcome → audit and batch metrics`

The recovery policy is deterministic and deliberately transparent:

- Maximum 2 payment retries
- Maximum 3 customer contacts
- High-risk, dispute, or blocked-instrument signals stop recovery
- Amounts below ₹500 stop recovery
- Amounts from ₹7,500 require merchant approval
- Every completed or stopped decision receives an audit entry

## Run locally

Prerequisite: Node.js 18+ installed on Windows.

```powershell
cd E:\Projects\TinyEvo\recovery-pilot
npm run check
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Stop the server with `Ctrl+C`.

This is a dependency-free ES module app, so no `npm install` is required. The local browser remembers your demo state after a refresh; use **Reset demo state** in Batch report to return to the baseline.

### Optional Razorpay test-mode Payment Links

By default, the server runs in **demo fallback**: approved cases get a clearly labelled local simulation and no external request is made. To create a Razorpay **test-mode** Payment Link instead, copy `.env.example` to `.env` and add only your `rzp_test_...` key ID, test secret, and a separate local webhook secret. Restart `npm run dev` afterwards.

The server rejects live keys, never sends a secret to the browser, serves only public app assets, derives the amount/customer/action from its own fixture, and records approval server-side before creating a link. Only the **Payment Link** recovery route (use `RP-1030` in the demo) can create a link; invoice reminders remain local simulations because this MVP does not send messages. Every created test link has SMS, email, and reminders disabled.

The `POST /api/razorpay/webhook` endpoint verifies the raw webhook payload with HMAC SHA-256 and `X-Razorpay-Signature`, deduplicates `x-razorpay-event-id`, and checks the matching link plus full amount before marking a case **Verified recovered**. The local ledger is in memory for this hackathon demo, so a server restart clears pending provider state. Do not commit `.env`.

## Demo flow

1. Open **Overview** to see the synthetic batch, simulated recovered value, guardrails, and next best case.
2. Open **Agent control loop** to show its visible observe → diagnose → gate → act once → verify contract.
3. Open **Recovery queue** and choose `RP-1030`, the high-value abandoned-checkout Payment Link case.
4. Review the case’s evidence, explicit action boundary, policy constraints, and “what would make this safe?” guidance, then approve one bounded action.
5. In demo fallback, a deterministic labelled simulation updates the metrics. With test keys configured, `RP-1030` creates a test link that remains pending with ₹0 verified recovered.
6. After configuring a public test webhook URL in Razorpay Test Mode, a valid signed `payment_link.paid` event updates only that case to **Verified recovered**, once.
7. Open **Batch report** to show the full reconciliation and append-only audit trail for the demo session.
8. Visit a **Stopped** case to prove that RecoveryPilot refuses out-of-policy recovery.
9. Use **Demo guide** for the suggested 90-second judge walkthrough, or **Copy demo summary** in Batch report to copy a pitch-ready snapshot.

## Project structure

```text
index.html                  App shell
styles.css                  Responsive finance-operations dashboard styling
src/data/recoveryData.js    60 synthetic payment-at-risk records
src/lib/recoveryEngine.js   Deterministic recommendation, policy, metrics, audit logic
src/lib/recoveryIntelligence.js  Explainable case plans, safety signals, and counterfactual guidance
src/lib/batchEvaluation.js  Deterministic synthetic policy-replay evidence and reconciliation
src/main.js                 UI state and interactions
scripts/validate.mjs        Dependency-free checks for the policy and demo data
scripts/validate-intelligence.mjs  Checks deterministic agent-plan behaviour
scripts/validate-webhook.mjs  Checks webhook signature, idempotency, and payment matching
scripts/evaluate-batch.mjs  Checks batch policy replay, stop coverage, and reconciliation
server/recoveryLedger.mjs   Server-only in-memory approval/link/webhook ledger
docs/                       UI spec, QA/demo plan, integration checks, and selection strategy
AGENTS.md                   Team roles and working rules
```

## Validation

`npm run check` verifies JavaScript syntax, a 50+ record batch, policy-stopped/high-risk cases, approval and ready states, deterministic recovery behaviour, explainable agent plans, batch policy-replay/stop-rule evidence, and raw-body webhook signature/idempotency/amount-match logic.

`npm run test:server` starts temporary isolated servers and verifies the safe demo fallback, static-file isolation, server-owned approval/policy gates, bad-webhook rejection, and request validation—without contacting Razorpay.

## Known MVP boundaries

- No authentication, database, live messaging, or live payment collection.
- No live Razorpay credentials or API calls are accepted. An optional server-only test-mode Payment Link adapter is available after local `rzp_test_` keys are configured.
- The webhook ledger is intentionally in-memory for the local demo. A production system needs durable storage, provider-event retention, public HTTPS hosting, authentication, and background processing.
- Simulated outcomes are deterministic so the pitch is reproducible.
- A production version would replace the fixture with secure merchant data, use Razorpay test/live integrations as approved, and retain an immutable server-side audit log.
