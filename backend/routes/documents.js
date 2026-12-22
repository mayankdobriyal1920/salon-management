const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const documentController = require('../controllers/documentController');
const { requireAuth } = require('../middleware/auth');
const { documentUpload } = require('../utils/photoUpload');

const router = Router();

// Tenant-scoped by the JWT's salon claim.
router.get('/', requireAuth, asyncHandler(documentController.list));
router.post(
  '/',
  requireAuth,
  documentUpload('file'),
  asyncHandler(documentController.create)
);
router.post('/folders', requireAuth, asyncHandler(documentController.createFolder));
router.delete('/folders/:id', requireAuth, asyncHandler(documentController.removeFolder));
router.patch(
  '/:id',
  requireAuth,
  documentUpload('file'),
  asyncHandler(documentController.update)
);
router.delete('/:id', requireAuth, asyncHandler(documentController.remove));

module.exports = router;