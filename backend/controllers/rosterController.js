const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateShift,
  validateRules,
  validateAssignments,
} = require('../utils/rosterValidation');

function salonId(req) {
  return req.user.salon_id;
}

const SHIFT_COLUMNS = `id, name, tag, to_char(start_time, 'HH24:MI') AS start_time,
                         to_char(end_time, 'HH24:MI') AS end_time,
                         is_active, icon`;

function serializeShift(row) {
  return {
    id: String(row.id),
    name: row.name,
    tag: row.tag,
    startTime: row.start_time,
    endTime: row.end_time,
    active: Boolean(row.is_active),
    icon: row.icon,
  };
}

async function defaultRules(id) {
  await query(
    `INSERT INTO roster_rules (salon_id) VALUES ($1) ON CONFLICT (salon_id) DO NOTHING`,
    [id],
  );
  const { rows } = await query(
    `SELECT break_duration, check_in_grace, check_out_grace, overtime_after, auto_assign
       FROM roster_rules WHERE salon_id = $1`,
    [id],
  );
  const r = rows[0];
  return {
    breakDuration: r.break_duration,
    checkInGrace: r.check_in_grace,
    checkOutGrace: r.check_out_grace,
    overtimeAfter: r.overtime_after,
    autoAssign: Boolean(r.auto_assign),
  };
}

async function assignmentsFor(id) {
  const { rows } = await query(
    `SELECT staff_id, to_char(day, 'YYYY-MM-DD') AS day, tag
       FROM roster_assignments WHERE salon_id = $1`,
    [id],
  );
  return rows.map((row) => ({
    staffId: String(row.staff_id),
    day: row.day,
    tag: row.tag,
  }));
}

/** GET /api/v1/roster — shifts, rules and all cell assignments. */
async function get(req, res) {
  const id = salonId(req);
  const { rows } = await query(
    `SELECT ${SHIFT_COLUMNS} FROM roster_shifts
      WHERE salon_id = $1 ORDER BY tag`,
    [id],
  );
  res.json({
    shifts: rows.map(serializeShift),
    rules: await defaultRules(id),
    assignments: await assignmentsFor(id),
  });
}

/** POST /api/v1/roster/shifts — create a shift definition. */
async function createShift(req, res) {
  const input = validateShift(req.body);
  const id = salonId(req);
  const { rows } = await query(
    `INSERT INTO roster_shifts
       (salon_id, name, tag, start_time, end_time, is_active, icon)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING ${SHIFT_COLUMNS}`,
    [id, input.name, input.tag, input.startTime, input.endTime, input.isActive, input.icon],
  );
  res.status(201).json({ shift: serializeShift(rows[0]) });
}

/** PATCH /api/v1/roster/shifts/:id — partial/full shift edit. */
async function updateShift(req, res) {
  const shiftId = Number(req.params.id);
  if (!Number.isInteger(shiftId) || shiftId <= 0) {
    throw new ApiError(400, 'Invalid shift id.', { code: 'INVALID_SHIFT_ID' });
  }
  const id = salonId(req);
  const input = validateShift(req.body);
  const { rows } = await query(
    `UPDATE roster_shifts
        SET name = $3, tag = $4, start_time = $5, end_time = $6,
            is_active = $7, icon = $8
      WHERE id = $1 AND salon_id = $2
      RETURNING ${SHIFT_COLUMNS}`,
    [shiftId, id, input.name, input.tag, input.startTime, input.endTime, input.isActive, input.icon],
  );
  if (!rows[0]) throw new ApiError(404, 'Shift not found.', { code: 'SHIFT_NOT_FOUND' });
  res.json({ shift: serializeShift(rows[0]) });
}

/** DELETE /api/v1/roster/shifts/:id */
async function removeShift(req, res) {
  const shiftId = Number(req.params.id);
  if (!Number.isInteger(shiftId) || shiftId <= 0) {
    throw new ApiError(400, 'Invalid shift id.', { code: 'INVALID_SHIFT_ID' });
  }
  const { rowCount } = await query(
    'DELETE FROM roster_shifts WHERE id = $1 AND salon_id = $2',
    [shiftId, salonId(req)],
  );
  if (!rowCount) throw new ApiError(404, 'Shift not found.', { code: 'SHIFT_NOT_FOUND' });
  res.json({ message: 'Shift deleted.' });
}

/** PATCH /api/v1/roster/rules — partial rules update. */
async function updateRules(req, res) {
  const id = salonId(req);
  const patch = validateRules(req.body);
  await defaultRules(id);

  const columns = {
    breakDuration: 'break_duration',
    checkInGrace: 'check_in_grace',
    checkOutGrace: 'check_out_grace',
    overtimeAfter: 'overtime_after',
    autoAssign: 'auto_assign',
  };
  const sets = [];
  const values = [];
  for (const [key, column] of Object.entries(columns)) {
    if (!(key in patch)) continue;
    values.push(patch[key]);
    sets.push(`${column} = $${values.length}`);
  }
  if (sets.length) {
    values.push(id);
    await query(
      `UPDATE roster_rules SET ${sets.join(', ')}, updated_at = now()
        WHERE salon_id = $${values.length}`,
      values,
    );
  }
  res.json({ rules: await defaultRules(id) });
}

/** POST /api/v1/roster/assignments — bulk upsert roster cells. */
async function saveAssignments(req, res) {
  const input = validateAssignments(req.body);
  const id = salonId(req);

  // Staff and tags must belong to this salon.
  const { rows: staffRows } = await query(
    'SELECT id FROM staff WHERE salon_id = $1 AND id = ANY($2::bigint[])',
    [id, [...new Set(input.map((entry) => entry.staffId))]],
  );
  const knownStaff = new Set(staffRows.map((row) => String(row.id)));
  if (input.some((entry) => !knownStaff.has(String(entry.staffId)))) {
    throw new ApiError(400, 'Some selected staff members are no longer available.', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { assignments: 'Some selected staff members are no longer available.' },
    });
  }
  const { rows: shiftRows } = await query(
    'SELECT tag FROM roster_shifts WHERE salon_id = $1',
    [id],
  );
  const knownTags = new Set([...shiftRows.map((row) => row.tag), 'O']);
  if (input.some((entry) => !knownTags.has(entry.tag))) {
    throw new ApiError(400, 'Some shifts are no longer available.', {
      code: 'VALIDATION_ERROR',
      fieldErrors: { assignments: 'Some shifts are no longer available.' },
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const entry of input) {
      await client.query(
        `INSERT INTO roster_assignments (salon_id, staff_id, day, tag)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (salon_id, staff_id, day)
         DO UPDATE SET tag = EXCLUDED.tag, updated_at = now()`,
        [id, entry.staffId, entry.day, entry.tag],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  res.json({ saved: input.length, assignments: await assignmentsFor(id) });
}

module.exports = {
  get,
  createShift,
  updateShift,
  removeShift,
  updateRules,
  saveAssignments,
};