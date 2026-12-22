// Validation for /api/v1/performance (JSON bodies).
const { fail } = require('./servicesValidation');

const PERIOD_RE = /^\d{4}-\d{2}$/;
const COLORS = ['violet', 'blue', 'green', 'amber', 'pink'];

function str(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function validateRecords(body = {}) {
  const fieldErrors = {};
  const period = str(body.period);
  if (!PERIOD_RE.test(period)) fieldErrors.period = 'Choose a valid period.';
  const rows = body.records;
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 200) {
    fail({ records: 'Provide at least one performance record.' });
  }

  const records = [];
  for (const row of rows) {
    const staffId = Number(row?.staffId);
    if (!Number.isInteger(staffId) || staffId <= 0) {
      fieldErrors.records = 'Invalid staff selection.';
      break;
    }
    const numeric = (key, min, max) => {
      const raw = row[key];
      if (raw === undefined || raw === null || raw === '') return 0;
      const value = Number(raw);
      if (!Number.isFinite(value) || value < min || (max !== undefined && value > max)) {
        fieldErrors.records = `Invalid ${key} value.`;
        return 0;
      }
      return value;
    };
    records.push({
      staffId,
      revenue: numeric('revenue', 0),
      services: numeric('services', 0),
      packages: numeric('packages', 0),
      score: numeric('score', 0, 100),
      target: numeric('target', 0),
      rating: numeric('rating', 0, 5),
    });
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { period, records };
}

function validateSummary(body = {}) {
  const fieldErrors = {};
  const period = str(body.period);
  if (period && !PERIOD_RE.test(period)) fieldErrors.period = 'Choose a valid period.';

  let categorySplit = null;
  if ('categorySplit' in body) {
    if (!Array.isArray(body.categorySplit) || body.categorySplit.length > 10) {
      fieldErrors.categorySplit = 'Invalid category split.';
    } else {
      categorySplit = [];
      for (const item of body.categorySplit) {
        const share = Number(item?.share);
        const label = str(item?.label);
        const color = str(item?.color);
        if (!label || label.length > 60 || !Number.isFinite(share) || share < 0 || share > 100 || !COLORS.includes(color)) {
          fieldErrors.categorySplit = 'Invalid category split.';
          break;
        }
        categorySplit.push({ label, share, color });
      }
    }
  }

  let trend = null;
  if ('trend' in body) {
    if (!Array.isArray(body.trend) || body.trend.length > 40) {
      fieldErrors.trend = 'Invalid trend data.';
    } else {
      trend = [];
      for (const item of body.trend) {
        const label = str(item?.label);
        const revenue = Number(item?.revenue);
        const services = Number(item?.services);
        if (!label || label.length > 20 || !Number.isFinite(revenue) || revenue < 0 || !Number.isFinite(services) || services < 0) {
          fieldErrors.trend = 'Invalid trend data.';
          break;
        }
        trend.push({ label, revenue, services });
      }
    }
  }

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  const patch = {};
  if (period) patch.period = period;
  if (categorySplit !== null) patch.categorySplit = categorySplit;
  if (trend !== null) patch.trend = trend;
  return patch;
}

module.exports = { validateRecords, validateSummary };
