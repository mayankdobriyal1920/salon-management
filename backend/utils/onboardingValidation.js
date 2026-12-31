const ApiError = require('./ApiError');

const SALON_TYPES = new Set(["Unisex Salon", "Men's Salon", "Women's Salon", "Spa"]);
const CATEGORIES = new Set(["Hair, Beauty & Grooming", "Hair", "Beauty", "Spa"]);
const GST_TYPES = new Set(["Registered (with GST)", "Unregistered"]);
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_SET = new Set(DAYS);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TIME_24_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const TIME_12_RE = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i;
const CURRENCIES = new Map([
  ['INR (₹)', 'INR'], ['INR', 'INR'],
  ['USD ($)', 'USD'], ['USD', 'USD'],
  ['SGD ($)', 'SGD'], ['SGD', 'SGD'],
  ['EUR (€)', 'EUR'], ['EUR', 'EUR'],
]);

function tidy(value) {
  return typeof value === 'string'
    ? value.trim().replace(/[\u2018\u2019]/g, "'")
    : '';
}

function fail(fieldErrors) {
  throw new ApiError(400, 'Validation failed', {
    code: 'VALIDATION_ERROR',
    fieldErrors,
  });
}

function minutes(time24) {
  const [h, m] = time24.split(':').map(Number);
  return h * 60 + m;
}

