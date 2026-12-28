const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validatePlan,
  validateRules,
  validateEarnings,
  validateTargets,
  validatePool,
  validateReversal,
} = require('../utils/commissionValidation');
const { fail } = require('../utils/servicesValidation');

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);
const periodNow = () => new Date().toISOString().slice(0, 7);

async function serializeState(id) {
  const [plans, rules, earnings, targets, payouts, activity] = await Promise.all([
    query(
      `SELECT id, name, hint, icon, is_active
         FROM commission_plans WHERE salon_id = $1 ORDER BY id`,
      [id],
    ),
    query(
      `SELECT id, plan_id, is_active, type, apply_to, rate, tiered, tiers
         FROM commission_rules WHERE salon_id = $1 ORDER BY plan_id`,
      [id],
    ),
    query(
      `SELECT staff_id, period, services, products, packages, commission, incentive
         FROM commission_earnings WHERE salon_id = $1 ORDER BY period DESC, staff_id`,
      [id],
    ),
    query(
      `SELECT period, target, achieved FROM commission_targets WHERE salon_id = $1`,
      [id],
    ),
    query(
      `SELECT id, to_char(day, 'YYYY-MM-DD') AS day, label, amount
         FROM commission_payouts WHERE salon_id = $1 ORDER BY day DESC, id DESC LIMIT 20`,
      [id],
    ),
    query(
      `SELECT id, message, to_char(created_at, 'YYYY-MM-DD"T"HH24:MI') AS created_at
         FROM commission_activity WHERE salon_id = $1 ORDER BY id DESC LIMIT 10`,
      [id],
    ),
  ]);

  return {
    plans: plans.rows.map((row) => ({
      id: String(row.id), name: row.name, hint: row.hint, icon: row.icon,
      active: Boolean(row.is_active),
    })),
    rules: rules.rows.map((row) => ({
      id: String(row.id), planId: String(row.plan_id),
      active: Boolean(row.is_active), type: row.type, applyTo: row.apply_to,
      rate: num(row.rate), tiered: Boolean(row.tiered), tiers: row.tiers ?? [],
    })),
    earnings: earnings.rows.map((row) => ({
      staffId: String(row.staff_id), period: row.period,
      services: num(row.services), products: num(row.products),
      packages: num(row.packages), commission: num(row.commission),
      incentive: num(row.incentive),
    })),
    targets: targets.rows[0] ? {
      period: targets.rows[0].period,
      target: num(targets.rows[0].target),
      achieved: num(targets.rows[0].achieved),
    } : { period: periodNow(), target: 0, achieved: 0 },
    payouts: payouts.rows.map((row) => ({
      id: String(row.id), day: row.day, label: row.label, amount: num(row.amount),
    })),
    activity: activity.rows.map((row) => ({
      id: String(row.id), message: row.message, createdAt: row.created_at,
    })),
  };
}

async function logActivity(id, message) {
  await query('INSERT INTO commission_activity (salon_id, message) VALUES ($1, $2)', [id, message]);
}

/** GET /api/v1/commission — full commission dashboard state. */
async function get(req, res) {
  res.json(await serializeState(salonId(req)));
}

