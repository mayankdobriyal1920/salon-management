const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const commissionController = require('../controllers/commissionController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

router.get('/', requireAuth, asyncHandler(commissionController.get));
router.post('/plans', requireAuth, asyncHandler(commissionController.createPlan));
router.patch('/plans/:id', requireAuth, asyncHandler(commissionController.updatePlan));
router.delete('/plans/:id', requireAuth, asyncHandler(commissionController.deletePlan));
router.patch('/rules/:planId', requireAuth, asyncHandler(commissionController.updateRules));
router.patch('/targets', requireAuth, asyncHandler(commissionController.updateTargets));
router.post('/earnings', requireAuth, asyncHandler(commissionController.saveEarnings));
router.post('/pools', requireAuth, asyncHandler(commissionController.createPool));
router.post('/reversals', requireAuth, asyncHandler(commissionController.createReversal));
router.post('/payouts', requireAuth, asyncHandler(commissionController.createPayout));

module.exports = router;
