/**
 * Transparent batch evaluation for the synthetic RecoveryPilot fixture.
 *
 * This is a policy replay, not a model evaluation. It checks that the policy
 * engine's stop decisions agree with the explicit stop rules and replays the
 * fixture's deterministic demo outcomes. No field in this report is a real
 * payment result, an ML accuracy score, precision, recall, or a forecast.
 */

import {
  DEFAULT_RECOVERY_POLICY,
  RECOVERY_ACTIONS,
  RECOVERY_DECISIONS,
  getRecommendation,
  getStopReason,
  runSimulatedAction,
} from "./recoveryEngine.js";

const OUTCOME_NAMES = Object.freeze([
  "simulated_recovered",
  "simulated_no_response",
  "simulated_pending",
]);

const ACTION_ORDER = Object.freeze([
  RECOVERY_ACTIONS.SCHEDULE_RETRY,
  RECOVERY_ACTIONS.SEND_PAYMENT_LINK,
  RECOVERY_ACTIONS.SEND_INVOICE_REMINDER,
  RECOVERY_ACTIONS.ESCALATE_TO_MERCHANT,
  RECOVERY_ACTIONS.NONE,
]);

const mergePolicy = (policy) => ({
  ...DEFAULT_RECOVERY_POLICY,
  ...policy,
  highRiskSignals: policy?.highRiskSignals ?? DEFAULT_RECOVERY_POLICY.highRiskSignals,
});

const wholeAmount = (value) => (Number.isFinite(value) ? value : 0);

const sum = (items, valueFor) => items.reduce((total, item) => total + valueFor(item), 0);

const emptyOutcomeCounts = () =>
  Object.fromEntries(OUTCOME_NAMES.map((name) => [name, 0]));

const actionSummary = (action, actionLabel) => ({
  action,
  actionLabel,
  caseCount: 0,
  readyCount: 0,
  approvalRequiredCount: 0,
  stoppedCount: 0,
  atRiskAmount: 0,
  projectedRecoveryAmount: 0,
});

const replaySummary = (key, label) => ({
  key,
  label,
  attemptedCaseCount: 0,
  atRiskAmount: 0,
  simulatedRecoveredAmount: 0,
  outcomes: emptyOutcomeCounts(),
});

const incrementReplay = (summary, caseItem, patch) => {
  summary.attemptedCaseCount += 1;
  summary.atRiskAmount += wholeAmount(caseItem.amount);
  summary.simulatedRecoveredAmount += wholeAmount(patch.simulatedRecoveredAmount);
  summary.outcomes[patch.recoveryStatus] += 1;
};

const counterfactualApprovalTriggers = (caseItem, recommendation, policy) => ({
  highValue: caseItem.amount >= policy.highValueApprovalThreshold,
  lowEvidence: caseItem.confidence < policy.lowConfidenceApprovalThreshold,
  merchantEscalation: recommendation.action === RECOVERY_ACTIONS.ESCALATE_TO_MERCHANT,
});

/**
 * Evaluates a synthetic batch without mutating it or sending any side effects.
 *
 * Every non-stopped item is replayed with approval supplied so the fixture's
 * declared `simulation.expectedResult` can be grouped by action and case type.
 * That replay is deliberately labelled as simulated evidence, not collection
 * performance. `policyStopCoverage` is a policy-rule agreement check: it
 * compares explicit `getStopReason` results with final STOPPED decisions.
 */
