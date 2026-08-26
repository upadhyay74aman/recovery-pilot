/**
 * Deterministic policy engine for the RecoveryPilot demo.
 *
 * It intentionally does not call a model or a payment provider. Keeping the
 * policy local makes every decision explainable, bounded, and safe to demo.
 */

export const RECOVERY_ACTIONS = Object.freeze({
  NONE: "none",
  SCHEDULE_RETRY: "schedule_retry",
  SEND_PAYMENT_LINK: "send_payment_link",
  SEND_INVOICE_REMINDER: "send_invoice_reminder",
  ESCALATE_TO_MERCHANT: "escalate_to_merchant",
});

export const RECOVERY_DECISIONS = Object.freeze({
  READY: "ready",
  APPROVAL_REQUIRED: "approval_required",
  STOPPED: "stopped",
});

export const DEFAULT_RECOVERY_POLICY = Object.freeze({
  maxRetries: 2,
  maxContactAttempts: 3,
  minimumRecoveryAmount: 500,
  highValueApprovalThreshold: 7500,
  lowConfidenceApprovalThreshold: 0.76,
  overdueEscalationDays: 15,
  highRiskSignals: [
    "suspected_fraud",
    "chargeback_open",
    "blocked_instrument",
    "account_takeover_signal",
  ],
});

const ACTION_DETAILS = Object.freeze({
  [RECOVERY_ACTIONS.NONE]: {
    label: "Do not contact",
    expectedRecoveryRate: 0,
  },
  [RECOVERY_ACTIONS.SCHEDULE_RETRY]: {
    label: "Schedule one payment retry",
    expectedRecoveryRate: 0.54,
  },
  [RECOVERY_ACTIONS.SEND_PAYMENT_LINK]: {
    label: "Send a fresh payment link",
    expectedRecoveryRate: 0.42,
  },
  [RECOVERY_ACTIONS.SEND_INVOICE_REMINDER]: {
    label: "Send invoice reminder",
    expectedRecoveryRate: 0.36,
  },
  [RECOVERY_ACTIONS.ESCALATE_TO_MERCHANT]: {
    label: "Escalate to merchant",
    expectedRecoveryRate: 0.24,
  },
});

const TEMPORARY_FAILURES = new Set([
  "upi_timeout",
  "upi_pending",
  "issuer_unavailable",
  "network_drop",
]);

const PAYMENT_LINK_REASONS = new Set([
  "checkout_abandoned",
  "bank_declined_insufficient_funds",
  "bank_declined_do_not_honor",
]);

const mergePolicy = (policy) => ({
  ...DEFAULT_RECOVERY_POLICY,
  ...policy,
  highRiskSignals: policy?.highRiskSignals ?? DEFAULT_RECOVERY_POLICY.highRiskSignals,
});

export const formatInr = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount ?? 0);

export const isHighRisk = (caseItem, policy = DEFAULT_RECOVERY_POLICY) => {
  const activePolicy = mergePolicy(policy);
  return (
    caseItem.riskLevel === "high" ||
    caseItem.riskSignals?.some((signal) => activePolicy.highRiskSignals.includes(signal))
  );
};

export const getStopReason = (caseItem, policy = DEFAULT_RECOVERY_POLICY) => {
  const activePolicy = mergePolicy(policy);

  if (isHighRisk(caseItem, activePolicy)) {
    return "High-risk or dispute signal: recovery contact is blocked and requires a separate risk workflow.";
  }

  if (caseItem.amount < activePolicy.minimumRecoveryAmount) {
    return `Amount is below the ${formatInr(activePolicy.minimumRecoveryAmount)} recovery-contact threshold.`;
  }

  if (
    caseItem.type === "failed_payment" &&
    caseItem.retryCount >= activePolicy.maxRetries
  ) {
    return `Retry cap reached: ${caseItem.retryCount} of ${activePolicy.maxRetries} permitted retries have already been used.`;
  }

  if (caseItem.contactAttempts >= activePolicy.maxContactAttempts) {
    return `Contact cap reached: ${caseItem.contactAttempts} of ${activePolicy.maxContactAttempts} permitted contacts have already been used.`;
  }

  return null;
};

