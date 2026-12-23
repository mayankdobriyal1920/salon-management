const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const supplierController = require('../controllers/supplierController');
const { requireAuth } = require('../middleware/auth');
const { documentUpload } = require('../utils/photoUpload');

const router = Router();

// Tenant-scoped by the JWT's salon claim.
router.get('/', requireAuth, asyncHandler(supplierController.list));
router.post(
  '/',
  requireAuth,
  documentUpload('attachment'),
  asyncHandler(supplierController.create)
);
router.patch(
  '/:id',
  requireAuth,
  documentUpload('attachment'),
  asyncHandler(supplierController.update)
);
router.delete('/:id', requireAuth, asyncHandler(supplierController.remove));

module.exports = router;