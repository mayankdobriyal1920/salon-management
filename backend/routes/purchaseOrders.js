const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const purchaseOrderController = require('../controllers/purchaseOrderController');
const { requireAuth } = require('../middleware/auth');
const { fieldsOnly } = require('../utils/photoUpload');

const router = Router();

// Tenant-scoped by the JWT's salon claim.
router.get('/', requireAuth, asyncHandler(purchaseOrderController.list));
router.post('/', requireAuth, fieldsOnly(), asyncHandler(purchaseOrderController.create));
router.patch('/:id', requireAuth, fieldsOnly(), asyncHandler(purchaseOrderController.update));
router.post('/:id/receive', requireAuth, asyncHandler(purchaseOrderController.receive));
router.delete('/:id', requireAuth, asyncHandler(purchaseOrderController.remove));

module.exports = router;