const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const { validateMarkAttendance } = require('../utils/attendanceValidation');

// Tenant id always comes from the verified JWT, never from the request body.
function salonId(req) {
  return req.user.salon_id;
}

function serializeRecord(row) {
  return {
    id: String(row.id),
    staffId: String(row.staff_id),
    day: row.day instanceof Date
      ? row.day.toISOString().slice(0, 10)
      : String(row.day).slice(0, 10),
    status: row.status,
    checkIn: row.check_in,
    checkOut: row.check_out,
    notes: row.notes,
  };
}

async function recordsForDay(id, day) {
  const { rows } = await query(
    `SELECT id, staff_id, day, status, check_in, check_out, notes
       FROM attendance
      WHERE salon_id = $1 AND day = $2
      ORDER BY staff_id`,
    [id, day],
  );
  return rows.map(serializeRecord);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// GET /api/v1/attendance?day=YYYY-MM-DD — a day's attendance records.
// GET /api/v1/attendance?from=YYYY-MM-DD&to=YYYY-MM-DD — a date range
// (powers the dashboard's attendance trend chart).
async function list(req, res) {
  const id = salonId(req);
  const day = typeof req.query.day === 'string' ? req.query.day.trim() : '';
  const from = typeof req.query.from === 'string' ? req.query.from.trim() : '';
  const to = typeof req.query.to === 'string' ? req.query.to.trim() : '';

  if (DATE_RE.test(day)) {
    const records = await recordsForDay(id, day);
    res.json({ records });
    return;
  }
  if (DATE_RE.test(from) && DATE_RE.test(to) && from <= to) {
    const { rows } = await query(
      `SELECT id, staff_id, day, status, check_in, check_out, notes
         FROM attendance
        WHERE salon_id = $1 AND day BETWEEN $2::date AND $3::date
        ORDER BY day, staff_id`,
      [id, from, to],
    );
    res.json({ records: rows.map(serializeRecord) });
    return;
  }
  throw new ApiError(400, 'Choose a valid date.', {
    code: 'INVALID_DAY',
    fieldErrors: { day: 'Choose a valid date.' },
  });
}

// POST /api/v1/attendance — bulk mark (upsert) one or more staff for a day.
async function mark(req, res) {
  const input = validateMarkAttendance(req.body);
  const id = salonId(req);

  // Every staff id must belong to this salon.
  const { rows: existing } = await query(
    'SELECT id FROM staff WHERE salon_id = $1 AND id = ANY($2::bigint[])',
    [id, input.staffIds],
  );
  if (existing.length !== input.staffIds.length) {
    throw new ApiError(400, 'Some selected staff members are no longer available.', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { staffIds: 'Some selected staff members are no longer available.' },
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const staffId of input.staffIds) {
      await client.query(
        `INSERT INTO attendance
           (salon_id, staff_id, day, status, check_in, check_out, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (salon_id, staff_id, day) DO UPDATE SET
           status = EXCLUDED.status,
           check_in = EXCLUDED.check_in,
           check_out = EXCLUDED.check_out,
           notes = EXCLUDED.notes,
           updated_at = now()`,
        [
          id, staffId, input.day, input.status,
          input.checkIn, input.checkOut, input.notes,
        ],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  res.json({
    saved: input.staffIds.length,
    records: await recordsForDay(id, input.day),
  });
}

module.exports = { list, mark };