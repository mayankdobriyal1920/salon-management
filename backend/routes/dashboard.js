const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const dashboardController = require('../controllers/dashboardController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

router.get('/', requireAuth, asyncHandler(dashboardController.get));

module.exports = router;