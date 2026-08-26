import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const projectRoot = new URL("..", import.meta.url);
const validRequest = { caseId: "RP-1030" };

function startServer({ port, keyId = "", keySecret = "", webhookSecret = "" }) {
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: projectRoot,
    // Empty values deliberately stop a developer's local .env from changing the
    // no-key test. The live-looking probe below is intentionally rejected by the server.
    env: {
      ...process.env,
      PORT: String(port),
      RAZORPAY_KEY_ID: keyId,
      RAZORPAY_KEY_SECRET: keySecret,
      RAZORPAY_WEBHOOK_SECRET: webhookSecret,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  return { child, baseUrl: `http://127.0.0.1:${port}` };
}

async function waitForServer(baseUrl) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch {
      // The process is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
  throw new Error("Local test server did not start.");
}

async function jsonRequest(baseUrl, path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const raw = await response.text();
  return {
    response,
    raw,
    body: raw ? JSON.parse(raw) : null,
  };
}

function paymentLinkRequest(payload) {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  };
}

async function stopServer(child) {
  if (child.exitCode !== null) return;
  child.kill();
  await new Promise((resolve) => child.once("exit", resolve));
}

async function verifyNoKeySafety() {
  const { child, baseUrl } = startServer({ port: 5187 });
  try {
    await waitForServer(baseUrl);

    const health = await jsonRequest(baseUrl, "/api/health");
    assert.equal(health.response.status, 200, "Health must be available without credentials.");
    assert.equal(health.body.configured, false, "No-key server must stay in demo fallback mode.");
    assert.equal(health.body.mode, "demo", "No-key health mode must be demo.");
    assert.equal(health.response.headers.get("cache-control"), "no-store", "Health must not be cached.");
    assert.equal(health.response.headers.get("x-content-type-options"), "nosniff", "Health must use safe JSON headers.");

    const noKeyResults = await Promise.all(
      Array.from({ length: 4 }, () => jsonRequest(baseUrl, "/api/razorpay/payment-link", paymentLinkRequest(validRequest))),
    );
    for (const result of noKeyResults) {
      assert.equal(result.response.status, 503, "No-key server must not create a Payment Link.");
      assert.equal(result.body.code, "test_mode_not_configured", "No-key response must explain the safe fallback.");
      assert.equal(result.body.paymentLink, undefined, "No-key response must not report a created link.");
    }

    const invalidRequests = [
      { label: "unknown case", payload: { caseId: "RP-9999" } },
      { label: "client-injected amount", payload: { ...validRequest, amount: 10_000_001 } },
      { label: "client-injected customer", payload: { ...validRequest, customerName: "not server-owned" } },
      { label: "client-injected approval", payload: { ...validRequest, approved: true } },
    ];
    for (const invalid of invalidRequests) {
      const result = await jsonRequest(baseUrl, "/api/razorpay/payment-link", paymentLinkRequest(invalid.payload));
      assert.equal(result.response.status, 400, `${invalid.label} must be rejected before any provider call.`);
      assert.equal(result.body.code, "invalid_request", `${invalid.label} must return the generic invalid-request code.`);
    }

    const malformedJson = await jsonRequest(baseUrl, "/api/razorpay/payment-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not valid JSON",
    });
    assert.equal(malformedJson.response.status, 400, "Malformed JSON must be rejected.");
    assert.equal(malformedJson.body.code, "invalid_request", "Malformed JSON must not reach Razorpay.");

    const malformedPath = await fetch(`${baseUrl}/%E0%A4%A`);
    assert.equal(malformedPath.status, 403, "Malformed percent-encoding must be blocked without crashing the server.");
    for (const privatePath of ["/.env", "/server.mjs", "/package.json", "/server/recoveryLedger.mjs"]) {
      const privateResponse = await fetch(`${baseUrl}${privatePath}`);
      assert.equal(privateResponse.status, 403, `${privatePath} must never be served as a static asset.`);
    }
    const healthAfterMalformedPath = await jsonRequest(baseUrl, "/api/health");
    assert.equal(healthAfterMalformedPath.response.status, 200, "Server must remain healthy after a malformed static path.");

    const oversizedBody = JSON.stringify({ caseId: "RP-1030", padding: "A".repeat(17_000) });
    let oversizedRejected = false;
    try {
      const response = await fetch(`${baseUrl}/api/razorpay/payment-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: oversizedBody,
      });
      oversizedRejected = response.status === 400;
    } catch {
      // The server may close the connection as soon as the body limit is crossed.
      // Either outcome is a safe rejection; a valid request must never be processed.
      oversizedRejected = true;
    }
    assert.equal(oversizedRejected, true, "Bodies beyond the safety limit must be rejected.");
    const healthAfterOversizedBody = await jsonRequest(baseUrl, "/api/health");
    assert.equal(healthAfterOversizedBody.response.status, 200, "Server must remain healthy after an oversized body.");
  } finally {
    await stopServer(child);
  }
}

async function verifyHealthNeverLeaksRejectedCredentials() {
  const keyIdProbe = "rzp_live_public_probe_never_use";
  const secretProbe = "secret_probe_must_never_appear";
  const { child, baseUrl } = startServer({ port: 5188, keyId: keyIdProbe, keySecret: secretProbe });
  try {
    await waitForServer(baseUrl);
    const health = await jsonRequest(baseUrl, "/api/health");
    assert.equal(health.body.configured, false, "Live-looking credentials must be rejected.");
    assert.equal(health.body.mode, "demo", "Rejected credentials must not enable the provider.");
    assert.equal(health.raw.includes(keyIdProbe), false, "Health must not expose a key ID.");
    assert.equal(health.raw.includes(secretProbe), false, "Health must not expose a key secret.");

    const result = await jsonRequest(baseUrl, "/api/razorpay/payment-link", paymentLinkRequest(validRequest));
    assert.equal(result.response.status, 503, "Rejected live-looking credentials must never create a Payment Link.");
    assert.equal(result.body.code, "test_mode_not_configured", "Rejected credentials must follow the safe fallback route.");
  } finally {
    await stopServer(child);
  }
}

async function verifyConfiguredModePolicyGates() {
  const keyIdProbe = "rzp_test_policy_probe_only";
  const keySecretProbe = "test_secret_probe_must_never_appear";
  const webhookSecretProbe = "webhook_secret_probe_must_never_appear";
  const { child, baseUrl } = startServer({
    port: 5189,
    keyId: keyIdProbe,
    keySecret: keySecretProbe,
    webhookSecret: webhookSecretProbe,
  });
  try {
    await waitForServer(baseUrl);
    const health = await jsonRequest(baseUrl, "/api/health");
    assert.equal(health.body.configured, true, "Test-looking keys should enable the test-only adapter.");
    assert.equal(health.body.webhookConfigured, true, "A configured webhook secret should be reported without exposing it.");
    assert.equal(health.raw.includes(keySecretProbe), false, "Health must never expose the test key secret.");
    assert.equal(health.raw.includes(webhookSecretProbe), false, "Health must never expose the webhook secret.");

    const stopped = await jsonRequest(baseUrl, "/api/razorpay/payment-link", paymentLinkRequest({ caseId: "RP-1045" }));
    assert.equal(stopped.response.status, 409, "A high-risk stopped case must be rejected before any provider call.");
    assert.equal(stopped.body.code, "policy_stopped");

    const unapproved = await jsonRequest(baseUrl, "/api/razorpay/payment-link", paymentLinkRequest(validRequest));
    assert.equal(unapproved.response.status, 409, "The high-value test-link case requires server-recorded approval.");
    assert.equal(unapproved.body.code, "merchant_approval_required");

    const stoppedApproval = await jsonRequest(baseUrl, "/api/recovery/approvals", paymentLinkRequest({ caseId: "RP-1045" }));
    assert.equal(stoppedApproval.response.status, 409, "A stopped case cannot be server-approved.");

    const approval = await jsonRequest(baseUrl, "/api/recovery/approvals", paymentLinkRequest(validRequest));
    assert.equal(approval.response.status, 200, "The supported high-value Payment Link case can record one approval.");

    const invalidWebhook = await jsonRequest(baseUrl, "/api/razorpay/webhook", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-razorpay-event-id": "evt-invalid", "x-razorpay-signature": "00".repeat(32) },
      body: JSON.stringify({ event: "payment_link.paid" }),
    });
    assert.equal(invalidWebhook.response.status, 400, "A bad webhook signature must fail closed.");
    assert.equal(invalidWebhook.body.code, "invalid_webhook_signature");
  } finally {
    await stopServer(child);
  }
}

await verifyNoKeySafety();
await verifyHealthNeverLeaksRejectedCredentials();
await verifyConfiguredModePolicyGates();
console.log("Validated test-mode server safety: no-key fallback, server-owned inputs, static-file isolation, policy gates, signed-webhook rejection, body limits, and credential redaction.");
