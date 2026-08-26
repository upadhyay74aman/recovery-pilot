/**
 * Explainable recovery planning for RecoveryPilot.
 *
 * This module deliberately uses the deterministic policy engine rather than a
 * predictive model. Its purpose is to turn the policy result and recorded
 * case signals into a reviewable, bounded plan that a merchant can inspect.
 */

import {
  DEFAULT_RECOVERY_POLICY,
  RECOVERY_ACTIONS,
  RECOVERY_DECISIONS,
  formatInr,
  getRecommendation,
  getStopReason,
  isHighRisk,
} from "./recoveryEngine.js";

const TRANSIENT_FAILURES = new Set([
  "upi_timeout",
  "upi_pending",
  "issuer_unavailable",
  "network_drop",
]);

const humanize = (value) =>
  String(value ?? "unknown")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const wholeNumber = (value) => (Number.isFinite(value) ? value : 0);

const mergePolicy = (policy) => ({
  ...DEFAULT_RECOVERY_POLICY,
  ...policy,
  highRiskSignals: policy?.highRiskSignals ?? DEFAULT_RECOVERY_POLICY.highRiskSignals,
});

const confidenceBand = (confidence) => {
  if (confidence >= 0.9) return "high";
  if (confidence >= 0.76) return "moderate";
  return "low";
};

const signal = (id, label, tone, detail) => ({ id, label, tone, detail });

const actionConstraint = (action) => {
  switch (action) {
    case RECOVERY_ACTIONS.SCHEDULE_RETRY:
      return "Run one payment retry only; do not create a customer contact as part of this step.";
    case RECOVERY_ACTIONS.SEND_PAYMENT_LINK:
      return "Issue one customer-controlled payment link only; never retry a payment instrument automatically.";
    case RECOVERY_ACTIONS.SEND_INVOICE_REMINDER:
      return "Send one compliant invoice reminder only, within the remaining contact allowance.";
    case RECOVERY_ACTIONS.ESCALATE_TO_MERCHANT:
      return "Create a merchant review task only; no autonomous customer outreach is permitted.";
    default:
      return "Do not retry, contact, or collect through this recovery workflow.";
  }
};

/**
 * Returns a human-reviewable diagnosis of the observed case. It does not infer
 * facts that are absent from the synthetic case record.
 */
export const diagnoseCase = (caseItem) => {
  const amount = formatInr(wholeNumber(caseItem.amount));
  const reason = humanize(caseItem.failureReason);

  if (caseItem.type === "overdue_invoice") {
    return {
      category: "Overdue receivable",
      summary: `${amount} invoice is ${wholeNumber(caseItem.daysOverdue)} day${wholeNumber(caseItem.daysOverdue) === 1 ? "" : "s"} overdue.`,
      observedCause: reason,
      evidence: caseItem.signalSummary ?? "No additional invoice context was recorded.",
    };
  }

  if (caseItem.type === "checkout_abandoned") {
    return {
      category: "Checkout drop-off",
      summary: `${amount} checkout was abandoned before a completed payment was recorded.`,
      observedCause: reason,
      evidence: caseItem.signalSummary ?? "No additional checkout context was recorded.",
    };
  }

  if (TRANSIENT_FAILURES.has(caseItem.failureReason)) {
    return {
      category: "Transient payment interruption",
      summary: `${amount} payment has a recorded transient interruption (${reason}).`,
      observedCause: reason,
      evidence: caseItem.signalSummary ?? "No additional payment context was recorded.",
    };
  }

  return {
    category: "Payment failure requiring a bounded route",
    summary: `${amount} payment did not complete and has no verified transient-success signal.`,
    observedCause: reason,
    evidence: caseItem.signalSummary ?? "No additional payment context was recorded.",
  };
};

/**
 * Labels the fixture confidence transparently. The value is a recorded demo
 * signal-strength input, not a model accuracy claim or payment prediction.
 */
export const assessConfidence = (caseItem) => {
  const score = Math.max(0, Math.min(1, wholeNumber(caseItem.confidence)));
  const band = confidenceBand(score);
  const percentage = Math.round(score * 100);

  return {
    score,
    percentage,
    band,
    label: `${humanize(band)} signal coverage`,
    explanation:
      `${percentage}% is the recorded evidence-strength signal for this synthetic case. ` +
      "It is not an ML accuracy score, payment-success probability, or guarantee.",
  };
};

