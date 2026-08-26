# Day 3 demo acceptance — RecoveryPilot

## Release verdict

**GO for a local, no-key judge demo.** The deterministic policy, explainable
planner, signed-webhook ledger, and server safety suites all pass. The product
is appropriately focused for the Razorpay AI Revenue Recovery track: one
governed recovery loop, rather than a broad finance platform.

**Do not represent the optional test-key flow as production collection.** It is
a local, test-only integration proof. No real Razorpay keys, public webhook, or
test payment was used during this QA pass.

### Evidence run on 21 Aug 2026

| Command | Result |
| --- | --- |
| `npm run check` | Passed: syntax; 60 cases; 30 ready, 22 approval-required, 8 stopped; deterministic plan validation; raw-body HMAC, amount-match, duplicate, and out-of-order webhook tests. |
| `npm run test:server` | Passed: no-key fallback, server-owned inputs, static-file isolation, policy gates, invalid signature, body limits, and secret redaction. |
| Local browser smoke check | No warnings/errors. At 320 px the page width equalled the viewport (no horizontal page overflow) and visible primary CTAs were not clipped. |

## Clean-browser starting point

Before recording or presenting, open **Batch report → Reset demo state**. This
is required because the UI intentionally saves its synthetic session in browser
storage.

The baseline must then show the following values:

| Item | Expected baseline |
| --- | --- |
| Mode chip | **Demo mode** |
| Disclosure | **Synthetic data · Demo fallback · no test keys** |
| Batch size / at-risk value | **60** synthetic payment events / **₹392,909** |
| Policy split | **30 ready**, **22 approval-required**, **8 stopped** |
| Simulated recovered | **₹27,700** / **7.1%** of at-risk value |
| Verified test-mode recovery | **₹0** |
| Preloaded simulated results | `RP-1008`, `RP-1012`, and `RP-1024` only |
| Selected demo case | `RP-1030` — Customer W-053, abandoned checkout, **₹15,999**, action **Send a fresh payment link**, **Approval required** |
| Safe-restraint case | `RP-1045` — Customer AH-301, failed payment, **₹9,999**, action **Do not contact**, **Stopped** |

The exact baseline is more important than a particular clock time in audit
rows. Timestamps are generated locally and will vary.

## Two-minute judge test — no-key demo (required)

This is the primary, reliable demo route. It requires only Node.js and the
local app; it sends no request to Razorpay and contacts no customer.

1. Start `npm run dev`, open `http://localhost:5173`, and reset the demo.
   - Expected: the top chip says **Demo mode** and the disclosure says
     **Demo fallback · no Razorpay test keys configured**.
   - Expected: the overview has **₹3.9L** at risk, **₹27.7K** simulated
     recovered, **0 verified**, and **8** stopped by policy.
2. Open **Agent control loop**.
   - Expected visible contract: **Observe → Diagnose → Gate → Act once →
     Verify**.
   - Expected wording: **Deterministic policy planner v1** and **Structured
     rules decide; language only explains.**
   - Expected Gate count: 8 blocked, 22 requiring merchant approval.
3. Open `RP-1030` from the recovery queue.
   - Expected status: **Approval required**.
   - Expected recommendation: **Send a fresh payment link** with projected
     demo value **₹6,720** and the policy boundary **High-value action requires
     merchant approval**.
   - Expected test-mode preview: **Demo fallback · no test keys**. The detail
     must also say the case is synthetic and no customer will be contacted.
4. Choose **Approve & run simulated action** and confirm it once.
   - Expected modal copy: **No Razorpay test keys are configured** and the
     action will be a **clearly labelled local simulated outcome**.
   - Expected case transition:
     `Approval required → Resolved` (`simulated_recovered`).
   - Expected toast: **₹15,999 recorded as a local simulated recovery. No
     Razorpay link or customer contact occurred.**
   - Expected audit additions for `RP-1030`, in order: `merchant_approved`,
     then `simulated_action_run`. Both state that no live customer contact,
     charge, or real money collection occurred.
5. Open **Batch report**.
   - Expected simulated recovered value: **₹43,699** (shown compactly as
     **₹43.7K**) and **11.1%** of at-risk value.
   - Expected verified test-mode recovery: **₹0**.
   - Expected case count effects: one fewer visible approval; `RP-1030` is an
     actioned simulated result. Policy counts remain 30 ready / 22 approval /
     8 stopped because the engine continues to describe its underlying batch
     recommendation, while status shows the executed state.
