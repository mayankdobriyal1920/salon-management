const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const packageController = require('../controllers/packageController');
const { requireAuth } = require('../middleware/auth');
const { imageUpload } = require('../utils/photoUpload');

const router = Router();

// Every packages route is tenant-scoped by the JWT's salon claim.
router.get('/', requireAuth, asyncHandler(packageController.list));
router.post(
  '/',
  requireAuth,
  imageUpload('image'),
  asyncHandler(packageController.create)
);
router.patch(
  '/:id',
  requireAuth,
  imageUpload('image'),
  asyncHandler(packageController.update)
);
router.delete('/:id', requireAuth, asyncHandler(packageController.remove));

module.exports = router;