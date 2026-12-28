const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateMarkAttendance,
  validateAction,
  validateLeave,
  validateCorrection,
} = require('../utils/attendanceValidation');

// Tenant id always comes from the verified JWT, never from the request body.
function salonId(req) {
  return req.user.salon_id;
}

const RECORD_COLUMNS = `id, staff_id, day, status, check_in, check_out, notes,
  check_in_at, break_started_at, break_ended_at, break_minutes, check_out_at,
  corrected_by, corrected_at, correction_reason`;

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
    // T27: one-tap structured times + correction audit.
    checkInAt: row.check_in_at instanceof Date ? row.check_in_at.toISOString() : null,
    breakStartedAt: row.break_started_at instanceof Date ? row.break_started_at.toISOString() : null,
    breakEndedAt: row.break_ended_at instanceof Date ? row.break_ended_at.toISOString() : null,
    breakMinutes: Number(row.break_minutes ?? 0),
    checkOutAt: row.check_out_at instanceof Date ? row.check_out_at.toISOString() : null,
    onBreak: Boolean(row.break_started_at) && !row.break_ended_at,
    correctedBy: row.corrected_by == null ? null : String(row.corrected_by),
    correctedAt: row.corrected_at instanceof Date ? row.corrected_at.toISOString() : null,
    correctionReason: row.correction_reason ?? null,
  };
}