const chooseAction = (caseItem, policy) => {
  if (
    caseItem.type === "overdue_invoice" &&
    caseItem.daysOverdue >= policy.overdueEscalationDays
  ) {
    return RECOVERY_ACTIONS.ESCALATE_TO_MERCHANT;
  }

  if (caseItem.type === "overdue_invoice") {
    return RECOVERY_ACTIONS.SEND_INVOICE_REMINDER;
  }

  if (TEMPORARY_FAILURES.has(caseItem.failureReason)) {
    return RECOVERY_ACTIONS.SCHEDULE_RETRY;
  }

  if (
    caseItem.type === "checkout_abandoned" ||
    PAYMENT_LINK_REASONS.has(caseItem.failureReason)
  ) {
    return RECOVERY_ACTIONS.SEND_PAYMENT_LINK;
  }

  return RECOVERY_ACTIONS.ESCALATE_TO_MERCHANT;
};

const getExplanation = (caseItem, action) => {
  const recoveryLabel = formatInr(caseItem.amount);

  switch (action) {
    case RECOVERY_ACTIONS.SCHEDULE_RETRY:
      return `${recoveryLabel} has a transient payment signal (${caseItem.failureReason.replaceAll("_", " ")}). One bounded retry is preferred before contacting the customer.`;
    case RECOVERY_ACTIONS.SEND_PAYMENT_LINK:
      return `${recoveryLabel} has checkout or issuer-decline intent signals. A fresh payment link offers an alternate, customer-controlled completion path.`;
    case RECOVERY_ACTIONS.SEND_INVOICE_REMINDER:
      return `${recoveryLabel} is ${caseItem.daysOverdue} day${caseItem.daysOverdue === 1 ? "" : "s"} overdue. Send one compliant invoice reminder with a payment link.`;
    case RECOVERY_ACTIONS.ESCALATE_TO_MERCHANT:
      return `${recoveryLabel} needs merchant review because it is ${caseItem.daysOverdue} days overdue or lacks a safe automated route.`;
    default:
      return "No recovery action is permitted under the current policy.";
  }
};

export const getRecommendation = (caseItem, policy = DEFAULT_RECOVERY_POLICY) => {
  const activePolicy = mergePolicy(policy);
  const stopReason = getStopReason(caseItem, activePolicy);

  if (stopReason) {
    return {
      caseId: caseItem.id,
      decision: RECOVERY_DECISIONS.STOPPED,
      action: RECOVERY_ACTIONS.NONE,
      actionLabel: ACTION_DETAILS[RECOVERY_ACTIONS.NONE].label,
      requiresApproval: false,
      stopReason,
      explanation: stopReason,
      confidence: caseItem.confidence,
      expectedRecoveryRate: 0,
      projectedRecoveryAmount: 0,
      policyBoundaries: ["No customer contact", "No payment retry", "Record stop decision"],
      isSimulated: true,
    };
  }

  const action = chooseAction(caseItem, activePolicy);
  const requiresApproval =
    caseItem.amount >= activePolicy.highValueApprovalThreshold ||
    caseItem.confidence < activePolicy.lowConfidenceApprovalThreshold ||
    action === RECOVERY_ACTIONS.ESCALATE_TO_MERCHANT;
  const actionDetails = ACTION_DETAILS[action];

  return {
    caseId: caseItem.id,
    decision: requiresApproval
      ? RECOVERY_DECISIONS.APPROVAL_REQUIRED
      : RECOVERY_DECISIONS.READY,
    action,
    actionLabel: actionDetails.label,
    requiresApproval,
    stopReason: null,
    explanation: getExplanation(caseItem, action),
    confidence: caseItem.confidence,
    expectedRecoveryRate: actionDetails.expectedRecoveryRate,
    projectedRecoveryAmount: Math.round(caseItem.amount * actionDetails.expectedRecoveryRate),
    policyBoundaries: [
      `At most ${activePolicy.maxRetries} payment retries`,
      `At most ${activePolicy.maxContactAttempts} customer contacts`,
      caseItem.amount >= activePolicy.highValueApprovalThreshold
        ? "High-value action requires merchant approval"
        : "High-risk signals are blocked automatically",
    ],
    isSimulated: true,
  };
};

export const getPrioritizedCases = (cases, policy = DEFAULT_RECOVERY_POLICY) =>
  cases
    .map((caseItem) => {
      const recommendation = getRecommendation(caseItem, policy);
      const decisionWeight =
        recommendation.decision === RECOVERY_DECISIONS.READY
          ? 2
          : recommendation.decision === RECOVERY_DECISIONS.APPROVAL_REQUIRED
            ? 1
            : 0;
      const priorityScore = Math.round(
        decisionWeight * 10000 +
          caseItem.amount * caseItem.confidence +
          recommendation.expectedRecoveryRate * 1000,
      );
      return { ...caseItem, recommendation, priorityScore };
    })
    .sort((left, right) => right.priorityScore - left.priorityScore);

