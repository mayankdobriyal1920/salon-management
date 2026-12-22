const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validatePlan,
  validateRules,
  validateEarnings,
  validateTargets,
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

/** POST /api/v1/commission/payouts — record a payout. */
async function createPayout(req, res) {
  const fieldErrors = {};
  const day = typeof req.body.day === 'string' ? req.body.day.trim() : '';
  const label = typeof req.body.label === 'string' ? req.body.label.trim() : '';
  const amount = Number(req.body.amount);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) fieldErrors.day = 'Choose a valid date.';
  if (!label || label.length > 120) fieldErrors.label = 'Enter a payout label.';
  if (!Number.isFinite(amount) || amount < 0) fieldErrors.amount = 'Enter a valid amount.';
  if (Object.keys(fieldErrors).length) fail(fieldErrors);

  const id = salonId(req);
  const { rows } = await query(
    `INSERT INTO commission_payouts (salon_id, day, label, amount)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [id, day, label, amount],
  );
  await logActivity(id, `Payout "${label}" recorded.`);
  res.status(201).json({ id: String(rows[0].id), state: await serializeState(id) });
}

module.exports = {
  get,
  createPlan,
  updatePlan,
  deletePlan,
  updateRules,
  updateTargets,
  saveEarnings,
  createPayout,
};