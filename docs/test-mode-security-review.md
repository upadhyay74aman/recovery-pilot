# Optional Razorpay test-mode integration: security review

> **Historical design note:** this review was written before the local Node
> server and signed webhook were implemented. It contains obsolete route and
> `RP-1048` examples. The implemented contract and current safety checks are in
> the [README](../README.md), [day3-demo-acceptance.md](day3-demo-acceptance.md),
> and `scripts/test-server.mjs`.

## Current state and intended boundary

RecoveryPilot is currently a static, frontend-only synthetic-data demo. It does not have a server, Razorpay credentials, customer contact, or a live payment path. This review defines the acceptance bar **before** adding a small, dependency-free Node server that can create an optional Razorpay **test-mode Standard Payment Link** after a merchant approves one eligible case.

The server must create a test link only. It must not send customer notifications, charge a customer, report revenue as recovered, or expose a route capable of using a live credential.

## Acceptance checklist

| Area | Accept only when | Concrete check |
| --- | --- | --- |
| Test-mode fail closed | The server refuses to start the payment-link feature unless `RAZORPAY_KEY_ID` is present and starts with `rzp_test_`, and `RAZORPAY_KEY_SECRET` is non-empty. It must reject `rzp_live_` and every other key prefix. | Start the server with no key, an `rzp_live_...` key, and a malformed key. In each case the link endpoint is unavailable and the process logs no secret. |
| Secret handling | Credentials are read only from server environment variables; the secret never appears in browser JavaScript, HTML, API responses, audit payloads, screenshots, source control, or ordinary logs. `.env` is ignored; `.env.example` contains placeholders only. | Search the repository and built static files for `RAZORPAY_KEY_SECRET`, `rzp_test_`, and `rzp_live_`. Only placeholder/documentation text may remain. Browser DevTools Network must show no secret or `Authorization` header. |
| No live payment route | There is one internal route for creating a **test** payment link, for example `POST /api/test/payment-links`. There is no `/api/live`, environment switch, client-supplied provider URL, or flag that can enable live mode. The server owns the fixed Razorpay API URL and only proceeds after test-key validation. | Attempt requests to guessed live routes and send a body containing `mode: "live"`, a custom URL, or a live-like key. All must return 404 or 400/403 without making an upstream request. |
| Merchant approval is server-checked | The browser cannot turn an unapproved, stopped, completed, or unknown case into a payment link by altering its request. The server recomputes/loads the case and policy state from trusted server-side fixtures/session state, not client-provided amount, customer, or policy fields. | Replay the request for a stopped case such as `RP-1045`; alter the request amount, customer email, action label, and `approved: true`. Each attempt must be denied and create no link. |
| Minimal request validation | Accept only `POST`, `Content-Type: application/json`, a small body (for example <= 4 KB), and an allowlisted schema such as `{ caseId, approvalId }`. Reject missing/unknown fields, non-strings, overlong IDs, malformed JSON, and unsupported methods with a generic 400/405 response. | Use curl/DevTools to send empty, malformed, oversized, GET, and extra-field payloads. Confirm no outgoing provider call and no stack trace in the response. |
| Server-owned payment payload | Amount, currency, customer details, expiry, and description are derived from the approved synthetic case on the server. The amount is sent in paise as a positive safe integer and must match the stored case amount; the currency is fixed to `INR`; expiry is bounded (for example now + 72 hours). | Intercept/log the sanitized outgoing payload in a test double and confirm altered client values cannot change amount, recipient, currency, expiry, or description. |
| No customer notification by default | Link creation explicitly sets Razorpay notification flags to `false` for both email and SMS and disables reminders. The app labels the result `Test link created — not sent to customer`; no messaging, email, SMS, WhatsApp, or redirect-to-contact action exists in this phase. | Inspect the outgoing request: it contains `notify: { email: false, sms: false }` and `reminder_enable: false`. Create a link using a test contact and verify no customer-channel code or UI send control runs. |
| Reference uniqueness and idempotency | The server generates the provider `reference_id`; it never trusts one from the browser. A reference encodes the local case safely and adds server randomness/sequence, remains within provider limits, and is unique for the server session. Store a `caseId -> link record` mapping before returning success so repeat clicks/retries return the original pending link rather than creating another. | Submit the same approved case concurrently/repeatedly. Exactly one upstream create call and one local audit event result; every response returns the same local link record/reference. |
| Honest payment state | Creating a test link records `test_link_created` / `awaiting_payment_confirmation`; it does **not** mark the case recovered or increase recovered revenue. The UI continues to call all values synthetic until verified payment confirmation is implemented. | Create a link, refresh, and inspect batch metrics/audit. The only new state is link-created/pending; recovered amount and recovery rate do not increase. |
| Error redaction | Browser responses contain a short safe code/message and request ID, never Razorpay response bodies, HTTP authorization details, secrets, stack traces, raw customer data, or internal paths. Server logs use the request ID and sanitized metadata only (case ID, status category); no Authorization header or full provider payload. | Force DNS/network, 4xx, 5xx, and malformed-provider-response failures. Inspect browser, server log, and audit record for secret/PII/stack leakage. |
| Static-file path safety | The Node static handler maps URLs to an explicit allowlist or a normalized path inside one fixed public root. It rejects traversal before and after URL decoding (`../`, `%2e%2e`, backslashes, null bytes), does not directory-list, and cannot serve `.env`, server source, Git files, or parent directories. | Request `/../.env`, `/%2e%2e/.env`, `/%2e%2e%5c.env`, `/server.mjs`, `/.git/config`, and a missing path. Each is 403/404 with no file content. |
| Safe browser boundary | API is same-origin only, uses `Cache-Control: no-store` for API responses, and uses basic security headers appropriate for a local MVP (at minimum `X-Content-Type-Options: nosniff` and a restrictive `Content-Security-Policy`). Do not add a permissive `Access-Control-Allow-Origin: *`. | Make a cross-origin request from another local origin; it must not receive a usable CORS grant. Confirm API responses are not cached. |
| Auditability | A server-generated audit entry records request ID, case ID, policy version/result, merchant approval ID, generated reference ID, test-only mode, and state transition. It never stores the secret or full customer contact. | Create and repeat an approved link request. The audit shows one bounded action and enough identifiers to trace it without exposing secrets/PII. |

