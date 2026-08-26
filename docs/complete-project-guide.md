# RecoveryPilot: complete project and demo guide

This is the single beginner-friendly guide for our Razorpay AI Revenue Recovery
hackathon project.

## 1. What we built

RecoveryPilot is a governed recovery agent for merchants. It studies a batch of
failed payments, abandoned checkouts, and overdue invoices, then determines the
safest next action for every case.

It is not a chatbot and it is not an automatic payment collector. It:

1. observes a recovery case;
2. diagnoses why revenue may be at risk;
3. applies policy rules;
4. recommends exactly one bounded action;
5. asks for merchant approval when necessary;
6. records every decision in an audit trail; and
7. separates simulated, pending, and verified outcomes.

All 60 cases currently in the product are synthetic. Default mode sends no SMS,
email, reminder, Payment Link, or live charge.

## 2. Entire project pipeline

~~~text
60 synthetic payment-risk events
  → prioritised recovery queue
  → explainable diagnosis
  → deterministic policy gate
      → stop unsafe cases
      → wait for merchant approval
      → allow one bounded action
  → local simulation OR optional Razorpay Test Mode Payment Link
  → signed webhook verification
  → audit trail and reconciled batch report
~~~

| State | What it means | Recovered money? |
| --- | --- | --- |
| At risk | Potential merchant exposure | No |
| Recommended | Agent selected a permitted action | No |
| Approval required | Merchant must explicitly approve | No |
| Simulated recovered | Deterministic local demo result | No; it is synthetic |
| Test link created | Test Mode link exists and is pending | No |
| Verified recovered | Matching signed test event arrived once | Test-mode verification only, not live settlement |
| Stopped | Policy disallows action | No |

## 3. Why it is an AI recovery project

The visible agent contract is:

Observe → Diagnose → Gate → Act once → Verify

The agent turns recorded evidence into a recoverability decision, explanation,
one action boundary, and a reason why a case must pause or stop. We use
deterministic rules for financial action so the workflow is explainable and
testable. A production model may add signals or explanations, but it should not
freely contact customers, retry payments, or claim revenue.

The present policy is deliberately strict:

- high-risk or disputed cases stop;
- no more than two payment retries;
- no more than three contacts;
- cases below ₹500 stop;
- high-value actions of ₹7,500 or more need approval;
- each action and refusal receives an audit entry.

The important line for judges is: **the agent proves when to recover and when
not to recover.**

## 4. Run the project

~~~powershell
cd E:\Projects\TinyEvo\recovery-pilot
npm run check
npm run dev
~~~

Open http://localhost:5173.

Before a recording or walkthrough, choose **Batch report → Reset demo state**.
That restores the reproducible synthetic baseline stored in the browser.

## 5. Screen-by-screen explanation

### Overview

This is the merchant command centre.

- **At risk**: synthetic batch exposure.
- **Simulated recovered**: deterministic local demo output, not settlement.
- **Stopped by policy**: actions RecoveryPilot deliberately refused.
- **Governed recovery, proven**: three selection signals: prevented harm,
  merchant control, and verification before money is counted.
- **Next recommended recovery case**: the most useful case to open next.

### Recovery queue

This is the working list. Every row exposes the amount, diagnosis,
recommendation, and policy status. It proves this is batch triage, not one
hard-coded happy path.

### Agent control loop

This answers “where is the agent?” It visibly exposes Observe → Diagnose → Gate
→ Act once → Verify. Structured policy decides finance actions; language only
explains them.

### Case detail

This is the decision receipt for one case. It shows recorded evidence, one
recommendation, policy boundaries, approval requirement, action preview, and
the audit history.

### Batch report

This is the proof screen and closing slide. It reconciles the batch, separates
simulation from verification, shows 8/8 policy-stop agreement, and retains the
audit trail.

## 6. The two cases to know

