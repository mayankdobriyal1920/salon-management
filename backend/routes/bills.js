const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const billController = require('../controllers/billController');
const billRefundController = require('../controllers/billRefundController');
const { requireAuth } = require('../middleware/auth');
const { authorizeRoute } = require('../middleware/authorize');

const router = Router();

// Order matters: static paths (/holds) must be declared before /:id.
router.get('/', requireAuth, asyncHandler(billController.list));
router.get('/holds', requireAuth, asyncHandler(billController.listHolds));
router.get('/:id', requireAuth, asyncHandler(billController.getById));
router.get('/:id/receipt', requireAuth, asyncHandler(billController.receipt));

// T21 refunds — reading belongs to the bills group (receptionists can see
// refund status); requesting/resolving refunds moves money and is
// owner/admin-only (refunds permission group).
router.get('/:id/refunds', requireAuth, asyncHandler(billRefundController.listRefunds));
router.post(
  '/:id/refunds',
  requireAuth,
  authorizeRoute('refunds'),
  asyncHandler(billRefundController.createRefund),
);
router.post(
  '/:id/refunds/:refundId/resolve',
  requireAuth,
  authorizeRoute('refunds'),
  asyncHandler(billRefundController.resolveRefund),
);

router.post('/', requireAuth, asyncHandler(billController.create));
router.post('/holds', requireAuth, asyncHandler(billController.hold));
router.put('/holds/:id', requireAuth, asyncHandler(billController.updateHold));
router.post('/:id/finalize', requireAuth, asyncHandler(billController.finalizeHold));
router.post('/:id/payments', requireAuth, asyncHandler(billController.recordPayment));
router.post('/:id/payments/:paymentId/confirm', requireAuth, asyncHandler(billController.confirmPayment));
router.post('/:id/payments/:paymentId/fail', requireAuth, asyncHandler(billController.failPayment));

router.delete('/:id', requireAuth, asyncHandler(billController.remove));

module.exports = router;