6. Open `RP-1045`.
   - Expected status: **Stopped**, no active execution control, and the heading
     **Why recovery is blocked**.
   - Expected reason: **High-risk or dispute signal: recovery contact is
     blocked and requires a separate risk workflow.**
   - Expected guard: no customer contact, retry, approval, simulated recovery,
     or link is available.

## Optional test-key mode acceptance

Use only local `rzp_test_...` credentials and a non-committed `.env`. This is
an integration rehearsal, not the default judge route.

| Setup / action | Expected visible state | Expected metric and audit effect |
| --- | --- | --- |
| Test key ID + secret, no webhook secret; restart server | Chip: **Test link ready**. Detail: **Razorpay test link · webhook pending**. | No verified recovery can be recorded. |
| Test key ID + secret + webhook secret; restart server | Chip: **Test + webhook**. Disclosure: **Signed test webhook ready**. | Report continues at ₹0 verified until a matching signed event arrives. |
| Reset, then approve `RP-1030` | Modal button: **Approve & create test link**. | Browser records `merchant_approved`; server also records approval before a provider call. |
| Razorpay accepts link creation | `RP-1030`: **Approval required → Creating test link → Test link created**. A link called **Open created Razorpay test Payment Link** is visible. | Simulated recovered remains unchanged; verified remains **₹0**. Audit event: `razorpay_test_link_created`, explicitly saying it is pending and no recovery is confirmed. |
| Matching, valid, signed `payment_link.paid` webhook | Within the UI’s 5-second polling interval: `Test link created → Verified recovered`. | Exactly **₹15,999** appears under verified recovery and `razorpay_test_payment_verified` is added once. Copy must say **test-mode verification, not a live settlement**. |
| Duplicate event ID, wrong link/reference, wrong amount, uncaptured payment, invalid signature, or a server restart | No verified status transition. A restart clears the in-memory provider ledger. | No increase in verified amount; never re-create a link solely to recover after restart. |

The test-key flow only supports the payment-link route. `RP-1030` is the
approved judge case. Invoice reminders, retries, and merchant escalation stay
as labelled local simulations even when test keys exist.

## Interaction, accessibility, and responsive acceptance

- At desktop and at **320 px**, navigation, the selected case, its status,
  policy reason, and the primary CTA must remain visible and readable. Tables
  may scroll inside their own region; the page must not have horizontal
  overflow.
- Complete the no-key route with `Tab`, `Shift+Tab`, `Enter`, and `Space`.
  Check that navigation, queue tabs/search, case opening, modal Cancel/Confirm,
  and report controls have a visible focus state and a logical order.
- Dialogs must expose a title and open with focus on the first action. Close a
  dialog with Cancel and confirm focus returns to a useful next control.
- Do not rely on colour alone: all key states must retain text labels including
  **Approval required**, **Stopped**, **Resolved**, **Test link created**, and
  **Verified recovered**.
- Check browser console after the walkthrough. Release criterion: no new
  JavaScript errors or warnings caused by the flow.

## Persistence and reset caveats

- Browser state is stored locally under the RecoveryPilot demo key. Refreshing
  preserves synthetic case status and audit history; it does not make the demo
  data real or durable.
- **Reset demo state** returns the browser to the documented baseline. Use it
  before every judge recording. It does not reset the server process.
- The test-link approval/link/webhook ledger is intentionally in memory. A
  server restart clears pending provider state even if the browser remembers a
  created-link display. For a test-key rehearsal, reset the browser state after
  every server restart before creating another link.
- Never commit `.env`, display a key in the UI, or expose a public webhook URL
  in screenshots unless it is a disposable test endpoint.

## Remaining non-blocking risks

1. The test-key/UI flow was verified by automated contract and webhook tests,
   not against a real Razorpay Test Mode account in this QA run. Rehearse it
   once with a disposable test account only if the team intends to show it.
2. This is a local MVP: no authentication, database, durable audit ledger,
   live customer messaging, or production settlement claim exists. State that
   plainly if asked.
3. A non-baseline browser session can make labels/counts differ from this
   document. Reset immediately before presenting.

No release-blocking defect was found for the no-key, two-minute judge demo.
