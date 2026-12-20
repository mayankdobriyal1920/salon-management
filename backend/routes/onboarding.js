const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const onboardingController = require('../controllers/onboardingController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

// Every onboarding route is tenant-scoped by the JWT's salon claim.
router.post('/salon', requireAuth, asyncHandler(onboardingController.saveSalon));
router.post(
  '/salon-setup',
  requireAuth,
  asyncHandler(onboardingController.saveSalonSetup)
);
router.post(
  '/business-setup',
  requireAuth,
  asyncHandler(onboardingController.saveBusinessSetup)
);
router.get('/status', requireAuth, asyncHandler(onboardingController.status));

module.exports = router;
