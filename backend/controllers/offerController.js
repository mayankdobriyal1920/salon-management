const { pool, query } = require('../db/pool');
const ApiError = require('../utils/ApiError');
const {
  validateCreateOffer,
  validateUpdateOffer,
} = require('../utils/offersValidation');
const { deleteImageByUrl, uploadImage } = require('../utils/storage');

// Offers grant a benefit on services of one category inside a validity
// window. The dashboard status (Active/Scheduled/Expired/Draft) is derived
// from the stored 'active'/'draft' state plus the dates, so it is always
// consistent with the calendar without a cron job.

function salonId(req) {
  return req.user.salon_id;
}

const num = (value) => Number(value ?? 0);

// Dates are rendered as YYYY-MM-DD in SQL to avoid any driver/timezone drift.
const OFFER_COLUMNS = `
  o.id, o.name, o.offer_code, o.description, o.offer_type, o.service_category,
  o.benefit_type, o.benefit_value, o.apply_to_all_services,
  to_char(o.start_date, 'YYYY-MM-DD') AS start_date,
  to_char(o.end_date, 'YYYY-MM-DD') AS end_date,
  o.redemption_limit, o.per_customer_limit, o.audience,
  o.show_online_booking, o.show_pos_billing, o.schedule_for_later,
  o.status, o.is_featured, o.redemptions, o.revenue, o.image_url, o.created_at`;

const OFFER_SELECT_SQL = `
  SELECT ${OFFER_COLUMNS}
    FROM offers o`;

/** "25% OFF" / "₹200 OFF" / "₹999 Combo" / "Buy 2, Get 1 Free". */
function offerValueLabel(benefitType, value) {
  const amount = Number.isInteger(value) ? value : Number(value.toFixed(2));
  if (benefitType === 'percentage') return `${amount}% OFF`;
  if (benefitType === 'flat') return `₹${amount} OFF`;
  if (benefitType === 'combo') return `₹${amount} Combo`;
  return `Buy ${amount}, Get 1 Free`;
}

/** Today as YYYY-MM-DD (UTC) — matches the stored date strings. */
function today() {
  return new Date().toISOString().slice(0, 10);
}

function displayStatus(row, day = today()) {
  if (row.status === 'draft') return 'Draft';
  if (row.end_date < day) return 'Expired';
  if (row.start_date > day) return 'Scheduled';
  return 'Active';
}

function serializeOffer(row) {
  return {
    id: String(row.id),
    code: row.offer_code,
    name: row.name,
    description: row.description,
    offerType: row.offer_type,
    serviceCategory: row.service_category,
    benefitType: row.benefit_type,
    benefitValue: num(row.benefit_value),
    offerValue: offerValueLabel(row.benefit_type, num(row.benefit_value)),
    applyToAllServices: row.apply_to_all_services,
    startDate: row.start_date,
    endDate: row.end_date,
    redemptionLimit: row.redemption_limit,
    perCustomerLimit: row.per_customer_limit,
    audience: row.audience,
    showOnlineBooking: row.show_online_booking,
    showPosBilling: row.show_pos_billing,
    scheduleForLater: row.schedule_for_later,
    // Stored state plus the calendar-derived label shown in the UI.
    status: row.status,
    displayStatus: displayStatus(row),
    featured: row.is_featured,
    redemptions: row.redemptions,
    revenue: num(row.revenue),
    imageUrl: row.image_url,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ''),
  };
}

/** GET /api/v1/offers — every offer for the salon, newest first. */
async function list(req, res) {
  const { rows } = await query(
    `${OFFER_SELECT_SQL} WHERE o.salon_id = $1 ORDER BY o.created_at DESC, o.id DESC`,
    [salonId(req)],
  );
  const offers = rows.map(serializeOffer);
  // The dashboard's featured strip needs something to show even before any
  // offer is explicitly flagged: fall back to the 4 newest live offers.
  if (!offers.some((offer) => offer.featured)) {
    offers
      .filter((offer) => offer.displayStatus === 'Active' || offer.displayStatus === 'Scheduled')
      .slice(0, 4)
      .forEach((offer) => { offer.featured = true; });
  }
  res.json({ offers });
}

// POST /api/v1/offers — multipart: name, offerCode, offerType, serviceCategory,
// description, benefitType, benefitValue, applyToAllServices, startDate,
// endDate, redemptionLimit ('' = no limit), perCustomerLimit, audience,
// showOnlineBooking, showPosBilling, scheduleForLater, status + optional
// `image` (uploaded to R2, like services/packages).
async function create(req, res) {
  const input = validateCreateOffer(req.body);
  const salon = salonId(req);

  let imageUrl = null;
  if (req.file) {
    imageUrl = await uploadImage({
      folder: 'offers',
      salonId: salon,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
    });
  }

  let offerId;
  try {
    const inserted = await query(
      `INSERT INTO offers
         (salon_id, name, offer_code, description, offer_type, service_category,
          benefit_type, benefit_value, apply_to_all_services,
          start_date, end_date, redemption_limit, per_customer_limit, audience,
          show_online_booking, show_pos_billing, schedule_for_later,
          status, image_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
       RETURNING id`,
      [salon, input.name, input.offerCode, input.description, input.offerType,
        input.serviceCategory, input.benefitType, input.benefitValue,
        input.applyToAllServices, input.startDate, input.endDate,
        input.redemptionLimit, input.perCustomerLimit, input.audience,
        input.showOnlineBooking, input.showPosBilling, input.scheduleForLater,
        input.status, imageUrl],
    );
    offerId = inserted.rows[0].id;
  } catch (err) {
    if (err.code === '23505') {
      const message = 'An offer with this code already exists.';
      throw new ApiError(409, message, {
        code: 'OFFER_CODE_IN_USE',
        fieldErrors: { offerCode: message },
      });
    }
    throw err;
  }

  const { rows } = await query(
    `${OFFER_SELECT_SQL} WHERE o.salon_id = $1 AND o.id = $2`,
    [salon, offerId],
  );
  res.status(201).json({ offer: serializeOffer(rows[0]) });
}

