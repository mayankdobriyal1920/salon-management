const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const billController = require('../controllers/billController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

// Order matters: static paths (/holds) must be declared before /:id.
router.get('/', requireAuth, asyncHandler(billController.list));
router.get('/holds', requireAuth, asyncHandler(billController.listHolds));
router.get('/:id', requireAuth, asyncHandler(billController.getById));
router.get('/:id/receipt', requireAuth, asyncHandler(billController.receipt));

router.post('/', requireAuth, asyncHandler(billController.create));
router.post('/holds', requireAuth, asyncHandler(billController.hold));
router.put('/holds/:id', requireAuth, asyncHandler(billController.updateHold));
router.post('/:id/finalize', requireAuth, asyncHandler(billController.finalizeHold));
router.post('/:id/payments', requireAuth, asyncHandler(billController.recordPayment));
router.post('/:id/payments/:paymentId/confirm', requireAuth, asyncHandler(billController.confirmPayment));
router.post('/:id/payments/:paymentId/fail', requireAuth, asyncHandler(billController.failPayment));

router.delete('/:id', requireAuth, asyncHandler(billController.remove));

module.exports = router;