import { recoveryCases, recoveryDemoMeta } from "./data/recoveryData.js";
import {
  DEFAULT_RECOVERY_POLICY,
  RECOVERY_ACTIONS,
  RECOVERY_DECISIONS,
  createAuditEntry,
  formatInr,
  getBatchMetrics,
  getPrioritizedCases,
  runSimulatedAction,
} from "./lib/recoveryEngine.js";
import { buildRecoveryPlan, buildRecoveryPlans } from "./lib/recoveryIntelligence.js";
import { evaluateBatch } from "./lib/batchEvaluation.js";

const app = document.querySelector("#app");
const modalRoot = document.querySelector("#modal-root");
const toastRoot = document.querySelector("#toast-root");
const sidebar = document.querySelector(".sidebar");

const PRELOADED_RECOVERED_CASES = new Set(["RP-1008", "RP-1012", "RP-1024"]);
const STORAGE_KEY = "recovery-pilot-demo-state-v1";
const SAVABLE_STATUSES = new Set([
  "pending_review",
  "awaiting_approval",
  "simulated_recovered",
  "simulated_no_response",
  "simulated_pending",
  "manually_stopped",
  "action_running",
  "test_link_created",
  "verified_recovered",
  "integration_failed",
]);

let integration = {
  configured: false,
  webhookConfigured: false,
  mode: "demo",
  message: "Demo fallback · no Razorpay test keys configured.",
};

const cloneDemoCases = () =>
  recoveryCases.map((caseItem) =>
    PRELOADED_RECOVERED_CASES.has(caseItem.id)
      ? {
          ...caseItem,
          recoveryStatus: "simulated_recovered",
          simulatedRecoveredAmount: caseItem.amount,
          simulatedActionAt: "2026-08-21T09:10:00+05:30",
        }
      : { ...caseItem },
  );

const labelForType = (type) =>
  ({
    failed_payment: "Failed payment",
    checkout_abandoned: "Abandoned checkout",
    overdue_invoice: "Overdue invoice",
  })[type] ?? type;

const formatCompactInr = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value ?? 0);

const formatTime = (timestamp) =>
  new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(timestamp));

const formatFullTime = (timestamp) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(timestamp));

const escapeHTML = (value) =>
  String(value ?? "").replace(/[&<>'"]/g, (character) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", '"': "&quot;" })[character],
  );

const buildInitialAudit = (cases) =>
  cases
    .filter((caseItem) => PRELOADED_RECOVERED_CASES.has(caseItem.id))
    .map((caseItem, index) => {
      const recommendation = getPrioritizedCases([caseItem])[0].recommendation;
      return createAuditEntry({
        caseItem,
        recommendation,
        eventType: "simulated_action_completed",
        actor: "RecoveryPilot demo agent",
        timestamp: `2026-08-21T0${9 - index}:1${index}Z`,
        note: `Preloaded simulated demo outcome: ${formatInr(caseItem.amount)} is shown as recovered. No real payment was collected.`,
      });
    });

const createInitialState = () => {
  const cases = cloneDemoCases();
  return {
    cases,
    audit: buildInitialAudit(cases),
    view: "overview",
    queueTab: "needs_approval",
    query: "",
    selectedCaseId: "RP-1030",
  };
};

const loadSavedState = () => {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.cases) && Array.isArray(saved.audit) && saved.cases.length === recoveryCases.length) {
      const savedById = new Map(saved.cases.filter((caseItem) => caseItem?.id).map((caseItem) => [caseItem.id, caseItem]));
      const hydratedCases = cloneDemoCases().map((baseCase) => {
        const savedCase = savedById.get(baseCase.id);
        if (!savedCase || !SAVABLE_STATUSES.has(savedCase.recoveryStatus)) return baseCase;
        const savedAmount = Number(savedCase.simulatedRecoveredAmount);
        return {
          ...baseCase,
          recoveryStatus: savedCase.recoveryStatus,
          simulatedRecoveredAmount: Number.isFinite(savedAmount) && savedAmount >= 0 && savedAmount <= baseCase.amount ? savedAmount : 0,
          ...(typeof savedCase.simulatedActionAt === "string" ? { simulatedActionAt: savedCase.simulatedActionAt } : {}),
          ...(typeof savedCase.testPaymentLinkId === "string" ? { testPaymentLinkId: savedCase.testPaymentLinkId } : {}),
          ...(typeof savedCase.testPaymentLinkUrl === "string" && savedCase.testPaymentLinkUrl.startsWith("https://") ? { testPaymentLinkUrl: savedCase.testPaymentLinkUrl } : {}),
          ...(Number.isFinite(Number(savedCase.verifiedRecoveredAmount)) && Number(savedCase.verifiedRecoveredAmount) >= 0 && Number(savedCase.verifiedRecoveredAmount) <= baseCase.amount ? { verifiedRecoveredAmount: Number(savedCase.verifiedRecoveredAmount) } : {}),
          ...(typeof savedCase.verifiedAt === "string" ? { verifiedAt: savedCase.verifiedAt } : {}),
          ...(typeof savedCase.verifiedPaymentId === "string" ? { verifiedPaymentId: savedCase.verifiedPaymentId } : {}),
        };
      });
      const caseIds = new Set(recoveryCases.map((caseItem) => caseItem.id));
      const hydratedAudit = saved.audit.filter((entry) => entry && caseIds.has(entry.caseId) && typeof entry.eventType === "string" && typeof entry.timestamp === "string");
      return {
        ...createInitialState(),
        cases: hydratedCases,
        audit: hydratedAudit,
        view: "overview",
        queueTab: "needs_approval",
        query: "",
      };
    }
  } catch {
    // A corrupt local demo state should never prevent a judge from opening the app.
  }
  return createInitialState();
};

let state = loadSavedState();

const saveState = () => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // The app remains fully usable if a privacy mode disallows browser storage.
  }
};

const enrichedCases = () => getPrioritizedCases(state.cases, DEFAULT_RECOVERY_POLICY);
const findEnrichedCase = (id) => enrichedCases().find((caseItem) => caseItem.id === id);

const isCompleted = (caseItem) =>
  caseItem.recoveryStatus.startsWith("simulated_") ||
  ["manually_stopped", "test_link_created", "verified_recovered", "integration_failed"].includes(caseItem.recoveryStatus);

const displayStatus = (caseItem) => {
  if (caseItem.recoveryStatus === "action_running") return { label: "Creating test link", kind: "running" };
  if (caseItem.recoveryStatus === "test_link_created") return { label: "Test link created", kind: "running" };
  if (caseItem.recoveryStatus === "verified_recovered") return { label: "Verified recovered", kind: "verified" };
  if (caseItem.recoveryStatus === "integration_failed") return { label: "Test link unavailable", kind: "stopped" };
  if (caseItem.recoveryStatus === "simulated_recovered") return { label: "Simulated recovered", kind: "resolved" };
  if (caseItem.recoveryStatus === "simulated_no_response") return { label: "Simulation: no response", kind: "running" };
  if (caseItem.recoveryStatus === "simulated_pending") return { label: "Simulation pending", kind: "running" };
  if (caseItem.recoveryStatus === "manually_stopped") return { label: "Stopped", kind: "stopped" };
  if (caseItem.recommendation.decision === RECOVERY_DECISIONS.STOPPED) return { label: "Stopped", kind: "stopped" };
  if (caseItem.recommendation.decision === RECOVERY_DECISIONS.APPROVAL_REQUIRED) return { label: "Approval required", kind: "approval" };
  return { label: "Ready", kind: "ready" };
};

const badge = (status) => `<span class="badge badge-${status.kind}">${escapeHTML(status.label)}</span>`;

const signalPill = (item) =>
  `<li class="signal-pill signal-${escapeHTML(item.tone ?? "clear")}"><strong>${escapeHTML(item.label)}</strong><span>${escapeHTML(item.detail)}</span></li>`;