// PATCH /api/v1/offers/:id — partial edit. A new image replaces the old one
// in R2; `removeImage=true` clears it. Absent fields keep current values.
async function update(req, res) {
  const offerId = Number(req.params.id);
  if (!Number.isInteger(offerId) || offerId <= 0) {
    throw new ApiError(400, 'Invalid offer id.', { code: 'INVALID_OFFER_ID' });
  }
  const salon = salonId(req);
  const patch = validateUpdateOffer(req.body);

  const { rows: existingRows } = await query(
    'SELECT id, image_url FROM offers WHERE id = $1 AND salon_id = $2',
    [offerId, salon],
  );
  const existing = existingRows[0];
  if (!existing) {
    throw new ApiError(404, 'Offer not found.', { code: 'OFFER_NOT_FOUND' });
  }

  const COLUMN_BY_FIELD = {
    name: 'name',
    offerCode: 'offer_code',
    description: 'description',
    offerType: 'offer_type',
    serviceCategory: 'service_category',
    benefitType: 'benefit_type',
    benefitValue: 'benefit_value',
    applyToAllServices: 'apply_to_all_services',
    startDate: 'start_date',
    endDate: 'end_date',
    redemptionLimit: 'redemption_limit',
    perCustomerLimit: 'per_customer_limit',
    audience: 'audience',
    showOnlineBooking: 'show_online_booking',
    showPosBilling: 'show_pos_billing',
    scheduleForLater: 'schedule_for_later',
    status: 'status',
  };

  const sets = [];
  const values = [];
  for (const [field, column] of Object.entries(COLUMN_BY_FIELD)) {
    if (patch[field] !== undefined) {
      values.push(patch[field]);
      sets.push(`${column} = $${values.length}`);
    }
  }

  let newImageUrl;
  if (req.file) {
    newImageUrl = await uploadImage({
      folder: 'offers',
      salonId: salon,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
    });
    values.push(newImageUrl);
    sets.push(`image_url = $${values.length}`);
  } else if (patch.removeImage && existing.image_url) {
    values.push(null);
    sets.push(`image_url = $${values.length}`);
  }

  if (!sets.length) {
    return res.json({ offer: await fetchOffer(salon, offerId) });
  }

  values.push(offerId, salon);
  try {
    await query(
      `UPDATE offers SET ${sets.join(', ')}, updated_at = now()
        WHERE id = $${values.length - 1} AND salon_id = $${values.length}`,
      values,
    );
  } catch (err) {
    if (err.code === '23505') {
      const message = 'An offer with this code already exists.';
      throw new ApiError(409, message, {
        code: 'OFFER_CODE_IN_USE',
        fieldErrors: { offerCode: message },
      });
    }
    throw err;
  }

  // The old image is only removed once the row safely points elsewhere.
  if (newImageUrl && existing.image_url) {
    await deleteImageByUrl(existing.image_url).catch(() => {});
  } else if (patch.removeImage && existing.image_url) {
    await deleteImageByUrl(existing.image_url).catch(() => {});
  }

  res.json({ offer: await fetchOffer(salon, offerId) });
}

/** Fetch one offer after a write. */
async function fetchOffer(salon, offerId) {
  const { rows } = await query(
    `${OFFER_SELECT_SQL} WHERE o.salon_id = $1 AND o.id = $2`,
    [salon, offerId],
  );
  return serializeOffer(rows[0]);
}

/** DELETE /api/v1/offers/:id */
async function remove(req, res) {
  const offerId = Number(req.params.id);
  if (!Number.isInteger(offerId) || offerId <= 0) {
    throw new ApiError(400, 'Invalid offer id.', { code: 'INVALID_OFFER_ID' });
  }
  const salon = salonId(req);
  const { rows: existing } = await query(
    'SELECT image_url FROM offers WHERE id = $1 AND salon_id = $2',
    [offerId, salon],
  );
  if (!existing[0]) {
    throw new ApiError(404, 'Offer not found.', { code: 'OFFER_NOT_FOUND' });
  }
  await query('DELETE FROM offers WHERE id = $1 AND salon_id = $2', [offerId, salon]);
  if (existing[0].image_url) await deleteImageByUrl(existing[0].image_url).catch(() => {});
  res.json({ message: 'Offer deleted.' });
}

module.exports = { list, create, update, remove };