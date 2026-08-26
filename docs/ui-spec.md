# RecoveryPilot UI specification

## Purpose and demo promise

RecoveryPilot is a dark finance-operations workspace for a merchant to move from **revenue at risk** to a **safe, auditable recovery decision**. The interface should make a judge understand the whole loop at a glance:

1. a batch has money at risk;
2. the recovery agent prioritises the right cases;
3. each action is bounded by a policy and, where necessary, merchant approval;
4. results are measured and every event is auditable.

All displayed payment events and outcomes must be labelled **Simulated batch data**. Any payment-link or action integration must be labelled **Razorpay test mode**. Use language such as “simulated amount recovered,” never “money recovered.”

## Information architecture

The app has a persistent left rail on desktop and four primary views:

| Route/view | User question it answers | Primary proof for judges |
| --- | --- | --- |
| Overview | What is the batch opportunity and what should I do next? | Quantified at-risk batch, simulated recovery outcome, safety controls |
| Recovery queue | Which individual cases should be acted on? | Explainable prioritisation and stopped/approval states |
| Case detail | Why this action, and can I approve it safely? | Bounded policy, human approval, before/after audit events |
| Batch report & audit | What happened across the batch and what was deliberately not actioned? | Measured outcome, exception list, full audit trail |

Desktop navigation: `Overview`, `Recovery queue`, `Batch report`, then a compact bottom rail card reading `Test mode · outcomes simulated`. Case detail opens as a full view on narrow screens and as a right-side detail panel/drawer from the queue on wide screens.

### Shared shell

- **Top bar:** RecoveryPilot wordmark, merchant selector (`Aster & Co.`), batch selector (`August recovery batch`), a green-neutral connection chip `Test mode`, and a circular merchant avatar.
- **Left rail:** 240 px wide desktop; logo at top; nav items with icon, label, optional count badge; a small policy health card at the bottom showing `4 guardrails active` and link `View policy`.
- **Page header:** eyebrow (for example `AUGUST RECOVERY BATCH`), page title, one-sentence task-focused subheading, and one contextual primary action maximum.
- **Persistent data disclaimer:** never visually dominate, but always be accessible in the top bar and in the report footer: `Simulated data • Razorpay test mode • No customer action is live`.

## View 1 — Overview

### Objective

Give a decisive operator summary within five seconds, then point them to the most valuable action requiring review.

### Layout and content

1. **Header**
   - Eyebrow: `AUGUST RECOVERY BATCH`
   - H1: `Recover revenue without chasing the wrong customer.`
   - Supporting copy: `RecoveryPilot has triaged 100 at-risk payment events using your bounded recovery policy.`
   - Right-side action: `Review 8 approvals` with an amber count badge.

2. **Metric row: four equal cards (two by two on tablet, horizontal scroll avoided)**
   - `₹1,25,000` / **At risk** / `100 payment events`
   - `₹42,600` / **Simulated recovered** / `34.1% of batch value` / small upward delta `+₹8,200 after retry sequence`
   - `18` / **Safely actioned** / `11 links • 7 retries`
   - `8` / **Stopped by policy** / `No customer contact sent`
   Each card has a quiet border, small icon, high-contrast value, and a sparkline/mini segmented bar only if real data is available. Do not invent predictive precision.

3. **Recovery opportunity panel (wide, primary visual)**
   - Title: `Your next safest recovery opportunity`
   - Example case: `INV-1048 · ₹12,500 · CloudKraft Studios`
   - Status pill: `Approval required`
   - Recommendation: `Send a Razorpay test-mode payment link`
   - Reason sentence: `Invoice is 4 days overdue, contact is verified, and no reminder has been sent in 7 days.`
   - Policy chips: `Value ≥ ₹10,000`, `One contact remaining`, `Manual approval`
   - Actions: solid amber `Review case`; secondary `Why this action?`
   - Right mini-stepper: `Detected → Diagnosed → Awaiting approval → Simulated outcome`, with first two complete, third active.

4. **Two-column lower area**
   - **Recovery funnel** (about 60% width): horizontal bar or concise funnel: `100 at risk → 34 eligible → 18 actioned → 13 simulated paid → ₹42,600 simulated recovered`. Each stage has a tooltip describing exactly what filtered cases out.
   - **Guardrails active** (about 40% width): a compact checklist of `Retry cap: 2`, `High-risk cases stopped`, `High-value actions require approval`, `Audit event per decision`. Include `8 actions prevented` in green/neutral rather than alarming red.

