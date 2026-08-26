# RecoveryPilot integration QA plan

> **Historical design note:** this pre-implementation test plan contains an
> obsolete API shape and `RP-1048` examples. Use
> [day3-demo-acceptance.md](day3-demo-acceptance.md),
> [day4-release-checklist.md](day4-release-checklist.md), and the README for
> the current `RP-1030` test-link route and demo procedure.

## Scope

This plan verifies the optional Razorpay **test-mode payment-link** integration without weakening the existing local, synthetic demo. No test key is required for the primary demo path. A created payment link is an action request, **not** evidence that payment was collected.

## Test matrix

| ID | Mode / setup | Steps | Expected result | Automation candidate |
| --- | --- | --- | --- | --- |
| I01 | Demo / no-key mode | Start the app with no Razorpay environment variables. Open an approval-required case, approve it, and run the action. | App remains usable; it explicitly uses the deterministic simulated outcome. No request is made with a missing key and no `actual` payment-link or settlement claim appears. | Browser smoke test + `npm run check` |
| I02 | Server available | Request `GET /api/health`. | `200` JSON response includes an unambiguous healthy status and integration mode (`demo`, `unconfigured`, or `test`). It must not return secrets. | `curl`/Node assertion |
| I03 | API unavailable | Stop the optional API server, or make `/api/payment-links` return network failure/`503`. Approve an eligible case and attempt the action. | The UI reports that the test-link service is unavailable, records a failed/fallback audit event, makes no simulated-recovered claim, and offers the local simulated action only if the merchant explicitly chooses it. Retry must be safe. | Mock `fetch` / Playwright route |
| I04 | Configured test-mode, mocked provider | Supply test-only configuration and mock a valid provider response for an approved eligible case. | One request carries only the approved case/action fields; a `201`/`200` response with a test-mode link ID and URL produces a **Test payment link created** status, its link/ID, and an audit entry. It does not mark the case paid or increase simulated-recovered value. | API contract test + browser test |
| I05 | Duplicate approval | Double-click Approve/create, submit twice, refresh and retry, and replay the same request/idempotency key. | Exactly one link/action record is created. The second UI attempt is disabled or reports existing action; server responds idempotently with the original result (or a safe `409`). Metrics and audit have one approval and one link-creation event. | Browser double-click + API idempotency test |
| I06 | Disclosure copy | Inspect no-key, fallback, simulated result, and configured test-link success states. | Copy distinguishes simulated local outcomes from test-link creation precisely; neither state says money was recovered, collected, settled, or charged unless a separately verified payment webhook exists. | DOM text assertion |

## Minimal contract to test

Use a mock rather than real credentials in automated checks.

```json
POST /api/payment-links
{
  "caseId": "RP-1048",
  "action": "send_invoice_reminder",
  "amount": 20500,
  "approved": true,
  "idempotencyKey": "unique-per-approved-action"
}
```

```json
201 Created
{
  "mode": "razorpay_test",
  "status": "payment_link_created",
  "paymentLinkId": "plink_test_RP1048",
  "shortUrl": "https://rzp.io/i/test-demo-link",
  "caseId": "RP-1048"
}
```

Required negative cases: missing approval (`403`), policy-stopped case (`422`), malformed amount/action (`400`), duplicate idempotency key (same result or `409`), and provider/network failure (`502`/`503` with no accidental fallback to a paid/recovered state).

## Required UI wording

Use these meanings consistently in the case detail, toast, report, and audit:

| Situation | Required meaning / acceptable copy |
| --- | --- |
| No key / demo default | **“Simulated local demo — no Razorpay payment link was created.”** |
| API unavailable | **“Test-mode payment-link service is unavailable. No link was created and no customer was contacted.”** |
| Mocked/configured success | **“Razorpay test-mode payment link created. This is not a payment, charge, settlement, or recovered revenue.”** |
| Simulated recovery outcome | **“Simulated local outcome — no real money was collected.”** |
| Confirmed payment (future only) | Only after verified webhook: **“Test-mode payment confirmed.”** Keep it separate from production settlement language. |

Do not label a newly created link as “recovered”, “paid”, “collected”, or “settled”. If the current batch metric remains synthetic, its label must continue to say **Simulated recovered**.

## Best no-key judge demo

1. Start in default demo mode and point out **“Synthetic data · Razorpay test mode · no live customer action.”**
2. Open `RP-1048` from **Needs approval**. Explain the ₹20,500 invoice, the one-reminder recommendation, and the approval gate.
3. Approve and run the **simulated local action**. State aloud: “No key is configured, so this is the safe deterministic demo path; no customer is contacted.”
4. Open **Batch report**. Show the simulated-only metric change and two audit events (merchant approval and demo action).
5. Open stopped case `RP-1045`. Show the high-risk policy block and close with: “The agent knows both when to act and when to stop.”

This path is preferable to a partially configured integration: it is deterministic, clear about its boundary, and proves the full approve → bounded action → audit loop without implying a real payment.
