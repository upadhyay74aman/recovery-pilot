import { createHmac, timingSafeEqual } from "node:crypto";

const asWholeNumber = (value) => Number.isSafeInteger(value) && value >= 0 ? value : null;

export const verifyWebhookSignature = (rawBody, receivedSignature, secret) => {
  if (!Buffer.isBuffer(rawBody) || typeof receivedSignature !== "string" || typeof secret !== "string" || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  if (!/^[a-f0-9]{64}$/i.test(receivedSignature)) return false;
  const received = Buffer.from(receivedSignature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
};

export function createRecoveryLedger() {
  const entries = new Map();
  const processedEventIds = new Set();

  const getEntry = (caseId) => {
    if (!entries.has(caseId)) {
      entries.set(caseId, {
        caseId,
        status: "not_started",
        approvedAt: null,
        linkId: null,
        referenceId: null,
        expectedAmountSubunits: null,
        verifiedAmountSubunits: null,
        verifiedAt: null,
        paymentId: null,
        webhookEventId: null,
      });
    }
    return entries.get(caseId);
  };

  const approve = (caseId, timestamp = new Date().toISOString()) => {
    const entry = getEntry(caseId);
    entry.status = entry.status === "verified_recovered" ? entry.status : "approved";
    entry.approvedAt = entry.approvedAt ?? timestamp;
    return { ...entry };
  };

  const recordTestLink = ({ caseId, linkId, referenceId, expectedAmountSubunits, timestamp = new Date().toISOString() }) => {
    const entry = getEntry(caseId);
    entry.status = entry.status === "verified_recovered" ? entry.status : "test_link_created";
    entry.linkId = linkId;
    entry.referenceId = referenceId;
    entry.expectedAmountSubunits = expectedAmountSubunits;
    entry.linkCreatedAt = timestamp;
    return { ...entry };
  };

  const findEntryForLink = (linkId, referenceId) =>
    [...entries.values()].find((entry) => entry.linkId === linkId && entry.referenceId === referenceId);

  const applyWebhook = ({ eventId, event, timestamp = new Date().toISOString() }) => {
    if (!eventId) return { kind: "invalid", reason: "Missing Razorpay event ID." };
    if (processedEventIds.has(eventId)) return { kind: "duplicate" };
    processedEventIds.add(eventId);

    if (event?.event !== "payment_link.paid") return { kind: "ignored", reason: "Event does not represent a completed Payment Link." };

    const link = event?.payload?.payment_link?.entity;
    const payment = event?.payload?.payment?.entity;
    const entry = findEntryForLink(link?.id, link?.reference_id);
    if (!entry) return { kind: "ignored", reason: "No in-memory RecoveryPilot test link matches this event." };

    const paidAmount = asWholeNumber(link?.amount_paid);
    const paymentAmount = asWholeNumber(payment?.amount);
    if (
      link?.status !== "paid" ||
      payment?.status !== "captured" ||
      paidAmount !== entry.expectedAmountSubunits ||
      paymentAmount !== entry.expectedAmountSubunits
    ) {
      return { kind: "ignored", reason: "The paid event does not match the expected fully captured test-link amount." };
    }

    if (entry.status === "verified_recovered") return { kind: "already_verified", entry: { ...entry } };

    entry.status = "verified_recovered";
    entry.verifiedAmountSubunits = paidAmount;
    entry.verifiedAt = timestamp;
    entry.paymentId = payment.id ?? null;
    entry.webhookEventId = eventId;
    return { kind: "verified", entry: { ...entry } };
  };

  const outcomes = () =>
    [...entries.values()]
      .filter((entry) => entry.status === "test_link_created" || entry.status === "verified_recovered")
      .map((entry) => ({ ...entry }));

  return { approve, recordTestLink, applyWebhook, outcomes, getEntry };
}