5. **Recent agent decisions**
   - 4–5 activity rows: timestamp, decision label, case ID, reason fragment, status. Example: `10:42 · Recommended payment link · INV-1048 · verified contact, 4 days overdue · Awaiting approval`.
   - Link `Open complete audit`.

### Overview interactions

- Metric cards link to a filtered queue only when the destination is useful (e.g., `8 stopped` opens stopped cases).
- `Review 8 approvals` and the opportunity CTA open the selected case detail.
- Hover/focus on funnel stages explains count and value—not a vague algorithmic claim.

## View 2 — Recovery queue

### Objective

Make the agent’s prioritisation transparent and let a merchant scan all case states without losing the batch context.

### Header and controls

- H1: `Recovery queue`
- Supporting copy: `34 eligible cases ranked by expected value, recoverability, and policy boundaries.`
- A compact summary right-aligned: `₹78,400 eligible value`.
- Tabs with counts: `Needs approval (8)`, `Ready to run (10)`, `In progress (8)`, `Stopped (8)`, `All (100)`.
- Filter controls: event type, amount range, confidence/recoverability, policy outcome; text search by customer, email, case ID, or invoice. Filters use a single `Filters` popover on smaller screens.
- Sort default: `Priority: highest`; alternates `Value`, `Oldest first`, `Policy state`.

### Desktop table

Use a dense but breathable table. Row clicks open case detail. Columns:

| Column | Display rule |
| --- | --- |
| Priority | 1–3 vertical severity mark plus `High`, `Medium`, or `Low`; do not imply fraud severity |
| Customer / case | Customer name primary; `INV-1048` or `PAY-2048` secondary |
| Event | `Failed payment`, `Abandoned checkout`, or `Overdue invoice`; include relative age |
| Value at risk | INR with monospace/tabular numerals, e.g. `₹12,500` |
| Diagnosis | Plain-language concise cause, e.g. `Verified invoice overdue 4d` |
| Recommended action | `Send payment link`, `Retry tomorrow`, `Escalate to merchant`, or `Stop` |
| Policy status | one unambiguous pill: `Approval required`, `Ready`, `Running`, `Stopped`, `Resolved` |

For stopped cases, dim the row only slightly. Preserve readability and show the precise stop reason under the diagnosis: `Stopped: retry cap reached` or `Stopped: low value below ₹250 policy floor`.

### Mobile queue

Replace the table with full-width case cards. Each card has priority mark, customer/case, amount, one-line diagnosis, recommended action, status pill, and chevron. Keep the active tab and result count visible. Do not require horizontal table scrolling.

### Queue interactions and states

- Selecting a row opens detail without losing filters or scroll position.
- Multi-select/bulk run is deliberately absent for the MVP: it conflicts with the proof that each action is bounded. Show a succinct helper note in `Ready to run`: `Actions are reviewed and run per case to preserve auditability.`
- Empty search/filtered state: `No recovery cases match these filters` with `Clear filters`.
- Loading state: 6–8 skeleton rows, preserving the column layout.
- Error/unknown state: a non-destructive banner `This case could not be classified. It has been held for manual review.` Never silently recommend an action.

## View 3 — Case detail and approval

### Objective

This is the critical demo view: prove that the agent recommendation is explainable, limited, approvable, and recorded before an action runs.

### Layout

On desktop, use a 560–640 px right-side panel with independent scroll; on mobile, use a dedicated page with sticky bottom actions. Place the most consequential information before the fold.

1. **Identity block**
   - Back/close control; `OVERDUE INVOICE` eyebrow
   - `INV-1048` and `CloudKraft Studios`
   - value `₹12,500 at risk`, issued/failed date, customer email masked after initial characters if shown
   - state pill `Approval required`

2. **Recommendation card (visually primary)**
   - Label: `RecoveryPilot recommends`
   - H2: `Send one Razorpay test-mode payment link`
   - Confidence/recoverability shown as a human-readable band, e.g. `High recoverability`, never an unsupported percent unless a deterministic score is explicitly documented.
   - Explanation bullets:
     - `Invoice is 4 days overdue.`
     - `Customer has a verified contact and no contact in the last 7 days.`
     - `This is the first recovery attempt.`
   - Expected simulated outcome (clearly labelled): `If paid: ₹12,500 simulated recovery`.

