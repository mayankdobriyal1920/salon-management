const { Router } = require('express');

const { requireAuth } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const asyncHandler = require('../utils/asyncHandler');

const healthRoute = require('./health');
const authRoute = require('./auth');
const onboardingRoute = require('./onboarding');
const subscriptionRoute = require('./subscriptions');
const subscriptionController = require('../controllers/subscriptionController');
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
const customerPackageRoute = require('./customerPackages');
const offerRoute = require('./offers');
const messageRoute = require('./messages');
const inventoryRoute = require('./inventory');
const expenseRoute = require('./expenses');
const dayCloseRoute = require('./dayClose');
const settingsRoute = require('./settings');
const reportRoute = require('./reports');
const dashboardRoute = require('./dashboard');
const dataRoute = require('./data');

const router = Router();

router.use('/health', healthRoute);
// Webhook alias matching the URL configured in Paddle Dashboard.
//   https://api.salonstudio.space/v1/webhooks/paddle   (canonical)
//   https://api.salonstudio.space/webhooks/paddle      (legacy alias)
//   https://api.salonstudio.space/api/v1/subscriptions/webhook/paddle  (legacy alias)
router.use('/v1/webhooks', webhookRoute);
router.use('/webhooks', webhookRoute);
// Canonical versioned API (matches the frontend's NEXT_PUBLIC_API_BASE_URL).
// Auth + role-based authorization applied at each mount point. Individual
// `requireAuth` calls inside route files are now redundant (harmless double
// check) but left in place to avoid touching every route file.
router.use('/api/v1/auth', authRoute);
router.use(
  '/api/v1/onboarding',
  requireAuth,
  authorize('settings'),
  onboardingRoute
);
router.get(
  '/api/v1/subscriptions/plans',
  asyncHandler(subscriptionController.getPlans)
);
router.use(
  '/api/v1/subscriptions',
  requireAuth,
  authorize('subscriptions'),
  subscriptionRoute
);
router.use('/api/v1/staff', requireAuth, authorize('staff'), staffRoute);
router.use(
  '/api/v1/services',
  requireAuth,
  authorize('services'),
  serviceRoute
);
router.use(
  '/api/v1/addons',
  requireAuth,
  authorize('addons'),
  addonRoute
);
router.use(
  '/api/v1/bundles',
  requireAuth,
  authorize('bundles'),
  bundleRoute
);
router.use(
  '/api/v1/attendance',
  requireAuth,
  authorize('attendance'),
  attendanceRoute
);
router.use(
  '/api/v1/commission',
  requireAuth,
  authorize('commission'),
  commissionRoute
);
router.use(
  '/api/v1/performance',
  requireAuth,
  authorize('commission'),
  performanceRoute
);
router.use(
  '/api/v1/documents',
  requireAuth,
  authorize('documents'),
  documentRoute
);
router.use(
  '/api/v1/appointments',
  requireAuth,
  authorize('appointments'),
  appointmentRoute
);
router.use(
  '/api/v1/customers',
  requireAuth,
  authorize('customers'),
  customerRoute
);
router.use('/api/v1/bills', requireAuth, authorize('bills'), billRoute);
router.use(
  '/api/v1/packages',
  requireAuth,
  authorize('packages'),
  packageRoute
);
router.use(
  '/api/v1/packages',
  requireAuth,
  authorize('packages'),
  customerPackageRoute
);
router.use('/api/v1/offers', requireAuth, authorize('offers'), offerRoute);
router.use(
  '/api/v1/messages',
  requireAuth,
  authorize('messages'),
  messageRoute
);
router.use(
  '/api/v1/inventory',
  requireAuth,
  authorize('inventory'),
  inventoryRoute
);
router.use(
  '/api/v1/expenses',
  requireAuth,
  authorize('expenses'),
  expenseRoute
);
// T23: day closing is owner-level work (reports group = owner/admin).
router.use(
  '/api/v1/day-close',
  requireAuth,
  authorize('reports'),
  dayCloseRoute
);
router.use(
  '/api/v1/settings',
  requireAuth,
  authorize('settings'),
  settingsRoute
);
router.use(
  '/api/v1/reports',
  requireAuth,
  authorize('reports'),
  reportRoute
);
router.use(
  '/api/v1/dashboard',
  requireAuth,
  authorize('dashboard'),
  dashboardRoute
);
router.use(
  '/api/v1/data',
  requireAuth,
  authorize('reports'),
  dataRoute
);

// Kept for older integrations that call /auth directly.
router.use('/auth', authRoute);

module.exports = router;