export const getBatchMetrics = (cases, policy = DEFAULT_RECOVERY_POLICY) => {
  const prioritizedCases = getPrioritizedCases(cases, policy);
  const countByDecision = (decision) =>
    prioritizedCases.filter((item) => item.recommendation.decision === decision);
  const ready = countByDecision(RECOVERY_DECISIONS.READY);
  const approvals = countByDecision(RECOVERY_DECISIONS.APPROVAL_REQUIRED);
  const stopped = countByDecision(RECOVERY_DECISIONS.STOPPED);
  const simulatedRecoveredAmount = cases.reduce(
    (total, caseItem) => total + (caseItem.simulatedRecoveredAmount ?? 0),
    0,
  );
  const verifiedRecoveredAmount = cases.reduce(
    (total, caseItem) => total + (caseItem.verifiedRecoveredAmount ?? 0),
    0,
  );
  const totalAtRiskAmount = cases.reduce((total, caseItem) => total + caseItem.amount, 0);
  const projectedRecoveryAmount = prioritizedCases.reduce(
    (total, caseItem) => total + caseItem.recommendation.projectedRecoveryAmount,
    0,
  );

  return {
    totalCases: cases.length,
    totalAtRiskAmount,
    readyCount: ready.length,
    approvalRequiredCount: approvals.length,
    stoppedCount: stopped.length,
    projectedRecoverableAmount: projectedRecoveryAmount,
    // This amount comes solely from deterministic demo outcomes and must be
    // labelled "simulated" in the UI; it is never an actual settlement total.
    simulatedRecoveredAmount,
    simulatedRecoveryRate:
      totalAtRiskAmount === 0 ? 0 : simulatedRecoveredAmount / totalAtRiskAmount,
    // Verified recovery is the only amount confirmed by a signed provider
    // event. It is kept distinct from the reproducible local simulation.
    verifiedRecoveredAmount,
    verifiedRecoveryRate:
      totalAtRiskAmount === 0 ? 0 : verifiedRecoveredAmount / totalAtRiskAmount,
    dataDisclosure:
      "Projected and recovered values are simulated demo metrics. They do not represent actual money collected or settled.",
  };
};

export const createAuditEntry = ({
  caseItem,
  recommendation,
  eventType,
  actor = "RecoveryPilot demo agent",
  note,
  timestamp = new Date().toISOString(),
}) => ({
  id: `audit-${caseItem.id}-${eventType}-${timestamp}`,
  caseId: caseItem.id,
  eventType,
  actor,
  timestamp,
  action: recommendation.action,
  actionLabel: recommendation.actionLabel,
  decision: recommendation.decision,
  reason: recommendation.explanation,
  policyBoundaries: recommendation.policyBoundaries,
  note: note ?? "Synthetic/test-mode demo event. No real money was collected.",
  isSimulated: true,
});

/**
 * Returns a state patch and audit event; it never mutates its arguments and
 * never calls Razorpay. UI code can apply the returned patch to its local state.
 */
export const runSimulatedAction = ({
  caseItem,
  recommendation = getRecommendation(caseItem),
  approved = false,
  actor,
  timestamp,
}) => {
  if (recommendation.decision === RECOVERY_DECISIONS.STOPPED) {
    return {
      casePatch: { recoveryStatus: "stopped" },
      auditEntry: createAuditEntry({
        caseItem,
        recommendation,
        eventType: "action_blocked",
        actor,
        timestamp,
      }),
    };
  }

  if (recommendation.requiresApproval && !approved) {
    return {
      casePatch: { recoveryStatus: "awaiting_approval" },
      auditEntry: createAuditEntry({
        caseItem,
        recommendation,
        eventType: "approval_requested",
        actor,
        timestamp,
      }),
    };
  }

  const expectedResult = caseItem.simulation?.expectedResult ?? "pending";
  const simulatedRecoveredAmount =
    expectedResult === "recover" ? caseItem.amount : 0;
  const recoveryStatus =
    expectedResult === "recover"
      ? "simulated_recovered"
      : expectedResult === "no_response"
        ? "simulated_no_response"
        : "simulated_pending";

  return {
    casePatch: {
      recoveryStatus,
      simulatedRecoveredAmount,
      simulatedActionAt: timestamp ?? new Date().toISOString(),
    },
    auditEntry: createAuditEntry({
      caseItem,
      recommendation,
      eventType: "simulated_action_run",
      actor,
      timestamp,
      note:
        expectedResult === "recover"
          ? `Simulated demo outcome: ${formatInr(simulatedRecoveredAmount)} marked as recoverable in the local demo. No real money was collected.`
          : "Simulated demo outcome: no settlement was collected; follow-up remains bounded by policy.",
    }),
  };
};
