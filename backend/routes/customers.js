const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const customerController = require('../controllers/customerController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

router.get('/', requireAuth, asyncHandler(customerController.list));
router.get('/:id', requireAuth, asyncHandler(customerController.detail));
router.delete('/:id', requireAuth, asyncHandler(customerController.remove));

module.exports = router;