const loopStep = (number, label, detail, stateLabel = "Complete") =>
  `<article class="loop-step"><span class="loop-number">${number}</span><div><span class="loop-state">${escapeHTML(stateLabel)}</span><h3>${escapeHTML(label)}</h3><p>${escapeHTML(detail)}</p></div></article>`;

const countForTab = (tab, cases = enrichedCases()) => filterQueue(cases, tab, "").length;

function filterQueue(cases, tab, query) {
  const normalizedQuery = query.trim().toLowerCase();
  return cases.filter((caseItem) => {
    const status = displayStatus(caseItem);
    const doesMatchTab =
      tab === "all" ||
      (tab === "needs_approval" && status.kind === "approval") ||
      (tab === "ready" && status.kind === "ready") ||
      (tab === "completed" && (status.kind === "resolved" || status.kind === "verified" || status.kind === "running")) ||
      (tab === "stopped" && status.kind === "stopped");
    const searchable = `${caseItem.customer.label} ${caseItem.id} ${caseItem.failureReason} ${caseItem.type}`.toLowerCase();
    return doesMatchTab && (!normalizedQuery || searchable.includes(normalizedQuery));
  });
}

function getBreakdown() {
  const buckets = {
    verified: { label: "Verified recovered", amount: 0, count: 0, className: "verified" },
    recovered: { label: "Simulated recovered", amount: 0, count: 0, className: "recovered" },
    inProgress: { label: "Action outcome pending", amount: 0, count: 0, className: "ready" },
    approval: { label: "Awaiting approval", amount: 0, count: 0, className: "approval" },
    ready: { label: "Ready to run", amount: 0, count: 0, className: "ready" },
    stopped: { label: "Stopped by policy", amount: 0, count: 0, className: "stopped" },
  };

  for (const caseItem of enrichedCases()) {
    let bucket = "ready";
    if (caseItem.recoveryStatus === "verified_recovered") bucket = "verified";
    else if (caseItem.recoveryStatus === "simulated_recovered") bucket = "recovered";
    else if (caseItem.recoveryStatus.startsWith("simulated_") || ["action_running", "test_link_created", "integration_failed"].includes(caseItem.recoveryStatus)) bucket = "inProgress";
    else if (caseItem.recoveryStatus === "manually_stopped" || caseItem.recommendation.decision === RECOVERY_DECISIONS.STOPPED) bucket = "stopped";
    else if (caseItem.recommendation.decision === RECOVERY_DECISIONS.APPROVAL_REQUIRED) bucket = "approval";
    buckets[bucket].amount += caseItem.amount;
    buckets[bucket].count += 1;
  }
  return buckets;
}

const getOpportunity = () =>
  enrichedCases().find((caseItem) => displayStatus(caseItem).kind === "approval") ??
  enrichedCases().find((caseItem) => displayStatus(caseItem).kind === "ready") ??
  enrichedCases()[0];

const integrationLabel = () =>
  integration.configured
    ? integration.webhookConfigured
      ? "Razorpay test mode + signed webhook verification · notifications disabled"
      : "Razorpay test link ready · webhook verification not configured"
    : "Demo fallback · no Razorpay test keys configured";

function updateIntegrationChrome() {
  const chip = document.querySelector("#integration-chip");
  const dot = document.querySelector("#integration-dot");
  const label = document.querySelector("#integration-label");
  const disclosure = document.querySelector("#sidebar-integration-disclosure");
  if (chip) {
    chip.classList.toggle("is-demo", !integration.configured);
    chip.title = integration.message;
  }
  if (dot) dot.classList.toggle("good", integration.configured);
  if (label) label.textContent = integration.configured ? integration.webhookConfigured ? "Test + webhook" : "Test link ready" : "Demo mode";
  if (disclosure) disclosure.innerHTML = integration.configured ? integration.webhookConfigured ? "Synthetic data<br />Signed test webhook ready" : "Synthetic data<br />Test link · webhook pending" : "Synthetic data<br />Demo fallback · no test keys";
}

