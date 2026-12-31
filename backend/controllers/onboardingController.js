const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateSalonSetup,
  validateBusinessSetup,
} = require('../utils/onboardingValidation');

// Tenant id always comes from the verified JWT, never from the request body.
function salonId(req) {
  return req.user.salon_id;
}

function serializeSalon(row) {
  return {
    id: String(row.id),
    name: row.name,
    salonType: row.salon_type,
    category: row.category,
    gstType: row.gst_type,
    country: row.country,
    state: row.state,
    city: row.city,
    address: row.address,
    pincode: row.pincode,
    phone: row.phone,
    email: row.business_email,
    openingTime: row.opening_time,
    closingTime: row.closing_time,
    timezone: row.timezone,
    latitude: row.latitude != null ? Number(row.latitude) : null,
    longitude: row.longitude != null ? Number(row.longitude) : null,
    setupComplete: Boolean(row.setup_completed_at),
    onboardingComplete: Boolean(row.onboarding_completed_at),
  };
}

function serializeSettings(row) {
  if (!row) return null;
  return {
    workingDays: row.working_days,
    opening: row.opening_time,
    closing: row.closing_time,
    totalStaff: row.total_staff,
    serviceChairs: row.service_chairs,
    washStations: row.wash_stations,
    serviceRooms: row.service_rooms,
    currency: row.currency.trim(),
    invoicePrefix: row.invoice_prefix,
    gstBilling: row.gst_billing,
    inventoryTracking: row.inventory_tracking,
  };
}

async function updateSalon(req, res, variant) {
  const input = validateSalonSetup(req.body, variant);
  const { rows } = await query(
    `UPDATE salons
        SET name = $2, salon_type = $3, category = $4, gst_type = $5,
            country = $6, state = $7, city = $8, address = $9,
            pincode = $10, phone = $11, business_email = $12,
            opening_time = COALESCE($13::time, opening_time),
            closing_time = COALESCE($14::time, closing_time), timezone = $15,
            latitude = $16::numeric, longitude = $17::numeric,
            location = CASE WHEN $16::numeric IS NOT NULL AND $17::numeric IS NOT NULL
              THEN ST_SetSRID(ST_MakePoint($17::numeric::double precision, $16::numeric::double precision), 4326)
              ELSE location END,
            setup_completed_at = now(), updated_at = now()
      WHERE id = $1
      RETURNING *`,
    [
      salonId(req), input.salonName, input.salonType, input.category,
      input.gstType, input.country, input.state, input.city, input.address,
      input.pincode, input.phone, input.email, input.openingTime,
      input.closingTime, input.timezone, input.latitude, input.longitude,
    ]
  );
  if (!rows[0]) {
    throw new ApiError(404, 'Salon not found.', { code: 'SALON_NOT_FOUND' });
  }
  res.json({ salon: serializeSalon(rows[0]) });
}

// POST /api/v1/onboarding/salon — profile form on /onboarding.
async function saveSalon(req, res) {
  return updateSalon(req, res, 'salon');
}

// POST /api/v1/onboarding/salon-setup — alternate step-1 form on /onboarding/setup.
async function saveSalonSetup(req, res) {
  return updateSalon(req, res, 'salon-setup');
}

// POST /api/v1/onboarding/business-setup
async function saveBusinessSetup(req, res) {
  const input = validateBusinessSetup(req.body);
  const id = salonId(req);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO salon_settings
         (salon_id, working_days, opening_time, closing_time, total_staff,
          service_chairs, wash_stations, service_rooms, currency,
          invoice_prefix, gst_billing, inventory_tracking)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (salon_id) DO UPDATE SET
         working_days = EXCLUDED.working_days,
         opening_time = EXCLUDED.opening_time,
         closing_time = EXCLUDED.closing_time,
         total_staff = EXCLUDED.total_staff,
         service_chairs = EXCLUDED.service_chairs,
         wash_stations = EXCLUDED.wash_stations,
         service_rooms = EXCLUDED.service_rooms,
         currency = EXCLUDED.currency,
         invoice_prefix = EXCLUDED.invoice_prefix,
         gst_billing = EXCLUDED.gst_billing,
         inventory_tracking = EXCLUDED.inventory_tracking,
         updated_at = now()`,
      [
        id, input.workingDays, input.opening, input.closing, input.totalStaff,
        input.serviceChairs, input.washStations, input.serviceRooms,
        input.currency, input.invoicePrefix, input.gstBilling,
        input.inventoryTracking,
      ]
    );
    // Onboarding replaces the starter list; it is idempotent on repeat submits.
    await client.query('DELETE FROM services WHERE salon_id = $1', [id]);
    for (const { name, price = 0 } of input.services) {
      await client.query(
        'INSERT INTO services (salon_id, name, price) VALUES ($1, $2, $3)',
        [id, name, price]
      );
    }
    await client.query(
      'UPDATE salons SET onboarding_completed_at = now() WHERE id = $1',
      [id]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const [settingsResult, servicesResult] = await Promise.all([
    query('SELECT * FROM salon_settings WHERE salon_id = $1', [id]),
    query(
      'SELECT id, name, price FROM services WHERE salon_id = $1 ORDER BY id',
      [id]
    ),
  ]);
  res.json({
    settings: serializeSettings(settingsResult.rows[0]),
    services: servicesResult.rows.map((row) => ({
      id: String(row.id), name: row.name, price: Number(row.price), active: row.is_active,
    })),
    onboardingComplete: true,
  });
}

// GET /api/v1/onboarding/status — used by the success page.
async function status(req, res) {
  const { rows } = await query('SELECT * FROM salons WHERE id = $1', [salonId(req)]);
  if (!rows[0]) {
    throw new ApiError(404, 'Salon not found.', { code: 'SALON_NOT_FOUND' });
  }
  const [settingsResult, servicesResult] = await Promise.all([
    query('SELECT * FROM salon_settings WHERE salon_id = $1', [salonId(req)]),
    query(
      'SELECT id, name, price FROM services WHERE salon_id = $1 AND is_active ORDER BY id',
      [salonId(req)]
    ),
  ]);

  res.json({
    salon: serializeSalon(rows[0]),
    salonName: rows[0].name,
    settings: serializeSettings(settingsResult.rows[0]),
    services: servicesResult.rows.map((row) => ({
      id: String(row.id), name: row.name, price: Number(row.price),
    })),
  });
}

module.exports = { saveSalon, saveSalonSetup, saveBusinessSetup, status };
