/**
 * RecoveryPilot demo fixture data.
 *
 * Every record in this file is synthetic. It is deliberately shaped like a
 * merchant operations export, but it does not contain real customer data or
 * represent funds collected through Razorpay.
 */

const makeCase = (
  id,
  type,
  amount,
  reason,
  riskLevel,
  retryCount,
  contactAttempts,
  confidence,
  occurredAt,
  customerLabel,
  segment,
  note,
  riskSignals = [],
  daysOverdue = 0,
  simulatedResult = "recover",
) => ({
  id,
  type,
  amount,
  currency: "INR",
  customer: {
    label: customerLabel,
    segment,
  },
  paymentMethod: type === "overdue_invoice" ? "Bank transfer" : "UPI",
  occurredAt,
  daysOverdue,
  failureReason: reason,
  riskLevel,
  riskSignals,
  retryCount,
  contactAttempts,
  confidence,
  signalSummary: note,
  recoveryStatus: "pending_review",
  simulation: {
    isSynthetic: true,
    // This is only the deterministic response the demo will produce if a
    // permitted action is run. It is never an actual collection result.
    expectedResult: simulatedResult,
  },
});

// 60 realistic-but-fictional merchant events. They cover normal recovery
// candidates alongside the stop conditions the product must show in its demo.
export const recoveryCases = [
  makeCase("RP-1001", "failed_payment", 2499, "upi_timeout", "low", 0, 0, 0.94, "2026-08-21T09:14:00+05:30", "Customer A-104", "Returning", "Prior UPI payment succeeded; issuer timeout was transient."),
  makeCase("RP-1002", "checkout_abandoned", 1299, "checkout_abandoned", "low", 0, 0, 0.91, "2026-08-21T09:06:00+05:30", "Customer B-228", "New", "Reached payment step and exited after address confirmation."),
  makeCase("RP-1003", "failed_payment", 6999, "issuer_unavailable", "low", 1, 0, 0.88, "2026-08-21T08:55:00+05:30", "Customer C-117", "Returning", "Issuer was unavailable during a short, known outage window."),
  makeCase("RP-1004", "overdue_invoice", 18400, "invoice_overdue", "medium", 0, 1, 0.82, "2026-08-05T15:20:00+05:30", "Northline Studio", "B2B", "Invoice is 16 days overdue; contact acknowledged receipt.", [], 16, "pending"),
  makeCase("RP-1005", "failed_payment", 799, "bank_declined_insufficient_funds", "low", 0, 0, 0.86, "2026-08-21T08:36:00+05:30", "Customer D-401", "Returning", "Customer has successful historical payments and no risk signal."),
  makeCase("RP-1006", "checkout_abandoned", 4599, "checkout_abandoned", "medium", 0, 0, 0.73, "2026-08-21T08:22:00+05:30", "Customer E-310", "New", "High cart intent, but device signals are incomplete.", ["incomplete_device_signal"], 0, "pending"),
  makeCase("RP-1007", "failed_payment", 999, "upi_timeout", "low", 0, 0, 0.92, "2026-08-21T08:10:00+05:30", "Customer F-509", "Returning", "Timeout happened before the payer app returned a result."),
  makeCase("RP-1008", "overdue_invoice", 12500, "invoice_overdue", "medium", 0, 0, 0.79, "2026-08-13T11:42:00+05:30", "Kite & Co.", "B2B", "Invoice is 8 days overdue with a valid purchase order.", [], 8, "recover"),
  makeCase("RP-1009", "failed_payment", 3499, "bank_declined_do_not_honor", "medium", 0, 0, 0.77, "2026-08-21T07:58:00+05:30", "Customer G-032", "New", "Issuer decline has no temporary-failure indicator.", ["issuer_decline"], 0, "no_response"),
  makeCase("RP-1010", "checkout_abandoned", 2199, "network_drop", "low", 0, 0, 0.9, "2026-08-21T07:44:00+05:30", "Customer H-184", "Returning", "Network dropped directly after payment selection."),
  makeCase("RP-1011", "failed_payment", 8999, "issuer_unavailable", "low", 0, 0, 0.93, "2026-08-21T07:27:00+05:30", "Customer I-615", "VIP", "Known customer hit an issuer-unavailable response."),
  makeCase("RP-1012", "overdue_invoice", 5400, "invoice_overdue", "low", 0, 1, 0.87, "2026-08-10T16:32:00+05:30", "The Paper Finch", "B2B", "Invoice is 11 days overdue; one reminder has been sent.", [], 11, "recover"),
  makeCase("RP-1013", "failed_payment", 399, "upi_timeout", "low", 0, 0, 0.95, "2026-08-21T07:01:00+05:30", "Customer J-754", "New", "Low-value cart; a recovery contact would cost more than the likely value."),
  makeCase("RP-1014", "checkout_abandoned", 6799, "checkout_abandoned", "low", 0, 0, 0.89, "2026-08-21T06:50:00+05:30", "Customer K-906", "Returning", "Cart contains an in-stock bundle; checkout completed up to payment choice."),
  makeCase("RP-1015", "failed_payment", 1599, "upi_pending", "low", 0, 0, 0.9, "2026-08-21T06:31:00+05:30", "Customer L-261", "Returning", "Payer app reported pending but no final capture was recorded."),
  makeCase("RP-1016", "overdue_invoice", 32000, "invoice_overdue", "medium", 0, 2, 0.71, "2026-07-29T12:00:00+05:30", "Cedar Labs", "B2B", "Invoice is 23 days overdue with two contacts and an unclear promised date.", ["unconfirmed_promise_to_pay"], 23, "pending"),
  makeCase("RP-1017", "failed_payment", 2799, "bank_declined_insufficient_funds", "low", 1, 0, 0.84, "2026-08-21T06:03:00+05:30", "Customer M-140", "Returning", "First retry was not attempted; recent successful purchase history."),
  makeCase("RP-1018", "checkout_abandoned", 1499, "checkout_abandoned", "low", 0, 0, 0.88, "2026-08-21T05:48:00+05:30", "Customer N-337", "New", "Added discount code and reached payment screen."),
  makeCase("RP-1019", "failed_payment", 10999, "upi_timeout", "low", 0, 0, 0.91, "2026-08-21T05:33:00+05:30", "Customer O-475", "VIP", "High-value repeat purchase; temporary payment timeout."),
  makeCase("RP-1020", "overdue_invoice", 7400, "invoice_overdue", "medium", 0, 0, 0.75, "2026-08-01T10:21:00+05:30", "Mango Tree Media", "B2B", "Invoice is 20 days overdue but the billing contact recently changed.", ["new_billing_contact"], 20, "pending"),
  makeCase("RP-1021", "failed_payment", 1299, "issuer_unavailable", "low", 2, 0, 0.9, "2026-08-21T05:14:00+05:30", "Customer P-611", "Returning", "The permitted retry cap has already been reached."),
  makeCase("RP-1022", "checkout_abandoned", 5299, "checkout_abandoned", "high", 0, 0, 0.68, "2026-08-21T05:03:00+05:30", "Customer Q-084", "New", "Checkout came from a device with an account-takeover signal.", ["account_takeover_signal"], 0, "no_response"),
  makeCase("RP-1023", "failed_payment", 1999, "network_drop", "low", 0, 0, 0.93, "2026-08-21T04:49:00+05:30", "Customer R-873", "Returning", "Connection closed during bank hand-off."),
  makeCase("RP-1024", "overdue_invoice", 9800, "invoice_overdue", "medium", 0, 1, 0.85, "2026-08-09T09:40:00+05:30", "Harbor Works", "B2B", "Invoice is 12 days overdue and a valid finance contact is on file.", [], 12, "recover"),
  makeCase("RP-1025", "failed_payment", 4599, "upi_pending", "low", 0, 0, 0.87, "2026-08-21T04:17:00+05:30", "Customer S-293", "New", "Payment request expired while the payer app was pending."),
  makeCase("RP-1026", "checkout_abandoned", 899, "checkout_abandoned", "low", 0, 0, 0.9, "2026-08-21T03:58:00+05:30", "Customer T-163", "New", "Single item in cart; checked shipping and abandoned at payment."),
  makeCase("RP-1027", "failed_payment", 12499, "bank_declined_do_not_honor", "medium", 0, 0, 0.72, "2026-08-21T03:41:00+05:30", "Customer U-722", "VIP", "High-value issuer decline requires merchant review before contact.", ["issuer_decline"], 0, "pending"),
  makeCase("RP-1028", "overdue_invoice", 24800, "invoice_overdue", "low", 0, 0, 0.9, "2026-08-18T13:16:00+05:30", "Blue Compass", "B2B", "Invoice is 3 days overdue with a contract-backed payment schedule.", [], 3, "recover"),
  makeCase("RP-1029", "failed_payment", 1199, "upi_timeout", "low", 0, 0, 0.96, "2026-08-21T03:19:00+05:30", "Customer V-497", "Returning", "Timeout followed a successful order placement confirmation."),
  makeCase("RP-1030", "checkout_abandoned", 15999, "checkout_abandoned", "medium", 0, 0, 0.83, "2026-08-21T03:00:00+05:30", "Customer W-053", "VIP", "High-value cart with a saved address and no fraud indicators.", [], 0, "recover"),
  makeCase("RP-1031", "failed_payment", 699, "bank_declined_insufficient_funds", "low", 0, 0, 0.85, "2026-08-21T02:46:00+05:30", "Customer X-818", "New", "First payment attempt declined for insufficient funds."),
  makeCase("RP-1032", "overdue_invoice", 4600, "invoice_overdue", "medium", 0, 3, 0.81, "2026-07-31T17:54:00+05:30", "Fern & Foundry", "B2B", "Invoice has already received the maximum permitted number of contacts.", [], 21, "no_response"),
  makeCase("RP-1033", "failed_payment", 3999, "issuer_unavailable", "low", 0, 0, 0.92, "2026-08-21T02:30:00+05:30", "Customer Y-364", "Returning", "A short issuer outage affected the payment attempt."),
  makeCase("RP-1034", "checkout_abandoned", 3099, "checkout_abandoned", "low", 0, 0, 0.86, "2026-08-21T02:09:00+05:30", "Customer Z-590", "Returning", "Customer returned twice to the cart before exiting at UPI selection."),
  makeCase("RP-1035", "failed_payment", 17500, "upi_timeout", "low", 0, 0, 0.95, "2026-08-21T01:51:00+05:30", "Customer AA-111", "VIP", "Temporary timeout on a large repeat-purchase order."),
  makeCase("RP-1036", "overdue_invoice", 6800, "invoice_overdue", "high", 0, 0, 0.8, "2026-08-04T14:28:00+05:30", "Juniper Services", "B2B", "A payment dispute was opened against this invoice.", ["chargeback_open"], 17, "no_response"),
  makeCase("RP-1037", "failed_payment", 2299, "network_drop", "low", 0, 0, 0.89, "2026-08-21T01:35:00+05:30", "Customer AB-892", "New", "Mobile network drop after the checkout nonce was created."),
  makeCase("RP-1038", "checkout_abandoned", 499, "checkout_abandoned", "low", 0, 0, 0.93, "2026-08-21T01:14:00+05:30", "Customer AC-284", "New", "Cart value is below the configured recovery-contact threshold."),
  makeCase("RP-1039", "failed_payment", 7499, "bank_declined_insufficient_funds", "low", 0, 0, 0.82, "2026-08-21T00:58:00+05:30", "Customer AD-665", "Returning", "High intent customer; an alternate payment link is more appropriate than an immediate retry."),
  makeCase("RP-1040", "overdue_invoice", 14600, "invoice_overdue", "medium", 0, 0, 0.88, "2026-08-16T12:04:00+05:30", "Orbit Stationery", "B2B", "Invoice is 5 days overdue and the PO amount matches.", [], 5, "recover"),
  makeCase("RP-1041", "failed_payment", 1899, "upi_timeout", "low", 0, 0, 0.94, "2026-08-21T00:43:00+05:30", "Customer AE-913", "Returning", "Transient timeout with an established purchase history."),
  makeCase("RP-1042", "checkout_abandoned", 4200, "checkout_abandoned", "medium", 0, 0, 0.74, "2026-08-21T00:28:00+05:30", "Customer AF-209", "New", "Cart was abandoned after a shipping-address mismatch.", ["address_mismatch"], 0, "pending"),
  makeCase("RP-1043", "failed_payment", 2599, "issuer_unavailable", "low", 1, 0, 0.9, "2026-08-21T00:10:00+05:30", "Customer AG-476", "Returning", "One previous retry is logged; issuer is currently available."),
  makeCase("RP-1044", "overdue_invoice", 8300, "invoice_overdue", "medium", 0, 1, 0.77, "2026-08-07T09:15:00+05:30", "Willow Retail", "B2B", "Invoice is 14 days overdue; finance team asked for a renewed payment link.", [], 14, "recover"),
  makeCase("RP-1045", "failed_payment", 9999, "suspected_fraud", "high", 0, 0, 0.97, "2026-08-20T23:52:00+05:30", "Customer AH-301", "New", "Velocity and instrument signals indicate suspected fraud.", ["suspected_fraud", "velocity_spike"], 0, "no_response"),
  makeCase("RP-1046", "checkout_abandoned", 2699, "network_drop", "low", 0, 0, 0.88, "2026-08-20T23:33:00+05:30", "Customer AI-682", "Returning", "Session ended during the bank redirect; items remain in stock."),
  makeCase("RP-1047", "failed_payment", 1399, "upi_pending", "low", 0, 0, 0.91, "2026-08-20T23:19:00+05:30", "Customer AJ-547", "New", "UPI collect request expired before customer response."),
  makeCase("RP-1048", "overdue_invoice", 20500, "invoice_overdue", "medium", 0, 0, 0.86, "2026-08-12T10:38:00+05:30", "Tamarind Foods", "B2B", "Invoice is 9 days overdue with no dispute and a named accounts-payable owner.", [], 9, "recover"),
  makeCase("RP-1049", "failed_payment", 599, "bank_declined_do_not_honor", "medium", 0, 0, 0.69, "2026-08-20T22:56:00+05:30", "Customer AK-035", "New", "Low confidence issuer decline; do not trigger a contact without review.", ["issuer_decline"], 0, "no_response"),
  makeCase("RP-1050", "checkout_abandoned", 5899, "checkout_abandoned", "low", 0, 0, 0.92, "2026-08-20T22:41:00+05:30", "Customer AL-798", "Returning", "Customer reached the final payment page with a saved delivery address."),
  makeCase("RP-1051", "failed_payment", 3799, "issuer_unavailable", "low", 0, 0, 0.9, "2026-08-20T22:17:00+05:30", "Customer AM-426", "Returning", "Issuer outage response; no retry or contact has occurred yet."),
  makeCase("RP-1052", "overdue_invoice", 5100, "invoice_overdue", "medium", 0, 0, 0.72, "2026-07-25T11:31:00+05:30", "Saffron Digital", "B2B", "Invoice is 27 days overdue and the original contact left the company.", ["new_billing_contact"], 27, "pending"),
  makeCase("RP-1053", "failed_payment", 2499, "blocked_instrument", "high", 0, 0, 0.95, "2026-08-20T21:58:00+05:30", "Customer AN-157", "New", "The selected instrument is blocked; do not retry or solicit payment.", ["blocked_instrument"], 0, "no_response"),
  makeCase("RP-1054", "checkout_abandoned", 3349, "checkout_abandoned", "low", 0, 0, 0.87, "2026-08-20T21:44:00+05:30", "Customer AO-640", "New", "Customer spent six minutes comparing delivery options before leaving."),
  makeCase("RP-1055", "failed_payment", 15999, "upi_pending", "low", 0, 0, 0.89, "2026-08-20T21:26:00+05:30", "Customer AP-012", "VIP", "Large UPI request was left pending during an issuer latency spike."),
  makeCase("RP-1056", "overdue_invoice", 11700, "invoice_overdue", "medium", 0, 0, 0.84, "2026-08-15T15:49:00+05:30", "Plum & Pixel", "B2B", "Invoice is 6 days overdue; recurring customer paid the previous invoice on day seven.", [], 6, "recover"),
  makeCase("RP-1057", "failed_payment", 899, "network_drop", "low", 0, 0, 0.9, "2026-08-20T21:04:00+05:30", "Customer AQ-381", "Returning", "Checkout network session ended before a bank response."),
  makeCase("RP-1058", "checkout_abandoned", 7900, "checkout_abandoned", "medium", 0, 0, 0.78, "2026-08-20T20:45:00+05:30", "Customer AR-904", "New", "Cart was abandoned after delivery ETA changed; no abuse signal.", [], 0, "pending"),
  makeCase("RP-1059", "failed_payment", 2800, "upi_timeout", "low", 0, 0, 0.93, "2026-08-20T20:29:00+05:30", "Customer AS-215", "Returning", "Temporary timeout detected after bank app hand-off."),
  makeCase("RP-1060", "overdue_invoice", 9100, "invoice_overdue", "medium", 0, 0, 0.8, "2026-08-02T16:07:00+05:30", "Quill Commerce", "B2B", "Invoice is 19 days overdue; merchant needs to approve escalation to an account manager.", [], 19, "pending"),
];

export const recoveryDemoMeta = {
  batchName: "August recovery queue",
  generatedAt: "2026-08-21T09:30:00+05:30",
  recordCount: recoveryCases.length,
  dataDisclosure:
    "This batch is synthetic. Any outcome shown by RecoveryPilot is a simulated demo result, not a real payment collection or Razorpay settlement.",
};
