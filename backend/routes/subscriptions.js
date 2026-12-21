const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const subscriptionController = require('../controllers/subscriptionController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

// Public pricing catalog (signup/pricing page).
router.get('/plans', asyncHandler(subscriptionController.getPlans));

// Tenant-scoped: the salon comes from the JWT, never the request body.
router.post(
  '/subscribe',
  requireAuth,
  asyncHandler(subscriptionController.subscribe)
);
router.get(
  '/current',
  requireAuth,
  asyncHandler(subscriptionController.current)
);

module.exports = router;