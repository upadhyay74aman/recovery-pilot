import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { recoveryCases } from "./src/data/recoveryData.js";
import { RECOVERY_ACTIONS, RECOVERY_DECISIONS, getRecommendation } from "./src/lib/recoveryEngine.js";
import { createRecoveryLedger, verifyWebhookSignature } from "./server/recoveryLedger.mjs";

const PROJECT_ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)));
const PORT = Number.parseInt(process.env.PORT ?? "5173", 10);
const MAX_BODY_BYTES = 16 * 1024;
const MAX_WEBHOOK_BYTES = 256 * 1024;
const CASE_BY_ID = new Map(recoveryCases.map((caseItem) => [caseItem.id, caseItem]));
const createdTestLinksByCase = new Map();
const pendingTestLinksByCase = new Map();
const recoveryLedger = createRecoveryLedger();
const PUBLIC_FILES = new Set(["index.html", "styles.css"]);

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

function loadLocalEnv() {
  const envPath = join(PROJECT_ROOT, ".env");
  if (!existsSync(envPath)) return;
  for (const rawLine of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const equalsIndex = line.indexOf("=");
    if (equalsIndex < 1) continue;
    const key = line.slice(0, equalsIndex).trim();
    const value = line.slice(equalsIndex + 1).trim().replace(/^['"]|['"]$/g, "");
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadLocalEnv();

function razorpayConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    return { configured: false, reason: "Add Razorpay test keys to a local .env file to enable real test Payment Link creation." };
  }
  if (!keyId.startsWith("rzp_test_")) {
    return { configured: false, reason: "RecoveryPilot accepts Razorpay test-mode keys only. Live keys are intentionally rejected." };
  }
  return { configured: true, keyId, keySecret };
}

function webhookConfig() {
  const config = razorpayConfig();
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!config.configured) return { configured: false, reason: config.reason };
  if (!secret) return { configured: false, reason: "Add RAZORPAY_WEBHOOK_SECRET to local .env before receiving signed test webhooks." };
  return { configured: true, secret };
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(payload));
}

function readRawBody(request, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let size = 0;
    request.on("data", (chunk) => {
      const chunkBuffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += chunkBuffer.length;
      if (size > maxBytes) {
        rejectBody(new Error("Request body is too large."));
        request.destroy();
        return;
      }
      chunks.push(chunkBuffer);
    });
    request.on("end", () => resolveBody(Buffer.concat(chunks)));
    request.on("error", rejectBody);
  });
}

async function readJsonBody(request) {
  const body = await readRawBody(request);
  try {
    return body.length ? JSON.parse(body.toString("utf8")) : {};
  } catch {
    throw new Error("Request body must be valid JSON.");
  }
}

function validCaseRequest(payload) {
  if (!payload || Array.isArray(payload) || Object.keys(payload).some((key) => key !== "caseId")) {
    return { valid: false, message: "The server accepts only a RecoveryPilot case ID and derives all payment data itself." };
  }
  const caseId = typeof payload.caseId === "string" ? payload.caseId.trim() : "";
  const caseItem = CASE_BY_ID.get(caseId);
  if (!/^RP-\d{4}$/.test(caseId) || !caseItem) return { valid: false, message: "A valid RecoveryPilot case ID is required." };
  return { valid: true, caseItem };
}

function paymentLinkEligibility(caseItem) {
  const recommendation = getRecommendation(caseItem);
  if (recommendation.decision === RECOVERY_DECISIONS.STOPPED) {
    return { allowed: false, status: 409, code: "policy_stopped", message: "This recovery case is blocked by policy and cannot create a Payment Link." };
  }
  if (recommendation.action !== RECOVERY_ACTIONS.SEND_PAYMENT_LINK) {
    return { allowed: false, status: 409, code: "action_not_test_link_eligible", message: "This policy action is not a Payment Link route. RecoveryPilot retains it as a labelled local simulation." };
  }
  if (recommendation.requiresApproval && !recoveryLedger.getEntry(caseItem.id).approvedAt) {
    return { allowed: false, status: 409, code: "merchant_approval_required", message: "A server-recorded merchant approval is required before a high-value test Payment Link can be created." };
  }
  return { allowed: true, recommendation };
}

const webhookEventId = (request) => {
  const value = request.headers["x-razorpay-event-id"];
  return typeof value === "string" && value.length <= 160 ? value : "";
};

const webhookSignature = (request) => {
  const value = request.headers["x-razorpay-signature"];
  return typeof value === "string" ? value : "";
};