async function refreshIntegrationStatus() {
  try {
    const response = await fetch("/api/health", { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Health endpoint unavailable");
    const payload = await response.json();
    integration = {
      configured: payload.configured === true && payload.mode === "razorpay_test",
      webhookConfigured: payload.webhookConfigured === true,
      mode: payload.mode ?? "demo",
      message: typeof payload.message === "string" ? payload.message : "Demo fallback · no Razorpay test keys configured.",
    };
  } catch {
    integration = { configured: false, webhookConfigured: false, mode: "demo", message: "Demo fallback · start RecoveryPilot with npm run dev to enable the optional test-mode adapter." };
  }
  updateIntegrationChrome();
  render();
}

async function refreshVerifiedOutcomes() {
  try {
    const response = await fetch("/api/recovery/outcomes", { headers: { Accept: "application/json" } });
    if (!response.ok) return;
    const payload = await response.json();
    const outcomes = Array.isArray(payload.outcomes) ? payload.outcomes : [];
    const verifiedOutcomes = outcomes.filter((outcome) => outcome?.status === "verified_recovered" && typeof outcome.caseId === "string");
    if (!verifiedOutcomes.length) return;

    let changed = false;
    for (const outcome of verifiedOutcomes) {
      const current = findEnrichedCase(outcome.caseId);
      const verifiedAmount = Number(outcome.verifiedAmount);
      if (!current || !Number.isFinite(verifiedAmount) || verifiedAmount <= 0 || verifiedAmount > current.amount || current.recoveryStatus === "verified_recovered") continue;
      state.cases = state.cases.map((caseItem) => caseItem.id === outcome.caseId ? {
        ...caseItem,
        recoveryStatus: "verified_recovered",
        simulatedRecoveredAmount: 0,
        verifiedRecoveredAmount: verifiedAmount,
        verifiedAt: typeof outcome.verifiedAt === "string" ? outcome.verifiedAt : new Date().toISOString(),
        verifiedPaymentId: typeof outcome.paymentId === "string" ? outcome.paymentId : undefined,
      } : caseItem);
      if (!state.audit.some((entry) => entry.eventType === "razorpay_test_payment_verified" && entry.caseId === outcome.caseId && entry.webhookEventId === outcome.webhookEventId)) {
        const entry = createAuditEntry({
          caseItem: current,
          recommendation: current.recommendation,
          eventType: "razorpay_test_payment_verified",
          actor: "Razorpay signed test webhook",
          timestamp: typeof outcome.verifiedAt === "string" ? outcome.verifiedAt : undefined,
          note: `Signed payment_link.paid event verified ${formatInr(verifiedAmount)} in Razorpay test mode. This is a test-mode verification, not a live settlement.`,
        });
        entry.webhookEventId = outcome.webhookEventId;
        state.audit = [...state.audit, entry];
      }
      changed = true;
    }
    if (changed) {
      render();
      showToast("Signed Razorpay test payment verified. The case and audit were updated once.");
    }
  } catch {
    // The core demo remains usable if the optional local test-mode server is unavailable.
  }
}

function header({ eyebrow, title, subtitle, action = "" }) {
  return `
    <header class="page-header">
      <div>
        <div class="eyebrow">${eyebrow}</div>
        <h1 class="page-title">${title}</h1>
        <p class="page-subtitle">${subtitle}</p>
      </div>
      ${action}
    </header>
  `;
}

function queueTableRow(caseItem) {
  const status = displayStatus(caseItem);
  const priority = caseItem.priorityScore > 19000 ? "High" : caseItem.priorityScore > 10000 ? "Medium" : "Low";
  const diagnosis = status.kind === "stopped" ? `Stopped: ${caseItem.recommendation.stopReason ?? "merchant policy decision"}` : caseItem.signalSummary;
  return `<tr data-action="open-case" data-case="${caseItem.id}" tabindex="0" aria-label="Open ${escapeHTML(caseItem.id)}"><td><span class="priority priority-${priority.toLowerCase()}">${priority}</span></td><td><span class="case-name">${escapeHTML(caseItem.customer.label)}</span><span class="case-id">${escapeHTML(caseItem.id)}</span></td><td>${escapeHTML(labelForType(caseItem.type))}<span class="subline">${caseItem.daysOverdue ? `${caseItem.daysOverdue} days overdue` : "Today"}</span></td><td class="amount">${formatInr(caseItem.amount)}</td><td>${escapeHTML(diagnosis)}</td><td class="action-cell">${escapeHTML(caseItem.recommendation.actionLabel)}</td><td>${badge(status)}</td></tr>`;
}

function queueMobileCard(caseItem) {
  const status = displayStatus(caseItem);
  const priority = caseItem.priorityScore > 19000 ? "High" : caseItem.priorityScore > 10000 ? "Medium" : "Low";
  const diagnosis = status.kind === "stopped" ? `Stopped: ${caseItem.recommendation.stopReason ?? "merchant policy decision"}` : caseItem.signalSummary;
  return `<button class="queue-case-card" data-action="open-case" data-case="${caseItem.id}" type="button"><span class="queue-case-top"><span class="priority priority-${priority.toLowerCase()}">${priority}</span>${badge(status)}</span><span class="queue-case-name">${escapeHTML(caseItem.customer.label)} <span>${escapeHTML(caseItem.id)}</span></span><span class="queue-case-info"><span>${escapeHTML(labelForType(caseItem.type))}</span><strong>${formatInr(caseItem.amount)}</strong></span><span class="queue-case-action">${escapeHTML(caseItem.recommendation.actionLabel)} <span aria-hidden="true">→</span></span><span class="queue-case-reason">${escapeHTML(diagnosis)}</span></button>`;
}

function renderOverview() {
  const metrics = getBatchMetrics(state.cases, DEFAULT_RECOVERY_POLICY);
  const cases = enrichedCases();
  const opportunity = getOpportunity();
  const opportunityStatus = displayStatus(opportunity);
  const breakdown = getBreakdown();
  const actionedCount = breakdown.verified.count + breakdown.recovered.count + breakdown.inProgress.count;
  const queueEligible = cases.filter((item) => item.recommendation.decision !== RECOVERY_DECISIONS.STOPPED).length;
  const funnel = [
    { label: "At risk", value: metrics.totalCases, height: 100 },
    { label: "Eligible", value: queueEligible, height: Math.max(42, (queueEligible / metrics.totalCases) * 100) },
    { label: "Actioned", value: actionedCount, height: Math.max(28, (actionedCount / metrics.totalCases) * 100) },
    { label: "Recovered", value: breakdown.recovered.count, height: Math.max(20, (breakdown.recovered.count / metrics.totalCases) * 100) },
  ];
  const recentAudit = [...state.audit].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).slice(0, 4);

  return `
    ${header({
      eyebrow: "AUGUST RECOVERY BATCH",
      title: "Recover revenue without chasing the wrong customer.",
      subtitle: `RecoveryPilot has triaged ${metrics.totalCases} synthetic at-risk payment events using a bounded recovery policy.`,
       action: `<div class="header-actions"><button class="button button-secondary" data-action="open-approvals" type="button">Review ${countForTab("needs_approval")} approvals</button><button class="button button-primary primary-cta" data-action="show-demo-guide" type="button">Start 90-sec demo <span aria-hidden="true">→</span></button></div>`,
    })}
    <section class="metric-grid" aria-label="Batch metrics">
      <article class="card metric-card"><div class="metric-header">AT RISK <span class="metric-icon">₹</span></div><div class="metric-value">${formatCompactInr(metrics.totalAtRiskAmount)}</div><div class="metric-label">${metrics.totalCases} synthetic payment events</div></article>
      <article class="card metric-card"><div class="metric-header">SIMULATED RECOVERED <span class="metric-icon">↗</span></div><div class="metric-value metric-trend">${formatCompactInr(metrics.simulatedRecoveredAmount)}</div><div class="metric-label">${(metrics.simulatedRecoveryRate * 100).toFixed(1)}% of at-risk value · outcomes simulated</div></article>
      <article class="card metric-card"><div class="metric-header">ACTION STATES <span class="metric-icon">✓</span></div><div class="metric-value">${actionedCount}</div><div class="metric-label">${breakdown.verified.count} verified · ${breakdown.recovered.count} simulated · ${breakdown.inProgress.count} pending</div></article>
      <article class="card metric-card"><div class="metric-header">STOPPED BY POLICY <span class="metric-icon">⊘</span></div><div class="metric-value">${breakdown.stopped.count}</div><div class="metric-label">No customer contact permitted</div></article>
    </section>
    <section class="proof-strip" aria-label="RecoveryPilot evidence summary">
      <div class="proof-intro"><span class="eyebrow">GOVERNED RECOVERY, PROVEN</span><strong>Every outcome has a decision boundary.</strong><p>RecoveryPilot makes recovery measurable without pretending a recommendation or a created link is cash collected.</p></div>
      <div class="proof-item"><span>PREVENT</span><strong>${breakdown.stopped.count}</strong><small>unsafe actions stopped</small></div>
      <div class="proof-item"><span>CONTROL</span><strong>${countForTab("needs_approval")}</strong><small>merchant approvals waiting</small></div>
      <div class="proof-item"><span>VERIFY</span><strong>${formatCompactInr(metrics.verifiedRecoveredAmount)}</strong><small>only signed test events count</small></div>
      <button class="proof-link" data-view="agent" type="button">See the control loop <span aria-hidden="true">→</span></button>
    </section>
    <section class="overview-grid">
      <article class="card opportunity-card">
        <div class="card-title-row"><h2 class="card-title">Next recommended recovery case</h2>${badge(opportunityStatus)}</div>
        <div class="case-kicker">${escapeHTML(opportunity.id)} · ${escapeHTML(labelForType(opportunity.type))} · ${formatInr(opportunity.amount)}</div>
        <h3 class="opportunity-name">${escapeHTML(opportunity.customer.label)}</h3>
        <p class="opportunity-copy">${escapeHTML(opportunity.recommendation.explanation)}</p>
        <div class="policy-chips">${opportunity.recommendation.policyBoundaries.slice(0, 3).map((item) => `<span class="policy-chip">${escapeHTML(item)}</span>`).join("")}</div>
        <div class="card-actions"><button class="button button-primary" data-action="open-case" data-case="${opportunity.id}" type="button">Open decision</button><button class="button button-secondary" data-action="show-policy" type="button">Why this action?</button></div>
      </article>
      <aside class="card guardrail-card">
        <div class="card-title-row"><h2 class="card-title">Guardrails active</h2><span class="badge badge-ready">Bounded</span></div>
        <p>${breakdown.stopped.count} actions have already been prevented by recovery policy.</p>
        <ul class="guardrails"><li><span class="check">✓</span><span>Retry cap: <strong>2 attempts maximum</strong></span></li><li><span class="check">✓</span><span>High-risk or dispute signals are <strong>stopped</strong></span></li><li><span class="check">✓</span><span>High-value actions need <strong>merchant approval</strong></span></li><li><span class="check">✓</span><span>Every decision has an <strong>audit record</strong></span></li></ul>
      </aside>
    </section>
    <section class="lower-grid">
      <article class="card funnel-card"><div class="card-title-row"><h2 class="card-title">Recovery funnel</h2><span class="badge badge-neutral">Batch-wide</span></div><div class="funnel">${funnel.map((step) => `<div class="funnel-step"><div class="funnel-bar" style="height:${step.height}%"></div><strong class="funnel-value">${step.value}</strong><span class="funnel-label">${step.label}</span></div>`).join("")}</div></article>
      <article class="card activity-card"><div class="card-title-row"><h2 class="card-title">Recent agent decisions</h2><button class="button button-quiet" data-view="report" type="button">Complete audit →</button></div><div class="activity-list">${recentAudit.map((entry) => `<div class="activity-row"><span class="activity-time">${formatTime(entry.timestamp)}</span><span class="activity-main"><strong>${escapeHTML(entry.actionLabel)}</strong><br />${escapeHTML(entry.note)}</span><span class="activity-case">${escapeHTML(entry.caseId)}</span></div>`).join("")}</div></article>
    </section>
    <p class="page-subtitle" style="margin-top:16px;font-size:11px;color:var(--muted)">Synthetic data · ${escapeHTML(integrationLabel())} · No customer action is live. ${escapeHTML(recoveryDemoMeta.dataDisclosure)}</p>
  `;
}

function renderQueue() {
  const cases = enrichedCases();
  const visibleCases = filterQueue(cases, state.queueTab, state.query);
  const tabs = [
    ["needs_approval", "Needs approval"],
    ["ready", "Ready to run"],
    ["completed", "Actioned"],
    ["stopped", "Stopped"],
    ["all", "All cases"],
  ];
  return `
    ${header({ eyebrow: "PRIORITISED RECOVERY", title: "Recovery queue", subtitle: "Every recommended action is explainable, bounded, and labelled as a synthetic test-mode demo." })}
    <div class="toolbar"><div class="tabs" role="tablist" aria-label="Recovery queue filters">${tabs.map(([key, label]) => `<button class="tab ${state.queueTab === key ? "is-active" : ""}" data-action="set-tab" data-tab="${key}" role="tab" aria-selected="${state.queueTab === key}" type="button">${label} (${countForTab(key, cases)})</button>`).join("")}</div><input class="search" data-action="search" type="search" value="${escapeHTML(state.query)}" placeholder="Search customer or case ID" aria-label="Search recovery cases" /></div>
    <article class="card queue-card">${visibleCases.length ? `<div class="queue-table-wrap"><table class="queue-table"><thead><tr><th>Priority</th><th>Customer / case</th><th>Event</th><th>Value at risk</th><th>Diagnosis</th><th>Recommendation</th><th>Policy status</th></tr></thead><tbody>${visibleCases.map(queueTableRow).join("")}</tbody></table></div><div class="queue-mobile-list">${visibleCases.map(queueMobileCard).join("")}</div>` : `<div class="empty-state"><strong>No recovery cases match these filters.</strong>Try a different search term or return to all cases.</div>`}</article>
  `;
}

function renderAgentControl() {
  const cases = enrichedCases();
  const metrics = getBatchMetrics(state.cases, DEFAULT_RECOVERY_POLICY);
  const plans = buildRecoveryPlans(state.cases, DEFAULT_RECOVERY_POLICY);
  const selectedCase = findEnrichedCase(state.selectedCaseId) ?? getOpportunity();
  const plan = buildRecoveryPlan(selectedCase, DEFAULT_RECOVERY_POLICY);
  const stoppedCount = plans.filter((item) => item.eligibility.decision === RECOVERY_DECISIONS.STOPPED).length;
  const approvalCount = plans.filter((item) => item.eligibility.requiresMerchantApproval).length;
  const readyCount = plans.filter((item) => item.eligibility.safeToExecute).length;
  const createdLinkCount = state.cases.filter((item) => item.recoveryStatus === "test_link_created").length;
  const nextCases = cases.filter((item) => displayStatus(item).kind === "approval" || displayStatus(item).kind === "ready").slice(0, 4);
  const selectedStatus = displayStatus(selectedCase);

  return `
    ${header({ eyebrow: "EXPLAINABLE AGENT CONTROL", title: "A recovery agent with brakes, not just suggestions.", subtitle: "RecoveryPilot observes evidence, makes one bounded recommendation, waits for the required approval, and only treats verified payment as revenue.", action: `<div class="header-actions"><button class="button button-secondary" data-action="show-policy" type="button">View policy</button><button class="button button-primary" data-action="open-case" data-case="${selectedCase.id}" type="button">Review selected case →</button></div>` })}
    <section class="agent-status-strip" aria-label="Agent control summary"><div><span class="eyebrow">AGENT CONTRACT</span><strong>Deterministic policy planner v1</strong><p>Structured rules decide; language only explains.</p></div><div><span>Allowed actions</span><strong>4 bounded recovery routes</strong></div><div><span>Current batch</span><strong>${plans.length} synthetic cases</strong></div><div><span>Verified recovered</span><strong>${formatInr(metrics.verifiedRecoveredAmount)} <small>${integration.webhookConfigured ? "signed test webhook active" : "webhook pending"}</small></strong></div></section>
    <section class="agent-loop-grid" aria-label="Recovery agent loop">
      ${loopStep("01", "Observe", `${plans.length} at-risk records are normalized into a single recovery queue.`)}
      ${loopStep("02", "Diagnose", "Classify failure type and surface only recorded signals.")}
      ${loopStep("03", "Gate", `${stoppedCount} cases blocked; ${approvalCount} require merchant approval.`, "Policy enforced")}
      ${loopStep("04", "Act once", "Allow only the chosen action and its exact retry/contact boundary.", "Bounded")}
      ${loopStep("05", "Verify", createdLinkCount ? `${createdLinkCount} test link${createdLinkCount === 1 ? " is" : "s are"} awaiting outcome.` : "No created link is counted as recovery without a verified payment event.", "Truthful metrics")}
    </section>
    <section class="agent-workbench">
      <article class="card agent-case-card">
        <div class="card-title-row"><div><div class="eyebrow">CURRENT AGENT PLAN</div><h2>${escapeHTML(selectedCase.id)} · ${escapeHTML(selectedCase.customer.label)}</h2></div>${badge(selectedStatus)}</div>
        <div class="plan-headline"><span class="plan-icon" aria-hidden="true">◌</span><div><span class="eyebrow">DIAGNOSIS</span><h3>${escapeHTML(plan.diagnosis.category)}</h3><p>${escapeHTML(plan.diagnosis.summary)}</p></div></div>
        <div class="agent-plan-columns"><section><h3>Recorded evidence</h3><p class="agent-evidence">${escapeHTML(plan.diagnosis.evidence)}</p><ul class="signal-list">${plan.riskAndEligibilitySignals.map(signalPill).join("")}</ul></section><section><h3>One bounded recommendation</h3><div class="bounded-action"><span>${escapeHTML(plan.eligibility.label)}</span><strong>${escapeHTML(plan.boundedAction.label)}</strong><p>${escapeHTML(plan.boundedAction.constraint)}</p></div><dl class="agent-values"><div><dt>At risk</dt><dd>${escapeHTML(plan.value.atRiskLabel)}</dd></div><div><dt>Expected value</dt><dd>${escapeHTML(plan.value.expectedRecoverableLabel)}</dd><small>${escapeHTML(plan.value.expectedRecoveryRateLabel)}</small></div></dl></section></div>
        <p class="agent-disclosure">${escapeHTML(plan.dataDisclosure)}</p>
      </article>
      <aside class="card agent-guard-card"><div class="card-title-row"><h2 class="card-title">Holds &amp; guardrails</h2><span class="badge badge-${plan.eligibility.safeToExecute ? "ready" : plan.eligibility.stopReason ? "stopped" : "approval"}">${plan.eligibility.safeToExecute ? "Eligible" : plan.eligibility.stopReason ? "Stopped" : "Held"}</span></div><div class="guard-stack">${plan.holdAndStopTriggers.map((item) => `<div class="guard-item"><strong>${escapeHTML(item.trigger)}</strong><p>${escapeHTML(item.consequence)}</p></div>`).join("")}</div><h3 class="counterfactual-title">What would make this safe?</h3><div class="counterfactual-list">${plan.whatWouldMakeThisSafe.map((item) => `<div><strong>${escapeHTML(item.condition)}</strong><span>${escapeHTML(item.result)}</span></div>`).join("")}</div></aside>
    </section>
    <section class="agent-bottom-grid"><article class="card"><div class="card-title-row"><h2 class="card-title">Next cases the agent can explain</h2><span class="badge badge-neutral">${readyCount} policy-ready</span></div><div class="agent-case-list">${nextCases.map((caseItem) => { const itemPlan = buildRecoveryPlan(caseItem, DEFAULT_RECOVERY_POLICY); return `<button class="agent-case-row" data-action="open-case" data-case="${caseItem.id}" type="button"><span><strong>${escapeHTML(caseItem.customer.label)}</strong><small>${escapeHTML(caseItem.id)} · ${escapeHTML(itemPlan.diagnosis.category)}</small></span><span><strong>${formatInr(caseItem.amount)}</strong><small>${escapeHTML(itemPlan.boundedAction.label)}</small></span></button>`; }).join("")}</div></article><article class="card agent-principles"><div class="eyebrow">NON-NEGOTIABLES</div><h2>How this stays agentic without becoming unsafe</h2><ul><li>It never invents evidence beyond the case record.</li><li>It cannot override a risk block, retry cap, or contact cap.</li><li>High-value and low-evidence routes pause for merchant approval.</li><li>A test link is pending—not recovered—until verified.</li></ul><button class="button button-secondary" data-view="report" type="button">Inspect batch audit →</button></article></section>
  `;
}

function renderDetail() {
  const caseItem = findEnrichedCase(state.selectedCaseId) ?? getOpportunity();
  const recommendation = caseItem.recommendation;
  const plan = buildRecoveryPlan(caseItem, DEFAULT_RECOVERY_POLICY);
  const status = displayStatus(caseItem);
  const caseAudit = [...state.audit].filter((entry) => entry.caseId === caseItem.id).sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  const hasCompletedAction = isCompleted(caseItem) || caseItem.recoveryStatus === "simulated_recovered";
  const canRun = !hasCompletedAction && status.kind !== "stopped" && caseItem.recoveryStatus !== "action_running";
  const supportsTestLink = integration.configured && recommendation.action === RECOVERY_ACTIONS.SEND_PAYMENT_LINK;
  const actionText = supportsTestLink ? recommendation.requiresApproval ? "Approve & create test link" : "Create test link" : recommendation.requiresApproval ? "Approve & run simulated action" : "Run simulated action";
  const contactBoundary = caseItem.type === "failed_payment" ? `${caseItem.retryCount} of 2 retries used` : `${caseItem.contactAttempts} of 3 contacts used`;
  const riskBoundary = caseItem.riskLevel === "high" ? "Blocked — high-risk signal" : "Clear — no blocked signal";
  const recoverabilityLabel = recommendation.confidence >= 0.85 ? "High recoverability from available signals" : recommendation.confidence >= 0.75 ? "Moderate recoverability from available signals" : "Low recoverability — approval required";
  const mobileAction = canRun ? `<button class="button button-primary" data-action="confirm-run" data-case="${caseItem.id}" type="button">${actionText}</button>` : "";

  return `
    <button class="button button-quiet detail-back" data-view="queue" type="button">← Back to recovery queue</button>
    ${header({ eyebrow: labelForType(caseItem.type).toUpperCase(), title: `${caseItem.id} · ${caseItem.customer.label}`, subtitle: "A synthetic recovery case. No customer will be contacted and no money will be collected in this demo." })}
    <section class="detail-layout">
      <article class="card detail-card">
        <div class="case-identity"><div><div class="eyebrow">CASE VALUE</div><div class="detail-amount">${formatInr(caseItem.amount)} <span style="font-size:12px;color:var(--muted);font-weight:600">at risk</span></div><div class="case-meta">${escapeHTML(labelForType(caseItem.type))} · ${caseItem.daysOverdue ? `${caseItem.daysOverdue} days overdue` : "Captured today"} · ${escapeHTML(caseItem.customer.segment)}</div></div>${badge(status)}</div>
        <section class="recommendation-card"><div class="eyebrow">RECOVERYPILOT RECOMMENDS</div><h3>${escapeHTML(recommendation.actionLabel)}</h3><p>${escapeHTML(recommendation.explanation)}</p><p style="margin-top:11px;color:#f0d18d"><strong>Projected demo value:</strong> ${formatInr(recommendation.projectedRecoveryAmount)} · simulated only</p></section>
        <div class="mobile-detail-action">${mobileAction}<span>${recommendation.requiresApproval ? "Merchant approval is required before this one bounded action." : "This action is permitted once under the active policy."}</span></div>
        <section class="detail-section"><h3>Why this recommendation?</h3><div class="rule-list"><div><li><span>Signal</span><strong>${escapeHTML(caseItem.failureReason.replaceAll("_", " "))}</strong></li><li><span>Recoverability</span><strong>${recoverabilityLabel}</strong></li><li><span>Merchant context</span><strong>${escapeHTML(caseItem.signalSummary)}</strong></li></div></div></section>
        <section class="detail-section agent-mini"><div class="card-title-row"><h3>Agent decision ledger</h3><button class="button button-quiet" data-view="agent" type="button">Open control loop →</button></div><p>${escapeHTML(plan.diagnosis.summary)}</p><ul class="signal-list compact">${plan.riskAndEligibilitySignals.slice(0, 3).map(signalPill).join("")}</ul><div class="mini-constraint"><strong>Action boundary</strong><span>${escapeHTML(plan.boundedAction.constraint)}</span></div></section>
        <section class="detail-section"><h3>Decision timeline</h3><ul class="timeline"><li><strong>Detected in the August batch</strong><span>${escapeHTML(labelForType(caseItem.type))} entered the synthetic recovery queue.</span><time>${formatFullTime(caseItem.occurredAt)}</time></li><li><strong>Diagnosis generated</strong><span>${escapeHTML(recommendation.explanation)}</span><time>21 Aug · 09:30</time></li>${caseAudit.map((entry) => `<li><strong>${escapeHTML(entry.eventType.replaceAll("_", " "))}</strong><span>${escapeHTML(entry.note)}</span><time>${formatFullTime(entry.timestamp)}</time></li>`).join("")}</ul></section>
      </article>
      <aside class="card detail-card">
        <div class="card-title-row"><h2 class="card-title">Policy boundary</h2><span class="badge badge-ready">Guarded</span></div>
        <section class="detail-section" style="padding-top:15px;margin-top:10px"><h3>${status.kind === "stopped" ? "Why recovery is blocked" : recommendation.requiresApproval ? "Why approval is required" : "Why this action is allowed"}</h3><ul class="rule-list"><li><span>Value rule</span><strong>${status.kind === "stopped" ? "Not evaluated — action blocked" : caseItem.amount >= 7500 ? "Merchant approval required" : "Below approval threshold"}</strong></li><li><span>Attempt rule</span><strong>${status.kind === "stopped" ? "Not evaluated — action blocked" : contactBoundary}</strong></li><li><span>Risk rule</span><strong>${riskBoundary}</strong></li></ul></section>
        <section class="detail-section"><h3>Test-mode action preview</h3><div class="action-preview"><div class="preview-row"><span>Action</span><strong>${escapeHTML(recommendation.actionLabel)}</strong></div><div class="preview-row"><span>Recipient</span><strong>${escapeHTML(caseItem.customer.label)} · synthetic</strong></div><div class="preview-row"><span>Value</span><strong>${formatInr(caseItem.amount)}</strong></div><div class="preview-row"><span>Expiry / next attempt</span><strong>72 hours maximum</strong></div><div class="preview-row"><span>Integration</span><strong>${escapeHTML(supportsTestLink ? integration.webhookConfigured ? "Razorpay test link + signed webhook" : "Razorpay test link · webhook pending" : integration.configured ? "Local simulation · not a Payment Link route" : "Demo fallback · no test keys")}</strong></div><div class="preview-row"><span>Limit</span><strong>One bounded demo action</strong></div></div>${caseItem.testPaymentLinkUrl ? `<a class="test-link" href="${escapeHTML(caseItem.testPaymentLinkUrl)}" target="_blank" rel="noreferrer">Open created Razorpay test Payment Link ↗</a>` : ""}${caseItem.recoveryStatus === "verified_recovered" ? `<p class="verified-note"><strong>Signed test payment verified:</strong> ${formatInr(caseItem.verifiedRecoveredAmount)}. This is not a live settlement.</p>` : ""}</section>
        ${status.kind === "stopped" ? `<p class="stop-note"><strong>Recovery stopped.</strong> ${escapeHTML(recommendation.stopReason ?? "Merchant stopped the case. No contact or retry can run.")}</p>` : ""}
        <div class="detail-actions">${canRun ? `<button class="button button-primary" data-action="confirm-run" data-case="${caseItem.id}" type="button">${actionText}</button><button class="button button-danger" data-action="confirm-stop" data-case="${caseItem.id}" type="button">Stop recovery</button>` : `<button class="button button-secondary" disabled type="button">${status.kind === "resolved" ? "Simulated action completed" : "No further action permitted"}</button>`}</div>
        <p class="report-helper" style="margin:13px 0 0">No live charge or customer notification can run. With local test keys, approval can create one Razorpay test Payment Link; otherwise RecoveryPilot uses a labelled local simulation.</p>
      </aside>
    </section>
  `;
}

function renderReport() {
  const metrics = getBatchMetrics(state.cases, DEFAULT_RECOVERY_POLICY);
  const breakdown = getBreakdown();
  const evaluation = evaluateBatch(state.cases, DEFAULT_RECOVERY_POLICY);
  const percentage = (metrics.simulatedRecoveryRate * 100).toFixed(1);
  const auditEntries = [...state.audit].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  const stopGroups = [
    ["High-risk / dispute", (item) => /high-risk|dispute/i.test(item.recommendation.stopReason ?? "")],
    ["Retry cap", (item) => /retry cap/i.test(item.recommendation.stopReason ?? "")],
    ["Contact cap", (item) => /contact cap/i.test(item.recommendation.stopReason ?? "")],
    ["Low-value floor", (item) => /below the/i.test(item.recommendation.stopReason ?? "")],
  ].map(([label, matches]) => {
    const cases = enrichedCases().filter((item) => item.recommendation.decision === RECOVERY_DECISIONS.STOPPED && matches(item));
    return { label, count: cases.length, amount: cases.reduce((sum, item) => sum + item.amount, 0) };
  }).filter((group) => group.count > 0);
  return `
    ${header({ eyebrow: "MEASURED BATCH OUTCOME", title: "Batch recovery report", subtitle: `${recoveryDemoMeta.batchName} · ${metrics.totalCases} synthetic events · local simulations and signed test-mode verification are shown separately.`, action: `<div class="header-actions"><button class="button button-secondary" data-action="copy-summary" type="button">Copy demo summary</button><button class="button button-secondary" data-action="reset-demo" type="button">Reset demo state</button></div>` })}
    <section class="report-hero"><article class="card report-card"><h2>Simulated recovered value</h2><div class="report-total">${formatInr(metrics.simulatedRecoveredAmount)}</div><p class="report-helper">${percentage}% of total at-risk value. This is a deterministic local demo outcome, not a Razorpay settlement.</p><div class="report-progress" aria-label="${percentage}% simulated recovery rate"><span style="width:${Math.min(metrics.simulatedRecoveryRate * 100, 100)}%"></span></div><p class="report-helper">Verified test-mode recovery: <strong>${formatInr(metrics.verifiedRecoveredAmount)}</strong> · only a signed Payment Link webhook can increase this amount.</p></article><article class="card report-card"><h2>Policy &amp; exception proof</h2><div class="report-total">${breakdown.stopped.count}</div><p class="report-helper">customer actions deliberately prevented by retry, contact, risk, or low-value rules.</p><div class="exception-groups">${stopGroups.map((group) => `<div><strong>${escapeHTML(group.label)}</strong><span>${group.count} cases · ${formatInr(group.amount)}</span></div>`).join("")}</div><p class="report-helper">No action runs outside the policy boundary; high-value recovery needs merchant approval.</p></article></section>
    <section class="card report-card" style="margin-bottom:16px"><div class="card-title-row"><h2>Complete batch breakdown</h2><span class="badge badge-neutral">Values reconcile to ${formatInr(metrics.totalAtRiskAmount)}</span></div><div class="outcome-list">${Object.values(breakdown).map((item) => `<div class="outcome-row"><span class="outcome-label"><i class="legend ${item.className}" aria-hidden="true"></i>${item.label}</span><strong>${formatInr(item.amount)}</strong><span>${item.count} cases</span></div>`).join("")}</div></section>
    <section class="card evaluation-card" style="margin-bottom:16px"><div class="card-title-row"><div><div class="eyebrow">DETERMINISTIC BATCH EVIDENCE</div><h2>Policy replay, not a black-box score</h2></div><span class="badge badge-neutral">${escapeHTML(evaluation.reportVersion)}</span></div><div class="evaluation-grid"><div><span>Stop-rule agreement</span><strong>${evaluation.policyStopCoverage.matchedStopCount} / ${evaluation.policyStopCoverage.requiredStopCount}</strong><small>${evaluation.policyStopCoverage.missedStopCaseIds.length} missed · ${evaluation.policyStopCoverage.unexpectedStoppedCaseIds.length} unexpected</small></div><div><span>Eligible cases replayed</span><strong>${evaluation.simulatedReplay.attemptedCaseCount} / ${evaluation.totals.caseCount - evaluation.decisions.stopped}</strong><small>synthetic fixture outcomes only</small></div><div><span>Approval gates proved</span><strong>${evaluation.counterfactuals.approvalWouldUnlockCount}</strong><small>${formatInr(evaluation.counterfactuals.approvalGatedAtRiskAmount)} held for merchant review</small></div></div><div class="evaluation-actions">${evaluation.allowedActionCoverage.filter((action) => action.action !== "none").map((action) => `<span><strong>${escapeHTML(action.actionLabel)}</strong>${action.readyCount} ready · ${action.approvalRequiredCount} approval</span>`).join("")}</div><p class="report-helper">${escapeHTML(evaluation.dataDisclosure)}</p></section>
    <section class="card report-card"><div class="card-title-row"><h2>Append-only audit trail for this demo session</h2><span class="badge badge-neutral">${auditEntries.length} events</span></div><div style="overflow:auto;margin-top:16px"><table class="audit-table"><thead><tr><th>Time</th><th>Case</th><th>Actor</th><th>Event</th><th>Reason / policy evidence</th></tr></thead><tbody>${auditEntries.length ? auditEntries.map((entry) => `<tr><td>${formatFullTime(entry.timestamp)}</td><td><strong>${escapeHTML(entry.caseId)}</strong></td><td>${escapeHTML(entry.actor)}</td><td><strong>${escapeHTML(entry.eventType.replaceAll("_", " "))}</strong><br />${escapeHTML(entry.actionLabel)}</td><td>${escapeHTML(entry.note)}<br /><span class="subline">${escapeHTML(entry.policyBoundaries?.join(" · ") ?? "")}</span></td></tr>`).join("") : `<tr><td colspan="5">No decisions recorded yet.</td></tr>`}</tbody></table></div><p class="report-helper" style="margin:16px 0 0">Synthetic data · ${escapeHTML(integrationLabel())} · No live charge, customer message, or actual settlement exists in this MVP.</p></section>
  `;
}

function render() {
  const body = state.view === "overview" ? renderOverview() : state.view === "queue" ? renderQueue() : state.view === "agent" ? renderAgentControl() : state.view === "report" ? renderReport() : renderDetail();
  app.innerHTML = body;
  document.querySelectorAll(".nav-item").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.view === (state.view === "detail" ? "queue" : state.view));
  });
  document.querySelector("#queue-count").textContent = countForTab("needs_approval");
  saveState();
}

