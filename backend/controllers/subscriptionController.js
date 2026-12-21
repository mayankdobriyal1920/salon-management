const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const { validateSubscribe } = require('../utils/validation');

// Tenant id always comes from the verified JWT, never from the request body.
function salonId(req) {
  return req.user.salon_id;
}

function camelCase(key) {
  return key.replace(/_([a-z])/g, (_, ch) => ch.toUpperCase());
}

// Turn a plan's JSONB feature map into a camelCase boolean map so the
// frontend can gate modules with `plan.features.inventory` etc.
function serializeFeatures(features) {
  return Object.fromEntries(
    Object.entries(features || {}).map(([key, value]) => [
      camelCase(key),
      Boolean(value),
    ])
  );
}

function serializePlan(row) {
  return {
    id: String(row.id),
    code: row.code,
    name: row.name,
    // pg returns NUMERIC as string; the API exposes it as a number.
    price: Number(row.price),
    currency: row.currency.trim(),
    billingCycle: row.billing_cycle,
    durationMonths: row.duration_months,
    features: serializeFeatures(row.features),
  };
}

function serializeSubscription(sub, plan) {
  const expiresAt = new Date(sub.expires_at);
  return {
    id: String(sub.id),
    status: sub.status,
    startsAt: sub.starts_at,
    expiresAt: sub.expires_at,
    daysRemaining: Math.max(
      0,
      Math.ceil((expiresAt.getTime() - Date.now()) / 86_400_000)
    ),
    autoRenew: sub.auto_renew,
    // null for plan changes made before payment capture is wired up.
    amountPaid: sub.amount_paid == null ? null : Number(sub.amount_paid),
    plan: serializePlan(plan),
  };
}

// Stale actives (expiry passed, cron not run yet) are flipped to 'expired'
// before any read/write so `status = 'active'` always means "currently valid".
const LAZY_EXPIRE_SQL = `
  UPDATE subscriptions SET status = 'expired'
   WHERE salon_id = $1 AND status = 'active' AND expires_at <= now()`;

// GET /api/v1/subscriptions/plans — public pricing catalog (no auth needed,
// used by the signup/pricing page before a salon exists).
async function getPlans(_req, res) {
  const { rows } = await query(
    `SELECT id, code, name, price, currency, billing_cycle, duration_months, features
       FROM plans
      WHERE is_active
      ORDER BY sort_order, id`
  );
  res.json({ plans: rows.map(serializePlan) });
}

// POST /api/v1/subscriptions/subscribe — activates the FREE plan only.
// Paid plans must go through /checkout (Paddle) and are provisioned by the
// verified webhook, so no one can self-grant a paid plan with a direct POST.
async function subscribe(req, res) {
  const input = validateSubscribe(req.body);
  const id = salonId(req);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query(LAZY_EXPIRE_SQL, [id]);

    const { rows: planRows } = await client.query(
      `SELECT id, code, name, price, currency, billing_cycle, duration_months, features
         FROM plans
        WHERE is_active AND lower(code) = $1`,
      [input.planCode]
    );
    const plan = planRows[0];
    if (!plan) {
      throw new ApiError(404, 'Plan not found.', { code: 'PLAN_NOT_FOUND' });
    }
    if (plan.code !== 'free') {
      throw new ApiError(403, 'Paid plans must be purchased through Paddle checkout.', {
        code: 'PAID_PLAN_REQUIRES_CHECKOUT',
      });
    }

    // The free plan is a one-month, once-per-salon trial. Any historical row
    // (even expired/cancelled) means it has already been used.
    const { rows: usedRows } = await client.query(
      `SELECT 1
         FROM subscriptions s
         JOIN plans p ON p.id = s.plan_id
        WHERE s.salon_id = $1 AND lower(p.code) = 'free'
        LIMIT 1`,
      [id]
    );
    if (usedRows[0]) {
      throw new ApiError(409, 'The free plan can only be used once.', {
        code: 'FREE_PLAN_ALREADY_USED',
      });
    }

    // Close out the current active term; history is preserved.
    await client.query(
      `UPDATE subscriptions SET status = 'expired'
        WHERE salon_id = $1 AND status = 'active'`,
      [id]
    );

    const { rows } = await client.query(
      `INSERT INTO subscriptions
         (salon_id, plan_id, expires_at, amount_paid)
       VALUES ($1, $2, now() + make_interval(months => $3), $4)
       RETURNING *`,
      [id, plan.id, plan.duration_months, plan.price]
    );
    await client.query('COMMIT');

    res.status(201).json({
      subscription: serializeSubscription(rows[0], plan),
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// GET /api/v1/subscriptions/current — the salon's active plan + feature gates.
// Returns { subscription: null } when the salon has no active subscription.
async function current(req, res) {
  const id = salonId(req);
  await query(LAZY_EXPIRE_SQL, [id]);

  const [subscriptionResult, freeResult] = await Promise.all([
    query(
      `SELECT s.id, s.status, s.starts_at, s.expires_at, s.auto_renew, s.amount_paid,
              p.code, p.name, p.price, p.currency, p.billing_cycle,
              p.duration_months, p.features
         FROM subscriptions s
         JOIN plans p ON p.id = s.plan_id
        WHERE s.salon_id = $1 AND s.status = 'active'
        ORDER BY s.expires_at DESC
        LIMIT 1`,
      [id]
    ),
    // Free is a once-per-salon trial — expose eligibility to the manage UI.
    query(
      `SELECT 1
         FROM subscriptions s
         JOIN plans p ON p.id = s.plan_id
        WHERE s.salon_id = $1 AND lower(p.code) = 'free'
        LIMIT 1`,
      [id]
    ),
  ]);
  const { rows } = subscriptionResult;

  // The joined row carries both subscription and plan columns.
  res.json({
    subscription: rows[0] ? serializeSubscription(rows[0], rows[0]) : null,
    freeUsed: Boolean(freeResult.rows[0]),
  });
}

module.exports = { getPlans, subscribe, current };