/** "10:00 AM" -> "10:00", "09:00 PM" -> "21:00". */
function parseDisplayTime(value) {
  const match = TIME_12_RE.exec(tidy(value));
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 1 || hour > 12 || minute > 59) return null;
  const hour24 = (hour % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0);
  return `${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** "21:00" -> "21:00"; rejects invalid 24h values. */
function parseBusinessTime(value) {
  return TIME_24_RE.test(tidy(value)) ? tidy(value) : null;
}

function normalizeCurrency(value) {
  return CURRENCIES.get(tidy(value)) || null;
}

/** Accepts ordered day codes, removes duplicates and rejects unknown days. */
function normalizeDays(value) {
  if (!Array.isArray(value)) return null;
  const days = value.map(tidy);
  if (days.length === 0 || days.some((day) => !DAY_SET.has(day))) return null;
  return DAYS.filter((day) => days.includes(day));
}

/** Accepts [{name, price}] or [string], dedupes by name, validates prices. */
function normalizeServices(value) {
  if (!Array.isArray(value)) return null;
  const seen = new Set();
  const services = [];
  for (const entry of value) {
    let name, price;
    if (typeof entry === 'string') {
      name = tidy(entry);
      price = 0;
    } else if (entry && typeof entry === 'object') {
      name = tidy(entry.name);
      price = Number(entry.price);
      if (!Number.isFinite(price) || price < 0) price = 0;
    } else {
      continue;
    }
    if (!name || name.length > 120 || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    services.push({ name, price });
  }
  return services.length <= 100 ? services : null;
}

function integerField(value, min, max) {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null;
  return value >= min && value <= max ? value : null;
}

/** Optional coordinate from browser geolocation; ignores invalid values. */
function normalizeCoordinate(value, min, max) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) && num >= min && num <= max ? num : null;
}

// `variant` selects which time keys the page sends.
function validateSalonSetup(body = {}, variant = 'salon') {
  const fieldErrors = {};
  const salonName = tidy(body.salonName);
  const salonType = tidy(body.salonType);
  const category = tidy(body.category);
  const gstType = tidy(body.gstType);
  const country = tidy(body.country);
  const state = tidy(body.state);
  const city = tidy(body.city);
  const address = tidy(body.address);
  const pincode = tidy(body.pincode);
  const phone = tidy(body.phone);
  const email = tidy(body.email).toLowerCase();
  const staff = tidy(body.staff);
  const chairs = tidy(body.chairs);
  const workingDays = tidy(body.workingDays);
  const timezone = tidy(body.timezone) || 'Asia/Kolkata';
  const openingRaw = variant === 'salon' ? body.opening : body.openingTime;
  const closingRaw = variant === 'salon' ? body.closing : body.closingTime;
  const openingTime = parseDisplayTime(openingRaw);
  const closingTime = parseDisplayTime(closingRaw);

  if (salonName.length < 2 || salonName.length > 200)
    fieldErrors.salonName = 'Salon name must be 2–200 characters.';
  if (!SALON_TYPES.has(salonType)) fieldErrors.salonType = 'Choose a valid salon type.';
  if (!CATEGORIES.has(category)) fieldErrors.category = 'Choose a valid business category.';
  if (gstType && !GST_TYPES.has(gstType)) fieldErrors.gstType = 'Choose a valid GST type.';
  if (!country || country.length > 120) fieldErrors.country = 'Country is required.';
  if (!state || state.length > 120) fieldErrors.state = 'State is required.';
  if (!city || city.length > 120) fieldErrors.city = 'City is required.';
  if (!address || address.length > 500) fieldErrors.address = 'Full address is required.';
  if (!/^[A-Za-z0-9][A-Za-z0-9 -]{2,11}$/.test(pincode))
    fieldErrors.pincode = 'Enter a valid pincode.';
  if (!/^\d{10}$/.test(phone))
    fieldErrors.phone = 'Enter a valid 10-digit mobile number.';
  if (!EMAIL_RE.test(email) || email.length > 254)
    fieldErrors.email = 'Enter a valid business email.';
  // Staff, chairs, working days and hours are collected in step 2
  // (/onboarding/business-setup). Validate them only if supplied by legacy clients.
  if (staff.length > 40) fieldErrors.staff = 'Number of staff is too long.';
  if (chairs.length > 40) fieldErrors.chairs = 'Number of chairs is too long.';
  if (workingDays.length > 40) fieldErrors.workingDays = 'Working days is too long.';
  if (openingRaw && !openingTime) fieldErrors.openingTime = 'Enter a valid opening time.';
  if (closingRaw && !closingTime) fieldErrors.closingTime = 'Enter a valid closing time.';
  if (openingTime && closingTime && minutes(closingTime) <= minutes(openingTime))
    fieldErrors.closingTime = 'Closing time must be after opening time.';
  if (!/^[A-Za-z0-9_+/-]{3,64}$/.test(timezone))
    fieldErrors.timezone = 'Enter a valid timezone.';

  if (Object.keys(fieldErrors).length) fail(fieldErrors);

  return {
    salonName, salonType, category, gstType: gstType || null,
    country, state, city, address, pincode, phone, email,
    staff, chairs, workingDays, openingTime, closingTime, timezone,
    latitude: normalizeCoordinate(body.latitude, -90, 90),
    longitude: normalizeCoordinate(body.longitude, -180, 180),
  };
}

function validateBusinessSetup(body = {}) {
  const fieldErrors = {};
  const workingDays = normalizeDays(body.workingDays);
  if (!workingDays) fieldErrors.workingDays = 'Select at least one valid working day.';

  const opening = parseBusinessTime(body.opening);
  const closing = parseBusinessTime(body.closing);
  if (!opening) fieldErrors.opening = 'Enter a valid opening time (HH:MM).';
  if (!closing) fieldErrors.closing = 'Enter a valid closing time (HH:MM).';
  if (opening && closing && minutes(closing) <= minutes(opening))
    fieldErrors.closing = 'Closing time must be after opening time.';

  const totalStaff = integerField(body.totalStaff, 1, 10000);
  const serviceChairs = integerField(body.serviceChairs, 1, 10000);
  const washStations = integerField(body.washStations, 0, 10000);
  const serviceRooms = integerField(body.serviceRooms, 0, 10000);
  if (totalStaff === null) fieldErrors.totalStaff = 'Total staff must be a positive whole number.';
  if (serviceChairs === null) fieldErrors.serviceChairs = 'Service chairs must be a positive whole number.';
  if (washStations === null) fieldErrors.washStations = 'Wash stations must be a whole number.';
  if (serviceRooms === null) fieldErrors.serviceRooms = 'Service rooms must be a whole number.';

  const services = normalizeServices(body.services);
  if (services === null) fieldErrors.services = 'Provide up to 100 valid service names.';

  const currency = normalizeCurrency(body.currency);
  if (!currency) fieldErrors.currency = 'Choose a valid currency.';

  const invoicePrefix = tidy(body.invoicePrefix).toUpperCase();
  if (!/^[A-Z0-9]{1,10}$/.test(invoicePrefix))
    fieldErrors.invoicePrefix = 'Prefix must be 1–10 letters or digits.';

  if (typeof body.gstBilling !== 'boolean') fieldErrors.gstBilling = 'Must be true or false.';
  if (typeof body.inventoryTracking !== 'boolean')
    fieldErrors.inventoryTracking = 'Must be true or false.';

  if (Object.keys(fieldErrors).length) fail(fieldErrors);

  return {
    workingDays, opening, closing, totalStaff, serviceChairs,
    washStations, serviceRooms, services, currency, invoicePrefix,
    gstBilling: body.gstBilling, inventoryTracking: body.inventoryTracking,
  };
}

module.exports = {
  parseDisplayTime,
  parseBusinessTime,
  normalizeCurrency,
  normalizeDays,
  normalizeServices,
  validateSalonSetup,
  validateBusinessSetup,
  normalizeCoordinate,
};