function openModal(content) {
  modalRoot.innerHTML = `<div class="modal-overlay" data-action="close-modal"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" data-modal-content>${content}</section></div>`;
  modalRoot.querySelector(".modal .button")?.focus();
}

function closeModal() {
  modalRoot.innerHTML = "";
}

function showPolicy() {
  openModal(`<div class="eyebrow">BOUNDARY-FIRST RECOVERY</div><h2 id="modal-title">Recovery policy</h2><p>RecoveryPilot's demo agent makes deterministic recommendations. It does not call a model, payment provider, or customer channel.</p><div class="modal-callout"><strong>Active guardrails</strong><br />• Maximum 2 payment retries<br />• Maximum 3 customer contacts<br />• Amounts below ${formatInr(DEFAULT_RECOVERY_POLICY.minimumRecoveryAmount)} are stopped<br />• High-risk signals are blocked<br />• Amounts at or above ${formatInr(DEFAULT_RECOVERY_POLICY.highValueApprovalThreshold)} require merchant approval</div><div class="modal-actions"><button class="button button-secondary" data-action="close-modal" type="button">Close</button></div>`);
}

function showDemoGuide() {
  openModal(`<div class="eyebrow">JUDGE-READY WALKTHROUGH</div><h2 id="modal-title">A crisp 90-second demo</h2><p>Follow this exact path. It shows one useful recovery decision, one guardrail, and truthful outcome labels.</p><div class="modal-callout"><strong>1. The problem · 0:00–0:15</strong><br />Payment failures become revenue loss when follow-up is manual and generic.<br /><br /><strong>2. The batch · 0:15–0:30</strong><br />Show at-risk value, the explicitly labelled <strong>simulated recovered</strong> result, and the guardrails that prevented unsafe action.<br /><br /><strong>3. One decision · 0:30–1:05</strong><br />Open <strong>RP-1030</strong>, the high-value abandoned checkout. Explain its recorded evidence, payment-link route, and merchant approval gate.<br /><br /><strong>4. Bounded action · 1:05–1:25</strong><br />Approve one Razorpay test link if test keys are configured; otherwise show the labelled local simulation. Link creation is <strong>pending</strong>—only a signed payment webhook can mark revenue <strong>verified recovered</strong>.<br /><br /><strong>5. Safe restraint · 1:25–1:30</strong><br />Show stopped high-risk RP-1045. RecoveryPilot knows when not to act.</div><div class="modal-actions"><button class="button button-secondary" data-action="close-modal" type="button">Close</button><button class="button button-primary" data-action="open-case" data-case="RP-1030" type="button">Open RP-1030 demo case</button></div>`);
}