3. **Policy boundary card**
   - Heading: `Why approval is required`
   - Three rule/result rows: `Amount is above ₹10,000 → merchant approval required`; `Contact attempts: 0 of 1 remaining → permitted`; `Risk checks: clear → permitted`.
   - A plain statement: `This action can send exactly one payment link. It cannot retry a charge, change an amount, or contact the customer again after this attempt.`
   - Link/button `View recovery policy` opens a lightweight modal with all guardrails.

4. **Action preview**
   - A non-editable preview of the action payload: recipient, `₹12,500`, expiry (`72 hours`), message subject `Your payment link for invoice INV-1048`, and integration badge `Razorpay test mode`.
   - Do not include private customer data in screenshots beyond synthetic values.

5. **Decision timeline**
   - Events like `Detected`, `Diagnosed`, `Recommendation generated`, `Approval requested`, then later `Approved by merchant`, `Test link created`, `Simulated payment outcome`.
   - Every event includes a time, actor (`RecoveryPilot`, `Merchant` or `System`), and immutable reason/result.

6. **Sticky actions**
   - Main: `Approve & create test link` (amber)
   - Secondary: `Stop recovery` (outlined/destructive text only after a confirmation step)
   - Tertiary: `Request changes` or `Return to queue` only if implemented; do not make choices appear live when they are not.

### Approval, action, and stop interactions

- Clicking approval opens a confirmation modal—not a native browser confirm.
  - Title: `Approve one bounded recovery action?`
  - Summary: `A single Razorpay test-mode payment link for ₹12,500 will be created. The outcome is simulated; no real customer will be contacted.`
  - Buttons: `Cancel`; `Approve & create test link`.
- While running: disable duplicate action, use a step status `Creating test link…`, and keep the policy card visible.
- Success: status changes to `Test link created`; timeline appends event; overview and report metrics update only when the simulated payment outcome is completed. Toast: `Test-mode link created and recorded in the audit trail.`
- Stop: require a reason selection (`Customer dispute`, `Merchant prefers manual follow-up`, `Other`) then write an audit event. Case becomes `Stopped`, is removed from approval tab, and no recovery amount is added.
- Already-actioned/immutable: all action buttons are disabled with explanation `This case has already reached its policy limit.`

## View 4 — Batch report and audit

### Objective

Make the scorecard honest: show recovery across the complete batch, the exceptions, and every attempted action—rather than a cherry-picked win.

### Layout and content

1. **Header**
   - H1: `Batch recovery report`
   - Supporting copy: `August recovery batch · 100 synthetic events · results are simulated.`
   - Secondary action: `Export report` only if it genuinely produces a local file; otherwise use `Copy batch summary`.

2. **Outcome scorecard**
   - `₹1,25,000` total value at risk
   - `₹42,600` simulated recovered
   - `34.1%` simulated value recovery rate
   - `13 / 18` simulated paid after action
   - Small methodology label: `Recovery rate = simulated recovered ÷ total batch value at risk`.

3. **Batch breakdown**
   - A stacked horizontal chart/list, accessible in text form:
     - `Recovered: ₹42,600 · 13 cases`
     - `In progress: ₹21,800 · 8 cases`
     - `Awaiting approval: ₹14,000 · 8 cases`
     - `Stopped by policy: ₹11,600 · 8 cases`
     - `Not eligible/unresolved: ₹35,000 · 63 cases`
   - Values must reconcile to the shown batch total. Use exact fixture numbers when data specialist provides them; do not hard-code contradictory examples.

4. **Policy and exception card**
   - Headline: `8 customer actions deliberately prevented`
   - Grouped exception reasons with count and value: retry cap, high-risk/low confidence, low-value floor, missing verified contact, unclassified. Link each group to the matching queue filter.
   - A small compliance note: `No action was taken without policy eligibility; high-value cases required merchant approval.`

5. **Audit trail**
   - Filterable table/timeline with columns `Time`, `Case`, `Actor`, `Event`, `Reason / policy evidence`, `Result`.
   - Example: `10:46 | INV-1048 | Merchant | Approved test-mode payment link | Amount ≥ ₹10,000 requires merchant approval | Link created`.
   - Timeline/table must retain stop events and failed/held outcomes; do not show success-only history.
   - Expandable audit rows can expose minimal structured metadata: action ID, policy version, previous state, next state. Keep raw JSON hidden by default.

### Report interactions and states

- Filters: event/result status, date/time (in MVP: batch session), case ID.
- A `How results are calculated` disclosure restates that all outcomes are synthetic and deterministic.
- Empty audit state should be reachable for a new batch: `No decisions recorded yet. Review an eligible recovery case to begin.`

## Visual system

