import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

import { createRecoveryLedger, verifyWebhookSignature } from "../server/recoveryLedger.mjs";

const secret = "test-webhook-secret-only-for-local-validation";
const rawPayload = Buffer.from('{"event":"payment_link.paid"}', "utf8");
const signature = createHmac("sha256", secret).update(rawPayload).digest("hex");

assert.equal(verifyWebhookSignature(rawPayload, signature, secret), true, "Raw payload signature must validate.");
assert.equal(verifyWebhookSignature(rawPayload, "00".repeat(32), secret), false, "Wrong signature must fail closed.");
assert.equal(verifyWebhookSignature(Buffer.from('{"event":"payment_link.paid" }'), signature, secret), false, "Parsed or changed bodies must not validate.");

const ledger = createRecoveryLedger();
ledger.approve("RP-1030", "2026-08-21T10:00:00.000Z");
ledger.recordTestLink({
  caseId: "RP-1030",
  linkId: "plink_test_1030",
  referenceId: "RP-1030-test",
  expectedAmountSubunits: 1_599_900,
  timestamp: "2026-08-21T10:01:00.000Z",
});

const paidEvent = {
  event: "payment_link.paid",
  payload: {
    payment_link: { entity: { id: "plink_test_1030", reference_id: "RP-1030-test", amount_paid: 1_599_900, status: "paid" } },
    payment: { entity: { id: "pay_test_1030", amount: 1_599_900, status: "captured" } },
  },
};

const verified = ledger.applyWebhook({ eventId: "evt-1030-paid", event: paidEvent, timestamp: "2026-08-21T10:02:00.000Z" });
assert.equal(verified.kind, "verified", "A matching paid event must verify once.");
assert.equal(verified.entry.verifiedAmountSubunits, 1_599_900);
assert.equal(ledger.applyWebhook({ eventId: "evt-1030-paid", event: paidEvent }).kind, "duplicate", "A repeated event ID must not count twice.");
assert.equal(ledger.applyWebhook({ eventId: "evt-1030-paid-late", event: paidEvent }).kind, "already_verified", "A later duplicate outcome must not count twice.");

ledger.recordTestLink({ caseId: "RP-1055", linkId: "plink_test_1055", referenceId: "RP-1055-test", expectedAmountSubunits: 1_599_900 });
const wrongAmount = ledger.applyWebhook({
  eventId: "evt-1055-wrong-amount",
  event: {
    event: "payment_link.paid",
    payload: {
      payment_link: { entity: { id: "plink_test_1055", reference_id: "RP-1055-test", amount_paid: 1_500_000, status: "paid" } },
      payment: { entity: { id: "pay_test_1055", amount: 1_500_000, status: "captured" } },
    },
  },
});
assert.equal(wrongAmount.kind, "ignored", "A mismatched paid amount must never verify recovery.");
assert.equal(ledger.applyWebhook({ eventId: "evt-non-paid", event: { event: "payment_link.expired" } }).kind, "ignored", "Out-of-order/non-paid events must not verify recovery.");

const outcomes = ledger.outcomes();
assert.equal(outcomes.filter((entry) => entry.status === "verified_recovered").length, 1, "Only the matching signed outcome becomes verified.");
console.log("Validated signed webhook logic: raw-body HMAC, link/amount match, idempotency, and out-of-order safety.");