function showRunConfirmation(caseId) {
  const caseItem = findEnrichedCase(caseId);
  if (!caseItem) return;
  const supportsTestLink = integration.configured && caseItem.recommendation.action === RECOVERY_ACTIONS.SEND_PAYMENT_LINK;
  const approvalCopy = caseItem.recommendation.requiresApproval ? "You are approving one bounded recovery action." : "This case is policy-eligible. The action can run once and will be recorded.";
  const integrationCopy = supportsTestLink
    ? `A Razorpay test Payment Link will be created for this synthetic case. SMS, email, and reminders are disabled, so no customer is contacted. ${integration.webhookConfigured ? "Only a signed payment webhook can mark it verified recovered." : "It remains pending until signed webhook verification is configured."}`
    : integration.configured
      ? "This is not a Payment Link route, so RecoveryPilot will use a clearly labelled local simulation. No customer will be contacted and no provider action will run."
    : "No Razorpay test keys are configured, so RecoveryPilot will run a clearly labelled local simulated outcome. No customer will be contacted and no real money will be collected.";
  const buttonCopy = supportsTestLink
    ? (caseItem.recommendation.requiresApproval ? "Approve & create test link" : "Create test link")
    : (caseItem.recommendation.requiresApproval ? "Approve & run simulation" : "Run simulated action");
  openModal(`<div class="eyebrow">TEST-MODE CONFIRMATION</div><h2 id="modal-title">Run a bounded recovery action?</h2><p>${escapeHTML(approvalCopy)}</p><div class="modal-callout"><strong>${escapeHTML(caseItem.recommendation.actionLabel)}</strong><br />${formatInr(caseItem.amount)} · ${escapeHTML(caseItem.id)}<br />${escapeHTML(integrationCopy)}</div><div class="modal-actions"><button class="button button-secondary" data-action="close-modal" type="button">Cancel</button><button class="button button-primary" data-action="run-action" data-case="${caseItem.id}" type="button">${buttonCopy}</button></div>`);
}

