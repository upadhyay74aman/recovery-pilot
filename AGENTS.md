# RecoveryPilot agent guide

## Product

Build **RecoveryPilot**, a hackathon-ready web application for the Razorpay AI Revenue Recovery track. It helps a merchant identify payments at risk, recommend a safe recovery action, obtain approval where needed, run a simulated recovery action, and report measurable results with an audit trail.

The MVP uses realistic synthetic data. Make it explicit that customer outcomes are simulated and that any Razorpay connection is test-mode only.

## North-star demo

1. A merchant sees a batch of failed payments, abandoned checkouts, and overdue invoices.
2. The recovery agent prioritizes recoverable cases and explains why.
3. The merchant approves a bounded action for a selected high-value case.
4. The app records the action, updates the simulated batch outcome, and displays recovery metrics plus the audit trail.

## Agent roles and file ownership

| Role | Owns | Must not edit |
| --- | --- | --- |
| Lead (root) | architecture, integration, shared contracts, `AGENTS.md`, final checks | feature work owned by an active specialist |
| Product/data specialist | product rules, synthetic case data, recovery decision logic, metric definitions | UI components and global styling |
| UI specialist | layouts, components, accessibility, responsive styling | recovery rules and fixture values |
| QA/demo specialist | test cases, acceptance checklist, README/demo script recommendations | application source unless asked to make a narrowly scoped fix |

When working in parallel, each agent stays within its files. Communicate assumptions and findings to the lead instead of overwriting another role's work.

## Required behaviour

- Prefer deterministic, explainable recovery decisions over fake autonomy.
- Every monetary action must show a reason, a policy boundary, and an audit record.
- Never claim actual money was recovered from synthetic/test-mode data.
- Include stop conditions: retry cap, high-risk cases, or low recovery value.
- Use a dark, finance-operations dashboard aesthetic; make status, risk, and monetary value scannable.
- Keep the dependency footprint light. Do not add authentication, databases, or paid third-party services for the MVP.

## Quality bar

- The app must be runnable locally with documented commands.
- Test a full approval/action flow and a denied/stopped case.
- No secret keys in the repository. Use placeholders for optional Razorpay test-mode credentials.
- Run formatting/lint/build checks appropriate to the chosen stack before handoff.
