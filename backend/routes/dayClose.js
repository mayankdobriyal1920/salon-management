const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const dayCloseController = require('../controllers/dayCloseController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

// Day closing is owner-level work; the mount applies authorize('reports')
// (owner/admin/super_admin) — receptionists cannot close or reopen a day.
router.get('/preview', requireAuth, asyncHandler(dayCloseController.preview));
router.get('/history', requireAuth, asyncHandler(dayCloseController.history));
router.post('/close', requireAuth, asyncHandler(dayCloseController.close));
router.post('/:id/reopen', requireAuth, asyncHandler(dayCloseController.reopen));

module.exports = router;