async function recordsForDay(id, day) {
  const { rows } = await query(
    `SELECT ${RECORD_COLUMNS}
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
      `SELECT ${RECORD_COLUMNS}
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

// ---------------------------------------------------------------------------
// T27 — one-tap attendance actions.
// ---------------------------------------------------------------------------

/** POST /api/v1/attendance/action — { staffId, day?, action }.
 *
 *  check-in / break-start / break-end / check-out, one tap each. Guards:
 *  a duplicate check-in is impossible (409 CHECKIN_EXISTS); break actions
 *  require a check-in first and no overlapping break; check-out requires
 *  no active break. An active break makes the staff member unavailable for
 *  NEW same-day appointments (enforced in the booking path).
 */
async function action(req, res) {
  const input = validateAction(req.body);
  const salon = salonId(req);
  const day = input.day || new Date().toISOString().slice(0, 10);

  const { rows: staffRows } = await query(
    'SELECT id FROM staff WHERE id = $1 AND salon_id = $2',
    [input.staffId, salon],
  );
  if (!staffRows[0]) {
    throw new ApiError(404, 'Staff member not found.', { code: 'STAFF_NOT_FOUND' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // One row per staff per day (the UNIQUE constraint), locked for the actions.
    const { rows } = await client.query(
      `SELECT ${RECORD_COLUMNS} FROM attendance
        WHERE salon_id = $1 AND staff_id = $2 AND day = $3
        FOR UPDATE`,
      [salon, input.staffId, day],
    );
    const record = rows[0] || null;

    // Column names in `fields` are hardcoded literals from this handler.
    const upsert = async (fields) => {
      let targetId = record ? record.id : null;
      if (!targetId) {
        const inserted = await client.query(
          `INSERT INTO attendance (salon_id, staff_id, day, status)
           VALUES ($1, $2, $3, 'present') RETURNING id`,
          [salon, input.staffId, day],
        );
        targetId = inserted.rows[0].id;
      }
      const keys = Object.keys(fields);
      const sets = keys.map((key, index) => `${key} = $${index + 3}`);
      await client.query(
        `UPDATE attendance SET ${sets.join(', ')}, updated_at = now()
          WHERE id = $1 AND salon_id = $2`,
        [targetId, salon, ...keys.map((key) => fields[key])],
      );
    };

    if (input.action === 'check-in') {
      if (record && record.check_in_at) {
        throw new ApiError(409, 'Already checked in for this day.', {
          code: 'CHECKIN_EXISTS',
        });
      }
      await upsert({ check_in_at: new Date().toISOString(), status: 'present' });
    } else if (input.action === 'break-start') {
      if (!record || !record.check_in_at) {
        throw new ApiError(409, 'Check in before starting a break.', {
          code: 'NOT_CHECKED_IN',
        });
      }
      if (record.break_started_at && !record.break_ended_at) {
        throw new ApiError(409, 'Break already in progress.', { code: 'ALREADY_ON_BREAK' });
      }
      await upsert({ break_started_at: new Date().toISOString(), break_ended_at: null });
    } else if (input.action === 'break-end') {
      if (!record || !record.break_started_at) {
        throw new ApiError(409, 'No break to end.', { code: 'NO_ACTIVE_BREAK' });
      }
      if (record.break_ended_at) {
        throw new ApiError(409, 'Break already ended.', { code: 'BREAK_ALREADY_ENDED' });
      }
      const startedAt = new Date(record.break_started_at);
      const minutes = Math.max(0, Math.round((Date.now() - startedAt.getTime()) / 60000));
      await upsert({
        break_ended_at: new Date().toISOString(),
        break_minutes: Number(record.break_minutes) + minutes,
      });
    } else if (input.action === 'check-out') {
      if (!record || !record.check_in_at) {
        throw new ApiError(409, 'Check in before checking out.', { code: 'NOT_CHECKED_IN' });
      }
      if (record.break_started_at && !record.break_ended_at) {
        throw new ApiError(409, 'End the break before checking out.', { code: 'ON_BREAK' });
      }
      if (record.check_out_at) {
        throw new ApiError(409, 'Already checked out for this day.', { code: 'CHECKOUT_EXISTS' });
      }
      await upsert({ check_out_at: new Date().toISOString() });
    }

    await client.query('COMMIT');

    const { rows: fresh } = await query(
      `SELECT ${RECORD_COLUMNS} FROM attendance
        WHERE salon_id = $1 AND staff_id = $2 AND day = $3`,
      [salon, input.staffId, day],
    );
    res.json({ record: serializeRecord(fresh[0]), day });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------------------------
// T27 — leave (roster exceptions) + reassignment flags.
// ---------------------------------------------------------------------------

/** POST /api/v1/attendance/leave — { staffId, startDate, endDate?, reason? }.
 *
 *  Records leave as a date range. Existing non-cancelled appointments on
 *  affected days are FLAGGED for reassignment (never cancelled) and
 *  returned so the owner can see the impact; new bookings for the staff
 *  within the range are refused by the booking path.
 */
async function createLeave(req, res) {
  const input = validateLeave(req.body);
  const salon = salonId(req);

  const { rows: staffRows } = await query(
    'SELECT id, name FROM staff WHERE id = $1 AND salon_id = $2',
    [input.staffId, salon],
  );
  if (!staffRows[0]) {
    throw new ApiError(404, 'Staff member not found.', { code: 'STAFF_NOT_FOUND' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO staff_leave (salon_id, staff_id, start_date, end_date, reason, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, to_char(start_date, 'YYYY-MM-DD') AS start_date,
                   to_char(end_date, 'YYYY-MM-DD') AS end_date, reason, created_at`,
      [salon, input.staffId, input.startDate, input.endDate, input.reason, req.user.id],
    );

    // Flag existing appointments in the range for reassignment.
    const { rows: affected } = await client.query(
      `UPDATE appointments
          SET flagged_for_reassignment = true, updated_at = now()
        WHERE salon_id = $1 AND staff_id = $2
          AND appointment_date BETWEEN $3::date AND $4::date
          AND status NOT IN ('cancelled', 'no-show')
        RETURNING id, to_char(appointment_date, 'YYYY-MM-DD') AS appointment_date,
                  to_char(start_time, 'HH24:MI') AS start_time, status`,
      [salon, input.staffId, input.startDate, input.endDate],
    );
    await client.query('COMMIT');

    const leave = rows[0];
    res.status(201).json({
      leave: {
        id: String(leave.id),
        staffId: String(input.staffId),
        staffName: staffRows[0].name,
        startDate: String(leave.start_date).slice(0, 10),
        endDate: String(leave.end_date).slice(0, 10),
        reason: leave.reason ?? '',
      },
      flaggedAppointments: affected.map((row) => ({
        id: String(row.id),
        date: row.appointment_date,
        startTime: row.start_time,
        status: row.status,
      })),
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** GET /api/v1/attendance/leave?staffId=&from=&to= — leave records. */
async function listLeave(req, res) {
  const salon = salonId(req);
  let sql = `SELECT l.id, l.staff_id, s.name AS staff_name,
                    to_char(l.start_date, 'YYYY-MM-DD') AS start_date,
                    to_char(l.end_date, 'YYYY-MM-DD') AS end_date,
                    l.reason, l.created_at
               FROM staff_leave l
               JOIN staff s ON s.id = l.staff_id
              WHERE l.salon_id = $1`;
  const params = [salon];
  if (req.query.staffId) {
    const staffId = Number(req.query.staffId);
    if (!Number.isInteger(staffId) || staffId <= 0) {
      throw new ApiError(400, 'Invalid staff id.', { code: 'INVALID_STAFF_ID' });
    }
    params.push(staffId);
    sql += ` AND l.staff_id = $${params.length}`;
  }
  if (typeof req.query.from === 'string' && DATE_RE.test(req.query.from)) {
    params.push(req.query.from);
    sql += ` AND l.end_date >= $${params.length}::date`;
  }
  if (typeof req.query.to === 'string' && DATE_RE.test(req.query.to)) {
    params.push(req.query.to);
    sql += ` AND l.start_date <= $${params.length}::date`;
  }
  sql += ' ORDER BY l.start_date DESC, l.id DESC';

  const { rows } = await query(sql, params);
  res.json({
    leave: rows.map((row) => ({
      id: String(row.id),
      staffId: String(row.staff_id),
      staffName: row.staff_name,
      startDate: String(row.start_date).slice(0, 10),
      endDate: String(row.end_date).slice(0, 10),
      reason: row.reason ?? '',
    })),
  });
}

/** DELETE /api/v1/attendance/leave/:id — remove a leave record. */
async function removeLeave(req, res) {
  const leaveId = Number(req.params.id);
  if (!Number.isInteger(leaveId) || leaveId <= 0) {
    throw new ApiError(400, 'Invalid leave id.', { code: 'INVALID_LEAVE_ID' });
  }
  const { rowCount } = await query(
    'DELETE FROM staff_leave WHERE id = $1 AND salon_id = $2',
    [leaveId, salonId(req)],
  );
  if (!rowCount) {
    throw new ApiError(404, 'Leave record not found.', { code: 'LEAVE_NOT_FOUND' });
  }
  res.json({ message: 'Leave removed.' });
}

// ---------------------------------------------------------------------------
// T27 — authorised corrections + export.
// ---------------------------------------------------------------------------

/** PATCH /api/v1/attendance/:id/correction — owner/admin only.
 *  Body: { status?, checkIn?, checkOut?, notes?, reason (required) }.
 *  The correction audit (who/when/why) is stored on the row. */
async function correct(req, res) {
  const recordId = Number(req.params.id);
  if (!Number.isInteger(recordId) || recordId <= 0) {
    throw new ApiError(400, 'Invalid attendance id.', { code: 'INVALID_ATTENDANCE_ID' });
  }
  const input = validateCorrection(req.body);
  const salon = salonId(req);

  const { rows } = await query(
    `UPDATE attendance
        SET status = COALESCE($3, status),
            check_in = COALESCE($4, check_in),
            check_out = COALESCE($5, check_out),
            notes = COALESCE($6, notes),
            corrected_by = $7, corrected_at = now(), correction_reason = $8,
            updated_at = now()
      WHERE id = $1 AND salon_id = $2
      RETURNING ${RECORD_COLUMNS}`,
    [recordId, salon, input.status ?? null, input.checkIn ?? null,
      input.checkOut ?? null, input.notes ?? null, req.user.id, input.reason],
  );
  if (!rows[0]) {
    throw new ApiError(404, 'Attendance record not found.', { code: 'ATTENDANCE_NOT_FOUND' });
  }
  res.json({ record: serializeRecord(rows[0]) });
}

/** GET /api/v1/attendance/export?day=YYYY-MM-DD — CSV of the day's records.
 *  Built from the SAME records as the daily view, so export and screen
 *  always agree (T27 check). */
async function exportCsv(req, res) {
  const id = salonId(req);
  const day = typeof req.query.day === 'string' ? req.query.day.trim() : '';
  if (!DATE_RE.test(day)) {
    throw new ApiError(400, 'Choose a valid date.', {
      code: 'INVALID_DAY',
      fieldErrors: { day: 'Choose a valid date.' },
    });
  }

  const { rows } = await query(
    `SELECT a.id, a.staff_id, a.day, a.status, a.check_in, a.check_out, a.notes,
            a.check_in_at, a.break_started_at, a.break_ended_at, a.break_minutes,
            a.check_out_at, a.corrected_by, a.corrected_at, a.correction_reason,
            s.name AS staff_name
       FROM attendance a
       JOIN staff s ON s.id = a.staff_id
      WHERE a.salon_id = $1 AND a.day = $2
      ORDER BY a.staff_id`,
    [id, day],
  );

  const csvCell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  const lines = [
    ['Staff', 'Day', 'Status', 'Check In', 'Check Out', 'Break Minutes', 'Notes']
      .map(csvCell).join(','),
    ...rows.map((row) => [
      row.staff_name,
      String(row.day).slice(0, 10),
      row.status,
      row.check_in_at ? new Date(row.check_in_at).toISOString() : (row.check_in ?? ''),
      row.check_out_at ? new Date(row.check_out_at).toISOString() : (row.check_out ?? ''),
      row.break_minutes,
      row.notes ?? '',
    ].map(csvCell).join(',')),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="attendance-${day}.csv"`);
  res.send(lines.join('\n'));
}

module.exports = { list, mark, action, createLeave, listLeave, removeLeave, correct, exportCsv };