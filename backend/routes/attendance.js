const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const attendanceController = require('../controllers/attendanceController');
const { requireAuth } = require('../middleware/auth');
const { authorizeRoute } = require('../middleware/authorize');

const router = Router();

// Tenant-scoped by the JWT's salon claim.
router.get('/', requireAuth, asyncHandler(attendanceController.list));
router.post('/', requireAuth, asyncHandler(attendanceController.mark));

// T27: one-tap actions (check-in / break / check-out) with duplicate guards.
router.post('/action', requireAuth, asyncHandler(attendanceController.action));

// T27: CSV export — same records as the daily view.
router.get('/export', requireAuth, asyncHandler(attendanceController.exportCsv));

// T27: leave (roster exceptions) + reassignment flags.
router.get('/leave', requireAuth, asyncHandler(attendanceController.listLeave));
router.post('/leave', requireAuth, asyncHandler(attendanceController.createLeave));
router.delete('/leave/:id', requireAuth, asyncHandler(attendanceController.removeLeave));

// T27: authorised corrections — owner/admin only, reason recorded.
router.patch(
  '/:id/correction',
  requireAuth,
  authorizeRoute('attendance_corrections'),
  asyncHandler(attendanceController.correct),
);

module.exports = router;