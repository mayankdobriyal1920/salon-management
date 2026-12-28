const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const customerPackageController = require('../controllers/customerPackageController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

// T29: customer package purchase / redemption / reversal.
// These are front-desk operations — a receptionist sells a package to a
// customer and redeems sessions as services are delivered.

// Static paths first so they are matched before the :id param routes.
router.post(
  '/purchase',
  requireAuth,
  asyncHandler(customerPackageController.purchase),
);
router.post(
  '/customer-packages/redeem',
  requireAuth,
  asyncHandler(customerPackageController.redeem),
);
router.post(
  '/customer-packages/:id/reverse',
  requireAuth,
  asyncHandler(customerPackageController.reverse),
);
router.get(
  '/customers/:customer_id/packages',
  requireAuth,
  asyncHandler(customerPackageController.listCustomerPackages),
);
router.get(
  '/customer-packages/:id/redemptions',
  requireAuth,
  asyncHandler(customerPackageController.listRedemptions),
);

module.exports = router;
