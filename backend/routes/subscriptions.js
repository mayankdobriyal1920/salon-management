const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const subscriptionController = require('../controllers/subscriptionController');
const paddleController = require('../controllers/paddleController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

// Public pricing catalog (signup/pricing page).
router.get('/plans', asyncHandler(subscriptionController.getPlans));

// Paddle calls this with a signed body — no auth, verification is internal.
router.post('/webhook/paddle', asyncHandler(paddleController.webhook));

// Tenant-scoped: the salon comes from the JWT, never the request body.
router.post(
  '/subscribe',
  requireAuth,
  asyncHandler(subscriptionController.subscribe)
);
router.post(
  '/checkout',
  requireAuth,
  asyncHandler(paddleController.createCheckout)
);
router.get(
  '/current',
  requireAuth,
  asyncHandler(subscriptionController.current)
);

module.exports = router;