## Server contract for this phase

Keep the initial server deliberately small:

```text
POST /api/test/payment-links
request:  { "caseId": "RP-1048", "approvalId": "server-issued approval token" }
success: 201 { "requestId", "caseId", "referenceId", "status": "test_link_created" }
failure: 4xx/5xx { "requestId", "code", "message" }
```

The server must not return Razorpay's raw object, a provider authorization header, customer contact details, or a `short_url` that the UI can describe as sent. If showing the test URL helps a judge, label it clearly as an **unsent test link** and avoid automatically opening it.

For the hackathon's synthetic demo, an in-memory link/approval/audit store is acceptable, provided a restart loses it openly and duplicate prevention works during the process lifetime. Do not present it as immutable or production-ready persistence.

## Required later webhook verification (not part of link creation)

Do not treat the link-create response or a browser redirect as payment confirmation. Before any future version changes a case to paid/recovered, add a separate webhook path with these checks:

1. Read the **raw request body** and verify Razorpay's webhook signature with a dedicated `RAZORPAY_WEBHOOK_SECRET` using HMAC-SHA256 and `crypto.timingSafeEqual`. Reject a missing, malformed, or mismatched signature before parsing/trusting the event.
2. Confirm the event relates to a locally stored, server-generated **test** reference/link and that its currency and amount match the stored expected amount. Do not trust an ID, amount, or status supplied by the browser.
3. Handle provider retries idempotently: persist/retain the provider event ID or a stable event/link/status key, then ignore exact duplicates. Never add recovered value twice.
4. Transition to a recovered state only for Razorpay's documented completed/paid payment-link event and only after the checks above. Record the verified provider event ID, verification time, and before/after state in the audit trail.
5. Keep webhook responses terse, redact logs, return a non-2xx response for unverifiable events, and test valid, invalid-signature, wrong-link, wrong-amount, duplicate, and out-of-order events.

Until those checks exist, RecoveryPilot must remain explicit: a created link is a **test-mode pending action**, and its payment outcome is not proof of recovery.
