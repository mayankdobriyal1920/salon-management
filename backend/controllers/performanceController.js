const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateRecords,
  validateSummary,
} = require('../utils/performanceValidation');

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);
const periodNow = () => new Date().toISOString().slice(0, 7);

async function summaryFor(id) {
  await query(
    `INSERT INTO performance_summaries (salon_id) VALUES ($1)
     ON CONFLICT (salon_id) DO NOTHING`,
    [id],
  );
  const { rows } = await query(
    `SELECT period, category_split, trend FROM performance_summaries WHERE salon_id = $1`,
    [id],
  );
  return {
    period: rows[0].period,
    categorySplit: rows[0].category_split ?? [],
    trend: rows[0].trend ?? [],
  };
}

async function recordsFor(id, period) {
  const { rows } = await query(
    `SELECT staff_id, period, revenue, services, packages, score, target, rating
       FROM staff_performance WHERE salon_id = $1 AND period = $2`,
    [id, period],
  );
  return rows.map((row) => ({
    staffId: String(row.staff_id),
    period: row.period,
    revenue: num(row.revenue),
    services: row.services,
    packages: row.packages,
    score: num(row.score),
    target: num(row.target),
    rating: num(row.rating),
  }));
}

/** GET /api/v1/performance?period=YYYY-MM — records + chart summary. */
async function get(req, res) {
  const id = salonId(req);
  const summary = await summaryFor(id);
  const period = typeof req.query.period === 'string' && /^\d{4}-\d{2}$/.test(req.query.period)
    ? req.query.period
    : summary.period;
  res.json({ period, ...summary, records: await recordsFor(id, period) });
}

/** POST /api/v1/performance/records — bulk upsert for a period. */
async function saveRecords(req, res) {
  const input = validateRecords(req.body);
  const id = salonId(req);
  const staffIds = [...new Set(input.records.map((entry) => entry.staffId))];
  const { rows } = await query(
    'SELECT id FROM staff WHERE salon_id = $1 AND id = ANY($2::bigint[])',
    [id, staffIds],
  );
  const known = new Set(rows.map((row) => String(row.id)));
  if (staffIds.some((staffId) => !known.has(String(staffId)))) {
    throw new ApiError(400, 'Some selected staff members are no longer available.', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { records: 'Some selected staff members are no longer available.' },
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const entry of input.records) {
      await client.query(
        `INSERT INTO staff_performance
           (salon_id, staff_id, period, revenue, services, packages, score, target, rating)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (salon_id, staff_id, period) DO UPDATE SET
           revenue = EXCLUDED.revenue, services = EXCLUDED.services,
           packages = EXCLUDED.packages, score = EXCLUDED.score,
           target = EXCLUDED.target, rating = EXCLUDED.rating, updated_at = now()`,
        [id, entry.staffId, input.period, entry.revenue, entry.services,
          entry.packages, entry.score, entry.target, entry.rating],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  res.json({ saved: input.records.length, records: await recordsFor(id, input.period) });
}

/** PATCH /api/v1/performance/records/:staffId — edit one record. */
async function updateRecord(req, res) {
  const staffId = Number(req.params.staffId);
  if (!Number.isInteger(staffId) || staffId <= 0) {
    throw new ApiError(400, 'Invalid staff id.', { code: 'INVALID_STAFF_ID' });
  }
  const body = { ...req.body, records: [{ staffId, ...req.body }] };
  const input = validateRecords(body);
  const id = salonId(req);

  const entry = input.records[0];
  // Upsert so editing works even for a staff member who has no record yet.
  await query(
    `INSERT INTO staff_performance
       (salon_id, staff_id, period, revenue, services, packages, score, target, rating)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (salon_id, staff_id, period) DO UPDATE SET
       revenue = EXCLUDED.revenue, services = EXCLUDED.services,
       packages = EXCLUDED.packages, score = EXCLUDED.score,
       target = EXCLUDED.target, rating = EXCLUDED.rating, updated_at = now()`,
    [id, staffId, input.period, entry.revenue, entry.services,
      entry.packages, entry.score, entry.target, entry.rating],
  );
  res.json({ records: await recordsFor(id, input.period) });
}

/** PATCH /api/v1/performance/summary — chart data. */
async function updateSummary(req, res) {
  const patch = validateSummary(req.body);
  const id = salonId(req);
  await summaryFor(id);

  const sets = [];
  const values = [];
  if ('period' in patch) { values.push(patch.period); sets.push(`period = $${values.length}`); }
  if ('categorySplit' in patch) {
    values.push(JSON.stringify(patch.categorySplit));
    sets.push(`category_split = $${values.length}`);
  }
  if ('trend' in patch) { values.push(JSON.stringify(patch.trend)); sets.push(`trend = $${values.length}`); }
  if (sets.length) {
    values.push(id);
    await query(
      `UPDATE performance_summaries SET ${sets.join(', ')}, updated_at = now()
        WHERE salon_id = $${values.length}`,
      values,
    );
  }
  res.json(await summaryFor(id));
}

module.exports = { get, saveRecords, updateRecord, updateSummary };
