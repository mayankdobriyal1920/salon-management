const { createHmac, timingSafeEqual } = require('crypto');
const config = require('../config');
const ApiError = require('./ApiError');

const API_BASE = 'https://api.paddle.com';
const SIGNATURE_TOLERANCE_MS = 5_000;

/** Create an automatically-collected Paddle transaction for a paid plan.
 *  The returned transaction id is opened in the overlay checkout on the client.
 *  `custom_data` ties the payment back to the salon and plan in the webhook. */
async function createTransaction({ plan, salonId }) {
  const apiKey = config.paddle.apiKey;
  if (!apiKey) {
    throw new ApiError(503, 'Payments are not configured yet.', {
      code: 'PAYMENTS_NOT_CONFIGURED',
    });
  }
  if (!plan.paddle_price_id) {
    throw new ApiError(503, `No Paddle price is configured for the ${plan.code} plan.`, {
      code: 'PLAN_PRICE_NOT_CONFIGURED',
    });
  }

  const response = await fetch(`${API_BASE}/transactions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      items: [{ price_id: plan.paddle_price_id, quantity: 1 }],
      collection_mode: 'automatic',
      custom_data: {
        salon_id: String(salonId),
        plan_code: plan.code,
      },
    }),
    signal: AbortSignal.timeout(15_000),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const detail =
      payload?.error?.detail ||
      (payload?.error?.errors || [])
        .map((e) => e.detail)
        .join('; ') ||
      `Paddle returned ${response.status}`;
    throw new ApiError(502, `Unable to start checkout: ${detail}`, {
      code: 'PADDLE_CHECKOUT_FAILED',
    });
  }
  return payload.data;
}

/** Verify the Paddle-Signature header against the raw request body.
 *  Supports multiple h1 signatures (secret rotation) and uses a 5s tolerance
 *  against replay attacks, matching Paddle's own SDKs. */
function verifyWebhookSignature(rawBody, signatureHeader) {
  const secret = config.paddle.webhookSecret;
  if (!secret || !signatureHeader) return false;

  const parts = signatureHeader
    .split(';')
    .map((part) => part.trim().split('='));
  const timestamp = parts.find(([key]) => key === 'ts')?.[1];
  const signatures = parts
    .filter(([key]) => key === 'h1')
    .map(([, value]) => value)
    .filter(Boolean);
  if (!timestamp || signatures.length === 0) return false;

  const ageMs = Math.abs(Date.now() - Number(timestamp) * 1000);
  if (!Number.isFinite(ageMs) || ageMs > SIGNATURE_TOLERANCE_MS) return false;

  const expected = createHmac('sha256', secret)
    .update(`${timestamp}:${rawBody.toString('utf8')}`, 'utf8')
    .digest();

  return signatures.some((signature) => {
    const received = Buffer.from(signature, 'hex');
    return (
      received.length === expected.length &&
      timingSafeEqual(received, expected)
    );
  });
}

module.exports = { createTransaction, verifyWebhookSignature };
