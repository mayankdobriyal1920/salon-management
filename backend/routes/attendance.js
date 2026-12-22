const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const attendanceController = require('../controllers/attendanceController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

// Tenant-scoped by the JWT's salon claim.
router.get('/', requireAuth, asyncHandler(attendanceController.list));
router.post('/', requireAuth, asyncHandler(attendanceController.mark));

module.exports = router;