function showStopConfirmation(caseId) {
  const caseItem = findEnrichedCase(caseId);
  if (!caseItem) return;
  openModal(`<div class="eyebrow">STOP RECOVERY</div><h2 id="modal-title">Stop this recovery case?</h2><p>This records a merchant decision and prevents another action in this local demo.</p><div class="modal-callout"><strong>${escapeHTML(caseItem.id)} · ${formatInr(caseItem.amount)}</strong><br />Reason recorded: Merchant prefers manual follow-up. No simulated recovery value will be added.</div><div class="modal-actions"><button class="button button-secondary" data-action="close-modal" type="button">Cancel</button><button class="button button-danger" data-action="stop-case" data-case="${caseItem.id}" type="button">Confirm stop</button></div>`);
}

function addAudit(entry) {
  state.audit = [...state.audit, entry];
}

async function requestTestPaymentLink(caseItem) {
  try {
    const response = await fetch("/api/razorpay/payment-link", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ caseId: caseItem.id }),
    });
    const payload = await response.json().catch(() => ({}));
    if (response.ok && typeof payload.paymentLink?.shortUrl === "string") {
      return { kind: "created", paymentLink: payload.paymentLink };
    }
    if (payload.code === "test_mode_not_configured") {
      return { kind: "demo_fallback", message: payload.message };
    }
    return { kind: "failed", message: typeof payload.message === "string" ? payload.message : "The Razorpay test-mode adapter could not create a link." };
  } catch {
    return { kind: "demo_fallback", message: "The optional test-mode adapter is unavailable, so RecoveryPilot kept this action in labelled local simulation." };
  }
}