/**
 * Exposes each safety-relevant input as a separate, scannable signal.
 */
export const getRiskAndEligibilitySignals = (
  caseItem,
  policy = DEFAULT_RECOVERY_POLICY,
) => {
  const activePolicy = mergePolicy(policy);
  const activeRiskSignals = caseItem.riskSignals ?? [];
  const signals = [];

  if (isHighRisk(caseItem, activePolicy)) {
    signals.push(
      signal(
        "high-risk-block",
        "High-risk signal blocks recovery",
        "blocked",
        activeRiskSignals.length
          ? `Recorded: ${activeRiskSignals.map(humanize).join(", ")}.`
          : "Case is marked high risk.",
      ),
    );
  } else if (activeRiskSignals.length) {
    signals.push(
      signal(
        "review-signals",
        "Non-blocking review signals present",
        "review",
        `Recorded: ${activeRiskSignals.map(humanize).join(", ")}.`,
      ),
    );
  } else {
    signals.push(
      signal("risk-clear", "No blocking risk signal recorded", "clear", "No configured high-risk signal is present."),
    );
  }

  const retryCount = wholeNumber(caseItem.retryCount);
  if (caseItem.type === "failed_payment") {
    signals.push(
      signal(
        "retry-allowance",
        retryCount >= activePolicy.maxRetries ? "Retry allowance exhausted" : "Retry allowance remains",
        retryCount >= activePolicy.maxRetries ? "blocked" : "clear",
        `${retryCount} of ${activePolicy.maxRetries} permitted retries have been used.`,
      ),
    );
  }

  const contactAttempts = wholeNumber(caseItem.contactAttempts);
  signals.push(
    signal(
      "contact-allowance",
      contactAttempts >= activePolicy.maxContactAttempts
        ? "Contact allowance exhausted"
        : "Contact allowance remains",
      contactAttempts >= activePolicy.maxContactAttempts ? "blocked" : "clear",
      `${contactAttempts} of ${activePolicy.maxContactAttempts} permitted customer contacts have been used.`,
    ),
  );

  const amount = wholeNumber(caseItem.amount);
  signals.push(
    signal(
      "recovery-value",
      amount < activePolicy.minimumRecoveryAmount ? "Below recovery-contact value floor" : "Meets recovery-contact value floor",
      amount < activePolicy.minimumRecoveryAmount ? "blocked" : "clear",
      `${formatInr(amount)} compared with the ${formatInr(activePolicy.minimumRecoveryAmount)} policy floor.`,
    ),
  );

  const confidence = assessConfidence(caseItem);
  signals.push(
    signal(
      "evidence-strength",
      confidence.label,
      confidence.band === "low" ? "review" : "clear",
      confidence.explanation,
    ),
  );

  if (caseItem.type === "overdue_invoice") {
    signals.push(
      signal(
        "invoice-age",
        `${wholeNumber(caseItem.daysOverdue)} days overdue`,
        wholeNumber(caseItem.daysOverdue) >= activePolicy.overdueEscalationDays ? "review" : "clear",
        `Merchant escalation threshold is ${activePolicy.overdueEscalationDays} overdue days.`,
      ),
    );
  }

  return signals;
};

const getCounterfactualGuidance = (caseItem, recommendation, policy) => {
  const activePolicy = mergePolicy(policy);
  const guidance = [];
  const stopReason = getStopReason(caseItem, activePolicy);

  if (isHighRisk(caseItem, activePolicy)) {
    guidance.push({
      condition: "Risk workflow clears the case",
      result: "Do not resume recovery automatically. A separate risk-review decision and a fresh merchant review would be required.",
    });
  }

  if (wholeNumber(caseItem.amount) < activePolicy.minimumRecoveryAmount) {
    guidance.push({
      condition: "A documented merchant policy exception exists",
      result: "Only then may the value floor be reconsidered; the default remains no contact.",
    });
  }

  if (
    caseItem.type === "failed_payment" &&
    wholeNumber(caseItem.retryCount) >= activePolicy.maxRetries
  ) {
    guidance.push({
      condition: "Merchant selects a different, approved recovery route",
      result: "Do not add another retry. A new route must still respect contact limits and approval gates.",
    });
  }

  if (wholeNumber(caseItem.contactAttempts) >= activePolicy.maxContactAttempts) {
    guidance.push({
      condition: "Merchant reviews and explicitly changes the contact policy",
      result: "Do not send another automated reminder or link under the current policy.",
    });
  }

  if (recommendation.requiresApproval) {
    guidance.push({
      condition: "Merchant approval is recorded",
      result: "The single recommended action becomes eligible, subject to all other stop conditions.",
    });
  }

  if (wholeNumber(caseItem.confidence) < activePolicy.lowConfidenceApprovalThreshold) {
    guidance.push({
      condition: "Additional case evidence is attached or a merchant approves",
      result: "The low-evidence route may proceed only as the same bounded action; confidence never overrides a risk block.",
    });
  }

  if (!stopReason && !recommendation.requiresApproval) {
    guidance.push({
      condition: "Current recorded conditions remain true",
      result: "The one bounded action is eligible now; stop immediately if a new risk, retry-cap, or contact-cap signal appears.",
    });
  }

  return guidance;
};

