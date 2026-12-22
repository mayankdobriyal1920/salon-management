const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const billController = require('../controllers/billController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

router.get('/', requireAuth, asyncHandler(billController.list));
router.post('/', requireAuth, asyncHandler(billController.create));
router.delete('/:id', requireAuth, asyncHandler(billController.remove));

module.exports = router;