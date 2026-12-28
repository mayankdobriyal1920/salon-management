// Validation for /api/v1/commission (JSON bodies).
const { fail } = require('./servicesValidation');

const ICONS = ['service', 'product', 'package', 'incentive'];
const TYPES = ['percentage_service', 'flat_amount', 'percentage_product'];
const APPLY_TO = ['services_all', 'services_selected', 'products'];
const PERIOD_RE = /^\d{4}-\d{2}$/;

function str(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function number(body, key, { min = 0, max, label }) {
  const raw = body[key];
  if (raw === undefined || raw === null || raw === '') return 0;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || (max !== undefined && value > max)) {
    fail({ [key]: `Enter a valid ${label}.` });
  }
  return value;
}

function validatePlan(body = {}) {
  const fieldErrors = {};
  const name = str(body.name);
  if (!name || name.length > 100) fieldErrors.name = 'Enter a plan name (up to 100 characters).';
  const hint = str(body.hint).slice(0, 120);
  const icon = str(body.icon) || 'service';
  if (!ICONS.includes(icon)) fieldErrors.icon = 'Choose a valid plan icon.';
  const active = body.active === undefined ? true : body.active === true;
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { name, hint, icon, active };
}

function validateRules(body = {}) {
  const fieldErrors = {};
  const patch = {};
  for (const key of ['active', 'tiered']) {
    if (key in body) patch[key] = body[key] === true;
  }
  if ('type' in body) {
    patch.type = str(body.type);
    if (!TYPES.includes(patch.type)) fieldErrors.type = 'Choose a valid commission type.';
  }
  if ('applyTo' in body) {
    patch.applyTo = str(body.applyTo);
    if (!APPLY_TO.includes(patch.applyTo)) fieldErrors.applyTo = 'Choose a valid apply-to option.';
  }
  if ('rate' in body) {
    const value = Number(body.rate);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      fieldErrors.rate = 'Enter a rate between 0 and 100.';
    } else patch.rate = value;
  }
  if ('tiers' in body) {
    if (!Array.isArray(body.tiers) || body.tiers.length > 20) {
      fieldErrors.tiers = 'Invalid tier list.';
    } else {
      const tiers = [];
      for (const tier of body.tiers) {
        const rate = Number(tier?.rate);
        if (!tier || !str(tier.label) || !Number.isFinite(rate) || rate < 0 || rate > 100) {
          fieldErrors.tiers = 'Invalid tier list.';
          break;
        }
        tiers.push({ label: str(tier.label), rate });
      }
      if (!fieldErrors.tiers) patch.tiers = tiers;
    }
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return patch;
}

function validateEarnings(body = {}) {
  const fieldErrors = {};
  const period = str(body.period);
  if (!PERIOD_RE.test(period)) fieldErrors.period = 'Choose a valid period.';
  const rows = body.earnings;
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 200) {
    fail({ earnings: 'Select at least one staff member.' });
  }
  const earnings = [];
  for (const row of rows) {
    const staffId = Number(row?.staffId);
    if (!Number.isInteger(staffId) || staffId <= 0) {
      fieldErrors.earnings = 'Invalid staff selection.';
      break;
    }
    earnings.push({
      staffId,
      services: number(row, 'services', { label: 'service sales' }),
      products: number(row, 'products', { label: 'product sales' }),
      packages: number(row, 'packages', { label: 'package sales' }),
      commission: number(row, 'commission', { label: 'commission' }),
      incentive: number(row, 'incentive', { label: 'incentive' }),
    });
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { period, earnings };
}

function validateTargets(body = {}) {
  const fieldErrors = {};
  const period = str(body.period) || new Date().toISOString().slice(0, 7);
  if (!PERIOD_RE.test(period)) fieldErrors.period = 'Choose a valid period.';
  const target = Number(body.target);
  const achieved = Number(body.achieved);
  if (!Number.isFinite(target) || target < 0) fieldErrors.target = 'Enter a valid target.';
  if (!Number.isFinite(achieved) || achieved < 0) fieldErrors.achieved = 'Enter a valid achieved amount.';
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { period, target, achieved };
}

function validatePool(body = {}) {
  const fieldErrors = {};
  const period = str(body.period);
  if (!PERIOD_RE.test(period)) fieldErrors.period = 'Choose a valid period.';
  const totalAmount = Number(body.total_amount);
  if (!Number.isFinite(totalAmount) || totalAmount < 0) {
    fieldErrors.total_amount = 'Enter a valid pool amount.';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { period, total_amount: totalAmount };
}

function validateReversal(body = {}) {
  const fieldErrors = {};
  const staffId = Number(body.staffId);
  if (!Number.isInteger(staffId) || staffId <= 0) {
    fieldErrors.staffId = 'Choose a staff member.';
  }
  const period = str(body.period);
  if (!PERIOD_RE.test(period)) fieldErrors.period = 'Choose a valid period.';
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    fieldErrors.amount = 'Enter a valid reversal amount.';
  }
  const reason = str(body.reason) || null;
  const referenceType = str(body.referenceType) || 'bill';
  if (!['bill', 'refund'].includes(referenceType)) {
    fieldErrors.referenceType = 'Choose bill or refund.';
  }
  const referenceId = Number(body.referenceId);
  if (!Number.isInteger(referenceId) || referenceId <= 0) {
    fieldErrors.referenceId = 'Choose a valid reference.';
  }
  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { staffId, period, amount, reason, referenceType, referenceId };
}

module.exports = {
  validatePlan,
  validateRules,
  validateEarnings,
  validateTargets,
  validatePool,
  validateReversal,
};
