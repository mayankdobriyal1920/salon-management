const { Router } = require('express');

const healthRoute = require('./health');
const authRoute = require('./auth');
const onboardingRoute = require('./onboarding');
const subscriptionRoute = require('./subscriptions');
const webhookRoute = require('./webhooks');
const staffRoute = require('./staff');
const serviceRoute = require('./services');
const addonRoute = require('./addons');
const bundleRoute = require('./bundles');
const attendanceRoute = require('./attendance');
const commissionRoute = require('./commission');
const performanceRoute = require('./performance');
const documentRoute = require('./documents');
const appointmentRoute = require('./appointments');
const customerRoute = require('./customers');
const billRoute = require('./bills');
const packageRoute = require('./packages');
const offerRoute = require('./offers');
const inventoryRoute = require('./inventory');
const expenseRoute = require('./expenses');
const settingsRoute = require('./settings');
const reportRoute = require('./reports');
const dashboardRoute = require('./dashboard');

const router = Router();

router.use('/health', healthRoute);
// Webhook alias matching the URL configured in Paddle Dashboard.
router.use('/webhooks', webhookRoute);
// Canonical versioned API (matches the frontend's NEXT_PUBLIC_API_BASE_URL).
router.use('/api/v1/auth', authRoute);
router.use('/api/v1/onboarding', onboardingRoute);
router.use('/api/v1/subscriptions', subscriptionRoute);
router.use('/api/v1/staff', staffRoute);
router.use('/api/v1/services', serviceRoute);
router.use('/api/v1/addons', addonRoute);
router.use('/api/v1/bundles', bundleRoute);
router.use('/api/v1/attendance', attendanceRoute);
router.use('/api/v1/commission', commissionRoute);
router.use('/api/v1/performance', performanceRoute);
router.use('/api/v1/documents', documentRoute);
router.use('/api/v1/appointments', appointmentRoute);
router.use('/api/v1/customers', customerRoute);
router.use('/api/v1/bills', billRoute);
router.use('/api/v1/packages', packageRoute);
router.use('/api/v1/offers', offerRoute);
router.use('/api/v1/inventory', inventoryRoute);
router.use('/api/v1/expenses', expenseRoute);
router.use('/api/v1/settings', settingsRoute);
router.use('/api/v1/reports', reportRoute);
router.use('/api/v1/dashboard', dashboardRoute);
// Kept for older integrations that call /auth directly.
router.use('/auth', authRoute);

module.exports = router;
