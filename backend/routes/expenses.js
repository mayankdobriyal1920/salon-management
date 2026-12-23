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
router.delete('/:id', requireAuth, asyncHandler(expenseController.remove));

module.exports = router;