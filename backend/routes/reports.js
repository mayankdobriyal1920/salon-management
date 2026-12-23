const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const reportController = require('../controllers/reportController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

// Tenant-scoped by the JWT's salon claim.
router.get('/', requireAuth, asyncHandler(reportController.get));

module.exports = router;