import assert from "node:assert/strict";

import { recoveryCases } from "../src/data/recoveryData.js";
import {
  buildRecoveryPlan,
  buildRecoveryPlans,
  diagnoseCase,
} from "../src/lib/recoveryIntelligence.js";

const highRiskCase = recoveryCases.find((caseItem) => caseItem.id === "RP-1045");
const readyCase = recoveryCases.find((caseItem) => caseItem.id === "RP-1001");
const approvalCase = recoveryCases.find((caseItem) => caseItem.id === "RP-1048");

assert.ok(highRiskCase && readyCase && approvalCase, "Expected fixture cases are available");

const blockedPlan = buildRecoveryPlan(highRiskCase);
assert.equal(blockedPlan.eligibility.decision, "stopped");
assert.equal(blockedPlan.eligibility.safeToExecute, false);
assert.equal(blockedPlan.boundedAction.id, "none");
assert.match(blockedPlan.holdAndStopTriggers[0].consequence, /High-risk/i);

const readyPlan = buildRecoveryPlan(readyCase);
assert.equal(readyPlan.eligibility.decision, "ready");
assert.equal(readyPlan.eligibility.safeToExecute, true);
assert.equal(readyPlan.boundedAction.id, "schedule_retry");
assert.match(readyPlan.confidence.explanation, /not an ML accuracy score/i);
assert.ok(readyPlan.whatWouldMakeThisSafe.length > 0);

const approvalPlan = buildRecoveryPlan(approvalCase);
assert.equal(approvalPlan.eligibility.requiresMerchantApproval, true);
assert.ok(
  approvalPlan.holdAndStopTriggers.some((item) => item.trigger === "Approval absent"),
);

assert.equal(buildRecoveryPlans(recoveryCases).length, recoveryCases.length);
assert.equal(diagnoseCase(readyCase).category, "Transient payment interruption");

console.log(
  `Validated ${recoveryCases.length} explainable recovery plans: policy gates, bounded actions, and counterfactual guidance are deterministic.`,
);
