const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const rosterController = require('../controllers/rosterController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

// Tenant-scoped by the JWT's salon claim.
router.get('/', requireAuth, asyncHandler(rosterController.get));
router.post('/shifts', requireAuth, asyncHandler(rosterController.createShift));
router.patch('/shifts/:id', requireAuth, asyncHandler(rosterController.updateShift));
router.delete('/shifts/:id', requireAuth, asyncHandler(rosterController.removeShift));
router.patch('/rules', requireAuth, asyncHandler(rosterController.updateRules));
router.post('/assignments', requireAuth, asyncHandler(rosterController.saveAssignments));

module.exports = router;