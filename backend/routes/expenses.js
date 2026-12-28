const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const expenseController = require('../controllers/expenseController');
const { requireAuth } = require('../middleware/auth');
const { fieldsOnly } = require('../utils/photoUpload');

const router = Router();

// Tenant-scoped by the JWT's salon claim.
router.get('/', requireAuth, asyncHandler(expenseController.list));
router.post('/', requireAuth, fieldsOnly(), asyncHandler(expenseController.create));
router.patch('/:id', requireAuth, fieldsOnly(), asyncHandler(expenseController.update));
// T22: correction-based undo — cancelled entries keep the audit trail.
router.post('/:id/cancel', requireAuth, fieldsOnly(), asyncHandler(expenseController.cancel));
router.delete('/:id', requireAuth, asyncHandler(expenseController.remove));

module.exports = router;