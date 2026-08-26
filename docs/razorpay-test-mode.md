# Razorpay Test-Mode Payment Link Contract

> **Historical design note:** this early contract predates the implemented
> RecoveryPilot server and uses obsolete routes and the old `RP-1048` example.
> Do not use it for the demo or submission. The current implementation is
> documented in the [README](../README.md),
> [Day 3 demo acceptance](day3-demo-acceptance.md), and
> [submission kit](submission-kit.md); the supported test-link demo case is
> `RP-1030`.

This is an **optional backend integration contract** for RecoveryPilot. It turns a
merchant-approved `send_invoice_reminder` into one Razorpay **Standard Payment
Link** in **test mode only**. It does not send a message to a customer and does
not represent live money collection.

## Non-negotiable boundary

- The browser must never call Razorpay directly or receive a Razorpay key secret.
- Only a server-side route may hold `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
- The service must fail closed unless `RAZORPAY_MODE=test` and the configured key
  is a test key. There is no live-mode fallback, switch, or configuration exposed
  to the UI.
- Creating a link is permitted only after an explicit, server-recorded merchant
  approval for this exact case, amount, currency, and action. A client-supplied
  amount, customer contact, or action policy is never trusted.
- Creation and the returned provider identifiers must be written to the
  append-only audit trail before the response is returned.

## RecoveryPilot route

`POST /api/recovery/cases/:caseId/payment-link`

The authenticated merchant is determined by the server session, not by a
merchant ID supplied in the body. The route is an intentional creation endpoint;
protect it with normal session/CSRF controls and rate limits.

### Browser request

```json
{
  "approvalId": "apr_01J...",
  "idempotencyKey": "6b9e2a0c-..."
}
```

| Field | Rule |
| --- | --- |
| `approvalId` | Server-issued approval record for the exact case and recommended action. It must be unconsumed, owned by the signed-in merchant, and not expired/revoked. |
| `idempotencyKey` | A new opaque UUID for this approval attempt. Store it with the resulting link so a double-click/retry returns the original result rather than creating a second link. |

The client deliberately does **not** send an amount, currency, recipient,
reference ID, expiry, Razorpay mode, or `notify` choice. The server re-evaluates
the case status and stopping policy (risk hold, retry/contact cap, low-value
rule, and approval threshold) immediately before it creates the link.

### Successful response (`201 Created`)

```json
{
  "caseId": "RP-1048",
  "approvalId": "apr_01J...",
  "provider": "razorpay_test",
  "paymentLink": {
    "id": "plink_...",
    "url": "https://rzp.io/i/...",
    "referenceId": "rp-RP1048-01J8K2",
    "amountSubunits": 2050000,
    "currency": "INR",
    "status": "created",
    "expiresAt": "2026-08-24T12:00:00Z"
  },
  "delivery": {
    "razorpayNotificationsSent": false,
    "customerMessageSent": false,
    "nextStep": "Merchant may review and send the link through an approved channel."
  },
  "auditEventId": "audit_01J..."
}
```

`200 OK` with this same representation is acceptable when the idempotency key
matches an already-created link. Do not treat a created link as a paid or
recovered payment: `created` only means Razorpay created the test link.

### Expected safe failures

| Status | Code | Meaning |
| --- | --- | --- |
| `401` | `UNAUTHENTICATED` | No valid merchant session. |
| `403` | `APPROVAL_REQUIRED` | Approval is absent, belongs to another merchant, has expired, or does not match the case/action. |
| `409` | `POLICY_STOPPED` | The case is now blocked by a risk hold, retry/contact cap, or another server-side stopping rule. |
| `409` | `LINK_ALREADY_EXISTS` | An active link already exists for this approval under a different idempotency key; return its safe summary instead of creating another. |
| `422` | `CASE_NOT_ELIGIBLE` | Case is resolved, cancelled, has no valid amount/currency, or lacks the minimum verified customer data required by the chosen delivery plan. |
| `502` | `RAZORPAY_TEST_ERROR` | Razorpay rejected/failed the request. Store a redacted provider error and audit it; never reveal API credentials. |
| `503` | `TEST_MODE_NOT_CONFIGURED` | Test-only credentials/mode guard are missing or invalid. |

## Server-to-Razorpay request

After all gate checks, the backend uses HTTP Basic authentication with the test
key ID and secret to call Razorpay's documented endpoint:

`POST https://api.razorpay.com/v1/payment_links`

Example payload for the ₹20,500 RP-1048 case:

```json
{
  "amount": 2050000,
  "currency": "INR",
  "accept_partial": false,
  "upi_link": false,
  "reference_id": "rp-RP1048-01J8K2",
  "description": "RecoveryPilot test: invoice RP-1048",
  "expire_by": 1787572800,
  "notify": { "sms": false, "email": false },
  "reminder_enable": false,
  "notes": {
    "recovery_case_id": "RP-1048",
    "approval_id": "apr_01J...",
    "environment": "test"
  }
}
```

`expire_by` is calculated at request time as a Unix timestamp: prefer a short,
bounded expiry such as 72 hours, but always at least 15 minutes in the future
and never more than six months after creation. `amount` is an integer in the
currency's smallest unit—₹20,500 is `2,050,000` paise, not `20,500`.

Use a server-generated, unique `reference_id` of 40 characters or fewer, for
example `rp-{normalizedCaseId}-{shortApprovalNonce}`. Persist the generated
reference before/atomically with the outbound request. If a provider call times
out, query/reconcile by the stored reference before any retry; Razorpay rejects
duplicate reference IDs.

`upi_link` is explicitly `false` (or omitted) so this is a Standard Payment
Link. Razorpay documents that UPI Payment Links are not supported with test API
keys. Razorpay notifications and Razorpay reminder scheduling are deliberately
disabled. Delivery, if the product later enables it, must be a separate
merchant-approved operation with its own consent, channel policy, and audit
entry.

Only return the allowlisted data shown above from Razorpay's response: `id`,
`short_url`, `reference_id`, `amount`, `currency`, `status`, and `expire_by`.
Do not pass the raw provider response to the browser.

## Payment confirmation is a separate workflow

Creating a link must not update RecoveryPilot's recovered-money metric. Mark a
case recovered only after server-side verification of a paid/captured result.
For a redirect callback, Razorpay instructs integrators to verify the returned
`razorpay_signature`; a production-ready implementation should also verify
webhook authenticity, deduplicate events, reconcile the expected payment-link
ID/reference/amount/currency, and write a new audit event. This is intentionally
out of scope for the create-link route.

## Test-mode limits and caveats

- Razorpay currently limits a business to **30 Payment Links in test mode**;
  avoid batch creation and reuse/replay fixtures during a demo.
- A Standard Payment Link test is only a test payment flow. Never label a
  successful test outcome as actual revenue or a real customer contact.
- Razorpay states that supplied email/phone details are not auto-populated on
  the hosted checkout page; do not promise that they will be.
- The expiry and customer-name requirements can be enforced differently for
  some Razorpay accounts, so validate the account's test-mode behavior before a
  live demo.
- This document does not authorize use of live keys, automatic reminders,
  automatic retries, or a messaging integration.

## Official Razorpay references

- [Create a Standard Payment Link API](https://razorpay.com/docs/api/payments/payment-links/create-standard/) — endpoint, Basic-auth example, request/response schema, amount units, unique reference ID, expiry, status, and current test-mode limit.
- [Create a Payment Link guide](https://razorpay.com/docs/payments/payment-links/create/) — test-mode recommendation and test-payment flow.
- [Payment Links API overview](https://razorpay.com/docs/api/payments/payment-links/) — lifecycle operations and notification endpoint context.