async function recordServerApproval(caseItem) {
  try {
    const response = await fetch("/api/recovery/approvals", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ caseId: caseItem.id }),
    });
    const payload = await response.json().catch(() => ({}));
    return response.ok ? { ok: true } : { ok: false, message: typeof payload.message === "string" ? payload.message : "The server could not record merchant approval." };
  } catch {
    return { ok: false, message: "The server could not record merchant approval, so no test link was created." };
  }
}

async function runAction(caseId) {
  const enriched = findEnrichedCase(caseId);
  if (!enriched || isCompleted(enriched) || displayStatus(enriched).kind === "stopped") return;
  const { recommendation } = enriched;
  const supportsTestLink = integration.configured && recommendation.action === RECOVERY_ACTIONS.SEND_PAYMENT_LINK;
  if (recommendation.requiresApproval) {
    addAudit(createAuditEntry({
      caseItem: enriched,
      recommendation,
      eventType: "merchant_approved",
      actor: "Aster & Co. merchant",
      note: "Merchant approved one bounded synthetic test-mode action. No live customer contact or charge was authorised.",
    }));
  }

  if (supportsTestLink && recommendation.requiresApproval) {
    const approval = await recordServerApproval(enriched);
    if (!approval.ok) {
      addAudit(createAuditEntry({
        caseItem: enriched,
        recommendation,
        eventType: "server_approval_failed",
        actor: "RecoveryPilot test-mode adapter",
        note: `Server approval was not recorded: ${approval.message} No link, customer contact, or recovery was created.`,
      }));
      closeModal();
      render();
      showToast("Server approval failed safely. No test link was created.");
      return;
    }
  }

  if (!supportsTestLink) {
    if (integration.configured) {
      addAudit(createAuditEntry({
        caseItem: enriched,
        recommendation,
        eventType: "action_kept_in_simulation",
        actor: "RecoveryPilot demo agent",
        note: "This policy route is not a Payment Link action, so it remains a labelled local simulation. No customer or provider action occurred.",
      }));
    }
    const result = runSimulatedAction({ caseItem: enriched, recommendation, approved: true, actor: "RecoveryPilot demo agent" });
    state.cases = state.cases.map((caseItem) => caseItem.id === caseId ? { ...caseItem, ...result.casePatch } : caseItem);
    addAudit(result.auditEntry);
    closeModal();
    render();
    const didRecover = result.casePatch.recoveryStatus === "simulated_recovered";
    showToast(didRecover ? `${formatInr(enriched.amount)} recorded as a local simulated recovery. No Razorpay link or customer contact occurred.` : "Local simulated outcome recorded. No Razorpay link or customer contact occurred.");
    return;
  }

  state.cases = state.cases.map((caseItem) => caseItem.id === caseId ? { ...caseItem, recoveryStatus: "action_running", simulatedRecoveredAmount: 0 } : caseItem);
  closeModal();
  render();

  const linkRequest = await requestTestPaymentLink(enriched);
  if (linkRequest.kind === "created") {
    state.cases = state.cases.map((caseItem) => caseItem.id === caseId ? {
      ...caseItem,
      recoveryStatus: "test_link_created",
      simulatedRecoveredAmount: 0,
      simulatedActionAt: new Date().toISOString(),
      testPaymentLinkId: linkRequest.paymentLink.id,
      testPaymentLinkUrl: linkRequest.paymentLink.shortUrl,
    } : caseItem);
    addAudit(createAuditEntry({
      caseItem: enriched,
      recommendation,
      eventType: "razorpay_test_link_created",
      actor: "RecoveryPilot test-mode adapter",
      note: `Razorpay test Payment Link ${linkRequest.paymentLink.referenceId} created with SMS, email, and reminders disabled. It is pending test payment; no recovery is confirmed.`,
    }));
    render();
    showToast("Razorpay test link created. It is pending a test payment; recovered value is still ₹0.");
    return;
  }

  if (linkRequest.kind === "failed") {
    state.cases = state.cases.map((caseItem) => caseItem.id === caseId ? { ...caseItem, recoveryStatus: "integration_failed", simulatedRecoveredAmount: 0 } : caseItem);
    addAudit(createAuditEntry({
      caseItem: enriched,
      recommendation,
      eventType: "razorpay_test_link_failed",
      actor: "RecoveryPilot test-mode adapter",
      note: `No test link was created: ${linkRequest.message} No customer was contacted and no recovery was recorded.`,
    }));
    render();
    showToast("Test link was not created. The case was safely stopped with no recovery recorded.");
    return;
  }

  state.cases = state.cases.map((caseItem) => caseItem.id === caseId ? { ...caseItem, recoveryStatus: "integration_failed", simulatedRecoveredAmount: 0 } : caseItem);
  addAudit(createAuditEntry({
    caseItem: enriched,
    recommendation,
    eventType: "test_link_unavailable",
    actor: "RecoveryPilot test-mode adapter",
    note: `${linkRequest.message} The test-link route was not simulated after a configured adapter attempt. No customer contact or recovery was recorded.`,
  }));
  render();
  showToast("Configured test link was unavailable. No customer contact or recovery was recorded.");
}