### Direction

The aesthetic is premium, calm, and operational—closer to a modern finance console than a chatbot. Dark surfaces make monetary values and status states instantly scannable. Avoid stock illustrations, giant gradients, excessive glass effects, and generic “AI sparkle” motifs.

### Design tokens

| Token | Suggested value | Use |
| --- | --- | --- |
| `--bg-canvas` | `#0D0B09` | app background |
| `--bg-surface` | `#15120F` | cards, rail, panels |
| `--bg-raised` | `#1D1915` | hover/selected states |
| `--border-subtle` | `#312B24` | dividers and card outlines |
| `--text-primary` | `#F4EEDF` | titles and primary values |
| `--text-secondary` | `#B9B0A4` | supporting copy |
| `--text-muted` | `#80776C` | metadata |
| `--accent-amber` | `#E7AD45` | primary CTA, active nav, pending approval |
| `--accent-amber-soft` | `#3A2B15` | amber tag background |
| `--success` | `#75B798` | resolved/eligible/safe states |
| `--success-soft` | `#183328` | success tag background |
| `--danger` | `#D97C72` | stopped/error only |
| `--danger-soft` | `#3A1E1C` | danger tag background |
| `--info` | `#81A9D8` | running/informational states |

Use status colours with an icon/text label, not colour alone. Target WCAG AA contrast; amber body text must be tested against dark surfaces before use.

### Typography and spacing

- Use an installed/system sans stack, e.g. `Inter, ui-sans-serif, system-ui, sans-serif`; avoid loading a dependency merely for type.
- Page titles: 32–38 px / 1.1 / 650–700 weight. View titles never exceed two lines on mobile.
- Key metric values: 28–34 px / 1 / 650 with tabular numerals.
- Section titles: 16–18 px / 1.3 / 600.
- Body: 14–15 px / 1.5. Supporting metadata: 12–13 px.
- Use a 4 px base spacing grid: 8, 12, 16, 20, 24, 32, 40, 48. Standard card padding is 20–24 px; 12 px between related elements; 24 px between sections.
- Use `font-variant-numeric: tabular-nums` for all money, counts, dates, and audit timestamps.

### Components

- Card radius: 14–16 px. Button/input radius: 9–10 px. Avoid pill-shaped large buttons; pills are reserved for statuses and small filters.
- Buttons: primary amber with near-black label; secondary dark surface with outlined border; destructive is muted outline rather than loud solid red.
- Status badges have explicit text and an optional 6 px dot: `Approval required`, `Ready`, `Running`, `Resolved`, `Stopped`, `Held for review`.
- Charts always pair geometry with labelled figures; charts must not be the sole source of values.
- Use thin 1 px borders and very restrained shadows. Selected queue rows use an amber-left 2 px marker plus raised surface.

## Responsive and accessibility behaviour

- **Desktop ≥ 1200 px:** 240 px rail; overview uses a 4-card row and 60/40 lower grid; queue detail is a right panel.
- **Laptop/tablet 768–1199 px:** rail collapses to a 72 px icon rail or top navigation; metric cards become 2 × 2; lower grid stacks if content becomes cramped; table hides diagnosis only after preserving it in the case cell.
- **Mobile < 768 px:** top bar only; navigation via accessible sheet/bottom nav; 16 px page gutters; horizontal actions become full-width or a 2-button sticky footer; table becomes cards; chart breakdown becomes labelled list; detail is a dedicated view.
- Interactive targets are at least 44 × 44 px. Keyboard focus uses a visible 2 px amber outline with sufficient offset.
- Modals trap focus, support Escape to close, and return focus to their trigger. The approval confirmation defaults focus to `Cancel`.
- Use semantic headings, table headers, button labels, and live-region text for action success/error. Never rely on a hover-only explanation.
- Present monetary data as text readable by screen readers, e.g. `₹12,500 simulated recovered`; visual abbreviations must have an accessible label.

## Demo-critical acceptance checks for the UI build

- Overview makes `at risk`, `simulated recovered`, `policy stops`, and `approval required` visible above the fold.
- The queue visibly includes at least one stopped case, one approval-required case, and one resolved case.
- A case detail shows a specific reason, exact policy boundary, pre-action confirmation, and timeline.
- Approving one eligible case changes the state without double-submission and creates an audit entry; a stopped case creates a different audit entry.
- Report metrics and audit trail include failure/exception information, not only recovery wins.
- Every screen states or makes readily discoverable that data/outcomes are simulated and Razorpay is in test mode.