| Case | Purpose | What to say |
| --- | --- | --- |
| RP-1030 | High-value abandoned checkout; a Payment Link can be recommended but needs approval. | “The agent chose one bounded action, but the merchant controls execution.” |
| RP-1045 | High-risk failed payment; policy blocks recovery. | “Safe refusal is part of recovery quality. The agent cannot override this stop.” |

## 7. Optional Razorpay Test Mode setup

The code is already present. It needs **your own** Razorpay Test Mode
credentials. Never paste an API key or webhook secret into chat, Git,
screenshots, or a submission form.

### What this path proves

After approval, RP-1030 can create one unsent Razorpay Test Mode Payment Link.
SMS, email, and reminders stay disabled. Creating the link is pending, not
recovered revenue. Only a matching signed payment_link.paid webhook can update
the case to **Verified recovered**.

### Step A: create Test Mode API keys

1. Sign in to Razorpay Dashboard and choose **Test Mode**.
2. Go to **Account & Settings → API Keys → Generate Key**.
3. Store the Key ID and Key Secret privately. The key secret is only shown
   while it is generated.

Razorpay recommends Test Mode for new integrations; Test Mode keys process
simulated transactions only. [Official API-key guidance](https://razorpay.com/docs/payments/dashboard/account-settings/api-keys/)

### Step B: add the local configuration

~~~powershell
cd E:\Projects\TinyEvo\recovery-pilot
Copy-Item .env.example .env
code .env
~~~

In the local .env file, replace only the placeholders:

~~~dotenv
RAZORPAY_KEY_ID=rzp_test_your_key_id
RAZORPAY_KEY_SECRET=your_test_key_secret
RAZORPAY_WEBHOOK_SECRET=your_long_random_webhook_secret
~~~

Rules:

- Use only a key ID beginning with rzp_test_. The app rejects live keys.
- The webhook secret is separate from the API Key Secret.
- .env stays local and uncommitted.

Restart after editing .env:

~~~powershell
Ctrl+C
npm run dev
~~~

The app should show **Test link ready** if keys exist, or **Test + webhook** if
the webhook secret also exists.

### Step C: configure the public Test Mode webhook

Razorpay cannot send webhooks to localhost. Use a public HTTPS staging host or
an approved secure tunnel. The endpoint must be:

~~~text
https://YOUR-PUBLIC-HOST/api/razorpay/webhook
~~~

In Razorpay Dashboard, still in **Test Mode**:

1. Go to **Account & Settings → Webhooks**.
2. Add that public URL.
3. Set the same secret used as RAZORPAY_WEBHOOK_SECRET.
4. Subscribe to **Payment Link Paid** (payment_link.paid).
5. Save the webhook.

Razorpay documents raw-body HMAC-SHA256 signature validation and says webhook
events can repeat or arrive out of order. RecoveryPilot validates the raw body,
signature, event ID, stored link, and full amount before changing metrics.
[Validate Test Webhooks](https://razorpay.com/docs/webhooks/validate-test/) and
[Payment Link webhook events](https://razorpay.com/docs/webhooks/payment-links/)

### Step D: rehearse the test link

1. Reset demo state.
2. Open RP-1030 and approve it.
3. Select **Approve & create test link**.
4. Confirm the status becomes **Test link created**, while verified recovery
   remains ₹0.
5. Complete a permitted Test Mode payment in your own Razorpay account.
6. A matching signed webhook changes only RP-1030 to **Verified recovered** and
   adds one audit event.

| Symptom | Safe check |
| --- | --- |
| UI still says Demo mode | .env is missing/invalid or the server was not restarted. |
| Link creation fails | Use Test Mode keys and the RP-1030 Payment Link path only. |
| Link exists but verified is ₹0 | Check the public webhook URL, Test Mode event, secret match, and payment completion. |
| Invalid signature | Dashboard and .env webhook secrets differ, or raw request body was altered. |
| Server restarted mid-flow | Ledger is in memory; reset and make a new test link. |

## 8. Exact 90-second script

**0:00–0:12 — Problem**

“Revenue loss starts with failed payments, abandoned checkouts, and overdue
invoices. The challenge is not only finding cases—it is selecting a safe action
without over-contacting customers or overstating recovery.”

**0:12–0:25 — Overview**

“RecoveryPilot triages 60 synthetic at-risk events. This proof strip is the
difference: unsafe actions are stopped, sensitive actions stay under merchant
control, and no result counts as recovery until it is verified.”

**0:25–0:42 — Agent**

“This is the recovery-agent contract: observe, diagnose, gate, act once, and
verify. Recorded evidence and structured policy decide; language explains.”

**0:42–1:02 — Positive decision**

“RP-1030 is a high-value abandoned checkout. The agent recommends one fresh
Payment Link, but it cannot act until the merchant approves this exact action.”

**1:02–1:15 — Truthful execution**

“Default mode creates a labelled local simulation. With Razorpay Test Mode,
this creates one unsent test link. Link created is pending, not recovered
revenue.”

**1:15–1:23 — Refusal**

“RP-1045 is high risk. RecoveryPilot refuses to retry or contact it. The agent
knows when not to act.”

**1:23–1:30 — Close**

“The Batch Report reconciles every outcome. Only a matching signed Test Mode
webhook can mark recovery verified, and every decision is auditable.”

## 9. Two-minute click path

| Time | Click | Explain |
| --- | --- | --- |
| 0:00–0:15 | Overview | Recovery is a safe-decision problem, not a generic dashboard problem. |
| 0:15–0:30 | Metrics and proof strip | Exposure, synthetic labels, policy prevention, merchant control, verification. |
| 0:30–0:50 | Agent control loop | Read the five-step contract. |
| 0:50–1:15 | Recovery queue → RP-1030 | Evidence, amount, one action, approval gate. |
| 1:15–1:30 | Approve action | Local simulation by default; unsent pending test link in optional mode. |
| 1:30–1:42 | Recovery queue → RP-1045 | Exact policy refusal. |
| 1:42–2:00 | Batch report | Reconciliation, stop coverage, approval gates, and audit. |

## 10. Strong judge answers

### “Is this actually AI?”

“It is an agentic recovery workflow: it observes, diagnoses, gates, acts once,
and verifies. We use deterministic rules for financial action so every decision
is explainable and testable. Models can add signals in production, but they do
not get direct authority to contact or charge customers.”

### “Why not only use an LLM?”

“A language model can help explain a decision, but should not be the final
authority for retrying payments or contacting customers. This keeps action
bounded, approved where needed, and audited.”

### “Does this contact real customers or recover real money?”

“No. The build uses synthetic records. Default mode sends nothing. The optional
Razorpay route is Test Mode only, with notifications disabled. Test verification
is still not a live settlement.”

### “How do you prevent harmful automation?”

“Risk/dispute signals, retry/contact caps, and low-value cases stop. High-value
cases require approval. Every allowed execution is one bounded action with an
audit record.”

### “How do you trust the webhook?”

“The server verifies Razorpay’s raw-body HMAC signature, deduplicates the event
ID, and checks the stored link/reference and full amount. Invalid, duplicate,
or wrong-amount events cannot raise metrics.”

### “What does production still need?”

“Merchant authentication, durable encrypted storage, consent-aware messaging,
real merchant-data integration, background jobs, monitoring, and an immutable
audit store. We do not pretend this local MVP already has those.”

## 11. Final presentation checklist

- [ ] Run npm run check and npm run test:server.
- [ ] Reset demo state.
- [ ] Use RP-1030 for the positive decision and RP-1045 for the refusal.
- [ ] Record a no-key 90-second backup before attempting Test Mode.
- [ ] Rehearse Test Mode once first; never expose credentials.
- [ ] End on Batch report and the audit trail.

