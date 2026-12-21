const { Router } = require('express');

const healthRoute = require('./health');
const authRoute = require('./auth');
const onboardingRoute = require('./onboarding');
const subscriptionRoute = require('./subscriptions');

const router = Router();

router.use('/health', healthRoute);
// Canonical versioned API (matches the frontend's NEXT_PUBLIC_API_BASE_URL).
router.use('/api/v1/auth', authRoute);
router.use('/api/v1/onboarding', onboardingRoute);
router.use('/api/v1/subscriptions', subscriptionRoute);
// Kept for older integrations that call /auth directly.
router.use('/auth', authRoute);

// Mount future resource routers here, e.g.:
// router.use('/api/v1/customers', customerRoute);

module.exports = router;