function stopCase(caseId) {
  const enriched = findEnrichedCase(caseId);
  if (!enriched || isCompleted(enriched)) return;
  state.cases = state.cases.map((caseItem) => caseItem.id === caseId ? { ...caseItem, recoveryStatus: "manually_stopped" } : caseItem);
  addAudit(createAuditEntry({
    caseItem: enriched,
    recommendation: enriched.recommendation,
    eventType: "merchant_stopped_recovery",
    actor: "Aster & Co. merchant",
    note: "Merchant chose manual follow-up. RecoveryPilot will not contact, retry, or charge this synthetic case.",
  }));
  closeModal();
  render();
  showToast("Recovery stopped and audit entry recorded. No action was taken.");
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  toastRoot.append(toast);
  window.setTimeout(() => toast.remove(), 4400);
}

async function copyDemoSummary() {
  const metrics = getBatchMetrics(state.cases, DEFAULT_RECOVERY_POLICY);
  const breakdown = getBreakdown();
  const summary = [
    "RecoveryPilot — AI Revenue Recovery demo",
    "All data, actions, and outcomes are synthetic; Razorpay usage is test mode only.",
    `Batch: ${metrics.totalCases} events · ${formatInr(metrics.totalAtRiskAmount)} at risk`,
    `Simulated recovered: ${formatInr(metrics.simulatedRecoveredAmount)} (${(metrics.simulatedRecoveryRate * 100).toFixed(1)}%)`,
    `Verified test-mode recovery: ${formatInr(metrics.verifiedRecoveredAmount)} (signed webhook only)`,
    `Guardrails: ${breakdown.stopped.count} actions stopped by policy · ${breakdown.approval.count} awaiting merchant approval`,
    "Flow: detect → explain → policy gate → approve → bounded action → verify → audit.",
    "Labels: local simulated recovery is not payment; verified recovery requires a signed Razorpay test webhook.",
  ].join("\n");
  try {
    await navigator.clipboard.writeText(summary);
    showToast("Demo summary copied. It is ready for your application or pitch notes.");
  } catch {
    showToast("Clipboard access is unavailable here. The batch report still contains the complete summary.");
  }
}

document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-action], [data-view]");
  if (!trigger) return;
  const { action, view, case: caseId, tab } = trigger.dataset;
  if (trigger.matches("[data-modal-content]")) return;
  if (view) {
    state.view = view;
    sidebar.classList.remove("is-open");
    render();
    return;
  }
  if (action === "toggle-menu") sidebar.classList.toggle("is-open");
  if (action === "open-case") { closeModal(); state.selectedCaseId = caseId; state.view = "detail"; sidebar.classList.remove("is-open"); render(); }
  if (action === "open-approvals") { closeModal(); state.view = "queue"; state.queueTab = "needs_approval"; render(); }
  if (action === "set-tab") { state.queueTab = tab; render(); }
  if (action === "show-policy") showPolicy();
  if (action === "show-demo-guide") showDemoGuide();
  if (action === "confirm-run") showRunConfirmation(caseId);
  if (action === "run-action") runAction(caseId);
  if (action === "confirm-stop") showStopConfirmation(caseId);
  if (action === "stop-case") stopCase(caseId);
  if (action === "close-modal") closeModal();
  if (action === "copy-summary") copyDemoSummary();
  if (action === "reset-demo") { window.localStorage.removeItem(STORAGE_KEY); state = createInitialState(); render(); showToast("Demo state reset to the baseline synthetic batch."); }
});

document.addEventListener("input", (event) => {
  if (event.target.dataset.action === "search") {
    state.query = event.target.value;
    const cursor = event.target.selectionStart;
    render();
    const input = document.querySelector("[data-action='search']");
    input?.focus();
    input?.setSelectionRange(cursor, cursor);
  }
});

document.addEventListener("keydown", (event) => {
  const row = event.target.closest?.("tr[data-action='open-case']");
  if (row && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    state.selectedCaseId = row.dataset.case;
    state.view = "detail";
    render();
  }
  if (event.key === "Escape" && modalRoot.innerHTML) closeModal();
});

render();
refreshIntegrationStatus();
refreshVerifiedOutcomes();
window.setInterval(refreshVerifiedOutcomes, 5000);
