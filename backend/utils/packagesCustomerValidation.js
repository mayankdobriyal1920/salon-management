// Validation for T29 customer package purchase / redeem / reverse (JSON bodies).
const { fail } = require('./servicesValidation');

const STATUSES = ['active', 'expired', 'completed'];
const REFERENCE_TYPES = ['appointment', 'bill'];

function str(body, key) {
  return typeof body[key] === 'string' ? body[key].trim() : '';
}

/** Validate POST /api/v1/packages/purchase — { customer_id, package_id, expiry_date? }. */
function validatePackagePurchase(body = {}) {
  const fieldErrors = {};

  const customerId = Number(body.customer_id);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    fieldErrors.customer_id = 'Choose a valid customer.';
  }

  const packageId = Number(body.package_id);
  if (!Number.isInteger(packageId) || packageId <= 0) {
    fieldErrors.package_id = 'Choose a valid package.';
  }

  let expiryDate = null;
  if (body.expiry_date !== undefined && body.expiry_date !== null && body.expiry_date !== '') {
    const raw = str(body, 'expiry_date');
    const dateRe = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRe.test(raw)) {
      fieldErrors.expiry_date = 'Enter a valid expiry date.';
    } else {
      expiryDate = raw;
    }
  }

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { customerId, packageId, expiryDate };
}

/** Validate POST /api/v1/packages/:id/redeem — { customer_package_id, sessions_used, reference_type, reference_id }. */
function validatePackageRedeem(body = {}) {
  const fieldErrors = {};

  const customerPackageId = Number(body.customer_package_id);
  if (!Number.isInteger(customerPackageId) || customerPackageId <= 0) {
    fieldErrors.customer_package_id = 'Choose a valid customer package.';
  }

  const sessionsUsed = Number(body.sessions_used);
  if (!Number.isInteger(sessionsUsed) || sessionsUsed < 1) {
    fieldErrors.sessions_used = 'Enter the sessions used (1 or more).';
  }

  const referenceType = str(body, 'reference_type');
  if (!REFERENCE_TYPES.includes(referenceType)) {
    fieldErrors.reference_type = 'Choose appointment or bill.';
  }

  const referenceId = Number(body.reference_id);
  if (!Number.isInteger(referenceId) || referenceId <= 0) {
    fieldErrors.reference_id = 'Enter a valid reference id.';
  }

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { customerPackageId, sessionsUsed, referenceType, referenceId };
}

/** Validate POST /api/v1/packages/:id/reverse — { sessions_used, reason? }.
 *
 * customer_package_id comes from the URL param, not the body. */
function validatePackageReverse(body = {}) {
  const fieldErrors = {};

  const sessionsUsed = Number(body.sessions_used);
  if (!Number.isInteger(sessionsUsed) || sessionsUsed < 1) {
    fieldErrors.sessions_used = 'Enter the sessions to restore (1 or more).';
  }

  const reason = str(body, 'reason') || null;

  if (Object.keys(fieldErrors).length) fail(fieldErrors);
  return { sessionsUsed, reason };
}

module.exports = {
  validatePackagePurchase,
  validatePackageRedeem,
  validatePackageReverse,
};