const publicOutcome = (entry) => ({
  caseId: entry.caseId,
  status: entry.status,
  verifiedAmount: entry.verifiedAmountSubunits ? entry.verifiedAmountSubunits / 100 : 0,
  verifiedAt: entry.verifiedAt,
  paymentId: entry.paymentId,
  webhookEventId: entry.webhookEventId,
  paymentLinkId: entry.linkId,
  paymentReferenceId: entry.referenceId,
});

function uniqueReferenceId(caseId) {
  return `RP-${caseId.replace("RP-", "")}-${Date.now().toString(36)}`.slice(0, 40);
}

async function createRazorpayTestPaymentLink(caseItem) {
  const config = razorpayConfig();
  if (!config.configured) return { ok: false, status: 503, code: "test_mode_not_configured", message: config.reason };

  const eligibility = paymentLinkEligibility(caseItem);
  if (!eligibility.allowed) return { ok: false, status: eligibility.status, code: eligibility.code, message: eligibility.message };

  const requestPayload = {
    caseId: caseItem.id,
    customerName: caseItem.customer.label,
    amount: caseItem.amount,
  };

  const priorResult = createdTestLinksByCase.get(requestPayload.caseId);
  if (priorResult) return priorResult;
  const pendingResult = pendingTestLinksByCase.get(requestPayload.caseId);
  if (pendingResult) return pendingResult;

  const creation = requestRazorpayTestPaymentLink(requestPayload, config);
  pendingTestLinksByCase.set(requestPayload.caseId, creation);
  try {
    const result = await creation;
    if (result.ok) {
      createdTestLinksByCase.set(requestPayload.caseId, result);
      recoveryLedger.recordTestLink({
        caseId: requestPayload.caseId,
        linkId: result.id,
        referenceId: result.referenceId,
        expectedAmountSubunits: requestPayload.amount * 100,
      });
    }
    return result;
  } finally {
    pendingTestLinksByCase.delete(requestPayload.caseId);
  }
}

async function requestRazorpayTestPaymentLink(requestPayload, config) {
  const paymentLinkPayload = {
    amount: requestPayload.amount * 100,
    currency: "INR",
    accept_partial: false,
    reference_id: uniqueReferenceId(requestPayload.caseId),
    description: `RecoveryPilot test-mode recovery for ${requestPayload.caseId}`,
    customer: { name: requestPayload.customerName },
    expire_by: Math.floor(Date.now() / 1000) + 72 * 60 * 60,
    notify: { sms: false, email: false },
    reminder_enable: false,
    notes: {
      recovery_pilot_case: requestPayload.caseId,
      integration_mode: "test",
      customer_notification: "disabled",
    },
  };

  try {
    const apiResponse = await fetch("https://api.razorpay.com/v1/payment_links", {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(paymentLinkPayload),
    });
    const responseBody = await apiResponse.json().catch(() => ({}));
    if (!apiResponse.ok) {
      return {
        ok: false,
        status: apiResponse.status,
        code: "razorpay_test_link_rejected",
        message: "Razorpay did not create the test Payment Link. Check your Test Mode dashboard configuration and use a new case action.",
      };
    }
    return {
      ok: true,
      status: 201,
      id: responseBody.id,
      shortUrl: responseBody.short_url,
      referenceId: responseBody.reference_id,
      statusLabel: responseBody.status,
      expiresAt: responseBody.expire_by,
    };
  } catch {
    return {
      ok: false,
      status: 502,
      code: "razorpay_test_link_unavailable",
      message: "RecoveryPilot could not reach Razorpay to create a test Payment Link. No link or customer notification was created.",
    };
  }
}

function safeStaticPath(pathname) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname === "/" ? "/index.html" : pathname);
  } catch {
    return null;
  }
  const requestedPath = normalize(decodedPath).replace(/^[/\\]+/, "");
  const publicPath = requestedPath.replaceAll("\\", "/");
  const isPublicSource = publicPath.startsWith("src/") && !publicPath.split("/").some((part) => part.startsWith("."));
  if (!PUBLIC_FILES.has(publicPath) && !isPublicSource) return null;
  if (!MIME_TYPES[extname(publicPath)]) return null;
  const candidate = resolve(PROJECT_ROOT, requestedPath);
  return candidate === PROJECT_ROOT || candidate.startsWith(`${PROJECT_ROOT}${sep}`) ? candidate : null;
}