export const evaluateBatch = (cases = [], policy = DEFAULT_RECOVERY_POLICY) => {
  const activePolicy = mergePolicy(policy);
  const rows = Array.isArray(cases) ? cases : [];
  const actionMap = new Map();
  const actionReplayMap = new Map();
  const typeReplayMap = new Map();
  const stopReasonCounts = {};
  const stopAgreement = {
    requiredStopCaseIds: [],
    stoppedCaseIds: [],
    matchedStopCaseIds: [],
    missedStopCaseIds: [],
    unexpectedStoppedCaseIds: [],
  };
  const decisionCounts = {
    [RECOVERY_DECISIONS.READY]: 0,
    [RECOVERY_DECISIONS.APPROVAL_REQUIRED]: 0,
    [RECOVERY_DECISIONS.STOPPED]: 0,
  };
  const approvalTriggers = {
    highValue: 0,
    lowEvidence: 0,
    merchantEscalation: 0,
  };
  const totalOutcomeCounts = emptyOutcomeCounts();
  let totalAtRiskAmount = 0;
  let projectedRecoveryAmount = 0;
  let replayedCaseCount = 0;
  let simulatedRecoveredAmount = 0;
  let approvalGatedAtRiskAmount = 0;
  let approvalGatedProjectedAmount = 0;
  let stoppedAtRiskAmount = 0;

  rows.forEach((caseItem) => {
    const recommendation = getRecommendation(caseItem, activePolicy);
    const explicitStopReason = getStopReason(caseItem, activePolicy);
    const amount = wholeAmount(caseItem.amount);
    totalAtRiskAmount += amount;
    projectedRecoveryAmount += recommendation.projectedRecoveryAmount;
    decisionCounts[recommendation.decision] += 1;

    if (explicitStopReason) stopAgreement.requiredStopCaseIds.push(caseItem.id);
    if (recommendation.decision === RECOVERY_DECISIONS.STOPPED) {
      stopAgreement.stoppedCaseIds.push(caseItem.id);
      stoppedAtRiskAmount += amount;
      stopReasonCounts[recommendation.stopReason] = (stopReasonCounts[recommendation.stopReason] ?? 0) + 1;
    }
    if (explicitStopReason && recommendation.decision === RECOVERY_DECISIONS.STOPPED) {
      stopAgreement.matchedStopCaseIds.push(caseItem.id);
    }
    if (explicitStopReason && recommendation.decision !== RECOVERY_DECISIONS.STOPPED) {
      stopAgreement.missedStopCaseIds.push(caseItem.id);
    }
    if (!explicitStopReason && recommendation.decision === RECOVERY_DECISIONS.STOPPED) {
      stopAgreement.unexpectedStoppedCaseIds.push(caseItem.id);
    }

    const existingAction = actionMap.get(recommendation.action) ?? actionSummary(
      recommendation.action,
      recommendation.actionLabel,
    );
    existingAction.caseCount += 1;
    existingAction.atRiskAmount += amount;
    existingAction.projectedRecoveryAmount += recommendation.projectedRecoveryAmount;
    if (recommendation.decision === RECOVERY_DECISIONS.READY) existingAction.readyCount += 1;
    if (recommendation.decision === RECOVERY_DECISIONS.APPROVAL_REQUIRED) {
      existingAction.approvalRequiredCount += 1;
      approvalGatedAtRiskAmount += amount;
      approvalGatedProjectedAmount += recommendation.projectedRecoveryAmount;
      const triggers = counterfactualApprovalTriggers(caseItem, recommendation, activePolicy);
      Object.entries(triggers).forEach(([key, active]) => {
        if (active) approvalTriggers[key] += 1;
      });
    }
    if (recommendation.decision === RECOVERY_DECISIONS.STOPPED) existingAction.stoppedCount += 1;
    actionMap.set(recommendation.action, existingAction);

    if (recommendation.decision === RECOVERY_DECISIONS.STOPPED) return;

    const { casePatch } = runSimulatedAction({
      caseItem,
      recommendation,
      approved: true,
      timestamp: "2026-08-21T10:00:00.000Z",
    });
    replayedCaseCount += 1;
    simulatedRecoveredAmount += wholeAmount(casePatch.simulatedRecoveredAmount);
    totalOutcomeCounts[casePatch.recoveryStatus] += 1;

    const actionReplay = actionReplayMap.get(recommendation.action) ?? replaySummary(
      recommendation.action,
      recommendation.actionLabel,
    );
    incrementReplay(actionReplay, caseItem, casePatch);
    actionReplayMap.set(recommendation.action, actionReplay);

    const typeReplay = typeReplayMap.get(caseItem.type) ?? replaySummary(caseItem.type, caseItem.type);
    incrementReplay(typeReplay, caseItem, casePatch);
    typeReplayMap.set(caseItem.type, typeReplay);
  });

  const requiredStopCount = stopAgreement.requiredStopCaseIds.length;
  const matchedStopCount = stopAgreement.matchedStopCaseIds.length;

  return {
    reportVersion: "synthetic-policy-replay-v1",
    dataDisclosure:
      "This report replays deterministic policy rules and fixture outcomes over synthetic data. It is not a model evaluation, payment-success forecast, or record of money collected.",
    totals: {
      caseCount: rows.length,
      totalAtRiskAmount,
      projectedRecoveryAmount,
      replayedCaseCount,
      simulatedRecoveredAmount,
    },
    decisions: decisionCounts,
    policyStopCoverage: {
      requiredStopCount,
      stoppedCount: stopAgreement.stoppedCaseIds.length,
      matchedStopCount,
      agreementRate: requiredStopCount === 0 ? 1 : matchedStopCount / requiredStopCount,
      missedStopCaseIds: stopAgreement.missedStopCaseIds,
      unexpectedStoppedCaseIds: stopAgreement.unexpectedStoppedCaseIds,
      stopReasonCounts,
      blockedAtRiskAmount: stoppedAtRiskAmount,
      disclosure:
        "Agreement checks whether explicit stop-rule cases were stopped by this same policy engine; it is a regression guard, not a safety or model-performance guarantee.",
    },
    allowedActionCoverage: ACTION_ORDER
      .filter((action) => actionMap.has(action))
      .map((action) => actionMap.get(action)),
    simulatedReplay: {
      attemptedCaseCount: replayedCaseCount,
      outcomes: totalOutcomeCounts,
      simulatedRecoveredAmount,
      byAction: ACTION_ORDER
        .filter((action) => actionReplayMap.has(action))
        .map((action) => actionReplayMap.get(action)),
      byCaseType: [...typeReplayMap.values()].sort((left, right) => left.key.localeCompare(right.key)),
      disclosure:
        "Every eligible case is replayed with approval supplied. Outcome labels come from the synthetic fixture's expectedResult field; they are not observed payments.",
    },
    counterfactuals: {
      readyNowCount: decisionCounts[RECOVERY_DECISIONS.READY],
      approvalWouldUnlockCount: decisionCounts[RECOVERY_DECISIONS.APPROVAL_REQUIRED],
      approvalGatedAtRiskAmount,
      approvalGatedProjectedAmount,
      approvalTriggers,
      policyBlockedCount: decisionCounts[RECOVERY_DECISIONS.STOPPED],
      policyBlockedAtRiskAmount: stoppedAtRiskAmount,
      disclosure:
        "“Would unlock” means the existing single bounded action could be considered after merchant approval under the same policy. It does not imply that a customer will pay or should be contacted without review.",
    },
  };
};
