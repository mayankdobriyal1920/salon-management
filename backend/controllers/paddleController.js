const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const { validateSubscribe } = require('../utils/validation');
const {
  createTransaction,
  verifyWebhookSignature,
} = require('../utils/paddle');

const LAZY_EXPIRE_SQL = `
  UPDATE subscriptions SET status = 'expired'
   WHERE salon_id = $1 AND status = 'active' AND expires_at <= now()`;

// POST /api/v1/subscriptions/checkout — creates a Paddle transaction for a
// paid plan and returns its id so the client can open the overlay checkout.
// The salon comes from the JWT; the frontend never chooses a price itself.
async function createCheckout(req, res) {
  const input = validateSubscribe(req.body);
  if (input.planCode === 'free') {
    throw new ApiError(400, 'The free plan does not require checkout.', {
      code: 'FREE_PLAN_NO_CHECKOUT',
    });
  }

  const { rows } = await query(
    `SELECT id, code, name, price, currency, billing_cycle, duration_months,
            features, paddle_price_id
       FROM plans
      WHERE is_active AND lower(code) = $1`,
    [input.planCode]
  );
  const plan = rows[0];
  if (!plan) {
    throw new ApiError(404, 'Plan not found.', { code: 'PLAN_NOT_FOUND' });
  }

  const transaction = await createTransaction({
    plan,
    salonId: req.user.salon_id,
  });
  res.json({
    transactionId: transaction.id,
    checkoutUrl: transaction.checkout?.url || null,
  });
}

// Map Paddle subscription statuses to our local ones.
function localStatus(paddleStatus) {
  if (paddleStatus === 'canceled') return 'cancelled';
  // active / trialing / past_due keep access; expired is handled by dates.
  return 'active';
}

// Provision or renew a subscription from a completed transaction. Idempotent:
// a repeated webhook for the same transaction id does nothing.
async function activateFromTransaction(data) {
  const custom = data.custom_data || {};
  const salonId = Number(custom.salon_id);
  const planCode = String(custom.plan_code || '').toLowerCase();
  if (!Number.isInteger(salonId) || !planCode) {
    console.warn('[paddle] transaction.completed without salon/plan custom_data:', data.id);
    return;
  }

  const priceId = data.items?.[0]?.price?.id || data.items?.[0]?.price_id || null;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: planRows } = await client.query(
      'SELECT * FROM plans WHERE is_active AND lower(code) = $1',
      [planCode]
    );
    const plan = planRows[0];
    // Never grant access for an unexpected price sent under a known plan code.
    if (
      !plan ||
      (plan.paddle_price_id && priceId && plan.paddle_price_id !== priceId)
    ) {
      console.warn('[paddle] plan/price mismatch for transaction:', data.id);
      await client.query('ROLLBACK');
      return;
    }

    const existing = await client.query(
      'SELECT id FROM subscriptions WHERE paddle_transaction_id = $1',
      [data.id]
    );
    if (existing.rows[0]) {
      await client.query('COMMIT');
      return;
    }

    // Paddle INR amounts are in paise; convert to rupees for amount_paid.
    const totalMinor = data.details?.totals?.total;
    const amountPaid =
      totalMinor != null ? Number(totalMinor) / 100 : Number(plan.price);
    const paddleSubId = data.subscription_id || null;

    await client.query(LAZY_EXPIRE_SQL, [salonId]);

    // Renewals extend the existing Paddle-linked row instead of creating a
    // second one; new purchases close out any old active term (history kept).
    const linked = paddleSubId
      ? await client.query(
          'SELECT id FROM subscriptions WHERE paddle_subscription_id = $1',
          [paddleSubId]
        )
      : { rows: [] };

    if (linked.rows[0]) {
      await client.query(
        `UPDATE subscriptions
            SET status = 'active', starts_at = now(),
                expires_at = now() + make_interval(months => $2),
                auto_renew = true, amount_paid = $3,
                payment_status = 'paid', paddle_transaction_id = $4
          WHERE id = $1`,
        [linked.rows[0].id, plan.duration_months, amountPaid, data.id]
      );
    } else {
      await client.query(
        `UPDATE subscriptions SET status = 'expired'
          WHERE salon_id = $1 AND status = 'active'`,
        [salonId]
      );
      await client.query(
        `INSERT INTO subscriptions
           (salon_id, plan_id, status, starts_at, expires_at, auto_renew,
            amount_paid, payment_reference, payment_status,
            paddle_transaction_id, paddle_subscription_id, paddle_price_id)
         VALUES ($1, $2, 'active', now(), now() + make_interval(months => $3),
                 true, $4, $5, 'paid', $6, $7, $8)`,
        [
          salonId,
          plan.id,
          plan.duration_months,
          amountPaid,
          data.id,
          data.id,
          paddleSubId,
          priceId,
        ]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Keep local expiry / auto-renew aligned with Paddle's subscription state.
async function syncSubscription(data) {
  const paddleSubId = data.id;
  if (!paddleSubId) return;

  const { rows } = await query(
    'SELECT id FROM subscriptions WHERE paddle_subscription_id = $1',
    [paddleSubId]
  );
  // Initial subscription.created can arrive before transaction.completed;
  // provisioning happens there, so nothing to update yet.
  if (!rows[0]) return;

  const status = data.status || '';
  await query(
    `UPDATE subscriptions
        SET status = $2,
            auto_renew = $3,
            expires_at = COALESCE($4, expires_at),
            payment_status = $5
      WHERE paddle_subscription_id = $1`,
    [
      paddleSubId,
      localStatus(status),
      !data.cancel_at_period_end,
      data.current_billing_period?.ends_at || null,
      status === 'past_due'
        ? 'past_due'
        : status === 'canceled'
          ? 'cancelled'
          : 'paid',
    ]
  );
}

async function handleEvent(event) {
  switch (event.event_type) {
    case 'transaction.completed':
      await activateFromTransaction(event.data || {});
      break;
    case 'subscription.updated':
    case 'subscription.canceled':
      await syncSubscription(event.data || {});
      break;
    default:
      break; // Logged in the events table; no action needed.
  }
}

// POST /api/v1/subscriptions/webhook/paddle — public, signature-verified.
// app.js captures the raw body so the HMAC can be checked exactly as sent.
async function webhook(req, res) {
  const raw = req.rawBody;
  if (!Buffer.isBuffer(raw)) {
    return res.status(500).json({ error: 'Server misconfigured' });
  }
  const signature = req.get('paddle-signature') || '';
  if (!verifyWebhookSignature(raw, signature)) {
    return res.status(401).json({ error: 'Invalid signature' });
  }

  let event;
  try {
    event = JSON.parse(raw.toString('utf8'));
  } catch {
    return res.status(400).json({ error: 'Invalid JSON' });
  }
  const eventId = event.event_id;
  if (!eventId) return res.status(400).json({ error: 'Missing event id' });

  // Retry-safe: processed events are skipped; half-processed ones are re-run.
  const { rows: existing } = await query(
    'SELECT processed_at FROM paddle_webhook_events WHERE event_id = $1',
    [eventId]
  );
  if (existing[0]?.processed_at) {
    return res.json({ received: true, duplicate: true });
  }
  if (!existing[0]) {
    await query(
      'INSERT INTO paddle_webhook_events (event_id, event_type) VALUES ($1, $2)',
      [eventId, event.event_type || 'unknown']
    );
  }

  await handleEvent(event);
  await query(
    'UPDATE paddle_webhook_events SET processed_at = now() WHERE event_id = $1',
    [eventId]
  );
  res.json({ received: true });
}

module.exports = { createCheckout, webhook };
