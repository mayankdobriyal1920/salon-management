const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const performanceController = require('../controllers/performanceController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

router.get('/', requireAuth, asyncHandler(performanceController.get));
router.post('/records', requireAuth, asyncHandler(performanceController.saveRecords));
router.patch('/records/:staffId', requireAuth, asyncHandler(performanceController.updateRecord));
router.patch('/summary', requireAuth, asyncHandler(performanceController.updateSummary));

module.exports = router;