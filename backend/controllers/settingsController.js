const bcrypt = require('bcryptjs');
const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateProfile,
  validateBusiness,
  validatePreferences,
  validateChangePassword,
} = require('../utils/settingsValidation');
const { deleteImageByUrl, uploadImage } = require('../utils/storage');

// Unified settings API: salon profile/branding, business hours & capacity,
// billing/inventory preferences, notification preferences, and password change.

const SALT_ROUNDS = 12;
const DEFAULT_PREFERENCES = {
  default_tax_rate: '18% GST',
  invoice_terms: null,
  receipt_footer: null,
  email_appointment_reminders: true,
  sms_appointment_reminders: false,
  email_otp_delivery: true,
  low_stock_alerts: true,
  expiry_alerts: true,
  payment_reminders: true,
  marketing_emails: false,
};

const PREF_COLUMN_BY_FIELD = {
  defaultTaxRate: 'default_tax_rate',
  invoiceTerms: 'invoice_terms',
  receiptFooter: 'receipt_footer',
  emailAppointmentReminders: 'email_appointment_reminders',
  smsAppointmentReminders: 'sms_appointment_reminders',
  emailOtpDelivery: 'email_otp_delivery',
  lowStockAlerts: 'low_stock_alerts',
  expiryAlerts: 'expiry_alerts',
  paymentReminders: 'payment_reminders',
  marketingEmails: 'marketing_emails',
};

function salonId(req) {
  return req.user.salon_id;
}

const hhmm = (value) => (typeof value === 'string' ? value.slice(0, 5) : null);

function serializeProfile(row) {
  return {
    id: String(row.id),
    name: row.name,
    salonType: row.salon_type,
    category: row.category,
    gstType: row.gst_type,
    gstin: row.gstin,
    country: row.country,
    state: row.state,
    city: row.city,
    address: row.address,
    pincode: row.pincode,
    phone: row.phone,
    email: row.business_email,
    openingTime: hhmm(row.opening_time),
    closingTime: hhmm(row.closing_time),
    timezone: row.timezone,
    latitude: row.latitude != null ? Number(row.latitude) : null,
    longitude: row.longitude != null ? Number(row.longitude) : null,
    logoUrl: row.logo_url,
    setupComplete: Boolean(row.setup_completed_at),
    onboardingComplete: Boolean(row.onboarding_completed_at),
  };
}