async function serveStatic(pathname, response) {
  const filePath = safeStaticPath(pathname);
  if (!filePath) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }
  try {
    const fileInfo = await stat(filePath);
    if (!fileInfo.isFile()) throw new Error("Not a file");
    const contents = await readFile(filePath);
    response.writeHead(200, {
      "Content-Type": MIME_TYPES[extname(filePath)] ?? "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    });
    response.end(contents);
  } catch {
    response.writeHead(404);
    response.end("Not found");
  }
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
  if (request.method === "GET" && url.pathname === "/api/health") {
    const config = razorpayConfig();
    const webhook = webhookConfig();
    sendJson(response, 200, {
      ok: true,
      mode: config.configured ? "razorpay_test" : "demo",
      configured: config.configured,
      webhookConfigured: webhook.configured,
      message: config.configured
        ? webhook.configured
          ? "Razorpay test-mode Payment Link creation and signed webhook verification are ready. Customer notifications remain disabled."
          : "Razorpay test-mode Payment Link creation is ready. Add the local webhook secret before verified recovery can be recorded."
        : config.reason,
    });
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/recovery/outcomes") {
    const webhook = webhookConfig();
    sendJson(response, 200, {
      ok: true,
      webhookConfigured: webhook.configured,
      restartDisclosure: "Outcome records are held only in this local demo server process and reset if it restarts.",
      outcomes: recoveryLedger.outcomes().map(publicOutcome),
    });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/recovery/approvals") {
    try {
      const body = await readJsonBody(request);
      const validated = validCaseRequest(body);
      if (!validated.valid) {
        sendJson(response, 400, { ok: false, code: "invalid_request", message: validated.message });
        return;
      }
      const recommendation = getRecommendation(validated.caseItem);
      if (recommendation.decision === RECOVERY_DECISIONS.STOPPED) {
        sendJson(response, 409, { ok: false, code: "policy_stopped", message: "A policy-stopped case cannot be approved for a Payment Link." });
        return;
      }
      if (recommendation.action !== RECOVERY_ACTIONS.SEND_PAYMENT_LINK || !recommendation.requiresApproval) {
        sendJson(response, 409, { ok: false, code: "approval_not_applicable", message: "This case does not need a merchant approval for the supported Payment Link route." });
        return;
      }
      const approval = recoveryLedger.approve(validated.caseItem.id);
      sendJson(response, 200, { ok: true, caseId: approval.caseId, approvedAt: approval.approvedAt });
    } catch (error) {
      sendJson(response, 400, { ok: false, code: "invalid_request", message: error.message === "Request body is too large." ? error.message : "Request body must be valid JSON." });
    }
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/razorpay/payment-link") {
    try {
      const body = await readJsonBody(request);
      const validated = validCaseRequest(body);
      if (!validated.valid) {
        sendJson(response, 400, { ok: false, code: "invalid_request", message: validated.message });
        return;
      }
      const result = await createRazorpayTestPaymentLink(validated.caseItem);
      if (!result.ok) {
        sendJson(response, result.status, { ok: false, code: result.code, message: result.message });
        return;
      }
      sendJson(response, 201, {
        ok: true,
        integration: "razorpay_test",
        paymentLink: {
          id: result.id,
          shortUrl: result.shortUrl,
          referenceId: result.referenceId,
          status: result.statusLabel,
          expiresAt: result.expiresAt,
        },
      });
    } catch (error) {
      sendJson(response, 400, { ok: false, code: "invalid_request", message: error.message === "Request body is too large." ? error.message : "Request body must be valid JSON." });
    }
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/razorpay/webhook") {
    const webhook = webhookConfig();
    if (!webhook.configured) {
      sendJson(response, 503, { ok: false, code: "webhook_not_configured", message: "Signed Razorpay test-mode webhook verification is not configured." });
      return;
    }
    try {
      const rawBody = await readRawBody(request, MAX_WEBHOOK_BYTES);
      if (!verifyWebhookSignature(rawBody, webhookSignature(request), webhook.secret)) {
        sendJson(response, 400, { ok: false, code: "invalid_webhook_signature", message: "Webhook signature verification failed." });
        return;
      }
      const eventId = webhookEventId(request);
      if (!eventId) {
        sendJson(response, 400, { ok: false, code: "missing_webhook_event_id", message: "Webhook event ID is required for idempotent processing." });
        return;
      }
      const event = JSON.parse(rawBody.toString("utf8"));
      const applied = recoveryLedger.applyWebhook({ eventId, event });
      sendJson(response, 200, { ok: true, status: applied.kind });
    } catch (error) {
      sendJson(response, 400, { ok: false, code: "invalid_webhook_payload", message: error.message === "Request body is too large." ? error.message : "Webhook payload must be valid JSON." });
    }
    return;
  }

  if (request.method === "GET" || request.method === "HEAD") {
    await serveStatic(url.pathname, response);
    return;
  }

  sendJson(response, 405, { ok: false, code: "method_not_allowed", message: "Method not allowed." });
});

server.listen(PORT, "127.0.0.1", () => {
  const config = razorpayConfig();
  console.log(`RecoveryPilot running at http://127.0.0.1:${PORT} (${config.configured ? "Razorpay test mode ready" : "demo fallback"})`);
});
