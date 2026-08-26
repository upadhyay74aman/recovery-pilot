import assert from "node:assert/strict";
import { recoveryCases } from "../src/data/recoveryData.js";
import {
  RECOVERY_DECISIONS,
  getBatchMetrics,
  getPrioritizedCases,
  runSimulatedAction,
} from "../src/lib/recoveryEngine.js";

assert.ok(recoveryCases.length >= 50, "The demo must contain a 50+ record batch.");

const prioritized = getPrioritizedCases(recoveryCases);
const stopped = prioritized.filter((caseItem) => caseItem.recommendation.decision === RECOVERY_DECISIONS.STOPPED);
const approvals = prioritized.filter((caseItem) => caseItem.recommendation.decision === RECOVERY_DECISIONS.APPROVAL_REQUIRED);
const ready = prioritized.filter((caseItem) => caseItem.recommendation.decision === RECOVERY_DECISIONS.READY);
const highRisk = prioritized.find((caseItem) => caseItem.id === "RP-1045");
const recoverableCase = prioritized.find((caseItem) => caseItem.id === "RP-1008");

assert.ok(stopped.length > 0, "At least one policy-stopped case is required.");
assert.ok(approvals.length > 0, "At least one approval-required case is required.");
assert.ok(ready.length > 0, "At least one ready-to-run case is required.");
assert.equal(highRisk.recommendation.decision, RECOVERY_DECISIONS.STOPPED, "High-risk case must be stopped.");

const simulated = runSimulatedAction({
  caseItem: recoverableCase,
  recommendation: recoverableCase.recommendation,
  approved: true,
});
assert.equal(simulated.casePatch.recoveryStatus, "simulated_recovered", "Known demo recovery case must complete deterministically.");
assert.equal(simulated.casePatch.simulatedRecoveredAmount, recoverableCase.amount, "Simulated recovery amount must equal the case amount.");

const metrics = getBatchMetrics(recoveryCases);
assert.equal(metrics.totalCases, recoveryCases.length, "Metric case count must reconcile.");
assert.ok(metrics.totalAtRiskAmount > 0, "At-risk value must be positive.");

console.log(`Validated ${metrics.totalCases} synthetic cases: ${ready.length} ready, ${approvals.length} approval-required, ${stopped.length} stopped.`);
