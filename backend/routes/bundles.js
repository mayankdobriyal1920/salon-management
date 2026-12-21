const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const bundleController = require('../controllers/bundleController');
const { requireAuth } = require('../middleware/auth');
const { imageUpload } = require('../utils/photoUpload');

const router = Router();

// Every bundles route is tenant-scoped by the JWT's salon claim.
router.get('/', requireAuth, asyncHandler(bundleController.list));
router.post(
  '/',
  requireAuth,
  imageUpload('image'),
  asyncHandler(bundleController.create)
);
router.patch(
  '/:id',
  requireAuth,
  imageUpload('image'),
  asyncHandler(bundleController.update)
);
router.delete(
  '/:id',
  requireAuth,
  asyncHandler(bundleController.remove)
);

module.exports = router;