function serializeBusiness(row) {
  if (!row) {
    return {
      workingDays: [], openingTime: '', closingTime: '',
      totalStaff: 0, serviceChairs: 0, washStations: 0, serviceRooms: 0,
      currency: 'INR', invoicePrefix: 'SD',
      gstBilling: false, inventoryTracking: false,
    };
  }
  return {
    workingDays: row.working_days ?? [],
    openingTime: hhmm(row.opening_time) ?? '',
    closingTime: hhmm(row.closing_time) ?? '',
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

function serializePreferences(row) {
  return {
    defaultTaxRate: row.default_tax_rate,
    invoiceTerms: row.invoice_terms ?? '',
    receiptFooter: row.receipt_footer ?? '',
    emailAppointmentReminders: row.email_appointment_reminders,
    smsAppointmentReminders: row.sms_appointment_reminders,
    emailOtpDelivery: row.email_otp_delivery,
    lowStockAlerts: row.low_stock_alerts,
    expiryAlerts: row.expiry_alerts,
    paymentReminders: row.payment_reminders,
    marketingEmails: row.marketing_emails,
  };
}

/** Ensure a preferences row exists (defaults inserted on first read/write). */
async function ensurePreferences(salon) {
  await query(
    `INSERT INTO salon_preferences (salon_id)
     VALUES ($1) ON CONFLICT (salon_id) DO NOTHING`,
    [salon],
  );
  const { rows } = await query(
    'SELECT * FROM salon_preferences WHERE salon_id = $1',
    [salon],
  );
  return rows[0];
}

/** GET /api/v1/settings — profile + business + preferences + current user. */
async function get(req, res) {
  const salon = salonId(req);
  const [profileRows, businessRows, prefs] = await Promise.all([
    query('SELECT * FROM salons WHERE id = $1', [salon]),
    query('SELECT * FROM salon_settings WHERE salon_id = $1', [salon]),
    ensurePreferences(salon),
  ]);
  res.json({
    profile: serializeProfile(profileRows.rows[0]),
    business: serializeBusiness(businessRows.rows[0]),
    preferences: serializePreferences(prefs),
    user: {
      id: String(req.user.id),
      fullName: req.user.full_name,
      email: req.user.email,
      role: req.user.role,
      emailVerified: Boolean(req.user.email_verified_at),
    },
  });
}

const PROFILE_COLUMN_BY_FIELD = {
  name: 'name',
  salonType: 'salon_type',
  category: 'category',
  gstType: 'gst_type',
  gstin: 'gstin',
  country: 'country',
  state: 'state',
  city: 'city',
  address: 'address',
  pincode: 'pincode',
  phone: 'phone',
  email: 'business_email',
  timezone: 'timezone',
  latitude: 'latitude',
  longitude: 'longitude',
};

// PATCH /api/v1/settings/profile — multipart: profile fields + optional `logo`
// (R2) or `removeLogo=true`.
async function updateProfile(req, res) {
  const input = validateProfile(req.body);
  const salon = salonId(req);
  const { rows: existingRows } = await query(
    'SELECT logo_url FROM salons WHERE id = $1',
    [salon],
  );
  const existing = existingRows[0];
  if (!existing) {
    throw new ApiError(404, 'Salon not found.', { code: 'SALON_NOT_FOUND' });
  }

  let logoUrl;
  if (req.file) {
    const uploaded = await uploadImage({
      folder: 'salon-logos',
      salonId: salon,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
    });
    // uploadImage() returns the public URL string directly (not {url, key}).
    logoUrl = uploaded;
  }

  const sets = [];
  const values = [];
  for (const [field, column] of Object.entries(PROFILE_COLUMN_BY_FIELD)) {
    if (input[field] !== undefined) {
      values.push(input[field]);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if (logoUrl) {
    values.push(logoUrl);
    sets.push(`logo_url = $${values.length}`);
  } else if (input.removeLogo && existing.logo_url) {
    values.push(null);
    sets.push(`logo_url = $${values.length}`);
  }

  if (sets.length) {
    values.push(salon);
    await query(
      `UPDATE salons SET ${sets.join(', ')}, updated_at = now() WHERE id = $${values.length}`,
      values,
    );
    if (logoUrl && existing.logo_url) {
      await deleteImageByUrl(existing.logo_url).catch(() => {});
    } else if (input.removeLogo && existing.logo_url) {
      await deleteImageByUrl(existing.logo_url).catch(() => {});
    }
  }

  // Update PostGIS location point when latitude/longitude changed.
  if (input.latitude !== undefined || input.longitude !== undefined) {
    const { rows: cur } = await query(
      'SELECT latitude, longitude FROM salons WHERE id = $1',
      [salon],
    );
    const lat = cur[0]?.latitude != null ? Number(cur[0].latitude) : null;
    const lng = cur[0]?.longitude != null ? Number(cur[0].longitude) : null;
    if (lat != null && lng != null) {
      await query(
        `UPDATE salons SET location = ST_SetSRID(ST_MakePoint($1::double precision, $2::double precision), 4326),
          updated_at = now() WHERE id = $3`,
        [lng, lat, salon],
      );
    }
  }

  const { rows } = await query('SELECT * FROM salons WHERE id = $1', [salon]);
  res.json({ profile: serializeProfile(rows[0]) });
}

// PATCH /api/v1/settings/business — updates or creates salon_settings.
async function updateBusiness(req, res) {
  const input = validateBusiness(req.body);
  const salon = salonId(req);
  const { rows: existingRows } = await query(
    'SELECT * FROM salon_settings WHERE salon_id = $1',
    [salon],
  );
  const merged = {
    workingDays: existingRows[0]?.working_days ?? [],
    openingTime: hhmm(existingRows[0]?.opening_time) ?? '',
    closingTime: hhmm(existingRows[0]?.closing_time) ?? '',
    totalStaff: existingRows[0]?.total_staff ?? 0,
    serviceChairs: existingRows[0]?.service_chairs ?? 0,
    washStations: existingRows[0]?.wash_stations ?? 0,
    serviceRooms: existingRows[0]?.service_rooms ?? 0,
    currency: existingRows[0]?.currency?.trim() ?? 'INR',
    invoicePrefix: existingRows[0]?.invoice_prefix ?? 'SD',
    gstBilling: existingRows[0]?.gst_billing ?? false,
    inventoryTracking: existingRows[0]?.inventory_tracking ?? false,
    ...input,
  };
  const { rows } = await query(
    `INSERT INTO salon_settings
       (salon_id, working_days, opening_time, closing_time, total_staff,
        service_chairs, wash_stations, service_rooms, currency,
        invoice_prefix, gst_billing, inventory_tracking)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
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
       updated_at = now()
     RETURNING *`,
    [salon, merged.workingDays, merged.openingTime || null, merged.closingTime || null,
      merged.totalStaff, merged.serviceChairs, merged.washStations, merged.serviceRooms,
      merged.currency, merged.invoicePrefix, merged.gstBilling, merged.inventoryTracking],
  );
  res.json({ business: serializeBusiness(rows[0]) });
}

// PATCH /api/v1/settings/preferences — updates or creates salon_preferences.
async function updatePreferences(req, res) {
  const input = validatePreferences(req.body);
  const salon = salonId(req);
  const current = await ensurePreferences(salon);
  const merged = { ...DEFAULT_PREFERENCES };
  for (const [field, column] of Object.entries(PREF_COLUMN_BY_FIELD)) {
    merged[column] = input[field] !== undefined ? input[field] : current[column];
  }
  const { rows } = await query(
    `UPDATE salon_preferences SET
       default_tax_rate = $2, invoice_terms = $3, receipt_footer = $4,
       email_appointment_reminders = $5, sms_appointment_reminders = $6,
       email_otp_delivery = $7, low_stock_alerts = $8, expiry_alerts = $9,
       payment_reminders = $10, marketing_emails = $11, updated_at = now()
     WHERE salon_id = $1
     RETURNING *`,
    [salon, merged.default_tax_rate, merged.invoice_terms, merged.receipt_footer,
      merged.email_appointment_reminders, merged.sms_appointment_reminders,
      merged.email_otp_delivery, merged.low_stock_alerts, merged.expiry_alerts,
      merged.payment_reminders, merged.marketing_emails],
  );
  res.json({ preferences: serializePreferences(rows[0]) });
}

// POST /api/v1/settings/change-password
async function changePassword(req, res) {
  const { currentPassword, newPassword } = validateChangePassword(req.body);
  const { rows } = await query(
    'SELECT id, password_hash FROM users WHERE id = $1',
    [req.user.id],
  );
  const user = rows[0];
  if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
    throw new ApiError(400, 'Current password is incorrect.', {
      code: 'INVALID_PASSWORD',
      fieldErrors: { currentPassword: 'Current password is incorrect.' },
    });
  }
  const hash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  await query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [hash, user.id]);
  res.json({ message: 'Password updated.' });
}

module.exports = {
  get,
  updateProfile,
  updateBusiness,
  updatePreferences,
  changePassword,
};