/**
 * Produces a complete, deterministic plan. `safeToExecute` is intentionally
 * conservative: it is true only for a policy-ready case and never grants a
 * broader action than `boundedAction`.
 */
export const buildRecoveryPlan = (
  caseItem,
  policy = DEFAULT_RECOVERY_POLICY,
) => {
  const activePolicy = mergePolicy(policy);
  const recommendation = getRecommendation(caseItem, activePolicy);
  const atRiskValue = wholeNumber(caseItem.amount);
  const expectedRecoverableValue = wholeNumber(recommendation.projectedRecoveryAmount);
  const isStopped = recommendation.decision === RECOVERY_DECISIONS.STOPPED;

  return {
    caseId: caseItem.id,
    planVersion: "deterministic-policy-v1",
    diagnosis: diagnoseCase(caseItem),
    confidence: assessConfidence(caseItem),
    riskAndEligibilitySignals: getRiskAndEligibilitySignals(caseItem, activePolicy),
    eligibility: {
      decision: recommendation.decision,
      label: humanize(recommendation.decision),
      safeToExecute: recommendation.decision === RECOVERY_DECISIONS.READY,
      requiresMerchantApproval: recommendation.requiresApproval,
      stopReason: recommendation.stopReason,
    },
    boundedAction: {
      id: recommendation.action,
      label: recommendation.actionLabel,
      description: recommendation.explanation,
      constraint: actionConstraint(recommendation.action),
      policyBoundaries: recommendation.policyBoundaries,
    },
    value: {
      atRiskAmount: atRiskValue,
      atRiskLabel: formatInr(atRiskValue),
      expectedRecoveryRate: recommendation.expectedRecoveryRate,
      expectedRecoveryRateLabel: `${Math.round(recommendation.expectedRecoveryRate * 100)}% deterministic demo assumption`,
      expectedRecoverableAmount: expectedRecoverableValue,
      expectedRecoverableLabel: formatInr(expectedRecoverableValue),
    },
    holdAndStopTriggers: isStopped
      ? [
          {
            trigger: "Stop now",
            consequence: recommendation.stopReason,
          },
        ]
      : [
          ...(recommendation.requiresApproval
            ? [
                {
                  trigger: "Approval absent",
                  consequence: "Hold the action until a merchant approval record exists.",
                },
              ]
            : []),
          {
            trigger: "New high-risk or dispute signal",
            consequence: "Stop recovery contact and route the case to risk review.",
          },
          {
            trigger: "Retry or contact cap reached",
            consequence: "Stop the planned action; do not retry or contact beyond the configured policy cap.",
          },
          {
            trigger: "Action result is unresolved",
            consequence: "Do not count a projected or pending amount as recovered; retain an audit record for follow-up.",
          },
        ],
    whatWouldMakeThisSafe: getCounterfactualGuidance(
      caseItem,
      recommendation,
      activePolicy,
    ),
    dataDisclosure:
      "This is an explainable deterministic plan over synthetic demo data. Expected value is a policy assumption, not a prediction or actual money recovered.",
  };
};

/** Convenience helper for rendering a batch without mutating the source rows. */
export const buildRecoveryPlans = (cases, policy = DEFAULT_RECOVERY_POLICY) =>
  cases.map((caseItem) => buildRecoveryPlan(caseItem, policy));
