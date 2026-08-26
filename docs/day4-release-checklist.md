# Day 4 release checklist — RecoveryPilot

## Release verdict

**GO for the default local, no-key judge demo.** The release suite passed on
27 Aug 2026 and the product matches the Razorpay **AI Revenue Recovery**
track: it detects synthetic revenue at risk, chooses one explainable,
policy-bounded action, requires merchant approval where appropriate, and
leaves a truthful audit trail.

Do **not** claim production collection, customer messaging, live settlement,
or real recovered revenue. Default-mode results are labelled local simulations;
the optional Razorpay path is test mode only.

| Check | Result |
| --- | --- |
| `npm.cmd run check` | Passed: syntax, 60-case policy validation, deterministic explainability, webhook validation, and batch replay. |
| Policy replay | 60 cases: 30 ready, 22 approval-gated, 8 stopped; required-stop agreement **8/8**. |
| Deterministic replay | 52 eligible cases replayed; ₹256,219 fixture-simulated (evidence only, not a payment forecast). |
| Approval counterfactual | 22 gated cases; ₹102,195 policy-projected after approval (not a payment forecast). |
| `npm.cmd run test:server` | Passed: no-key fallback, server-owned inputs, static-file isolation, policy gates, bad-signature rejection, body limits, and credential redaction. |

## Exact judge-demo preparation

1. In the project folder, run `npm run check`, then `npm run dev`.
2. Open `http://localhost:5173`; go to **Batch report** and select **Reset demo state**.
3. Confirm the chip says **Demo mode** and the UI says synthetic data / demo
   fallback / no test keys. Do not add test credentials for the backup video.
4. Start on **Overview**, then open **Agent control loop**. State the visible
   contract: *Observe → Diagnose → Gate → Act once → Verify*.
5. Open `RP-1030` (₹15,999 abandoned checkout). Show the explicit approval
   gate, bounded Payment Link recommendation, and synthetic-data notice.
6. Approve and run it **once**. In demo mode this must be described as a local
   simulation: no Razorpay link, message, charge, or customer contact occurs.
7. Open `RP-1045` (₹9,999 high-risk failed payment) and show that the stopped
   case has no action path.
8. Finish in **Batch report**: show policy replay evidence and audit trail;
   say that a created test link is not recovered money and only a matching,
   signed, idempotent test webhook can update the separate verified metric.
9. Capture the Overview, `RP-1030`, `RP-1045`, and final Batch report. Record
   the 90-second fallback walkthrough before changing anything else.

## Optional test-mode rehearsal

Only do this if the team has disposable `rzp_test_...` credentials and can
rehearse a signed local webhook. Keep `.env` uncommitted and restart the server
after changing it. Use only `RP-1030`; test-link creation is **pending**, not
recovered revenue. Reset browser state after every server restart because the
server ledger is intentionally in memory.

## Release risks and handling

| Severity | Finding | Release handling |
| --- | --- | --- |
| Non-blocking | Optional test-mode flow has contract tests but no recorded live Razorpay Test Mode rehearsal in this release pass. | Use the no-key demo as the primary/backup recording; rehearse test mode only if it will be shown. |
| Non-blocking | Browser state persists locally, so prior approvals alter labels and amounts. | Reset demo state immediately before every demo, screenshot, and recording. |
| Non-blocking | Server approvals/link/webhook ledger is in memory and clears at restart. | Do not restart mid-test-mode walkthrough; reset browser state if a restart is necessary. |
| Documentation hygiene | Older design docs now carry a clear historical-note banner because they predate the implemented server contract. | Use `docs/submission-kit.md`, `docs/day3-demo-acceptance.md`, this checklist, and `README.md` as the release source of truth. |

## Final no-go conditions

Pause submission/recording if either automated command fails, the mode is not
**Demo mode** for the backup route, `RP-1030` does not show an approval gate,
`RP-1045` can execute an action, a screenshot exposes a secret, or any copy
suggests a simulated/test event is a real collection or settlement.
