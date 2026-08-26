import assert from "node:assert/strict";
import { recoveryCases } from "../src/data/recoveryData.js";
import { RECOVERY_DECISIONS } from "../src/lib/recoveryEngine.js";
import { evaluateBatch } from "../src/lib/batchEvaluation.js";

const evaluation = evaluateBatch(recoveryCases);
const { totals, decisions, policyStopCoverage, allowedActionCoverage, simulatedReplay, counterfactuals } = evaluation;

assert.equal(totals.caseCount, recoveryCases.length, "Batch count must reconcile.");
assert.equal(
  decisions[RECOVERY_DECISIONS.READY] +
    decisions[RECOVERY_DECISIONS.APPROVAL_REQUIRED] +
    decisions[RECOVERY_DECISIONS.STOPPED],
  totals.caseCount,
  "Every case must have exactly one policy decision.",
);
assert.equal(
  simulatedReplay.attemptedCaseCount,
  totals.caseCount - decisions[RECOVERY_DECISIONS.STOPPED],
  "Only non-stopped cases may enter the deterministic replay.",
);
assert.equal(policyStopCoverage.missedStopCaseIds.length, 0, "No explicit stop-rule case may be allowed through.");
assert.equal(policyStopCoverage.unexpectedStoppedCaseIds.length, 0, "Stopped cases must have an explicit policy reason.");
assert.equal(policyStopCoverage.agreementRate, 1, "Stop-rule agreement must be complete for the synthetic batch.");
assert.ok(allowedActionCoverage.length >= 3, "The fixture must cover several permitted recovery routes.");
assert.ok(counterfactuals.approvalWouldUnlockCount > 0, "The fixture must include merchant approval gates.");
assert.ok(simulatedReplay.outcomes.simulated_recovered > 0, "The fixture must include a deterministic recovered demo outcome.");

console.log(
  `Synthetic policy replay: ${totals.caseCount} cases | ` +
    `${decisions.ready} ready, ${decisions.approval_required} approval-gated, ${decisions.stopped} stopped.`,
);
console.log(
  `Stop-rule agreement: ${policyStopCoverage.matchedStopCount}/${policyStopCoverage.requiredStopCount} | ` +
    `Replay: ${simulatedReplay.attemptedCaseCount} cases, ₹${simulatedReplay.simulatedRecoveredAmount} fixture-simulated.`,
);
console.log(
  `Approval counterfactual: ${counterfactuals.approvalWouldUnlockCount} cases, ` +
    `₹${counterfactuals.approvalGatedProjectedAmount} policy-projected after approval (not a payment forecast).`,
);