/** POST /api/v1/commission/plans — create a plan with default rules. */
async function createPlan(req, res) {
  const input = validatePlan(req.body);
  const id = salonId(req);
  const client = await pool.connect();
  let planId;
  try {
    await client.query('BEGIN');
    const created = await client.query(
      `INSERT INTO commission_plans (salon_id, name, hint, icon, is_active)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [id, input.name, input.hint, input.icon, input.active],
    );
    planId = created.rows[0].id;
    await client.query(
      `INSERT INTO commission_rules (salon_id, plan_id, is_active, rate, tiers)
       VALUES ($1, $2, $3, 10, $4)`,
      [id, planId, input.active, JSON.stringify([])],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      throw new ApiError(409, 'A plan with this name already exists.', {
        code: 'PLAN_NAME_IN_USE',
        fieldErrors: { name: 'A plan with this name already exists.' },
      });
    }
    throw err;
  } finally {
    client.release();
  }
  await logActivity(id, `Commission plan "${input.name}" created.`);
  res.status(201).json({ planId: String(planId), state: await serializeState(id) });
}

/** PATCH /api/v1/commission/plans/:id — rename / toggle active. */
async function updatePlan(req, res) {
  const planId = Number(req.params.id);
  if (!Number.isInteger(planId) || planId <= 0) {
    throw new ApiError(400, 'Invalid plan id.', { code: 'INVALID_PLAN_ID' });
  }
  const input = validatePlan(req.body);
  const id = salonId(req);
  const { rows } = await query(
    `UPDATE commission_plans
        SET name = $3, hint = $4, icon = $5, is_active = $6
      WHERE id = $1 AND salon_id = $2 RETURNING id`,
    [planId, id, input.name, input.hint, input.icon, input.active],
  );
  if (!rows[0]) throw new ApiError(404, 'Plan not found.', { code: 'PLAN_NOT_FOUND' });
  await query('UPDATE commission_rules SET is_active = $2 WHERE salon_id = $1 AND plan_id = $3', [id, input.active, planId]);
  res.json({ state: await serializeState(id) });
}

/** DELETE /api/v1/commission/plans/:id — remove a plan (rules cascade).
 *  Earnings/targets are kept: they are period records, not plan-owned. */
async function deletePlan(req, res) {
  const planId = Number(req.params.id);
  if (!Number.isInteger(planId) || planId <= 0) {
    throw new ApiError(400, 'Invalid plan id.', { code: 'INVALID_PLAN_ID' });
  }
  const id = salonId(req);
  const { rows } = await query(
    'SELECT name FROM commission_plans WHERE id = $1 AND salon_id = $2',
    [planId, id],
  );
  if (!rows[0]) throw new ApiError(404, 'Plan not found.', { code: 'PLAN_NOT_FOUND' });

  await query('DELETE FROM commission_plans WHERE id = $1 AND salon_id = $2', [planId, id]);
  await logActivity(id, `Commission plan "${rows[0].name}" deleted.`);
  res.json({ state: await serializeState(id) });
}

/** POST /api/v1/commission/pools — set the commission pool for a period.
 *
 * The pool caps the total commission payable in a period, so stylists
 * together can never receive more than the pool. */
async function createPool(req, res) {
  const input = validatePool(req.body);
  const id = salonId(req);

  const { rows } = await query(
    `INSERT INTO commission_pools (salon_id, period, total_amount)
     VALUES ($1, $2, $3)
     ON CONFLICT (salon_id, period) DO UPDATE SET
       total_amount = EXCLUDED.total_amount,
       status = CASE WHEN commission_pools.status = 'closed'
                     THEN commission_pools.status ELSE 'open' END,
       updated_at = now()
     RETURNING id`,
    [id, input.period, input.total_amount],
  );
  await logActivity(id, `Commission pool set to ${input.total_amount} for ${input.period}.`);
  res.status(201).json({ poolId: String(rows[0].id), state: await serializeState(id) });
}

/** PATCH /api/v1/commission/rules/:planId — partial rule update. */
async function updateRules(req, res) {
  const planId = Number(req.params.planId);
  if (!Number.isInteger(planId) || planId <= 0) {
    throw new ApiError(400, 'Invalid plan id.', { code: 'INVALID_PLAN_ID' });
  }
  const patch = validateRules(req.body);
  const id = salonId(req);

  const columns = {
    active: 'is_active', type: 'type', applyTo: 'apply_to',
    rate: 'rate', tiered: 'tiered', tiers: 'tiers',
  };
  const sets = [];
  const values = [];
  for (const [key, column] of Object.entries(columns)) {
    if (!(key in patch)) continue;
    values.push(key === 'tiers' ? JSON.stringify(patch[key]) : patch[key]);
    sets.push(`${column} = $${values.length}`);
  }
  if (sets.length) {
    values.push(id, planId);
    await query(
      `UPDATE commission_rules SET ${sets.join(', ')}, updated_at = now()
        WHERE salon_id = $${values.length - 1} AND plan_id = $${values.length}`,
      values,
    );
  }
  await logActivity(id, 'Commission rules updated.');
  res.json({ state: await serializeState(id) });
}

/** PATCH /api/v1/commission/targets — monthly sales target. */
async function updateTargets(req, res) {
  const input = validateTargets(req.body);
  const id = salonId(req);
  await query(
    `INSERT INTO commission_targets (salon_id, period, target, achieved, updated_at)
     VALUES ($1, $2, $3, $4, now())
     ON CONFLICT (salon_id) DO UPDATE SET
       period = EXCLUDED.period, target = EXCLUDED.target,
       achieved = EXCLUDED.achieved, updated_at = now()`,
    [id, input.period, input.target, input.achieved],
  );
  await logActivity(id, `Incentive target set to ${input.target}.`);
  res.json({ state: await serializeState(id) });
}

/** POST /api/v1/commission/earnings — bulk upsert earnings for a period. */
async function saveEarnings(req, res) {
  const input = validateEarnings(req.body);
  const id = salonId(req);
  const staffIds = [...new Set(input.earnings.map((entry) => entry.staffId))];
  const { rows } = await query(
    'SELECT id FROM staff WHERE salon_id = $1 AND id = ANY($2::bigint[])',
    [id, staffIds],
  );
  const known = new Set(rows.map((row) => String(row.id)));
  if (staffIds.some((staffId) => !known.has(String(staffId)))) {
    throw new ApiError(400, 'Some selected staff members are no longer available.', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { earnings: 'Some selected staff members are no longer available.' },
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Pool cap: total commission payable in a period cannot exceed the pool.
    const { rows: poolRows } = await client.query(
      'SELECT total_amount FROM commission_pools WHERE salon_id = $1 AND period = $2 AND status = $3',
      [id, input.period, 'open'],
    );
    const poolTotal = poolRows[0] ? Number(poolRows[0].total_amount) : null;

    // Existing commission for this period, excluding staff being upserted.
    const existingStaffIds = staffIds.map((s) => Number(s));
    let existingTotal = 0;
    if (existingStaffIds.length) {
      const { rows: existing } = await client.query(
        `SELECT SUM(commission) AS total FROM commission_earnings
          WHERE salon_id = $1 AND period = $2
          AND staff_id <> ALL($3::bigint[])`,
        [id, input.period, existingStaffIds],
      );
      existingTotal = Number(existing[0].total || 0);
    }

    const newTotal = input.earnings.reduce((sum, entry) => sum + Number(entry.commission || 0), 0);
    const projectedTotal = existingTotal + newTotal;
    if (poolTotal !== null && projectedTotal > poolTotal) {
      throw new ApiError(409, 'Commission exceeds the pool total for this period.', {
        code: 'COMMISSION_EXCEEDS_POOL',
        fieldErrors: {
          earnings: `Total commission ${projectedTotal} exceeds pool ${poolTotal}.`,
        },
      });
    }

    for (const entry of input.earnings) {
      await client.query(
        `INSERT INTO commission_earnings
           (salon_id, staff_id, period, services, products, packages, commission, incentive)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (salon_id, staff_id, period) DO UPDATE SET
           services = EXCLUDED.services, products = EXCLUDED.products,
           packages = EXCLUDED.packages, commission = EXCLUDED.commission,
           incentive = EXCLUDED.incentive, updated_at = now()`,
        [id, entry.staffId, input.period, entry.services, entry.products,
          entry.packages, entry.commission, entry.incentive],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  await logActivity(id, `Earnings updated for ${input.earnings.length} staff.`);
  res.json({ saved: input.earnings.length, state: await serializeState(id) });
}

/** POST /api/v1/commission/reversals — reduce commission for a refund/return.
 *
 * A reversal of amount X at the plan rate reduces commission by rate% of X,
 * applied to the staff member's earnings for the period. Reversals are
 * keyed by reference so the same bill is never reversed twice.
 */
async function createReversal(req, res) {
  const input = validateReversal(req.body);
  const id = salonId(req);

  // Validate the staff member belongs to this salon.
  const { rows: staffRows } = await query(
    'SELECT id FROM staff WHERE id = $1 AND salon_id = $2',
    [input.staffId, id],
  );
  if (!staffRows[0]) {
    throw new ApiError(404, 'Staff member not found.', { code: 'STAFF_NOT_FOUND' });
  }

  // Same reference cannot be reversed twice.
  const { rows: existing } = await query(
    'SELECT 1 FROM commission_reversals WHERE reference_type = $1 AND reference_id = $2',
    [input.referenceType, input.referenceId],
  );
  if (existing[0]) {
    throw new ApiError(409, 'This reference has already been reversed.', {
      code: 'REVERSAL_DUPLICATE',
    });
  }

  // Commission reduction = plan rate % of reversal amount.
  const { rows: ruleRows } = await query(
    `SELECT r.rate, r.type FROM commission_rules r
      JOIN commission_plans p ON p.id = r.plan_id
      WHERE p.salon_id = $1 AND r.is_active AND p.is_active
      ORDER BY r.id LIMIT 1`,
    [id],
  );
  const rate = ruleRows[0] ? Number(ruleRows[0].rate) : 0;
  const commissionReduced = Number((input.amount * rate / 100).toFixed(2));

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO commission_reversals
         (salon_id, staff_id, period, amount, commission_reduced, reason,
          reference_type, reference_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [id, input.staffId, input.period, input.amount, commissionReduced,
        input.reason, input.referenceType, input.referenceId, req.user.id],
    );
    // Reduce the staff's earnings commission for the period (floor at zero).
    await client.query(
      `INSERT INTO commission_earnings
         (salon_id, staff_id, period, services, products, packages, commission, incentive)
       VALUES ($1, $2, $3, 0, 0, 0, 0, 0)
       ON CONFLICT (salon_id, staff_id, period) DO UPDATE SET
         commission = GREATEST(commission_earnings.commission - $4, 0),
         updated_at = now()`,
      [id, input.staffId, input.period, commissionReduced],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  await logActivity(id, `Commission reversal ${input.amount} for ${input.period}.`);
  res.status(201).json({
    reversal: {
      amount: input.amount,
      commissionReduced,
      staffId: String(input.staffId),
      period: input.period,
    },
    state: await serializeState(id),
  });
}

/** PATCH /api/v1/commission/rules/:planId — partial rule update. */

/** POST /api/v1/commission/payouts — record a payout.
 *
 * An optional idempotency key makes retries safe: the same key pays out
 * once and subsequent requests return the existing payout. */
async function createPayout(req, res) {
  const fieldErrors = {};
  const day = typeof req.body.day === 'string' ? req.body.day.trim() : '';
  const label = typeof req.body.label === 'string' ? req.body.label.trim() : '';
  const amount = Number(req.body.amount);
  const idempotencyKeyRaw = typeof req.body.idempotency_key === 'string'
    ? req.body.idempotency_key.trim() : null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) fieldErrors.day = 'Choose a valid date.';
  if (!label || label.length > 120) fieldErrors.label = 'Enter a payout label.';
  if (!Number.isFinite(amount) || amount < 0) fieldErrors.amount = 'Enter a valid amount.';
  if (idempotencyKeyRaw && idempotencyKeyRaw.length > 60) {
    fieldErrors.idempotency_key = 'Idempotency key must be 60 characters or fewer.';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);

  const id = salonId(req);
  const idempotencyKey = idempotencyKeyRaw || null;

  // Replay guard: same key returns the existing payout.
  if (idempotencyKey) {
    const { rows: replay } = await query(
      'SELECT id FROM commission_payouts WHERE idempotency_key = $1',
      [idempotencyKey],
    );
    if (replay[0]) {
      res.json({ id: String(replay[0].id), idempotentReplay: true,
        state: await serializeState(id) });
      return;
    }
  }

  const { rows } = await query(
    `INSERT INTO commission_payouts (salon_id, day, label, amount, idempotency_key)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [id, day, label, amount, idempotencyKey],
  );
  await logActivity(id, `Payout "${label}" recorded.`);
  res.status(201).json({ id: String(rows[0].id), state: await serializeState(id) });
}

module.exports = {
  get,
  createPlan,
  updatePlan,
  deletePlan,
  createPool,
  updateRules,
  updateTargets,
  saveEarnings,
  createReversal,
  createPayout,
};